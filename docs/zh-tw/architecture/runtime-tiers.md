---
sidebar_position: 4
title: "執行期層級與設定檔"
description: "執行模式（直譯器 vs AOT）、CBGR 安全層級，以及標準程式庫所組織的六種執行期設定檔 —— 並標明每個維度上已實作的功能。"
locale: "zh-tw"
canonicalId: "architecture/runtime-tiers"
canonicalSha256: "397d176ebe752b50"
slug: "/zh-tw/docs/architecture/runtime-tiers"
---

# 執行期層級與設定檔 {#runtime-tiers-and-profiles}

三個獨立的軸線決定了一個 Verum 程式如何執行。它們常被混為一談；本頁將它們清楚區分。

| 軸線                   | 它所選擇的項目                                       | 設定所在位置                            |
|------------------------|------------------------------------------------------|-----------------------------------------|
| **執行模式**           | 直譯執行 VBC vs 預先編譯（AOT）為原生碼              | `--interp` / `--aot`、`[codegen].tier`  |
| **CBGR 安全層級**      | 會產生多少執行期記憶體安全檢查                       | 參考語法與編譯器分析                    |
| **執行期設定檔**       | 目標平台所能支援的執行期子集                         | 建置期的 `@cfg(runtime = "...")`        |

本頁接下來的內容將依序介紹每個軸線，接著說明它們如何組合運作。

## 快速開始 {#quick-start}

分別在 Tier 0（`verum run --interp`）與 Tier 1（`verum run --aot`）上執行相同的確定性數值核心，以確認跨執行期層級的結果位元級完全一致：

```verum
/// Deterministic workload that produces identical results on Tier 0 (`--interp`) and Tier 1 (`--aot`).
fn dot_product(xs: &List<Int>, ys: &List<Int>) -> Int {
    let mut acc = 0;
    let mut i = 0;
    while i < xs.len() && i < ys.len() {
        acc = acc + xs[i] * ys[i];
        i = i + 1;
    }
    acc
}

fn main() {
    let a = [1, 2, 3, 4];
    let b = [10, 20, 30, 40];
    let dp = dot_product(&a, &b);
    assert_eq(dp, 300);
    print(f"runtime-tiers dot_product = {dp}");
}
```

## 軸線 1 —— 執行模式 {#axis-1-execution-mode}

Verum 提供 VBC（Verum 位元組碼）直譯執行與預先（AOT）原生編譯兩種模式。`verum check` 僅檢查原始碼而不執行它；它並不是第三種執行層級。

| 模式 | 指令 | 結果 |
|---|---|---|
| 直譯器 | `verum run --interp app.vr` | 編譯為 VBC 並在直譯器中執行。 |
| AOT | `verum run --aot app.vr` | 透過 LLVM 編譯為原生可執行檔並執行。 |
| 僅檢查 | `verum check app.vr` | 回報原始碼診斷資訊而不執行程式。 |

在專案執行時，顯式指定的 CLI 模式優先於 `[codegen].tier`。專案預設值為 `"aot"`，即便省略該區段或其 `tier` 鍵時亦同。設定 `tier = "interpret"` 或傳入 `--interp` 可讓專案透過直譯器執行。`--release` 用於選擇建置設定；它不會覆寫所組態的執行模式。

諸如 `verum run app.vr` 的單一檔案顯式呼叫預設使用直譯器。比較後端時請使用顯式旗標。

**已知限制：** 直譯器與原生執行行為目前尚未完全可互換。泛型可呼叫物件鏈（generic callable chains）、匯入的型別資訊、panic 處理以及擁有資源（owned-resource）的清理仍存在失敗案例。直譯器成功執行並不能驗證原生程式的正確性。尚未合併的編譯器變更亦不構成已釋出的一致性保證。

### 直譯器 —— VBC {#interpreter-vbc}

VBC 直譯器不經過 LLVM 編譯步驟即直接執行位元組碼。這對於互動式開發、REPL 與原始碼層級檢查非常實用。啟動與執行成本取決於程式本身及其載入的標準程式庫程式碼量。

