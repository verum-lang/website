---
sidebar_position: 5
title: "封存"
description: "建立 tar 封存檔、檢視借用項目視圖，並驗證完整且受限的封存串流。"
status: regression-only
locale: "zh-tw"
canonicalId: "stdlib/archive"
canonicalSha256: "d864643dbbf15478"
slug: "/zh-tw/docs/stdlib/archive"
---

# `core.archive` — 檔案封存打包 {#core-archive-file-archive-packaging}

封存檔（archive）將具名項目分組納入單一位元組串流中。壓縮與打包是分開的：`core.archive.tar` 負責讀寫 tar 位元組；`core.compress.mod_gzip.Gzip` 則在 gzip 位元組進入 tar 讀取器之前進行解碼。

如需進行完整的輸入驗證，請使用 `read_archive_strict`。它會在傳回項目前檢查框架邊界（framing）與資源限制。在使用不受信任的封存檔前，呼叫端仍必須驗證路徑、項目種類與應用程式中繼資料。

## 建立與檢視 tar 封存檔 {#create-and-inspect-a-tar-archive}

這個完整程式會寫入一個二進位檔案項目，並以明確限制將其讀回。在專案中使用 `verum run --tier interpret` 執行此程式。

```verum
mount core.archive.tar.{
    TarEntry, TarReadLimits, entry_for_file, write_archive, read_archive_strict,
};

fn main() {
    let content: List<Byte> = [0_u8, 65_u8, 255_u8];
    let entries: List<TarEntry> = [entry_for_file("payload.bin", content, 0o644, 0)];
    let bytes = write_archive(&entries).unwrap();
    let limits = TarReadLimits {
        max_input_bytes: 4096, max_entries: 1, max_entry_bytes: 3,
        max_total_content_bytes: 3, max_extensions: 0,
        max_extension_bytes: 0, max_text_bytes: 64,
        max_trailing_padding_bytes: 0,
    };
    let decoded = read_archive_strict(bytes.as_slice(), &limits).unwrap();
    assert_eq(decoded.len(), 1);
    assert_eq(*decoded[0].path(), "payload.bin");
    assert_eq(decoded[0].content()[2], 255_u8);
    print("archive verified");
}
```

此範例測試的是直譯器執行環境，並不保證原生 AOT 對每項封存操作皆提供支援。

## 借用項目視圖 {#borrowed-entry-views}

`TarEntry` 將其欄位私有儲存。存取子會借用已儲存的值；讀取路徑、種類或酬載無須複製整個項目。

| 方法 | 傳回型別 | 意義 |
|---|---|---|
| `path()` | `&Text` | 封存路徑，以 `/` 作為分隔符號。 |
| `entry_type()` | `&EntryType` | 一般檔案、目錄、連結或其他 tar 種類。 |
| `content()` | `&List<Byte>` | 確切的二進位酬載。 |
| `mode()` | `Int` | POSIX 權限模式位元。 |
| `mtime()` | `Int` | 修改時間（Unix 秒數）。 |

請確保借用視圖維持在其所屬項目的生命週期內。當值必須比該擁有者存活更久時，請進行明確複製。檢視 `EntryType.Symlink(target)` 與 `EntryType.Hardlink(target)` 以讀取連結目標；連結並非一般檔案。

## 建構子與寫入 {#constructors-and-writing}

以下函式位於 `core.archive.tar` 並傳回 `TarEntry`：

| 建構子 | 引數 |
|---|---|
| `entry_for_file` | `path: Text`, `content: List<Byte>`, `mode: Int`, `mtime: Int` |
| `entry_for_directory` | `path: Text`, `mode: Int`, `mtime: Int` |
| `entry_for_symlink` | `path: Text`, `target: Text`, `mtime: Int`；模式預設為 `0o777`。 |
| `entry_for_symlink_with_mode` | `path: Text`, `target: Text`, `mode: Int`, `mtime: Int` |
| `entry_for_hardlink` | `path: Text`, `target: Text`, `mode: Int`, `mtime: Int` |

`write_archive(&List<TarEntry>)` 會傳回包含未壓縮 tar 位元組的 `Result<List<Byte>, TarError>`。它不會寫入檔案、壓縮結果或授予解壓縮項目的權限。若要將 tar 位元組封裝進 gzip，請將其連同壓縮等級與輸出緩衝區傳遞給 [`Gzip.encode`](/zh-tw/docs/stdlib/compress)。

## 嚴格完整串流讀取 {#strict-complete-stream-reading}

`read_archive_strict(bytes: &[Byte], limits: &TarReadLimits)` 傳回 `Result<List<TarEntry>, TarReadError>`。其支援的規範設定（profile）包括：

- 精確的 USTAR 與 GNU 標頭，包含經檢查的非負八進位數與 GNU 二進位數字。
- 一般檔案、目錄、符號連結與硬連結。
- GNU 長路徑與長連結擴充。
- 每個項目最多一個本地 PAX 標頭，包含 `path`、`linkpath`、`size`、`uid`、`gid`、`uname`、`gname` 與整數 `mtime` 欄位。PAX `size` 控制緊隨其後之項目的實體酬載與填補（padding）。

路徑與文字中繼資料必須為 UTF-8。讀取器會拒絕擴充值中嵌入的 NUL 字元、重複或互相衝突的擴充、孤立擴充、全域 PAX、稀疏檔案、裝置檔、FIFO、未知的 PAX 鍵與不支援的型別旗標。負數或分數形式的數值中繼資料會被拒絕。已設定符號位元的模稜兩可 GNU 二進位數字亦會被拒絕。

每個酬載都需要完整的零填補。封存檔必須以兩個零區塊結尾；任何剩餘輸入都必須完全由受限的完整零區塊組成。當較後面的項目或尾隨位元組失敗時，不會傳回部分項目清單。

