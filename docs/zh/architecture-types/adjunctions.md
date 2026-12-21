---
sidebar_position: 12
title: "架构伴随"
description: "分析器在架构重构中识别的四种规范伴随：Inline ⊣ Extract、Specialise ⊣ Generalise、Decompose ⊣ Compose、Strengthen ⊣ Weaken。"
slug: "/zh/docs/architecture-types/adjunctions"
locale: "zh"
canonicalId: "architecture-types/adjunctions"
canonicalSha256: "a9f5b79e7fc47b6a"
---

# 架构伴随 {#architectural-adjunctions}

架构意义上的**伴随（adjunction）**是一对重构函子 `(F, G)`，满足 `F: Old → New` ⊣ `G: New → Old` —— 即正向变换与其逆向对应变换配对，并附带显式见证，说明哪些命题得以保持、哪些命题得以获得。ATS-V 伴随分析器根据重构前后的模块形态（`ModuleShape`）识别四种规范伴随对（以及用户声明的自定义伴随），并针对重构前后的形态检验保持与增益声明。

该分析器在内核侧实现于 `crates/verum_kernel/src/arch_adjunction.rs`，在 Verum 侧于 `core/architecture/adjunction.vr` 中提供数据镜像，并通过审计门禁 `verum audit --adjunctions` 执行检验。

## 1. 四种规范伴随 {#1-the-four-canonical-adjunctions}

| 左伴随（`Forward`） | 右伴随（`Backward`） | 形态增量识别条件（`Forward` 方向） |
|---|---|---|
| **Inline（内联）** | **Extract（提取）** | `after.composes_with.len() < before.composes_with.len()` |
| **Specialise（特化）** | **Generalise（泛化）** | `after.exposes.len() <= before.exposes.len()` 且 `foundation` 与 `stratum` 保持不变 |
| **Decompose（分解）** | **Compose（组合）** | `after.composes_with.len() > before.composes_with.len()` |
| **Strengthen（强化）** | **Weaken（弱化）** | `after.preserves.len() > before.preserves.len()` |

当 `direction` 为 `RefactoringDirection.Backward` 时，分类器会在运行识别器之前先交换 `(before_shape, after_shape)`，从而使同一伴随对的两个方向均映射到相同的 `CanonicalAdjunction` 变体。识别器按优先级顺序依次测试：`StrengthenWeaken`、`DecomposeCompose`、`InlineExtract`、`SpecialiseGeneralise`，若四种规范增量均不匹配，则最终归类为 `CustomAdjunction(name)`。

```verum
public type CanonicalAdjunction is
    | InlineExtract
    | SpecialiseGeneralise
    | DecomposeCompose
    | StrengthenWeaken
    | CustomAdjunction(Text);

public type RefactoringDirection is
    | Forward
    | Backward;
```

## 2. 保持与增益覆盖 {#2-preservation-and-gain-coverage}

每个 `Refactoring` 将重构前后的 `ModuleShape` 值与一个 `AdjunctionWitness`（来自 `core.architecture.mtac`）配对：

```verum
public type Refactoring is {
    name: Text,
    direction: RefactoringDirection,
    before_shape: ModuleShape,
    after_shape: ModuleShape,
    witness: AdjunctionWitness,
};

public type AdjunctionVerdict is
    | Accepted
    | BrokenAdjointPair
    | PreservationFailure
    | GainClaimFailure;
```

对于每一项重构，`analyze_refactoring` 执行四项检查：

1. **分类（Classification）** —— 检视重构前后的形态增量以选定 `CanonicalAdjunction`（或自定义标签）。
2. **伴随对验证（Adjoint-pair verification）** —— 依据 `is_adjoint_of` 检查 `(forward_name, backward_name)` 的结构镜像相等性（`a.forward_name == b.backward_name && a.backward_name == b.forward_name`）。失败时返回 `AdjunctionVerdict.BrokenAdjointPair`。
3. **保持覆盖（`PreservedCoverage`）** —— 针对 `before_shape` 和 `after_shape` 检验 `witness.preserved` 中的每一条 `ArchProposition`：
   - `FoundationStable` 要求 `before.foundation == after.foundation`。
   - `PublicApiUnchanged` 要求 `before.exposes == after.exposes`。
   - `HasCapability` 及自定义命题要求该命题在重构前后两种形态中均成立（`held_before && held_after`）。
   若任何声称保持的命题不成立，裁决结果为 `AdjunctionVerdict.PreservationFailure`。
4. **增益覆盖（`GainedCoverage`）** —— 检验 `witness.gained` 中的每一条 `ArchProposition`，要求 `!held_before && held_after`。若任何声称获得的增益在重构前已然成立，或在重构后并未成立，裁决结果为 `AdjunctionVerdict.GainClaimFailure`。

