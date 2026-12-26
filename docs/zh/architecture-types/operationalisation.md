---
sidebar_position: 90
title: "操作化——纯数据辅助函数与可靠性锚点"
description: "ATS-V 方法论概念如何在 Verum 侧以 `public fn` 暴露：生命周期等级、层阶可采纳性、基础包容关系、模态分类、观察者名册，以及在 CI 之前捕获偏差的可靠性锚点规范。"
slug: "/zh/docs/architecture-types/operationalisation"
locale: "zh"
canonicalId: "architecture-types/operationalisation"
canonicalSha256: "e55a4e7ba32d2714"
---

# 操作化——纯数据辅助函数与可靠性锚点 {#operationalisation-pure-data-helpers-and-soundness-pins}

ATS-V 存在于三个层级：

1. **声明式表面**——`@arch_module(...)`、`Capability`、`Lifecycle`……即 cog 用于标注自身的语法。
2. **操作化层**——`.vr` 文件中的 `public fn` 辅助函数，用于从表面类型计算具有方法论意义的属性：`lifecycle_rank`、`tier_compatible_with`、`foundation_directly_subsumed_by`……
3. **内核消解（Kernel-discharge）**——用于处理声明式表面无法在局部判定的不变量（能力流推理、函数体级分析、自动形式化验证）的 `@kernel_discharge(...)` 公理。

本页列举第 2 层接口以及**可靠性锚点（soundness pins）**——用于捕获辅助函数自身之间偏差的 Verum 侧函数。

## 1. 为什么需要第三层 {#1-why-a-third-layer}

仅凭表面类型即可判定的属性——例如包含九个分支的匹配表达式 `lifecycle_rank`——不应被隐藏在内核公理之后。将纯数据计算隐藏在 FFI 之后会破坏三件事：

1. **可发现性。** 编辑器无法求值的字段，LSP 也无法补全。`@arch_module(lifecycle: …)` 应当让编辑器能够内联计算等级。
2. **Verum 侧证明。** 关于生命周期顺序、基础包容关系等的定理需要 Verum 谓词，而不是 Rust 函数。
3. **跨端偏差。** 如果没有 Verum 侧的对应实现，就没有任何参照物可作比较——Rust 函数会悄然成为事实来源。

操作化层解决了这一问题：辅助函数与它们的类型一同位于 `.vr` 文件中；cog 基于它们证明属性；跨端锚点测试对两端进行对比。

## 2. `core.architecture` 暴露的辅助函数 {#2-helpers-exposed-by-core-architecture}

### 2.1 `core.architecture.types` {#2-1-core-architecture-types}

