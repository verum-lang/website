---
sidebar_position: 1
title: 標準ライブラリ概要
description: "Verum ドキュメント：標準ライブラリ概要。"
locale: "ja"
canonicalId: "stdlib/overview"
canonicalSha256: "7d6498031071e8fe"
slug: "/ja/docs/stdlib/overview"
---

# 標準ライブラリ概要 {#standard-library-overview}

Verum の標準ライブラリである `core` は Verum 自身で記述されています。意味論的に誠実な型、並行処理プリミティブ、I/O、ネットワーク、数学機能、および pure-Verum 製の数学ライブラリ（libc の `libm` を置き換えるもの）を提供します。

## 階層型アーキテクチャ {#layered-architecture}

この階層構造は単なる説明ではなく、**データとして定義され、強制されています**。`core/rings.toml` が各モジュールに属するリングを宣言し、`scripts/ci/check_core_rings.py` がすべての PR で実際の `mount` グラフをそれに対して計測します。

チェックアウトを検証するには、リングチェックを実行してください。

```sh
python3 scripts/ci/check_core_rings.py
```

ルートマウントは、`core/mod.vr` 内の再エクスポート集合全体への依存としてカウントされます。ルートマウントによって上位方向への依存が生じる場合は、下位リングで選択的なモジュールマウントを使用してください。以下のリング宣言が、許可される依存の方向を定めています。

```
Ring 5.5  integration-client  クライアント側: sigstore, tuf, oidc,
                              spiffe.workload_api, x509 revocation clients
Ring 5    domain              net, security, database, storage, term, cli,
                              shell, mesh, redis, search, compress, money,
                              protobuf, architecture, theory_interop
Ring 4    language-services   meta, cog, proof, verify, archive, script,
                              diagnostics
Ring 3    runtime             async, runtime, concurrency, context, control,
                              tracing, metrics, signal, cache, action, eval
Ring 2    data                collections, text, encoding, math, simd, logic,
                              io, time, sync, configuration, id
Ring 1.5  byte-primitive      hash, mac, random, subtle,
                              security.{ecc, cipher, aead, kdf}
Ring 1    platform            sys, mem, target  (cohesive)
Ring 0    primitive           base, types, intrinsics,
                              collections.{list, map, set}, text.text  (cohesive)
```

**規則：** リング N のモジュールは、N より下位のリングにのみ依存します。*cohesive*（結合的）とマークされたリングは、設計上メンバー同士が相互に依存する 1 つの層です。たとえば `Maybe.ok_or → Result` と `Result.ok → Maybe` は対になる変換であり、ブロックするアトミック操作はシステムコールそのものであり、システムコール層はアトミック操作なしには初期化できません。どちらの辺を切っても片側を複製するだけで改善にはならないため、結合性（cohesion）を宣言し、循環チェックはそれらのリングのみをスキップします。

**配置はトピックではなく計測結果に従います。** これにより読者が気づく帰結が 2 つあります。

* `List`、`Map`、`Set`、および `Text` は `collections` や `text` ではなくリング 0 に配置されています。これらは言語そのものの語彙であり、`base` が 384 か所で使用し、`collections/list.vr` は `base` に依存しているため、真の相互依存関係にあります。`collections` の残り（btree、deque、lru、bloom）と `text` の残り（regex、formatter）はリング 2 です。
* ダイジェスト、MAC、エントロピー、定数時間演算、ならびに暗号、AEAD、楕円曲線、KDF は `security` の下位であるリング 1.5 に配置されています。これらはバイト列に対する計算であり、Bloom フィルタに必要なのはハッシュであって暗号スタックへの依存ではなく、TLS は AEAD なしにパケットを暗号化できません。

親モジュールのリングが適切でない場合、サブモジュールが独自のリングを持つことがあります。たとえば `runtime.{thread, pool}` は非同期ランタイムの**基盤**であるためリング 2 にあり、`runtime.{spawn, supervisor}` は非同期ランタイムの**上に**構築されるためリング 3 にあります。

## トップレベルモジュール {#top-level-modules}

