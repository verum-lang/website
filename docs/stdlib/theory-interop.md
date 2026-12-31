---
sidebar_position: 3
title: theory interop
description: Theory registry, Kan-extension translation, descent coherence audit, JSON-RPC interchange protocol, MSFS coordinates, Nieuwenhuis-Oliveras congruence closure, and cross-framework Morita bridges.
status: partial
status_detail: "Interpreter conformance tests pass across all 5 submodules in core-tests/theory_interop: bridges is complete (with oc_dc_bridge carrying its own partial suite), and core, protocol, congruence_closure, coord, and coord_ordinal carry partial coverage; native AOT parity and MsfsCoord/MsfsTheoremCoord suites are tracked separately."
---

# `core.theory_interop` — theory interchange primitives

`core.theory_interop` organises, translates, and audits **formally
represented theories** as objects in an ∞-topos. It is intended for
proof infrastructure and external tooling (theorem-prover bridges, IDE
plugins, and LLM-assisted translators) that exchange or compare formal
theories across systems.

- **Ring layer:** Ring 5 (`domain`) in `core/rings.toml`; the
  dependency-light `core.theory_interop.coord` submodule lives lower at
  **Ring 3 (`runtime`)** so `core.math.frameworks.registry` and audit
  tools can resolve coordinates without pulling in the full ∞-topos or
  JSON-RPC layer.
- **Mount path:** `core.theory_interop` (submodules `core`, `protocol`,
  `coord`, `congruence_closure`, and `bridges`).

:::caution{title="Audience"}
If you are writing ordinary application code you do not need this
module. If you are building verification tooling, proof-assistant
bridges, or automated theory-comparison services on top of Verum, read
on.
:::

## Module layout

| Submodule | Ring | Operations |
| --- | --- | --- |
| `core.theory_interop.core` | Ring 5 | Load theories, translate claims (manual or oracle-assisted), check descent coherence, audit dependency graphs, and classify verdicts |
| `core.theory_interop.protocol` | Ring 5 | JSON-RPC 2.0 wire types, typed parameter parsers, stateful server, and method dispatcher |
| `core.theory_interop.coord` | Ring 3 | Obstruction verdict classification (`TranslationVerdict`), countable `Ordinal` algebra, and MSFS `(framework, ν, τ)` coordinates |
| `core.theory_interop.congruence_closure` | Ring 5 | Nieuwenhuis–Oliveras congruence closure over finite ground-term DAGs |
| `core.theory_interop.bridges` | Ring 5 | Cross-framework Morita bridge registry (`MORITA_PAIR_OC_DC`, `MORITA_PAIR_OWL2_HTT`) and directional translation markers |

## Architecture stack

`core.theory_interop` is the **application layer** above the
mathematical foundation under [`core.math`](/docs/stdlib/math). Other
consumers of `core.math` — verification, kernel-soundness meta-theorems,
and separation logic — do not pay the import cost of a JSON-RPC server
or bridge registry.

```text
Theory-interop application layer (core.theory_interop)
 ├── core.vr               — load_theory, translate, translate_with_oracle, check_coherence, audit
 ├── protocol.vr           — JSON-RPC server (theory/list, theory/load, claim/translate, …)
 ├── coord.vr              — TranslationVerdict, Ordinal, MsfsCoord, MsfsTheoremCoord (Ring 3)
 ├── congruence_closure.vr — Nieuwenhuis-Oliveras ground-term congruence closure
 └── bridges/              — owl2_to_htt, htt_to_owl2, oc_dc_bridge, MoritaBridgePair registry
        │
        ▼
Mathematical foundation (core.math)
 ├── epistemic.vr       — EpistemicStatus, Theory, Claim, status propagation
 ├── infinity_topos.vr  — ∞-topos, descent, coherence violations
 ├── kan_extension.vr   — Lan/Ran, comma categories, obstruction
 ├── quantum_logic.vr   — quantum epistemic states, density matrices
 ├── giry.vr            — Giry monad, LlmOracle, sample_above
 ├── cohesive.vr        — cohesive modalities (Π ⊣ Disc ⊣ Γ ⊣ coDisc)
 ├── day_convolution.vr — Day ⊗, cognitive extension
 └── hott.vr            — cubical HoTT, path types, equivalences
```

## Choosing a theory-interop submodule {#choosing-a-theory-interop-submodule}

