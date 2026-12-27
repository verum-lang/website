---
sidebar_position: 9
title: "反射塔 —— 结构化诊断"
description: "使用 verum audit --reflection-tower 检查已声明的宇宙足迹与有限反射样本，而不将其误认为经过检查的数学证明。"
slug: "/zh/docs/verification/reflection-tower"
locale: "zh"
canonicalId: "verification/reflection-tower"
canonicalSha256: "24117f73cd4c686f"
---

# 反射塔 {#reflection-tower}

`verum audit --reflection-tower` 用于检查已声明的内核规则足迹、四个具名反射阶段描述符以及跨宇宙索引的有限标量样本。它**不会**回放一致性证明、元分类稳定性（meta-classification stabilisation）、基数界（cardinal bound）或空绝对层（empty absolute stratum）。即使所有观测到的结构化诊断均成立，其 `proof_status` 也始终为 `structural_only`，且 `load_bearing` 始终为 `false`。

:::caution{title="作为证明门控始终以非零状态退出"}
由于此项审计不会回放任何数学定理，`verum audit --reflection-tower` 在写入 `target/audit-reports/reflection-tower.json` 后会以退出码 `1` 退出。正面的结构化诊断结果无法将 `structural_only` 报告转化为通过的证明门控。
:::

这一区分决定了如何使用该报告：它可以暴露元数据漂移、足迹上限违规以及采样标量计算中的回归；但它无法从有限个索引确立全称定理，无法将文献引用变为证明，也无法绕过哥德尔不完备定理。

## 快速开始 {#quick-start}

对反射塔各阶段所追踪的有界不动点稳定性遍历进行建模：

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

## 命令调用 {#command-invocation}

```bash
# 人类可读的诊断表（同时写入 JSON 报告）
verum audit --reflection-tower

# 在 stdout 输出机器可读的 schema v4 JSON（同时写入 JSON 报告）
verum audit --reflection-tower --format json
```

两种模式都会将完整的 `schema_version: 4` JSON 载荷写入相对于项目清单目录的 `target/audit-reports/reflection-tower.json`，在 stdout 输出各自格式的报告，随后以非零状态退出并附带指向该报告路径的诊断信息。

## 四个阶段所描述的内容 {#what-the-four-stages-describe}

`verum_kernel::reflection_tower::ReflectionStage` 按规范顺序保留了四个具名阶段描述符，每个描述符均配有一个历史 `MsfsCitation` 标签及语料库路径：

| 构造子 | 阶段名称 | 阶段标签 | 引用标签 | 检查的结构化数据 | 未确立的内容 |
|---|---|---|---|---|---|
| `Base` | `REF^0` | `ref_0_base` | `base_footprint` | 声明的逐规则 ZFC 公理与不可达基数足迹（`kernel_meta_soundness_holds()`）。 | 内核规则可由这些假设推导得出或在语义上可靠。 |
| `StableUnderUniverseAscent` | `REF^≥1` | `ref_geq_1_stable` | `msfs_theorem_9_6_meta_stabilisation` | 复用基础足迹标志，并结合采样索引描述符（`k ∈ {0, 1, 2, 3, 7, 42}`）与有限稳定性遍历（`k ∈ 0..=10`）。 | 在所有宇宙索引处的稳定性，或底层理论之间的范畴等价性。 |
| `BoundedByOneInaccessible` | `REF^ω` | `ref_omega_bounded` | `msfs_theorem_8_2_reflective_tower_boundedness` | 将 7 规则注册表中的 `max_inaccessible_required()` 与配置上限（`<= 3`）进行比较。 | 整座反射塔的相对一致性定理。 |
| `AbsoluteBoundaryEmpty` | `REF^Abs` | `ref_abs_empty` | `msfs_theorem_5_1_afnt_alpha` | 记录模型的常量边界标志（`true`）及历史引用路径。 | 满足源陈述的数学对象不存在。 |

诸如 `ConstructiveMetaStabilisationWitness`、`ConstructiveDischarge` 以及包含 `discharge` 的字段等历史 API 名称仅为兼容既有消费方而保留。它们的布尔值是标量观测值，而非模型所命名命题的居留证明项（inhabitants）。权威的 `proof_status: "structural_only"` 与 `discharges: false` 字段会显式伴随于每个阶段和采样条目之中。

## 采样索引与有限稳定性遍历 {#sampled-indices-and-finite-stability-walk}

