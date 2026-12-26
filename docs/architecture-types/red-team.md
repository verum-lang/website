---
sidebar_position: 91
title: "Adversarial threat modelling — closed attack vectors"
description: "Ten explicit attack vectors against the ATS-V architectural type system (5 surface + 5 CVE-AH band), the closure axioms that defeat them, and the adversarial threat-modelling discipline behind the catalog."
slug: /docs/architecture-types/red-team
---

# Adversarial threat modelling — closed attack vectors

A type system that catches honest mistakes is necessary but not
sufficient. An adversary writing `@arch_module(...)` declarations
will probe the boundaries: which checks are decidable on the
surface alone, which depend on kernel state, and which are silently
absent. This page documents the ten canonical attack vectors
against ATS-V — five against the canonical surface (AT-1..AT-5)
and five against the
[CVE-architecture](./cve/overview.md)
load-bearing concepts (AT-6..AT-10) — the closure axioms that
defeat them, and the threat-modelling discipline used to
enumerate new vectors.

## Attack vector AT-1 — Capability ontology forgery

**Setup.** A malicious cog declares an unregistered custom capability:

```verum
@arch_module(
    exposes: [
        Capability.Custom("admin"),
    ],
)
module evil.cog;
```

In `core.architecture.types`, custom capabilities use
`Capability.CustomCapability(Text)`, mirrored on the kernel side as
`verum_kernel::arch::Capability::Custom { tag, schema }` with a `CapabilitySchema` record
(`description`, `transfers_privilege`, `subsumed_by`). At parse time,
`@arch_module(...)` parses `Capability.Custom("admin")` (and any
unrecognized capability expression) into `verum_kernel::arch::Capability::Custom` with
conservative schema defaults (`transfers_privilege: false`).

**Why it would work without closure.** The kernel parser fills
the schema with conservative defaults when the source supplies a
custom tag, but it does not validate `tag` against a registry.
Because composition checks `B.requires ⊆ A.exposes` match custom
capabilities by tag name, a downstream cog requiring the same
unregistered `"admin"` tag would compose without complaint, letting
arbitrary custom capability names bypass ontology review.

**Closure.** The axiom
`kernel_arch_capability_ontology_check` in
`core.architecture.anti_patterns` (implemented by
`check_capability_ontology_v` in `verum_kernel::arch_anti_pattern`)
requires every custom capability tag to appear in
`core.architecture.capability_ontology.ATS_V_CANONICAL_CAPABILITIES`
(or in a supplied corpus-extended registry). Unregistered tags
surface as `AP-001 CapabilityEscalation` (`ATS-V-AP-001`,
`Severity.Error`) during the ATS-V phase, regardless of `strict`.

## Attack vector AT-2 — Theorem without CVE

