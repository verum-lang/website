---
sidebar_position: 21
title: "標準程式庫環狀架構"
description: "Verum core/ 的九環無循環相依架構、內聚環、執行期設定檔，以及預編譯的 .vbca 封存檔。"
locale: "zh-tw"
canonicalId: "architecture/stdlib-ring-architecture"
canonicalSha256: "fbbc4570f58539b7"
slug: "/zh-tw/docs/architecture/stdlib-ring-architecture"
---

# 標準程式庫環狀架構 {#standard-library-ring-architecture}

Verum 的標準程式庫位於單一分層樹狀結構——`core/`——之中，受 `core/rings.toml` 中經機器檢查的相依性法則所規範，並事先預編譯為內嵌的位元組碼封存檔（`runtime.vbca`）與隨需載入的中繼資料附屬檔（`runtime.core_metadata`）。

`core/` 中的每個模組都屬於**九個有序環（ring）**之一，從 Ring `0` 的語言基礎詞彙一路延伸到 Ring `5.5` 的遠端服務整合用戶端。其核心規範非常單純：

> **位於環 `N` 的模組僅能相依於 `< N` 的環，或在環 `N` 內以無循環方式相依。絕不允許向上相依邊，且在明確宣告的內聚環之外，嚴禁同環內的循環相依。**

```verum
// 明確的選擇性掛載讓低環相依性保持誠實：
// 掛載定義所在的子模組可直接指向 Ring 0，而非 Ring 2 的傘狀模組。
mount core.collections.list.List;
mount core.base.maybe.Maybe;
mount core.base.result.Result;

public fn first_positive(values: &List<Int>) -> Maybe<Int> {
    let mut i = 0;
    while i < values.len() {
        if values[i] > 0 {
            return Maybe.Some(values[i]);
        }
        i += 1;
    }
    Maybe.None
}
```

---

## 快速開始 {#quick-start}

在單一可執行指令碼中結合來自預編譯 `core/` 封存檔的 Ring 0 原語（`core.base`、`core.collections.list`、`core.text.text`）（Ring 1 容納 `platform` 層——`sys`、`mem`、`target`、`sync.atomic`、`intrinsics.lowlevel`、`simd`、`net.addr`、`base.env`——而 Ring 2 提供 `core.collections` 與 `core.text` 傘狀模組）：

```verum
/// Ring 0 (`core.base`, `core.collections.list`, `core.text.text`) working together in one script.
mount core.collections.list.List;

fn join_csv(items: &List<Text>) -> Text {
    let mut out = Text.new();
    let mut i = 0;
    while i < items.len() {
        if i > 0 { out.push_str(","); }
        out.push_str(&items[i]);
        i = i + 1;
    }
    out
}

fn main() {
    let rings: List<Text> = ["base", "collections", "text"];
    let csv = join_csv(&rings);
    assert_eq(csv, "base,collections,text");
    print(f"stdlib-rings csv = {csv}");
}
```

## 1. 為何採用單一分層的 `core/` 程式庫 {#single-layered-core}

### 心智模型 {#mental-model}

Verum 不像某些語言將標準程式庫拆分為獨立的 `core`、`alloc` 與 `std` crate——那樣會迫使相同的協定與配接器跨越 crate 邊界重複實作——而是將整個程式庫組織為**單一統一的 `core/` cog**，並編譯成 `runtime.vbca`。針對特定目標的權能子集會在編譯期透過 `@cfg(runtime = ...)` 設定檔選取，而非切換不同的程式庫 crate。

### 執行期設定檔（`@cfg(runtime = ...)`） {#runtime-profiles-cfg-runtime}

