---
sidebar_position: 92
title: "跨侧对齐 —— 内核 ↔ Verum 锚定测试"
description: "Verum 侧 `core.architecture.*` 声明如何在各版本间与 Rust 侧 `verum_kernel::arch::*` 枚举和辅助函数保持对齐。锚定规范、漂移检测以及对齐测试契约。"
slug: "/zh/docs/architecture-types/cross-side-pin"
locale: "zh"
canonicalId: "architecture-types/cross-side-pin"
canonicalSha256: "9c4ed70e9ee53e12"
---

# 跨侧对齐 —— 内核 ↔ Verum 锚定测试 {#cross-side-alignment-kernel-verum-pin-tests}

ATS-V 将其实现拆分为两侧：

- **Verum 侧**（`core/architecture/*.vr`）是各个 cog 在编写 `@arch_module(...)` 时所见的表层接口，包含类型、变体、辅助函数以及内核消除（kernel-discharge）公理。
- **内核侧**（`crates/verum_kernel/src/arch*.rs`）是实际的 Rust 实现，负责解析 `@arch_module(...)`、构建 `Shape`、运行 40 个反模式目录，并通过内建原语（intrinsic）消除架构不变量。

两侧必须保持一致。解析器接收变体字符串 `"Check"` 来构造 `Tier::Check`；如果 Verum 侧类型被命名为 `Tier.TierCheck`，则没有任何 cog 能写出可解析的声明。跨侧锚定测试（pin test）消除了此类静默漂移。

## 1. 保持同步的内容 {#1-what-stays-in-sync}

锚定规范覆盖架构类型系统的**每一个变体、每一个变体标签、每一个辅助函数、每一个名册大小以及每一个稳定的 RFC 代码**。具体而言（所有变体计数均基于 53 项锚定基线，完整的双向清单见 §10）：

### 1.1 能力 / 边界原语 {#1-1-capability-boundary-primitives}

| 元素 | Verum 侧 | 内核侧 | 变体数 |
|---|---|---|---|
| `Capability`            | `core.architecture.types.Capability`            | `verum_kernel::arch::Capability`            | 9 |
| `ResourceTag`           | `core.architecture.types.ResourceTag`           | `verum_kernel::arch::ResourceTag`           | 7 |
| `ExecTarget`            | `core.architecture.types.ExecTarget`            | `verum_kernel::arch::ExecTarget`            | 4 |
| `PrivilegeRealm`        | `core.architecture.types.PrivilegeRealm`        | `verum_kernel::arch::PrivilegeRealm`        | 4 |
| `TaskLifetime`          | `core.architecture.types.TaskLifetime`          | `verum_kernel::arch::TaskLifetime`          | 3 |
| `ExpirationPolicy`      | `core.architecture.types.ExpirationPolicy`      | `verum_kernel::arch::ExpirationPolicy`      | 3 |
| `PersistenceMedium`     | `core.architecture.types.PersistenceMedium`     | `verum_kernel::arch::PersistenceMedium`     | 3 |
| `NetProtocol`           | `core.architecture.types.NetProtocol`           | `verum_kernel::arch::NetProtocol`           | 12 |
| `NetDirection`          | `core.architecture.types.NetDirection`          | `verum_kernel::arch::NetDirection`          | 3 |
| `Boundary`（记录）       | `core.architecture.types.Boundary`              | `verum_kernel::arch::Boundary`              | 6 个字段 |
| `MessageType`           | `core.architecture.types.MessageType`           | `verum_kernel::arch::MessageType`           | 4 |
| `BoundaryInvariant`     | `core.architecture.types.BoundaryInvariant`     | `verum_kernel::arch::BoundaryInvariant`     | 5 |
| `WireEncoding`          | `core.architecture.types.WireEncoding`          | `verum_kernel::arch::WireEncoding`          | 5 |
| `BoundaryPhysicalLayer` | `core.architecture.types.BoundaryPhysicalLayer` | `verum_kernel::arch::BoundaryPhysicalLayer` | 4 |
| `CapabilitySchema`      | `core.architecture.types.CapabilitySchema`      | `verum_kernel::arch::CapabilitySchema`      | 记录 |

### 1.2 生命周期 / 基础 / 层次 / 层级 {#1-2-lifecycle-foundation-tier-stratum}

