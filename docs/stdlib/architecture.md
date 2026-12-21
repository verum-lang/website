---
sidebar_position: 4
title: architecture
description: ATS-V Architectural Type System library — canonical types, 46-pattern anti-pattern catalog, MTAC, counterfactual, adjunction, Yoneda, composition, corpus, and phase orchestration.
status: regression-only
---

# `core.architecture` — ATS-V Architectural Type System

`core.architecture` is the Verum-native side of the **Architectural
Type System (ATS-V)**. It mirrors the kernel-side primitives in
`crates/verum_kernel/src/arch*.rs` via the cross-side pin test in
`crates/verum_kernel/tests/k_arch_v_alignment.rs`, which fails CI on
any drift.

## Reuse-over-invention discipline

The ATS-V extension is intentionally NOT a separate type system. It
reuses the existing language surface:

1. **One typed attribute** — `@arch_module(...)` — recognised by
   compiler-internal dispatch using the generic `identifier(args)`
   form in `grammar/verum.ebnf`.
2. **This library** — Verum-native `type X is variant_list` and
   record declarations that mirror the kernel-side primitives.
3. **Per-module kernel-discharge bridges** declared as
   `@kernel_discharge(<intrinsic>)` axioms — one per architectural
   sub-system, following the same pattern as
   `core.verify.separation_soundness` and
   `core.verify.codegen_soundness`.

Zero new keywords; zero new grammar productions; everything reuses the
existing attribute, axiom, and cross-side pin machinery.

## Module declarations and coverage

Every module under `core/` must carry a parsed `@arch_module(...)`
declaration. The `pin_universal_arch_module_coverage_in_core` gate in
`crates/verum_kernel/tests/k_arch_v_alignment.rs` checks module attributes
and validates their arguments through the architecture attribute parser. A
comment containing the attribute name is not a declaration. The gate reports
missing or malformed declarations; it does not establish functional
correctness or completeness of a module's architectural analysis.

`Lifecycle.Definition` identifies a definition rather than a proved theorem.
Do not add theorem labels, preserved invariants, or proof witnesses solely to
satisfy coverage. Add only the constraints and evidence the module actually
supplies. In particular, an omitted `requires` or `exposes` field imposes no
authored constraint, whereas an explicitly empty list constrains that surface
to be empty. An inferred or default value is not evidence of authored intent.

The typed vocabulary is shared with `core.architecture.types`. A declaration
must still be interpreted alongside the compiler's resolved operations,
available analysis inputs, and any independently checked evidence. See
[inferred and pinned architecture](../architecture-types/ats-v2-direction.md)
for the separate roles of declarations, inferred dependencies, and proof
obligations.

## Module roster

| File | What it provides |
|---|---|
| `types.vr` | Canonical primitives — `Capability`, `Boundary`, `Lifecycle`, `Foundation`, `Tier`, `MsfsStratum`, `VerifyStrategy`, `CveClosure`, `ModuleShape`, `CapabilitySchema`, plus CVE-architecture spec types (`ExecutabilitySense`, `CognitiveSubstrate`, `FormalAnchoring`, `Purpose`, `SelfReferenceWitness`) |
| `anti_patterns.vr` | 46-pattern catalog — `AntiPatternCode`, `AntiPatternViolation`, `Severity`, `DiagnosticContext`, pure helpers, and 20 kernel-discharge bridges |
| `mtac.vr` | Modal-Temporal Architectural Calculus — `TimePoint`, `Decision`, `Observer`, `ArchProposition`, `ModalAssertion`, `ArchEvolution`, `CounterfactualPair`, `AdjunctionWitness`, and canonical 5-observer roster |
| `adjunction.vr` | Adjunction analyzer for refactoring — `CanonicalAdjunction`, `RefactoringDirection`, `Refactoring`, `AdjunctionVerdict`, `AdjunctionAnalysis`, `RefactoringChain`, `ChainAnalysis` |
| `counterfactual.vr` | Non-destructive counterfactual reasoning — `ArchMetric`, `MetricValue`, `InvariantStatus`, `MetricComparison`, `InvariantEvaluation`, `CounterfactualReport` |
| `yoneda.vr` | Yoneda-equivalence checker — `ShapeObservation`, `AgreementStatus`, `ObserverAgreement`, `YonedaVerdict` |
| `phase.vr` | ATS-V compilation-phase orchestrator surface — `ModuleArchResult`, `ArchPhaseReport`, `CompositionStep`, `CompositionVerificationReport` |
| `corpus.vr` | Cross-cog invariants — `CorpusInvariant`, `CorpusViolation`, `CorpusReport`, and 4 baseline checks |
| `composition.vr` | `A ⊗ B` typed composition — `CompositionResult` and associativity pin |
| `parse.vr` | `@arch_module(...)` parser error type — `ArchParseError` (5 variants) and 13-field canonical roster pin (`arch_module_canonical_fields`) |
| `capability_ontology.vr` | Registered custom capability names (`CapabilityRegistration`, `ATS_V_CANONICAL_CAPABILITIES`) |
| `mod.vr` | Module root and re-exports |

