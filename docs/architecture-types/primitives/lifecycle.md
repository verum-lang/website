---
sidebar_position: 5
title: "Lifecycle — CVE 7-symbol taxonomy"
description: "How Verum codes the maturity of every architectural artefact: nine variants mapped onto the seven canonical CVE glyphs."
slug: /docs/architecture-types/primitives/lifecycle
---

# Lifecycle — CVE 7-symbol taxonomy

Every Verum cog declares its `ModuleShape.lifecycle` (kernel
`Shape.lifecycle`) — the artefact's position in the
[CVE seven-symbol taxonomy](../cve/seven-symbols.md). The
declaration is read by the audit machinery, by the linter, by the
compiler's anti-pattern catalog, and by the dual-audience surface
that renders both developer-facing and auditor-facing views.

This page is the operational reference. For the conceptual story
behind the seven symbols, read
[CVE — Constructive / Verifiable / Executable](../cve/overview.md);
for the canonical glyph table, read
[CVE — seven canonical symbols](../cve/seven-symbols.md). This
page assumes both.

## 1. The Lifecycle variant

```verum
public type ConfidenceLevel is
    | Low | Medium | High;

public type Lifecycle is
    | Hypothesis(ConfidenceLevel)
    | Plan(Text)
    | Postulate(Text)
    | Definition
    | Conditional(List<Text>)
    | Theorem(Text)
    | Interpretation(Text)
    | Retracted(Text, Maybe<Text>)
    | Obsolete(Text, Maybe<Text>);
```

Nine variants — seven of them correspond to the canonical CVE glyphs;
two (`Plan` and `Obsolete`) are ATS-V legacy variants retained for
backward compatibility.

| Variant | CVE glyph (`lifecycle_cve_glyph`) | Tag (`lifecycle_tag`) | Rank (`lifecycle_rank`) | Mature-corpus admissible? |
|---------|-----------------------------------|-----------------------|-------------------------|---------------------------|
| `Theorem(since)` | `[T]` (`"T"`) | `"theorem"` | 6 | yes (requires complete CVE closure) |
| `Definition` | `[D]` (`"D"`) | `"definition"` | 5 | yes |
| `Conditional(conditions)` | `[C]` (`"C"`) | `"conditional"` | 5 | yes |
| `Postulate(citation)` | `[P]` (`"P"`) | `"postulate"` | 4 | yes |
| `Plan(target_completion)` | `"Plan"` (legacy) | `"plan"` | 3 | legacy default when unannotated |
| `Hypothesis(confidence)` | `[H]` (`"H"`) | `"hypothesis"` | 2 | kernel requires `@plan(...)` (`AP-034`, currently fires unconditionally in compiler/CLI) |
| `Interpretation(reason)` | `[I]` (`"I"`) | `"interpretation"` | 1 | no — forbidden in `strict: true` (`AP-035`; corpus flag unwired) |
| `Retracted(reason, repl)` | `[✗]` (`"✗"`) | `"retracted"` | 0 | no — citing produces `AP-033` |
| `Obsolete(reason, repl)` | `[O]` (`"O"`, legacy) | `"obsolete"` | 0 | no — replace before removal |

## 2. Declaration sites

A cog declares Lifecycle once, in the `@arch_module(...)`
attribute on its `module …;` statement:

```verum
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LFnd,
    lifecycle:  Lifecycle.Definition,
)
module my_app.checkout;
```

Two corollaries:

1. **One Lifecycle per cog.** Lifecycle is a module-level claim, not a
   per-function attribute. Function-level verification granularity is
   expressed via `@verify(strategy)` (the verification ladder).
   (In `verum_kernel::arch_parse::parse_lifecycle`, `Hypothesis(...)`
   currently normalizes to `ConfidenceLevel.Medium`, `Conditional(...)`
   normalizes its conditions list to empty, and `Retracted(...)`
   normalizes `replacement` to `Maybe.None`; `@plan(...)` is not yet
   parsed into `DiagnosticContext.has_plan_attribute`.)