| 辅助函数 | 类型 | 用途 |
|---|---|---|
| `expiration_after_duration(d)`          | `&Duration → ExpirationPolicy`       | 人体工学 `AfterDuration(d.as_millis())` 构造器。 |
| `expiration_at_seconds(unix_seconds)`   | `Int → ExpirationPolicy`             | 人体工学 `AtUnixTime(unix_seconds)` 构造器。 |
| `capability_time_bounded(d)`            | `&Duration → Capability`             | 人体工学 `Capability.TimeBound(...)` 构建函数。 |
| `capability_spawn_structured()` / `_detached()` / `_deadlined(d)` | `() / &Duration → Capability` | 人体工学 `Capability.Spawn(...)` 构建函数。 |
| `capability_persist_database(tag)` / `_disk(path)` / `_log(topic)` | `Text → Capability` | 人体工学 `Capability.Persist(...)` 构建函数。 |
| `capability_http_inbound()` / `_http2_inbound()` / `_http3_inbound()` / `_http_outbound()` / `_grpc_inbound()` / `_websocket_inbound()` | `() → Capability` | 人体工学 `Capability.Network(...)` 构建函数（共 6 个函数）。 |
| `tier_tag(t)`                          | `Tier → Text`                        | 用于审计 JSON 的稳定单标记（single-token）标签。 |
| `tier_compatible_with(a, b)`           | `Tier → Tier → Bool`                 | 调用方-被调用方兼容性——同一性、`MultiTier` 集合成员关系或显式桥接（`Check` 与可执行层级不兼容）。 |
| `stratum_tag(s)`                       | `MsfsStratum → Text`                 | 稳定审计标签。 |
| `stratum_is_admissible(s)`             | `MsfsStratum → Bool`                 | 当且仅当 `s ≠ LAbs` 时为真（AFN-T α 边界闭包）。 |
| `foundation_tag(f)`                    | `Foundation → Text`                  | 稳定审计标签。 |
| `foundation_directly_subsumed_by(a, b)`| `Foundation → Foundation → Bool`     | 自反以及规范包含关系：`Mltt → Cic`、`Hott → Cubical`。 |
| `lifecycle_tag(lc)`                    | `Lifecycle → Text`                   | 稳定审计标签。 |
| `lifecycle_cve_glyph(lc)`              | `Lifecycle → Text`                   | 单字符 CVE 符号（`H`、`P`、`D`、`C`、`T`、`I`、`✗`、`O`，以及遗留 `Plan`）。 |
| `lifecycle_rank(lc)`                   | `Lifecycle → Int`                    | 用于 `AP-009 LifecycleRegression` 的等级偏序集。 |
| `lifecycle_is_mature_corpus_forbidden` | `Lifecycle → Bool`                   | 当且仅当生命周期为 `[I]` Interpretation 时为真（成熟语料库中禁止）。 |
| `executability_sense_tag(s)`           | `ExecutabilitySense → Text`          | §2.3.0 三种语义的稳定标签（`structural_readiness` 为 E 的规范语义）。 |
| `executability_sense_is_canonical_e(s)`| `ExecutabilitySense → Bool`          | 当且仅当该语义为 CVE-E 的规范内容（仅 `StructuralReadiness`）时为真。 |
| `cognitive_substrate_tag(s)`           | `CognitiveSubstrate → Text`          | §1.5 基底变体的稳定标签。 |
| `cognitive_substrate_default()`        | `() → CognitiveSubstrate`            | ATS-V 注解的默认值：`AnalyticDecompositional`。 |
| `formal_anchoring_tag(a)`              | `FormalAnchoring → Text`             | §4.5 锚定变体的稳定标签。 |
| `formal_anchoring_default()`           | `() → FormalAnchoring`               | Verum 原生制品的默认值：`CurryHowardLawvere`。 |
| `cve_threshold_k_tag(t)`               | `CveThresholdK → Text`               | 已声明 `Purpose` 中 K 阈值的稳定标签。 |
| `cve_threshold_v_tag(t)`               | `CveThresholdV → Text`               | V 阈值的稳定标签。 |
| `cve_threshold_e_tag(t)`               | `CveThresholdE → Text`               | E 阈值的稳定标签（处于 `StructuralReadiness` 语义下）。 |
| `purpose_default()`                    | `() → Purpose`                       | 默认未指定目的；`[T]` 严格模式 cog 应当覆盖此值。 |
| `defect_kind_tag(k)`                   | `DefectKind → Text`                  | §20.4 架构缺陷类型的稳定标签。 |
| `resolution_tag(r)`                    | `Resolution → Text`                  | §20.4 解决路径的稳定标签。 |
| `fixpoint_class_banach()` / `_tarski()` / `_adamek()` / `_custom_fixpoint(citation)` | `() / Text → FixpointClass` | 泛性质不动点类别的智能构造器。 |
| `fixpoint_class_tag(f)`                | `FixpointClass → Text`               | §16 不动点类别的稳定标签（`banach` / `tarski` / `adamek` / `custom_fixpoint`）。 |
| `fixpoint_class_is_canonical(f)`       | `FixpointClass → Bool`               | 当且仅当为 `Banach`、`Tarski` 或 `Adamek` 时为真。 |
| `self_reference_witness_unspecified()` | `() → SelfReferenceWitness`          | 默认构造器（仅限测试）；生产 cog 应当提供具体的 `operator`/`fixed_point` 路径。 |
| `shape_declarations_empty()`           | `() → ShapeDeclarations`             | 空声明记录；默认值在审计时填充。 |
| `cve_closure_degree(cve)`              | `CveClosure → Int`                   | 0..=3 —— 存在的 CVE 轴数量。 |
| `cve_closure_is_fully_closed(cve)`     | `CveClosure → Bool`                  | 当且仅当三条轴全部存在时为真。 |
| `cve_axis_mode_tag(m)`                 | `CveAxisMode → Text`                 | 稳定标签（`positive` / `partial` / `absent`）。 |
| `seven_configurations_closure_witness(c, v, e)` | `CveAxisMode³ → Text`       | 从 `CveAxisMode³` 映射到有效 CVE 符号的完备 27 分支迁移函数。 |
| `verify_strategy_tag(s)`               | `VerifyStrategy → Text`              | 稳定审计标签。 |
| `verify_strategy_rank(s)`              | `VerifyStrategy → Int`               | Diakrisis ν-阶梯上的严格序（`Runtime=0` .. `Synthesize=8`）。 |
| `capability_tag(c)`                    | `Capability → Text`                  | 稳定审计标签。 |
| `capability_schema_inferred_default()` | `() → CapabilitySchema`              | 用于未解析的 Custom 能力的保守模式（schema）。 |
| `shape_default_for_unannotated()`      | `() → ModuleShape`                   | 用于未标注 `@arch_module` 的 cog 的空洞（vacuous）`ModuleShape`。 |

