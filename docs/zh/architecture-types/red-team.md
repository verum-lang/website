---
sidebar_position: 91
title: "对抗性威胁建模——已封堵的攻击向量"
description: "针对 ATS-V 架构类型系统的十种显式攻击向量（5 种接口层 + 5 种 CVE-AH 频带）、击破它们的封闭公理，以及该目录背后的对抗性威胁建模规范。"
slug: "/zh/docs/architecture-types/red-team"
locale: "zh"
canonicalId: "architecture-types/red-team"
canonicalSha256: "38ef85c6c9fc530c"
---

# 对抗性威胁建模——已封堵的攻击向量 {#adversarial-threat-modelling-closed-attack-vectors}

一个只能捕捉无心之失的类型系统是必要的，但并不充分。编写 `@arch_module(...)`
声明的攻击者会不断试探边界：哪些检查仅在接口表面即可判定，哪些依赖内核状态，哪些则悄然缺席。
本页记录了针对 ATS-V 的十种规范攻击向量——五种针对规范接口层（AT-1..AT-5），五种针对
[CVE 架构](./cve/overview.md)的关键支撑概念（AT-6..AT-10）——以及击破它们的封闭公理和用于枚举新向量的威胁建模规范。

## 攻击向量 AT-1——能力本体伪造 {#attack-vector-at-1-capability-ontology-forgery}

**场景构造。**
恶意 cog 声明了一种未注册的自定义能力：

```verum
@arch_module(
    exposes: [
        Capability.Custom("admin"),
    ],
)
module evil.cog;
```

在 `core.architecture.types` 中，自定义能力使用 `Capability.CustomCapability(Text)`，在内核侧镜像为 `verum_kernel::arch::Capability::Custom { tag, schema }` 并携带 `CapabilitySchema` 记录（`description`、`transfers_privilege`、`subsumed_by`）。在解析期，`@arch_module(...)` 会将 `Capability.Custom("admin")`（以及任何无法识别的能力表达式）解析为带有保守默认模式（`transfers_privilege: false`）的 `verum_kernel::arch::Capability::Custom`。

**未封堵时为何能得逞。**
当源码提供自定义标签时，内核解析器会为模式填入保守默认值，但不会对照注册表校验 `tag`。由于组合检查 `B.requires ⊆ A.exposes` 按标签名称匹配自定义能力，要求同一未注册 `"admin"` 标签的下游 cog 会毫无报错地通过组合检查，从而让任意自定义能力名称绕过本体审查。

**封堵机制。**
`core.architecture.anti_patterns` 中的公理 `kernel_arch_capability_ontology_check`（由 `verum_kernel::arch_anti_pattern` 中的 `check_capability_ontology_v` 实现）要求每个自定义能力标签都必须出现在 `core.architecture.capability_ontology.ATS_V_CANONICAL_CAPABILITIES`（或所提供的语料库扩展注册表）中。无论 `strict` 标志为何，未注册标签都会在 ATS-V 阶段表现为 `AP-001 CapabilityEscalation`（`ATS-V-AP-001`，`Severity.Error`）。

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

`[T]` Theorem 状态向每一位审查者以及每一个引用该 cog 的其他 cog 传递着“已完整证明、关键支撑”的信号（`AP-009` 将 `Theorem` 视为最高位阶，意味着低位阶 cog 可以安全地依赖它）。

**未封堵时为何能得逞。**
基础的 `AP-010 CveIncomplete` 检查仅在 `strict: true` 时发出硬错误。在软模式下，缺失的 CVE 维度原本只会保持为警告，从而放行构建。忽略软模式警告的审查者会看到一份带有 `[T]` 声明的绿色构建，而其三个 CVE 维度——可构造见证（Constructive witness）、可验证策略（Verifiable strategy）与可执行制品（Executable artefact）——实际上全数缺席。

**封堵机制。**
公理 `kernel_arch_theorem_cve_required`（由 `check_theorem_cve_required_v` 实现）规定：对于任何缺少完整 CVE 闭包三元组（`closure_degree < 3`）的 `Lifecycle.Theorem(...)` 声明，无论 `strict` 标志为何，均将 `AP-010 CveIncomplete` 提升为 `Severity.Error`。“`Theorem` 蕴含完整 CVE+ 闭包”这一语义约束优先于严格模式开关。

## 攻击向量 AT-3——米田等价性伪造 {#attack-vector-at-3-yoneda-equivalence-forgery}

**场景构造。**
某个 cog 提交了一份 Yoneda 判定结果，仅凭单项精心挑选的一致性就宣称两个 Shape 等价：

