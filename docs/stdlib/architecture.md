---
sidebar_position: 4
title: architecture
description: ATS-V Architectural Type System library — canonical primitives, smart constructors, CVE specification types, 46-pattern anti-pattern catalog, MTAC, counterfactual, adjunction, Yoneda, composition, corpus, capability ontology, and phase orchestration.
status: partial
status_detail: "Interpreter conformance tests pass across all 11 submodule suites in core-tests/architecture (types, parse, capability_ontology, anti_patterns, mtac, counterfactual, adjunction, yoneda, composition, corpus, and phase). Kernel-discharge bridges and native AOT parity are tracked separately."
---

# `core.architecture` — ATS-V Architectural Type System

`core.architecture` is the Verum-native side of the **Architectural
Type System (ATS-V)**. It mirrors the proof-kernel primitives in
`crates/verum_kernel/src/arch*.rs`, pinned against drift by the
cross-side alignment test suite in
`crates/verum_kernel/tests/k_arch_v_alignment.rs`.

- **Ring layer:** Ring 5 (`domain`) in `core/rings.toml`.
- **Mount path:** `core.architecture` (re-exports types, pure helpers,
  and kernel-discharge bridges from `types`, `capability_ontology`,
  `anti_patterns`, `mtac`, `counterfactual`, `adjunction`, `yoneda`,
  `composition`, `corpus`, `phase`, and `parse`).
- **When to choose `core.architecture` vs alternatives:** use
  `@arch_module(...)` and `core.architecture` to declare and inspect
  cog-level architectural boundaries, capabilities, foundations,
  lifecycles, and refactoring invariants. For runtime dependency
  injection use [`core.context`](./context.md); for proof certificates
  and tactic discharge use [`core.proof`](./proof.md).

## Reuse-over-invention discipline

ATS-V does not introduce a separate type system or new grammar
productions. It builds on three existing Verum mechanisms:

1. **One typed attribute** — `@arch_module(...)` — parsed through the
   standard attribute-argument syntax in `grammar/verum.ebnf`.
2. **This library** — ordinary Verum sum types, records, and pure
   functions that mirror the kernel-side primitives.
3. **Kernel-discharge bridges** — `@kernel_discharge("<intrinsic>")`
   axioms binding non-decidable static analyses to the proof kernel,
   following the same pattern as `core.verify.separation_soundness`
   and `core.verify.codegen_soundness`.

Substructural usage discipline (`Linear`, `Affine`, `Relevant`,
`Unrestricted`) attaches orthogonally at the binding site via
`@quantity(...)` rather than duplicating `Capability` variants.

## Choosing an ATS-V submodule {#choosing-an-atsv-submodule}

| Need | Reach for | Primary surface |
| --- | --- | --- |
| Declare module capabilities, boundaries, tiers, strata, and lifecycles | `core.architecture.types`, `core.architecture.parse` | `Capability`, `capability_*`, `Boundary`, `Foundation`, `Tier`, `MsfsStratum`, `Lifecycle`, `arch_module_canonical_fields`, `ArchParseError` |
| Register custom capabilities or inspect the 46-pattern anti-pattern catalogue | `core.architecture.capability_ontology`, `core.architecture.anti_patterns` | `CapabilityRegistration`, `ATS_V_CANONICAL_CAPABILITIES`, `AntiPatternCode`, `AntiPatternViolation`, `anti_pattern_code_str` |
| Model architectural evolution, counterfactual trade-offs, and adjoint refactorings | `core.architecture.mtac`, `core.architecture.counterfactual`, `core.architecture.adjunction` | `ArchEvolution`, `ModalAssertion`, `CounterfactualReport`, `Refactoring`, `AdjunctionVerdict`, `RefactoringChain` |
| Verify five-observer Yoneda equivalence, typed `A ⊗ B` composition, and corpus invariants | `core.architecture.yoneda`, `core.architecture.composition`, `core.architecture.corpus`, `core.architecture.phase` | `YonedaVerdict`, `CompositionResult`, `CorpusInvariant`, `CorpusReport`, `ArchPhaseReport` |
| Runtime dependency injection or formal proof-certificate discharge | [`core.context`](./context.md), [`core.proof`](./proof.md) | `context` / `provide` / `using [...]`, `ProofCertificate` |

## Quick start {#quick-start}

```verum
@arch_module(
    exposes: [Capability.Network(NetProtocol.Http2, NetDirection.Inbound)],
    requires: [Capability.Persist(PersistenceMedium.DatabaseMedium("postgres/main"))],
    at_tier: Tier.Aot,
    foundation: Foundation.ZfcTwoInacc,
    stratum: MsfsStratum.LFnd,
    lifecycle: Lifecycle.Definition
)
module example.order_gateway;

mount core.architecture.types.{
    Foundation,
    Lifecycle,
    MsfsStratum,
    capability_http2_inbound,
    capability_persist_database,
    capability_tag,
    foundation_directly_subsumed_by,
    lifecycle_rank,
    stratum_is_admissible,
};
mount core.architecture.anti_patterns.{AntiPatternCode, anti_pattern_code_str};

fn main() {
    let ingress = capability_http2_inbound();
    let db = capability_persist_database("postgres/main");
    assert_eq(capability_tag(ingress), "network");
    assert_eq(capability_tag(db), "persist");
    assert(stratum_is_admissible(MsfsStratum.LFnd));
    assert(!stratum_is_admissible(MsfsStratum.LAbs));
    assert(foundation_directly_subsumed_by(Foundation.Mltt, Foundation.Cic));
    assert(lifecycle_rank(Lifecycle.Theorem("v1")) > lifecycle_rank(Lifecycle.Definition));
    assert_eq(anti_pattern_code_str(AntiPatternCode.CapabilityEscalation), "ATS-V-AP-001");
    print("architecture invariants ok\n");
}
```

