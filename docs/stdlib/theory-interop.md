---
sidebar_position: 3
title: theory interop
description: Theory registry, translation, coherence audit, JSON-RPC interchange protocol.
status: undocumented
---

# `core.theory_interop` — theory interchange primitives

A research-facing stdlib module that organises, translates, and
audits **formally represented theories** as objects in an
∞-topos. Intended for proof infrastructure and external tooling
that needs to exchange or compare theories across tools
(theorem-prover bridges, IDE plugins, LLM-driven translators).

:::note Name migration
The module's public re-exports are currently reachable under two
paths during a transition window: the neutral
`core.theory_interop.*` and the legacy `core.mathesis.*`. New
code should use the neutral path; the legacy path is retained
for source compatibility until downstream consumers migrate.
:::

:::caution Audience
If you are writing application code you do not need this module.
If you are building a theorem-prover on top of Verum or
integrating external automated reasoners, read on.
:::

## Module layout

Line counts checked.

| File | Lines | What's in it |
|---|---:|---|
| `core.vr` | 700 | `TheoryRegistry`, `LoadedTheory`, `TranslationResult`, `CoherenceResult`, `AuditResult` — loading (Yoneda), translation (Kan), coherence (descent), audit |
| `protocol.vr` | 614 | JSON-RPC 2.0 wire protocol — `JsonRpcRequest`, `JsonRpcResponse`, `JsonRpcError`, `TheoryInteropServer`, `serve_request` |
| `coord.vr` | 467 | theory-coordinate system + canonical identifier resolution across registries |
| `congruence_closure.vr` | 420 | decision procedure for theory-internal congruence over function symbols |
| `mod.vr` | 139 | re-exports + module header |
| `bridges/owl2_to_htt.vr` | 559 | OWL2 description logic → HoTT |
| `bridges/htt_to_owl2.vr` | 244 | HoTT → OWL2 (partial — the ∞-groupoid-free fragment) |
| `bridges/oc_dc_bridge.vr` | 174 | round trip between articulation and enactment records |
| `bridges/mod.vr` | 174 | bridge registry + dispatch |

3 491 lines in total.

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
 ├── epistemic.vr       — EpistemicStatus, Theory, EpistemicTopology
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
mount core.theory_interop.*;

let mut reg = new_registry();
let a = load_theory(&mut reg, first_theory);
let b = load_theory(&mut reg, second_theory);

// Translate with a partial mapping
let result = translate(&a, &b, &partial_map);
print(f"Translation quality: {result.quality}");

// Check coherence across translations
let coherence = check_coherence(&reg, &pairs);
match coherence {
    CoherenceResult.Coherent { global_quality } =>
        print(f"Coherent! Quality: {global_quality}"),
    CoherenceResult.Obstruction { violations, severity } =>
        print(f"Incoherent: {violations.len()} violations, severity {severity}"),
}
```

---

## Core types

### Registry

```verum
public type TheoryRegistry is {
    theories: List<LoadedTheory>,
    translations: List<TranslationRecord>,
    next_handle: Int,
};

public fn new_registry() -> TheoryRegistry;
```

### `LoadedTheory`

```verum
public type LoadedTheory is {
    /// The underlying theory data (statements + dependencies).
    theory: Theory,
    /// Sheaf handle: the Yoneda image y(T) in the sheaf category.
    sheaf_handle: Int,
    /// Number of claims in the theory.
    claim_count: Int,
    /// Number of dependency edges.
    dependency_count: Int,
};
```

Theories are keyed **by name** (Text) rather than by a separate id
type — the sheaf handle exists for internal bookkeeping and is not
part of the query surface.

### Loading

```verum
public fn load_theory(registry: &mut TheoryRegistry, theory: Theory) -> LoadedTheory;
public fn find_theory(registry: &TheoryRegistry, name: &Text) -> Maybe<&LoadedTheory>;
public fn list_theories(registry: &TheoryRegistry) -> List<Text>;
```

Conceptually, `load_theory` is the **Yoneda embedding**: the theory
becomes a representable sheaf y(T)(S) = Hom(S, T) over its own
syntactic category. The registry is the collection of loaded
representables; `next_handle` monotonically assigns fresh sheaf
handles.

Properties (SMT-discharged on registration):

- *y is fully faithful*: `Hom(T₁, T₂) ≃ Hom(y(T₁), y(T₂))`
- *y preserves limits*: `y(lim Tᵢ) = lim y(Tᵢ)`
- *y(T) is always a sheaf*: representables are sheaves

---

## Translation

### `TranslationResult`

```verum
public type TranslationResult is {
    /// Left Kan extension Lan_F: optimistic translation.
    /// Each target claim mapped to the colimit of matching source claims.
    optimistic: List<KanExtensionResult>,
    /// Right Kan extension Ran_F: conservative translation.
    /// Each target claim mapped to the limit of matching source claims.
    conservative: List<KanExtensionResult>,
    /// Obstruction data: measures information loss per claim.
    obstruction: ObstructionData,
    /// Overall translation quality (0 = perfect, 1 = total loss).
    quality: Float,
};

