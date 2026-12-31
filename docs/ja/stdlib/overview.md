---
sidebar_position: 1
title: 標準ライブラリ概要
description: 1 つの一貫した Verum 標準ライブラリ — 9 リングの依存階層に整理された 53 のコアモジュール、タスク別クイックインデックス、セマンティック型、およびランタイム可用性。
locale: "ja"
canonicalId: "stdlib/overview"
canonicalSha256: "314c0b33537e9c15"
slug: "/ja/docs/stdlib/overview"
---

# 標準ライブラリ概要 {#standard-library-overview}

Verum は**1 つの**標準ライブラリ — **`core`** — を提供します。これは Verum で記述され、埋め込みのプリコンパイル済み VBC（Verum バイトコード）アーカイブ（`runtime.vbca`）へとコンパイルされます。**`core` と `std` の分割はありません**。基本語彙（`Maybe`、`Result`、`List`、`Text`）、OS 直接システムインターフェース、構造化並行性、ネットワーキング、データベース、暗号、純粋 Verum 製数学ライブラリ（libc の `libm` を置き換え）、および検証プリミティブはすべて `core/` の下に配置されています。

アロケータの境界でライブラリを分割するのではなく、Verum は `@cfg(runtime = "...")` プロファイル（`full`、`single_thread`、`no_async`、`no_heap`、`embedded`、および `no_runtime`（`"none"`））によって機能を整理し、`mount` グラフからの到達可能性に基づいて `runtime.vbca` からモジュールを遅延ロードします。

## クイックスタート {#quick-start}

```verum
mount core.time.Duration;

fn main() {
    // 言語の基本語彙（Maybe, Result, List, Map, Set, Text, Heap, assert）は
    // core.prelude を通じて自動的に利用可能であり、`print` はコンパイラ組み込み関数です。
    let mut tags: List<Text> = List.new();
    tags.push("systems".clone());
    tags.push("verified".clone());

    let budget = Duration.from_millis(25);
    print(f"Loaded {tags.len()} tags (budget: {budget.as_millis()} ms)");
}
```

## やりたいこと別 — クイックタスクインデックス {#i-want-to-quick-task-index}

