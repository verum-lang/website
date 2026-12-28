---
title: 超时、重试、熔断器与舱壁隔离
description: 应对不稳定远程服务的优雅容错模式——超时、指数退避、熔断器、舱壁隔离以及有界按键限流器。
locale: "zh"
canonicalId: "cookbook/resilience"
canonicalSha256: "ab736159ac2d06cd"
slug: "/zh/docs/cookbook/resilience"
---

# 弹性容错 {#resilience}

五个原语组合起来即可构建健壮的客户端与服务：

- **超时（Timeout）** — 在适当时机放弃等待。
- **重试（Retry）** — 在带抖动的退避后再次尝试。
- **熔断器（Circuit breaker）** — 停止持续冲击不健康的上游服务。
- **舱壁隔离（Bulkhead）** — 将故障子系统与健康子系统隔离开。
- **限流器（Rate limiter）** — 限制出站请求或单个客户端的请求频率。

本页先逐一介绍各个原语，再展示如何将它们叠加组合。

## 快速开始 {#quick-start}

不依赖外部网络，直接演练 Verum 内置的背压与自适应并发层：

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

## 共享 HTTP 接缝与错误类型 {#shared-http-seam-and-error-type}

`core.context.standard` 并未自带全局 `Http` 上下文；应用程序通常会声明一个薄封装的 `context Http`（在生产环境中由 `core.net.Http1Client` 支撑，在测试中由内存桩支撑），并配套定义一个领域错误和类型：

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

## 1. 超时 {#1-timeouts}

`core.net.http.Response` 会在返回前缓冲其响应体，因此读取载荷（`resp.into_body()` 或 `resp.body_bytes()`）是同步操作。请使用 `core.async.timeout` 包裹异步 HTTP 调用本身：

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

如果内部 Future 未能在 `duration` 内完成，`timeout(duration, future)` 会取消该 Future 并返回 `Result<F.Output, TimeoutError>`。取消是协作式的——取消会在内部 Future 自身的 `.await` 挂起点触发。

### 截止时间传播 {#deadline-propagation}

**截止时间（deadline）** 是整条调用链必须完成的绝对时间点，而不是每次调用重新计时的相对超时。声明一个 `Deadline` 上下文，通过 `provide` 语句绑定具体提供者，并在下游调用中读取剩余预算：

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

    let user = lookup_user(&req).await?;        // 观测 Deadline
    let orders = fetch_orders(user.id).await?;  // 观测 Deadline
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

`Deadline` 上下文在嵌套调用之间分配同一个时间预算：最外层处理程序通过 `provide` 设置该预算，每个下游被调用方都遵守剩余时间预算。

## 2. 指数退避重试 {#2-retry-with-exponential-backoff}

对于异步操作，请结合使用 `core.async.backoff.Backoff` 与 `core.async.timer.sleep`：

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

对于同步操作，标准库还提供以下工具：

- `core.base.retry`：`RetryOptions<E>`、`RetryBackoff`（`None`、`Immediate`、`Linear`、`Exponential`、`ExponentialJitter`、`Jittered`），以及 `retry_with_strategy(operation, options)`（另有 `retry`、`retry_jittered`、`retry_linear` 与 `retry_immediate`）。
- `core.async`：`RetryConfig.new(max_attempts, initial_delay_ms, max_delay_ms, backoff_factor)`，以及面向同步闭包 `fn() -> Result<T, Text>` 的 `execute_with_retry_config(op, config)`。

### 抖动 {#jitter}

优先选用 `Backoff.exponential_full_jitter` 或 `Backoff.exponential_decorrelated`（同步重试则选用 `RetryBackoff.ExponentialJitter`）。若没有抖动，在同一时刻失败的 *N* 个客户端会在同一时刻齐步重试，从而放大正在恢复的上游服务的负载。

### 重试谓词 {#retry-predicate}

过滤错误，使永久性失败能够快速失败，而不浪费重试次数：

```verum
mount core.net.http.{HttpError};

fn is_transient(e: &ServiceError) -> Bool {
    match e {
        ServiceError.Timeout => true,
        ServiceError.Http(HttpError.Timeout) => true,
        ServiceError.Http(HttpError.ConnectionFailed(_)) => true,
        ServiceError.Http(HttpError.IoFailure(_)) => true,
        ServiceError.Status(429 | 502 | 503 | 504) => true,
        ServiceError.Status(_) => false,     // 永久性 4xx / 不可重试状态码
        _ => false,
    }
}
```