| 設定檔 | `@cfg` 選擇器 | 執行期組態（`core.runtime`） | 能力與目標使用情境 |
|---|---|---|---|
| Full | `@cfg(runtime = "full")` | `FullRuntime` | 工作竊取（work-stealing）非同步執行器、CBGR（基於權能與世代的參考）堆積配置器、作業系統執行緒、原生 I/O 驅動程式（`io_uring` / `kqueue` / `IOCP`） |
| Single-thread | `@cfg(runtime = "single_thread")` | `SingleThreadRuntime` | 適用於 WASM 與受限環境的單執行緒非同步事件迴圈 |
| No-async | `@cfg(runtime = "no_async")` | `SyncRuntime` | 不含非同步排程器的同步阻塞 I/O 與執行緒 |
| No-heap | `@cfg(runtime = "no_heap")` | `EmbeddedRuntime` | 不含動態堆積的堆疊、Arena 與固定池配置器（`core.runtime.stack_alloc`） |
| Embedded | `@cfg(runtime = "embedded")` | `EmbeddedRuntime` + `core.sys.embedded` + `core.sys.no_runtime` | 適用於微控制器的極簡核心內建函式、靜態環狀緩衝區與裸機 panic 處理常式 |
| No-runtime | `@cfg(runtime = "none")`（亦即 `no_runtime` 模式） | `core.sys.no_runtime` | 零執行期啟動開銷的同步虛設實作（`block_on`、`spawn_sync`、`SyncChannel<T>`、`NoOpMutex<T>`） |

在預設的封存檔預編譯期間，`crates/verum_compiler/src/module_utils.rs` 會排除受限於精簡執行期的檔案子模組（`DEFAULT_EXCLUDED_RUNTIMES = ["embedded", "none"]`——具體而言即 `core/sys/embedded.vr` 與 `core/sys/no_runtime.vr`），確保精簡執行期的虛設實作永遠不會與 `runtime.vbca` 中的完整執行期型別發生衝突。目標作業系統與目標架構的閘門（`@cfg(target_os = ...)`、`@cfg(target_arch = ...)`）則保留在模組圖中，使跨目標編譯始終能看見所有平台宣告。

### 精選前導模組（Prelude）紀律 {#curated-prelude-discipline}

`core/mod.vr` 對 `core.prelude` 實施嚴格的納入法則：**只有當語言文法、型別檢查器或 `@derive` 要求某個名稱必須在所有作用域中都可見時，該名稱才會進入 prelude**。

- prelude 會明確重新匯出精選的 `base` 子模組（`maybe`、`result`、`ordering`、`protocols`、`ops`、`error`、核心 `iterator` 協定與範圍建構子、`panic`、`memory`、`cell`、`primitives`、`coercion`）、`Text`、供編譯器使用的除錯格式化器（`text.format.{format_debug, format_debug_text}`），以及直接從其 Ring `0` 定義子模組（`collections.{list,map,set}`）掛載的 `List`、`Map`、`Set`。
- 領域公用程式、同步原語、數學函式以及標準 `context` 服務（`Database`、`Logger`、`Clock`、`FileSystem`）絕不會被隱式環境匯出——程式碼必須明確掛載它們，以恪守 Verum 的明確相依性原則。

---

## 2. 九環相依性法則（`core/rings.toml`） {#nine-ring-dependency-law}

`core/` 的分層架構以資料形式宣告於 `core/rings.toml`。環級採用數值索引——包含小數索引（`0.5`、`1.5`、`5.5`）——因為相依性法則僅比較數值順序（`ring(src) < ring(dst)`）。插入一個中介的語意邊界只需新增一個 TOML 區段，無須重新編排現有環級編號。

```mermaid
flowchart BT
    R0["Ring 0 · primitive（內聚）<br/>base, types, intrinsics, collections.{list,map,set,slice}, text.{text,char,binary64}"]
    R05["Ring 0.5 · contract<br/>context.random, base.serde"]
    R1["Ring 1 · platform（內聚）<br/>sys, mem, target, sync.atomic, intrinsics.lowlevel, simd, net.addr, base.env"]
    R15["Ring 1.5 · byte-primitive<br/>hash, mac, random, subtle, security.{ecc,cipher,aead,kdf.hkdf,kdf.pbkdf2}"]
    R2["Ring 2 · data<br/>collections, text, encoding, math, simd.bytes, logic, io, time, sync, net.url, sys.interrupt, configuration, id, ..."]
    R3["Ring 3 · runtime<br/>async, concurrency, runtime, context, control, tracing, metrics, signal, sys.signal, cache, action, eval, ..."]
    R4["Ring 4 · language-services<br/>meta, cog, proof, verify, archive, script, diagnostics"]
    R5["Ring 5 · domain<br/>database, net, security, term, shell, cli, mesh, storage, redis, protobuf, search, compress, money, ..."]
    R55["Ring 5.5 · integration-client<br/>security.{sigstore,tuf,oidc,secrets,transparency_log,spiffe.workload_api,x509.{crl,ocsp,verifier}}, mesh.{xds.client,k8s}"]

    R05 --> R0
    R1 --> R05
    R15 --> R1
    R2 --> R15
    R3 --> R2
    R4 --> R3
    R5 --> R4
    R55 --> R5
```

