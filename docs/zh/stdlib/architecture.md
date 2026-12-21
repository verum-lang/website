---
sidebar_position: 4
title: architecture
description: ATS-V 架构类型系统标准库——规范类型、46 项反模式目录、MTAC，以及反事实分析、伴随、米田、组合、语料库与阶段编排模块。
status: regression-only
locale: "zh"
canonicalId: "stdlib/architecture"
canonicalSha256: "c950692efd120ef3"
slug: "/zh/docs/stdlib/architecture"
---

# `core.architecture` — ATS-V 架构类型系统 {#core-architecture-ats-v-architectural-type-system}

`core.architecture` 是**架构类型系统（ATS-V）**的 Verum 原生库端。它通过 `crates/verum_kernel/tests/k_arch_v_alignment.rs` 中的双端对齐锚定测试镜像 `crates/verum_kernel/src/arch*.rs` 中的内核侧原语，任何漂移都会令 CI 失败。

## 复用优先于发明的纪律 {#reuse-over-invention-discipline}

ATS-V 扩展刻意不另起一套独立类型系统，而是复用现有语言表层：

1. **一个类型化属性**——`@arch_module(...)`——由编译器内部分发机制基于 `grammar/verum.ebnf` 的通用 `identifier(args)` 语法识别。
2. **本标准库**——镜像内核侧原语的 Verum 原生 `type X is variant_list` 与记录声明。
3. **按模块划分的内核解除桥接**——以 `@kernel_discharge(<intrinsic>)` 公理声明，每个架构子系统对应一条，与 `core.verify.separation_soundness` 和 `core.verify.codegen_soundness` 模式一致。

零新增关键字、零新增语法产生式，全部复用现有属性、公理与双端锚定机制。

## 模块声明与覆盖检查 {#module-declarations-and-coverage}

`core/` 下的每个模块都必须具备可解析的 `@arch_module(...)` 声明。`crates/verum_kernel/tests/k_arch_v_alignment.rs` 中的 `pin_universal_arch_module_coverage_in_core` 门禁检查模块属性，并通过架构属性解析器验证其参数。包含属性名的注释不算声明。该门禁仅报告缺失或格式错误的声明，并不证明模块的功能正确性或架构分析完备性。

`Lifecycle.Definition` 标识的是定义而非已证定理。切勿仅仅为了通过覆盖检查而添加定理标签、保留不变量或证明见证，只应声明模块实际提供的约束与证据。特别是省略 `requires` 或 `exposes` 字段不施加作者约束，而显式空列表会将该表面约束为空；推导值或默认值均不能充当作者意图的证据。

类型词汇与 `core.architecture.types` 共享。任何声明都必须结合编译器解析到的操作、可用分析输入以及独立校验过的证据一并解读。声明、推导依赖与证明义务的不同角色请参阅[推导与固定架构](../architecture-types/ats-v2-direction.md)。

## 模块清单 {#module-roster}