### 2.2 `core.architecture.mtac` {#2-2-core-architecture-mtac}

| 辅助函数 | 类型 | 用途 |
|---|---|---|
| `time_point_tag(tp)`               | `TimePoint → Text`               | 稳定审计标签。 |
| `time_point_precedes(a, b)`        | `TimePoint → TimePoint → Bool`   | 时序偏序；对于不可比的时间点对返回 `false`。 |
| `decision_is_resolved(d)`          | `Decision → Bool`                | 当且仅当 `d.chosen` 为 `Maybe.Some(_)` 时为真。 |
| `observer_tag(o)`                  | `Observer → Text`                | 稳定审计标签。 |
| `observer_full_canonical_roster()` | `() → List<Observer>`            | 规范的五类观察者名册（`EndUser` / `PeerCog` / `Stakeholder` / `Auditor` / `Adversary`）。 |
| `modal_assertion_tag(m)`           | `ModalAssertion → Text`          | 稳定审计标签。 |
| `modal_is_temporal(m)`             | `ModalAssertion → Bool`          | 当且仅当为 `Eventually` / `Always` / `Until` 时为真。 |
| `modal_is_modal(m)`                | `ModalAssertion → Bool`          | 当且仅当为 `Necessity` / `Possibility` 时为真。 |
| `arch_proposition_tag(p)`          | `ArchProposition → Text`         | 稳定审计标签。 |
| `adjunction_witness_is_adjoint_of` | `AdjunctionWitness → AdjunctionWitness → Bool` | `(forward_name, backward_name)` 名称对的镜像相等性。 |

### 2.3 `core.architecture.anti_patterns` {#2-3-core-architecture-antipatterns}

| 辅助函数 | 类型 | 用途 |
|---|---|---|
| `anti_pattern_code_str(c)`        | `AntiPatternCode → Text`         | 稳定的 RFC 编号 `ATS-V-AP-NNN`。 |
| `anti_pattern_name(c)`            | `AntiPatternCode → Text`         | 规范短名称。 |
| `anti_pattern_full_roster()`      | `() → List<AntiPatternCode>`     | 用于运行时遍历的全部 46 个编号（`AP-001`..`AP-046`）。 |
| `anti_pattern_is_proof_honesty(c)`| `AntiPatternCode → Bool`         | 当且仅当 `c` 属于证明诚实性谱带（`AP-041`..`AP-046`）时为真。 |
| `severity_tag(s)`                 | `Severity → Text`                | 稳定审计标签。 |
| `diagnostic_context_default()`    | `() → DiagnosticContext`         | 调用方所提供上下文的默认初始化。 |

