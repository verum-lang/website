---
title: "Audit di onestà delle prove"
sidebar_position: 18
description: "Classifica assiomi, teoremi, lemmi e corollari di primo livello in base alla forma del corpo di prova con verum audit --proof-honesty."
locale: "it"
canonicalId: "verification/proof-honesty"
canonicalSha256: "5e9eb66379b7ba0e"
slug: "/it/docs/verification/proof-honesty"
---

# Audit di onestà delle prove {#proof-honesty-audit}

`verum audit --proof-honesty` classifica assiomi, teoremi, lemmi e
corollari di primo livello in base alla forma del corpo di prova. Aiuta a
individuare corpi mancanti, wrapper superficiali e dipendenze concentrate.
Non esegue il controllo dei tipi sui termini di prova segnalati né
stabilisce che un enunciato formale esprima fedelmente un teorema sorgente.

Un corpo lungo può dimostrare la proposizione sbagliata. Un termine di una
sola riga può dimostrare quella giusta. Usa il conteggio dei passi per
organizzare la revisione. Il replay dei certificati è un controllo separato.

## Audit complementari {#companion-audits-v2--v3-trusted-boundary-surfaces}

| Flag | Evidenza osservata |
|---|---|
| `--proof-honesty` | Tipo di dichiarazione e forma sintattica del corpo di prova. |
| `--kernel-discharged-axioms` | Annotazioni intrinseche, calcoli diagnostici e citazioni. |
| `--apply-graph` | Dipendenze nominate e relativa risoluzione. |
| `--reflection-tower` | Impronte dichiarate degli universi e campioni finiti di riflessione. |
| `--bridge-admits` | Assunzioni ponte registrate e relativa provenienza. |
| `--framework-soundness` | Metadati delle citazioni di framework e relativa classificazione. |
| `--coord-consistency` | Coordinate assegnate alle dichiarazioni e alle loro dipendenze. |

### Evidenza, non autorità di prova {#evidence-not-just-a-count}

`--kernel-discharged-axioms` usa la versione 3 dello schema. Riporta
`proof_status: "structural_only"`, `discharge_count: 0` e un conteggio
separato `citation_count`. Il suo campo `evidence_breakdown` preserva
l'origine dell'evidenza:

- `computed`: è stato eseguito un calcolo diagnostico; questo da solo non
  fornisce alcun termine di prova per il teorema annotato.
- `cited`: è stato registrato un riferimento; il suo contenuto e la sua
  traduzione formale non sono stati controllati citandolo.
- `needs_structural_args`: al dispatcher mancano gli input strutturali
  necessari per la sua diagnostica.

Il comando esce con stato diverso da zero quando incontra questi obblighi
intrinseci non verificati o annotazioni malformate. Il nome storico del
comando non modifica questo contratto.

Analogamente, `--apply-graph` riporta `dependencies_resolved` separatamente
da `proof_status`, conta `unverified_theorems` e fa fallire il gate di
prova quando tali obblighi sono presenti. Un nome risolto non controlla
un'applicazione, i suoi argomenti o le sue premesse.

Il verdetto comune del kernel `StructuralOnly` preserva questo confine
durante l'aggregazione. Vedi [Torre di riflessione](./reflection-tower.md)
per la separazione analoga tra campioni positivi e soddisfacimento della
prova.

## Copertura delle prove della libreria standard {#standard-library-proof-coverage}

Non esiste una stima valida della copertura ottenuta contando le
dichiarazioni `theorem` o sottraendo le dichiarazioni `axiom`. Revisiona
ogni risultato rivendicato confrontandolo con il suo enunciato matematico,
gli oggetti quantificati, le assunzioni e la prova effettiva. Un metodo
di accesso su un portatore, un limite numerico, un anno di citazione o un
marcatore di dichiarazione possono esprimere metadati utili senza
dimostrare il teorema nominato.