public type TranslationRecord is {
    source_name: Text,
    target_name: Text,
    result: TranslationResult,
};
```

Every translation surfaces **both** the optimistic (`Lan_F`) and the
conservative (`Ran_F`) readings — downstream callers pick based on
risk tolerance. The `obstruction` measures the deviation
`Ran_F ∘ F* - Id`, the categorical witness for information loss.

### Operations

```verum
public fn translate(
    source: &LoadedTheory,
    target: &LoadedTheory,
    partial_map: &List<(Int, Int)>,   // (source_claim_idx, target_claim_idx)
) -> TranslationResult;

public fn translate_with_oracle<C, D: InfinityCategory>(
    source: &LoadedTheory,
    target: &LoadedTheory,
    oracle: &InfinityFunctor<C, D>,
) -> TranslationResult;
```

Translation is implemented as a **Kan extension** along the partial
functor `F: C_S → C_T` specified by `partial_map`. The oracle variant
consumes a suggested ∞-functor (typically from an LLM or another
solver); the compiler re-verifies every suggestion against descent
coherence before accepting it.

---

## Coherence

A translation is **coherent** iff it respects the descent conditions
of the ∞-topos: the translated image of every gluing condition in
the source remains gluing in the target.

### `CoherenceResult`

```verum
public type CoherenceResult is
    /// All translations coherent: a global section exists.
    | Coherent { global_quality: Float }
    /// Translations incoherent: descent fails.
    | Obstruction { violations: List<CoherenceViolation>, severity: Float };
```

The result is a **sum type**, not a record — callers pattern-match
and extract either the global quality score or the list of descent
violations.

### Operations

```verum
public fn check_coherence(
    registry: &TheoryRegistry,
    translation_pairs: &List<(Text, Text)>,
) -> CoherenceResult;
```

`check_coherence` consumes a web of `(source_name, target_name)`
pairs and verifies three properties:

1. **Functorial composition**: `F_jk ∘ F_ij ≈ F_ik`
2. **Descent condition**: the Čech nerve of the covering resolves
3. **No circular contradictions** in epistemic status

An incoherent result is still informative — callers can reduce the
target theory (drop gluing conditions), enrich the translation
(supply more witnesses), or accept the obstruction and operate
piecewise.

---

## Auditing

```verum
public type AuditResult is {
    theory_name: Text,
    claim_count: Int,
    dependency_count: Int,
    /// Claims with status downgrades after propagation.
    status_changes: List<StatusChange>,
    /// Detected circular dependencies (each path listed by claim id).
    circular_dependencies: List<List<Text>>,
    /// Dependency targets that reference non-existent claims.
    dangling_references: List<(Text, Text)>,
    /// Overall health score (0 = broken, 1 = perfect).
    health: Float,
};

public fn audit_theory(theory: &mut Theory) -> AuditResult;
public fn audit_meta() -> AuditResult;
```

`audit_theory` checks four invariants:

1. **Status propagation** — no claim has a stronger status (e.g.
   `Proven`) than its weakest dependency.
2. **Circular dependencies** — no claim transitively depends on
   itself.
3. **Dangling references** — every dependency target exists.
4. **Epistemic coherence** — theorem claims have valid proof chains.

`audit_meta` runs the registry's self-audit — the module's
own internal consistency check, independent of any loaded
theory.

The audit checks: unbound names, type mismatches, circular definitions,
missing proofs for theorems, statements whose justifications the
coherence check cannot replay.

---

## JSON-RPC protocol (`protocol.vr`)

The theory-interop layer can run as an MCP-style service — handy
for integrations with external tools (notebooks, LLM harnesses,
proof-browsers).

### Envelope types

```verum
public type JsonRpcRequest is {
    id:     Int,        // -1 signals a notification
    method: Text,       // e.g. "theory/list"
    params: Text,       // method-specific payload as a JSON Text blob
};

public type JsonRpcResponse is {
    id:     Int,
    result: Maybe<Text>,                  // present on success
    error:  Maybe<JsonRpcError>,          // present on failure
};

public type JsonRpcError is {
    code:    Int,
    message: Text,
};
```

**Shape notes.** The envelopes are intentionally minimal — no
`jsonrpc: "2.0"` version field, `params` is a raw JSON Text blob the
handler parses, and `id` is a plain `Int` rather than an arbitrary
JSON value. The error record has no `data` field. Exactly one of
`result` / `error` is `Some`.

### Typed parameter records

```verum
public type TranslateParams   is { source: Text, target: Text, map_json: Text };
public type AuditParams       is { theory_name: Text };
public type LoadParams        is { name: Text, body: Text };
public type CoherenceParams   is { pairs_json: Text };

public fn parse_translate_params(params: &Text) -> Maybe<TranslateParams>;
public fn parse_audit_params(params: &Text) -> Maybe<AuditParams>;
public fn parse_load_params(params: &Text) -> Maybe<LoadParams>;
public fn parse_coherence_params(params: &Text) -> Maybe<CoherenceParams>;
```

### Server

```verum
public type TheoryInteropServer is { registry: TheoryRegistry };