### 2.4 `core.architecture.composition` {#2-4-core-architecture-composition}

| 辅助函数 | 类型 | 用途 |
|---|---|---|
| `composition_result_is_composed(r)`     | `CompositionResult → Bool` | 当且仅当组合成功时为真。 |
| `composition_result_tag(r)`             | `CompositionResult → Text` | 稳定审计标签（`composed` 或 `rejected`）。 |
| `composition_result_violation_count(r)` | `CompositionResult → Int`  | `Rejected` 结果中的违规数量。 |

### 2.5 `core.architecture.corpus` {#2-5-core-architecture-corpus}

| 辅助函数 | 类型 | 用途 |
|---|---|---|
| `corpus_invariant_tag(c)`              | `CorpusInvariant → Text`         | 稳定审计标签。 |
| `corpus_invariant_name(c)`             | `CorpusInvariant → Text`         | 规范短名称。 |
| `corpus_invariant_full_list()`         | `() → List<CorpusInvariant>`     | 四个基线不变量。 |
| `corpus_report_empty()`                | `() → CorpusReport`              | 空的初始累加器。 |
| `corpus_report_is_load_bearing(r)`     | `CorpusReport → Bool`            | 当且仅当 `r.violations` 为空时为真。 |

### 2.6 `core.architecture.phase` {#2-6-core-architecture-phase}

| 辅助函数 | 类型 | 用途 |
|---|---|---|
| `module_arch_result_is_load_bearing(r)`        | `ModuleArchResult → Bool`     | 当且仅当无解析错误且无违规时为真。 |
| `arch_phase_report_empty()`                    | `() → ArchPhaseReport`        | 空的初始累加器。 |
| `arch_phase_report_is_load_bearing(r)`         | `ArchPhaseReport → Bool`      | 当且仅当每个模块均满足承重要求时为真。 |
| `arch_phase_report_total_violations(r)`        | `ArchPhaseReport → Int`       | 所有模块的违规总数。 |
| `arch_phase_report_total_parse_errors(r)`      | `ArchPhaseReport → Int`       | 所有模块的解析错误总数。 |
| `arch_phase_report_annotated_count(r)`         | `ArchPhaseReport → Int`       | 带有显式 `@arch_module(...)` 的模块计数。 |
| `composition_verification_is_load_bearing(r)`  | `CompositionVerificationReport → Bool` | 当且仅当每一步组合均成功时为真。 |

### 2.7 `core.architecture.parse` {#2-7-core-architecture-parse}

| 辅助函数 | 类型 | 用途 |
|---|---|---|
| `arch_parse_error_tag(e)`              | `ArchParseError → Text`        | 稳定审计标签。 |
| `arch_module_canonical_fields()`       | `() → List<Text>`              | `@arch_module(...)` 锚定的 13 个基础字段名称。 |
| `arch_module_field_count_invariant()`  | `() → Bool`                    | 锚点：基础名册大小恰好为 13。 |

`core.architecture.parse.ArchParseError` 暴露了 5 个规范的 Verum 错误变体（`UnknownField`、`InvalidValue`、`MissingRequired`、`UnknownVariant`、`NotAnArchModuleAttribute`），并实现了 `Display`、`Debug`、`PartialEq` 和 `Eq`（而 `verum_kernel::arch_parse::ArchParseError` 还额外包含第 6 个仅限内核使用的 `DuplicateDeclaration` 变体，用于表示重复的声明或字段）。

