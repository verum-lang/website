---
sidebar_position: 3
title: "CVE —— 七种配置"
description: "C/V/E 维度上的真值表，精确产生七个规范 CVE 符号。解释为何其他单元格无法映射到稳定状态。"
slug: "/zh/docs/architecture-types/cve/seven-configurations"
locale: "zh"
canonicalId: "architecture-types/cve/seven-configurations"
canonicalSha256: "d031fc76c6d717e2"
---

# CVE —— 七种配置 {#cve-seven-configurations}

## 本文档的 CVE 自应用 {#document-cve-declarations}

```verum
ShapeDeclarations {
    purpose: Maybe.Some(Purpose {
        role: "C/V/E truth-table specification + deciding rule + universal-removal predicate",
        k_min: CveThresholdK.FullWitness,
        v_min: CveThresholdV.NamedCertification,
        e_min: CveThresholdE.StructurallyReady,
    }),
    substrate:      Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
    anchoring:      Maybe.Some(FormalAnchoring.CurryHowardLawvere),
    e_sense:        Maybe.Some(ExecutabilitySense.StructuralReadiness),
    self_reference: Maybe.None,
}
```

`Lifecycle`：`[T]` 七元格闭合定理 —— 27 元格配置空间 $\mathcal{M}^3$（其中 $\mathcal{M} = \{\checkmark, \blacklozenge, \times\}$）在迁移映射下坍缩为 §1 中的有效配置（六个有效字形，外加位于 $\mathcal{M}^3$ 之外的 `[✗]` 撤回元状态）。构造性见证：下文 §9 枚举了所有 27 个单元格并给出显式迁移目标。验证器：`crates/verum_kernel/tests/k_arch_v_alignment.rs` 中的跨侧锚定测试 `pin_seven_configurations_closure_exhaustive` 在测试时重新运行分情况分析。可执行性：`core/architecture/types.vr` 中的见证函数 `seven_configurations_closure_witness(c, v, e)`（镜像于 `crates/verum_kernel/src/arch.rs`）对任意输入单元格返回规范的有效字形（glyph）。

C / V / E 三个维度各自取三个值（存在 / 部分或有条件 / 缺失），构成一个包含 27 个单元格的空间。在这 27 个单元格中，实践中只有**七种是有效的（productive）**——其余的要么自相矛盾（没有构造器的可验证断言是退化的），要么不稳定（没有构造器的可执行断言在操作上只是一个桩）。

这七个有效单元格就是七种规范 CVE 配置。本页阐述真值表语义，说明非有效单元格为何被过滤，并为每个有效单元格给出具体示例。

## 1. 七种有效配置 {#1-the-seven-productive-configurations}

| # | C | V | E | 字形 | 状态 |
|---|---|---|---|---|---|
| 1 | 存在（present） | 存在（present） | 存在（present） | `[T]` | 定理（Theorem） |
| 2 | 存在（present） | 平凡（trivial） | 存在（present） | `[D]` | 定义（Definition） |
| 3 | 有条件（conditional） | 有条件（conditional） | 有条件（conditional） | `[C]` | 条件（Conditional） |
| 4 | 存在（present） | 外部（external） | 存在（present） | `[P]` | 公设（Postulate） |
| 5 | 部分（partial） | 缺失（absent） | 缺失（absent） | `[H]` | 假设（Hypothesis） |
| 6 | 缺失（absent） | 缺失（absent） | 缺失（absent） | `[I]` | 解释（Interpretation） |
| 7 | 不适用（n/a） | 不适用（n/a） | 不适用（n/a） | `[✗]` | 撤回（Retracted） |

每个有效单元格都回答了一个截然不同的*工程问题*。

## 2. 单元格 1 —— C∧V∧E = `[T]` 定理 {#2-cell-1-c-v-e-t-theorem}

**问题：** *该工件是否具备承重能力？*

