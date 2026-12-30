---
sidebar_position: 4
title: "Router — 기수 트리 디스패처"
description: "정적, 매개변수 및 와일드카드 세그먼트, 접두사 제거 하위 라우터 중첩, 폴백 핸들러 및 미들웨어 래핑을 지원하는 기수 트리 기반 HTTP 라우팅."
status: partial
status_detail: "core-tests/net/weft/router가 인터프리터에서 통과하며 정적 라우트, :param 및 *wildcard 캡처, HTTP 메서드 구분, 중첩 및 폴백을 포괄합니다. 네이티브 AOT 동등성은 별도로 추적됩니다."
locale: "ko"
canonicalId: "stdlib/net/weft/router"
canonicalSha256: "de30b8963b056c93"
slug: "/ko/docs/stdlib/net/weft/router"
---

# `core.net.weft.router` {#core-net-weft-router}

`Router`는 기수 트리(radix tree) 위에서 HTTP 메서드와 경로 세그먼트를 기준으로 수신 요청을
매칭합니다. `Router`는 `Handler`를 구현하므로 루트 `WeftApp` 핸들러로 사용하거나,
`.nest()`를 통해 상위 라우터에 합성하거나, `ServiceBuilder`를 통해 미들웨어로 감쌀 수
있습니다.

## 빠른 시작 {#quick-start}

루트 `Router`를 조립하고 경로 접두사 아래에 버전이 지정된 하위 라우터를 중첩합니다:

```verum
mount core.net.weft.router.{Router};

fn main() {
    let api_v1 = Router.new();
    let app = Router.new().nest("/api/v1", api_v1);
    let _r = app;
    print("weft router ok\n");
}
```

## 경로 패턴과 우선순위 {#path-patterns-and-precedence}

| 세그먼트 구문 | 매칭 대상 | 내부 표현 (비공개 `Segment`) |
| --- | --- | --- |
| `/literal` | 정확한 리터럴 세그먼트 `"literal"` | `Segment.Static(Text)` |
| `/:name` | 비어 있지 않은 임의의 단일 세그먼트, `req.path_params["name"]`에 저장됨 | `Segment.Param(Text)` |
| `/*name` | 후행 경로 꼬리 부분(하나 이상의 세그먼트) | `Segment.Wildcard(Text)` |

- 와일드카드 세그먼트(`*name`)는 패턴의 **마지막** 세그먼트여야 합니다. 중간에 와일드카드를 배치하면 라우트 등록 시 패닉이 발생합니다.
- 정적 세그먼트는 `:param` 세그먼트보다 우선하며, `:param` 세그먼트는 `*wildcard` 세그먼트보다 우선합니다.

`Router.route`는 `Handler`(`core.net.weft.handler.Handler`)를 구현하는 모든 타입을 받습니다:

```verum
mount core.net.http.{Method};
mount core.net.weft.router.{Router};

fn build_routes() -> Router {
    Router.new()
        .route("/users",        Method.Get, ListUsersHandler {})    // 정확 일치
        .route("/users/:id",    Method.Get, GetUserHandler {})      // 매개변수
        .route("/users/admin",  Method.Get, GetAdminHandler {})     // 정확 일치가 :id보다 우선
        .route("/static/*path", Method.Get, ServeStaticHandler {})  // 와일드카드 꼬리
}
```

`/users/admin`은 `GetUserHandler` 대신 `GetAdminHandler`로 디스패치됩니다.

## 메서드 인식 디스패치 {#method-aware-dispatch}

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

- 다섯 가지 단축 메서드는 `.route(pattern, Method.<X>, handler)`로 직접 전달됩니다. `Head`, `Options`, `Trace` 또는 `Connect`에는 `.route(...)`를 사용하십시오.
- 동일한 `(pattern, method)`에 두 번째 핸들러를 등록하면 이전 항목을 대체합니다.
- 해당 HTTP 메서드에 대해 일치하는 핸들러가 없는 경로의 요청은 중첩된 라우터로 넘어가고, 이어서 `.fallback(...)`으로 전달됩니다. 일치 항목이나 폴백이 없으면 디스패치는 `WeftError.RouteNotFound` (HTTP 404)를 반환합니다.
- `IntoResponse`를 구현하는 커스텀 오류를 반환하는 핸들러는 `into_route_result`를 통해 라우터 경계에서 응답을 렌더링하는 반면, `WeftError` 배리언트(`WeftError.Timeout` 등)는 바깥쪽 미들웨어가 분류할 수 있도록 `Result.Err(WeftError)`로 전파됩니다.

