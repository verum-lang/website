---
sidebar_position: 12
title: "模态-时序架构演算（MTAC）"
description: "推理架构决策何时做出、由谁观察以及在何种模态下成立。六种 MAL 算子、五种规范观察者、六种反模式。"
slug: "/zh/docs/architecture-types/mtac"
locale: "zh"
canonicalId: "architecture-types/mtac"
canonicalSha256: "af567a88650a1e97"
---

# 模态-时序架构演算（MTAC） {#modal-temporal-architectural-calculus-mtac}

静态架构类型回答的是*此时此刻允许做什么*。真实系统还需要回答：*这项决策是何时做出的？*、*谁观察到了它？* 以及 *它在何种模态下成立？* **模态-时序架构演算（MTAC，Modal-Temporal Architectural Calculus）**正是 ATS-V 向分支时间、架构决策、Yoneda 观察者以及模态/时序限定方向的延伸。

经典的静态记法将架构视为形态空间（shape-space）中的单个点。MTAC 则将架构视为一个函子：

```text
arch_type<C>: TimeCategory × DecisionCategory × ObserverCategory → ShapeCategory
```

MTAC 在 `core.architecture.mtac`（镜像 `crates/verum_kernel/src/arch_mtac.rs`）中引入原语，用以强制执行一类专门的反模式检查——这类缺陷关注的是*何时*、*在哪个决策分支下*以及*面向哪类观察者*，而非仅仅关注*做什么*。六种 MTAC 反模式（`AP-027` .. `AP-032`）就位于这一层。

本页面介绍这些原语、五种规范观察者、六种模态架构逻辑（MAL，Modal Architectural Logic）算子，以及审计门禁如何消费它们。

## 1. 为何需要时序/模态层？ {#1-why-a-temporal-modal-layer}

单纯的静态类型检查无法捕获以下三类具体缺陷：

### 1.1 时序不一致 {#1-1-temporal-inconsistency}

cog 的架构性质未能在多个采样时间点之间保持稳定。在 `t₀` 时刻成立的性质，到 `t₁` 时刻发生了漂移。

示例：某 cog 的 `temporal_samples` 在 `TimePoint.Now` 记录了 `Foundation.Hott`，在 `TimePoint.Future(...)` 却记录了 `Foundation.Cubical`，且未声明显式的基础公理桥接——`Always(FoundationStable)` 不变量在整个轨迹上失败。

