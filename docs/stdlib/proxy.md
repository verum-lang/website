---
title: core.net.proxy — L7 reverse-proxy toolkit
description: Upstream connection pools, active health checks, load balancers (round-robin, random, weighted least-conn), Hystrix-style circuit breakers, retry layers with budgets, and token/leaky/sliding-window rate limiters. The building blocks for API gateways and service-mesh data planes.
status: partial
---

# `core.net.proxy` — reverse-proxy toolkit

`core.net.proxy` is the *composable-middleware* half of Verum's
reverse-proxy stack. Where `core.net.weft` provides the full server-
side framework (routing, middleware pipeline, request/response types,
arena management), `core.net.proxy` provides the individual resilience
primitives that show up in every production proxy: upstream pools,
health checks, load balancers, circuit breakers, retry layers, rate
limiters.

Each module is usable standalone — the circuit breaker can wrap a
database driver, the rate limiter can key on authenticated user — but
all of them compose cleanly inside a Weft middleware pipeline via the
shared `Layer` / `Handler` protocols.

## Design rationale

The six-building-block carve-up (rate-limit, retry, timeout,
upstream pool, health-check, circuit-breaker) is the convergent
shape every production L7 proxy ends up at — Envoy, HAProxy and
Pingora all expose the same set under different names. Sharing
that vocabulary (states, thresholds, budgets) makes the Verum
proxy components drop-in-compatible at the operational level:
operators reading an Envoy runbook can drive the Verum stack
without re-learning concepts.

## Module layout

| Submodule | Purpose |
|-----------|---------|
| `core.net.proxy.upstream_pool` | `Upstream`, `UpstreamPool`, `ConnectionLease` — per-origin TCP reuse |
| `core.net.proxy.health_check` | `ProxyHealthStatus`, `HealthProbe`, `ActiveHealthChecker` — probe outcomes and health transitions |
| `core.net.proxy.loadbalancer` | `LoadBalancer` (RoundRobin / Random / WeightedLeastConn), `UpstreamEntry` |
| `core.net.proxy.circuit_breaker` | `CircuitBreakerLayer` — Hystrix-style three-state FSM |
| `core.net.proxy.retry` | `RetryLayer`, `RetryBudget` — exponential backoff with global budget |
| `core.net.proxy.rate_limit` | `RateLimiter` protocol + `TokenBucket` / `LeakyBucket` / `SlidingWindow` |

## `Upstream` + pool

`Upstream` identifies an origin by scheme, host and port. Its label and weight can vary without changing its connection pool key. `UpstreamPool.acquire` opens a TCP stream, or checks out a fresh idle stream for that origin. The returned `ConnectionLease` owns the stream exclusively until release.

```verum
mount core.net.http.HttpPoolConfig;
mount core.net.proxy.upstream_pool.{Upstream, UpstreamPool};

let origin = Upstream.new("http", "127.0.0.1", 8080);
let pool = UpstreamPool.new(HttpPoolConfig.new().with_max_idle(20).with_max_per_host(4));
```

### Releasing a stream

Dropping the lease makes its stream available for reuse. After an application or protocol error, call `lease.close()` to discard the stream. `lease.stream_mut()` borrows the TCP stream while the lease is live. Apply TLS separately when an origin requires an encrypted connection.

The default pool keeps up to 100 idle streams across all origins and 10 per origin. A zero capacity disables retention. When an origin is full, the pool replaces its oldest idle stream. When the total cap is full, a release to an origin below its cap closes the incoming stream. `idle_count(&origin)` reports stored entries. Checkout discards entries whose idle age has reached `idle_timeout_ms` or whose age since opening has reached the configured maximum lifetime. Both ages use monotonic time. The default idle timeout is 90 seconds and a zero maximum lifetime allows unlimited age.

## Health checks

`ActiveHealthChecker` pairs an `Upstream` and a shared
`ProxyHealthStatus` with a `HealthCheck` policy. A transport implements
the asynchronous `HealthProbe.probe(&self, upstream, path, timeout_ms)`
and returns `Result<Bool, HealthCheckError>`. A successful probe returns
`Ok(true)`, an unsuccessful response returns `Ok(false)`, and a transport
failure returns `Err`.

`tick` counts an attempt and records a response. It returns transport
errors to the caller. The periodic `run` loop records each such error as
one failed probe and continues after the configured interval.
`HealthCheck.active(period_ms, path)` uses a 1,000 ms timeout, marks the
upstream unhealthy after three consecutive failures, and restores it
after two consecutive successes. `stop()` requests an end to the loop.
Disabled and passive policies return immediately from `run`.

