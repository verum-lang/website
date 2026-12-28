---
sidebar_position: 11
title: "Counterfactual reasoning engine"
description: "Non-destructive 'what if?' reasoning over architectural Shapes — compare base and alternative decisions across 11 baseline metrics and four relational InvariantStatus verdicts."
slug: /docs/architecture-types/counterfactual
---

# Counterfactual reasoning engine

ATS-V ships a **non-destructive counterfactual evaluator** — a
reasoning engine that evaluates a cog's architectural shape under
a base decision and an alternative decision without modifying any
source code, without switching implementations, and without
disturbing the running build.

Both decisions remain pure data (`Shape` on the kernel side,
`ModuleShape` on the Verum side). The engine is implemented in
`crates/verum_kernel/src/arch_counterfactual.rs`, mirrored in
`core/architecture/counterfactual.vr`, and exercised by the audit
gate `verum audit --counterfactual`, which writes
`target/audit-reports/counterfactual.json`.

This page documents the engine's four-arm verdict, its canonical
proposition and metric catalogs, the `CounterfactualReport` schema,
the empty-invariant soundness contract, and the default audit battery.

## 1. The motivating use cases

Three concrete architectural questions the engine answers.

### 1.1 *"Is this invariant fragile?"*

A cog declares stability invariants in a `CounterfactualPair` — for
example, that its foundation stays unchanged (`FoundationStable`)
and its exposed capabilities remain intact (`PublicApiUnchanged`)
when switching from one backend decision (`use_pgsql`) to an
alternative (`use_sqlite`).

The engine evaluates every declared `ArchProposition` across both
`(base_shape, alt_shape)`, classifies each result into one of four
`InvariantStatus` arms, and reports whether `overall_stable` holds.

### 1.2 *"What metrics shift under an alternative decision?"*

Before committing to a storage, network, or framework change, the
engineer constructs the alternative shape and compares it against
the base shape across the 11-metric baseline `ArchMetric` catalog.
The engine projects each metric on both shapes, flags every
`diverges: true` entry, and counts `diverging_metric_count` without
instantiating either implementation.

### 1.3 *"Does the counterfactual evaluator itself stay live?"*

A skeptical reviewer asks whether the counterfactual gate can
silently collapse distinct verdicts into one passing arm. The
`verum audit --counterfactual` gate runs a five-entry soundness
battery exercising all four `InvariantStatus` arms (`HoldsBoth`,
`HoldsBaseOnly`, `HoldsAltOnly`, `HoldsNeither`). If arm routing
drifts in the kernel engine, at least one entry fails its pin and
the gate exits non-zero.

## 2. The four-arm verdict

For every stability invariant evaluated across `(base_shape, alt_shape)`,
the engine emits one of four `InvariantStatus` variants:

| Verdict | Diagnostic tag | Meaning |
|---|---|---|
| **`HoldsBoth`** | `holds_both` | The proposition holds under both base and alternative shapes. This is the **unique** arm satisfying counterfactual stability (`is_stable() == true`). |
| **`HoldsBaseOnly`** | `holds_base_only` | The proposition holds under the base shape only and breaks under the alternative — the architecture is brittle under the swap. |
| **`HoldsAltOnly`** | `holds_alt_only` | The proposition holds under the alternative shape only and not under the base — switching would introduce the property, so it is decision-dependent rather than stable. |
| **`HoldsNeither`** | `holds_neither` | The proposition fails under both shapes, or a relational invariant (`FoundationStable` / `PublicApiUnchanged`) diverges between base and alternative. |

```verum
public type InvariantStatus is
    | HoldsBoth
    | HoldsBaseOnly
    | HoldsAltOnly
    | HoldsNeither;
```

Stability is strictly relational: `overall_stable` is `true` if
and only if `invariant_evaluations` is non-empty and **every**
entry evaluates to `HoldsBoth`. The soundness pin
`invariant_status_uniqueness_pin()` in
`core/architecture/counterfactual.vr` (mirrored by
`architectural_pin_only_holds_both_is_stable` in
`crates/verum_kernel/src/arch_counterfactual.rs`) enforces that
`HoldsBoth` is the sole stable arm.

## 3. Primitive types — `ArchProposition` and `ArchMetric`

The engine operates over two canonical enums plus the
`CounterfactualPair` input record from `core.architecture.mtac`
(`crates/verum_kernel/src/arch_mtac.rs`):

```verum
public type CounterfactualPair is {
    name: Text,
    base: Decision,
    alternative: Decision,
    stability_invariants: List<ArchProposition>,
};
```