### 完整環級名冊 {#complete-ring-roster}

以下列出 `core/rings.toml` 中宣告的每個標準程式庫模組與子模組覆寫：

| 環級 | 名稱 | 內聚 | 宣告模組（`core/rings.toml`） | 架構職責 |
|---|---|---|---|---|
| `0` | `primitive` | 是（`inherited_budget = 40`） | `base`, `types`, `intrinsics`, `collections.list`, `collections.map`, `collections.set`, `collections.slice`, `text.text`, `text.char`, `text.binary64` | 由文法、型別檢查器、`@derive` 與 prelude 所指名的語言基礎詞彙 |
| `0.5` | `contract` | 否 | `context.random`, `base.serde` | 僅相依於 Ring `0` 的純粹協定與 `context` 合約，不含平台或 I/O 實作 |
| `1` | `platform` | 是 | `sys`, `mem`, `target`, `sync.atomic`, `intrinsics.lowlevel`, `simd`, `net.addr`, `base.env` | 硬體、目標中繼資料、SIMD 基元、系統呼叫、CBGR 配置器、記憶體順序、處理程序環境與位址值邊界 |
| `1.5` | `byte-primitive` | 否 | `hash`, `mac`, `random`, `subtle`, `security.ecc`, `security.kdf.hkdf`, `security.kdf.pbkdf2`, `security.cipher`, `security.aead` | 位元組上的純粹運算：雜湊摘要、金鑰 MAC、亂數熵、常數時間運算、橢圓曲線、KDF、對稱加密器與 AEAD |
| `2` | `data` | 否 | `collections`, `text`, `encoding`, `math`, `simd.bytes`, `logic`, `io`, `time`, `sync`, `net.url`, `sys.interrupt`, `configuration`, `math.frameworks.msfs.key_symbols`, `id`, `base.semver`, `base.semver_constraint`, `base.glob`, `base.string_distance`, `base.data`, `base.log`, `base.retry`, `base.coinductive` | 容器、格式化、序列化、代數數學、位元組層級 SIMD 輔助函式、URL 解析、中斷輔助函式、同步 I/O、掛鐘/單調時鐘、鎖定機制與數值演算法 |
| `3` | `runtime` | 否 | `async`, `concurrency`, `runtime`, `context`, `control`, `tracing`, `metrics`, `signal`, `sys.signal`, `cache`, `action`, `eval`, `math.distributed`, `math.random_vec`, `math.stack_model`, `theory_interop.coord`, `runtime.thread`, `runtime.pool` | 執行服務：非同步執行器、任務、通道、結構化監管、DI 上下文作用域、訊號監視、可觀測性與執行期支援的數學模組 |
| `4` | `language-services` | 否 | `meta`, `cog`, `proof`, `verify`, `archive`, `script`, `diagnostics` | 編譯期超編程、套件清單/簽章、證明核心橋接、驗證 API、內嵌指令碼與診斷 |
| `5` | `domain` | 否 | `database`, `net`, `security`, `term`, `shell`, `cli`, `mesh`, `storage`, `math.frameworks`, `math.foundations`, `cache.adapters`, `redis`, `protobuf`, `search`, `compress`, `money`, `architecture`, `theory_interop` | 完整應用子系統：SQLite/Postgres/MySQL 用戶端、HTTP/TLS/QUIC 網路、X.509/原則安全性、TUI、CLI/Shell DSL、配接器 |
| `5.5` | `integration-client` | 否 | `security.spiffe.workload_api`, `security.x509.crl_client`, `security.x509.ocsp_client`, `security.x509.verifier`, `security.sigstore`, `security.tuf`, `security.oidc`, `security.transparency_log`, `security.secrets`, `mesh.xds.client`, `mesh.k8s` | 嚴格位於 `net`（Ring `5`）之上的網路呼叫整合用戶端 |

