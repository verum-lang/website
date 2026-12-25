---
sidebar_position: 4
title: Router — 基數樹分派器
description: "基於基數樹的 O(k) 路徑比對。靜態／參數／萬用字元區段。具備前綴剝除的子路由器巢狀組合。方法感知分派。由 SMT 驗證的精化型別參數單調性。"
locale: "zh-tw"
canonicalId: "stdlib/net/weft/router"
canonicalSha256: "866282ccd5c454aa"
slug: "/zh-tw/docs/stdlib/net/weft/router"
---

# `core.net.weft.router` {#core-net-weft-router}

路由器會依 HTTP 方法與路徑區段比對每個請求。它本身實作了 `Handler`，因此 Router 可透過 `.nest()` 組合於另一個 Router 內部、可由 `.layer()` 包裹，也可作為根 `WeftApp` 處理器。

原始碼：`core/net/weft/router.vr`。

## 路徑模式 {#path-patterns}

共有三種區段型別：

| 形式 | 比對方式 | 儲存格式 |
|---|---|---|
| `/literal` | 完全比對 `"literal"` | `Segment.Static(Text)` |
| `/:name` | 任一單一區段 | `Segment.Param(Text)` |
| `/*name` | 尾部（一或多個區段） | `Segment.Wildcard(Text)` |

萬用字元必須是模式的**最後一個**區段。位於中間的萬用字元會在執行 `Router.route` 時觸發編譯期 panic。

靜態區段的優先權高於 `:param`，而 `:param` 的優先權高於 `*wildcard`。在靜態區段中，最長的精確比對勝出——這正是標準的基數樹消歧規則。

```verum
let app = Router.new()
    .route("/users",          Method.Get, list_users)        // 精確比對
    .route("/users/:id",      Method.Get, get_user)          // 參數比對
    .route("/users/admin",    Method.Get, get_admin_user)    // 精確比對勝出
    .route("/static/*path",   Method.Get, serve_static);     // 萬用字元
```

`/users/admin` 會比對到 `get_admin_user`，而不是 `get_user(/users/:id)`。

## 方法感知分派 {#method-aware-dispatch}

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

這五個方法捷徑是 `.route(pattern, Method.X, handler)` 的語法糖。針對帶條件的 `PUT` 或 `OPTIONS` 處理，請直接使用 `.route`。

為既有的 HTTP 方法與路徑登錄處理器會取代該項目。若請求的 HTTP 方法沒有對應項目，則會繼續比對巢狀路由器與已設定的備援處理器。若無任何比對或備援項目，分派會回傳 `WeftError.RouteNotFound`。

處理器可回傳實作 `IntoResponse` 的自訂錯誤型別。預設情況下，路由器會回傳該實作產生的回應，包含其狀態碼與主體。回傳 `WeftError.Timeout` 的處理器會將該錯誤保留給分派呼叫端。在 macOS 上，登錄並分派多個此類處理器的原生程式可能會以區段錯誤（segmentation fault）終止。直譯器則會回傳個別回應。

## 巢狀組合 — `.nest()` {#nesting-nest}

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

路徑前綴會在內部路由器看見請求前遭到**剝除**——`list_users_v1` 看見的路徑是 `/users`，與內部模式相符。

巢狀登錄順序很重要：**第一個**比對到的巢狀前綴會勝出。系統會先檢查主樹；僅在主樹未命中時才執行巢狀樹；最後若所有樹皆未比對成功，則執行 `.fallback`。

巢狀前綴必須：

- 以 `/` 開頭，
- 不以 `/` 結尾（根路徑 `/` 為特例除外）。

`/api/v1/` 會在登錄時被正規化為 `/api/v1`。

## 備援處理 — `.fallback()` {#fallback-fallback}

```verum
public fn fallback<H: Handler + 'static>(mut self, handler: H) -> Router
```

當沒有任何路由符合時的萬用備援。典型用法如下：

```verum
let app = Router.new()
    .get("/", index)
    .nest("/api", api_router)
    .fallback(serve_static);  // 最後手段：嘗試提供靜態檔案
```

若未設定 `.fallback`，未比對到的請求會收到 `WeftError.RouteNotFound`，並呈現為 404 Not Found。

## 層級掛載 {#layer-attachment}

Router 本身即為一個 `Handler`，因此：

```verum
// `layer` 屬於 `ServiceBuilder`，而非 `Router` — 路由器是最內層的服務，
// 由建構器在外層包裹它。已依 `core/net/weft/service.vr`
// （`ServiceBuilder.new / layer / build`）與 `core/net/weft/timeout.vr`
// 中的範例驗證。
let router = Router.new()
    .get("/", index);

let app = ServiceBuilder.new(router)
    .layer(TracingLayer.new())     // 最外層優先；包裹整個路由器
    .layer(TimeoutLayer.ms(5000))
    .layer(RateLimitLayer.new(1000, 100))    // rps, burst
    .build();
```

