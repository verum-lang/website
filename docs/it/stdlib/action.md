---
sidebar_position: 25
title: "core.action — attuazioni Diakrisis lato DC"
description: "La metà incentrata sulle dipendenze (Dependency-Centric) della dualità AC/OC. Articolazioni, attuazioni, ε-primitive, monadi, ludica e canonicalizzazione di gauge."
status: regression-only
slug: "/it/docs/stdlib/action"
locale: "it"
canonicalId: "stdlib/action"
canonicalSha256: "4d1dee639d8c8bf5"
---

# `core.action` — le attuazioni Diakrisis lato DC {#core-action-the-dc-side-diakrisis-enactments}

Il modulo `core.action` è la metà **Dependency-Centric (DC)**
della dualità AC/OC di Verum. Laddove `core.math` fornisce gli *oggetti* —
articolazioni, teoremi, strutture matematiche — `core.action`
fornisce le *azioni*: il registro operativo di *quale ε-primitiva
è stata attivata* per ciascuna articolazione.

Le due metà sono collegate dal Teorema di Diakrisis 108.T (la
dualità di Morita AC/OC): ogni articolazione `α` possiede un'attuazione
canonica `ε(α)`, e ogni attuazione trasporta un'unica
articolazione. L'aggiunzione α ⊣ ε è realizzata in Verum tramite la
coppia di operatori `epsilon` / `alpha_of`, con l'identità di unità
imposta dal kernel e l'identità di counità testimoniata a meno della
canonicalizzazione di gauge.

Per la trattazione concettuale si veda
[Verifica → actic-dual](../verification/actic-dual.md). Questa
pagina documenta la superficie effettiva della libreria standard.

## 1. Le otto ε-primitive {#1-the-eight-ε-primitives}

Il lato DC riconosce otto ε-primitive — le sette primitive attiche
canoniche di Diakrisis più `EpsilonClassify` per la classificazione
ontologica:

```verum
public type Primitive is
    EpsilonMath        // articola un'asserzione matematica
  | EpsilonCompute     // esegue una computazione
  | EpsilonObserve     // registra un'osservazione
  | EpsilonProve       // costruisce una prova
  | EpsilonDecide      // prende una decisione (algoritmica)
  | EpsilonTranslate   // mappa tra presentazioni
  | EpsilonConstruct   // costruisce un testimone
  | EpsilonClassify;   // colloca un elemento in una tassonomia
```

Ogni variante reca il prefisso `Epsilon`, e ve ne sono otto in
totale — `EpsilonClassify` deve essere gestita insieme alle sette
primitive classiche in un `match` esaustivo.

Ogni azione nel sistema si eleva a *una e una sola* primitiva. Il
controllo di audit `verum audit --epsilon` elenca ogni marcatore
`@enact(epsilon = ...)` raggruppato per primitiva — la controparte
lato DC di `--framework-axioms`.

## 2. I quattro tipi fondamentali {#2-the-four-core-types}

Accanto a `Primitive` qui sopra, `core.action` definisce tre tipi di dato
fondamentali — `Enactment` (`core.action.enactments`), `Articulation`
(`core.action.articulation`) ed `EffectKind` (`core.action.effects`):

```verum
// Un'attuazione è una sequenza nominata di primitive con un rango di
// attivazione e l'articolazione che attua.
public type Enactment is {
    name:            Text,
    steps:           List<Primitive>,
    activation_rank: Int,
    articulation:    Articulation,
};

public type Articulation is {
    framework: Text,                // es. "lurie_htt"
    citation:  Text,                // es. "HTT 6.2.2.7"
    lineage:   Text,
};

// Otto effetti denominati in base alla famiglia monadica che ciascuno denota.
public type EffectKind is
    PureEffect
  | ReaderEffect
  | WriterEffect
  | ProbabilityEffect
  | ListEffect
  | StateEffect
  | ExceptionEffect
  | IoEffect;
```

`Enactment` associa un'`Articulation` (ciò che viene asserito) alla sua
sequenza ordinata `steps: List<Primitive>` (come viene attuato) e ad
`activation_rank: Int`. La canonicalizzazione di gauge per l'identità di
counità è fornita separatamente da `core.action.gauge.canonicalise`.

## 3. Protocolli monadici — l'infrastruttura categoriale {#3-monad-protocols-the-categorical-infrastructure}

`core.action.effects` fornisce tre protocolli monadici usati dal
catalogo di effetti di Kleisli:

