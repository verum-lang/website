---
sidebar_position: 12
title: "模态-时序架构演算（MTAC）"
description: "推理架构决策何时做出、由谁观察以及在何种模态下成立。六种模态算子、五种观察者角色、六种反模式。"
slug: "/zh/docs/architecture-types/mtac"
locale: "zh"
canonicalId: "architecture-types/mtac"
canonicalSha256: "25f5111d951d49d6"
---

# 模态-时序架构演算（MTAC） {#modal-temporal-architectural-calculus-mtac}

静态架构类型回答的是*此时此刻允许做什么*。真实系统还需要回答：*这项决策是何时做出的？*、*谁观察到了它？* 以及 *它在何种模态下成立？* **模态-时序架构演算（MTAC，Modal-Temporal Architectural Calculus）**正是 ATS-V 向时间、观察者角色以及模态限定方向的延伸。

MTAC 引入了静态检查器用于强制执行*新一类*反模式检查的原语——这类缺陷关注的是*何时*以及*由谁*，而非仅仅关注*做了什么*。六种 MTAC 反模式（AP-027 .. AP-032）就位于这一层。

本页面介绍这些原语、模态算子、五种规范观察者角色，以及审计门禁如何消费它们。

## 1. 为何需要时序/模态层？ {#1-why-a-temporal-modal-layer}

单纯的静态类型检查无法捕获以下三类具体缺陷：

### 1.1 时序不一致 {#1-1-temporal-inconsistency}

某个架构不变量在两个采样的时间点之间未能保持成立。该 cog 所声明的属性在时间上不稳定；在 `t₀` 时刻为真的性质，到了 `t₁` 时刻不再成立。

示例：某 cog 在会话开始时的 `requires` 集合中包含 `Read(Session)`，但在会话结束时同一 cog 却读取了 `Persist(Session)` ——“此 cog 仅读取临时状态”的不变量在 `t₀` 时为真，在 `t₁` 时为假。

