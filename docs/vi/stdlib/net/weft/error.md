---
sidebar_position: 6
title: "Mô hình lỗi — IntoResponse, WeftError, ExtractRejection"
description: "Lỗi định kiểu luôn kết xuất thành phản hồi. Phân loại năm trục (Transient / Permanent / Security / Client / Upstream) tự động điều khiển chính sách thử lại, cầu dao ngắt mạch và xả tải."
locale: "vi"
canonicalId: "stdlib/net/weft/error"
canonicalSha256: "7dc7be8ddb77d1c2"
slug: "/vi/docs/stdlib/net/weft/error"
---

# `core.net.weft.error` {#core-net-weft-error}

Mô hình lỗi của Verum biến nguyên tắc "mọi lỗi đều phải kết xuất thành
một phản hồi" thành một hợp đồng định kiểu, không phải một kỳ vọng lúc
chạy.

Mã nguồn: `core/net/weft/error.vr`.

## `IntoResponse` — mọi lỗi đều kết xuất {#intoresponse-every-error-renders}

```verum
public type IntoResponse is protocol {
    fn into_response(self) -> Response;
    fn into_route_result(self) -> Result<Response, WeftError> {
        Result.Ok(self.into_response())
    }
};
```

Lỗi liên kết của mỗi handler đều hiện thực `IntoResponse`. Tại ranh giới
tuyến (route), `into_route_result` mặc định trả về phản hồi đã kết xuất
của nó. `WeftError` ghi đè phương thức đó để trả về lỗi đã phân loại ban
đầu. Do đó bên gọi có thể phân biệt được một lỗi quá hạn của handler với
một phản hồi ứng dụng mang mã trạng thái 409 hoặc 422.

Các hiện thực tích hợp sẵn bao phủ những trường hợp phổ biến:

```verum
implement IntoResponse for Response {
    fn into_response(self) -> Response { self }
}

implement IntoResponse for StatusCode {
    fn into_response(self) -> Response { resp_status(self) }
}

implement IntoResponse for Text {
    fn into_response(self) -> Response { resp_text(self) }
}

implement IntoResponse for () {
    fn into_response(self) -> Response { resp_ok() }
}
```

Vì vậy trả về `Ok("hello")` từ một handler là đủ — `Text` hiện thực
`IntoResponse`. Trả về `Ok(())` cho ra mã 200 với thân rỗng. Trả về
`Err(StatusCode.new(404))` cho ra mã 404 với thân rỗng.

## `WeftErrorCategory` — phân loại dẫn dắt chính sách {#wefterrorcategory-taxonomy-that-drives-policy}

```verum
public type WeftErrorCategory is
    | ErrTransient
    | ErrPermanent
    | ErrSecurity
    | ErrClient
    | ErrUpstream;
```

Năm trục, mỗi trục có một trạng thái HTTP mặc định và một bit cho biết
khả năng thử lại:

| Biến thể | Trạng thái mặc định | Có thể thử lại | Khi nào |
|---|---|---|---|
| `ErrTransient` | 503 Service Unavailable | có | Cạn kiệt dung lượng, điều tiết tốc độ, chập chờn mạng tạm thời. |
| `ErrPermanent` | 500 Internal Server Error | không | Vi phạm bất biến nội bộ, trạng thái chưa được xử lý. |
| `ErrSecurity` | 403 Forbidden | không | Lỗi xác thực, không khớp quyền năng — không bao giờ phản hồi chi tiết cho máy khách. |
| `ErrClient` | 400 Bad Request | không | Đầu vào sai định dạng, xác thực dữ liệu thất bại. |
| `ErrUpstream` | 502 Bad Gateway | có | Lỗi dịch vụ hạ lưu, quá hạn từ thượng nguồn. |

Các hàm truy cập:

```verum
implement WeftErrorCategory {
    public fn default_status(&self) -> StatusCode
    public fn is_retryable(&self) -> Bool
}
```

Hệ thống phân loại này điều khiển trực tiếp hành vi của middleware:

- `RetryLayer` đọc `category()` trên lỗi của dịch vụ bên trong. Chỉ
  `Transient` và `Upstream` được thử lại — thử lại một lỗi `Client`
  (400) là lãng phí dung lượng vô nghĩa.
- `CircuitBreakerLayer` chỉ tính `Transient` và `Upstream` vào tỷ lệ
  lỗi của cầu dao. Một handler phát sinh lỗi `Client` 1000 lần liên
  tiếp sẽ không kích hoạt ngắt mạch.
- `TracingLayer` và `MetricsLayer` có thể giảm mức độ chi tiết cho lỗi
  `Client` (điều bình thường) và khuếch đại lỗi `Permanent` (luôn đáng
  chú ý).

## `WeftError` — lỗi gốc cho các sự cố nội bộ của framework {#wefterror-base-error-for-framework-internal-failures}

```verum
public type WeftError is
    | BadRequest(Text)
    | RouteNotFound
    | MethodNotAllowed
    | ExtractionRejected(Text)
    | Timeout
    | Overloaded
    | UpstreamIo(Text)
    | Internal(Text);
```

Mỗi biến thể có:

- Một `category()` ánh xạ tới một trong năm giá trị `WeftErrorCategory`
  (ví dụ: `Timeout` là `ErrTransient`, `Internal` là `ErrPermanent`).
- Một `status()` trả về một `StatusCode` cụ thể (ví dụ: `Timeout` là
  504, `Overloaded` là 503).
