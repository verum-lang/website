---
sidebar_position: 6
title: "CVE — articulation hygiene (L6)"
description: "The discipline that protects the CVE framework from anti-philosophical traps: register prohibitions, self-application audit, and the L6 layer where the framework is checked against itself."
slug: /docs/architecture-types/cve/articulation-hygiene
---

# CVE — articulation hygiene (L6)

## Document CVE self-application {#document-cve-declarations}

```verum
ShapeDeclarations {
    purpose: Maybe.Some(Purpose {
        role: "CVE-L6 articulation-hygiene discipline — register prohibitions + self-reference operator",
        k_min: CveThresholdK.FullWitness,
        v_min: CveThresholdV.NamedCertification,
        e_min: CveThresholdE.StructurallyReady,
    }),
    substrate: Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
    anchoring: Maybe.Some(FormalAnchoring.CurryHowardLawvere),
    e_sense:   Maybe.Some(ExecutabilitySense.StructuralReadiness),
    self_reference: Maybe.Some(SelfReferenceWitness {
        operator:       "the CVE-L6 hygiene check applied to this very page",
        fixed_point:    "this page surviving its own three register prohibitions",
        fixpoint_class: fixpoint_class_custom_fixpoint(
            "CVE §6.10 self-application — the framework survives its own articulation hygiene"
        ),
    }),
}
```

`Lifecycle`: `[T]` Theorem of L6 self-survival (the framework
applied to itself satisfies the three register prohibitions —
see §4 below). The `self_reference` field is non-`None`
because the page documents the very check that audits it.

The CVE framework is recursively self-applicable: it asks the
same three questions of *itself* that it asks of every other
artefact. The recursive application is what gives the framework
its load-bearing status — a frame that cannot articulate itself
in its own vocabulary is, by construction, weaker than the
artefacts it claims to classify.

**Articulation hygiene** is the discipline that protects the
self-application from a small but well-known class of philosophical
traps. The hygiene operates at CVE layer **L6** — the layer
where the framework is checked against itself.

This page documents the register prohibitions, the
self-application audit, and how Verum surfaces violations.

## 1. Why an articulation discipline?

The CVE frame is a meta-discipline. It applies to:

- ordinary code (L0),
- proof terms (L1),
- proof methods (L2),
- meta-theories (L3),
- architectural shapes (L4),
- audit reports (L5),
- the frame itself (L6).

At L6 the frame is being applied *to* the frame. This recursion
admits well-known anti-patterns drawn from philosophy of language:

- **Self-reference without operator.** Asserting "this sentence
  is constructive" without specifying *what register* the
  assertion lives in.
- **Register collision.** Mixing object-level and meta-level
  vocabulary in a single assertion.
- **Ungrounded universality.** Asserting "every claim is C-typed"
  without specifying the layer the universality applies to.

These traps are subtle. They don't surface as obvious errors
during development; they surface as *logical inconsistency in the
audit chronicle*. Articulation hygiene catches them before they
do.

## 2. The register-prohibition discipline

Verum's articulation hygiene enforces three register prohibitions
at L6:

### 2.1 Prohibition 1 — no self-reference without operator

Every CVE statement in the audit chronicle MUST specify the layer
it applies to. A statement of the form "this artefact is C-V-E"
is admissible only when the layer is explicit:

- Valid: "At CVE-L0, `add(2, 3) = 5` is C-V-E."
- Valid: "At CVE-L4, the Shape of `payment.checkout` is C-V-E."
- Invalid: "X is C-V-E." (which layer? object? proof? frame?)