| モジュール | 目的 |
|--------|---------|
| [`base`](/ja/docs/stdlib/base) | `Maybe`、`Result`、`Iterator`、演算子プロトコル、panic、環境 |
| [`collections`](/ja/docs/stdlib/collections) | `List`、`Map`、`Set`、`Deque`、`BinaryHeap`、`BTreeMap`、`BTreeSet` |
| [`text`](/ja/docs/stdlib/text) | `Text`、`Char`、フォーマット、正規表現、タグ付きリテラル |
| [`mem`](/ja/docs/stdlib/mem) | CBGR（ケイパビリティ付き世代参照）アロケータ、`Heap`、`Shared`、参照プリミティブ |
| [`intrinsics`](/ja/docs/stdlib/intrinsics) | コンパイラ組み込み関数（SIMD、アトミック、メモリ、CPU） |
| [`hash`](/ja/docs/stdlib/hash) | 保証内容で分類されたダイジェスト：`checksum` / `fast` / `crypto` / `legacy` |
| [`mac`](/ja/docs/stdlib/mac) | 鍵付き認証 — HMAC、Poly1305 |
| [`random`](/ja/docs/stdlib/random) | `secure`（プラットフォーム CSPRNG）と `deterministic`（再現可能） |
| [`subtle`](/ja/docs/stdlib/subtle) | 定数時間比較、最適化で消えないゼロ化 |
| [`id`](/ja/docs/stdlib/id) | 一意識別子 — UUID、ULID、NanoID、Snowflake |
| [`io`](/ja/docs/stdlib/io) | ファイル、パス、標準入出力、プロセス、`Read`/`Write` プロトコル |
| [`time`](/ja/docs/stdlib/time) | `Duration`、`Instant`、`SystemTime`、タイマー |
| [`sys`](/ja/docs/stdlib/sys) | V-LLSI カーネルブートストラップ（直接システムコール） |
| [`term`](/ja/docs/stdlib/term) | 7 層 TUI フレームワーク |
| [`async`](/ja/docs/stdlib/async) | `Future`、`Task`、`Channel`、エグゼキュータ、ジェネレータ |
| [`sync`](/ja/docs/stdlib/sync) | アトミック、ミューテックス、rwlock、condvar、バリア |
| [`runtime`](/ja/docs/stdlib/runtime) | ランタイム設定、スーパービジョンツリー |
| [`net`](/ja/docs/stdlib/net) | TCP、UDP、HTTP、TLS、DNS |
| [`math`](/ja/docs/stdlib/math) | pure-Verum 数学（libm 代替）、線形代数、自動微分、テンソル、ニューラルネットワーク |
| [`simd`](/ja/docs/stdlib/simd) | ポータブルな SIMD 型と演算 |
| [`meta`](/ja/docs/stdlib/meta) | コンパイル時プログラミング（トークン、AST、クォート、リフレクション） |
| [`proof`](/ja/docs/stdlib/proof) | 証明付きコード、リフレクションプロトコル |
| [`theory_interop`](/ja/docs/stdlib/theory-interop) | 理論レジストリ、変換、整合性監査、JSON-RPC 相互運用プロトコル |
| [`context`](/ja/docs/stdlib/context) | スコープ、プロバイダ、コンテキスト層 |
| [`security`](/ja/docs/stdlib/security) | セキュリティラベル、リージョン |
| [`database`](/ja/docs/stdlib/database) | SQLite（「loom」— pure-Verum 再実装）、Postgres、MySQL アダプタ；アフィン型 `Transaction`、オンラインバックアップ、フック、型付きプラグマ、BLOB I/O、`LISTEN/NOTIFY`、COPY |
| [`action`](/ja/docs/stdlib/action) | AC/OC 双対性 — アーティキュレーション、イナクトメント、ε-プリミティブ、モナド、ルーディクス |
| [`architecture`](/ja/docs/stdlib/architecture) | ATS-V アーキテクチャ型システム — 正規型、アンチパターン、MTAC |
| [`archive`](/ja/docs/stdlib/archive) | 単一のパッケージングファンクタの下での tar / zip / ar / cpio；`compress` と合成可能 |
| [`cache`](/ja/docs/stdlib/cache) | `CacheBackend` プロトコル + アダプタ（現在は Redis） |
| [`cli`](/ja/docs/stdlib/cli) | 型付き引数プロトコル、`AppBuilder`、コンビネータパーサ、sysexits コード |
| [`cog`](/ja/docs/stdlib/cog) | マニフェスト解析、`.vbca` 読み込み、Ed25519 署名、依存関係解決 |
| [`compress`](/ja/docs/stdlib/compress) | gzip / deflate / zlib / brotli / zstd / lz4 を扱う単一の `Codec` |
| [`concurrency`](/ja/docs/stdlib/concurrency) | π 計算プロセスとセッション型 |
| [`configuration`](/ja/docs/stdlib/configuration) | TOML、YAML、JSON、INI、環境変数間での解析・検証・変換・マージ |
| [`control`](/ja/docs/stdlib/control) | 限定継続 — `shift` / `reset` |
| [`encoding`](/ja/docs/stdlib/encoding) | JSON、CBOR、MessagePack、Base64、hex、PEM、JCS、varint、DER |
| [`eval`](/ja/docs/stdlib/eval) | Call-by-push-value 項代数 |
| [`logic`](/ja/docs/stdlib/logic) | 様相論理（Kripke）と線形論理 — セッション型のメタ理論 |
| [`mesh`](/ja/docs/stdlib/mesh) | サービスメッシュ — Envoy xDS、Kubernetes Gateway API |
| [`metrics`](/ja/docs/stdlib/metrics) | ロックフリーカウンタ / ゲージ / ヒストグラム、Prometheus テキスト形式 |
| [`money`](/ja/docs/stdlib/money) | ISO 4217 補助単位、通貨対応演算、公平分割 |
| [`protobuf`](/ja/docs/stdlib/protobuf) | 正規 Protocol Buffers ワイヤフォーマット、ストリーミングリーダー |
| [`redis`](/ja/docs/stdlib/redis) | RESP3 クライアント、コマンド、pub/sub、ストリーム、トランザクション、スクリプティング |
| [`script`](/ja/docs/stdlib/script) | ホストプログラムがインプロセスで Verum スクリプトをコンパイル・実行 |
| [`search`](/ja/docs/stdlib/search) | `SearchIndex` プロトコル + アダプタ（現在は MeiliSearch） |
| [`shell`](/ja/docs/stdlib/shell) | `sh#"…"` リテラル、型付きパイプライン、Git / Docker コマンド DSL |
| [`storage`](/ja/docs/stdlib/storage) | `ObjectStore` プロトコル + アダプタ（現在は S3 互換） |
| [`tracing`](/ja/docs/stdlib/tracing) | スパン、サンプラー、プロセッサ、エクスポータ、W3C Trace Context |
| [`types`](/ja/docs/stdlib/types) | 多相カインド、QTT、2LTT — 検証器が基盤とする語彙 |
| [`verify`](/ja/docs/stdlib/verify) | ユーザーコード向けのファーストクラス API としての検証 |


