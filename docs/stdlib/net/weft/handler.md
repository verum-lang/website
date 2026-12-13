---
sidebar_position: 3
title: Handler & FromRequest extractors
description: Convert Verum async functions into Services via typed extractors. PathParam<T>, QueryParam<T>, Json<T>, BodyText, BodyBytes — refinement-typed parsing in handler signatures.
---

# `core.net.weft.handler` + `core.net.weft.json_extractor`

The handler layer adapts async functions to request handling through
typed extractors.

Sources: `core/net/weft/handler.vr`,
`core/net/weft/json_extractor.vr`.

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
    public fn path_param(&self, name: &Text) -> Maybe<&Text>
    public fn path_param_int(&self, name: &Text) -> Maybe<Int>
    public fn query_param(&self, name: &Text) -> Maybe<Text>     // percent-decoded
    public fn header(&self, name: &Text) -> Maybe<&Text>
    public fn body_text(&self) -> Text                            // UTF-8 lossy
    public fn body_bytes(&self) -> &[Byte]
    public fn content_type(&self) -> Maybe<&Text>
    public fn to_http_request(&self, url: Text) -> HttpRequest    // for proxying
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
A middleware can return a response immediately or pass the request to
`next.call(req).await`. The latter consumes the continuation. A second call
on the same value is a type error.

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

Every extractor type implements `FromRequest`. The protocol is
asynchronous — a body-reading extractor can `await` the body buffer
to fill, and a context-extractor that fetches from a service may
make I/O calls.

The `Rejection` associated type must implement `IntoResponse`. This
is how malformed requests are converted into HTTP responses without
needing handler-author boilerplate — the framework auto-shortcuts
on `Err(rejection)`.

## Built-in extractors

### `PathParam<T>`

```verum
public type PathParam<T> is { value: T };

implement<T> PathParam<T> {
    public fn into_inner(self) -> T { self.value }
}
```

Used as a handler-argument type. Currently per-T monomorphisation
(`path_text` / `path_int`) is the canonical form; explicit type
arguments at call site (`PathParam.parse<T>(...)`) wait on a
compiler enhancement.

```verum
public fn path_text(req: &mut WeftRequest, name: &Text)
    -> Result<PathParam<Text>, ExtractRejection>;

public fn path_int(req: &mut WeftRequest, name: &Text)
    -> Result<PathParam<Int>, ExtractRejection>;
```

### `QueryParam<T>`

Same shape, query-string flavour:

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

implement FromRequest for BodyBytes {
    type Rejection = ExtractRejection;
    async fn from_request(req: &mut WeftRequest) -> Result<BodyBytes, ExtractRejection> {
        Ok(BodyBytes { inner: req.body.clone() })
    }
}
```

Renamed from a historic shorter name to avoid collision with the
stdlib alias for `List<Byte>`. The codegen variant table is keyed
by simple type name, so two stdlib types named identically would
shadow each other.

### `BodyText` — UTF-8 body

```verum
public type BodyText is { inner: Text };

