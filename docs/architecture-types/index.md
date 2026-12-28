---
sidebar_position: 1
title: "Architecture-as-Types (ATS-V)"
description: "Verum's Architectural Type System — making architecture itself a typed, compiler-checked artefact. Eight primitives, forty-six anti-patterns, dual-audience surface."
slug: /docs/architecture-types
---

# Architecture-as-Types (ATS-V)

The **Architectural Type System for Verum (ATS-V)** is the framework
that promotes architectural intent — *who can do what, across which
boundary, under which discipline* — from prose into the type system.
A diagram is a screenshot in time; an ATS-V `Shape` is a
compiler-checked obligation that travels with the code.

This page is the conceptual entry point. It introduces the eight
primitives, their compositional discipline, the canonical
46-pattern anti-pattern catalog, and the dual-audience surface
(developer-facing ergonomics + auditor-facing rigor) that ATS-V
exposes.

## Quick start {#quick-start}

Annotate a module with `@arch_module(...)`, then inspect and check its architectural shape from the CLI:

```verum
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LFnd,
    lifecycle:  Lifecycle.Definition,
    exposes:    [Capability.Read(ResourceTag.File("./config"))],
    requires:   [Capability.Read(ResourceTag.Logger)],
    at_tier:    Tier.Aot,
)
module my_app.config_loader;
```

```bash
verum arch query --at src/config_loader.vr --json  # inferred capabilities vs @arch_module pin
verum arch check src/config_loader.vr              # run the anti-pattern catalog against @arch_module
verum arch explain [COG]                           # human-readable Shape summary (currently default-Shape stub)
verum arch catalog                                 # list canonical ATS-V-AP-NNN codes
```

## 1. The drift problem

Every long-lived system carries two architectural artefacts:

- A **map** — diagrams (C4 / UML / ArchiMate), prose READMEs,
  whiteboard pictures.
- A **territory** — the running code: function signatures, module
  boundaries, runtime capabilities, deployed binaries.

The two drift apart the moment the team ships. Maps lag behind
refactors; refactors break invariants the maps codified; the
codebase becomes the only authoritative source, but the codebase
does not narrate *why* it is shaped the way it is. Reviewers must
reconstruct intent from grep, blame, and tribal memory.

ATS-V eliminates the drift by **collapsing the map into the
territory**. Architectural intent is expressed in the same surface
syntax as ordinary types — variants, records, protocols, attributes —
and is checked by the same compiler that checks `Int + Int : Int`.
There is exactly one source of truth, and it is the code.

## 2. The eight architectural primitives

Every ATS-V annotation is built from eight core per-cog primitives
(paired with the CVE attestation and corpus-level surfaces), each
expressed via existing Verum syntax. None of them introduce a new
grammar production: variants, records, attributes, and protocols
already in the language carry the entire load.

| Primitive | Carrier | Question it answers |
|-----------|---------|---------------------|
| **[Capability](./primitives/capability.md)** | `type Capability is …` (variant) | What may this cog *do*? |
| **[Boundary](./primitives/boundary.md)** | `type Boundary is { … }` (record) | What crosses the cog's edge, and under what discipline? |
| **[Composition](./primitives/composition.md)** | `composes_with: List<Text>` | Which other cogs may legally compose with this one? |
| **[Lifecycle](./primitives/lifecycle.md)** | `type Lifecycle is …` (variant) | At which stage of maturation is this artefact? |
| **[Foundation](./primitives/foundation.md)** | `type Foundation is …` (variant) | Which meta-theoretic profile does the proof corpus inhabit? |
| **[Tier](./primitives/tier.md)** | `type Tier is …` (variant) | Where does this code execute? |
| **[Stratum](./primitives/stratum.md)** | `type MsfsStratum is …` (variant) | Which logical-admissibility stratum (constructive → classical → +reflection → absolute) does it occupy? |
| **[Shape](./primitives/shape.md)** | `type ModuleShape is { … }` (kernel `Shape`) | The aggregate carrier — a `Shape` *is* a typed architectural fingerprint. |

A cog (the unit of compilation) declares its `Shape` via the
`@arch_module(...)` attribute on its `module …;` statement.

### Minimal form