| タスク | 参照先 |
| --- | --- |
| `Maybe`、`Result`、`Iterator`、`Heap`、`Shared`、`Cow`、`Cell`、リトライ、semver、または glob を使う | [`core.base`](/ja/docs/stdlib/base) |
| `List`、`Map`、`Set`、`Deque`、`BTreeMap`、`BinaryHeap`、LRU キャッシュ、またはグラフを扱う | [`core.collections`](/ja/docs/stdlib/collections) |
| UTF-8 `Text`、フォーマット、正規表現、または厳密な `Decimal` / `BigInt` 数値を処理する | [`core.text`](/ja/docs/stdlib/text), [`core.text.numeric.decimal`](/ja/docs/stdlib/decimal) |
| ファイルの読み書き、パスの操作、標準入出力の使用、または子プロセスの起動を行う | [`core.io`](/ja/docs/stdlib/io) |
| `Duration`、単調増加時刻 `Instant`、またはウォールクロック `SystemTime` を計測する | [`core.time`](/ja/docs/stdlib/time) |
| 構造化並行性（`Future`、タスク、ナーサリ、チャネル、`select`、タイマー、ジェネレータ）を書く | [`core.async`](/ja/docs/stdlib/async) |
| スレッドを同期する（`Atomic*`、`Mutex`、`RwLock`、`Once`、`Barrier`、`WaitGroup`） | [`core.sync`](/ja/docs/stdlib/sync) |
| エグゼキュータ、スレッドプール、スタック/アリーナアロケータ、または OTP スーパービジョンツリーを設定する | [`core.runtime`](/ja/docs/stdlib/runtime) |
| ランタイムサービスを注入する（`context`、`provide`、`using [...]`、スコープ、プロバイダ） | [`core.context`](/ja/docs/stdlib/context) |
| HTTP/1.1、HTTP/2、HTTP/3、TLS、WebSocket、または REST サーバー（Weft）を構築する | [`core.net`](/ja/docs/stdlib/net), [`core.net.weft`](/ja/docs/stdlib/net/weft/overview), [`core.net.http2`](/ja/docs/stdlib/http2), [`QUIC & HTTP/3`](/ja/docs/stdlib/quic-http3) |
| JSON、CBOR、MessagePack、Base64、Hex、DER、PEM、Protobuf、または TOML/YAML/INI 設定をパースする | [`core.encoding`](/ja/docs/stdlib/encoding), [`core.configuration`](/ja/docs/stdlib/configuration), [`core.protobuf`](/ja/docs/stdlib/protobuf) |
| アフィントランザクションを用いて SQLite（純粋 Verum エンジン）、PostgreSQL、または MySQL にクエリを実行する | [`core.database`](/ja/docs/stdlib/database), [`postgres`](/ja/docs/stdlib/database-postgres), [`mysql`](/ja/docs/stdlib/database-mysql) |
| Redis、S3 互換オブジェクトストレージ、キャッシュ、または MeiliSearch に接続する | [`core.redis`](/ja/docs/stdlib/redis), [`core.storage`](/ja/docs/stdlib/storage), [`core.cache`](/ja/docs/stdlib/cache), [`core.search`](/ja/docs/stdlib/search) |
| データを圧縮する（`gzip`、`zstd`、`brotli`、`lz4`）、または `tar` / `zip` アーカイブを読み書きする | [`core.compress`](/ja/docs/stdlib/compress), [`core.archive`](/ja/docs/stdlib/archive) |
| ハッシュ、MAC、安全な/決定論的な乱数、または定数時間比較を計算する | [`core.hash`](/ja/docs/stdlib/hash), [`core.mac`](/ja/docs/stdlib/mac), [`core.random`](/ja/docs/stdlib/random), [`core.subtle`](/ja/docs/stdlib/subtle) |
| 暗号化、署名（Ed25519/RSA）、X.509/JWT/OIDC/TUF/Sigstore の検証、またはシークレット取得を行う | [`core.security`](/ja/docs/stdlib/security), [`security overview`](/ja/docs/stdlib/security/overview) |
| CLI ツール、シェルパイプライン（`sh#"..."`）、または対話型ターミナル UI を構築する | [`core.cli`](/ja/docs/stdlib/cli), [`core.shell`](/ja/docs/stdlib/shell), [`core.term`](/ja/docs/stdlib/term) |
| OpenTelemetry トレース、Prometheus メトリクス、Unix シグナル処理、またはパニックダンプの検査を行う | [`core.tracing`](/ja/docs/stdlib/tracing), [`core.metrics`](/ja/docs/stdlib/metrics), [`core.signal`](/ja/docs/stdlib/signal), [`core.diagnostics`](/ja/docs/stdlib/diagnostics) |
| 線形代数、自動微分、テンソル、ポータブル SIMD、または厳密な ISO 4217 通貨計算を行う | [`core.math`](/ja/docs/stdlib/math), [`core.simd`](/ja/docs/stdlib/simd), [`core.money`](/ja/docs/stdlib/money) |
| UUID/ULID/NanoID/Snowflake ID を生成する、Verum スクリプトを組み込む、または `.vbca` cog を検査する | [`core.id`](/ja/docs/stdlib/id), [`core.script`](/ja/docs/stdlib/script), [`core.cog`](/ja/docs/stdlib/cog) |
| コンパイル時メタプログラム、形式証明、検証 API、または ATS-V チェックを記述する | [`core.meta`](/ja/docs/stdlib/meta), [`core.proof`](/ja/docs/stdlib/proof), [`core.verify`](/ja/docs/stdlib/verify), [`core.architecture`](/ja/docs/stdlib/architecture) |

## トップレベルモジュール {#top-level-modules}

`core/` は **53 個のトップレベルモジュール**（51 個のモジュールディレクトリに加え、`core/diagnostics.vr` と `core/signal.vr`）を公開しており、以下では 12 の領域に分類しています。

### 1. コア語彙とメモリ {#1-core-vocabulary-memory}

| モジュール | 目的 |
| --- | --- |
| [`core.base`](/ja/docs/stdlib/base) | `Maybe`、`Result`、`Ordering`、`Iterator`、演算子およびケイパビリティプロトコル、`Heap`、`Shared`、`Cow`、`Cell`/`RefCell`、`panic`/`assert`、`env`、`serde`、`semver`、`glob`、`retry` |
| [`core.collections`](/ja/docs/stdlib/collections) | `List`、`Map`、`Set`、`Deque`、`BTreeMap`、`BTreeSet`、`BinaryHeap`、`LruCache`、`BloomFilter`、`Graph` |
| [`core.text`](/ja/docs/stdlib/text) | UTF-8 `Text`、`Char`、`TextBuilder`、フォーマット、純粋 Verum 製 `Regex`、タグ付きリテラル、ケースフォールディング、厳密数値（[`Decimal`](/ja/docs/stdlib/decimal)、`BigInt`、`BigDecimal`、`Rational`、`modular`） |
| [`core.mem`](/ja/docs/stdlib/mem) | CBGR（ケイパビリティ付き世代参照）アロケータ、32 バイト `AllocationHeader`、`ThinRef`/`FatRef`、ケイパビリティ、エポック、ハザードポインタ、アリーナ |
| [`core.intrinsics`](/ja/docs/stdlib/intrinsics) | コンパイラ組み込み関数：算術、ビット演算、浮動小数点、メモリ、アトミック、SIMD、ランタイム、および `@llvm_only` アーキテクチャ固有の低レベル演算 |

### 2. システム、I/O、時刻 {#2-system-i-o-time}

