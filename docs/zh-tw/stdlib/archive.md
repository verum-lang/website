---
sidebar_position: 5
title: "封存"
description: "建立與驗證 USTAR/GNU/PAX tar 封存檔（core.archive.tar）、檢視 ArchiveEntry 與 TarEntry 視圖、強制執行有界嚴格讀取，並與 core.compress 組合使用。"
status: partial
status_detail: "USTAR/GNU/PAX tar 寫入、嚴格有界讀取、通用 Archive/TarFormat 往返以及 gzip 管線組合已在 core-tests/archive/{tar,mod} 下具備直譯器涵蓋；原生 AOT 一致性與 zip/ar/cpio 格式仍在追蹤中。"
locale: "zh-tw"
canonicalId: "stdlib/archive"
canonicalSha256: "8e784b7f56b96964"
slug: "/zh-tw/docs/stdlib/archive"
---

# `core.archive` — 檔案封存打包 {#core-archive-file-archive-packaging}

`core.archive` 在 **Ring 4（language-services）**層級提供多檔案封存打包功能。它將打包（`List<Entry> -> List<Byte>`）與位元組串流壓縮（[`core.compress`](/zh-tw/docs/stdlib/compress)）分離開來：`core.archive.tar` 負責讀寫未壓縮的 tar 串流，呼叫端則明確地在外層包覆或解開 gzip 或 zstd 壓縮層。

讀取不受信任的封存檔時，請務必使用帶有明確 `TarReadLimits` 的 `core.archive.tar.read_archive_strict`。它會在回傳任何項目之前，先驗證完整的訊框邊界（framing）、數值範圍、擴充標頭與零填補。

## 模組配置 {#module-layout}

| 模組 | 匯出項目 |
| --- | --- |
| `core.archive` | `public module tar`、`Archive` 協定、`ArchiveEntry`（及其 getter）、`ArchiveEntryKind`、`ArchiveAlgorithm`、`ArchiveError`、`TarFormat`、`tar_format`、`adapter_for`、`tar_entry_to_universal`、`universal_to_tar_entry`、`archive_algorithm_tag`、`archive_algorithm_extensions`、通用建構子（`entry_for_file`、`entry_for_directory`、`entry_for_symlink`）、無前綴的 `TarEntry`/`EntryType`/`TarError`/`TarReadLimits`/`TarReadLimit`/`TarReadError` 重新匯出，以及來自 `core.archive.tar` 帶有 `tar_` 前綴的函式重新匯出（`tar_read_archive`、`tar_read_archive_strict`、`tar_write_archive` 及項目建構器）。 |
| `core.archive.tar` | `TarEntry`（及其 getter）、`EntryType`、`entry_type_byte`、`TarError`、`TarReadLimits`、`TarReadLimit`、`TarReadError`、`read_archive_strict`、`read_archive`、`write_archive`、`entry_for_file`、`entry_for_directory`、`entry_for_symlink`、`entry_for_symlink_with_mode`、`entry_for_hardlink`。 |

## 選擇封存 API {#choosing-an-archive-api}

| 需求 | API | 安全／邊界備註 |
| --- | --- | --- |
| 讀取不受信任或外部提供的 tar 封存檔 | `read_archive_strict(bytes, &limits)` | 在回傳任何項目之前，強制執行明確的 `TarReadLimits`（輸入位元組、項目數、內容、PAX 擴充標頭、尾部填補） |
| 讀取受信任的內部 tar 緩衝區 | `read_archive(bytes)` | 便利解碼器，不含自訂資源預算微調 |
| 寫入可攜式 tar 封存檔（含長路徑） | `write_archive(&entries)` | 輸出附帶兩個終止零區塊的 USTAR 標頭；當路徑超過 155 + 100 位元組時自動前置 PAX 標頭 |
| 產生或解開 `.tar.gz`／`.tar.zst` 套件 | `core.archive.tar` + [`core.compress`](/zh-tw/docs/stdlib/compress)（`Gzip` / `Zstd`） | 務必先限制解壓縮輸出大小（`Gzip.decode_single` / `Zstd.decode`），再將解壓縮後的位元組傳遞給 `read_archive_strict` |
| 撰寫格式無關的封存管線 | `Archive` 協定 + `TarFormat` / `adapter_for` | 使用通用的 `ArchiveEntry`、`ArchiveEntryKind` 與 `ArchiveAlgorithm` 抽象 |

## 快速入門：建立並嚴格驗證 tar 封存檔 {#quick-start}

這個完整程式會建構包含一個二進位項目的 tar 封存檔，並使用明確的 `TarReadLimits` 加以驗證（以 `verum run --tier interpret` 執行）：

