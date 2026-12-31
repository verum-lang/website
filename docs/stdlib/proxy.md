---
sidebar_position: 39
title: core.net.proxy — L7 reverse-proxy toolkit
description: Upstream connection pools, active health checks, load balancers (round-robin, random, weighted least-conn), Hystrix-style circuit breakers, retry layers with budgets, and token/leaky/sliding-window rate limiters.
status: partial
status_detail: "Interpreter conformance tests pass across 6 of 7 suites in core-tests/net/proxy (umbrella, upstream_pool, loadbalancer, circuit_breaker, health_check, and retry); rate_limit passes its regression suite while its unit suite remains blocked on a generic Hash bound in KeyedRateLimiter.from_fn. Live clock/upstream transport fixtures and native AOT parity are tracked separately."
---

# `core.net.proxy` — L7 Reverse-Proxy Toolkit

`core.net.proxy` is the composable-resilience half of Verum's reverse-proxy stack (**Ring 5 — domain** in `core/rings.toml`). Where [`core.net.weft`](/docs/stdlib/net/weft/overview) provides the HTTP server framework (routing, middleware pipeline, request/response types, connection management), `core.net.proxy` provides the resilience building blocks required by API gateways and service-mesh data planes: upstream pools, active health checks, load balancers, circuit breakers, retry layers with budgets, and standalone rate limiters.

Each primitive can be used on its own — for example, wrapping a backend client with `CircuitBreakerLayer` or enforcing per-caller quotas with `TokenBucket` — and the layer types compose directly inside a Weft middleware stack via `core.net.weft.service.{Layer, ServiceBuilder}`.

## Choosing a proxy primitive {#choosing-a-proxy-primitive}

| Need | Use | Module |
| --- | --- | --- |
| Per-origin idle TCP stream reuse with bounded leases and TTL eviction | `Upstream`, `UpstreamPool`, `ConnectionLease` | `core.net.proxy.upstream_pool` |
| Periodic background probes and shared atomic health state | `ActiveHealthChecker`, `HealthCheck`, `HealthProbe`, `ProxyHealthStatus` | `core.net.proxy.health_check` |
| Distribute requests across healthy upstreams (round-robin, random, weighted least-conn) | `LoadBalancer`, `LbPool`, `UpstreamEntry` | `core.net.proxy.loadbalancer` |
| Isolate failing backends with a three-state open/half-open/closed breaker | `CircuitBreakerLayer`, `CircuitBreakerHandler` | `core.net.proxy.circuit_breaker` |
| Retry transient failures under a shared budget and idempotency policy | `RetryLayer`, `RetryHandler`, `RetryBudget`, `NonIdempotentPolicy` | `core.net.proxy.retry` |
| Enforce per-request or per-key admission quotas (token, leaky, sliding window) | `RateLimiter`, `TokenBucket`, `LeakyBucket`, `SlidingWindow`, `KeyedRateLimiter` | `core.net.proxy.rate_limit` |
| Full HTTP server routing, extractors, and middleware pipelines | [`core.net.weft`](/docs/stdlib/net/weft/overview) (`Layer`, `ServiceBuilder`) | `core.net.weft` |

## Quick start {#quick-start}

Define an upstream backend and admit a request through a token-bucket rate limiter:

```verum
mount core.net.proxy.upstream_pool.Upstream;
mount core.net.proxy.rate_limit.{RateLimiter, RateDecision, TokenBucket, CHEAP_COST};
mount core.time.instant.Instant;

fn main() {
    let backend = Upstream.new("http", "127.0.0.1", 8080)
        .with_name("api-primary")
        .with_weight(2);
    let _ = backend;

    let mut bucket = TokenBucket.new(10_u64, 5_u64);
    assert(bucket.try_admit(CHEAP_COST, Instant.now()) is RateDecision.Admit);
}
```

## Module layout

