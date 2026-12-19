---
sidebar_position: 5
title: "CVE — 七个层级 (L0 .. L6)"
description: "同样的三个 CVE 问题在对象层、证明层、方法层、基础层、形态层、传达层与框架层会得出不同的答案。七层划分组织了 Verum 的审计门禁。"
slug: "/zh/docs/architecture-types/cve/seven-layers"
locale: "zh"
canonicalId: "architecture-types/cve/seven-layers"
canonicalSha256: "8342f13deb26a7a3"
---

# CVE — 七个层级 (L0 .. L6) {#cve-seven-layers-l0-l6}

## 文档 CVE 自应用 {#document-cve-declarations}

```verum
ShapeDeclarations {
    purpose: Some(Purpose {
        role: "stratification of CVE application into seven layers + Verum-to-spec mapping",
        k_min: CveThresholdK.FullWitness,
        v_min: CveThresholdV.NamedCertification,
        e_min: CveThresholdE.StructurallyReady,
    }),
    substrate: Some(CognitiveSubstrate.AnalyticDecompositional),
    anchoring: Some(FormalAnchoring.CurryHowardLawvere),
    e_sense:   Some(ExecutabilitySense.StructuralReadiness),
    self_reference: None,
}
```

`Lifecycle`：`[D]` 七层划分的定义（层级在此定义；修订通过[架构修订编年史](./architectural-revisions.md)进行）。

CVE 框架提出三个问题：*是否可构造？是否可验证？是否可执行？*在不同的抽象层级对*同一产物*提出这些问题会得出不同的答案——必须保持各层相互独立，以避免范畴错误。

分层具有可操作意义：某一层的 CVE 闭合检查使用一组工具，另一层则使用另一组工具。**混用层级**是隐蔽缺陷的典型根源，这些缺陷往往隐藏在“断言究竟位于*哪个层级*”的模糊性之中。七层集合是一个**工作集**，能够在各个操作工具所针对的产物类型之间给出清晰划分；更粗的分层会在同一层内混杂多种工具类别，更细的分层则会产生跨层重复。这一选择基于操作考量而非教条；当系统性观察表明当前分层会产生跨层泄漏或工具重复时，层数的修订将通过[架构修订编年史](./architectural-revisions.md)进行登记。

Verum 将 CVE 的应用划分为**七个层级**，从 L0 到 L6。每项审计门禁都定位在特定层级；bundle 聚合器则将跨层级的裁决合并为单一的 **L4 承重**声明。

本页阐述这七个层级、每个层级提出的问题，以及在每个层级上运行的审计门禁。

## 1. 七个层级一览 {#1-the-seven-layers-at-a-glance}

| 层级 | CVE 问题的主体 | 示例提问 |
|------|----------------|----------|
| **L0** | 对象本身——代码、值、定理陈述 | “`add(2, 3) = 5` 是否满足 C-V-E？” |
| **L1** | 证明——证明项或证明证书 | “`add(2, 3) = 5` 的*证明*是否满足 C-V-E？” |
| **L2** | 证明方法——策略 / 策略步骤 / SMT 调用 | “所使用的*策略*是否满足 C-V-E？” |
| **L3** | 证明方法的基础——元理论 | “ZFC + 2-inacc 是否满足 C-V-E？” |
| **L4** | 承载证明的架构形态 | “该 cog 的 `Shape` 是否满足 C-V-E？” |
| **L5** | 面向读者的证明传达 | “该审计报告是否满足 C-V-E？” |
| **L6** | 框架本身——将 CVE 应用于 CVE | “CVE 是否满足 C-V-E？” |

每项审计门禁都有其所属层级。未经过归一化处理就将某项门禁的裁决与不同层级的门禁混合，属于范畴错误。

## 2. L0 — 对象层 {#2-l0-the-object}

**主体：** 其正确性受到检验的产物——函数体、值、定理陈述或配置常量。

**C 问题：** 该产物是否具有构造器——是否存在生成它的过程？

**V 问题：** 该产物是否具有检查机制——是否存在验证它的过程？

**E 问题：** 该产物是否能归约为可运行代码？