:::note{title="macOS 네이티브 디스패치 참고"}
macOS에서 커스텀 `IntoResponse` 오류를 반환하는 서로 다른 여러 핸들러를 등록하고
디스패치하는 네이티브 AOT 바이너리는 현재 세그멘테이션 폴트가 발생할 수 있으며,
인터프리터에서는 이러한 디스패치가 깔끔하게 실행됩니다.
:::

## 하위 라우터 중첩 (`.nest()`) {#nesting-sub-routers-nest}

```verum
public fn nest(mut self, prefix: Text, inner: Router) -> Router;
```

`.nest(prefix, inner)`는 `prefix` 아래에 다른 **`Router`**를 마운트하며, `inner`로
디스패치하기 전에 `req.path`에서 `prefix`를 제거합니다:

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

- `prefix`는 `/`로 시작해야 하며, `/api/v1/`처럼 뒤에 붙은 슬래시는 등록 시 `/api/v1`로 정규화됩니다.
- 디스패치 순서는 주 기수 트리가 먼저이고, 그다음 등록 순서대로 중첩된 라우터(첫 번째 일치 접두사가 우선), 마지막으로 `.fallback(...)`입니다.

## 폴백 핸들러 (`.fallback()`) {#fallback-handlers-fallback}

```verum
public fn fallback<H: Handler + 'static>(mut self, handler: H) -> Router;
```

주 트리와 중첩된 어떤 라우터도 일치하지 않을 때 호출되는 포괄 핸들러를 등록합니다.
폴백이 없으면 일치하지 않는 요청은 `WeftError.RouteNotFound`를 반환합니다.

## 미들웨어 계층 연결하기 {#attaching-middleware-layers}

미들웨어 계층은 `Router`의 메서드가 아니라 `ServiceBuilder`를 통해(각 계층을 참조 `&L`로 전달) 연결합니다:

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

### 하위 트리에 미들웨어 범위 지정하기 {#scoping-middleware-to-a-sub-tree}

`Router.nest(prefix, inner)`는 임의의 래핑된 `Handler`가 아니라 `inner: Router`를
요구하므로, 라우트 범위 미들웨어는 하위 라우터에 등록하기 전에 개별 핸들러를 감싸거나
전체 라우터에 계층을 적용한 뒤 미들웨어 계층 내부에서 경로를 검사하는 방식으로 연결하십시오:

```verum
mount core.net.weft.router.{Router};
mount core.net.weft.service.{ServiceBuilder};
mount core.net.weft.spiffe.{SpiffeAuthLayer};
mount core.net.weft.tracing.{TracingLayer};

fn build_scoped_app<P: core.net.weft.spiffe.TrustBundleProvider + Send + Sync + 'static>(bundles: P) {
    let auth = SpiffeAuthLayer.jwt(bundles);

    // admin 핸들러를 직접 감싼 뒤 admin Router 내부에 마운트합니다.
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

## 직접 매칭 (`match_request`) {#direct-matching-matchrequest}

```verum
public fn match_request(&self, req: &mut WeftRequest) -> Maybe<&RouteHandler>;
```

일치 시 `req.path_params`를 채우고 등록된 `RouteHandler`(`Handler.handle`이 `Result<Response, WeftError>`를 반환)를 대여합니다.

## 캡처된 경로 매개변수 검증하기 {#validating-captured-path-parameters}

핸들러는 `req: WeftRequest`를 받아 `req.path_param(...)` / `core.net.weft.handler.{path_text, path_int}`
또는 [`core.net.weft.refined_routes`](./refined_routes)의 술어 검사 추출기
`refined_path_int` 및 `refined_path_text`를 사용하여 경로 캡처를 명시적으로 검증합니다.
유효하지 않은 매개변수는 `ExtractRejection`을 반환하며, 이는 HTTP `400 Bad Request`로 렌더링됩니다.

## 함께 보기 {#see-also}

- [Handler 및 FromRequest 추출기](./handler)
- [경로 매개변수 검증 (`refined_routes`)](./refined_routes)
- [Service / Layer / ServiceBuilder](./service)
- [리스너(Listener)](./listener)
