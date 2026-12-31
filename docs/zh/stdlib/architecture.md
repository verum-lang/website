---
sidebar_position: 4
title: "architecture（架构类型系统）"
description: "ATS-V 架构类型系统标准库 —— 规范原语、智能构造函数、CVE 规范类型、46 项反模式目录、MTAC，以及反事实分析、伴随、米田、组合、语料库与阶段编排模块。"
status: partial
status_detail: "core-tests/architecture 中全部 11 个子模块测试套件（types、parse、capability_ontology、anti_patterns、mtac、counterfactual、adjunction、yoneda、composition、corpus 与 phase）的解释器一致性测试均已通过。内核解除桥接与原生 AOT 一致性另行跟踪。"
locale: "zh"
canonicalId: "stdlib/architecture"
canonicalSha256: "d2b13755a638b494"
slug: "/zh/docs/stdlib/architecture"
---

# `core.architecture` — ATS-V 架构类型系统 {#core-architecture-ats-v-architectural-type-system}

`core.architecture` 是**架构类型系统（ATS-V）**的 Verum 原生库端。它镜像了 `crates/verum_kernel/src/arch*.rs` 中的证明内核原语，并由 `crates/verum_kernel/tests/k_arch_v_alignment.rs` 中的双端对齐测试套件固定以防止漂移。

- **Ring 层级：** 位于 `core/rings.toml` 的 Ring 5（`domain`）。
- **挂载路径：** `core.architecture`（重新导出 `types`、`capability_ontology`、`anti_patterns`、`mtac`、`counterfactual`、`adjunction`、`yoneda`、`composition`、`corpus`、`phase` 与 `parse` 中的类型、纯辅助函数以及内核解除桥接）。
- **何时选择 `core.architecture` 而非替代方案：** 使用 `@arch_module(...)` 与 `core.architecture` 声明并检查 cog 级别的架构边界、能力、基础理论、生命周期和重构不变量。如需运行时依赖注入，请使用 [`core.context`](/zh/docs/stdlib/context)；如需证明证书与策略解除，请使用 [`core.proof`](/zh/docs/stdlib/proof)。

## 复用优先于发明的纪律 {#reuse-over-invention-discipline}

ATS-V 不引入独立的类型系统或新的文法产生式，而是构建于三项现有的 Verum 机制之上：

1. **一个类型化属性** —— `@arch_module(...)` —— 通过 `grammar/verum.ebnf` 中的标准属性参数语法进行解析。
2. **本标准库** —— 镜像内核侧原语的普通 Verum 和类型、记录以及纯函数。
3. **内核解除桥接** —— `@kernel_discharge("<intrinsic>")` 公理，遵循与 `core.verify.separation_soundness` 和 `core.verify.codegen_soundness` 相同的模式，将不可判定的静态分析绑定到证明内核。

亚结构使用纪律（`Linear`、`Affine`、`Relevant`、`Unrestricted`）通过 `@quantity(...)` 正交地附着在绑定位置，而不会复制 `Capability` 变体。

## 选择 ATS-V 子模块 {#choosing-an-atsv-submodule}

| 需求 | 选用模块 | 主要接口 |
| --- | --- | --- |
| 声明模块能力、边界、层级、分层与生命周期 | `core.architecture.types`、`core.architecture.parse` | `Capability`、`capability_*`、`Boundary`、`Foundation`、`Tier`、`MsfsStratum`、`Lifecycle`、`arch_module_canonical_fields`、`ArchParseError` |
| 注册自定义能力或检视 46 项反模式目录 | `core.architecture.capability_ontology`、`core.architecture.anti_patterns` | `CapabilityRegistration`、`ATS_V_CANONICAL_CAPABILITIES`、`AntiPatternCode`、`AntiPatternViolation`、`anti_pattern_code_str` |
| 对架构演进、反事实权衡与伴随重构进行建模 | `core.architecture.mtac`、`core.architecture.counterfactual`、`core.architecture.adjunction` | `ArchEvolution`、`ModalAssertion`、`CounterfactualReport`、`Refactoring`、`AdjunctionVerdict`、`RefactoringChain` |
| 验证五观察者米田等价、类型化 `A ⊗ B` 组合与语料库不变量 | `core.architecture.yoneda`、`core.architecture.composition`、`core.architecture.corpus`、`core.architecture.phase` | `YonedaVerdict`、`CompositionResult`、`CorpusInvariant`、`CorpusReport`、`ArchPhaseReport` |
| 运行时依赖注入或形式化证明证书解除 | [`core.context`](/zh/docs/stdlib/context)、[`core.proof`](/zh/docs/stdlib/proof) | `context` / `provide` / `using [...]`、`ProofCertificate` |

## 快速开始 {#quick-start}

```verum
@arch_module(
    exposes: [Capability.Network(NetProtocol.Http2, NetDirection.Inbound)],
    requires: [Capability.Persist(PersistenceMedium.DatabaseMedium("postgres/main"))],
    at_tier: Tier.Aot,
    foundation: Foundation.ZfcTwoInacc,
    stratum: MsfsStratum.LFnd,
    lifecycle: Lifecycle.Definition
)
module example.order_gateway;

mount core.architecture.types.{
    Foundation,
    Lifecycle,
    MsfsStratum,
    capability_http2_inbound,
    capability_persist_database,
    capability_tag,
    foundation_directly_subsumed_by,
    lifecycle_rank,
    stratum_is_admissible,
};
mount core.architecture.anti_patterns.{AntiPatternCode, anti_pattern_code_str};

fn main() {
    let ingress = capability_http2_inbound();
    let db = capability_persist_database("postgres/main");
    assert_eq(capability_tag(ingress), "network");
    assert_eq(capability_tag(db), "persist");
    assert(stratum_is_admissible(MsfsStratum.LFnd));
    assert(!stratum_is_admissible(MsfsStratum.LAbs));
    assert(foundation_directly_subsumed_by(Foundation.Mltt, Foundation.Cic));
    assert(lifecycle_rank(Lifecycle.Theorem("v1")) > lifecycle_rank(Lifecycle.Definition));
    assert_eq(anti_pattern_code_str(AntiPatternCode.CapabilityEscalation), "ATS-V-AP-001");
    print("architecture invariants ok\n");
}
```

