---
sidebar_position: 10
title: Backpressure & load shedding
description: ConcurrencyLimitLayer, RateLimitLayer, LoadShedLayer, AdaptiveConcurrencyLayer (Vegas), CoDelLayer (sojourn-time admission), and tenant-fair WfqLayer.
status: partial
status_detail: "core-tests/net/weft/backpressure passes under the interpreter covering RateLimitLayer burst depletion, LoadShedLayer, CoDelLayer, ConcurrencyLimitLayer, and WfqLayer; AdaptiveConcurrencyLayer and native AOT parity require separate validation."
---

# `core.net.weft.backpressure` & `core.net.weft.adaptive`

Weft enforces explicit, typed backpressure across three axes:

| Axis | Layer | Mechanism |
| --- | --- | --- |
| 1. Admission middleware | `core.net.weft.{backpressure, adaptive}` | Fail-fast `WeftError.Overloaded` (HTTP 503) via semaphore, CAS token bucket, Vegas limit, CoDel sojourn gate, or tenant WFQ |
| 2. Service readiness & bounded queues | `core.net.weft.service`, `core.async` | `Service.poll_ready` / affine `Permit` and bounded channels |
| 3. Transport flow control | `core.net.{tcp, http2, quic}` | TCP receive windows, HTTP/2 `WINDOW_UPDATE`, QUIC stream/connection credits |

`ConcurrencyLimitLayer`, `RateLimitLayer`, `CoDelLayer`, `WfqLayer`, and `AdaptiveConcurrencyLayer` implement `Layer<H>` for `H: Handler` where `H.Error: From<WeftError>`, rejecting excess traffic with `WeftError.Overloaded` (`WeftErrorCategory.ErrTransient`, HTTP `503 Service Unavailable`). `LoadShedLayer` implements `Layer<H>` for any `H: Handler` (no `From<WeftError>` bound) and stamps a `retry-after` header on `Result.Ok` `503` responses without emitting `WeftError.Overloaded` itself. Each layer wraps `H` into its corresponding public handler type (`ConcurrencyLimitHandler<H>`, `RateLimitHandler<H>`, `LoadShedHandler<H>`, `AdaptiveConcurrencyHandler<H>`, `CoDelHandler<H>`, `WfqHandler<H>`).

## Quick start {#quick-start}

Exercise `RateLimitLayer`, `LoadShedLayer`, and Vegas `AdaptiveConcurrencyLayer` admission controls directly in memory:

```verum
mount core.net.weft.backpressure.{LoadShedLayer, RateLimitLayer};
mount core.net.weft.adaptive.{AdaptiveConcurrencyLayer};

fn main() {
    let limiter = RateLimitLayer.new(100, 2);
    assert(limiter.try_consume());
    assert(limiter.try_consume());
    assert(!limiter.try_consume());

    let shed = LoadShedLayer.with_retry_after(5);
    assert_eq(shed.retry_after_seconds, 5);
    let vegas = AdaptiveConcurrencyLayer.vegas(16, 4, 64);
    assert_eq(vegas.current_limit(), 16);
    assert_eq(vegas.current_inflight(), 0);
    print(f"weft backpressure ok: limit={vegas.current_limit()}, inflight={vegas.current_inflight()}\n");
}
```

## `ConcurrencyLimitLayer`

Enforces a hard cap on simultaneous in-flight `handle` calls using a `core.sync.Semaphore`:

```verum
public type ConcurrencyLimitLayer is { permits: Shared<Semaphore> }; // private field

implement ConcurrencyLimitLayer {
    public fn new(max_in_flight: Int) -> ConcurrencyLimitLayer;
}
```

`ConcurrencyLimitHandler.handle` calls non-blocking `permits.try_acquire_guard()`. When permits are exhausted, it fails fast with `WeftError.Overloaded` rather than queuing indefinitely. The semaphore guard releases automatically when the inner handler completes.

## `RateLimitLayer`

Lock-free atomic token-bucket rate limiter shared across concurrent requests:

```verum
public type RateLimitLayer is { state: Shared<TokenBucket> }; // private field (`TokenBucket` is internal)

implement RateLimitLayer {
    public fn new(rate_per_sec: Int, burst: Int) -> RateLimitLayer;
    public fn try_consume(&self) -> Bool;
}
```

- Stores sub-token reserves (`tokens * 1000`) and refills via CAS loops using `MemoryOrdering.AcqRel` / `Acquire` so concurrent withdrawals are never lost during refill.
- When `try_consume()` returns `false`, `RateLimitHandler` fails fast with `WeftError.Overloaded`.
- Prefer `RateLimitLayer` over `core.net.proxy.rate_limit.TokenBucket` (which is single-owner `&mut self`) whenever a limiter is shared across handler tasks.

## `LoadShedLayer`

Stamps a `retry-after` response header (in seconds) on `Result.Ok` HTTP `503` responses emitted by downstream handlers (`Result.Err` values pass through unchanged):

```verum
public type LoadShedLayer is {
    public retry_after_seconds: Int,
};

implement LoadShedLayer {
    public fn default() -> LoadShedLayer;                    // inherent constructor (1 second)
    public fn with_retry_after(seconds: Int) -> LoadShedLayer;
}
```

## `AdaptiveConcurrencyLayer` (Vegas)

