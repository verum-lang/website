---
title: "Máy chủ HTTP"
description: "Xây dựng máy chủ HTTP định kiểu với định tuyến Weft, tiêm phụ thuộc qua ngữ cảnh, trích xuất JSON, tắt máy êm ái, áp lực ngược, middleware và TLS."
locale: "vi"
canonicalId: "cookbook/http-server"
canonicalSha256: "ddc87f8dd81d3ebf"
slug: "/vi/docs/cookbook/http-server"
---

# Máy chủ HTTP {#http-server}

Xây dựng máy chủ HTTP định kiểu với Weft (`core.net.weft`): định tuyến cây cơ số
(radix-tree), tiêm phụ thuộc qua ngữ cảnh, trích xuất và phản hồi JSON, tắt máy
êm ái, áp lực ngược (backpressure), các tầng middleware có thể kết hợp và kết
thúc TLS. Xem [`stdlib/net`](/vi/docs/stdlib/net) và
[`core.net.weft`](/vi/docs/stdlib/net/weft/overview).

:::caution{title="Mức độ bao phủ backend"}

Cờ rút cạn nguyên tử dùng chung (shared atomic drain flag) đã được kiểm tra ở
phía trình thông dịch và phía nhận native. Điều này chưa chứng minh cho toàn bộ
vòng đời máy chủ. Việc xử lý yêu cầu, thời gian chờ, hủy bỏ và dọn dẹp tài
nguyên vẫn cần được kiểm tra qua backend đã chọn; phần dọn dẹp guard phía
native hiện chưa hoàn chỉnh. Xem [Listener](/vi/docs/stdlib/net/weft/listener)
và [mức độ bao phủ backend bất đồng bộ](/vi/docs/stdlib/async).

:::

## Bắt đầu nhanh {#quick-start}

Kiểm thử trực tiếp một hàm xử lý HTTP thuần trên `core.net.http.{Request, Response, StatusCode}`
mà không cần gắn kết cổng TCP thực:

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

## Ví dụ tối thiểu chạy được {#minimum-working-example}

`Router` và `WeftApp` của Weft làm chủ vòng lặp kết nối HTTP/1.1, phân tích
yêu cầu, hạn chót header/body và giới hạn đồng thời. Các bộ xử lý triển khai
`Handler` (hoặc bọc một bao đóng bằng `ClosureHandler.new`), nhận một
`WeftRequest` và trả về `Result<Response, WeftError>`:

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

Khi bạn cần một vòng lặp chấp nhận TCP thô tùy chỉnh thay vì `WeftApp`, lưu ý
rằng `TcpListener.bind` là **đồng bộ** (`public fn bind<A: ToSocketAddrs>(addr: A) -> Result<TcpListener, IoError>`),
trong khi `listener.accept_async().await` là bất đồng bộ:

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

Khối `nursery` bao bọc vòng lặp chấp nhận để mọi tác vụ kết nối được sinh ra
đều hoàn tất trước khi `raw_accept_loop` trả về. Xem
[cookbook/nursery](/vi/docs/cookbook/nursery).

## Định tuyến {#routing}

Sử dụng `core.net.weft.router.Router` cho các đường dẫn tĩnh, tham số đường dẫn
định kiểu (`:id`), ký tự đại diện ở cuối (`*rest`), bộ định tuyến con lồng nhau
(`.nest`) và đường dẫn dự phòng (`.fallback`). `WeftRequest` phơi bày các trường
công khai (`method`, `path`, `raw_query`, `headers`, `body`, `path_params`,
`peer_addr`) và các bộ truy cập (`path_param`, `path_param_int`, `query_param`,
`header`, `body_bytes`, `body_text`):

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

Khi dùng `Router.get("/users/:id", handler)`, bộ định tuyến tự động điền vào
`req.path_params`, nhờ đó các bộ xử lý có thể đọc trực tiếp số nguyên đã phân
tích qua `req.path_param_int(&"id")` hoặc `core.net.weft.handler.path_int(&mut req, &"id")`.

