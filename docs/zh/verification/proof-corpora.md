---
sidebar_position: 8
title: 证明语料库
description: "大规模证明语料库在 Verum 上的组织方式——布局、分层、状态追踪与发布门禁 CI。"
locale: "zh"
canonicalId: "verification/proof-corpora"
canonicalSha256: "3fa32dfc968163ba"
slug: "/zh/docs/verification/proof-corpora"
---

# 证明语料库 {#proof-corpora}

Verum 的验证基础设施——分层的 `@verify(...)` 分派、
`@framework(name, "citation")` 公理归属标注、LCF 风格的
`verum_kernel`、`verum audit --framework-axioms`、
`verum audit --proof-honesty` 以及 `verum check-proof`——旨在支持**任何**大规模证明语料库。

本页介绍 Verum 上的证明语料库是什么样子：它的 cog 布局、
按信任度对定理进行分层的方式、CI 强制执行的审计清单，
以及让每一条可信假设和证明证书都保持可重放的发布工作流。

## 快速开始 {#quick-start}

运行一个包含基础引理与推导定理的最小分层语料库文件，对两者进行联合验证：

```verum
/// Stratified corpus building block: a base lemma reused by a higher-layer corollary.
lemma nonneg_add_one(n: Int)
    requires n >= 0 && n < 1_000_000
    ensures n + 1 >= 1
{
    proof by auto
}

theorem nonneg_add_two(n: Int)
    requires n >= 0 && n < 1_000_000
    ensures n + 2 >= 2
{
    proof by auto
}

fn main() {
    let v = 10;
    assert(v + 2 >= 2);
    print(f"proof-corpora layered lemma ok: {v} + 2 = {v + 2}");
}
```

## 什么是证明语料库 {#what-a-proof-corpus-is}

证明语料库是一个外部项目——Verum 包注册表中的一个 cog——它：

1. 声明一组跨越特定数学或科学主题的 `theorem`、`lemma`、`corollary` 与 `axiom` 项。
2. 通过 `@framework(name, …)` 标签对其声明进行分层，
   以便通过 `verum audit --framework-axioms` 枚举可信边界，
   并通过 `verum audit --framework-conflicts` 检查相互一致性。
3. 为发布门禁定理选用 `@verify(certified)` 策略，
   为内部引理选用较低策略（`fast` / `static` / `formal` / `proof` / `thorough`）。
4. 通过可信内核（`verum check-proof`）重放原生证明证书（`verum-native/1`、`.vproof`），
   使每一条被接纳的假设及其源码对应关系保持显式。

语料库不是标准库（stdlib）扩展——它是 Verum 的*使用方*。
Verum 的标准库提供基础原语（`core.math`、`core.theory_interop`、
`core.proof.tactics`、`core.verify`）；语料库则将它们组装成
特定学科的定理库。

## 典型布局 {#typical-layout}

Verum 证明语料库是一个带有额外组织约定的普通 cog：

- 包含研究配置清单的 `Verum.toml`
  （超时设置、`[verify]` 默认值与命名配置档案、允许的框架公理集）；
- 拆分为分层子目录的 `src/`，从基础层逐步过渡到更高层次的内容。
  物理与范畴论语料库使用的典型层级名称包括：
    - **foundations** —— 语料库的原子类型、不变量与平衡方程；
    - **combinatorial** —— 为分析层提供支撑的枚举或有限结构内容；
    - **analytical** —— 指数、渐近性质与收敛性（Banach 或更强结论）；
    - **statistical** —— 熵、度量与信息论内容；
    - **categorical** —— Grothendieck 景、凝聚模态、∞-拓扑斯闭包（框架条件相关）；
    - **hott** —— Lawvere 不动点式自指、路径值定理、HoTT 特有的恒等推理；
    - **core_theorems** —— 语料库围绕其组织的顶层结果；
    - **fundamental_closures** —— 下游使用方所引用的、受发布门禁约束的核心定理；
- 包含回归测试、数值参考交叉检查以及验证篡改结论会被拒绝的负对照测试的 `tests/` 目录树；
- 存放由 `verum check-proof` 检查的原生 `.vproof` 证书的 `certificates/` 目录树
  （以及由 `verum export --to typed-ir` 或 `verum export --to owl2-fs` 生成的类型化 IR 或 OWL 2 本体导出文件）；
- 由 `verum audit` 与 `verum verify --ladder --ladder-format json` 生成的机器审计报告。

