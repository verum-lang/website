---
sidebar_position: 3
title: theory interop
description: Theory registry, translation, coherence audit, JSON-RPC interchange protocol.
status: partial
---

# `core.theory_interop` — theory interchange primitives

A research-facing stdlib module that organises, translates, and
audits **formally represented theories** as objects in an
∞-topos. Intended for proof infrastructure and external tooling
that needs to exchange or compare theories across tools
(theorem-prover bridges, IDE plugins, LLM-driven translators).

:::note{title="Canonical module path"}
Import theory-interoperation APIs from `core.theory_interop` (or its
submodules `core.theory_interop.core`, `protocol`, `coord`,
`congruence_closure`, and `bridges`).
:::

:::caution{title="Audience"}
If you are writing application code you do not need this module.
If you are building a theorem-prover on top of Verum or
integrating external automated reasoners, read on.
:::

## Module layout

| Module | Operations |
|---|---|
| `core` | Load theories, translate claims, check coherence and audit dependencies |
| `protocol` | Dispatch requests and encode JSON results |
| `coord` | Resolve published frameworks to coordinates |
| `congruence_closure` | Decide equality between terms with uninterpreted function symbols |
| `bridges` | Translate between supported theory representations |

## Architecture stack

`core.theory_interop` is the **application layer** of a much larger
mathematical stack under [`math`](/docs/stdlib/math). A caller gets a
one-liner API; the category theory stays out of the call site.

The split is deliberate. `core/math/` is the canonical home of the
mathematical primitives and is reusable from anywhere; this module is
the narrow user-facing surface for theory interoperation. Other things
built on `core/math/` — verification, kernel-soundness meta-theorems,
separation logic — do not pay the import cost of a JSON-RPC server or a
bridge registry.

```
Theory-interop application layer (this module)
 ├── core.vr      — load_theory, translate, check_coherence, audit
 └── protocol.vr  — JSON-RPC server (theory/list, claim/translate, …)
        │
        ▼
Mathematical foundation (core/math/)
 ├── epistemic.vr       — EpistemicStatus, Theory and finite claim coverage
 ├── infinity_topos.vr  — ∞-topos, descent, coherence violations
 ├── kan_extension.vr   — Lan/Ran, comma categories, obstruction
 ├── quantum_logic.vr   — quantum epistemic states, density matrices
 ├── giry.vr            — Giry monad, LLM oracle
 ├── cohesive.vr        — cohesive modalities (Π ⊣ Disc ⊣ Γ ⊣ coDisc)
 ├── day_convolution.vr — Day ⊗, cognitive extension
 └── hott.vr            — cubical HoTT, path types, equivalences
```

## Quick start

```verum
mount core.math.epistemic.{Theory, Claim, ClaimType, EpistemicStatus};
mount core.theory_interop.core.{new_registry, load_theory};

fn main() {
    let mut registry = new_registry();
    let mut theory = Theory.new("Geometry");
    assert(theory.add_claim(Claim.new("point", ClaimType.Concept,
        "An object in the plane", EpistemicStatus.Definition)));
    let loaded = load_theory(&mut registry, theory).unwrap();
    assert_eq(loaded.claim_count(), 1);
    assert_eq(loaded.handle(), 1);
}
```

## Core types

### Registry

`new_registry()` returns an empty registry. `list_theories(&registry)` returns
the names in load order. `find_theory(&registry, &name)` returns a borrowed
entry when that name is present. `load_theory` returns `None` for an empty or
already registered name. The next successful load receives the next handle.

### `LoadedTheory`

`handle()` identifies the entry. `claim_count()` counts statements and
`dependency_count()` counts individual directed edges. `snapshot()` returns
an owned graph for operations such as status propagation.

### Loading

`Theory.new(name)` creates an empty named claim graph. `add_claim(claim)`
accepts each nonempty claim identifier once. Identifiers keep their insertion
order, which defines the indices used in a claim mapping. `add_dependency(source,
target)` records an edge from a known claim to a prerequisite. It refuses
empty targets and duplicate edges. It retains a missing target for the auditor.

## Translation

### `TranslationResult`

Each target has a place in the result. `optimistic_rank(index)` returns the
strongest status among the claims mapped there. `conservative_rank(index)`
returns the weakest. Both return `None` if the target has no contribution or
the index is out of range. `target_count()` includes unmapped targets.

For a mapped target the obstruction is the absolute distance between the
conservative and original status ranks, divided by the greater of one and
the original rank, capped at one. An unmapped target contributes one.
`quality()` equals one minus the mean obstruction. An empty target has
quality one.

### Operations

`translate(&source, &target, &mapping)` returns `Some(result)` for a valid
partial function. Each pair connects a source index to a target index.
Several sources can map to one target. A repeated source or an out-of-range
index returns `None`.

