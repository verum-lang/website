---
sidebar_position: 92
title: "Cross-side alignment — kernel ↔ Verum pin tests"
description: "How the Verum-side `core.architecture.*` declarations stay aligned with the Rust-side `verum_kernel::arch*` enums, structs, and helpers. Pin discipline, drift detection, and the full bidirectional inventory."
slug: /docs/architecture-types/cross-side-pin
---

# Cross-side alignment — kernel ↔ Verum pin tests

ATS-V splits its implementation across two sides:

- The **Verum side** (`core/architecture/*.vr`) is the surface
  cogs see when they write `@arch_module(...)` and pure-data
  analysis helpers: types, variants, helper functions, and
  `@kernel_discharge(...)` axioms.
- The **kernel side** (`crates/verum_kernel/src/arch*.rs`) is
  the Rust implementation that parses `@arch_module(...)`, builds
  `Shape`s, runs the 46-pattern catalog (`AP-001`..`AP-046`), and
  discharges architectural invariants through intrinsics.

Both sides must agree. The parser accepts the variant string
`"Check"` to build `verum_kernel::arch::Tier::Check`; if the Verum-side type were
named `Tier.TierCheck`, no cog could produce a parseable
declaration. The cross-side pin test suite eliminates this
category of silent drift.

## 1. What stays in sync

The pin discipline covers **every shared variant, every variant
tag, every pinned helper function, every roster size, and every
stable RFC code** for the architectural type system. See §10 for
the full bidirectional inventory across all `core/architecture/*.vr`
and `crates/verum_kernel/src/arch*.rs` modules.

### 1.1 Capability/boundary primitives

| Element | Verum side | Kernel side | Shape / variants |
|---|---|---|---|
| `Capability` | `core.architecture.types.Capability` | `verum_kernel::arch::Capability` | 9 |
| `ResourceTag` | `core.architecture.types.ResourceTag` | `verum_kernel::arch::ResourceTag` | 7 |
| `ExecTarget` | `core.architecture.types.ExecTarget` | `verum_kernel::arch::ExecTarget` | 4 |
| `PrivilegeRealm` | `core.architecture.types.PrivilegeRealm` | `verum_kernel::arch::PrivilegeRealm` | 4 |
| `TaskLifetime` | `core.architecture.types.TaskLifetime` | `verum_kernel::arch::TaskLifetime` | 3 |
| `ExpirationPolicy` | `core.architecture.types.ExpirationPolicy` | `verum_kernel::arch::ExpirationPolicy` | 3 |
| `PersistenceMedium` | `core.architecture.types.PersistenceMedium` | `verum_kernel::arch::PersistenceMedium` | 3 |
| `NetProtocol` | `core.architecture.types.NetProtocol` | `verum_kernel::arch::NetProtocol` | 12 |
| `NetDirection` | `core.architecture.types.NetDirection` | `verum_kernel::arch::NetDirection` | 3 |
| `Boundary` (record) | `core.architecture.types.Boundary` | `verum_kernel::arch::Boundary` | 6 fields |
| `MessageType` | `core.architecture.types.MessageType` | `verum_kernel::arch::MessageType` | 4 |
| `BoundaryInvariant` | `core.architecture.types.BoundaryInvariant` | `verum_kernel::arch::BoundaryInvariant` | 5 |
| `WireEncoding` | `core.architecture.types.WireEncoding` | `verum_kernel::arch::WireEncoding` | 5 |
| `BoundaryPhysicalLayer` | `core.architecture.types.BoundaryPhysicalLayer` | `verum_kernel::arch::BoundaryPhysicalLayer` | 4 |
| `CapabilitySchema` | `core.architecture.types.CapabilitySchema` | `verum_kernel::arch::CapabilitySchema` | 3 fields |

### 1.2 Lifecycle / foundation / tier / stratum

| Element | Verum side | Kernel side | Variants |
|---|---|---|---|
| `Lifecycle` | `core.architecture.types.Lifecycle` | `verum_kernel::arch::Lifecycle` | 9 (7 canonical + 2 legacy) |
| `ConfidenceLevel` | `core.architecture.types.ConfidenceLevel` | `verum_kernel::arch::ConfidenceLevel` | 3 |
| `Foundation` | `core.architecture.types.Foundation` | `verum_kernel::arch::Foundation` | 7 |
| `Tier` | `core.architecture.types.Tier` | `verum_kernel::arch::Tier` | 5 |
| `MsfsStratum` | `core.architecture.types.MsfsStratum` | `verum_kernel::arch::MsfsStratum` | 4 |
| `VerifyStrategy` | `core.architecture.types.VerifyStrategy` | `verum_kernel::arch::VerifyStrategy` | 9 |

