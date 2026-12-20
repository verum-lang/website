---
title: HTTP 服务端
description: 最小化的类型化 HTTP 服务端 — 路由、上下文依赖注入、优雅停机、中间件与 TLS。
locale: "zh"
canonicalId: "cookbook/http-server"
canonicalSha256: "012f72b190edea47"
slug: "/zh/docs/cookbook/http-server"
---

# HTTP 服务端 {#http-server}

一个精简但真实可用的 HTTP 服务端：类型化路由、通过上下文注入依赖、优雅停机、JSON 响应，以及中间件与 TLS 的扩展挂钩。基于 [`stdlib/net`](/zh/docs/stdlib/net) 构建。

:::caution{title="后端覆盖情况"}

共享的原子排空标志已由解释器和原生接收端检查覆盖，但这并不代表整个服务端生命周期都已完备。请求处理、超时、取消以及资源清理仍需通过所选后端进行检查；原生守卫清理也尚不完善。请参阅 [Listener](/zh/docs/stdlib/net/weft/listener) 与[异步后端覆盖情况](/zh/docs/stdlib/async)。

:::


## 最小可运行示例 {#minimum-working-example}

```verum
mount core.net.tcp.*;
mount core.net.http.*;
mount core.io.*;
mount core.async.*;

async fn serve() using [Database, Logger, Network] {
    let listener = TcpListener.bind("0.0.0.0:8080").await?;
    Logger.info("listening on :8080");

    nursery(on_error: wait_all) {
        loop {
            let (stream, peer) = listener.accept_async().await?;
            spawn handle(stream, peer);
        }
    }
    Result.Ok(())
}

async fn handle(mut stream: TcpStream, peer: SocketAddr)
    -> Result<(), Error>
    using [Database, Logger]
{
    let req = read_request(&mut stream).await?;
    Logger.info(f"{peer} {req.method} {req.path}");
    let resp = route(req).await.unwrap_or_else(error_response);
    write_response(&mut stream, &resp).await?;
    Result.Ok(())
}

fn error_response(e: Error) -> Response {
    // 500 构造器为 `internal_server_error`；响应体构建方法
    // 为 `.body(..)`，而非 `.with_body(..)`。
    Response.new(StatusCode.internal_server_error())
        .body(f"error: {e}".into_bytes())
}
```

`nursery` 包裹接收连接循环，确保每个派生的处理器任务都在 `serve` 返回前完成。请参阅 [cookbook/nursery](/zh/docs/cookbook/nursery)。

## 路由 {#routing}

```verum
async fn route(req: Request) -> Result<Response, Error>
    using [Database]
{
    match (req.method, req.path) {
        // 静态路由。响应构建器是 `core/net/weft/response_ext.vr` 中的
        // 自由函数，而非 `Response` 上的方法。
        (Method.Get, "/health") =>
            Result.Ok(resp_text("OK\n")),

        (Method.Get, "/version") =>
            Result.Ok(resp_json(json.stringify(&version_value()))),

        // 动态路由
        (Method.Get, path) if path.starts_with("/users/") => {
            let id: Int = path.strip_prefix("/users/").unwrap()
                .parse_int()
                .ok_or(Error.BadRequest)?;
            handle_get_user(id).await
        }

        (Method.Post, "/users") => handle_create_user(req).await,

        (Method.Delete, path) if path.starts_with("/users/") => {
            let id: Int = path.strip_prefix("/users/").unwrap()
                .parse_int()
                .ok_or(Error.BadRequest)?;
            handle_delete_user(id).await
        }

        _ => Result.Ok(Response.new(StatusCode.not_found())),
    }
}
```

对于超出简单分支的路由场景，请使用支持路径参数、中间件和正则路由的路由库（例如 `http_router` cog）。

## 使用带标签字面量生成 JSON 响应 {#json-responses-with-tagged-literals}

`find_user` 是你自己的辅助函数——`Database` 上下文刻意保持精简（仅包含 `query`、`execute`、`begin`、`commit`、`rollback`、`is_connected`），领域查询则位于其上层：

```verum
fn find_user(id: Int) -> Result<Maybe<User>, Text> using [Database] {
    let rows = Database.query("SELECT id, name, email FROM users WHERE id = $1",
                              [f"{id}"])?;
    Result.Ok(rows.first().map(User.from_row))
}
```

