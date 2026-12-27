---
title: HTTP/3 服务端
description: 绑定 UDP 端点、组合 Weft 路由器与中间件、流式传输响应、管理服务端推送以及通过 HTTP/3 导出指标。
locale: "zh"
canonicalId: "cookbook/h3-server"
canonicalSha256: "ff6038617e2bbde5"
slug: "/zh/docs/cookbook/h3-server"
---

# HTTP/3 服务端 {#http-3-server}

Verum 在三个抽象层级上暴露 HTTP/3 服务端接口：

- **`core.net.h3.server.H3Server`** —— 直接基于 UDP + TLS 1.3 的 HTTP/3 监听器，接收同步回调（`run`）或异步 `H3Handler`（`run_with`）。
- **`core.net.weft.h3.WeftH3Server`**（以及 **`core.net.weft.http3.Http3WeftServer`**）—— 将 HTTP/3 与 Weft 的 `Router`、`Handler` 以及 `ServiceBuilder` 中间件栈集成在一起。
- **`core.net.http3.server.Http3Server`** —— 基于请求句柄的 API（`Http3RequestHandle`），用于在 `QuicListener` 之上增量流式传输请求头/响应头、`DATA` 帧以及尾部（trailer）。

线格式帧常量与 `SETTINGS` 标识符位于 `core.net.h3.frame`，且 `core.net.http3.error.Http3ErrorCode` 是 `core.net.h3.error.H3ErrorCode` 的直接重导出。

## 快速开始 {#quick-start}

构造一个 RFC 9218 `H3Priority` 优先级提示与一个 `H3Response`，序列化其头部字段列表，并使用 `parse_response_from_fields` 完成往返解析：

```verum
mount core.net.h3.priority.{H3Priority};
mount core.net.h3.request.{H3Response, parse_response_from_fields};

fn main() {
    let prio = H3Priority.new(3_u8, true);
    assert_eq(prio.urgency(), 3_u8);
    assert(prio.is_incremental());

    let resp = H3Response.status(200_u16)
        .with_header("content-type", "application/json");
    let fields = resp.to_field_list();
    let parsed = parse_response_from_fields(&fields, List.new()).unwrap();
    assert_eq(parsed.status, 200_u16);
    print(f"h3-server ok: status={parsed.status}, urgency={prio.urgency()}");
}
```

## 选择 HTTP/3 服务端 {#choosing-an-http3-server}

| 服务端 API | 模块 | 处理器形态 | 中间件与路由 | 流式控制 | 最适合 |
|---|---|---|---|---|---|
| `H3Server` | `core.net.h3.server` | 同步 `fn(H3Request) -> H3Response`（`run`）或异步 `Heap<dyn H3Handler>`（`run_with`） | 直接处理器（无路由器） | 完整请求/响应缓冲区 | 极简 UDP + TLS 1.3 HTTP/3 端点与基准测试 |
| `WeftH3Server` / `Http3WeftServer` | `core.net.weft.h3` / `core.net.weft.http3` | 异步 Weft `Router` + `Handler` | 完整 `ServiceBuilder` 层（限流、超时、追踪、指标、SPIFFE） | 经由 Weft 响应委派 | 在 HTTP/1.1、HTTP/2 与 HTTP/3 之间共享路由器/中间件的生产服务 |
| `Http3Server` | `core.net.http3.server` | 基于 `QuicListener` 的显式 `Http3RequestHandle` | 手动管理 | 增量请求头、`DATA` 分块与尾部（trailer） | 流式上传/下载、代理以及自定义帧级协议 |

## 绑定 UDP 端点 {#bind-a-udp-endpoint}

向 `ServerOptions.from_cert` 提供叶子证书在前的 DER 证书链（`List<List<Byte>>`）以及拥有所有权的 `Heap<dyn CertSigner>`。可选的构建器方法包括 `.with_alpn(alpn)`、`.with_settings(settings)` 与 `.with_idle_timeout(duration)`。绑定操作会打开 UDP 套接字；传入端口 `0` 表示向操作系统请求一个临时端口。

```verum
mount core.net.h3.server.{H3Server, H3ServerError, ServerOptions};

async fn bound_port(options: ServerOptions) -> Result<Int, H3ServerError> {
    let address: Text = "127.0.0.1:0";
    let server = H3Server.bind(&address, options).await?;
    let port = server.local_addr().port();
    server.close().await?;
    Result.Ok(port)
}
```

