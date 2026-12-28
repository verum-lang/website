---
sidebar_position: 2
title: 編譯管線
description: "Verum VBC 優先編譯器的端對端階段——直接轉為 AST 的剖析、中繼註冊、驗證、語意分析、VBC 降階、單態化、執行與連結。"
locale: "zh-tw"
canonicalId: "architecture/compilation-pipeline"
canonicalSha256: "7c64b6fb07dd72ae"
slug: "/zh-tw/docs/architecture/compilation-pipeline"
---

# 編譯管線 {#compilation-pipeline}

編譯器採用 **VBC 優先架構**：每個程式都會降階為 VBC（Verum 位元組碼），再由直譯器執行（Tier 0）或透過 LLVM 編譯為原生機器碼（Tier 1）。整個管線的編排位於 `verum_compiler::pipeline::CompilationPipeline`。

## 快速開始 {#quick-start}

編譯並執行包含精化型別的單一檔案模組，讓每個管線階段 —— 剖析、解析、型別檢查、驗證、VBC 降階與執行 —— 端對端完整運行：

```verum
/// Single-file target exercising all compiler phases: lex, parse, resolve, typecheck, verify, lower, execute.
type NonZero is Int{!= 0};

fn checked_div(a: Int, b: NonZero) -> Int {
    a / b
}

fn main() {
    let q = checked_div(84, 2);
    assert_eq(q, 42);
    print(f"compilation-pipeline ok: 84 / 2 = {q}");
}
```

## 依階段除錯 {#debugging-by-phase}

| 失敗症狀 | 管線階段 | 負責 Crate | 診斷指令／旗標 |
|---|---|---|---|
| 語法錯誤／未預期詞符／保留字（`E071`） | 階段 1（詞法分析與剖析） | `verum_lexer`、`verum_fast_parser` | `verum check --parse-only` |
| 未知的 `@macro`、中繼求值或標籤字面值 | 階段 2–3（中繼處理） | `verum_compiler::meta` | `verum check` + `CompileDiag` |
| 精化／`requires`／`ensures` 驗證失敗（`E500`） | 階段 3a（驗證） | `verum_verification`、`verum_smt` | `verum verify --dump-smt <DIR>` / `--profile-obligation` |
| 型別不符（`E400`）、協定（`E405`）或借用（`E312`） | 階段 4（語意分析） | `verum_types`、`verum_cbgr` | `verum check` / `verum explain E####` |
| `&checked T` 逃逸錯誤（`E310`）或非預期的 CBGR 檢查 | 階段 4（CBGR 逃逸分析） | `verum_cbgr` | `verum analyze --escape` |
| 未定義上下文（`E605`）或 `Send`/`Sync` 拒絕 | 階段 4b–4c | `verum_types` | `verum check` |
| VBC 降階／直譯器陷阱或 AOT LLVM 程式碼產生 | 階段 5–7（後端） | `verum_vbc`、`verum_codegen` | `verum run --interp` vs `verum build --timings` |

## 高階架構 {#high-level-shape}

```mermaid
flowchart TD
    SRC[["原始碼 (.vr)"]]

    subgraph FE["前端 · 階段 0–4"]
        direction TB
        F0["0 · 標準程式庫準備<br/><i>內嵌 VBC，跨建置快取</i>"]
        F1["1 · 詞法分析 → 剖析<br/><i>verum_fast_parser</i>"]
        F2["2 · 中繼註冊表 + AST 註冊"]
        F29["2.9 · 安全性閘道<br/><i>[safety] unsafe/ffi/capability</i>"]
        F3["3 · 巨集展開 + 字面值處理"]
        F3A["3a · 合約驗證 (SMT)"]
        F3B["3b · 安全性閘道複檢"]
        F4["4 · 語意分析<br/><i>型別推論 · CBGR</i>"]
        F4A["4a · 自動微分編譯"]
        F4B["4b · 上下文系統驗證"]
        F4C["4c · Send/Sync 驗證"]
        F4D["4d · 相依性分析"]
        F4E["4e · FFI 邊界驗證"]
        F0 --> F1 --> F2 --> F29 --> F3 --> F3A --> F3B --> F4 --> F4A --> F4B --> F4C --> F4D --> F4E
    end

    subgraph BE["VBC 後端 · 階段 5–7"]
        direction TB
        B5["5 · VBC 程式碼產生<br/><i>verum_vbc::codegen</i>"]
        B6["6 · VBC 單態化"]
        B7{{"7 · 執行（兩種模式）"}}
        B7A["直譯器<br/><i>verum_vbc::interpreter</i>"]
        B7B["AOT<br/><i>VBC → LLVM IR → 原生碼<br/>VBC → MLIR → GPU</i>"]
        B75["7.5 · 最終連結（僅限 AOT）"]
        B5 --> B6 --> B7
        B7 --> B7A
        B7 --> B7B
        B7B --> B75
    end

    OUT[["可執行檔 (AOT) / 直譯結果"]]

    SRC --> FE
    FE -- "TypedAST" --> BE
    BE --> OUT
```

