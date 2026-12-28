---
sidebar_position: 11
title: "反事实推理引擎"
description: "针对架构 Shape 的非破坏性“假设分析（what if?）”推理——在 11 项基线指标与四种关系型 InvariantStatus 判定上比较基准决策与替代决策。"
slug: "/zh/docs/architecture-types/counterfactual"
locale: "zh"
canonicalId: "architecture-types/counterfactual"
canonicalSha256: "9c4d0d87a716ad1c"
---

# 反事实推理引擎 {#counterfactual-reasoning-engine}

ATS-V 内置了一套**非破坏性反事实求值器**——这是一种推理引擎，无需修改任何源代码、无需切换实现，也无需干扰正在运行的构建，即可在基准决策与替代决策下分别评估一个 cog 的架构形态（Shape）。

两项决策均保持为纯数据（内核侧为 `Shape`，Verum 侧为 `ModuleShape`）。该引擎在 `crates/verum_kernel/src/arch_counterfactual.rs` 中实现，在 `core/architecture/counterfactual.vr` 中镜像，并由审计门控 `verum audit --counterfactual` 执行；该门控会将结果写入 `target/audit-reports/counterfactual.json`。

本页阐述该引擎的四分支判定、其规范命题与指标目录、`CounterfactualReport` 模式、空不变量集的可靠性契约以及默认审计测试集。

## 1. 动机用例 {#1-the-motivating-use-cases}

该引擎回答三个具体的架构问题。

### 1.1 *“这个不变量是否脆弱？”* {#1-1-is-this-invariant-fragile}

一个 cog 在 `CounterfactualPair` 中声明稳定性不变量——例如，当从一项后端决策（`use_pgsql`）切换到另一项替代决策（`use_sqlite`）时，其基础保持不变（`FoundationStable`）且其对外暴露的能力保持完整（`PublicApiUnchanged`）。

引擎会在 `(base_shape, alt_shape)` 上对每一条已声明的 `ArchProposition` 求值，将每项结果归类为四个 `InvariantStatus` 分支之一，并报告 `overall_stable` 是否成立。

### 1.2 *“在替代决策下哪些指标会发生变化？”* {#1-2-what-metrics-shift-under-an-alternative-decision}

在决定进行存储、网络或框架变更之前，工程师构造替代形态，并在 11 项基线 `ArchMetric` 目录上将其与基准形态进行对比。引擎在两个形态上投影每项指标，标记所有 `diverges: true` 的条目，并统计 `diverging_metric_count`，全程无需实例化任何一种实现。

### 1.3 *“反事实求值器本身是否保持活性？”* {#1-3-does-the-counterfactual-evaluator-itself-stay-live}

持怀疑态度的评审者可能会追问：反事实门控是否可能静默地将不同判定坍缩进同一个通过分支？`verum audit --counterfactual` 门控运行一个包含五项条目的可靠性测试集，覆盖全部四个 `InvariantStatus` 分支（`HoldsBoth`、`HoldsBaseOnly`、`HoldsAltOnly`、`HoldsNeither`）。一旦内核引擎中的分支路由发生漂移，至少有一项条目将无法通过其锚定校验，门控随之以非零状态退出。

## 2. 四分支判定 {#2-the-four-arm-verdict}

对于在 `(base_shape, alt_shape)` 上求值的每一条稳定性不变量，引擎都会输出四个 `InvariantStatus` 变体之一：

| 判定 | 诊断标签 | 含义 |
|---|---|---|
| **`HoldsBoth`** | `holds_both` | 命题在基准形态和替代形态下均成立。这是满足反事实稳定性（`is_stable() == true`）的**唯一**分支。 |
| **`HoldsBaseOnly`** | `holds_base_only` | 命题仅在基准形态下成立，而在替代形态下被破坏——该架构在此切换下是脆弱的。 |
| **`HoldsAltOnly`** | `holds_alt_only` | 命题仅在替代形态下成立，而在基准形态下不成立——切换将引入该性质，因此它依赖于具体决策而非稳定的。 |
| **`HoldsNeither`** | `holds_neither` | 命题在两种形态下均失败，或者关系型不变量（`FoundationStable` / `PublicApiUnchanged`）在基准与替代形态之间发生分歧。 |

```verum
public type InvariantStatus is
    | HoldsBoth
    | HoldsBaseOnly
    | HoldsAltOnly
    | HoldsNeither;
```