**本层的审计门禁：** `verum check` 和 `verum verify` 作用于 L0。类型检查器确认 C；SMT 消解器确认 V；AOT 编译器确认 E。

**示例：** 支付处理 cog 中的一个 `@verify(formal)` 函数。L0 询问：*该函数是否被构造性地定义、可由 SMT 检查，且可被 AOT 编译？* 编译器会给出全部三项的答案。

## 3. L1 — 证明层 {#3-l1-the-proof}

**主体：** 不是产物本身，而是它的证明——证明项、SMT 证书或内核消解见证。

**C 问题：** 该证明是否具有构造性的证明项？

**V 问题：** 该证明项是否可重新检查？

**E 问题：** 该证明项是否能归约为一个（通常为空操作的）计算产物？

**本层的审计门禁：** `verum audit --kernel-recheck` 遍历每条定理，并对照可信基重新检查其证明项。

**本层为何区别于 L0：** 一个函数可能在 L0 上是正确的，但并未随附显式证明（L1）。一个函数也可能拥有证明（L1 的 C 为正），但内核并未对其重新检查（L1 的 V 缺失）。

## 4. L2 — 证明方法层 {#4-l2-the-proof-method}

**主体：** 证明是*如何*产生的——策略、SMT 求解器或综合搜索。

**C 问题：** 该策略是否具有构造性？

**V 问题：** 在缺乏特定求解器的情况下，该策略是否可重新检查？

**E 问题：** 该策略是否可执行（例如，SMT 求解器是否能够运行）？

**本层的审计门禁：** `verum audit --kernel-soundness` 将内核规则列表导出至 Coq / Lean / Dedukti 以进行独立重检；`verum smt-stats` 枚举按理论分类的策略分派情况。

**本层为何区别于 L1：** 某个 SMT 证书（L1）之所以可重检（L1 的 V 为正），可能仅仅是因为特定求解器在运行（L2 的 E 为正）。若该求解器变得不可用，L1 的裁决不受影响，但 L2 的裁决会随之改变。

## 5. L3 — 元理论层 {#5-l3-the-meta-theory}

**主体：** 证明方法赖以保持可靠性的元理论基础——ZFC、ZFC + N 个不可达基数、HoTT 等。

**C 问题：** 元理论本身是构造性的（例如 CIC）还是经典的（例如 ZFC + LEM）？

**V 问题：** 元理论的一致性是否可从更强的系统中得以证明？

**E 问题：** 元理论是否允许程序提取？

**本层的审计门禁：** `verum audit --reflection-tower` 遍历序数索引的元可靠性塔，并确认每个有限层级均能消解。`verum audit --framework-axioms` 枚举对外部语料库的引用。

**本层为何区别于 L2：** 某个策略（L2）可能在内部使用 LEM；而 LEM 的可靠性是一个 L3 问题（元理论是否允许它？），而非 L2 问题（策略是否能够执行？）。

## 6. L4 — 架构形态层 {#6-l4-the-architectural-shape}

**主体：** cog 的 `@arch_module(...)` 形态（Shape）——其能力、生命周期、基础、层级（tier）与层阶（stratum）。

**C 问题：** 该 Shape 是否得到了构造性的实现？

**V 问题：** 架构类型检查器是否允许该 Shape 与函数体相匹配？

**E 问题：** 该 Shape 是否在编译期干净地擦除，而不遗留运行时产物？

**本层的审计门禁：** `verum audit --arch-discharges` 对每个带标注的 cog 运行 40 模式目录（AP-001..AP-040）；`verum audit --counterfactual` 在反事实场景下评估架构不变量；`verum audit --adjunctions` 识别四个规范伴随。

**为何这是承重聚合层：** L4 是架构承诺与代码主体交汇的地方。通过 L4 的项目，其架构形态与代码保持一致，反模式目录干净无误，反事实不变量稳定成立。当 L4 获得完全验证时，项目的 `verum audit --bundle` 会报告 “L4-load-bearing”。

## 7. L5 — 传达层 {#7-l5-the-communication}

**主体：** 裁决如何传达给读者——审计 JSON 输出、LSP 悬停文本或诊断消息。

**C 问题：** 报告是否可构造性地生成？

