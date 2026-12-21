---
sidebar_position: 12
title: "Modal-Temporal Architectural Calculus (MTAC)"
description: "Reasoning about WHEN architectural decisions are made, WHO observes them, and under WHICH modality they hold. Six MAL operators, five canonical observers, six anti-patterns."
slug: /docs/architecture-types/mtac
---

# Modal-Temporal Architectural Calculus (MTAC)

Static architectural typing answers *what is permitted right now*.
Real systems also need answers to *when was this decided?*, *who
observes it?*, and *under what modality does it hold?*. The
**Modal-Temporal Architectural Calculus (MTAC)** is ATS-V's
extension into branching time, architectural decisions, Yoneda
observers, and modal/temporal qualification.

Classical static notations treat architecture as a single point in
shape-space. MTAC treats architecture as a functor:

```text
arch_type<C>: TimeCategory × DecisionCategory × ObserverCategory → ShapeCategory
```

MTAC adds primitives in `core.architecture.mtac` (mirroring
`crates/verum_kernel/src/arch_mtac.rs`) that enforce a dedicated
class of anti-patterns — defects that involve *when*, *under which
decision branch*, and *for which observer* rather than *what*.
The six MTAC anti-patterns (`AP-027` .. `AP-032`) live in this
layer.

This page covers the primitives, the five canonical observers,
the six Modal Architectural Logic (MAL) operators, and how the
audit gates consume them.

## 1. Why a temporal/modal layer?

Three concrete bug classes that pure static typing cannot catch:

### 1.1 Temporal inconsistency

A cog's architectural properties fail to stay stable across sampled
time-points. What held at `t₀` drifts by `t₁`.

Example: a cog's `temporal_samples` record `Foundation.Hott` at
`TimePoint.Now` and `Foundation.Cubical` at `TimePoint.Future(...)`
without an explicit foundation bridge — the `Always(FoundationStable)`
invariant fails across the trajectory.

