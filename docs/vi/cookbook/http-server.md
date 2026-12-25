---
title: Máy chủ HTTP
description: Máy chủ HTTP định kiểu tối giản — định tuyến, tiêm phụ thuộc qua ngữ cảnh, tắt máy êm ái, middleware, TLS.
locale: "vi"
canonicalId: "cookbook/http-server"
canonicalSha256: "012f72b190edea47"
slug: "/vi/docs/cookbook/http-server"
---

# Máy chủ HTTP {#http-server}

Một máy chủ HTTP gọn nhẹ nhưng hoàn chỉnh: tuyến đường định kiểu, các phụ thuộc được tiêm qua ngữ cảnh, tắt máy êm ái, phản hồi JSON và các điểm móc cho middleware cùng TLS. Xây dựng trên nền [`stdlib/net`](/vi/docs/stdlib/net).

:::caution{title="Mức độ bao phủ backend"}

Cờ rút cạn nguyên tử dùng chung (shared atomic drain flag) đã được kiểm tra ở phía trình thông dịch và phía nhận native. Điều này chưa chứng minh cho toàn bộ vòng đời máy chủ. Việc xử lý yêu cầu, thời gian chờ, hủy bỏ và dọn dẹp tài nguyên vẫn cần được kiểm tra qua backend đã chọn; phần dọn dẹp guard phía native hiện chưa hoàn chỉnh. Xem [Listener](/vi/docs/stdlib/net/weft/listener) và [mức độ bao phủ backend bất đồng bộ](/vi/docs/stdlib/async).

:::