任何遵循此布局的语料库均可适用下文所述的发布门禁 CI 流程。

## 分层 {#stratification}

混合了严谨核心内容与框架条件内容（framework-conditional）的语料库
将定理划分为四个层级：

| 层级 | 说明 |
|------|------|
| **严谨核心（Rigorous core）** | 可在 Verum 的依值 / 精化 / 立方类型论中从第一性原理证明。这是最高严谨度层级；定理本身不带 `@framework` 标签。 |
| **框架条件（Framework-conditional）** | 依赖于来自外部数学框架的假设性结论（例如 Lurie HTT、Schreiber DCCT、Connes 重构、Petz 分类、Arnold–Mather 突变论、Baez–Dolan 相干性）。每一项此类依赖都通过 `@framework(name, "citation")` 声明。 |
| **分层 / 解释性（Stratified / interpretive）** | 混合严谨度内容——部分严谨、部分属于解释性论述；与认证核心明确分离。 |
| **杂项（Miscellaneous）** | 历史注记、推论以及定义展开。 |

`@framework` 标记使这些层级可由机器检查：
`verum audit --framework-axioms` 会枚举语料库中每一条框架条件声明及其引文，而
`verum audit --framework-conflicts` 会拒绝互不兼容的基础组合（例如将 UIP 与单价公理配对使用）。

## 为何每项 Verum 特性对语料库都至关重要 {#why-every-verum-feature-matters-for-a-corpus}

| Verum 特性 | 语料库使用场景 |
|------------|----------------|
| **精化类型（Refinement types）** | `type FiniteDim is Dimension { self == 7 };` 在类型层面固定域约束——验证引擎在每个调用点消解兼容性义务，无需运行时检查。 |
| **依值 Σ / Π 类型** | 长度索引数组（例如 Kraus 算子数组）；用于塔式构造的 Π 类型；用于谱三元组数据的 Σ 类型。 |
| **立方同伦类型论（Cubical HoTT）** | 路径值定理（`Path<A>(ρ*, φ(ρ*))` 是计算性的而非公理性的）。难题元论证（Gödel-Lawvere 正性）需要路径类型。 |
| **`@framework(...)`** | 来自 Lurie / Schreiber / Connes / Petz / Arnold–Mather / Baez–Dolan 的每条引文都是一个带类型的属性。`verum audit --framework-axioms` 会枚举精确集合。 |
| **`verum verify`** | 通过验证能力路由器消解精化与 `ensures` 义务，并在 13 级策略阶梯上评估 `@verify(...)` 注解（`--ladder`）。当某一步失败时，诊断信息会自动呈现反例。 |
| **`verum check-proof`** | 通过 `verum_kernel` 重放封闭的 `.vproof` 证书，包括宇宙提升元检查（`--meta-mode`）。 |
| **`verum export`** | 输出带版本的类型化 IR（`--to typed-ir`）以及 OWL 2 函数语法本体（`--to owl2-fs`）。在启用精确的保陈述证明翻译之前，外部证明目标（`coq`、`lean`、`dedukti`、`agda`、`metamath`）会被拒绝；请参阅 **[证明导出](./proof-export.md)**。 |
| **`verum audit`** | 发布门禁审计器。枚举框架公理（`--framework-axioms`）、检测基础冲突（`--framework-conflicts`）、检查语法级证明体形态（`--proof-honesty`）以及检查 `@verify(...)` 阶梯单调性（`--verify-ladder`）。 |

## 状态追踪 {#status-tracking}

语料库直接依据机器可读的 CLI 输出追踪定理状态，而不是维护手工表格：

- `verum audit --framework-axioms --format json` —— 每一项 `@framework` 依赖及引文；
- `verum audit --proof-honesty --format json` —— 每一条顶层 `axiom`、`theorem`、`lemma` 与 `corollary` 的语法分类（含解析与源码诊断信息）；
- `verum verify --ladder --ladder-format json` —— 贯穿验证阶梯的逐声明 `@verify(strategy)` 分派裁决。

语料库 CI 脚本将这些 JSON 报告与已提交的基线进行比对，因此任何退化——例如严谨核心定理降级为更粗粒度的 `@verify(...)` 策略、悄然引入新的 `@framework` 依赖，或出现意料之外的 `axiom` 或 `admit`——都会使构建明确失败。

## 发布门禁 CI 集成 {#release-gate-ci-integration}

Verum 上证明语料库的典型 CI 流水线运行四个门禁：

