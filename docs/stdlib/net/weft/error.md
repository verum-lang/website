---
sidebar_position: 6
title: Error model — IntoResponse, WeftError, ExtractRejection
description: Typed errors that always render via IntoResponse, with five-axis WeftErrorCategory classification driving retry, circuit-breaker, and load-shedding middleware.
status: partial
status_detail: "core-tests/net/weft/error and umbrella core-tests/net/weft pass under the interpreter covering WeftError, WeftErrorCategory, ExtractRejection, and IntoResponse; native AOT parity is tracked separately."
---

# `core.net.weft.error`

Weft's error model makes "every error renders to an HTTP response" a typed contract enforced at compile time via `IntoResponse`, paired with `WeftErrorCategory` so resilience layers classify failures consistently.

## Quick start {#quick-start}

Classify `WeftError` variants by policy category, HTTP status, retryability, and redacted public message:

```verum
mount core.net.weft.error.{WeftError, WeftErrorCategory};

fn main() {
    let timeout = WeftError.Timeout;
    assert_eq(timeout.category(), WeftErrorCategory.ErrTransient);
    assert(timeout.category().is_retryable());
    assert_eq(timeout.status().code(), 504);

    let internal = WeftError.Internal("db password leak");
    assert_eq(internal.category(), WeftErrorCategory.ErrPermanent);
    assert(!internal.category().is_retryable());
    assert(!internal.public_message().contains("password"));
    print(f"weft error ok: timeout={timeout.status().code()}, internal={internal.status().code()}\n");
}
```

## `IntoResponse` — every error renders

```verum
public type IntoResponse is protocol {
    fn into_response(self) -> Response;
    fn into_route_result(self) -> Result<Response, WeftError> {
        Result.Ok(self.into_response())
    }
};
```

Every `Handler.Error` associated type must implement `IntoResponse`. At the router boundary, the default `into_route_result` converts an application error into `Result.Ok(response)`. `WeftError` overrides `into_route_result` to preserve itself as `Result.Err(self)` so outer middleware (such as `TimeoutLayer`, `RetryLayer`, or `CircuitBreakerLayer`) can distinguish a framework timeout or overload from an application-level `409` or `422` response.

Built-in `IntoResponse` implementations cover common return types:

| Type | Rendered response |
| --- | --- |
| `Response` | Passed through unchanged |
| `StatusCode` | Empty response with that status (`resp_status(code)`) |
| `Text` | `200 OK` UTF-8 text response (`resp_text(text)`) |
| `()` | `200 OK` empty response (`resp_ok()`) |
| `WeftError` | `self.status()` + `self.public_message()` (preserved as `Result.Err` across route boundaries) |
| `ExtractRejection` | `413` for `PayloadTooLarge`, `400` for other variants + `self.public_message()` |

## `WeftErrorCategory` — five-axis policy taxonomy

```verum
public type WeftErrorCategory is
    | ErrTransient
    | ErrPermanent
    | ErrSecurity
    | ErrClient
    | ErrUpstream;

implement WeftErrorCategory {
    public fn default_status(&self) -> StatusCode;
    public fn is_retryable(&self) -> Bool;
}
```

| Variant | `Display` | `Debug` | Default status | Retryable | When |
| --- | --- | --- | --- | :---: | --- |
| `ErrTransient` | `"transient"` | `"ErrTransient"` | `503 Service Unavailable` | Yes | Capacity exhaustion, timeout, transient network blip |
| `ErrPermanent` | `"permanent"` | `"ErrPermanent"` | `500 Internal Server Error` | No | Internal invariant violation, unhandled state |
| `ErrSecurity` | `"security"` | `"ErrSecurity"` | `403 Forbidden` | No | Authentication or authorization failure — never echo internal details |
| `ErrClient` | `"client"` | `"ErrClient"` | `400 Bad Request` | No | Malformed client input or validation failure |
| `ErrUpstream` | `"upstream"` | `"ErrUpstream"` | `502 Bad Gateway` | Yes | Downstream service error or upstream transport failure |

`WeftErrorCategory` implements `Display`, `Debug`, `PartialEq`, `Eq`, `Copy`, and `Clone`, so categories can be formatted in logs/metrics and compared directly with `==` / `!=`.

Middleware layers in `core.net.proxy.{retry, circuit_breaker}` inspect `category()` directly:

- `RetryLayer` (`core.net.proxy.retry`) retries errors whose `category().is_retryable()` is `true` (`ErrTransient`, `ErrUpstream`) as well as HTTP `502`/`503`/`504` responses on idempotent or idempotency-keyed requests, avoiding wasteful retries on `400` client errors.
- `CircuitBreakerLayer` (`core.net.proxy.circuit_breaker`) counts only retryable errors (`ErrTransient`, `ErrUpstream`) and HTTP `502`/`503`/`504` responses toward tripping the breaker.

## `WeftError` — framework errors

```verum
public type WeftError is
    | BadRequest(Text)
    | RouteNotFound
    | MethodNotAllowed
    | ExtractionRejected(Text)
    | Timeout
    | Overloaded
    | UpstreamIo(Text)
    | Internal(Text);

implement WeftError {
    public fn category(&self) -> WeftErrorCategory;
    public fn status(&self) -> StatusCode;
    public fn public_message(&self) -> Text;
}
```

- `Timeout` maps to `ErrTransient` / HTTP `504`.
- `Overloaded` maps to `ErrTransient` / HTTP `503`.
- `Internal(detail)` maps to `ErrPermanent` / HTTP `500` and deliberately omits `detail` from `public_message()` so internal diagnostics do not leak to clients.
- `WeftError` implements `Display`, `Debug`, `PartialEq`, `Eq`, and `IntoResponse`.

## `ExtractRejection` — typed extractor failures

```verum
public type ExtractRejection is
    | MissingParam(Text)
    | InvalidParam { name: Text, value: Text, expected: Text }
    | MissingHeader(Text)
    | InvalidBody(Text)
    | PayloadTooLarge(Int)
    | MissingContext(Text);

implement ExtractRejection {
    public fn status(&self) -> StatusCode;
    public fn public_message(&self) -> Text;
}
```

`ExtractRejection` implements `IntoResponse` and `Debug`. `status()` maps `PayloadTooLarge` to HTTP `413` and all other variants to HTTP `400`, formatting structured details through `public_message()`. Note that `InvalidParam`'s named fields (`name`, `value`, `expected`) are private outside `core.net.weft`; external callers match with `InvalidParam { .. }` and inspect diagnostics via `public_message()`.

## Application-error pattern

Define domain errors implementing `IntoResponse` using the `core.net.weft.response_ext` builders (`resp_not_found`, `resp_bad_request`, `resp_internal_error`, `resp_status`, `resp_with_body_text`):

```verum
mount core.net.http.{Response, StatusCode};
mount core.net.weft.error.{IntoResponse};
mount core.net.weft.response_ext.{
    resp_not_found, resp_bad_request, resp_internal_error,
    resp_status, resp_with_body_text,
};

type ApiError is
    | NotFound(Text)
    | ValidationError(Text)
    | InternalError(Text)
    | Unauthorized;

implement IntoResponse for ApiError {
    fn into_response(self) -> Response {
        match self {
            ApiError.NotFound(what) =>
                resp_with_body_text(resp_not_found(), f"{what} not found"),
            ApiError.ValidationError(reason) =>
                resp_with_body_text(resp_bad_request(), reason),
            ApiError.InternalError(_detail) =>
                // Log `_detail` internally; return a generic body to the client.
                resp_with_body_text(resp_internal_error(), "internal error"),
            ApiError.Unauthorized =>
                resp_status(StatusCode.unauthorized()),
        }
    }
}
```

See [request deadlines](./service#set-a-request-deadline) for how `TimeoutLayer` preserves `WeftError` variants while rendering custom `IntoResponse` errors.

## `errdefer` for error-path cleanup

Use Verum's `errdefer` to run resource cleanup exclusively when a function exits with `Result.Err(...)`:

```verum
async fn acquire_and_process(pool: &Pool) -> Result<Data, PoolError> {
    let conn = pool.acquire().await?;
    errdefer { pool.release(conn); }
    let data = conn.query().await?;
    pool.release(conn);
    Result.Ok(data)
}
```

## See also

- [Service / Layer / ServiceBuilder](./service) — error propagation across layers and `TimeoutLayer`.
- [Handler & FromRequest extractors](./handler) — `ExtractRejection` and `JsonExtractError`.
- [Backpressure & load shedding](./backpressure) — `WeftError.Overloaded` and `category().is_retryable()`.