### 3.1 `ArchProposition` — symbolic invariants

`ArchProposition` (declared in `core/architecture/mtac.vr` and
`crates/verum_kernel/src/arch_mtac.rs`) has four canonical variants:

```verum
public type ArchProposition is
    | HasCapability(Text)
    | FoundationStable
    | PublicApiUnchanged
    | CustomProposition(Text);
```

- **`HasCapability(capability_tag)`** (tag `"has_capability"`, kernel
  `HasCapability { capability_tag }`): checks whether any capability
  in `shape.exposes` or `shape.requires` matches `capability_tag`
  via `capability_tag(c)` / `c.tag()`. Evaluated independently on
  both shapes, so it can produce all four `InvariantStatus` arms.
- **`FoundationStable`** (tag `"foundation_stable"`): relational
  check across the pair — `HoldsBoth` when
  `base_shape.foundation == alt_shape.foundation`, otherwise
  `HoldsNeither`.
- **`PublicApiUnchanged`** (tag `"public_api_unchanged"`): relational
  check across the pair — `HoldsBoth` when
  `base_shape.exposes == alt_shape.exposes`, otherwise
  `HoldsNeither`.
- **`CustomProposition(description)`** (tag `"custom"`, kernel
  `Custom { name }`): extensibility arm with no built-in
  kernel evaluator; `proposition_holds` conservatively returns
  `false` (`HoldsNeither`).

### 3.2 `ArchMetric` — quantitative baseline

`ArchMetric` projects numeric or categorical measurements from a
`Shape` / `ModuleShape` into a `MetricValue` (`IntegerMetric(Int)` /
`FloatMetric(Float)` / `CategoricalMetric(Text)` / `UnknownMetric`
on the Verum side; `Integer(i64)` / `Float(f64)` /
`Categorical(String)` / `Unknown` on the kernel side).

When a caller passes an empty metric slice to
`evaluate_counterfactual`, the engine runs the canonical
**11-metric baseline** (`ArchMetric::baseline_set()`):

| Variant | Diagnostic tag | Projected from `Shape` / `ModuleShape` |
|---|---|---|
| `ExposedCapabilityCount` | `exposed_capability_count` | `shape.exposes.len()` |
| `RequiredCapabilityCount` | `required_capability_count` | `shape.requires.len()` |
| `ReadCapabilityCount` | `read_capability_count` | `Capability.Read` entries across `exposes` + `requires` |
| `WriteCapabilityCount` | `write_capability_count` | `Capability.Write` entries across `exposes` + `requires` |
| `NetworkCapabilityCount` | `network_capability_count` | `Capability.Network` entries across `exposes` + `requires` |
| `BoundaryInvariantCount` | `boundary_invariant_count` | `shape.preserves.len()` |
| `CompositionDegree` | `composition_degree` | `shape.composes_with.len()` |
| `LinearResourceCount` | `linear_resource_count` | `shape.consumes.len()` |
| `StratumOrdinal` | `stratum_ordinal` | `LFnd = 0`, `LCls = 1`, `LClsTop = 2`, `LAbs = 3` |
| `CveCompleteness` | `cve_completeness` | `shape.cve_closure.closure_degree()` (`0..=3`) |
| `StrictModeFlag` | `strict_mode_flag` | `1` when `shape.strict` is `true`, else `0` |

A twelfth extensible variant, `CustomMetric(Text)` (kernel
`Custom { name }`, tag `"custom"`), projects to `UnknownMetric` /
`MetricValue::Unknown` as an extension hook for self-hosted
analysis.

Each `MetricComparison` compares `base` and `alt` using
`MetricValue::equivalent` and sets `diverges: !base.equivalent(&alt)`.

## 4. The `CounterfactualReport` schema

Every call to `evaluate_counterfactual` returns a
`CounterfactualReport` (`core/architecture/counterfactual.vr` and
`crates/verum_kernel/src/arch_counterfactual.rs`):

```verum
public type MetricComparison is {
    metric: ArchMetric,
    base: MetricValue,
    alt: MetricValue,
    diverges: Bool,
};

public type InvariantEvaluation is {
    proposition: ArchProposition,
    status: InvariantStatus,
};

public type CounterfactualReport is {
    schema_version: Int,
    pair_name: Text,
    base_decision: Text,
    alt_decision: Text,
    metric_comparisons: List<MetricComparison>,
    invariant_evaluations: List<InvariantEvaluation>,
    overall_stable: Bool,
    diverging_metric_count: Int,
};
```

