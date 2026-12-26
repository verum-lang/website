---
sidebar_position: 2
title: "Capability / composition core (AP-001 .. AP-010)"
description: "The first ten ATS-V anti-patterns: capability discipline, composition algebra, lifecycle ordering, foundation drift, register mixing, transaction / resource straddling, CVE-closure completeness."
slug: /docs/architecture-types/anti-patterns/classical
---

# Capability / composition core (AP-001 .. AP-010)

Band 1 covers the ten core architectural defects that follow directly from
the eight [ATS-V primitives](../primitives/overview.md) and the
[CVE-closure](../cve/overview.md) discipline. Patterns in this band fire
either during **arch-check** (cog-by-cog) or **post-arch** (cross-cog peer
resolution), and each has a targeted remediation.

This page is the operational reference: each entry states the predicate
checked by `crates/verum_kernel/src/arch_anti_pattern.rs`, why it matters,
representative diagnostic output, and the canonical remediation.

For the catalog's overall structure see
[Anti-pattern overview](./overview.md). For the predicate-level
formalisation see
[verification → soundness gates](../../verification/soundness-gates.md).

---

## AP-001 — CapabilityEscalation {#ap-001}

**Severity:** error in strict mode, warning in soft · **Phase:** arch-check · **Band:** core

**Predicate.** When `@arch_module(requires: [...])` is authored,
`forall c ∈ inferred_used_capabilities(cog). c ∈ Shape.requires`. An
omitted `requires` field is not treated as an empty constraint; once
`requires` is explicitly declared, the cog body must not invoke any
capability outside it.

**Why it matters.** Capability declarations are the architecture's
audit trail: a cog that *uses* something it didn't *declare* is
an unaudited surface. The auditor reading the `@arch_module`
attribute would conclude the cog is harmless; the runtime would
disagree.

**Diagnostic.**
```text
ATS-V-AP-001 [error] in cog `my_app.checkout`:
  Capability/ies not declared in @arch_module(requires): network, persist
  Cog uses 2 capability/ies that are not declared in its
  @arch_module(requires). Add them to the requires list, or remove the usage.
```

**Remediation.** Add the inferred capabilities to the `requires`
list, or remove the usage in the body.

```verum
// Before — body uses database read, attribute only declares logger read.
@arch_module(requires: [Capability.Read(ResourceTag.Logger)])
module my_app.checkout;

// After — declaration matches inferred capability surface.
@arch_module(requires: [
    Capability.Read(ResourceTag.Database("main")),
    Capability.Read(ResourceTag.Logger),
])
module my_app.checkout;
```

---

## AP-002 — CapabilityLeak {#ap-002}

**Severity:** error · **Phase:** arch-check · **Band:** core

**Predicate.** `forall c : Linear ∈ uses(cog). c.scope ⊆ cog.scope`.
Linear / affine capabilities (under `@quantity(1)`) must be
consumed within the issuing scope without escaping.

**Why it matters.** Linear capabilities encode resources that
must not duplicate (a one-shot token, a file handle that must
close, an authorisation that must be exercised). Letting one
escape its issuing scope breaks the multiplicity contract — the
caller may inadvertently double-spend.

**Diagnostic.**
```text
ATS-V-AP-002 [error] in cog `my_app.payment`:
  3 linear/affine capability/ies escape their scope
  A capability marked linear or affine via @quantity(1) was passed beyond
  its declared scope. Linear capabilities must be consumed exactly once
  within their issuing scope.
```

**Remediation.** Consume the capability within scope, or change
`@quantity(1)` to `@quantity(omega)` if duplication is
acceptable.

---

## AP-003 — DependencyCycle {#ap-003}

**Severity:** error · **Phase:** post-arch · **Band:** core

**Predicate.** `acyclic(composes_with_graph)`. The cog must not
participate in any cycle of `@arch_module(composes_with: [...])`
declarations.

**Why it matters.** Architectural composition is a forest, not a
graph. A cycle means the architecture has no well-founded order
of construction — the cogs mutually depend without a base case.
This often indicates a missing protocol boundary that should
break the cycle.

**Detection.** Any cycle involving the cog (self-loop, or two or more
cogs forming a strongly-connected component) triggers. Pure reachability
to *some* cyclic component downstream does **not** trigger — the check
asks whether this cog participates in a cycle, not whether it reaches one
downstream.

**Diagnostic.**
```text
ATS-V-AP-003 [error] in cog `my_app.alpha`:
  Cog my_app.alpha participates in a dependency cycle
  Cog my_app.alpha appears in a cycle of @arch_module(composes_with)
  declarations. Architectural composition graphs must be acyclic.
```

