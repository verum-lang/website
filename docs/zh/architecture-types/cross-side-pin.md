---
sidebar_position: 92
title: "跨侧对齐 —— 内核 ↔ Verum 锚定测试"
description: "Verum 侧 `core.architecture.*` 声明如何与 Rust 侧 `verum_kernel::arch*` 枚举、结构体及辅助函数保持对齐。锚定规范、漂移检测以及完整的双向清单。"
slug: "/zh/docs/architecture-types/cross-side-pin"
locale: "zh"
canonicalId: "architecture-types/cross-side-pin"
canonicalSha256: "6c1cfbf9019146ef"
---

# 跨侧对齐 —— 内核 ↔ Verum 锚定测试 {#cross-side-alignment-kernel-verum-pin-tests}

ATS-V 将其实现拆分为两侧：

- **Verum 侧**（`core/architecture/*.vr`）是各个 cog 在编写 `@arch_module(...)` 以及纯数据分析辅助函数时所见的表层接口，包含类型、变体、辅助函数以及 `@kernel_discharge(...)` 公理。
- **内核侧**（`crates/verum_kernel/src/arch*.rs`）是实际的 Rust 实现，负责解析 `@arch_module(...)`、构建 `Shape`、运行 46 模式目录（`AP-001`..`AP-046`），并通过内建原语（intrinsic）消除架构不变量。

两侧必须保持一致。解析器接收变体字符串 `"Check"` 来构造 `verum_kernel::arch::Tier::Check`；如果 Verum 侧类型被命名为 `Tier.TierCheck`，则没有任何 cog 能写出可解析的声明。跨侧锚定测试（pin test）套件消除了此类静默漂移。

## 1. 保持同步的内容 {#1-what-stays-in-sync}

锚定规范覆盖架构类型系统的**每一个共享变体、每一个变体标签、每一个受锚定的辅助函数、每一个名册大小以及每一个稳定的 RFC 代码**。跨越全部 `core/architecture/*.vr` 与 `crates/verum_kernel/src/arch*.rs` 模块的完整双向清单见 §10。

### 1.1 能力 / 边界原语 {#1-1-capability-boundary-primitives}

| 元素 | Verum 侧 | 内核侧 | 形态 / 变体数 |
|---|---|---|---|
| `Capability` | `core.architecture.types.Capability` | `verum_kernel::arch::Capability` | 9 |
| `ResourceTag` | `core.architecture.types.ResourceTag` | `verum_kernel::arch::ResourceTag` | 7 |
| `ExecTarget` | `core.architecture.types.ExecTarget` | `verum_kernel::arch::ExecTarget` | 4 |
| `PrivilegeRealm` | `core.architecture.types.PrivilegeRealm` | `verum_kernel::arch::PrivilegeRealm` | 4 |
| `TaskLifetime` | `core.architecture.types.TaskLifetime` | `verum_kernel::arch::TaskLifetime` | 3 |
| `ExpirationPolicy` | `core.architecture.types.ExpirationPolicy` | `verum_kernel::arch::ExpirationPolicy` | 3 |
| `PersistenceMedium` | `core.architecture.types.PersistenceMedium` | `verum_kernel::arch::PersistenceMedium` | 3 |
| `NetProtocol` | `core.architecture.types.NetProtocol` | `verum_kernel::arch::NetProtocol` | 12 |
| `NetDirection` | `core.architecture.types.NetDirection` | `verum_kernel::arch::NetDirection` | 3 |
| `Boundary`（记录） | `core.architecture.types.Boundary` | `verum_kernel::arch::Boundary` | 6 个字段 |
| `MessageType` | `core.architecture.types.MessageType` | `verum_kernel::arch::MessageType` | 4 |
| `BoundaryInvariant` | `core.architecture.types.BoundaryInvariant` | `verum_kernel::arch::BoundaryInvariant` | 5 |
| `WireEncoding` | `core.architecture.types.WireEncoding` | `verum_kernel::arch::WireEncoding` | 5 |
| `BoundaryPhysicalLayer` | `core.architecture.types.BoundaryPhysicalLayer` | `verum_kernel::arch::BoundaryPhysicalLayer` | 4 |
| `CapabilitySchema` | `core.architecture.types.CapabilitySchema` | `verum_kernel::arch::CapabilitySchema` | 3 个字段 |

### 1.2 生命周期 / 基础 / 层次 / 层级 {#1-2-lifecycle-foundation-tier-stratum}

