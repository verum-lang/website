---
title: "HTTP サーバー"
description: "Weft ルーティング、コンテキスト DI、JSON 抽出、グレースフルシャットダウン、バックプレッシャー、ミドルウェア、TLS を備えた型付き HTTP サーバーを構築します。"
locale: "ja"
canonicalId: "cookbook/http-server"
canonicalSha256: "0a31eb66d9ac3a17"
slug: "/ja/docs/cookbook/http-server"
---

# HTTP サーバー {#http-server}

Weft（`core.net.weft`）を用いて型付き HTTP サーバーを構築します。基数木ルーティング、コンテキスト注入された依存関係、JSON リクエスト抽出とレスポンス、グレースフルシャットダウン、バックプレッシャー、合成可能なミドルウェアレイヤー、および TLS 終端を備えています。[`stdlib/net`](/ja/docs/stdlib/net) および [`core.net.weft`](/ja/docs/stdlib/net/weft/overview) を参照してください。

:::caution{title="バックエンドの対応状況"}

共有アトミックドレインフラグは、インタープリタおよびネイティブの受信側チェックによってカバーされています。ただし、これによってサーバーのライフサイクル全体が保証されるわけではありません。リクエスト処理、タイムアウト、キャンセル、リソースクリーンアップについては選択したバックエンドを通じて検証する必要があり、ネイティブガードのクリーンアップはまだ不完全です。[Listener](/ja/docs/stdlib/net/weft/listener) および [非同期バックエンドの対応状況](/ja/docs/stdlib/async) を参照してください。

:::

## クイックスタート {#quick-start}

実際の TCP ポートをバインドせずに、`core.net.http.{Request, Response, StatusCode}` 上で純粋な HTTP ハンドラ関数を直接テストします：

```verum
mount core.net.http.{Method, Request, Response, StatusCode};

fn health_handler(req: Request) -> Response {
    let (_, url, _, _, _) = req.into_parts();
    if url == "/health" {
        Response.new(StatusCode.ok())
    } else {
        Response.new(StatusCode.not_found())
    }
}

fn main() {
    let ok_resp = health_handler(Request.new(Method.Get, "/health"));
    assert_eq(ok_resp.status_code(), StatusCode.ok());
    assert(ok_resp.status_code().is_success());

    let miss_resp = health_handler(Request.new(Method.Get, "/missing"));
    assert_eq(miss_resp.status_code(), StatusCode.not_found());
    assert(miss_resp.status_code().is_client_error());
    print(f"http-server ok: {ok_resp.status_code().code()} / {miss_resp.status_code().code()}");
}
```

## 最小限の動作例 {#minimum-working-example}

Weft の `Router` と `WeftApp` は、HTTP/1.1 接続ループ、リクエストのパース、ヘッダ／ボディのデッドライン、および同時接続数の上限を管理します。ハンドラは `Handler` を実装（または `ClosureHandler.new` でクロージャをラップ）し、`WeftRequest` を受け取って `Result<Response, WeftError>` を返します：

```verum
mount core.net.http.{Response, StatusCode};
mount core.net.weft.app.{WeftApp};
mount core.net.weft.error.{WeftError};
mount core.net.weft.handler.{ClosureHandler, Handler, WeftRequest};
mount core.net.weft.response_ext.{resp_not_found, resp_text};
mount core.net.weft.router.{Router};

type PingHandler is {};

implement Handler for PingHandler {
    async fn handle(&self, _req: WeftRequest) -> Result<Response, WeftError> {
        Result.Ok(resp_text("pong\n"))
    }
}

async fn serve() -> Result<(), Text> {
    let router = Router.new()
        .get("/health", ClosureHandler.new(|_req: WeftRequest| Result.Ok(resp_text("OK\n"))))
        .get("/ping", PingHandler {})
        .fallback(ClosureHandler.new(|_req: WeftRequest| Result.Ok(resp_not_found())));

    let server = WeftApp.new(router)
        .with_max_connections(1_000)
        .bind("0.0.0.0:8080")?;

    server.serve().await
}
```

`WeftApp` の代わりにカスタムの生の TCP accept ループが必要な場合、`TcpListener.bind` は**同期関数**（`public fn bind<A: ToSocketAddrs>(addr: A) -> Result<TcpListener, IoError>`）である一方、`listener.accept_async().await` は非同期である点に注意してください：

