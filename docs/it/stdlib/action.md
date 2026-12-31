---
sidebar_position: 25
title: "core.action — attuazioni Diakrisis lato DC"
description: "La metà Dependency-Centric della dualità AC/OC: ε-primitive, articolazioni, attuazioni, canonicalizzazione di gauge, monadi di Kleisli, ludica limitata e monitoraggio della coerenza."
status: partial
status_detail: "I test di conformità dell'interprete passano su tutti i sottomoduli di core.action (primitives, articulation, enactments, gauge, verify, effects, ludics, ludics_lazy e le suite di monadi: candidates, exception, nondeterm, probability, pure, quantum, reader, state, writer); gauge e verify dispongono anche di evidenze LLVM native. I combinatori bind sui puntatori a funzione restano soggetti alle restrizioni sui vincoli di effetto."
slug: "/it/docs/stdlib/action"
locale: "it"
canonicalId: "stdlib/action"
canonicalSha256: "ad9b515632908ff9"
---

# `core.action` — le attuazioni Diakrisis lato DC {#core-action-the-dc-side-diakrisis-enactments}

`core.action` è la metà **Dependency-Centric (DC)** della dualità AC/OC di
Verum. Laddove [`core.math`](./math.md) definisce gli *oggetti* —
articolazioni, teoremi e strutture matematiche — `core.action` definisce le
*azioni*: il registro operativo di quali ε-primitive siano state attuate, come
le attuazioni si compongano e si canonicalizzino a meno di gauge, come le
famiglie di monadi di Kleisli classifichino la coerenza concorrente e come le
interazioni di ludica limitata decidano l'ortogonalità.

- **Livello di ring:** Ring 3 (`runtime`) in `core/rings.toml`.
- **Percorso di mount:** `core.action` (sottomoduli `primitives`,
  `articulation`, `enactments`, `gauge`, `verify`, `effects`, `ludics`,
  `ludics_lazy` e `monads`).
- **Quando scegliere `core.action` rispetto alle alternative:** usare
  `core.action` per i record operativi di attuazione, l'equivalenza di gauge,
  gli audit delle ε-primitive, i modelli delle leggi delle monadi di Kleisli e
  l'eliminazione dei tagli nella ludica. Per l'iniezione delle dipendenze
  applicative usare [`core.context`](./context.md); per i contenitori di uso
  quotidiano e la gestione degli errori usare `List`, `Maybe` e `Result` in
  [`core.base`](./base.md).

Le due metà della dualità AC/OC sono collegate dal Teorema di Diakrisis 108.T
(dualità di Morita AC/OC): ogni `Articulation` α possiede un'auto-attuazione
sintattica canonica `epsilon(α)`, e ogni `Enactment` trasporta un'unica
`Articulation` recuperata tramite `alpha_of(e)`. L'identità di unità `α ⊣ ε`
vale direttamente, mentre l'identità di counità è testimoniata a meno della
canonicalizzazione di gauge tramite `core.action.gauge`.

Per il quadro concettuale si veda
[Verifica → actic-dual](../verification/actic-dual.md).

## Scegliere un sottomodulo `core.action` {#choosing-an-action-submodule}

| Obiettivo | Inizia da | Tipi e punti di ingresso principali |
|---|---|---|
| Registrare ε-primitive, comporre attuazioni e verificare la coerenza di gauge | `primitives`, `articulation`, `enactments`, `gauge`, `verify` | `Primitive`, `Articulation`, `Enactment`, `canonicalise`, `gauge_equivalent`, `CoherenceMonitor`, `ConsistencyReport` |
| Classificare la commutatività degli effetti e le leggi delle monadi di Kleisli | `effects`, `monads` | `EffectMonad`, `StrongMonad`, `Commutative`, `EffectKind`, modelli concreti `Pure`/`Reader`/`Writer`/`State`/`Io` |
| Verificare ortogonalità ed eliminazione dei tagli nella ludica limitata in stile Girard | `ludics`, `ludics_lazy` | `Locus`, `Design`, `LazyDesign`, `bounded_cut_elim`, `OrthogonalityVerdict` |
| DI o gestione degli errori quotidiana nelle app (non record Diakrisis) | [`core.context`](./context.md) / [`core.base`](./base.md) | `using [...]` / `provide`, `Maybe<T>`, `Result<T, E>` |

## Panoramica dei moduli {#module-overview}

| Sottomodulo | Ruolo |
| --- | --- |
| `core.action.primitives` | Otto ε-primitive (`Primitive`), tag testuali canonici e sei predicati di classificazione |
| `core.action.articulation` | Record `Articulation`, costruttori Actic grezzi, uguaglianza strutturale e formattazione |
| `core.action.enactments` | Composizione di `Enactment` (`compose`, `enact_then`, `enact_par`), modalità di attivazione, autopoiesi e operatori di aggiunzione `α ⊣ ε` |
| `core.action.gauge` | Canonicalizzazione di gauge (`canonicalise`), verifica di equivalenza (`gauge_equivalent`) e predicati di idempotenza |
| `core.action.verify` | Verdetti di audit (`AuditVerdict`), `gauge_consistency` in batch e `CoherenceMonitor` in streaming |
| `core.action.effects` | Protocolli di monadi di Kleisli (`EffectMonad`, `StrongMonad`, `Commutative`), `EffectKind`, `EffectEpsilon` e teoremi di commutatività |
| `core.action.ludics` | Protocolli di ludica in stile Girard (`Locus`, `Design`, `Dessein`), gate limitati di eliminazione dei tagli e teoremi di ortogonalità |
| `core.action.ludics_lazy` | `LazyDesign` coinduttivo, `CUT_ELIM_DEFAULT_DEPTH`, `bounded_cut_elim` e `OrthogonalityVerdict` a tre valori |
| `core.action.monads` | Monadi forti concrete (`Pure`, `Reader`, `Writer`, `State`, `Probability`, `Quantum`, `Exception`, `Nondeterm`, `Io`) con modelli delle leggi del primo ordine |

