---
sidebar_position: 6
title: "CVE —— 表述卫生（L6）"
description: "保护 CVE 框架免受反哲学陷阱侵害的规范：语域禁令、自应用审计，以及针对框架自身进行检查的 L6 层。"
slug: "/zh/docs/architecture-types/cve/articulation-hygiene"
locale: "zh"
canonicalId: "architecture-types/cve/articulation-hygiene"
canonicalSha256: "98d532ff264ec4eb"
---

# CVE —— 表述卫生（L6） {#cve-articulation-hygiene-l6}

## 本文档的 CVE 自应用 {#document-cve-declarations}

```verum
ShapeDeclarations {
    purpose: Maybe.Some(Purpose {
        role: "CVE-L6 articulation-hygiene discipline — register prohibitions + self-reference operator",
        k_min: CveThresholdK.FullWitness,
        v_min: CveThresholdV.NamedCertification,
        e_min: CveThresholdE.StructurallyReady,
    }),
    substrate: Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
    anchoring: Maybe.Some(FormalAnchoring.CurryHowardLawvere),
    e_sense:   Maybe.Some(ExecutabilitySense.StructuralReadiness),
    self_reference: Maybe.Some(SelfReferenceWitness {
        operator:       "the CVE-L6 hygiene check applied to this very page",
        fixed_point:    "this page surviving its own three register prohibitions",
        fixpoint_class: fixpoint_class_custom_fixpoint(
            "CVE §6.10 self-application — the framework survives its own articulation hygiene"
        ),
    }),
}
```

`Lifecycle`：`[T]` L6 自存续定理（应用于自身的框架满足三条语域禁令 —— 见下文 §4）。`self_reference` 字段为非 `None`，因为本页记录的正是审计本页自身的检查机制。

CVE 框架具有递归自应用性：它对*自身*提出的三个问题，与它对所有其他工件提出的三个问题完全相同。正是这种递归应用赋予了框架承重地位 —— 一个无法用自身词汇表述自身的框架，按构造即弱于它所宣称分类的工件。

**表述卫生（Articulation hygiene）** 是一门保护这种自应用免受一类虽小但广为人知的哲学陷阱侵害的规范。该卫生规范在 CVE **L6** 层实施 —— 即针对框架自身进行检查的层级。

本页记录了语域禁令、自应用审计，以及 Verum 如何呈现违规情况。

## 1. 为何需要表述规范？ {#1-why-an-articulation-discipline}

CVE 框架是一门元学科。它适用于：

- 普通代码（L0），
- 证明项（L1），
- 证明方法（L2），
- 元理论（L3），
- 架构形态（L4），
- 审计报告（L5），
- 框架自身（L6）。

在 L6 层，框架正被应用*于*框架自身。这种递归会引入源自语言哲学的若干知名反模式：

- **无算子自指。** 断言“本句是可构造的”，却未指明该断言所处的*语域*。
- **语域冲突。** 在单一断言中混用对象层词汇与元层词汇。
- **无根基的全称陈述。** 断言“每个命题都是 C 类型的”，却未指明该全称量化所适用的层级。

这些陷阱十分隐蔽。它们不会在开发过程中表现为明显的错误，而是会表现为*审计编年史中的逻辑不一致*。表述卫生会在它们造成破坏之前将其捕获。

## 2. 语域禁令规范 {#2-the-register-prohibition-discipline}

Verum 的表述卫生在 L6 层强制执行三条语域禁令：

### 2.1 禁令 1 —— 禁止无算子自指 {#2-1-prohibition-1-no-self-reference-without-operator}

审计编年史中的每一条 CVE 陈述都**必须**指明其所适用的层级。“该工件是 C-V-E 的”这一形式的陈述，仅当层级显式给出时才可采纳：

- 合法：“在 CVE-L0 层，`add(2, 3) = 5` 是 C-V-E 的。”
- 合法：“在 CVE-L4 层，`payment.checkout` 的 Shape 是 C-V-E 的。”
- 非法：“X 是 C-V-E 的。”（哪一层？对象层？证明层？还是框架层？）

