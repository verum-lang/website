---
sidebar_position: 4
title: "Router — 기수 트리 디스패처"
description: "기수 트리 기반의 O(k) 경로 매칭. 정적 / 매개변수 / 와일드카드 세그먼트. 접두사 제거를 포함한 하위 라우터 중첩. 메서드 인식 디스패치. SMT로 검증된 정제 타입 매개변수 단조성."
locale: "ko"
canonicalId: "stdlib/net/weft/router"
canonicalSha256: "866282ccd5c454aa"
slug: "/ko/docs/stdlib/net/weft/router"
---

# `core.net.weft.router` {#core-net-weft-router}

라우터는 HTTP 메서드와 경로 세그먼트를 기준으로 각 요청을 매칭합니다. 라우터 자체가 `Handler`를 구현하므로 `.nest()`를 통해 다른 라우터 내부에 합성하거나, `.layer()`로 감싸거나, 루트 `WeftApp` 핸들러로 사용할 수 있습니다.

소스: `core/net/weft/router.vr`.

## 경로 패턴 {#path-patterns}

세 가지 세그먼트 타입이 있습니다:

| 형식 | 매칭 대상 | 저장 형태 |
|---|---|---|
| `/literal` | `"literal"`과 정확히 일치 | `Segment.Static(Text)` |
| `/:name` | 임의의 단일 세그먼트 | `Segment.Param(Text)` |
| `/*name` | 꼬리 부분(하나 이상의 세그먼트) | `Segment.Wildcard(Text)` |

와일드카드는 패턴의 **마지막** 세그먼트여야 합니다. 중간에 위치한 와일드카드는 컴파일 타임 `Router.route` 패닉을 발생시킵니다.

정적 세그먼트는 `:param`보다 우선순위가 높고, `:param`은 `*wildcard`보다 우선순위가 높습니다. 정적 세그먼트 내에서는 가장 긴 정확한 일치가 우선하며, 이는 표준 기수 트리(radix-tree) 모호성 해소 방식입니다.

```verum
let app = Router.new()
    .route("/users",          Method.Get, list_users)        // 정확 일치
    .route("/users/:id",      Method.Get, get_user)          // 매개변수
    .route("/users/admin",    Method.Get, get_admin_user)    // 정확 일치가 우선
    .route("/static/*path",   Method.Get, serve_static);     // 와일드카드
```

`/users/admin`은 `get_user(/users/:id)`가 아니라 `get_admin_user`와 매칭됩니다.

## 메서드 인식 디스패치 {#method-aware-dispatch}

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

다섯 가지 메서드 단축 함수는 `.route(pattern, Method.X, handler)`에 대한 문법적 편의 기능입니다. 조건부 `PUT`이나 `OPTIONS` 처리를 위해서는 `.route`를 직접 사용하십시오.

기존 메서드와 경로에 핸들러를 등록하면 해당 항목이 교체됩니다. 메서드 항목이 없는 요청은 중첩된 라우터와 설정된 폴백(fallback)으로 계속 전달됩니다. 일치하는 항목이나 폴백이 없으면 디스패치는 `WeftError.RouteNotFound`를 반환합니다.

핸들러는 `IntoResponse`를 구현하는 자체 오류 타입을 반환할 수 있습니다. 기본적으로 라우터는 해당 구현이 생성한 응답(상태 코드와 본문 포함)을 그대로 반환합니다. `WeftError.Timeout`을 반환하는 핸들러는 디스패치 호출자에게 해당 오류를 보존합니다. macOS에서는 이러한 핸들러를 여러 개 등록하고 디스패치하는 네이티브 프로그램이 세그멘테이션 폴트(segmentation fault)로 종료될 수 있습니다. 인터프리터는 개별 응답을 정상적으로 반환합니다.

## 중첩 — `.nest()` {#nesting-nest}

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

내부 라우터가 요청을 보기 전에 경로 접두사가 **제거**됩니다. 따라서 `list_users_v1`은 내부 패턴과 일치하도록 경로를 `/users`로 인식합니다.