```verum
async fn handle_get_user(id: Int) -> Result<Response, Error>
    using [Database]
{
    match find_user(id)? {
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

`json#"""..."""` 会以防注入的安全方式拼接 `${…}` 插值——JSON 校验器能够区分值位置与键位置。请参阅 [language/tagged-literals](/zh/docs/language/tagged-literals#interpolation-expr-inside-tagged-literals)。

## 请求解析 {#request-parsing}

### 查询参数 {#query-parameters}

```verum
let filter = req.query_param(&"filter").unwrap_or("all");
let limit: Int = req.query_param(&"limit")
    .and_then(|s| s.parse_int())
    .unwrap_or(100);
```

### JSON 请求体 {#json-body}

```verum
mount core.net.weft.handler.{WeftRequest};
mount core.net.weft.response_ext.{resp_text, resp_json, resp_bad_request};
mount core.encoding.json;

async fn handle_create_user(req: WeftRequest) -> Result<Response, Error>
    using [Database]
{
    // 服务端请求将其请求体作为字段保存；不存在 `read_body()`，
    // 也不存在 `read_body_limited(n)` —— 请自行检查长度。
    let body = req.body_bytes();
    if body.len() > 1024 * 64 {
        return Result.Ok(resp_bad_request());
    }
    // `json.parse` 接收 TEXT；字节入口是 `json.decode_bytes`。
    // 两者均返回 `JsonValue` —— 此路径上没有单次调用的类型化解码，
    // 同样在响应端也没有单次调用的类型化编码，因此请从值中读取所需字段。
    let doc = json.decode_bytes(body)?;
    let payload = CreateUserRequest.from_json(&doc)?;   // 你的辅助函数
    let user = create_user(&payload)?;      // 你的辅助函数，基于 Database.execute
    Result.Ok(resp_json(json.stringify(&user_to_json(&user))))
}
@derive(Deserialize)
type CreateUserRequest is {
    name:  Text { !self.is_empty() && self.len() <= 128 },
    email: EmailAddr,
};
```

:::note{title="本页曾有四个不存在的名称，其中 JSON 相关修正会直接影响你的代码"}
以下各项均已对照 `core/` 核实并更正：

* **`Response.json(value)` 并不存在，也没有内置设施替你序列化记录。** `resp_json(body: Text)` 接收的是**已经构建好的** JSON 文本——只负责设置内容类型，别无其他。请自行构建 `JsonValue` 并调用 `json.stringify`（`core/encoding/json.vr`）；响应路径上没有 `@derive(Serialize)` 的自动往返转换。这是最有可能改变你代码写法的修正。
* `Response.with_body(..)` 不是方法。构建器是自由函数：`resp_status`、`resp_ok`、`resp_text`、`resp_json`、`resp_not_found`、`resp_bad_request`、`resp_internal_error`、`resp_with_header`、`resp_with_body_text`、`resp_with_body_bytes`。
* `.into_ok()` 在任何地方都不存在。请直接写 `Result.Ok(..)`。
* `req.read_body_limited(n)` 不存在；请读取请求体并自行检查长度。

各示例使用以下 API 拼写：

* **`req.uri` 不存在。** 服务端处理器接收的是 `WeftRequest`，其字段为 `method`、`path`、`raw_query`、`headers`、`body`、`path_params`、`peer_addr`。因此 `req.uri.path()` 应写作 `req.path`，而 `req.uri.query_param(..)` 应写作 `req.query_param(&..)`——它是请求自身的方法。
* **`req.read_body()` 也不存在。** 请求体是字段；通过 `req.body_bytes()` 和 `req.body_text()` 读取。
* **`StatusCode.internal_error()` 实际为 `internal_server_error()`。** 具名构造器包括 `ok`、`created`、`no_content`、`bad_request`、`unauthorized`、`forbidden`、`not_found`、`internal_server_error`。
* **`Response` 构建方法为 `.header(name, value)` 和 `.body(bytes)`** —— `with_` 前缀属于自由函数 `resp_with_*`，它们将响应作为第一个参数传入。

`StatusCode.ok()`、`Method.Get`、`json.parse` 以及 `@derive(Deserialize)` 均**真实存在**且保持不变。
:::