| 文件 | 提供的能力 |
|---|---|
| `types.vr` | 规范原语——`Capability`、`Boundary`、`Lifecycle`、`Foundation`、`Tier`、`MsfsStratum`、`VerifyStrategy`、`CveClosure`、`ModuleShape`、`CapabilitySchema`，以及 CVE 架构规范类型（`ExecutabilitySense`、`CognitiveSubstrate`、`FormalAnchoring`、`Purpose`、`SelfReferenceWitness`） |
| `anti_patterns.vr` | 46 项反模式目录——`AntiPatternCode`、`AntiPatternViolation`、`Severity`、`DiagnosticContext`、纯辅助函数与 20 条内核解除桥接 |
| `mtac.vr` | 模态时序架构演算——`TimePoint`、`Decision`、`Observer`、`ArchProposition`、`ModalAssertion`、`ArchEvolution`、`CounterfactualPair`、`AdjunctionWitness` 以及规范 5 观察者名录 |
| `adjunction.vr` | 面向重构的伴随分析器——`CanonicalAdjunction`、`RefactoringDirection`、`Refactoring`、`AdjunctionVerdict`、`AdjunctionAnalysis`、`RefactoringChain`、`ChainAnalysis` |
| `counterfactual.vr` | 非破坏性反事实推理——`ArchMetric`、`MetricValue`、`InvariantStatus`、`MetricComparison`、`InvariantEvaluation`、`CounterfactualReport` |
| `yoneda.vr` | 米田等价检查器——`ShapeObservation`、`AgreementStatus`、`ObserverAgreement`、`YonedaVerdict` |
| `phase.vr` | ATS-V 编译阶段编排器表面——`ModuleArchResult`、`ArchPhaseReport`、`CompositionStep`、`CompositionVerificationReport` |
| `corpus.vr` | 跨 Cog 语料库不变量——`CorpusInvariant`、`CorpusViolation`、`CorpusReport` 与 4 项基线检查 |
| `composition.vr` | 带类型的 `A ⊗ B` 组合——`CompositionResult` 与结合律锚定 |
| `parse.vr` | `@arch_module(...)` 解析错误类型——`ArchParseError`（5 个变体）与 13 字段规范清单锚定（`arch_module_canonical_fields`） |
| `capability_ontology.vr` | 已注册自定义能力名称（`CapabilityRegistration`、`ATS_V_CANONICAL_CAPABILITIES`） |
| `mod.vr` | 模块根与重导出 |

## 规范原语 (`types.vr`) {#canonical-primitives-types-vr}

以下各变体均声明于 `core/architecture/types.vr`。能力（`Capability`）规定了 Cog 可在带标签资源上执行的操作。

```verum
public type Capability is
    | Read(ResourceTag)
    | Write(ResourceTag)
    | Exec(ExecTarget)
    | Escalate(PrivilegeRealm)
    | Spawn(TaskLifetime)
    | TimeBound(ExpirationPolicy)
    | Persist(PersistenceMedium)
    | Network(NetProtocol, NetDirection)
    | CustomCapability(Text);   // 在 capability_ontology.vr 中登记

public type Foundation is
    | ZfcTwoInacc               // @arch_module 的默认值
    | Hott
    | Cubical
    | Cic
    | Mltt
    | Eff
    | CustomFoundation(Text, Text);

public type MsfsStratum is
    | LFnd                      // 基础层——绝大多数模块位于此处
    | LCls
    | LClsTop
    | LAbs;

// 九个生命周期阶段；多数携带说明性 Text 或条件列表。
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

模块头可以仅描述定义而不宣称证明。例如 Windows 错误码模块声明如下：

```verum
@arch_module(lifecycle = Lifecycle.Definition)
module core.sys.windows.winerror;
```

## 反模式目录 (`anti_patterns.vr`) {#anti-pattern-roster-antipatterns-vr}

46 项规范反模式分为五个条带，每项均通过 `anti_pattern_code_str` 返回稳定的 `ATS-V-AP-NNN` 编码：

- **AP-001..010**——能力与组合核心（如 `CapabilityEscalation`、`CapabilityLeak`、`DependencyCycle`、`LifecycleRegression`）。
- **AP-011..026**——边界、生命周期与能力本体扩展（如 `AbsoluteBoundaryAttempt`、`FoundationDowngrade`、`DeclarationDrift`）。
- **AP-027..032**——MTAC 模态时序分支（如 `TemporalInconsistency`、`CounterfactualBrittleness`、`YonedaInequivalentRefactor`）。
- **AP-033..040**——CVE 表述卫生条带（如 `RetractedCitationUse`、`BoundlessAudit`、`SelfReferenceWithoutOperator`）。
- **AP-041..046**——证明诚实与反奖励劫持条带（`VacuousContract`、`SilentAdmitLeak`、`BareBoolWitnessField`、`MissingNonVacuityWitness`、`UncertifiedBuiltinOrAxiom`、`MissingNegativeControl`）。

每条 `AntiPatternViolation` 携带 `code`、`severity`、`summary`、`human_message` 与 `auto_fix_suggestion: Maybe<Text>`，而 `DiagnosticContext` 提供 `cog_name` 与 `parent_module`。

```verum
public type Severity is
    | Error     // 硬错误——导致严格审计失败
    | Warning   // 非阻塞——宽松模式默认级别
    | Hint;     // 建议性改进提示
