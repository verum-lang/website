---
sidebar_position: 1
title: "Weft — 検証可能なサーバフレームワーク"
description: "Service / Layer / Handler / Router、トランスポート、篩型ルート、スーパーバイザ統合、決定論的シミュレーション、WASM フィルタ、SPIFFE アイデンティティを備えた Verum サーバフレームワーク。"
locale: "ja"
canonicalId: "stdlib/net/weft/overview"
canonicalSha256: "1b631d6780e2e25e"
slug: "/ja/docs/stdlib/net/weft/overview"
---

# `core.net.weft` {#core-net-weft}

Weft（織り手の緯糸 *weft* — 経糸を織物に結びつける横糸に由来）は Verum のサーバフレームワークです。合成可能なサービスレイヤーとルーティングに、篩型ルート、ミドルウェアに対する計算特性チェック、依存型プロトコル状態機械、OTP スタイルのスーパービジョン、および構造的に並行なコネクションナーサリーを組み合わせています。

:::caution{title="リスナーおよびシャットダウンのカバー範囲"}

焦点を絞ったインタプリタ制御およびネイティブ制御では、`Shared<AtomicBool>` と `Shared<AtomicInt>` を通じて格納された値が保持されます。これらのアトミックチェックは、完全なリスナー、キャンセル、またはシャットダウンのライフサイクルを確立するものではありません。