当 `build_tower_report()` 构造 `ReflectionTowerReport` 时，它会在六个可复现的宇宙索引上求值 `discharge_at_universe_index(k)`：`k ∈ {0, 1, 2, 3, 7, 42}`。

对于每个采样索引 `k`：

1. `synthesize_witness(k)` 构造一个 `ConstructiveMetaStabilisationWitness`，其中 `a_m_cls_is_meta_cls_holds = base_discharges()`、`b_pi_inf_inf_plus_1_equivalent = (k >= 1)`，以及 `b_universe_ascent_with_theory_idempotence = (k >= 1)`。
2. `dispatch_intrinsic` 求值两个标量诊断：`kernel_truncate_to_level(k, 0)` 与 `kernel_straightening_equivalence(k)`。
3. 当 `k = 0` 时，`diagnostic_holds` 等于 `base_discharges()`。当 `k >= 1` 时，`diagnostic_holds` 要求见证标志与两个内建函数判定均成立。

与此同时，`walk_stability_up_to(10)` 将索引 `k = 1..=10` 与 `k = 1` 描述符进行比较，以检查标量标志在该有限区间内是否保持不变。

## 内嵌 `base_footprint` 子块 {#embedded-basefootprint-sub-block}

JSON 报告在 `base_footprint` 下内嵌了来自 `verum_kernel::zfc_self_recognition` 的已声明 7 规则 `KernelRuleId` 足迹：

| 规则（`KernelRuleId`） | 声明的 ZFC 公理 | 声明的不可达基数 |
|---|---|---|
| `K-Refine` | Separation, Replacement, Foundation | — |
| `K-Univ` | Replacement, Pairing, Union, PowerSet | `κ_1`, `κ_2` |
| `K-Pos` | Foundation, Separation | — |
| `K-Norm` | Foundation, Replacement, Separation | `κ_1` |
| `K-FwAx` | Pairing, Union, Separation | — |
| `K-Adj-Unit` | Replacement, Pairing, Union | `κ_1` |
| `K-Adj-Counit` | Replacement, Pairing, Union | `κ_1` |

跨全部七条规则求并集后，共涵盖九条 ZFC 公理中的六条（`Pairing`、`Union`、`Separation`、`Replacement`、`Foundation`、`PowerSet`）及两个不可达层级（`κ_1`、`κ_2`），得出 `max_inaccessible_required: 2`（在上限 `3` 以内）。

## 纯文本输出示例 {#sample-plain-text-output}

运行 `verum audit --reflection-tower` 会打印阶段表、采样数值观测、汇总计数及报告路径：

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

注意汇总行中有意做出的分离：全部四个阶段和六个样本的结构化诊断都报告为 `✓ yes`，而 `Stages discharged: 0/4` 与 `Constructive discharges held: 0/6` 则确认零个证明被回放。

## JSON 模式（`schema_version: 4`） {#json-schema-schemaversion-4}

`verum audit --reflection-tower --format json` 会将以下 schema 同时输出至 stdout 与 `target/audit-reports/reflection-tower.json`：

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

### Schema 字段参考 {#schema-field-reference}

| 字段 | 值 / 类型 | 含义 |
|---|---|---|
| `schema_version` | `4` | 当前报告 schema 版本。 |
| `discipline` | `"reflection_structure_inspection"` | 标识该审计学科类别。 |
| `proof_status` | `"structural_only"` | 此审计未回放任何数学证明。 |
| `load_bearing` | `false` | 结构化诊断不能消解所陈述的证明义务。 |
| `structurally_consistent` | `bool` | 当且仅当全部四个阶段诊断成立、全部六个采样索引成立且 `walk_stability_up_to(10)` 未报告分歧时为 `true`。 |
| `structurally_positive_stage_count` | `0..=4` | `diagnostic_holds == true` 的阶段数量。 |
| `structurally_positive_sample_count` | `0..=6` | `diagnostic_holds == true` 的采样索引数量。 |
| `discharged_stage_count` | `0` | 证明已消解的阶段数；绝非 `structurally_positive_stage_count` 的别名。 |
| `constructive_discharged_count` | `0` | 证明已消解的样本数；绝非 `structurally_positive_sample_count` 的别名。 |
| `max_inaccessible_required` | `u32` | `KernelRuleId::full_list()` 中声明的最大不可达基数索引。 |
| `stages[]` | 4 个对象的数组 | 每项包含 `stage_name`、`stage_tag`、`msfs_citation`、`verum_corpus_path`、`diagnostic_holds`、`proof_status: "structural_only"` 与 `discharges: false`。 |
| `constructive_discharges_at_sampled_indices[]` | 6 个对象的数组 | 逐索引（`0, 1, 2, 3, 7, 42`）见证标志、内建函数布尔值、`diagnostic_holds`、`proof_status: "structural_only"` 与 `discharges: false`。 |
| `base_footprint.declared_footprint_within_ceiling` | `bool` | 全部 7 条已声明规则足迹的并集是否仍处于 ZFC + 2 个不可达基数上限之内。 |
| `base_footprint.rules[]` | 7 个对象的数组 | 逐规则 ZFC 公理列表、不可达基数列表、引用信息及上限检查结果。 |