| モジュール | 目的 |
| --- | --- |
| [`core.sys`](/ja/docs/stdlib/sys) | V-LLSI カーネルブートストラップ：OS 直接システムコール（Linux）、`libSystem`（macOS）、`kernel32`/`ntdll`（Windows）、`IOEngine`、MMIO、割り込み、`embedded`/`no_runtime` |
| [`core.io`](/ja/docs/stdlib/io) | `Read`/`Write`/`BufRead` プロトコル、`File`、`Path`、ファイルシステム操作、標準入出力、子プロセス |
| [`core.time`](/ja/docs/stdlib/time) | `Duration`、単調増加時刻 `Instant`、ウォールクロック `SystemTime` |
| [`core.signal`](/ja/docs/stdlib/signal) | 非同期 Unix（`linux` / `macos`）シグナル購読（`ctrl_c`、`terminate`、`signal_stream`、`SignalStream`） |

### 3. 並行性、ランタイム、コンテキスト {#3-concurrency-runtime-contexts}

| モジュール | 目的 |
| --- | --- |
| [`core.sync`](/ja/docs/stdlib/sync) | `Atomic*`、`Mutex`、`RwLock`、`Once`、`OnceLock`、`Condvar`、`Semaphore`、`Barrier`、`WaitGroup` |
| [`core.async`](/ja/docs/stdlib/async) | `Future`、`Task`、構造化ナーサリ、チャネル、`select`、`join`、非同期インターバル/タイマー、ジェネレータ、キャンセル処理 |
| [`core.runtime`](/ja/docs/stdlib/runtime) | モジュラーランタイムプロファイル、ワークスティーリングエグゼキュータ、OS スレッドとスレッドプール、`ExecutionEnv`、リカバリ戦略、OTP スーパービジョンツリー、スタック/アリーナアロケータ |
| [`core.context`](/ja/docs/stdlib/context) | `context`、`provide`、および `using [...]` を支えるランタイム依存性注入：スコープ、プロバイダ、コンテキストエラー、標準サービス契約 |

### 4. ネットワーキングとサービスメッシュ {#4-networking-service-mesh}

| モジュール | 目的 |
| --- | --- |
| [`core.net`](/ja/docs/stdlib/net) | IP/CIDR アドレス、DNS、TCP/UDP/Unix ソケット、TLS 1.3、HTTP/1.1、[HTTP/2](/ja/docs/stdlib/http2)、[QUIC & HTTP/3](/ja/docs/stdlib/quic-http3)、WebSocket、[プロキシ](/ja/docs/stdlib/proxy)、[Weft](/ja/docs/stdlib/net/weft/overview) サーバーフレームワーク |
| [`core.mesh`](/ja/docs/stdlib/mesh) | プロキシレスサービスメッシュ統合：Envoy xDS v3（ADS）クライアントおよび Kubernetes Gateway API v1 クライアント/CRD |

### 5. データ形式、圧縮、設定 {#5-data-formats-compression-configuration}

| モジュール | 目的 |
| --- | --- |
| [`core.encoding`](/ja/docs/stdlib/encoding) | JSON（RFC 8259）、JSON Pointer、JCS、CBOR、MessagePack、Base64、Base32、Hex、PEM、DER、varint |
| [`core.protobuf`](/ja/docs/stdlib/protobuf) | Protocol Buffers ワイヤ形式コーデックおよびストリーミングリーダー |
| [`core.compress`](/ja/docs/stdlib/compress) | gzip、deflate、zlib、brotli、zstd、および lz4 を統一的に扱う `Codec` |
| [`core.archive`](/ja/docs/stdlib/archive) | `core.compress` 上に合成可能なコンテナ形式（`tar`/USTAR/PAX、`zip`、`ar`、`cpio`） |
| [`core.configuration`](/ja/docs/stdlib/configuration) | TOML、YAML、JSON、INI、および環境変数ソースにまたがる汎用 `ConfigValue` ツリー（フォーマット間変換および `LossPolicy` 対応） |

### 6. データベース、キャッシュ、ストレージ {#6-databases-caching-storage}

| モジュール | 目的 |
| --- | --- |
| [`core.database`](/ja/docs/stdlib/database) | Spindle DB クライアントフレームワーク：純粋 Verum 製 SQLite エンジン、[PostgreSQL](/ja/docs/stdlib/database-postgres)、および [MySQL](/ja/docs/stdlib/database-mysql) アダプタ（アフィン `Transaction`、オンラインバックアップ、フック、BLOB I/O、`LISTEN/NOTIFY`、`COPY` 対応） |
| [`core.redis`](/ja/docs/stdlib/redis) | RESP3 クライアント、型付きコマンド、Pub/Sub、ストリーム、トランザクション、Lua スクリプティング |
| [`core.cache`](/ja/docs/stdlib/cache) | メモリ、Redis、およびマルチティアアダプタを備えた抽象 `CacheBackend` プロトコル |
| [`core.storage`](/ja/docs/stdlib/storage) | スレッドセーフな `MemoryObjectStore` および S3 互換（SigV4）アダプタを備えた抽象 `ObjectStore` プロトコル |
| [`core.search`](/ja/docs/stdlib/search) | ファセットクエリ代数、スレッドセーフな `MemorySearchIndex`、および Meilisearch アダプタを備えた抽象 `SearchIndex` プロトコル |
| [`core.money`](/ja/docs/stdlib/money) | ISO 4217 `Currency` 記述子、最小通貨単位で厳密な `Money` 算術、および均等分割 |