## Canonical primitives (`types.vr`)

Every variant below is declared in `core/architecture/types.vr`. A
capability specifies the operations a cog may perform on a tagged resource.

```verum
public type Capability is
    | Read(ResourceTag)
    | Write(ResourceTag)
    | Exec(ExecTarget)
    | Escalate(PrivilegeRealm)
    | Spawn(TaskLifetime)
    | TimeBound(ExpirationPolicy)
    | Persist(PersistenceMedium)
    | Network(NetProtocol, NetDirection)
    | CustomCapability(Text);   // registered in capability_ontology.vr

public type Foundation is
    | ZfcTwoInacc               // default in @arch_module
    | Hott
    | Cubical
    | Cic
    | Mltt
    | Eff
    | CustomFoundation(Text, Text);

public type MsfsStratum is
    | LFnd                      // foundational — most modules live here
    | LCls
    | LClsTop
    | LAbs;

// Nine lifecycle stages; most carry a justification Text or condition list.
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

A module header can describe definitions without asserting a proof. For
example, the Windows error-code module declares:

```verum
@arch_module(lifecycle = Lifecycle.Definition)
module core.sys.windows.winerror;
```

## Anti-pattern roster (`anti_patterns.vr`)

46 canonical anti-patterns organised into five bands, each carrying a
stable `ATS-V-AP-NNN` code string returned by `anti_pattern_code_str`:

- **AP-001..010** — capability and composition core (e.g. `CapabilityEscalation`, `CapabilityLeak`, `DependencyCycle`, `LifecycleRegression`).
- **AP-011..026** — boundary, lifecycle, and capability ontology extensions (e.g. `AbsoluteBoundaryAttempt`, `FoundationDowngrade`, `DeclarationDrift`).
- **AP-027..032** — MTAC modal-temporal arms (e.g. `TemporalInconsistency`, `CounterfactualBrittleness`, `YonedaInequivalentRefactor`).
- **AP-033..040** — CVE articulation-hygiene band (e.g. `RetractedCitationUse`, `BoundlessAudit`, `SelfReferenceWithoutOperator`).
- **AP-041..046** — proof-honesty and anti-reward-hacking band (`VacuousContract`, `SilentAdmitLeak`, `BareBoolWitnessField`, `MissingNonVacuityWitness`, `UncertifiedBuiltinOrAxiom`, `MissingNegativeControl`).

Each `AntiPatternViolation` carries `code`, `severity`, `summary`,
`human_message`, and `auto_fix_suggestion: Maybe<Text>`, while
`DiagnosticContext` supplies `cog_name` and `parent_module`.

```verum
public type Severity is
    | Error     // hard error — fails strict audits
    | Warning   // non-blocking — soft-mode default
    | Hint;     // advisory improvement
```

## Modal-Temporal Architectural Calculus (`mtac.vr`)

MTAC formalises temporal and decision-branching evolution of
architectural shapes using `TimePoint`, `Decision`, `Observer`,
`ArchProposition`, `ModalAssertion`, `ArchEvolution`,
`CounterfactualPair`, and `AdjunctionWitness`:

```verum
public type ModalAssertion is
    | Necessity(ArchProposition)
    | Possibility(ArchProposition)
    | Eventually(ArchProposition)
    | Always(ArchProposition)
    | Until(ArchProposition, ArchProposition)
    | CounterfactualImpl(ArchProposition, ArchProposition);

public fn modal_is_temporal(m: ModalAssertion) -> Bool;
public fn modal_is_modal(m: ModalAssertion) -> Bool;
public fn time_point_precedes(a: TimePoint, b: TimePoint) -> Bool;
public fn observer_full_canonical_roster() -> List<Observer>;
public fn adjunction_witness_is_adjoint_of(
    a: AdjunctionWitness, b: AdjunctionWitness
) -> Bool;
```

## Counterfactual reasoning (`counterfactual.vr`)

Non-destructive "what if" analysis on architectural metrics:
"would this refactor preserve invariant X if we picked an alternative
decision?". Both decisions remain typed shapes; the engine computes
comparative metrics without mutating source registries.

```verum
public type ArchMetric is
    | ExposedCapabilityCount
    | RequiredCapabilityCount
    | ReadCapabilityCount
    | WriteCapabilityCount
    | NetworkCapabilityCount
    | BoundaryInvariantCount
    | CompositionDegree
    | LinearResourceCount
    | StratumOrdinal
    | CveCompleteness
    | StrictModeFlag
    | CustomMetric(Text);

