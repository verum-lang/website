---
sidebar_position: 32
title: verify
description: Gradual verification levels, proof-attempt policy dispatch, certificate envelope inspection, AC/OC coherence certificates, and kernel soundness inventories.
status: partial
status_detail: "Interpreter conformance tests pass across core-tests/verify/{level, attempt, certificate, coherence}, core-tests/verify/kernel_soundness/{judgment, model, rules, theorem, theorems}, and core-tests/verify/kernel_v0/{context, core_term, judgment, soundness, rules/*, lemmas/*}, covering all twelve VerificationLevel variants, ProofAttempt policy dispatch, CertificateSummary validation, AC/OC coherence certificates, the abstract kernel soundness schema, and the bootstrap kernel_v0 terms, derivations, typing rules, and discharge lemma helpers. Kernel-discharge axiom modules and native AOT parity are tracked separately."
---

# `core.verify` — Verification policy, certificates, and soundness inventories

`core.verify` is the Ring 4 (`language-services` in `core/rings.toml`) standard
library companion to Verum's compiler-owned verification pipeline. It splits
cleanly into two surfaces:

1. **User-facing policy and certificate surface** — re-exported at the
   `core.verify.*` umbrella root:
   - `core.verify.level`: the 12-level gradual verification ladder, ordinal
     projection, and capability predicates.
   - `core.verify.attempt`: `ProofAttempt` and `VerificationOutcome` policy
     dispatch matching the compiler's check-elision table.
   - `core.verify.certificate`: read-only `CertificateSummary` envelope
     inspection and schema validation.
   - `core.verify.coherence`: operational α-cert ⟺ ε-cert coherence
     certificates (`CoherenceCert`, `CoherenceVerdict`, `RoundTripWitness`,
     `IdentityCoherenceCert`).
2. **Meta-theoretic and soundness attestation surface** — mounted explicitly by
   qualified path so the user-facing namespace stays uncluttered:
   - `core.verify.kernel_soundness`: 38-rule abstract kernel schema inventory.
   - `core.verify.kernel_v0`: bootstrap Calculus of Constructions (CoC) model
     and 10-rule audit roster.
   - `core.verify.kernel_self_soundness`: predicative reflection-tower
     discharge axioms.
   - `core.verify.codegen_soundness`: six compiler-pass simulation discharge
     axioms.
   - `core.verify.separation_soundness`: separation-logic surface alignment
     discharge axiom.

## Choosing a verification module {#choosing-a-verification-module}

| Need | Use | Module |
| --- | --- | --- |
| Parse, compare, and render the 12 gradual verification levels (`Runtime`..`Synthesize`) | `VerificationLevel`, `parse_level`, `nu_render`, `is_stricter_than` | `core.verify.level` (re-exported at `core.verify`) |
| Evaluate check-elision policy for a `ProofAttempt` against a target level | `ProofAttempt`, `VerificationOutcome`, `evaluate_attempt`, `requires_runtime_check` | `core.verify.attempt` (re-exported at `core.verify`) |
| Inspect and schema-validate emitted proof certificate envelopes | `CertificateSummary`, `validate_schema`, `CERTIFICATE_SCHEMA_VERSION_MAX` | `core.verify.certificate` (re-exported at `core.verify`) |
| Verify operational α-cert ⟺ ε-cert coherence witnesses | `CoherenceCert`, `CoherenceVerdict`, `RoundTripWitness`, `IdentityCoherenceCert` | `core.verify.coherence` (re-exported at `core.verify`) |
| Audit kernel rule rosters, CoC bootstrap terms, or discharge axioms | `kernel_soundness`, `kernel_v0`, `kernel_self_soundness`, `codegen_soundness`, `separation_soundness` | Qualified `core.verify.*` submodules |
| Author formal theorems, proof terms, or logical combinators directly | [`core.proof`](./proof) or [`core.logic`](./logic) | Sibling formal-methods modules |

## Mapping levels to attributes and CLI modes {#level-attribute-mapping}