## 階段對照表 {#phase-map}

| # | 階段 | 是否並行？ | 核心檔案 |
|---|---|---|---|
| 0   | 標準程式庫準備                           | 每次建置一次           | `phases/phase0_stdlib.rs` |
| 1   | 詞法分析與剖析                           | 逐檔案                 | `verum_lexer`, `verum_fast_parser` |
| 2   | 中繼註冊表與 AST 註冊                    | 循序                   | `phases/meta_registry_phase.rs` |
| 2.9 | 安全性閘道                               | 逐模組                 | `phases/safety_gate.rs` — 依據 `[safety]` 組態拒絕 `unsafe` / `@ffi` |
| 3   | 巨集展開與字面值處理                     | 循序                   | `phases/macro_expansion.rs` |
| 3a  | 合約驗證 (SMT)                           | 逐驗證義務             | `phases/contract_verification.rs` (+ `contract_verification_diagnostics.rs`) |
| 3b  | 安全性閘道複檢                           | 逐模組                 | 與 2.9 相同的閘道，在 `phase_type_check` 內部重新執行以提供縱深防禦 |
| 4   | 語意分析（型別 + CBGR）                  | 逐模組                 | `verum_types::infer`, `phases/semantic_analysis.rs` |
| 4 (ATS-V) | 架構型別檢查                       | 逐模組                 | `pipeline/ats_v_phase.rs`（`CompilationPipeline::phase_ats_v`）— 透過 `verum_kernel::arch_phase` 檢查 `@arch_module(...)` 宣告 |
| 4a  | 自動微分編譯                             | 逐 `@differentiable`   | `phases/autodiff_compilation.rs` |
| 4b  | 上下文系統驗證                           | 逐函式                 | `phases/context_validation.rs` — 受 `[context].enabled` 控制 |
| 4c  | Send/Sync 驗證                           | 逐模組                 | `phases/send_sync_validation.rs` |
| 4d  | 相依性分析                               | 逐模組                 | `phases/dependency_analysis.rs` — 強制執行目標設定檔限制（`no_std` / `no_alloc`） |
| 4e  | FFI 邊界驗證                             | 逐模組                 | `phases/ffi_boundary.rs` — 受 `[safety].ffi` 控制 |
| 4f  | 進入點偵測                               | 每次建置一次           | `phases/entry_detection.rs` — 選取 `fn main` 或指令碼包裝器 |
| 4g  | 已驗證合約註冊                           | 每次建置一次           | `phases/verified_contract.rs`（證明端另見 `phases/proof_verification.rs` / `proof_erasure.rs`） |
| 4h  | 橋接解除檢查                             | 逐橋接                 | `phases/bridge_discharge_check.rs` — 解除 Diakrisis IOU 公理 |
| 5   | VBC 程式碼產生                           | 逐函式                 | `phases/vbc_codegen.rs`, `verum_vbc::codegen` |
| 5a  | CFG 建構                                 | 逐函式                 | `phases/cfg_constructor.rs`（僅限驗證軌道） |
| 5b  | 委派展開                                 | 逐函式                 | `phases/delegate_expansion.rs`（編譯軌道） |
| 6   | VBC 單態化                               | 逐特化版本             | `phases/vbc_mono.rs` |
| 6a  | 最佳化（驗證軌道）                       | 逐函式                 | 針對 `phases/mir_lowering.rs` MIR 的 `phases/optimization.rs` — 邊界消除 / CBGR 消除 / SMT-VC 義務位於此處，**不在**主路徑上 |
| 6b  | 驗證階段                                 | 逐驗證義務             | `phases/verification_phase.rs` — 驅動漸進式驗證梯度與能力路由器分派 |
| 7   | 執行 — Tier 0（直譯）                    | 逐目標                 | `CompilationPipeline::phase_interpret`（`pipeline/interpreter.rs`） |
| 7   | 執行 — Tier 1 (AOT)                      | 逐目標                 | `CompilationPipeline::run_native_compilation`（`pipeline/interpreter.rs`）, `phases/codegen_tiers.rs` |
| 7.5 | 最終連結                                 | 循序                   | `phases/linking.rs` + 內嵌 LLD |

