---
sidebar_position: 3
title: "Handler & bộ trích xuất FromRequest"
description: "WeftRequest, Handler, Middleware, Next, catch_panic, FromRequest và các bộ trích xuất tích hợp sẵn bao gồm PathParam<T>, QueryParam<T>, BodyBytes, BodyText và Json<T>."
locale: "vi"
canonicalId: "stdlib/net/weft/handler"
canonicalSha256: "e77f3b36162f003e"
slug: "/vi/docs/stdlib/net/weft/handler"
status: unverified
status_detail: "WeftRequest, Handler, Middleware, affine Next, catch_panic, FromRequest và các trình trích xuất Json<T> đã được triển khai trong core.net.weft.{handler, json_extractor}; chưa có dòng kiểm tra tuân thủ riêng cho từng mô-đun con trong INVENTORY.md."
---

# `core.net.weft.handler` + `core.net.weft.json_extractor` {#core-net-weft-handler-core-net-weft-jsonextractor}

Tầng handler định nghĩa bản ghi yêu cầu phía máy chủ, các giao thức
`Handler` và `Middleware`, cùng các bộ trích xuất yêu cầu định kiểu.

Mã nguồn: `core/net/weft/handler.vr`,
`core/net/weft/json_extractor.vr`.

## Bắt đầu nhanh {#quick-start}

Khởi tạo một `WeftRequest` trong bộ nhớ và kiểm tra các tham số truy vấn đã giải mã phần trăm cùng các hàm hỗ trợ phần thân UTF-8 của nó:

```verum
mount core.net.http.{Headers, Method};
mount core.net.weft.handler.{WeftRequest};

fn main() {
    let headers = Headers.new();
    let body: List<Byte> = b"hello weft".to_list();
    let req = WeftRequest.new(
        Method.Post,
        "/items",
        Maybe.Some("page=2&q=hello+world"),
        headers,
        body,
    );
    assert_eq(req.query_param(&"page"), Maybe.Some("2"));
    assert_eq(req.query_param(&"q"), Maybe.Some("hello world"));
    assert_eq(req.body_text(), "hello weft");
    assert_eq(req.body_bytes().len(), 10);
    print(f"weft handler ok: path={req.path}, body={req.body_text()}\n");
}
```

## `WeftRequest` — yêu cầu được làm giàu phía máy chủ {#weftrequest-server-side-enriched-request}

```verum
public type WeftRequest is {
    public method: Method,
    public path: Text,
    public raw_query: Maybe<Text>,
    public headers: Headers,
    public body: List<Byte>,
    public path_params: Map<Text, Text>,    // populated by router on match
    public peer_addr: Maybe<SocketAddr>,
};
```

Cả bảy trường đều là dữ liệu ứng dụng công khai dành cho bộ chuyển đổi
(adapter) và middleware. Bên gọi có thể khởi tạo một yêu cầu và cập nhật
các trường của nó. Việc khởi tạo yêu cầu, kể cả khi cung cấp `peer_addr`,
không thiết lập bất kỳ bảo đảm xác thực nào. Bộ định tuyến điền
`path_params` sau khi khớp tuyến thành công; bộ lắng nghe điền `peer_addr`
trước khi gọi handler.

### Hàm truy cập tiện ích {#convenience-accessors}

```verum
implement WeftRequest {
    public fn new(
        method: Method,
        path: Text,
        raw_query: Maybe<Text>,
        headers: Headers,
        body: List<Byte>,
    ) -> WeftRequest
    public fn with_peer(self, addr: SocketAddr) -> WeftRequest
    public fn path_param(&self, name: &Text) -> Maybe<&Text>
    public fn path_param_int(&self, name: &Text) -> Maybe<Int>
    public fn query_param(&self, name: &Text) -> Maybe<Text>     // percent-decoded
    public fn header(&self, name: &Text) -> Maybe<&Text>
    public fn body_text(&self) -> Text                            // UTF-8 lossy
    public fn body_bytes(&self) -> &[Byte]
    public fn content_type(&self) -> Maybe<&Text>
    public fn to_http_request(&self, url: Text) -> core.net.http.Request // for proxying
}
```

Chọn hàm truy cập tùy theo đầu vào mà handler của bạn cần:

- `header` trả về kết quả khớp đầu tiên không phân biệt hoa thường. Dùng
  `headers.get_all` khi việc kiểm tra hợp lệ cần mọi lần xuất hiện của
  một tiêu đề.