| `@verify(...)` annotation | `core.verify.level.VerificationLevel` | `verum verify --mode` | Guarantee |
|---|---|---|---|
| `@verify(runtime)` | `Runtime` | `runtime` | Runtime assertion checks only |
| `@verify(static)` | `Static` | `proof` | Fast syntactic / dataflow discharge without heavy SMT |
| `@verify(fast)` / `@verify(formal)` | `Fast` / `Formal` | `proof` (default) | Standard SMT verification of refinements and contracts |
| `@verify(proof)` / `@verify(thorough)` | `Proof` / `Thorough` | `proof` / `thorough` | Extended timeout, portfolio race, termination & invariants |
| `@verify(reliable)` / `@verify(certified)` | `Reliable` / `Certified` | `certified` | Cross-validated obligations + kernel-rechecked proof certificates |
| `@verify(coherent_static)` / `@verify(coherent_runtime)` / `@verify(coherent)` | `CoherentStatic` / `CoherentRuntime` / `Coherent` | `proof` | AC/OC operational coherence (α-cert ⟺ ε-cert symbolic/runtime/bidirectional) |
| `@verify(synthesize)` | `Synthesize` | `proof` | Witness synthesis (modally orthogonal upper bound) |

:::note{title="Policy and attestation surface, not a runtime solver"}
The compiler owns SMT solving, proof extraction, kernel replay, and certificate
signing. Functions in `core.verify` operate on pure policy and metadata values
handed to library code: calling `evaluate_attempt`, `validate_schema`, or
`verify_alpha_epsilon_correspondence` does not invoke an SMT solver or forge a
kernel-checked proof trace.
:::

## Quick start {#quick-start}

```verum
mount core.verify.{
    VerificationLevel, ProofAttempt, VerificationOutcome,
    CertificateSummary,
    parse_level, nu_render, is_stricter_than,
    evaluate_attempt, requires_runtime_check,
    validate_schema,
};
mount core.verify.certificate.CERTIFICATE_SCHEMA_VERSION_MAX;

fn main() {
    let level = parse_level("certified").unwrap();
    assert_eq(nu_render(level), "ω·2+2");
    assert(is_stricter_than(level, VerificationLevel.Formal));

    let outcome = evaluate_attempt(level, ProofAttempt.Proven);
    assert(outcome is VerificationOutcome.ElideCheck);
    assert(!requires_runtime_check(outcome));

    let failed = evaluate_attempt(
        VerificationLevel.Static,
        ProofAttempt.Failed("solver timeout"),
    );
    assert(requires_runtime_check(failed));

    let cert = CertificateSummary {
        schema_version: CERTIFICATE_SCHEMA_VERSION_MAX,
        backend: "verum-native",
        backend_version: "1.0",
        obligation_hash: "sha256:goal-1",
        verum_version: "0.1.0",
        created_at: "2025-01-15T12:00:00Z",
        metadata: [("strategy", "certified"), ("timeout_ms", "30000")],
    };
    assert(validate_schema(cert));
    print(f"verify ok: {nu_render(level)}\n");
}
```

## Module map

| Submodule | Re-exported at `core.verify`? | Role |
|---|---|---|
| `core.verify.level` | Yes | 12-variant `VerificationLevel`, ordinal projection, parsing, and capability predicates |
| `core.verify.attempt` | Yes | `ProofAttempt`, `VerificationOutcome`, `evaluate_attempt`, and outcome predicates |
| `core.verify.certificate` | Yes | `CERTIFICATE_SCHEMA_VERSION_MAX`, `CertificateSummary`, `validate_schema`, metadata lookup |
| `core.verify.coherence` | Yes | α-cert ⟺ ε-cert coherence protocol, `CoherenceVerdict`, `RoundTripWitness`, `IdentityCoherenceCert` |
| `core.verify.kernel_soundness` | No (qualified mount) | 38-rule `KernelRule` inventory, `LemmaStatus` classification, and census queries |
| `core.verify.kernel_v0` | No (qualified mount) | Bootstrap 5-constructor CoC model (`CoreTerm`, `Context`, `Derivation`, `DefinitionalEquality`) and `soundness_roster()` |
| `core.verify.kernel_self_soundness` | No (qualified mount) | Predicative reflection-tower `@kernel_discharge` axioms |
| `core.verify.codegen_soundness` | No (qualified mount) | Six codegen-pass simulation `@kernel_discharge` axioms |
| `core.verify.separation_soundness` | No (qualified mount) | Separation-logic `.vr` ↔ kernel surface alignment `@kernel_discharge` axiom |