## Avvio rapido {#quick-start}

```verum
mount core.action.primitives.{Primitive};
mount core.action.articulation.{articulation_new};
mount core.action.enactments.{
    alpha_epsilon_alpha_roundtrip,
    compose,
    epsilon,
    is_adjoint,
    primitive_enact,
};
mount core.action.gauge.{canonicalise, gauge_equivalent};
mount core.action.verify.{monitor_is_coherent, monitor_new, monitor_observe, monitor_report};

fn main() {
    // 1. Testimoniare il round-trip dell'aggiunzione α ⊣ ε
    let alpha = articulation_new("lurie_htt", "HTT 6.2.2.7", "descent");
    let self_enacted = epsilon(alpha.clone());
    assert(is_adjoint(alpha.clone(), self_enacted));
    assert(alpha_epsilon_alpha_roundtrip(alpha));

    // 2. Comporre attuazioni primitive e canonicalizzare osservazioni consecutive
    let obs_twice = compose(
        primitive_enact(Primitive.EpsilonObserve),
        primitive_enact(Primitive.EpsilonObserve),
    );
    let obs_once = primitive_enact(Primitive.EpsilonObserve);
    assert(gauge_equivalent(obs_twice.clone(), obs_once.clone()));
    assert_eq(canonicalise(obs_twice.clone()).step_count(), 1);

    // 3. Tracciare la coerenza di gauge su un flusso di attuazioni
    let mut mon = monitor_new(Primitive.EpsilonObserve);
    assert(monitor_observe(&mut mon, obs_twice));
    assert(monitor_observe(&mut mon, obs_once));
    assert(monitor_is_coherent(&mon));
    assert_eq(monitor_report(&mon).consistent_count, 2);
}
```

## 1. Primitive e articolazioni {#1-primitives-and-articulations}

### `core.action.primitives` {#core-action-primitives}

Il lato DC riconosce otto ε-primitive — le sette primitive Actic canoniche di
Diakrisis più `EpsilonClassify` per i compiti di classificazione ontologica
(sussunzione, controlli di istanza e attraversamenti di tassonomie). Ogni
variante reca il prefisso `Epsilon` e deve essere gestita in un `match`
esaustivo:

```verum
@derive(Clone)
public type Primitive is
    EpsilonMath
  | EpsilonCompute
  | EpsilonObserve
  | EpsilonProve
  | EpsilonDecide
  | EpsilonTranslate
  | EpsilonConstruct
  | EpsilonClassify;
```

`Primitive` implementa `Clone`, `Copy`, `PartialEq`, `Eq`, `Display`
(restituisce il tag ε canonico da `primitive_as_text`) e `Debug` (restituisce il
nome della variante).

| Variante | `primitive_as_text` | Predicati di classificazione che restituiscono `true` | Ruolo |
| --- | --- | --- | --- |
| `Primitive.EpsilonMath` | `"ε_math"` | `is_constructive` | Articola un'asserzione matematica |
| `Primitive.EpsilonCompute` | `"ε_compute"` | `is_constructive` | Esegue un calcolo |
| `Primitive.EpsilonObserve` | `"ε_observe"` | `is_observational` | Registra un'osservazione |
| `Primitive.EpsilonProve` | `"ε_prove"` | `is_proof_producing` | Costruisce una dimostrazione |
| `Primitive.EpsilonDecide` | `"ε_decide"` | `is_decision_point` | Esegue una decisione algoritmica |
| `Primitive.EpsilonTranslate` | `"ε_translate"` | `is_translation` | Mappa tra presentazioni |
| `Primitive.EpsilonConstruct` | `"ε_construct"` | `is_constructive` | Costruisce un testimone esplicito |
| `Primitive.EpsilonClassify` | `"ε_classify"` | `is_classification` | Classifica in un'ontologia o tassonomia |

| Funzione | Firma | Comportamento |
| --- | --- | --- |
| `primitive_as_text` | `fn(e: Primitive) -> Text` | Tag Unicode ε canonico (`"ε_math"`, `"ε_compute"`, …) |
| `is_observational` | `fn(e: Primitive) -> Bool` | `true` solo per `EpsilonObserve` |
| `is_constructive` | `fn(e: Primitive) -> Bool` | `true` per `EpsilonConstruct`, `EpsilonMath` ed `EpsilonCompute` |
| `is_proof_producing` | `fn(e: Primitive) -> Bool` | `true` solo per `EpsilonProve` |
| `is_decision_point` | `fn(e: Primitive) -> Bool` | `true` solo per `EpsilonDecide` |
| `is_translation` | `fn(e: Primitive) -> Bool` | `true` solo per `EpsilonTranslate` |
| `is_classification` | `fn(e: Primitive) -> Bool` | `true` solo per `EpsilonClassify` |
| `primitive_eq` | `fn(a: Primitive, b: Primitive) -> Bool` | Uguaglianza tramite confronto del tag ε canonico |

Il gate di audit della CLI `verum audit --epsilon` enumera ogni marcatore
`@enact(epsilon = ...)` raggruppato per primitiva — la controparte lato DC di
`--framework-axioms`.

### `core.action.articulation` {#core-action-articulation}

`Articulation` è la proiezione sintattica a runtime di un assioma di framework o
di una primitiva Actic, che abbina nome del framework, citazione e lignaggio.
Implementa `Clone`, `PartialEq`, `Eq`, `Hash`, `Display` (restituisce
`"<framework>:<lineage>"`) e `Debug`.