当所有检查均通过时，裁决结果为 `AdjunctionVerdict.Accepted`，且 `diagnostics` 列表为空。

```verum
public type PreservedCoverage is {
    proposition: ArchProposition,
    held_before: Bool,
    held_after: Bool,
    preserved_actual: Bool,
};

public type GainedCoverage is {
    proposition: ArchProposition,
    held_before: Bool,
    held_after: Bool,
    gained_actual: Bool,
};

public type AdjunctionAnalysis is {
    schema_version: Int,
    refactoring_name: Text,
    canonical: CanonicalAdjunction,
    direction: RefactoringDirection,
    adjoint_pair_present: Bool,
    preserved_coverage: List<PreservedCoverage>,
    gained_coverage: List<GainedCoverage>,
    verdict: AdjunctionVerdict,
    diagnostics: List<Text>,
};
```

## 3. Inline ⊣ Extract {#3-inline-extract}

Inline / Extract 伴随追踪组合度的缩减与扩展：

- **Inline（内联，`Forward`）** —— 将辅助 cog 吸收到调用方中，使 `after.composes_with` 收缩（`after.composes_with.len() < before.composes_with.len()`）。
- **Extract（提取，`Backward`）** —— 将逻辑拆分到辅助 cog 中，使 `composes_with` 重新扩展回提取后的协作方列表。

**典型见证**：`forward_name: "inline"`，`backward_name: "extract"`，配合 `preserved: [ArchProposition.FoundationStable, ArchProposition.PublicApiUnchanged]`。

**完整示例**：

```verum
// 修改前 — 调用方与 my_app.format.user 组合
@arch_module(
    lifecycle: Lifecycle.Definition,
    composes_with: ["my_app.format.user"],
)
module my_app.dashboard;

// 修改后 — 辅助模块已内联至 my_app.dashboard
@arch_module(
    lifecycle: Lifecycle.Definition,
    composes_with: [],
)
module my_app.dashboard;
```

由于 `composes_with` 从一个协作方缩减为零，而 `foundation` 与 `exposes` 保持完全不变，分析器将该操作归类为 `InlineExtract`（`inline_extract`）并返回 `Accepted`：

```text
refactoring_name: inline_format_user
canonical:        inline_extract
direction:        forward
adjoint_pair:     true
preserved:        [foundation_stable: true, public_api_unchanged: true]
gained:           []
verdict:          accepted
```

## 4. Specialise ⊣ Generalise {#4-specialise-generalise}

Specialise / Generalise 伴随追踪在稳定的基础体系和层级之下的接口收窄与放宽：

- **Specialise（特化，`Forward`）** —— 在保持 `foundation` 与 `stratum` 不变（且 `preserves` / `composes_with` 数量未触发更高优先级识别器）的前提下，保持或收窄 `exposes`（`after.exposes.len() <= before.exposes.len()`）。
- **Generalise（泛化，`Backward`）** —— 在相同的 `foundation` 与 `stratum` 下，将 `exposes` 重新放宽至更通用的能力表面。

由于 `SpecialiseGeneralise` 在分类器优先级中排在 `StrengthenWeaken`、`DecomposeCompose` 和 `InlineExtract` 之后，任何同时修改了 `preserves` 或 `composes_with` 的操作都会归类到更具体的结构增量之下。

## 5. Decompose ⊣ Compose {#5-decompose-compose}

Decompose / Compose 伴随追踪模块的拆分与合并：

- **Decompose（分解，`Forward`）** —— 将一个 cog 拆分为多个子 cog，使 `after.composes_with.len() > before.composes_with.len()`。
- **Compose（组合，`Backward`）** —— 将子 cog 重新合并在一起，逆转组合度的增加。

在运行 `Backward` 方向（Compose）时，分类器会在测试形态增量前先交换 `(before_shape, after_shape)`，因此拆分操作及其逆向合并操作均会归类为 `DecomposeCompose`（`decompose_compose`）。

## 6. Strengthen ⊣ Weaken {#6-strengthen-weaken}

Strengthen / Weaken 伴随追踪 `ModuleShape.preserves` 中声明的边界不变量：

- **Strengthen（强化，`Forward`）** —— 向 `preserves` 添加一个或多个 `BoundaryInvariant` 条目（`after.preserves.len() > before.preserves.len()`，例如添加 `BoundaryInvariant.AllOrNothing` 或 `BoundaryInvariant.AuthenticatedFirst`）。
- **Weaken（弱化，`Backward`）** —— 从 `preserves` 中移除已声明的不变量。