### 1.3 CVE primitives (Constructive / Verifiable / Executable)

| Element | Verum side | Kernel side | Shape / variants |
|---|---|---|---|
| `Purpose` (record) | `core.architecture.types.Purpose` | `verum_kernel::arch::Purpose` | 4 fields (`role`, `k_min`, `v_min`, `e_min`) |
| `ShapeDeclarations` | `core.architecture.types.ShapeDeclarations` | `verum_kernel::arch::ShapeDeclarations` | 5 fields |
| `CapabilityFieldPresence` | `core.architecture.types.CapabilityFieldPresence` | `verum_kernel::arch::CapabilityFieldPresence` | 2 fields (`requires`, `exposes`) |
| `ModuleShape` / `Shape` | `core.architecture.types.ModuleShape` | `verum_kernel::arch::Shape` | 13 fields |
| `ExecutabilitySense` | `core.architecture.types.ExecutabilitySense` | `verum_kernel::arch::ExecutabilitySense` | 3 |
| `CognitiveSubstrate` | `core.architecture.types.CognitiveSubstrate` | `verum_kernel::arch::CognitiveSubstrate` | 4 |
| `FormalAnchoring` | `core.architecture.types.FormalAnchoring` | `verum_kernel::arch::FormalAnchoring` | 7 |
| `CveThresholdK` | `core.architecture.types.CveThresholdK` | `verum_kernel::arch::CveThresholdK` | 3 |
| `CveThresholdV` | `core.architecture.types.CveThresholdV` | `verum_kernel::arch::CveThresholdV` | 3 |
| `CveThresholdE` | `core.architecture.types.CveThresholdE` | `verum_kernel::arch::CveThresholdE` | 3 |
| `CveAxisMode` | `core.architecture.types.CveAxisMode` | `verum_kernel::arch::CveAxisMode` | 3 |
| `CveClosure` (record) | `core.architecture.types.CveClosure` | `verum_kernel::arch::CveClosure` | 3 fields |
| `SelfReferenceWitness` | `core.architecture.types.SelfReferenceWitness` | `verum_kernel::arch::SelfReferenceWitness` | 3 fields |
| `FixpointClass` | `core.architecture.types.FixpointClass` | `verum_kernel::arch::FixpointClass` | 3 fields |
| `FixpointCategory` | `core.architecture.types.FixpointCategory` | `verum_kernel::arch::FixpointCategory` | 4 |
| `EndomorphismClass` | `core.architecture.types.EndomorphismClass` | `verum_kernel::arch::EndomorphismClass` | 4 |
| `FixpointTheorem` | `core.architecture.types.FixpointTheorem` | `verum_kernel::arch::FixpointTheorem` | 4 |

### 1.4 Defect taxonomy

| Element | Verum side | Kernel side | Shape / variants |
|---|---|---|---|
| `ArchitecturalDefect` | `core.architecture.types.ArchitecturalDefect` | `verum_kernel::arch::ArchitecturalDefect` | 10 fields |
| `DefectKind` | `core.architecture.types.DefectKind` | `verum_kernel::arch::DefectKind` | 4 |
| `Resolution` | `core.architecture.types.Resolution` | `verum_kernel::arch::Resolution` | 3 |
| `AntiPatternCode` | `core.architecture.anti_patterns.AntiPatternCode` | `verum_kernel::arch_anti_pattern::AntiPatternCode` | 46 |
| `AntiPatternViolation` | `core.architecture.anti_patterns.AntiPatternViolation` | `verum_kernel::arch_anti_pattern::AntiPatternViolation` | 5 fields |
| `Severity` | `core.architecture.anti_patterns.Severity` | `verum_kernel::arch_anti_pattern::Severity` | 3 |
| `DiagnosticContext` | `core.architecture.anti_patterns.DiagnosticContext` | `verum_kernel::arch_anti_pattern::DiagnosticContext` | record (Verum summary mirror / full kernel context) |

### 1.5 Corpus-level

