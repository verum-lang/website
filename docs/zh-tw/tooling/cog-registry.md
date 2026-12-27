---
sidebar_position: 21
title: 本機 cog 資訊清單登錄庫
description: "Verum 文件：本機 cog 資訊清單登錄庫。"
locale: "zh-tw"
canonicalId: "tooling/cog-registry"
canonicalSha256: "3cb99af0238db98d"
slug: "/zh-tw/docs/tooling/cog-registry"
---

# 本機 cog 資訊清單登錄庫 {#local-cog-manifest-registry}

`verum cog-registry` 會在本機目錄中儲存並搜尋已驗證數學內容的 JSON 資訊清單。
每份資訊清單都描述一個 cog、其宣告的相依性、可重現性封套、見證（attestations）
以及探索標籤。

若要將原始碼套件發佈至網路登錄庫並管理專案相依性，請使用
[cog 套件命令](/zh-tw/docs/tooling/cog-packages)。本機資訊清單目錄擁有專屬的
JSON 格式與儲存機制；它不會上傳原始碼封存檔、安裝相依性，或驗證相依性閉包。

## 快速開始 {#quick-start}

使用 `core.base.semver.SemVer` 的排序比較已發佈的 cog 版本，以驗證跨次版本升級的相容性：

```verum
mount core.base.semver.{SemVer};

fn main() {
    let min_v = SemVer.parse(&"1.2.0").unwrap();
    let cur_v = SemVer.parse(&"1.5.0").unwrap();
    assert(cur_v >= min_v);
    assert_eq(cur_v.major, min_v.major);
    print(f"cog-registry ok: {cur_v} >= {min_v}");
}
```

## 命令所驗證的項目 {#what-the-commands-verify}

`publish` 與 `verify` 會檢查封套所記錄的鏈結雜湊（chain hash）是否能從其
三個元件雜湊字串重新計算得出。它們不會從原始碼檔案、建置環境或已編譯產物
重新計算這些元件雜湊。因此，一致的封套僅能確立已儲存數值之間的內部關係，
並不能證明可重現性或數學正確性。

見證（attestations）會作為使用者提供的中繼資料加以儲存。CLI 可以依見證種類
進行回報或篩選，但它不會驗證簽署者身分、驗證 Ed25519 簽章、執行證明檢查
或重播憑證。不含任何見證的資訊清單仍可通過 `publish` 與 `verify`。

## 命令與儲存機制 {#commands-and-storage}

所有子命令皆接受 `--output plain|json|markdown`；預設為 `plain`。
以下為命令語法，中括號內為選用引數：

```text
verum cog-registry publish --manifest FILE
  [--root DIR] [--registry-id ID] [--output FORMAT]

verum cog-registry lookup --name NAME --version VERSION
  [--root DIR] [--registry-id ID] [--output FORMAT]

verum cog-registry search [--name SUBSTRING] [--paper-doi DOI]
  [--framework TAG] [--theorem NAME] [--require-attestation KIND]
  [--root DIR] [--registry-id ID] [--output FORMAT]

verum cog-registry verify --name NAME --version VERSION
  [--root DIR] [--registry-id ID] [--output FORMAT]

verum cog-registry consensus --name NAME --version VERSION
  --mirror DIR [--mirror DIR ...] [--output FORMAT]

verum cog-registry seed-demo [--output FORMAT]
```

`--root` 用於選取檔案系統目錄。若未指定，CLI 會在目前目錄及其上層目錄中
搜尋 `Verum.toml`（亦接受舊版 `verum.toml`），並使用
`<project>/target/.verum_cache/cog-registry`。在專案外使用時，請明確提供根目錄。
開啟根目錄時若該目錄不存在將會自動建立，包括 `lookup` 與 `mirror` 命令皆然。

`--registry-id` 預設為 `local`。它僅用於標記本機登錄庫；不會選取網路服務、
驗證發佈者或變更儲存路徑。資訊清單儲存於 `<root>/<sanitized-name>/<version>.json`，
其中 ASCII 英數字元、`.`、`-` 與 `_` 以外的字元都會被替換為 `_`。

`--version` 接受 `major.minor.patch` 並可選擇性地加上非空的 `-prerelease` 後綴。
三個數值元件必須可容納於無符號 32 位元整數中。這些命令接受確切版本，而非相依性版本範圍。

