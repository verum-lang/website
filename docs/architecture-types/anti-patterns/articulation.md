---
sidebar_position: 3
title: "Boundary / lifecycle / capability ontology + CVE articulation-hygiene (AP-011..AP-026 + AP-033..AP-040)"
description: "Boundary, lifecycle, and capability ontology anti-patterns (AP-011..AP-026) plus the CVE articulation-hygiene band (AP-033..AP-040): stratum admissibility, boundary invariants, message declarations, authentication, determinism, capability flavours, lifecycle transitivity, declaration drift, foundation alignment, and CVE articulation discipline."
slug: /docs/architecture-types/anti-patterns/articulation
---

# Boundary / lifecycle / capability ontology + CVE articulation-hygiene (AP-011..AP-026 + AP-033..AP-040)

This page covers **24 anti-patterns** drawn from two bands:

- **AP-011..AP-026 (16 patterns)** — boundary, lifecycle, and capability
  ontology. These cover the **capability ontology** (linear / affine /
  relevant / unrestricted flavours), **boundary discipline** (message
  declarations, authentication, invariants), and **lifecycle / foundation
  transitivity** (transitive citation chains, declaration vs body drift,
  foundation-content alignment).
- **AP-033..AP-040 (8 patterns)** — CVE articulation-hygiene. These cover
  how cogs *articulate* their Constructive / Verifiable / Executable
  discharge: retracted-citation use, hypothesis without maturation plan,
  interpretation in mature corpus, observer impersonation, boundless audit,
  implicit substrate, anchoring overextension, and self-reference without
  an explicit operator witness.

Patterns on this page fire either at **arch-check** (per-cog predicates
over `Shape` and [`DiagnosticContext`](../../reference/glossary)) or at
**post-arch** (transitive predicates walking the cog graph).

Each entry paraphrases the predicate enforced in
`crates/verum_kernel/src/arch_anti_pattern.rs`. For the full 46-pattern
catalog index see [Anti-pattern overview](./overview.md) and
[Catalog index](./coherence.md).

---

## AP-011 — AbsoluteBoundaryAttempt {#ap-011}

**Severity:** error · **Phase:** arch-check · **Band:** ontology

**Predicate.** `Shape.stratum ≠ MsfsStratum.LAbs`. A cog
declaring `stratum: MsfsStratum.LAbs` violates AFN-T α (MSFS Theorem 5.1):
the absolute foundation stratum is uniformly empty by construction.

**Why it matters.** `LAbs` is the MSFS hierarchy's "outside-the-hierarchy"
marker; a cog that *claims* membership in `LAbs` asserts something
AFN-T α refutes. The check protects the
[reflection tower](../../verification/reflection-tower) from silent
stratum corruption.

**Remediation.** Change the stratum to one of
`{LFnd, LCls, LClsTop}` per the cog's actual position in the
moduli space.

---

## AP-012 — InvariantViolation {#ap-012}

**Severity:** error · **Phase:** post-arch · **Band:** ontology

**Predicate.** `forall (boundary, invariant, holds) ∈
DiagnosticContext.boundary_invariant_status. holds == true`. Every
declared `BoundaryInvariant` (`AllOrNothing`,
`DeterministicSerialisation`, `AuthenticatedFirst`,
`BackpressureHonoured`, `CustomInvariant(Text)`) in `preserves` must be
preserved by the cog's implementation.

**Why it matters.** Boundary invariants are the contract two
sides pin. A boundary that *declares* `AllOrNothing` but admits
partial-state traffic has unsound transactional semantics —
downstream consumers rely on the contract being honoured.

**Remediation.** Either remove the invariant from `preserves` (admit the
relaxed contract), or restructure the body to honour it (for example by
wrapping state updates in a coordinator or two-phase commit).

---

## AP-013 — DanglingMessageType {#ap-013}

**Severity:** error · **Phase:** arch-check · **Band:** ontology

