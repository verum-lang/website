---
sidebar_position: 6
title: "Foundation — 元理论配置"
description: "Foundation 原语：ZFC-2-inacc、HoTT、Cubical、CIC、MLTT、EFF、custom —— 每个 cog 均需声明其证明语料库所依托的基础理论配置。"
slug: "/zh/docs/architecture-types/primitives/foundation"
locale: "zh"
canonicalId: "architecture-types/primitives/foundation"
canonicalSha256: "5322644ce211488a"
---

# Foundation — 元理论配置 {#foundation-meta-theoretic-profile}

在 ATS-V 中，**基础理论（foundation）**是指 cog 的证明语料库所依托的元理论配置。Verum 的验证机制允许采用多种基础理论，但并非任意一对基础理论都能自动兼容——在没有显式函子桥接的情况下组合两个基础理论相互矛盾的 cog，会触发 [`AP-005 FoundationDrift`](../anti-patterns/classical.md#ap-005)。

Foundation 原语回答的问题是：*“该 cog 的证明语料库处于哪个数学宇宙之中？”*，并且可通过 `verum audit --framework-axioms` 进行枚举。

## 1. Foundation 变体 {#1-the-foundation-variant}

```verum
public type Foundation is
    | ZfcTwoInacc
    | Hott
    | Cubical
    | Cic
    | Mltt
    | Eff
    | CustomFoundation(Text, Text);   // (名称, 引文)
```

共有六种规范配置外加一个自定义扩展出口：

| 基础理论 | 释义 | 典型用途 |
|----------|------|----------|
| **ZfcTwoInacc** | 策梅洛-弗兰克尔集合论 + 2 个强不可达基数 | 默认值。Verum 的内核规则在此配置下被证明是可靠的。 |
| **Hott** | 同伦类型论（单价基础，Univalent Foundations） | 高阶归纳类型、等价即相等。 |
| **Cubical** | 立方类型论（Cubical Type Theory） | HoTT 路径类型的计算性解释。 |
| **Cic** | 归纳构造演算（Calculus of Inductive Constructions） | Coq 的基础理论。 |
| **Mltt** | 马丁-洛夫类型论（Martin-Löf Type Theory） | 依赖类型论的直觉主义核心。 |
| **Eff** | 效应类型论（Effectful type theory） | 带有代数效应风格的理论基础。 |
| **CustomFoundation(name, citation)** | 项目特定基础理论 | 当六种规范理论无法满足需求时使用。 |

## 2. 默认值 —— `ZfcTwoInacc` {#2-the-default-zfctwoinacc}

当 `@arch_module(...)` 未指定基础理论时，编译器默认采用 `Foundation.ZfcTwoInacc`。在此基础理论下：

- Verum 的可信内核规则已被证明是可靠的（sound）。
- 可信基内核的宇宙层级是可解释的。
- 反射塔（reflection tower）的 REF^2 层能够完成证明卸载。

因此，未显式声明基础理论的项目即处于 ZFC + 2-inacc 之中。大多数生产代码都停留于此。

## 3. 基础理论兼容性表 {#3-foundation-compatibility-table}

Verum 将一小部分基础理论对识别为无需显式桥接即可直接兼容：

| 来源（From） | 目标（To） | 引文（Citation） |
|--------------|------------|------------------|
| `Cic` | `ZfcTwoInacc` | 标准集合论解释 |
| `Mltt` | `ZfcTwoInacc` | Aczel 1978 |
| `Hott` | `Cubical` | Cohen, Coquand, Huber, Mörtberg 2018 |
| `Cubical` | `Hott` | （同上 —— 双向） |

所有其他基础理论对都必须使用显式的 `@bridge_foundation(...)` 属性，并引用相应的解释定理。

## 4. `@bridge_foundation(...)` 属性 {#4-the-bridgefoundation-attribute}

当两个处于不兼容基础理论下的 cog 需要组合时，负责桥接的 cog 需显式声明桥接：

```verum
@bridge_foundation(
    from:     Foundation.Hott,
    to:       Foundation.ZfcTwoInacc,
    citation: "Voevodsky 2014 — simplicial set model of UF",
)
public fn lift_research_to_production(...) -> ...
```

该桥接会产生三项效果：

- 解除架构禁令（通过该桥接进行的组合不再触发 `AP-005 FoundationDrift`）。
- 将引文加入项目的框架公理清单（`verum audit --framework-axioms` 会报告它）。
- 成为承重假设——整个项目的可靠性现在依赖于所引用的解释定理。

## 5. 为何基础理论至关重要 —— 可靠性影响 {#5-why-foundations-matter-soundness-consequences}

一个朴素的问题：*“为什么不干脆无条件允许所有基础理论互通？”* 这有两个原因：

### 5.1 不同的基础理论具有不同的定理 {#5-1-different-foundations-have-different-theorems}

Voevodsky 的单价公理（univalence axiom）是 HoTT 中的定理，但在普通 MLTT 中是*不被采纳*的。如果一个 cog 的证明依赖于单价公理，它就不能与拒绝单价公理的 cog 可靠地组合——除非存在一个桥接，能够使所引用的结论在接收方基础理论中同样可证。

Foundation 原语正是为了防止这种静默组合，避免原本仅在 HoTT 中成立的定理暗中流入基于 MLTT 的证明语料库。

### 5.2 不同的基础理论具有不同的宇宙（*universe*）层级 {#5-2-different-foundations-have-different-universe-hierarchies}

ZFC + 2-inacc 提供了一列由不可达基数建模的宇宙 `U_0 ⊆ U_1 ⊆ U_2`。CIC 则拥有自己的宇宙层级，该层级*无法*直接在普通 ZFC 中解释。在没有桥接的情况下混用不同基础理论下的宇宙类型，会导致宇宙层级检查静默出错。

Foundation 原语的编译期检查正是用于防范此类偏移。

## 6. `verum audit --framework-axioms` 集成 {#6-the-verum-audit-framework-axioms-integration}

框架公理审计会枚举每个 cog 的 Foundation 声明，并按基础理论分组输出：

```text
$ verum audit --framework-axioms

Framework axiom inventory · 2026-05-02

foundation: ZfcTwoInacc                     (default — implicit)
  cogs: 256
  axioms cited: 17
    - K-Universe-Ascent           (verum_internal_meta)
    - K-Norm                      (verum_internal_meta)
    - separation_logic_alignment  (verum_internal)
    ...

foundation: Hott                            (declared in 8 cogs)
  cogs: 8
  axioms cited: 3
    - voevodsky_univalence_axiom  (HoTT-Book 2.10.3)
    - hott_function_extensionality (HoTT-Book 2.9.3)
    ...

bridge_foundation: Hott → ZfcTwoInacc       (declared in 1 cog)
  citation: "Voevodsky 2014 — simplicial set model of UF"
  cogs using bridge: 8
```

该清单使项目的*完整*信任边界变为机器可读：每一个声明的基础理论、每一条引用的桥接、每一条特定于基础理论的公理都会被完整枚举。

## 7. 自定义基础理论 {#7-custom-foundations}

若项目的基础理论需求超出了六种规范理论的范围，可使用 `CustomFoundation(name, citation)`：

```verum
@arch_module(
    foundation: Foundation.CustomFoundation(
        "lambda_pi_modulo",
        "Cousineau-Dowek 2007 — λΠ-calculus modulo",
    ),
)
module my_app.lambda_pi_dispatch;
```

自定义基础理论具有以下约束：

- 必须强制携带*引文*——若无已发表的文献来源，该基础理论不可采纳。
- 对兼容性表而言是*不透明的*——与非自定义基础理论的每次组合都需要显式桥接。
- 会在 `--framework-axioms` 中单独枚举。

## 8. Foundation 与 CVE 生命周期的交互 {#8-foundation-and-cve-lifecycle-interaction}

存在一个微妙的交互：一个 cog 所能声明的最强 CVE 生命周期（Lifecycle）受限于其 Foundation。具体而言：

- 在规范基础理论下的 `[T]` Theorem cog 是完全承重的。
- 在 `CustomFoundation` 下的 `[T]` Theorem cog 需要其引文能够支持该定理；否则可采纳的最强状态仅为 `[P]` Postulate。

该上界由 `verum audit --bundle` 的 L4 检查强制执行：若一个 cog 的 Lifecycle 超出了其 Foundation 所允许的强度，将被标记为 [`AP-023 FoundationForgery`](../anti-patterns/articulation.md#ap-023)。

## 9. 实践示例 —— 多基础理论项目 {#9-worked-example-multi-foundation-project}

一个偏重研究性的项目将基于 ZFC 的生产代码与基于 HoTT 的研究代码混合在一起：

```verum
// 生产 cog —— 基于 ZFC
@arch_module(
    lifecycle:  Lifecycle.Theorem("v3.2"),
    foundation: Foundation.ZfcTwoInacc,
)
module my_app.production.payment;

// 研究 cog —— 基于 HoTT
@arch_module(
    lifecycle:  Lifecycle.Conditional(["univalence axiom admitted"]),
    foundation: Foundation.Hott,
)
module my_app.research.eq_proofs;

// 桥接 cog —— 显式解释
@arch_module(lifecycle: Lifecycle.Postulate(
    "Voevodsky 2014 · simplicial set model"
))
@bridge_foundation(from: Foundation.Hott, to: Foundation.ZfcTwoInacc,
                   citation: "Voevodsky 2014")
module my_app.bridges.hott_to_zfc;
```

随后审计编年史（audit chronicle）将枚举如下信息：

- 256 个位于 `ZfcTwoInacc` 下的 cog。
- 8 个位于 `Hott` 下的 cog。
- 1 个位于两者之间的显式桥接。
- 将所引用的解释定理（Voevodsky 2014）作为框架公理。

该组合在架构层是良类型的（well-typed）；而桥接则是其中的承重假设。

## 10. 交叉引用 {#10-cross-references}

- [Lifecycle 原语](./lifecycle.md) —— 与 Foundation 交互的 CVE 7 符号分类体系。
- [Shape](./shape.md) —— 聚合载体。
- [反模式 AP-005 FoundationDrift](../anti-patterns/classical.md#ap-005)。
- [反模式 AP-023 FoundationForgery](../anti-patterns/articulation.md#ap-023)。
- [验证 → 框架公理（Verification → framework axioms）](../../verification/framework-axioms.md) —— 完整的清单机制。
- [验证 → 反射塔（Verification → reflection tower）](../../verification/reflection-tower.md) —— Foundation 参与其中的元理论层级。