| Submodule | Mount path | Key types & role |
| --- | --- | --- |
| Upstream pool | `core.net.proxy.upstream_pool` | `Upstream`, `UpstreamPool`, `ConnectionLease` — per-origin idle TCP reuse |
| Health checks | `core.net.proxy.health_check` | `ProxyHealthStatus`, `HealthCheck`, `HealthProbe`, `ActiveHealthChecker`, `HealthCheckError` |
| Load balancer | `core.net.proxy.loadbalancer` | `LoadBalancer` (`RoundRobin`, `Random`, `WeightedLeastConn`), `UpstreamEntry`, `LbPool` |
| Circuit breaker | `core.net.proxy.circuit_breaker` | `CircuitBreakerLayer`, `CircuitBreakerHandler` — three-state failure breaker |
| Retry | `core.net.proxy.retry` | `RetryLayer`, `RetryHandler`, `RetryBudget`, `NonIdempotentPolicy` |
| Rate limiting | `core.net.proxy.rate_limit` | `RateLimiter`, `RateDecision`, `TokenBucket`, `LeakyBucket`, `SlidingWindow`, `KeyedRateLimiter`, `LimiterFactory`, `DEFAULT_MAX_KEYS` |

## Upstream connection pool (`upstream_pool`)

`Upstream` identifies an origin by `(scheme, host, port)` along with an optional human-readable `name` and scheduling `weight` (default `1`). `PartialEq` compares `(scheme, host, port)` so changing `name` or `weight` does not change the pool key.

`UpstreamPool.acquire(&upstream)` checks out a fresh idle TCP stream for that origin or dials a new `TcpStream` asynchronously with the pool mutex released. The returned affine `ConnectionLease` owns the stream exclusively until it is dropped or explicitly closed.

```verum
mount core.net.http.{HttpPoolConfig};
mount core.net.proxy.upstream_pool.{Upstream, UpstreamPool};

async fn checkout_upstream() -> Result<(), Text> {
    let origin = Upstream.new("http", "127.0.0.1", 8080)
        .with_name("backend-a")
        .with_weight(2);

    let cfg = HttpPoolConfig.new()
        .with_max_idle(20)
        .with_max_per_host(4);
    let pool = UpstreamPool.new(cfg);

    let mut lease = pool.acquire(&origin).await?;
    let _stream = lease.stream_mut();

    // Dropping `lease` returns the stream to the pool.
    // After a protocol error, discard instead of returning:
    lease.close();
    Result.Ok(())
}
```

### Pool retention semantics

- `UpstreamPool.default()` keeps up to 100 idle streams total, 10 per origin, and expires idle streams after 90 seconds (with unlimited maximum lifetime when `max_lifetime_ms <= 0`).
- Zero capacity (`max_idle <= 0`, `max_per_host <= 0`, or `idle_timeout_ms <= 0`) disables retention.
- When an origin reaches its per-host cap, returning a connection evicts the oldest idle stream for that origin. When the global cap is full for an origin below its per-host cap, the incoming stream is closed on drop.
- `acquire` discards entries whose idle age has reached `idle_timeout_ms` or whose age since opening has reached `max_lifetime_ms` (both measured on monotonic `Instant`).
- `idle_count(&origin)` reports currently stored idle streams for that origin. Apply TLS separately when an origin requires encrypted transport.

## Health checks (`health_check`)

`ActiveHealthChecker` pairs an `Upstream` and a shared `ProxyHealthStatus` (cloned via `status.clone_handle()` so load balancers observe the same atomics) with a `HealthCheck` policy (`Disabled`, `Active { ... }`, or `Passive { ... }`).

Callers supply a transport implementing `HealthProbe`:

```verum
public type HealthProbe is protocol {
    async fn probe(
        &self,
        upstream: &Upstream,
        path: &Text,
        timeout_ms: Int,
    ) -> Result<Bool, HealthCheckError>;
};
```