```verum
@derive(Clone)
public type Articulation is {
    public framework: Text,
    public citation:  Text,
    public lineage:   Text,
};
```

| Funzione | Firma | Comportamento |
| --- | --- | --- |
| `articulation_new` | `fn(framework: Text, citation: Text, lineage: Text) -> Articulation` | Costruisce direttamente un'articolazione |
| `raw_actic_articulation` | `fn() -> Articulation` | Articolazione Actic neutra (`framework: "actic.raw"`, `lineage: "actic.raw"`) usata per attuazioni nude |
| `primitive_articulation` | `fn(p: Primitive) -> Articulation` | Articolazione Actic grezza il cui `lineage` è `primitive_as_text(p)` |
| `articulation_eq` | `fn(a: Articulation, b: Articulation) -> Bool` | Uguaglianza strutturale campo per campo su `framework`, `citation` e `lineage` |
| `articulation_as_text` | `fn(a: Articulation) -> Text` | Restituisce `"<framework>:<lineage>"` |
| `is_raw_actic` | `fn(a: Articulation) -> Bool` | `true` se e solo se `a.framework == "actic.raw"` |

## 2. Attuazioni e l'aggiunzione α ⊣ ε {#2-enactments-and-the-α-ε-adjunction}

`core.action.enactments` definisce `Enactment`, i relativi operatori di
composizione e attivazione, la chiusura autopoietica e i testimoni
dell'aggiunzione `α ⊣ ε`. `Enactment` implementa `Clone`, `PartialEq`, `Eq`,
`Display` e `Debug`.

```verum
@derive(Clone)
public type Enactment is {
    name:            Text,
    steps:           List<Primitive>,
    activation_rank: Int,
    articulation:    Articulation,
};
```

### Metodi su `Enactment` {#methods-on-enactment}

| Metodo | Firma | Comportamento |
| --- | --- | --- |
| `step_count` | `fn(&self) -> Int` | Numero di primitive registrate in `steps` |
| `step` | `fn(&self, index: Int) -> Maybe<Primitive>` | Accessore di primitiva a base zero; restituisce `Maybe.None` fuori dai limiti |
| `activation_rank` | `fn(&self) -> Int` | Rango di attivazione corrente |

### Costruttori, composizione, attivazione e aggiunzione {#constructors-composition-activation-and-adjunction}

| Elemento | Firma | Semantica |
| --- | --- | --- |
| `primitive_enact` | `fn(e: Primitive) -> Enactment` | Attuazione a passo singolo di rango `0` con `primitive_articulation(e)` |
| `identity_enact` | `fn() -> Enactment` | Attuazione vuota (`name: "id_ε"`, rango `0`, `raw_actic_articulation()`) |
| `compose` | `fn(a: Enactment, b: Enactment) -> Enactment` | Composizione sequenziale (`"a ∘ b"`): concatena `steps`, prende il `max` di `activation_rank` e risolve `articulation` tramite la regola di assorbimento sotto |
| `enact_then` | `fn(a: Enactment, b: Enactment) -> Enactment` | Alias con grafia Diakrisis per `compose` |
| `enact_par` | `fn(a: Enactment, b: Enactment) -> Enactment` | Composizione parallela (`"a ∥ b"`): delega attualmente passi, rango e articolazione a `compose` preservando l'intento semantico parallelo in `name` |
| `activation` | `fn(e: Enactment) -> Enactment` | Incrementa `activation_rank` di `1` |
| `activate` | `fn(e: Enactment) -> Enactment` | Alias per `activation` |
| `activation_iterate` | `fn(e: Enactment, k: Int) -> Enactment` | Aggiunge `k` ad `activation_rank`; restituisce `e.clone()` invariato quando `k <= 0` |
| `activate_n` | `fn(e: Enactment, n: Int) -> Enactment` | Alias per `activation_iterate` |
| `AUTOPOIETIC_THRESHOLD` | `public let AUTOPOIETIC_THRESHOLD: Int = 64` | `activation_rank` minimo richiesto per la chiusura autopoietica |
| `is_autopoietic` | `fn(e: Enactment) -> Bool` | `true` se e solo se `e.activation_rank >= AUTOPOIETIC_THRESHOLD` |
| `autopoiesis` | `fn(e: Enactment) -> Enactment` | Restituisce la forma normale di gauge di `e` quando vale `is_autopoietic(e)`; altrimenti restituisce `e` invariato |
| `epsilon` | `fn(alpha: Articulation) -> Enactment` | Auto-attuazione sintattica `ε(α)` con `steps` vuoto, rango `0` e `articulation: alpha` |
| `alpha_of` | `fn(e: Enactment) -> Articulation` | Aggiunto sinistro che restituisce `e.articulation` |
| `is_adjoint` | `fn(alpha: Articulation, e: Enactment) -> Bool` | Testimone di unità/counità: `true` se e solo se `articulation_eq(alpha, alpha_of(e))` |
| `alpha_epsilon_alpha_roundtrip` | `fn(alpha: Articulation) -> Bool` | Verifica `articulation_eq(alpha, alpha_of(epsilon(alpha)))` |
| `epsilon_alpha_epsilon_roundtrip_for_auto_induced` | `fn(e: Enactment) -> Bool` | Verifica che `e` corrisponda a `epsilon(alpha_of(e))` su `activation_rank` e `articulation` |

**Assorbimento dell'articolazione in `compose` ed `enact_par`:** se uno dei due
operandi reca un'articolazione Actic grezza (`is_raw_actic`), vince l'operando
articolato. Se entrambi gli operandi recano articolazioni non grezze uguali, tale
articolazione viene preservata. Se entrambi recano articolazioni non grezze
distinte, l'attuazione composta si reimposta su `raw_actic_articulation()` per
segnalare la discordanza tra articolazioni.