## Module declarations, attribute syntax, and coverage

### Enforcement scope

- **Standard-library coverage gate:** `@arch_module(...)` attestation
  coverage across `core/` is complete — every `.vr` file carrying a
  `module core;` or `module core.<path>;` file header declares a
  single valid parsed `@arch_module(...)` module boundary, enforced
  continuously by the cross-side alignment test
  `pin_universal_arch_module_coverage_in_core` in
  `crates/verum_kernel/tests/k_arch_v_alignment.rs`.
- **What is excluded or rejected:** files without a `module core...;`
  header are not checked by that stdlib coverage gate. Comments
  mentioning `@arch_module`, attributes placed on functions, and
  attributes placed on inline child modules do not count as file-level
  declarations. Repeated `@arch_module(...)` attributes on the same
  module boundary or repeated field names within one attribute are
  rejected as duplicate declarations.
- **Unannotated user modules:** during compilation, modules without an
  `@arch_module(...)` declaration receive
  `shape_default_for_unannotated()` and pass checks vacuously in soft
  mode (`strict: false`).
- **Scope of the check:** the coverage gate validates attribute
  presence and argument syntax; it does not establish functional
  correctness or completeness of a module's architectural analysis.

### Attribute argument syntax (`:` vs `=`)

The canonical `@arch_module(...)` syntax uses colon-separated named
arguments (`field: value`):

```verum
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum: MsfsStratum.LFnd,
    lifecycle: Lifecycle.Definition
)
module core.architecture.types;
```

The kernel attribute parser (`crates/verum_kernel/src/arch_parse.rs`)
also accepts equals-separated named arguments (`field = value`), such
as:

```verum
@arch_module(lifecycle = Lifecycle.Definition)
module core.sys.windows.winerror;
```

Both forms map to the same 13-field parser dispatch. Positional
arguments without a field name are always rejected with
`ArchParseError.InvalidValue`.

### Authored intent and `Lifecycle.Definition`

`Lifecycle.Definition` identifies a definition rather than a proved
theorem. Do not add theorem labels, preserved invariants, or proof
witnesses solely to satisfy coverage. Add only the constraints and
evidence the module actually supplies. In particular, an omitted
`requires` or `exposes` field records `false` in
`ModuleShape.capability_fields` (`CapabilityFieldPresence`) and imposes
no authored constraint, whereas an explicitly empty list (`requires: []`)
records `true` and constrains that surface to be empty.

A declaration must still be interpreted alongside the compiler's
resolved operations, available analysis inputs, and any independently
checked evidence. See
[inferred and pinned architecture](../architecture-types/ats-v2-direction.md)
for the separate roles of declarations, inferred dependencies, and
proof obligations.

## Module roster

| File | Role |
| --- | --- |
| `types.vr` | Canonical primitives (`Capability`, `Boundary`, `Lifecycle`, `Foundation`, `Tier`, `MsfsStratum`, `VerifyStrategy`, `CveClosure`, `CveAxisMode`, `ModuleShape`, `CapabilityFieldPresence`, `CapabilitySchema`, `ShapeDeclarations`), `capability_*` smart constructors, CVE specification types, and pure helpers |
| `parse.vr` | `@arch_module(...)` parse error type (`ArchParseError`) and the 13-field canonical roster (`arch_module_canonical_fields`) |
| `capability_ontology.vr` | Custom capability registry (`CapabilityRegistration`, `ATS_V_CANONICAL_CAPABILITIES`) |
| `anti_patterns.vr` | 46-pattern catalog (`AntiPatternCode`, `AntiPatternViolation`, `Severity`, `DiagnosticContext`), pure roster helpers, and kernel-discharge bridges |
| `mtac.vr` | Modal-Temporal Architectural Calculus (`TimePoint`, `Decision`, `DecisionOption`, `Observer`, `ArchProposition`, `ModalAssertion`, `ArchEvolution`, `ComplexityClass`, `Reversibility`, `CounterfactualPair`, `AdjunctionWitness`) |
| `counterfactual.vr` | Non-destructive counterfactual reasoning (`ArchMetric`, `MetricValue`, `InvariantStatus`, `MetricComparison`, `InvariantEvaluation`, `CounterfactualReport`) |
| `adjunction.vr` | Refactoring adjunction analyzer (`CanonicalAdjunction`, `RefactoringDirection`, `Refactoring`, `AdjunctionVerdict`, `PreservedCoverage`, `GainedCoverage`, `AdjunctionAnalysis`, `RefactoringChain`, `ChainAnalysis`) |
| `yoneda.vr` | Yoneda-equivalence checker (`ShapeObservation`, `AgreementStatus`, `ObserverAgreement`, `YonedaVerdict`) |
| `composition.vr` | Typed `A ⊗ B` composition (`CompositionResult`) and associativity bridge |
| `corpus.vr` | Cross-cog invariants (`CorpusInvariant`, `CorpusViolation`, `CorpusReport`) |
| `phase.vr` | Compilation-phase orchestrator surface (`ModuleArchResult`, `ArchPhaseReport`, `CompositionStep`, `CompositionVerificationReport`) |
| `mod.vr` | Umbrella module root and re-exports |