| 元素 | Verum 侧 | 内核侧 | 变体数 |
|---|---|---|---|
| `Lifecycle`        | `core.architecture.types.Lifecycle`        | `verum_kernel::arch::Lifecycle`        | 9（7 个规范 + 2 个遗留） |
| `ConfidenceLevel`  | `core.architecture.types.ConfidenceLevel`  | `verum_kernel::arch::ConfidenceLevel`  | 3 |
| `Foundation`       | `core.architecture.types.Foundation`       | `verum_kernel::arch::Foundation`       | 7 |
| `Tier`             | `core.architecture.types.Tier`             | `verum_kernel::arch::Tier`             | 5 |
| `MsfsStratum`      | `core.architecture.types.MsfsStratum`      | `verum_kernel::arch::MsfsStratum`      | 4 |
| `VerifyStrategy`   | `core.architecture.types.VerifyStrategy`   | `verum_kernel::arch::VerifyStrategy`   | 9 |

### 1.3 CVE 原语（可构造 / 可验证 / 可执行） {#1-3-cve-primitives-constructive-verifiable-executable}

| 元素 | Verum 侧 | 内核侧 | 变体数 |
|---|---|---|---|
| `Purpose`（记录）       | `core.architecture.types.Purpose`             | `verum_kernel::arch::Purpose`             | 4 个字段（role + K/V/E） |
| `ShapeDeclarations`    | `core.architecture.types.ShapeDeclarations`   | `verum_kernel::arch::ShapeDeclarations`   | 5 个字段 |
| `Shape`                | `core.architecture.types.Shape`               | `verum_kernel::arch::Shape`               | 记录 |
| `ExecutabilitySense`   | `core.architecture.types.ExecutabilitySense`  | `verum_kernel::arch::ExecutabilitySense`  | 3 |
| `CognitiveSubstrate`   | `core.architecture.types.CognitiveSubstrate`  | `verum_kernel::arch::CognitiveSubstrate`  | 4 |
| `FormalAnchoring`      | `core.architecture.types.FormalAnchoring`     | `verum_kernel::arch::FormalAnchoring`     | 7 |
| `CveThresholdK`        | `core.architecture.types.CveThresholdK`       | `verum_kernel::arch::CveThresholdK`       | 3 |
| `CveThresholdV`        | `core.architecture.types.CveThresholdV`       | `verum_kernel::arch::CveThresholdV`       | 3 |
| `CveThresholdE`        | `core.architecture.types.CveThresholdE`       | `verum_kernel::arch::CveThresholdE`       | 3 |
| `CveAxisMode`          | `core.architecture.types.CveAxisMode`         | `verum_kernel::arch::CveAxisMode`         | 枚举 |
| `CveClosure`（记录）    | `core.architecture.types.CveClosure`          | `verum_kernel::arch::CveClosure`          | 记录 |
| `SelfReferenceWitness` | `core.architecture.types.SelfReferenceWitness`| `verum_kernel::arch::SelfReferenceWitness`| 3 个字段 |
| `FixpointClass`        | `core.architecture.types.FixpointClass`       | `verum_kernel::arch::FixpointClass`       | 3 个字段 |
| `FixpointCategory`     | `core.architecture.types.FixpointCategory`    | `verum_kernel::arch::FixpointCategory`    | 4 |
| `EndomorphismClass`    | `core.architecture.types.EndomorphismClass`   | `verum_kernel::arch::EndomorphismClass`   | 4 |
| `FixpointTheorem`      | `core.architecture.types.FixpointTheorem`     | `verum_kernel::arch::FixpointTheorem`     | 4 |

### 1.4 缺陷分类体系 {#1-4-defect-taxonomy}

