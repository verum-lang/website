---
sidebar_position: 3
title: "CVE — seven configurations"
description: "The truth-table over the C/V/E axes that produces exactly the seven canonical CVE symbols. Why no other cells map to stable statuses."
slug: /docs/architecture-types/cve/seven-configurations
---

# CVE — seven configurations

## Document CVE self-application {#document-cve-declarations}

```verum
ShapeDeclarations {
    purpose: Maybe.Some(Purpose {
        role: "C/V/E truth-table specification + deciding rule + universal-removal predicate",
        k_min: CveThresholdK.FullWitness,
        v_min: CveThresholdV.NamedCertification,
        e_min: CveThresholdE.StructurallyReady,
    }),
    substrate:      Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
    anchoring:      Maybe.Some(FormalAnchoring.CurryHowardLawvere),
    e_sense:        Maybe.Some(ExecutabilitySense.StructuralReadiness),
    self_reference: Maybe.None,
}
```

`Lifecycle`: `[T]` Theorem of seven-cell closure — the
27-cell configuration space $\mathcal{M}^3$ where
$\mathcal{M} = \{\checkmark, \blacklozenge, \times\}$ collapses
under the migration map to the productive configurations of §1
(six productive glyphs, plus the `[✗]` Retracted meta-state outside
$\mathcal{M}^3$). Constructive witness: §9 below enumerates all 27
cells with their explicit migration targets. Verifier: cross-side
pin `pin_seven_configurations_closure_exhaustive` in
`crates/verum_kernel/tests/k_arch_v_alignment.rs` re-runs the case
analysis at test time. Executable: the witness function
`seven_configurations_closure_witness(c, v, e)` in
`core/architecture/types.vr` (mirrored in
`crates/verum_kernel/src/arch.rs`) returns the canonical productive
glyph for any input cell.

The three axes C / V / E each take three values (present /
partial-or-conditional / absent), producing a 27-cell space.
Of those 27 cells, only **seven are productive** in practice —
the rest are either incoherent (a verifiable claim with no
constructor is degenerate) or unstable (an executable claim
that has no constructor is operationally a stub).

The seven productive cells are the seven canonical CVE
configurations. This page lays out the truth-table semantics,
shows why the non-productive cells are filtered, and gives a
worked example for each productive cell.

## 1. The seven productive configurations

| # | C | V | E | Glyph | Status |
|---|---|---|---|---|---|
| 1 | present | present | present | `[T]` | Theorem |
| 2 | present | trivial | present | `[D]` | Definition |
| 3 | conditional | conditional | conditional | `[C]` | Conditional |
| 4 | present | external | present | `[P]` | Postulate |
| 5 | partial | absent | absent | `[H]` | Hypothesis |
| 6 | absent | absent | absent | `[I]` | Interpretation |
| 7 | n/a | n/a | n/a | `[✗]` | Retracted |

Each productive cell answers a distinct *engineering question*.

## 2. Cell 1 — C∧V∧E = `[T]` Theorem

**Question:** *is this artefact load-bearing?*

A `[T]` Theorem is the strongest possible status. All three
axes are positive: a constructor exists, a check exists, and the
artefact reduces to executable code. Theorem-class artefacts may
be cited from any context and may be extracted to any target.

**Worked example:** a `@verify(certified)` implementation of
in-place or functional `List<T>` reversal (such as `List.reverse`
paired with `ensures` contracts proving length preservation and
element-order inversion) that compiles to a runnable AOT binary
satisfying both properties.

## 3. Cell 2 — C∧trivial(V)∧E = `[D]` Definition

**Question:** *is this a boundary or a theorem?*

A `[D]` Definition establishes a boundary by fiat. There is no
theorem to prove (the V axis is *trivial* — the artefact is its
own check). The constructor is present (the definition itself).
The E axis is present in the trivial sense (definitions reduce
to themselves).

**Worked example:** `type Probability is Float { 0.0 <= self &&
self <= 1.0 };`. The refinement establishes the boundary; no
theorem is being asserted at this layer.

