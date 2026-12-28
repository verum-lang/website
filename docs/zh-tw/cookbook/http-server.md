---
title: HTTP 伺服器
description: 使用 Weft 路由、上下文依賴注入、JSON 提取、優雅關機、背壓、中介軟體與 TLS 建構型別化 HTTP 伺服器。
locale: "zh-tw"
canonicalId: "cookbook/http-server"
canonicalSha256: "0a31eb66d9ac3a17"
slug: "/zh-tw/docs/cookbook/http-server"
---

# HTTP 伺服器 {#http-server}

使用 Weft（`core.net.weft`）建構型別化 HTTP 伺服器：基數樹（radix-tree）路由、上下文注入依賴項、JSON 請求提取與回應、優雅關機、背壓（backpressure）、可組合中介軟體層，以及 TLS 終端。請參閱 [`stdlib/net`](/zh-tw/docs/stdlib/net) 與 [`core.net.weft`](/zh-tw/docs/stdlib/net/weft/overview)。

:::caution{title="後端涵蓋範圍"}

共用的原子排空旗標（atomic drain flag）已經過直譯器與原生接收端檢查的測試涵蓋。這並不代表已驗證整個伺服器的生命週期。請求處理、逾時、取消與資源清理仍需透過所選定的後端進行檢查；原生保護機制（native guard）的清理目前仍未完成。請參閱 [Listener](/zh-tw/docs/stdlib/net/weft/listener) 與[非同步後端涵蓋範圍](/zh-tw/docs/stdlib/async)。

:::

## 快速入門 {#quick-start}

無需繫結實際的 TCP 連接埠，直接透過 `core.net.http.{Request, Response, StatusCode}` 測試純 HTTP 處理函式：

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

## 最小可運作範例 {#minimum-working-example}

Weft 的 `Router` 與 `WeftApp` 負責管理 HTTP/1.1 連線迴圈、請求解析、標頭／主體期限（deadline）與並行上限。處理函式（handler）實作 `Handler`（或使用 `ClosureHandler.new` 包裝閉包），接收 `WeftRequest`，並回傳 `Result<Response, WeftError>`：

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

當你需要自訂原始 TCP 接受迴圈而非使用 `WeftApp` 時，請注意 `TcpListener.bind` 為**同步**函式（`public fn bind<A: ToSocketAddrs>(addr: A) -> Result<TcpListener, IoError>`），而 `listener.accept_async().await` 則為非同步函式：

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

`nursery` 包圍接受迴圈，確保每個生成的連線任務都在 `raw_accept_loop` 返回前完成。請參閱 [cookbook/nursery](/zh-tw/docs/cookbook/nursery)。

## 路由 {#routing}

使用 `core.net.weft.router.Router` 處理靜態路徑、具型別路徑參數（`:id`）、尾端萬用字元（`*rest`）、巢狀子路由器（`.nest`）與備援處理（`.fallback`）。`WeftRequest` 公開欄位（`method`、`path`、`raw_query`、`headers`、`body`、`path_params`、`peer_addr`）與存取子（`path_param`、`path_param_int`、`query_param`、`header`、`body_bytes`、`body_text`）：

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

當使用 `Router.get("/users/:id", handler)` 時，路由器會自動填入 `req.path_params`，因此處理函式可以直接透過 `req.path_param_int(&"id")` 或 `core.net.weft.handler.path_int(&mut req, &"id")` 讀取已解析的整數。

## 使用標記字面值的 JSON 回應 {#json-responses-with-tagged-literals}

標準 `Database` 上下文提供精簡的 SQL 介面（`query`、`execute`、`begin`、`commit`、`rollback`、`is_connected`）。`Database.query` 回傳 `Result<QueryResult, Text>`，其資料列位於 `result.rows`：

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

