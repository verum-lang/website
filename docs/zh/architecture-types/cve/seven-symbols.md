---
sidebar_position: 4
title: "CVE — 七个规范符号"
description: "对每一项 Verum 制品进行分类的七符号分类体系：[T] [D] [C] [P] [H] [I] [✗]。"
slug: "/zh/docs/architecture-types/cve/seven-symbols"
locale: "zh"
canonicalId: "architecture-types/cve/seven-symbols"
canonicalSha256: "138b2024c505d090"
---

# CVE — 七个规范符号 {#cve-seven-canonical-symbols}

## 文档 CVE 自应用 {#document-cve-declarations}

```verum
ShapeDeclarations {
    purpose: Some(Purpose {
        role: "canonical glyph-by-glyph specification of the seven-symbol status taxonomy",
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

`Lifecycle`：`[D]` 定义（七个符号在此处定义；下游各处使用这些定义）。跨侧锚点：`pin_lifecycle_seven_glyphs_canonical`。

每一项 Verum 制品都严格携带七种规范 CVE 状态之一，并以单字符符号的形式呈现。这些符号在审计报告、[`Lifecycle`](../primitives/lifecycle.md) ATS-V 原语以及 linter 和 LSP 发出的诊断信息中都起着核心支撑作用。

这七个符号覆盖了 [CVE 真值表](./seven-configurations.md) 中的*每一个*有效单元。表中未出现的配置并非遗漏，而是在实践中不可达（“可验证但非构造性”的主张并不稳定）。

## 1. 分类体系概览 {#1-the-taxonomy-at-a-glance}

| 符号 | 变体名称 | C | V | E | 一句话摘要 |
|------|----------|---|---|---|------------|
| `[T]` | 定理（Theorem） | ✓ | ✓ | ✓ | 完整闭包 — 已证明、可执行，最强主张。 |
| `[D]` | 定义（Definition） | ✓ | 平凡（trivial） | ✓ | 约定划定的边界；无需证明。 |
| `[C]` | 条件（Conditional） | 条件（cond.） | 条件（cond.） | 条件（cond.） | 在所列假设下得证。 |
| `[P]` | 公设（Postulate） | ✓ | 外部（external） | ✓ | 通过外部引用予以接受。 |
| `[H]` | 假设（Hypothesis） | 部分（partial） | 缺失（absent） | 缺失（absent） | 推想性质，附带演进计划。 |
| `[I]` | 解释（Interpretation） | 缺失（absent） | 缺失（absent） | 缺失（absent） | 仅作描述；过渡状态。 |
| `[✗]` | 已撤回（Retracted） | 不适用（n/a） | 不适用（n/a） | 不适用（n/a） | 已撤销；记录保留作为反面示例。 |

另有一个独立的第八种状态 — `Obsolete`（在代码中呈现为 `[O]`）— 是表示“已弃用，计划移除”的遗留 ATS-V 变体。它比 `[✗]` 已撤回（Retracted）*更宽松*：制品仍可运行，但预期将被替换。对于有意撤销的情形，新代码应优先使用 `[✗]`。

### 1.1. E（可执行性）的三重语义 {#three-senses-of-e}

CVE-E 轴消除了“可执行（executable）”在操作层面上的三种不同语义歧义 — 规范的消歧说明参见 [三轴 §3.0](./three-axes.md#three-senses)：

| 语义 | 含义 | 是否为 E 的规范语义？ |
|------|------|----------------------|
| **结构就绪（Structural readiness）** | 制品容许在合适环境中部署的工作表示 | ✓ — 这正是 E 轴的语义 |
| **当前执行（Current execution）** | 制品目前正在生产环境中运行 | 更强 — 刻画 L0 成熟度，而非 E 轴 |
| **事后编年史（Post-factum chronicle）** | 过往执行的累积历史记录 | §15 反脆弱编年史的素材，而非 E 轴 |

Verum 侧的 `ExecutabilitySense` 枚举（`core/architecture/types.vr:532`）暴露了全部三种语义；可靠性锚点 `executability_sense_canonical_unique`（`core/architecture/types.vr:1364`）强制要求有且仅有一种语义（`StructuralReadiness`）锚定 CVE-E。混淆这些语义属于语域冲突（register collision），并会产生静默的审计编年史缺陷（审计读作“可执行”，但制品却无法部署，反之亦然）。

七符号分类体系采用**结构就绪语义**下的 E：`[T]` 定理要求制品是可部署的，而不仅仅是“今天在运行”或“昨天运行过”。

## 2. Lifecycle 偏序集 {#2-the-lifecycle-poset}

这七个符号在“秩（rank）”下构成一个偏序集。[`AP-009 LifecycleRegression`](../anti-patterns/classical.md#ap-009) 反模式利用该序关系拒绝从高秩制品指向严格更低秩被引用制品的引用。

```text
  rank 6  [T] Theorem ─────────────────────────────────────┐
                                                            │
  rank 5  [D] Definition ── [C] Conditional ── (同级)      │
                                                            │
  rank 4  [P] Postulate                                    │
                                                            │
  rank 3  Plan (ATS-V 遗留 — 已承诺但尚未构建)             │
                                                            │
  rank 2  [H] Hypothesis                                   │
                                                            │
  rank 1  [I] Interpretation                               │
                                                            │
  rank 0  [✗] Retracted ── [O] Obsolete ── (同级)          │
                                                            │
   ↑ 高秩制品可以（MAY）引用高秩制品 ──────────────────────┘
   ↓ 高秩制品绝不可（MUST NOT）引用低秩制品
