---
title: 逾時、重試、斷路器與艙壁隔離
description: 針對不穩定遠端服務的優雅降級與容錯模式。
locale: "zh-tw"
canonicalId: "cookbook/resilience"
canonicalSha256: "b90cf00b25183310"
slug: "/zh-tw/docs/cookbook/resilience"
---

# 系統韌性 {#resilience}

五個原語可相互組合出強健的用戶端：

- **逾時（Timeout）** — 適時放棄等待。
- **重試（Retry）** — 經過退避延遲後再次嘗試。
- **斷路器（Circuit breaker）** — 停止持續衝擊不健康的服務。
- **艙壁（Bulkhead）** — 將失效的子系統與健康的子系統隔離。
- **速率限制器（Rate limiter）** — 限制對外請求的頻率。

本頁將先個別介紹這五種模式，再示範如何將它們堆疊組合。

## 1. 逾時 {#1-timeouts}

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

若內部 future 未能在 `duration` 內完成，`timeout(duration, future)` 會將其取消並回傳 `Result<F.Output, TimeoutError>`。此取消機制是協作式的 — 取消動作會在內部 future 自身的 `.await` 點觸發。

### 期限傳播 {#deadline-propagation}

**期限（Deadline）**是指整條呼叫鏈必須完成的絕對時間點，而非每次呼叫重新計算的逾時時間。這在 RPC 呼叫鏈中特別實用：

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
        let user = lookup_user(req.id).await?;      // 可讀取 deadline
        let orders = fetch_orders(user.id).await?;  // 可讀取 deadline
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

`Deadline` 上下文會在巢狀呼叫之間分配單一的時間預算。由最外層呼叫設定期限，每個內層呼叫則遵循該期限。

## 2. 指數退避重試 {#2-retry-with-exponential-backoff}

針對非同步操作，請將 `core.async.backoff.Backoff` 與 `core.async.timer.sleep` 搭配使用：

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

針對同步操作，標準程式庫也提供了以下工具：

- `core.base.retry`：`RetryOptions<E>`、`RetryBackoff`（`None`、`Immediate`、`Linear`、`Exponential`、`ExponentialJitter`、`Jittered`），以及 `retry_with_strategy(operation, options)`（另有 `retry`、`retry_jittered`、`retry_linear` 與 `retry_immediate`）。
- `core.async`：`RetryConfig.new(max_attempts, initial_delay_ms, max_delay_ms, backoff_factor)` 與 `execute_with_retry_config(op, config)`，適用於同步的 `fn() -> Result<T, Text>` 閉包。

### 抖動 {#jitter}

請優先選用 `Backoff.exponential_full_jitter` 或 `Backoff.exponential_decorrelated`（同步重試則選用 `RetryBackoff.ExponentialJitter`）。若缺乏抖動（jitter），在同一瞬間失敗的 *N* 個用戶端將會在同一瞬間全部重試，進而癱瘓伺服器。加入抖動後，每個用戶端會將重試分散在時間視窗內。

### 重試述詞 {#retry-predicate}

過濾錯誤類型，使永久性失敗能夠快速失敗，避免浪費重試次數：

```verum
mount core.net.http.{HttpError};

fn is_transient(e: &Error) -> Bool {
    match e {
        Error.Timeout => true,
        Error.Http(HttpError.Timeout) => true,
        Error.Http(HttpError.ConnectionFailed(_)) => true,
        Error.Http(HttpError.IoFailure(_)) => true,
        Error.Status(429 | 502 | 503 | 504) => true,
        Error.Status(_) => false,     // 永久性 4xx / 不可重試的狀態碼
        _ => false,
    }
}
```

4xx 回應（429 除外）通常代表呼叫端存在永久性程式錯誤，請勿重試這類錯誤。

## 3. 斷路器 {#3-circuit-breaker}

`CircuitBreaker`（定義於 `core.async.spawn_with`，並由 `core.async` 重新匯出）會在呼叫 `is_call_allowed`、`record_success` 與 `record_failure` 時改變其狀態機（三者皆接收 `&mut self`）。當需要跨任務共享時，請將其包裝在 `Shared<Mutex<CircuitBreaker>>` 中，並在任何 `.await` 之前釋放鎖定：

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

對於 Weft HTTP 處理常式，`core.net.proxy.circuit_breaker.CircuitBreakerLayer` 提供了無鎖原子操作的中介軟體包裝器（`CircuitBreakerLayer.new(5, 30_000, 2)` 或 `CircuitBreakerLayer.default()`）。

狀態機如下：

```mermaid
stateDiagram-v2
    [*] --> Closed
    Closed --> Open: 發生 N 次失敗
    Open --> HalfOpen: 冷卻時間結束
    HalfOpen --> Closed: 成功
    HalfOpen --> Open: 失敗
```

- **Closed（關閉）**：允許呼叫通過；失敗時會遞增 `failure_count`。
- **Open（斷開）**：呼叫會立即快速失敗，直到 `reset_timeout_ms` 經過為止。
- **HalfOpen（半開）**：最多允許 `half_open_max_calls` 次試探性呼叫；成功則回到 **Closed**，任何失敗則再次跳回 **Open**。

請依據你的 SLO 調整門檻值。`CircuitBreakerConfig.new(5, 30_000, 1)` 會在連續五次失敗後斷開、等待 30 秒後進入 **HalfOpen**，並每次允許一次試探性呼叫。

## 4. 艙壁 — 隔離 {#4-bulkhead-isolation}

