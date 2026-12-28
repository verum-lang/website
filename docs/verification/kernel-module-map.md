---
sidebar_position: 5
title: "Kernel module map — the trusted infrastructure inventory"
description: "Every module in the verum_kernel crate, what it does, what trust it bears, and how the audit gates consume it."
slug: /docs/verification/kernel-module-map
---

# Kernel module map

The `verum_kernel` crate contains proof checkers, inference machinery,
metadata registries and diagnostic audits. Membership in this crate does not
give every module proof authority. This map distinguishes their roles; a trust
review must follow the particular admission path used by a certificate.

For the layered architecture overview see
[Trusted kernel](./trusted-kernel.md). For the audit gates that
consume these modules see
[Audit protocol](../architecture-types/audit-protocol.md).

---

## Quick start {#quick-start}

Classify Verum's layered trust boundary between the irreducible core kernel and the differential audit layer:

```verum
/// Model Verum's layered trust boundary: minimal core kernel vs differential audit layer.
type TrustLayer is CoreKernel | DifferentialAudit;

fn layer_name(layer: &TrustLayer) -> Text {
    match layer {
        TrustLayer.CoreKernel => "Layer A (irreducible core)",
        TrustLayer.DifferentialAudit => "Layer B (differential audit)",
    }
}

fn main() {
    let a = TrustLayer.CoreKernel;
    assert_eq(layer_name(&a), "Layer A (irreducible core)");
    print(f"kernel-module-map: {layer_name(&a)}");
}
```

## Inspecting a typing context in Verum

In the standard library, `core.verify.kernel_soundness.judgment.Context` owns an ordered sequence of name and type bindings. Create an empty context with `Context.new()` and extend it with `bind`. When two bindings share a name, `context_lookup` borrows the most recent type. A missing name yields `Maybe.None`. `context_length` counts every binding, including shadowed ones. Use `core_term_head` to inspect the outer form of a borrowed term while the context retains its payload.

## 1. Trust layer A — the irreducible core

The minimum that must be trusted for soundness:

| Module | Role |
|--------|------|
| `proof_checker` | Substitution-based Π/Σ/Id, first-order indexed-inductive, and transparent `Let` checker (17 rules): bidirectional `infer` / `check`, universe handling, fuel-bounded `whnf` and capture-avoiding substitution. |
| `proof_checker_nbe` | Normalization-by-evaluation checker using closures and level-indexed quotation. See [differential testing](./two-kernel-architecture.md) for agreement checks on supplied judgments. |
| `proof_checker_meta` | Universe-lift operations, including `shift_universes` and `shift_universes_in_context`. A term transformation does not establish a theorem of self-consistency. |
| `support` | Shared `CoreTerm` normaliser family (`normalize` / `normalize_full` / `normalize_with_axioms` / `normalize_with_inductives` over a `NORMALIZE_STEP_LIMIT`-bounded driver), capture-avoiding `substitute`, `definitional_eq` / `definitional_eq_with_axioms`, and the fail-closed `replay_smt_cert` / `replay_smt_cert_with_obligation` envelope validators (which validate envelope schema/hash and return `Err(KernelError::UnsupportedSmtCertificate)`). Cofibration and interval operations live separately in `cofibration.rs` and `interval.rs`. |
| `term` | The `CoreTerm` data type — proof-term representation. 32 constructors covering `Var` / `Constructor` / `Universe` / Π / Σ + cubical (`PathTy` / `Refl` / `PathOver` / `HComp` / `Transport` / `Glue`) + refinement + quotient (`Quotient` / `QuotIntro` / `QuotElim`) + inductive (`Inductive` / `Elim`) + SMT envelope (`SmtProof`) + framework axiom + Diakrisis (`EpsilonOf` / `AlphaOf` / `ModalBox` / `ModalDiamond` / `ModalBigAnd` / `Shape` / `Flat` / `Sharp`). |
| `ctx` | Typing context (`Context`) + framework-axiom attribution (`FrameworkId`). Surface: `extend` / `lookup` / `depth`; every registered axiom carries a `FrameworkId` so `verum audit --framework-axioms` can enumerate the full external-trust set. |
| `errors` | `CheckError` / `KernelError` — the kernel's error surface. |
| `verdict` | Canonical `VerificationVerdict`, including `StructuralOnly`. Aggregation preserves structural obligations; they cannot become discharged proofs by combination with unrelated accepted judgments. |
| `canonical_battery` | The 24-cert canonical battery — single source of truth shared by `verum audit --differential-kernel` (in-process N-kernel) and `--differential-lean-checker` (Rust ↔ Lean). Each `CanonicalCert` carries its own `expected_outcome` (no parallel lookup table). |
| `equivalence` | Alpha-equivalence of named `CoreTerm` syntax, comparing bound names by binder position including lexical shadowing while preserving free-name identity. |
| `antichain` | Shared canonicalization (`minimal`) for finite distributive-lattice normal forms used by interval and cofibration algebras. |
| `record_telescope` | Named record operations elaborated to the kernel's ordinary Σ rules via ordered substitution and partial-write plans. |

