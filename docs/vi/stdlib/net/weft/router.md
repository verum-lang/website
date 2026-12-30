---
sidebar_position: 4
title: "Router — bộ điều phối cây radix"
description: "Định tuyến HTTP theo cây radix với các phân đoạn tĩnh, tham số và ký tự đại diện, lồng bộ định tuyến con có cắt tiền tố, handler dự phòng và bọc middleware."
status: partial
status_detail: "core-tests/net/weft/router vượt qua dưới trình thông dịch, bao phủ các tuyến tĩnh, bắt tham số :param và ký tự đại diện *wildcard, phân biệt phương thức HTTP, lồng ghép và dự phòng; tính tương đương AOT gốc được theo dõi riêng."
locale: "vi"
canonicalId: "stdlib/net/weft/router"
canonicalSha256: "de30b8963b056c93"
slug: "/vi/docs/stdlib/net/weft/router"
---

# `core.net.weft.router` {#core-net-weft-router}

`Router` khớp các yêu cầu HTTP đến theo phương thức và các phân đoạn đường dẫn trên một cây radix. Vì `Router` cài đặt `Handler`, một bộ định tuyến có thể đóng vai trò handler gốc của `WeftApp`, được ghép vào bộ định tuyến cha qua `.nest()`, hoặc được bọc với middleware qua `ServiceBuilder`.

## Bắt đầu nhanh {#quick-start}

Lắp ghép một `Router` gốc và lồng một bộ định tuyến con có phiên bản dưới một tiền tố đường dẫn:

```verum
mount core.net.weft.router.{Router};

fn main() {
    let api_v1 = Router.new();
    let app = Router.new().nest("/api/v1", api_v1);
    let _r = app;
    print("weft router ok\n");
}
```

## Mẫu đường dẫn và thứ tự ưu tiên {#path-patterns-and-precedence}

| Cú pháp phân đoạn | Khớp | Biểu diễn nội bộ (`Segment` riêng tư) |
| --- | --- | --- |
| `/literal` | Chính xác phân đoạn hằng `"literal"` | `Segment.Static(Text)` |
| `/:name` | Bất kỳ một phân đoạn đơn khác rỗng nào, lưu trong `req.path_params["name"]` | `Segment.Param(Text)` |
| `/*name` | Phần đuôi đường dẫn còn lại (một hoặc nhiều phân đoạn) | `Segment.Wildcard(Text)` |

- Một phân đoạn ký tự đại diện (`*name`) phải là phân đoạn **cuối cùng** của mẫu; đặt ký tự đại diện ở giữa sẽ gây panic khi đăng ký tuyến đường.
- Phân đoạn tĩnh được ưu tiên hơn phân đoạn `:param`, và phân đoạn `:param` được ưu tiên hơn phân đoạn `*wildcard`.

`Router.route` chấp nhận bất kỳ kiểu nào cài đặt `Handler` (`core.net.weft.handler.Handler`):

```verum
mount core.net.http.{Method};
mount core.net.weft.router.{Router};

fn build_routes() -> Router {
    Router.new()
        .route("/users",        Method.Get, ListUsersHandler {})    // chính xác
        .route("/users/:id",    Method.Get, GetUserHandler {})      // tham số
        .route("/users/admin",  Method.Get, GetAdminHandler {})     // chính xác thắng :id
        .route("/static/*path", Method.Get, ServeStaticHandler {})  // phần đuôi đại diện
}
```

`/users/admin` điều phối tới `GetAdminHandler` thay vì `GetUserHandler`.

## Điều phối nhận biết phương thức {#method-aware-dispatch}

```verum
implement Router {
    public fn new() -> Router;

    public fn route<H: Handler + 'static>(
        mut self, pattern: Text, method: Method, handler: H,
    ) -> Router;

    public fn get<H: Handler + 'static>(self, pattern: Text, handler: H) -> Router;
    public fn post<H: Handler + 'static>(self, pattern: Text, handler: H) -> Router;
    public fn put<H: Handler + 'static>(self, pattern: Text, handler: H) -> Router;
    public fn delete<H: Handler + 'static>(self, pattern: Text, handler: H) -> Router;
    public fn patch<H: Handler + 'static>(self, pattern: Text, handler: H) -> Router;

    public async fn dispatch(&self, mut req: WeftRequest) -> Result<Response, WeftError>;
}
```

- Năm phương thức viết tắt chuyển tiếp trực tiếp tới `.route(pattern, Method.<X>, handler)`. Dùng `.route(...)` cho `Head`, `Options`, `Trace`, hoặc `Connect`.
- Đăng ký một handler thứ hai cho cùng `(pattern, method)` sẽ thay thế mục trước đó.
- Một yêu cầu có đường dẫn không khớp handler nào cho phương thức HTTP của nó sẽ chuyển xuống các bộ định tuyến lồng nhau và sau đó tới `.fallback(...)`. Nếu không có khớp nào hay handler dự phòng, việc điều phối trả về `WeftError.RouteNotFound` (HTTP 404).
- Các handler trả về một lỗi tùy chỉnh cài đặt `IntoResponse` sẽ kết xuất phản hồi của chúng tại ranh giới bộ định tuyến qua `into_route_result`, trong khi các biến thể `WeftError` (như `WeftError.Timeout`) lan truyền dưới dạng `Result.Err(WeftError)` để middleware bên ngoài có thể phân loại chúng.