4xx 响应（`429` 除外）通常表示永久性的调用方错误，不应重试。

## 3. 熔断器 {#3-circuit-breaker}

`CircuitBreaker`（位于 `core.async.spawn_with`，并由 `core.async` 重新导出）会在调用 `is_call_allowed`、`record_success` 和 `record_failure` 时修改其状态机（三者均接受 `&mut self`）。在多任务间共享时，请用 `Shared<Mutex<CircuitBreaker>>` 对其进行包装，并在任意 `.await` 之前释放锁：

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

对于 Weft HTTP 处理程序，`core.net.proxy.circuit_breaker.CircuitBreakerLayer` 提供了无锁的原子中间件包装器（`CircuitBreakerLayer.new(5, 30_000, 2)` 或 `CircuitBreakerLayer.default()`）。

状态机：

```mermaid
stateDiagram-v2
    [*] --> Closed
    Closed --> Open: 连续 N 次失败
    Open --> HalfOpen: 冷却期结束
    HalfOpen --> Closed: 试探成功
    HalfOpen --> Open: 试探失败
```

- **Closed（闭合）**：允许调用通过；失败会递增 `failure_count`。
- **Open（断开）**：在 `reset_timeout_ms` 逝去之前，所有调用快速失败。
- **HalfOpen（半开）**：最多允许 `half_open_max_calls` 次试探性调用；任意成功会恢复至 **Closed**，而任意失败会立即跳回 **Open**。

可随时通过 `breaker.state()` 和 `breaker.failure_count()` 检查熔断器当前的 `CircuitState` 与连续失败计数（或通过 `breaker.configuration()` 查看其配置的阈值）。
`CircuitBreakerConfig.new(5, 30_000, 1)` 会在连续 5 次失败后跳闸，等待 30 s 后进入 **HalfOpen**，并且每次允许 1 个试探性调用。

## 4. 舱壁隔离 {#4-bulkhead-isolation}

舱壁（bulkhead）是一个并发上限，用于防止某个缓慢的子系统耗尽资源从而拖垮健康子系统。在异步代码中请使用 `core.async.semaphore.AsyncSemaphore`（线程阻塞版本的对应物是 `core.sync.semaphore.Semaphore`）：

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

`AsyncSemaphore` 在内部管理其共享状态，并发放一个在丢弃时自动释放的 RAII `SemaphorePermit`。将 `db_sem`（例如 20 个许可）与 `ai_sem`（例如 2 个许可）隔离开来，可确保缓慢的摘要调用突发流量不会耗尽数据库并发度。

## 5. 限流器 {#5-rate-limiter}

`RateLimiter`（`core.net.proxy.rate_limit`）是一个只包含单个同步方法并返回 `RateDecision` 的协议：

```verum
mount core.net.proxy.rate_limit.{RateDecision, RateLimiter, TokenBucket};
mount core.time.{Duration, Instant};

public type RateLimiter is protocol {
    fn try_admit(&mut self, cost: UInt64, now: Instant) -> RateDecision;
};

public type RateDecision is Admit | NotNow(Duration);
```

### 单键令牌桶、漏桶与滑动窗口 {#single-key-token-bucket-leaky-bucket-and-sliding-window}

