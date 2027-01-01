---
sidebar_position: 1
title: "Weft — 可验证服务器框架"
description: "Service / Layer / Handler / Router、传输层、精化类型化路由、监督树集成、确定性仿真、WASM 过滤器与 SPIFFE 身份。"
status: partial
status_detail: "伞状套件 core-tests/net/weft 以及专用子模块套件（adaptive、arena_pool、backpressure、bufpool、connection、dst、error、h3_conversion、h3_priority、handler、health、http3、listener、refined_routes、router、service、spiffe、transport）已在解释器下通过；端到端原生监听与关闭服务以及 AOT 对等性需要单独验证。"
locale: "zh"
canonicalId: "stdlib/net/weft/overview"
canonicalSha256: "9991f14f5a8b119d"
slug: "/zh/docs/stdlib/net/weft/overview"
---

# `core.net.weft` — Weft 服务器框架 {#core-net-weft-weft-server-framework}

Weft（`core/rings.toml` 中的 **Ring 5 — domain**）是 Verum 的类型化 HTTP 服务器与中间件框架。它将可组合的 `Service`/`Layer` 流水线与基数树路由、带谓词检查的路径校验（`refined_routes`）、纯 Verum 实现的 SPIFFE JWT-SVID 与 X.509-SVID 认证（`spiffe`）、编译器推断的中间件计算属性、OTP 风格监督树（`core.runtime.supervisor`）以及支持取消感知的逐连接流水线和 nursery 作用域请求超时（`core.net.weft.timeout`）结合在一起。

:::caution{title="监听器与关闭覆盖范围"}
针对性的解释器与原生控制测试通过 `Shared<AtomicBool>` 和 `Shared<AtomicInt>` 保留存储的状态。这些原子检查并不证明完整的监听器、取消或关闭生命周期已得到验证。

