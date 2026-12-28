---
sidebar_position: 1
title: "Anti-pattern catalog — overview"
description: "Forty-six canonical architectural defects ATS-V detects across five bands: core, ontology, MTAC, CVE articulation-hygiene, and proof-honesty."
slug: /docs/architecture-types/anti-patterns
---

# Anti-pattern catalog — overview

The Architectural Type System for Verum (ATS-V) maintains a **canonical
catalog of 46 architectural defects**, each registered as a predicate
checked in `crates/verum_kernel/src/arch_anti_pattern.rs` and mirrored in
`core/architecture/anti_patterns.vr`. This page indexes the catalog,
documents the proof-honesty band (`AP-041` .. `AP-046`), and links to the
band-specific reference pages.

The closed enumeration `AntiPatternCode` is the single source of truth;
the documentation follows the catalog directly. The catalog is
*enumerable* via `verum audit --arch-discharges` and *append-only*:
future versions may append new codes, while existing codes are never
renumbered or reused.

## Diagnose and fix an `AP-001` violation {#diagnose-and-fix-ap-001}

Suppose `src/fetcher.vr` opens an outbound TCP connection without declaring `Capability.Network` in its `@arch_module` `requires` list:

```verum
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LFnd,
    lifecycle:  Lifecycle.Definition,
    requires:   [],
)
module app.fetcher;
```

1. **Check the module:** run `verum arch query --at src/fetcher.vr --json` to diff the body-inferred capability surface against the authored `@arch_module(...)` pin, or run `verum check` / `verum build` (`phase_ats_v`) to emit compile-time `ATS-V-AP-NNN` diagnostics (`verum arch check src/fetcher.vr` checks `@arch_module(...)` attribute consistency only, without body capability inference).
2. **Read the diagnostic:** ATS-V reports **`AP-001` (`CapabilityEscalation`)** because the inferred body uses `Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)` which is absent from `requires`.
3. **Fix in one of two ways:**
   - **Authorize the capability** by adding `Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)` to `requires: [...]` (and `BoundaryInvariant.AuthenticatedFirst` to `preserves: [...]` if crossing a network boundary, avoiding `AP-014`).
   - **Remove the unintended call** (for example, inject a read-only mock context in tests) so the body matches `requires: []`.
4. **Re-run** `verum arch query --at src/fetcher.vr --json` and `verum check` (plus `verum audit --arch-discharges` for the catalog/intrinsic self-check) to confirm zero violations.

## 1. The five bands {#1-the-four-bands}

The 46 patterns partition into five bands matching
`verum_kernel::arch_anti_pattern::AntiPatternBand`:

| Band | Range | Concern | Page |
|---|---|---|---|
| **Capability / composition core** (`Core`) | AP-001 .. AP-010 | Capability discipline, composition algebra, lifecycle ordering, foundation drift, register mixing, transaction / resource straddling, CVE-closure completeness | [classical](./classical.md) |
| **Boundary / lifecycle / capability ontology** (`Base`) | AP-011 .. AP-026 | Stratum admissibility, boundary invariants, message declarations, authentication, `@deterministic` discipline, linear / affine / relevant capability flavours, persistence and time-bound contracts, transitive lifecycle, declaration vs body drift, foundation-content alignment | [ontology](./articulation.md) |
| **Modal-temporal architectural calculus** (`Mtac`) | AP-027 .. AP-032 | Temporal stability, counterfactual brittleness, refactoring adjunctions, universal-property uniqueness, evolution-trigger satisfiability, Yoneda observer-functor invariance | [mtac](./mtac.md) |
| **CVE articulation-hygiene** (`CveAh`) | AP-033 .. AP-040 | Operationalises [CVE-architecture](../cve/overview.md) primitives: retracted-citation use, hypothesis without maturation plan, interpretation in mature corpus, observer impersonation, boundless audit, implicit substrate, anchoring overextension, self-reference without operator+fixed-point | [cve-ah](./articulation.md#cve-articulation-hygiene-band-ap-033--ap-040) |
| **Proof-honesty & anti-reward-hacking** (`ProofHonesty`) | AP-041 .. AP-046 | Operationalises proof-honesty invariants: vacuous contracts, silent `admit`/`sorry` leaks, bare `bool` witness fields, missing non-vacuity witnesses, uncertified builtins/axioms, missing semantic negative controls | [proof-honesty](#proof-honesty-band-ap-041--ap-046) |

The `Core` and `Base` bands cover static-architecture defects decidable
from per-cog shapes and cross-cog peer graphs. The `Mtac` band covers
the modal-temporal surface (non-linear time lattice, counterfactual
pairs, refactoring adjunctions, Yoneda observers). The `CveAh` band
enforces CVE disclosure and articulation rules (declared `Purpose`,
`CognitiveSubstrate`, `FormalAnchoring`, `SelfReferenceWitness`, and
`[I]` / `[H]` / `[✗]` lifecycle hygiene). The `ProofHonesty` band guards
against vacuous specifications, untracked admissions, and unfalsifiable
verification claims.

## 2. The catalog at a glance

| Code | Name | Band | Triggered by |
|---|---|---|---|
| AP-001 | CapabilityEscalation | core | body uses capability not declared in authored `requires` |
| AP-002 | CapabilityLeak | core | linear / affine capability passed beyond its declared scope |
| AP-003 | DependencyCycle | core | `composes_with` graph contains a cycle |
| AP-004 | TierMixing | core | tier-N cog calls into incompatible tier-M without a bridge |
| AP-005 | FoundationDrift | core | composing cogs with incompatible foundations and no bridge |
| AP-006 | RegisterMixing | core | proof / discharge cites a forbidden register |
| AP-007 | TxStraddling | core | affine transaction lives across an `await` boundary without scope |
| AP-008 | ResourceStraddling | core | linear resource (file handle, db connection) outlives its scope |
| AP-009 | LifecycleRegression | core | direct citation regresses to a strictly lower lifecycle rank |
| AP-010 | CveIncomplete | core | strict-mode or `Lifecycle.Theorem` cog missing a CVE-closure axis |
| AP-011 | AbsoluteBoundaryAttempt | ontology | cog declares `MsfsStratum.LAbs` (AFN-T α violation) |
| AP-012 | InvariantViolation | ontology | declared `BoundaryInvariant` in `preserves` is not honoured |
| AP-013 | DanglingMessageType | ontology | cross-module message type not declared in `messages_in` / `messages_out` |
| AP-014 | UnauthenticatedCrossing | ontology | network boundary without `BoundaryInvariant.AuthenticatedFirst` |
| AP-015 | DeterministicViolation | ontology | `@deterministic` function invokes non-deterministic primitives |
| AP-016 | CapabilityDuplication | ontology | linear (`@quantity(1)`) capability consumed more than once |
| AP-017 | OrphanCapability | ontology | relevant capability declared in `requires` but never exercised |
| AP-018 | MissingHandoff | ontology | peer in `composes_with` requires a capability not in `exposes` |
| AP-019 | FoundationDowngrade | ontology | strong foundation downgraded to a weaker one without a bridge |
| AP-020 | TimeBoundLeakage | ontology | `Capability.TimeBound` used past its declared TTL |
| AP-021 | PersistenceMismatch | ontology | `Capability.Persist` declared for a non-durable operation |
| AP-022 | CapabilityLaundering | ontology | multi-hop privilege escalation chain (`chain_length >= 2`) |
| AP-023 | FoundationForgery | ontology | declared foundation contradicts the cited `@framework` corpus |
| AP-024 | TransitiveLifecycleRegression | ontology | multi-hop transitive citation reaches a lower lifecycle rank |
| AP-025 | DeclarationDrift | ontology | declared `@arch_module` shape diverges from inferred shape (or malformed `consumes`) |
| AP-026 | FoundationContentMismatch | ontology | code body uses constructs from a foreign foundation without a bridge |
| AP-027 | TemporalInconsistency | mtac | foundation drifts across sampled time-points |
| AP-028 | CounterfactualBrittleness | mtac | `CounterfactualPair` omits `stability_invariants` |
| AP-029 | MissedAdjoint | mtac | refactoring declared without its inverse adjoint counterpart |
| AP-030 | UniversalPropertyViolation | mtac | universal-property uniqueness claim with no `uniqueness_witness` |
| AP-031 | PhantomEvolution | mtac | declared `ArchEvolution` has an empty or `"never"` trigger |
| AP-032 | YonedaInequivalentRefactor | mtac | refactor changes a canonical observer projection or omits canonical observers |
| AP-033 | RetractedCitationUse | cve-ah | active cog cites a `[✗]` `Lifecycle.Retracted` artefact |
| AP-034 | HypothesisWithoutMaturationPlan | cve-ah | `[H]` `Lifecycle.Hypothesis` cog without `@plan(...)` |
| AP-035 | InterpretationInMatureCorpus | cve-ah | `[I]` `Lifecycle.Interpretation` in strict mode or a mature corpus |
| AP-036 | ObserverImpersonation | cve-ah | observer role mismatches the assertion register in chronicle prose |
| AP-037 | BoundlessAudit | cve-ah | strict-mode cog without a declared `Purpose` termination criterion |
| AP-038 | ImplicitSubstrate | cve-ah | strict `[T]` `Lifecycle.Theorem` cog without declared `CognitiveSubstrate` |
| AP-039 | AnchoringOverextension | cve-ah | `[T]` cog under a non-CHL foundation without declared `FormalAnchoring` |
| AP-040 | SelfReferenceWithoutOperator | cve-ah | self-referential `Shape` without a declared `SelfReferenceWitness` |
| AP-041 | VacuousContract | proof-honesty | contract, theorem, or axiom is vacuous (`ensures true`), assumption-echoing (`requires == ensures`), or has unsatisfiable premises |
| AP-042 | SilentAdmitLeak | proof-honesty | proof goal closed via `admit` / `sorry` without recording proof incompleteness |
| AP-043 | BareBoolWitnessField | proof-honesty | bare `Bool` witness field used in place of a checked kernel proof term |
| AP-044 | MissingNonVacuityWitness | proof-honesty | specification or verification gate lacks a non-vacuity satisfiability witness |
| AP-045 | UncertifiedBuiltinOrAxiom | proof-honesty | uncertified builtin, intrinsic, or axiom claimed as proof authority without kernel replay |
| AP-046 | MissingNegativeControl | proof-honesty | verification claim or test suite lacks a semantic negative control proving falsifiability |

## Proof-honesty & anti-reward-hacking band (AP-041 .. AP-046) {#proof-honesty-band-ap-041--ap-046}

Patterns `AP-041` .. `AP-046` enforce machine-verification honesty across
specifications, proof terms, and verification gates. All six fire at
`Error` severity during `arch-check` / `ats_v_phase` analysis (see also
[Proof-honesty audit](../../verification/proof-honesty.md)).

### AP-041 — VacuousContract {#ap-041}

**Severity:** error · **Phase:** arch-check · **Band:** proof-honesty

**Predicate.** `DiagnosticContext.vacuous_contracts.is_empty()`. Flags
contracts, theorems, or axioms whose postcondition is trivially true
(`ensures true`, `x == x`, `x - x == 0`), repeats its own precondition
(`requires == ensures`), or assumes an unsatisfiable precondition
(`requires false`, `P && !P`).

**Remediation.** Replace vacuous clauses with a substantive specification
relating inputs, pre-state, and outputs, and verify precondition
satisfiability.

### AP-042 — SilentAdmitLeak {#ap-042}

**Severity:** error · **Phase:** arch-check · **Band:** proof-honesty

**Predicate.** `DiagnosticContext.silent_admit_leaks.is_empty()`. Flags
proof obligations discharged via `admit` or `sorry` without recording
proof incompleteness in the verification result or audit surface.

**Remediation.** Complete the proof body without `admit`/`sorry`, or
ensure the evaluator runs with `allow_admits = false` and records
incomplete goals explicitly.

### AP-043 — BareBoolWitnessField {#ap-043}

**Severity:** error · **Phase:** arch-check · **Band:** proof-honesty

**Predicate.** `DiagnosticContext.bare_bool_witness_fields.is_empty()`.
Flags proof or categorical witness structs carrying unchecked `Bool`
flags (such as `has_universal_property: Bool`) in place of kernel-verified
proof terms.

**Remediation.** Replace bare boolean witness fields with a typed
kernel-checkable proof term, or classify the module explicitly as
`verum_kernel::mechanisation_roadmap::MechanisationStatus::SkeletonOnly`.

### AP-044 — MissingNonVacuityWitness {#ap-044}

**Severity:** error · **Phase:** arch-check · **Band:** proof-honesty

**Predicate.** `DiagnosticContext.missing_non_vacuity_witnesses.is_empty()`.
Flags specifications, preconditions, or verification gates that lack a
non-vacuity witness demonstrating that their premises are jointly
satisfiable.

**Remediation.** Supply a concrete model or satisfiability witness
showing that the stated preconditions admit at least one valid
inhabitant.

### AP-045 — UncertifiedBuiltinOrAxiom {#ap-045}

**Severity:** error · **Phase:** arch-check · **Band:** proof-honesty

**Predicate.** `DiagnosticContext.uncertified_builtins_or_axioms.is_empty()`.
Flags builtins, kernel intrinsics, or framework axioms relied upon as
proof authority without statement-bound kernel verification or replay.

**Remediation.** Replay the proof term through
`verum_kernel::verify_full`, or record the dependency explicitly as an
unverified citation rather than
`verum_kernel::intrinsic_dispatch::Evidence::Computed`.

### AP-046 — MissingNegativeControl {#ap-046}

**Severity:** error · **Phase:** arch-check · **Band:** proof-honesty

**Predicate.** `DiagnosticContext.missing_negative_controls.is_empty()`.
Flags verification claims, anti-pattern checkers, or test suites lacking
a semantic negative control that proves invalid or vacuous inputs are
rejected.

**Remediation.** Pair positive controls with a falsifying counterexample
test asserting that the checker rejects an invalid or vacuous input.

## 3. The anatomy of an anti-pattern

Each entry in the catalog is structured identically. Every pattern is a
refinement-level predicate, and every diagnostic is a structured
counterexample.

```text
┌─ AP-NNN — name ──────────────────────────────────────────────────┐
│                                                                   │
│  Severity:    error / warning / hint                              │
│  Band:        core | ontology | mtac | cve-ah | proof-honesty     │
│  Phase:       arch-check | post-arch | bundle                     │
│  Stable:      yes (RFC-locked)                                    │
│                                                                   │
│  Predicate:   forall Shape s, DiagnosticContext ctx.              │
│               P(s, ctx) → defect                                  │
│                                                                   │
│  Diagnostic:  [summary + human_message + auto_fix_suggestion]     │
│                                                                   │
│  Remediation: [canonical fix recipe]                              │
│                                                                   │
│  Probe:       smallest synthetic Shape + ctx counterexample       │
│                                                                   │
└───────────────────────────────────────────────────────────────────┘
```

Three properties are load-bearing:

1. **The RFC code is stable.** `ATS-V-AP-001` always identifies
   `CapabilityEscalation`. Tooling consuming audit reports can rely on
   the code as a permanent identifier.
2. **The predicate is published.** Every check invoked by
   `check_all_anti_patterns` maps to a registered entry in
   `verum_kernel::arch_anti_pattern::AntiPatternCode::full_list()`.
3. **Every pattern has an executable probe.** `verum_kernel::arch_probe`
   pairs each code with both a violating counterexample (positive
   control) and the clean default baseline (negative control), preventing
   silent checker removal or indiscriminate firing.

## 4. Severity levels

`Severity` defines three diagnostic levels:

- **Error** — hard violation reported as a compiler/audit error.
- **Warning** — non-blocking diagnostic surfaced by the compiler and
  `verum audit`. Used for soft-mode escalations (`AP-001`, `AP-034`,
  `AP-039`, `AP-040` when `strict: false`) and advisory checks
  (`AP-017`, `AP-021`, `AP-025`, `AP-028`, `AP-029`, `AP-031`).
- **Hint** — defined in `Severity` for low-priority suggestions
  (`Error | Warning | Hint`).

Severity selection is encoded per `check_*` function in
`verum_kernel::arch_anti_pattern`. Four checks (`AP-001`, `AP-034`,
`AP-039`, `AP-040`) escalate from `Warning` to `Error` when
`@arch_module(strict: true)` is set. `AP-010` (`CveIncomplete`) is
additionally classified as an unmet obligation via
`verum_kernel::arch_anti_pattern::AntiPatternCode::is_unmet_obligation()`:
ordinary compilation surfaces it as a warning with the same stable code so
owed proof debt does not cascade across dependent modules, while
`verum arch check --strict` and `verum audit` treat it as a failing error.

## 5. Phases

Patterns trigger across three architectural checking phases:

- **arch-check** — during `phase_ats_v`
  (`verum_compiler::pipeline::ats_v_phase`, invoked once each module is
  parsed via `on_module_parsed` and before codegen/execution), cog-by-cog.
  Core capability/CVE checks, ontology checks, local CVE-AH checks, and
  proof-honesty checks fire here.
- **post-arch** — walking the cross-cog peer registry and transitive
  dependency graph (`AP-003`, `AP-005`, `AP-009`, `AP-012`, `AP-018`,
  `AP-019`, `AP-022`, `AP-023`, `AP-024`, `AP-033`, `AP-036`).
- **bundle** — at audit time, when `verum audit --bundle` exercises
  project-wide modal-temporal inputs (`AP-027` .. `AP-032` via
  `verum_kernel::arch_anti_pattern::DiagnosticContext` fields
  `temporal_samples`, `counterfactual_pairs`,
  `refactorings_without_adjoint`, `claimed_universal_property`,
  `declared_evolutions`, and `yoneda_observer_diff`).

## 6. Explicit bridges and witnesses (no silent suppressions) {#6-suppressions-and-exceptions}

ATS-V has no global suppression flag and no `@allow(...)` escape hatch;
architectural defects remain observable in compiler and audit output.
Where a crossing or structural pattern is intentional, the author
declares the corresponding typed bridge or witness instead of silencing
the diagnostic:

- **Cross-foundation composition** (`AP-005`, `AP-019`, `AP-023`, `AP-026`)
  — declare a bridge via `@framework(bridge_corpus, ...)` or
  `@arch_corpus(foundation_bridges: [...])`.
- **Cross-tier calls** (`AP-004`) — declare `@bridge_tier(from: Tier.X, to: Tier.Y)`
  or list the permitted tiers in `at_tier: Tier.MultiTier([...])`.
- **Intentional self-reference** (`AP-040`) — supply a
  `SelfReferenceWitness` inside `@arch_module(declarations: ShapeDeclarations { ... })`.
- **Gradual adoption** — omit `strict: true` while bringing a cog into
  compliance so strict-escalated checks (`AP-001`, `AP-034`, `AP-039`,
  `AP-040`) emit warnings rather than errors.

## 7. Catalog growth

The catalog is append-only:

- New patterns append at the next unused RFC code (`ATS-V-AP-NNN`).
- Existing codes are never reused; removing or deprecating a pattern
  requires a deprecation cycle of at least two minor releases.
- Adding a code requires updating `verum_kernel::arch_anti_pattern::AntiPatternCode`,
  its `check_*` function, its probe in `verum_kernel::arch_probe`,
  `core/architecture/anti_patterns.vr`, and the cross-side alignment test
  `crates/verum_kernel/tests/k_arch_v_alignment.rs` in the same change.

## 8. The audit gate

`verum audit --arch-discharges` dispatches the ATS-V kernel-discharge
intrinsics, enumerates
`verum_kernel::arch_anti_pattern::AntiPatternCode::full_list()`, and writes
`target/audit-reports/arch-discharges.json`:

```json
{
  "schema_version": 1,
  "kernel_version": "0.1.0",
  "discipline": "ats_v_architectural_type_system",
  "spec": "ats-v spec",
  "load_bearing": true,
  "intrinsics": [
    {
      "intrinsic": "kernel_arch_capability_discipline",
      "description": "Capability discipline (AP-001 + AP-002)",
      "holds": true,
      "reason": "..."
    }
  ],
  "anti_pattern_catalog": {
    "patterns": [
      {
        "code": "ATS-V-AP-001",
        "name": "CapabilityEscalation",
        "docs_url": "https://verum-lang.org/docs/architecture-types/anti-patterns/classical/#ap-001",
        "is_mtac": false,
        "stability": "v1.0"
      }
    ]
  }
}
```

Pass `--format json` to print the JSON report directly to stdout. The
command exits nonzero if any listed kernel intrinsic fails to dispatch.

## 9. Default severity at a glance

In `strict: true` mode, the 46 `check_*` functions in
`crates/verum_kernel/src/arch_anti_pattern.rs` break down as follows:

| Severity | Count | Patterns |
|---|---|---|
| Error | 40 | `AP-001`..`AP-010` (core), `AP-011`..`AP-016`, `AP-018`..`AP-020`, `AP-022`..`AP-024`, `AP-026` (ontology), `AP-027`, `AP-030`, `AP-032` (mtac), `AP-033`..`AP-040` (cve-ah), `AP-041`..`AP-046` (proof-honesty) |
| Warning | 6 | `AP-017` (`OrphanCapability`), `AP-021` (`PersistenceMismatch`), `AP-025` (`DeclarationDrift`, except AT-5 malformed `consumes` which emits `Error`), `AP-028` (`CounterfactualBrittleness`), `AP-029` (`MissedAdjoint`), `AP-031` (`PhantomEvolution`) |
| Hint | 0 | `Severity.Hint` is defined in the enum; none of the 46 default checks emit `Hint` |

When `strict: false`, four strict-mode errors (`AP-001`, `AP-034`,
`AP-039`, `AP-040`) soften to `Warning`, and `AP-010` (`CveIncomplete`)
fires only when `lifecycle` is `Lifecycle.Theorem(...)` (via the AT-2
closure check).

## 10. Verum-side surface

The 46-pattern catalog is exposed on the Verum side as a first-class sum
type in `core.architecture.anti_patterns`:

```verum
public type AntiPatternCode is
    | CapabilityEscalation       // AP-001
    | CapabilityLeak             // AP-002
    // ... 43 more variants
    | MissingNegativeControl;    // AP-046

public fn anti_pattern_code_str(c: AntiPatternCode) -> Text;      // "ATS-V-AP-NNN"
public fn anti_pattern_name(c: AntiPatternCode) -> Text;          // "PascalCase"
public fn anti_pattern_full_roster() -> List<AntiPatternCode>;    // all 46
public fn anti_pattern_roster_size_invariant() -> Bool;           // pin: == 46
public fn anti_pattern_is_proof_honesty(c: AntiPatternCode) -> Bool;
```

Verum cogs may iterate `anti_pattern_full_roster()` to build runtime
walks. The roster size is pinned by
`crates/verum_kernel/tests/k_arch_v_alignment.rs`
(`pin_anti_pattern_code_count_canonical`) and by executable probes in
`verum_kernel::arch_probe` (`every_roster_code_has_a_probe` refuses any
roster entry that cannot be falsified).

Companion types:

```verum
public type Severity is | Error | Warning | Hint;
public fn severity_tag(s: Severity) -> Text;

public type AntiPatternViolation is {
    code: AntiPatternCode,
    severity: Severity,
    summary: Text,
    human_message: Text,
    auto_fix_suggestion: Maybe<Text>,
};

public type DiagnosticContext is {
    cog_name: Text,
    parent_module: Maybe<Text>,
};

public fn diagnostic_context_default() -> DiagnosticContext;
```

`AntiPatternViolation` carries the dual-audience payload — both
human-readable explanation and machine-readable RFC code — surfaced by
the ATS-V phase as a structured compiler diagnostic.

## 11. Implementation status {#11-implementation-status}

Every code in the canonical 46-pattern roster has a corresponding
`pub fn check_*` implementation in
`crates/verum_kernel/src/arch_anti_pattern.rs`:

| AP code | Check function | Band |
|---|---|---|
| AP-001 | `check_capability_escalation` | core |
| AP-002 | `check_capability_leak` | core |
| AP-003 | `check_dependency_cycle` | core |
| AP-004 | `check_tier_mixing` | core |
| AP-005 | `check_foundation_drift` | core |
| AP-006 | `check_register_mixing` | core |
| AP-007 | `check_tx_straddling` | core |
| AP-008 | `check_resource_straddling` | core |
| AP-009 | `check_lifecycle_regression` | core |
| AP-010 | `check_cve_incomplete` | core |
| AP-011 | `check_stratum_admissible` | ontology |
| AP-012 | `check_invariant_violation` | ontology |
| AP-013 | `check_dangling_message_type` | ontology |
| AP-014 | `check_unauthenticated_crossing` | ontology |
| AP-015 | `check_deterministic_violation` | ontology |
| AP-016 | `check_capability_duplication` | ontology |
| AP-017 | `check_orphan_capability` | ontology |
| AP-018 | `check_missing_handoff` | ontology |
| AP-019 | `check_foundation_downgrade` | ontology |
| AP-020 | `check_time_bound_leakage` | ontology |
| AP-021 | `check_persistence_mismatch` | ontology |
| AP-022 | `check_capability_laundering` | ontology |
| AP-023 | `check_foundation_forgery` | ontology |
| AP-024 | `check_transitive_lifecycle_regression` | ontology |
| AP-025 | `check_declaration_drift` | ontology |
| AP-026 | `check_foundation_content_mismatch` | ontology |
| AP-027 | `check_temporal_inconsistency` | mtac |
| AP-028 | `check_counterfactual_brittleness` | mtac |
| AP-029 | `check_missed_adjoint` | mtac |
| AP-030 | `check_universal_property_violation` | mtac |
| AP-031 | `check_phantom_evolution` | mtac |
| AP-032 | `check_yoneda_inequivalent_refactor` | mtac |
| AP-033 | `check_retracted_citation_use` | cve-ah |
| AP-034 | `check_hypothesis_without_maturation_plan` | cve-ah |
| AP-035 | `check_interpretation_in_mature_corpus` | cve-ah |
| AP-036 | `check_observer_impersonation` | cve-ah |
| AP-037 | `check_boundless_audit` | cve-ah |
| AP-038 | `check_implicit_substrate` | cve-ah |
| AP-039 | `check_anchoring_overextension` | cve-ah |
| AP-040 | `check_self_reference_without_operator` | cve-ah |
| AP-041 | `check_vacuous_contract` | proof-honesty |
| AP-042 | `check_silent_admit_leak` | proof-honesty |
| AP-043 | `check_bare_bool_witness_field` | proof-honesty |
| AP-044 | `check_missing_non_vacuity_witness` | proof-honesty |
| AP-045 | `check_uncertified_builtin_or_axiom` | proof-honesty |
| AP-046 | `check_missing_negative_control` | proof-honesty |

Every check returns `Option<AntiPatternViolation>` — `None` means the
predicate holds (no violation), and `Some(v)` carries the structured
diagnostic. `check_all_anti_patterns` runs all 46 checkers plus the four
adversarial-closure checks and aggregates violations. The alignment test
`crates/verum_kernel/tests/k_arch_v_alignment.rs::pin_all_canonical_codes_have_check_function`
verifies that every variant in `AntiPatternCode` has its corresponding
`pub fn check_*` implementation.

## 12. How a pattern is discharged

A `@kernel_discharge("kernel_arch_…")` citation invokes the kernel probe
for that pattern in `verum_kernel::arch_probe`. The kernel executes the
pattern's canonical counterexample against the live driver
`check_all_anti_patterns` with both controls:

- the violating counterexample must be reported with that pattern's code,
  so a deleted, unwired, or vacuous check fails (`CheckerSilent`);
- the clean baseline
  (`verum_kernel::arch::Shape::default_for_unannotated()` with an empty
  `verum_kernel::arch_anti_pattern::DiagnosticContext`) must remain silent,
  so an indiscriminate check fails (`CheckerIndiscriminate`).

All 46 patterns are therefore separately falsifiable diagnostic probes.
The verdict distinguishes *computed* diagnostic checks from formal proof
replay — see
[proof honesty](/docs/verification/proof-honesty#evidence-not-just-a-count)
for how evidence kinds are recorded and audited.

### Adversarial-closure axioms

Beyond the 46 declarative patterns, `core.architecture.anti_patterns`
declares kernel-discharge axioms closing known attack vectors against
the declarative surface:

- `kernel_arch_capability_ontology_check` (AT-1) — registry validation
  for `Capability.CustomCapability(Text)` (`core/architecture/types.vr`).
- `kernel_arch_theorem_cve_required` (AT-2) — `Lifecycle.Theorem(...)`
  requires complete CVE-closure regardless of `strict`.
- `kernel_arch_yoneda_canonical_roster_complete` (AT-3) — Yoneda
  equivalence verdicts must span all five canonical observers.
- `kernel_arch_consumes_format_check` (AT-5) — `consumes` entries must
  match `<resource>/<positive_int> <unit>`.

The CVE articulation-hygiene band (`AP-033` .. `AP-040`) exposes
individual discharge endpoints: `kernel_arch_retracted_citation_check`,
`kernel_arch_hypothesis_plan_check`,
`kernel_arch_interpretation_in_mature_check`,
`kernel_arch_observer_impersonation_check`,
`kernel_arch_boundless_audit_check`,
`kernel_arch_implicit_substrate_check`,
`kernel_arch_anchoring_overextension_check`, and
`kernel_arch_self_reference_check`.

See [adversarial threat modelling](../red-team.md) for attack-vector
analysis.

## 13. Cross-references

- [Capability / composition core (AP-001 .. AP-010)](./classical.md)
- [Boundary / lifecycle / capability ontology + CVE articulation-hygiene (AP-011 .. AP-026 + AP-033 .. AP-040)](./articulation.md)
- [Modal-temporal anti-patterns (AP-027 .. AP-032)](./mtac.md)
- [Full pattern index (AP-001 .. AP-046)](./coherence.md)
- [Proof-honesty audit](../../verification/proof-honesty.md) — syntactic
  proof-body audit and evidence classification.
- [Audit protocol](../audit-protocol.md) — running the gates.
- [Adversarial threat modelling](../red-team.md) — attack vectors and
  their closure axioms.
- [Operationalisation surface](../operationalisation.md) — catalog of
  pure-data helpers including the anti-pattern enumerable surface.
- [Cross-side pin tests](../cross-side-pin.md) — kernel ↔ Verum
  alignment discipline pinning the 46-pattern roster.
- [Three orthogonal axes](../orthogonality.md) — why `AP-001` catches a
  different class of defect than the computational property system.