### 7. 暗号、セキュリティ、ID {#7-cryptography-security-identity}

| モジュール | 目的 |
| --- | --- |
| [`core.hash`](/ja/docs/stdlib/hash) | 保証内容で分類されたダイジェスト：`checksum`（CRC-32/32C）、`fast`（XXH64/MurmurHash3/FNV）、`crypto`（SHA-2、SHA-3/SHAKE、BLAKE3）、`legacy`（SHA-1） |
| [`core.mac`](/ja/docs/stdlib/mac) | 鍵付きメッセージ認証：定数時間検証を備えた HMAC-SHA-1/256/384/512 および Poly1305 |
| [`core.random`](/ja/docs/stdlib/random) | `secure`（プラットフォーム CSPRNG）と `deterministic`（再現可能な PRNG および確率分布） |
| [`core.subtle`](/ja/docs/stdlib/subtle) | 定数時間比較および最適化耐性のあるゼロ化 |
| [`core.id`](/ja/docs/stdlib/id) | 一意識別子：UUID、ULID、NanoID、Snowflake |
| [`core.security`](/ja/docs/stdlib/security) | 統合セキュリティスイート（[概要](/ja/docs/stdlib/security/overview)）：KDF（HKDF、PBKDF2）、対称暗号（AES、ChaCha20）、AEAD（AES-GCM、ChaCha20-Poly1305）、ECC（Ed25519、X25519、P-256、ECVRF、BLS12-381）、RSA、HPKE、ポスト量子暗号（ML-KEM、ML-DSA、SLH-DSA/SPHINCS+）、ZK（Halo2、STARK）、X.509/PKI、JWT/COSE/OTP/WebAuthn/OIDC、TUF/Sigstore/SLSA/透過性ログ、SPIFFE ワークロードアイデンティティ、シークレットマネージャ（Vault、AWS、GCP）、情報フローラベル、メモリリージョン、およびランタイムケイパビリティ |

### 8. 可観測性と診断 {#8-observability-diagnostics}

| モジュール | 目的 |
| --- | --- |
| [`core.tracing`](/ja/docs/stdlib/tracing) | OpenTelemetry 互換の `TraceId`/`SpanId`、`Span`、サンプラー、プロセッサ、エクスポーター、および W3C Trace Context 伝播 |
| [`core.metrics`](/ja/docs/stdlib/metrics) | ロックフリーの `Counter`、`UpDownCounter`、`Gauge`、`Histogram`、有界カーディナリティ `Registry`、EWMA メーター、および Prometheus テキスト形式 |
| [`core.diagnostics`](/ja/docs/stdlib/diagnostics) | 読み取り専用ランタイムイントロスペクションの傘モジュール：`PanicReport`、`MemHeaderView`、`CallFrame`、CBGR ケイパビリティ監査リング（`CapEvent`）、および非同期 `TaskInfo` |

### 9. CLI、シェル、ターミナル UI {#9-cli-shell-terminal-ui}

| モジュール | 目的 |
| --- | --- |
| [`core.cli`](/ja/docs/stdlib/cli) | 宣言的 argv パース、篩型付き引数、`AppBuilder`、適応型ヘルプ、シェル補完/man ページ、`sysexits` コード |
| [`core.shell`](/ja/docs/stdlib/shell) | `sh#"..."` タグ付きリテラル、安全なエスケープ、型付きストリーミングパイプライン、Git および Docker コマンド DSL、ガード付きシグナル処理 |
| [`core.term`](/ja/docs/stdlib/term) | 7 層 TUI フレームワーク：生 I/O（`termios`/`wincon`）、イベント、スタイリング、セルレンダリング、レイアウトエンジン、ウィジェット、Elm アーキテクチャアプリ |

### 10. 数学とベクトル演算 {#10-math-vector-compute}

| モジュール | 目的 |
| --- | --- |
| [`core.math`](/ja/docs/stdlib/math) | 純粋 Verum 製数学ライブラリ（`libm` 置き換え）、初等/特殊関数、線形代数、自動微分、ODE、最適化、テンソル、ニューラルネットワーク、HoTT/キュービカル型理論、および形式フレームワーク |
| [`core.simd`](/ja/docs/stdlib/simd) | ポータブル SIMD 型および演算：`Vec<T, N>`、`Mask<N>`、gather/scatter、リダクション、シャッフル |

### 11. メタプログラミング、ツーリング、検証 {#11-metaprogramming-tooling-verification}

