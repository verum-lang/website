---
sidebar_position: 2
title: "CVE —— 三个维度（C / V / E）"
description: "可构造性（Constructive）/ 可验证性（Verifiable）/ 可执行性（Executable）：其正交组合产生 CVE 七符号分类体系的三个独立维度。"
slug: "/zh/docs/architecture-types/cve/three-axes"
locale: "zh"
canonicalId: "architecture-types/cve/three-axes"
canonicalSha256: "511a058c73c26184"
---

# CVE —— 三个维度（C / V / E） {#cve-three-axes-c-v-e}

## 文档 CVE 自应用 {#document-cve-declarations}

```verum
ShapeDeclarations {
    purpose: Maybe.Some(Purpose {
        role: "axis-by-axis specification of C, V, E with independence demonstration",
        k_min: CveThresholdK.FullWitness,
        v_min: CveThresholdV.NamedCertification,
        e_min: CveThresholdE.StructurallyReady,
    }),
    substrate: Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
    anchoring: Maybe.Some(FormalAnchoring.CurryHowardLawvere),
    e_sense:   Maybe.Some(ExecutabilitySense.StructuralReadiness),
    self_reference: Maybe.None,
}
```

`Lifecycle`：`[D]` 定义（定义这三个维度；而非待证明的定理）。第 4 节中的独立性论证为 `[T]` 定理（真值表的每一个单元格均存在见证）。

可构造性 / 可验证性 / 可执行性（Constructive / Verifiable / Executable）框架的成立与否，完全取决于其三个维度的**独立性**。如果其中任何一个维度可以由另一个维度推导出来，该框架就会坍缩为一个二维网格；相应的七种规范状态也会坍缩为四种。因此，独立性并非美学装饰——它是让该框架得以承重的核心结构性质。

本页面精确记录了每一个维度，给出覆盖“存在 / 部分 / 缺失”全范围的示例，并通过在每个有意义的组合位置上展示实际制品来论证其独立性。

## 1. 维度 1 —— 可构造性（C） {#1-axis-1-constructive-c}

当存在一个过程能够产生见证（witness）——一个值、一个证明项、一个计算对象——并且语言可以将其作为一等实体来操纵时，该命题就是**可构造的（constructive）**。

### 1.1 可构造性的取值范围 {#1-1-range-of-constructiveness}

| 模式 | 含义 | Verum 语法表层 |
|------|------|----------------|
| **存在（Present）** | 构造器已实现；见证可计算。 | `fn id<T>(x: T) -> T { x }` —— 多态恒等函数本身就是一个构造器。 |
| **部分（Partial）** | 构造器已形式化陈述；见证类型存在，但尚未给出具体居留项（inhabitant）。 | `type Halts is (Program);`（无构造器） |
| **缺失（Absent）** | 不存在构造器，甚至连部分构造器也没有；该命题纯属描述性陈述。 | “这个问题很难。” |

### 1.2 为何可构造性至关重要 {#1-2-why-constructiveness-matters}

通过经典归谬法（reductio）证明、但未给出见证的定理虽然为*真*，却*不具备可构造性*。在验证语境下，这一区分会带来实质性后果：

- 对 `∃ x. P(x)` 的可构造性证明使程序能够*使用*该见证——将其提取、交付并运行。
- 非可构造性证明只告诉程序见证存在，却不提供任何获取它的方法。

Verum 的 `verum extract` 与程序提取设计依赖于可构造性（目前 `verum extract` 根据 `@extract` / `@extract_witness` / `@extract_contract` 属性输出各目标源码脚手架——`.vr`、`.ml`、`.lean`、`.v`，而非执行完整的繁饰证明项提取）。仅包含经典证明内容的 `[T]` 定理仍留在元理论层面，而不会归约为可运行代码。

### 1.3 可构造性 vs 证明相关性 {#1-3-constructiveness-vs-proof-relevance}

可构造性并*不等同于*“命题即类型”（propositions-as-types）体系下的证明相关性（proof-relevance）纪律。一个具有命题相关性的证明仍可能是经典的（例如内部使用了排中律 LEM）；而一个可构造证明也可能是命题无关的（例如构建在 `Prop` 而非 `Set`/`Type` 中）。