## Phản hồi JSON với literal có thẻ {#json-responses-with-tagged-literals}

Ngữ cảnh `Database` chuẩn cung cấp một bề mặt SQL tối giản (`query`,
`execute`, `begin`, `commit`, `rollback`, `is_connected`). `Database.query`
trả về `Result<QueryResult, Text>`, trong đó các hàng dữ liệu nằm ở
`result.rows`:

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

`json#"""..."""` nội suy `${...}` với cơ chế ghép nối chống chèn mã độc
(injection-safe splicing) — trình xác thực JSON phân biệt vị trí giá trị với
vị trí khóa. Xem [language/tagged-literals](/vi/docs/language/tagged-literals#interpolation-expr-inside-tagged-literals).

## Phân tích yêu cầu {#request-parsing}

### Tham số truy vấn {#query-parameters}

`WeftRequest.query_param(&name)` trả về `Maybe<Text>` đã được giải mã phần
trăm (percent-decoding). Vì `Text.parse_int()` trả về `Result<Int, ParseError>`,
hãy chuyển nó sang `Maybe<Int>` bằng `.ok()` bên trong `.and_then(...)`:

```verum
let filter = req.query_param(&"filter").unwrap_or("all");
let limit: Int = req.query_param(&"limit")
    .and_then(|s| s.parse_int().ok())
    .unwrap_or(100);
```

### Phần thân JSON {#json-body}

Một `WeftRequest` giữ trực tiếp phần thân đã đệm (`req.body_bytes()` /
`req.body_text()`). Bạn có thể phân tích các byte thô thành `JsonValue` bằng
`core.encoding.json.decode_bytes` sau khi kiểm tra giới hạn kích thước, hoặc
dùng trình trích xuất năm cổng `Json<T>` của Weft
(`core.net.weft.json_extractor.extract_json`) kiểm tra `Content-Type` (`415`),
kích thước thân (`413`), tính hợp lệ UTF-8 (`400`), cú pháp JSON (`400`), và
`JsonDeserialize<T>` / tinh chỉnh (`422`):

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

Khi dùng trình trích xuất định kiểu của Weft, hãy triển khai `JsonDeserialize<T>`
cho kiểu payload của bạn và gọi
`extract_json<CreateUserRequest>(&req, JsonExtractorConfig.default().with_max_body_bytes(64 * 1024))`
— mọi `JsonExtractError` đều chuyển đổi trực tiếp thành phản hồi HTTP qua
`.into_response()`.

:::note{title="Bộ dựng phản hồi và hàm trợ giúp header"}

`core.net.http.Response` ẩn các trường riêng tư sau các bộ truy cập
(`status_code()`, `http_version()`, `headers()`, `body_bytes()`, `body_text()`,
`into_body()`) và cung cấp các bộ dựng chuỗi: `Response.new(StatusCode.ok())`,
`.status(code)`, `.header(name, value)`, `.with_headers(headers)`, và
`.body(bytes)`.

Các hàm tạo `StatusCode` có tên gồm `ok()`, `created()`, `no_content()`,
`bad_request()`, `unauthorized()`, `forbidden()`, `not_found()`, và
`internal_server_error()`; các mã tùy ý sử dụng `StatusCode.new(code)`.

Để viết phản hồi gọn nhẹ, `core.net.weft.response_ext` xuất các hàm tự do:
`resp_status`, `resp_ok`, `resp_text`, `resp_json`, `resp_not_found`,
`resp_bad_request`, `resp_internal_error`, `resp_with_header`,
`resp_with_body_text`, và `resp_with_body_bytes`. `resp_json(body: Text)` đặt
`content-type: application/json` và `content-length` cho một chuỗi JSON đã tuần
tự hóa sẵn (ví dụ từ `json.stringify(&value)` hoặc một literal `json#"""..."""`).

:::

### Đọc header {#header-reading}

`Headers.get(&self, name: &Text)` thực hiện tra cứu không phân biệt hoa thường
và nhận `&Text`. Dùng `req.header(&name)` hoặc `req.headers.get(&name)`:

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

## Tắt máy êm ái {#graceful-shutdown}

Trên Linux và macOS, một máy chủ có thể chờ `SIGINT` hoặc `SIGTERM` trong khi
vòng lặp chấp nhận kết nối đang chạy. Hãy chọn tường minh hai tín hiệu này nếu
`SIGHUP` vẫn mang ý nghĩa "nạp lại cấu hình":

```verum
mount core.signal.{wait_for, SignalStreamError};
mount core.sys.signal.Signal;

async fn server_stop_signal() -> Result<Signal, SignalStreamError> {
    let watched = [Signal.Int, Signal.Term];
    wait_for(&watched).await
}
```

Chạy `server_stop_signal()` song song với vòng lặp chấp nhận kết nối. Với
`Server<H>` của Weft, gọi `server.begin_drain()` để ngừng chấp nhận và gắn
`Connection: close` vào các kết nối keep-alive, hoặc `server.shutdown()` để
rút cạn và hủy `CancellationToken` dùng chung. Với vòng lặp TCP tùy chỉnh, hãy
ghép `core.net.shutdown.GracefulShutdown` (`shutdown.initiate()`, các guard
`shutdown.track()` theo từng kết nối, và `shutdown.wait_drained(timeout).await`)
với future tín hiệu. Xem [tài liệu tham chiếu đăng ký tín hiệu](../stdlib/signal.md).

## Áp lực ngược {#backpressure}

Trong Weft, `ListenerConfig` cưỡng chế cả giới hạn đồng thời toàn cục
(`with_max_connections`, mặc định `10_000`) và mức trần theo từng IP ngang hàng
(`with_per_ip_max`, mặc định `100`), trong khi `ConcurrencyLimitLayer`
(`core.net.weft.backpressure`) giới hạn các lời gọi bộ xử lý đang thực thi với
cơ chế xả tải nhanh `503 Service Unavailable`.

Trong vòng lặp chấp nhận bất đồng bộ tùy chỉnh, dùng
`core.async.semaphore.AsyncSemaphore` (bản bất đồng bộ tương ứng với
`core.sync.semaphore.Semaphore` chặn luồng). `AsyncSemaphore.acquire().await`
trả về `Result<SemaphorePermit, SemaphoreError>`:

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

Với 1.000 giấy phép, kết nối thứ 1.001 sẽ đợi trong hàng đợi lắng nghe TCP cho
đến khi một tác vụ đang chạy kết thúc và thả `SemaphorePermit` của nó.

## Middleware {#middleware}

Weft biểu diễn middleware dưới dạng các bộ biến đổi `Layer<Inner>` có thể ghép
nối với `ServiceBuilder` (`core.net.weft.service`). Mỗi `Layer` bọc một
`Handler` bên trong và trả về một `Handler` mới:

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

Đối với chuỗi middleware kiểu continuation, `core.net.weft.handler` còn định
nghĩa giao thức `Middleware` (`async fn call(&self, req: WeftRequest, next: Next) -> Response`)
và continuation tuyến tính (affine) `Next` (`Next.new(...)`,
`Next.from_handler(handler)`, `next.call(req).await`). Khi ghi nhật ký phản hồi
bên trong middleware tùy chỉnh, hãy đọc mã trạng thái qua `resp.status_code().code()`.

## TLS {#tls}

Cấu hình TLS cho máy chủ với `TlsConfig.server()` (`core.net.tls`), nạp thông
tin xác thực PEM bằng `core.io.file.read_to_string_async` (hoặc đồng bộ
`core.io.file.read_to_string` / `core.io.fs.read_to_string`) và phân tích chúng
với `Certificate.from_pem` và `PrivateKey.from_pem`:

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

Truyền `tls_config` trực tiếp vào `server.serve_tls(tls_config).await?` của
Weft để phục vụ HTTPS trên bộ lắng nghe chuẩn của Weft, hoặc gọi
`acceptor.accept(stream).await?` trong vòng lặp chấp nhận tùy chỉnh để thu được
một `TlsStream`.

## Kiểm thử {#tests}

Khởi tạo trực tiếp các giá trị `WeftRequest` trong bài kiểm thử, tiêm các ngữ
cảnh giả lập bằng `provide` và kiểm tra phản hồi qua các bộ truy cập công khai
(`status_code().code()` và `body_bytes()`):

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

## Danh sách kiểm tra môi trường sản xuất {#production-checklist}

| Mối quan tâm | Việc cần làm |
| --- | --- |
| **Áp lực ngược** | `WeftApp.with_max_connections(...)` + `ListenerConfig.with_per_ip_max(...)` + `ConcurrencyLimitLayer`, hoặc `AsyncSemaphore.new(max)` trên các vòng lặp tùy chỉnh. |
| **Giới hạn đọc** | `ConnectionConfig.max_request_size`, `JsonExtractorConfig.with_max_body_bytes(...)`, hoặc kiểm tra tường minh `req.body_bytes().len()`. |
| **Thời gian chờ** | `ConnectionConfig` (`header_deadline_ms`, `body_deadline_ms`, `idle_deadline_ms`), `TimeoutLayer`, và `core.async.timeout(...)` bọc quanh I/O thượng nguồn. |
| **Tắt máy êm ái** | Bắt `Signal.Int` / `Signal.Term` → `server.shutdown()` (hoặc `GracefulShutdown.shutdown(timeout)`). |
| **TLS** | `server.serve_tls(TlsConfig.server()...)` hoặc `TlsAcceptor.from_config(...)`. |
| **Số liệu đo đạc** | Bọc bộ định tuyến bằng `MetricsLayer` (`WeftMetricsRegistry.render_prometheus()`) hoặc ghi nhận tùy chỉnh `Metrics.histogram(...)` / `Metrics.increment(...)`. |
| **Truy vết & nhật ký** | `TracingLayer.named("...")` để lan truyền W3C `traceparent` và `Logger.info(f"...")` cho nhật ký có cấu trúc. |
| **Xác thực** | `Layer<H>` tùy chỉnh hoặc `SpiffeAuthLayer` trước khi định tuyến. |
| **Giới hạn tốc độ** | `RateLimitLayer` (`core.net.weft.backpressure`) hoặc `KeyedRateLimiter` trong [cookbook/resilience](/vi/docs/cookbook/resilience). |

## Xem thêm {#see-also}

- **[`stdlib/net`](/vi/docs/stdlib/net)** — `Request`, `Response`, `TcpStream`, `TlsAcceptor`, `TlsStream`.
- **[`core.net.weft`](/vi/docs/stdlib/net/weft/overview)** — `Router`, `WeftApp`, `ServiceBuilder` và các tầng dựng sẵn.
- **[Máy chủ HTTP/3](/vi/docs/cookbook/h3-server)** — phục vụ ứng dụng Weft qua QUIC và HTTP/3.
- **[Nursery](/vi/docs/cookbook/nursery)** — tắt máy có cấu trúc.
- **[Khả năng phục hồi (Resilience)](/vi/docs/cookbook/resilience)** — thử lại, cầu dao ngắt mạch, giới hạn tốc độ theo khóa.
- **[TCP](/vi/docs/cookbook/tcp)** — tầng socket bên dưới.
- **[Literal có thẻ (Tagged Literals)](/vi/docs/language/tagged-literals)** — `json#`, `url#`, `d#`.
- **[Máy khách HTTP](/vi/docs/cookbook/http-client)** — phía máy khách tương ứng.
- **[tutorials/http-service](/vi/docs/tutorials/http-service)** — hướng dẫn từng bước xây dựng một dịch vụ thực tế.
