---
sidebar_position: 8
title: Crate 對照表
description: "Verum 技術文件：Crate 對照表。"
locale: "zh-tw"
canonicalId: "architecture/crate-map"
canonicalSha256: "c923fea3cec4c274"
slug: "/zh-tw/docs/architecture/crate-map"
---

# Crate 對照表 {#crate-map}

Verum 編譯器工作區中的每一個 crate——宣告於根目錄 `Cargo.toml` 的全部 43 個成員——及其職責與代表性進入點。整個工作區為單一 Cargo 工作區，位於儲存庫根目錄；下方 `Layer 0 → Layer 4` 的分層反映的是建置相依順序，而非目錄配置。

## 快速開始 {#quick-start}

執行一個涵蓋完整編譯器 crate 堆疊的小型模組——從 `verum_lexer` 與 `verum_fast_parser`，經過 `verum_types`，一路到 `verum_vbc`：

```verum
/// Minimal module exercising the full crate stack from `verum_lexer` to `verum_vbc`.
type CrateLayer is { name: Text, level: Int };

fn main() {
    let layers: List<CrateLayer> = [
        CrateLayer { name: "verum_common", level: 0 },
        CrateLayer { name: "verum_fast_parser", level: 1 },
        CrateLayer { name: "verum_types", level: 2 },
        CrateLayer { name: "verum_vbc", level: 3 },
    ];
    assert_eq(layers.len(), 4);
    assert_eq(layers[3].name, "verum_vbc");
    print(f"crate-map verified {layers.len()} layers up to {layers[3].name}");
}
```

## 第 0 層 —— 基礎設施 {#layer-0-foundation}

| Crate | 用途 | 核心檔案 |
|-------|---------|-----------|
| `verum_common` | 共享語意型別原語（`List`、`Text`、`Map`、`Set`、`Maybe`、`Shared`）、標準 CBGR 配置常數與配置標頭偏移量——所有其他編譯器 crate 皆相依於此。 | `semantic_types.rs`, `layout.rs`, `cbgr.rs`, `shared.rs` |
| `verum_error`  | 集中式錯誤階層：所有 crate 皆可存取的單一 `VerumError`，讓跨 crate 的錯誤無需動態錯誤裝箱即可組合。 | `error.rs`, `unified.rs`, `context.rs` |

## 第 1 層 —— 剖析 {#layer-1-parsing}

| Crate | 用途 | 核心檔案 |
|-------|---------|-----------|
| `verum_lexer`        | 具備 O(1) 有界堆疊框架的原生零相依性手寫掃描器，外加供 IDE 工具使用的無損瑣細符號（trivia）詞法分析。 | `scanner.rs`, `unicode_tables.rs`, `token.rs`, `lexer.rs`, `lossless.rs` |
| `verum_fast_parser`  | 主要遞迴下降剖析器——直接剖析為 AST，零無損樹開銷。編譯管線所使用的作用中剖析器。 | `decl.rs`, `expr.rs`, `ty.rs`, `stmt.rs`, `pattern.rs`, `proof.rs`, `parser.rs`, `recovery.rs`, `attr_validation.rs`, `safe_interpolation.rs` |
| `verum_parser`       | IDE 剖析器：無損（`syntax_bridge::LosslessParser`）與增量（`IncrementalDocument`）。不在編譯路徑上——編譯由 `verum_fast_parser` 負責——但由 `verum_lsp` 用於格式化、診斷與語意標記，同時也用於 `vtest` 與整合測試。 | `syntax_bridge.rs`, `incremental.rs`, `ast_sink.rs`, `recovery_parser.rs` |
| `verum_ast`          | AST 節點定義、中繼函式註冊表（`meta_fn.rs`）與結構化原始碼定義編碼。 | `expr.rs`, `ty.rs`, `pattern.rs`, `decl.rs`, `meta_fn.rs`, `source_definition.rs` |
| `verum_ast_derive`   | 程序巨集 crate（`#[derive(DefinitionNode)]`），為 `verum_ast` 定義識別產生淺層、結構有界的欄位編碼器。 | `lib.rs` |
| `verum_syntax`       | 供格式化工具、IDE 與結構化編輯工具使用的無損（紅黑，red–green）語法樹基礎設施。 | `lib.rs`, `green.rs`, `red.rs`, `syntax_kind.rs`, `incremental.rs` |