**Predicate.** `DiagnosticContext.dangling_message_types.is_empty()`.
Every cross-module message type sent or received by the cog body must be
declared in the boundary's `messages_in` or `messages_out` list.

**Why it matters.** Undeclared cross-module traffic causes silent
schema drift: consumers cannot validate what crosses the edge, and the
auditor cannot verify compatibility between sender and receiver.

**Remediation.** Add every crossing type to the boundary's
`messages_in` / `messages_out` list as a declared `MessageType`
(for example `MessageType.TypedMessage(name, schema_hash)` in
`core.architecture.types`) paired with a typed `WireEncoding`
(`VerumNative`, `ProtoBuf(Text)`, `JsonEncoding(Text)`, or `MsgPack`;
avoid unjustified `RawBytes`).

---

## AP-014 — UnauthenticatedCrossing {#ap-014}

**Severity:** error · **Phase:** arch-check · **Band:** ontology

**Predicate.** `boundary.physical_layer == BoundaryPhysicalLayer.NetworkLayer ⇒
BoundaryInvariant.AuthenticatedFirst ∈ boundary.invariants` (checked via
`DiagnosticContext.network_boundaries_without_auth`). Every network
boundary must declare `BoundaryInvariant.AuthenticatedFirst`.

**Why it matters.** Network traffic without authenticated-first
admits unauthenticated commands across trust boundaries. The check makes
peer authentication before payload processing an explicit architectural
requirement.

**Remediation.** Add `BoundaryInvariant.AuthenticatedFirst` to the
boundary's `invariants` list and wire the corresponding authentication
mechanism (mTLS, TLS client certificates, OAuth2 bearer tokens, or
SPIFFE identities).

---

## AP-015 — DeterministicViolation {#ap-015}

**Severity:** error · **Phase:** arch-check · **Band:** ontology

**Predicate.** `DiagnosticContext.deterministic_violations.is_empty()`.
Every function annotated with `@deterministic` must not invoke
non-deterministic primitives (system time, random number generation,
filesystem mtime, or network ordering).

**Why it matters.** `@deterministic` functions back replay verification
and deterministic simulation testing (DST): their output must be a pure
function of their inputs and seed across runs, hosts, and clock domains.

**Remediation.** Either remove `@deterministic`, or inject the
non-deterministic dependency explicitly as a
[context](../../language/context-system) (`using [Clock, Rng]`) or
parameter and supply a deterministic implementation in tests.

---

## AP-016 — CapabilityDuplication {#ap-016}

**Severity:** error · **Phase:** arch-check · **Band:** ontology

**Predicate.** `forall c : Linear ∈ Shape.requires.
multiplicity(c, Shape.exposes ∪ uses(cog)) ≤ 1` (checked via
`DiagnosticContext.linear_capability_duplications`). A linear
capability (`@quantity(1)`) may be consumed at most once per binding.

**Why it matters.** Linearity is multiplicity-1; using a linear
capability twice is equivalent to fabricating a fresh capability and
violates the substructural-logic discipline backing ATS-V resource
accounting.

**Remediation.** Consume the capability once, promote the binding from
`@quantity(1)` to `@quantity(omega)` when duplication is acceptable, or
use an explicit split combinator if the resource supports partitioning.

---

## AP-017 — OrphanCapability {#ap-017}

**Severity:** warning · **Phase:** arch-check · **Band:** ontology

**Predicate.** `forall c : Relevant ∈ Shape.requires.
exercised(c, body(cog))` (checked via
`DiagnosticContext.relevant_capability_orphans`). A relevant capability
declared in `requires` must be exercised at least once in the cog body.

**Why it matters.** Relevant capabilities carry an at-least-once
contract. An unused relevant capability signals either dead code or a
stale `requires` declaration that overstates what the cog actually needs.

**Remediation.** Either remove the orphan capability from `requires`
or add the missing consumption site in the body.

---

## AP-018 — MissingHandoff {#ap-018}

**Severity:** error · **Phase:** post-arch · **Band:** ontology