- `query_param` trả về giá trị khớp đầu tiên, đã giải mã phần trăm với `+`
  chuyển thành dấu cách. `raw_query` giữ nguyên chuỗi truy vấn đã mã hóa
  và sự phân biệt giữa một truy vấn vắng mặt với một truy vấn rỗng.
- `body_text` thay thế các chuỗi UTF-8 không hợp lệ. Trường `body` và
  `body_bytes` giữ nguyên các byte gốc, bao gồm cả dữ liệu nhị phân.

`to_http_request(url)` sử dụng URL đích được truyền vào và sao chép
phương thức, tất cả các tiêu đề theo đúng thứ tự chèn, cùng mọi phần thân
nhị phân khác rỗng. Một thân Weft rỗng tạo ra một yêu cầu HTTP có phần
thân vắng mặt.

## `Handler` và middleware {#handler-and-middleware}

Một handler nhận yêu cầu theo giá trị (by value). Kiểu lỗi liên kết
của nó phải hiện thực `IntoResponse` và mặc định là `WeftError`.

```verum
public type Handler is protocol {
    type Error: IntoResponse = WeftError;
    async fn handle(&self, req: WeftRequest) -> Result<Response, Self.Error>;
};

public type Middleware is protocol {
    async fn call(&self, req: WeftRequest, next: Next) -> Response;
};
```

Mount `Next`, `Middleware` và `catch_panic` từ `core.net.weft.handler`.
`Next` được khai báo là `public type affine Next`, vì vậy một middleware
có thể trả về phản hồi ngay lập tức hoặc chuyển yêu cầu cho
`next.call(req).await`. Việc gọi `next.call(req).await` tiêu thụ phần
tiếp diễn; lần gọi thứ hai trên cùng một giá trị sẽ gây lỗi kiểu.

- `Next.new` nhận một hàm bất đồng bộ từ `WeftRequest` sang `Response`.
  Các giá trị được bắt giữ (captured) đi cùng với phần tiếp diễn.
- `Next.from_handler(handler)` giữ nguyên phản hồi thành công và chuyển
  đổi lỗi của handler bằng `into_response()`.
- `catch_panic` chờ (`await`) một hàm bất đồng bộ không tham số trả về
  `Response`. Kết quả là `Result<Response, Text>`. Một hoảng loạn bị bắt
  mang theo thông điệp hoảng loạn. Bên gọi tự chọn mã trạng thái HTTP và
  thân phản hồi.

## `FromRequest` — giao thức bộ trích xuất định kiểu {#fromrequest-typed-extractor-protocol}

```verum
public type FromRequest is protocol {
    type Rejection;
    async fn from_request(req: &mut WeftRequest) -> Result<Self, Self.Rejection>;
};
```

Các bộ trích xuất phần thân (`BodyBytes`, `BodyText`, `Json<T>`) hiện
thực `FromRequest`. Giao thức là bất đồng bộ để các bộ trích xuất có thể
chờ (`await`) quá trình xử lý phần thân bất đồng bộ hoặc tra cứu dịch vụ.

Các kiểu từ chối tích hợp sẵn tự kết xuất trực tiếp thành phản hồi HTTP:
`ExtractRejection` hiện thực `IntoResponse`, còn `JsonExtractError` cung
cấp `into_response(self) -> Response`. Các handler gọi `from_request`
(hoặc một hàm trợ giúp có tên) trên yêu cầu và chuyển đổi `Result.Err(rej)`
bằng `rej.into_response()`.

## Các bộ trích xuất tích hợp sẵn {#built-in-extractors}

### `PathParam<T>` {#pathparam}

```verum
public type PathParam<T> is { value: T };

implement<T> PathParam<T> {
    public fn new(v: T) -> PathParam<T> { PathParam { value: v } }
    public fn into_inner(self) -> T { self.value }
}
```

Trích xuất các tham số đường dẫn có tên bằng các hàm trợ giúp định kiểu
`path_text` và `path_int`. Đối với các tham số đường dẫn kiểm tra theo
vị từ, xem [Tuyến đường kiểu tinh chỉnh](./refined_routes).

```verum
public fn path_text(req: &mut WeftRequest, name: &Text)
    -> Result<PathParam<Text>, ExtractRejection>;

public fn path_int(req: &mut WeftRequest, name: &Text)
    -> Result<PathParam<Int>, ExtractRejection>;
```