## 第 1.5 層 —— 共享協定型別 {#layer-1-5-shared-protocol-types}

| Crate | 用途 | 核心檔案 |
|-------|---------|-----------|
| `verum_protocol_types` | 基礎協定 / GAT / CBGR 述詞 / 特化格（specialisation-lattice）**僅含型別定義**，不含驗證邏輯。位於 `verum_ast` 與型別／SMT crate 之間，讓 `verum_types` 與 `verum_smt` 都能相依於它而不會產生循環相依。 | `lib.rs`, `protocol_base.rs`, `gat_types.rs`, `cbgr_predicates.rs`, `specialization.rs` |

## 第 2 層 —— 型別系統與驗證 {#layer-2-type-system-verification}

| Crate | 用途 | 核心檔案 |
|-------|---------|-----------|
| `verum_types`        | 型別推論、合一（unification）、精化型別、相依型別、立方型別、協定一致性（coherence）、窮舉性檢查、上下文解析、計算屬性、種類推論（kind inference）、變異數（variance）、QTT 使用量追蹤，以及分片式 `VRMETA2` 中繼資料索引。 | `infer/`, `unify.rs`, `refinement.rs`, `cubical.rs`, `cubical_bridge.rs`, `protocol.rs`, `exhaustiveness/`, `proof_obligations.rs`, `computational_properties.rs`, `core_metadata.rs`, `core_metadata_index.rs`, `core_pipeline.rs` |
| `verum_cbgr`         | 三層參考分析套件（CBGR——基於計數器的世代參考）。所有在編譯期決定 `&T` 參考能否從 Tier 0（預設，執行期檢查）晉升為 Tier 1（已證明安全）的分析皆位於此處。 | `tier_analysis.rs`, `escape_analysis.rs`, `ownership_analysis.rs`, `concurrency_analysis.rs`, `lifetime_analysis.rs`, `nll_analysis.rs`, `polonius_analysis.rs`, `smt_alias_verification.rs`, `points_to_analysis.rs`, `predicate_abstraction.rs`, `dominance_analysis.rs` |
| `verum_smt`          | 權能路由 SMT 層：基於可插拔求解器配接器 trait 的投資組合執行器、憑證存放區、證明重播橋接器、精化／相依／窮舉性後端、立方策略、分離核心橋接器。後端介面與求解器無關；具體配接器則位於功能旗標（feature flags）之後。 | `capability_router.rs`, `portfolio_executor.rs`, `solver_adapters.rs`, `solver_capability.rs`, `proof_search.rs`, `cubical_tactic.rs`, `cert_store.rs`, `refinement_backend.rs`, `dependent_backend.rs`, `exhaustiveness_backend.rs`, `separation_kernel_bridge.rs` |
| `verum_verification` | 霍爾邏輯（Hoare logic）、VCGen（驗證條件產生器）、漸進式驗證層級、策略求值、相依驗證器、憑證重播、核心複檢進入點。 | `hoare_logic.rs`, `vcgen.rs`, `level.rs`, `proof_validator.rs`, `tactic_evaluation.rs`, `dependent_verification.rs`, `cert_replay.rs`, `kernel_recheck.rs`, `passes/` |
| `verum_proof`        | 可攜式、`#![forbid(unsafe_code)]` 原生證明項檢查器，零編譯器或 SMT 求解器相依性。擁有 `verum-native/1`（與 `verum-native-funext/1`）雙重替換（`proof_checker.rs`）+ NbE（`proof_checker_nbe.rs`）憑證檢查器、有界重播准入與工作行程隔離、Lean 匯出，以及獨立的 `verum-proof` 二進位檔。 | `proof_checker.rs`, `proof_checker_nbe.rs`, `admission.rs`, `derivation.rs`, `limits.rs`, `process.rs`, `lean_export.rs`, `main.rs` |
| `verum_kernel`       | **LCF 風格的可信證明核心（trusted proof kernel）。** 重新匯出 `verum_proof` 的雙重替換 + NbE 檢查器（`proof_checker.rs`、`proof_checker_nbe.rs`），並提供中繼宇宙提升（universe-lift）檢查器、證明樹、公理註冊表、標準規則測試組、差異化核心註冊表、內建分派、ATS-V 架構型別檢查、分離邏輯，以及健全性結構描述（soundness-schema）匯出器——將抽象的 38 條規則核心健全性結構描述目錄匯出至 Lean、Coq、Isabelle（結構片段）與 Agda（清單），這與 `verum export` 不同，後者會對外部證明輔助器定理匯出執行 fail-closed 拒絕並回傳結束碼 `106`。稽核預算：單一審查員於單次工作階段內完成審查。 | `proof_checker.rs`, `proof_checker_nbe.rs`, `proof_checker_meta.rs`, `proof_tree.rs`, `axiom.rs`, `kernel_registry.rs`, `canonical_battery.rs`, `intrinsic_dispatch.rs`, `differential.rs`, `arch.rs`, `arch_anti_pattern.rs`, `soundness/` |
| `verum_source_proof` | 行程外原始碼證明驗證與範疇化推敲（`verum-source-replay` 二進位檔）。透過 `verum_fast_parser` 將精確的 Verum 原始碼推敲為可攜式 `verum_proof` 原生判定，並在資源受限的宿主工作行程內執行非可信重播。 | `lib.rs`, `main.rs`, `profile.rs`, `scoped.rs`, `finite.rs` |
| `verum_core`         | 型別化管線 IR——`verum_ast` 與 `verum_kernel` 之間的穩定合約，經抽取後讓各驗證階段共用單一 IR，而不必從原始 AST 節點重新推導事實。 | `expr.rs`, `ty.rs`, `module.rs`, `obligation.rs` |
| `verum_diagnostics`  | 錯誤格式化、原始碼範圍（spans）、標籤、程式碼框架與豐富診斷渲染器。 | `diagnostic.rs`, `renderer.rs`, `rich_renderer.rs` |
| `verum_modules`      | 模組解析、並行載入器、一致性（coherence）檢查器、cog 解析器、檔案掛載處理、精化資訊傳播、可見性與匯出表。 | `loader.rs`, `resolver.rs`, `coherence.rs`, `parallel.rs`, `cog_resolver.rs`, `file_mount.rs`, `exports.rs`, `imports.rs`, `visibility.rs` |

