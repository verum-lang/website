---
sidebar_position: 6
title: "Foundation——元理论画像"
description: "Foundation 原语：ZfcTwoInacc、Hott、Cubical、Cic、Mltt、Eff 与 CustomFoundation——每个 cog 均需声明其证明语料库所依托的基础理论画像。"
slug: "/zh/docs/architecture-types/primitives/foundation"
locale: "zh"
canonicalId: "architecture-types/primitives/foundation"
canonicalSha256: "aef57ac7ef4c4b2b"
---

# Foundation——元理论画像 {#foundation-meta-theoretic-profile}

在 ATS-V 中，**基础理论（foundation）**是指 cog 的证明语料库所依托的元理论画像。Verum 的验证机制允许采用多种基础理论，但并非任意一对基础理论都能自动兼容——在没有显式函子桥接的情况下组合两个基础理论相互矛盾的 cog，会触发 [`AP-005 FoundationDrift`](../anti-patterns/classical.md#ap-005)。

Foundation 原语回答的问题是：*“该 cog 的证明语料库处于哪个数学宇宙之中？”* 跨基础引文与基础理论画像可通过 `verum audit --framework-axioms`、`verum audit --foundation-profiles`、`verum audit --framework-conflicts` 与 `verum audit --arch-corpus` 进行审计。

## 1. Foundation 变体 {#1-the-foundation-variant}

```verum
public type Foundation is
    | ZfcTwoInacc
    | Hott
    | Cubical
    | Cic
    | Mltt
    | Eff
    | CustomFoundation(Text, Text);   // (name, framework_corpus)
```

共有六种规范画像外加一个自定义扩展出口（在内核侧镜像为 `verum_kernel::arch::Foundation::Custom { name, framework_corpus }`）：

| 基础理论 | 标签（`foundation_tag`） | 释义 | 典型用途 |
|----------|--------------------------|------|----------|
| **`ZfcTwoInacc`** | `"zfc_two_inacc"` | 策梅洛-弗兰克尔集合论 + 2 个强不可达基数 | 默认值。Verum 的内核规则在此画像下被证明是可靠的。 |
| **`Hott`** | `"hott"` | 同伦类型论（单值基础，Univalent Foundations） | 高阶归纳类型、等价即相等。 |
| **`Cubical`** | `"cubical"` | 立方类型论（Cubical Type Theory） | HoTT 路径类型的计算性解释。 |
| **`Cic`** | `"cic"` | 归纳构造演算（Calculus of Inductive Constructions） | Coq/Rocq 风格的依赖归纳类型论。 |
| **`Mltt`** | `"mltt"` | 马丁-洛夫类型论（Martin-Löf Type Theory） | 依赖类型论的直觉主义核心。 |
| **`Eff`** | `"eff"` | 有效拓扑斯（Effective Topos） | Hyland 的可实现性拓扑斯（构造性可实现性语义）。 |
| **`CustomFoundation(name, framework_corpus)`** | `"custom"` | 项目特定 | 引用已注册框架语料库的用户自定义基础理论。 |

## 2. 默认值——`ZfcTwoInacc` {#2-the-default-zfctwoinacc}

当 `@arch_module(...)` 未指定基础理论时，编译器默认采用 `Foundation.ZfcTwoInacc`。在此基础理论下：

- Verum 的内核规则已被证明是可靠的（sound）。
- 可信基内核的宇宙层级是可解释的。
- 反射塔（reflection tower）的有限反射诊断能够完成解除证明。

### 标签使用约定 {#tag-usage-convention}

`Foundation` 变体类型包含七个构造器，而 `ZfcTwoInacc` 是整个 `core/` 中的标准标签——包括 `core/math/hott.vr` 与 `core/math/cubical.vr`。这些模块*暴露*了 HoTT 与立方类型论原语，但它们的 `.vr` 源码本身是以 Verum 的标准 ZFC 元理论实现的。

非 ZFC 的规范变体（`Hott`、`Cubical`、`Cic`、`Mltt`、`Eff`）仅保留给其自身 `.vr` 语义需要该基础理论公理才能确保可靠性的 cog。在 `verum_kernel::arch_anti_pattern` 中，声明与所引用公理相矛盾的基础理论对应于 [`AP-023 FoundationForgery`](../anti-patterns/articulation.md#ap-023)（目前在内核测试/探针中验证；`foundation_forgeries` 尚未由 `phase_ats_v` 或 `verum audit --arch-corpus` 填充）。

## 3. 基础理论兼容性表 {#3-foundation-compatibility-table}

`foundation_directly_subsumed_by(src, target)`（镜像 `verum_kernel::arch::Foundation::directly_subsumed_by`）在无需显式桥接的情况下，仅识别恒等关系以及两条非对称的规范包含关系：

| `src` | `target` | 依据 |
|-------|----------|------|
| `F` | `F`（任意规范 `F`） | 恒等性（自反性） |
| `Mltt` | `Cic` | CIC 蕴涵马丁-洛夫类型论（MLTT + 归纳族） |
| `Hott` | `Cubical` | 立方类型论蕴涵书本 HoTT（Book HoTT） |

`foundation_directly_subsumed_by` 是刻意设计为**非对称**的：`foundation_directly_subsumed_by(Cic, Mltt)` 为 `false`，`foundation_directly_subsumed_by(Cubical, Hott)` 同样为 `false`（由 `core.architecture.types` 中的 `foundation_canonical_inclusions_hold()` 锚定）。

组合两个 cog `A` 与 `B` 时，`check_foundation_drift`（`AP-005`）、`compose(A, B)` 以及 `CorpusInvariant.FoundationConsistency` 接受该对当且仅当 `A.foundation == B.foundation` 或任一方向成立直接蕴涵关系（`Mltt ↔ Cic`、`Hott ↔ Cubical`）。所有跨范式组合对——例如 `ZfcTwoInacc ↔ Hott`、`ZfcTwoInacc ↔ Cic`、`ZfcTwoInacc ↔ Mltt`，或任何涉及 `CustomFoundation` 的组合对——都需要显式函子桥接。

## 4. 桥接基础理论——`@framework(bridge_corpus, ...)` 与 `@arch_corpus` {#4-bridging-foundations-framework-bridgecorpus-and-archcorpus}

当处于不兼容基础理论下的两个 cog 需要组合时，ATS-V 通过两种属性表面记录跨基础理论接缝：

1. **在桥接公理或定理上附加引文标记**，使用 `@framework(bridge_corpus, "...")`：

```verum
@framework(bridge_corpus, "Voevodsky 2014 — simplicial set model of UF (Hott → ZfcTwoInacc)")
public axiom lift_hott_to_zfc() -> Bool;
```

2. **语料库级桥接声明**，使用 `@arch_corpus(foundation_bridges: [...])`（由 `verum_kernel::arch_parse::parse_arch_corpus` 解析，目前在内核单元测试之外尚无编译器/CLI 调用方）：

```verum
@arch_corpus(
    invariants: [
        CorpusInvariant.NoCircularDependencies,
        CorpusInvariant.FoundationConsistency,
        CorpusInvariant.NoLAbsClaim,
        CorpusInvariant.CapabilityClosure,
    ],
    foundation_bridges: [
        ("my_app.research.eq_proofs", "hott_to_zfc_simplicial_bridge"),
    ],
)
module my_app.root;
```

关于当前检查器接入状态的说明：

- `@framework(bridge_corpus, "...")` 作为项目机器可读可信边界的一部分，呈现在 `verum audit --framework-axioms` 与 `verum audit --foundation-profiles` 中，使审计员能够看清显式的解释定理。
- 目前 `check_foundation_drift`（`AP-005`）与 `check_foundation_consistency`（`CorpusInvariant.FoundationConsistency`）均不会依据 `foundation_bridges` 或 `@framework(bridge_corpus, ...)` 来抑制不兼容的基础理论配对；自动化的桥接感知抑制机制尚未接入编译器或 CLI。

## 5. 为何基础理论至关重要——可靠性影响 {#5-why-foundations-matter-soundness-consequences}

ATS-V 显式跟踪基础理论而非允许任意跨基础组合，出于两个原因：

### 5.1 不同的基础理论具有不兼容的公理 {#5-1-different-foundations-have-incompatible-axioms}

Voevodsky 的单值公理（univalence axiom）在 `Hott` 与 `Cubical` 中成立，但与经典 `MlttUip` / `Cic` 设定中的 UIP（恒等证明唯一性）不兼容。在没有隔离或显式桥接的情况下，将依赖单值公理的 cog 与依赖 UIP 的 cog 组合会推导出矛盾。

Foundation 原语防止静默的跨范式组合：直接边由 [`AP-005 FoundationDrift`](../anti-patterns/classical.md#ap-005) 捕获，多跳链条（`depth ≥ 2`）由 [`AP-019 FoundationDowngrade`](../anti-patterns/articulation.md#ap-019) 捕获。

### 5.2 不同的基础理论具有不同的宇宙层级 {#5-2-different-foundations-have-different-universe-hierarchies}

`ZfcTwoInacc` 通过两个强不可达基数（`κ₁ < κ₂`）对宇宙建模，而 `Cic`、`Mltt` 与 `Hott` 则各自携带不同的累积性（cumulativity）与宇宙多态（universe-polymorphism）规范。在缺乏显式解释的情况下跨基础混用宇宙假设会导致不可靠的宇宙层级推理。

## 6. 审计基础理论与框架引文 {#6-auditing-foundations-and-framework-citations}

四个 `verum audit` 标志用于检视项目的基础理论表面：

- **`verum audit --framework-axioms`** —— 枚举附加在 `axiom`、`theorem`、`lemma` 与 `corollary` 声明上的每一条 `@framework(name, "citation")` 标记，并按框架名称分组输出：

```text
$ verum audit --framework-axioms

Framework-axiom trusted boundary
────────────────────────────────────────
  Parsed 42 .vr file(s), skipped 0 unparseable file(s).

  Found 4 marker(s) across 2 framework(s):

  ▸ bridge_corpus (1 marker)
    · axiom lift_hott_to_zfc  —  Voevodsky 2014 — simplicial set model of UF  (src/bridges/hott_to_zfc.vr)

  ▸ lurie_htt (3 markers)
    · axiom sheafification_is_topos  —  HTT 6.2.2.7  (src/category.vr)
    · axiom adjoint_functor_thm      —  HTT 5.5.2.9  (src/category.vr)
    · axiom accessible_inf_cat       —  HTT 5.4.2    (src/category.vr)
```

- **`verum audit --foundation-profiles`** —— 将每一条 `@framework(...)` 引文分类至其底层逻辑基础（`verum_kernel::foundation_profile` 中的 `FoundationProfile`），打印各基础理论的计数与未解析框架名称，标记不兼容对（例如 UIP ⊥ 单值公理），并写出 `target/audit-reports/foundation-profiles.json`。
- **`verum audit --framework-conflicts`** —— 对照已知不兼容矩阵检查不同的已引用框架名称，并在存在冲突时以非零状态码退出。
- **`verum audit --arch-corpus`** —— 在 `target/audit-reports/arch-corpus.json` 中报告每个带注解 cog 声明的 `@arch_module(foundation: ...)` 标签，连同跨 cog 的 `AP-005` / `AP-019` 违规一并输出。

## 7. 自定义基础理论 {#7-custom-foundations}

需要超出六种规范画像的基础理论的项目，可在 Verum 侧构造 `Foundation.CustomFoundation(name, framework_corpus)`（镜像 `verum_kernel::arch::Foundation::Custom { name, framework_corpus }`）：

```verum
mount core.architecture.types.{Foundation, foundation_tag};

public fn lambda_pi_foundation() -> Foundation {
    Foundation.CustomFoundation(
        "lambda_pi_modulo",
        "Cousineau-Dowek 2007 — lambda-Pi calculus modulo",
    )
}
```

自定义基础理论具有以下特征：

- 同时携带人类可读的 `name` 与 `framework_corpus` 引文，并通过 `foundation_tag` 渲染为标签 `"custom"`。
- 对 `foundation_directly_subsumed_by` 而言是**不透明的**——与任何其他基础理论的每一次组合都需要显式桥接。
- 当与 `Lifecycle.Theorem(...)` 配对却缺少显式 `declarations.anchoring` 字段时，会触发 [`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039)（因为自定义基础理论位于六个 CHL 域画像之外）。

**解析器限制：** `verum_kernel::arch_parse::parse_foundation` 在 `@arch_module(foundation: ...)` 中接受六个规范单元变体（`ZfcTwoInacc`、`Hott`、`Cubical`、`Cic`、`Mltt`、`Eff`）。运行于自定义基础理论之下的 cog 应在使用编程式 `Foundation.CustomFoundation(...)` 值的同时，通过 `@framework(<corpus>, "<citation>")` 引用其外部语料库。

## 8. 基础理论反模式 {#8-foundation-anti-patterns}

四种反模式跨声明、函数体与跨 cog 图强制执行基础理论规范：

| 反模式 | 作用域 | 触发条件 |
|--------|--------|----------|
| [`AP-005 FoundationDrift`](../anti-patterns/classical.md#ap-005) | 直接组合 | 在没有桥接的情况下组合两个基础理论既不相同也不直接蕴涵（`Mltt → Cic`、`Hott → Cubical`）的 cog |
| [`AP-019 FoundationDowngrade`](../anti-patterns/articulation.md#ap-019) | 多跳（`depth ≥ 2`） | 传递 `composes_with` 链在没有桥接的情况下到达不兼容的基础理论 |
| [`AP-023 FoundationForgery`](../anti-patterns/articulation.md#ap-023) | 声明 ↔ 引文 | 声明的 `Shape.foundation` 与所引用的框架公理相矛盾（该内核谓词已在测试/探针中验证；`foundation_forgeries` 尚未接入编译器/CLI） |
| [`AP-026 FoundationContentMismatch`](../anti-patterns/articulation.md#ap-026) | 声明 ↔ 函数体 | 函数体引用了来自外来基础理论的构造，且该基础未被 `Shape.foundation` 直接蕴涵 |

此外，[`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039) 要求任何位于六大 CHL 域基础理论之外的 `[T]` `Theorem` cog 显式声明 `declarations.anchoring`。

## 9. 实战示例——多基础理论项目 {#9-worked-example-multi-foundation-project}

一个结合了基于 ZFC 的生产 cog、基于 HoTT 的研究 cog 以及显式语料库桥接的项目：

```verum
// 生产 cog —— 基于 ZFC
@arch_module(
    lifecycle:  Lifecycle.Definition,
    foundation: Foundation.ZfcTwoInacc,
)
module my_app.production.payment;

// 研究 cog —— 基于 HoTT
@arch_module(
    lifecycle:  Lifecycle.Conditional(["univalence axiom admitted"]),
    foundation: Foundation.Hott,
)
module my_app.research.eq_proofs;

// 桥接 cog —— 显式框架引文
@arch_module(
    lifecycle:  Lifecycle.Postulate("Voevodsky 2014 · simplicial set model"),
    foundation: Foundation.ZfcTwoInacc,
)
module my_app.bridges.hott_to_zfc;

@framework(bridge_corpus, "Voevodsky 2014 — simplicial set model (Hott → ZfcTwoInacc)")
public axiom interpret_hott_in_zfc() -> Bool;
```

`verum audit --arch-corpus` 会枚举每个 cog 声明的基础理论（通过 `AP-005` / `AP-019` 标记未桥接的跨基础理论对等方），而 `verum audit --framework-axioms` 与 `verum audit --foundation-profiles` 则会呈现起关键支撑作用的 `@framework(bridge_corpus, ...)` 引文。（`@arch_corpus(foundation_bridges: ...)` 在内核测试中由 `verum_kernel::arch_parse::parse_arch_corpus` 解析，尚未在 CLI 中接入以抑制 `AP-005`。）

## 10. 交叉引用 {#10-cross-references}

- [Lifecycle 原语](./lifecycle.md) —— 与 Foundation 协同组合的 CVE 7 符号分类体系。
- [Stratum 原语](./stratum.md) —— 与 Foundation 配对的逻辑可容许分层。
- [Shape](./shape.md) —— 聚合载体。
- [反模式 AP-005 FoundationDrift](../anti-patterns/classical.md#ap-005)。
- [反模式 AP-019 FoundationDowngrade](../anti-patterns/articulation.md#ap-019)。
- [反模式 AP-023 FoundationForgery](../anti-patterns/articulation.md#ap-023)。
- [反模式 AP-026 FoundationContentMismatch](../anti-patterns/articulation.md#ap-026)。
- [验证 → 框架公理](../../verification/framework-axioms.md) —— `@framework(...)` 引文与清单机制。
- [验证 → 反射塔](../../verification/reflection-tower.md) —— Foundation 参与其中的元理论层级。