:::tip{title="配置依循保證，而非主題"}
目錄名稱反映面向使用者的主題，而環級配置則反映**相依性保證**。例如，`security.cipher`、`security.aead`、`security.ecc` 與 `security.kdf.{hkdf,pbkdf2}` 因為屬於密碼學演算法而放在 `core/security/` 下，但卻位於 Ring `1.5`，好讓 `net`（Ring `5`）中的 TLS 與 QUIC 能夠加密封包而不致產生 `net <-> security` 循環。反之，`security.x509.crl_client` 與 `ocsp_client` 會執行 HTTP 來回請求，因此位於 `net` 之上的 Ring `5.5`，而離線憑證解析則維持在 Ring `5`。
:::

---

## 3. 內聚環、`inherited_budget` 與宣告例外 {#cohesive-rings-and-enforcement}

### CI 中的機械式強制檢查 {#mechanical-enforcement-in-ci}

`scripts/ci/check_core_rings.py`（透過 `make check-rings` 呼叫）會解析 `core/**/*.vr` 中的每一條 `mount` 陳述式，並強制執行四項不變量：

```bash
# 強制執行環級法則（任何未配置模組、向上相依邊、循環或超出預算皆回傳非零結束碼）
python3 scripts/ci/check_core_rings.py

# 印出完整的跨模組相依性普查表
python3 scripts/ci/check_core_rings.py --census
```

1. **完整性（Completeness）**：`core/` 下的每一個 `.vr` 檔案都必須透過 `core/rings.toml` 中的最長宣告前綴解析至一個環。新增頂層模組卻未指派其環級將導致閘門失敗。
2. **禁止向上相依邊（Upward-edge prohibition）**：任何從環 `rs` 指向環 `rd` 且滿足 `rd > rs` 的 `mount` 都會失敗，除非該邊明確列於 `[exceptions]` 之下。
3. **同環內無循環性（Intra-ring acyclicity）**：*同一*環內兩個不同模組之間的邊（`text -> collections`、`io -> time`）屬於合法的橫向結構，但非內聚環內兩個獨立配置單元之間的任何循環都會導致閘門失敗。
4. **完整掛載可見性（Full mount visibility）**：
   - **根掛載（`mount core.*;` / `mount core.{...};`）** 會被展開為 `core/mod.vr` 所重新匯出的確切定義子模組，防止根重新匯出將向上相依邊偷渡進數百個檔案中。
   - **相對 `super.` 掛載**會依據檔案系統解析，確保跨模組向上攀爬（例如 `mount super.super.mem.allocator.{...};`）與絕對掛載受到完全相同的檢查。
   - **區分大小寫的路徑比對**確保當符號名稱與檔案名稱僅在大小寫上有差異時（例如 `collections.List` 與 `collections/list.vr`），macOS 與 Linux 計算出完全一致的模組邊。

### 為何 Ring `0` 與 Ring `1` 屬於內聚環 {#why-ring-0-and-ring-1-are-cohesive}

只有當環內成員在數學或系統層面上必然彼此相依、且切斷循環會迫使程式碼人為重複時，該環才會設定 `cohesive = true`：

