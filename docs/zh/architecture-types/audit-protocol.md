---
sidebar_position: 13
title: "审计协议 — 运行门控"
description: "如何运行、解读与归档架构审计门控。捆绑聚合器、逐门控语义以及双重判定表面。"
slug: "/zh/docs/architecture-types/audit-protocol"
locale: "zh"
canonicalId: "architecture-types/audit-protocol"
canonicalSha256: "86cd2fc7fb9e2bee"
---

# 审计协议 — 运行门控 {#audit-protocol-running-the-gates}

ATS-V 的编译期机制会产出诊断信息；而**审计协议（audit protocol）**则是将这些诊断转化为可供签署归档报告的运行期工作流。该协议围绕单一 CLI 表面（`verum audit ...`）展开，提供一组可组合为顶层**捆绑聚合器（bundle aggregator）**的门控。

本页记录：

1. 审计门控目录以及每个门控的验证内容。
2. 捆绑聚合器及其证据范围。
3. 如何阅读 JSON 输出、将其归档并集成至 CI。
4. 双重判定表面（面向开发者的摘要 + 面向审计员的详情）。

## 0. 通过已声明目的（Purpose）实现终止 {#purpose-termination}

朴素审计没有内置的终止准则：每次检查都可能揭示出进一步精化的空间，协议由此滑向无止境的打磨。依据 [CVE —— 通过已声明目的实现审计终止](./cve/overview.md#purpose-disclosure)，审计相对于每项工件的**已声明目的（declared purpose）**闭合——即为其构建的角色定位，并在 K/V/E 三轴上附带明确阈值。

Verum 侧的 `Shape.declarations.purpose: Maybe<Purpose>` 承载这一声明：

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    declarations: ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role: "payment.checkout fan-out router",
            k_min: CveThresholdK.FullWitness,
            v_min: CveThresholdV.TypecheckPlusTests,
            e_min: CveThresholdE.StructurallyReady,
        }),
        substrate: Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
        anchoring: Maybe.Some(FormalAnchoring.CurryHowardLawvere),
        e_sense: Maybe.Some(ExecutabilitySense.StructuralReadiness),
    },
)
module my_app.payment.checkout;
```

当每项工件的配置均满足其已声明阈值时，审计即告**完成**。针对未声明 `Purpose` 的 Shape 执行严格模式调用，属于标准的 [`AP-037 BoundlessAudit`](anti-patterns/articulation.md#ap-037) 语域冲突：审计缺乏终止准则，从而退化为无休止的挑剔。

**每轮审计的四个职能**（依据 [CVE —— 通过已声明目的实现审计终止](./cve/overview.md#purpose-disclosure)）：

1. **区分（Differentiating）** —— 确定工件在哪些轴上已闭合，在哪些轴上未闭合。
2. **目标导向（Goal-directing）** —— 将观测到的配置与已声明阈值进行比对。
3. **转译（Translating）** —— 将观测到的缺陷转化为三种操作之一：补全（Action A）、降级（Action B）、删除（Action C）。
4. **终止（Terminating）** —— 签发“审计完成”或“需要下一轮”的判定。

第四项职能正是区分审计与无休止挑剔的关键。没有显式的终止职能，前三项职能就会空转。

## 1. 审计门控目录 —— `verum audit` {#1-the-catalog-of-audit-gates}

`verum audit` 将每个门控暴露为一个标志（flag）。各门控标志通过互斥的 `if / else if` 链进行分发（每次调用仅运行一个门控；仅有 `--format`、`--backend`、`--strict`、`--docker`、`--no-coord`、`--details` 与 `--direct-only` 等修饰标志可与门控组合使用）。目录将所有门控划分为八个分区：

### 1.1 内核可靠性分区 {#1-1-kernel-soundness-band}

| 标志 | 验证内容 | 输出 |
|------|----------|--------|
| `--kernel-rules` | 可信基推理规则列表（每条规则一行，附引用） | stdout（`--format plain\|json`） |
| `--kernel-recheck` | 针对可信基重新检查项目中的每条定理 | stdout（`--format plain\|json`） |
| `--kernel-soundness` | 抽象规则清单、各后端覆盖率及 Lean / Coq 模式文件 | `kernel-soundness/`（多文件） |
| `--trust-extension-report` | 按消除 / 引用状态对每条内核规则进行分类的逐规则快照 | `trust-extension/report.json` |
| `--external-prover-replay` | 通过 Lake（Lean 4）、`coqc`（Coq/Rocq）与 Isabelle 驱动内核可靠性模式目录；支持 `--backend` 与 `--strict` | `external-prover-replay.json` |
| `--differential-lean-checker` | 在标准测试集上进行 Rust ↔ Lean `ReferenceChecker` 的逐证书一致性比对 | `differential-lean/{battery,agreement}.json` |
| `--kernel-v0-roster` | `kernel_v0` Verum 自举清单与文件系统的一致性 | `kernel-v0-roster.json` |
| `--kernel-intrinsics` | 内核内建（intrinsic）注册表 —— 每个 `kernel_*` 分发条目 | stdout（`--format plain\|json`） |
| `--kernel-discharged-axioms` | 内建证据清单；结构状态与零证明消除计数 | `kernel-discharged-axioms.json` |
| `--differential-kernel` | 三槽位内核一致性（`proof_checker`、`proof_checker_nbe`、`kernel_v0`） | `differential-kernel.json` |
| `--differential-kernel-fuzz` | 针对内核注册表的变异属性模糊测试器 | `differential-kernel-fuzz.json` |
| `--reflection-tower` | 已声明足迹与有限反射诊断，不含定理回放 | `reflection-tower.json` |
| `--codegen-attestation` | 逐遍代码生成内核消除状态（6 个代码生成遍） | `codegen-attestation.json` |

### 1.2 ATS-V（架构类型）分区 {#1-2-ats-v-architectural-types-band}

| 标志 | 验证内容 | 输出 |
|------|----------|--------|
| `--arch-discharges` | 46 模式反模式目录与 20 个 ATS-V 内核内建函数 | `arch-discharges.json` |
| `--arch-coverage` | 注解密度 + 缺失 Shape 报告 | `arch-coverage.json` |
| `--arch-corpus` | 带注解 cog 的逐生命周期清单 | `arch-corpus.json` |
| `--counterfactual` | 针对 Shape 的非破坏性场景测试集 | `counterfactual.json` |
| `--adjunctions` | 架构伴随检测（4 个标准伴随对） | `adjunctions.json` |
| `--yoneda` | 依据规范 §20.7 的米田（Yoneda）等价检查器 | `yoneda.json` |

### 1.3 框架公理与引用分区 {#1-3-framework-axiom-citation-band}

| 标志 | 验证内容 | 输出 |
|------|----------|--------|
| `--framework-axioms` | 引用清单 —— 每个 `@framework(name, "...")` 标记 | stdout（`--format plain\|json`） |
| `--framework-conflicts` | 检测其证明相互矛盾的引用对 | stdout（`--format plain\|json`） |
| `--framework-soundness` | 语料库侧引用元数据分类器；引用本身不认证证明 | stdout（`--format plain\|json`） |
| `--foundation-profiles` | 逐 cog 基础画像（ZFC / HoTT / Cubical / Cic / MLTT / Eff / Custom） | `foundation-profiles.json` |
| `--accessibility` | `@accessibility(λ)` Diakrisis Axi-4 标记枚举 | stdout（`--format plain\|json`） |
| `--soundness-iou` | 按类别划分的未解决规则，分别统计承认项、未验证引用、不支持操作与缺失模型判定 | `soundness-iou.json` |
| `--dependent-theorems <axiom>` | 面向下游定理影响的应用图（apply-graph）遍历器 | `dependent-theorems-<axiom>.json` |
| `--apply-graph` | 依赖解析，单独报告未验证的定理义务 | `apply-graph.json` |
| `--bridge-discharge` | 通过 `verum_kernel::dispatch_intrinsic` 对证明体 `apply kernel_*_strict(...)` 调用点进行回放 | `bridge-discharge.json` |
| `--bridge-admits` | 桥接标记承认项及其引用 IOU | stdout（`--format plain\|json`） |

### 1.4 卫生与一致性分区 {#1-4-hygiene-coherence-band}

| 标志 | 验证内容 | 输出 |
|------|----------|--------|
| `--hygiene` | 表达卫生检查：每个 self-X 均可分解为 `(Φ, κ, t)` | stdout（`--format plain\|json`） |
| `--hygiene-strict` | 遍历顶层自由函数，并拒绝未分解的原始 `self` 出现（`E_HYGIENE_UNFACTORED_SELF`） | stdout（`--format plain\|json`） |
| `--coord` | 逐 cog 的 MSFS 坐标枚举（Foundation × Stratum） | stdout（`--format plain\|json`） |
| `--coord-consistency` | 跨 cog MSFS 坐标一致性（被引用坐标上确界门控） | stdout（`--format plain\|json`） |
| `--no-coord` | 裸 `verum audit` 的修饰符，跳过默认的逐定理坐标审计 | 裸 `verum audit` 的修饰符 |
| `--coherent` | 操作一致性：α/ε 双向证书判定 | stdout（`--format plain\|json`） |
| `--epsilon` | ε 侧施行审计（Diakrisis 108.T 对偶性） | stdout（`--format plain\|json`） |
| `--proof-honesty` | 跨 9 个类别的语法级证明体分类（不进行证明回放）；与 `verum_verification::contract_honesty`（`ARH-001..004`）配合使用 | stdout（`--format plain\|json`） |

### 1.5 跨格式与导出分区 {#1-5-cross-format-export-band}

| 标志 | 验证内容 | 输出 |
|------|----------|--------|
| `--round-trip` | 108.T AC/OC 对偶性往返状态分类（`Decidable` / `SemiDecidable` / `Undecidable`） | stdout（`--format plain\|json`） |
| `--cross-format-roundtrip` | 由 `coqc` / `lean` 检查的逐定理 Coq（`.v`）与 Lean 4（`.lean`）导出（支持 `--docker`） | `cross-format-roundtrip/cross-format-roundtrip.json` |
| `--cross-format` | 覆盖所需外部后端（`Coq`、`Lean4`、`Dedukti`）的跨格式 CI 硬性门控 | stdout（`--format plain\|json`） |
| `--owl2-classify` | 语料库的 OWL 2 FS 本体分类图 | stdout（`--format plain\|json`） |

### 1.6 机械化与覆盖率分区 {#16-roadmap-coverage-band}

| 标志 | 验证内容 | 输出 |
|------|----------|--------|
| `--htt-roadmap` | Lurie 高阶拓扑斯理论（Higher Topos Theory）机械化覆盖率（`verum_kernel::mechanisation_roadmap`） | stdout（`--format plain\|json`） |
| `--ar-roadmap` | Adámek–Rosický（1994）局部可表现与可及范畴机械化覆盖率 | stdout（`--format plain\|json`） |
| `--manifest-coverage` | `Verum.toml` 清单字段接线状态（`load-bearing` / `partial` / `embedder-load-bearing` / `forward-looking`） | `manifest-coverage.json` |
| `--mls-coverage` | 多级安全（MLS）分类拓扑（已分类函数/参数、`@declassify` 边界、汇（sink）上下文） | `mls-coverage.json` |
| `--verify-ladder` | 逐 cog 验证策略阶梯枚举 | stdout（`--format plain\|json`） |
| `--ladder-monotonicity` | 验证阶梯上的 ν-序数单调性检查 | stdout（`--format plain\|json`） |

### 1.7 工具侧分区 {#1-7-tooling-side-band}

| 标志 | 验证内容 | 输出 |
|------|----------|--------|
| `--proof-term-library` | 标准证明项示例清单 | `proof-term-library.json` |
| `--signatures` | 跨格式往返溯源签名审计 | `signatures.json` |
| `--attribute-registry` | 编译器属性注册表导出（`name`、`category`、`doc`） | `attribute-registry.json`（配合 `--format json`） |
| `--stdlib-layers` | 内嵌标准库分层分类（`runtime` / `proof` / `meta`） | `stdlib-layers.{md,json}` |
| `--proof-archive` | 内嵌 VBC 证明归档定理回执与完整性审计 | `proof-archive.{md,json}` |
| `--docker` | `--cross-format-roundtrip` 的容器后端修饰符（在标准镜像中运行 `coqc` / `lean`） | `--cross-format-roundtrip` 的修饰符 |

### 1.8 聚合器 {#1-8-aggregator}

| 标志 | 验证内容 | 输出 |
|------|----------|--------|
| `--bundle` | 附带运行与可执行文件身份的门控执行诊断；不作聚合证明声明 | `bundle.json` |

即使输入未发生任何变化，绑定运行（run-bound）的回执也具有各自独立的调用身份。语义结果的确定性并不使两次执行成为同一次运行。

## 2. 捆绑聚合器 {#2-the-bundle-aggregator}

`verum audit --bundle` 编排已配置的审计门控，并在全新的运行 ID 与可执行文件哈希下记录其执行结果。它不会导入输入和调用均未绑定的旧版报告文件。`checks_passed` 报告已配置门控的执行情况；`l4_load_bearing` 为 `false`。捆绑包既不是证明证据，也不是对仓库中每条定理的隐式回放。关于精确运行的证明回执，请参阅[原生证明回放](../tooling/native-proof-replay.md)。

“成功”的含义因门控而异。依赖解析、元数据一致性、有限诊断采样以及证书回放分别回答不同的问题。一项门控的阳性结果并不能消除另一项门控中的未验证义务。`verum_kernel::verdict::VerificationVerdict::StructuralOnly` 在判定聚合期间保留了这一区分。

对于证明准入工作流，必须归档精确的源码陈述、其显式假设、繁饰（elaboration）回执以及原生证书结果。绿色通过的架构审计，或者生成的脚手架成功完成外部编译，均无法替代上述工件。

## 3. 逐门控语义 {#3-gate-by-gate-semantics}

### 3.1 `--arch-discharges` —— 目录门控 {#3-1-arch-discharges-the-catalog-gate}

调度全部 20 个 ATS-V 内核消除内建函数（8 个基础内建函数、4 个表层内建函数、4 个操作引擎内建函数与 4 个对抗性闭合内建函数），并枚举[46 模式目录](./anti-patterns/overview.md)中的所有 46 个条目（`AP-001`..`AP-046`）及其稳定 RFC 代码和文档 URL，写出至 `target/audit-reports/arch-discharges.json`。如果有任何列出的内建函数分发失败，该门控将以非零状态码退出。

逐 cog 的反模式检查在编译期间的 `phase_ats_v` 中运行，并在 `--arch-corpus` 下跨整个语料库运行。ATS-V **没有**抑制属性，也不存在全局抑制覆盖：有意的跨边界行为须通过类型化桥接或见证进行声明（请参阅[显式桥接与见证](./anti-patterns/overview.md#6-suppressions-and-exceptions)）。

### 3.2 `--counterfactual` —— 非破坏性场景测试集 {#3-2-counterfactual-non-destructive-scenario-battery}

反事实门控运行一个合成测试集，覆盖每一项标准 [`ArchProposition`](./mtac.md) 与 [11 项基线 `ArchMetric` 集合](./counterfactual.md)的笛卡尔积。测试集中的每一项都在问：

> *给定该 Shape，如果我们改变其中一项原语，该不变量是否依然成立？*

该 CLI 门控运行一组固定的 5 项锚定测试集，有意测试全部四种 `InvariantStatus` 结果（第 1 项为 `HoldsBoth`，第 2、3 项为 `HoldsNeither`，第 4 项为 `HoldsAltOnly`，第 5 项为 `HoldsBaseOnly`），当且仅当每一项均匹配其 `expected_status`（`pin_ok: true`）时通过（`load_bearing: true`）。

输出 JSON 携带每个测试集条目的观测与预期 `InvariantStatus`（四个分支：`HoldsBoth` / `HoldsBaseOnly` / `HoldsAltOnly` / `HoldsNeither`），以便审计员无需重新运行门控即可确认所有四个分支均保持活性。

### 3.3 `--differential-kernel` —— 三槽位内核一致性 {#3-3-differential-kernel-two-kernel-agreement}

通过**三槽位** `verum_kernel::kernel_registry::KernelRegistry::default()` 注册表运行标准证书测试集：

1. **`proof_checker`**（算法 A）—— 带有显式替换与 WHNF 的双向类型检查（`verum_proof::proof_checker`，在 `verum_kernel::proof_checker` 处重新导出），即 LCF 风格的可信基。
2. **`proof_checker_nbe`**（算法 B）—— 基于闭包与层索引回溯引用（level-indexed quote）的独立按求值规范化实现（`verum_proof::proof_checker_nbe`，在 `verum_kernel::proof_checker_nbe` 处重新导出）。
3. **`kernel_v0`**（槽位 C）—— 围绕算法 A 的自举元数据一致性包装器（`verum_kernel::kernel_registry::KernelV0Kernel`），用于检查证书接受状态以及清单洁净度、有界基础足迹与严格内建分发（并非独立的项检查实现）。

针对每份证书，门控发出 `verum_kernel::kernel_registry::AgreementVerdict`：

- `Unanimous`（JSON 标签 `"unanimous_accept"`）—— 所有已注册内核均接受该证书。
- `UnanimousReject`（JSON 标签 `"unanimous_reject"`）—— 所有已注册内核均拒绝（预期阴性对照）。
- `Disagreement`（JSON 标签 `"disagreement"`）—— 内核之间存在分歧，并列出 `accepting` 与 `rejecting` 内核名称（门控失败；表明存在检查器分歧缺陷）。
- `Incomplete`（JSON 标签 `"incomplete"`）—— 某个检查器未能在操作上完成，或运行的不同内核少于两个。

一致性仅针对所提供的证书。它并不意味着每条源码定理均已繁饰并受检，也不构成检查器自身可靠性的证明。任何分歧均会导致审计失败。

### 3.4 `--differential-kernel-fuzz` —— 变异属性模糊测试 {#3-4-differential-kernel-fuzz-mutation-property-fuzzing}

构建在 `--differential-kernel` 之上。从标准证书清单出发，应用一套包含 11 种变体的变异文法（宇宙提升、子项交换、绑定器重写、应用注入等），并将每个变异体送入所有内核运行。属性不变量要求：每个变异体在各内核间均须达成一致。任何分歧均视为内核缺陷。

该轮测试是有界的（默认 500 次迭代，使用确定性 xorshift64* 种子），因此分歧可在多次运行间稳定复现。

### 3.5 `--reflection-tower` —— 结构诊断 {#3-5-reflection-tower-structural-diagnostics}

检查模型的四个具名阶段：`Base`、`StableUnderUniverseAscent`、`BoundedByOneInaccessible` 与 `AbsoluteBoundaryEmpty`。其数据由已声明的规则足迹、有限见证样本及引用构成。

报告携带 `proof_status: "structural_only"` 与 `load_bearing: false`。正数的阶段数和样本数仍作为诊断信息提供；而两个证明消除计数均为零。该命令返回非零退出码，因为未对具名的数学义务执行任何证明回放。

比较已声明的基数指标并不能确立一致性界限；检查有限个宇宙指标也不能确立全称稳定性。完整字段契约请参阅[反射塔（Reflection tower）](../verification/reflection-tower.md)。

### 3.6 `--codegen-attestation` —— 逐遍消除状态 {#3-6-codegen-attestation-per-pass-discharge-status}

Verum 的代码生成流水线是一条遍（pass）链（VBC 降级、SSA 构建、寄存器分配、线性扫描寄存器分配、LLVM 发射、机器码发射）。每个遍都有一项公开发布的可靠性不变量（例如，“寄存器分配保持程序语义”）。codegen-attestation 门控按遍报告：

- `Discharged` —— 该不变量在 Verum 内部拥有公开发布的证明。
- `DischargedByFramework` —— 该不变量由已注册框架中引用的上游证明 `(lemma_path, framework, citation)` 解决。
- `AdmittedWithIou` —— 该不变量携带已命名但未解决的 IOU 获准，引用已发表的外部文献（CompCert、Vellvm、CompCertELF 等）并配有对应的 `core/verify/codegen_soundness/<tag>.vr` 声明。
- `NotYetAttested` —— 该不变量仅通过代码审查信任，未记录任何认证。

`verum_kernel::codegen_attestation::manifest()` 中的全部六个遍均携带 `AdmittedWithIou`，并附有文献引用及对应的 `.vr` 声明；随着各遍的模拟证明逐步机械化，各个条目可分别推进至 `DischargedByFramework` 或 `Discharged`。

### 3.7 `--framework-axioms` —— 引用清单 {#3-7-framework-axioms-citation-roster}

遍历公理、定理与引理上的每个 `@framework(name, "citation")` 标记；按框架分组；并输出结构化清单。这*就是*项目的外部信任边界。

阅读清单的审计员应当能够按引用准确枚举出项目证明可靠性所依赖的全部外部语料库。基础与引用不匹配会由 [`AP-023 FoundationForgery`](./anti-patterns/articulation.md#ap-023)（声明的基础与引用的 `@framework` 语料库矛盾）和 [`AP-026 FoundationContentMismatch`](./anti-patterns/articulation.md#ap-026)（代码体在没有桥接的情况下使用了外部基础中的构造）捕获，同时 `--coord-consistency` 会标记缺少 `@framework(...)` 引用的已验证定理。

### 3.8 `--kernel-soundness` —— 外部规则模型 {#3-8-kernel-soundness-external-rule-models}

在 `target/audit-reports/kernel-soundness/` 下输出规则模型文件。这些模型及其假设必须单独审查。外部证明助手接受某条生成的定义或公理化，并不证明它忠实地表示了 Verum 的实现或源码定理。该审计不同于公开的 `verum export` 命令，后者会拒绝不支持的外部定理导出。请参阅[证明导出](../verification/proof-export.md)。

## 4. JSON 模式 {#4-json-schema}

模式版本归属于各个独立的报告类型。消费者必须根据报告种类及其受支持的版本进行分发处理，而不能假定所有审计命令共享同一套模式。

| 报告 | 版本 | 证明权威字段 |
|---|---|---|
| `--proof-honesty` | `3` | 跨九个证明体类别的语法分类（`crates/verum_cli/src/commands/audit/proof_honesty.rs`）；不包含证明回放结果。规范诚实性（`ARH-001` 空的或默认 `true` 命题、`ARH-002` 空洞后置条件/重言式、`ARH-003` 复述前提 `ensures ⊆ requires`、`ARH-004` 矛盾前置条件）由 `crates/verum_verification/src/contract_honesty.rs` 独立强制执行，并采用深度有界遍历（`MAX_ANALYSIS_DEPTH = 256`）。 |
| `--kernel-discharged-axioms` | `3` | `proof_status`、`citation_count`、`discharge_count`、`evidence_breakdown`。 |
| `--kernel-soundness` | `2` | `backend_models` 统计抽象类型模式推导数量。`external_replay` 为 `not_run`。 |
| `--external-prover-replay` | `2` | `execution_passes`、`schema_elaboration_complete`、`axiom_dependencies` 与 `implementation_correspondence`。 |
| `--trust-extension-report` | `2` | 规则分类、未解决引用及原因。 |
| `--soundness-iou` | `3` | 每类未解决规则的独立总计与明细行。 |
| `--reflection-tower` | `4` | `proof_status`、`load_bearing`、`structurally_consistent`、正数诊断计数与独立的零消除计数。 |

`apply-graph` 报告为每条定理单独暴露 `dependencies_resolved`，与 `proof_status` 及 `unverified_theorems` 总数区分开来。未知模式需要显式适配器；切勿将缺失的证明状态静默解读为认证成功。

对于内建报告，`computed`、`cited` 与 `needs_structural_args` 描述证据来源。对于反射报告，`diagnostic_holds` 描述一项观测，而 `discharges: false` 则阐明其证明边界。请在仪表盘与归档中保留这些区分。

## 5. CI 集成 {#5-ci-integration}

典型的 CI 流水线会在每个 PR 及主分支顶端运行 `verum audit --bundle`：

```yaml
# .github/workflows/ats-v-audit.yml
name: ATS-V audit