---

## Verification levels

`core.verify.level` defines twelve discharge strategies ordered strictly along a
countable-ordinal ladder $\nu = \omega \cdot c + k$. There is no `Off` level:
`Runtime` ($\nu = 0$) is the floor and retains dynamic checks. `Refinement` and
`Termination` are not separate levels — refinement checks start at `Static`, and
termination/invariant obligations enter at `Thorough`.

```verum
public type VerificationLevel is
    | Runtime          // ν = 0     — dynamic check
    | Static           // ν = 1     — dataflow / CBGR / const fold
    | Fast             // ν = 2     — bounded single-solver SMT
    | Formal           // ν = ω     — full SMT portfolio
    | Proof            // ν = ω+1   — tactic proof + kernel re-check
    | Thorough         // ν = ω·2   — formal + invariant obligations
    | Reliable         // ν = ω·2+1 — thorough + cross-solver agreement
    | Certified        // ν = ω·2+2 — reliable + certificate export
    | CoherentStatic   // ν = ω·2+3 — α-cert + symbolic ε-claim
    | CoherentRuntime  // ν = ω·2+4 — α-cert + runtime ε-monitor
    | Coherent         // ν = ω·2+5 — α/ε bidirectional check
    | Synthesize;      // ν ≤ ω·3+1 — inverse search across synthesis space
```

`VerificationLevel` implements `PartialEq`, `Eq`, `Clone`, `Copy`, `Display`
(renders the canonical annotation string), and `Debug` (renders the variant
name).

### Ordinal ladder and capability matrix

| Variant | `to_annotation` | `nu_omega_coeff` | `nu_finite_offset` | `nu_render` | `requires_smt` | `allows_runtime_fallback` | `emits_certificate` | `requires_coherence_checker` |
|---|---|---:|---:|---|---|---|---|---|
| `Runtime` | `"runtime"` | 0 | 0 | `"0"` | `false` | `true` | `false` | `false` |
| `Static` | `"static"` | 0 | 1 | `"1"` | `true` | `true` | `false` | `false` |
| `Fast` | `"fast"` | 0 | 2 | `"2"` | `true` | `false` | `false` | `false` |
| `Formal` | `"formal"` | 1 | 0 | `"ω"` | `true` | `false` | `false` | `false` |
| `Proof` | `"proof"` | 1 | 1 | `"ω+1"` | `true` | `false` | `true` | `false` |
| `Thorough` | `"thorough"` | 2 | 0 | `"ω·2"` | `true` | `false` | `false` | `false` |
| `Reliable` | `"reliable"` | 2 | 1 | `"ω·2+1"` | `true` | `false` | `true` | `false` |
| `Certified` | `"certified"` | 2 | 2 | `"ω·2+2"` | `true` | `false` | `true` | `false` |
| `CoherentStatic` | `"coherent_static"` | 2 | 3 | `"ω·2+3"` | `true` | `false` | `false` | `true` |
| `CoherentRuntime` | `"coherent_runtime"` | 2 | 4 | `"ω·2+4"` | `true` | `false` | `false` | `true` |
| `Coherent` | `"coherent"` | 2 | 5 | `"ω·2+5"` | `true` | `false` | `true` | `true` |
| `Synthesize` | `"synthesize"` | 3 | 1 | `"ω·3+1"` | `true` | `false` | `true` | `false` |

### Level query functions

Project verification levels are configured in `Verum.toml` or via
`@verify(<strategy>)` attributes rather than read from ambient global state;
`core.verify.level` exposes pure functions over a supplied `VerificationLevel`:

```verum
public fn parse_level(annotation: Text) -> Maybe<VerificationLevel>;
public fn to_annotation(level: VerificationLevel) -> Text;
public fn nu_omega_coeff(level: VerificationLevel) -> Int;
public fn nu_finite_offset(level: VerificationLevel) -> Int;
public fn nu_render(level: VerificationLevel) -> Text;
public fn requires_smt(level: VerificationLevel) -> Bool;
public fn allows_runtime_fallback(level: VerificationLevel) -> Bool;
public fn emits_certificate(level: VerificationLevel) -> Bool;
public fn requires_coherence_checker(level: VerificationLevel) -> Bool;
public fn is_stricter_than(level: VerificationLevel, other: VerificationLevel) -> Bool;
```

