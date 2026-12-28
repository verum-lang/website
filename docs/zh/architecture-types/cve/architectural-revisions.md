---
sidebar_position: 7
title: "CVE —— 架构修订编年史"
description: "§20.4 自应用编年史 —— CVE 架构规范如何在批判下演进、缺陷如何登记，以及修订如何按作用域落位于 L4 或 L2。"
slug: "/zh/docs/architecture-types/cve/architectural-revisions"
locale: "zh"
canonicalId: "architecture-types/cve/architectural-revisions"
canonicalSha256: "29d313c6c0473d5b"
---

# CVE —— 架构修订编年史 {#cve-architectural-revisions-chronicle}

## 文档 CVE 自应用 {#document-cve-declarations}

本页在构造上即具有 L4 自应用性（L4-self-applicative）：它记录了 CVE-L4 架构律法的演进程序，且该程序本身即作用于本文档之上。

```verum
ShapeDeclarations {
    purpose: Maybe.Some(Purpose {
        role: "L4 chronicle of architectural revisions — record format + first/second entries + open invariants",
        k_min: CveThresholdK.FullWitness,        // every defect record carries §3 schema
        v_min: CveThresholdV.NamedCertification,
        e_min: CveThresholdE.StructurallyReady,
    }),
    substrate: Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
    anchoring: Maybe.Some(FormalAnchoring.CurryHowardLawvere),
    e_sense:   Maybe.Some(ExecutabilitySense.StructuralReadiness),
    self_reference: Maybe.Some(SelfReferenceWitness {
        operator:       "verum_kernel::arch::ArchitecturalDefect application",
        fixed_point:    "the CVE-L4 architectural law surviving repeated chronicle entries",
        fixpoint_class: fixpoint_class_custom_fixpoint(
            "CVE §20 self-application — the law's stable core under the revision operator"
        ),
    }),
}
```

`Lifecycle`：`[T]` 定理（本编年史自身的 §1 证明了该编年史产物的 CVE 闭包——见下文 §1）。`self_reference` 声明为非 `Maybe.None`，因为本文档**正是**该算子作用于自身的不动点。

缺乏显式修订机制的 CVE-L4 架构律法，会以与其宿主知识系统演进相同的速率僵化为教条。为防止僵化，CVE 架构在 CVE-L4 携带了一套**显式修订程序**，与 CVE-L5 的审计编年史（见[七个层级](./seven-layers.md)）呈对称结构，但直接作用于架构律法本身。缺陷针对架构进行登记、按类型分类，并在恰当的层级予以解决：

- **L4 修订（L4-revision）** —— 修改架构律法本身（重写某一章节、增补澄清性原语、重述坐标轴）。
- **L2 精化（L2-refinement）** —— 精化应用的方法论层而不触及架构律法（增加反模式检查、内核消除、跨侧锚定，或精化某条轴的领域特定准则）。

