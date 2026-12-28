---
sidebar_position: 6
title: "Foundation — meta-theoretic profile"
description: "The Foundation primitive: ZfcTwoInacc, Hott, Cubical, Cic, Mltt, Eff, and CustomFoundation — every cog declares the foundational profile its proof corpus rests on."
slug: /docs/architecture-types/primitives/foundation
---

# Foundation — meta-theoretic profile

A **foundation** in ATS-V is the meta-theoretic profile a cog's
proof corpus rests on. Verum's verification machinery admits
multiple foundations, and not every pair is automatically
compatible — composing two cogs whose foundations contradict
without an explicit functor-bridge triggers
[`AP-005 FoundationDrift`](../anti-patterns/classical.md#ap-005).

The Foundation primitive answers *"under which mathematical
universe does this cog's proof corpus live?"*. Cross-foundation
citations and foundation profiles are auditable via
`verum audit --framework-axioms`, `verum audit --foundation-profiles`,
`verum audit --framework-conflicts`, and `verum audit --arch-corpus`.

## 1. The Foundation variant

```verum
public type Foundation is
    | ZfcTwoInacc
    | Hott
    | Cubical
    | Cic
    | Mltt
    | Eff
    | CustomFoundation(Text, Text);   // (name, framework_corpus)
```

Six canonical profiles plus a custom escape hatch (mirrored on the
kernel side as `verum_kernel::arch::Foundation::Custom { name,
framework_corpus }`):

| Foundation | Tag (`foundation_tag`) | Reading | Typical use |
|------------|------------------------|---------|-------------|
| **`ZfcTwoInacc`** | `"zfc_two_inacc"` | Zermelo-Fraenkel set theory + 2 strongly inaccessible cardinals | The default. Verum's kernel rules are sound under this profile. |
| **`Hott`** | `"hott"` | Homotopy Type Theory (Univalent Foundations) | Higher inductive types, equivalences-as-equality. |
| **`Cubical`** | `"cubical"` | Cubical Type Theory | Computational interpretation of HoTT's path types. |
| **`Cic`** | `"cic"` | Calculus of Inductive Constructions | Coq/Rocq-style dependent inductive type theory. |
| **`Mltt`** | `"mltt"` | Martin-Löf Type Theory | The intuitionistic core of dependent type theory. |
| **`Eff`** | `"eff"` | Effective Topos | Hyland's realizability topos (constructive realizability semantics). |
| **`CustomFoundation(name, framework_corpus)`** | `"custom"` | Project-specific | User-defined foundation citing a registered framework corpus. |

## 2. The default — `ZfcTwoInacc`

When `@arch_module(...)` does not specify a foundation, the
compiler defaults to `Foundation.ZfcTwoInacc`. This is the
foundation under which:

- Verum's kernel rules are proved sound.
- The trusted-base kernel's universe hierarchy is interpretable.
- The reflection tower's finite reflection diagnostics discharge.

### Tag-usage convention

The `Foundation` variant type has seven constructors, while
`ZfcTwoInacc` is the standard tag across `core/` — including
`core/math/hott.vr` and `core/math/cubical.vr`. Those modules *expose*
HoTT and cubical primitives, but their `.vr` source is itself
implemented in Verum's standard ZFC meta-theory.

The non-ZFC canonical variants (`Hott`, `Cubical`, `Cic`, `Mltt`,
`Eff`) are reserved for cogs whose own `.vr` semantics require that
foundation's axioms for soundness. In `verum_kernel::arch_anti_pattern`,
claiming a foundation that contradicts cited axioms corresponds to
[`AP-023 FoundationForgery`](../anti-patterns/articulation.md#ap-023)
(currently exercised in kernel tests/probes; `foundation_forgeries` is
not yet populated by `phase_ats_v` or `verum audit --arch-corpus`).

## 3. Foundation compatibility table

`foundation_directly_subsumed_by(src, target)` (mirroring
`verum_kernel::arch::Foundation::directly_subsumed_by`) recognises
only identity plus two asymmetric canonical inclusions without an
explicit bridge:

| `src` | `target` | Justification |
|-------|----------|---------------|
| `F` | `F` (any canonical `F`) | Identity (reflexivity) |
| `Mltt` | `Cic` | CIC subsumes Martin-Löf Type Theory (MLTT + inductive families) |
| `Hott` | `Cubical` | Cubical Type Theory subsumes Book HoTT |

`foundation_directly_subsumed_by` is deliberately **asymmetric**:
`foundation_directly_subsumed_by(Cic, Mltt)` is `false`, and
`foundation_directly_subsumed_by(Cubical, Hott)` is `false` (pinned by
`foundation_canonical_inclusions_hold()` in `core.architecture.types`).

When composing two cogs `A` and `B`, `check_foundation_drift`
(`AP-005`), `compose(A, B)`, and `CorpusInvariant.FoundationConsistency`
accept the pair iff `A.foundation == B.foundation` or direct
subsumption holds in either direction (`Mltt ↔ Cic`, `Hott ↔ Cubical`).
All cross-paradigm pairs — such as `ZfcTwoInacc ↔ Hott`,
`ZfcTwoInacc ↔ Cic`, `ZfcTwoInacc ↔ Mltt`, or any pair involving
`CustomFoundation` — require an explicit functor-bridge.

## 4. Bridging foundations — `@framework(bridge_corpus, ...)` and `@arch_corpus`

When two cogs in incompatible foundations need to compose, ATS-V
documents the cross-foundation seam through two attribute surfaces:

1. **Citation marker on the bridging axiom or theorem** via
   `@framework(bridge_corpus, "...")`:

```verum
@framework(bridge_corpus, "Voevodsky 2014 — simplicial set model of UF (Hott → ZfcTwoInacc)")
public axiom lift_hott_to_zfc() -> Bool;
```

2. **Corpus-level bridge declaration** via
   `@arch_corpus(foundation_bridges: [...])` (parsed by
   `verum_kernel::arch_parse::parse_arch_corpus`, which currently has
   no compiler/CLI callers outside kernel unit tests):

```verum
@arch_corpus(
    invariants: [
        CorpusInvariant.NoCircularDependencies,
        CorpusInvariant.FoundationConsistency,
        CorpusInvariant.NoLAbsClaim,
        CorpusInvariant.CapabilityClosure,
    ],
    foundation_bridges: [
        ("my_app.research.eq_proofs", "hott_to_zfc_simplicial_bridge"),
    ],
)
module my_app.root;
```

Note on current checker wiring:

- `@framework(bridge_corpus, "...")` surfaces in
  `verum audit --framework-axioms` and
  `verum audit --foundation-profiles` as part of the project's
  machine-readable trusted boundary, making the interpretation theorem
  explicit for auditors.
- Neither `check_foundation_drift` (`AP-005`) nor
  `check_foundation_consistency` (`CorpusInvariant.FoundationConsistency`)
  suppresses incompatible foundation pairs based on
  `foundation_bridges` or `@framework(bridge_corpus, ...)` today;
  automatic bridge-aware suppression is not yet wired into the compiler
  or CLI.

## 5. Why foundations matter — soundness consequences

Two reasons ATS-V tracks foundations explicitly rather than admitting
arbitrary cross-foundation composition:

### 5.1 Different foundations have incompatible axioms

Voevodsky's univalence axiom holds in `Hott` and `Cubical` but is
incompatible with UIP (uniqueness of identity proofs) in classical
`MlttUip` / `Cic` settings. Composing a univalence-dependent cog with a
UIP-dependent cog without isolation or an explicit bridge derives a
contradiction.

The Foundation primitive prevents silent cross-paradigm composition,
catching direct edges via
[`AP-005 FoundationDrift`](../anti-patterns/classical.md#ap-005) and
multi-hop chains (`depth ≥ 2`) via
[`AP-019 FoundationDowngrade`](../anti-patterns/articulation.md#ap-019).

### 5.2 Different foundations have different universe hierarchies

`ZfcTwoInacc` models universes via two strongly inaccessible cardinals
(`κ₁ < κ₂`), whereas `Cic`, `Mltt`, and `Hott` carry distinct
cumulativity and universe-polymorphism disciplines. Mixing universe
assumptions across foundations without an explicit interpretation
produces unsound universe-level reasoning.

## 6. Auditing foundations and framework citations

Four `verum audit` flags inspect a project's foundational surface:

- **`verum audit --framework-axioms`** — enumerates every
  `@framework(name, "citation")` marker attached to `axiom`, `theorem`,
  `lemma`, and `corollary` declarations, grouped by framework name:

```text
$ verum audit --framework-axioms

Framework-axiom trusted boundary
────────────────────────────────────────
  Parsed 42 .vr file(s), skipped 0 unparseable file(s).

  Found 4 marker(s) across 2 framework(s):

  ▸ bridge_corpus (1 marker)
    · axiom lift_hott_to_zfc  —  Voevodsky 2014 — simplicial set model of UF  (src/bridges/hott_to_zfc.vr)

  ▸ lurie_htt (3 markers)
    · axiom sheafification_is_topos  —  HTT 6.2.2.7  (src/category.vr)
    · axiom adjoint_functor_thm      —  HTT 5.5.2.9  (src/category.vr)
    · axiom accessible_inf_cat       —  HTT 5.4.2    (src/category.vr)
```

- **`verum audit --foundation-profiles`** — classifies every
  `@framework(...)` citation into its underlying logical foundation
  (`FoundationProfile` in `verum_kernel::foundation_profile`), prints
  per-foundation counts and unresolved framework names, flags
  incompatible pairs (such as UIP ⊥ univalence), and writes
  `target/audit-reports/foundation-profiles.json`.
- **`verum audit --framework-conflicts`** — checks distinct cited
  framework names against the known incompatibility matrix and exits
  non-zero on conflicts.
- **`verum audit --arch-corpus`** — reports every annotated cog's
  declared `@arch_module(foundation: ...)` tag alongside cross-cog
  `AP-005` / `AP-019` violations in
  `target/audit-reports/arch-corpus.json`.

## 7. Custom foundations

Projects requiring a foundation outside the six canonical profiles
construct `Foundation.CustomFoundation(name, framework_corpus)` on the
Verum side (mirroring `verum_kernel::arch::Foundation::Custom { name,
framework_corpus }`):

```verum
mount core.architecture.types.{Foundation, foundation_tag};

public fn lambda_pi_foundation() -> Foundation {
    Foundation.CustomFoundation(
        "lambda_pi_modulo",
        "Cousineau-Dowek 2007 — lambda-Pi calculus modulo",
    )
}
```

Custom foundations:

- Carry both a human-readable `name` and a `framework_corpus` citation
  and render tag `"custom"` via `foundation_tag`.
- Are **opaque** to `foundation_directly_subsumed_by` — every
  composition with another foundation requires an explicit bridge.
- Trigger [`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039)
  when paired with `Lifecycle.Theorem(...)` without an explicit
  `declarations.anchoring` field (since custom foundations lie outside
  the six CHL-domain profiles).

**Parser limitation:** `verum_kernel::arch_parse::parse_foundation`
accepts the six canonical bare variants (`ZfcTwoInacc`,
`Hott`, `Cubical`, `Cic`, `Mltt`, `Eff`) in `@arch_module(foundation: ...)`.
Cogs operating under a custom foundation cite their external corpus via
`@framework(<corpus>, "<citation>")` alongside the programmatic
`Foundation.CustomFoundation(...)` value.

## 8. Foundation anti-patterns

Four anti-patterns enforce foundation discipline across declarations,
bodies, and cross-cog graphs:

| Anti-pattern | Scope | Trigger |
|--------------|-------|---------|
| [`AP-005 FoundationDrift`](../anti-patterns/classical.md#ap-005) | Direct composition | Composing two cogs whose foundations are neither equal nor directly subsumed (`Mltt → Cic`, `Hott → Cubical`) without a bridge |
| [`AP-019 FoundationDowngrade`](../anti-patterns/articulation.md#ap-019) | Multi-hop (`depth ≥ 2`) | Transitive `composes_with` chain reaches an incompatible foundation without a bridge |
| [`AP-023 FoundationForgery`](../anti-patterns/articulation.md#ap-023) | Declaration ↔ citation | Declared `Shape.foundation` contradicts cited framework axioms (kernel predicate exercised by tests/probes; `foundation_forgeries` not yet wired in compiler/CLI) |
| [`AP-026 FoundationContentMismatch`](../anti-patterns/articulation.md#ap-026) | Declaration ↔ body | Body cites constructs from a foreign foundation not directly subsumed by `Shape.foundation` |

In addition, [`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039)
requires any `[T]` `Theorem` cog outside the six CHL-domain foundations
to declare `declarations.anchoring` explicitly.

## 9. Worked example — multi-foundation project

A project combining a ZFC-grounded production cog, a HoTT-grounded
research cog, and an explicit corpus bridge:

```verum
// Production cog — ZFC-grounded
@arch_module(
    lifecycle:  Lifecycle.Definition,
    foundation: Foundation.ZfcTwoInacc,
)
module my_app.production.payment;

// Research cog — HoTT-grounded
@arch_module(
    lifecycle:  Lifecycle.Conditional(["univalence axiom admitted"]),
    foundation: Foundation.Hott,
)
module my_app.research.eq_proofs;

// Bridge cog — explicit framework citation
@arch_module(
    lifecycle:  Lifecycle.Postulate("Voevodsky 2014 · simplicial set model"),
    foundation: Foundation.ZfcTwoInacc,
)
module my_app.bridges.hott_to_zfc;

@framework(bridge_corpus, "Voevodsky 2014 — simplicial set model (Hott → ZfcTwoInacc)")
public axiom interpret_hott_in_zfc() -> Bool;
```

`verum audit --arch-corpus` enumerates each cog's declared foundation
(flagging unbridged cross-foundation peers via `AP-005` / `AP-019`),
while `verum audit --framework-axioms` and
`verum audit --foundation-profiles` surface the load-bearing
`@framework(bridge_corpus, ...)` citation. (`@arch_corpus(foundation_bridges: ...)`
is parsed by `verum_kernel::arch_parse::parse_arch_corpus` in kernel
tests and is not yet wired to suppress `AP-005` in the CLI.)

## 10. Cross-references

- [Lifecycle primitive](./lifecycle.md) — the CVE 7-symbol
  taxonomy that composes alongside Foundation.
- [Stratum primitive](./stratum.md) — the logical-admissibility
  stratum paired with Foundation.
- [Shape](./shape.md) — the aggregate carrier.
- [Anti-pattern AP-005 FoundationDrift](../anti-patterns/classical.md#ap-005).
- [Anti-pattern AP-019 FoundationDowngrade](../anti-patterns/articulation.md#ap-019).
- [Anti-pattern AP-023 FoundationForgery](../anti-patterns/articulation.md#ap-023).
- [Anti-pattern AP-026 FoundationContentMismatch](../anti-patterns/articulation.md#ap-026).
- [Verification → framework axioms](../../verification/framework-axioms.md)
  — the `@framework(...)` citation and inventory machinery.
- [Verification → reflection tower](../../verification/reflection-tower.md)
  — the meta-theoretic hierarchy Foundation participates in.
