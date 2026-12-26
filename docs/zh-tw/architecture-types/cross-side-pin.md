---
sidebar_position: 92
title: "跨端對齊 —— 核心 ↔ Verum 釘選測試"
description: "Verum 端 `core.architecture.*` 宣告如何與 Rust 端 `verum_kernel::arch*` 列舉、結構體及輔助函式保持對齊。包含釘選規範、偏移偵測，以及完整的雙向盤點清單。"
slug: "/zh-tw/docs/architecture-types/cross-side-pin"
locale: "zh-tw"
canonicalId: "architecture-types/cross-side-pin"
canonicalSha256: "6c1cfbf9019146ef"
---

# 跨端對齊 —— 核心 ↔ Verum 釘選測試 {#cross-side-alignment-kernel-verum-pin-tests}

ATS-V 將其實作拆分至兩端：

- **Verum 端**（`core/architecture/*.vr`）是 cog 在撰寫 `@arch_module(...)` 與純資料分析輔助函式時所見的介面：型別、變體、輔助函式與 `@kernel_discharge(...)` 公理。
- **核心端**（`crates/verum_kernel/src/arch*.rs`）是負責解析 `@arch_module(...)`、建構 `Shape`、執行 46 種模式目錄（`AP-001`..`AP-046`），並透過內建函式（intrinsic）解除架構不變量的 Rust 實作。

兩端必須完全一致。解析器接受變體字串 `"Check"` 以建構 `verum_kernel::arch::Tier::Check`；若 Verum 端的型別被命名為 `Tier.TierCheck`，便沒有任何 cog 能產生可解析的宣告。跨端釘選測試套件（pin test suite）正是為了消除此類靜默偏移（silent drift）。

## 1. 保持同步的項目 {#1-what-stays-in-sync}

釘選規範涵蓋架構型別系統中**每一個共用變體、每一個變體標籤、每一個已釘選的輔助函式、每一個名冊大小，以及每一個穩定的 RFC 代碼**。跨越所有 `core/architecture/*.vr` 與 `crates/verum_kernel/src/arch*.rs` 模組的完整雙向盤點清單，請見 §10。

### 1.1 權能／邊界基本型別 {#1-1-capability-boundary-primitives}

| 元素 | Verum 端 | 核心端 | 形狀／變體數 |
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
| `Boundary`（記錄） | `core.architecture.types.Boundary` | `verum_kernel::arch::Boundary` | 6 個欄位 |
| `MessageType` | `core.architecture.types.MessageType` | `verum_kernel::arch::MessageType` | 4 |
| `BoundaryInvariant` | `core.architecture.types.BoundaryInvariant` | `verum_kernel::arch::BoundaryInvariant` | 5 |
| `WireEncoding` | `core.architecture.types.WireEncoding` | `verum_kernel::arch::WireEncoding` | 5 |
| `BoundaryPhysicalLayer` | `core.architecture.types.BoundaryPhysicalLayer` | `verum_kernel::arch::BoundaryPhysicalLayer` | 4 |
| `CapabilitySchema` | `core.architecture.types.CapabilitySchema` | `verum_kernel::arch::CapabilitySchema` | 3 個欄位 |

### 1.2 生命週期／基礎／層級與分層 {#1-2-lifecycle-foundation-tier-stratum}

| 元素 | Verum 端 | 核心端 | 變體數 |
|---|---|---|---|
| `Lifecycle` | `core.architecture.types.Lifecycle` | `verum_kernel::arch::Lifecycle` | 9（7 個標準 + 2 個舊版） |
| `ConfidenceLevel` | `core.architecture.types.ConfidenceLevel` | `verum_kernel::arch::ConfidenceLevel` | 3 |
| `Foundation` | `core.architecture.types.Foundation` | `verum_kernel::arch::Foundation` | 7 |
| `Tier` | `core.architecture.types.Tier` | `verum_kernel::arch::Tier` | 5 |
| `MsfsStratum` | `core.architecture.types.MsfsStratum` | `verum_kernel::arch::MsfsStratum` | 4 |
| `VerifyStrategy` | `core.architecture.types.VerifyStrategy` | `verum_kernel::arch::VerifyStrategy` | 9 |

### 1.3 CVE 基本型別（建構性／可驗證性／可執行性） {#1-3-cve-primitives-constructive-verifiable-executable}