on: [push, pull_request]

jobs:
  bundle:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - name: Install Verum CLI (workspace crate verum_cli)
        run: cargo install --path crates/verum_cli
      - run: verum audit --bundle
      - uses: actions/upload-artifact@v4
        with:
          name: audit-reports
          path: target/audit-reports/
```

值得确立的两项实践：

1. **在主分支上归档每一份 `bundle.json`。** 这些 `bundle.json` 文件构成了项目的*审计编年史*——一份按时间顺序排列的、记录每个修订版判定的档案。审计员审查的是编年史，而不仅仅是最新快照。
2. **在 PR 之间对比逐门控判定差异。** 一个将 `arch-discharges` 从 `ok` 翻转为 `violations` 的 PR，比违规的绝对数量更有信息量。CI 应当凸显增量变化。

## 6. 双重判定表面 {#6-the-dual-verdict-surface}

纯文本输出提供简明的开发者摘要；JSON 输出则保留面向审查与归档的详尽观测数据。两者都必须保留结果的适用范围。用户界面绝不能仅仅因为所有诊断标志均为阳性，就把 `structural_only` 渲染为“已验证”徽章。

## 7. “承重（load-bearing）”的含义 {#7-what-load-bearing-means}

请结合产出该结果的报告契约来解读 `load_bearing`。架构一致性检查并非对项目中每条定理的证明。一次成功的原生回放仅在其声明的假设下确立了特定的形式判定；源码一致性（source correspondence）则是源码级认证的另一个独立环节。

内建审计、反射审计与 apply-graph 审计均不携带其具名数学义务所需的证明项。它们的结构性观测依然有价值，但不能通过捆绑摘要、引用或对另一条不同陈述的成功检查来获得证明权威。

## 8. 活性锚定测试 —— 对审计自身的审计 {#8-liveness-pins-the-audit-s-audit}

一个自然的问题是：*“我如何知道审计门控不是在静默空过？”* Verum 的答案是**活性锚定测试（liveness pins）**——专为*触发门控失败*而设计的合成输入。每个门控至少附带一个活性锚定测试：

- `verum_kernel` 单元测试套件（`crates/verum_kernel/src/kernel_registry.rs`）在真实内核旁锚定了一个合成的 `AlwaysAcceptKernel`，因此 `KernelRegistry::verify_all` 中的任何静默接受回退都会导致 CI 失败（而 CLI `--differential-kernel` 门控运行的是包含三个真实槽位 `proof_checker`、`proof_checker_nbe` 与 `kernel_v0` 的 `KernelRegistry::default()`）。

这些阴性对照能够在已演练的用例中检出静默接受与失效的诊断。它们增强了测试证据，但并不构成检查器可靠性的证明，也不认证未经测试的语料库声明。

## 9. 对抗性诊断内建函数 {#9-adversarial-diagnostic-intrinsics}

内建注册表包含针对 ATS-V 声明式表面攻击模式的检查。其结果属于结构性诊断，而非对带注解公理声明的证明。攻击目录请参阅[对抗性威胁建模](./red-team.md)：

| 内建函数 | 模式 | 诊断目的 |
|---|---|---|
| `kernel_arch_capability_ontology_check`            | AT-1   | 每个 `Capability.CustomCapability(tag)` 必须先注册其 `tag`，才能通过 ATS-V 阶段。阻止伪造高权限能力的注入。 |
| `kernel_arch_theorem_cve_required`                 | AT-2   | 无论 `strict` 标志取值如何，`Lifecycle.Theorem(...)` 一律要求完整的 CVE 闭包——定理状态在语义上蕴含 CVE+。 |
| `kernel_arch_yoneda_canonical_roster_complete`     | AT-3   | 米田等价判定仅在 `agreements` 列表覆盖完整的标准 5 项清单时才具有约束力。阻止单观察者伪造。 |
| `kernel_arch_consumes_format_check`                | AT-5   | `consumes` 字段条目必须匹配 `<resource>/<positive_int> <unit>`。格式违规将表现为 AP-025 DeclarationDrift。 |

AT-4（`composes_with` 解析中的组合路径遍历）委托给模块加载器处理；为求完整，已在[对抗性威胁建模](./red-team.md)中记录。

这些名称均拥有 Verum 声明及对应的 `dispatch_intrinsic` 分支。包括 `crates/verum_kernel/tests/k_arch_v_alignment.rs` 在内的跨侧对齐检查可以检测这两个注册表之间的漂移。对齐本身并不为带注解的定理提供证明：其陈述、前提与证明项仍需经过实际验证。

## 10. 传递性对等解析层 {#10-the-transitive-peer-resolution-layer}

大多数 ATS-V 检查是*局部的*——它们对照单个 cog 自身的声明 Shape 与实现体。有两项检查在*跨 cog* 层面运行：AP-019 `FoundationDowngrade` 与 AP-024 `TransitiveLifecycleRegression`。两者都会遍历 `composes_with` 图，但该遍历在两个方面与局部检查不同：

1. **图是增量构建的。** 每个 cog 解析后的 `@arch_module(...)` Shape 都会在编译时注册，从而构建会话作用域的对等注册表（peer registry）。解析器运行时未注册的对等方会被静默跳过（无假阳性），从而保持了单遍（single-pass）架构。
2. **遍历是深度感知的。** 直接的单跳漂移已由标准对等解析检查捕获。传递层会走得*更深*——仅针对深度 `≥ 2`——从而产生严格不同的诊断类别。

### 10.1 传递性遍历器 {#10-1-the-transitive-walker}

深度优先遍历器从起始 cog 出发迭代对等图，访问每个可达 cog，具备环路预防机制及 **32** 跳的深度熔断上限（足以覆盖所有观测到的真实图）。每次访问都会携带所经过的 `path`、被访问 cog 的 `shape` 以及所在 `depth`；调用方通过 `depth ≥ 2` 过滤出传递性类别。

两个策略适配器使用该遍历器：

- `resolve_transitive_lifecycle_regressions` —— 报告任何其 `Lifecycle.rank()` 严格**低于**起始 cog 的可达对等方（`Theorem(6) > ... > Retracted(0)`），输出 `(intermediate, terminal, regressed_lifecycle)` 三元组。
- `resolve_transitive_foundation_downgrades` —— 报告任何其 `foundation` 与起始 cog 的基础不同且彼此互不包含的可达对等方，输出 `(peer, peer_foundation, self_foundation)` 三元组。

两个适配器均为对等注册表快照上的*纯函数*——可重入、确定性且幂等。

### 10.2 接入审计流水线 {#10-2-wiring-into-the-audit-pipeline}

每个 cog 的 ATS-V 阶段会针对会话对等注册表调用上述两个适配器，并填充诊断上下文中的两个新字段。随后，常规的 AP-019 与 AP-024 发射器会将这些结果与直接边发现一同消费，因此单个 cog 的审计报告中同时包含直接违规与传递性违规。

逐属性快速路径（在没有对等注册表可用时使用）会将这两个字段留空：跨 cog 断言仅在解析前先对对等图拍摄快照的注册表感知入口点中受支持。

### 10.3 验证该层 {#10-3-verifying-the-layer}

跨侧锚定套件中包含四项专门用于该层的锚定测试；完整契约请参阅[跨侧锚定测试 §7](./cross-side-pin#7-transitive-peer-walker-pins)。

请注意，`verum audit --arch-discharges` 仅调度 20 个静态 `arch_intrinsics` 并枚举 `AntiPatternCode::full_list()`，不会遍历逐 cog 图；传递性生命周期与基础解析是在会话感知的编译遍（`phase_ats_v`）期间通过 `verum_kernel::arch_transitive` 运行的，而 `verum audit --arch-corpus` 则会在已解析的语料库上报告逐 cog 违规摘要（`{"code", "name", "summary"}`）。

### 10.4 复用遍历器 {#10-4-reusing-the-walker}

需要深度感知遍历的跨 cog 反模式可共享这一遍历器，使环路预防与 32 跳深度上限在整个审计目录中保持一致：

- AP-018 `MissingHandoff` —— 检查直接边中是否存在 `exposes` 所缺失的必需对等能力；跨越中间 cog 的传递性能力交接不在其直接边检查范围内。
- AP-022 `CapabilityLaundering` —— 在权限链上执行独立的多跳遍历，而不共享传递性对等遍历器。

只需获取*首个*违规的适配器可以提前短路遍历——这对于高扇出（high-fanout）对等图是一项很有用的优化。

## 11. 交叉引用 {#11-cross-references}

- [反模式概览](./anti-patterns/overview.md) —— `--arch-discharges` 门控所消费的 46 模式目录。
- [对抗性威胁建模](./red-team.md) —— AT-1..AT-10 攻击向量及其闭合措施的详尽阐述。
- [跨侧锚定测试](./cross-side-pin.md) —— 防止消除目录发生漂移的内核 ↔ Verum 对齐纪律。
- [操作化表面](./operationalisation.md) —— 审计报告所引用的纯数据辅助函数。
- [反事实推理](./counterfactual.md) —— `--counterfactual` 门控背后的底层引擎。
- [伴随（Adjunctions）](./adjunctions.md) —— `--adjunctions` 门控背后的识别器。
- [验证 → 可靠性门控](../verification/soundness-gates.md) —— 每个门控的谓词级形式化定义。
- [验证 → 可信内核](../verification/trusted-kernel.md) —— `kernel-recheck` 与 `differential-kernel` 门控所依据的可信基。
- [工具链 → CLI](../tooling/cli.md) —— 完整的 `verum audit` CLI 表面。