:::note{title="Lưu ý điều phối gốc trên macOS"}
Trên macOS, một tệp nhị phân AOT gốc đăng ký và điều phối nhiều handler phân biệt trả về lỗi `IntoResponse` tùy chỉnh hiện có thể gặp lỗi phân đoạn bộ nhớ; trình thông dịch thực thi các điều phối này trơn tru.
:::

## Lồng bộ định tuyến con (`.nest()`) {#nesting-sub-routers-nest}

```verum
public fn nest(mut self, prefix: Text, inner: Router) -> Router;
```

`.nest(prefix, inner)` gắn một **`Router`** khác dưới `prefix`, cắt bỏ `prefix` khỏi `req.path` trước khi điều phối vào `inner`:

```verum
mount core.net.weft.router.{Router};

fn build_versioned_api() -> Router {
    let api_v1 = Router.new()
        .get("/users",  list_users_v1)
        .post("/users", create_user_v1);

    let api_v2 = Router.new()
        .get("/users",  list_users_v2)
        .post("/users", create_user_v2);

    Router.new()
        .nest("/api/v1", api_v1)
        .nest("/api/v2", api_v2)
        .fallback(static_fallback)
}
```

- `prefix` phải bắt đầu bằng `/`; các dấu gạch chéo ở cuối như `/api/v1/` được chuẩn hóa thành `/api/v1` lúc đăng ký.
- Thứ tự điều phối là: cây radix chính trước, sau đó đến các bộ định tuyến lồng nhau theo thứ tự đăng ký (tiền tố khớp đầu tiên thắng), cuối cùng là `.fallback(...)`.

## Handler dự phòng (`.fallback()`) {#fallback-handlers-fallback}

```verum
public fn fallback<H: Handler + 'static>(mut self, handler: H) -> Router;
```

Đăng ký một handler bắt tất cả được gọi khi cả cây chính lẫn bất kỳ bộ định tuyến lồng nhau nào đều không khớp. Nếu không có dự phòng, các yêu cầu không khớp trả về `WeftError.RouteNotFound`.

## Gắn các tầng middleware {#attaching-middleware-layers}

Các tầng middleware được gắn qua `ServiceBuilder` (truyền từng tầng theo tham chiếu `&L`), không bao giờ qua phương thức trên `Router`:

```verum
mount core.net.weft.router.{Router};
mount core.net.weft.service.{ServiceBuilder};
mount core.net.weft.tracing.{TracingLayer};
mount core.net.weft.timeout.{TimeoutLayer};
mount core.net.weft.backpressure.{RateLimitLayer};

fn build_app() {
    let router = Router.new()
        .get("/", index);

    let tracing = TracingLayer.new();
    let timeout = TimeoutLayer.ms(5_000);
    let rate_limit = RateLimitLayer.new(1_000, 100);

    let _app = ServiceBuilder.new(router)
        .layer(&tracing)
        .layer(&timeout)
        .layer(&rate_limit)
        .build();
}
```

### Giới hạn phạm vi middleware cho một cây con {#scoping-middleware-to-a-sub-tree}

Vì `Router.nest(prefix, inner)` đòi hỏi `inner: Router` (không phải một `Handler` được bọc tùy ý), hãy gắn middleware có phạm vi tuyến đường bằng cách bọc từng handler riêng lẻ trước khi đăng ký chúng lên bộ định tuyến con, hoặc áp dụng tầng đó cho toàn bộ bộ định tuyến rồi kiểm tra đường dẫn bên trong tầng middleware:

```verum
mount core.net.weft.router.{Router};
mount core.net.weft.service.{ServiceBuilder};
mount core.net.weft.spiffe.{SpiffeAuthLayer};
mount core.net.weft.tracing.{TracingLayer};

fn build_scoped_app<P: core.net.weft.spiffe.TrustBundleProvider + Send + Sync + 'static>(bundles: P) {
    let auth = SpiffeAuthLayer.jwt(bundles);

    // Bọc trực tiếp handler quản trị, sau đó gắn vào bên trong một Router quản trị.
    let protected_dashboard = ServiceBuilder.new(AdminDashboardHandler)
        .layer(&auth)
        .build();

    let admin_router = Router.new()
        .get("/dashboard", protected_dashboard);

    let routes = Router.new()
        .nest("/admin", admin_router)
        .nest("/api", public_api_router());

    let tracing = TracingLayer.new();
    let _app = ServiceBuilder.new(routes)
        .layer(&tracing)
        .build();
}
```

## Khớp trực tiếp (`match_request`) {#direct-matching-matchrequest}

```verum
public fn match_request(&self, req: &mut WeftRequest) -> Maybe<&RouteHandler>;
```

Điền vào `req.path_params` khi khớp và mượn `RouteHandler` đã đăng ký (với `Handler.handle` trả về `Result<Response, WeftError>`).

## Xác thực các tham số đường dẫn bắt được {#validating-captured-path-parameters}

Các handler nhận `req: WeftRequest` và xác thực tường minh các tham số đường dẫn bắt được bằng `req.path_param(...)` / `core.net.weft.handler.{path_text, path_int}` hoặc các bộ trích xuất kiểm tra vị từ `refined_path_int` và `refined_path_text` trong [`core.net.weft.refined_routes`](./refined_routes). Tham số không hợp lệ trả về `ExtractRejection`, kết xuất thành HTTP `400 Bad Request`.

## Xem thêm {#see-also}

- [Handler & bộ trích xuất FromRequest](./handler)
- [Xác thực tham số đường dẫn (`refined_routes`)](./refined_routes)
- [Service / Layer / ServiceBuilder](./service)
- [Listener](./listener)
