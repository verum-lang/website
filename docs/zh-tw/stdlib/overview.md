---
sidebar_position: 1
title: "標準程式庫總覽"
description: "一個連貫一致的 Verum 標準程式庫——以 9 層環狀相依階層組織的 53 個核心模組、快速任務索引、語意型別與執行期可用性。"
locale: "zh-tw"
canonicalId: "stdlib/overview"
canonicalSha256: "314c0b33537e9c15"
slug: "/zh-tw/docs/stdlib/overview"
---

# 標準程式庫總覽 {#standard-library-overview}

Verum 提供**單一**的標準程式庫——**`core`**——以 Verum 撰寫並編譯為內嵌的預編譯 VBC（Verum 位元組碼）封存檔（`runtime.vbca`）。這裡**沒有 `core` 與 `std` 的劃分**：基礎詞彙（`Maybe`、`Result`、`List`、`Text`）、直接作業系統介面、結構化並行、網路、資料庫、密碼學、純 Verum 數學運算（取代 libc 的 `libm`），以及驗證原語，全數都位於 `core/` 之下。

Verum 並非依配置器邊界拆分子程式庫，而是透過 `@cfg(runtime = "...")` 設定檔（`full`、`single_thread`、`no_async`、`no_heap`、`embedded` 與 `no_runtime`（`"none"`））來組織各項能力，並根據 `mount` 圖中的可達性，從 `runtime.vbca` 延遲載入模組。

## 快速開始 {#quick-start}

```verum
mount core.time.Duration;

fn main() {
    // 語言詞彙（Maybe、Result、List、Map、Set、Text、Heap、assert）
    // 會透過 core.prelude 自動提供；`print` 為編譯器內建函式。
    let mut tags: List<Text> = List.new();
    tags.push("systems".clone());
    tags.push("verified".clone());

    let budget = Duration.from_millis(25);
    print(f"Loaded {tags.len()} tags (budget: {budget.as_millis()} ms)");
}
```

## 我想要…——快速任務索引 {#i-want-to-quick-task-index}

