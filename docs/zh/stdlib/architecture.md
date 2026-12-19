---
sidebar_position: 4
title: architecture
description: ATS-V 架构类型系统库 —— 规范原语类型 + 32 种反模式 + MTAC + 反事实 / 伴随 / 米田 / 组合 / 语料库 / 阶段编排。
status: regression-only
locale: "zh"
canonicalId: "stdlib/architecture"
canonicalSha256: "0b9f4b909a06ac43"
slug: "/zh/docs/stdlib/architecture"
---

# `core.architecture` — ATS-V 架构类型系统 {#core-architecture-ats-v-architectural-type-system}

`core.architecture` 是**架构类型系统 v6.5（ATS-V）**的 Verum 原生侧。它通过 `crates/verum_kernel/tests/k_arch_v_alignment.rs` 中的跨侧固定测试（pin test）与 `crates/verum_kernel::arch*` 中的内核侧原语保持镜像对齐——一旦发生任何漂移，CI 即会失败。

## 复用优于重新发明原则 {#reuse-over-invention-discipline}

ATS-V 扩展刻意不作为一个独立的类型系统存在，而是复用现有的语言表面：

1. **单一类型化属性** —— `@arch_module(...)` —— 由编译器内部分发机制识别。遵循 V8.1 META1 架构原则以及 `grammar/verum.ebnf` 中的通用 `identifier(args)` 形式。
2. **本库本身** —— 与内核侧原语一一镜像的 Verum 原生 `type X is variant_list` 声明。
3. **按模块声明的内核解除桥接（kernel-discharge bridges）** —— 声明为 `@kernel_discharge(<intrinsic>)` 公理，每个架构子系统一个，与 `core.verify.separation_soundness` 和 `core.verify.codegen_soundness` 采用相同模式。

零新关键字；零新编译器阶段；一切都复用现有的属性 + 公理 + 跨侧固定机制。

## 模块声明与覆盖率 {#module-declarations-and-coverage}

`core/` 下的每个模块都必须拥有经过解析的 `@arch_module(...)` 声明。`pin_universal_arch_module_coverage_in_core` 门控会检查模块属性，并通过架构属性解析器校验其参数。包含属性名的注释不算作声明。该门控负责报告缺失或格式错误的声明，并不用于确立模块架构分析的功能正确性或完备性。

`Lifecycle.Definition` 标识的是一个定义而非已证明的定理。不要仅仅为了满足覆盖率要求而添加定理标签、保留不变量或证明见证；只应添加模块实际提供的约束和证据。特别是，省略 `requires` 或 `exposes` 字段不会施加任何显式编写的约束，而显式传入空列表则会约束该接口表面为空。推导值或默认值不能作为作者意图的证据。

这套类型化词汇与 `core.architecture.types` 共享。声明仍必须结合编译器已解析的操作、可用的分析输入以及任何独立检查的证据共同解释。有关声明、推导依赖与证明义务各自的角色，请参阅[推导架构与固定架构](../architecture-types/ats-v2-direction.md)。

## 模块清单（12 个文件，4,703 行） {#module-roster-12-files-4-703-lines}

| 文件 | 行数 | 内容说明 |
|---|---:|---|
| `types.vr`              | 1767 | 规范原语 —— Capability / Boundary / Composition / Lifecycle / Foundation / Tier / MsfsStratum / CveClosure / Shape / CapabilitySchema |
| `anti_patterns.vr`      |  691 | 32 种反模式名录 —— AntiPatternCode / AntiPatternViolation / Severity / DiagnosticContext + 12 个内核解除桥接 |
| `mtac.vr`               |  458 | 模态-时序架构演算（MTAC）—— 模态/时序/伴随见证 + 规范观测者名录 |
| `adjunction.vr`         |  294 | 重构伴随分析器 —— CanonicalAdjunction / Refactoring / AdjunctionAnalysis / RefactoringChain |
| `counterfactual.vr`     |  283 | 非破坏性反事实推理 —— ArchMetric / MetricValue / InvariantStatus / CounterfactualReport |
| `yoneda.vr`             |  244 | 米田（Yoneda）等价检查器 —— ShapeObservation / AgreementStatus / YonedaVerdict |
| `phase.vr`              |  183 | ATS-V 阶段 6.5 编排器 —— ModuleArchResult / ArchPhaseReport / CompositionStep / CompositionVerificationReport |
| `corpus.vr`             |  143 | 跨 cog 不变量 —— CorpusInvariant / CorpusViolation / CorpusReport + 4 项基线检查 |
| `composition.vr`        |  128 | A ⊗ B 类型化操作 —— CompositionResult + 结合律固定测试 |
| `parse.vr`              |  117 | `@arch_module(...)` 解析器错误类型 —— ArchParseError（5 个变体）+ 规范字段名录固定测试 |
| `capability_ontology.vr`|  112 | 已注册的 Custom 能力名称 |
| `mod.vr`                |  283 | 重导出与模块头 |

