---
sidebar_position: 14
title: 增量驗證快取
description: "Verum 文件：增量驗證快取。"
locale: "zh-tw"
canonicalId: "tooling/incremental-cache"
canonicalSha256: "d1d98445c791b085"
slug: "/zh-tw/docs/tooling/incremental-cache"
---

# `verum cache-closure` — 逐定理增量驗證快取 {#verum-cache-closure-per-theorem-incremental-verification-cache}

對於包含數百條定理的語料庫（典型的研究語料庫範圍自 30 至 1000 條以上），
每次存檔都進行完整重新檢查是無法接受的。Verum 的**閉包雜湊增量快取
（closure-hash incremental cache）** 會在磁碟上儲存逐定理的
`(fingerprint → verdict)` 紀錄；當驗證執行在某筆 `Ok` 判定中看到指紋相符時，
便會完全略過核心／SMT 的重新檢查。

## 快速開始 {#quick-start}

透過 `@const fn` 計算具決定性的編譯期指紋常數，並在執行期確認結果完全一致：

```verum
@const
fn fingerprint_seed(a: Int, b: Int) -> Int {
    a * 31 + b
}

const CACHE_TAG: Int = fingerprint_seed(17, 42);

fn main() {
    assert_eq(CACHE_TAG, 569);
    assert_eq(fingerprint_seed(17, 42), CACHE_TAG);
    print(f"incremental-cache ok: tag={CACHE_TAG}");
}
```

## 心智模型 {#mental-model}

每條定理都具有一個具型別的**閉包指紋（closure fingerprint）**：

```text
ClosureFingerprint = blake3(
    kernel_version       // pinned per Verum kernel release
    +  signature         // theorem signature payload
    +  body              // proof body payload
    +  citations         // sorted+deduped @framework citations
)
```

指紋會在以下情況變更：

- 定理的簽章變更（重新命名、新增 `requires` 子句、變更傳回型別）。
- 證明主體變更（新增策略、替換 `apply` 目標）。
- 傳遞的 `@framework(name, "citation")` 引用集合變更（雜湊前會先排序並去重 — 順序無關）。
- **核心版本變更。**任何核心規則的修改都會變更鎖定的核心版本，
  進而無條件使**所有**快取失效 — 信任邊界已經移動。

快取查詢會傳回一個具型別的**決策（decision）**：

| 決策 | 意義 |
|---|---|
| `Skip` | 指紋相符且快取的判定為 Ok — 完全略過核心重新檢查。 |
| `Recheck (no_cache_entry)` | 首次見到此定理。 |
| `Recheck (fingerprint_mismatch)` | 自快取寫入後定理已變更。 |
| `Recheck (kernel_version_changed)` | 核心版本漂移 — 整個快取已失效。 |
| `Recheck (previous_verdict_failed)` | 快取的判定為失敗；必須重新確認（核心可能已學會新規則）。 |

每一次重新檢查都可**追溯至特定原因** — 不會有無聲的退回行為。這是此契約的核心。

## 正式環境串接 {#production-wiring}

此快取已串接至 `verum verify` 的定理證明管線。控制它需要兩個旗標：

```bash
verum verify --closure-cache [--closure-cache-root <PATH>]
```

- `--closure-cache` — 啟用快取。預設為關閉。
- `--closure-cache-root <PATH>` — 覆寫快取根目錄。隱含啟用 `--closure-cache`。
  標準 CI 用法是將其指向共用的 NFS 路徑，讓多個代理能重複使用快取的判定結果。

未設定時，快取根目錄預設為：

```
<input.parent>/target/.verum_cache/closure-hashes/
```

— 對應 Verum 的 `target/` 建置輸出配置。

驗證執行摘要會包含一行快取命中率資訊：

```
Theorem verification: 142/142 verified, 0 failed, 0 axioms
                       (search: 142 attempts, 142 hits)
Closure cache: 138 hit(s), 4 miss(es), 97.2% hit-ratio
```

