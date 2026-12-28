---
sidebar_position: 8
title: "Stratum — logical admissibility stratum"
description: "The MsfsStratum primitive: a cog's logical-admissibility profile (LFnd / LCls / LClsTop / LAbs — constructive / classical / classical+reflection / absolute). LAbs is unconditionally inadmissible by AFN-T α (AP-011)."
slug: /docs/architecture-types/primitives/stratum
---

# Stratum — logical admissibility stratum

A **stratum** in ATS-V is a cog's **logical-admissibility
profile**: which reasoning principles its content is allowed to
use, and how it composes across the stratum lattice. The stratum
primitive answers *"how much logical commitment does this cog carry?"*

:::info{title="Name borrowing — not the MSFS stratification of 𝔐"}
The variant names `LFnd` / `LCls` / `LClsTop` / `LAbs` are
borrowed from MSFS ([Sereda 2026,
DOI 10.5281/zenodo.19755781](https://doi.org/10.5281/zenodo.19755781)),
but the ATS-V stratum measures a **different thing**. In MSFS
proper, the strata classify objects of the moduli space `𝔐` **by
role** — `L_Fnd` = Rich foundations (R1)–(R5), `L_Cls` =
*classifiers* (M1)–(M5) (meta-frameworks such as ∞-cosmoi or
Univalent Foundations, not "classical systems"), `L_Cls^⊤` =
maximal classifiers — whereas the ATS-V stratum grades a cog's
*reasoning commitment*: constructive → classical → classical +
reflection → absolute. The two ladders touch only at the top:
`LAbs` is inadmissible here *because* AFN-T proves `L_Abs = ∅`
there. For the paper-faithful MSFS coordinate of a theorem, see
[MSFS Coordinate](../../verification/msfs-coord.md).
:::

```verum
public type MsfsStratum is
    | LFnd
    | LCls
    | LClsTop
    | LAbs;
```

Four strata, in order of increasing logical commitment:

| Stratum | Tag (`stratum_tag`) | Reading | Admissibility (`stratum_is_admissible`) |
|---------|---------------------|---------|-----------------------------------------|
| **`LFnd`** | `"l_fnd"` | Foundational level — constructive base content | `true` (default) |
| **`LCls`** | `"l_cls"` | Classical level — classical reasoning principles | `true` |
| **`LClsTop`** | `"l_cls_top"` | Classical-top level — classical reasoning with top-level reflection | `true` |
| **`LAbs`** | `"l_abs"` | Absolute level — absolute / reflective quantification | `false` — **unconditionally inadmissible** by AFN-T α (MSFS Theorem 5.1) |

## 1. Why a stratification?

The MSFS discipline addresses a fundamental issue in formal
foundations: as you climb in proof-theoretic strength, you acquire
stronger reasoning principles but also stronger meta-theoretic
commitments. Explicit stratification keeps strong content
*addressable* while preventing an unqualified claim from reaching the
impossible absolute boundary.

Verum's `MsfsStratum` makes this stratification first-class. A cog's
stratum is declared in `@arch_module(stratum: ...)` and enforced by
[`AP-011 AbsoluteBoundaryAttempt`](../anti-patterns/articulation.md#ap-011)
and corpus invariant [`NoLAbsClaim`](./corpus.md#2-3-nolabsclaim).

## 2. The four strata in detail

### 2.1 `LFnd` — foundational

The base level. Content here:

- Uses constructive reasoning without classical axioms (LEM, AC).
- Is admissible under every `Foundation` profile.

This is the default stratum in `shape_default_for_unannotated()`. Most
application and standard-library cogs stay at `LFnd`.

### 2.2 `LCls` — classical

The classical level. Content here:

- May use classical principles (such as LEM or AC).
- Pairs naturally with classical foundations (`ZfcTwoInacc`, `Cic`).
- Under purely constructive foundations (`Hott`, `Cubical`), classical
  assumptions should be isolated as explicit conditions or bridges.

### 2.3 `LClsTop` — classical with top-level reflection

The classical-top level adds top-level reflection — reasoning over
reflection principles at the top of the admissible ladder:

- Combines classical principles with reflection-tower discharge
  (see [reflection tower](../../verification/reflection-tower.md)).
- Is the highest admissible stratum in ATS-V (`stratum_is_admissible(LClsTop) == true`).

### 2.4 `LAbs` — absolute

The absolute level represents unrestricted absolute quantification,
which AFN-T α (MSFS Theorem 5.1) proves is uniformly empty
(`L_Abs = ∅`):

- `stratum_is_admissible(MsfsStratum.LAbs)` returns `false`
  unconditionally (pinned by `stratum_l_abs_unique_inadmissible()` in
  `core.architecture.types` and `msfs_stratum_l_abs_is_inadmissible` in
  `verum_kernel::arch`).
- Declaring `stratum: MsfsStratum.LAbs` unconditionally fails
  [`AP-011 AbsoluteBoundaryAttempt`](../anti-patterns/articulation.md#ap-011)
  at `Error` severity and corpus invariant
  [`CorpusInvariant.NoLAbsClaim`](./corpus.md#2-3-nolabsclaim).

The variant exists in `MsfsStratum` precisely so that an attempt to
claim the absolute boundary is representable, parseable, and
deterministically rejected by the checker rather than silently ignored.

## 3. The stratum-admissibility check

[`AP-011 AbsoluteBoundaryAttempt`](../anti-patterns/articulation.md#ap-011)
(`verum_kernel::arch_anti_pattern::check_stratum_admissible`) fires at
`Error` severity whenever a cog declares `stratum: MsfsStratum.LAbs`:

```verum
// ERROR: triggers ATS-V-AP-011 AbsoluteBoundaryAttempt (stratum = l_abs)
@arch_module(stratum: MsfsStratum.LAbs)
module my_app.invalid_absolute;
```

Diagnostic summary:

```text
error: [ATS-V ATS-V-AP-011] AbsoluteBoundaryAttempt (in `my_app.invalid_absolute`): Inadmissible MSFS stratum: l_abs
note: MSFS Theorem 5.1 (AFN-T α) proves L_Abs is empty. No cog can legitimately declare stratum = LAbs.
note: Suggested fix: Choose stratum from {LFnd, LCls, LClsTop}.
```

Remediation is always to select an admissible stratum from
`{MsfsStratum.LFnd, MsfsStratum.LCls, MsfsStratum.LClsTop}` matching
the cog's actual reasoning discipline.

## 4. Why `LAbs` has no override — helpers and composition

Unlike cross-tier calls (`@bridge_tier`) or cross-foundation seams
(`@framework(bridge_corpus, ...)`), `MsfsStratum.LAbs` admits **no**
override attribute or certificate escape hatch: AFN-T α proves the
stratum is empty, so both single-cog checking (`AP-011`) and
whole-corpus checking (`CorpusInvariant.NoLAbsClaim`) reject it
unconditionally.

Across pairwise composition `compose(A, B)` in
`verum_kernel::arch_composition`:

- If either `A.stratum` or `B.stratum` is `LAbs`, composition is
  rejected with `AP-011 AbsoluteBoundaryAttempt`.
- Otherwise, the composed shape takes the **meet** (`min`) on the
  admissible chain `LFnd < LCls < LClsTop`: for example, composing an
  `LFnd` cog with an `LCls` cog yields `LFnd`.

Pure-data helpers in `core.architecture.types` (mirrored on
`verum_kernel::arch::MsfsStratum`):

- `stratum_tag(s: MsfsStratum) -> Text` — `"l_fnd"`, `"l_cls"`,
  `"l_cls_top"`, `"l_abs"`.
- `stratum_is_admissible(s: MsfsStratum) -> Bool` — `false` for `LAbs`,
  `true` for `LFnd`, `LCls`, `LClsTop`.
- `stratum_l_abs_unique_inadmissible() -> Bool` — soundness pin
  asserting `LAbs` is the unique inadmissible variant.

## 5. The MSFS-coordinate and foundation-alignment audits

ATS-V's per-cog `(Foundation, MsfsStratum)` declaration works alongside
Verum's theorem-level MSFS coordinate machinery:

- **`verum audit --arch-corpus`** walks every annotated cog, reports
  each cog's `foundation` and `stratum` tags, and runs the corpus-wired
  anti-pattern checks — including
  [`AP-011 AbsoluteBoundaryAttempt`](../anti-patterns/articulation.md#ap-011)
  (inadmissible `LAbs`) and
  [`AP-005 FoundationDrift`](../anti-patterns/classical.md#ap-005) /
  [`AP-019 FoundationDowngrade`](../anti-patterns/articulation.md#ap-019)
  (cross-cog foundation mismatches). Body-vs-declared foundation check
  [`AP-026 FoundationContentMismatch`](../anti-patterns/articulation.md#ap-026)
  runs in the compiler's `phase_ats_v` (note that
  `verum audit --arch-corpus` leaves `foreign_foundation_constructs`
  empty).
- **`verum audit --coord`**, **`--coord-consistency`**, and
  **`--no-coord`** compute and validate the theorem-level MSFS
  coordinate `(Framework, ν, τ)` over proof terms (see
  [MSFS Coordinate](../../verification/msfs-coord.md)).

Recommended `(Foundation, Stratum)` pairing discipline:

| Foundation | Stratum | Typical Lifecycle |
|------------|---------|-------------------|
| `ZfcTwoInacc` | `LFnd` | Any admissible status (`Definition`, `Conditional`, `Postulate`, `Theorem` with CVE closure) |
| `ZfcTwoInacc` | `LCls` | `Definition` / `Conditional` / `Theorem` with explicit classical assumptions |
| `ZfcTwoInacc` | `LClsTop` | `Postulate` / `Conditional` under reflection-tower discharge |
| `Hott` / `Cubical` | `LFnd` | Constructive univalent/cubical content |
| Any | `LAbs` | **Forbidden** (`AP-011` and `CorpusInvariant.NoLAbsClaim`) |

## 6. Stratum and the register-mixing pattern

Stratum (`MsfsStratum`) and
[`AP-006 RegisterMixing`](../anti-patterns/classical.md#ap-006) are
distinct, complementary checks:

- **`MsfsStratum`** grades the *logical-reasoning commitment* of a cog
  (`LFnd` / `LCls` / `LClsTop` / forbidden `LAbs`), enforced by
  `AP-011` and `CorpusInvariant.NoLAbsClaim`.
- **`AP-006 RegisterMixing`** enforces the CVE L6 antiphilosophical
  register prohibition (`verum_kernel::arch_anti_pattern::check_register_mixing`):
  formal theorems must not cite forbidden epistemic registers
  (`ForbiddenRegisterKind`: `AuthoritativeAppeal`, `Phenomenological`,
  `Traditional`, `Interpretive`, `OntologicalDeclaration`) as
  load-bearing justification, regardless of which admissible stratum
  the cog occupies.

Even at `LCls` or `LClsTop`, load-bearing justifications must remain
structural, kernel-discharged, or formally cited via `@framework(...)`.

## 7. Default stratum behaviour

Cogs without an explicit `stratum:` field default to
`MsfsStratum.LFnd` via `shape_default_for_unannotated()`. This is the
most conservative admissible level — cogs stay constructive by default
and opt into `LCls` or `LClsTop` explicitly when needed.

## 8. Worked example — multi-stratum project

```verum
// LFnd-stratum: production code, constructive base
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LFnd,
    lifecycle:  Lifecycle.Definition,
)
module my_app.production.payment;

// LCls-stratum: classical content used in classical theorems
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LCls,
    lifecycle:  Lifecycle.Conditional(["LEM admitted at this stratum"]),
)
module my_app.classical.continuum_proof;

// LClsTop-stratum: classical with top-level reflection
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LClsTop,
    lifecycle:  Lifecycle.Postulate("Pohlers 2009 · iterated reflection"),
)
module my_app.advanced.reflection_proofs;
```

The corpus audit walks every annotated cog and prints its foundation,
stratum, mounts, and violation count:

```text
$ verum audit --arch-corpus

ATS-V whole-corpus cross-cog architectural analysis
─────────────────────────────────────────────────────
  N annotated cogs walked; 0 cross-cog violations.

  Cog                                       Foundation      Stratum    Mounts   Violations
  ────────────────────────────────────────  ──────────────  ─────────  ───────  ──────────
  my_app.production.payment                 zfc_two_inacc   l_fnd      0        0
  my_app.classical.continuum_proof          zfc_two_inacc   l_cls      0        0
  my_app.advanced.reflection_proofs         zfc_two_inacc   l_cls_top  0        0
```

One row per cog, with the `Stratum` column showing the canonical tag
(`l_fnd`, `l_cls`, `l_cls_top`). Pass `--format json` to inspect or
aggregate the `stratum` field programmatically from
`target/audit-reports/arch-corpus.json`.

Keeping the bulk of cogs at `LFnd` is the healthy baseline; climbing to
`LCls` or `LClsTop` should be deliberate and explicit.

## 9. Cross-references

- [Foundation primitive](./foundation.md) — the meta-theoretic
  profile paired with Stratum.
- [Lifecycle primitive](./lifecycle.md) — the CVE 7-symbol
  taxonomy.
- [Composition primitive](./composition.md) — meet semantics on
  `LFnd < LCls < LClsTop`.
- [Corpus primitive](./corpus.md) — `CorpusInvariant.NoLAbsClaim`.
- [Anti-pattern AP-006 RegisterMixing](../anti-patterns/classical.md#ap-006) —
  CVE L6 forbidden epistemic register citations.
- [Anti-pattern AP-011 AbsoluteBoundaryAttempt](../anti-patterns/articulation.md#ap-011) —
  the canonical stratum-admissibility check (`stratum ≠ LAbs`).
- [Anti-pattern AP-026 FoundationContentMismatch](../anti-patterns/articulation.md#ap-026) —
  body-vs-declared foundation alignment.
- [Verification → MSFS coord](../../verification/msfs-coord.md)
  — the theorem-level `(Framework, ν, τ)` MSFS-coordinate machinery.
- [Verification → reflection tower](../../verification/reflection-tower.md)
  — the reflection-tower diagnostics.
