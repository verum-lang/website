---
sidebar_position: 10
title: "Logica di separazione"
description: "Possesso esatto dell'heap, asserzioni di separazione supportate e confine tra implicazione SMT e verifica dei programmi."
slug: "/it/docs/verification/separation-logic"
locale: "it"
canonicalId: "verification/separation-logic"
canonicalSha256: "6c5e2ee53c477d45"
---

# Logica di separazione {#separation-logic}

La logica di separazione descrive ciò che un programma possiede in
memoria. Un'asserzione points-to possiede una singola cella; la
congiunzione separante combina asserzioni su celle disgiunte. Questo rende
possibile il ragionamento locale: un'operazione può preservare una
regione non correlata senza dover descrivere ogni singola cella in quella
regione.

Il codificatore di separazione SMT di Verum verifica implicazioni tra
asserzioni sull'heap. Da solo, non verifica l'esecuzione del corpo di una
funzione né produce una prova verificata dal kernel. Questa distinzione
è importante quando si sceglie l'evidenza necessaria per un'affermazione
di sicurezza della memoria.

## Avvio rapido {#quick-start}

Muta campi disgiunti esclusivamente tramite un singolo riferimento `&mut`
(`swap_slots`) senza conflitti di aliasing:

```verum
type SlotPair is { left: Int, right: Int };

fn swap_slots(p: &mut SlotPair) {
    let tmp = p.left;
    p.left = p.right;
    p.right = tmp;
}

fn main() {
    let mut pair = SlotPair { left: 10, right: 20 };
    swap_slots(&mut pair);
    assert_eq(pair.left, 20);
    assert_eq(pair.right, 10);
    print(f"separation ok: ({pair.left}, {pair.right})");
}
```

## Relazione con la stdlib e i livelli di verifica di Verum {#relationship-to-stdlib}

| Livello | Posizione | Che cosa fornisce |
|---|---|---|
| Modello algebrico di logica di separazione | [`core.logic.separation`](/it/docs/stdlib/logic) | Tipi di dati Verum puri (`HeapAssertion`, congiunzione separante, modello della regola del frame) per strumenti utente e test |
| Codificatore di implicazione SMT (questa pagina) | `verum_smt::separation_logic::SepLogicEncoder` | Verifiche automatiche del risolutore (`Valid` / `Invalid` / `Unknown`) su asserzioni `PartialHeap` |
| Triple sull'heap a livello di programma | `verum_verification::separation_logic::verify_triple` | Verifica di un singolo comando esplicito sull'heap sulla stessa algebra spaziale |
| Accettazione fidata delle prove | `verum_kernel` | Riverifica indipendente da parte del kernel richiesta per le attestazioni di prova certificate |

## Asserzioni sull'heap {#heap-assertions}

Il backend di implicazione è `verum_smt::separation_logic::SepLogicEncoder`.
Le sue operazioni spaziali usano l'algebra condivisa
`verum_smt::partial_heap::PartialHeap`. Essa rappresenta un heap parziale
mediante un array di valori e una mappa booleana di allocazione, entrambi
indicizzati da indirizzi a 64 bit. I valori sono word a 64 bit. Solo le
celle allocate appartengono all'heap.

La notazione seguente descrive la logica, non la sintassi eseguibile di
Verum.

| Asserzione | Significato |
|------------|-------------|
| `emp` | Il dominio posseduto è vuoto. |
| `x ↦ v` | Il dominio posseduto contiene esattamente `x`, il cui valore è `v`. |
| `P ∗ Q` | L'intero dominio posseduto si divide in due parti disgiunte che soddisfano `P` e `Q`. |
| `P ∧ Q`, `P ∨ Q` | Congiunzione o disgiunzione ordinaria sullo stesso heap. |
| `pure(b)` | Una proposizione booleana indipendente dal possesso dell'heap. Non richiede un heap vuoto. |
| `∃x. P`, `∀x. P` | Quantificazione su valori di word, con binding lessicale e shadowing. |
| `P −∗ Q` | Ogni estensione disgiunta che soddisfa `P` fa sì che l'heap combinato soddisfi `Q`. |
| Predicato con nome | Una relazione opaca dipendente dal proprio nome, da tutti gli argomenti e dall'heap posseduto. Non può ispezionare valori non posseduti. |

Per esempio, `x ↦ a ∗ y ↦ b` richiede indirizzi distinti e possiede
esattamente due celle. Non implica `x ↦ a`: quella conclusione
scarterebbe la seconda cella posseduta. Al contrario, `P ∗ emp` e
`emp ∗ P` hanno lo stesso significato di `P`. I testimoni di partizione
sono locali a ciascuna asserzione, incluse le asserzioni nella
conclusione.

Le variabili libere ripetute mantengono la propria identità lungo l'intera
obbligazione. Le variabili legate nascondono una variabile esterna solo
all'interno del corpo del proprio quantificatore. I predicati con nome non
hanno alcuna definizione implicita: assumere un predicato non stabilisce
un nome diverso, argomenti diversi né una forma particolare.

## Espressioni scalari e layout non supportati {#scalar-expressions-and-unsupported-layouts}