| 元素 | Verum 侧 | 内核侧 | 变体数 |
|---|---|---|---|
| `ArchitecturalDefect`  | `core.architecture.types.ArchitecturalDefect`         | `verum_kernel::arch::ArchitecturalDefect`            | 记录 |
| `DefectKind`           | `core.architecture.types.DefectKind`                  | `verum_kernel::arch::DefectKind`                     | 4 |
| `Resolution`           | `core.architecture.types.Resolution`                  | `verum_kernel::arch::Resolution`                     | 3 |
| `AntiPatternCode`      | `core.architecture.anti_patterns.AntiPatternCode`     | `verum_kernel::arch_anti_pattern::AntiPatternCode`   | 40 |
| `AntiPatternViolation` | `core.architecture.anti_patterns.AntiPatternViolation`| `verum_kernel::arch_anti_pattern::AntiPatternViolation` | 记录 |
| `Severity`             | `core.architecture.anti_patterns.Severity`            | `verum_kernel::arch_anti_pattern::Severity`          | 3 |
| `DiagnosticContext`    | `core.architecture.anti_patterns.DiagnosticContext`   | `verum_kernel::arch_anti_pattern::DiagnosticContext` | 记录 |

### 1.5 语料库级 {#1-5-corpus-level}

| 元素 | Verum 侧 | 内核侧 | 变体数 |
|---|---|---|---|
| `CorpusInvariant`   | `core.architecture.corpus.CorpusInvariant`   | `verum_kernel::arch_corpus::CorpusInvariant`   | 4 |
| `CorpusViolation`   | `core.architecture.corpus.CorpusViolation`   | `verum_kernel::arch_corpus::CorpusViolation`   | 记录 |
| `CorpusReport`      | `core.architecture.corpus.CorpusReport`      | `verum_kernel::arch_corpus::CorpusReport`      | 记录 |

### 1.6 辅助函数对齐 {#1-6-helper-function-alignment}

锚定测试强制要求内核侧的每一个 `tag()` / `code()` / `name()` 方法都在 Verum 侧拥有一个对应的 `public fn <tag>` 分支：

  - `tier_compatible_with`、`lifecycle_rank`、`lifecycle_cve_glyph`
  - `foundation_directly_subsumed_by`、`stratum_is_admissible`
  - `cve_closure_degree`、`verify_strategy_rank`
  - `executability_sense_tag`、`executability_sense_is_canonical_e`
  - `cognitive_substrate_tag`、`cognitive_substrate_default`
  - `formal_anchoring_tag`、`formal_anchoring_default`
  - `cve_threshold_k_tag`、`cve_threshold_v_tag`、`cve_threshold_e_tag`
  - `fixpoint_category_tag`、`endomorphism_class_tag`、`fixpoint_theorem_tag`、`fixpoint_class_tag`
  - `anti_pattern_code_str`、`anti_pattern_full_roster`
  - `corpus_invariant_full_list`、`corpus_invariant_tag`
  - `arch_module_canonical_fields`
  - 13 个符合人体工程学的能力构造器（`capability_time_bounded`、`capability_spawn_structured` 等）
  - 2 个符合人体工程学的 `ExpirationPolicy` 构造器（`expiration_after_duration`、`expiration_at_seconds`）

## 2. 锚定测试契约 {#2-the-pin-test-contract}

跨侧锚定测试位于 `crates/verum_kernel/tests/k_arch_v_alignment.rs`，强制执行 **53 项锚定测试**，覆盖：跨越全部三种基础的 38 条规则真实类型检查（real-Typing）、完整的反模式闭包以及传递多跳闭包。这些锚定测试分为八个区段：

| 区段 | 锚定数量 | 覆盖范围 |
|---|---|---|
| 变体对齐 | 14 | 每个共享枚举的变体集合 ↔ Verum 孪生体 |
| 名册大小 |  5 | 全量名册辅助函数锚定到精确整数 |
| 模块存在性 |  4 | composition / corpus / phase / parse 模块存在于 Verum 侧 |
| 辅助函数存在性 |  6 | 类型化属性解析器 / 辅助属性 / 红队 / 反事实 / 伴随 / 米田辅助函数 |
| 全覆盖 |  6 | `core/`、`core/math/`、`core/verify/`、`core/proof/` 下的每个 cog 均携带 `@arch_module(...)` |
| 编译器接线 |  9 | 阶段输入、会话辅助函数、审计包连线 |
| 能力本体 |  3 | AT-1 闭包注册表；规范 7 标签名册 |
| 传递遍历器 |  4 | 遍历器存在 + 阶段输入字段 + 会话解析器 + 功能正确性活性 |

**三条结构性不变量：**