解释器 HTTP 控制测试涵盖了二进制响应、请求头截止时间以及读取前的取消。互斥锁守卫生命周期（mutex guard lifetime）仍不完整，原生取消传播与端到端服务需要单独验证。请将下方 API 视为受上述限制约束的契约；参见[异步后端覆盖范围](/zh/docs/stdlib/async#backend-coverage)与[守卫生命周期](/zh/docs/language/async-concurrency#mutex-rwlock)。
:::

## 选择 Weft 组件 {#choosing-a-weft-component}

| 需求 | 子模块 | 核心 API |
| --- | --- | --- |
| 路由 HTTP 方法、路径参数、嵌套前缀与兜底处理 | `core.net.weft.router` | `Router`、`.route()`、`.get()`/`.post()`、`.nest()`、`.fallback()` |
| 基于编译期/运行时精化规则校验路径参数 | `core.net.weft.refined_routes` | `PathRefinement<T>`、`int_between`、`text_one_of`、`slug`、`refined_path_int` |
| 构建类型化处理器、提取器与响应载荷 | `core.net.weft.{handler, response_ext, json_extractor}` | `Handler`、`WeftRequest`、`resp_ok`、`resp_text`、`resp_json`、`Json<T>` |
| 组合中间件层、超时与过载保护 | `core.net.weft.{service, timeout, backpressure, adaptive}` | `Layer`、`ServiceBuilder`、`TimeoutLayer`、`LoadShedLayer`、`ConcurrencyLimitLayer`、`AdaptiveConcurrencyLayer` |
| 使用 SPIFFE JWT-SVID / X.509-SVID 认证工作负载 | `core.net.weft.spiffe` | `SpiffeAuthLayer`、`TrustBundleProvider`、`validate_jwt_svid`、`validate_x509_svid` |
| 暴露存活/就绪探针与遥测数据 | `core.net.weft.{health, tracing, metrics}` | `Readiness`、`health_handlers`、`TracingLayer` |
| 在无需真实套接字或挂钟时间的情况下确定性测试服务器 | `core.net.weft.dst` | `TestClock`、`SeededRng`、`WeftSimulator` |

## 架构金字塔 {#architectural-pyramid}

```text
+-------------------------------------------------------------+
| L6  APPLICATION       用户代码：处理器、依赖注入、业务逻辑     |
+-------------------------------------------------------------+
| L5  HANDLER / EXTRACT async fn(...) using [...] + 提取器     |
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
| S   SUPERVISION       监督树包裹 L0..L5                      |
+-------------------------------------------------------------+
```

监督（`S`）是正交的：从 L0（reactor）到 L6（application）的任何节点都可以作为 `fn main()` 中声明的 OTP 树的受监督子任务。

## 模块总览 {#module-map}

下方全部子模块均从 `core.net.weft` 伞状模块重导出（同时重导出的还有 `core.net.http.{Response, StatusCode, Method, Headers, Version}`）：

### 核心请求、路由与流水线模块 {#core-request-routing-pipeline-modules}

| 子模块 | 专题页面 | 关键类型与函数 |
| --- | --- | --- |
| `core.net.weft.service` | [Service 与 Layer](/zh/docs/stdlib/net/weft/service) | `Service<Req, Resp>`、仿射 `Permit`、`ready()`、`Layer<Inner>`、`ServiceBuilder<S>`、`Identity` |
| `core.net.weft.error` | [错误模型](/zh/docs/stdlib/net/weft/error) | `IntoResponse`、`WeftError`、`WeftErrorCategory`、`ExtractRejection` |
| `core.net.weft.handler` | [处理器与提取器](/zh/docs/stdlib/net/weft/handler) | `WeftRequest`、`Handler`、`Middleware`、仿射 `Next`、`catch_panic`、`FromRequest`、`PathParam<T>`、`QueryParam<T>`、`BodyBytes`、`BodyText`、`ClosureHandler` |
| `core.net.weft.router` | [路由器](/zh/docs/stdlib/net/weft/router) | 基数树 `Router`：`route()`、`get()`/`post()`/`put()`/`delete()`/`patch()`、`nest()`、`fallback()`、`match_request()` |
| `core.net.weft.refined_routes` | [精化路由](/zh/docs/stdlib/net/weft/refined_routes) | `PathRefinement<T>`、`int_between`、`text_one_of`、`slug`、`refined_path_int`、`refined_path_text` |
| `core.net.weft.transport` | [传输层](/zh/docs/stdlib/net/weft/transport) | `WeftTransport`、`WeftReadError`、`WeftReadFuture<T>`、`read_until`、对 `TcpStream` 的具体实现 |
| `core.net.weft.connection` | [连接](/zh/docs/stdlib/net/weft/connection) | `ConnectionConfig`、`ConnError`、HTTP/1.1 保活 / 分块流水线（`serve_http1`） |
| `core.net.weft.listener` | [监听器](/zh/docs/stdlib/net/weft/listener) | `ListenerConfig`、`ConnectionRunner`、`PlainHttp1Runner`、`accept_loop`、`Server<H>` |
| `core.net.weft.backpressure` | [背压控制](/zh/docs/stdlib/net/weft/backpressure) | `ConcurrencyLimitLayer`、`RateLimitLayer`、`LoadShedLayer`、`CoDelLayer`、`WfqLayer` |
| `core.net.weft.adaptive` | [背压控制](/zh/docs/stdlib/net/weft/backpressure) | `AdaptiveConcurrencyLayer`（Vegas 算法） |
| `core.net.weft.spiffe` | [SPIFFE 身份](/zh/docs/stdlib/net/weft/spiffe) | `Principal`、`SpiffeAuthLayer<P>`、`TrustBundleProvider`、`AuthMode`、`AuthRejection`、`validate_jwt_svid`、`validate_jwt_svid_at`、`validate_x509_svid`、`validate_x509_svid_at` |
| `core.net.weft.dst` | [仿真测试](/zh/docs/stdlib/net/weft/dst) | `TestClock`、`SeededRng`、`SimNetworkConfig`、`TaskSchedule`、`SimConfig`、`WeftSimulator` |

### 应用、协议、遥测与资源模块 {#application-protocol-telemetry-resource-modules}

| 子模块 | 职责 | 关键公开 API |
| --- | --- | --- |
| `core.net.weft.app` | 受监督应用构建器 | `WeftApp.new(handler)`、`with_max_connections`、`with_connection_config`、`bind(addr)`、`child_spec(name)` |
| `core.net.weft.response_ext` | 响应构建器 | `resp_status`、`resp_ok`、`resp_text`、`resp_json`、`resp_not_found`、`resp_bad_request`、`resp_internal_error`、`resp_with_header`、`resp_with_body_text`、`resp_with_body_bytes` |
| `core.net.weft.json_extractor` | 类型化 JSON 提取 | `Json<T>`、`JsonExtractorConfig`、`JsonDeserialize<T>`、`JsonExtractError`、`extract_json` |
| `core.net.weft.timeout` | 请求截止时间 | `TimeoutLayer.{ms, secs, new}`、`TimeoutHandler<H>` |
| `core.net.weft.tls` | TLS 1.3 服务 | `TlsTransport`、`TlsHttp1Runner`、基于 `core.net.tls` 的 `Server<H>.serve_tls(cfg)` |
| `core.net.weft.http2` | HTTP/2 明文 / 成帧 | `Http2Limits`（Rapid-Reset 上限）、`Http2cRunner<H>`、`Server<H>.serve_h2c(limits)`（先验知识 h2c 脚手架；当前返回 `501`） |
| `core.net.weft.http3` / `h3` | HTTP/3 与 QUIC 服务 | `WeftQuicConfig`、`Http3WeftServer<H>`、`emit_streaming_response`、`WeftH3Config`、`WeftH3Server<H>`、`WeftH3RequestHandler<H>`、`h3_conversion`、`h3_priority`（`PrioritySlot`） |
| `core.net.weft.zero_rtt_gate` | 0-RTT 重放防护 | `ZeroRttGateLayer`（默认为 `ZeroRttPolicy.SafeMethodsOnly`：允许安全方法，以 HTTP 425 拒绝非安全早期数据请求；`RejectAll` 拒绝全部） |
| `core.net.weft.websocket` | WebSocket 服务器 | RFC 6455 握手、续帧重组、自动 PONG、Close 回显、`WsServer<H>`、`WsHandler`、`WsSession` |
| `core.net.weft.rpc` | Connect / gRPC 兼容 RPC | 17 种状态码及 HTTP 映射、`Router.rpc_unary(path, handler)` / `Router.rpc_unary_with_ct(...)` |
| `core.net.weft.health` | 存活与就绪探针 | `Readiness`、`ReadinessCheck`、`ReadinessFlag`、`LivenessHandler`、`ReadinessHandler`、`health_handlers(readiness)` |
| `core.net.weft.tracing` | 分布式链路追踪 | W3C Trace Context 传播、`TracingLayer` |
| `core.net.weft.metrics` / `metrics_otlp` | 指标与 OTLP 导出 | Prometheus 文本注册表、标准 RPS / 延迟 / 连接指标、OTLP/HTTP+JSON 推送导出器 |
| `core.net.weft.arena_pool` | 单请求 arena 租约 | `ArenaPool.acquire()` -> RAII `ArenaLease`，在丢弃时重置并在 CBGR 代次上递增 |
| `core.net.weft.bufpool` | 固定槽位字节内存池 | `BufferPool`、仿射 `BufferHandle`、`build_iovecs()`、可选的 Linux `io_uring` 固定缓冲区注册 |
| `core.net.weft.io_uring_accept` | 接受策略选择 | `IoUringAcceptConfig`、`BlockingAcceptStrategy`、`MultiShotAcceptStrategy`、`select_accept_strategy` |
| `core.net.weft.wasm_filter` | WebAssembly 过滤器钩子 | `WasmFilter.load_from_bytes` 校验头长度与 Wasm 魔数并转发请求；模块执行与资源限制尚不可用 |

有关反向代理弹性原语（`UpstreamPool`、`ActiveHealthChecker`、`LbPool`、`CircuitBreakerLayer`、`RetryLayer`、`RateLimiter`），请参阅 [`core.net.proxy`](/zh/docs/stdlib/proxy)。

## 存活性与就绪性（`core.net.weft.health`） {#liveness-and-readiness-core-net-weft-health}

`health_handlers(readiness)` 返回存活处理器与就绪处理器。存活探针返回 HTTP 200 及正文 `ok`。当所有已注册的 `ReadinessCheck`（`is_ready()`、`name()`）均通过且所有绑定的关闭令牌均处于活跃状态时，就绪探针返回 HTTP 200；否则返回 HTTP 503，并按注册顺序列出各项检查的名称与状态（在关闭期间带有 `draining=true` 前缀）。

`readiness.add(check)` 注册一个依赖项（在轮询检查之前会先释放互斥锁，以免挂起的探针阻塞注册操作）。`clone_handle()` 共享状态，而 `bind_to_shutdown(&token)` 会立即开始观测 `token`。

## 快速开始 {#quick-start}

在进程内构造类型化响应、精化路径校验器与中间件层，无需绑定实时端口：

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
// 在 verum.toml 中配置 `[runtime] async_scheduler = "work_stealing"`。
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

:::note{title="在 Weft 中构造 HTTP 响应"}
`core.net.weft` 重导出了 `core.net.http.{Response, StatusCode, Method, Headers, Version}`。请使用 `Response.new(status)` 配合 `.status(...)` / `.body(...)` / `.header(...)`，或使用 `core.net.weft.response_ext` 中的自由函数（`resp_ok()`、`resp_text(body)`、`resp_json(body)`、`resp_status(status)`、`resp_with_header`、`resp_with_body_text`、`resp_with_body_bytes`）来构造响应。`Response` 本身没有 `Response.ok(...)` 或 `Response.text(...)` 静态构造函数（切勿与 `core.net.h3.request.H3Response` 混淆）。
:::

## 带依赖注入、校验与中间件的 REST API {#rest-api-with-di-validation-and-middleware}

使用 `.wrap(...)` 在 `Router` 外层组合 `Layer` 实现（或使用 `ServiceBuilder.new(router).layer(&layer).build()`，其中 `.layer` 按引用接收 `&L`）：

```verum
// 在 verum.toml 中配置 `[runtime] async_scheduler = "work_stealing"`。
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
        // 通过 `resp_json(...)` 序列化响应 JSON（`Json<T>` 是
        // `FromRequest` 输入提取器，而非响应包装器）。
        Result.Ok(resp_json(f"{{\"id\":{id}}}"))
    }
}

// 在应用根部提供 `Config`（例如 `provide Config = ...;`），
// 然后再调用 `serve_api().await`。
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

## 五项核心特性 {#five-distinguishing-capabilities}

### 1. 精化类型化路径校验 {#1-refinement-typed-path-validation}

`core.net.weft.refined_routes` 将 `PathRefinement<T>` 规则（`int_between`、`text_one_of`、`slug` 或自定义谓词）与 `refined_path_int` 和 `refined_path_text` 配对使用：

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

### 2. 属性检查中间件 {#2-property-checked-middleware}

计算属性（`Pure`、`IO`、`Async`、`Fallible`、`Mutates`、`Spawns`、`FFI`）由编译器自动推断。诸如 `TracingLayer.wrap` 等中间件组合逻辑保持 `Pure` —— 在 `wrap` 内部执行隐藏的 I/O 会扩展其计算属性集合并在编译期被捕获。

### 3. 请求级 Arena 租约与固定缓冲池 {#3-request-arena-leases-and-fixed-buffer-pools}

- **`ArenaPool`**：`ArenaPool.acquire()` 返回一个 `ArenaLease`，其 `arena_mut()` 在租约生命周期内借用该 arena。丢弃租约会重置已用字节、推进其 CBGR 代次，并将其归还至空闲列表（或释放超出容量的突发 arena）。
- **`BufferPool`**：拥有固定且零初始化的字节内存板（正整数个槽位，每个槽位 ≥ 4096 字节），并发放仿射 `BufferHandle` 租约（耗尽时 `acquire()` 返回 `Maybe.None`；丢弃时归还槽位）。`handle.slot()` 报告字节偏移量与长度，`handle.write_at(data)` 将数据拷入槽位，`build_iovecs()` 按升序偏移返回描述符以用于固定缓冲区 I/O。

### 4. 以监督树为根架构 {#4-supervision-tree-as-the-root-architecture}

`core.runtime.supervisor` 提供带有强类型 `ChildSpec` 定义的 OTP 策略（`OneForOne`、`OneForAll`、`RestForOne`），避免在工作循环外围手动编写零散的 panic 恢复逻辑（`JoinError.Panicked`）。

### 5. 取消受限的连接与 Nursery 作用域超时 {#5-nursery-scoped-connections}

已接受的连接在派生的逐连接任务中运行，这些任务在每次读取截止时间期间共享监听器的 `CancellationToken` 和排空标志（drain flag），而单请求 `TimeoutLayer`（`core.net.weft.timeout`）则在 `core.async.nursery` 作用域内执行处理器，从而使请求截止时间能够干净地中断子任务。

## 性能目标 {#performance-targets}

| 工作负载 | 目标 |
| --- | --- |
| 明文 RPS（1 核，1 连接） | >= 180k RPS |
| 明文 RPS（56 核，5000 连接） | >= 20 M RPS |
| Echo TCP 延迟 p50 / p99 | <= 20 µs / <= 80 µs |
| TLS 1.3 握手（冷启动） | <= 2.5 ms |
| TLS 1.3 会话恢复（0-RTT） | <= 500 µs |
| HTTP/2 多路复用（1000 流） | >= 1.5 M req/s |
| WebSocket 扇出（100k 订阅，1 msg/sec） | <= 50 ms p99 端到端 |
| 每空闲连接内存 | <= 8 KB |
| 1M req/s 下优雅重启 | 0 丢包 |

## 一致性状态 {#conformance-status}

Weft 伞状测试套件及其 11 个逐子模块套件均在 [core-tests/net/weft](https://github.com/verum-lang/verum/tree/main/core-tests/net/weft) 下跟踪（**partial** —— 解释器一致性测试已通过伞状套件及各子模块套件；端到端原生服务与 AOT 对等性需要单独验证）。有关各后端和各协议的限制，请参阅[网络验证指南](/zh/docs/verification/networking)。

## Tier-0 解释器网络说明 {#tier-0-interpreter-networking-note}

解释器为简单的 Tier-0 脚本暴露了由合成文件描述符注册表中操作系统套接字支持的 `__tcp_*_raw` 与 `__udp_*_raw` 内建函数。经由 `core.net.tcp` 和异步 I/O 引擎的完整 Weft 技术栈面向 AOT 编译；Tier-0 下不提供经由 `syscall_raw` 的系统调用模拟（`accept4`/`read`/`write`）。

## 另请参阅 {#see-also}

- [Service / Layer / ServiceBuilder](/zh/docs/stdlib/net/weft/service)
- [处理器与 FromRequest 提取器](/zh/docs/stdlib/net/weft/handler)
- [路由器](/zh/docs/stdlib/net/weft/router)
- [校验路径参数](/zh/docs/stdlib/net/weft/refined_routes)
- [背压与过载保护](/zh/docs/stdlib/net/weft/backpressure)
- [`core.net.proxy`](/zh/docs/stdlib/proxy)
- [`core.net.quic`](/zh/docs/stdlib/net/quic/)、[`core.net.tls13`](/zh/docs/stdlib/net/tls/)、[`core.net.http2`](/zh/docs/stdlib/http2)、[`core.net.http3`](/zh/docs/stdlib/net/http3/)
