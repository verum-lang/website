---
sidebar_position: 12
title: "Architectural adjunctions"
description: "Four canonical adjunctions the analyzer recognises in architectural refactorings: Inline ⊣ Extract, Specialise ⊣ Generalise, Decompose ⊣ Compose, Strengthen ⊣ Weaken."
slug: /docs/architecture-types/adjunctions
---

# Architectural adjunctions

An **adjunction** in the architectural sense is a pair of refactoring
functors `(F, G)` with `F: Old → New` ⊣ `G: New → Old` — a forward
transformation paired with its inverse counterpart and an explicit witness
of what propositions are preserved and gained. The ATS-V adjunction
analyzer recognises four canonical pairs from before/after module shapes
(plus user-declared custom adjunctions) and checks preservation and gain
claims against both shapes.

The analyzer is implemented on the kernel side in
`crates/verum_kernel/src/arch_adjunction.rs` with a Verum-side data mirror
in `core/architecture/adjunction.vr`, and is exercised by the audit gate
`verum audit --adjunctions`.

## 1. The four canonical adjunctions

| Left adjoint (`Forward`) | Right adjoint (`Backward`) | Shape-delta recogniser (in the `Forward` direction) |
|---|---|---|
| **Inline** | **Extract** | `after.composes_with.len() < before.composes_with.len()` |
| **Specialise** | **Generalise** | `after.exposes.len() <= before.exposes.len()` with `foundation` and `stratum` unchanged |
| **Decompose** | **Compose** | `after.composes_with.len() > before.composes_with.len()` |
| **Strengthen** | **Weaken** | `after.preserves.len() > before.preserves.len()` |

When `direction` is `RefactoringDirection.Backward`, the classifier swaps
`(before_shape, after_shape)` before running the recognisers so both legs
of an adjoint pair map to the same `CanonicalAdjunction` variant. The
recognisers are tested in precedence order: `StrengthenWeaken`,
`DecomposeCompose`, `InlineExtract`, `SpecialiseGeneralise`, and finally
`CustomAdjunction(name)` when none of the four canonical deltas match.

```verum
public type CanonicalAdjunction is
    | InlineExtract
    | SpecialiseGeneralise
    | DecomposeCompose
    | StrengthenWeaken
    | CustomAdjunction(Text);

public type RefactoringDirection is
    | Forward
    | Backward;
```

## 2. Preservation and gain coverage

Every `Refactoring` pairs before/after `ModuleShape` values with an
`AdjunctionWitness` (from `core.architecture.mtac`):

```verum
public type Refactoring is {
    name: Text,
    direction: RefactoringDirection,
    before_shape: ModuleShape,
    after_shape: ModuleShape,
    witness: AdjunctionWitness,
};

public type AdjunctionVerdict is
    | Accepted
    | BrokenAdjointPair
    | PreservationFailure
    | GainClaimFailure;
```

For each refactoring, `analyze_refactoring` runs four checks:

1. **Classification** — inspects the before/after shape delta to select a
   `CanonicalAdjunction` (or custom tag).
2. **Adjoint-pair verification** — checks structural mirror equality of
   `(forward_name, backward_name)` under `is_adjoint_of`
   (`a.forward_name == b.backward_name && a.backward_name == b.forward_name`).
   Failure yields `AdjunctionVerdict.BrokenAdjointPair`.
3. **Preservation coverage (`PreservedCoverage`)** — checks every
   `ArchProposition` in `witness.preserved` against `before_shape` and
   `after_shape`:
   - `FoundationStable` requires `before.foundation == after.foundation`.
   - `PublicApiUnchanged` requires `before.exposes == after.exposes`.
   - `HasCapability` and custom propositions require the proposition to
     hold in both shapes (`held_before && held_after`).
   If any claimed preserved proposition fails, the verdict is
   `AdjunctionVerdict.PreservationFailure`.
4. **Gain coverage (`GainedCoverage`)** — checks every `ArchProposition`
   in `witness.gained`, requiring `!held_before && held_after`. If any
   claimed gain was already true before or fails to hold after, the
   verdict is `AdjunctionVerdict.GainClaimFailure`.