| Need | Reach for | Primary surface |
| --- | --- | --- |
| Load claim graphs, run manual or oracle-assisted translations, check descent coherence, and audit cycles/dangling links | `core.theory_interop.core` | `TheoryRegistry`, `load_theory`, `translate`, `translate_with_oracle`, `check_coherence`, `audit_theory` |
| Expose theory registry, translation, audit, and coherence checks over a strict JSON-RPC 2.0 boundary | `core.theory_interop.protocol` | `TheoryInteropServer`, `JsonRpcRequest`, `handle_request`, `serve_request` |
| Resolve MSFS `(framework, ν, τ)` coordinates, compare countable ordinals, or classify obstruction verdicts at Ring 3 | `core.theory_interop.coord` | `Ordinal`, `MsfsCoord`, `MsfsTheoremCoord`, `TranslationVerdict`, `verdict_of` |
| Decide ground-term equality over finite DAGs with guaranteed termination | `core.theory_interop.congruence_closure` | `Term`, `EquationSet`, `congruence_close`, `closure_merged`, `closure_representative` |
| Inspect bidirectional Morita bridge registries (`OC ↔ DC`, `OWL 2 ↔ HTT`) or run constructive gauge decisions | `core.theory_interop.bridges` | `MoritaBridgePair`, `registered_morita_pairs`, `owl2_to_htt`, `htt_to_owl2`, `oc_dc_bridge` |
| Use the underlying mathematical primitives or standalone kernel proof discharge without JSON-RPC or bridges | [`core.math`](./math), [`core.proof`](./proof) | `epistemic`, `infinity_topos`, `kan_extension`, `ProofCertificate` |

## Quick start {#quick-start}

```verum
mount core.math.epistemic.{Theory, Claim, ClaimType, EpistemicStatus};
mount core.theory_interop.core.{new_registry, load_theory};

fn main() {
    let mut registry = new_registry();
    let mut theory = Theory.new("Geometry");
    assert(theory.add_claim(Claim.new(
        "point",
        ClaimType.Concept,
        "An object in the plane",
        EpistemicStatus.Definition,
    )));
    let loaded = load_theory(&mut registry, theory).unwrap();
    assert_eq(loaded.claim_count(), 1);
    assert_eq(loaded.handle(), 1);
}
```

## Core operations (`core.theory_interop.core`)

### Registry and theory loading

`new_registry()` returns an empty `TheoryRegistry`. `list_theories(&registry)`
returns registered names in load order. `find_theory(&registry, &name)`
returns `Maybe<&LoadedTheory>`. `load_theory(&mut registry, theory)`
returns `Maybe.None` for an empty or duplicate name without consuming a
handle; each accepted theory receives the next sequential integer
handle starting at `1`.

`Theory.new(name)` creates an empty named claim graph. `add_claim(claim)`
accepts each nonempty claim identifier once in insertion order (which
defines the integer indices used in claim mappings).
`add_dependency(source, target)` records a prerequisite edge from a
known claim, refusing empty targets and duplicate edges while retaining
missing targets so the auditor can report them as dangling references.

| Type / Function | Signature | Semantics |
| --- | --- | --- |
| `TheoryRegistry` | `{ theories: List<LoadedTheory>, translations: List<TranslationRecord>, next_handle: Int }` | In-memory registry of loaded theories and recorded translations |
| `new_registry` | `fn() -> TheoryRegistry` | Create an empty registry (`next_handle: 1`) |
| `LoadedTheory` | `{ theory: Theory, registry_handle: Int, claim_count: Int, dependency_count: Int }` | Methods: `handle(&self) -> Int`, `claim_count(&self) -> Int`, `dependency_count(&self) -> Int`, `snapshot(&self) -> Theory` |
| `load_theory` | `fn(registry: &mut TheoryRegistry, theory: Theory) -> Maybe<LoadedTheory>` | Register a unique, nonempty theory name |
| `find_theory` | `fn(registry: &TheoryRegistry, name: &Text) -> Maybe<&LoadedTheory>` | Borrow a registered theory entry by name |
| `list_theories` | `fn(registry: &TheoryRegistry) -> List<Text>` | Registered names in admission order |
| `TheoryRegistry.has_translation` | `fn(&self, source: &Text, target: &Text) -> Bool` | `true` iff a translation record exists for `(source, target)` |
| `TheoryRegistry.translate_claims` | `fn(&mut self, source: &Text, target: &Text, mapping: &List<(Int, Int)>) -> Maybe<TranslationResult>` | Validate and record (or atomically replace) a claim mapping; invalid mappings preserve any prior record |

### Translation and oracle-assisted mapping