| 元素 | Verum 端 | 核心端 | 形狀／變體數 |
|---|---|---|---|
| `Purpose`（記錄） | `core.architecture.types.Purpose` | `verum_kernel::arch::Purpose` | 4 個欄位（`role`、`k_min`、`v_min`、`e_min`） |
| `ShapeDeclarations` | `core.architecture.types.ShapeDeclarations` | `verum_kernel::arch::ShapeDeclarations` | 5 個欄位 |
| `CapabilityFieldPresence` | `core.architecture.types.CapabilityFieldPresence` | `verum_kernel::arch::CapabilityFieldPresence` | 2 個欄位（`requires`、`exposes`） |
| `ModuleShape` / `Shape` | `core.architecture.types.ModuleShape` | `verum_kernel::arch::Shape` | 13 個欄位 |
| `ExecutabilitySense` | `core.architecture.types.ExecutabilitySense` | `verum_kernel::arch::ExecutabilitySense` | 3 |
| `CognitiveSubstrate` | `core.architecture.types.CognitiveSubstrate` | `verum_kernel::arch::CognitiveSubstrate` | 4 |
| `FormalAnchoring` | `core.architecture.types.FormalAnchoring` | `verum_kernel::arch::FormalAnchoring` | 7 |
| `CveThresholdK` | `core.architecture.types.CveThresholdK` | `verum_kernel::arch::CveThresholdK` | 3 |
| `CveThresholdV` | `core.architecture.types.CveThresholdV` | `verum_kernel::arch::CveThresholdV` | 3 |
| `CveThresholdE` | `core.architecture.types.CveThresholdE` | `verum_kernel::arch::CveThresholdE` | 3 |
| `CveAxisMode` | `core.architecture.types.CveAxisMode` | `verum_kernel::arch::CveAxisMode` | 3 |
| `CveClosure`（記錄） | `core.architecture.types.CveClosure` | `verum_kernel::arch::CveClosure` | 3 個欄位 |
| `SelfReferenceWitness` | `core.architecture.types.SelfReferenceWitness` | `verum_kernel::arch::SelfReferenceWitness` | 3 個欄位 |
| `FixpointClass` | `core.architecture.types.FixpointClass` | `verum_kernel::arch::FixpointClass` | 3 個欄位 |
| `FixpointCategory` | `core.architecture.types.FixpointCategory` | `verum_kernel::arch::FixpointCategory` | 4 |
| `EndomorphismClass` | `core.architecture.types.EndomorphismClass` | `verum_kernel::arch::EndomorphismClass` | 4 |
| `FixpointTheorem` | `core.architecture.types.FixpointTheorem` | `verum_kernel::arch::FixpointTheorem` | 4 |

### 1.4 缺陷分類法 {#1-4-defect-taxonomy}

| 元素 | Verum 端 | 核心端 | 形狀／變體數 |
|---|---|---|---|
| `ArchitecturalDefect` | `core.architecture.types.ArchitecturalDefect` | `verum_kernel::arch::ArchitecturalDefect` | 10 個欄位 |
| `DefectKind` | `core.architecture.types.DefectKind` | `verum_kernel::arch::DefectKind` | 4 |
| `Resolution` | `core.architecture.types.Resolution` | `verum_kernel::arch::Resolution` | 3 |
| `AntiPatternCode` | `core.architecture.anti_patterns.AntiPatternCode` | `verum_kernel::arch_anti_pattern::AntiPatternCode` | 46 |
| `AntiPatternViolation` | `core.architecture.anti_patterns.AntiPatternViolation` | `verum_kernel::arch_anti_pattern::AntiPatternViolation` | 5 個欄位 |
| `Severity` | `core.architecture.anti_patterns.Severity` | `verum_kernel::arch_anti_pattern::Severity` | 3 |
| `DiagnosticContext` | `core.architecture.anti_patterns.DiagnosticContext` | `verum_kernel::arch_anti_pattern::DiagnosticContext` | 記錄（Verum 摘要鏡像／完整核心上下文） |

### 1.5 語料庫層級 {#1-5-corpus-level}

| 元素 | Verum 端 | 核心端 | 形狀／變體數 |
|---|---|---|---|
| `CorpusInvariant` | `core.architecture.corpus.CorpusInvariant` | `verum_kernel::arch_corpus::CorpusInvariant` | 4 |
| `CorpusViolation` | `core.architecture.corpus.CorpusViolation` | `verum_kernel::arch_corpus::CorpusViolation` | 記錄 |
| `CorpusReport` | `core.architecture.corpus.CorpusReport` | `verum_kernel::arch_corpus::CorpusReport` | 記錄 |