## 3. Catalogo delle monadi di Kleisli (`core.action.effects`) {#3-kleisli-monad-catalogue-core-action-effects}

:::note{title="Monadi di Kleisli vs proprietà computazionali"}
Verum **non** dispone di effetti algebrici; il compilatore traccia gli effetti
collaterali a tempo di compilazione tramite **proprietà computazionali**
(`Pure`, `IO`, `Async`, `Fallible`, `Mutates`). `core.action.effects` è il
catalogo categoriale delle monadi di Kleisli dal Teorema 17.T1 e Corollario
17.C2 di Diakrisis, che classifica le famiglie di monadi per commutatività
tensoriale e coordinata ε ai fini del ragionamento `@verify(coherent)`.
:::

### Protocolli di monade {#monad-protocols}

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

### Tipi e funzioni di classificazione a runtime {#runtime-classifier-types-and-functions}

`EffectKind` enumera le otto famiglie standard di monadi e implementa `Clone`,
`Copy`, `PartialEq`, `Eq`, `Display` e `Debug`. `EffectEpsilon` classifica il
relativo bucket strutturale di coordinata ε Diakrisis (`EpsZero`, `EpsOmega` o
`EpsOmegaPlusOne`).

| Variante `EffectKind` | `effect_kind_name` | `Display` | `is_commutative_effect` | `effect_epsilon` | `effect_epsilon_coord` |
| --- | --- | --- | --- | --- | --- |
| `EffectKind.PureEffect` | `"Pure"` | `"pure"` | `true` | `EffectEpsilon.EpsZero` | `"0"` |
| `EffectKind.ReaderEffect` | `"Reader"` | `"reader"` | `true` | `EffectEpsilon.EpsOmega` | `"ω"` |
| `EffectKind.WriterEffect` | `"Writer"` | `"writer"` | `true` | `EffectEpsilon.EpsOmega` | `"ω"` |
| `EffectKind.ProbabilityEffect` | `"Probability"` | `"probability"` | `true` | `EffectEpsilon.EpsOmega` | `"ω"` |
| `EffectKind.ListEffect` | `"List"` | `"list"` | `true` | `EffectEpsilon.EpsOmega` | `"ω"` |
| `EffectKind.StateEffect` | `"State"` | `"state"` | `false` | `EffectEpsilon.EpsOmegaPlusOne` | `"ω + 1"` |
| `EffectKind.ExceptionEffect` | `"Exception"` | `"exception"` | `false` | `EffectEpsilon.EpsOmegaPlusOne` | `"ω + 1"` |
| `EffectKind.IoEffect` | `"Io"` | `"io"` | `false` | `EffectEpsilon.EpsOmegaPlusOne` | `"ω + 1"` |

| Funzione | Firma | Comportamento |
| --- | --- | --- |
| `is_commutative_effect` | `fn(kind: EffectKind) -> Bool` | `true` per le cinque famiglie commutative; `false` per `StateEffect`, `ExceptionEffect` e `IoEffect` |
| `effect_epsilon` | `fn(kind: EffectKind) -> EffectEpsilon` | Bucket strutturale della coordinata ε |
| `effect_epsilon_coord` | `fn(kind: EffectKind) -> Text` | Rappresentazione Unicode (`"0"`, `"ω"`, `"ω + 1"`) |
| `effect_kind_name` | `fn(kind: EffectKind) -> Text` | Nome canonico in Title Case per l'audit e l'output JSON-RPC |
| `parallel_pair_coherent` | `fn(k1: EffectKind, k2: EffectKind) -> Bool` | `true` se e solo se sia `k1` sia `k2` sono commutative |
| `parallel_coherent` | `fn(kinds: List<EffectKind>) -> Bool` | `true` se e solo se ogni elemento soddisfa `is_commutative_effect` (la lista vuota restituisce `true`) |

### Teoremi di classificazione dimostrati {#proved-classification-theorems}

Tutte le asserzioni di classificazione per famiglia e il corollario sulla
coerenza concorrente a coppie sono dimostrati strutturalmente (`proof by auto`)
rispetto a `is_commutative_effect` ed `effect_epsilon`, contrassegnati con
`@framework(diakrisis, ...)`:

- `effect_pure_is_commutative` (`PureEffect`: commutativa, `EpsZero`)
- `effect_reader_is_commutative` (`ReaderEffect`: commutativa, `EpsOmega`)
- `effect_writer_commutative_iff_monoid_commutative` (`WriterEffect`: commutativa, `EpsOmega`)
- `effect_probability_is_commutative` (`ProbabilityEffect`: commutativa, `EpsOmega`)
- `effect_list_is_commutative` (`ListEffect`: commutativa, `EpsOmega`)
- `effect_state_is_not_commutative` (`StateEffect`: non commutativa, `EpsOmegaPlusOne`)
- `effect_exception_is_not_commutative` (`ExceptionEffect`: non commutativa, `EpsOmegaPlusOne`)
- `effect_io_is_not_commutative` (`IoEffect`: non commutativa, `EpsOmegaPlusOne`)
- `concurrent_coherence_under_commutativity` (`parallel_pair_coherent` simmetrico per qualsiasi coppia commutativa)

## 4. Monadi forti concrete (`core.action.monads`) {#4-concrete-strong-monads-core-action-monads}

`core.action.monads` fornisce tipi di dati concreti, combinatori di Kleisli
autonomi e modelli decidibili delle leggi del primo ordine con teoremi sulle
leggi delle monadi dimostrati (`proof by auto`) per ogni famiglia di monadi nel
catalogo, più `Quantum<A>`.

### Riferimento delle monadi concrete {#concrete-monad-reference}