この表は各ライブラリモジュールを API リファレンスへリンクしています。`core/target` はライブラリモジュールではなくビルド成果物を格納します。

## 意味論的に誠実な型 — チートシート {#semantic-honest-types-the-cheat-sheet}

| これを使う | これではない（他言語での名称） |
|----------|------------------------------|
| `List<T>` | `Vec<T>`, `vector<T>`, `ArrayList<T>` |
| `Text` | `String`, `str` |
| `Map<K,V>` | `HashMap<K,V>`, `dict`, `std.map` |
| `Set<T>` | `HashSet<T>`, `set<T>` |
| `BTreeMap<K,V>` | `TreeMap<K,V>`, `std.map` |
| `Heap<T>` | `Box<T>`, `unique_ptr<T>` |
| `Shared<T>` | `Arc<T>`, `Rc<T>`, `shared_ptr<T>`（アトミック参照カウント；CBGR 追跡対象） |
| `Cow<T>` | `Cow<T>`（書き込み時コピー借用、変更時所有） |
| `Maybe<T>` | `Option<T>` |
| `Result<T, E>` | `Result<T, E>`, `expected<T, E>` |
| `Deque<T>` | `VecDeque<T>`, `deque<T>` |
| `BinaryHeap<T>` | `BinaryHeap<T>`, `priority_queue<T>` |

## 命名規則 {#naming-conventions}

- 型：`UpperCamelCase`（`List`、`MutexGuard`）。
- プロトコル：`UpperCamelCase`、動詞的な表現（`Clone`、`Display`、`Iterator`）。
- 関数：`snake_case`。
- 定数：`UPPER_SNAKE_CASE`。
- モジュール：`lower_snake_case`。

## ランタイムと外部依存関係 {#zero-ffi}

標準ライブラリのソースは Verum で書かれていますが、その組み込み関数（intrinsic）にはインタープリタまたはネイティブ実装が必要です。生成された AOT プログラムは、Linux/FreeBSD では直接システムコール、macOS では libSystem、Windows では kernel32/ntdll を使用しなければなりません。出力されるランタイムパスの一部では、まだこの libc 非依存境界に違反している箇所が残っています。ホスト CLI とインタープリタは libc や他の基本システムライブラリを使用できますが、別途インストールされたサードパーティ依存関係なしにクリーンなサポート対象 OS 上で動作しなければなりません。Verum で API を記述したというだけでは、どちらの成果物の依存関係も保証されません。