- `parse_level` is case-sensitive and returns `Maybe.None` for unrecognized
  strings.
- `is_stricter_than(a, b)` compares ordinal pairs lexicographically on
  `(nu_omega_coeff, nu_finite_offset)`.
- `allows_runtime_fallback` returns `true` only for `Runtime` and `Static`;
  `Fast` and all stronger levels require a successful proof.

---

## Proof-attempt dispatch (`core.verify.attempt`)

`core.verify.attempt` mirrors `verum_verification::level` so tooling and user
libraries can apply the exact same check-elision and failure policy as the
compiler.

```verum
public type ProofAttempt is
    | Proven
    | Failed(Text)
    | Unattempted;

public type VerificationOutcome is
    | ElideCheck
    | EmitRuntimeCheck
    | FallbackWithWarning(Text)
    | HardFail(Text);

public fn evaluate_attempt(
    level: VerificationLevel,
    attempt: ProofAttempt,
) -> VerificationOutcome;

public fn requires_runtime_check(outcome: VerificationOutcome) -> Bool;
public fn is_hard_failure(outcome: VerificationOutcome) -> Bool;
public fn is_warning(outcome: VerificationOutcome) -> Bool;
```

### Policy decision table

| `level` | `ProofAttempt.Proven` | `ProofAttempt.Failed(reason)` | `ProofAttempt.Unattempted` |
|---|---|---|---|
| `Runtime` | `EmitRuntimeCheck` | `EmitRuntimeCheck` | `EmitRuntimeCheck` |
| `Static` | `ElideCheck` | `FallbackWithWarning(reason)` | `FallbackWithWarning("SMT not attempted (e.g. --no-smt)")` |
| `Fast` through `Synthesize` (including coherent strategies) | `ElideCheck` | `HardFail(reason)` | `HardFail("Proof-level obligation requires SMT; none was attempted (is the solver disabled?)")` |

- `requires_runtime_check` returns `true` for `EmitRuntimeCheck` and
  `FallbackWithWarning(_)`, and `false` for `ElideCheck` and `HardFail(_)`.
- `is_hard_failure` returns `true` only for `HardFail(_)`.
- `is_warning` returns `true` only for `FallbackWithWarning(_)`.
- Both `ProofAttempt` and `VerificationOutcome` implement `PartialEq`, `Eq`,
  `Clone`, and `Debug`.

---

## Certificate envelope summary (`core.verify.certificate`)

`core.verify.certificate` exposes a minimal, read-oriented view of the kernel's
SMT certificate envelope (`verum_kernel::SmtCertificate`). Constructing a full
replayable certificate with proof trace bytes is restricted to the kernel so
user code cannot forge traces.

```verum
public const CERTIFICATE_SCHEMA_VERSION_MAX: Int = 1;

public type CertificateSummary is {
    public schema_version: Int,
    public backend: Text,
    public backend_version: Text,
    public obligation_hash: Text,
    public verum_version: Text,
    public created_at: Text,
    public metadata: List<(Text, Text)>,
};

public fn validate_schema(cert: CertificateSummary) -> Bool;
public fn get_metadata(cert: CertificateSummary, key: Text) -> Maybe<Text>;
public fn metadata_count(cert: CertificateSummary) -> Int;
public fn has_metadata(cert: &CertificateSummary, key: &Text) -> Bool;
```

- `validate_schema` returns `true` iff
  `0 <= cert.schema_version && cert.schema_version <= CERTIFICATE_SCHEMA_VERSION_MAX`
  (version `0` is accepted for legacy pre-versioned envelopes).
- `get_metadata` scans `cert.metadata` in insertion order; if a key appears more
  than once, the first matching value wins.