2. **Defaults and strictness.** When `lifecycle` is omitted from
   `@arch_module(...)`, `shape_default_for_unannotated()` defaults it
   to `Lifecycle.Plan("unspecified")`. When `strict: true` is set, the
   parser requires complete CVE closure (`cve_closure` or the three
   flat `cve_closure_*` fields), `AP-035` rejects
   `Lifecycle.Interpretation`, `AP-037` requires `declarations.purpose`,
   and for `Lifecycle.Theorem(...)` `AP-038` requires
   `declarations.substrate`.

## 3. Lifecycle ordering and citation discipline

The poset on `Lifecycle` is *load-bearing* in the architectural checker.
[`AP-009 LifecycleRegression`](../anti-patterns/classical.md#ap-009)
enforces a single strict rank inequality on every direct citation:

> A cog with Lifecycle of rank `R` may only cite cogs with
> Lifecycle of rank `≥ R` (violation fires whenever
> `citing.lifecycle.rank() > cited.lifecycle.rank()`).

The rank ordering is:

```text
Theorem(6) > {Definition, Conditional}(5) > Postulate(4) > Plan(3)
  > Hypothesis(2) > Interpretation(1) > {Retracted, Obsolete}(0)
```

Consequences of the rank poset:

- A `[T]` `Theorem` cog (rank 6) may cite `[T]` cogs (rank 6); citing
  any strictly lower-rank cog (such as `[D]`/`[C]` at 5, `[P]` at 4, or
  `[H]` at 2) triggers `AP-009`.
- A `[D]` `Definition` or `[C]` `Conditional` cog (rank 5) may cite
  `[T]` (6), `[D]` (5), or `[C]` (5), but not `[P]` (4), `Plan` (3),
  `[H]` (2), `[I]` (1), or `[✗]`/`[O]` (0).
- A `[P]` `Postulate` cog (rank 4) may cite rank `≥ 4`, and so on down
  the poset.

A common pitfall is *transitive* lifecycle regression: cog `A` (rank 6)
cites cog `B` (rank 6), which in turn cites cog `C` (rank 2 `[H]`). The
direct edge `A → B` satisfies `AP-009`, but the 2-hop chain `A → B → C`
triggers
[`AP-024 TransitiveLifecycleRegression`](../anti-patterns/articulation.md#ap-024)
via `verum_kernel::arch_transitive::resolve_transitive_lifecycle_regressions`.

## 4. Variant-by-variant operational guide

Each variant has a recommended discipline for *when to use it*,
*what additional attributes to add*, and *how to mature it*.

### 4.1 `Theorem(since: Text)` — `[T]`

**When:** the cog is fully proved, its verification claims discharge at
the declared `VerifyStrategy`, and all three CVE axes (Constructive,
Verifiable, Executable) are closed.

**Companion attributes:** `@verify(certified)` (or another strong
strategy) on public functions, full `cve_closure` (either record
`cve_closure: CveClosure { ... }` or flat `cve_closure_C` /
`cve_closure_V_strategy` / `cve_closure_E`), and optionally
`@framework(...)` markers for cited external results. In **strict
mode**, the cog must also declare:

- `declarations.purpose: Maybe.Some(Purpose { ... })` — declared
  thresholds bounding the audit
  ([`AP-037 BoundlessAudit`](../anti-patterns/articulation.md#ap-037)).
- `declarations.substrate: Maybe.Some(CognitiveSubstrate.AnalyticDecompositional)` —
  cognitive substrate disclosure
  ([`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038)).
- `declarations.anchoring: Maybe.Some(...)` — required whenever
  `Foundation` lies **outside** the six CHL-domain profiles
  `{ZfcTwoInacc, Cic, Mltt, Hott, Cubical, Eff}`
  ([`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039)).

**The E axis sense.** A `[T]` Theorem requires E in the
**`StructuralReadiness`** sense, per
[CVE three axes §3.0](../cve/three-axes.md#three-senses). "Currently
running in production" (`CurrentExecution`) and "ran in the past"
(`PostFactumChronicle`) are distinct concepts; conflating them with
structural readiness is a register collision.

**Enforcement.** Declaring `Lifecycle.Theorem(...)` without a
fully-closed CVE triple triggers
[`AP-010 CveIncomplete`](../anti-patterns/classical.md#ap-010) at `Error`
severity in `verum_kernel::arch_anti_pattern` **regardless of the
`strict` flag** (AT-2 closure `check_theorem_cve_required_v`). Because
`CveIncomplete` is classified as an unmet obligation
(`verum_kernel::arch_anti_pattern::AntiPatternCode::is_unmet_obligation()`), ordinary compilation
surfaces it as a warning carrying `ATS-V-AP-010` so proof debt does not
cascade across dependents, while `verum arch check --strict` and
`verum audit` treat it as a failing error (and `strict: true` requires
all three CVE fields at parse time). This is why standard-library
headers default to `Lifecycle.Definition`: a module that defines its
surface without claiming a theorem says so honestly and upgrades to
`Theorem` together with its CVE closure.

**Maturation path:** none — `[T]` is the terminal status. To *retract*
a `[T]`, transition to `Lifecycle.Retracted(reason, Maybe.Some(replacement))`.

**Example:**

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v2.1"),
    cve_closure: CveClosure {
        constructive:        Maybe.Some("my_app.crypto.poly1305.mac"),
        verifiable_strategy: Maybe.Some(VerifyStrategy.Certified),
        executable:          Maybe.Some("verum build"),
    },
    declarations: ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role: "AEAD primitive: integrity + confidentiality for the payment cog graph",
            k_min: CveThresholdK.FullWitness,
            v_min: CveThresholdV.FullFormalProof,
            e_min: CveThresholdE.StructurallyReady,
        }),
        substrate:      Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
        anchoring:      Maybe.Some(FormalAnchoring.CurryHowardLawvere),
        e_sense:        Maybe.Some(ExecutabilitySense.StructuralReadiness),
        self_reference: Maybe.None,
    },
    strict: true,
)
module my_app.crypto.poly1305;

@verify(certified)
public fn mac(key: Key32, msg: &Bytes) -> Tag16
    where ensures (verify_mac(key, msg, result) == true);
```

### 4.2 `Definition` — `[D]`

**When:** the cog establishes a *boundary* — types, capability
ontology entries, configuration constants. There is no theorem to
prove; the definitions are the content.

**Companion attributes:** `@derive(...)` for protocol derivations,
`@repr(C)` for FFI-relevant records.

**Maturation path:** none — `Definition` is terminal. If the boundary
gains theorems that need formal discharge, upgrade to `Conditional` or
`Theorem` together with complete CVE closure.

**Example:**

```verum
@arch_module(lifecycle: Lifecycle.Definition)
module my_app.config.types;

public type DatabaseUrl is Text { self.starts_with("postgres://") };
public type Port        is Int { 1 <= self && self <= 65535 };
public type MaxRetries  is Int { 0 <= self && self <= 100 };
```

### 4.3 `Conditional(conditions: List<Text>)` — `[C]`

**When:** the cog is proved *under listed assumptions*. Outside the
assumptions, the cog's claims do not apply. Useful when proofs rely on
external invariants (OS guarantees, hardware behaviours, or explicit
protocol preconditions).

**Companion attributes:** `@verify(formal)` (or stronger) on functions
discharging the conditional properties.

**Maturation path:** discharge the conditions (move to `[T]`) or
demote to `[H]` if conditions cannot be satisfied.

**Example:**

```verum
@arch_module(
    lifecycle: Lifecycle.Conditional([
        "host platform is POSIX-compliant",
        "fs.realpath returns a canonical path",
        "process has CWD permissions on the target tree",
    ]),
)
module my_app.fs.canonical;
```

*(Note: `parse_lifecycle` currently accepts `Lifecycle.Conditional(...)`
and stores an empty conditions list in the parsed `Shape`.)*

### 4.4 `Postulate(citation: Text)` — `[P]`

**When:** the cog is accepted *without* internal proof, on the
strength of an external citation: a peer-reviewed paper, a
published proof corpus, or a kernel discharge axiom.

**Companion attributes:** `@framework(name, "citation")` or
`@kernel_discharge("...")` on postulated axioms so `verum audit
--framework-axioms` and `verum audit --arch-discharges` enumerate them.

**Maturation path:** typically terminal. To internalise a postulate
(replace external trust with internal proof), graduate to `[C]` or
`[T]` and remove the framework axiom citation.

**Example:**

```verum
@arch_module(
    lifecycle: Lifecycle.Postulate(
        "Joux 2009 · 'Algorithmic Cryptanalysis' · Theorem 4.2"
    ),
)
module my_app.crypto.security_arguments;

@framework(joux_2009, "Theorem 4.2 — generic group lower bound")
public axiom generic_group_lower_bound() -> Bool;
```

### 4.5 `Plan(target_completion: Text)` — *(legacy)*

**When:** committed work, not yet implemented. Distinct from `[P]`
Postulate (which carries an external citation backing). Also used as
the default `lifecycle` in `shape_default_for_unannotated()`
(`Lifecycle.Plan("unspecified")`).

**Why retained.** Existing `@arch_module(lifecycle: Lifecycle.Plan(...))`
declarations remain supported for backward compatibility.

**Replacement guidance.** New code should prefer
`Lifecycle.Hypothesis(ConfidenceLevel.Medium)` paired with an explicit
maturation plan (noting that `@plan(...)` is not yet wired into
`DiagnosticContext.has_plan_attribute`), `Postulate` for cited
assumptions, and `Conditional` for conditional proofs.

**Audit treatment.** `Plan` carries rank `3` (above `Hypothesis` at 2
and below `Postulate` at 4) and tag `"plan"` / glyph `"Plan"`. It does
not trigger an error by itself, though higher-rank cogs (`Theorem`,
`Definition`, `Conditional`, `Postulate`) cannot cite a `Plan` cog
without triggering `AP-009 LifecycleRegression`.

### 4.6 `Hypothesis(confidence: ConfidenceLevel)` — `[H]`

**When:** speculation or active design without proof or tests yet. In
the kernel predicate `check_hypothesis_without_maturation_plan`, a `[H]`
cog without `ctx.has_plan_attribute` triggers
[`AP-034 HypothesisWithoutMaturationPlan`](../anti-patterns/articulation.md#ap-034)
(`Error` in strict mode, `Warning` in soft mode). In the current
compiler and CLI pass, `@plan(...)` is not yet parsed into
`has_plan_attribute`, so `AP-034` fires on every `Lifecycle.Hypothesis`
cog (and `parse_lifecycle` normalizes the parsed confidence level to
`ConfidenceLevel.Medium`).

**Companion attributes:** `@plan(target: "...", milestones: [...])`
(documentation convention until wired into `has_plan_attribute`).

**Maturation path:** as the cog matures, transition to:

- `Conditional(...)` once a proof exists under explicit hypotheses,
- `Theorem(...)` once a proof exists unconditionally with full CVE closure, or
- `Retracted(...)` if the hypothesis is abandoned or refuted.

**Example:**

```verum
@arch_module(lifecycle: Lifecycle.Hypothesis(ConfidenceLevel.Medium))
@plan(
    target:     "v0.5",
    milestones: ["spec drafted", "POC built", "verified", "shipped"],
)
module my_app.experimental.zk_proof;
```

### 4.7 `Interpretation(reason: Text)` — `[I]`

**When:** the cog has been written down with all three CVE axes absent
and no maturation plan. *Transitional only*. A mature corpus contains
zero `[I]` entries — every Interpretation must either mature into a
higher status or be removed before shipping.

In `strict: true` mode (or when `ctx.in_mature_corpus` is set in kernel
checks — `phase_ats_v` and `verum audit --arch-corpus` currently leave
`in_mature_corpus` as `false`, so only `strict: true` triggers it on the
compiler/CLI path), declaring `Lifecycle.Interpretation(...)` triggers
[`AP-035 InterpretationInMatureCorpus`](../anti-patterns/articulation.md#ap-035)
(`Error`), and `lifecycle_is_mature_corpus_forbidden` returns `true`
exclusively for `Interpretation`.

**Maturation path:** prove (`→ [T]` / `[C]`), downgrade with a plan
(`→ [H]` + `@plan(...)`), or delete.

### 4.8 `Retracted(reason: Text, replacement: Maybe<Text>)` — `[✗]`

**When:** the artefact has been deliberately withdrawn — refuted,
deprecated, or scope-removed. The record is preserved as a *negative
example* in the audit chronicle.

Citing a `[✗]` cog from any non-retracted lifecycle triggers
[`AP-033 RetractedCitationUse`](../anti-patterns/articulation.md#ap-033)
at `Error` severity regardless of the citing cog's rank. (A `[✗]` cog
citing another `[✗]` cog is permitted for chronicle linkage.)

**Example:**

```verum
@arch_module(
    lifecycle: Lifecycle.Retracted(
        "weak primitive — deprecated by NIST SP 800-131A",
        Maybe.Some("my_app.crypto.aes256_gcm"),
    ),
)
module my_app.crypto.des_legacy;
```

*(Note: `parse_lifecycle` currently captures the first string argument
as `reason` and sets `replacement` to `Maybe.None`.)*

### 4.9 `Obsolete(reason: Text, replacement: Maybe<Text>)` — *(legacy)*

**When:** deprecated and scheduled for removal. Less strict than `[✗]`
Retracted: the artefact still functions while callers migrate, and
citing it does not trigger `AP-033` (though higher-rank cogs citing an
`Obsolete` rank-0 cog still trigger `AP-009 LifecycleRegression`).

**Replacement guidance.** New code should prefer
`Lifecycle.Retracted(reason, Maybe.Some(replacement))` for explicit
withdrawals and `Lifecycle.Definition` for `[D]` boundary modules.

## 5. Compile-time checks summary

The architectural type checker enforces the following Lifecycle-related
checks in `verum_kernel::arch_anti_pattern` and `verum_kernel::arch_parse`:

| Check | Code / Error | When it fires |
|-------|--------------|---------------|
| Citing cog has strictly higher rank than cited cog | [`AP-009 LifecycleRegression`](../anti-patterns/classical.md#ap-009) (`ATS-V-AP-009`) | direct citation |
| Transitive chain (`depth ≥ 2`) reaches a lower-rank cog | [`AP-024 TransitiveLifecycleRegression`](../anti-patterns/articulation.md#ap-024) (`ATS-V-AP-024`) | transitive peer walk |
| `Lifecycle.Theorem(...)` without complete CVE closure (or `strict: true` missing CVE axes) | [`AP-010 CveIncomplete`](../anti-patterns/classical.md#ap-010) (`ATS-V-AP-010`) / `ArchParseError.MissingRequired` | declaration / arch-check |
| Active cog cites a `[✗]` `Retracted` cog | [`AP-033 RetractedCitationUse`](../anti-patterns/articulation.md#ap-033) (`ATS-V-AP-033`) | direct citation |
| `[H]` `Hypothesis` without `has_plan_attribute` | [`AP-034 HypothesisWithoutMaturationPlan`](../anti-patterns/articulation.md#ap-034) (`ATS-V-AP-034`) | declaration site (`@plan` unwired, so currently fires on all `Hypothesis` cogs) |
| `[I]` `Interpretation` in `strict: true` (or kernel `in_mature_corpus`) | [`AP-035 InterpretationInMatureCorpus`](../anti-patterns/articulation.md#ap-035) (`ATS-V-AP-035`) | declaration site (`strict: true` in compiler/CLI) |
| Strict `[T]` `Theorem` without `declarations.substrate` | [`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038) (`ATS-V-AP-038`) | declaration site |
| `[T]` `Theorem` under non-CHL foundation without `declarations.anchoring` | [`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039) (`ATS-V-AP-039`) | declaration site |

All of these run statically at compile or audit time with zero runtime
overhead.

## 6. Audit-time enumeration

`verum audit --arch-corpus` walks every annotated cog, runs all 46
anti-pattern checks across the corpus, prints a per-cog table, and
writes `target/audit-reports/arch-corpus.json` (which records each
cog's `lifecycle_tag`, `foundation`, `stratum`, `mount_count`, and
`violations`):

```text
$ verum audit --arch-corpus

ATS-V whole-corpus cross-cog architectural analysis
─────────────────────────────────────────────────────
  N annotated cogs walked; 0 cross-cog violations.

  Cog                                       Foundation      Stratum   Mounts   Violations
  ────────────────────────────────────────  ──────────────  ────────  ───────  ──────────
  my_app.crypto.poly1305                    zfc_two_inacc   l_fnd     2        0
  my_app.config.types                       zfc_two_inacc   l_fnd     1        0
  ...

✓ ATS-V whole-corpus analysis: 0 anti-pattern violations across N cogs.

Report: target/audit-reports/arch-corpus.json
```

Pass `--format json` to emit the structured JSON payload directly to
stdout for downstream archival or lifecycle distribution queries.

## 7. Programmatic access

Both sides expose aligned pure-data accessors pinned by
[`cross-side-pin`](../cross-side-pin.md):

**Verum side (`core.architecture.types`):**

- `lifecycle_tag(lc: Lifecycle) -> Text` — single-token tag
  (`"theorem"`, `"definition"`, `"conditional"`, `"postulate"`,
  `"plan"`, `"hypothesis"`, `"interpretation"`, `"retracted"`,
  `"obsolete"`).
- `lifecycle_cve_glyph(lc: Lifecycle) -> Text` — canonical glyph
  (`"T"`, `"D"`, `"C"`, `"P"`, `"Plan"`, `"H"`, `"I"`, `"✗"`, `"O"`).
- `lifecycle_rank(lc: Lifecycle) -> Int` — integer rank `0..=6` used by
  `AP-009` and `AP-024`.
- `lifecycle_is_mature_corpus_forbidden(lc: Lifecycle) -> Bool` —
  `true` iff `Interpretation(_)`.

**Kernel side (`verum_kernel::arch::Lifecycle`):**

- `lifecycle.meta() -> LifecycleMeta` — single source of truth returning
  `{ tag, cve_glyph, rank }`.
- `lifecycle.tag()`, `lifecycle.cve_glyph()`, `lifecycle.rank()`, and
  `lifecycle.is_mature_corpus_forbidden()` — projections over `meta()`.

## 8. Cross-references

- [CVE overview](../cve/overview.md) — the universal correctness
  frame.
- [CVE — seven canonical symbols](../cve/seven-symbols.md) — the
  glyph reference.
- [CVE — seven layers](../cve/seven-layers.md) — where Lifecycle
  sits in the layered application of CVE.
- [Shape](./shape.md) — the aggregate carrier of which Lifecycle
  is one field.
- [Anti-pattern AP-009 LifecycleRegression](../anti-patterns/classical.md#ap-009)
- [Anti-pattern AP-010 CveIncomplete](../anti-patterns/classical.md#ap-010)
- [Anti-pattern AP-024 TransitiveLifecycleRegression](../anti-patterns/articulation.md#ap-024)
- [Anti-pattern AP-033 RetractedCitationUse](../anti-patterns/articulation.md#ap-033)
- [Anti-pattern AP-034 HypothesisWithoutMaturationPlan](../anti-patterns/articulation.md#ap-034)
- [Anti-pattern AP-035 InterpretationInMatureCorpus](../anti-patterns/articulation.md#ap-035)
