---
sidebar_position: 5
title: "Modal-temporal anti-patterns (AP-027 .. AP-032)"
description: "The MTAC band: temporal inconsistency, counterfactual brittleness, missed adjoint, universal-property violation, phantom evolution, Yoneda-inequivalent refactor."
slug: /docs/architecture-types/anti-patterns/mtac
---

# Modal-temporal anti-patterns (AP-027 .. AP-032)

Band 3 covers architectural defects in the **modal-temporal
architectural calculus** (per spec §20–§23). Patterns in this
band require additional inputs beyond the cog `Shape` —
specifically the [`DiagnosticContext`](../../reference/glossary)
fields `temporal_samples`, `counterfactual_pairs`,
`refactorings_without_adjoint`, `claimed_universal_property` /
`uniqueness_witness`, `declared_evolutions`, and
`yoneda_observer_diff`.

These patterns therefore fire at the **bundle** phase, when the
audit gate has access to the full project plus the
modal-temporal samples supplied by the audit harness.

This page paraphrases each entry's predicate from
`crates/verum_kernel/src/arch_anti_pattern.rs`. For the catalog's
overall structure see [Anti-pattern overview](./overview.md). For the
MTAC primitives themselves see [the MTAC architecture page](../mtac.md).

---

## AP-027 — TemporalInconsistency {#ap-027}

**Severity:** error · **Phase:** bundle · **Band:** mtac

**Predicate.** `forall (t1, shape1), (t2, shape2) ∈
DiagnosticContext.temporal_samples.
shape1.foundation == shape2.foundation`. Across every pair of
sampled time-points (when at least two samples are provided), the cog's
foundation must remain stable.

**Why it matters.** An MTAC `Always(Φ)` invariant requires `Φ`
to hold at every future time-point. Foundation stability is the
canonical instance of this for architecture: a cog that is HoTT
at `t₀` and Cubical at `t₁` has two distinct meta-theoretic foundations,
and any theorem cited across the temporal boundary loses its
meta-theoretic strength.

**Diagnostic.**
```text
ATS-V-AP-027 [error] in cog `my_app.alpha`:
  Foundation drifts across time samples (detected at "future")
  An MTAC `Always(Φ)` invariant requires the foundation to be stable across
  all time points. This cog's temporal samples show foundation drift
  between time points.
```

**Remediation.** Either align the foundation across the
trajectory (keep one foundation across time samples), or declare an
explicit foundation bridge via `@arch_corpus(foundation_bridges: [...])`
or `@framework(bridge_corpus, ...)`.

---

## AP-028 — CounterfactualBrittleness {#ap-028}

**Severity:** warning · **Phase:** bundle · **Band:** mtac

**Predicate.** `forall pair ∈
DiagnosticContext.counterfactual_pairs.
!pair.stability_invariants.is_empty()`. Every declared counterfactual
decision pair must specify at least one stability invariant that is
evaluated across the base and alternative decisions.

**Why it matters.** Counterfactual brittleness is the architectural
analogue of claiming stability from absence of evidence: a decision swap
with an empty `stability_invariants` list asserts nothing about what
survives when an alternative decision is chosen.

**Remediation.** Populate `stability_invariants` on each
`CounterfactualPair` (for example `[ArchProposition.PublicApiUnchanged,
ArchProposition.FoundationStable]`) and verify that every listed
invariant holds under both decisions via the counterfactual evaluator.

---

## AP-029 — MissedAdjoint {#ap-029}

**Severity:** warning · **Phase:** bundle · **Band:** mtac

**Predicate.** `DiagnosticContext.refactorings_without_adjoint.is_empty()`.
Every declared refactoring must have its inverse adjoint pair declared
(via `AdjunctionWitness` in [`core.architecture.mtac`](../mtac.md)).

**Why it matters.** Refactorings are functors `F: Old → New`.
A refactoring without its right-adjoint `G: New → Old` cannot
be undone — the architecture loses optionality. Every
canonical refactoring (`Inline ⊣ Extract`, `Specialise ⊣ Generalise`,
`Decompose ⊣ Compose`, `Strengthen ⊣ Weaken`) is an adjoint pair;
declaring only one half violates the reversibility discipline.

**Remediation.** Pair each refactoring with its adjoint counterpart in
[`AdjunctionWitness`](../adjunctions) (`forward_name`, `backward_name`,
`preserved`, and `gained`), or mark the evolution explicitly as
irreversible (`Reversibility.Irreversible`).

---

## AP-030 — UniversalPropertyViolation {#ap-030}

**Severity:** error · **Phase:** bundle · **Band:** mtac

**Predicate.** `DiagnosticContext.claimed_universal_property.is_some() ⇒
DiagnosticContext.uniqueness_witness.is_some()`. Every claimed
universal-property uniqueness must carry a witness.

**Why it matters.** Universal-property claims ("this is the
unique cog satisfying X") are stronger than existential
claims; without a uniqueness witness, the cog cannot serve as a
Yoneda-canonical model.

**Remediation.** Either supply `uniqueness_witness` alongside the
universal-property claim, or weaken the claim to existential.

---

## AP-031 — PhantomEvolution {#ap-031}

**Severity:** warning · **Phase:** bundle · **Band:** mtac

**Predicate.** `forall e : ArchEvolution ∈
DiagnosticContext.declared_evolutions.
!e.trigger.is_empty() ∧ e.trigger != "never"`. Every declared evolution
path must carry a concrete, satisfiable trigger rather than an empty
string or `"never"`.

**Why it matters.** A phantom evolution is an evolution path
the architecture *declares* with a trigger that can never fire. It
misleads human reviewers and automated tools into assuming an upgrade
path exists when the system can never reach the trigger.

**Remediation.** Either provide a concrete trigger condition on the
`ArchEvolution` entry or remove the evolution declaration.

---

## AP-032 — YonedaInequivalentRefactor {#ap-032}

**Severity:** error · **Phase:** bundle · **Band:** mtac

**Predicate.** `forall (observer, equivalent) ∈
DiagnosticContext.yoneda_observer_diff. equivalent == true`, and (under
the AT-3 closure check `check_yoneda_canonical_roster_complete_v`) every
claimed `equivalent: true` verdict in `yoneda_verdicts_claimed` must
cover all five canonical observers (`EndUser`, `PeerCog`, `Stakeholder`,
`Auditor`, `Adversary`).

**Why it matters.** By the architectural Yoneda principle, two
architectures are Yoneda-equivalent iff every canonical observer's
projection agrees (see [`core.architecture.yoneda`](../operationalisation.md#2-10-core-architecture-yoneda)).
A refactoring claimed Yoneda-equivalent while changing the projection
for any observer — or omitting canonical observers from the check — is
an unsound equivalence claim.

**Remediation.** Either update the refactoring so all five canonical
observers (`observer_full_canonical_roster()`) agree, or downgrade the
claim to a weaker structural relation and notify affected observers.

---

## See also

- [Anti-pattern catalog overview](./overview.md) — indexing page with
  the full 46-entry table and the proof-honesty band (AP-041..AP-046).
- [Capability / composition core (AP-001..AP-010)](./classical.md)
- [Boundary / lifecycle / capability ontology + CVE articulation-hygiene (AP-011..AP-026 + AP-033..AP-040)](./articulation.md)
- [MTAC architecture page](../mtac.md) — modal-temporal primitives
  extended by this band.
- [Adjunctions](../adjunctions.md) — formal backing for
  AP-029 `MissedAdjoint`.
- [Counterfactual reasoning](../counterfactual.md) — formal backing for
  AP-028 `CounterfactualBrittleness`.
