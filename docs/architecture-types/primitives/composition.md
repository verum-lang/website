---
sidebar_position: 4
title: "Composition — cog-composition algebra"
description: "The Composition primitive: how cogs compose, the conservation laws, and the discipline of composes_with."
slug: /docs/architecture-types/primitives/composition
---

# Composition — cog-composition algebra

A **composition** in ATS-V is the typed relation between two cogs in
which one composes with (mounts / cites) the other. On the declarative
`ModuleShape` surface, Composition appears as a single list field:

```verum
composes_with: List<Text>,    // peer cog names this cog composes with
```

Behind that field sits a typed **composition algebra** `A ⊗ B`
implemented in `verum_kernel::arch_composition` and mirrored in
`core.architecture.composition`: which cogs may legally compose, how
capabilities and metadata combine across the boundary, and which
invariants the resulting graph must satisfy.

## 1. The composes_with field

Every cog declares the peer cogs it composes with via
`@arch_module(composes_with: [...])`:

```verum
@arch_module(
    composes_with: ["my_app.crypto", "my_app.config"],
)
module my_app.payment.checkout;
```

Two regimes govern `composes_with`:

- **`composes_with: ["a", "b", "c"]`** — explicit peer list. The ATS-V
  phase and cross-cog checkers resolve `"a"`, `"b"`, and `"c"` in the
  session shape registry to check direct and transitive foundation
  compatibility (`AP-005` / `AP-019`), lifecycle ordering
  (`AP-009` / `AP-024`), tier compatibility (`AP-004`), and retracted
  citations (`AP-033`). Acyclicity (`AP-003` /
  `CorpusInvariant.NoCircularDependencies`) lives in
  `verum_kernel::arch_anti_pattern` and `verum_kernel::arch_corpus`
  (not yet wired into `phase_ats_v` from `composes_with`).
- **`composes_with: []` (or omitted)** — no outgoing composition peers
  declared (`shape_default_for_unannotated()` initializes
  `composes_with` to `[]`). At the corpus-audit level,
  `verum audit --arch-corpus` builds its `composes_graph` for `AP-003`
  from resolved `mount` edges across `.vr` files (rather than from
  `composes_with` declarations, and without invoking `verify_corpus`).

## 2. The composition graph

Across a project, `composes_with` declarations drive peer checks while
`verum audit --arch-corpus` builds the `AP-003` cycle graph from
resolved `mount` edges across `.vr` files. Together they model the
directed dependency graph: an edge from cog `A` to cog `B` records that
`A` depends on or composes with `B`.

The graph is the project's *architectural skeleton*. Three
properties matter:

1. **Acyclicity.** The graph must be a DAG. A cog participating in a
   cycle triggers
   [`AP-003 DependencyCycle`](../anti-patterns/classical.md#ap-003), and
   the corpus-level check
   [`CorpusInvariant.NoCircularDependencies`](./corpus.md#2-1-nocirculardependencies)
   catches multi-hop cycles across the entire graph.
2. **Capability handoff discipline.** In pairwise composition `A ⊗ B`,
   every capability in `B.requires` must be satisfied by `A.exposes`
   (`B.requires ⊆ A.exposes`); any missing capability triggers
   [`AP-018 MissingHandoff`](../anti-patterns/articulation.md#ap-018).
   See [Capability primitive](./capability.md#3-capability-conservation-across-composition).
3. **Closure under lifecycle ordering.** If `A` cites `B` and `A`'s
   `Lifecycle` has rank `R`, then `B`'s `Lifecycle` must have rank `≥ R`
   (direct: `AP-009`; transitive: `AP-024`). See
   [Lifecycle primitive](./lifecycle.md#3-lifecycle-ordering-and-citation-discipline).

These checks form the structural discipline of the *composition algebra*.

## 3. The four canonical composition moves

The [adjunction analyzer](../adjunctions.md) (`core.architecture.adjunction`,
mirroring `verum_kernel::arch_adjunction`) classifies architectural
refactorings into four canonical adjoint pairs `F ⊣ G` (plus
`CustomAdjunction(Text)`):

| Adjoint pair (`CanonicalAdjunction`) | Forward (`F`) / Backward (`G`) | Shape-delta recogniser |
|--------------------------------------|--------------------------------|------------------------|
| **`InlineExtract`** | `Inline ⊣ Extract` | Composition degree decreases / increases |
| **`SpecialiseGeneralise`** | `Specialise ⊣ Generalise` | Foundation and stratum remain stable while specialising / generalising |
| **`DecomposeCompose`** | `Decompose ⊣ Compose` | `composes_with` grows / shrinks as a cog splits or merges along a seam |
| **`StrengthenWeaken`** | `Strengthen ⊣ Weaken` | `preserves` grows / shrinks |

Each move carries a preservation/gain coverage manifest verified by
`analyze_refactoring` and documented in [adjunctions](../adjunctions.md).

## 4. Cross-cog capability flow

When `compose(A, B)` (`A ⊗ B`) evaluates two shapes in
`verum_kernel::arch_composition`, it enforces capability handoff and
computes the composed `ModuleShape` fields deterministically:

```text
   A exposes:  [Cap1, Cap2]         A requires: [Cap0]
   B exposes:  [Cap3]               B requires: [Cap1]
                        │
                        │ A ⊗ B  (requires B.requires ⊆ A.exposes)
                        ▼
   Composed (A ⊗ B):
     exposes  = (A.exposes ∪ B.exposes) \ (B.requires ∩ A.exposes) = [Cap2, Cap3]
     requires = A.requires ∪ (B.requires \ A.exposes)              = [Cap0]
```

Specifically, `compose(A, B)` applies the following merge rules:

- **`exposes`**: union of `A.exposes` and `B.exposes`, minus capabilities
  from `A.exposes` that `B.requires` consumed (those become internal
  handoffs and are no longer surfaced externally).
- **`requires`**: `A.requires` union any `B.requires` not satisfied by
  `A.exposes` (when rule 1 succeeds, every `B.requires` is satisfied by
  `A.exposes`, so `requires` equals `A.requires`).
- **`preserves`**, **`consumes`**, **`composes_with`**: set-like union of
  both sides (the merged `preserves` entries remain declarations and do
  not by themselves prove behavioral preservation).
- **`foundation`**: the more specific foundation under
  `directly_subsumed_by` (`Mltt ⊑ Cic`, `Hott ⊑ Cubical`).
- **`at_tier`**: tier intersection (`compose_tiers`); a concrete tier
  narrows a `MultiTier` set, and two `MultiTier` sets intersect.
- **`stratum`**: meet on `LFnd < LCls < LClsTop` (`LAbs` is rejected).
- **`lifecycle`**: the lower-rank lifecycle (`min(A.rank, B.rank)` —
  composition is only as mature as its weakest member).
- **`cve_closure`**: meet across axes (each axis is closed only if both
  sides close it; `verifiable_strategy` takes the lower-rank strategy).
- **`strict`**: logical AND (`A.strict && B.strict`).
- **`capability_fields`**: `CapabilityFieldPresence { requires: false,
  exposes: false }` because composition derives values rather than
  authoring a new declaration.

Any capability in `B.requires` absent from `A.exposes` rejects `A ⊗ B`
with [`AP-018 MissingHandoff`](../anti-patterns/articulation.md#ap-018).
At the cog-body and multi-hop levels,
[`AP-001 CapabilityEscalation`](../anti-patterns/classical.md#ap-001) and
[`AP-022 CapabilityLaundering`](../anti-patterns/articulation.md#ap-022)
guard against undeclared body usage and multi-hop privilege escalation.

## 5. The associativity law

Architectural composition is intended to be **associative** for pairwise-compatible
triples:

```text
   (A ⊗ B) ⊗ C   ≡   A ⊗ (B ⊗ C)
```

Parenthesising a compatible triple differently must agree on the
resulting shape fields (`foundation`, `stratum`, `tier`, `strict`,
`lifecycle`). This matters especially when macros or multi-cog build
pipelines assemble compositions mechanically.

On the Verum side, `core.architecture.composition` declares the
kernel-discharge bridge `kernel_arch_composition_associative`; on the
kernel side, unit and property tests over `verum_kernel::arch_composition`
exercise the metadata algebra directly (property tests validate the
algebra's metadata behavior rather than proving behavioral refinement
of composed implementations). A failure is not a separate `AP-NNN` code
in the canonical 46-pattern catalog (`AP-001`..`AP-046`) — it fails the
kernel composition test suite directly.

## 6. The identity element

The trivial unit shape is `shape_default_for_unannotated()`
(`verum_kernel::arch::Shape::default_for_unannotated()`):

- `exposes: []`, `requires: []`, `preserves: []`, `consumes: []`,
  `composes_with: []`
- `at_tier: Tier.MultiTier([Tier.Interp, Tier.Aot])`
- `foundation: Foundation.ZfcTwoInacc`
- `stratum: MsfsStratum.LFnd`
- `strict: false`, `declarations: Maybe.None`

Composing two default shapes succeeds trivially (`compose(u, u)` returns
`CompositionResult.Composed(...)`), and composing an unannotated cog
with any compatible ZFC/LFnd shape adds no new capability requirements
or exposures.

## 7. Cog-package composition vs source-tree composition

The `composes_with` field is *cog-name* based, not file-path
based. The same compositional rules apply whether the composed
cog lives in:

- The same source tree (local cog).
- A workspace dependency (sibling cog).
- A registry-fetched cog package (remote cog).

The architectural checker walks the cog-name graph regardless of
physical file layout, keeping composition declarations invariant under
file or repository moves.

## 8. The transitive composition discipline

A subtle question: *if `A` composes with `B`, and `B` composes with
`C`, how does `C` affect `A`?*

Two distinct mechanisms apply:

- **Capability surface**: in `A ⊗ B`, capabilities from `A.exposes`
  consumed by `B.requires` become internal handoffs and drop out of the
  composed `exposes` list; capabilities `B` does not re-expose remain
  encapsulated behind `B`'s `Boundary` (`messages_in` / `messages_out`).
- **Transitive peer discipline**: the transitive peer walker
  (`verum_kernel::arch_transitive::for_each_transitive_peer`, bounded at
  depth `32`) still walks `A → B → C` along `composes_with` edges to
  catch multi-hop lifecycle regressions
  ([`AP-024 TransitiveLifecycleRegression`](../anti-patterns/articulation.md#ap-024))
  and multi-hop foundation downgrades
  ([`AP-019 FoundationDowngrade`](../anti-patterns/articulation.md#ap-019)).

Encapsulation hides internal capabilities from upstream callers, but it
never hides weaker foundations or unproved lifecycles from the
transitive audit walker.

## 9. composes_with and CVE Lifecycle

Declaring a peer in `composes_with` acts as a citation in the
[CVE](../cve/overview.md) sense. Three direct and transitive
consequences follow:

1. **Lifecycle ordering** — every direct peer `B`'s `Lifecycle` rank
   must be `≥ A`'s rank (else `AP-009 LifecycleRegression`), and every
   transitively reachable peer at depth `≥ 2` must likewise satisfy
   `rank ≥ A.rank` (else `AP-024 TransitiveLifecycleRegression`).
   Citing a `[✗]` `Retracted` cog from any active lifecycle triggers
   `AP-033 RetractedCitationUse`.
2. **Foundation compatibility** — `B`'s `Foundation` must be equal to
   or directly subsumed with `A`'s (else `AP-005 FoundationDrift`
   directly, or `AP-019 FoundationDowngrade` transitively).
3. **Stratum admissibility** — neither side may declare
   `MsfsStratum.LAbs` (`AP-011 AbsoluteBoundaryAttempt`).

The composition algebra is therefore *not* a free monoid — it is
constrained by the per-axis admissibility rules.

## 10. The operational engine — `core.architecture.composition`

The discussion above covers the *declarative* surface — the
`composes_with` field, the admissibility rules, and the conservation
laws. ATS-V also exposes the *operational* surface as a Verum-side cog
`core.architecture.composition`, which mirrors the kernel-side
`verum_kernel::arch_composition` module.

The operational surface exposes:

```verum
public type CompositionResult is
    | Composed(ModuleShape)
    | Rejected(List<AntiPatternViolation>);

public fn composition_result_is_composed(r: CompositionResult) -> Bool;
public fn composition_result_tag(r: CompositionResult) -> Text;
public fn composition_result_violation_count(r: CompositionResult) -> Int;

@kernel_discharge("kernel_arch_composition_engine")
public axiom kernel_arch_composition_engine() -> Bool;

@kernel_discharge("kernel_arch_composition_associative")
public axiom kernel_arch_composition_associative() -> Bool;
```

The kernel engine `verum_kernel::arch_composition::compose` is invoked
across multi-module chains by `verify_composition_chain` in
`verum_kernel::arch_phase` (mirrored by
[`core.architecture.phase`](../operationalisation.md#2-6-core-architecture-phase)).
For each step `(A, B)` in a chain, `compose(A, B)` evaluates four
pairwise metadata rules:

1. Capability flow (`B.requires ⊆ A.exposes`, else `AP-018 MissingHandoff`).
2. Foundation compatibility (`directly_subsumed_by`, else `AP-005 FoundationDrift`).
3. Tier compatibility (`tier_compatible_with`, else `AP-004 TierMixing`).
4. Stratum admissibility (neither side is `LAbs`, else `AP-011 AbsoluteBoundaryAttempt`).

Acyclicity (`AP-003 DependencyCycle` and
`CorpusInvariant.NoCircularDependencies`) is enforced at the graph and
corpus levels where the full `composes_with` graph is available. On
success, `compose` returns `CompositionResult.Composed(merged_shape)`;
on failure, it returns `CompositionResult.Rejected(violations)` carrying
stable codes from the canonical 46-pattern catalog (`AP-001`..`AP-046`).

`compose` checks the supplied architectural metadata; it does not
inspect implementation bodies, prove behavioral refinement, or establish
runtime ownership correspondence.

## 11. Cross-references

- [Capability primitive](./capability.md) — what flows through
  composition.
- [Lifecycle primitive](./lifecycle.md) — the rank discipline
  composition must respect.
- [Foundation primitive](./foundation.md) — the meta-theoretic
  profile composition must respect.
- [Stratum primitive](./stratum.md) — the logical-admissibility
  stratum composition must respect.
- [Boundary primitive](./boundary.md) — the discipline of edge
  traffic, where composition's transit happens.
- [Shape](./shape.md) — the aggregate carrier.
- [Corpus](./corpus.md) — cross-cog invariants and the transitive
  peer-walker.
- [Adjunctions](../adjunctions.md) — the four canonical adjoint pairs
  on the refactoring graph.
- [Operationalisation surface](../operationalisation.md) — full
  catalog of pure-data helpers and soundness pins.
- [Cross-side pin tests](../cross-side-pin.md) — alignment
  discipline.
- [Anti-pattern AP-003 DependencyCycle](../anti-patterns/classical.md#ap-003).
- [Anti-pattern AP-008 ResourceStraddling](../anti-patterns/classical.md#ap-008).
- [Anti-pattern AP-009 LifecycleRegression](../anti-patterns/classical.md#ap-009).
- [Anti-pattern AP-018 MissingHandoff](../anti-patterns/articulation.md#ap-018).