詳細は [AOT libc 非依存の現状とホスト互換性要件](/ja/docs/architecture/no-libc-architecture) および [クロスコンパイル要件](/ja/docs/tooling/build-system#cross-compilation) を参照してください。コンパイラのビルドツール、ホストデプロイ依存関係、AOT リンク入力、および明示的に要求された外部ライブラリは個別に考慮する必要があります。

## `core` と `std` — アロケータ境界 {#core-vs-std-the-allocator-boundary}

標準ライブラリは**アロケータの境界**で 2 つに分かれています。

- **`core`**（これが*ルート* cog です）は**アロケータ非依存**です。`Heap<T>`、`Shared<T>`、動的な `List<T>`、ヒープ確保された `Text` を持ちません。すべてがスタックまたは静的記憶域に置かれます。`core` は 16 KiB のイメージ予算しかないベアメタルターゲットにもリンクできるライブラリです。
- **`std`**（インポートでは `core.*` とも記述されます）はそれ以外のすべてです — CBGR（ケイパビリティ付き世代参照）アロケータ、`List`、`Map`、`Set`、`Text`、非同期ランタイム、IO、ネットワーク、TUI、テンソルなどが含まれます。`std` は `core` に依存し、`core` はコンパイラ組み込み関数以外の何にも依存しません。

| 機能 | `core` に含まれる | `std` に含まれる |
|---------|-----------|----------|
| プリミティブ（`Int`、`Float`、…） | ✓ | — |
| `Maybe<T>`、`Result<T, E>`、`Ordering` | ✓ | — |
| `Eq`、`Ord`、`Hash`、`Clone`、`Copy`、`Default`、`Debug`、`Display`、`Drop`、`Send`、`Sync`、`Sized` | ✓ | — |
| 演算子プロトコル（`Add`、`Sub`、…、`Try`） | ✓ | — |
| `MaybeUninit<T>`、`@intrinsic("...")` | ✓ | — |
| panic 処理（abort ベース） | ✓ | — |
| `Heap<T>`、`Shared<T>`、`Weak<T>` | — | ✓ |
| `List<T>`、`Text`、`Map<K,V>`、`Set<T>` | — | ✓ |
| 非同期ランタイム、チャネル、タイマー | — | ✓ |
| IO、ネットワーク、TLS、DNS | — | ✓ |
| `math`、`simd`、`tensor`、`gpu` | — | ✓ |

組み込みターゲットおよび `no_heap` ターゲットは自動的に `core` のみでコンパイルされます。`std` 専用モジュールを `mount` しようとすると、難解なリンクエラーではなく、プロファイルの不一致を明示するコンパイル時エラーが発生します。

## ティア別の利用可否 {#tier-specific-availability}

一部の標準ライブラリ機能には、それをサポートするランタイムが必要です。

| ランタイム種別 | 非同期 | ヒープ | スレッド |
|--------------|-------|------|---------|
| `full` | ✓ | ✓ | ✓ |
| `single_thread` | ✓ | ✓ | 1 |
| `no_async` | 同期コードへコンパイル | ✓ | 任意 |
| `embedded` | 不可 | スタックのみ | 1 |
| `no_runtime` | スタブ | 不可 | 1 |

`verum.toml` で設定します：

```toml
[runtime]
kind = "full"
```

## 標準ライブラリの閲覧 {#browsing-the-stdlib}

```bash
$ verum doc --open core                # ドキュメントを生成して開く
$ verum doc --format json              # 機械可読な出力
$ verum doc --search "Iterator"        # 未実装 — 下の注記を参照
$ verum api --signature "fn map"       # 未実装 — 下の注記を参照
```

:::warning{title="`verum api` は存在しません"}
確認済み：`verum api --help` は `error: unrecognized subcommand` を返し、`verum doc --search` は `error: unexpected argument '--search' found` を返します。いかなる種類の検索機能も存在しません。`verum doc` はドキュメントを生成するもので（`--open`、`--format`、`--no-deps`、`--document-private-items`）、出荷されている中でこれに最も近い機能です。
:::

ソースコードは `core/` にあります。

## 標準ライブラリステータスバッジシステム {#stdlib-status-badge-system}

モジュールのステータスパネルは、その適合性カバレッジを要約したものです。ステータスは、API やバックエンドの詳細および既知の制限事項とあわせて読んでください。インタープリタでの結果はネイティブとの同等性を証明するものではなく、コンストラクタの成功はクリーンアップやライフサイクルの正当性を証明するものではありません。

### ステータスキーワード {#status-keywords}

[ステータス規約](/ja/docs/stdlib/status-convention#status-keywords) が各ラベルを定義しています。`unaudited` はそのサーフェスに対して適合性評価が公開されていないことを意味し、適合性インベントリではこれを `undocumented` と呼びます。`unverified` は合格または不合格の結果のいずれも主張されていないことを意味します。

### カバレッジの詳細 {#coverage-details}

パネルには、カバーされている API を記述し、領域ごとの具体的な制限事項を列挙する場合があります。モジュール本文およびリンクされた適合性監査が、再現範囲と実行スコープを示します。モジュールの表では、ライフサイクル宣言、バックエンドカバレッジ、およびテストスイートの有無を区別します。これらは別個の事実です。

### ステータスの更新 {#updating-status}

カバレッジを変更するには、そのモジュールの適合性監査における証拠が必要であり、その後にインベントリと本リファレンスを更新します。ラベルだけで新しい振る舞いが確立されるわけではありません。[更新手順](/ja/docs/stdlib/status-convention#update-procedure) を参照してください。