The portable native admission path in `verum_proof` uses the substitution
and normalization checkers for an exact judgment. Source certification adds
the parser and scoped elaborator to that path. Other `CoreTerm` rules, solver
adapters and bootstrap manifests have separate trust obligations; citing a
native checker does not establish the correctness of those adapters.

---

## 2. Trust layer B — the differential and registry layer

| Module | Role |
|--------|------|
| `differential` | Differential-kernel testing harness — runs every certificate through every registered kernel. |
| `differential_fuzz` | Property-based mutation fuzzer over the kernel registry (11-variant mutation grammar). |
| `kernel_registry` | N-kernel registry trait `KernelChecker` (`name` + `description` + `verify`) + `KernelV0Kernel` (Algorithm C) + `verify_all` aggregator producing an `AgreementVerdict`. |

These modules surface *kernel-implementation* trust at audit time
(`verum audit --differential-kernel{,-fuzz}`).

---

## 3. Trust layer C — the audit registry & meta-soundness

| Module | Role |
|--------|------|
| `zfc_self_recognition` | The 7-rule `KernelRuleId` audit registry + per-rule ZFC + inaccessible decomposition. |
| `reflection_tower` | Declared footprints and finite reflection diagnostics; `StructuralOnly`, no proof discharge ([reflection tower](./reflection-tower.md)). |
| `reflection` | Meta-level reflection primitives (Gödel-coding, term reflection). |
| `godel_coding` | Gödel-numbering for meta-level proof manipulation. |

These modules organize the intended meta-theory and its diagnostics. A
finite sample, declared cardinal footprint or bibliography entry is not a
proof of the named mathematical theorem. In particular, this registry does
not establish a way around Gödel's incompleteness theorems.

---

## 4. Architectural type system (ATS-V)

| Module | Role |
|--------|------|
| `arch` | Six top-level architectural primitives — `Capability` / `Boundary` / `Lifecycle` / `Foundation` / `Tier` / `Shape` (composition relations live in `arch_composition`, MSFS-stratum classification in `MsfsStratum`). |
| `arch_parse` | `@arch_module(...)` named-args → `Shape` parser. |
| `arch_phase` | the architectural-type-checking phase — the architectural type-checking phase wired into the compiler pipeline. |
| `arch_anti_pattern` | The 46-pattern anti-pattern catalog (`ATS-V-AP-001`..`ATS-V-AP-046`) with stable error codes covering structural architecture, MTAC, articulation hygiene, and proof honesty. |
| `arch_composition` | Composition algebra `Shape ⊗ Shape`. |
| `arch_corpus` | Cross-cog corpus invariants (cycle detection, transitive lifecycle regression). |
| `arch_mtac` | Modal-Temporal Architectural Calculus primitives (Decision / Observer / ModalAssertion / TimePoint / ArchProposition). |
| `arch_probe` | Executable counterexample probes — one falsifiable `Shape` + `DiagnosticContext` probe per anti-pattern roster code. |
| `arch_rows` | Inference-first capability-row algebra (lattice without top `⊤`, provenance product, `carry(T)` composition, and domain-flow checks). |
| `arch_counterfactual` | Counterfactual reasoning engine + metric extraction. |
| `arch_adjunction` | Adjunction analyzer for refactoring (4 canonical adjunctions). |
| `arch_yoneda` | Yoneda-equivalence checker per ATS-V spec §20.7. |
| `arch_capability_inference` | Capability ontology — primitive-call → `Capability` resolver feeding `PhaseInputs.inferred_used_capabilities` (AP-001 CapabilityEscalation). |
| `arch_transitive` | Transitive peer-graph traversal for multi-hop ATS-V checks (AP-019 FoundationDowngrade, etc.). |