**V 问题：** 报告是否自洽（符合模式校验、字段交叉引用一致）？

**E 问题：** 报告是否“可执行”，即是否能被下游工具解析？

**本层的审计门禁：** JSON 模式校验器在 bundle 阶段运行；消费该报告的下游工具充当额外验证。

**本层为何重要：** 一个项目可能在 L4 达到承重状态，但却生成了不一致的审计 JSON（缺失字段、错误裁决）。L5 捕获的是*审计自身*的错误，而非项目的错误。

## 8. L6 — 框架自身 {#9-l6--the-frame-itself}

**主体：** 将 CVE 应用于 CVE。*CVE 框架本身是否满足 C-V-E？*

**C 问题：** 该框架能否在代码中实现？（能——Verum 的 `Lifecycle` 枚举、审计分派器、门禁运行器。）

**V 问题：** 该框架是否允许重新检查？（能——CVE 状态到字形的清单是可枚举且经过审计的。）

**E 问题：** 该框架是否可执行？（能——每项审计门禁都是一个可运行的子命令。）

**本层的审计门禁：** `verum audit --bundle` 本身，外加*表述卫生*的语域禁止检查。一个无法回答自身三个问题的框架，按构造而言弱于它所分类的产物。L6 检查正是为了防止这种范畴错误。

## 9. L4 承重声明 {#9-the-l4-load-bearing-claim}

这七个层级描述了各自独立的义务；进程成功退出并不意味着它们已被消解。`verum audit --bundle` 输出与本次运行绑定的执行诊断，并将 `l4_load_bearing` 设为 false。它既不会将遗留产物作为当前证据导入，也不会证明关于所有语料库层级的全称断言。证明采纳要求针对每项义务提供精确的陈述、假设以及经检查的见证。参见[原生证明回放](../../tooling/native-proof-replay.md)。

## 10. 为何要划分层级？ {#10-why-a-stratification-at-all}

一个自然的疑问是：*“既然每一层都在问同样的三个问题，为什么不扁平化？”* 原因如下：

1. **不同层级有不同的裁决。** 一个函数可能在 L0 上可靠（函数体正确），但在 L1 上不可靠（附带的证明存在缺陷）。扁平化会丢失这一区分。
2. **不同层级有不同的门禁。** 每项门禁的输入和输出都特定于所在层级。扁平化框架无法知晓如何将 `kernel-recheck`（L1）与 `arch-discharges`（L4）结合起来。
3. **不同层级有不同的责任归属。** L0 是开发者的责任；L1 是验证器的责任；L3 是元理论的责任；L6 是框架设计者的责任。扁平化会混淆责任边界。

七层划分是使每条责任轴保持独立的*最小*层数。允许增加层级；合并任意两层则构成范畴错误。

## 11. 映射到通用 CVE 架构分层 {#11-mapping-to-the-universal-cve-architecture-stratification}

> **章节声明。** `FormalAnchoring`：`CurryHowardLawvere`——通用分层采用 CHL 范畴论术语构建。`Substrate`：`AnalyticDecompositional`。`Lifecycle`：`[D]` 定义（定义该映射关系；非定理）。

上述 Verum 七个层级是通用七层 CVE 架构分层的**操作性精化**。适用于所有知识系统（数学理论、科学语料库、法律体系、神经架构）的通用分层，按抽象级别区分七类对象：