稳定性严格是关系型的：`overall_stable` 为 `true` 当且仅当 `invariant_evaluations` 非空且**每一项**条目都求值为 `HoldsBoth`。`core/architecture/counterfactual.vr` 中的可靠性锚定 `invariant_status_uniqueness_pin()`（与 `crates/verum_kernel/src/arch_counterfactual.rs` 中的 `architectural_pin_only_holds_both_is_stable` 镜像）强制保证 `HoldsBoth` 是唯一的稳定分支。

## 3. 原语类型 —— `ArchProposition` 与 `ArchMetric` {#3-primitive-types-archproposition-and-archmetric}

引擎基于两个规范枚举以及来自 `core.architecture.mtac`（`crates/verum_kernel/src/arch_mtac.rs`）的 `CounterfactualPair` 输入记录运作：

```verum
public type CounterfactualPair is {
    name: Text,
    base: Decision,
    alternative: Decision,
    stability_invariants: List<ArchProposition>,
};
```

### 3.1 `ArchProposition` —— 符号化不变量 {#3-1-archproposition-symbolic-invariants}

`ArchProposition`（声明于 `core/architecture/mtac.vr` 与 `crates/verum_kernel/src/arch_mtac.rs`）包含四个规范变体：

```verum
public type ArchProposition is
    | HasCapability(Text)
    | FoundationStable
    | PublicApiUnchanged
    | CustomProposition(Text);
```

- **`HasCapability(capability_tag)`**（标签 `"has_capability"`，内核侧 `HasCapability { capability_tag }`）：检查 `shape.exposes` 或 `shape.requires` 中是否存在任意能力通过 `capability_tag(c)` / `c.tag()` 与 `capability_tag` 匹配。该命题在两个形态上分别独立求值，因此可能产生全部四种 `InvariantStatus` 分支。
- **`FoundationStable`**（标签 `"foundation_stable"`）：跨越决策对的关系型检查——当 `base_shape.foundation == alt_shape.foundation` 时为 `HoldsBoth`，否则为 `HoldsNeither`。
- **`PublicApiUnchanged`**（标签 `"public_api_unchanged"`）：跨越决策对的关系型检查——当 `base_shape.exposes == alt_shape.exposes` 时为 `HoldsBoth`，否则为 `HoldsNeither`。
- **`CustomProposition(description)`**（标签 `"custom"`，内核侧 `Custom { name }`）：无内置内核求值器的扩展分支；`proposition_holds` 保守地返回 `false`（`HoldsNeither`）。

### 3.2 `ArchMetric` —— 定量基线 {#3-2-archmetric-quantitative-baseline}

`ArchMetric` 将来自 `Shape` / `ModuleShape` 的数值或分类度量投影为 `MetricValue`（Verum 侧为 `IntegerMetric(Int)` / `FloatMetric(Float)` / `CategoricalMetric(Text)` / `UnknownMetric`；内核侧为 `Integer(i64)` / `Float(f64)` / `Categorical(String)` / `Unknown`）。

当调用方向 `evaluate_counterfactual` 传入空指标切片时，引擎自动运行规范的 **11 项指标基线**（`ArchMetric::baseline_set()`）：

| 变体 | 诊断标签 | 从 `Shape` / `ModuleShape` 投影 |
|---|---|---|
| `ExposedCapabilityCount` | `exposed_capability_count` | `shape.exposes.len()` |
| `RequiredCapabilityCount` | `required_capability_count` | `shape.requires.len()` |
| `ReadCapabilityCount` | `read_capability_count` | `exposes` + `requires` 中的 `Capability.Read` 条目数 |
| `WriteCapabilityCount` | `write_capability_count` | `exposes` + `requires` 中的 `Capability.Write` 条目数 |
| `NetworkCapabilityCount` | `network_capability_count` | `exposes` + `requires` 中的 `Capability.Network` 条目数 |
| `BoundaryInvariantCount` | `boundary_invariant_count` | `shape.preserves.len()` |
| `CompositionDegree` | `composition_degree` | `shape.composes_with.len()` |
| `LinearResourceCount` | `linear_resource_count` | `shape.consumes.len()` |
| `StratumOrdinal` | `stratum_ordinal` | `LFnd = 0`、`LCls = 1`、`LClsTop = 2`、`LAbs = 3` |
| `CveCompleteness` | `cve_completeness` | `shape.cve_closure.closure_degree()`（`0..=3`） |
| `StrictModeFlag` | `strict_mode_flag` | 当 `shape.strict` 为 `true` 时为 `1`，否则为 `0` |

第十二个可扩展变体 `CustomMetric(Text)`（内核侧 `Custom { name }`，标签 `"custom"`）投影为 `UnknownMetric` / `MetricValue::Unknown`，作为自托管分析的扩展挂钩。

