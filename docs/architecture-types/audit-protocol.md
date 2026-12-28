---
sidebar_position: 13
title: "Audit protocol — running the gates"
description: "How to run, interpret, and archive the architectural audit gates. The bundle aggregator, per-gate semantics, and the dual verdict surface."
slug: /docs/architecture-types/audit-protocol
---

# Audit protocol — running the gates

ATS-V's compile-time machinery emits diagnostics; the **audit
protocol** is the runtime workflow that converts those diagnostics
into archival reports suitable for sign-off. The protocol revolves
around a single CLI surface (`verum audit ...`) with a small set of
gates that compose into a top-level **bundle aggregator**.

This page documents:

1. The catalog of audit gates and what each one verifies.
2. The bundle aggregator and the scope of its evidence.
3. How to read the JSON outputs, archive them, and integrate them
   into CI.
4. The dual verdict surface (developer-facing summary + auditor-
   facing detail).

## 0. Termination through declared Purpose {#purpose-termination}

A naïve audit has no built-in termination criterion: every
inspection might reveal a refinement, and the protocol drifts into
infinite polishing. Per
[CVE — audit termination via declared Purpose](./cve/overview.md#purpose-disclosure),
the audit closes relative to the **declared purpose** of each
artefact: the role for which it is built, with explicit thresholds
on the K/V/E axes.

The Verum-side `Shape.declarations.purpose: Maybe<Purpose>` carries
this declaration:

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    declarations: ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role: "payment.checkout fan-out router",
            k_min: CveThresholdK.FullWitness,
            v_min: CveThresholdV.TypecheckPlusTests,
            e_min: CveThresholdE.StructurallyReady,
        }),
        substrate: Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
        anchoring: Maybe.Some(FormalAnchoring.CurryHowardLawvere),
        e_sense: Maybe.Some(ExecutabilitySense.StructuralReadiness),
    },
)
module my_app.payment.checkout;
```

The audit is **complete** when every artefact's configuration meets
its declared thresholds. Strict-mode invocation against a Shape
with no declared `Purpose` is the canonical
[`AP-037 BoundlessAudit`](anti-patterns/articulation.md#ap-037)
register collision: the audit has no termination criterion and
degenerates into perennial critique.

**Four functions of every audit round** (per
[CVE — audit termination via declared Purpose](./cve/overview.md#purpose-disclosure)):

1. **Differentiating** — determines on which axis the artefact is
   closed and on which it is not.
2. **Goal-directing** — compares observed configuration against
   declared thresholds.
3. **Translating** — converts observed defects into one of the
   three actions: replenish (Action A), downgrade (Action B),
   delete (Action C).
4. **Terminating** — issues "audit complete" or "another round
   needed" verdict.

The fourth function is what distinguishes audit from perennial
critique. Without an explicit terminating function, the first
three run idle.

## 1. The catalog of audit gates — `verum audit` {#1-the-catalog-of-audit-gates}

`verum audit` exposes each gate as a flag. Gate flags dispatch through a
mutually exclusive `if / else if` chain (one gate per invocation; only
modifier flags such as `--format`, `--backend`, `--strict`, `--docker`,
`--no-coord`, `--details`, and `--direct-only` combine with a gate). The
catalog organizes its gates into eight bands:

### 1.1 Kernel-soundness band

| Flag | Verifies | Output |
|------|----------|--------|
| `--kernel-rules` | The trusted-base inference rule list (one row per rule with citation) | stdout (`--format plain\|json`) |
| `--kernel-recheck` | Re-checks every theorem in the project against the trusted base | stdout (`--format plain\|json`) |
| `--kernel-soundness` | Abstract rule inventory, per-backend coverage and Lean / Coq schema files | `kernel-soundness/` (multi-file) |
| `--trust-extension-report` | Per-rule snapshot classifying every kernel rule by discharge / citation status | `trust-extension/report.json` |
| `--external-prover-replay` | Drives the kernel-soundness schema catalogue through Lake (Lean 4), `coqc` (Coq/Rocq), and Isabelle; supports `--backend` and `--strict` | `external-prover-replay.json` |
| `--differential-lean-checker` | Cert-by-cert Rust ↔ Lean `ReferenceChecker` agreement over the canonical battery | `differential-lean/{battery,agreement}.json` |
| `--kernel-v0-roster` | The `kernel_v0` Verum-self-hosted manifest vs filesystem | `kernel-v0-roster.json` |
| `--kernel-intrinsics` | Kernel intrinsic registry — every `kernel_*` dispatch entry | stdout (`--format plain\|json`) |
| `--kernel-discharged-axioms` | Intrinsic evidence inventory; structural status and zero proof discharges | `kernel-discharged-axioms.json` |
| `--differential-kernel` | Three-slot kernel agreement (`proof_checker`, `proof_checker_nbe`, `kernel_v0`) | `differential-kernel.json` |
| `--differential-kernel-fuzz` | Mutation property fuzzer over the kernel registry | `differential-kernel-fuzz.json` |
| `--reflection-tower` | Declared footprints and finite reflection diagnostics, without theorem replay | `reflection-tower.json` |
| `--codegen-attestation` | Per-pass codegen kernel-discharge status (6 codegen passes) | `codegen-attestation.json` |

### 1.2 ATS-V (architectural-types) band

| Flag | Verifies | Output |
|------|----------|--------|
| `--arch-discharges` | The 46-pattern anti-pattern catalog and 20 ATS-V kernel intrinsics | `arch-discharges.json` |
| `--arch-coverage` | Annotation density + missing-Shape report | `arch-coverage.json` |
| `--arch-corpus` | Per-Lifecycle inventory of annotated cogs | `arch-corpus.json` |
| `--counterfactual` | Non-destructive scenario battery over Shapes | `counterfactual.json` |
| `--adjunctions` | Architectural adjunction detection (4 canonical pairs) | `adjunctions.json` |
| `--yoneda` | Yoneda-equivalence checker per spec §20.7 | `yoneda.json` |

### 1.3 Framework-axiom + citation band

| Flag | Verifies | Output |
|------|----------|--------|
| `--framework-axioms` | Citation roster — every `@framework(name, "...")` marker | stdout (`--format plain\|json`) |
| `--framework-conflicts` | Detect citation pairs whose proofs are mutually inconsistent | stdout (`--format plain\|json`) |
| `--framework-soundness` | Corpus-side citation metadata classifier; references do not certify proofs | stdout (`--format plain\|json`) |
| `--foundation-profiles` | Foundation-by-cog inventory (ZFC / HoTT / Cubical / Cic / MLTT / Eff / Custom) | `foundation-profiles.json` |
| `--accessibility` | `@accessibility(λ)` Diakrisis Axi-4 marker enumeration | stdout (`--format plain\|json`) |
| `--soundness-iou` | Unresolved rules by category, with distinct counts for admissions, unverified references, unsupported operations and missing model judgments | `soundness-iou.json` |
| `--dependent-theorems <axiom>` | Apply-graph walker for downstream theorem impact | `dependent-theorems-<axiom>.json` |
| `--apply-graph` | Dependency resolution, separately reported unverified theorem obligations | `apply-graph.json` |
| `--bridge-discharge` | Proof-body `apply kernel_*_strict(...)` call-site replay through `verum_kernel::dispatch_intrinsic` | `bridge-discharge.json` |
| `--bridge-admits` | Bridge-marker admits + their citation IOUs | stdout (`--format plain\|json`) |

### 1.4 Hygiene + coherence band

| Flag | Verifies | Output |
|------|----------|--------|
| `--hygiene` | Articulation-hygiene check: every self-X factorises as `(Φ, κ, t)` | stdout (`--format plain\|json`) |
| `--hygiene-strict` | Walks top-level free functions and rejects unfactored raw `self` occurrences (`E_HYGIENE_UNFACTORED_SELF`) | stdout (`--format plain\|json`) |
| `--coord` | MSFS coord enumeration per cog (Foundation × Stratum) | stdout (`--format plain\|json`) |
| `--coord-consistency` | Cross-cog MSFS-coord consistency (supremum-of-cited-coords gate) | stdout (`--format plain\|json`) |
| `--no-coord` | Modifier on bare `verum audit` skipping the default per-theorem coord audit | modifier for bare `verum audit` |
| `--coherent` | Operational coherence: α/ε bidirectional certificate verdicts | stdout (`--format plain\|json`) |
| `--epsilon` | ε-side enactment audit (Diakrisis 108.T duality) | stdout (`--format plain\|json`) |
| `--proof-honesty` | Syntactic proof-body classification across 9 categories (no proof replay); pairs with `verum_verification::contract_honesty` (`ARH-001..004`) | stdout (`--format plain\|json`) |

### 1.5 Cross-format + export band

| Flag | Verifies | Output |
|------|----------|--------|
| `--round-trip` | 108.T AC/OC duality round-trip status classification (`Decidable` / `SemiDecidable` / `Undecidable`) | stdout (`--format plain\|json`) |
| `--cross-format-roundtrip` | Per-theorem Coq (`.v`) and Lean 4 (`.lean`) emission checked by `coqc` / `lean` (supports `--docker`) | `cross-format-roundtrip/cross-format-roundtrip.json` |
| `--cross-format` | Cross-format CI hard gate across required foreign backends (`Coq`, `Lean4`, `Dedukti`) | stdout (`--format plain\|json`) |
| `--owl2-classify` | OWL 2 FS ontology classification graph for the corpus | stdout (`--format plain\|json`) |

### 1.6 Mechanisation and coverage band {#16-roadmap-coverage-band}

| Flag | Verifies | Output |
|------|----------|--------|
| `--htt-roadmap` | Lurie Higher Topos Theory mechanisation coverage (`verum_kernel::mechanisation_roadmap`) | stdout (`--format plain\|json`) |
| `--ar-roadmap` | Adámek–Rosický (1994) locally presentable and accessible category mechanisation coverage | stdout (`--format plain\|json`) |
| `--manifest-coverage` | `Verum.toml` manifest field wiring status (`load-bearing` / `partial` / `embedder-load-bearing` / `forward-looking`) | `manifest-coverage.json` |
| `--mls-coverage` | Multi-Level Security (MLS) classification topology (classified functions/params, `@declassify` boundaries, sink contexts) | `mls-coverage.json` |
| `--verify-ladder` | Per-cog verification-strategy ladder enumeration | stdout (`--format plain\|json`) |
| `--ladder-monotonicity` | The ν-ordinal monotonicity check on the verify ladder | stdout (`--format plain\|json`) |

### 1.7 Tooling-side band

| Flag | Verifies | Output |
|------|----------|--------|
| `--proof-term-library` | Inventory of canonical proof-term examples | `proof-term-library.json` |
| `--signatures` | Cross-format-roundtrip provenance signatures audit | `signatures.json` |
| `--attribute-registry` | Compiler attribute registry export (`name`, `category`, `doc`) | `attribute-registry.json` (with `--format json`) |
| `--stdlib-layers` | Embedded stdlib layer classification (`runtime` / `proof` / `meta`) | `stdlib-layers.{md,json}` |
| `--proof-archive` | Embedded VBC proof-archive theorem receipt and integrity audit | `proof-archive.{md,json}` |
| `--docker` | Container backend modifier for `--cross-format-roundtrip` (runs `coqc` / `lean` in canonical images) | modifier for `--cross-format-roundtrip` |

### 1.8 Aggregator

| Flag | Verifies | Output |
|------|----------|--------|
| `--bundle` | Current gate execution diagnostics with run and executable identity; no aggregate proof claim | `bundle.json` |

Run-bound receipts have distinct invocation identities even when inputs are
unchanged. Deterministic semantic outcomes do not make two executions the same run.

## 2. The bundle aggregator

`verum audit --bundle` orchestrates configured audit gates and records their
execution outcomes under a fresh run ID and executable hash. It does not import
legacy report files, whose inputs and invocation are unbound. `checks_passed`
reports configured gate execution; `l4_load_bearing` is false. The bundle is not
proof evidence or an implicit replay of every theorem in a repository. See
[native replay](../tooling/native-proof-replay.md) for exact-run proof receipts.

The meaning of success is specific to each gate. Dependency resolution,
metadata consistency, finite diagnostic samples, and certificate replay
answer different questions. A positive result in one does not discharge an
unverified obligation in another. `verum_kernel::verdict::VerificationVerdict::StructuralOnly`
keeps that distinction during verdict aggregation.

For a proof-admission workflow, archive the exact source statement, its
explicit assumptions, the elaboration receipt and the native certificate
result. A green architectural audit or successful external compilation of
a generated scaffold cannot replace those artifacts.

## 3. Gate-by-gate semantics

### 3.1 `--arch-discharges` — the catalog gate

Dispatches the 20 ATS-V kernel-discharge intrinsics (8 base, 4
surface, 4 operational-engine, and 4 adversarial-closure intrinsics)
and enumerates all 46 entries in the
[46-pattern catalog](./anti-patterns/overview.md)
(`AP-001`..`AP-046`) with stable RFC codes and documentation URLs,
writing `target/audit-reports/arch-discharges.json`. The gate exits
non-zero if any listed intrinsic fails to dispatch.

Per-cog anti-pattern checking runs in `phase_ats_v` during compilation
and across the whole corpus under `--arch-corpus`. ATS-V has **no**
suppression attribute and no global suppression override:
intentional crossings are declared via typed bridges or witnesses (see
[Explicit bridges and witnesses](./anti-patterns/overview.md#6-suppressions-and-exceptions)).

### 3.2 `--counterfactual` — non-destructive scenario battery

The counterfactual gate runs a synthetic battery covering every
canonical
[`ArchProposition`](./mtac.md) cross-product
with the [11-metric baseline `ArchMetric` set](./counterfactual.md).
Each battery entry asks:

> *Given this Shape, if we change one primitive, does the
> invariant still hold?*

The CLI gate runs a fixed 5-entry pin battery that intentionally tests all
four `InvariantStatus` outcomes (`HoldsBoth` on entry 1, `HoldsNeither` on
entries 2 and 3, `HoldsAltOnly` on entry 4, and `HoldsBaseOnly` on entry 5),
passing (`load_bearing: true`) iff every entry matches its `expected_status`
(`pin_ok: true`).

The output JSON carries each battery entry's observed and expected
`InvariantStatus` (four arms: `HoldsBoth` / `HoldsBaseOnly` /
`HoldsAltOnly` / `HoldsNeither`) so auditors can confirm all four branches
stay live without re-running the gate.

### 3.3 `--differential-kernel` — three-slot kernel agreement {#3-3-differential-kernel-two-kernel-agreement}

Runs the canonical certificate battery through the **3-slot**
`verum_kernel::kernel_registry::KernelRegistry::default()` registry:

1. **`proof_checker`** (Algorithm A) — bidirectional type-checking
   with explicit substitution + WHNF (`verum_proof::proof_checker`,
   re-exported at `verum_kernel::proof_checker`), the LCF-style
   trusted base.
2. **`proof_checker_nbe`** (Algorithm B) — independent
   normalisation-by-evaluation with closures + level-indexed quote
   (`verum_proof::proof_checker_nbe`, re-exported at
   `verum_kernel::proof_checker_nbe`).
3. **`kernel_v0`** (Slot C) — bootstrap metadata consistency wrapper
   around Algorithm A (`verum_kernel::kernel_registry::KernelV0Kernel`),
   checking certificate acceptance plus manifest cleanliness, bounded
   foundational footprint, and strict-intrinsic dispatch (not an
   independent term-checking implementation).

Per certificate, the gate emits `verum_kernel::kernel_registry::AgreementVerdict`:

- `Unanimous` (JSON tag `"unanimous_accept"`) — all registered
  kernels accept the certificate.
- `UnanimousReject` (JSON tag `"unanimous_reject"`) — all registered
  kernels reject (intentional negative control).
- `Disagreement` (JSON tag `"disagreement"`) — kernels disagree,
  listing `accepting` and `rejecting` kernel names (fails the gate;
  indicates a checker divergence bug).
- `Incomplete` (JSON tag `"incomplete"`) — a checker failed to
  complete operationally or fewer than two distinct kernels ran.

Agreement concerns the supplied certificates. It does not mean that every
source theorem was elaborated and checked, and does not constitute a proof
of the checkers' own soundness. A disagreement fails the audit.

### 3.4 `--differential-kernel-fuzz` — mutation property fuzzing

Layered atop `--differential-kernel`. Takes the canonical-
certificate roster, applies an 11-variant mutation grammar
(universe lifts, subterm swaps, binder rewrites, application
injections, ...), and runs every mutant through every kernel.
The property invariant: every mutant produces unanimous agreement
between kernels. Any disagreement is a kernel bug.

The campaign is bounded (default 500 iterations, deterministic
xorshift64* seed) so disagreements are reproducible across runs.

### 3.5 `--reflection-tower` — structural diagnostics

Inspects the model's four named stages: `Base`,
`StableUnderUniverseAscent`, `BoundedByOneInaccessible` and
`AbsoluteBoundaryEmpty`. Their data consists of declared rule footprints,
finite witness samples and citations.

The report carries `proof_status: "structural_only"` and
`load_bearing: false`. Positive stage and sample counts remain available as
diagnostics; both proof-discharge counts are zero. The command returns
nonzero because no proof of the named mathematical obligations was replayed.

Comparing declared cardinal indices does not establish a consistency bound.
Checking finitely many universe indices does not establish universal
stabilisation. See [Reflection tower](../verification/reflection-tower.md)
for the full field contract.

### 3.6 `--codegen-attestation` — per-pass discharge status

Verum's codegen pipeline is a chain of passes (VBC lowering,
SSA construction, register allocation, linear-scan reg-alloc,
LLVM emission, machine-code emission). Each pass has a published
soundness invariant (e.g., "register allocation preserves
program semantics"). The codegen-attestation gate reports per
pass:

- `Discharged` — the invariant has a published proof internal to
  Verum.
- `DischargedByFramework` — the invariant is resolved by a cited
  upstream proof in a registered framework `(lemma_path, framework,
  citation)`.
- `AdmittedWithIou` — the invariant is admitted with a named-but-unresolved
  IOU citing published external literature (CompCert, Vellvm,
  CompCertELF, ...) and a matching `core/verify/codegen_soundness/<tag>.vr`
  declaration.
- `NotYetAttested` — the invariant is trusted by code review only,
  with no recorded attestation.

All six passes in `verum_kernel::codegen_attestation::manifest()` carry
`AdmittedWithIou` with literature citations and matching `.vr` declarations;
individual entries advance to `DischargedByFramework` or `Discharged` as
their simulation proofs are mechanised.

### 3.7 `--framework-axioms` — citation roster

Walks every `@framework(name, "citation")` marker on axioms,
theorems, and lemmas; groups by framework; emits the structured
inventory. This *is* the project's external trust boundary.

Auditors reading the inventory should be able to enumerate, by
citation, exactly which external corpora the project's proof
soundness depends on. Foundation and citation mismatches are caught
by [`AP-023 FoundationForgery`](./anti-patterns/articulation.md#ap-023)
(declared foundation contradicts cited `@framework` corpus) and
[`AP-026 FoundationContentMismatch`](./anti-patterns/articulation.md#ap-026)
(code body uses constructs from a foreign foundation without a
bridge), while `--coord-consistency` flags verified theorems that
lack `@framework(...)` citations.

### 3.8 `--kernel-soundness` — external rule models

Emits rule-model files under `target/audit-reports/kernel-soundness/`.
These models and their assumptions must be reviewed separately. An external
assistant accepting a generated definition or axiomatization does not prove
that it faithfully represents Verum's implementation or a source theorem.
This audit is distinct from the public `verum export` command, which rejects
unsupported foreign theorem exports. See
[Proof export](../verification/proof-export.md).

## 4. JSON schema

Schema versions belong to individual report types. Consumers must dispatch
on the report kind and its supported version, not assume that all audit
commands share one schema.

| Report | Version | Proof-authority fields |
|---|---|---|
| `--proof-honesty` | `3` | Syntactic classification across nine proof-body categories (`crates/verum_cli/src/commands/audit/proof_honesty.rs`); no proof replay result. Specification honesty (`ARH-001` empty/defaulted `true` proposition, `ARH-002` vacuous postcondition/tautology, `ARH-003` assumption echoing `ensures ⊆ requires`, `ARH-004` contradictory precondition) is enforced separately in `crates/verum_verification/src/contract_honesty.rs` with depth-bounded traversal (`MAX_ANALYSIS_DEPTH = 256`). |
| `--kernel-discharged-axioms` | `3` | `proof_status`, `citation_count`, `discharge_count`, `evidence_breakdown`. |
| `--kernel-soundness` | `2` | `backend_models` counts abstract typing-schema derivations. `external_replay` is `not_run`. |
| `--external-prover-replay` | `2` | `execution_passes`, `schema_elaboration_complete`, `axiom_dependencies` and `implementation_correspondence`. |
| `--trust-extension-report` | `2` | Rule classifications, unresolved citations and reasons. |
| `--soundness-iou` | `3` | Separate totals and rows for each kind of unresolved rule. |
| `--reflection-tower` | `4` | `proof_status`, `load_bearing`, `structurally_consistent`, positive diagnostic counts and separate zero discharge counts. |

The apply-graph report exposes `dependencies_resolved` for each theorem
separately from `proof_status` and the `unverified_theorems` total. Unknown
schemas require an explicit adapter; do not silently interpret missing proof
status as successful certification.

For intrinsic reports, `computed`, `cited` and `needs_structural_args`
describe evidence origin. For reflection reports, `diagnostic_holds`
describes an observation and `discharges: false` states its proof limit.
Preserve these distinctions in dashboards and archives.

## 5. CI integration

A typical CI pipeline runs `verum audit --bundle` on every PR
and on the main branch's tip:

```yaml
# .github/workflows/ats-v-audit.yml
name: ATS-V audit

