---
sidebar_position: 1
title: "Weft — khung máy chủ có thể kiểm chứng"
description: "Service / Layer / Handler / Router, tầng truyền tải, định tuyến theo kiểu tinh chỉnh, tích hợp bộ giám sát, mô phỏng tất định, bộ lọc WASM, định danh SPIFFE. Khung máy chủ Verum."
locale: "vi"
canonicalId: "stdlib/net/weft/overview"
canonicalSha256: "1b631d6780e2e25e"
slug: "/vi/docs/stdlib/net/weft/overview"
---

# `core.net.weft` {#core-net-weft}

Weft (lấy từ *weft* của người thợ dệt — sợi ngang đan các sợi dọc thành
tấm vải) là khung máy chủ của Verum. Nó kết hợp các lớp dịch vụ có thể lắp ghép
và định tuyến với các tuyến đường dẫn theo kiểu tinh chỉnh, kiểm tra thuộc tính tính toán trên
middleware, máy trạng thái giao thức định kiểu phụ thuộc, giám sát theo phong cách OTP,
và các nursery kết nối đồng thời có cấu trúc.

:::caution{title="Phạm vi bao phủ của listener và tắt máy"}

Các cơ chế kiểm soát chuyên biệt của trình thông dịch và mã gốc bảo toàn giá trị đã lưu thông qua
`Shared<AtomicBool>` và `Shared<AtomicInt>`. Các kiểm tra nguyên tử này không
chứng minh được một vòng đời listener, hủy bỏ hay tắt máy hoàn chỉnh.

