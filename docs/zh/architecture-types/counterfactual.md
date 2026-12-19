---
sidebar_position: 11
title: "反事实推理引擎"
description: "针对架构 Shape 的非破坏性“假设分析（what if?）”推理——移除一项原语、更改一个基础、降级一个生命周期，观察哪些不变量在两种场景下依然成立。"
slug: "/zh/docs/architecture-types/counterfactual"
locale: "zh"
canonicalId: "architecture-types/counterfactual"
canonicalSha256: "ea7e2bebe345c0f6"
---

# 反事实推理引擎 {#counterfactual-reasoning-engine}

ATS-V 内置了一个**非破坏性反事实求值器**——这是一种推理引擎，无需修改任何源代码、无需重新编译项目，也无需干扰正在运行的审计，即可回答*“如果我们更改某一项架构原语，该项目的各项不变量会发生什么变化？”*。

该引擎是审计流水线（`verum audit --counterfactual`）的一部分，并生成适合归档至审计编年史（audit chronicle）的结构化报告。这些报告直接驱动设计决策：*这个不变量是否脆弱？放宽某项 Foundation 约束是否会破坏我们的可靠性叙事？将某个 `[H]` 假说提升为 `[T]` 定理是否会稳定我们的导入图？*

本页阐述该引擎的原语、其处理的反事实类型以及报告的阅读方式。

## 1. 动机用例 {#1-the-motivating-use-cases}

该引擎主要回答以下三个具体问题。

### 1.1 *“这个不变量是否脆弱？”* {#1-1-is-this-invariant-fragile}

一个项目声明了某条不变量——例如，“任何位于 `Tier.Aot` 的 cog 不得导入位于 `Tier.Interp` 的 cog”。当前该不变量成立。工程师希望知道：*如果通过引入一个新的分层桥接（tier-bridge）来放宽约束，该不变量在放宽后的场景下是否依然成立？*

引擎会在基准场景和反事实场景下分别对该不变量求值，对其结果进行分类并报告。

### 1.2 *“如果我们移除一项原语会怎样？”* {#1-2-what-if-we-dropped-a-primitive}

Verum 项目正在考虑退役一项已弃用的原语——比如旧版 `Lifecycle.Plan` 变体。在移除它之前，工程师希望了解：*当前有哪些不变量是依赖 `Plan` 的存在才得以成立的？移除它是否会导致下游回归？*

引擎会模拟一个不存在 `Plan` 的项目状态，重新求值每一条不变量，并报告差异（delta）。

### 1.3 *“审计是否非空泛（non-vacuous）？”* {#1-3-is-the-audit-non-vacuous}

持怀疑态度的评审者可能会追问：*审计在 32 个反模式中报告了 31 个为 `ok`——但这些 `ok` 判定究竟反映了实质检查，还是仅是重言式（tautological）的空过？*

引擎会构造旨在*违反*每一项反模式的反事实场景，并确认审计确实报告了相应的违规。重言式空过的审计会将所有反事实都报告为仍旧通过；而实质性的审计则会准确报告每一项违规。这就是审计的*活性锚定测试（liveness pin）*。

## 2. 四分支判定 {#2-the-four-arm-verdict}

对于每一次反事实求值，引擎都会给出四种判定之一：

| 判定 | 含义 |
|---------|---------|
| **HoldsBoth** | 不变量在基准场景和反事实场景下均成立。✓ —— 该不变量是*稳定的*。 |
| **HoldsBaseOnly** | 不变量在基准场景下成立，但在反事实场景下破坏。✗ —— 该不变量是*脆弱的*（依赖于未被更改的原语）。 |
| **HoldsVarOnly** | 不变量在反事实场景下成立，但在基准场景下不成立。⚠ —— 该不变量属于*尚未实现的改进*；该变更会*修复*某个问题。 |
| **HoldsNeither** | 不变量在两种场景下均失败。✗✗ —— 该不变量*根本上不稳定*；项目的声明是错误的。 |

一个*稳定的*项目，其所有反事实报告均应为 `HoldsBoth`。存在 `HoldsBaseOnly` 结果的项目则包含脆弱的不变量；工程师需逐一审视每条脆弱的不变量，判断这种依赖是有意为之（例如，“是的，该不变量要求 Tier.Aot——这本就是设计的一部分”）还是无意耦合（应重构以消除该依赖）。

