---
sidebar_position: 9
title: "CVE — Constructive / Verifiable / Executable primitives"
description: "The CVE-side of ATS-V: Purpose declarations with K/V/E thresholds, ShapeDeclarations carrier, CognitiveSubstrate / FormalAnchoring / ExecutabilitySense classifiers, SelfReferenceWitness with FixpointClass. Every value a cog can put under declarations: ShapeDeclarations { ... }."
slug: /docs/architecture-types/primitives/cve
---

# CVE — Constructive / Verifiable / Executable primitives

ATS-V's eight per-cog primitives ([Capability](./capability.md) …
[Shape](./shape.md)) describe **what a cog does**. The **CVE primitives**
described on this page describe **how the cog attests to its
discharge** — what it claims is constructively *present*, what it claims
is verifiably *checked*, and what it claims is executably *ready*.

The CVE machinery is what turns architectural intent into auditable
obligation. A cog declaring `lifecycle: Lifecycle.Theorem("v1.0")` is
making a claim; its `CveClosure` plus its `ShapeDeclarations` record
the discharge citations and the K / V / E thresholds that bound the
audit of that claim.

This page is the **primitive entry point** for CVE — every variant,
every smart constructor, and every threshold ladder in
`core.architecture.types` (mirrored in `verum_kernel::arch`). For the
conceptual framework (the seven-symbol Lifecycle taxonomy, the
seven-layer audit protocol, and the three-axis CVE closure), see the
[`cve/`](../cve/overview.md) subdirectory.

## 1. The carrier — `ShapeDeclarations`

Every `@arch_module(...)` declaration may include a top-level
`declarations: ShapeDeclarations { ... }` field. The carrier record:

```verum
public type ShapeDeclarations is {
    purpose:        Maybe<Purpose>,
    substrate:      Maybe<CognitiveSubstrate>,
    anchoring:      Maybe<FormalAnchoring>,
    e_sense:        Maybe<ExecutabilitySense>,
    self_reference: Maybe<SelfReferenceWitness>,
};
```