**Remediation.** Break the cycle by introducing a protocol
boundary (a `type ... is protocol { ... }` that both cogs use)
or by extracting the shared concern into a third cog.

---

## AP-004 — TierMixing {#ap-004}

**Severity:** error · **Phase:** arch-check · **Band:** core

**Predicate.** `forall callee_tier. caller.at_tier.compatible_with(callee_tier)`.
Tier compatibility (per `tier_compatible_with` and kernel `verum_kernel::arch::Tier::compatible_with`):

- Same-tier compositions are always compatible.
- A `MultiTier(allowed)` is compatible with every tier in `allowed`.
- The `Check` tier is incompatible with every runtime tier (`Interp`,
  `Aot`, `Gpu`), because it is type-check-only.
- Different runtime tiers without an explicit tier bridge are
  incompatible.

**Why it matters.** Tier 0 (`Interp`), Tier 1 (`Aot`), and Tier 2 (`Gpu`)
have distinct execution semantics, calling conventions, and runtime
invariants. Crossing tiers without an explicit bridge breaks tier
isolation.

**Remediation.** Either change `at_tier` to `MultiTier` with the called
tiers included, or introduce an explicit `@bridge_tier(from: Tier.X, to: Tier.Y)`
annotation (parsed by `verum_kernel::arch_parse::parse_bridge_tier`)
describing the tier-crossing boundary.

---

## AP-005 — FoundationDrift {#ap-005}

**Severity:** error · **Phase:** post-arch · **Band:** core

**Predicate.**
`forall (A, B) ∈ composes. A.foundation = B.foundation ∨ A.foundation ⊑ B.foundation ∨ B.foundation ⊑ A.foundation`.
Two cogs may compose only when their foundations are the same,
or one is *directly subsumed* by the other (canonical inclusions
only: `Mltt → Cic` and `Hott → Cubical`). Cross-paradigm composition
requires an explicit functor-bridge cited via
`@framework(bridge_corpus, ...)` or `@arch_corpus(foundation_bridges: [...])`.

**Why it matters.** Foundations carry meta-theoretic strength
assumptions. Composing a HoTT cog with a ZFC-only cog mixes
universe ascent / cumulativity disciplines that are
demonstrably distinct; without a bridge, theorems proven in one
foundation cannot be cited in the other.

**Remediation.** Either align the foundations (move the
composing cog into the same foundation), or add a functor-bridge
declaration that translates predicates faithfully.

---

## AP-006 — RegisterMixing {#ap-006}

**Severity:** error · **Phase:** arch-check · **Band:** core

**Predicate.** `forall citation ∈ proof_body(cog). citation.register ∉ Forbidden`.
Per CVE §6.7 (L6 antiphilosophical invariant), formal theorems
must not cite authoritative-appeal, phenomenological,
traditional, interpretive or ontological-declaration sources as
load-bearing justification. The forbidden register taxonomy is
[`ForbiddenRegisterKind`](../../reference/glossary)
(`AuthoritativeAppeal`, `Phenomenological`, `Traditional`,
`Interpretive`, `OntologicalDeclaration`).

**Why it matters.** A formal proof's load-bearing justification
must be structural / kernel-discharged / formally-cited. An
appeal to authority ("X said so") is an architectural defect at
the proof level: it doesn't compose under transitive citation
discipline.

**Remediation.** Replace the forbidden register citation with a
structural / kernel-discharged / formally-cited reference.

---

## AP-007 — TxStraddling {#ap-007}

**Severity:** error · **Phase:** arch-check · **Band:** core

**Predicate.** `forall tx : Affine. !crosses_async(tx)`. An
affine transaction (held under `@quantity(1)`) must not outlive
its async scope.

**Why it matters.** A transaction held across an `await` point
becomes ambiguous — does the suspended task still hold the
transaction's lock? Different async runtimes answer differently;
the architectural rule eliminates the ambiguity by structural
prohibition.

**Remediation.** Either commit / rollback before the await
point, or restructure the transaction-bearing block inside a
`nursery { ... }` so structured concurrency enforces scope.

---

## AP-008 — ResourceStraddling {#ap-008}

**Severity:** error · **Phase:** arch-check · **Band:** core

**Predicate.** `forall h : LinearResource. !escapes_scope(h)`.
File handles, database connections, mutexes — every linear
resource must be released within its issuing scope (either
explicitly closed or dropped at scope exit).

**Why it matters.** Linear resources have invariants the type
system tracks: a closed file handle should not be readable, a
released mutex should not be held twice. Letting a resource
escape its scope means those invariants leak into a context
that cannot enforce them.