on: [push, pull_request]

jobs:
  bundle:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - name: Install Verum CLI (workspace crate verum_cli)
        run: cargo install --path crates/verum_cli
      - run: verum audit --bundle
      - uses: actions/upload-artifact@v4
        with:
          name: audit-reports
          path: target/audit-reports/
```

Two patterns worth establishing:

1. **Archive every bundle.json on main.** The `bundle.json`
   files form the project's *audit chronicle* — a
   chronologically-ordered record of every revision's verdict.
   Auditors review the chronicle, not just the latest snapshot.
2. **Diff per-gate verdicts across PRs.** A PR that flips
   `arch-discharges` from `ok` to `violations` is more
   informative than the absolute count of violations. The CI
   should surface deltas.

## 6. The dual verdict surface

Plain output gives a concise developer summary; JSON preserves detailed
observations for review and archival. Both must retain the scope of the
result. A user interface must not turn `structural_only` into a verified
badge merely because all diagnostic flags are positive.

## 7. What "load-bearing" means

Interpret `load_bearing` under the contract of the report that produced it.
An architectural consistency check is not a proof of every theorem in the
project. A successful native replay establishes a particular formal judgment
under its declared assumptions; source correspondence is a separate part of
source-level certification.

The intrinsic, reflection and apply-graph audits do not carry the proof
terms needed for their named mathematical obligations. Their structural
observations remain useful, but cannot acquire proof authority through a
bundle summary, a citation, or a successful check of a different statement.

## 8. Liveness pins — the audit's audit

A natural question: *"how do I know the audit gates are not
silently passing?"* Verum's answer is **liveness pins** — synthetic
inputs designed to *fail* the gate. Every gate ships with at
least one liveness pin:

- The `verum_kernel` unit test suite (`crates/verum_kernel/src/kernel_registry.rs`)
  pins a synthetic `AlwaysAcceptKernel` alongside the real kernels so any
  silent-acceptance regression in `KernelRegistry::verify_all` fails CI
  (while the CLI `--differential-kernel` gate runs `KernelRegistry::default()`
  with the three real slots: `proof_checker`, `proof_checker_nbe`, and
  `kernel_v0`).

These negative controls detect silent acceptance and broken diagnostics in
the exercised cases. They strengthen the test evidence but do not constitute
a proof of checker soundness or certify untested corpus declarations.

## 9. Adversarial diagnostic intrinsics

The intrinsic registry includes checks addressing attack patterns on the
ATS-V declarative surface. Their results are structural diagnostics, not
proofs of the annotated axiom declarations. See
[adversarial threat modelling](./red-team.md) for the attack catalog:

| Intrinsic | Pattern | Diagnostic purpose |
|---|---|---|
| `kernel_arch_capability_ontology_check`            | AT-1   | Every `Capability.CustomCapability(tag)` must have its `tag` registered before passing the ATS-V phase.  Blocks injection of fake high-privilege capabilities. |
| `kernel_arch_theorem_cve_required`                 | AT-2   | `Lifecycle.Theorem(...)` requires full CVE-closure regardless of the `strict` flag — Theorem-status semantically implies CVE+. |
| `kernel_arch_yoneda_canonical_roster_complete`     | AT-3   | A Yoneda equivalence verdict is binding only when the `agreements` list spans the full canonical 5-roster.  Blocks single-observer fabrication. |
| `kernel_arch_consumes_format_check`                | AT-5   | `consumes` field entries must match `<resource>/<positive_int> <unit>`.  Format violations surface as AP-025 DeclarationDrift. |

AT-4 (composition path traversal in `composes_with` resolution)
is delegated to the module-loader; documented for completeness in
[adversarial threat modelling](./red-team.md).

These names have Verum declarations and corresponding
`dispatch_intrinsic` arms. Cross-side alignment checks, including
`crates/verum_kernel/tests/k_arch_v_alignment.rs`, can detect drift between
those registries. Alignment does not supply a proof of an annotated theorem:
its statement, premises and proof term still require actual verification.

## 10. The transitive peer-resolution layer

Most ATS-V checks are *local* — they inspect a single cog's
declared shape against its own body.  Two checks operate at the
*cross-cog* level: AP-019 `FoundationDowngrade` and AP-024
`TransitiveLifecycleRegression`.  Both walk the
`composes_with` graph, but the walks behave differently from
the local checks in two ways:

1. **The graph is built incrementally.**  Each cog's parsed
   `@arch_module(...)` shape is registered as it is compiled,
   building a session-scoped peer registry.  An unregistered peer
   when the resolver runs is silently skipped (no false positive).
   The single-pass architecture is preserved.
2. **The walk is depth-aware.**  Direct one-hop drift is
   already caught by the standard peer-resolution check.  The
   transitive layer walks *deeper* — depth `≥ 2` only — so it
   produces a strictly different diagnostic class.

### 10.1 The transitive walker

A depth-first walker iterates the peer graph from a starting
cog, visiting every reachable cog with cycle prevention and a
depth fuse of **32** hops (sufficient for every observed
real-world graph).  Each visit carries the `path` traversed,
the visited cog's `shape`, and the current `depth`; callers
filter by `depth ≥ 2` to isolate the transitive class.

Two policy adapters use the walker:

- `resolve_transitive_lifecycle_regressions` — reports any
  reachable peer whose `Lifecycle.rank()` is strictly **less than** the
  starting cog's (`Theorem(6) > ... > Retracted(0)`), surfacing the
  `(intermediate, terminal, regressed_lifecycle)` tuple.
- `resolve_transitive_foundation_downgrades` — reports any
  reachable peer whose `foundation` is distinct from and mutually
  non-subsumed with the starting cog's foundation, surfacing the
  `(peer, peer_foundation, self_foundation)` tuple.

Both adapters are *pure functions* over the peer registry
snapshot — re-runnable, deterministic, idempotent.

### 10.2 Wiring into the audit pipeline

Each cog's ATS-V phase calls the two adapters against the
session peer registry, populating two new diagnostic-context
fields.  The regular AP-019 and AP-024 emitters then consume
these alongside the direct-edge findings, so a single cog's
audit report contains both immediate and transitive
violations.

The per-attribute fast path (used when no peer registry is
available) leaves these fields empty: cross-cog claims are only
supported in the registry-aware entry point that snapshots the
peer graph before resolving.

### 10.3 Verifying the layer

The cross-side pin suite includes four pins dedicated to this
layer; see
[Cross-side pin tests §7](./cross-side-pin#7-transitive-peer-walker-pins)
for the full contract.

Note that `verum audit --arch-discharges` dispatches the 20 static
`arch_intrinsics` and enumerates `AntiPatternCode::full_list()` without
walking per-cog graphs; transitive lifecycle and foundation resolution
runs via `verum_kernel::arch_transitive` during session-aware compilation
passes (`phase_ats_v`), while `verum audit --arch-corpus` reports per-cog
violation summaries (`{"code", "name", "summary"}`) over the parsed corpus.

### 10.4 Reusing the walker

Cross-cog anti-patterns that require depth-aware traversal can share this
walker so that cycle prevention and the 32-hop depth bound stay uniform
across the audit catalog:

- AP-018 `MissingHandoff` — inspects direct edges for required peer
  capabilities missing from `exposes`; transitive capability handoffs
  across intermediate cogs are outside its direct-edge check.
- AP-022 `CapabilityLaundering` — performs its own multi-hop walk on the
  privilege chain rather than sharing the transitive peer walker.

Adapters that only need the *first* violation can short-circuit
the traversal — a useful optimisation for high-fanout peer
graphs.

## 11. Cross-references

- [Anti-pattern overview](./anti-patterns/overview.md) —
  the 46-pattern catalog the `--arch-discharges` gate consumes.
- [Adversarial threat modelling](./red-team.md) — detailed
  exposition of AT-1..AT-10 attack vectors and their closures.
- [Cross-side pin tests](./cross-side-pin.md) — kernel ↔ Verum
  alignment discipline that prevents drift in the discharge
  catalog.
- [Operationalisation surface](./operationalisation.md) — the
  pure-data helpers the audit reports cite.
- [Counterfactual reasoning](./counterfactual.md) — the
  underlying engine for the `--counterfactual` gate.
- [Adjunctions](./adjunctions.md) — the recogniser for the
  `--adjunctions` gate.
- [Verification → soundness gates](../verification/soundness-gates.md)
  — the predicate-level formalisation of every gate.
- [Verification → trusted kernel](../verification/trusted-kernel.md)
  — the trusted base the kernel-recheck and differential-kernel
  gates verify against.
- [Tooling → CLI](../tooling/cli.md) — the full `verum audit`
  CLI surface.
