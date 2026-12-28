---
sidebar_position: 1
title: "The Eight Architectural Primitives"
description: "Capability, Boundary, Composition, Lifecycle, Foundation, Tier, Stratum, Shape — the eight Verum-native primitives ATS-V is built from."
slug: /docs/architecture-types/primitives
---

# The Architectural Primitives

The Architectural Type System for Verum (ATS-V) imports no foreign
concepts. Every architectural claim — capability, boundary, lifecycle,
composition discipline — is expressed in *existing Verum syntax*:
variants, records, attributes, protocols. The primitives listed
below are the canonical vocabulary.

The first eight (per-cog primitives) describe a single cog's
architectural intent. The ninth (CVE) is how a cog attests to its own
Constructive / Verifiable / Executable discharge. The tenth (Corpus)
covers cross-cog properties that no single cog can attest to alone.

This page is a tour. Each primitive has its own deep-dive document
linked from the table; readers new to ATS-V should read this page
in order, then follow the deep-dives in the order they appear in
their own work.

## 1. The primitives at a glance

### Per-cog primitives

| # | Primitive | Verum surface | Question it answers | Deep-dive |
|---|-----------|---------------|---------------------|-----------|
| 1 | **Capability** | `type Capability is …` (variant) | What may this cog *do*? | [details](./capability.md) |
| 2 | **Boundary** | `type Boundary is { … }` (record) | What crosses the cog's edge, and how? | [details](./boundary.md) |
| 3 | **Composition** | `composes_with: List<Text>` | Which peer cogs does this cog compose with? | [details](./composition.md) |
| 4 | **Lifecycle** | `type Lifecycle is …` (variant) | At which CVE stage is this artefact? | [details](./lifecycle.md) |
| 5 | **Foundation** | `type Foundation is …` (variant) | Which meta-theoretic profile carries the proof corpus? | [details](./foundation.md) |
| 6 | **Tier** | `type Tier is …` (variant) | Where does this code execute? | [details](./tier.md) |
| 7 | **Stratum** | `type MsfsStratum is …` (variant) | Which logical-admissibility stratum does it occupy? | [details](./stratum.md) |
| 8 | **Shape** | `type ModuleShape is { … }` (kernel `Shape`) | The aggregate carrier — a `ModuleShape` *is* the architectural fingerprint. | [details](./shape.md) |

### Discharge-attestation primitive

| # | Primitive | Verum surface | Question it answers | Deep-dive |
|---|-----------|---------------|---------------------|-----------|
| 9 | **CVE** | `type ShapeDeclarations is { … }` + `Purpose` / `CognitiveSubstrate` / `FormalAnchoring` / `ExecutabilitySense` / `SelfReferenceWitness` | How does the cog attest to its Constructive / Verifiable / Executable discharge? | [details](./cve.md) |

### Cross-cog primitive

| # | Primitive | Verum surface | Question it answers | Deep-dive |
|---|-----------|---------------|---------------------|-----------|
| 10 | **Corpus** | `type CorpusInvariant is …` + `@arch_corpus(...)` | What does the *whole graph of cogs* look like together? | [details](./corpus.md) |

## 2. The aggregate — `Shape`

Every cog declares its architectural intent via the `@arch_module(...)`
attribute. The compiler reads the attribute into the kernel carrier
`verum_kernel::arch::Shape`, mirrored in the standard library as
`core.architecture.types.ModuleShape` — a 13-field record combining the
per-cog primitives, authored capability presence flags, the CVE-closure
triple, optional CVE declarations, and a strictness flag:

```verum
public type CapabilityFieldPresence is {
    requires: Bool,
    exposes:  Bool,
};

public type ModuleShape is {
    exposes:           List<Capability>,
    requires:          List<Capability>,
    capability_fields: CapabilityFieldPresence,
    preserves:         List<BoundaryInvariant>,
    consumes:          List<Text>,
    at_tier:           Tier,
    foundation:        Foundation,
    stratum:           MsfsStratum,
    cve_closure:       CveClosure,
    lifecycle:         Lifecycle,
    composes_with:     List<Text>,
    strict:            Bool,
    declarations:      Maybe<ShapeDeclarations>,
};
```

`ModuleShape` is the architectural type of the cog. Two cogs with
compatible shapes compose directly under `A ⊗ B`; cogs whose foundations
or execution tiers disagree require an explicit bridge (see
[composition](./composition.md)).

## 3. How `@arch_module` reads onto `Shape`

The annotation accepts named arguments in any order — every field is
optional in soft mode and defaults to `shape_default_for_unannotated()`.
A minimal annotation is:

```verum
@arch_module(lifecycle: Lifecycle.Definition)
module my_app.checkout;
```

…which produces a shape with omitted `exposes` / `requires` constraints
(`capability_fields: CapabilityFieldPresence { requires: false, exposes: false }`),
`Tier.MultiTier([Tier.Interp, Tier.Aot])`, `Foundation.ZfcTwoInacc` (the
default), `MsfsStratum.LFnd`, `strict: false`, and `declarations: Maybe.None`.

A full strict-mode `Theorem` declaration supplies CVE closure and
`ShapeDeclarations`:

```verum
@arch_module(
    foundation:    Foundation.ZfcTwoInacc,
    stratum:       MsfsStratum.LFnd,
    lifecycle:     Lifecycle.Theorem("v1.0"),
    exposes:       [Capability.Read(ResourceTag.File("./config")),
                    Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)],
    requires:      [Capability.Read(ResourceTag.File("./config")),
                    Capability.Network(NetProtocol.Tcp, NetDirection.Outbound),
                    Capability.Read(ResourceTag.Logger),
                    Capability.Read(ResourceTag.Random)],
    preserves:     [BoundaryInvariant.AllOrNothing,
                    BoundaryInvariant.AuthenticatedFirst],
    composes_with: ["my_app.crypto", "my_app.config"],
    at_tier:       Tier.Aot,
    cve_closure:   CveClosure {
        constructive:        Maybe.Some("my_app.fetcher.fetch"),
        verifiable_strategy: Maybe.Some(VerifyStrategy.Certified),
        executable:          Maybe.Some("verum build"),
    },
    declarations:  ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role:  "Authenticated outbound configuration fetcher",
            k_min: CveThresholdK.FullWitness,
            v_min: CveThresholdV.FullFormalProof,
            e_min: CveThresholdE.StructurallyReady,
        }),
        substrate:      Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
        anchoring:      Maybe.Some(FormalAnchoring.CurryHowardLawvere),
        e_sense:        Maybe.Some(ExecutabilitySense.StructuralReadiness),
        self_reference: Maybe.None,
    },
    strict:        true,
)
module my_app.fetcher;
```