- Return `Result.Ok(true)` for a healthy 2xx response, `Result.Ok(false)` for an unhealthy HTTP status, and `Result.Err(HealthCheckError)` (`Connect(Text)`, `Timeout`, `InvalidResponse`) for transport-level failures.
- `ActiveHealthChecker.tick(&probe)` increments `probes_attempted()`, runs one probe, records the result via `record_outcome`, and returns transport errors to the caller.
- `ActiveHealthChecker.run(&probe)` loops at `period_ms`, treating transport errors as failed probes so transient network faults do not stop the loop. `stop()` requests graceful shutdown. `Disabled` and `Passive` policies return immediately from `run`.
- `HealthCheck.active(period_ms, path)` uses a `1000` ms timeout, marks the upstream unhealthy after `3` consecutive failures, and restores it after `2` consecutive successes.

## Load balancing (`loadbalancer`)

```verum
public type LoadBalancer is
    | RoundRobin
    | Random
    | WeightedLeastConn;

public type UpstreamEntry is {
    public upstream: Upstream,
    public health: ProxyHealthStatus,
    in_flight: Shared<AtomicInt>,
};
```

| Policy | Selection rule | When to use |
| --- | --- | --- |
| `RoundRobin` | Atomic cursor modulo pool size, scanning for the first healthy entry | Uniform load across homogeneous upstreams |
| `Random` | Deterministic offset from caller-supplied `req_salt`, scanning for healthy | Skewed load without shared cursor contention |
| `WeightedLeastConn` | Minimizes `(in_flight * 1000) / max(weight, 1)` across healthy entries | Mixed-capacity fleets or variable request latency |

`LbPool.pick(req_salt)` returns `Maybe<Int>` indexing `entries`, or `Maybe.None` when the pool is empty or has no healthy entries. `LbPool.entry(index)` borrows `&UpstreamEntry` (returning `Maybe.None` for out-of-range indices). Call `entry.mark_acquire()` when dispatching a request and `entry.mark_release()` when it completes.

:::note{title="Native specialization note"}
Under the interpreter, marking entries updates subsequent weighted selections as expected. Native macOS AOT specialization of the shared atomic counters inside `LbPool.new` currently exhibits a codegen limitation.
:::

## Circuit breaker (`circuit_breaker`)

```mermaid
stateDiagram-v2
    [*] --> Closed
    Closed --> Open: consecutive_failures >= failure_threshold
    Open --> HalfOpen: now - opened_at >= reset_timeout_ms
    HalfOpen --> Closed: probe succeeds
    HalfOpen --> Open: failure count reaches threshold
```

```verum
mount core.net.proxy.circuit_breaker.{CircuitBreakerLayer};

let breaker = CircuitBreakerLayer.new(
    5,       // failure_threshold
    10_000,  // reset_timeout_ms
    3,       // success_threshold (stored; HalfOpen currently closes after 1 probe success)
);
```

### Failure classification

`CircuitBreakerHandler` treats an invocation as a failure if and only if:

- The inner handler returned `Result.Err(e)` where `e.category().is_retryable()` is `true` (`Transient` or `Upstream`), or
- The response status is `502`, `503`, or `504`.

Client `4xx` responses are **not** counted as circuit-breaker failures, preventing malformed client requests from tripping the breaker for other callers. When open, requests fail fast with `WeftError.Overloaded` without touching the inner handler.

## Retry layer with budgets (`retry`)

```verum
mount core.net.proxy.retry.{RetryLayer, RetryBudget};

let budget = RetryBudget.new(100);  // ceiling retries per refill window
// RetryLayer.new takes only max_attempts; backoff and budget are builder steps.
let retry = RetryLayer.new(3)
    .with_backoff(25, 1_000)
    .with_budget(budget);
```

