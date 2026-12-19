---
title: 超时、重试、熔断器与舱壁隔离
description: 应对不稳定远程服务的优雅容错模式。
locale: "zh"
canonicalId: "cookbook/resilience"
canonicalSha256: "c79903022301d445"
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
async fn call_with_budget(url: &Url) -> Result<Bytes, Error>
    using [Http]
{
    match timeout(5.secs(), Http.get(url)).await {
        Result.Ok(resp) => resp.body().await.map_err(Error.from),
        Result.Err(_)   => Result.Err(Error.Timeout),
    }
}
```

如果内部 Future 未能在 `duration` 内完成，`timeout(duration, future)` 会取消该 Future。取消是协作式的——取消会在内部 Future 自身的 `.await` 挂起点触发。

### 截止时间传播 {#deadline-propagation}

**截止时间（deadline）** 是任务必须完成的绝对时间点，而不是每次调用重新计时的相对超时。它在 RPC 调用链中非常有用：

```verum
async fn handle(req: Request) -> Response
    using [Database, Clock]
{
    let deadline = Clock.now() + Duration.from_header(&req.headers)
        .unwrap_or(3.secs());

    provide Deadline = deadline in {
        let user = lookup_user(req.id).await?;      // 可读取截止时间
        let orders = fetch_orders(user.id).await?;  // 可读取截止时间
        compose(user, orders)
    }
}

async fn fetch_orders(uid: UserId) -> List<Order>
    using [Database, Deadline]
{
    let remaining = Deadline.get() - Clock.now();
    if remaining <= Duration.ZERO {
        return Result.Err(Error.Deadline);
    }
    timeout(remaining, query_orders(uid)).await?
}
```

`Deadline` 上下文在嵌套调用之间分配同一个时间预算。最外层调用设置该预算；每个内层调用都遵守它。

## 2. 指数退避重试 {#2-retry-with-exponential-backoff}

```verum
async fn robust(url: &Url) -> Result<Bytes, Error>
    using [Http]
{
    execute_with_retry_config(
        || async { Http.get(url).await?.body().await },
        RetryConfig {
            max_attempts: 5,
            initial_backoff_ms: 200,
            max_backoff_ms: 10_000,
            backoff_factor: 2.0,
            jitter: true,
            retry_on: |e| matches_transient_error(e),
        },
    ).await
}
```

### 抖动 {#jitter}

将 `jitter: true` 打开。若没有抖动，在同一时刻失败的 *N* 个客户端会在同一时刻一齐重试，冲击服务端。加入抖动后，每个客户端会在时间窗口内随机选择重试时刻。

### 重试谓词 {#retry-predicate}

`retry_on` 允许你选择哪些错误值得重试。常见形式如下：

```verum
fn is_transient(e: &Error) -> Bool {
    match e {
        Error.Timeout => true,
        Error.Network(NetworkError.TemporaryFailure) => true,
        Error.Http(HttpError.Status(503 | 504 | 429)) => true,
        Error.Http(HttpError.Status(_)) => false,     // 永久性错误
        _ => false,
    }
}
```

4xx（429 除外）通常表示永久性的调用方错误，不应重试。

## 3. 熔断器 {#3-circuit-breaker}

```verum
let breaker = Shared.new(CircuitBreaker.new(CircuitBreakerConfig {
    failure_threshold: 5,
    reset_timeout_ms: 30_000,
    half_open_max_calls: 1,
}));

async fn call_breaker(b: &CircuitBreaker, url: &Url)
    -> Result<Bytes, Error>
    using [Http]
{
    if !b.is_call_allowed() {
        return Result.Err(Error.CircuitOpen);
    }
    match Http.get(url).await {
        Result.Ok(r)  => {
            match r.body().await {
                Result.Ok(v)  => { b.record_success(); Result.Ok(v) }
                Result.Err(e) => { b.record_failure(); Result.Err(Error.from(e)) }
            }
        }
        Result.Err(e) => { b.record_failure(); Result.Err(Error.from(e)) }
    }
}
```

状态机如下：

```mermaid
stateDiagram-v2
    [*] --> Closed
    Closed --> Open: N 次失败
    Open --> HalfOpen: 冷却期已过
    HalfOpen --> Closed: 成功
    HalfOpen --> Open: 失败
```

- **Closed**：调用正常通过；失败会递增计数器。
- **Open**：调用快速失败；周期性进入冷却期。
- **HalfOpen**：允许有限次数的试探调用；若全部成功则返回 Closed；若任一失败则回到 Open。

根据你的 SLO 调整阈值。`failure_threshold: 5` 配合 `reset_timeout_ms: 30_000` 表示“30 秒内失败 5 次即触发熔断”。

## 4. 舱壁隔离 {#4-bulkhead-isolation}

舱壁（bulkhead）是一种并发上限控制，用于防止某个子系统耗尽全部资源：

```verum
let db_sem = Shared.new(Semaphore.new(20));    // 最多 20 个并发 DB 调用
let ai_sem = Shared.new(Semaphore.new(2));     // 最多 2 个 AI 调用（开销较高）