你也可以將層級掛載**於個別子路由器上**：

```verum
let admin_router = Router.new()
    .get("/dashboard", admin_dashboard);

let admin = ServiceBuilder.new(admin_router)
    // 使用 `jwt` 或 `mtls`；並不存在 `admin_only` — 作用域隔離是透過下方的
    // `nest` 實現，而非透過該層。
    .layer(SpiffeAuthLayer.jwt(admin_secret()))
    .build();

let routes = Router.new()
    .nest("/admin", admin)        // 驗證僅套用於 /admin/*
    .nest("/api", public_api);

let app = ServiceBuilder.new(routes)
    .layer(TracingLayer.new())    // 追蹤套用於所有路由
    .build();
```

## `match_request` — 直接比對 API {#matchrequest-direct-matching-api}

```verum
public fn match_request(&self, req: &mut WeftRequest)
    -> Maybe<&RouteHandler>
```

成功比對會填入 `req.path_params`，並從路由器借用已登錄的 `RouteHandler`。其 `Handler.handle` 方法會回傳 `Result<Response, WeftError>`。

## 精化型別路由 {#refinement-typed-routes}

這是最具代表性的核心功能。路由可在其參數上宣告型別層級的限制，而編譯器會在型別檢查期間證明處理器簽章與 URL 模式相容。

```verum
type ValidApiVersion is Text where |s| {
    s == "v1" || s == "v2" || s == "v3"
};

type UserId is Int where |n| { n >= 1 && n <= 1_000_000_000 };

async fn get_user(
    PathParam(version): PathParam<ValidApiVersion>,
    PathParam(id): PathParam<UserId>,
) -> Json<User> {
    // SMT 已證明：version 屬於 v1/v2/v3 之一，
    // id 位於 [1, 10^9] 之間。可證明防禦性檢查是不必要的。
}

let app = Router.new()
    .route("/api/:version/users/:id", Method.Get, get_user);
```

若你忘記更新 `ValidApiVersion` 以加入 `"v4"`，路由 `/api/v4/users/42` 會回傳 400（違反精化條件）。若你為 `/api/:version/users/:id` 登錄了一個預期 `PathParam<DifferentRefinement>` 的處理器，編譯器會拒絕該登錄並附上由 SMT 推導出的反例。

這正是**單調精化組合**（monotonic refinement composition）規則：

1. **窄化（Narrowing）**：僅當 `Q ⊆ P`（SMT 證明蘊含關係）時，處理器參數 `P` 才接受提取器值 `Q`。
2. **寬化（Widening）**：若無明確的 `refinement_cast`（罕見，用於舊系統互通）則禁止。
3. **鏈結（Chain）**：提取器 → 中介軟體窄化 → 處理器參數 —— SMT 會遍歷整條鏈結。
4. **SMT 預算**：每個義務皆設有 `@verify` 逾時上限（預設 `static` 為 200 ms、`fast` 模式為 20 ms、`thorough` 為 5 s）。
5. **快取**：結果會進行記憶化快取，使重複建置能重複使用證明。

語言精化系統與路由器之間的橋接機制請參閱 [refined_routes](./refined_routes)。

## 編譯期決策樹 {#compile-time-decision-tree}

未來強化方向：透過 `meta fn` 在編譯期將路由模式集合轉換為靜態決策樹。其結果是一個常數 `dispatch` 函式，並編譯為跳躍表（jump table）—— 執行期零雜湊表查詢、每次請求零配置。

```verum
@const
fn build_router(routes: List<RouteSpec>) -> CompiledRouter {
    // 經 SMT 檢查是否具歧義。輸出為靜態分派樹。
}

meta fn expand_router_macro(input: tt) -> TokenStream
    using [AstAccess, TypeInfo, CompileDiag]
{
    let routes = parse_route_list(input)?;
    verify_no_ambiguities(&routes)?;       // SMT：是否有任何模式重疊？
    verify_handler_signatures(&routes)?;   // SMT：提取器是否為路由精化條件的超集合？
    let static_table = build_router(routes);
    quote {
        const COMPILED_ROUTER: CompiledRouter = ${lift(static_table)};
        fn dispatch(req: Request) -> Response { COMPILED_ROUTER.dispatch(req) }
    }
}
```

編譯期路由編譯目前尚未實作；執行期路由採用上述的基數樹。

## 狀態 {#status}

- **實作**：已完成（基數樹、nest、fallback、layer）。
- **一致性**：`router_basic` 與 `router_nest` 測試通過。
- **編譯期分派**：已編譯的分派樹尚未實作。
- **效能**：查詢依循基數樹並取決於比對的路徑區段數。本 API 參考文件未訂定可攜的延遲上限。

## 相關文件 {#related-documentation}

- [處理器與提取器](./handler)
- [Service / Layer / ServiceBuilder](./service)
- [精化型別路由](./refined_routes)
- [監聽器](./listener)