```verum
mount core.context.standard.{Logger};
mount core.io.{IoError};
mount core.net.addr.{SocketAddr};
mount core.net.tcp.{TcpListener, TcpStream};

async fn raw_accept_loop() -> Result<(), IoError> using [Logger] {
    let listener = TcpListener.bind("0.0.0.0:8080")?;
    Logger.info("listening on :8080");

    nursery(on_error: wait_all) {
        loop {
            let (stream, peer) = listener.accept_async().await?;
            spawn handle_raw_connection(stream, peer);
        }
    }
    Result.Ok(())
}
```

accept ループを `nursery` で囲むことで、spawn されたすべての接続タスクが完了してから `raw_accept_loop` が戻るようになります。[cookbook/nursery](/ja/docs/cookbook/nursery) を参照してください。

## ルーティング {#routing}

静的パス、型付きパスパラメータ（`:id`）、末尾ワイルドカード（`*rest`）、ネストされたサブルーター（`.nest`）、およびフォールバック（`.fallback`）には `core.net.weft.router.Router` を使用します。`WeftRequest` は公開フィールド（`method`、`path`、`raw_query`、`headers`、`body`、`path_params`、`peer_addr`）とアクセサ（`path_param`、`path_param_int`、`query_param`、`header`、`body_bytes`、`body_text`）を公開しています：

```verum
mount core.context.standard.{Database};
mount core.encoding.json;
mount core.net.http.{Method, Response, StatusCode};
mount core.net.weft.error.{WeftError};
mount core.net.weft.handler.{WeftRequest};
mount core.net.weft.response_ext.{resp_json, resp_text};

async fn route(req: WeftRequest) -> Result<Response, WeftError>
    using [Database]
{
    match (req.method, req.path.as_str()) {
        (Method.Get, "/health") =>
            Result.Ok(resp_text("OK\n")),

        (Method.Get, "/version") =>
            Result.Ok(resp_json(json.stringify(&version_value()))),

        (Method.Get, path) if path.starts_with(&"/users/") => {
            let raw_id = path.strip_prefix(&"/users/")
                .ok_or(WeftError.BadRequest("missing user id"))?;
            let id: Int = raw_id.parse_int()
                .map_err(|_| WeftError.BadRequest("user id must be an integer"))?;
            handle_get_user(id).await
        }

        (Method.Post, "/users") => handle_create_user(req).await,

        (Method.Delete, path) if path.starts_with(&"/users/") => {
            let raw_id = path.strip_prefix(&"/users/")
                .ok_or(WeftError.BadRequest("missing user id"))?;
            let id: Int = raw_id.parse_int()
                .map_err(|_| WeftError.BadRequest("user id must be an integer"))?;
            handle_delete_user(id).await
        }

        _ => Result.Ok(Response.new(StatusCode.not_found())),
    }
}
```

`Router.get("/users/:id", handler)` を使用すると、ルーターが自動的に `req.path_params` を設定するため、ハンドラは `req.path_param_int(&"id")` または `core.net.weft.handler.path_int(&mut req, &"id")` を通じてパース済みの整数を直接読み取ることができます。

## タグ付きリテラルを使った JSON レスポンス {#json-responses-with-tagged-literals}

標準の `Database` コンテキストは最小限の SQL サーフェス（`query`、`execute`、`begin`、`commit`、`rollback`、`is_connected`）を公開します。`Database.query` は `Result<QueryResult, Text>` を返し、その行データは `result.rows` に格納されています：

```verum
mount core.context.standard.{Database, QueryResult, QueryRow};

fn find_user(id: Int) -> Result<Maybe<User>, Text> using [Database] {
    let result: QueryResult = Database.query(
        "SELECT id, name, email FROM users WHERE id = $1",
        [f"{id}"],
    )?;
    Result.Ok(result.rows.first().map(User.from_row))
}
```