```verum
fn forged_verdict(auditor_view: ShapeObservation) -> YonedaVerdict {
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
}
```

`Auditor` 观察者投影的是完整 Shape，因此其一致在结构上看似很强——但精心挑选的单观察者列表仍然省略了来自其余观察者（`EndUser`、`PeerCog`、`Stakeholder`、`Adversary`）的独立检查。

**未封堵时为何能得逞。**
`YonedaVerdict` 记录允许包含任意 `ObserverAgreement` 条目列表。空列表会产生 `equivalent: false`（由 `yoneda_verdict_equivalent_predicate` 强制保证），但包含单个元素且 `equivalent: true` 的列表在结构上是良类型的。

**封堵机制。**
公理 `kernel_arch_yoneda_canonical_roster_complete`（由 `check_yoneda_canonical_roster_complete_v` 实现）要求每一份宣称等价的判定都必须覆盖完整的规范五观察者名录（`end_user`、`peer_cog`、`stakeholder`、`auditor`、`adversary`）。不完整的名录会表现为 `AP-032 YonedaInequivalentRefactor`（`ATS-V-AP-032`，`Severity.Error`）。该公理与 `core.architecture.mtac` 中的 `observer_full_canonical_roster()` 配合使用。

## 攻击向量 AT-4——组合路径遍历 {#attack-vector-at-4-composition-path-traversal}

**场景构造。**
某个 cog 声明如下：

```verum
@arch_module(
    composes_with: ["./../some-cog"],
)
module sus.cog;
```

`composes_with` 字段类型为 `List<Text>`，在 Shape 记录内部没有路径语法限制。攻击者提供路径遍历风格的字符串，试探路径解析是否会越出预期的模块层级目录。

**未封堵时为何可能得逞。**
ATS-V 本身将 `composes_with` 视为不透明模块名称，并对解析后的 Shape 检查组合关系。路径解析发生在模块加载器中，位于架构类型边界之外。

**封堵状态。**
超出 ATS-V 本身的作用域范围。模块解析与路径遍历加固位于模块加载器（`verum_modules`）中。ATS-V 阶段将 `composes_with` 中的每一项视为待查找的名称；将查找限制在模块图内部是加载器的职责。此处记录该向量以保持威胁模型的完整性。

## 攻击向量 AT-5——`consumes` 字段注入 {#attack-vector-at-5-consumes-field-injection}

**场景构造。**
某个 cog 声明如下：

```verum
@arch_module(
    consumes: ["'; DROP TABLE--", "very_legitimate"],
)
module exploit.cog;
```

`consumes: List<Text>` 字段承载资源消耗条目。下游的燃料/资源计量（gas accounting）与审计消费者预期的是结构化的 `<resource>/<N> <unit>` 条目，而非任意字符串。

**未封堵时为何能得逞。**
若不对 `List<Text>` 条目施加格式约束，`arch_parse` 会接受任意字符串字面量并将其原样传递至下游。

**封堵机制。**
公理 `kernel_arch_consumes_format_check`（由 `check_consumes_format_v` 实现）要求每一项都必须匹配 `<resource_kind>/<positive_integer> <unit>`，其中 `<positive_integer>` 是不含前导零的严格正十进制整数，而 `<unit>` 属于封闭集合 `{bytes, ops, ms, ns}`。格式违例会在任何下游消费者处理该值之前，于 ATS-V 阶段表现为 `AP-025 DeclarationDrift`（`ATS-V-AP-025`，`Severity.Error`）。

## 攻击向量 AT-6——已撤回引用的洗白 {#attack-vector-at-6-retracted-citation-laundering}

