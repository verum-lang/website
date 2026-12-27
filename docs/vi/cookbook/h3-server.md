---
title: "Máy chủ HTTP/3"
description: "Gắn kết điểm cuối UDP, kết hợp bộ định tuyến và middleware Weft, truyền luồng phản hồi, quản lý đẩy từ máy chủ và xuất số liệu qua HTTP/3."
locale: "vi"
canonicalId: "cookbook/h3-server"
canonicalSha256: "ff6038617e2bbde5"
slug: "/vi/docs/cookbook/h3-server"
---

# Máy chủ HTTP/3 {#http-3-server}

Verum cung cấp các tầng máy chủ HTTP/3 ở ba mức độ trừu tượng:

- **`core.net.h3.server.H3Server`** — trình lắng nghe HTTP/3 trực tiếp trên UDP + TLS 1.3 chấp nhận hàm gọi lại đồng bộ (`run`) hoặc một `H3Handler` bất đồng bộ (`run_with`).
- **`core.net.weft.h3.WeftH3Server`** (và **`core.net.weft.http3.Http3WeftServer`**) — tích hợp HTTP/3 với `Router`, `Handler`, và ngăn xếp middleware `ServiceBuilder` của Weft.
- **`core.net.http3.server.Http3Server`** — API tay cầm yêu cầu (`Http3RequestHandle`) để truyền luồng tăng dần các tiêu đề, khung `DATA` và phần đuôi (trailers) qua `QuicListener`.

Các hằng số khung đường truyền và định danh `SETTINGS` nằm trong `core.net.h3.frame`, còn `core.net.http3.error.Http3ErrorCode` là bản tái xuất trực tiếp của `core.net.h3.error.H3ErrorCode`.

## Bắt đầu nhanh {#quick-start}

Khởi tạo một gợi ý `H3Priority` theo RFC 9218 và một `H3Response`, tuần tự hóa các
trường tiêu đề của nó và khứ hồi (round-trip) bằng `parse_response_from_fields`:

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

## Chọn máy chủ HTTP/3 {#choosing-an-http3-server}

| API máy chủ | Mô-đun | Dạng trình xử lý | Middleware & định tuyến | Kiểm soát truyền luồng | Phù hợp nhất cho |
|---|---|---|---|---|---|
| `H3Server` | `core.net.h3.server` | Đồng bộ `fn(H3Request) -> H3Response` (`run`) hoặc bất đồng bộ `Heap<dyn H3Handler>` (`run_with`) | Trình xử lý trực tiếp (không có bộ định tuyến) | Toàn bộ bộ đệm yêu cầu/phản hồi | Điểm cuối HTTP/3 UDP + TLS 1.3 tối giản và đo hiệu năng |
| `WeftH3Server` / `Http3WeftServer` | `core.net.weft.h3` / `core.net.weft.http3` | `Router` + `Handler` bất đồng bộ của Weft | Đầy đủ các lớp `ServiceBuilder` (giới hạn tốc độ, quá thời gian, theo dõi, số liệu, SPIFFE) | Ủy quyền thông qua các phản hồi Weft | Dịch vụ sản xuất dùng chung bộ định tuyến/middleware xuyên suốt HTTP/1.1, HTTP/2 và HTTP/3 |
| `Http3Server` | `core.net.http3.server` | `Http3RequestHandle` tường minh qua `QuicListener` | Thủ công | Tiêu đề, đoạn `DATA` và phần đuôi tăng dần | Tải lên/tải xuống dạng luồng, proxy và giao thức tùy chỉnh ở mức khung |

## Gắn kết điểm cuối UDP {#bind-a-udp-endpoint}

Cung cấp một chuỗi chứng chỉ DER ưu tiên lá (`List<List<Byte>>`) và một `Heap<dyn CertSigner>` sở hữu cho `ServerOptions.from_cert`. Các trình dựng tùy chọn gồm `.with_alpn(alpn)`, `.with_settings(settings)`, và `.with_idle_timeout(duration)`. Thao tác gắn kết sẽ mở socket UDP; truyền cổng `0` sẽ yêu cầu hệ điều hành cấp một cổng tạm thời.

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

## Phục vụ yêu cầu trực tiếp với `H3Server` {#serve-requests-directly-with-h3server}

Truyền một hàm gọi lại đồng bộ `fn(H3Request) -> H3Response` cho `server.run(...)` khi các yêu cầu có thể được trả lời mà không cần `await` I/O. Mỗi phản hồi trả về trên chính luồng yêu cầu của nó. `H3Response` cung cấp `H3Response.ok(body)`, `H3Response.status(code)`, `.with_header(name, value)`, và `.to_field_list()`.

```verum
mount core.net.h3.{H3Request, H3Response};

pure fn echo(request: H3Request) -> H3Response {
    let (_, _, _, _, _, body) = request.into_parts();
    H3Response.ok(body)
        .with_header("content-type", "application/octet-stream")
}
```

Sau khi gắn kết, hãy gọi `server.run(echo).await?` trên `H3Server` khả biến. Các yêu cầu đồng thời thực thi trên các luồng hai chiều độc lập.