- Một `public_message()` — thông điệp an toàn để đưa vào thân phản hồi.
  Các lỗi nội bộ chủ đích **không** bao gồm lý do phía nhà phát triển
  trong thông điệp công khai.
- Một hiện thực `IntoResponse` gửi `status()` cùng `public_message()`
  về cho máy khách.

```verum
implement WeftError {
    public fn category(&self) -> WeftErrorCategory;
    public fn status(&self) -> StatusCode;
    public fn public_message(&self) -> Text;
}

implement IntoResponse for WeftError {
    fn into_response(self) -> Response {
        let status = self.status();
        let msg = self.public_message();
        resp_with_body_text(resp_status(status), msg)
    }
}
```

## `ExtractRejection` — lỗi bộ trích xuất định kiểu {#extractrejection-typed-extractor-errors}

```verum
public type ExtractRejection is
    | MissingParam(Text)
    | InvalidParam { name: Text, value: Text, expected: Text }
    | MissingHeader(Text)
    | InvalidBody(Text)
    | PayloadTooLarge(Int)
    | MissingContext(Text);
```

Kiểu `Rejection` của mọi bộ trích xuất là `ExtractRejection` trực tiếp
hoặc một kiểu khác hiện thực `IntoResponse`. Ánh xạ mặc định:

- `PayloadTooLarge` -> 413
- các trường hợp còn lại -> 400

`public_message()` định dạng chi tiết có cấu trúc thành một thông điệp
dễ đọc cho con người: `` parameter `id` = `abc` is not a valid integer ``.

## Mẫu lỗi ứng dụng {#application-error-pattern}

Một ứng dụng điển hình tự định nghĩa phân loại riêng dựa trên các lỗi
của framework:

```verum
type ApiError is
    | NotFound(Text)
    | ValidationError(List<FieldError>)
    | InternalError(Text)
    | Unauthorized;

implement IntoResponse for ApiError {
    fn into_response(self) -> Response {
        match self {
            NotFound(what) =>
                Response.not_found(f"{what} not found"),
            ValidationError(errors) =>
                Response.bad_request(Json { inner: errors }),
            InternalError(msg) => {
                // To the log: full detail.
                Logger.error(f"internal: {msg}");
                // To the client: minimum.
                Response.internal_server_error("internal error")
            },
            Unauthorized =>
                Response.unauthorized(),
        }
    }
}
```

Các handler trả về `Result<T, ApiError>`. Trình biên dịch kiểm tra mọi
nhánh đều trả về hoặc `Ok(T)` (hiện thực `IntoResponse` thông qua `T`)
hoặc `Err(ApiError)` (hiện thực qua khối `implement` ở trên). Không có
nhánh nào không thể kết xuất.

## Chuỗi lỗi và nguồn gốc {#error-chains-and-source}

Một cải tiến trong tương lai sẽ bổ sung `Error` như một giao thức hạng nhất:

```verum
public type Error is protocol {
    fn message(&self) -> Text;
    fn source(&self) -> Maybe<&dyn Error>;
    fn backtrace(&self) -> Maybe<Backtrace>;
    fn category(&self) -> ErrorCategory;
}
```

`source()` cung cấp chuỗi nguyên nhân — `HandlerError -> RepositoryError ->
DbError -> IoError`. Middleware ghi nhật ký trải toàn bộ chuỗi thành một
bản ghi JSON có cấu trúc; máy khách chỉ nhìn thấy `public_message()` ở
tầng trên cùng.

Tầng thời hạn yêu cầu (request deadline layer) bảo toàn biến thể `WeftError`
và tải trọng của handler. Với một lỗi tùy chỉnh, nó gọi
`IntoResponse.into_route_result`. Hiện thực mặc định trả về phản hồi do
`into_response` tạo ra, bao gồm cả mã trạng thái HTTP. Một yêu cầu hết
hạn tạo ra `WeftError.Timeout`. [Thời hạn yêu cầu](./service#set-a-request-deadline)

## `errdefer` — dọn dẹp trên nhánh lỗi {#errdefer-error-path-cleanup}

Từ khóa `errdefer` của Verum đăng ký một khối chỉ chạy nếu hàm trả về `Err`:

```verum
async fn acquire_and_process(pool: &Pool) -> Result<Data, E> {
    let conn = pool.acquire().await?;
    errdefer { pool.release(conn); }     // cleanup only on error
    let data = conn.query().await?;
    pool.release(conn);                   // normal path
    Ok(data)
}
```

Weft sử dụng cơ chế này trên các đường dẫn nóng (thuê bộ đệm -> `errdefer`
trả lại -> sử dụng -> trả lại khi thành công). Không cần mã rập khuôn
`try-finally`.

## Trạng thái {#status}

- **Hiện thực**: hoàn chỉnh cho `WeftError`; giao thức `Error` hạng nhất
  với `source()` và `backtrace()` chưa được hiện thực.
- **Tuân thủ**: bài kiểm thử `error_shape` đạt.

## Tài liệu liên quan {#related-documentation}

- [Service / Layer / ServiceBuilder](./service) — lỗi lan truyền qua phép kết hợp tầng.
- [Handler & bộ trích xuất](./handler) — `ExtractRejection` là lỗi bộ trích xuất định kiểu.
- [Áp lực ngược](./backpressure) — sử dụng `category().is_retryable()`.
