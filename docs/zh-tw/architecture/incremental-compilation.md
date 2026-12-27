---
sidebar_position: 10
title: 增量編譯
description: "編譯快取、失效邊界、並行標準程式庫檢查與效能剖析。"
locale: "zh-tw"
canonicalId: "architecture/incremental-compilation"
canonicalSha256: "8eb5fcf6603c4d82"
slug: "/zh-tw/docs/architecture/incremental-compilation"
---

# 增量編譯 {#incremental-compilation}

Verum 在不同編譯階段使用多種快取機制。經剖析的模組、編譯後的指令碼與原生目的檔各有不同的輸入與有效條件；單一快取命中並不代表建置的其餘部分都可以略過。

## 快速開始 {#quick-start}

執行一個決定性的純粹模組，其內容指紋在重複的增量 `verum check` / `verum build` 執行之間保持穩定：

```verum
/// Deterministic pure function whose module fingerprint stays stable across incremental builds.
fn fnv_step(hash: Int, byte_val: Int) -> Int {
    (hash * 31 + byte_val) % 1_000_000_007
}

fn main() {
    let mut h = 7;
    h = fnv_step(h, 118);
    h = fnv_step(h, 114);
    assert(h > 0);
    print(f"incremental-compilation fingerprint step = {h}");
}
```

## 快取邊界 {#cache-boundaries}

| 快取 | 重複利用的工作 | 範圍 |
|---|---|---|
| 已剖析模組 | 原始碼剖析 | 模組載入器狀態，包含原始碼雜湊與檔案中繼資料 |
| 增量分析 | 與 span 無關的介面指紋與項目雜湊 | 編譯器與 LSP 分析；僅修改函式主體的編輯可重用快取的使用端檢查結果並就地更新定義 span，無需重新對未變更的使用端進行型別檢查 |
| 持久型 CLI `CheckCache` | 零錯誤的全專案 `verum check` 判定結果與警告診斷 | `target/.verum-check-cache/v1.bin`，以 BLAKE3 專案指紋為鍵（可透過 `VERUM_NO_CHECK_CACHE=1` 停用） |
| 標準程式庫封存檔與 `VRMETA2` 中繼資料 | 已編譯的程式庫主體與分片的 `CoreMetadataIndex` 型別中繼資料 | 經驗證的 `.vbca` 封存檔加上零複製分片 `VRMETA2` 中繼資料，依所參考的標準程式庫模組按需解碼 |
| 指令碼位元組碼 | 完整指令碼編譯 | `verum run` 及其記錄的相依閉包 |
| 原生目的檔 | LLVM 降階與目的檔輸出 | 符合條件且輸入相同的重複 AOT 編譯 |

這些機制並不構成針對 VBC（Verum 位元組碼）、LLVM IR、目的檔與證明憑證的統一逐函式快取。增量分析基礎設施並不保證每項指令都會略過每一個未變更的函式。

## 快取識別 {#cache-identity}

指令碼位元組碼、持久型 `CheckCache` 與原生目的檔快取均會納入編譯器執行檔的內容摘要。變更後的編譯器無法僅憑版本號、檔案長度與時間戳記相符就重複使用快取項目；複製到其他路徑的相同執行檔則會保留相同的內容識別。執行檔在運作期間必須保持不可變。

### 持久型 CLI `CheckCache` {#persistent-cli-checkcache}

`verum check` 會將零錯誤（`0` errors）的專案檢查判定結果持久化至 `target/.verum-check-cache/v1.bin`。BLAKE3 快取鍵涵蓋下列內容：

- 編譯器執行檔的內容識別，
- 解析後的標準程式庫識別與環境覆寫變數（`VERUM_STDLIB_ARCHIVE`、`VERUM_CORE_DIR`、`VERUM_STDLIB_PATH`、`VERUM_FULL_STDLIB`、`VERUM_NO_STDLIB_SCOPE`、`VERUM_VERIFY_MODE`），
- 建置模式、驗證模式、目標三元組／CPU／功能旗標、`cfg` 旗標與語言功能，
- `Verum.toml` 資訊清單位元組內容，以及
- 專案模組與本機路徑相依 cog 中每一筆經排序的 `(module_path, physical_path, content_blake3)` 項目。

失敗的執行永遠不會被快取。產生警告的無錯誤執行會序列化這些 `Diagnostic` 記錄，並在快取命中時忠實重播。磁碟 I/O 錯誤會靜默降級處理，而設定 `VERUM_NO_CHECK_CACHE=1` 則會完全略過快取。

### 與 span 無關的介面指紋與分片 `VRMETA2` 中繼資料 {#interface-fingerprinting-and-vrmeta2}

在增量 IDE 與編譯器分析期間，匯出的模組介面會獨立於原始碼位元組偏移量與函式主體之外計算指紋。當相依項目發生僅限函式主體的編輯時，只要觀察到的介面指紋維持不變，使用端即可重複使用快取的型別檢查結果，同時就地更新定義的 span。若變更涉及匯出簽章、型別定義或重新匯出，則會使介面指紋失效並重新檢查相依的使用端。