インタプリタの HTTP 制御はバイナリレスポンス、ヘッダデッドライン、および読み取り前のキャンセルをカバーしています。ミューテックスガードのライフタイムは未完成のままであり、ネイティブのキャンセル伝播およびエンドツーエンドのサービングには別途検証が必要です。以下の API はこれらの制限に従う契約として扱ってください。[非同期バックエンドのカバー範囲](/ja/docs/stdlib/async#backend-coverage)および[ガードライフタイム](/ja/docs/language/async-concurrency#mutex-rwlock)を参照してください。
:::

このページはフレームワークのナビゲーションリファレンスです。各セクションは、機能領域を実装している `core/net/weft/*.vr` モジュールに対応付けています。

## アーキテクチャピラミッド {#architectural-pyramid}

```
+-------------------------------------------------------------+
| L6  APPLICATION       user code: handlers, DI, business     |
+-------------------------------------------------------------+
| L5  HANDLER / EXTRACT async fn(...) using [...] + extractors|
+-------------------------------------------------------------+
| L4  SERVICE           Service<Req, Resp> + Layer            |
+-------------------------------------------------------------+
| L3  PROTOCOL          HTTP/1.1 / HTTP/2 / HTTP/3 / WS / RPC |
+-------------------------------------------------------------+
| L2  CONNECTION        nursery wrapping Transport + FSM      |
+-------------------------------------------------------------+
| L1  TRANSPORT         TcpStream / TlsStream / QuicStream    |
+-------------------------------------------------------------+
| L0  REACTOR           IoEngine: io_uring / kqueue / IOCP    |
+-------------------------------------------------------------+
| S   SUPERVISION       supervisor-tree wraps L0..L5          |
+-------------------------------------------------------------+
```

レイヤー `S` はもう一つの階層ではなく直交軸です。L0（リアクタ）から L6（ビジネスロジック）までのあらゆるノードが OTP ツリーのスーパーバイズされた子ノードになり得ます。ツリーはルートの `fn main()` で宣言的に記述され、コンパイル時に型によって検証されます。

## モジュールマップ {#module-map}

| モジュール | ファイル | 目的 |
|---|---|---|
| `service` | `core/net/weft/service.vr` | `Service<Req,Resp>` + `Layer<Inner>` + `ServiceBuilder<S>` + `Identity` レイヤー。 |
| `error` | `core/net/weft/error.vr` | `IntoResponse` プロトコル、`WeftError` 分類体系、`WeftErrorCategory`、`ExtractRejection`。 |
| `response_ext` | `core/net/weft/response_ext.vr` | 自由関数レスポンスビルダー: `resp_status`、`resp_ok`、`resp_text`、`resp_json`、`resp_not_found`、`resp_bad_request`、`resp_internal_error`、`resp_with_header`、`resp_with_body_text`、`resp_with_body_bytes`。 |
| `handler` | `core/net/weft/handler.vr` | `WeftRequest`、`Handler` プロトコル、エクストラクタ（`PathParam<T>`、`QueryParam<T>`、`BodyBytes`、`BodyText`）、`ClosureHandler`。 |
| `json_extractor` | `core/net/weft/json_extractor.vr` | 5つのゲート（content-type / サイズ上限 / UTF-8 / パース / マテリアライズ）を備えた `Json<T>` エクストラクタおよび `JsonDeserialize<T>` プロトコル。 |
| `router` | `core/net/weft/router.vr` | 基数木ルータ: `route()`、`get()`、`post()`、`put()`、`delete()`、`patch()`、`nest()`、`fallback()`。 |
| `transport` | `core/net/weft/transport.vr` | `WeftTransport` バイト全二重プロトコル、`WeftReadError`、`WeftReadFuture<T>`、`read_until`、および `TcpStream` に対するブランケット実装。 |
| `connection` | `core/net/weft/connection.vr` | コネクション単位の HTTP/1.1 パイプライン（keep-alive、チャンク入力、デッドライン、ドレイン、`serve_http1`）。 |
| `listener` | `core/net/weft/listener.vr` | `Server<H>` および accept ループ、`ConnectionRunner` プロトコル、`PlainHttp1Runner`、`SO_REUSEPORT`、2フェーズシャットダウン。 |
| `io_uring_accept` | `core/net/weft/io_uring_accept.vr` | `IoUringAcceptConfig`、`IoUringAcceptStrategy`、`BlockingAcceptStrategy`、`MultiShotAcceptStrategy`、`select_accept_strategy`。 |
| `app` | `core/net/weft/app.vr` | `WeftApp.new(handler).bind(addr)` およびスーパーバイザ統合用の `child_spec()`。 |
| `tls` | `core/net/weft/tls.vr` | `core.net.tls` を再利用する `TlsTransport` + `TlsHttp1Runner` + `Server<H>.serve_tls(cfg)`。 |
| `http2` | `core/net/weft/http2.vr` | `Http2Limits`（Rapid-Reset 対策の厳格なデフォルト値）、`Http2cRunner`、`Server.serve_h2c()`。 |
| `http3` | `core/net/weft/http3.vr` | `WeftQuicConfig`、`Http3WeftServer<H>`、`emit_streaming_response`、耐量子ハイブリッド TLS デフォルト設定。 |
| `h3` | `core/net/weft/h3.vr` | `WarpQuicConfig`、`WarpH3Server<H>`、`WarpRequestHandler<H>` — `core.net.h3.server` 上の HTTP/3 サーバアダプタ。 |
| `h3_conversion` | `core/net/weft/h3_conversion.vr` | トランスポート非依存の HTTP/3 変換ヘルパー（`h3_to_weft_request`、`weft_to_h3_response`、`error_to_h3_response`）。 |
| `h3_priority` | `core/net/weft/h3_priority.vr` | RFC 9218 Extensible Priorities — 緊急度 0..7 + incremental フラグ（`PrioritySlot`、`extract`、`header_is_valid`）。 |
| `zero_rtt_gate` | `core/net/weft/zero_rtt_gate.vr` | `ZeroRttGateLayer` は早期データとしてマークされたリクエストにポリシーを適用します。拒否されたリクエストはデフォルトで HTTP 425 を受け取ります。転送されたリクエストは内部ハンドラのエラー型を保持します。 |
| `websocket` | `core/net/weft/websocket.vr` | RFC 6455 完全ハンドシェイク、CONT 再構成、自動 PONG、Close エコー、`WsServer<H>`。 |
| `rpc` | `core/net/weft/rpc.vr` | Connect-RPC（gRPC とワイヤ互換） — 17個のステータスコードおよび HTTP マッピング、`rpc_unary()`。 |
| `arena_pool` | `core/net/weft/arena_pool.vr` | ドロップ時リセットの RAII を備えたリクエスト単位のアリーナリース、CBGR（ケイパビリティ付き世代参照）による O(1) 世代無効化。 |
| `bufpool` | `core/net/weft/bufpool.vr` | Linux の `register_with_iouring` / `unregister_iouring` をサポートし、その他のターゲットではプレーンなプールスロットを使用する固定スロットバイトバッファプール（`BufferPool`、アフィン型 `BufferHandle`）。 |
| `backpressure` | `core/net/weft/backpressure.vr` | `ConcurrencyLimitLayer`、`RateLimitLayer`、`LoadShedLayer`、`CoDelLayer`（滞在時間アドミッション）、テナント公平な `WfqLayer`。 |
| `adaptive` | `core/net/weft/adaptive.vr` | `AdaptiveConcurrencyLayer` — Vegas アルゴリズムの移植。 |
| `timeout` | `core/net/weft/timeout.vr` | `TimeoutLayer.ms(N)` によるリクエスト単位のデッドライン伝播。 |
| `tracing` | `core/net/weft/tracing.vr` | W3C Trace Context 伝播、`TracingLayer`。 |
| `metrics` | `core/net/weft/metrics.vr` | Prometheus テキスト形式レジストリ、標準的な RPS / レイテンシヒストグラム / 接続数メトリクス。 |
| `metrics_otlp` | `core/net/weft/metrics_otlp.vr` | OTLP/gRPC + OTLP/HTTP+JSON プッシュエクスポータ、テールベースサンプリングフック、Exemplar 付与。 |
| `health` | `core/net/weft/health.vr` | Liveness、登録された Readiness チェック、およびシャットダウントークン。 |
| `refined_routes` | `core/net/weft/refined_routes.vr` | `PathRefinement<T>`、ファクトリ（`int_between`、`text_one_of`、`slug`）、およびエクストラクタ（`refined_path_int`、`refined_path_text`）。 |
| `spiffe` | `core/net/weft/spiffe.vr` | `Principal`、`SpiffeAuthLayer<P>`（JWT / mTLS）、`TrustBundleProvider`。 |
| `dst` | `core/net/weft/dst.vr` | 決定論的シミュレーションテスト（DST）プリミティブ — `TestClock`、`SeededRng`、`SimNetworkConfig`、`TaskSchedule`、`WeftSimulator`。 |
| `wasm_filter` | `core/net/weft/wasm_filter.vr` | `WasmFilter.load_from_bytes` は最小ヘッダ長と Wasm マジックナンバーを検査します。レイヤーは呼び出し回数をカウントし、エラー型を保持したまま各リクエストを内部ハンドラへ転送します。モジュールの実行およびリソース上限制御は利用できません。 |

**合計:** `core/net/weft/mod.vr` から再エクスポートされる 33 個の weft サブモジュール、加えて `core/net/proxy/` — L7 リバースプロキシキット（下記参照）。

## Liveness と Readiness {#liveness-and-readiness}

`health_handlers(readiness)` は Liveness ハンドラと Readiness ハンドラを生成します。Liveness は `ok` とともに HTTP 200 を返します。Readiness は登録されたすべてのチェックが成功し、バインドされたすべてのキャンセルトークンが有効な場合に 200 を返します。チェックが失敗するかシャットダウンが開始されると 503 を返します。

依存関係は `readiness.add(check)` で登録します。チェックは `ReadinessCheck` を実装し、現在の状態を示す `is_ready()` と診断用の `name()` を提供します。Readiness レスポンスは各チェックを1回サンプリングします。そのテキストボディには登録順に各チェックの名前と結果が列挙されます。プローブ中に追加されたチェックは次のプローブから参加します。レジストリはチェックを呼び出す前にミューテックスを解放するため、中断中のアプリケーションチェックと新規登録が共存できます。

`clone_handle()` は登録情報とシャットダウン状態を共有します。`bind_to_shutdown(&token)` は、トークンがすでにキャンセル済みである場合も含めて、即座にそのトークンの監視を開始します。ドレイン中のレスポンスは `draining=true` で始まります。登録された実装は、登録関数が返った後も必要となるデータを自ら所有している必要があります。

## `core.net.proxy` — L7 リバースプロキシキット {#core-net-proxy-l7-reverse-proxy-kit}

| ファイル | 目的 |
|---|---|
| `core/net/proxy/upstream_pool.vr` | 引退ポリシーを備えたコネクション再利用プール。 |
| `core/net/proxy/health_check.vr` | `HEAD /healthz` による能動的・受動的プロービング。 |
| `core/net/proxy/loadbalancer.vr` | ラウンドロビン / ランダム / 重み付き最小接続数。 |
| `core/net/proxy/circuit_breaker.vr` | 3状態の Hystrix スタイルブレーカ。 |
| `core/net/proxy/retry.vr` | バジェット付きの有界リトライ。 |
| `core/net/proxy/rate_limit.vr` | テナント対応トークンバケット。 |

## 20行で書く Hello World {#hello-world-in-20-lines}

```verum
@runtime(work_stealing)
mount core.net.weft.{Router, Method, WeftApp, WeftRequest, resp_ok, resp_text};
mount core.net.http.{Response, StatusCode};

async fn hello(_req: WeftRequest) -> Response {
    // `resp_ok()` および `resp_text(...)` は `core.net.weft.response_ext` にあり、
    // `Response.new(StatusCode.ok())` をラップします。
    resp_ok()
}

// パスパラメータは `WeftRequest`（`path_param`、`path_param_int`、`query_param`）または
// `core.net.weft.handler` のヘルパーエクストラクタ（`path_text`、`path_int`）から読み取ります。
async fn echo_name(req: WeftRequest) -> Response {
    match req.path_param(&"name") {
        Maybe.Some(name) => resp_text(f"Hello, {name}!"),
        Maybe.None       => resp_text("no name"),
    }
}

async fn main() {
    let app = Router.new()
        .route("/", Method.Get, hello)
        .route("/hello/:name", Method.Get, echo_name);

    // `bind` は `Result<Server<H>, Text>` を返します — `serve` を呼ぶ前にアンラップします。
    let outcome = match WeftApp.new(app).bind("0.0.0.0:8080") {
        Result.Ok(server) => server.serve().await,
        Result.Err(e)     => Result.Err(e),
    };
    if let Result.Err(e) = outcome {
        eprintln(&f"server stopped: {e}");
    }
}
```

:::note{title="Weft ハンドラが返す `Response` の実体"}

`core/net/weft/mod.vr` は `core.net.http` を再エクスポートしています。

```verum
public mount core.net.http.{Response, StatusCode, Method, Headers, Version};
```

レスポンスの構築には、`core.net.http.Response` のビルダーメソッド（`Response.new(status)`、`.status(code)`、`.body(bytes)`、`.header(name, value)` と `StatusCode.ok()`）か、`core.net.weft.response_ext` の自由関数（`resp_ok()`、`resp_text(body)`、`resp_json(body)`、`resp_status(status)`、`resp_with_header`、`resp_with_body_text`、`resp_with_body_bytes`）のいずれかを使用してください。`Response` 自体には `Response.ok(...)` や `Response.text(...)` といった静的コンストラクタはありません。`List<Byte>` を受け取る別個の HTTP/3 レスポンス型である `core.net.h3.request` の `H3Response.ok(body)` と混同しないでください。
:::

## DI、バリデーション、エラー処理を備えた REST API {#rest-api-with-di-validation-errors}

```verum
@runtime(work_stealing)
mount core.net.weft.*;
mount core.runtime.{SupervisorHandle, ChildSpec};
// `SupervisorConfig` は `SupervisorHandle.root` のパラメータ型です。
// `core.runtime.supervisor` からマウントします。
mount core.runtime.supervisor.{SupervisorConfig};
mount core.database.postgres.{PgAdapter, PgConfig};

type UserId is Int where |n| { n >= 1 };

context Database {
    async fn find(id: UserId) -> Maybe<User>;
    async fn save(user: User) -> Result<UserId, DbError>;
}

type ApiError is
    | NotFound | Validation(Text) | Internal(Text) | Unauthorized;

implement IntoResponse for ApiError {
    fn into_response(self) -> Response {
        match self {
            ApiError.NotFound      => resp_not_found(),
            // `resp_bad_request()` は引数をとりません。ボディは
            // `resp_with_body_text` で付与します。
            ApiError.Validation(m) => resp_with_body_text(resp_bad_request(), m),
            _                      => resp_internal_error(),
        }
    }
}

async fn get_user(req: WeftRequest)
    -> Result<Json<User>, ApiError>
    using [Database]
{
    let raw_id = match req.path_param_int(&"id") {
        Maybe.Some(n) if n >= 1 => n,
        _ => return Result.Err(ApiError.Validation("id must be >= 1")),
    };
    let id: UserId = raw_id;
    let user = find_user(id)
        .map_err(|e| ApiError.Internal(f"{e}"))?;
    match user {
        Maybe.Some(u) => Result.Ok(Json { inner: u }),
        Maybe.None    => Result.Err(ApiError.NotFound),
    }
}

async fn main() using [Config] {
    // `layer` は `Router` ではなく `ServiceBuilder` に属します: ルータが
    // 最内部のサービスであり、ビルダーがそれをラップします。
    let router = Router.new()
        .route("/users/:id", Method.Get, get_user);

    let app = ServiceBuilder.new(router)
        .layer(TracingLayer.new())
        .layer(TimeoutLayer.ms(5000))
        .layer(RateLimitLayer.new(1000, 100))     // rps, burst
        .layer(SpiffeAuthLayer.jwt(load_trust_bundles()))
        .build();

    // `SupervisorHandle` が具象スーパーバイザハンドルです（ツリーの最上位には `root`、
    // サブツリーには `new` を使用します）。
    let root = SupervisorHandle.root(SupervisorConfig.one_for_one("api"));

    root.supervise(
        || PgAdapter.connect(&PgConfig.new(
               Config.get_or("db.host", "localhost"),
               5432,
               Config.get_or("db.user", "app"),
               Config.get_or("db.password", ""),
               Config.get_or("db.name", "app"),
           )),
        ChildSpec.permanent("db"),
    ).await?;
    root.supervise(
        || {
            let server = WeftApp.new(app).bind("0.0.0.0:8080")?;
            server.serve()
        },
        ChildSpec.permanent("http"),
    ).await?;

    root.shutdown().await
}
```

## 5つの際立った機能 {#five-distinguishing-capabilities}

これら 5 つのアーキテクチャの柱が 1 つのサーバフレームワークに統合されています。

### 1. 篩型ルート {#1-refinement-typed-routes}

`core.net.weft.refined_routes` は `PathRefinement<T>`、ファクトリコンストラクタ（`int_between`、`text_one_of`、`slug`）、および検査済みエクストラクタ（`refined_path_int`、`refined_path_text`）を用いて URL キャプチャの抽出を Verum の篩型へ橋渡しします。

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
    // 抽出が完了すると、`ValidApiVersion` と `UserId` に依存する下流コードは
    // 篩述語を静的に満たします。
    serve_user(version, id).await
}
```

### 2. 計算特性型付きミドルウェア {#2-effect-typed-middleware}

計算特性（`Pure`、`IO`、`Async`、`Fallible`、`Mutates`、`Spawns`、`FFI`）はコンパイラによって推論されます。`TracingLayer` はその合成ロジックにおいて `Pure` でなければなりません — `wrap` の内部で暗黙的に DB 呼び出しを行うと計算特性セットに漏れ出し、コンパイル時に拒否されます。

### 3. リクエストアリーナリース {#3-request-arena-leases}

`ArenaPool.acquire()` は `ArenaLease` を返します。プールのクローンは同じフリーリストとカウンタを共有します。リースはそのアリーナを所有し、`arena_mut()` はそのリースのライフタイムにわたってアリーナを借用します。

リースをドロップすると使用済み領域がリセットされ、世代が進みます。フリーリストに空きがあれば、次のリクエストがそのアリーナを再利用できます。リストが空のときに取得すると別のアリーナが作成され、`bursts_total()` がインクリメントされます。プールはリースが返却されるにつれて余剰のアリーナを破棄します。

#### 固定バッファリース {#fixed-buffer-leases}

`BufferPool` は1つの固定されたゼロ初期化済みバイト割り当てを所有します。設定されるスロット数は正でなければならず、各スロットは少なくとも 4096 バイトを保持する必要があり、合計サイズは `Int` に収まらなければなりません。すべてのスロットがリースされると `acquire()` は `Maybe.None` を返します。ハンドルをドロップするとそのスロットは再び利用可能になります。

プールは取得された各スロットに対して1つのアフィンな `BufferHandle` を発行します。ハンドルを別の束縛に代入するとリースが移動します。スロットを検査したり書き込んだりするにはハンドルを借用します。所有者がスコープを抜けると、スロットは再び利用可能になります。

`BufferHandle.slot()` は割り当て内のバイトオフセットと長さを返します。`handle.write_at(data)` は入力スライスからスロットの先頭へコピーし、スロット長を上限としてコピーしたバイト数を返します。これはハンドルへの共有参照を受け取ります。呼び出し側はコピー後に入力を再利用または変更できます。`build_iovecs()` はオフセットの昇順でスロットごとに1つの記述子を返します。それらの記述子を使用する I/O がアクティブな間はプールを生存させておいてください。Linux では、プールを解放する前に同じドライバから固定バッファの登録を解除してください。

### 4. ルートアーキテクチャとしてのスーパービジョンツリー {#4-supervision-tree-as-the-root-architecture}

`core.runtime.supervisor` は型安全な `ChildSpec` API とともに完全な OTP 戦略（OneForOne / OneForAll / RestForOne）を提供します。BEAM エコシステム以外では、ほとんどのサーバフレームワークが手動のパニックリカバリに頼っています（Rust の Tokio における `JoinError::Panic` など。Verum 自身のバリアントは `JoinError.Panicked` です）。

### 5. ナーサリースコープのコネクション {#5-nursery-scoped-connections}

コネクションは `core.async.nursery` です。関連するすべてのタスク（リーダー、ライター、ハートビート、ストリームごとの多重化）はその子タスクとなります。キャンセルツリーにより、切り離されたタスクがコネクションより長く生存することを構造上防ぎます。

## パフォーマンス目標 {#performance-targets}

| ワークロード | 目標 |
|---|---|
| 平文 RPS（1コア、1コネクション） | >= 180k RPS |
| 平文 RPS（56コア、5000コネクション） | >= 20 M RPS |
| Echo TCP レイテンシ p50 / p99 | <= 20 us / <= 80 us |
| TLS 1.3 ハンドシェイク（コールド） | <= 2.5 ms |
| TLS 1.3 再開（0-RTT） | <= 500 us |
| HTTP/2 多重化（1000ストリーム） | >= 1.5 M req/s |
| WebSocket ファンアウト（100k購読、1 msg/sec） | <= 50 ms p99 エンドツーエンド |
| アイドルコネクションあたりのメモリ | <= 8 KB |
| 1M req/s 下でのグレースフルリスタート | ドロップ 0 |

## 適合性ステータス {#conformance-status}

カバー率は API とバックエンドごとに[ネットワーキング検証ガイド](/ja/docs/verification/networking)および[適合性インベントリ](https://github.com/verum-lang/verum/blob/main/core-tests/INVENTORY.md)に記録されています。Weft、QUIC、TLS、および HTTP プロトコルスイートにはそれぞれ異なる未対応パスがあるため、フレームワーク全体の単一合格率ではその差異が隠れてしまいます。このページのサンプルを評価する際は、上記のリスナーおよびシャットダウンの制限を参照してください。

## Tier-0 インタプリタネットワーキング {#tier-0-interpreter-networking}

インタプリタは、スレッドローカルな合成 fd レジスタに格納された OS ソケットを用いて `__tcp_*_raw` および `__udp_*_raw` を実装しています。スクリプトはこれらの組込み関数を通じてポートにバインドし、トラフィックを処理できます。

```verum
mount core.intrinsics.runtime.os.{
    __tcp_listen_raw, __tcp_accept_raw,
    __tcp_recv_raw, __tcp_send_raw, __tcp_close_raw,
};

fn main() {
    let listen_fd = __tcp_listen_raw(7878);
    let conn_fd   = __tcp_accept_raw(listen_fd);
    let req       = __tcp_recv_raw(conn_fd, 4096);
    let _         = __tcp_send_raw(conn_fd, "HTTP/1.0 200 OK\r\n\r\nhello");
    __tcp_close_raw(conn_fd);
    __tcp_close_raw(listen_fd);
}
```

`core/net/tcp.vr` と io-engine 非同期レイヤーを経由する完全な Weft スタックは AOT コンパイルを通じて実行されます。Tier-0 のシステムコールエミュレーション（`syscall_raw` を介した `accept4`、`read`、`write`）は利用できません。

## 関連ドキュメント {#related-documentation}

- [Service / Layer / ServiceBuilder](./service)
- [ハンドラと FromRequest エクストラクタ](./handler)
- [ルータ](./router)
- [`stdlib/net/quic/`](/ja/docs/stdlib/net/quic/)
- [`stdlib/net/tls/`](/ja/docs/stdlib/net/tls/)
- [`stdlib/net/http2/`](/ja/docs/stdlib/http2)
- [`stdlib/net/http3/`](/ja/docs/stdlib/net/http3/)
