---
sidebar_position: 2
title: Service / Layer / ServiceBuilder
description: Poll a Weft service for readiness, dispatch requests with an affine Permit, compose borrowing middleware layers, and apply per-request timeouts.
status: partial
status_detail: "core-tests/net/weft/service passes under the interpreter covering ServiceBuilder, Identity, Layer.wrap, and TimeoutLayer construction; generic ServiceBuilder.layer associated-type dispatch and native AOT parity require separate validation."
---

# `core.net.weft.service` & `core.net.weft.timeout`

`core.net.weft.service` defines Weft's composable request-processing protocols (`Service<Req, Resp>` and `Layer<Inner>`), the affine readiness token (`Permit`), and the fluent middleware composer (`ServiceBuilder<S>`). `core.net.weft.timeout` builds per-request deadline enforcement (`TimeoutLayer`) on top of `Layer`.

## Quick start {#quick-start}

Construct `Identity`, a per-request `TimeoutLayer`, and a `ServiceBuilder`:

```verum
mount core.net.weft.service.{Identity, ServiceBuilder};
mount core.net.weft.timeout.{TimeoutLayer};

fn main() {
    let _id = Identity.new();
    let _timeout = TimeoutLayer.ms(5_000);
    let built = ServiceBuilder.new(42).build();
    assert_eq(built, 42);
    print(f"weft service ok: {built}");
}
```

## `Service<Req, Resp>` and affine `Permit`

`Service<Req, Resp>` separates backpressure polling (`poll_ready`) from request execution (`call`):

```verum
public type Service<Req, Resp> is protocol {
    type Error;

    fn poll_ready(&mut self, cx: &mut Context) -> Poll<Result<(), Self.Error>>;
    async fn call(&mut self, req: Req) -> Result<Resp, Self.Error>;
};
```

Application code should obtain an affine `Permit<S, Req, Resp>` via `ready(&mut service).await?` instead of calling `poll_ready` and `call` manually. The affine type rules statically guarantee each readiness grant authorizes at most one `permit.dispatch(req).await`.

| Result from `poll_ready` | Behavior of `ready(&mut svc)` |
| --- | --- |
| `Poll.Pending` | Suspends until the registered waker notifies and polls again |
| `Poll.Ready(Result.Ok(()))` | Resolves to `Result.Ok(permit)` authorizing one `dispatch` |
| `Poll.Ready(Result.Err(error))` | Completes with `Result.Err(error)` |

```verum
mount core.net.weft.service.{Service, Permit, ready};
mount core.async.poll.{Poll};
mount core.async.waker.{Context};

type Counter is { polls: Int, total: Int };

implement Service<Int, Int> for Counter {
    type Error = Int;

    fn poll_ready(&mut self, cx: &mut Context) -> Poll<Result<(), Int>> {
        self.polls = self.polls + 1;
        if self.polls == 1 {
            cx.waker().wake_by_ref();
            return Poll.Pending;
        }
        Poll.Ready(Result.Ok(()))
    }

    async fn call(&mut self, amount: Int) -> Result<Int, Int> {
        self.total = self.total + amount;
        Result.Ok(self.total)
    }
}

async fn add(counter: &mut Counter, amount: Int) -> Result<Int, Int> {
    let permit: Permit<Counter, Int, Int> = ready<Counter, Int, Int>(counter).await?;
    permit.dispatch(amount).await
}
```

- `Permit` and `PollReadyFuture` are `affine`; consuming `permit` in `dispatch` releases the `&mut S` borrow so a fresh permit can be requested afterward.
- Polling a `PollReadyFuture` after it has already returned `Poll.Ready` panics.

## `Layer<Inner>`, `ServiceBuilder<S>`, and `Identity`

```verum
public type Layer<Inner> is protocol {
    type Wrapped;
    fn wrap(&self, inner: Inner) -> Self.Wrapped;
};

public type ServiceBuilder<S> is {
    inner: S,
};

implement<S> ServiceBuilder<S> {
    public fn new(svc: S) -> ServiceBuilder<S>;
    public fn layer<L: Layer<S>>(self, layer: &L) -> ServiceBuilder<L.Wrapped>;
    public fn build(self) -> S;
}
```