1. **解析 + 类型检查** —— `verum check`。遇到任何解析或类型错误即失败。
2. **完整验证** —— `verum verify --mode proof`（配合
   `verum verify --ladder --ladder-format json` 强制执行每个声明所标注的 `@verify(...)` 策略）。
   遇到任何未证明义务或验证失败即终止。
3. **框架公理与冲突审计** ——
   `verum audit --framework-axioms --format json` 与 `verum audit --framework-conflicts`。
   将输出与已提交的基线对比；若可信公理集合发生漂移或引入了互不兼容的基础对，则 CI 失败。
4. **证明诚实性清单 + 证书重放** ——
   通过 `verum audit --proof-honesty --format json` 标出缺失的证明体、未证接纳或空洞契约，
   并配合对语料库已提交 `.vproof` 证书的 `verum check-proof` 重放，以及确认篡改结论会被拒绝的负对照测试。

大型语料库可以启用逐定理闭包哈希缓存（`verum verify --closure-cache`）或共享分布式验证缓存（`verum verify --distributed-cache <URL>`），在各次 CI 运行之间复用已验证结果。

## 发布与复检 {#publication-and-re-check}

一个语料库以三种产物的形式发布：

1. **Verum 源码**（cog 本身）。任何拥有 Verum 工具链的人都可以重新运行
   `verum check` 和 `verum verify`，并复现完全相同的验证裁决。
2. **原生证明证书**（`certificates/` 目录树中的 `.vproof` / `verum-native/1` 产物）。
   审阅者可以通过 `verum check-proof`（包括 `--meta-mode`）重放这些证书，
   并对配套的 `typed-ir` 或 `owl2-fs` 导出进行交叉检查。
3. **审计报告**（来自 `verum audit --framework-axioms --format json` 和
   `verum audit --proof-honesty --format json`）。任何阅读者都能一目了然地看到完整的可信边界与声明清单。

三者结合，使每一条结论都能跨 Verum 验证管线、可信内核检查器以及可供人工审阅的公理清单接受检验。

## 提升进展：`axiom` → `theorem` {#promotion-progress-axiom-theorem}

`verum audit --proof-honesty` 提供一份**纯语法级（syntax-only）**清单
（`schema_version: 3`、`evidence: "syntax-only"`、`kernel_replayed: false`），
将每一条顶层 `axiom`、`theorem`、`lemma` 与 `corollary` 归类为九种类别之一
（`axiom-placeholder`、`theorem-admitted`、`theorem-vacuous`、
`theorem-no-proof-body`、`theorem-trivial-true`、`theorem-axiom-only`、
`theorem-single-application`、`theorem-single-step`、`theorem-multi-step`），
并以纯文本或 JSON（`--format json`）输出至标准输出。由于它只检查语法而不重放证书，
请将其用于组织审阅工作，而非作为证明权威。

将假设性的 `axiom` 提升为真正的 `theorem` 需要满足以下四项要求：

1. **完整陈述数学命题** —— 保留其量词、作用域与显式假设，
   而不是将其坍缩为空洞的 `ensures true` 或布尔访问器检查。
2. **定义形式载体与关系** —— 将定理中的项连接到 `core.math.*` 下发布的接口
   （或语料库自身的基础模块），并建立真实的不变量。
3. **为该精确陈述构造经检查的证明项** —— 在定理签名中保持每一条剩余前提可见，
   并在不引入静默接纳（admit）的前提下消解证明。
4. **通过证书重放与负对照进行验证** —— 通过内核重放证明证书，
   并确认实质性修改结论或削弱前提后会被拒绝。

关于审计遍历器、全部九种分类、v3 JSON 模式以及语法清单与证书重放之间的边界，
请参阅 **[证明诚实性审计](./proof-honesty.md)**。

## 另请参阅 {#see-also}

- **[可信内核](./trusted-kernel.md)** —— 语料库中每份证书都要通过的 LCF 核心。
- **[框架公理](./framework-axioms.md)** —— `@framework(name, "citation")` 如何显式化分层结构。
- **[证明导出](./proof-export.md)** —— 受接纳的导出目标、原生证书格式以及外部证明导出的前提条件。
- **[证明诚实性审计](./proof-honesty.md)** —— `verum audit --proof-honesty` 遍历器、九类分类法以及 `axiom` → `theorem` 提升规范。
- **[CLI 工作流](./cli-workflow.md)** —— `verum audit`、`verum verify`、`verum check-proof` 与 `verum export` 命令参考。