**Remediation.** Use `defer resource.close()` so every exit path
releases the handle within scope, or return ownership explicitly
to the caller via `@quantity(1)`.

---

## AP-009 — LifecycleRegression {#ap-009}

**Severity:** error · **Phase:** post-arch · **Band:** core

**Predicate.** `forall (citing, cited) ∈ citations. citing.lifecycle.rank() ≤ cited.lifecycle.rank()`.
A higher-rank artefact must not cite a strictly lower-rank one (a
violation fires whenever `citing.lifecycle.rank() > cited.lifecycle.rank()`).
The ranking is fixed (per `lifecycle_rank` and kernel `verum_kernel::arch::Lifecycle::rank`):

`Theorem(6) > {Definition, Conditional}(5) > Postulate(4) > Plan(3) > Hypothesis(2) > Interpretation(1) > {Retracted, Obsolete}(0)`.

**Why it matters.** Citation transports load-bearing strength: a
Theorem `[T]` citing a Hypothesis `[H]` makes the theorem only
as strong as the hypothesis. Documents that purport to be
mature corpus must not silently weaken themselves through
backward citation.

**Diagnostic.**
```text
ATS-V-AP-009 [error] in cog `my_app.checkout`:
  Lifecycle theorem cog cites lower-rank: my_app.experimental.zk_proof (hypothesis)
  A cog at lifecycle stage [theorem] cites cogs at lower stages.
  Higher-confidence artifacts must not depend on lower-confidence ones.
```

**Remediation.** Either mature the cited artefact to at least
the citing artefact's rank, or downgrade the citing artefact
explicitly.

---

## AP-010 — CveIncomplete {#ap-010}

**Severity:** error in strict mode and for `Lifecycle.Theorem` (unmet obligation) · **Phase:** arch-check · **Band:** core

**Predicate.** `Shape.strict ⇒ Shape.cve_closure.is_fully_closed()`,
and unconditionally
`Shape.lifecycle = Theorem(…) ⇒ Shape.cve_closure.is_fully_closed()`.
A cog under either premise must declare all three CVE-closure axes:

- **C** — Constructive witness (function or constructor path).
- **V** — Verification strategy (one of the nine `@verify(...)`
  ladder rungs).
- **E** — Executable artefact (entry point or audit command).

In `arch_anti_pattern.rs`, `check_cve_incomplete` emits `Error` when
`strict: true` (returning `None` for non-strict cogs), and the companion
AT-2 closure check `check_theorem_cve_required_v` emits `CveIncomplete`
at `Error` severity for `Lifecycle.Theorem(…)` regardless of `strict`
(see [Lifecycle §4.1](../primitives/lifecycle.md) and
[Red-team closure](../red-team.md)). Because `AntiPatternCode.CveIncomplete`
is classified as an unmet obligation (`is_unmet_obligation()`), ordinary
compilation surfaces it as a warning with the same stable code, while
`verum arch check --strict` and `verum audit` treat it as a failing error.
Note also that `@arch_module(strict: true)` requires all three CVE axes
at parse time (`ArchParseError.MissingRequired`).

**Why it matters.** CVE-closure is the operational engineering
contract: every claim has a constructive witness, a verification
mechanism, and an executable artefact. Missing an axis means the
claim doesn't compose under the CVE discipline.

**Remediation.** Add the missing axes — either the record
spelling

```verum
@arch_module(
    cve_closure: CveClosure {
        constructive:        Maybe.Some("explicit_constructor_path"),
        verifiable_strategy: Maybe.Some(VerifyStrategy.Certified),
        executable:          Maybe.Some("verum extract --target=rust"),
    },
)
module my_app.checkout;
```

or the flat fields `cve_closure_C: "…", cve_closure_V_strategy:
Certified, cve_closure_E: "…"` (both spellings feed the same
triple) — **or** demote the lifecycle to the honest status
(`Definition` / `Conditional` / `Postulate` / `Plan` /
`Hypothesis`).

---

## See also

- [Anti-pattern catalog overview](./overview.md) — the indexing
  page with the full 46-entry table and the proof-honesty band (AP-041..AP-046).
- [Boundary / lifecycle / capability ontology + CVE articulation-hygiene (AP-011..AP-026 + AP-033..AP-040)](./articulation.md)
- [Modal-temporal anti-patterns (AP-027..AP-032)](./mtac.md)
- [CVE three-axis closure](../cve/overview.md)
- [ATS-V primitives — capability, foundation, tier, lifecycle](../primitives/overview.md)