每条 `MetricComparison` 使用 `MetricValue::equivalent` 比较 `base` 与 `alt`，并将 `diverges` 设为 `!base.equivalent(&alt)`。

## 4. `CounterfactualReport` 模式 {#4-the-counterfactualreport-schema}

每次调用 `evaluate_counterfactual` 都会返回一份 `CounterfactualReport`（定义于 `core/architecture/counterfactual.vr` 与 `crates/verum_kernel/src/arch_counterfactual.rs`）：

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

按 `schema_version: 1` 序列化时，`CounterfactualReport` 的 JSON 布局如下所示（此处将一个未标注能力的形态与一个暴露了 `Capability.Read(ResourceTag.Logger)` 的形态进行对比）：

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

CLI 命令 `verum audit --counterfactual` 会向 `target/audit-reports/counterfactual.json` 写入一个外层报告信封，其中包含 `schema_version: 1`、`kernel_version`、`discipline: "ats_v_counterfactual_reasoning"`、`load_bearing`、`baseline_metric_count: 11`、`battery_size: 5` 以及 `entries`（每个测试集用例对应一个对象，包含 `entry`、`pair_name`、`base_decision`、`alt_decision`、`expected_status`、`observed_statuses`、`diverging_metric_count`、`overall_stable`、`metric_comparisons`、`invariant_evaluations`、`pin_ok` 与 `schema_version`）。

## 5. 空不变量处理 {#5-empty-invariant-handling}

当 `pair.stability_invariants` 为空时，引擎会将 **`overall_stable`** 设为 **`false`** 且 `invariant_evaluations: []`——拒绝在缺乏证据的情况下凭空合成正向的稳定性判定。

两侧均强制执行该契约：

