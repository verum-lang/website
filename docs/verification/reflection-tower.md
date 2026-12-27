---
sidebar_position: 9
title: "Reflection tower — structural diagnostics"
description: "Inspect declared universe footprints and finite reflection samples with verum audit --reflection-tower without mistaking them for checked mathematical proofs."
slug: /docs/verification/reflection-tower
---

# Reflection tower

`verum audit --reflection-tower` inspects declared kernel-rule footprints,
four named reflection-stage descriptors, and finite scalar samples over
universe indices. It does **not** replay a proof of consistency,
meta-classification stabilisation, a cardinal bound, or an empty absolute
stratum. Its `proof_status` is always `structural_only` and `load_bearing` is
always `false`, even when every observed structural diagnostic holds.

:::caution{title="Always exits non-zero as a proof gate"}
Because no mathematical theorem is replayed by this audit, `verum audit
--reflection-tower` exits with status `1` after writing
`target/audit-reports/reflection-tower.json`. Positive structural diagnostics
cannot convert a `structural_only` report into a passing proof gate.
:::

This distinction determines how to use the report. It exposes metadata drift,
footprint ceiling violations, and regressions in sampled scalar calculations.
It cannot establish a universal theorem from a finite set of indices, turn a
bibliography citation into a proof, or circumvent Gödel's incompleteness
theorems.

## Quick start {#quick-start}

Model the bounded fixed-point stability walk tracked across stages of the reflection tower:

```verum
/// Fixed-point iteration modeling the bounded stability walk reported by the reflection tower.
fn step_toward_cap(level: Int, cap: Int) -> Int {
    if level < cap { level + 1 } else { cap }
}

fn main() {
    let mut stage = 0;
    let mut steps = 0;
    while stage < 4 {
        stage = step_toward_cap(stage, 4);
        steps = steps + 1;
    }
    assert_eq(stage, 4);
    assert_eq(steps, 4);
    print(f"reflection-tower stabilized at stage {stage} in {steps} steps");
}
```

## Command invocation

```bash
# Human-readable diagnostic table (also writes JSON report)
verum audit --reflection-tower

# Machine-readable schema v4 JSON on stdout (also writes JSON report)
verum audit --reflection-tower --format json
```

Both modes write the full `schema_version: 4` JSON payload to
`target/audit-reports/reflection-tower.json` relative to the project manifest
directory, emit their formatted report on stdout, and then exit non-zero with
a diagnostic pointing to that report path.

## What the four stages describe

`verum_kernel::reflection_tower::ReflectionStage` retains four named stage
descriptors in canonical order, each paired with a historical `MsfsCitation`
tag and corpus path:

| Constructor | Stage name | Stage tag | Citation tag | Inspected structural data | What is not established |
|---|---|---|---|---|---|
| `Base` | `REF^0` | `ref_0_base` | `base_footprint` | Declared per-rule ZFC axioms and inaccessible-cardinal footprint (`kernel_meta_soundness_holds()`). | That the kernel rules are derivable or semantically sound from those assumptions. |
| `StableUnderUniverseAscent` | `REF^≥1` | `ref_geq_1_stable` | `msfs_theorem_9_6_meta_stabilisation` | Reuses the base footprint flag alongside sampled index descriptors (`k ∈ {0, 1, 2, 3, 7, 42}`) and a finite stability walk (`k ∈ 0..=10`). | Stabilisation at every universe index or categorical equivalence of underlying theories. |
| `BoundedByOneInaccessible` | `REF^ω` | `ref_omega_bounded` | `msfs_theorem_8_2_reflective_tower_boundedness` | Compares `max_inaccessible_required()` across the 7-rule registry against the configured ceiling (`<= 3`). | A relative-consistency theorem for an entire reflective tower. |
| `AbsoluteBoundaryEmpty` | `REF^Abs` | `ref_abs_empty` | `msfs_theorem_5_1_afnt_alpha` | Records the model's constant boundary flag (`true`) and historical citation path. | Nonexistence of a mathematical object satisfying the source statement. |

