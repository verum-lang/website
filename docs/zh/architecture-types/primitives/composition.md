---
sidebar_position: 4
title: "Composition — cog 组合代数"
description: "Composition 原语：cog 如何组合、守恒律，以及 composes_with 的约束规范。"
slug: "/zh/docs/architecture-types/primitives/composition"
locale: "zh"
canonicalId: "architecture-types/primitives/composition"
canonicalSha256: "4b4a72fa535e8623"
---

# Composition — cog 组合代数 {#composition-cog-composition-algebra}

在 ATS-V 中，**组合（composition）**是指两个 cog 之间由其中一个挂载（导入 / 使用）另一个的关系。Composition 原语是八大原语中最简单的一项——它在 `Shape` 上体现为单个字段：

```verum
public composes_with: List<Text>,    // 此 cog 允许与之组合的 cog 名称
```

在这个简洁字段的背后，蕴含着一套组合*代数*：哪些 cog 可以合法地与哪些其他 cog 组合、通过组合会流转什么内容，以及组合必须满足哪些守恒律。

## 1. composes_with 字段 {#1-the-composeswith-field}

每个 cog 都要声明其*合法与之组合*的 cog 集合：

```verum
@arch_module(
    composes_with: ["my_app.crypto", "my_app.config"],
)
module my_app.payment.checkout;
```

存在三种语义模式：

- **`composes_with: ["a", "b", "c"]`** —— 显式白名单。该 cog 只能从 `a`、`b`、`c` 导入（包括通过重导出传递导入）。
- **`composes_with: []`** —— 显式空列表。该 cog *不得*被任何其他 cog 组合，也不会主动组合其他 cog。用于作为最终用户二进制文件或有意隔离的叶节点 cog。
- **省略该字段** —— 宽松默认值。只要通过能力与边界检查，即允许导入。

其中的不对称性在于：显式 `[]` 表示“我拒绝参与组合”；显式白名单表示“我拒绝与列表之外的 cog 组合”。两者共同构成了一套精确的可采纳性过滤器（admissibility filter）。

## 2. 组合图 {#2-the-composition-graph}

在整个项目范围内，`composes_with` 声明会诱导出一个有向图：若 cog A 的白名单包含 B（或者 A 省略了该字段且能力/边界检查允许该导入），则存在一条从 cog A 指向 cog B 的边。

该图即项目的*架构骨架*，其中有三项性质尤为关键：