Self-tuning concurrency limit in `core.net.weft.adaptive` based on the TCP Vegas congestion algorithm:

```verum
public type AdaptiveConcurrencyLayer is { /* opaque */ };

implement AdaptiveConcurrencyLayer {
    public fn vegas(initial: Int, min_limit: Int, max_limit: Int) -> AdaptiveConcurrencyLayer;
    public fn default() -> AdaptiveConcurrencyLayer;
    public fn current_limit(&self) -> Int;
    public fn current_inflight(&self) -> Int;
}
```

Tracks minimum observed RTT against current RTT: when latency rises (indicating downstream queuing), it narrows the concurrency limit toward `min_limit`; when latency stays near the minimum, it widens toward `max_limit`.

## `CoDelLayer` — sojourn-time admission (RFC 8289)

Application-layer Controlled Delay admission control:

```verum
// All fields are private (`CoDelState` is internal).
public type CoDelLayer is {
    target_ms:   Int,
    interval_ms: Int,
    state:       Shared<CoDelState>,
};

implement CoDelLayer {
    public fn new() -> CoDelLayer;      // target 5 ms, interval 100 ms
    public fn with_target_interval(target_ms: Int, interval_ms: Int) -> CoDelLayer;
    public fn should_drop(&self, sojourn_ms: Int) -> Bool;
}
```

- `CoDelHandler` reads `x-weft-submitted-at` (stamped by `core.net.weft.connection.serve_http1` and `core.net.weft.http3`) to compute sojourn time in milliseconds.
- Tracks the minimum sojourn observed over each sliding `interval_ms` window. When the window minimum exceeds `target_ms`, CoDel enters dropping mode and rejects requests with `WeftError.Overloaded` at the sub-linear control interval `interval_ms / sqrt(drop_count)` until the window minimum returns to or below `target_ms`.

## `WfqLayer` — tenant-fair deficit round-robin

`WfqLayer` provides O(1) deficit-round-robin admission across tenants:

```verum
implement WfqLayer {
    public fn new() -> WfqLayer;                             // default quantum 1000 us
    public fn with_quantum_us(quantum: Int) -> WfqLayer;
    public fn register_tenant(&self, name: Text, weight: Int);
    public fn admit(&self, tenant: &Text, cost_us: Int) -> Bool;
}
```

- `register_tenant(name, weight)` takes owned `Text` and adds or updates a tenant's positive weight while preserving its accumulated deficit balance.
- `admit(&tenant, cost_us)` borrows `&Text`, credits `quantum_us * weight`, and admits the request if the balance covers positive `cost_us`, deducting `cost_us` in one atomic CAS update. Non-positive costs are rejected.
- `WfqHandler` reads `x-weft-tenant` (defaulting to `_default`; unregistered tenants with positive cost pass when no `_default` slot is registered) and `x-weft-cost-us` (defaulting to `quantum_us`), returning `WeftError.Overloaded` on refusal.

## Composition example

Pass each layer **by reference** (`&layer`) to `ServiceBuilder.layer`. Note that `LoadShedLayer` only stamps `retry-after` onto `Result.Ok` `503` responses; `Result.Err(WeftError.Overloaded)` returned by `WfqLayer`, `CoDelLayer`, or `AdaptiveConcurrencyLayer` passes through `LoadShedHandler` unchanged unless rendered into a `Response` first:

```verum
mount core.net.weft.service.{ServiceBuilder};
mount core.net.weft.backpressure.{WfqLayer, CoDelLayer, LoadShedLayer};
mount core.net.weft.adaptive.{AdaptiveConcurrencyLayer};
mount core.net.weft.handler.{Handler};
mount core.net.weft.error.{WeftError};

fn wrap_edge<H: Handler<Error = WeftError>>(handler: H) {
    let wfq = WfqLayer.new();
    wfq.register_tenant("gold", 4);
    wfq.register_tenant("_default", 1);

    let codel = CoDelLayer.new();
    let vegas = AdaptiveConcurrencyLayer.vegas(16, 4, 256);
    let shed = LoadShedLayer.with_retry_after(2);

    // Inbound execution order: shed -> vegas -> codel -> wfq -> handler.
    let _svc = ServiceBuilder.new(handler)
        .layer(&wfq)
        .layer(&codel)
        .layer(&vegas)
        .layer(&shed)
        .build();
}
```

## `select biased` in custom handler loops

When writing custom prioritized event loops, `select biased` polls arms in declaration order (plain `select` randomizes ready arms for fairness):

```verum
select biased {
    _ = shutdown_signal.await => return drain_and_stop(),
    req = high_priority_queue.recv().await => handle_critical(req).await,
    req = normal_queue.recv().await => handle(req).await,
    _ = sleep_ms(100).await => continue,
}
```

## Known limitations

- Priority-aware load shedding via request headers is not yet implemented in `LoadShedLayer` (all requests are treated uniformly).
- Cross-tenant SLA preemption is not implemented in `WfqLayer`.

## See also

- [Service / Layer / ServiceBuilder](./service)
- [Connection — HTTP/1.1 pipeline](./connection)
- [Error model](./error)
- [`core.net.proxy`](/docs/stdlib/proxy) — standalone rate limiters, circuit breaker, and retry budgets.