### `QueryParam<T>` {#queryparam}

Các tham số chuỗi truy vấn dùng `QueryParam<T>` (với `new` và `into_inner`)
cùng các hàm trợ giúp tương ứng:

```verum
public fn query_text(req: &mut WeftRequest, name: &Text)
    -> Result<QueryParam<Text>, ExtractRejection>;

public fn query_text_optional(req: &mut WeftRequest, name: &Text)
    -> Maybe<QueryParam<Text>>;

public fn query_int(req: &mut WeftRequest, name: &Text)
    -> Result<QueryParam<Int>, ExtractRejection>;
```

### `BodyBytes` — thân thô {#bodybytes-raw-body}

```verum
public type BodyBytes is { inner: List<Byte> };

implement BodyBytes {
    public fn into_inner(self) -> List<Byte> { self.inner }
    public fn as_slice(&self) -> &[Byte] { self.inner.as_slice() }
    public fn len(&self) -> Int { self.inner.len() }
}

implement FromRequest for BodyBytes {
    type Rejection = ExtractRejection;
    async fn from_request(req: &mut WeftRequest) -> Result<BodyBytes, ExtractRejection> {
        Result.Ok(BodyBytes { inner: req.body.clone() })
    }
}
```

Sao chép phần thân yêu cầu thô mà không kiểm tra UTF-8. Dùng `into_inner`,
`as_slice` hoặc `len` để kiểm tra các byte đã trích xuất.

### `BodyText` — thân UTF-8 {#bodytext-utf-8-body}

```verum
public type BodyText is { inner: Text };

implement BodyText {
    public fn into_inner(self) -> Text { self.inner }
    public fn as_str(&self) -> &Text { &self.inner }
}

implement FromRequest for BodyText {
    type Rejection = ExtractRejection;
    async fn from_request(req: &mut WeftRequest) -> Result<BodyText, ExtractRejection> {
        match Text.from_utf8(req.body_bytes()) {
            Result.Ok(t)  => Result.Ok(BodyText { inner: t }),
            Result.Err(_) => Result.Err(ExtractRejection.InvalidBody("non-UTF8 body")),
        }
    }
}
```

Kiểm tra tính hợp lệ UTF-8 tại ranh giới trích xuất. Các handler nhận
`Text` hợp lệ, truy cập được qua `into_inner()` hoặc `as_str()`.

### `Json<T>` — thân JSON định kiểu {#json-typed-json-body}

Weft kiểm tra từng yêu cầu theo thứ tự sau.

1. **Kiểm tra Content-Type** — mặc định chấp nhận `application/json` và
   `application/*+json`, bao gồm cả kiểu phương tiện có tham số `charset`.
   Thiếu tiêu đề trả về `MissingContentType`. Các kiểu phương tiện khác
   trả về `WrongContentType`.
2. **Giới hạn kích thước thân** — do bên gọi cấu hình (mặc định 1 MiB).
   Quá cỡ trả về `Result.Err(PayloadTooLarge { len, cap })`.
3. **Kiểm tra UTF-8** — chuỗi byte không hợp lệ trả về
   `Result.Err(InvalidUtf8 { offset })`.
4. **Phân tích cú pháp** — `core.encoding.json.parse`. Lỗi trả về
   `Result.Err(ParseError { json_err })`.
5. **Hiện thực hóa hướng kiểu** — `T.from_json(value, path)` thông qua
   giao thức `JsonDeserialize<T>`. Vi phạm kiểu tinh chỉnh nổi lên dưới
   dạng `Result.Err(RefinementViolation { reason, path })`.

Với một yêu cầu có tiêu đề `application/json` và thân là `73`, khi chờ
`Json<Int>.from_request` sẽ thu được một giá trị có `into_inner()` trả về
`73`. Với tiêu đề `text/plain`, cùng phần thân đó trả về `WrongContentType`.

```verum
public type Json<T> is { inner: T };

implement<T> Json<T> {
    public fn into_inner(self) -> T { self.inner }
    public fn as_ref(&self) -> &T { &self.inner }
}

implement<T> FromRequest for Json<T>
    where T: JsonDeserialize<T>
{
    type Rejection = JsonExtractError;
    async fn from_request(req: &mut WeftRequest) -> Result<Json<T>, JsonExtractError> {
        let value = extract_json<T>(req, JsonExtractorConfig.default())?;
        Result.Ok(Json { inner: value })
    }
}
```