## 判读实战示例 {#worked-interpretation-examples}

### 1. 在 CI 中区分结构一致性与证明消解 {#1-distinguishing-structural-consistency-from-proof-discharge-in-ci}

检查 `target/audit-reports/reflection-tower.json` 的 CI 流水线应当从不同字段分别读取结构健康度与证明权威性：

- `structurally_consistent == true` 且 `base_footprint.declared_footprint_within_ceiling == true` 确认已声明的 7 规则足迹保持在 `ZFC + 2·κ` 之内、`max_inaccessible_required <= 3` 的上限比较成立，且六个采样索引与 `0..=10` 稳定性遍历保持内部一致。
- `proof_status == "structural_only"`、`load_bearing == false` 与 `discharged_stage_count == 0` 确认退出码 `1` 对于证明准入门控而言符合预期：运行该命令并未证明任何反射定理。

### 2. 诊断足迹上限违规或内建函数回归 {#2-diagnosing-a-footprint-ceiling-or-intrinsic-regression}

如果 `structurally_consistent` 变为 `false`，请自顶向下排查报告：

1. 检查 `base_footprint.declared_footprint_within_ceiling` 与 `base_footprint.rules[]` 中的每个规则条目。若新增规则超出了 `ZFC + 2·κ` 上限，会将 `REF^0`（`base_discharges()`）和 `REF^≥1` 翻转为 `diagnostic_holds: false`。
2. 检查 `max_inaccessible_required`。若超过 `3`，会将 `REF^ω`（`omega_bounded_discharges()`）翻转为 `diagnostic_holds: false`。
3. 检查 `constructive_discharges_at_sampled_indices[]` 中是否出现 `kernel_truncate_to_level_holds: false` 或 `kernel_straightening_equivalence_holds: false`，这指向 `verum_kernel::intrinsic_dispatch` 的变更而非足迹违规。

### 3. 为何 `k = 0` 时 `b_* = false` 而 `diagnostic_holds = true` {#3-why-k-0-has-b-false-while-diagnosticholds-true}

当 `k = 0` 时，见证标志 `b_pi_inf_inf_plus_1_equivalent` 与 `b_universe_ascent_with_theory_idempotence` 按构造即为 `false`，因为描述符约定仅针对 `k >= 1` 启用正索引分支。只要 `base_discharges()` 成立，`k = 0` 这一行仍报告 `diagnostic_holds: true`。

## 信任边界 {#trust-boundary}

`VerificationVerdict::StructuralOnly` 可防止审计聚合（例如 `verum audit --bundle`）将正面结构化诊断提升为已消解的证明。针对某条无关陈述已被接受的原生证书，无法消解这里剩余的反射义务。

要确立其中任意具名数学命题，必须提供其精确的形式化陈述、全部假设，以及对照该陈述检查通过的证明项。原生证明路径使用 `verum_proof` 中的替换与正规化检查器来回放封闭判断。源码级认证还需要对选定的源声明进行忠实繁饰。两条路径都不会从反射模型的标志中推导出外部元定理。

该诊断模型位于 `crates/verum_kernel/src/reflection_tower.rs`（消费 `crates/verum_kernel/src/zfc_self_recognition.rs`）；CLI 序列化、报告输出与退出行为位于 `crates/verum_cli/src/commands/audit.rs`。

## 相关文档 {#related-documentation}

- [证明诚实性审计](./proof-honesty.md)：证明体形态与证据清单。
- [证明导出](./proof-export.md)：源码对应关系与证书边界。
- [可信内核](./trusted-kernel.md)：C 层 7 规则足迹注册表与元可靠性谓词。
- [内核模块映射](./kernel-module-map.md)：各类验证与审计接口的区分。
- [审计协议](../architecture-types/audit-protocol.md)：各门控报告的解释方式。