## 模块声明、属性语法与覆盖检查 {#module-declarations-attribute-syntax-and-coverage}

### 强制检查范围 {#enforcement-scope}

- **标准库覆盖门禁：** `core/` 下的 `@arch_module(...)` 证明（attestation）覆盖已完整——每个带有 `module core;` 或 `module core.<path>;` 文件头的 `.vr` 文件都声明了单个可有效解析的 `@arch_module(...)` 模块边界，由 `crates/verum_kernel/tests/k_arch_v_alignment.rs` 中的双端对齐测试 `pin_universal_arch_module_coverage_in_core` 持续强制检查。
- **排除或拒绝的情况：** 不含 `module core...;` 文件头的文件不受该标准库覆盖门禁检查。注释中提及的 `@arch_module`、放在函数上的属性以及放在内联子模块上的属性均不计为文件级声明。同一模块边界上重复的 `@arch_module(...)` 属性或同一属性内重复的字段名都会被作为重复声明拒绝。
- **未注解的用户模块：** 在编译期间，未带 `@arch_module(...)` 声明的模块将获得 `shape_default_for_unannotated()`，并在软模式（`strict: false`）下空泛地通过检查。
- **检查范围：** 该覆盖门禁仅验证属性的存在性与参数语法；它并不确立模块架构分析的功能正确性或完备性。

### 属性参数语法（`:` 与 `=`） {#attribute-argument-syntax-vs}

规范的 `@arch_module(...)` 语法使用冒号分隔的命名参数（`field: value`）：

```verum
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum: MsfsStratum.LFnd,
    lifecycle: Lifecycle.Definition
)
module core.architecture.types;
```

内核属性解析器（`crates/verum_kernel/src/arch_parse.rs`）同样接受等号分隔的命名参数（`field = value`），例如：

```verum
@arch_module(lifecycle = Lifecycle.Definition)
module core.sys.windows.winerror;
```

两种形式均映射到相同的 13 字段解析器分派。不带字段名的位置参数总是以 `ArchParseError.InvalidValue` 被拒绝。

### 作者意图与 `Lifecycle.Definition` {#authored-intent-and-lifecycle-definition}

`Lifecycle.Definition` 标识的是定义而非已证定理。切勿仅仅为了满足覆盖检查而添加定理标签、保留不变量或证明见证，只应添加模块实际提供的约束与证据。特别是，省略 `requires` 或 `exposes` 字段会在 `ModuleShape.capability_fields`（`CapabilityFieldPresence`）中记录 `false` 并且不施加任何作者约束，而显式空列表（`requires: []`）会记录 `true` 并将该接口约束为空。

声明仍须结合编译器解析出的操作、可用的分析输入以及任何独立检查过的证据一并解释。关于声明、推导依赖与证明义务的不同角色，请参见[推导与固定架构](/zh/docs/architecture-types/ats-v2-direction)。

## 模块清单 {#module-roster}

| 文件 | 职责 |
| --- | --- |
| `types.vr` | 规范原语（`Capability`、`Boundary`、`Lifecycle`、`Foundation`、`Tier`、`MsfsStratum`、`VerifyStrategy`、`CveClosure`、`CveAxisMode`、`ModuleShape`、`CapabilityFieldPresence`、`CapabilitySchema`、`ShapeDeclarations`）、`capability_*` 智能构造函数、CVE 规范类型以及纯辅助函数 |
| `parse.vr` | `@arch_module(...)` 解析错误类型（`ArchParseError`）与 13 字段规范清单（`arch_module_canonical_fields`） |
| `capability_ontology.vr` | 自定义能力注册表（`CapabilityRegistration`、`ATS_V_CANONICAL_CAPABILITIES`） |
| `anti_patterns.vr` | 46 项反模式目录（`AntiPatternCode`、`AntiPatternViolation`、`Severity`、`DiagnosticContext`）、纯清单辅助函数以及内核解除桥接 |
| `mtac.vr` | 模态-时序架构演算（`TimePoint`、`Decision`、`DecisionOption`、`Observer`、`ArchProposition`、`ModalAssertion`、`ArchEvolution`、`ComplexityClass`、`Reversibility`、`CounterfactualPair`、`AdjunctionWitness`） |
| `counterfactual.vr` | 非破坏性反事实推理（`ArchMetric`、`MetricValue`、`InvariantStatus`、`MetricComparison`、`InvariantEvaluation`、`CounterfactualReport`） |
| `adjunction.vr` | 重构伴随分析器（`CanonicalAdjunction`、`RefactoringDirection`、`Refactoring`、`AdjunctionVerdict`、`PreservedCoverage`、`GainedCoverage`、`AdjunctionAnalysis`、`RefactoringChain`、`ChainAnalysis`） |
| `yoneda.vr` | 米田等价检查器（`ShapeObservation`、`AgreementStatus`、`ObserverAgreement`、`YonedaVerdict`） |
| `composition.vr` | 类型化 `A ⊗ B` 组合（`CompositionResult`）与结合律桥接 |
| `corpus.vr` | 跨 cog 不变量（`CorpusInvariant`、`CorpusViolation`、`CorpusReport`） |
| `phase.vr` | 编译阶段编排器接口（`ModuleArchResult`、`ArchPhaseReport`、`CompositionStep`、`CompositionVerificationReport`） |
| `mod.vr` | 伞形根模块与重导出 |