## 规范原语（`types.vr`） {#canonical-primitives-types-vr}

以下每个变体均直接取自 `core/architecture/types.vr`。能力（capability）指定了 cog 可以对带标签资源执行的操作。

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
    | CustomCapability(Text);   // 注册于 capability_ontology.vr

public type Foundation is
    | ZfcTwoInacc               // @arch_module 中的默认基础
    | Hott
    | Cubical
    | Cic
    | Mltt
    | Eff
    | CustomFoundation(Text, Text);

public type MsfsStratum is
    | LFnd                      // 基础层 —— 大多数模块位于此处
    | LCls
    | LClsTop
    | LAbs;

// 九个生命周期阶段，大多数携带一条说明性的 Text。
// 不存在 `Sketch`、`Lemma` 或 `Deprecated`。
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

模块头可以仅描述定义而不断言证明。例如，Windows 错误码模块声明如下：

```verum
@arch_module(lifecycle = Lifecycle.Definition)
module core.sys.windows.winerror;
```

## 反模式名录（`anti_patterns.vr`） {#anti-pattern-roster-antipatterns-vr}

共 32 种规范反模式，每种都有稳定的 AntiPatternCode（例如 `AP001_GodModule`、`AP017_FoundationDowngrade`、`AP032_CorpusObservationGap`）。每次违规都会携带一个 DiagnosticContext（模块 / 源码位置 / 严重级别 / 内核解除见证），并通过标准诊断管线输出——不存在旁路报告。

严重级别分为：`Hint | Info | Warning | Error | KernelBlock`。最高级别（`KernelBlock`）会硬性中止验证阶段；其余级别则作为诊断信息输出而不中断流程。

## 模态-时序架构演算（`mtac.vr`） {#modal-temporal-architectural-calculus-mtac-vr}

MTAC 对架构形状的时间演化进行形式化建模：

```verum
public type ModalKind is Necessity | Possibility | Strict | Weak;
public type TemporalKind is Always | Eventually | Until | Since;

public fn modal_is_temporal(m: &ModalKind) -> Bool;
public fn modal_is_modal(m: &ModalKind) -> Bool;
public fn time_point_precedes(a: &TimePoint, b: &TimePoint) -> Bool;
public fn observer_full_canonical_roster() -> List<Observer>;
public fn adjunction_witness_is_adjoint_of(
    w: &AdjunctionWitness, f: &Functor, g: &Functor
) -> Bool;
```

## 反事实推理（`counterfactual.vr`） {#counterfactual-reasoning-counterfactual-vr}

针对架构指标的非破坏性“假设分析”（what-if analysis）：“如果我应用此项重构，是否仍能保持不变量 X？”引擎从不修改单一事实来源注册表——每次反事实计算都在临时覆盖层上执行，随后即被丢弃。