在屬性剖析方面，`core.architecture.parse.ArchParseError` 鏡像了 5 個標準 Verum 錯誤變體（`UnknownField`、`InvalidValue`、`MissingRequired`、`UnknownVariant`、`NotAnArchModuleAttribute`），並實作了 `Display`、`Debug`、`PartialEq` 與 `Eq`；而 `verum_kernel::arch_parse::ArchParseError` 則額外加入了第 6 個僅限核心端的 `DuplicateDeclaration` 變體，用於表示沒有隱含覆寫優先順序的重複宣告或重複欄位。

### 1.6 輔助函式對齊 {#1-6-helper-function-alignment}

釘選套件強制要求已釘選的核心 `tag()` / `code()` / `rank()` / 述詞方法在 `core/architecture/*.vr` 中皆具備對應的 Verum 端 `public fn` 輔助函式：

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
- `core/architecture/types.vr` 中的 13 個便利權能建構函式（`capability_time_bounded`、`capability_spawn_structured`、`capability_spawn_detached`、`capability_spawn_deadlined`、`capability_persist_database`、`capability_persist_disk`、`capability_persist_log`、`capability_http_inbound`、`capability_http2_inbound`、`capability_http3_inbound`、`capability_http_outbound`、`capability_grpc_inbound`、`capability_websocket_inbound`）
- 2 個便利 `ExpirationPolicy` 建構函式（`expiration_after_duration`、`expiration_at_seconds`）

## 2. 釘選測試契約 {#2-the-pin-test-contract}

跨端釘選套件位於 `crates/verum_kernel/tests/k_arch_v_alignment.rs`（透過 `cargo test -p verum_kernel --test k_arch_v_alignment` 執行），並將其不變量組織成九個結構帶：

| 結構帶 | 涵蓋範圍 |
|---|---|
| 變體與格式對齊 | 每個共用列舉的變體集合與標籤字串（`Tier`、`MsfsStratum`、`Foundation`、`Lifecycle`、`Capability`、`VerifyStrategy`、`AntiPatternCode`、CVE 基本型別、`FixpointClass`、`SelfReferenceWitness`、`ArchitecturalDefect`、`Observer`、`ModalAssertion`、`CveClosure`、`CapabilityFieldPresence`） |
| 名冊與閉包釘選 | 精確的名冊大小（`AntiPatternCode` = 46、`Observer` = 5、`CorpusInvariant` = 4、`arch_module_canonical_fields` = 13）以及窮舉 27 個格位的 `seven_configurations_closure_exhaustive` |
| 模組與重新匯出存在性 | `composition.vr`、`corpus.vr`、`phase.vr`、`parse.vr`，以及 `core/architecture/mod.vr` 中的同層重新匯出 |
| 輔助函式、解析器與檢查存在性 | 全部 46 種反模式的 `check_*` 函式、紅隊測試檢查與公理、具型別屬性解析器、輔助屬性型別，以及 `counterfactual`、`adjunction` 與 `yoneda` 的可操作化（operationalisation）輔助函式 |
| 標準程式庫涵蓋率與登錄表 | `core/math/`、`core/verify/`、`core/proof/` 的 `@arch_module(...)` 涵蓋率、`core/` 的全面涵蓋率，以及 `frameworks/registry.vr` 與 `frameworks/mod.vr` 的對照 |
| 權能本體與紅隊測試資料 | 核心端 `canonical_capability_registry()`（7 個標準標籤）↔ `capability_ontology.vr` 與 `PhaseInputs` 傳播 |
| 編譯器管線與權能推論 | `Session.arch_shape_registry`、跨 cog `PhaseInputs` 插槽、模組層級 `@framework` 引用彙總、主體層級權能推論本體與 AST 走訪器 |
| 遞移同儕走訪器 | `arch_transitive.rs` DFS 走訪器、`PhaseInputs` 傳播、`Session` 解析器，以及深度 `≥ 2` 存活性檢查 |
| 公開檔案衛生 | `pin_no_internal_references_in_arch_vr` 確保 `core/architecture/*.vr` 不含內部規格路徑參考 |

**三個結構性不變量：**

1. **變體集合相等性。** 針對 §1 中每個已釘選的列舉，核心端 `tag()` / `code()` / `name()` 方法產生的變體標籤集合必須等於已釘選的標準名冊，且每個對應的變體記號（token）都必須存在於 Verum 端。
2. **名冊大小釘選。** 每個完整名冊輔助函式（`observer_full_canonical_roster`、`anti_pattern_full_roster`、`corpus_invariant_full_list`、`arch_module_canonical_fields`、`seven_configurations_closure_exhaustive`）皆釘選至其精確大小或窮舉定義域。擴充目錄時，必須在同一個變更集中更新釘選。
3. **輔助函式存在性。** 每個可操作化輔助函式必須以 `public fn <helper_name>` 形式存在於 `core/architecture/*.vr` 中，而 Rust 型別系統則會強制檢查核心端的對應項目。