**Predicate.** For every composition `A ⊗ B`, `B.requires ⊆ A.exposes`
(checked via `DiagnosticContext.composition_handoff_gaps`). Every
capability required by a peer cog in `composes_with` must be exposed in
the handoff.

**Why it matters.** Composition `A ⊗ B` cannot type-check when a peer
requires capabilities the sending cog does not expose; unrecorded
handoffs hide capability flow from the auditor.

**Remediation.** Add the missing capability to `exposes`, or remove the
peer from `composes_with` and route through an intermediate cog that
provides the handoff.

---

## AP-019 — FoundationDowngrade {#ap-019}

**Severity:** error · **Phase:** post-arch · **Band:** ontology

**Predicate.** `forall (A → ... → B) ∈ proof_chain.
A.foundation.strength ≥ B.foundation.strength ∨
exists bridge(A, B)` (checked via `DiagnosticContext.foundation_downgrades`).
A proof chain — direct or transitive — must not silently downgrade the
foundation between steps without an explicit functor-bridge.

**Why it matters.** Composing with a peer whose foundation is strictly
weaker silently demotes load-bearing proofs. In the transitive case, a
multi-hop chain such as `Cubical → HoTT → ZFC` can look locally plausible
while still dropping foundations end-to-end.

**Implementation.** The check runs on both the direct one-hop edge
surface and the transitive layer backed by
`verum_kernel::arch_transitive::for_each_transitive_peer`. Indirect
violations surface in `PhaseInputs.foundation_downgrades` with
`depth ≥ 2`; the AP-019 checker consumes both sources. See
[Audit protocol → Transitive peer-resolution layer](../audit-protocol#10-the-transitive-peer-resolution-layer).

**Remediation.** Add a functor-bridge cited via
`@framework(bridge_corpus, ...)` or `@arch_corpus(foundation_bridges: [...])`,
or align the proof chain to a compatible foundation throughout.

---

## AP-020 — TimeBoundLeakage {#ap-020}

**Severity:** error · **Phase:** arch-check · **Band:** ontology

**Predicate.** `forall c : TimeBound ∈ Shape.requires.
exercised_within(c.until, c)` (checked via
`DiagnosticContext.time_bound_leaks`). A `Capability.TimeBound` must not
be used past its declared TTL.

**Why it matters.** Using a time-bound capability past its declared
expiry is the capability-lifetime equivalent of a use-after-free: the
issuer assumed the right would expire before the call site executed.

**Remediation.** Either tighten the issuing scope or adjust the TTL to
cover the usage window, or factor the late operation into a separate cog
that acquires a fresh time-bound capability.

---

## AP-021 — PersistenceMismatch {#ap-021}

**Severity:** warning · **Phase:** arch-check · **Band:** ontology

**Predicate.** `forall c : Persist ∈ Shape.requires.
durable(operations_under(c))` (checked via
`DiagnosticContext.persistence_mismatches`). A `Capability.Persist`
declaration must correspond to operations with durable semantics.

**Why it matters.** Declaring `Capability.Persist(PersistenceMedium.Disk(path))`
(or `capability_persist_disk(path)`) for an in-memory buffer write
overstates the durability guarantee: the audit chronicle records durable
persistence even though state evaporates on process exit.

**Remediation.** Either add the durability barrier (fsync, database
commit, or durable log append) to the operation, or replace `Persist`
with a non-durable capability such as `Write`.

---

## AP-022 — CapabilityLaundering {#ap-022}

**Severity:** error · **Phase:** post-arch · **Band:** ontology

**Predicate.** `DiagnosticContext.capability_laundering_chain_length < 2`.
Multi-hop privilege escalation chains (such as `Escalate → Persist → Network`)
through intermediate cogs without explicit per-hop justification are
rejected.

**Why it matters.** Capability laundering is the architectural
analogue of multi-hop privilege escalation: the effective privilege
exercised at the end of the chain exceeds what any single declaration
explicitly justifies.

**Remediation.** Make each privilege-elevating hop explicit in the
sending cog's `composes_with` / `exposes` lists and the receiving cog's
`requires` list, or collapse the chain into a single reviewable
escalation site.

---

## AP-023 — FoundationForgery {#ap-023}

**Severity:** error · **Phase:** post-arch · **Band:** ontology

**Predicate.** `DiagnosticContext.foundation_forgeries.is_empty()` —
`Shape.foundation` must match the axiom corpus cited by
`@framework(...)` declarations inside the cog.

**Why it matters.** A cog declaring `foundation: Foundation.Hott` while
citing axioms that require ZFC imports assumptions from the wrong
meta-theoretic universe, making the local proof corpus inconsistent.

**Remediation.** Either align the cited corpus with the declared
foundation, change `Shape.foundation` to match the cited corpus, or
insert an explicit foundation bridge.

---

## AP-024 — TransitiveLifecycleRegression {#ap-024}

**Severity:** error · **Phase:** post-arch · **Band:** ontology

**Predicate.** `forall path = (A_1 → ... → A_n) ∈ citation_chain.
A_1.lifecycle.rank() ≤ A_n.lifecycle.rank()`. A cog must not transitively
cite an artefact of strictly lower lifecycle rank (a violation fires
whenever any reachable terminal cog satisfies `lc.rank() < self_rank`).
This lifts [AP-009 LifecycleRegression](./classical.md#ap-009) to
multi-hop chains.

**Why it matters.** A theorem `[T]` citing a conditional `[C]` that in
turn cites a hypothesis `[H]` or interpretation `[I]` still rests on
unproven foundations, even if the direct citation looks innocuous.

**Implementation.** Checked through
`verum_kernel::arch_transitive::resolve_transitive_lifecycle_regressions`,
a depth-first walker over `Session.arch_shape_registry` with cycle
prevention and `MAX_TRANSITIVE_DEPTH = 32`. Depth-1 regressions are
caught by AP-009; multi-hop chains (`depth ≥ 2`) surface in
`PhaseInputs.transitive_lifecycle_regressions` with the intermediate cog
path preserved.

**Remediation.** Mature every link in the chain to at least the citing
artefact's rank, or retract / downgrade the citing dependency.

---

## AP-025 — DeclarationDrift {#ap-025}

**Severity:** warning (error for AT-5 malformed `consumes` entries) · **Phase:** arch-check · **Band:** ontology

**Predicate.** `Shape == infer_shape(body(cog))` (checked via
`DiagnosticContext.declaration_drift`), and every entry in
`Shape.consumes` must match `<resource>/<positive_int> <unit>` where
`unit ∈ {bytes, ops, ms, ns}` (checked by `check_consumes_format_v`,
which emits `AP-025` at `Error` severity).

**Why it matters.** Declaration drift means the `@arch_module(...)`
fingerprint disagrees with what the body actually does — either omitting
used capabilities (hidden surface) or claiming unused ones (stale
footprint). Free-form `consumes` strings also break downstream resource
accounting.

**Remediation.** Update `@arch_module(...)` to match the inferred shape
(or adjust the body to match the declaration), and rewrite any `consumes`
entry to the canonical form (for example `"randomness/16384 bytes"` or
`"compute/1000000 ops"`).

---

## AP-026 — FoundationContentMismatch {#ap-026}

**Severity:** error · **Phase:** arch-check · **Band:** ontology

**Predicate.** `forall (construct, f) ∈
DiagnosticContext.foreign_foundation_constructs.
f.directly_subsumed_by(&Shape.foundation)`. Every foundation-specific
construct used in the body must belong to the cog's declared foundation
or one directly subsumed by it (identity, `Mltt → Cic`, `Hott → Cubical`).

**Why it matters.** While AP-023 checks foundation forgery at the
declaration-to-corpus level, AP-026 catches foreign-foundation
constructs inside the body itself (such as CIC-only eliminators inside a
HoTT-declared cog without a bridge).

**Remediation.** Either insert a foundation bridge for the construct,
change `Shape.foundation` to a foundation that subsumes it, or rewrite
the body using constructs native to the declared foundation.

---

## CVE articulation-hygiene band (AP-033 .. AP-040) {#cve-articulation-hygiene-band-ap-033--ap-040}

The CVE articulation-hygiene band operationalises the load-bearing
concepts of [CVE-architecture](../cve/overview.md): the
[three senses of the E axis](../cve/three-axes.md#three-senses), the
[seven-symbol articulation discipline](../cve/seven-symbols.md),
[cognitive substrate disclosure](../cve/overview.md#substrate-disclosure),
the [formal anchoring boundary](../cve/overview.md#anchoring-disclosure),
[audit termination via declared purpose](../cve/overview.md#purpose-disclosure),
L6 register discipline, and the operator-plus-fixed-point rule for
self-reference. AP-040 enforces
[architectural-revision invariant **R4**](../cve/architectural-revisions.md).

Patterns in this band fire either at **arch-check** (per-cog predicates
inspecting `Shape.lifecycle` and `Shape.declarations`) or at
**post-arch** (graph and chronicle checks).

---

## AP-033 — RetractedCitationUse {#ap-033}

**Severity:** error · **Phase:** post-arch · **Band:** cve-ah

**Predicate.** `¬ matches(Shape.lifecycle, Lifecycle.Retracted(..)) ⇒
forall (_, lc) ∈ DiagnosticContext.cited_lifecycles.
¬ matches(lc, Lifecycle.Retracted(..))`. No active (non-retracted) cog
may cite a `[✗]` `Lifecycle.Retracted` cog.

**Why it matters.** Distinct from
[AP-009 LifecycleRegression](./classical.md#ap-009): AP-009 fires on
rank regression generally; AP-033 fires specifically on `[✗]` citation
regardless of citing rank. The retraction's reason field is
load-bearing — silent citation defeats the negative-example role of the
audit chronicle per
[cve-architecture spec §3.5](../cve/seven-symbols.md#37-retracted--withdrawn).

**Remediation.** Remove the citation, or migrate to the replacement
artefact declared in the retraction record.

---

## AP-034 — HypothesisWithoutMaturationPlan {#ap-034}

**Severity:** error in strict mode, warning otherwise · **Phase:** arch-check · **Band:** cve-ah

**Predicate.**
`matches(Shape.lifecycle, Lifecycle.Hypothesis(..)) ⇒
DiagnosticContext.has_plan_attribute`.

**Why it matters.** Per
[cve-architecture spec §3.5](../cve/seven-symbols.md#3-5-h-hypothesis-speculative-with-a-plan),
a `[H]` Hypothesis carries a structural commitment to an articulated
maturation path. Without `@plan(...)` the cog degrades operationally to
`[I]` Interpretation — an unacknowledged CVE-violator.

**Remediation.** Add `@plan(target: "...", milestones: [...])` to the
cog, or downgrade explicitly to `Lifecycle.Interpretation("...")`.

---

## AP-035 — InterpretationInMatureCorpus {#ap-035}

**Severity:** error · **Phase:** arch-check · **Band:** cve-ah

**Predicate.**
`matches(Shape.lifecycle, Lifecycle.Interpretation(..)) ⇒
¬ Shape.strict ∧ ¬ DiagnosticContext.in_mature_corpus`.

**Why it matters.** Per
[cve-architecture spec §3.4 + §6.7 L6](../cve/seven-layers.md#9-l6--the-frame-itself),
mature or strict corpora must contain zero `[I]` entries. The `[I]`
status marks all three CVE axes absent with no formalisation plan.
Close every `[I]` by proving it (`[T]`/`[C]`), downgrading to `[H]` with
`@plan(...)`, or removing the cog.

**Remediation.** Apply one of the three transformations above rather
than leaving `[I]` entries inside strict or mature corpora.

---

## AP-036 — ObserverImpersonation {#ap-036}

**Severity:** error · **Phase:** post-arch · **Band:** cve-ah

**Predicate.** `DiagnosticContext.observer_role_register_mismatches.is_empty()`.
Every observer-tagged emit in the audit chronicle must have its assertion
register match the declared observer role.

**Why it matters.** Per
[cve-architecture spec §6.7 L6 + §16](../cve/articulation-hygiene.md),
a register collision across observer roles (for example an `EndUser`
assertion attached to an architectural-shape claim in the `Auditor` or
`Architect` register) introduces a silent defect in the audit chronicle.
Distinct from [AP-029 MissedAdjoint](./mtac.md#ap-029): AP-029 fires on
unpaired refactorings; AP-036 fires on observer/register mismatches in
chronicle prose.

**Remediation.** Either narrow the observer role to one matching the
assertion content, or qualify the assertion to specify the layer it
ranges over. This is an articulation review criterion; `verum audit --bundle`
does not establish a universal L6 proof of this property.

---

## AP-037 — BoundlessAudit {#ap-037}

**Severity:** error · **Phase:** arch-check · **Band:** cve-ah

**Predicate.**
`Shape.strict ⇒ Shape.declarations.is_some() ∧ Shape.declarations.purpose.is_some()`.

**Why it matters.** Per
[cve-architecture spec §14.6](../audit-protocol.md#purpose-termination),
an audit terminates relative to a declared `Purpose`. Without one, the
protocol has no halting criterion and degenerates into open-ended
polishing.

**Remediation.** Add a `Purpose` inside `@arch_module(declarations: ...)`:

```verum
@arch_module(
    strict: true,
    cve_closure_C: "my_app.service.new",
    cve_closure_V_strategy: VerifyStrategy.Formal,
    cve_closure_E: "verum test",
    declarations: ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role: "order_validation",
            k_min: CveThresholdK.FullWitness,        // or TypedSchema, ReferenceImplBounded
            v_min: CveThresholdV.TypecheckPlusTests, // or FullFormalProof, NamedCertification
            e_min: CveThresholdE.StructurallyReady,  // or DeployedInOneEnv, FunctorialOnly
        }),
        ..shape_declarations_empty()
    },
)
module my_app.service;
```

---

## AP-038 — ImplicitSubstrate {#ap-038}

**Severity:** error · **Phase:** arch-check · **Band:** cve-ah

**Predicate.**
`(matches(Shape.lifecycle, Lifecycle.Theorem(..)) ∧ Shape.strict) ⇒
Shape.declarations.substrate.is_some()`.

**Why it matters.** Per
[cve-architecture spec §1.5](../cve/overview.md#substrate-disclosure),
declaring the cognitive substrate is part of operational hygiene — CVE
discloses its analytical mode rather than presenting itself as a neutral
universal apparatus.

**Remediation.** Add `substrate` to `@arch_module(declarations: ...)`:

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    strict: true,
    cve_closure_C: "my_app.proof.witness",
    cve_closure_V_strategy: VerifyStrategy.Certified,
    cve_closure_E: "verum audit --arch-discharges",
    declarations: ShapeDeclarations {
        substrate: Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
        // ... or HolisticRelational, ActionCentric, TraditionTransmitting
        ..shape_declarations_empty()
    },
)
module my_app.proof;
```

---

## AP-039 — AnchoringOverextension {#ap-039}

**Severity:** error in strict mode, warning otherwise · **Phase:** arch-check · **Band:** cve-ah

**Predicate.**
`(matches(Shape.lifecycle, Lifecycle.Theorem(..)) ∧ ¬ in_chl_domain(Shape.foundation))
⇒ Shape.declarations.anchoring.is_some()`.

The CHL domain is `{ZfcTwoInacc, Cic, Mltt, Hott, Cubical, Eff}`;
`CustomFoundation(name, corpus)` is **outside** the CHL domain.

**Why it matters.** Per
[cve-architecture spec §4.5](../cve/overview.md#anchoring-disclosure),
extending the CVE law beyond the Curry-Howard-Lawvere anchoring
(automata theory, control theory, distributed protocols, functional
systems, institutional design) requires explicit declaration so the
artefact does not silently inherit CHL semantics it does not satisfy.

**Remediation.** Supply `anchoring` inside `ShapeDeclarations` whenever a
`Lifecycle.Theorem(...)` cog operates under a non-CHL custom foundation.
Because `verum_kernel::arch_parse::parse_foundation` currently accepts
only the six canonical CHL bare variants (`ZfcTwoInacc`, `Hott`,
`Cubical`, `Cic`, `Mltt`, `Eff`) in `@arch_module(foundation: ...)` and
rejects `CustomFoundation(...)` with `ArchParseError.UnknownVariant`, a
custom foundation is constructed programmatically on `ModuleShape` (or
cited via `@framework(<corpus>, "<citation>")` alongside the attribute
declaration):

```verum
mount core.architecture.types.{
    FormalAnchoring, Foundation, Lifecycle, ModuleShape,
    ShapeDeclarations, shape_declarations_empty,
    shape_default_for_unannotated,
};

public fn automaton_shape() -> ModuleShape {
    ModuleShape {
        lifecycle:  Lifecycle.Theorem("v1.0"),
        foundation: Foundation.CustomFoundation("automata", "dfa_corpus"),
        declarations: Maybe.Some(ShapeDeclarations {
            anchoring: Maybe.Some(FormalAnchoring.AutomataTheory),
            // ... or ControlTheory, DistributedProtocols, FunctionalSystems,
            //     InstitutionalDesign, CustomAnchoring("...")
            ..shape_declarations_empty()
        }),
        ..shape_default_for_unannotated()
    }
}
```

When using `@arch_module(...)` on a module whose external corpus lives
outside CHL, attach `@framework(dfa_corpus, "...")` and declare
`declarations: ShapeDeclarations { anchoring: Maybe.Some(FormalAnchoring.AutomataTheory), ..shape_declarations_empty() }`
directly on the attribute.

---

## AP-040 — SelfReferenceWithoutOperator {#ap-040}

**Severity:** error in strict mode, warning otherwise · **Phase:** arch-check · **Band:** cve-ah

**Predicate.**
`(self_path ∈ shape.composes_with
   ∨ ∃ c ∈ shape.exposes ∪ shape.requires.
       capability_target_text(c) ⊇ self_path)
⟹ shape.declarations.self_reference.is_some()`,
where `self_path` is the cog's fully-qualified module path
(`DiagnosticContext.self_module_path`; detection is skipped when empty).

**Why it matters.** Per
[cve-architecture spec §16](../cve/articulation-hygiene.md#self-reference-spec)
articulation hygiene, every self-X claim must be re-articulated as
`(operator T_X, fixed point Fix(T_X))` with a cited fixpoint-class
theorem. A bare self-X assertion (a cog citing itself in `composes_with`
or targeting its own path in a capability) cannot be distinguished from
an unsound circular construction without the witness. AP-040 enforces
[architectural-revision invariant **R4**](../cve/architectural-revisions.md#7-open-invariants).

**Detection scope.** The check inspects three textual surfaces:

1. `shape.composes_with` — direct self-citation.
2. `shape.exposes` and `shape.requires` — `Read`/`Write` resource tags
   and `CustomCapability` tags whose target text contains `self_path`:
   - `Capability.Read(ResourceTag.Database("synarc.governance.constitution"))`
     declared by `synarc.governance.constitution`.
   - `Capability.CustomCapability("synarc:holon/<self>")` declared by
     the cog whose path matches `<self>`.
3. The check is **string-level**, not semantic; multi-cog cycles are
   caught by [AP-003 `DependencyCycle`](./classical.md#ap-003).

**Remediation.** Add `declarations.self_reference: Maybe.Some(...)` to
`@arch_module(...)` using one of the `FixpointClass` smart constructors
from `core.architecture.types` (parsed by
`verum_kernel::arch_parse::parse_fixpoint_class`):

```verum
@arch_module(
    composes_with: ["synarc.governance.constitution"],
    declarations: ShapeDeclarations {
        self_reference: Maybe.Some(SelfReferenceWitness {
            operator:       "path.to.operator_cog",     // T_X
            fixed_point:    "path.to.fixed_point_cog",  // Fix(T_X)
            fixpoint_class: fixpoint_class_banach(),
            // or fixpoint_class_tarski() / fixpoint_class_adamek()
            // or fixpoint_class_custom_fixpoint("citation")
        }),
        ..shape_declarations_empty()
    },
)
module synarc.governance.constitution;
```

`FixpointClass` is a record `{ category: FixpointCategory,
endomorphism_class: EndomorphismClass, theorem: FixpointTheorem }` whose
smart constructors select the theorem discharging existence (and
uniqueness where applicable) of `Fix(T_X)`:

| Smart constructor | `FixpointTheorem` | Category & endomorphism class |
|---|---|---|
| `fixpoint_class_banach()` | `Banach` | `CompleteMetricSpace` · `Contracting` |
| `fixpoint_class_tarski()` | `Tarski` | `CompleteLattice` · `Monotone` |
| `fixpoint_class_adamek()` | `Adamek` | `CocompleteCategory` · `ContinuousFunctor` |
| `fixpoint_class_custom_fixpoint(citation)` | `Custom(citation)` | User-cited theorem (requires `@framework(...)`) |

The operator cog must have lifecycle ≥ `Conditional` and discharge the
cited fixpoint-class obligation.

**Worked example.** A constitution amendment cog without a witness vs.
with a witness:

```verum
// Triggers AP-040 in strict mode:
@arch_module(
    composes_with: ["synarc.governance.constitution"],  // SELF
    strict:        true,
    cve_closure_C: "synarc.governance.constitution.ratify",
    cve_closure_V_strategy: VerifyStrategy.Certified,
    cve_closure_E: "verum audit --arch-discharges",
    // declarations omitted
)
module synarc.governance.constitution;
```

```verum
// Admitted (constitution as fixed point of amendment operator):
@arch_module(
    composes_with: ["synarc.governance.constitution"],
    strict:        true,
    cve_closure_C: "synarc.governance.constitution.ratify",
    cve_closure_V_strategy: VerifyStrategy.Certified,
    cve_closure_E: "verum audit --arch-discharges",
    declarations: ShapeDeclarations {
        self_reference: Maybe.Some(SelfReferenceWitness {
            operator:       "synarc.governance.amendment_operator",
            fixed_point:    "synarc.governance.constitution",
            fixpoint_class: fixpoint_class_banach(),
        }),
        ..shape_declarations_empty()
    },
)
module synarc.governance.constitution;
```

The second form re-articulates the bare self-X as the unique fixed point
of `synarc.governance.amendment_operator` under Banach's fixed-point
theorem. The amendment-operator cog discharges the contraction-coefficient
bound; AP-040 admits the cog because the witness is present.

---

## See also

- [Anti-pattern catalog overview](./overview.md) — indexing page with the
  full 46-entry table and the proof-honesty band (AP-041..AP-046).
- [Capability / composition core (AP-001..AP-010)](./classical.md)
- [Modal-temporal anti-patterns (AP-027..AP-032)](./mtac.md)
- [Reflection tower](../../verification/reflection-tower) — MSFS Theorem 5.1
  backing for AP-011 (`LAbs`).
- [Three-tier reference model](../../language/memory-model) — substructural
  discipline related to AP-016 `CapabilityDuplication`.
- [CVE overview](../cve/overview.md) — primitives operationalised by the
  CVE-AH band (AP-033..AP-040).
- [Audit protocol — termination through Purpose](../audit-protocol.md#purpose-termination)
  — termination discipline for AP-037.
- [Articulation hygiene — self-reference](../cve/articulation-hygiene.md#self-reference-spec)
  — operator+fixed-point discipline behind AP-040.
- [Architectural revisions chronicle — R4 closure](../cve/architectural-revisions.md)
  — invariant enforced by AP-040.