| 任務 | 從這裡開始 |
| --- | --- |
| 使用 `Maybe`、`Result`、`Iterator`、`Heap`、`Shared`、`Cow`、`Cell`、重試、語意化版本（semver）或 glob 模式 | [`core.base`](/zh-tw/docs/stdlib/base) |
| 操作 `List`、`Map`、`Set`、`Deque`、`BTreeMap`、`BinaryHeap`、LRU 快取或圖結構 | [`core.collections`](/zh-tw/docs/stdlib/collections) |
| 處理 UTF-8 `Text`、格式化、正規表示式或精確的 `Decimal` / `BigInt` 數值 | [`core.text`](/zh-tw/docs/stdlib/text)、[`core.text.numeric.decimal`](/zh-tw/docs/stdlib/decimal) |
| 讀寫檔案、操作路徑、使用標準輸出入（stdio）或建立子行程 | [`core.io`](/zh-tw/docs/stdlib/io) |
| 量測 `Duration`、單調時鐘 `Instant` 或掛鐘時間 `SystemTime` | [`core.time`](/zh-tw/docs/stdlib/time) |
| 撰寫結構化並行（`Future`、任務、nursery、通道、`select`、計時器、產生器） | [`core.async`](/zh-tw/docs/stdlib/async) |
| 同步執行緒（`Atomic*`、`Mutex`、`RwLock`、`Once`、`Barrier`、`WaitGroup`） | [`core.sync`](/zh-tw/docs/stdlib/sync) |
| 設定執行器、執行緒池、堆疊/區域（arena）配置器或 OTP 監督樹 | [`core.runtime`](/zh-tw/docs/stdlib/runtime) |
| 注入執行期服務（`context`、`provide`、`using [...]`、作用域、提供者） | [`core.context`](/zh-tw/docs/stdlib/context) |
| 建構 HTTP/1.1、HTTP/2、HTTP/3、TLS、WebSocket 或 REST 伺服器（Weft） | [`core.net`](/zh-tw/docs/stdlib/net)、[`core.net.weft`](/zh-tw/docs/stdlib/net/weft/overview)、[`core.net.http2`](/zh-tw/docs/stdlib/http2)、[`QUIC 與 HTTP/3`](/zh-tw/docs/stdlib/quic-http3) |
| 解析 JSON、CBOR、MessagePack、Base64、Hex、DER、PEM、Protobuf 或 TOML/YAML/INI 設定 | [`core.encoding`](/zh-tw/docs/stdlib/encoding)、[`core.configuration`](/zh-tw/docs/stdlib/configuration)、[`core.protobuf`](/zh-tw/docs/stdlib/protobuf) |
| 使用仿射交易查詢 SQLite（純 Verum 引擎）、PostgreSQL 或 MySQL | [`core.database`](/zh-tw/docs/stdlib/database)、[`postgres`](/zh-tw/docs/stdlib/database-postgres)、[`mysql`](/zh-tw/docs/stdlib/database-mysql) |
| 連線至 Redis、相容 S3 的物件儲存、快取或 MeiliSearch | [`core.redis`](/zh-tw/docs/stdlib/redis)、[`core.storage`](/zh-tw/docs/stdlib/storage)、[`core.cache`](/zh-tw/docs/stdlib/cache)、[`core.search`](/zh-tw/docs/stdlib/search) |
| 壓縮資料（`gzip`、`zstd`、`brotli`、`lz4`）或讀寫 `tar` / `zip` 封存檔 | [`core.compress`](/zh-tw/docs/stdlib/compress)、[`core.archive`](/zh-tw/docs/stdlib/archive) |
| 計算雜湊、MAC、安全/決定性隨機值或常數時間比較 | [`core.hash`](/zh-tw/docs/stdlib/hash)、[`core.mac`](/zh-tw/docs/stdlib/mac)、[`core.random`](/zh-tw/docs/stdlib/random)、[`core.subtle`](/zh-tw/docs/stdlib/subtle) |
| 加密、簽章（Ed25519/RSA）、驗證 X.509/JWT/OIDC/TUF/Sigstore 或擷取密鑰 | [`core.security`](/zh-tw/docs/stdlib/security)、[`安全性總覽`](/zh-tw/docs/stdlib/security/overview) |
| 建構 CLI 工具、Shell 管線（`sh#"..."`）或互動式終端機介面（TUI） | [`core.cli`](/zh-tw/docs/stdlib/cli)、[`core.shell`](/zh-tw/docs/stdlib/shell)、[`core.term`](/zh-tw/docs/stdlib/term) |
| 發出 OpenTelemetry 追蹤、Prometheus 指標、處理 Unix 訊號或檢視 panic 傾印 | [`core.tracing`](/zh-tw/docs/stdlib/tracing)、[`core.metrics`](/zh-tw/docs/stdlib/metrics)、[`core.signal`](/zh-tw/docs/stdlib/signal)、[`core.diagnostics`](/zh-tw/docs/stdlib/diagnostics) |
| 計算線性代數、自動微分、張量、可攜式 SIMD 或精確的 ISO 4217 貨幣運算 | [`core.math`](/zh-tw/docs/stdlib/math)、[`core.simd`](/zh-tw/docs/stdlib/simd)、[`core.money`](/zh-tw/docs/stdlib/money) |
| 產生 UUID/ULID/NanoID/Snowflake ID、內嵌 Verum 指令碼或檢視 `.vbca` cog | [`core.id`](/zh-tw/docs/stdlib/id)、[`core.script`](/zh-tw/docs/stdlib/script)、[`core.cog`](/zh-tw/docs/stdlib/cog) |
| 撰寫編譯期超程式、形式證明、驗證 API 或 ATS-V 檢查 | [`core.meta`](/zh-tw/docs/stdlib/meta)、[`core.proof`](/zh-tw/docs/stdlib/proof)、[`core.verify`](/zh-tw/docs/stdlib/verify)、[`core.architecture`](/zh-tw/docs/stdlib/architecture) |

## 頂層模組 {#top-level-modules}

`core/` 公開了 **53 個頂層模組**（51 個模組目錄加上 `core/diagnostics.vr` 與 `core/signal.vr`），依領域分組為以下 12 類。

### 1. 核心詞彙與記憶體 {#1-core-vocabulary-memory}

| 模組 | 用途 |
| --- | --- |
| [`core.base`](/zh-tw/docs/stdlib/base) | `Maybe`、`Result`、`Ordering`、`Iterator`、運算子與權能協定、`Heap`、`Shared`、`Cow`、`Cell`/`RefCell`、`panic`/`assert`、`env`、`serde`、`semver`、`glob`、`retry` |
| [`core.collections`](/zh-tw/docs/stdlib/collections) | `List`、`Map`、`Set`、`Deque`、`BTreeMap`、`BTreeSet`、`BinaryHeap`、`LruCache`、`BloomFilter`、`Graph` |
| [`core.text`](/zh-tw/docs/stdlib/text) | UTF-8 `Text`、`Char`、`TextBuilder`、格式化、純 Verum `Regex`、標記字面值、大小寫摺疊、精確數值（[`Decimal`](/zh-tw/docs/stdlib/decimal)、`BigInt`、`BigDecimal`、`Rational`、`modular`） |
| [`core.mem`](/zh-tw/docs/stdlib/mem) | CBGR（基於權能與世代的參考）配置器、32 位元組 `AllocationHeader`、`ThinRef`/`FatRef`、權能、世代（epoch）、危害指標、區域（arena） |
| [`core.intrinsics`](/zh-tw/docs/stdlib/intrinsics) | 編譯器內建函式：算術、位元運算、浮點數、記憶體、原子操作、SIMD、執行期，以及 `@llvm_only` 架構專屬低階操作 |