语域混用与观察者/语域不匹配在类型系统层面由 [`AP-006 RegisterMixing`](../anti-patterns/classical.md#ap-006) 与 [`AP-036 ObserverImpersonation`](../anti-patterns/articulation.md#ap-036) 捕获，而缺乏显式算子见证的自指形态则会触发 [`AP-040 SelfReferenceWithoutOperator`](../anti-patterns/articulation.md#ap-040)。

### 2.2 禁令 2 —— 禁止混用对象层与元层 {#2-2-prohibition-2-no-mixing-object-level-and-meta-level}

在单一断言内部，所有术语必须居留于同一层级。将 L0 词汇与 L4 词汇组合在一起的句子构成语域冲突：

- 合法：“函数 `f`（L0）具有精化类型 `Int { self > 0 }`。”
- 合法：“cog `payment.checkout`（L4）具有 Lifecycle `Theorem`。”
- 非法：“函数 `f` 具有 Lifecycle `Theorem`。” —— `f` 属于 L0；`Lifecycle` 属于 L4。该陈述构成语域冲突。

### 2.3 禁令 3 —— 禁止无根基的全称陈述 {#2-3-prohibition-3-no-ungrounded-universality}

全称量化（∀、“每一个”、“总是”）必须指明其所遍历的层级：

- 合法：“每一个带注解的 cog（L4）都携带一个 Lifecycle。”
- 合法：“每一条内核规则（L1/L2）在 MSFS 反射塔的 BoundedByOneInaccessible 阶段（L3）均可采纳。”
- 非法：“每个命题都是 C 类型的。”（在哪个层级上？仅 L0？还是所有层级？）

无根基的全称陈述是三条中最为隐蔽的一种：该无根基陈述在每一层上*或许*都为真，但由于量化范围未定义，审计无法对其执行机械验证。

## 3. L6 审计门控 {#3-the-l6-audit-gate}

这些是面向审计断言的审查准则。当前的 `verum audit --bundle` 并未对所有诊断、引用及报告字段实现通用的 L6 自应用检查。它会输出带有 `l4_load_bearing: false` 的执行诊断；这绝不能被表述为“每条表述规则均已通过检查”的证明。请参阅[审计协议](../audit-protocol.md)。

CVE 表述卫生区段（`AP-033`..`AP-040`）中的结构化类型级谓词实现于 `crates/verum_kernel/src/arch_anti_pattern.rs`。在编译器的 ATS-V 阶段（`phase_ats_v`）期间，`AP-033`、`AP-035`（通过 `strict: true`）、`AP-037` 和 `AP-038` 直接对照已解析的 `@arch_module` 形态接入；`has_plan_attribute`（`AP-034`）、`in_mature_corpus`（`AP-035` 语料库标志）、`observer_role_register_mismatches`（`AP-036`）以及 `self_module_path`（`AP-040`）尚未由 `phase_ats_v` 填充（且 `parse_foundation` 仅接受六种 CHL 基础，因此 `AP-039` 目前通过编程式内核上下文和单元/探针测试来演练）。

## 4. 自应用 —— 框架自身能否经受检验？ {#4-self-application-does-the-frame-survive}

检验表述卫生的决定性测试，在于 CVE 框架在应用于自身时，是否*满足*上述三条语域禁令。答案是**肯定的** —— 这是设计使然。

框架的自应用如下：

- *“CVE 框架是可构造的吗？”* —— 是的，在 CVE-L6 层。该框架被实现为 Verum 类型与审计分发器。
- *“CVE 框架是可验证的吗？”* —— 是的，在 CVE-L6 层。CVE 字形到规则的清单是可枚举且经过审计的。
- *“CVE 框架是可执行的吗？”* —— 是的，在 CVE-L6 层。每道审计门控都是一个可运行的子命令。

每一个回答都指明了其层级（CVE-L6）。每一个回答的词汇都保持在 L6 内部。全称性也扎根于该特定层级之中。

因此，该框架*经受住了*自身的表述卫生检验。正是这一性质使 CVE 适合作为基础，而非权宜惯例。

## 5. 为何这些禁令不可或缺 {#5-why-the-prohibitions-are-necessary}

一个自然的质疑是：*“既然框架只要谨慎应用就能经受检验，为何还要显式地提出这些禁令？”*

答案在于：这些禁令并非为了保护框架的*预期*用途；而是为了防范框架的*非预期*使用。采用 CVE 的代码库可能会产出其散文表述违反卫生规范的审计报告。若缺乏 L6 审查准则，语域违规便会静默传播进入审计编年史。

因此，这些禁令是*审计编年史的质量准则* —— 类似于类型检查器作为源代码的质量门控。两者都能防止存在静默错误的工件流入生产环境。

## 6. 常见的 L6 语域禁令触发模式 {#6-common-l6-register-prohibition-triggers}

以下三种模式最常违反 L6 审查准则：

**触发模式 1。** 使用对象层词汇描述架构概念的诊断信息：

- 非法：“此*函数*具有 Lifecycle Theorem。”
- 合法：“此 *cog* 具有 Lifecycle Theorem。”

**触发模式 2。** 跨层聚合却未指明层级的审计摘要：

- 非法：“可构造工件总数：1024。”
- 合法：“CVE-L0 可构造工件总数：1024。CVE-L4 可构造工件总数：64。”

**触发模式 3。** 在未记录层级跃迁的情况下直接提升引用结果的框架引文：

- 非法：“依据 `@framework(joux_2009, "Theorem 4.2")` 引用。”
- 合法：“依据 `@framework(joux_2009, "Theorem 4.2 — generic group lower bound")` 引用。”（该引文指明了在*何种层级*上的*何种*定理）

在编年史审查与诊断文案撰写过程中，对每种触发模式的修复都是机械化的。

## 7. L6 ↔ CVE-AH 的关联 {#7-the-l6-cve-ah-connection}

L6 层的表述卫生通过四项承重反模式与 CVE 表述卫生区段相连：

- [`AP-036 ObserverImpersonation`](../anti-patterns/articulation.md#ap-036) —— 观察者角色与断言内容的语域不匹配。与 MTAC 的 [`AP-029 MissedAdjoint`](../anti-patterns/mtac.md#ap-029) 不同：`AP-029` 针对架构决策触发（声称重构却缺失其逆伴随）；`AP-036` 则针对审计编年史散文中观察者语域与断言内容不一致的情况触发。
- [`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038) —— 处于严格模式的 `[T]` cog 未声明 `CognitiveSubstrate`。基底的自我披露是 L6 卫生的组成部分；见[概览 §4.1 基底披露](./overview.md#substrate-disclosure)。
- [`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039) —— 处于非 CHL 基础（`CustomFoundation`）下的 `[T]` cog 未声明 `FormalAnchoring`。只有当平行锚定被显式命名时，该架构法则才可跨领域延伸；见[概览 §4.2 形式锚定边界](./overview.md#anchoring-disclosure)。
- [`AP-040 SelfReferenceWithoutOperator`](../anti-patterns/articulation.md#ap-040) —— 存在自指 `Shape` 模式却未声明 `SelfReferenceWitness`。该项将下文的[自指规范](#self-reference-spec)（“绝不直接自指 X，永远采用算子 + 不动点”）付诸实施，并闭合架构修订中的开放不变量 **R4**。

L6 编年史审查规则与 `AP-036`、`AP-038`、`AP-039`、`AP-040` 相辅相成：前者覆盖散文层面的语域冲突，后者捕获类型系统层面的语域冲突与缺乏见证的自指构造。

## 8. 自指：作为类型级规范的“算子 + 不动点” {#self-reference-spec}

> **本节声明。**
> `FormalAnchoring`：`CurryHowardLawvere` —— Banach / Tarski / Adamek 均位于 CHL 锚定之内（范畴不动点定理）。`Substrate`：`AnalyticDecompositional`。`Lifecycle`：架构法则的 `[T]` 定理（通过 [`AP-040`](../anti-patterns/articulation.md#ap-040) 付诸实施）。

表述卫生原则是 CVE 闭包的特化，专用于处理**自指构造**；它在 CVE-L4（架构法则层）陈述，并通过 [`AP-040 SelfReferenceWithoutOperator`](../anti-patterns/articulation.md#ap-040) 在 CVE-L0 付诸实施：

> **原则（CVE-L4）。** 对于在 CVE-L0 获准的每一个自指构造 $X$，该构造的身份并非空洞断言“$X$ 即是 $X$”，而是在一条由 CVE-L4 引证的不动点定理下，由显式命名算子 $\mathcal{T}_X$ 所给出的不动点 $\mathrm{Fix}(\mathcal{T}_X)$。

其 CVE 分解如下：

| 轴 | 实现方式 |
|---|---|
| **C** | 算子 $\mathcal{T}_X$ 以**构造性**方式给出 —— 即作用于参数上的显式变换规则 |
| **V** | 不动点的存在性通过不动点定理加以**证明**：对压缩算子采用 Banach 定理，对单调算子采用 Tarski–Knaster 定理，对余完备范畴上的连续函子采用 Adamek 定理 |
| **E** | 不动点是**可计算的** —— 迭代 $x_{n+1} = \mathcal{T}_X(x_n)$、$x = \lim x_n$ 即构成一个程序 |

该原则适用于所有出现自指的领域：

| 领域 | 自指 X 形式 | 表述卫生 |
|---|---|---|
| 数学 | “所有不包含自身的集合构成的集合” | 在存在且唯一存在不动点的范畴中采用算子 + 不动点 |
| 软件工程 | 自修改代码 | 类型安全的元编程环境；先构造变换算子，再求取稳定点 |
| 法律体系 | 规制自身修订的宪法 | 形式化修订程序（算子） + 作为经多轮修订仍保持稳定之宪法的不动点 |
| AI 架构 | 自修改训练过程 | 元学习算子 + 作为经受元训练的稳定架构之不动点 |
| 组织结构 | 自我重组的组织 | 形式化重组程序（算子） + 作为稳定结构的不动点 |

表述卫生技术是不可能性定理族（Russell、Gödel、Tarski、Lawvere 及其推广）的**构造性绕行方案**。这些定理表明：在完备系统中，任何“自指 X（self-X）”表述都会导致悖论。该卫生规范提供了一种可操作的方式，使我们能够在**不**落入悖论的前提下处理自指构造：用合适范畴中的算子及其不动点来取代“自指 X”。这不仅适用于数学，也适用于存在此类不可能性定理类似物的任何领域（例如通过可计算性理论体现的软件系统、通过完全自我校验不可能性定理体现的法律体系等）。

其可操作解读为：**在 CVE-L0（对象层），仅当自指断言在 CVE-L4 不动点类定理下被重新表述为显式命名算子的不动点时，该断言才可采纳。** 每一个缺少显式 `SelfReferenceWitness` 的 CVE-L0 自指 `Shape` 声明，在操作上都与 Russell 悖论构造不可区分；空洞断言“X 是 X”（及其在 CVE-L0 的等价形式 —— 在 `composes_with` 中引用自身的 cog、指向 cog 自身全息单元的能力、批准自身修订程序的宪章）均会触发 [`AP-040 SelfReferenceWithoutOperator`](../anti-patterns/articulation.md#ap-040)（严格模式下为 `Error`，否则为 `Warning`）。

Verum 通过两种一等类型和一项专属反模式将该规范付诸实施。

### 8.1 两种一等类型 {#8-1-the-two-new-types}

#### 泛性质分类器 {#fixpoint-class-universal}

从范畴论角度而言，不动点定理是一个断言：对于选定的范畴 $\mathcal{C}$ 与选定的自同态类 $\mathcal{E} \subseteq \mathrm{End}(\mathcal{C})$，每一个 $\mathcal{T} \in \mathcal{E}$ 都具有一个不动点 $\mathrm{Fix}(\mathcal{T})$ —— 且在适用情况下，该不动点是唯一的。因此，不动点见证的类型由三元组 $(\mathcal{C}, \mathcal{E}, \mathrm{Theorem})$ 索引：

$$
\mathrm{FixpointClass} \;\cong\;
  \sum_{\mathcal{C} : \mathrm{Cat}}
    \sum_{\mathcal{E} : \mathrm{Sub}(\mathrm{End}(\mathcal{C}))}
      \mathrm{Theorem}\bigl(\forall\, \mathcal{T} \in \mathcal{E}.\;
        \exists\, \mathrm{Fix}(\mathcal{T})\bigr).
$$

Verum 侧的 `FixpointClass`（`core.architecture.types.FixpointClass`，内核侧镜像为 `verum_kernel::arch::FixpointClass`）直接居留于该泛分类器中：它是一个记录类型 $(\mathrm{category}, \mathrm{endomorphism\_class}, \mathrm{theorem})$，其中每个分量都是一个独立的枚举：

```verum
public type FixpointCategory is
    | CompleteMetricSpace
    | CompleteLattice
    | CocompleteCategory
    | CustomCategory(Text);

public type EndomorphismClass is
    | Contracting
    | Monotone
    | ContinuousFunctor
    | CustomEndomorphismClass(Text);

public type FixpointTheorem is
    | Banach
    | Tarski
    | Adamek
    | Custom(Text);

public type FixpointClass is {
    category: FixpointCategory,
    endomorphism_class: EndomorphismClass,
    theorem: FixpointTheorem,
};
```

上述三条具名定理 —— Banach、Tarski–Knaster、Adamek —— 由**智能构造器**生成，这些构造器固定了规范的 $(\mathcal{C}, \mathcal{E}, \mathrm{Theorem})$ 三元组：

| 智能构造器 | $(\mathcal{C}, \mathcal{E}, \mathrm{Theorem})$ | 唯一性 |
|---|---|---|
| `fixpoint_class_banach()` | (`CompleteMetricSpace`, `Contracting`, `Banach`) | 唯一 |
| `fixpoint_class_tarski()` | (`CompleteLattice`, `Monotone`, `Tarski`) | 保证存在性；唯一性有条件成立 |
| `fixpoint_class_adamek()` | (`CocompleteCategory`, `ContinuousFunctor`, `Adamek`) | 在规范同构意义下唯一（初始代数） |
| `fixpoint_class_custom_fixpoint(citation)` | (`CustomCategory(citation)`, `CustomEndomorphismClass(citation)`, `Custom(citation)`) | 按所引证定理 |

调用 `fixpoint_class_banach()`（对应内核侧的 `verum_kernel::arch::FixpointClass::banach()`）即可便捷地构造见证，同时将范畴与自同态类暴露为可查询的一等字段，而非隐藏在扁平标签之中。

该三元组是**开放的**：其他具名定理（Knaster–Tarski 格变体、dcpo 上的 Kleene 不动点、紧凸集上连续自映射的 Brouwer 不动点、代数拓扑映射的 Lefschetz 不动点等）可通过携带 `@framework(...)` 引文的 `fixpoint_class_custom_fixpoint(citation)` 予以采纳，并可通过 `verum audit --framework-axioms` 枚举。随着新的不动点定理被加入项目的框架注册表，泛分类器无需修改任何枚举即可扩展。

跨侧一致性：每个智能构造器及每个分量枚举变体均由 `crates/verum_kernel/tests/k_arch_v_alignment.rs` 中的 `pin_fixpoint_class_four_canonical` 锚定测试加以校验。

**`SelfReferenceWitness`**（`core.architecture.types.SelfReferenceWitness`）打包了算子 + 不动点对以及所引证的不动点类：

```verum
public type SelfReferenceWitness is {
    operator: Text,        // path to the cog implementing T_X
    fixed_point: Text,     // path to the cog implementing Fix(T_X)
    fixpoint_class: FixpointClass,
};
```

该见证与 `purpose`、`substrate`、`anchoring` 及 `e_sense` 一同位于 `ShapeDeclarations.self_reference: Maybe<SelfReferenceWitness>`（`core.architecture.types.ShapeDeclarations`）中。位于 `crates/verum_kernel/src/arch_anti_pattern.rs` 的 `AP-040` 谓词 `check_self_reference_without_operator` 强制要求：任何其 `Shape` 表现出自指 X 模式的 cog，都必须携带非 `None` 的见证。

### 8.2 检测规则（AP-040） {#8-2-the-detection-rule-ap-040}

在 `verum_kernel::arch_anti_pattern::check_self_reference_without_operator` 中（由内核单元测试和 `arch_probe` 演练；`ctx.self_module_path` 尚未由 `phase_ats_v` 或 `verum audit --arch-corpus` 填充），当 `self_path` 非空且满足以下至少一项时，cog 的 `Shape` 即表现出**自指 X 模式**：

1. cog 自身的模块路径（`self_path`）出现在 `composes_with` 中（最常见的变体）。
2. `exposes` 或 `requires` 中的某项 `Capability.Read` 或 `Capability.Write` 条目指向一个其标签字符串包含 `self_path` 的资源（例如来自 `synarc.governance.constitution` cog 的 `Capability.Read(ResourceTag.Database("synarc.governance.constitution"))`）。
3. `exposes` 或 `requires` 中的某项 `Capability.CustomCapability(tag)` 的标签包含 `self_path`（例如 `synarc:holon/<self>`）。

当存在自指 X 时，除非 `Shape.declarations.self_reference` 携带显式见证，否则触发 `AP-040`（严格模式下为 `Error`，否则为 `Warning`）。

### 8.3 实战示例 —— 宪章修订 cog {#8-3-worked-example-a-constitution-amendment-cog}

**无见证（当提供 `self_module_path` 时触发 AP-040）：**

```verum
@arch_module(
    foundation:             Foundation.ZfcTwoInacc,
    stratum:                MsfsStratum.LFnd,
    lifecycle:              Lifecycle.Theorem("v1.0"),
    composes_with:          ["synarc.governance.constitution"],  // SELF
    strict:                 true,
    cve_closure_C:          "synarc.governance.constitution.ratify",
    cve_closure_V_strategy: VerifyStrategy.Certified,
    cve_closure_E:          "verum audit --arch-discharges",
    // declarations omitted: strict mode triggers AP-037/AP-038, and AP-040
    // rejects the unwitnessed self-reference when self_module_path is checked
)
module synarc.governance.constitution;
```

该 cog 在 `composes_with` 中引用自身（Russell 悖论形态：“宪章由宪章自身构成”）。在 `check_self_reference_without_operator` 下，严格模式会以 `Error` 严重级别拒绝该声明。

**有见证（获 AP-037、AP-038 和 AP-040 采纳）：**

```verum
@arch_module(
    foundation:             Foundation.ZfcTwoInacc,
    stratum:                MsfsStratum.LFnd,
    lifecycle:              Lifecycle.Theorem("v1.0"),
    composes_with:          ["synarc.governance.constitution"],  // SELF, witnessed
    strict:                 true,
    cve_closure_C:          "synarc.governance.constitution.ratify",
    cve_closure_V_strategy: VerifyStrategy.Certified,
    cve_closure_E:          "verum audit --arch-discharges",
    declarations: ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role:  "Constitutional amendment ratification fixed point",
            k_min: CveThresholdK.FullWitness,
            v_min: CveThresholdV.FullFormalProof,
            e_min: CveThresholdE.StructurallyReady,
        }),
        substrate: Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
        self_reference: Maybe.Some(SelfReferenceWitness {
            operator:       "synarc.governance.amendment_operator",
            fixed_point:    "synarc.governance.constitution",
            fixpoint_class: fixpoint_class_banach(),
        }),
        ..shape_declarations_empty()
    },
)
module synarc.governance.constitution;
```

该见证将空洞的自指 X 重新表述为：*宪章是在 Banach 定理下修订算子的唯一不动点*。由于存在 `self_reference`，`AP-040` 采纳该 cog；通过 `fixpoint_class_custom_fixpoint(citation)` 提供的任何自定义不动点定理均与 `@framework(...)` 标记配对，以便 `verum audit --framework-axioms` 枚举所引证的基础。

### 8.4 该规范在现有链特性中的应用 {#8-4-the-discipline-applied-to-existing-chain-features}

若干看似自指的链级概念，均已按“算子 + 不动点”的形式加以表述。下述路径命名的是 **chain** 项目中的模块，而非 Verum 编译器/标准库源码树中的模块 —— 它们在 `core/` 或 `crates/` 下均不可解析，仅作外部示例说明：

| 概念 | 算子 | 不动点 | 类别 |
|---|---|---|---|
| 验证者集合轮换（§A2.6） | `synarc.consensus.rotation_operator` | 活跃验证者集合 | `fixpoint_class_tarski()`（质押加权格上的单调算子） |
| 全息单元余归纳守卫性（§L6） | `synarc.cognition.holon_operator` | 深度 N 处的自相似全息单元 | `fixpoint_class_adamek()`（余代数上的连续函子） |
| Diakrisis 规范表述（§A1.1） | `core.math.diakrisis.canonicalize` | 唯一规范形式 | `fixpoint_class_banach()`（Bures 度量下的压缩算子） |
| 审计包自应用（§L4） | `chain.audit.self_audit` | `[T]` 状态审计 cog | `fixpoint_class_custom_fixpoint("CVE chronicle self-application")` |

上述每一项都是合法的自指，因为相应的 cog 显式声明了算子与不动点。`AP-040` 会捕获那些表现出自指却未声明见证的 cog。

## 9. 规范应用 —— 一则编年史审查示例 {#8-the-discipline-applied-a-real-example}

下面给出一个针对编年史散文的 L6 审查简短示例。假设一份审计编年史记录包含如下内容：

```text
gate: counterfactual
verdict: "every counterfactual scenario is HoldsBoth"
```

对照禁令 3 进行审查会将其标记为*无根基的全称陈述* —— 究竟涵盖哪些场景？所有可能场景、五项默认测试集，还是自定义决策对？

附加显式范围后的改写版本：

```text
gate: counterfactual
verdict: "the identity_holds_both entry in the five-entry default battery reports HoldsBoth"
```

限定范围后的陈述指明了确切条目与判定分支，从而审计员可以直接对照 `target/audit-reports/counterfactual.json` 验证该主张。

## 10. 交叉引用 {#9-cross-references}

依据[三轴详解 §5](./three-axes.md#5-cross-references)引入的关系标记约定：

- *框架：* [CVE 概览](./overview.md) —— 通用 CVE 架构法则（本页将 L6 付诸实施）。
- *框架：* [三轴详解](./three-axes.md) —— 本页所审计的 L6 自应用所对应的 C/V/E 三轴。
- *框架：* [七个层级](./seven-layers.md) —— L6 在分层结构中所处的位置。
- *实施机制：* [`AP-006 RegisterMixing`](../anti-patterns/classical.md#ap-006) 与 [`AP-036 ObserverImpersonation`](../anti-patterns/articulation.md#ap-036) —— 针对语域冲突的类型系统对应项。
- *实施机制：* [`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038) —— 基底自我披露（见[概览 §4.1](./overview.md#substrate-disclosure)）。
- *实施机制：* [`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039) —— 形式锚定边界（见[概览 §4.2](./overview.md#anchoring-disclosure)）。
- *实施机制：* [`AP-040 SelfReferenceWithoutOperator`](../anti-patterns/articulation.md#ap-040) —— 自指算子 + 不动点规范（见[上文 §8](#self-reference-spec)）。
- *实施机制：* [审计协议](../audit-protocol.md) —— 门控运行器及 `--bundle` 诊断的范围。