`TokenBucket.new(capacity, rate_per_s)` 的第一个参数为突发容量，第二个参数为填充速率，因此“每秒 100 次、突发上限为 10”写作 `TokenBucket.new(10_u64, 100_u64)`：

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
            sleep(wait).await;          // 调用方自行决定流控策略
            Http.send(req).await.map_err(ServiceError.Http)
        }
    }
}
```

`try_admit` 绝不会阻塞或挂起任务。当桶为空时，它返回 `RateDecision.NotNow(Duration)`，由调用方决定是休眠等待、卸除负载还是返回 HTTP `429`。跨异步任务共享时，请使用 `Shared<Mutex<TokenBucket>>` 保护限流器，并在调用 `sleep(wait).await` 之前释放锁。

`LeakyBucket.new(capacity, rate_per_s)` 可将输出平滑为稳定的漏出速率；`SlidingWindow.new(limit, window_ms)` 则通过严格的双桶滑动窗口强制执行不超过 `limit` 的上限（无超额突发）。

### 使用 `KeyedRateLimiter` 进行有界按键限流 {#bounded-per-key-rate-limiting-with-keyedratelimiter}

针对按 IP、按用户或按 API 密钥的配额限制，`KeyedRateLimiter<K, L>`（`core.net.proxy.rate_limit`）会按需延迟实例化每个键对应的限流器，并通过 O(1) LRU 缓存限制内存占用（`DEFAULT_MAX_KEYS = 65_536`）。

既可以通过普通构建函数 `KeyedRateLimiter.from_fn(builder, max_keys)` 构造，也可以通过装箱的 `Heap<dyn LimiterFactory<L>>` 使用 `KeyedRateLimiter.new(factory)` / `KeyedRateLimiter.with_max_keys(factory, max_keys)` 构造：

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

使用以下方法检查并管理活跃键表：

| 方法 | 用途 |
| --- | --- |
| `try_admit(key, cost, now)` | 放行或拒绝 `key`，按需延迟构造限流器，并在表满时驱逐最近最少使用的键。 |
| `keys()` / `len()` | 当前正在追踪的键数量。 |
| `max_keys()` | 配置的 LRU 容量上限（`DEFAULT_MAX_KEYS` 为 `65_536`）。 |
| `evictions()` | 因 LRU 容量压力而被驱逐的键的累计 `UInt64` 计数。 |
| `contains_key(&key)` | 检查 `key` 当前是否位于缓存中。 |
| `remove(&key)` / `clear()` | 显式移除单个键或重置缓存（保留 `evictions()` 计数）。 |

## 完整栈——将所有原语组合起来 {#the-full-stack-composing-everything}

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
        // 对每次尝试（包括重试）进行限流
        let decision = {
            let mut guard = limiter.lock().unwrap_or_else(|p| p.into_inner());
            guard.try_admit(1_u64, Instant.now())
        };
        if let RateDecision.NotNow(wait) = decision {
            sleep(wait).await;
        }

        // 单次尝试超时包裹受熔断器保护的调用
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

由内而外的层级为：**熔断器 → 单次尝试超时 → 重试 → 限流**。对每一次尝试都执行限流检查，可以将重试风暴控制在出站预算之内；将每次尝试包裹在 `timeout` 中会为每次重试分配独立预算；当你需要统一的端到端截止时间时，请将整个 `loop` 包裹在 `timeout` 中。

## 良好的取消协作 {#cancellation-plays-nicely}

这五个原语都能与结构化取消机制良好协作：

```verum
nursery(timeout: 30.secs()) {
    spawn resilient_call(&url_a, &breaker, &limiter);
    spawn resilient_call(&url_b, &breaker, &limiter);
}
// 超时后：两个调用都会在各自下一个 .await 点干净地取消。
```

## 可观测性 {#observability}

通过标准的 `Metrics` 上下文（`core.context.standard.Metrics`）发射弹性遥测指标：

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

每当 `try_admit` 返回 `RateDecision.NotNow(_)` 或触发重试时递增计数器（`Metrics.increment("upstream.rate_limited")`），并监控 `KeyedRateLimiter` 上的 `limiters.evictions()` 以及早发现基数饱和问题。参见 [`stdlib/context`](/zh/docs/stdlib/context)。

## 测试弹性代码 {#testing-resilience-code}

在单元测试中不依赖真实网络流量，确定性地验证熔断器状态转换：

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

对于端到端异步测试，请使用 `provide Clock = mock_clock, Http = mock_http { ... }`（语句块形式）注入 `Clock` 与 `Http` 的桩实现，从而在不依赖真实挂钟休眠的情况下获得确定性的截止时间与故障模式。

## 另请参阅 {#see-also}

- **[`stdlib/async`](/zh/docs/stdlib/async)** — `timeout`、`AsyncSemaphore`、`Backoff`、`CircuitBreaker`、`execute_with_retry_config`。
- **[HTTP 客户端](/zh/docs/cookbook/http-client)** — 在真实请求上的重试实践。
- **[HTTP 服务器](/zh/docs/cookbook/http-server)** — 服务端背压与中间件层。
- **[TCP](/zh/docs/cookbook/tcp)** — 更底层的套接字弹性控制。
- **[调度器](/zh/docs/cookbook/scheduler)** — 任务级别的舱壁组合。
- **[性能指南](/zh/docs/guides/performance)** — 弹性容错与尾延迟之间的权衡。