| モジュール | 目的 |
| --- | --- |
| [`core.meta`](/ja/docs/stdlib/meta) | コンパイル時プログラミング：`TokenStream`、AST リフレクション、`TypeInfo`、`BuildAssets`、`quote { ... }`、`@derive` |
| [`core.cog`](/ja/docs/stdlib/cog) | パッケージツーリング：型付き `CogManifest`、`.vbca` アーカイブリーダー、Ed25519 署名エンベロープ、依存関係リゾルバ |
| [`core.script`](/ja/docs/stdlib/script) | 組み込みスクリプティング：VBC（Verum バイトコード）インタープリタ上でプロセス内に Verum スクリプトをコンパイルして実行 |
| [`core.proof`](/ja/docs/stdlib/proof) | 証明付きコード（Proof-carrying code）、カーネルブリッジ、リフレクションプロトコル、およびタクティク構成要素 |
| [`core.verify`](/ja/docs/stdlib/verify) | ファーストクラス検証 API：検証レベル、証明試行、証明書、整合性チェック |
| [`core.architecture`](/ja/docs/stdlib/architecture) | アーキテクチャ型システム（ATS-V）：`@arch_module` 語彙（`Foundation`、`MsfsStratum`、`Lifecycle`）、正準型、アンチパターンカタログ、MTAC |

### 12. 形式意味論と型理論の基礎 {#12-formal-semantics-type-theory-foundations}

| モジュール | 目的 |
| --- | --- |
| [`core.types`](/ja/docs/stdlib/types) | 多相カインド、量的型理論（QTT）、および 2 レベル型理論（2LTT） |
| [`core.logic`](/ja/docs/stdlib/logic) | 様相（Kripke）論理、線形論理、および分離論理カーネル |
| [`core.concurrency`](/ja/docs/stdlib/concurrency) | 型付き並行性モデル：π計算プロセスおよびセッション型 |
| [`core.control`](/ja/docs/stdlib/control) | 限定継続（`shift` / `reset`） |
| [`core.eval`](/ja/docs/stdlib/eval) | Call-by-push-value（CBPV）項代数 |
| [`core.action`](/ja/docs/stdlib/action) | Actic/Ontic 双対性：分節（articulation）、実行（enactment）、ε-プリミティブ、計算モナド、ludics デザイン、ゲージ整合性 |
| [`core.theory_interop`](/ja/docs/stdlib/theory-interop) | 理論レジストリ、Kan 拡張変換、降下整合性監査、および JSON-RPC 相互運用プロトコル |

:::info{title="core.prelude と core/target について"}
- **`core.prelude`** は `core/mod.vr` 内にインラインで定義されており、すべての Verum モジュールに自動的にインポートされます（`@no_implicit_prelude` で抑制しない限り）。厳格な**言語包含則（language inclusion law）**に従い、文法、型チェッカ、および `@derive(...)` が必要とするもの（`Maybe`、`Result`、`Ordering`、コアプロトコル/演算子/エラー、`Iterator` モデルと範囲コンストラクタ、`panic`/`assert` ヘルパー、`Heap`/`Shared`/`Cow`/`Cell`/`RefCell`、プリミティブメソッド、型強制、`Text`、`format_debug`/`format_debug_text`、および Ring 0 定義モジュールから直接提供される `List`/`Map`/`Set`）のみを再エクスポートします。`print` はプレリュードの再エクスポートではなくコンパイラ組み込み関数であり、`io`、`sync`、`time`、`math`、および標準の `context` サービスなどのライブラリは常に明示的にマウントします。
- **`target`** はプラットフォームターゲット記述子のために `core/rings.toml` で Ring 1 に割り当てられていますが、ディスク上の `core/target/` ディレクトリは公開されたトップレベル標準ライブラリモジュールではなくローカルのビルドおよび監査成果物を保持しています。
:::

## レイヤードアーキテクチャ {#layered-architecture}

標準ライブラリの依存階層は**宣言的なデータであり、すべてのプルリクエストで強制されます**。`core/rings.toml` がすべてのモジュール（および細分化されたサブモジュール）を **9 つのリング**（`0`、`0.5`、`1`、`1.5`、`2`、`3`、`4`、`5`、`5.5`）のいずれかに割り当て、`scripts/ci/check_core_rings.py` が実際の `mount` グラフをそれと照合して検査します。

```sh
python3 scripts/ci/check_core_rings.py
```

ルートマウント（`mount core.*;`）は、`core/mod.vr` 内の完全な再エクスポートサーフェスに依存するものとしてカウントされます。下位リングは定義モジュールへの選択的マウントを使用することで、上位方向への依存エッジを決して作らないようにしています。