Each target claim receives a slot in `TranslationResult`.
`optimistic_rank(index)` returns the strongest source status rank
mapped to that target, and `conservative_rank(index)` returns the
weakest (both return `Maybe.None` for unmapped targets or out-of-range
indices). `target_count()` counts all target claims, including unmapped
ones.

For each mapped target, the local obstruction is
`min(|conservative - original| / max(original, 1), 1.0)`. Each unmapped
target contributes `1.0`. `quality()` equals `1.0 - average_obstruction()`,
and an empty target theory has quality `1.0`.

| Type / Function | Signature | Semantics |
| --- | --- | --- |
| `TranslationRecord` | `{ source_name: Text, target_name: Text, mapping: List<(Text, Text)>, deviation: Float }` | Stored correspondence between two named theories |
| `TranslationResult` | Methods: `target_count(&self) -> Int`, `optimistic_rank(&self, index: Int) -> Maybe<Int>`, `conservative_rank(&self, index: Int) -> Maybe<Int>`, `average_obstruction(&self) -> Float`, `maximum_obstruction(&self) -> Float`, `quality(&self) -> Float` | Per-target status bounds and aggregate obstruction statistics |
| `translate` | `fn(source: &LoadedTheory, target: &LoadedTheory, partial_map: &List<(Int, Int)>) -> Maybe<TranslationResult>` | Evaluate a partial function of `(source_idx, target_idx)` pairs; returns `Maybe.None` on repeated source indices or out-of-range indices |
| `translate_with_oracle` | `fn<C: InfinityCategory, D: InfinityCategory>(source: &LoadedTheory, target: &LoadedTheory, oracle: &LlmOracle<C, D>, confidence: Float{> 0.0 && <= 1.0}) -> Maybe<TranslationResult>` | Queries `sample_above(oracle, &ctx, confidence)` for each source claim using a `ContextEmbedding` derived from the claim ID, resolves matching target claim IDs, skips out-of-vocab or low-confidence entries, and delegates to `translate` |
| `translation_verdict` | `fn(result: &TranslationResult) -> TranslationVerdict` | Classifies `result.average_obstruction()` via `verdict_of` |
| `translation_admits` | `fn(result: &TranslationResult) -> Bool` | `true` for every verdict other than `TranslationVerdict.Untranslatable` |

### Coherence checking

`check_coherence(&registry, &pairs)` inspects recorded translations for
the supplied ordered theory-name pairs. Missing records produce
violations; for composable pairs it checks that mapped claims continue
into the next theory and compares direct translations against composed
translations and deviations.

`CoherenceResult` implements `Display` and `Debug` (`Eq` is
intentionally omitted because `Obstruction` carries a
`List<CoherenceViolation>`).

| Type / Function | Signature | Semantics |
| --- | --- | --- |
| `CoherenceResult` | `Coherent { global_quality: Float } \| Obstruction { violations: List<CoherenceViolation>, severity: Float }` | Methods: `violation_count(&self) -> Int`, `obstruction_severity(&self) -> Maybe<Float>` |
| `check_coherence` | `fn(registry: &TheoryRegistry, translation_pairs: &List<(Text, Text)>) -> CoherenceResult` | Descent-coherence check over recorded translations |
| `is_coherent` | `fn(result: &CoherenceResult) -> Bool` | `true` for `Coherent`, `false` for `Obstruction` (even if `severity == 0.0`) |
| `coherence_quality` | `fn(result: &CoherenceResult) -> Float` | Returns `global_quality` when `Coherent`, or `max(0.0, 1.0 - severity)` when `Obstruction` |

### Dependency auditing (`AuditResult`)

`audit_theory(&mut theory)` propagates statuses across the claim graph
(downgrading claims whose prerequisites have weaker statuses) and walks
the graph iteratively to detect cycles and dangling references. Health
is computed as `1.0 - min(total_issues / claim_count, 1.0)` (or `1.0`
when `claim_count == 0`). `audit_meta()` audits the built-in
three-claim meta-theory `T_meta`.

```verum
public type AuditResult is {
    theory_name:           Text,
    claim_count:           Int,
    dependency_count:      Int,
    status_changes:        List<StatusChange>,
    circular_dependencies: List<List<Text>>,
    dangling_references:   List<(Text, Text)>,
    health:                Float,
};
```

Accessor methods on `AuditResult` (whose fields are module-private): `name(&self) -> Text`,
`claim_count(&self) -> Int`, `dependency_count(&self) -> Int`,
`status_change_count(&self) -> Int`, `cycle_count(&self) -> Int`,
`dangling_count(&self) -> Int`, and `health(&self) -> Float`.

