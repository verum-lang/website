---
title: Timeouts, retries, circuit breakers, bulkheads
description: Patterns for graceful failure against flaky remote services — timeouts, exponential backoff, circuit breakers, bulkheads, and bounded keyed rate limiters.
---

# Resilience

Five primitives compose for robust clients and services:

- **Timeout** — give up eventually.
- **Retry** — try again after backoff with jitter.
- **Circuit breaker** — stop hammering an unhealthy upstream.
- **Bulkhead** — isolate failing subsystems from healthy ones.
- **Rate limiter** — cap outgoing or per-client request frequency.

This page shows each primitive individually and then stacks them together.

## Quick Start {#quick-start}

Exercise Verum's built-in backpressure and adaptive-concurrency layers directly
without external network dependencies:

```verum
mount core.net.weft.adaptive.{AdaptiveConcurrencyLayer};
mount core.net.weft.backpressure.{LoadShedLayer, RateLimitLayer};

fn main() {
    let limiter = RateLimitLayer.new(50, 2);
    assert(limiter.try_consume());
    assert(limiter.try_consume());
    assert(!limiter.try_consume());

    let shed = LoadShedLayer.with_retry_after(5);
    assert_eq(shed.retry_after_seconds, 5);

    let vegas = AdaptiveConcurrencyLayer.vegas(16, 4, 64);
    assert_eq(vegas.current_limit(), 16);
    print(f"resilience ok: limit={vegas.current_limit()}, retry_after={shed.retry_after_seconds}");
}
```

## Shared HTTP seam and error type

`core.context.standard` does not ship a global `Http` context; applications
typically declare a thin `context Http` backed by `core.net.Http1Client` in
production and an in-memory stub in tests, alongside a domain error sum type:

```verum
mount core.collections.list.{List};
mount core.net.http.{HttpError, Request, Response};

context Http {
    async fn send(req: Request) -> Result<Response, HttpError>;
}

type ServiceError is
    | Timeout
    | Deadline
    | CircuitOpen
    | Overloaded
    | Http(HttpError)
    | Status(Int)
    | Database(Text);
```

## 1. Timeouts

`core.net.http.Response` buffers its body before returning, so reading the
payload (`resp.into_body()` or `resp.body_bytes()`) is synchronous. Wrap the
async HTTP call itself in `core.async.timeout`:

```verum
mount core.async.{timeout};
mount core.collections.list.{List};
mount core.net.http.{Request};

async fn call_with_budget(url: Text) -> Result<List<Byte>, ServiceError>
    using [Http]
{
    match timeout(5.secs(), Http.send(Request.get(url))).await {
        Result.Ok(Result.Ok(resp)) => {
            if resp.is_success() {
                Result.Ok(resp.into_body())
            } else {
                Result.Err(ServiceError.Status(resp.status_code().code()))
            }
        }
        Result.Ok(Result.Err(e)) => Result.Err(ServiceError.Http(e)),
        Result.Err(_)            => Result.Err(ServiceError.Timeout),
    }
}
```

`timeout(duration, future)` cancels the inner future if it has not completed
by `duration` and returns `Result<F.Output, TimeoutError>`. Cancellation is
cooperative — it fires at the inner future's `.await` points.

### Deadline propagation

A **deadline** is the absolute time by which an entire call chain must finish,
rather than a fresh per-call timeout. Declare a `Deadline` context, bind a
concrete provider via the `provide` statement, and read the remaining budget
in downstream calls:

```verum
mount core.async.{timeout};
mount core.collections.list.{List};
mount core.context.standard.{Clock, Database};
mount core.net.http.{Response};
mount core.net.weft.handler.{WeftRequest};
mount core.time.{Duration, Instant};

context Deadline {
    fn get(&self) -> Instant;
}

type FixedDeadline is {
    at: Instant,
};

implement Deadline for FixedDeadline {
    fn get(&self) -> Instant { self.at }
}

async fn handle(req: WeftRequest) -> Result<Response, ServiceError>
    using [Database, Clock]
{
    let budget = parse_timeout_header(&req.headers).unwrap_or(3.secs());
    let deadline = Clock.now() + budget;

    provide Deadline = FixedDeadline { at: deadline };

    let user = lookup_user(&req).await?;        // observes Deadline
    let orders = fetch_orders(user.id).await?;  // observes Deadline
    Result.Ok(compose(user, orders))
}

async fn fetch_orders(uid: UserId) -> Result<List<Order>, ServiceError>
    using [Database, Clock, Deadline]
{
    let remaining = Deadline.get() - Clock.now();
    if remaining <= Duration.zero() {
        return Result.Err(ServiceError.Deadline);
    }
    match timeout(remaining, query_orders(uid)).await {
        Result.Ok(res) => res,
        Result.Err(_)  => Result.Err(ServiceError.Deadline),
    }
}
```

A `Deadline` context distributes one budget across nested calls: the outermost
handler sets it with `provide`, and every downstream callee honours what
remains.

## 2. Retry with exponential backoff

For async operations, pair `core.async.backoff.Backoff` with
`core.async.timer.sleep`:

```verum
mount core.async.backoff.{Backoff};
mount core.async.timer.{sleep};
mount core.collections.list.{List};

async fn robust(url: &Text) -> Result<List<Byte>, ServiceError>
    using [Http]
{
    let mut backoff = Backoff.exponential_full_jitter(200.millis(), 10.secs())
        .with_max_attempts(5);

    loop {
        match call_with_budget(url.clone()).await {
            Result.Ok(bytes) => return Result.Ok(bytes),
            Result.Err(err) if !is_transient(&err) => return Result.Err(err),
            Result.Err(err) => match backoff.next_delay() {
                Maybe.Some(wait) => sleep(wait).await,
                Maybe.None       => return Result.Err(err),
            },
        }
    }
}
```

For synchronous operations, the standard library also provides:

- `core.base.retry`: `RetryOptions<E>`, `RetryBackoff` (`None`, `Immediate`,
  `Linear`, `Exponential`, `ExponentialJitter`, `Jittered`), and
  `retry_with_strategy(operation, options)` (plus `retry`, `retry_jittered`,
  `retry_linear`, and `retry_immediate`).
- `core.async`: `RetryConfig.new(max_attempts, initial_delay_ms, max_delay_ms, backoff_factor)`
  and `execute_with_retry_config(op, config)` for synchronous `fn() -> Result<T, Text>`
  closures.

### Jitter

Prefer `Backoff.exponential_full_jitter` or
`Backoff.exponential_decorrelated` (or `RetryBackoff.ExponentialJitter` for
synchronous retries). Without jitter, *N* clients that fail at the same
instant all retry in lockstep, amplifying load on a recovering upstream.

### Retry predicate

Filter errors so permanent failures fail fast instead of burning retries:

```verum
mount core.net.http.{HttpError};

fn is_transient(e: &ServiceError) -> Bool {
    match e {
        ServiceError.Timeout => true,
        ServiceError.Http(HttpError.Timeout) => true,
        ServiceError.Http(HttpError.ConnectionFailed(_)) => true,
        ServiceError.Http(HttpError.IoFailure(_)) => true,
        ServiceError.Status(429 | 502 | 503 | 504) => true,
        ServiceError.Status(_) => false,     // permanent 4xx / non-retryable status
        _ => false,
    }
}
```

4xx responses (except `429`) usually indicate a permanent caller error; do not
retry them.

## 3. Circuit breaker

`CircuitBreaker` (`core.async.spawn_with`, re-exported from `core.async`)
mutates its state machine on `is_call_allowed`, `record_success`, and
`record_failure` (all three take `&mut self`). Wrap it in
`Shared<Mutex<CircuitBreaker>>` when sharing across tasks, and release the
lock before any `.await`:

```verum
mount core.async.{CircuitBreaker, CircuitBreakerConfig};
mount core.collections.list.{List};
mount core.sync.{Mutex};

let breaker = Shared.new(Mutex.new(CircuitBreaker.new(
    CircuitBreakerConfig.new(5, 30_000, 1),
)));

async fn call_breaker(b: &Mutex<CircuitBreaker>, url: &Text)
    -> Result<List<Byte>, ServiceError>
    using [Http]
{
    let allowed = {
        let mut guard = b.lock().unwrap_or_else(|p| p.into_inner());
        guard.is_call_allowed()
    };
    if !allowed {
        return Result.Err(ServiceError.CircuitOpen);
    }

    match call_with_budget(url.clone()).await {
        Result.Ok(v) => {
            let mut guard = b.lock().unwrap_or_else(|p| p.into_inner());
            guard.record_success();
            Result.Ok(v)
        }
        Result.Err(e) => {
            let mut guard = b.lock().unwrap_or_else(|p| p.into_inner());
            guard.record_failure();
            Result.Err(e)
        }
    }
}
```

For Weft HTTP handlers, `core.net.proxy.circuit_breaker.CircuitBreakerLayer`
provides a lock-free atomic middleware wrapper (`CircuitBreakerLayer.new(5, 30_000, 2)`
or `CircuitBreakerLayer.default()`).

State machine:

```mermaid
stateDiagram-v2
    [*] --> Closed
    Closed --> Open: N failures
    Open --> HalfOpen: cooldown elapsed
    HalfOpen --> Closed: success
    HalfOpen --> Open: failure
```

- **Closed**: calls flow; failures increment `failure_count`.
- **Open**: calls fail fast until `reset_timeout_ms` elapses.
- **HalfOpen**: up to `half_open_max_calls` trial calls are admitted;
  a success returns to **Closed**, while any failure trips back to **Open**.

Inspect the breaker's current `CircuitState` and consecutive failure counter
at any time via `breaker.state()` and `breaker.failure_count()` (or inspect its
configured thresholds via `breaker.configuration()`).
`CircuitBreakerConfig.new(5, 30_000, 1)` trips after five failures, waits
30 s before entering **HalfOpen**, and admits one trial call at a time.

## 4. Bulkhead — isolation

A bulkhead is a concurrency cap that prevents one slow subsystem from starving
healthy ones. Use `core.async.semaphore.AsyncSemaphore` in async code
(`core.sync.semaphore.Semaphore` is the thread-blocking counterpart):

```verum
mount core.async.semaphore.{AsyncSemaphore};
mount core.context.standard.{Database, QueryResult};
mount core.net.http.{Response};
mount core.net.weft.response_ext.{resp_json};

context Summarizer {
    async fn summarise(rows: &QueryResult) -> Result<Summary, ServiceError>;
}

async fn handle_request(
    sql: Text,
    db_sem: &AsyncSemaphore,
    ai_sem: &AsyncSemaphore,
) -> Result<Response, ServiceError>
    using [Database, Summarizer]
{
    let db_permit = db_sem.acquire().await.map_err(|_| ServiceError.Overloaded)?;
    let rows = Database.query(sql, List.new())
        .map_err(|msg| ServiceError.Database(msg))?;
    drop(db_permit);

    let ai_permit = ai_sem.acquire().await.map_err(|_| ServiceError.Overloaded)?;
    let summary = Summarizer.summarise(&rows).await?;
    drop(ai_permit);

    Result.Ok(resp_json(summary.to_json()))
}
```

`AsyncSemaphore` manages its shared state internally and hands out an RAII
`SemaphorePermit` that releases on drop. Isolating `db_sem` (for example 20
permits) from `ai_sem` (for example 2 permits) ensures a burst of slow
summarization calls cannot exhaust database concurrency.

## 5. Rate limiter

`RateLimiter` (`core.net.proxy.rate_limit`) is a protocol with one synchronous
method returning a `RateDecision`:

```verum
mount core.net.proxy.rate_limit.{RateDecision, RateLimiter, TokenBucket};
mount core.time.{Duration, Instant};

public type RateLimiter is protocol {
    fn try_admit(&mut self, cost: UInt64, now: Instant) -> RateDecision;
};

public type RateDecision is Admit | NotNow(Duration);
```

