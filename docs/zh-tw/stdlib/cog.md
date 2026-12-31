---
sidebar_position: 9
title: "cog — Cog 工具"
description: "用於 cog 資訊清單（verum.toml）、已編譯 .vbca 封存檔檢視、Ed25519 簽章信封與 PubGrub 相依性解析的 Verum 程式庫 API。"
status: partial
status_detail: "直譯器一致性測試已於 core.cog.{manifest,sign,resolve} 通過（涵蓋資訊清單剖析與 TOML 往返、Ed25519 簽署／驗證與 CogSignature 存取子，以及配合 Dependency 的 PubGrub VersionRange/Term/PartialSolution 代數）。直譯器上完整的 .vbca read_header 解碼與非同步 resolve() 迴圈仍另行追蹤，且這些程式庫 API 與宿主 CLI 的 Rust 實作維持獨立。"
locale: "zh-tw"
canonicalId: "stdlib/cog"
canonicalSha256: "16c2b8abc68fe341"
slug: "/zh-tw/docs/stdlib/cog"
---

# `core.cog` — Cog 工具子系統 {#core-cog-cog-tooling-subsystem}

**層級：** Ring 4（`language-services`）· **掛載：** `mount core.cog.*;` 或逐一掛載子模組 `mount core.cog.{manifest, archive, sign, resolve}.*;`

`core.cog` 提供純 Verum 程式庫 API，用於剖析與格式化 cog 資訊清單、檢視已編譯 `.vbca` 位元組碼封存檔、對資訊清單與原始碼封存檔建立並驗證 Ed25519 簽章信封，以及執行 PubGrub 風格的相依性解析器。