:::note{title="MIR「不在」主編譯管線中"}
編譯器內含 MIR 基礎設施，但僅供**驗證**與**進階最佳化**子系統使用（SMT 驗證義務產生、精化感知的邊界消除）。主編譯路徑為 **TypedAST → VBC → 執行**，永遠不會經過 MIR。
:::

## 階段 0 —— 標準程式庫準備 {#phase-0-stdlib-preparation}

一般編譯會使用內嵌的標準程式庫中繼資料進行型別檢查，並使用預編譯的 VBC 封存檔進行程式碼產生。完整的封存檔模組註冊表可在編譯器行程內重複使用；僅限於單一匯入閉包的註冊表則不會被快取為完整註冊表。

若明確指定了標準程式庫原始碼樹，則會在目前的編譯工作階段中進行剖析與註冊，並保留其原始碼檔案識別。`verum check` 會載入標準程式庫宣告並檢查型別，但不會產生或執行 VBC。

## 階段 1 —— 詞法分析與剖析 {#phase-1-lexical-parsing}

- 透過 `verum_lexer`（具備 O(1) 有界堆疊框架的原生零相依性手寫掃描器）進行詞法標記化。
- 透過 `verum_fast_parser` 以預測性遞迴下降法直接剖析為編譯器 AST（`verum_ast::Module`）。
- 進入點探索（`main`、`@test`、`@bench`）。

檔案層級的剖析會在多個 CPU 核心之間並行執行。

:::note{title="編譯路徑 AST 與 IDE 無損語法樹的差異"}
`verum_fast_parser` 會直接剖析為編譯器 AST，並**不會**建構無損的紅黑（red-green）語法樹。無損、增量的紅黑樹（`verum_parser` / `verum_syntax`，透過 `LosslessParser` 與 `IncrementalDocument`）僅供 IDE/LSP（`verum_lsp`）使用，不屬於編譯管線的一部分。
:::

## 階段 2 —— 中繼註冊表與 AST 註冊 {#phase-2-meta-registry-ast-registration}

將每個 `@derive`、標籤字面值處理常式、`@verify` 屬性與使用者定義的 `meta fn` 註冊至全域 `MetaRegistry`。這使階段 3 具備順序無關性——巨集可以參考在同一檔案中較後方定義的型別。

內建的運算式位置 `@name(...)` 中繼函式會對照單一權威的 `verum_ast::meta_fn` 註冊表進行驗證，該表記錄了每個名稱的參數數量、各位置的引數預期以及實作狀態。剖析器（`verum_fast_parser`）、型別檢查器（`verum_types`）與 VBC 程式碼產生器（`verum_vbc`）皆查詢同一份表格；宣告屬性則分開驗證。狀態為 `Unimplemented` 的保留中繼函式會在呼叫處直接被拒絕，而非進行型別推論或靜默降階。

## 階段 3 —— 巨集展開與字面值處理 {#phase-3-macro-expansion-literal-processing}

- 程序巨集（`@derive`、`meta fn` / `meta name(...)`、`@derive_macro`、`@tagged_literal` 與 `@interpolation_handler`）。
- 標籤字面值剖析（`json#`、`sh#`、`sql#`、`rx#`、`url#` 等）。在預設的 CLI 管線中，`json#` 與 `sh#` 會進行剖析期結構檢查，且 `sh#` 會搭配自動 Shell 引數跳脫進行降階；其他標籤則需要明確的編譯期處理常式或程式庫層級剖析器，而非自動由管線拒絕（見**[標籤字面值](/zh-tw/docs/language/tagged-literals)**）。
- `quote` / splice / `lift` 的衛生性（hygiene）強制執行（見**[中繼程式設計](/zh-tw/docs/language/meta/quote-and-hygiene)**）。