### 2. 系統、I/O 與時間 {#2-system-i-o-time}

| 模組 | 用途 |
| --- | --- |
| [`core.sys`](/zh-tw/docs/stdlib/sys) | V-LLSI 核心啟動：直接作業系統呼叫（Linux）、`libSystem`（macOS）、`kernel32`/`ntdll`（Windows）、`IOEngine`、MMIO、中斷、`embedded`/`no_runtime` |
| [`core.io`](/zh-tw/docs/stdlib/io) | `Read`/`Write`/`BufRead` 協定、`File`、`Path`、檔案系統操作、stdio、子行程 |
| [`core.time`](/zh-tw/docs/stdlib/time) | `Duration`、單調時鐘 `Instant`、掛鐘時間 `SystemTime` |
| [`core.signal`](/zh-tw/docs/stdlib/signal) | 非同步 Unix（`linux` / `macos`）訊號訂閱（`ctrl_c`、`terminate`、`signal_stream`、`SignalStream`） |

### 3. 並行、執行期與上下文 {#3-concurrency-runtime-contexts}

| 模組 | 用途 |
| --- | --- |
| [`core.sync`](/zh-tw/docs/stdlib/sync) | `Atomic*`、`Mutex`、`RwLock`、`Once`、`OnceLock`、`Condvar`、`Semaphore`、`Barrier`、`WaitGroup` |
| [`core.async`](/zh-tw/docs/stdlib/async) | `Future`、`Task`、結構化 nursery、通道、`select`、`join`、非同步區間/計時器、產生器、取消機制 |
| [`core.runtime`](/zh-tw/docs/stdlib/runtime) | 模組化執行期設定檔、工作竊取執行器、作業系統執行緒與執行緒池、`ExecutionEnv`、復原策略、OTP 監督樹、堆疊/區域（arena）配置器 |
| [`core.context`](/zh-tw/docs/stdlib/context) | 支援 `context`、`provide` 與 `using [...]` 的執行期相依注入：作用域、提供者、上下文錯誤、標準服務契約 |

### 4. 網路與服務網格 {#4-networking-service-mesh}

| 模組 | 用途 |
| --- | --- |
| [`core.net`](/zh-tw/docs/stdlib/net) | IP/CIDR 位址、DNS、TCP/UDP/Unix socket、TLS 1.3、HTTP/1.1、[HTTP/2](/zh-tw/docs/stdlib/http2)、[QUIC 與 HTTP/3](/zh-tw/docs/stdlib/quic-http3)、WebSocket、[代理伺服器](/zh-tw/docs/stdlib/proxy)、[Weft](/zh-tw/docs/stdlib/net/weft/overview) 伺服器架構 |
| [`core.mesh`](/zh-tw/docs/stdlib/mesh) | 無代理服務網格整合：Envoy xDS v3（ADS）用戶端與 Kubernetes Gateway API v1 用戶端/CRD |

### 5. 資料格式、壓縮與組態 {#5-data-formats-compression-configuration}

| 模組 | 用途 |
| --- | --- |
| [`core.encoding`](/zh-tw/docs/stdlib/encoding) | JSON（RFC 8259）、JSON Pointer、JCS、CBOR、MessagePack、Base64、Base32、Hex、PEM、DER、varint |
| [`core.protobuf`](/zh-tw/docs/stdlib/protobuf) | Protocol Buffers 線路格式編解碼器與串流讀取器 |
| [`core.compress`](/zh-tw/docs/stdlib/compress) | 跨 gzip、deflate、zlib、brotli、zstd 與 lz4 的統一 `Codec` |
| [`core.archive`](/zh-tw/docs/stdlib/archive) | 可與 `core.compress` 組合的容器格式（`tar`/USTAR/PAX、`zip`、`ar`、`cpio`） |
| [`core.configuration`](/zh-tw/docs/stdlib/configuration) | 橫跨 TOML、YAML、JSON、INI 與環境變數來源的通用 `ConfigValue` 樹狀結構，支援跨格式轉換與 `LossPolicy` |

### 6. 資料庫、快取與儲存 {#6-databases-caching-storage}