## 使用 `H3Server` 直接提供请求服务 {#serve-requests-directly-with-h3server}

当请求无需等待 I/O 即可响应时，向 `server.run(...)` 传入同步回调 `fn(H3Request) -> H3Response`。每个响应都在其各自的请求流上返回。`H3Response` 提供 `H3Response.ok(body)`、`H3Response.status(code)`、`.with_header(name, value)` 与 `.to_field_list()`。

```verum
mount core.net.h3.{H3Request, H3Response};

pure fn echo(request: H3Request) -> H3Response {
    let (_, _, _, _, _, body) = request.into_parts();
    H3Response.ok(body)
        .with_header("content-type", "application/octet-stream")
}
```

绑定完成后，在可变的 `H3Server` 上调用 `server.run(echo).await?`。并发请求会在各自独立的双向流上执行。

对于异步工作，请实现 `H3Handler` 并将装箱的 `Heap<dyn H3Handler>` 传给 `server.run_with(...)`。服务端会在每个请求的 nursery 任务之间共享该处理器，并在源流上发回返回的每个 `H3Response`：

```verum
mount core.net.h3.{H3Request, H3Response};
mount core.net.h3.server.{H3Handler, H3Server, H3ServerError, ServerOptions};

type HealthHandler is {};

implement H3Handler for HealthHandler {
    async fn serve(&self, request: H3Request) -> H3Response {
        let (_, _, _, path, _, _) = request.into_parts();
        if path == "/health" {
            H3Response.ok("ok\n".into_bytes())
                .with_header("content-type", "text/plain; charset=utf-8")
        } else {
            H3Response.status(404_u16)
        }
    }
}

async fn run_async_h3(options: ServerOptions) -> Result<(), H3ServerError> {
    let addr: Text = "0.0.0.0:4433";
    let mut server = H3Server.bind(&addr, options).await?;
    let handler: Heap<dyn H3Handler> = Heap.new(HealthHandler {}) as Heap<dyn H3Handler>;
    server.run_with(handler).await
}
```

## 配合 Weft 使用路由器与中间件 {#router-and-middleware-with-weft}

`H3Server.run` 期望接收同步的 `fn(H3Request) -> H3Response`，而 Weft 的 `Router` 实现的是异步 `Handler` 协议（`async fn handle(&self, req: WeftRequest) -> Result<Response, WeftError>`）。若要通过 HTTP/3 运行 Weft `Router` 与中间件栈，请使用 `core.net.weft.h3` 中的 `WeftH3Config` 和 `WeftH3Server`。

使用 `ServiceBuilder` 与 `Layer`（`core.net.weft.service`）围绕 `Router` 组合中间件。标准库随附的生产级中间件层包括：

- **背压控制（`core.net.weft.backpressure`）**：`RateLimitLayer`、`ConcurrencyLimitLayer`、`LoadShedLayer`、`CoDelLayer`、`WfqLayer`
- **自适应并发（`core.net.weft.adaptive`）**：`AdaptiveConcurrencyLayer`
- **超时控制（`core.net.weft.timeout`）**：`TimeoutLayer`
- **可观测性（`core.net.weft.tracing`、`core.net.weft.metrics`）**：`TracingLayer`、`MetricsLayer`
- **安全与网关（`core.net.weft.spiffe`、`core.net.weft.wasm_filter`、`core.net.weft.zero_rtt_gate`）**：`SpiffeAuthLayer`、`WasmFilterLayer`、`ZeroRttGateLayer`
- **代理弹性（`core.net.proxy.circuit_breaker`、`core.net.proxy.retry`）**：`CircuitBreakerLayer`、`RetryLayer`