Các cơ chế kiểm soát HTTP của trình thông dịch bao phủ phản hồi nhị phân, hạn chót tiêu đề và
việc hủy trước khi đọc. Thời gian sống của guard mutex vẫn chưa hoàn chỉnh, và
việc lan truyền hủy bỏ ở mã gốc cùng việc phục vụ đầu-cuối (end-to-end) đòi hỏi xác thực
riêng biệt. Hãy coi các API bên dưới như các hợp đồng chịu các giới hạn đó; xem
[phạm vi bao phủ backend bất đồng bộ](/vi/docs/stdlib/async#backend-coverage) và
[thời gian sống của guard](/vi/docs/language/async-concurrency#mutex-rwlock).
:::

Trang này là tài liệu tra cứu điều hướng của khung. Mỗi mục
ánh xạ một nhóm tính năng tới mô-đun `core/net/weft/*.vr` triển khai nó.

## Kim tự tháp kiến trúc {#architectural-pyramid}

```
+-------------------------------------------------------------+
| L6  ỨNG DỤNG          mã người dùng: handler, DI, nghiệp vụ |
+-------------------------------------------------------------+
| L5  HANDLER / EXTRACT async fn(...) using [...] + extractors|
+-------------------------------------------------------------+
| L4  SERVICE           Service<Req, Resp> + Layer            |
+-------------------------------------------------------------+
| L3  GIAO THỨC         HTTP/1.1 / HTTP/2 / HTTP/3 / WS / RPC |
+-------------------------------------------------------------+
| L2  KẾT NỐI           nursery bao bọc Transport + FSM       |
+-------------------------------------------------------------+
| L1  TRUYỀN TẢI        TcpStream / TlsStream / QuicStream    |
+-------------------------------------------------------------+
| L0  REACTOR           IoEngine: io_uring / kqueue / IOCP    |
+-------------------------------------------------------------+
| S   GIÁM SÁT          cây giám sát bao bọc L0..L5           |
+-------------------------------------------------------------+
```

Tầng `S` không phải là một lớp xếp chồng khác mà là một trục trực giao: bất kỳ nút nào
từ L0 (reactor) đến L6 (nghiệp vụ) đều có thể là một tiến trình con được giám sát trong một
cây OTP. Cây này được mô tả theo lối khai báo trong `fn main()` gốc
và được xác thực bằng kiểu tại thời điểm biên dịch.

## Bản đồ mô-đun {#module-map}

| Mô-đun | Tệp | Mục đích |
|---|---|---|
| `service` | `core/net/weft/service.vr` | `Service<Req,Resp>` + `Layer<Inner>` + `ServiceBuilder<S>` + lớp `Identity`. |
| `error` | `core/net/weft/error.vr` | Giao thức `IntoResponse`, hệ thống phân loại `WeftError`, `WeftErrorCategory`, `ExtractRejection`. |
| `response_ext` | `core/net/weft/response_ext.vr` | Các hàm tự do tạo phản hồi: `resp_status`, `resp_ok`, `resp_text`, `resp_json`, `resp_not_found`, `resp_bad_request`, `resp_internal_error`, `resp_with_header`, `resp_with_body_text`, `resp_with_body_bytes`. |
| `handler` | `core/net/weft/handler.vr` | `WeftRequest`, giao thức `Handler`, các trình trích xuất (`PathParam<T>`, `QueryParam<T>`, `BodyBytes`, `BodyText`), `ClosureHandler`. |
| `json_extractor` | `core/net/weft/json_extractor.vr` | Trình trích xuất `Json<T>` với năm cổng kiểm tra (content-type / giới hạn kích thước / UTF-8 / phân tích cú pháp / hiện thực hóa) cộng với giao thức `JsonDeserialize<T>`. |
| `router` | `core/net/weft/router.vr` | Bộ định tuyến cây radix: `route()`, `get()`, `post()`, `put()`, `delete()`, `patch()`, `nest()`, `fallback()`. |
| `transport` | `core/net/weft/transport.vr` | Giao thức song công theo byte `WeftTransport`, `WeftReadError`, `WeftReadFuture<T>`, `read_until`, và bản triển khai bao phủ cho `TcpStream`. |
| `connection` | `core/net/weft/connection.vr` | Đường ống HTTP/1.1 theo từng kết nối (keep-alive, đầu vào phân đoạn chunked, hạn chót, xả kết nối, `serve_http1`). |
| `listener` | `core/net/weft/listener.vr` | `Server<H>` cùng vòng lặp chấp nhận kết nối, giao thức `ConnectionRunner`, `PlainHttp1Runner`, `SO_REUSEPORT`, tắt máy hai pha. |
| `io_uring_accept` | `core/net/weft/io_uring_accept.vr` | `IoUringAcceptConfig`, `IoUringAcceptStrategy`, `BlockingAcceptStrategy`, `MultiShotAcceptStrategy`, `select_accept_strategy`. |
| `app` | `core/net/weft/app.vr` | `WeftApp.new(handler).bind(addr)` cộng với `child_spec()` để tích hợp bộ giám sát. |
| `tls` | `core/net/weft/tls.vr` | `TlsTransport` + `TlsHttp1Runner` + `Server<H>.serve_tls(cfg)`, tái sử dụng `core.net.tls`. |
| `http2` | `core/net/weft/http2.vr` | `Http2Limits` (giá trị mặc định nghiêm ngặt chống Rapid-Reset), `Http2cRunner`, `Server.serve_h2c()`. |
| `http3` | `core/net/weft/http3.vr` | `WeftQuicConfig`, `Http3WeftServer<H>`, `emit_streaming_response`, giá trị mặc định TLS lai hậu lượng tử. |
| `h3` | `core/net/weft/h3.vr` | `WarpQuicConfig`, `WarpH3Server<H>`, `WarpRequestHandler<H>` — bộ thích ứng máy chủ HTTP/3 trên `core.net.h3.server`. |
| `h3_conversion` | `core/net/weft/h3_conversion.vr` | Các hàm trợ giúp chuyển đổi HTTP/3 độc lập tầng truyền tải (`h3_to_weft_request`, `weft_to_h3_response`, `error_to_h3_response`). |
| `h3_priority` | `core/net/weft/h3_priority.vr` | Mức ưu tiên mở rộng RFC 9218 — độ khẩn 0..7 + cờ tăng dần (`PrioritySlot`, `extract`, `header_is_valid`). |
| `zero_rtt_gate` | `core/net/weft/zero_rtt_gate.vr` | `ZeroRttGateLayer` áp dụng một chính sách lên các yêu cầu được đánh dấu là dữ liệu sớm (early data). Các yêu cầu bị từ chối nhận HTTP 425 theo mặc định. Các yêu cầu được chuyển tiếp giữ nguyên kiểu lỗi của handler bên trong. |
| `websocket` | `core/net/weft/websocket.vr` | Bắt tay đầy đủ RFC 6455, tái lắp ghép CONT, tự động PONG, phản hồi Close, `WsServer<H>`. |
| `rpc` | `core/net/weft/rpc.vr` | Connect-RPC (tương thích dây truyền với gRPC) — 17 mã trạng thái cộng ánh xạ HTTP cộng `rpc_unary()`. |
| `arena_pool` | `core/net/weft/arena_pool.vr` | Thuê arena theo từng yêu cầu với đặt lại khi thả theo RAII; vô hiệu hóa theo thế hệ O(1) được hỗ trợ bởi CBGR. |
| `bufpool` | `core/net/weft/bufpool.vr` | Bể bộ đệm byte khe cố định (`BufferPool`, `BufferHandle` affine) hỗ trợ `register_with_iouring` / `unregister_iouring` trên Linux và các khe bể thông thường trên các mục tiêu khác. |
| `backpressure` | `core/net/weft/backpressure.vr` | `ConcurrencyLimitLayer`, `RateLimitLayer`, `LoadShedLayer`, `CoDelLayer` (chấp nhận theo thời gian lưu trú), `WfqLayer` công bằng theo đối tượng thuê (tenant). |
| `adaptive` | `core/net/weft/adaptive.vr` | `AdaptiveConcurrencyLayer` — bản chuyển thể thuật toán Vegas. |
| `timeout` | `core/net/weft/timeout.vr` | `TimeoutLayer.ms(N)` lan truyền hạn chót theo từng yêu cầu. |
| `tracing` | `core/net/weft/tracing.vr` | Lan truyền W3C Trace Context, `TracingLayer`. |
| `metrics` | `core/net/weft/metrics.vr` | Sổ đăng ký định dạng văn bản Prometheus, các chỉ số chuẩn RPS / biểu đồ tần suất độ trễ / số kết nối. |
| `metrics_otlp` | `core/net/weft/metrics_otlp.vr` | Trình xuất đẩy OTLP/gRPC + OTLP/HTTP+JSON, móc lấy mẫu dựa trên phần đuôi (tail-based sampling), gắn exemplar. |
| `health` | `core/net/weft/health.vr` | Trạng thái sống (liveness), các kiểm tra sẵn sàng (readiness) đã đăng ký và token tắt máy. |
| `refined_routes` | `core/net/weft/refined_routes.vr` | `PathRefinement<T>` cùng các hàm khởi tạo (`int_between`, `text_one_of`, `slug`) và các trình trích xuất (`refined_path_int`, `refined_path_text`). |
| `spiffe` | `core/net/weft/spiffe.vr` | `Principal`, `SpiffeAuthLayer<P>` (JWT / mTLS), `TrustBundleProvider`. |
| `dst` | `core/net/weft/dst.vr` | Các hàm gốc Kiểm thử Mô phỏng Tất định — `TestClock`, `SeededRng`, `SimNetworkConfig`, `TaskSchedule`, `WeftSimulator`. |
| `wasm_filter` | `core/net/weft/wasm_filter.vr` | `WasmFilter.load_from_bytes` kiểm tra độ dài tiêu đề tối thiểu và chuỗi magic Wasm. Lớp này đếm số lần gọi và chuyển tiếp từng yêu cầu tới handler bên trong, bảo toàn kiểu lỗi của nó. Việc thực thi mô-đun và áp đặt giới hạn tài nguyên chưa khả dụng. |

**Tổng cộng:** 33 mô-đun con của weft được tái xuất khẩu bởi `core/net/weft/mod.vr`, cộng với `core/net/proxy/` — bộ công cụ reverse-proxy tầng L7 (xem bên dưới).

## Trạng thái sống và sẵn sàng {#liveness-and-readiness}

`health_handlers(readiness)` tạo một handler kiểm tra sống (liveness) và một handler kiểm tra sẵn sàng (readiness). Liveness trả về HTTP 200 với `ok`. Readiness trả về 200 khi tất cả các kiểm tra đã đăng ký đều thành công và mọi token hủy được ràng buộc đều đang hoạt động. Nó trả về 503 khi một kiểm tra thất bại hoặc quá trình tắt máy bắt đầu.

Đăng ký một phụ thuộc bằng `readiness.add(check)`. Kiểm tra triển khai `ReadinessCheck`, với `is_ready()` cho trạng thái hiện tại và `name()` cho chẩn đoán. Một phản hồi readiness lấy mẫu mỗi kiểm tra một lần. Phần thân văn bản của nó liệt kê tên và kết quả của từng kiểm tra theo thứ tự đăng ký. Một kiểm tra được thêm trong khi đang thăm dò sẽ tham gia vào lần thăm dò tiếp theo. Sổ đăng ký nhả mutex của nó trước khi gọi các kiểm tra, vì vậy một kiểm tra ứng dụng đang bị tạm dừng có thể tồn tại song song với các lượt đăng ký mới.

`clone_handle()` dùng chung danh sách đăng ký và trạng thái tắt máy. `bind_to_shutdown(&token)` bắt đầu theo dõi token đó ngay lập tức, kể cả khi nó đã bị hủy trước đó. Một phản hồi đang xả kết nối (draining) bắt đầu bằng `draining=true`. Một bản triển khai đã đăng ký phải tự sở hữu dữ liệu nó cần sau khi hàm đăng ký trả về.

## `core.net.proxy` — bộ công cụ reverse-proxy tầng L7 {#core-net-proxy-l7-reverse-proxy-kit}

| Tệp | Mục đích |
|---|---|
| `core/net/proxy/upstream_pool.vr` | Bể tái sử dụng kết nối có chính sách loại bỏ (retire). |
| `core/net/proxy/health_check.vr` | Thăm dò chủ động và thụ động thông qua `HEAD /healthz`. |
| `core/net/proxy/loadbalancer.vr` | Round-robin / Ngẫu nhiên / Ít kết nối nhất có trọng số (Weighted Least-Conn). |
| `core/net/proxy/circuit_breaker.vr` | Bộ ngắt mạch ba trạng thái kiểu Hystrix. |
| `core/net/proxy/retry.vr` | Thử lại có giới hạn kèm ngân sách thử lại. |
| `core/net/proxy/rate_limit.vr` | Xô token nhận biết đối tượng thuê (tenant-aware token bucket). |

## Hello world trong 20 dòng {#hello-world-in-20-lines}

```verum
@runtime(work_stealing)
mount core.net.weft.{Router, Method, WeftApp, WeftRequest, resp_ok, resp_text};
mount core.net.http.{Response, StatusCode};

async fn hello(_req: WeftRequest) -> Response {
    // `resp_ok()` và `resp_text(...)` nằm trong `core.net.weft.response_ext`
    // và bọc `Response.new(StatusCode.ok())`.
    resp_ok()
}

// Tham số đường dẫn được đọc từ `WeftRequest` (`path_param`, `path_param_int`,
// `query_param`) hoặc qua các trình trích xuất trợ giúp trong `core.net.weft.handler`
// (`path_text`, `path_int`).
async fn echo_name(req: WeftRequest) -> Response {
    match req.path_param(&"name") {
        Maybe.Some(name) => resp_text(f"Hello, {name}!"),
        Maybe.None       => resp_text("no name"),
    }
}

async fn main() {
    let app = Router.new()
        .route("/", Method.Get, hello)
        .route("/hello/:name", Method.Get, echo_name);

    // `bind` trả về `Result<Server<H>, Text>` — mở gói trước khi gọi `serve`.
    let outcome = match WeftApp.new(app).bind("0.0.0.0:8080") {
        Result.Ok(server) => server.serve().await,
        Result.Err(e)     => Result.Err(e),
    };
    if let Result.Err(e) = outcome {
        eprintln(&f"server stopped: {e}");
    }
}
```

:::note{title="Kiểu `Response` mà một handler weft trả về"}

`core/net/weft/mod.vr` tái xuất khẩu `core.net.http`:

```verum
public mount core.net.http.{Response, StatusCode, Method, Headers, Version};
```

Tạo phản hồi bằng các phương thức builder của `core.net.http.Response` —
`Response.new(status)`, `.status(code)`, `.body(bytes)`, `.header(name, value)`
với `StatusCode.ok()` — hoặc bằng các hàm tự do trong `core.net.weft.response_ext`
(`resp_ok()`, `resp_text(body)`, `resp_json(body)`, `resp_status(status)`,
`resp_with_header`, `resp_with_body_text`, `resp_with_body_bytes`). Bản thân `Response`
không có các hàm khởi tạo tĩnh `Response.ok(...)` hay `Response.text(...)`;
đừng nhầm lẫn nó với `H3Response.ok(body)` trong `core.net.h3.request`, vốn
là một kiểu phản hồi HTTP/3 tách biệt nhận `List<Byte>`.
:::

## REST API với DI, kiểm tra hợp lệ và xử lý lỗi {#rest-api-with-di-validation-errors}

```verum
@runtime(work_stealing)
mount core.net.weft.*;
mount core.runtime.{SupervisorHandle, ChildSpec};
// `SupervisorConfig` là kiểu tham số của `SupervisorHandle.root`;
// nạp nó từ `core.runtime.supervisor`.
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
            ApiError.NotFound      => resp_not_found(),
            // `resp_bad_request()` không nhận đối số; gắn phần thân qua
            // `resp_with_body_text`.
            ApiError.Validation(m) => resp_with_body_text(resp_bad_request(), m),
            _                      => resp_internal_error(),
        }
    }
}

async fn get_user(req: WeftRequest)
    -> Result<Json<User>, ApiError>
    using [Database]
{
    let raw_id = match req.path_param_int(&"id") {
        Maybe.Some(n) if n >= 1 => n,
        _ => return Result.Err(ApiError.Validation("id must be >= 1")),
    };
    let id: UserId = raw_id;
    let user = find_user(id)
        .map_err(|e| ApiError.Internal(f"{e}"))?;
    match user {
        Maybe.Some(u) => Result.Ok(Json { inner: u }),
        Maybe.None    => Result.Err(ApiError.NotFound),
    }
}

async fn main() using [Config] {
    // `layer` thuộc về `ServiceBuilder`, không thuộc `Router`: bộ định tuyến là
    // dịch vụ trong cùng và builder bọc lấy nó.
    let router = Router.new()
        .route("/users/:id", Method.Get, get_user);

    let app = ServiceBuilder.new(router)
        .layer(TracingLayer.new())
        .layer(TimeoutLayer.ms(5000))
        .layer(RateLimitLayer.new(1000, 100))     // rps, burst
        .layer(SpiffeAuthLayer.jwt(load_trust_bundles()))
        .build();

    // `SupervisorHandle` là handle bộ giám sát cụ thể (`root` cho
    // đỉnh cây, `new` cho cây con).
    let root = SupervisorHandle.root(SupervisorConfig.one_for_one("api"));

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
        || {
            let server = WeftApp.new(app).bind("0.0.0.0:8080")?;
            server.serve()
        },
        ChildSpec.permanent("http"),
    ).await?;

    root.shutdown().await
}
```

## Năm năng lực nổi bật {#five-distinguishing-capabilities}

Năm trụ cột kiến trúc sau đây kết hợp lại trong cùng một khung máy chủ:

### 1. Định tuyến theo kiểu tinh chỉnh {#1-refinement-typed-routes}

`core.net.weft.refined_routes` kết nối việc trích xuất phần bắt URL với các kiểu
tinh chỉnh của Verum thông qua `PathRefinement<T>`, các hàm khởi tạo
(`int_between`, `text_one_of`, `slug`), và các trình trích xuất có kiểm tra
(`refined_path_int`, `refined_path_text`):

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
    // Sau khi trích xuất, mã phía sau dựa vào `ValidApiVersion` và
    // `UserId` thỏa mãn các vị từ tinh chỉnh một cách tĩnh.
    serve_user(version, id).await
}
```

### 2. Middleware định kiểu hiệu ứng {#2-effect-typed-middleware}

Các thuộc tính tính toán (`Pure`, `IO`, `Async`, `Fallible`,
`Mutates`, `Spawns`, `FFI`) được trình biên dịch suy luận. `TracingLayer`
phải là `Pure` trong logic kết hợp của nó — việc âm thầm thực hiện một lời gọi CSDL
bên trong `wrap` sẽ rò rỉ vào tập thuộc tính tính toán và bị từ chối tại
thời điểm biên dịch.

### 3. Thuê arena theo yêu cầu {#3-request-arena-leases}

`ArenaPool.acquire()` trả về một `ArenaLease`. Các bản sao của bể dùng chung
cùng danh sách trống và các bộ đếm. Lượt thuê sở hữu arena của nó, và `arena_mut()`
mượn arena đó trong suốt thời gian sống của lượt thuê.

Khi thả một lượt thuê, không gian đã dùng của nó được đặt lại và thế hệ của nó được tăng lên. Nếu
danh sách trống còn chỗ, yêu cầu tiếp theo có thể tái sử dụng arena đó. Việc lấy thuê trong khi
danh sách đang rỗng sẽ tạo một arena mới và tăng `bursts_total()`.
Bể sẽ hủy các arena dư thừa khi các lượt thuê của chúng được trả về.

#### Thuê bộ đệm cố định {#fixed-buffer-leases}

`BufferPool` sở hữu một vùng cấp phát byte cố định, được khởi tạo bằng không. Số khe
đã cấu hình của nó phải là số dương, mỗi khe phải chứa ít nhất 4096 byte, và
tổng kích thước phải vừa trong `Int`. `acquire()` trả về `Maybe.None` một khi mọi khe
đều đã được cho thuê. Thả một handle sẽ làm cho khe của nó khả dụng trở lại.

Bể cấp phát một `BufferHandle` affine cho mỗi khe được cấp. Việc gán một
handle cho biến ràng buộc khác sẽ chuyển giao lượt thuê. Hãy mượn nó để kiểm tra khe
hoặc ghi vào đó. Khi chủ sở hữu của nó rời khỏi phạm vi, khe trở lại trạng thái khả dụng.

`BufferHandle.slot()` trả về độ lệch byte và độ dài trong vùng cấp phát.
`handle.write_at(data)` sao chép từ lát cắt đầu vào vào phần đầu của
khe và trả về số byte đã sao chép, tối đa bằng độ dài khe. Nó nhận
một tham chiếu dùng chung tới handle. Bên gọi có thể tái sử dụng hoặc thay đổi đầu vào
sau khi sao chép. `build_iovecs()` trả về một bộ mô tả cho mỗi khe theo thứ tự
độ lệch tăng dần. Hãy giữ cho bể còn sống trong khi các thao tác I/O dùng các bộ mô tả đó đang hoạt động.
Trên Linux, hãy hủy đăng ký các bộ đệm cố định khỏi cùng driver trước khi giải phóng
bể.

### 4. Cây giám sát làm kiến trúc gốc {#4-supervision-tree-as-the-root-architecture}

`core.runtime.supervisor` cung cấp đầy đủ các chiến lược OTP (OneForOne /
OneForAll / RestForOne) cùng API `ChildSpec` an toàn kiểu. Ngoài hệ sinh thái
BEAM, hầu hết các khung máy chủ đều dựa vào cơ chế phục hồi panic thủ công (chẳng hạn như
`JoinError::Panic` của Tokio trong Rust; biến thể tương ứng của Verum là
`JoinError.Panicked`).

### 5. Kết nối có phạm vi nursery {#5-nursery-scoped-connections}

Một kết nối là một `core.async.nursery`. Mọi tác vụ liên quan (đọc,
ghi, nhịp tim, ghép kênh theo từng luồng) đều là tác vụ con của nó. Cây
hủy bỏ ngăn các tác vụ tách rời sống lâu hơn kết nối ngay từ
cấu trúc thiết kế.

## Mục tiêu hiệu năng {#performance-targets}

| Khối lượng công việc | Mục tiêu |
|---|---|
| RPS văn bản thuần (1 nhân, 1 kết nối) | >= 180k RPS |
| RPS văn bản thuần (56 nhân, 5000 kết nối) | >= 20 M RPS |
| Độ trễ TCP Echo p50 / p99 | <= 20 us / <= 80 us |
| Bắt tay TLS 1.3 (lạnh) | <= 2.5 ms |
| Khôi phục phiên TLS 1.3 (0-RTT) | <= 500 us |
| Ghép kênh HTTP/2 (1000 luồng) | >= 1.5 M req/s |
| Phát tán WebSocket (100k thuê bao, 1 msg/sec) | <= 50 ms p99 đầu-cuối |
| Bộ nhớ cho mỗi kết nối nhàn rỗi | <= 8 KB |
| Khởi động lại êm dịu dưới tải 1M req/s | 0 yêu cầu bị rơi |

## Trạng thái tuân thủ {#conformance-status}

Phạm vi bao phủ được ghi nhận theo từng API và backend trong
[hướng dẫn kiểm chứng mạng](/vi/docs/verification/networking) và
[danh mục tuân thủ](https://github.com/verum-lang/verum/blob/main/core-tests/INVENTORY.md).
Các bộ kiểm thử giao thức Weft, QUIC, TLS và HTTP có các nhánh mở khác nhau; một tỷ lệ phần trăm đạt chung cho toàn khung
sẽ che lấp các khác biệt đó. Hãy áp dụng các giới hạn về listener
và tắt máy ở trên khi đánh giá các ví dụ trên trang này.

## Kết nối mạng trên trình thông dịch Tầng 0 {#tier-0-interpreter-networking}

Trình thông dịch triển khai `__tcp_*_raw` và `__udp_*_raw` bằng các socket hệ điều hành
được lưu trong sổ đăng ký fd tổng hợp cục bộ theo luồng. Một kịch bản có thể gắn kết
một cổng và phục vụ lưu lượng thông qua các hàm nội tại này:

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

Toàn bộ ngăn xếp Weft — thông qua `core/net/tcp.vr` cộng với lớp bất đồng bộ
io-engine — thực thi thông qua biên dịch AOT; việc giả lập lời gọi hệ thống Tầng 0
(`accept4`, `read`, `write` qua `syscall_raw`) hiện chưa khả dụng.

## Tài liệu liên quan {#related-documentation}

- [Service / Layer / ServiceBuilder](./service)
- [Handler & trình trích xuất FromRequest](./handler)
- [Router](./router)
- [`stdlib/net/quic/`](/vi/docs/stdlib/net/quic/)
- [`stdlib/net/tls/`](/vi/docs/stdlib/net/tls/)
- [`stdlib/net/http2/`](/vi/docs/stdlib/http2)
- [`stdlib/net/http3/`](/vi/docs/stdlib/net/http3/)