## 3. 原语类型 —— `ArchProposition` 与 `ArchMetric` {#3-primitive-types-archproposition-and-archmetric}

引擎在两个层面上工作：

### 3.1 `ArchProposition` —— 符号化不变量 {#3-1-archproposition-symbolic-invariants}

`ArchProposition` 是架构不变量的符号化表示。标准测试集涵盖如下命题：

- “每个具有 `[T]` 生命周期的 cog 仅与 `[T]/[D]/[C]` cog 组合”（生命周期回归）。
- “任何 cog 不得在没有桥接的情况下跨基础导入”（基础漂移）。
- “每条框架公理均已枚举”（公理清单完备性）。
- “每个代码生成遍（codegen pass）均已消除或具有已发布的 IOU”（代码生成证明）。

命题针对项目状态求值——即所有带注解 cog 的 `Shape` 之并集加上跨 cog 图。

### 3.2 `ArchMetric` —— 定量基线 {#3-2-archmetric-quantitative-baseline}

`ArchMetric` 是针对每个项目的数值基线。默认测试集包含 11 项指标：

| 指标 | 统计内容 |
|--------|----------------|
| `total_annotated_cogs` | 带有 `@arch_module(...)` 的 cog 数量 |
| `theorem_cogs` | 带有 `Lifecycle.Theorem(...)` 的 cog 数量 |
| `definition_cogs` | 带有 `Lifecycle.Definition` 的 cog 数量 |
| `conditional_cogs` | 带有 `Lifecycle.Conditional(...)` 的 cog 数量 |
| `postulate_cogs` | 带有 `Lifecycle.Postulate(...)` 的 cog 数量 |
| `hypothesis_cogs` | 带有 `Lifecycle.Hypothesis(...)` 的 cog 数量 |
| `interpretation_cogs` | 带有 `Lifecycle.Interpretation(...)` 的 cog 数量 |
| `framework_axioms` | 不同的 `@framework(...)` 标记数量 |
| `composes_with_edges` | 组合图中的总边数 |
| `cross_foundation_edges` | 跨越不兼容 Foundation 的边数 |
| `boundary_invariant_count` | 不同的 `BoundaryInvariant` 声明数量 |

在反事实场景下，这些指标以*差值（delta）*形式呈现：报告会显示有多少个 cog 改变了生命周期、新增或移除了多少条边、引入了多少条框架公理。

## 4. `CounterfactualReport` 模式 {#4-the-counterfactualreport-schema}

每次求值都会生成一份 `CounterfactualReport`：

```json
{
  "schema_version": 1,
  "verum_version": "0.x.y",
  "generated_at": "2026-05-02T15:30:00Z",
  "scenario": {
    "base":          { "name": "current", "primitives_dropped": [], "primitives_added": [] },
    "counterfactual":{ "name": "without-Plan", "primitives_dropped": ["Lifecycle.Plan"] }
  },
  "propositions": [
    {
      "proposition": "lifecycle_regression_zero",
      "verdict": "HoldsBoth",
      "base_witness":         { "regressions": 0 },
      "counterfactual_witness":{ "regressions": 0 }
    },
    {
      "proposition": "no_legacy_plan_in_strict",
      "verdict": "HoldsBaseOnly",
      "base_witness":         { "violations": 0, "reason": "Plan exists" },
      "counterfactual_witness":{ "violations": 4, "offending_cogs": [...] }
    }
  ],
  "metrics": [
    {
      "metric": "total_annotated_cogs",
      "base":           267,
      "counterfactual": 263,
      "delta":          -4
    }
  ]
}
```

模式版本 1（Schema version 1）为当前模式；未来的模式版本将保持向前兼容。

## 5. 空不变量集处理 {#5-empty-invariant-handling}

一个微妙的正确性问题：*当不变量集合为空时，引擎应当报告什么？* 默认策略是**“空不变量集 → 默认判定为不稳定”**。空的不变量集合表明工程师忘记指定期望保持为真的性质；此时报告 `HoldsBoth` 将是空泛无意义的。

该默认策略在报告中体现为 `HoldsNeither` —— 两种场景均未能通过空不变量检查。修复方式是：显式声明不变量。该默认行为可防止静默重言式通过。

## 6. 五项默认测试集 {#6-the-five-entry-default-battery}

