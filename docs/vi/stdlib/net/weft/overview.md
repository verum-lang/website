---
sidebar_position: 1
title: "Weft — khung máy chủ có thể kiểm chứng"
description: "Service / Layer / Handler / Router, tầng truyền tải, định tuyến theo kiểu tinh chỉnh, tích hợp bộ giám sát, mô phỏng tất định, bộ lọc WASM và định danh SPIFFE."
status: partial
status_detail: "Bộ kiểm thử gộp core-tests/net/weft cùng các bộ kiểm thử mô-đun con chuyên biệt (adaptive, arena_pool, backpressure, bufpool, connection, dst, error, h3_conversion, h3_priority, handler, health, http3, listener, refined_routes, router, service, spiffe, transport) vượt qua dưới trình thông dịch; việc phục vụ listener/tắt máy mã gốc đầu-cuối và tính tương đương AOT cần xác thực riêng biệt."
locale: "vi"
canonicalId: "stdlib/net/weft/overview"
canonicalSha256: "9991f14f5a8b119d"
slug: "/vi/docs/stdlib/net/weft/overview"
---

# `core.net.weft` — Khung máy chủ Weft {#core-net-weft-weft-server-framework}

Weft (**Ring 5 — domain** trong `core/rings.toml`) là khung máy chủ HTTP và middleware định kiểu của Verum. Nó kết hợp các đường ống `Service`/`Layer` có thể lắp ghép và định tuyến cây cơ số (radix-tree) với xác thực đường dẫn kiểm tra vị từ (`refined_routes`), xác thực SPIFFE JWT-SVID và X.509-SVID thuần Verum (`spiffe`), các thuộc tính tính toán được trình biên dịch suy diễn trên middleware, cơ chế giám sát theo phong cách OTP (`core.runtime.supervisor`), cùng các đường ống theo từng kết nối nhận biết hủy bỏ với hạn chót yêu cầu giới hạn trong phạm vi nursery (`core.net.weft.timeout`).

:::caution{title="Phạm vi bao phủ của listener và tắt máy"}
Các cơ chế kiểm soát chuyên biệt của trình thông dịch và mã gốc bảo toàn trạng thái đã lưu thông qua `Shared<AtomicBool>` và `Shared<AtomicInt>`. Các kiểm tra nguyên tử này không thiết lập được một vòng đời listener, hủy bỏ hay tắt máy hoàn chỉnh.

