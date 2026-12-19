---
sidebar_position: 8
title: 证明语料库
description: "大规模证明语料库在 Verum 上的组织方式——布局、分层、状态追踪与发布门禁 CI。"
locale: "zh"
canonicalId: "verification/proof-corpora"
canonicalSha256: "a11516a24f50859d"
slug: "/zh/docs/verification/proof-corpora"
---

# 证明语料库 {#proof-corpora}

Verum 的验证基础设施——分层的 `@verify(...)` 分派、
`@framework(name, "citation")` 公理归属标注、LCF 风格的
`verum_kernel`、`verum audit --framework-axioms`，以及
`verum export --to {dedukti, coq, lean, metamath}`——旨在支持**任何**大规模证明语料库。

本页介绍 Verum 上的证明语料库是什么样子：它的 cog 布局、
按信任度对定理进行分层的方式、CI 门禁强制执行的状态追踪映射，
以及将语料库转化为可跨工具验证产物的发布工作流。

## 什么是证明语料库 {#what-a-proof-corpus-is}

证明语料库是一个外部项目——Verum 包注册表中的一个 cog——它：

1. 声明一组跨越特定数学或科学主题的定理、引理与推论。
2. 通过 `@framework(name, …)` 标签对其定理进行分层，
   以便通过 `verum audit --framework-axioms` 枚举可信边界。
3. 为发布门禁定理选用 `@verify(certified)` 策略，
   为内部引理选用较低策略（Fast / Static / Formal / Thorough）。
4. 生成经内核回放的证书，并与至少一个外部证明助手
   （Lean / Coq / Dedukti / Metamath）进行交叉检查。

语料库不是标准库（stdlib）扩展——它是 Verum 的*使用方*。
Verum 的标准库提供基础原语（`core.math`、`core.theory_interop`、
`core.proof.tactics`、`core.verify`）；语料库则将它们组装成
特定学科的定理库。

## 典型布局 {#typical-layout}

Verum 证明语料库是一个带有额外组织约定的普通 cog：

- 包含研究配置清单的 `verum.toml`
  （超时设置、`@verify` 默认值、允许的框架公理集）；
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
- 包含回归测试与数值参考交叉检查的 `tests/` 目录树；
- 包含 `coq/`、`lean/`、`dedukti/` 和 `metamath/` 子目录的 `certificates/` 目录树，
  由 `verum export --to {coq, lean, dedukti, metamath}` 填充；
- 自动重新生成的状态映射表 `theorem_index.md` ——
  记录每条定理及其严谨度标签和框架公理依赖。

任何遵循此布局的语料库均可适用下文所述的发布门禁 CI 流程。

## 分层 {#stratification}

混合了严谨核心内容与框架条件内容（framework-conditional）的语料库
将定理划分为四个层级：

| 层级 | 说明 |
|------|------|
| **严谨核心（Rigorous core）** | 可在 Verum 的依值 / 精化 / 立方类型论中从第一性原理证明。这是最高严谨度层级；定理本身不带 `@framework` 标签。 |
| **框架条件（Framework-conditional）** | 依赖于来自外部数学框架的假设性结论（例如 Lurie HTT、Schreiber DCCT、Connes 重构、Petz 分类、Arnold–Mather 突变论、Baez–Dolan 相干性）。每一项此类依赖都通过 `@framework(name, "citation")` 声明。 |
| **分层 / 解释性（Stratified / interpretive）** | 混合严谨度内容——部分严谨、部分属于解释性论述；留待后续形式化。 |
| **杂项（Miscellaneous）** | 历史注记、推论以及定义展开。 |

`@framework` 标记使这些层级可由机器检查：
`verum audit --framework-axioms` 会枚举语料库中每一条框架条件定理及其引文。

## 为何每项 Verum 特性对语料库都至关重要 {#why-every-verum-feature-matters-for-a-corpus}

| Verum 特性 | 语料库使用场景 |
|------------|----------------|
| **精化类型（Refinement types）** | `type FiniteDim is Dimension { self == 7 };` 在类型层面固定域约束——SMT 在每个调用点消除兼容性义务，无需运行时检查。 |
| **依值 Σ / Π 类型** | 长度索引数组（例如 Kraus 算子数组）；用于塔式构造的 Π 类型；用于谱三元组数据的 Σ 类型。 |
| **立方同伦类型论（Cubical HoTT）** | 路径值定理（`Path<A>(ρ*, φ(ρ*))` 是计算性的而非公理性的）。难题元论证（Gödel-Lawvere 正性）需要路径类型。 |
| **`@framework(...)`** | 来自 Lurie / Schreiber / Connes / Petz / Arnold–Mather / Baez–Dolan 的每条引文都是一个带类型的属性。`verum audit --framework-axioms` 会枚举精确集合。 |
| **`verum verify`** | 通过 SMT 能力路由器消解精化与 `ensures` 义务。当某一步失败时，诊断信息会自动呈现反例。 |
| **`verum export`** | 生成 Lean / Coq / Dedukti / Metamath 证书，并将每个框架公理标记以内联注释形式保留——外部审阅者可以在自己的公理体系下重放证明。 |
| **`verum audit`** | 发布门禁审计器。列出从语料库公共 API 可达的任何定理所使用的完整框架公理集合。 |