```verum
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LFnd,
    lifecycle:  Lifecycle.Definition,
    exposes:    [Capability.Read(ResourceTag.File("./config")),
                 Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)],
    requires:   [Capability.Read(ResourceTag.Logger)],
    preserves:  [BoundaryInvariant.AllOrNothing,
                 BoundaryInvariant.AuthenticatedFirst],
    at_tier:    Tier.Aot,
)
module my_app.fetcher;
```

The compiler reads this as an obligation. Every authored claim —
*I require these capabilities, I expose those for composition, I
preserve these boundary invariants, I run at this tier, my proof
corpus rests on this foundation* — is checked against the actual
code body and against the surrounding graph of cogs.

### Production-grade strict form

Strict-mode production cogs supply full CVE closure alongside
[CVE primitives](./primitives/cve.md) under `declarations:`, using
canonical `Capability.<Variant>(...)` constructors in
`@arch_module(...)` attributes:

```verum
@arch_module(
    foundation:    Foundation.ZfcTwoInacc,
    stratum:       MsfsStratum.LCls,
    lifecycle:     Lifecycle.Theorem("v3.0"),
    exposes: [
        Capability.Network(NetProtocol.Http2, NetDirection.Inbound),
        Capability.Network(NetProtocol.Http, NetDirection.Outbound),
        Capability.Persist(PersistenceMedium.DatabaseMedium("postgres")),
        Capability.Persist(PersistenceMedium.Disk("s3://verum-registry-prod/")),
        Capability.Spawn(TaskLifetime.ScopedToParent),
        Capability.TimeBound(ExpirationPolicy.AfterDuration(3_600_000)),
    ],
    requires:      [],
    composes_with: [
        "core.architecture.types",
        "core.architecture.anti_patterns",
    ],
    cve_closure_C:          "verum_registry.http.handlers.publish.handle",
    cve_closure_V_strategy: VerifyStrategy.Formal,
    cve_closure_E:          "verum build",
    declarations:  ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role:   "Registry publish-flow handler — Sigstore keyless pathway",
            k_min:  CveThresholdK.TypedSchema,
            v_min:  CveThresholdV.TypecheckPlusTests,
            e_min:  CveThresholdE.StructurallyReady,
        }),
        substrate:      Maybe.Some(CognitiveSubstrate.ActionCentric),
        anchoring:      Maybe.Some(FormalAnchoring.DistributedProtocols),
        e_sense:        Maybe.Some(ExecutabilitySense.StructuralReadiness),
        self_reference: Maybe.Some(SelfReferenceWitness {
            operator:       "registry.publish(registry-cog)",
            fixed_point:    "the registry republishing itself",
            fixpoint_class: fixpoint_class_banach(),
        }),
    },
    strict: true,
)
module verum_registry.http.handlers.publish;
```

**Key field summary** (see [primitives/overview](./primitives/overview.md) for
deep-dives):

| Field | Type | Where to read |
|---|---|---|
| `foundation` / `stratum` / `lifecycle` / `at_tier` | per-cog primitives | [foundation](./primitives/foundation.md), [stratum](./primitives/stratum.md), [lifecycle](./primitives/lifecycle.md), [tier](./primitives/tier.md) |
| `exposes` / `requires` / `preserves` / `consumes` | capability lists + boundary invariants | [capability](./primitives/capability.md), [boundary](./primitives/boundary.md) |
| `composes_with` | composition graph edges | [composition](./primitives/composition.md) |
| `declarations: ShapeDeclarations` | CVE attestation surface | [cve](./primitives/cve.md) |
| `cve_closure_C` / `cve_closure_V_strategy` / `cve_closure_E` (or record `cve_closure`) | per-axis discharge citations (strict-mode required) | [cve](./primitives/cve.md), [audit-protocol](./audit-protocol.md) |
| `strict: Bool` | whether the cog enforces full CVE-closure and CVE-AH presence | [audit-protocol](./audit-protocol.md) |

## 3. Architectural type-checking — what the compiler does

A regular type checker asks: *does the value flowing into this slot
have the right type?* The architectural type checker asks the same
question one level up: *does the cog flowing into this composition
slot have the right Shape, and does the cog body stay within its
declared capability constraint?*

The check is structural, not nominal:

- **Body vs `requires`** — row-based transitive capability
  inference extracts capabilities exercised by recognized calls in
  the cog body and checks them against an explicitly authored
  `requires` list (`AP-001 CapabilityEscalation`). Omitting
  `requires` imposes no constraint; `requires: []` pins the body
  to zero required capabilities.
