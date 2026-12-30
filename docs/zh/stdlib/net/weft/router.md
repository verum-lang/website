---
sidebar_position: 4
title: "Router — 基数树派发器"
description: "基于基数树的 HTTP 路由，支持静态、参数化与通配符片段、带前缀剥离的子路由器嵌套、回退处理器以及中间件包装。"
status: partial
status_detail: "core-tests/net/weft/router 已在解释器下通过，涵盖静态路由、:param 与 *wildcard 捕获、HTTP 方法区分、嵌套路由以及回退处理器；原生 AOT 对等性另行跟踪。"
locale: "zh"
canonicalId: "stdlib/net/weft/router"
canonicalSha256: "de30b8963b056c93"
slug: "/zh/docs/stdlib/net/weft/router"
---

# `core.net.weft.router` {#core-net-weft-router}

`Router` 在基数树上按 HTTP 方法与路径片段匹配入站 HTTP 请求。由于 `Router` 实现了 `Handler`，路由器既可以作为根 `WeftApp` 处理器，也可以通过 `.nest()` 组合进父路由器中，或通过 `ServiceBuilder` 包装中间件。

## 快速开始 {#quick-start}

组装一个根 `Router`，并将一个带版本号的子路由器嵌套在路径前缀之下：

```verum
mount core.net.weft.router.{Router};

fn main() {
    let api_v1 = Router.new();
    let app = Router.new().nest("/api/v1", api_v1);
    let _r = app;
    print("weft router ok\n");
}
```

## 路径模式与优先级 {#path-patterns-and-precedence}

| 片段语法 | 匹配规则 | 内部表示形式（私有 `Segment`） |
| --- | --- | --- |
| `/literal` | 精确匹配字面量片段 `"literal"` | `Segment.Static(Text)` |
| `/:name` | 任意单个非空片段，存入 `req.path_params["name"]` | `Segment.Param(Text)` |
| `/*name` | 尾部路径（一个或多个片段） | `Segment.Wildcard(Text)` |

- 通配符片段（`*name`）必须是模式的**最后一个**片段；将通配符放在中间会在注册路由时触发 panic。
- 静态片段优先级高于 `:param` 片段，后者又高于 `*wildcard` 片段。

`Router.route` 接受任意实现了 `Handler`（`core.net.weft.handler.Handler`）的类型：

```verum
mount core.net.http.{Method};
mount core.net.weft.router.{Router};

fn build_routes() -> Router {
    Router.new()
        .route("/users",        Method.Get, ListUsersHandler {})    // 精确匹配
        .route("/users/:id",    Method.Get, GetUserHandler {})      // 参数匹配
        .route("/users/admin",  Method.Get, GetAdminHandler {})     // 精确匹配胜出 :id
        .route("/static/*path", Method.Get, ServeStaticHandler {})  // 尾部通配符
}
```

`/users/admin` 会分派至 `GetAdminHandler` 而非 `GetUserHandler`。

## 方法感知派发 {#method-aware-dispatch}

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

- 上述五个简写方法直接转发至 `.route(pattern, Method.<X>, handler)`。对于 `Head`、`Options`、`Trace` 或 `Connect`，请使用 `.route(...)`。
- 为同一 `(pattern, method)` 注册第二个处理器会替换先前的条目。
- 路径对当前 HTTP 方法未匹配到任何处理器的请求，会依次穿透至嵌套子路由器以及 `.fallback(...)`。若既无匹配也无回退处理器，分派将返回 `WeftError.RouteNotFound`（HTTP 404）。
- 返回实现了 `IntoResponse` 的自定义错误的处理器，会在路由器边界通过 `into_route_result` 渲染响应；而 `WeftError` 变体（例如 `WeftError.Timeout`）则作为 `Result.Err(WeftError)` 向外传播，以便外层中间件对其进行分类处理。

:::note{title="macOS 原生分派说明"}
在 macOS 上，注册并分派多个返回自定义 `IntoResponse` 错误的不同处理器的原生 AOT 二进制文件目前可能会触发段错误（segmentation fault）；解释器能够正常执行这些分派。
:::

## 嵌套子路由器（`.nest()`） {#nesting-sub-routers-nest}

```verum
public fn nest(mut self, prefix: Text, inner: Router) -> Router;
```

`.nest(prefix, inner)` 将另一个 **`Router`** 挂载到 `prefix` 下，在分派给 `inner` 之前会从 `req.path` 中剥离 `prefix`：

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

- `prefix` 必须以 `/` 开头；诸如 `/api/v1/` 的尾部斜杠在注册时会被归一化为 `/api/v1`。
- 分派顺序为：首先查找主基数树，其次按注册顺序查找嵌套路由器（首个匹配的前缀胜出），最后回退至 `.fallback(...)`。

## 回退处理器（`.fallback()`） {#fallback-handlers-fallback}

```verum
public fn fallback<H: Handler + 'static>(mut self, handler: H) -> Router;
```

注册一个兜底处理器，当主树和任何嵌套路由器均未匹配时调用。未注册回退处理器时，未匹配的请求返回 `WeftError.RouteNotFound`。

## 挂载中间件层 {#attaching-middleware-layers}

中间件层通过 `ServiceBuilder`（以引用 `&L` 传入每一层）挂载，而不是通过 `Router` 上的方法：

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

### 将中间件限定在子树作用域内 {#scoping-middleware-to-a-sub-tree}

由于 `Router.nest(prefix, inner)` 要求 `inner: Router`（而非任意包装后的 `Handler`），要为路由作用域挂载中间件，要么在注册到子路由器之前先包装各个独立处理器，要么将层应用到整个路由器并在中间件层内部检查路径：

```verum
mount core.net.weft.router.{Router};
mount core.net.weft.service.{ServiceBuilder};
mount core.net.weft.spiffe.{SpiffeAuthLayer};
mount core.net.weft.tracing.{TracingLayer};

fn build_scoped_app<P: core.net.weft.spiffe.TrustBundleProvider + Send + Sync + 'static>(bundles: P) {
    let auth = SpiffeAuthLayer.jwt(bundles);

    // 直接包装 admin 处理器，然后将其挂载进 admin Router。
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

## 直接匹配（`match_request`） {#direct-matching-matchrequest}

```verum
public fn match_request(&self, req: &mut WeftRequest) -> Maybe<&RouteHandler>;
```

匹配成功时填充 `req.path_params`，并借用已注册的 `RouteHandler`（其 `Handler.handle` 返回 `Result<Response, WeftError>`）。

## 校验捕获的路径参数 {#validating-captured-path-parameters}

处理器接收 `req: WeftRequest`，并使用 `req.path_param(...)` / `core.net.weft.handler.{path_text, path_int}` 或 [`core.net.weft.refined_routes`](./refined_routes) 中带谓词检查的提取器 `refined_path_int` 与 `refined_path_text` 显式校验路径捕获参数。非法参数返回 `ExtractRejection`，并渲染为 HTTP `400 Bad Request`。

## 另请参阅 {#see-also}

- [Handler 与 FromRequest 提取器](./handler)
- [校验路径参数（`refined_routes`）](./refined_routes)
- [Service / Layer / ServiceBuilder](./service)
- [监听器（Listener）](./listener)