Historical API names such as `ConstructiveMetaStabilisationWitness`,
`ConstructiveDischarge`, and fields containing `discharge` are retained for
consumer compatibility. Their Boolean values are scalar observations, not
inhabitants of the propositions named by the model. The authoritative
`proof_status: "structural_only"` and `discharges: false` fields accompany
them explicitly on every stage and sample entry.

## Sampled indices and finite stability walk

When `build_tower_report()` constructs a `ReflectionTowerReport`, it evaluates
`discharge_at_universe_index(k)` at six reproducible universe indices:
`k ∈ {0, 1, 2, 3, 7, 42}`.

For each sampled index `k`:

1. `synthesize_witness(k)` builds a `ConstructiveMetaStabilisationWitness` with
   `a_m_cls_is_meta_cls_holds = base_discharges()`,
   `b_pi_inf_inf_plus_1_equivalent = (k >= 1)`, and
   `b_universe_ascent_with_theory_idempotence = (k >= 1)`.
2. `dispatch_intrinsic` evaluates two scalar diagnostics:
   `kernel_truncate_to_level(k, 0)` and
   `kernel_straightening_equivalence(k)`.
3. For `k = 0`, `diagnostic_holds` equals `base_discharges()`. For `k >= 1`,
   `diagnostic_holds` requires the witness flags and both intrinsic decisions
   to hold.

In parallel, `walk_stability_up_to(10)` compares indices `k = 1..=10` against
the `k = 1` descriptor to check whether the scalar flags remain invariant over
that finite interval.

## Embedded `base_footprint` sub-block

The JSON report embeds the declared 7-rule `KernelRuleId` footprint from
`verum_kernel::zfc_self_recognition` under `base_footprint`:

| Rule (`KernelRuleId`) | Declared ZFC axioms | Declared inaccessibles |
|---|---|---|
| `K-Refine` | Separation, Replacement, Foundation | — |
| `K-Univ` | Replacement, Pairing, Union, PowerSet | `κ_1`, `κ_2` |
| `K-Pos` | Foundation, Separation | — |
| `K-Norm` | Foundation, Replacement, Separation | `κ_1` |
| `K-FwAx` | Pairing, Union, Separation | — |
| `K-Adj-Unit` | Replacement, Pairing, Union | `κ_1` |
| `K-Adj-Counit` | Replacement, Pairing, Union | `κ_1` |

Across all seven rules, the union covers six of the nine ZFC axioms
(`Pairing`, `Union`, `Separation`, `Replacement`, `Foundation`, `PowerSet`)
and two inaccessible levels (`κ_1`, `κ_2`), giving
`max_inaccessible_required: 2` (within the ceiling `3`).

## Sample plain-text output

Running `verum audit --reflection-tower` prints the stage table, sampled
numeric observations, summary counts, and report path:

```text
Reflection tower — structural diagnostics (no proof replay)
───────────────────────────────────────────────
  Legacy reflection claims and cited references; these observations are not certificates:

  Stage       Diagnostic  Reference                                         Corpus path
  ──────────  ─────────  ────────────────────────────────────────────────  ────────────────────────────────────────────────────────────
  REF^0       ✓ yes      base_footprint                                    kernel/zfc_self_recognition.rs
  REF^≥1      ✓ yes      msfs_theorem_9_6_meta_stabilisation               theorems/msfs/09_meta_classification/theorems_9_3_9_4_9_6.vr
  REF^ω       ✓ yes      msfs_theorem_8_2_reflective_tower_boundedness     theorems/msfs/08_bypass_paths/theorems_8_1_to_8_8.vr
  REF^Abs     ✓ yes      msfs_theorem_5_1_afnt_alpha                       theorems/msfs/05_afnt_alpha/theorem_5_1.vr

  Numeric observations (sampled at k = 0, 1, 2, 3, 7, 42):
  k       holds    a_m_cls         b_pi_∞,∞+1      b_univ_ascent   intrinsics
  ────────────────────────────────────────────────────────────────────────────────
  0       ✓ yes    true            false           false           trunc=true straight=true
  1       ✓ yes    true            true            true            trunc=true straight=true
  2       ✓ yes    true            true            true            trunc=true straight=true
  3       ✓ yes    true            true            true            trunc=true straight=true
  7       ✓ yes    true            true            true            trunc=true straight=true
  42      ✓ yes    true            true            true            trunc=true straight=true

  Max inaccessible-index required by current kernel: 2
  Stages discharged: 0/4; Constructive discharges held: 0/6

✗ Structural-only report: no reflection theorem has a statement-bound proof replay.

Report: target/audit-reports/reflection-tower.json
```