默认的 `--counterfactual` 调用会运行一个包含五项内容的测试集，旨在覆盖 `InvariantStatus` 的每一个分支：

| # | 测试集名称 | 设计判定 |
|---|--------------|------------------|
| 1 | `lifecycle_regression_zero_base` | `HoldsBoth`（✓） |
| 2 | `legacy_plan_removal` | `HoldsBaseOnly`（脆弱） |
| 3 | `tier_bridge_introduction` | `HoldsVarOnly`（改进） |
| 4 | `empty_invariant_pin` | `HoldsNeither`（哨兵） |
| 5 | `foundation_drift_recovery` | 桥接后为 `HoldsBoth` |

每一个判定分支都得到了演练。若引擎中的漏洞将两个分支混为一谈，该漏洞会立即暴露，因为至少有一项的判定将会发生变化。

## 7. 阅读 `HoldsBaseOnly` 报告 {#7-reading-a-holdsbaseonly-report}

`HoldsBaseOnly` 是信息量最丰富的分支——它指出了脆弱的不变量。典型工作流如下：

1. 工程师运行 `verum audit --counterfactual`，注意到存在 `HoldsBaseOnly` 条目。
2. 该条目的 `counterfactual_witness` 列出了在反事实场景下会失败的 cog / 边。
3. 工程师自问：*这种依赖是有意为之的吗？*
   - **是** —— 该不变量在架构上绑定于未被更改的原语。请在命题的注解中记录该依赖。
   - **否** —— 进行重构以消除该依赖，然后重新运行。
4. 重新运行后，该条目现在报告为 `HoldsBoth`。

这一纪律将“我们希望架构是稳定的”转化为“我们拥有每一处脆弱性的明确报告，并记录了哪些脆弱性是有意设计的”。

## 8. 自定义反事实场景 {#8-custom-counterfactual-scenarios}

默认测试集并非穷尽无遗。自定义场景可在 `verum.toml` 中声明：

```toml
[ats_v.counterfactual.scenarios.demote-research]
description = "如果研究型 cog 失去 [T] 状态会怎样？"
primitives_dropped = []
primitives_modified = [
    { cog = "research.*", lifecycle = "Lifecycle.Hypothesis(Medium)" }
]
invariants = [
    "no_research_cited_from_production",
    "production_audit_remains_load_bearing"
]
```

自定义场景会与默认测试集一同运行。合并后的报告将作为单一捆绑包（bundle）归档。

## 9. 分发表 —— 不变量谓词 {#9-the-dispatch-table-invariant-predicates}

引擎求值的每一个命题都注册在一张**分发表**中——即从命题名称到谓词函数的静态映射：

| 命题 | 谓词 |
|-------------|-----------|
| `lifecycle_regression_zero` | 遍历每一条组合边，统计层级回退违规数 |
| `no_legacy_plan_in_strict` | 遍历每个 `strict: true` 的 cog，统计 `Plan(...)` 数量 |
| `tier_bridge_present_for_mixing` | 遍历每一条 Tier.Aot ↔ Tier.Interp 边，检查桥接属性 |
| `framework_axiom_inventory_complete` | 枚举 `@framework(...)` 标记，检查审计侧清单是否匹配 |
| `codegen_attestation_no_orphans` | 枚举代码生成遍，检查每一项是否均具有 Discharged/AdmittedWithIou |
| `kernel_v0_roster_filesystem_match` | 遍历 kernel_v0 清单，检查文件系统 |
| `differential_kernel_zero_disagreements` | 在标准证书上运行差分内核检查 |

分发表本身也是一项架构工件——添加一条命题需要同时添加一个谓词、将其注册到表中，并添加一项演练该命题的测试集条目。随后，审计编年史便会记录该新命题的判定结果。

## 10. 交叉引用 {#10-cross-references}

- [反模式概览](./anti-patterns/overview.md) —— 这些命题所表达的架构缺陷目录。
- [伴随（Adjunctions）](./adjunctions.md) —— 一个相关的引擎，用于识别*可恢复的*反事实迁移。
- [MTAC](./mtac.md) —— 在反事实推理中形式化观察者角色的模态-时序词汇表。
- [审计协议](./audit-protocol.md) —— 门控运行器。
- [验证 → 可靠性门控](../verification/soundness-gates.md) —— 谓词级的形式化定义。