Đối với công việc bất đồng bộ, hãy triển khai `H3Handler` và truyền một `Heap<dyn H3Handler>` được đóng hộp cho `server.run_with(...)`. Máy chủ chia sẻ trình xử lý này qua các tác vụ nursery theo từng yêu cầu và gửi mỗi `H3Response` trả về trên luồng khởi nguồn của nó:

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

## Bộ định tuyến và middleware với Weft {#router-and-middleware-with-weft}

`H3Server.run` kỳ vọng một hàm đồng bộ `fn(H3Request) -> H3Response`, trong khi `Router` của Weft triển khai giao thức `Handler` bất đồng bộ (`async fn handle(&self, req: WeftRequest) -> Result<Response, WeftError>`). Để phục vụ `Router` và ngăn xếp middleware của Weft qua HTTP/3, hãy dùng `WeftH3Config` và `WeftH3Server` từ `core.net.weft.h3`.

Kết hợp middleware xung quanh `Router` bằng `ServiceBuilder` và `Layer` (`core.net.weft.service`). Thư viện chuẩn đi kèm các lớp sẵn sàng cho môi trường sản xuất bao gồm:

- **Áp lực ngược (`core.net.weft.backpressure`)**: `RateLimitLayer`, `ConcurrencyLimitLayer`, `LoadShedLayer`, `CoDelLayer`, `WfqLayer`
- **Đồng thời thích ứng (`core.net.weft.adaptive`)**: `AdaptiveConcurrencyLayer`
- **Hạn chót thời gian (`core.net.weft.timeout`)**: `TimeoutLayer`
- **Khả năng quan sát (`core.net.weft.tracing`, `core.net.weft.metrics`)**: `TracingLayer`, `MetricsLayer`
- **Bảo mật & cổng (`core.net.weft.spiffe`, `core.net.weft.wasm_filter`, `core.net.weft.zero_rtt_gate`)**: `SpiffeAuthLayer`, `WasmFilterLayer`, `ZeroRttGateLayer`
- **Khả năng phục hồi proxy (`core.net.proxy.circuit_breaker`, `core.net.proxy.retry`)**: `CircuitBreakerLayer`, `RetryLayer`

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

Nếu bạn đã nắm giữ `Certificate` và `PrivateKey` đã phân tích (`core.security.x509.credential`) thay vì một `CertSigner` tùy chỉnh, bạn có thể gắn kết tương đương `core.net.weft.http3.Http3WeftServer` với `WeftQuicConfig.server(cert, key)`. Nếu bạn điều khiển trực tiếp `H3Server.run_with`, `WeftH3RequestHandler.new(app, max_concurrent, token)` sẽ chuyển đổi bất kỳ `Handler` nào của Weft thành `H3Handler`.

## Phản hồi truyền luồng (Streaming) {#streaming-responses}

`H3Response` có bộ đệm mang toàn bộ tải trọng dưới dạng `List<Byte>`. Đối với Server-Sent Events, tải xuống tệp lớn, hoặc bộ mã hóa chia đoạn khi toàn bộ phần thân chưa được hiện thực hóa ngay từ đầu, Verum cung cấp hai API truyền luồng bổ trợ lẫn nhau.

### `H3StreamWriter` và `H3StreamingResponse` điều khiển luồng {#flow-controlled-h3streamwriter-and-h3streamingresponse}

Triển khai `core.net.h3.streaming.H3StreamWriter` (`async fn write_to(&mut self, sink: &mut H3DataSink) -> Result<(), H3Error>`), bọc bộ ghi trong `H3StreamingResponse.ok(...)` hoặc `H3StreamingResponse.status(code, ...)`, và truyền nó cho `core.net.weft.http3.emit_streaming_response` cùng với một `Http3RequestHandle`.

`H3DataSink` tôn trọng hạn mức điều khiển luồng của stream và phơi bày `write(&[Byte])`, `write_chunk(List<Byte>)`, `write_text(&Text)`, và `finish()`. Khi bên đối tác gửi `STOP_SENDING` hoặc token hủy bỏ kích hoạt, `write` / `write_text` trả về `Result.Err(H3Error.StreamCancelled)`. Các bộ chuyển đổi tích hợp sẵn `BytesWriter.new(bytes)` và `CallbackWriter` bao phủ các bộ đệm một lần và các hàm gọi lại kiểu bộ sinh (generator).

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

### Khung tăng dần trực tiếp với `Http3Server` và `Http3RequestHandle` {#direct-incremental-frames-with-http3server-and-http3requesthandle}

Khi bạn muốn kiểm soát trực tiếp các tiêu đề, đoạn `DATA`, và các khung `HEADERS` ở phần đuôi (RFC 9114 §4.4), hãy chấp nhận yêu cầu từ `core.net.http3.server.Http3Server` và ghi vào `Http3RequestHandle`:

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

Gọi `handle.reset(Http3ErrorCode.H3_REQUEST_CANCELLED).await` sẽ hủy bỏ cả hai chiều của luồng yêu cầu với mã lỗi RFC 9114.