## Ví dụ tối thiểu chạy được {#minimum-working-example}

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
    // Hàm khởi tạo mã 500 là `internal_server_error`; hàm dựng phần thân
    // là `.body(..)`, không phải `.with_body(..)`.
    Response.new(StatusCode.internal_server_error())
        .body(f"error: {e}".into_bytes())
}
```

Khối `nursery` bọc vòng lặp chấp nhận kết nối để mọi trình xử lý được sinh ra đều hoàn tất trước khi `serve` trả về. Xem [cookbook/nursery](/vi/docs/cookbook/nursery).

## Định tuyến {#routing}

```verum
async fn route(req: Request) -> Result<Response, Error>
    using [Database]
{
    match (req.method, req.path) {
        // Các tuyến tĩnh. Các hàm dựng phản hồi là HÀM TỰ DO trong
        // `core/net/weft/response_ext.vr`, không phải phương thức trên `Response`.
        (Method.Get, "/health") =>
            Result.Ok(resp_text("OK\n")),

        (Method.Get, "/version") =>
            Result.Ok(resp_json(json.stringify(&version_value()))),

        // Các tuyến động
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

Đối với bất kỳ nhu cầu định tuyến nào vượt ngoài mức đơn giản, hãy sử dụng một thư viện định tuyến (ví dụ cog `http_router`) hỗ trợ tham số đường dẫn, middleware và tuyến regex.

## Phản hồi JSON bằng literal có thẻ {#json-responses-with-tagged-literals}

`find_user` là hàm trợ giúp của riêng bạn — ngữ cảnh `Database` được thiết kế hẹp một cách có chủ đích (`query`, `execute`, `begin`, `commit`, `rollback`, `is_connected`), và các truy vấn miền nghiệp vụ nằm ở tầng trên nó:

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

`json#"""..."""` nội suy `${…}` với cơ chế ghép an toàn chống tiêm mã (injection-safe) — trình xác thực JSON phân biệt được đâu là vị trí giá trị và đâu là vị trí khóa. Xem [language/tagged-literals](/vi/docs/language/tagged-literals#interpolation-expr-inside-tagged-literals).

## Phân tích cú pháp yêu cầu {#request-parsing}

### Tham số truy vấn {#query-parameters}

```verum
let filter = req.query_param(&"filter").unwrap_or("all");
let limit: Int = req.query_param(&"limit")
    .and_then(|s| s.parse_int())
    .unwrap_or(100);
```

### Thân JSON {#json-body}

```verum
mount core.net.weft.handler.{WeftRequest};
mount core.net.weft.response_ext.{resp_text, resp_json, resp_bad_request};
mount core.encoding.json;

async fn handle_create_user(req: WeftRequest) -> Result<Response, Error>
    using [Database]
{
    // Yêu cầu phía máy chủ mang phần thân dưới dạng một TRƯỜNG; không có
    // `read_body()` và cũng không có `read_body_limited(n)` — tự kiểm tra
    // độ dài của nó.
    let body = req.body_bytes();
    if body.len() > 1024 * 64 {
        return Result.Ok(resp_bad_request());
    }
    // `json.parse` nhận TEXT; điểm vào dạng byte là `json.decode_bytes`.
    // Cả hai đều trả về `JsonValue` — không có phép giải mã định kiểu một-lời-gọi
    // trên đường dẫn này, tương tự như không có phép mã hóa định kiểu một-lời-gọi
    // ở phía phản hồi, nên hãy tự đọc các trường bạn cần từ giá trị đó.
    let doc = json.decode_bytes(body)?;
    let payload = CreateUserRequest.from_json(&doc)?;   // hàm trợ giúp của bạn
    let user = create_user(&payload)?;      // hàm trợ giúp của bạn, qua Database.execute
    Result.Ok(resp_json(json.stringify(&user_to_json(&user))))
}
@derive(Deserialize)
type CreateUserRequest is {
    name:  Text { !self.is_empty() && self.len() <= 128 },
    email: EmailAddr,
};
```

:::note{title="Bốn tên trên trang này không có thật, và tên liên quan đến JSON sẽ thay đổi mã nguồn của bạn"}
Đã được hiệu đính, từng mục đều được đối chiếu với `core/`:

* **`Response.json(value)` không tồn tại, và không có cơ chế nào tự tuần tự hóa bản ghi giúp bạn.** `resp_json(body: Text)` nhận **văn bản** JSON đã được dựng sẵn — chỉ thiết lập kiểu nội dung, không làm gì thêm. Hãy dựng một `JsonValue` và gọi `json.stringify` cho nó (`core/encoding/json.vr`); không có quy trình khứ hồi `@derive(Serialize)` trên đường dẫn phản hồi. Đây là điểm hiệu đính nhiều khả năng làm thay đổi cách viết mã của bạn nhất.
* `Response.with_body(..)` không phải là phương thức. Các hàm dựng là các hàm tự do: `resp_status`, `resp_ok`, `resp_text`, `resp_json`, `resp_not_found`, `resp_bad_request`, `resp_internal_error`, `resp_with_header`, `resp_with_body_text`, `resp_with_body_bytes`.
* `.into_ok()` không tồn tại ở bất kỳ đâu. Hãy viết `Result.Ok(..)`.
* `req.read_body_limited(n)` không tồn tại; hãy đọc phần thân và tự kiểm tra độ dài của nó.

Các ví dụ sử dụng đúng chính tả API sau:

* **`req.uri` không tồn tại.** Một trình xử lý phía máy chủ nhận vào `WeftRequest`, với các trường là `method`, `path`, `raw_query`, `headers`, `body`, `path_params`, `peer_addr`. Vì vậy `req.uri.path()` chính là `req.path`, và `req.uri.query_param(..)` chính là `req.query_param(&..)` — một phương thức ngay trên chính đối tượng yêu cầu.
* **`req.read_body()` cũng không tồn tại.** Phần thân là một trường dữ liệu; `req.body_bytes()` và `req.body_text()` đọc nó.
* **`StatusCode.internal_error()` là `internal_server_error()`.** Các hàm khởi tạo có tên là `ok`, `created`, `no_content`, `bad_request`, `unauthorized`, `forbidden`, `not_found`, `internal_server_error`.
* **Các hàm dựng của `Response` là `.header(name, value)` và `.body(bytes)`** — tiền tố `with_` thuộc về các hàm tự do `resp_with_*`, vốn nhận phản hồi làm tham số đầu tiên.

`StatusCode.ok()`, `Method.Get`, `json.parse` và `@derive(Deserialize)` CÓ tồn tại và không thay đổi.
:::

:::danger{title="Tiêu đề THỨ HAI trên một phản hồi không tồn tại được qua Tầng 0"}
Đã kiểm tra, và ranh giới hoàn toàn chính xác — tiêu đề đầu tiên hoạt động bình thường:

```verum
Response.new(StatusCode.ok()).header("a", "1")              // ổn
Response.new(StatusCode.ok()).header("a", "1").header("b", "2")
// Null pointer dereference: op=opcode 0x63 at Headers.set (pc=24)
```

`Headers.set` xóa mọi mục đã có bằng `self.entries.retain(…)` trước khi đẩy vào, và `List.retain` trên một danh sách KHÔNG RỖNG bị lỗi ngay tại mã lệnh (opcode) đó — một kiểu bản ghi người dùng dài mười hai dòng có một trường `List` đủ để tái hiện lỗi này mà không cần tới kiểu nào trong thư viện chuẩn. Trên một danh sách rỗng, thân vòng lặp không bao giờ chạy, đó là lý do tiêu đề đầu tiên đi qua trót lọt.

Điều này kéo theo các hàm dựng tự do: `resp_with_header`, `resp_with_body_text` và `resp_with_body_bytes` đều đi qua `set`, và các hàm về thân phản hồi còn ghi thêm `content-length`, nên bản thân chúng đã là một lần ghi thứ hai. `Headers.append` (chỉ đẩy thêm vào) hoạt động bình thường, và việc đọc bằng `headers.get` / `get_all` cũng vậy.

Bản thân `Response.header` đã được sửa: trước đây nó từng gọi một hàm `Headers.insert` không tồn tại và hoảng loạn với danh sách ứng viên dạng map.
:::

Kiểu tinh chỉnh (refinement) trên `name` xác thực ngay tại thời điểm giải tuần tự hóa — các thân yêu cầu có tên rỗng hoặc quá dài sẽ bị từ chối trước khi đến được trình xử lý.

### Đọc tiêu đề {#header-reading}

```verum
let ua = req.headers.get("user-agent").unwrap_or("unknown");
let auth = req.headers.get("authorization")
    .and_then(|h| h.strip_prefix("Bearer "))
    .ok_or(Error.Unauthorized)?;
```

## Tắt máy êm ái (Graceful shutdown) {#graceful-shutdown}

Trên Linux và macOS, một máy chủ có thể chờ SIGINT hoặc SIGTERM trong khi vòng lặp chấp nhận kết nối đang chạy. Hãy chọn tường minh hai tín hiệu này nếu SIGHUP cần tiếp tục mang ý nghĩa “nạp lại cấu hình”.

```verum
mount core.signal.{wait_for, SignalStreamError};
mount core.sys.signal.Signal;

async fn server_stop_signal() -> Result<Signal, SignalStreamError> {
    let watched = [Signal.Int, Signal.Term];
    wait_for(&watched).await
}
```

Chạy `server_stop_signal()` song song với vòng lặp chấp nhận kết nối. Khi nhận `Ok(signal)`, hãy gọi `shutdown.initiate()` trên bộ điều khiển `GracefulShutdown` của máy chủ và ngừng chấp nhận kết nối mới. Xử lý `Err(error)` như một lỗi theo dõi tín hiệu. Giữ guard `shutdown.track()` của mỗi kết nối tồn tại cho đến khi trình xử lý của nó thoát ra, rồi chờ `shutdown.wait_drained(timeout)` trước khi trả về. Xem [tài liệu tham chiếu đăng ký tín hiệu](../stdlib/signal.md).

## Điều tiết ngược (Backpressure) {#backpressure}

Giới hạn số lượng kết nối đồng thời bằng `Semaphore`:

```verum
let sem = Semaphore.new(1000);

nursery {
    loop {
        let (stream, peer) = listener.accept_async().await?;
        let permit = sem.acquire().await;      // chặn khi đã đầy
        spawn async move {
            handle(stream, peer).await
                .unwrap_or_else(log_error);
            drop(permit);
        };
    }
}
```

Với 1000 khe, yêu cầu thứ 1001 sẽ xếp hàng trong hàng đợi TCP `SYN` cho tới khi semaphore giải phóng một giấy phép (permit).

## Middleware {#middleware}

Một mẫu chuỗi middleware đơn giản:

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

Kết hợp bằng cách gấp danh sách các middleware bao quanh một trình xử lý lõi:

```verum
let middlewares = List.from([with_logging, with_auth]);
let handler = middlewares.iter().rfold(
    route as Next,
    |inner, mw| Next.from(move |req| mw(req, inner.clone())),
);
```

Verum dùng `List<T>` (không phải `Vec<T>` của Rust) và khởi tạo danh sách thông qua `List.from([...])` hoặc các literal `[a, b, c]` — không bao giờ dùng macro `vec!`.

## TLS {#tls}

Không có `TlsListener` và không có `TlsConfig.new()`. Phía máy chủ dùng `TlsConfig.server()` cho cấu hình và `TlsAcceptor` cho socket, còn danh tính được đưa vào dưới dạng các giá trị đã phân tích thay vì đường dẫn:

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

`with_cert_file` / `with_key_file` / `with_alpn_protocols` không tồn tại; tên thật là `with_identity` và `with_alpn`, và cấu hình còn cung cấp `with_min_version` / `with_max_version` / `with_verify_mode`.

Phần còn lại của vòng lặp hoàn toàn giống nhau — `acceptor.accept(stream)` trả về một `TlsStream` triển khai cùng giao diện đọc/ghi.

## Kiểm thử {#tests}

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

## Danh sách kiểm tra cho môi trường sản xuất {#production-checklist}

| Mối quan tâm | Cách thực hiện |
|---|---|
| **Điều tiết ngược (Backpressure)** | `Semaphore.new(max_connections)`. |
| **Giới hạn đọc** | Kiểm tra `req.body_bytes().len()` trong trình xử lý — không có `read_body_limited`. |
| **Thời gian chờ** | Bọc `timeout(30.secs(), req.parse())` quanh I/O. |
| **Tắt máy êm ái** | SIGINT → ngừng chấp nhận → rút cạn nursery. |
| **TLS** | `TlsAcceptor.from_config(TlsConfig.server()…)`. |
| **CORS** | Middleware thiết lập các tiêu đề `Access-Control-*`. |
| **Số liệu đo đạc** | Bọc mọi trình xử lý; phát `Metrics.observe(...)`. |
| **Ghi nhật ký** | Có cấu trúc — `Logger.info(f"...")` kèm mã yêu cầu. |
| **Xác thực** | Middleware — kiểm tra trước khi định tuyến. |
| **Giới hạn tần suất** | `RateLimiter` trong [cookbook/resilience](/vi/docs/cookbook/resilience). |

## Xem thêm {#see-also}

- **[`stdlib/net`](/vi/docs/stdlib/net)** — `Request`, `Response`, `TcpStream`, `TlsAcceptor`, `TlsStream`.
- **[Nursery](/vi/docs/cookbook/nursery)** — tắt máy có cấu trúc.
- **[Khả năng phục hồi](/vi/docs/cookbook/resilience)** — thử lại, ngắt mạch, giới hạn tần suất.
- **[TCP](/vi/docs/cookbook/tcp)** — tầng socket bên dưới.
- **[Literal có thẻ](/vi/docs/language/tagged-literals)** — `json#`, `url#`, `d#`.
- **[Máy khách HTTP](/vi/docs/cookbook/http-client)** — phía máy khách tương ứng.
- **[tutorials/http-service](/vi/docs/tutorials/http-service)** — hướng dẫn từng bước xây dựng một dịch vụ thực tế.