| リング | レイヤー名 | メンバー（`core/rings.toml`） |
| --- | --- | --- |
| **0** | `primitive` *（結合的）* | `base`、`types`、`intrinsics`、`collections.{list, map, set, slice}`、`text.{text, char, binary64}` |
| **0.5** | `contract` | `context.random`、`base.serde` |
| **1** | `platform` *（結合的）* | `sys`、`mem`、`target`、`sync.atomic`、`intrinsics.lowlevel`、`simd`、`net.addr`、`base.env` |
| **1.5** | `byte-primitive` | `hash`、`mac`、`random`、`subtle`、`security.ecc`、`security.kdf.{hkdf, pbkdf2}`、`security.cipher`、`security.aead` |
| **2** | `data` | `collections`、`text`、`encoding`、`math`、`simd.bytes`、`logic`、`io`、`time`、`sync`、`net.url`、`sys.interrupt`、`configuration`、`math.frameworks.msfs.key_symbols`、`id`、`base.{semver, semver_constraint, glob, string_distance, data, log, retry, coinductive}` |
| **3** | `runtime` | `async`、`concurrency`、`runtime`（`runtime.thread`、`runtime.pool` を含む）、`context`、`control`、`tracing`、`metrics`、`signal`、`sys.signal`、`cache`、`action`、`eval`、`math.{distributed, random_vec, stack_model}`、`theory_interop.coord` |
| **4** | `language-services` | `meta`、`cog`、`proof`、`verify`、`archive`、`script`、`diagnostics` |
| **5** | `domain` | `database`、`net`、`security`、`term`、`shell`、`cli`、`mesh`、`storage`、`math.{frameworks, foundations}`、`cache.adapters`、`redis`、`protobuf`、`search`、`compress`、`money`、`architecture`、`theory_interop` |
| **5.5** | `integration-client` | `security.spiffe.workload_api`、`security.x509.{crl_client, ocsp_client, verifier}`、`security.{sigstore, tuf, oidc, transparency_log, secrets}`、`mesh.xds.client`、`mesh.k8s` |

**リング則（ring law）：** リング *N* 内のモジュールは、*N* より厳密に小さいリングにのみ依存できます。2 つのリングが*結合的（cohesive）*とマークされているのは、それらの内部の相互依存が偶発的ではなく本質的であるためです。Ring 0 では `Maybe` ↔ `Result` および `base` ↔ `intrinsics` / `collections.list` が 1 つの不可分な言語語彙を形成し、Ring 1 では futex ベースの `sync.atomic` が `sys` を呼び出す一方で `sys` の初期化がアトミック演算を使用し、また `intrinsics.lowlevel` が `sys` の CPU 機能テーブルを読み取る一方で `sys` が組み込み関数上に構築されています。

**配置はトピックではなく実際の依存エッジに従います：**

- **Ring 0 の言語語彙：** `collections.{list, map, set, slice}` と `text.{text, char, binary64}` は、`base` とプレリュードが直接それらに依存するため Ring 0 に配置され、`collections` の残りの部分（B 木、デック、LRU キャッシュ、ブルームフィルタ）および `text`（正規表現、フォーマッタ）は Ring 2 に留まります。
- **Ring 0.5 の依存フリー契約：** `context.random` と `base.serde` は Ring 0 の型のみを用いてプロトコルと `context` シグネチャを宣言しており、Ring 2 の数学およびエンコーディングモジュールが Ring 3 のサービスへ上向きに依存することなくそれらを参照できるようにします。
- **Ring 1 のプラットフォーム境界：** `sys`、`mem`、`target`、`sync.atomic`、`intrinsics.lowlevel`、ポータブル `simd`、値レベルの `net.addr`、および `base.env` が OS およびハードウェア境界を形成します。より上位のバイトスキャンを行う `simd.bytes`、`net.url`、および `sys.interrupt` は Ring 2 に、`sys.signal` は Ring 3 に配置されます。
- **Ring 1.5 のバイトプリミティブ：** ダイジェスト、MAC、エントロピー、定数時間演算、楕円曲線、KDF（`hkdf`、`pbkdf2`）、暗号、および AEAD は Ring 2 および Ring 5 より下に位置し、`collections`、`encoding`、`cog`、および TLS/QUIC が `security` スタック全体へ上向きに依存しないようにしています。
- **Ring 3 のランタイムサービス：** `runtime.thread`、`runtime.pool`、`signal`、および `sys.signal` は `async` および `runtime` とともに Ring 3 に配置される一方、ネットワーク経由のクライアント側（`sigstore`、`tuf`、`oidc`、`secrets`、`x509` 失効クライアント、`spiffe.workload_api`、`mesh.xds.client`、`mesh.k8s`）は `net` より上の Ring 5.5 に配置されます。

完全なリング則、宣言された例外、および CI 強制ルールの詳細については、[標準ライブラリリングアーキテクチャ](/ja/docs/architecture/stdlib-ring-architecture)を参照してください。

## セマンティック重視の型 — チートシート {#semantic-honest-types-the-cheat-sheet}