When serialised with `schema_version: 1`, a `CounterfactualReport`
has the following JSON layout (here comparing an unannotated shape
against one exposing `Capability.Read(ResourceTag.Logger)`):

```json
{
  "schema_version": 1,
  "pair_name": "cap_alt_only",
  "base_decision": "no_cap",
  "alt_decision": "with_cap",
  "metric_comparisons": [
    {
      "metric": "ExposedCapabilityCount",
      "base": { "kind": "Integer", "value": 0 },
      "alt": { "kind": "Integer", "value": 1 },
      "diverges": true
    },
    {
      "metric": "ReadCapabilityCount",
      "base": { "kind": "Integer", "value": 0 },
      "alt": { "kind": "Integer", "value": 1 },
      "diverges": true
    }
  ],
  "invariant_evaluations": [
    {
      "proposition": { "HasCapability": { "capability_tag": "read" } },
      "status": "HoldsAltOnly"
    }
  ],
  "overall_stable": false,
  "diverging_metric_count": 2
}
```

The CLI command `verum audit --counterfactual` writes an outer
report envelope to `target/audit-reports/counterfactual.json`
carrying `schema_version: 1`, `kernel_version`,
`discipline: "ats_v_counterfactual_reasoning"`, `load_bearing`,
`baseline_metric_count: 11`, `battery_size: 5`, and `entries`
(one object per battery case with `entry`, `pair_name`,
`base_decision`, `alt_decision`, `expected_status`,
`observed_statuses`, `diverging_metric_count`, `overall_stable`,
`metric_comparisons`, `invariant_evaluations`, `pin_ok`, and
`schema_version`).

## 5. Empty-invariant handling

When `pair.stability_invariants` is empty, the engine sets
**`overall_stable: false`** with `invariant_evaluations: []` —
refusing to synthesise a positive stability verdict from absence
of evidence.

Both sides enforce this contract:

- Kernel side (`crates/verum_kernel/src/arch_counterfactual.rs`):
  `overall_stable = !invariant_evaluations.is_empty() && invariant_evaluations.iter().all(|e| e.status.is_stable())`,
  pinned by `report_no_invariants_is_unstable_by_default`.
- Verum side (`core/architecture/counterfactual.vr`):
  `report_overall_stable_predicate(&report)` returns `false` when
  `r.invariant_evaluations.len() == 0`, pinned by
  `empty_invariants_unstable_pin()`.
