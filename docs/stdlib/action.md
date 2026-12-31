---
sidebar_position: 25
title: "core.action — DC-side Diakrisis enactments"
description: "The Dependency-Centric half of the AC/OC duality: ε-primitives, articulations, enactments, gauge canonicalisation, Kleisli monads, bounded ludics, and coherence monitoring."
status: partial
status_detail: "Interpreter conformance tests pass across all submodules of core.action (primitives, articulation, enactments, gauge, verify, effects, ludics, ludics_lazy, and monad suites: candidates, exception, nondeterm, probability, pure, quantum, reader, state, writer); gauge and verify also carry native LLVM evidence. Bind combinators over function pointers remain subject to effect-bound restrictions."
slug: /docs/stdlib/action
---

# `core.action` — the DC-side Diakrisis enactments

`core.action` is the **Dependency-Centric (DC)** half of Verum's
AC/OC duality. Where [`core.math`](./math.md) defines the *objects* —
articulations, theorems, and mathematical structures — `core.action`
defines the *actions*: the operational record of which ε-primitives
were enacted, how enactments compose and canonicalise up to gauge,
how Kleisli monad families classify concurrent coherence, and how
bounded ludics interactions decide orthogonality.

- **Ring layer:** Ring 3 (`runtime`) in `core/rings.toml`.
- **Mount path:** `core.action` (submodules `primitives`, `articulation`,
  `enactments`, `gauge`, `verify`, `effects`, `ludics`, `ludics_lazy`,
  and `monads`).
- **When to choose `core.action` vs alternatives:** use `core.action`
  for operational enactment records, gauge equivalence, ε-primitive
  audits, Kleisli monad law models, and ludics cut-elimination. For
  application dependency injection use [`core.context`](./context.md);
  for everyday containers and error handling use `List`, `Maybe`, and
  `Result` in [`core.base`](./base.md).

The two halves of the AC/OC duality are connected by Diakrisis
Theorem 108.T (AC/OC Morita duality): every `Articulation` α has a
canonical syntactic self-enactment `epsilon(α)`, and every `Enactment`
carries a unique `Articulation` recovered by `alpha_of(e)`. The
`α ⊣ ε` unit identity holds directly, and the counit identity is
witnessed up to gauge canonicalisation via `core.action.gauge`.

For the conceptual background see
[Verification → actic-dual](../verification/actic-dual.md).

## Choosing a `core.action` submodule {#choosing-an-action-submodule}

| Goal | Start with | Key types & entry points |
|---|---|---|
| Record ε-primitives, compose enactments, and verify gauge coherence | `primitives`, `articulation`, `enactments`, `gauge`, `verify` | `Primitive`, `Articulation`, `Enactment`, `canonicalise`, `gauge_equivalent`, `CoherenceMonitor`, `ConsistencyReport` |
| Classify effect commutativity and Kleisli monad laws | `effects`, `monads` | `EffectMonad`, `StrongMonad`, `Commutative`, `EffectKind`, concrete `Pure`/`Reader`/`Writer`/`State`/`Io` models |
| Check bounded Girard-style ludics orthogonality & cut-elimination | `ludics`, `ludics_lazy` | `Locus`, `Design`, `LazyDesign`, `bounded_cut_elim`, `OrthogonalityVerdict` |
| Everyday app DI or error handling (not Diakrisis records) | [`core.context`](./context.md) / [`core.base`](./base.md) | `using [...]` / `provide`, `Maybe<T>`, `Result<T, E>` |

## Module overview

| Submodule | Role |
| --- | --- |
| `core.action.primitives` | Eight ε-primitives (`Primitive`), canonical text tags, and six classification predicates |
| `core.action.articulation` | `Articulation` records, raw Actic constructors, structural equality, and formatting |
| `core.action.enactments` | `Enactment` composition (`compose`, `enact_then`, `enact_par`), activation modality, autopoiesis, and `α ⊣ ε` adjunction operators |
| `core.action.gauge` | Gauge canonicalisation (`canonicalise`), equivalence testing (`gauge_equivalent`), and idempotency predicates |
| `core.action.verify` | Audit verdicts (`AuditVerdict`), batch `gauge_consistency`, and streaming `CoherenceMonitor` |
| `core.action.effects` | Kleisli monad protocols (`EffectMonad`, `StrongMonad`, `Commutative`), `EffectKind`, `EffectEpsilon`, and commutativity theorems |
| `core.action.ludics` | Girard-style ludics protocols (`Locus`, `Design`, `Dessein`), bounded cut-elimination gates, and orthogonality theorems |
| `core.action.ludics_lazy` | Coinductive `LazyDesign`, `CUT_ELIM_DEFAULT_DEPTH`, `bounded_cut_elim`, and three-valued `OrthogonalityVerdict` |
| `core.action.monads` | Concrete strong monads (`Pure`, `Reader`, `Writer`, `State`, `Probability`, `Quantum`, `Exception`, `Nondeterm`, `Io`) with first-order law models |