For the surface documentation see
[Architecture-as-Types](../architecture-types/index.md).

---

## 5. Verification goals & dispatchers

| Module | Role |
|--------|------|
| `verification_goal` | Unified `VerificationGoal` type — the single verification surface covering function contracts, theorem propositions, and refinement-type predicates. |
| `separation_logic` | Heap-aware separation-logic primitives — the verification surface for stateful programs ([separation logic](./separation-logic.md)). |
| `cert` | Untrusted `SmtCertificate` solver envelope (schema-versioned, carrying opaque trace bytes and an obligation hash). `replay_smt_cert` validates envelope metadata and rejects all recognized envelopes with `KernelError::UnsupportedSmtCertificate` because opaque solver traces lack checked proof reconstruction; automated solvers are not removed from the TCB by this envelope. |
| `intrinsic_dispatch` | Intrinsic diagnostic dispatch. Computed flags and citations produce structural evidence; they do not prove the theorem named by an annotation. |
| `inductive` | Inductive type registration + strict-positivity walker (`K-Pos`). |
| `infer` | Type inference machinery for the broader kernel surface. |

---

## 6. Categorical and cubical infrastructure

A substantial part of the kernel ships ∞-categorical and cubical primitives
used by the proof corpora. Each module corresponds to a named
mathematical structure:

| Module | Mathematical structure |
|--------|----------------------|
| `adjoint_functor` | Adjoint Functor Theorem (HTT 5.5.2.9 / Special AFT) — V0 algorithmic kernel rule constructing adjoint pairs L ⊣ R from solution-set conditions. |
| `cartesian_fibration` | Cartesian / coCartesian fibrations (HTT 3.1) + Straightening / Unstraightening (HTT 3.2.0.1) — algorithmic kernel rules. |
| `cofibration` | Cubical cofibration calculus — interval subsumption and face-formula algebra. |
| `factorisation` | Factorisation systems on (∞,1)-categories — V0 algorithmic kernel rule (HTT 5.2.8). |
| `grothendieck` | ∞-Grothendieck construction (HTT 5.1.4) — algorithmic kernel rule. |
| `infinity_category` | Native (∞,n)-categorical kernel infrastructure. |
| `infinity_topos` | (∞,1)-topos infrastructure — algorithmic kernel rule (Lurie HTT 6.1). |
| `interval` | Free De Morgan interval algebra (`IntervalLiteral` / `IntervalExpr`), distinct from endpoint cofibrations and fibrant universe terms. |
| `limits_colimits` | Limits and colimits in (∞,1)-categories — algorithmic kernel rule (HTT 1.2.13 + HTT 5.5.3 + HTT 4.4). |
| `pronk_fractions` | Pronk's bicategory of fractions (Pronk 1996, *Compositio Mathematica* 102.3). |
| `reflective_subcategory` | Reflective subcategories (HTT 5.2.7) — algorithmic kernel rule. |
| `total_glue` (`total_glue.rs` + `total_glue/equivalence.rs`, `total_glue/partial.rs`, `total_glue/partial/substitution.rs`) | Derived strict `Glue` rules on a total face or finite partial cover (`GlueCover`), including specialized `Equiv<T, A>` field projection and single-coordinate interval substitution. |
| `truncation` | n-truncation τ_{≤n} for (∞,1)-categories — V0 algorithmic kernel rule (HTT 5.5.6). |
| `universe_ascent` | Categorical-coherence `K-Universe-Ascent` kernel rule + `UniverseTier` — verifies meta-classifier applications `M_stack(α)` ascend the universe hierarchy soundly. |
| `whitehead` | Whitehead criterion for (∞,n)-equivalence — V0 algorithmic kernel rule (HTT 1.2.4.3 generalised). |
| `yoneda` | Yoneda embedding + ∞-Kan extensions — algorithmic kernel rules. |

These modules cite the published mathematical literature; their
content is admitted under `@framework(...)` markers visible to
the [framework-axiom audit](./framework-axioms.md).

