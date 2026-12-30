---
sidebar_position: 4
title: Router — radix-tree dispatcher
description: Radix-tree HTTP routing with static, parameterized, and wildcard segments, prefix-stripping sub-router nesting, fallback handlers, and middleware wrapping.
status: partial
status_detail: "core-tests/net/weft/router passes under the interpreter covering static routes, :param and *wildcard captures, HTTP method discrimination, nesting, and fallbacks; native AOT parity is tracked separately."
---

# `core.net.weft.router`

`Router` matches incoming HTTP requests by method and path segments on a radix tree. Because `Router` implements `Handler`, a router can serve as the root `WeftApp` handler, be composed into parent routers via `.nest()`, or be wrapped with middleware via `ServiceBuilder`.

## Quick start {#quick-start}

Assemble a root `Router` and nest a versioned sub-router under a path prefix:

```verum
mount core.net.weft.router.{Router};

fn main() {
    let api_v1 = Router.new();
    let app = Router.new().nest("/api/v1", api_v1);
    let _r = app;
    print("weft router ok\n");
}
```

## Path patterns and precedence

| Segment syntax | Matches | Internal representation (private `Segment`) |
| --- | --- | --- |
| `/literal` | Exact literal segment `"literal"` | `Segment.Static(Text)` |
| `/:name` | Any single non-empty segment, stored in `req.path_params["name"]` | `Segment.Param(Text)` |
| `/*name` | Trailing path tail (one or more segments) | `Segment.Wildcard(Text)` |

- A wildcard segment (`*name`) must be the **last** segment of the pattern; placing a wildcard in the middle panics when registering the route.
- Static segments take precedence over `:param` segments, which take precedence over `*wildcard` segments.

`Router.route` accepts any type implementing `Handler` (`core.net.weft.handler.Handler`):

```verum
mount core.net.http.{Method};
mount core.net.weft.router.{Router};

fn build_routes() -> Router {
    Router.new()
        .route("/users",        Method.Get, ListUsersHandler {})    // exact
        .route("/users/:id",    Method.Get, GetUserHandler {})      // param
        .route("/users/admin",  Method.Get, GetAdminHandler {})     // exact beats :id
        .route("/static/*path", Method.Get, ServeStaticHandler {})  // wildcard tail
}
```

`/users/admin` dispatches to `GetAdminHandler` rather than `GetUserHandler`.

## Method-aware dispatch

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

- The five shorthand methods forward directly to `.route(pattern, Method.<X>, handler)`. Use `.route(...)` for `Head`, `Options`, `Trace`, or `Connect`.
- Registering a second handler for the same `(pattern, method)` replaces the previous entry.
- A request whose path matches no handler for its HTTP method falls through to nested routers and then to `.fallback(...)`. Without a match or fallback, dispatch returns `WeftError.RouteNotFound` (HTTP 404).
- Handlers returning a custom error implementing `IntoResponse` render their response at the router boundary via `into_route_result`, while `WeftError` variants (such as `WeftError.Timeout`) propagate as `Result.Err(WeftError)` so outer middleware can classify them.

:::note{title="macOS native dispatch note"}
On macOS, a native AOT binary that registers and dispatches multiple distinct handlers returning custom `IntoResponse` errors can currently hit a segmentation fault; the interpreter executes those dispatches cleanly.
:::

## Nesting sub-routers (`.nest()`)

```verum
public fn nest(mut self, prefix: Text, inner: Router) -> Router;
```

`.nest(prefix, inner)` mounts another **`Router`** under `prefix`, stripping `prefix` from `req.path` before dispatching to `inner`:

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

- `prefix` must begin with `/`; trailing slashes such as `/api/v1/` are normalized to `/api/v1` at registration.
- Dispatch order is: main radix tree first, then nested routers in registration order (first matching prefix wins), then `.fallback(...)`.

## Fallback handlers (`.fallback()`)

```verum
public fn fallback<H: Handler + 'static>(mut self, handler: H) -> Router;
```

Registers a catch-all handler invoked when neither the main tree nor any nested router matches. Without a fallback, unmatched requests return `WeftError.RouteNotFound`.

## Attaching middleware layers

Middleware layers attach via `ServiceBuilder` (passing each layer by reference `&L`), never via a method on `Router`:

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

### Scoping middleware to a sub-tree

Because `Router.nest(prefix, inner)` requires `inner: Router` (not an arbitrary wrapped `Handler`), attach route-scoped middleware either by wrapping individual handlers before registering them on the sub-router, or by applying the layer to the whole router and checking the path inside a middleware layer:

```verum
mount core.net.weft.router.{Router};
mount core.net.weft.service.{ServiceBuilder};
mount core.net.weft.spiffe.{SpiffeAuthLayer};
mount core.net.weft.tracing.{TracingLayer};

fn build_scoped_app<P: core.net.weft.spiffe.TrustBundleProvider + Send + Sync + 'static>(bundles: P) {
    let auth = SpiffeAuthLayer.jwt(bundles);

    // Wrap the admin handler directly, then mount it inside an admin Router.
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

## Direct matching (`match_request`)

```verum
public fn match_request(&self, req: &mut WeftRequest) -> Maybe<&RouteHandler>;
```

Populates `req.path_params` on a match and borrows the registered `RouteHandler` (whose `Handler.handle` returns `Result<Response, WeftError>`).

## Validating captured path parameters

Handlers take `req: WeftRequest` and validate path captures explicitly using `req.path_param(...)` / `core.net.weft.handler.{path_text, path_int}` or the predicate-checked extractors `refined_path_int` and `refined_path_text` in [`core.net.weft.refined_routes`](./refined_routes). Invalid parameters return `ExtractRejection`, which renders as HTTP `400 Bad Request`.

## See also

- [Handler & FromRequest extractors](./handler)
- [Validating path parameters (`refined_routes`)](./refined_routes)
- [Service / Layer / ServiceBuilder](./service)
- [Listener](./listener)