1. **变体集合相等。** 对于 §1 中跟踪的每一个枚举，内核侧 `tag()` / `code()` / `name()` 方法计算出的变体标签集合，必须等于 Verum 侧同名辅助函数计算出的变体标签集合。
2. **名册大小锚定。** 每一个全量名册辅助函数（`observer_full_canonical_roster`、`anti_pattern_full_roster`、`corpus_invariant_full_list`、`arch_module_canonical_fields`、`seven_configurations_closure_exhaustive`）的大小都在测试中硬编码锚定到精确整数。修改名册大小必须显式更新测试——这是防止目录被静默扩充的防护栏。
3. **辅助函数存在性。** 上述列出的每一个辅助函数都必须在两侧以相同的名称和签名存在。对 `core/architecture/*.vr` 执行 grep 以检查 `public fn <helper_name>`，而内核侧则通过 Rust 类型系统强制保证存在性。

当 CI 运行锚定测试时，任何方向上的漂移都会失败，并给出指明缺失或不匹配元素的具体消息。

## 3. 为什么需要真实测试而不是注释 {#3-why-a-real-test-rather-than-a-comment}

`core.architecture.types` 的早期草案曾带有一条注释，声称“跨侧对齐由内核测试套件锚定”。那条注释是一个*撒谎的不变量（lying invariant）*——实际上并不存在这样的测试。Verum 侧变体 `Tier.TierCheck` 与内核侧的 `Tier::Check` 曾数月互不匹配而无人察觉，因为解析器静默拒绝了实际上没有任何 cog 编写的 `TierCheck` 声明。

锚定测试让这条注释成为事实。撒谎的不变量本身就是架构缺陷：它们制造虚假的安全感，从而阻碍团队在真正的安全保障上投入。

## 4. 添加新变体 —— 工作流程 {#4-adding-a-new-variant-the-workflow}

添加一个新的架构概念（新的 `Capability` 变体、新的 `Lifecycle` 阶段、新的反模式代码）遵循固定形态的变更集：

1. **先更新内核侧。** 在 `crates/verum_kernel/src/arch*.rs` 中添加 Rust 枚举变体，以及对应的 `tag()` / `code()` / `name()` 分支，以及任何 `impl` 方法扩展。
2. **更新 Verum 侧。** 将该变体添加到对应的 `core/architecture/*.vr` 文件中，以及任何 `public fn` 辅助函数分支。
3. **更新锚定测试。** 递增预期的名册大小，并将新标签添加到 `k_arch_v_alignment.rs` 的规范列表中。
4. **更新文档。** 扩展相关目录页面（反模式、原语、MTAC 等）以描述新变体。

遗漏上述任何一步的变更集都会在 CI 中失败：要么被锚定测试捕获漂移，要么因 Verum 侧与内核侧不一致而被类型检查器捕获。

## 5. 标准库纪律锚定 {#5-stdlib-discipline-pins}

除内核 ↔ Verum 表层对齐外，该锚定测试文件还在 Verum 标准库（`core/`）上强制执行以下纪律级不变量：

### `pin_math_cogs_have_arch_module` {#pinmathcogshavearchmodule}

直接位于 `core/math/` 下的每一个 `.vr` 文件都必须携带 `@arch_module(foundation, stratum, lifecycle)` 自证明声明。这填补了此前的一个 ATS-V 注解缺口：当时有四个文件（`distributed.vr`、`guardrails.vr`、`examples.vr`、`stack_model.vr`）尽管周围 60 多个同级文件都带有该属性，它们却缺失了该属性。该锚定读取该目录直接下属的每个 `.vr` 文件并断言其存在性；子目录（`frameworks/`、`foundations/`）由其各自的锚定检查。

### `pin_registry_covers_mod_mounts` {#pinregistrycoversmodmounts}

`frameworks/mod.vr` 中的每一个公开 `mount core.math.frameworks.X` 声明，都必须在 `frameworks/registry.vr` 的某处拥有对应的 `framework_record_new(...)` 调用。具体而言：

- 15 个挂载目标（`lurie_htt`、`schreiber_dcct`、…、`diakrisis*`、`msfs`、`bounded_arithmetic` 等）全部出现在 `mod.vr` 中。
- 29 个已注册框架（15 个 Standard 层级——7 个引用包 + 6 个基础实现 + 元分类器 + 特殊 `actic.raw`——外加 14 个 `VerifiedExtension` 条目——4 个 diakrisis 扩展 + 4 个 MSFS 目录 + 6 个有界算术条目）全部以 `registry_register(r, framework_record_new(...))` 调用的形式出现在 `registry.vr` 中。
- 对外公布的 `expected_full_canonical_count()` 精确返回 29，与字面计数审计一致。