除这 13 个锚定的基础字段名称（`exposes`、`requires`、`preserves`、`consumes`、`at_tier`、`foundation`、`stratum`、`lifecycle`、`cve_closure_C`、`cve_closure_V_strategy`、`cve_closure_E`、`composes_with`、`strict`）之外，`verum_kernel::arch_parse::parse_arch_module` 还接受记录字段 `declarations`（`ShapeDeclarations`）与 `cve_closure`（`CveClosure`，等价于三个扁平的 `cve_closure_*` 字段）。

### 2.8 `core.architecture.counterfactual` {#2-8-core-architecture-counterfactual}

| 辅助函数 | 类型 | 用途 |
|---|---|---|
| `arch_metric_tag(m)`                              | `ArchMetric → Text`           | 稳定审计标签（12 个分支）。 |
| `metric_value_tag(v)`                             | `MetricValue → Text`          | 在不泄漏内部负载的情况下用于序列化的稳定分支标签。 |
| `invariant_status_tag(s)`                         | `InvariantStatus → Text`      | 稳定审计标签（4 个分支）。 |
| `invariant_status_is_stable(s)`                   | `InvariantStatus → Bool`      | 当且仅当分支为 `HoldsBoth` 时为真——唯一的稳定分支。 |
| `report_overall_stable_predicate(r)`              | `&CounterfactualReport → Bool`| 聚合稳定性——空列表返回 `false`（拒绝在缺乏证据时判定稳定）。 |
| `report_diverging_metric_count_predicate(r)`      | `&CounterfactualReport → Int` | 统计 `diverges == true` 的条目数。 |

### 2.9 `core.architecture.adjunction` {#2-9-core-architecture-adjunction}

| 辅助函数 | 类型 | 用途 |
|---|---|---|
| `canonical_adjunction_tag(a)`            | `CanonicalAdjunction → Text`     | 稳定审计标签（5 个分支）。 |
| `refactoring_direction_tag(d)`           | `RefactoringDirection → Text`    | 稳定审计标签。 |
| `adjunction_verdict_tag(v)`              | `AdjunctionVerdict → Text`       | 稳定审计标签（4 个分支）。 |
| `adjunction_verdict_is_accepted(v)`      | `AdjunctionVerdict → Bool`       | 当且仅当为 `Accepted` 分支时为真。 |
| `all_preservation_holds(coverages)`      | `List<PreservedCoverage> → Bool` | 当且仅当每条保持覆盖率记录均满足 `held_before ∧ held_after ∧ preserved_actual` 时为真。 |
| `all_gain_holds(coverages)`              | `List<GainedCoverage> → Bool`    | 当且仅当每条新增覆盖率记录均满足 `¬held_before ∧ held_after ∧ gained_actual` 时为真。 |
| `chain_acceptance_predicate(c)`          | `&ChainAnalysis → Bool`          | 当且仅当每一步均被接受且链非空时为真。 |

### 2.10 `core.architecture.yoneda` {#2-10-core-architecture-yoneda}

| 辅助函数 | 类型 | 用途 |
|---|---|---|
| `observation_observer_tag(o)`             | `ShapeObservation → Text`         | Shape 投影的稳定观察者类别标签。 |
| `agreement_status_tag(s)`                 | `AgreementStatus → Text`          | 稳定审计标签。 |
| `all_agreements_agree(agreements)`        | `List<ObserverAgreement> → Bool`  | 当且仅当每一项均为 `Agree` 时为真。 |
| `count_disagreements(agreements)`         | `List<ObserverAgreement> → Int`   | `YonedaVerdict.disagreement_count` 的镜像计算。 |
| `yoneda_verdict_equivalent_predicate(v)`  | `&YonedaVerdict → Bool`           | 当且仅当非空且所有一致项均为 `Agree` 时，`verdict.equivalent` 才可靠。AT-3 闭合还要求完整的规范五类观察者名册。 |

## 3. 可靠性锚点 {#3-soundness-pins}

**可靠性锚点（soundness pin）**是一个 Verum 侧函数，用于断言辅助函数的某项非平凡性质，且该性质仅可由辅助函数自身推导得出。锚点充当可执行规范——若辅助函数实现偏离其契约，它们会显式失败，并且它们构成了更强 Verum 级证明的自然基础。