public type CounterfactualReport is {
    schema_version:          Int,
    pair_name:               Text,
    base_decision:           Text,
    alt_decision:            Text,
    metric_comparisons:      List<MetricComparison>,
    invariant_evaluations:   List<InvariantEvaluation>,
    overall_stable:          Bool,
    diverging_metric_count:  Int,
};
```

`overall_stable` holds iff `invariant_evaluations` is non-empty and
every evaluation has status `InvariantStatus.HoldsBoth`.

## Adjunction analyzer (`adjunction.vr`)

Models architectural refactorings as adjoint functor pairs
`F: Old → New ⊣ G: New → Old`, recognising four canonical adjunctions
(`InlineExtract`, `SpecialiseGeneralise`, `DecomposeCompose`,
`StrengthenWeaken`) plus `CustomAdjunction(Text)`. Analysis produces
an `AdjunctionAnalysis` with verdict `Accepted`, `BrokenAdjointPair`,
`PreservationFailure`, or `GainClaimFailure`, and composes sequences via
`RefactoringChain` / `ChainAnalysis`.

## Yoneda-equivalence checker (`yoneda.vr`)

`YonedaVerdict` is a record summarising observer agreement across the
canonical five-observer roster (`EndUser`, `PeerCog`, `Stakeholder`,
`Auditor`, `Adversary`):

```verum
public type YonedaVerdict is {
    schema_version:     Int,
    agreements:         List<ObserverAgreement>,
    equivalent:         Bool,
    disagreement_count: Int,
};
```

Two architectural shapes are Yoneda-equivalent iff `agreements` is
non-empty and every canonical observer projects `AgreementStatus.Agree`.
Inspect `agreements` directly to see each observer's base and
alternative `ShapeObservation` and identify any disagreeing observer;
`disagreement_count` summarises the number of `Disagree` entries.

## Composition (`composition.vr`)

Typed `A ⊗ B` composition produces `CompositionResult`
(`Composed(ModuleShape) | Rejected(List<AntiPatternViolation>)`) and is
subject to the associativity pin `(A ⊗ B) ⊗ C ≡ A ⊗ (B ⊗ C)` for every
pairwise-compatible triple.

## Corpus invariants (`corpus.vr`)

Cross-cog invariants hold across the entire dependency graph rather than
a single module. The four canonical `CorpusInvariant` checks are:

- `NoCircularDependencies` — the composition graph is acyclic across all cogs.
- `FoundationConsistency` — all cogs share a foundation, or cross-foundation pairs declare an explicit `@framework(bridge_corpus, ...)`.
- `NoLAbsClaim` — no cog declares `MsfsStratum.LAbs`.
- `CapabilityClosure` — every required capability is exposed by a producer cog or registered with `transfers_privilege: true` in `capability_ontology`.

Each `CorpusViolation` carries `kind`, `summary`, `human_message`, and
`affected_cogs`.

## Phase orchestrator (`phase.vr`)

`core.architecture.phase` mirrors `verum_kernel::arch_phase`, which runs
between type inference and VBC codegen (wired in
`crates/verum_compiler/src/pipeline/ats_v_phase.rs`). The Verum-side
surface exposes `ModuleArchResult`, `ArchPhaseReport`, `CompositionStep`,
`CompositionVerificationReport`, pure load-bearing and aggregation
helpers (`module_arch_result_is_load_bearing`,
`arch_phase_report_is_load_bearing`, `arch_phase_report_total_violations`,
`composition_verification_is_load_bearing`), and the
`@kernel_discharge("kernel_arch_phase_orchestrator")` bridge backed by
`verum_kernel::arch_phase::run_arch_phase`.

## Status

| File | Status |
|---|---|
| `mod.vr` | **undocumented** — module root and re-exports |
| `types.vr` | **unverified** — canonical primitives — [core-tests/architecture/types](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/types) |
| `anti_patterns.vr` | **unverified** — 46-pattern catalog and bridges — [core-tests/architecture/anti_patterns](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/anti_patterns) |
| `mtac.vr` | **unverified** — MTAC primitives and helpers — [core-tests/architecture/mtac](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/mtac) |
| `counterfactual.vr` | **unverified** — counterfactual metrics and report — [core-tests/architecture/counterfactual](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/counterfactual) |
| `adjunction.vr` | **unverified** — analyzer and refactoring chain — [core-tests/architecture/adjunction](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/adjunction) |
| `yoneda.vr` | **unverified** — checker and observer roster — [core-tests/architecture/yoneda](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/yoneda) |
| `composition.vr` | **regression-only** — `⊗` composition and associativity pin — [core-tests/architecture/composition](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/composition) |
| `corpus.vr` | **regression-only** — 4 baseline invariants — [core-tests/architecture/corpus](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/corpus) |
| `phase.vr` | **regression-only** — orchestrator surface — [core-tests/architecture/phase](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/phase) |
| `parse.vr` | **regression-only** — parser error and 13-field roster pin — [core-tests/architecture/parse](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/parse) |
| `capability_ontology.vr` | **unverified** — custom capability registry — [core-tests/architecture/capability_ontology](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/capability_ontology) |

## Cross-side alignment

The kernel-side primitives live in `crates/verum_kernel/src/arch*.rs`.
`crates/verum_kernel/tests/k_arch_v_alignment.rs` is the cross-side
pin: any drift (a new variant on one side, a renamed field on the other,
or a severity-band mismatch) fails CI before merge.

This follows the same alignment discipline as
`crates/verum_common/src/well_known_types.rs`
↔ `core/base/primitives.vr` — a single canonical source of truth on
the kernel side, a Verum-native projection on the library side, and a
pin test failing on drift.
