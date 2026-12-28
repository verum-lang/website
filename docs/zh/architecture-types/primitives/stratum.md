---
sidebar_position: 8
title: "Stratum——逻辑可容许分层"
description: "MsfsStratum 原语：cog 的逻辑可容许性画像（LFnd / LCls / LClsTop / LAbs——构造性 / 经典 / 经典+反射 / 绝对）。根据 AFN-T α，LAbs 无条件不可容许（AP-011）。"
slug: "/zh/docs/architecture-types/primitives/stratum"
locale: "zh"
canonicalId: "architecture-types/primitives/stratum"
canonicalSha256: "32ffea82b3b72ca3"
---

# Stratum——逻辑可容许分层 {#stratum-logical-admissibility-stratum}

ATS-V 中的 **stratum（分层）**是 cog 的**逻辑可容许性画像**：即允许其内容使用哪些推理原则，以及它如何在分层格上组合。stratum 原语回答的问题是：*“这个 cog 承担了多大程度的逻辑承诺？”*

:::info{title="名称借用——而非 𝔐 的 MSFS 分层"}
变体名称 `LFnd` / `LCls` / `LClsTop` / `LAbs` 借用自 MSFS（[Sereda 2026,
DOI 10.5281/zenodo.19755781](https://doi.org/10.5281/zenodo.19755781)），但 ATS-V 中的 stratum 度量的是**不同的事物**。在正统 MSFS 中，分层**按角色**对模空间 `𝔐` 中的对象进行分类——`L_Fnd` = 丰富基础（R1）–（R5），`L_Cls` = *分类器*（M1）–（M5）（诸如 ∞-cosmoi 或单值基础之类的元框架，而非“经典系统”），`L_Cls^⊤` = 极大分类器——而 ATS-V 的 stratum 则对 cog 的*推理承诺*分级：构造性 → 经典 → 经典 + 反射 → 绝对。这两条阶梯仅在顶端相接：此处 `LAbs` 不可容许，正是*因为* AFN-T 在那里证明了 `L_Abs = ∅`。关于忠实于论文的定理 MSFS 坐标，请参阅 [MSFS 坐标](../../verification/msfs-coord.md)。
:::

```verum
public type MsfsStratum is
    | LFnd
    | LCls
    | LClsTop
    | LAbs;
```

四个分层按逻辑承诺递增排列：

| 分层 | 标签（`stratum_tag`） | 释义 | 可容许性（`stratum_is_admissible`） |
|------|-----------------------|------|-------------------------------------|
| **`LFnd`** | `"l_fnd"` | 基础层——构造性基础内容 | `true`（默认值） |
| **`LCls`** | `"l_cls"` | 经典层——经典推理原则 | `true` |
| **`LClsTop`** | `"l_cls_top"` | 经典顶层——带顶层反射的经典推理 | `true` |
| **`LAbs`** | `"l_abs"` | 绝对层——绝对 / 反射量化 | `false`——根据 AFN-T α（MSFS 定理 5.1）**无条件不可容许** |

## 1. 为什么要分层？ {#1-why-a-stratification}

MSFS 规范解决形式基础中的一个根本问题：随着证明论强度的攀升，你会获得更强的推理原则，但同时也会承担更强的元理论承诺。显式分层使高强度内容保持*可寻址*，同时防止未经限定的主张触及不可能的绝对边界。

Verum 的 `MsfsStratum` 将分层提升为一等概念。cog 的分层在 `@arch_module(stratum: ...)` 中声明，并由 [`AP-011 AbsoluteBoundaryAttempt`](../anti-patterns/articulation.md#ap-011) 与语料库不变量 [`NoLAbsClaim`](./corpus.md#2-3-nolabsclaim) 强制执行。

## 2. 四个分层详解 {#2-the-four-strata-in-detail}

### 2.1 `LFnd`——基础层 {#2-1-lfnd-foundational}

基础级别。此处的内容：

- 使用构造性推理，不依赖经典公理（排中律 LEM、选择公理 AC）。
- 在每一个 `Foundation` 画像下都可容许。

这是 `shape_default_for_unannotated()` 中的默认分层。绝大多数应用与标准库 cog 均停留在 `LFnd`。

### 2.2 `LCls`——经典层 {#2-2-lcls-classical}

经典级别。此处的内容：

- 可以使用经典原则（例如 LEM 或 AC）。
- 与经典基础（`ZfcTwoInacc`、`Cic`）自然配对。
- 在纯构造性基础（`Hott`、`Cubical`）下，经典假设应当被隔离为显式条件或桥接。

### 2.3 `LClsTop`——带顶层反射的经典层 {#2-3-lclstop-classical-with-top-level-reflection}

经典顶层增加了顶层反射——即在可容许阶梯顶端对反射原则进行推理：

- 将经典原则与反射塔解除证明结合起来（参见[反射塔](../../verification/reflection-tower.md)）。
- 是 ATS-V 中最高的可容许分层（`stratum_is_admissible(LClsTop) == true`）。

### 2.4 `LAbs`——绝对层 {#2-4-labs-absolute}

绝对级别代表无限制的绝对量化，AFN-T α（MSFS 定理 5.1）证明其一致为空（`L_Abs = ∅`）：

- `stratum_is_admissible(MsfsStratum.LAbs)` 无条件返回 `false`（由 `core.architecture.types` 中的 `stratum_l_abs_unique_inadmissible()` 与 `verum_kernel::arch` 中的 `msfs_stratum_l_abs_is_inadmissible` 锚定）。
- 声明 `stratum: MsfsStratum.LAbs` 会以 `Error` 严重级别无条件触发 [`AP-011 AbsoluteBoundaryAttempt`](../anti-patterns/articulation.md#ap-011) 与语料库不变量 [`CorpusInvariant.NoLAbsClaim`](./corpus.md#2-3-nolabsclaim)。

该变体存在于 `MsfsStratum` 中，正是为了使企图声称绝对边界的行为可表示、可解析，并由检查器确定性地拒绝，而非被静默忽略。

## 3. 分层可容许性检查 {#3-the-stratum-admissibility-check}

每当 cog 声明 `stratum: MsfsStratum.LAbs` 时，[`AP-011 AbsoluteBoundaryAttempt`](../anti-patterns/articulation.md#ap-011)（`verum_kernel::arch_anti_pattern::check_stratum_admissible`）会以 `Error` 严重级别触发：

```verum
// ERROR: triggers ATS-V-AP-011 AbsoluteBoundaryAttempt (stratum = l_abs)
@arch_module(stratum: MsfsStratum.LAbs)
module my_app.invalid_absolute;
```

诊断摘要：

```text
error: [ATS-V ATS-V-AP-011] AbsoluteBoundaryAttempt (in `my_app.invalid_absolute`): Inadmissible MSFS stratum: l_abs
note: MSFS Theorem 5.1 (AFN-T α) proves L_Abs is empty. No cog can legitimately declare stratum = LAbs.
note: Suggested fix: Choose stratum from {LFnd, LCls, LClsTop}.
```

修复方式始终是从 `{MsfsStratum.LFnd, MsfsStratum.LCls, MsfsStratum.LClsTop}` 中选择与 cog 实际推理规范相匹配的可容许分层。

## 4. 为何 `LAbs` 不存在覆写——辅助函数与组合 {#4-why-labs-has-no-override-helpers-and-composition}

与跨层级调用（`@bridge_tier`）或跨基础接缝（`@framework(bridge_corpus, ...)`）不同，`MsfsStratum.LAbs` **不容许**任何覆写属性或证书逃逸通道：AFN-T α 证明该分层为空，因此单 cog 检查（`AP-011`）与全语料库检查（`CorpusInvariant.NoLAbsClaim`）均会无条件拒绝它。

在 `verum_kernel::arch_composition` 的成对组合 `compose(A, B)` 中：

- 若 `A.stratum` 或 `B.stratum` 任一侧为 `LAbs`，组合会被 `AP-011 AbsoluteBoundaryAttempt` 拒绝。
- 否则，组合后的 Shape 在可容许链 `LFnd < LCls < LClsTop` 上取**交（meet，`min`）**：例如，将一个 `LFnd` cog 与一个 `LCls` cog 组合会得到 `LFnd`。

`core.architecture.types` 中的纯数据辅助函数（镜像于 `verum_kernel::arch::MsfsStratum`）：

- `stratum_tag(s: MsfsStratum) -> Text` —— `"l_fnd"`、`"l_cls"`、`"l_cls_top"`、`"l_abs"`。
- `stratum_is_admissible(s: MsfsStratum) -> Bool` —— 对 `LAbs` 返回 `false`，对 `LFnd`、`LCls`、`LClsTop` 返回 `true`。
- `stratum_l_abs_unique_inadmissible() -> Bool` —— 可靠性锚定，断言 `LAbs` 是唯一不可容许的变体。

## 5. MSFS 坐标与基础对齐审计 {#5-the-msfs-coordinate-and-foundation-alignment-audits}

ATS-V 的单 cog `(Foundation, MsfsStratum)` 声明与 Verum 的定理级 MSFS 坐标机制协同工作：

- **`verum audit --arch-corpus`** 遍历每个带注解的 cog，报告各 cog 的 `foundation` 与 `stratum` 标签，并运行已接入语料库路径的反模式检查——包括 [`AP-011 AbsoluteBoundaryAttempt`](../anti-patterns/articulation.md#ap-011)（不可容许的 `LAbs`）以及 [`AP-005 FoundationDrift`](../anti-patterns/classical.md#ap-005) / [`AP-019 FoundationDowngrade`](../anti-patterns/articulation.md#ap-019)（跨 cog 基础理论不匹配）。函数体与所声明基础理论的对齐检查 [`AP-026 FoundationContentMismatch`](../anti-patterns/articulation.md#ap-026) 在编译器的 `phase_ats_v` 中运行（注意 `verum audit --arch-corpus` 会将 `foreign_foundation_constructs` 保留为空）。
- **`verum audit --coord`**、**`--coord-consistency`** 与 **`--no-coord`** 在证明项上计算并校验定理级 MSFS 坐标 `(Framework, ν, τ)`（参见 [MSFS 坐标](../../verification/msfs-coord.md)）。

推荐的 `(Foundation, Stratum)` 配对规范：

| Foundation | Stratum | 典型 Lifecycle |
|------------|---------|----------------|
| `ZfcTwoInacc` | `LFnd` | 任意可容许状态（`Definition`、`Conditional`、`Postulate`、带 CVE 闭包的 `Theorem`） |
| `ZfcTwoInacc` | `LCls` | 附带显式经典假设的 `Definition` / `Conditional` / `Theorem` |
| `ZfcTwoInacc` | `LClsTop` | 反射塔解除证明下的 `Postulate` / `Conditional` |
| `Hott` / `Cubical` | `LFnd` | 构造性单值 / 立方内容 |
| 任意 | `LAbs` | **禁止**（`AP-011` 与 `CorpusInvariant.NoLAbsClaim`） |

## 6. Stratum 与语域混用模式 {#6-stratum-and-the-register-mixing-pattern}

Stratum（`MsfsStratum`）与 [`AP-006 RegisterMixing`](../anti-patterns/classical.md#ap-006) 是彼此独立且互补的检查：

- **`MsfsStratum`** 对 cog 的*逻辑推理承诺*进行分级（`LFnd` / `LCls` / `LClsTop` / 禁止的 `LAbs`），由 `AP-011` 与 `CorpusInvariant.NoLAbsClaim` 强制执行。
- **`AP-006 RegisterMixing`** 强制执行 CVE L6 反哲学语域禁令（`verum_kernel::arch_anti_pattern::check_register_mixing`）：无论 cog 处于哪个可容许分层，形式定理都不得引用被禁止的认识论语域（`ForbiddenRegisterKind`：`AuthoritativeAppeal`、`Phenomenological`、`Traditional`、`Interpretive`、`OntologicalDeclaration`）作为关键支撑论证。

即便在 `LCls` 或 `LClsTop` 层级，关键支撑论证也必须保持结构化、经内核解除证明，或通过 `@framework(...)` 进行形式引用。

## 7. 默认分层行为 {#7-default-stratum-behaviour}

未显式指定 `stratum:` 字段的 cog 会通过 `shape_default_for_unannotated()` 默认落位于 `MsfsStratum.LFnd`。这是最保守的可容许级别——cog 默认保持构造性，并在需要时显式选择进入 `LCls` 或 `LClsTop`。

## 8. 实战示例——多分层项目 {#8-worked-example-multi-stratum-project}

```verum
// LFnd 分层：生产代码，构造性基础
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LFnd,
    lifecycle:  Lifecycle.Definition,
)
module my_app.production.payment;

// LCls 分层：用于经典定理中的经典内容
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

语料库审计会遍历每个带注解的 cog，并打印其基础理论、分层、挂载数与违规计数：

```text
$ verum audit --arch-corpus

ATS-V whole-corpus cross-cog architectural analysis
─────────────────────────────────────────────────────
  N annotated cogs walked; 0 cross-cog violations.

  Cog                                       Foundation      Stratum    Mounts   Violations
  ────────────────────────────────────────  ──────────────  ─────────  ───────  ──────────
  my_app.production.payment                 zfc_two_inacc   l_fnd      0        0
  my_app.classical.continuum_proof          zfc_two_inacc   l_cls      0        0
  my_app.advanced.reflection_proofs         zfc_two_inacc   l_cls_top  0        0
```

每个 cog 占一行，其中 `Stratum` 列显示规范标签（`l_fnd`、`l_cls`、`l_cls_top`）。传入 `--format json` 可以编程方式从 `target/audit-reports/arch-corpus.json` 中检视或聚合 `stratum` 字段。

将绝大多数 cog 保持在 `LFnd` 是健康的基线；攀升至 `LCls` 或 `LClsTop` 应当是审慎且显式的决策。

## 9. 交叉引用 {#9-cross-references}

- [Foundation 原语](./foundation.md) —— 与 Stratum 配对的元理论画像。
- [Lifecycle 原语](./lifecycle.md) —— CVE 7 符号分类体系。
- [Composition 原语](./composition.md) —— `LFnd < LCls < LClsTop` 上的交（meet）语义。
- [Corpus 原语](./corpus.md) —— `CorpusInvariant.NoLAbsClaim`。
- [反模式 AP-006 RegisterMixing](../anti-patterns/classical.md#ap-006) —— CVE L6 禁止认识论语域引用。
- [反模式 AP-011 AbsoluteBoundaryAttempt](../anti-patterns/articulation.md#ap-011) —— 规范的分层可容许性检查（`stratum ≠ LAbs`）。
- [反模式 AP-026 FoundationContentMismatch](../anti-patterns/articulation.md#ap-026) —— 函数体与所声明基础的对齐检查。
- [验证 → MSFS 坐标](../../verification/msfs-coord.md) —— 定理级 `(Framework, ν, τ)` MSFS 坐标机制。
- [验证 → 反射塔](../../verification/reflection-tower.md) —— 反射塔诊断。