| 元素 | Verum 侧 | 内核侧 | 变体数 |
|---|---|---|---|
| `Lifecycle` | `core.architecture.types.Lifecycle` | `verum_kernel::arch::Lifecycle` | 9（7 个规范 + 2 个遗留） |
| `ConfidenceLevel` | `core.architecture.types.ConfidenceLevel` | `verum_kernel::arch::ConfidenceLevel` | 3 |
| `Foundation` | `core.architecture.types.Foundation` | `verum_kernel::arch::Foundation` | 7 |
| `Tier` | `core.architecture.types.Tier` | `verum_kernel::arch::Tier` | 5 |
| `MsfsStratum` | `core.architecture.types.MsfsStratum` | `verum_kernel::arch::MsfsStratum` | 4 |
| `VerifyStrategy` | `core.architecture.types.VerifyStrategy` | `verum_kernel::arch::VerifyStrategy` | 9 |

### 1.3 CVE 原语（可构造 / 可验证 / 可执行） {#1-3-cve-primitives-constructive-verifiable-executable}

| 元素 | Verum 侧 | 内核侧 | 形态 / 变体数 |
|---|---|---|---|
| `Purpose`（记录） | `core.architecture.types.Purpose` | `verum_kernel::arch::Purpose` | 4 个字段（`role`、`k_min`、`v_min`、`e_min`） |
| `ShapeDeclarations` | `core.architecture.types.ShapeDeclarations` | `verum_kernel::arch::ShapeDeclarations` | 5 个字段 |
| `CapabilityFieldPresence` | `core.architecture.types.CapabilityFieldPresence` | `verum_kernel::arch::CapabilityFieldPresence` | 2 个字段（`requires`、`exposes`） |
| `ModuleShape` / `Shape` | `core.architecture.types.ModuleShape` | `verum_kernel::arch::Shape` | 13 个字段 |
| `ExecutabilitySense` | `core.architecture.types.ExecutabilitySense` | `verum_kernel::arch::ExecutabilitySense` | 3 |
| `CognitiveSubstrate` | `core.architecture.types.CognitiveSubstrate` | `verum_kernel::arch::CognitiveSubstrate` | 4 |
| `FormalAnchoring` | `core.architecture.types.FormalAnchoring` | `verum_kernel::arch::FormalAnchoring` | 7 |
| `CveThresholdK` | `core.architecture.types.CveThresholdK` | `verum_kernel::arch::CveThresholdK` | 3 |
| `CveThresholdV` | `core.architecture.types.CveThresholdV` | `verum_kernel::arch::CveThresholdV` | 3 |
| `CveThresholdE` | `core.architecture.types.CveThresholdE` | `verum_kernel::arch::CveThresholdE` | 3 |
| `CveAxisMode` | `core.architecture.types.CveAxisMode` | `verum_kernel::arch::CveAxisMode` | 3 |
| `CveClosure`（记录） | `core.architecture.types.CveClosure` | `verum_kernel::arch::CveClosure` | 3 个字段 |
| `SelfReferenceWitness` | `core.architecture.types.SelfReferenceWitness` | `verum_kernel::arch::SelfReferenceWitness` | 3 个字段 |
| `FixpointClass` | `core.architecture.types.FixpointClass` | `verum_kernel::arch::FixpointClass` | 3 个字段 |
| `FixpointCategory` | `core.architecture.types.FixpointCategory` | `verum_kernel::arch::FixpointCategory` | 4 |
| `EndomorphismClass` | `core.architecture.types.EndomorphismClass` | `verum_kernel::arch::EndomorphismClass` | 4 |
| `FixpointTheorem` | `core.architecture.types.FixpointTheorem` | `verum_kernel::arch::FixpointTheorem` | 4 |

### 1.4 缺陷分类体系 {#1-4-defect-taxonomy}

| 元素 | Verum 侧 | 内核侧 | 形态 / 变体数 |
|---|---|---|---|
| `ArchitecturalDefect` | `core.architecture.types.ArchitecturalDefect` | `verum_kernel::arch::ArchitecturalDefect` | 10 个字段 |
| `DefectKind` | `core.architecture.types.DefectKind` | `verum_kernel::arch::DefectKind` | 4 |
| `Resolution` | `core.architecture.types.Resolution` | `verum_kernel::arch::Resolution` | 3 |
| `AntiPatternCode` | `core.architecture.anti_patterns.AntiPatternCode` | `verum_kernel::arch_anti_pattern::AntiPatternCode` | 46 |
| `AntiPatternViolation` | `core.architecture.anti_patterns.AntiPatternViolation` | `verum_kernel::arch_anti_pattern::AntiPatternViolation` | 5 个字段 |
| `Severity` | `core.architecture.anti_patterns.Severity` | `verum_kernel::arch_anti_pattern::Severity` | 3 |
| `DiagnosticContext` | `core.architecture.anti_patterns.DiagnosticContext` | `verum_kernel::arch_anti_pattern::DiagnosticContext` | 记录（Verum 摘要镜像 / 完整内核上下文） |

### 1.5 语料库级 {#1-5-corpus-level}