Un inventario di copertura a livello di sorgente deve distinguere tra un
enunciato non controllato, un enunciato assunto, un giudizio controllato
sotto assunzioni esplicite e un giudizio controllato con una
corrispondenza validata rispetto al proprio sorgente. Mantieni disponibili
le assunzioni e le identità dei controllori per ogni risultato accettato.

## Avvio rapido {#quick-start}

```bash
verum audit --proof-honesty
verum audit --proof-honesty --format json > honesty.json
```

Usa il risultato per selezionare le dichiarazioni da ispezionare. Esegui
separatamente la certificazione effettiva delle prove; questo comando non
la esegue implicitamente.

### Contratto sostanziale eseguibile {#runnable-substantive-contract}

Scrivi postcondizioni non vacue che leghino l'output all'input, così che il controllore di onestà delle prove accetti il teorema senza diagnostiche di tautologia:

```verum
/// Substantive (non-vacuous) postcondition: ties output directly to input without tautology.
fn double_bounded(n: Int) -> Int
    requires n >= 0 && n <= 1_000_000
    ensures result == n + n && result >= n
{
    n + n
}

theorem double_monotonic(a: Int, b: Int)
    requires a >= 0 && b >= a && b <= 1_000_000
    ensures b + b >= a + a
{
    proof by auto
}

fn main() {
    let d = double_bounded(21);
    assert_eq(d, 42);
    print(f"proof-honesty verified: double(21) = {d}");
}
```

## Semantica di classificazione {#classification-semantics}

| Categoria | Cosa ha trovato l'audit |
|---|---|
| `axiom-placeholder` | Una dichiarazione di assioma, inclusa una privata. |
| `theorem-admitted` | Un `admit` o `sorry` nel corpo, anche in una tattica annidata. |
| `theorem-vacuous` | Il controllo del contratto ha segnalato l'enunciato, ad esempio perché la conclusione ripete una premessa. |
| `theorem-no-proof-body` | La dichiarazione non ha un corpo di prova. |
| `theorem-trivial-true` | Il corpo non contiene passi conteggiati. L'etichetta non dice nulla sulla verità della proposizione. |
| `theorem-axiom-only` | L'unica testa di prova corrisponde a una dichiarazione di assioma nello stesso file. Un parametro del teorema con lo stesso nome ha precedenza. |
| `theorem-single-application` | Una singola applicazione con un altro target, incluso un nome non risolto. |
| `theorem-single-step` | Un altro singolo passo, come una tattica del solver o una nuda ipotesi. |
| `theorem-multi-step` | Più di un passo conteggiato. |

Il walker conta le chiamate annidate e le closure nei termini di prova e
nelle espressioni `exact`. Conta `apply` come una tattica, inclusi i suoi
argomenti. Visita i rami anche se una particolare esecuzione potrebbe
saltarli. Un'ammissione ha precedenza su tutte le altre classificazioni
del corpo.

La testa è un indizio sintattico. L'audit non può stabilire a quale
dichiarazione importata si risolva una chiamata o quali assiomi un
certificato usi transitivamente. Un parametro può fornire evidenza e una
clausola `requires` può rendere il risultato condizionato. Nessuno dei due
stabilisce che esista un testimone.

## Schema JSON (v3) {#json-schema-v3}

| Campo | Contenuto |
|---|---|
| `schema_version`, `evidence`, `kernel_replayed` | `3`, `"syntax-only"`, `false`. |
| `scanned_files`, `parsed_files` | File ispezionati e file con un albero sintattico utilizzabile. |
| `parse_errors`, `parse_error_details` | File che l'inventario non ha potuto leggere o analizzare, con percorso e motivo. |
| `rejected_files`, `source_errors`, `source_error_details` | File analizzati con diagnostiche bloccanti, numero di diagnostiche e relativi dettagli. Le righe di quei file restano visibili. |
| `totals`, `by_lineage` | Conteggi per categoria. I componenti di percorso `msfs` e `diakrisis` definiscono i due gruppi di lignaggio. |
| `rows` | File, nome della dichiarazione, categoria, conteggi dei passi, `parameter_count` e `requires_count`. |