## 规范 `@arch_module` 字段与解析错误（`parse.vr`） {#canonical-archmodule-fields-and-parser-errors-parse-vr}

`arch_module_canonical_fields()` 返回 `@arch_module(...)` 内接受的精确 13 个字段名，并由 `arch_module_field_count_invariant()` 固定。

| 字段 | 接受的值形态 | 含义 |
| --- | --- | --- |
| `exposes` | `List<Capability>` | 模块对外暴露的能力 |
| `requires` | `List<Capability>` | 需要从对等模块获取的能力 |
| `preserves` | `List<BoundaryInvariant>` | 跨越内部调用时遵循的边界不变量 |
| `consumes` | `List<Text>` | 线性/仿射资源预算，格式为 `<resource_kind>/<positive_int> <unit>`（`bytes`、`ops`、`ms` 或 `ns`） |
| `at_tier` | `Tier` | 允许的执行层级（`Interp`、`Aot`、`Gpu`、`Check` 或 `MultiTier([...])`） |
| `foundation` | `Foundation` | 元理论基础配置（默认为 `Foundation.ZfcTwoInacc`） |
| `stratum` | `MsfsStratum` | 在 MSFS 模空间中的位置（默认为 `MsfsStratum.LFnd`；禁止使用 `LAbs`） |
| `lifecycle` | `Lifecycle` | 认识论成熟阶段 |
| `cve_closure_C` | `Text` | 构造性见证路径（`CveClosure` 的 K/C 轴） |
| `cve_closure_V_strategy` | `VerifyStrategy` | 验证阶梯步骤（`CveClosure` 的 V 轴） |
| `cve_closure_E` | `Text` | 可执行入口点或审计命令（`CveClosure` 的 E 轴） |
| `composes_with` | `List<Text>` | 与当前 cog 组合的对等模块路径 |
| `strict` | `Bool` | 严格模式开关（设为 `true` 时将缺失 CVE 闭包及软警告转为硬错误） |

### `ArchParseError` {#archparseerror}

`core.architecture.parse` 暴露了五变体枚举 `ArchParseError`——实现了 `Display`、`Debug`、`PartialEq` 与 `Eq`——以及 `arch_parse_error_tag(e: ArchParseError) -> Text`：

| 变体 | `arch_parse_error_tag` | 触发时机 |
| --- | --- | --- |
| `UnknownField { name: Text, suggestion: Maybe<Text> }` | `"unknown_field"` | 字段名不在 13 个字段清单内（在可用时附带相近拼写建议） |
| `InvalidValue { field: Text, expected: Text }` | `"invalid_value"` | 参数值的 AST 形态错误或以位置参数传入 |
| `MissingRequired { field: Text }` | `"missing_required"` | 在严格模式下省略了必填字段 |
| `UnknownVariant { kind: Text, value: Text }` | `"unknown_variant"` | 未识别的 `ResourceTag`、`ExecTarget`、`PrivilegeRealm`、`Tier` 等变体名 |
| `NotAnArchModuleAttribute` | `"not_an_arch_module_attribute"` | 传入解析器的表达式不是 `@arch_module(...)` 调用 |

在内核侧（`crates/verum_kernel/src/arch_parse.rs`），重复的 `@arch_module` 属性或单个属性内重复的字段名还会被额外以重复声明错误拒绝。

## 规范原语与智能构造函数（`types.vr`） {#canonical-primitives-and-smart-constructors-types-vr}

### 能力与标签族 {#capabilities-and-tag-families}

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
    | CustomCapability(Text);