---

## 7. Soundness adapters

| Module | Role |
|--------|------|
| `axiom` | `CoreTerm::Axiom` constructor — the only path from external citation into a kernel-checkable term. |
| `framework_citation` | `@framework(name, "...")` → `FrameworkCitation` data layer + manifest collector. |
| `accessibility` | Adámek-Rosický 1.26 — algorithmic λ-filtered colimit closure of κ-accessible categories (the second MSFS load-bearing pivot after HTT 5.1.4 Grothendieck construction; unblocks MSFS §6.1 β-part Step 4 and the AR-AFT-based Lemma 10.3 (ι, r) construction). |
| `foundation_profile` | The `FoundationProfile` enum — 10 variants spanning the ZFC family (`Zfc`, `ZfcOneInaccessible`, `ZfcTwoInaccessibles`, `ZfcThreeInaccessibles`), the MLTT family (`Mltt`, `MlttUip`, `PredicativeMltt`), `Hott`, `Cubical`, and `Cic`. Drives per-corpus foundation classification + audit filtering. |
| `foreign_system` | The `ForeignSystem` enum — single source of truth for the 7 external proof systems Verum exports / re-checks against (`Coq`, `Lean4`, `Mizar`, `Isabelle`, `Agda`, `Dedukti`, `Metamath`). |
| `diakrisis_bridge` | Records explicitly assumed bridge results in a `BridgeAudit` for consumers of the round-trip and coherence helpers. |
| `eps_mu` | Checks conditions on supplied articulation and enactment terms. The general τ-witness remains a bridge assumption. The schema inventory therefore omits the general `K_Eps_Mu` typing rule. |
| `depth` | M-iteration depth witnesses for the refinement family — both `m_depth` (finite-valued, Diakrisis T-2f*, used by baseline `K-Refine`) and `m_depth_omega` (ordinal-valued via Cantor-normal-form prefix below ε₀, Theorem 136.T transfinite stratification, used by `K-Refine-omega`). |

### 7a. The `soundness/` submodule

The `soundness/` submodule contains rule-model emitters for external proof
assistants. These are separate from native source certification. A generated
model can assume its own typing rules, postulate a result, or prove a claim
about a simplified representation; acceptance by an external prover alone
does not establish soundness of the Verum implementation or correspondence
with an original corpus theorem. The modules include:

| Module | Role |
|--------|------|
| `soundness::mod` | Owns the canonical rule status inventory, registered IOU assumptions and drift checks. Records native refusals and missing model judgments separately. |
| `soundness::lean` | Emits the supported abstract `Typing` schemas and their constructor proofs in Lean. |
| `soundness::coq` | Emits the supported abstract `Typing` schemas and their constructor proofs in Coq. |
| `soundness::isabelle` | Emits a proof for the structural fragment covering variables, universes, dependent functions and dependent pairs. |
| `soundness::agda` | Emits a rule inventory in Cubical Agda. The artifact records citations and omissions and supplies no typing proofs. |
| `soundness::discharge_status` | Defines the separate `DischargeStatus` used by the bootstrap and codegen attestation manifests. |
| `soundness::kernel_v0_manifest` | The `kernel_v0` manifest verifier table (10 bootstrap rules: K-Var/K-Univ/K-Pi-Form/…). |
| `soundness::apply_graph` | Dependency-resolution walker. Reports `dependencies_resolved` separately from `proof_status` and `unverified_theorems`; it does not type-check proof applications. |
| `soundness::corpus_export` | Per-foundation corpus serialiser. |
| `soundness::expr_translate` + `soundness::proof_body_translate` | AST → per-foundation expression / tactic-script translators. |