| こちらを使う | こちらではない（他言語での表記） |
| --- | --- |
| `List<T>` | `Vec<T>`, `vector<T>`, `ArrayList<T>` |
| `Text` | `String`, `str` |
| `Map<K, V>` | `HashMap<K, V>`, `dict`, `std::map` |
| `Set<T>` | `HashSet<T>`, `set<T>` |
| `BTreeMap<K, V>` | `TreeMap<K, V>`, `std::map` |
| `Heap<T>` | `Box<T>`, `unique_ptr<T>` |
| `Shared<T>` | `Arc<T>`, `Rc<T>`, `shared_ptr<T>`（アトミック参照カウント；CBGR 追跡対象） |
| `Cow<T>` | `Cow<T>`（コピーオンライト借用、変更時に所有権化） |
| `Maybe<T>` | `Option<T>` |
| `Result<T, E>` | `Result<T, E>`, `expected<T, E>` |
| `Deque<T>` | `VecDeque<T>`, `deque<T>` |
| `BinaryHeap<T>` | `BinaryHeap<T>`, `priority_queue<T>` |

## 命名規則 {#naming-conventions}

- **型：** `UpperCamelCase`（`List`、`MutexGuard`、`PanicReport`）。
- **プロトコル：** `UpperCamelCase`、動詞またはケイパビリティを表す形（`Clone`、`Display`、`Iterator`、`Read`）。
- **関数とメソッド：** `snake_case`。
- **定数：** `UPPER_SNAKE_CASE`。
- **モジュール：** `lower_snake_case`。

## ランタイムと外部依存関係 {#zero-ffi}

標準ライブラリは Verum で記述されており、その VBC（Verum バイトコード）組み込み関数はインタープリタハンドラ（Tier 0）またはネイティブターゲットコード（Tier 1）へローワリングされます。生成された AOT プログラムは、文書化された macOS `libSystem` ABI 以外の libc 依存を持たずに OS 直接インターフェースをターゲットとします。すなわち、Linux および FreeBSD では直接システムコール、macOS では `libSystem.B.dylib`、Windows では `kernel32.dll` + `ntdll.dll` です。生成される一部のランタイムパスには、その境界に対する既知の違反がまだ残っています。ホスト CLI およびインタープリタはベースライン OS ライブラリをリンクする場合がありますが、追加のサードパーティインストールなしでクリーンなサポート対象 OS 上で自己完結して動作します。

