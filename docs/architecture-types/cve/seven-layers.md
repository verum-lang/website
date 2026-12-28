---
sidebar_position: 5
title: "CVE — seven layers (L0 .. L6)"
description: "The same three CVE questions yield different answers at object, proof, method, foundation, shape, communication, and frame layers. The seven-layer stratification organises Verum's audit gates."
slug: /docs/architecture-types/cve/seven-layers
---

# CVE — seven layers (L0 .. L6)

## Document CVE self-application {#document-cve-declarations}

```verum
ShapeDeclarations {
    purpose: Maybe.Some(Purpose {
        role: "stratification of CVE application into seven layers + Verum-to-spec mapping",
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

`Lifecycle`: `[D]` Definition of the seven-layer stratification
(layers are defined here; revision goes through the
[architectural-revisions chronicle](./architectural-revisions.md)).

The CVE frame asks three questions: *constructive? verifiable?
executable?* Asking these questions of *the same artefact* at
different layers of abstraction yields different answers — and
the layers must be kept distinct to avoid category errors.

Stratification has operational meaning: a CVE-closure check at
one layer uses one set of tools, at another a different set.
**Mixing layers** is a typical source of elusive defects that
hide in the unclarity of *at what level* an assertion lives.
The seven-layer set is a **working set** that gives clean
separation between artefact types each operational tool
addresses; coarser stratifications mix tool classes inside one
layer, finer stratifications generate cross-layer duplicates.
The choice is operational, not dogmatic; a revision of the
number of layers is registered through the
[chronicle of architectural revisions](./architectural-revisions.md)
when systematic observations show the current stratification
generates inter-layer leaks or tool duplication.

Verum stratifies the application of CVE into **seven layers**,
L0 through L6. Each audit gate targets a specific layer;
`verum audit --bundle` orchestrates configured gates and records
per-gate execution diagnostics without conflating layer-specific
obligations (see §9 below).

This page lays out the seven layers, what each layer asks, and
which audit gate operates at each layer.

## 1. The seven layers at a glance

| Layer | Subject of the CVE question | Example asker |
|---|---|---|
| **L0** | The object itself — code, value, theorem statement | "Is `add(2, 3) = 5` C-V-E?" |
| **L1** | The proof — the proof term or certificate | "Is the *proof* of `add(2, 3) = 5` C-V-E?" |
| **L2** | The proof method — the tactic / verification strategy | "Is the *tactic* used C-V-E?" |
| **L3** | The proof method's foundation — the meta-theory | "Is ZFC + 2-inacc C-V-E?" |
| **L4** | The architectural shape carrying the proof | "Is the cog's `Shape` C-V-E?" |
| **L5** | The communication of the proof to a reader | "Is the audit report C-V-E?" |
| **L6** | The frame itself — CVE applied to CVE | "Is CVE C-V-E?" |

Every audit gate has a layer. Combining a gate's verdict with
gates at different layers without normalising is a category error.

## 2. L0 — the object

**Subject:** the artefact whose correctness is at stake — a
function body, a value, a theorem statement, a configuration
constant.

**C question:** does the artefact have a constructor — is there a
procedure that produces it?

**V question:** does the artefact have a check — is there a
procedure that verifies it?

**E question:** does the artefact reduce to runnable code?

**Audit gate at this layer:** `verum check` and `verum verify`
operate on L0. The type checker confirms C; the formal verification
engine checks V; the AOT compiler confirms E.

**Example:** a `@verify(formal)` function in a payment-processing
cog. L0 asks: *is this function constructively defined, formally
checkable, and AOT-compilable?* The compiler answers all three.

## 3. L1 — the proof

**Subject:** not the artefact, but its proof — the proof term, the
proof certificate, the kernel discharge witness.

**C question:** does the proof have a constructive proof term?

**V question:** is the proof term re-checkable?

**E question:** does the proof term reduce to a (typically
no-op) computational artefact?

**Audit gate at this layer:** `verum audit --kernel-recheck`
walks every kernel-recheckable item in the project module set and
re-checks its proof term against the trusted base.

**Why this layer is distinct from L0:** a function may be
correct (L0) without an explicit proof being shipped (L1). A
function may have a proof (L1 C-positive) that the kernel does
not re-check (L1 V-absent).

## 4. L2 — the proof method

**Subject:** *how* the proof was produced — the tactic, the
verification backend, or the synthesis search.

**C question:** is the tactic constructive?

**V question:** is the tactic's output re-checkable independently
of the specific search engine?

**E question:** does the tactic execute?

**Audit gate at this layer:** `verum audit --kernel-soundness`
checks rule-list drift and emits abstract rule-model files for
**Coq** (`kernel_soundness.v`) and **Lean 4** (`KernelSoundness.lean`)
under `target/audit-reports/kernel-soundness/` (separate
`--external-prover-replay` drives external provers);
`verum smt-stats` reads session routing telemetry
(`smt-stats.json`) persisted by `verum build` (the `check` and
`verify` subcommands do not currently call `smt_stats::persist_stats`)
and reports goal counts, outcomes, anonymized strategy dispatch
(`Single-engine routing`, `Parallel (thorough)`, `Cross-validated`),
and per-theory breakdowns.

**Why this layer is distinct from L1:** a proof certificate
(L1) may be re-checkable (L1 V-positive) independently of whether
the originating verification backend (L2 E-positive) is still
available. If the search backend changes, the L1 verdict is
unaffected while the L2 verdict changes.

## 5. L3 — the meta-theory

**Subject:** the meta-theoretic base under which the proof
method is sound — ZFC, ZFC + N inaccessibles, HoTT, etc.

**C question:** is the meta-theory itself constructive (for
example, CIC) or classical (for example, ZFC + LEM)?

**V question:** is the meta-theory's consistency provable from a
stronger system?

**E question:** does the meta-theory admit program extraction?

**Audit gate at this layer:** `verum audit --reflection-tower`
inspects the four named reflection stages (`Base`,
`StableUnderUniverseAscent`, `BoundedByOneInaccessible`,
`AbsoluteBoundaryEmpty`) and emits structural diagnostics
(`proof_status: "structural_only"`, `load_bearing: false`, zero
proof discharges — theorem proofs require statement-bound replay).
`verum audit --framework-axioms` enumerates every
`@framework(...)` citation to external corpora.

**Why this layer is distinct from L2:** a tactic (L2) may use
LEM internally; the soundness of LEM is an L3 question (does
the meta-theory admit it?), not an L2 question (does the tactic
execute?).

## 6. L4 — the architectural shape

**Subject:** the cog's `@arch_module(...)` Shape — its
capabilities, lifecycle, foundation, tier, stratum, and CVE
declarations.

**C question:** is the Shape constructively realised?

**V question:** does the architectural type checker admit the
Shape against the body?

**E question:** does the Shape erase cleanly at compile time
without runtime artefacts?

**Audit gates at this layer:**

- `verum audit --arch-discharges` dispatches the 20 ATS-V kernel
  intrinsics in `audit.rs` (corresponding to the 28-entry
  `ARCH_CLAIMS` roster and the 46-pattern catalog `AP-001`..`AP-046`).
- `verum audit --arch-corpus` and the compiler's `phase_ats_v`
  check annotated cogs across the project against the wired subset of
  the 46-pattern catalog (per-cog declarations, inferred capabilities,
  mount-edge cycles, peer foundation/lifecycle checks, and proof-honesty
  rules; unwired kernel predicates remain exercised via `arch_probe`
  and kernel tests).
- `verum audit --counterfactual` runs the five-entry
  counterfactual soundness battery over the 11-metric baseline.
- `verum audit --adjunctions` verifies the four canonical
  refactoring adjunction recognisers.

**Why L4 is distinct:** L4 is where architectural commitments meet
the cog body. Passing L4 structural checks confirms that declared
shapes and anti-pattern predicates align — it does not discharge
L0/L1 theorem proof obligations, and `verum audit --bundle`
explicitly sets `l4_load_bearing: false` (see §9 below).

## 7. L5 — the communication

**Subject:** how the verdict is communicated to a reader — the
audit JSON output, the LSP hover text, the diagnostic message.

**C question:** is the report constructively producible?

**V question:** is the report self-consistent (schema-valid,
fields cross-referenced)?

**E question:** does the report execute, in the sense of being
parseable by downstream tooling?

**Audit gate at this layer:** each audit subcommand emits a
versioned JSON report under `target/audit-reports/`; downstream
consumers dispatch on each report's explicit `schema_version` and
proof-authority fields.

**Why this layer matters:** a project may pass its L4 checks yet
produce inconsistent audit JSON (missing fields, dropped scope
qualifiers). L5 catches reporting and schema errors rather than
object-level errors.

## 8. L6 — the frame itself {#9-l6--the-frame-itself}

**Subject:** CVE applied to CVE. *Is the CVE framework C-V-E?*

**C question:** can the framework be realised in code? (Yes —
Verum's `Lifecycle` enum, the audit dispatcher, the gate runner.)

**V question:** does the framework admit re-checking? (Yes —
cross-side pin tests check variant, glyph, and helper alignment
between `core/architecture/*.vr` and `crates/verum_kernel/src/arch*.rs`.)

**E question:** does the framework execute? (Yes — every audit
gate is a runnable subcommand.)

**Governance at this layer:** L6 register prohibitions serve as
articulation review criteria over audit claims and chronicles,
complemented at the type-system level by the CVE articulation-hygiene
band (`AP-033`..`AP-040`). `verum audit --bundle` runs configured
execution diagnostics (`l4_load_bearing: false`) and does not
implement an automated universal L6 self-application proof (see
[Articulation hygiene §3](./articulation-hygiene.md#3-the-l6-audit-gate)).

## 9. The L4 load-bearing claim

The seven layers describe distinct obligations; a successful process exit does
not discharge them. `verum audit --bundle` emits run-bound execution diagnostics
and sets `l4_load_bearing` to false. It neither imports legacy artifacts as
current evidence nor proves a universal claim about all corpus layers.
Proof admission requires the exact statement, assumptions, and checked witness
for each obligation. See [native replay](../../tooling/native-proof-replay.md).

## 10. Why a stratification at all?

A natural objection: *"if every layer asks the same three
questions, why not flatten?"* The reasons:

1. **Different verdicts at different layers.** A function may be
   sound at L0 (the body is correct) while lacking a re-checked
   proof certificate at L1. Flattening would lose the distinction.
2. **Different gates at different layers.** Each gate's input
   and output is layer-specific. A flattened frame would not
   know how to combine `--kernel-recheck` (L1) with
   `--arch-discharges` (L4).
3. **Different responsibility at different layers.** L0 is the
   developer's responsibility; L1 is the verifier's; L3 is the
   meta-theory's; L6 is the framework designer's. Flattening
   would conflate responsibilities.

As noted in the introduction and recorded in
[Defect 6 of the architectural-revisions chronicle](./architectural-revisions.md#first-entry),
the seven-layer stratification is an operational **working set**
rather than dogma: it keeps these tool classes and
responsibilities cleanly separated, and the number of layers
remains revisable through the chronicle if systematic inter-layer
leaks or tool duplications are observed.

## 11. Mapping to the universal CVE-architecture stratification

> **Section declarations.** `FormalAnchoring`:
> `CurryHowardLawvere` — the universal stratification is
> framed in CHL-categorical terms. `Substrate`:
> `AnalyticDecompositional`. `Lifecycle`: `[D]` Definition
> (defines the mapping; not a theorem).

Verum's seven layers above are an **operational refinement** of
the universal seven-layer CVE-architecture stratification. The
universal stratification, applicable to every knowledge system
(mathematical theories, scientific corpora, legal systems,
neural architectures), distinguishes seven object classes by
abstraction level:

| Universal CVE layer | Object class | What lives here |
|---|---|---|
| **CVE-L0 — Object** | concrete claims with subject content | theorems, definitions, executable programs with checked specifications, physical models with stated predictions, working laws, trained models with fixed weights |
| **CVE-L1 — Meta-language** | claims ABOUT L0 objects | metatheorems (Gödel, Tarski, Lawvere), classifications of formal systems, no-go theorems, theorems on the limits of algorithmic learning |
| **CVE-L2 — Methodological** | protocols of producing L0/L1 | the [seven-symbol status taxonomy](./seven-symbols.md), articulation hygiene, declared-purpose discipline, code-review protocols, peer-review standards |
| **CVE-L3 — Meta-methodological** | discipline of building L2 | architecture-revision procedure, the chronicle of revisions, anticipatory specifications for not-yet-existing disciplines |
| **CVE-L4 — Architectural** | the formal anchoring of CVE itself | [Curry-Howard-Lawvere](./overview.md#anchoring-disclosure), Yoneda-invariance, parallel domain anchorings (automata theory, control theory, distributed protocols, functional systems, institutional design) |
| **CVE-L5 — Structural** | corpus-level invariants | regenerability, antifragility, minimality, stratified access, the audit chronicle as a corpus property |
| **CVE-L6 — Anti-philosophical** | structural register prohibitions | onto-declarations, traditional appeals as justifications, phenomenological appeals, authoritative appeals, interpretative gestures (see [articulation hygiene](./articulation-hygiene.md)) |

The two stratifications are **compatible refinements** of the
same architectural law:

| Verum layer | Universal CVE layer it operates inside | Relationship |
|---|---|---|
| Verum L0 (the object — code, value, theorem statement) | CVE-L0 | concrete-claim refinement |
| Verum L1 (the proof term / certificate) | CVE-L0 | concrete-claim refinement (the proof is also an object) |
| Verum L2 (the proof method — tactic / verification strategy) | CVE-L2 (methodological) | Verum's tactic IS a methodological protocol |
| Verum L3 (the meta-theory) | CVE-L4 (architectural) | the meta-theory is part of the formal anchoring |
| Verum L4 (the architectural shape) | CVE-L4 (architectural) | name match: Verum's shape is the architectural law operationalised |
| Verum L5 (the audit report) | CVE-L5 (structural) | the report IS a corpus-level structural artefact |
| Verum L6 (the frame itself) | CVE-L6 (anti-philosophical) | name match: self-application of CVE to itself |

Both stratifications align at L4 as the *architectural shape*
layer; per-gate architectural diagnostics report L4 shape checks
separately from L0/L1 proof replay, and `verum audit --bundle`
retains `l4_load_bearing: false` so diagnostic summaries are never
confused with formal proofs. Discrepancies elsewhere are
presentation conventions, not architectural disagreement.

For most Verum-engineering work the local stratification is the
operational vocabulary; for cross-domain CVE-architecture work
(for example, applying CVE to a non-Verum knowledge system) the
universal mapping is canonical.

## 12. ATS-V's own L0..L7 sub-layers — clarification

ATS-V uses *internal sub-layers* L0..L7 (for example, L0
architectural primitives, L1 cog-level annotations, L2 cross-cog
checks, L3 catalog patterns, ...) to organise its own
implementation. These sub-layers live *entirely within* CVE-L4 —
they are implementation-level granularity for the
architectural-shape layer.

The naming clash is disambiguated by prefix:

- When discussing the universal CVE frame, prefix with `CVE-Ln`:
  CVE-L0, CVE-L4, CVE-L6.
- When discussing Verum's verification stack (this page's
  primary stratification), prefix with `Verum-Ln`: Verum-L0,
  Verum-L4 (matches CVE-L4 by name).
- When discussing ATS-V's internal organisation (sub-layers
  inside Verum-L4 = CVE-L4), prefix with `ATS-V-Ln`: ATS-V-L0,
  ATS-V-L4.

Documentation that mixes the conventions without prefix is a
candidate for the L6 articulation-hygiene check —
[`AP-036 ObserverImpersonation`](../anti-patterns/articulation.md#ap-036)
in the CVE articulation-hygiene (`CveAh`) band.

## 13. Cross-references

Relation markers per the convention introduced in
[three-axes §5](./three-axes.md#5-cross-references):

- *frame:* [CVE overview](./overview.md) — universal CVE
  architectural law.
- *frame:* [Three axes](./three-axes.md) — C/V/E axes that
  this stratification organises.
- *refinement:* [Seven configurations](./seven-configurations.md)
  — truth-table specialising the same axes.
- *refinement:* [Seven canonical symbols](./seven-symbols.md)
  — glyph taxonomy specialising the same axes.
- *specialisation:* [Articulation hygiene](./articulation-hygiene.md)
  — CVE-L6 register-prohibition discipline at the topmost
  layer.
- *operationalisation:* [Audit protocol](../audit-protocol.md)
  — gate runner combining diagnostics across layers.