| 元素 | Verum 侧 | 内核侧 | 形态 / 变体数 |
|---|---|---|---|
| `CorpusInvariant` | `core.architecture.corpus.CorpusInvariant` | `verum_kernel::arch_corpus::CorpusInvariant` | 4 |
| `CorpusViolation` | `core.architecture.corpus.CorpusViolation` | `verum_kernel::arch_corpus::CorpusViolation` | 记录 |
| `CorpusReport` | `core.architecture.corpus.CorpusReport` | `verum_kernel::arch_corpus::CorpusReport` | 记录 |

在属性解析方面，`core.architecture.parse.ArchParseError` 镜像了 5 个规范的 Verum 错误变体（`UnknownField`、`InvalidValue`、`MissingRequired`、`UnknownVariant`、`NotAnArchModuleAttribute`），并实现了 `Display`、`Debug`、`PartialEq` 和 `Eq`；而 `verum_kernel::arch_parse::ArchParseError` 则额外增加了第 6 个仅限内核的 `DuplicateDeclaration` 变体，用于处理没有隐式覆盖优先级的重复声明或字段。

### 1.6 辅助函数对齐 {#1-6-helper-function-alignment}

锚定测试套件强制要求，内核侧受锚定的 `tag()` / `code()` / `rank()` / 谓词方法在 `core/architecture/*.vr` 中都有对应的 Verum 侧 `public fn` 辅助函数：

- `tier_tag`、`tier_compatible_with`、`stratum_tag`、`stratum_is_admissible`
- `foundation_tag`、`foundation_directly_subsumed_by`
- `lifecycle_tag`、`lifecycle_rank`、`lifecycle_cve_glyph`、`lifecycle_is_mature_corpus_forbidden`
- `capability_tag`、`cve_closure_degree`、`cve_closure_is_fully_closed`、`verify_strategy_tag`、`verify_strategy_rank`
- `executability_sense_tag`、`executability_sense_is_canonical_e`、`executability_sense_canonical_unique`
- `cognitive_substrate_tag`、`cognitive_substrate_default`
- `formal_anchoring_tag`、`formal_anchoring_default`
- `cve_threshold_k_tag`、`cve_threshold_v_tag`、`cve_threshold_e_tag`、`purpose_default`、`shape_declarations_empty`
- `defect_kind_tag`、`resolution_tag`、`self_reference_witness_unspecified`
- `fixpoint_class_tag`、`fixpoint_class_is_canonical`、`fixpoint_class_banach`、`fixpoint_class_tarski`、`fixpoint_class_adamek`、`fixpoint_class_custom_fixpoint`、`fixpoint_class_tags_distinct`、`fixpoint_class_canonical_triples`
- `cve_axis_mode_tag`、`seven_configurations_closure_witness`、`seven_configurations_closure_exhaustive`
- `anti_pattern_code_str`、`anti_pattern_name`、`anti_pattern_full_roster`
- `corpus_invariant_full_list`、`corpus_invariant_roster_size_invariant`、`corpus_invariant_tag`
- `arch_module_canonical_fields`、`arch_module_field_count_invariant`
- `observer_full_canonical_roster`、`observer_roster_size_invariant`、`modal_is_temporal`、`modal_is_modal`
- `core/architecture/types.vr` 中的 13 个符合人体工程学的能力构造器（`capability_time_bounded`、`capability_spawn_structured`、`capability_spawn_detached`、`capability_spawn_deadlined`、`capability_persist_database`、`capability_persist_disk`、`capability_persist_log`、`capability_http_inbound`、`capability_http2_inbound`、`capability_http3_inbound`、`capability_http_outbound`、`capability_grpc_inbound`、`capability_websocket_inbound`）
- 2 个符合人体工程学的 `ExpirationPolicy` 构造器（`expiration_after_duration`、`expiration_at_seconds`）

## 2. 锚定测试契约 {#2-the-pin-test-contract}

跨侧锚定测试套件位于 `crates/verum_kernel/tests/k_arch_v_alignment.rs`（通过 `cargo test -p verum_kernel --test k_arch_v_alignment` 运行），将其不变量组织为九个结构区段：