## 第 3 層 —— 執行（VBC 優先） {#layer-3-execution-vbc-first}

| Crate | 用途 | 核心檔案 |
|-------|---------|-----------|
| `verum_vbc`     | Verum 位元組碼：指令集、序列化／反序列化器、封存檔（`.vbca`）格式、直譯器（Tier 0）、從型別化原始碼／IR 產生 VBC 程式碼、單態化器、內建函式註冊表、FFI 封送處理／跳板（trampolines）、記憶體內連結器、CBGR 執行期檢查。 | `instruction.rs`, `bytecode.rs`, `format.rs`, `module.rs`, `archive.rs`, `serialize.rs`, `deserialize.rs`, `interpreter/`, `codegen/`, `intrinsics/`, `ffi/`, `mono/`, `linker.rs`, `cbgr.rs`, `cbgr_analysis.rs`, `value.rs`, `validate.rs` |
| `verum_codegen` | LLVM（CPU，Tier 1 AOT）與 MLIR（GPU，`@device(gpu)`）後端。將 VBC 直接降階為 LLVM IR（加上內嵌 `.ll` 內建模組——零 C/C++ 墊片）或 MLIR GPU 方言；LLVM 端涵蓋目標三元組閘控、系統呼叫註冊表、暫存器／SIMD／MMIO／中斷 IR 及執行期 IR 輔助程式；MLIR 端涵蓋 AOT GPU 二進位檔發射、方言串接與實驗性 JIT。 | `llvm/vbc_lowering.rs`, `llvm/instruction.rs`, `llvm/target_triple.rs`, `llvm/syscall_registry.rs`, `llvm/runtime.rs`, `llvm/platform_ir.rs`, `llvm/native_intrinsic.rs`, `mlir/vbc_lowering.rs`, `mlir/aot/`, `mlir/jit/`, `mlir/dialect/`, `link.rs`, `proof_export.rs` |