Key composition rules:

- **`ServiceBuilder.layer` borrows `&L`**: pass `&layer` rather than moving `layer` by value. If a custom `Layer` returns a wrapper borrowing `&self`, the caller must keep that layer alive for the lifetime of the built service. Standard layers produce owned `'static` wrappers: stateful layers (`RateLimitLayer`, `ConcurrencyLimitLayer`, `SpiffeAuthLayer`, plus `CircuitBreakerLayer` and `RetryLayer` in `core.net.proxy`) clone internal `Shared<...>` handles (with `RetryLayer` cloning its optional retry budget when configured), while `TimeoutLayer` copies its `Duration` and wraps `inner` in `Shared.new(inner)` inside `wrap`.
- **Inside-out wrapping**: `.layer(&a).layer(&b)` wraps `inner` with `a` first and wraps that result with `b`, so `b` executes first on inbound requests and `a` runs closer to the innermost handler.
- **`Identity.new()`**: passes the inner service through unchanged, useful for conditional middleware stacks.

### Borrowing layer example

```verum
mount core.net.weft.service.{Layer, ServiceBuilder};

type Setting is { value: Int };

implement Layer<Int> for Setting {
    type Wrapped = &Int;
    fn wrap(&self, _inner: Int) -> &Int { &self.value }
}

fn setting_value(layer: &Setting) -> &Int {
    let builder: ServiceBuilder<Int> = ServiceBuilder.new(7);
    builder.layer(layer).build()
}
```

## Worked server example: composing middleware with `TimeoutLayer`

This example wraps a `Router` in `RateLimitLayer`, `TimeoutLayer`, and `LoadShedLayer`, then binds it with `WeftApp`:

```verum
mount core.net.http.{Method, Response};
mount core.net.weft.app.{WeftApp};
mount core.net.weft.backpressure.{RateLimitLayer, LoadShedLayer};
mount core.net.weft.error.{WeftError};
mount core.net.weft.handler.{Handler, WeftRequest};
mount core.net.weft.response_ext.{resp_text};
mount core.net.weft.router.{Router};
mount core.net.weft.service.{ServiceBuilder};
mount core.net.weft.timeout.{TimeoutLayer};

type PingHandler is ();

implement Handler for PingHandler {
    type Error = WeftError;

    async fn handle(&self, _req: WeftRequest) -> Result<Response, WeftError> {
        Result.Ok(resp_text("pong"))
    }
}

async fn run_server() -> Result<(), Text> {
    let router = Router.new()
        .route("/ping", Method.Get, PingHandler);

    let rate_limit = RateLimitLayer.new(500, 50);
    let timeout = TimeoutLayer.ms(2_000);
    let load_shed = LoadShedLayer.with_retry_after(2);

    // Inbound order: load_shed -> timeout -> rate_limit -> router.
    let app = ServiceBuilder.new(router)
        .layer(&rate_limit)
        .layer(&timeout)
        .layer(&load_shed)
        .build();

    let server = WeftApp.new(app).bind("127.0.0.1:8080")?;
    server.serve().await
}
```

## Per-request deadlines (`core.net.weft.timeout`) {#set-a-request-deadline}

`TimeoutLayer.ms(millis)`, `TimeoutLayer.secs(seconds)`, and `TimeoutLayer.new(duration)` wrap any `Handler` in `TimeoutHandler<H>` (storing the inner handler in `Shared<H>`).

- Each request receives a fresh deadline; non-positive durations immediately return `WeftError.Timeout` before dispatching. Positive durations round up to the next whole millisecond when needed.
- A handler returning `WeftError` (such as `WeftError.BadRequest`) preserves its error through `IntoResponse.into_route_result`. A custom error renders via its `IntoResponse` implementation (for example, keeping HTTP 422). An expired deadline returns `WeftError.Timeout` (HTTP 504).
- Under the interpreter, the timeout layer waits for the request task and its children to finish; suspension points observe interruption, while non-yielding blocking code can extend the wait. Native lowering of the generic timeout task is currently unavailable.

## See also

- [Handler & FromRequest extractors](./handler)
- [Router](./router)
- [Backpressure & load shedding](./backpressure)
- [Error model](./error)