艙壁（Bulkhead）是一種並行上限機制，可防止單一子系統耗盡所有資源。在非同步程式碼中請使用 `core.async.semaphore.AsyncSemaphore`（`core.sync.semaphore.Semaphore` 則是執行緒阻塞式的對應版本）：

```verum
mount core.async.semaphore.{AsyncSemaphore};
mount core.context.standard.{Database};

context Summarizer {
    async fn summarise(rows: &QueryResult) -> Result<Summary, Error>;
}

let db_sem = AsyncSemaphore.new(20);    // 最多同時允許 20 個資料庫呼叫進行中
let ai_sem = AsyncSemaphore.new(2);     // 最多同時允許 2 個 AI 呼叫（成本高昂）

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

`AsyncSemaphore` 內部已自行管理共享狀態，並會發放一個 RAII `SemaphorePermit`，在釋放（drop）時自動歸還許可。若沒有 `ai_sem`，一波緩慢的摘要請求突增可能會讓資料庫處理常式陷入資源飢餓；有了它，超額呼叫會等待許可，而資料庫端則能保持回應順暢。

## 5. 速率限制器 {#5-rate-limiter}

`RateLimiter` 是僅包含單一同步方法的協定，而標準程式庫在 `core.net.proxy.rate_limit` 中提供了具體實作：

```verum
mount core.net.proxy.rate_limit.{RateLimiter, RateDecision, TokenBucket};
mount core.time.{Duration, Instant};

public type RateLimiter is protocol {
    fn try_admit(&mut self, cost: UInt64, now: Instant) -> RateDecision;
};

public type RateDecision is Admit | NotNow(Duration);
```

`TokenBucket.new(capacity, rate_per_s)` 的第一個參數為突發容量（burst capacity），第二個參數為補充速率，因此「每秒 100 次、突發容量 10」的設定寫法為 `TokenBucket.new(10_u64, 100_u64)`：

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
            sleep(wait).await;          // 由呼叫端決定節流策略
            Http.send(req).await
        }
    }
}
```

`try_admit` 純粹是一個決策函式 — 它絕不會阻塞、排隊或暫停任務。當權杖桶為空時，它會回傳 `RateDecision.NotNow(Duration)`，告知距離下一個可用權杖還需等待多久，讓你自行決定要睡眠等待、卸載負載，或是直接以 HTTP 429 快速失敗。跨非同步任務共享時，請用 `Shared<Mutex<TokenBucket>>` 保護限制器，並在執行 `sleep(wait).await` 之前釋放鎖定。

`LeakyBucket.new(capacity, rate_per_s)` 與 `SlidingWindow.new(limit, window_ms)` 也實作了相同的協定，分別用於輸出平滑化與滑動視窗計數；`KeyedRateLimiter` 則會依鍵值（key）分派各自的限制器。

## 完整堆疊 — 組合所有原語 {#the-full-stack-composing-everything}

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
        // 對每一次嘗試（包含重試）進行速率限制
        let decision = {
            let mut guard = limiter.lock().unwrap_or_else(|p| p.into_inner());
            guard.try_admit(1_u64, Instant.now())
        };
        if let RateDecision.NotNow(wait) = decision {
            sleep(wait).await;
        }

        // 以單次嘗試逾時包裝受斷路器保護的呼叫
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

由內而外的組合順序為：**斷路器 → 單次嘗試逾時 → 重試 → 速率限制**。對每次嘗試都檢查速率限制器，能確保重試風暴仍控制在對外流量預算內。將 `timeout` 包在每次嘗試外層能讓每次重試都有獨立的時間預算；若你需要單一的端對端期限，請改將 `timeout` 包在整個 `loop` 外層。

## 與取消機制協同運作 {#cancellation-plays-nicely}

這五個原語皆能與 Verum 的結構化取消（structured cancellation）良好協作：

```verum
nursery(timeout: 30.secs()) {
    spawn resilient_call(&url_a, &breaker, &limiter);
    spawn resilient_call(&url_b, &breaker, &limiter);
}
// 逾時時：兩個呼叫都會被取消；睡眠、逾時與重試
// 都會在下一個 .await 點遵循取消訊號。
```

## 可觀測性 {#observability}

透過標準的 `Metrics` 上下文（`core.context.standard.Metrics`）發出系統韌性遙測資料：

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

每當 `try_admit` 回傳 `RateDecision.NotNow(_)` 或觸發重試時就遞增計數器（`Metrics.increment("upstream.rate_limited")`），並將 `Metrics` 導向你的儀表板匯出器（請參閱 [`stdlib/context`](/zh-tw/docs/stdlib/context)）。

## 測試韌性程式碼 {#testing-resilience-code}

在單元測試中以決定性的方式驗證斷路器狀態轉換，無需真實網路流量：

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

針對端對端非同步測試，請透過 `provide ... in { ... }` 注入 `Clock` 與 `Http` 的替身（stub）實作，使期限與失敗模式都能在不需實際等待掛鐘時間的情況下重現。

## 延伸閱讀 {#see-also}

- **[`stdlib/async`](/zh-tw/docs/stdlib/async)** — `timeout`、`AsyncSemaphore`、`Backoff`、`CircuitBreaker`、`execute_with_retry_config`。
- **[HTTP 用戶端](/zh-tw/docs/cookbook/http-client)** — 在真實請求上進行重試。
- **[TCP](/zh-tw/docs/cookbook/tcp)** — 較底層的 socket 韌性處理。
- **[排程器](/zh-tw/docs/cookbook/scheduler)** — 任務層級的艙壁組合。
- **[效能指南](/zh-tw/docs/guides/performance)** — 系統韌性與尾端延遲的權衡。