閉包快取透過 CLI 旗標進行組態（`verum verify` 上的 `--closure-cache` 與 `--closure-cache-root`，以及 `verum cache-closure` 上的 `--root`）。`verum.toml` 的 `[verify]` 區段**並未**定義 `closure_cache_*` 鍵；其 `cache_dir`、`cache_max_size`、`cache_ttl`、`distributed_cache` 與 `distributed_cache_trust` 鍵是用來組態獨立的一般驗證快取（參閱[參考 → verum.toml](/zh-tw/docs/reference/verum-toml)）。

## 子命令參考 {#subcommand-reference}

`verum cache-closure` 子命令是快取的檢查與控制介面：

```bash
verum cache-closure stat   [--root <P>] [--format plain|json]
verum cache-closure list   [--root <P>] [--format plain|json]
verum cache-closure get    <theorem> [--root <P>] [--format plain|json]
verum cache-closure clear  [--root <P>] [--format plain|json]
verum cache-closure decide <theorem> --signature <s> --body <s> \
                           [--cite <c>]… [--kernel-version <v>] \
                           [--root <P>] [--format plain|json]
```

`--root` 會覆寫預設快取位置（預設與驗證端旗標相同）。
若根目錄不存在，每個子命令都會自動建立。

### `stat` {#stat}

摘要統計資訊：

```bash
$ verum cache-closure stat
Closure cache statistics
  root          : /path/to/project/target/.verum_cache/closure-hashes
  entries       : 142
  size_bytes    : 56814
  hits          : 0
  misses        : 0
  hit_ratio     : 0.0000
```

`hits` 與 `misses` 是由處理程序內快取實例管理的即時記數器；`stat` 子命令回報的是
**磁碟上**的狀態加上儲存的記數器（對全新控制代碼而言起始為 0 — 這些欄位主要供驗證管線的單次執行遙測使用）。

### `list` {#list}

列出目前快取中的每一個定理名稱，每行一個。

### `get <theorem>` {#get}

印出單筆紀錄（指紋 + 判定）。純文字格式：

```bash
$ verum cache-closure get thm.example
Theorem      : thm.example
Recorded at  : 1714478400
Fingerprint:
  kernel_version  : 2.6.0
  signature_hash  : 5e9c1c…
  body_hash       : a04c8d…
  citations_hash  : 21f4e3…
  closure_hash    : 7b2a90…
Verdict:
  status  : ok
  elapsed : 142ms
```

若定理名稱不存在則傳回非零結束碼。

### `clear` {#clear}

移除所有項目。具冪等性（清空空快取會以結束碼 0 退出並顯示 `cleared: 0`）。

### `decide <theorem> --signature <s> --body <s> --cite <c>… --kernel-version <v>` {#decide-signature-body-cite-kernel-version}

探測快取：針對給定指紋回報 Skip / Recheck，而不實際呼叫核心。
簽章／主體／引用承載會以 blake3 雜湊計算出指紋。任何穩定的精細化（elaborated）
定理序列化格式皆可運作（驗證管線會自動處理）；若從 CLI 臨時呼叫，
只需傳入標準字串即可。

`--kernel-version` 預設為執行中的核心版本。

```bash
$ verum cache-closure decide thm.example \
    --signature "forall x. x > 0 -> succ(x) > 0" \
    --body "apply succ_pos" \
    --cite "framework_msfs"
Theorem        : thm.example
Closure hash   : 7b2a90c4…
Kernel version : 2.6.0

Decision : skip   (cache hit)
  cached_at      : 1714478400
  cached_elapsed : 142ms
```

## 驗證契約 {#validation-contract}

<!-- Deliberately not attributed to one command: the rules below
     span several subcommands of this family, so the CLI-flag gate
     cannot read them as one command's option table. -->

