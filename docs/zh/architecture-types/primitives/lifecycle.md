---
sidebar_position: 5
title: "Lifecycle — CVE 7 符号分类体系"
description: "Verum 如何编码每个架构产物的成熟度：映射到七个规范 CVE 符号的九个变体。"
slug: "/zh/docs/architecture-types/primitives/lifecycle"
locale: "zh"
canonicalId: "architecture-types/primitives/lifecycle"
canonicalSha256: "c7cc88da55b2c27d"
---

# Lifecycle — CVE 7 符号分类体系 {#lifecycle-cve-7-symbol-taxonomy}

每个 Verum cog 都要声明其 `Shape.lifecycle` —— 即该产物在 [CVE 七符号分类体系](../cve/seven-symbols.md)中所处的位置。该声明会被审计机制、静态检查器（linter）、编译器的反模式目录，以及同时渲染开发者视图与审计员视图的双受众表面所读取。

本页是操作参考手册。若想了解七个符号背后的概念背景，请阅读 [CVE —— 构造性 / 可验证 / 可执行](../cve/overview.md)；若想查阅规范符号表，请阅读 [CVE —— 七个规范符号](../cve/seven-symbols.md)。本页内容假设读者已熟悉上述两篇文档。

## 1. Lifecycle 变体 {#1-the-lifecycle-variant}

```verum
public type ConfidenceLevel is
    | Low | Medium | High;

public type Lifecycle is
    | Hypothesis(ConfidenceLevel)
    | Plan(Text)
    | Postulate(Text)
    | Definition
    | Conditional(List<Text>)
    | Theorem(Text)
    | Interpretation(Text)
    | Retracted(Text, Maybe<Text>)
    | Obsolete(Text, Maybe<Text>);
```

共有九个变体——其中七个是规范 CVE 符号；另外两个（`Plan` 与 `Obsolete`）是为了向后兼容而保留的 ATS-V 遗留变体。

| 变体 | CVE 符号 | 秩（Rank） | 成熟语料库是否可采纳？ |
|------|----------|------------|------------------------|
| `Theorem(since)` | `[T]` | 6 | 是 |
| `Definition` | `[D]` | 5 | 是 |
| `Conditional(conditions)` | `[C]` | 5 | 是 |
| `Postulate(citation)` | `[P]` | 4 | 是 |
| `Plan(target_completion)` | （遗留） | 3 | 不鼓励 |
| `Hypothesis(confidence)` | `[H]` | 2 | 仅当附带 `@plan(...)` 时 |
| `Interpretation(reason)` | `[I]` | 1 | 否 —— 在 strict 模式下会被标记 |
| `Retracted(reason, repl)` | `[✗]` | 0 | 否 —— 引用会产生编译错误 |
| `Obsolete(reason, repl)` | （遗留） | 0 | 否 —— 应在移除前完成替换 |

## 2. 声明位置 {#2-declaration-sites}

每个 cog 仅声明一次 Lifecycle，位置在其 `module …;` 语句上的 `@arch_module(...)` 属性中：

```verum
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LFnd,
    lifecycle:  Lifecycle.Theorem("v1.0"),
)
module my_app.checkout;
```

由此得出两条推论：

1. **每个 cog 对应一个 Lifecycle。** Lifecycle 不是逐函数的属性。函数粒度的表达通过 `@verify(strategy)`（验证阶梯）以及包裹在成熟 cog 内部声明上的 `@plan(...)` / `@retracted(...)` 宏来实现。
2. **在 `strict: true` 的 cog 中 Lifecycle 为必填项。** 设置了 `strict: true` 的 cog *必须*声明 Lifecycle。默认值（当省略 `strict` 或设为 `false` 时）会将缺失的 Lifecycle 视为 `Lifecycle.Plan("unspecified")` —— 这是一个适合早期探索开发的宽松默认值。

## 3. 生命周期序关系与引用规范 {#3-lifecycle-ordering-and-citation-discipline}