Register-mixing and observer/register mismatches are caught at
the type-system level by
[`AP-006 RegisterMixing`](../anti-patterns/classical.md#ap-006)
and
[`AP-036 ObserverImpersonation`](../anti-patterns/articulation.md#ap-036),
while self-referential shapes without an explicit operator witness
trigger
[`AP-040 SelfReferenceWithoutOperator`](../anti-patterns/articulation.md#ap-040).

### 2.2 Prohibition 2 — no mixing object-level and meta-level

Within a single assertion, all terms must inhabit the same layer.
A sentence that combines L0 vocabulary with L4 vocabulary is a
register collision:

- Valid: "The function `f` (L0) has refinement type `Int { self > 0 }`."
- Valid: "The cog `payment.checkout` (L4) has Lifecycle `Theorem`."
- Invalid: "The function `f` has Lifecycle `Theorem`." — `f` is L0;
  `Lifecycle` is L4. The statement is a register collision.

### 2.3 Prohibition 3 — no ungrounded universality

Universal quantifications (∀, "every", "always") must specify
the layer they range over:

- Valid: "Every annotated cog (L4) carries a Lifecycle."
- Valid: "Every kernel rule (L1/L2) is admissible at the MSFS reflection-tower's BoundedByOneInaccessible stage (L3)."
- Invalid: "Every claim is C-typed." (over what layer? L0 alone? all
  layers?)

Ungrounded universality is the most subtle of the three: the
ungrounded statement *might* be true at every layer, but the
audit cannot mechanically verify it because the quantification
range is undefined.

## 3. The L6 audit gate

These are review criteria for audit claims. The current `verum audit --bundle`
does not implement a universal L6 self-application check over all diagnostics,
citations, and report fields. It emits execution diagnostics with
`l4_load_bearing: false`; this must not be presented as a proof that every
articulation rule was checked. See the [audit protocol](../audit-protocol.md).

Structured type-level predicates in the CVE articulation-hygiene
band (`AP-033`..`AP-040`) are implemented in
`crates/verum_kernel/src/arch_anti_pattern.rs`. During the compiler's
ATS-V phase (`phase_ats_v`), `AP-033`, `AP-035` (via `strict: true`),
`AP-037`, and `AP-038` are wired directly against parsed `@arch_module`
shapes; `has_plan_attribute` (`AP-034`), `in_mature_corpus` (`AP-035`
corpus flag), `observer_role_register_mismatches` (`AP-036`), and
`self_module_path` (`AP-040`) are not yet populated by `phase_ats_v`
(and `parse_foundation` only accepts the six CHL foundations, so
`AP-039` is currently exercised via programmatic kernel contexts and
unit/probe tests).

## 4. Self-application — does the frame survive?

The decisive test of articulation hygiene is whether the CVE
frame, when applied to itself, *satisfies* the three register
prohibitions. The answer is **yes** — by design.

The framework's self-application:

- *"Is the CVE framework constructive?"* — Yes, at CVE-L6. The
  framework is realised as Verum types and audit dispatchers.
- *"Is the CVE framework verifiable?"* — Yes, at CVE-L6. The
  manifest of CVE-glyph-to-rule is enumerable and audited.
- *"Is the CVE framework executable?"* — Yes, at CVE-L6. Every
  audit gate is a runnable subcommand.

Each answer specifies its layer (CVE-L6). Each answer's
vocabulary stays within L6. The universality is grounded in the
specific layer.

The framework therefore *survives* its own articulation hygiene.
This is the property that makes CVE suitable as a foundation
rather than a convention.

## 5. Why the prohibitions are necessary

A natural skepticism: *"if the framework survives by careful
application, why surface the prohibitions explicitly?"*

The answer: the prohibitions don't protect the framework's
*designed* use; they protect the framework's *unintended* use. A
codebase that adopts CVE may produce audit reports whose prose
violates the hygiene discipline. Without L6 review criteria,
register violations propagate silently into the audit chronicle.

The prohibitions are therefore *quality criteria on the audit
chronicle* — analogous to how the type checker is a quality gate
on source code. Both prevent silently-wrong artefacts from
reaching production.

## 6. Common L6 register-prohibition triggers

Three patterns most commonly violate the L6 review criteria:

**Trigger 1.** A diagnostic message that uses object-level
vocabulary to describe an architectural concept:

- Invalid: "This *function* has Lifecycle Theorem."
- Valid: "This *cog* has Lifecycle Theorem."

**Trigger 2.** An audit summary that aggregates across layers
without specifying the layer:

- Invalid: "Total constructive artefacts: 1024."
- Valid: "Total CVE-L0 constructive artefacts: 1024.
  Total CVE-L4 constructive artefacts: 64."

**Trigger 3.** A framework citation that lifts a result without
documenting the layer transit:

- Invalid: "Cited under `@framework(joux_2009, "Theorem 4.2")`."
- Valid: "Cited under `@framework(joux_2009, "Theorem 4.2 — generic group lower bound")`."
  (the citation specifies *what kind* of theorem at *what layer*)

The fixes for each trigger are mechanical during chronicle review
and diagnostic authoring.

## 7. The L6 ↔ CVE-AH connection

Articulation hygiene at L6 connects to the CVE articulation-hygiene
band through four load-bearing anti-patterns:

- [`AP-036 ObserverImpersonation`](../anti-patterns/articulation.md#ap-036)
  — observer role mismatches the register of the assertion content.
  Distinct from MTAC's [`AP-029 MissedAdjoint`](../anti-patterns/mtac.md#ap-029):
  `AP-029` fires on architectural decisions (a refactoring claimed
  without its inverse adjoint); `AP-036` fires on audit-chronicle
  prose where the observer register and the assertion content
  disagree.
- [`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038)
  — strict-mode `[T]` cog without a declared `CognitiveSubstrate`.
  Self-disclosure of the substrate is part of L6 hygiene; see
  [overview §4.1 substrate disclosure](./overview.md#substrate-disclosure).
- [`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039)
  — `[T]` cog under non-CHL foundation (`CustomFoundation`) without
  declared `FormalAnchoring`. The architectural law extends across
  domains only when the parallel anchoring is explicitly named;
  see [overview §4.2 formal anchoring boundary](./overview.md#anchoring-disclosure).
- [`AP-040 SelfReferenceWithoutOperator`](../anti-patterns/articulation.md#ap-040)
  — self-referential `Shape` pattern without declared
  `SelfReferenceWitness`. Operationalises the
  [self-reference discipline](#self-reference-spec) below
  ("never self-X, always operator + fixed point"). Closes
  architectural-revision open invariant **R4**.

Together, the L6 chronicle review rules cover prose-level register
collisions, while `AP-036`, `AP-038`, `AP-039`, and `AP-040` catch
type-system-level register collisions and unwitnessed
self-referential constructions.

## 8. Self-reference: operator + fixed point as type-level discipline {#self-reference-spec}

> **Section declarations.**
> `FormalAnchoring`: `CurryHowardLawvere` — Banach / Tarski / Adamek
> all live within the CHL anchoring (categorical fixed-point
> theorems). `Substrate`: `AnalyticDecompositional`. `Lifecycle`:
> `[T]` Theorem of the architectural law (operationalised via
> [`AP-040`](../anti-patterns/articulation.md#ap-040)).

The articulation-hygiene principle is a specialisation of CVE
closure to **self-referential constructs**, stated at CVE-L4
(architectural law) and operationalised at CVE-L0 through
[`AP-040 SelfReferenceWithoutOperator`](../anti-patterns/articulation.md#ap-040):

> **Principle (CVE-L4).** For every self-referential construct
> $X$ admitted at CVE-L0, the construct's identity is not the
> bare assertion "$X$ is $X$" but the fixed point
> $\mathrm{Fix}(\mathcal{T}_X)$ of an explicitly named operator
> $\mathcal{T}_X$ under a CVE-L4-cited fixed-point theorem.

The CVE decomposition:

| Axis | Realisation |
|---|---|
| **C** | the operator $\mathcal{T}_X$ is given **constructively** — an explicit transformation rule on the argument |
| **V** | the existence of the fixed point is **proved** via a fixed-point theorem: Banach for contracting operators, Tarski–Knaster for monotone, Adamek for continuous functors on cocomplete categories |
| **E** | the fixed point is **computed** — iterations $x_{n+1} = \mathcal{T}_X(x_n)$, $x = \lim x_n$ are a program |

The principle applies in every domain where self-reference
arises:

| Domain | The self-X form | Articulation hygiene |
|---|---|---|
| Mathematics | "the set of all sets not containing themselves" | operator + fixed point in a category where such a point exists and is unique |
| Software engineering | self-modifying code | type-safe metaprogramming environment; first construct the transformation operator, then find the stable point |
| Legal system | a constitution regulating its own amendment | a formal amendment procedure (operator) + the fixed point as the stable constitution surviving iterations of amendment |
| AI architecture | a self-modifying training process | meta-learning operator + fixed point as the stable architecture surviving meta-training |
| Organisational structure | an organisation restructuring itself | formal restructuring procedure (operator) + fixed point as the stable structure |

The articulation-hygiene technique is the **constructive
bypass** of the no-go theorem family (Russell, Gödel, Tarski,
Lawvere, and their generalisations). These theorems show: in a
complete system, any "self-X" formulation leads to a paradox.
The hygiene gives an operational way to work with
self-referential constructs **without** falling into paradox:
instead of "self-X", an operator and its fixed point in a
suitable category. Applicable not only in mathematics but in
any domain where analogues of these no-go theorems operate
(software systems via computability theory, legal systems via
no-go theorems on total self-validation, etc.).

The operational reading: **at CVE-L0 (object level), a
self-referential claim is admissible only when it is
re-articulated as the fixed point of an explicitly-named
operator under a CVE-L4 fixpoint-class theorem.** Every
CVE-L0 self-referential `Shape` declaration without an explicit
`SelfReferenceWitness` is operationally indistinguishable from
a Russell-paradox construction; the bare assertion "X is X"
(or its CVE-L0 analogues — a cog that cites itself in
`composes_with`, a capability targeting the cog's own holon, a
constitution that ratifies its own amendment process) triggers
[`AP-040 SelfReferenceWithoutOperator`](../anti-patterns/articulation.md#ap-040)
(`Error` in strict mode, `Warning` otherwise).

Verum operationalises this discipline through two first-class
types and one dedicated anti-pattern.

### 8.1 The two first-class types {#8-1-the-two-new-types}

#### Universal-property classifier {#fixpoint-class-universal}

Categorically, a fixed-point theorem is the assertion that for
a chosen category $\mathcal{C}$ and a chosen class of
endomorphisms $\mathcal{E} \subseteq \mathrm{End}(\mathcal{C})$,
every $\mathcal{T} \in \mathcal{E}$ has a fixed point
$\mathrm{Fix}(\mathcal{T})$ — and, where applicable, the fixed
point is unique. The type of fixed-point witnesses is therefore
indexed by the triple
$(\mathcal{C}, \mathcal{E}, \mathrm{Theorem})$:

$$
\mathrm{FixpointClass} \;\cong\;
  \sum_{\mathcal{C} : \mathrm{Cat}}
    \sum_{\mathcal{E} : \mathrm{Sub}(\mathrm{End}(\mathcal{C}))}
      \mathrm{Theorem}\bigl(\forall\, \mathcal{T} \in \mathcal{E}.\;
        \exists\, \mathrm{Fix}(\mathcal{T})\bigr).
$$

The Verum-side `FixpointClass`
(`core.architecture.types.FixpointClass`, mirrored by
`verum_kernel::arch::FixpointClass`) inhabits this universal
classifier directly: it is the record type
$(\mathrm{category}, \mathrm{endomorphism\_class}, \mathrm{theorem})$
where each component is a separate enum:

```verum
public type FixpointCategory is
    | CompleteMetricSpace
    | CompleteLattice
    | CocompleteCategory
    | CustomCategory(Text);

public type EndomorphismClass is
    | Contracting
    | Monotone
    | ContinuousFunctor
    | CustomEndomorphismClass(Text);

public type FixpointTheorem is
    | Banach
    | Tarski
    | Adamek
    | Custom(Text);

public type FixpointClass is {
    category: FixpointCategory,
    endomorphism_class: EndomorphismClass,
    theorem: FixpointTheorem,
};
```

The three named theorems — Banach, Tarski–Knaster, Adamek —
are produced by **smart constructors** that pin the canonical
$(\mathcal{C}, \mathcal{E}, \mathrm{Theorem})$ triples:

| Smart constructor | $(\mathcal{C}, \mathcal{E}, \mathrm{Theorem})$ | Uniqueness |
|---|---|---|
| `fixpoint_class_banach()` | (`CompleteMetricSpace`, `Contracting`, `Banach`) | unique |
| `fixpoint_class_tarski()` | (`CompleteLattice`, `Monotone`, `Tarski`) | existence guaranteed; uniqueness conditional |
| `fixpoint_class_adamek()` | (`CocompleteCategory`, `ContinuousFunctor`, `Adamek`) | unique up to canonical iso (initial-algebra) |
| `fixpoint_class_custom_fixpoint(citation)` | (`CustomCategory(citation)`, `CustomEndomorphismClass(citation)`, `Custom(citation)`) | as cited |

A witness is constructed ergonomically by calling
`fixpoint_class_banach()` (matching
`verum_kernel::arch::FixpointClass::banach()` on
the kernel side), while exposing the category and endomorphism
class as first-class queryable fields rather than hiding them
inside a flat tag.

The triple is **open**: other named theorems (Knaster–Tarski
lattice variant, Kleene fixed-point on dcpos, Brouwer for
continuous self-maps of compact convex sets, Lefschetz for
algebraic-topological maps, ...) are admitted via
`fixpoint_class_custom_fixpoint(citation)` carrying a
`@framework(...)` citation, enumerable through
`verum audit --framework-axioms`. As new fixed-point theorems
are added to a project's framework registry, the universal
classifier extends without modification of any enum.

Cross-side parity: every smart constructor and every component
enum variant is pin-tested by
`pin_fixpoint_class_four_canonical` in
`crates/verum_kernel/tests/k_arch_v_alignment.rs`.

**`SelfReferenceWitness`**
(`core.architecture.types.SelfReferenceWitness`) packages the
operator + fixed-point pair plus the cited fixpoint class:

```verum
public type SelfReferenceWitness is {
    operator: Text,        // path to the cog implementing T_X
    fixed_point: Text,     // path to the cog implementing Fix(T_X)
    fixpoint_class: FixpointClass,
};
```

The witness lives in `ShapeDeclarations.self_reference:
Maybe<SelfReferenceWitness>`
(`core.architecture.types.ShapeDeclarations`) alongside
`purpose`, `substrate`, `anchoring`, and `e_sense`. `AP-040`'s
predicate `check_self_reference_without_operator` in
`crates/verum_kernel/src/arch_anti_pattern.rs` enforces that any
cog whose `Shape` exhibits a self-X pattern carries a non-`None`
witness.

### 8.2 The detection rule (AP-040)

In `verum_kernel::arch_anti_pattern::check_self_reference_without_operator`
(exercised by kernel unit tests and `arch_probe`; `ctx.self_module_path`
is not yet populated by `phase_ats_v` or `verum audit --arch-corpus`),
a cog's `Shape` exhibits a **self-X pattern** when `self_path` is
non-empty and at least one of the following holds:

1. The cog's own module path (`self_path`) appears in
   `composes_with` (the most common variant).
2. A `Capability.Read` or `Capability.Write` entry in `exposes` or
   `requires` targets a resource whose tag string contains
   `self_path` (for example `Capability.Read(ResourceTag.Database("synarc.governance.constitution"))`
   from the `synarc.governance.constitution` cog).
3. A `Capability.CustomCapability(tag)` in `exposes` or `requires`
   whose tag contains `self_path` (for example `synarc:holon/<self>`).

When self-X is present, `AP-040` fires (`Error` in strict mode,
`Warning` otherwise) unless `Shape.declarations.self_reference`
carries an explicit witness.

### 8.3 Worked example — a constitution amendment cog

**Without witness (triggers AP-040 when `self_module_path` is supplied):**

```verum
@arch_module(
    foundation:             Foundation.ZfcTwoInacc,
    stratum:                MsfsStratum.LFnd,
    lifecycle:              Lifecycle.Theorem("v1.0"),
    composes_with:          ["synarc.governance.constitution"],  // SELF
    strict:                 true,
    cve_closure_C:          "synarc.governance.constitution.ratify",
    cve_closure_V_strategy: VerifyStrategy.Certified,
    cve_closure_E:          "verum audit --arch-discharges",
    // declarations omitted: strict mode triggers AP-037/AP-038, and AP-040
    // rejects the unwitnessed self-reference when self_module_path is checked
)
module synarc.governance.constitution;
```

The cog cites itself in `composes_with` (the Russell-paradox
shape: "the constitution is composed of the constitution"). Under
`check_self_reference_without_operator`, strict mode rejects the
declaration at `Error` severity.

**With witness (admitted by AP-037, AP-038, and AP-040):**

```verum
@arch_module(
    foundation:             Foundation.ZfcTwoInacc,
    stratum:                MsfsStratum.LFnd,
    lifecycle:              Lifecycle.Theorem("v1.0"),
    composes_with:          ["synarc.governance.constitution"],  // SELF, witnessed
    strict:                 true,
    cve_closure_C:          "synarc.governance.constitution.ratify",
    cve_closure_V_strategy: VerifyStrategy.Certified,
    cve_closure_E:          "verum audit --arch-discharges",
    declarations: ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role:  "Constitutional amendment ratification fixed point",
            k_min: CveThresholdK.FullWitness,
            v_min: CveThresholdV.FullFormalProof,
            e_min: CveThresholdE.StructurallyReady,
        }),
        substrate: Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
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

The witness re-articulates the bare self-X as: *the constitution
is the unique fixed point of the amendment operator under Banach's
theorem*. `AP-040` admits the cog because `self_reference` is
present; any custom fixpoint theorem supplied via
`fixpoint_class_custom_fixpoint(citation)` is paired with a
`@framework(...)` marker so `verum audit --framework-axioms`
enumerates the cited basis.

### 8.4 The discipline applied to existing chain features

Several chain-level concepts that look like self-reference are
articulated as operator + fixed point. The paths below name
modules in the **chain** project, not in the Verum compiler/stdlib
tree — none of them resolves under `core/` or `crates/`, and they
are illustrative external examples:

| Concept | Operator | Fixed point | Class |
|---|---|---|---|
| Validator-set rotation (§A2.6) | `synarc.consensus.rotation_operator` | active validator set | `fixpoint_class_tarski()` (monotone on stake-weighted lattice) |
| Holon coinductive guardedness (§L6) | `synarc.cognition.holon_operator` | self-similar holon at depth-N | `fixpoint_class_adamek()` (continuous functor on coalgebra) |
| Diakrisis canonical articulation (§A1.1) | `core.math.diakrisis.canonicalize` | unique canonical form | `fixpoint_class_banach()` (contracting on Bures metric) |
| Audit-bundle self-application (§L4) | `chain.audit.self_audit` | `[T]`-status audit cog | `fixpoint_class_custom_fixpoint("CVE chronicle self-application")` |

Each of these is a legitimate self-reference because the cog
declares the operator and fixed point explicitly. `AP-040` catches
cogs that exhibit self-reference without declaring a witness.

## 9. The discipline applied — a chronicle review example {#8-the-discipline-applied-a-real-example}

A short worked example of L6 review on chronicle prose. Suppose
an audit chronicle note contains:

```text
gate: counterfactual
verdict: "every counterfactual scenario is HoldsBoth"
```

Review against Prohibition 3 flags *ungrounded universality* —
over which scenarios? All possible scenarios, the five-entry
default battery, or custom pairs?

Rewritten with explicit scope:

```text
gate: counterfactual
verdict: "the identity_holds_both entry in the five-entry default battery reports HoldsBoth"
```

The scoped statement names the exact entry and verdict arm so an
auditor can verify the claim directly against
`target/audit-reports/counterfactual.json`.

## 10. Cross-references {#9-cross-references}

Relation markers per the convention introduced in
[three-axes §5](./three-axes.md#5-cross-references):

- *frame:* [CVE overview](./overview.md) — universal CVE
  architectural law (this page operationalises L6).
- *frame:* [Three axes](./three-axes.md) — C/V/E axes whose
  L6 self-application this page audits.
- *frame:* [Seven layers](./seven-layers.md) — where L6 sits
  in the stratification.
- *operationalisation:* [`AP-006 RegisterMixing`](../anti-patterns/classical.md#ap-006)
  and [`AP-036 ObserverImpersonation`](../anti-patterns/articulation.md#ap-036)
  — type-system counterparts for register collisions.
- *operationalisation:* [`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038)
  — substrate self-disclosure (see
  [overview §4.1](./overview.md#substrate-disclosure)).
- *operationalisation:* [`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039)
  — formal-anchoring boundary (see
  [overview §4.2](./overview.md#anchoring-disclosure)).
- *operationalisation:* [`AP-040 SelfReferenceWithoutOperator`](../anti-patterns/articulation.md#ap-040)
  — self-reference operator+fixed-point discipline (see
  [§8 above](#self-reference-spec)).
- *operationalisation:* [Audit protocol](../audit-protocol.md)
  — gate runner and scope of `--bundle` diagnostics.