當 CI 執行釘選套件時，任一方向的偏移皆會失敗並輸出診斷訊息，指明缺失或不符的元素。

## 3. 為何採用真實測試而非註解 {#3-why-a-real-test-rather-than-a-comment}

僅以註解斷言「跨端對齊已釘選」而無可執行的測試，會製造出一種*說謊的不變量（lying invariant）*：Verum 端的宣告可能會靜默地與核心解析器產生分歧（例如在 `verum_kernel::arch_parse::parse_tier` 僅接受 `"Check"` 時宣告 `| TierCheck`）。`pin_tier_variants_aligned` 明確斷言 `| Check` 存在且 `| TierCheck` 不存在，將對齊規則轉化為由建置強制執行的檢查，而非單純的文字敘述。

## 4. 新增變體 —— 工作流程 {#4-adding-a-new-variant-the-workflow}

新增架構概念（新的 `Capability` 變體、新的 `Lifecycle` 階段，或新的反模式代碼）遵循固定模式的變更集流程：

1. **優先更新核心端。** 在 `crates/verum_kernel/src/arch*.rs` 中新增 Rust 列舉變體、其 `tag()` / `code()` / `name()` 分支，以及任何 `impl` 方法或 `check_*` 擴充。
2. **更新 Verum 端。** 在對應的 `core/architecture/*.vr` 檔案中新增該變體、其 `public fn` 輔助函式分支，並在適用時於 `core/architecture/mod.vr` 新增重新匯出。
3. **更新釘選測試。** 調高預期的名冊大小，並將新的變體／標籤／檢查新增至 `crates/verum_kernel/tests/k_arch_v_alignment.rs`。
4. **更新文件。** 擴充相關的目錄頁面（反模式、基本型別、MTAC、CVE）以說明新的變體。

缺少任一個程式碼步驟的變更集會立即在 CI 失敗。

## 5. 標準程式庫規範釘選 {#5-stdlib-discipline-pins}

除了核心 ↔ Verum 介面層對齊之外，`k_arch_v_alignment.rs` 亦針對 `core/` 強制執行標準程式庫規範不變量：

### `pin_math_cogs_have_arch_module` {#pinmathcogshavearchmodule}

直接位於 `core/math/` 下的每個 `.vr` 檔案皆必須帶有 `@arch_module(...)` 自我宣告（下限至少為 60 個檔案）。子目錄（`frameworks/`、`foundations/`）則由全面涵蓋率釘選與登錄表釘選檢查。

### `pin_registry_covers_mod_mounts` {#pinregistrycoversmodmounts}

`core/math/frameworks/mod.vr` 中的每個公開 `mount core.math.frameworks.X` 目標皆必須透過 `registry_register(r, framework_record_new(...))` 登錄於 `core/math/frameworks/registry.vr` 中：

- 所有 15 個標準掛載目標（`lurie_htt`、`schreiber_dcct`、`connes_reconstruction`、`petz_classification`、`arnold_catastrophe`、`baez_dolan`、`owl2_fs`、`diakrisis`、`diakrisis_biadjunction`、`diakrisis_stack_model`、`diakrisis_extensions`、`diakrisis_acts`、`bounded_arithmetic`、`registry`、`msfs`）皆出現於 `mod.vr`。
- 所有 29 個已登錄框架 —— 15 個 Standard 層級（7 個引用套件 + 6 個基礎實作 `zfc_two_inacc`、`hott`、`cubical`、`mltt`、`cic`、`eff` + `diakrisis` + `actic.raw`）加上 14 個 VerifiedExtension 項目（4 個 diakrisis 擴充 + 4 個 MSFS 目錄 + 6 個有界算術項目）—— 皆出現於 `registry.vr`。
- `populate_full_canonical` 與 `expected_full_canonical_count()` 必須對外公開，且與 29 筆的精確字面登錄計數相符。

### `pin_no_internal_references_in_arch_vr` {#pinnointernalreferencesinarchvr}

`core/architecture/*.vr` 下的全部十二個檔案皆不得包含任何內部規格路徑參考，以維持標準程式庫介面的自我完備性。

### `pin_capability_ontology_aligned` {#pincapabilityontologyaligned}