When all checks pass, the verdict is `AdjunctionVerdict.Accepted` with an
empty `diagnostics` list.

```verum
public type PreservedCoverage is {
    proposition: ArchProposition,
    held_before: Bool,
    held_after: Bool,
    preserved_actual: Bool,
};

public type GainedCoverage is {
    proposition: ArchProposition,
    held_before: Bool,
    held_after: Bool,
    gained_actual: Bool,
};

public type AdjunctionAnalysis is {
    schema_version: Int,
    refactoring_name: Text,
    canonical: CanonicalAdjunction,
    direction: RefactoringDirection,
    adjoint_pair_present: Bool,
    preserved_coverage: List<PreservedCoverage>,
    gained_coverage: List<GainedCoverage>,
    verdict: AdjunctionVerdict,
    diagnostics: List<Text>,
};
```

## 3. Inline ⊣ Extract

The Inline / Extract adjunction tracks composition-degree reduction:

- **Inline** (`Forward`) — absorbs helper cogs into the caller so
  `after.composes_with` shrinks (`after.composes_with.len() < before.composes_with.len()`).
- **Extract** (`Backward`) — splits logic out into helper cogs so
  `composes_with` grows back to the extracted partner list.

**Typical witness**: `forward_name: "inline"`, `backward_name: "extract"`,
with `preserved: [ArchProposition.FoundationStable, ArchProposition.PublicApiUnchanged]`.

**Worked example**:

```verum
// BEFORE — caller composes with my_app.format.user
@arch_module(
    lifecycle: Lifecycle.Definition,
    composes_with: ["my_app.format.user"],
)
module my_app.dashboard;

// AFTER — helper inlined into my_app.dashboard
@arch_module(
    lifecycle: Lifecycle.Definition,
    composes_with: [],
)
module my_app.dashboard;
```

Because `composes_with` shrank from one partner to zero while `foundation`
and `exposes` stayed identical, the analyzer classifies the move as
`InlineExtract` (`inline_extract`) and returns `Accepted`:

```text
refactoring_name: inline_format_user
canonical:        inline_extract
direction:        forward
adjoint_pair:     true
preserved:        [foundation_stable: true, public_api_unchanged: true]
gained:           []
verdict:          accepted
```

## 4. Specialise ⊣ Generalise

The Specialise / Generalise adjunction tracks interface narrowing under a
stable foundation and stratum:

- **Specialise** (`Forward`) — keeps or narrows `exposes`
  (`after.exposes.len() <= before.exposes.len()`) while `foundation` and
  `stratum` stay unchanged (and `preserves` / `composes_with` counts do
  not trigger a higher-precedence recogniser).
- **Generalise** (`Backward`) — widens `exposes` back to the more general
  capability surface under the same `foundation` and `stratum`.

Because `SpecialiseGeneralise` sits after `StrengthenWeaken`,
`DecomposeCompose`, and `InlineExtract` in classifier precedence, a move
that also changes `preserves` or `composes_with` classifies under the more
specific structural delta.

## 5. Decompose ⊣ Compose

The Decompose / Compose adjunction tracks splitting and merging modules:

- **Decompose** (`Forward`) — splits a cog into sub-cogs so
  `after.composes_with.len() > before.composes_with.len()`.
- **Compose** (`Backward`) — merges sub-cogs back together, reversing the
  composition-degree increase.

When running the `Backward` leg (Compose), the classifier swaps
`(before_shape, after_shape)` before testing the shape delta, so both the
split and its inverse merge classify as `DecomposeCompose`
(`decompose_compose`).

## 6. Strengthen ⊣ Weaken

The Strengthen / Weaken adjunction tracks declared boundary invariants in
`ModuleShape.preserves`:

- **Strengthen** (`Forward`) — adds one or more `BoundaryInvariant`
  entries to `preserves` (`after.preserves.len() > before.preserves.len()`,
  such as adding `BoundaryInvariant.AllOrNothing` or
  `BoundaryInvariant.AuthenticatedFirst`).
- **Weaken** (`Backward`) — removes declared invariants from `preserves`.