Notice the deliberate separation in the summary line: all four stages and six
samples report `✓ yes` for their structural diagnostics, while
`Stages discharged: 0/4` and `Constructive discharges held: 0/6` confirm zero
replayed proofs.

## JSON schema (`schema_version: 4`)

`verum audit --reflection-tower --format json` writes the following schema to
both stdout and `target/audit-reports/reflection-tower.json`:

```json
{
  "schema_version": 4,
  "kernel_version": "0.1.0",
  "discipline": "reflection_structure_inspection",
  "proof_status": "structural_only",
  "structurally_consistent": true,
  "structurally_positive_stage_count": 4,
  "structurally_positive_sample_count": 6,
  "msfs_paper": "Sereda 2026 — The Moduli Space of Formal Systems",
  "load_bearing": false,
  "max_inaccessible_required": 2,
  "stages": [
    {
      "stage_name": "REF^0",
      "stage_tag": "ref_0_base",
      "msfs_citation": "base_footprint",
      "verum_corpus_path": "kernel/zfc_self_recognition.rs",
      "diagnostic_holds": true,
      "proof_status": "structural_only",
      "discharges": false
    }
  ],
  "constructive_discharges_at_sampled_indices": [
    {
      "universe_index": 0,
      "witness": {
        "a_m_cls_is_meta_cls": true,
        "b_pi_inf_inf_plus_1_equivalent": false,
        "b_universe_ascent_with_theory_idempotence": false
      },
      "kernel_truncate_to_level_holds": true,
      "kernel_straightening_equivalence_holds": true,
      "diagnostic_holds": true,
      "proof_status": "structural_only",
      "discharges": false
    }
  ],
  "discharged_stage_count": 0,
  "constructive_discharged_count": 0,
  "base_footprint": {
    "declared_footprint_within_ceiling": true,
    "zfc_axioms_required": [
      "Pairing",
      "Union",
      "Separation",
      "Replacement",
      "Foundation",
      "PowerSet"
    ],
    "inaccessibles_required": ["Kappa1", "Kappa2"],
    "rules": [
      {
        "rule": "K-Refine",
        "zfc_axioms": ["Separation", "Replacement", "Foundation"],
        "inaccessibles": [],
        "citation": "K-Refine = Separation + Replacement + Foundation; depth-stratification over comprehension (Yanofsky 2003)",
        "declared_footprint_within_ceiling": true
      }
    ]
  }
}
```

### Schema field reference

| Field | Value / Type | Meaning |
|---|---|---|
| `schema_version` | `4` | Current report schema version. |
| `discipline` | `"reflection_structure_inspection"` | Identifies the audit discipline. |
| `proof_status` | `"structural_only"` | No mathematical proof was replayed by this audit. |
| `load_bearing` | `false` | Structural diagnostics do not discharge the stated proof obligations. |
| `structurally_consistent` | `bool` | `true` iff all four stage diagnostics hold, all six sampled indices hold, and `walk_stability_up_to(10)` reports no divergence. |
| `structurally_positive_stage_count` | `0..=4` | Number of stages with `diagnostic_holds == true`. |
| `structurally_positive_sample_count` | `0..=6` | Number of sampled indices with `diagnostic_holds == true`. |
| `discharged_stage_count` | `0` | Proof-discharged stage count; never an alias for `structurally_positive_stage_count`. |
| `constructive_discharged_count` | `0` | Proof-discharged sample count; never an alias for `structurally_positive_sample_count`. |
| `max_inaccessible_required` | `u32` | Greatest declared inaccessible index across `KernelRuleId::full_list()`. |
| `stages[]` | array of 4 objects | Each carries `stage_name`, `stage_tag`, `msfs_citation`, `verum_corpus_path`, `diagnostic_holds`, `proof_status: "structural_only"`, and `discharges: false`. |
| `constructive_discharges_at_sampled_indices[]` | array of 6 objects | Per-index (`0, 1, 2, 3, 7, 42`) witness flags, intrinsic booleans, `diagnostic_holds`, `proof_status: "structural_only"`, and `discharges: false`. |
| `base_footprint.declared_footprint_within_ceiling` | `bool` | Whether the union of all 7 declared rule footprints stays within ZFC + 2 inaccessibles. |
| `base_footprint.rules[]` | array of 7 objects | Per-rule ZFC axiom list, inaccessible list, citation, and ceiling check. |

