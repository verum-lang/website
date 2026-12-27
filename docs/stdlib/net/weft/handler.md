---
sidebar_position: 3
title: Handler & FromRequest extractors
description: WeftRequest, Handler, Middleware, Next, catch_panic, FromRequest, and built-in extractors including PathParam<T>, QueryParam<T>, BodyBytes, BodyText, and Json<T>.
status: unverified
status_detail: "WeftRequest, Handler, Middleware, affine Next, catch_panic, FromRequest, and Json<T> extractors are implemented in core.net.weft.{handler, json_extractor}; no dedicated per-submodule conformance row exists in INVENTORY.md."
---

# `core.net.weft.handler` + `core.net.weft.json_extractor`

The handler layer defines the server-side request record, the `Handler`
and `Middleware` protocols, and typed request extractors.

Sources: `core/net/weft/handler.vr`,
`core/net/weft/json_extractor.vr`.

## Quick start {#quick-start}

Construct a `WeftRequest` in memory and inspect its percent-decoded query parameters and UTF-8 body helpers:

```verum
mount core.net.http.{Headers, Method};
mount core.net.weft.handler.{WeftRequest};

fn main() {
    let headers = Headers.new();
    let body: List<Byte> = b"hello weft".to_list();
    let req = WeftRequest.new(
        Method.Post,
        "/items",
        Maybe.Some("page=2&q=hello+world"),
        headers,
        body,
    );
    assert_eq(req.query_param(&"page"), Maybe.Some("2"));
    assert_eq(req.query_param(&"q"), Maybe.Some("hello world"));
    assert_eq(req.body_text(), "hello weft");
    assert_eq(req.body_bytes().len(), 10);
    print(f"weft handler ok: path={req.path}, body={req.body_text()}\n");
}
```

## `WeftRequest` — server-side enriched request

```verum
public type WeftRequest is {
    public method: Method,
    public path: Text,
    public raw_query: Maybe<Text>,
    public headers: Headers,
    public body: List<Byte>,
    public path_params: Map<Text, Text>,    // populated by router on match
    public peer_addr: Maybe<SocketAddr>,
};
```

All seven fields are public application data for adapters and middleware.
Callers can construct a request and update its fields. Request construction,
including a supplied `peer_addr`, establishes no authentication guarantee.
The router populates `path_params` after a successful match; the listener
populates `peer_addr` before invoking the handler.

### Convenience accessors

```verum
implement WeftRequest {
    public fn new(
        method: Method,
        path: Text,
        raw_query: Maybe<Text>,
        headers: Headers,
        body: List<Byte>,
    ) -> WeftRequest
    public fn with_peer(self, addr: SocketAddr) -> WeftRequest
    public fn path_param(&self, name: &Text) -> Maybe<&Text>
    public fn path_param_int(&self, name: &Text) -> Maybe<Int>
    public fn query_param(&self, name: &Text) -> Maybe<Text>     // percent-decoded
    public fn header(&self, name: &Text) -> Maybe<&Text>
    public fn body_text(&self) -> Text                            // UTF-8 lossy
    public fn body_bytes(&self) -> &[Byte]
    public fn content_type(&self) -> Maybe<&Text>
    public fn to_http_request(&self, url: Text) -> core.net.http.Request // for proxying
}
```

Choose the accessor according to the input your handler needs:

- `header` returns the first case-insensitive match. Use
  `headers.get_all` when validation needs every occurrence of a header.
- `query_param` returns the first matching value, percent-decoded with `+`
  converted to space. `raw_query` preserves the encoded query and the
  distinction between an absent query and an empty query.
- `body_text` replaces invalid UTF-8. The `body` field and `body_bytes`
  retain the bytes, including binary data.

`to_http_request(url)` uses the supplied destination URL and copies the
method, all headers in insertion order, and any non-empty binary body.
An empty Weft body produces an HTTP request with an absent body.

## `Handler` and middleware

A handler receives the request by value. Its associated error type must
implement `IntoResponse` and defaults to `WeftError`.

```verum
public type Handler is protocol {
    type Error: IntoResponse = WeftError;
    async fn handle(&self, req: WeftRequest) -> Result<Response, Self.Error>;
};

public type Middleware is protocol {
    async fn call(&self, req: WeftRequest, next: Next) -> Response;
};
```