```verum
public type EffectMonad is protocol {
    fn pure<A>(self, a: A) -> Self;
    fn bind<A, B>(self, f: fn(A) -> Self) -> Self;
};

public type StrongMonad is protocol {
    fn strength<A, B>(self, a: A) -> Self;
};

public type Commutative is protocol {};
```

I tipi di dato monadici concreti e gli operatori autonomi risiedono in
`core/action/monads/`:

| File | Tipo | Cosa fa |
|------|------|---------|
| `monads/pure.vr` | `Pure<A>` | monade identità `Identity(A)` (commutativa) |
| `monads/reader.vr` | `Reader<R, A>` | propaga un ambiente di sola lettura `R` attraverso le attuazioni (commutativa) |
| `monads/writer.vr` | `Writer<W, A>` | accumula un output monoidale `W` lungo catene di attuazione (commutativa quando `W` è commutativo) |
| `monads/state.vr` | `State<S, A>` | passa uno stato di tipo `S` da una computazione alla successiva e produce un valore di tipo `A` (non commutativa) |
| `monads/probability.vr` | `Probability<A>` | distribuzioni discrete finite pesate (commutativa sotto tensore indipendente) |
| `monads/quantum.vr` | `Quantum<A>` | monade di effetto quantistico pesato dall'ampiezza |
| `monads/nondeterm.vr` | `Nondeterm<A>` | enumera alternative finite in ordine (commutativa) |
| `monads/exception.vr` | `Exception<E, A>` | monade di fallimento a cortocircuito `Throw(E) \| Done(A)` (non commutativa) |
| `monads/io.vr` | `Io<A>` | effetto I/O differito a runtime (non commutativa) |

`state_run` restituisce il valore calcolato seguito dallo stato finale. In questo esempio, `state_modify` incrementa l'input e `state_bind` passa lo stato aggiornato a `state_get`. La chiamata `value_and_state(18)` restituisce `(20, 20)`.

```verum
mount core.action.monads.state.{State, state_bind, state_get, state_modify, state_run};

fn add_two(value: Int) -> Int { value + 2 }

fn read_updated(_unit: ()) -> State<Int, Int> { state_get<Int>() }

fn value_and_state(initial: Int) -> (Int, Int) {
    let update: State<Int, ()> = state_modify(add_two);
    state_run(state_bind(update, read_updated), initial)
}
```

`state_get` duplica il valore in ingresso attraverso la propria implementazione di `Clone`. Un clone può trasportare un riferimento condiviso già memorizzato in tale valore. Restituire un riferimento a un campo inline dello stato sopravvivrebbe all'invocazione e viene rifiutato. Se la stessa computazione locale viene passata due volte a `state_run`, la seconda chiamata può segnalare una possibile scrittura. Per una computazione copiabile, vincola la sua seconda copia prima della prima chiamata.

`nondeterm_map(m, f)` chiama `f` una volta per candidato e ne preserva l'ordine.
`nondeterm_bind(m, f)` concatena nello stesso ordine le alternative restituite da
ciascuna chiamata. Le alternative vuote non contribuiscono alcun valore. Entrambe le
funzioni inferiscono il tipo chiamabile da una funzione nominata o da una closure. Un
riferimento restituito da un input o da una cattura deve sopravvivere al risultato
che lo memorizza.

`nondeterm_strength` e `prob_strength` prendono in prestito il loro input condiviso e
chiamano la sua implementazione di `Clone` per ciascuna alternativa. Le alternative
mantengono il loro ordine e ciascuna probabilità conserva il proprio peso. Se un clone
contiene un riferimento alla propria sorgente, mantieni viva la sorgente mentre usi il
risultato. `prob_bind` moltiplica ogni peso esterno per il peso dell'esito interno
corrispondente. `writer_bind` combina l'output precedente con l'output della callback
in quell'ordine.

## 4. Ludica — struttura interattiva delle prove {#4-ludics-interactive-proof-structure}