## Canonical `@arch_module` fields and parser errors (`parse.vr`)

`arch_module_canonical_fields()` returns the exact 13 field names
accepted inside `@arch_module(...)`, pinned by
`arch_module_field_count_invariant()`.

| Field | Accepted value shape | Meaning |
| --- | --- | --- |
| `exposes` | `List<Capability>` | Capabilities surfaced externally by the module |
| `requires` | `List<Capability>` | Capabilities required from peer modules |
| `preserves` | `List<BoundaryInvariant>` | Boundary invariants honoured across internal calls |
| `consumes` | `List<Text>` | Linear/affine resource budgets in `<resource_kind>/<positive_int> <unit>` format (`bytes`, `ops`, `ms`, or `ns`) |
| `at_tier` | `Tier` | Allowed execution tier (`Interp`, `Aot`, `Gpu`, `Check`, or `MultiTier([...])`) |
| `foundation` | `Foundation` | Meta-theoretic foundation profile (defaults to `Foundation.ZfcTwoInacc`) |
| `stratum` | `MsfsStratum` | Position in the MSFS moduli space (defaults to `MsfsStratum.LFnd`; `LAbs` is forbidden) |
| `lifecycle` | `Lifecycle` | Epistemic maturation stage |
| `cve_closure_C` | `Text` | Constructive witness path (K/C axis of `CveClosure`) |
| `cve_closure_V_strategy` | `VerifyStrategy` | Verification ladder step (V axis of `CveClosure`) |
| `cve_closure_E` | `Text` | Executable entry point or audit command (E axis of `CveClosure`) |
| `composes_with` | `List<Text>` | Peer module paths composed with this cog |
| `strict` | `Bool` | Strict-mode toggle (`true` turns missing CVE closure and soft warnings into hard errors) |

### `ArchParseError`

`core.architecture.parse` exposes the five-variant `ArchParseError`
enum — implementing `Display`, `Debug`, `PartialEq`, and `Eq` —
together with `arch_parse_error_tag(e: ArchParseError) -> Text`:

| Variant | `arch_parse_error_tag` | When raised |
| --- | --- | --- |
| `UnknownField { name: Text, suggestion: Maybe<Text> }` | `"unknown_field"` | Field name is outside the 13-field roster (includes near-miss spelling suggestion when available) |
| `InvalidValue { field: Text, expected: Text }` | `"invalid_value"` | Argument value has the wrong AST shape or was passed positionally |
| `MissingRequired { field: Text }` | `"missing_required"` | A required field was omitted in strict mode |
| `UnknownVariant { kind: Text, value: Text }` | `"unknown_variant"` | Unrecognised variant name for `ResourceTag`, `ExecTarget`, `PrivilegeRealm`, `Tier`, etc. |
| `NotAnArchModuleAttribute` | `"not_an_arch_module_attribute"` | Expression passed to the parser is not an `@arch_module(...)` call |

On the kernel side (`crates/verum_kernel/src/arch_parse.rs`), duplicate
`@arch_module` attributes or duplicate field names within a single
attribute are additionally rejected with a duplicate-declaration error.

## Canonical primitives and smart constructors (`types.vr`)

### Capabilities and tag families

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
    | CustomCapability(Text);
```

Supporting tag types:

- `ResourceTag`: `Database(Text)`, `File(Text)`, `Memory(Text)`, `Config(Text)`, `Logger`, `Random`, `CustomResource(Text)`.
- `ExecTarget`: `Ffi(Text, Text)`, `Syscall(Int)`, `Program(Text)`, `CustomTarget(Text)`.
- `PrivilegeRealm`: `Admin`, `Root`, `Audit`, `CustomRealm(Text)`.
- `TaskLifetime`: `ScopedToParent`, `Detached`, `Deadlined(Int)`.
- `ExpirationPolicy`: `AtUnixTime(Int)`, `AfterDuration(Int)` (milliseconds), `OnEvent(Text)`, with helpers `expiration_after_duration(d: &core.time.duration.Duration) -> ExpirationPolicy` and `expiration_at_seconds(unix_seconds: Int) -> ExpirationPolicy`.
- `PersistenceMedium`: `Disk(Text)`, `DatabaseMedium(Text)`, `DistributedLog(Text)`.
- `NetProtocol`: `Tcp`, `Udp`, `Unix`, `Tls`, `Quic`, `Http`, `Http2`, `Http3`, `Grpc`, `WebSocket`, `Mqtt`, `Amqp`.
- `NetDirection`: `Inbound`, `Outbound`, `Bidirectional`.
- `CapabilitySchema { description: Text, transfers_privilege: Bool, subsumed_by: List<Text> }` with conservative fallback `capability_schema_inferred_default()`.

#### `Capability` smart constructors (`capability_*`)

| Constructor | Signature | Equivalent `Capability` value |
| --- | --- | --- |
| `capability_time_bounded` | `fn(d: &core.time.duration.Duration) -> Capability` | `Capability.TimeBound(ExpirationPolicy.AfterDuration(d.as_millis()))` |
| `capability_spawn_structured` | `fn() -> Capability` | `Capability.Spawn(TaskLifetime.ScopedToParent)` |
| `capability_spawn_detached` | `fn() -> Capability` | `Capability.Spawn(TaskLifetime.Detached)` |
| `capability_spawn_deadlined` | `fn(d: &core.time.duration.Duration) -> Capability` | `Capability.Spawn(TaskLifetime.Deadlined(d.as_millis()))` |
| `capability_persist_database` | `fn(connection_tag: Text) -> Capability` | `Capability.Persist(PersistenceMedium.DatabaseMedium(connection_tag))` |
| `capability_persist_disk` | `fn(path: Text) -> Capability` | `Capability.Persist(PersistenceMedium.Disk(path))` |
| `capability_persist_log` | `fn(topic: Text) -> Capability` | `Capability.Persist(PersistenceMedium.DistributedLog(topic))` |
| `capability_http_inbound` | `fn() -> Capability` | `Capability.Network(NetProtocol.Http, NetDirection.Inbound)` |
| `capability_http2_inbound` | `fn() -> Capability` | `Capability.Network(NetProtocol.Http2, NetDirection.Inbound)` |
| `capability_http3_inbound` | `fn() -> Capability` | `Capability.Network(NetProtocol.Http3, NetDirection.Inbound)` |
| `capability_http_outbound` | `fn() -> Capability` | `Capability.Network(NetProtocol.Http, NetDirection.Outbound)` |
| `capability_grpc_inbound` | `fn() -> Capability` | `Capability.Network(NetProtocol.Grpc, NetDirection.Inbound)` |
| `capability_websocket_inbound` | `fn() -> Capability` | `Capability.Network(NetProtocol.WebSocket, NetDirection.Inbound)` |

### Boundaries, foundations, tiers, strata, and lifecycles

```verum
public type Boundary is {
    messages_in:        List<MessageType>,
    messages_out:       List<MessageType>,
    capability_handoff: List<Capability>,
    invariants:         List<BoundaryInvariant>,
    wire_encoding:      WireEncoding,
    physical_layer:     BoundaryPhysicalLayer,
};