```

配套标签类型：

- `ResourceTag`：`Database(Text)`、`File(Text)`、`Memory(Text)`、`Config(Text)`、`Logger`、`Random`、`CustomResource(Text)`。
- `ExecTarget`：`Ffi(Text, Text)`、`Syscall(Int)`、`Program(Text)`、`CustomTarget(Text)`。
- `PrivilegeRealm`：`Admin`、`Root`、`Audit`、`CustomRealm(Text)`。
- `TaskLifetime`：`ScopedToParent`、`Detached`、`Deadlined(Int)`。
- `ExpirationPolicy`：`AtUnixTime(Int)`、`AfterDuration(Int)`（毫秒）、`OnEvent(Text)`，并提供辅助函数 `expiration_after_duration(d: &core.time.duration.Duration) -> ExpirationPolicy` 与 `expiration_at_seconds(unix_seconds: Int) -> ExpirationPolicy`。
- `PersistenceMedium`：`Disk(Text)`、`DatabaseMedium(Text)`、`DistributedLog(Text)`。
- `NetProtocol`：`Tcp`、`Udp`、`Unix`、`Tls`、`Quic`、`Http`、`Http2`、`Http3`、`Grpc`、`WebSocket`、`Mqtt`、`Amqp`。
- `NetDirection`：`Inbound`、`Outbound`、`Bidirectional`。
- `CapabilitySchema { description: Text, transfers_privilege: Bool, subsumed_by: List<Text> }`，以及保守回退构造函数 `capability_schema_inferred_default()`。

#### `Capability` 智能构造函数（`capability_*`） {#capability-smart-constructors-capability}

| 构造函数 | 签名 | 等价 `Capability` 值 |
| --- | --- | --- |
| `capability_time_bounded` | `fn(d: &core.time.duration.Duration) -> Capability` | `Capability.TimeBound(ExpirationPolicy.AfterDuration(d.as_millis()))` |
| `capability_spawn_structured` | `fn() -> Capability` | `Capability.Spawn(TaskLifetime.ScopedToParent)` |
| `capability_spawn_detached` | `fn() -> Capability` | `Capability.Spawn(TaskLifetime.Detached)` |
| `capability_spawn_deadlined` | `fn(d: &core.time.duration.Duration) -> Capability` | `Capability.Spawn(TaskLifetime.Deadlined(d.as_millis()))` |
| `capability_persist_database` | `fn(connection_tag: Text) -> Capability` | `Capability.Persist(PersistenceMedium.DatabaseMedium(connection_tag))` |
| `capability_persist_disk` | `fn(path: Text) -> Capability` | `Capability.Persist(PersistenceMedium.Disk(path))` |
| `capability_persist_log` | `fn(topic: Text) -> Capability` | `Capability.Persist(PersistenceMedium.DistributedLog(topic))` |
| `capability_http_inbound` | `fn() -> Capability` | `Capability.Network(NetProtocol.Http, NetDirection.Inbound)` |
| `capability_http2_inbound` | `fn() -> Capability` | `Capability.Network(NetProtocol.Http2, NetDirection.Inbound)` |
| `capability_http3_inbound` | `fn() -> Capability` | `Capability.Network(NetProtocol.Http3, NetDirection.Inbound)` |
| `capability_http_outbound` | `fn() -> Capability` | `Capability.Network(NetProtocol.Http, NetDirection.Outbound)` |
| `capability_grpc_inbound` | `fn() -> Capability` | `Capability.Network(NetProtocol.Grpc, NetDirection.Inbound)` |
| `capability_websocket_inbound` | `fn() -> Capability` | `Capability.Network(NetProtocol.WebSocket, NetDirection.Inbound)` |

### 边界、基础理论、层级、分层与生命周期 {#boundaries-foundations-tiers-strata-and-lifecycles}

```verum
public type Boundary is {
    messages_in:        List<MessageType>,
    messages_out:       List<MessageType>,
    capability_handoff: List<Capability>,
    invariants:         List<BoundaryInvariant>,
    wire_encoding:      WireEncoding,
    physical_layer:     BoundaryPhysicalLayer,
};

public type Foundation is
    | ZfcTwoInacc
    | Hott
    | Cubical
    | Cic
    | Mltt
    | Eff
    | CustomFoundation(Text, Text);

public type Tier is
    | Interp
    | Aot
    | Gpu
    | Check
    | MultiTier(List<Tier>);

public type MsfsStratum is
    | LFnd
    | LCls
    | LClsTop
    | LAbs;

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

- **边界辅助类型：** `MessageType`（`TypedMessage(Text, Text)`、`CapabilityTransfer(Text)`、`ControlFrame(Text)`、`RawMessage`）、`BoundaryInvariant`（`AllOrNothing`、`DeterministicSerialisation`、`AuthenticatedFirst`、`BackpressureHonoured`、`CustomInvariant(Text)`）、`WireEncoding`（`VerumNative`、`ProtoBuf(Text)`、`JsonEncoding(Text)`、`MsgPack`、`RawBytes`）以及 `BoundaryPhysicalLayer`（`Intracrate`、`Intracess`、`Ipc`、`NetworkLayer`）。
- **基础理论包含关系（`foundation_directly_subsumed_by`）：** 对所有非自定义变体满足自反性，此外还包含无需桥接的两个规范包含关系 —— `Mltt` 包含于 `Cic`，以及 `Hott` 包含于 `Cubical`。跨范式组合（例如 `ZfcTwoInacc` 与 `Hott`）需要显式的 `@framework(bridge_corpus, ...)`。在以标准 Verum（`ZfcTwoInacc`）实现的代码上标注 `Foundation.Hott` 或 `Foundation.Cubical` 会触发 `FoundationForgery`（`ATS-V-AP-023`）。
- **层级兼容性（`tier_compatible_with`）：** 对 `Interp`、`Aot` 和 `Gpu` 满足自反性，并对 `MultiTier` 进行集合成员检查。`Tier.Check`（仅类型检查）与任何可执行层级都不兼容。
- **分层可采纳性（`stratum_is_admissible`）：** 对 `LFnd`、`LCls` 与 `LClsTop` 为 `true`；仅对 `LAbs` 为 `false`（声明 `LAbs` 会触发 `ATS-V-AP-011`）。
- **生命周期偏序等级（`lifecycle_rank` 与 `lifecycle_cve_glyph`）：**
  `Theorem`（等级 6，`"T"`）`>` `Definition` / `Conditional`（等级 5，`"D"` / `"C"`）`>` `Postulate`（等级 4，`"P"`）`>` `Plan`（等级 3，`"Plan"`）`>` `Hypothesis`（等级 2，`"H"`）`>` `Interpretation`（等级 1，`"I"`，在成熟语料库中被 `lifecycle_is_mature_corpus_forbidden` 拒绝）`>` `Retracted` / `Obsolete`（等级 0，`"✗"` / `"O"`）。
- **CVE 闭包（`VerifyStrategy`、`CveClosure`、`CveAxisMode`）：** `VerifyStrategy` 通过 `verify_strategy_rank` 将九种策略从 `Runtime`（0）经 `Static`、`Fast`、`Formal`、`Proof`、`Thorough`、`Reliable`、`Certified` 排序至 `Synthesize`（8）。`cve_closure_degree(cve)` 统计已填充的轴数（`0..=3`），而 `cve_closure_is_fully_closed(cve)` 当且仅当三个轴均已设置时成立。`CveAxisMode`（`Positive`、`Partial`、`Absent`）与 `seven_configurations_closure_witness(c, v, e)` 将 27 格配置空间中的每个三元组映射到其规范的构造性生命周期符号（`"[T]"`、`"[C]"`、`"[H]"` 或 `"[I]"`）。