核心端靜態函式 `verum_kernel::arch::canonical_capability_registry()` 回傳的 7 個標準權能標籤（`logger`、`metrics`、`tracing`、`config_read`、`config_admin`、`supervisor_spawn`、`kernel_intrinsic`）與 `core/architecture/capability_ontology.vr` 中宣告的完全相同。新增標準權能時，必須同步更新兩端以及此釘選。

### `pin_phase_inputs_wires_red_team_data` {#pinphaseinputswiresredteamdata}

`verum_kernel::arch_phase::run_arch_phase_one_with` 預設會從 `canonical_capability_registry()` 填入 `DiagnosticContext.capability_ontology_registry`，藉此在真實的編譯器建置中啟用 AT-1 自訂權能本體檢查，而非僅在獨立單元測試中執行。

### `pin_compiler_phase_wires_foreign_foundation_constructs` {#pincompilerphasewiresforeignfoundationconstructs}

`crates/verum_compiler/src/pipeline/ats_v_phase.rs` 必須呼叫 `run_arch_phase_one_with`（而非裸呼叫 `run_arch_phase_one`），並以透過 `extract_foreign_foundation_constructs` 擷取的 `foreign_foundation_constructs` 建構 `PhaseInputs`，藉此在真實建置中啟用 `AP-026 FoundationContentMismatch`。

### `pin_verify_cogs_have_arch_module` / `pin_proof_cogs_have_arch_module` {#pinverifycogshavearchmodule-pinproofcogshavearchmodule}

直接位於 `core/verify/` 與 `core/proof/` 下的每個 `.vr` 檔案皆必須帶有 `@arch_module(...)` 自我宣告。

### `pin_universal_arch_module_coverage_in_core` {#pinuniversalarchmodulecoverageincore}

`core/` 標準程式庫在所有包含模組宣告的 `.vr` 檔案中維持 **100% `@arch_module` 涵蓋率**：在 `core/` 下遞迴搜尋（排除 `target/`）的每個 `.vr` 檔案，凡是以 `module core...;` 標頭剖析成功者，皆必須帶有可被 `verum_fast_parser::FastParser` 與 `verum_kernel::arch_parse::declared_arch_shape_of_module` 接受的有效模組邊界 `@arch_module(...)` 中繼資料。此釘選斷言的是完整的宣告涵蓋率且零遺漏（而非證明涵蓋率或模組一致性），並以 `k_arch_v_alignment.rs` 中的迴歸健全性下限（至少 1500 個已註記 cog）作為後盾，以防止誤刪目錄。不含 `module core...;` 標頭的檔案將自動略過。

### `pin_counterfactual_helpers_present` / `pin_adjunction_helpers_present` / `pin_yoneda_helpers_present` {#pincounterfactualhelperspresent-pinadjunctionhelperspresent-pinyonedahelperspresent}

三個可操作化釘選斷言 `core/architecture/counterfactual.vr`、`adjunction.vr` 與 `yoneda.vr` 必須提供完整的 `public fn` 標籤、述詞與健全性釘選輔助函式介面。

## 6. 編譯器管線與權能推論釘選 {#6-compiler-pipeline-and-capability-inference-pins}

六項釘選鎖定了 `verum_kernel` 與 `verum_compiler` 之間的邊界，確保跨 cog 解析與主體層級權能推論能在真實編譯中運作：

- **`pin_phase_inputs_cross_cog_fields_present`** —— 驗證 `PhaseInputs` 公開了 `composed_foundations`、`cited_lifecycles` 與 `callee_tiers`，且 `run_arch_phase_one_with` 會將此三者傳播至 `DiagnosticContext`（啟用 `AP-005`、`AP-009` 與 `AP-004`）。
- **`pin_compiler_session_arch_shape_registry_present`** —— 驗證 `verum_compiler::session::Session` 公開了 `arch_shape_registry`、`register_arch_shape`、`resolve_composed_foundations`、`resolve_cited_lifecycles` 與 `resolve_callee_tiers`，且 `ats_v_phase.rs` 會透過 `run_arch_phase_for_attrs_registry_aware` 呼叫它們。
- **`pin_compiler_phase_aggregates_module_wide_framework_citations`** —— 驗證 `ats_v_phase.rs` 會透過 `collect_module_wide_foreign_foundations(module)` 走訪 `module.items`，使 `AP-026` 能看見整個模組主體中的所有 `@framework(...)` 引用。
- **`pin_capability_inference_ontology_present`** —— 驗證 `verum_kernel::arch_capability_inference::ontology_size()` 至少包含 30 個項目，標準程式庫路徑（例如 `core.io.fs.read_file`、`core.net.http.get`、`core.shell.exec`）可透過 `lookup_capability` 解析，而未知路徑則回傳 `None`。
- **`pin_phase_inputs_inferred_used_capabilities_present`** —— 驗證 `PhaseInputs.inferred_used_capabilities` 會傳播至 `DiagnosticContext.inferred_used_capabilities` 以供 `AP-001` 使用。
- **`pin_compiler_phase_walks_body_for_capability_inference`** —— 驗證 `ats_v_phase.rs` 透過 `lookup_capability` 同時串接了逐項走訪（`infer_used_capabilities_in_item`）與基於列的遞移模組推論（`infer_module_summaries`、`extract_module_facts`、`walk_expr_for_facts`）。