#### `JsonExtractorConfig` {#jsonextractorconfig}

Mặc định chấp nhận `application/json` và `application/*+json`, yêu cầu
tiêu đề content-type và giới hạn thân ở 1 MiB. Dùng `with_max_body_bytes`
để đặt giới hạn khác. Dùng `relaxed_content_type()` khi cần chấp nhận
trường hợp thiếu tiêu đề. Truyền cấu hình theo giá trị vào
`extract_json<T>(req: &WeftRequest, cfg: JsonExtractorConfig)`. Do
`JsonExtractorConfig` dẫn xuất `Clone` và `Copy`, các thiết lập của nó
có thể được tái sử dụng qua nhiều yêu cầu.

```verum
mount core.net.weft.json_extractor.JsonExtractorConfig;

fn json_config() -> JsonExtractorConfig {
    JsonExtractorConfig.default().with_max_body_bytes(65536)
}
```

#### Hiện thực `JsonDeserialize<T>` {#implementing-jsondeserialize}

Weft cung cấp sẵn hiện thực cho `Int`, `Float`, `Bool`, `Text`, `List<T>`
và `Maybe<T>`. Hãy hiện thực giao thức này cho một kiểu ứng dụng để mô tả
biểu diễn JSON của nó. Phần hiện thực sở hữu cây đầu vào và đường dẫn
dùng để báo lỗi. Các phần tử mảng nhận đường dẫn dạng `$[2]`.

Kiểu này sử dụng bộ giải mã văn bản tích hợp sẵn. Một chuỗi JSON chuyển
văn bản của nó vào nhãn. Một hình dạng JSON khác trả về lỗi tại đường
dẫn của bên gọi.

```verum
mount core.encoding.json.JsonValue;
mount core.net.weft.json_extractor.{JsonDeserialize, JsonExtractError};

type Label is (Text);

implement JsonDeserialize<Label> for Label {
    fn from_json(value: JsonValue, path: Text) -> Result<Label, JsonExtractError> {
        let text = Text.from_json(value, path)?;
        Result.Ok(Label(text))
    }
}
```

#### `JsonExtractError` — từ chối định kiểu {#jsonextracterror-typed-rejection}

Tất cả các trường tải trọng trên các biến thể của `JsonExtractError` đều là `public`, do đó bên gọi bên ngoài có thể khớp mẫu và kiểm tra thông tin chẩn đoán trực tiếp. `JsonExtractError` hiện thực `Display`, `Debug`, `PartialEq` và `Eq`:

```verum
public type JsonExtractError is
    | MissingContentType
    | WrongContentType { public actual: Text }
    | PayloadTooLarge { public len: Int, public cap: Int }
    | InvalidUtf8 { public offset: Int }
    | ParseError { public json_err: JsonError }
    | ShapeMismatch { public reason: Text, public path: Text }
    | RefinementViolation { public reason: Text, public path: Text };
```

```verum
mount core.net.weft.handler.WeftRequest;
mount core.net.weft.json_extractor.{extract_json, JsonExtractError, JsonExtractorConfig};

fn describe_rejection(req: &WeftRequest) -> Text {
    match extract_json<Int>(req, JsonExtractorConfig.default()) {
        Result.Ok(v) => f"ok:{v}",
        Result.Err(JsonExtractError.WrongContentType { actual }) => f"wrong-type:{actual}",
        Result.Err(JsonExtractError.InvalidUtf8 { offset }) => f"bad-utf8:{offset}",
        Result.Err(JsonExtractError.ParseError { json_err }) => f"json:{json_err.line}:{json_err.column}",
        Result.Err(other) => f"{other}",
    }
}
```

`JsonExtractError.into_response(self) -> Response` kết xuất từng biến
thể thành phản hồi `text/plain; charset=utf-8` kèm mã trạng thái HTTP
mặc định của nó:

- `MissingContentType / WrongContentType` -> 415 Unsupported Media Type
- `PayloadTooLarge` -> 413 Payload Too Large
- `InvalidUtf8 / ParseError / ShapeMismatch` -> 400 Bad Request
- `RefinementViolation` -> **422 Unprocessable Entity** (yêu cầu đã được
  phân tích cú pháp đúng cấu trúc nhưng không thỏa mãn vị từ tinh chỉnh)