| 模組 | 用途 |
| --- | --- |
| [`core.database`](/zh-tw/docs/stdlib/database) | Spindle DB 用戶端架構：純 Verum SQLite 引擎、[PostgreSQL](/zh-tw/docs/stdlib/database-postgres) 與 [MySQL](/zh-tw/docs/stdlib/database-mysql) 轉接器，具備仿射 `Transaction`、線上備份、掛勾、BLOB I/O、`LISTEN/NOTIFY` 與 `COPY` |
| [`core.redis`](/zh-tw/docs/stdlib/redis) | RESP3 用戶端、具型別命令、發布/訂閱、串流、交易與 Lua 指令碼 |
| [`core.cache`](/zh-tw/docs/stdlib/cache) | 抽象 `CacheBackend` 協定，附帶記憶體、Redis 與多層轉接器 |
| [`core.storage`](/zh-tw/docs/stdlib/storage) | 抽象 `ObjectStore` 協定，附帶執行緒安全的 `MemoryObjectStore` 與相容 S3（SigV4）轉接器 |
| [`core.search`](/zh-tw/docs/stdlib/search) | 抽象 `SearchIndex` 協定，附帶分面查詢代數、執行緒安全的 `MemorySearchIndex` 與 Meilisearch 轉接器 |
| [`core.money`](/zh-tw/docs/stdlib/money) | ISO 4217 `Currency` 描述子、最小單位精確的 `Money` 算術與公平分攤 |

### 7. 密碼學、安全性與身分識別 {#7-cryptography-security-identity}

| 模組 | 用途 |
| --- | --- |
| [`core.hash`](/zh-tw/docs/stdlib/hash) | 依保證等級分組的摘要：`checksum`（CRC-32/32C）、`fast`（XXH64/MurmurHash3/FNV）、`crypto`（SHA-2、SHA-3/SHAKE、BLAKE3）、`legacy`（SHA-1） |
| [`core.mac`](/zh-tw/docs/stdlib/mac) | 金鑰化訊息鑑別：具備常數時間驗證的 HMAC-SHA-1/256/384/512 與 Poly1305 |
| [`core.random`](/zh-tw/docs/stdlib/random) | `secure`（平台 CSPRNG）與 `deterministic`（可重現 PRNG 與機率分布） |
| [`core.subtle`](/zh-tw/docs/stdlib/subtle) | 常數時間比較與抗最佳化清零 |
| [`core.id`](/zh-tw/docs/stdlib/id) | 唯一識別碼：UUID、ULID、NanoID、Snowflake |
| [`core.security`](/zh-tw/docs/stdlib/security) | 整合式安全套件（[總覽](/zh-tw/docs/stdlib/security/overview)）：KDF（HKDF、PBKDF2）、對稱加密（AES、ChaCha20）、AEAD（AES-GCM、ChaCha20-Poly1305）、ECC（Ed25519、X25519、P-256、ECVRF、BLS12-381）、RSA、HPKE、後量子密碼（ML-KEM、ML-DSA、SLH-DSA/SPHINCS+）、零知識證明（Halo2、STARK）、X.509/PKI、JWT/COSE/OTP/WebAuthn/OIDC、TUF/Sigstore/SLSA/透明日誌、SPIFFE 工作負載身分、密鑰管理員（Vault、AWS、GCP）、資訊流標籤、記憶體區域與執行期權能 |

### 8. 可觀測性與診斷 {#8-observability-diagnostics}

| 模組 | 用途 |
| --- | --- |
| [`core.tracing`](/zh-tw/docs/stdlib/tracing) | 相容 OpenTelemetry 的 `TraceId`/`SpanId`、`Span`、取樣器、處理器、匯出器與 W3C Trace Context 傳遞 |
| [`core.metrics`](/zh-tw/docs/stdlib/metrics) | 無鎖 `Counter`、`UpDownCounter`、`Gauge`、`Histogram`、有界基數 `Registry`、EWMA 計量器與 Prometheus 文字格式 |
| [`core.diagnostics`](/zh-tw/docs/stdlib/diagnostics) | 唯讀執行期內省總覽模組：`PanicReport`、`MemHeaderView`、`CallFrame`、CBGR 權能稽核環狀緩衝區（`CapEvent`）與非同步 `TaskInfo` |

### 9. CLI、Shell 與終端機介面 {#9-cli-shell-terminal-ui}

| 模組 | 用途 |
| --- | --- |
| [`core.cli`](/zh-tw/docs/stdlib/cli) | 宣告式 argv 解析、精化型別參數、`AppBuilder`、自適應說明、Shell 自動補全/線上手冊、`sysexits` 結束碼 |
| [`core.shell`](/zh-tw/docs/stdlib/shell) | `sh#"..."` 標記字面值、安全跳脫、具型別串流管線、Git 與 Docker 命令 DSL、受保護的訊號處理 |
| [`core.term`](/zh-tw/docs/stdlib/term) | 7 層 TUI 架構：原始 I/O（`termios`/`wincon`）、事件、樣式、儲存格繪製、版面引擎、元件、Elm 架構應用程式 |

### 10. 數學與向量運算 {#10-math-vector-compute}