### `ModuleShape` 与纯健全性锚定 {#moduleshape-and-pure-soundness-pins}

`ModuleShape` 是由 `@arch_module(...)` 构建的聚合指纹（包含 `exposes`、`requires`、`capability_fields: CapabilityFieldPresence`、`preserves`、`consumes`、`at_tier`、`foundation`、`stratum`、`cve_closure`、`lifecycle`、`composes_with`、`strict` 以及 `declarations: Maybe<ShapeDeclarations>`）。纯标签辅助函数（`tier_tag`、`stratum_tag`、`foundation_tag`、`lifecycle_tag`、`verify_strategy_tag`、`capability_tag`、`cve_axis_mode_tag`）与可判定不变量锚定（`lifecycle_rank_strict_order_holds`、`stratum_l_abs_unique_inadmissible`、`foundation_canonical_inclusions_hold`、`tier_check_runs_nothing`、`seven_configurations_closure_exhaustive`）直接在 Verum 中运行，无需跨越至内核。

## CVE 规范类型（`types.vr`） {#cve-specification-types-types-vr}

`core.architecture.types` 将可选地封装在 `ShapeDeclarations`（可通过 `shape_declarations_empty()` 构造空值）中的 CVE 架构定律原语操作化：

| 类型 | 变体 / 字段 | 纯辅助函数与语义 |
| --- | --- | --- |
| `ExecutabilitySense` | `StructuralReadiness` \| `CurrentExecution` \| `PostFactumChronicle` | `executability_sense_tag`、`executability_sense_is_canonical_e`、`executability_sense_canonical_unique`。只有 `StructuralReadiness` 是 CVE-E 轴的规范内容。 |
| `CognitiveSubstrate` | `AnalyticDecompositional` \| `HolisticRelational` \| `ActionCentric` \| `TraditionTransmitting` | `cognitive_substrate_tag`、`cognitive_substrate_default`（`AnalyticDecompositional`）、`cognitive_substrate_default_is_analytic`。未显式披露基底的严格模式 `[T]` cog 会触发 `ATS-V-AP-038`。 |
| `FormalAnchoring` | `CurryHowardLawvere` \| `AutomataTheory` \| `ControlTheory` \| `DistributedProtocols` \| `FunctionalSystems` \| `InstitutionalDesign` \| `CustomAnchoring(Text)` | `formal_anchoring_tag`、`formal_anchoring_default`（`CurryHowardLawvere`）、`formal_anchoring_default_is_chl`。未锚定的非 CHL 声明会触发 `ATS-V-AP-039`。 |
| `CveThresholdK` | `FullWitness` \| `TypedSchema` \| `ReferenceImplBounded` | `cve_threshold_k_tag` —— 充分的构造性轴阈值 |
| `CveThresholdV` | `FullFormalProof` \| `TypecheckPlusTests` \| `NamedCertification` | `cve_threshold_v_tag` —— 充分的验证轴阈值 |
| `CveThresholdE` | `StructurallyReady` \| `DeployedInOneEnv` \| `FunctorialOnly` | `cve_threshold_e_tag` —— 充分的结构就绪度阈值 |
| `Purpose` | `{ role: Text, k_min: CveThresholdK, v_min: CveThresholdV, e_min: CveThresholdE }` | `purpose_default()`、`purpose_default_is_complete()`。一旦达到阈值即终止严格审计；在严格模式下省略它会触发 `ATS-V-AP-037`（`BoundlessAudit`）。 |
| `DefectKind` | `FalseRejection` \| `FalseAcceptance` \| `InterLayerLeak` \| `OtherDefect(Text)` | `defect_kind_tag` |
| `Resolution` | `L4Revision` \| `L2Refinement` \| `OtherResolution(Text)` | `resolution_tag`（`L4Revision` 修改架构定律；`L2Refinement` 细化方法论） |
| `ArchitecturalDefect` | `{ short_name, arch_version, submitted_on, submitter, kind, witness_artefact, application_context, observed_result, expected_result, proposed_resolution }` | 用于针对架构本身提交的缺陷的结构化溯源记录 |
| `FixpointClass` | `{ category: FixpointCategory, endomorphism_class: EndomorphismClass, theorem: FixpointTheorem }` | 泛性质不动点分类器，提供智能构造函数 `fixpoint_class_banach()`、`fixpoint_class_tarski()`、`fixpoint_class_adamek()`、`fixpoint_class_custom_fixpoint(citation)`、`fixpoint_class_tag`、`fixpoint_class_is_canonical`、`fixpoint_class_tags_distinct`、`fixpoint_class_canonical_triples` |
| `SelfReferenceWitness` | `{ operator: Text, fixed_point: Text, fixpoint_class: FixpointClass }` | 将自指模块形态重新表述为 `(T_X, Fix(T_X))`；在自指形态上缺少它会触发 `ATS-V-AP-040`（`SelfReferenceWithoutOperator`）。测试占位符：`self_reference_witness_unspecified()`。 |

`FixpointCategory` 包含变体 `CompleteMetricSpace`、`CompleteLattice`、`CocompleteCategory` 与 `CustomCategory(Text)`；`EndomorphismClass` 包含 `Contracting`、`Monotone`、`ContinuousFunctor` 与 `CustomEndomorphismClass(Text)`；`FixpointTheorem` 包含 `Banach`、`Tarski`、`Adamek` 与 `Custom(Text)`。

## 自定义能力本体（`capability_ontology.vr`） {#custom-capability-ontology-capabilityontology-vr}

在 `@arch_module(...)` 声明中使用的每一个 `Capability.CustomCapability(name)` 都必须出现在 `ATS_V_CANONICAL_CAPABILITIES`（或语料库扩展的注册表）中。未注册的自定义名称无法通过能力本体检查，从而防止 cog 在行内捏造特权标签。

