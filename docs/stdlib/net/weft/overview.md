---
sidebar_position: 1
title: Weft — verifiable server framework
description: Service / Layer / Handler / Router, transports, refinement-typed routes, supervisor integration, deterministic simulation, WASM filters, and SPIFFE identity.
status: partial
status_detail: "Umbrella core-tests/net/weft and dedicated submodule suites (adaptive, arena_pool, backpressure, bufpool, connection, dst, error, h3_conversion, h3_priority, handler, health, http3, listener, refined_routes, router, service, spiffe, transport) pass under the interpreter; end-to-end native listener/shutdown serving and AOT parity require separate validation."
---

# `core.net.weft` — Weft Server Framework

Weft (**Ring 5 — domain** in `core/rings.toml`) is Verum's typed HTTP server and middleware framework. It combines composable `Service`/`Layer` pipelines and radix-tree routing with predicate-checked path validation (`refined_routes`), pure-Verum SPIFFE JWT-SVID and X.509-SVID authentication (`spiffe`), compiler-inferred computational properties on middleware, OTP-style supervision (`core.runtime.supervisor`), and cancellation-aware per-connection pipelines with nursery-scoped request timeouts (`core.net.weft.timeout`).

:::caution{title="Listener and shutdown coverage"}
Focused interpreter and native controls preserve stored state through `Shared<AtomicBool>` and `Shared<AtomicInt>`. These atomic checks do not establish a complete listener, cancellation, or shutdown lifecycle.