这一锚定消除了此前 `registry.vr` 的文档字符串漂移：文档字符串曾声称“Standard frameworks: ZFC, HoTT, MLTT, CIC, NCG, ∞-topos, cohesive”，却从未注册它们。现在 Standard 层级确实包含了 `zfc_two_inacc`、`hott`、`cubical`、`mltt`、`cic`、`eff` 的基础实现条目，各自指向匹配的 `core/math/<tag>.vr` cog。

### `pin_no_internal_references_in_arch_vr` {#pinnointernalreferencesinarchvr}

`core/architecture/*.vr` 不得包含非公开规范或未发布仓库路径的交叉引用——在 ATS-V 加固清扫期间，每一处此类引用都已替换为详尽的内联阐述。

### `pin_capability_ontology_aligned` {#pincapabilityontologyaligned}

内核静态函数 `arch::canonical_capability_registry()` 返回与 Verum 侧 `core/architecture/capability_ontology.vr::ATS_V_CANONICAL_CAPABILITIES` 所声明相同的 7 个规范能力标签（`logger` / `metrics` / `tracing` / `config_read` / `config_admin` / `supervisor_spawn` / `kernel_intrinsic`）。添加新的规范能力需要在同一变更集中同时更新两侧以及此锚定。

### `pin_phase_inputs_wires_red_team_data` {#pinphaseinputswiresredteamdata}

`run_arch_phase_one_with`（编译器流水线调用的入口）使用内核静态规范名册填充 `DiagnosticContext.capability_ontology_registry`。这会在真实构建中激活 AT-1 闭包——若没有此接线，该闭包只会在单元测试中触发（存在静默回归风险）。

### `pin_compiler_phase_wires_foreign_foundation_constructs` {#pincompilerphasewiresforeignfoundationconstructs}

编译器侧的 `verum_compiler::pipeline::ats_v_phase` 调用 `run_arch_phase_one_with`（而非裸 `run_arch_phase_one`），并构造 `PhaseInputs`，用来自 `@framework(corpus, "...")` 正文注解的数据填充 `foreign_foundation_constructs`。这会在真实构建中激活 AP-026 `FoundationContentMismatch` 检查。

### `pin_verify_cogs_have_arch_module` / `pin_proof_cogs_have_arch_module` {#pinverifycogshavearchmodule-pinproofcogshavearchmodule}

`@arch_module(...)` 注解纪律同样适用于 `core/verify/*.vr` 与 `core/proof/*.vr`。验证栈中的每一个 cog 均进行自证明。

### `pin_universal_arch_module_coverage_in_core` {#pinuniversalarchmodulecoverageincore}

**通用锚定。** `core/` 下的每一个 `.vr` 文件（递归统计，撰写时共 2158 个 cog）都必须携带 `@arch_module(...)`。这是标准库做出的最强架构承诺：ATS-V 注解纪律既非自愿加入，也不局限于特定目录——它是每个 cog 签署的通用契约。

该锚定递归遍历 `core/`（排除 `target/` 构建产物），按 `^module core.X.Y;` 声明统计 cog 数量，并断言每个 cog 都携带该属性。同时还断言了 1500 个 cog 的下限，作为防止目录意外被删的合理性边界。

添加新 cog 要么为其标注 `@arch_module(...)`，要么在锚定中添加附带理由的显式豁免。没有 `module` 声明的文件（辅助文件、测试夹具）会自动豁免。

### `pin_counterfactual_helpers_present` / `pin_adjunction_helpers_present` / `pin_yoneda_helpers_present` {#pincounterfactualhelperspresent-pinadjunctionhelperspresent-pinyonedahelperspresent}

三项可操作化锚定断言每个 cog 都提供了完整的辅助函数表层（标签函数、谓词辅助函数、健全性锚定）。添加新变体或移除辅助函数时，必须同步更新对应的锚定。

## 7. 传递对等遍历器锚定 {#7-transitive-peer-walker-pins}