Per un singolo passo nominato, `head` fornisce il nome e `head_origin`
descrive la dichiarazione o il parametro corrispondente. Un nome senza
corrispondenza ha origine `unresolved`. I due campi sono null quando non
c'è un singolo nome nudo. Il flag `review_required` evidenzia corpi
superficiali o mancanti, ammissioni, rilievi sui contratti e
dichiarazioni di assiomi. Un valore false lascia la prova non verificata.

Un controllo di file fallito produce uno stato di uscita diverso da zero
anche quando l'inventario JSON contiene delle righe. Controlla sia lo
stato di uscita sia gli array diagnostici prima di utilizzare i conteggi.

## Pattern per i gate CI {#ci-gate-pattern}

Un progetto può usare l'inventario per rifiutare corpi di prova mancanti
o dichiarazioni di assiomi inattese. Tali controlli impongono l'igiene del
sorgente. Non richiedere più passi di prova come surrogato della
correttezza: ciò premia la suddivisione di un termine in legami intermedi
irrilevanti.

Per l'ammissione delle prove, richiedi un enunciato formale corrispondente,
assunzioni esplicite e un replay del certificato riuscito. Aggiungi
controlli negativi che modifichino la conclusione, una premessa o una
variabile legata e richiedine il rifiuto. L'inventario sintattico e il
gate dei certificati servono scopi diversi.

## Promozione da `axiom` a `theorem` {#promoting-axiom-to-theorem}

1. Enuncia l'affermazione matematica originale con tutto il suo ambito e le
   sue assunzioni.
2. Definisci i portatori e le relazioni che danno a quelle parole un
   significato formale.
3. Costruisci un termine di prova di quell'esatto enunciato. Ogni premessa
   residua fa parte del teorema condizionato risultante e deve rimanere
   visibile.
4. Controlla il termine, preservane la corrispondenza con il sorgente e
   verifica che conclusioni materialmente alterate vengano rifiutate.

Sostituire un'asserzione con un metodo di accesso che restituisce `true`,
assumere la conclusione o aggiungere passi `apply` non completa questo
processo. Un teorema astratto utile può quantificare su un'interfaccia, ma
applicarlo a un modello concreto richiede comunque di stabilire le
condizioni di quell'interfaccia.

## Protocolli portatori forniti in `core.math` {#carrier-protocols-shipped-in-core-math}

Moduli come `core.math.s_definable.class_s_s`, `core.math.absolute_layer`,
`core.math.strata` e `core.math.diakrisis_primitive` forniscono interfacce
di portatori. I loro nomi e i loro metodi di accesso booleani non
certificano i risultati matematici corrispondenti. Ad esempio, un campo
non negativo per la profondità di chiusura non stabilisce l'appartenenza a
una classe di chiusura semantica senza le prove di rappresentazione e di
chiusura.

## Dichiarazioni `theorem` aggregatrici {#aggregator-theorem-declarations}

Combinare risultati nominati richiede il controllo dei tipi e delle
premesse esatte delle loro applicazioni. Risolvere ogni dipendenza in un
grafo `apply` è utile, ma non dimostra la conclusione aggregata. La
stessa regola si applica quando alcune dipendenze possiedono già
certificati nativi validi: i loro giudizi devono corrispondere agli
enunciati usati dalla prova aggregata.

## Superfici correlate {#related-surfaces}

- [Esportazione delle prove](./proof-export.md): formati ammessi e
  certificazione collegata al sorgente.
- [Assiomi di framework](./framework-axioms.md): inventario esplicito
  della fiducia.
- [Mappa dei moduli del kernel](./kernel-module-map.md): controllori e
  moduli diagnostici.
- [Protocollo di audit](../architecture-types/audit-protocol.md): evidenza
  e comportamento di uscita per singolo gate.