Các cơ chế kiểm soát HTTP của trình thông dịch bao phủ phản hồi nhị phân, hạn chót tiêu đề và việc hủy trước khi đọc. Thời gian sống của guard mutex vẫn chưa hoàn chỉnh, và việc lan truyền hủy bỏ ở mã gốc cùng việc phục vụ đầu-cuối đòi hỏi xác thực riêng biệt. Hãy coi các API bên dưới như các hợp đồng chịu các giới hạn đó; xem [phạm vi bao phủ backend bất đồng bộ](/vi/docs/stdlib/async#backend-coverage) và [thời gian sống của guard](/vi/docs/language/async-concurrency#mutex-rwlock).
:::

## Chọn thành phần Weft {#choosing-a-weft-component}

| Nhu cầu | Mô-đun con | API chính |
| --- | --- | --- |
| Định tuyến phương thức HTTP, tham số đường dẫn, tiền tố lồng nhau và dự phòng (fallback) | `core.net.weft.router` | `Router`, `.route()`, `.get()`/`.post()`, `.nest()`, `.fallback()` |
| Xác thực tham số đường dẫn theo các tinh chỉnh thời điểm biên dịch/thời gian chạy | `core.net.weft.refined_routes` | `PathRefinement<T>`, `int_between`, `text_one_of`, `slug`, `refined_path_int` |
| Xây dựng handler định kiểu, trình trích xuất và payload phản hồi | `core.net.weft.{handler, response_ext, json_extractor}` | `Handler`, `WeftRequest`, `resp_ok`, `resp_text`, `resp_json`, `Json<T>` |
| Lắp ghép các tầng middleware, hạn chót thời gian và xả tải | `core.net.weft.{service, timeout, backpressure, adaptive}` | `Layer`, `ServiceBuilder`, `TimeoutLayer`, `LoadShedLayer`, `ConcurrencyLimitLayer`, `AdaptiveConcurrencyLayer` |
| Xác thực khối lượng công việc với SPIFFE JWT-SVID / X.509-SVID | `core.net.weft.spiffe` | `SpiffeAuthLayer`, `TrustBundleProvider`, `validate_jwt_svid`, `validate_x509_svid` |
| Phơi bày các điểm thăm dò sự sống/mức sẵn sàng và đo từ xa | `core.net.weft.{health, tracing, metrics}` | `Readiness`, `health_handlers`, `TracingLayer` |
| Kiểm thử máy chủ một cách tất định mà không cần socket thật hay đồng hồ thực | `core.net.weft.dst` | `TestClock`, `SeededRng`, `WeftSimulator` |

## Kim tự tháp kiến trúc {#architectural-pyramid}

```text
+-------------------------------------------------------------+
| L6  ỨNG DỤNG          mã người dùng: handler, DI, nghiệp vụ |
+-------------------------------------------------------------+
| L5  HANDLER / EXTRACT async fn(...) using [...] + extractors|
+-------------------------------------------------------------+
| L4  SERVICE           Service<Req, Resp> + Layer            |
+-------------------------------------------------------------+
| L3  GIAO THỨC         HTTP/1.1 / HTTP/2 / HTTP/3 / WS / RPC |
+-------------------------------------------------------------+
| L2  KẾT NỐI           Transport + FSM + CancellationToken   |
+-------------------------------------------------------------+
| L1  TRUYỀN TẢI        TcpStream / TlsStream / QuicStream    |
+-------------------------------------------------------------+
| L0  REACTOR           IoEngine: io_uring / kqueue / IOCP    |
+-------------------------------------------------------------+
| S   GIÁM SÁT          cây supervisor bọc L0..L5             |
+-------------------------------------------------------------+
```

Giám sát (`S`) là trực giao: bất kỳ nút nào từ L0 (reactor) đến L6 (ứng dụng) đều có thể là một tiến trình con được giám sát trong cây OTP khai báo tại `fn main()`.

## Bản đồ mô-đun {#module-map}

Tất cả các mô-đun con dưới đây đều được tái xuất từ mô-đun gộp `core.net.weft` (cùng với `core.net.http.{Response, StatusCode, Method, Headers, Version}`):

### Các mô-đun yêu cầu, định tuyến & đường ống cốt lõi {#core-request-routing-pipeline-modules}

| Mô-đun con | Trang chuyên biệt | Các kiểu & hàm chính |
| --- | --- | --- |
| `core.net.weft.service` | [Service & Layer](./service) | `Service<Req, Resp>`, `Permit` affine, `ready()`, `Layer<Inner>`, `ServiceBuilder<S>`, `Identity` |
| `core.net.weft.error` | [Mô hình lỗi](./error) | `IntoResponse`, `WeftError`, `WeftErrorCategory`, `ExtractRejection` |
| `core.net.weft.handler` | [Handler & extractors](./handler) | `WeftRequest`, `Handler`, `Middleware`, `Next` affine, `catch_panic`, `FromRequest`, `PathParam<T>`, `QueryParam<T>`, `BodyBytes`, `BodyText`, `ClosureHandler` |
| `core.net.weft.router` | [Router](./router) | `Router` cây cơ số: `route()`, `get()`/`post()`/`put()`/`delete()`/`patch()`, `nest()`, `fallback()`, `match_request()` |
| `core.net.weft.refined_routes` | [Định tuyến tinh chỉnh](./refined_routes) | `PathRefinement<T>`, `int_between`, `text_one_of`, `slug`, `refined_path_int`, `refined_path_text` |
| `core.net.weft.transport` | [Transport](./transport) | `WeftTransport`, `WeftReadError`, `WeftReadFuture<T>`, `read_until`, cài đặt cụ thể `TcpStream` |
| `core.net.weft.connection` | [Connection](./connection) | `ConnectionConfig`, `ConnError`, đường ống HTTP/1.1 keep-alive / chunked (`serve_http1`) |
| `core.net.weft.listener` | [Listener](./listener) | `ListenerConfig`, `ConnectionRunner`, `PlainHttp1Runner`, `accept_loop`, `Server<H>` |
| `core.net.weft.backpressure` | [Áp lực ngược](./backpressure) | `ConcurrencyLimitLayer`, `RateLimitLayer`, `LoadShedLayer`, `CoDelLayer`, `WfqLayer` |
| `core.net.weft.adaptive` | [Áp lực ngược](./backpressure) | `AdaptiveConcurrencyLayer` (thuật toán Vegas) |
| `core.net.weft.spiffe` | [Định danh SPIFFE](./spiffe) | `Principal`, `SpiffeAuthLayer<P>`, `TrustBundleProvider`, `AuthMode`, `AuthRejection`, `validate_jwt_svid`, `validate_jwt_svid_at`, `validate_x509_svid`, `validate_x509_svid_at` |
| `core.net.weft.dst` | [Kiểm thử mô phỏng](./dst) | `TestClock`, `SeededRng`, `SimNetworkConfig`, `TaskSchedule`, `SimConfig`, `WeftSimulator` |

### Các mô-đun ứng dụng, giao thức, đo từ xa & tài nguyên {#application-protocol-telemetry-resource-modules}

| Mô-đun con | Vai trò | API công khai chính |
| --- | --- | --- |
| `core.net.weft.app` | Trình dựng ứng dụng được giám sát | `WeftApp.new(handler)`, `with_max_connections`, `with_connection_config`, `bind(addr)`, `child_spec(name)` |
| `core.net.weft.response_ext` | Hàm dựng phản hồi | `resp_status`, `resp_ok`, `resp_text`, `resp_json`, `resp_not_found`, `resp_bad_request`, `resp_internal_error`, `resp_with_header`, `resp_with_body_text`, `resp_with_body_bytes` |
| `core.net.weft.json_extractor` | Trích xuất JSON định kiểu | `Json<T>`, `JsonExtractorConfig`, `JsonDeserialize<T>`, `JsonExtractError`, `extract_json` |
| `core.net.weft.timeout` | Hạn chót yêu cầu | `TimeoutLayer.{ms, secs, new}`, `TimeoutHandler<H>` |
| `core.net.weft.tls` | Phục vụ TLS 1.3 | `TlsTransport`, `TlsHttp1Runner`, `Server<H>.serve_tls(cfg)` trên `core.net.tls` |
| `core.net.weft.http2` | HTTP/2 văn bản rõ / đóng khung | `Http2Limits` (giới hạn Rapid-Reset), `Http2cRunner<H>`, `Server<H>.serve_h2c(limits)` (khung sườn h2c nhận biết trước; hiện trả về `501`) |
| `core.net.weft.http3` / `h3` | Phục vụ HTTP/3 & QUIC | `WeftQuicConfig`, `Http3WeftServer<H>`, `emit_streaming_response`, `WeftH3Config`, `WeftH3Server<H>`, `WeftH3RequestHandler<H>`, `h3_conversion`, `h3_priority` (`PrioritySlot`) |
| `core.net.weft.zero_rtt_gate` | Phòng chống phát lại 0-RTT | `ZeroRttGateLayer` (mặc định `ZeroRttPolicy.SafeMethodsOnly`: cho phép các phương thức an toàn, từ chối các yêu cầu dữ liệu sớm không an toàn bằng HTTP 425; `RejectAll` từ chối tất cả) |
| `core.net.weft.websocket` | Máy chủ WebSocket | Bắt tay RFC 6455, lắp ráp lại khung tiếp nối, tự động PONG, phản hồi Close, `WsServer<H>`, `WsHandler`, `WsSession` |
| `core.net.weft.rpc` | RPC tương thích Connect / gRPC | 17 mã trạng thái kèm ánh xạ HTTP, `Router.rpc_unary(path, handler)` / `Router.rpc_unary_with_ct(...)` |
| `core.net.weft.health` | Thăm dò sự sống & mức sẵn sàng | `Readiness`, `ReadinessCheck`, `ReadinessFlag`, `LivenessHandler`, `ReadinessHandler`, `health_handlers(readiness)` |
| `core.net.weft.tracing` | Truy vết phân tán | Lan truyền Ngữ cảnh Truy vết W3C, `TracingLayer` |
| `core.net.weft.metrics` / `metrics_otlp` | Chỉ số & xuất OTLP | Sổ đăng ký văn bản Prometheus, các chỉ số chuẩn RPS / độ trễ / kết nối, trình xuất đẩy OTLP/HTTP+JSON |
| `core.net.weft.arena_pool` | Cho thuê arena theo từng yêu cầu | `ArenaPool.acquire()` -> `ArenaLease` RAII đặt lại và tăng thế hệ CBGR khi hủy |
| `core.net.weft.bufpool` | Tấm byte khe cố định | `BufferPool`, `BufferHandle` affine, `build_iovecs()`, tùy chọn đăng ký bộ đệm cố định `io_uring` trên Linux |
| `core.net.weft.io_uring_accept` | Chọn chiến lược accept | `IoUringAcceptConfig`, `BlockingAcceptStrategy`, `MultiShotAcceptStrategy`, `select_accept_strategy` |
| `core.net.weft.wasm_filter` | Hook bộ lọc WebAssembly | `WasmFilter.load_from_bytes` xác thực độ dài tiêu đề và số ma thuật Wasm rồi chuyển tiếp yêu cầu; thực thi mô-đun và giới hạn tài nguyên hiện chưa khả dụng |

Đối với các nguyên thủy phục hồi của proxy ngược (`UpstreamPool`, `ActiveHealthChecker`, `LbPool`, `CircuitBreakerLayer`, `RetryLayer`, `RateLimiter`), xem [`core.net.proxy`](/vi/docs/stdlib/proxy).

## Kiểm tra sự sống và mức sẵn sàng (`core.net.weft.health`) {#liveness-and-readiness-core-net-weft-health}

`health_handlers(readiness)` trả về các handler kiểm tra sự sống (liveness) và mức sẵn sàng (readiness). Liveness trả về HTTP 200 với thân `ok`. Readiness trả về HTTP 200 khi mọi `ReadinessCheck` đã đăng ký (`is_ready()`, `name()`) đều đạt và mọi token tắt máy đã gắn đều đang hoạt động; nếu không, nó trả về HTTP 503 kèm tên và trạng thái của từng kiểm tra theo thứ tự đăng ký (có tiền tố `draining=true` trong quá trình xả tải).

`readiness.add(check)` đăng ký một phụ thuộc (mutex được giải phóng trước khi thăm dò các kiểm tra để các phép thăm dò bị tạm dừng không chặn việc đăng ký). `clone_handle()` chia sẻ trạng thái, và `bind_to_shutdown(&token)` lập tức bắt đầu quan sát `token`.

## Bắt đầu nhanh {#quick-start}

Khởi tạo các phản hồi định kiểu, trình xác thực đường dẫn tinh chỉnh và các tầng middleware ngay trong tiến trình mà không cần gắn vào một cổng đang chạy:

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

## Xin chào thế giới {#hello-world}

```verum
// Cấu hình `[runtime] async_scheduler = "work_stealing"` trong verum.toml.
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

:::note{title="Khởi tạo phản hồi HTTP trong Weft"}
`core.net.weft` tái xuất `core.net.http.{Response, StatusCode, Method, Headers, Version}`. Khởi tạo phản hồi bằng `Response.new(status)` kết hợp `.status(...)` / `.body(...)` / `.header(...)`, hoặc dùng các hàm tự do `core.net.weft.response_ext` (`resp_ok()`, `resp_text(body)`, `resp_json(body)`, `resp_status(status)`, `resp_with_header`, `resp_with_body_text`, `resp_with_body_bytes`). Bản thân `Response` không có các hàm tạo tĩnh `Response.ok(...)` hay `Response.text(...)` (đừng nhầm lẫn với `core.net.h3.request.H3Response`).
:::

## REST API với DI, xác thực và middleware {#rest-api-with-di-validation-and-middleware}

Lắp ghép các cài đặt `Layer` quanh một `Router` bằng `.wrap(...)` (hoặc `ServiceBuilder.new(router).layer(&layer).build()`, trong đó `.layer` nhận `&L` theo tham chiếu):

```verum
// Cấu hình `[runtime] async_scheduler = "work_stealing"` trong verum.toml.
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
        // Tuần tự hóa JSON phản hồi qua `resp_json(...)` (`Json<T>` là bộ trích xuất
        // đầu vào `FromRequest`, không phải lớp bọc phản hồi).
        Result.Ok(resp_json(f"{{\"id\":{id}}}"))
    }
}

