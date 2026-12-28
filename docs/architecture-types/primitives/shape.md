---
sidebar_position: 9
title: "Shape — aggregate carrier"
description: "The Shape record: the aggregate of every architectural primitive a cog declares. Reading and writing shapes via @arch_module."
slug: /docs/architecture-types/primitives/shape
---

# Shape — aggregate carrier

A **Shape** in ATS-V is the aggregate carrier — the 13-field record
that holds *every* architectural primitive a cog declares, packaged
as a single typed value. The Shape is what the architectural type
checker reads, what the audit gates consume, and what the project's
composition algebra reasons about.

If you read only one ATS-V deep-dive, this is the one to round
out the others — it ties every primitive together.

## 1. The Shape record

The standard-library carrier is `core.architecture.types.ModuleShape`.
The compiler uses `verum_kernel::arch::Shape`. Both retain
capability-field presence separately from the stored capability lists
and carry all 13 fields in lockstep:

| Field | Type | What it carries |
|-------|------|-----------------|
| `exposes` | `List<Capability>` | Capabilities offered to other components |
| `requires` | `List<Capability>` | Required capabilities constrained against body-use inference |
| `capability_fields` | `CapabilityFieldPresence` | Whether `requires` and `exposes` were authored, including empty lists |
| `preserves` | `List<BoundaryInvariant>` | Boundary invariants the cog declares it honours |
| `consumes` | `List<Text>` | Bounded resource expenditure entries (`<resource>/<positive_int> <unit>`) |
| `at_tier` | `Tier` | Execution placement |
| `foundation` | `Foundation` | Meta-theoretic profile |
| `stratum` | `MsfsStratum` | Logical-admissibility stratum |
| `cve_closure` | `CveClosure` | C / V / E discharge triple |
| `lifecycle` | `Lifecycle` | CVE 7-symbol maturation status |
| `composes_with` | `List<Text>` | Outgoing composition peer cog names |
| `strict` | `Bool` | Whether strict-mode parse and anti-pattern rules apply |
| `declarations` | `Maybe<ShapeDeclarations>` | Optional CVE declarations (`purpose`, `substrate`, `anchoring`, `e_sense`, `self_reference`) |

The eighth ATS-V primitive — *Boundary* (`core.architecture.types.Boundary`) —
pairs `preserves` on `ModuleShape` with the cog's message types
(`messages_in`, `messages_out`), `capability_handoff`, `wire_encoding`,
and `physical_layer`.

## 2. The CveClosure triple

`ModuleShape.cve_closure` summarises the cog's CVE-axis discharge
citations as a record:

```verum
public type CveClosure is {
    constructive:        Maybe<Text>,
    verifiable_strategy: Maybe<VerifyStrategy>,
    executable:          Maybe<Text>,
};
```

Three fields, each `Maybe`-typed:

- **`constructive`** — `Maybe.Some(path)` naming the function or
  constructor that produces the constructive witness; `Maybe.None` if
  absent.
- **`verifiable_strategy`** — `Maybe.Some(strategy)` selecting one of
  the nine ordered `VerifyStrategy` rungs (`Runtime`, `Static`, `Fast`,
  `Formal`, `Proof`, `Thorough`, `Reliable`, `Certified`, `Synthesize`)
  from the
  [verification ladder](../../verification/gradual-verification.md);
  `Maybe.None` otherwise.
- **`executable`** — `Maybe.Some(entry_or_command)` naming the
  executable entry point or build/audit command; `Maybe.None`
  otherwise.