public type Foundation is
    | ZfcTwoInacc
    | Hott
    | Cubical
    | Cic
    | Mltt
    | Eff
    | CustomFoundation(Text, Text);

public type Tier is
    | Interp
    | Aot
    | Gpu
    | Check
    | MultiTier(List<Tier>);

public type MsfsStratum is
    | LFnd
    | LCls
    | LClsTop
    | LAbs;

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

- **Boundary helper types:** `MessageType` (`TypedMessage(Text, Text)`, `CapabilityTransfer(Text)`, `ControlFrame(Text)`, `RawMessage`), `BoundaryInvariant` (`AllOrNothing`, `DeterministicSerialisation`, `AuthenticatedFirst`, `BackpressureHonoured`, `CustomInvariant(Text)`), `WireEncoding` (`VerumNative`, `ProtoBuf(Text)`, `JsonEncoding(Text)`, `MsgPack`, `RawBytes`), and `BoundaryPhysicalLayer` (`Intracrate`, `Intracess`, `Ipc`, `NetworkLayer`).
- **Foundation subsumption (`foundation_directly_subsumed_by`):** reflexive on all non-custom variants plus two canonical inclusions without a bridge — `Mltt` into `Cic` and `Hott` into `Cubical`. Cross-paradigm pairs (such as `ZfcTwoInacc` and `Hott`) require an explicit `@framework(bridge_corpus, ...)`. Tagging `Foundation.Hott` or `Foundation.Cubical` on code implemented in standard Verum (`ZfcTwoInacc`) triggers `FoundationForgery` (`ATS-V-AP-023`).
- **Tier compatibility (`tier_compatible_with`):** reflexive on `Interp`, `Aot`, and `Gpu`, and set-membership against `MultiTier`. `Tier.Check` (type-checking only) is incompatible with every executable tier.
- **Stratum admissibility (`stratum_is_admissible`):** `true` for `LFnd`, `LCls`, and `LClsTop`; `false` exclusively for `LAbs` (claiming `LAbs` triggers `ATS-V-AP-011`).
- **Lifecycle rank poset (`lifecycle_rank` and `lifecycle_cve_glyph`):**
  `Theorem` (rank 6, `"T"`) `>` `Definition` / `Conditional` (rank 5, `"D"` / `"C"`) `>` `Postulate` (rank 4, `"P"`) `>` `Plan` (rank 3, `"Plan"`) `>` `Hypothesis` (rank 2, `"H"`) `>` `Interpretation` (rank 1, `"I"`, rejected in mature corpora by `lifecycle_is_mature_corpus_forbidden`) `>` `Retracted` / `Obsolete` (rank 0, `"✗"` / `"O"`).
- **CVE closure (`VerifyStrategy`, `CveClosure`, `CveAxisMode`):** `VerifyStrategy` orders the nine strategies from `Runtime` (0) through `Static`, `Fast`, `Formal`, `Proof`, `Thorough`, `Reliable`, `Certified`, to `Synthesize` (8) via `verify_strategy_rank`. `cve_closure_degree(cve)` counts populated axes (`0..=3`), and `cve_closure_is_fully_closed(cve)` holds iff all three axes are set. `CveAxisMode` (`Positive`, `Partial`, `Absent`) and `seven_configurations_closure_witness(c, v, e)` map every triple in the 27-cell configuration space to its canonical productive lifecycle glyph (`"[T]"`, `"[C]"`, `"[H]"`, or `"[I]"`).