Mount `Next`, `Middleware` and `catch_panic` from `core.net.weft.handler`.
`Next` is declared `public type affine Next`, so a middleware can return a
response immediately or pass the request to `next.call(req).await`. Calling
`next.call(req).await` consumes the continuation; a second call on the same
value is a type error.

- `Next.new` accepts an async function from `WeftRequest` to `Response`.
  Captured values travel with the continuation.
- `Next.from_handler(handler)` preserves a successful response and converts
  a handler error with `into_response()`.
- `catch_panic` awaits a zero-argument async function that returns a
  `Response`. Its result is `Result<Response, Text>`. A caught panic carries
  the panic message. The caller chooses the HTTP status and response body.

## `FromRequest` — typed extractor protocol

```verum
public type FromRequest is protocol {
    type Rejection;
    async fn from_request(req: &mut WeftRequest) -> Result<Self, Self.Rejection>;
};
```

Body extractors (`BodyBytes`, `BodyText`, `Json<T>`) implement `FromRequest`.
The protocol is asynchronous so extractors can await asynchronous body
processing or service lookups.

The built-in rejection types render directly into HTTP responses:
`ExtractRejection` implements `IntoResponse`, and `JsonExtractError`
provides `into_response(self) -> Response`. Handlers call `from_request`
(or a named helper function) on the request and convert `Result.Err(rej)`
with `rej.into_response()`.

## Built-in extractors

### `PathParam<T>`

```verum
public type PathParam<T> is { value: T };

implement<T> PathParam<T> {
    public fn new(v: T) -> PathParam<T> { PathParam { value: v } }
    public fn into_inner(self) -> T { self.value }
}
```

Extract named path captures using the typed helper functions
`path_text` and `path_int`. For predicate-checked path captures, see
[Refinement-typed routes](./refined_routes).

```verum
public fn path_text(req: &mut WeftRequest, name: &Text)
    -> Result<PathParam<Text>, ExtractRejection>;

public fn path_int(req: &mut WeftRequest, name: &Text)
    -> Result<PathParam<Int>, ExtractRejection>;
```

### `QueryParam<T>`

Query-string parameters use `QueryParam<T>` (with `new` and `into_inner`)
and the corresponding helper functions:

```verum
public fn query_text(req: &mut WeftRequest, name: &Text)
    -> Result<QueryParam<Text>, ExtractRejection>;

public fn query_text_optional(req: &mut WeftRequest, name: &Text)
    -> Maybe<QueryParam<Text>>;

public fn query_int(req: &mut WeftRequest, name: &Text)
    -> Result<QueryParam<Int>, ExtractRejection>;
```

### `BodyBytes` — raw body

```verum
public type BodyBytes is { inner: List<Byte> };

implement BodyBytes {
    public fn into_inner(self) -> List<Byte> { self.inner }
    public fn as_slice(&self) -> &[Byte] { self.inner.as_slice() }
    public fn len(&self) -> Int { self.inner.len() }
}

implement FromRequest for BodyBytes {
    type Rejection = ExtractRejection;
    async fn from_request(req: &mut WeftRequest) -> Result<BodyBytes, ExtractRejection> {
        Result.Ok(BodyBytes { inner: req.body.clone() })
    }
}
```

Clones the raw request body without UTF-8 validation. Use `into_inner`,
`as_slice`, or `len` to inspect the extracted bytes.

### `BodyText` — UTF-8 body

```verum
public type BodyText is { inner: Text };

implement BodyText {
    public fn into_inner(self) -> Text { self.inner }
    public fn as_str(&self) -> &Text { &self.inner }
}

implement FromRequest for BodyText {
    type Rejection = ExtractRejection;
    async fn from_request(req: &mut WeftRequest) -> Result<BodyText, ExtractRejection> {
        match Text.from_utf8(req.body_bytes()) {
            Result.Ok(t)  => Result.Ok(BodyText { inner: t }),
            Result.Err(_) => Result.Err(ExtractRejection.InvalidBody("non-UTF8 body")),
        }
    }
}
```

Validates UTF-8 at the extraction boundary. Handlers receive valid `Text`,
accessible via `into_inner()` or `as_str()`.