这就是 [`AP-027 TemporalInconsistency`](./anti-patterns/mtac.md#ap-027)。

### 1.2 反事实脆弱性 {#1-2-counterfactual-brittleness}

某项判定在反事实决策替换下显得脆弱。同一场景仅替换其中一项决策便翻转了判定结果；说明该架构对决策过程中的微小变化缺乏鲁棒性。

示例：“若选择 AES-256 则审计通过，但在同一威胁模型下改选 AES-128 则审计失败”——判定结果相对于威胁模型原本视作自由选择的参数呈现出脆弱性。

这就是 [`AP-028 CounterfactualBrittleness`](./anti-patterns/mtac.md#ap-028)。

### 1.3 泛性质违背 {#1-3-universal-property-violation}

做出了泛性质（universal-property）唯一性声明，却未提供唯一性见证。“存在唯一的 X 满足 P”——若不展示该见证，此断言便不可验证。

示例：某 cog 声称“Frobenius 伴随在我们的范畴中拥有唯一的单位与余单位见证”，却并未给出相应的自然变换。

这就是 [`AP-030 UniversalPropertyViolation`](./anti-patterns/mtac.md#ap-030)。

## 2. MTAC 原语集 {#2-the-mtac-primitive-set}

Verum 的内核内置了七个 MTAC 原语：

```verum
public type TimePoint is { value: Int };

public type Decision is {
    point:           TimePoint,
    by_observer:     Observer,
    proposition:     ArchProposition,
    modality:        ModalAssertion,
};

public type Observer is
    | Architect
    | Auditor
    | Developer
    | Operator
    | Adversary;

public type ModalAssertion is
    | Necessarily(prop: ArchProposition)        // □ P
    | Possibly(prop: ArchProposition)           // ◇ P
    | Before(point: TimePoint, prop: ArchProposition)
    | After(point: TimePoint, prop: ArchProposition)
    | Counterfactually(prop: ArchProposition)
    | Intentionally(prop: ArchProposition);

public type ArchProposition is
    | InvariantHolds(name: Text)
    | CapabilityGranted(cap: Capability)
    | LifecycleAt(stage: Lifecycle)
    | Composes(a: Text, b: Text);

public type ArchEvolution is {
    decisions: List<Decision>,
};

public type CounterfactualPair is {
    base:           ArchEvolution,
    counterfactual: ArchEvolution,
};

public type AdjunctionWitness is {
    left:  Text,
    right: Text,
    proof: Text,
};
```

七个原语——它们共同构成了用于表达*何时、由谁、在何种模态下*的词汇表。

## 3. 五元观察者角色集 {#3-the-five-roster-observer-set}

MTAC 的五种规范观察者角色是完备的。每一项架构决策都精确归因于以下角色之一：

| 观察者 | 职责 |
|--------|------|
| **Architect** | 做出顶层架构决策；制定规范的 Shape 策略。 |
| **Auditor** | 依据审计协议验证决策；生成签核编年史。 |
| **Developer** | 在架构约束下实现代码；在工作范围内精化不变量。 |
| **Operator** | 运行已部署的系统；观察运行时状态。 |
| **Adversary** | 企图破坏不变量；威胁模型中的攻击者角色。 |

这些角色并*不是*权限系统——它们是一种*叙事（narrative）*纪律。即使断言同一条命题，标记为“by Operator”的决策与标记为“by Architect”的决策也是可以区分的；审计编年史会记录*是谁*做出了每一次决断，以便评审者追溯责任。

观察者角色错配会由 CVE-AH 谱带的 [`AP-036 ObserverImpersonation`](./anti-patterns/articulation.md#ap-036) 捕获，当角色 A 以角色 B 的语域发出断言时触发——例如，Developer 层级的决策在未经显式提升的情况下声称拥有 Architect 层级的权威。它不同于 [`AP-029 MissedAdjoint`](./anti-patterns/mtac.md#ap-029)：AP-029 针对架构决策触发（声称进行了重构却缺失其逆伴随），而 AP-036 则在审计编年史文本中观察者语域与断言内容不一致时触发。

## 4. 六种模态算子 {#4-the-six-modal-operators}

这六种模态算子对应于模态逻辑的一个小型片段加上两个架构领域算子：

| 算子 | 读法 | 操作含义 |
|------|------|----------|
| `Necessarily(P)` (□P) | “P 必须在所有可能世界中成立” | 强不变量；在所有执行路径上均起承重作用。 |
| `Possibly(P)` (◇P) | “P 在某个可能世界中成立” | 可达性；适用于表达“该设计允许 X”。 |
| `Before(t, P)` | “P 在时间 t 之前成立” | 时序先行约束。 |
| `After(t, P)` | “P 在时间 t 之后成立” | 时序后继约束。 |
| `Counterfactually(P)` | “P 在反事实情景下将会成立” | 桥接至[反事实引擎](./counterfactual.md)。 |
| `Intentionally(P)` | “P 因设计意图而成立” | 区分有意设计与偶发性质。 |

前四个算子属于标准模态逻辑。最后两个则是领域专用算子：`Counterfactually` 将 MTAC 与反事实引擎集成在一起，而 `Intentionally` 则用于区分“有意为之的设计”与“偶然观察到的现象”。

## 5. 诊断上下文 {#5-the-diagnostic-context}

Verum 的 `DiagnosticContext` 在既有诊断状态之外还携带七个 MTAC 专用字段：

| 字段 | 追踪内容 |
|------|----------|
| `current_observer` | 当前驱动该诊断的观察者。 |
| `time_point_lower_bound` | 该诊断适用的最早时间点。 |
| `time_point_upper_bound` | 该诊断适用的最晚时间点。 |
| `modal_assertion` | 当前位置激活的模态限定。 |
| `proposition` | 该诊断所涉及的命题。 |
| `arch_evolution` | 正在接受检查的决策序列。 |
| `counterfactual_pair` | （基准，反事实）配对（若存在）。 |

这些字段被六种 MTAC 反模式检查所消费：

| 反模式 | 消费的字段 |
|--------|------------|
| AP-027 TemporalInconsistency | `current_observer`、`time_point_*`、`proposition` |
| AP-028 CounterfactualBrittleness | `counterfactual_pair`、`modal_assertion` |
| AP-029 MissedAdjoint | `arch_evolution` |
| AP-030 UniversalPropertyViolation | `modal_assertion`、`proposition` |
| AP-031 PhantomEvolution | `arch_evolution`、`time_point_*` |
| AP-032 YonedaInequivalentRefactor | `counterfactual_pair`、`proposition`、`current_observer` |
| AP-036 ObserverImpersonation (CVE-AH) | `current_observer` |

## 6. 伴随 —— 将 `Counterfactually` 系统化 {#6-adjunctions-counterfactually-made-systematic}

`Counterfactually(P)` 模态算子是进入[伴随分析器](./adjunctions.md)的入口；该分析器能够识别**四种规范架构伴随（adjunctions）**，并报告其保持/增益清单：

- **Inline ⊣ Extract** —— 将函数内联折叠（左伴随） vs 将方法提取至独立模块（右伴随）。
- **Specialise ⊣ Generalise** —— 将泛型接口具体化（左伴随） vs 将具体接口提升为泛型（右伴随）。
- **Decompose ⊣ Compose** —— 将一个 cog 拆分为多个子 cog（左伴随） vs 将子 cog 合并为一个（右伴随）。
- **Strengthen ⊣ Weaken** —— 收紧前置条件（左伴随） vs 放宽前置条件（右伴随）。

对于每一对被识别出的伴随关系，分析器都会生成一份**保持/增益清单（preservation/gain manifest）**：哪些不变量在重构迁移中得以守恒，哪些义务被解除，哪些义务被新引入。审计编年史会归档这些清单，使项目的架构演化历史本身同样具备可审计性。

## 7. MTAC 反模式谱带 {#7-the-mtac-anti-pattern-band}

六种 MTAC 反模式（AP-027 .. AP-032）全部在 **bundle 阶段**触发——它们需要完整的项目图作为输入，包括审计编年史中决策的时序顺序。因此它们无法在增量编译期间触发。

摘要如下：

- **AP-027 TemporalInconsistency** —— 架构不变量在两个采样时间点之间未能保持成立；cog 所声明的属性在时间上不稳定。
- **AP-028 CounterfactualBrittleness** —— 判定在反事实决策替换下表现出脆弱性（同一场景中仅变更一个决策便翻转了判定结果）。
- **AP-029 MissedAdjoint** —— 声明了一项重构，却未记录其逆伴随对；该操作成为不可逆迁移。
- **AP-030 UniversalPropertyViolation** —— 做出了泛性质唯一性断言，却未给出唯一性见证。
- **AP-031 PhantomEvolution** —— 所声明的演化路径经过了一个不可满足的触发条件（某一步骤依赖于永远无法达到的条件）。
- **AP-032 YonedaInequivalentRefactor** —— 声称在 Yoneda 意义下保持观察者等价的重构实际上改变了观察者函子；外形看似相同，但观察者给出的结果并不一致。

观察者角色语域错配（如 Developer 在 Architect 语域中发出断言等）由 CVE-AH 谱带的 [`AP-036 ObserverImpersonation`](./anti-patterns/articulation.md#ap-036) 捕获，而非由 MTAC 反模式捕获——这一区分之所以重要，是因为 AP-036 作用于文本层面的语域冲突，而 MTAC 谱带作用于架构决策本身。

每一种反模式的完整规范均载于[模态-时序反模式](./anti-patterns/mtac.md)。

## 8. 实战示例 —— 一个时序契约 {#8-worked-example-a-temporal-contract}

一个真实示例：某密钥轮换系统声明*每把密钥必须在创建后的 90 天内完成轮换*。其 MTAC 编码如下：

```verum
@arch_module(lifecycle: Lifecycle.Theorem("v1.0"))
@mtac(
    decision: Decision {
        point:       TimePoint { value: 0 },           // 创建时间
        by_observer: Observer.Operator,
        proposition: ArchProposition.InvariantHolds("key_rotated"),
        modality:    ModalAssertion.Before(
            point: TimePoint { value: 90 * 86400 },    // 90 天后
            prop:  ArchProposition.InvariantHolds("key_rotated"),
        ),
    }
)
module my_app.crypto.key_rotation;
```

该注解的含义是：*Operator 负责确保 `key_rotated` 不变量在 90 天期限之前成立*。审计门禁会检查：

- 该 Decision 具有 `by_observer`（确实有——`Operator`）。✓ AP-028 不会触发。
- 模态为 `Before(90d, P)` —— 在时间上是良基的。✓ AP-031 不会触发。
- 该命题在整个项目中保持一致。✓ AP-030 不会触发。

如果 Operator 未能在 90 天内完成轮换，运行时观测将会表明该不变量在期限*之后*遭到了破坏——但架构类型系统早已将这项义务明确记录在案。这份时序契约已经成为审计编年史的一部分。

## 9. 为何 MTAC 属于 ATS-V，而非属性系统 {#9-why-mtac-is-part-of-ats-v-not-the-property-system}

一个自然的问题是：*为什么 MTAC 是架构层面的，而不是按函数粒度标注的？* 原因有二：

1. **粒度（Granularity）。** MTAC 追踪贯穿*项目全生命周期*的决策——在 v1.0 做出的决策到 v3.5 时可能依然起着承重作用。若采用逐函数的模态注解，只会成倍增加注解负担，却不会增加任何精确度。
2. **观察者归因（Observer-attribution）。** 五元观察者角色集是一个叙事性概念，适用于 *cog* 层级（或项目层级），而非函数层级。Architect 角色不会因函数不同而变化。

因此，MTAC 驻留在架构表层中：决策*每个 cog 声明一次*，归因*每项决策标注一次*。这种叙事纪律具有良好的可扩展性。

## 10. 交叉引用 {#10-cross-references}

- [MTAC 反模式（AP-027 .. AP-032）](./anti-patterns/mtac.md)
- [反事实推理](./counterfactual.md) —— 接收 `Counterfactually` 模态输入的推理引擎。
- [伴随](./adjunctions.md) —— 四种规范架构伴随。
- [审计协议](./audit-protocol.md) —— 消费 MTAC 原语的审计门禁。
- [三个正交维度](./orthogonality.md) —— 为何 MTAC 属于架构层面，而非逐函数层面。