### `ModuleShape` and pure soundness pins

`ModuleShape` is the aggregate fingerprint built from `@arch_module(...)`
(`exposes`, `requires`, `capability_fields: CapabilityFieldPresence`,
`preserves`, `consumes`, `at_tier`, `foundation`, `stratum`,
`cve_closure`, `lifecycle`, `composes_with`, `strict`, and
`declarations: Maybe<ShapeDeclarations>`). Pure tag helpers
(`tier_tag`, `stratum_tag`, `foundation_tag`, `lifecycle_tag`,
`verify_strategy_tag`, `capability_tag`, `cve_axis_mode_tag`) and
decidable invariant pins (`lifecycle_rank_strict_order_holds`,
`stratum_l_abs_unique_inadmissible`, `foundation_canonical_inclusions_hold`,
`tier_check_runs_nothing`, `seven_configurations_closure_exhaustive`)
run directly in Verum without crossing into the kernel.

## CVE specification types (`types.vr`)

`core.architecture.types` operationalises the CVE architectural-law
primitives packaged optionally inside `ShapeDeclarations` (constructed
empty via `shape_declarations_empty()`).

| Type | Variants / Fields | Pure helpers & semantics |
| --- | --- | --- |
| `ExecutabilitySense` | `StructuralReadiness` \| `CurrentExecution` \| `PostFactumChronicle` | `executability_sense_tag`, `executability_sense_is_canonical_e`, `executability_sense_canonical_unique`. Only `StructuralReadiness` is the canonical content of the CVE-E axis. |
| `CognitiveSubstrate` | `AnalyticDecompositional` \| `HolisticRelational` \| `ActionCentric` \| `TraditionTransmitting` | `cognitive_substrate_tag`, `cognitive_substrate_default` (`AnalyticDecompositional`), `cognitive_substrate_default_is_analytic`. Strict-mode `[T]` cogs without explicit disclosure trigger `ATS-V-AP-038`. |
| `FormalAnchoring` | `CurryHowardLawvere` \| `AutomataTheory` \| `ControlTheory` \| `DistributedProtocols` \| `FunctionalSystems` \| `InstitutionalDesign` \| `CustomAnchoring(Text)` | `formal_anchoring_tag`, `formal_anchoring_default` (`CurryHowardLawvere`), `formal_anchoring_default_is_chl`. Non-CHL claims without anchoring trigger `ATS-V-AP-039`. |
| `CveThresholdK` | `FullWitness` \| `TypedSchema` \| `ReferenceImplBounded` | `cve_threshold_k_tag` — sufficient constructive-axis threshold |
| `CveThresholdV` | `FullFormalProof` \| `TypecheckPlusTests` \| `NamedCertification` | `cve_threshold_v_tag` — sufficient verification-axis threshold |
| `CveThresholdE` | `StructurallyReady` \| `DeployedInOneEnv` \| `FunctorialOnly` | `cve_threshold_e_tag` — sufficient structural-readiness threshold |
| `Purpose` | `{ role: Text, k_min: CveThresholdK, v_min: CveThresholdV, e_min: CveThresholdE }` | `purpose_default()`, `purpose_default_is_complete()`. Terminates strict audits once thresholds are met; omitting it in strict mode triggers `ATS-V-AP-037` (`BoundlessAudit`). |
| `DefectKind` | `FalseRejection` \| `FalseAcceptance` \| `InterLayerLeak` \| `OtherDefect(Text)` | `defect_kind_tag` |
| `Resolution` | `L4Revision` \| `L2Refinement` \| `OtherResolution(Text)` | `resolution_tag` (`L4Revision` modifies the architectural law; `L2Refinement` refines methodology) |
| `ArchitecturalDefect` | `{ short_name, arch_version, submitted_on, submitter, kind, witness_artefact, application_context, observed_result, expected_result, proposed_resolution }` | Structured provenance record for defects filed against the architecture itself |
| `FixpointClass` | `{ category: FixpointCategory, endomorphism_class: EndomorphismClass, theorem: FixpointTheorem }` | Universal-property fixed-point classifier with smart constructors `fixpoint_class_banach()`, `fixpoint_class_tarski()`, `fixpoint_class_adamek()`, `fixpoint_class_custom_fixpoint(citation)`, `fixpoint_class_tag`, `fixpoint_class_is_canonical`, `fixpoint_class_tags_distinct`, `fixpoint_class_canonical_triples` |
| `SelfReferenceWitness` | `{ operator: Text, fixed_point: Text, fixpoint_class: FixpointClass }` | Re-articulates self-referential module shapes as `(T_X, Fix(T_X))`; absence on self-referential shapes triggers `ATS-V-AP-040` (`SelfReferenceWithoutOperator`). Test placeholder: `self_reference_witness_unspecified()`. |

`FixpointCategory` has variants `CompleteMetricSpace`, `CompleteLattice`,
`CocompleteCategory`, and `CustomCategory(Text)`; `EndomorphismClass`
has `Contracting`, `Monotone`, `ContinuousFunctor`, and
`CustomEndomorphismClass(Text)`; `FixpointTheorem` has `Banach`,
`Tarski`, `Adamek`, and `Custom(Text)`.

## Custom capability ontology (`capability_ontology.vr`)

Every `Capability.CustomCapability(name)` used in an `@arch_module(...)`
declaration must appear in `ATS_V_CANONICAL_CAPABILITIES` (or a
corpus-extended registry). Unregistered custom names fail the
capability-ontology check so a cog cannot fabricate privileged tags
inline.