## 第 4 層 —— 編排與工具 {#layer-4-orchestration-tools}

| Crate | 用途 | 核心檔案 |
|-------|---------|-----------|
| `verum_compiler`    | 編譯管線編排：各階段、衍生巨集（derives）、衛生性、封存檔上下文載入器、內嵌標準程式庫啟動引導、`VRMETA2` 中繼資料附屬檔載入、內容定址儲存、增量編譯器、單一模組路徑、分階段管線、lint 引擎、語意查詢、目標規格、連結器組態、設定檔系統。 | `pipeline.rs`, `pipeline/`, `phases/`, `derives/`, `hygiene/`, `passes/`, `archive_ctx_loader.rs`, `archive_metadata.rs`, `embedded_stdlib.rs`, `embedded_stdlib_metadata.rs`, `core_source.rs`, `core_compiler.rs`, `core_cache.rs`, `precompile.rs`, `incremental_compiler.rs`, `staged_pipeline.rs`, `linker_config.rs`, `lint.rs`, `quote.rs` |
| `verum_stdlib_precompiler` | 獨立二進位檔，負責產製 `target/precompiled-stdlib/runtime.vbca` 及其 `VRMETA2` 中繼資料伴隨檔。當快取封存檔的 BLAKE3 總和檢查碼過時時，由 `verum_compiler/build.rs` 呼叫執行。獨立於 `verum_cli` 之外，以避免需要內嵌封存檔才能建置 CLI 的雞生蛋循環問題。 | `main.rs` |
| `verum_lsp`         | Language Server Protocol 實作（LSP 3.17）：自動補全、診斷、懸停提示、程式碼動作、語意標記、精化驗證、窮舉性提示、CBGR 提示、行內數值、型別階層、工作區索引、指令碼模式剖析。 | `backend.rs`, `completion.rs`, `quick_fixes.rs`, `diagnostics.rs`, `hover.rs`, `exhaustiveness.rs`, `cbgr_hints.rs`, `refinement_validation.rs`, `semantic_tokens.rs`, `workspace_index.rs`, `source_parsing.rs`, `project_context.rs` |
| `verum_dap`         | 除錯配接器協定（Debug Adapter Protocol）伺服器。 | `adapter.rs`, `server.rs`, `session.rs`, `variables.rs` |
| `verum_workbench`   | Verum Studio 宿主端、專案分析、經審查的代理操作、行程外原始碼證明整合，以及瀏覽器工作區 UI。 | `src/`, `ui/` |
| `verum_cli`         | 命令列前端（`verum` 二進位檔）。容納所有子指令：`build`、`run`、`test`、`check`、`lint`、`fmt`、`lsp`、`dap`、`studio`、`repl`、`bench`、`analyze`、`audit`、`cache`、`cog-registry`、`doc`、`doctor`、`explain`、`init`、`llm-tactic`、`package`（`publish`/`search`）、`proof-draft`、`proof-repair`、`proof-repl`、`stdlib`、`verify`、`watch` 等。 | `main.rs`, `commands/` |
| `verum_integration_tests` | 跨整個工作區的端對端整合測試套件。 | `lib.rs` |
| `verum_test_support` | 測試套件建置所依據的共享輔助工具，讓測試夾具與計時測試架能集中撰寫一次，而不必分散於各個 crate。 | `lib.rs` |

## 一致性執行器（`vcs/`） {#conformance-runners-vcs}

有五個工作區成員位於 `crates/` 之外。它們是 Cargo 工作區建置的一部分，而非獨立的儲存庫。

| Crate | 用途 | 核心檔案 |
|-------|---------|-----------|
| `vtest`  | 一致性測試套件執行器。讀取每個 `.vr` 規格檔頂部的 `@test:` / `@level:` / `@tier:` 指示詞，並執行每個指示詞所指定的階段——剖析、型別檢查、驗證、編譯、執行，或跨層級差異比較。 | `vcs/runner/vtest` |
| `vbench` | 用於 `L4-performance` 層級的基準測試執行器。 | `vcs/runner/vbench` |
| `verum_vfuzz`（`vfuzz` 二進位檔） | 針對一致性語料庫的基於屬性之模糊測試（fuzzing）測試架。 | `vcs/runner/vfuzz` |
| `isabelle_graph_import` | 匯入 Isabelle 理論圖，供外部證明器交叉檢查路徑使用。 | `vcs/tools/isabelle_graph_import` |
| `meta_engines` | 針對相同輸入比較編譯期中繼執行引擎的差異化測試架。 | `vcs/differential/meta_engines` |