Verum 独立地维持着这两种区分：

- 可构造性位于 C 维度上。
- 证明相关性位于宇宙层级纪律（`Type` vs `Prop`）中。

这两个维度在提取阶段发生交互：可构造且相关的证明可以干净地提取；非可构造且无关的证明则完全无法提取。完整的提取矩阵请参阅[验证 → 程序提取](../../verification/program-extraction.md)。

## 2. 维度 2 —— 可验证性（V） {#2-axis-2-verifiable-v}

当存在一个有效过程——类型检查器、内核、证明证书回放、判定过程——能够在给定候选见证时判定它是否满足命题，该命题就是**可验证的（verifiable）**。

### 2.1 可验证性的取值范围 {#2-1-range-of-verifiability}

| 模式 | 含义 | Verum 语法表层 |
|------|------|----------------|
| **存在（Present）** | 算法化检查，有界时间内完成。 | `Int { self > 0 }` —— 自动验证引擎判定实例是否满足约束。 |
| **有条件（Conditional）** | 仅在明确陈述的假设下有效。 | “在会终止的输入上停机” —— 有条件检查。 |
| **外部（External）** | 检查委托给外部可信基（trusted external base）。 | `[P]` 公设，引用已发表的定理。 |
| **缺失（Absent）** | 不存在任何检查，甚至连部分检查也没有。 | 未附带检验过程而直接断言的命题。 |

### 2.2 可验证性是审计的基础底座 {#2-2-verifiability-is-the-audit-substrate}

可验证性之所以重要，是因为对命题的*审计*依赖于重新运行验证器。一个可构造但不可验证的命题固然*有用*（见证存在），但却*无法审计*——任何第三方都无法在不重新推导见证的情况下确认其正确性。

正因如此，Verum 的 `[T]` 定理状态同时要求 C 和 V：定理必须能够被可构造地证明，*并且*该证明必须能够由某个过程重新检查——通常由可信内核回放证明证书完成复核。

### 2.3 验证器层级 {#2-3-the-verifier-hierarchy}

Verum 在 `core.architecture.types` 中的 `VerifyStrategy` 阶梯（九种严格有序的策略；完整的 `@verify(...)` 文法阶梯见[验证 → 渐进式验证](../../verification/gradual-verification.md)）正是一个关于 V 的层级结构：

- `runtime` —— 可验证性体现为“断言在运行时执行”；最弱的 V。
- `static` —— 数据流级检查；仅限于类型层面。
- `fast` —— 有界自动消解。
- `formal` —— 完整自动消解；交付代码的典型 V。
- `proof` —— 由内核检查的策略（tactic）证明。
- `thorough` / `reliable` / `certified` / `synthesize` —— 渐进增强的 V（其中 `certified` 增加了证书物化与内核复核）。

一个命题的*最强 V* 是能够接纳它的最强策略。Verum 会报告每个制品所记录的最强策略——一个能够通过 `formal` 的命题会被记录为 `formal`，而不会悄悄降级为 `runtime`。

## 3. 维度 3 —— 可执行性（E） {#3-axis-3-executable-e}

当构造器能够归约为可运行的机器码——字节码、原生代码、GPU 内核——而不丢失该命题所断言的性质时，该命题就是**可执行的（executable）**。

### 3.0 可执行性的三种语义 {#three-senses}

日常用法中的“可执行”一词包含几种在操作上截然不同的含义。将它们混为一谈往往会产生模糊的判断，从而掩盖制品的真实状态。CVE-E 维度只立足于其中**一种**语义，并且必须将其与相邻语义严格区分开来。Verum 的 `ExecutabilitySense` 枚举（`core.architecture.types.ExecutabilitySense`）公开了全部三种语义；而可靠性锚点 `executability_sense_canonical_unique`（`core/architecture/types.vr`）则强制规定其中有且仅有一种语义（`StructuralReadiness`）锚定 CVE-E。