## Load balancers

```verum
public type LoadBalancer is
    | RoundRobin
    | Random
    | WeightedLeastConn;

public type UpstreamEntry is {
    upstream: Upstream,
    health: ProxyHealthStatus,
    in_flight: Shared<AtomicInt>,
};
```

| Policy | When to use |
|--------|-------------|
| `RoundRobin` | Uniform load, homogeneous upstreams — the simplest option |
| `Random` | Skewed load; avoids coordination cost and thundering-herd on a "next" counter |
| `WeightedLeastConn` | Mixed capacity; picks `argmin(in_flight / weight)` — Envoy / HAProxy default |

`LbPool.pick(request_salt)` returns the selected entry index as `Maybe<Int>`.
An empty pool or a pool with no healthy entries returns `Maybe.None`.
`entry(index)` borrows the corresponding entry and returns `Maybe.None` for
a negative or out-of-range index. Call `mark_acquire()` when assigning the
request and `mark_release()` when it finishes. Weighted least connections
treats weights below one as one. In the interpreter, marking an entry updates
the next selection. Building this pool for native macOS can fail while
specializing the shared atomic counters in its constructor.

## Circuit breaker (RFC-shaped three-state)

```mermaid
stateDiagram-v2
    [*] --> Closed
    Closed --> Open: consecutive_failures ≥ failure_threshold
    Open --> HalfOpen: now - opened_at ≥ reset_timeout
    HalfOpen --> Closed: consecutive_successes ≥ success_threshold
    HalfOpen --> Open: any failure
```

```verum
mount core.net.proxy.circuit_breaker.{CircuitBreakerLayer};

let breaker = CircuitBreakerLayer.new(
    /* failure_threshold   */ 5,
    /* reset_timeout_ms    */ 10_000,
    /* success_threshold   */ 3,
);
```

### Failure classification

The breaker counts an invocation as a *failure* iff **either**:

- The inner handler returned `Err(_)` AND the error's
  `ErrorCategory` is `Transient` or `Upstream` (per the net-framework
  spec §5.6 retryability matrix).
- The response status is `502 / 503 / 504`.

4xx responses are **not** failures — a malformed client request should
not trip the breaker for every other client. This is the key spec
insight that avoids the "blind retry on 400 Bad Request" bug class.

## Retry layer with budgets

```verum
mount core.net.proxy.retry.{RetryLayer, RetryBudget};
mount core.time.duration.{Duration};

let budget = RetryBudget.new(/* ceiling retries/sec */ 100);
// `new` takes ONLY the attempt cap; backoff and budget are builder
// steps, not constructor arguments.
let retry = RetryLayer.new(3)
    .with_backoff(25, 1000)
    .with_budget(budget.clone());
```

Exponential backoff: the *i*-th retry waits `2^i × backoff_base_ms`,
capped at `backoff_max_ms`. The optional `RetryBudget` is a shared
token bucket that prevents *retry storms* — when every upstream is
degraded, retrying just amplifies the outage. A typical configuration
is 10% of live RPS as headroom; the budget `refill`s periodically via
a timer task.

### Retryability

By default the layer forwards a non-idempotent request such as POST once and
returns its upstream response, including the status and body.
For an idempotent request such as GET, HTTP 502, 503 and 504 and errors in the
`Transient` or `Upstream` categories are eligible for another attempt.
The layer checks the shared budget before waiting for backoff. If the budget
is empty, it returns the last upstream error. For an HTTP 503 that error is
`WeftError.UpstreamIo("upstream 503")`. A successful retry returns the new
upstream response.

## Rate limiting

```verum
public type RateDecision is
      Admit
    | NotNow(Duration);  // retry-after for 429 responses

public type RateLimiter is protocol {
    fn try_admit(&mut self, cost: UInt64, now: Instant) -> RateDecision;
};
```

Three classic algorithms, all implementing `RateLimiter`:

| Limiter | Semantics | Use case |
|---------|-----------|----------|
| `TokenBucket` | Capacity *C*, refill rate *R* — allows bursts up to *C*, long-run rate *R* | Fair limits with tolerated bursts (API keys) |
| `LeakyBucket` | Fixed-rate drain through queue of capacity *C* — smooths output to exactly *R* req/s | Egress shaping, outbound rate matching |
| `SlidingWindow` | *N* events in the past *W* seconds with smoothed rollover | Strict "*N* per minute" quotas, no bursts |

