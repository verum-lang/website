---
sidebar_position: 25
title: "core.action — DC-side Diakrisis enactments"
description: "The Dependency-Centric half of the AC/OC duality. Articulations, enactments, ε-primitives, monads, ludics, and the gauge canonicalisation."
status: regression-only
slug: /docs/stdlib/action
---

# `core.action` — the DC-side Diakrisis enactments

The `core.action` module is the **Dependency-Centric (DC)** half
of Verum's AC/OC duality. Where `core.math` ships the *objects* —
articulations, theorems, mathematical structures — `core.action`
ships the *actions*: the operational record of *which ε-primitive
was activated* for each articulation.

The two halves are connected by Diakrisis Theorem 108.T (the
AC/OC Morita-duality): every articulation `α` has a canonical
enactment `ε(α)`, and every enactment carries a unique
articulation. The α ⊣ ε adjunction is realised in Verum via the
`epsilon` / `alpha_of` operator pair, with the unit identity
enforced by the kernel and the counit identity witnessed up to
gauge canonicalisation.

For the conceptual story see
[Verification → actic-dual](../verification/actic-dual.md). This
page documents the actual stdlib surface.

## 1. The eight ε-primitives

The DC-side recognises eight ε-primitives — the seven canonical
Diakrisis Actic primitives plus `EpsilonClassify` for ontology
classification:

```verum
public type Primitive is
    EpsilonMath        // articulate a mathematical claim
  | EpsilonCompute     // perform a computation
  | EpsilonObserve     // record an observation
  | EpsilonProve       // construct a proof
  | EpsilonDecide      // make a decision (algorithmic)
  | EpsilonTranslate   // map between presentations
  | EpsilonConstruct   // build a witness
  | EpsilonClassify;   // place a thing in a taxonomy
```

Every variant carries the `Epsilon` prefix, and there are eight in
total — `EpsilonClassify` must be handled alongside the seven classic
primitives in an exhaustive `match`.

Every action in the system lifts to *exactly one* primitive. The
audit gate `verum audit --epsilon` enumerates every
`@enact(epsilon = ...)` marker grouped by primitive — the
DC-side counterpart of `--framework-axioms`.

## 2. The four core types

Alongside `Primitive` above, `core.action` defines three core data
types — `Enactment` (`core.action.enactments`), `Articulation`
(`core.action.articulation`), and `EffectKind` (`core.action.effects`):

```verum
// An enactment is a named sequence of primitives with an activation
// rank and the articulation it enacts.
public type Enactment is {
    name:            Text,
    steps:           List<Primitive>,
    activation_rank: Int,
    articulation:    Articulation,
};

public type Articulation is {
    framework: Text,                // e.g. "lurie_htt"
    citation:  Text,                // e.g. "HTT 6.2.2.7"
    lineage:   Text,
};

// Eight effects named after the monad family each denotes.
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

`Enactment` pairs an `Articulation` (what is being claimed) with its
ordered `steps: List<Primitive>` (how it is enacted) and
`activation_rank: Int`. Gauge canonicalisation for the counit identity
is provided separately by `core.action.gauge.canonicalise`.

## 3. Monad protocols — the categorical infrastructure

`core.action.effects` ships three monad protocols used by the Kleisli
effect catalogue:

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

Concrete monad data types and standalone operators live in
`core/action/monads/`:

| File | Type | What it does |
|------|------|--------------|
| `monads/pure.vr` | `Pure<A>` | identity monad `Identity(A)` (commutative) |
| `monads/reader.vr` | `Reader<R, A>` | thread read-only environment `R` through enactments (commutative) |
| `monads/writer.vr` | `Writer<W, A>` | accumulate a monoidal output `W` over enactment chains (commutative when `W` is commutative) |
| `monads/state.vr` | `State<S, A>` | pass state of type `S` from one computation to the next and produce a value of type `A` (non-commutative) |
| `monads/probability.vr` | `Probability<A>` | weighted finite discrete distributions (commutative under independent tensor) |
| `monads/quantum.vr` | `Quantum<A>` | amplitude-weighted quantum effect monad |
| `monads/nondeterm.vr` | `Nondeterm<A>` | enumerate finite alternatives in order (commutative) |
| `monads/exception.vr` | `Exception<E, A>` | short-circuiting failure monad `Throw(E) \| Done(A)` (non-commutative) |
| `monads/io.vr` | `Io<A>` | deferred runtime I/O effect (non-commutative) |

`state_run` returns the computed value followed by the final state. In this example, `state_modify` increments the input and `state_bind` passes the updated state to `state_get`. Calling `value_and_state(18)` returns `(20, 20)`.

```verum
mount core.action.monads.state.{State, state_bind, state_get, state_modify, state_run};

fn add_two(value: Int) -> Int { value + 2 }

fn read_updated(_unit: ()) -> State<Int, Int> { state_get<Int>() }