```verum
mount core.archive.tar.{
    TarEntry, TarReadLimits, entry_for_file, read_archive_strict, write_archive,
};

fn main() {
    let content: List<Byte> = [0_u8, 65_u8, 255_u8];
    let entries: List<TarEntry> = [entry_for_file("payload.bin", content, 0o644, 0)];
    let bytes = write_archive(&entries).unwrap();

    let limits = TarReadLimits {
        max_input_bytes: 4096,
        max_entries: 1,
        max_entry_bytes: 3,
        max_total_content_bytes: 3,
        max_extensions: 0,
        max_extension_bytes: 0,
        max_text_bytes: 64,
        max_trailing_padding_bytes: 0,
    };
    let decoded = read_archive_strict(bytes.as_slice(), &limits).unwrap();
    assert_eq(decoded.len(), 1);
    assert_eq(*decoded[0].path(), "payload.bin");
    assert_eq(decoded[0].content()[2], 255_u8);
    print("archive verified");
}
```

## 將 `core.archive` 與 `core.compress` 組合使用（`.tar.gz`／`.tar.zst`） {#composing-core-archive-with-core-compress-tar-gz-tar-zst}

`core.archive` 刻意讓壓縮保持正交。若要產生並安全解開 `.tar.gz` 套件，請在寫入時以 `core.compress.mod_gzip.Gzip.encode` 編碼 tar 位元組，並在讀取時先以有界的 `Gzip.decode_single` 解碼，再將解壓縮後的位元組傳遞給 `read_archive_strict`：

```verum
mount core.archive.tar.{
    TarEntry, TarReadError, TarReadLimits, entry_for_file,
    read_archive_strict, write_archive,
};
mount core.compress.mod_gzip.Gzip;

fn pack_tar_gz(entries: &List<TarEntry>) -> List<Byte> {
    let tar_bytes = write_archive(entries).unwrap();
    let mut gz_out: List<Byte> = List.new();
    let _ = Gzip.encode(tar_bytes.as_slice(), 6, &mut gz_out).unwrap();
    gz_out
}

fn unpack_tar_gz(
    gz_bytes: &[Byte],
    max_uncompressed: Int,
    limits: &TarReadLimits,
) -> Result<List<TarEntry>, TarReadError> {
    let mut tar_bytes: List<Byte> = List.new();
    let _ = Gzip.decode_single(gz_bytes, max_uncompressed, &mut tar_bytes).unwrap();
    read_archive_strict(tar_bytes.as_slice(), limits)
}
```

將 `Gzip.encode` / `Gzip.decode_single` 替換為 `core.compress.mod_zstd.Zstd.encode` / `Zstd.decode`，即可用相同的兩階段有界紀律來產生並驗證 `.tar.zst` 套件。

## `core.archive.tar` — Tar 項目、型別與寫入 {#core-archive-tar-tar-entries-types-and-writing}

### `TarEntry` 欄位與借用視圖 {#tarentry-borrowed-views}

`TarEntry` 的全部十個欄位（`public path: Text`、`public mode: Int`、`public uid: Maybe<Int>`、`public gid: Maybe<Int>`、`public uname: Text`、`public gname: Text`、`public mtime: Int`、`public entry_type: EntryType`、`public content: List<Byte>`、`public size: Int`）皆為 `public`，同時 `TarEntry` 也提供借用視圖方法，使呼叫端得以透過參考檢視路徑、種類與二進位酬載而無需複製：

| 方法 | 回傳型別 | 意義 |
| --- | --- | --- |
| `path()` | `&Text` | 使用 `/` 分隔符號的封存路徑（未經驗證；呼叫端在解壓縮至磁碟前必須先正規化與篩檢）。 |
| `entry_type()` | `&EntryType` | 一般檔案、目錄、符號連結／硬連結（攜帶目標 `&Text`）或特殊 tar 型別。 |
| `content()` | `&List<Byte>` | 確切的二進位酬載（僅對一般檔案為非空）。 |
| `mode()` | `Int` | POSIX 權限位元（例如 `0o644` 或 `0o755`）。 |
| `mtime()` | `Int` | 以 Unix 秒數表示的修改時間。 |

### `EntryType` 與建構子 {#entrytype-and-constructors}

`EntryType` 具備九個變體（`RegularFile`、`Directory`、`Symlink(Text)`、`Hardlink(Text)`、`CharDevice`、`BlockDevice`、`Fifo`、`PaxExtendedHeader`、`PaxGlobalHeader`），並透過 `entry_type_byte(&EntryType) -> Byte` 映射至正準 USTAR typeflag ASCII 位元組（`'0'`、`'5'`、`'2'`、`'1'`、`'3'`、`'4'`、`'6'`、`'x'`、`'g'`）。