Internal proved formal theorems (`@verify(formal)`, `proof by auto`,
module-private in `core.theory_interop.core`): `yoneda_fully_faithful`,
`translation_quality_bounded`, `coherent_translations_compose`,
`meta_audit_succeeds`, and `zero_obstruction_exact`.

## JSON-RPC wire protocol (`core.theory_interop.protocol`)

### Envelope types and response helpers

| Type / Function | Signature / Fields | Semantics |
| --- | --- | --- |
| `JsonRpcRequest` | `{ id: Int, method: Text, params: Text }` *(private fields)* | Constructor `JsonRpcRequest.new(id, method, params)`; `id = -1` marks notifications |
| `JsonRpcResponse` | `{ id: Int, result: Maybe<Text>, error: Maybe<JsonRpcError> }` *(private fields)* | Accessors `id(&self) -> Int`, `result(&self) -> Maybe<Text>`; exactly one of `result` or `error` is populated |
| `JsonRpcError` | `{ code: Int, message: Text }` *(private fields)* | Implements `Display`, `Debug`, `PartialEq`, `Eq` |
| `make_request` | `fn(method: Text, params: Text) -> JsonRpcRequest` | Convenience constructor assigning `id = 1` |
| `is_ok` | `fn(resp: &JsonRpcResponse) -> Bool` | `true` iff `resp.result` is `Maybe.Some(_)` |
| `is_err` | `fn(resp: &JsonRpcResponse) -> Bool` | `true` iff `resp.error` is `Maybe.Some(_)` |
| `error_code` | `fn(resp: &JsonRpcResponse) -> Int` | Returns the numeric error code, or `0` when no error is present |

### Typed parameter records and parsers

The parameter decoders parse one complete JSON document via strict JSON
parsing (`core.encoding.json.parse_strict`) and reject duplicate object
keys, unknown fields inside theory bodies, or empty identifiers. A load
`body` or pair array (`map` / `pairs`) may be passed either directly as
JSON or nested as a JSON-encoded string.

| Record | Fields | Parser function |
| --- | --- | --- |
| `LoadParams` | `{ theory: Theory }` *(private field)* | `parse_load_params(params: &Text) -> Maybe<LoadParams>` — expects `name` and `body` (`claims` and/or `dependencies`) |
| `TranslateParams` | `{ source: Text, target: Text, mapping: List<(Int, Int)> }` *(private fields)* | `parse_translate_params(params: &Text) -> Maybe<TranslateParams>` — expects `source`, `target`, and optional `map` |
| `AuditParams` | `{ theory_name: Text }` *(private field)* | `parse_audit_params(params: &Text) -> Maybe<AuditParams>` — expects `theory` |
| `CoherenceParams` | `{ pairs: List<(Text, Text)> }` *(private field)* | `parse_coherence_params(params: &Text) -> Maybe<CoherenceParams>` — expects `pairs` |

Each claim object in `body.claims` must carry exactly four fields:
`id`, `claim_type` (a `ClaimType` variant name), `content`, and `status`
(an `EpistemicStatus` variant name).

### Server and method catalogue

`new_server()` returns an empty `TheoryInteropServer`.
`handle_request(&mut server, req)` (wrapped by `serve_request`, which is
re-exported at the umbrella root `core.theory_interop`) dispatches one
request and returns its response.

| Method | Parameters | Successful JSON result |
| --- | --- | --- |
| `theory/list` | JSON object (`{}`) | Array of registered theory names in load order |
| `theory/load` | `name`, `body` | `{ "loaded": true, "name": "...", "handle": <Int> }` |
| `theory/audit` | `theory` | `theory`, counts (`claims`, `dependencies`, `status_changes`, `circular_dependencies`, `dangling_references`), and `health` (audits an owned snapshot) |
| `claim/translate` | `source`, `target`, optional `map` | `optimistic_count`, `conservative_count`, `obstruction_avg`, `obstruction_max`, `quality` |
| `theory/coherence` | `pairs` | `{ "coherent": true, "global_quality": ..., "violations": [] }` or `{ "coherent": false, "severity": ..., "violation_count": ... }` |
| `meta/audit` | JSON object (`{}`) | Built-in `T_meta` audit result |

**Error codes returned by the dispatcher:**

| Code | Meaning |
| --- | --- |
| `-32601` | Unknown method |
| `-32602` | Invalid or malformed parameters, duplicate theory name, or out-of-range claim mapping |
| `1001` | Named theory not found in registry |
| `1002` | Requested theory pair has no recorded translation during `theory/coherence` |

