---
title: HTTP 服务端
description: "使用 Weft 路由、上下文依赖注入、JSON 提取、优雅停机、背压、中间件与 TLS 构建类型化 HTTP 服务端。"
locale: "zh"
canonicalId: "cookbook/http-server"
canonicalSha256: "ddc87f8dd81d3ebf"
slug: "/zh/docs/cookbook/http-server"
---

# HTTP 服务端 {#http-server}

使用 Weft（`core.net.weft`）构建类型化 HTTP 服务端：基数树路由、上下文注入依赖、JSON 请求提取与响应、优雅停机、背压、可组合中间件层以及 TLS 终结。请参阅 [`stdlib/net`](/zh/docs/stdlib/net) 与 [`core.net.weft`](/zh/docs/stdlib/net/weft/overview)。

:::caution{title="后端覆盖情况"}

共享的原子排空标志已由解释器和原生接收端检查覆盖，但这并不代表整个服务端生命周期都已完备。请求处理、超时、取消以及资源清理仍需通过所选后端进行检查；原生守卫清理也尚不完善。请参阅 [Listener](/zh/docs/stdlib/net/weft/listener) 与 [异步后端覆盖情况](/zh/docs/stdlib/async)。

:::

## 快速开始 {#quick-start}

无需绑定实时 TCP 端口，直接基于 `core.net.http.{Request, Response, StatusCode}` 测试纯 HTTP 处理器函数：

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

## 最小可运行示例 {#minimum-working-example}

Weft 的 `Router` 与 `WeftApp` 负责管理 HTTP/1.1 连接循环、请求解析、请求头/请求体截止时间以及并发上限。处理器实现 `Handler`（或通过 `ClosureHandler.new` 包装闭包），接收 `WeftRequest`，并返回 `Result<Response, WeftError>`：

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

当你需要自定义原始 TCP 接收循环而非使用 `WeftApp` 时，请注意 `TcpListener.bind` 是**同步**的（`public fn bind<A: ToSocketAddrs>(addr: A) -> Result<TcpListener, IoError>`），而 `listener.accept_async().await` 是异步的：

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

`nursery` 包裹接收循环，确保每个派生的连接任务都在 `raw_accept_loop` 返回前完成。请参阅 [cookbook/nursery](/zh/docs/cookbook/nursery)。

## 路由 {#routing}

使用 `core.net.weft.router.Router` 处理静态路径、类型化路径参数（`:id`）、尾部通配符（`*rest`）、嵌套子路由器（`.nest`）以及兜底处理器（`.fallback`）。`WeftRequest` 暴露了公开字段（`method`、`path`、`raw_query`、`headers`、`body`、`path_params`、`peer_addr`）与访问器（`path_param`、`path_param_int`、`query_param`、`header`、`body_bytes`、`body_text`）：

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

当使用 `Router.get("/users/:id", handler)` 时，路由器会自动填充 `req.path_params`，因此处理器可以直接通过 `req.path_param_int(&"id")` 或 `core.net.weft.handler.path_int(&mut req, &"id")` 读取已解析的整数。

## 使用标记字面量返回 JSON 响应 {#json-responses-with-tagged-literals}

标准 `Database` 上下文提供极简 SQL 接口（`query`、`execute`、`begin`、`commit`、`rollback`、`is_connected`）。`Database.query` 返回 `Result<QueryResult, Text>`，其行记录位于 `result.rows` 中：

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
mount core.net.http.{Response, StatusCode};
mount core.net.weft.error.{WeftError};