// Cung cấp `Config` tại gốc ứng dụng (ví dụ: `provide Config = ...;`)
// trước khi gọi `serve_api().await`.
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

## Năm năng lực nổi bật {#five-distinguishing-capabilities}

### 1. Xác thực đường dẫn định kiểu tinh chỉnh {#1-refinement-typed-path-validation}

`core.net.weft.refined_routes` ghép cặp các quy tắc `PathRefinement<T>` (`int_between`, `text_one_of`, `slug`, hoặc các vị từ tùy chỉnh) với `refined_path_int` và `refined_path_text`:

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

### 2. Middleware kiểm tra thuộc tính {#2-property-checked-middleware}

Các thuộc tính tính toán (`Pure`, `IO`, `Async`, `Fallible`, `Mutates`, `Spawns`, `FFI`) được trình biên dịch suy diễn tự động. Logic lắp ghép middleware như `TracingLayer.wrap` giữ nguyên trạng thái `Pure` — việc thực hiện I/O ẩn bên trong `wrap` sẽ làm mở rộng tập thuộc tính tính toán của nó và bị bắt ngay tại thời điểm biên dịch.

### 3. Cho thuê arena theo yêu cầu và nhóm bộ đệm cố định {#3-request-arena-leases-and-fixed-buffer-pools}

