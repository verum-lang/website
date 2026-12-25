---
sidebar_position: 9
title: "Cog 工具"
description: "用於資訊清單、已編譯封存檔檢視、簽章與相依性解析的 Verum 程式庫 API。"
status: regression-only
locale: "zh-tw"
canonicalId: "stdlib/cog"
canonicalSha256: "b2b010f2b4e0866e"
slug: "/zh-tw/docs/stdlib/cog"
---

# `core.cog` — Cog 工具子系統 {#core-cog-cog-tooling-subsystem}

`core.cog` 提供用於剖析資訊清單、檢視已編譯 `.vbca` 封存檔、簽署資訊清單與原始碼位元組，以及解析相依性的 Verum 程式庫 API。

宿主套件 CLI 使用位於 [`crates/verum_cli`](https://github.com/verum-lang/verum/tree/main/crates/verum_cli) 中的 Rust 實作，並透過[套件工作流程](/zh-tw/docs/tooling/cog-packages)發布原始碼 tarball。這些程式庫 API 擁有獨立的架構（schema）與整合邊界；它們的存在並不代表 CLI 命令或登錄服務必定使用它們。

## 配置結構 {#layout}

| 檔案 | 內容說明 |
|---|---|
| `mod.vr` | 重新匯出 |
| `manifest.vr` | `CogManifest` 剖析器與格式化器 |
| `archive.vr` | `.vbca` 標頭、模組索引與酬載檢視 |
| `sign.vr` | 對資訊清單與原始碼雜湊值的 Ed25519 簽章 |
| `resolve.vr` | Pubgrub 風格相依性解析 |

## 資訊清單 {#manifest}

身分識別表格為 `[cog]` 而非 `[package]`，且相依性是從名稱映射至規格的「映射（MAP）」，而非自身攜帶名稱的清單。其中沒有 `build`、`publish` 或 `workspace` 欄位。

```verum
public type CogManifest is {
    cog:                CogIdentity,               // `[cog]` 表格
    language:           LanguageConfig,            // `[language]`
    dependencies:       Map<Text, DependencySpec>, // `[dependencies]`
    dev_dependencies:   Map<Text, DependencySpec>,
    build_dependencies: Map<Text, DependencySpec>,
    features:           Map<Text, List<Text>>,
    default_features:   List<Text>,
    meta:               ConfigValue,               // 自由格式的 `[meta]`
};

public type CogIdentity is {
    name:          CogName,
    version:       SemVer,
    authors:       List<Text>,
    description:   Maybe<Text>,
    license:       Maybe<Text>,      // SPDX 表示式
    repository:    Maybe<Text>,
    homepage:      Maybe<Text>,
    documentation: Maybe<Text>,
    keywords:      List<Text>,
    categories:    List<Text>,
    edition:       Text,             // 例如 "2025"
};

public type LanguageConfig is { profile: LanguageProfile };

// 名稱即為 MAP 鍵，因此規格不會重複該名稱；而由於 path／git／workspace
// 來源會隱含攜帶版本，因此版本約束為選填。
public type DependencySpec is {
    constraint:       Maybe<SemVerConstraint>,
    source:           DependencySource,
    features:         List<Text>,
    optional:         Bool,
    default_features: Bool,
};
```

`parse_text(&source)` 會將 TOML 剖析為 `Result<CogManifest, ManifestError>`；`parse_value(&value)` 接受既有的 `ConfigValue`。`format_text(&manifest)` 會傳回 `Result<Text, ManifestError>`，而 `format_value(&manifest)` 會產生一個 `ConfigValue`。缺少必填欄位會傳回 `ManifestError.MissingField`。`default_features` 由 `[features]` 內的 `"default"` 鍵填入，省略或無法辨識的 `[language].profile` 值會預設為 `LanguageProfile.Application`，且 `is_valid_cog_name(&name)` 會明確檢查 `CogName` 語法（`parse_text` 不會對剖析出的名稱執行該檢查）。

本程式庫讀取 `[dev-dependencies]` 與 `[build-dependencies]`，而[宿主 CLI 資訊清單](/zh-tw/docs/reference/verum-toml#dependencies-devdependencies-builddependencies)則使用底線。本程式庫亦支援單一相依性的登錄檔（registry）與工作區（workspace）來源表示，而 CLI 相依性剖析器會拒絕這些表示法。建置工具時請將兩者視為獨立架構；在兩者之間轉換需要對每個欄位進行明確驗證。

原始碼：[`core/cog/manifest.vr`](https://github.com/verum-lang/verum/blob/main/core/cog/manifest.vr)。

## 封存檔格式（`.vbca`） {#archive-format-vbca}

32 位元組的小端序（little-endian）標頭包含 `VBCA` 魔術位元組（magic）、主版本與次版本號、旗標、模組數量、索引偏移量與索引大小。1.0 版將模組酬載儲存在標頭與索引之間。較舊的 1.0 寫入器會將索引大小保留為零。讀取器可從檔案長度判定其範圍。

每個索引項目包含一個以 32 位元位元組長度為前綴的 UTF-8 名稱、三個無號 64 位元欄位（酬載偏移量、儲存大小與內容雜湊），以及一個 32 位元相依性計數與緊接其後的 32 位元模組索引清單。寫入器會取原始模組的前八個 BLAKE3 摘要位元組，並將其解譯為小端序 `UInt64`，藉此計算模組雜湊。

| 標頭旗標 | 數值 |
| --- | --- |
| 標準程式庫 | 0x01 |
| 已壓縮酬載 | 0x02 |
| 偵錯資訊 | 0x04 |
| 原始碼映射（Source map） | 0x08 |
| 已剝除欄位名稱 | 0x10 |
| 已剝除變體名稱 | 0x20 |
| 已剝除約束條件 | 0x40 |
| 已剝除協定細節 | 0x80 |

`read_header(&bytes)` 傳回 `Result<ArchiveHeader, ArchiveError>`。`read_archive_bytes(&bytes)` 會驗證索引，包括 UTF-8 名稱、重複名稱、相依性索引與酬載邊界，並傳回 `Result<CogArchive, ArchiveError>`。產生的 `CogArchive` 提供 `header()` 與 `sha256()`（整個輸入的小寫十六進位 SHA-256）。`find_module` 傳回 `Maybe<&ModuleEntry>`，而 `module_bytes` 傳回 `Maybe<&List<Byte>>`，借用其儲存的位元組（在已壓縮封存檔中會包含壓縮前綴）。`total_payload_size` 加總所有儲存大小。標頭旗標輔助函式 `is_stdlib`、`is_compressed`、`has_debug_info`、`has_source_map` 與 `is_stripped` 用於檢視 `ArchiveHeader.flags`。

`dependency_graph` 將模組名稱映射至其相依模組的名稱。`topological_order` 以相依項目優先的順序傳回 `Result<List<Text>, Text>`，並在發現循環時回報。非同步的 `read_archive(&path)` 透過 `core.io.file.read_async` 讀取檔案。檔案錯誤會將原始 `StreamError` 保留於 `ArchiveError.IoFailure` 中，以便呼叫端檢視其 `kind()`。

[Verum 讀取器](https://github.com/verum-lang/verum/blob/main/core/cog/archive.vr)與[封存檔寫入器](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/archive.rs)。

## Ed25519 簽章 {#ed25519-signing}

簽章模組會分別接收正準資訊清單 JSON 位元組與原始碼封存檔位元組：

```verum
public fn sign_cog(
    seed: &Ed25519Seed,
    manifest_canonical_json: &List<Byte>,
    source_archive: &List<Byte>,
) -> Result<CogSignature, CogSignatureError>;

public fn verify_cog(
    sig: &CogSignature,
    manifest_canonical_json: &List<Byte>,
    source_archive: &List<Byte>,
) -> Result<(), CogSignatureError>;
```

`CogSignature` 攜帶 `public_key`、`signature`、`manifest_sha256`、`source_sha256` 與 `signed_at`。所簽署的訊息是兩個原始 SHA-256 摘要的串接，資訊清單摘要在前。呼叫端須提供正準 JSON 表示；簽章函式不會對 JSON 進行正準化。時間戳記僅記錄於信封（envelope）中，並非所簽署訊息的一部分。

`verify_cog` 會重新計算兩個摘要、將它們與信封中的值比對，並使用其公鑰檢查簽章。呼叫端必須另行確立此公鑰屬於獲授權的發布者。`verify_cog_precomputed_hashes` 接收兩個既有的 `&[Byte; 32]` 摘要並跳過對輸入位元組進行雜湊；呼叫端需對這些摘要的來源可靠性負責。`signing_message` 會計算並傳回由 `sign_cog` 簽署的 64 位元組串接摘要酬載。

[原始碼發布協定](/zh-tw/docs/tooling/cog-packages#source-archive)不接受這些程式庫簽章。

原始碼：[`core/cog/sign.vr`](https://github.com/verum-lang/verum/blob/main/core/cog/sign.vr)。

## 相依性解析 {#dependency-resolution}

解析為非同步操作，並從 `DependencyProvider` 取得套件資訊：

```verum
public async fn resolve<P: DependencyProvider>(
    provider: &P,
    root_package: PackageName,
    root_version: SemVer,
) -> Result<Lockfile, ResolveError>;

public type Lockfile is {
    packages: Map<PackageName, SemVer>,
};

public type ResolveError is
    | NoSolution { explanation: List<Text> }
    | Provider(ProviderError);
```

提供者（provider）實作 `list_versions` 與 `get_dependencies`。它亦可控制套件優先權與版本選擇。求解器使用版本範圍、約束傳播與衝突解釋來選定具體版本。它不會擷取或驗證封存檔位元組。

`range_from_constraint(&requirement, available)` 以傳值方式接收提供者的目錄。對於每個被 `matches_default` 接受的不同版本優先序，它會傳回一個單點區間。該目錄可以未排序且包含重複項目。對於像 `1.2.*` 這樣的需求，僅包含 `1.2.1` 與 `1.2.3` 的目錄會產生這兩個點。當呼叫端針對更新後的目錄重新評估該需求時，後續發布的 `1.2.2` 便會成為可選項。先行版本（prerelease）的准入規則遵循已剖析需求中的每個替代選項。

其 `Dependency` 記錄僅包含套件與版本範圍。特性（feature）啟用與開發相依性策略必須在產生這些邊之前處理；它們不會出現在傳回的 `Lockfile` 中。此程式庫值亦與宿主 CLI 在磁碟上的 lockfile 架構不同。

原始碼：[`core/cog/resolve.vr`](https://github.com/verum-lang/verum/blob/main/core/cog/resolve.vr)。

## 狀態 {#status}

| 檔案 | 狀態 |
|---|---|
| `mod.vr` | **未文件化** — 重新匯出 — 尚無一致性測試套件 |
| `manifest.vr` | **僅限迴歸測試** — 資訊清單剖析與格式化 — [core-tests/cog/manifest](https://github.com/verum-lang/verum/tree/main/core-tests/cog/manifest) |
| `archive.vr` | **未驗證** — 封存檔讀取 — [core-tests/cog/archive](https://github.com/verum-lang/verum/tree/main/core-tests/cog/archive) |
| `sign.vr` | **未驗證** — Ed25519 簽署 + 驗證 — [core-tests/cog/sign](https://github.com/verum-lang/verum/tree/main/core-tests/cog/sign) |
| `resolve.vr` | **未驗證** — 提供者驅動的解析；特性與開發邊策略為呼叫端責任 — [core-tests/cog/resolve](https://github.com/verum-lang/verum/tree/main/core-tests/cog/resolve) |

## 整合邊界 {#integration-boundaries}

使用 CLI 時，請參閱[宿主資訊清單參考](/zh-tw/docs/reference/verum-toml)與[套件命令](/zh-tw/docs/tooling/cog-packages)。實作 Verum 工具時，請使用本程式庫的型別與原始碼宣告。剖析器、封存檔讀取器、解析器或簽章輔助函式通過自身檢查，並不代表已確立完整的發布、安裝與建置工作流程。