- `metadata_count` returns `cert.metadata.len()`.
- `has_metadata` checks key membership by reference without consuming `cert`.
- `CertificateSummary` implements `PartialEq`, `Eq`, `Clone`, and `Debug`.
- For content-addressed bundle storage of proof objects inside VBC archives, see
  [`core.proof.pcc`](/docs/stdlib/proof#proof-carrying-code-pcc-vr).

```verum
mount core.verify.certificate.{
    CertificateSummary, CERTIFICATE_SCHEMA_VERSION_MAX,
    get_metadata,
};

fn read_strategy_tag() {
    let cert = CertificateSummary {
        schema_version: CERTIFICATE_SCHEMA_VERSION_MAX,
        backend: "verum-native",
        backend_version: "1.0",
        obligation_hash: "sha256:goal-2",
        verum_version: "0.1.0",
        created_at: "2025-01-15T12:00:00Z",
        metadata: [("strategy", "reliable"), ("timeout_ms", "15000")],
    };
    assert_eq(get_metadata(cert, "strategy"), Maybe.Some("reliable"));
}
```

---

## Operational coherence (`core.verify.coherence`)

`core.verify.coherence` defines the standard-library witness surface for
**AC/OC operational coherence** — checking correspondence between an
articulation certificate ($\alpha$-cert, via `core.action.articulation.Articulation`)
and an enactment certificate ($\varepsilon$-cert, via
`core.action.enactments.Enactment`) under `@verify(coherent)` strategies.

```verum
@derive(Clone)
public type RoundTripWitness is
    | Identity
    | Explicit { alpha_tag: Text, epsilon_tag: Text };

public type CoherenceVerdict is
    | Decidable
    | SemiDecidable { public bound: Text }
    | Undecidable { public reason: Text };

public type CoherenceCert is protocol {
    fn theorem_identifier(&self) -> Text;
    fn articulation_witness(&self) -> &Articulation;
    fn enactment_witness(&self) -> &Enactment;
    pure fn round_trip_witness(&self) -> Maybe<RoundTripWitness>;
    pure fn is_round_trip_id(&self) -> Bool {
        self.round_trip_witness() is Maybe.Some(_)
    }
    pure fn verdict(&self) -> CoherenceVerdict;
};
```

### Functions and reference instance

| Symbol | Signature / role |
|---|---|
| `coherence_verdict_is_decidable` | `pure fn(v: CoherenceVerdict) -> Bool` — `true` only for `CoherenceVerdict.Decidable` |
| `coherence_verdict_tag` | `pure fn(v: CoherenceVerdict) -> Text` — returns `"Decidable"`, `"SemiDecidable"`, or `"Undecidable"` |
| `verify_alpha_epsilon_correspondence` | `pure fn<C: CoherenceCert>(cert: &C) -> CoherenceVerdict` — reads the certificate's decidability verdict |
| `cert_is_production_ready` | `pure fn<C: CoherenceCert>(cert: &C) -> Bool` — `true` iff `cert.is_round_trip_id()` and `coherence_verdict_is_decidable(cert.verdict())` |
| `IdentityCoherenceCert` | Concrete `@derive(Clone)` implementation of `CoherenceCert` for trivially coherent theorems whose $\alpha$-cert and $\varepsilon$-cert coincide (`round_trip_witness` returns `Maybe.Some(RoundTripWitness.Identity)`, `verdict` returns `CoherenceVerdict.Decidable`) |
| `identity_coherence_cert` | `fn(theorem_identifier: Text, articulation: Articulation, enactment: Enactment) -> IdentityCoherenceCert` |

`CoherenceVerdict` implements `PartialEq`, `Eq`, `Display` (`"decidable"`,
`"semi-decidable (<bound>)"`, `"undecidable: <reason>"`), and `Debug`.

```verum
mount core.verify.coherence.{
    CoherenceCert,
    coherence_verdict_is_decidable, coherence_verdict_tag,
    verify_alpha_epsilon_correspondence, cert_is_production_ready,
};

fn check_coherence<C: CoherenceCert>(cert: &C) -> Bool {
    let verdict = verify_alpha_epsilon_correspondence(cert);
    let tag = coherence_verdict_tag(verdict);
    if !coherence_verdict_is_decidable(verdict) {
        print(f"{cert.theorem_identifier()} requires review: {tag}");
        return false;
    }
    cert_is_production_ready(cert)
}
```

---

## Meta-theoretic and soundness attestation surface

The five modules below are **not** splat-exported from `core.verify`. Mount them
by qualified path when writing audit walkers, metatheory inspections, or proof
corpora that cite kernel-discharge boundaries.

### Kernel rule soundness inventory (`core.verify.kernel_soundness`)

`core.verify.kernel_soundness` mirrors the 38 rule identifiers shared with
`crates/verum_kernel/` (`KERNEL_RULE_COUNT = 38`) across seven `RuleCategory`
fragments (`CatStructural`, `CatCubical`, `CatRefinement`, `CatQuotient`,
`CatInductive`, `CatSmtAxiom`, `CatDiakrisis`).

```verum
public type LemmaStatus is
    | Proved
    | Unsupported { public reason: Text }
    | ModelUnavailable { public reason: Text }
    | Admitted { public reason: Text }
    | UnverifiedFrameworkReference {
        public lemma_path: Text,
        public framework: Text,
        public citation: Text,
    };
```

#### Honest per-rule classification

The inventory deliberately distinguishes abstract schema classification, missing
model judgments, executable refusals, and external framework citations:

| Classification | Count | Rules | Meaning |
|---|---:|---|---|
| `Proved` | 21 | `KVar`, `KUniv`, `KQuotElim`, `KUniverseAscent`, `KRefine`, `KEpsilonOf`, `KAlphaOf`, `KModalBigAnd`, `KModalBox`, `KModalDiamond`, `KShape`, `KFlat`, `KSharp`, `KPathTyForm`, `KPathOverForm`, `KTransp`, `KReflIntro`, `KRefineErase`, `KRefineIntro`, `KQuotForm`, `KQuotIntro` | Classified as proved in the **abstract rule schema**; a correspondence proof is still required to tie the executable checker's decisions to the model |
| `ModelUnavailable` | 5 | `KRefineOmega`, `KInductive`, `KPos`, `KElim`, `KFwAx` | Executable kernel checks whose judgment (modal-depth inequality, declaration registry, strict positivity, branch typing, authoritative axiom lookup) cannot be expressed in the abstract export |
| `Unsupported` | 5 | `KHComp`, `KGlue`, `KSmt`, `KEpsMu`, `KRoundTrip` | Explicitly **refused** by the executable kernel (distinct from admitted assumptions) |
| `UnverifiedFrameworkReference` | 7 | `KPiForm`, `KLamIntro`, `KAppElim`, `KSigmaForm`, `KPairIntro`, `KFstElim`, `KSndElim` | Retain unverified upstream `mathlib4` or `zfc` references routed through `core.verify.kernel_v0.lemmas.*` |
| `Admitted` | 0 | (none) | Zero explicit admissions in the inventory |

#### Public API

| Module / re-export | Symbols |
|---|---|
| `core.verify.kernel_soundness.model` | `UniverseLevel` (`Concrete`, `Variable`, `Succ`, `Max`, `Prop`), `universe_is_prop`, `universe_concrete_level`, `FrameworkId`, `SmtCertificateRef`, `CoreTerm`, `CoreType`, `core_term_head`, `CORE_TERM_VARIANT_COUNT` (`31`), `CORE_TYPE_VARIANT_COUNT` (`8`) *(record/variant fields are private)* |
| `core.verify.kernel_soundness.judgment` | `Context` (`new`, `bind`), `context_lookup`, `context_length`, `Judgment`, `SideCondition`, `Derivation`, `KernelRule`, `kernel_rule_name`, `KERNEL_RULE_COUNT` *(record/variant fields are private)* |
| `core.verify.kernel_soundness.rules` | `RuleCategory`, `rule_category(r: KernelRule) -> RuleCategory` |
| `core.verify.kernel_soundness.theorems` | `LemmaStatus`, `lemma_status`, `lemma_is_proved`, `lemma_admit_reason`, `lemma_unsupported_reason`, `lemma_framework_reference`, `lemma_model_unavailable_reason`, `lemma_name` |
| `core.verify.kernel_soundness.theorem` | `Tuple2<A, B>`, `CorpusRow`, `corpus_row`, `corpus_rows`, `proved_rule_count`, `admitted_rule_count`, `admitted_lemma_iou_list`, `unverified_framework_rule_count`, `unsupported_rule_count`, `unsupported_lemma_list`, `model_unavailable_rule_count`, `corpus_has_only_structural_lemmas`, `corpus_admit_count` |

### Bootstrap CoC model (`core.verify.kernel_v0`)

`core.verify.kernel_v0` defines a minimal 5-constructor de Bruijn Calculus of
Constructions term language and 10-rule derivation model. Note that the umbrella
`mod.vr` files under `kernel_v0`, `kernel_v0/lemmas`, `kernel_self_soundness`,
`codegen_soundness`, and `separation_soundness` do not publicly re-export their
submodules; mount the leaf submodules directly (for example
`core.verify.kernel_v0.soundness.soundness_roster`). `RuleSoundnessRecord` and
`LemmaStatus` fields in `kernel_v0.soundness` are public for audit inspection,
while lower-level term/context/derivation fields remain module-private (use the
provided constructors and accessors):

- **`CoreTerm`** (`core.verify.kernel_v0.core_term`): `Var`, `Universe`, `Pi`,
  `Lam`, `App`, with constructors `variable`, `universe`, `type_universe`,
  `product`, `abstraction`, `application`, plus `same_term`, `substitute`,
  `is_strictly_positive`, and `occurs_in`.
- **`Context` and `Judgment`** (`core.verify.kernel_v0.{context, judgment}`):
  de Bruijn type stack (`empty`, `depth`, `extend_context`, `lookup`,
  `lookup_shifted`), `ForwardAxiomWitness`, and typing judgment `Judgment`.
- **`Derivation` and `DefinitionalEquality`**: 10-case `Derivation` (`Var`,
  `Univ`, `FwAx`, `Pos`, `PiForm`, `LamIntro`, `AppElim`, `BetaConv`,
  `EtaConv`, `Sub`), `DefinitionalEquality` (`Refl`, `Beta`, `Eta`, `Trans`,
  with constructors `reflexivity`, `beta_step`, `eta_step`, `then_step`),
  `term_of`, `type_of`, and rule constructors under `core.verify.kernel_v0.rules.*`.
- **Audit roster (`core.verify.kernel_v0.soundness.soundness_roster()`)**:
  returns 10 `RuleSoundnessRecord` entries with
  `LemmaStatus.{Proved, Admitted, DischargedByFramework}` — 4 rules
  (`T-Var`, `T-Univ`, `T-FwAx`, `T-Pos`) are marked `Proved`, and 6 rules
  (`T-Pi-Form`, `T-Lam-Intro`, `T-App-Elim`, `T-Beta`, `T-Eta`, `T-Sub`) point
  to five `@framework` lemma declarations in leaf files under
  `core.verify.kernel_v0.lemmas.*` (`subst_preserves_typing`,
  `cartesian_closure_for_pi`, `church_rosser_confluence`,
  `function_extensionality`, `cumulative_universe_inclusion`).

:::warning{title="Bootstrap model vs production native kernel"}
`core.verify.kernel_v0` is a Verum-side bootstrap model and is **distinct from
the production native checker** in `crates/verum_kernel/`. The five declarations
in `core.verify.kernel_v0.lemmas/` are `@framework` axioms citing external
literature (`mathlib4` / `zfc`), not standalone machine-checked Verum proofs.
Do not treat `kernel_v0` as an independent soundness proof of the executable
checker.
:::

### Soundness attestation modules (`@kernel_discharge` axioms)

Three specialized submodules declare `@kernel_discharge(...)` axioms paired with
`@framework(...)` citations so proof corpora and audit subcommands can reference
meta-theoretic and compiler boundaries explicitly:

| Module | Declared `@kernel_discharge` axioms | Scope & trust note |
|---|---|---|
| `core.verify.kernel_self_soundness` (`predicative_reflection`) | `kernel_reflection_tower_base`, `kernel_reflection_tower_stable`, `kernel_reflection_tower_omega_bounded`, `kernel_reflection_tower_absolute_boundary` | Records the meta-theoretic reflection-tower boundary under `ZFC + 2-inacc` (explicitly acknowledging Gödel incompleteness rather than claiming internal self-consistency) |
| `core.verify.codegen_soundness` | `kernel_vbc_lowering_preserves_semantics`, `kernel_ssa_construction_preserves_semantics`, `kernel_register_allocation_preserves_semantics`, `kernel_linear_scan_regalloc_preserves_semantics`, `kernel_llvm_emission_preserves_semantics`, `kernel_machine_code_emission_preserves_semantics` | Mirrors the six compiler passes tracked by `verum audit --codegen-attestation`; currently admitted with published simulation-diagram citations rather than mechanised Verum simulation proofs |
| `core.verify.separation_soundness` | `kernel_separation_logic_alignment_is_sound` | Attests structural alignment between `core.logic.separation` (`HeapPredicate`, `HoareTriple`, `Capability`) and `crates/verum_kernel/` |

---

## Conformance status

| Submodule | Status | Conformance suite & notes |
|---|---|---|
| `core.verify` (`mod.vr`) | **partial** | Umbrella re-exports of verified policy and certificate submodules |
| `core.verify.level` | **partial** | [core-tests/verify/level](https://github.com/verum-lang/verum/tree/main/core-tests/verify/level) — 12 levels, parsing, ordinal projections, capability predicates |
| `core.verify.attempt` | **partial** | [core-tests/verify/attempt](https://github.com/verum-lang/verum/tree/main/core-tests/verify/attempt) — policy dispatch (`evaluate_attempt`), outcome predicates, and `Clone`/`Eq`/`Debug` |
| `core.verify.certificate` | **partial** | [core-tests/verify/certificate](https://github.com/verum-lang/verum/tree/main/core-tests/verify/certificate) — `CertificateSummary`, `validate_schema`, metadata lookup, `has_metadata`, and `Clone`/`Eq`/`Debug` |
| `core.verify.coherence` | **partial** | [core-tests/verify/coherence](https://github.com/verum-lang/verum/tree/main/core-tests/verify/coherence) — α/ε coherence protocol and `IdentityCoherenceCert` |
| `core.verify.kernel_soundness` | **partial** | [core-tests/verify/kernel_soundness](https://github.com/verum-lang/verum/tree/main/core-tests/verify/kernel_soundness) — abstract judgment schema, universe model levels, rule categories, theorem corpus inventory, and `LemmaStatus` classification (`judgment`, `model`, `rules`, `theorem`, `theorems`) |
| `core.verify.kernel_v0` | **partial** | [core-tests/verify/kernel_v0](https://github.com/verum-lang/verum/tree/main/core-tests/verify/kernel_v0) — `CoreTerm` syntax/substitution, de Bruijn `Context`, `Derivation`/`DefinitionalEquality`, executable typing rules (`k_var`, `k_univ`, `k_pi_form`, `k_lam_intro`, `k_app_elim`, `k_beta`, `k_eta`, `k_sub`, `k_pos`), discharge lemma helpers (`beta`, `cartesian`, `eta`, `sub`, `subst`), and the 10-rule `soundness_roster()` |
| `core.verify.kernel_self_soundness` | **undocumented** | Reflection-tower `@kernel_discharge` axioms |
| `core.verify.codegen_soundness` | **undocumented** | Codegen-pass simulation `@kernel_discharge` axioms |
| `core.verify.separation_soundness` | **undocumented** | Separation-logic alignment `@kernel_discharge` axiom |

## Compiler-side implementation

The compiler verification pipeline backing these declarations lives in:

- `crates/verum_smt/` — solver-agnostic formal verification dispatch
- `crates/verum_kernel/` — trusted proof checker and certificate verification
- `crates/verum_verification/` — verification-condition generation and level projection
- `crates/verum_compiler/src/phases/verification_phase.rs` — compiler pipeline integration

## See also

- **[Verification → gradual verification](/docs/verification/gradual-verification)** — how `@verify(...)` levels drive compilation.
- **[Verification → coherence](/docs/verification/coherence)** — operational α/ε coherence semantics.
- **[Verification → trusted kernel](/docs/verification/trusted-kernel)** — architecture of the native proof checker.
- **[Verification → kernel v0](/docs/verification/kernel-v0)** — bootstrap CoC specification.
- **[Verification → codegen attestation](/docs/verification/codegen-attestation)** — compiler-pass simulation attestation.
- **[Verification → reflection tower](/docs/verification/reflection-tower)** — predicative reflection boundary.
- **[Stdlib → proof](/docs/stdlib/proof)** — proof bundles, refinement reflection, contracts, tactics, and kernel bridges.
- **[Stdlib → logic](/docs/stdlib/logic)** — Kripke modal, linear, and separation logic algebras.