## 状态追踪 {#status-tracking}

位于 `docs/theorem_index.md` 的机械化状态映射表（目前尚未生成——该文件尚不存在）
由基于 `verum audit` 的脚本自动重新生成，为每条定理追踪以下信息：

- 严谨度层级（上述四个层级之一）；
- `@framework` 依赖（如有）；
- 该定理在何种验证策略下闭合
  （`fast` / `static` / `formal` / `thorough` / `certified`）；
- 各目标证明器的导出状态。

如果任何*严谨核心*定理退化为 `@verify(fast)` 或更低策略，
发布门禁 CI 会使构建失败；当*框架条件*定理丢失某个框架标签
（表明证明意外依赖了声明框架之外的内容）时，CI 会发出警告。

## 发布门禁 CI 集成 {#release-gate-ci-integration}

Verum 上证明语料库的典型 CI 流水线运行四个门禁：

1. **解析 + 类型检查** —— `verum check --strict`。遇到任何类型错误即失败。
2. **完整验证** —— `verum verify --mode proof --strategy certified`。
   遇到任何未证明义务或内核回放不匹配即失败。
3. **框架公理审计** —— `verum audit --framework-axioms --format json`。
   将输出与已提交的基线对比；若公理集合悄然发生漂移，则 CI 失败。
4. **跨工具导出往返** —— `verum export --to lean`，随后对导出文件调用 `lean`。
   每周在专用矩阵上运行；报告失败但不阻塞主流程。

对于最多约 300 条定理的语料库，在标准 GitHub Actions 运行器上
整个序列可在 30 分钟内完成；更大的语料库需要分布式验证缓存
（`--distributed-cache`）以控制在 1 小时的 CI 预算内。

## 发布与复检 {#publication-and-re-check}

一个语料库以三种产物的形式发布：

1. **Verum 源码**（cog 本身）。任何拥有 Verum 工具链的人
   都可以重新运行验证，并期望得到相同的 `sat/unsat/verified` 判定结果。
2. **导出的证书**（`certificates/` 目录树）。任何拥有目标证明器内核的人
   都可以在不运行 Verum 的情况下重新检查陈述集合。
3. **审计报告**（来自 `verum audit --framework-axioms --format json`）。
   任何阅读者都能一目了然地看到完整的可信边界。

三者结合，使语料库的声明可以在三个独立层面上接受检验：
Verum 内核、各目标证明器内核，以及可供人工审阅的公理枚举。

## 提升进展：`@axiom` → `@theorem` {#promotion-progress-axiom-theorem}

衡量语料库的核心指标是其中有多少属于带有经内核复检的结构化证明体的
*诚实 @theorem*，又有多少仍停留在 `() -> Bool ensures true` 占位符阶段。
`verum audit --proof-honesty` 将每条公开定理 / 公理归类为五种类别之一，
并将逐行统计与按谱系汇总的结果输出到 `audit-reports/proof-honesty.json`。

将同义反复式 `@axiom` 转化为带见证参数的 `@theorem` 的提升模式如下：

1. **找到该公理所讨论的自然载体协议** ——
   verum-msfs-corpus 在 `&LAbsCandidate`、`&DualLAbsCandidate`、
   `&DiakrisisPrimitive`、`&SSMembership`、`&StrictInclusionWitness`
   和 `&OpenQuestion` 上实践了这一模式。
2. **强化公理签名**，使其接收 `(p: &Carrier) -> Bool
   [requires <prereq>] ensures p.<accessor>()`。
3. **将下游定理提升为**带有结构化证明体的 `@theorem`：
   `proof { apply <ax_n>(p); apply <ax_m>(p); }`。
   内核复检轨迹会在每个引用点追踪所引用的每一条公理。

有关审计遍历器、分类语义、JSON 模式以及 `core.math.*` 下发布的完整载体协议清单，
请参阅 **[证明诚实性审计](./proof-honesty.md)**。

## 另请参阅 {#see-also}

- **[可信内核](./trusted-kernel.md)** —— 语料库中每条定理都要通过的 LCF 核心。
- **[框架公理](./framework-axioms.md)** —— `@framework(name, "citation")` 如何显式化分层结构。
- **[证明导出](./proof-export.md)** —— 各目标平台的证书格式与往返验证。
- **[证明诚实性审计](./proof-honesty.md)** —— `verum audit --proof-honesty` 遍历器与用于 `@axiom` → `@theorem` 提升的 `core.math.*` 载体协议接口。
- **[CLI 工作流](./cli-workflow.md)** —— `verum audit`、`verum verify`、`verum export` 命令参考。