Sự phân biệt giữa 400 và 422 rất quan trọng: máy khách nên thử lại lỗi
400 với cấu trúc đã sửa, nhưng **không** thử lại lỗi 422 với cùng dữ liệu.

## Viết handler — cấu trúc điển hình {#handler-authoring-typical-shape}

Hiện thực `Handler` trên một kiểu handler, chạy các bộ trích xuất bên
trong `handle` và chuyển đổi mọi sự từ chối thành một `Response` HTTP:

```verum
mount core.net.http.Response;
mount core.net.weft.error.{IntoResponse, WeftError};
mount core.net.weft.handler.{Handler, WeftRequest, path_int};
mount core.net.weft.json_extractor.{JsonExtractorConfig, extract_json};
mount core.net.weft.response_ext.resp_text;

type UpdateScoreHandler is ();

implement Handler for UpdateScoreHandler {
    type Error = WeftError;

    async fn handle(&self, mut req: WeftRequest) -> Result<Response, WeftError> {
        let user_id = match path_int(&mut req, &"id") {
            Result.Ok(p) => p.into_inner(),
            Result.Err(rej) => return Result.Ok(rej.into_response()),
        };
        let score = match extract_json<Int>(&req, JsonExtractorConfig.default()) {
            Result.Ok(v) => v,
            Result.Err(err) => return Result.Ok(err.into_response()),
        };
        Result.Ok(resp_text(f"updated user {user_id} to {score}"))
    }
}
```

Vì `Handler.Error` có ràng buộc `IntoResponse`, một handler có thể dùng
`WeftError` mặc định hoặc tự định nghĩa một kiểu lỗi miền nghiệp vụ hiện
thực `IntoResponse`. Bộ định tuyến và `Next.from_handler` chuyển đổi các
lỗi trả về tại ranh giới HTTP thông qua `into_response()`.

## `ClosureHandler<F>` — dùng bao đóng trực tiếp làm handler {#closurehandler-ad-hoc-closures-as-handlers}

```verum
public type ClosureHandler<F> is { f: F };

implement<F> ClosureHandler<F> {
    public fn new(f: F) -> ClosureHandler<F> {
        ClosureHandler { f: f }
    }
}

implement<F> Handler for ClosureHandler<F>
    where F: fn(WeftRequest) -> Result<Response, WeftError>
{
    async fn handle(&self, req: WeftRequest) -> Result<Response, WeftError> {
        (self.f)(req)
    }
}
```

Hữu ích cho kiểm thử và nguyên mẫu nhanh khi phần thân handler là đồng bộ.
Các handler dùng trong sản xuất nên hiện thực `Handler` trực tiếp trên các
kiểu có tên để hỗ trợ thân bất đồng bộ, kiểu lỗi tùy chỉnh và khả năng
truy vết.

## So sánh với các framework phổ biến {#comparison-with-mainstream-frameworks}

| Khía cạnh | Kiểu axum phổ biến | Weft |
|---|---|---|
| Cơ chế trích xuất | Trait `FromRequest` với các hiện thực tuple-handler | Giao thức `FromRequest` (`BodyBytes`, `BodyText`, `Json<T>`) cùng các hàm trợ giúp có tên (`path_text`, `path_int`, `query_*`, `extract_json`) |
| Tham số kiểu tinh chỉnh | Lớp bọc newtype tùy chỉnh | `PathRefinement<T>` (`refined_path_int`, `refined_path_text`) và `JsonExtractError.RefinementViolation` |
| Lỗi định kiểu của `Json<T>` | Một enum từ chối duy nhất | Bảy biến thể với ánh xạ mã trạng thái 400 / 413 / 415 / 422 tách biệt |
| Mã 422 cho vi phạm tinh chỉnh | Ánh xạ trạng thái thủ công | Tích hợp sẵn trong `JsonExtractError.into_response()` |
| Phần tiếp diễn middleware | Lớp bọc hàm / struct `Next` | Kiểu affine `Next` cưỡng chế tiêu thụ đúng một lần |
| Tiêm phụ thuộc | Lớp bọc bộ trích xuất (`State<T>`, `Extension<T>`) | Mệnh đề ngữ cảnh tường minh `using [...]` trên các hàm Verum |

## Tài liệu liên quan {#related-documentation}

- [Service / Layer / ServiceBuilder](./service)
- [Router](./router)
- [Tuyến đường kiểu tinh chỉnh](./refined_routes)
- [Mô hình lỗi](./error)