| Element | Verum side | Kernel side | Shape / variants |
|---|---|---|---|
| `CorpusInvariant` | `core.architecture.corpus.CorpusInvariant` | `verum_kernel::arch_corpus::CorpusInvariant` | 4 |
| `CorpusViolation` | `core.architecture.corpus.CorpusViolation` | `verum_kernel::arch_corpus::CorpusViolation` | record |
| `CorpusReport` | `core.architecture.corpus.CorpusReport` | `verum_kernel::arch_corpus::CorpusReport` | record |

For attribute parsing, `core.architecture.parse.ArchParseError` mirrors
the 5 canonical Verum error variants (`UnknownField`, `InvalidValue`,
`MissingRequired`, `UnknownVariant`, `NotAnArchModuleAttribute`) and
implements `Display`, `Debug`, `PartialEq`, and `Eq`, while
`verum_kernel::arch_parse::ArchParseError` adds a 6th kernel-only
`DuplicateDeclaration` variant for repeated declarations or fields with
no implicit override precedence.

### 1.6 Helper-function alignment

The pin suite enforces that pinned kernel `tag()` / `code()` /
`rank()` / predicate methods have matching Verum-side `public fn`
helpers across `core/architecture/*.vr`:

- `tier_tag`, `tier_compatible_with`, `stratum_tag`, `stratum_is_admissible`
- `foundation_tag`, `foundation_directly_subsumed_by`
- `lifecycle_tag`, `lifecycle_rank`, `lifecycle_cve_glyph`,
  `lifecycle_is_mature_corpus_forbidden`
- `capability_tag`, `cve_closure_degree`, `cve_closure_is_fully_closed`,
  `verify_strategy_tag`, `verify_strategy_rank`
- `executability_sense_tag`, `executability_sense_is_canonical_e`,
  `executability_sense_canonical_unique`
- `cognitive_substrate_tag`, `cognitive_substrate_default`
- `formal_anchoring_tag`, `formal_anchoring_default`
- `cve_threshold_k_tag`, `cve_threshold_v_tag`, `cve_threshold_e_tag`,
  `purpose_default`, `shape_declarations_empty`
- `defect_kind_tag`, `resolution_tag`, `self_reference_witness_unspecified`
- `fixpoint_class_tag`, `fixpoint_class_is_canonical`,
  `fixpoint_class_banach`, `fixpoint_class_tarski`,
  `fixpoint_class_adamek`, `fixpoint_class_custom_fixpoint`,
  `fixpoint_class_tags_distinct`, `fixpoint_class_canonical_triples`
- `cve_axis_mode_tag`, `seven_configurations_closure_witness`,
  `seven_configurations_closure_exhaustive`
- `anti_pattern_code_str`, `anti_pattern_name`, `anti_pattern_full_roster`
- `corpus_invariant_full_list`, `corpus_invariant_roster_size_invariant`,
  `corpus_invariant_tag`
- `arch_module_canonical_fields`, `arch_module_field_count_invariant`
- `observer_full_canonical_roster`, `observer_roster_size_invariant`,
  `modal_is_temporal`, `modal_is_modal`
- 13 ergonomic capability constructors in `core/architecture/types.vr`
  (`capability_time_bounded`, `capability_spawn_structured`,
  `capability_spawn_detached`, `capability_spawn_deadlined`,
  `capability_persist_database`, `capability_persist_disk`,
  `capability_persist_log`, `capability_http_inbound`,
  `capability_http2_inbound`, `capability_http3_inbound`,
  `capability_http_outbound`, `capability_grpc_inbound`,
  `capability_websocket_inbound`)
- 2 ergonomic `ExpirationPolicy` constructors
  (`expiration_after_duration`, `expiration_at_seconds`)

## 2. The pin test contract

The cross-side pin suite lives at
`crates/verum_kernel/tests/k_arch_v_alignment.rs` (run via
`cargo test -p verum_kernel --test k_arch_v_alignment`) and
organises its invariants into nine structural bands:

| Band | Coverage |
|---|---|
| Variant & format alignment | Every shared enum's variant set and tag strings (`Tier`, `MsfsStratum`, `Foundation`, `Lifecycle`, `Capability`, `VerifyStrategy`, `AntiPatternCode`, CVE primitives, `FixpointClass`, `SelfReferenceWitness`, `ArchitecturalDefect`, `Observer`, `ModalAssertion`, `CveClosure`, `CapabilityFieldPresence`) |
| Roster & closure pins | Exact roster sizes (`AntiPatternCode` = 46, `Observer` = 5, `CorpusInvariant` = 4, `arch_module_canonical_fields` = 13) and exhaustive 27-cell `seven_configurations_closure_exhaustive` |
| Module & re-export presence | `composition.vr`, `corpus.vr`, `phase.vr`, `parse.vr`, and sibling re-exports in `core/architecture/mod.vr` |
| Helper, parser & check presence | `check_*` functions for all 46 anti-patterns, red-team checks & axioms, typed-attribute parsers, auxiliary attribute types, and operationalisation helpers for `counterfactual`, `adjunction`, and `yoneda` |
| Stdlib coverage & registry | `@arch_module(...)` coverage across `core/math/`, `core/verify/`, `core/proof/`, universal coverage across `core/`, and `frameworks/registry.vr` vs `frameworks/mod.vr` |
| Capability ontology & red-team data | Kernel `canonical_capability_registry()` (7 canonical tags) ↔ `capability_ontology.vr` and `PhaseInputs` propagation |
| Compiler pipeline & capability inference | `Session.arch_shape_registry`, cross-cog `PhaseInputs` slots, module-wide `@framework` citation aggregation, body-level capability-inference ontology and AST walkers |
| Transitive peer walker | `arch_transitive.rs` DFS walker, `PhaseInputs` propagation, `Session` resolvers, and depth-`≥ 2` liveness check |
| Public-file hygiene | `pin_no_internal_references_in_arch_vr` ensures `core/architecture/*.vr` contains no internal-spec path references |

**The three structural invariants:**

1. **Variant set equality.** For every pinned enum in §1, the set
   of variant tags produced by the kernel-side `tag()` / `code()` /
   `name()` methods equals the pinned canonical roster, and every
   corresponding variant token exists on the Verum side.
2. **Roster size pin.** Every full-roster helper
   (`observer_full_canonical_roster`, `anti_pattern_full_roster`,
   `corpus_invariant_full_list`, `arch_module_canonical_fields`,
   `seven_configurations_closure_exhaustive`) is pinned to its
   exact size or exhaustive domain. Extending a catalog requires
   updating the pin in the same change-set.
3. **Helper presence.** Every operationalisation helper must exist
   as `public fn <helper_name>` in `core/architecture/*.vr`, while
   the Rust type system enforces the kernel-side counterpart.

When CI runs the pin suite, drift in either direction fails with
a diagnostic naming the missing or mismatched element.

## 3. Why a real test rather than a comment

Comments asserting "cross-side alignment is pinned" without an
executable test create a *lying invariant*: the Verum-side
declaration can diverge silently from the kernel parser (for
example, declaring `| TierCheck` when `verum_kernel::arch_parse::parse_tier`
only accepts `"Check"`). `pin_tier_variants_aligned` explicitly
asserts both that `| Check` is present and that `| TierCheck` is
absent, turning the alignment rule into a build-enforced check
rather than prose.

## 4. Adding a new variant — the workflow

Adding a new architectural concept (a new `Capability` variant, a
new `Lifecycle` stage, or a new anti-pattern code) follows a
fixed-shape change-set:

1. **Update the kernel side first.** Add the Rust enum variant
   in `crates/verum_kernel/src/arch*.rs`, its `tag()` / `code()` /
   `name()` arm, and any `impl` method or `check_*` extensions.
2. **Update the Verum side.** Add the variant to the matching
   `core/architecture/*.vr` file, plus its `public fn` helper arm
   and re-export in `core/architecture/mod.vr` if applicable.
3. **Update the pin test.** Bump the expected roster size and add
   the new variant/tag/check to
   `crates/verum_kernel/tests/k_arch_v_alignment.rs`.
4. **Update the documentation.** Extend the relevant catalog page
   (anti-patterns, primitives, MTAC, CVE) to describe the new
   variant.

A change-set missing any of the code steps fails CI immediately.

## 5. Stdlib-discipline pins

In addition to kernel ↔ Verum surface alignment,
`k_arch_v_alignment.rs` enforces stdlib discipline invariants over
`core/`:

### `pin_math_cogs_have_arch_module`

Every `.vr` file directly under `core/math/` must carry an
`@arch_module(...)` self-attestation declaration (with a floor of
at least 60 files). Sub-directories (`frameworks/`, `foundations/`)
are checked by the universal coverage pin and registry pin.

### `pin_registry_covers_mod_mounts`

Every public `mount core.math.frameworks.X` target in
`core/math/frameworks/mod.vr` must be registered via
`registry_register(r, framework_record_new(...))` in
`core/math/frameworks/registry.vr`:

- All 15 canonical mount targets (`lurie_htt`, `schreiber_dcct`,
  `connes_reconstruction`, `petz_classification`, `arnold_catastrophe`,
  `baez_dolan`, `owl2_fs`, `diakrisis`, `diakrisis_biadjunction`,
  `diakrisis_stack_model`, `diakrisis_extensions`, `diakrisis_acts`,
  `bounded_arithmetic`, `registry`, `msfs`) appear in `mod.vr`.
- All 29 registered frameworks — 15 Standard tier (7 citation
  packages + 6 foundational implementations `zfc_two_inacc`, `hott`,
  `cubical`, `mltt`, `cic`, `eff` + `diakrisis` + `actic.raw`) plus
  14 VerifiedExtension entries (4 diakrisis extensions + 4 MSFS
  catalogues + 6 bounded-arithmetic entries) — appear in
  `registry.vr`.
- `populate_full_canonical` and `expected_full_canonical_count()`
  are exposed and match the exact literal registration count of 29.

### `pin_no_internal_references_in_arch_vr`

All twelve files under `core/architecture/*.vr` must contain no
internal specification path references, keeping the stdlib surface
self-contained.

### `pin_capability_ontology_aligned`

The kernel-static `verum_kernel::arch::canonical_capability_registry()`
returns the same 7 canonical capability tags (`logger`, `metrics`,
`tracing`, `config_read`, `config_admin`, `supervisor_spawn`,
`kernel_intrinsic`) declared in
`core/architecture/capability_ontology.vr`. Adding a new canonical
capability requires updating both sides and this pin together.

### `pin_phase_inputs_wires_red_team_data`

`verum_kernel::arch_phase::run_arch_phase_one_with` populates
`DiagnosticContext.capability_ontology_registry` from
`canonical_capability_registry()` by default, activating AT-1
custom-capability ontology checks in real compiler builds rather
than only in isolated unit tests.

### `pin_compiler_phase_wires_foreign_foundation_constructs`

`crates/verum_compiler/src/pipeline/ats_v_phase.rs` calls
`run_arch_phase_one_with` (not bare `run_arch_phase_one`) and
constructs `PhaseInputs` with `foreign_foundation_constructs`
extracted via `extract_foreign_foundation_constructs`, activating
`AP-026 FoundationContentMismatch` in real builds.

### `pin_verify_cogs_have_arch_module` / `pin_proof_cogs_have_arch_module`

Every `.vr` file directly under `core/verify/` and `core/proof/`
must carry an `@arch_module(...)` self-attestation declaration.

### `pin_universal_arch_module_coverage_in_core`

The `core/` standard library maintains **100% `@arch_module` coverage**
across all module-bearing `.vr` files: every `.vr` file recursively
under `core/` (excluding `target/`) that parses with a `module core...;`
header must carry valid module-boundary `@arch_module(...)` metadata
accepted by `verum_fast_parser::FastParser` and
`verum_kernel::arch_parse::declared_arch_shape_of_module`. This asserts
complete declaration coverage with zero unannotated module-bearing
files (not proof coverage or module conformance), backed by the
regression sanity floor in `k_arch_v_alignment.rs` (at least 1500
annotated cogs) against accidental directory deletion. Files without a
`module core...;` header are skipped automatically.

### `pin_counterfactual_helpers_present` / `pin_adjunction_helpers_present` / `pin_yoneda_helpers_present`

Three operationalisation pins assert that
`core/architecture/counterfactual.vr`, `adjunction.vr`, and
`yoneda.vr` ship their full `public fn` tag, predicate, and
soundness-pin helper surfaces.

## 6. Compiler-pipeline and capability-inference pins {#6-compiler-pipeline-and-capability-inference-pins}

Six pins lock the boundary between `verum_kernel` and
`verum_compiler` so cross-cog resolution and body-level capability
inference run in real compilations:

- **`pin_phase_inputs_cross_cog_fields_present`** — verifies that
  `PhaseInputs` exposes `composed_foundations`, `cited_lifecycles`,
  and `callee_tiers`, and that `run_arch_phase_one_with` propagates
  all three into `DiagnosticContext` (activating `AP-005`, `AP-009`,
  and `AP-004`).