:::danger{title="响应上的第二个首部无法在 Tier 0 下存活"}
已核实且边界非常明确——第一个首部可以正常工作：

```verum
Response.new(StatusCode.ok()).header("a", "1")              // 正常
Response.new(StatusCode.ok()).header("a", "1").header("b", "2")
// 空指针解引用：op=opcode 0x63，位于 Headers.set (pc=24)
```

`Headers.set` 在压入新条目之前会调用 `self.entries.retain(…)` 移除已有条目，而对**非空**列表调用 `List.retain` 会在该操作码处崩溃——一个包含 `List` 字段的十二行用户记录即可复现该问题，不涉及任何标准库类型。在空列表上循环体从不执行，因此第一个首部能够成功写入。

这同时波及了自由构建函数：`resp_with_header`、`resp_with_body_text` 和 `resp_with_body_bytes` 都会调到 `set`，而带 body 的两个函数还会写入 `content-length`，因此它们自身就会触发第二次写入。`Headers.append`（仅执行压入）可以正常使用，通过 `headers.get` / `get_all` 读取也可以正常工作。

`Response.header` 本身已修复：它过去会调用一个不存在的 `Headers.insert` 并在报错时打印一组映射类型的候选列表导致 panic。
:::

`name` 上的精化类型会在反序列化时进行校验——空名称或过长名称的请求体在进入处理器之前就会被拒绝。

### 读取首部 {#header-reading}

```verum
let ua = req.headers.get("user-agent").unwrap_or("unknown");
let auth = req.headers.get("authorization")
    .and_then(|h| h.strip_prefix("Bearer "))
    .ok_or(Error.Unauthorized)?;
```

## 优雅停机 {#graceful-shutdown}

在 Linux 和 macOS 上，服务端可以在接收连接循环运行的同时等待 SIGINT 或 SIGTERM。如果希望 SIGHUP 继续保持“重新加载配置”的语义，请显式选择这两个信号。

```verum
mount core.signal.{wait_for, SignalStreamError};
mount core.sys.signal.Signal;

async fn server_stop_signal() -> Result<Signal, SignalStreamError> {
    let watched = [Signal.Int, Signal.Term];
    wait_for(&watched).await
}
```

将 `server_stop_signal()` 与接收连接循环并行运行。收到 `Ok(signal)` 时，在服务端的 `GracefulShutdown` 控制器上调用 `shutdown.initiate()` 并停止接受新连接。若收到 `Err(error)`，则按信号监听失败处理。保持每个连接的 `shutdown.track()` 守卫存活直至其处理器退出，然后在返回之前等待 `shutdown.wait_drained(timeout)`。请参阅[信号订阅参考](../stdlib/signal.md)。

## 背压 {#backpressure}

使用 `Semaphore` 限制并发连接数：

```verum
let sem = Semaphore.new(1000);

nursery {
    loop {
        let (stream, peer) = listener.accept_async().await?;
        let permit = sem.acquire().await;      // 满载时阻塞等待
        spawn async move {
            handle(stream, peer).await
                .unwrap_or_else(log_error);
            drop(permit);
        };
    }
}
```

设置 1000 个槽位后，第 1001 个请求会在 TCP `SYN` 积压队列中排队，直到信号量释放许可为止。

## 中间件 {#middleware}

一个简单的中间件链模式：

```verum
type Middleware is fn(Request, Next) -> Future<Output = Result<Response, Error>>
    using [Database, Logger];

type Next is fn(Request) -> Future<Output = Result<Response, Error>>
    using [Database, Logger];

async fn with_logging(req: Request, next: Next) -> Result<Response, Error>
    using [Logger]
{
    let start = Clock.now();
    let resp = next(req.clone()).await;
    let elapsed = Clock.now() - start;

    match &resp {
        Result.Ok(r)  => Logger.info(f"{req.method} {req.path} {r.status} {elapsed}"),
        Result.Err(e) => Logger.error(f"{req.method} {req.path} error: {e}"),
    }
    resp
}

async fn with_auth(req: Request, next: Next) -> Result<Response, Error> {
    let auth = req.headers.get("authorization")
        .ok_or(Error.Unauthorized)?;
    if !validate_token(auth) {
        return Result.Ok(Response.new(StatusCode.unauthorized()));
    }
    next(req).await
}
```