- **Ring `0`（`primitive`）**：`Maybe.ok_or` 會轉換為 `Result`，而 `Result.ok` 又轉回 `Maybe`；`base` 與 `intrinsics` 相互依賴；`base` 在核心簽章中使用 `List`、`Map`、`Set` 與 `Text`，而 `collections.list` 則依賴 `base.{coercion,memory,ordering}`。
- **Ring `1`（`platform`）**：`sync.atomic` 中的阻塞原子操作會呼叫 `sys.{linux,darwin,windows}.thread` 中的作業系統 futex 系統呼叫，而 `sys.windows.winsock2` 則需要 `AtomicInt` 來保護 Winsock 初始化；`intrinsics.lowlevel` 讀取 `sys.linux.auxv` 來探測 CPU 能力，而 `sys` 則建構於低階內建函式之上；`mem` 直接呼叫 `sys` 虛擬記憶體系統呼叫。

循環檢查*僅*跳過明確標記為 `cohesive = true` 的環。其餘所有環（`0.5`、`1.5`、`2`、`3`、`4`、`5`、`5.5`）都在其配置單元之間強制執行嚴格的 DAG 排序。

### 最長前綴解析與狹義子模組覆寫 {#longest-prefix-resolution-narrow-submodule-overrides}

檔案所屬的環係透過 `core/rings.toml` 中的**最長宣告前綴**來解析。這讓單一面向使用者的目錄能夠乾淨地跨越多個環：

- **降級覆寫**：`collections.{list,map,set,slice}` 與 `text.{text,char,binary64}` 降至 Ring `0`，而特化容器（`deque`、`btree`、`bloom`）與正規表示式/格式化則維持在 Ring `2`；`sync.atomic` 與 `net.addr` 降至 Ring `1`，而互斥鎖維持在 Ring `2`、DNS 解析（`net.resolve`）維持在 Ring `5`；`net.url` 降至 Ring `2`。
- **升級覆寫**：`base.serde` 升至 Ring `0.5`（Ring `0` 不使用的序列化協定）、`base.env` 升至 Ring `1`（作業系統環境查詢），`simd.bytes`、`sys.interrupt` 以及數值演算法（`base.semver`、`base.semver_constraint`、`base.glob`、`base.string_distance`、`base.data`、`base.log`、`base.retry`、`base.coinductive`）升至 Ring `2`，而 `sys.signal` 則與 `signal` 一同升至 Ring `3`。

由於前綴解析會將傘狀模組視為位於其自身的環級，Ring `0` 的檔案必須匯入定義所在的子模組（`mount core.collections.list.List;`），而非 Ring `2` 的傘狀模組（`mount core.collections.List;`），否則會引入向上相依性。

### Ring `0` 的 `inherited_budget` 棘輪機制 {#the-ring-0-inheritedbudget-ratchet}

最長前綴繼承意味著在 `core/base/` 或 `core/intrinsics/` 內建立的新檔案，若未給予明確覆寫，就會默默進入 Ring `0`。為了在不要求為每個基礎檔案撰寫樣板條目的情況下防止地基膨脹，`[ring.0]` 宣告了：

```toml
[ring.0]
name = "primitive"
cohesive = true
inherited_budget = 40
```

`check_core_rings.py` 會統計每一個僅因繼承父前綴而落入 Ring `0` 的模組（排除明確列於 `ring.0.modules` 中的條目）。該計數可以自由下降（且檢查器會提示調降預算以鎖定縮減成果）；一旦超過 `inherited_budget` 就會導致 CI 失敗，要求開發者要嘛將新檔案置於其真實環級，要嘛在 `core/rings.toml` 中為增加預算提出正當理由。

### 宣告例外（`[exceptions]`） {#declared-exceptions-exceptions}

當將一條邊往任一方向移動都會使架構惡化時，`core/rings.toml` 允許在 `[exceptions]` 下放置一個狹義界定的條目。每一條例外都會在**每次檢查器執行時醒目印出**（絕不隱藏），且必須記錄為何替代方案更差，以及未來何種架構變更會將其退役：