## Đẩy từ máy chủ (RFC 9114 §4.6) {#server-push-rfc-9114-4-6}

Ngân sách đẩy từ máy chủ được theo dõi theo từng kết nối bởi `core.net.h3.push.PushEmitter`. Bộ phát thực thi hạn mức `MAX_PUSH_ID` tích lũy của máy khách, ghi nhận các khung `CANCEL_PUSH` của máy khách, và tuân thủ các giới hạn `GOAWAY` của máy khách:

- `PushEmitter.new()` bắt đầu **không có hạn mức** (`limit_inclusive: Maybe.None`). Theo RFC 9114 §7.2.7, tính năng đẩy bị tắt khi máy khách chưa gửi `MAX_PUSH_ID`; việc gọi `reserve(...)` trả về `Result.Err(PushError.BudgetExhausted { requested: 0, limit: 0 })`.
- Việc nhận `MAX_PUSH_ID = 0` từ máy khách **cho phép push ID `0`** (giới hạn mang tính bao gồm). Hãy gọi `emitter.grant(limit)` mỗi khi một khung `MAX_PUSH_ID` tới trên luồng điều khiển.
- Mã hóa các tiêu đề yêu cầu được hứa trước bằng `core.net.h3.qpack.encode_field_section`, sau đó gọi `emitter.reserve(encoded_headers)` để cấp phát `push_id` tiếp theo và dựng `H3Frame.PushPromiseFrame` (`reservation.id()` và `reservation.into_frame()`).
- Ghi nhận các lần hủy của máy khách bằng `emitter.mark_cancelled(push_id)` (có thể truy vấn qua `emitter.is_cancelled(push_id)`) và các ranh giới `GOAWAY` của máy khách bằng `emitter.mark_client_goneaway(max_push_id)`.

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

    // 1. Các byte đường truyền cho khung PUSH_PROMISE trên luồng yêu cầu khởi nguồn.
    let mut promise_wire: List<Byte> = [];
    let frame = reservation.into_frame();
    encode_frame(&frame, &mut promise_wire);

    // 2. Tiền tố loại luồng (0x01 + varint push_id) cho luồng đẩy một chiều.
    let mut push_stream_prefix: List<Byte> = [];
    let stream_ty = UniStreamType.PushStream(push_id);
    encode_stream_type(&stream_ty, &mut push_stream_prefix);

    Result.Ok((push_id, promise_wire, push_stream_prefix))
}
```

Kiểm tra `!emitter.is_cancelled(push_id)` trước khi truyền thân phản hồi được đẩy trên luồng đẩy một chiều, và truyền các khung `PUSH_PROMISE` trên luồng yêu cầu khởi nguồn trước các khung `DATA` phản hồi có tham chiếu tới tài nguyên được đẩy.

## Dừng trình lắng nghe {#stop-the-listener}

- **Dùng trực tiếp `H3Server`**: Một tác vụ có thể sở hữu máy chủ và chờ `run` hoặc `run_with`. Việc hủy nursery bao ngoài sẽ hủy tác vụ cùng trình lắng nghe của nó, giải phóng cổng UDP cho một lần gắn kết khác. Một `H3Server` sở hữu đang nhàn rỗi có thể được đóng tường minh bằng `server.close().await`.
- **`WeftH3Server`**: Gọi `server.shutdown()` (hoặc hủy token trả về từ `server.shutdown_token()`). Các yêu cầu tiếp theo nhận HTTP `503 Service Unavailable`, trong khi `serve()` chờ tối đa 30 giây để các yêu cầu đã tiếp nhận được xả cạn.

## Khả năng quan sát (Observability) {#observability}

Các số liệu tầng HTTP và tầng truyền tải QUIC được xuất riêng biệt:

- **Bộ đếm yêu cầu và biểu đồ độ trễ HTTP** đến từ `core.net.weft.metrics.{MetricsLayer, WeftMetricsRegistry}` — bọc `Router` của bạn bằng `MetricsLayer` và phục vụ `registry.render_prometheus()` từ một tuyến `/metrics`.
- **Bộ đếm và đồng hồ đo truyền tải QUIC** nằm trong `core.net.quic.stats.{EndpointStats, QuicStats}` và kết xuất sang định dạng văn bản Prometheus qua `core.net.quic.stats_prometheus.{render_endpoint, render_connection}`.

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

## Xem thêm {#see-also}

- [Khung HTTP/3](/vi/docs/stdlib/net/http3/frames) — đóng khung đường truyền và các hằng số `SETTINGS`.
- [Đẩy từ máy chủ](/vi/docs/stdlib/net/http3/server-push) — vòng đời `push_id` và các quy tắc RFC 9114.
- [Trình khách HTTP/3](/vi/docs/cookbook/h3-client) — phát đi yêu cầu HTTP/3 qua QUIC.
- [Máy chủ QUIC](/vi/docs/cookbook/quic-server) — tầng truyền tải bên dưới.
- [`core.net.weft`](/vi/docs/stdlib/net/weft/overview) — bộ định tuyến, trình xử lý và ngăn xếp middleware.