传递多跳闭包（AP-019 + AP-024）引入了专属的锚定区段——四项额外锚定，用于锁定跨 cog DFS 遍历的内核 ↔ 编译器边界。

遍历器本身位于内核侧。两个策略适配器（`resolve_transitive_lifecycle_regressions`、`resolve_transitive_foundation_downgrades`）组合在 `for_each_transitive_peer` 之上，并按 `depth ≥ 2` 过滤访问——直接的一跳区段已由标准对等解析表层覆盖。编译器侧的 `Session` 暴露两个辅助函数（`resolve_transitive_lifecycle_regressions`、`resolve_foundation_downgrades`），它们对 `arch_shape_registry` 创建快照并派发到内核。`PhaseInputs` 新增了两个对应字段（`transitive_lifecycle_regressions`、`foundation_downgrades`），并传播到 `DiagnosticContext` 中。

### `pin_transitive_walker_present` {#pintransitivewalkerpresent}

断言 `crates/verum_kernel/src/arch_transitive.rs` 提供了规范表层：

- `pub fn for_each_transitive_peer`
- `pub fn resolve_transitive_lifecycle_regressions`
- `pub fn resolve_transitive_foundation_downgrades`
- `pub const MAX_TRANSITIVE_DEPTH`
- `pub struct PeerVisit`

重命名遍历器、取消深度上限或移除公开适配器都会导致该锚定失败。`MAX_TRANSITIVE_DEPTH = 32` 是默认的防环下限——足以应对语料库中观测到的每一个真实图结构。

### `pin_phase_inputs_transitive_fields_present` {#pinphaseinputstransitivefieldspresent}

同时断言 `PhaseInputs` 暴露了这两个新字段（`transitive_lifecycle_regressions`、`foundation_downgrades`），并且 `run_arch_phase_one_with` 将它们传播到 `DiagnosticContext`。若缺乏此传播，解析器虽然会填充输入，但诊断发射器永远看不到它们，从而使违规仅在单元测试中浮现。

### `pin_session_transitive_resolvers_present` {#pinsessiontransitiveresolverspresent}

断言编译器 crate 暴露了这两个 `Session` 辅助函数，且 `verum_compiler/src/pipeline/ats_v_phase.rs` 调用了它们。这封堵了“在单元测试中接通、但在真实构建中未接通”的失效模式。该锚定读取 `crates/verum_compiler/src/session.rs` 以查找 `resolve_transitive_lifecycle_regressions` / `resolve_foundation_downgrades` 声明，并读取 `ats_v_phase.rs` 以查找匹配的调用点及所填充的字段引用。

### `pin_transitive_resolver_correctness` {#pintransitiveresolvercorrectness}

这是一个小型功能锚定，它构造一个包含三个 cog 的注册表（定理 `start` → 定理 `A` → 假设 `B`），调用 `resolve_transitive_lifecycle_regressions`，并断言恰好报告一条回归链，其中 `intermediate = "A"` 且 `terminal = "B"`。直接边 `start → A` 不构成回归（两者都是定理）；只有经过 `A` 到达 `B` 的深度为 2 的链才违规。

该锚定是解析器的*活性锚定（liveness pin）*：若 `depth ≥ 2` 过滤器被反转、防环逻辑过于激进，或递归提前触底错误，该锚定就会失败。

这四项传递闭包锚定属于覆盖跨侧对齐表层的 **53 项锚定总数**的一部分。在同一区段添加新解析器（例如未来的 `CompositionPathDeception` 适配器，同样需要 `depth ≥ 2` 语义）时，必须基于 `for_each_transitive_peer` 进行组合——在单独文件中重新实现 DFS 将无法通过审查。

## 8. 诊断包集成 {#8-diagnostic-bundle-integration}

审计包聚合器（`verum audit --bundle`）遍历每一个 ATS-V 内核消除公理，并汇总按 cog 与按语料库划分的消除状态。在此版本之后，审计包覆盖全部十二个规范的内核消除内建原语：