Interpreter HTTP controls cover binary responses, header deadlines, and cancellation before reading. Mutex guard lifetime remains incomplete, and native cancellation propagation and end-to-end serving require separate validation. Treat the APIs below as contracts subject to those limits; see [async backend coverage](/docs/stdlib/async#backend-coverage) and [guard lifetime](/docs/language/async-concurrency#mutex-rwlock).
:::

## Choosing a Weft component {#choosing-a-weft-component}

| Need | Submodule | Primary API |
| --- | --- | --- |
| Route HTTP methods, path parameters, nested prefixes, and fallbacks | `core.net.weft.router` | `Router`, `.route()`, `.get()`/`.post()`, `.nest()`, `.fallback()` |
| Validate path parameters against compile-time/runtime refinements | `core.net.weft.refined_routes` | `PathRefinement<T>`, `int_between`, `text_one_of`, `slug`, `refined_path_int` |
| Build typed handlers, extractors, and response payloads | `core.net.weft.{handler, response_ext, json_extractor}` | `Handler`, `WeftRequest`, `resp_ok`, `resp_text`, `resp_json`, `Json<T>` |
| Compose middleware layers, timeouts, and load shedding | `core.net.weft.{service, timeout, backpressure, adaptive}` | `Layer`, `ServiceBuilder`, `TimeoutLayer`, `LoadShedLayer`, `ConcurrencyLimitLayer`, `AdaptiveConcurrencyLayer` |
| Authenticate workloads with SPIFFE JWT-SVID / X.509-SVID | `core.net.weft.spiffe` | `SpiffeAuthLayer`, `TrustBundleProvider`, `validate_jwt_svid`, `validate_x509_svid` |
| Expose liveness/readiness probes and telemetry | `core.net.weft.{health, tracing, metrics}` | `Readiness`, `health_handlers`, `TracingLayer` |
| Test servers deterministically without real sockets or wall clocks | `core.net.weft.dst` | `TestClock`, `SeededRng`, `WeftSimulator` |

## Architectural pyramid

```text
+-------------------------------------------------------------+
| L6  APPLICATION       user code: handlers, DI, business     |
+-------------------------------------------------------------+
| L5  HANDLER / EXTRACT async fn(...) using [...] + extractors|
+-------------------------------------------------------------+
| L4  SERVICE           Service<Req, Resp> + Layer            |
+-------------------------------------------------------------+
| L3  PROTOCOL          HTTP/1.1 / HTTP/2 / HTTP/3 / WS / RPC |
+-------------------------------------------------------------+
| L2  CONNECTION        Transport + FSM + CancellationToken     |
+-------------------------------------------------------------+
| L1  TRANSPORT         TcpStream / TlsStream / QuicStream    |
+-------------------------------------------------------------+
| L0  REACTOR           IoEngine: io_uring / kqueue / IOCP    |
+-------------------------------------------------------------+
| S   SUPERVISION       supervisor-tree wraps L0..L5          |
+-------------------------------------------------------------+
```

Supervision (`S`) is orthogonal: any node from L0 (reactor) to L6 (application) can be a supervised child of an OTP tree declared in `fn main()`.

## Module map

All submodules below are re-exported from the `core.net.weft` umbrella (along with `core.net.http.{Response, StatusCode, Method, Headers, Version}`):

### Core request, routing & pipeline modules

| Submodule | Dedicated page | Key types & functions |
| --- | --- | --- |
| `core.net.weft.service` | [Service & Layer](./service) | `Service<Req, Resp>`, affine `Permit`, `ready()`, `Layer<Inner>`, `ServiceBuilder<S>`, `Identity` |
| `core.net.weft.error` | [Error model](./error) | `IntoResponse`, `WeftError`, `WeftErrorCategory`, `ExtractRejection` |
| `core.net.weft.handler` | [Handler & extractors](./handler) | `WeftRequest`, `Handler`, `Middleware`, affine `Next`, `catch_panic`, `FromRequest`, `PathParam<T>`, `QueryParam<T>`, `BodyBytes`, `BodyText`, `ClosureHandler` |
| `core.net.weft.router` | [Router](./router) | Radix-tree `Router`: `route()`, `get()`/`post()`/`put()`/`delete()`/`patch()`, `nest()`, `fallback()`, `match_request()` |
| `core.net.weft.refined_routes` | [Refined routes](./refined_routes) | `PathRefinement<T>`, `int_between`, `text_one_of`, `slug`, `refined_path_int`, `refined_path_text` |
| `core.net.weft.transport` | [Transport](./transport) | `WeftTransport`, `WeftReadError`, `WeftReadFuture<T>`, `read_until`, concrete `TcpStream` impl |
| `core.net.weft.connection` | [Connection](./connection) | `ConnectionConfig`, `ConnError`, HTTP/1.1 keep-alive / chunked pipeline (`serve_http1`) |
| `core.net.weft.listener` | [Listener](./listener) | `ListenerConfig`, `ConnectionRunner`, `PlainHttp1Runner`, `accept_loop`, `Server<H>` |
| `core.net.weft.backpressure` | [Backpressure](./backpressure) | `ConcurrencyLimitLayer`, `RateLimitLayer`, `LoadShedLayer`, `CoDelLayer`, `WfqLayer` |
| `core.net.weft.adaptive` | [Backpressure](./backpressure) | `AdaptiveConcurrencyLayer` (Vegas algorithm) |
| `core.net.weft.spiffe` | [SPIFFE identity](./spiffe) | `Principal`, `SpiffeAuthLayer<P>`, `TrustBundleProvider`, `AuthMode`, `AuthRejection`, `validate_jwt_svid`, `validate_jwt_svid_at`, `validate_x509_svid`, `validate_x509_svid_at` |
| `core.net.weft.dst` | [Simulation testing](./dst) | `TestClock`, `SeededRng`, `SimNetworkConfig`, `TaskSchedule`, `SimConfig`, `WeftSimulator` |

### Application, protocol, telemetry & resource modules

| Submodule | Role | Key public API |
| --- | --- | --- |
| `core.net.weft.app` | Supervised app builder | `WeftApp.new(handler)`, `with_max_connections`, `with_connection_config`, `bind(addr)`, `child_spec(name)` |
| `core.net.weft.response_ext` | Response builders | `resp_status`, `resp_ok`, `resp_text`, `resp_json`, `resp_not_found`, `resp_bad_request`, `resp_internal_error`, `resp_with_header`, `resp_with_body_text`, `resp_with_body_bytes` |
| `core.net.weft.json_extractor` | Typed JSON extraction | `Json<T>`, `JsonExtractorConfig`, `JsonDeserialize<T>`, `JsonExtractError`, `extract_json` |
| `core.net.weft.timeout` | Request deadlines | `TimeoutLayer.{ms, secs, new}`, `TimeoutHandler<H>` |
| `core.net.weft.tls` | TLS 1.3 serving | `TlsTransport`, `TlsHttp1Runner`, `Server<H>.serve_tls(cfg)` over `core.net.tls` |
| `core.net.weft.http2` | HTTP/2 cleartext / framing | `Http2Limits` (Rapid-Reset caps), `Http2cRunner<H>`, `Server<H>.serve_h2c(limits)` (prior-knowledge h2c scaffold; currently replies `501`) |
| `core.net.weft.http3` / `h3` | HTTP/3 & QUIC serving | `WeftQuicConfig`, `Http3WeftServer<H>`, `emit_streaming_response`, `WeftH3Config`, `WeftH3Server<H>`, `WeftH3RequestHandler<H>`, `h3_conversion`, `h3_priority` (`PrioritySlot`) |
| `core.net.weft.zero_rtt_gate` | 0-RTT replay defense | `ZeroRttGateLayer` (`ZeroRttPolicy.SafeMethodsOnly` by default: admits safe methods, rejects non-safe early-data requests with HTTP 425; `RejectAll` rejects all) |
| `core.net.weft.websocket` | WebSocket server | RFC 6455 handshake, continuation reassembly, auto-PONG, Close-echo, `WsServer<H>`, `WsHandler`, `WsSession` |
| `core.net.weft.rpc` | Connect / gRPC-compatible RPC | 17 status codes with HTTP mapping, `Router.rpc_unary(path, handler)` / `Router.rpc_unary_with_ct(...)` |
| `core.net.weft.health` | Liveness & readiness probes | `Readiness`, `ReadinessCheck`, `ReadinessFlag`, `LivenessHandler`, `ReadinessHandler`, `health_handlers(readiness)` |
| `core.net.weft.tracing` | Distributed tracing | W3C Trace Context propagation, `TracingLayer` |
| `core.net.weft.metrics` / `metrics_otlp` | Metrics & OTLP export | Prometheus-text registry, standard RPS / latency / connection metrics, OTLP/HTTP+JSON push exporter |
| `core.net.weft.arena_pool` | Per-request arena leases | `ArenaPool.acquire()` -> RAII `ArenaLease` resetting and advancing CBGR generation on drop |
| `core.net.weft.bufpool` | Fixed-slot byte slabs | `BufferPool`, affine `BufferHandle`, `build_iovecs()`, optional Linux `io_uring` fixed-buffer registration |
| `core.net.weft.io_uring_accept` | Accept strategy selection | `IoUringAcceptConfig`, `BlockingAcceptStrategy`, `MultiShotAcceptStrategy`, `select_accept_strategy` |
| `core.net.weft.wasm_filter` | WebAssembly filter hook | `WasmFilter.load_from_bytes` validates header length and Wasm magic and forwards requests; module execution and resource limits are not yet available |

For reverse-proxy resilience primitives (`UpstreamPool`, `ActiveHealthChecker`, `LbPool`, `CircuitBreakerLayer`, `RetryLayer`, `RateLimiter`), see [`core.net.proxy`](/docs/stdlib/proxy).

## Liveness and readiness (`core.net.weft.health`)

`health_handlers(readiness)` returns liveness and readiness handlers. Liveness returns HTTP 200 with body `ok`. Readiness returns HTTP 200 when every registered `ReadinessCheck` (`is_ready()`, `name()`) passes and every bound shutdown token is active; otherwise it returns HTTP 503 with each check's name and status in registration order (prefixed with `draining=true` during shutdown).

`readiness.add(check)` registers a dependency (the mutex is released before polling checks so suspended probes do not block registrations). `clone_handle()` shares state, and `bind_to_shutdown(&token)` immediately begins observing `token`.

## Quick start {#quick-start}

Construct typed responses, refined path validators, and middleware layers in-process without binding a live port:

```verum
mount core.net.weft.{
    StatusCode, resp_ok, resp_text, resp_json,
    TimeoutLayer, LoadShedLayer,
    int_between, text_one_of,
};

fn main() {
    let ok = resp_ok();
    let txt = resp_text("hello weft".clone());
    let json = resp_json("{\"status\":\"ready\"}".clone());
    assert(ok.is_success());
    assert_eq(txt.status_code(), StatusCode.ok());
    assert_eq(json.status_code().code(), 200);

    let ver_rule = text_one_of("version", ["v1", "v2"]);
    let id_rule = int_between("id", 1, 1_000_000);
    let _timeout = TimeoutLayer.ms(5_000);
    let _shed = LoadShedLayer.with_retry_after(5);
    let _ = (ver_rule, id_rule);
}
```

## Hello world

```verum
// Configure `[runtime] async_scheduler = "work_stealing"` in verum.toml.
mount core.net.weft.{Router, Method, WeftApp, WeftRequest, Handler, resp_ok, resp_text};
mount core.net.http.{Response, StatusCode};

type HelloHandler is ();
implement Handler for HelloHandler {
    type Error = StatusCode;
    async fn handle(&self, _req: WeftRequest) -> Result<Response, StatusCode> {
        Result.Ok(resp_ok())
    }
}

type EchoNameHandler is ();
implement Handler for EchoNameHandler {
    type Error = StatusCode;
    async fn handle(&self, req: WeftRequest) -> Result<Response, StatusCode> {
        match req.path_param(&"name") {
            Maybe.Some(name) => Result.Ok(resp_text(f"Hello, {name}!")),
            Maybe.None       => Result.Ok(resp_text("no name")),
        }
    }
}

async fn main() {
    let app = Router.new()
        .route("/", Method.Get, HelloHandler)
        .route("/hello/:name", Method.Get, EchoNameHandler);

    let outcome = match WeftApp.new(app).bind("0.0.0.0:8080") {
        Result.Ok(server) => server.serve().await,
        Result.Err(e)     => Result.Err(e),
    };
    if let Result.Err(e) = outcome {
        print(f"server stopped: {e}");
    }
}
```

:::note{title="Constructing HTTP responses in Weft"}
`core.net.weft` re-exports `core.net.http.{Response, StatusCode, Method, Headers, Version}`. Construct responses with `Response.new(status)` plus `.status(...)` / `.body(...)` / `.header(...)`, or with the `core.net.weft.response_ext` free functions (`resp_ok()`, `resp_text(body)`, `resp_json(body)`, `resp_status(status)`, `resp_with_header`, `resp_with_body_text`, `resp_with_body_bytes`). `Response` itself has no `Response.ok(...)` or `Response.text(...)` static constructors (do not confuse it with `core.net.h3.request.H3Response`).
:::

## REST API with DI, validation, and middleware

Compose `Layer` implementations around a `Router` with `.wrap(...)` (or `ServiceBuilder.new(router).layer(&layer).build()`, where `.layer` takes `&L` by reference):

```verum
// Configure `[runtime] async_scheduler = "work_stealing"` in verum.toml.
mount core.net.weft.*;
mount core.context.standard.Config;
mount core.database.postgres.{PgAdapter, PgConfig};

type UserId is Int where |n| { n >= 1 };

type ApiError is
    | NotFound
    | Validation(Text)
    | Internal(Text)
    | Unauthorized;

implement IntoResponse for ApiError {
    fn into_response(self) -> Response {
        match self {
            ApiError.NotFound      => resp_not_found(),
            ApiError.Validation(m) => resp_with_body_text(resp_bad_request(), m),
            _                      => resp_internal_error(),
        }
    }
}

type GetUserHandler is ();

implement Handler for GetUserHandler {
    type Error = ApiError;
    async fn handle(&self, req: WeftRequest) -> Result<Response, ApiError> {
        let raw_id = match req.path_param_int(&"id") {
            Maybe.Some(n) if n >= 1 => n,
            _ => return Result.Err(ApiError.Validation("id must be >= 1")),
        };
        let id: UserId = raw_id;
        // Serialize response JSON via `resp_json(...)` (`Json<T>` is a
        // `FromRequest` input extractor, not a response wrapper).
        Result.Ok(resp_json(f"{{\"id\":{id}}}"))
    }
}

// Provide `Config` at the application root (for example, `provide Config = ...;`)
// before invoking `serve_api().await`.
async fn serve_api() -> Result<(), Text> using [Config] {
    let pg_cfg = PgConfig.new(
        Config.get_or("db.host", "localhost"),
        5432,
        Config.get_or("db.user", "app"),
        Config.get_or("db.password", ""),
        Config.get_or("db.name", "app"),
    );
    let _db = match PgAdapter.connect(&pg_cfg) {
        Result.Ok(conn) => conn,
        Result.Err(e)   => return Result.Err(f"postgres connect failed: {e}"),
    };

    let router = Router.new()
        .route("/users/:id", Method.Get, GetUserHandler);

    let tracing = TracingLayer.new();
    let timeout = TimeoutLayer.ms(5_000);
    let shed = LoadShedLayer.with_retry_after(5);
    let app = shed.wrap(timeout.wrap(tracing.wrap(router)));

    match WeftApp.new(app).bind("0.0.0.0:8080") {
        Result.Ok(server) => server.serve().await,
        Result.Err(e)     => Result.Err(e),
    }
}
```

## Five distinguishing capabilities

### 1. Refinement-typed path validation

`core.net.weft.refined_routes` pairs `PathRefinement<T>` rules (`int_between`, `text_one_of`, `slug`, or custom predicates) with `refined_path_int` and `refined_path_text`:

```verum
mount core.net.weft.{
    WeftRequest, Response, ExtractRejection,
    text_one_of, int_between, refined_path_text, refined_path_int,
};

type ValidApiVersion is Text where |s| { s == "v1" || s == "v2" || s == "v3" };
type UserId is Int where |n| { n >= 1 && n <= 1_000_000_000 };

async fn get_user(req: WeftRequest) -> Result<Response, ExtractRejection> {
    let ver_rule = text_one_of("version", ["v1", "v2", "v3"]);
    let id_rule  = int_between("id", 1, 1_000_000_000);
    let version: ValidApiVersion = refined_path_text(&req, &ver_rule)?;
    let id: UserId               = refined_path_int(&req, &id_rule)?;
    serve_user(version, id).await
}
```

### 2. Property-checked middleware

Computational properties (`Pure`, `IO`, `Async`, `Fallible`, `Mutates`, `Spawns`, `FFI`) are inferred by the compiler. Middleware composition logic such as `TracingLayer.wrap` stays `Pure` — performing hidden I/O inside `wrap` expands its computational property set and is caught at compile time.

### 3. Request arena leases and fixed buffer pools

- **`ArenaPool`**: `ArenaPool.acquire()` returns an `ArenaLease` whose `arena_mut()` borrows the arena for the lease lifetime. Dropping a lease resets used bytes, advances its CBGR generation, and returns it to the free list (or frees burst arenas above capacity).
- **`BufferPool`**: owns a fixed, zero-initialized byte slab (positive slot count, each slot ≥ 4096 bytes) and hands out affine `BufferHandle` leases (`acquire()` returns `Maybe.None` when exhausted; dropping returns the slot). `handle.slot()` reports byte offset and length, `handle.write_at(data)` copies into the slot, and `build_iovecs()` returns descriptors in ascending offset order for fixed-buffer I/O.

### 4. Supervision tree as the root architecture

`core.runtime.supervisor` provides OTP strategies (`OneForOne`, `OneForAll`, `RestForOne`) with typed `ChildSpec` definitions, avoiding ad-hoc panic recovery around worker loops (`JoinError.Panicked`).

### 5. Cancellation-bounded connections and nursery-scoped timeouts {#5-nursery-scoped-connections}

Accepted connections run in spawned per-connection tasks that share the listener's `CancellationToken` and drain flag across every read deadline, while per-request `TimeoutLayer` (`core.net.weft.timeout`) executes handlers inside a `core.async.nursery` scope so request deadlines interrupt child tasks cleanly.

## Performance targets

| Workload | Target |
| --- | --- |
| Plaintext RPS (1 core, 1 conn) | >= 180k RPS |
| Plaintext RPS (56 core, 5000 conn) | >= 20 M RPS |
| Echo TCP latency p50 / p99 | <= 20 µs / <= 80 µs |
| TLS 1.3 handshake (cold) | <= 2.5 ms |
| TLS 1.3 resumption (0-RTT) | <= 500 µs |
| HTTP/2 multiplex (1000 streams) | >= 1.5 M req/s |
| WebSocket fan-out (100k subs, 1 msg/sec) | <= 50 ms p99 end-to-end |
| Memory per idle connection | <= 8 KB |
| Graceful restart under 1M req/s | 0 dropped |

## Conformance status

The Weft umbrella suite and its 11 per-submodule suites are tracked under [core-tests/net/weft](https://github.com/verum-lang/verum/tree/main/core-tests/net/weft) (**partial** — interpreter conformance passes across umbrella and per-submodule suites; end-to-end native serving and AOT parity require separate validation). See the [networking verification guide](/docs/verification/networking) for per-backend and per-protocol limits.

## Tier-0 interpreter networking note

The interpreter exposes `__tcp_*_raw` and `__udp_*_raw` intrinsics backed by OS sockets in a synthetic-fd registry for simple Tier-0 scripts. The full Weft stack through `core.net.tcp` and the async I/O engine targets AOT compilation; Tier-0 syscall emulation (`accept4`/`read`/`write` through `syscall_raw`) is not available.

## See also

- [Service / Layer / ServiceBuilder](./service)
- [Handler & FromRequest extractors](./handler)
- [Router](./router)
- [Validating path parameters](./refined_routes)
- [Backpressure & load shedding](./backpressure)
- [`core.net.proxy`](/docs/stdlib/proxy)
- [`core.net.quic`](/docs/stdlib/net/quic/), [`core.net.tls13`](/docs/stdlib/net/tls/), [`core.net.http2`](/docs/stdlib/http2), [`core.net.http3`](/docs/stdlib/net/http3/)