| 建構子（`core.archive.tar`） | 簽章 | 備註 |
| --- | --- | --- |
| `entry_for_file` | `(path: Text, content: List<Byte>, mode: Int, mtime: Int) -> TarEntry` | 一般檔案；設定 `size = content.len()`、`uid/gid = Some(0)`。 |
| `entry_for_directory` | `(path: Text, mode: Int, mtime: Int) -> TarEntry` | 內容為空的目錄項目。 |
| `entry_for_symlink` | `(path: Text, target: Text, mtime: Int) -> TarEntry` | 使用慣例 `0o777` 權限模式的符號連結。 |
| `entry_for_symlink_with_mode` | `(path: Text, target: Text, mode: Int, mtime: Int) -> TarEntry` | 保留明確 POSIX 權限模式的符號連結。 |
| `entry_for_hardlink` | `(path: Text, target: Text, mode: Int, mtime: Int) -> TarEntry` | 不存取檔案系統而直接儲存 `target` 的硬連結。 |

`write_archive(entries: &List<TarEntry>) -> Result<List<Byte>, TarError>` 會輸出 USTAR 標頭並附上兩個終止用的 512 位元組零區塊。若路徑無法在 `/` 邊界處切分為 155 位元組的前綴與 100 位元組的名稱，則會自動在其前方附加一個攜帶 `path` 的區域 PAX 擴充標頭。

`TarError`（9 個變體，實作 `Display`、`Debug`、`Clone`、`PartialEq` 與 `Eq`）：`TruncatedArchive`、`BadMagic`、`InvalidNumeric(Text)`、`InvalidChecksum`、`UnsupportedTypeflag(Byte)`、`NameTooLong`、`PaxParseError(Text)`、`InvalidUtf8`、`UnexpectedEof`。

## 嚴格完整串流讀取 {#strict-complete-stream-reading}

`read_archive_strict(bytes: &[Byte], limits: &TarReadLimits) -> Result<List<TarEntry>, TarReadError>` 會先針對明確的設定檔與資源預算驗證整份未壓縮 tar 緩衝區，之後才回傳任何項目。

**接受的設定檔：**

- 精確的 USTAR（`"ustar\000"`）與 GNU（`"ustar  \0"`）512 位元組標頭，包含經檢查的總和檢查碼與非負八進位或 GNU 二進位數值欄位。
- 一般檔案（`'0'` / NUL）、目錄（`'5'`）、硬連結（`'1'`）與符號連結（`'2'`）。
- GNU 長路徑（`'L'`）與長連結（`'K'`）擴充（必須以單一 NUL 結尾且不得包含內嵌 NUL）。
- 每個項目至多一個區域 PAX 標頭（`'x'`），僅限 `path`、`linkpath`、`size`、`uid`、`gid`、`uname`、`gname` 與整數 `mtime`。PAX 的 `size` 僅控管該項目的酬載與填補，絕不會控管擴充標頭自身的主體。

**拒絕的輸入：**

- 全域 PAX（`'g'`）、稀疏檔案、字元／區塊裝置、FIFO、未知 typeflag 與未知 PAX 鍵。
- 非 UTF-8 文字、擴充內的內嵌 NUL、重複或互相衝突的 GNU/PAX 覆寫、孤立擴充、帶有非零酬載的非檔案項目、負數或小數數值，以及設有符號位元的 GNU 二進位欄位。
- 非零的酬載填補、缺失或孤立的零終止區塊，以及非零或未對齊區塊的尾隨資料。

### `TarReadLimits`、`TarReadLimit` 與 `TarReadError` {#tarreadlimits-tarreadlimit-and-tarreaderror}

`TarReadLimits` 的每個欄位皆為公開且必須為非負數（`0` 表示禁止該項資源；即使是合法的空封存檔，也因需要兩個零終止區塊而要求 `max_input_bytes >= 1024`）。`TarReadLimits` 實作了 `Default`（輸入／總內容 64 MiB、項目／擴充各 10,000 筆、單一項目 16 MiB、擴充位元組 1 MiB、文字 4 KiB、尾隨填補 10 KiB）、`Clone`、`PartialEq`、`Eq` 與 `Debug`：