| Sottomodulo | Tipo e rappresentazione | Commutativa / ν | Combinatori autonomi | Modello delle leggi del primo ordine e teoremi dimostrati |
| --- | --- | --- | --- | --- |
| `monads.pure` | `Pure<A> is Identity(A)` | Sì / `0` | `pure_unit`, `pure_bind`, `pure_strength`, `pure_extract`, `pure_eq` | `PureInt` (`pure_int_unit`, `pure_int_extract`, `pure_int_bind_add`); `pure_left_identity`, `pure_right_identity`, `pure_associativity`, `pure_commutativity` |
| `monads.reader` | `Reader<R, A> is { run: async fn(R) -> A }` | Sì / `ω` | `reader_unit`, `reader_ask`, `reader_bind`, `reader_strength`, `reader_run`, `reader_local` | `ReaderAffine` (`reader_affine_unit`, `reader_affine_run`, `reader_affine_bind`); `reader_left_identity`, `reader_right_identity`, `reader_associativity`, `reader_commutativity` |
| `monads.writer` | `Writer<W, A> is { public value: A, public output: W }` | Quando `W` commuta / `ω` | `writer_unit`, `writer_tell`, `writer_bind`, `writer_strength`, `writer_run`, `writer_censor` | `WriterInt` (`writer_int_unit`, `writer_int_bind`); `writer_left_identity`, `writer_right_identity`, `writer_associativity`, `writer_commutativity_iff_monoid_commutative` |
| `monads.state` | `State<S, A> is { run: async fn(S) -> (A, S) }` | No / `ω + 1` | `state_unit`, `state_get`, `state_put`, `state_modify`, `state_bind`, `state_strength`, `state_run`, `state_eval`, `state_exec` | `StateRes` (`state_unit_m`, `state_get_m`, `state_put_m`, `state_bind_shift`); `state_left_identity`, `state_right_identity`, `state_associativity`, `state_is_not_commutative`, `state_requires_sync_under_parallel` |
| `monads.probability` | `Probability<A> is { support: List<(A, Float)> }` | Sì / `ω` | `prob_unit`, `prob_bernoulli`, `prob_bind`, `prob_strength`, `prob_total_weight`, `prob_float_eq` | Algebra intera in punti base (`prob_unit_weight_bps`, `prob_product_weight_bps`, `prob_mass_mul`); `prob_left_identity`, `prob_right_identity`, `prob_associativity`, `prob_commutativity`, `prob_normalisation_invariant` |
| `monads.quantum` | `Quantum<A> is { state_tag: Text, value: A }` | Solo prima della misura / `ω` o `ω + 1` | `quantum_unit`, `quantum_bind`, `quantum_strength` | `QuantumState` (`q_unit_m`, `q_bind_shift`, `q_project_zero`, `q_dagger_m`); `quantum_left_identity`, `quantum_right_identity`, `quantum_associativity`, `quantum_tensor_commutativity`, `quantum_sequential_non_commutativity`, `quantum_dagger_compact_structure`, `quantum_cptp_factorisation` |
| `monads.exception` | `Exception<E, A> is Throw(E) \| Done(A)` | No / `ω + 1` | `exception_unit`, `exception_throw`, `exception_bind`, `exception_strength`, `exception_catch`, `exception_map_err`, `exception_is_done`, `exception_is_throw`, `exception_eq` | `ExcModel` (`exc_unit_m`, `exc_throw_m`, `exc_bind_m`, `exc_catch_m`); `exception_left_identity`, `exception_right_identity`, `exception_associativity`, `exception_is_not_commutative`, `exception_catch_throw`, `exception_catch_done` |
| `monads.nondeterm` | `Nondeterm<A> is { candidates: List<A> }` | Sì (multinsieme) / `ω` | `nondeterm_unit`, `nondeterm_zero`, `nondeterm_bind`, `nondeterm_strength`, `nondeterm_combine`, `nondeterm_from_list`, `nondeterm_to_list`, `nondeterm_count`, `nondeterm_is_empty`, `nondeterm_guard`, `nondeterm_map`, `nondeterm_count_eq` | Modello di cardinalità (`nd_unit_count`, `nd_zero_count`, `nd_bind_count`, `nd_combine_count`); `nondeterm_left_identity`, `nondeterm_right_identity`, `nondeterm_associativity`, `nondeterm_left_zero`, `nondeterm_combine_zero_left`, `nondeterm_combine_zero_right`, `nondeterm_is_commutative` |
| `monads.io` | `Io<A> is { thunk: async fn() -> A }` | No / `ω + 1` | `io_unit`, `io_bind`, `io_strength`, `io_map`, `io_then`, `io_defer`, `io_run`, `io_from_thunk` | `IoTraceModel` (`io_unit_m`, `io_emit_m`, `io_seq_m`); `io_left_identity`, `io_right_identity`, `io_associativity`, `io_is_not_commutative`, `io_then_is_bind_discard` |

### Esempio: propagare lo stato con `State<S, A>` {#example-threading-state-with-state}

`state_run` restituisce il valore calcolato seguito dallo stato finale. In questo
esempio, `state_modify` incrementa l'input e `state_bind` passa lo stato
aggiornato a `state_get`. Chiamare `value_and_state(18)` restituisce `(20, 20)`.

```verum
mount core.action.monads.state.{State, state_bind, state_get, state_modify, state_run};

fn add_two(value: Int) -> Int { value + 2 }

fn read_updated(_unit: ()) -> State<Int, Int> { state_get<Int>() }

fn value_and_state(initial: Int) -> (Int, Int) {
    let update: State<Int, ()> = state_modify(add_two);
    state_run(state_bind(update, read_updated), initial)
}
```