`StrengthenWeaken` has the highest precedence in `classify_refactoring`.
Like the other three canonical pairs, it is evaluated through the same
four-arm `AdjunctionVerdict` (`Accepted`, `BrokenAdjointPair`,
`PreservationFailure`, `GainClaimFailure`): weakening a shape while
claiming an unpreserved proposition in `witness.preserved` produces
`PreservationFailure`.

## 7. The audit gate output

`verum audit --adjunctions` runs a six-entry verification battery covering
each of the four canonical recognisers (`inline_extract`,
`specialise_generalise`, `decompose_compose`, `strengthen_weaken`), a
negative control (`preservation_failure_pin`, where `foundation` drifts
from `ZfcTwoInacc` to `Hott` under `FoundationStable` and MUST yield
`preservation_failure`), and a two-step chain composition pin
(`chain_composition`). It writes `target/audit-reports/adjunctions.json`:

```json
{
  "schema_version": 1,
  "kernel_version": "0.1.0",
  "discipline": "ats_v_adjunction_analyzer",
  "spec": "ats-v spec §20.6",
  "load_bearing": true,
  "canonical_adjunction_count": 4,
  "battery_size": 6,
  "entries": [
    {
      "entry": "inline_extract",
      "expected_canonical": "inline_extract",
      "expected_verdict": "accepted",
      "observed_canonical": "inline_extract",
      "observed_verdict": "accepted",
      "pin_ok": true,
      "analysis": {
        "schema_version": 1,
        "refactoring_name": "inline_two_helpers",
        "canonical": "InlineExtract",
        "direction": "Forward",
        "adjoint_pair_present": true,
        "preserved_coverage": [],
        "gained_coverage": [],
        "verdict": "Accepted",
        "diagnostics": []
      }
    }
  ]
}
```

The command succeeds (`load_bearing: true`) iff every pin in the battery
matches its expected canonical classification or verdict, including the
`preservation_failure_pin` negative control. If any pin fails, the command
exits nonzero.

## 8. Adjunction chains

Adjunctions compose sequentially: if `F ⊣ G` and `F' ⊣ G'`, then
`(F ∘ F') ⊣ (G' ∘ G)`. A multi-step sequence is represented by
`RefactoringChain` and analyzed by `analyze_chain`:

```verum
public type RefactoringChain is {
    steps: List<Refactoring>,
};

public type ChainAnalysis is {
    schema_version: Int,
    step_analyses: List<AdjunctionAnalysis>,
    chain_accepted: Bool,
};
```

```text
A   ─Decompose→   {A1, A2}   ─Inline→   B
                   ↑                    ↑
                   ─Compose─            ─Extract─
                       ↑                    ↑
                   {A1, A2}                A
```

`chain_accepted` is `true` iff `step_analyses` is **non-empty** and every
step's verdict is `AdjunctionVerdict.Accepted`. Empty chains are rejected
(`empty_chain_rejected_pin`) so absence of steps cannot pass as a valid
chain.

## 9. Why this matters

Making refactorings explicit typed transformations turns architectural
changes into checkable artefacts:

1. **Preservation claims are tested against shapes.** A refactoring that
   claims `FoundationStable` or `PublicApiUnchanged` while drifting the
   module's `foundation` or `exposes` surface fails with
   `PreservationFailure`.
2. **Gain claims cannot be vacuous.** A refactoring that claims to gain a
   capability (`HasCapability`) only passes if the capability was absent
   before and present after; otherwise it fails with `GainClaimFailure`.
3. **One-way changes are flagged.** Refactorings declared without a
   matching adjoint counterpart surface as
   [`AP-029 MissedAdjoint`](./anti-patterns/mtac.md#ap-029).

## 10. Cross-references

- [Counterfactual reasoning](./counterfactual.md) — non-destructive
  evaluation of architectural propositions across alternative shapes.
- [MTAC](./mtac.md) — `AdjunctionWitness`, `ArchProposition`, and the
  modal-temporal primitives shared with the adjunction analyzer.
- [Audit protocol](./audit-protocol.md) — the `--adjunctions` gate runner.
- [Anti-pattern overview](./anti-patterns/overview.md) — the 46-pattern
  catalog including `AP-029 MissedAdjoint`.