| 区段 | 覆盖范围 |
|---|---|
| 变体与格式对齐 | 每个共享枚举的变体集合与标签字符串（`Tier`、`MsfsStratum`、`Foundation`、`Lifecycle`、`Capability`、`VerifyStrategy`、`AntiPatternCode`、CVE 原语、`FixpointClass`、`SelfReferenceWitness`、`ArchitecturalDefect`、`Observer`、`ModalAssertion`、`CveClosure`、`CapabilityFieldPresence`） |
| 名册与闭合锚定 | 精确的名册大小（`AntiPatternCode` = 46、`Observer` = 5、`CorpusInvariant` = 4、`arch_module_canonical_fields` = 13）以及穷举 27 单元格的 `seven_configurations_closure_exhaustive` |
| 模块与重导出存在性 | `composition.vr`、`corpus.vr`、`phase.vr`、`parse.vr` 以及 `core/architecture/mod.vr` 中的同级重导出 |
| 辅助函数、解析器与检查存在性 | 全部 46 条反模式的 `check_*` 函数、红队检查与公理、类型化属性解析器、辅助属性类型，以及 `counterfactual`、`adjunction`、`yoneda` 的可操作化辅助函数 |
| 标准库覆盖与注册表 | `core/math/`、`core/verify/`、`core/proof/` 下的 `@arch_module(...)` 覆盖、整个 `core/` 下的通用覆盖，以及 `frameworks/registry.vr` 对 `frameworks/mod.vr` 的对照 |
| 能力本体与红队数据 | 内核 `canonical_capability_registry()`（7 个规范标签）↔ `capability_ontology.vr` 以及 `PhaseInputs` 传播 |
| 编译器流水线与能力推断 | `Session.arch_shape_registry`、跨 cog 的 `PhaseInputs` 槽位、模块级 `@framework` 引用聚合、函数体级能力推断本体与 AST 遍历器 |
| 传递对等遍历器 | `arch_transitive.rs` 的 DFS 遍历器、`PhaseInputs` 传播、`Session` 解析器以及深度 `≥ 2` 的活性检查 |
| 公共文件卫生 | `pin_no_internal_references_in_arch_vr` 确保 `core/architecture/*.vr` 不包含任何内部规范路径引用 |

**三条结构性不变量：**

1. **变体集合相等。** 对于 §1 中每个受锚定的枚举，内核侧 `tag()` / `code()` / `name()` 方法产生的变体标签集合必须等于受锚定的规范名册，且 Verum 侧必须存在对应的每个变体记号。
2. **名册大小锚定。** 每一个全量名册辅助函数（`observer_full_canonical_roster`、`anti_pattern_full_roster`、`corpus_invariant_full_list`、`arch_module_canonical_fields`、`seven_configurations_closure_exhaustive`）都锚定到其精确大小或穷举域。扩展目录必须在同一变更集中同步更新锚定测试。
3. **辅助函数存在性。** 每一个可操作化辅助函数都必须在 `core/architecture/*.vr` 中以 `public fn <helper_name>` 形式存在，而 Rust 类型系统则负责强制保障内核侧的对应实现。

当 CI 运行锚定测试套件时，任何方向上的漂移都会失败，并给出指明缺失或不匹配元素的诊断信息。

## 3. 为什么需要真实测试而不是注释 {#3-why-a-real-test-rather-than-a-comment}

声称“跨侧对齐已锚定”而缺乏可执行测试的注释会造成*撒谎的不变量（lying invariant）*：Verum 侧声明可能会静默地与内核解析器分道扬镳（例如在 `verum_kernel::arch_parse::parse_tier` 仅接受 `"Check"` 时声明了 `| TierCheck`）。`pin_tier_variants_aligned` 显式断言 `| Check` 存在且 `| TierCheck` 不存在，将对齐规则从散文描述转化为构建期强制执行的检查。

## 4. 添加新变体 —— 工作流程 {#4-adding-a-new-variant-the-workflow}

添加一个新的架构概念（新的 `Capability` 变体、新的 `Lifecycle` 阶段或新的反模式代码）遵循固定形态的变更集：

1. **先更新内核侧。** 在 `crates/verum_kernel/src/arch*.rs` 中添加 Rust 枚举变体、其 `tag()` / `code()` / `name()` 分支，以及任何 `impl` 方法或 `check_*` 扩展。
2. **更新 Verum 侧。** 将该变体添加到对应的 `core/architecture/*.vr` 文件中，补充其 `public fn` 辅助函数分支，并在适用时于 `core/architecture/mod.vr` 中重导出。
3. **更新锚定测试。** 递增预期的名册大小，并将新的变体/标签/检查添加到 `crates/verum_kernel/tests/k_arch_v_alignment.rs`。
4. **更新文档。** 扩展相关目录页面（反模式、原语、MTAC、CVE）以描述该新变体。

遗漏任何代码步骤的变更集都会在 CI 中立即失败。

## 5. 标准库纪律锚定 {#5-stdlib-discipline-pins}

除内核 ↔ Verum 表层对齐外，`k_arch_v_alignment.rs` 还在 `core/` 上强制执行以下标准库纪律不变量：

### `pin_math_cogs_have_arch_module` {#pinmathcogshavearchmodule}

直接位于 `core/math/` 下的每一个 `.vr` 文件都必须携带 `@arch_module(...)` 自证明声明（下限至少为 60 个文件）。子目录（`frameworks/`、`foundations/`）由通用覆盖锚定与注册表锚定进行检查。

