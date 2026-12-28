---
sidebar_position: 4
title: "Composition——cog 组合代数"
description: "Composition 原语：cog 如何组合、守恒律，以及 composes_with 的约束规范。"
slug: "/zh/docs/architecture-types/primitives/composition"
locale: "zh"
canonicalId: "architecture-types/primitives/composition"
canonicalSha256: "f08de1201b04dbe2"
---

# Composition——cog 组合代数 {#composition-cog-composition-algebra}

在 ATS-V 中，**组合（composition）**是指两个 cog 之间的类型化关系，即其中一个 cog 与另一个 cog 组合（挂载 / 引用）。在声明式的 `ModuleShape` 表面上，Composition 体现为单个列表字段：

```verum
composes_with: List<Text>,    // 本 cog 所组合的对等 cog 名称
```

在该字段背后，是一套实现于 `verum_kernel::arch_composition` 并在 `core.architecture.composition` 中镜像的类型化**组合代数** `A ⊗ B`：它规定了哪些 cog 可以合法地组合、能力与元数据如何跨越边界合并，以及所构成的图必须满足哪些不变量。

## 1. `composes_with` 字段 {#1-the-composeswith-field}

每个 cog 通过 `@arch_module(composes_with: [...])` 声明其组合的对等 cog：

```verum
@arch_module(
    composes_with: ["my_app.crypto", "my_app.config"],
)
module my_app.payment.checkout;
```

`composes_with` 存在两种模式：

- **`composes_with: ["a", "b", "c"]`** —— 显式对等列表。ATS-V 阶段与跨 cog 检查器会在会话 Shape 注册表中解析 `"a"`、`"b"` 与 `"c"`，以检查直接与传递的基础理论兼容性（`AP-005` / `AP-019`）、生命周期序关系（`AP-009` / `AP-024`）、层级兼容性（`AP-004`）以及已撤回引用（`AP-033`）。无环性（`AP-003` / `CorpusInvariant.NoCircularDependencies`）位于 `verum_kernel::arch_anti_pattern` 与 `verum_kernel::arch_corpus` 中（尚未由 `composes_with` 接入 `phase_ats_v`）。
- **`composes_with: []`（或省略）** —— 不声明出站组合对等方（`shape_default_for_unannotated()` 会将 `composes_with` 初始化为 `[]`）。在语料库审计层面，`verum audit --arch-corpus` 通过跨 `.vr` 文件的已解析 `mount` 边为 `AP-003` 构建其 `composes_graph`（而非源自 `composes_with` 声明，且不调用 `verify_corpus`）。

## 2. 组合图 {#2-the-composition-graph}

在整个项目范围内，`composes_with` 声明驱动对等方检查，而 `verum audit --arch-corpus` 则基于跨 `.vr` 文件的已解析 `mount` 边构建 `AP-003` 环路图。两者共同对有向依赖图进行建模：从 cog `A` 指向 cog `B` 的边记录了 `A` 依赖或与 `B` 组合。

该图即项目的*架构骨架*，其中有三项性质尤为关键：

