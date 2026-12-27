---
title: HTTP/3 server
description: Bind a UDP endpoint, compose Weft routers and middleware, stream responses, manage server push, and export metrics over HTTP/3.
---

# HTTP/3 server

Verum exposes HTTP/3 server layers at three levels of abstraction:

- **`core.net.h3.server.H3Server`** — direct UDP + TLS 1.3 HTTP/3 listener accepting a synchronous callback (`run`) or an asynchronous `H3Handler` (`run_with`).
- **`core.net.weft.h3.WeftH3Server`** (and **`core.net.weft.http3.Http3WeftServer`**) — integrates HTTP/3 with Weft's `Router`, `Handler`, and `ServiceBuilder` middleware stack.
- **`core.net.http3.server.Http3Server`** — request-handle API (`Http3RequestHandle`) for incremental streaming of headers, DATA frames, and trailers over `QuicListener`.

Wire frame constants and `SETTINGS` identifiers live in `core.net.h3.frame`, and `core.net.http3.error.Http3ErrorCode` is a direct re-export of `core.net.h3.error.H3ErrorCode`.

## Quick Start {#quick-start}

Construct an RFC 9218 `H3Priority` hint and an `H3Response`, serialize its
header fields, and round-trip it with `parse_response_from_fields`:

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

## Choosing an HTTP/3 server {#choosing-an-http3-server}

| Server API | Module | Handler shape | Middleware & routing | Streaming control | Best for |
|---|---|---|---|---|---|
| `H3Server` | `core.net.h3.server` | Sync `fn(H3Request) -> H3Response` (`run`) or async `Heap<dyn H3Handler>` (`run_with`) | Direct handler (no router) | Full request/response buffers | Minimal UDP + TLS 1.3 HTTP/3 endpoints and benchmarks |
| `WeftH3Server` / `Http3WeftServer` | `core.net.weft.h3` / `core.net.weft.http3` | Async Weft `Router` + `Handler` | Full `ServiceBuilder` layers (rate limit, timeout, tracing, metrics, SPIFFE) | Delegated through Weft responses | Production services sharing routers/middleware across HTTP/1.1, HTTP/2, and HTTP/3 |
| `Http3Server` | `core.net.http3.server` | Explicit `Http3RequestHandle` over `QuicListener` | Manual | Incremental headers, DATA chunks, and trailers | Streaming uploads/downloads, proxies, and custom frame-level protocols |

## Bind a UDP endpoint

Supply a leaf-first DER certificate chain (`List<List<Byte>>`) and an owning `Heap<dyn CertSigner>` to `ServerOptions.from_cert`. Optional builders include `.with_alpn(alpn)`, `.with_settings(settings)`, and `.with_idle_timeout(duration)`. Binding opens the UDP socket; passing port `0` asks the operating system for an ephemeral port.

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

## Serve requests directly with `H3Server`

Pass a synchronous callback `fn(H3Request) -> H3Response` to `server.run(...)` when requests can be answered without awaiting I/O. Each response returns on its request stream. `H3Response` provides `H3Response.ok(body)`, `H3Response.status(code)`, `.with_header(name, value)`, and `.to_field_list()`.

```verum
mount core.net.h3.{H3Request, H3Response};

pure fn echo(request: H3Request) -> H3Response {
    let (_, _, _, _, _, body) = request.into_parts();
    H3Response.ok(body)
        .with_header("content-type", "application/octet-stream")
}
```

After binding, call `server.run(echo).await?` on the mutable `H3Server`. Concurrent requests execute on independent bidirectional streams.

For asynchronous work, implement `H3Handler` and pass a boxed `Heap<dyn H3Handler>` to `server.run_with(...)`. The server shares the handler across per-request nursery tasks and sends each returned `H3Response` on its originating stream:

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

## Router and middleware with Weft

`H3Server.run` expects a synchronous `fn(H3Request) -> H3Response`, whereas Weft's `Router` implements the asynchronous `Handler` protocol (`async fn handle(&self, req: WeftRequest) -> Result<Response, WeftError>`). To serve a Weft `Router` and middleware stack over HTTP/3, use `WeftH3Config` and `WeftH3Server` from `core.net.weft.h3`.

Compose middleware around `Router` with `ServiceBuilder` and `Layer` (`core.net.weft.service`). The standard library ships production layers including:

- **Backpressure (`core.net.weft.backpressure`)**: `RateLimitLayer`, `ConcurrencyLimitLayer`, `LoadShedLayer`, `CoDelLayer`, `WfqLayer`
- **Adaptive concurrency (`core.net.weft.adaptive`)**: `AdaptiveConcurrencyLayer`
- **Timeouts (`core.net.weft.timeout`)**: `TimeoutLayer`
- **Observability (`core.net.weft.tracing`, `core.net.weft.metrics`)**: `TracingLayer`, `MetricsLayer`
- **Security & gateways (`core.net.weft.spiffe`, `core.net.weft.wasm_filter`, `core.net.weft.zero_rtt_gate`)**: `SpiffeAuthLayer`, `WasmFilterLayer`, `ZeroRttGateLayer`
- **Proxy resilience (`core.net.proxy.circuit_breaker`, `core.net.proxy.retry`)**: `CircuitBreakerLayer`, `RetryLayer`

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

If you already hold a parsed `Certificate` and `PrivateKey` (`core.security.x509.credential`) rather than a custom `CertSigner`, you can equivalently bind `core.net.weft.http3.Http3WeftServer` with `WeftQuicConfig.server(cert, key)`. If you drive `H3Server.run_with` directly, `WeftH3RequestHandler.new(app, max_concurrent, token)` adapts any Weft `Handler` to `H3Handler`.

