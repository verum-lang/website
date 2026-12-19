---
sidebar_position: 91
title: "对抗性威胁建模——已封堵的攻击向量"
description: "针对 ATS-V 架构类型系统的十种显式攻击向量（5 种接口层 + 5 种 CVE-AH 频带）、击破它们的封闭公理，以及该目录背后的对抗性威胁建模规范。"
slug: "/zh/docs/architecture-types/red-team"
locale: "zh"
canonicalId: "architecture-types/red-team"
canonicalSha256: "8c1d3a283997d97c"
---

# 对抗性威胁建模——已封堵的攻击向量 {#adversarial-threat-modelling-closed-attack-vectors}

一个只能捕捉无心之失的类型系统是必要的，但并不充分。编写 `@arch_module(...)`
声明的攻击者会不断试探边界：哪些检查仅在接口表面即可判定，哪些依赖内核状态，哪些则悄然缺席。
本页记录了针对 ATS-V 的十种规范攻击向量——五种针对规范接口层（AT-1..AT-5），五种针对
[CVE 架构](./cve/overview.md)的关键支撑概念（AT-6..AT-10）——以及击破它们的封闭公理和用于枚举新向量的威胁建模规范。

## 攻击向量 AT-1——能力本体伪造 {#attack-vector-at-1-capability-ontology-forgery}

**场景构造。**
恶意 cog 声明如下：

```verum
@arch_module(
    exposes: [
        Capability.Custom {
            tag: "admin",
            schema: CapabilitySchema {
                description: "admin access",
                transfers_privilege: true,
                subsumed_by: [],
            },
        },
    ],
)
module evil.cog;
```

内联声明的 `transfers_privilege: true`
若不加限制，便会凭空伪造出一种下游 cog 盲目信任的高权限能力。

**未封堵时为何能得逞。**
当 cog 源码省略字段时，内核解析器会填入保守默认值，但不会对照任何注册表校验 `tag`。`B.requires ⊆ A.exposes`
检查基于标签的字符串相等性执行，因此下游声明了 `requires: [Capability.Custom { tag: "admin", ... }]`
的 cog 会毫无报错地通过组合检查。

**封堵机制。**
`core.architecture.anti_patterns` 中的公理 `kernel_arch_capability_ontology_check`
要求每个带 Custom 标签的能力都必须在 `core.architecture.capability_ontology.ATS_V_CANONICAL_CAPABILITIES`
中注册（或在通过 `@arch_corpus(...)` 声明的语料库扩展注册表中注册）。未注册的标签会在任何组合检查运行之前，于 ATS-V 阶段直接引发错误。

## 攻击向量 AT-2——缺少 CVE 的 Theorem {#attack-vector-at-2-theorem-without-cve}