```verum
public type CapabilityRegistration is {
    name:                Text,
    description:         Text,
    transfers_privilege: Bool,
    deprecation:         Maybe<Text>,
};
```

### `ATS_V_CANONICAL_CAPABILITIES`

| `name` | `transfers_privilege` | Description |
| --- | --- | --- |
| `"logger"` | `false` | Structured logging sink for emitting log records |
| `"metrics"` | `false` | Metrics emitter for counters, gauges, and histograms |
| `"tracing"` | `false` | Distributed-tracing span emitter |
| `"config_read"` | `false` | Read-only access to the configuration store |
| `"config_admin"` | `true` | Admin-level configuration mutation |
| `"supervisor_spawn"` | `false` | Spawn a child task in a structured supervision tree |
| `"kernel_intrinsic"` | `true` | Invoke a kernel intrinsic via `@kernel_discharge` |

All canonical entries currently carry `deprecation: Maybe.None`.

## Anti-pattern roster (`anti_patterns.vr`)

`AntiPatternCode` enumerates 46 canonical anti-patterns across five
bands, each mapped to a stable `ATS-V-AP-NNN` code by
`anti_pattern_code_str` and a short identifier by `anti_pattern_name`.
`anti_pattern_full_roster()` returns all 46 entries (pinned by
`anti_pattern_roster_size_invariant()`), and
`anti_pattern_is_proof_honesty` identifies the proof-honesty band.

| Band | Codes | Representative patterns |
| --- | --- | --- |
| Capability & composition core | `ATS-V-AP-001`..`010` | `CapabilityEscalation`, `CapabilityLeak`, `DependencyCycle`, `TierMixing`, `FoundationDrift`, `RegisterMixing`, `TxStraddling`, `ResourceStraddling`, `LifecycleRegression`, `CveIncomplete` |
| Boundary, lifecycle & ontology extensions | `ATS-V-AP-011`..`026` | `AbsoluteBoundaryAttempt`, `InvariantViolation`, `DanglingMessageType`, `UnauthenticatedCrossing`, `DeterministicViolation`, `CapabilityDuplication`, `OrphanCapability`, `MissingHandoff`, `FoundationDowngrade`, `TimeBoundLeakage`, `PersistenceMismatch`, `CapabilityLaundering`, `FoundationForgery`, `TransitiveLifecycleRegression`, `DeclarationDrift`, `FoundationContentMismatch` |
| MTAC modal-temporal arms | `ATS-V-AP-027`..`032` | `TemporalInconsistency`, `CounterfactualBrittleness`, `MissedAdjoint`, `UniversalPropertyViolation`, `PhantomEvolution`, `YonedaInequivalentRefactor` |
| CVE articulation-hygiene band | `ATS-V-AP-033`..`040` | `RetractedCitationUse`, `HypothesisWithoutMaturationPlan`, `InterpretationInMatureCorpus`, `ObserverImpersonation`, `BoundlessAudit`, `ImplicitSubstrate`, `AnchoringOverextension`, `SelfReferenceWithoutOperator` |
| Proof-honesty & anti-reward-hacking band | `ATS-V-AP-041`..`046` | `VacuousContract`, `SilentAdmitLeak`, `BareBoolWitnessField`, `MissingNonVacuityWitness`, `UncertifiedBuiltinOrAxiom`, `MissingNegativeControl` |

Each `AntiPatternViolation` carries `code`, `severity: Severity`
(`Error`, `Warning`, or `Hint`, tagged by `severity_tag`), `summary`,
`human_message`, and `auto_fix_suggestion: Maybe<Text>`.
`DiagnosticContext` supplies `cog_name` and `parent_module: Maybe<Text>`
(default via `diagnostic_context_default()`).

## Modal-Temporal Architectural Calculus (`mtac.vr`)

MTAC models architecture as a functor from time, decisions, and
observers to module shapes using `TimePoint` (`Past(Int)`, `Now`,
`Future(Int)`, `Counterfactual(Text)`), `Decision` / `DecisionOption`,
`Observer` (`EndUser`, `PeerCog`, `Stakeholder`, `Auditor`, `Adversary`),
`ArchProposition` (`HasCapability(Text)`, `FoundationStable`,
`PublicApiUnchanged`, `CustomProposition(Text)`), `ModalAssertion`,
`ArchEvolution` (`ComplexityClass`, `Reversibility`),
`CounterfactualPair`, and `AdjunctionWitness`.

```verum
public type ModalAssertion is
    | Necessity(ArchProposition)
    | Possibility(ArchProposition)
    | Eventually(ArchProposition)
    | Always(ArchProposition)
    | Until(ArchProposition, ArchProposition)
    | CounterfactualImpl(ArchProposition, ArchProposition);
```

Pure helpers and soundness pins: `time_point_tag`,
`time_point_precedes` (non-linear lattice; distinct counterfactual
branches are incomparable), `decision_is_resolved`, `observer_tag`,
`observer_full_canonical_roster` (exact five-observer roster, pinned by
`observer_roster_size_invariant`), `modal_assertion_tag`,
`modal_is_temporal`, `modal_is_modal` (`modal_temporal_disjoint`),
`arch_proposition_tag`, `adjunction_witness_is_adjoint_of`
(`adjunction_mirror_symmetry`), and `time_counterfactual_branches_isolated`.

