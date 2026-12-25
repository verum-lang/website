---
sidebar_position: 4
title: "Router — bộ điều phối cây radix"
description: "Khớp đường dẫn O(k) trên cây radix. Các phân đoạn tĩnh / tham số / ký tự đại diện. Lồng bộ định tuyến con với việc cắt tiền tố. Điều phối nhận biết phương thức. Tính đơn điệu của tham số kiểu tinh chỉnh được kiểm chứng bằng SMT."
locale: "vi"
canonicalId: "stdlib/net/weft/router"
canonicalSha256: "866282ccd5c454aa"
slug: "/vi/docs/stdlib/net/weft/router"
---

# `core.net.weft.router` {#core-net-weft-router}

Bộ định tuyến (router) khớp từng yêu cầu theo phương thức HTTP và phân đoạn đường dẫn. Bản thân nó
triển khai `Handler`, vì vậy một `Router` có thể được kết hợp
bên trong một `Router` khác qua `.nest()`, có thể được bọc trong `.layer()`,
và có thể đóng vai trò handler gốc của `WeftApp`.

Mã nguồn: `core/net/weft/router.vr`.

## Mẫu đường dẫn {#path-patterns}

Ba loại phân đoạn:

| Dạng | Khớp | Lưu trữ |
|---|---|---|
| `/literal` | Chính xác chuỗi `"literal"` | `Segment.Static(Text)` |
| `/:name` | Bất kỳ một phân đoạn đơn lẻ nào | `Segment.Param(Text)` |
| `/*name` | Phần đuôi (một hoặc nhiều phân đoạn) | `Segment.Wildcard(Text)` |

Ký tự đại diện phải là phân đoạn **cuối cùng** của mẫu. Một ký tự đại diện nằm
ở giữa sẽ gây panic `Router.route` tại thời điểm biên dịch.

Phân đoạn tĩnh được ưu tiên hơn `:param`, và `:param` được ưu tiên hơn
`*wildcard`. Trong nhóm tĩnh, khớp chính xác dài nhất sẽ thắng —
đây là cơ chế phân giải nhập nhằng tiêu chuẩn của cây radix.

```verum
let app = Router.new()
    .route("/users",          Method.Get, list_users)        // khớp chính xác
    .route("/users/:id",      Method.Get, get_user)          // tham số
    .route("/users/admin",    Method.Get, get_admin_user)    // khớp chính xác thắng
    .route("/static/*path",   Method.Get, serve_static);     // ký tự đại diện
```

`/users/admin` khớp với `get_admin_user`, không khớp với `get_user(/users/:id)`.

## Điều phối nhận biết phương thức {#method-aware-dispatch}

```verum
implement Router {
    public fn route<H: Handler + 'static>(
        mut self, pattern: Text, method: Method, handler: H,
    ) -> Router

    public fn get<H: Handler + 'static>(self, pattern: Text, handler: H) -> Router
    public fn post<H: Handler + 'static>(self, pattern: Text, handler: H) -> Router
    public fn put<H: Handler + 'static>(self, pattern: Text, handler: H) -> Router
    public fn delete<H: Handler + 'static>(self, pattern: Text, handler: H) -> Router
    public fn patch<H: Handler + 'static>(self, pattern: Text, handler: H) -> Router
}
```

Năm phương thức viết tắt là dạng cú pháp gọn của
`.route(pattern, Method.X, handler)`. Đối với `PUT` có điều kiện
hoặc xử lý `OPTIONS`, hãy dùng trực tiếp `.route`.

Đăng ký một handler cho một phương thức và đường dẫn đã tồn tại sẽ thay thế mục đó.
Một yêu cầu có phương thức chưa được đăng ký sẽ tiếp tục qua các bộ định tuyến lồng nhau và
hàm dự phòng (fallback) đã cấu hình. Khi không có tuyến khớp hay hàm dự phòng, việc điều phối trả về
`WeftError.RouteNotFound`.

Một handler có thể trả về kiểu lỗi riêng triển khai `IntoResponse`.
Mặc định, bộ định tuyến trả về phản hồi do bản triển khai đó tạo ra,
bao gồm mã trạng thái và phần thân của nó. Một handler trả về `WeftError.Timeout`
sẽ giữ nguyên lỗi đó cho bên gọi điều phối. Trên macOS, một chương trình mã gốc (native)
đăng ký và điều phối nhiều handler như vậy có thể bị chấm dứt bởi lỗi
segmentation fault. Trình thông dịch trả về từng phản hồi riêng lẻ.