`StrengthenWeaken` 在 `classify_refactoring` 中具有最高优先级。与其他三种规范伴随对一样，它通过相同的四分支 `AdjunctionVerdict`（`Accepted`、`BrokenAdjointPair`、`PreservationFailure`、`GainClaimFailure`）进行评估：如果在弱化形态的同时仍在 `witness.preserved` 中声称未得以保持的命题，则会产出 `PreservationFailure`。

## 7. 审计门禁输出 {#7-the-audit-gate-output}

`verum audit --adjunctions` 运行一套包含六个条目的验证测试集，覆盖全部四个规范识别器（`inline_extract`、`specialise_generalise`、`decompose_compose`、`strengthen_weaken`）、一项负向对照（`preservation_failure_pin`，其中 `foundation` 在 `FoundationStable` 约束下从 `ZfcTwoInacc` 漂移至 `Hott`，**必须**产出 `preservation_failure`），以及一项两步链式组合锁定检查（`chain_composition`）。该命令会写出 `target/audit-reports/adjunctions.json`：

```json
{
  "schema_version": 1,
  "kernel_version": "0.1.0",
  "discipline": "ats_v_adjunction_analyzer",
  "spec": "ats-v spec §20.6",
  "load_bearing": true,
  "canonical_adjunction_count": 4,
  "battery_size": 6,
  "entries": [
    {
      "entry": "inline_extract",
      "expected_canonical": "inline_extract",
      "expected_verdict": "accepted",
      "observed_canonical": "inline_extract",
      "observed_verdict": "accepted",
      "pin_ok": true,
      "analysis": {
        "schema_version": 1,
        "refactoring_name": "inline_two_helpers",
        "canonical": "InlineExtract",
        "direction": "Forward",
        "adjoint_pair_present": true,
        "preserved_coverage": [],
        "gained_coverage": [],
        "verdict": "Accepted",
        "diagnostics": []
      }
    }
  ]
}
```

当且仅当测试集中的每一项锁定检查均与其预期的规范分类或裁决相匹配（包括 `preservation_failure_pin` 负向对照）时，该命令才算成功（`load_bearing: true`）。若任意锁定检查失败，命令将以非零状态码退出。

## 8. 伴随链 {#8-adjunction-chains}

伴随可以顺序组合：若 `F ⊣ G` 且 `F' ⊣ G'`，则 `(F ∘ F') ⊣ (G' ∘ G)`。多步重构序列由 `RefactoringChain` 表示，并由 `analyze_chain` 进行分析：

```verum
public type RefactoringChain is {
    steps: List<Refactoring>,
};

public type ChainAnalysis is {
    schema_version: Int,
    step_analyses: List<AdjunctionAnalysis>,
    chain_accepted: Bool,
};
```

```text
A   ─Decompose→   {A1, A2}   ─Inline→   B
                   ↑                    ↑
                   ─Compose─            ─Extract─
                       ↑                    ↑
                   {A1, A2}                A
```

当且仅当 `step_analyses` **非空**且每一步的裁决均为 `AdjunctionVerdict.Accepted` 时，`chain_accepted` 才为 `true`。空链会被拒绝（`empty_chain_rejected_pin`），以防缺少步骤的空声明作为有效链通过检查。

## 9. 为何重要 {#9-why-this-matters}

将重构表达为显式的类型化变换，能够使架构演进成为可检验的工程制品：

1. **保持声明会针对实际形态进行检验。** 如果某项重构声称满足 `FoundationStable` 或 `PublicApiUnchanged`，却让模块的 `foundation` 或 `exposes` 表面发生漂移，检验会以 `PreservationFailure` 失败。
2. **增益声明不可空洞。** 声称获得某项能力（`HasCapability`）的重构，仅当该能力在重构前不存在而在重构后存在时才能通过；否则将以 `GainClaimFailure` 失败。
3. **单向变更会被标记。** 未配对相应逆向伴随的重构声明会触发 [`AP-029 MissedAdjoint`](./anti-patterns/mtac.md#ap-029)。

## 10. 交叉引用 {#10-cross-references}

- [反事实推理](./counterfactual.md) —— 跨替代形态对架构命题进行的非破坏性评估。
- [MTAC](./mtac.md) —— 与伴随分析器共享的 `AdjunctionWitness`、`ArchProposition` 及模态时序原语。
- [审计协议](./audit-protocol.md) —— `--adjunctions` 门禁运行器。
- [反模式概览](./anti-patterns/overview.md) —— 包含 `AP-029 MissedAdjoint` 在内的 46 项反模式目录。