通过将中间件列表折叠包裹在核心处理器外层来组合：

```verum
let middlewares = List.from([with_logging, with_auth]);
let handler = middlewares.iter().rfold(
    route as Next,
    |inner, mw| Next.from(move |req| mw(req, inner.clone())),
);
```

Verum 使用 `List<T>`（而非 Rust 的 `Vec<T>`），并通过 `List.from([...])` 或 `[a, b, c]` 字面量构造列表——绝不使用 `vec!` 宏。

## TLS {#tls}

不存在 `TlsListener`，也不存在 `TlsConfig.new()`。服务端应使用 `TlsConfig.server()` 进行配置、使用 `TlsAcceptor` 包装套接字，且身份凭据需以解析后的值而非路径传入：

```verum
mount core.net.tls.{TlsConfig, TlsAcceptor};
mount core.security.x509.credential.{Certificate, PrivateKey};

let cert = Certificate.from_pem(&fs.read_text("/etc/tls/cert.pem").await?)?;
let key  = PrivateKey.from_pem(&fs.read_text("/etc/tls/key.pem").await?)?;

let tls_config = TlsConfig.server()
    .with_identity(cert, key)
    .with_alpn(["h2", "http/1.1"]);

let acceptor = TlsAcceptor.from_config(tls_config);
```

`with_cert_file` / `with_key_file` / `with_alpn_protocols` 均不存在；真实的方法名是 `with_identity` 和 `with_alpn`，此外配置对象还提供 `with_min_version` / `with_max_version` / `with_verify_mode`。

循环的其余部分完全相同——`acceptor.accept(stream)` 返回实现了相同读写接口的 `TlsStream`。

## 测试 {#tests}

```verum
@test
async fn test_health_endpoint() {
    let mock_db = MockDatabase.empty();
    let mock_log = NullLogger.new();

    provide Database = mock_db,
            Logger = mock_log {
        let req = Request.new(Method.Get, "/health");
        let resp = route(req).await.unwrap();
        assert_eq(resp.status.code(), 200);
        assert_eq(resp.body, b"OK\n");
    }
}

@test
async fn test_user_not_found() {
    let mock_db = MockDatabase.empty();
    provide Database = mock_db,
            Logger = NullLogger.new() {
        let req = Request.new(Method.Get, "/users/999");
        let resp = route(req).await.unwrap();
        assert_eq(resp.status.code(), 404);
    }
}
```

## 生产检查清单 {#production-checklist}

| 关注点 | 应对措施 |
|---|---|
| **背压** | `Semaphore.new(max_connections)`。 |
| **读取限制** | 在处理器中检查 `req.body_bytes().len()` —— 不存在 `read_body_limited`。 |
| **超时控制** | 在 IO 周围使用 `timeout(30.secs(), req.parse())`。 |
| **优雅停机** | SIGINT → 停止接受连接 → 排空 nursery。 |
| **TLS** | `TlsAcceptor.from_config(TlsConfig.server()…)`。 |
| **CORS** | 设置 `Access-Control-*` 首部的中间件。 |
| **指标监控** | 包装每个处理器；发送 `Metrics.observe(...)`。 |
| **日志记录** | 结构化日志 —— 带请求 ID 的 `Logger.info(f"...")`。 |
| **身份认证** | 中间件 —— 在路由前完成校验。 |
| **限流** | 见 [cookbook/resilience](/zh/docs/cookbook/resilience) 中的 `RateLimiter`。 |

## 延伸阅读 {#see-also}

- **[`stdlib/net`](/zh/docs/stdlib/net)** — `Request`、`Response`、`TcpStream`、`TlsAcceptor`、`TlsStream`。
- **[Nursery](/zh/docs/cookbook/nursery)** — 结构化停机。
- **[弹性（Resilience）](/zh/docs/cookbook/resilience)** — 重试、断路器与限流器。
- **[TCP](/zh/docs/cookbook/tcp)** — 底层套接字层。
- **[带标签字面量](/zh/docs/language/tagged-literals)** — `json#`、`url#`、`d#`。
- **[HTTP 客户端](/zh/docs/cookbook/http-client)** — 客户端对应实现。
- **[tutorials/http-service](/zh/docs/tutorials/http-service)** — 一步步构建真实服务。
