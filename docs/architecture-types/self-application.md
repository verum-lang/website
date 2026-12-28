---
sidebar_position: 15
title: "Self-application — ATS-V annotated by ATS-V"
description: "ATS-V types itself. Every primitive of the architectural type system is declared in a Verum cog whose own ModuleShape is checked by the same architectural type checker."
slug: /docs/architecture-types/self-application
---

# Self-application — ATS-V annotated by ATS-V

A claim of soundness in a system that classifies others is stronger
when *the system survives its own classification*. An architectural
type system that cannot annotate its own primitives is weaker than
the artefacts it claims to govern.

ATS-V is **self-applicable**. Every primitive of the architectural
type system — `Capability`, `Boundary`, `Composition`, `Lifecycle`,
`Foundation`, `Tier`, `MsfsStratum`, and `CveClosure`, aggregated
into `ModuleShape` (mirroring kernel `verum_kernel::arch::Shape`) —
is declared in Verum modules whose own `@arch_module(...)` shapes are
checked by the same architectural type checker.

This page documents the self-application: which cog declares
ATS-V's types, what its shape claims, how the recursion is grounded
without circularity, and what `verum audit --arch-corpus` records.

## 1. The cog that declares ATS-V

ATS-V's primitives live in `core.architecture.types`. Its actual
`@arch_module(...)` declaration and mounts in `core/architecture/types.vr`:

```verum
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum: MsfsStratum.LFnd,
    lifecycle: Lifecycle.Definition
)
module core.architecture.types;

mount core.prelude.{Maybe, List, Text};
mount core.io.{File};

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

public type Boundary is {
    messages_in: List<MessageType>,
    messages_out: List<MessageType>,
    capability_handoff: List<Capability>,
    invariants: List<BoundaryInvariant>,
    wire_encoding: WireEncoding,
    physical_layer: BoundaryPhysicalLayer,
};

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

`core.architecture.types` — like the sibling modules under `core/architecture/`
(`mod`, `types`, `capability_ontology`, `mtac`, `counterfactual`,
`adjunction`, `yoneda`, `composition`, `corpus`, `phase`, `parse`) —
declares itself as `Lifecycle.Definition`, `Foundation.ZfcTwoInacc`, and
`MsfsStratum.LFnd` (`anti_patterns` writes `@arch_module(lifecycle = Lifecycle.Definition)`
and inherits the default `Foundation.ZfcTwoInacc` and `MsfsStratum.LFnd`
from `Shape::default_for_unannotated()`). That self-attestation
discipline extends across the entire standard library: **100%** of
module-bearing `.vr` files under `core/` carry `@arch_module(...)`
declarations, enforced structurally by
`pin_universal_arch_module_coverage_in_core` in
`crates/verum_kernel/tests/k_arch_v_alignment.rs`. The compiler checks
these claims against each module just as it checks any other annotated
cog.

## 2. The discipline — no privileged escape

There is **no privileged escape hatch**. The architectural type
checker that validates application code also validates
`core.architecture.types` and its sibling `core.architecture.*`
modules. Any shape violation in the standard library's ATS-V modules
surfaces through the same diagnostic pipeline as user code.

Three concrete consequences:

1. **Definition-level lifecycle honesty.** Because
   `core.architecture.types` defines types and pure-data helper
   functions rather than claiming a standalone theorem over an external
   proof body, it declares `Lifecycle.Definition` (`[D]`) — matching the
   CVE taxonomy where definitions are constructive and executable with
   trivial verification.
2. **Foundation consistency against mounts.** Its
   `Foundation.ZfcTwoInacc` declaration is checked against its mounted
   peer (`core.io`), which also occupies `ZfcTwoInacc`.
3. **Cross-cog graph discipline.** Downstream modules in
   `core.architecture` — including `anti_patterns`, `composition`,
   `corpus`, `phase`, `mtac`, `counterfactual`, `adjunction`, and
   `yoneda` — mount `core.architecture.types` cleanly without cycles
   (`AP-003`) or lifecycle regressions (`AP-009`).

## 3. Why self-application is more than aesthetics

A primitive that ATS-V itself requires but cannot express in its
own surface would signal an incomplete vocabulary. Self-application
tests that the canonical primitives are sufficient to describe ATS-V's
own modules.

Three concrete checks:

### 3.1 Test: can ATS-V express its own foundational character?

`core.architecture.types` declares `Foundation.ZfcTwoInacc` and
`MsfsStratum.LFnd`. No special-case foundation or stratum variant is
required to type ATS-V's own modules.

### 3.2 Test: can ATS-V express its own capability discipline?

`core.architecture.types` defines pure data types and total helper
functions (`tier_tag`, `tier_compatible_with`, `lifecycle_rank`,
`stratum_is_admissible`, `foundation_directly_subsumed_by`, and
soundness pins) without exposing or requiring ambient capabilities.
Omitting `exposes` and `requires` (defaulting to empty lists with
unauthored presence flags in `CapabilityFieldPresence`) expresses this
directly.

### 3.3 Test: can ATS-V express its own composition rules?

`core.architecture.types` mounts `core.io` and is
mounted by the other `core.architecture.*` submodules. The standard
acyclic composition graph, foundation compatibility, and lifecycle
ordering rules type these relationships without exemptions.

## 4. Grounding the recursion without circularity {#4-the-recursion-grounded-by-lifecycle-theorem}

Self-application would be circular if the checker's soundness depended
on executing the very Verum definitions being checked. The recursion
is grounded by two structural boundaries:

1. **`Lifecycle.Definition` avoids circular proof claims.**
   `core.architecture.types` declares `[D]` Definition rather than an
   ungrounded self-referential `[T]` Theorem. Its pure-data soundness
   pins (`lifecycle_rank_strict_order_holds`,
   `stratum_l_abs_unique_inadmissible`,
   `foundation_canonical_inclusions_hold`, `tier_check_runs_nothing`)
   are decidable total functions over those definitions.
2. **The trusted checker base is independent.** ATS-V's surface types
   live in Verum (`core/architecture/*.vr`), while the architectural
   parser, composition algebra, and anti-pattern checker are implemented
   in Rust in `crates/verum_kernel/src/arch*.rs`. The Rust kernel is
   independently auditable, and the Verum modules mirror its types.

The recursion is therefore one of *self-description* (ATS-V's surface
modules carry valid ATS-V annotations checked by the compiler) rather
than circular *bootstrapping* (the kernel does not rely on the Verum
mirror to validate itself).

## 5. The CVE seven-layer perspective

Self-application is a CVE-L6 question: *does the framework satisfy
C-V-E discipline when applied to itself?* See
[CVE — articulation hygiene](./cve/articulation-hygiene.md)
for the L6 register-prohibition rules.

For `core.architecture.types` at `[D]` Definition:

- **C (Constructive):** the primitives and pure-data helpers are
  realized directly as Verum types and functions.
- **V (Verifiable):** the module is checked by ATS-V during
  compilation and pinned against the Rust kernel by alignment tests.
- **E (Executable):** the types and pure-data helper functions compile
  and execute as standard Verum stdlib code.

## 6. The audit chronicle's record

`verum audit --arch-corpus` walks every annotated `.vr` file across the
project and `core/`, builds the global cross-cog mount graph, runs
`check_all_anti_patterns` per cog, and writes
`target/audit-reports/arch-corpus.json`. Each cog entry in `cogs`
carries the schema emitted by `audit_arch_corpus_with_format`:

```json
{
  "cog": "core.architecture.types",
  "foundation": "zfc_two_inacc",
  "stratum": "l_fnd",
  "lifecycle_tag": "definition",
  "mount_count": 2,
  "annotated_mount_count": 1,
  "violation_count": 0,
  "violations": []
}
```

The enclosing report records `schema_version`, `kernel_version`,
`discipline` (`"ats_v_arch_corpus"`), `load_bearing` (`true` iff
`total_violation_count == 0`), `annotated_cog_count`,
`total_violation_count`, `violations_by_code`, and `cogs`. The corpus
report treats `core.architecture.types` with the exact same schema and
violation checks as every other annotated cog — there is no special
exemption flag.

## 7. The kernel-side mirror

The Verum-side `core.architecture.*` modules mirror the Rust modules
under `crates/verum_kernel/src/arch*.rs` (`arch`, `arch_parse`,
`arch_anti_pattern`, `arch_composition`, `arch_corpus`, `arch_phase`,
`arch_mtac`, `arch_counterfactual`, `arch_adjunction`, `arch_yoneda`).
The cross-side alignment suite in
`crates/verum_kernel/tests/k_arch_v_alignment.rs` verifies variant
rosters, helper functions, capability ontology entries, and kernel
discharge axiom names across both sides.

The kernel side is the *trusted base* that performs architectural
checking; the Verum side is the *self-application surface* available to
Verum libraries and audit tooling. Any divergence between the two
surfaces as a failure in `k_arch_v_alignment`.

## 8. The final closure

Self-application closes the framework's discipline: every annotated
cog declares its `ModuleShape`, the kernel checks that shape against
the anti-pattern catalog, and violations surface as RFC-coded
diagnostics (`ATS-V-AP-NNN`). ATS-V includes its own standard-library
modules in that check rather than exempting them.

## 9. Cross-references

- [Architecture-as-Types overview](./index.md) — the framework
  applied to user code.
- [The eight architectural primitives](./primitives/overview.md)
  — the canonical set the self-application exercises.
- [CVE — articulation hygiene](./cve/articulation-hygiene.md) —
  the L6 register-prohibition discipline self-application
  satisfies.
- [Audit protocol](./audit-protocol.md) — the audit workflow and
  corpus reports.