```

## 模态时序架构演算 (`mtac.vr`) {#modal-temporal-architectural-calculus-mtac-vr}

MTAC 借助 `TimePoint`、`Decision`、`Observer`、`ArchProposition`、`ModalAssertion`、`ArchEvolution`、`CounterfactualPair` 与 `AdjunctionWitness` 形式化架构形状随时间与决策分支的演进：

```verum
public type ModalAssertion is
    | Necessity(ArchProposition)
    | Possibility(ArchProposition)
    | Eventually(ArchProposition)
    | Always(ArchProposition)
    | Until(ArchProposition, ArchProposition)
    | CounterfactualImpl(ArchProposition, ArchProposition);

public fn modal_is_temporal(m: ModalAssertion) -> Bool;
public fn modal_is_modal(m: ModalAssertion) -> Bool;
public fn time_point_precedes(a: TimePoint, b: TimePoint) -> Bool;
public fn observer_full_canonical_roster() -> List<Observer>;
public fn adjunction_witness_is_adjoint_of(
    a: AdjunctionWitness, b: AdjunctionWitness
) -> Bool;
```

## 反事实推理 (`counterfactual.vr`) {#counterfactual-reasoning-counterfactual-vr}

针对架构指标的非破坏性“假设对比”分析：“如果当初选了另一项决策，这次重构还会保持不变量 X 吗？”两个决策都保留为带类型形状，引擎在不改动源注册表的前提下计算指标对比。

```verum
public type ArchMetric is
    | ExposedCapabilityCount
    | RequiredCapabilityCount
    | ReadCapabilityCount
    | WriteCapabilityCount
    | NetworkCapabilityCount
    | BoundaryInvariantCount
    | CompositionDegree
    | LinearResourceCount
    | StratumOrdinal
    | CveCompleteness
    | StrictModeFlag
    | CustomMetric(Text);