- **`ArenaPool`**: `ArenaPool.acquire()` trả về một `ArenaLease` mà `arena_mut()` mượn arena trong suốt thời gian sống của hợp đồng thuê. Khi hủy hợp đồng thuê, số byte đã dùng được đặt lại, thế hệ CBGR tăng tiến và arena được trả về danh sách rỗng (hoặc giải phóng các arena bùng phát vượt dung lượng).
- **`BufferPool`**: sở hữu một tấm byte cố định, khởi tạo bằng không (số lượng khe dương, mỗi khe ≥ 4096 byte) và cấp phát các hợp đồng thuê `BufferHandle` affine (`acquire()` trả về `Maybe.None` khi cạn kiệt; khi hủy sẽ trả lại khe). `handle.slot()` báo cáo độ lệch byte và độ dài, `handle.write_at(data)` sao chép vào khe, và `build_iovecs()` trả về các bộ mô tả theo thứ tự độ lệch tăng dần cho I/O bộ đệm cố định.

### 4. Cây giám sát làm kiến trúc gốc {#4-supervision-tree-as-the-root-architecture}

`core.runtime.supervisor` cung cấp các chiến lược OTP (`OneForOne`, `OneForAll`, `RestForOne`) với các định nghĩa `ChildSpec` định kiểu, tránh việc phải tự viết khôi phục hoảng loạn rời rạc quanh các vòng lặp worker (`JoinError.Panicked`).