| 语义 | 操作含义 | 是否为 CVE-E 规范语义？ |
|------|----------|-------------------------|
| **`StructuralReadiness`** | 制品允许形成一种可工作表示，并能部署到所声明类别的任意环境中。这是作为**制品自身属性**的就绪度，而非当前正在执行的事实。 | 是 —— 这正是 E 维度的核心内涵。 |
| **`CurrentExecution`** | 制品在此时此刻正在生产环境中运行：程序在生产中执行、规则在现场生效、模型正在响应请求。 | 更强的状态；刻画了完整的 L0 成熟度（即[七个规范符号](./seven-symbols.md)意义下的 `[T]` 定理），但并**不是** E 维度本身。 |
| **`PostFactumChronicle`** | 过去执行所累积的历史记录：执行日志、制品的历史轨迹。 | 属于反脆弱编年史的材料（见[概览 §1.2 三种侵蚀](./overview.md#three-erosions)与[架构修订编年史](./architectural-revisions.md)），**不是** E 维度。 |

**典型的语义混淆。** *“该制品是可执行的，因为它曾经执行过”*（第三种语义篡夺了第一种）；*“该制品是可执行的，因为此时此刻它正在运行”*（第二种篡夺了第一种，尽管当前运行并不意味着它具备重新部署的结构性就绪度）；*“该制品是可执行的，因为原则上它可以执行”*——却没有任何关于结构性就绪度的确认——则只是空洞的修辞。

对 E 维度的 CVE 审计始终检查**第一种**语义：根据制品的描述，是否能够在合适的环境中构造或部署一个可工作的表示，而无需借助外部不可验证的资源。这就是规范表述中所指的“可工作表示”。

这种规范性（canonicality）具有实质承重作用：`[T]` 定理要求的是**结构性就绪度（structural readiness）**，而非“当前正在运行”或“过去曾运行过”。把过往执行记录当作 E 的证据，正是触发 [`AP-037 BoundlessAudit`](../anti-patterns/articulation.md#ap-037) 语域冲突的典型入口——审计口头上写着“可执行”，但制品实际上却无法重新部署。

Verum 辅助函数 `executability_sense_is_canonical_e`（镜像了内核方法 `verum_kernel::arch::ExecutabilitySense::is_canonical_e`）确认了在其三个构造器中，只有 `StructuralReadiness` 属于规范 E 语义：

| 构造器 | `is_canonical_e()` |
|--------|:------------------:|
| `StructuralReadiness` | `true` |
| `CurrentExecution` | `false` |
| `PostFactumChronicle` | `false` |

```verum
// Verum 侧 —— 在关键处显式声明语义
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    cve_closure_C: "my_app.cog.build",
    cve_closure_V_strategy: VerifyStrategy.Formal,
    cve_closure_E: "verum build",
    declarations: ShapeDeclarations {
        e_sense: Maybe.Some(ExecutabilitySense.StructuralReadiness),
    },
)
module my_app.cog;
```

### 3.1 可执行性的取值范围 {#3-1-range-of-executability}

| 模式 | 含义 | Verum 语法表层 |
|------|------|----------------|
| **存在（Present）** | 构造器可提取为以原生速度运行的可执行制品（满足与 C 性能持平的基准线）。 | 带有 `@extract(verum)` 的 `@verify(formal)` 函数。 |
| **平凡（Trivial）** | 可执行性在此不构成问题；命题本身是定义或边界声明。 | `type X is …;` 声明。 |
| **缺失（Absent）** | 构造器存在于元理论中，但无法归约为可运行代码。 | 许多在证明中使用了选择公理（AC）的经典数学定理。 |

### 3.2 可执行性使验证落地 {#3-2-executability-lands-verification}

可执行性让验证真正*落地到生产环境*。一个无法归约为可执行代码的证明证书会永远停留在证明语料库中，却永远无法影响实际运行的程序。Verum 积极偏好同时满足 C、V、E 为正的证明，因为只有它们才能交付上线。

这也是为什么 Verum 的[程序提取管线](../../verification/program-extraction.md)是一个一等子系统，而非附属功能：提取过程的设计目标就是将 E 维度转化为可操作现实（目前 `verum extract` 根据 `@extract` 属性输出各目标的 `.vr`、`.ml`、`.lean` 和 `.v` 源码脚手架，而完整的繁饰证明项降级仍独立演进）。

### 3.3 可执行性 vs 效率 {#3-3-executability-vs-efficiency}

可执行性是二值的（程序能否运行？是/否）。效率与之正交——慢速程序依然是 E 为正的。Verum 通过[验证 → 性能](../../verification/performance.md)门禁将性能作为一个独立关注点进行追踪。

## 4. 论证独立性 {#4-demonstrating-the-independence}

三个维度的独立性可以通过在每一个有价值的组合处展示实际制品来论证。

| C | V | E | 符号 | 真实示例 |
|---|---|---|------|----------|
| 存在 | 存在 | 存在 | `[T]` 定理 | 带有提取声明的 `@verify(certified)` 函数。 |
| 存在 | 平凡 | 存在 | `[D]` 定义 | `type DatabaseUrl is Text { … };`。 |
| 有条件 | 有条件 | 有条件 | `[C]` 条件 | 仅在 POSIX 主机上成立的内核结果。 |
| 存在 | 外部 | 存在 | `[P]` 公设 | 被引用但未内置化的 Joux 2009 下界结论。 |
| 部分 | 缺失 | 缺失 | `[H]` 假设 | 带有 `@plan(...)` 属性的未证明设计构想。 |
| 缺失 | 缺失 | 缺失 | `[I]` 解释 | 尚待实现的纯散文占位描述。 |
| 存在 | 存在 | 缺失 | （罕见） | 语料库中公开但未做提取的纸笔级证明。 |
| 缺失 | 存在 | 存在 | （罕见） | 不带见证的可计算检查——例如运行时断言。 |
| 存在 | 缺失 | 存在 | （罕见） | 可运行但无规范的代码——典型的“TODO：日后证明”。 |

标为“罕见”的行在现实中确实存在，但并不常见。七个规范符号涵盖了*常见*且富有成效的组合；罕见组合在真实工程中也会出现，但通常会在项目生命周期内迁移到这七个规范状态之一。

检验独立性的简单判据是：*找出两个在任意两个维度上取值相同、但在第三个维度上取值不同的制品。* 三个维度全部满足这一判据，因此三者彼此独立。

## 5. 交叉引用 {#5-cross-references}

每条交叉引用均附带斜体**关系标记**：*框架（frame）*（本页所特化的规范陈述）、*特化（specialisation）*（本页内容的更具体情形）、*精化（refinement）*（在不改变范围的前提下补充细节）、*实例化（instantiation）*（本页内容的具体应用）、*操作化（operationalisation）*（将本页内容机械化实现），或 *锚定检验（pin）*（跨侧不变量测试）。

- *框架：* [CVE 概览](./overview.md) —— 通用的 CVE 架构法则，包括[认知基底披露](./overview.md#substrate-disclosure)与[形式化锚定边界](./overview.md#anchoring-disclosure)。
- *特化：* [七种配置](./seven-configurations.md) —— 基于 C/V/E 的真值表，产生七个有效单元格。
- *特化：* [七个规范符号](./seven-symbols.md) —— 由 C/V/E 维度导出的符号分类法。
- *精化：* [七个层级](./seven-layers.md) —— 同一组三个维度的分层应用。
- *精化：* [表达卫生](./articulation-hygiene.md) —— CVE-L6 自应用与 CVE-AH 谱带反模式。
- *框架：* [架构修订编年史](./architectural-revisions.md) —— 支配各维度自身演化的 L4 编年史。
- *操作化：* [Lifecycle 原语](../primitives/lifecycle.md) —— 承载七种符号的 ATS-V 原语。
- *操作化：* [审计协议](../audit-protocol.md) —— 通过声明的 `Purpose` 实现终止（参见[概览 §4.3](./overview.md#purpose-disclosure)）。