### 3.1 `core.architecture.types` 中的锚点 {#3-1-pins-in-core-architecture-types}

```verum
public fn lifecycle_rank_strict_order_holds() -> Bool;
public fn stratum_l_abs_unique_inadmissible() -> Bool;
public fn foundation_canonical_inclusions_hold() -> Bool;
public fn tier_check_runs_nothing() -> Bool;
// CVE 架构规范原语（AP-033..AP-040 闭合）
public fn executability_sense_canonical_unique() -> Bool;   // §2.3.0 — 仅 StructuralReadiness
public fn cognitive_substrate_default_is_analytic() -> Bool; // §1.5 — AnalyticDecompositional
public fn formal_anchoring_default_is_chl() -> Bool;         // §4.5 — CurryHowardLawvere
public fn purpose_default_is_complete() -> Bool;             // §14.6 — 三个阈值全部设置
public fn fixpoint_class_tags_distinct() -> Bool;            // §16   — Banach/Tarski/Adamek/Custom 互不相同
public fn fixpoint_class_canonical_triples() -> Bool;        // §16   — 规范智能构造器
public fn seven_configurations_closure_exhaustive() -> Bool; // 27 单元 CveAxisMode³ 闭合
```

在正确实现上，每一项的求值结果均为 `true`；跨端锚点测试会执行这些函数。

### 3.2 `core.architecture.mtac` 中的锚点 {#3-2-pins-in-core-architecture-mtac}

```verum
public fn observer_roster_size_invariant() -> Bool;
public fn modal_temporal_disjoint() -> Bool;
public fn time_counterfactual_branches_isolated() -> Bool;
public fn adjunction_mirror_symmetry() -> Bool;
```

### 3.3 `core.architecture.anti_patterns` / `corpus` / `parse` 中的锚点 {#3-3-pins-in-core-architecture-antipatterns-corpus-parse}

```verum
public fn anti_pattern_roster_size_invariant() -> Bool;   // 46（32 基础 + 8 CVE-AH + 6 证明诚实性）
public fn corpus_invariant_roster_size_invariant() -> Bool;  // 4
public fn arch_module_field_count_invariant() -> Bool;    // 13
```

### 3.4 `core.architecture.counterfactual` / `adjunction` / `yoneda` 中的锚点 {#3-4-pins-in-core-architecture-counterfactual-adjunction-yoneda}

```verum
// counterfactual.vr
public fn invariant_status_uniqueness_pin() -> Bool;      // HoldsBoth 唯一稳定
public fn empty_invariants_unstable_pin() -> Bool;        // 空列表 => 不稳定

// adjunction.vr
public fn verdict_acceptance_uniqueness_pin() -> Bool;    // Accepted 唯一成功
public fn empty_chain_rejected_pin() -> Bool;             // 空链被拒绝

// yoneda.vr
public fn empty_agreements_not_equivalent_pin() -> Bool;  // 空 => 不等价
public fn agreement_status_disjoint_pin() -> Bool;        // Agree / Disagree 互不相交
```

## 4. 跨端对齐保证 {#4-cross-side-alignment-guarantee}

Verum 侧辅助函数镜像了 `verum_kernel::arch::*` 中的 Rust 侧计算。发生偏差会破坏架构类型检查器，因此 [`crates/verum_kernel/tests/k_arch_v_alignment.rs`](./cross-side-pin.md) 对两端进行锚定——检查变体数量、标签字符串和辅助函数是否存在——一旦出现任何分歧即令 CI 失败。

## 5. 为什么辅助函数是纯数据 {#5-why-the-helpers-are-pure-data}

如果一个性质的求值仅依赖于输入值本身——无需内核状态、无需 FFI、无需验证求解器、无需超出输入自身的 AST 遍历——则该性质称为*在纯数据上可判定的*。上述辅助函数均满足这一条件：