1. **无环性（Acyclicity）。** 该图必须是有向无环图（DAG）。参与环路的 cog 会触发 [`AP-003 DependencyCycle`](../anti-patterns/classical.md#ap-003)，而语料库级检查 [`CorpusInvariant.NoCircularDependencies`](./corpus.md#2-1-nocirculardependencies) 会捕获全图范围内的多跳环路。
2. **能力交接规范（Capability handoff discipline）。** 在成对组合 `A ⊗ B` 中，`B.requires` 中的每一项能力都必须由 `A.exposes` 满足（`B.requires ⊆ A.exposes`）；任何缺失的能力都会触发 [`AP-018 MissingHandoff`](../anti-patterns/articulation.md#ap-018)。参见 [Capability 原语](./capability.md#3-capability-conservation-across-composition)。
3. **生命周期序关系下的闭包性（Closure under lifecycle ordering）。** 若 `A` 引用 `B` 且 `A` 的 `Lifecycle` 秩为 `R`，则 `B` 的 `Lifecycle` 秩必须 `≥ R`（直接引用：`AP-009`；传递引用：`AP-024`）。参见 [Lifecycle 原语](./lifecycle.md#3-lifecycle-ordering-and-citation-discipline)。

这些检查共同构成了*组合代数*的结构规范。

## 3. 四种规范组合操作 {#3-the-four-canonical-composition-moves}

[伴随分析器（adjunction analyzer）](../adjunctions.md)（`core.architecture.adjunction`，镜像 `verum_kernel::arch_adjunction`）将架构重构归类为四对规范伴随 `F ⊣ G`（外加 `CustomAdjunction(Text)`）：

| 伴随对（`CanonicalAdjunction`） | 正向（`F`）/ 逆向（`G`） | Shape 变化识别器 |
|--------------------------------|--------------------------|------------------|
| **`InlineExtract`** | `Inline ⊣ Extract` | 组合度数降低 / 升高 |
| **`SpecialiseGeneralise`** | `Specialise ⊣ Generalise` | 在特化 / 泛化期间基础理论与分层保持稳定 |
| **`DecomposeCompose`** | `Decompose ⊣ Compose` | 当 cog 沿接缝拆分或合并时，`composes_with` 增长 / 收缩 |
| **`StrengthenWeaken`** | `Strengthen ⊣ Weaken` | `preserves` 增长 / 收缩 |

每种操作都携带一份由 `analyze_refactoring` 验证的保持性/增益覆盖清单，详见[伴随（adjunctions）](../adjunctions.md)。

## 4. 跨 cog 能力流 {#4-cross-cog-capability-flow}

当 `verum_kernel::arch_composition` 中的 `compose(A, B)`（`A ⊗ B`）求值两个 Shape 时，它会强制执行能力交接，并确定性地计算组合后的 `ModuleShape` 字段：

```text
   A exposes:  [Cap1, Cap2]         A requires: [Cap0]
   B exposes:  [Cap3]               B requires: [Cap1]
                        │
                        │ A ⊗ B  (requires B.requires ⊆ A.exposes)
                        ▼
   Composed (A ⊗ B):
     exposes  = (A.exposes ∪ B.exposes) \ (B.requires ∩ A.exposes) = [Cap2, Cap3]
     requires = A.requires ∪ (B.requires \ A.exposes)              = [Cap0]
```

具体而言，`compose(A, B)` 应用如下合并规则：

- **`exposes`**：取 `A.exposes` 与 `B.exposes` 的并集，减去 `A.exposes` 中被 `B.requires` 消费的能力（这些能力成为内部交接，不再对外暴露）。
- **`requires`**：取 `A.requires` 并上 `B.requires` 中未被 `A.exposes` 满足的部分（当规则 1 通过时，每一项 `B.requires` 均已被 `A.exposes` 满足，因此 `requires` 等于 `A.requires`）。
- **`preserves`、`consumes`、`composes_with`**：取两侧的类集合并集（合并后的 `preserves` 条目仍为声明，其本身不证明行为保持性）。
- **`foundation`**：在 `directly_subsumed_by` 下取更具体的基础理论（`Mltt ⊑ Cic`、`Hott ⊑ Cubical`）。
- **`at_tier`**：执行层级交集（`compose_tiers`）；具体层级会收窄 `MultiTier` 集合，两个 `MultiTier` 集合取交集。
- **`stratum`**：在 `LFnd < LCls < LClsTop` 上取交（meet；`LAbs` 被拒绝）。
- **`lifecycle`**：取较低秩的生命周期（`min(A.rank, B.rank)`——组合的成熟度仅取决于其最弱成员）。
- **`cve_closure`**：跨轴取交（每条轴仅在两侧均闭合时才闭合；`verifiable_strategy` 取较低秩的策略）。
- **`strict`**：逻辑与（`A.strict && B.strict`）。
- **`capability_fields`**：`CapabilityFieldPresence { requires: false, exposes: false }`，因为组合导出的是派生值，而非新编写的声明。

`B.requires` 中任何缺失于 `A.exposes` 的能力都会使 `A ⊗ B` 被 [`AP-018 MissingHandoff`](../anti-patterns/articulation.md#ap-018) 拒绝。在 cog 主体与多跳层面上，[`AP-001 CapabilityEscalation`](../anti-patterns/classical.md#ap-001) 与 [`AP-022 CapabilityLaundering`](../anti-patterns/articulation.md#ap-022) 共同防范未声明的主体使用以及多跳权限提升。

## 5. 结合律 {#5-the-associativity-law}

架构组合对于成对兼容的三元组满足**结合律（associativity）**：

```text
   (A ⊗ B) ⊗ C   ≡   A ⊗ (B ⊗ C)
```

对兼容三元组采用不同的括号分组，必须在所产生的 Shape 字段（`foundation`、`stratum`、`tier`、`strict`、`lifecycle`）上达成一致。当宏或多 cog 构建流水线机械地拼装组合时，这一点尤为重要。

在 Verum 侧，`core.architecture.composition` 声明了内核解除证明桥接 `kernel_arch_composition_associative`；在内核侧，针对 `verum_kernel::arch_composition` 的单元测试与基于属性的测试直接验证该元数据代数（属性测试验证的是该代数的元数据行为，而非证明组合实现的行为精化）。结合律失败在规范的 46 模式目录（`AP-001`..`AP-046`）中不对应单独的 `AP-NNN` 编码——它会直接导致内核组合测试套件失败。

## 6. 单位元 {#6-the-identity-element}

平凡的单位 Shape 是 `shape_default_for_unannotated()`（`verum_kernel::arch::Shape::default_for_unannotated()`）：

- `exposes: []`、`requires: []`、`preserves: []`、`consumes: []`、`composes_with: []`
- `at_tier: Tier.MultiTier([Tier.Interp, Tier.Aot])`
- `foundation: Foundation.ZfcTwoInacc`
- `stratum: MsfsStratum.LFnd`
- `strict: false`、`declarations: Maybe.None`

组合两个默认 Shape 会平凡地成功（`compose(u, u)` 返回 `CompositionResult.Composed(...)`），并且将未注解的 cog 与任意兼容的 ZFC/LFnd Shape 组合不会引入任何新的能力需求或暴露。

## 7. Cog 包组合与源码树组合 {#7-cog-package-composition-vs-source-tree-composition}

`composes_with` 字段基于 *cog 名称*，而非文件路径。无论被组合的 cog 位于何处，均适用完全相同的组合规则：

- 同一源码树内（本地 cog）。
- 工作区依赖（同级 cog）。
- 从注册表拉取的 cog 包（远程 cog）。

架构检查器沿 cog 名称图遍历，与物理文件布局无关，从而使组合声明在文件或仓库迁移时保持不变。

## 8. 传递组合规范 {#8-the-transitive-composition-discipline}

一个微妙的问题：*如果 `A` 与 `B` 组合，且 `B` 与 `C` 组合，那么 `C` 如何影响 `A`？*

此处适用两套彼此独立的机制：

- **能力表面**：在 `A ⊗ B` 中，`A.exposes` 中被 `B.requires` 消费的能力成为内部交接并从组合后的 `exposes` 列表中移除；`B` 未重新暴露的能力仍然封装在 `B` 的 `Boundary`（`messages_in` / `messages_out`）之后。
- **传递对等规范**：传递同级遍历器（`verum_kernel::arch_transitive::for_each_transitive_peer`，深度上界为 `32`）仍会沿 `composes_with` 边遍历 `A → B → C`，以捕获多跳生命周期退化（[`AP-024 TransitiveLifecycleRegression`](../anti-patterns/articulation.md#ap-024)）以及多跳基础理论降级（[`AP-019 FoundationDowngrade`](../anti-patterns/articulation.md#ap-019)）。

封装会向上游调用方隐藏内部能力，但绝不会向传递审计遍历器隐藏更弱的基础理论或未经证明的生命周期。

## 9. `composes_with` 与 CVE 生命周期 {#9-composeswith-and-cve-lifecycle}

在 [CVE](../cve/overview.md) 意义下，在 `composes_with` 中声明对等方构成一次引用（citation）。由此产生三项直接与传递推论：

1. **生命周期序关系** —— 每个直接对等方 `B` 的 `Lifecycle` 秩必须 `≥ A` 的秩（否则触发 `AP-009 LifecycleRegression`），并且深度 `≥ 2` 的每个传递可达对等方同样必须满足 `rank ≥ A.rank`（否则触发 `AP-024 TransitiveLifecycleRegression`）。从任何活跃生命周期引用 `[✗]` `Retracted` cog 都会触发 `AP-033 RetractedCitationUse`。
2. **基础理论兼容性** —— `B` 的 `Foundation` 必须与 `A` 的相同或直接蕴涵（直接边不满足时触发 `AP-005 FoundationDrift`，传递链不满足时触发 `AP-019 FoundationDowngrade`）。
3. **分层可容许性** —— 两侧均不得声明 `MsfsStratum.LAbs`（`AP-011 AbsoluteBoundaryAttempt`）。

因此，组合代数*并非*自由幺半群（free monoid）——它受各轴的可容许性规则约束。

## 10. 操作引擎——`core.architecture.composition` {#10-the-operational-engine-core-architecture-composition}

上文讨论的是*声明式*表面——`composes_with` 字段、可容许性规则与守恒律。ATS-V 还以 Verum 侧 cog `core.architecture.composition` 的形式暴露了*操作式*表面，镜像内核侧的 `verum_kernel::arch_composition` 模块。

操作式表面暴露如下接口：

```verum
public type CompositionResult is
    | Composed(ModuleShape)
    | Rejected(List<AntiPatternViolation>);

public fn composition_result_is_composed(r: CompositionResult) -> Bool;
public fn composition_result_tag(r: CompositionResult) -> Text;
public fn composition_result_violation_count(r: CompositionResult) -> Int;

@kernel_discharge("kernel_arch_composition_engine")
public axiom kernel_arch_composition_engine() -> Bool;

@kernel_discharge("kernel_arch_composition_associative")
public axiom kernel_arch_composition_associative() -> Bool;
```

内核引擎 `verum_kernel::arch_composition::compose` 由 `verum_kernel::arch_phase` 中的 `verify_composition_chain`（镜像于 [`core.architecture.phase`](../operationalisation.md#2-6-core-architecture-phase)）在多模块链上调用。对于链中的每一步 `(A, B)`，`compose(A, B)` 评估四条成对元数据规则：

1. 能力流（`B.requires ⊆ A.exposes`，否则触发 `AP-018 MissingHandoff`）。
2. 基础理论兼容性（`directly_subsumed_by`，否则触发 `AP-005 FoundationDrift`）。
3. 执行层级兼容性（`tier_compatible_with`，否则触发 `AP-004 TierMixing`）。
4. 分层可容许性（两侧均不为 `LAbs`，否则触发 `AP-011 AbsoluteBoundaryAttempt`）。

无环性（`AP-003 DependencyCycle` 与 `CorpusInvariant.NoCircularDependencies`）在拥有完整 `composes_with` 图的图级与语料库级强制执行。成功时，`compose` 返回 `CompositionResult.Composed(merged_shape)`；失败时返回 `CompositionResult.Rejected(violations)`，携带来自规范 46 模式目录（`AP-001`..`AP-046`）的稳定编码。

`compose` 检查所提供的架构元数据；它不会检查实现函数体、证明行为精化或建立运行时所有权对应关系。

## 11. 交叉引用 {#11-cross-references}

- [Capability 原语](./capability.md) —— 穿过组合流转的内容。
- [Lifecycle 原语](./lifecycle.md) —— 组合必须遵守的秩规范。
- [Foundation 原语](./foundation.md) —— 组合必须遵守的元理论画像。
- [Stratum 原语](./stratum.md) —— 组合必须遵守的逻辑可容许分层。
- [Boundary 原语](./boundary.md) —— 边界通信的规范，组合传递正是在此处发生。
- [Shape](./shape.md) —— 聚合载体。
- [Corpus](./corpus.md) —— 跨 cog 不变量与传递同级遍历器。
- [伴随（Adjunctions）](../adjunctions.md) —— 重构图上的四对规范伴随。
- [操作化表面（Operationalisation surface）](../operationalisation.md) —— 纯数据辅助函数与可靠性锚定的完整目录。
- [跨侧锚定测试（Cross-side pin tests）](../cross-side-pin.md) —— 对齐规范。
- [反模式 AP-003 DependencyCycle](../anti-patterns/classical.md#ap-003)。
- [反模式 AP-008 ResourceStraddling](../anti-patterns/classical.md#ap-008)。
- [反模式 AP-009 LifecycleRegression](../anti-patterns/classical.md#ap-009)。
- [反模式 AP-018 MissingHandoff](../anti-patterns/articulation.md#ap-018)。