`[T]` 定理（Theorem）是可能达到的最强状态。三个维度均为正：构造器存在，校验存在，且工件可归约为可执行代码。定理级工件可在任何上下文中被引用，并可提取到任何目标。

**具体示例：** 一份带有 `@verify(certified)` 的原地或函数式 `List<T>` 反转实现（例如配有 `ensures` 契约以证明长度守恒和元素顺序颠倒的 `List.reverse`），它能编译为同时满足这两项性质的可运行 AOT 二进制文件。

## 3. 单元格 2 —— C∧trivial(V)∧E = `[D]` 定义 {#3-cell-2-c-trivial-v-e-d-definition}

**问题：** *这是一个边界，还是一条定理？*

`[D]` 定义（Definition）以约定方式确立边界。这里没有待证明的定理（V 维度是*平凡的（trivial）*——工件本身就是其自身的校验）。构造器是存在的（即定义本身）。E 维度在平凡意义上也是存在的（定义归约为其自身）。

**具体示例：** `type Probability is Float { 0.0 <= self && self <= 1.0 };`。该精化确立了边界；在这一层面上并未断言任何定理。

V 维度上的“平凡”取值正是区分定义与定理的关键。定义的验证器是“定义符合其所声明的形态”——这是一个重言式。定理的验证器则是一个非平凡的判定过程。

## 4. 单元格 3 —— cond(C)∧cond(V)∧cond(E) = `[C]` 条件 {#4-cell-3-cond-c-cond-v-cond-e-c-conditional}

**问题：** *该工件在何种假设下成立？*

`[C]` 条件（Conditional）是*相对于所列假设*的 `[T]` 级工件。在假设之外，该工件是未定义的；在假设之内，它等价于 `[T]` 定理。

**具体示例：** `fn realpath(path: &Text) -> Result<Text, Error>` 是一个定理级工件，其*条件是*宿主操作系统满足 POSIX `realpath(3)` 语义。在 POSIX 之外，该工件未定义。

审计编年史（audit chronicle）会逐字记录这些条件，因此，外部验证了这些条件的审计员可以在该次审计的特定作用域内将该 cog 的判定结果从 `[C]` 提升为 `[T]`。

## 5. 单元格 4 —— C∧external(V)∧E = `[P]` 公设 {#5-cell-4-c-external-v-e-p-postulate}

**问题：** *这是内部证明的，还是外部引用的？*

`[P]` 公设（Postulate）的 C 和 E 维度为正（构造器存在，工件可运行），但 V 维度是*外部的（external）*——验证通过引用委托给外部可信基。

**具体示例：** 可信基内核规则 `K-Universe-Ascent` 是一个 `[P]` 公设，在 `@framework(verum_internal_meta, "K-Universe-Ascent")` 下被引用。这里的验证是*外部的*，意指该规则的可靠性直接从元理论中采纳，而非在内部重新推导。

V 维度的外部与内部之分具有实质意义。通过证明证书回放在*内部*验证的断言属于 `[T]`；通过引用在*外部*验证的断言属于 `[P]`。两者在审计编年史中受到不同的处理。

## 6. 单元格 5 —— partial(C)∧absent(V)∧absent(E) = `[H]` 假设 {#6-cell-5-partial-c-absent-v-absent-e-h-hypothesis}

**问题：** *这是推测、草稿，还是生产就绪状态？*