### Semantica di prestito, clonazione e ordinamento {#borrowing-cloning-and-ordering-semantics}

- `state_get` duplica il valore in ingresso tramite la sua implementazione di
  `Clone`. Un clone può trasportare un riferimento condiviso già memorizzato in
  quel valore. Restituire un riferimento a un campo inline dello stato
  sopravviverebbe all'invocazione e viene rifiutato. Se lo stesso calcolo locale
  viene passato due volte a `state_run`, la seconda chiamata può segnalare una
  possibile scrittura; per un calcolo copiabile, associare la seconda copia
  prima della prima chiamata.
- `nondeterm_map(m, f)` invoca `f` una volta per candidato e ne preserva
  l'ordine. `nondeterm_bind(m, f)` concatena nello stesso ordine le alternative
  restituite da ciascuna chiamata, e le alternative vuote non contribuiscono alcun
  valore. Entrambe inferiscono il tipo chiamabile da una funzione con nome o da
  una closure. Un riferimento restituito da un input o da una cattura deve
  vivere più a lungo del risultato che lo conserva.
- `nondeterm_strength` e `prob_strength` prendono in prestito il loro input
  condiviso (`&A`) e ne invocano l'implementazione `Clone` per ciascuna
  alternativa, conservando l'ordine dei candidati e i pesi di probabilità. Se un
  clone prende in prestito dalla propria sorgente, mantenere la sorgente in vita
  mentre si utilizza il risultato.
- `prob_bind` moltiplica ogni peso esterno per il peso del corrispondente esito
  interno senza unire valori duplicati. `prob_bernoulli(p)` limita `p` a `[0.0, 1.0]`.
- `writer_bind(m, f, combine)` passa l'output precedente come primo argomento a
  `combine` e l'output della callback come secondo.

## 5. Ludica ed eliminazione lazy limitata dei tagli {#5-ludics-and-bounded-lazy-cut-elimination}