implement FromRequest for BodyText {
    type Rejection = ExtractRejection;
    async fn from_request(req: &mut WeftRequest) -> Result<BodyText, ExtractRejection> {
        match Text.from_utf8(&req.body) {
            Ok(t)  => Ok(BodyText { inner: t }),
            Err(_) => Err(ExtractRejection.InvalidBody("non-UTF8 body")),
        }
    }
}
```

Validates UTF-8 at the framework boundary. Handlers receive `Text`
guaranteed-decoded.

### `Json<T>` — typed JSON body

Weft checks each request in this order.

1. **Content-Type check** — the default accepts `application/json` and
   `application/*+json`, including a media type with a `charset` parameter.
   A missing header yields `MissingContentType`. Other media types yield
   `WrongContentType`.
2. **Body-size cap** — caller-configured (default 1 MiB). Oversize
   returns `Err(PayloadTooLarge { len, cap })`.
3. **UTF-8 validation** — invalid sequences return
   `Err(InvalidUtf8 { offset })`.
4. **Syntax parse** — `core.encoding.json.parse`. Errors yield
   `Err(ParseError { json_err })`.
5. **Type-directed materialisation** — `T.from_json(value, path)`
   via the `JsonDeserialize<T>` protocol. Refinement-type violations
   bubble as `Err(RefinementViolation { reason, path })`.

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
        Ok(Json { inner: value })
    }
}
```

#### `JsonExtractorConfig`

The default accepts `application/json` and `application/*+json`, requires a
content-type header and limits the body to 1 MiB. Use `with_max_body_bytes`
to set a different limit. Use `relaxed_content_type()` when a missing header
should be accepted. Pass the configuration by value to `extract_json`. Its
three settings can be copied and reused across requests.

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

```verum
public type JsonExtractError is
    | MissingContentType
    | WrongContentType { actual: Text }
    | PayloadTooLarge { len: Int, cap: Int }
    | InvalidUtf8 { offset: Int }
    | ParseError { json_err: JsonError }
    | ShapeMismatch { reason: Text, path: Text }
    | RefinementViolation { reason: Text, path: Text };
```

Each variant has a default HTTP status:

- `MissingContentType / WrongContentType` -> 415 Unsupported Media Type
- `PayloadTooLarge` -> 413 Payload Too Large
- `InvalidUtf8 / ParseError / ShapeMismatch` -> 400 Bad Request
- `RefinementViolation` -> **422 Unprocessable Entity** (the request
  parsed structurally but did not satisfy a refinement predicate)

The 400-vs-422 distinction matters: clients should retry 400 with a
fixed structure but **not** 422 with the same data.

## Handler authoring — typical shape

```verum
async fn create_user(
    Json(input): Json<CreateUserInput>,    // body extractor
    Ctx(db): Ctx<Database>,                // DI extractor (when wired)
) -> Result<Json<User>, ApiError>
    using [Database]                       // context requirement
{
    input.validate().map_err(ApiError.Validation)?;
    let id = db.save(input.into_user()).await
        .map_err(|e| ApiError.Internal(f"{e}"))?;
    Ok(Json { inner: User { id, ..input.into_user() } })
}
```

The compiler does the heavy lifting:

- `Json<CreateUserInput>` — `from_request` runs the five gates.
- `Ctx<Database>` — context lookup against the active `provide` chain.
- `using [Database]` — `Database` capability flows through the call.
- `Result<Json<User>, ApiError>` — success serialised as JSON, error
  goes through `IntoResponse for ApiError`.

If you forget `using [Database]` and try to call `db.save(...)`,
the compiler rejects it. If `ApiError` does not implement
`IntoResponse`, the framework cannot construct the response — also
a compile error.

## `ClosureHandler<F>` — ad-hoc closures as handlers

```verum
public type ClosureHandler<F> is { f: F };

implement<F> Handler for ClosureHandler<F>
    where F: fn(WeftRequest) -> Result<Response, WeftError>
{
    async fn handle(&self, req: WeftRequest) -> Result<Response, WeftError> {
        (self.f)(req)
    }
}
```

Useful for tests and quick prototypes. Production handlers should
be named functions for traceability.

## Comparison with mainstream frameworks

| Aspect | Mainstream axum-style | Weft |
|---|---|---|
| Extractor mechanism | Trait `FromRequest` with macro magic | Protocol `FromRequest` plus `meta fn` |
| Refinement-typed params | Runtime newtype | `where`-clause SMT-verified |
| `Json<T>` typed errors | One variant `JsonRejection` | Seven variants, separate 400 / 413 / 415 / 422 |
| 422 for refinement violation | Manual | Automatic |
| Handler signature derives Service | Procedural macro | `meta fn Weft.handler(...)` |
| Effect-typed handler | None | `using [Database]` plus properties |

## Related documentation

- [Service / Layer / ServiceBuilder](./service)
- [Router](./router)
- [Refinement-typed routes](./refined_routes)
- [Error model](./error)