| 通用 CVE 层级 | 对象类别 | 所在内容 |
|---------------|----------|----------|
| **CVE-L0 — 对象层** | 具有学科内容的具体断言 | 定理、定义、带有受检规范的可执行程序、带有明确预测的物理模型、现行法律、带有固定权重的已训练模型 |
| **CVE-L1 — 元语言层** | *关于* L0 对象的断言 | 元定理（Gödel、Tarski、Lawvere）、形式系统的分类、不可能定理、关于算法学习极限的定理 |
| **CVE-L2 — 方法论层** | 产生 L0/L1 的规程 | [七符号状态分类法](./seven-symbols.md)、表述卫生、声明目的纪律、代码评审规程、同行评审标准 |
| **CVE-L3 — 元方法论层** | 构建 L2 的准则 | 架构修订程序、修订编年史、面向尚未存在学科的预前规范 |
| **CVE-L4 — 架构层** | CVE 自身的形式化锚定 | [Curry-Howard-Lawvere](./overview.md#anchoring-disclosure)、Yoneda 不变性、平行领域锚定（自动机理论、控制理论、分布式协议、函数式系统、制度设计） |
| **CVE-L5 — 结构层** | 语料库级不变量 | 可再生性、反脆弱性、极小性、分层访问、作为语料库属性的审计编年史 |
| **CVE-L6 — 反哲学层** | 结构性语域禁止 | 本体论声明、作为正当性依据的传统诉求、现象学诉求、权威诉求、阐释性姿态（参见[表述卫生](./articulation-hygiene.md)） |

这两种分层是同一架构律的**兼容精化**：

| Verum 层级 | 其所属的通用 CVE 层级 | 关系 |
|------------|------------------------|------|
| Verum L0（对象——代码、值、定理陈述） | CVE-L0 | 具体断言精化 |
| Verum L1（证明项 / SMT 证书） | CVE-L0 | 具体断言精化（证明本身也是一个对象） |
| Verum L2（证明方法——策略 / SMT 调用） | CVE-L2（方法论层） | Verum 的策略*即*一种方法论规程 |
| Verum L3（元理论） | CVE-L4（架构层） | 元理论是形式化锚定的一部分 |
| Verum L4（架构形态） | CVE-L4（架构层） | 名称匹配：Verum 的形态是操作化的架构律 |
| Verum L5（审计报告） | CVE-L5（结构层） | 报告*即*语料库级的结构产物 |
| Verum L6（框架自身） | CVE-L6（反哲学层） | 名称匹配：CVE 对自身的自应用 |

**承重对齐**发生在 L4：两种分层均一致认为 L4 是*架构形态*层，当架构承诺与代码主体相契合时，Verum 的审计门禁会在 L4 报告 `verdict: load-bearing`。其他层级的差异属于表达惯例，而非架构分歧。

对于绝大多数 Verum 工程工作而言，本地分层是操作性词汇；对于跨领域的 CVE 架构工作（例如将 CVE 应用于非 Verum 知识系统），通用映射则是规范基准。

## 12. ATS-V 自身的 L0..L7 子层 — 澄清说明 {#12-ats-v-s-own-l0-l7-sub-layers-clarification}

ATS-V 使用*内部子层* L0..L7（例如 L0 架构原语、L1 cog 级标注、L2 跨 cog 检查、L3 目录模式……）来组织其自身实现。这些子层*完全位于* CVE-L4 内部——它们是架构形态层的实现级粒度划分。

这种命名冲突令人遗憾；消歧规则如下：

- 讨论通用 CVE 框架时，前缀使用 `CVE-Ln`：CVE-L0、CVE-L4、CVE-L6。
- 讨论 Verum 的验证栈（本页的主要分层）时，前缀使用 `Verum-Ln`：Verum-L0、Verum-L4（按名称对应 CVE-L4）。
- 讨论 ATS-V 的内部组织（位于 Verum-L4 = CVE-L4 内部的子层）时，前缀使用 `ATS-V-Ln`：ATS-V-L0、ATS-V-L4。

未加前缀而混用这些惯例的文档，将成为 L6 表述卫生检查的对象——对应 MTAC 频段中的 [`AP-036 ObserverImpersonation`](../anti-patterns/articulation.md#ap-036)。

## 13. 交叉引用 {#13-cross-references}

按[三轴 §5](./three-axes.md#5-cross-references)引入的惯例所做的关系标记：

- *frame：* [CVE 概览](./overview.md)——通用 CVE 架构律。
- *frame：* [三轴](./three-axes.md)——本分层所组织的 C/V/E 轴。
- *refinement：* [七种配置](./seven-configurations.md)——特化同一组轴的真值表。
- *refinement：* [七个规范符号](./seven-symbols.md)——特化同一组轴的字形分类法。
- *specialisation：* [表述卫生](./articulation-hygiene.md)——位于最顶层的 CVE-L6 语域禁止准则。
- *operationalisation：* [审计协议](../audit-protocol.md)——跨层级合并裁决的门禁运行器。