**场景构造。**
恶意 cog 引用了 `[✗] Retracted` 库代码：

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    composes_with: ["legacy.crypto.des_v1"],  // 声明为 Retracted
)
module evil.payment;
```

依据 CVE，引用方 cog 为 `[T]` Theorem，而被引用的 cog 为 `[✗]` Retracted 并附有记录在案的撤回原因。

**未封堵时为何能得逞。**
`AP-009 LifecycleRegression` 泛泛地针对位阶回退触发（`[✗]` 的位阶为 0），这可能诱使作者通过将引用方 cog 降级到更低的生命周期位阶（如 `[H]`）来消除位阶差距，而非真正移除对已撤回模块的依赖。

**封堵机制。**
[`AP-033 RetractedCitationUse`](./anti-patterns/articulation.md#ap-033)（内核消解 `kernel_arch_retracted_citation_check`，由 `check_retracted_citation_use` 实现）会检查 `cited_lifecycles`，只要任何非撤回状态的 cog 引用了 `Lifecycle.Retracted(...)` cog——无论引用方自身的位阶为何——均以 `Severity.Error` 拒绝。诊断信息会指明被引用的已撤回 cog，并指导移除依赖或迁移至其声明的替代项（仅另一个 `Lifecycle.Retracted(...)` cog 可链接至已撤回的编年史条目）。

## 攻击向量 AT-7——作为静默 CVE 违例者的 Hypothesis {#attack-vector-at-7-hypothesis-as-silent-cve-violator}

**场景构造。**
一个研究型 cog 声明为 `[H]` 但没有提供成熟化计划：

```verum
@arch_module(
    lifecycle: Lifecycle.Hypothesis(ConfidenceLevel.High),
    // 没有 @plan(...) 属性
)
module my_app.experimental.zk_proof;

public fn prove(witness: List<Byte>) -> List<Byte> {
    witness
}
```

下游 cog 引用了 `my_app.experimental.zk_proof`。`AP-009 LifecycleRegression` 会拒绝 `[T]` 引用 `[H]`，但作者可以在下游模块中不断传播 `[H]`，却始终不提供通往可验证制品的成熟化路径。

**未封堵时为何能得逞。**
依据 [CVE 七符号分类体系](./cve/seven-symbols.md#3-5-h-hypothesis-speculative-with-a-plan)，`[H]` Hypothesis 承担着对清晰表述成熟化路径的**结构性承诺**。缺少 `@plan(...)` 时，该 cog 在运行实操上等同于 `[I]` Interpretation（CVE 违例者），在语法外观上却伪装成 `[H]`。

**封堵机制。**
[`AP-034 HypothesisWithoutMaturationPlan`](./anti-patterns/articulation.md#ap-034)（内核消解 `kernel_arch_hypothesis_plan_check`，由 `check_hypothesis_without_maturation_plan` 实现）会对照 `DiagnosticContext.has_plan_attribute` 检查每一个 `Lifecycle.Hypothesis(...)` cog：在 `strict: true` 时发出 `Severity.Error`，在 `strict: false` 时发出 `Severity.Warning`，要求要么提供显式 `@plan(...)` 属性，要么显式降级为 `Lifecycle.Interpretation("...")`。

## 攻击向量 AT-8——审计无限打磨 {#attack-vector-at-8-audit-infinite-polish}

**场景构造。**
一个 cog 声明了 `strict: true` 以触发严格审计门禁，却未声明 `Purpose`：

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    strict: true,
    cve_closure_C: "scratch_witness",
    cve_closure_V_strategy: VerifyStrategy.Formal,
    cve_closure_E: "scratch_main",
    // 省略 declarations（Maybe.None）
)
module my_app.scratch;
```

若未声明终止判据，接连不断的审计轮次便缺乏判断该 cog 何时可以收敛封版的有界目标。