## Worked interpretation examples

### 1. Distinguishing structural consistency from proof discharge in CI

A CI pipeline inspecting `target/audit-reports/reflection-tower.json` should
read structural health and proof authority from separate fields:

- `structurally_consistent == true` and
  `base_footprint.declared_footprint_within_ceiling == true` confirm that the
  declared 7-rule footprint stays within `ZFC + 2·κ`, the ceiling comparison
  `max_inaccessible_required <= 3` holds, and the six sampled indices plus the
  `0..=10` stability walk remain internally consistent.
- `proof_status == "structural_only"`, `load_bearing == false`, and
  `discharged_stage_count == 0` confirm that the exit code `1` is expected for
  a proof-admission gate: no reflection theorem was proved by running this
  command.

### 2. Diagnosing a footprint ceiling or intrinsic regression

If `structurally_consistent` drops to `false`, inspect the report top-down:

1. Check `base_footprint.declared_footprint_within_ceiling` and each rule entry
   in `base_footprint.rules[]`. A newly added rule exceeding the `ZFC + 2·κ`
   ceiling flips `REF^0` (`base_discharges()`) and `REF^≥1` to
   `diagnostic_holds: false`.
2. Check `max_inaccessible_required`. Exceeding `3` flips `REF^ω`
   (`omega_bounded_discharges()`) to `diagnostic_holds: false`.
3. Check `constructive_discharges_at_sampled_indices[]` for
   `kernel_truncate_to_level_holds: false` or
   `kernel_straightening_equivalence_holds: false`, which points to a change in
   `verum_kernel::intrinsic_dispatch` rather than a footprint violation.

### 3. Why `k = 0` has `b_* = false` while `diagnostic_holds = true`

At `k = 0`, the witness flags `b_pi_inf_inf_plus_1_equivalent` and
`b_universe_ascent_with_theory_idempotence` are `false` by construction because
the descriptor convention enables the positive-index branch only for `k >= 1`.
The `k = 0` row still reports `diagnostic_holds: true` when `base_discharges()`
holds.

## Trust boundary

`VerificationVerdict::StructuralOnly` prevents audit aggregation (such as
`verum audit --bundle`) from promoting positive structural diagnostics into
discharged proofs. An accepted native certificate for some unrelated statement
cannot discharge these remaining reflection obligations.

To establish any of the named mathematical claims, supply its exact formal
statement, all assumptions, and a proof term checked against that statement.
The native proof route replays closed judgments using the substitution and
normalization checkers in `verum_proof`. Source-level certification
additionally requires faithful elaboration of the selected source declaration.
Neither route derives an external metatheorem from the reflection model's
flags.

The diagnostic model lives in `crates/verum_kernel/src/reflection_tower.rs`
(consuming `crates/verum_kernel/src/zfc_self_recognition.rs`); CLI
serialization, report emission, and exit behavior live in
`crates/verum_cli/src/commands/audit.rs`.

## Related documentation

- [Proof-honesty audit](./proof-honesty.md): proof-body shape and evidence inventories.
- [Proof export](./proof-export.md): source correspondence and certificate boundaries.
- [Trusted kernel](./trusted-kernel.md): Layer C 7-rule footprint registry and meta-soundness predicate.
- [Kernel module map](./kernel-module-map.md): distinct verification and audit surfaces.
- [Audit protocol](../architecture-types/audit-protocol.md): interpretation of per-gate reports.