## 7. 遞移同儕走訪器釘選 {#7-transitive-peer-walker-pins}

遞移多跳閉包（`AP-019` + `AP-024`）擁有專屬的四釘選結構帶，用於鎖定跨 cog DFS 走訪的核心 ↔ 編譯器邊界。

此走訪器位於核心端的 `crates/verum_kernel/src/arch_transitive.rs`。兩個策略配接器（`resolve_transitive_lifecycle_regressions`、`resolve_transitive_foundation_downgrades`）與 `for_each_transitive_peer` 組合運作，並依 `depth ≥ 2` 過濾造訪 —— 直接的單跳檢查已由標準同儕解析介面處理。編譯器的 `Session` 公開了 `resolve_transitive_lifecycle_regressions` 與 `resolve_foundation_downgrades`，負責填入對應的 `PhaseInputs` 欄位（`transitive_lifecycle_regressions`、`foundation_downgrades`），並將其傳播至 `DiagnosticContext`。

### `pin_transitive_walker_present` {#pintransitivewalkerpresent}

斷言 `crates/verum_kernel/src/arch_transitive.rs` 提供以下標準介面：

- `pub fn for_each_transitive_peer`
- `pub fn resolve_transitive_lifecycle_regressions`
- `pub fn resolve_transitive_foundation_downgrades`
- `pub const MAX_TRANSITIVE_DEPTH`
- `pub struct PeerVisit`

`MAX_TRANSITIVE_DEPTH = 32` 為具備循環防護的深度上限。

### `pin_phase_inputs_transitive_fields_present` {#pinphaseinputstransitivefieldspresent}

同時斷言 `PhaseInputs` 公開了 `transitive_lifecycle_regressions` 與 `foundation_downgrades`，且 `run_arch_phase_one_with` 會將其傳播至 `DiagnosticContext`。

### `pin_session_transitive_resolvers_present` {#pinsessiontransitiveresolverspresent}

斷言 `crates/verum_compiler/src/session.rs` 公開了 `resolve_transitive_lifecycle_regressions` 與 `resolve_foundation_downgrades`，且 `crates/verum_compiler/src/pipeline/ats_v_phase.rs` 會呼叫它們並填入對應的 `PhaseInputs` 欄位。

### `pin_transitive_resolver_correctness` {#pintransitiveresolvercorrectness}

一項功能性存活性釘選：建構一個包含三個 cog 的登錄表（定理 `start` → 定理 `A` → 假設 `B`），呼叫 `resolve_transitive_lifecycle_regressions`，並斷言僅回報了一條迴歸鏈，且其 `intermediate = "A"`、`terminal = "B"`。直接邊 `start → A` 並未迴歸；唯有經過 `A` 到達 `B` 的深度 2 鏈結構成違規。

此結構帶中任何額外的多跳解析器皆應與 `for_each_transitive_peer` 組合，而非重複撰寫 DFS 走訪與循環防護邏輯。

## 8. 診斷套件整合 {#8-diagnostic-bundle-integration}

`verum audit --arch-discharges` 閘門（亦由 `verum audit --bundle` 呼叫，後者會發出帶有 `l4_load_bearing: false` 的執行繫結診斷）會走訪 `crates/verum_cli/src/commands/audit.rs` 中的靜態 `arch_intrinsics` 列表。`pin_audit_bundle_walks_all_ats_v_intrinsics` 釘選了 `audit.rs` 所走訪的全部 **20** 個項目：