```verum
public type CapabilityRegistration is {
    name:                Text,
    description:         Text,
    transfers_privilege: Bool,
    deprecation:         Maybe<Text>,
};
```

### `ATS_V_CANONICAL_CAPABILITIES` {#atsvcanonicalcapabilities}

| `name` | `transfers_privilege` | 说明 |
| --- | --- | --- |
| `"logger"` | `false` | 用于发射日志记录的结构化日志接收端 |
| `"metrics"` | `false` | 计数器、仪表盘与直方图的指标发射器 |
| `"tracing"` | `false` | 分布式追踪跨度（span）发射器 |
| `"config_read"` | `false` | 对配置存储的只读访问 |
| `"config_admin"` | `true` | 管理员级别的配置修改 |
| `"supervisor_spawn"` | `false` | 在结构化监督树中派生子任务 |
| `"kernel_intrinsic"` | `true` | 通过 `@kernel_discharge` 调用内核内建原语 |

所有规范条目当前的 `deprecation` 均为 `Maybe.None`。

## 反模式清单（`anti_patterns.vr`） {#anti-pattern-roster-antipatterns-vr}

`AntiPatternCode` 枚举了跨越五个频段的 46 种规范反模式，每种反模式都由 `anti_pattern_code_str` 映射到稳定的 `ATS-V-AP-NNN` 编码，并由 `anti_pattern_name` 映射到短标识符。`anti_pattern_full_roster()` 返回全部 46 个条目（由 `anti_pattern_roster_size_invariant()` 固定），`anti_pattern_is_proof_honesty` 则标识证明诚实性频段。

| 频段 | 编码范围 | 代表性模式 |
| --- | --- | --- |
| 能力与组合核心 | `ATS-V-AP-001`..`010` | `CapabilityEscalation`、`CapabilityLeak`、`DependencyCycle`、`TierMixing`、`FoundationDrift`、`RegisterMixing`、`TxStraddling`、`ResourceStraddling`、`LifecycleRegression`、`CveIncomplete` |
| 边界、生命周期与本体扩展 | `ATS-V-AP-011`..`026` | `AbsoluteBoundaryAttempt`、`InvariantViolation`、`DanglingMessageType`、`UnauthenticatedCrossing`、`DeterministicViolation`、`CapabilityDuplication`、`OrphanCapability`、`MissingHandoff`、`FoundationDowngrade`、`TimeBoundLeakage`、`PersistenceMismatch`、`CapabilityLaundering`、`FoundationForgery`、`TransitiveLifecycleRegression`、`DeclarationDrift`、`FoundationContentMismatch` |
| MTAC 模态-时序分支 | `ATS-V-AP-027`..`032` | `TemporalInconsistency`、`CounterfactualBrittleness`、`MissedAdjoint`、`UniversalPropertyViolation`、`PhantomEvolution`、`YonedaInequivalentRefactor` |
| CVE 表述规范频段 | `ATS-V-AP-033`..`040` | `RetractedCitationUse`、`HypothesisWithoutMaturationPlan`、`InterpretationInMatureCorpus`、`ObserverImpersonation`、`BoundlessAudit`、`ImplicitSubstrate`、`AnchoringOverextension`、`SelfReferenceWithoutOperator` |
| 证明诚实性与反奖励作弊频段 | `ATS-V-AP-041`..`046` | `VacuousContract`、`SilentAdmitLeak`、`BareBoolWitnessField`、`MissingNonVacuityWitness`、`UncertifiedBuiltinOrAxiom`、`MissingNegativeControl` |

每个 `AntiPatternViolation` 都携带 `code`、`severity: Severity`（`Error`、`Warning` 或 `Hint`，由 `severity_tag` 标记）、`summary`、`human_message` 以及 `auto_fix_suggestion: Maybe<Text>`。`DiagnosticContext` 提供 `cog_name` 与 `parent_module: Maybe<Text>`（可通过 `diagnostic_context_default()` 获取默认值）。

## 模态-时序架构演算（`mtac.vr`） {#modal-temporal-architectural-calculus-mtac-vr}

MTAC 将架构建模为从时间、决策与观察者到模块形态的函子，使用 `TimePoint`（`Past(Int)`、`Now`、`Future(Int)`、`Counterfactual(Text)`）、`Decision` / `DecisionOption`、`Observer`（`EndUser`、`PeerCog`、`Stakeholder`、`Auditor`、`Adversary`）、`ArchProposition`（`HasCapability(Text)`、`FoundationStable`、`PublicApiUnchanged`、`CustomProposition(Text)`）、`ModalAssertion`、`ArchEvolution`（`ComplexityClass`、`Reversibility`）、`CounterfactualPair` 以及 `AdjunctionWitness`。

```verum
public type ModalAssertion is
    | Necessity(ArchProposition)
    | Possibility(ArchProposition)
    | Eventually(ArchProposition)
    | Always(ArchProposition)
    | Until(ArchProposition, ArchProposition)
    | CounterfactualImpl(ArchProposition, ArchProposition);
```

纯辅助函数与健全性锚定：`time_point_tag`、`time_point_precedes`（非线性格；不同的反事实分支不可比较）、`decision_is_resolved`、`observer_tag`、`observer_full_canonical_roster`（精确的五观察者清单，由 `observer_roster_size_invariant` 固定）、`modal_assertion_tag`、`modal_is_temporal`、`modal_is_modal`（`modal_temporal_disjoint`）、`arch_proposition_tag`、`adjunction_witness_is_adjoint_of`（`adjunction_mirror_symmetry`）以及 `time_counterfactual_branches_isolated`。