### 5. Kết nối giới hạn hủy bỏ và hạn chót trong phạm vi nursery {#5-nursery-scoped-connections}

Các kết nối được chấp nhận chạy trong các tác vụ riêng theo từng kết nối được sinh ra và dùng chung `CancellationToken` cùng cờ xả tải của listener trên mọi hạn chót đọc, trong khi `TimeoutLayer` theo từng yêu cầu (`core.net.weft.timeout`) thực thi các handler bên trong một phạm vi `core.async.nursery` để hạn chót yêu cầu ngắt các tác vụ con một cách gọn gàng.

## Mục tiêu hiệu năng {#performance-targets}

| Khối lượng công việc | Mục tiêu |
| --- | --- |
| RPS văn bản thuần (1 lõi, 1 kết nối) | >= 180k RPS |
| RPS văn bản thuần (56 lõi, 5000 kết nối) | >= 20 M RPS |
| Độ trễ TCP Echo p50 / p99 | <= 20 µs / <= 80 µs |
| Bắt tay TLS 1.3 (lạnh) | <= 2.5 ms |
| Tiếp tục TLS 1.3 (0-RTT) | <= 500 µs |
| Ghép kênh HTTP/2 (1000 luồng) | >= 1.5 M req/s |
| Phân tán WebSocket (100k thuê bao, 1 msg/giây) | <= 50 ms p99 đầu-cuối |
| Bộ nhớ mỗi kết nối nhàn rỗi | <= 8 KB |
| Khởi động lại êm ái dưới tải 1M req/s | 0 gói bị rơi |