Example `theory/load` parameter payload:

```json
{"name":"Geometry","body":{"claims":[{"id":"point","claim_type":"Concept","content":"An object in the plane","status":"Definition"}],"dependencies":[]}}
```

## Cross-framework bridges (`core.theory_interop.bridges`)

`core.theory_interop.bridges` registers directed translation-marker
packages as unified `MoritaBridgePair` entries audited by
`verum audit --bridge-discharge`.

| Item | Signature / Value | Semantics |
| --- | --- | --- |
| `MoritaBridgePair` | `{ public forward_framework, public inverse_framework, public verdict: TranslationVerdict, public forward_markers: Int, public inverse_markers: Int }` | Metadata record for a bidirectional bridge pair |
| `is_morita_equivalent` | `fn(pair: MoritaBridgePair) -> Bool` | `true` iff `pair.verdict` is `TranslationVerdict.Morita` |
| `bridge_admits_round_trip` | `fn(pair: MoritaBridgePair) -> Bool` | Delegates to `verdict_admits(pair.verdict)` |
| `marker_pairing_balanced` | `fn(pair: MoritaBridgePair) -> Bool` | `true` iff `pair.forward_markers == pair.inverse_markers` |
| `bridge_round_trip_property` | `@framework(diakrisis, ...)` `axiom` | Generic soundness claim asserting balanced pairing and admissible round-trip |
| `MORITA_PAIR_OC_DC` | `forward: "oc_articulation"`, `inverse: "dc_enactment"`, `1` / `1` markers | Registered AC/OC Morita pair |
| `MORITA_PAIR_OWL2_HTT` | `forward: "owl2_fs"`, `inverse: "lurie_htt"`, `31` / `31` markers | Registered OWL 2 ↔ HTT Morita pair for the DL-decidable fragment |
| `registered_morita_pairs` | `fn() -> List<MoritaBridgePair>` | Returns `[MORITA_PAIR_OC_DC, MORITA_PAIR_OWL2_HTT]` |

### `bridges.owl2_to_htt` and `bridges.htt_to_owl2`

The forward bridge (`owl2_to_htt.vr`) maps OWL 2 Direct Semantics
operators (`core.math.frameworks.owl2_fs`) to Lurie HTT categorical
images (presheaves, monomorphisms, adjoint pairs, limits/colimits, and
enriched functors), and the inverse bridge (`htt_to_owl2.vr`) maps
those HTT images back to OWL 2 pre-images for the DL-decidable
fragment. Both bridges declare **31 paired public translation axioms**
matching `MORITA_PAIR_OWL2_HTT` (`forward_markers: 31`,
`inverse_markers: 31`) across six tiers: 5 class-level axioms,
6 object-property axioms, 8 characteristic-flag axioms,
7 class-expression axioms, 2 individual axioms, and 3 data-property
axioms (`DataProperty`, `DataSomeValuesFrom`, and `DataAllValuesFrom`).

Every axiom in both `owl2_to_htt.vr` and `htt_to_owl2.vr` is
witness-parameterised over the OWL 2 `Interpretation` protocol and
source expressions with non-vacuous `Interpretation`-gated `ensures`
clauses.

:::note{title="OWL 2 ↔ HTT fragment scope"}
The Morita equivalence is faithful for the OWL 2 DL Direct Semantics
fragment without injecting a closed-world assumption; higher HTT
objects outside the DL-decidable fragment are only approximated.
:::

### `bridges.oc_dc_bridge`

Operates on `Articulation` and `Enactment` from `core.action`:

| Item | Kind / Signature | Semantics |
| --- | --- | --- |
| `translate` | `fn(alpha: Articulation) -> Enactment` | Left adjoint `epsilon(alpha)` |
| `inverse` | `fn(e: Enactment) -> Articulation` | Right adjoint `alpha_of(e)` |
| `canonicalize` | `fn(alpha: Articulation) -> Articulation` | Identity canonical representative on the current fragment |
| `GaugeDecision` | `Equivalent { canonical_rep } \| Distinct { left_normal, right_normal }` | Constructive equivalence/separation witness |
| `decide_gauge_on_fragment` | `fn(alpha_1: Articulation, alpha_2: Articulation) -> GaugeDecision` | Compares canonicalised articulations constructively |
| `GaugeVerdict` | `Decidable \| SemiDecidable \| Undecidable` | Operational decidability classification |
| `gauge_verdict_for` | `fn(_alpha_1: &Articulation, _alpha_2: &Articulation) -> GaugeVerdict` | Currently returns `GaugeVerdict.SemiDecidable` conservatively for every pair |
| `RoundTripCertificate`, `Sigma1Certificate`, `UndecidabilityReduction` | Witness records | Structured witnesses for the Diakrisis Chapter 16 axioms (`round_trip_property`, `gauge_decidability_finite`, `gauge_semi_decidability_recursive`, `gauge_undecidable_general`) |