## Lồng bộ định tuyến — `.nest()` {#nesting-nest}

```verum
let api_v1 = Router.new()
    .get("/users",      list_users_v1)
    .post("/users",     create_user_v1);

let api_v2 = Router.new()
    .get("/users",      list_users_v2)
    .post("/users",     create_user_v2);

let app = Router.new()
    .nest("/api/v1", api_v1)
    .nest("/api/v2", api_v2)
    .fallback(static_fallback);
```

Tiền tố đường dẫn được **cắt bỏ** trước khi bộ định tuyến bên trong nhìn thấy
yêu cầu — `list_users_v1` nhận thấy đường dẫn của nó là `/users`, khớp với
mẫu bên trong.

Thứ tự đăng ký lồng nhau rất quan trọng: tiền tố lồng nhau **đầu tiên**
khớp sẽ thắng. Cây chính được kiểm tra trước; các bộ định tuyến lồng nhau chỉ chạy khi
cây chính trượt; cuối cùng `.fallback` chạy khi không khớp ở bất kỳ cây nào.

Một tiền tố lồng nhau phải:

- bắt đầu bằng `/`,
- không kết thúc bằng `/` (ngoại trừ gốc `/`, đây là trường hợp đặc biệt).

`/api/v1/` được chuẩn hóa thành `/api/v1` khi đăng ký.

## Dự phòng — `.fallback()` {#fallback-fallback}

```verum
public fn fallback<H: Handler + 'static>(mut self, handler: H) -> Router
```

Tuyến hứng mọi trường hợp khi không có tuyến nào khớp. Cách dùng điển hình:

```verum
let app = Router.new()
    .get("/", index)
    .nest("/api", api_router)
    .fallback(serve_static);  // phương án cuối cùng: thử phục vụ tệp tĩnh
```

Nếu không có `.fallback`, một yêu cầu không khớp sẽ nhận `WeftError.RouteNotFound`,
hiển thị thành 404 Not Found.

## Gắn lớp {#layer-attachment}

Bản thân Router là một `Handler`, do đó:

```verum
// `layer` thuộc về `ServiceBuilder`, không thuộc `Router` — bộ định tuyến là
// dịch vụ trong cùng và builder bọc lấy nó. Đã xác minh đối chiếu với
// `core/net/weft/service.vr` (`ServiceBuilder.new / layer / build`) và
// ví dụ minh họa trong `core/net/weft/timeout.vr`.
let router = Router.new()
    .get("/", index);

let app = ServiceBuilder.new(router)
    .layer(TracingLayer.new())     // lớp ngoài cùng trước; bọc toàn bộ bộ định tuyến
    .layer(TimeoutLayer.ms(5000))
    .layer(RateLimitLayer.new(1000, 100))    // rps, burst
    .build();
```

Bạn cũng có thể gắn lớp **trên từng bộ định tuyến con riêng lẻ**:

```verum
let admin_router = Router.new()
    .get("/dashboard", admin_dashboard);

let admin = ServiceBuilder.new(admin_router)
    // dùng `jwt` hoặc `mtls`; không có `admin_only` — phạm vi áp dụng nằm ở
    // lệnh `nest` bên dưới, không phải ở lớp.
    .layer(SpiffeAuthLayer.jwt(admin_secret()))
    .build();

let routes = Router.new()
    .nest("/admin", admin)        // xác thực chỉ áp dụng cho /admin/*
    .nest("/api", public_api);

let app = ServiceBuilder.new(routes)
    .layer(TracingLayer.new())    // truy vết áp dụng cho tất cả
    .build();
```

## `match_request` — API khớp trực tiếp {#matchrequest-direct-matching-api}

```verum
public fn match_request(&self, req: &mut WeftRequest)
    -> Maybe<&RouteHandler>
```

Một lần khớp thành công sẽ điền vào `req.path_params` và mượn `RouteHandler`
đã đăng ký từ bộ định tuyến. Phương thức `Handler.handle` của nó trả về
`Result<Response, WeftError>`.

## Định tuyến theo kiểu tinh chỉnh {#refinement-typed-routes}

Tính năng nổi bật. Một tuyến có thể khai báo các ràng buộc ở cấp độ kiểu lên
các tham số của nó, và trình biên dịch chứng minh tại thời điểm kiểm tra kiểu rằng
chữ ký handler tương thích với mẫu URL.