### `publish` {#publish}

讀取 `CogManifest` JSON 檔案並儲存於所選根目錄下：

```bash
verum cog-registry publish --manifest cog.json --root ./manifest-registry
```

該命令會拒絕不一致的封套。如果在相同儲存路徑上找到現有的資訊清單，
不同的鏈結雜湊會產生 `VersionConflict` 並以非零狀態碼結束。
相同的鏈結雜湊則會被視為無操作（no-op）而接受：它會保持已儲存的資訊清單不變，
包括其描述、標籤與見證。

此項比較僅針對所記錄的封套雜湊，不會比較原始碼封存檔或對整份資訊清單計算雜湊，
且磁碟上的 JSON 檔案仍是可編輯的一般檔案。`publish` 不會解析或驗證已宣告的相依性。

### `lookup` {#lookup}

依確切名稱與版本讀取資訊清單：

```bash
verum cog-registry lookup --name math.algebra --version 1.2.3 \
  --root ./manifest-registry --output json
```

找不到項目、檔案無法讀取或無效的 JSON 皆會產生非零結束狀態。
成功的 JSON 輸出為一個含有 `"kind": "Found"` 與巢狀 `"manifest"` 的查詢結果，
而非可直接交給 `publish --manifest` 使用的裸資訊清單。
`lookup` 不會要求有效的封套，也不會檢查儲存的名稱與版本是否與請求路徑相符。

### `search` {#search}

可任意組合下列選用篩選條件。每個提供的條件都必須符合：

| 選項 | 比對方式 |
|---|---|
| `--name` | 資訊清單名稱的區分大小寫子字串 |
| `--paper-doi` | `tags.paper_doi` 中的確切項目 |
| `--framework` | `tags.framework_lineage` 中的確切項目 |
| `--theorem` | `tags.theorem_catalogue` 中的確切項目 |
| `--require-attestation` | 是否存在指定的見證種類 |

```bash
verum cog-registry search --name math --require-attestation verified_ci \
  --root ./manifest-registry
```

未提供篩選條件時，`search` 會列出所有可讀取的資訊清單。無法讀取或格式錯誤的項目
會被略過。搜尋是一項探索操作：符合條件並不代表封套有效或見證為真。

### `verify` {#verify}

重新計算鏈結雜湊並回報存在哪些見證種類：

```bash
verum cog-registry verify --name math.algebra --version 1.2.3 \
  --root ./manifest-registry --output json
```

若查詢失敗或封套不一致，命令將會失敗。缺少見證不會導致失敗。
JSON 中的 `attestations` 數值是代表存在與否的布林值，而非簽章驗證或證明檢查的結果。

### `consensus` {#consensus}

比較跨多個本機目錄根目錄所記錄的鏈結雜湊。請至少提供一個 `--mirror`；
每個皆為檔案系統路徑，而非 URL：

```bash
verum cog-registry consensus --name math.algebra --version 1.2.3 \
  --mirror ./mirror-a --mirror ./mirror-b --output json
```

CLI 使用程式庫的預設原則，僅比較傳回為 `Found` 的資訊清單。其結果邊界如下：

| 鏡像查詢結果 | `consensus` | `agreed_chain_hash` |
|---|---|---|
| 所有找到的資訊清單都帶有相同的鏈結雜湊 | `true` | 該雜湊值 |
| 找到的資訊清單帶有不同的鏈結雜湊 | `false` | `null` |
| 未找到任何資訊清單 | `true` | `null` |

`NotFound` 與個別鏡像的查詢錯誤不會破壞已找到之資訊清單間的一致性。
若有某個根目錄無法開啟，命令會在比較前先行失敗。
當 `consensus` 為 `false` 時，命令會傳回非零結束狀態，但即使全部缺失的查詢也可能
以成功狀態結束。在將輸出視為可用性證據之前，請先檢視 `per_mirror` 並確認出現預期的 `Found` 結果。

此項比較不會檢查封套有效性、儲存的名稱/版本身分、簽章或最少成功鏡像數量。
單憑雜湊相符並不能證明每個鏡像都擁有該套件或其內容受信任。
目前沒有提供法定人數（quorum）或受信任發佈者金鑰的 CLI 旗標。

### `seed-demo` {#seed-demo}

```bash
verum cog-registry seed-demo --output json
```