`verum audit --trust-extension-report` classifies the rules in
`canonical_rules()` as `Proved`, `UnverifiedFrameworkReference`,
`Admitted`, `Unsupported` or `ModelUnavailable`. The `Proved`
classification concerns the abstract rule schema. [Framework axioms](./framework-axioms.md#the-iou-axiom-registry-kernel-rule-trust-extension)

---

## 8. Codegen-attestation

| Module | Role |
|--------|------|
| `codegen_attestation` | Per-pass codegen kernel-discharge manifest (CompCert-style simulation theorems). |

The audit gate `verum audit --codegen-attestation` walks every
codegen pass's per-pass invariant.

---

## 9. Tactic + proof infrastructure

| Module | Role |
|--------|------|
| `tactic_elaborator` | Tactic-to-proof-term elaboration — connects Verum proof bodies (`proof { ... }` blocks) to kernel-checkable `Certificate` values via `CoreTerm`. |
| `tactics_industrial` | Industrial-grade tactic infrastructure — production tactics (`lia` / `decide` / `induction` / `congruence` / `eauto` / …) that close subgoals via decision procedures or structural recursion, **not** via SMT delegation. |
| `proof_tree` | `KernelProofNode` + proof-tree replay foundation for Verum-native, canonical, and ALETHE proof-format consumption. |
| `proof_view` | Interactive proof-state explorer — current surface for stepping through the kernel's inference tree. |
| `mechanisation_roadmap` | The HTT + Adámek-Rosický mechanisation roadmap manifests — V0 algorithmic kernel rule pinning the trajectory from cited admits to fully kernel-checked discharges. |

---

## 10. Round-trip + cross-format

| Module | Role |
|--------|------|
| `round_trip` | Compares supplied terms through structural and canonical-form operations. `check_round_trip_v2` records the bridge assumptions it uses. The schema inventory omits the general `K_Round_Trip` typing rule. |
| `cross_format_gate` | Cross-format CI hard gate — coverage matrix tracking which proofs export to which prover, surfacing gaps to the audit pipeline. |

These modules record translation and coverage checks. The public
[proof-export](./proof-export.md) admission boundary remains separate: lossy
foreign theorem export is rejected rather than emitted as a certificate.

---

## 11. Performance + caching

| Module | Role |
|--------|------|
| `normalize_cache` | `NormalizeCache` — DashMap memo for `support::normalize` / `normalize_with_axioms` / `normalize_with_inductives` keyed on a stable structural hash; the `definitional_eq` fast-path. |
| `ordinal` | Native ordinal arithmetic for the kernel — Cantor normal form with large-cardinal extensions; consumed by the modal-depth machinery (`depth::m_depth_omega`) and the reflection tower. |

---

## 12. The library entry point

| Module | Role |
|--------|------|
| `lib` | The crate's `lib.rs` — re-exports the public API plus integration code (the `KERNEL_RULE_NAMES` constant, the public-API `KernelProofNode` re-export, the `record_inference` helper, etc). |

---

## 13. Module count summary

```text
Layer A — irreducible core & core syntax   : 12 files
Layer B — differential / registry          :  3 files (incl. KernelV0Kernel in kernel_registry.rs)
Layer C — meta-soundness                   :  4 files
ATS-V                                      : 14 files (incl. arch_probe, arch_rows, arch_capability_inference, arch_transitive)
Verification goals / dispatchers           :  6 files
Categorical & cubical infrastructure       : 19 files (16 top-level + 3 files under total_glue/)
Soundness adapters                         : 20 files (8 top-level + 12 files under soundness/)
Codegen attestation                        :  1 file
Tactics / proof tree                       :  5 files
Round-trip / cross-format                  :  2 files
Performance / caching                      :  2 files
Library entry point                        :  1 file (lib.rs)
                                           ──────────
                                             89 .rs files total
```

The Layer A irreducible core (`proof_checker.rs` + the supporting
`support.rs` driver that every kernel rule consumes for
normalisation and definitional equality) is the auditor-readable
trusted base. Everything else either cites Layer A or consumes
its output. `cargo test -p verum_kernel --lib` pins an extensive
lib-test suite plus integration tests against this boundary.

---

## 14. Cross-references

- [Trusted kernel](./trusted-kernel.md) — the three-layer rule
  architecture.
- [Three-kernel architecture](./two-kernel-architecture.md) — Layer B.
- [Reflection tower](./reflection-tower.md) — Layer C.
- [Separation logic](./separation-logic.md) — the
  `separation_logic` module's user surface.
- [Framework axioms](./framework-axioms.md) — the citation
  inventory consuming `framework_citation`.
- [Architecture-as-Types](../architecture-types/index.md) — the
  `arch_*` modules.
- [Audit protocol](../architecture-types/audit-protocol.md) —
  the gates consuming all of the above.
