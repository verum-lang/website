---
sidebar_position: 4
title: Router — 基数树派发器
description: 基于基数树的 O(k) 路径匹配。静态 / 参数 / 通配符片段。带前缀剥离的子路由器嵌套。方法感知派发。由 SMT 验证的精化类型化参数单调性。
locale: "zh"
canonicalId: "stdlib/net/weft/router"
canonicalSha256: "866282ccd5c454aa"
slug: "/zh/docs/stdlib/net/weft/router"
---

# `core.net.weft.router` {#core-net-weft-router}

路由器按 HTTP 方法和路径片段匹配每个请求。它自身也实现了 `Handler`，因此 Router 可以通过 `.nest()` 组合在另一个 Router 内部、可以通过 `.layer()` 进行包装，也可以作为根 `WeftApp` 处理器。

源码：`core/net/weft/router.vr`。

## 路径模式 {#path-patterns}

共有三种片段类型：

| 形式 | 匹配规则 | 存储形式 |
|---|---|---|
| `/literal` | 精确匹配 `"literal"` | `Segment.Static(Text)` |
| `/:name` | 任意单个片段 | `Segment.Param(Text)` |
| `/*name` | 尾部（一个或多个片段） | `Segment.Wildcard(Text)` |

通配符必须是模式的**最后一个**片段。位于中间的通配符会在编译期触发 `Router.route` panic。

静态片段优先级高于 `:param`，后者又高于 `*wildcard`。在静态片段中，最长的精确匹配胜出——这是标准的基数树消歧规则。

```verum
let app = Router.new()
    .route("/users",          Method.Get, list_users)        // 精确匹配
    .route("/users/:id",      Method.Get, get_user)          // 参数匹配
    .route("/users/admin",    Method.Get, get_admin_user)    // 精确匹配胜出
    .route("/static/*path",   Method.Get, serve_static);     // 通配符匹配
```

`/users/admin` 匹配 `get_admin_user`，而不是 `get_user(/users/:id)`。

## 方法感知派发 {#method-aware-dispatch}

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

这五个方法快捷方式只是 `.route(pattern, Method.X, handler)` 的语法糖。对于带条件的 `PUT` 或 `OPTIONS` 处理，请直接使用 `.route`。

为已存在的方法和路径注册处理器会替换该条目。若请求的方法没有对应条目，则会继续匹配嵌套路由器以及已配置的回退处理器。若均无匹配且未配置回退，派发会返回 `WeftError.RouteNotFound`。

处理器可以返回实现 `IntoResponse` 的自定义错误类型。默认情况下，路由器返回该实现生成的响应，包括其状态码与响应体。返回 `WeftError.Timeout` 的处理器会为派发调用方保留该错误。在 macOS 上，注册并派发多个此类处理器的原生程序可能会因段错误（segmentation fault）终止。解释器则会返回各个独立的响应。

## 嵌套 — `.nest()` {#nesting-nest}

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

在内部路由器看到请求之前，路径前缀会被**剥离**——`list_users_v1` 看到的路径是 `/users`，与内部模式相匹配。

嵌套注册顺序很重要：**第一个**匹配的嵌套前缀胜出。主路由树优先检查；仅当主树未命中时才运行嵌套路由器；最后若所有树均未匹配，则运行 `.fallback`。

嵌套前缀必须：

- 以 `/` 开头，
- 不以 `/` 结尾（根路径 `/` 属于特例除外）。

`/api/v1/` 会在注册时被规范化为 `/api/v1`。

## 回退 — `.fallback()` {#fallback-fallback}

```verum
public fn fallback<H: Handler + 'static>(mut self, handler: H) -> Router
```

当没有任何路由匹配时的兜底处理。典型用法：

```verum
let app = Router.new()
    .get("/", index)
    .nest("/api", api_router)
    .fallback(serve_static);  // 最后手段：尝试提供静态文件
```

若没有 `.fallback`，未匹配的请求将得到 `WeftError.RouteNotFound`，并渲染为 404 Not Found。

## 层挂载 {#layer-attachment}

Router 本身就是一个 `Handler`，因此：

```verum
// `layer` 属于 `ServiceBuilder`，而不属于 `Router` —— 路由器是
// 最内层的服务，而构建器将其包装起来。已对照
// `core/net/weft/service.vr`（`ServiceBuilder.new / layer / build`）及
// `core/net/weft/timeout.vr` 中的完整示例核实。
let router = Router.new()
    .get("/", index);

let app = ServiceBuilder.new(router)
    .layer(TracingLayer.new())     // 最外层优先；包装整个路由器
    .layer(TimeoutLayer.ms(5000))
    .layer(RateLimitLayer.new(1000, 100))    // rps, burst
    .build();
```