## 外部繫結 {#external-bindings}

`crates/llvm/` 子工作區包含樹內建置的 LLVM/MLIR 繫結——Verum **不**使用 `inkwell` 或 `melior`；LLVM/MLIR 介面由樹內自行維護，使編譯器得以精確鎖定其所依賴的 LLVM 23.1.8 API。

| Crate | 用途 |
|-------|---------|
| `verum_llvm_sys`      | 針對 LLVM 與 LLD 的低階 FFI 繫結，從本機原始碼建置。 |
| `verum_llvm`          | 封裝 `verum_llvm_sys` 的安全 Rust 包裝層，提供細粒度最佳化控制。 |
| `verum_llvm_derive`   | 供 `verum_llvm` 使用的程序巨集。 |
| `verum_mlir_sys`      | 針對 MLIR C API 的低階 FFI 繫結。 |
| `verum_mlir`          | 封裝 `verum_mlir_sys` 的安全 Rust 繫結。 |
| `verum_mlir_macro`    | 供 `verum_mlir` 使用的程序巨集。 |
| `verum_tblgen`        | 針對 TableGen 的安全 Rust 繫結。 |

另外兩個工作區成員（`crates/cvc5-sys` 與 `crates/z3-src`，加上上表列出的 41 個 crate，使工作區總計達 43 個成員）提供專供 `verum_smt` 使用的內部 SMT 求解器繫結。公開驗證層維持與求解器無關，且不會將語言語意綁定於任何外部求解器廠商。

## 建置順序 {#build-order}

`cargo` 會自動解析相依有向無環圖（DAG）；概念上的順序如下：

```
1.  verum_common, verum_error, verum_syntax, verum_proof, verum_test_support
2.  verum_ast_derive → verum_ast
3.  verum_lexer, verum_diagnostics, verum_protocol_types
4.  verum_fast_parser, verum_parser
5.  verum_core, verum_kernel, verum_source_proof
6.  verum_cbgr, verum_modules
7.  verum_vbc
8.  verum_types
9.  verum_smt
10. verum_verification
11. verum_codegen
12. verum_compiler
13. verum_stdlib_precompiler  (build-time tool, invoked by verum_compiler/build.rs)
14. verum_lsp, verum_dap, verum_workbench, verum_cli, verum_integration_tests
```

`crates/llvm/` 下的 LLVM/MLIR 子工作區會依其自身的內部順序建置（`*_sys` → `*_derive` / `*_macro` → 安全包裝層），並由 `verum_codegen`（以及 `verum_vbc` 所使用的 `verum_mlir`）消費。

## 另請參閱 {#see-also}

- **[架構概觀](/zh-tw/docs/architecture/overview)** —— 各 crate 如何組合成五層管線。
- **[編譯管線](/zh-tw/docs/architecture/compilation-pipeline)** —— 依執行順序排列的各個階段。
- **[可信核心](/zh-tw/docs/architecture/trusted-kernel)** —— 什麼在可信計算基礎（TCB）內、什麼不在，以及 `verum_proof` 與 `verum_kernel` 如何在為 Lean、Coq、Isabelle（結構片段）與 Agda（清單）匯出抽象 38 條規則核心健全性結構描述目錄的同時維持檢查核心的精簡（這與會以結束碼 `106` 拒絕外部證明輔助器定理匯出的 `verum export` 不同）。
- **[CBGR 內部原理](/zh-tw/docs/architecture/cbgr-internals)** —— `verum_cbgr` 內的分析套件。
- **[VBC 位元組碼](/zh-tw/docs/architecture/vbc-bytecode)** —— 位於 `verum_vbc` 核心的格式與直譯器。