`registry.translate_claims(&source_name, &target_name, &mapping)` also
records the correspondence for coherence checks. A successful call replaces
the previous correspondence for that ordered pair. An invalid mapping
leaves the previous record available.

## Coherence

### `CoherenceResult`

`is_coherent(&result)` reports the verdict. `coherence_quality(&result)`
reports the global quality. An obstructed result also exposes
`violation_count()` and `obstruction_severity()`.

### Operations

`check_coherence(&registry, &pairs)` examines recorded translations for
the ordered theory-name pairs supplied. Missing records produce violations.
For a composable pair it checks that mapped claims can continue into the
next theory. Where a direct translation exists, it compares the actual
claim targets and the deviation of the direct and composed translations.

## Auditing

`audit_theory(&mut theory)` propagates statuses through the claim graph.
A claim with a weaker prerequisite can be downgraded. The result reports the
number of status changes, detected dependency cycles and dangling references,
as well as claim and edge counts. The RPC operation audits an owned snapshot.
`audit_meta()` audits the built-in three-claim graph.

## JSON-RPC protocol (`protocol.vr`)

### Envelope types

Construct a request with `JsonRpcRequest.new(id, method, params)`. The ID is
an integer and the parameters are JSON object text. The response preserves
the ID. Successful responses carry JSON text in `result()`. On failure,
`error_code(&response)` returns the numeric code.

### Typed parameter records

The decoder reads a complete JSON document and refuses duplicate decoded
object keys. A load body contains optional `claims` and `dependencies`
arrays. A claim supplies its unique `id`, `claim_type`, text `content`
and `status` using the variant names from `core.math.epistemic`. Each
dependency is a pair of claim identifiers. A translation map contains pairs
of integer indices. A coherence request contains pairs of theory names.
A body or pair array can also be supplied as a JSON-encoded string.

### Server

`new_server()` returns an empty server. `handle_request(&mut server, request)`
(also re-exported at the umbrella root as `serve_request`)
consumes a request and returns its response. A malformed claim, mapping or
dependency yields error `-32602` before the server publishes the new state.
Loading an existing name is also an error. An unknown theory produces
`1001`. A coherence request without a recorded translation produces
`1002`. Unknown methods produce `-32601`.

### Method catalogue

| Method | Parameters | Result |
|---|---|---|
| `theory/list` | Object | Registered theory names in load order |
| `theory/load` | `name`, `body` | Registered name and handle |
| `theory/audit` | `theory` | Counts, status changes, cycle and dangling-reference counts, health |
| `claim/translate` | `source`, `target`, optional `map` | Extension counts, mean and maximum obstruction, quality |
| `theory/coherence` | `pairs` | Coherence verdict and global quality or severity |
| `meta/audit` | Object | Built-in audit result |

## Example

A load request can carry an ordinary JSON object as its body.

```json
{"name":"Geometry","body":{"claims":[{"id":"point","claim_type":"Concept","content":"An object in the plane","status":"Definition"}],"dependencies":[]}}
```

## Cross-framework bridges (`bridges/`)

Concrete translations between named external frameworks. Each
bridge is a load-bearing artefact registered with
`@framework(...)` markers and audited by
`verum audit --bridge-discharge`.

### `bridges/owl2_to_htt.vr` + `bridges/htt_to_owl2.vr` — Morita pair

The OWL 2 Direct Semantics ↔ Higher Topos Theory **Morita
equivalent pair**. The forward bridge (`owl2_to_htt.vr`) maps
every OWL 2 operator to its categorical image in HTT
(presheaves / monomorphisms / adjoint pairs / functor categories);
the inverse bridge (`htt_to_owl2.vr`) maps every HTT image back
to its OWL 2 pre-image. **31 markers in each direction**, paired
1-to-1.

**Single registry entry.** The pair is registered in
`bridges/mod.vr` as `MORITA_PAIR_OWL2_HTT`, consuming the
unified `MoritaBridgePair` record that captures every bridge
pair Verum ships. There is no per-bridge `Fidelity` classifier
or per-bridge round-trip module: the canonical
`TranslationVerdict` enum from `core.theory_interop.coord`
classifies every pair uniformly, and a single
`bridge_round_trip_property` axiom backs every pair's
soundness claim.

**Soundness claim.** Faithful translation per W3C OWL 2 Direct
Semantics §5.6 — no closed-world assumption is silently
injected. Morita equivalence is structurally committed through
the unified marker pairing and the single
`bridge_round_trip_property` axiom that backs every registered
pair.

**Cross-references:**

- [Verification → OWL 2 integration](/docs/verification/owl2)
  — the full OWL 2 stack.
- [Cookbook → OWL 2 reasoning](/docs/cookbook/owl2-reasoning)
  — Pizza-style end-to-end demo.
- [`owl2_fs` framework package](/docs/verification/framework-axioms)
  — the framework-axiom inventory.