public fn new_server() -> TheoryInteropServer;

public fn handle_request(server: &mut TheoryInteropServer, req: &JsonRpcRequest)
    -> JsonRpcResponse;
public fn serve_request(server: &mut TheoryInteropServer, json_line: &Text) -> Text;

public fn make_request(method: Text, params: Text) -> JsonRpcRequest;
public fn is_ok(resp: &JsonRpcResponse) -> Bool;
public fn is_err(resp: &JsonRpcResponse) -> Bool;
public fn error_code(resp: &JsonRpcResponse) -> Int;
```

### Method catalogue

| Method | Purpose |
|--------|---------|
| `theory/list` | enumerate loaded theories |
| `theory/load` | load a theory from an inline JSON body |
| `theory/audit` | one-theory audit |
| `theory/coherence` | descent check across named translation pairs |
| `claim/translate` | produce a translation record via Kan extension |

---

## Example

```verum
fn main() {
    let mut reg = new_registry();
    let zfc = reg.load(&Path.from("theories/zfc.math"))?;
    let hott = reg.load(&Path.from("theories/hott.math"))?;

    let zfc_theory = reg.find(zfc).unwrap();
    let hott_theory = reg.find(hott).unwrap();

    let tr = translate(zfc_theory, hott_theory);
    for lost in &tr.lost {
        eprint(f"could not translate: {lost:?}");
    }

    match check_coherence(hott_theory) {
        CoherenceResult { ok: true, .. } => print("theory is coherent"),
        CoherenceResult { obstructions, .. } => {
            for o in &obstructions {
                eprint(f"obstruction: {o.reason}");
            }
        }
    }
}
```

---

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
  — the 11-package / 71-axiom inventory.

### `bridges/oc_dc_bridge.vr`

The bridge operates on the `Articulation` and `Enactment` records from
`core.action`. On the VBC interpreter, `translate(articulation)` creates
an enactment containing the supplied articulation. `inverse(enactment)` returns that stored
articulation, preserving its framework, citation and lineage.

`canonicalize(articulation)` currently returns its input. The gauge
predicate `gauge_verdict_for(&left, &right)` accepts two articulations
and currently returns `GaugeVerdict.SemiDecidable` for every pair.
The Diakrisis framework axioms state their assumptions over values of
these same record types.

---

## MSFS coordinate (`coord.vr`)

The Modular-Stratified-Foundation coordinate type. Every
imported theory acquires a position in the MSFS lattice — a
`(Foundation, ν, τ)` triple where `Foundation` names the
meta-theoretic profile (ZFC / HoTT / Cubical / CIC / MLTT / Eff /
custom), `ν` is the verification ladder ν-ordinal (see
[gradual-verification](/docs/verification/gradual-verification)),
and `τ` is the intensional / extensional axis.

```verum
public type Ordinal is { ... };

public fn ord_zero() -> Ordinal;
public fn ord_finite(n: Int) -> Ordinal;
public fn ord_omega() -> Ordinal;
public fn ord_omega_plus(k: Int) -> Ordinal;
public fn ord_omega_times(n: Int) -> Ordinal;
public fn ord_omega_times_plus(n: Int, k: Int) -> Ordinal;
public fn ord_lt(a: Ordinal, b: Ordinal) -> Bool;
public fn ord_eq(a: Ordinal, b: Ordinal) -> Bool;
public fn ord_max(a: Ordinal, b: Ordinal) -> Ordinal;
public fn ord_is_finite(o: Ordinal) -> Bool;
```

`Ordinal` encodes Cantor-normal-form ordinals below ε_0 — the
range Verum's verification ladder occupies. Audit gates
(`--coord`, `--coord-consistency`, `--no-coord`) consume the
coord values to verify cross-cog and cross-theory consistency.

```verum
public type TranslationVerdict is
    | Faithful
    | Approximating
    | Refuted;

public fn verdict_of(obstruction: Float) -> TranslationVerdict;
public fn verdict_admits(v: TranslationVerdict) -> Bool;
```

`TranslationVerdict` classifies each cross-framework translation
attempt; the audit chronicle archives the verdict per bridge
edge.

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
| `core.vr` | **undocumented** | full load / translate / check_coherence / audit — no conformance suite yet |
| `protocol.vr` | **undocumented** | nine JSON-RPC methods — no conformance suite yet |
| `congruence_closure.vr` | **undocumented** | union-find + congruence rule + saturation — no conformance suite yet |
| `coord.vr` | **unverified** | full registry + resolver — [core-tests/theory_interop/coord](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/coord) |
| `bridges/` | mixed | `owl2_to_htt` and `oc_dc_bridge` stable; `htt_to_owl2` partial — only the ∞-groupoid-free fragment, since translating an ∞-groupoid needs OWL2 extended with type-theoretic primitives |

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
