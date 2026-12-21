---
title: 超时、重试、熔断器与舱壁隔离
description: 应对不稳定远程服务的优雅容错模式。
locale: "zh"
canonicalId: "cookbook/resilience"
canonicalSha256: "b90cf00b25183310"
slug: "/zh/docs/cookbook/resilience"
---

# 弹性容错 {#resilience}

五个原语组合起来即可构建健壮的客户端：

- **超时（Timeout）** — 在适当时机放弃等待。
- **重试（Retry）** — 在退避后再次尝试。
- **熔断器（Circuit breaker）** — 停止持续冲击不健康的服务。
- **舱壁隔离（Bulkhead）** — 将故障子系统与健康子系统隔离开。
- **限流器（Rate limiter）** — 限制发出请求的频率。

本页先逐一介绍各个原语，再展示如何将它们叠加组合。

## 1. 超时 {#1-timeouts}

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

如果内部 Future 未能在 `duration` 内完成，`timeout(duration, future)` 会取消该 Future 并返回 `Result<F.Output, TimeoutError>`。取消是协作式的——取消会在内部 Future 自身的 `.await` 挂起点触发。

### 截止时间传播 {#deadline-propagation}

**截止时间（deadline）** 是整条调用链必须完成的绝对时间点，而不是每次调用重新计时的相对超时。它在 RPC 调用链中非常有用：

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
        let user = lookup_user(req.id).await?;      // 可读取截止时间
        let orders = fetch_orders(user.id).await?;  // 可读取截止时间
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

`Deadline` 上下文在嵌套调用之间分配同一个时间预算。最外层调用设置该预算；每个内层调用都遵守它。

## 2. 指数退避重试 {#2-retry-with-exponential-backoff}

对于异步操作，请结合使用 `core.async.backoff.Backoff` 与 `core.async.timer.sleep`：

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

对于同步操作，标准库还提供以下工具：

- `core.base.retry`：`RetryOptions<E>`、`RetryBackoff`（`None`、`Immediate`、`Linear`、`Exponential`、`ExponentialJitter`、`Jittered`），以及 `retry_with_strategy(operation, options)`（另有 `retry`、`retry_jittered`、`retry_linear` 与 `retry_immediate`）。
- `core.async`：`RetryConfig.new(max_attempts, initial_delay_ms, max_delay_ms, backoff_factor)`，以及面向同步闭包 `fn() -> Result<T, Text>` 的 `execute_with_retry_config(op, config)`。

### 抖动 {#jitter}

优先选用 `Backoff.exponential_full_jitter` 或 `Backoff.exponential_decorrelated`（同步重试则选用 `RetryBackoff.ExponentialJitter`）。若没有抖动，在同一时刻失败的 *N* 个客户端会在同一时刻一齐重试，冲击服务端。加入抖动后，每个客户端会将重试分散在整个时间窗口内。

### 重试谓词 {#retry-predicate}

过滤错误，使永久性失败能够快速失败，而不浪费重试次数：

```verum
mount core.net.http.{HttpError};

fn is_transient(e: &Error) -> Bool {
    match e {
        Error.Timeout => true,
        Error.Http(HttpError.Timeout) => true,
        Error.Http(HttpError.ConnectionFailed(_)) => true,
        Error.Http(HttpError.IoFailure(_)) => true,
        Error.Status(429 | 502 | 503 | 504) => true,
        Error.Status(_) => false,     // 永久性 4xx / 不可重试状态码
        _ => false,
    }
}
```

4xx 响应（429 除外）通常表示永久性的调用方错误，不应重试。

## 3. 熔断器 {#3-circuit-breaker}

`CircuitBreaker`（位于 `core.async.spawn_with`，并由 `core.async` 重新导出）会在调用 `is_call_allowed`、`record_success` 和 `record_failure` 时修改其状态机（三者均接受 `&mut self`）。在多任务间共享时，请用 `Shared<Mutex<CircuitBreaker>>` 对其进行包装，并在任意 `.await` 之前释放锁：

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

对于 Weft HTTP 处理器，`core.net.proxy.circuit_breaker.CircuitBreakerLayer` 提供了无锁原子中间件包装器（`CircuitBreakerLayer.new(5, 30_000, 2)` 或 `CircuitBreakerLayer.default()`）。

状态机如下：

```mermaid
stateDiagram-v2
    [*] --> Closed
    Closed --> Open: N 次失败
    Open --> HalfOpen: 冷却期已过
    HalfOpen --> Closed: 成功
    HalfOpen --> Open: 失败
```

- **Closed**：调用正常通过；失败会递增 `failure_count`。
- **Open**：调用快速失败，直至 `reset_timeout_ms` 到期。
- **HalfOpen**：最多放行 `half_open_max_calls` 次试探调用；一旦成功便返回 **Closed**，而任意失败都会重新触发熔断回到 **Open**。

根据你的 SLO 调整阈值。`CircuitBreakerConfig.new(5, 30_000, 1)` 表示在 5 次失败后触发熔断，等待 30 秒后进入 **HalfOpen**，并每次放行 1 次试探调用。

## 4. 舱壁隔离 {#4-bulkhead-isolation}