### `pin_registry_covers_mod_mounts` {#pinregistrycoversmodmounts}

`core/math/frameworks/mod.vr` 中的每一个公开 `mount core.math.frameworks.X` 目标，都必须在 `core/math/frameworks/registry.vr` 中通过 `registry_register(r, framework_record_new(...))` 完成注册：

- 全部 15 个规范挂载目标（`lurie_htt`、`schreiber_dcct`、`connes_reconstruction`、`petz_classification`、`arnold_catastrophe`、`baez_dolan`、`owl2_fs`、`diakrisis`、`diakrisis_biadjunction`、`diakrisis_stack_model`、`diakrisis_extensions`、`diakrisis_acts`、`bounded_arithmetic`、`registry`、`msfs`）均出现在 `mod.vr` 中。
- 全部 29 个已注册框架——15 个 Standard 层级（7 个引用包 + 6 个基础实现 `zfc_two_inacc`、`hott`、`cubical`、`mltt`、`cic`、`eff` + `diakrisis` + `actic.raw`）外加 14 个 VerifiedExtension 条目（4 个 diakrisis 扩展 + 4 个 MSFS 目录 + 6 个有界算术条目）——均出现在 `registry.vr` 中。
- 公开暴露 `populate_full_canonical` 与 `expected_full_canonical_count()`，且与精确字面注册数 29 一致。

### `pin_no_internal_references_in_arch_vr` {#pinnointernalreferencesinarchvr}

`core/architecture/*.vr` 下的全部十二个文件不得包含任何内部规范路径引用，以保持标准库表层自洽独立。

### `pin_capability_ontology_aligned` {#pincapabilityontologyaligned}

内核静态函数 `verum_kernel::arch::canonical_capability_registry()` 返回与 `core/architecture/capability_ontology.vr` 所声明相同的 7 个规范能力标签（`logger`、`metrics`、`tracing`、`config_read`、`config_admin`、`supervisor_spawn`、`kernel_intrinsic`）。添加新的规范能力需要同时更新两侧及此锚定。

### `pin_phase_inputs_wires_red_team_data` {#pinphaseinputswiresredteamdata}

`verum_kernel::arch_phase::run_arch_phase_one_with` 默认从 `canonical_capability_registry()` 填充 `DiagnosticContext.capability_ontology_registry`，从而在真实编译器构建中激活 AT-1 自定义能力本体检查，而非仅在孤立单元测试中生效。

### `pin_compiler_phase_wires_foreign_foundation_constructs` {#pincompilerphasewiresforeignfoundationconstructs}

`crates/verum_compiler/src/pipeline/ats_v_phase.rs` 调用 `run_arch_phase_one_with`（而非裸 `run_arch_phase_one`），并构造带有经由 `extract_foreign_foundation_constructs` 提取的 `foreign_foundation_constructs` 的 `PhaseInputs`，从而在真实构建中激活 `AP-026 FoundationContentMismatch`。

### `pin_verify_cogs_have_arch_module` / `pin_proof_cogs_have_arch_module` {#pinverifycogshavearchmodule-pinproofcogshavearchmodule}

直接位于 `core/verify/` 与 `core/proof/` 下的每一个 `.vr` 文件都必须携带 `@arch_module(...)` 自证明声明。

### `pin_universal_arch_module_coverage_in_core` {#pinuniversalarchmodulecoverageincore}

`core/` 标准库在所有包含模块的 `.vr` 文件中保持 **100% `@arch_module` 覆盖率**：递归位于 `core/` 下（排除 `target/`）且以 `module core...;` 头部解析的每一个 `.vr` 文件，都必须携带可通过 `verum_fast_parser::FastParser` 与 `verum_kernel::arch_parse::declared_arch_shape_of_module` 验收的有效模块边界 `@arch_module(...)` 元数据。该项断言的是完整声明覆盖率且没有任何未注解的含模块文件（而非证明覆盖率或模块一致性），并由 `k_arch_v_alignment.rs` 中的回归合理性下限（至少 1500 个带注解 cog）提供保障，以防范目录意外删除。不含 `module core...;` 头部的文件会被自动跳过。

### `pin_counterfactual_helpers_present` / `pin_adjunction_helpers_present` / `pin_yoneda_helpers_present` {#pincounterfactualhelperspresent-pinadjunctionhelperspresent-pinyonedahelperspresent}

三项可操作化锚定断言 `core/architecture/counterfactual.vr`、`adjunction.vr` 与 `yoneda.vr` 均提供其完整的 `public fn` 标签、谓词与可靠性锚定辅助函数表层。

## 6. 编译器流水线与能力推断锚定 {#6-compiler-pipeline-and-capability-inference-pins}

六项锚定锁定 `verum_kernel` 与 `verum_compiler` 之间的边界，确保跨 cog 解析与函数体级能力推断在真实编译中运行：