- `kernel_arch_capability_discipline`
- `kernel_arch_boundary_check`
- `kernel_arch_composition_check`
- `kernel_arch_lifecycle_check`
- `kernel_arch_foundation_consistency`
- `kernel_arch_anti_pattern_check`
- `kernel_arch_cve_closure`
- `kernel_arch_soundness_v0`
- `kernel_arch_capability_ontology_check`（AT-1 闭包）
- `kernel_arch_yoneda_canonical_roster_complete`（AT-3 闭包）
- `kernel_arch_theorem_cve_required`（AT-2 闭包）
- `kernel_arch_consumes_format_check`（AT-5 闭包）

锚定测试验证内核内建原语表中的每一条派发项在 Verum 侧都有匹配的 `axiom` 声明，从而防止仅存在于内核中的消除规则绕过 Verum 声明。

## 9. 交叉引用 {#9-cross-reference}

- [可操作化表层](./operationalisation.md)
- [对抗性威胁建模 —— 已关闭的攻击向量](./red-team.md)
- [反模式目录概览](./anti-patterns/overview.md)

## 10. 完整双向清单差异 {#10-full-bidirectional-inventory-diff}

锚定测试覆盖*对齐表层*——即必须在内核/Verum 边界两侧保持一致的类型与辅助函数。但架构类型生态中也有刻意仅存在于单侧的区域。本节列举这三个区域。

### 10.1 共享区（47 个类型）—— 受对齐锚定 {#10-1-shared-zone-47-types-alignment-pinned}

两侧均存在 `pub enum` / `pub struct`（Rust）和 `public type`（Verum）声明；每一个变体或字段都由 `k_arch_v_alignment.rs` 中的测试锚定。任何漂移都会导致 CI 失败并给出具体诊断。

这 47 个共享类型列于上文 §1，划分为五个语义区段（能力/边界、生命周期/基础、CVE 原语、缺陷分类体系、语料库级）。

### 10.2 仅限内核区（9 个类型）—— 解析器内部属性 {#10-2-kernel-only-zone-9-types-parser-internal-attributes}

这些 Rust 类型仅存在于内核侧，因为它们是**内部属性表示**——内核将内联的 `@arch_module(...)` / `@arch_corpus(...)` / `@framework(...)` 语法解析为这些结构体，针对它们运行分析，随后即行丢弃。它们永不出现在用户编写的 Verum 代码中；由于用户无需引用它们，因此在 `core/architecture/*.vr` 中没有 `public type` 孪生体。

| 仅限内核类型 | 文件 | 职责 |
|---|---|---|
| `ArchCorpusAttr`        | `arch.rs`              | 已解析的 `@arch_corpus(...)` 载荷 |
| `MtacDecisionAttr`      | `arch.rs`              | 已解析的 `@mtac_decision(...)` 载荷 |
| `BridgeTier`            | `arch.rs`              | 从 `@framework(bridge_tier, ...)` 解析出的层次桥接声明 |
| `DeterministicMarker`   | `arch.rs`              | `@deterministic` 标记 |
| `ShapeDelta`            | `arch_anti_pattern.rs` | 声明形状与推断形状之间的差异 —— 供给 AP-025 |
| `ForbiddenCitation`     | `arch_anti_pattern.rs` | 用于 AP-009 / AP-024 违规的引用图条目 |
| `ForbiddenRegisterKind` | `arch_anti_pattern.rs` | 用于 AP-006 的语域混用分类器 |
| `MtacModality`          | `arch.rs`              | 构建 `ModalAssertion` 前的解析器内部模态标签（□ / ◇ 等） |
| `PeerVisit`             | `arch_transitive.rs`   | DFS 遍历器的单步状态；永不逃逸出遍历器 |

**不予暴露的理由。** 这些类型要么是 (a) 内核从源文本中铸造的解析器中间产物，要么是 (b) 不应从用户代码观测到的内部遍历器状态，要么是 (c) 生命周期局限在单次 `arch_phase_one` 调用内的缺陷检测产物。暴露它们意味着要为瞬态状态承诺线格式（wire-format）稳定性——这会带来维护负担，却没有对等的用户价值。

### 10.3 仅限 Verum 区（37 个类型）—— 分析库 {#10-3-verum-only-zone-37-types-analysis-libraries}

这些 `public type` 声明仅存在于 Verum 侧，因为它们是构建在共享原语之上的**标准库分析库**。它们是纯粹的用户态代码：希望计算反事实评估、审计观察者一致性或验证伴随见证的 cog 可直接使用这些类型，而无需内核知晓其存在。