All five fields are `Maybe<...>` — every CVE declaration is
**optional** in soft mode (`shape_declarations_empty()` fills every
slot with `Maybe.None`). Cogs in early Lifecycle stages (`Hypothesis`,
`Postulate`) may omit `declarations`; in `strict: true` mode, omitting
`purpose` triggers
[`AP-037 BoundlessAudit`](../anti-patterns/articulation.md#ap-037), and
for a strict `[T]` `Theorem` cog, omitting `substrate` triggers
[`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038).

Five fields, five distinct concerns:

| Field | Question it answers |
|---|---|
| `purpose`        | What is this cog's role, and what minimum K/V/E thresholds terminate its audit? |
| `substrate`      | Which cognitive mode of articulation does the cog adopt — analytic-decompositional, holistic-relational, action-centric, or tradition-transmitting? |
| `anchoring`      | Which formal tradition underwrites the tri-axis closure — Curry-Howard-Lawvere, automata theory, control theory, distributed protocols, functional systems, or institutional design? |
| `e_sense`        | Which sense of "executable" applies — structural readiness (canonical for CVE-E), current execution, or post-factum chronicle? |
| `self_reference` | If the cog exhibits a self-referential shape, which operator `T_X`, fixed point `Fix(T_X)`, and fixed-point theorem (`Banach` / `Tarski` / `Adamek` / `Custom`) discharge it? |

## 2. `Purpose` — role + K/V/E thresholds

```verum
public type Purpose is {
    role:   Text,
    k_min:  CveThresholdK,
    v_min:  CveThresholdV,
    e_min:  CveThresholdE,
};
```

A `Purpose` is the cog's **audit-termination contract**. The `role`
field is a concise human-readable label for the cog's role, and the
three threshold fields state the minimum K / V / E levels sufficient to
close the audit for that role. When omitted in soft mode,
`purpose_default()` supplies `role: "unspecified"` with thresholds
`(FullWitness, TypecheckPlusTests, StructurallyReady)`.

### 2.1 The K-axis — Constructive

```verum
public type CveThresholdK is
    | FullWitness            // explicit, computable, first-class witness
    | TypedSchema            // typed schema with parameters is sufficient
    | ReferenceImplBounded;  // bounded reference implementation is sufficient
```

Reading: how *constructively present* must the artefact be for its role?

| K-threshold | Reading | Typical use |
|---|---|---|
| `FullWitness`            | An explicit, computable, first-class constructive witness with no holes. | Theorem-grade cogs with formal witnesses |
| `TypedSchema`            | A schema with typed parameters is sufficient (for example, a generic interface under type constraints). | Most production stdlib cogs |
| `ReferenceImplBounded`   | A reference implementation bounded to a stated domain is sufficient. | Early-stage or bounded-domain cogs |

### 2.2 The V-axis — Verifiable

```verum
public type CveThresholdV is
    | FullFormalProof
    | TypecheckPlusTests
    | NamedCertification;
```

Reading: by what verification threshold does the audit close on V?

| V-threshold | Reading | Typical use |
|---|---|---|
| `FullFormalProof`     | A kernel-checked machine proof in the chosen meta-theory discharges the cog's claims. | Cryptographic primitives, kernel soundness |
| `TypecheckPlusTests`  | Verum's type checker plus a named test battery with declared coverage. | Most stdlib cogs |
| `NamedCertification`  | Passage of a named external audit or conformance suite (such as FIPS or Common Criteria). | Compliance-grade primitives |

### 2.3 The E-axis — Executable

```verum
public type CveThresholdE is
    | StructurallyReady
    | DeployedInOneEnv
    | FunctorialOnly;
```

Reading: in what sense of executability (within the canonical
`StructuralReadiness` frame) must the cog close on E?

| E-threshold | Reading | Typical use |
|---|---|---|
| `StructurallyReady`  | Deployable in any environment of the declared class. | Portable library and production cogs |
| `DeployedInOneEnv`   | Deployability in one specific target environment is sufficient. | Environment-bound services and integrations |
| `FunctorialOnly`     | A functor in a category is sufficient; no standalone runtime deployment is required. | Pure mathematical or meta-theoretic cogs |

### 2.4 Composing the three thresholds

The three thresholds together form a **(K, V, E) triple** that bounds
the audit. A cog declaring
`Purpose { role: "...", k_min: FullWitness, v_min: FullFormalProof, e_min: StructurallyReady }`
commits to the strongest portable discharge.

Conventional compositions:

| Cog kind | Typical (K, V, E) |
|---|---|
| Stdlib production cog | `(TypedSchema, TypecheckPlusTests, StructurallyReady)` |
| Environment-bound service | `(TypedSchema, TypecheckPlusTests, DeployedInOneEnv)` |
| Cryptographic primitive | `(FullWitness, FullFormalProof, StructurallyReady)` |
| Pure theory cog       | `(FullWitness, FullFormalProof, FunctorialOnly)` |
| Exploratory cog       | `(ReferenceImplBounded, TypecheckPlusTests, StructurallyReady)` |

## 3. `CognitiveSubstrate` — explanation style

```verum
public type CognitiveSubstrate is
    | AnalyticDecompositional
    | HolisticRelational
    | ActionCentric
    | TraditionTransmitting;
```

Four canonical substrates. CVE itself operates under
`AnalyticDecompositional`; alternative substrates are co-equal in their
proper domains of validity, and self-disclosing the substrate is part
of CVE operational hygiene:

| Substrate | Reading | Audit focus |
|---|---|---|
| `AnalyticDecompositional` | Artefact decomposed into separate K / V / E projections whose verdicts assemble. | Type structure, decomposition discipline (CVE default) |
| `HolisticRelational`      | Artefact evaluated as a non-decomposable node in a network of relations. | Cross-cog composition, observer agreement |
| `ActionCentric`           | The action itself is the primary object (craft mastery, performance). | Capability discipline, observable runtime behaviour |
| `TraditionTransmitting`   | Identity preserved through multi-generational reproduction across a lineage. | Citation discipline, lineage alignment |

The default helper:

```verum
public fn cognitive_substrate_default() -> CognitiveSubstrate {
    AnalyticDecompositional
}
```

In strict mode, a `[T]` `Lifecycle.Theorem` cog without a declared
`substrate` triggers
[`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038).

## 4. `FormalAnchoring` — proof-theoretic foundation

```verum
public type FormalAnchoring is
    | CurryHowardLawvere
    | AutomataTheory
    | ControlTheory
    | DistributedProtocols
    | FunctionalSystems
    | InstitutionalDesign
    | CustomAnchoring(Text);
```

Seven variants (six named traditions plus an open escape hatch). Each
names the formal tri-register anchoring the cog's K / V / E closure:

| Anchoring | Tri-register apparatus |
|---|---|
| `CurryHowardLawvere`   | Logic ↔ types ↔ categories — the canonical anchoring for mathematical and software-engineering artefacts |
| `AutomataTheory`       | Grammars ↔ automata ↔ languages — formal languages and parsers |
| `ControlTheory`        | State equations ↔ transfer functions ↔ realisations — dynamical systems |
| `DistributedProtocols` | Specifications ↔ execution models ↔ observable traces — distributed systems |
| `FunctionalSystems`    | Afferent synthesis ↔ action program ↔ result acceptor — behavioural and cognitive physiology systems |
| `InstitutionalDesign`  | Normative structure ↔ decision procedure ↔ stabilised practices — social and governance institutions |
| `CustomAnchoring(name)`| User-registered anchoring outside the six named traditions |

Default:

```verum
public fn formal_anchoring_default() -> FormalAnchoring {
    CurryHowardLawvere
}
```

When a `[T]` `Lifecycle.Theorem` cog uses a `Foundation` outside the
six CHL-domain profiles (`ZfcTwoInacc`, `Cic`, `Mltt`, `Hott`,
`Cubical`, `Eff`) without declaring `anchoring`,
[`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039)
fires (`Error` in strict mode, `Warning` in soft mode). Note that
`@arch_module(declarations: ShapeDeclarations { anchoring: ... })`
parses the six unit variants directly via serde name resolution.

## 5. `ExecutabilitySense` — what "executable" means

```verum
public type ExecutabilitySense is
    | StructuralReadiness
    | CurrentExecution
    | PostFactumChronicle;
```

Three senses disambiguating the CVE-E axis (see
[CVE three axes §3.0](../cve/three-axes.md#three-senses)):

| Sense | Reading |
|---|---|
| `StructuralReadiness`  | The artefact admits a working representation deployable in a suitable environment. The **sole canonical sense** of CVE-E. |
| `CurrentExecution`     | The artefact is currently running in production at declaration time. Stronger than E, but not equivalent to structural redeployability. |
| `PostFactumChronicle`  | Accumulated history of past execution (material for the antifragility chronicle, not evidence of CVE-E). |

The helper `executability_sense_is_canonical_e(s: ExecutabilitySense) -> Bool`
(pinned by `executability_sense_canonical_unique()`) returns `true`
exclusively for `StructuralReadiness`.

## 6. `SelfReferenceWitness` — fixed-point discharge

When a cog's `ModuleShape` exhibits a self-referential pattern — its
own module path appears in `composes_with`, or its own path appears in
a capability target on `exposes` or `requires` — the cog must declare
a `SelfReferenceWitness` naming the operator `T_X`, fixed point
`Fix(T_X)`, and fixed-point theorem class that discharge the recursion:

```verum
public type SelfReferenceWitness is {
    operator:       Text,
    fixed_point:    Text,
    fixpoint_class: FixpointClass,
};

public type FixpointClass is {
    category:           FixpointCategory,
    endomorphism_class: EndomorphismClass,
    theorem:            FixpointTheorem,
};
```

Three sub-classifiers encode the universal-property triple
`(category, endomorphism_class, theorem)`:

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
```

`core.architecture.types` provides four smart constructors mirroring
`verum_kernel::arch::FixpointClass`:

- `fixpoint_class_banach()` → `(CompleteMetricSpace, Contracting, Banach)`
- `fixpoint_class_tarski()` → `(CompleteLattice, Monotone, Tarski)`
- `fixpoint_class_adamek()` → `(CocompleteCategory, ContinuousFunctor, Adamek)`
- `fixpoint_class_custom_fixpoint(citation: Text)` → `(CustomCategory, CustomEndomorphismClass, Custom)`

Inside `@arch_module(declarations: ShapeDeclarations { self_reference: ... })`,
`verum_kernel::arch_parse::parse_fixpoint_class` accepts these four
smart-constructor calls (for example `fixpoint_class: fixpoint_class_banach()`).

### 6.1 The three canonical theorems

| Category | Endomorphism | Theorem | Smart constructor | When to use |
|---|---|---|---|---|
| `CompleteMetricSpace` | `Contracting`        | `Banach`  | `fixpoint_class_banach()` | Contracting endomorphism in a metric space (unique converging fixed point) |
| `CompleteLattice`     | `Monotone`           | `Tarski`  | `fixpoint_class_tarski()` | Monotone operator on a complete lattice (least / greatest fixed point) |
| `CocompleteCategory`  | `ContinuousFunctor`  | `Adamek`  | `fixpoint_class_adamek()` | Continuous endofunctor on a cocomplete category (initial-algebra fixed point) |

For custom fixed-point theorems (`fixpoint_class_custom_fixpoint("...")`),
pair the citation with `@framework(...)` so
`verum audit --framework-axioms` enumerates the cited basis. (Note that
`check_self_reference_without_operator` itself checks only
`d.self_reference.is_some()` when `ctx.self_module_path` is non-empty —
it does not inspect the operator cog's lifecycle or cross-check
`@framework(...)` automatically.)

### 6.2 Non-self-referential cogs

Non-self-referential cogs leave `self_reference: Maybe.None`. In
`verum_kernel::arch_anti_pattern`,
[`AP-040 SelfReferenceWithoutOperator`](../anti-patterns/articulation.md#ap-040)
fires (`Error` in strict mode, `Warning` in soft mode) whenever
`ctx.self_module_path` is non-empty and appears in `composes_with` or in
an `exposes` / `requires` capability target while `self_reference` is
`Maybe.None`. (`ctx.self_module_path` is exercised by kernel tests and
`arch_probe`; it is not yet populated by `phase_ats_v`, `verum arch check`,
or `verum audit --arch-corpus`.)

## 7. `CveAxisMode` — per-axis presence flag

```verum
public type CveAxisMode is
    | Positive
    | Partial
    | Absent;
```

`CveAxisMode` models the three per-axis valuations across the
3³ = 27-cell configuration space `CveAxisMode³`. The total 27-arm
helper `seven_configurations_closure_witness(c, v, e) -> Text` (pinned
by `seven_configurations_closure_exhaustive()`) maps every cell to its
canonical productive CVE glyph (`"[T]"`, `"[D]"`, `"[C]"`, `"[P]"`,
`"[H]"`, or `"[I]"`; `"[✗]"` Retracted is a withdrawal meta-state
outside `CveAxisMode³`).

## 8. `CveClosure` — the dual-form record

```verum
public type CveClosure is {
    constructive:        Maybe<Text>,
    verifiable_strategy: Maybe<VerifyStrategy>,
    executable:          Maybe<Text>,
};
```

The discharge triple for the three CVE axes:

| Field | Carries |
|---|---|
| `constructive`          | Function or constructor path producing the constructive witness |
| `verifiable_strategy`   | Strategy from the strictly ordered nine-rung `VerifyStrategy` ladder: `Runtime` (0) < `Static` (1) < `Fast` (2) < `Formal` (3) < `Proof` (4) < `Thorough` (5) < `Reliable` (6) < `Certified` (7) < `Synthesize` (8) |
| `executable`            | Executable entry point or build/audit command demonstrating the witness |

Inside `@arch_module(...)`, `verum_kernel::arch_parse::parse_arch_module`
accepts both the record spelling `cve_closure: CveClosure { ... }` and
the three flat fields `cve_closure_C`, `cve_closure_V_strategy`, and
`cve_closure_E`. Helpers `cve_closure_degree(cve) -> Int` (0..=3) and
`cve_closure_is_fully_closed(cve) -> Bool` inspect closure completeness
directly. See [gradual verification](../../verification/gradual-verification.md)
for the verification ladder semantics.

## 9. Reading and writing CVE — full example

A registry handler cog declaring both `cve_closure` and full
`ShapeDeclarations`:

```verum
@arch_module(
    foundation:    Foundation.ZfcTwoInacc,
    stratum:       MsfsStratum.LCls,
    lifecycle:     Lifecycle.Theorem("v3.0"),
    cve_closure:   CveClosure {
        constructive:        Maybe.Some("verum_registry.http.handlers.publish.handle"),
        verifiable_strategy: Maybe.Some(VerifyStrategy.Formal),
        executable:          Maybe.Some("verum build"),
    },
    declarations:  ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role:   "Registry publish-flow handler — Sigstore keyless pathway",
            k_min:  CveThresholdK.TypedSchema,
            v_min:  CveThresholdV.TypecheckPlusTests,
            e_min:  CveThresholdE.DeployedInOneEnv,
        }),
        substrate:      Maybe.Some(CognitiveSubstrate.ActionCentric),
        anchoring:      Maybe.Some(FormalAnchoring.DistributedProtocols),
        e_sense:        Maybe.Some(ExecutabilitySense.StructuralReadiness),
        self_reference: Maybe.Some(SelfReferenceWitness {
            operator:       "verum_registry.publish_operator",
            fixed_point:    "verum_registry.http.handlers.publish",
            fixpoint_class: fixpoint_class_banach(),
        }),
    },
    exposes: [
        Capability.Network(NetProtocol.Http2, NetDirection.Inbound),
        Capability.Persist(PersistenceMedium.DatabaseMedium("registry")),
    ],
    requires: [
        Capability.Network(NetProtocol.Http, NetDirection.Outbound),
        Capability.Persist(PersistenceMedium.DatabaseMedium("registry")),
    ],
    strict: true,
)
module verum_registry.http.handlers.publish;
```

Reading the declaration:

- The cog carries complete `cve_closure` (`constructive`,
  `verifiable_strategy`, `executable`), satisfying `AP-010` and strict
  parse requirements.
- Its `purpose` commits to `(TypedSchema, TypecheckPlusTests,
  DeployedInOneEnv)` thresholds, satisfying `AP-037`.
- Its `substrate` is `ActionCentric`, satisfying `AP-038`.
- Its `anchoring` is `DistributedProtocols`, naming the protocol-trace
  verification discipline.
- Its `e_sense` is canonical `StructuralReadiness`.
- Its `self_reference` witness names the operator cog, fixed-point cog,
  and `fixpoint_class_banach()`, satisfying `AP-040` (`d.self_reference.is_some()`).

## 10. Stable diagnostic tags and helpers

Every CVE primitive ships pure-data tag and constructor helpers in
`core.architecture.types` (mirrored on the kernel side in
`verum_kernel::arch`):

```verum
public fn executability_sense_tag(s: ExecutabilitySense) -> Text;
public fn executability_sense_is_canonical_e(s: ExecutabilitySense) -> Bool;
public fn cognitive_substrate_tag(s: CognitiveSubstrate) -> Text;
public fn cognitive_substrate_default() -> CognitiveSubstrate;
public fn formal_anchoring_tag(a: FormalAnchoring) -> Text;
public fn formal_anchoring_default() -> FormalAnchoring;
public fn cve_threshold_k_tag(t: CveThresholdK) -> Text;
public fn cve_threshold_v_tag(t: CveThresholdV) -> Text;
public fn cve_threshold_e_tag(t: CveThresholdE) -> Text;
public fn purpose_default() -> Purpose;
public fn cve_axis_mode_tag(m: CveAxisMode) -> Text;
public fn seven_configurations_closure_witness(c: CveAxisMode, v: CveAxisMode, e: CveAxisMode) -> Text;
public fn fixpoint_class_banach() -> FixpointClass;
public fn fixpoint_class_tarski() -> FixpointClass;
public fn fixpoint_class_adamek() -> FixpointClass;
public fn fixpoint_class_custom_fixpoint(citation: Text) -> FixpointClass;
public fn fixpoint_class_tag(f: FixpointClass) -> Text;
public fn fixpoint_class_is_canonical(f: FixpointClass) -> Bool;
public fn self_reference_witness_unspecified() -> SelfReferenceWitness;
public fn shape_declarations_empty() -> ShapeDeclarations;
public fn cve_closure_degree(cve: CveClosure) -> Int;
public fn cve_closure_is_fully_closed(cve: CveClosure) -> Bool;
public fn verify_strategy_tag(s: VerifyStrategy) -> Text;
public fn verify_strategy_rank(s: VerifyStrategy) -> Int;
public fn defect_kind_tag(k: DefectKind) -> Text;
public fn resolution_tag(r: Resolution) -> Text;
```

Every tag string is pin-tested for cross-side alignment via
[`cross-side-pin`](../cross-side-pin.md).

## 11. Defaults — what happens when CVE is omitted

A cog that declares `@arch_module(...)` without a `declarations:`
field gets `declarations: Maybe.None`. At audit time, the defaults and
strict-mode rules are:

| Field | Default when omitted | Strict-mode / check behaviour |
|---|---|---|
| `purpose`        | `Maybe.None` (fallback `purpose_default()`: `FullWitness` / `TypecheckPlusTests` / `StructurallyReady`) | `strict: true` without `purpose` triggers `AP-037 BoundlessAudit` (`Error`) |
| `substrate`      | `Maybe.None` (default `AnalyticDecompositional`) | `strict: true` + `Lifecycle.Theorem` without `substrate` triggers `AP-038 ImplicitSubstrate` (`Error`) |
| `anchoring`      | `Maybe.None` (default `CurryHowardLawvere`) | `Lifecycle.Theorem` under non-CHL foundation without `anchoring` triggers `AP-039 AnchoringOverextension` (`Error` in strict, `Warning` in soft); note `parse_foundation` only accepts the 6 CHL foundations today, so `AP-039` is exercised programmatically |
| `e_sense`        | `Maybe.None` (canonical default `StructuralReadiness`) | Non-canonical senses are distinguished from CVE-E by `executability_sense_is_canonical_e` |
| `self_reference` | `Maybe.None` (non-self-referential) | Self-referential shape without witness triggers `AP-040 SelfReferenceWithoutOperator` (`Error` in strict, `Warning` in soft) when `ctx.self_module_path` is supplied (not yet wired in compiler/CLI) |

## 12. Self-application — the CVE machinery types itself

Like every ATS-V primitive, the CVE machinery types itself:
[`core.architecture.types`](https://github.com/verum-lang/verum/blob/main/core/architecture/types.vr)
declares `@arch_module(foundation: Foundation.ZfcTwoInacc, stratum:
MsfsStratum.LFnd, lifecycle: Lifecycle.Definition)` — the cog that
defines `Purpose`, `CognitiveSubstrate`, `FormalAnchoring`,
`ExecutabilitySense`, `SelfReferenceWitness`, and `ShapeDeclarations` is
itself checked by the same architectural type checker.

See [self-application](../self-application.md) for how ATS-V annotates
its own implementation.

## 13. Cross-reference

- [CVE seven-symbol Lifecycle taxonomy](../cve/seven-symbols.md)
- [CVE seven-layer audit protocol](../cve/seven-layers.md)
- [CVE seven configurations](../cve/seven-configurations.md)
- [CVE three-axis closure](../cve/three-axes.md)
- [Articulation hygiene — `FixpointClass` deep-dive](../cve/articulation-hygiene.md)
- [Architectural revisions chronicle](../cve/architectural-revisions.md)
- [Audit protocol — termination and gates](../audit-protocol.md)
- [Self-application](../self-application.md)
- [Cross-side pin tests](../cross-side-pin.md)