Lifecycle 上的偏序关系在类型系统中是*承重的*。反模式 [`AP-009 LifecycleRegression`](../anti-patterns/classical.md#ap-009) 强制执行一条规则：

> 具有秩 R 的 Lifecycle 的 cog 只能引用 Lifecycle 秩 ≥ R 的 cog。

换言之：一个 `[T]` Theorem cog 可以引用 `[T]`、`[D]`、`[C]`、`[P]` 级的 cog —— 但*绝不能*引用 `[H]`、`[I]`、`[✗]` 级的 cog。该规范确保“成熟产物只能依赖于成熟产物”；一个引用了 `[H]` Hypothesis 的 `[T]` cog 实际上只和 `[H]` 一样可靠，而开发者却断言它是 `[T]` —— 类型检查器会拒绝这种自相矛盾。

一个常见陷阱是*传递性*生命周期退化：一个 `[T]` cog 导入了一个 `[D]` Definition cog，而该 `[D]` cog 自身又导入了一个 `[H]` Hypothesis cog。直接关系看似正常（`[T] → [D]`，两者秩均 ≥ 5），但传递链暴露出 `[T]` 最终竟依托于一个 `[H]`。反模式 [`AP-024 TransitiveLifecycleRegression`](../anti-patterns/articulation.md#ap-024) 会遍历导入图并标记该链条。

## 4. 逐变体操作指南 {#4-variant-by-variant-operational-guide}

每个变体都有一套关于*何时使用*、*应添加哪些配套属性*以及*如何使其演进成熟*的推荐规范。

### 4.1 `Theorem(since: Text)` — `[T]` {#4-1-theorem-since-text-t}

**适用时机：** 当该 cog 已完全证明，每个公共函数均带有 `@verify(certified)`（或更强级别），且其证明语料库已通过可信内核完成复核时。

**配套属性：** 每个公共函数上标注 `@verify(certified)`；可选地为引用的公理添加 `@framework(...)` 标记。在 **strict 模式**下，该 cog 还必须声明：

- `declarations.purpose: Some(Purpose { ... })` —— 限定审计边界的已声明阈值（[`AP-037 BoundlessAudit`](../anti-patterns/articulation.md#ap-037)）。
- `declarations.substrate: Some(CognitiveSubstrate.AnalyticDecompositional)` —— 认知基底披露（[`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038)）。
- `declarations.anchoring: Some(FormalAnchoring.CurryHowardLawvere)` —— 仅当 `Foundation` **不在** CHL 域 `{ZfcTwoInacc, Cic, Mltt, Hott, Cubical, Eff}` 内时必须显式声明（[`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039)）。

**E 轴语义。** 根据 [cve-architecture 规范 §2.3.0](../cve/three-axes.md#three-senses)，`[T]` Theorem 要求 E 轴处于 **`StructuralReadiness`** 语义下。“当前正在生产环境运行”和“过去曾经运行过”是共处一处但彼此不同的概念；将两者混淆属于语域冲突（register collision）。

**强制力度。** 无论是否开启 `strict` 标志，在没有完全闭合的 CVE 三元组的情况下声明 `Theorem(…)` 都将直接导致**编译错误** —— [`AP-010 CveIncomplete`](../anti-patterns/classical.md#ap-010) 会以 Error 严重级别触发，因为 `[T]` 是一项无条件的 CVE⁺ 承诺。这也是为什么标准库自身的模块头默认使用 `Definition`：仅定义自身接口表面而不声称拥有证明的模块会如实声明这一点，并且只有当与状态相匹配的证据一并就位时，才会升级为 `Postulate` / `Conditional` / `Theorem`。

**成熟路径：** 无 —— `[T]` 是终态。若要*撤回*一个 `[T]`，需转换至 `Retracted("reason", Some(replacement))`。

**示例：**

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v2.1"),
    strict: true,
    declarations: ShapeDeclarations {
        purpose: Some(Purpose {
            role: "AEAD primitive: integrity + confidentiality for the payment cog graph",
            k_min: CveThresholdK.FullWitness,
            v_min: CveThresholdV.FullFormalProof,
            e_min: CveThresholdE.StructurallyReady,
        }),
        substrate: Some(CognitiveSubstrate.AnalyticDecompositional),
        anchoring: Some(FormalAnchoring.CurryHowardLawvere),
        e_sense: Some(ExecutabilitySense.StructuralReadiness),
    },
)
module my_app.crypto.poly1305;

@verify(certified)
public fn mac(key: Key32, msg: &Bytes) -> Tag16
    where ensures (verify_mac(key, msg, result) == true)
{ … }
```

### 4.2 `Definition` — `[D]` {#4-2-definition-d}

**适用时机：** 当该 cog 建立一个*边界*时——例如类型定义、能力本体条目、配置常量。这里没有需要证明的定理；这些定义本身就是内容。

**配套属性：** 用于协议/特征派生的 `@derive(...)`，以及用于 FFI 相关记录的 `@repr(C)`。

**成熟路径：** 无 —— Definition 为终态。如果该边界需要证明（例如精化的可满足性），则可在添加证明后将该 cog 升级为 `Theorem`。

**示例：**

```verum
@arch_module(lifecycle: Lifecycle.Definition)
module my_app.config.types;

public type DatabaseUrl is Text { self.starts_with("postgres://") };
public type Port        is Int { 1 <= self && self <= 65535 };
public type MaxRetries  is Int { 0 <= self && self <= 100 };
```

### 4.3 `Conditional(conditions: List<Text>)` — `[C]` {#4-3-conditional-conditions-list-c}

**适用时机：** 当该 cog 在*列出的假设条件下*已完全证明时。在假设之外，该 cog 的行为未定义。当证明依赖于外部不变量（操作系统保证、硬件行为、密码学标准）时非常有用。

**配套属性：** 通常使用 `@verify(formal)`；`@condition(...)` 标记可将单个条件锚定到具体调用点。

**成熟路径：** 解除这些条件的假设（升格为 `[T]`），或者若条件无法满足则降级为 `[H]`。

**示例：**

```verum
@arch_module(
    lifecycle: Lifecycle.Conditional([
        "host platform is POSIX-compliant",
        "fs.realpath returns a canonical path",
        "process has CWD permissions on the target tree",
    ]),
)
module my_app.fs.canonical;
```

### 4.4 `Postulate(citation: Text)` — `[P]` {#4-4-postulate-citation-text-p}

**适用时机：** 当该 cog 在*没有*内部证明的情况下，凭借外部引文被采纳时——例如同行评审论文、已发表的证明语料库，或内核卸载公理。

**配套属性：** `@framework(name, "citation")` 或 `@kernel_discharge` 为必填项；审计关卡会枚举它们。

**成熟路径：** 通常为终态。若要“内化”一条公设（用内部证明替代外部信任），可升级为 `[C]` 或 `[T]` 并移除框架引文。

**示例：**

```verum
@arch_module(
    lifecycle: Lifecycle.Postulate(
        "Joux 2009 · 'Algorithmic Cryptanalysis' · Theorem 4.2"
    ),
)
@framework(joux_2009, "Theorem 4.2 — generic group lower bound")
module my_app.crypto.security_arguments;
```

### 4.5 `Plan(target_completion: Text)` — *(遗留)* {#4-5-plan-targetcompletion-text-legacy}

**适用时机：** 已承诺但尚未实现的工作。区别于 `[P]` Postulate（后者附带引文支撑）。

**保留原因。** 现有语料库中的部分 cog 已经引用了 `Plan(...)` 生命周期条目；直接移除该变体会破坏这些引用。现作为遗留形式保留，等待未来通过 RFC 将 `Plan` 归并入 `Hypothesis(...)` 与 `@plan(...)` 属性的组合中。

**替代建议。** 新代码应当优先使用 `Hypothesis(ConfidenceLevel.X)` 加上 `@plan(target: "...", milestones: [...])` —— 用规范的演进配对来表达相同的意图（“已承诺但尚未实现”）。

**审计处理。** 仅作 lint 警告，而非错误。审计关卡会在审计包输出中将 `Plan(...)` 声明标记为“legacy”，但不会阻塞发布。对于已有文档化迁移计划的 cog，还可以使用单 cog 级别的 `@suppress("legacy_lifecycle")` 选择忽略该提示。

**配套属性：** `@plan(target: "...", milestones: [...])`。

### 4.6 `Hypothesis(confidence: ConfidenceLevel)` — `[H]` {#4-6-hypothesis-confidence-confidencelevel-h}

**适用时机：** 处于探索猜想阶段。该 cog 正处于积极设计中，尚无实现、无证明、无测试。必须附带一份成熟计划；不带 `@plan(...)` 属性的假设将触发 [`AP-034 HypothesisWithoutMaturationPlan`](../anti-patterns/articulation.md#ap-034)。

**配套属性：** `@plan(target: ..., milestones: [...])`。

**成熟路径：** 随着 cog 逐渐成熟，可转换至：

- 一旦在假设前提下完成证明，转至 `Conditional(...)`；或
- 一旦完成无条件证明，转至 `Theorem(...)`；或
- 若该技术路线未能走通，转至 `Retracted(...)`。

**示例：**

```verum
@arch_module(lifecycle: Lifecycle.Hypothesis(ConfidenceLevel.Medium))
@plan(
    target:     "v0.5",
    milestones: ["spec drafted", "POC built", "verified", "shipped"],
)
module my_app.experimental.zk_proof;
```

### 4.7 `Interpretation(reason: Text)` — `[I]` {#4-7-interpretation-reason-text-i}

**适用时机：** 该 cog 已被写下，但既未实现、未检查，也未提取。*仅作过渡使用*。成熟的语料库中包含零个 `[I]` 条目——每一项 Interpretation 都必须在语料库发布前演进至更高状态或被移除。

在 `strict: true` 模式下，`Interpretation` 注解会触发 [`AP-035 InterpretationInMatureCorpus`](../anti-patterns/articulation.md#ap-035)。

**成熟路径：** 一旦产物获得 C、V 或 E 任一维度的内容，立即转出此状态。

**为何需要这一状态：** 在探索阶段，某些产物会在 C/V/E 任何一项兑现之前就被先行记下。将该状态明确命名为 `[I]` 而非“todo”或“draft”，可以迫使开发者进行显式的状态转换，而不是任由其静默腐化。

### 4.8 `Retracted(reason: Text, replacement: Maybe<Text>)` — `[✗]` {#4-8-retracted-reason-text-replacement-maybe}

**适用时机：** 该产物已被刻意撤回——包括被证伪、已弃用或移出范围。该记录会作为*反面示例*保留在审计编年史中。

引用一个 `[✗]` cog 会导致编译期错误（[`AP-033 RetractedCitationUse`](../anti-patterns/articulation.md#ap-033)）。

**配套属性：** `@retracted_as_of(date: "YYYY-MM-DD")` 可选地固定撤回日期以供审计编年史记录。

**示例：**

```verum
@arch_module(
    lifecycle: Lifecycle.Retracted(
        "weak primitive — deprecated by NIST SP 800-131A",
        Some("my_app.crypto.aes256_gcm"),
    ),
)
@retracted_as_of(date: "2024-03-15")
module my_app.crypto.des_legacy;
```

### 4.9 `Obsolete(reason: Text, replacement: Maybe<Text>)` — *(遗留)* {#4-9-obsolete-reason-text-replacement-maybe-legacy}

**适用时机：** 已计划移除。严格程度*低于* `[✗]` Retracted：该产物当前仍可工作，但预期将被替换。

**保留原因。** 带有分阶段移除窗口的生命周期阶段在实践中确实有用——`Retracted` 表示“禁止引用”，而 `Obsolete` 表示“仍可调用，但后续请引用替代品”。现有 cog 使用 `Obsolete` 来实现平滑迁移路径，避免在单个版本中直接破坏所有调用方。现保留该变体，等待未来通过 RFC 将 `Obsolete` 与 `@migration_window(release: "...")` 注解合并至 `Retracted`。

**替代建议。** 对于明确撤回的情况，新代码应当优先使用 `Retracted(reason, Some(replacement))`。对于在最终移除前必须保留一个或多个发布周期的迁移路径，请在 `reason` 字段中明确记录窗口期，并使用带有替代品指针的 `Retracted(...)` —— 大多数消费方都会读取 `reason` 并完成迁移。

**审计处理。** 仅作 lint 警告，而非错误。声明 `Obsolete(...)` 的 cog 会被列在审计包的 `legacy_status` 章节中；审计关卡会发出警告，但不会阻塞发布。在编译期仍允许引用 `Obsolete(...)` cog（不同于会直接产生 AP-033 的 `Retracted`）。

## 5. 编译期检查汇总 {#5-compile-time-checks-summary}

Verum 编译器强制执行以下与 Lifecycle 相关的检查：

| 检查项 | 反模式 | 触发时机 |
|--------|--------|----------|
| 引用方 cog 的秩低于被引用方 | [`AP-009 LifecycleRegression`](../anti-patterns/classical.md#ap-009) | 直接引用时 |
| 引用链暴露出低秩环节 | [`AP-024 TransitiveLifecycleRegression`](../anti-patterns/articulation.md#ap-024) | 传递遍历时 |
| 引用 `[✗]` cog | [`AP-033 RetractedCitationUse`](../anti-patterns/articulation.md#ap-033) | 直接引用时 |
| 不带 `@plan` 的 `[H]` Hypothesis | [`AP-034 HypothesisWithoutMaturationPlan`](../anti-patterns/articulation.md#ap-034) | 声明位置 |
| 在 `strict: true` 下出现 `[I]` Interpretation | [`AP-035 InterpretationInMatureCorpus`](../anti-patterns/articulation.md#ap-035) | 声明位置 |
| `strict: true` 的 cog 缺失 Lifecycle | `ATS-V-LIFECYCLE-MISSING`（声明错误） | 声明位置 |
| `Lifecycle.Theorem` cog 的函数体缺乏 `@verify(...)` | `ATS-V-LIFECYCLE-UNDERSPECIFIED` | 声明位置 |

所有这些检查均在*编译期*触发，不存在任何运行时开销。

## 6. 审计期枚举 {#6-audit-time-enumeration}

`verum audit --arch-corpus` 会枚举每一个带有注解的 cog，列出其 CVE 符号、秩以及引用图。其输出格式适合直接归档至审计编年史：

```
$ verum audit --arch-corpus

corpus: 267 annotated cogs
  [T] Theorem        : 89   (33%)
  [D] Definition     : 121  (45%)
  [C] Conditional    : 31   (11%)
  [P] Postulate      : 17   (6%)
  Plan (legacy)      : 4    (1%)
  [H] Hypothesis     : 4    (1%)
  [I] Interpretation : 0    (0%)  ✓ mature corpus
  [✗] Retracted      : 1    (0%)
  Obsolete (legacy)  : 0    (0%)

regression edges: 0   (✓ Lifecycle poset honoured)
retracted citations: 0   (✓ no [✗] cited)

audit duration: 1.4s
```

当 `[I]` 的计数为零时，将显示“mature corpus”徽标。在 `strict` 模式下，非零的 `[I]` 计数会导致构建失败；在宽松模式下则会给出提示。

## 7. 编程接口访问 {#7-programmatic-access}

Lifecycle 变体暴露了供审计管线与工具链使用的访问方法：

- `lifecycle.tag()` —— 返回稳定的单词字符串（`"theorem"`、`"definition"`、`"conditional"`、`"postulate"`、`"plan"`、`"hypothesis"`、`"interpretation"`、`"retracted"`、`"obsolete"`）。
- `lifecycle.cve_glyph()` —— 以字符串形式返回规范符号（`"T"`、`"D"`、`"C"`、`"P"`、`"Plan"`、`"H"`、`"I"`、`"✗"`、`"O"`）。
- `lifecycle.rank()` —— 返回供 `LifecycleRegression` 使用的整数秩。

消费审计输出的工具链应当优先调用这些访问器，而非自行从变体标签重新推导这些值。

## 8. 交叉引用 {#8-cross-references}

- [CVE 概览](../cve/overview.md) —— 通用正确性框架。
- [CVE —— 七个规范符号](../cve/seven-symbols.md) —— 符号参考。
- [CVE —— 七层结构](../cve/seven-layers.md) —— Lifecycle 在 CVE 分层应用中所处的位置。
- [Shape](./shape.md) —— Lifecycle 作为其中字段之一的聚合载体。
- [反模式 AP-009 LifecycleRegression](../anti-patterns/classical.md#ap-009)
- [反模式 AP-033 RetractedCitationUse](../anti-patterns/articulation.md#ap-033)
- [反模式 AP-034 HypothesisWithoutMaturationPlan](../anti-patterns/articulation.md#ap-034)
- [反模式 AP-035 InterpretationInMatureCorpus](../anti-patterns/articulation.md#ap-035)
- [反模式 AP-024 TransitiveLifecycleRegression](../anti-patterns/articulation.md#ap-024)