| 規則 | 錯誤訊息 |
|---|---|
| `--format` 非 `plain`/`json` | `--format must be 'plain' or 'json'` |
| `decide --signature` 為空 | `--signature must be non-empty` |
| `decide --body` 為空 | `--body must be non-empty` |
| 找不到 `get <theorem>` | ``no cache entry for theorem 'X' (run `verum cache-closure list` to see what's cached)`` |

`stat` / `list` / `clear` 不會失敗（即使在空的快取根目錄上也會傳回結束碼 0 — 它們會自動建立該目錄）。

## 儲存配置 {#storage-layout}

快取會在快取根目錄下為每個定理儲存一個 JSON 檔案：

```
target/.verum_cache/closure-hashes/
├── thm.example-7b2a90c4.json
├── thm.foo-bar-2c1f7e80.json
└── lemma.helper-9d8e2a4b.json
```

檔案名稱 = `<sanitized_name>-<short_blake3>.json`。名稱會經過淨化
（保留英數字元 / `.` / `-` / `_`；其餘字元皆替換為 `_`）；32 位元的
blake3 後綴確保即使淨化後的主幹發生碰撞，不同名稱仍會對應至不同檔案。

JSON 檔案結構：

```json
{
  "theorem_name": "thm.example",
  "fingerprint": {
    "kernel_version": "2.6.0",
    "signature_hash": "5e9c1c…",
    "body_hash":      "a04c8d…",
    "citations_hash": "21f4e3…"
  },
  "verdict": { "Ok": { "elapsed_ms": 142, "admitted": false } },
  "recorded_at": 1714478400
}
```

損毀／無法讀取的檔案會靜默視為「無項目」— 剖析失敗會優雅地降級為重新檢查，
而不會污染整次執行。

## 分散式快取（CI） {#distributed-cache-ci}

對於共用快取的 CI 代理，可將 `--closure-cache-root` 指向掛載的 NFS 路徑
（或透過 `rsync`／物件儲存體同步）：

```bash
# CI agent A, runs at 09:00:
verum verify --closure-cache --closure-cache-root /nfs/verum-cache/main

# CI agent B, runs at 09:05 against the same branch:
#   theorem 137 → SKIP (hit from agent A's run)
verum verify --closure-cache --closure-cache-root /nfs/verum-cache/main
```

此共用根目錄模式適用於任何暴露 POSIX 目錄的儲存後端（本機磁碟、NFS、ZFS、EFS）。若需使用物件儲存體或 Redis 支援的驗證快取，請使用獨立的 `verum verify --distributed-cache URL`（`[verify].distributed_cache`）快取層。

## 快取失效原則 {#cache-invalidation-policies}

快取會自動使項目失效 — 沒有手動偵測「陳舊項目」的步驟。四項失效觸發條件如下：

1. **核心版本漂移** — 每個所儲存 `kernel_version` 與執行中核心不同的項目，
   皆視為 `Recheck`。核心規則修改會遞增版本號，讓使用者在升級工具鏈時自動重新驗證。
2. **指紋不符** — 對定理簽章、證明主體或引用集合的任何變更，都會產生新的指紋。
3. **先前的失敗** — 快取的 `Failed` 判定在每次檢查時都會重新執行。這是刻意設計：
   核心可能已學會新規則並能關閉先前未決的義務；當工具鏈向前演進時，您不會想繼續相信舊的失敗結果。
4. **手動 `clear`** — `verum cache-closure clear` 會移除所有項目；在針對全新建置進行基準測試前相當實用。

## 交叉參考 {#cross-references}

- **[驗證 → CLI 工作流程](/zh-tw/docs/verification/cli-workflow)**
  — `verum verify` 命令的完整旗標矩陣，包含 `--closure-cache` 整合。
- **[架構 → 增量編譯](/zh-tw/docs/architecture/incremental-compilation)**
  — 更廣泛的增量編譯管線（建置快取、VBC 快取、證明快取）。
- **[自動論文產生器](/zh-tw/docs/tooling/auto-paper)** — 每條呈現的定理都帶有相同的閉包雜湊，
  以維持可重現性邊界。