`core.action` fornisce uno strato di **ludica** in due parti (la semantica delle
dimostrazioni basata sull'interazione di Girard) consumato dalla strategia di
verifica `coherent`
([gradual-verification](../verification/gradual-verification.md)).

### Superficie del protocollo (`core.action.ludics`) {#protocol-surface-core-action-ludics}

```verum
public type Locus is protocol {
    fn is_positive(self) -> Bool;
};

public type Design is protocol {
    fn source(self) -> Locus;
    fn target(self) -> Locus;
};

public type Dessein is protocol {};
```

| Elemento | Firma / Genere | Semantica |
| --- | --- | --- |
| `cut_elim_admits_normal_form_at` | `fn<D: Design>(d: &D, depth_budget: Int{>= 0}) -> Bool` | Verifica il budget positivo e la polarità del locus su un design |
| `ludics_budget_admits` | `fn(depth_budget: Int{>= 0}) -> Bool` | `depth_budget > 0` |
| `ludics_pair_orthogonal` | `fn(left_ok: Bool, right_ok: Bool) -> Bool` | Congiunzione dei gate di eliminazione dei tagli di entrambi i design |
| `designs_orthogonal_at` | `fn<D: Design>(d1: &D, d2: &D, depth_budget: Int{>= 0}) -> Bool` | Applica `cut_elim_admits_normal_form_at` a entrambi i design |
| `cut_elim_normal_form_exists` | `theorem` dimostrato | Un budget positivo con `steps_used <= depth_budget` ammette riduzione |
| `cut_elim_commutes_with_composition` | `theorem` dimostrato | I budget positivi si compongono additivamente restando ammissibili |
| `orthogonal_iff_cut_succeeds` | `theorem` dimostrato | Budget sinistro e destro positivi implicano `ludics_pair_orthogonal` |
| `ludics_perf_equivalence` | `theorem` dimostrato | La dualità di polarità è involutiva |
| `ludics_lazy_evaluation_required` | `theorem` dimostrato | La modalità cofix lazy esclude la valutazione eager |

### Eliminazione lazy limitata dei tagli (`core.action.ludics_lazy`) {#bounded-lazy-cut-elimination-core-action-ludicslazy}

Poiché i design della ludica possono ramificarsi all'infinito,
`core.action.ludics_lazy` rappresenta le strategie in modo lazy mediante tracce
di osservazione e testimoni di produttività provenienti da
`core.base.coinductive`.

```verum
@derive(Clone)
public type LazyDesign is {
    public source_locus: Text,
    public target_locus: Text,
    public corec_calls:  List<CorecursiveCall>,
};

public let CUT_ELIM_DEFAULT_DEPTH: Int = 1000;

@derive(Clone)
public type CutElimVerdict is
    | Normalised { public steps_taken: Int }
    | DepthExceeded
    | NotBisimilar;

@derive(Clone)
public type OrthogonalityVerdict is
    | Orthogonal
    | NonOrthogonal
    | DepthBoundReached;
```

`CutElimVerdict` implementa `Clone`, `PartialEq`, `Eq`, `Display`
(`"normalised after <N> steps"`, `"depth-exceeded"`, `"not-bisimilar"`) e
`Debug`. `OrthogonalityVerdict` implementa `Clone`, `Copy`, `PartialEq`, `Eq`,
`Display` (`"orthogonal"`, `"non-orthogonal"`, `"depth-bound-reached"`) e
`Debug`.

| Elemento | Firma | Semantica |
| --- | --- | --- |
| `lazy_design` | `fn(source_locus: Text, target_locus: Text, corec_calls: List<CorecursiveCall>) -> LazyDesign` | Costruisce un design lazy della ludica |
| `lazy_design_is_productive` | `fn(d: LazyDesign) -> Bool` | Verifica la guardia di `corec_calls` tramite `core.base.coinductive.check_productivity` |
| `CUT_ELIM_DEFAULT_DEPTH` | `public let CUT_ELIM_DEFAULT_DEPTH: Int = 1000` | Profondità di riduzione limitata predefinita |
| `bounded_cut_elim` | `fn(d1: LazyDesign, d2: LazyDesign, trace1: ObservationTrace, trace2: ObservationTrace, depth_bound: Int) -> CutElimVerdict` | Eliminazione dei tagli protetta dalla produttività: restituisce subito `DepthExceeded` se uno dei design non è produttivo; altrimenti esegue `bisimilar_up_to(trace1, trace2, depth_bound)` |
| `orthogonal` | `fn(d1: LazyDesign, d2: LazyDesign, trace1: ObservationTrace, trace2: ObservationTrace, depth_bound: Int) -> OrthogonalityVerdict` | Mappa `Normalised` in `Orthogonal`, `NotBisimilar` in `NonOrthogonal` e `DepthExceeded` in `DepthBoundReached` |
| `verdict_is_decided` | `fn(v: OrthogonalityVerdict) -> Bool` | `true` per `Orthogonal` e `NonOrthogonal`; `false` per `DepthBoundReached` |
| `verdict_is_depth_bound` | `fn(v: OrthogonalityVerdict) -> Bool` | `true` solo per `DepthBoundReached` |

Teoremi dimostrati (`proof by auto`) in `core.action.ludics_lazy`:
`bounded_cut_elim_sound`,
`depth_bound_reached_distinct_from_non_orthogonal` e
`productivity_gate_necessary`.

## 6. Canonicalizzazione di gauge (`core.action.gauge`) {#6-gauge-canonicalisation-core-action-gauge}

La canonicalizzazione sostituisce ogni sequenza di passi `EpsilonObserve`
consecutivi con una singola osservazione e preserva l'ordine di tutte le altre
primitive. Un'attuazione vuota diventa l'identità di rango zero (`name: "id_ε"`)
per la sua articolazione originale; un'attuazione non vuota mantiene il proprio
rango di attivazione e la propria articolazione con `name: "ε_canonical"`.

`gauge_equivalent` confronta i ranghi di attivazione e le sequenze ordinate di
primitive di due forme canoniche. Leggere il rango con `activation_rank()`, la
lunghezza con `step_count()` e una singola primitiva con `step(index)` (a base
zero; fuori dai limiti restituisce `Maybe.None`).

| Funzione | Firma | Semantica |
| --- | --- | --- |
| `canonicalise` | `fn(e: Enactment) -> Enactment` | Riduce `e` alla sua forma normale di gauge |
| `gauge_equivalent` | `fn(a: Enactment, b: Enactment) -> Bool` | `true` se e solo se `canonicalise(a)` e `canonicalise(b)` condividono rango e sequenza di primitive |
| `canonical_size` | `fn(e: Enactment) -> Int` | Numero di passi di `canonicalise(e)` |
| `is_canonical` | `fn(e: Enactment) -> Bool` | `true` se e solo se `e` coincide già con la propria forma canonica per rango e sequenza di passi |
| `canonicalise_idempotent` | `fn(e: Enactment) -> Bool` | Verifica a runtime che `canonicalise(canonicalise(e))` coincida con `canonicalise(e)` |

Il gate di audit `verum audit --round-trip` percorre il round-trip `α ⊣ ε` di
ogni teorema e segnala l'appartenenza alla classe di equivalenza canonica di
gauge.

## 7. Verdetti di audit e monitoraggio della coerenza (`core.action.verify`) {#7-audit-verdicts-and-coherence-monitoring-core-action-verify}

`core.action.verify` fornisce la verifica ε su una singola attuazione, i report
di consistenza di gauge in batch e un `CoherenceMonitor` in streaming.

```verum
public type AuditVerdict is
    Consistent
  | TooWeak
  | TooStrong
  | GaugeMismatch;

public type ConsistencyReport is {
    public epsilon:          Text,
    public declared_count:   Int,
    public consistent_count: Int,
    public divergent_count:  Int,
};

public type CoherenceMonitor is {
    epsilon:        Primitive,
    representative: Maybe<Enactment>,
    consistent:     Int,
    divergent:      Int,
};
```

| Funzione | Firma | Semantica |
| --- | --- | --- |
| `verdict_as_text` | `fn(v: AuditVerdict) -> Text` | Restituisce `"consistent"`, `"too-weak"`, `"too-strong"` o `"gauge-mismatch"` |
| `verify_epsilon` | `fn(declared: Primitive, observed: Enactment) -> AuditVerdict` | Canonicalizza `observed` e lo convalida rispetto a `declared` (vedere le regole sotto) |
| `gauge_consistency` | `fn(epsilon: Primitive, observed: List<Enactment>) -> ConsistencyReport` | Confronta ogni voce in `observed` rispetto alla prima voce canonicalizzata tramite `gauge_equivalent` |
| `autopoietic_flag` | `fn(e: Enactment) -> Bool` | Delega a `is_autopoietic(e)` |
| `monitor_new` | `fn(epsilon: Primitive) -> CoherenceMonitor` | Crea un monitor vuoto con `representative: Maybe.None` e conteggi a zero |
| `monitor_observe` | `fn(m: &mut CoherenceMonitor, e: Enactment) -> Bool` | La prima osservazione inizializza `representative` e restituisce `true`; le osservazioni successive incrementano `consistent` (`true`) o `divergent` (`false`) |
| `monitor_report` | `fn(m: &CoherenceMonitor) -> ConsistencyReport` | Crea un'istantanea del monitor in un `ConsistencyReport` |
| `monitor_is_coherent` | `fn(m: &CoherenceMonitor) -> Bool` | `true` se e solo se `m.divergent == 0` (vacuamente `true` quando vuoto) |

**Regole applicate da `verify_epsilon`:**

- `Primitive.EpsilonObserve`: restituisce `AuditVerdict.TooWeak` se qualsiasi
  passo nell'attuazione canonicalizzata è non osservazionale; altrimenti
  `Consistent`.
- `Primitive.EpsilonProve`: restituisce `AuditVerdict.TooStrong` se nessun passo
  soddisfa `is_proof_producing`; altrimenti `Consistent`.
- `Primitive.EpsilonConstruct`: restituisce `AuditVerdict.TooStrong` se
  l'attuazione canonicalizzata non è vuota e non contiene alcun passo che
  soddisfi `is_constructive`; altrimenti `Consistent`.
- `EpsilonMath`, `EpsilonCompute`, `EpsilonDecide`, `EpsilonTranslate` ed
  `EpsilonClassify`: restituiscono `AuditVerdict.Consistent`.

Né `ConsistencyReport` né `CoherenceMonitor` aggregano più primitive: ciascuno è
delimitato a un singolo `epsilon`, conta le attuazioni consistenti e divergenti
come campi `Int` e conserva soltanto la prima attuazione canonicalizzata come
`representative`.

:::tip{title="Evitare collisioni di omonimia con verdict_as_text"}
Anche `core.theory_interop.coord` definisce una funzione pubblica chiamata
`verdict_as_text` per `TranslationVerdict`. Quando si importano entrambi i
moduli nello stesso file, qualificare la chiamata
(`core.action.verify.verdict_as_text`) o importare solo la variante necessaria.
:::

## Limitazioni attuali {#current-limitations}

- **Composizione parallela strutturale:** `enact_par` fonde attualmente passi e
  rango di attivazione in modo identico a `compose`; l'interleaving distinto o
  la canonicalizzazione di gauge da calcolo di processi non è ancora
  implementata.
- **Portatori concreti delle monadi:** `Quantum<A>` avvolge attualmente uno
  `state_tag: Text` opaco e un portatore di valore `A` anziché vettori di
  ampiezza complessi su spazi di Hilbert, gate o primitive di misura fisica.
  `Probability<A>` modella soltanto supporti discreti finiti (nessuna
  distribuzione continua; vedere `core.math.giry` per le densità rispetto a una
  misura di riferimento).
- **Modelli delle leggi delle monadi del primo ordine:** i teoremi dimostrati
  sulle leggi delle monadi in `core.action.monads.*` vengono scaricati su
  modelli portatori decidibili del primo ordine (`PureInt`, `ReaderAffine`,
  `WriterInt`, `StateRes`, masse in punti base, `QuantumState`, `ExcModel`,
  conteggi di candidati, `IoTraceModel`) anziché sull'uguaglianza estensionale di
  funzioni di ordine superiore.
- **Ludica limitata:** l'eliminazione dei tagli e l'ortogonalità in
  `core.action.ludics_lazy` operano su tracce di osservazione a profondità
  finita limitate da `depth_bound`. `DepthExceeded` / `DepthBoundReached`
  viene restituito quando uno dei due design non supera il controllo di
  produttività (`!lazy_design_is_productive(...)`); le tracce produttive che
  concordano fino a `depth_bound` restituiscono
  `Normalised { steps_taken: depth_bound }` (`Orthogonal`).

## Stato {#status}

| Sottomodulo | Stato | Suite di conformità |
| --- | --- | --- |
| `primitives.vr` | **partial** | [core-tests/action/primitives](https://github.com/verum-lang/verum/tree/main/core-tests/action/primitives) |
| `articulation.vr` | **partial** | [core-tests/action/articulation](https://github.com/verum-lang/verum/tree/main/core-tests/action/articulation) |
| `enactments.vr` | **partial** | [core-tests/action/enactments](https://github.com/verum-lang/verum/tree/main/core-tests/action/enactments) |
| `gauge.vr` | **partial** | [core-tests/action/gauge](https://github.com/verum-lang/verum/tree/main/core-tests/action/gauge) |
| `verify.vr` | **partial** | [core-tests/action/verify](https://github.com/verum-lang/verum/tree/main/core-tests/action/verify) |
| `effects.vr` | **partial** | [core-tests/action/effects](https://github.com/verum-lang/verum/tree/main/core-tests/action/effects) |
| `ludics.vr` | **partial** | [core-tests/action/ludics](https://github.com/verum-lang/verum/tree/main/core-tests/action/ludics) |
| `ludics_lazy.vr` | **partial** | [core-tests/action/ludics_lazy](https://github.com/verum-lang/verum/tree/main/core-tests/action/ludics_lazy) |
| `monads/` | **partial** | [core-tests/action/monads](https://github.com/verum-lang/verum/tree/main/core-tests/action/monads) (`candidates`, `exception`, `nondeterm`, `probability`, `pure`, `quantum` e `writer` passano sotto l'interprete; `io` e `reader_state` restano non verificati) |

## Vedere anche {#see-also}

- [Verifica → actic-dual](../verification/actic-dual.md) — il teorema di dualità AC/OC.
- [Verifica → gradual-verification](../verification/gradual-verification.md) — le strategie di verifica `coherent_static`, `coherent_runtime` e `coherent`.
- [Verifica → coherence](../verification/coherence.md) — garanzie operative di coerenza.
- [Strumenti → CLI](../tooling/cli.md#audit-subcommands) — i gate di audit `--epsilon`, `--round-trip` e `--coherent`.
- [Stdlib → math](./math.md) — il modulo gemello lato OC ai cui oggetti si rivolgono le attuazioni.
- [Stdlib → theory interop](./theory-interop.md) — il ponte round-trip `oc_dc_bridge` e le coordinate MSFS.