本页记录了编年史的结构、将其可操作化的 Verum 侧 `ArchitecturalDefect` 记录、首次修订时的自应用（上一版架构的七项缺陷，全部在 L4 解决——见下文 §4），以及第二次修订（将 §16 表达卫生可操作化为类型化的已声明属性，从而关闭[开放不变量 4](#open-invariant-4)——见下文 §7）。

## 1. 作为 CVE 闭合产物的编年史 {#1-the-chronicle-as-a-cve-closed-artefact}

架构修订编年史自身亦受 CVE 闭包约束：

- **K（可构造性 / Constructive）** —— 记录格式已完整规范（见下文 §3），并在 Verum 侧的 `ArchitecturalDefect` 记录中设有镜像。
- **V（可验证性 / Verifiable）** —— 每一项登记的修订均需对照架构律法自审计的三项承重准则进行验证：
  1. **生产率（Productivity）。** 应用该原则是否能产出通过 CVE 审计的产物？如果依据 CVE 构建的语料库系统性地交付达到 `[T]` 成熟度的产物，则该原则展现了生产率。如果宣称遵循 CVE 的系统充斥着 `[I]` 违规者，则该原则并未被真正应用，或规范得不够清晰。
  2. **批判下的反脆弱性（Antifragility under critique）。** 在本编年史中记录的一系列独立审计与反驳尝试，必须使架构要么保持不变，要么在不破坏承重核心的前提下得到精化。如果每次批判都摧毁其主要部分，则该原则是不稳定的。
  3. **分层的极小性（Minimality of stratification）。** 七个层级与三条轴必须能够清晰地分离产物，而不产生跨层泄漏。如果缺陷系统性地无法定位到单一层级，则该原则包含冗余或缺失的类别。
- **E（可执行性 / Executable）** —— 解决程序可通过 L3 元方法论派发执行：分类为 L4 修订的缺陷修改架构律法；分类为 L2 精化的缺陷修改方法论层而不触及 L4。Verum 侧的 [`AntiPatternCode` 名册](../anti-patterns/articulation.md#cve-articulation-hygiene-band-ap-033--ap-040)（`core.architecture.anti_patterns.AntiPatternCode`）与 [`ArchitecturalDefect` 记录](#defect-record)（`core.architecture.types.ArchitecturalDefect`）使该程序具备机器可处理性。

这闭合了架构律法的递归：它的演进由其自身支配，无需诉诸外部权威。

架构律法的验证属于与对象级定理验证不同的层级。对象级命题（定理、程序、法规）受完整的 CVE⁺ 闭包约束。架构律法——即**作为度量标准**来衡量其他产物闭包性的律法——接受的是**操作性验证（operational verification）**，而非形式化验证：即上述准则 1–3。这并非豁免或漏洞，而是架构在自身所在层级（L4）上的正确**自定位（self-localisation）**。在 L4 内部适用不同的成熟度准则：操作生产率、工具不变性、生成成熟系统的能力。CVE 架构满足这些准则。

此类操作性验证对于架构律法而言十分常见（例如，ISO/IEC/IEEE 15288 是通过工业实践而非定理来验证的）。未来在足够丰富的元范畴（meta-category）中将 CVE 形式化为 L0 定理是可能的（一个关于知识产物范畴之间态射的范畴论陈述）。这样的形式化会在更丰富的系统中将 CVE 从 L4 提升至 L0，同时不撤销其在原系统中的 L4 角色。这是典型模式：一个系统的元命题在更丰富的系统中成为对象。

## 2. 缺陷类型分类 {#defect-kinds}

每一项登记的缺陷都携带四种规范类型之一（`core.architecture.types.DefectKind` / `verum_kernel::arch::DefectKind`）：

| 类型 | 变体 | 语义 |
|---|---|---|
| **误拒（False rejection）** | `DefectKind.FalseRejection` | 原则系统性地拒绝了实践证明成熟且持久的产物。证明原则的谓词过于严格。 |
| **误纳（False acceptance）** | `DefectKind.FalseAcceptance` | 原则系统性地接纳了随后被证明不稳定的产物进入成熟状态。证明原则的谓词过于宽松。 |
| **跨层泄漏（Inter-layer leak）** | `DefectKind.InterLayerLeak` | 无法定位到七层分层结构中单一层级的缺陷 —— 证明当前分层过粗、过细或划分错误。 |
| **其他（Other）** | `DefectKind.OtherDefect(reason)` | 超出上述三种规范类型的缺陷；携带用于分诊的自由格式描述。 |

缺陷类型决定了解决路径。误拒和误纳缺陷通常在 L4 解决（谓词本身有误）；跨层泄漏缺陷通常在 L2 解决（方法论层对层边界的解读有误），但若分层结构本身需要修订，则可能升级至 L4。

## 3. `ArchitecturalDefect` 记录 {#defect-record}

```verum
public type ArchitecturalDefect is {
    short_name: Text,            // brief identifier
    arch_version: Text,          // architecture version filed against
    submitted_on: Text,          // absolute date (ISO format)
    submitter: Text,             // submitter identifier
    kind: DefectKind,            // FalseRejection | FalseAcceptance |
                                 // InterLayerLeak | OtherDefect(Text)
    witness_artefact: Text,      // pointer to a concrete artefact
                                 // demonstrating the defect
    application_context: Text,   // domain and task in which the
                                 // defect manifested
    observed_result: Text,       // what happened
    expected_result: Text,       // what would have been correct
    proposed_resolution: Resolution, // L4Revision | L2Refinement |
                                     // OtherResolution(Text)
};
```

Rust 侧镜像为 `verum_kernel::arch::ArchitecturalDefect`，由 `crates/verum_kernel/tests/k_arch_v_alignment.rs` 中的 `pin_architectural_defect_format` 锚定。

## 4. 首次编年史条目 —— 自应用 {#first-entry}

架构自身的修订程序首先被应用于架构自身。针对前一修订版（v0.3）共登记了七项缺陷，并通过本编年史予以解决，产出了 v0.4。第一项缺陷以完整记录形式给出，以演示该纪律；其余六项以简略形式给出（在每种情况下，上文 §3 的完整记录字段均可从简略叙述中恢复）。

### 缺陷 1 —— E 轴上的语义模糊 {#defect-1-semantic-blur-on-the-e-axis}

**记录（CVE-L4）。**

| 字段 | 值 |
|---|---|
| **简短名称** | E 轴上的语义模糊 |
| **架构版本** | v0.3 |
| **类型** | `DefectKind.OtherDefect("conflation across three senses of executability")` |
| **见证产物** | 前一修订版的 §2.3；未消歧义的裸短语“working representation”（工作表示） |
| **应用上下文** | 对具有执行历史但当前不具备重新部署结构就绪性的程序进行的 CVE 审计 |
| **观测结果** | 产物因过去曾经执行而获得了“E 闭合”状态，但其当前形态却无法部署 —— 形式化的 E 轴未能反映实际的操作状态 |
| **预期结果** | E 轴要求的是**部署的结构就绪性（structural readiness for deployment）**，区别于当下执行的事实以及过去使用的编年史 |
| **建议解决方案** | `Resolution.L4Revision` —— 引入显式的三重语义消歧，将 `StructuralReadiness` 固定为 E 的规范释义 |
| **已落地解决方案** | 新增区分 `StructuralReadiness` / `CurrentExecution` / `PostFactumChronicle` 的章节；并将该区分传播至原则陈述、判定规则、审计记录格式与主要结论；在两侧新增 `ExecutabilitySense` 类型；健全性锚定 `executability_sense_canonical_unique` 强制唯一的规范释义；确保三种语义在审计时不会发生静默混淆 |

**可操作化（CVE-L0）。**

- `core/architecture/types.vr` 中带有三个变体的 [`ExecutabilitySense`](./three-axes.md#three-senses) 枚举；
- `core/architecture/types.vr` 中的健全性锚定 `executability_sense_canonical_unique`；
- `core/architecture/types.vr` 中的 `ShapeDeclarations.e_sense: Maybe<ExecutabilitySense>` 字段；
- 审计记录格式显式携带 `e_sense`。

### 缺陷 2 —— 缺少审计终止条件 {#defect-2-audit-termination-missing}

**记录（CVE-L4）。**

**类型。** `DefectKind.OtherDefect("no halting criterion for the audit procedure")` —— 缺失的操作要素。

**见证。** 前一修订版 §3.3 的判定规则确定了对缺陷产物采取的动作（补充、降级、删除），却没有确定结束审计程序本身的准则。

**观测。** CVE 审计陷入了永无止境的打磨而缺乏停机点——即*无界审计（boundless audit）*反模式。

**解决方案。** `Resolution.L4Revision` —— 引入显式的[通过已声明目的界定的审计终止准则](./overview.md#purpose-disclosure)：当产物的配置满足其 `Purpose` 中声明的阈值时，审计结束。审计记录格式新增 `Purpose` 和 `audit_complete?` 字段；判定规则明确指出，当目的已满足时，三种动作均不适用（即[第四种决议](./seven-configurations.md#deciding-rule)：保持原样不变）。

**可操作化（CVE-L0）。**

- 在 `core/architecture/types.vr` 与 `crates/verum_kernel/src/arch.rs` 中新增类型 `Purpose`、`CveThresholdK`、`CveThresholdV` 与 `CveThresholdE`；
- `core/architecture/types.vr` 中的 `ShapeDeclarations.purpose: Maybe<Purpose>` 字段；
- [`AP-037 BoundlessAudit`](../anti-patterns/articulation.md#ap-037) 在缺少已声明 `Purpose` 的任意 `strict: true` cog 上以 `Error` 严重级别触发——谓词 `check_boundless_audit` 位于 `crates/verum_kernel/src/arch_anti_pattern.rs`（当前检查 `d.purpose.is_some()`；`k_min`/`v_min`/`e_min` 会被解析并存储在 `ShapeDeclarations` 上，供下游审计消费方使用）。

### 缺陷 3 —— 隐式的认知-方法论普遍主义 {#defect-3-implicit-cognitive-methodological-universalism}

**记录（CVE-L4）。**

**类型。** `DefectKind.FalseRejection` —— 该原则系统性地拒绝了超出分析性可表达性范围的成熟产物（大师的活态经验、个体化风格、整体-关系性实践）。

**见证。** 前一修订版的 §1 未声明自身的基质（substrate）；它将自身呈现为没有边界区域的普遍中立装置。

**观测。** 处于不可表达的精通区域内的产物在形式上被归类为 `[I]` 违规者，尽管它们在自身的基质中已然成熟（一种不同于 CVE 分析-分解模式的成熟度评判方式）。

**解决方案。** `Resolution.L4Revision` —— 显式声明[分析-分解基质](./overview.md#substrate-disclosure)；肯定替代基质的平等地位；将 CVE 区域限定在每个产物的*可表达轮廓（articulable contour）*；使 [CVE 区域与 CVE 区域之外](./overview.md#cve-zone) 的边界显式化。

**可操作化（CVE-L0）。**

- 在 `core/architecture/types.vr` 与 `crates/verum_kernel/src/arch.rs` 中新增包含四个变体（`AnalyticDecompositional`、`HolisticRelational`、`ActionCentric`、`TraditionTransmitting`）的 `CognitiveSubstrate` 类型；
- `core/architecture/types.vr` 中的 `ShapeDeclarations.substrate: Maybe<CognitiveSubstrate>` 字段；
- [`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038) 在未声明基质的严格模式 `[T]` cog 上以 `Error` 严重级别触发——谓词 `check_implicit_substrate` 位于 `crates/verum_kernel/src/arch_anti_pattern.rs`。

### 缺陷 4 —— Curry-Howard-Lawvere 过度外推 {#defect-4-curry-howard-lawvere-over-extrapolation}

**记录（CVE-L4）。**

**类型。** `DefectKind.OtherDefect("the eponymous formal anchoring extrapolated beyond its current state of development")`（作为名义代表的形式锚定被外推至超越其当前发展状态的范围）。

**见证。** 前一修订版的 §4 标题为“形式基础（Formal base）”（而非“锚定（anchoring）”）；它暗示 CHL 是 CVE 的普遍锚定，而非若干并行锚定中发展最成熟的一个。

**观测。** 尚未进行 CHL 形式化的领域（控制论、分布式协议、制度设计）静默地继承了它们并不满足的 CHL 语义；其领域特定的锚定仍未获承认。

**解决方案。** `Resolution.L4Revision` —— 将 §4 更名为“形式锚定（Formal anchoring）”；增补包含并行领域锚定的 §4.5（自动机理论、控制论、分布式协议、函数式系统、制度设计）；区分*方法论层面的 CVE*（形式锚定之前）与*已锚定-形式化的 CVE*（之后）。

**可操作化（CVE-L0）。**

- 在 `core/architecture/types.vr` 与 `crates/verum_kernel/src/arch.rs` 中新增包含七个变体的 `FormalAnchoring` 类型；
- `core/architecture/types.vr` 中的 `ShapeDeclarations.anchoring: Maybe<FormalAnchoring>` 字段；
- [`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039) 在非 CHL 基础（`CustomFoundation`）下且未声明锚定的任意 `[T]` cog 上触发（严格模式下为 `Error`，否则为 `Warning`）——谓词 `check_anchoring_overextension` 位于 `crates/verum_kernel/src/arch_anti_pattern.rs`。

### 缺陷 5 —— 文化特定谱系 {#defect-5-culturally-particular-lineage}

**记录（CVE-L4）。**

**类型。** `DefectKind.FalseRejection` —— 未能引证严谨知识工作的成熟并行传统。

**见证。** 前一修订版的 §19 列举了五条西方基础谱系，但未声明其文化定位。

**观测。** 并行传统（古典印度正理派 Nyāya、中世纪伊斯兰教义学 kalām / 法源学 uṣūl al-fiqh、中国律法编纂、经由中观派 Mādhyamika / 陈那–法称 Dignāga–Dharmakīrti 的佛教概念分析、希腊化三段论）在谱系中被静默忽略，仿佛它们不存在或处于次等地位。

**解决方案。** `Resolution.L4Revision` —— 将该选择确立为对*当前形式化就绪度*的事实陈述（CHL 在其中结晶成形的西方数学-工程谱系），而非价值偏好；将[并行传统](./overview.md#lineage-boundary)登记为开放研究方向；**不**宣称西方独特性；随着并行锚定形式化的成熟，欢迎将其纳入。

**可操作化（CVE-L0）。**

- [谱系边界章节](./overview.md#lineage-boundary)记录了该选择及开放方向；
- `FormalAnchoring.CustomAnchoring(name)` 变体（`core/architecture/types.vr`，在内核侧镜像为 `verum_kernel::arch::FormalAnchoring::CustomAnchoring`）支持来自任何传统的用户注册锚定。

### 缺陷 6 —— 分层教条 {#defect-6-stratification-dogma}

**记录（CVE-L4）。**

**类型。** `DefectKind.OtherDefect("operational choice presented as necessity")`（将操作性选择呈现为必然性）。

**见证。** 前一修订版的 §6 将七个层级称为“最小集合（the minimal set）”，暗示这是唯一正确的分层方式。

**观测。** 更粗或更细的分层未获审视即被拒绝；修改层数不被视为可接受的操作。

**解决方案。** `Resolution.L4Revision` —— 将七个层级重述为**工作集（working set）**，当系统性观测显示出跨层泄漏或工具重复时，明确允许通过本编年史对其进行修订。明确指出该选择是操作性的，而非教条性的。

**可操作化（CVE-L0）。**

- [七个层级导论](./seven-layers.md)将该分层界定为工作集；
- 本编年史是在有充分理据时修订层数的规范机制。

### 缺陷 7 —— 对未来实践规范的预测性过度投入 {#defect-7-predictive-over-investment-in-future-practices-specification}

**记录（CVE-L4）。**

**类型。** `DefectKind.OtherDefect("scenario-bound validity claim — methodological L3 specification confused with prediction of future practices")`（绑定情景的有效性主张 —— 将方法论 L3 规范与对未来实践的预测混为一谈）。

**见证。** 前一修订版的 §21 使用了陈述语气（“AGI X 将需要 CVE 闭包 Y”），将 CVE 的有效性绑定到特定情景的实现上。

**观测。** 对未来实践的讨论被读作预测；若某个情景未能实现，CVE 的适用性似乎就会受到削弱。

**解决方案。** `Resolution.L4Revision` —— 将 §21 改写为**条件语气**：“若领域 X 出现，其 CVE 闭包需要 Y”。该规范由此确立为关于尚未存在的学科*将需要什么*的方法论 L3 陈述，而非对该学科必然存在的预测。

**可操作化（CVE-L0）。** 在类型系统层面无——条件语气纪律是针对规范的写作约定，而非针对用户代码的可检查谓词。在下文 §7 中作为[开放不变量 6](#finding-r6) 进行跟踪。

### 首次修订的总结裁决 {#summary-verdict-of-the-first-revision}

全部七项缺陷均在 **L4（架构修订）**解决——它们关涉架构律法本身，而非架构律法在任何特定领域中的应用方法论。**承重核心**——K/V/E 三元组闭包、七层分层结构、审计协议、状态分类体系——均保持不变。此次修订**扩展了文档的显式自我认知**：

- 自身的认知基质（分析-分解型）；
- 形式锚定的边界（CHL 为名义代表，承认并行锚定）；
- 谱系的文化定位（西方数学-工程谱系作为事实陈述，而非偏好）；
- 分层的操作性（七个层级作为工作集）；
- 审计的终止准则（已声明目的）；
- 前瞻性规范的条件语气地位。

核心并未重构。这是架构修订编年史在架构自身材料上运作的**首次公开展示**——是 L4 自应用从描述向可观测行动的转变。

这七项缺陷修复在 Verum 侧的可操作化落地于两个层级：

- **类型系统层** —— `core/architecture/types.vr` 中的类型（在 `crates/verum_kernel/src/arch.rs` 中镜像）：`ExecutabilitySense`、`CognitiveSubstrate`、`FormalAnchoring`、`CveThresholdK`、`CveThresholdV`、`CveThresholdE`、`Purpose`、`ArchitecturalDefect`、`DefectKind`、`Resolution`。
- **反模式层** —— 规范 46 模式名册中针对目的、基质与锚定披露的 `AP-037`、`AP-038`、`AP-039` 条目（`AP-033`..`AP-036` 覆盖引用、假设、解释与观察者冒充卫生，而 `AP-040` 关闭了下文 §7 中的开放不变量 4）。

## 5. 新缺陷如何登记 {#5-how-a-new-defect-gets-registered}

该程序镜像了规范 §20.4：

1. **观测（Observe）。** 审查者或外部研究者展示一个案例，表明架构原则 (a) 系统性地拒绝了实践证明成熟的产物，(b) 将随后被证明不稳定的产物接纳为成熟状态，或 (c) 产生了当前分层结构未能解决的跨层泄漏。
2. **建档（Document）。** 填写 `ArchitecturalDefect` 记录，附上见证产物、应用上下文、观测结果与预期结果。
3. **分诊（Triage）。** L3 元方法论审查对缺陷进行分类：它存在于架构律法本身（需要 L4 修订），还是存在于应用方法论之中（L2 精化即可）？`proposed_resolution` 字段记录该裁决。
4. **解决（Resolve）。** L4 修订落地于新的公开版架构文档。L2 精化落地于方法论层（本站点下的 `architecture-types/*.md` 文档、`verum_kernel` 中的 `check_*` 谓词等），而不触及规范文本。
5. **锚定（Pin）。** 每一项解决方案都由跨侧锚定测试（内核 ↔ Verum）锚定，以防止架构文本与可操作实现之间发生静默漂移。

## 6. 自应用 —— 编年史的编年史 {#6-self-application-the-chronicle-s-chronicle}

架构修订编年史自身也是一个受演进约束的架构产物。[`pin_architectural_defect_format`](../cross-side-pin.md) 跨侧测试验证规范格式在各版本间保持稳定；格式本身可在 L4 进行修订，但必须通过已建档的编年史条目进行。

这闭合了递归：架构的演进机制通过自身演进，具备成文程序，无需外部权威。由此涌现的属性是**批判下的反脆弱性**——每一份公开发布的审计、每一次对抗性攻击分析、每一次外部审查都会反馈回编年史，从而强化架构而非取代它。

## 7. 开放不变量与已知局限 {#7-open-invariants}

架构修订程序运行在一个受跟踪的**开放不变量（open invariants）**集合之上——即与当前表述一并记录的显式局限与已解决发现，每项均带有具体的处理方案。

### 开放不变量 1 —— `[P]` 公设的 V 轴措辞 {#open-invariant-1}

规范 §3.5 将 `[P]` 描述为“C 已接纳、V 缺失、E 已接纳”，而操作性释义（镜像于 `Lifecycle.Postulate(citation)` / `verum_kernel::arch::Lifecycle::Postulate`，并呈现于 [seven-symbols.md](./seven-symbols.md#3-4-p-postulate-accepted-via-citation)）将 V 轴视为**委托给外部可信基础（delegated to an external trusted base）**，而非缺失。两种释义在操作上是一致的——引用本身即是外部 V——仅在措辞上存在“内部缺失”与“外部”之别。**处理方案：** 文档统一使用“外部 V（external V）”；操作语义无歧义。

### 开放不变量 2 —— 定义的 E 轴“平凡可执行” {#open-invariant-2}

规范 §3.5 将 `[D]` 描述为“E 存在”；`seven-symbols.md` 将其表述为“在平凡意义下可执行——定义归约至其自身”。两者等价：定义的 E 见证正是该类型本身。**处理方案：** 规范与实现之间一致；无缺陷。

### 开放不变量 3 —— 普遍性主张措辞与基质有界区域 {#open-invariant-3}

规范 §22 宣布 CVE 为“知识工程的普遍架构律法”；规范 §1.5 将 CVE 区域限定在分析-分解基质之内。**处理方案：** 规范 §22 中的“普遍（universal）”解读为“适用于每一个容许显式表达的产物”；不可表达的精通依构造位于 CVE 区域之外。该边界由 [`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038) 可操作化，并通过[基质披露](./overview.md#substrate-disclosure)进行披露。无缺陷；边界划分已显式化。

### 开放不变量 4 —— 表达卫生的自指纪律（已解决） {#open-invariant-4}

**背景：** 规范 §16 将“绝不自我-X，永远是算子 + 不动点”形式化为表达卫生规则。最初，`AP-006 RegisterMixing` 与 `AP-036 ObserverImpersonation` 覆盖了语域冲突，但尚无专门针对省略算子见证的自指 `Shape` 触发的检查。

**解决方案：** 开放不变量 4 通过在两侧引入一等类型与专属反模式予以关闭：

1. **`FixpointClass`** —— 不动点定理的泛性质分类器，即记录 $(\mathrm{category}, \mathrm{endomorphism\_class}, \mathrm{theorem})$，包含三个组件枚举（`FixpointCategory`、`EndomorphismClass`、`FixpointTheorem`）与四个智能构造器（`fixpoint_class_banach`、`fixpoint_class_tarski`、`fixpoint_class_adamek`、`fixpoint_class_custom_fixpoint`）。见[表达卫生 §8.1](./articulation-hygiene.md#fixpoint-class-universal)。
2. **`SelfReferenceWitness`** —— 记录 `{ operator, fixed_point, fixpoint_class }`，将算子 + 不动点配对打包为一等已声明属性。
3. **`ShapeDeclarations.self_reference: Maybe<SelfReferenceWitness>`** —— 将该见证与 `purpose`、`substrate`、`anchoring` 和 `e_sense` 一并打包。
4. **`AP-040 SelfReferenceWithoutOperator`** —— 内核谓词（`check_self_reference_without_operator`），当提供了 `ctx.self_module_path` 且 cog 的 `Shape` 展现出自我-X 模式（`composes_with` 中包含 `self_path`、`exposes`/`requires` 中的 `Read`/`Write` 资源标签或 `CustomCapability` 标签）而 `declarations.self_reference` 为 `Maybe.None` 时触发（严格模式下为 `Error`，否则为 `Warning`）。（当 `ctx.self_module_path` 为空时，该谓词返回 `None`；在 `phase_ats_v`、`verum arch check` 和 `verum audit --arch-corpus` 中接入 `self_module_path` 与内核谓词及探针分开跟踪。）
5. **`@kernel_discharge("kernel_arch_self_reference_check")`** —— 位于 `core/architecture/anti_patterns.vr` 的内核消除桥接。

该关闭举措将 §16 从非正式审查规程提升为内核目录和探针套件中类型化的 L4 架构属性。参见：

- [`AP-040` 条目](../anti-patterns/articulation.md#ap-040)：谓词、检测范围及修复配方。
- [表达卫生 §8](./articulation-hygiene.md#self-reference-spec)：算子 + 不动点纪律及演算示例。
- 内核侧：`verum_kernel::arch::{FixpointClass, SelfReferenceWitness}` 与 `verum_kernel::arch_anti_pattern::check_self_reference_without_operator`。
- 跨侧锚定：`crates/verum_kernel/tests/k_arch_v_alignment.rs` 中的 `pin_fixpoint_class_four_canonical` 与 `pin_self_reference_witness_format`。

### 开放不变量 5 —— 缺乏显式谓词的 L5 可再生性 {#open-invariant-5}

规范 §6.6 将“可再生性（regenerability）”（语料库可从原语 + 推理规则中恢复）列为承重的 L5 属性。`verum audit --bundle` 输出执行诊断（`l4_load_bearing: false`），尚未对**全语料库可再生性**求值谓词。**处理方案：** 延后。将可再生性转化为可执行谓词需要无歧义地规范原语集合与推理规则；目前该项继续作为 `ArchitecturalDefect` 跟踪，其 `kind: DefectKind.OtherDefect("regenerability predicate not yet operational")` 且 `proposed_resolution: Resolution.L2Refinement`。

### 开放不变量 6 —— 条件语气情景约定 {#finding-r6}

依据上文缺陷 7，规范 §21 采用条件语气（“若领域 X 出现，其 CVE 闭包需要 Y”）。编译器不对散文文档强制校验语法语气；作者若写下陈述语气的预测，虽违反规范写作约定，但不会触发任何反模式。**处理方案：** 有意为之。§21 条件语气纪律是针对规范的编辑约定，而非针对用户代码的可检查架构谓词。

这六项共同构成了架构的**开放不变量表层**。成熟的知识系统都会维护一部记录攻击、缺陷与回应的显式编年史——它们无一例外都是同一原则的实例：**将针对产物的批判历史以及对其作出的回应固定下来**。

## 8. 交叉引用 {#8-cross-references}

依据[三个维度 §5](./three-axes.md#5-cross-references)引入的关系标记约定：

- *框架：* [CVE 概览](./overview.md) —— 普遍的 CVE 架构律法（本页记录其演进编年史）。
- *精化：* [表达卫生](./articulation-hygiene.md) —— 由 CVE-AH 区段可操作化的 L6 语域禁止纪律。
- *操作化：* [反模式目录 —— CVE 表达卫生区段](../anti-patterns/articulation.md#cve-articulation-hygiene-band-ap-033--ap-040) —— 实现架构承重原语的八条具体反模式（引用卫生、假设成熟化、成熟语料库中的解释、观察者冒充、无界审计、隐式基质、锚定过度延伸、无算子 + 不动点的自指）。
- *操作化：* [对抗性威胁建模 —— AT-6..AT-10](../red-team.md#attack-vector-at-6-retracted-citation-laundering) —— 针对 CVE-AH 原语的攻击向量闭包。
- *锚定检验：* [跨侧锚定规范](../cross-side-pin.md) —— 保持规范、Verum 表层与内核实现三方对齐的不变量。