- **Exponential backoff**: attempt *i* (starting at `1` for the first retry) waits `2^i * backoff_base_ms`, capped at `backoff_max_ms` (defaults: `50` ms base, `5_000` ms max).
- **Retry budget**: `RetryBudget` uses a shared atomic counter (`try_consume` / `refill`) so a fleet-wide outage cannot trigger a retry storm. Schedule a periodic timer task to call `budget.refill()`. If the budget is empty before a retry sleep, the layer returns the last upstream error immediately (`WeftError.UpstreamIo("upstream 503")` for an HTTP 503, or `WeftError.Overloaded` if none was recorded).
- **Idempotency**: by default (`NonIdempotentPolicy.Disabled`), only idempotent HTTP methods (`Method.is_idempotent()`) retry; non-idempotent methods such as `POST` forward once. Opt into idempotency-keyed retries with `.with_idempotency_key_retry()` (checks `idempotency-key`) or `.with_idempotency_header(name)`.

## Rate limiting (`rate_limit`)

```verum
public type RateDecision is
      Admit
    | NotNow(Duration);

public type RateLimiter is protocol {
    fn try_admit(&mut self, cost: UInt64, now: Instant) -> RateDecision;
};
```

`core.net.proxy.rate_limit` provides three single-owner (`&mut self`) rate-limiting algorithms using integer microsecond arithmetic:

| Limiter | Constructor | Semantics | Use case |
| --- | --- | --- | --- |
| `TokenBucket` | `TokenBucket.new(capacity, rate_per_s)` | Refills at `rate_per_s` up to `capacity`; bursts up to `capacity` | Fair limits with bounded bursts (API keys) |
| `LeakyBucket` | `LeakyBucket.new(capacity, rate_per_s)` | Drains queued volume at fixed `rate_per_s` | Egress shaping and outbound smoothing |
| `SlidingWindow` | `SlidingWindow.new(limit, window_ms)` | Two-bucket weighted rollover estimate in O(1) space and time | Strict per-window quotas without burst spikes |

```verum
mount core.net.proxy.rate_limit.{
    RateLimiter, RateDecision, TokenBucket, CHEAP_COST, HEAVY_COST,
};
mount core.time.instant.{Instant};

fn check_quota(bucket: &mut TokenBucket) -> Bool {
    let now = Instant.now();
    match bucket.try_admit(HEAVY_COST, now) {
        RateDecision.Admit => true,
        RateDecision.NotNow(_retry_after) => false,
    }
}
```

:::note{title="Ownership and concurrency"}
`TokenBucket`, `LeakyBucket`, and `SlidingWindow` are single-owner `&mut self` types without internal atomics or locks. When sharing one limiter across concurrent tasks, wrap it in `Shared<Mutex<TokenBucket>>`, or use `core.net.weft.backpressure.RateLimitLayer` for a lock-free atomic token-bucket middleware layer.
:::

### Keyed limiters (`KeyedRateLimiter`)