The "trivial" cell on the V axis is what distinguishes
definitions from theorems. A definition's verifier is "the
definition matches its declared shape" — a tautology. A
theorem's verifier is a non-trivial decision procedure.

## 4. Cell 3 — cond(C)∧cond(V)∧cond(E) = `[C]` Conditional

**Question:** *under what assumptions does the artefact hold?*

A `[C]` Conditional is `[T]`-class *relative to listed
assumptions*. Outside the assumptions, the artefact is undefined.
Inside, it reads as a `[T]` Theorem.

**Worked example:** `fn realpath(path: &Text) -> Result<Text,
Error>` is a Theorem-class artefact *conditional on* the host OS
satisfying POSIX `realpath(3)` semantics. Outside POSIX, the
artefact is undefined.

The audit chronicle records the conditions verbatim, so an
auditor verifying the conditions externally can lift the cog's
verdict from `[C]` to `[T]` for that audit's specific scope.

## 5. Cell 4 — C∧external(V)∧E = `[P]` Postulate

**Question:** *is this internally proved or externally cited?*

A `[P]` Postulate has the C and E axes positive (a constructor
exists, the artefact runs) but the V axis is *external* — the
verification is delegated to a trusted external base via
citation.

**Worked example:** the trusted-base kernel rule `K-Universe-Ascent`
is a `[P]` Postulate cited under `@framework(verum_internal_meta,
"K-Universe-Ascent")`. The verification is *external* in the
sense that the rule's soundness is admitted from the meta-theory
rather than internally re-derived.

The external/internal V distinction is real. A claim verified
*internally* by proof-certificate replay is `[T]`; a claim verified
*externally* by citation is `[P]`. The two have different audit
chronicle treatments.

## 6. Cell 5 — partial(C)∧absent(V)∧absent(E) = `[H]` Hypothesis

**Question:** *is this speculation, draft, or production?*