### 資源限制 {#resource-limits}

`TarReadLimits` 的每個欄位皆為公開且必填。所有限制皆為非負整數；零代表禁止該資源。合法的空封存檔仍需至少 1024 個輸入位元組，以容納其兩個終止區塊。

| 欄位 | 配額上限 |
|---|---|
| `max_input_bytes` | 總計未壓縮 tar 輸入量。 |
| `max_entries` | 傳回的項目數，不含擴充標頭。 |
| `max_entry_bytes` | 單一傳回項目的酬載位元組數。 |
| `max_total_content_bytes` | 所有傳回項目的總計酬載位元組數。 |
| `max_extensions` | 擴充標頭的數量。 |
| `max_extension_bytes` | 總計擴充酬載位元組數。 |
| `max_text_bytes` | 已解碼文字欄位的長度。 |
| `max_trailing_padding_bytes` | 必要結束區塊之後的零填補量。 |

超過限制的失敗會傳回標明該配額的 `TarReadError.LimitExceeded(TarReadLimit)`。其他錯誤會區分格式錯誤的標頭、填補、終止符、尾隨資料與擴充記錄。`TarReadError.Format(TarError)` 會保留底層標頭或數值錯誤；`TarReadError.InvalidLimits` 則會拒絕負的配額。

### 應用程式准入檢查 {#application-admission}

嚴格的格式驗證並不會使封存路徑在解壓縮時自動安全。應用程式必須獨立拒絕絕對路徑、路徑遍歷（traversal）、重複名稱與相互衝突的檔案／目錄路徑，並決定是否允許連結。壓縮輸入在進行剖析前，需要另外設定展開上限。Cog 套件發布還需要核對碼（checksum）與資訊清單一致；請參閱[原始碼封存檔](/zh-tw/docs/tooling/cog-packages#source-archive)。

### 寬鬆讀取器 {#permissive-reader}

`read_archive(bytes: &[Byte]) -> Result<List<TarEntry>, TarError>` 保留了舊有的寬鬆行為。它不是准入驗證器：它不要求嚴格的完整輸入框架檢查，也不實作嚴格的 GNU 規範設定。`TarFormat.unpack` 使用此讀取器；當需要嚴格合約時，請直接使用 `read_archive_strict`。

## 通用封存協定 {#universal-archive-protocol}

`core.archive.Archive` 定義了 `algorithm()`、`pack(&List<ArchiveEntry>)` 與 `unpack(&[Byte])`。打包會傳回封存位元組；解包會傳回項目清單；兩個操作皆傳回 `Result<…, ArchiveError>`。

`ArchiveEntry` 私有儲存路徑、POSIX 權限模式、修改時間、種類與二進位酬載。`ArchiveEntryKind` 表示一般檔案、目錄、符號連結與硬連結。父模組的 `entry_for_file`、`entry_for_directory` 與 `entry_for_symlink` 用於建構通用項目。其在 `core.archive.tar` 中的對應函式則建構特定格式的項目；父模組亦以 `tar_` 前綴重新匯出那些建構子。

### TarEntry ↔ ArchiveEntry 轉接器 {#tarentry-archiveentry-adapters}

| 函式 | 結果 |
|---|---|
| `tar_entry_to_universal(&TarEntry)` | `Result<ArchiveEntry, ArchiveError>` |
| `universal_to_tar_entry(&ArchiveEntry)` | `TarEntry` |

轉換使用公開的借用視圖與建構子。它們會保留路徑、權限模式、修改時間、二進位內容與支援的連結目標。不支援的 tar 種類會傳回 `ArchiveError.InvalidEntry`；它們絕不會被重新標記為一般檔案。`TarFormat.unpack` 會向上傳播該失敗，而不會傳回部分的通用項目清單。

通用模型沒有 UID、GID 或擁有者名稱欄位。這些欄位會在轉換時遺失；轉換回去時會使用 tar 建構子的預設擁有者值。當特定格式的擁有權中繼資料很重要時，請直接使用 `TarEntry`。

### 演算法分派 {#algorithm-dispatch}

`tar_format() -> TarFormat` 建構具體的 tar 轉接器。所宣告的 `adapter_for(ArchiveAlgorithm)` 傳回 `Result<Heap<dyn Archive>, ArchiveError>`；其泛型的堆積轉協定（heap-to-protocol）強制轉型尚未經具體轉接器範例確立，在嚴格原始碼檢查時可能會失敗。當該工廠函式被拒絕時，請使用具體轉接器。

| 演算法 | 標籤 | 副檔名 | 轉接器 |
|---|---|---|---|
| `Tar` | `tar` | `tar` | `TarFormat` |
| `Zip` | `zip` | `zip`, `jar` | 未實作。 |
| `Ar` | `ar` | `a`, `ar` | 未實作。 |
| `Cpio` | `cpio` | `cpio` | 未實作。 |

`archive_algorithm_tag` 與 `archive_algorithm_extensions` 接受 `&ArchiveAlgorithm`；它們無須檢視位元組即可辨識所選格式。不可用的轉接器會傳回 `ArchiveError.UnsupportedAlgorithm(ArchiveAlgorithm)`。格式錯誤使用 `ArchiveError.Format(Text)`；不支援的項目使用 `ArchiveError.InvalidEntry(Text)`。

## 實作參考 {#implementation-references}

- [Tar 原始碼與公開 API](https://github.com/verum-lang/verum/blob/main/core/archive/tar.vr)
- [通用封存轉接器](https://github.com/verum-lang/verum/blob/main/core/archive/mod.vr)
- [可執行的封存控制測試](https://github.com/verum-lang/verum/tree/main/core-tests/archive/tar)