- **基礎（8 個）：** `kernel_arch_capability_discipline`、`kernel_arch_boundary_check`、`kernel_arch_composition_check`、`kernel_arch_lifecycle_check`、`kernel_arch_foundation_consistency`、`kernel_arch_anti_pattern_check`、`kernel_arch_cve_closure`、`kernel_arch_soundness_v0`
- **介面層（4 個）：** `kernel_arch_mtac_calculus`、`kernel_arch_counterfactual_engine`、`kernel_arch_adjunction_analyzer`、`kernel_arch_yoneda_equivalence`
- **操作化引擎（4 個）：** `kernel_arch_composition_engine`、`kernel_arch_composition_associative`、`kernel_arch_corpus_verify`、`kernel_arch_phase_orchestrator`
- **紅隊測試閉包（4 個）：** `kernel_arch_capability_ontology_check`（AT-1）、`kernel_arch_yoneda_canonical_roster_complete`（AT-3）、`kernel_arch_theorem_cve_required`（AT-2）、`kernel_arch_consumes_format_check`（AT-5）

此外，`crates/verum_kernel/src/intrinsic_dispatch.rs` 與 `core/architecture/anti_patterns.vr` 還登錄了 **8 個 CVE-AH 內建函式**（`kernel_arch_retracted_citation_check`、`kernel_arch_hypothesis_plan_check`、`kernel_arch_interpretation_in_mature_check`、`kernel_arch_observer_impersonation_check`、`kernel_arch_boundless_audit_check`、`kernel_arch_implicit_substrate_check`、`kernel_arch_anchoring_overextension_check`、`kernel_arch_self_reference_check`），使整個核心分派表中的 `kernel_arch_*` 內建函式總計達 28 個。

## 9. 交叉參考 {#9-cross-reference}

- [可操作化介面](./operationalisation.md)
- [對抗式威脅建模 —— 已封鎖的攻擊向量](./red-team.md)
- [反模式目錄概觀](./anti-patterns/overview.md)

## 10. 完整雙向盤點差異 {#10-full-bidirectional-inventory-diff}

架構型別生態系跨越 `core/architecture/*.vr` 與 `crates/verum_kernel/src/arch*.rs`，可劃分為三個區域。

### 10.1 共用鏡像區域（84 個型別） {#10-1-shared-zone-47-types-alignment-pinned}

橫跨十組配對模組，共有 **84 個型別**同時具備 Rust 端（`crates/verum_kernel/src/arch*.rs` 中的 `pub enum` / `pub struct`）與 Verum 端（`core/architecture/*.vr` 中的 `public type`）宣告：

| 配對模組（`core/architecture/` ↔ `verum_kernel::`） | 數量 | 型別 |
|---|---|---|
| `types.vr` ↔ `arch.rs` | 41 | 列於 §1.1–§1.4 的權能／邊界、生命週期／基礎／層級／分層、CVE、不動點、缺陷、`CapabilityFieldPresence` 與 `ModuleShape`/`Shape` 基本型別 |
| `anti_patterns.vr` ↔ `arch_anti_pattern.rs` | 4 | `AntiPatternCode`、`Severity`、`AntiPatternViolation`、`DiagnosticContext` |
| `corpus.vr` ↔ `arch_corpus.rs` | 3 | `CorpusInvariant`、`CorpusViolation`、`CorpusReport` |
| `composition.vr` ↔ `arch_composition.rs` | 1 | `CompositionResult` |
| `parse.vr` ↔ `arch_parse.rs` | 1 | `ArchParseError`（5 個 Verum 變體實作了 `Display`、`Debug`、`PartialEq`、`Eq`；核心端另新增第 6 個 `DuplicateDeclaration` 變體） |
| `phase.vr` ↔ `arch_phase.rs` | 4 | `ModuleArchResult`、`ArchPhaseReport`、`CompositionStep`、`CompositionVerificationReport` |
| `mtac.vr` ↔ `arch_mtac.rs` | 11 | `TimePoint`、`DecisionOption`、`Decision`、`Observer`、`ArchProposition`、`ModalAssertion`、`ComplexityClass`、`Reversibility`、`ArchEvolution`、`CounterfactualPair`、`AdjunctionWitness` |
| `counterfactual.vr` ↔ `arch_counterfactual.rs` | 6 | `ArchMetric`、`MetricValue`、`InvariantStatus`、`MetricComparison`、`InvariantEvaluation`、`CounterfactualReport` |
| `adjunction.vr` ↔ `arch_adjunction.rs` | 9 | `CanonicalAdjunction`、`RefactoringDirection`、`Refactoring`、`AdjunctionVerdict`、`PreservedCoverage`、`GainedCoverage`、`AdjunctionAnalysis`、`RefactoringChain`、`ChainAnalysis` |
| `yoneda.vr` ↔ `arch_yoneda.rs` | 4 | `ShapeObservation`、`AgreementStatus`、`ObserverAgreement`、`YonedaVerdict` |

