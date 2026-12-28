---
title: 逾時、重試、斷路器與艙壁隔離
description: 針對不穩定遠端服務的優雅降級與容錯模式 — 逾時、指數退避、斷路器、艙壁隔離與有界鍵控速率限制器。
locale: "zh-tw"
canonicalId: "cookbook/resilience"
canonicalSha256: "ab736159ac2d06cd"
slug: "/zh-tw/docs/cookbook/resilience"
---

# 系統韌性 {#resilience}

五個原語可相互組合出強健的用戶端與服務：

- **逾時（Timeout）** — 適時放棄等待。
- **重試（Retry）** — 經過帶抖動（jitter）的退避延遲後再次嘗試。
- **斷路器（Circuit breaker）** — 停止持續衝擊不健康的上游服務。
- **艙壁（Bulkhead）** — 將失效的子系統與健康的子系統隔離。
- **速率限制器（Rate limiter）** — 限制對外或個別用戶端的請求頻率。

本頁將先個別示範每個原語，再展示如何將它們堆疊組合。

## 快速入門 {#quick-start}

不依賴外部網路，直接測試 Verum 內建的背壓（backpressure）與自適應並發（adaptive concurrency）層：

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

## 共用 HTTP 接縫與錯誤型別 {#shared-http-seam-and-error-type}

`core.context.standard` 並未提供全域的 `Http` 上下文；應用程式通常會在正式環境中宣告一層薄的 `context Http`（底層由 `core.net.Http1Client` 支援），並在測試中提供記憶體內存根（stub），同時搭配一個領域錯誤和型別（sum type）：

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

## 1. 逾時 {#1-timeouts}

`core.net.http.Response` 會在回傳前將主體緩衝完成，因此讀取酬載（`resp.into_body()` 或 `resp.body_bytes()`）是同步操作。請將非同步 HTTP 呼叫本身包裝在 `core.async.timeout` 中：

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

若內部 future 在 `duration` 到期前尚未完成，`timeout(duration, future)` 會將其取消並回傳 `Result<F.Output, TimeoutError>`。取消機制是協作式的 — 它會在內部 future 的 `.await` 點觸發。

### 期限傳播 {#deadline-propagation}

**期限（Deadline）**是指整個呼叫鏈必須完成任務的絕對時間點，而非針對單次呼叫重新計算的逾時時間。您可以宣告一個 `Deadline` 上下文、透過 `provide` 陳述式繫結具體的提供者，並在下游呼叫中讀取剩餘的時間預算：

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

    let user = lookup_user(&req).await?;        // 觀察 Deadline
    let orders = fetch_orders(user.id).await?;  // 觀察 Deadline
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

`Deadline` 上下文會將單一時間預算分配到所有巢狀呼叫之間：最外層的處理常式透過 `provide` 設定期限，而每個下游被呼叫端則會遵守所剩餘的時間預算。

## 2. 指數退避重試 {#2-retry-with-exponential-backoff}

針對非同步操作，請將 `core.async.backoff.Backoff` 與 `core.async.timer.sleep` 配對使用：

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

針對同步操作，標準程式庫亦提供：

- `core.base.retry`：`RetryOptions<E>`、`RetryBackoff`（`None`、`Immediate`、`Linear`、`Exponential`、`ExponentialJitter`、`Jittered`），以及 `retry_with_strategy(operation, options)`（另有 `retry`、`retry_jittered`、`retry_linear` 與 `retry_immediate`）。
- `core.async`：`RetryConfig.new(max_attempts, initial_delay_ms, max_delay_ms, backoff_factor)` 與 `execute_with_retry_config(op, config)`，供同步的 `fn() -> Result<T, Text>` 閉包使用。

### 抖動（Jitter） {#jitter}

請優先選用 `Backoff.exponential_full_jitter` 或 `Backoff.exponential_decorrelated`（在同步重試時則使用 `RetryBackoff.ExponentialJitter`）。若缺乏抖動機制，在同一時刻失敗的 *N* 個用戶端將會同步重試，使正在恢復中的上游服務承受倍增的衝擊負載。

### 重試述詞 {#retry-predicate}

篩選錯誤，讓永久性失敗能立即中止（fail fast），而非浪費重試次數：

```verum
mount core.net.http.{HttpError};

fn is_transient(e: &ServiceError) -> Bool {
    match e {
        ServiceError.Timeout => true,
        ServiceError.Http(HttpError.Timeout) => true,
        ServiceError.Http(HttpError.ConnectionFailed(_)) => true,
        ServiceError.Http(HttpError.IoFailure(_)) => true,
        ServiceError.Status(429 | 502 | 503 | 504) => true,
        ServiceError.Status(_) => false,     // 永久性 4xx / 不可重試的狀態碼
        _ => false,
    }
}
```