合約字面值（`contract#"..."`）會在此處剖析，並於階段 3a 進行驗證。

## 階段 3a —— 合約驗證 {#phase-3a-contract-verification}

```
contract#"""ensures result >= 0"""  →  SMT-LIB obligation  →  solver  →  verified
```

- 從 `contract#` 字面值收集契約驗證義務。
- 透過 `verum_smt::expr_to_smtlib` 轉換為 SMT-LIB。
- 依據函式的 `@verify(...)` 模式，分派至單一求解器或投資組合（portfolio）執行器。
- 若違反合約，建置會失敗並回報反例（counter-example）。

此階段在階段 3 與階段 4 之間執行，因為合約的證明可能會參考在階段 2 註冊的反射述詞，但必須在型別檢查器看見該標註函式之前先解除驗證義務。

## 階段 4 —— 語意分析 {#phase-4-semantic-analysis}

標準程式庫納入與通用編譯器 API 共用一個有序的原始碼檢查工作執行器。完整的宣告圖會在檢查開始前完成註冊。每個原始碼擁有者皆會取得獨立的推論與求解器狀態；工作執行緒僅共用宣告圖，不共用推論出的繫結。即使在多個工作執行緒進行檢查時，各模組的獨立失敗仍會依原始碼順序收集。

嵌入端呼叫者可透過 `CommonPipelineConfig.source_threads` 設定非零的工作執行緒上限。其預設值為 1，讓宿主應用程式得以協調並行編譯請求。標準程式庫的產製則使用 `verum stdlib precompile --threads N`。這些控制項會並行化原始碼檢查；VBC 降階與封存檔發佈仍為循序執行。工作執行緒的追蹤記錄會保留呼叫端的追蹤訂閱器（tracing subscriber）並標明原始碼模組名稱。