The compiler validates each field individually during parsing and then
checks the shape against the cog body and peer registry. Declaring a
capability in `requires` that the body does not exercise is conservative
(surfaced as `dead_rights` by `verum arch query` when the call graph is
closed, or warned by `AP-017 OrphanCapability` for relevant capabilities);
the opposite — the body exercises a recognized capability outside an
authored `requires` list — is
[`AP-001 CapabilityEscalation`](../anti-patterns/classical.md#ap-001).

## 4. The discipline of "no new grammar"

Every primitive uses one of three pre-existing Verum grammar forms:

- **Variant types** (`type X is A | B(T) | …`) carry enumerations:
  `Capability`, `Lifecycle`, `Foundation`, `Tier`, `MsfsStratum`,
  `BoundaryInvariant`, `WireEncoding`, etc.
- **Record types** (`type X is { … }`) carry aggregates: `Boundary`,
  `ModuleShape`, `CveClosure`, `ShapeDeclarations`, `Purpose`.
- **Attributes** (`@arch_module(...)`, `@arch_corpus(...)`,
  `@bridge_tier(...)`, `@deterministic`, `@mtac_decision(...)`,
  `@framework(...)`, `@verify(...)`) carry annotations attached to
  declarations.

There is no `architecture` keyword. There is no `capability`
keyword. There is no special `module …` declaration form for
architectural cogs. The discipline is *strict*: an extension that
required a new grammar production would be evidence that the
primitive does not belong in the canonical set.

This pays off in three ways:

1. **Tooling reuse.** The LSP, the formatter, the parser, the
   type checker, and the macro expander all work on ATS-V code with
   zero special-case grammar rules.
2. **Migration ergonomics.** A codebase can adopt ATS-V
   incrementally — annotating one cog at a time — without flag
   days, without parser version splits, and without language-server
   upgrades.
3. **Self-application.** ATS-V's own `core.architecture.types`
   cog is annotated with `@arch_module(...)`. The type checker
   that validates application code also validates ATS-V's own
   primitives. There is no privileged escape hatch.

## 5. Reading primitives without context

Each primitive's deep-dive page is self-contained. You can read
[capability](./capability.md) without first reading
[boundary](./boundary.md). The cross-references inside the
deep-dives all point to other docs in this category and to
related `core/` standard-library types — never to internal
specifications.

A reader entering the system without prior architectural-typing
exposure will get the most leverage by reading:

1. **[Lifecycle](./lifecycle.md)** — the CVE 7-symbol taxonomy.
   Lifecycle is the simplest primitive and the one most code
   review surfaces.
2. **[Capability](./capability.md)** — the first-class
   "permission" type. Capabilities are the unit of architectural
   authority and are conserved across composition.
3. **[Shape](./shape.md)** — the aggregate. Once Lifecycle and
   Capability are familiar, the rest of `ModuleShape`'s fields read
   easily.
4. **[Foundation](./foundation.md)** — the meta-theoretic profile.
   Especially important for teams that mix proof corpora.
5. **[Tier](./tier.md)** + **[Stratum](./stratum.md)** —
   execution placement and logical-admissibility positioning. Most
   cogs use defaults (`MultiTier([Interp, Aot])` or `Aot`, `LFnd`);
   these matter primarily for cross-tier bridges and proof-corpus
   stratification.
6. **[Boundary](./boundary.md)** + **[Composition](./composition.md)** —
   the discipline of cross-cog traffic. Most cogs use sensible
   defaults; these become load-bearing in multi-cog projects.

## 6. The discipline by example

A small worked example shows how the primitives interlock.
We have a payment-settlement cog whose architectural intent is:

- *Theorem-class* artefact (load-bearing, with full CVE closure and
  declared `Purpose` / `CognitiveSubstrate`).
- Requires ledger database reads, settlement writes, outbound gRPC to
  a fraud detector, and logger/config reads, while offering settlement
  persistence to upstream callers.
- Composes with `payment.fraud` and `payment.audit`.
- Runs at AOT tier 1 in a ZFC + 2-inacc foundation, stratum `LFnd`.

```verum
@arch_module(
    lifecycle:     Lifecycle.Theorem("v3.2"),
    foundation:    Foundation.ZfcTwoInacc,
    stratum:       MsfsStratum.LFnd,
    at_tier:       Tier.Aot,
    requires:      [
        Capability.Read(ResourceTag.Database("ledger")),
        Capability.Write(ResourceTag.Database("settlement")),
        Capability.Network(NetProtocol.Grpc, NetDirection.Outbound),
        Capability.Read(ResourceTag.Logger),
        Capability.Read(ResourceTag.Config("settlement")),
    ],
    exposes:       [
        Capability.Write(ResourceTag.Database("settlement")),
    ],
    preserves:     [
        BoundaryInvariant.AllOrNothing,
        BoundaryInvariant.AuthenticatedFirst,
        BoundaryInvariant.BackpressureHonoured,
    ],
    composes_with: ["payment.fraud", "payment.audit"],
    cve_closure:   CveClosure {
        constructive:        Maybe.Some("payment.settlement.settle"),
        verifiable_strategy: Maybe.Some(VerifyStrategy.Certified),
        executable:          Maybe.Some("verum build"),
    },
    declarations:  ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role:  "Payment settlement ledger commit and fraud-check coordinator",
            k_min: CveThresholdK.FullWitness,
            v_min: CveThresholdV.FullFormalProof,
            e_min: CveThresholdE.StructurallyReady,
        }),
        substrate:      Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
        anchoring:      Maybe.Some(FormalAnchoring.CurryHowardLawvere),
        e_sense:        Maybe.Some(ExecutabilitySense.StructuralReadiness),
        self_reference: Maybe.None,
    },
    strict:        true,
)
module payment.settlement;
```

The ATS-V phase reads this as eight interlocking obligations:

1. **Lifecycle** — declares `[T]` Theorem; complete CVE closure is
   mandatory (`AP-010`), and in strict mode `Purpose` (`AP-037`) and
   `CognitiveSubstrate` (`AP-038`) are required.
2. **Foundation** — proof corpus uses `ZfcTwoInacc`; foreign
   citations to HoTT or Cubical require a functor-bridge (`AP-005`,
   `AP-026`).
3. **Stratum** — settles in `LFnd`; declaring `LAbs` is unconditionally
   rejected (`AP-011 AbsoluteBoundaryAttempt`).
4. **Tier** — body targets AOT tier 1; incompatible peer tiers trigger
   `AP-004 TierMixing` (the `@bridge_tier(...)` parser exists in
   `verum_kernel::arch_parse`, though `check_tier_mixing` does not yet
   consult `@bridge_tier` to suppress mismatches).
5. **Capability `requires`** — pins what the body may exercise (ledger
   reads, settlement writes, outbound gRPC, logger, config). Any
   recognized body capability outside `requires` triggers
   `AP-001 CapabilityEscalation`.
6. **Capability `exposes`** — declares the surface offered to composing
   peers (`B.requires ⊆ A.exposes`, enforced by `AP-018 MissingHandoff`
   in `verum_kernel::arch_composition` and kernel probes; not yet wired
   in `phase_ats_v`); it does not widen the body's own permissions.
7. **Boundary invariants** — declares all-or-nothing semantics,
   authenticated-first handling, and backpressure adherence
   (`AP-012 InvariantViolation` and `AP-014 UnauthenticatedCrossing`
   live in `verum_kernel::arch_anti_pattern` and are exercised by
   `arch_probe` / unit tests rather than populated from body walks in
   `phase_ats_v` today).
8. **Composition** — declares outgoing peer edges to `payment.fraud`
   and `payment.audit` for peer lifecycle ordering (`AP-009` / `AP-024`)
   and peer foundation compatibility (`AP-005` / `AP-019`); cycle
   detection (`AP-003`) runs in `verum audit --arch-corpus` over
   resolved `mount` edges (not yet wired from `composes_with` in
   `phase_ats_v`).

These obligations live in the type system. The ATS-V phase issues
stable `ATS-V-AP-NNN` diagnostics for each violation alongside ordinary
type errors.

## 7. Where each primitive plumbs into the rest of the system

| Primitive | Connects to … |
|-----------|---------------|
| **Capability** | the property system (`PropertySet`), the context system (`using [...]`), row-based capability inference (`verum arch query`), and [Three orthogonal axes](../orthogonality.md). |
| **Boundary** | wire encoding (`core.encoding`), backpressure (`core.runtime`), and authentication (`core.security`). |
| **Composition** | the module system (`mount`), `core.architecture.composition`, and cog package dependencies (`verum package`). |
| **Lifecycle** | CVE (the [seven symbols](../cve/seven-symbols.md)), audit reports, and proof-corpus maturation. |
| **Foundation** | the framework-axiom inventory (`verum audit --framework-axioms`), foundation classification (`verum audit --foundation-profiles`), and proof export. |
| **Tier** | the VBC bytecode + LLVM AOT + GPU pipeline; `verum run --interp` vs `--aot`. |
| **Stratum** | logical admissibility (`AP-011`) and the [MSFS Coordinate](../../verification/msfs-coord.md) discipline. |
| **Shape** | the aggregate carrier — consumed by `verum arch check`, `verum arch query`, `verum inspect`, and every ATS-V audit gate. |

Each connection is documented inside the corresponding deep-dive.

## 8. What ATS-V annotation is *not*

A handful of clarifications that prevent common misreadings.

- **`@arch_module(...)` is not a runtime permission system.** It is a
  *type* — a static architectural specification checked against the
  body and peer graph. Runtime dependency wiring is the
  [context system's](../../language/context-system.md) job.
- **A `ModuleShape` has no per-call runtime representation.** The
  compiler checks `Shape` statically at compile time with zero runtime
  dispatch overhead. For supply-chain auditing without source code,
  AOT binaries embed a read-only `VERUM_SHAPE_MANIFEST_v1` JSON
  manifest readable via `verum inspect <binary> [--json]`.
- **Over-declaring `requires` is conservative, not an escalation error.**
  *Under-declaration* (the body uses X outside an authored `requires`
  list) triggers `AP-001`. Over-declared unused entries appear as
  `dead_rights` in `verum arch query` once the call graph is closed
  (and relevant unused capabilities emit a warning via `AP-017`).
- **`requires: []` is not the same as omitting `requires`.** An
  explicit empty list constrains the body to zero required capabilities
  (`capability_fields.requires == true`); omitting `requires` leaves the
  body unconstrained (`capability_fields.requires == false`). By
  contrast, `composes_with: []` simply declares no outgoing composition
  peers.

## 9. Cross-references

- [Capability — first-class possibility](./capability.md)
- [Boundary — typed cross-cog traffic](./boundary.md)
- [Composition — the cog-composition algebra](./composition.md)
- [Lifecycle — CVE 7-symbol taxonomy](./lifecycle.md)
- [Foundation — meta-theoretic profile](./foundation.md)
- [Tier — execution placement](./tier.md)
- [Stratum — logical admissibility stratum](./stratum.md)
- [Shape — aggregate carrier](./shape.md)
- [CVE — Constructive / Verifiable / Executable primitives](./cve.md)
- [Corpus — cross-cog primitives](./corpus.md)
- [Three orthogonal axes](../orthogonality.md) — capability vs
  property vs context.
- [Anti-patterns overview](../anti-patterns/overview.md) — the
  forty-six canonical defects ATS-V detects across five bands
  (`AP-001`..`AP-046`).
- [Audit protocol](../audit-protocol.md) — how to run the audit
  gates that consume Shapes.