## MSFS coordinates and ordinal algebra (`core.theory_interop.coord`)

### `Ordinal`

`Ordinal` encodes countable ordinals of the form `ω · n + k` below
`ε_0` using `{ public omega_coefficient: Int, public finite_offset: Int }`, ordered
lexicographically. Both components must be nonnegative; constructors
preserve raw `Int` inputs for diagnostics, while invalid negative
pairs have no ordinal order or valid label.

| Function | Signature | Semantics |
| --- | --- | --- |
| `ord_zero` | `fn() -> Ordinal` | `0` (`omega_coefficient: 0, finite_offset: 0`) |
| `ord_finite` | `fn(n: Int) -> Ordinal` | Finite ordinal `n` |
| `ord_omega` | `fn() -> Ordinal` | `ω` (`omega_coefficient: 1, finite_offset: 0`) |
| `ord_omega_plus` | `fn(k: Int) -> Ordinal` | `ω + k` |
| `ord_omega_times` | `fn(n: Int) -> Ordinal` | `ω · n` |
| `ord_omega_times_plus` | `fn(n: Int, k: Int) -> Ordinal` | `ω · n + k` |
| `ord_lt` | `fn(a: Ordinal, b: Ordinal) -> Bool` | Lexicographic strict order (`omega_coefficient` then `finite_offset`); `false` if either operand has a negative component |
| `ord_eq` | `fn(a: Ordinal, b: Ordinal) -> Bool` | Structural component-wise equality (including invalid pairs) |
| `ord_max` | `fn(a: Ordinal, b: Ordinal) -> Ordinal` | Lexicographic maximum; propagates an invalid operand if one side is invalid |
| `ord_is_finite` | `fn(o: Ordinal) -> Bool` | `true` iff `o` is valid and `o.omega_coefficient == 0` |
| `ord_is_transfinite` | `fn(o: Ordinal) -> Bool` | `true` iff `o` is valid and `o.omega_coefficient > 0` |
| `ord_as_text` | `fn(o: Ordinal) -> Text` | Renders `"0"`, `"2"`, `"12"`, `"ω"`, `"ω+1"`, `"ω·2+1"`, etc., or `"invalid"` when either component is negative |

### `MsfsLabel`, `MsfsCoordOrigin`, `MsfsCoord`, and `MsfsTheoremCoord`

Coordinate declarations distinguish the provenance of a framework's
`(ν, τ)` label (`tau == true` for intensional, `false` for extensional)
instead of fabricating a fallback label for unknown frameworks:

- `MsfsLabel { public ordinal: Ordinal, public tau: Bool }` — a valid
  `(ν, τ)` coordinate label.