| `TarReadLimits` 欄位 | 對應 `TarReadLimit` 變體 | 所控管的預算 |
| --- | --- | --- |
| `max_input_bytes` | `InputBytes` | 未壓縮輸入緩衝區的總長度。 |
| `max_entries` | `EntryCount` | 回傳的項目數（不含擴充標頭）。 |
| `max_entry_bytes` | `EntryBytes` | 任何單一回傳項目的酬載大小。 |
| `max_total_content_bytes` | `TotalContentBytes` | 所有回傳項目的合計酬載位元組數。 |
| `max_extensions` | `ExtensionCount` | PAX / GNU 擴充標頭的數量。 |
| `max_extension_bytes` | `ExtensionBytes` | 所有擴充標頭的合計酬載位元組數。 |
| `max_text_bytes` | `TextBytes` | 任何解碼後路徑、連結目標或擁有者字串的位元組長度。 |
| `max_trailing_padding_bytes` | `TrailingPaddingBytes` | 在兩個必要結束區塊之後所允許的完整零區塊位元組數。 |

`TarReadLimit` 實作了 `Clone`、`PartialEq` 與 `Eq`。`TarReadError`（11 個變體，實作 `Display`、`Debug`、`Clone`、`PartialEq` 與 `Eq`）：`Format(TarError)`、`InvalidLimits`、`LimitExceeded(TarReadLimit)`、`InvalidPadding`、`MissingTerminator`、`InvalidTerminator`、`TrailingData`、`InvalidExtension(Text)`、`ConflictingExtension(Text)`、`OrphanExtension`、`UnsupportedPaxKey(Text)`。

### 應用程式准入與寬鬆讀取器 {#application-admission-and-the-permissive-reader}