- **`pin_compiler_session_arch_shape_registry_present`** — verifies
  that `verum_compiler::session::Session` exposes
  `arch_shape_registry`, `register_arch_shape`,
  `resolve_composed_foundations`, `resolve_cited_lifecycles`, and
  `resolve_callee_tiers`, and that `ats_v_phase.rs` calls them via
  `run_arch_phase_for_attrs_registry_aware`.
- **`pin_compiler_phase_aggregates_module_wide_framework_citations`**
  — verifies that `ats_v_phase.rs` walks `module.items` via
  `collect_module_wide_foreign_foundations(module)` so `AP-026` sees
  `@framework(...)` citations across the whole module body.
- **`pin_capability_inference_ontology_present`** — verifies that
  `verum_kernel::arch_capability_inference::ontology_size()` is at
  least 30 entries, canonical stdlib paths (such as
  `core.io.fs.read_file`, `core.net.http.get`, `core.shell.exec`)
  resolve via `lookup_capability`, and unknown paths return `None`.
- **`pin_phase_inputs_inferred_used_capabilities_present`** —
  verifies that `PhaseInputs.inferred_used_capabilities` propagates
  into `DiagnosticContext.inferred_used_capabilities` for `AP-001`.
- **`pin_compiler_phase_walks_body_for_capability_inference`** —
  verifies that `ats_v_phase.rs` wires both per-item walking
  (`infer_used_capabilities_in_item`) and row-based transitive
  module inference (`infer_module_summaries`, `extract_module_facts`,
  `walk_expr_for_facts`) through `lookup_capability`.

## 7. Transitive peer-walker pins {#7-transitive-peer-walker-pins}

The transitive multi-hop closure (`AP-019` + `AP-024`) has its own
four-pin band locking the kernel ↔ compiler boundary for cross-cog
DFS traversal.

The walker lives on the kernel side in
`crates/verum_kernel/src/arch_transitive.rs`. Two policy adapters
(`resolve_transitive_lifecycle_regressions`,
`resolve_transitive_foundation_downgrades`) compose against
`for_each_transitive_peer` and filter visits by `depth ≥ 2` —
direct one-hop checks are already handled by the standard
peer-resolution surface. The compiler's `Session` exposes
`resolve_transitive_lifecycle_regressions` and
`resolve_foundation_downgrades`, populating the matching
`PhaseInputs` fields (`transitive_lifecycle_regressions`,
`foundation_downgrades`) that propagate into `DiagnosticContext`.

### `pin_transitive_walker_present`

Asserts that `crates/verum_kernel/src/arch_transitive.rs` ships
the canonical surface:

- `pub fn for_each_transitive_peer`
- `pub fn resolve_transitive_lifecycle_regressions`
- `pub fn resolve_transitive_foundation_downgrades`
- `pub const MAX_TRANSITIVE_DEPTH`
- `pub struct PeerVisit`

`MAX_TRANSITIVE_DEPTH = 32` is the cycle-safe depth bound.

### `pin_phase_inputs_transitive_fields_present`

Asserts both that `PhaseInputs` exposes
`transitive_lifecycle_regressions` and `foundation_downgrades` and
that `run_arch_phase_one_with` propagates them into
`DiagnosticContext`.

### `pin_session_transitive_resolvers_present`

Asserts that `crates/verum_compiler/src/session.rs` exposes
`resolve_transitive_lifecycle_regressions` and
`resolve_foundation_downgrades` and that
`crates/verum_compiler/src/pipeline/ats_v_phase.rs` invokes them
and populates the corresponding `PhaseInputs` fields.

### `pin_transitive_resolver_correctness`

A functional liveness pin that constructs a three-cog registry
(theorem `start` → theorem `A` → hypothesis `B`), invokes
`resolve_transitive_lifecycle_regressions`, and asserts that
exactly one regression chain is reported with `intermediate = "A"`
and `terminal = "B"`. The direct edge `start → A` does not
regress; only the depth-2 chain through `A` to `B` violates.

Any additional multi-hop resolver in this band composes against
`for_each_transitive_peer` rather than duplicating DFS traversal
and cycle prevention.

## 8. Diagnostic-bundle integration

The `verum audit --arch-discharges` gate (also invoked by
`verum audit --bundle`, which emits run-bound execution
diagnostics with `l4_load_bearing: false`) iterates the static
`arch_intrinsics` list in `crates/verum_cli/src/commands/audit.rs`.
`pin_audit_bundle_walks_all_ats_v_intrinsics` pins all **20**
entries walked by `audit.rs`:

- **Base (8):** `kernel_arch_capability_discipline`,
  `kernel_arch_boundary_check`, `kernel_arch_composition_check`,
  `kernel_arch_lifecycle_check`, `kernel_arch_foundation_consistency`,
  `kernel_arch_anti_pattern_check`, `kernel_arch_cve_closure`,
  `kernel_arch_soundness_v0`
- **Surface (4):** `kernel_arch_mtac_calculus`,
  `kernel_arch_counterfactual_engine`,
  `kernel_arch_adjunction_analyzer`, `kernel_arch_yoneda_equivalence`
- **Operational engine (4):** `kernel_arch_composition_engine`,
  `kernel_arch_composition_associative`,
  `kernel_arch_corpus_verify`, `kernel_arch_phase_orchestrator`
- **Red-team closures (4):** `kernel_arch_capability_ontology_check`
  (AT-1), `kernel_arch_yoneda_canonical_roster_complete` (AT-3),
  `kernel_arch_theorem_cve_required` (AT-2),
  `kernel_arch_consumes_format_check` (AT-5)

In addition, `crates/verum_kernel/src/intrinsic_dispatch.rs` and
`core/architecture/anti_patterns.vr` register **8 CVE-AH
intrinsics** (`kernel_arch_retracted_citation_check`,
`kernel_arch_hypothesis_plan_check`,
`kernel_arch_interpretation_in_mature_check`,
`kernel_arch_observer_impersonation_check`,
`kernel_arch_boundless_audit_check`,
`kernel_arch_implicit_substrate_check`,
`kernel_arch_anchoring_overextension_check`,
`kernel_arch_self_reference_check`), for 28 `kernel_arch_*`
intrinsics total across the kernel dispatch table.

## 9. Cross-reference

- [Operationalisation surface](./operationalisation.md)
- [Adversarial threat modelling — closed attack vectors](./red-team.md)
- [Anti-pattern catalog overview](./anti-patterns/overview.md)

## 10. Full bidirectional inventory diff

The architectural-type ecosystem divides into three zones across
`core/architecture/*.vr` and `crates/verum_kernel/src/arch*.rs`.

### 10.1 Shared mirrored zone (84 types) {#10-1-shared-zone-47-types-alignment-pinned}

Both Rust (`pub enum` / `pub struct` in
`crates/verum_kernel/src/arch*.rs`) and Verum (`public type` in
`core/architecture/*.vr`) declarations exist for **84 types**
across ten paired modules:

| Paired module (`core/architecture/` ↔ `verum_kernel::`) | Count | Types |
|---|---|---|
| `types.vr` ↔ `arch.rs` | 41 | The capability/boundary, lifecycle/foundation/tier/stratum, CVE, fixpoint, defect, `CapabilityFieldPresence`, and `ModuleShape`/`Shape` primitives listed in §1.1–§1.4 |
| `anti_patterns.vr` ↔ `arch_anti_pattern.rs` | 4 | `AntiPatternCode`, `Severity`, `AntiPatternViolation`, `DiagnosticContext` |
| `corpus.vr` ↔ `arch_corpus.rs` | 3 | `CorpusInvariant`, `CorpusViolation`, `CorpusReport` |
| `composition.vr` ↔ `arch_composition.rs` | 1 | `CompositionResult` |
| `parse.vr` ↔ `arch_parse.rs` | 1 | `ArchParseError` (5 Verum variants implementing `Display`, `Debug`, `PartialEq`, `Eq`; kernel adds 6th `DuplicateDeclaration` variant) |
| `phase.vr` ↔ `arch_phase.rs` | 4 | `ModuleArchResult`, `ArchPhaseReport`, `CompositionStep`, `CompositionVerificationReport` |
| `mtac.vr` ↔ `arch_mtac.rs` | 11 | `TimePoint`, `DecisionOption`, `Decision`, `Observer`, `ArchProposition`, `ModalAssertion`, `ComplexityClass`, `Reversibility`, `ArchEvolution`, `CounterfactualPair`, `AdjunctionWitness` |
| `counterfactual.vr` ↔ `arch_counterfactual.rs` | 6 | `ArchMetric`, `MetricValue`, `InvariantStatus`, `MetricComparison`, `InvariantEvaluation`, `CounterfactualReport` |
| `adjunction.vr` ↔ `arch_adjunction.rs` | 9 | `CanonicalAdjunction`, `RefactoringDirection`, `Refactoring`, `AdjunctionVerdict`, `PreservedCoverage`, `GainedCoverage`, `AdjunctionAnalysis`, `RefactoringChain`, `ChainAnalysis` |
| `yoneda.vr` ↔ `arch_yoneda.rs` | 4 | `ShapeObservation`, `AgreementStatus`, `ObserverAgreement`, `YonedaVerdict` |