### Single-key token bucket, leaky bucket, and sliding window

`TokenBucket.new(capacity, rate_per_s)` takes burst capacity first and refill
rate second, so "100/s with a burst of 10" is `TokenBucket.new(10_u64, 100_u64)`:

```verum
mount core.async.timer.{sleep};
mount core.net.http.{Request, Response};
mount core.net.proxy.rate_limit.{RateDecision, TokenBucket};
mount core.time.{Instant};

async fn outbound(req: Request, limiter: &mut TokenBucket)
    -> Result<Response, ServiceError>
    using [Http]
{
    match limiter.try_admit(1_u64, Instant.now()) {
        RateDecision.Admit        => Http.send(req).await.map_err(ServiceError.Http),
        RateDecision.NotNow(wait) => {
            sleep(wait).await;          // caller chooses pacing policy
            Http.send(req).await.map_err(ServiceError.Http)
        }
    }
}
```

`try_admit` never blocks or parks a task. When the bucket is empty, it returns
`RateDecision.NotNow(Duration)` so callers decide whether to sleep, shed load,
or return HTTP `429`. When shared across async tasks, guard the limiter with
`Shared<Mutex<TokenBucket>>` and release the lock before `sleep(wait).await`.

`LeakyBucket.new(capacity, rate_per_s)` smooths output to a steady drain rate,
and `SlidingWindow.new(limit, window_ms)` enforces strict two-bucket
sliding-window caps without bursts above `limit`.

### Bounded per-key rate limiting with `KeyedRateLimiter`

For per-IP, per-user, or per-API-key quotas, `KeyedRateLimiter<K, L>`
(`core.net.proxy.rate_limit`) lazily instantiates a limiter per key and bounds
memory with an O(1) LRU cache (`DEFAULT_MAX_KEYS = 65_536`).

Construct it either with a plain builder function via
`KeyedRateLimiter.from_fn(builder, max_keys)` or with a boxed
`Heap<dyn LimiterFactory<L>>` via `KeyedRateLimiter.new(factory)` /
`KeyedRateLimiter.with_max_keys(factory, max_keys)`:

```verum
mount core.net.proxy.rate_limit.{
    CHEAP_COST, KeyedRateLimiter, RateDecision, TokenBucket,
};
mount core.time.{Instant};

fn build_tenant_limiter() -> KeyedRateLimiter<Text, TokenBucket> {
    KeyedRateLimiter.from_fn(
        || TokenBucket.new(20_u64, 100_u64),
        4_096,
    )
}

fn admit_tenant(
    limiters: &mut KeyedRateLimiter<Text, TokenBucket>,
    tenant_id: Text,
) -> RateDecision {
    limiters.try_admit(tenant_id, CHEAP_COST, Instant.now())
}
```

Inspect and manage the active key table with:

| Method | Purpose |
| --- | --- |
| `try_admit(key, cost, now)` | Admits or rejects `key`, lazily constructing a limiter and evicting the least-recently-used key when full. |
| `keys()` / `len()` | Number of keys currently tracked. |
| `max_keys()` | Configured LRU capacity cap (`DEFAULT_MAX_KEYS` is `65_536`). |
| `evictions()` | Cumulative `UInt64` count of keys evicted by LRU capacity pressure. |
| `contains_key(&key)` | Checks whether `key` is currently cached. |
| `remove(&key)` / `clear()` | Explicitly drops one key or resets the cache (preserving `evictions()`). |

## The full stack — composing everything