| 宣告例外 | 原因 | 退役路徑 |
|---|---|---|
| `base.memory -> mem` | Ring `0` 的 CBGR 參考檢查需要 `AllocationHeader`、`HEADER_SIZE` 與 `cbgr_alloc`/`cbgr_dealloc`，而 `mem` 相依於 Ring `1` 中的作業系統 `mmap` 系統呼叫。 | 將不含系統呼叫的 `mem/header.vr` 拆入 Ring `0`，並直接透過 CBGR 內建函式繫結配置（或將純粹的參考驗證與執行配置的輔助函式分離）。 |
| `random.deterministic -> math.constants` | Ring `1.5` 中的 Box-Muller 常態取樣需要 `PI`；提升 `random.deterministic` 會破壞 Ring `2` 的 `math.{tensor,simple}`，而僅為單一消費者降低 `math.constants` 則會擴張 Ring `1`。 | 若未來將 Ring `1.5` 限縮為僅提供均勻 PRNG，則抽離超越函式取樣器或提供自足的常數。 |
| `random.deterministic -> math.elementary` | 超越分佈（`normal_01`、`exponential`、`gamma`）需要純量 `sqrt`、`log`、`cos`、`sin`、`exp`、`abs` 與 `floor`。 | 與上述 `math.constants` 配對處理。 |

---

## 4. 預編譯封存檔（`.vbca` v1.2）與中繼資料（`VRMETA2` v51） {#precompiled-archive-and-metadata}

若在每次執行 `verum check` 或 `verum build` 時都從原始碼編譯 `core/` 的全部 53 個頂層模組，將帶來令人卻步的冷啟動延遲。取而代之的是，Verum 在工具鏈建置時期透過獨立的 `verum_stdlib_precompiler` 執行檔（`crates/verum_stdlib_precompiler/src/main.rs`）預先編譯一次 `core/`，並將經驗證的產出直接內嵌至編譯器執行檔中。

### 建置管線與嚴格發布原則 {#build-pipeline-strict-publication-policy}

`verum_stdlib_precompiler` 刻意不攜帶任何內嵌封存檔（以打破自我啟動的雞生蛋問題）。`precompile_stdlib`（`crates/verum_compiler/src/precompile.rs`）會在 `verum_common::memory_budget::BudgetedAllocator` 控管下的普通作業系統工作執行緒堆疊上執行五個原子階段：

1. **原始碼快照與請求驗證**：將 `core/` 快照至隔離的暫存目錄，使並行工作區編輯不致損壞此次烘焙（bake）。
2. **啟動期 VBC（Verum 位元組碼）編譯**：對全部 53 個頂層模組（外加內聯 `prelude`）執行 `CompilationPipeline::compile_core`，並可選用依編譯器摘要、目標、驗證模式與模組 AST 為鍵值的持久性 `.vbcm` 逐模組快取。任何編譯錯誤都會中止發布（`!result.errors.is_empty()` 即令烘焙失敗）。
3. **封存檔回讀與附屬檔產生**：回讀並驗證暫存的 `runtime.vbca`，接著產生 `runtime.core_metadata`（`VRMETA2\0` v51）與 `runtime.symbol_graph`（用於快速延遲封存檔查詢的預掃描函式/符號索引）。
4. **收據簽署與原子發布**：在烘焙收據中記錄 BLAKE3 內容摘要，將所有暫存產出原子性地重新命名就位，並依據收據驗證已發布的封存檔。
5. **編譯器內嵌**：`crates/verum_compiler/build.rs` 將 `runtime.vbca`、`runtime.core_metadata` 與 `runtime.symbol_graph` 內嵌至 `verum` 執行檔的唯讀資料區段（`.rodata`）。

### 二進位格式配置：`runtime.vbca`（VBCA v1.2）與 `runtime.core_metadata`（`VRMETA2\0` v51） {#wire-layout-runtime-vbca-vbca-v1-2-runtime-coremetadata-vrmeta2-0-v51}