| 模組 | 用途 |
| --- | --- |
| [`core.math`](/zh-tw/docs/stdlib/math) | 純 Verum 數學運算（取代 `libm`）、初等/特殊函式、線性代數、自動微分、ODE、最佳化、張量、神經網路、HoTT/立方型別論與形式化框架 |
| [`core.simd`](/zh-tw/docs/stdlib/simd) | 可攜式 SIMD 型別與操作：`Vec<T, N>`、`Mask<N>`、gather/scatter、規約（reduction）、重排（shuffle） |

### 11. 超程式設計、工具鏈與驗證 {#11-metaprogramming-tooling-verification}

| 模組 | 用途 |
| --- | --- |
| [`core.meta`](/zh-tw/docs/stdlib/meta) | 編譯期程式設計：`TokenStream`、AST 反射、`TypeInfo`、`BuildAssets`、`quote { ... }`、`@derive` |
| [`core.cog`](/zh-tw/docs/stdlib/cog) | 套件工具：具型別 `CogManifest`、`.vbca` 封存檔讀取器、Ed25519 簽章封裝、相依性解析器 |
| [`core.script`](/zh-tw/docs/stdlib/script) | 內嵌指令碼：在同行程內於 VBC 解譯器上編譯並執行 Verum 指令碼 |
| [`core.proof`](/zh-tw/docs/stdlib/proof) | 帶證明程式碼、核心橋接、反射協定與策略建構積木 |
| [`core.verify`](/zh-tw/docs/stdlib/verify) | 一級驗證 API：驗證層級、證明嘗試、憑證、同調性檢查 |
| [`core.architecture`](/zh-tw/docs/stdlib/architecture) | 架構型別系統（ATS-V）：`@arch_module` 詞彙（`Foundation`、`MsfsStratum`、`Lifecycle`）、標準型別、反模式目錄、MTAC |

### 12. 形式語意與型別論基礎 {#12-formal-semantics-type-theory-foundations}

| 模組 | 用途 |
| --- | --- |
| [`core.types`](/zh-tw/docs/stdlib/types) | 多型種類（kind）、量化型別論（QTT）與雙層型別論（2LTT） |
| [`core.logic`](/zh-tw/docs/stdlib/logic) | 模態（Kripke）、線性與分離邏輯核心 |
| [`core.concurrency`](/zh-tw/docs/stdlib/concurrency) | 具型別並行模型：π-演算行程與工作階段型別（session types） |
| [`core.control`](/zh-tw/docs/stdlib/control) | 定界接續（`shift` / `reset`） |
| [`core.eval`](/zh-tw/docs/stdlib/eval) | 按推值呼叫（CBPV）項代數 |
| [`core.action`](/zh-tw/docs/stdlib/action) | 行動/存在（Actic/Ontic）對偶：articulation、enactment、ε-原語、計算單子（monad）、ludics 設計、規範同調（gauge coherence） |
| [`core.theory_interop`](/zh-tw/docs/stdlib/theory-interop) | 理論登錄檔、Kan 擴展轉譯、下降同調性稽核與 JSON-RPC 交換協定 |

:::info{title="關於 core.prelude 與 core/target"}
- **`core.prelude`** 內聯定義於 `core/mod.vr` 之中，並會自動匯入每一個 Verum 模組（除非使用 `@no_implicit_prelude` 抑制）。它遵循嚴格的**語言納入法則**：僅重新匯出文法、型別檢查器與 `@derive(...)` 所必需的項目（`Maybe`、`Result`、`Ordering`、核心協定/運算子/錯誤、`Iterator` 模型與範圍建構子、`panic`/`assert` 輔助函式、`Heap`/`Shared`/`Cow`/`Cell`/`RefCell`、基礎型別方法、隱式轉型、`Text`、`format_debug`/`format_debug_text`，以及直接來自其 Ring 0 定義模組的 `List`/`Map`/`Set`）。`print` 為編譯器內建函式而非 prelude 重新匯出項目，且諸如 `io`、`sync`、`time`、`math` 與標準 `context` 服務等程式庫，一律需明確掛載。
- **`target`** 在 `core/rings.toml` 中指派給 Ring 1 用於平台目標描述子，而磁碟上的 `core/target/` 目錄則用於存放本機建置與稽核產物，並非已發布的頂層標準程式庫模組。
:::

## 分層架構 {#layered-architecture}

標準程式庫的相依階層是**宣告式資料，且在每個 pull request 上強制檢查**。`core/rings.toml` 將每個模組（以及細分後的子模組）指派至 **9 個環（ring）** 之一（`0`、`0.5`、`1`、`1.5`、`2`、`3`、`4`、`5`、`5.5`），並由 `scripts/ci/check_core_rings.py` 針對實際的 `mount` 相依圖進行驗證：

```sh
python3 scripts/ci/check_core_rings.py
```

根掛載（`mount core.*;`）會被視為相依於 `core/mod.vr` 中完整的重新匯出介面。較低環層會採用指向定義模組的選擇性掛載，因此絕不會產生向上的邊。