:::caution{title="嚴格格式驗證不等同於解壓縮安全性"}
`read_archive_strict` 僅驗證線路訊框與資源上限。在將不受信任的封存檔解壓縮至磁碟前，應用程式必須獨立拒絕絕對路徑、`..` 遍歷元件、重複或互相衝突的檔案／目錄路徑以及非預期的符號／硬連結，並在進行 tar 解析前限制壓縮展開大小。關於 Cog 發布檢查，請參閱[原始碼封存檔](/zh-tw/docs/tooling/cog-packages#source-archive)。
:::

`read_archive(bytes: &[Byte]) -> Result<List<TarEntry>, TarError>` 保留舊有的寬鬆訊框處理行為（允許缺失結束區塊與全域 PAX 標頭且不設資源上限）。`TarFormat.unpack` 會委派給 `read_archive`；凡是需要嚴格准入驗證的場合，請直接呼叫 `read_archive_strict`。

## 通用 `Archive` 協定與 `ArchiveEntry` {#universal-archive-protocol-and-archiveentry}

`core.archive` 在 `ArchiveEntry` 與 `Archive` 協定之上定義了格式中立層：

```verum
public type Archive is protocol {
    fn algorithm(&self) -> ArchiveAlgorithm;
    fn pack(&self, entries: &List<ArchiveEntry>) -> Result<List<Byte>, ArchiveError>;
    fn unpack(&self, bytes: &[Byte]) -> Result<List<ArchiveEntry>, ArchiveError>;
};
```

### `ArchiveEntry` 存取子與建構子 {#archiveentry-accessors-and-constructors}

`ArchiveEntry` 將欄位設為私有，並公開五個唯讀存取子：

| 方法 | 回傳型別 | 意義 |
| --- | --- | --- |
| `path()` | `&Text` | 封存檔內的項目路徑。 |
| `mode()` | `Int` | POSIX 權限位元（例如 `0o644`）。 |
| `mtime()` | `Int` | 以 Unix 秒數表示的修改時間（未設定時為 `0`）。 |
| `kind()` | `&ArchiveEntryKind` | `ArchiveRegularFile`、`ArchiveDirectory`、`ArchiveSymlink(Text)` 或 `ArchiveHardlink(Text)`。 |
| `content()` | `&List<Byte>` | 檔案酬載位元組（僅對一般檔案為非空）。 |

使用 `core.archive.{entry_for_file, entry_for_directory, entry_for_symlink}` 建構通用項目（根模組亦將 tar 專屬建構子重新匯出為 `tar_entry_for_file`、`tar_entry_for_directory`、`tar_entry_for_symlink`、`tar_entry_for_symlink_with_mode`、`tar_entry_for_hardlink`、`tar_read_archive` 與 `tar_write_archive`）。

### 通用 `Archive` 實務範例 {#universal-archive-worked-example}

```verum
mount core.archive.{
    Archive, ArchiveEntry, ArchiveEntryKind, ArchiveError,
    entry_for_directory, entry_for_file, tar_format,
};

fn roundtrip_universal() -> Result<(), ArchiveError> {
    let entries: List<ArchiveEntry> = [
        entry_for_directory("src", 0o755, 0),
        entry_for_file("src/main.vr", "fn main() {}".as_bytes().to_list(), 0o644, 0),
    ];

    let fmt = tar_format();
    let archive_bytes = fmt.pack(&entries)?;
    let decoded = fmt.unpack(archive_bytes.as_slice())?;

    assert_eq(decoded.len(), 2);
    assert_eq(*decoded[0].path(), "src");
    assert_eq(decoded[0].mode(), 0o755);
    assert(decoded[0].kind() is ArchiveEntryKind.ArchiveDirectory);
    assert_eq(*decoded[1].path(), "src/main.vr");
    assert_eq(decoded[1].mtime(), 0);
    assert(!decoded[1].content().is_empty());
    Result.Ok(())
}
```

### `TarEntry` ↔ `ArchiveEntry` 轉換 {#tarentry-archiveentry-conversion}

| 函式 | 簽章 | 備註 |
| --- | --- | --- |
| `tar_entry_to_universal` | `fn tar_entry_to_universal(t: &TarEntry) -> Result<ArchiveEntry, ArchiveError>` | 保留路徑、權限模式、修改時間、內容與支援的連結目標。以 `ArchiveError.InvalidEntry` 拒絕裝置、FIFO 與 PAX 種類。捨棄 `uid`、`gid`、`uname` 與 `gname`。 |
| `universal_to_tar_entry` | `fn universal_to_tar_entry(e: &ArchiveEntry) -> TarEntry` | 以預設擁有者中繼資料（`uid/gid = Some(0)`、空的 `uname`/`gname`）重建 `TarEntry`。 |

### 演算法分派 {#algorithm-dispatch}

`tar_format() -> TarFormat` 建構實作了 `Archive` 的具體 tar 配接器。`adapter_for(a: ArchiveAlgorithm) -> Result<Heap<dyn Archive>, ArchiveError>` 對尚未實作的格式會回傳 `ArchiveError.UnsupportedAlgorithm`；請注意動態 `Heap<dyn Archive>` 強制轉型在嚴格原始碼檢查下可能會失敗，因此建議直接優先使用 `tar_format()`。

| `ArchiveAlgorithm` | `archive_algorithm_tag` | `archive_algorithm_extensions` | 具體配接器 |
| --- | --- | --- | --- |
| `Tar` | `"tar"` | `["tar"]` | `TarFormat` |
| `Zip` | `"zip"` | `["zip", "jar"]` | 未實作（`UnsupportedAlgorithm`） |
| `Ar` | `"ar"` | `["a", "ar"]` | 未實作（`UnsupportedAlgorithm`） |
| `Cpio` | `"cpio"` | `["cpio"]` | 未實作（`UnsupportedAlgorithm`） |

`ArchiveEntry`、`ArchiveEntryKind`、`ArchiveAlgorithm` 與 `ArchiveError` 皆實作了 `Clone`、`PartialEq` 與 `Eq`；`TarFormat` 實作了 `Default`、`Clone` 與 `Debug`。`ArchiveError` 同時也實作了 `Display` 與 `Debug`：`Format(Text)`、`UnsupportedAlgorithm(ArchiveAlgorithm)`、`InvalidEntry(Text)`。

## 狀態 {#status}

| 檔案 | 狀態 | 備註 |
| --- | --- | --- |
| `mod.vr` | **partial** | [core-tests/archive/mod](https://github.com/verum-lang/verum/tree/main/core-tests/archive/mod) — 通用 `Archive` 協定、`TarFormat`、`ArchiveEntry`、格式轉換、`TarReadLimits.default()` 與 `.tar.gz` 組合已在直譯器下獲得涵蓋。 |
| `tar.vr` | **partial** | [core-tests/archive/tar](https://github.com/verum-lang/verum/tree/main/core-tests/archive/tar) — USTAR/GNU/PAX 寫入器、嚴格有界讀取器、項目視圖與錯誤分類體系已在直譯器下獲得涵蓋。 |

## 另請參閱 {#see-also}

- [`core.compress`](/zh-tw/docs/stdlib/compress) — 圍繞封存串流組合使用的 gzip、Brotli、Zstd 與 LZ4 編解碼器。
- [`core.encoding`](/zh-tw/docs/stdlib/encoding) — 結構化資料序列化格式。
- [`core.io`](/zh-tw/docs/stdlib/io) — 位元組串流 I/O 原語。
- [Cog 原始碼封存檔](/zh-tw/docs/tooling/cog-packages#source-archive) — 套件封存配置與資訊清單檢查。
