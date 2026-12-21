---
title: Timeouts, retries, circuit breakers, bulkheads
description: Patterns for graceful failure against flaky remote services.
---

# Resilience

Five primitives compose for robust clients:

- **Timeout** — give up eventually.
- **Retry** — try again after backoff.
- **Circuit breaker** — stop hammering an unhealthy service.
- **Bulkhead** — isolate failing subsystems from healthy ones.
- **Rate limiter** — cap outgoing request frequency.

This page shows each individually and then how to stack them.

## 1. Timeouts

```verum
mount core.async.{timeout};
mount core.net.http.{HttpError, Response};
mount core.net.url.{Url};

async fn call_with_budget(url: &Url) -> Result<Bytes, Error>
    using [Http]
{
    match timeout(5.secs(), Http.get(url)).await {
        Result.Ok(Result.Ok(resp)) => resp.body().await.map_err(Error.from),
        Result.Ok(Result.Err(e))   => Result.Err(Error.from(e)),
        Result.Err(_)              => Result.Err(Error.Timeout),
    }
}
```

`timeout(duration, future)` cancels the inner future if it hasn't
completed by `duration` and returns `Result<F.Output, TimeoutError>`.
The cancellation is cooperative — the inner future's own `.await`
points are where the cancel fires.

### Deadline propagation

A **deadline** is the absolute time by which an entire call chain must
finish, rather than a fresh-per-call timeout. Useful in RPC chains:

```verum
mount core.async.{timeout};
mount core.context.standard.{Clock, Database};
mount core.time.{Duration, Instant};

context Deadline {
    fn get() -> Instant;
}

async fn handle(req: Request) -> Result<Response, Error>
    using [Database, Clock]
{
    let budget = parse_timeout_header(&req.headers).unwrap_or(3.secs());
    let deadline = Clock.now() + budget;

    provide Deadline = deadline in {
        let user = lookup_user(req.id).await?;      // sees deadline
        let orders = fetch_orders(user.id).await?;  // sees deadline
        Result.Ok(compose(user, orders))
    }
}

async fn fetch_orders(uid: UserId) -> Result<List<Order>, Error>
    using [Database, Clock, Deadline]
{
    let remaining = Deadline.get() - Clock.now();
    if remaining <= Duration.zero() {
        return Result.Err(Error.Deadline);
    }
    match timeout(remaining, query_orders(uid)).await {
        Result.Ok(res) => res,
        Result.Err(_)  => Result.Err(Error.Deadline),
    }
}
```

A `Deadline` context distributes a single budget across nested calls.
The outermost call sets it; every inner call honours it.

## 2. Retry with exponential backoff

For async operations, use `core.async.backoff.Backoff` together with
`core.async.timer.sleep`:

```verum
mount core.async.backoff.{Backoff};
mount core.async.timer.{sleep};

async fn robust(url: &Url) -> Result<Bytes, Error>
    using [Http]
{
    let mut backoff = Backoff.exponential_full_jitter(200.millis(), 10.secs())
        .with_max_attempts(5);

    loop {
        match fetch_body(url).await {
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
`Backoff.exponential_decorrelated` (or `RetryBackoff.ExponentialJitter`
for synchronous retries). Without jitter, *N* clients that fail at the
same instant will all retry at the same instant, hammering the server.
With jitter, each client spreads its retry across the window.

### Retry predicate

Filter errors so permanent failures fail fast instead of burning retries:

```verum
mount core.net.http.{HttpError};

fn is_transient(e: &Error) -> Bool {
    match e {
        Error.Timeout => true,
        Error.Http(HttpError.Timeout) => true,
        Error.Http(HttpError.ConnectionFailed(_)) => true,
        Error.Http(HttpError.IoFailure(_)) => true,
        Error.Status(429 | 502 | 503 | 504) => true,
        Error.Status(_) => false,     // permanent 4xx / non-retryable status
        _ => false,
    }
}
```

4xx responses (except 429) usually indicate a permanent caller bug;
do not retry them.

## 3. Circuit breaker

`CircuitBreaker` (`core.async.spawn_with`, re-exported from `core.async`)
mutates its state machine on `is_call_allowed`, `record_success`, and
`record_failure` (all three take `&mut self`). Wrap it in
`Shared<Mutex<CircuitBreaker>>` when sharing it across tasks, and
release the lock before any `.await`:

```verum
mount core.async.{CircuitBreaker, CircuitBreakerConfig};
mount core.sync.{Mutex};

let breaker = Shared.new(Mutex.new(CircuitBreaker.new(
    CircuitBreakerConfig.new(5, 30_000, 1),
)));