- **Composition (`B.requires ⊆ A.exposes`)** — if cog A's
  `Shape.exposes` contains `Capability.Read(ResourceTag.Database("ledger"))`
  and cog B's `Shape.requires` lists it, the structural composition
  check admits the handoff; otherwise composition rejects with a
  stable RFC code (`AP-018 MissingHandoff`, `AP-005 FoundationDrift`,
  …) pointing at both cogs by name.

Inspect inferred vs pinned surfaces directly with
`verum arch query --at FILE [--json]` or check a file with
`verum arch check FILE [--strict]` (see
[ATS-V-2 inference-first architecture](./ats-v2-direction.md)).

Architectural diagnostics surface under the same diagnostic
infrastructure as ordinary type errors — same span pointers, same
LSP integration, same `verum check` workflow. Architecture is no
longer a separate review pass; it is part of the compiler.

The ATS-V phase (`phase_ats_v`) runs on **every path that parses a
module** — `verum check`, `verum build`, `verum run`, single file
or project mode — the moment the module's declarations exist. A
malformed `@arch_module(...)` is itself a compile error, never
silence: an unknown field (`UnknownField`, with a spelling
suggestion), an unknown enum value (`UnknownVariant` — e.g. a
stratum outside `{LFnd, LCls, LClsTop, LAbs}`), or a missing
required argument each name exactly what the parser could not
take. A module with no `@arch_module(...)` at all passes vacuously
— annotation is opt-in, judgment of what you annotate is not.

## 4. The forty-six anti-pattern catalog

The check above is the foundation; on top of it ATS-V layers a
canonical catalog of **forty-six** architectural defects, each
registered as a predicate in `verum_kernel::arch_anti_pattern` and
mirrored in `core.architecture.anti_patterns`. The catalog
partitions into five bands:

- **Capability / composition core (`AP-001` .. `AP-010`)** —
  capability escalation, capability leak, dependency cycle, tier
  mixing, foundation drift, register mixing, transaction /
  resource straddling, lifecycle regression, CVE-closure
  completeness. See
  [classical anti-patterns](./anti-patterns/classical.md).

- **Boundary / lifecycle / capability ontology (`AP-011` .. `AP-026`)** —
  stratum admissibility, boundary invariants, dangling message
  types, unauthenticated network crossings, `@deterministic`
  discipline, linear / relevant capability flavours, missing
  handoffs, foundation downgrades, persistence and time-bound
  contracts, capability laundering, transitive lifecycle,
  declaration vs body drift, foundation-content alignment. See
  [boundary / lifecycle / capability ontology anti-patterns](./anti-patterns/articulation.md).

- **Modal-temporal (`AP-027` .. `AP-032`)** — temporal
  inconsistency, counterfactual brittleness, missed adjoint,
  universal-property violation, phantom evolution,
  Yoneda-inequivalent refactor. See
  [modal-temporal anti-patterns](./anti-patterns/mtac.md) and the
  [MTAC primitive set](./mtac.md).