你也可以在**单个子路由器**上挂载层：

```verum
let admin_router = Router.new()
    .get("/dashboard", admin_dashboard);

let admin = ServiceBuilder.new(admin_router)
    // `jwt` 或 `mtls`；不存在 `admin_only` —— 作用域由下方的
    // `nest` 限定，而非由层自身限定。
    .layer(SpiffeAuthLayer.jwt(admin_secret()))
    .build();

let routes = Router.new()
    .nest("/admin", admin)        // 认证仅应用于 /admin/*
    .nest("/api", public_api);

let app = ServiceBuilder.new(routes)
    .layer(TracingLayer.new())    // 追踪应用于所有路径
    .build();
```

## `match_request` — 直接匹配 API {#matchrequest-direct-matching-api}

```verum
public fn match_request(&self, req: &mut WeftRequest)
    -> Maybe<&RouteHandler>
```

成功匹配会填充 `req.path_params`，并从路由器借用已注册的 `RouteHandler`。其 `Handler.handle` 方法返回 `Result<Response, WeftError>`。

## 精化类型化路由 {#refinement-typed-routes}

核心杀手级特性。路由可以在其参数上声明类型级约束，而编译器会在类型检查阶段证明处理器签名与 URL 模式兼容。

```verum
type ValidApiVersion is Text where |s| {
    s == "v1" || s == "v2" || s == "v3"
};

type UserId is Int where |n| { n >= 1 && n <= 1_000_000_000 };

async fn get_user(
    PathParam(version): PathParam<ValidApiVersion>,
    PathParam(id): PathParam<UserId>,
) -> Json<User> {
    // SMT 已证明：version 为 v1/v2/v3 之一，
    // id 位于 [1, 10^9] 区间。防御性检查经证明是不必要的。
}

let app = Router.new()
    .route("/api/:version/users/:id", Method.Get, get_user);
```

如果你忘记更新 `ValidApiVersion` 以添加 `"v4"`，路由 `/api/v4/users/42` 会返回 400（精化违规）。如果你为 `/api/:version/users/:id` 注册了一个期望 `PathParam<DifferentRefinement>` 的处理器，编译器会给出一个由 SMT 推导出的反例并拒绝该注册。

这就是**单调精化组合（monotonic refinement composition）**规则：

1. **收窄（Narrowing）**：仅当 `Q ⊆ P`（SMT 证明蕴含关系）时，处理器参数 `P` 才接受提取器值 `Q`。
2. **放宽（Widening）**：除非显式使用 `refinement_cast`（极少见，用于遗留系统互操作），否则禁止放宽。
3. **链式传递（Chain）**：提取器 → 中间件收窄 → 处理器参数——SMT 沿整条链推导。
4. **SMT 预算**：每个验证义务都有一个 `@verify` 超时（默认 `static` 模式 200 ms、`fast` 模式 20 ms、`thorough` 模式 5 s）。
5. **缓存**：结果会被记忆化，使重复构建能够复用证明。

语言精化系统与路由器之间的桥梁请参阅 [refined_routes](./refined_routes)。

## 编译期决策树 {#compile-time-decision-tree}

一项未来增强特性：通过 `meta fn` 在编译期将路由模式集合转换为静态决策树。其结果是一个编译为跳转表的常量 `dispatch` 函数——零运行时哈希表查找，每个请求零分配。

```verum
@const
fn build_router(routes: List<RouteSpec>) -> CompiledRouter {
    // 经 SMT 检查是否存在二义性。输出为一棵静态派发树。
}

meta fn expand_router_macro(input: tt) -> TokenStream
    using [AstAccess, TypeInfo, CompileDiag]
{
    let routes = parse_route_list(input)?;
    verify_no_ambiguities(&routes)?;       // SMT：是否存在任意模式重叠？
    verify_handler_signatures(&routes)?;   // SMT：提取器是否为路由精化的超集？
    let static_table = build_router(routes);
    quote {
        const COMPILED_ROUTER: CompiledRouter = ${lift(static_table)};
        fn dispatch(req: Request) -> Response { COMPILED_ROUTER.dispatch(req) }
    }
}
```

编译期路由编译当前尚未实现；运行时路由使用上文所述的基数树。

## 状态 {#status}

- **实现**：已完成（基数树、nest、fallback、layer）。
- **一致性**：`router_basic` 与 `router_nest` 测试已通过。
- **编译期派发**：编译期派发树尚未实现。
- **性能**：查找沿基数树进行，取决于所匹配的路径片段。本 API 参考不提供可移植的延迟上界保证。

## 相关文档 {#related-documentation}

- [处理器与提取器](./handler)
- [Service / Layer / ServiceBuilder](./service)
- [精化类型化路由](./refined_routes)
- [监听器](./listener)
