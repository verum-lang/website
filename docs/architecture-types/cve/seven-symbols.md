---
sidebar_position: 4
title: "CVE — Seven canonical symbols"
description: "The seven-glyph taxonomy that classifies every Verum artefact: [T] [D] [C] [P] [H] [I] [✗]."
slug: /docs/architecture-types/cve/seven-symbols
---

# CVE — Seven canonical symbols

## Document CVE self-application {#document-cve-declarations}

```verum
ShapeDeclarations {
    purpose: Maybe.Some(Purpose {
        role: "canonical glyph-by-glyph specification of the seven-symbol status taxonomy",
        k_min: CveThresholdK.FullWitness,
        v_min: CveThresholdV.NamedCertification,
        e_min: CveThresholdE.StructurallyReady,
    }),
    substrate:      Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
    anchoring:      Maybe.Some(FormalAnchoring.CurryHowardLawvere),
    e_sense:        Maybe.Some(ExecutabilitySense.StructuralReadiness),
    self_reference: Maybe.None,
}
```

`Lifecycle`: `[D]` Definition (the seven glyphs are defined
here; downstream sites use the definitions). Cross-side pin:
`pin_lifecycle_variants_aligned` in
`crates/verum_kernel/tests/k_arch_v_alignment.rs`.

Every Verum artefact carries exactly one of seven canonical CVE
statuses, surfaced as a compact glyph. The glyphs are used across
audit reports, in the [`Lifecycle`](../primitives/lifecycle.md)
ATS-V primitive, and in diagnostics emitted by the compiler, the
linter, and the LSP.

The seven cover *every* productive cell of the
[CVE truth table](./seven-configurations.md). Configurations not
shown in the table are not omitted — they are transitional or
unreachable in practice (a "verifiable but not constructive"
claim is not stable).

## 1. The taxonomy at a glance

| Glyph | Variant name | C | V | E | One-line summary |
|---|---|---|---|---|---|
| `[T]` | Theorem | present | present | present | Full closure — proven, executable, the strongest claim. |
| `[D]` | Definition | present | trivial | present | Boundary set by fiat; nothing to prove. |
| `[C]` | Conditional | cond. | cond. | cond. | Proven under listed hypotheses. |
| `[P]` | Postulate | present | external | present | Accepted via external citation. |
| `[H]` | Hypothesis | partial | absent | absent | Speculative, with a maturation plan. |
| `[I]` | Interpretation | absent | absent | absent | Descriptive only; transitional status. |
| `[✗]` | Retracted | n/a | n/a | n/a | Withdrawn; record retained as negative example. |

A separate legacy status — `Obsolete` (rendered `"O"` by
`lifecycle_cve_glyph`) — is retained for "deprecated, scheduled
for removal". It is *less* strict than `[✗]` Retracted: the
artefact still functions but is expected to be replaced. New code
should prefer `[✗]` for deliberate withdrawals.

### 1.1. The three senses of E (executability) {#three-senses-of-e}