```text
┌─────────────────────────────────────────────────────────────────────────┐
│ runtime.vbca — VBC Archive v1.2 (crates/verum_vbc/src/archive.rs)       │
├─────────────────────────────────────────────────────────────────────────┤
│ HEADER (32 bytes)                                                       │
│   magic: "VBCA" (4B) | version: 1.2 (2B+2B) | flags: ArchiveFlags (4B)  │
│   module_count (4B)  | index_offset (8B)    | index_size (8B)           │
├─────────────────────────────────────────────────────────────────────────┤
│ MODULE FRAMES & COMPACT SHARED PAGES (ArchiveFlags::SHARED_BASE)        │
│   FRAME    (tag 0): independent zstd-compressed base VbcModule          │
│   PAGE     (tag 1): anchor_id + row table + zstd patches + BLAKE3 (32B) │
│                     (VBCA 1.2 adds reversible 8-byte delta predictor)   │
│   FOLLOWER (tag 2): 4-byte owner page index (non-recursive)             │
├─────────────────────────────────────────────────────────────────────────┤
│ INDEX (at index_offset)                                                 │
│   Per module: name, data_offset, data_size, content_hash, dep indices   │
└─────────────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────────────┐
│ runtime.core_metadata — VRMETA2\0 v51 (core_metadata_index.rs)          │
├─────────────────────────────────────────────────────────────────────────┤
│ HEADER (64 bytes, zero-copy in .rodata)                                 │
│   magic: "VRMETA2\0" (8B) | version: 51 (4B LE) | flags: 0 (4B)         │
│   content_hash: [u8; 32] (O(1) readable without decoding)               │
│   dir_offset (8B) | dir_comp_len (4B) | dir_uncomp_len (4B)             │
├─────────────────────────────────────────────────────────────────────────┤
│ COMPACT DIRECTORY (zstd-compressed MetadataDirectory, decoded < 2 ms)   │
│   Shard TOC (offset, lengths, BLAKE3 digest) + type/protocol/fn indices │
│   + coercion markers + variant ctors + public consts + context decls    │
├─────────────────────────────────────────────────────────────────────────┤
│ PER-MODULE SHARDS (contiguous zstd ModuleMetadataShard frames)          │
│   Verified by BLAKE3, bounded-decompressed, cached lock-free (OnceLock) │
└─────────────────────────────────────────────────────────────────────────┘
```

兩種格式的關鍵效能特性如下：

- **VBCA v1.2 共用分頁（`crates/verum_vbc/src/archive/compact.rs`）**：多個序列化後的標準程式庫模組會共用大段的常數池、型別描述子以及相關的 `(FunctionId, StringId)` 表格。`PAGE` 訊框會從單一正常 `FRAME` 錨點借用未變更的位元組範圍（參考絕不遞迴），透過尾隨的 32 位元組 BLAKE3 分頁指紋驗證完整性，並在長段相關聯的字面值序列上套用可逆的 8 位元組步距差量預測器（delta predictor），無需解析 VBC 表格。每個封存檔配備一個執行緒安全的 `PageCache`，快取解碼後的基底與分頁，確保走訪封存檔時絕不重複解壓縮同一分頁。
- **隨需載入的 `VRMETA2\0` schema v51（`crates/verum_types/src/core_metadata_index.rs`、`crates/verum_compiler/src/embedded_stdlib_metadata.rs`）**：啟動時會從 `.rodata` 以零複製方式開啟內嵌附屬檔，以常數時間讀取 32 位元組的 `content_hash`，並**僅**解碼 `MetadataDirectory`（低於 2 毫秒預算，不具象化任何模組分片）。型別檢查則會隨需解碼個別的 `ModuleMetadataShard` 訊框——驗證每個分片的 BLAKE3 摘要並限制 zstd 輸出上限（分片上限 32 MiB，目錄上限 16 MiB）——從而消除每次呼叫編譯器時重複解析 `core/` 的開銷。

---

## 5. 平台與執行期子樹邊界 {#platform-and-runtime-boundaries}

特定平台的作業系統介面、特定架構的 `@llvm_only` 內建函式，以及精簡執行期的虛設實作皆隔離在明確的 `@cfg` 模組閘門後方，使可攜的上層環絕不洩漏特定作業系統的相依性：