宿主套件 CLI 使用位於 [`crates/verum_cli`](https://github.com/verum-lang/verum/tree/main/crates/verum_cli) 的 Rust 實作，並透過[套件工作流程](../tooling/cog-packages.md)發布原始碼 tarball。這些程式庫 API 擁有獨立的架構（schema）與整合邊界；它們的存在並不代表 CLI 命令或登錄服務必定直接調用它們。

## 選擇 Cog API {#choosing-a-cog-api}

| 需求 | 使用項目 | 模組 |
| --- | --- | --- |
| 以純 Verum 剖析、驗證並格式化 `verum.toml` `[cog]` 資訊清單 | `CogManifest`、`parse_text`、`format_text`、`is_valid_cog_name` | `core.cog.manifest` |
| 檢視已編譯 `.vbca` 封存檔標頭、模組表與相依圖 | `ArchiveHeader`、`ModuleEntry`、`.vbca` 讀取器 | `core.cog.archive` |
| 對資訊清單與原始碼封存檔之 SHA-256 摘要進行 Ed25519 簽章信封的簽署或驗證 | `CogSignature`、簽署與驗證輔助函式 | `core.cog.sign` |
| 使用 PubGrub 範圍代數與衝突說明求解版本限制 | `VersionRange`、`Term`、`PartialSolution`、`Dependency` | `core.cog.resolve` |
| 從命令列建置、測試並發布套件 | 宿主 `verum` CLI（[套件工作流程](../tooling/cog-packages.md)） | 宿主工具鏈（`verum_cli`） |

## 快速入門 {#quick-start}

```verum
mount core.cog.manifest.{parse_text, format_text, is_valid_cog_name};

fn inspect_manifest(source: &Text) -> Result<Text, core.cog.manifest.ManifestError> {
    let manifest = parse_text(source)?;
    assert(is_valid_cog_name(&manifest.cog.name));
    format_text(&manifest)
}

fn main() {
    let toml = "[cog]\nname = \"demo_service\"\nversion = \"1.2.3\"\n";
    let rendered = inspect_manifest(&toml).unwrap();
    assert(rendered.contains(&"demo_service"));
    print("cog manifest round-trip ok\n");
}
```

## 模組配置 {#module-layout}

| 子模組 | 用途 |
| --- | --- |
| `core.cog`（`mod.vr`） | `manifest`、`archive`、`sign` 與 `resolve` 的扁平重新匯出 |
| `core.cog.manifest` | `CogManifest` TOML/`ConfigValue` 剖析器、驗證器與格式化器 |
| `core.cog.archive` | `.vbca` 標頭、模組索引、酬載與相依圖檢視 |
| `core.cog.sign` | 對資訊清單與原始碼封存檔之 SHA-256 摘要進行的 Ed25519 簽章信封 |
| `core.cog.resolve` | PubGrub 相依性求解器、版本範圍集合代數與衝突說明 |

## 資訊清單 {#manifest}

身分識別表格為 `[cog]`（而非 `[package]`），且相依性是從套件名稱映射至 `DependencySpec` 的映射。不存在 `build`、`publish` 或 `workspace` 頂層欄位。

```verum
public type CogName is Text { is_valid_cog_name(&self) };

public type LanguageProfile is Application | Systems | Research;

public type GitRevision is Branch(Text) | Tag(Text) | Commit(Text) | Default;

public type DependencySource is
    | Registry { public registry_url: Maybe<Text> }
    | Path     { public rel_path: Text }
    | Git      { public url: Text, public revision: GitRevision }
    | Workspace;

public type DependencySpec is {
    public constraint:       Maybe<SemVerConstraint>,
    public source:           DependencySource,
    public features:         List<Text>,
    public optional:         Bool,
    public default_features: Bool,
};

public type LanguageConfig is { public profile: LanguageProfile };

public type CogIdentity is {
    public name:          CogName,
    public version:       SemVer,
    public authors:       List<Text>,
    public description:   Maybe<Text>,
    public license:       Maybe<Text>,
    public repository:    Maybe<Text>,
    public homepage:      Maybe<Text>,
    public documentation: Maybe<Text>,
    public keywords:      List<Text>,
    public categories:    List<Text>,
    public edition:       Text,
};

public type CogManifest is {
    public cog:                CogIdentity,
    public language:           LanguageConfig,
    public dependencies:       Map<Text, DependencySpec>,
    public dev_dependencies:   Map<Text, DependencySpec>,
    public build_dependencies: Map<Text, DependencySpec>,
    public features:           Map<Text, List<Text>>,
    public default_features:   List<Text>,
    public meta:               ConfigValue,
};
```

### 資訊清單函式與錯誤 {#manifest-functions-and-errors}

| 函式 | 簽章 | 行為 |
| --- | --- | --- |
| `parse_text` | `fn(source: &Text) -> Result<CogManifest, ManifestError>` | 透過 `core.configuration.toml` 剖析 TOML 文字並委派給 `parse_value` |
| `parse_value` | `fn(value: &ConfigValue) -> Result<CogManifest, ManifestError>` | 將既有的 `ConfigValue` 表格解碼為 `CogManifest` |
| `format_text` | `fn(m: &CogManifest) -> Result<Text, ManifestError>` | 將 `CogManifest` 格式化為排版良好的 TOML（不會保留註解） |
| `format_value` | `fn(m: &CogManifest) -> ConfigValue` | 將 `CogManifest` 序列化為 `ConfigValue`（針對標準登錄規格使用簡短字串形式） |
| `is_valid_cog_name` | `fn(name: &Text) -> Bool` | 顯式檢查 `^(@[a-z0-9][a-z0-9-]{0,63}/)?[a-z][a-z0-9_-]{0,63}$`（`parse_text` 不會自動執行此檢查） |
| `language_profile_tag` | `fn(p: &LanguageProfile) -> Text` | 回傳 `"application"`、`"systems"` 或 `"research"` |
| `parse_language_profile` | `fn(s: &Text) -> Maybe<LanguageProfile>` | 剖析設定檔標籤（`parse_value` 會將遺漏或未知的標籤預設為 `LanguageProfile.Application`） |

| `ManifestError` 變體 | 觸發條件 |
| --- | --- |
| `InvalidToml(Text)` | TOML 語法或序列化失敗 |
| `MissingField(Text)` | 缺少必要表格或欄位（`cog`、`cog.name`、`cog.version`） |
| `TypeMismatch { public field, public expected, public found }` | 值的 `ConfigValue` 型別錯誤（`ManifestError` 實作 `Display` 與 `Debug`） |
| `InvalidName(Text)` | 格式錯誤的 cog 名稱 |
| `InvalidVersion(Text)` | `cog.version` 的 `SemVer.parse` 失敗 |
| `InvalidConstraint(Text)` | 相依性上的 `SemVerConstraint` 無效 |
| `InvalidLanguageProfile(Text)` | 無效的語言設定檔 |
| `InvalidDependencySource(Text)` | 格式錯誤的相依性來源 |
| `InvalidLicense(Text)` | 無效的 SPDX 授權表達式 |

剖析語意備註：

- `default_features` 是從 `[features]` 內的 `"default"` 鍵擷取而來。
- 在表格形式的相依性規格中，來源優先序為 `path` > `git`（`branch` > `tag` > `rev` > `Default`）> `workspace = true` > `registry`。
- 此程式庫讀取 `[dev-dependencies]` 與 `[build-dependencies]`（使用連字號），而[宿主 CLI 資訊清單](../reference/verum-toml.md#dependencies-devdependencies-builddependencies)則使用底線並拒絕逐項相依性的 registry/workspace 欄位。在橋接工具時，請將兩者視為獨立的架構。

原始碼：[`core/cog/manifest.vr`](https://github.com/verum-lang/verum/blob/main/core/cog/manifest.vr)。

## 封存檔格式（`.vbca`、`core.cog.archive`） {#archive-format-vbca-core-cog-archive}

VBCA v1.0 封存檔包含一個 32 位元組的小端序標頭、已儲存的模組酬載，以及位於尾端的模組索引。每個索引項目皆儲存 32 位元的 UTF-8 名稱長度與名稱位元組、三個 64 位元無號欄位（酬載位移量、已儲存大小、內容雜湊——即前 8 個 BLAKE3 摘要位元組解譯為小端序 `UInt64`），以及 32 位元的相依性計數與後續的 32 位元模組索引。較舊的 v1.0 寫入器會將 `index_size` 留為 `0`，此時索引會延伸至 EOF。

### 常數與旗標 {#constants-and-flags}

| 常數 | 數值 | 意義 |
| --- | --- | --- |
| `ARCHIVE_MAGIC` | `[0x56, 0x42, 0x43, 0x41]` | ASCII `"VBCA"` |
| `ARCHIVE_VERSION_MAJOR` | `1` | 支援的主格式版本 |
| `ARCHIVE_VERSION_MINOR` | `0` | 支援的次格式版本 |
| `ARCHIVE_HEADER_SIZE` | `32` | 固定標頭大小（位元組） |
| `FLAG_IS_STDLIB` | `0x01` | 標準程式庫封存檔 |
| `FLAG_COMPRESSED` | `0x02` | 酬載攜帶壓縮分幀 |
| `FLAG_HAS_DEBUG_INFO` | `0x04` | 包含除錯中繼資料 |
| `FLAG_HAS_SOURCE_MAP` | `0x08` | 包含原始碼映射（source map） |
| `FLAG_STRIP_FIELD_NAMES` | `0x10` | 已剝除記錄欄位名稱 |
| `FLAG_STRIP_VARIANT_NAMES` | `0x20` | 已剝除和型別變體名稱 |
| `FLAG_STRIP_CONSTRAINTS` | `0x40` | 已剝除約束條件 |
| `FLAG_STRIP_PROTOCOL_DETAILS` | `0x80` | 已剝除協定細節 |

### 型別與錯誤變體 {#types-and-error-variants}

| 型別 | 欄位 / 方法 |
| --- | --- |
| `ArchiveHeader` | `public magic: [Byte; 4]`、`public version_major: Int { >= 0, <= 65535 }`、`public version_minor: Int { >= 0, <= 65535 }`、`public flags: Int { >= 0, <= 4294967295 }`、`public module_count: Int { >= 0 }`、`public index_offset: Int { >= 0 }`、`public index_size: Int { >= 0 }`（`Debug`、`Eq`、`Clone`） |
| `ModuleEntry` | `public name: Text`、`public data_offset: Int { >= 0 }`、`public data_size: Int { >= 0 }`、`public content_hash: UInt64`、`public dependencies: List<Int>`（`Debug`、`Eq`、`Clone`） |
| `CogArchive` | `header(&self) -> &ArchiveHeader`、`sha256(&self) -> &Text`（整個封存檔的 64 字元小寫十六進位 SHA-256）（`Debug`、`Clone`） |
| `ArchiveError` | `InvalidMagic { public expected, public found }`、`UnsupportedVersion { public major, public minor }`、`TruncatedHeader { public expected, public found }`、`TruncatedIndex { public offset, public size, public total }`、`TruncatedModule { public module, public offset, public size, public total }`、`InvalidIndexEncoding(Text)`、`IoFailure(StreamError)`（`Display`、`Debug`、方法 `io_error_kind(&self) -> Maybe<IoErrorKind>`） |

### 封存檔函式 {#archive-functions}

| 函式 | 簽章 | 行為 |
| --- | --- | --- |
| `read_header` | `fn(bytes: &List<Byte>) -> Result<ArchiveHeader, ArchiveError>` | 低成本的僅標頭驗證（魔術數字、版本、模組數量上限） |
| `read_archive_bytes` | `fn(bytes: &List<Byte>) -> Result<CogArchive, ArchiveError>` | 驗證完整索引（UTF-8、重複名稱、相依性邊界、酬載邊界）、複製已儲存酬載並計算封存檔 SHA-256 |
| `read_archive` | `async fn(path: &Path) -> Result<CogArchive, ArchiveError>` | 透過 `core.io.file.read_async` 非同步讀取檔案並解碼；I/O 錯誤呈現於 `ArchiveError.IoFailure` |
| `find_module` | `fn(archive: &CogArchive, @noescape name: &Text) -> Maybe<&ModuleEntry>` | 依完整限定模組名稱進行線性查找 |
| `module_bytes` | `fn(archive: &CogArchive, @noescape name: &Text) -> Maybe<&List<Byte>>` | 借用已儲存的酬載位元組（若設有 `FLAG_COMPRESSED` 則包含壓縮前綴） |
| `total_payload_size` | `fn(archive: &CogArchive) -> Int` | 加總所有模組項目的 `data_size` |
| `dependency_graph` | `fn(archive: &CogArchive) -> Map<Text, List<Text>>` | 將基於索引的相依性解析為模組名稱 |
| `topological_order` | `fn(archive: &CogArchive) -> Result<List<Text>, Text>` | 相依性優先的拓樸排序；若存在循環則回傳列出循環的 `Result.Err` |
| 旗標輔助函式 | `is_stdlib`、`is_compressed`、`has_debug_info`、`has_source_map`、`is_stripped`（`(&ArchiveHeader) -> Bool`） | 對 `ArchiveHeader.flags` 進行位元遮罩檢查 |

原始碼：[`core/cog/archive.vr`](https://github.com/verum-lang/verum/blob/main/core/cog/archive.vr) 與 [`crates/verum_vbc/src/archive.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/archive.rs)。

## Ed25519 簽章（`core.cog.sign`） {#ed25519-signing-core-cog-sign}

`core.cog.sign` 使用單一 Ed25519 簽章對 64 位元組串接 `SHA-256(manifest_canonical_json) || SHA-256(source_archive)` 進行簽署，從而將資訊清單與原始碼封存檔繫結在一起。呼叫端需自行提供標準化（canonical）JSON 表示法；`sign_cog` 不會將 JSON 標準化。`signed_at` 時間戳記是儲存於信封中的中繼資料，並非被簽署訊息的一部分。

### 型別 {#types}

```verum
@derive(Serialize, Deserialize, Eq)
public type CogSignature is {
    public_key:      Text { self.len() == 64 },   // 私有；Ed25519 公鑰（十六進位）
    signature:       Text { self.len() == 128 },  // 私有；Ed25519 簽章（十六進位）
    manifest_sha256: Text { self.len() == 64 },   // 私有；標準化資訊清單 JSON 的 SHA-256
    source_sha256:   Text { self.len() == 64 },   // 私有；原始碼封存檔的 SHA-256
    signed_at:       Rfc3339Time,                 // 私有
};
```

`CogSignature` 亦實作 `Clone`，並公開唯讀存取子 `public_key(&self) -> &Text`、`signature(&self) -> &Text`、`manifest_sha256(&self) -> &Text`、`source_sha256(&self) -> &Text` 與 `signed_at(&self) -> &Rfc3339Time`。`CogSignatureError` 實作 `Display` 與 `Debug`。

| `CogSignatureError` 變體 | 意義 |
| --- | --- |
| `InvalidPublicKey(Text)` | 十六進位金鑰長度錯誤或無效的十六進位字元 |
| `InvalidSignature(Text)` | 十六進位簽章長度錯誤或無效的十六進位字元 |
| `InvalidManifestHash(Text)` | 格式錯誤的資訊清單摘要 |
| `InvalidSourceHash(Text)` | 格式錯誤的原始碼摘要 |
| `HashMismatch { public expected, public computed }` | 重新計算或提供的摘要與信封不符 |
| `SignatureFailed(Ed25519Error)` | 底層 Ed25519 簽署錯誤 |
| `VerificationFailed` | 密碼學 Ed25519 驗證失敗 |
| `EncodingError(Text)` | 信封編碼錯誤 |

### 函式 {#functions}

| 函式 | 簽章 | 行為 |
| --- | --- | --- |
| `sign_cog` | `fn(seed: &Ed25519Seed, manifest_canonical_json: &List<Byte>, source_archive: &List<Byte>) -> Result<CogSignature, CogSignatureError>` | 計算兩個 SHA-256 摘要、簽署其 64 位元組串接結果，並標記 `now_utc()` |
| `verify_cog` | `fn(sig: &CogSignature, manifest_canonical_json: &List<Byte>, source_archive: &List<Byte>) -> Result<(), CogSignatureError>` | 獨立重新計算兩個摘要、檢查 `HashMismatch`、解碼十六進位金鑰／簽章，並執行嚴格的 Ed25519 驗證 |
| `verify_cog_precomputed_hashes` | `fn(sig: &CogSignature, manifest_sha256: &[Byte; 32], source_sha256: &[Byte; 32]) -> Result<(), CogSignatureError>` | 針對呼叫端提供的 32 位元組摘要驗證信封，無須重新雜湊輸入位元組 |
| `signing_message` | `fn(manifest_canonical_json: &List<Byte>, source_archive: &List<Byte>) -> List<Byte>` | 回傳 `sign_cog` 所簽署的精確 64 位元組串接摘要酬載 |

呼叫端必須在進行密碼學驗證的同時，將 `sig.public_key()` 與固定或受信任的發布者公鑰比對，以獨立檢查發布者信任度。這些程式庫信封與[原始碼發布協定](../tooling/cog-packages.md#source-archive)彼此獨立。

原始碼：[`core/cog/sign.vr`](https://github.com/verum-lang/verum/blob/main/core/cog/sign.vr)。

## 相依性解析（`core.cog.resolve`） {#dependency-resolution-core-cog-resolve}

`core.cog.resolve` 實作了一個非同步的 PubGrub 約束求解器：標準化版本範圍集合代數、正／負項（positive/negative terms）、具備回跳（backjumping）的衝突驅動不相容性推導，以及結構化衝突說明。

### 核心型別與協定 {#core-types-and-protocol}

| 型別 | 形狀 / 變體 | 角色 |
| --- | --- | --- |
| `PackageName` | `(Text)`（`Eq`、`Hash`、`Clone`、`Debug`、`Display`） | 不透明套件識別碼（裸名稱或 `@scope/name`） |
| `Bound` | `Included(SemVer)`、`Excluded(SemVer)`、`Unbounded` | 區間端點 |
| `Interval` | `{ lo: Bound, hi: Bound }` | 單一連續版本區間 |
| `VersionRange` | `{ public intervals: List<Interval> }` | 互斥且不相鄰區間的標準排序清單 |
| `Term` | `{ package: PackageName, range: VersionRange, positive: Bool }` *（私有欄位）* | 正向（必須落於 `range` 內）或負向（必須落於 `range` 外）約束 |
| `Cause` | `Root`、`NoVersions { package, term }`、`DependencyOf { dependent, dependent_version }`、`Derived { left: Heap<Incompatibility>, right: Heap<Incompatibility> }` *（私有變體欄位）* | 用於產生人類可讀衝突說明的推導樹節點 |
| `Incompatibility` | `{ terms: List<Term>, cause: Shared<Cause> }` *（私有欄位）* | 衝突子句（無法同時成立的項之合取） |
| `Assignment` | `Decision { package, version, level }`、`Derivation { term, level, cause: Heap<Incompatibility> }` *（私有變體欄位）* | 部分解堆疊中的項目 |
| `PartialSolution` | `{ assignments: List<Assignment>, decision_level: Int }` *（私有欄位）* | 求解器決策與單元傳播推導的運行紀錄 |
| `Dependency` | `{ public package: PackageName, public constraint: VersionRange }`（`Clone`、`Eq`、`Debug`、建構子 `Dependency.new(package, constraint)`） | 由提供者回傳的單一相依邊 |
| `Dependencies` | `Available(List<Dependency>)`、`Unknown`、`Unavailable(Text)` | 針對 `package@version` 的提供者回應 |
| `ProviderError` | `NetworkError(Text)`、`NotFound { package }`、`Internal(Text)`（`Display`、`Debug`） | 呈現於 `ResolveError.Provider` 內的提供者失敗 |
| `DependencyProvider` | 協定：`async fn list_versions(&self, &PackageName) -> Result<List<SemVer>, ProviderError>`、`async fn get_dependencies(&self, &PackageName, &SemVer) -> Result<Dependencies, ProviderError>`、預設 `fn priority(&self, &PackageName, &VersionRange) -> Int`（`0`）、預設 `fn choose_version(&self, &PackageName, &List<SemVer>) -> Maybe<SemVer>`（允許的最高版本） | 純求解器邏輯與套件索引／快取之間的邊界 |
| `Lockfile` | 存取子 `packages(&self) -> &Map<PackageName, SemVer>`、`version_of(&self, package: &PackageName) -> Maybe<SemVer>`、`len(&self) -> Int`、`is_empty(&self) -> Bool` | 已解析的遞移套件至版本映射（不含根套件） |
| `ResolveError` | `NoSolution { explanation: List<Text> }`、`Provider(ProviderError)`（`Display`、`Debug`） | 不可滿足的相依圖或提供者失敗 |

### 代數與求解器函式 {#algebra-and-solver-functions}

| 群組 | 函式 |
| --- | --- |
| 範圍建構子 | `range_empty()`、`range_full()`、`range_exact(v)`、`range_higher_than(v)`（`>= v`）、`range_strictly_higher(v)`（`> v`）、`range_lower_than(v)`（`< v`）、`range_at_most(v)`（`<= v`）、`range_between(lo, hi)`（`[lo, hi)`）、`range_from_constraint(&c, available: List<SemVer>)` |
| 範圍述詞與運算 | `range_to_text(&r)`、`range_is_empty(&r)`、`range_is_full(&r)`、`range_contains(&r, &v)`、`range_intersect(&a, &b)`、`range_union(&a, &b)`、`range_complement(&r)`、`range_subtract(&a, &b)` |
| 項（Terms） | `term_positive(pkg, r)`、`term_negative(pkg, r)`、`term_negate(&t)`、`term_satisfies(&a, &b)`、`term_intersect(&a, &b) -> Maybe<Term>`、`term_allowed(&t) -> VersionRange` |
| 不相容性 | `incompat_root(t)`、`incompat_no_versions(pkg, term)`、`incompat_dependency(dependent, dependent_version, self_term, dep_term)` |
| 部分解 | `partial_solution_empty()`、`partial_solution_decide(&mut sol, pkg, ver)`、`partial_solution_derive(&mut sol, term, cause)`、`partial_solution_backtrack(&mut sol, target_level)`、`partial_solution_term(&sol, &pkg) -> Maybe<Term>`、`partial_solution_satisfies(&sol, &t)`、`partial_solution_has_decision(&sol, &pkg)` |
| 頂層求解器 | `public async fn resolve<P: DependencyProvider>(provider: &P, root_package: PackageName, root_version: SemVer) -> Result<Lockfile, ResolveError>` |

`range_from_constraint(&requirement, available)` 以傳值方式接收提供者的目錄（未排序的清單與重複項會經過正規化），並為 `matches_default` 所接受的每個相異優先順序產生一個單例區間，同時依分支保留發行前版本（prerelease）規則。

```verum
mount core.cog.resolve.{
    DependencyProvider, Dependency, Dependencies, Lockfile,
    PackageName, ProviderError, ResolveError,
    range_higher_than, range_contains, resolve,
};
mount core.base.semver.SemVer;

fn check_version_range() {
    let v1_0 = SemVer.parse(&"1.0.0").unwrap();
    let v1_2 = SemVer.parse(&"1.2.0").unwrap();
    let range = range_higher_than(v1_0);
    assert(range_contains(&range, &v1_2));
}
```

`Dependency` 僅攜帶套件名稱與 `VersionRange`：功能（feature）統一與 dev-dependency 過濾必須由呼叫端在產生邊之前先行套用，且 `Lockfile` 不會擷取或驗證封存檔位元組。

原始碼：[`core/cog/resolve.vr`](https://github.com/verum-lang/verum/blob/main/core/cog/resolve.vr)。

## 狀態 {#status}

| 子模組 | 狀態 | 一致性測試套件 |
| --- | --- | --- |
| `core.cog`（`mod.vr`） | **partial** | —（已驗證子模組的傘狀重新匯出） |
| `core.cog.manifest` | **partial** | [core-tests/cog/manifest](https://github.com/verum-lang/verum/tree/main/core-tests/cog/manifest) |
| `core.cog.archive` | **regression-only** | [core-tests/cog/archive](https://github.com/verum-lang/verum/tree/main/core-tests/cog/archive) 與 [core-tests/cog/archive_error](https://github.com/verum-lang/verum/tree/main/core-tests/cog/archive_error) — 涵蓋線格式常數、旗標以及 `IoFailure`/`io_error_kind`；直譯器上完整的 `.vbca` `read_header` 解碼另行追蹤 |
| `core.cog.sign` | **partial** | [core-tests/cog/sign](https://github.com/verum-lang/verum/tree/main/core-tests/cog/sign) |
| `core.cog.resolve` | **partial** | [core-tests/cog/resolve](https://github.com/verum-lang/verum/tree/main/core-tests/cog/resolve) — 涵蓋 `Bound`、`VersionRange`、`Term`、`Incompatibility`、`PartialSolution` 與 `Dependency`；直譯器上的非同步 `resolve()` 迴圈另行追蹤 |

## 整合邊界 {#integration-boundaries}

操作 `verum` CLI 時，請參閱[宿主資訊清單參考](../reference/verum-toml.md)與[套件命令](../tooling/cog-packages.md)。建置 Verum 原生工具、登錄服務或驗證器時，請使用 `core.cog`。單獨通過某個剖析器、封存檔讀取器、簽章輔助函式或解析器的單元檢查，並不足以確立端對端的發布、安裝與建置工作流程。

## 另請參閱 {#see-also}

- [Cog 資訊清單參考（`verum.toml`）](../reference/verum-toml.md) — 宿主 CLI 資訊清單架構。
- [Cog 套件](../tooling/cog-packages.md) — CLI 發布與安裝工作流程。
- [`core.configuration`](./configuration.md) — `core.cog.manifest` 使用的 `ConfigValue` 與 TOML 配接器。
- [`core.security`](./security.md) — `core.cog.sign` 使用的 Ed25519 原語。
- [`core.hash`](./hash.md) — `core.cog.archive` 與 `core.cog.sign` 使用的 SHA-256 雜湊。
