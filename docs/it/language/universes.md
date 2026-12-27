---
sidebar_position: 9
title: Universi e controllo dei livelli
description: "La gerarchia Type(n), gli universi delle proposizioni, i vincoli di livello e i confini del polimorfismo di universo."
locale: "it"
canonicalId: "language/universes"
canonicalSha256: "e3ce05a8f5b5b090"
slug: "/it/docs/language/universes"
---

# Universi {#universes}

Un universo classifica i tipi. I comuni tipi di valore come `Int` e `Bool`
appartengono a `Type(0)`, scritto anche `Type`. L'universo `Type(0)` stesso
appartiene a `Type(1)`; `Type(1)` appartiene a `Type(2)`, e così via.

La maggior parte dei programmi non richiede annotazioni di universo:

```verum
fn identity<A>(value: A) -> A { value }
```

I livelli di universo diventano rilevanti quando un'API accetta tipi oppure
quando una prova quantifica sui tipi. Essi distinguono un tipo dall'universo
che lo contiene; un universo non è abitante di se stesso.

## Avvio rapido {#quick-start}

Parametrizza un record a livello `Type` (`Identity<T>`) e un costruttore
generico (`wrap<T>`) su comuni valori `Type 0` in un programma eseguibile:

```verum
type Identity<T> is { value: T };

fn wrap<T>(x: T) -> Identity<T> {
    Identity { value: x }
}

fn main() {
    let a = wrap(42);
    let b = wrap("Type0");
    assert_eq(a.value, 42);
    assert_eq(b.value, "Type0");
    print(f"universes ok: {a.value}, {b.value}");
}
```

## La gerarchia {#the-hierarchy}

| Espressione | Universo che la contiene |
|---|---|
| `Int`, `Bool` | `Type(0)` |
| `Type(0)` | `Type(1)` |
| `Type(1)` | `Type(2)` |
| `Prop` | `Type(1)` |

In notazione matematica, `Type(n) : Type(n + 1)`. Questa è una regola di
formazione, distinta dalla **cumulatività**: un tipo appartenente a un
universo inferiore può essere considerato in uno superiore quando è stabilita
la disuguaglianza di livello richiesta. Nessuna delle due regole consente di
identificare un livello con il proprio successore.

Le annotazioni concrete usano livelli interi non negativi:

```verum
fn retain_type(value: Type(1)) -> Type(1) { value }
```

Questo esempio verifica una firma a livello dei tipi. Non introduce una
rappresentazione a runtime per tipi arbitrari né un'operazione per ispezionare
le prove.

## Espressioni di livello e vincoli {#level-expressions-and-constraints}

La rappresentazione interna dei livelli contiene costanti, variabili,
successore e massimo. Il successore e il massimo conservano i propri operandi
completi, incluse le espressioni annidate. Una variabile ha un'identità opaca:
il suo identificatore non viene mai usato come suo livello numerico.

Le equazioni seguenti descrivono l'algebra dei livelli; sono notazione
matematica, non sintassi sorgente aggiuntiva:

```text
succ(u)       = u + 1
max(u, v)     = max(v, u)
max(u, u)     = u
succ(max(u,v)) = max(succ(u), succ(v))
```

Un confronto tra livelli e la soluzione di un vincolo rispondono a domande
diverse:

- **Confronto universale:** la relazione vale per ogni assegnazione ai numeri
  naturali? Per esempio, `u ≤ max(u, v)` è valida, mentre `u ≤ v` non è
  giustificata per parametri indipendenti.
- **Risoluzione esistenziale di vincoli:** esiste un'assegnazione alle
  metavariabili d'inferenza che soddisfa ogni vincolo raccolto? L'assegnazione
  deve essere verificata rispetto ai vincoli originali prima di essere
  accettata.

Trovare una singola assegnazione non dimostra che una relazione valga per ogni
istanziazione. I controlli di sottotipaggio e uguaglianza non trattano una
variabile irrisolta come evidenza di una relazione.

L'implementazione limita la dimensione delle espressioni, il lavoro di ricerca
e i risultati rappresentabili dal risolutore. Esaurimento delle risorse,
assegnazioni mancanti, cicli e overflow aritmetici non possono produrre un
controllo di livello riuscito. Una ricerca limitata fallita non significa
necessariamente che il corrispondente problema matematico illimitato non abbia
soluzione.