### `Json<T>` — typed JSON body

Weft checks each request in this order.

1. **Content-Type check** — the default accepts `application/json` and
   `application/*+json`, including a media type with a `charset` parameter.
   A missing header yields `MissingContentType`. Other media types yield
   `WrongContentType`.
2. **Body-size cap** — caller-configured (default 1 MiB). Oversize
   returns `Result.Err(PayloadTooLarge { len, cap })`.
3. **UTF-8 validation** — invalid sequences return
   `Result.Err(InvalidUtf8 { offset })`.
4. **Syntax parse** — `core.encoding.json.parse`. Errors yield
   `Result.Err(ParseError { json_err })`.
5. **Type-directed materialisation** — `T.from_json(value, path)`
   via the `JsonDeserialize<T>` protocol. Refinement-type violations
   bubble as `Result.Err(RefinementViolation { reason, path })`.

For a request with an `application/json` header and the body `73`, awaiting
`Json<Int>.from_request` yields a value whose `into_inner()` returns `73`.
With a `text/plain` header, the same body yields `WrongContentType`.

```verum
public type Json<T> is { inner: T };

implement<T> Json<T> {
    public fn into_inner(self) -> T { self.inner }
    public fn as_ref(&self) -> &T { &self.inner }
}

implement<T> FromRequest for Json<T>
    where T: JsonDeserialize<T>
{
    type Rejection = JsonExtractError;
    async fn from_request(req: &mut WeftRequest) -> Result<Json<T>, JsonExtractError> {
        let value = extract_json<T>(req, JsonExtractorConfig.default())?;
        Result.Ok(Json { inner: value })
    }
}
```

#### `JsonExtractorConfig`

The default accepts `application/json` and `application/*+json`, requires a
content-type header and limits the body to 1 MiB. Use `with_max_body_bytes`
to set a different limit. Use `relaxed_content_type()` when a missing header
should be accepted. Pass the configuration by value to
`extract_json<T>(req: &WeftRequest, cfg: JsonExtractorConfig)`. Because
`JsonExtractorConfig` derives `Clone` and `Copy`, its settings can be
reused across requests.

```verum
mount core.net.weft.json_extractor.JsonExtractorConfig;

fn json_config() -> JsonExtractorConfig {
    JsonExtractorConfig.default().with_max_body_bytes(65536)
}
```

#### Implementing `JsonDeserialize<T>`

Weft supplies implementations for `Int`, `Float`, `Bool`, `Text`,
`List<T>` and `Maybe<T>`. Implement the protocol for an application type
to describe its JSON representation. The implementation owns the input
tree and the path used to report errors. Array elements receive paths
such as `$[2]`.

This type uses the built-in text decoder. A JSON string transfers its text
into the label. A different JSON shape returns an error at the caller's path.

```verum
mount core.encoding.json.JsonValue;
mount core.net.weft.json_extractor.{JsonDeserialize, JsonExtractError};

type Label is (Text);

implement JsonDeserialize<Label> for Label {
    fn from_json(value: JsonValue, path: Text) -> Result<Label, JsonExtractError> {
        let text = Text.from_json(value, path)?;
        Result.Ok(Label(text))
    }
}
```

#### `JsonExtractError` — typed rejection

All payload fields on `JsonExtractError` variants are `public`, so external
callers can pattern-match and inspect diagnostics directly. `JsonExtractError`
implements `Display`, `Debug`, `PartialEq`, and `Eq`:

```verum
public type JsonExtractError is
    | MissingContentType
    | WrongContentType { public actual: Text }
    | PayloadTooLarge { public len: Int, public cap: Int }
    | InvalidUtf8 { public offset: Int }
    | ParseError { public json_err: JsonError }
    | ShapeMismatch { public reason: Text, public path: Text }
    | RefinementViolation { public reason: Text, public path: Text };
```