標準程式庫的型別中繼資料以分片的 `VRMETA2` 二進位格式提供，透過 `CoreMetadataIndex` 開啟。開啟內嵌或附屬（sidecar）`VRMETA2` 索引時，前端只會預先解碼精簡的頂層模組目錄（針對內嵌發行版附屬檔案採用零複製），並於首次匯入時延遲載入個別模組分片，藉此避免在冷啟動檢查或 LSP 啟動時反序列化整個標準程式庫。

指令碼快取鍵亦包含原始碼位元組、編譯旗標與位元組碼結構描述。查詢時會檢查所記錄的原始碼與相依中繼資料；若無法讀取編譯器識別，便無法建立指令碼鍵。

原生目的檔快取鍵包含輸入原始碼位元組、編譯器執行檔摘要、所選內嵌標準程式庫封存檔摘要與對應的宣告中繼資料，以及目標平台與降階組態 —— 因此獨立的 SDK 二進位檔無需相鄰的 `core/` 原始碼樹即可重複使用已快取的 AOT 目的檔。若編譯器識別不可用，該次編譯將停用目的檔重用。當快取鍵無法涵蓋該次編譯時（包括明確的標準程式庫原始碼覆寫、注入宣告、合併的專案模組或外部 cog、不含內嵌程式庫封存檔的建置，以及需要即時 LLVM 輸出的模式如 LTO 或 IR 輸出），原生快取會被略過。

快取命中並不會取代程式的驗證義務。關於獨立的驗證路徑，請參閱[驗證快取](/zh-tw/docs/architecture/verification-pipeline#5-6-caching)。

## 標準程式庫編譯 {#standard-library-compilation}

標準程式庫預編譯器（precompiler）會在進行檢查與輸出封存檔之前，為原始碼輸入建立快照。其產製者識別涵蓋本機 Cargo 相依閉包與受支援的建置輸入。Cargo 資訊清單、鎖定檔、本機相依原始碼與編譯器組態皆會參與失效判斷。這並不代表對任意建置指令碼環境變數或外部原生工具作出密封執行（hermetic execution）的保證。

獨立的原始原始碼檢查會使用彼此隔離的型別檢查狀態與有界的背景工作池（worker pool）。所有選定的模組都必須通過檢查，才能進入降階階段。獨立的失敗項目會一併蒐集；最終診斷訊息會保留原始碼順序。失敗的執行不會將暫存封存檔發佈為成功結果。

在 Verum 原始碼檢出目錄中，可明確指定背景工作執行緒預算：

```bash
verum stdlib precompile --stdlib-path ./core --out ./target/precompiled-stdlib/runtime.vbca --threads 4
```

`--threads 1` 會選擇序列式驗證；省略該選項則會採用編譯器的可用並行度預設值。背景工作預算僅控制獨立的原始碼檢查，並不會使每一個程式碼產生或連結階段都並行執行。自動編譯器建置可透過 `VERUM_PRECOMPILE_THREADS` 接收相同的預算設定。

封存檔會連同相符的中繼資料與產製者收據一併發佈。快取的封存檔必須符合這些輸入；過時的成功建置不能用來認證不同的原始碼樹或編譯器。關於封存檔產製與安裝方式，請參閱[CLI 參考](/zh-tw/docs/tooling/cli)。

## 檢測工具 {#inspection-tools}

```bash
verum build --timings
verum cache path
verum cache list --limit 20
verum cache gc --max-size 256M --dry-run
```

`verum cache` 用於管理指令碼位元組碼快取（通常位於 `~/.verum/script-cache`）。它不會回報逐函式的編譯器命中率，也不管理原生目的檔快取；原生目的檔使用專案的 `target/aot-object-cache` 目錄。

進行編譯器調查時，設定 `RUST_LOG=verum_compiler::profile=info` 可顯示記錄的編譯階段區間；額外加入 `verum_compiler::phases::semantic_analysis=debug` 則可識別標準程式庫原始碼檢查與其背景工作執行緒。請務必連同精確的產製者、原始碼快照、目標平台、工作執行緒數與程序結果一併記錄測量數據。

## 解讀效能數據 {#interpreting-performance}

請分別量測全新建置（clean build）、熱快取重建與失敗的診斷遍歷。失敗的驗證遍歷並非完整的編譯時間；未最佳化的編譯器建置所測得的數據，也與最佳化後的發行版執行檔不同。

在檢查相互獨立的情況下，增加背景工作執行緒數量可提升吞吐量，但同時也會提高並行記憶體使用量。請在相同條件下比較完整工作負載；單次快取命中或小型並行測試夾具，皆不足以確立所有原生建置都具備普遍加速效果或位元組層級的決定性。

## 另請參閱 {#see-also}

- [編譯管線](/zh-tw/docs/architecture/compilation-pipeline)
- [效能](/zh-tw/docs/guides/performance)
- [模組與匯入](/zh-tw/docs/language/modules)