`json#"""..."""` 會以防止注入（injection-safe）的方式接合插值 `${...}` —— JSON 驗證器會區分值位置與鍵位置。請參閱 [language/tagged-literals](/zh-tw/docs/language/tagged-literals#interpolation-expr-inside-tagged-literals)。

## 請求解析 {#request-parsing}

### 查詢參數 {#query-parameters}

`WeftRequest.query_param(&name)` 回傳已套用百分比解碼（percent-decoding）的 `Maybe<Text>`。由於 `Text.parse_int()` 回傳 `Result<Int, ParseError>`，請在 `.and_then(...)` 中使用 `.ok()` 將其轉換為 `Maybe<Int>`：

```verum
let filter = req.query_param(&"filter").unwrap_or("all");
let limit: Int = req.query_param(&"limit")
    .and_then(|s| s.parse_int().ok())
    .unwrap_or(100);
```

### JSON 主體 {#json-body}

`WeftRequest` 直接持有緩衝後的主體（`req.body_bytes()` / `req.body_text()`）。你可以在強制檢查大小上限後使用 `core.encoding.json.decode_bytes` 將原始位元組解析為 `JsonValue`，或者使用 Weft 的五關卡 `Json<T>` 提取器（`core.net.weft.json_extractor.extract_json`），其會依序檢查 `Content-Type`（`415`）、主體大小（`413`）、UTF-8 有效性（`400`）、JSON 語法（`400`），以及 `JsonDeserialize<T>`／精煉型別約束（`422`）：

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

使用 Weft 的具型別提取器時，請為你的酬載型別實作 `JsonDeserialize<T>`，並呼叫 `extract_json<CreateUserRequest>(&req, JsonExtractorConfig.default().with_max_body_bytes(64 * 1024))` —— 任何 `JsonExtractError` 皆可透過 `.into_response()` 直接轉換為 HTTP 回應。

:::note{title="回應建構器與標頭輔助函式"}

`core.net.http.Response` 將私有欄位封裝在存取子（`status_code()`、`http_version()`、`headers()`、`body_bytes()`、`body_text()`、`into_body()`）後方，並提供可串接的建構器：`Response.new(StatusCode.ok())`、`.status(code)`、`.header(name, value)`、`.with_headers(headers)` 與 `.body(bytes)`。

具名的 `StatusCode` 建構函式包含 `ok()`、`created()`、`no_content()`、`bad_request()`、`unauthorized()`、`forbidden()`、`not_found()` 與 `internal_server_error()`；任意狀態碼則可使用 `StatusCode.new(code)`。

針對簡潔的回應，`core.net.weft.response_ext` 匯出了自由函式：`resp_status`、`resp_ok`、`resp_text`、`resp_json`、`resp_not_found`、`resp_bad_request`、`resp_internal_error`、`resp_with_header`、`resp_with_body_text` 與 `resp_with_body_bytes`。`resp_json(body: Text)` 會為已序列化的 JSON `Text`（例如對 `JsonValue` 或 `json#"""..."""` 字面值呼叫 `json.stringify(&value)` 所得的結果）設定 `content-type: application/json` 與 `content-length`。

:::

### 讀取標頭 {#header-reading}

`Headers.get(&self, name: &Text)` 執行不分大小寫的查詢並接受 `&Text`。請使用 `req.header(&name)` 或 `req.headers.get(&name)`：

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

## 優雅關機 {#graceful-shutdown}

在 Linux 與 macOS 上，伺服器可以在執行接受迴圈的同時等待 `SIGINT` 或 `SIGTERM`。如果希望 `SIGHUP` 仍保留「重新載入組態」的語意，請明確只選用這兩個訊號：

```verum
mount core.signal.{wait_for, SignalStreamError};
mount core.sys.signal.Signal;

async fn server_stop_signal() -> Result<Signal, SignalStreamError> {
    let watched = [Signal.Int, Signal.Term];
    wait_for(&watched).await
}
```

將 `server_stop_signal()` 與接受迴圈並行執行。針對 Weft 的 `Server<H>`，呼叫 `server.begin_drain()` 以停止接受新連線並在 keep-alive 連線加上 `Connection: close`，或呼叫 `server.shutdown()` 以進行排空並取消共用的 `CancellationToken`。針對自訂 TCP 迴圈，請將 `core.net.shutdown.GracefulShutdown`（`shutdown.initiate()`、每條連線的 `shutdown.track()` 守衛，以及 `shutdown.wait_drained(timeout).await`）與訊號 Future 配對使用。請參閱[訊號訂閱參考](../stdlib/signal.md)。

## 背壓 {#backpressure}

在 Weft 中，`WeftApp.with_max_connections` 會設定全域並行連線上限（預設 `10_000`），而 `ListenerConfig.with_per_ip_max` 則會設定單一對端 IP 上限（預設 `100`），同時 `ConcurrencyLimitLayer`（`core.net.weft.backpressure`）會以快速失敗的 `503 Service Unavailable` 負載卸載機制來限制執行中的處理函式呼叫數。

在自訂非同步接受迴圈中，請使用 `core.async.semaphore.AsyncSemaphore`（對應執行緒阻塞型 `core.sync.semaphore.Semaphore` 的非同步版本）。`AsyncSemaphore.acquire().await` 回傳 `Result<SemaphorePermit, SemaphoreError>`：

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

當設有 1,000 個許可（permit）時，第 1,001 條連線會在 TCP 監聽積壓佇列（listen backlog）中等待，直到某個活躍任務結束並釋放其 `SemaphorePermit`。

## 中介軟體 {#middleware}

Weft 將中介軟體表示為可組合的 `Layer<Inner>` 轉換器，並透過 `ServiceBuilder`（`core.net.weft.service`）串接。每個 `Layer` 會包裝一個內層 `Handler` 並回傳新的 `Handler`：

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

針對接續風格（continuation-style）的中介軟體鏈，`core.net.weft.handler` 也定義了 `Middleware` 協定（`async fn call(&self, req: WeftRequest, next: Next) -> Response`）與仿射型別（affine）接續 `Next`（`Next.new(...)`、`Next.from_handler(handler)`、`next.call(req).await`）。在自訂中介軟體中記錄回應日誌時，請透過 `resp.status_code().code()` 讀取狀態碼。

## TLS {#tls}

使用 `TlsConfig.server()`（`core.net.tls`）組態伺服器 TLS，透過 `core.io.file.read_to_string_async`（或同步版本 `core.io.file.read_to_string` / `core.io.fs.read_to_string`）載入 PEM 憑證資料，並使用 `Certificate.from_pem` 與 `PrivateKey.from_pem` 進行解析：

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

將 `tls_config` 直接傳入 Weft 的 `server.serve_tls(tls_config).await?` 即可在標準 Weft 監聽器上提供 HTTPS 服務；或者在自訂接受迴圈中呼叫 `acceptor.accept(stream).await?` 以取得 `TlsStream`。

## 測試 {#tests}

在測試中直接建構 `WeftRequest` 值、透過 `provide` 注入模擬（mock）上下文，並透過公開存取子（`status_code().code()` 與 `body_bytes()`）檢查回應：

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

## 正式環境檢查清單 {#production-checklist}

| 考量項目 | 應採取的做法 |
| --- | --- |
| **背壓** | `WeftApp.with_max_connections(...)` + `ListenerConfig.with_per_ip_max(...)` + `ConcurrencyLimitLayer`，或在自訂迴圈中使用 `AsyncSemaphore.new(max)`。 |
| **讀取限制** | `ConnectionConfig.max_request_size`、`JsonExtractorConfig.with_max_body_bytes(...)`，或顯式檢查 `req.body_bytes().len()`。 |
| **逾時** | `ConnectionConfig`（`header_deadline_ms`、`body_deadline_ms`、`idle_deadline_ms`）、`TimeoutLayer`，以及在上游 I/O 外圍加上 `core.async.timeout(...)`。 |
| **優雅關機** | 攔截 `Signal.Int` / `Signal.Term` → `server.shutdown()`（或 `GracefulShutdown.shutdown(timeout)`）。 |
| **TLS** | `server.serve_tls(TlsConfig.server()...)` 或 `TlsAcceptor.from_config(...)`。 |
| **指標** | 使用 `MetricsLayer` 包裝路由器（`WeftMetricsRegistry.render_prometheus()`），或記錄自訂的 `Metrics.histogram(...)` / `Metrics.increment(...)`。 |
| **追蹤與日誌** | 使用 `TracingLayer.named("...")` 傳遞 W3C `traceparent`，並使用 `Logger.info(f"...")` 輸出結構化日誌。 |
| **驗證** | 在路由之前掛載自訂 `Layer<H>` 或 `SpiffeAuthLayer`。 |
| **速率限制** | `RateLimitLayer`（`core.net.weft.backpressure`）或 [cookbook/resilience](/zh-tw/docs/cookbook/resilience) 中的 `KeyedRateLimiter`。 |

## 延伸閱讀 {#see-also}

- **[`stdlib/net`](/zh-tw/docs/stdlib/net)** — `Request`、`Response`、`TcpStream`、`TlsAcceptor`、`TlsStream`。
- **[`core.net.weft`](/zh-tw/docs/stdlib/net/weft/overview)** — `Router`、`WeftApp`、`ServiceBuilder` 與內建中介軟體層。
- **[HTTP/3 伺服器](/zh-tw/docs/cookbook/h3-server)** — 透過 QUIC 與 HTTP/3 提供 Weft 應用程式服務。
- **[Nursery](/zh-tw/docs/cookbook/nursery)** — 結構化關機。
- **[容錯與韌性](/zh-tw/docs/cookbook/resilience)** — 重試、斷路器（circuit breaker）、分鍵速率限制器（keyed rate limiter）。
- **[TCP](/zh-tw/docs/cookbook/tcp)** — 底層 socket 層。
- **[標記字面值](/zh-tw/docs/language/tagged-literals)** — `json#`、`url#`、`d#`。
- **[HTTP 用戶端](/zh-tw/docs/cookbook/http-client)** — 用戶端對應指南。
- **[tutorials/http-service](/zh-tw/docs/tutorials/http-service)** — 一步步建構真實服務的教學。