## Streaming responses

Buffered `H3Response` carries its complete payload as a `List<Byte>`. For Server-Sent Events, large downloads, or chunked encoders where the full body is not materialized up front, Verum provides two complementary streaming APIs.

### Flow-controlled `H3StreamWriter` and `H3StreamingResponse`

Implement `core.net.h3.streaming.H3StreamWriter` (`async fn write_to(&mut self, sink: &mut H3DataSink) -> Result<(), H3Error>`), wrap the writer in `H3StreamingResponse.ok(...)` or `H3StreamingResponse.status(code, ...)`, and hand it to `core.net.weft.http3.emit_streaming_response` alongside an `Http3RequestHandle`.

`H3DataSink` respects stream flow-control credit and exposes `write(&[Byte])`, `write_chunk(List<Byte>)`, `write_text(&Text)`, and `finish()`. When the peer sends `STOP_SENDING` or the cancellation token fires, `write` / `write_text` returns `Result.Err(H3Error.StreamCancelled)`. Built-in adapters `BytesWriter.new(bytes)` and `CallbackWriter` cover one-shot buffers and generator-style callbacks.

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

### Direct incremental frames with `Http3Server` and `Http3RequestHandle`

When you want direct control over headers, `DATA` chunks, and trailing `HEADERS` frames (RFC 9114 §4.4), accept requests from `core.net.http3.server.Http3Server` and write to `Http3RequestHandle`:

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

Calling `handle.reset(Http3ErrorCode.H3_REQUEST_CANCELLED).await` aborts both directions of the request stream with an RFC 9114 error code.

## Server push (RFC 9114 §4.6)

Server push budgets are tracked per connection by `core.net.h3.push.PushEmitter`. The emitter enforces the client's cumulative `MAX_PUSH_ID` grant, records client `CANCEL_PUSH` frames, and respects client `GOAWAY` limits:

- `PushEmitter.new()` starts with **no grant** (`limit_inclusive: Maybe.None`). Per RFC 9114 §7.2.7, push is disabled when the client has not sent `MAX_PUSH_ID`; calling `reserve(...)` returns `Result.Err(PushError.BudgetExhausted { requested: 0, limit: 0 })`.
- Receiving `MAX_PUSH_ID = 0` from the client **permits push ID `0`** (the limit is inclusive). Call `emitter.grant(limit)` whenever a `MAX_PUSH_ID` frame arrives on the control stream.
- Encode the promised request headers with `core.net.h3.qpack.encode_field_section`, then call `emitter.reserve(encoded_headers)` to allocate the next `push_id` and construct the `H3Frame.PushPromiseFrame` (`reservation.id()` and `reservation.into_frame()`).
- Record client cancellations with `emitter.mark_cancelled(push_id)` (queryable via `emitter.is_cancelled(push_id)`) and client `GOAWAY` boundaries with `emitter.mark_client_goneaway(max_push_id)`.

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

    // 1. Wire bytes for the PUSH_PROMISE frame on the originating request stream.
    let mut promise_wire: List<Byte> = [];
    let frame = reservation.into_frame();
    encode_frame(&frame, &mut promise_wire);

    // 2. Stream-type prefix (0x01 + push_id varint) for the unidirectional push stream.
    let mut push_stream_prefix: List<Byte> = [];
    let stream_ty = UniStreamType.PushStream(push_id);
    encode_stream_type(&stream_ty, &mut push_stream_prefix);

    Result.Ok((push_id, promise_wire, push_stream_prefix))
}
```

Check `!emitter.is_cancelled(push_id)` before transmitting the pushed response body on the unidirectional push stream, and transmit `PUSH_PROMISE` frames on the originating request stream ahead of the response `DATA` frames that reference the pushed asset.

## Stop the listener

- **Direct `H3Server`**: A task can own the server and await `run` or `run_with`. Cancelling the enclosing nursery drops the task and its listener, releasing the UDP port for another bind. An idle owned `H3Server` can be closed explicitly with `server.close().await`.
- **`WeftH3Server`**: Call `server.shutdown()` (or cancel the token returned by `server.shutdown_token()`). Subsequent requests receive HTTP `503 Service Unavailable`, while `serve()` waits up to 30 seconds for already-admitted requests to drain.

## Observability

HTTP-layer and QUIC-transport metrics are exported separately:

- **HTTP request counters and latency histograms** come from `core.net.weft.metrics.{MetricsLayer, WeftMetricsRegistry}` — wrap your `Router` with `MetricsLayer` and serve `registry.render_prometheus()` from a `/metrics` route.
- **QUIC transport counters and gauges** live in `core.net.quic.stats.{EndpointStats, QuicStats}` and render to Prometheus text exposition via `core.net.quic.stats_prometheus.{render_endpoint, render_connection}`.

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

## See also

- [HTTP/3 frames](/docs/stdlib/net/http3/frames) — wire framing and `SETTINGS` constants.
- [Server push](/docs/stdlib/net/http3/server-push) — `push_id` lifecycle and RFC 9114 rules.
- [HTTP/3 client](/docs/cookbook/h3-client) — issuing HTTP/3 requests over QUIC.
- [QUIC server](/docs/cookbook/quic-server) — the transport layer below.
- [`core.net.weft`](/docs/stdlib/net/weft/overview) — router, handlers, and middleware stack.