`core.action` fornisce uno strato di **ludica** (la teoria delle prove
basata sull'interazione di Girard) che espone i *giochi* come oggetti di prima classe:

```verum
public type Locus is protocol {
    fn is_positive(self) -> Bool;
};

public type Design is protocol {
    fn source(self) -> Locus;
    fn target(self) -> Locus;
};

public type Dessein is protocol {};

// Due loci e i siti di corecursione attraversati da un controllo di produttività.
public type LazyDesign is {
    source_locus: Text,
    target_locus: Text,
    corec_calls:  List<CorecursiveCall>,
};
```

Due verdetti a profondità limitata in `core.action.ludics_lazy`:

| Verdetto | Varianti e significato |
|----------|------------------------|
| `CutElimVerdict` | `Normalised { steps_taken: Int }` / `DepthExceeded` / `NotBisimilar` — esito di `bounded_cut_elim` (profondità predefinita `CUT_ELIM_DEFAULT_DEPTH = 1000`). |
| `OrthogonalityVerdict` | `Orthogonal` / `NonOrthogonal` / `DepthBoundReached` — esito di `orthogonal`. |

Lo strato di ludica è utilizzato dalla strategia di verifica `coherent`
([gradual-verification](../verification/gradual-verification.md))
per riconoscere i giochi bidirezionali α/ε.

## 5. Canonicalizzazione di gauge — il testimone della counità {#5-gauge-canonicalisation-the-counit-witness}

La canonicalizzazione sostituisce ogni sequenza consecutiva di passi `EpsilonObserve`
con una singola osservazione e preserva l'ordine delle altre primitive.
Un'attuazione vuota diventa l'identità di rango zero per la sua articolazione
originale. Un'attuazione non vuota conserva il proprio rango e la propria articolazione.

`gauge_equivalent` confronta i ranghi di attivazione e le sequenze ordinate di
primitive di due forme canoniche. Leggi il rango con `activation_rank()`, la
lunghezza con `step_count()` e una singola primitiva con `step(index)`. Gli
indici partono da zero. Un indice esterno alla sequenza restituisce `Maybe.None`.

```verum
public fn canonicalise(e: Enactment) -> Enactment;
public fn gauge_equivalent(a: Enactment, b: Enactment) -> Bool;
public fn is_canonical(e: Enactment) -> Bool;
public fn canonical_size(e: Enactment) -> Int;
public fn canonicalise_idempotent(e: Enactment) -> Bool;
```

Il controllo di audit `verum audit --round-trip` attraversa il percorso
andata-ritorno α ⊣ ε di ogni teorema e segnala l'appartenenza alla classe di
equivalenza canonica di gauge.

## 6. `AuditVerdict`, `ConsistencyReport` e `CoherenceMonitor` {#6-auditverdict-consistencyreport-and-coherencemonitor}

`core.action.verify` espone lo strato di *audit* lato DC:

```verum
public type AuditVerdict is
    Consistent
  | TooWeak
  | TooStrong
  | GaugeMismatch;

// Entrambi hanno ambito limitato a una sola epsilon, ed entrambi contano anziché raccogliere.
public type ConsistencyReport is {
    epsilon:          Text,
    declared_count:   Int,
    consistent_count: Int,
    divergent_count:  Int,
};

public type CoherenceMonitor is {
    epsilon:        Primitive,
    representative: Maybe<Enactment>,   // la prima attuazione coerente
    consistent:     Int,
    divergent:      Int,
};

public fn verify_epsilon(declared: Primitive, observed: Enactment)
    -> AuditVerdict;
public fn gauge_consistency(epsilon: Primitive, observed: List<Enactment>)
    -> ConsistencyReport;
public fn monitor_new(epsilon: Primitive) -> CoherenceMonitor;
public fn monitor_observe(m: &mut CoherenceMonitor, e: Enactment) -> Bool;
public fn monitor_report(m: &CoherenceMonitor) -> ConsistencyReport;
public fn monitor_is_coherent(m: &CoherenceMonitor) -> Bool;
```

Nessuno dei due tipi aggrega tra primitive diverse: un report riguarda una
singola ε, nominata nel proprio campo `epsilon`, e i conteggi sono `Int`
anziché liste di totali per primitiva o per framework. Non esiste alcuna
lista `gauge_violations` — una divergenza incrementa `divergent_count`, e
l'attuazione conservata è `representative`, la prima attuazione coerente
rispetto alla quale sono state giudicate tutte le altre.

## 7. Riferimenti incrociati {#7-cross-references}

- [Verifica → actic-dual](../verification/actic-dual.md) —
  il teorema di dualità.
- [Verifica → gradual-verification](../verification/gradual-verification.md)
  — le strategie `coherent_static` / `coherent_runtime` / `coherent`
  che consumano `core.action`.
- [Strumenti → CLI](../tooling/cli.md#audit-subcommands) — i
  controlli di audit `--epsilon` e `--coherent`.
- [Verifica → coherence](../verification/coherence.md) — lo
  strato operativo di coerenza.
- [Stdlib → math](./math.md) — il compagno lato AC (gli
  *oggetti* a cui si rivolgono le attuazioni).