```

该偏序集并非全序 — `[D]` 与 `[C]` 同级（rank 5），`[✗]` 与 `[O]` 同级（rank 0）。该偏序关系在导入（import）、挂载（mount）及 `composes_with` 边上均保持不变。一个 `[T]` cog 引用 `[H]` cog 时，会在编译期产生一条 `LifecycleRegression` 诊断信息，包含引用方 cog 名称、被引用方 cog 名称以及秩差。

## 3. 逐符号规范 {#3-glyph-by-glyph-specification}

### 3.1 `[T]` 定理（Theorem）— 完整 CVE 闭包 {#3-1-t-theorem-full-cve-closure}

**变体：** `Lifecycle.Theorem(since)`

**CVE：** C ∧ V ∧ E — 三个轴均为正。

**构造子：** 显式、可计算、一等公民。
**校验：** 算法化、有界、可由内核校验。
**可执行：** 提取为可运行代码，无需运行时验证回退。

**适用场景：** 制品已获完整证明，证明经可信内核重新校验，且运行时行为与规范一致。这是 Verum 所能作出的最强主张。`Theorem` cog *可以*被任何其他生命周期引用，可提取至任意目标，并且是唯一适用于标注“安全关键（safety-critical）”的生命周期。

**示例：**

```verum
@arch_module(lifecycle: Lifecycle.Theorem("v1.0"))
@verify(certified)
module my_app.crypto.aead;

public fn encrypt(key: Key32, nonce: Nonce, plaintext: &Bytes)
    -> Bytes
    where ensures (decrypt(key, nonce, result) == Some(plaintext))
{ … }
```

`@verify(certified)` 修饰通过两个达成一致的求解器适配器消解后置条件，导出证明证书，并通过内核重新校验。`Lifecycle.Theorem("v1.0")` 注解在架构层钉住这一事实。

### 3.2 `[D]` 定义（Definition）— 约定边界 {#3-2-d-definition-boundary-by-fiat}

**变体：** `Lifecycle.Definition`

**CVE：** C ∧ trivial ∧ E — 构造子存在，校验为平凡（定义没有需要验证的内容），且在平凡意义下可执行（定义归约至其自身）。

**适用场景：** 制品确立一个*边界* — 例如类型声明、能力本体条目、基础常量。此处没有需要证明的定理；定义*本身就是*内容。

**示例：**

```verum
@arch_module(lifecycle: Lifecycle.Definition)
module my_app.config.types;

public type DatabaseUrl is Text { self.starts_with("postgres://") };
```

`DatabaseUrl` 定义了在此代码库中何为数据库 URL。关于定义本身没有需要证明的定理；产生 `DatabaseUrl` 的下游代码必须满足该精化约束，但该定义自身的 CVE 状态为 `[D]`。

### 3.3 `[C]` 条件（Conditional）— 在假设下得证 {#3-3-c-conditional-proven-under-hypotheses}

**变体：** `Lifecycle.Conditional(conditions: List<Text>)`

**CVE：** C ∧ V ∧ E — *相对于所列条件成立*。在条件之外，制品未定义；在条件之内，它等同于 `[T]` 定理。

**适用场景：** 证明依赖于制品自身并未消解的假设 — 通常是能力限制、环境不变量或外部可靠性声明。这些条件会逐字列出，以便下游审计员在调用点对其进行验证。

**示例：**

```verum
@arch_module(
    lifecycle: Lifecycle.Conditional([
        "host platform is POSIX-compliant",
        "fs.realpath returns a canonical path",
    ]),
)
@verify(formal)
module my_app.fs.canonical;