### `bridges/oc_dc_bridge.vr`

The bridge operates on the `Articulation` and `Enactment` records from
`core.action`. `translate(articulation)` creates an enactment containing
the supplied articulation. `inverse(enactment)` returns that stored
articulation, preserving its framework, citation and lineage.

`canonicalize(articulation)` returns its input. `decide_gauge_on_fragment`
compares canonicalized articulations and returns a constructive
`GaugeDecision` (`Equivalent { canonical_rep }` or
`Distinct { left_normal, right_normal }`). The gauge predicate
`gauge_verdict_for(&left, &right)` accepts two articulations and returns
`GaugeVerdict.SemiDecidable` for every pair. The module also defines the
witness records `RoundTripCertificate`, `Sigma1Certificate`, and
`UndecidabilityReduction`, together with the Diakrisis framework axioms over
these types. `bridges/mod.vr` registers both `MORITA_PAIR_OC_DC` and
`MORITA_PAIR_OWL2_HTT` in `registered_morita_pairs()`.

---

## MSFS coordinate (`coord.vr`)

`coord_of(articulation)` returns an `MsfsCoord` containing its framework
name, an ordinal ν and the Boolean τ. A true τ renders as intensional
and a false τ renders as extensional. The framework name determines the
coordinate. Two articulations with the same framework and different
citations have the same coordinate.

| Framework | ν | τ |
| --- | --- | --- |
| `actic.raw` | 0 | extensional |
| `petz_classification` | 2 | extensional |
| `arnold_catastrophe` | 2 | intensional |
| `owl2_fs` | 1 | intensional |
| `lurie_htt` | ω | intensional |
| `connes_reconstruction` | ω | extensional |
| `baez_dolan` | ω + 1 | intensional |
| `schreiber_dcct` | ω + 2 | intensional |
| Any other framework name | 0 | intensional |

`Ordinal` stores an integer coefficient of ω and a finite offset.
`ord_omega_times_plus(n, k)` constructs ω·n + k. `ord_lt` compares the
coefficient first and then the offset. `theorem_coord` retains the framework
names in input order and takes the greatest ordinal. Its τ is intensional
when every input is intensional. An empty input has ordinal zero and an
intensional τ.

`verdict_of(obstruction)` classifies the translation by its obstruction score.
`verdict_admits` accepts the first four verdicts in the table.

| Obstruction | `TranslationVerdict` |
| --- | --- |
| ≤ 0 | `Morita` |
| Above 0 through 0.05 | `Strong` |
| Above 0.05 through 0.20 | `Moderate` |
| Above 0.20 through 0.50 | `Weak` |
| Above 0.50 | `Untranslatable` |

---

## Congruence closure (`congruence_closure.vr`)

A union-find-based congruence-closure machinery for the equality
fragment of imported theories. Used by the SMT-replay path when
the trusted base needs to recognise structural equalities lifted
from the external prover's proof object. The implementation is
the standard Nelson-Oppen-style E-graph plus quotient
representatives.

---

## Status

| File | Status | Notes |
|---|---|---|
| `core.vr` | **undocumented** | full load / translate / check_coherence / audit — no conformance suite in `core-tests/` |
| `protocol.vr` | **undocumented** | six JSON-RPC methods (`theory/list`, `theory/load`, `theory/audit`, `claim/translate`, `theory/coherence`, `meta/audit`) — no conformance suite in `core-tests/` |
| `congruence_closure.vr` | **undocumented** | union-find + congruence rule + saturation — no conformance suite in `core-tests/` |
| `coord.vr` | **unverified** | full registry + ordinal coordinate resolver — [core-tests/theory_interop/coord](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/coord) |
| `bridges/` | **complete** / mixed | [core-tests/theory_interop/bridges](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/bridges) covers `MORITA_PAIR_OC_DC`, `MORITA_PAIR_OWL2_HTT`, and `registered_morita_pairs()`; `htt_to_owl2` covers the DL-decidable fragment without ∞-groupoids |

## See also

- **[math → infinity_topos](/docs/stdlib/math)** — the underlying
  ∞-topos constructions.
- **[math → kan_extension](/docs/stdlib/math)** — theorem-preserving
  functorial translation.
- **[proof](/docs/stdlib/proof)** — proof certificates for translated
  theorems.
- **[Verification → proofs](/docs/verification/proofs)** — how
  interop-translated theorems become Verum `theorem` declarations.
- **[Verification → MSFS coord](/docs/verification/msfs-coord)** —
  the operational coord-consistency machinery.
- **[Verification → OWL 2](/docs/verification/owl2)** — the OWL 2
  side of the `owl2_to_htt` bridge.
- **[Verification → actic-dual](/docs/verification/actic-dual)** —
  the AC/OC duality that the `oc_dc_bridge` realises.