境界契約の全体像については、[AOT libc 非依存アーキテクチャ](/ja/docs/architecture/no-libc-architecture)および[クロスコンパイル要件](/ja/docs/tooling/build-system#cross-compilation)を参照してください。

## ランタイム可用性とプラットフォーム上の注意点 {#tier-specific-availability}

**53 個のトップレベルモジュール**すべてが埋め込みの `runtime.vbca` アーカイブへ問題なくコンパイルされます。実行時における個々のサブモジュールの可用性は、ターゲット OS/アーキテクチャのゲート、ランタイムプロファイル、および現在のランタイムバインディングのカバレッジに依存します。

### ランタイムプロファイル（`@cfg(runtime = "...")`） {#runtime-profiles-cfg-runtime}

標準ライブラリは 6 つのランタイムプロファイルを中心に構成されています。

| プロファイル | 非同期エグゼキュータ | ヒープ | スレッド | 主なターゲット |
| --- | --- | --- | --- | --- |
| `full` | ワークスティーリング | システムアロケータ | OS スレッド | サーバー、CLI、デスクトップアプリ |
| `single_thread` | 協調的 | システムアロケータ | シングルスレッド | WASM、シングルコアホスト |
| `no_async` | なし（ブロッキング I/O） | システムアロケータ | OS スレッド | 同期バッチツール |
| `no_heap` | 協調的 | スタック / 固定アリーナ | シングルスレッド | リアルタイム、安全性重視システム |
| `embedded` | なし | スタック / 固定アリーナ | シングルスレッド | マイクロコントローラ、ベアメタル |
| `no_runtime`（`"none"`） | スタブ | なし | シングルスレッド | フリースタンディング / OS ランタイムなし |

:::note{title="現在のプロファイル選択動作"}
デフォルトの `runtime.vbca` アーカイブのベイク処理では、`embedded` および `none`（`no_runtime`）モジュール（`core/sys/embedded.vr` および `core/sys/no_runtime.vr`）を除外し、残りのプロファイルをまとめてコンパイルします。`verum.toml` や CLI フラグからカスタム `@cfg(runtime = "...")` プロファイルを選択する機能は `verum build` にはまだ組み込まれていません。詳細は[ランタイムプロファイル](/ja/docs/architecture/runtime-tiers#axis-3-runtime-profiles)を参照してください。
:::

### プラットフォーム限定（`@cfg`）サブツリー {#platform-gated-cfg-subtrees}

| サブツリー | ゲート | 注記 |
| --- | --- | --- |
| `core.signal` | `@cfg(any(target_os = "linux", target_os = "macos"))` | Unix シグナルストリーム専用。 |
| `core.sys.{linux, darwin, windows}` | `@cfg(target_os = "...")` | OS 固有のシステムコール / ABI バインディング。 |
| `core.sys.{embedded, no_runtime}` | `@cfg(runtime = "embedded")` / `@cfg(runtime = "none")` | フリースタンディング向けスタックアロケータおよびランタイムなしスタブ。 |
| `core.intrinsics.lowlevel.{x86_64, aarch64}` | `@cfg(target_arch = "...")` | アーキテクチャ固有の組み込み関数。`@llvm_only` 項目には Tier 1 AOT が必要です。 |
| `core.term.raw.{termios, wincon}` | `@cfg(any(target_os = "linux", target_os = "macos"))` / `@cfg(target_os = "windows")` | プラットフォーム別の生ターミナルバックエンド。 |

### 純粋 Verum ドメイン実装と残りの部分的なローワリング {#pure-verum-domain-implementations-and-remaining-partial-lowerings}

`runtime.vbca` に直接コンパイルされる純粋 Verum ドメイン実装には以下が含まれます：

- **`core.security`**：純粋 Verum による BLS12-381 ペアリングおよびしきい値署名、ML-KEM（FIPS 203）、ML-DSA（FIPS 204）、SLH-DSA / SPHINCS+（FIPS 205）、Halo2 + KZG10、STARK + FRI、SPIFFE Workload API（Unix ドメインソケット上の gRPC/HTTP/2）、およびシークレットクライアント。
- **`core.net`**：純粋 Verum による QUIC（`core.net.quic`）および HTTP/3（`core.net.h3`、`core.net.http3`）トランスポートスタック、フレーミング、QPACK、ならびに TLS 1.3 レコード／ハンドシェイク層。
- **`core.mesh`**：純粋 Verum による Envoy xDS v3 ADS クライアント（`core.net.http2` + `core.protobuf.wire` 上の `core.mesh.xds.client`）および Kubernetes REST / Gateway API v1 クライアント（`core.net.http1_client` + `core.net.tls` + `core.encoding.json` 上の `core.mesh.k8s`）。

残りの部分的なランタイムローワリング：

| モジュール | 部分的なサブツリー | 現在のステータス |
| --- | --- | --- |
| [`core.math`](/ja/docs/stdlib/math) | [`core.math.cubical`](/ja/docs/reference/meta-functions#empty-face-glue) | 空の面では `@builtin_glue_empty` が大域的な基底値を保存し、`@builtin_unglue` がその値を返します。空でない面での構成には対応していません。 |
| [`core.net`](/ja/docs/stdlib/net) | `core.net.quic.transport.batch_io` | オプションの OS バッチ UDP（`sendmmsg`/`recvmmsg`）高速パス組み込み関数は一部未完のままですが、標準の単一データグラム QUIC I/O は純粋 Verum で動作します。 |

特定のバックエンドパスに依存する前に、[ステータス規約](/ja/docs/stdlib/status-convention)および各モジュールのステータスパネルを確認してください。

## 標準ライブラリの閲覧 {#browsing-the-stdlib}

```bash
verum doc --open                   # 現在のプロジェクトの HTML ドキュメントを生成して開く
verum doc --format json            # 機械可読な出力
```

:::warning{title="サポートされている verum doc フラグ"}
`verum doc` はドキュメントコメントから現在のプロジェクト（`verum.toml` + `src/`）のドキュメントを生成し、位置引数のモジュール名は受け付けず、`--open`、`--format`、`--no-deps`、および `--document-private-items` をサポートしています。`verum api` サブコマンドや `verum doc` の `--search` フラグは存在しません。標準ライブラリのソースコードは `core/` にあります。
:::

## 標準ライブラリステータスバッジシステム {#stdlib-status-badge-system}

モジュールのステータスパネルはその適合性カバレッジを要約したものです。API とバックエンドの詳細、および既知の制限事項と併せてステータスをお読みください。インタープリタでの実行結果はネイティブでの同等性を確立するものではなく、コンストラクタの成功はクリーンアップやライフサイクルの正当性を確立するものではありません。

### ステータスキーワード {#status-keywords}

[ステータス規約](/ja/docs/stdlib/status-convention#status-keywords)が各ラベルを定義しています。`unaudited` はそのサーフェスに対して適合性評価が公開されていないことを意味し、適合性インベントリではこれを `undocumented` と呼びます。`unverified` は合格または不合格の結果が主張されていないことを意味します。

### カバレッジの詳細 {#coverage-details}

パネルにはカバーされている API の説明や、領域別の具体的な制限事項が記載される場合があります。モジュール本文およびリンクされた適合性監査が再現手順と実行スコープを提供します。モジュール表はライフサイクル宣言、バックエンドカバレッジ、およびテストスイートの有無を区別しており、これらはそれぞれ独立した事実です。

### ステータスの更新 {#updating-status}

カバレッジを変更するには、そのモジュールの適合性監査における証拠が必要であり、その後にインベントリとこのリファレンスを更新します。ラベル単体で新しい動作が確立されるわけではありません。[更新手順](/ja/docs/stdlib/status-convention#update-procedure)を参照してください。
