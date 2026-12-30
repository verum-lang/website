---
sidebar_position: 6
title: "Mô hình lỗi — IntoResponse, WeftError, ExtractRejection"
description: "Lỗi định kiểu luôn kết xuất qua IntoResponse, với phân loại năm trục WeftErrorCategory điều khiển middleware thử lại, cầu dao ngắt mạch và xả tải."
status: partial
status_detail: "core-tests/net/weft/error và bộ kiểm thử gộp core-tests/net/weft vượt qua dưới trình thông dịch, bao phủ WeftError, WeftErrorCategory, ExtractRejection và IntoResponse; tính tương đương AOT gốc được theo dõi riêng."
locale: "vi"
canonicalId: "stdlib/net/weft/error"
canonicalSha256: "c1ab3baec1838ade"
slug: "/vi/docs/stdlib/net/weft/error"
---

# `core.net.weft.error` {#core-net-weft-error}

Mô hình lỗi của Weft biến nguyên tắc "mọi lỗi đều kết xuất thành một phản hồi HTTP" thành một hợp đồng định kiểu được cưỡng chế tại thời điểm biên dịch thông qua `IntoResponse`, kết hợp với `WeftErrorCategory` để các tầng phục hồi phân loại lỗi một cách nhất quán.

## Bắt đầu nhanh {#quick-start}

Phân loại các biến thể `WeftError` theo danh mục chính sách, mã trạng thái HTTP, khả năng thử lại và thông điệp công khai đã được ẩn thông tin nhạy cảm:

```verum
mount core.net.weft.error.{WeftError, WeftErrorCategory};

fn main() {
    let timeout = WeftError.Timeout;
    assert_eq(timeout.category(), WeftErrorCategory.ErrTransient);
    assert(timeout.category().is_retryable());
    assert_eq(timeout.status().code(), 504);

    let internal = WeftError.Internal("db password leak");
    assert_eq(internal.category(), WeftErrorCategory.ErrPermanent);
    assert(!internal.category().is_retryable());
    assert(!internal.public_message().contains("password"));
    print(f"weft error ok: timeout={timeout.status().code()}, internal={internal.status().code()}\n");
}
```

## `IntoResponse` — mọi lỗi đều kết xuất {#intoresponse-every-error-renders}

```verum
public type IntoResponse is protocol {
    fn into_response(self) -> Response;
    fn into_route_result(self) -> Result<Response, WeftError> {
        Result.Ok(self.into_response())
    }
};
```

Mọi kiểu liên kết `Handler.Error` đều phải triển khai `IntoResponse`. Tại ranh giới bộ định tuyến, `into_route_result` mặc định chuyển đổi một lỗi ứng dụng thành `Result.Ok(response)`. `WeftError` ghi đè `into_route_result` để giữ nguyên bản thân nó dưới dạng `Result.Err(self)` nhằm giúp các middleware vòng ngoài (như `TimeoutLayer`, `RetryLayer` hoặc `CircuitBreakerLayer`) phân biệt được lỗi hết thời gian chờ hoặc quá tải của khung với phản hồi `409` hoặc `422` ở mức ứng dụng.

Các bản triển khai `IntoResponse` dựng sẵn bao phủ những kiểu trả về phổ biến:

| Kiểu | Phản hồi được kết xuất |
| --- | --- |
| `Response` | Đi thẳng qua không thay đổi |
| `StatusCode` | Phản hồi rỗng với mã trạng thái đó (`resp_status(code)`) |
| `Text` | Phản hồi văn bản UTF-8 `200 OK` (`resp_text(text)`) |
| `()` | Phản hồi rỗng `200 OK` (`resp_ok()`) |
| `WeftError` | `self.status()` + `self.public_message()` (được bảo toàn dưới dạng `Result.Err` xuyên qua ranh giới tuyến đường) |
| `ExtractRejection` | `413` cho `PayloadTooLarge`, `400` cho các biến thể khác + `self.public_message()` |

## `WeftErrorCategory` — phân loại chính sách năm trục {#wefterrorcategory-five-axis-policy-taxonomy}

```verum
public type WeftErrorCategory is
    | ErrTransient
    | ErrPermanent
    | ErrSecurity
    | ErrClient
    | ErrUpstream;

implement WeftErrorCategory {
    public fn default_status(&self) -> StatusCode;
    public fn is_retryable(&self) -> Bool;
}
```

| Biến thể | `Display` | `Debug` | Trạng thái mặc định | Có thể thử lại | Khi nào |
| --- | --- | --- | --- | :---: | --- |
| `ErrTransient` | `"transient"` | `"ErrTransient"` | `503 Service Unavailable` | Có | Cạn kiệt năng lực, hết thời gian chờ, sự cố mạng thoáng qua |
| `ErrPermanent` | `"permanent"` | `"ErrPermanent"` | `500 Internal Server Error` | Không | Vi phạm bất biến nội bộ, trạng thái chưa được xử lý |
| `ErrSecurity` | `"security"` | `"ErrSecurity"` | `403 Forbidden` | Không | Lỗi xác thực hoặc ủy quyền — không bao giờ phản hồi chi tiết nội bộ |
| `ErrClient` | `"client"` | `"ErrClient"` | `400 Bad Request` | Không | Đầu vào máy khách sai định dạng hoặc kiểm tra hợp lệ thất bại |
| `ErrUpstream` | `"upstream"` | `"ErrUpstream"` | `502 Bad Gateway` | Có | Lỗi dịch vụ hạ nguồn hoặc lỗi giao vận thượng nguồn |