async fn handle_request(req: Request) -> Response
    using [Database, AiClient]
{
    let db_permit = db_sem.acquire().await;
    let rows = Database.query(&req, List.new()).await?;
    drop(db_permit);

    let ai_permit = ai_sem.acquire().await;
    let summary = AiClient.summarise(&rows).await?;
    drop(ai_permit);

    Response.new(summary)
}
```

如果没有 `ai_sem`，突发的 AI 调用可能会占满所有任务槽位并饿死数据库处理器。加上它之后，AI 调用会排队等待，而 DB 侧仍保持响应能力。

## 5. 限流器 {#5-rate-limiter}

`RateLimiter` 是一个只包含单个同步方法的**协议（protocol）**，标准库提供的实现是具体的类型：

```verum
mount core.net.proxy.rate_limit.{RateLimiter, RateDecision, TokenBucket};

public type RateLimiter is protocol {
    fn try_admit(&mut self, cost: UInt64, now: Instant) -> RateDecision;
};

public type RateDecision is Admit | NotNow(Duration);
```

`TokenBucket.new(capacity, rate_per_s)` 中的 `capacity` 表示突发容量，因此“每秒 100 次、突发容量 10”写为 `TokenBucket.new(10, 100)`：

```verum
let mut limiter = TokenBucket.new(10, 100);

async fn outbound(req: &Request, limiter: &mut TokenBucket)
    -> Result<Response, Error>
    using [Http]
{
    match limiter.try_admit(1, Instant.now()) {
        RateDecision.Admit       => Http.send(req).await,
        RateDecision.NotNow(wait) => {
            sleep(wait).await;          // 由你决定的限速策略
            Http.send(req).await
        }
    }
}
```

**等待逻辑由你自己编写，这是一个值得了解的重要区别。** `try_admit` 只负责“决策”；它不会排队、阻塞或等待。它会返回 `NotNow(Duration)`——距离下一个令牌可用的等待时长——调用方自行决定是休眠等待、丢弃请求还是快速失败。本页早先曾展示过 `limiter.acquire(1).await`，暗示限流器会自动挂起任务。实际上并不存在这样的方法，按该方式编写的代码既无法编译也无法限速。

`LeakyBucket.new(capacity, rate_per_s)` 和 `SlidingWindow.new(limit, window_ms)` 实现了同一协议，分别用于严格平滑限速与固定窗口计数；`KeyedRateLimiter` 可按键对其中任意一种进行包装。

## 完整调用栈——将所有原语组合起来 {#the-full-stack-composing-everything}

```verum
async fn resilient_call(url: &Url, b: &CircuitBreaker, limiter: &RateLimiter)
    -> Result<Bytes, Error>
    using [Http]
{
    limiter.acquire(1).await;                            // 限流
    timeout(10.secs(),                                // 全局截止时间
        execute_with_retry_config(
            || call_breaker(b, url),                    // 重试 + 熔断器
            RetryConfig.exponential(3, 200.millis())),
    ).await?
}
```

由内而外：**限流 → 熔断器 → 重试 → 超时**。限流器置于最外层，这样即使发生重试风暴也会受到节流限制。超时置于重试栈内部（每次尝试拥有各自的时间预算）——如果你希望整个重试过程共享一个全局预算，可以对调两者位置。

## 与取消机制良好协作 {#cancellation-plays-nicely}

这五个原语都能与 Verum 的结构化取消机制协作：

```verum
nursery(timeout: 30.secs()) {
    spawn resilient_call(&url_a, &breaker, &limiter);
    spawn resilient_call(&url_b, &breaker, &limiter);
}
// 超时后：两个调用都会被取消；熔断器与重试都会响应取消并迅速返回。
```

## 可观测性 {#observability}

每个原语都会暴露监控指标：

```verum
let metrics = breaker.metrics();
print(f"state: {metrics.state}");            // Closed | Open | HalfOpen
print(f"failure count: {metrics.failures}");
print(f"last trip: {metrics.last_trip_at}");

let rl_metrics = limiter.metrics();
print(f"throttled: {rl_metrics.throttled_count}");
```

可以将这些指标接入 `Metrics` 上下文（参见 [`stdlib/sys`](/zh/docs/stdlib/sys)）用于构建监控面板。

## 测试容错代码 {#testing-resilience-code}

结合 `FakeClock` 与可注入的 `Http` mock：

```verum
@test
async fn breaker_trips_after_five_failures() {
    let mut mock_http = MockHttp.new()
        .on_get(url, || Result.Err(HttpError.Timeout));
    let breaker = CircuitBreaker.new(CircuitBreakerConfig {
        failure_threshold: 5, ..Default.default()
    });

    provide Http = mock_http in {
        for _ in 0..5 {
            let _ = call_breaker(&breaker, &url).await;
        }
        assert(!breaker.is_call_allowed());
    }
}
```

## 延伸阅读 {#see-also}

- **[`stdlib/async`](/zh/docs/stdlib/async)** — `timeout`、`RateLimiter`、`CircuitBreaker`、`execute_with_retry_config`。
- **[HTTP 客户端](/zh/docs/cookbook/http-client)** — 在真实请求中使用重试。
- **[TCP](/zh/docs/cookbook/tcp)** — 更底层的套接字容错。
- **[调度器](/zh/docs/cookbook/scheduler)** — 任务级别的舱壁组合。
- **[性能](/zh/docs/guides/performance)** — 容错与尾延迟之间的权衡。