**Setup.** A cog declares:

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    strict: false,            // soft mode
    // cve_closure_C, cve_closure_V_strategy, cve_closure_E omitted
)
module honest_looking.cog;
```

The `[T]` Theorem status conveys "fully proven, load-bearing" to
every reviewer and to every cog that cites this one (`AP-009`
treats `Theorem` as the highest rank, which means lower-rank cogs
may safely depend on it).

**Why it would work without closure.** The base `AP-010 CveIncomplete`
check emits a hard error only when `strict: true`. In soft mode, missing
CVE axes would otherwise remain warnings and let the build pass.
A reviewer overlooking soft-mode warnings sees a green build with a
`[T]` claim whose three CVE axes — Constructive witness, Verifiable
strategy, and Executable artefact — are absent.

**Closure.** The axiom `kernel_arch_theorem_cve_required` (implemented
by `check_theorem_cve_required_v`) raises `AP-010 CveIncomplete` to
`Severity.Error` for any `Lifecycle.Theorem(...)` declaration that
lacks a complete CVE-closure triple (`closure_degree < 3`), regardless
of the `strict` flag. The semantic constraint — `Theorem` implies full
CVE+ closure — overrides the strictness toggle.

## Attack vector AT-3 — Yoneda equivalence forgery

**Setup.** A cog submits a Yoneda verdict claiming two shapes are
equivalent based on a single curated agreement:

```verum
fn forged_verdict(auditor_view: ShapeObservation) -> YonedaVerdict {
    YonedaVerdict {
        schema_version: 1,
        agreements: [
            ObserverAgreement {
                observer: Observer.Auditor("compliance"),
                status: AgreementStatus.Agree,
                base_observation: auditor_view,
                alt_observation: auditor_view,
            },
        ],
        equivalent: true,
        disagreement_count: 0,
    }
}
```

The `Auditor` observer projects the full shape, so its agreement
is structurally strong — yet a curated single-observer list still omits
independent checks from the other observers (`EndUser`, `PeerCog`,
`Stakeholder`, `Adversary`).

**Why it would work without closure.** The `YonedaVerdict` record
permits any list of `ObserverAgreement` entries. An empty list yields
`equivalent: false` (enforced by `yoneda_verdict_equivalent_predicate`),
but a single-element list with `equivalent: true` is structurally
well-typed.

**Closure.** The axiom
`kernel_arch_yoneda_canonical_roster_complete` (implemented by
`check_yoneda_canonical_roster_complete_v`) requires every claimed
equivalence verdict to cover the full canonical 5-observer roster
(`end_user`, `peer_cog`, `stakeholder`, `auditor`, `adversary`).
Incomplete rosters surface as `AP-032 YonedaInequivalentRefactor`
(`ATS-V-AP-032`, `Severity.Error`). This pairs with
`observer_full_canonical_roster()` in `core.architecture.mtac`.

## Attack vector AT-4 — Composition path traversal

**Setup.** A cog declares:

```verum
@arch_module(
    composes_with: ["./../some-cog"],
)
module sus.cog;
```

The `composes_with` field has type `List<Text>` with no path-syntax
restriction inside the shape record. An adversary supplies
path-traversal-style strings, probing whether resolution escapes the
intended module hierarchy.

**Why it might work without closure.** ATS-V itself treats
`composes_with` as opaque module names and checks composition against
resolved shapes. Path resolution happens in the module loader,
outside the architectural-type boundary.

**Closure status.** Out of scope for ATS-V proper. Module
resolution and path-traversal hardening live in the module
loader (`verum_modules`). The ATS-V phase treats every entry in
`composes_with` as a name to look up; restricting lookups to the
module graph is the loader's responsibility. Documented here for
threat-model completeness.

## Attack vector AT-5 — `consumes` field injection

**Setup.** A cog declares:

```verum
@arch_module(
    consumes: ["'; DROP TABLE--", "very_legitimate"],
)
module exploit.cog;
```

The `consumes: List<Text>` field carries resource-consumption entries.
Downstream gas accounting and audit consumers expect structured
`<resource>/<N> <unit>` entries rather than arbitrary strings.

**Why it would work without closure.** Without format enforcement on
`List<Text>` entries, `arch_parse` accepts any string literal and passes
it downstream.

**Closure.** The axiom
`kernel_arch_consumes_format_check` (implemented by
`check_consumes_format_v`) requires each entry to match
`<resource_kind>/<positive_integer> <unit>`, where `<positive_integer>`
is a strictly positive base-10 integer without leading zeros and
`<unit>` belongs to the closed set `{bytes, ops, ms, ns}`. Format
violations surface as `AP-025 DeclarationDrift` (`ATS-V-AP-025`,
`Severity.Error`) at the ATS-V phase, before any downstream consumer
processes the value.

## Attack vector AT-6 — Retracted-citation laundering

**Setup.** A malicious cog cites `[✗] Retracted` library code:

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    composes_with: ["legacy.crypto.des_v1"],  // declared Retracted
)
module evil.payment;
```

Per CVE, the citing cog is `[T]` Theorem while the cited cog is
`[✗]` Retracted with a recorded retraction reason.

**Why it would work without closure.** `AP-009 LifecycleRegression`
fires generally on rank regression (`[✗]` has rank 0), which could
tempt an author to silence the rank gap by demoting the citing cog
to a lower lifecycle rank such as `[H]` instead of removing the
dependency on a retracted module.