舱壁（bulkhead）是一种并发上限控制，用于防止某个子系统耗尽全部资源。在异步代码中使用 `core.async.semaphore.AsyncSemaphore`（其线程阻塞对应版本为 `core.sync.semaphore.Semaphore`）：

```verum
mount core.async.semaphore.{AsyncSemaphore};
mount core.context.standard.{Database};

context Summarizer {
    async fn summarise(rows: &QueryResult) -> Result<Summary, Error>;
}

let db_sem = AsyncSemaphore.new(20);    // 最多 20 个并发 DB 调用
let ai_sem = AsyncSemaphore.new(2);     // 最多 2 个 AI 调用（开销较高）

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

`AsyncSemaphore` 内部已自行管理共享状态，并会发放一个在销毁时自动归还许可的 RAII `SemaphorePermit`。如果没有 `ai_sem`，突发性的慢速摘要调用可能会饿死数据库处理器。加上它之后，超出的调用会等待许可，而数据库侧依然保持响应。

## 5. 限流器 {#5-rate-limiter}

`RateLimiter` 是一个仅包含单个同步方法的协议（protocol），标准库在 `core.net.proxy.rate_limit` 中提供了具体实现：

```verum
mount core.net.proxy.rate_limit.{RateLimiter, RateDecision, TokenBucket};
mount core.time.{Duration, Instant};

public type RateLimiter is protocol {
    fn try_admit(&mut self, cost: UInt64, now: Instant) -> RateDecision;
};

public type RateDecision is Admit | NotNow(Duration);
```

`TokenBucket.new(capacity, rate_per_s)` 先接收突发容量，再接收补充速率，因此“每秒 100 次、突发容量 10”写作 `TokenBucket.new(10_u64, 100_u64)`：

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
            sleep(wait).await;          // 由调用方选择限速策略
            Http.send(req).await
        }
    }
}
```

`try_admit` 严格来说只负责决策——它绝不会阻塞、排队或挂起任务。当令牌桶为空时，它会返回 `RateDecision.NotNow(Duration)`，告知距离下一个令牌可用的等待时间，由你决定是休眠等待、丢弃负载，还是以 HTTP 429 快速失败。在多个异步任务间共享时，请用 `Shared<Mutex<TokenBucket>>` 保护限流器，并在调用 `sleep(wait).await` 之前释放锁。

`LeakyBucket.new(capacity, rate_per_s)` 与 `SlidingWindow.new(limit, window_ms)` 实现了同一协议，分别用于输出平滑与滑动窗口计数；`KeyedRateLimiter` 可按 key 分发独立的限流器。

## 完整调用栈——将所有原语组合起来 {#the-full-stack-composing-everything}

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
        // 对每次尝试（含重试）进行限流
        let decision = {
            let mut guard = limiter.lock().unwrap_or_else(|p| p.into_inner());
            guard.try_admit(1_u64, Instant.now())
        };
        if let RateDecision.NotNow(wait) = decision {
            sleep(wait).await;
        }

        // 用单次尝试超时包裹受熔断器保护的调用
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

由内而外：**熔断器 → 单次尝试超时 → 重试 → 限流**。对每次尝试都检查限流器，可以确保重试风暴始终控制在出站预算之内。将 `timeout` 包裹在每次尝试外部可让每次重试拥有独立预算；若需要单一的端到端截止时间，则应将整个 `loop` 包裹在 `timeout` 中。

## 与取消机制良好协作 {#cancellation-plays-nicely}

这五个原语都能与 Verum 的结构化取消机制协作：

```verum
nursery(timeout: 30.secs()) {
    spawn resilient_call(&url_a, &breaker, &limiter);
    spawn resilient_call(&url_b, &breaker, &limiter);
}
// 超时后：两个调用都会被取消；休眠、超时与重试都会在各自的下一个 .await 挂起点响应取消。
```

## 可观测性 {#observability}

通过标准的 `Metrics` 上下文（`core.context.standard.Metrics`）上报弹性容错遥测数据：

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

每当 `try_admit` 返回 `RateDecision.NotNow(_)` 或触发重试时递增计数器（`Metrics.increment("upstream.rate_limited")`），并将 `Metrics` 路由至你的监控面板导出器（参见 [`stdlib/context`](/zh/docs/stdlib/context)）。

## 测试容错代码 {#testing-resilience-code}

在单元测试中无需真实网络流量即可确定性地验证熔断器状态转换：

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

对于端到端异步测试，可通过 `provide ... in { ... }` 注入 `Clock` 和 `Http` 的桩实现，从而在不依赖真实挂钟休眠的情况下复现截止时间与各类故障模式。

## 延伸阅读 {#see-also}

- **[`stdlib/async`](/zh/docs/stdlib/async)** — `timeout`、`AsyncSemaphore`、`Backoff`、`CircuitBreaker`、`execute_with_retry_config`。
- **[HTTP 客户端](/zh/docs/cookbook/http-client)** — 在真实请求中使用重试。
- **[TCP](/zh/docs/cookbook/tcp)** — 更底层的套接字容错。
- **[调度器](/zh/docs/cookbook/scheduler)** — 任务级别的舱壁组合。
- **[性能](/zh/docs/guides/performance)** — 容错与尾延迟之间的权衡。