`WeftErrorCategory` triển khai `Display`, `Debug`, `PartialEq`, `Eq`, `Copy` và `Clone`, nhờ đó các phân loại có thể được định dạng trong nhật ký/số liệu đo đạc và so sánh trực tiếp bằng `==` / `!=`.

Các tầng middleware trong `core.net.proxy.{retry, circuit_breaker}` kiểm tra trực tiếp `category()`:

- `RetryLayer` (`core.net.proxy.retry`) thử lại những lỗi có `category().is_retryable()` là `true` (`ErrTransient`, `ErrUpstream`) cũng như các phản hồi HTTP `502`/`503`/`504` trên các yêu cầu bất biến (idempotent) hoặc có khóa idempotency, tránh thử lại lãng phí đối với lỗi máy khách `400`.
- `CircuitBreakerLayer` (`core.net.proxy.circuit_breaker`) chỉ đếm các lỗi có thể thử lại (`ErrTransient`, `ErrUpstream`) và các phản hồi HTTP `502`/`503`/`504` để ngắt cầu dao.

## `WeftError` — lỗi của khung {#wefterror-framework-errors}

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

implement WeftError {
    public fn category(&self) -> WeftErrorCategory;
    public fn status(&self) -> StatusCode;
    public fn public_message(&self) -> Text;
}
```

- `Timeout` ánh xạ tới `ErrTransient` / HTTP `504`.
- `Overloaded` ánh xạ tới `ErrTransient` / HTTP `503`.
- `Internal(detail)` ánh xạ tới `ErrPermanent` / HTTP `500` và chủ đích lược bỏ `detail` khỏi `public_message()` để thông tin chẩn đoán nội bộ không rò rỉ ra máy khách.
- `WeftError` triển khai `Display`, `Debug`, `PartialEq`, `Eq` và `IntoResponse`.

## `ExtractRejection` — lỗi trình trích xuất định kiểu {#extractrejection-typed-extractor-failures}

```verum
public type ExtractRejection is
    | MissingParam(Text)
    | InvalidParam { name: Text, value: Text, expected: Text }
    | MissingHeader(Text)
    | InvalidBody(Text)
    | PayloadTooLarge(Int)
    | MissingContext(Text);

implement ExtractRejection {
    public fn status(&self) -> StatusCode;
    public fn public_message(&self) -> Text;
}
```

`ExtractRejection` triển khai `IntoResponse` và `Debug`. `status()` ánh xạ `PayloadTooLarge` tới HTTP `413` và mọi biến thể còn lại tới HTTP `400`, định dạng chi tiết có cấu trúc thông qua `public_message()`. Lưu ý rằng các trường định danh của `InvalidParam` (`name`, `value`, `expected`) là riêng tư bên ngoài `core.net.weft`; mã bên ngoài khớp bằng `InvalidParam { .. }` và kiểm tra thông tin chẩn đoán qua `public_message()`.

## Mẫu lỗi ứng dụng {#application-error-pattern}

Định nghĩa các lỗi miền triển khai `IntoResponse` bằng các bộ dựng của `core.net.weft.response_ext` (`resp_not_found`, `resp_bad_request`, `resp_internal_error`, `resp_status`, `resp_with_body_text`):

```verum
mount core.net.http.{Response, StatusCode};
mount core.net.weft.error.{IntoResponse};
mount core.net.weft.response_ext.{
    resp_not_found, resp_bad_request, resp_internal_error,
    resp_status, resp_with_body_text,
};

type ApiError is
    | NotFound(Text)
    | ValidationError(Text)
    | InternalError(Text)
    | Unauthorized;

implement IntoResponse for ApiError {
    fn into_response(self) -> Response {
        match self {
            ApiError.NotFound(what) =>
                resp_with_body_text(resp_not_found(), f"{what} not found"),
            ApiError.ValidationError(reason) =>
                resp_with_body_text(resp_bad_request(), reason),
            ApiError.InternalError(_detail) =>
                // Ghi nhật ký `_detail` nội bộ; trả về thân phản hồi chung cho máy khách.
                resp_with_body_text(resp_internal_error(), "internal error"),
            ApiError.Unauthorized =>
                resp_status(StatusCode.unauthorized()),
        }
    }
}
```

Xem [hạn chót yêu cầu](./service#set-a-request-deadline) để biết cách `TimeoutLayer` bảo toàn các biến thể `WeftError` trong khi vẫn kết xuất các lỗi `IntoResponse` tùy chỉnh.

## `errdefer` để dọn dẹp trên đường dẫn lỗi {#errdefer-for-error-path-cleanup}

Dùng `errdefer` của Verum để chạy thao tác dọn dẹp tài nguyên riêng khi một hàm thoát với `Result.Err(...)`:

```verum
async fn acquire_and_process(pool: &Pool) -> Result<Data, PoolError> {
    let conn = pool.acquire().await?;
    errdefer { pool.release(conn); }
    let data = conn.query().await?;
    pool.release(conn);
    Result.Ok(data)
}
```

## Xem thêm {#see-also}

- [Service / Layer / ServiceBuilder](./service) — lan truyền lỗi qua các tầng và `TimeoutLayer`.
- [Handler & trình trích xuất FromRequest](./handler) — `ExtractRejection` và `JsonExtractError`.
- [Áp lực ngược & xả tải](./backpressure) — `WeftError.Overloaded` và `category().is_retryable()`.