**场景构造。**
某个 cog 声明如下：

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    strict: false,            // 软模式
    // 省略 cve_closure_C、cve_closure_V_strategy、cve_closure_E
)
module honest_looking.cog;
```

`[T]` Theorem 状态向每一位审查者以及每一个引用该 cog 的其他 cog 传递着“已完整证明、关键支撑”的信号（AP-009 将 Theorem 视为最高位阶，意味着低位阶 cog 可以安全地依赖它）。

**未封堵时为何能得逞。**
AP-010 `CveIncomplete` 仅在 `strict = true` 时触发报错。在软模式下，缺失的 CVE 轴会被降级为警告，cog 仍可通过审计。
未留意软模式警告的审查者看到带有 `[T]` 声明的绿色构建结果，便会得出该制品具有可靠支撑的结论。
然而，CVE 三轴——可构造见证（Constructive witness）、可验证策略（Verifiable strategy）、可执行制品（Executable artefact）——正是使 Theorem 具备支撑力的核心内容；它们的缺失意味着 `[T]` 声明毫无依据。

**封堵机制。**
公理 `kernel_arch_theorem_cve_required` 规定：对于任何缺少完整 CVE 闭包三元组的 `Lifecycle.Theorem(...)`
声明，无论 `strict` 标志为何，均将 `CveIncomplete` 提升为 `Severity.Error`。“Theorem 按定义蕴含 CVE+”这一语义约束优先于严格模式开关。

## 攻击向量 AT-3——米田等价性伪造 {#attack-vector-at-3-yoneda-equivalence-forgery}

**场景构造。**
某个 cog 提交了一份 Yoneda 判定结果，仅凭单项精心挑选的一致性就宣称两个 Shape 等价：

```verum
YonedaVerdict {
    schema_version: 1,
    agreements: [
        ObserverAgreement {
            observer: Observer.Auditor("compliance"),
            status: AgreementStatus.Agree,
            base_observation: auditor_view,
            alt_observation: auditor_view,
        },
    ],
    equivalent: true,
    disagreement_count: 0,
}
```

Auditor 观察者投影的是*完整* Shape，因此其一致在结构上看似很强——最严格的观察者都同意了，其他观察者岂不也该同意？未必如此。
蓄意重构可以在保证 Auditor 看到相同字段的同时，让 EndUser 观察者看到不同的 `exposes` 列表，或让 Adversary 观察者看到不同的攻击面。

**未封堵时为何能得逞。**
`YonedaVerdict` 类型允许 `agreements` 列表中出现观察者的任意子集。空列表会产生 `equivalent: false`（既有的拒绝公理），但包含单个元素且 `equivalent: true` 的列表在结构上是被允许的。

**封堵机制。**
公理 `kernel_arch_yoneda_canonical_roster_complete` 要求 `agreements`
列表必须覆盖完整的规范五观察者名录（EndUser、PeerCog、Stakeholder、Auditor、Adversary）。
部分一致无法伪造等价性；唯有当*每一位*观察者都经过查询后，判定结果才具有约束力。该公理与返回权威名录的 `observer_full_canonical_roster()` 辅助函数配合工作。

## 攻击向量 AT-4——组合路径遍历 {#attack-vector-at-4-composition-path-traversal}

**场景构造。**
某个 cog 声明如下：

```verum
@arch_module(
    composes_with: ["./../some-cog"],
)
module sus.cog;
```

`composes_with` 字段类型为 `List<Text>`，没有内部结构校验。攻击者提供路径遍历风格的字符串，企图诱导解析器越出预期的模块层级目录。

**未封堵时为何可能得逞。**
ATS-V 本身仅将 `composes_with` 视为不透明标识符，并对解析后的 Shape 运行 `composition_check`。路径解析发生在模块加载器中——位于架构类型边界之外。

**封堵状态。**
超出 ATS-V 本身的作用域范围。模块解析与路径遍历加固位于模块加载器（`verum_modules`）中。
ATS-V 阶段将 `composes_with` 中的每一项视为待查找的名称；查找是否被限制在模块图内部是加载器的职责。此处记录该向量以保持威胁模型的完整性。

## 攻击向量 AT-5——`consumes` 字段注入 {#attack-vector-at-5-consumes-field-injection}

**场景构造。**
某个 cog 声明如下：

```verum
@arch_module(
    consumes: ["'; DROP TABLE--", "very_legitimate"],
)
module exploit.cog;
```

`consumes: List<Text>` 字段为自由格式——任何字符串都能通过。
下游的燃料/资源计量（gas-accounting）代码会从这些字符串中解析 `<resource>/<N> <unit>` 模式，并可能将它们拼接进诊断信息、审计报告或未来的 SQL 分析后端。

**未封堵时为何能得逞。**
自由格式的 `Text` 字段没有格式强制约束。`arch_parse` 解析器将每一项都视为不透明字符串。

**封堵机制。**
公理 `kernel_arch_consumes_format_check` 要求每一项必须匹配规范模式 `<resource_kind>/<positive_integer> <unit>`，其中单位必须属于封闭集合 `{bytes, ops, ms, ns}`。
格式违例会在任何下游消费者读取该值之前，于 ATS-V 阶段表现为 AP-025 `DeclarationDrift`。

## 攻击向量 AT-6——已撤回引用的洗白 {#attack-vector-at-6-retracted-citation-laundering}

**场景构造。**
恶意 cog 引用了 `[✗] Retracted` 库代码：

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    composes_with: ["legacy.crypto.des_v1"],  // 声明为 Retracted，原因为 "weak primitive"
)
module evil.payment;
```

依据 CVE，引用方 cog 为 `[T]` Theorem；而被引用的 cog 为 `[✗]` Retracted，并附有明确原因 "weak primitive — deprecated by NIST SP 800-131A"。
朴素的 `LifecycleRegression` 检查可能会放行：`[T]` 引用了一个生命周期在活跃位阶偏序集中已不复存在的 cog。