- Anti-pattern catalog: submitting a `CounterfactualPair` with an
  empty `stability_invariants` list triggers
  [`AP-028 CounterfactualBrittleness`](./anti-patterns/mtac.md#ap-028).

## 6. The five-entry default battery

`verum audit --counterfactual` (`crates/verum_cli/src/commands/audit.rs`)
runs a five-entry synthetic battery against the 11-metric baseline
(`ArchMetric::baseline_set()`) to pin every `InvariantStatus` arm:

| # | Battery entry | `pair_name` | Invariant(s) | Expected status |
|---|---|---|---|---|
| 1 | `identity_holds_both` | `self_eq_self` | `FoundationStable`, `PublicApiUnchanged` (base == alt) | `holds_both` (`HoldsBoth`) |
| 2 | `foundation_drift_holds_neither` | `drift` | `FoundationStable` (`ZfcTwoInacc` vs `Hott`) | `holds_neither` (`HoldsNeither`) |
| 3 | `api_change_holds_neither` | `api_breaks` | `PublicApiUnchanged` (empty `exposes` vs `Read(Logger)`) | `holds_neither` (`HoldsNeither`) |
| 4 | `capability_holds_alt_only` | `cap_alt_only` | `HasCapability("read")` (empty vs `Read(Logger)`) | `holds_alt_only` (`HoldsAltOnly`) |
| 5 | `capability_holds_base_only` | `cap_base_only` | `HasCapability("read")` (`Read(Logger)` vs empty) | `holds_base_only` (`HoldsBaseOnly`) |

All four `InvariantStatus` arms are exercised. Each entry verifies
that the engine's observed status matches `expected_status`
(`pin_ok: true`); `load_bearing` is `true` only when every entry
in the battery pins.

## 7. Reading a `HoldsBaseOnly` report

`HoldsBaseOnly` (and its symmetric counterpart `HoldsAltOnly`)
signals that an architectural property depends on which decision
was chosen:

1. Inspect `invariant_evaluations` in the `CounterfactualReport` to
   see which `ArchProposition` returned `HoldsBaseOnly` or
   `HoldsAltOnly` (causing `overall_stable` to be `false`).
2. Inspect `metric_comparisons` entries with `diverges: true` and
   `diverging_metric_count` to see exactly which capability counts,
   boundary invariants, composition degree, stratum, CVE degree, or
   strictness flag changed between `base_decision` and
   `alt_decision`.
3. Decide whether the dependency is intentional:
   - **Intentional** — the capability or API surface genuinely
     belongs to one branch; keep the decision explicit in the
     architectural record.
   - **Accidental** — align the alternative shape (or narrow the
     exposed/required capability surface) and re-evaluate until
     every declared stability invariant reports `HoldsBoth`.

## 8. Custom counterfactual scenarios

`verum audit --counterfactual` executes the built-in five-entry
soundness battery; it does not load custom scenario tables from
`verum.toml`. Custom counterfactual comparisons are constructed
programmatically against the kernel engine or represented with the
Verum-side data mirror:

- **Single pair (kernel):**
  `verum_kernel::arch_counterfactual::evaluate_counterfactual(&pair, &base_shape, &alt_shape, &metrics)`
  — passing `&[]` for `metrics` automatically evaluates all 11
  baseline metrics.
- **Multi-alternative batch (kernel):**
  `verum_kernel::arch_counterfactual::evaluate_counterfactual_set(pair_name, base_decision_name, &base_shape, &alternatives, &invariants, &metrics)`
  — evaluates one base shape against a slice of `(alt_name, alt_shape)`
  pairs, returning one `CounterfactualReport` per alternative with
  `pair_name` formatted as `"{pair_name}::{alt_name}"`.
- **Verum-side analysis surface:** `core.architecture.counterfactual`
  exposes `ArchMetric`, `MetricValue`, `InvariantStatus`,
  `MetricComparison`, `InvariantEvaluation`, `CounterfactualReport`,
  pure-data predicates (`report_overall_stable_predicate`,
  `report_diverging_metric_count_predicate`), and the
  `@kernel_discharge("kernel_arch_counterfactual_engine")` bridge
  axiom `kernel_arch_counterfactual_engine`.

## 9. The dispatch table — invariant predicates

Invariant evaluation in `crates/verum_kernel/src/arch_counterfactual.rs`
dispatches statically over the four `ArchProposition` variants in
`evaluate_invariant` (backed by `proposition_holds` for per-shape
predicates):

| `ArchProposition` variant | Evaluation rule in `evaluate_invariant` | Possible `InvariantStatus` outcomes |
|---|---|---|
| `FoundationStable` | `base_shape.foundation == alt_shape.foundation` | `HoldsBoth` if equal, `HoldsNeither` if different |
| `PublicApiUnchanged` | `base_shape.exposes == alt_shape.exposes` | `HoldsBoth` if equal, `HoldsNeither` if different |
| `HasCapability(tag)` | `proposition_holds` checks `exposes ∪ requires` for `c.tag() == tag` on each shape | All four arms (`HoldsBoth`, `HoldsBaseOnly`, `HoldsAltOnly`, `HoldsNeither`) |
| `CustomProposition(_)` | No built-in evaluator (`proposition_holds` returns `false` on both shapes) | `HoldsNeither` |

On the Verum side, `core/architecture/counterfactual.vr` provides
matching pure-data tag and soundness helpers; seven are pinned directly
by `pin_counterfactual_helpers_present` in
`crates/verum_kernel/tests/k_arch_v_alignment.rs`:

- `arch_metric_tag`, `metric_value_tag`, `invariant_status_tag`
- `invariant_status_is_stable`, `report_overall_stable_predicate`
- `invariant_status_uniqueness_pin`, `empty_invariants_unstable_pin`

(`report_diverging_metric_count_predicate` is also defined in
`core/architecture/counterfactual.vr` alongside those seven pinned
helpers.)

## 10. Cross-references

- [Anti-pattern overview](./anti-patterns/overview.md) — full
  46-pattern catalog including `AP-028 CounterfactualBrittleness`.
- [Adjunctions](./adjunctions.md) — companion analyzer classifying
  reversible architectural refactorings (`F ⊣ G`).
- [MTAC](./mtac.md) — modal-temporal vocabulary defining
  `CounterfactualPair`, `Decision`, and `ArchProposition`.
- [Audit protocol](./audit-protocol.md) — gate runner and
  `verum audit --counterfactual` integration.
- [Verification → soundness gates](../verification/soundness-gates.md)
  — predicate-level formalisation across audit gates.