## Quick start {#quick-start}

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
    // 1. Witness the α ⊣ ε adjunction round-trip
    let alpha = articulation_new("lurie_htt", "HTT 6.2.2.7", "descent");
    let self_enacted = epsilon(alpha.clone());
    assert(is_adjoint(alpha.clone(), self_enacted));
    assert(alpha_epsilon_alpha_roundtrip(alpha));

    // 2. Compose primitive enactments and canonicalise consecutive observations
    let obs_twice = compose(
        primitive_enact(Primitive.EpsilonObserve),
        primitive_enact(Primitive.EpsilonObserve),
    );
    let obs_once = primitive_enact(Primitive.EpsilonObserve);
    assert(gauge_equivalent(obs_twice.clone(), obs_once.clone()));
    assert_eq(canonicalise(obs_twice.clone()).step_count(), 1);

    // 3. Track gauge coherence across a stream of enactments
    let mut mon = monitor_new(Primitive.EpsilonObserve);
    assert(monitor_observe(&mut mon, obs_twice));
    assert(monitor_observe(&mut mon, obs_once));
    assert(monitor_is_coherent(&mon));
    assert_eq(monitor_report(&mon).consistent_count, 2);
}
```

## 1. Primitives and articulations

### `core.action.primitives`

The DC side recognises eight ε-primitives — the seven canonical
Diakrisis Actic primitives plus `EpsilonClassify` for ontology
classification tasks (subsumption, instance checks, and taxonomy
walks). Every variant carries the `Epsilon` prefix and must be
handled in an exhaustive `match`:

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

`Primitive` implements `Clone`, `Copy`, `PartialEq`, `Eq`, `Display`
(renders the canonical ε-tag from `primitive_as_text`), and `Debug`
(renders the variant name).

| Variant | `primitive_as_text` | Classification predicate(s) returning `true` | Role |
| --- | --- | --- | --- |
| `Primitive.EpsilonMath` | `"ε_math"` | `is_constructive` | Articulate a mathematical claim |
| `Primitive.EpsilonCompute` | `"ε_compute"` | `is_constructive` | Perform a computation |
| `Primitive.EpsilonObserve` | `"ε_observe"` | `is_observational` | Record an observation |
| `Primitive.EpsilonProve` | `"ε_prove"` | `is_proof_producing` | Construct a proof |
| `Primitive.EpsilonDecide` | `"ε_decide"` | `is_decision_point` | Perform an algorithmic decision |
| `Primitive.EpsilonTranslate` | `"ε_translate"` | `is_translation` | Map between presentations |
| `Primitive.EpsilonConstruct` | `"ε_construct"` | `is_constructive` | Build an explicit witness |
| `Primitive.EpsilonClassify` | `"ε_classify"` | `is_classification` | Classify within an ontology or taxonomy |

| Function | Signature | Behaviour |
| --- | --- | --- |
| `primitive_as_text` | `fn(e: Primitive) -> Text` | Canonical Unicode ε-tag (`"ε_math"`, `"ε_compute"`, …) |
| `is_observational` | `fn(e: Primitive) -> Bool` | `true` only for `EpsilonObserve` |
| `is_constructive` | `fn(e: Primitive) -> Bool` | `true` for `EpsilonConstruct`, `EpsilonMath`, and `EpsilonCompute` |
| `is_proof_producing` | `fn(e: Primitive) -> Bool` | `true` only for `EpsilonProve` |
| `is_decision_point` | `fn(e: Primitive) -> Bool` | `true` only for `EpsilonDecide` |
| `is_translation` | `fn(e: Primitive) -> Bool` | `true` only for `EpsilonTranslate` |
| `is_classification` | `fn(e: Primitive) -> Bool` | `true` only for `EpsilonClassify` |
| `primitive_eq` | `fn(a: Primitive, b: Primitive) -> Bool` | Equality via canonical ε-tag comparison |

The CLI audit gate `verum audit --epsilon` enumerates every
`@enact(epsilon = ...)` marker grouped by primitive — the DC-side
counterpart of `--framework-axioms`.

### `core.action.articulation`

`Articulation` is the runtime syntactic projection of a framework
axiom or Actic primitive, pairing a framework name, citation, and
lineage. It implements `Clone`, `PartialEq`, `Eq`, `Hash`, `Display`
(renders `"<framework>:<lineage>"`), and `Debug`.

```verum
@derive(Clone)
public type Articulation is {
    public framework: Text,
    public citation:  Text,
    public lineage:   Text,
};
```

| Function | Signature | Behaviour |
| --- | --- | --- |
| `articulation_new` | `fn(framework: Text, citation: Text, lineage: Text) -> Articulation` | Construct an articulation directly |
| `raw_actic_articulation` | `fn() -> Articulation` | Neutral Actic articulation (`framework: "actic.raw"`, `lineage: "actic.raw"`) used for bare enactments |
| `primitive_articulation` | `fn(p: Primitive) -> Articulation` | Raw Actic articulation whose `lineage` is `primitive_as_text(p)` |
| `articulation_eq` | `fn(a: Articulation, b: Articulation) -> Bool` | Field-by-field structural equality across `framework`, `citation`, and `lineage` |
| `articulation_as_text` | `fn(a: Articulation) -> Text` | Renders `"<framework>:<lineage>"` |
| `is_raw_actic` | `fn(a: Articulation) -> Bool` | `true` iff `a.framework == "actic.raw"` |

## 2. Enactments and the α ⊣ ε adjunction

`core.action.enactments` defines `Enactment`, its composition and
activation operators, autopoietic closure, and the `α ⊣ ε` adjunction
witnesses. `Enactment` implements `Clone`, `PartialEq`, `Eq`, `Display`,
and `Debug`.

```verum
@derive(Clone)
public type Enactment is {
    name:            Text,
    steps:           List<Primitive>,
    activation_rank: Int,
    articulation:    Articulation,
};
```

### Methods on `Enactment`

| Method | Signature | Behaviour |
| --- | --- | --- |
| `step_count` | `fn(&self) -> Int` | Number of recorded primitives in `steps` |
| `step` | `fn(&self, index: Int) -> Maybe<Primitive>` | Zero-indexed primitive accessor; returns `Maybe.None` out of bounds |
| `activation_rank` | `fn(&self) -> Int` | Current activation rank |

### Constructors, composition, activation, and adjunction

| Item | Signature | Semantics |
| --- | --- | --- |
| `primitive_enact` | `fn(e: Primitive) -> Enactment` | Single-step enactment at rank `0` carrying `primitive_articulation(e)` |
| `identity_enact` | `fn() -> Enactment` | Empty enactment (`name: "id_ε"`, rank `0`, `raw_actic_articulation()`) |
| `compose` | `fn(a: Enactment, b: Enactment) -> Enactment` | Sequential composition (`"a ∘ b"`): concatenates `steps`, takes `max` of `activation_rank`, and resolves `articulation` via the absorption rule below |
| `enact_then` | `fn(a: Enactment, b: Enactment) -> Enactment` | Diakrisis-spelling alias for `compose` |
| `enact_par` | `fn(a: Enactment, b: Enactment) -> Enactment` | Parallel composition (`"a ∥ b"`): currently delegates steps, rank, and articulation to `compose` while preserving parallel semantic intent in `name` |
| `activation` | `fn(e: Enactment) -> Enactment` | Increments `activation_rank` by `1` |
| `activate` | `fn(e: Enactment) -> Enactment` | Alias for `activation` |
| `activation_iterate` | `fn(e: Enactment, k: Int) -> Enactment` | Adds `k` to `activation_rank`; returns `e.clone()` unchanged when `k <= 0` |
| `activate_n` | `fn(e: Enactment, n: Int) -> Enactment` | Alias for `activation_iterate` |
| `AUTOPOIETIC_THRESHOLD` | `public let AUTOPOIETIC_THRESHOLD: Int = 64` | Minimum `activation_rank` required for autopoietic closure |
| `is_autopoietic` | `fn(e: Enactment) -> Bool` | `true` iff `e.activation_rank >= AUTOPOIETIC_THRESHOLD` |
| `autopoiesis` | `fn(e: Enactment) -> Enactment` | Returns the gauge normal form of `e` when `is_autopoietic(e)` holds; otherwise returns `e` unchanged |
| `epsilon` | `fn(alpha: Articulation) -> Enactment` | Syntactic self-enactment `ε(α)` with empty `steps`, rank `0`, and `articulation: alpha` |
| `alpha_of` | `fn(e: Enactment) -> Articulation` | Left adjoint returning `e.articulation` |
| `is_adjoint` | `fn(alpha: Articulation, e: Enactment) -> Bool` | Unit/counit witness: `true` iff `articulation_eq(alpha, alpha_of(e))` |
| `alpha_epsilon_alpha_roundtrip` | `fn(alpha: Articulation) -> Bool` | Checks `articulation_eq(alpha, alpha_of(epsilon(alpha)))` |
| `epsilon_alpha_epsilon_roundtrip_for_auto_induced` | `fn(e: Enactment) -> Bool` | Checks that `e` matches `epsilon(alpha_of(e))` on `activation_rank` and `articulation` |

**Articulation absorption in `compose` and `enact_par`:** if either
operand carries a raw Actic articulation (`is_raw_actic`), the
articulated operand wins. If both operands carry equal non-raw
articulations, that articulation is preserved. If both carry distinct
non-raw articulations, the composed enactment resets to
`raw_actic_articulation()` to flag the cross-articulation mismatch.

## 3. Kleisli monad catalogue (`core.action.effects`)

:::note{title="Kleisli monads vs computational properties"}
Verum does **not** have algebraic effects; the compiler tracks
compile-time side effects through **computational properties**
(`Pure`, `IO`, `Async`, `Fallible`, `Mutates`). `core.action.effects`
is the categorical Kleisli-monad catalogue from Diakrisis Theorem
17.T1 and Corollary 17.C2, classifying monad families by tensor
commutativity and ε-coordinate for `@verify(coherent)` reasoning.
:::

### Monad protocols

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

### Runtime classifier types and functions

`EffectKind` enumerates the eight standard monad families and
implements `Clone`, `Copy`, `PartialEq`, `Eq`, `Display`, and `Debug`.
`EffectEpsilon` classifies their structural Diakrisis ε-coordinate
bucket (`EpsZero`, `EpsOmega`, or `EpsOmegaPlusOne`).

| `EffectKind` variant | `effect_kind_name` | `Display` | `is_commutative_effect` | `effect_epsilon` | `effect_epsilon_coord` |
| --- | --- | --- | --- | --- | --- |
| `EffectKind.PureEffect` | `"Pure"` | `"pure"` | `true` | `EffectEpsilon.EpsZero` | `"0"` |
| `EffectKind.ReaderEffect` | `"Reader"` | `"reader"` | `true` | `EffectEpsilon.EpsOmega` | `"ω"` |
| `EffectKind.WriterEffect` | `"Writer"` | `"writer"` | `true` | `EffectEpsilon.EpsOmega` | `"ω"` |
| `EffectKind.ProbabilityEffect` | `"Probability"` | `"probability"` | `true` | `EffectEpsilon.EpsOmega` | `"ω"` |
| `EffectKind.ListEffect` | `"List"` | `"list"` | `true` | `EffectEpsilon.EpsOmega` | `"ω"` |
| `EffectKind.StateEffect` | `"State"` | `"state"` | `false` | `EffectEpsilon.EpsOmegaPlusOne` | `"ω + 1"` |
| `EffectKind.ExceptionEffect` | `"Exception"` | `"exception"` | `false` | `EffectEpsilon.EpsOmegaPlusOne` | `"ω + 1"` |
| `EffectKind.IoEffect` | `"Io"` | `"io"` | `false` | `EffectEpsilon.EpsOmegaPlusOne` | `"ω + 1"` |

| Function | Signature | Behaviour |
| --- | --- | --- |
| `is_commutative_effect` | `fn(kind: EffectKind) -> Bool` | `true` for the five commutative families; `false` for `StateEffect`, `ExceptionEffect`, and `IoEffect` |
| `effect_epsilon` | `fn(kind: EffectKind) -> EffectEpsilon` | Structural ε-coordinate bucket |
| `effect_epsilon_coord` | `fn(kind: EffectKind) -> Text` | Unicode string rendering (`"0"`, `"ω"`, `"ω + 1"`) |
| `effect_kind_name` | `fn(kind: EffectKind) -> Text` | Canonical title-cased name for audit and JSON-RPC output |
| `parallel_pair_coherent` | `fn(k1: EffectKind, k2: EffectKind) -> Bool` | `true` iff both `k1` and `k2` are commutative |
| `parallel_coherent` | `fn(kinds: List<EffectKind>) -> Bool` | `true` iff every element satisfies `is_commutative_effect` (empty list returns `true`) |

### Proved classification theorems

All per-family classification claims and the pairwise concurrent-coherence
corollary are proved structurally (`proof by auto`) against
`is_commutative_effect` and `effect_epsilon`, tagged with
`@framework(diakrisis, ...)`:

- `effect_pure_is_commutative` (`PureEffect`: commutative, `EpsZero`)
- `effect_reader_is_commutative` (`ReaderEffect`: commutative, `EpsOmega`)
- `effect_writer_commutative_iff_monoid_commutative` (`WriterEffect`: commutative, `EpsOmega`)
- `effect_probability_is_commutative` (`ProbabilityEffect`: commutative, `EpsOmega`)
- `effect_list_is_commutative` (`ListEffect`: commutative, `EpsOmega`)
- `effect_state_is_not_commutative` (`StateEffect`: non-commutative, `EpsOmegaPlusOne`)
- `effect_exception_is_not_commutative` (`ExceptionEffect`: non-commutative, `EpsOmegaPlusOne`)
- `effect_io_is_not_commutative` (`IoEffect`: non-commutative, `EpsOmegaPlusOne`)
- `concurrent_coherence_under_commutativity` (symmetric `parallel_pair_coherent` for any commutative pair)

## 4. Concrete strong monads (`core.action.monads`)

`core.action.monads` ships concrete data types, standalone Kleisli
combinators, and decidable first-order law models with proved
monad-law theorems (`proof by auto`) for every monad family in the
catalogue, plus `Quantum<A>`.

### Concrete monad reference

| Submodule | Type & representation | Commutative / ν | Standalone combinators | First-order law model & proved theorems |
| --- | --- | --- | --- | --- |
| `monads.pure` | `Pure<A> is Identity(A)` | Yes / `0` | `pure_unit`, `pure_bind`, `pure_strength`, `pure_extract`, `pure_eq` | `PureInt` (`pure_int_unit`, `pure_int_extract`, `pure_int_bind_add`); `pure_left_identity`, `pure_right_identity`, `pure_associativity`, `pure_commutativity` |
| `monads.reader` | `Reader<R, A> is { run: async fn(R) -> A }` | Yes / `ω` | `reader_unit`, `reader_ask`, `reader_bind`, `reader_strength`, `reader_run`, `reader_local` | `ReaderAffine` (`reader_affine_unit`, `reader_affine_run`, `reader_affine_bind`); `reader_left_identity`, `reader_right_identity`, `reader_associativity`, `reader_commutativity` |
| `monads.writer` | `Writer<W, A> is { public value: A, public output: W }` | When `W` commutes / `ω` | `writer_unit`, `writer_tell`, `writer_bind`, `writer_strength`, `writer_run`, `writer_censor` | `WriterInt` (`writer_int_unit`, `writer_int_bind`); `writer_left_identity`, `writer_right_identity`, `writer_associativity`, `writer_commutativity_iff_monoid_commutative` |
| `monads.state` | `State<S, A> is { run: async fn(S) -> (A, S) }` | No / `ω + 1` | `state_unit`, `state_get`, `state_put`, `state_modify`, `state_bind`, `state_strength`, `state_run`, `state_eval`, `state_exec` | `StateRes` (`state_unit_m`, `state_get_m`, `state_put_m`, `state_bind_shift`); `state_left_identity`, `state_right_identity`, `state_associativity`, `state_is_not_commutative`, `state_requires_sync_under_parallel` |
| `monads.probability` | `Probability<A> is { support: List<(A, Float)> }` | Yes / `ω` | `prob_unit`, `prob_bernoulli`, `prob_bind`, `prob_strength`, `prob_total_weight`, `prob_float_eq` | Integer basis-point algebra (`prob_unit_weight_bps`, `prob_product_weight_bps`, `prob_mass_mul`); `prob_left_identity`, `prob_right_identity`, `prob_associativity`, `prob_commutativity`, `prob_normalisation_invariant` |
| `monads.quantum` | `Quantum<A> is { state_tag: Text, value: A }` | Pre-measurement only / `ω` or `ω + 1` | `quantum_unit`, `quantum_bind`, `quantum_strength` | `QuantumState` (`q_unit_m`, `q_bind_shift`, `q_project_zero`, `q_dagger_m`); `quantum_left_identity`, `quantum_right_identity`, `quantum_associativity`, `quantum_tensor_commutativity`, `quantum_sequential_non_commutativity`, `quantum_dagger_compact_structure`, `quantum_cptp_factorisation` |
| `monads.exception` | `Exception<E, A> is Throw(E) \| Done(A)` | No / `ω + 1` | `exception_unit`, `exception_throw`, `exception_bind`, `exception_strength`, `exception_catch`, `exception_map_err`, `exception_is_done`, `exception_is_throw`, `exception_eq` | `ExcModel` (`exc_unit_m`, `exc_throw_m`, `exc_bind_m`, `exc_catch_m`); `exception_left_identity`, `exception_right_identity`, `exception_associativity`, `exception_is_not_commutative`, `exception_catch_throw`, `exception_catch_done` |
| `monads.nondeterm` | `Nondeterm<A> is { candidates: List<A> }` | Yes (multiset) / `ω` | `nondeterm_unit`, `nondeterm_zero`, `nondeterm_bind`, `nondeterm_strength`, `nondeterm_combine`, `nondeterm_from_list`, `nondeterm_to_list`, `nondeterm_count`, `nondeterm_is_empty`, `nondeterm_guard`, `nondeterm_map`, `nondeterm_count_eq` | Cardinality model (`nd_unit_count`, `nd_zero_count`, `nd_bind_count`, `nd_combine_count`); `nondeterm_left_identity`, `nondeterm_right_identity`, `nondeterm_associativity`, `nondeterm_left_zero`, `nondeterm_combine_zero_left`, `nondeterm_combine_zero_right`, `nondeterm_is_commutative` |
| `monads.io` | `Io<A> is { thunk: async fn() -> A }` | No / `ω + 1` | `io_unit`, `io_bind`, `io_strength`, `io_map`, `io_then`, `io_defer`, `io_run`, `io_from_thunk` | `IoTraceModel` (`io_unit_m`, `io_emit_m`, `io_seq_m`); `io_left_identity`, `io_right_identity`, `io_associativity`, `io_is_not_commutative`, `io_then_is_bind_discard` |

### Example: threading state with `State<S, A>`

`state_run` returns the computed value followed by the final state. In
this example, `state_modify` increments the input and `state_bind`
passes the updated state to `state_get`. Calling `value_and_state(18)`
returns `(20, 20)`.

```verum
mount core.action.monads.state.{State, state_bind, state_get, state_modify, state_run};

