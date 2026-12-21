---
sidebar_position: 1
title: Weft — verifiable server framework
description: Service / Layer / Handler / Router, transports, refinement-typed routes, supervisor integration, deterministic simulation, WASM filters, SPIFFE identity. Verum server framework.
---

# `core.net.weft`

Weft (from the weaver's *weft* — the cross-thread that binds the warp into
fabric) is the Verum server framework. It combines composable service layers
and routing with refinement-typed routes, computational-property checks on
middleware, dependent-typed protocol state machines, OTP-style supervision,
and structurally concurrent connection nurseries.

:::caution{title="Listener and shutdown coverage"}

Focused interpreter and native controls preserve the stored values through
`Shared<AtomicBool>` and `Shared<AtomicInt>`. These atomic checks do not
establish a complete listener, cancellation or shutdown lifecycle.

Interpreter HTTP controls cover binary responses, header deadlines and
cancellation before reading. Mutex guard lifetime remains incomplete, and
native cancellation propagation and end-to-end serving require separate
validation. Treat the APIs below as contracts subject to those limits; see
[async backend coverage](/docs/stdlib/async#backend-coverage) and
[guard lifetime](/docs/language/async-concurrency#mutex-rwlock).
:::

This page is the framework's navigational reference. Every section
maps a feature area to the `core/net/weft/*.vr` module that implements it.

## Architectural pyramid

```
+-------------------------------------------------------------+
| L6  APPLICATION       user code: handlers, DI, business     |
+-------------------------------------------------------------+
| L5  HANDLER / EXTRACT async fn(...) using [...] + extractors|
+-------------------------------------------------------------+
| L4  SERVICE           Service<Req, Resp> + Layer            |
+-------------------------------------------------------------+
| L3  PROTOCOL          HTTP/1.1 / HTTP/2 / HTTP/3 / WS / RPC |
+-------------------------------------------------------------+
| L2  CONNECTION        nursery wrapping Transport + FSM      |
+-------------------------------------------------------------+
| L1  TRANSPORT         TcpStream / TlsStream / QuicStream    |
+-------------------------------------------------------------+
| L0  REACTOR           IoEngine: io_uring / kqueue / IOCP    |
+-------------------------------------------------------------+
| S   SUPERVISION       supervisor-tree wraps L0..L5          |
+-------------------------------------------------------------+
```

Layer `S` is not another stratum but an orthogonal axis: any node
from L0 (reactor) to L6 (business) can be a supervised child of an
OTP tree. The tree is described declaratively in the root `fn main()`
and validated by types at compile time.

## Module map

| Module | File | Purpose |
|---|---|---|
| `service` | `core/net/weft/service.vr` | `Service<Req,Resp>` + `Layer<Inner>` + `ServiceBuilder<S>` + `Identity` layer. |
| `error` | `core/net/weft/error.vr` | `IntoResponse` protocol, `WeftError` taxonomy, `WeftErrorCategory`, `ExtractRejection`. |
| `response_ext` | `core/net/weft/response_ext.vr` | Free-function response builders: `resp_status`, `resp_ok`, `resp_text`, `resp_json`, `resp_not_found`, `resp_bad_request`, `resp_internal_error`, `resp_with_header`, `resp_with_body_text`, `resp_with_body_bytes`. |
| `handler` | `core/net/weft/handler.vr` | `WeftRequest`, `Handler` protocol, extractors (`PathParam<T>`, `QueryParam<T>`, `BodyBytes`, `BodyText`), `ClosureHandler`. |
| `json_extractor` | `core/net/weft/json_extractor.vr` | `Json<T>` extractor with five gates (content-type / size cap / UTF-8 / parse / materialise) plus `JsonDeserialize<T>` protocol. |
| `router` | `core/net/weft/router.vr` | Radix-tree router: `route()`, `get()`, `post()`, `put()`, `delete()`, `patch()`, `nest()`, `fallback()`. |
| `transport` | `core/net/weft/transport.vr` | `WeftTransport` byte-duplex protocol, `WeftReadError`, `WeftReadFuture<T>`, `read_until`, and blanket `TcpStream` impl. |
| `connection` | `core/net/weft/connection.vr` | Per-connection HTTP/1.1 pipeline (keep-alive, chunked input, deadlines, drain, `serve_http1`). |
| `listener` | `core/net/weft/listener.vr` | `Server<H>` plus accept loop, `ConnectionRunner` protocol, `PlainHttp1Runner`, `SO_REUSEPORT`, two-phase shutdown. |
| `io_uring_accept` | `core/net/weft/io_uring_accept.vr` | `IoUringAcceptConfig`, `IoUringAcceptStrategy`, `BlockingAcceptStrategy`, `MultiShotAcceptStrategy`, `select_accept_strategy`. |
| `app` | `core/net/weft/app.vr` | `WeftApp.new(handler).bind(addr)` plus `child_spec()` for supervisor integration. |
| `tls` | `core/net/weft/tls.vr` | `TlsTransport` + `TlsHttp1Runner` + `Server<H>.serve_tls(cfg)`, reusing `core.net.tls`. |
| `http2` | `core/net/weft/http2.vr` | `Http2Limits` (Rapid-Reset hard defaults), `Http2cRunner`, `Server.serve_h2c()`. |
| `http3` | `core/net/weft/http3.vr` | `WeftQuicConfig`, `Http3WeftServer<H>`, `emit_streaming_response`, post-quantum hybrid TLS defaults. |
| `h3` | `core/net/weft/h3.vr` | `WarpQuicConfig`, `WarpH3Server<H>`, `WarpRequestHandler<H>` — HTTP/3 server adapter over `core.net.h3.server`. |
| `h3_conversion` | `core/net/weft/h3_conversion.vr` | Transport-independent HTTP/3 conversion helpers (`h3_to_weft_request`, `weft_to_h3_response`, `error_to_h3_response`). |
| `h3_priority` | `core/net/weft/h3_priority.vr` | RFC 9218 Extensible Priorities — urgency 0..7 + incremental flag (`PrioritySlot`, `extract`, `header_is_valid`). |
| `zero_rtt_gate` | `core/net/weft/zero_rtt_gate.vr` | `ZeroRttGateLayer` applies a policy to requests marked as early data. Rejected requests receive HTTP 425 by default. Forwarded requests retain the inner handler's error type. |
| `websocket` | `core/net/weft/websocket.vr` | RFC 6455 full handshake, CONT re-assembly, auto-PONG, Close-echo, `WsServer<H>`. |
| `rpc` | `core/net/weft/rpc.vr` | Connect-RPC (wire-compatible with gRPC) — 17 status codes plus HTTP mapping plus `rpc_unary()`. |
| `arena_pool` | `core/net/weft/arena_pool.vr` | Per-request arena lease with RAII reset-on-drop; CBGR-backed O(1) generational invalidation. |
| `bufpool` | `core/net/weft/bufpool.vr` | Fixed-slot byte buffer pool (`BufferPool`, affine `BufferHandle`) with Linux `register_with_iouring` / `unregister_iouring` support and plain pool slots on other targets. |
| `backpressure` | `core/net/weft/backpressure.vr` | `ConcurrencyLimitLayer`, `RateLimitLayer`, `LoadShedLayer`, `CoDelLayer` (sojourn-time admission), tenant-fair `WfqLayer`. |
| `adaptive` | `core/net/weft/adaptive.vr` | `AdaptiveConcurrencyLayer` — Vegas algorithm port. |
| `timeout` | `core/net/weft/timeout.vr` | `TimeoutLayer.ms(N)` per-request deadline propagation. |
| `tracing` | `core/net/weft/tracing.vr` | W3C Trace Context propagation, `TracingLayer`. |
| `metrics` | `core/net/weft/metrics.vr` | Prometheus-text registry, standard RPS / latency-histogram / connection-count metrics. |
| `metrics_otlp` | `core/net/weft/metrics_otlp.vr` | OTLP/gRPC + OTLP/HTTP+JSON push exporter, tail-based sampling hooks, exemplar attach. |
| `health` | `core/net/weft/health.vr` | Liveness, registered readiness checks and shutdown tokens. |
| `refined_routes` | `core/net/weft/refined_routes.vr` | `PathRefinement<T>` plus factories (`int_between`, `text_one_of`, `slug`) and extractors (`refined_path_int`, `refined_path_text`). |
| `spiffe` | `core/net/weft/spiffe.vr` | `Principal`, `SpiffeAuthLayer<P>` (JWT / mTLS), `TrustBundleProvider`. |
| `dst` | `core/net/weft/dst.vr` | Deterministic Simulation Testing primitives — `TestClock`, `SeededRng`, `SimNetworkConfig`, `TaskSchedule`, `WeftSimulator`. |
| `wasm_filter` | `core/net/weft/wasm_filter.vr` | `WasmFilter.load_from_bytes` checks the minimum header length and Wasm magic. The layer counts invocations and forwards each request to its inner handler, preserving its error type. Module execution and resource-limit enforcement are unavailable. |

**Total:** 33 weft submodules re-exported by `core/net/weft/mod.vr`, plus `core/net/proxy/` — the L7
reverse-proxy kit (see below).

## Liveness and readiness

`health_handlers(readiness)` creates a liveness handler and a readiness handler. Liveness returns HTTP 200 with `ok`. Readiness returns 200 when all registered checks succeed and every bound cancellation token is active. It returns 503 when a check fails or shutdown begins.

Register a dependency with `readiness.add(check)`. The check implements `ReadinessCheck`, with `is_ready()` for its current state and `name()` for diagnostics. A readiness response samples each check once. Its text body lists the name and result of each check in registration order. A check added during a probe takes part in the next probe. The registry releases its mutex before invoking checks, so a suspended application check can coexist with new registrations.

`clone_handle()` shares registrations and shutdown state. `bind_to_shutdown(&token)` begins observing that token immediately, including when it has already been cancelled. A draining response starts with `draining=true`. A registered implementation must own the data it needs after the registering function returns.

## `core.net.proxy` — L7 reverse-proxy kit

| File | Purpose |
|---|---|
| `core/net/proxy/upstream_pool.vr` | Connection-reuse pool with retire policy. |
| `core/net/proxy/health_check.vr` | Active and passive probing through `HEAD /healthz`. |
| `core/net/proxy/loadbalancer.vr` | Round-robin / Random / Weighted Least-Conn. |
| `core/net/proxy/circuit_breaker.vr` | Three-state Hystrix-style breaker. |
| `core/net/proxy/retry.vr` | Bounded retry with budget. |
| `core/net/proxy/rate_limit.vr` | Tenant-aware token bucket. |

## Hello world in 20 lines

```verum
@runtime(work_stealing)
mount core.net.weft.{Router, Method, WeftApp, WeftRequest, resp_ok, resp_text};
mount core.net.http.{Response, StatusCode};

async fn hello(_req: WeftRequest) -> Response {
    // `resp_ok()` and `resp_text(...)` live in `core.net.weft.response_ext`
    // and wrap `Response.new(StatusCode.ok())`.
    resp_ok()
}

// Path parameters are read from `WeftRequest` (`path_param`, `path_param_int`,
// `query_param`) or via the helper extractors in `core.net.weft.handler`
// (`path_text`, `path_int`).
async fn echo_name(req: WeftRequest) -> Response {
    match req.path_param(&"name") {
        Maybe.Some(name) => resp_text(f"Hello, {name}!"),
        Maybe.None       => resp_text("no name"),
    }
}

async fn main() {
    let app = Router.new()
        .route("/", Method.Get, hello)
        .route("/hello/:name", Method.Get, echo_name);

    // `bind` returns `Result<Server<H>, Text>` — unwrap before calling `serve`.
    let outcome = match WeftApp.new(app).bind("0.0.0.0:8080") {
        Result.Ok(server) => server.serve().await,
        Result.Err(e)     => Result.Err(e),
    };
    if let Result.Err(e) = outcome {
        eprintln(&f"server stopped: {e}");
    }
}
```

:::note{title="Which `Response` a weft handler returns"}

`core/net/weft/mod.vr` re-exports `core.net.http`:

```verum
public mount core.net.http.{Response, StatusCode, Method, Headers, Version};
```

Construct responses either with the `core.net.http.Response` builder methods —
`Response.new(status)`, `.status(code)`, `.body(bytes)`, `.header(name, value)`
with `StatusCode.ok()` — or with the `core.net.weft.response_ext` free functions
(`resp_ok()`, `resp_text(body)`, `resp_json(body)`, `resp_status(status)`,
`resp_with_header`, `resp_with_body_text`, `resp_with_body_bytes`). `Response`
itself has no `Response.ok(...)` or `Response.text(...)` static constructors;
do not confuse it with `H3Response.ok(body)` in `core.net.h3.request`, which
is a separate HTTP/3 response type taking `List<Byte>`.
:::

## REST API with DI, validation, errors

```verum
@runtime(work_stealing)
mount core.net.weft.*;
mount core.runtime.{SupervisorHandle, ChildSpec};
// `SupervisorConfig` is the parameter type of `SupervisorHandle.root`;
// mount it from `core.runtime.supervisor`.
mount core.runtime.supervisor.{SupervisorConfig};
mount core.database.postgres.{PgAdapter, PgConfig};

type UserId is Int where |n| { n >= 1 };

context Database {
    async fn find(id: UserId) -> Maybe<User>;
    async fn save(user: User) -> Result<UserId, DbError>;
}

type ApiError is
    | NotFound | Validation(Text) | Internal(Text) | Unauthorized;

implement IntoResponse for ApiError {
    fn into_response(self) -> Response {
        match self {
            ApiError.NotFound      => resp_not_found(),
            // `resp_bad_request()` takes no arguments; attach a body via
            // `resp_with_body_text`.
            ApiError.Validation(m) => resp_with_body_text(resp_bad_request(), m),
            _                      => resp_internal_error(),
        }
    }
}

async fn get_user(req: WeftRequest)
    -> Result<Json<User>, ApiError>
    using [Database]
{
    let raw_id = match req.path_param_int(&"id") {
        Maybe.Some(n) if n >= 1 => n,
        _ => return Result.Err(ApiError.Validation("id must be >= 1")),
    };
    let id: UserId = raw_id;
    let user = find_user(id)
        .map_err(|e| ApiError.Internal(f"{e}"))?;
    match user {
        Maybe.Some(u) => Result.Ok(Json { inner: u }),
        Maybe.None    => Result.Err(ApiError.NotFound),
    }
}

async fn main() using [Config] {
    // `layer` belongs to `ServiceBuilder`, not to `Router`: the router is
    // the innermost service and the builder wraps it.
    let router = Router.new()
        .route("/users/:id", Method.Get, get_user);

    let app = ServiceBuilder.new(router)
        .layer(TracingLayer.new())
        .layer(TimeoutLayer.ms(5000))
        .layer(RateLimitLayer.new(1000, 100))     // rps, burst
        .layer(SpiffeAuthLayer.jwt(load_trust_bundles()))
        .build();

    // `SupervisorHandle` is the concrete supervisor handle (`root` for the
    // top of the tree, `new` for a subtree).
    let root = SupervisorHandle.root(SupervisorConfig.one_for_one("api"));

    root.supervise(
        || PgAdapter.connect(&PgConfig.new(
               Config.get_or("db.host", "localhost"),
               5432,
               Config.get_or("db.user", "app"),
               Config.get_or("db.password", ""),
               Config.get_or("db.name", "app"),
           )),
        ChildSpec.permanent("db"),
    ).await?;
    root.supervise(
        || {
            let server = WeftApp.new(app).bind("0.0.0.0:8080")?;
            server.serve()
        },
        ChildSpec.permanent("http"),
    ).await?;

    root.shutdown().await
}
```

## Five distinguishing capabilities

These five architectural pillars combine in one server framework:

### 1. Refinement-typed routes

`core.net.weft.refined_routes` bridges URL capture extraction to Verum's
refinement types with `PathRefinement<T>`, factory constructors
(`int_between`, `text_one_of`, `slug`), and checked extractors
(`refined_path_int`, `refined_path_text`):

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
    // Once extracted, downstream code relying on `ValidApiVersion` and
    // `UserId` satisfies the refinement predicates statically.
    serve_user(version, id).await
}
```

### 2. Effect-typed middleware

Computational properties (`Pure`, `IO`, `Async`, `Fallible`,
`Mutates`, `Spawns`, `FFI`) are inferred by the compiler. `TracingLayer`
must be `Pure` in its composition logic — silently performing a DB call
inside `wrap` leaks into the computational property set and is rejected at
compile time.

### 3. Request arena leases

`ArenaPool.acquire()` returns an `ArenaLease`. Clones of the pool share the
same free list and counters. The lease owns its arena, and `arena_mut()`
borrows it for the lifetime of that lease.

Dropping a lease resets its used space and advances its generation. If the
free list has room, the next request can reuse that arena. Acquiring while
the list is empty creates another arena and increments `bursts_total()`.
The pool destroys excess arenas as their leases return.

#### Fixed buffer leases

`BufferPool` owns one fixed, zero-initialized byte allocation. Its configured
slot count must be positive, each slot must hold at least 4096 bytes, and the
total size must fit in `Int`. `acquire()` returns `Maybe.None` once all slots
are leased. Dropping a handle makes its slot available again.

The pool issues one affine `BufferHandle` for each acquired slot. Assigning a
handle to another binding transfers the lease. Borrow it to inspect the slot
or write to it. When its owner leaves scope, the slot becomes available again.

`BufferHandle.slot()` gives the byte offset and length in the allocation.
`handle.write_at(data)` copies from the input slice into the beginning of the
slot and returns the number of bytes copied, up to the slot length. It accepts
a shared reference to the handle. The caller can reuse or change the input
after the copy. `build_iovecs()` returns one descriptor per slot in ascending
offset order. Keep the pool alive while I/O using those descriptors is active.
On Linux, unregister fixed buffers from the same driver before releasing the
pool.

### 4. Supervision tree as the root architecture

`core.runtime.supervisor` ships full OTP strategies (OneForOne /
OneForAll / RestForOne) with a type-safe `ChildSpec` API. Outside the
BEAM ecosystem, most server frameworks rely on manual panic recovery (such as
Tokio's `JoinError::Panic` in Rust; Verum's own variant is
`JoinError.Panicked`).

### 5. Nursery-scoped connections

A connection is a `core.async.nursery`. All related tasks (reader,
writer, heartbeat, multiplex per stream) are its children. The
cancellation tree prevents detached tasks from outliving the connection by
construction.

## Performance targets

| Workload | Target |
|---|---|
| Plaintext RPS (1 core, 1 conn) | >= 180k RPS |
| Plaintext RPS (56 core, 5000 conn) | >= 20 M RPS |
| Echo TCP latency p50 / p99 | <= 20 us / <= 80 us |
| TLS 1.3 handshake (cold) | <= 2.5 ms |
| TLS 1.3 resumption (0-RTT) | <= 500 us |
| HTTP/2 multiplex (1000 streams) | >= 1.5 M req/s |
| WebSocket fan-out (100k subs, 1 msg/sec) | <= 50 ms p99 end-to-end |
| Memory per idle connection | <= 8 KB |
| Graceful restart under 1M req/s | 0 dropped |

## Conformance status

Coverage is recorded by API and backend in the
[networking verification guide](/docs/verification/networking) and the
[conformance inventory](https://github.com/verum-lang/verum/blob/main/core-tests/INVENTORY.md).
Weft, QUIC, TLS and HTTP protocol suites have different open paths; a single
framework pass percentage would conceal those differences. Use the listener
and shutdown limits above when assessing the examples on this page.

## Tier-0 interpreter networking

The interpreter implements `__tcp_*_raw` and `__udp_*_raw` with OS
sockets stored in a thread-local synthetic-fd registry. A script can bind
a port and serve traffic through these intrinsics:

```verum
mount core.intrinsics.runtime.os.{
    __tcp_listen_raw, __tcp_accept_raw,
    __tcp_recv_raw, __tcp_send_raw, __tcp_close_raw,
};

fn main() {
    let listen_fd = __tcp_listen_raw(7878);
    let conn_fd   = __tcp_accept_raw(listen_fd);
    let req       = __tcp_recv_raw(conn_fd, 4096);
    let _         = __tcp_send_raw(conn_fd, "HTTP/1.0 200 OK\r\n\r\nhello");
    __tcp_close_raw(conn_fd);
    __tcp_close_raw(listen_fd);
}
```

The full Weft stack — through `core/net/tcp.vr` plus the io-engine
async layer — executes through AOT compilation; Tier-0 syscall emulation
(`accept4`, `read`, `write` through `syscall_raw`) is unavailable.

## Related documentation

- [Service / Layer / ServiceBuilder](./service)
- [Handler & FromRequest extractors](./handler)
- [Router](./router)
- [`stdlib/net/quic/`](/docs/stdlib/net/quic/)
- [`stdlib/net/tls/`](/docs/stdlib/net/tls/)
- [`stdlib/net/http2/`](/docs/stdlib/http2)
- [`stdlib/net/http3/`](/docs/stdlib/net/http3/)