```verum
// 十项指标，每项都是某一维度上的计数或序数——
// 并非本页过去列出的那五个聚合名称。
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
    | CveCompleteness;

// 该报告指明其所比较的两个决策，并携带按指标与按不变量的评估结果；
// 不存在 baseline/counterfactual 映射对，也不存在 `is_safe`。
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

## 伴随分析器（`adjunction.vr`） {#adjunction-analyzer-adjunction-vr}

识别代码库中的规范伴随关系，并提出能够保持这些关系的重构链。“F ⊣ G”模式通过结构化方式检测（在调用边界处见证 Hom-集同构）；破坏该伴随关系的重构会以诊断信息的形式报告。

## 米田等价检查器（`yoneda.vr`） {#yoneda-equivalence-checker-yoneda-vr}

`YonedaVerdict` 是一个**记录类型**（record），而不是和类型（sum）：

```verum
public type YonedaVerdict is {
    schema_version:     Int,
    agreements:         List<ObserverAgreement>,
    equivalent:         Bool,
    disagreement_count: Int,
};
```

当且仅当两个架构形状在所有观测者上达成一致时，它们才是米田等价的，这正是 `equivalent` 所报告的结果；检查器会枚举规范观测者名录，并在 `agreements` 中记录**每一个**观测者的一致性情况，同时以 `disagreement_count` 作为汇总。请直接从 `agreements` 中读取存在分歧的观测者——该判定结果本身不携带单独的反例字段。

该判定类型与观测类型均声明于 `core/architecture/yoneda.vr`。

## 组合（`composition.vr`） {#composition-composition-vr}

带有结合律固定检查的 A ⊗ B 运算：对于任意可组合的三元组，`(A ⊗ B) ⊗ C ≡ A ⊗ (B ⊗ C)` 必须成立。一旦 `CompositionResult` 语义出现任何漂移，该固定测试就会导致 CI 失败。

## 语料库不变量（`corpus.vr`） {#corpus-invariants-corpus-vr}

跨越整个依赖图成立的跨 cog 不变量——不是按单个模块，而是在语料库级别进行检查。四项基线检查包括：基础单调性（foundation-monotonicity）、生命周期单调性（lifecycle-monotonicity）、层级遵守（stratum-respect）以及 CVE 闭包守恒（cve-closure-conservation）。每次违规都会携带涉及的两个 cog 及对应的见证。

## 阶段编排器（`phase.vr`） {#phase-orchestrator-phase-vr}

ATS-V 阶段 6.5 的入口点。单模块编译流经 `phase::run_module(...)`；跨模块组合流经 `phase::compose(...)`。两者均返回携带完整诊断载荷的结构化报告。

## 状态 {#status}

| 文件 | 状态 |
|---|---|
| `mod.vr` / `types.vr` | **未文档化 (undocumented)** —— 规范原语与重导出 —— 尚无一致性测试套件 |
| `anti_patterns.vr` | **未验证 (unverified)** —— 完整 32 种反模式名录 —— [core-tests/architecture/anti_patterns](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/anti_patterns) |
| `mtac.vr` | **未验证 (unverified)** —— 完整 MTAC 原语与辅助函数 —— [core-tests/architecture/mtac](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/mtac) |
| `counterfactual.vr` | **未验证 (unverified)** —— 完整报告接口表面 —— [core-tests/architecture/counterfactual](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/counterfactual) |
| `adjunction.vr` | **未验证 (unverified)** —— 分析器与重构链 —— [core-tests/architecture/adjunction](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/adjunction) |
| `yoneda.vr` | **未验证 (unverified)** —— 检查器与观测者名录 —— [core-tests/architecture/yoneda](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/yoneda) |
| `composition.vr` | **仅回归测试 (regression-only)** —— ⊗ 与结合律固定测试 —— [core-tests/architecture/composition](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/composition) |
| `corpus.vr` | **仅回归测试 (regression-only)** —— 4 项基线不变量 —— [core-tests/architecture/corpus](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/corpus) |
| `phase.vr` | **仅回归测试 (regression-only)** —— 编排器接口表面 —— [core-tests/architecture/phase](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/phase) |
| `parse.vr` | **仅回归测试 (regression-only)** —— 解析器错误与名录固定测试 —— [core-tests/architecture/parse](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/parse) |
| `capability_ontology.vr` | **未验证 (unverified)** —— Custom 能力注册表 —— [core-tests/architecture/capability_ontology](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/capability_ontology) |

## 跨侧对齐 {#cross-side-alignment}

内核侧原语位于 `crates/verum_kernel::arch*`。`crates/verum_kernel/tests/k_arch_v_alignment.rs` 是跨侧固定测试：任何漂移（一侧新增变体、另一侧重命名字段、严重级别调整）都会在合并前导致 CI 失败。

这与 `crates/verum_common/src/well_known_types.rs` ↔ `core/base/primitives.vr` 所采用的是同一套对齐规范——内核侧作为单一规范事实来源，库侧提供 Verum 原生投影，任何漂移都会被固定测试拦截。