## 反事实推理（`counterfactual.vr`） {#counterfactual-reasoning-counterfactual-vr}

非破坏性的“假设分析”会在 11 个基线 `ArchMetric` 投影加上 `CustomMetric(Text)`（`MetricValue`：`IntegerMetric`、`FloatMetric`、`CategoricalMetric`、`UnknownMetric`）上对比基准与备选 `ModuleShape` 决策，并将每条稳定性命题求值为 `InvariantStatus`（`HoldsBoth`、`HoldsBaseOnly`、`HoldsAltOnly`、`HoldsNeither`）。

```verum
public type CounterfactualReport is {
    schema_version:         Int,
    pair_name:              Text,
    base_decision:          Text,
    alt_decision:           Text,
    metric_comparisons:     List<MetricComparison>,
    invariant_evaluations:  List<InvariantEvaluation>,
    overall_stable:         Bool,
    diverging_metric_count: Int,
};
```

纯辅助函数与锚定：`arch_metric_tag`、`metric_value_tag`、`invariant_status_tag`、`invariant_status_is_stable`、`report_overall_stable_predicate`（当且仅当 `invariant_evaluations` 非空且每项均为 `InvariantStatus.HoldsBoth` 时返回 `true`）、`report_diverging_metric_count_predicate`、`invariant_status_uniqueness_pin` 以及 `empty_invariants_unstable_pin`。

## 伴随分析器（`adjunction.vr`） {#adjunction-analyzer-adjunction-vr}

将重构建模为四个规范识别器（`InlineExtract`、`SpecialiseGeneralise`、`DecomposeCompose`、`StrengthenWeaken`）加上 `CustomAdjunction(Text)` 上的伴随函子对 `F: Old → New ⊣ G: New → Old`，并附带 `RefactoringDirection`（`Forward` 或 `Backward`）。分析返回一个携带 `PreservedCoverage`、`GainedCoverage` 与 `AdjunctionVerdict`（`Accepted`、`BrokenAdjointPair`、`PreservationFailure`、`GainClaimFailure`）的 `AdjunctionAnalysis`。顺序链通过 `RefactoringChain` 与 `ChainAnalysis` 组合；空链会被 `chain_acceptance_predicate` 拒绝（由 `empty_chain_rejected_pin` 与 `verdict_acceptance_uniqueness_pin` 固定）。纯辅助函数：`canonical_adjunction_tag`、`refactoring_direction_tag`、`adjunction_verdict_tag`、`adjunction_verdict_is_accepted`、`all_preservation_holds` 与 `all_gain_holds`。

## 米田等价检查器（`yoneda.vr`） {#yoneda-equivalence-checker-yoneda-vr}

`YonedaVerdict` 聚合 `ObserverAgreement` 记录（`AgreementStatus`：`Agree` 或 `Disagree`），在规范的五观察者清单上对比 `ShapeObservation` 投影（`EndUserView`、`PeerCogView`、`StakeholderView`、`AuditorView`、`AdversaryView`）：

```verum
public type YonedaVerdict is {
    schema_version:     Int,
    agreements:         List<ObserverAgreement>,
    equivalent:         Bool,
    disagreement_count: Int,
};
```

`yoneda_verdict_equivalent_predicate` 当且仅当 `agreements` 非空且 `all_agreements_agree` 成立时返回 `true`；`count_disagreements` 统计 `Disagree` 条目数，而内核桥接 `kernel_arch_yoneda_canonical_roster_complete` 要求完整的五观察者清单必须全部在场。辅助函数与锚定：`observation_observer_tag`、`agreement_status_tag`、`empty_agreements_not_equivalent_pin` 以及 `agreement_status_disjoint_pin`。

## 组合（`composition.vr`） {#composition-composition-vr}

类型化组合 `A ⊗ B` 返回 `CompositionResult`（`Composed(ModuleShape)` 或 `Rejected(List<AntiPatternViolation>)`），并提供辅助函数 `composition_result_is_composed`、`composition_result_tag` 与 `composition_result_violation_count`。良构组合会检查能力流（`B.requires ⊆ A.exposes`）、基础理论兼容性、层级兼容性、分层可采纳性（无 `LAbs`）以及无环性；结合律 `(A ⊗ B) ⊗ C ≡ A ⊗ (B ⊗ C)` 由 `kernel_arch_composition_associative` 提供支撑。

## 语料库不变量（`corpus.vr`） {#corpus-invariants-corpus-vr}

跨 cog 验证在已挂载的依赖图上检查四条规范 `CorpusInvariant` 规则（由 `corpus_invariant_full_list` 返回，并由 `corpus_invariant_roster_size_invariant` 固定）：

- `NoCircularDependencies`（`"no_circular_dependencies"`）—— 组合图在所有 cog 上无环。
- `FoundationConsistency`（`"foundation_consistency"`）—— 各 cog 共享同一基础理论，或声明显式的 `@framework(bridge_corpus, ...)`。
- `NoLAbsClaim`（`"no_l_abs_claim"`）—— 没有任何 cog 声明 `MsfsStratum.LAbs`。
- `CapabilityClosure`（`"capability_closure"`）—— 每项所需能力均由某个生产者 cog 暴露，或在 `capability_ontology` 中以 `transfers_privilege: true` 注册。

`CorpusReport` 聚合 `total_cogs` 与 `violations: List<CorpusViolation>`，并提供辅助函数 `corpus_invariant_tag`、`corpus_invariant_name`、`corpus_report_empty()` 与 `corpus_report_is_load_bearing`。

## 阶段编排器（`phase.vr`） {#phase-orchestrator-phase-vr}