| 環層 | 層級名稱 | 成員（`core/rings.toml`） |
| --- | --- | --- |
| **0** | `primitive` *（內聚）* | `base`、`types`、`intrinsics`、`collections.{list, map, set, slice}`、`text.{text, char, binary64}` |
| **0.5** | `contract` | `context.random`、`base.serde` |
| **1** | `platform` *（內聚）* | `sys`、`mem`、`target`、`sync.atomic`、`intrinsics.lowlevel`、`simd`、`net.addr`、`base.env` |
| **1.5** | `byte-primitive` | `hash`、`mac`、`random`、`subtle`、`security.ecc`、`security.kdf.{hkdf, pbkdf2}`、`security.cipher`、`security.aead` |
| **2** | `data` | `collections`、`text`、`encoding`、`math`、`simd.bytes`、`logic`、`io`、`time`、`sync`、`net.url`、`sys.interrupt`、`configuration`、`math.frameworks.msfs.key_symbols`、`id`、`base.{semver, semver_constraint, glob, string_distance, data, log, retry, coinductive}` |
| **3** | `runtime` | `async`、`concurrency`、`runtime`（含 `runtime.thread`、`runtime.pool`）、`context`、`control`、`tracing`、`metrics`、`signal`、`sys.signal`、`cache`、`action`、`eval`、`math.{distributed, random_vec, stack_model}`、`theory_interop.coord` |
| **4** | `language-services` | `meta`、`cog`、`proof`、`verify`、`archive`、`script`、`diagnostics` |
| **5** | `domain` | `database`、`net`、`security`、`term`、`shell`、`cli`、`mesh`、`storage`、`math.{frameworks, foundations}`、`cache.adapters`、`redis`、`protobuf`、`search`、`compress`、`money`、`architecture`、`theory_interop` |
| **5.5** | `integration-client` | `security.spiffe.workload_api`、`security.x509.{crl_client, ocsp_client, verifier}`、`security.{sigstore, tuf, oidc, transparency_log, secrets}`、`mesh.xds.client`、`mesh.k8s` |

**環層法則：** 位於環層 *N* 的模組僅可相依於嚴格低於 *N* 的環層。有兩個環層標記為 *內聚（cohesive）*，因為其內部的互相相依屬於本質需求而非偶發相依：在 Ring 0 中，`Maybe` ↔ `Result` 與 `base` ↔ `intrinsics` / `collections.list` 構成單一不可分割的語言詞彙；在 Ring 1 中，基於 futex 的 `sync.atomic` 會呼叫 `sys` 而 `sys` 初始化會使用原子操作，且 `intrinsics.lowlevel` 會讀取 `sys` 的 CPU 特性表而 `sys` 則建構於內建函式之上。

**配置依循實際相依邊，而非主題分類：**

- **位於 Ring 0 的語言詞彙：** `collections.{list, map, set, slice}` 與 `text.{text, char, binary64}` 位於 Ring 0，因為 `base` 與 prelude 直接相依於它們；而 `collections` 的其餘部分（B 樹、雙端佇列、LRU 快取、布隆過濾器）與 `text`（正規表示式、格式化器）則留在 Ring 2。
- **位於 Ring 0.5 的無相依契約：** `context.random` 與 `base.serde` 僅基於 Ring 0 型別宣告協定與 `context` 簽章，讓 Ring 2 的數學與編碼模組得以參考它們，而無需向上相依於 Ring 3 服務。
- **位於 Ring 1 的平台邊界：** `sys`、`mem`、`target`、`sync.atomic`、`intrinsics.lowlevel`、可攜式 `simd`、值層級 `net.addr` 與 `base.env` 構成作業系統與硬體邊界；較高階的位元組掃描 `simd.bytes`、`net.url` 與 `sys.interrupt` 位於 Ring 2，而 `sys.signal` 則位於 Ring 3。
- **位於 Ring 1.5 的位元組原語：** 摘要、MAC、熵、常數時間操作、曲線、KDF（`hkdf`、`pbkdf2`）、對稱加密與 AEAD 位於 Ring 2 與 Ring 5 之下，使 `collections`、`encoding`、`cog` 與 TLS/QUIC 永遠不需要向上相依於完整的 `security` 堆疊。
- **位於 Ring 3 的執行期服務：** `runtime.thread`、`runtime.pool`、`signal` 與 `sys.signal` 與 `async` 和 `runtime` 並列於 Ring 3，而網路化的用戶端元件（`sigstore`、`tuf`、`oidc`、`secrets`、`x509` 撤銷用戶端、`spiffe.workload_api`、`mesh.xds.client`、`mesh.k8s`）則位於 `net` 之上的 Ring 5.5。

完整的環層法則、已宣告例外與 CI 強制檢查規則，請參閱[標準程式庫環層架構](/zh-tw/docs/architecture/stdlib-ring-architecture)。

