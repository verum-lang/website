---
sidebar_position: 5
title: "Lifecycle——CVE 7 符号分类体系"
description: "Verum 如何编码每个架构制品的成熟度：映射到七个规范 CVE 符号的九个变体。"
slug: "/zh/docs/architecture-types/primitives/lifecycle"
locale: "zh"
canonicalId: "architecture-types/primitives/lifecycle"
canonicalSha256: "0c6d6c7dab331a46"
---

# Lifecycle——CVE 7 符号分类体系 {#lifecycle-cve-7-symbol-taxonomy}

每个 Verum cog 都要声明其 `ModuleShape.lifecycle`（内核 `Shape.lifecycle`）——即该制品在 [CVE 七符号分类体系](../cve/seven-symbols.md)中所处的位置。该声明会被审计机制、静态检查器（linter）、编译器的反模式目录，以及同时渲染开发者视图与审计员视图的双受众表面所读取。

本页是操作参考手册。若想了解七个符号背后的概念背景，请阅读 [CVE——构造性 / 可验证 / 可执行](../cve/overview.md)；若想查阅规范符号表，请阅读 [CVE——七个规范符号](../cve/seven-symbols.md)。本页内容假设读者已熟悉上述两篇文档。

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

共有九个变体——其中七个对应规范 CVE 符号；另外两个（`Plan` 与 `Obsolete`）是为了向后兼容而保留的 ATS-V 遗留变体。

| 变体 | CVE 符号（`lifecycle_cve_glyph`） | 标签（`lifecycle_tag`） | 秩（`lifecycle_rank`） | 成熟语料库是否可容许？ |
|------|-----------------------------------|-------------------------|------------------------|------------------------|
| `Theorem(since)` | `[T]`（`"T"`） | `"theorem"` | 6 | 是（要求完整 CVE 闭包） |
| `Definition` | `[D]`（`"D"`） | `"definition"` | 5 | 是 |
| `Conditional(conditions)` | `[C]`（`"C"`） | `"conditional"` | 5 | 是 |
| `Postulate(citation)` | `[P]`（`"P"`） | `"postulate"` | 4 | 是 |
| `Plan(target_completion)` | `"Plan"`（遗留） | `"plan"` | 3 | 未注解时的遗留默认值 |
| `Hypothesis(confidence)` | `[H]`（`"H"`） | `"hypothesis"` | 2 | 内核要求附带 `@plan(...)`（`AP-034`，当前在编译器/CLI 中会无条件触发） |
| `Interpretation(reason)` | `[I]`（`"I"`） | `"interpretation"` | 1 | 否——在 `strict: true` 下被禁止（`AP-035`；语料库标志尚未接入） |
| `Retracted(reason, repl)` | `[✗]`（`"✗"`） | `"retracted"` | 0 | 否——引用会触发 `AP-033` |
| `Obsolete(reason, repl)` | `[O]`（`"O"`，遗留） | `"obsolete"` | 0 | 否——应在移除前完成替换 |

## 2. 声明位置 {#2-declaration-sites}

每个 cog 仅声明一次 Lifecycle，位置在其 `module …;` 语句上的 `@arch_module(...)` 属性中：

```verum
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LFnd,
    lifecycle:  Lifecycle.Definition,
)
module my_app.checkout;
```

由此得出两条推论：

1. **每个 cog 对应一个 Lifecycle。** Lifecycle 是模块级声明，而非逐函数的属性。函数粒度的验证通过 `@verify(strategy)`（验证阶梯）表达。（在 `verum_kernel::arch_parse::parse_lifecycle` 中，`Hypothesis(...)` 当前会规范化为 `ConfidenceLevel.Medium`，`Conditional(...)` 会将其条件列表规范化为空，而 `Retracted(...)` 会将 `replacement` 规范化为 `Maybe.None`；`@plan(...)` 尚未解析进 `DiagnosticContext.has_plan_attribute`。）
2. **默认值与严格性。** 当 `@arch_module(...)` 省略 `lifecycle` 时，`shape_default_for_unannotated()` 将其默认设为 `Lifecycle.Plan("unspecified")`。当设置 `strict: true` 时，解析器要求提供完整的 CVE 闭包（`cve_closure` 或三个扁平 `cve_closure_*` 字段），`AP-035` 拒绝 `Lifecycle.Interpretation`，`AP-037` 要求 `declarations.purpose`，而对于 `Lifecycle.Theorem(...)`，`AP-038` 还要求 `declarations.substrate`。