- 内核侧（`crates/verum_kernel/src/arch_counterfactual.rs`）：`overall_stable = !invariant_evaluations.is_empty() && invariant_evaluations.iter().all(|e| e.status.is_stable())`，由 `report_no_invariants_is_unstable_by_default` 锚定。
- Verum 侧（`core/architecture/counterfactual.vr`）：当 `r.invariant_evaluations.len() == 0` 时，`report_overall_stable_predicate(&report)` 返回 `false`，由 `empty_invariants_unstable_pin()` 锚定。
- 反模式目录：提交 `stability_invariants` 列表为空的 `CounterfactualPair` 将触发 [`AP-028 CounterfactualBrittleness`](./anti-patterns/mtac.md#ap-028)。

## 6. 五项默认测试集 {#6-the-five-entry-default-battery}

`verum audit --counterfactual`（`crates/verum_cli/src/commands/audit.rs`）针对 11 项基线指标（`ArchMetric::baseline_set()`）运行一个由五项合成用例组成的测试集，以锚定每一个 `InvariantStatus` 分支：

| # | 测试集条目 | `pair_name` | 不变量 | 预期状态 |
|---|---|---|---|---|
| 1 | `identity_holds_both` | `self_eq_self` | `FoundationStable`、`PublicApiUnchanged`（base == alt） | `holds_both`（`HoldsBoth`） |
| 2 | `foundation_drift_holds_neither` | `drift` | `FoundationStable`（`ZfcTwoInacc` 对 `Hott`） | `holds_neither`（`HoldsNeither`） |
| 3 | `api_change_holds_neither` | `api_breaks` | `PublicApiUnchanged`（空 `exposes` 对 `Read(Logger)`） | `holds_neither`（`HoldsNeither`） |
| 4 | `capability_holds_alt_only` | `cap_alt_only` | `HasCapability("read")`（空对 `Read(Logger)`） | `holds_alt_only`（`HoldsAltOnly`） |
| 5 | `capability_holds_base_only` | `cap_base_only` | `HasCapability("read")`（`Read(Logger)` 对空） | `holds_base_only`（`HoldsBaseOnly`） |

全部四个 `InvariantStatus` 分支均得到演练。每个条目都校验引擎观测到的状态与 `expected_status` 一致（`pin_ok: true`）；仅当测试集中的每一项均通过锚定校验时，`load_bearing` 才为 `true`。

## 7. 阅读 `HoldsBaseOnly` 报告 {#7-reading-a-holdsbaseonly-report}

`HoldsBaseOnly`（及其对称项 `HoldsAltOnly`）表明某项架构属性依赖于所选择的决策：

1. 检查 `CounterfactualReport` 中的 `invariant_evaluations`，查看是哪条 `ArchProposition` 返回了 `HoldsBaseOnly` 或 `HoldsAltOnly`（从而导致 `overall_stable` 为 `false`）。
2. 检查 `metric_comparisons` 中 `diverges: true` 的条目以及 `diverging_metric_count`，准确找出在 `base_decision` 与 `alt_decision` 之间发生了变化的能力计数、边界不变量数、组合度、层级、CVE 闭合度或严格模式标志。
3. 判断这种依赖是否是有意为之：
   - **有意为之**——该能力或 API 表层确实专属于某一分支；请在架构记录中显式保留该决策。
   - **无意引入**——对齐替代形态（或收窄对外暴露/依赖的能力表层）并重新求值，直到每一条声明的稳定性不变量均报告为 `HoldsBoth`。

## 8. 自定义反事实场景 {#8-custom-counterfactual-scenarios}

`verum audit --counterfactual` 执行内置的五项可靠性测试集；它不从 `verum.toml` 加载自定义场景表。自定义反事实比较需通过编程方式调用内核引擎构造，或使用 Verum 侧的数据镜像加以表示：

- **单一决策对（内核侧）：** `verum_kernel::arch_counterfactual::evaluate_counterfactual(&pair, &base_shape, &alt_shape, &metrics)`——为 `metrics` 传入 `&[]` 时自动求值全部 11 项基线指标。
- **多替代方案批处理（内核侧）：** `verum_kernel::arch_counterfactual::evaluate_counterfactual_set(pair_name, base_decision_name, &base_shape, &alternatives, &invariants, &metrics)`——将一个基准形态与一组 `(alt_name, alt_shape)` 对进行比较，为每个替代方案返回一份 `CounterfactualReport`，其 `pair_name` 格式为 `"{pair_name}::{alt_name}"`。
- **Verum 侧分析表层：** `core.architecture.counterfactual` 暴露了 `ArchMetric`、`MetricValue`、`InvariantStatus`、`MetricComparison`、`InvariantEvaluation`、`CounterfactualReport`、纯数据谓词（`report_overall_stable_predicate`、`report_diverging_metric_count_predicate`），以及 `@kernel_discharge("kernel_arch_counterfactual_engine")` 桥接公理 `kernel_arch_counterfactual_engine`。

## 9. 分发表 —— 不变量谓词 {#9-the-dispatch-table-invariant-predicates}

`crates/verum_kernel/src/arch_counterfactual.rs` 中的不变量求值在 `evaluate_invariant` 中针对四个 `ArchProposition` 变体进行静态分派（单形态谓词由 `proposition_holds` 支撑）：

| `ArchProposition` 变体 | `evaluate_invariant` 中的求值规则 | 可能的 `InvariantStatus` 结果 |
|---|---|---|
| `FoundationStable` | `base_shape.foundation == alt_shape.foundation` | 相等为 `HoldsBoth`，不等为 `HoldsNeither` |
| `PublicApiUnchanged` | `base_shape.exposes == alt_shape.exposes` | 相等为 `HoldsBoth`，不等为 `HoldsNeither` |
| `HasCapability(tag)` | `proposition_holds` 在两个形态上分别检查 `exposes ∪ requires` 是否存在 `c.tag() == tag` | 全部四个分支（`HoldsBoth`、`HoldsBaseOnly`、`HoldsAltOnly`、`HoldsNeither`） |
| `CustomProposition(_)` | 无内置求值器（`proposition_holds` 在两种形态上均返回 `false`） | `HoldsNeither` |

在 Verum 侧，`core/architecture/counterfactual.vr` 提供了配套的纯数据标签与可靠性辅助函数；其中七个由 `crates/verum_kernel/tests/k_arch_v_alignment.rs` 中的 `pin_counterfactual_helpers_present` 直接锚定：

- `arch_metric_tag`、`metric_value_tag`、`invariant_status_tag`
- `invariant_status_is_stable`、`report_overall_stable_predicate`
- `invariant_status_uniqueness_pin`、`empty_invariants_unstable_pin`

（`report_diverging_metric_count_predicate` 同样与这七个已锚定辅助函数一同定义在 `core/architecture/counterfactual.vr` 中。）

## 10. 交叉引用 {#10-cross-references}

- [反模式概览](./anti-patterns/overview.md) —— 完整的 46 条模式目录，包含 `AP-028 CounterfactualBrittleness`。
- [伴随（Adjunctions）](./adjunctions.md) —— 配套分析器，用于对可逆架构重构（`F ⊣ G`）进行分类。
- [MTAC](./mtac.md) —— 定义 `CounterfactualPair`、`Decision` 与 `ArchProposition` 的模态-时序词汇表。
- [审计协议](./audit-protocol.md) —— 门控运行器及 `verum audit --counterfactual` 集成。
- [验证 → 可靠性门控](../verification/soundness-gates.md) —— 跨审计门控的谓词级形式化定义。