| 模块 | 仅限 Verum 的类型 | 用途 |
|---|---|---|
| `core.architecture.composition`     | `CompositionResult` | `compose_cogs(a, b)` 的双分支 Ok/Err 返回值 |
| `core.architecture.adjunction`      | `CanonicalAdjunction`, `RefactoringDirection`, `Refactoring`, `RefactoringChain`, `AdjunctionVerdict`, `AdjunctionAnalysis`, `AdjunctionWitness`, `Reversibility`, `PreservedCoverage`, `GainedCoverage`, `ChainAnalysis` | 依据 [`adjunctions.md`](./adjunctions.md) 的伴随即重构演算 |
| `core.architecture.capability_ontology` | `CapabilityRegistration` | 用于 AT-1 闭包的按 cog 划分的本体条目 |
| `core.architecture.counterfactual`  | `ArchMetric`, `MetricValue`, `InvariantStatus`, `MetricComparison`, `InvariantEvaluation`, `CounterfactualPair`, `CounterfactualReport`, `ArchEvolution` | 依据 [`counterfactual.md`](./counterfactual.md) 的模态反事实推理 |
| `core.architecture.mtac`            | `TimePoint`, `DecisionOption`, `Decision`, `Observer`, `ArchProposition`, `ModalAssertion`, `ComplexityClass` | 依据 [`mtac.md`](./mtac.md) 的模态-时序架构演算 |
| `core.architecture.parse`           | `ArchParseError` | 内核解析错误的五分支 Verum 侧镜像（内核返回其自身内部错误类型；该类型向使用方重新发布稳定表层） |
| `core.architecture.phase`           | `ModuleArchResult`, `ArchPhaseReport`, `CompositionStep`, `CompositionVerificationReport` | `arch_phase_one` 发出的按 cog 与按语料库划分的阶段结果 |
| `core.architecture.yoneda`          | `ShapeObservation`, `AgreementStatus`, `ObserverAgreement`, `YonedaVerdict` | 依据 [`audit-protocol.md`](./audit-protocol.md) 的米田式观察者交叉检查 |

**不予锚定的理由。** 这些类型全部运行在内核边界的**下游**。内核发出一个共享区值（一个 `Shape`、一个 `ArchitecturalDefect`、一个 `AntiPatternViolation`）；仅限 Verum 的类型摄取该值并产出更高层级的分析产物（反事实度量序列、伴随见证链、观察者一致性裁决）。添加内核侧孪生体会造成循环依赖：分析库将不得不驻留在内核中，而内核也将失去其内核/用户态分离。

锚定纪律依然以*传递方式*生效：每一个消费共享区值的仅限 Verum 类型，都会在类型检查阶段对照该共享值的变体集合进行检查。如果内核新增了一个 `Lifecycle` 变体，Verum 类型 `counterfactual.ArchEvolution` 的 `match` 分支就会在尚未处理该变体前报错中断——穷尽性检查无需显式锚定即可强制执行漂移检测。

### 10.4 阅读清单 {#10-4-reading-the-inventory}

要审计某一特定概念的对齐健康度（例如，“`ResourceTag` 是否正确同步？”）：

1. 在 §1 子表中查找该类型，确认其处于共享区并已锚定 N 个变体。
2. 打开 `crates/verum_kernel/tests/k_arch_v_alignment.rs` 并搜索 `pin_<name>_variants_aligned` 测试。如果存在，则变体对齐已强制受控。
3. 若不存在特定锚定，该类型仍受通用覆盖锚定（`pin_universal_arch_module_coverage_in_core`、`pin_mod_re_exports_full_surface`）保护——一旦公共表层发生漂移，`mod.vr` 重导出锚定就会失败。

要审计仅限 Verum 的分析库（例如 `core.architecture.mtac.ModalAssertion`）：

1. 打开 `core/architecture/` 下对应的分析库文件。
2. 确认该文件已包含在 §2 区段 3 的 `pin_<module>_module_present` 名册中。
3. 确认辅助函数存在性锚定（针对 `counterfactual` / `adjunction` / `yoneda` 的 `pin_<helper>_helpers_present`）覆盖了该 cog 导出的辅助函数。