A `cost` parameter lets callers charge non-uniform operations: e.g.
`try_admit(cost = 10)` for a heavy endpoint lets one request consume
ten tokens from the same bucket.

### Keyed limiters

```verum
public type KeyedRateLimiter<K> is { /* Map<K, Heap<RateLimiter>> */ };
```

Fan out one limiter per key — per-IP, per-authenticated-user,
per-API-token. The key space is bounded by capacity in the map plus an
LRU eviction policy so a malicious caller cannot exhaust memory with
fresh keys.

## Composition in a Weft pipeline

```verum
mount core.net.weft.service.{Layer, ServiceBuilder};
mount core.net.weft.backpressure.{RateLimitLayer};
mount core.net.proxy.{circuit_breaker.CircuitBreakerLayer,
                      retry.{RetryLayer, RetryBudget},
                      upstream_pool.UpstreamPool};

fn build_proxy(pool: UpstreamPool) -> Service {
    // `Service` is a PROTOCOL (`core/net/weft/service.vr`) and has no
    // `builder`; the type that composes layers is `ServiceBuilder`, and it
    // wraps the INNERMOST service — here the handler, which OWNS the pool —
    // then `build()`s.
    ServiceBuilder.new(proxy_handler(pool))
        .layer(RateLimitLayer.new(1000, 1000))      // rate_per_sec, burst
        .layer(CircuitBreakerLayer.new(5, 10_000, 3))
        .layer(RetryLayer.new(3)
                   .with_backoff(25, 1000)
                   .with_budget(RetryBudget.new(100)))
        .build()
}
```

Each `Layer` implements the same protocol (wrap a `Handler`, produce
a new `Handler`), so the stacking order above reads from *inside out*:
rate-limit first, then circuit-break, then retry, then finally the
handler that hits the upstream pool.

The layer APIs use these declarations:

* the rate-limit layer is **`RateLimitLayer`**
  (`core/net/weft/backpressure.vr`), constructed
  `new(rate_per_sec, burst)`. `RateLimiter` is the PROTOCOL that
  `TokenBucket` and friends implement, and it has no `token_bucket`
  constructor;
* `RetryLayer.new` takes **one** argument, `max_attempts`. Backoff and
  budget are builder methods — `.with_backoff(base_ms, max_ms)` and
  `.with_budget(..)` — not positional parameters, and the wrapper is
  `Maybe.Some`, never bare `Some`;
* **`UpstreamPool` is not a layer.** It has no `as_layer`, and putting
  it in the stack misdescribes the architecture: the pool is a resource
  the innermost handler holds, not a wrapper around one. A layer wraps a
  `Handler`; the pool is where the wrapped handler finally sends bytes.

## Performance notes

| Operation | Cost |
|-----------|------|
| `TokenBucket.try_admit` | 1 × atomic fetch-sub + clock read — ~15 ns |
| `CircuitBreaker` pass-through (Closed state) | 1 × atomic load — ~5 ns |
| `UpstreamPool.acquire` (hit) | 1 × Mutex + FIFO pop — ~80 ns |
| `UpstreamPool.acquire` (miss, open new TCP) | bounded by OS — 0.1 ms to 100 ms |
| `LoadBalancer.WeightedLeastConn.pick` | O(upstreams) — 1 atomic load / entry |

All atomics use `MemoryOrdering.AcqRel` on the consume path and
`Release` on the refill path — sufficient to prevent reordering
without penalising the hot path with `SeqCst`.

## Current limitations {#deferred}

| Feature | Current state |
|---------|---------------|
| Maglev / consistent hashing | Not yet implemented |
| Power-of-two-choices | Not yet implemented |
| HTTP/2 multiplexing per upstream conn | Not yet implemented — currently one request per TCP connection |
| KTLS / `io_uring send-zc` hand-off | Not yet implemented |
| Observer-based passive health | Internal hook wired; public surface not yet stabilized |

## See also

- [`stdlib/net/weft`](/docs/stdlib/net/weft/overview) — the broader
  reverse-proxy framework in which these primitives sit.
- [`stdlib/net`](/docs/stdlib/net) — TCP, TLS, HTTP base layers.
- [`stdlib/metrics`](/docs/stdlib/metrics) — every layer here exposes
  Prometheus-shaped counters / histograms for visibility.