async fn handle_get_user(id: Int) -> Result<Response, WeftError>
    using [Database]
{
    let maybe_user = find_user(id).map_err(|msg| WeftError.Internal(msg))?;
    match maybe_user {
        Maybe.Some(u) => {
            let body = json#"""
                {
                    "id":    ${u.id},
                    "name":  ${u.name},
                    "email": ${u.email}
                }
            """.into_bytes();
            Result.Ok(Response.new(StatusCode.ok())
                .header("content-type", "application/json")
                .body(body))
        }
        Maybe.None => Result.Ok(Response.new(StatusCode.not_found())),
    }
}
```

`json#"""..."""` 以防注入的安全拼接方式插值 `${...}`——JSON 校验器会区分值位置与键位置。请参阅 [language/tagged-literals](/zh/docs/language/tagged-literals#interpolation-expr-inside-tagged-literals)。

## 请求解析 {#request-parsing}

### 查询参数 {#query-parameters}

`WeftRequest.query_param(&name)` 返回经过百分号解码的 `Maybe<Text>`。由于 `Text.parse_int()` 返回 `Result<Int, ParseError>`，请在 `.and_then(...)` 中使用 `.ok()` 将其转换为 `Maybe<Int>`：

```verum
let filter = req.query_param(&"filter").unwrap_or("all");
let limit: Int = req.query_param(&"limit")
    .and_then(|s| s.parse_int().ok())
    .unwrap_or(100);
```

### JSON 请求体 {#json-body}

`WeftRequest` 直接持有其缓冲后的请求体（`req.body_bytes()` / `req.body_text()`）。你可以先执行大小上限检查，再用 `core.encoding.json.decode_bytes` 将原始字节解析为 `JsonValue`，或者使用 Weft 的五道闸门 `Json<T>` 提取器（`core.net.weft.json_extractor.extract_json`），它会依次校验 `Content-Type`（`415`）、请求体大小（`413`）、UTF-8 合法性（`400`）、JSON 语法（`400`）以及 `JsonDeserialize<T>` / 精化约束（`422`）：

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

使用 Weft 的类型化提取器时，请为负载类型实现 `JsonDeserialize<T>`，并调用 `extract_json<CreateUserRequest>(&req, JsonExtractorConfig.default().with_max_body_bytes(64 * 1024))`——任何 `JsonExtractError` 均可通过 `.into_response()` 直接转换为 HTTP 响应。

:::note{title="响应构建器与请求头辅助函数"}

`core.net.http.Response` 将私有字段封装在访问器（`status_code()`、`http_version()`、`headers()`、`body_bytes()`、`body_text()`、`into_body()`）之后，并提供可链式调用的构建器：`Response.new(StatusCode.ok())`、`.status(code)`、`.header(name, value)`、`.with_headers(headers)` 以及 `.body(bytes)`。

具名 `StatusCode` 构造器包括 `ok()`、`created()`、`no_content()`、`bad_request()`、`unauthorized()`、`forbidden()`、`not_found()` 与 `internal_server_error()`；任意状态码可使用 `StatusCode.new(code)`。

如需更简洁的响应构造，`core.net.weft.response_ext` 导出了自由函数：`resp_status`、`resp_ok`、`resp_text`、`resp_json`、`resp_not_found`、`resp_bad_request`、`resp_internal_error`、`resp_with_header`、`resp_with_body_text` 与 `resp_with_body_bytes`。`resp_json(body: Text)` 会为已序列化的 JSON 字符串（例如来自 `json.stringify(&value)` 或 `json#"""..."""` 字面量）设置 `content-type: application/json` 与 `content-length`。

:::

### 读取请求头 {#header-reading}

`Headers.get(&self, name: &Text)` 执行不区分大小写的查找，并接收 `&Text`。请使用 `req.header(&name)` 或 `req.headers.get(&name)`：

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

## 优雅停机 {#graceful-shutdown}

在 Linux 与 macOS 上，服务端可在运行接收循环的同时等待 `SIGINT` 或 `SIGTERM`。如果 `SIGHUP` 仍用于“重载配置”，请显式选择这两个信号：

```verum
mount core.signal.{wait_for, SignalStreamError};
mount core.sys.signal.Signal;

async fn server_stop_signal() -> Result<Signal, SignalStreamError> {
    let watched = [Signal.Int, Signal.Term];
    wait_for(&watched).await
}
```

将 `server_stop_signal()` 与接收循环并发运行。对于 Weft 的 `Server<H>`，调用 `server.begin_drain()` 以停止接收新连接并在 keep-alive 连接上标记 `Connection: close`，或调用 `server.shutdown()` 以排空连接并取消共享的 `CancellationToken`。对于自定义 TCP 循环，可将 `core.net.shutdown.GracefulShutdown`（`shutdown.initiate()`、逐连接的 `shutdown.track()` 守卫以及 `shutdown.wait_drained(timeout).await`）与信号 future 配对使用。请参阅[信号订阅参考](../stdlib/signal.md)。

## 背压 {#backpressure}

在 Weft 中，`ListenerConfig` 同时强制执行全局并发上限（`with_max_connections`，默认 `10_000`）与单对端 IP 上限（`with_per_ip_max`，默认 `100`），而 `ConcurrencyLimitLayer`（`core.net.weft.backpressure`）通过快速失败的 `503 Service Unavailable` 过载抛弃来限制正在执行的处理器调用。

在自定义异步接收循环中，请使用 `core.async.semaphore.AsyncSemaphore`（与阻塞线程的 `core.sync.semaphore.Semaphore` 相对的异步实现）。`AsyncSemaphore.acquire().await` 返回 `Result<SemaphorePermit, SemaphoreError>`：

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

当有 1,000 个许可时，第 1,001 个连接会在 TCP 监听积压队列中等待，直到某个活跃任务完成并释放其 `SemaphorePermit`。

## 中间件 {#middleware}

Weft 将中间件表示为通过 `ServiceBuilder`（`core.net.weft.service`）链式组合的 `Layer<Inner>` 转换器。每个 `Layer` 包装一个内层 `Handler` 并返回新的 `Handler`：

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

对于延续传递风格（continuation-style）的中间件链，`core.net.weft.handler` 还定义了 `Middleware` 协议（`async fn call(&self, req: WeftRequest, next: Next) -> Response`）以及仿射延续 `Next`（`Next.new(...)`、`Next.from_handler(handler)`、`next.call(req).await`）。在自定义中间件中记录响应日志时，请通过 `resp.status_code().code()` 读取状态码。

## TLS {#tls}

使用 `TlsConfig.server()`（`core.net.tls`）配置服务端 TLS，通过 `core.io.file.read_to_string_async`（或同步的 `core.io.file.read_to_string` / `core.io.fs.read_to_string`）加载 PEM 凭据，并用 `Certificate.from_pem` 与 `PrivateKey.from_pem` 解析：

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

将 `tls_config` 直接传入 Weft 的 `server.serve_tls(tls_config).await?` 即可通过标准 Weft 监听器提供 HTTPS 服务；或在自定义接收循环中调用 `acceptor.accept(stream).await?` 以获取 `TlsStream`。

## 测试 {#tests}

在测试中直接构造 `WeftRequest` 值，通过 `provide` 注入模拟上下文，并通过公开访问器（`status_code().code()` 与 `body_bytes()`）检查响应：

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

## 生产检查清单 {#production-checklist}

| 关注点 | 应对措施 |
| --- | --- |
| **背压** | `WeftApp.with_max_connections(...)` + `ListenerConfig.with_per_ip_max(...)` + `ConcurrencyLimitLayer`，或在自定义循环中使用 `AsyncSemaphore.new(max)`。 |
| **读取限制** | `ConnectionConfig.max_request_size`、`JsonExtractorConfig.with_max_body_bytes(...)`，或显式检查 `req.body_bytes().len()`。 |
| **超时** | `ConnectionConfig`（`header_deadline_ms`、`body_deadline_ms`、`idle_deadline_ms`）、`TimeoutLayer`，以及围绕上游 I/O 的 `core.async.timeout(...)`。 |
| **优雅停机** | 捕获 `Signal.Int` / `Signal.Term` → `server.shutdown()`（或 `GracefulShutdown.shutdown(timeout)`）。 |
| **TLS** | `server.serve_tls(TlsConfig.server()...)` 或 `TlsAcceptor.from_config(...)`。 |
| **指标监控** | 使用 `MetricsLayer`（`WeftMetricsRegistry.render_prometheus()`）包装路由器，或记录自定义 `Metrics.histogram(...)` / `Metrics.increment(...)`。 |
| **链路追踪与日志** | 使用 `TracingLayer.named("...")` 传播 W3C `traceparent`，并使用 `Logger.info(f"...")` 输出结构化日志。 |
| **认证** | 在路由之前接入自定义 `Layer<H>` 或 `SpiffeAuthLayer`。 |
| **限流** | 使用 `RateLimitLayer`（`core.net.weft.backpressure`）或 [cookbook/resilience](/zh/docs/cookbook/resilience) 中的 `KeyedRateLimiter`。 |

## 另请参阅 {#see-also}

- **[`stdlib/net`](/zh/docs/stdlib/net)** —— `Request`、`Response`、`TcpStream`、`TlsAcceptor`、`TlsStream`。
- **[`core.net.weft`](/zh/docs/stdlib/net/weft/overview)** —— `Router`、`WeftApp`、`ServiceBuilder` 与内置层。
- **[HTTP/3 服务端](/zh/docs/cookbook/h3-server)** —— 通过 QUIC 与 HTTP/3 提供 Weft 应用服务。
- **[Nursery](/zh/docs/cookbook/nursery)** —— 结构化停机。
- **[弹性容错](/zh/docs/cookbook/resilience)** —— 重试、熔断器与键控限流器。
- **[TCP](/zh/docs/cookbook/tcp)** —— 底层套接字抽象。
- **[标记字面量](/zh/docs/language/tagged-literals)** —— `json#`、`url#`、`d#`。
- **[HTTP 客户端](/zh/docs/cookbook/http-client)** —— 对应的客户端实现。
- **[tutorials/http-service](/zh/docs/tutorials/http-service)** —— 从零构建真实服务的分步教程。