- **`pin_phase_inputs_cross_cog_fields_present`** —— 验证 `PhaseInputs` 暴露 `composed_foundations`、`cited_lifecycles` 与 `callee_tiers`，且 `run_arch_phase_one_with` 将这三者全部传播到 `DiagnosticContext`（激活 `AP-005`、`AP-009` 与 `AP-004`）。
- **`pin_compiler_session_arch_shape_registry_present`** —— 验证 `verum_compiler::session::Session` 暴露 `arch_shape_registry`、`register_arch_shape`、`resolve_composed_foundations`、`resolve_cited_lifecycles` 与 `resolve_callee_tiers`，且 `ats_v_phase.rs` 通过 `run_arch_phase_for_attrs_registry_aware` 调用它们。
- **`pin_compiler_phase_aggregates_module_wide_framework_citations`** —— 验证 `ats_v_phase.rs` 通过 `collect_module_wide_foreign_foundations(module)` 遍历 `module.items`，使 `AP-026` 能观测到整个模块主体内的 `@framework(...)` 引用。
- **`pin_capability_inference_ontology_present`** —— 验证 `verum_kernel::arch_capability_inference::ontology_size()` 至少包含 30 个条目，规范标准库路径（如 `core.io.fs.read_file`、`core.net.http.get`、`core.shell.exec`）可通过 `lookup_capability` 解析，且未知路径返回 `None`。
- **`pin_phase_inputs_inferred_used_capabilities_present`** —— 验证 `PhaseInputs.inferred_used_capabilities` 传播至 `DiagnosticContext.inferred_used_capabilities` 以供 `AP-001` 使用。
- **`pin_compiler_phase_walks_body_for_capability_inference`** —— 验证 `ats_v_phase.rs` 通过 `lookup_capability` 同时接入逐项遍历（`infer_used_capabilities_in_item`）与基于行的传递模块推断（`infer_module_summaries`、`extract_module_facts`、`walk_expr_for_facts`）。

## 7. 传递对等遍历器锚定 {#7-transitive-peer-walker-pins}

传递多跳闭包（`AP-019` + `AP-024`）拥有专属的四项锚定区段，用于锁定跨 cog DFS 遍历的内核 ↔ 编译器边界。

遍历器位于内核侧的 `crates/verum_kernel/src/arch_transitive.rs`。两个策略适配器（`resolve_transitive_lifecycle_regressions`、`resolve_transitive_foundation_downgrades`）组合在 `for_each_transitive_peer` 之上，并按 `depth ≥ 2` 过滤访问——直接的一跳检查已由标准对等解析表层处理。编译器的 `Session` 暴露 `resolve_transitive_lifecycle_regressions` 与 `resolve_foundation_downgrades`，用于填充对应的 `PhaseInputs` 字段（`transitive_lifecycle_regressions`、`foundation_downgrades`），再传播至 `DiagnosticContext`。

### `pin_transitive_walker_present` {#pintransitivewalkerpresent}

断言 `crates/verum_kernel/src/arch_transitive.rs` 提供规范表层：

- `pub fn for_each_transitive_peer`
- `pub fn resolve_transitive_lifecycle_regressions`
- `pub fn resolve_transitive_foundation_downgrades`
- `pub const MAX_TRANSITIVE_DEPTH`
- `pub struct PeerVisit`

`MAX_TRANSITIVE_DEPTH = 32` 是防环深度上限。

### `pin_phase_inputs_transitive_fields_present` {#pinphaseinputstransitivefieldspresent}

同时断言 `PhaseInputs` 暴露了 `transitive_lifecycle_regressions` 与 `foundation_downgrades`，并且 `run_arch_phase_one_with` 将它们传播到 `DiagnosticContext`。

### `pin_session_transitive_resolvers_present` {#pinsessiontransitiveresolverspresent}

断言 `crates/verum_compiler/src/session.rs` 暴露了 `resolve_transitive_lifecycle_regressions` 与 `resolve_foundation_downgrades`，且 `crates/verum_compiler/src/pipeline/ats_v_phase.rs` 调用它们并填充相应的 `PhaseInputs` 字段。

### `pin_transitive_resolver_correctness` {#pintransitiveresolvercorrectness}

一项功能活性锚定，构造包含三个 cog 的注册表（定理 `start` → 定理 `A` → 假设 `B`），调用 `resolve_transitive_lifecycle_regressions`，并断言恰好报告一条回归链，其中 `intermediate = "A"` 且 `terminal = "B"`。直接边 `start → A` 不构成回归；只有经过 `A` 到达 `B` 的深度为 2 的链才违规。

此区段中任何新增的多跳解析器都必须组合在 `for_each_transitive_peer` 之上，而非重复实现 DFS 遍历与防环逻辑。