async fn call_breaker(b: &Mutex<CircuitBreaker>, url: &Url)
    -> Result<Bytes, Error>
    using [Http]
{
    let allowed = {
        let mut guard = b.lock().unwrap_or_else(|p| p.into_inner());
        guard.is_call_allowed()
    };
    if !allowed {
        return Result.Err(Error.CircuitOpen);
    }

    match fetch_body(url).await {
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

Tune the thresholds to match your SLO. `CircuitBreakerConfig.new(5, 30_000, 1)`
trips after five failures, waits 30 s before entering **HalfOpen**, and
admits one trial call at a time.

## 4. Bulkhead — isolation

A bulkhead is a concurrency cap that prevents one subsystem from
consuming all resources. Use `core.async.semaphore.AsyncSemaphore` in
async code (`core.sync.semaphore.Semaphore` is the thread-blocking
counterpart):

```verum
mount core.async.semaphore.{AsyncSemaphore};
mount core.context.standard.{Database};

context Summarizer {
    async fn summarise(rows: &QueryResult) -> Result<Summary, Error>;
}

let db_sem = AsyncSemaphore.new(20);    // max 20 DB calls in flight
let ai_sem = AsyncSemaphore.new(2);     // max 2 AI calls (expensive)

async fn handle_request(
    sql: Text,
    db_sem: &AsyncSemaphore,
    ai_sem: &AsyncSemaphore,
) -> Result<Response, Error>
    using [Database, Summarizer]
{
    let db_permit = db_sem.acquire().await.map_err(|_| Error.Overloaded)?;
    let rows = Database.query(sql, List.new()).map_err(Error.from)?;
    drop(db_permit);

    let ai_permit = ai_sem.acquire().await.map_err(|_| Error.Overloaded)?;
    let summary = Summarizer.summarise(&rows).await?;
    drop(ai_permit);

    Result.Ok(Response.new(summary))
}
```

`AsyncSemaphore` already manages its shared state internally and hands
out an RAII `SemaphorePermit` that returns the permit on drop. Without
`ai_sem`, a burst of slow summarization calls could starve the database
handlers. With it, excess calls wait for a permit while the database
side stays responsive.

## 5. Rate limiter

`RateLimiter` is a protocol with a single synchronous method, and the
standard library ships concrete implementations in `core.net.proxy.rate_limit`:

```verum
mount core.net.proxy.rate_limit.{RateLimiter, RateDecision, TokenBucket};
mount core.time.{Duration, Instant};

public type RateLimiter is protocol {
    fn try_admit(&mut self, cost: UInt64, now: Instant) -> RateDecision;
};

public type RateDecision is Admit | NotNow(Duration);
```

`TokenBucket.new(capacity, rate_per_s)` takes burst capacity first and
refill rate second, so "100/s with a burst of 10" is
`TokenBucket.new(10_u64, 100_u64)`:

```verum
mount core.async.timer.{sleep};
mount core.net.proxy.rate_limit.{RateDecision, TokenBucket};
mount core.time.{Instant};

let mut limiter = TokenBucket.new(10_u64, 100_u64);

async fn outbound(req: &Request, limiter: &mut TokenBucket)
    -> Result<Response, Error>
    using [Http]
{
    match limiter.try_admit(1_u64, Instant.now()) {
        RateDecision.Admit        => Http.send(req).await,
        RateDecision.NotNow(wait) => {
            sleep(wait).await;          // caller chooses pacing policy
            Http.send(req).await
        }
    }
}
```

`try_admit` is strictly a decision — it never blocks, queues, or parks a
task. When the bucket is empty, it returns `RateDecision.NotNow(Duration)`
telling you how long until the next token is available, leaving you to
choose whether to sleep, shed load, or fail fast with HTTP 429. When
shared across async tasks, guard the limiter with
`Shared<Mutex<TokenBucket>>` and release the lock before `sleep(wait).await`.

`LeakyBucket.new(capacity, rate_per_s)` and
`SlidingWindow.new(limit, window_ms)` implement the same protocol for
output smoothing and sliding-window counting; `KeyedRateLimiter` fans
limiters out per key.

## The full stack — composing everything

```verum
mount core.async.{CircuitBreaker, timeout};
mount core.async.backoff.{Backoff};
mount core.async.timer.{sleep};
mount core.net.proxy.rate_limit.{RateDecision, TokenBucket};
mount core.sync.{Mutex};
mount core.time.{Instant};

async fn resilient_call(
    url: &Url,
    breaker: &Mutex<CircuitBreaker>,
    limiter: &Mutex<TokenBucket>,
) -> Result<Bytes, Error>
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
            Result.Err(_)  => Result.Err(Error.Timeout),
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
Checking the rate limiter on each attempt ensures retry storms stay
within your outbound budget. Putting `timeout` around each attempt gives
every try its own budget; wrap the entire `loop` in `timeout` instead
when you need a single end-to-end deadline.

## Cancellation plays nicely

All five primitives are cooperative with Verum's structured
cancellation:

```verum
nursery(timeout: 30.secs()) {
    spawn resilient_call(&url_a, &breaker, &limiter);
    spawn resilient_call(&url_b, &breaker, &limiter);
}
// On timeout: both calls are cancelled; sleeps, timeouts, and retries
// honour cancellation at their next .await point.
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

Increment a counter whenever `try_admit` returns `RateDecision.NotNow(_)`
or a retry fires (`Metrics.increment("upstream.rate_limited")`), and
route `Metrics` to your dashboard exporter (see
[`stdlib/context`](/docs/stdlib/context)).

## Testing resilience code

Verify breaker transitions deterministically in unit tests without
real network traffic:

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

For end-to-end async tests, supply stub implementations of `Clock` and
`Http` through `provide ... in { ... }` so deadlines and failure modes
are reproducible without wall-clock sleeps.

## See also

- **[`stdlib/async`](/docs/stdlib/async)** — `timeout`, `AsyncSemaphore`,
  `Backoff`, `CircuitBreaker`, `execute_with_retry_config`.
- **[HTTP client](/docs/cookbook/http-client)** — retries on real
  requests.
- **[TCP](/docs/cookbook/tcp)** — for lower-level socket resilience.
- **[Scheduler](/docs/cookbook/scheduler)** — bulkhead composition at
  the task level.
- **[Performance](/docs/guides/performance)** — resilience vs. tail
  latency.