```verum
mount core.collections.list.{List};
mount core.time.duration.{Duration};
mount core.net.http.{Response};
mount core.net.tls13.handshake.server_sm.{CertSigner};
mount core.net.weft.error.{WeftError};
mount core.net.weft.handler.{ClosureHandler, Handler, WeftRequest};
mount core.net.weft.router.{Router};
mount core.net.weft.response_ext.{resp_not_found, resp_text};
mount core.net.weft.service.{ServiceBuilder};
mount core.net.weft.backpressure.{ConcurrencyLimitLayer, RateLimitLayer};
mount core.net.weft.timeout.{TimeoutLayer};
mount core.net.weft.tracing.{TracingLayer};
mount core.net.weft.metrics.{MetricsLayer};
mount core.net.weft.h3.{WeftH3Config, WeftH3Server};

type UserGetHandler is {};

implement Handler for UserGetHandler {
    async fn handle(&self, req: WeftRequest) -> Result<Response, WeftError> {
        let id = req.path_param(&"id")
            .ok_or(WeftError.BadRequest("missing id"))?;
        Result.Ok(resp_text(f"user {id}\n"))
    }
}

async fn serve_weft_h3(
    cert_chain: List<List<Byte>>,
    signer: Heap<dyn CertSigner>,
) -> Result<(), Text> {
    let (metrics_layer, _registry) = MetricsLayer.with_new_registry();

    let router = Router.new()
        .get("/health", ClosureHandler.new(|_req: WeftRequest| Result.Ok(resp_text("ok\n"))))
        .get("/users/:id", UserGetHandler {})
        .fallback(ClosureHandler.new(|_req: WeftRequest| Result.Ok(resp_not_found())));

    let app = ServiceBuilder.new(router)
        .layer(&TimeoutLayer.secs(10))
        .layer(&ConcurrencyLimitLayer.new(512))
        .layer(&RateLimitLayer.new(2_000, 200))
        .layer(&TracingLayer.named("orders-h3"))
        .layer(&metrics_layer)
        .build();

    let config = WeftH3Config.server(cert_chain, signer)
        .with_max_concurrent_requests(4_096)
        .with_idle_timeout(Duration.from_secs(30));

    let addr: Text = "0.0.0.0:4433";
    let server = WeftH3Server.bind(&addr, app, config).await?;
    server.serve().await
}
```

如果你已经持有解析好的 `Certificate` 和 `PrivateKey`（`core.security.x509.credential`），而非自定义 `CertSigner`，则同样可以使用 `WeftQuicConfig.server(cert, key)` 绑定 `core.net.weft.http3.Http3WeftServer`。如果你直接驱动 `H3Server.run_with`，`WeftH3RequestHandler.new(app, max_concurrent, token)` 可将任意 Weft `Handler` 适配为 `H3Handler`。

## 流式响应 {#streaming-responses}

带缓冲的 `H3Response` 将完整载荷作为 `List<Byte>` 携带。对于服务端推送事件（SSE）、大文件下载或无法提前物化完整响应体的分块编码器，Verum 提供了两套互补的流式 API。

### 受流控的 `H3StreamWriter` 与 `H3StreamingResponse` {#flow-controlled-h3streamwriter-and-h3streamingresponse}

实现 `core.net.h3.streaming.H3StreamWriter`（`async fn write_to(&mut self, sink: &mut H3DataSink) -> Result<(), H3Error>`），将写入器包装进 `H3StreamingResponse.ok(...)` 或 `H3StreamingResponse.status(code, ...)`，然后连同 `Http3RequestHandle` 一起交给 `core.net.weft.http3.emit_streaming_response`。

`H3DataSink` 遵循流级流量控制信用（credit），并暴露了 `write(&[Byte])`、`write_chunk(List<Byte>)`、`write_text(&Text)` 与 `finish()`。当对端发送 `STOP_SENDING` 或取消令牌触发时，`write` / `write_text` 会返回 `Result.Err(H3Error.StreamCancelled)`。内置适配器 `BytesWriter.new(bytes)` 与 `CallbackWriter` 覆盖了一次性缓冲区和生成器风格的回调。