- `MsfsCoordOrigin` — `Catalogue(Ordinal, Bool) | Supplied(Ordinal, Bool) | Unregistered | MetaClassifier`.
- `MsfsCoord { framework: Text, origin: MsfsCoordOrigin }` — pairs a
  framework name with its provenance (`msfs_coord(framework, ordinal, tau)`
  constructs a `MsfsCoordOrigin.Supplied` entry; `coord_of(articulation)`
  looks up the articulation's framework in the built-in catalogue).
- Accessors: `coord_framework(c) -> Text`,
  `coord_origin(c) -> MsfsCoordOrigin`,
  `coord_label(c) -> Maybe<MsfsLabel>` (returns `Maybe.None` for
  `Unregistered`, `MetaClassifier`, or supplied invalid negative
  ordinals), `coord_as_text(c) -> Text`, and `coord_eq(a, b) -> Bool`.
- `auto_induced_epsilon_coord(c)` preserves the same `MsfsCoord`
  (verified by `auto_induced_epsilon_coord_preserves(c)`).

| Framework | Origin / ν | τ |
| --- | --- | --- |
| `diakrisis` | `MetaClassifier` (label not applicable) | — |
| `actic.raw`, `zfc_two_inacc`, `hott`, `cubical`, `mltt`, `cic`, `eff`, `diakrisis_*`, `msfs_*` | `Catalogue(0)` | extensional (`false`) |
| `bounded_arithmetic_v_0` .. `bounded_arithmetic_i_delta_0` | `Catalogue(0)` .. `Catalogue(5)` | extensional (`false`) |
| `owl2_fs` | `Catalogue(1)` | intensional (`true`) |
| `petz_classification` | `Catalogue(2)` | extensional (`false`) |
| `arnold_catastrophe` | `Catalogue(2)` | intensional (`true`) |
| `lurie_htt` | `Catalogue(ω)` | intensional (`true`) |
| `connes_reconstruction` | `Catalogue(ω)` | extensional (`false`) |
| `baez_dolan` | `Catalogue(ω + 1)` | intensional (`true`) |
| `schreiber_dcct` | `Catalogue(ω + 2)` | intensional (`true`) |
| Any other framework name | `Unregistered` (`coord_label` returns `Maybe.None`) | — |

`MsfsTheoremCoord { dependencies: List<MsfsCoord>, dependency_max: Maybe<MsfsLabel> }`
aggregates a theorem's multi-framework dependencies via
`theorem_coord(coords: List<MsfsCoord>) -> MsfsTheoremCoord` and
renders them via `theorem_coord_as_text(t)`:

- `dependency_coords(t) -> List<MsfsCoord>` returns the input
  coordinates in order (including repetitions and provenance).
- `dependency_label(t) -> Maybe<MsfsLabel>` returns `Maybe.Some` with
  the ordinal maximum (`ord_max`) and `tau` conjunction across all
  inputs when `coords` is nonempty and every dependency has a valid
  `coord_label`; empty inputs or any unlabeled/invalid dependency yield
  `Maybe.None`. This fold computes a dependency upper bound and never
  establishes a judgment minimum (`minimum_status=unproven`).

### `TranslationVerdict`

`TranslationVerdict` (`Morita`, `Strong`, `Moderate`, `Weak`,
`Untranslatable`; implements `PartialEq`, `Eq`, `Clone`, `Copy`,
`Display`, `Debug`) classifies an obstruction score via
`verdict_of(obstruction: Float)`. `verdict_as_text` renders lowercase
tags (`"morita"`, `"strong"`, `"moderate"`, `"weak"`,
`"untranslatable"`), and `verdict_admits` returns `true` for every
variant except `Untranslatable`.

| Obstruction | `TranslationVerdict` | `verdict_admits` |
| --- | --- | --- |
| `<= 0.0` | `TranslationVerdict.Morita` | `true` |
| `(0.0, 0.05]` | `TranslationVerdict.Strong` | `true` |
| `(0.05, 0.20]` | `TranslationVerdict.Moderate` | `true` |
| `(0.20, 0.50]` | `TranslationVerdict.Weak` | `true` |
| `> 0.50` | `TranslationVerdict.Untranslatable` | `false` |

## Congruence closure (`core.theory_interop.congruence_closure`)

`core.theory_interop.congruence_closure` implements the
**Nieuwenhuis–Oliveras** ground-term congruence-closure procedure over
`core.collections.union_find.UnionFindInt`. Knuth–Bendix completion is
intentionally avoided because it can diverge; signature-table
congruence closure over a finite ground-term DAG always terminates in
at most `O(|terms|)` rounds (each round hashes non-constant term
signatures `"symbol|c0,c1,..."` in `O(|terms| · α(|terms|) · arity_avg · log|terms|)`).

### API reference

| Type / Function | Signature / Fields | Semantics |
| --- | --- | --- |
| `Term` | `{ id: Int, symbol: Text, args: List<Int>, arity: Int }` *(private fields)* | Node in an integer-indexed ground-term DAG (`0..n`) |
| `term_new` | `fn(id: Int, symbol: Text, args: List<Int>) -> Term` | Construct a term and cache `arity` |
| `term_is_constant` | `fn(t: Term) -> Bool` | `true` iff `t.arity == 0` |
| `term_syntactic_eq` | `fn(a: Term, b: Term) -> Bool` | Pre-closure syntactic equality on `symbol`, `arity`, and `args` |
| `Equation` | `{ lhs: Int, rhs: Int }` *(private fields)* | Input equality `lhs ≡ rhs` over term IDs |
| `equation_new` | `fn(lhs: Int, rhs: Int) -> Equation` | Construct an equation |
| `EquationSet` | `{ terms: List<Term>, equations: List<Equation> }` *(private fields)* | Complete finite term universe and equations to close |
| `equation_set_new` | `fn(terms: List<Term>, equations: List<Equation>) -> EquationSet` | Construct an equation set |
| `CongruenceClosure` | `{ uf: UnionFindInt, iterations_to_fixpoint: Int }` *(private fields)* | Final equivalence classes and convergence iteration count |
| `congruence_close` | `fn(eqs: EquationSet) -> CongruenceClosure` | Seeds `UnionFindInt` with `eqs.equations` and iterates signature-table merges to fixed point |
| `closure_representative` | `fn(c: &CongruenceClosure, t_id: Int) -> Int` | Canonical representative ID of `t_id`'s equivalence class |
| `closure_merged` | `fn(c: &CongruenceClosure, t1_id: Int, t2_id: Int) -> Bool` | `true` iff `t1_id` and `t2_id` share a representative |

Trusted-boundary `@framework(diakrisis, ...)` axioms in
`congruence_closure.vr`: `congruence_close_terminates`,
`congruence_close_sound`, `congruence_close_complete`, and
`gauge_decidability_via_congruence_closure`.

### Example: deriving `f(a) ≡ f(b)` from `a ≡ b`

```verum
mount core.theory_interop.congruence_closure.{
    closure_merged,
    congruence_close,
    equation_new,
    equation_set_new,
    term_new,
};

fn main() {
    let t_a  = term_new(0, "a", []);
    let t_b  = term_new(1, "b", []);
    let t_fa = term_new(2, "f", [0]);
    let t_fb = term_new(3, "f", [1]);

    let eqs = equation_set_new([t_a, t_b, t_fa, t_fb], [equation_new(0, 1)]);
    let closure = congruence_close(eqs);
    assert(closure_merged(&closure, 2, 3));
}
```

## Status

| File | Status | Notes |
| --- | --- | --- |
| `core.vr` | **partial** | [core-tests/theory_interop/core](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/core) covers `TheoryRegistry`, `load_theory`, `translate`, `check_coherence`, `audit_theory`, `audit_meta`, and verdict helpers |
| `protocol.vr` | **partial** | [core-tests/theory_interop/protocol](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/protocol) covers JSON-RPC 2.0 parameter parsers, all six server methods, and `-32601`/`-32602`/`1001`/`1002` error paths |
| `congruence_closure.vr` | **partial** | [core-tests/theory_interop/congruence_closure](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/congruence_closure) covers `Term` constructors, syntactic equality, Nieuwenhuis–Oliveras congruence propagation, and fixed-point convergence |
| `coord.vr` | **partial** | `TranslationVerdict` ([core-tests/theory_interop/coord](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/coord)) and `Ordinal` ([core-tests/theory_interop/coord_ordinal](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/coord_ordinal)) pass under the interpreter; `MsfsCoord` / `MsfsTheoremCoord` suites are tracked separately |
| `bridges/` | **complete** | [core-tests/theory_interop/bridges](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/bridges) covers `MORITA_PAIR_OC_DC`, `MORITA_PAIR_OWL2_HTT`, and `registered_morita_pairs()`, and [core-tests/theory_interop/bridges/oc_dc_bridge](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/bridges/oc_dc_bridge) covers `translate`, `inverse`, `canonicalize`, and `decide_gauge_on_fragment`; `htt_to_owl2` is faithful on the DL-decidable fragment with 31 witness-parameterised inverse markers paired 1-to-1 with `owl2_to_htt` |

## See also

- **[Stdlib → math](/docs/stdlib/math)** — the underlying ∞-topos, Kan-extension, epistemic, and Giry constructions.
- **[Stdlib → action](/docs/stdlib/action)** — `Articulation` and `Enactment` types consumed by `oc_dc_bridge` and `coord`.
- **[Stdlib → proof](/docs/stdlib/proof)** — proof certificates for translated theorems.
- **[Verification → proofs](/docs/verification/proofs)** — how translated theorems surface as Verum `theorem` declarations.
- **[Verification → MSFS coord](/docs/verification/msfs-coord)** — operational coordinate-consistency audits.
- **[Verification → OWL 2](/docs/verification/owl2)** — the OWL 2 side of the `owl2_to_htt` bridge.
- **[Verification → framework axioms](/docs/verification/framework-axioms)** — auditing `@framework` and `@framework_translate` boundaries.
- **[Verification → actic-dual](/docs/verification/actic-dual)** — the AC/OC duality realised by `oc_dc_bridge`.
- **[Cookbook → OWL 2 reasoning](/docs/cookbook/owl2-reasoning)** — end-to-end ontology reasoning example.
