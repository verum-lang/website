---
sidebar_position: 1
title: "Weft — 検証可能なサーバフレームワーク"
description: "Service / Layer / Handler / Router、トランスポート、篩型ルート、スーパーバイザ統合、決定論的シミュレーション、WASM フィルタ、および SPIFFE アイデンティティ。"
status: partial
status_detail: "アンブレラの core-tests/net/weft および専用サブモジュールスイート（adaptive、arena_pool、backpressure、bufpool、connection、dst、error、h3_conversion、h3_priority、handler、health、http3、listener、refined_routes、router、service、spiffe、transport）がインタプリタ下で通過しています。エンドツーエンドのネイティブリスナー／シャットダウンサービングおよび AOT パリティには個別の検証が必要です。"
locale: "ja"
canonicalId: "stdlib/net/weft/overview"
canonicalSha256: "9991f14f5a8b119d"
slug: "/ja/docs/stdlib/net/weft/overview"
---

# `core.net.weft` — Weft サーバフレームワーク {#core-net-weft-weft-server-framework}

Weft（`core/rings.toml` における **Ring 5 — domain**）は、Verum の型付き HTTP サーバおよびミドルウェアフレームワークです。合成可能な `Service`/`Layer` パイプラインと基数木ルーティングに、述語検証付きパスバリデーション（`refined_routes`）、ピュア Verum による SPIFFE JWT-SVID および X.509-SVID 認証（`spiffe`）、ミドルウェアに対するコンパイラ推論の計算特性、OTP スタイルのスーパービジョン（`core.runtime.supervisor`）、およびナーサリースコープのリクエストタイムアウト（`core.net.weft.timeout`）を備えたキャンセル対応の接続単位パイプラインを組み合わせています。

:::caution{title="リスナーおよびシャットダウンのカバー範囲"}
焦点を絞ったインタプリタ制御およびネイティブ制御では、`Shared<AtomicBool>` と `Shared<AtomicInt>` を通じて格納された状態が保持されます。これらのアトミックチェックは、完全なリスナー、キャンセル、またはシャットダウンのライフサイクルを確立するものではありません。