Il codificatore accetta logica booleana, uguaglianza tra word e
confronti con segno, oltre ad addizione, sottrazione, moltiplicazione e
negazione su word. L'aritmetica è modulo la dimensione della word a 64
bit. I letterali interi devono rientrare nell'intervallo con segno a 64
bit ed essere privi di suffisso oppure esplicitamente `i64`. Altre
ampiezze, suffissi senza segno, suffissi di unità, chiamate arbitrarie e
forme di espressione non supportate producono un errore di codifica. Una
variabile non può essere sia booleana sia word nella stessa obbligazione.
Queste sono le semantiche del codificatore, non una garanzia di
traduzione per tipi sorgente arbitrari o aritmetica controllata.

Il caso base del segmento di lista vuoto richiede estremi uguali e un
heap vuoto. I segmenti di lista non vuoti, gli alberi, i blocchi e i
segmenti di array sono privi di una definizione esatta di
layout/dominio in questo codificatore e vengono rifiutati. Aumentare un
budget di srotolamento non supplisce a quella definizione mancante. Il
raggiungimento di un limite di lavoro non sostituisce mai un'asserzione
incompiuta con `true`.

## Risultati ed evidenze {#results-and-evidence}

`verify_entailment` chiede se l'antecedente e la conclusione negata
possano valere entrambi:

| Risultato | Interpretazione |
|-----------|-----------------|
| `Valid` | Il solver ha trovato insoddisfacibile la condizione di controesempio codificata. |
| `Invalid` | Il solver ha trovato un controesempio all'implicazione codificata. |
| `Unknown` | Il solver non è riuscito a decidere, incluso timeout o supporto incompleto della teoria. |
| Errore di codifica | L'asserzione usa una semantica che il codificatore non può rappresentare. |

L'API esplicita di interpretazione dell'AST in
`verum_smt::separation_recognizer` mappa gli errori di codifica su
`Unknown`. Non risolve le dichiarazioni sorgente. Il risultato di un
solver è un'evidenza relativa alle asserzioni codificate. La
certificazione da parte del kernel richiede inoltre una prova della
stessa proposizione verificata dal kernel.

## Comandi espliciti sull'heap {#explicit-heap-commands}

L'API di compatibilità Rust `verum_verification::separation_logic::verify_triple`
e la sua variante diagnostica supportata dal solver verificano un singolo
comando esplicito sull'heap con la stessa algebra spaziale. Questo
front-end usa indirizzi e valori interi matematici. Non li converte
silenziosamente in machine word con wrap-around né stabilisce una
corrispondenza con il corpo di una funzione Verum arbitraria.

Una scrittura aggiorna il valore indirizzato e preserva le altre celle.
Una lettura assegna il valore selezionato alla destinazione dopo aver
valutato l'indirizzo; una liberazione rimuove quella cella dal dominio
posseduto. Ogni operazione deve stabilire il possesso, anche quando la
postcondizione è `true`. L'allocazione richiede un indirizzo disponibile,
preserva le celle occupate e verifica la postcondizione per ogni scelta
fresca. L'esaurimento delle risorse non può far passare vacuamente
l'obbligazione.

I termini scalari supportati sono letterali e variabili intere,
addizione, sottrazione, moltiplicazione, negazione, valore assoluto e
condizionali su confronti interi supportati. I quantificatori spaziali
legano gli interi lessicalmente. I campi necessitano di un layout
dichiarato; i valori heap strutturati e booleani necessitano di una
rappresentazione esplicita. L'API rifiuta queste interpretazioni mancanti
e le formule pure non supportate. L'incertezza del solver rimane un
errore. I vecchi helper simbolici per la generazione di formule non sono
coperti da questo percorso di verifica dei comandi.

## Integrazione col sorgente e ragionamento locale {#source-integration-and-local-reasoning}

I teoremi nel sorgente e la traduzione SMT generica mantengono le
chiamate a funzione nella loro forma dichiarata. Nomi come `emp` e
`points_to` non conferiscono alcuna autorità logica speciale. Il
verificatore dei teoremi controlla la proposizione effettiva e il suo
corpo di prova; precondizioni e postcondizioni corrispondenti non possono
sostituire tale proposizione né aggirare una tattica che fallisce.

Il compilatore restituisce un `ProofSummary` contenente il goal
elaborato, le ipotesi iniziali e il tipo di evidenza: assunzione,
chiusura tramite tattica o ammissione esplicita. Questi metadati non
sono un certificato del kernel. L'elaborazione vincolata alla
dichiarazione dei predicati spaziali e una catena di prova specifica
per la separazione dal sorgente al kernel non sono ancora implementate.
Usa l'API esplicita di asserzioni SMT solo secondo la sua
interpretazione documentata.

I portatori `HeapPredicate` e `HoareTriple` in
`core/logic/separation.vr` e `verum_kernel::separation_logic` descrivono
asserzioni e triple. La loro esistenza non stabilisce un'elaborazione
senza perdite di payload testuali, la verifica del corpo o il replay
delle prove. Il testo opaco non è un modello eseguibile dell'heap.

La regola di frame preserva una regione dell'heap non correlata quando
un'operazione non può modificarla. Applicare questa regola a programmi
reali richiede footprint completi di possesso e gli effettivi accessi in
memoria dell'operazione. Gli helper di footprint esistenti non
stabiliscono ancora tutto questo per layout arbitrari o predicati con
nome. Il framing automatico generale e le prove su regioni di array non
vanno dati per scontati a partire dal supporto di implicazione di base
qui descritto.

Per i contratti ordinari dei programmi, inizia da [Contratti](./contracts.md).
Per le evidenze di prova e il relativo confine di fiducia, vedi
[Kernel fidato](./trusted-kernel.md).