`[H]` 假设（Hypothesis）仅具有*部分* C——工件已被*形式化陈述*，但尚未实现。V 与 E 维度均缺失。假设在设计上应携带演进成熟计划（[`@plan(...)`](../primitives/lifecycle.md#4-6-hypothesis-confidence-confidencelevel-h)），由 [`AP-034 HypothesisWithoutMaturationPlan`](../anti-patterns/articulation.md#ap-034) 进行检查。（在当前编译器遍中，`@plan(...)` 尚未解析到 `DiagnosticContext.has_plan_attribute` 中，因此无论是否附加了 `@plan(...)` 属性，`AP-034` 目前都会在每个 `Lifecycle.Hypothesis` cog 上触发。）

**具体示例：** 研究型 cog `my_app.experimental.zk_proof` 形式化描述了一项未来的零知识证明特性，但尚无实现、无测试且无证明。该 cog 为 `[H]` `Lifecycle.Hypothesis(ConfidenceLevel.High)`，并随附其演进成熟计划（`@plan(target: "v0.5", ...)`）。

## 7. 单元格 6 —— absent(C)∧absent(V)∧absent(E) = `[I]` 解释 {#7-cell-6-absent-c-absent-v-absent-e-i-interpretation}

**问题：** *这是否仅仅停留在散文描述层面？*

`[I]` 解释（Interpretation）*三个维度全部缺失*。它只是描述性的散文文字——已被写下，但未实现、未验证，也未提取。

`[I]` 解释**仅用于过渡阶段**。成熟的语料库中不存在任何 `[I]` 条目；在 `strict: true` 模式下或成熟语料库内部，将 cog 声明为 `[I]` 会触发 [`AP-035 InterpretationInMatureCorpus`](../anti-patterns/articulation.md#ap-035)。

**为何该状态会存在：** 在探索期间，部分工件会在 C/V/E 任一维度尚未实现之前被记录下来。将该状态命名为 `[I]` 而非“待办（todo）”或“草稿（draft）”，能够倒逼显式迁移，而非任其悄无声息地腐化。

## 8. 单元格 7 —— n/a = `[✗]` 撤回 {#8-cell-7-n-a-retracted}

**问题：** *哪些尝试曾被提出并遭到否决？*

`[✗]` 撤回（Retracted）并非一种 CVE 配置；它是配置空间的*否定*。该工件已被蓄意撤回——被证伪、被弃用或被移出作用域。其记录作为*反例*保留在审计编年史中。

引用一个 `[✗]` cog 会触发 [`AP-033 RetractedCitationUse`](../anti-patterns/articulation.md#ap-033)。

**具体示例：** 一个实现遗留 DES 加密的 cog 被撤回，撤回原因为“弱原语 —— 已被 NIST SP 800-131A 弃用”，替代项为 `my_app.crypto.aes256_gcm`。

## 9. 闭合定理 —— 穷举分情况分析 {#closure-theorem}

> **定理（CVE 七元格闭合）。** 设 $\mathcal{M} = \{\checkmark, \blacklozenge, \times\}$ 表示单维度的模式（`CveAxisMode.Positive`、`Partial`、`Absent`）。配置空间 $\mathcal{M}^3$ 共有 27 个单元格。每个单元格在 `seven_configurations_closure_witness` 下都唯一地迁移至 §1 中的六个有效字形之一（`[T]`、`[D]`、`[C]`、`[P]`、`[H]`、`[I]`），而第七个字形 `[✗]` 撤回作为元状态（蓄意撤回）位于 $\mathcal{M}^3$ 之外。

证明通过对 $\mathcal{M}^3$ 进行穷举分情况分析完成。各情况模式含义如下：
- $\checkmark$（`Positive`）—— 该维度为正（构造器存在、验证器存在、可执行）；
- $\blacklozenge$（`Partial`）—— 该维度为部分（已陈述见证、有条件验证、外部委托，或依定义平凡成立）；
- $\times$（`Absent`）—— 该维度缺失。

该迁移映射是可操作的：每个单元格要么与某有效单元格*重合*，要么在工件成熟时*迁移*至某个有效单元格（依据[裁决规则 §10](#deciding-rule)）。

| # | C | V | E | 见证字形 | 原因 |
|---|---|---|---|---|---|
| 1 | $\checkmark$ | $\checkmark$ | $\checkmark$ | `[T]` 定理 | 完全闭合 —— 与 §1 中的单元格 1 重合 |
| 2 | $\checkmark$ | $\checkmark$ | $\blacklozenge$ | `[C]` 条件 | 部分 E 在声明环境下提升为 E-条件 |
| 3 | $\checkmark$ | $\checkmark$ | $\times$ | `[C]` 条件 | 纸笔证明；条件中记录缺失的提取器 |
| 4 | $\checkmark$ | $\blacklozenge$ | $\checkmark$ | `[C]`（默认；按 V-部分类型特化为 `[D]` 或 `[P]`） | 部分 V 按部分性类型分流 —— 参见下文 V-部分子分类 |
| 5 | $\checkmark$ | $\blacklozenge$ | $\blacklozenge$ | `[C]` 条件 | V 与 E 均为部分；其合取视为条件闭合 |
| 6 | $\checkmark$ | $\blacklozenge$ | $\times$ | `[C]` 条件 | 记录 V-部分与 E-缺失状态的条件闭合 |
| 7 | $\checkmark$ | $\times$ | $\checkmark$ | `[H]` 假设 | 未经验证的可运行代码 —— 降级为带成熟计划的 `[H]` 直至完成证明 |
| 8 | $\checkmark$ | $\times$ | $\blacklozenge$ | `[H]` 假设 | 构造器存在，无 V，部分 E —— 缺乏规约的探索性实现 |
| 9 | $\checkmark$ | $\times$ | $\times$ | `[H]` 假设 | 有构造器但无 V 和 E —— 可编译的裸形式化表述 |
| 10 | $\blacklozenge$ | $\checkmark$ | $\checkmark$ | `[C]` 条件 | 部分 C 视为有条件构造（带类型模式或有界参考实现） |
| 11 | $\blacklozenge$ | $\checkmark$ | $\blacklozenge$ | `[C]` 条件 | 存在 V 且 C、E 为部分 —— 条件闭合 |
| 12 | $\blacklozenge$ | $\checkmark$ | $\times$ | `[C]` 条件 | 部分 C，存在 V，缺失 E —— 不可执行的证明 |
| 13 | $\blacklozenge$ | $\blacklozenge$ | $\checkmark$ | `[C]` 条件 | 部分 C 与 V，存在 E —— 特定假设下运行中的原型 |
| 14 | $\blacklozenge$ | $\blacklozenge$ | $\blacklozenge$ | `[C]` 条件 | 全部分 —— 与 §1 中的单元格 3 重合 |
| 15 | $\blacklozenge$ | $\blacklozenge$ | $\times$ | `[H]` 假设 | 部分 C+V，无 E —— 需要附带成熟计划的押注 |
| 16 | $\blacklozenge$ | $\times$ | $\checkmark$ | `[H]` 假设 | 部分 C，无 V，存在 E —— 无规约的运行原型，附带计划的押注 |
| 17 | $\blacklozenge$ | $\times$ | $\blacklozenge$ | `[H]` 假设 | 部分 C，无 V，部分 E —— 假设状态 |
| 18 | $\blacklozenge$ | $\times$ | $\times$ | `[H]` 假设 | 仅部分 C —— 与 §1 中的单元格 5 重合 |
| 19 | $\times$ | $\checkmark$ | $\checkmark$ | `[I]` 解释 *（过渡态）* | 没有 C 的 V 和 E 只是缺乏构造性见证的运行时检查；必须补充 C-见证或移除 |
| 20 | $\times$ | $\checkmark$ | $\blacklozenge$ | `[I]` *（过渡态）* | 与单元格 19 相同，但 E 更弱 —— 必须成熟或被移除 |
| 21 | $\times$ | $\checkmark$ | $\times$ | `[I]` *（过渡态）* | 仅有 V 在操作上为空；属于过渡态 |
| 22 | $\times$ | $\blacklozenge$ | $\checkmark$ | `[I]` *（过渡态）* | 没有 C 的 E 是黑盒工件；必须成熟为 `[H]`（附带 C-计划）或被移除 |
| 23 | $\times$ | $\blacklozenge$ | $\blacklozenge$ | `[I]` *（过渡态）* | 无 C 下的部分 V 与 E —— 仅具描述性 |
| 24 | $\times$ | $\blacklozenge$ | $\times$ | `[I]` *（过渡态）* | 仅部分 V —— 描述性 |
| 25 | $\times$ | $\times$ | $\checkmark$ | `[I]` *（过渡态）* | 无规约也无见证的可运行代码 —— 必须成熟为带演进成熟计划（`@plan(...)`）的 `[H]` |
| 26 | $\times$ | $\times$ | $\blacklozenge$ | `[I]` *（过渡态）* | 仅部分 E —— 描述性 |
| 27 | $\times$ | $\times$ | $\times$ | `[I]` 解释 | 空单元格 —— 与 §1 中的单元格 6 重合 |
| $\bot$ | 不适用 | 不适用 | 不适用 | `[✗]` 撤回 | $\mathcal{M}^3$ 之外的元状态：蓄意撤回；记录作为反例保留 |

**V-部分子分类（用于单元格 4）：**

| V-部分模式 | 迁移至 |
|---|---|
| `trivial`（依约定定义） | `[D]` 定义（§1 中的单元格 2） |
| `external`（委托给可信引用） | `[P]` 公设（§1 中的单元格 4） |
| `conditional`（在声明假设下成立） | `[C]` 条件（§1 中的单元格 3） |

**闭合（证毕）。** $\mathcal{M}^3$ 中的每一个单元格都已分配到唯一的有效迁移目标。$\mathcal{M}^3$ 中的直接代表元为单元格 1（`[T]`）、4（按 V-部分类型分别为 `[D]` / `[P]` / `[C]`）、14（`[C]`）、18（`[H]`）与 27（`[I]`）；其余所有单元格均为*过渡态*，裁决规则（§10）会将其驱向某一有效单元格（通过动作 A —— 补全，或动作 B —— 降级）或驱向撤回/移除（动作 C）。连同 `[✗]` 撤回元状态一起，§1 中的七种配置构成了整个配置空间的**稳定吸引子**。∎

Verum 侧的闭合见证是位于 `core/architecture/types.vr` 中的 `seven_configurations_closure_witness(c, v, e)`（对任意输入单元格返回最一般的有效字形——对 V-部分返回 `[C]`），在 `crates/verum_kernel/src/arch.rs::seven_configurations_closure_witness` 处镜像，并由 `crates/verum_kernel/tests/k_arch_v_alignment.rs` 中的 `pin_seven_configurations_closure_exhaustive` 锚定测试。

## 10. 裁决规则 —— 三项动作 {#deciding-rule}

当**相对于工件所声明的用途**违反 CVE 闭合时（参见[审计终止](./overview.md#purpose-disclosure)），审计会应用以下三项裁决动作之一。如果所声明的用途已得到满足且相对于该用途不存在缺陷，则不应用任何动作——工件按原样保留，审计关闭（即[第四种决议](./overview.md#purpose-disclosure)：无变更保留）。

### 动作 A —— 补全缺失组件 {#action-a-replenishment-of-the-missing-component}

如果缺失的组件能够在合理时间内构建出来，则予以构建。

- **数学示例。** 对于压缩算子 $\mathcal{T}$，*“算子 $\mathcal{T}$ 存在不动点”*满足 V 维度（巴拿赫不动点定理），但不满足 C 维度（无显式见证）。补全方法：陈述迭代过程 $x_{n+1} = \mathcal{T}(x_n)$ 并证明其收敛性；极限点即为构造性见证，E 维度随之自动成立。配置 V → CVE⁺。
- **软件工程示例。** 某份规约声明了一个 API，但没有参考实现：C 维度受损。补全方法：编写参考实现，并通过测试套件验证。配置 V → CVE⁺。
- **法律体系示例。** 某部成文法宣告了一项权利，但未规定实现程序：E 维度受损。补全方法：制定适用程序，并通过下位立法予以批准。配置 CV → CVE⁺。

### 动作 B —— 状态降级 {#action-b-status-downgrade}

如果无法在合理时间内完成补全，则将工件的状态降级为能够反映其实际配置的状态。既无证明又无反例的假设进入 `[H]` 状态（或其对应领域的等价物：待办事项、开放科学问题、待审法案）。

### 动作 C —— 删除 {#action-c-deletion}

如果补全和降级都无法产生合理结果，则删除该工件。典型情形：一条形而上断言*“X 就是 Y”*，既未指明发生等同关系的范畴，又缺乏概念之间的形式函子，因而不具备任何 CVE 配置。予以删除。

### 状态不明断言的普遍清除 {#universal-removal-of-unclear-status-assertions}

每一份声称达到 `[T]` 成熟集合状态的 CVE-L5 语料库，都会清除**不具有明确 CVE-L0 配置**的断言。该机制因领域而异：在数学理论中，状态为 `[I]` 的 CVE-L0 断言会在定稿版发布前被移除；在软件工程中，*“TODO: figure out”* 注释会在发布前被清理；在法律体系中，缺乏明确适用程序的规范会在法典编纂时被剔除；在标准制定中，含糊其辞的表述会在最终定稿时被删除。CVE-L5 成熟度谓词为：**语料库中的每一个 CVE-L0 工件都具有精确确定的 CVE 配置，由来自[七符号分类法](./seven-symbols.md)的显式状态加以固定**。

### 求解规则的表格形式 {#solving-rule-in-tabular-form}

依据[审计协议](../audit-protocol.md#purpose-termination)（其中 `C` 对应 Verum/内核阈值类型上的 `CveThresholdK`）：

| C / V / E 回答的配置 | 动作 |
|---|---|
| 三个均为“是” | 满足 CVE 闭合，成熟状态，予以保留 |
| 两个“是” + 一个“否”或“部分” | 动作 A（补全）或动作 B（降级） |
| 一个“是” + 两个“否”或“部分” | 动作 B（降级为假设）或动作 C（删除） |
| 三个均为“否” | 动作 C（删除） |

该裁决规则在不同领域间保持统一；仅各个维度的“是”/“部分”/“否”判定准则随领域而异。

## 11. 真值表是*闭合*的 {#11-the-truth-table-is-closed}

添加新的有效配置，要么需要新的 C/V/E 模式组合，要么需要在某个维度上引入新模式（超出存在 / 部分 / 有条件 / 外部 / 缺失之外）。Verum 的设计约束规定这七种配置是*闭合的*：若不对 C/V/E 模式进行相应扩展，则不允许引入新的变体。

这种闭合性正是*该框架在 L6 层级上的 C-正性（C-positiveness）*——CVE 框架在向自身发问时，给出的回答是“七种规范配置恰好构成真值表的全部有效单元格”。任何新的配置都将证伪这一回答。

## 12. 交叉引用 {#12-cross-references}

依据[三维度 §5](./three-axes.md#5-cross-references) 引入的关系标记惯例：

- *框架（frame）：* [CVE 概览](./overview.md) —— 通用框架。
- *框架（frame）：* [三个维度](./three-axes.md) —— 本页所枚举真值表依托的 C / V / E 维度。
- *特化（specialisation）：* [七个规范符号](./seven-symbols.md) —— 七个单元格的字形参考。
- *精化（refinement）：* [七个层级](./seven-layers.md) —— 通过相同配置对 CVE 进行分层应用。
- *精化（refinement）：* [表述卫生](./articulation-hygiene.md) —— CVE-L6 语域禁用纪律。
- *操作化（operationalisation）：* [Lifecycle 原语](../primitives/lifecycle.md) —— 承载这七个字形的 ATS-V 原语。