## Trạng thái tuân thủ {#conformance-status}

Bộ kiểm thử gộp của Weft cùng 11 bộ kiểm thử theo từng mô-đun con được theo dõi trong [core-tests/net/weft](https://github.com/verum-lang/verum/tree/main/core-tests/net/weft) (**partial** — kiểm thử tuân thủ trên trình thông dịch vượt qua trên cả bộ kiểm thử gộp lẫn các bộ kiểm thử mô-đun con; việc phục vụ mã gốc đầu-cuối và tính tương đương AOT cần xác thực riêng biệt). Xem [hướng dẫn kiểm chứng mạng](/vi/docs/verification/networking) để biết các giới hạn theo từng backend và từng giao thức.

## Ghi chú mạng trình thông dịch Tầng 0 {#tier-0-interpreter-networking-note}

Trình thông dịch phơi bày các hàm nội tại `__tcp_*_raw` và `__udp_*_raw` được nâng đỡ bởi các socket hệ điều hành trong một sổ đăng ký fd tổng hợp cho các script Tầng 0 đơn giản. Toàn bộ ngăn xếp Weft thông qua `core.net.tcp` và động cơ I/O bất đồng bộ nhắm tới biên dịch AOT; giả lập syscall Tầng 0 (`accept4`/`read`/`write` qua `syscall_raw`) hiện chưa khả dụng.

## Xem thêm {#see-also}

- [Service / Layer / ServiceBuilder](./service)
- [Handler & trình trích xuất FromRequest](./handler)
- [Router](./router)
- [Xác thực tham số đường dẫn](./refined_routes)
- [Áp lực ngược & xả tải](./backpressure)
- [`core.net.proxy`](/vi/docs/stdlib/proxy)
- [`core.net.quic`](/vi/docs/stdlib/net/quic/), [`core.net.tls13`](/vi/docs/stdlib/net/tls/), [`core.net.http2`](/vi/docs/stdlib/http2), [`core.net.http3`](/vi/docs/stdlib/net/http3/)