1. **无环性（Acyclicity）。** 该图必须是有向无环图（DAG）。存在环路会触发
   [`AP-003 DependencyCycle`](../anti-patterns/classical.md#ap-003)。
2. **能力守恒下的闭包性（Closure under capability conservation）。** 若 A 与 B 组合，则 A 的有效能力集将（传递性地）获得 B 所暴露的能力——除非 A 显式将其封装。参见[Capability 原语](./capability.md#3-capability-conservation-across-composition)。
3. **生命周期序关系下的闭包性（Closure under lifecycle ordering）。** 若 A 与 B 组合，且 A 的 Lifecycle 秩为 R，则 B 的 Lifecycle 秩必须 ≥ R。参见[Lifecycle 原语](./lifecycle.md#3-lifecycle-ordering-and-citation-discipline)。

这三项闭包性质共同构成了*组合代数*。

## 3. 四种规范组合操作 {#3-the-four-canonical-composition-moves}

[伴随分析器（adjunction analyzer）](../adjunctions.md)在组合图上识别四种操作（move）：

| 操作 | 对图的影响 |
|------|------------|
| **Inline（内联）** | 移除一个节点；将入边与出边合并到调用方。 |
| **Extract（提取）** | 将一个节点拆分为两个；重新分配边。 |
| **Compose（组合）** | 将两个相邻节点合并为一个；合并它们的 Shape。 |
| **Decompose（分解）** | 沿接缝将一个节点拆开；生成两个具有各自 Shape 的节点。 |

每种操作都在[伴随（adjunctions）](../adjunctions.md)中记录了相应的保持性/增益清单（preservation/gain manifest）。

## 4. 跨 cog 能力流 {#4-cross-cog-capability-flow}

当 cog A 与 cog B 组合时，架构类型系统会强制执行以下数据流：

```text
   B 暴露 (exposes):  [Cap1, Cap2, Cap3]
   B 需求 (requires): [Cap_x]
                    │
                    │ A "composes_with B"
                    ▼
   A 的有效视图:
     - 可通过 B 行使 Cap1、Cap2、Cap3（传递性地计入 A.exposes）
     - 必须在运行时满足 Cap_x（A 必须提供它或传递性地将其列为 requires）
```

A 的有效 `requires` 列表会按 `B.requires` 增长。A 的有效 `exposes` 列表会按 `B.exposes` 增长——*除非* A 对该能力进行了封装，即将其使用限制在私有代码内部，使 A 的公共表面不会将该能力泄漏出去。

[`AP-001 CapabilityEscalation`](../anti-patterns/classical.md#ap-001) 与 [`AP-022 CapabilityLaundering`](../anti-patterns/articulation.md#ap-022) 共同检查 A 所*声明*的能力是否准确反映了其有效能力。

## 5. 结合律 {#5-the-associativity-law}

架构组合必须满足**结合律（associativity）**：

```text
   (A ∘ B) ∘ C   ≡   A ∘ (B ∘ C)
```

同一组 cog 在不同括号分组下的两次组合，必须产生等价的 Shape。对于手写组合而言，这一性质显然成立；而对于*宏生成*的组合（例如 `@derive(...)` 宏可能会注入依赖于括号结合顺序的合成依赖），这条定律就成为了核心约束。

结合律由 `core.architecture.composition` 中声明的可信内核卸载公理 [`kernel_arch_composition_associative`](../operationalisation.md) 强制执行。可信内核架构组合模块中的基于属性的测试框架（proptest harness）会抽样合法的 Shape 三元组，并在整个输入空间上断言左折叠 ≡ 右折叠。违反结合律在规范的 40 模式目录（AP-001..AP-040）中并不对应单独的 AP-NNN 编号——它会直接表现为引擎的可靠性锚定（soundness-pin）失败。

## 6. 单位元 {#6-the-identity-element}

组合代数存在一个单位元（identity element）：即与任何对象都进行*空洞*组合的 cog——它声明一个 `exposes` 为空、`requires` 为空且 `composes_with: ["*"]` 的 Shape。这样的 cog 不增加任何架构内容；与之组合不会改变周围的 Shape。

在实践中，单位元极少显式声明。它主要用于*单元测试*——用于确认架构类型检查器对单位元的处理是否正确。[伴随分析器](../adjunctions.md)会将其作为保持性清单的一部分验证单位律。

## 7. Cog 包组合与源码树组合 {#7-cog-package-composition-vs-source-tree-composition}

`composes_with` 字段基于 *cog 名称*，而非文件路径。无论被组合的 cog 位于何处，都适用完全相同的组合规则：

- 同一源码树内（本地 cog）。
- 工作区依赖（同级 cog）。
- 从注册表拉取的 cog 包（远程 cog）。

无论物理位置如何，架构类型检查器都沿着 cog 名称图进行遍历。这使得组合代数在重构（在文件、包或仓库之间移动 cog）时保持不变。

## 8. 传递组合规范 {#8-the-transitive-composition-discipline}

一个微妙的问题：*如果 A 与 B 组合，且 B 与 C 组合，那么 A 是否与 C 组合？*

答案取决于 B 的 Boundary 规范。如果 B 的公共表面重导出了 C 的内容，则 A *传递性地*与 C 组合。如果 B *封装*了 C——仅暴露其自身的公共表面——那么在架构意义上 A 并不与 C 组合；A 与 C 之间没有边。

Boundary 原语的 `messages_in` / `messages_out` 槽位使这种传递显式化：重导出会出现在 B 的 `messages_out` 中，而被封装的依赖则不会。

## 9. composes_with 与 CVE 生命周期 {#9-composeswith-and-cve-lifecycle}

在 [CVE](../cve/overview.md) 意义下，`composes_with` 声明本身*就是*一种引用（citation）。与 B 组合的 cog 正在将 B 的内容*引用*为自身的承重依赖。这带来三个推论：

1. **生命周期序关系** —— B 的 Lifecycle 秩必须 ≥ A 的秩（否则触发 `AP-009 LifecycleRegression`）。
2. **基础理论兼容性** —— B 的 Foundation 必须能与 A 的 Foundation 组合（否则触发 `AP-005 FoundationDrift`）。
3. **层级可采纳性** —— 如果 B 涉及更高层级（stratum）的内容，A 必须能够容纳它或使用桥接（bridge）。

因此，组合代数*并非*自由幺半群（free monoid）——它受到按轴划分的可采纳性规则约束。

## 10. 操作引擎 —— `core.architecture.composition` {#10-the-operational-engine-core-architecture-composition}

上文讨论的是*声明式*表面——`composes_with` 字段、可采纳性规则与守恒律。ATS-V 还作为一个独立的 Verum 侧 cog `core.architecture.composition` 提供了*操作式*表面，与可信内核侧的 `verum_kernel::arch_composition` 模块形成镜像。

操作式表面暴露以下接口：

```verum
public type CompositionResult is
    | Composed(Shape)
    | Rejected(List<AntiPatternViolation>);

public fn composition_result_is_composed(r: CompositionResult) -> Bool
public fn composition_result_tag(r: CompositionResult) -> Text
public fn composition_result_violation_count(r: CompositionResult) -> Int

@kernel_discharge("kernel_arch_composition_engine")
public axiom kernel_arch_composition_engine() -> Bool
@kernel_discharge("kernel_arch_composition_associative")
public axiom kernel_arch_composition_associative() -> Bool
```

该引擎在 ATS-V 阶段 6.5 由跨模块遍历器（[`core.architecture.phase`](../operationalisation.md#2-6-core-architecture-phase) 中的 `verify_composition_chain`）调用。对于 cog 图中每一对由 A 挂载 B 的 `(A, B)`，引擎都会评估五条组合规则——能力流、基础理论兼容性、Tier 兼容性、层级可采纳性、无环性——并据此返回合并后的 Shape，或返回携带规范 40 模式（AP-001..AP-040）RFC 编码的结构化违规列表。

结合律锚定公理 `kernel_arch_composition_associative` 会在三元组成对兼容时解除规则 `(A ⊗ B) ⊗ C ≡ A ⊗ (B ⊗ C)` 的证明义务。可信内核侧的 proptest 框架会抽样合法的 Shape 三元组，并在整个输入空间上断言左折叠 ≡ 右折叠。

## 11. 交叉引用 {#11-cross-references}

- [Capability 原语](./capability.md) —— 穿过组合流转的内容。
- [Lifecycle 原语](./lifecycle.md) —— 组合必须遵守的秩规范。
- [Foundation 原语](./foundation.md) —— 组合必须遵守的元理论配置。
- [Stratum 原语](./stratum.md) —— 组合必须遵守的 MSFS 层级。
- [Boundary 原语](./boundary.md) —— 边界通信的规范，组合传递正是在此处发生。
- [Shape](./shape.md) —— 聚合载体。
- [伴随（Adjunctions）](../adjunctions.md) —— 组合图上的四种规范操作。
- [操作化表面（Operationalisation surface）](../operationalisation.md) —— 纯数据辅助函数与可靠性锚定的完整目录。
- [跨侧锚定测试（Cross-side pin tests）](../cross-side-pin.md) —— 对齐规范。
- [反模式 AP-003 DependencyCycle](../anti-patterns/classical.md#ap-003)。
- [反模式 AP-008 ResourceStraddling](../anti-patterns/classical.md#ap-008)。
- [反模式 AP-009 LifecycleRegression](../anti-patterns/classical.md#ap-009)。
- [反模式 AP-018 MissingHandoff](../anti-patterns/articulation.md)。