```verum
mount core.async.{CircuitBreaker, timeout};
mount core.async.backoff.{Backoff};
mount core.async.timer.{sleep};
mount core.collections.list.{List};
mount core.net.proxy.rate_limit.{RateDecision, TokenBucket};
mount core.sync.{Mutex};
mount core.time.{Instant};

async fn resilient_call(
    url: &Text,
    breaker: &Mutex<CircuitBreaker>,
    limiter: &Mutex<TokenBucket>,
) -> Result<List<Byte>, ServiceError>
    using [Http]
{
    let mut backoff = Backoff.exponential_full_jitter(200.millis(), 5.secs())
        .with_max_attempts(3);

    loop {
        // Rate-limit each attempt (including retries)
        let decision = {
            let mut guard = limiter.lock().unwrap_or_else(|p| p.into_inner());
            guard.try_admit(1_u64, Instant.now())
        };
        if let RateDecision.NotNow(wait) = decision {
            sleep(wait).await;
        }

        // Per-attempt timeout wrapping the circuit-breaker-guarded call
        let attempt = match timeout(10.secs(), call_breaker(breaker, url)).await {
            Result.Ok(res) => res,
            Result.Err(_)  => Result.Err(ServiceError.Timeout),
        };

        match attempt {
            Result.Ok(bytes) => return Result.Ok(bytes),
            Result.Err(err) if !is_transient(&err) => return Result.Err(err),
            Result.Err(err) => match backoff.next_delay() {
                Maybe.Some(wait) => sleep(wait).await,
                Maybe.None       => return Result.Err(err),
            },
        }
    }
}
```

Inside-out: **circuit breaker → per-attempt timeout → retry → rate limit**.
Checking the rate limiter on every attempt keeps retry storms within your
outbound budget. Wrapping each attempt in `timeout` gives every try its own
budget; wrap the entire `loop` in `timeout` when you need a single end-to-end
deadline.

## Cancellation plays nicely

All five primitives cooperate with structured cancellation:

```verum
nursery(timeout: 30.secs()) {
    spawn resilient_call(&url_a, &breaker, &limiter);
    spawn resilient_call(&url_b, &breaker, &limiter);
}
// On timeout: both calls cancel cleanly at their next .await point.
```

## Observability

Emit resilience telemetry through the standard `Metrics` context
(`core.context.standard.Metrics`):

```verum
mount core.async.{CircuitBreaker, CircuitState};
mount core.context.standard.{Metrics};

fn report_breaker(breaker: &CircuitBreaker)
    using [Metrics]
{
    let state_code = match breaker.state {
        CircuitState.Closed   => 0.0,
        CircuitState.Open     => 1.0,
        CircuitState.HalfOpen => 2.0,
    };
    Metrics.gauge("upstream.breaker.state", state_code);
    Metrics.gauge("upstream.breaker.failures", breaker.failure_count as Float);
}
```

Increment a counter whenever `try_admit` returns `RateDecision.NotNow(_)` or
a retry fires (`Metrics.increment("upstream.rate_limited")`), and monitor
`limiters.evictions()` on `KeyedRateLimiter` to catch cardinality saturation
early. See [`stdlib/context`](/docs/stdlib/context).

## Testing resilience code

Verify breaker transitions deterministically in unit tests without live
network traffic:

```verum
mount core.async.{CircuitBreaker, CircuitBreakerConfig, CircuitState};

@test
fn breaker_trips_after_five_failures() {
    let mut breaker = CircuitBreaker.new(CircuitBreakerConfig.new(5, 30_000, 1));

    for _ in 0..5 {
        assert(breaker.is_call_allowed());
        breaker.record_failure();
    }

    assert(breaker.state is CircuitState.Open);
    assert(!breaker.is_call_allowed());
}
```

For end-to-end async tests, install stub implementations of `Clock` and `Http`
with `provide Clock = mock_clock, Http = mock_http { ... }` (statement block
form) so deadlines and failure modes are deterministic without wall-clock
sleeps.

## See also

- **[`stdlib/async`](/docs/stdlib/async)** — `timeout`, `AsyncSemaphore`,
  `Backoff`, `CircuitBreaker`, `execute_with_retry_config`.
- **[HTTP client](/docs/cookbook/http-client)** — retries on real requests.
- **[HTTP server](/docs/cookbook/http-server)** — server-side backpressure and middleware layers.
- **[TCP](/docs/cookbook/tcp)** — lower-level socket resilience.
- **[Scheduler](/docs/cookbook/scheduler)** — bulkhead composition at the task level.
- **[Performance](/docs/guides/performance)** — resilience vs. tail latency.