Inside `@arch_module(...)`, `verum_kernel::arch_parse::parse_arch_module`
accepts both the record spelling `cve_closure: CveClosure { ... }` and
the three flat fields `cve_closure_C`, `cve_closure_V_strategy`, and
`cve_closure_E`. Helpers `cve_closure_degree(cve) -> Int` (0..=3) and
`cve_closure_is_fully_closed(cve) -> Bool` inspect the triple directly.
Missing any axis in `strict: true` mode or on a `Lifecycle.Theorem(...)`
cog triggers [`AP-010 CveIncomplete`](../anti-patterns/classical.md#ap-010).

## 3. The strict flag

`ModuleShape.strict: Bool` controls strict architectural enforcement.
Default: `false`.

In `strict: true` mode:

- **Parse-time CVE closure**: `parse_arch_module` requires all three
  CVE-closure fields (`cve_closure_C`, `cve_closure_V_strategy`,
  `cve_closure_E`, or a complete `cve_closure: CveClosure { ... }`);
  omitting any raises `ArchParseError.MissingRequired`.
- **Forbidden transitional status**: `Lifecycle.Interpretation` is
  rejected via
  [`AP-035 InterpretationInMatureCorpus`](../anti-patterns/articulation.md#ap-035).
- **Mandatory CVE declarations**: omitting `declarations.purpose`
  triggers [`AP-037 BoundlessAudit`](../anti-patterns/articulation.md#ap-037);
  for `Lifecycle.Theorem(...)`, omitting `declarations.substrate`
  triggers [`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038).
- **Severity promotion**: four checks that emit `Warning` in soft mode
  — `AP-001 CapabilityEscalation`, `AP-034 HypothesisWithoutMaturationPlan`,
  `AP-039 AnchoringOverextension`, and `AP-040 SelfReferenceWithoutOperator` —
  escalate to `Error`.

`strict: true` is the recommended setting for mature production cogs;
codebases can enable it incrementally one cog at a time.

## 4. The `@arch_module(...)` attribute — full surface

```verum
@arch_module(
    foundation:    Foundation.ZfcTwoInacc,
    stratum:       MsfsStratum.LFnd,
    lifecycle:     Lifecycle.Theorem("v3.2"),
    at_tier:       Tier.Aot,
    exposes:       [
        Capability.Write(ResourceTag.Database("settlement")),
    ],
    requires:      [
        Capability.Read(ResourceTag.Database("ledger")),
        Capability.Write(ResourceTag.Database("settlement")),
        Capability.Network(NetProtocol.Grpc, NetDirection.Outbound),
        Capability.Read(ResourceTag.Logger),
    ],
    preserves:     [
        BoundaryInvariant.AllOrNothing,
        BoundaryInvariant.AuthenticatedFirst,
        BoundaryInvariant.BackpressureHonoured,
    ],
    consumes:      ["randomness/16 bytes"],
    composes_with: ["payment.fraud", "payment.audit"],
    cve_closure:   CveClosure {
        constructive:        Maybe.Some("payment.settlement.settle"),
        verifiable_strategy: Maybe.Some(VerifyStrategy.Certified),
        executable:          Maybe.Some("verum build"),
    },
    declarations:  ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role:  "Payment settlement ledger commit and fraud-check coordinator",
            k_min: CveThresholdK.FullWitness,
            v_min: CveThresholdV.FullFormalProof,
            e_min: CveThresholdE.StructurallyReady,
        }),
        substrate:      Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
        anchoring:      Maybe.Some(FormalAnchoring.CurryHowardLawvere),
        e_sense:        Maybe.Some(ExecutabilitySense.StructuralReadiness),
        self_reference: Maybe.None,
    },
    strict:        true,
)
module payment.settlement;
```

In soft mode, every field is optional and falls back to
`shape_default_for_unannotated()` (kernel `verum_kernel::arch::Shape::default_for_unannotated()`):

| Field | Default |
|-------|---------|
| `foundation` | `Foundation.ZfcTwoInacc` |
| `stratum` | `MsfsStratum.LFnd` |
| `lifecycle` | `Lifecycle.Plan("unspecified")` |
| `at_tier` | `Tier.MultiTier([Tier.Interp, Tier.Aot])` |
| `exposes` | Omitted constraint (`capability_fields.exposes == false`); stored list `[]` |
| `requires` | Omitted constraint (`capability_fields.requires == false`); stored list `[]` |
| `preserves` | `[]` |
| `consumes` | `[]` |
| `composes_with` | `[]` (no outgoing composition peers declared) |
| `cve_closure` | all `Maybe.None` |
| `strict` | `false` |
| `declarations` | `Maybe.None` |

`core.architecture.parse.arch_module_canonical_fields()` pins the 13
base attribute field names (`exposes`, `requires`, `preserves`,
`consumes`, `at_tier`, `foundation`, `stratum`, `lifecycle`,
`cve_closure_C`, `cve_closure_V_strategy`, `cve_closure_E`,
`composes_with`, `strict`), and `parse_arch_module` additionally
accepts the record fields `cve_closure` and `declarations`. Repeating a
field name or attaching two `@arch_module` attributes to one module
boundary fails in `parse_arch_module` with `ArchParseError.DuplicateDeclaration`
(a kernel-side parser error).

The parser retains whether each capability field was present. Explicit
`requires: []` constrains required capabilities to the empty set; omitting
the field makes no such claim. `exposes` has its own presence flag. The
Verum `ModuleShape` carrier retains both flags in `capability_fields`;
an inferred list does not become authored intent.

A cog without `@arch_module(...)` passes architectural checks vacuously,
and `verum audit --arch-coverage` reports it as an annotation-coverage
gap.

## 5. How the Shape is checked

The ATS-V phase (`crates/verum_compiler/src/pipeline/ats_v_phase.rs`
calling `verum_kernel::arch_phase::run_arch_phase_one_with`) verifies
the Shape against the cog body and peer registry in five stages:

1. **Attribute parsing.** `parse_arch_module` validates every field
   name (`UnknownField` with spelling hint), value shape
   (`InvalidValue`), variant spelling (`UnknownVariant`), uniqueness
   (`DuplicateDeclaration`), and strict-mode CVE presence
   (`MissingRequired`).
2. **Body-against-Shape.** Row-based transitive capability inference
   compares inferred body capabilities against an explicitly authored
   `requires` constraint (`AP-001 CapabilityEscalation`). An omitted
   `requires` remains unconstrained; `exposes` describes an offered
   surface and never widens body permissions. Unresolved calls remain
   visible rather than guessed. AT-5 validates `consumes` format
   (`<resource>/<positive_int> <unit>` with `unit ∈ {bytes, ops, ms, ns}`,
   else `AP-025 DeclarationDrift`), and proof-honesty collectors check
   `AP-041`..`AP-046`.
3. **Cross-cog peer & transitive checks.** Resolved `composes_with`
   peers and the session shape registry feed `AP-004` (tier mixing),
   `AP-005` / `AP-019` (direct and transitive foundation compatibility),
   `AP-009` / `AP-024` (direct and transitive lifecycle ordering),
   `AP-026` (foreign-foundation body constructs in `phase_ats_v`), and
   `AP-033` (retracted citations). Cycle detection (`AP-003`) runs in
   `verum audit --arch-corpus` over resolved `mount` edges (not yet
   wired into `phase_ats_v`).
4. **CVE closure & articulation hygiene.** `AP-010` checks CVE closure
   completeness (unconditionally for `Lifecycle.Theorem`, and for all
   `strict: true` cogs); in `phase_ats_v`, `AP-034` (currently firing on
   every `Lifecycle.Hypothesis` because `@plan` is unwired), `AP-035`
   (`strict: true`), `AP-037` (`Purpose`), and `AP-038`
   (`CognitiveSubstrate`) run directly, while `AP-036`
   (`observer_role_register_mismatches`), `AP-039` (non-CHL
   foundations), and `AP-040` (`self_module_path`) live in
   `verum_kernel::arch_anti_pattern` and are not yet populated by
   `phase_ats_v`.
5. **Stratum & proof honesty.** `AP-011` rejects `MsfsStratum.LAbs`,
   and `AP-041`..`AP-046` reject vacuous contracts, silent admits, bare
   `Bool` witnesses, missing non-vacuity witnesses, uncertified axioms,
   and missing negative controls.

Each violation carries a stable `ATS-V-AP-NNN` RFC code, human message,
and suggested fix.

## 6. Reading a project's Shapes

Four CLI surfaces inspect Shapes across individual files and whole
corpora:

- **`verum arch query --at FILE [--json]`** — prints inferred
  capability rows, the authored `requires` pin, `exposes`, escalations,
  dead rights, and unresolved local calls.
- **`verum arch check FILE [--strict] [--format json]`** — runs the
  ATS-V phase on a `.vr` file.
- **`verum audit --arch-coverage`** — reports `@arch_module(...)`
  adoption density across `.vr` files into
  `target/audit-reports/arch-coverage.json`.
- **`verum audit --arch-corpus [--format json]`** — walks every
  annotated cog, runs cross-cog analysis, and writes
  `target/audit-reports/arch-corpus.json`:

```text
$ verum audit --arch-corpus

ATS-V whole-corpus cross-cog architectural analysis
─────────────────────────────────────────────────────
  N annotated cogs walked; 0 cross-cog violations.

  Cog                                       Foundation      Stratum   Mounts   Violations
  ────────────────────────────────────────  ──────────────  ────────  ───────  ──────────
  payment.settlement                        zfc_two_inacc   l_fnd     3        0
  payment.fraud                             zfc_two_inacc   l_fnd     1        0
  ...

✓ ATS-V whole-corpus analysis: 0 anti-pattern violations across N cogs.

Report: target/audit-reports/arch-corpus.json
```

## 7. Programmatic access

Both sides expose aligned accessors (pinned by
[`cross-side-pin`](../cross-side-pin.md)):

**Kernel side (`verum_kernel::arch::Shape`):**

- `Shape::default_for_unannotated()` — constructs the unannotated
  baseline shape.
- `shape.required_capability_constraint() -> Maybe<&[Capability]>` —
  `Some(&[])` when `requires: []` was explicitly authored; `None` when
  omitted.
- `shape.exposed_capability_constraint() -> Maybe<&[Capability]>` —
  authored `exposes` constraint (never grants body usage).
- `shape.lifecycle.meta()`, `.cve_glyph()`, `.tag()`, `.rank()`,
  `.is_mature_corpus_forbidden()` — lifecycle projections.

**Verum side (`core.architecture.types`):**

- `shape_default_for_unannotated() -> ModuleShape`
- `lifecycle_tag`, `lifecycle_cve_glyph`, `lifecycle_rank`,
  `lifecycle_is_mature_corpus_forbidden`
- `cve_closure_degree`, `cve_closure_is_fully_closed`
- `capability_tag`, `foundation_tag`, `stratum_tag`, `tier_tag`

Tooling consuming audit reports should use these accessors rather than
re-deriving tag strings or ranks.

## 8. Shape erasure and AOT manifest inspection

`ModuleShape` is checked statically at compile time — there is **no
per-call runtime representation** and zero runtime dispatch overhead on
function calls.

For supply-chain auditing without source files, the AOT code generator
(`verum_codegen`) embeds a read-only `VERUM_SHAPE_MANIFEST_v1` JSON
manifest (`schema_version`, `tool_version`, pinned modules, and
inferred capability surface) in a dedicated section of compiled AOT
binaries. Inspect any compiled AOT binary directly with:

```bash
verum inspect ./target/release/my_app
verum inspect ./target/release/my_app --json
```

This lets auditors verify what a compiled artifact declared and what
capabilities were inferred from it without needing the original `.vr`
sources, while adding zero per-call execution overhead.

## 9. Cross-references

- [Capability](./capability.md) · [Boundary](./boundary.md) ·
  [Composition](./composition.md) · [Lifecycle](./lifecycle.md) ·
  [Foundation](./foundation.md) · [Tier](./tier.md) ·
  [Stratum](./stratum.md) — the seven typed primitives Shape
  aggregates.
- [CVE primitives](./cve.md) — `ShapeDeclarations` and `CveClosure`.
- [Corpus primitives](./corpus.md) — cross-cog invariants over Shapes.
- [CVE overview](../cve/overview.md) — the CveClosure triple's
  underlying frame.
- [Anti-pattern overview](../anti-patterns/overview.md) — the 46
  patterns (`AP-001`..`AP-046`) that consume Shapes.
- [Audit protocol](../audit-protocol.md) — the gate runner.
- [Three orthogonal axes](../orthogonality.md) — capability vs
  property vs context.