## 語意誠實型別——速查表 {#semantic-honest-types-the-cheat-sheet}

| 使用這個 | 不要使用這個（其他語言中的名稱） |
| --- | --- |
| `List<T>` | `Vec<T>`, `vector<T>`, `ArrayList<T>` |
| `Text` | `String`, `str` |
| `Map<K, V>` | `HashMap<K, V>`, `dict`, `std::map` |
| `Set<T>` | `HashSet<T>`, `set<T>` |
| `BTreeMap<K, V>` | `TreeMap<K, V>`, `std::map` |
| `Heap<T>` | `Box<T>`, `unique_ptr<T>` |
| `Shared<T>` | `Arc<T>`, `Rc<T>`, `shared_ptr<T>`（原子參考計數；受 CBGR 追蹤） |
| `Cow<T>` | `Cow<T>`（寫入時複製借用，變更時取得所有權） |
| `Maybe<T>` | `Option<T>` |
| `Result<T, E>` | `Result<T, E>`, `expected<T, E>` |
| `Deque<T>` | `VecDeque<T>`, `deque<T>` |
| `BinaryHeap<T>` | `BinaryHeap<T>`, `priority_queue<T>` |

## 命名慣例 {#naming-conventions}

- **型別：** `UpperCamelCase`（`List`、`MutexGuard`、`PanicReport`）。
- **協定：** `UpperCamelCase`，採動詞或權能導向命名（`Clone`、`Display`、`Iterator`、`Read`）。
- **函式與方法：** `snake_case`。
- **常數：** `UPPER_SNAKE_CASE`。
- **模組：** `lower_snake_case`。

## 執行期與外部相依性 {#zero-ffi}

標準程式庫以 Verum 撰寫，其 VBC 內建函式會降級為解譯器處理常式（Tier 0）或原生目標碼（Tier 1）。產生的 AOT 程式直接面向作業系統介面，在已文件化的 macOS `libSystem` ABI 之外沒有任何 libc 相依性：Linux 與 FreeBSD 上為直接系統呼叫，macOS 上為 `libSystem.B.dylib`，Windows 上為 `kernel32.dll` + `ntdll.dll`。部分產生的執行期路徑目前仍有已記錄的邊界違規情況。主機 CLI 與解譯器可連結基礎作業系統程式庫，同時在乾淨的支援作業系統上維持獨立執行，無需額外安裝第三方套件。