```verum
type ValidApiVersion is Text where |s| {
    s == "v1" || s == "v2" || s == "v3"
};

type UserId is Int where |n| { n >= 1 && n <= 1_000_000_000 };

async fn get_user(
    PathParam(version): PathParam<ValidApiVersion>,
    PathParam(id): PathParam<UserId>,
) -> Json<User> {
    // SMT đã chứng minh sẵn: version là một trong v1/v2/v3,
    // id nằm trong [1, 10^9]. Các kiểm tra phòng thủ được chứng minh là không cần thiết.
}

let app = Router.new()
    .route("/api/:version/users/:id", Method.Get, get_user);
```

Nếu bạn quên cập nhật `ValidApiVersion` để thêm `"v4"`, tuyến
`/api/v4/users/42` trả về 400 (vi phạm kiểu tinh chỉnh). Nếu bạn
đăng ký một handler cho `/api/:version/users/:id` mà kỳ vọng
`PathParam<DifferentRefinement>`, trình biên dịch từ chối đăng ký đó
kèm theo một phản ví dụ suy xuất từ SMT.

Đây là quy tắc **kết hợp tinh chỉnh đơn điệu**:

1. **Thu hẹp (Narrowing)**: tham số handler `P` chỉ chấp nhận giá trị trích xuất
   `Q` nếu `Q ⊆ P` (SMT chứng minh phép kéo theo).
2. **Mở rộng (Widening)**: bị cấm nếu không có `refinement_cast` tường minh (hiếm dùng,
   cho tương tác với mã cũ).
3. **Chuỗi (Chain)**: trình trích xuất → thu hẹp ở middleware → tham số handler —
   SMT duyệt qua cả chuỗi.
4. **Ngân sách SMT**: mỗi nghĩa vụ có giới hạn thời gian `@verify` (mặc định
   200 ms ở chế độ `static`, 20 ms ở `fast`, 5 s ở `thorough`).
5. **Bộ nhớ đệm**: kết quả được ghi nhớ (memoised) để các lần dựng lặp lại tái sử dụng chứng minh.

Xem [refined_routes](./refined_routes) để biết cầu nối giữa
hệ thống tinh chỉnh của ngôn ngữ và bộ định tuyến.

## Cây quyết định tại thời điểm biên dịch {#compile-time-decision-tree}

Một cải tiến trong tương lai: tập mẫu của bộ định tuyến được chuyển đổi thành một
cây quyết định tĩnh tại thời điểm biên dịch thông qua `meta fn`. Kết quả là một
hàm `dispatch` hằng số được biên dịch thành bảng nhảy (jump table) — không
tra cứu bảng băm lúc chạy, không cấp phát bộ nhớ trên mỗi yêu cầu.

```verum
@const
fn build_router(routes: List<RouteSpec>) -> CompiledRouter {
    // Được kiểm tra nhập nhằng bằng SMT. Đầu ra là một cây điều phối tĩnh.
}

meta fn expand_router_macro(input: tt) -> TokenStream
    using [AstAccess, TypeInfo, CompileDiag]
{
    let routes = parse_route_list(input)?;
    verify_no_ambiguities(&routes)?;       // SMT: có mẫu nào chồng lấn nhau không?
    verify_handler_signatures(&routes)?;   // SMT: trình trích xuất có là tập cha của tinh chỉnh tuyến không?
    let static_table = build_router(routes);
    quote {
        const COMPILED_ROUTER: CompiledRouter = ${lift(static_table)};
        fn dispatch(req: Request) -> Response { COMPILED_ROUTER.dispatch(req) }
    }
}
```

Việc biên dịch tuyến tại thời điểm biên dịch hiện chưa được triển khai; định tuyến lúc chạy sử dụng cây radix được mô tả ở trên.

## Trạng thái {#status}

- **Triển khai**: hoàn chỉnh (cây radix, nest, fallback, layer).
- **Tuân thủ**: các bài kiểm thử `router_basic` và `router_nest` đều đạt.
- **Điều phối tại thời điểm biên dịch**: cây điều phối được biên dịch sẵn chưa được triển khai.
- **Hiệu năng**: việc tra cứu đi theo cây radix và phụ thuộc vào các phân đoạn
  đường dẫn được khớp. Tài liệu tham khảo API này không thiết lập giới hạn độ trễ khả chuyển nào.

## Tài liệu liên quan {#related-documentation}

- [Handler & trình trích xuất](./handler)
- [Service / Layer / ServiceBuilder](./service)
- [Định tuyến theo kiểu tinh chỉnh](./refined_routes)
- [Listener](./listener)