| 子樹 | `@cfg` 閘門 | 邊界職責 |
|---|---|---|
| `core.signal` | `@cfg(any(target_os = "linux", target_os = "macos"))` | 由 `core.sys.{linux,darwin}.signal_watch` 支援、歸屬於處理程序的非同步訊號監視 |
| `core.sys.linux` | `@cfg(target_os = "linux")` | 直接的 `syscall` / `svc #0` 核心 ABI、`io_uring`、`epoll`、`inotify`、`auxv`、futex |
| `core.sys.darwin` | `@cfg(target_os = "macos")` | 受支援的 `libSystem.B.dylib` ABI、`kqueue`、Darwin `errno`、Mach / `ulock` 執行緒 |
| `core.sys.windows` | `@cfg(target_os = "windows")` | `kernel32.dll` + `ntdll.dll` + Winsock2、IOCP、Windows 同步原語 |
| `core.sys.embedded` | `@cfg(runtime = "embedded")` | 裸機堆疊配置器、靜態環狀緩衝區、abort/halt panic 處理常式 |
| `core.sys.no_runtime` | `@cfg(runtime = "none")` 與 `@cfg(runtime = "embedded")` | 零執行期同步虛設實作（`block_on`、`spawn_sync`、`SyncChannel<T>`、`NoOpMutex<T>`） |
| `core.intrinsics.lowlevel.x86_64` | `@cfg(target_arch = "x86_64")` | SSE / AVX / AVX-512、CPUID、MSR、連接埠 I/O、特權暫存器（`@llvm_only`） |
| `core.intrinsics.lowlevel.aarch64` | `@cfg(target_arch = "aarch64")` | NEON / SVE、系統暫存器、記憶體屏障、快取操作（`@llvm_only`） |
| `core.term.raw.termios` | `@cfg(any(target_os = "linux", target_os = "macos"))` | POSIX `termios` 原始終端機模式（Darwin LP64 為 `[Byte; 72]` / Linux `TCGETS` 為 `[Byte; 36]`） |
| `core.term.raw.wincon` | `@cfg(target_os = "windows")` | Windows Console API 輸入/輸出模式與控制代碼等待 |
| `core.runtime.task_queue` | `@cfg(any(runtime = "full", runtime = "single_thread"))` | 非同步執行器的共用工作竊取 / 本機任務佇列 |

可攜式外觀介面（facade）直接位於這些受閘門保護的子樹之上，讓呼叫端能透過單一統一 API 選取硬體或作業系統能力：

```verum
// core/intrinsics/lowlevel/mod.vr 與 core/term/raw/mod.vr 使用的模式：
// 平台子樹受 @cfg 閘門保護，而可攜式進入點則乾淨地分派。
@cfg(target_arch = "x86_64")
public module x86_64;

@cfg(target_arch = "aarch64")
public module aarch64;

public fn preferred_simd_bits() -> Int {
    @cfg(target_arch = "x86_64") {
        return 256;
    }
    128
}
```

請注意，`core.runtime.stack_alloc`（堆疊、Arena 與固定池配置器）刻意**不受** `@cfg` 閘門限制：其固定緩衝區配置器不帶有任何作業系統相依性，在 `full` 執行期設定檔下的決定性延遲作用域中，以及在 `no_heap` 與 `embedded` 目標上皆可同樣順暢使用。

---

## 延伸閱讀 {#see-also}

- [標準程式庫概觀](/zh-tw/docs/stdlib/overview) — 面向使用者的模組目錄、語意型別速查表與命名慣例。
- [標準程式庫模組狀態慣例](/zh-tw/docs/stdlib/status-convention) — 一致性標籤（`complete`、`stable`、`partial`、`regression-only`、`undocumented`、`unverified`）與稽核證據規則。
- [內建函式、值複製與 ABI 合約](/zh-tw/docs/architecture/intrinsic-and-abi-contracts) — VBC 內建函式分派、回傳參考、值複製、FFI 位元組緩衝區與目標三元組降階。
- [無 libc 架構](/zh-tw/docs/architecture/no-libc-architecture) — 嚴格的產出 AOT 平台邊界與產物檢查。
- [VBC 位元組碼](/zh-tw/docs/architecture/vbc-bytecode) — VBC 操作碼家族與指令編碼。
- [模組系統](/zh-tw/docs/architecture/module-system) — `mount` 解析、可見性修飾詞與 cog 結構。