public fn canonicalise(path: &Text) -> Result<Text, Error>
    where ensures (result is Ok(c) => is_absolute(c) && no_dotdot(c))
{ … }
```

该函数的正确性以 `fs.realpath` 返回规范路径为前提条件 — 这是宿主操作系统向程序承担的属性。审计员在外部验证这些条件；制品本身的状态为 `[C]`。

### 3.4 `[P]` 公设（Postulate）— 通过引用接受 {#3-4-p-postulate-accepted-via-citation}

**变体：** `Lifecycle.Postulate(citation: Text)`

**CVE：** C ∧ external ∧ E — 构造子存在，校验委托给外部可信基，可执行。

**适用场景：** 制品在*没有*内部证明的情况下，凭外部引用的效力被接受：例如同行评审论文、公开发表的证明语料库、内核消解公理。引用是强制性的，且必须机器可读。

**示例：**

```verum
@arch_module(
    lifecycle: Lifecycle.Postulate(
        "verum_internal · core/proof/kernel_bridge · K-Univ-Ascent"
    ),
)
@framework(verum_internal_meta, "K-Universe-Ascent (kernel rule)")
module my_app.universe.bridge;
```

该 cog 声明其内容建立在内核的 `K-Universe-Ascent` 规则之上，而该规则本身已由可信基接受。审计会枚举每一个 `[P]`，并确认该引用存在于框架公理清单中。

### 3.5 `[H]` 假设（Hypothesis）— 带演进计划的推想 {#3-5-h-hypothesis-speculative-with-a-plan}

**变体：** `Lifecycle.Hypothesis(confidence: ConfidenceLevel)`

**CVE：** C-partial ∧ V-absent ∧ E-absent — 形式化表述可能已存在，但既无校验也无可执行形式。

**适用场景：** 该制品是团队押注的一项*赌注* — 已经形式化表述并带有置信度分级（`Low` / `Medium` / `High`），但尚未证明也未实现。`[H]` 制品必须（MUST）携带演进计划；没有计划的假设将会触发 [`AP-034 HypothesisWithoutMaturationPlan`](../anti-patterns/articulation.md#ap-034) 候选诊断。

**示例：**

```verum
@arch_module(lifecycle: Lifecycle.Hypothesis(ConfidenceLevel.Medium))
@plan(target: "v0.5", milestones: ["spec drafted", "POC built", "verified"])
module my_app.experimental.zk_proof;
```

该 cog 正在积极设计中。生产代码绝不可（MUST NOT）引用它；从 `[H]` 调用 `[T]` 属于 `AP-009 LifecycleRegression`。

### 3.6 `[I]` 解释（Interpretation）— 仅作描述 {#3-6-i-interpretation-descriptive-only}

**变体：** `Lifecycle.Interpretation(reason: Text)`

**CVE：** C-absent ∧ V-absent ∧ E-absent — 三个轴均不存在。制品*仅*以描述性散文形式存在。

**适用场景：** *过渡性质* — 制品已被写下，但尚未以任何更高状态重新表述。成熟语料库中绝不可（MUST）存在任何 `[I]` 条目。[`AP-035 InterpretationInMatureCorpus`](../anti-patterns/articulation.md#ap-035) 会标记在 `strict: true` 模式下声明的 cog 上的任何 `[I]` 注解；该诊断强制要求作者要么升级（带有计划的 `[H]`、带有条件的 `[C]` 或更高级别），要么移除该注解。

**其存在的意义：** 在早期架构探索阶段，某些制品会在任何 C/V/E 机制实现之前就被写下。将该状态命名为 `[I]` 而非“待办（todo）”，能够迫使团队要么显式地使其成熟，要么显式地将其撤回 — 不存在从 `[I]` 悄悄进入“生产环境”的路径。

### 3.7 `[✗]` 已撤回（Retracted）— 撤销 {#37-retracted--withdrawn}

**变体：** `Lifecycle.Retracted(reason: Text, replacement: Maybe<Text>)`

**CVE：** 不适用 — 制品已被撤销。

**适用场景：** 先前声明的制品已被反驳、弃用或替换。记录在审计编年史中保留为*反面示例*，但任何新代码都不得引用 `[✗]`。

`[✗]` 注解必须（MUST）携带：

1. `reason` — 为什么被撤回？（被反驳、被替换、作用域被移除等）
2. 可选的 `replacement` — 取代它的制品的规范名称（如有）。

引用 `[✗]` cog 会产生编译期错误（[`AP-033 RetractedCitationUse`](../anti-patterns/articulation.md#ap-033)）。

## 4. 遗留的 `Plan` 与 `Obsolete` 变体 {#4-the-legacy-plan-and-obsolete-variants}

为向后兼容，还存在另外两个 `Lifecycle` 变体：

- **`Plan(target_completion: Text)`** — 表示“已承诺但尚未实现”的 ATS-V 遗留变体。与 `[P]` 公设不同。新代码应当（SHOULD）优先使用带有 `@plan(...)` 属性的 `[H]` 假设，或带有桩实现的 `[D]` 定义。
- **`Obsolete(reason: Text, replacement: Maybe<Text>)`** — 表示“已弃用，计划移除”的遗留变体。与 `[✗]` 已撤回不同：制品仍可运行，但预期将被替换。历史制品保留该变体；新的弃用应当优先使用 `[✗]`。

七个规范符号是*主要*分类体系；遗留变体仅用于迁移，并将随时间推移并入这七个符号之中。

## 5. 各界面中的符号呈现 {#5-glyph-rendering-across-surfaces}

| 界面 | `[T]` 定理的呈现 |
|------|------------------|
| 源代码（Verum） | `Lifecycle.Theorem("v1.0")` |
| 诊断消息 | `[T]`（单个 ASCII 字母） |
| 审计 JSON 输出 | `"lifecycle_glyph": "T", "lifecycle_tag": "theorem"` |
| LSP 悬停提示 | `[T] theorem · since v1.0` |
| 内核规则引用 | `K-Theorem(v1.0)` |
| Coq 导出 | `Theorem … : … . Proof. … Qed.` |
| Lean 导出 | `theorem …` |

各版本的呈现方式保持稳定。符号本身是一个核心承载标记 — 每个目录条目都使用规范的单字母 ASCII 形式（`T` / `D` / `C` / `P` / `H` / `I` / `O` / `✗`），因此审计流水线会原样保留该符号。

## 6. 以编程方式访问 cog 的 CVE 符号 {#6-programmatic-access-to-a-cog-s-cve-glyph}

Verum 的 `verum_kernel.arch::Lifecycle` 暴露了一个 `cve_glyph()` 方法，以静态 `&str` 形式返回规范符号。消费审计报告的工具 — IDE、代码审查机器人、仪表盘 — 应当使用该方法，而不是从变体标签重新推导符号。

```verum
let lifecycle = shape.lifecycle;
print(f"status: {lifecycle.cve_glyph()} ({lifecycle.tag()})");
// status: T (theorem)
```

Verum 侧的表面镜像是 [`core.architecture.types.Lifecycle`](../primitives/lifecycle.md) 类型；`cve_glyph` 访问器通过相同的属性契约暴露。

## 7. 交叉引用 {#7-cross-references}

遵循 [三轴 §5](./three-axes.md#5-cross-references) 引入的约定，关系标记如下：

- *框架（frame）：* [三轴](./three-axes.md) — 正交的 C/V/E 轴，其配置生成了这七个符号。
- *框架（frame）：* [七种配置](./seven-configurations.md) — 每个符号背后的真值表语义。
- *精化（refinement）：* [七个层级](./seven-layers.md) — CVE 框架在对象 / 证明 / 方法 / 基础 / 形状 / 通信 / 框架七个层级上的分层应用。
- *精化（refinement）：* [表述卫生](./articulation-hygiene.md) — CVE-L6 对自应用的语域禁令。
- *操作化（operationalisation）：* [primitives/lifecycle](../primitives/lifecycle.md) — 承载这些符号的 ATS-V `Lifecycle` 原语。
- *操作化（operationalisation）：* [`AP-009 LifecycleRegression`](../anti-patterns/classical.md#ap-009) 与 [`AP-033 RetractedCitationUse`](../anti-patterns/articulation.md#ap-033) — 消费生命周期偏序关系的反模式。