這十個模組中的核心列舉、名冊大小與輔助函式介面皆由 `crates/verum_kernel/tests/k_arch_v_alignment.rs` 釘選，並透過 `core/architecture/mod.vr` 重新匯出。

### 10.2 核心專屬區域（24 個型別）—— 解析器、階段與求解器內部實作 {#10-2-kernel-only-zone-9-types-parser-internal-attributes}

下列 Rust 型別僅存在於核心端，因為它們屬於**內部屬性表示法、階段管線銜接（plumbing）、探針描述子、列推論狀態，或 DFS 走訪器狀態**，使用者 `.vr` 程式碼永遠不會直接建構它們：

| 檔案 | 核心專屬型別 | 角色 |
|---|---|---|
| `arch.rs` | `LifecycleMeta`、`BridgeTier`、`DeterministicMarker`、`MtacDecisionAttr`、`MtacModality`、`ArchCorpusAttr` | 逐變體生命週期中繼資料表，以及已解析的 `@bridge_tier(...)`、`@deterministic`、`@mtac_decision(...)` 與 `@arch_corpus(...)` 屬性酬載 |
| `arch_anti_pattern.rs` | `AntiPatternBand`、`AntiPatternCodeMeta`、`ForbiddenCitation`、`ForbiddenRegisterKind`、`ShapeDelta` | 目錄區帶分類／中繼資料，以及供 `AP-006`、`AP-009`、`AP-024` 與 `AP-025` 使用的內部缺陷輸入 |
| `arch_capability_inference.rs` | `OntologyEntry` | 用於主體層級推論的靜態呼叫路徑 → `Capability` 本體資料表項目 |
| `arch_phase.rs` | `PhaseInputs` | 由編譯器提供並經 `run_arch_phase_one_with` 轉發至 `DiagnosticContext` 的輸入 |
| `arch_probe.rs` | `ProbeOutcome`、`AntiPatternProbe` | 用於反模式自我測試的合成存活性探針測試架構型別 |
| `arch_rows.rs` | `RowVar`、`AtomFact`、`Row`、`Summary`、`FnFacts`、`ModuleFacts`、`UnresolvedEdge`、`ModuleSummaries` | 列多型（row-polymorphic）跨程序權能推論求解器狀態 |
| `arch_transitive.rs` | `PeerVisit` | 由 `for_each_transitive_peer` 發出的單步造訪記錄 |

將暫態的解析器、階段與求解器內部結構保留於核心端，可避免將面向使用者的 `.vr` 模組綁定在不穩定的編譯器內部配置上。

### 10.3 Verum 專屬區域（1 個型別）—— 權能本體登錄記錄 {#10-3-verum-only-zone-37-types-analysis-libraries}

| 模組 | Verum 專屬型別 | 用途 |
|---|---|---|
| `core.architecture.capability_ontology` | `CapabilityRegistration` | 逐權能登錄記錄（`name`、描述、特權旗標、棄用中繼資料），作為 `ATS_V_CANONICAL_CAPABILITIES` 的後端資料以達成 AT-1 閉包 |

在核心端，`verum_kernel::arch::canonical_capability_registry()` 直接以 `Vec<String>` 形式公開標準標籤名稱，而 `pin_capability_ontology_aligned` 則會驗證兩端標籤集合的精確相等性。

### 10.4 閱讀盤點清單 {#10-4-reading-the-inventory}

若要稽核特定概念（例如 `ResourceTag` 或 `CounterfactualReport`）的對齊健康狀況：

1. 在 §1 或 §10.1 中找到該型別，以確認其 Verum 端模組與核心端對應項目。
2. 開啟 `crates/verum_kernel/tests/k_arch_v_alignment.rs` 並查詢相符的釘選：
   - 變體層級釘選（`pin_tier_variants_aligned`、`pin_lifecycle_variants_aligned`、`pin_capability_variants_aligned`、`pin_anti_pattern_code_count_canonical`、`pin_observer_canonical_roster_size_five`、`pin_modal_assertion_six_operators` 等）。
   - 模組／輔助函式釘選（`pin_composition_module_present`、`pin_corpus_module_present`、`pin_phase_module_present`、`pin_parse_module_present`、`pin_counterfactual_helpers_present`、`pin_adjunction_helpers_present`、`pin_yoneda_helpers_present`）。
   - 重新匯出與標準程式庫涵蓋率釘選（`pin_mod_re_exports_full_surface`、`pin_universal_arch_module_coverage_in_core`）。