## Counterfactual reasoning (`counterfactual.vr`)

Non-destructive "what if" evaluation compares base and alternative
`ModuleShape` decisions across 11 baseline `ArchMetric` projections plus
`CustomMetric(Text)` (`MetricValue`: `IntegerMetric`, `FloatMetric`,
`CategoricalMetric`, `UnknownMetric`) and evaluates each stability
proposition to an `InvariantStatus` (`HoldsBoth`, `HoldsBaseOnly`,
`HoldsAltOnly`, `HoldsNeither`).

```verum
public type CounterfactualReport is {
    schema_version:         Int,
    pair_name:              Text,
    base_decision:          Text,
    alt_decision:           Text,
    metric_comparisons:     List<MetricComparison>,
    invariant_evaluations:  List<InvariantEvaluation>,
    overall_stable:         Bool,
    diverging_metric_count: Int,
};
```

Pure helpers and pins: `arch_metric_tag`, `metric_value_tag`,
`invariant_status_tag`, `invariant_status_is_stable`,
`report_overall_stable_predicate` (returns `true` iff
`invariant_evaluations` is non-empty and every entry is
`InvariantStatus.HoldsBoth`), `report_diverging_metric_count_predicate`,
`invariant_status_uniqueness_pin`, and `empty_invariants_unstable_pin`.

## Adjunction analyzer (`adjunction.vr`)

Models refactorings as adjoint functor pairs `F: Old → New ⊣ G: New → Old`
across four canonical recognisers (`InlineExtract`, `SpecialiseGeneralise`,
`DecomposeCompose`, `StrengthenWeaken`) plus `CustomAdjunction(Text)`
with `RefactoringDirection` (`Forward` or `Backward`). Analysis returns
an `AdjunctionAnalysis` carrying `PreservedCoverage`, `GainedCoverage`,
and `AdjunctionVerdict` (`Accepted`, `BrokenAdjointPair`,
`PreservationFailure`, `GainClaimFailure`). Sequential chains compose
via `RefactoringChain` and `ChainAnalysis`; empty chains are rejected
by `chain_acceptance_predicate` (pinned by `empty_chain_rejected_pin`
and `verdict_acceptance_uniqueness_pin`). Pure helpers:
`canonical_adjunction_tag`, `refactoring_direction_tag`,
`adjunction_verdict_tag`, `adjunction_verdict_is_accepted`,
`all_preservation_holds`, and `all_gain_holds`.

## Yoneda-equivalence checker (`yoneda.vr`)

`YonedaVerdict` aggregates `ObserverAgreement` records
(`AgreementStatus`: `Agree` or `Disagree`) comparing `ShapeObservation`
projections (`EndUserView`, `PeerCogView`, `StakeholderView`,
`AuditorView`, `AdversaryView`) across the canonical five-observer
roster:

```verum
public type YonedaVerdict is {
    schema_version:     Int,
    agreements:         List<ObserverAgreement>,
    equivalent:         Bool,
    disagreement_count: Int,
};
```

`yoneda_verdict_equivalent_predicate` returns `true` iff `agreements`
is non-empty and `all_agreements_agree` holds; `count_disagreements`
tallies `Disagree` entries, and the kernel bridge
`kernel_arch_yoneda_canonical_roster_complete` requires the full
five-observer roster to be present. Supporting helpers and pins:
`observation_observer_tag`, `agreement_status_tag`,
`empty_agreements_not_equivalent_pin`, and
`agreement_status_disjoint_pin`.

## Composition (`composition.vr`)

Typed `A ⊗ B` composition returns `CompositionResult`
(`Composed(ModuleShape)` or `Rejected(List<AntiPatternViolation>)`)
with helpers `composition_result_is_composed`, `composition_result_tag`,
and `composition_result_violation_count`. Well-formed composition checks
capability flow (`B.requires ⊆ A.exposes`), foundation compatibility,
tier compatibility, stratum admissibility (no `LAbs`), and acyclicity;
associativity `(A ⊗ B) ⊗ C ≡ A ⊗ (B ⊗ C)` is backed by
`kernel_arch_composition_associative`.

## Corpus invariants (`corpus.vr`)

Cross-cog verification checks four canonical `CorpusInvariant` rules
across the mounted dependency graph (returned by
`corpus_invariant_full_list`, pinned by
`corpus_invariant_roster_size_invariant`):

- `NoCircularDependencies` (`"no_circular_dependencies"`) — composition graph is acyclic across all cogs.
- `FoundationConsistency` (`"foundation_consistency"`) — cogs share a foundation or declare an explicit `@framework(bridge_corpus, ...)`.
- `NoLAbsClaim` (`"no_l_abs_claim"`) — no cog declares `MsfsStratum.LAbs`.
- `CapabilityClosure` (`"capability_closure"`) — every required capability is exposed by a producer cog or registered with `transfers_privilege: true` in `capability_ontology`.

`CorpusReport` aggregates `total_cogs` and `violations: List<CorpusViolation>`
with helpers `corpus_invariant_tag`, `corpus_invariant_name`,
`corpus_report_empty()`, and `corpus_report_is_load_bearing`.

## Phase orchestrator (`phase.vr`)