直譯器會在建構時宣告其信任假設。**寬鬆（lenient）** 載入適用於剛由本行程內編譯器產出的位元組碼；**已驗證（validated）** 載入則會對來自磁碟、網路或共用 cog 封存檔的位元組碼執行逐條指令的位元組碼驗證器，加上內容與相依性雜湊驗證。請參閱 **[VBC 位元組碼 → 模組載入信任邊界](/zh-tw/docs/architecture/vbc-bytecode#module-load-trust-boundary)**。

#### 原生攔截層 {#native-intercept-layer}

直譯器會在執行特定標準程式庫呼叫的位元組碼主體之前，先以原生方式解析它們。有兩類介面流經此層：

  - *系統呼叫形態的介面* —— 檔案 I/O、環境變數操作、stdin / stdout、shell 子行程產生與網路通訊。直譯器透過宿主端的執行期處理器提供這些呼叫服務。其中部分功能會使用 Rust `std` 與 libc，包括網路通訊。這對宿主直譯器而言是允許的，前提是符合乾淨目標環境 CLI 相容性，且具備與 AOT 相同的 API 語意。原生攔截並不代表直接發出系統呼叫；請參閱 [獨立的宿主與 AOT 契約](/zh-tw/docs/architecture/no-libc-architecture)。
  - *標準程式庫典型工廠函式* —— 契約固定的知名建構子（`Path.new`、`Text.new`、`Text.with_capacity`、`Text.from_str`、`Text.from_char` 等）。直譯器會直接回傳典型值，無須重新走訪標準程式庫主體。

由原生攔截層處理的介面：

| 介面              | 範例                                                   |
|-------------------|--------------------------------------------------------|
| Shell             | `sh#"..."`、`sh_check`、`sh`                           |
| 檔案系統          | `core.io.fs.*` 自由函式                                |
| 環境變數          | `core.env.var`、`set_var`、`remove_var`                |
| 標準輸入          | `read_line`、`read_int`、`read_to_end`                 |
| Path / PathBuf    | `Path.new`、`PathBuf.from`、固有路徑方法               |
| Text 工廠函式     | `Text.new`、`Text.with_capacity`、`Text.from_str` 等   |
| 行程              | `Process.spawn`、`Command.*`                           |

這些攔截旨在實作與位元組碼主體相同的 API 契約。然而直譯器結果仍可能走訪與原生程式碼不同的實作；當這種差異至關重要時，請務必兩者皆驗證。

:::note{title="直譯器後備集合"}

依據設計，直譯器對三類需要原生工具鏈的功能家族會回傳 `NotImplemented`：

- **GPU 分派** —— 實際的 `@device(GPU)` 核心啟動。請使用 `verum run --aot --gpu` 或搭配適當 GPU 後端（`metal`、`cuda`、`rocm`、`vulkan`）的 `verum build`。
- **動態 FFI 解析** —— 類似 `dlopen`/`LoadLibrary` 風格的符號查找。在連結期解析的靜態 `extern "C"` 宣告在 AOT 中可正常運作。
- **ML `vmap` / `pmap`** —— 向量化 / 平行映射的核心 JIT。請使用搭配張量運算編譯路徑的 AOT。

其他功能也可能需要針對特定後端進行驗證。尤其請參閱當前的 [非同步評估契約](/zh-tw/docs/language/async-concurrency#async-functions)。

:::

### AOT —— LLVM {#aot-llvm}

原生路徑透過 LLVM 將 VBC 降階並連結成可執行檔。使用此路徑來評估原生部署、程式碼產生與資源行為。LLVM 最佳化、目標平台支援與連結組態詳述於 [程式碼產生](/zh-tw/docs/architecture/codegen)。

**已驗證行為：** 當顯式請求 AOT 執行時，編譯失敗會回傳錯誤，而不會轉而透過直譯器執行原始碼。進行原生驗收時，請檢查結束狀態碼與診斷訊息，並確認執行的是新鮮編譯出的可執行檔。來自舊版建置中直譯器後備機制的輸出並不能驗證原生路徑。

## 雙路徑編譯（CPU vs GPU） {#dual-path-compilation-cpu-vs-gpu}

MLIR 並非一個執行層級。它 **僅用於 GPU 路徑**。CPU 程式碼直接透過 LLVM 降階：

```mermaid
flowchart TD
    VBC[["VBC 位元組碼"]]
    CPU["CPU 路徑<br/>VBC → LLVM IR → 原生 x86_64 / aarch64"]
    GPU["GPU 路徑<br/>VBC → MLIR (verum.tensor → linalg → gpu → …)<br/>→ PTX / HSACO / SPIR-V / Metal"]
    CPUIMPL[/"verum_compiler::pipeline::CompilationPipeline::run_native_compilation<br/>verum_codegen::llvm::VbcToLlvmLowering"/]
    GPUIMPL[/"verum_compiler::pipeline::CompilationPipeline::run_mlir_aot<br/>verum_codegen::mlir::VbcToMlirGpuLowering<br/><b>觸發條件：</b> @device(GPU) 或張量運算門檻"/]

    VBC --> CPU --> CPUIMPL
    VBC --> GPU --> GPUIMPL
```

MLIR 方言堆疊與各目標平台的磚塊大小（tile sizes），請參閱 **[程式碼產生](/zh-tw/docs/architecture/codegen)**。

## 為何提供兩種執行模式 {#why-two-execution-modes}

直譯執行提供無須原生編譯的開發路徑；AOT 則產出針對目標平台的可執行檔。這些是受支援的 CLI 執行選項。它們的並存並不代表每項語言功能在兩個後端都具備完全相同的覆蓋率。

實驗性質的 MLIR JIT 僅保留供內部開發使用。它並不是第三個 `--tier` 選項。有關編譯器路徑與目標後端，請參閱 [程式碼產生](/zh-tw/docs/architecture/codegen)。

## 軸線 2 —— CBGR 安全層級 {#axis-2-cbgr-safety-tiers}

參考安全性與直譯執行或原生執行無關。編譯器的 `ReferenceTier` 與 `CbgrTier` 使用三個變體：

| 參考 | 編譯器層級 | 安全義務 |
|---|---|---|
| `&T`、`&mut T` | Tier 0 | 在靜態分析無法消除檢查之處進行執行期 CBGR（基於權能與世代的參考）驗證。 |
| `&checked T`、`&checked mut T` | Tier 1 | 編譯器已證明的生命週期與存取有效性。 |
| `&unsafe T`、`&unsafe mut T` | Tier 2 | 由程式設計師提供安全性論證。 |

因此，名為「Tier 1」的執行層級意指原生編譯，而名為「Tier 1」的參考層級則意指由編譯器證明的參考。選擇 AOT 並不會將所有參考都轉變為已檢查（checked）參考。

標準程式庫在 `core/runtime/env.vr` 中也定義了一個建置範圍的策略列舉，透過 `MemoryContext.cbgr_tier` 公開。其四個名稱（`Tier0_Full`、`Tier1_Epoch`、`Tier2_Gen` 與 `Tier3_Unchecked`）屬於該執行期結構。它們並非編譯器針對個別參考的選擇，也不應被用來解讀 `&checked T` 或 `&unsafe T`。

### 編譯器中的層級選擇 {#tier-selection-in-the-compiler}

CBGR 分析考量逃逸、生命週期、別名（aliasing）與控制流事實。當這些事實證明受管理參考（managed reference）的使用是安全的，它就可以被升級（promote）。若分析無法得出定論，則保留執行期檢查。

`&checked T` 表達一項證明需求；`&unsafe T` 則將義務轉移給程式設計師。兩者標註皆不構成所有權或資源清理保證。有關語法與當前的生命週期限制，請參閱 [參考](/zh-tw/docs/language/references)。

## 軸線 3 —— 執行期設定檔 {#axis-3-runtime-profiles}

第三個軸線指明一段程式碼預計使用 **哪一個執行期子集**。標準程式庫使用 `@cfg(runtime = "…")` 屬性來標記這些群組。

:::caution{title="執行期設定檔選擇"}

**已知限制：** 標準程式庫以 `@cfg(runtime = "...")` 屬性標註模組，但 `verum_cli` 並未公開設定檔選擇器。`TargetConfig::matches` 會評估 `target_os`、`target_arch`、`target_family`、`target_pointer_width`、`target_endian`、`target_env`、`target_vendor` 與 `feature`，並將所有其他鍵委派給僅透過 `CompilerOptions::with_cfg_custom` 填入的 `custom` 映射表。`verum_cli` 沒有 `--cfg` 旗標，且 `Verum.toml` 中的 `[build]` 沒有 `runtime` 欄位（其欄位為 `target`、`opt_level`、`incremental`、`lto`、`codegen_units`、`panic`、`windows_subsystem` 與 `strict_codegen`）。

在標準程式庫預編譯期間，`verum_compiler::module_utils` 中的 `DEFAULT_EXCLUDED_RUNTIMES = ["embedded", "none"]` 會依屬性值排除帶有這兩個設定檔標籤的檔案，而其餘四個設定檔則會繼續被編譯進封存檔中。
:::

| 設定檔           | 執行器                  | 堆積（Heap）      | 執行緒        | I/O 驅動程式            | 使用情境                             |
|------------------|-------------------------|-------------------|---------------|-------------------------|--------------------------------------|
| `full`           | 工作竊取（Work-stealing）| 系統配置器        | OS 執行緒     | `io_uring` / `kqueue` / IOCP | 伺服器、CLI、桌面應用程式            |
| `single_thread`  | 協同式（Cooperative）   | 系統配置器        | 僅限目前執行緒| 單執行緒反應器          | WASM、瀏覽器、單核嵌入式裝置         |
| `no_async`       | —                       | 系統配置器        | OS 執行緒     | 阻塞式 POSIX / Windows  | 批次工具、無 future 的 CLI           |
| `no_heap`        | 協同式（Cooperative）   | 僅限堆疊          | 僅限目前執行緒| 僅限輪詢                | 即時系統、安全關鍵系統               |
| `embedded`       | —                       | 僅限堆疊          | 僅限目前執行緒| 僅限 MMIO / 暫存器      | 微控制器、獨立環境（freestanding）   |
| `none`           | —                       | 僅限堆疊          | 僅限目前執行緒| 無                      | 完全無執行期 —— `core/sys/no_runtime.vr` |

`verum build` 不會執行建置期設定檔強制檢查 —— 例如拒絕在 `no_heap` 下連結遞移產生的 `Heap<T>` 配置。在 `verum.toml` 的 `[build]` 下撰寫 `runtime = "..."` 不會產生任何效果，且 `core/collections` 會在所有未被排除的設定檔中一併編譯，而非由獨立的 `core/stack` 模組取代。

## 非同步排程器 {#async-scheduler}

執行期採用工作竊取（work-stealing）執行器：

- **每核心工作執行緒**：預設數量 = `num_cpus()`（在 `[runtime]` 中為 `async_worker_threads = 0`）。
- 每個工作執行緒會彈出（pop）其最新的任務。竊取者（thief）則會取走最舊的任務。成功移除會將任務的所有權轉移給呼叫端，即使工作執行緒槽位已銷毀，呼叫端仍可保留該任務。當本地佇列已滿時，推入（push）會將提交的任務退還給呼叫端。
- **全域佇列**：用於從執行器外部產生的任務。
- **IO 反應器（reactor）**：由單一執行緒驅動 `io_uring`（Linux）/ `kqueue`（macOS/BSD）/ `IOCP`（Windows）。

任務執行期會跨任務邊界攜帶執行上下文。請將此與直接的 `async fn` 求值區分開來：一個急切（eager）呼叫不會僅因為出現在 `.await` 旁邊就變成可暫停的任務。請參閱 [非同步與並行](/zh-tw/docs/language/async-concurrency)。

## 記憶體：統一的 CBGR 記憶體區 {#memory-unified-cbgr-arena}

記憶體管理模型使用 CBGR 中繼資料來追蹤配置與參考有效性。共用該模型並不代表任意的直譯器值與原生值在 ABI 上彼此相容。跨執行期時請使用已宣告的嵌入或 FFI 邊界。請參閱 [配置內部機制](/zh-tw/docs/language/memory-model#allocation-internals)。

## 選擇執行模式 {#selecting-the-execution-mode}

### 單次呼叫設定 {#per-invocation}

```bash
verum run --interp app.vr
verum run --aot app.vr
verum run --tier interpret app.vr
verum run --tier aot app.vr
verum check app.vr
verum build --release             # 建置目前專案
```

`--interp`、`--aot` 與 `--tier` 是等效的替代選擇器。可接受的 `--tier` 名稱為 `interpret`（亦可使用 `interpreter`）與 `aot`。`--tier check` 會被拒絕：請改用 `check` 指令。

### 專案層級設定（`verum.toml`） {#per-project-verum-toml}

```toml
[codegen]
tier = "aot"                     # verum run 使用 interpret | aot
```

顯式的 CLI 選擇器會覆寫此值。省略該區段或 `tier` 鍵仍會選取其預設值 `"aot"`。舊版的 `[profile.dev].tier` 與 `[profile.release].tier` 設定僅在有效的 codegen 值無法辨識時才會被參考；省略該鍵並不會啟動該後備機制。`[build].tier` 並非執行模式設定。

儘管組態模型也能辨識 `"check"`，但 `verum run` 會拒絕 `[codegen].tier = "check"`，因為它無法執行僅供檢查的建置。

## 依執行模式區分的 CBGR 檢查成本 {#cost-of-a-cbgr-check-by-execution-mode}

參考檢查、位元組碼分派與程式實際執行的工作屬於不同性質的成本。在決定消除參考檢查是否重要之前，請先在所選後端中量測整個工作負載。

### 直譯器 {#interpreter}

直譯器會執行指令分派與執行期帳務管理。CBGR 快速路徑的原生微基準測試（microbenchmark）無法用來預測直譯執行下欄位存取或方法呼叫的成本。

### AOT {#aot}

層級感知降階可為已證明的參考省略執行期驗證。留存下來的受管理參考檢查仍會執行驗證。被消除的工作量取決於分析針對該程式所證明的內容；它不是由 debug 或 release 設定檔所決定的固定百分比。

### 跨層級轉換 {#cross-tier-transitions}

嵌入 API 可能會跨越直譯器 / 原生邊界。它們的呼叫慣例、值佈局與參考生命週期規則必須一致；切勿僅因兩個後端皆消耗 VBC 就推斷這是一個零成本的轉換。

## 跨層級的記憶體成本 {#memory-costs-across-tiers}

兩個後端皆使用 Verum 的記憶體管理模型，但降階與執行期表示法會影響配置與存取成本。請在目標平台與工作負載上進行基準測試，而不要將單一的配置或解參考計時視為語言保證。

### 共用狀態 vs 單一層級狀態 {#shared-vs-per-tier-state}

程式碼快取與特化狀態取決於執行後端。所選用的 API 決定了哪些執行期資源是共用的。請參閱 [執行環境](/zh-tw/docs/architecture/execution-environment) 以了解執行期結構，並參閱 [記憶體模型](/zh-tw/docs/language/memory-model) 以了解所有權與配置。

## 延伸閱讀 {#see-also}

- **[VBC 位元組碼](/zh-tw/docs/architecture/vbc-bytecode)** —— 兩個層級共用的 IR。
- **[程式碼產生](/zh-tw/docs/architecture/codegen)** —— AOT LLVM 管線加上 MLIR 雙路徑 GPU。
- **[CBGR 內部機制](/zh-tw/docs/architecture/cbgr-internals)** —— 跨層級的參考、0x70–0x77 操作碼列。
- **[標準程式庫 → runtime](/zh-tw/docs/stdlib/runtime)** —— 執行期組態。
- **[參考手冊 → verum.toml](/zh-tw/docs/reference/verum-toml)** —— `[codegen] tier`、`[profile.*] tier`、`[runtime]`。