**未封堵时为何能得逞。**
依据在[审计协议 §0](./audit-protocol.md#purpose-termination)中落地的 [CVE 审计终止规范](./cve/overview.md#purpose-disclosure)，缺少已声明 `Purpose` 的审计没有停机判据，会退化为永无止境的吹毛求疵。

**封堵机制。**
[`AP-037 BoundlessAudit`](./anti-patterns/articulation.md#ap-037)（内核消解 `kernel_arch_boundless_audit_check`，由 `check_boundless_audit` 实现）会在严格模式下对任何 `declarations` 或 `declarations.purpose` 为 `Maybe.None` 的 `ModuleShape`（内核侧 `Shape`）触发 `Severity.Error`。修复措施要求声明 `Purpose { role, k_min, v_min, e_min }`，使审计在达到所配置的 K/V/E 阈值后即可终止闭合。

## 攻击向量 AT-9——通用基底伪装 {#attack-vector-at-9-universal-substrate-disguise}

**场景构造。**
某个 cog 在严格模式下宣称具有架构定律地位，却未披露其运行于哪一种认知基底（cognitive substrate）之下：

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    foundation: Foundation.ZfcTwoInacc,
    strict: true,
    cve_closure_C: "law_witness",
    cve_closure_V_strategy: VerifyStrategy.Formal,
    cve_closure_E: "law_main",
    // 省略 declarations.substrate
)
module my_app.universal_law;
```

缺少显式基底披露时，严格模式下的 `[T]` 宣称会表现得仿佛普遍适用于所有领域——包括 CVE 的分析分解模式并不原生适用的领域。

**未封堵时为何能得逞。**
依据 [CVE 认知基底披露规范](./cve/overview.md#substrate-disclosure)，省略 `substrate` 掩盖了评估该宣称所依据的运行模式，从而导致跨语域误用。

**封堵机制。**
[`AP-038 ImplicitSubstrate`](./anti-patterns/articulation.md#ap-038)（内核消解 `kernel_arch_implicit_substrate_check`，由 `check_implicit_substrate` 实现）会对每一个严格模式下 `declarations.substrate` 为 `Maybe.None` 的 `Lifecycle.Theorem(...)` cog 触发 `Severity.Error`。显式声明 `CognitiveSubstrate` 可将该宣称限定在其所声明的运行模式之内。

## 攻击向量 AT-10——锚定过度延伸 {#attack-vector-at-10-anchoring-overextension}

**场景构造。**
某个 cog 在自定义的非 CHL 基础上将非 CHL 领域（例如制度治理程序）形式化为 `[T]` Theorem，却未声明其平行的 `FormalAnchoring`：

```verum
fn institutional_shape() -> ModuleShape {
    let mut s = shape_default_for_unannotated();
    s.lifecycle = Lifecycle.Theorem("v1.0");
    s.foundation = Foundation.CustomFoundation("institutional_design", "governance-rfc");
    s.declarations = Maybe.None;    // 未声明 FormalAnchoring
    s
}
```

六种内置 CHL 基础（`ZfcTwoInacc`、`Cic`、`Mltt`、`Hott`、`Cubical`、`Eff`）栖居于 Curry-Howard-Lawvere 锚定（逻辑 ↔ 类型 ↔ 范畴）之中。锚定于 CHL 之外的领域——如 `InstitutionalDesign`、`ControlTheory`、`AutomataTheory` 或 `DistributedProtocols`——具有各自不同的形式化锚定边界。

**未封堵时为何能得逞。**
依据 [CVE 形式化锚定边界](./cve/overview.md#anchoring-disclosure)，在某领域建立形式化锚定之前适用方法论 CVE，建立之后适用已锚定形式化 CVE。若缺少显式的 `FormalAnchoring`，自定义的非 CHL `[T]` 制品就会静默宣称已锚定形式化语义，却不指明其锚定传统。

**封堵机制。**
[`AP-039 AnchoringOverextension`](./anti-patterns/articulation.md#ap-039)（内核消解 `kernel_arch_anchoring_overextension_check`，由 `check_anchoring_overextension` 实现）会对任何基础位于六种内置 CHL 变体（`ZfcTwoInacc`、`Cic`、`Mltt`、`Hott`、`Cubical`、`Eff`）之外——即 `Foundation.CustomFoundation(...)`——且 `declarations.anchoring` 为 `Maybe.None` 的 `Lifecycle.Theorem(...)` Shape 触发（`strict: true` 时为 `Severity.Error`，`strict: false` 时为 `Severity.Warning`）。请注意，`verum_kernel::arch_parse::parse_foundation` 目前在 `@arch_module(...)` 上仅解析六种内置 CHL 变体；每当 `verum_kernel::arch::Foundation::Custom` Shape 进入内核反模式检查时，`AP-039` 都会强制守住该边界。

## 新向量的添加流程 {#how-new-vectors-get-added}

`core.architecture.anti_patterns` 中的规范目录涵盖 46 条反模式（`AP-001..AP-046`），其中包括自指封闭检查（`AP-040 SelfReferenceWithoutOperator`）以及证明诚实性频带（`AP-041..AP-046`）。满足以下条件时，新的威胁向量会被纳入目录：

1. 审查者或研究者演示出当前检查尚未覆盖的伪造、绕过或权限提升路径。
2. 编写回归测试，在未打补丁的构建上复现该失败。
3. 在 `core.architecture.anti_patterns` 中添加一条具有稳定名称（`kernel_arch_*_check`）的封闭公理，并以向量编号（`AT-N`）交叉引用。
4. 内核在 `verum_kernel::arch_anti_pattern` 中实现该检查，并注册对应的内建派发桥接。
5. 扩展跨侧锁定测试（`crates/verum_kernel/tests/k_arch_v_alignment.rs`），将新的公理与反模式编号纳入覆盖范围。

## 交叉引用 {#cross-reference}

- [反模式目录总览](./anti-patterns/overview.md)
- [可操作化接口](./operationalisation.md)
- [能力本体](./primitives/capability.md)