## 8. 诊断包集成 {#8-diagnostic-bundle-integration}

`verum audit --arch-discharges` 门控（亦由 `verum audit --bundle` 调用，后者输出带有 `l4_load_bearing: false` 的本次运行执行诊断）遍历 `crates/verum_cli/src/commands/audit.rs` 中的静态 `arch_intrinsics` 列表。`pin_audit_bundle_walks_all_ats_v_intrinsics` 锚定了 `audit.rs` 遍历的全部 **20** 个条目：

- **基础（8）：** `kernel_arch_capability_discipline`、`kernel_arch_boundary_check`、`kernel_arch_composition_check`、`kernel_arch_lifecycle_check`、`kernel_arch_foundation_consistency`、`kernel_arch_anti_pattern_check`、`kernel_arch_cve_closure`、`kernel_arch_soundness_v0`
- **表层（4）：** `kernel_arch_mtac_calculus`、`kernel_arch_counterfactual_engine`、`kernel_arch_adjunction_analyzer`、`kernel_arch_yoneda_equivalence`
- **可操作化引擎（4）：** `kernel_arch_composition_engine`、`kernel_arch_composition_associative`、`kernel_arch_corpus_verify`、`kernel_arch_phase_orchestrator`
- **红队闭包（4）：** `kernel_arch_capability_ontology_check`（AT-1）、`kernel_arch_yoneda_canonical_roster_complete`（AT-3）、`kernel_arch_theorem_cve_required`（AT-2）、`kernel_arch_consumes_format_check`（AT-5）

此外，`crates/verum_kernel/src/intrinsic_dispatch.rs` 与 `core/architecture/anti_patterns.vr` 还注册了 **8 个 CVE-AH 内建原语**（`kernel_arch_retracted_citation_check`、`kernel_arch_hypothesis_plan_check`、`kernel_arch_interpretation_in_mature_check`、`kernel_arch_observer_impersonation_check`、`kernel_arch_boundless_audit_check`、`kernel_arch_implicit_substrate_check`、`kernel_arch_anchoring_overextension_check`、`kernel_arch_self_reference_check`），整个内核分发表共包含 28 个 `kernel_arch_*` 内建原语。

## 9. 交叉引用 {#9-cross-reference}

- [可操作化表层](./operationalisation.md)
- [对抗性威胁建模 —— 已关闭的攻击向量](./red-team.md)
- [反模式目录概览](./anti-patterns/overview.md)

## 10. 完整双向清单差异 {#10-full-bidirectional-inventory-diff}

架构类型生态横跨 `core/architecture/*.vr` 与 `crates/verum_kernel/src/arch*.rs`，划分为三个区域。

### 10.1 共享镜像区（84 个类型） {#10-1-shared-zone-47-types-alignment-pinned}

在十对成对模块中，共有 **84 个类型**同时存在 Rust（`crates/verum_kernel/src/arch*.rs` 中的 `pub enum` / `pub struct`）与 Verum（`core/architecture/*.vr` 中的 `public type`）声明：

| 成对模块（`core/architecture/` ↔ `verum_kernel::`） | 数量 | 类型 |
|---|---|---|
| `types.vr` ↔ `arch.rs` | 41 | §1.1–§1.4 所列的能力/边界、生命周期/基础/层次/层级、CVE、不动点、缺陷、`CapabilityFieldPresence` 与 `ModuleShape`/`Shape` 原语 |
| `anti_patterns.vr` ↔ `arch_anti_pattern.rs` | 4 | `AntiPatternCode`、`Severity`、`AntiPatternViolation`、`DiagnosticContext` |
| `corpus.vr` ↔ `arch_corpus.rs` | 3 | `CorpusInvariant`、`CorpusViolation`、`CorpusReport` |
| `composition.vr` ↔ `arch_composition.rs` | 1 | `CompositionResult` |
| `parse.vr` ↔ `arch_parse.rs` | 1 | `ArchParseError`（5 个实现 `Display`、`Debug`、`PartialEq`、`Eq` 的 Verum 变体；内核新增第 6 个 `DuplicateDeclaration` 变体） |
| `phase.vr` ↔ `arch_phase.rs` | 4 | `ModuleArchResult`、`ArchPhaseReport`、`CompositionStep`、`CompositionVerificationReport` |
| `mtac.vr` ↔ `arch_mtac.rs` | 11 | `TimePoint`、`DecisionOption`、`Decision`、`Observer`、`ArchProposition`、`ModalAssertion`、`ComplexityClass`、`Reversibility`、`ArchEvolution`、`CounterfactualPair`、`AdjunctionWitness` |
| `counterfactual.vr` ↔ `arch_counterfactual.rs` | 6 | `ArchMetric`、`MetricValue`、`InvariantStatus`、`MetricComparison`、`InvariantEvaluation`、`CounterfactualReport` |
| `adjunction.vr` ↔ `arch_adjunction.rs` | 9 | `CanonicalAdjunction`、`RefactoringDirection`、`Refactoring`、`AdjunctionVerdict`、`PreservedCoverage`、`GainedCoverage`、`AdjunctionAnalysis`、`RefactoringChain`、`ChainAnalysis` |
| `yoneda.vr` ↔ `arch_yoneda.rs` | 4 | `ShapeObservation`、`AgreementStatus`、`ObserverAgreement`、`YonedaVerdict` |