## 3. 生命周期序关系与引用规范 {#3-lifecycle-ordering-and-citation-discipline}

`Lifecycle` 上的偏序集在架构检查器中起着*关键支撑*作用。[`AP-009 LifecycleRegression`](../anti-patterns/classical.md#ap-009) 在每一条直接引用上强制执行单一严格秩不等式：

> 具有秩 `R` 的 Lifecycle 的 cog 只能引用 Lifecycle 秩 `≥ R` 的 cog（每当 `citing.lifecycle.rank() > cited.lifecycle.rank()` 时即触发违规）。

秩序关系如下：

```text
Theorem(6) > {Definition, Conditional}(5) > Postulate(4) > Plan(3)
  > Hypothesis(2) > Interpretation(1) > {Retracted, Obsolete}(0)
```

该秩偏序集的推论如下：

- `[T]` `Theorem` cog（秩 6）可以引用 `[T]` cog（秩 6）；引用任何严格更低秩的 cog（例如秩 5 的 `[D]`/`[C]`、秩 4 的 `[P]` 或秩 2 的 `[H]`）都会触发 `AP-009`。
- `[D]` `Definition` 或 `[C]` `Conditional` cog（秩 5）可以引用 `[T]`（6）、`[D]`（5）或 `[C]`（5），但不能引用 `[P]`（4）、`Plan`（3）、`[H]`（2）、`[I]`（1）或 `[✗]`/`[O]`（0）。
- `[P]` `Postulate` cog（秩 4）可以引用秩 `≥ 4` 的 cog，依此类推沿偏序集向下递减。

一个常见陷阱是*传递性*生命周期退化：cog `A`（秩 6）引用 cog `B`（秩 6），而 `B` 又引用 cog `C`（秩 2 `[H]`）。直接边 `A → B` 满足 `AP-009`，但 2 跳链条 `A → B → C` 会通过 `verum_kernel::arch_transitive::resolve_transitive_lifecycle_regressions` 触发 [`AP-024 TransitiveLifecycleRegression`](../anti-patterns/articulation.md#ap-024)。

## 4. 逐变体操作指南 {#4-variant-by-variant-operational-guide}

每个变体都有一套关于*何时使用*、*应添加哪些配套属性*以及*如何使其演进成熟*的推荐规范。

### 4.1 `Theorem(since: Text)`——`[T]` {#4-1-theorem-since-text-t}

**适用时机：** 当该 cog 已完整证明、其验证主张在所声明的 `VerifyStrategy` 下完成解除证明，且全部三条 CVE 轴（构造性、可验证、可执行）均已闭合时。

**配套属性：** 公开函数上标注 `@verify(certified)`（或其他强策略），提供完整 `cve_closure`（记录形式 `cve_closure: CveClosure { ... }` 或扁平字段 `cve_closure_C` / `cve_closure_V_strategy` / `cve_closure_E`），并可选地为引用的外部结果添加 `@framework(...)` 标记。在**严格模式**下，该 cog 还必须声明：

- `declarations.purpose: Maybe.Some(Purpose { ... })` —— 界定审计边界的已声明阈值（[`AP-037 BoundlessAudit`](../anti-patterns/articulation.md#ap-037)）。
- `declarations.substrate: Maybe.Some(CognitiveSubstrate.AnalyticDecompositional)` —— 认知基底披露（[`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038)）。
- `declarations.anchoring: Maybe.Some(...)` —— 每当 `Foundation` 位于六个 CHL 域画像 `{ZfcTwoInacc, Cic, Mltt, Hott, Cubical, Eff}` **之外**时必须声明（[`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039)）。

**E 轴语义。** 根据 [CVE 三轴 §3.0](../cve/three-axes.md#three-senses)，`[T]` Theorem 要求 E 轴处于 **`StructuralReadiness`** 语义下。“当前正在生产环境运行”（`CurrentExecution`）与“过去曾经运行过”（`PostFactumChronicle`）是彼此不同的概念；将其与结构就绪性混淆属于语域冲突（register collision）。

**强制力度。** **无论 `strict` 标志如何**，在没有完全闭合的 CVE 三元组的情况下声明 `Lifecycle.Theorem(...)` 都会在 `verum_kernel::arch_anti_pattern` 中以 `Error` 严重级别触发 [`AP-010 CveIncomplete`](../anti-patterns/classical.md#ap-010)（AT-2 闭包 `check_theorem_cve_required_v`）。由于 `CveIncomplete` 被归类为未履行义务（`verum_kernel::arch_anti_pattern::AntiPatternCode::is_unmet_obligation()`），普通编译会将其呈现为携带 `ATS-V-AP-010` 的警告，以免证明债务在依赖方之间级联扩散；而 `verum arch check --strict` 与 `verum audit` 会将其视为失败错误（且 `strict: true` 在解析期即要求全部三个 CVE 字段）。这也是为什么标准库模块头默认采用 `Lifecycle.Definition`：仅定义接口表面而不声称定理的模块会如实表明这一点，并在齐备 CVE 闭包时一并升级为 `Theorem`。

**成熟路径：** 无——`[T]` 是终态。若要*撤回*一个 `[T]`，请转换至 `Lifecycle.Retracted(reason, Maybe.Some(replacement))`。

**示例：**

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v2.1"),
    cve_closure: CveClosure {
        constructive:        Maybe.Some("my_app.crypto.poly1305.mac"),
        verifiable_strategy: Maybe.Some(VerifyStrategy.Certified),
        executable:          Maybe.Some("verum build"),
    },
    declarations: ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role: "AEAD primitive: integrity + confidentiality for the payment cog graph",
            k_min: CveThresholdK.FullWitness,
            v_min: CveThresholdV.FullFormalProof,
            e_min: CveThresholdE.StructurallyReady,
        }),
        substrate:      Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
        anchoring:      Maybe.Some(FormalAnchoring.CurryHowardLawvere),
        e_sense:        Maybe.Some(ExecutabilitySense.StructuralReadiness),
        self_reference: Maybe.None,
    },
    strict: true,
)
module my_app.crypto.poly1305;

@verify(certified)
public fn mac(key: Key32, msg: &Bytes) -> Tag16
    where ensures (verify_mac(key, msg, result) == true);
```

### 4.2 `Definition`——`[D]` {#4-2-definition-d}

**适用时机：** 当该 cog 建立一个*边界*时——类型、能力本体条目、配置常量。这里没有需要证明的定理；这些定义本身就是内容。

**配套属性：** 用于协议派生的 `@derive(...)`，以及用于 FFI 相关记录的 `@repr(C)`。

**成熟路径：** 无——`Definition` 是终态。如果该边界新增了需要形式解除证明的定理，请随完整 CVE 闭包一并升级为 `Conditional` 或 `Theorem`。

**示例：**

```verum
@arch_module(lifecycle: Lifecycle.Definition)
module my_app.config.types;

public type DatabaseUrl is Text { self.starts_with("postgres://") };
public type Port        is Int { 1 <= self && self <= 65535 };
public type MaxRetries  is Int { 0 <= self && self <= 100 };
```

### 4.3 `Conditional(conditions: List<Text>)`——`[C]` {#4-3-conditional-conditions-list-c}

**适用时机：** 当该 cog 在*列出的假设条件下*得以证明时。在假设之外，该 cog 的主张不适用。当证明依赖外部不变量（操作系统保证、硬件行为或显式协议前置条件）时尤为有用。

**配套属性：** 在解除条件性质的函数上标注 `@verify(formal)`（或更强级别）。

**成熟路径：** 解除这些条件（晋级为 `[T]`），或者若条件无法满足则降级为 `[H]`。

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

*（注：`parse_lifecycle` 当前接受 `Lifecycle.Conditional(...)`，并在解析出的 `Shape` 中存储一个空条件列表。）*

### 4.4 `Postulate(citation: Text)`——`[P]` {#4-4-postulate-citation-text-p}

**适用时机：** 当该 cog 在*没有*内部证明的情况下，凭借外部引文被采纳时：同行评审论文、已发表的证明语料库，或内核解除证明公理。

**配套属性：** 在所设公理上标注 `@framework(name, "citation")` 或 `@kernel_discharge("...")`，以便 `verum audit --framework-axioms` 与 `verum audit --arch-discharges` 对其进行枚举。

**成熟路径：** 通常为终态。若要内化一条公设（以内部证明取代外部信任），可晋级为 `[C]` 或 `[T]` 并移除框架公理引文。

**示例：**

```verum
@arch_module(
    lifecycle: Lifecycle.Postulate(
        "Joux 2009 · 'Algorithmic Cryptanalysis' · Theorem 4.2"
    ),
)
module my_app.crypto.security_arguments;

@framework(joux_2009, "Theorem 4.2 — generic group lower bound")
public axiom generic_group_lower_bound() -> Bool;
```

### 4.5 `Plan(target_completion: Text)`——*(遗留)* {#4-5-plan-targetcompletion-text-legacy}

**适用时机：** 已承诺但尚未实现的工作。区别于 `[P]` Postulate（后者带有外部引文支撑）。同时也用作 `shape_default_for_unannotated()` 中的默认 `lifecycle`（`Lifecycle.Plan("unspecified")`）。

**保留原因。** 现有的 `@arch_module(lifecycle: Lifecycle.Plan(...))` 声明因向后兼容而继续获得支持。

**替代指南。** 对于尚未形式化的意图，新代码应优先使用 `Lifecycle.Hypothesis(ConfidenceLevel.Medium)` 并搭配显式成熟计划（注意 `@plan(...)` 尚未接入 `DiagnosticContext.has_plan_attribute`）；对于已引用的假设应使用 `Postulate`；对于条件证明应使用 `Conditional`。

**审计处理。** `Plan` 的秩为 `3`（高于秩 2 的 `Hypothesis`，低于秩 4 的 `Postulate`），标签为 `"plan"`，符号为 `"Plan"`。它本身不会触发错误，但更高秩的 cog（`Theorem`、`Definition`、`Conditional`、`Postulate`）不能引用 `Plan` cog，否则会触发 `AP-009 LifecycleRegression`。

### 4.6 `Hypothesis(confidence: ConfidenceLevel)`——`[H]` {#4-6-hypothesis-confidence-confidencelevel-h}

**适用时机：** 尚无证明或测试的探索猜想或积极设计阶段。在内核谓词 `check_hypothesis_without_maturation_plan` 中，缺少 `ctx.has_plan_attribute` 的 `[H]` cog 会触发 [`AP-034 HypothesisWithoutMaturationPlan`](../anti-patterns/articulation.md#ap-034)（严格模式下为 `Error`，宽松模式下为 `Warning`）。在当前的编译器与 CLI 遍中，`@plan(...)` 尚未解析进 `has_plan_attribute`，因此 `AP-034` 会在每个 `Lifecycle.Hypothesis` cog 上触发（且 `parse_lifecycle` 会将解析出的置信度规范化为 `ConfidenceLevel.Medium`）。

**配套属性：** `@plan(target: "...", milestones: [...])`（在接入 `has_plan_attribute` 之前仅作为文档约定）。

**成熟路径：** 随着 cog 演进成熟，转换至：

- `Conditional(...)`（一旦在显式假设下完成证明），
- `Theorem(...)`（一旦完成无条件证明并具备完整 CVE 闭包），或
- `Retracted(...)`（若该假设被放弃或被证伪）。

**示例：**

```verum
@arch_module(lifecycle: Lifecycle.Hypothesis(ConfidenceLevel.Medium))
@plan(
    target:     "v0.5",
    milestones: ["spec drafted", "POC built", "verified", "shipped"],
)
module my_app.experimental.zk_proof;
```

### 4.7 `Interpretation(reason: Text)`——`[I]` {#4-7-interpretation-reason-text-i}

**适用时机：** 该 cog 已被写下，但全部三条 CVE 轴均缺失且没有成熟计划。*仅作过渡使用*。成熟的语料库中包含零个 `[I]` 条目——每一项 Interpretation 都必须在发布前成熟为更高状态或被移除。

在 `strict: true` 模式下（或在内核检查中设置了 `ctx.in_mature_corpus` 时——`phase_ats_v` 与 `verum audit --arch-corpus` 当前将 `in_mature_corpus` 保留为 `false`，因此在编译器/CLI 路径上仅 `strict: true` 会触发该检查），声明 `Lifecycle.Interpretation(...)` 会触发 [`AP-035 InterpretationInMatureCorpus`](../anti-patterns/articulation.md#ap-035)（`Error`），且 `lifecycle_is_mature_corpus_forbidden` 仅对 `Interpretation` 返回 `true`。

**成熟路径：** 证明（`→ [T]` / `[C]`）、附带计划降级（`→ [H]` + `@plan(...)`），或删除。

### 4.8 `Retracted(reason: Text, replacement: Maybe<Text>)`——`[✗]` {#4-8-retracted-reason-text-replacement-maybe}

**适用时机：** 该制品已被刻意撤回——被证伪、已弃用或移出范围。该记录会作为*反面示例*保留在审计编年史中。

从任何非撤回生命周期引用 `[✗]` cog 都会以 `Error` 严重级别触发 [`AP-033 RetractedCitationUse`](../anti-patterns/articulation.md#ap-033)，无论引用方 cog 的秩如何。（允许 `[✗]` cog 引用另一个 `[✗]` cog 以维持编年史关联。）

**示例：**

```verum
@arch_module(
    lifecycle: Lifecycle.Retracted(
        "weak primitive — deprecated by NIST SP 800-131A",
        Maybe.Some("my_app.crypto.aes256_gcm"),
    ),
)
module my_app.crypto.des_legacy;
```

*（注：`parse_lifecycle` 当前捕获第一个字符串参数作为 `reason`，并将 `replacement` 设为 `Maybe.None`。）*

### 4.9 `Obsolete(reason: Text, replacement: Maybe<Text>)`——*(遗留)* {#4-9-obsolete-reason-text-replacement-maybe-legacy}

**适用时机：** 已弃用并计划移除。严格程度低于 `[✗]` Retracted：该制品在调用方迁移期间仍可运行，且引用它不会触发 `AP-033`（但更高秩的 cog 引用秩 0 的 `Obsolete` cog 仍会触发 `AP-009 LifecycleRegression`）。

**替代指南。** 新代码对于显式撤回应优先使用 `Lifecycle.Retracted(reason, Maybe.Some(replacement))`，对于 `[D]` 边界模块应使用 `Lifecycle.Definition`。

## 5. 编译期检查汇总 {#5-compile-time-checks-summary}

架构类型检查器在 `verum_kernel::arch_anti_pattern` 与 `verum_kernel::arch_parse` 中强制执行以下与 Lifecycle 相关的检查：

| 检查项 | 编码 / 错误 | 触发时机 |
|--------|-------------|----------|
| 引用方 cog 的秩严格高于被引用方 cog | [`AP-009 LifecycleRegression`](../anti-patterns/classical.md#ap-009)（`ATS-V-AP-009`） | 直接引用 |
| 传递链（`depth ≥ 2`）到达较低秩 cog | [`AP-024 TransitiveLifecycleRegression`](../anti-patterns/articulation.md#ap-024)（`ATS-V-AP-024`） | 传递同级遍历 |
| `Lifecycle.Theorem(...)` 缺少完整 CVE 闭包（或 `strict: true` 缺失 CVE 轴） | [`AP-010 CveIncomplete`](../anti-patterns/classical.md#ap-010)（`ATS-V-AP-010`）/ `ArchParseError.MissingRequired` | 声明 / 架构检查 |
| 活跃 cog 引用 `[✗]` `Retracted` cog | [`AP-033 RetractedCitationUse`](../anti-patterns/articulation.md#ap-033)（`ATS-V-AP-033`） | 直接引用 |
| 不带 `has_plan_attribute` 的 `[H]` `Hypothesis` | [`AP-034 HypothesisWithoutMaturationPlan`](../anti-patterns/articulation.md#ap-034)（`ATS-V-AP-034`） | 声明位置（`@plan` 尚未接入，因此当前会在所有 `Hypothesis` cog 上触发） |
| `strict: true`（或内核 `in_mature_corpus`）中的 `[I]` `Interpretation` | [`AP-035 InterpretationInMatureCorpus`](../anti-patterns/articulation.md#ap-035)（`ATS-V-AP-035`） | 声明位置（编译器/CLI 中为 `strict: true`） |
| 严格模式下缺少 `declarations.substrate` 的 `[T]` `Theorem` | [`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038)（`ATS-V-AP-038`） | 声明位置 |
| 非 CHL 基础下缺少 `declarations.anchoring` 的 `[T]` `Theorem` | [`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039)（`ATS-V-AP-039`） | 声明位置 |

以上所有检查均在编译期或审计期静态运行，零运行时开销。

## 6. 审计期枚举 {#6-audit-time-enumeration}

`verum audit --arch-corpus` 遍历每个带注解的 cog，在整个语料库上运行全部 46 项反模式检查，打印逐 cog 汇总表，并写出 `target/audit-reports/arch-corpus.json`（记录每个 cog 的 `lifecycle_tag`、`foundation`、`stratum`、`mount_count` 与 `violations`）：

```text
$ verum audit --arch-corpus

ATS-V whole-corpus cross-cog architectural analysis
─────────────────────────────────────────────────────
  N annotated cogs walked; 0 cross-cog violations.

  Cog                                       Foundation      Stratum   Mounts   Violations
  ────────────────────────────────────────  ──────────────  ────────  ───────  ──────────
  my_app.crypto.poly1305                    zfc_two_inacc   l_fnd     2        0
  my_app.config.types                       zfc_two_inacc   l_fnd     1        0
  ...

✓ ATS-V whole-corpus analysis: 0 anti-pattern violations across N cogs.

Report: target/audit-reports/arch-corpus.json
```

传入 `--format json` 可直接向标准输出打印结构化 JSON 负载，以便下游归档或执行生命周期分布查询。

## 7. 编程接口访问 {#7-programmatic-access}

两侧均暴露由 [`cross-side-pin`](../cross-side-pin.md) 锚定的对齐纯数据访问器：

**Verum 侧（`core.architecture.types`）：**

- `lifecycle_tag(lc: Lifecycle) -> Text` —— 单词标签（`"theorem"`、`"definition"`、`"conditional"`、`"postulate"`、`"plan"`、`"hypothesis"`、`"interpretation"`、`"retracted"`、`"obsolete"`）。
- `lifecycle_cve_glyph(lc: Lifecycle) -> Text` —— 规范符号（`"T"`、`"D"`、`"C"`、`"P"`、`"Plan"`、`"H"`、`"I"`、`"✗"`、`"O"`）。
- `lifecycle_rank(lc: Lifecycle) -> Int` —— 供 `AP-009` 与 `AP-024` 使用的整数秩 `0..=6`。
- `lifecycle_is_mature_corpus_forbidden(lc: Lifecycle) -> Bool` —— 当且仅当为 `Interpretation(_)` 时返回 `true`。

**内核侧（`verum_kernel::arch::Lifecycle`）：**

- `lifecycle.meta() -> LifecycleMeta` —— 单一真源，返回 `{ tag, cve_glyph, rank }`。
- `lifecycle.tag()`、`lifecycle.cve_glyph()`、`lifecycle.rank()` 与 `lifecycle.is_mature_corpus_forbidden()` —— 对 `meta()` 的投影访问。

## 8. 交叉引用 {#8-cross-references}

- [CVE 概览](../cve/overview.md) —— 通用正确性框架。
- [CVE——七个规范符号](../cve/seven-symbols.md) —— 符号参考。
- [CVE——七层结构](../cve/seven-layers.md) —— Lifecycle 在 CVE 分层应用中所处的位置。
- [Shape](./shape.md) —— Lifecycle 作为其中字段之一的聚合载体。
- [反模式 AP-009 LifecycleRegression](../anti-patterns/classical.md#ap-009)
- [反模式 AP-010 CveIncomplete](../anti-patterns/classical.md#ap-010)
- [反模式 AP-024 TransitiveLifecycleRegression](../anti-patterns/articulation.md#ap-024)
- [反模式 AP-033 RetractedCitationUse](../anti-patterns/articulation.md#ap-033)
- [反模式 AP-034 HypothesisWithoutMaturationPlan](../anti-patterns/articulation.md#ap-034)
- [反模式 AP-035 InterpretationInMatureCorpus](../anti-patterns/articulation.md#ap-035)