## Polimorfismo di universo esplicito {#explicit-universe-polymorphism}

Le annotazioni concrete `Type` e `Type(n)` sono disponibili senza abilitare il
polimorfismo di universo. Le annotazioni simboliche come `Type(u)` richiedono
`universe_polymorphism` nella configurazione del sistema dei tipi del progetto:

```toml
[types]
universe_polymorphism = true
```

L'abilitazione di `universe_polymorphism` richiede `[types].dependent = true`
(abilitato per impostazione predefinita). L'API del type-checker e la fase di
analisi semantica rispettano questa impostazione; le invocazioni autonome da
riga di comando `verum check` e `verum build` attualmente lasciano
`universe_polymorphism` disabilitato anche quando impostato in `Verum.toml` o
passato tramite `--universe-poly`.

Una dichiarazione introduce un nome di livello; le annotazioni lo risolvono in
quell'ambito lessicale:

```verum
fn retain_at<universe u>(value: Type(u)) -> Type(u) { value }
```

La grafia alternativa del legatore è `u: Level`. Un parametro di livello non è
né un valore a runtime né un tipo ordinario. Un livello non dichiarato è un
errore e due dichiarazioni non correlate che usano il nome `u` hanno identità
distinte. Ogni chiamata riceve variabili d'inferenza fresche per i parametri di
livello della dichiarazione. Occorrenze ripetute di uno stesso parametro
condividono la sostituzione di quella chiamata; chiamate indipendenti non
condividono un livello inferito:

```verum
fn retain_at<universe u>(value: Type(u)) -> Type(u) { value }
fn first(value: Type(1)) -> Type(1) { retain_at(value) }
fn second(value: Type(2)) -> Type(2) { retain_at(value) }
```

Il parametro rimane rigido mentre viene verificato il corpo della sua funzione.
Un corpo non può equiparare livelli dichiarati indipendenti semplicemente
perché una chiamata potrebbe assegnare loro lo stesso valore. Allo stesso modo,
passare un valore di `Type(2)` attraverso `retain_at` non giustifica il suo
ritorno come `Type(1)`.

Un vincolo su un oggetto chiamabile può riferirsi allo stesso livello della
funzione che lo racchiude:

```verum
fn apply<universe u, F: fn() -> Type(u)>(f: F) -> Type(u) { f() }
fn one(f: fn() -> Type(1)) -> Type(1) { apply(f) }
fn two(f: fn() -> Type(2)) -> Type(2) { apply(f) }
```

Qui `F: fn() -> Type(u)` vincola il risultato dell'invocazione di un chiamabile;
non è un vincolo di formazione `F: Type(u)`. Il corpo della funzione e i suoi
vincoli sui chiamabili condividono un'unica sostituzione di livello a ciascuna
chiamata. Le funzioni nominate e le closure devono soddisfare il vincolo, e
un'annotazione di ritorno esplicita su una closure non può sostituire il
risultato richiesto. Un alias immutabile di una funzione polimorfa conserva i
quantificatori e i vincoli della sua dichiarazione. I valori funzione tipizzati
e gli argomenti di ordine superiore conservano gli obblighi pendenti finché i
loro tipi circostanti non sono stati inferiti.

Gli import di funzioni libere preservano i quantificatori di livello attraverso
i moduli sorgente e i metadati delle librerie tipizzate. Una firma nei metadati
viene elaborata nel proprio modulo proprietario usando le regole di verifica del
sorgente. Schemi d'archivio obsoleti e legatori di livello malformati richiedono
di ricompilare o correggere la libreria; non vengono interpretati come tipi non
vincolati. La pubblicazione dei metadati di libreria verifica una firma di
funzione libera trasportata rispetto al suo sorgente dichiarante, incluse le
annotazioni di livello e i contratti. Un nome breve e la sua esatta grafia
qualificata dal proprietario identificano la stessa dichiarazione; un suffisso
corrispondente in un altro modulo no. La sola corrispondenza del nome e del
numero di parametri non è sufficiente.