```verum
mount core.async.cancellation.{CancellationToken};
mount core.async.timer.{sleep_ms};
mount core.net.h3.error.{H3Error};
mount core.net.h3.streaming.{H3DataSink, H3StreamWriter, H3StreamingResponse};
mount core.net.http3.error.{Http3Error};
mount core.net.http3.server.{Http3RequestHandle};
mount core.net.weft.http3.{emit_streaming_response};

type SseTickWriter is {
    ticks: Int,
};

implement H3StreamWriter for SseTickWriter {
    async fn write_to(&mut self, sink: &mut H3DataSink) -> Result<(), H3Error> {
        let mut i: Int = 0;
        while i < self.ticks {
            let event = f"data: tick {i}\n\n";
            sink.write_text(&event).await?;
            sleep_ms(1_000).await;
            i = i + 1;
        }
        Result.Ok(())
    }
}

async fn stream_sse(
    handle: Http3RequestHandle,
    cancel: CancellationToken,
) -> Result<(), Http3Error> {
    let writer: Heap<dyn H3StreamWriter> =
        Heap.new(SseTickWriter { ticks: 100 }) as Heap<dyn H3StreamWriter>;
    let response = H3StreamingResponse.ok(writer)
        .with_header("content-type", "text/event-stream")
        .with_header("cache-control", "no-cache");
    emit_streaming_response(handle, response, cancel).await
}
```

### 使用 `Http3Server` 与 `Http3RequestHandle` 直接操作增量帧 {#direct-incremental-frames-with-http3server-and-http3requesthandle}

如果你希望对响应头、`DATA` 分块以及尾部 `HEADERS` 帧（RFC 9114 §4.4）进行直接控制，可以从 `core.net.http3.server.Http3Server` 接收请求并写入 `Http3RequestHandle`：

```verum
mount core.collections.list.{List};
mount core.net.addr.{SocketAddr};
mount core.net.http.{StatusCode};
mount core.net.http2.hpack.{HeaderField};
mount core.net.http3.error.{Http3Error, Http3ErrorCode};
mount core.net.http3.server.{Http3Request, Http3RequestHandle, Http3Server};
mount core.net.quic.{QuicConfig};

async fn serve_streaming_chunks(local: &SocketAddr, config: QuicConfig) -> Result<(), Http3Error> {
    let server = Http3Server.bind(local, config).await?;
    loop {
        let (req, handle) = server.accept().await?;
        if req.path == "/stream" {
            let headers: List<HeaderField> = [
                HeaderField.new("content-type", "text/plain; charset=utf-8"),
            ];
            handle.send_response_headers(StatusCode.ok(), &headers).await?;
            handle.write_body("chunk 1\n".as_bytes()).await?;
            handle.write_body("chunk 2\n".as_bytes()).await?;
            let trailers: List<HeaderField> = [
                HeaderField.new("x-checksum", "ok"),
            ];
            handle.write_trailers(&trailers).await?;
            handle.finish().await?;
        } else {
            let empty: List<HeaderField> = [];
            handle.send_response_headers(StatusCode.not_found(), &empty).await?;
            handle.finish().await?;
        }
    }
}
```

调用 `handle.reset(Http3ErrorCode.H3_REQUEST_CANCELLED).await` 会以 RFC 9114 错误码中止请求流的双向传输。

## 服务端推送（RFC 9114 §4.6） {#server-push-rfc-9114-4-6}

服务端推送预算由 `core.net.h3.push.PushEmitter` 按连接进行跟踪。该发射器会强制执行客户端的累积 `MAX_PUSH_ID` 授权、记录客户端 `CANCEL_PUSH` 帧，并遵循客户端 `GOAWAY` 限制：

- `PushEmitter.new()` 初始时**没有授权**（`limit_inclusive: Maybe.None`）。依据 RFC 9114 §7.2.7，当客户端尚未发送 `MAX_PUSH_ID` 时，推送处于禁用状态；调用 `reserve(...)` 会返回 `Result.Err(PushError.BudgetExhausted { requested: 0, limit: 0 })`。
- 从客户端收到 `MAX_PUSH_ID = 0` 会**允许推送 ID `0`**（该上限为闭区间）。每当控制流上到达 `MAX_PUSH_ID` 帧时，调用 `emitter.grant(limit)`。
- 使用 `core.net.h3.qpack.encode_field_section` 编码承诺的请求头，然后调用 `emitter.reserve(encoded_headers)` 分配下一个 `push_id` 并构造 `H3Frame.PushPromiseFrame`（`reservation.id()` 与 `reservation.into_frame()`）。
- 使用 `emitter.mark_cancelled(push_id)` 记录客户端取消（可通过 `emitter.is_cancelled(push_id)` 查询），并使用 `emitter.mark_client_goneaway(max_push_id)` 记录客户端 `GOAWAY` 边界。