- `lifecycle_rank` 对变体进行匹配——9 个分支，常数时间。
- `stratum_is_admissible` 对变体进行匹配——4 个分支。
- `foundation_directly_subsumed_by` 对变体对进行匹配——有限情形分析。
- `tier_compatible_with` 本质上是相同形式，外加一个有界的内部 `tier_list_contains` 遍历。
- `cve_closure_degree` 统计三字段记录中 `Maybe.Some` 判别式的数量。
- `time_point_precedes` 对时间点对进行匹配——分支未来被显式标记为不可比。

*非*纯数据的部分包括：

- **能力流推理。** 确定函数体实际行使的能力集合需要遍历带类型的 AST。这保留在内核与 ATS-V 编译器阶段中（`AP-001 CapabilityEscalation`）。
- **边界不变量验证。** cog 实际的消息传递代码是否保持所声明的不变量属于函数体级性质，而非 Shape 级性质。
- **组合图环路检测。** 需要完整的模块图视图，而非单个 Shape。

这些部分仍保持为 `@kernel_discharge(...)` 公理。基本原则是：*如果*某个性质仅凭表面类型即可判定，它就成为 `public fn`；否则，它保留为内核消解公理。

## 6. 辅助类型化属性 {#6-auxiliary-typed-attributes}

除 `@arch_module(...)` 之外，`verum_kernel::arch_parse` 还提供了四个辅助类型化属性的解析器，以专注且正交的注解补充主载体。这四个属性均使用标准的 Verum 属性语法（`@name` 或带 `named_arg_list` 的 `@name(...)`）——没有引入任何新的语法产生式。

### 6.1 `@bridge_tier(from: Tier.X, to: Tier.Y)` {#6-1-bridgetier-from-tier-x-to-tier-y}

为被标注的函数解除 `AP-004 TierMixing` 禁令。桥接并不会消除跨层级转换的开销；它仅声明这种转换是有意为之，以便审计编年史能够记录每一处跨层级转换供审查使用。

```verum
@bridge_tier(from: Tier.Aot, to: Tier.Interp)
public fn dump_for_debug(tx: Tx) -> ();
```

内核侧类型为 `verum_kernel::arch::BridgeTier`；解析器为 `verum_kernel::arch_parse::parse_bridge_tier`。无操作桥接（`from == to`）可通过解析，但会被架构检查器标记。

### 6.2 `@deterministic` {#6-2-deterministic}

一个无参数的标记属性，声明函数在跨运行、跨主机、跨时钟域的相同输入下必须产生完全相同的输出。该属性由 `AP-015 DeterministicViolation` 消费：在被标记的函数内调用非确定性原语（`Random`、系统时钟、文件系统元数据、网络）会触发该违规。

```verum
@deterministic
public fn hash_block(block: &Block) -> Bytes32;
```

由 `verum_kernel::arch_parse::parse_deterministic` 解析（携带参数会被以 `ArchParseError.InvalidValue` 拒绝）。确定性是回放验证与确定性模拟测试的基础。

### 6.3 `@mtac_decision(point, by_observer, proposition, modality)` {#6-3-mtacdecision-point-byobserver-proposition-modality}

通过 `verum_kernel::arch_parse::parse_mtac_decision` 将类型化的模态-时序架构演算声明附加到函数或 cog 上。每个 `MtacDecisionAttr` 都是一个带有时间点索引、由观察者见证、具模态类型的架构承诺。

```verum
@mtac_decision(
    point:       TimePoint.Now,
    by_observer: Observer.Auditor,
    proposition: ArchProposition.FoundationStable,
    modality:    ModalAssertion.Necessity,
)
public fn checkout_payment(amount: Money) -> Result<Receipt, Error>;
```

这四个字段均为必填项；缺少任意一个都会引发 `ArchParseError.MissingRequired`。属性解析器接受无参变体拼写形式（`TimePoint.Now`、全部五种规范 `Observer` 变体、`ArchProposition.FoundationStable` / `PublicApiUnchanged`，以及全部六种 MAL 模态 `Necessity`、`Possibility`、`Eventually`、`Always`、`Until`、`Counterfactual` / `CounterfactualImpl`）。