L'inferenza alle chiamate gestisce le uguaglianze strutturali tra livelli, con
composizione controllata delle sostituzioni e rilevamento dei cicli. Le
equazioni che richiedono una ricerca più generale su espressioni di massimo
possono essere rifiutate. I vincoli di tipo universo come `A: Type(u)`, le
firme di rango superiore portatrici di universi e i metadati autonomi di metodi
portatori di universi vengono rifiutati finché le loro regole di formazione e
dei legatori non sono completamente trasportate attraverso la verifica. I
parametri di universo nominali, inclusi i legatori di livello locali ai metodi
in una dichiarazione nominale, restano non supportati nei metadati di libreria.
Anche le costanti e gli static con annotazioni di universo richiedono un
portatore di dichiarazione supportato.

I metadati di libreria preservano le annotazioni concrete di universo nei campi
dei record nominali e nelle firme dei protocolli. Le annotazioni trasportate di
campi e metodi sono elaborate nel rispettivo modulo proprietario; gli argomenti
di tipo ordinari restano distinti dai livelli di universo. I consumatori del
compilatore e del servizio linguistico utilizzano lo stesso caricatore di
dichiarazioni. Per esempio:

```verum
public type Carrier<A> is {
    public value: Type(1),
    public extra: A,
};

fn read(x: &Carrier<Int>) -> Type(1) { x.value }
fn payload(x: &Carrier<Int>) -> Int { x.extra }
```

Importare questa dichiarazione conserva sia il livello di `value` sia
l'argomento di `extra`. Modificare `read` affinché restituisca `Type(0)` viene
rifiutato. Le annotazioni di risultato dei protocolli ricevono gli stessi
controlli di livello, incluse le chiamate attraverso vincoli di protocollo
qualificati. Il lettore d'archivio confronta la dichiarazione trasportata con il
layout strutturale del descrittore e rifiuta dichiarazioni conflittuali per uno
stesso proprietario. Gli import nominati, gli import wildcard e le catene di
riesportazione preservano il tipo dichiarante canonico nei metadati di libreria.
Gli import di tipi privati e i legami rinominati restano locali al modulo della
dichiarazione: un tipo non correlato con lo stesso nome non può supplire a un
import mancante. Metadati di dichiarazione in conflitto o un ambiente di import
modificato devono essere rifiutati prima che un tipo in cache possa essere
riutilizzato. Un caricamento di dichiarazione fallito non può certificare il suo
tipo provvisorio o i suoi costruttori di variante per una ricerca successiva.
Questi controlli non stabiliscono il trasporto completo né l'applicazione di
vincoli di uguaglianza su protocolli generici o tipi associati attraverso ogni
percorso d'archivio, né dimostrano ogni layout a runtime o un intero compilatore.

### Record con un campo di tipo Type {#records-with-a-type-valued-field}

Un campo precedente di tipo `Type` può determinare il tipo di un campo
successivo. In questo esempio, scegliere `Int` per `carrier` richiede un valore
di tipo `Witness<Int>` per `witness`.

```verum
public type Witness<A> is { public value: A };
public type Pack is { public carrier: Type, public witness: Witness<carrier> };

fn pack(w: Witness<Int>) -> Pack {
    Pack { witness: w, carrier: Int }
}

fn repack(x: &Pack) -> Pack {
    Pack { witness: x.witness, carrier: x.carrier }
}

fn forward<T>(x: &T) -> &T { x }

fn repack_alias(x: &Pack) -> Pack {
    let alias = forward(x);
    Pack { witness: alias.witness, carrier: x.carrier }
}
```

La dichiarazione stabilisce la dipendenza. Gli argomenti nominati possono
apparire in qualsiasi ordine. In `repack`, entrambe le proiezioni provengono
dallo stesso legame immutabile. Dato un secondo parametro `y: &Pack`, sostituire
`x.witness` con `y.witness` fallisce perché per i due portatori non è stabilita
alcuna uguaglianza.

In `repack_alias`, il checker può risalire dal corpo di `forward` al suo
ingresso. Un alias locale immutabile preserva tale identità. Se un helper
seleziona tra due riferimenti, il suo solo tipo di ritorno non può identificare
quale portatore abbia fornito il testimone. Il checker rifiuta una proiezione
dipendente attraverso quel risultato.