This is [`AP-027 TemporalInconsistency`](./anti-patterns/mtac.md#ap-027).

### 1.2 Counterfactual brittleness

A counterfactual decision pair is declared without explicit
stability invariants (`stability_invariants: []`), or a stability
invariant holds in only one branch of the swap (`HoldsBaseOnly` /
`HoldsAltOnly`).

Example: evaluating a swap between two transport or foundation
choices without declaring which `ArchProposition`s (such as
`PublicApiUnchanged` or `FoundationStable`) must survive the swap
claims stability from absence of evidence.

This is [`AP-028 CounterfactualBrittleness`](./anti-patterns/mtac.md#ap-028).

### 1.3 Universal-property violation

A universal-property uniqueness claim is made without a
uniqueness witness (`claimed_universal_property` set with
`uniqueness_witness: None`). Without exhibiting the witness, the
cog cannot serve as a Yoneda-canonical model.

Example: a cog claims a universal-property uniqueness guarantee
for a factorisation without supplying the `uniqueness_witness`
identifier that discharges uniqueness.

This is [`AP-030 UniversalPropertyViolation`](./anti-patterns/mtac.md#ap-030).

## 2. The MTAC primitive set

Verum's `core.architecture.mtac` module (mirroring
`verum_kernel::arch_mtac`) defines the canonical MTAC types:

```verum
public type TimePoint is
    | Past(Int)              // Unix-epoch seconds (concrete past)
    | Now                    // Current moment
    | Future(Int)            // Projected timestamp
    | Counterfactual(Text);  // Alternative-history branch tag

public type DecisionOption is {
    name: Text,
    description: Text,
};

public type Decision is {
    name: Text,
    options: List<DecisionOption>,
    chosen: Maybe<DecisionOption>,
    depends_on: List<Text>,
};

public type Observer is
    | EndUser(Text)          // kind
    | PeerCog(Text)          // module_path
    | Stakeholder(Text)      // role
    | Auditor(Text)          // audit_kind
    | Adversary(Text);       // threat_model

public type ArchProposition is
    | HasCapability(Text)    // capability_tag
    | FoundationStable
    | PublicApiUnchanged
    | CustomProposition(Text);

public type ModalAssertion is
    | Necessity(ArchProposition)                             // □ A
    | Possibility(ArchProposition)                           // ◇ A
    | Eventually(ArchProposition)                            // ◇F A
    | Always(ArchProposition)                                // □G A
    | Until(ArchProposition, ArchProposition)                // A U B
    | CounterfactualImpl(ArchProposition, ArchProposition);  // A ⇨ B

public type ComplexityClass is
    | Trivial
    | Linear
    | Quadratic
    | ArchitecturalRedesign
    | Rewrite;

public type Reversibility is
    | AdjointReversible
    | Irreversible
    | BoundedReversible(Int);  // window_seconds

public type ArchEvolution is {
    trigger: Text,
    expected_time: TimePoint,
    cost_class: ComplexityClass,
    reversibility: Reversibility,
};

public type CounterfactualPair is {
    name: Text,
    base: Decision,
    alternative: Decision,
    stability_invariants: List<ArchProposition>,
};

public type AdjunctionWitness is {
    forward_name: Text,
    backward_name: Text,
    preserved: List<ArchProposition>,
    gained: List<ArchProposition>,
};
```

`TimePoint` forms a non-linear partial order (not a strict total
order): `time_point_precedes` orders `Past(a) <= Past(b) < Now <
Future(c) <= Future(d)`, while distinct `Counterfactual(branch)`
labels are incomparable (`time_counterfactual_branches_isolated()`).

On the kernel side (`verum_kernel::arch_mtac`), `ModalAssertion::Counterfactual`
and `ArchProposition::Custom` use named struct fields matching the
same tags (`"counterfactual"` and `"custom"`), pinned across both
sides by `crates/verum_kernel/tests/k_arch_v_alignment.rs`.

## 3. The five-roster observer set

MTAC's five canonical observer kinds are exhaustive and returned by
`observer_full_canonical_roster()` (size pinned to 5 by
`observer_roster_size_invariant()`). By the algorithmic Yoneda
lemma applied to architecture, a cog's `ModuleShape` is uniquely
characterised by its projections onto all five observers (see
`core.architecture.yoneda.ShapeObservation`):

| Observer | Tag | Projection surface |
|----------|-----|--------------------|
| **`EndUser(kind)`** | `end_user` | Public interface: `exposes` + `lifecycle`. |
| **`PeerCog(module_path)`** | `peer_cog` | Composition membership + boundary capabilities (`requires`, `exposes`). |
| **`Stakeholder(role)`** | `stakeholder` | Deployment-level profile: `at_tier`, `foundation`, `lifecycle`, persistence capabilities. |
| **`Auditor(audit_kind)`** | `auditor` | Full `ModuleShape` projection (the strictest observer). |
| **`Adversary(threat_model)`** | `adversary` | Attack surface: `exposes` + outbound network / execution capabilities. |

The observers are *not* a runtime permission system — they are the
representable-functor projections used for Yoneda equivalence and
audit attribution. A refactoring is Yoneda-equivalent only when
every observer in the full 5-roster agrees (`AT-3` closure
`kernel_arch_yoneda_canonical_roster_complete` rejects curated
subsets).

Observer-register mismatches in audit chronicle prose are caught by
the CVE-AH band's
[`AP-036 ObserverImpersonation`](./anti-patterns/articulation.md#ap-036),
which fires when an observer role asserts in a conflicting
register (for example, an `EndUser` observation making a claim in
an auditor or architectural-law register). This is distinct from
[`AP-029 MissedAdjoint`](./anti-patterns/mtac.md#ap-029), which
fires on architectural refactorings declared without their inverse
adjoint.

## 4. The six modal operators

The six `ModalAssertion` operators form **Modal Architectural Logic
(MAL)** — combining two S4/S5 modal operators, three LTL temporal
operators, and one counterfactual conditional:

| Operator | Notation | Classification | Operational meaning |
|----------|----------|----------------|---------------------|
| `Necessity(A)` | `□ A` | Modal (`modal_is_modal`) | `A` must hold in every possible future / decision branch. |
| `Possibility(A)` | `◇ A` | Modal (`modal_is_modal`) | `A` holds in at least one possible future / decision branch. |
| `Eventually(A)` | `◇F A` | Temporal (`modal_is_temporal`) | `A` holds at some future `TimePoint`. |
| `Always(A)` | `□G A` | Temporal (`modal_is_temporal`) | `A` holds at every future `TimePoint`. |
| `Until(A, B)` | `A U B` | Temporal (`modal_is_temporal`) | `A` holds until `B` holds. |
| `CounterfactualImpl(A, B)` | `A ⇨ B` | Counterfactual (neither modal nor temporal) | If `A` held under an alternative decision, `B` would hold; bridges to the [counterfactual engine](./counterfactual.md). |

The soundness pin `modal_temporal_disjoint()` enforces that
`modal_is_modal` and `modal_is_temporal` are strictly disjoint
across all six variants, with `CounterfactualImpl` occupying its
own arm.

## 5. The diagnostic context

The kernel's `verum_kernel::arch_anti_pattern::DiagnosticContext`
carries the MTAC input slots consumed by the bundle-phase checkers:

| Field in `DiagnosticContext` | Type (kernel) | What it tracks |
|------------------------------|---------------|----------------|
| `temporal_samples` | `Vec<(TimePoint, Shape)>` | Sampled shapes across time-points for temporal stability. |
| `counterfactual_pairs` | `Vec<CounterfactualPair>` | Decision swaps and their declared `stability_invariants`. |
| `refactorings_without_adjoint` | `Vec<String>` | Refactorings claimed without an inverse adjoint witness. |
| `claimed_universal_property` | `Option<String>` | Universal-property uniqueness claim attached to the cog. |
| `uniqueness_witness` | `Option<String>` | Witness term discharging `claimed_universal_property`. |
| `declared_evolutions` | `Vec<ArchEvolution>` | Declared future evolutions and their trigger strings. |
| `yoneda_observer_diff` | `Vec<(Observer, bool)>` | Per-observer agreement flags for a claimed Yoneda-equivalent refactor. |

Each MTAC anti-pattern consumes its dedicated slot(s), while
`AP-036` in the CVE-AH band consumes `observer_role_register_mismatches`:

| Anti-pattern | Fields consumed |
|--------------|-----------------|
| AP-027 TemporalInconsistency | `temporal_samples` |
| AP-028 CounterfactualBrittleness | `counterfactual_pairs` |
| AP-029 MissedAdjoint | `refactorings_without_adjoint` |
| AP-030 UniversalPropertyViolation | `claimed_universal_property`, `uniqueness_witness` |
| AP-031 PhantomEvolution | `declared_evolutions` |
| AP-032 YonedaInequivalentRefactor | `yoneda_observer_diff` |
| AP-036 ObserverImpersonation (CVE-AH) | `observer_role_register_mismatches` |

## 6. Adjunctions — refactoring as typed transformation

`AdjunctionWitness` is the entry point to the
[adjunction analyzer](./adjunctions.md), which recognises **four
canonical architectural adjunctions** (plus `CustomAdjunction(Text)`)
and reports their preservation/gain manifests:

- **Inline ⊣ Extract** (`InlineExtract`) — folding a module/helper
  inline (left adjoint) vs extracting it to its own cog (right
  adjoint).
- **Specialise ⊣ Generalise** (`SpecialiseGeneralise`) — making a
  generic interface concrete (left) vs lifting a concrete one to
  generic (right).
- **Decompose ⊣ Compose** (`DecomposeCompose`) — splitting a cog
  into sub-cogs (left) vs merging sub-cogs into one (right).
- **Strengthen ⊣ Weaken** (`StrengthenWeaken`) — tightening
  boundary invariants in `preserves` (left) vs relaxing them
  (right).

For each recognised pair, the analyzer verifies mirror symmetry
(`adjunction_witness_is_adjoint_of(f, g)`) and emits a
**preservation/gain manifest** (`PreservedCoverage` and
`GainedCoverage`). Audit chronicles archive these manifests so the
project's architectural-evolution history is itself auditable.

## 7. The MTAC anti-pattern band

The six MTAC anti-patterns (`AP-027` .. `AP-032`) all fire at the
**bundle phase** — they require multi-point temporal samples,
decision pairs, refactoring witnesses, or observer projections
supplied across the project graph rather than a single static
module AST.

A summary:

- **AP-027 TemporalInconsistency** — foundation drifts across two
  or more sampled time-points in `temporal_samples` (error).
- **AP-028 CounterfactualBrittleness** — a `CounterfactualPair`
  declares an empty `stability_invariants` list (warning).
- **AP-029 MissedAdjoint** — a refactoring is declared without
  its inverse adjoint pair (warning).
- **AP-030 UniversalPropertyViolation** — a universal-property
  uniqueness claim is made with `uniqueness_witness: None` (error).
- **AP-031 PhantomEvolution** — a declared `ArchEvolution` has an
  empty or `"never"` trigger (warning).
- **AP-032 YonedaInequivalentRefactor** — a refactoring claimed
  Yoneda-equivalent changes at least one observer projection in
  `yoneda_observer_diff` (error).

Observer role-register mismatches in audit chronicle prose are
caught by the CVE-AH band's
[`AP-036 ObserverImpersonation`](./anti-patterns/articulation.md#ap-036),
not by an MTAC anti-pattern.

Each is fully specified in [Modal-temporal anti-patterns](./anti-patterns/mtac.md).

## 8. Worked example — evolution and modal commitments

Using the `core.architecture.mtac` data types directly in Verum
code to declare a resolved key-rotation decision, a reversible
evolution path, and a counterfactual stability pair:

```verum
mount core.architecture.mtac.{
    ArchEvolution,
    ArchProposition,
    ComplexityClass,
    CounterfactualPair,
    Decision,
    DecisionOption,
    Reversibility,
    TimePoint,
};

public fn key_rotation_evolution() -> ArchEvolution {
    ArchEvolution {
        trigger:       "key_age_exceeds_90_days",
        expected_time: TimePoint.Future(90 * 86400),
        cost_class:    ComplexityClass.Linear,
        reversibility: Reversibility.BoundedReversible(3600),
    }
}

public fn rotation_counterfactual() -> CounterfactualPair {
    let opt_90d = DecisionOption {
        name:        "rotate_90d",
        description: "Rotate signing keys every 90 days",
    };
    let opt_30d = DecisionOption {
        name:        "rotate_30d",
        description: "Rotate signing keys every 30 days",
    };
    CounterfactualPair {
        name: "rotation_cadence",
        base: Decision {
            name:       "key_cadence",
            options:    [opt_90d, opt_30d],
            chosen:     Maybe.Some(opt_90d),
            depends_on: [],
        },
        alternative: Decision {
            name:       "key_cadence",
            options:    [opt_90d, opt_30d],
            chosen:     Maybe.Some(opt_30d),
            depends_on: [],
        },
        stability_invariants: [
            ArchProposition.FoundationStable,
            ArchProposition.PublicApiUnchanged,
        ],
    }
}
```

What the MTAC checks verify on this data:

- `trigger` is non-empty and not `"never"` (`"key_age_exceeds_90_days"`) —
  `AP-031 PhantomEvolution` does not fire.
- `stability_invariants` is non-empty (`FoundationStable`,
  `PublicApiUnchanged`) — `AP-028 CounterfactualBrittleness` does
  not fire.
- Both `Decision` values resolve to declared options (`decision_is_resolved`
  returns `true`).

At the attribute level, `verum_kernel::arch_parse::parse_mtac_decision`
also parses the auxiliary `@mtac_decision(...)` form using
parameter-free variant names (`TimePoint.Now`, any of the five
`Observer` names, `ArchProposition.FoundationStable` /
`PublicApiUnchanged`, and any of the six MAL modalities):

```verum
@mtac_decision(
    point:       TimePoint.Now,
    by_observer: Observer.Auditor,
    proposition: ArchProposition.FoundationStable,
    modality:    ModalAssertion.Always,
)
public fn rotate_signing_keys() -> Result<(), Text>;
```

## 9. Why MTAC is part of ATS-V, not the property system

A natural question: *why is MTAC architectural rather than per-
function?* Two reasons:

1. **Granularity.** MTAC tracks decisions and evolution paths
   across the *project's lifetime* — a foundation or composition
   decision made at v1.0 may still be load-bearing at v3.5.
   Per-function modal annotations would multiply the annotation
   burden without adding precision.
2. **Observer projections.** The canonical five-observer roster
   (`EndUser`, `PeerCog`, `Stakeholder`, `Auditor`, `Adversary`)
   projects a cog's `ModuleShape` (`exposes`, `requires`,
   `foundation`, `at_tier`, `lifecycle`, `composes_with`). Those
   projections are inherently cog-level and corpus-level.

MTAC therefore lives in the architectural surface, where decisions,
evolutions, and observer equivalences are checked over shapes and
recorded in the audit chronicle.

## 10. Cross-references

- [MTAC anti-patterns (AP-027 .. AP-032)](./anti-patterns/mtac.md)
- [Counterfactual reasoning](./counterfactual.md) — the engine
  evaluating `CounterfactualPair` and `InvariantStatus`.
- [Adjunctions](./adjunctions.md) — the four canonical
  architectural adjunctions.
- [Audit protocol](./audit-protocol.md) — the gates
  (`--counterfactual`, `--adjunctions`, `--yoneda`, `--bundle`)
  that consume MTAC primitives.
- [Operationalisation](./operationalisation.md) — pure-data MTAC
  helpers and soundness pins in `core.architecture.mtac`.
- [Three orthogonal axes](./orthogonality.md) — why MTAC is
  architectural, not per-function.
