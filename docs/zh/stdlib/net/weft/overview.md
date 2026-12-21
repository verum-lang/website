---
sidebar_position: 1
title: Weft — 可验证服务器框架
description: Service / Layer / Handler / Router、传输层、精化类型化路由、监督树集成、确定性仿真、WASM 过滤器、SPIFFE 身份。生产级 Verum Web 框架。
locale: "zh"
canonicalId: "stdlib/net/weft/overview"
canonicalSha256: "0253589144028864"
slug: "/zh/docs/stdlib/net/weft/overview"
---

# `core.net.weft` {#core-net-weft}

Weft（取自织布工的 *weft*（纬线）——将经线编织成织物的横线）是 Verum 服务器框架。其设计目标是兼顾 axum 的人体工程学、Pingora 的高性能以及 OTP 监督下 Cowboy 的高弹性——**并且可验证**：精化类型化路由、经计算属性检查的中间件、依赖类型化的协议状态机，以及结构化并发的连接 nursery。

:::caution{title="监听器与关闭覆盖范围"}

针对性解释器与原生控制测试通过 `Shared<AtomicBool>` 和 `Shared<AtomicInt>` 保留存储的值。这些原子检查并不代表完整的监听器、取消或关闭生命周期已得到验证。

解释器 HTTP 控制测试涵盖了二进制响应、请求头截止时间以及读取前的取消。互斥锁守卫生命周期（mutex guard lifetime）尚不完整，且原生取消传播与端到端服务仍需单独验证。请将下方 API 视为受上述限制约束的契约；参见[异步后端覆盖范围](/zh/docs/stdlib/async#backend-coverage)与[守卫生命周期](/zh/docs/language/async-concurrency#mutex-rwlock)。
:::


本页是该框架的导航参考。每一节都将一个功能领域映射到实际实现它的 `core/net/weft/*.vr` 模块及其一致性状态。

## 架构金字塔 {#architectural-pyramid}

```
+-------------------------------------------------------------+
| L6  APPLICATION       用户代码：处理器、依赖注入、业务逻辑     |
+-------------------------------------------------------------+
| L5  HANDLER / EXTRACT async fn(...) using [...] + 提取器     |
+-------------------------------------------------------------+
| L4  SERVICE           Service<Req, Resp> + Layer            |
+-------------------------------------------------------------+
| L3  PROTOCOL          HTTP/1.1 / HTTP/2 / HTTP/3 / WS / RPC |
+-------------------------------------------------------------+
| L2  CONNECTION        包装 Transport + FSM 的 nursery        |
+-------------------------------------------------------------+
| L1  TRANSPORT         TcpStream / TlsStream / QuicStream    |
+-------------------------------------------------------------+
| L0  REACTOR           IoEngine: io_uring / kqueue / IOCP    |
+-------------------------------------------------------------+
| S   SUPERVISION       supervisor-tree 包装 L0..L5            |
+-------------------------------------------------------------+
```

`S` 层并非另一个水平层级，而是一条正交轴：从 L0（反应器）到 L6（业务逻辑）的任意节点都可以成为 OTP 树中受监督的子节点。该树在根 `fn main()` 中以声明式描述，并在编译期通过类型系统进行验证。

## 模块映射 {#module-map}

| 模块 | 文件 | 用途 |
|---|---|---|
| `service` | `core/net/weft/service.vr` | `Service<Req,Resp>` + `Layer<Inner>` + `ServiceBuilder<S>` + `Identity` 层。 |
| `error` | `core/net/weft/error.vr` | `IntoResponse` 协议、`WeftError` 分类体系、`WeftErrorCategory`、`ExtractRejection`。 |
| `response_ext` | `core/net/weft/response_ext.vr` | 响应构建器：`resp_status`、`resp_text`、`resp_with_header`、`resp_with_body_text`、`resp_ok`。 |
| `handler` | `core/net/weft/handler.vr` | `WeftRequest`、`Handler` 协议、提取器（`PathParam<T>`、`QueryParam<T>`、`BodyBytes`、`BodyText`）、`ClosureHandler`。 |
| `json_extractor` | `core/net/weft/json_extractor.vr` | 带有五道门控（Content-Type / 大小上限 / UTF-8 / 解析 / 物化）的 `Json<T>` 提取器及 `JsonDeserialize<T>` 协议。 |
| `router` | `core/net/weft/router.vr` | 基数树路由器：`route()`、`get()`、`post()`、`put()`、`delete()`、`patch()`、`nest()`、`fallback()`。 |
| `transport` | `core/net/weft/transport.vr` | `WeftTransport` 字节双工协议及 `TcpStream` 的毯式实现。 |
| `connection` | `core/net/weft/connection.vr` | 单连接 HTTP/1.1 流水线（keep-alive、chunked、排空、`serve_http1`）。 |
| `listener` | `core/net/weft/listener.vr` | `Server<H>` 及接收循环、`ConnectionRunner` 协议、`PlainHttp1Runner`、`SO_REUSEPORT`、两阶段关闭。 |
| `app` | `core/net/weft/app.vr` | `WeftApp.new(handler).bind(addr).serve()` 以及用于监督树集成的 `child_spec()`。 |
| `tls` | `core/net/weft/tls.vr` | `TlsTransport` + `TlsHttp1Runner` + `Server<H>.serve_tls(cfg)`，零重复加密代码。 |
| `http2` | `core/net/weft/http2.vr` | `Http2Limits`（防 Rapid-Reset 严格默认值）、`Http2cRunner`、`Server.serve_h2c()`。 |
| `http3` | `core/net/weft/http3.vr` | `WeftQuicConfig`、`Http3WeftServer<H>`、后量子混合 TLS 默认配置。 |
| `h3` | `core/net/weft/h3.vr` | WebTransport / Datagrams / Multipath QUIC 服务器适配器。 |
| `h3_priority` | `core/net/weft/h3_priority.vr` | RFC 9218 可扩展优先级 — 紧迫度 0..7 + 增量标志。 |
| `zero_rtt_gate` | `core/net/weft/zero_rtt_gate.vr` | `ZeroRttGateLayer` 对标记为早期数据的请求应用策略。被拒绝的请求默认收到 HTTP 425。被转发的请求保留内部处理器的错误类型。 |
| `websocket` | `core/net/weft/websocket.vr` | 完整 RFC 6455 握手、CONT 重组、自动 PONG、Close 回显、`WsServer<H>`。 |
| `rpc` | `core/net/weft/rpc.vr` | Connect-RPC（线缆格式兼容 gRPC）— 17 个状态码、HTTP 映射以及 `Router.rpc_unary()`。 |
| `arena_pool` | `core/net/weft/arena_pool.vr` | 支持 RAII 丢弃时重置的单请求 arena 租约；由 CBGR（基于能力与代际的引用）支持的 O(1) 代际失效。 |
| `bufpool` | `core/net/weft/bufpool.vr` | 面向 io_uring 注册缓冲区优化设计的缓冲池（运行时注册缓冲区内建原语尚未实现）。 |
| `backpressure` | `core/net/weft/backpressure.vr` | `ConcurrencyLimitLayer`、`RateLimitLayer`、`LoadShedLayer`、`CoDelLayer`（驻留时间准入）、租户公平 WFQ。 |
| `adaptive` | `core/net/weft/adaptive.vr` | `AdaptiveConcurrencyLayer` — Vegas 算法移植。 |
| `timeout` | `core/net/weft/timeout.vr` | `TimeoutLayer.ms(N)` 单请求截止时间传播。 |
| `tracing` | `core/net/weft/tracing.vr` | W3C Trace Context 传播、`TracingLayer`。 |
| `metrics` | `core/net/weft/metrics.vr` | Prometheus 文本注册表，标准 RPS / 延迟直方图 / 连接数指标。 |
| `metrics_otlp` | `core/net/weft/metrics_otlp.vr` | OTLP/gRPC + OTLP/HTTP+JSON 推送导出器、基于尾部的采样钩子、exemplar 附着。 |
| `health` | `core/net/weft/health.vr` | 存活性、已注册的就绪检查与关闭令牌。 |
| `refined_routes` | `core/net/weft/refined_routes.vr` | `PathRefinement<T>` 及工厂函数（`int_between`、`text_one_of`、`slug`）；通往语言精化系统的桥梁。 |
| `spiffe` | `core/net/weft/spiffe.vr` | `Principal`、`SpiffeAuthLayer<P>`（JWT / mTLS）、`TrustBundleProvider`。 |
| `dst` | `core/net/weft/dst.vr` | 确定性仿真测试（Deterministic Simulation Testing）原语 — `TestClock`、`SeededRng`、`SimNetworkConfig`、`TaskSchedule`、`WeftSimulator`。 |
| `wasm_filter` | `core/net/weft/wasm_filter.vr` | `WasmFilter.load_from_bytes` 检查最小头部长度和 Wasm 魔数。该层统计调用次数并将每个请求转发给其内部处理器，保留其错误类型。模块执行与资源限制强制执行目前不可用。 |

**总计：** 32 个 weft 模块，外加 `core/net/proxy/` —— L7 反向代理套件（见下文）。

## 存活与就绪探针 {#liveness-and-readiness}

`health_handlers(readiness)` 创建一个存活处理器和一个就绪处理器。存活探针返回 HTTP 200 及 `ok`。当所有已注册的检查均成功且每个绑定的取消令牌均处于活跃状态时，就绪探针返回 200；当某项检查失败或关闭开始时，返回 503。

使用 `readiness.add(check)` 注册依赖项。检查项实现 `ReadinessCheck`，提供 `is_ready()` 返回当前状态，以及 `name()` 用于诊断。就绪响应会对每项检查采样一次。其文本响应体按注册顺序列出每项检查的名称和结果。在探针执行期间添加的检查将参与下一次探测。注册表会在调用检查前释放互斥锁，因此挂起的应用检查可以与新的注册共存。

`clone_handle()` 共享注册项与关闭状态。`bind_to_shutdown(&token)` 会立即开始观察该令牌，包括其已被取消的情况。排空状态的响应以 `draining=true` 开头。已注册的实现必须在注册函数返回后拥有其所需的数据。

## `core.net.proxy` — L7 反向代理套件 {#core-net-proxy-l7-reverse-proxy-kit}

| 文件 | 用途 |
|---|---|
| `core/net/proxy/upstream_pool.vr` | 带淘汰策略的连接复用池。 |
| `core/net/proxy/health_check.vr` | 通过 `HEAD /healthz` 进行主动与被动探测。 |
| `core/net/proxy/loadbalancer.vr` | 轮询（Round-robin）/ 随机（Random）/ 加权最少连接（Weighted Least-Conn）。 |
| `core/net/proxy/circuit_breaker.vr` | 三态 Hystrix 风格熔断器。 |
| `core/net/proxy/retry.vr` | 带预算的有界重试。 |
| `core/net/proxy/rate_limit.vr` | 租户感知令牌桶。 |

## 20 行实现 Hello World {#hello-world-in-20-lines}

:::note{title="`Response.ok(...)` 从未存在过——而且库中也没有任何地方使用它"}

已核实：`Response.ok` 在 `core/` 中的任何位置都不存在，该类型也根本没有任何构造调用：

```
grep -rl 'Response\.ok' core/ --include='*.vr' | wc -l      # 0
grep -rl 'Response\.new(' core/ --include='*.vr' | wc -l    # 0
```

`core/net/http.vr` 将 `Response` 声明为构建器——`new(status)`、`.status()`、`.body(List<Byte>)`、`.header()`——且 `Response.new(StatusCode.ok())` 可以编译通过。

值得一提的是为何这一偏差一直未被发现：`core/` 中没有任何代码构造过 `http.Response`。该类型已声明，weft 处理器在签名中传递它，但没有任何代码路径构造过它——因此编译从未与本页产生冲突。`core/net/weft/app.vr` 在其自身的文档注释中也存在同样的错误，甚至使用了第三种拼写（`Response.text(...)`，同样不存在）。

:::


```verum
@runtime(work_stealing)
mount core.net.weft.{Router, Method, WeftApp, WeftRequest};
mount core.net.http.{Request, Response, StatusCode};

async fn hello() -> Response {
    // 不是 `Response.ok(body)` —— 该构造函数不存在。该类型是一个构建器：
    // `new(status)`，然后是 `.status()`、`.body(List<Byte>)`
    // 和 `.header(name, value)`。`StatusCode.ok()` 表示 200。
    Response.new(StatusCode.ok())
}

// 路径参数从请求中读取，而不是在签名中解构：
// 像 `PathParam(name): PathParam<Text>` 这样的模式属于 axum 风格提取器，
// 在 Verum 中无法解析——形参只接受标识符，而不是元组变体模式。
// `WeftRequest` 携带捕获的参数，并提供 `path_param` / `path_param_int` / `query_param`。
async fn echo_name(req: WeftRequest) -> Response {
    match req.path_param(&"name") {
        Maybe.Some(name) =>
            Response.new(StatusCode.ok()).body(f"Hello, {name}!".into_bytes()),
        Maybe.None =>
            Response.new(StatusCode.ok()).body("no name".into_bytes()),
    }
}

async fn main() {
    let app = Router.new()
        .route("/", Method.Get, hello)
        .route("/hello/:name", Method.Get, echo_name);

    // `bind` 返回 `Result<Server<_>, Text>` —— 地址已被占用在这里是一个
    // 普通错误，而非 panic —— 因此在调用 `serve` 前需要先解包，
    // `serve` 定义在 `Server` 上而非 `Result` 上。
    // 这是两个可能失败的步骤，且两者错误类型都是 `Text`：`bind` 可能因地址
    // 已被占用而失败，`serve` 可能在接收循环中失败。
    let outcome = match WeftApp.new(app).bind("0.0.0.0:8080") {
        Result.Ok(server) => server.serve().await,
        Result.Err(e)     => Result.Err(e),
    };
    if let Result.Err(e) = outcome {
        eprintln(&f"server stopped: {e}");
    }
}
```

:::note{title="weft 处理器返回哪一个 `Response`"}

并非 weft 自有的类型——`core/net/weft/mod.vr` 重新导出了它：

```verum
public mount core.net.http.{Response, StatusCode, Method, Headers, Version};
```

因此构建器方法来自 `core/net/http.vr`：`new(status)`、`status(code)`、`body(bytes)`、`header(name, value)`，其中 `StatusCode.ok()` 表示 200。不存在 `ok(body)`，也不存在 `text(body)`——`core/net/weft/app.vr` 在其自己的文档注释中引用了后者，但它同样未定义。带文本响应体的 200 响应写法为：

```verum
Response.new(StatusCode.ok()).body(text.into_bytes())
```

不要将其与 HTTP/3 页面中的 `H3Response.ok(body)` 混淆，后者是真实存在的（`core/net/h3/request.vr:139`）且接受 `List<Byte>`。名称相同，但类型不同，且只有其中一个提供了该快捷方法。
:::

## 带依赖注入、校验与错误处理的 REST API {#rest-api-with-di-validation-errors}

```verum
@runtime(work_stealing)
mount core.net.weft.*;
mount core.runtime.{SupervisorHandle, ChildSpec};
// `SupervisorConfig` 是 `SupervisorHandle.root` 的参数类型，而
// `core/runtime/mod.vr` 并未重新导出它——该文件子模块是唯一
// 能解析的路径。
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
            ApiError.NotFound     => resp_not_found(),
            // `resp_bad_request()` 不接受参数——响应体通过
            // `resp_with_body_text` 附加。
            ApiError.Validation(m) => resp_with_body_text(resp_bad_request(), m),
            _                      => resp_internal_error(),
        }
    }
}

async fn get_user(PathParam(id): PathParam<UserId>)
    -> Result<Json<User>, ApiError>
    using [Database]
{
    // `find_user` 是你在窄 `Database` 上下文（query / execute / begin /
    // commit / rollback / is_connected）之上编写的辅助函数——
    // 领域查询并不属于该上下文的一部分。
    let user = find_user(id)
        .map_err(|e| ApiError.Internal(f"{e}"))?;
    match user {
        Some(u) => Ok(Json { inner: u }),
        None    => Err(ApiError.NotFound),
    }
}

async fn main() using [Config] {
    // `layer` 属于 `ServiceBuilder`，而不属于 `Router`：路由器是
    // 最内层的服务，由构建器对其进行包装。参见
    // `core/net/weft/service.vr` 以及 `timeout.vr` 中的示例。
    let router = Router.new()
        .route("/users/:id", Method.Get, get_user);

    let app = ServiceBuilder.new(router)
        .layer(TracingLayer.new())
        .layer(TimeoutLayer.ms(5000))
        .layer(RateLimitLayer.new(1000, 100))     // rps, burst —— 两个 Int
        .layer(SpiffeAuthLayer.jwt(Config.get_or("jwt.secret", "")))
        .build();

    // `Supervisor` 是一个协议，且没有任何类型实现它——
    // `SupervisorHandle` 才是具体实现。`root` 用于树顶层，
    // `new` 用于子树。
    let root = SupervisorHandle.root(SupervisorConfig.one_for_one("api"));

    // 启动函数属于 `supervise`，而非属于 spec：
    // `ChildSpec` 携带重启策略、超时与优先级，而工厂函数是
    // 该调用的另一半。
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
        // `bind` 返回 `Result<Server<H>, Text>`，而 `serve` 属于
        // `Server`，因此必须先解包结果——在 `let` 中使用 `?`，而不是
        // 使用 `?.`：后者是可选链运算符，仅通过 `Maybe` 解析，
        // 对 `Result` 是空操作。
        || {
            let server = WeftApp.new(app).bind("0.0.0.0:8080")?;
            server.serve()
        },
        ChildSpec.permanent("http"),
    ).await?;

    root.shutdown().await
}
```

## 五项独特能力 {#five-distinguishing-capabilities}

这五项架构支柱各自存在于其他生态系统中；**而它们的交集绝无仅有**。

### 1. 精化类型化路由 {#1-refinement-typed-routes}

```verum
type ValidApiVersion is Text where |s| { s == "v1" || s == "v2" || s == "v3" };
type UserId is Int where |n| { n >= 1 && n <= 1_000_000_000 };

async fn get_user(
    PathParam(version): PathParam<ValidApiVersion>,
    PathParam(id): PathParam<UserId>,
) -> Json<User> {
    // SMT 求解器已证明 version 为 v1/v2/v3 之一，
    // 且 id 位于 [1, 10^9] 区间。防御性检查在可证明的意义上变得多余；
    // 类似 unwrap() 的 panic 在结构上成为不可能。
}
```

如果有人忘记扩展 `ValidApiVersion` 以包含新版本，旧端点 `/api/v4/...` 会在**编译期**报错，而不是在生产环境变成 4xx 错误。

### 2. 计算属性类型化中间件 {#2-effect-typed-middleware}

计算属性（`Pure`、`IO`、`Async`、`Fallible`、`Mutates`、`Spawns`、`FFI`）由编译器推断。`TracingLayer` 在其组合逻辑中必须是 `Pure` 的——在 `wrap` 内部静默执行数据库调用会泄漏进计算属性集合并在编译期被拒绝。

### 3. 请求 arena 租约 {#3-request-arena-leases}

`ArenaPool.acquire()` 返回一个 `ArenaLease`。该池的克隆共享同一套空闲列表与计数器。租约拥有其 arena，`arena_mut()` 在该租约的生命周期内借用它。

丢弃租约会重置其已使用空间并推进其代际计数。如果空闲列表仍有空间，下一个请求即可复用该 arena。当空闲列表为空时获取租约会创建另一个 arena 并递增 `bursts_total()`。随着租约归还，池会销毁多余的 arena。

#### 固定缓冲区租约 {#fixed-buffer-leases}

`BufferPool` 拥有一块固定的、零初始化的字节分配空间。其配置的槽位数量必须为正数，每个槽位至少容纳 4096 字节，且总大小必须能够放入 `Int`。一旦所有槽位均被租出，`acquire()` 会返回 `Maybe.None`。丢弃句柄会使其槽位重新可用。

该池为每个获取的槽位签发一个仿射（affine）`BufferHandle`。将句柄赋值给另一个绑定会转移该租约。借用它以检查槽位或向其写入数据。当其所有者离开作用域时，该槽位即重新可用。

`BufferHandle.slot()` 给出分配空间中的字节偏移量与长度。`handle.write_at(data)` 从输入切片复制到槽位起始位置，并返回复制的字节数，上限为槽位长度。它接受该句柄的共享引用。复制完成后，调用方可以复用或修改输入数据。`build_iovecs()` 按偏移量升序为每个槽位返回一个描述符。在使用这些描述符的 I/O 完成之前，请保持池存活。在 Linux 上，请在释放池之前从同一驱动器注销固定缓冲区。

### 4. 作为根架构的监督树 {#4-supervision-tree-as-the-root-architecture}

`core.runtime.supervisor` 提供了完整的 OTP 策略（OneForOne / OneForAll / RestForOne）以及类型安全的 `ChildSpec` API。在 BEAM 生态系统之外，没有任何其他服务器框架提供此能力——Tokio / Hyper / Seastar / Netty 依赖于 Tokio 的 `JoinError::Panic` 加手动处理。（此处特意使用 Rust 拼写——这句话谈论的是另一个生态系统的 API，而非 Verum 的。Verum 自己的变体是 `JoinError.Panicked`。）

### 5. Nursery 作用域化的连接 {#5-nursery-scoped-connections}

每个连接都是一个 `core.async.nursery`。所有相关任务（读取器、写入器、心跳、每流多路复用）都是它的子任务。取消树从构造上保证：没有任何游离任务能够比连接活得更久。

## 性能目标 {#performance-targets}

| 工作负载 | 目标 |
|---|---|
| 明文 RPS（1 核，1 连接） | >= 180k RPS |
| 明文 RPS（56 核，5000 连接） | >= 20 M RPS |
| Echo TCP 延迟 p50 / p99 | <= 20 us / <= 80 us |
| TLS 1.3 握手（冷启动） | <= 2.5 ms |
| TLS 1.3 会话恢复（0-RTT） | <= 500 us |
| HTTP/2 多路复用（1000 流） | >= 1.5 M req/s |
| WebSocket 扇出（100k 订阅者，1 消息/秒） | <= 50 ms p99 端到端 |
| 每空闲连接内存 | <= 8 KB |
| 1M req/s 下的优雅重启 | 0 丢弃 |

## 一致性状态 {#conformance-status}

覆盖情况按 API 与后端记录在[网络验证指南](/zh/docs/verification/networking)与[一致性清单](https://github.com/verum-lang/verum/blob/main/core-tests/INVENTORY.md)中。Weft、QUIC、TLS 和 HTTP 协议测试套件各自存在不同的未覆盖路径；单一的框架通过率数字会掩盖这些差异。评估本页上的示例时，请以上述监听器与关闭限制为准。

## Tier-0 解释器网络 {#tier-0-interpreter-networking}

解释器通过存储在线程局部合成 fd 注册表中的 OS 套接字实现了 `__tcp_*_raw` 和 `__udp_*_raw`。脚本可以通过这些内建原语绑定端口并处理流量：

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

完整的 Weft 技术栈——通过 `core/net/tcp.vr` 加 io-engine 异步层——目前仅通过 AOT 运行；Tier-0 系统调用仿真（通过 `syscall_raw` 实现 `accept4`、`read`、`write`）尚未实现。

## 相关文档 {#related-documentation}

- [Service / Layer / ServiceBuilder](./service)
- [Handler 与 FromRequest 提取器](./handler)
- [路由器](./router)
- [`stdlib/net/quic/`](/zh/docs/stdlib/net/quic/)
- [`stdlib/net/tls/`](/zh/docs/stdlib/net/tls/)
- [`stdlib/net/http2/`](/zh/docs/stdlib/http2)
- [`stdlib/net/http3/`](/zh/docs/stdlib/net/http3/)