`core.architecture.phase` mirrors the kernel phase driver in
`crates/verum_kernel/src/arch_phase.rs` (wired into the compiler
pipeline between type inference and VBC codegen in
`crates/verum_compiler/src/pipeline/ats_v_phase.rs`). The phase walks
every module without early exit so all parse errors and anti-pattern
violations surface in one pass.

Exposes `ModuleArchResult`, `ArchPhaseReport`, `CompositionStep`,
`CompositionVerificationReport`, and pure helpers
`module_arch_result_is_load_bearing`, `arch_phase_report_empty`,
`arch_phase_report_is_load_bearing`, `arch_phase_report_total_violations`,
`arch_phase_report_total_parse_errors`, `arch_phase_report_annotated_count`,
and `composition_verification_is_load_bearing`.

## Kernel-discharge bridges (`@kernel_discharge`)

Every non-decidable architectural check in `core.architecture` is
declared as a `@framework(ats_v, ...)` axiom carrying a
`@kernel_discharge("<intrinsic>")` annotation that routes directly to
the proof kernel:

| Submodule | `@kernel_discharge` axioms | Discharged concern |
| --- | --- | --- |
| `anti_patterns.vr` (base core) | `kernel_arch_capability_discipline`, `kernel_arch_boundary_check`, `kernel_arch_composition_check`, `kernel_arch_lifecycle_check`, `kernel_arch_foundation_consistency`, `kernel_arch_anti_pattern_check`, `kernel_arch_cve_closure`, `kernel_arch_soundness_v0` | Core capability, boundary, composition, lifecycle, foundation, CVE closure, full 46-pattern dispatch, and end-to-end soundness witness |
| `anti_patterns.vr` (hardening closures) | `kernel_arch_capability_ontology_check`, `kernel_arch_yoneda_canonical_roster_complete`, `kernel_arch_theorem_cve_required`, `kernel_arch_consumes_format_check` | Registered custom-capability validation, full five-observer Yoneda completeness, unconditional CVE closure for `Lifecycle.Theorem`, and `consumes` resource-grammar validation |
| `anti_patterns.vr` (CVE articulation hygiene) | `kernel_arch_retracted_citation_check`, `kernel_arch_hypothesis_plan_check`, `kernel_arch_interpretation_in_mature_check`, `kernel_arch_observer_impersonation_check`, `kernel_arch_boundless_audit_check`, `kernel_arch_implicit_substrate_check`, `kernel_arch_anchoring_overextension_check`, `kernel_arch_self_reference_check` | Per-pattern discharge for `ATS-V-AP-033` through `ATS-V-AP-040` |
| `mtac.vr` | `kernel_arch_mtac_calculus` | Modal-temporal structural invariants and `ATS-V-AP-027`..`032` |
| `counterfactual.vr` | `kernel_arch_counterfactual_engine` | Non-destructive counterfactual metric and invariant engine |
| `adjunction.vr` | `kernel_arch_adjunction_analyzer` | Adjoint refactoring classification and chain analysis |
| `yoneda.vr` | `kernel_arch_yoneda_equivalence` | Five-observer Yoneda-equivalence checker |
| `composition.vr` | `kernel_arch_composition_engine`, `kernel_arch_composition_associative` | `A ⊗ B` well-formedness and associativity pin |
| `corpus.vr` | `kernel_arch_corpus_verify` | Cross-cog corpus invariant walker (`verify_corpus`) |
| `phase.vr` | `kernel_arch_phase_orchestrator` | Compiler ATS-V phase driver (`run_arch_phase`) |

## Cross-side alignment

The kernel-side primitives live in `crates/verum_kernel/src/arch*.rs`,
and `crates/verum_kernel/tests/k_arch_v_alignment.rs` pins both sides
together so any variant, field, tag, or helper drift fails CI before
merge. This follows the same single-source-of-truth discipline as
`crates/verum_common/src/well_known_types.rs` and
`core/base/primitives.vr`.

## Status

| File | Status | Conformance suite |
| --- | --- | --- |
| `mod.vr` | **partial** | — (umbrella re-exports of verified submodules) |
| `types.vr` | **partial** | [core-tests/architecture/types](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/types) |
| `anti_patterns.vr` | **partial** | [core-tests/architecture/anti_patterns](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/anti_patterns) |
| `mtac.vr` | **partial** | [core-tests/architecture/mtac](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/mtac) |
| `counterfactual.vr` | **partial** | [core-tests/architecture/counterfactual](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/counterfactual) |
| `adjunction.vr` | **partial** | [core-tests/architecture/adjunction](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/adjunction) |
| `yoneda.vr` | **partial** | [core-tests/architecture/yoneda](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/yoneda) |
| `capability_ontology.vr` | **partial** | [core-tests/architecture/capability_ontology](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/capability_ontology) |
| `composition.vr` | **partial** | [core-tests/architecture/composition](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/composition) |
| `corpus.vr` | **partial** | [core-tests/architecture/corpus](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/corpus) |
| `phase.vr` | **partial** | [core-tests/architecture/phase](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/phase) |
| `parse.vr` | **partial** | [core-tests/architecture/parse](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/parse) |

## See also

- [Inferred and pinned architecture](../architecture-types/ats-v2-direction.md) — separate roles of authored declarations, inferred dependencies, and proof obligations.
- [Stdlib → proof](./proof.md) — proof-kernel discharge and certificates.
- [Stdlib → math](./math.md) — MSFS strata and framework registries referenced by `@arch_module`.
- [Stdlib → action](./action.md) — DC-side enactments and coherence verification.