`KeyedRateLimiter<K: Hash + Eq, L>` lazily creates an independent limiter per key (such as client IP, tenant, or API token) on first admission and bounds key cardinality in O(1) time via [`core.collections.lru.LruCache<K, L>`](/docs/stdlib/collections#caches):

```verum
public const DEFAULT_MAX_KEYS: Int = 65_536;

public type LimiterFactory<L> is protocol {
    fn build(&self) -> L;
};

public type KeyedRateLimiter<K: Hash + Eq, L> is {
    limiters: LruCache<K, L>,
    factory:  KeyedFactory<L>,
};
```

| Method | Signature | Behavior |
| --- | --- | --- |
| `new` | `fn(factory: Heap<dyn LimiterFactory<L>>) -> KeyedRateLimiter<K, L>` | Constructs a keyed limiter with `DEFAULT_MAX_KEYS` (`65_536`) capacity |
| `with_max_keys` | `fn(factory: Heap<dyn LimiterFactory<L>>, max_keys: Int) -> KeyedRateLimiter<K, L>` | Constructs a keyed limiter with an explicit LRU bound (`max_keys < 1` clamps to `1`) |
| `from_fn` | `fn(builder: fn() -> L, max_keys: Int) -> KeyedRateLimiter<K, L>` | Constructs a keyed limiter from a plain builder function without boxing `dyn LimiterFactory<L>` |
| `try_admit` | `fn(&mut self, key: K, cost: UInt64, now: Instant) -> RateDecision` *(requires `K: Hash + Eq + Clone`, `L: RateLimiter`)* | Updates recency and delegates to the existing limiter via `LruCache.get_mut`; lazily builds a fresh limiter for unseen keys, evicting the least-recently-used key when at `max_keys` |
| `len` / `keys` | `fn(&self) -> Int` | Returns the number of live keys currently retained |
| `max_keys` | `fn(&self) -> Int` | Returns the configured LRU key capacity |
| `evictions` | `fn(&self) -> UInt64` | Returns the cumulative count of keys evicted by LRU capacity pressure |
| `contains_key` | `fn(&self, key: &K) -> Bool` | Checks membership without altering recency |
| `remove` | `fn(&mut self, key: &K) -> Bool` | Removes `key` immediately; returns `true` if it existed |
| `clear` | `fn(&mut self)` | Drops all tracked keys and resets LRU order while preserving `evictions()` |

```verum
mount core.net.proxy.rate_limit.{
    KeyedRateLimiter, TokenBucket, RateDecision, CHEAP_COST,
};
mount core.time.instant.{Instant};

fn make_bucket() -> TokenBucket {
    TokenBucket.new(10_u64, 5_u64)
}

fn admit_client(client_ip: Text) -> Bool {
    let mut limiter: KeyedRateLimiter<Text, TokenBucket> =
        KeyedRateLimiter.from_fn(make_bucket, 4_096);
    match limiter.try_admit(client_ip, CHEAP_COST, Instant.now()) {
        RateDecision.Admit => true,
        RateDecision.NotNow(_) => false,
    }
}
```

Like the standalone limiters, `KeyedRateLimiter` is a single-owner `&mut self` type; wrap it in `Shared<Mutex<KeyedRateLimiter<K, L>>>` when sharing across concurrent tasks.

## Composition in a Weft pipeline

`ServiceBuilder.layer` accepts each layer **by reference** (`&L`) and wraps handlers from inside out:

```verum
mount core.net.weft.service.{ServiceBuilder};
mount core.net.weft.handler.{Handler};
mount core.net.weft.backpressure.{RateLimitLayer, RateLimitHandler};
mount core.net.proxy.circuit_breaker.{CircuitBreakerLayer, CircuitBreakerHandler};
mount core.net.proxy.retry.{RetryLayer, RetryHandler, RetryBudget};

fn build_proxy<H: Handler<Error = core.net.weft.error.WeftError>>(
    inner: H,
) -> RetryHandler<CircuitBreakerHandler<RateLimitHandler<H>>> {
    let rate_limit = RateLimitLayer.new(1_000, 1_000);
    let breaker = CircuitBreakerLayer.new(5, 10_000, 3);
    let retry = RetryLayer.new(3)
        .with_backoff(25, 1_000)
        .with_budget(RetryBudget.new(100));

    ServiceBuilder.new(inner)
        .layer(&rate_limit)
        .layer(&breaker)
        .layer(&retry)
        .build()
}
```

Key architectural boundaries when composing layers:

- **Rate-limit layer vs protocol**: `core.net.weft.backpressure.RateLimitLayer` (`RateLimitLayer.new(rate_per_sec, burst)`) is the atomic Weft `Layer`. `core.net.proxy.rate_limit.RateLimiter` is the standalone `&mut self` protocol implemented by `TokenBucket`, `LeakyBucket`, and `SlidingWindow`.
- **`ServiceBuilder.layer` borrows `&L`**: bind each layer before passing `&layer` into `.layer(&layer)`.
- **`UpstreamPool` is not a layer**: hold `UpstreamPool` inside your innermost `Handler` implementation; middleware layers wrap the handler rather than wrapping the pool.

## Concurrency & cost profile

| Component | Synchronization model | Hot-path cost |
| --- | --- | --- |
| `TokenBucket` / `LeakyBucket` / `SlidingWindow` | Single-owner `&mut self` (no atomics) | Integer arithmetic + caller-supplied `Instant` |
| `KeyedRateLimiter.try_admit` | Single-owner `&mut self` (wrap in `Shared<Mutex<...>>` for sharing) | O(1) avg `LruCache.get_mut` touch + O(1) LRU eviction on capacity overflow |
| `RateLimitLayer` (`weft.backpressure`) | Lock-free atomic CAS loop (`AcqRel` / `Acquire`) | Sub-token atomic refill + CAS withdrawal |
| `CircuitBreakerLayer` | Shared atomics (`Acquire` / `Release` / `AcqRel`) | `SystemTime.now()` read + atomic state load when `Closed` |
| `RetryBudget.try_consume` | Shared `AtomicInt` (`AcqRel` fetch-sub, restore on underflow) | One atomic RMW per retry attempt |
| `UpstreamPool.acquire` (hit) | `Mutex<IdlePool>` + stack pop | Lock acquire/release + monotonic age check |
| `UpstreamPool.acquire` (miss) | Dial runs outside the mutex | Bounded by OS TCP connect |
| `LbPool.pick` (`WeightedLeastConn`) | Per-entry `AtomicInt` (`Acquire`) | O(upstreams) linear scan |

## Known limitations {#deferred}

| Feature | Current state |
| --- | --- |
| Maglev / consistent hashing & power-of-two-choices | Not implemented |
| HTTP/2 multiplexing per upstream connection | Not implemented — `UpstreamPool` leases one TCP stream at a time |
| TLS upgrade inside `UpstreamPool` | Plain TCP only; wrap leased streams with `core.net.tls.TlsStream` |
| KTLS / `io_uring` zero-copy splice hand-off | Not implemented |
| Observer-based passive health checks | Data config exists (`HealthCheck.Passive`); live traffic observer wiring is incomplete |

## Status

| Submodule | Status | Conformance suite |
| --- | --- | --- |
| `core.net.proxy` (umbrella) | **partial** | [core-tests/net/proxy](https://github.com/verum-lang/verum/tree/main/core-tests/net/proxy) |
| `core.net.proxy.upstream_pool` | **partial** | [core-tests/net/proxy/upstream_pool](https://github.com/verum-lang/verum/tree/main/core-tests/net/proxy/upstream_pool) |
| `core.net.proxy.loadbalancer` | **partial** | [core-tests/net/proxy/loadbalancer](https://github.com/verum-lang/verum/tree/main/core-tests/net/proxy/loadbalancer) |
| `core.net.proxy.rate_limit` | **partial** | [core-tests/net/proxy/rate_limit](https://github.com/verum-lang/verum/tree/main/core-tests/net/proxy/rate_limit) (regression suite passes; `KeyedRateLimiter.from_fn` unit tests remain blocked on generic `Hash` inference) |
| `core.net.proxy.circuit_breaker` | **partial** | [core-tests/net/proxy/circuit_breaker](https://github.com/verum-lang/verum/tree/main/core-tests/net/proxy/circuit_breaker) |
| `core.net.proxy.health_check` | **partial** | [core-tests/net/proxy/health_check](https://github.com/verum-lang/verum/tree/main/core-tests/net/proxy/health_check) |
| `core.net.proxy.retry` | **partial** | [core-tests/net/proxy/retry](https://github.com/verum-lang/verum/tree/main/core-tests/net/proxy/retry) |

## See also

- [`core.net.weft`](/docs/stdlib/net/weft/overview) — typed HTTP server and middleware framework.
- [`core.net.weft.backpressure`](/docs/stdlib/net/weft/backpressure) — `ConcurrencyLimitLayer`, atomic `RateLimitLayer`, `LoadShedLayer`, `CoDelLayer`, and `WfqLayer`.
- [`core.net`](/docs/stdlib/net) — TCP, UDP, DNS, TLS 1.3, and HTTP base layers.
- [`core.metrics`](/docs/stdlib/metrics) — counters, gauges, and histograms for proxy telemetry.