インタプリタの HTTP 制御はバイナリレスポンス、ヘッダデッドライン、および読み取り前のキャンセルをカバーしています。ミューテックスガードのライフタイムは未完成のままであり、ネイティブのキャンセル伝播およびエンドツーエンドのサービングには別途検証が必要です。以下の API はこれらの制限に従う契約として扱ってください。[非同期バックエンドのカバー範囲](/ja/docs/stdlib/async#backend-coverage) および [ガードライフタイム](/ja/docs/language/async-concurrency#mutex-rwlock) を参照してください。
:::

## Weft コンポーネントの選択 {#choosing-a-weft-component}

| 用途 | サブモジュール | 主な API |
| --- | --- | --- |
| HTTP メソッド、パスパラメータ、ネストされたプレフィックス、およびフォールバックのルーティング | `core.net.weft.router` | `Router`、`.route()`、`.get()`/`.post()`、`.nest()`、`.fallback()` |
| コンパイル時／実行時の篩条件に対するパスパラメータの検証 | `core.net.weft.refined_routes` | `PathRefinement<T>`、`int_between`、`text_one_of`、`slug`、`refined_path_int` |
| 型付きハンドラ、エクストラクタ、およびレスポンスペイロードの構築 | `core.net.weft.{handler, response_ext, json_extractor}` | `Handler`、`WeftRequest`、`resp_ok`、`resp_text`、`resp_json`、`Json<T>` |
| ミドルウェアレイヤー、タイムアウト、および負荷制限（ロードシェディング）の合成 | `core.net.weft.{service, timeout, backpressure, adaptive}` | `Layer`、`ServiceBuilder`、`TimeoutLayer`、`LoadShedLayer`、`ConcurrencyLimitLayer`、`AdaptiveConcurrencyLayer` |
| SPIFFE JWT-SVID / X.509-SVID によるワークロード認証 | `core.net.weft.spiffe` | `SpiffeAuthLayer`、`TrustBundleProvider`、`validate_jwt_svid`、`validate_x509_svid` |
| 活性／準備状態プローブおよびテレメトリの公開 | `core.net.weft.{health, tracing, metrics}` | `Readiness`、`health_handlers`、`TracingLayer` |
| 実際のソケットやウォールクロックなしでの決定論的なサーバテスト | `core.net.weft.dst` | `TestClock`、`SeededRng`、`WeftSimulator` |

## アーキテクチャピラミッド {#architectural-pyramid}

```text
+-------------------------------------------------------------+
| L6  APPLICATION       user code: handlers, DI, business     |
+-------------------------------------------------------------+
| L5  HANDLER / EXTRACT async fn(...) using [...] + extractors|
+-------------------------------------------------------------+
| L4  SERVICE           Service<Req, Resp> + Layer            |
+-------------------------------------------------------------+
| L3  PROTOCOL          HTTP/1.1 / HTTP/2 / HTTP/3 / WS / RPC |
+-------------------------------------------------------------+
| L2  CONNECTION        Transport + FSM + CancellationToken     |
+-------------------------------------------------------------+
| L1  TRANSPORT         TcpStream / TlsStream / QuicStream    |
+-------------------------------------------------------------+
| L0  REACTOR           IoEngine: io_uring / kqueue / IOCP    |
+-------------------------------------------------------------+
| S   SUPERVISION       supervisor-tree wraps L0..L5          |
+-------------------------------------------------------------+
```

スーパービジョン（`S`）は直交しています。L0（リアクター）から L6（アプリケーション）までのあらゆるノードを、`fn main()` で宣言された OTP ツリーの監視対象子プロセスにできます。

## モジュールマップ {#module-map}

以下のサブモジュールはすべて `core.net.weft` アンブレラから再エクスポートされています（`core.net.http.{Response, StatusCode, Method, Headers, Version}` も同様です）：

### コアリクエスト、ルーティング＆パイプラインモジュール {#core-request-routing-pipeline-modules}

| サブモジュール | 専用ページ | 主な型と関数 |
| --- | --- | --- |
| `core.net.weft.service` | [Service & Layer](./service) | `Service<Req, Resp>`、アフィン `Permit`、`ready()`、`Layer<Inner>`、`ServiceBuilder<S>`、`Identity` |
| `core.net.weft.error` | [エラーモデル](./error) | `IntoResponse`、`WeftError`、`WeftErrorCategory`、`ExtractRejection` |
| `core.net.weft.handler` | [Handler & extractors](./handler) | `WeftRequest`、`Handler`、`Middleware`、アフィン `Next`、`catch_panic`、`FromRequest`、`PathParam<T>`、`QueryParam<T>`、`BodyBytes`、`BodyText`、`ClosureHandler` |
| `core.net.weft.router` | [Router](./router) | 基数木 `Router`：`route()`、`get()`/`post()`/`put()`/`delete()`/`patch()`、`nest()`、`fallback()`、`match_request()` |
| `core.net.weft.refined_routes` | [Refined routes](./refined_routes) | `PathRefinement<T>`、`int_between`、`text_one_of`、`slug`、`refined_path_int`、`refined_path_text` |
| `core.net.weft.transport` | [Transport](./transport) | `WeftTransport`、`WeftReadError`、`WeftReadFuture<T>`、`read_until`、具象 `TcpStream` 実装 |
| `core.net.weft.connection` | [Connection](./connection) | `ConnectionConfig`、`ConnError`、HTTP/1.1 keep-alive / チャンクパイプライン（`serve_http1`） |
| `core.net.weft.listener` | [Listener](./listener) | `ListenerConfig`、`ConnectionRunner`、`PlainHttp1Runner`、`accept_loop`、`Server<H>` |
| `core.net.weft.backpressure` | [Backpressure](./backpressure) | `ConcurrencyLimitLayer`、`RateLimitLayer`、`LoadShedLayer`、`CoDelLayer`、`WfqLayer` |
| `core.net.weft.adaptive` | [Backpressure](./backpressure) | `AdaptiveConcurrencyLayer`（Vegas アルゴリズム） |
| `core.net.weft.spiffe` | [SPIFFE identity](./spiffe) | `Principal`、`SpiffeAuthLayer<P>`、`TrustBundleProvider`、`AuthMode`、`AuthRejection`、`validate_jwt_svid`、`validate_jwt_svid_at`、`validate_x509_svid`、`validate_x509_svid_at` |
| `core.net.weft.dst` | [シミュレーションテスト](./dst) | `TestClock`、`SeededRng`、`SimNetworkConfig`、`TaskSchedule`、`SimConfig`、`WeftSimulator` |

### アプリケーション、プロトコル、テレメトリ＆リソースモジュール {#application-protocol-telemetry-resource-modules}

| サブモジュール | 役割 | 主な公開 API |
| --- | --- | --- |
| `core.net.weft.app` | 監視付きアプリビルダー | `WeftApp.new(handler)`、`with_max_connections`、`with_connection_config`、`bind(addr)`、`child_spec(name)` |
| `core.net.weft.response_ext` | レスポンスビルダー | `resp_status`、`resp_ok`、`resp_text`、`resp_json`、`resp_not_found`、`resp_bad_request`、`resp_internal_error`、`resp_with_header`、`resp_with_body_text`、`resp_with_body_bytes` |
| `core.net.weft.json_extractor` | 型付き JSON 抽出 | `Json<T>`、`JsonExtractorConfig`、`JsonDeserialize<T>`、`JsonExtractError`、`extract_json` |
| `core.net.weft.timeout` | リクエストデッドライン | `TimeoutLayer.{ms, secs, new}`、`TimeoutHandler<H>` |
| `core.net.weft.tls` | TLS 1.3 サービング | `core.net.tls` 上の `TlsTransport`、`TlsHttp1Runner`、`Server<H>.serve_tls(cfg)` |
| `core.net.weft.http2` | HTTP/2 平文 / フレーミング | `Http2Limits`（Rapid-Reset 上限）、`Http2cRunner<H>`、`Server<H>.serve_h2c(limits)`（prior-knowledge h2c スキャフォールド。現在は `501` を応答） |
| `core.net.weft.http3` / `h3` | HTTP/3 & QUIC サービング | `WeftQuicConfig`、`Http3WeftServer<H>`、`emit_streaming_response`、`WeftH3Config`、`WeftH3Server<H>`、`WeftH3RequestHandler<H>`、`h3_conversion`、`h3_priority`（`PrioritySlot`） |
| `core.net.weft.zero_rtt_gate` | 0-RTT リプレイ防御 | `ZeroRttGateLayer`（デフォルトは `ZeroRttPolicy.SafeMethodsOnly`：安全なメソッドを許可し、安全でない early-data リクエストを HTTP 425 で拒否；`RejectAll` はすべて拒否） |
| `core.net.weft.websocket` | WebSocket サーバ | RFC 6455 ハンドシェイク、継続フレーム再構成、自動 PONG、Close エコー、`WsServer<H>`、`WsHandler`、`WsSession` |
| `core.net.weft.rpc` | Connect / gRPC 互換 RPC | HTTP マッピング付き 17 種のステータスコード、`Router.rpc_unary(path, handler)` / `Router.rpc_unary_with_ct(...)` |
| `core.net.weft.health` | 活性＆準備状態プローブ | `Readiness`、`ReadinessCheck`、`ReadinessFlag`、`LivenessHandler`、`ReadinessHandler`、`health_handlers(readiness)` |
| `core.net.weft.tracing` | 分散トレーシング | W3C Trace Context 伝播、`TracingLayer` |
| `core.net.weft.metrics` / `metrics_otlp` | メトリクス＆OTLP エクスポート | Prometheus テキスト形式レジストリ、標準 RPS / レイテンシ / 接続メトリクス、OTLP/HTTP+JSON プッシュエクスポータ |
| `core.net.weft.arena_pool` | リクエスト単位のアリーナリース | `ArenaPool.acquire()` → ドロップ時にリセットして CBGR 世代を進める RAII `ArenaLease` |
| `core.net.weft.bufpool` | 固定スロットバイトスラブ | `BufferPool`、アフィン `BufferHandle`、`build_iovecs()`、任意の Linux `io_uring` 固定バッファ登録 |
| `core.net.weft.io_uring_accept` | accept 戦略選択 | `IoUringAcceptConfig`、`BlockingAcceptStrategy`、`MultiShotAcceptStrategy`、`select_accept_strategy` |
| `core.net.weft.wasm_filter` | WebAssembly フィルタフック | `WasmFilter.load_from_bytes` はヘッダ長と Wasm マジックを検証しリクエストを転送；モジュール実行およびリソース制限はまだ利用不可 |

リバースプロキシの耐障害性プリミティブ（`UpstreamPool`、`ActiveHealthChecker`、`LbPool`、`CircuitBreakerLayer`、`RetryLayer`、`RateLimiter`）については、[`core.net.proxy`](/ja/docs/stdlib/proxy) を参照してください。

## 活性と準備状態（`core.net.weft.health`） {#liveness-and-readiness-core-net-weft-health}

`health_handlers(readiness)` は活性（liveness）ハンドラと準備状態（readiness）ハンドラを返します。活性ハンドラはボディ `ok` とともに HTTP 200 を返します。準備状態ハンドラは、登録されたすべての `ReadinessCheck`（`is_ready()`、`name()`）が通過し、紐づけられたすべてのシャットダウントークンがアクティブな場合に HTTP 200 を返し、そうでなければ登録順に各チェックの名前とステータス（シャットダウン中は `draining=true` を前置）を添えて HTTP 503 を返します。

`readiness.add(check)` は依存関係を登録します（サスペンド中のプローブが登録をブロックしないよう、チェックのポーリング前にミューテックスが解放されます）。`clone_handle()` は状態を共有し、`bind_to_shutdown(&token)` は直ちに `token` の監視を開始します。

## クイックスタート {#quick-start}

実際のポートをバインドせずに、プロセス内で型付きレスポンス、篩付きパスバリデータ、およびミドルウェアレイヤーを構築します：

```verum
mount core.net.weft.{
    StatusCode, resp_ok, resp_text, resp_json,
    TimeoutLayer, LoadShedLayer,
    int_between, text_one_of,
};

fn main() {
    let ok = resp_ok();
    let txt = resp_text("hello weft".clone());
    let json = resp_json("{\"status\":\"ready\"}".clone());
    assert(ok.is_success());
    assert_eq(txt.status_code(), StatusCode.ok());
    assert_eq(json.status_code().code(), 200);

    let ver_rule = text_one_of("version", ["v1", "v2"]);
    let id_rule = int_between("id", 1, 1_000_000);
    let _timeout = TimeoutLayer.ms(5_000);
    let _shed = LoadShedLayer.with_retry_after(5);
    let _ = (ver_rule, id_rule);
}
```

## Hello world {#hello-world}

```verum
// verum.toml で `[runtime] async_scheduler = "work_stealing"` を設定してください。
mount core.net.weft.{Router, Method, WeftApp, WeftRequest, Handler, resp_ok, resp_text};
mount core.net.http.{Response, StatusCode};

type HelloHandler is ();
implement Handler for HelloHandler {
    type Error = StatusCode;
    async fn handle(&self, _req: WeftRequest) -> Result<Response, StatusCode> {
        Result.Ok(resp_ok())
    }
}

type EchoNameHandler is ();
implement Handler for EchoNameHandler {
    type Error = StatusCode;
    async fn handle(&self, req: WeftRequest) -> Result<Response, StatusCode> {
        match req.path_param(&"name") {
            Maybe.Some(name) => Result.Ok(resp_text(f"Hello, {name}!")),
            Maybe.None       => Result.Ok(resp_text("no name")),
        }
    }
}

async fn main() {
    let app = Router.new()
        .route("/", Method.Get, HelloHandler)
        .route("/hello/:name", Method.Get, EchoNameHandler);

    let outcome = match WeftApp.new(app).bind("0.0.0.0:8080") {
        Result.Ok(server) => server.serve().await,
        Result.Err(e)     => Result.Err(e),
    };
    if let Result.Err(e) = outcome {
        print(f"server stopped: {e}");
    }
}
```

:::note{title="Weft における HTTP レスポンスの構築"}
`core.net.weft` は `core.net.http.{Response, StatusCode, Method, Headers, Version}` を再エクスポートします。レスポンスは `Response.new(status)` に `.status(...)` / `.body(...)` / `.header(...)` を組み合わせるか、`core.net.weft.response_ext` の自由関数（`resp_ok()`、`resp_text(body)`、`resp_json(body)`、`resp_status(status)`、`resp_with_header`、`resp_with_body_text`、`resp_with_body_bytes`）を使って構築してください。`Response` 自体には `Response.ok(...)` や `Response.text(...)` といった静的コンストラクタはありません（`core.net.h3.request.H3Response` と混同しないでください）。
:::

## DI、バリデーション、ミドルウェアを備えた REST API {#rest-api-with-di-validation-and-middleware}

`.wrap(...)`（または `.layer` が `&L` を参照渡しで受け取る `ServiceBuilder.new(router).layer(&layer).build()`）を使って、`Router` の周囲に `Layer` 実装を合成します：

```verum
// verum.toml で `[runtime] async_scheduler = "work_stealing"` を設定してください。
mount core.net.weft.*;
mount core.context.standard.Config;
mount core.database.postgres.{PgAdapter, PgConfig};

type UserId is Int where |n| { n >= 1 };

type ApiError is
    | NotFound
    | Validation(Text)
    | Internal(Text)
    | Unauthorized;

implement IntoResponse for ApiError {
    fn into_response(self) -> Response {
        match self {
            ApiError.NotFound      => resp_not_found(),
            ApiError.Validation(m) => resp_with_body_text(resp_bad_request(), m),
            _                      => resp_internal_error(),
        }
    }
}

type GetUserHandler is ();

implement Handler for GetUserHandler {
    type Error = ApiError;
    async fn handle(&self, req: WeftRequest) -> Result<Response, ApiError> {
        let raw_id = match req.path_param_int(&"id") {
            Maybe.Some(n) if n >= 1 => n,
            _ => return Result.Err(ApiError.Validation("id must be >= 1")),
        };
        let id: UserId = raw_id;
        // `Json<T>` はレスポンスラッパーではなく `FromRequest` 入力エクストラクタであるため、
        // レスポンス JSON は `resp_json(...)` を通じてシリアライズします。
        Result.Ok(resp_json(f"{{\"id\":{id}}}"))
    }
}

// アプリケーションルートで `Config` を提供したうえで（例：`provide Config = ...;`）
// `serve_api().await` を呼び出してください。
async fn serve_api() -> Result<(), Text> using [Config] {
    let pg_cfg = PgConfig.new(
        Config.get_or("db.host", "localhost"),
        5432,
        Config.get_or("db.user", "app"),
        Config.get_or("db.password", ""),
        Config.get_or("db.name", "app"),
    );
    let _db = match PgAdapter.connect(&pg_cfg) {
        Result.Ok(conn) => conn,
        Result.Err(e)   => return Result.Err(f"postgres connect failed: {e}"),
    };

    let router = Router.new()
        .route("/users/:id", Method.Get, GetUserHandler);

    let tracing = TracingLayer.new();
    let timeout = TimeoutLayer.ms(5_000);
    let shed = LoadShedLayer.with_retry_after(5);
    let app = shed.wrap(timeout.wrap(tracing.wrap(router)));

    match WeftApp.new(app).bind("0.0.0.0:8080") {
        Result.Ok(server) => server.serve().await,
        Result.Err(e)     => Result.Err(e),
    }
}
```

## 5 つの際立った機能 {#five-distinguishing-capabilities}

### 1. 篩型によるパスバリデーション {#1-refinement-typed-path-validation}

`core.net.weft.refined_routes` は `PathRefinement<T>` 規則（`int_between`、`text_one_of`、`slug`、またはカスタム述語）と `refined_path_int` および `refined_path_text` を組み合わせます：

```verum
mount core.net.weft.{
    WeftRequest, Response, ExtractRejection,
    text_one_of, int_between, refined_path_text, refined_path_int,
};

type ValidApiVersion is Text where |s| { s == "v1" || s == "v2" || s == "v3" };
type UserId is Int where |n| { n >= 1 && n <= 1_000_000_000 };

async fn get_user(req: WeftRequest) -> Result<Response, ExtractRejection> {
    let ver_rule = text_one_of("version", ["v1", "v2", "v3"]);
    let id_rule  = int_between("id", 1, 1_000_000_000);
    let version: ValidApiVersion = refined_path_text(&req, &ver_rule)?;
    let id: UserId               = refined_path_int(&req, &id_rule)?;
    serve_user(version, id).await
}
```

### 2. 計算特性検査付きミドルウェア {#2-property-checked-middleware}

計算特性（`Pure`、`IO`、`Async`、`Fallible`、`Mutates`、`Spawns`、`FFI`）はコンパイラによって推論されます。`TracingLayer.wrap` のようなミドルウェア合成ロジックは `Pure` のまま保たれます — `wrap` の内部で隠れた I/O を実行するとその計算特性集合が拡大し、コンパイル時に捕捉されます。

### 3. リクエストアリーナリースと固定バッファプール {#3-request-arena-leases-and-fixed-buffer-pools}

- **`ArenaPool`**: `ArenaPool.acquire()` は、リースの生存期間中に `arena_mut()` でアリーナを借用する `ArenaLease` を返します。リースをドロップすると使用済みバイト数がリセットされ、CBGR 世代が進められ、フリーリストに返却されます（容量を超過したバーストアリーナは解放されます）。
- **`BufferPool`**: ゼロ初期化された固定長のバイトスラブ（正のスロット数、各スロット 4096 バイト以上）を所有し、アフィンな `BufferHandle` リースを貸し出します（枯渇時は `acquire()` が `Maybe.None` を返し、ドロップ時にスロットが返却されます）。`handle.slot()` はバイトオフセットと長さを報告し、`handle.write_at(data)` はスロットにコピーし、`build_iovecs()` は固定バッファ I/O 用にオフセット昇順のディスクリプタを返します。

### 4. ルートアーキテクチャとしてのスーパービジョンツリー {#4-supervision-tree-as-the-root-architecture}

`core.runtime.supervisor` は型付き `ChildSpec` 定義とともに OTP 戦略（`OneForOne`、`OneForAll`、`RestForOne`）を提供し、ワーカーループ周辺での場当たり的なパニックリカバリ（`JoinError.Panicked`）を不要にします。

### 5. キャンセル境界付き接続とナーサリースコープのタイムアウト {#5-nursery-scoped-connections}

受け入れられた接続は、すべての読み取りデッドラインにわたってリスナーの `CancellationToken` とドレインフラグを共有するスポーンされた接続単位のタスクで実行され、リクエスト単位の `TimeoutLayer`（`core.net.weft.timeout`）は `core.async.nursery` スコープ内でハンドラを実行してリクエストデッドラインが子タスクをクリーンに中断できるようにします。

## パフォーマンス目標 {#performance-targets}

| ワークロード | 目標 |
| --- | --- |
| プレーンテキスト RPS（1 コア、1 接続） | >= 180k RPS |
| プレーンテキスト RPS（56 コア、5000 接続） | >= 20 M RPS |
| エコー TCP レイテンシ p50 / p99 | <= 20 µs / <= 80 µs |
| TLS 1.3 ハンドシェイク（コールド） | <= 2.5 ms |
| TLS 1.3 再開（0-RTT） | <= 500 µs |
| HTTP/2 多重化（1000 ストリーム） | >= 1.5 M req/s |
| WebSocket ファンアウト（100k 購読、1 msg/sec） | <= 50 ms p99 エンドツーエンド |
| アイドル接続あたりのメモリ | <= 8 KB |
| 1M req/s 下でのグレースフルリスタート | ドロップ 0 |

## 適合性ステータス {#conformance-status}

Weft アンブレラスイートとその 11 個のサブモジュール別スイートは [core-tests/net/weft](https://github.com/verum-lang/verum/tree/main/core-tests/net/weft)（**partial** — インタプリタ適合性テストはアンブレラおよびサブモジュール別スイート全体で通過しています。エンドツーエンドのネイティブサービングおよび AOT パリティには個別の検証が必要です）配下で追跡されています。バックエンドごと・プロトコルごとの制限については、[ネットワーキング検証ガイド](/ja/docs/verification/networking) を参照してください。

## Tier-0 インタプリタのネットワーキングに関する注記 {#tier-0-interpreter-networking-note}

インタプリタは、単純な Tier-0 スクリプト向けに合成 fd レジストリ内の OS ソケットに裏付けられた `__tcp_*_raw` および `__udp_*_raw` 組み込み関数を公開しています。`core.net.tcp` および非同期 I/O エンジンを通じた完全な Weft スタックは AOT コンパイルを対象としており、Tier-0 のシステムコールエミュレーション（`syscall_raw` 経由の `accept4`/`read`/`write`）は利用できません。

## 関連項目 {#see-also}

- [Service / Layer / ServiceBuilder](./service)
- [Handler & FromRequest エクストラクタ](./handler)
- [Router](./router)
- [パスパラメータの検証](./refined_routes)
- [バックプレッシャーと負荷制限](./backpressure)
- [`core.net.proxy`](/ja/docs/stdlib/proxy)
- [`core.net.quic`](/ja/docs/stdlib/net/quic/)、[`core.net.tls13`](/ja/docs/stdlib/net/tls/)、[`core.net.http2`](/ja/docs/stdlib/http2)、[`core.net.http3`](/ja/docs/stdlib/net/http3/)