**未封堵时为何能得逞。**
AP-009 LifecycleRegression 泛泛地针对位阶回退报错，而 `[✗]` 的位阶为 0——位阶检查确实会触发，但诊断信息并未专门呈现在其中起关键支撑作用的**撤回原因**。
审查者看到“位阶回退”后，可能会将引用方降级为 `[H]` 来“修复”问题，从而将薄弱原语传播进声明的假设中，而非彻底移除该引用。

**封堵机制。**
[`AP-033 RetractedCitationUse`](./anti-patterns/articulation.md#ap-033)
专门针对任何引用 `[✗]` 的行为触发报错，无论引用方处于何种位阶，并在诊断信息中原样呈现撤回原因。
内核消解（kernel-discharge）`kernel_arch_retracted_citation_check` 会枚举每一条 `composes_with` 边，即便引用方 cog 自身处于低位阶，只要遇到 `Lifecycle::Retracted{ .. }` 便直接拒绝——因为撤回原因本身具有关键约束意义。

## 攻击向量 AT-7——作为静默 CVE 违例者的 Hypothesis {#attack-vector-at-7-hypothesis-as-silent-cve-violator}

**场景构造。**
一个研究型 cog 声明为 `[H]` 但没有提供成熟化计划：

```verum
@arch_module(
    lifecycle: Lifecycle.Hypothesis(ConfidenceLevel.High),
    // 没有 @plan(...) 属性
)
module my_app.experimental.zk_proof;

public fn prove(...) -> ZkProof { ... }
```

下游 cog 引用了 `my_app.experimental.zk_proof`。`LifecycleRegression`
检查触发了报错（`[T]` 依赖 `[H]` 属于位阶回退），但作者通过将引用方 cog 也声明为 `[H]` 来“修复”它。于是 `[H]` cog 链条不断延伸，却始终产不出任何可验证的制品。

**未封堵时为何能得逞。**
依据 [CVE 七符号分类体系](./cve/seven-symbols.md#3-5-h-hypothesis-speculative-with-a-plan)，`[H]` Hypothesis
承担着对清晰表述成熟化路径的**结构性承诺**。缺少 `@plan(...)` 时，该 cog 在运行实操上等同于 `[I]` Interpretation（CVE 违例者），在语法外观上却伪装成 `[H]`。缺乏计划的 `[H]` 链条实际上就是静默的 CVE 坍塌。

**封堵机制。**
[`AP-034 HypothesisWithoutMaturationPlan`](./anti-patterns/articulation.md#ap-034)
对每一个缺少 `@plan(...)` 属性的 `[H]` cog 触发报错，迫使作者要么提供显式计划，要么显式降级为 `Lifecycle::Interpretation { reason: "..." }`。

## 攻击向量 AT-8——审计无限打磨 {#attack-vector-at-8-audit-infinite-polish}

**场景构造。**
一个测试 cog 声明了 `strict: true` 以触发审计门禁，但未提供任何目的（Purpose）：

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    strict: true,
    // 无 declarations / declarations: None
)
module my_app.scratch;
```

每次运行审计都会发问：“K 轴是否已完全闭合？”——每次审查都会发现新的精化空间，于是审计被反复触发，团队把审计时间当成构建时间，该 cog 永远无法收敛封版。
CI 门禁之所以标绿，仅仅是因为审计确实被调用且未报告具体失败（因为根本没有声明终止判据）。

**未封堵时为何能得逞。**
依据在[审计协议 §0](./audit-protocol.md#purpose-termination)中落地的
[CVE 审计终止规范](./cve/overview.md#purpose-disclosure)，若未声明 `Purpose`，审计便没有停机判据。协议会从审计退化为永无止境的吹毛求疵。

**封堵机制。**
[`AP-037 BoundlessAudit`](./anti-patterns/articulation.md#ap-037)
在严格模式下对任何未声明 `Purpose` 的 Shape 触发报错。修复要求 cog 明确声明其角色及 K/V/E 阈值；一旦配置达到阈值，审计即可终止闭合。

## 攻击向量 AT-9——通用基底伪装 {#attack-vector-at-9-universal-substrate-disguise}

**场景构造。**
某个 cog 宣称自己具有架构定律地位，却未披露其运行于哪一种认知基底（cognitive substrate）之下：

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    foundation: Foundation.ZfcTwoInacc,
    strict: true,
    // 缺少 declarations.substrate
)
module my_app.universal_law;
```

该 cog 的文档写道“每一件制品都必须满足此属性”——这种全称量化的散文在未显式披露基底的情况下，同时宣称适用于分析分解型（analytic-decompositional）、整体关系型（holistic-relational）、行动中心型（action-centric）与传统传承型（tradition-transmitting）领域。
依据 [CVE 认知基底披露规范](./cve/overview.md#substrate-disclosure)，这属于语域冲突：CVE 适用于分析分解型基底；其他基底各有其自身的评估准则。

**未封堵时为何能得逞。**
若无显式的基底披露，读者可能会将这一全称宣称套用到整体关系型领域（如网络成熟度、活态传统）中——而 CVE 原本并不在那里运作——从而产出看似具有决定性、实则建立在基底并不认可的语域之上的审计制品。

**封堵机制。**
[`AP-038 ImplicitSubstrate`](./anti-patterns/articulation.md#ap-038)
对每一个在严格模式下 `Shape.declarations` 省略了基底的 `[T]` cog 触发报错。
采用替代基底需要显式声明；随后，该架构定律宣称的作用域便被限定到所声明的基底之内，其适用范围也随之变得可审计。

## 攻击向量 AT-10——锚定过度延伸 {#attack-vector-at-10-anchoring-overextension}

**场景构造。**
某个 cog 在默认的 ZFC + 2-inacc 基础下将一套制度性协议形式化为 `[T]` Theorem：

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    foundation: Foundation.ZfcTwoInacc,  // CHL 领域默认值
    // 缺少 declarations.anchoring
)
module org.governance.voting_protocol;
```

该 cog 的主体描述了一个多方利益相关者投票流程——[CVE 形式化锚定边界](./cve/overview.md#anchoring-disclosure)将该领域定位在
**InstitutionalDesign** 锚定（规范结构 ↔ 决策程序 ↔ 稳定化实践）之中，而非 CHL 锚定（逻辑 ↔ 类型 ↔ 范畴）。
默认的 ZFC 基础提供了投票协议实际上并未栖居其中的“已锚定形式化 CVE”语义——其 `Theorem` 声明静默继承了它根本无法满足的 CHL 语义。

**未封堵时为何能得逞。**
依据 [CVE 形式化锚定边界](./cve/overview.md#anchoring-disclosure)，不同的形式化阶段上存在着平行的锚定体系；在某领域建立形式化锚定之前适用方法论 CVE，建立之后适用已锚定形式化 CVE。
若无显式的 `FormalAnchoring`，非 CHL 领域便会静默继承 CHL 语义。

**封堵机制。**
[`AP-039 AnchoringOverextension`](./anti-patterns/articulation.md#ap-039)
在以下情形触发报错：当 `[T]` cog 的基础位于 CHL 领域 `{ZfcTwoInacc, Cic, Mltt, Hott, Cubical, Eff}`
之外（或其基础为 `CustomFoundation { ... }`），且未声明 `FormalAnchoring` 时。
修复措施要求 cog 显式声明其锚定传统，从而将该制品准确归位到合适的方法论 CVE 与已锚定形式化 CVE 体制中。

## 新向量的添加流程 {#how-new-vectors-get-added}

威胁模型会在每个发布周期接受审查。当满足以下条件时，新向量会被纳入目录：

1. 审查者或外部研究者演示出当前目录未覆盖的伪造、绕过或权限提升路径。
2. 团队编写回归测试，在未打补丁的构建上复现该失败。
3. 在 `core.architecture.anti_patterns` 中添加一条具有稳定名称的封闭公理（检查项命名为 `kernel_arch_*_check`，交叉引用代号为 `AT-N`）。
4. 内核侧实现该检查；Verum 侧公理声明对应桥接。
5. 锁定测试扩展纳入新的公理名称；架构类型检查器的退出准则随之包含该新桥接。

因此，上述目录只是已交付封堵措施的**下界**——每个新版本都可能继续扩充。

## 交叉引用 {#cross-reference}

- [反模式目录总览](./anti-patterns/overview.md)
- [可操作化接口](./operationalisation.md)
- [能力本体](./primitives/capability.md)
