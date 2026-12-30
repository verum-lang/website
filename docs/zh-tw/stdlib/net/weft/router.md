---
sidebar_position: 4
title: "Router — 基數樹分派器"
description: "支援靜態、參數與萬用字元區段的基數樹 HTTP 路由、剝除前綴的子路由器巢狀組合、後備處理器與中介層包裝。"
status: partial
status_detail: "core-tests/net/weft/router 已於直譯器下通過，涵蓋靜態路由、:param 與 *wildcard 擷取、HTTP 方法區分、巢狀組合與後備處理；原生 AOT 一致性另行追蹤。"
locale: "zh-tw"
canonicalId: "stdlib/net/weft/router"
canonicalSha256: "de30b8963b056c93"
slug: "/zh-tw/docs/stdlib/net/weft/router"
---

# `core.net.weft.router` {#core-net-weft-router}

`Router` 會在基數樹（radix tree）上依據方法與路徑區段比對連入的 HTTP 請求。由於 `Router` 實作了 `Handler`，路由器既可作為根 `WeftApp` 處理器，也可透過 `.nest()` 組合進上層路由器，或透過 `ServiceBuilder` 包裹中介層。

## 快速入門 {#quick-start}

組裝根 `Router`，並在路徑前綴下巢狀嵌入帶有版本的子路由器：

```verum
mount core.net.weft.router.{Router};

fn main() {
    let api_v1 = Router.new();
    let app = Router.new().nest("/api/v1", api_v1);
    let _r = app;
    print("weft router ok\n");
}
```

## 路徑模式與優先權 {#path-patterns-and-precedence}

| 區段語法 | 比對對象 | 內部表示法（私有 `Segment`） |
| --- | --- | --- |
| `/literal` | 精確字面區段 `"literal"` | `Segment.Static(Text)` |
| `/:name` | 任意單一非空區段，儲存於 `req.path_params["name"]` | `Segment.Param(Text)` |
| `/*name` | 尾隨路徑尾部（一或多個區段） | `Segment.Wildcard(Text)` |

- 萬用字元區段（`*name`）必須是模式的**最後一個**區段；將萬用字元置於中間會在註冊路由時觸發 panic。
- 靜態區段的優先權高於 `:param` 區段，而 `:param` 區段的優先權高於 `*wildcard` 區段。

`Router.route` 接受任何實作 `Handler`（`core.net.weft.handler.Handler`）的型別：

```verum
mount core.net.http.{Method};
mount core.net.weft.router.{Router};

fn build_routes() -> Router {
    Router.new()
        .route("/users",        Method.Get, ListUsersHandler {})    // 精確比對
        .route("/users/:id",    Method.Get, GetUserHandler {})      // 參數比對
        .route("/users/admin",  Method.Get, GetAdminHandler {})     // 精確比對勝過 :id
        .route("/static/*path", Method.Get, ServeStaticHandler {})  // 萬用字元尾部
}
```

`/users/admin` 會分派至 `GetAdminHandler` 而非 `GetUserHandler`。

## 方法感知分派 {#method-aware-dispatch}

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

- 這五個簡寫方法會直接轉發至 `.route(pattern, Method.<X>, handler)`。若需使用 `Head`、`Options`、`Trace` 或 `Connect`，請使用 `.route(...)`。
- 對相同的 `(pattern, method)` 註冊第二個處理器會取代先前的項目。
- 若請求的路徑找不到符合其 HTTP 方法的處理器，則會往下遞延至巢狀子路由器，接著再到 `.fallback(...)`。若無任何匹配亦無後備處理器，分派會回傳 `WeftError.RouteNotFound`（HTTP 404）。
- 回傳實作 `IntoResponse` 之自訂錯誤的處理器，會透過 `into_route_result` 在路由器邊界渲染其回應，而 `WeftError` 變體（例如 `WeftError.Timeout`）則會以 `Result.Err(WeftError)` 傳播，讓外層中介層能對其進行分類。

:::note{title="macOS 原生分派註記"}
在 macOS 上，註冊並分派多個各自回傳不同自訂 `IntoResponse` 錯誤的處理器之原生 AOT 二進位檔目前可能會遇到區段錯誤；直譯器則能正常執行這些分派。
:::

## 巢狀子路由器（`.nest()`） {#nesting-sub-routers-nest}

```verum
public fn nest(mut self, prefix: Text, inner: Router) -> Router;
```

`.nest(prefix, inner)` 會在 `prefix` 下掛載另一個 **`Router`**，並在分派至 `inner` 之前從 `req.path` 剝除 `prefix`：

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

- `prefix` 必須以 `/` 開頭；諸如 `/api/v1/` 的尾隨斜線在註冊時會正規化為 `/api/v1`。
- 分派順序為：優先檢查主基數樹，接著依註冊順序檢查巢狀路由器（第一個相符的前綴勝出），最後才是 `.fallback(...)`。

## 後備處理器（`.fallback()`） {#fallback-handlers-fallback}

```verum
public fn fallback<H: Handler + 'static>(mut self, handler: H) -> Router;
```

註冊一個兜底（catch-all）處理器，當主樹與任何巢狀路由器皆未匹配時呼叫。若未設定後備處理器，未匹配的請求會回傳 `WeftError.RouteNotFound`。

## 附加中介層 {#attaching-middleware-layers}

中介層是透過 `ServiceBuilder` 附加（以參考 `&L` 傳入每一層），而非透過 `Router` 上的方法：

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

### 將中介層作用域限定至子樹 {#scoping-middleware-to-a-sub-tree}

由於 `Router.nest(prefix, inner)` 要求 `inner: Router`（而非任意經過包裝的 `Handler`），若要附加路由作用域的中介層，請先包裝個別處理器再將其註冊至子路由器上，或將該層套用至整個路由器並在該中介層內部檢查路徑：

```verum
mount core.net.weft.router.{Router};
mount core.net.weft.service.{ServiceBuilder};
mount core.net.weft.spiffe.{SpiffeAuthLayer};
mount core.net.weft.tracing.{TracingLayer};

fn build_scoped_app<P: core.net.weft.spiffe.TrustBundleProvider + Send + Sync + 'static>(bundles: P) {
    let auth = SpiffeAuthLayer.jwt(bundles);

    // 直接包裝管理員處理器，再將其掛載至管理員 Router 內部。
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

## 直接比對（`match_request`） {#direct-matching-matchrequest}

```verum
public fn match_request(&self, req: &mut WeftRequest) -> Maybe<&RouteHandler>;
```

匹配成功時會填入 `req.path_params`，並借用已註冊的 `RouteHandler`（其 `Handler.handle` 回傳 `Result<Response, WeftError>`）。

## 驗證擷取的路徑參數 {#validating-captured-path-parameters}

處理器接收 `req: WeftRequest`，並使用 `req.path_param(...)` / `core.net.weft.handler.{path_text, path_int}` 或 [`core.net.weft.refined_routes`](./refined_routes) 中受述詞檢查的擷取器 `refined_path_int` 與 `refined_path_text` 明確驗證路徑擷取參數。無效參數會回傳 `ExtractRejection`，渲染為 HTTP `400 Bad Request`。

## 延伸閱讀 {#see-also}

- [Handler 與 FromRequest 擷取器](./handler)
- [驗證路徑參數（`refined_routes`）](./refined_routes)
- [Service / Layer / ServiceBuilder](./service)
- [Listener](./listener)