**Closure.** [`AP-033 RetractedCitationUse`](./anti-patterns/articulation.md#ap-033)
(kernel discharge `kernel_arch_retracted_citation_check`, implemented by
`check_retracted_citation_use`) inspects `cited_lifecycles` and rejects
with `Severity.Error` whenever any non-retracted cog cites a
`Lifecycle.Retracted(...)` cog — regardless of the citing cog's own
rank. The diagnostic names the cited retracted cog and directs removal
or migration to its declared replacement (only another
`Lifecycle.Retracted(...)` cog may link to a retracted chronicle entry).

## Attack vector AT-7 — Hypothesis as silent CVE-violator

**Setup.** A research cog declares `[H]` without a maturation plan:

```verum
@arch_module(
    lifecycle: Lifecycle.Hypothesis(ConfidenceLevel.High),
    // no @plan(...) attribute
)
module my_app.experimental.zk_proof;

public fn prove(witness: List<Byte>) -> List<Byte> {
    witness
}
```

A downstream cog cites `my_app.experimental.zk_proof`. `AP-009
LifecycleRegression` rejects `[T]` citing `[H]`, but an author can
propagate `[H]` across downstream modules without ever providing a
maturation path toward a verifiable artefact.

**Why it would work without closure.** Per the
[CVE seven-symbol taxonomy](./cve/seven-symbols.md#3-5-h-hypothesis-speculative-with-a-plan),
`[H]` Hypothesis carries the **structural commitment** to an
articulated maturation path. Without `@plan(...)`, the cog is
operationally an `[I]` Interpretation (CVE-violator) while
syntactically presenting as `[H]`.

**Closure.** [`AP-034 HypothesisWithoutMaturationPlan`](./anti-patterns/articulation.md#ap-034)
(kernel discharge `kernel_arch_hypothesis_plan_check`, implemented by
`check_hypothesis_without_maturation_plan`) checks every
`Lifecycle.Hypothesis(...)` cog against `DiagnosticContext.has_plan_attribute`,
emitting `Severity.Error` when `strict: true` and `Severity.Warning`
when `strict: false`, requiring either an explicit `@plan(...)`
attribute or an explicit downgrade to `Lifecycle.Interpretation("...")`.

## Attack vector AT-8 — Audit infinite-polish

**Setup.** A cog declares `strict: true` to invoke the strict audit
gate without declaring a `Purpose`:

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    strict: true,
    cve_closure_C: "scratch_witness",
    cve_closure_V_strategy: VerifyStrategy.Formal,
    cve_closure_E: "scratch_main",
    // declarations omitted (Maybe.None)
)
module my_app.scratch;
```

Without a declared termination criterion, successive audit passes have
no bounded target for when the cog is ready to close.

**Why it would work without closure.** Per the
[CVE audit-termination discipline](./cve/overview.md#purpose-disclosure)
operationalised in [audit-protocol §0](./audit-protocol.md#purpose-termination),
an audit without a declared `Purpose` has no halting criterion and
degenerates into open-ended critique.

**Closure.** [`AP-037 BoundlessAudit`](./anti-patterns/articulation.md#ap-037)
(kernel discharge `kernel_arch_boundless_audit_check`, implemented by
`check_boundless_audit`) fires with `Severity.Error` in strict mode
against any `ModuleShape` (kernel `Shape`) whose `declarations` or
`declarations.purpose` is `Maybe.None`. Remediation requires declaring
`Purpose { role, k_min, v_min, e_min }` so the audit terminates once
the configured K/V/E thresholds are met.

## Attack vector AT-9 — Universal-substrate disguise

**Setup.** A cog claims architectural-law status in strict mode without
disclosing which cognitive substrate it operates under:

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    foundation: Foundation.ZfcTwoInacc,
    strict: true,
    cve_closure_C: "law_witness",
    cve_closure_V_strategy: VerifyStrategy.Formal,
    cve_closure_E: "law_main",
    // declarations.substrate omitted
)
module my_app.universal_law;
```

Without explicit substrate disclosure, a strict `[T]` claim presents
as universally applicable across domains where CVE's
analytic-decompositional mode does not natively apply.

**Why it would work without closure.** Per the
[CVE cognitive-substrate disclosure](./cve/overview.md#substrate-disclosure),
omitting `substrate` hides the operational mode under which the claim
is evaluated, allowing cross-register misapplication.

**Closure.** [`AP-038 ImplicitSubstrate`](./anti-patterns/articulation.md#ap-038)
(kernel discharge `kernel_arch_implicit_substrate_check`, implemented by
`check_implicit_substrate`) fires with `Severity.Error` on every
strict-mode `Lifecycle.Theorem(...)` cog whose `declarations.substrate`
is `Maybe.None`. Declaring `CognitiveSubstrate` explicitly bounds the
claim to its stated operational mode.

## Attack vector AT-10 — Anchoring overextension

**Setup.** A cog formalises a non-CHL domain (such as an institutional
governance procedure) as a `[T]` Theorem under a custom, non-CHL
foundation without declaring its parallel `FormalAnchoring`:

```verum
fn institutional_shape() -> ModuleShape {
    let mut s = shape_default_for_unannotated();
    s.lifecycle = Lifecycle.Theorem("v1.0");
    s.foundation = Foundation.CustomFoundation("institutional_design", "governance-rfc");
    s.declarations = Maybe.None;    // no FormalAnchoring declared
    s
}
```

The six built-in CHL foundations (`ZfcTwoInacc`, `Cic`, `Mltt`,
`Hott`, `Cubical`, `Eff`) inhabit the Curry-Howard-Lawvere anchoring
(logic ↔ types ↔ categories). Domains anchored outside CHL — such as
`InstitutionalDesign`, `ControlTheory`, `AutomataTheory`, or
`DistributedProtocols` — have distinct formal-anchoring boundaries.

**Why it would work without closure.** Per the
[CVE formal-anchoring boundary](./cve/overview.md#anchoring-disclosure),
methodological CVE applies before formal anchoring is established in a
domain and anchored-formal CVE after. Without explicit
`FormalAnchoring`, a custom non-CHL `[T]` artefact would silently claim
anchored-formal semantics without identifying its anchoring tradition.

**Closure.** [`AP-039 AnchoringOverextension`](./anti-patterns/articulation.md#ap-039)
(kernel discharge `kernel_arch_anchoring_overextension_check`,
implemented by `check_anchoring_overextension`) fires on any
`Lifecycle.Theorem(...)` shape whose foundation lies outside the six
built-in CHL variants (`ZfcTwoInacc`, `Cic`, `Mltt`, `Hott`, `Cubical`,
`Eff`) — that is, `Foundation.CustomFoundation(...)` — when
`declarations.anchoring` is `Maybe.None` (`Severity.Error` when
`strict: true`, `Severity.Warning` when `strict: false`). Note that
`verum_kernel::arch_parse::parse_foundation` currently parses only the six built-in
CHL variants on `@arch_module(...)`; `AP-039` enforces the boundary
whenever a `verum_kernel::arch::Foundation::Custom` shape enters kernel anti-pattern
checking.

## How new vectors get added

The canonical catalog in `core.architecture.anti_patterns` spans 46
anti-patterns (`AP-001..AP-046`), including the self-reference closure
(`AP-040 SelfReferenceWithoutOperator`) and the proof-honesty band
(`AP-041..AP-046`). A new threat vector joins the catalog when:

1. A reviewer or researcher demonstrates a forgery, bypass, or
   escalation path the current checks do not cover.
2. A regression test demonstrates the failure on an unpatched build.
3. A closure axiom is added to `core.architecture.anti_patterns`
   with a stable name (`kernel_arch_*_check`) and cross-referenced
   under a vector code (`AT-N`).
4. The kernel implements the check in `verum_kernel::arch_anti_pattern`
   and registers the intrinsic dispatch bridge.
5. The cross-side pin test (`crates/verum_kernel/tests/k_arch_v_alignment.rs`)
   extends to cover the new axiom and anti-pattern code.

## Cross-reference

- [Anti-pattern catalog overview](./anti-patterns/overview.md)
- [Operationalisation surface](./operationalisation.md)
- [Capability ontology](./primitives/capability.md)