The CVE-E axis disambiguates three operationally distinct senses
of "executable" — see [three-axes §3.0](./three-axes.md#three-senses)
for the canonical disambiguation:

| Sense | Meaning | Canonical for E? |
|---|---|---|
| **Structural readiness** | The artefact admits a working representation deployable in a suitable environment | Yes — THIS IS the E axis |
| **Current execution** | The artefact is presently running in production | Stronger — characterises L0 maturity, NOT the E axis |
| **Post-factum chronicle** | Accumulated history of past execution | Material for §15 antifragility chronicle, NOT the E axis |

The Verum-side `ExecutabilitySense` enum
(`core.architecture.types.ExecutabilitySense`) exposes all
three; the soundness pin `executability_sense_canonical_unique`
(`core/architecture/types.vr`) enforces that exactly one
(`StructuralReadiness`) anchors CVE-E. Conflating the senses
is a register collision and produces silent audit-chronicle
defects (audit reads "executable" but the artefact is not deployable,
or vice versa).

The seven-symbol taxonomy treats E in the **structural readiness
sense**: a `[T]` Theorem requires the artefact to be deployable, not
merely "running today" or "ran yesterday".

## 2. The Lifecycle poset

The seven symbols (plus legacy `Plan` and `Obsolete`) form a
partial order under `rank`. The
[`AP-009 LifecycleRegression`](../anti-patterns/classical.md#ap-009)
anti-pattern uses this order to reject citations that go from a
high-rank artefact to a strictly-lower-rank cited artefact.

```text
  rank 6  [T] Theorem ─────────────────────────────────────┐
                                                            │
  rank 5  [D] Definition ── [C] Conditional ── (peers)     │
                                                            │
  rank 4  [P] Postulate                                    │
                                                            │
  rank 3  Plan (ATS-V legacy — committed but not built)    │
                                                            │
  rank 2  [H] Hypothesis                                   │
                                                            │
  rank 1  [I] Interpretation                               │
                                                            │
  rank 0  [✗] Retracted ── [O] Obsolete ── (peers)         │
                                                            │
   ↑ a high-rank artefact MAY cite a high-rank artefact ───┘
   ↓ a high-rank artefact MUST NOT cite a low-rank artefact
```

The poset is not a total order — `[D]` and `[C]` are peers
(rank 5), and `[✗]` and `[O]` are peers (rank 0). The poset is
preserved across imports, mounts, and `composes_with` edges. A
`[T]` cog citing a `[H]` cog produces a compile-time
`LifecycleRegression` diagnostic with the citing cog's name, the
cited cog's name, and the rank difference.

## 3. Glyph-by-glyph specification

### 3.1 `[T]` Theorem — full CVE closure

**Variant:** `Lifecycle.Theorem(since)`

**CVE:** C ∧ V ∧ E — all three axes positive.

**Constructor:** explicit, computable, first-class.
**Check:** algorithmic, bounded, kernel-checkable.
**Executable:** extracts to runnable code with no runtime
verification fallback.

**When to use:** the artefact is fully proved, the proof is
re-checked by the trusted kernel, and the runtime behaviour
matches the specification. The strongest claim Verum can make.
A `Theorem` cog *may* be cited from any other lifecycle, may be
extracted to any target, and is the only lifecycle suitable for
"safety-critical" labelling.

**Worked example:**

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    cve_closure_C: "my_app.crypto.aead.encrypt",
    cve_closure_V_strategy: VerifyStrategy.Certified,
    cve_closure_E: "verum test",
)
@verify(certified)
module my_app.crypto.aead;

public fn encrypt(key: Key32, nonce: Nonce, plaintext: &Bytes)
    -> Bytes
    where ensures (decrypt(key, nonce, result) == Maybe.Some(plaintext))
{ … }
```

The `@verify(certified)` decoration discharges the
post-condition with cross-validated verification engines, exports a
proof certificate, and re-checks it through the kernel. The
`Lifecycle.Theorem("v1.0")` annotation (together with its
mandatory CVE-closure fields per AT-2 / `AP-010`) pins this fact
at the architectural layer.

### 3.2 `[D]` Definition — boundary by fiat

**Variant:** `Lifecycle.Definition`

**CVE:** C ∧ trivial ∧ E — constructor present, check trivial
(definitions don't have content to verify), executable in the
trivial sense (definitions reduce to themselves).

**When to use:** the artefact establishes a *boundary* — a type
declaration, a capability ontology entry, a foundational
constant. There is no theorem to prove; the definition *is* the
content.

**Worked example:**

```verum
@arch_module(lifecycle: Lifecycle.Definition)
module my_app.config.types;

public type DatabaseUrl is Text { self.starts_with("postgres://") };
```

`DatabaseUrl` defines what it means to be a database URL in this
codebase. There is no theorem to prove about the definition
itself; downstream code that produces a `DatabaseUrl` must satisfy
the refinement, but the definition's CVE status is `[D]`.

### 3.3 `[C]` Conditional — proven under hypotheses

**Variant:** `Lifecycle.Conditional(conditions: List<Text>)`

**CVE:** C ∧ V ∧ E — *relative to the listed conditions*.
Outside the conditions, the artefact is undefined; inside, it
reads as a `[T]` Theorem.

**When to use:** the proof relies on assumptions that the
artefact does not itself discharge — typically capability
restrictions, environment invariants, or external soundness
claims. The conditions are listed verbatim so that downstream
auditors can verify them at the call site.

**Worked example:**

```verum
@arch_module(
    lifecycle: Lifecycle.Conditional([
        "host platform is POSIX-compliant",
        "fs.realpath returns a canonical path",
    ]),
)
@verify(formal)
module my_app.fs.canonical;

public fn canonicalise(path: &Text) -> Result<Text, Error>
    where ensures (result is Result.Ok(c) => is_absolute(c) && no_dotdot(c))
{ … }
```

The function's correctness is conditional on `fs.realpath`
returning a canonical path — a property the surrounding OS owes
the program. Auditors verify the conditions externally; the
artefact itself is `[C]`.

### 3.4 `[P]` Postulate — accepted via citation

**Variant:** `Lifecycle.Postulate(citation: Text)`

**CVE:** C ∧ external ∧ E — constructor present, check
delegated to an external trusted base, executable.

**When to use:** the artefact is accepted *without* an internal
proof, on the strength of an external citation: a peer-reviewed
paper, a published proof corpus, a kernel discharge axiom. The
citation is mandatory and machine-readable.

**Worked example:**

```verum
@arch_module(
    lifecycle: Lifecycle.Postulate(
        "verum_internal · core/proof/kernel_bridge · K-Universe-Ascent"
    ),
)
module my_app.universe.bridge;

@framework(verum_internal_meta, "K-Universe-Ascent (kernel rule)")
public axiom k_universe_ascent_admitted() -> Bool;
```

The cog declares that its content rests on the kernel's
`K-Universe-Ascent` rule, which is itself accepted by the trusted
base. Note that `@framework(...)` attaches to `axiom` / `theorem` /
`lemma` / `corollary` declarations inside the module (not to the
`module` header itself) so `verum audit --framework-axioms` enumerates
each cited item.

### 3.5 `[H]` Hypothesis — speculative with a plan

**Variant:** `Lifecycle.Hypothesis(confidence: ConfidenceLevel)`

**CVE:** C-partial ∧ V-absent ∧ E-absent — formulation may be
present, but no check and no executable form.

**When to use:** the artefact is a *bet* the team is making —
formulated, confidence-graded (`Low` / `Medium` / `High`), but
neither proved nor implemented. A `[H]` artefact is paired with a
maturation plan; in the kernel catalog, a hypothesis without a plan
triggers [`AP-034 HypothesisWithoutMaturationPlan`](../anti-patterns/articulation.md#ap-034).
(In the current parser/compiler pass, `@plan(...)` is not yet wired into
`DiagnosticContext.has_plan_attribute`, so `AP-034` currently fires on
every `Lifecycle.Hypothesis` cog; `parse_lifecycle` also normalizes
`Hypothesis(...)` to `ConfidenceLevel.Medium`, `Conditional(...)` to an
empty conditions list, and `Retracted(...)` to `replacement: Maybe.None`.)

**Worked example:**

```verum
@arch_module(lifecycle: Lifecycle.Hypothesis(ConfidenceLevel.Medium))
@plan(target: "v0.5", milestones: ["spec drafted", "POC built", "verified"])
module my_app.experimental.zk_proof;
```

The cog is in active design. Production code MUST NOT cite it:
citing `[H]` (rank 2) from a `[T]` Theorem (rank 6) or any
higher-rank cog triggers `AP-009 LifecycleRegression` (and
multi-hop chains trigger `AP-024 TransitiveLifecycleRegression`).

### 3.6 `[I]` Interpretation — descriptive only

**Variant:** `Lifecycle.Interpretation(reason: Text)`

**CVE:** C-absent ∧ V-absent ∧ E-absent — none of the three axes
are present. The artefact exists *only* as descriptive prose.

**When to use:** *transitional* — the artefact has been written
down but has not yet been re-articulated in any of the higher
statuses. Mature corpora MUST contain zero `[I]` entries.
[`AP-035 InterpretationInMatureCorpus`](../anti-patterns/articulation.md#ap-035)
flags any `[I]` annotation on a cog declared in `strict: true`
mode or inside a mature corpus; the diagnostic forces the author
to either upgrade (`[H]` with a plan, `[C]` with conditions, or
higher) or remove the annotation.

**Why it exists at all:** during early architectural exploration,
some artefacts are written down before any of the C/V/E
machinery is realised. Naming the status `[I]` rather than
"todo" forces the team to either mature it explicitly or retract
it explicitly — there is no quiet path from `[I]` to "in
production".

### 3.7 `[✗]` Retracted — withdrawn {#37-retracted--withdrawn}

**Variant:** `Lifecycle.Retracted(reason: Text, replacement: Maybe<Text>)`

**CVE:** not applicable — the artefact has been withdrawn.

**When to use:** an artefact previously declared has been
refuted, deprecated, or replaced. The record is preserved as a
*negative example* in the audit chronicle, but no active cog may
cite a `[✗]`.

A `[✗]` annotation MUST carry:

1. A `reason` — why was it retracted? (refuted, replaced, scope
   removed, etc.)
2. An optional `replacement` — the canonical name of the artefact
   that supersedes it, if any.

Citing a `[✗]` cog from an active lifecycle produces a
compile-time error
([`AP-033 RetractedCitationUse`](../anti-patterns/articulation.md#ap-033)).

## 4. The legacy `Plan` and `Obsolete` variants

Two further `Lifecycle` variants exist for backward compatibility:

- **`Plan(target_completion: Text)`** — the ATS-V legacy
  variant for "committed but not yet implemented". Distinct from
  `[P]` Postulate; `lifecycle_cve_glyph` returns the literal
  `"Plan"` (outside the seven-symbol alphabet). New code SHOULD
  prefer `[H]` Hypothesis (accompanied by a maturation plan; note
  `@plan(...)` is not yet wired into `has_plan_attribute`), or `[D]`
  Definition with stub implementations.
- **`Obsolete(reason: Text, replacement: Maybe<Text>)`** —
  the legacy variant for "deprecated, scheduled for removal"
  (rendered `"O"` by `lifecycle_cve_glyph`; kernel field
  `deprecation_reason`). Distinct from `[✗]` Retracted: the
  artefact still functions but is expected to be replaced.
  Historical artefacts retain the variant; new deprecations
  should prefer `[✗]`.

The seven canonical glyphs are the *primary* taxonomy; the legacy
variants exist for migration.

## 5. Glyph rendering across surfaces

| Surface | Rendering of `[T]` Theorem |
|---|---|
| Source code (Verum) | `Lifecycle.Theorem("v1.0")` |
| Diagnostic message | `[T]` |
| Kernel `verum_kernel::arch::Lifecycle::meta()` | `tag = "theorem"`, `cve_glyph = "T"`, `rank = 6` |
| Audit corpus JSON (`--arch-corpus`) | `"lifecycle_tag": "theorem"` |
| LSP hover (`verum_lsp/src/hover.rs`) | Not yet rendered (LSP hover currently shows item types/docs, not `@arch_module` / `Lifecycle` glyphs) |

`verum export` supports only `typed-ir` and `owl2-fs` and refuses
external proof-assistant theorem export (`coq`, `lean`, `agda`,
`dedukti`, `metamath`) fail-closed with exit code `106` (only the
abstract kernel-rule schema catalogue is emitted separately by
`verum audit --kernel-soundness`).

Renderings are stable across versions. The canonical glyph tokens
are `"T"`, `"D"`, `"C"`, `"P"`, `"H"`, `"I"`, `"✗"` (Unicode
ballot X, U+2717), plus `"O"` for legacy `Obsolete` and `"Plan"`
for legacy `Plan`.

## 6. Programmatic access to a cog's CVE glyph

On the **Rust kernel side**, `verum_kernel::arch::Lifecycle`
exposes `.cve_glyph() -> &'static str`, `.tag() -> &'static str`,
and `.rank() -> u8` (all thin projections over
`verum_kernel::arch::Lifecycle::meta()`).

On the **Verum stdlib side**, `core.architecture.types` exposes
the matching pure-data functions `lifecycle_cve_glyph`,
`lifecycle_tag`, and `lifecycle_rank` over `ModuleShape.lifecycle`:

```verum
mount core.architecture.types.{lifecycle_cve_glyph, lifecycle_tag};

let lifecycle = shape.lifecycle;
print(f"status: {lifecycle_cve_glyph(lifecycle)} ({lifecycle_tag(lifecycle)})");
// status: T (theorem)
```

Tooling and Verum-side consumers should call these canonical
accessors rather than re-deriving glyphs from variant names. For
the full `Lifecycle` type declaration and helper roster see
[`core.architecture.types.Lifecycle`](../primitives/lifecycle.md).

## 7. Cross-references

Relation markers per the convention introduced in
[three-axes §5](./three-axes.md#5-cross-references):

- *frame:* [Three axes](./three-axes.md) — orthogonal C/V/E
  axes whose configurations produce these seven glyphs.
- *frame:* [Seven configurations](./seven-configurations.md) —
  truth-table semantics underlying each glyph.
- *refinement:* [Seven layers](./seven-layers.md) — layered
  application of the CVE frame across object / proof / method
  / foundation / shape / communication / frame.
- *refinement:* [Articulation hygiene](./articulation-hygiene.md)
  — CVE-L6 register prohibitions on self-application.
- *operationalisation:* [primitives/lifecycle](../primitives/lifecycle.md)
  — the ATS-V `Lifecycle` primitive that carries these glyphs.
- *operationalisation:* [`AP-009 LifecycleRegression`](../anti-patterns/classical.md#ap-009)
  and [`AP-033 RetractedCitationUse`](../anti-patterns/articulation.md#ap-033)
  — anti-patterns that consume the lifecycle ordering.