fn add_two(value: Int) -> Int { value + 2 }

fn read_updated(_unit: ()) -> State<Int, Int> { state_get<Int>() }

fn value_and_state(initial: Int) -> (Int, Int) {
    let update: State<Int, ()> = state_modify(add_two);
    state_run(state_bind(update, read_updated), initial)
}
```

### Borrowing, cloning, and ordering semantics

- `state_get` duplicates the incoming value through its `Clone`
  implementation. A clone can carry a shared reference already stored
  in that value. Returning a reference to an inline field of the state
  would outlive the invocation and is rejected. If the same local
  computation is passed to `state_run` twice, the second call can
  report a possible write; for a copyable computation, bind its second
  copy before the first call.
- `nondeterm_map(m, f)` calls `f` once per candidate and preserves
  their order. `nondeterm_bind(m, f)` concatenates the alternatives
  returned by each call in the same order, and empty alternatives
  contribute no values. Both infer the callable type from a named
  function or closure. A reference returned from an input or capture
  must outlive the result that stores it.
- `nondeterm_strength` and `prob_strength` borrow their shared input
  (`&A`) and call its `Clone` implementation for each alternative,
  retaining candidate order and probability weights. If a clone
  borrows from its source, keep the source alive while using the
  result.
- `prob_bind` multiplies each outer weight by the weight of the
  corresponding inner outcome without merging duplicate values.
  `prob_bernoulli(p)` clamps `p` to `[0.0, 1.0]`.
- `writer_bind(m, f, combine)` passes the earlier output as the first
  argument to `combine` and the callback output as the second.

## 5. Ludics and bounded lazy cut-elimination

`core.action` provides a two-part **ludics** layer (Girard's
interaction-based proof semantics) consumed by the `coherent`
verification strategy
([gradual-verification](../verification/gradual-verification.md)).

### Protocol surface (`core.action.ludics`)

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

| Item | Signature / Kind | Semantics |
| --- | --- | --- |
| `cut_elim_admits_normal_form_at` | `fn<D: Design>(d: &D, depth_budget: Int{>= 0}) -> Bool` | Checks positive budget and locus polarity on a design |
| `ludics_budget_admits` | `fn(depth_budget: Int{>= 0}) -> Bool` | `depth_budget > 0` |
| `ludics_pair_orthogonal` | `fn(left_ok: Bool, right_ok: Bool) -> Bool` | Conjunction of both designs' cut-elimination gates |
| `designs_orthogonal_at` | `fn<D: Design>(d1: &D, d2: &D, depth_budget: Int{>= 0}) -> Bool` | Applies `cut_elim_admits_normal_form_at` to both designs |
| `cut_elim_normal_form_exists` | Proved `theorem` | Positive budget with `steps_used <= depth_budget` admits reduction |
| `cut_elim_commutes_with_composition` | Proved `theorem` | Positive budgets compose additively while remaining admissible |
| `orthogonal_iff_cut_succeeds` | Proved `theorem` | Positive left and right budgets imply `ludics_pair_orthogonal` |
| `ludics_perf_equivalence` | Proved `theorem` | Polarity duality is involutive |
| `ludics_lazy_evaluation_required` | Proved `theorem` | Lazy cofix mode excludes eager evaluation |

### Bounded lazy cut-elimination (`core.action.ludics_lazy`)

Because ludics designs can branch infinitely, `core.action.ludics_lazy`
represents strategies lazily via observation traces and productivity
witnesses from `core.base.coinductive`.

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

`CutElimVerdict` implements `Clone`, `PartialEq`, `Eq`, `Display`
(`"normalised after <N> steps"`, `"depth-exceeded"`, `"not-bisimilar"`),
and `Debug`. `OrthogonalityVerdict` implements `Clone`, `Copy`,
`PartialEq`, `Eq`, `Display` (`"orthogonal"`, `"non-orthogonal"`,
`"depth-bound-reached"`), and `Debug`.

| Item | Signature | Semantics |
| --- | --- | --- |
| `lazy_design` | `fn(source_locus: Text, target_locus: Text, corec_calls: List<CorecursiveCall>) -> LazyDesign` | Construct a lazy ludics design |
| `lazy_design_is_productive` | `fn(d: LazyDesign) -> Bool` | Checks guardedness of `corec_calls` via `core.base.coinductive.check_productivity` |
| `CUT_ELIM_DEFAULT_DEPTH` | `public let CUT_ELIM_DEFAULT_DEPTH: Int = 1000` | Default bounded reduction depth |
| `bounded_cut_elim` | `fn(d1: LazyDesign, d2: LazyDesign, trace1: ObservationTrace, trace2: ObservationTrace, depth_bound: Int) -> CutElimVerdict` | Productivity-gated cut elimination: returns `DepthExceeded` immediately if either design is non-productive; otherwise runs `bisimilar_up_to(trace1, trace2, depth_bound)` |
| `orthogonal` | `fn(d1: LazyDesign, d2: LazyDesign, trace1: ObservationTrace, trace2: ObservationTrace, depth_bound: Int) -> OrthogonalityVerdict` | Maps `Normalised` to `Orthogonal`, `NotBisimilar` to `NonOrthogonal`, and `DepthExceeded` to `DepthBoundReached` |
| `verdict_is_decided` | `fn(v: OrthogonalityVerdict) -> Bool` | `true` for `Orthogonal` and `NonOrthogonal`; `false` for `DepthBoundReached` |
| `verdict_is_depth_bound` | `fn(v: OrthogonalityVerdict) -> Bool` | `true` only for `DepthBoundReached` |

Proved theorems (`proof by auto`) in `core.action.ludics_lazy`:
`bounded_cut_elim_sound`, `depth_bound_reached_distinct_from_non_orthogonal`,
and `productivity_gate_necessary`.

## 6. Gauge canonicalisation (`core.action.gauge`)

Canonicalisation replaces each run of consecutive `EpsilonObserve`
steps with a single observation and preserves the order of all other
primitives. An empty enactment becomes the rank-zero identity
(`name: "id_ε"`) for its original articulation; a nonempty enactment
keeps its activation rank and articulation with `name: "ε_canonical"`.

`gauge_equivalent` compares the activation ranks and the ordered
primitive sequences of two canonical forms. Read the rank with
`activation_rank()`, the length with `step_count()`, and an individual
primitive with `step(index)` (zero-based; out-of-range returns
`Maybe.None`).

| Function | Signature | Semantics |
| --- | --- | --- |
| `canonicalise` | `fn(e: Enactment) -> Enactment` | Reduce `e` to its gauge normal form |
| `gauge_equivalent` | `fn(a: Enactment, b: Enactment) -> Bool` | `true` iff `canonicalise(a)` and `canonicalise(b)` share rank and primitive sequence |
| `canonical_size` | `fn(e: Enactment) -> Int` | Step count of `canonicalise(e)` |
| `is_canonical` | `fn(e: Enactment) -> Bool` | `true` iff `e` already equals its canonical form in rank and step sequence |
| `canonicalise_idempotent` | `fn(e: Enactment) -> Bool` | Runtime check that `canonicalise(canonicalise(e))` matches `canonicalise(e)` |

The audit gate `verum audit --round-trip` walks every theorem's
`α ⊣ ε` round-trip and reports gauge-canonical equivalence-class
membership.

## 7. Audit verdicts and coherence monitoring (`core.action.verify`)

`core.action.verify` provides single-enactment ε-checking, batch gauge
consistency reports, and a streaming `CoherenceMonitor`.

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

| Function | Signature | Semantics |
| --- | --- | --- |
| `verdict_as_text` | `fn(v: AuditVerdict) -> Text` | Renders `"consistent"`, `"too-weak"`, `"too-strong"`, or `"gauge-mismatch"` |
| `verify_epsilon` | `fn(declared: Primitive, observed: Enactment) -> AuditVerdict` | Canonicalises `observed` and validates against `declared` (see rules below) |
| `gauge_consistency` | `fn(epsilon: Primitive, observed: List<Enactment>) -> ConsistencyReport` | Compares every entry in `observed` against the canonicalised first entry via `gauge_equivalent` |
| `autopoietic_flag` | `fn(e: Enactment) -> Bool` | Delegates to `is_autopoietic(e)` |
| `monitor_new` | `fn(epsilon: Primitive) -> CoherenceMonitor` | Creates an empty monitor with `representative: Maybe.None` and zero counts |
| `monitor_observe` | `fn(m: &mut CoherenceMonitor, e: Enactment) -> Bool` | First observation seeds `representative` and returns `true`; subsequent observations increment `consistent` (`true`) or `divergent` (`false`) |
| `monitor_report` | `fn(m: &CoherenceMonitor) -> ConsistencyReport` | Snapshots the monitor into a `ConsistencyReport` |
| `monitor_is_coherent` | `fn(m: &CoherenceMonitor) -> Bool` | `true` iff `m.divergent == 0` (vacuously `true` when empty) |

**Rules enforced by `verify_epsilon`:**

- `Primitive.EpsilonObserve`: returns `AuditVerdict.TooWeak` if any step
  in the canonicalised enactment is non-observational; otherwise `Consistent`.
- `Primitive.EpsilonProve`: returns `AuditVerdict.TooStrong` if no step
  satisfies `is_proof_producing`; otherwise `Consistent`.
- `Primitive.EpsilonConstruct`: returns `AuditVerdict.TooStrong` if the
  canonicalised enactment is nonempty and contains no step satisfying
  `is_constructive`; otherwise `Consistent`.
- `EpsilonMath`, `EpsilonCompute`, `EpsilonDecide`, `EpsilonTranslate`,
  and `EpsilonClassify`: return `AuditVerdict.Consistent`.

Neither `ConsistencyReport` nor `CoherenceMonitor` aggregates across
multiple primitives: each is scoped to a single `epsilon`, counts
consistent and divergent enactments as `Int` fields, and retains only
the first canonicalised enactment as `representative`.

:::tip{title="Avoiding namesake collisions with verdict_as_text"}
`core.theory_interop.coord` also defines a public function named
`verdict_as_text` for `TranslationVerdict`. When importing both
modules in the same file, qualify the call (`core.action.verify.verdict_as_text`)
or import only the variant you need.
:::

## Current limitations

- **Structural parallel composition:** `enact_par` currently merges
  steps and activation rank identically to `compose`; distinct
  interleaving or process-calculus gauge canonicalisation is not yet
  implemented.
- **Concrete monad carriers:** `Quantum<A>` currently wraps an opaque
  `state_tag: Text` and value carrier `A` rather than complex
  Hilbert-space amplitude vectors, gates, or physical measurement
  primitives. `Probability<A>` models finite discrete support only (no
  continuous distributions; see `core.math.giry` for reference-measure
  densities).
- **First-order monad-law models:** proved monad-law theorems in
  `core.action.monads.*` discharge over decidable first-order carrier
  models (`PureInt`, `ReaderAffine`, `WriterInt`, `StateRes`, basis-point
  masses, `QuantumState`, `ExcModel`, candidate counts, `IoTraceModel`)
  rather than higher-order extensional function equality.
- **Bounded ludics:** cut-elimination and orthogonality in
  `core.action.ludics_lazy` operate on finite-depth observation traces
  capped by `depth_bound`. `DepthExceeded` / `DepthBoundReached` is
  surfaced when either design fails the productivity gate
  (`!lazy_design_is_productive(...)`); productive traces that agree
  through `depth_bound` return `Normalised { steps_taken: depth_bound }`
  (`Orthogonal`).

## Status

| Submodule | Status | Conformance suite |
| --- | --- | --- |
| `primitives.vr` | **partial** | [core-tests/action/primitives](https://github.com/verum-lang/verum/tree/main/core-tests/action/primitives) |
| `articulation.vr` | **partial** | [core-tests/action/articulation](https://github.com/verum-lang/verum/tree/main/core-tests/action/articulation) |
| `enactments.vr` | **partial** | [core-tests/action/enactments](https://github.com/verum-lang/verum/tree/main/core-tests/action/enactments) |
| `gauge.vr` | **partial** | [core-tests/action/gauge](https://github.com/verum-lang/verum/tree/main/core-tests/action/gauge) |
| `verify.vr` | **partial** | [core-tests/action/verify](https://github.com/verum-lang/verum/tree/main/core-tests/action/verify) |
| `effects.vr` | **partial** | [core-tests/action/effects](https://github.com/verum-lang/verum/tree/main/core-tests/action/effects) |
| `ludics.vr` | **partial** | [core-tests/action/ludics](https://github.com/verum-lang/verum/tree/main/core-tests/action/ludics) |
| `ludics_lazy.vr` | **partial** | [core-tests/action/ludics_lazy](https://github.com/verum-lang/verum/tree/main/core-tests/action/ludics_lazy) |
| `monads/` | **partial** | [core-tests/action/monads](https://github.com/verum-lang/verum/tree/main/core-tests/action/monads) (`candidates`, `exception`, `nondeterm`, `probability`, `pure`, `quantum`, and `writer` pass under the interpreter; `io` and `reader_state` remain unverified) |

## See also

- [Verification → actic-dual](../verification/actic-dual.md) — the AC/OC duality theorem.
- [Verification → gradual-verification](../verification/gradual-verification.md) — the `coherent_static`, `coherent_runtime`, and `coherent` verification strategies.
- [Verification → coherence](../verification/coherence.md) — operational coherence guarantees.
- [Tooling → CLI](../tooling/cli.md#audit-subcommands) — the `--epsilon`, `--round-trip`, and `--coherent` audit gates.
- [Stdlib → math](./math.md) — the OC-side companion whose objects enactments target.
- [Stdlib → theory interop](./theory-interop.md) — the `oc_dc_bridge` round-trip bridge and MSFS coordinates.