Per cambiare un portatore, costruisci la sostituzione completa insieme a un
testimone per il nuovo portatore. Un'espansione che eredita un vecchio testimone
deve soddisfare lo stesso controllo. Le scritture dirette sul portatore e i
prestiti mutabili di quel campo vengono rifiutati. Per le proiezioni dipendenti,
usa un valore locale immutabile o un riferimento condiviso. Un legame mutabile
può ricevere una sostituzione completa. Una volta che una proiezione identifica
il ricevitore nel tipo di un testimone, anche la chiamata di un metodo con
`&mut self` su quel ricevitore viene rifiutata. Un metodo dichiarato con `&self`
può comunque ispezionarlo. La stessa regola si applica quando il ricevitore è un
campo o il metodo proviene da un vincolo di protocollo.

La libreria standard usa questa relazione in `core.math.hott.NType`. Il suo
campo `truncation` ha tipo `IsTrunc<carrier, N>`, quindi contano sia il
portatore del ricevitore sia il suo indice intero di troncamento. I campi hanno
visibilità di modulo.

Gli archivi VBC conservano il record dichiarante e la posizione del campo del
portatore, e preservano l'indice `meta` `N` nell'ordine dei parametri generici.
Ciò preserva la dichiarazione; non fornisce un'esecuzione completa dei tipi
dipendenti. Il codice eseguibile con una proiezione di tipo di campo non
sostituita viene rifiutato dall'interprete e da AOT. Anche argomenti generici
ambigui che potrebbero nascondere una dipendenza dal portatore vengono
rifiutati finché i loro ruoli di tipo o valore non sono stabiliti dalla
dichiarazione di destinazione.

Una firma verificata non fornisce una rappresentazione a runtime per tipi
arbitrari. L'algebra dei livelli inoltre non implica il supporto per `imax`,
livelli infiniti o aritmetica arbitraria all'interno di `Type(...)`.

## Proposizioni e computazione {#propositions-and-computation}

`Prop` classifica le proposizioni; `Bool` è un tipo di dato con valori
distinguibili `true` e `false`. Verificare un'espressione booleana e costruire
una prova di una proposizione sono operazioni differenti.

La stratificazione degli universi da sola non stabilisce né l'irrilevanza delle
prove né la cancellazione sicura delle prove. Queste dipendono dalle regole di
uguaglianza ed eliminazione del verificatore di prove e dal backend di
esecuzione. Sarebbe quindi scorretto derivare un'uguaglianza arbitraria tra
termini di prova, oppure il permesso di eliminare una prova in dati a runtime,
da un controllo di universo riuscito.

Vedi il [DSL delle prove](./proof-dsl.md) per la costruzione di prove verificate
e i [tipi di raffinamento](./refinement-types.md) per gli obblighi sui valori
ordinari.

## Confine di verifica {#verification-boundary}

L'implementazione dei livelli usa una forma normale finita composta da una
costante e da termini variabile-più-offset. Dimostrazioni indipendenti in Lean
stabiliscono la semantica di normalizzazione e la correttezza della sua regola
di ordinamento universale. I controlli di replay vincolano una forma normale
prodotta alla sua esatta espressione sorgente, incluse le identità delle
variabili e gli operandi annidati, prima di derivare una disuguaglianza di
livello. Un testimone non correlato non può certificare un'espressione diversa.

Il replay indipendente verifica inoltre l'esatta mappa da dichiarazione a
metavariabile e le espressioni di livello risolte prodotte dall'istanziazione
nativa. Il teorema di sostituzione preserva la denotazione sotto accordo
esplicito di valutazione; le metavariabili irrisolte restano quantificate
universalmente. Per gli esempi risolti, l'assegnazione fornita viene
verificata rispetto a ogni legame prima che un'equazione venga certificata.
Ciò distingue una sostituzione valida dal flag di successo di un risolutore.

Questo risultato riguarda l'algebra dei livelli e i suoi testimoni verificati.
Non costituisce una dimostrazione dell'intero compilatore, del runtime,
dell'elaboratore polimorfo o della consistenza del linguaggio. Allo stesso modo,
il solo stato di successo di un risolutore SMT non certifica un'assegnazione di
universo: l'implementazione rivaluta i vincoli originali e la sostituzione
risultante.

## Vedi anche {#see-also}

- [Tipi dipendenti](./dependent-types.md)
- [Tipi di raffinamento](./refinement-types.md)
- [DSL delle prove](./proof-dsl.md)
- [Riferimento alla grammatica — Tipi](../reference/grammar-ebnf.md#2-7-types)