完整的邊界契約請參閱 [AOT 無 libc 架構](/zh-tw/docs/architecture/no-libc-architecture)與[交叉編譯需求](/zh-tw/docs/tooling/build-system#cross-compilation)。

## 執行期可用性與平台注意事項 {#tier-specific-availability}

所有 **53 個頂層模組**都能順利編譯進內嵌的 `runtime.vbca` 封存檔中。個別子模組在執行期的可用性取決於目標作業系統/架構條件閘道、執行期設定檔，以及目前的執行期繫結覆蓋範圍。

### 執行期設定檔（`@cfg(runtime = "...")`） {#runtime-profiles-cfg-runtime}

標準程式庫圍繞六種執行期設定檔組織：

| 設定檔 | 非同步執行器 | 堆積 | 執行緒 | 典型目標 |
| --- | --- | --- | --- | --- |
| `full` | 工作竊取 | 系統配置器 | 作業系統執行緒 | 伺服器、CLI、桌面應用程式 |
| `single_thread` | 協同式 | 系統配置器 | 單一執行緒 | WASM、單核心主機 |
| `no_async` | 無（阻塞式 I/O） | 系統配置器 | 作業系統執行緒 | 同步批次工具 |
| `no_heap` | 協同式 | 堆疊 / 固定區域 | 單一執行緒 | 即時系統、安全關鍵系統 |
| `embedded` | 無 | 堆疊 / 固定區域 | 單一執行緒 | 微控制器、裸機 |
| `no_runtime` (`"none"`) | Stub | 無 | 單一執行緒 | 獨立環境 / 無作業系統執行期 |

:::note{title="目前的設定檔選擇行為"}
預設的 `runtime.vbca` 封存檔建置會排除 `embedded` 與 `none`（`no_runtime`）模組（`core/sys/embedded.vr` 與 `core/sys/no_runtime.vr`），同時將其餘設定檔一併編譯。從 `verum.toml` 或 CLI 旗標選擇自訂 `@cfg(runtime = "...")` 設定檔的功能尚未接線至 `verum build`；詳情請參閱[執行期設定檔](/zh-tw/docs/architecture/runtime-tiers#axis-3-runtime-profiles)。
:::

### 受平台閘道控制（`@cfg`）的子樹 {#platform-gated-cfg-subtrees}

| 子樹 | 條件閘道 | 備註 |
| --- | --- | --- |
| `core.signal` | `@cfg(any(target_os = "linux", target_os = "macos"))` | 僅限 Unix 訊號串流。 |
| `core.sys.{linux, darwin, windows}` | `@cfg(target_os = "...")` | 作業系統專屬系統呼叫 / ABI 繫結。 |
| `core.sys.{embedded, no_runtime}` | `@cfg(runtime = "embedded")` / `@cfg(runtime = "none")` | 獨立堆疊配置器與無執行期 stub。 |
| `core.intrinsics.lowlevel.{x86_64, aarch64}` | `@cfg(target_arch = "...")` | 架構專屬內建函式；`@llvm_only` 項目需要 Tier 1 AOT。 |
| `core.term.raw.{termios, wincon}` | `@cfg(any(target_os = "linux", target_os = "macos"))` / `@cfg(target_os = "windows")` | 平台原始終端機後端。 |

### 純 Verum 領域實作與剩餘的部分降級 {#pure-verum-domain-implementations-and-remaining-partial-lowerings}

直接編譯進 `runtime.vbca` 的純 Verum 領域實作包括：

- **`core.security`**：純 Verum BLS12-381 配對與門檻簽章、ML-KEM（FIPS 203）、ML-DSA（FIPS 204）、SLH-DSA / SPHINCS+（FIPS 205）、Halo2 + KZG10、STARK + FRI、SPIFFE Workload API（透過 Unix domain socket 的 gRPC/HTTP/2），以及密鑰用戶端。
- **`core.net`**：純 Verum QUIC（`core.net.quic`）與 HTTP/3（`core.net.h3`、`core.net.http3`）傳輸堆疊、訊框處理、QPACK 與 TLS 1.3 記錄/交握層。
- **`core.mesh`**：純 Verum Envoy xDS v3 ADS 用戶端（透過 `core.net.http2` + `core.protobuf.wire` 的 `core.mesh.xds.client`）與 Kubernetes REST / Gateway API v1 用戶端（透過 `core.net.http1_client` + `core.net.tls` + `core.encoding.json` 的 `core.mesh.k8s`）。

剩餘的部分執行期降級項目：

| 模組 | 部分實作子樹 | 目前狀態 |
| --- | --- | --- |
| [`core.math`](/zh-tw/docs/stdlib/math) | [`core.math.cubical`](/zh-tw/docs/reference/meta-functions#empty-face-glue) | 在空面（empty face）上，`@builtin_glue_empty` 會儲存全域基底而 `@builtin_unglue` 會傳回它。非空面上的建構尚不支援。 |
| [`core.net`](/zh-tw/docs/stdlib/net) | `core.net.quic.transport.batch_io` | 選用的作業系統批次 UDP（`sendmmsg`/`recvmmsg`）快速路徑內建函式仍為部分實作；標準單一資料報 QUIC I/O 以純 Verum 執行。 |

在依賴特定後端路徑之前，請先查閱[狀態慣例](/zh-tw/docs/stdlib/status-convention)與各模組的狀態面板。

## 瀏覽標準程式庫 {#browsing-the-stdlib}

```bash
verum doc --open                   # 為目前專案產生並開啟 HTML 文件
verum doc --format json            # 機器可讀輸出
```

:::warning{title="支援的 verum doc 旗標"}
`verum doc` 會從文件註解為目前專案（`verum.toml` + `src/`）產生文件，不接受位置模組引數，並支援 `--open`、`--format`、`--no-deps` 與 `--document-private-items`。目前沒有 `verum api` 子命令，也沒有 `verum doc` 的 `--search` 旗標。標準程式庫原始碼位於 `core/`。
:::

## 標準程式庫狀態徽章系統 {#stdlib-status-badge-system}

模組的狀態面板摘要了它的一致性覆蓋情況。請將狀態與 API 及後端詳細資訊以及已知限制一併閱讀。解譯器的結果並不代表原生平台具有同等能力，且建構子成功也不代表清理或生命週期正確無誤。

### 狀態關鍵字 {#status-keywords}

[狀態慣例](/zh-tw/docs/stdlib/status-convention#status-keywords)定義了每個標籤。`unaudited` 表示尚未針對該介面發布一致性評估；一致性清冊將其稱為 `undocumented`。`unverified` 表示未斷言通過或失敗的結果。

### 覆蓋範圍詳情 {#coverage-details}

面板可能會描述涵蓋的 API 並依區域列出特定限制。模組本文與連結的一致性稽核報告提供了重現方式與執行範圍。模組表格會區分生命週期宣告、後端覆蓋範圍與測試套件是否存在；這些是各自獨立的事實。

### 更新狀態 {#updating-status}

覆蓋範圍的變更需要在模組的一致性稽核中提出證據，接著更新清冊與本參考文件。僅靠標籤本身並不能確立新的行為。請參閱[更新程序](/zh-tw/docs/stdlib/status-convention#update-procedure)。