A `[H]` Hypothesis has only *partial* C — the artefact is
*formulated* but not realised. The V and E axes are absent. A
Hypothesis is designed to carry a maturation plan
([`@plan(...)`](../primitives/lifecycle.md#4-6-hypothesis-confidence-confidencelevel-h)),
checked by
[`AP-034 HypothesisWithoutMaturationPlan`](../anti-patterns/articulation.md#ap-034).
(In the current compiler pass, `@plan(...)` is not yet parsed into
`DiagnosticContext.has_plan_attribute`, so `AP-034` currently fires on
every `Lifecycle.Hypothesis` cog regardless of an attached `@plan(...)`
attribute.)

**Worked example:** a research cog `my_app.experimental.zk_proof`
formulates a future zero-knowledge-proof feature but has no
implementation, no tests, and no proof. The cog is `[H]`
`Lifecycle.Hypothesis(ConfidenceLevel.High)` accompanied by its
maturation plan (`@plan(target: "v0.5", ...)`).

## 7. Cell 6 — absent(C)∧absent(V)∧absent(E) = `[I]` Interpretation

**Question:** *is this anything more than prose?*

A `[I]` Interpretation has *all three axes absent*. It is descriptive
prose only — written down, but not realised, verified, or extracted.

`[I]` Interpretations are **transitional only**. Mature corpora
contain zero `[I]` entries; in `strict: true` mode or inside a
mature corpus, declaring a cog `[I]` triggers
[`AP-035 InterpretationInMatureCorpus`](../anti-patterns/articulation.md#ap-035).

**Why the status exists at all:** during exploration, some
artefacts are written down before any of C/V/E is realised.
Naming the status `[I]` rather than "todo" or "draft" forces
explicit transition rather than silent decay.

## 8. Cell 7 — n/a = `[✗]` Retracted

**Question:** *what was tried and rejected?*

A `[✗]` Retracted is not a CVE configuration; it is the
*negation* of the configuration space. The artefact has been
deliberately withdrawn — refuted, deprecated, scope-removed.
The record is preserved as a *negative example* in the audit
chronicle.

Citing a `[✗]` cog is
[`AP-033 RetractedCitationUse`](../anti-patterns/articulation.md#ap-033).

**Worked example:** a cog implementing legacy DES encryption is
retracted with reason "weak primitive — deprecated by NIST SP
800-131A" and replacement `my_app.crypto.aes256_gcm`.

## 9. Closure theorem — exhaustive case analysis {#closure-theorem}

> **Theorem (CVE seven-cell closure).** Let
> $\mathcal{M} = \{\checkmark, \blacklozenge, \times\}$ denote
> the per-axis modes (`CveAxisMode.Positive`, `Partial`, `Absent`).
> The configuration space $\mathcal{M}^3$ has 27 cells. Every cell
> migrates uniquely under `seven_configurations_closure_witness`
> to one of the six productive glyphs in §1 (`[T]`, `[D]`, `[C]`,
> `[P]`, `[H]`, `[I]`), while the seventh glyph `[✗]` Retracted
> lies outside $\mathcal{M}^3$ as a meta-state (deliberate
> withdrawal).

The proof is by exhaustive case analysis on $\mathcal{M}^3$.
Case modes:
- $\checkmark$ (`Positive`) — axis positive (constructor present,
  verifier present, executable);
- $\blacklozenge$ (`Partial`) — axis partial (formulated witness,
  conditional verification, external delegation, or
  trivial-by-definition);
- $\times$ (`Absent`) — axis absent.

The migration map is operational: each cell either *coincides*
with a productive cell or *migrates* to one when the artefact
is matured (per the [deciding rule §10](#deciding-rule)).

| # | C | V | E | Witness glyph | Reason |
|---|---|---|---|---|---|
| 1 | $\checkmark$ | $\checkmark$ | $\checkmark$ | `[T]` Theorem | full closure — coincides with cell 1 of §1 |
| 2 | $\checkmark$ | $\checkmark$ | $\blacklozenge$ | `[C]` Conditional | partial E lifts to E-conditional under stated environment |
| 3 | $\checkmark$ | $\checkmark$ | $\times$ | `[C]` Conditional | pencil-and-paper proof; condition records the missing extractor |
| 4 | $\checkmark$ | $\blacklozenge$ | $\checkmark$ | `[C]` (default; specialises to `[D]` or `[P]` by V-partial kind) | partial V triages by the kind of partiality — see the V-partial sub-classification below |
| 5 | $\checkmark$ | $\blacklozenge$ | $\blacklozenge$ | `[C]` Conditional | both V and E partial; the conjunction reads as conditional closure |
| 6 | $\checkmark$ | $\blacklozenge$ | $\times$ | `[C]` Conditional | conditional closure recording V-partial and E-absent state |
| 7 | $\checkmark$ | $\times$ | $\checkmark$ | `[H]` Hypothesis | running code without verification — downgraded to `[H]` with a maturation plan until proved |
| 8 | $\checkmark$ | $\times$ | $\blacklozenge$ | `[H]` Hypothesis | constructor present, no V, partial E — speculative implementation with no spec |
| 9 | $\checkmark$ | $\times$ | $\times$ | `[H]` Hypothesis | constructor without V or E — bare formulation that compiles |
| 10 | $\blacklozenge$ | $\checkmark$ | $\checkmark$ | `[C]` Conditional | partial C reads as conditional construction (typed schema or bounded reference impl) |
| 11 | $\blacklozenge$ | $\checkmark$ | $\blacklozenge$ | `[C]` Conditional | partial C and E with V present — conditional closure |
| 12 | $\blacklozenge$ | $\checkmark$ | $\times$ | `[C]` Conditional | partial C, present V, absent E — proof with no execution |
| 13 | $\blacklozenge$ | $\blacklozenge$ | $\checkmark$ | `[C]` Conditional | partial C and V, present E — running prototype under assumptions |
| 14 | $\blacklozenge$ | $\blacklozenge$ | $\blacklozenge$ | `[C]` Conditional | all-partial — coincides with cell 3 of §1 |
| 15 | $\blacklozenge$ | $\blacklozenge$ | $\times$ | `[H]` Hypothesis | partial C+V, no E — a bet requiring a maturation plan |
| 16 | $\blacklozenge$ | $\times$ | $\checkmark$ | `[H]` Hypothesis | partial C, no V, present E — running prototype without spec, bet with plan |
| 17 | $\blacklozenge$ | $\times$ | $\blacklozenge$ | `[H]` Hypothesis | partial C, no V, partial E — hypothesis state |
| 18 | $\blacklozenge$ | $\times$ | $\times$ | `[H]` Hypothesis | partial C alone — coincides with cell 5 of §1 |
| 19 | $\times$ | $\checkmark$ | $\checkmark$ | `[I]` Interpretation *(transitional)* | V and E without C is a runtime check without a constructive witness; must add C-witness or remove |
| 20 | $\times$ | $\checkmark$ | $\blacklozenge$ | `[I]` *(transitional)* | same as cell 19 with weaker E — must mature or be removed |
| 21 | $\times$ | $\checkmark$ | $\times$ | `[I]` *(transitional)* | V alone is empty operationally; transitional |
| 22 | $\times$ | $\blacklozenge$ | $\checkmark$ | `[I]` *(transitional)* | E without C is a black-box artefact; must mature into `[H]` (with C-plan) or be removed |
| 23 | $\times$ | $\blacklozenge$ | $\blacklozenge$ | `[I]` *(transitional)* | partial V and E without C — descriptive only |
| 24 | $\times$ | $\blacklozenge$ | $\times$ | `[I]` *(transitional)* | partial V alone — descriptive |
| 25 | $\times$ | $\times$ | $\checkmark$ | `[I]` *(transitional)* | running code without spec or witness — must mature into `[H]` with a maturation plan (`@plan(...)`) |
| 26 | $\times$ | $\times$ | $\blacklozenge$ | `[I]` *(transitional)* | partial E alone — descriptive |
| 27 | $\times$ | $\times$ | $\times$ | `[I]` Interpretation | empty cell — coincides with cell 6 of §1 |
| $\bot$ | n/a | n/a | n/a | `[✗]` Retracted | meta-state outside $\mathcal{M}^3$: deliberate withdrawal; record preserved as negative example |

**V-partial sub-classification (used in cell 4):**

| V-partial mode | Migrates to |
|---|---|
| `trivial` (definition by fiat) | `[D]` Definition (cell 2 of §1) |
| `external` (delegated to a trusted citation) | `[P]` Postulate (cell 4 of §1) |
| `conditional` (under stated assumptions) | `[C]` Conditional (cell 3 of §1) |

**Closure (proof end).** Every cell of $\mathcal{M}^3$ has been
assigned a unique productive migration target. The direct
representatives in $\mathcal{M}^3$ are cells 1 (`[T]`), 4 (`[D]` /
`[P]` / `[C]` depending on V-partial kind), 14 (`[C]`), 18 (`[H]`),
and 27 (`[I]`); all other cells are *transitional* and the deciding
rule (§10) drives them either to a productive cell (via Action A —
replenishment, or Action B — downgrade) or to withdrawal/removal
(Action C). Together with the `[✗]` Retracted meta-state, the
seven configurations of §1 are the **stable attractors** of the
entire configuration space. ∎

The Verum-side closure witness is
`seven_configurations_closure_witness(c, v, e)` in
`core/architecture/types.vr` (returns the most general productive
glyph — `[C]` for V-partial — for any input cell), mirrored at
`crates/verum_kernel/src/arch.rs::seven_configurations_closure_witness`,
and pin-tested by `pin_seven_configurations_closure_exhaustive` in
`crates/verum_kernel/tests/k_arch_v_alignment.rs`.

## 10. The deciding rule — three actions {#deciding-rule}

When CVE-closure is **violated relative to the artefact's
declared purpose** (see
[audit termination](./overview.md#purpose-disclosure)) the
audit applies one of three deciding actions. If the declared
purpose is satisfied and there is no defect relative to it, no
action is applied — the artefact is preserved as-is and the
audit closes (the [fourth resolution](./overview.md#purpose-disclosure):
preservation without change).

### Action A — Replenishment of the missing component

If the missing component can be built in reasonable time, it
is built.

- **Mathematics example.** *"There exists a fixed point of the
  operator $\mathcal{T}$"* with contracting $\mathcal{T}$
  satisfies axis V (Banach's theorem) but not axis C (no
  explicit witness). Replenish: state the iterative procedure
  $x_{n+1} = \mathcal{T}(x_n)$ and prove convergence; the limit
  point is the constructive witness, and axis E follows
  automatically. Configuration V → CVE⁺.
- **Software engineering example.** A specification asserts an
  API without a reference implementation: axis C is violated.
  Replenish: write a reference implementation, validate via the
  test battery. Configuration V → CVE⁺.
- **Legal system example.** A statute declares a right without a
  procedure of realisation: axis E is violated. Replenish:
  develop an application procedure, ratify via subordinate
  legislation. Configuration CV → CVE⁺.

### Action B — Status downgrade

If replenishment is not possible in reasonable time, the
artefact's status is downgraded to one that reflects the actual
configuration. A hypothesis without proof or counterexample
goes to status `[H]` (or its domain analogue: a backlog item, an
open scientific question, a pending bill).

### Action C — Deletion

If neither replenishment nor downgrade yields a sensible
outcome, the artefact is deleted. The canonical case: a
metaphysical assertion *"X is Y"* without specifying the
category in which the identification occurs and without a
formal functor between the concepts has no CVE configuration.
Delete.

### Universal removal of unclear-status assertions

Every CVE-L5 corpus claiming `[T]`-mature aggregate status
eliminates assertions **without a definite CVE-L0 configuration**.
The mechanism specialises by domain: in mathematical theory,
CVE-L0 assertions of status `[I]` are removed before the canonical
edition; in software engineering, *"TODO: figure out"* comments
are cleared before release; in legal systems, norms lacking a
definite application procedure are removed at codification; in
standards, vague phrasings are removed at finalisation. The
CVE-L5 maturity predicate is: **every CVE-L0 artefact in the
corpus has a precisely determined CVE configuration, fixed by an
explicit status from the
[seven-symbol taxonomy](./seven-symbols.md)**.

### Solving rule, in tabular form

Per the [audit protocol](../audit-protocol.md#purpose-termination)
(where `C` corresponds to `CveThresholdK` on the Verum/kernel
threshold types):

| Configuration of C / V / E answers | Action |
|---|---|
| All three "yes" | CVE-closed, mature status, preserve |
| Two "yes" + one "no" or "partial" | Action A (replenish) or Action B (downgrade) |
| One "yes" + two "no" or "partial" | Action B (downgrade to hypothesis) or Action C (delete) |
| All three "no" | Action C (delete) |

The deciding rule is uniform across domains; only the
"yes" / "partial" / "no" criteria for each axis vary by domain.

## 11. The truth-table is *closed*

Adding a new productive configuration would require either a new
combination of C/V/E modes or a new mode on one of the axes
(beyond present / partial / conditional / external / absent).
Verum's design constraint is that the seven configurations are
*closed*: no new variant is admitted without a corresponding
extension to the C/V/E modes.

This closure is the *frame's C-positiveness at L6* — the CVE
framework, asked of itself, answers "the seven canonical
configurations are exactly the productive cells of the truth
table". A new configuration would falsify the answer.

## 12. Cross-references

Relation markers per the convention introduced in
[three-axes §5](./three-axes.md#5-cross-references):

- *frame:* [CVE overview](./overview.md) — the universal frame.
- *frame:* [Three axes](./three-axes.md) — the C / V / E
  dimensions whose truth-table this page enumerates.
- *specialisation:* [Seven canonical symbols](./seven-symbols.md)
  — glyph reference for the seven cells.
- *refinement:* [Seven layers](./seven-layers.md) — layered
  application of CVE through the same configurations.
- *refinement:* [Articulation hygiene](./articulation-hygiene.md)
  — CVE-L6 register-prohibition discipline.
- *operationalisation:* [Lifecycle primitive](../primitives/lifecycle.md)
  — the ATS-V primitive that carries the seven glyphs.