`core.architecture.phase` 镜像了 `crates/verum_kernel/src/arch_phase.rs` 中的内核阶段驱动器（在 `crates/verum_compiler/src/pipeline/ats_v_phase.rs` 中接入编译管线的类型推导与 VBC 代码生成之间）。该阶段在不提前退出的情况下遍历每个模块，从而在单次扫描中暴露所有解析错误与反模式违例。

暴露 `ModuleArchResult`、`ArchPhaseReport`、`CompositionStep`、`CompositionVerificationReport` 以及纯辅助函数 `module_arch_result_is_load_bearing`、`arch_phase_report_empty`、`arch_phase_report_is_load_bearing`、`arch_phase_report_total_violations`、`arch_phase_report_total_parse_errors`、`arch_phase_report_annotated_count` 和 `composition_verification_is_load_bearing`。

## 内核解除桥接（`@kernel_discharge`） {#kernel-discharge-bridges-kerneldischarge}

`core.architecture` 中的每项不可判定架构检查都被声明为带有 `@kernel_discharge("<intrinsic>")` 注解的 `@framework(ats_v, ...)` 公理，直接路由至证明内核：

| 子模块 | `@kernel_discharge` 公理 | 解除的关注点 |
| --- | --- | --- |
| `anti_patterns.vr`（基础核心） | `kernel_arch_capability_discipline`、`kernel_arch_boundary_check`、`kernel_arch_composition_check`、`kernel_arch_lifecycle_check`、`kernel_arch_foundation_consistency`、`kernel_arch_anti_pattern_check`、`kernel_arch_cve_closure`、`kernel_arch_soundness_v0` | 核心能力、边界、组合、生命周期、基础理论、CVE 闭包、完整的 46 项反模式分派以及端到端健全性见证 |
| `anti_patterns.vr`（加固闭包） | `kernel_arch_capability_ontology_check`、`kernel_arch_yoneda_canonical_roster_complete`、`kernel_arch_theorem_cve_required`、`kernel_arch_consumes_format_check` | 已注册自定义能力校验、五观察者完整米田完备性、`Lifecycle.Theorem` 的无条件 CVE 闭包以及 `consumes` 资源文法校验 |
| `anti_patterns.vr`（CVE 表述规范） | `kernel_arch_retracted_citation_check`、`kernel_arch_hypothesis_plan_check`、`kernel_arch_interpretation_in_mature_check`、`kernel_arch_observer_impersonation_check`、`kernel_arch_boundless_audit_check`、`kernel_arch_implicit_substrate_check`、`kernel_arch_anchoring_overextension_check`、`kernel_arch_self_reference_check` | 针对 `ATS-V-AP-033` 至 `ATS-V-AP-040` 的逐模式解除 |
| `mtac.vr` | `kernel_arch_mtac_calculus` | 模态-时序结构不变量与 `ATS-V-AP-027`..`032` |
| `counterfactual.vr` | `kernel_arch_counterfactual_engine` | 非破坏性反事实指标与不变量引擎 |
| `adjunction.vr` | `kernel_arch_adjunction_analyzer` | 伴随重构分类与链分析 |
| `yoneda.vr` | `kernel_arch_yoneda_equivalence` | 五观察者米田等价检查器 |
| `composition.vr` | `kernel_arch_composition_engine`、`kernel_arch_composition_associative` | `A ⊗ B` 良构性与结合律锚定 |
| `corpus.vr` | `kernel_arch_corpus_verify` | 跨 cog 语料库不变量遍历器（`verify_corpus`） |
| `phase.vr` | `kernel_arch_phase_orchestrator` | 编译器 ATS-V 阶段驱动器（`run_arch_phase`） |

## 双端对齐 {#cross-side-alignment}

内核侧原语位于 `crates/verum_kernel/src/arch*.rs`，而 `crates/verum_kernel/tests/k_arch_v_alignment.rs` 将两端固定在一起，使得任何变体、字段、标签或辅助函数的漂移都会在合并前令 CI 失败。这遵循与 `crates/verum_common/src/well_known_types.rs` 和 `core/base/primitives.vr` 相同的单一事实来源纪律。

## 状态 {#status}

| 文件 | 状态 | 一致性套件 |
| --- | --- | --- |
| `mod.vr` | **partial** | —（已验证子模块的伞形重导出） |
| `types.vr` | **partial** | [core-tests/architecture/types](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/types) |
| `anti_patterns.vr` | **partial** | [core-tests/architecture/anti_patterns](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/anti_patterns) |
| `mtac.vr` | **partial** | [core-tests/architecture/mtac](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/mtac) |
| `counterfactual.vr` | **partial** | [core-tests/architecture/counterfactual](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/counterfactual) |
| `adjunction.vr` | **partial** | [core-tests/architecture/adjunction](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/adjunction) |
| `yoneda.vr` | **partial** | [core-tests/architecture/yoneda](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/yoneda) |
| `capability_ontology.vr` | **partial** | [core-tests/architecture/capability_ontology](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/capability_ontology) |
| `composition.vr` | **partial** | [core-tests/architecture/composition](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/composition) |
| `corpus.vr` | **partial** | [core-tests/architecture/corpus](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/corpus) |
| `phase.vr` | **partial** | [core-tests/architecture/phase](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/phase) |
| `parse.vr` | **partial** | [core-tests/architecture/parse](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/parse) |

## 另见 {#see-also}

- [推导与固定架构](/zh/docs/architecture-types/ats-v2-direction) — 作者声明、推导依赖与证明义务的不同角色。
- [Stdlib → proof](/zh/docs/stdlib/proof) — 证明内核解除与证书。
- [Stdlib → math](/zh/docs/stdlib/math) — `@arch_module` 引用的 MSFS 分层与框架注册表。
- [Stdlib → action](/zh/docs/stdlib/action) — DC 侧施行与相干性验证。