这十个模块的核心枚举、名册大小及辅助函数表层均由 `crates/verum_kernel/tests/k_arch_v_alignment.rs` 锚定，并通过 `core/architecture/mod.vr` 重导出。

### 10.2 仅限内核区（24 个类型）—— 解析器、阶段与求解器内部结构 {#10-2-kernel-only-zone-9-types-parser-internal-attributes}

这些 Rust 类型仅存在于内核侧，因为它们是用户 `.vr` 代码永远不会直接构造的**内部属性表示、阶段管道结构、探针描述符、行推断状态或 DFS 遍历器状态**：

| 文件 | 仅限内核的类型 | 职责 |
|---|---|---|
| `arch.rs` | `LifecycleMeta`、`BridgeTier`、`DeterministicMarker`、`MtacDecisionAttr`、`MtacModality`、`ArchCorpusAttr` | 按变体划分的生命周期元数据表，以及已解析的 `@bridge_tier(...)`、`@deterministic`、`@mtac_decision(...)` 与 `@arch_corpus(...)` 属性载荷 |
| `arch_anti_pattern.rs` | `AntiPatternBand`、`AntiPatternCodeMeta`、`ForbiddenCitation`、`ForbiddenRegisterKind`、`ShapeDelta` | 目录区段分类/元数据，以及供 `AP-006`、`AP-009`、`AP-024` 与 `AP-025` 使用的内部缺陷输入 |
| `arch_capability_inference.rs` | `OntologyEntry` | 供函数体级推断使用的静态调用路径 → `Capability` 本体表条目 |
| `arch_phase.rs` | `PhaseInputs` | 由 `run_arch_phase_one_with` 转发至 `DiagnosticContext` 的编译器侧输入 |
| `arch_probe.rs` | `ProbeOutcome`、`AntiPatternProbe` | 用于反模式自测的合成活性探针框架类型 |
| `arch_rows.rs` | `RowVar`、`AtomFact`、`Row`、`Summary`、`FnFacts`、`ModuleFacts`、`UnresolvedEdge`、`ModuleSummaries` | 行多态过程间能力推断求解器状态 |
| `arch_transitive.rs` | `PeerVisit` | 由 `for_each_transitive_peer` 发出的单步访问记录 |

将瞬态的解析器、阶段与求解器内部结构保留在内核侧，可避免将面向用户的 `.vr` 模块绑定到不稳定的编译器内部布局上。

### 10.3 仅限 Verum 区（1 个类型）—— 能力本体注册表记录 {#10-3-verum-only-zone-37-types-analysis-libraries}

| 模块 | 仅限 Verum 的类型 | 用途 |
|---|---|---|
| `core.architecture.capability_ontology` | `CapabilityRegistration` | 支撑 AT-1 闭包的 `ATS_V_CANONICAL_CAPABILITIES` 单项能力注册表记录（`name`、描述、特权标志、弃用元数据） |

在内核侧，`verum_kernel::arch::canonical_capability_registry()` 直接以 `Vec<String>` 形式暴露规范标签名称，并由 `pin_capability_ontology_aligned` 验证两侧的标签集合完全相等。

### 10.4 阅读清单 {#10-4-reading-the-inventory}

要审计某一特定概念（例如 `ResourceTag` 或 `CounterfactualReport`）的对齐健康度：

1. 在 §1 或 §10.1 中定位该类型，确认其 Verum 侧模块与内核侧对应实现。
2. 打开 `crates/verum_kernel/tests/k_arch_v_alignment.rs` 并查找对应的锚定测试：
   - 变体级锚定（`pin_tier_variants_aligned`、`pin_lifecycle_variants_aligned`、`pin_capability_variants_aligned`、`pin_anti_pattern_code_count_canonical`、`pin_observer_canonical_roster_size_five`、`pin_modal_assertion_six_operators` 等）。
   - 模块/辅助函数锚定（`pin_composition_module_present`、`pin_corpus_module_present`、`pin_phase_module_present`、`pin_parse_module_present`、`pin_counterfactual_helpers_present`、`pin_adjunction_helpers_present`、`pin_yoneda_helpers_present`）。
   - 重导出与标准库覆盖锚定（`pin_mod_re_exports_full_surface`、`pin_universal_arch_module_coverage_in_core`）。