- **雙向型別推論**（`verum_types::infer`）。
- **精化型別**——在可行時透過資料流分析縮窄範圍；未解析的述詞在此階段轉為 SMT 驗證義務。`DependentVerifier` 會在此處作為語意分析的子步驟執行，而非作為獨立的後續階段。
- **上下文子句**——解析 `using [...]`；檢查權能子型別（capability subtyping）。
- **CBGR 分析**——每個 `&T` 皆會透過**[CBGR 內部原理](/zh-tw/docs/architecture/cbgr-internals#compile-time-analysis-suite)**中所記錄的多模組參考分析套件取得層級標註（managed / checked / unsafe）。
- **立方橋接（Cubical bridge）**——`Type.Eq` 值會在合一（unification）之前，透過 `verum_types::cubical_bridge` 轉換為立方項（cubical terms）。

傳遞給後續階段的驗證結果會於此處作為**階段 4 精化／DependentVerifier 子步驟**產生；它與階段 3a 的合約子步驟共同涵蓋了要求 SMT 層解除的所有義務。求解器端的內部實作細節請參閱**[驗證管線](/zh-tw/docs/architecture/verification-pipeline)**。

## 階段 4a —— 自動微分編譯 {#phase-4a-autodiff-compilation}

[自動微分階段](https://github.com/verum-lang/verum/blob/main/crates/verum_compiler/src/phases/autodiff_compilation.rs)會讀取原始碼 AST 模組、為支援的 `@differentiable` 函式建構計算圖，並將導數函式發射為 AST 宣告。此編譯器轉換與直譯器在執行期記錄純量算術及 MLIR GPU 降階彼此獨立。

API 說明請參閱[自動微分](/zh-tw/docs/stdlib/math#layer-6-automatic-differentiation)，有界呼叫行為請參閱[純量直譯器梯度](/zh-tw/docs/stdlib/math#scalar-gradients-in-the-interpreter)。直譯器所得的梯度結果並不能用於驗證編譯期產生的伴隨導數函式或原生微分行為。

## 階段 4b —— 上下文系統驗證 {#phase-4b-context-system-validation}

驗證每個 `using [...]` 子句在每條呼叫路徑上都有相符的 `provide`，強制執行權能衰減（capability attenuation），並拒絕透過 `!Context` 負面約束所宣告的禁止執行期上下文（例如 `!Network` 或 `!Database`；編譯期純粹性則另透過 `pure fn` 計算屬性檢查）。

同時對跨越 `spawn` 邊界的值執行 `Send`/`Sync` 強制檢查。

`extern "C"` / `ffi { ... }` 合約也會在此驗證——邊界合約（`memory_effects`、`errors_via`、`@ownership`）必須與宣告的簽章一致。

階段 4a 與階段 4b 在階段 4 核心型別檢查完成後並行執行。

## 階段 5 —— VBC 程式碼產生 {#phase-5-vbc-code-generation}

`phases/vbc_codegen.rs` 會逐函式將 TypedAST 降階為 VBC 位元組碼。程式中的每個函式——包含標準程式庫在內——最終都會成為 VBC。

- **操作碼（Opcodes）**：VBC 指令集（見 [VBC 位元組碼](/zh-tw/docs/architecture/vbc-bytecode)）。
- **CBGR 操作碼**：層級感知的降階會為 Tier 0 參考發射 `Ref` / `RefMut`，為 Tier 1（編譯器已證明安全）發射 `RefChecked`，並為 Tier 2 發射 `RefUnsafe`。
- **立方抹除（Cubical erasure）**：路徑、傳輸（transport）與單價（univalence）項會降階為恆等函式／空操作（證明抹除預設透過 `[codegen] proof_erasure = true` 啟用）。

## 階段 6 —— VBC 單態化 {#phase-6-vbc-monomorphization}

泛型函式會針對具體引數型別進行特化。重複的具現化會透過結構雜湊（structural hashing）去重，而單態化快取（`[codegen] monomorphization_cache = true`）則會在增量建置之間重複使用特化結果。

## 階段 7 —— 執行（雙層模型） {#phase-7-execution-two-tier-model}

### Tier 0 —— 直譯執行 {#tier-0-interpretation}

`phase_interpret` 會在完整安全檢查下直接執行 VBC。用於單檔案 `verum run app.vr`、`verum run --interp`、`verum test --interp`、`verum bench --interp`、預設的 `@property` 測試、Verum Studio 執行，以及階段 2–4 期間的 `meta fn` 求值。

### Tier 1 —— AOT 編譯 {#tier-1-aot}

`run_native_compilation` 會透過 `verum_codegen::llvm::VbcToLlvmLowering` 將 VBC 降階為 LLVM IR，執行 LLVM 最佳化管線、發射目的檔，並交由下方的**階段 7.5 連結**處理。可透過 `verum build`、`verum run --aot`、預設的 `verum test` 與 `verum bench` 執行，或 `Verum.toml` 中的 `[codegen] tier = "aot"` 觸發（此為專案執行的預設值；若要透過直譯器執行專案，請設定 `[codegen] tier = "interpret"` 或傳入 `--interp`；明確的 CLI 旗標會覆寫資訊清單設定）。

:::note{title="進入 LLVM 前的工作執行緒屏障"}
LLVM 會透過函式區域靜態變數（function-local statics）惰性初始化其後端 Pass 註冊表。為了在並行階段執行緒池中保持該初始化不發生資料競爭，管線會在衍生任何工作執行緒之前先於主執行緒初始化目標，接著在進入程式碼產生前發出扇出／扇入屏障（fan-out / fan-in barrier），確保每個工作執行緒在接觸 LLVM 前皆已完成前一階段的工作。這使得在所有受支援的宿主平台上重複進行 AOT 建置都能保持決定性。
:::

### 雙路徑：透過 MLIR 編譯至 GPU {#dual-path-gpu-via-mlir}

標註 `@device(GPU)` 的函式（或在張量運算超過成本門檻時自動選取的函式）會改走 `verum_codegen::mlir::VbcToMlirGpuLowering`：VBC → `verum.tensor` → `linalg` → `gpu` → PTX / HSACO / SPIR-V / Metal。**MLIR 僅用於 GPU**——CPU 程式碼一律經由 LLVM 處理。

## 階段 7.5 —— 最終連結（僅限 AOT） {#phase-7-5-final-linking-aot-only}

Verum 包含**內嵌 LLD**，同時也具備編譯器驅動程式連結路徑。最終的相依程式庫取決於所選路徑與目標輸入。

- **AOT 無 libc 合約**：發射出的執行期內建函式在 Linux/FreeBSD 上必須使用直接系統呼叫，在 macOS 上使用 libSystem，在 Windows 上使用 kernel32/ntdll，不得依賴 glibc、musl 或 Windows CRT。目前的執行期與連結器路徑尚未全部滿足此要求；請稽核實際輸出產物。見**[無 libc 架構](/zh-tw/docs/architecture/no-libc-architecture)**。
- **LLD 變體**：ELF（Linux、FreeBSD）、Mach-O（macOS）、COFF（Windows）。
- **LTO**：預設為 ThinLTO（可在 `[linker]` / `[lto]` 中設定）。
- **目標架構**：x86_64、aarch64、riscv64、wasm32，以及如 `thumbv7em` 與 `riscv32imac` 等嵌入式設定檔。

## 並行化策略 {#parallelisation-strategy}

| 階段   | 工作                         | 粒度                                 |
|--------|------------------------------|--------------------------------------|
| 0      | 標準程式庫                   | 每次建置一次                         |
| 1      | 剖析                         | 逐檔案                               |
| 2      | 中繼註冊表                   | 循序                                 |
| 3      | 展開                         | 循序                                 |
| 3a     | 合約驗證                     | 逐驗證義務（SMT 執行緒池）           |
| 4      | 語意 + CBGR                  | 逐模組                               |
| 4a     | 自動微分                     | 逐 `@differentiable` 函式            |
| 4b     | 上下文 / FFI / Send-Sync     | 逐函式                               |
| 5      | VBC 程式碼產生               | 逐函式                               |
| 6      | 單態化                       | 逐特化版本                           |
| 7      | 執行（直譯或 AOT）           | 逐目標                               |
| 7.5    | 連結                         | 循序（LTO 需要全程式資訊）           |

```mermaid
flowchart TD
    P0["階段 0 · 標準程式庫<br/><i>一次</i>"]
    P1["階段 1 · 剖析<br/><i>逐檔案</i>"]
    P2["階段 2 · 中繼註冊表<br/><i>循序</i>"]
    P3["階段 3 · 展開<br/><i>循序</i>"]
    P3A["階段 3a · 合約驗證<br/><i>逐驗證義務，SMT 執行緒池</i>"]
    P4["階段 4 · 語意 + CBGR<br/><i>逐模組</i>"]
    P4A["4a · 自動微分"]
    P4B["4b · 上下文 / FFI / Send-Sync"]
    P5["階段 5 · VBC 程式碼產生<br/><i>逐函式</i>"]
    P6["階段 6 · 單態化<br/><i>逐特化版本</i>"]
    P7["階段 7 · 執行（直譯或 AOT）<br/><i>逐目標</i>"]
    P75["階段 7.5 · 連結<br/><i>循序，全程式</i>"]

    P0 --> P1 --> P2 --> P3 --> P3A --> P4
    P4 --> P4A
    P4 --> P4B
    P4A --> P5
    P4B --> P5
    P5 --> P6 --> P7 --> P75
```

## 增量編譯 {#incremental-compilation}

快取邊界、失效金鑰與檢查指令請參閱**[增量編譯](/zh-tw/docs/architecture/incremental-compilation)**。各階段各自使用專屬的快取目錄與有效性檢查，而非單一統一的快取：

- **指令碼位元組碼快取**（`~/.verum/script-cache/`，由 `verum cache` 管理）：以編譯器二進位檔內容摘要、原始碼位元組、相依閉包、編譯旗標與位元組碼結構描述（schema）作為索引鍵。
- **原生 AOT 目的檔快取**（`target/aot-object-cache/`）：以編譯器二進位檔內容摘要、原始碼內容、標準程式庫輸入、目標架構與降階組態作為索引鍵；對於合併的多模組專案、LTO 或即時 IR 發射則會略過此快取。
- **SMT 驗證快取**（`.verum/verify-cache`，以及供 `--closure-cache` 使用的 `target/.verum_cache/closure-hashes/`）：以標準化 SMT-LIB 驗證義務指紋與求解器版本元組作為索引鍵。
- **專案本機標準程式庫快取**（`target/.verum-cache/core/`）：針對原始碼樹標準程式庫輸入進行建置時快取本機標準程式庫中繼資料；一般建置會內嵌預編譯封存檔。
- **Linter 摘要快取**（`target/lint-cache/`）：以 `LintConfig`、編譯器版本雜湊加上各檔案的原始碼路徑與位元組作為索引鍵。

## 管線診斷 {#pipeline-diagnostics}

`verum build --timings` 輸出格式範例：

```bash
$ verum build --timings
phase 0   (stdlib)              0.20s  (cache hit)
phase 1   (parse)               0.25s
phase 2   (meta registry)       0.02s
phase 3   (expand)              0.14s
phase 3a  (contracts)           0.09s  (12 obligations, formal)
phase 4   (semantic + cbgr)     0.61s
phase 4a  (autodiff)            0.04s
phase 4b  (context/ffi)         0.02s
phase 5   (vbc codegen)         0.53s
phase 6   (monomorphization)    0.18s
phase 7   (aot: vbc → llvm)     2.11s
phase 7.5 (link)                0.32s
total                           4.51s
```

### 冷啟動——不屬於你程式本身的部分 {#cold-start-the-part-that-is-not-your-program}

上述各階段數字代表的是*你的程式碼*所耗費的成本。除此之外，每次呼叫都必須支付一筆固定成本來讓標準程式庫就緒：編譯器隨附一個預編譯的位元組碼封存檔，內含其型別檢查中繼資料與呼叫圖索引，而這些都會在檢視你的原始碼之前載入。

這就是為什麼四行的程式不會只花四行程式量的時間編譯，也是為什麼吞吐量數據（大型模組的每秒 LOC 數）與小型程式的實際牆鐘時間（wall-clock）是兩種截然不同的量測指標。引用時請兩者並陳，並分開量測：以大型輸入量測吞吐量，以空的 `main` 量測冷啟動時間。

依重要性排序，會影響這項固定下限的因素如下：

* **你的程式具名參照了什麼。** 載入器會從你的模組所參考的名稱開始走訪呼叫圖，並只解碼它觸及的封存檔項目。什麼都不碰的程式只會載入極少數項目；建構 `List` 的程式會載入較多；而 `mount core.*` 則會載入大量項目（見[模組](/zh-tw/docs/language/modules)）。
* **呼叫圖索引已在建置期預先計算**並以位元組形式讀取，因此不會在每次呼叫時重新建構。
* **型別檢查中繼資料是在首次使用時才解碼**，而非逐檔解碼。

如果你正在追查建置緩慢的原因，請在最佳化前先將兩者分開：先編譯一個空的 `main` 觀察固定下限，再編譯你真正的模組。如果大部分時間都花在空程式上，那麼修正方向就不在你的程式碼裡。

### 失敗時的追蹤記錄 {#breadcrumbs-on-failure}

每個階段都會推入一個 RAII 追蹤標記（`verum_error::breadcrumb`），如此一來，若管線發生 panic 或因致命訊號崩潰，產生於 `~/.verum/crashes/` 的報告便會指出最後正在執行的階段及其階段內上下文（正在編譯的檔案、模組名稱等）。報告格式與 `verum diagnose` 工作流程請參閱**[工具鏈 → 崩潰診斷](/zh-tw/docs/tooling/diagnostics)**。

## 另請參閱 {#see-also}

- **[驗證管線](/zh-tw/docs/architecture/verification-pipeline)** —— 階段 3a / 階段 4 的 SMT 內部實作。
- **[增量編譯](/zh-tw/docs/architecture/incremental-compilation)** —— 指紋識別、快取策略、效能。
- **[執行環境 (θ+)](/zh-tw/docs/architecture/execution-environment)** —— 記憶體、權能、復原與並行如何在執行期統一運作。
- **[VBC 位元組碼](/zh-tw/docs/architecture/vbc-bytecode)** —— 階段 5 的輸出產物。
- **[執行期層級](/zh-tw/docs/architecture/runtime-tiers)** —— 階段 7 所執行進入的 Tier 0 / Tier 1 模型。
- **[程式碼產生](/zh-tw/docs/architecture/codegen)** —— 階段 7 AOT 背後的 LLVM / MLIR 細節。