중첩 등록 순서가 중요합니다. **가장 먼저** 매칭되는 중첩 접두사가 선택됩니다. 주 트리가 먼저 확인되고, 주 트리에서 미스(miss)가 난 경우에만 중첩 라우터가 실행되며, 어떤 트리에서도 일치하지 않으면 마지막으로 `.fallback`이 실행됩니다.

중첩 접두사는 다음 조건을 만족해야 합니다:

- `/`로 시작해야 하며,
- `/`로 끝나지 않아야 합니다(단, 루트 `/`는 예외입니다).

`/api/v1/`은 등록 시 `/api/v1`으로 정규화됩니다.

## 폴백 — `.fallback()` {#fallback-fallback}

```verum
public fn fallback<H: Handler + 'static>(mut self, handler: H) -> Router
```

일치하는 라우트가 없을 때 호출되는 포괄 처리기(catch-all)입니다. 일반적인 사용 예는 다음과 같습니다:

```verum
let app = Router.new()
    .get("/", index)
    .nest("/api", api_router)
    .fallback(serve_static);  // 최후의 수단: 정적 파일 서빙 시도
```

`.fallback`이 없으면 매칭되지 않은 요청은 `WeftError.RouteNotFound`를 받게 되며 이는 404 Not Found로 렌더링됩니다.

## 레이어 연결 {#layer-attachment}

라우터 자체가 `Handler`이므로 다음과 같이 구성할 수 있습니다:

```verum
// `layer`는 `Router`가 아니라 `ServiceBuilder`에 속합니다. 라우터가 가장 안쪽 서비스이고
// 빌더가 이를 감쌉니다. `core/net/weft/service.vr`(`ServiceBuilder.new / layer / build`) 및
// `core/net/weft/timeout.vr`의 실행 예제를 기준으로 검증되었습니다.
let router = Router.new()
    .get("/", index);

let app = ServiceBuilder.new(router)
    .layer(TracingLayer.new())     // 가장 바깥쪽 먼저; 전체 라우터를 감쌈
    .layer(TimeoutLayer.ms(5000))
    .layer(RateLimitLayer.new(1000, 100))    // rps, burst
    .build();
```

**개별 하위 라우터**에도 레이어를 적용할 수 있습니다:

```verum
let admin_router = Router.new()
    .get("/dashboard", admin_dashboard);

let admin = ServiceBuilder.new(admin_router)
    // `jwt` 또는 `mtls`를 사용합니다. `admin_only`는 없으며 범위 지정은
    // 레이어가 아니라 아래의 `nest`가 수행합니다.
    .layer(SpiffeAuthLayer.jwt(admin_secret()))
    .build();

let routes = Router.new()
    .nest("/admin", admin)        // 인증은 /admin/*에만 적용됨
    .nest("/api", public_api);

let app = ServiceBuilder.new(routes)
    .layer(TracingLayer.new())    // 추적은 모든 경로에 적용됨
    .build();
```

## `match_request` — 직접 매칭 API {#matchrequest-direct-matching-api}

```verum
public fn match_request(&self, req: &mut WeftRequest)
    -> Maybe<&RouteHandler>
```

매칭에 성공하면 `req.path_params`를 채우고 라우터에서 등록된 `RouteHandler`를 대여합니다. `Handler.handle` 메서드는 `Result<Response, WeftError>`를 반환합니다.

## 정제 타입 라우트 {#refinement-typed-routes}

핵심 기능입니다. 라우트는 매개변수에 타입 수준의 제약을 선언할 수 있으며, 컴파일러는 타입 검사 시점에 핸들러 시그니처가 URL 패턴과 호환되는지 증명합니다.