4xx 回應（除了 `429` 之外）通常代表呼叫端的永久性錯誤；請勿重試這類回應。

## 3. 斷路器 {#3-circuit-breaker}

`CircuitBreaker`（定義於 `core.async.spawn_with`，由 `core.async` 重新匯出）會在呼叫 `is_call_allowed`、`record_success` 與 `record_failure` 時改變其狀態機（三者皆接收 `&mut self`）。當跨任務共用時，請將其包裝在 `Shared<Mutex<CircuitBreaker>>` 中，並務必在執行任何 `.await` 前釋放鎖定：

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

對於 Weft HTTP 處理常式，`core.net.proxy.circuit_breaker.CircuitBreakerLayer` 提供了無鎖原子中介層包裝（`CircuitBreakerLayer.new(5, 30_000, 2)` 或 `CircuitBreakerLayer.default()`）。

狀態機：

```mermaid
stateDiagram-v2
    [*] --> Closed
    Closed --> Open: 發生 N 次失敗
    Open --> HalfOpen: 冷卻時間已過
    HalfOpen --> Closed: 成功
    HalfOpen --> Open: 失敗
```

- **Closed**：呼叫正常通過；發生失敗時會遞增 `failure_count`。
- **Open**：在 `reset_timeout_ms` 經過前，所有呼叫皆快速失敗。
- **HalfOpen**：最多允許 `half_open_max_calls` 次試探性呼叫進入；一旦成功即回到 **Closed**，若失敗則立刻跳回 **Open**。

可隨時透過 `breaker.state()` 與 `breaker.failure_count()` 檢視斷路器目前的 `CircuitState` 與連續失敗計數器（或透過 `breaker.configuration()` 檢視其設定的門檻值）。`CircuitBreakerConfig.new(5, 30_000, 1)` 會在五次失敗後跳脫開啟、等待 30 秒進入 **HalfOpen**，並一次允許一次試探性呼叫。

## 4. 艙壁 — 隔離 {#4-bulkhead-isolation}

艙壁（Bulkhead）是一種並行數上限機制，可防止單一緩慢的子系統耗盡健康子系統的資源。在非同步程式碼中請使用 `core.async.semaphore.AsyncSemaphore`（執行緒阻塞對應版本為 `core.sync.semaphore.Semaphore`）：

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

`AsyncSemaphore` 會在內部管理其共享狀態，並核發具 RAII 語意的 `SemaphorePermit`（於卸除時自動釋放）。將 `db_sem`（例如 20 個許可證）與 `ai_sem`（例如 2 個許可證）隔離，可確保突發的緩慢摘要呼叫不會耗盡資料庫的並行處理能力。

## 5. 速率限制器 {#5-rate-limiter}

`RateLimiter`（`core.net.proxy.rate_limit`）是一個協定，僅包含一個回傳 `RateDecision` 的同步方法：

```verum
mount core.net.proxy.rate_limit.{RateDecision, RateLimiter, TokenBucket};
mount core.time.{Duration, Instant};

public type RateLimiter is protocol {
    fn try_admit(&mut self, cost: UInt64, now: Instant) -> RateDecision;
};

public type RateDecision is Admit | NotNow(Duration);
```

### 單一鍵值權杖桶、漏桶與滑動視窗 {#single-key-token-bucket-leaky-bucket-and-sliding-window}

