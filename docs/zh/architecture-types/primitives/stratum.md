---
sidebar_position: 8
title: "Stratum——逻辑可容许分层"
description: "MsfsStratum 原语：cog 的逻辑可容许性画像（LFnd / LCls / LClsTop / LAbs——构造性 / 经典 / 经典+反射 / 绝对）。根据 AFN-T α，LAbs 不可容许。"
slug: "/zh/docs/architecture-types/primitives/stratum"
locale: "zh"
canonicalId: "architecture-types/primitives/stratum"
canonicalSha256: "090e61af192a65d7"
---

# Stratum——逻辑可容许分层 {#stratum-logical-admissibility-stratum}

ATS-V 中的 **stratum（分层）** 是 cog 的**逻辑可容许性画像**：即允许其内容使用哪些推理原则，以及因此它在哪些 Foundation 画像下是可容许的。stratum 原语回答的问题是：*“这个 cog 承担了多大程度的逻辑承诺？”*

:::info{title="名称借用——而非 𝔐 的 MSFS 分层"}
变体名称 `LFnd` / `LCls` / `LClsTop` / `LAbs` 借用自 MSFS（[Sereda 2026,
DOI 10.5281/zenodo.19755781](https://doi.org/10.5281/zenodo.19755781)），但 ATS-V 中的 stratum 度量的是**不同的事物**。在正统 MSFS 中，分层**按角色**对模空间 `𝔐` 中的对象进行分类——`L_Fnd` = 丰富基础（R1）–（R5），`L_Cls` = *分类器*（M1）–（M5）（诸如 $\infty$-cosmos 或单值基础之类的元框架，而非“经典系统”），`L_Cls^⊤` = 极大分类器——而 ATS-V 的 stratum 则对 cog 的*推理承诺*分级：构造性 → 经典 → 经典 + 反射 → 绝对。这两条阶梯仅在顶端相接：此处 `LAbs` 不可容许，正是*因为* AFN-T 在那里证明了 `L_Abs = ∅`。关于忠实于论文的定理 MSFS 坐标，请参阅 [MSFS 坐标](../../verification/msfs-coord.md)。
:::

```verum
public type MsfsStratum is
    | LFnd
    | LCls
    | LClsTop
    | LAbs;
```

四个分层按逻辑承诺递增排列：

| 分层 | 释义 | 可容许性 |
|------|------|----------|
| **LFnd** | 基础层——基本内容 | 始终可容许 |
| **LCls** | 经典层——经典推理 | 在经典基础下可容许 |
| **LClsTop** | 经典顶层——带顶层反射的经典推理 | 在反射塔解除证明（reflection-tower discharge）下可容许 |
| **LAbs** | 绝对层——绝对 / 反射量化 | 根据 AFN-T α（MSFS 定理 5.1）**不可容许** |

## 1. 为什么要分层？ {#1-why-a-stratification}

MSFS 规范解决基础数学中的一个经典问题：随着证明论强度的攀升，你会获得更强的推理原则，但同时也会承担更高的不一致性风险。合理的分层使高强度内容保持*可寻址*（你可以对其推理，并在分层间迁移结果），同时防止高强度内容*污染*较弱的分层。

Verum 的 `MsfsStratum` 将分层提升为一等概念。cog 的分层需要显式声明，并在 [`AP-007 StratumAdmissibility`](../anti-patterns/classical.md#ap-007) 中起关键支撑作用。

## 2. 四个分层详解 {#2-the-four-strata-in-detail}

### 2.1 `LFnd`——基础层 {#2-1-lfnd-foundational}

基础级别。此处的内容：

- 仅使用构造性推理。
- 避免经典原则（排中律 LEM、选择公理 AC）。
- 在每一个 Foundation 画像下都可容许。

这是应用代码的默认分层。绝大多数未显式声明分层的 cog 均默认为 `LFnd`。

### 2.2 `LCls`——经典层 {#2-2-lcls-classical}

经典级别。此处的内容：

- 可以使用经典原则（LEM、AC）。
- 在允许这些原则的基础下可容许（`ZfcTwoInacc`、`Cic`）。
- 在纯构造性基础（`Hott`、`Cubical`）下*不可容许*。

位于 `LCls` 的 cog 与采用 `Hott` 基础的 cog 交互时，需要显式的推理桥接。

### 2.3 `LClsTop`——带顶层反射的经典层 {#2-3-lclstop-classical-with-top-level-reflection}

经典顶层增加了顶层反射——即在顶层对元理论自身的真值谓词进行推理的能力。此处的内容：

- 使用经典原则外加反射。
- 在元理论对所需 k 满足 REF^k 的基础下可容许（参见[反射塔](../../verification/reflection-tower.md)）。

`LClsTop` 是在不冒绝对量化异常风险的前提下可容许的最强分层。

### 2.4 `LAbs`——绝对层 {#2-4-labs-absolute}

绝对级别。此处的内容：

- 使用绝对 / 反射量化。
- 根据 AFN-T α（MSFS 定理 5.1）**不可容许**。
- 将 cog 声明为 `LAbs` 会触发分层可容许性检查；该检查要求提供显式的力迫扩张（forcing-extension）认证。

在实践中，没有任何生产代码位于 `LAbs`。该变体存在于类型系统中是为了*防止*意外升级——需要提及 `LAbs` 内容的 cog 必须通过显式的可容许性证书进行，而不能通过静默继承。

## 3. 分层可容许性检查 {#3-the-stratum-admissibility-check}

当非 `LAbs` 的 cog 在没有可容许性证书的情况下提及 `LAbs` 分层的内容时，会触发 `AP-007 StratumAdmissibility`：

```verum
@arch_module(stratum: MsfsStratum.LFnd)
module my_app.production;

mount core.meta.absolute_reflective;     // <-- 示例名称；
                                         //     LAbs 分层内容

// 触发 AP-007：LFnd cog 提及了 LAbs 内容。
```

诊断信息会建议采用以下方式之一：

1. 将相关内容移入带有显式 `@admissibility_certificate(...)` 属性的 `LAbs` cog 中，用以记录力迫扩张论证。
2. 移除相关内容（生产代码通常不需要绝对反射）。
3. 在显式反射解除证明下将其替换为 `LClsTop` 内容。

## 4. `@admissibility_certificate(...)` 属性 {#4-the-admissibilitycertificate-attribute}

当确实需要 `LAbs` 内容时——通常见于高阶证明语料库——可通过可容许性证书将准入过程显式化：

```verum
@arch_module(stratum: MsfsStratum.LAbs)
@admissibility_certificate(
    method:    "forcing extension",
    citation:  "Shoenfield 1971 — absoluteness of forcing",
    condition: "ground model is L (the constructible hierarchy)",
)
module my_app.advanced.absolute_proof;
```

该证书的作用包括：

- 为当前特定 cog 解除 AFN-T α 不可容许性禁令。
- 将引用文献加入框架公理清单。
- 成为项目审计编年史中的关键支撑项——项目的可靠性（soundness）依赖于所引用的绝对性定理。

## 5. MSFS 坐标审计 {#5-the-msfs-coordinate-audit}

`verum audit --bundle` 会遍历每个带注解的 cog 并校验其*坐标*——即 `(Foundation, Stratum)` 二元组。该坐标必须在 cog 所声明的 Lifecycle 下是可容许的：

| Foundation | Stratum | 可容许的 Lifecycle |
|------------|---------|---------------------|
| ZfcTwoInacc | LFnd | 全部 |
| ZfcTwoInacc | LCls | Definition / Conditional / Theorem（附引用的 LEM/AC） |
| ZfcTwoInacc | LClsTop | Postulate / Conditional |
| ZfcTwoInacc | LAbs | Postulate（附可容许性证书） |
| Hott | LFnd | 全部 |
| Hott | LCls | Conditional（LEM 作为经典附加项引入） |
| Hott | LClsTop | Postulate |
| Hott | LAbs | Postulate（附可容许性证书） |

超出上表范围的坐标，若 cog 声明隶属于 `LAbs`，则触发 [`AP-011 AbsoluteBoundaryAttempt`](../anti-patterns/articulation.md#ap-011)；若主体使用了与所声明基础不同的构造，则触发 [`AP-026 FoundationContentMismatch`](../anti-patterns/articulation.md#ap-026)。

## 6. Stratum 与语域混用模式 {#6-stratum-and-the-register-mixing-pattern}

一个微妙的交互点：`AP-006 RegisterMixing` 反模式会检查单个证明体是否未通过显式语域桥接策略（register-bridge tactic）就混用了两种 MSFS *语域*（α-直接、ε-间接、经典、构造性）。语域比分层*更精细*——单个分层可以支持多个语域。

两者的对应关系如下：

| Stratum | 可容许的语域 |
|---------|--------------|
| LFnd | α-构造性、ε-构造性 |
| LCls | α-经典、ε-经典，以及 LFnd 的各语域 |
| LClsTop | 所有语域 |
| LAbs | 所有语域，以及绝对语域 |

分层允许多个语域的 cog 可以使用这些语域，但在同一证明体内混用时仍需使用语域桥接策略。

## 7. 默认分层行为 {#7-default-stratum-behaviour}

未显式声明分层的 cog 默认处于 `LFnd`。这是*最严格*的默认值——未经以下任一操作，cog 无法提及经典内容：

1. 通过 `@arch_module(stratum: ...)` 声明更高的分层，或
2. 通过桥接导入经典内容。

该默认值使得 `LFnd` cog 按构造即保持安全。

## 8. 实战示例——多分层项目 {#8-worked-example-multi-stratum-project}

```verum
// LFnd 分层：生产代码，完全构造性
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LFnd,
    lifecycle:  Lifecycle.Theorem("v1.0"),
)
module my_app.production.payment;

// LCls 分层：用于知名经典定理中的经典内容
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LCls,
    lifecycle:  Lifecycle.Conditional(["LEM admitted at this stratum"]),
)
module my_app.classical.continuum_proof;

// LClsTop 分层：带顶层反射的经典推理
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LClsTop,
    lifecycle:  Lifecycle.Postulate("Pohlers 2009 · iterated reflection"),
)
module my_app.advanced.reflection_proofs;
```

审计工具会遍历语料库并报告每个 cog 的分层：

```
$ verum audit --arch-corpus

ATS-V whole-corpus cross-cog architectural analysis
─────────────────────────────────────────────────────
  N annotated cogs walked; M cross-cog violations.

  Cog                     Foundation      Stratum   Modality
  ──────────────────────  ──────────────  ────────  ────────
  …
```

每个 cog 占一行，并带有 Stratum 列——命令不提供 `--filter` 选项，也没有分布汇总；如需统计分布，可自行对该列计数。

绝大多数 cog 处于 `LFnd` 才是健康状态。沿着分层阶梯向上攀升是被允许的，但应当出于审慎的设计选择。

## 9. 交叉引用 {#9-cross-references}

- [Foundation 原语](./foundation.md)——与 Stratum 交互的元理论画像。
- [Lifecycle 原语](./lifecycle.md)——受分层强度约束的 CVE 七符号分类体系。
- [反模式 AP-006 RegisterMixing](../anti-patterns/classical.md#ap-006)。
- [反模式 AP-007 StratumAdmissibility](../anti-patterns/classical.md#ap-007)。
- [反模式 AP-011 AbsoluteBoundaryAttempt](../anti-patterns/articulation.md#ap-011)——规范的分层可容许性检查。
- [反模式 AP-026 FoundationContentMismatch](../anti-patterns/articulation.md#ap-026)——主体与所声明基础的一致性检查。
- [验证 → MSFS 坐标](../../verification/msfs-coord.md)——可执行的 MSFS 坐标机制。
- [验证 → 反射塔](../../verification/reflection-tower.md)——解除证明阶梯。