```verum
type ValidApiVersion is Text where |s| {
    s == "v1" || s == "v2" || s == "v3"
};

type UserId is Int where |n| { n >= 1 && n <= 1_000_000_000 };

async fn get_user(
    PathParam(version): PathParam<ValidApiVersion>,
    PathParam(id): PathParam<UserId>,
) -> Json<User> {
    // SMT가 이미 version은 v1/v2/v3 중 하나이고 id는 [1, 10^9] 범위에 있음을
    // 증명했습니다. 방어적 검사는 증명 가능하게 불필요합니다.
}

let app = Router.new()
    .route("/api/:version/users/:id", Method.Get, get_user);
```

`"v4"`를 추가하기 위해 `ValidApiVersion`을 업데이트하는 것을 잊으면 `/api/v4/users/42` 라우트는 400(정제 조건 위반)을 반환합니다. `/api/:version/users/:id`에 `PathParam<DifferentRefinement>`를 기대하는 핸들러를 등록하면 컴파일러는 SMT가 도출한 반례와 함께 등록을 거부합니다.

이것이 **단조 정제 합성(monotonic refinement composition)** 규칙입니다:

1. **좁히기(Narrowing)**: 핸들러 매개변수 `P`는 `Q ⊆ P`(SMT가 함의를 증명)인 경우에만 추출기 값 `Q`를 허용합니다.
2. **넓히기(Widening)**: 명시적 `refinement_cast`(레거시 상호운용을 위해 드물게 사용) 없이는 금지됩니다.
3. **연쇄(Chain)**: 추출기 → 미들웨어 좁히기 → 핸들러 매개변수 — SMT가 이 연쇄 전체를 검증합니다.
4. **SMT 예산(budget)**: 각 검증 의무에는 `@verify` 타임아웃(기본 `static` 200 ms, `fast` 모드 20 ms, `thorough` 5 s)이 있습니다.
5. **캐싱**: 반복 빌드에서 증명을 재사용할 수 있도록 결과가 메모이제이션됩니다.

언어 정제 시스템과 라우터 사이의 브리지에 대해서는 [refined_routes](./refined_routes)를 참고하십시오.

## 컴파일 타임 결정 트리 {#compile-time-decision-tree}

향후 개선 사항입니다. 라우터 패턴 집합은 `meta fn`을 통해 컴파일 타임에 정적 결정 트리로 변환됩니다. 결과는 점프 테이블로 컴파일되는 상수 `dispatch` 함수가 되어, 런타임 해시 맵 조회와 요청당 할당이 전혀 발생하지 않습니다.

```verum
@const
fn build_router(routes: List<RouteSpec>) -> CompiledRouter {
    // 모호성에 대해 SMT 검사를 거칩니다. 출력은 정적 디스패치 트리입니다.
}

meta fn expand_router_macro(input: tt) -> TokenStream
    using [AstAccess, TypeInfo, CompileDiag]
{
    let routes = parse_route_list(input)?;
    verify_no_ambiguities(&routes)?;       // SMT: 겹치는 패턴이 있는지 검사
    verify_handler_signatures(&routes)?;   // SMT: 추출기가 라우트 정제의 상위 집합인지 검사
    let static_table = build_router(routes);
    quote {
        const COMPILED_ROUTER: CompiledRouter = ${lift(static_table)};
        fn dispatch(req: Request) -> Response { COMPILED_ROUTER.dispatch(req) }
    }
}
```

컴파일 타임 라우트 컴파일은 현재 구현되어 있지 않으며, 런타임 라우팅은 위에서 설명한 기수 트리를 사용합니다.

## 상태 {#status}

- **구현**: 완료(기수 트리, nest, fallback, layer).
- **적합성**: `router_basic` 및 `router_nest` 테스트 통과.
- **컴파일 타임 디스패치**: 컴파일된 디스패치 트리는 구현되어 있지 않습니다.
- **성능**: 조회는 기수 트리를 따르며 매칭된 경로 세그먼트에 의존합니다. 이 API 레퍼런스는 이식 가능한 지연 시간 상한을 규정하지 않습니다.

## 관련 문서 {#related-documentation}

- [핸들러 및 추출기](./handler)
- [Service / Layer / ServiceBuilder](./service)
- [정제 타입 라우트](./refined_routes)
- [리스너](./listener)