fn value_and_state(initial: Int) -> (Int, Int) {
    let update: State<Int, ()> = state_modify(add_two);
    state_run(state_bind(update, read_updated), initial)
}
```

`state_get` duplicates the incoming value through its `Clone` implementation. A clone can carry a shared reference already stored in that value. Returning a reference to an inline field of the state would outlive the invocation and is rejected. If the same local computation is passed to `state_run` twice, the second call can report a possible write. For a copyable computation, bind its second copy before the first call.

`nondeterm_map(m, f)` calls `f` once per candidate and preserves their order.
`nondeterm_bind(m, f)` concatenates the alternatives returned by each call in
the same order. Empty alternatives contribute no values. Both functions infer
the callable type from a named function or a closure. A reference returned
from an input or a capture must outlive the result that stores it.

`nondeterm_strength` and `prob_strength` borrow their shared input and call
its `Clone` implementation for each alternative. The alternatives retain
their order and each probability keeps its weight. If a clone contains a
reference to its source, keep the source alive while using the result.
`prob_bind` multiplies each outer weight by the weight of the corresponding
inner outcome. `writer_bind` combines the earlier output with the callback
output in that order.

## 4. Ludics — interactive proof structure

`core.action` ships a **ludics** layer (Girard's interaction-based
proof theory) that surfaces *games* as first-class objects:

```verum
public type Locus is protocol {
    fn is_positive(self) -> Bool;
};

public type Design is protocol {
    fn source(self) -> Locus;
    fn target(self) -> Locus;
};

public type Dessein is protocol {};

// Two loci and the corecursion sites a productivity check walks.
public type LazyDesign is {
    source_locus: Text,
    target_locus: Text,
    corec_calls:  List<CorecursiveCall>,
};
```

Two bounded-depth verdicts in `core.action.ludics_lazy`:

| Verdict | Variants & meaning |
|---------|--------------------|
| `CutElimVerdict` | `Normalised { steps_taken: Int }` / `DepthExceeded` / `NotBisimilar` — outcome of `bounded_cut_elim` (default depth `CUT_ELIM_DEFAULT_DEPTH = 1000`). |
| `OrthogonalityVerdict` | `Orthogonal` / `NonOrthogonal` / `DepthBoundReached` — outcome of `orthogonal`. |

The ludics layer is used by the `coherent` verification strategy
([gradual-verification](../verification/gradual-verification.md))
to recognise α/ε bidirectional games.

## 5. Gauge canonicalisation — the counit witness

Canonicalisation replaces each run of consecutive `EpsilonObserve` steps
with one observation and preserves the order of the other primitives.
An empty enactment becomes the rank-zero identity for its original
articulation. A nonempty enactment keeps its rank and articulation.

`gauge_equivalent` compares the activation ranks and the ordered primitive
sequences of two canonical forms. Read the rank with `activation_rank()`,
the length with `step_count()` and an individual primitive with `step(index)`.
Indices start at zero. An index outside the sequence returns `Maybe.None`.

```verum
public fn canonicalise(e: Enactment) -> Enactment;
public fn gauge_equivalent(a: Enactment, b: Enactment) -> Bool;
public fn is_canonical(e: Enactment) -> Bool;
public fn canonical_size(e: Enactment) -> Int;
public fn canonicalise_idempotent(e: Enactment) -> Bool;
```

The audit gate `verum audit --round-trip` walks every theorem's
α ⊣ ε round-trip and reports the gauge-canonical equivalence-class
membership.

## 6. AuditVerdict, ConsistencyReport, and CoherenceMonitor

`core.action.verify` surfaces the DC-side *audit* layer:

```verum
public type AuditVerdict is
    Consistent
  | TooWeak
  | TooStrong
  | GaugeMismatch;

// Both are scoped to one epsilon, and both count rather than collect.
public type ConsistencyReport is {
    epsilon:          Text,
    declared_count:   Int,
    consistent_count: Int,
    divergent_count:  Int,
};

public type CoherenceMonitor is {
    epsilon:        Primitive,
    representative: Maybe<Enactment>,   // the first consistent enactment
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

Neither type aggregates across primitives: a report is about a single
ε, named in its own `epsilon` field, and the counts are `Int`s rather
than lists of per-primitive or per-framework tallies. There is no
`gauge_violations` list — a divergence increments `divergent_count`,
and the enactment kept is the `representative`, the first consistent one
against which the rest were judged.

## 7. Cross-references

- [Verification → actic-dual](../verification/actic-dual.md) —
  the duality theorem.
- [Verification → gradual-verification](../verification/gradual-verification.md)
  — the `coherent_static` / `coherent_runtime` / `coherent`
  strategies that consume `core.action`.
- [Tooling → CLI](../tooling/cli.md#audit-subcommands) — the
  `--epsilon` and `--coherent` audit gates.
- [Verification → coherence](../verification/coherence.md) — the
  operational coherence layer.
- [Stdlib → math](./math.md) — the AC-side companion (the
  *objects* the enactments target).