`TokenBucket.new(capacity, rate_per_s)` 的第一個參數為突發容量（burst capacity），第二個參數為補充速率（refill rate），因此「每秒 100 次、突發容量 10」寫為 `TokenBucket.new(10_u64, 100_u64)`：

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
            sleep(wait).await;          // 由呼叫端決定節流策略
            Http.send(req).await.map_err(ServiceError.Http)
        }
    }
}
```

`try_admit` 絕不會阻塞或暫停任務。當權杖桶已空時，它會回傳 `RateDecision.NotNow(Duration)`，讓呼叫端決定要休眠等待、卸載（shed load）或回傳 HTTP `429`。當跨非同步任務共用時，請以 `Shared<Mutex<TokenBucket>>` 保護限制器，並在 `sleep(wait).await` 之前釋放鎖定。

`LeakyBucket.new(capacity, rate_per_s)` 可將輸出平滑化為穩定的汲取速率，而 `SlidingWindow.new(limit, window_ms)` 則會透過雙桶滑動視窗嚴格強制執行上限，避免出現高於 `limit` 的突發流量。

### 使用 `KeyedRateLimiter` 進行有界逐鍵速率限制 {#bounded-per-key-rate-limiting-with-keyedratelimiter}

針對逐 IP、逐使用者或逐 API 金鑰的配額限制，`KeyedRateLimiter<K, L>`（`core.net.proxy.rate_limit`）會按需延遲具現化每個鍵值的限制器，並以 O(1) LRU 快取限制記憶體用量（`DEFAULT_MAX_KEYS = 65_536`）。

可透過純建構器函式 `KeyedRateLimiter.from_fn(builder, max_keys)` 建構，或透過裝箱的 `Heap<dyn LimiterFactory<L>>` 呼叫 `KeyedRateLimiter.new(factory)` / `KeyedRateLimiter.with_max_keys(factory, max_keys)` 來建構：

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

使用以下方法檢視與管理作用中的鍵表：

| 方法 | 用途 |
| --- | --- |
| `try_admit(key, cost, now)` | 准許或拒絕 `key`，在必要時延遲建構限制器，並於已滿時逐出最近最少使用的鍵。 |
| `keys()` / `len()` | 目前追蹤中的鍵數量。 |
| `max_keys()` | 已組態的 LRU 容量上限（`DEFAULT_MAX_KEYS` 為 `65_536`）。 |
| `evictions()` | 因 LRU 容量壓力而遭逐出的累積鍵數量（`UInt64`）。 |
| `contains_key(&key)` | 檢查 `key` 目前是否位於快取中。 |
| `remove(&key)` / `clear()` | 明確移除單一鍵值或重置整個快取（保留 `evictions()` 計數）。 |

## 完整堆疊 — 組合所有原語 {#the-full-stack-composing-everything}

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
        // 對每次嘗試（含重試）進行速率限制
        let decision = {
            let mut guard = limiter.lock().unwrap_or_else(|p| p.into_inner());
            guard.try_admit(1_u64, Instant.now())
        };
        if let RateDecision.NotNow(wait) = decision {
            sleep(wait).await;
        }

        // 針對受斷路器保護的呼叫套用單次嘗試逾時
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

由內而外：**斷路器 → 單次嘗試逾時 → 重試 → 速率限制**。在每次嘗試時檢查速率限制器，能確保重試風暴仍控制在對外流量預算之內。將每次嘗試包裝在 `timeout` 中可為每次嘗試設定獨立預算；若需要單一的端對端總期限，請改為將整個 `loop` 包裝在 `timeout` 中。

## 優雅配合取消機制 {#cancellation-plays-nicely}

這五個原語皆能與結構化取消機制協作：

```verum
nursery(timeout: 30.secs()) {
    spawn resilient_call(&url_a, &breaker, &limiter);
    spawn resilient_call(&url_b, &breaker, &limiter);
}
// 逾時發生時：兩項呼叫皆會在下一個 .await 點乾淨地取消。
```

## 可觀測性 {#observability}

透過標準 `Metrics` 上下文（`core.context.standard.Metrics`）發出系統韌性遙測指標：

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

每當 `try_admit` 回傳 `RateDecision.NotNow(_)` 或觸發重試時即遞增計數器（`Metrics.increment("upstream.rate_limited")`），並監控 `KeyedRateLimiter` 上的 `limiters.evictions()` 以及早察覺基數飽和（cardinality saturation）。請參閱 [`stdlib/context`](/zh-tw/docs/stdlib/context)。

## 測試系統韌性程式碼 {#testing-resilience-code}

在單元測試中不依賴實際網路流量，以決定性方式驗證斷路器的狀態轉移：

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

針對端對端非同步測試，請使用 `provide Clock = mock_clock, Http = mock_http { ... }`（陳述式區塊形式）安裝 `Clock` 與 `Http` 的存根實作，使期限與失敗模式無須實際等待系統時鐘休眠即可具決定性地重現。

## 延伸閱讀 {#see-also}

- **[`stdlib/async`](/zh-tw/docs/stdlib/async)** — `timeout`、`AsyncSemaphore`、`Backoff`、`CircuitBreaker`、`execute_with_retry_config`。
- **[HTTP 用戶端](/zh-tw/docs/cookbook/http-client)** — 在真實請求上套用重試機制。
- **[HTTP 伺服器](/zh-tw/docs/cookbook/http-server)** — 伺服器端背壓控制與中介層。
- **[TCP](/zh-tw/docs/cookbook/tcp)** — 較底層的 socket 韌性模式。
- **[排程器](/zh-tw/docs/cookbook/scheduler)** — 在任務層級組合艙壁隔離。
- **[效能指南](/zh-tw/docs/guides/performance)** — 系統韌性與尾端延遲（tail latency）的權衡。