在記憶體中建立範例並印出其查詢結果。不會寫入任何內容至本機登錄庫根目錄。
該範例使用合成內容與預留位置（placeholder）見證資料；它屬於中繼資料示範。
如同 `lookup`，JSON 會將資訊清單包裝在 `Found` 結果之內。

## 可重現性封套 {#reproducibility-envelope}

產出端會提供由 `input_hash`、`build_env_hash` 與 `output_hash` 所代表的位元組。
這些欄位分別用於描述輸入、建置環境與輸出。程式庫中的 `CogReproEnvelope::compute`
輔助函式會使用 BLAKE3 對每個提供的位元組序列進行雜湊，並將結果編碼為小寫十六進位字串。
它不會探索檔案或組裝工具鏈紀錄。

鏈結雜湊是針對以換行符號分隔且結尾無換行的 UTF-8 元件字串計算得出：

```text
chain_hash = hex(BLAKE3(
  UTF8(input_hash) || "\n" || UTF8(build_env_hash) || "\n" || UTF8(output_hash)
))
```

CLI 的封套檢查會將此公式套用至資訊清單中的字串。
它不會另外驗證其十六進位格式或重新計算底層位元組。其他資訊清單欄位
（包括相依性與見證）並不直接包含於此公式中。

## 資訊清單 JSON {#manifest-json}

以下為資訊清單結構，帶有示範用的雜湊與簽章預留位置。在將檔案用於 `publish` 之前，
請將它們替換為針對您內容產生的數值。

```json
{
  "name": "math.algebra",
  "version": { "major": 1, "minor": 2, "patch": 3, "prerelease": null },
  "description": "Commutative ring algebra",
  "authors": ["maintainer@example.org"],
  "license": "Apache-2.0",
  "dependencies": [
    { "name": "core.proof", "version_constraint": ">=1.0,<2.0" }
  ],
  "envelope": {
    "input_hash": "<input hash>",
    "build_env_hash": "<build environment hash>",
    "output_hash": "<output hash>",
    "chain_hash": "<chain hash derived with newline separators>"
  },
  "attestations": [
    {
      "kind": "verified_ci",
      "signer": "ci@example.org",
      "signature": "<hex Ed25519 signature>",
      "timestamp": 1714478400
    }
  ],
  "tags": {
    "paper_doi": [],
    "framework_lineage": [],
    "theorem_catalogue": ["ring_identity"]
  },
  "published_at": 1714478400
}
```

時間戳記為資訊清單中提供的 Unix 秒數。相依性限制式為儲存的字串；
此命令家族中沒有任何命令會解析它們、走訪相依性或檢查相依性閉包。

### 見證種類 {#attestation-kinds}

可接受的種類名稱描述發佈者所宣告的證據：

| 種類 | 宣告的證據類別 |
|---|---|
| `verified_ci` | CI 中的驗證 |
| `honesty` | 證明誠實性稽核 |
| `coord` | 驗證/框架標註一致性 |
| `cross_format` | 跨格式驗證或匯出檢查 |
| `framework_soundness` | 框架健全性稽核 |

種類、簽署者標籤、簽章與時間戳記皆為儲存值。發佈其中一筆紀錄並不會執行
其名稱所指涉的稽核。`--require-attestation` 搜尋篩選器僅檢查種類名稱。

對於整合 Rust 程式庫的呼叫端，`sign_attestation` 與 `verify_attestation`
可使用明確提供的金鑰進行 Ed25519 操作。`MultiMirrorClient::lookup_with_consensus_policy`
亦接受明確的法定人數、身分與見證金鑰要求。這些屬於獨立的程式庫 API；
上述 CLI 命令並未啟用這些檢查。

## 相關工具與實作 {#related-tools-and-implementation}

- [Cog 套件](/zh-tw/docs/tooling/cog-packages) 說明原始碼套件命令與專案相依性。
- [SMT 憑證檢查](/zh-tw/docs/tooling/cert-replay) 記錄獨立的憑證檢查工具；
  本機資訊清單目錄不會呼叫它們。
- [CLI 處理常式](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/commands/cog_registry.rs)
  定義了命令驗證、輸出與結束行為。
- [登錄庫程式庫](https://github.com/verum-lang/verum/blob/main/crates/verum_verification/src/cog_registry.rs)
  定義了 `CogManifest`、封套計算、本機儲存與鏡像原則。