- **CVE articulation-hygiene (`AP-033` .. `AP-040`)** — operationalises
  the [CVE-architecture](./cve/overview.md) load-bearing
  concepts: retracted-citation use, hypothesis without
  maturation plan, interpretation in mature corpus, observer
  impersonation, boundless audit, implicit substrate, anchoring
  overextension, self-reference without operator+fixed-point. See
  [CVE articulation-hygiene band](./anti-patterns/articulation.md#cve-articulation-hygiene-band-ap-033--ap-040).

- **Proof-honesty & anti-reward-hacking (`AP-041` .. `AP-046`)** —
  vacuous contracts (`ensures true`, `requires == ensures`,
  unsatisfiable premises), silent `admit`/`sorry` leaks, bare
  `Bool` witness fields, missing non-vacuity witnesses, uncertified
  builtins or axioms, and missing semantic negative controls. See
  [proof-honesty band](./anti-patterns/overview.md#proof-honesty-band-ap-041--ap-046).

Each anti-pattern publishes:

1. **A stable RFC code** (`ATS-V-AP-NNN`) — the code never changes
   even when the prose explanation is rewritten.
2. **A check predicate** — the formal condition under which the
   pattern triggers.
3. **An executable probe** — the smallest synthetic `Shape` +
   `DiagnosticContext` counterexample paired with the clean
   baseline in `verum_kernel::arch_probe`.
4. **A remediation recipe** — the concrete code transformation
   that resolves the defect.

The full catalog is enumerable via `verum audit --arch-discharges`
and `verum arch catalog`, and is therefore part of the corpus's
external interface, not a private compiler concern.

## 5. The CVE alignment — Constructive / Verifiable / Executable

ATS-V's `Lifecycle` primitive carries the **CVE seven-symbol
canonical taxonomy**:

| Glyph | Variant | Constructive | Verifiable | Executable |
|-------|---------|--------------|------------|------------|
| `[T]` | `Theorem(since)` | yes | yes | yes |
| `[D]` | `Definition` | yes | trivial | yes |
| `[C]` | `Conditional(conds)` | conditional | conditional | conditional |
| `[P]` | `Postulate(citation)` | yes | external | yes |
| `[H]` | `Hypothesis(confidence)` | partial | absent | absent |
| `[I]` | `Interpretation(reason)` | absent | absent | absent |
| `[✗]` | `Retracted(reason, repl)` | n/a (withdrawn) | — | — |

CVE is the *universal correctness frame* Verum applies to every
proposition, not just to architecture. A function body is CVE-typed:
*does it carry a constructor (C), does it admit a check (V), does it
reduce to executable code (E)?* A theorem statement is CVE-typed.
An architectural Shape is CVE-typed. The seven symbols are the
cross-cutting taxonomy that lets the auditor enumerate, by glyph,
exactly which slots are mature (`[T]`/`[D]`) and which still owe a
discharge (`[H]`/`[I]`).

The full CVE framework — three axes, seven configurations, seven
layers L0..L6 — is documented in:

- [CVE — three axes](./cve/three-axes.md) — Constructive, Verifiable,
  Executable as orthogonal dimensions.
- [CVE — seven configurations](./cve/seven-configurations.md) — the
  truth-table over the three axes and what each cell means.
- [CVE — seven symbols](./cve/seven-symbols.md) — the canonical
  glyph taxonomy used in Lifecycle, audit reports, and the
  dual-audience surface.
- [CVE — seven layers](./cve/seven-layers.md) — L0 (object) up to
  L6 (anti-philosophical), and why ATS-V's internal sub-layers
  L0..L7 inhabit CVE-L4 only.
- [Articulation hygiene](./cve/articulation-hygiene.md) — the
  CVE-L6 register-prohibition discipline.

## 6. Three orthogonal axes — Capability, Property, Context

Verum carries three independent dimensions that are routinely
confused. ATS-V makes the orthogonality explicit and checkable.

| Axis | Carrier | Phase | Cost | What it tracks |
|------|---------|-------|------|----------------|
| **Capability** | `@arch_module(requires: …, exposes: …)`, `Capability` enum | compile-time architectural | 0 ns | What the cog is *permitted* to do |
| **Property** | `PropertySet` (`Pure` / `IO` / `Async` / `Fallible` / `Mutates` / …) | compile-time on function types | 0 ns | What the function's *body* actually does |
| **Context** | `using [Database, Logger, Clock]` | runtime DI | ~5–30 ns lookup | Which providers the function needs *now* |

The three compose freely. A function may simultaneously:

- Belong to a cog constrained by
  `requires: [Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)]`
  (it is architecturally permitted to open outbound TCP connections).
- Carry computational properties `{Async, Fallible, IO}` (its body
  actually performs async I/O that may fail).
- Require runtime context `using [Logger, MetricsSink]` (the
  caller must `provide` these dependencies).

Each failure belongs to its own layer:

- A body exercising a recognized capability outside its cog's
  authored `requires` list triggers
  [`AP-001 CapabilityEscalation`](./anti-patterns/classical.md#ap-001).
- A `pure fn` invoking an `{IO}` or `{Mutates}` operation fails
  computational-property checking (`E503`).
- A call site invoking a `using [...]` function without an
  enclosing `provide` fails context checking (`E600`).

For the full discussion see [Three orthogonal axes](./orthogonality.md).

## 7. The dual-audience surface

ATS-V has two simultaneous audiences, and every artefact it produces
is rendered for both:

**Developer surface** — terse, ergonomic, optional.

```verum
@arch_module(lifecycle: Lifecycle.Definition)
module my_app.checkout;
```

The annotation reads in seconds. The compiler emits zero diagnostics
when the body matches; the developer is not asked to repeat any
information already inferable from the code.

**Auditor surface** — exhaustive, machine-readable, mandatory.

```bash
$ verum arch query --at src/checkout.vr --json # inferred vs pinned capability rows
$ verum audit --arch-discharges                # 46 anti-patterns + kernel architectural intrinsics
$ verum audit --counterfactual                 # what changes if we swap a decision?
$ verum audit --adjunctions                    # Inline ⊣ Extract / Specialise ⊣ Generalise / …
$ verum audit --differential-kernel            # 3-slot check: substitution + NbE + kernel_v0 policy wrapper
$ verum audit --reflection-tower               # structural reflection diagnostics (structural_only; no theorem replay)
$ verum audit --bundle                         # current gate execution diagnostics; no aggregate proof claim
```

The auditor sees stable RFC codes, citations, transitive
proof-graph dependencies, and framework-axiom inventories — none of
which the developer had to manually maintain. The same source
produces both views.

The detailed layout is in [Dual-audience surface](./dual-audience.md);
the audit gates are catalogued in [Audit protocol](./audit-protocol.md).

## 8. Beyond the static checks — modal & counterfactual reasoning

ATS-V is not only a static-shape checker. It carries three reasoning
engines that operate over the architectural graph:

- **[Modal-Temporal Architectural Calculus (MTAC)](./mtac.md)** —
  primitives for talking about *when* an architectural decision
  was made (`TimePoint`: `Past`, `Now`, `Future`, `Counterfactual`),
  *who* observes it, and *under which modality* it holds. Six Modal
  Architectural Logic operators (`Necessity` □, `Possibility` ◇,
  `Eventually` ◇F, `Always` □G, `Until` U, `CounterfactualImpl` ⇨)
  compose with five canonical Yoneda observers (`EndUser`, `PeerCog`,
  `Stakeholder`, `Auditor`, `Adversary`).

- **[Counterfactual reasoning engine](./counterfactual.md)** — a
  non-destructive evaluator that answers *what if?* questions about
  the architectural graph. Swap a decision, change a Foundation,
  or alter a capability set — the engine reports which invariants
  hold under both scenarios (`HoldsBoth` — stable), only the base
  (`HoldsBaseOnly` — regression), only the alternative
  (`HoldsAltOnly` — improvement), or neither (`HoldsNeither` —
  unstable). A counterfactual report is a first-class artefact; it
  carries a schema-versioned JSON form and is suitable for
  long-term storage in audit chronicles.

- **[Adjunction analyzer](./adjunctions.md)** — recognises four
  canonical adjunctions in the design graph (`Inline ⊣ Extract`,
  `Specialise ⊣ Generalise`, `Decompose ⊣ Compose`,
  `Strengthen ⊣ Weaken`, plus `CustomAdjunction`). Each instance
  comes with a preservation/gain manifest describing which
  invariants are conserved across the move and which obligations
  are gained.

## 9. Self-application — ATS-V types itself

Per the *no-foreign-concepts* discipline, ATS-V itself is a Verum
cog: `core.architecture.types` declares its own `@arch_module(...)`
annotation. The type definitions for `Capability`, `Boundary`,
`Lifecycle`, `ModuleShape`, &c live in `.vr` files that the very
same type checker validates. There is no privileged escape hatch.
If the ATS-V type system rejects a Shape, that includes Shapes
belonging to its own implementation.

This is more than aesthetics. Self-application is the *test* that
ATS-V's primitives are sufficient. A primitive that ATS-V itself
needs but cannot express in its own surface is, by construction, a
primitive that does not belong in the canonical set.

For the formal self-attestation see
[Self-application](./self-application.md).

## 10. What this section contains

This category fans out from this overview into the following
substantial documents. Each is self-contained — you can read any
one of them as a starting point and follow internal cross-references
back to the others.

```text
architecture-types/
├── index.md                         (this page)
│
├── primitives/
│   ├── overview.md                  · the primitives summarised
│   ├── capability.md                · first-class possibility
│   ├── boundary.md                  · cross-cog typed traffic discipline
│   ├── composition.md               · cog-composition algebra
│   ├── lifecycle.md                 · CVE 7-symbol taxonomy
│   ├── foundation.md                · meta-theoretic profile
│   ├── tier.md                      · execution placement
│   ├── stratum.md                   · logical admissibility stratum
│   ├── shape.md                     · aggregate carrier
│   ├── cve.md                       · CVE attestation declarations
│   └── corpus.md                    · cross-cog corpus invariants
│
├── cve/
│   ├── overview.md                  · the universal correctness frame
│   ├── three-axes.md                · C / V / E dimensions
│   ├── seven-configurations.md      · truth-table semantics
│   ├── seven-symbols.md             · canonical glyph taxonomy
│   ├── seven-layers.md              · L0 .. L6 stratification
│   ├── articulation-hygiene.md      · CVE-L6 self-application discipline
│   └── architectural-revisions.md   · L4 revision chronicle
│
├── anti-patterns/
│   ├── overview.md                  · the 46-pattern catalog + AP-041 .. AP-046
│   ├── classical.md                 · AP-001 .. AP-010
│   ├── articulation.md              · AP-011 .. AP-026 + AP-033 .. AP-040
│   ├── coherence.md                 · full pattern index AP-001 .. AP-046
│   └── mtac.md                      · AP-027 .. AP-032
│
├── orthogonality.md                 · Capability / Property / Context — three axes
├── mtac.md                          · modal-temporal architectural calculus
├── counterfactual.md                · counterfactual reasoning engine
├── adjunctions.md                   · canonical architectural adjunctions
├── audit-protocol.md                · the corpus-audit workflow
├── dual-audience.md                 · developer surface vs auditor surface
├── self-application.md              · ATS-V annotated by ATS-V
├── operationalisation.md            · pure-data helpers & soundness pins
├── ats-v2-direction.md              · inference-first architecture & verum arch query
├── red-team.md                      · adversarial threat modelling — attack vectors and closures
└── cross-side-pin.md                · kernel ↔ Verum alignment discipline
```

The Verum-side `core/architecture/` library has eleven submodule
files re-exported by `mod.vr` that surface the operational ATS-V
layer: `types.vr`, `capability_ontology.vr`, `anti_patterns.vr`,
`mtac.vr`, `counterfactual.vr`, `adjunction.vr`, `yoneda.vr`,
`composition.vr`, `corpus.vr`, `phase.vr`, and `parse.vr`.
Each ships its types, helper functions, and `@kernel_discharge(...)`
axiom-bridges to the kernel-side counterpart in
`crates/verum_kernel/src/arch*.rs`. See
[operationalisation](./operationalisation.md) for the full
catalog and [cross-side-pin](./cross-side-pin.md) for the
alignment guarantee that holds both sides in lockstep.

A reader new to architectural typing should follow the path
**[primitives/overview](./primitives/overview.md) →
[lifecycle](./primitives/lifecycle.md) →
[anti-patterns/overview](./anti-patterns/overview.md) →
[orthogonality](./orthogonality.md) → [audit-protocol](./audit-protocol.md)**.
A reader coming from a verification-engineering background may
prefer **[CVE/overview](./cve/overview.md) →
[primitives/foundation](./primitives/foundation.md) →
[mtac](./mtac.md) → [counterfactual](./counterfactual.md)**.

## 11. Where ATS-V fits in the wider Verum picture

ATS-V is one of three intersecting type-system dimensions Verum
carries:

- The **value type system** — Hindley-Milner with refinements,
  dependent types, linearity, and row polymorphism. Documented
  under [Language → Types](/docs/language/types).
- The **verification ladder** — ordered semantic strategies from
  `runtime` up to `certified` and `synthesize` (with nine ordered
  `VerifyStrategy` levels in `core.architecture.types` and thirteen
  `@verify(...)` grammar keywords). Documented under
  [Verification](/docs/category/verification).
- The **architectural type system** — what *this* category covers.

The three dimensions share the same compiler, the same diagnostic
infrastructure, and the same trusted boundary. A bug in the
verification machinery cannot make ATS-V unsound; a bug in the
architectural checker cannot inject false theorems into the proof
corpus. The orthogonality is structural, not just stylistic.

For the high-level vision tying all three together see
[Philosophy → Principles](/docs/foundations/principles).