```verum
mount core.collections.list.{List};
mount core.net.h3.frame.{encode_frame, encode_stream_type, UniStreamType};
mount core.net.h3.push.{PushEmitter, PushError, PushReservation};
mount core.net.h3.qpack.{QpackHeaderField, encode_field_section};

fn reserve_stylesheet_push(
    emitter: &mut PushEmitter,
    authority: Text,
) -> Result<(UInt64, List<Byte>, List<Byte>), PushError> {
    let promised_fields: List<QpackHeaderField> = [
        QpackHeaderField { name: ":method",    value: "GET" },
        QpackHeaderField { name: ":scheme",    value: "https" },
        QpackHeaderField { name: ":authority", value: authority },
        QpackHeaderField { name: ":path",      value: "/style.css" },
    ];
    let encoded_headers = encode_field_section(&promised_fields);
    let reservation: PushReservation = emitter.reserve(encoded_headers)?;
    let push_id = reservation.id();

    // 1. 源请求流上 PUSH_PROMISE 帧的线格式字节。
    let mut promise_wire: List<Byte> = [];
    let frame = reservation.into_frame();
    encode_frame(&frame, &mut promise_wire);

    // 2. 单向推送流的流类型前缀（0x01 + push_id 变长整数）。
    let mut push_stream_prefix: List<Byte> = [];
    let stream_ty = UniStreamType.PushStream(push_id);
    encode_stream_type(&stream_ty, &mut push_stream_prefix);

    Result.Ok((push_id, promise_wire, push_stream_prefix))
}
```

在单向推送流上传输推送响应体之前请检查 `!emitter.is_cancelled(push_id)`，并在源请求流上先于引用所推送资源的响应 `DATA` 帧发送 `PUSH_PROMISE` 帧。

## 停止监听器 {#stop-the-listener}

- **直接使用 `H3Server`**：某个任务可以持有服务器所有权并 await `run` 或 `run_with`。取消外围 nursery 会销毁该任务及其监听器，从而释放 UDP 端口以供再次绑定。空闲的自有 `H3Server` 可以通过 `server.close().await` 显式关闭。
- **`WeftH3Server`**：调用 `server.shutdown()`（或取消由 `server.shutdown_token()` 返回的令牌）。后续请求会收到 HTTP `503 Service Unavailable`，而 `serve()` 会等待最多 30 秒以让已接入的请求排空完成。

## 可观测性 {#observability}

HTTP 层指标与 QUIC 传输层指标分开导出：

- **HTTP 请求计数器与延迟直方图**来自 `core.net.weft.metrics.{MetricsLayer, WeftMetricsRegistry}` —— 使用 `MetricsLayer` 包装你的 `Router`，并在 `/metrics` 路由中提供 `registry.render_prometheus()`。
- **QUIC 传输层计数器与仪表盘**位于 `core.net.quic.stats.{EndpointStats, QuicStats}`，可通过 `core.net.quic.stats_prometheus.{render_endpoint, render_connection}` 渲染为 Prometheus 文本格式。

```verum
mount core.net.quic.stats.{EndpointStats};
mount core.net.quic.stats_prometheus.{render_endpoint};
mount core.net.weft.metrics.{WeftMetricsRegistry};

fn render_all_metrics(http_reg: &WeftMetricsRegistry, quic: &EndpointStats) -> Text {
    let http_prom = http_reg.render_prometheus();
    let quic_prom = render_endpoint(quic);
    f"{http_prom}\n{quic_prom}"
}
```

## 另请参阅 {#see-also}

- [HTTP/3 帧](/zh/docs/stdlib/net/http3/frames) —— 线格式成帧与 `SETTINGS` 常量。
- [服务端推送](/zh/docs/stdlib/net/http3/server-push) —— `push_id` 生命周期与 RFC 9114 规则。
- [HTTP/3 客户端](/zh/docs/cookbook/h3-client) —— 通过 QUIC 发起 HTTP/3 请求。
- [QUIC 服务端](/zh/docs/cookbook/quic-server) —— 底层的传输层。
- [`core.net.weft`](/zh/docs/stdlib/net/weft/overview) —— 路由器、处理器与中间件栈。