```verum
mount core.net.weft.handler.WeftRequest;
mount core.net.weft.json_extractor.{extract_json, JsonExtractError, JsonExtractorConfig};

fn describe_rejection(req: &WeftRequest) -> Text {
    match extract_json<Int>(req, JsonExtractorConfig.default()) {
        Result.Ok(v) => f"ok:{v}",
        Result.Err(JsonExtractError.WrongContentType { actual }) => f"wrong-type:{actual}",
        Result.Err(JsonExtractError.InvalidUtf8 { offset }) => f"bad-utf8:{offset}",
        Result.Err(JsonExtractError.ParseError { json_err }) => f"json:{json_err.line}:{json_err.column}",
        Result.Err(other) => f"{other}",
    }
}
```

`JsonExtractError.into_response(self) -> Response` renders each variant as a
`text/plain; charset=utf-8` response with its default HTTP status:

- `MissingContentType / WrongContentType` -> 415 Unsupported Media Type
- `PayloadTooLarge` -> 413 Payload Too Large
- `InvalidUtf8 / ParseError / ShapeMismatch` -> 400 Bad Request
- `RefinementViolation` -> **422 Unprocessable Entity** (the request
  parsed structurally but did not satisfy a refinement predicate)

The 400-vs-422 distinction matters: clients should retry 400 with a
fixed structure but **not** 422 with the same data.

## Handler authoring — typical shape

Implement `Handler` on a handler type, run extractors inside `handle`,
and convert any rejection into an HTTP `Response`:

```verum
mount core.net.http.Response;
mount core.net.weft.error.{IntoResponse, WeftError};
mount core.net.weft.handler.{Handler, WeftRequest, path_int};
mount core.net.weft.json_extractor.{JsonExtractorConfig, extract_json};
mount core.net.weft.response_ext.resp_text;

type UpdateScoreHandler is ();

implement Handler for UpdateScoreHandler {
    type Error = WeftError;

    async fn handle(&self, mut req: WeftRequest) -> Result<Response, WeftError> {
        let user_id = match path_int(&mut req, &"id") {
            Result.Ok(p) => p.into_inner(),
            Result.Err(rej) => return Result.Ok(rej.into_response()),
        };
        let score = match extract_json<Int>(&req, JsonExtractorConfig.default()) {
            Result.Ok(v) => v,
            Result.Err(err) => return Result.Ok(err.into_response()),
        };
        Result.Ok(resp_text(f"updated user {user_id} to {score}"))
    }
}
```

Because `Handler.Error` has the `IntoResponse` bound, a handler may either
use the default `WeftError` or define a domain error type that implements
`IntoResponse`. Routers and `Next.from_handler` convert returned errors at
the HTTP boundary via `into_response()`.

## `ClosureHandler<F>` — ad-hoc closures as handlers

```verum
public type ClosureHandler<F> is { f: F };

implement<F> ClosureHandler<F> {
    public fn new(f: F) -> ClosureHandler<F> {
        ClosureHandler { f: f }
    }
}

implement<F> Handler for ClosureHandler<F>
    where F: fn(WeftRequest) -> Result<Response, WeftError>
{
    async fn handle(&self, req: WeftRequest) -> Result<Response, WeftError> {
        (self.f)(req)
    }
}
```

Useful for tests and quick prototypes when the handler body is synchronous.
Production handlers should implement `Handler` directly on named types for
async bodies, custom error types, and traceability.

## Comparison with mainstream frameworks

| Aspect | Mainstream axum-style | Weft |
|---|---|---|
| Extractor mechanism | `FromRequest` trait with tuple-handler impls | `FromRequest` protocol (`BodyBytes`, `BodyText`, `Json<T>`) plus named helpers (`path_text`, `path_int`, `query_*`, `extract_json`) |
| Refinement-typed params | Custom newtype wrappers | `PathRefinement<T>` (`refined_path_int`, `refined_path_text`) and `JsonExtractError.RefinementViolation` |
| `Json<T>` typed errors | Single rejection enum | Seven variants with distinct 400 / 413 / 415 / 422 status mappings |
| 422 for refinement violation | Manual status mapping | Built into `JsonExtractError.into_response()` |
| Middleware continuation | Function wrapper / `Next` struct | Affine `Next` type enforcing single consumption |
| Dependency injection | Extractor wrappers (`State<T>`, `Extension<T>`) | Explicit `using [...]` context clauses on Verum functions |

## Related documentation

- [Service / Layer / ServiceBuilder](./service)
- [Router](./router)
- [Refinement-typed routes](./refined_routes)
- [Error model](./error)