### 6.4 `@arch_corpus(invariants, foundation_bridges)` {#6-4-archcorpus-invariants-foundationbridges}

用于跨 cog 不变量的作用域属性，由 `verum_kernel::arch_parse::parse_arch_corpus` 解析。`@arch_module(...)` 描述单个 cog 的 Shape，而 `@arch_corpus(...)` 则描述在整个语料库上成立的性质。

```verum
@arch_corpus(
    invariants: [
        CorpusInvariant.NoCircularDependencies,
        CorpusInvariant.FoundationConsistency,
        CorpusInvariant.NoLAbsClaim,
        CorpusInvariant.CapabilityClosure,
    ],
    foundation_bridges: [
        ("legacy.zfc_module", "zfc_to_hott_bridge_corpus"),
    ],
)
module my_app.corpus_root;
```

两个字段均为可选项；缺省时分别默认为规范四项名册和未声明桥接。`foundation_bridges` 声明会为指定名称对授权跨基础组合（防止触发 `AP-005 FoundationDrift`）。

## 7. 基础标签——使用约定 {#7-foundation-tag-usage-convention}

`Foundation` 枚举有七个成员，其中 `ZfcTwoInacc` 是整个标准库语料库的默认基础标签。其余变体具有由元理论定义的精确角色：

| 标签 | 使用时机 |
|---|---|
| `Foundation.ZfcTwoInacc` | **默认值。** 该 cog 的 `.vr` 源码是在 Verum 的标准元理论（ZFC + 2 个强不可达基数）中实现的。标准库 cog 使用该标签，包括 `core/math/hott.vr` 和 `core/math/cubical.vr`——它们暴露 HoTT/立方原语，但其自身是在 ZFC 中实现的。 |
| `Foundation.Hott`、`.Cubical`、`.Mltt`、`.Cic`、`.Eff` | **保留项。** 供其 `.vr` 源码语义必须依赖所指定基础才能保证可靠性的 cog 使用——即这些 cog (a) 使用该基础特有的构造（例如将单价性作为定义相等而非公理），且 (b) 具有其真值依赖于该基础自身公理的精化谓词。保留这些变体是为了支持包容关系图（`foundation_directly_subsumed_by`）及多基础可扩展性。 |
| `Foundation.CustomFoundation(name, framework_corpus)` | 用于通过 `@framework(corpus, ...)` 注册机制引入的用户自定义基础。 |

**架构锚点（`AP-023 FoundationForgery`）**：当 `.vr` 源码实际上是在 ZFC 中实现时，若给 cog 标注 `Foundation.Hott`（或任何非 `ZfcTwoInacc` 变体），这本身即构成缺陷。当声明的基础与引用的公理不匹配时，架构检查器会报出 `AP-023`。

因此，`Foundation.ZfcTwoInacc` 标签恰当地适用于 `core/math/hott.vr`（及其相关模块），因为其实现是 ZFC 可靠的；下游 cog 通过 `@framework(hott, "...")` 注解引用 HoTT 公理并不会改变这一点——它们只是为可信边界审计添加了引用元数据。

## 8. 变体命名说明——`Tier.Check` {#8-variant-naming-note-tier-check}

`core.architecture.types.Tier` 与 `verum_kernel::arch::Tier` 均将仅做类型检查的执行层级命名为 `Check`（而非 `TierCheck`）。内核解析器 `verum_kernel::arch_parse::parse_tier` 在 `@arch_module(at_tier: Tier.Check)` 中接受 `Tier.Check`，并以 `ArchParseError.UnknownVariant { kind: "Tier", value: "TierCheck" }` 拒绝 `Tier.TierCheck`。跨端对齐测试 `pin_tier_variants_aligned` 强制保证两端均保留标识符 `Check`。