Core enums, roster sizes, and helper surfaces across these ten
modules are pinned by `crates/verum_kernel/tests/k_arch_v_alignment.rs`
and re-exported through `core/architecture/mod.vr`.

### 10.2 Kernel-only zone (24 types) — parser, phase, and solver internals {#10-2-kernel-only-zone-9-types-parser-internal-attributes}

These Rust types exist only on the kernel side because they are
**internal attribute representations, phase plumbing, probe
descriptors, row-inference state, or DFS walker state** that user
`.vr` code never constructs directly:

| File | Kernel-only types | Role |
|---|---|---|
| `arch.rs` | `LifecycleMeta`, `BridgeTier`, `DeterministicMarker`, `MtacDecisionAttr`, `MtacModality`, `ArchCorpusAttr` | Per-variant lifecycle metadata table and parsed `@bridge_tier(...)`, `@deterministic`, `@mtac_decision(...)`, and `@arch_corpus(...)` attribute payloads |
| `arch_anti_pattern.rs` | `AntiPatternBand`, `AntiPatternCodeMeta`, `ForbiddenCitation`, `ForbiddenRegisterKind`, `ShapeDelta` | Catalog band classification/metadata and internal defect inputs for `AP-006`, `AP-009`, `AP-024`, and `AP-025` |
| `arch_capability_inference.rs` | `OntologyEntry` | Static call-path → `Capability` ontology table entry for body-level inference |
| `arch_phase.rs` | `PhaseInputs` | Compiler-supplied inputs forwarded by `run_arch_phase_one_with` into `DiagnosticContext` |
| `arch_probe.rs` | `ProbeOutcome`, `AntiPatternProbe` | Synthetic liveness-probe harness types for anti-pattern self-testing |
| `arch_rows.rs` | `RowVar`, `AtomFact`, `Row`, `Summary`, `FnFacts`, `ModuleFacts`, `UnresolvedEdge`, `ModuleSummaries` | Row-polymorphic interprocedural capability-inference solver state |
| `arch_transitive.rs` | `PeerVisit` | Per-step visit record emitted by `for_each_transitive_peer` |

Keeping transient parser, phase, and solver internals on the kernel
side avoids committing user-facing `.vr` modules to unstable
compiler-internal layouts.

### 10.3 Verum-only zone (1 type) — capability ontology registry record {#10-3-verum-only-zone-37-types-analysis-libraries}

| Module | Verum-only type | Purpose |
|---|---|---|
| `core.architecture.capability_ontology` | `CapabilityRegistration` | Per-capability registry record (`name`, description, privilege flag, deprecation metadata) backing `ATS_V_CANONICAL_CAPABILITIES` for AT-1 closure |

On the kernel side, `verum_kernel::arch::canonical_capability_registry()`
exposes the canonical tag names directly as `Vec<String>`, and
`pin_capability_ontology_aligned` verifies exact tag-set equality
between both sides.

### 10.4 Reading the inventory

To audit alignment health for a given concept (for example,
`ResourceTag` or `CounterfactualReport`):

1. Locate the type in §1 or §10.1 to confirm its Verum-side module
   and kernel-side counterpart.
2. Open `crates/verum_kernel/tests/k_arch_v_alignment.rs` and look
   up the matching pin:
   - Variant-level pins (`pin_tier_variants_aligned`,
     `pin_lifecycle_variants_aligned`, `pin_capability_variants_aligned`,
     `pin_anti_pattern_code_count_canonical`,
     `pin_observer_canonical_roster_size_five`,
     `pin_modal_assertion_six_operators`, etc.).
   - Module/helper pins (`pin_composition_module_present`,
     `pin_corpus_module_present`, `pin_phase_module_present`,
     `pin_parse_module_present`, `pin_counterfactual_helpers_present`,
     `pin_adjunction_helpers_present`, `pin_yoneda_helpers_present`).
   - Re-export and stdlib-coverage pins
     (`pin_mod_re_exports_full_surface`,
     `pin_universal_arch_module_coverage_in_core`).