这就是 [`AP-027 TemporalInconsistency`](./anti-patterns/mtac.md#ap-027)。

### 1.2 反事实脆弱性 {#1-2-counterfactual-brittleness}

声明的反事实决策对未给出显式的稳定性不变量（`stability_invariants: []`），或者某项稳定性不变量仅在替换的一侧分支中成立（`HoldsBaseOnly` / `HoldsAltOnly`）。

示例：在评估两种传输或基础公理选择之间的替换时，如果未声明哪些 `ArchProposition`（例如 `PublicApiUnchanged` 或 `FoundationStable`）必须在替换中存活下来，便等于在缺乏证据的前提下声称稳定。

这就是 [`AP-028 CounterfactualBrittleness`](./anti-patterns/mtac.md#ap-028)。

### 1.3 泛性质违背 {#1-3-universal-property-violation}

做出了泛性质（universal-property）唯一性声明，却未提供唯一性见证（设置了 `claimed_universal_property`，而 `uniqueness_witness: None`）。如果不展示该见证，cog 便无法充当 Yoneda 规范模型。

示例：某 cog 声称某项分解满足泛性质唯一性保证，却未提供用于核销唯一性的 `uniqueness_witness` 标识符。

这就是 [`AP-030 UniversalPropertyViolation`](./anti-patterns/mtac.md#ap-030)。

## 2. MTAC 原语集 {#2-the-mtac-primitive-set}

Verum 的 `core.architecture.mtac` 模块（镜像 `verum_kernel::arch_mtac`）定义了规范的 MTAC 类型：

```verum
public type TimePoint is
    | Past(Int)              // Unix 纪元秒数（具体过去时刻）
    | Now                    // 当前时刻
    | Future(Int)            // 预测时间戳
    | Counterfactual(Text);  // 替代历史分支标签

public type DecisionOption is {
    name: Text,
    description: Text,
};

public type Decision is {
    name: Text,
    options: List<DecisionOption>,
    chosen: Maybe<DecisionOption>,
    depends_on: List<Text>,
};

public type Observer is
    | EndUser(Text)          // 类别
    | PeerCog(Text)          // 模块路径
    | Stakeholder(Text)      // 角色
    | Auditor(Text)          // 审计类别
    | Adversary(Text);       // 威胁模型

public type ArchProposition is
    | HasCapability(Text)    // 能力标签
    | FoundationStable
    | PublicApiUnchanged
    | CustomProposition(Text);

public type ModalAssertion is
    | Necessity(ArchProposition)                             // □ A
    | Possibility(ArchProposition)                           // ◇ A
    | Eventually(ArchProposition)                            // ◇F A
    | Always(ArchProposition)                                // □G A
    | Until(ArchProposition, ArchProposition)                // A U B
    | CounterfactualImpl(ArchProposition, ArchProposition);  // A ⇨ B

public type ComplexityClass is
    | Trivial
    | Linear
    | Quadratic
    | ArchitecturalRedesign
    | Rewrite;

public type Reversibility is
    | AdjointReversible
    | Irreversible
    | BoundedReversible(Int);  // 窗口秒数

public type ArchEvolution is {
    trigger: Text,
    expected_time: TimePoint,
    cost_class: ComplexityClass,
    reversibility: Reversibility,
};

public type CounterfactualPair is {
    name: Text,
    base: Decision,
    alternative: Decision,
    stability_invariants: List<ArchProposition>,
};

public type AdjunctionWitness is {
    forward_name: Text,
    backward_name: Text,
    preserved: List<ArchProposition>,
    gained: List<ArchProposition>,
};
```

`TimePoint` 构成一个非线性偏序（而非严格全序）：`time_point_precedes` 规定 `Past(a) <= Past(b) < Now < Future(c) <= Future(d)`，而不同的 `Counterfactual(branch)` 标签彼此不可比（`time_counterfactual_branches_isolated()`）。

在内核侧（`verum_kernel::arch_mtac`），`ModalAssertion::Counterfactual` 与 `ArchProposition::Custom` 使用带有相同标签（`"counterfactual"` 与 `"custom"`）的具名结构体字段，并由 `crates/verum_kernel/tests/k_arch_v_alignment.rs` 在两侧加以锚定。

## 3. 五元观察者名册 {#3-the-five-roster-observer-set}

MTAC 的五种规范观察者类别是完备的，由 `observer_full_canonical_roster()` 返回（数量由 `observer_roster_size_invariant()` 锚定为 5）。根据应用于架构的算法化 Yoneda 引理，一个 cog 的 `ModuleShape` 由它在全部五种观察者上的投影唯一刻画（参见 `core.architecture.yoneda.ShapeObservation`）：

| 观察者 | 标签 | 投影表层 |
|--------|------|----------|
| **`EndUser(kind)`** | `end_user` | 公开接口：`exposes` + `lifecycle`。 |
| **`PeerCog(module_path)`** | `peer_cog` | 组合归属关系 + 边界能力（`requires`、`exposes`）。 |
| **`Stakeholder(role)`** | `stakeholder` | 部署级剖面：`at_tier`、`foundation`、`lifecycle`、持久化能力。 |
| **`Auditor(audit_kind)`** | `auditor` | 完整 `ModuleShape` 投影（最严格的观察者）。 |
| **`Adversary(threat_model)`** | `adversary` | 攻击面：`exposes` + 出站网络 / 执行能力。 |

这些观察者*不是*运行时权限系统——它们是用于 Yoneda 等价性判定与审计归因的可表函子投影。只有当完整五元名册中的每一位观察者都达成一致时，一次重构才属于 Yoneda 等价（`AT-3` 封堵 `kernel_arch_yoneda_canonical_roster_complete` 会拒绝经挑选的观察者子集）。

审计编年史散文中的观察者语域错配由 CVE-AH 谱带的 [`AP-036 ObserverImpersonation`](./anti-patterns/articulation.md#ap-036) 捕获：当某种观察者角色以相冲突的语域发出断言时触发（例如 `EndUser` 观测以审计员或架构法则的语域作出断言）。这与 [`AP-029 MissedAdjoint`](./anti-patterns/mtac.md#ap-029) 不同，后者针对声明了架构重构却缺失其逆伴随的情形触发。

## 4. 六种模态算子 {#4-the-six-modal-operators}

六种 `ModalAssertion` 算子构成了**模态架构逻辑（MAL，Modal Architectural Logic）**——结合了两个 S4/S5 模态算子、三个 LTL 时序算子以及一个反事实蕴含算子：

| 算子 | 记法 | 分类 | 操作含义 |
|------|------|------|----------|
| `Necessity(A)` | `□ A` | 模态（`modal_is_modal`） | `A` 必须在所有可能的未来 / 决策分支中成立。 |
| `Possibility(A)` | `◇ A` | 模态（`modal_is_modal`） | `A` 在至少一个可能的未来 / 决策分支中成立。 |
| `Eventually(A)` | `◇F A` | 时序（`modal_is_temporal`） | `A` 在某个未来的 `TimePoint` 成立。 |
| `Always(A)` | `□G A` | 时序（`modal_is_temporal`） | `A` 在所有未来的 `TimePoint` 均成立。 |
| `Until(A, B)` | `A U B` | 时序（`modal_is_temporal`） | `A` 持续成立直至 `B` 成立。 |
| `CounterfactualImpl(A, B)` | `A ⇨ B` | 反事实（既非模态亦非时序） | 若在替代决策下 `A` 成立，则 `B` 将成立；桥接至[反事实引擎](./counterfactual.md)。 |

可靠性锚点 `modal_temporal_disjoint()` 强制规定 `modal_is_modal` 与 `modal_is_temporal` 在全部六个变体上严格不相交，而 `CounterfactualImpl` 独立占据自身的分支。

## 5. 诊断上下文 {#5-the-diagnostic-context}

内核的 `verum_kernel::arch_anti_pattern::DiagnosticContext` 承载供 bundle 阶段检查器消费的 MTAC 输入槽位：

| `DiagnosticContext` 字段 | 类型（内核侧） | 追踪内容 |
|--------------------------|----------------|----------|
| `temporal_samples` | `Vec<(TimePoint, Shape)>` | 跨时间点采样的形态，用于检查时序稳定性。 |
| `counterfactual_pairs` | `Vec<CounterfactualPair>` | 决策替换对及其声明的 `stability_invariants`。 |
| `refactorings_without_adjoint` | `Vec<String>` | 声明了但未提供逆伴随见证的重构。 |
| `claimed_universal_property` | `Option<String>` | 附加到该 cog 的泛性质唯一性声明。 |
| `uniqueness_witness` | `Option<String>` | 用于核销 `claimed_universal_property` 的见证项。 |
| `declared_evolutions` | `Vec<ArchEvolution>` | 声明的未来演化路径及其触发条件字符串。 |
| `yoneda_observer_diff` | `Vec<(Observer, bool)>` | 声称为 Yoneda 等价重构的逐观察者一致标志。 |

每一种 MTAC 反模式消费各自专属的槽位，而 CVE-AH 谱带中的 `AP-036` 则消费 `observer_role_register_mismatches`：

| 反模式 | 消费的字段 |
|--------|------------|
| AP-027 TemporalInconsistency | `temporal_samples` |
| AP-028 CounterfactualBrittleness | `counterfactual_pairs` |
| AP-029 MissedAdjoint | `refactorings_without_adjoint` |
| AP-030 UniversalPropertyViolation | `claimed_universal_property`、`uniqueness_witness` |
| AP-031 PhantomEvolution | `declared_evolutions` |
| AP-032 YonedaInequivalentRefactor | `yoneda_observer_diff` |
| AP-036 ObserverImpersonation (CVE-AH) | `observer_role_register_mismatches` |

## 6. 伴随 —— 作为类型化转换的重构 {#6-adjunctions-refactoring-as-typed-transformation}

`AdjunctionWitness` 是进入[伴随分析器](./adjunctions.md)的入口；该分析器能够识别**四种规范架构伴随（adjunctions）**（外加 `CustomAdjunction(Text)`），并报告其保持/增益清单：

- **Inline ⊣ Extract**（`InlineExtract`）—— 将模块/辅助函数内联折叠（左伴随） vs 将其提取至独立 cog（右伴随）。
- **Specialise ⊣ Generalise**（`SpecialiseGeneralise`）—— 将泛型接口具体化（左伴随） vs 将具体接口提升为泛型（右伴随）。
- **Decompose ⊣ Compose**（`DecomposeCompose`）—— 将一个 cog 拆分为多个子 cog（左伴随） vs 将子 cog 合并为一个（右伴随）。
- **Strengthen ⊣ Weaken**（`StrengthenWeaken`）—— 收紧 `preserves` 中的边界不变量（左伴随） vs 放宽它们（右伴随）。

对于每一对被识别出的伴随关系，分析器都会验证镜像对称性（`adjunction_witness_is_adjoint_of(f, g)`）并生成一份**保持/增益清单（preservation/gain manifest）**（`PreservedCoverage` 与 `GainedCoverage`）。审计编年史会归档这些清单，使项目的架构演化历史本身同样具备可审计性。

## 7. MTAC 反模式谱带 {#7-the-mtac-anti-pattern-band}

六种 MTAC 反模式（`AP-027` .. `AP-032`）全部在 **bundle 阶段**触发——它们需要跨越整个项目图提供的多时间点采样、决策对、重构见证或观察者投影，而不是单一静态模块 AST。

摘要如下：

- **AP-027 TemporalInconsistency** —— `temporal_samples` 中两个或更多采样时间点之间发生基础公理集漂移（错误）。
- **AP-028 CounterfactualBrittleness** —— `CounterfactualPair` 声明了空的 `stability_invariants` 列表（警告）。
- **AP-029 MissedAdjoint** —— 声明了一项重构，却未记录其逆伴随对（警告）。
- **AP-030 UniversalPropertyViolation** —— 做出了泛性质唯一性断言，但 `uniqueness_witness: None`（错误）。
- **AP-031 PhantomEvolution** —— 声明的 `ArchEvolution` 具有空触发器或 `"never"` 触发器（警告）。
- **AP-032 YonedaInequivalentRefactor** —— 声称为 Yoneda 等价的重构改变了 `yoneda_observer_diff` 中至少一个观察者投影（错误）。

审计编年史散文中的观察者角色语域错配由 CVE-AH 谱带的 [`AP-036 ObserverImpersonation`](./anti-patterns/articulation.md#ap-036) 捕获，而非由 MTAC 反模式捕获。

每一种反模式的完整规范均载于[模态-时序反模式](./anti-patterns/mtac.md)。

## 8. 实战示例 —— 演化与模态承诺 {#8-worked-example-evolution-and-modal-commitments}

直接在 Verum 代码中使用 `core.architecture.mtac` 数据类型，声明已决定的密钥轮换决策、可逆演化路径以及反事实稳定性配对：

```verum
mount core.architecture.mtac.{
    ArchEvolution,
    ArchProposition,
    ComplexityClass,
    CounterfactualPair,
    Decision,
    DecisionOption,
    Reversibility,
    TimePoint,
};

public fn key_rotation_evolution() -> ArchEvolution {
    ArchEvolution {
        trigger:       "key_age_exceeds_90_days",
        expected_time: TimePoint.Future(90 * 86400),
        cost_class:    ComplexityClass.Linear,
        reversibility: Reversibility.BoundedReversible(3600),
    }
}

public fn rotation_counterfactual() -> CounterfactualPair {
    let opt_90d = DecisionOption {
        name:        "rotate_90d",
        description: "Rotate signing keys every 90 days",
    };
    let opt_30d = DecisionOption {
        name:        "rotate_30d",
        description: "Rotate signing keys every 30 days",
    };
    CounterfactualPair {
        name: "rotation_cadence",
        base: Decision {
            name:       "key_cadence",
            options:    [opt_90d, opt_30d],
            chosen:     Maybe.Some(opt_90d),
            depends_on: [],
        },
        alternative: Decision {
            name:       "key_cadence",
            options:    [opt_90d, opt_30d],
            chosen:     Maybe.Some(opt_30d),
            depends_on: [],
        },
        stability_invariants: [
            ArchProposition.FoundationStable,
            ArchProposition.PublicApiUnchanged,
        ],
    }
}
```

MTAC 检查针对这些数据验证以下事项：

- `trigger` 非空且不为 `"never"`（`"key_age_exceeds_90_days"`）—— `AP-031 PhantomEvolution` 不会触发。
- `stability_invariants` 非空（`FoundationStable`、`PublicApiUnchanged`）—— `AP-028 CounterfactualBrittleness` 不会触发。
- 两个 `Decision` 值均已决议到已声明选项（`decision_is_resolved` 返回 `true`）。

在属性层面，`verum_kernel::arch_parse::parse_mtac_decision` 还支持解析使用无参变体名称的辅助 `@mtac_decision(...)` 形式（`TimePoint.Now`、五种 `Observer` 名称中的任意一种、`ArchProposition.FoundationStable` / `PublicApiUnchanged`，以及六种 MAL 模态中的任意一种）：

```verum
@mtac_decision(
    point:       TimePoint.Now,
    by_observer: Observer.Auditor,
    proposition: ArchProposition.FoundationStable,
    modality:    ModalAssertion.Always,
)
public fn rotate_signing_keys() -> Result<(), Text>;
```

## 9. 为何 MTAC 属于 ATS-V，而非属性系统 {#9-why-mtac-is-part-of-ats-v-not-the-property-system}

一个自然的问题是：*为什么 MTAC 是架构层面的，而不是按函数粒度标注的？* 原因有二：

1. **粒度（Granularity）。** MTAC 追踪贯穿*项目全生命周期*的决策与演化路径——在 v1.0 做出的基础公理或组合决策到 v3.5 时可能依然起着承重作用。若采用逐函数的模态注解，只会成倍增加注解负担，却不会增加任何精确度。
2. **观察者投影（Observer projections）。** 规范的五元观察者名册（`EndUser`、`PeerCog`、`Stakeholder`、`Auditor`、`Adversary`）对 cog 的 `ModuleShape`（`exposes`、`requires`、`foundation`、`at_tier`、`lifecycle`、`composes_with`）进行投影。这些投影本质上属于 cog 层级与语料库层级。

因此，MTAC 驻留在架构表层中：决策、演化与观察者等价性均基于 Shape 进行检查，并记录在审计编年史中。

## 10. 交叉引用 {#10-cross-references}

- [MTAC 反模式（AP-027 .. AP-032）](./anti-patterns/mtac.md)
- [反事实推理](./counterfactual.md) —— 对 `CounterfactualPair` 与 `InvariantStatus` 求值的推理引擎。
- [伴随](./adjunctions.md) —— 四种规范架构伴随。
- [审计协议](./audit-protocol.md) —— 消费 MTAC 原语的审计门禁（`--counterfactual`、`--adjunctions`、`--yoneda`、`--bundle`）。
- [操作化](./operationalisation.md) —— `core.architecture.mtac` 中的纯数据 MTAC 辅助函数与可靠性锚点。
- [三个正交维度](./orthogonality.md) —— 为何 MTAC 属于架构层面，而非逐函数层面。