public type CounterfactualReport is {
    schema_version:          Int,
    pair_name:               Text,
    base_decision:           Text,
    alt_decision:            Text,
    metric_comparisons:      List<MetricComparison>,
    invariant_evaluations:   List<InvariantEvaluation>,
    overall_stable:          Bool,
    diverging_metric_count:  Int,
};
```

当且仅当 `invariant_evaluations` 非空且每项评估结果均为 `InvariantStatus.HoldsBoth` 时，`overall_stable` 为真。

## 伴随分析器 (`adjunction.vr`) {#adjunction-analyzer-adjunction-vr}

将架构重构建模为伴随函子对 `F: Old → New ⊣ G: New → Old`，识别四种规范伴随（`InlineExtract`、`SpecialiseGeneralise`、`DecomposeCompose`、`StrengthenWeaken`）以及 `CustomAdjunction(Text)`。分析生成带有 `Accepted`、`BrokenAdjointPair`、`PreservationFailure` 或 `GainClaimFailure` 裁定的 `AdjunctionAnalysis`，并通过 `RefactoringChain` / `ChainAnalysis` 组合重构链。

## 米田等价检查器 (`yoneda.vr`) {#yoneda-equivalence-checker-yoneda-vr}

`YonedaVerdict` 是一条汇总规范五观察者名录（`EndUser`、`PeerCog`、`Stakeholder`、`Auditor`、`Adversary`）一致性的记录：

```verum
public type YonedaVerdict is {
    schema_version:     Int,
    agreements:         List<ObserverAgreement>,
    equivalent:         Bool,
    disagreement_count: Int,
};
```

两个架构形状米田等价，当且仅当 `agreements` 非空且所有规范观察者均投射出 `AgreementStatus.Agree`。可直接查阅 `agreements` 查看各观察者的基准与对照 `ShapeObservation` 以定位分歧；`disagreement_count` 统计 `Disagree` 条目数。

## 组合 (`composition.vr`) {#composition-composition-vr}

带类型的 `A ⊗ B` 组合产生 `CompositionResult`（`Composed(ModuleShape) | Rejected(List<AntiPatternViolation>)`），并受限于结合律锚定：对任意两两兼容三元组均满足 `(A ⊗ B) ⊗ C ≡ A ⊗ (B ⊗ C)`。

## 语料库不变量 (`corpus.vr`) {#corpus-invariants-corpus-vr}

跨 Cog 不变量作用于整个依赖图而非单个模块。四项规范 `CorpusInvariant` 检查为：

- `NoCircularDependencies`——所有 Cog 构成的组合图无环。
- `FoundationConsistency`——所有 Cog 共享同一基础，或不同基础配对显式声明 `@framework(bridge_corpus, ...)`。
- `NoLAbsClaim`——任何 Cog 均不得声明 `MsfsStratum.LAbs`。
- `CapabilityClosure`——每项所需能力均由某生产 Cog 对外暴露，或在 `capability_ontology` 中以 `transfers_privilege: true` 登记。

每条 `CorpusViolation` 携带 `kind`、`summary`、`human_message` 与 `affected_cogs`。

## 阶段编排器 (`phase.vr`) {#phase-orchestrator-phase-vr}

`core.architecture.phase` 镜像运行于类型推导与 VBC 代码生成之间的 `verum_kernel::arch_phase`（接入于 `crates/verum_compiler/src/pipeline/ats_v_phase.rs`）。Verum 侧暴露 `ModuleArchResult`、`ArchPhaseReport`、`CompositionStep`、`CompositionVerificationReport`、纯判定与聚合辅助函数（`module_arch_result_is_load_bearing`、`arch_phase_report_is_load_bearing`、`arch_phase_report_total_violations`、`composition_verification_is_load_bearing`），以及由 `verum_kernel::arch_phase::run_arch_phase` 支撑的 `@kernel_discharge("kernel_arch_phase_orchestrator")` 桥接。

## 状态 {#status}

| 文件 | 状态 |
|---|---|
| `mod.vr` | **undocumented** — 模块根与重导出 |
| `types.vr` | **unverified** — 规范原语 — [core-tests/architecture/types](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/types) |
| `anti_patterns.vr` | **unverified** — 46 项反模式目录与桥接 — [core-tests/architecture/anti_patterns](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/anti_patterns) |
| `mtac.vr` | **unverified** — MTAC 原语与辅助函数 — [core-tests/architecture/mtac](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/mtac) |
| `counterfactual.vr` | **unverified** — 反事实指标与报告 — [core-tests/architecture/counterfactual](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/counterfactual) |
| `adjunction.vr` | **unverified** — 分析器与重构链 — [core-tests/architecture/adjunction](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/adjunction) |
| `yoneda.vr` | **unverified** — 检查器与观察者名录 — [core-tests/architecture/yoneda](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/yoneda) |
| `composition.vr` | **regression-only** — `⊗` 组合与结合律锚定 — [core-tests/architecture/composition](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/composition) |
| `corpus.vr` | **regression-only** — 4 项基线不变量 — [core-tests/architecture/corpus](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/corpus) |
| `phase.vr` | **regression-only** — 编排器表面 — [core-tests/architecture/phase](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/phase) |
| `parse.vr` | **regression-only** — 解析错误与 13 字段清单锚定 — [core-tests/architecture/parse](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/parse) |
| `capability_ontology.vr` | **unverified** — 自定义能力注册表 — [core-tests/architecture/capability_ontology](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/capability_ontology) |

## 双端对齐 {#cross-side-alignment}

内核侧原语位于 `crates/verum_kernel/src/arch*.rs`。`crates/verum_kernel/tests/k_arch_v_alignment.rs` 是双端对齐锚定：任何漂移（一侧新增变体、另一侧重命名字段或严重度级别不一致）都会在合并前令 CI 失败。

这与 `crates/verum_common/src/well_known_types.rs` ↔ `core/base/primitives.vr` 遵循完全一致的对齐纪律：内核侧维持唯一规范真相源，标准库侧提供 Verum 原生投影，并由锚定测试守卫任何偏移。