```verum
mount core.context.standard.{Database};
mount core.encoding.json;
mount core.net.http.{Response, StatusCode};
mount core.net.weft.error.{WeftError};
mount core.net.weft.response_ext.{resp_json};

async fn handle_get_user(id: Int) -> Result<Response, WeftError>
    using [Database]
{
    let maybe_user = find_user(id).map_err(|msg| WeftError.Internal(msg))?;
    match maybe_user {
        Maybe.Some(u) => {
            let doc = json#"""
                {
                    "id":    ${u.id},
                    "name":  ${u.name},
                    "email": ${u.email}
                }
            """;
            Result.Ok(resp_json(json.stringify(&doc)))
        }
        Maybe.None => Result.Ok(Response.new(StatusCode.not_found())),
    }
}
```

`json#"""..."""` はインジェクション安全なスプライシングによって `${...}` を補間します — JSON バリデータは値の位置とキーの位置を区別して認識します。[language/tagged-literals](/ja/docs/language/tagged-literals#interpolation-expr-inside-tagged-literals) を参照してください。

## リクエストのパース {#request-parsing}

### クエリパラメータ {#query-parameters}

`WeftRequest.query_param(&name)` はパーセントデコード適用済みの `Maybe<Text>` を返します。`Text.parse_int()` は `Result<Int, ParseError>` を返すため、`.and_then(...)` 内で `.ok()` を使って `Maybe<Int>` に変換してください：

```verum
let filter = req.query_param(&"filter").unwrap_or("all");
let limit: Int = req.query_param(&"limit")
    .and_then(|s| s.parse_int().ok())
    .unwrap_or(100);
```

### JSON ボディ {#json-body}

`WeftRequest` はバッファリングされたボディを直接保持しています（`req.body_bytes()` / `req.body_text()`）。サイズ上限を強制したうえで `core.encoding.json.decode_bytes` により生バイト列を `JsonValue` へパースするか、または Weft の 5 段階ゲート `Json<T>` エクストラクタ（`core.net.weft.json_extractor.extract_json`）を使用できます。このエクストラクタは `Content-Type`（`415`）、ボディサイズ（`413`）、UTF-8 の妥当性（`400`）、JSON 構文（`400`）、および `JsonDeserialize<T>` / 篩型（`422`）を検査します：

```verum
mount core.context.standard.{Database};
mount core.encoding.json;
mount core.net.http.{Response};
mount core.net.weft.error.{WeftError};
mount core.net.weft.handler.{WeftRequest};
mount core.net.weft.response_ext.{resp_bad_request, resp_json};

async fn handle_create_user(req: WeftRequest) -> Result<Response, WeftError>
    using [Database]
{
    let body = req.body_bytes();
    if body.len() > 64 * 1024 {
        return Result.Ok(resp_bad_request());
    }
    let doc = json.decode_bytes(body)
        .map_err(|e| WeftError.BadRequest(f"{e}"))?;
    let payload = CreateUserRequest.from_json(&doc)
        .map_err(|msg| WeftError.BadRequest(msg))?;
    let user = create_user(&payload)
        .map_err(|msg| WeftError.Internal(msg))?;
    Result.Ok(resp_json(json.stringify(&user_to_json(&user))))
}
```

Weft の型付きエクストラクタを使用する場合は、ペイロード型に対して `JsonDeserialize<T>` を実装し、`extract_json<CreateUserRequest>(&req, JsonExtractorConfig.default().with_max_body_bytes(64 * 1024))` を呼び出します — 発生した `JsonExtractError` はすべて `.into_response()` を通じて直接 HTTP レスポンスへ変換されます。

:::note{title="レスポンスビルダーとヘッダヘルパー"}

`core.net.http.Response` はアクセサ（`status_code()`、`http_version()`、`headers()`、`body_bytes()`、`body_text()`、`into_body()`）の背後にプライベートフィールドを保持し、チェーン可能なビルダー（`Response.new(StatusCode.ok())`、`.status(code)`、`.header(name, value)`、`.with_headers(headers)`、および `.body(bytes)`）を公開します。

名前付きの `StatusCode` コンストラクタには `ok()`、`created()`、`no_content()`、`bad_request()`、`unauthorized()`、`forbidden()`、`not_found()`、および `internal_server_error()` があり、任意のコードには `StatusCode.new(code)` を使用します。

簡潔なレスポンス構築のため、`core.net.weft.response_ext` は自由関数として `resp_status`、`resp_ok`、`resp_text`、`resp_json`、`resp_not_found`、`resp_bad_request`、`resp_internal_error`、`resp_with_header`、`resp_with_body_text`、および `resp_with_body_bytes` をエクスポートしています。`resp_json(body: Text)` はすでにシリアライズされた JSON `Text`（例：`JsonValue` に対する `json.stringify(&value)` や `json#"""..."""` リテラルによるもの）に対して `content-type: application/json` と `content-length` を設定します。

:::

### ヘッダの読み取り {#header-reading}

`Headers.get(&self, name: &Text)` は大文字・小文字を区別しない検索を行い、`&Text` を受け取ります。`req.header(&name)` または `req.headers.get(&name)` を使用してください：

```verum
mount core.net.http.{Response, StatusCode};
mount core.net.weft.handler.{WeftRequest};

fn extract_bearer_token(req: &WeftRequest) -> Result<Text, Response> {
    let _ua = req.headers.get(&"user-agent").unwrap_or(&"unknown");
    let raw = match req.headers.get(&"authorization") {
        Maybe.Some(h) => h,
        Maybe.None => return Result.Err(Response.new(StatusCode.unauthorized())),
    };
    match raw.strip_prefix(&"Bearer ") {
        Maybe.Some(token) => Result.Ok(token),
        Maybe.None => Result.Err(Response.new(StatusCode.unauthorized())),
    }
}
```

## グレースフルシャットダウン {#graceful-shutdown}

Linux と macOS では、accept ループの実行中にサーバーが `SIGINT` または `SIGTERM` を待機できます。`SIGHUP` に「設定の再読み込み」という意味を持たせ続けたい場合は、これら 2 つのシグナルを明示的に選択してください：

```verum
mount core.signal.{wait_for, SignalStreamError};
mount core.sys.signal.Signal;

async fn server_stop_signal() -> Result<Signal, SignalStreamError> {
    let watched = [Signal.Int, Signal.Term];
    wait_for(&watched).await
}
```

accept ループと並行して `server_stop_signal()` を実行します。Weft の `Server<H>` では、`server.begin_drain()` を呼び出して新規受付を停止し keep-alive 接続に `Connection: close` を付与するか、あるいは `server.shutdown()` を呼び出してドレインし共有の `CancellationToken` をキャンセルします。カスタム TCP ループでは、`core.net.shutdown.GracefulShutdown`（`shutdown.initiate()`、接続ごとの `shutdown.track()` ガード、および `shutdown.wait_drained(timeout).await`）をシグナル Future と組み合わせてください。[シグナル購読リファレンス](../stdlib/signal.md)を参照してください。

## バックプレッシャー {#backpressure}

Weft では、`WeftApp.with_max_connections` がグローバルな同時接続数制限（デフォルト `10_000`）を設定し、`ListenerConfig.with_per_ip_max` がピア IP ごとの上限（デフォルト `100`）を設定する一方で、`ConcurrencyLimitLayer`（`core.net.weft.backpressure`）がフェイルファストな `503 Service Unavailable` シェディングによってインフライトのハンドラ呼び出し数を制限します。

カスタムの非同期 accept ループでは、`core.async.semaphore.AsyncSemaphore`（スレッドブロッキング型の `core.sync.semaphore.Semaphore` に対応する非同期版）を使用してください。`AsyncSemaphore.acquire().await` は `Result<SemaphorePermit, SemaphoreError>` を返します：

```verum
mount core.async.semaphore.{AsyncSemaphore};
mount core.net.tcp.{TcpListener};

async fn bounded_accept(listener: &TcpListener) -> Result<(), Text> {
    let sem = AsyncSemaphore.new(1_000);

    nursery {
        loop {
            let (stream, peer) = listener.accept_async().await.map_err(|e| f"{e}")?;
            let permit = sem.acquire().await.map_err(|e| f"{e}")?;
            spawn {
                let _permit = permit;
                let _ = handle_raw_connection(stream, peer).await;
            };
        }
    }
    Result.Ok(())
}
```

パーミット数を 1,000 にすると、1,001 番目の接続はアクティブなタスクが完了して `SemaphorePermit` をドロップするまで TCP の listen バックログで待機します。

## ミドルウェア {#middleware}

Weft は、ミドルウェアを `ServiceBuilder`（`core.net.weft.service`）で連鎖させる合成可能な `Layer<Inner>` 変換器として表現します。各 `Layer` は内側の `Handler` をラップして新しい `Handler` を返します：

```verum
mount core.net.http.{Response, StatusCode};
mount core.net.weft.app.{WeftApp};
mount core.net.weft.backpressure.{ConcurrencyLimitLayer, RateLimitLayer};
mount core.net.weft.error.{WeftError};
mount core.net.weft.handler.{Handler, WeftRequest};
mount core.net.weft.metrics.{MetricsLayer};
mount core.net.weft.router.{Router};
mount core.net.weft.service.{Layer, ServiceBuilder};
mount core.net.weft.timeout.{TimeoutLayer};
mount core.net.weft.tracing.{TracingLayer};

type BearerAuthLayer is {};

public type BearerAuthHandler<H> is {
    inner: H,
};

implement<H: Handler<Error = WeftError>> Layer<H> for BearerAuthLayer {
    type Wrapped = BearerAuthHandler<H>;

    fn wrap(&self, inner: H) -> BearerAuthHandler<H> {
        BearerAuthHandler { inner: inner }
    }
}

implement<H: Handler<Error = WeftError>> Handler for BearerAuthHandler<H> {
    async fn handle(&self, req: WeftRequest) -> Result<Response, WeftError> {
        match req.headers.get(&"authorization") {
            Maybe.Some(h) if validate_token(h) => self.inner.handle(req).await,
            _ => Result.Ok(Response.new(StatusCode.unauthorized())),
        }
    }
}

async fn serve_with_middleware(router: Router) -> Result<(), Text> {
    let (metrics_layer, _registry) = MetricsLayer.with_new_registry();

    let app = ServiceBuilder.new(router)
        .layer(&BearerAuthLayer {})
        .layer(&TimeoutLayer.secs(30))
        .layer(&ConcurrencyLimitLayer.new(1_000))
        .layer(&RateLimitLayer.new(5_000, 500))
        .layer(&TracingLayer.named("users-api"))
        .layer(&metrics_layer)
        .build();

    WeftApp.new(app).bind("0.0.0.0:8080")?.serve().await
}
```

継続渡しスタイルのミドルウェアチェーン向けに、`core.net.weft.handler` は `Middleware` プロトコル（`async fn call(&self, req: WeftRequest, next: Next) -> Response`）とアフィン型の `Next` 継続（`Next.new(...)`、`Next.from_handler(handler)`、`next.call(req).await`）も定義しています。カスタムミドルウェア内でレスポンスをログ出力する際は、`resp.status_code().code()` を通じてステータスコードを読み取ってください。

## TLS {#tls}

`TlsConfig.server()`（`core.net.tls`）を用いてサーバー TLS を設定します。`core.io.file.read_to_string_async`（または同期版の `core.io.file.read_to_string` / `core.io.fs.read_to_string`）で PEM クレデンシャルを読み込み、`Certificate.from_pem` と `PrivateKey.from_pem` でパースします：

```verum
mount core.io.file.{read_to_string_async};
mount core.net.tls.{TlsAcceptor, TlsConfig, TlsVersion};
mount core.security.x509.credential.{Certificate, PrivateKey};

async fn build_tls_acceptor() -> Result<(TlsConfig, TlsAcceptor), Text> {
    let cert_pem = read_to_string_async(&"/etc/tls/cert.pem").await.map_err(|e| f"{e}")?;
    let key_pem  = read_to_string_async(&"/etc/tls/key.pem").await.map_err(|e| f"{e}")?;

    let cert = Certificate.from_pem(&cert_pem).map_err(|e| f"{e}")?;
    let key  = PrivateKey.from_pem(&key_pem).map_err(|e| f"{e}")?;

    let tls_config = TlsConfig.server()
        .with_identity(cert, key)
        .with_min_version(TlsVersion.Tls12)
        .with_alpn(["h2", "http/1.1"]);

    let acceptor = TlsAcceptor.from_config(tls_config.clone());
    Result.Ok((tls_config, acceptor))
}
```

標準の Weft リスナー上で HTTPS を提供するには `tls_config` を直接 Weft の `server.serve_tls(tls_config).await?` に渡し、カスタム accept ループで `TlsStream` を取得するには `acceptor.accept(stream).await?` を呼び出してください。

## テスト {#tests}

テスト内で `WeftRequest` 値を直接構築し、`provide` でモックコンテキストを注入し、公開アクセサ（`status_code().code()` および `body_bytes()`）を通じてレスポンスを検査します：

```verum
mount core.collections.list.{List};
mount core.context.standard.{Database, Logger};
mount core.net.http.{Headers, Method};
mount core.net.weft.handler.{WeftRequest};

@test
async fn test_health_endpoint() {
    let mock_db = MockDatabase.empty();
    let mock_log = NullLogger.new();

    provide Database = mock_db,
            Logger = mock_log {
        let req = WeftRequest.new(Method.Get, "/health", Maybe.None, Headers.new(), List.new());
        let resp = route(req).await.unwrap();
        assert_eq(resp.status_code().code(), 200);
        assert_eq(resp.body_bytes(), "OK\n".as_bytes());
    }
}

@test
async fn test_user_not_found() {
    let mock_db = MockDatabase.empty();
    provide Database = mock_db,
            Logger = NullLogger.new() {
        let req = WeftRequest.new(Method.Get, "/users/999", Maybe.None, Headers.new(), List.new());
        let resp = route(req).await.unwrap();
        assert_eq(resp.status_code().code(), 404);
    }
}
```

## 本番運用チェックリスト {#production-checklist}

| 関心事 | 対応方法 |
| --- | --- |
| **バックプレッシャー** | `WeftApp.with_max_connections(...)` + `ListenerConfig.with_per_ip_max(...)` + `ConcurrencyLimitLayer`、またはカスタムループ上の `AsyncSemaphore.new(max)`。 |
| **読み取り制限** | `ConnectionConfig.max_request_size`、`JsonExtractorConfig.with_max_body_bytes(...)`、または明示的な `req.body_bytes().len()` チェック。 |
| **タイムアウト** | `ConnectionConfig`（`header_deadline_ms`、`body_deadline_ms`、`idle_deadline_ms`）、`TimeoutLayer`、およびアップストリーム I/O を囲む `core.async.timeout(...)`。 |
| **グレースフルシャットダウン** | `Signal.Int` / `Signal.Term` を捕捉 → `server.shutdown()`（または `GracefulShutdown.shutdown(timeout)`）。 |
| **TLS** | `server.serve_tls(TlsConfig.server()...)` または `TlsAcceptor.from_config(...)`。 |
| **メトリクス** | ルーターを `MetricsLayer`（`WeftMetricsRegistry.render_prometheus()`）でラップするか、カスタムの `Metrics.histogram(...)` / `Metrics.increment(...)` を記録。 |
| **トレーシングとロギング** | W3C `traceparent` 伝播のための `TracingLayer.named("...")` および構造化ログ用の `Logger.info(f"...")`。 |
| **認証** | ルーティング前のカスタム `Layer<H>` または `SpiffeAuthLayer`。 |
| **レート制限** | `RateLimitLayer`（`core.net.weft.backpressure`）または [cookbook/resilience](/ja/docs/cookbook/resilience) の `KeyedRateLimiter`。 |

## 関連項目 {#see-also}

- **[`stdlib/net`](/ja/docs/stdlib/net)** — `Request`、`Response`、`TcpStream`、`TlsAcceptor`、`TlsStream`。
- **[`core.net.weft`](/ja/docs/stdlib/net/weft/overview)** — `Router`、`WeftApp`、`ServiceBuilder`、および組み込みレイヤー。
- **[HTTP/3 サーバー](/ja/docs/cookbook/h3-server)** — QUIC と HTTP/3 上での Weft アプリケーションの提供。
- **[Nursery](/ja/docs/cookbook/nursery)** — 構造化されたシャットダウン。
- **[レジリエンス](/ja/docs/cookbook/resilience)** — リトライ、サーキットブレーカ、キー付きレートリミッタ。
- **[TCP](/ja/docs/cookbook/tcp)** — 下位のソケット層。
- **[タグ付きリテラル](/ja/docs/language/tagged-literals)** — `json#`、`url#`、`d#`。
- **[HTTP クライアント](/ja/docs/cookbook/http-client)** — クライアント側の実装。
- **[tutorials/http-service](/ja/docs/tutorials/http-service)** — 実用サービスのステップバイステップ構築ガイド。
