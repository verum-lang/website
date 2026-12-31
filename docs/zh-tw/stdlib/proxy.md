---
sidebar_position: 39
title: "core.net.proxy — L7 反向代理工具組"
description: "上游連線池、主動式健康檢查、負載平衡器（round-robin、隨機、加權最少連線）、Hystrix 風格斷路器、具預算的重試層，以及權杖桶／漏桶／滑動視窗限流器。"
status: partial
status_detail: "直譯器一致性測試已於 core-tests/net/proxy 的 7 個測試套件中通過 6 個（傘狀模組、upstream_pool、loadbalancer、circuit_breaker、health_check 與 retry）；rate_limit 已通過迴歸測試套件，而其單元測試套件仍受阻於 KeyedRateLimiter.from_fn 中的泛型 Hash 約束。即時時鐘／上游傳輸測試夾具與原生 AOT 對等性則另行追蹤。"
locale: "zh-tw"
canonicalId: "stdlib/proxy"
canonicalSha256: "7b4bde549aa0d262"
slug: "/zh-tw/docs/stdlib/proxy"
---

# `core.net.proxy` — L7 反向代理工具組 {#core-net-proxy-l7-reverse-proxy-toolkit}

`core.net.proxy` 是 Verum 反向代理堆疊中負責可組合韌性的半邊（位於 `core/rings.toml` 的 **Ring 5 — domain**）。相較於 [`core.net.weft`](/zh-tw/docs/stdlib/net/weft/overview) 提供 HTTP 伺服器架構（路由、中介軟體管線、請求／回應型別、連線管理），`core.net.proxy` 則提供 API 閘道與服務網格資料平面所需的韌性建構積木：上游連線池、主動式健康檢查、負載平衡器、斷路器、具預算的重試層，以及獨立限流器。

每個原語皆可獨立使用——例如以 `CircuitBreakerLayer` 包裝後端用戶端，或以 `TokenBucket` 強制執行個別呼叫端配額——同時這些層型別亦能透過 `core.net.weft.service.{Layer, ServiceBuilder}` 直接組合進 Weft 中介軟體堆疊之中。

## 選擇代理原語 {#choosing-a-proxy-primitive}

| 需求 | 使用項目 | 模組 |
| --- | --- | --- |
| 依來源端複用閒置 TCP 串流，並提供有界租約與 TTL 逐出 | `Upstream`、`UpstreamPool`、`ConnectionLease` | `core.net.proxy.upstream_pool` |
| 定期背景探測與共用不可分割健康狀態 | `ActiveHealthChecker`、`HealthCheck`、`HealthProbe`、`ProxyHealthStatus` | `core.net.proxy.health_check` |
| 將請求分配至健康上游（round-robin、隨機、加權最少連線） | `LoadBalancer`、`LbPool`、`UpstreamEntry` | `core.net.proxy.loadbalancer` |
| 以三態（開啟／半開／關閉）斷路器隔離故障後端 | `CircuitBreakerLayer`、`CircuitBreakerHandler` | `core.net.proxy.circuit_breaker` |
| 在共用預算與冪等性策略下重試暫時性故障 | `RetryLayer`、`RetryHandler`、`RetryBudget`、`NonIdempotentPolicy` | `core.net.proxy.retry` |
| 強制執行個別請求或依鍵准入配額（權杖桶、漏桶、滑動視窗） | `RateLimiter`、`TokenBucket`、`LeakyBucket`、`SlidingWindow`、`KeyedRateLimiter` | `core.net.proxy.rate_limit` |
| 完整的 HTTP 伺服器路由、提取器與中介軟體管線 | [`core.net.weft`](/zh-tw/docs/stdlib/net/weft/overview)（`Layer`、`ServiceBuilder`） | `core.net.weft` |

## 快速入門 {#quick-start}

定義上游後端並透過權杖桶限流器放行請求：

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

## 模組配置 {#module-layout}

| 子模組 | 掛載路徑 | 關鍵型別與角色 |
| --- | --- | --- |
| 上游連線池 | `core.net.proxy.upstream_pool` | `Upstream`、`UpstreamPool`、`ConnectionLease` — 依來源端複用閒置 TCP |
| 健康檢查 | `core.net.proxy.health_check` | `ProxyHealthStatus`、`HealthCheck`、`HealthProbe`、`ActiveHealthChecker`、`HealthCheckError` |
| 負載平衡器 | `core.net.proxy.loadbalancer` | `LoadBalancer`（`RoundRobin`、`Random`、`WeightedLeastConn`）、`UpstreamEntry`、`LbPool` |
| 斷路器 | `core.net.proxy.circuit_breaker` | `CircuitBreakerLayer`、`CircuitBreakerHandler` — 三態故障斷路器 |
| 重試 | `core.net.proxy.retry` | `RetryLayer`、`RetryHandler`、`RetryBudget`、`NonIdempotentPolicy` |
| 限流 | `core.net.proxy.rate_limit` | `RateLimiter`、`RateDecision`、`TokenBucket`、`LeakyBucket`、`SlidingWindow`、`KeyedRateLimiter`、`LimiterFactory`、`DEFAULT_MAX_KEYS` |

## 上游連線池（`upstream_pool`） {#upstream-connection-pool-upstreampool}

`Upstream` 透過 `(scheme, host, port)` 識別來源端，並附帶選用的人類可讀 `name` 與排程 `weight`（預設 `1`）。`PartialEq` 僅比較 `(scheme, host, port)`，因此變更 `name` 或 `weight` 不會改變連線池鍵值。

`UpstreamPool.acquire(&upstream)` 會從該來源端借出一條可用的閒置 TCP 串流，或在釋放連線池互斥鎖的情況下非同步撥號建立新的 `TcpStream`。回傳的仿射 `ConnectionLease` 獨佔擁有該串流，直到其被卸除（drop）或明確關閉為止。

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

    // 卸除 `lease` 會將串流歸還至連線池。
    // 若發生協定錯誤，請捨棄而非歸還：
    lease.close();
    Result.Ok(())
}
```

### 連線池保留語意 {#pool-retention-semantics}

- `UpstreamPool.default()` 總計最多保留 100 條閒置串流、每個來源端最多 10 條，並在閒置 90 秒後使其逾期（當 `max_lifetime_ms <= 0` 時不限制最大存活期）。
- 零容量（`max_idle <= 0`、`max_per_host <= 0` 或 `idle_timeout_ms <= 0`）會停用連線保留。
- 當某個來源端達到每主機上限時，歸還連線會逐出該來源端最舊的閒置串流。當全域上限已滿但來源端尚未達到每主機上限時，傳入的串流會在卸除時關閉。
- `acquire` 會捨棄閒置時間已達 `idle_timeout_ms` 或自開啟起存活時間已達 `max_lifetime_ms` 的項目（兩者皆以單調時鐘 `Instant` 量測）。
- `idle_count(&origin)` 回報該來源端目前儲存的閒置串流數量。當來源端需要加密傳輸時，請另行套用 TLS。

## 健康檢查（`health_check`） {#health-checks-healthcheck}

`ActiveHealthChecker` 將一個 `Upstream` 與一個共用的 `ProxyHealthStatus`（透過 `status.clone_handle()` 複製，使負載平衡器觀測到同一組不可分割狀態）配對至一項 `HealthCheck` 策略（`Disabled`、`Active { ... }` 或 `Passive { ... }`）。

呼叫端提供實作 `HealthProbe` 的傳輸層：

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

- 健康的 2xx 回應請回傳 `Result.Ok(true)`，不健康的 HTTP 狀態請回傳 `Result.Ok(false)`，而傳輸層級失敗則回傳 `Result.Err(HealthCheckError)`（`Connect(Text)`、`Timeout`、`InvalidResponse`）。
- `ActiveHealthChecker.tick(&probe)` 會遞增 `probes_attempted()`、執行一次探測、透過 `record_outcome` 記錄結果，並將傳輸錯誤回傳給呼叫端。
- `ActiveHealthChecker.run(&probe)` 以 `period_ms` 為週期迴圈執行，將傳輸錯誤視為探測失敗，使暫時性網路故障不會中止迴圈。`stop()` 請求優雅關閉。`Disabled` 與 `Passive` 策略呼叫 `run` 時會立即返回。
- `HealthCheck.active(period_ms, path)` 使用 `1000` 毫秒逾時，在連續 `3` 次失敗後將上游標記為不健康，並在連續 `2` 次成功後恢復。

## 負載平衡（`loadbalancer`） {#load-balancing-loadbalancer}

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

| 策略 | 選取規則 | 適用情境 |
| --- | --- | --- |
| `RoundRobin` | 以不可分割游標對連線池大小取模，掃描第一個健康項目 | 同質上游之間的均勻負載 |
| `Random` | 依據呼叫端提供的 `req_salt` 計算決定性偏移量，掃描健康項目 | 避免共享游標爭用的偏斜負載 |
| `WeightedLeastConn` | 在健康項目中最小化 `(in_flight * 1000) / max(weight, 1)` | 混合容量機群或請求延遲變動大的場景 |

`LbPool.pick(req_salt)` 回傳索引至 `entries` 的 `Maybe<Int>`，若連線池為空或沒有健康項目則回傳 `Maybe.None`。`LbPool.entry(index)` 借用 `&UpstreamEntry`（超出範圍的索引回傳 `Maybe.None`）。分派請求時請呼叫 `entry.mark_acquire()`，完成時呼叫 `entry.mark_release()`。

:::note{title="原生特化說明"}
在直譯器下，標記項目會如預期般更新後續的加權選取。`LbPool.new` 內部共享不可分割計數器在原生 macOS AOT 特化上目前存在程式碼產生限制。
:::

## 斷路器（`circuit_breaker`） {#circuit-breaker-circuitbreaker}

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
    3,       // success_threshold（已儲存；HalfOpen 目前在 1 次探測成功後即關閉）
);
```

### 失敗分類 {#failure-classification}

`CircuitBreakerHandler` 若且唯若符合下列條件時，才將一次調用視為失敗：

- 內部處理器回傳 `Result.Err(e)`，且 `e.category().is_retryable()` 為 `true`（`Transient` 或 `Upstream`），或者
- 回應狀態碼為 `502`、`503` 或 `504`。

用戶端 `4xx` 回應**不會**計入斷路器失敗，避免格式錯誤的用戶端請求替其他呼叫端觸發斷路器。處於開啟狀態時，請求會直接以 `WeftError.Overloaded` 快速失敗，不會觸及內部處理器。

## 具預算的重試層（`retry`） {#retry-layer-with-budgets-retry}

```verum
mount core.net.proxy.retry.{RetryLayer, RetryBudget};

let budget = RetryBudget.new(100);  // 每個補充時間窗的重試次數上限
// RetryLayer.new 僅接受 max_attempts；退避與預算為建構器步驟。
let retry = RetryLayer.new(3)
    .with_backoff(25, 1_000)
    .with_budget(budget);
```

- **指數退避**：第 *i* 次嘗試（首次重試從 `1` 開始）等待 `2^i * backoff_base_ms`，上限為 `backoff_max_ms`（預設：基礎 `50` ms、上限 `5_000` ms）。
- **重試預算**：`RetryBudget` 使用共享的不可分割計數器（`try_consume` / `refill`），防止全機群中斷引發重試風暴。請排程定期計時器任務呼叫 `budget.refill()`。若在重試休眠前預算已耗盡，該層會立即回傳最後一次上游錯誤（HTTP 503 為 `WeftError.UpstreamIo("upstream 503")`，若未記錄則為 `WeftError.Overloaded`）。
- **冪等性**：預設情況下（`NonIdempotentPolicy.Disabled`），僅冪等的 HTTP 方法（`Method.is_idempotent()`）會進行重試；非冪等方法（例如 `POST`）僅轉發一次。可透過 `.with_idempotency_key_retry()`（檢查 `idempotency-key`）或 `.with_idempotency_header(name)` 選擇開啟基於冪等鍵的重試。

## 限流（`rate_limit`） {#rate-limiting-ratelimit}

```verum
public type RateDecision is
      Admit
    | NotNow(Duration);

public type RateLimiter is protocol {
    fn try_admit(&mut self, cost: UInt64, now: Instant) -> RateDecision;
};
```

`core.net.proxy.rate_limit` 使用整數微秒算術提供三種單一擁有者（`&mut self`）限流演算法：

| 限流器 | 建構子 | 語意 | 使用情境 |
| --- | --- | --- | --- |
| `TokenBucket` | `TokenBucket.new(capacity, rate_per_s)` | 以 `rate_per_s` 補充權杖至 `capacity`；允許最高 `capacity` 的突發流量 | 容許有界突發的公平限制（API 金鑰） |
| `LeakyBucket` | `LeakyBucket.new(capacity, rate_per_s)` | 以固定 `rate_per_s` 排空排隊流量 | 出口流量整形與對外輸出平滑化 |
| `SlidingWindow` | `SlidingWindow.new(limit, window_ms)` | 以 O(1) 空間與時間計算雙桶加權滾動估計 | 不允許突發尖峰的嚴格時間窗配額 |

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

:::note{title="擁有權與並行性"}
`TokenBucket`、`LeakyBucket` 與 `SlidingWindow` 皆為單一擁有者 `&mut self` 型別，內部不包含不可分割操作或鎖。若要在並行任務間共用同一個限流器，請以 `Shared<Mutex<TokenBucket>>` 包裝，或改用 `core.net.weft.backpressure.RateLimitLayer` 取得無鎖（lock-free）不可分割權杖桶中介軟體層。
:::

### 鍵值化限流器（`KeyedRateLimiter`） {#keyed-limiters-keyedratelimiter}

`KeyedRateLimiter<K: Hash + Eq, L>` 會在首次准許時依鍵值（例如用戶端 IP、租戶或 API 權杖）惰性建立獨立的限流器，並透過 [`core.collections.lru.LruCache<K, L>`](/zh-tw/docs/stdlib/collections#caches) 在 O(1) 時間內限制鍵值基數：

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

| 方法 | 簽章 | 行為 |
| --- | --- | --- |
| `new` | `fn(factory: Heap<dyn LimiterFactory<L>>) -> KeyedRateLimiter<K, L>` | 以 `DEFAULT_MAX_KEYS`（`65_536`）容量建構鍵值化限流器 |
| `with_max_keys` | `fn(factory: Heap<dyn LimiterFactory<L>>, max_keys: Int) -> KeyedRateLimiter<K, L>` | 以明確的 LRU 上限建構鍵值化限流器（`max_keys < 1` 會夾緊至 `1`） |
| `from_fn` | `fn(builder: fn() -> L, max_keys: Int) -> KeyedRateLimiter<K, L>` | 從純建構函式建立鍵值化限流器，無須裝箱 `dyn LimiterFactory<L>` |
| `try_admit` | `fn(&mut self, key: K, cost: UInt64, now: Instant) -> RateDecision` *(需要 `K: Hash + Eq + Clone`、`L: RateLimiter`)* | 更新最近使用順序並透過 `LruCache.get_mut` 委派至既有限流器；為未見過的鍵值惰性建立新限流器，並在達到 `max_keys` 時逐出最久未使用的鍵值 |
| `len` / `keys` | `fn(&self) -> Int` | 回傳目前保留中的活躍鍵值數量 |
| `max_keys` | `fn(&self) -> Int` | 回傳設定的 LRU 鍵值容量 |
| `evictions` | `fn(&self) -> UInt64` | 回傳因 LRU 容量壓力而被逐出的鍵值累計次數 |
| `contains_key` | `fn(&self, key: &K) -> Bool` | 檢查成員資格而不更動最近使用順序 |
| `remove` | `fn(&mut self, key: &K) -> Bool` | 立即移除 `key`；若原本存在則回傳 `true` |
| `clear` | `fn(&mut self)` | 捨棄所有追蹤的鍵值並重設 LRU 順序，同時保留 `evictions()` |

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

與獨立限流器相同，`KeyedRateLimiter` 屬於單一擁有者 `&mut self` 型別；在並行工作之間共用時，請以 `Shared<Mutex<KeyedRateLimiter<K, L>>>` 包裝。

## 在 Weft 管線中組合 {#composition-in-a-weft-pipeline}

`ServiceBuilder.layer` 會**以參考方式**（`&L`）接收每一層，並由內而外包裝處理器：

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

組合各層時的關鍵架構邊界：

- **限流層與限流協定**：`core.net.weft.backpressure.RateLimitLayer`（`RateLimitLayer.new(rate_per_sec, burst)`）為不可分割的 Weft `Layer`。`core.net.proxy.rate_limit.RateLimiter` 則是由 `TokenBucket`、`LeakyBucket` 與 `SlidingWindow` 實作的獨立 `&mut self` 協定。
- **`ServiceBuilder.layer` 借用 `&L`**：請先將每一層綁定至區域變數，再將 `&layer` 傳入 `.layer(&layer)`。
- **`UpstreamPool` 不是層**：請將 `UpstreamPool` 保存在最內層的 `Handler` 實作之中；中介軟體層負責包裝處理器，而非包裝連線池。

## 並行性與成本概況 {#concurrency-cost-profile}

| 元件 | 同步模型 | 熱路徑成本 |
| --- | --- | --- |
| `TokenBucket` / `LeakyBucket` / `SlidingWindow` | 單一擁有者 `&mut self`（無不可分割操作） | 整數算術 + 呼叫端提供的 `Instant` |
| `KeyedRateLimiter.try_admit` | 單一擁有者 `&mut self`（共用時請以 `Shared<Mutex<...>>` 包裝） | O(1) 平均 `LruCache.get_mut` 觸碰 + 容量溢位時 O(1) LRU 逐出 |
| `RateLimitLayer`（`weft.backpressure`） | 無鎖不可分割 CAS 迴圈（`AcqRel` / `Acquire`） | 次權杖不可分割補充 + CAS 提取 |
| `CircuitBreakerLayer` | 共用不可分割變數（`Acquire` / `Release` / `AcqRel`） | `Closed` 狀態下讀取 `SystemTime.now()` 加上不可分割狀態載入 |
| `RetryBudget.try_consume` | 共用 `AtomicInt`（`AcqRel` fetch-sub，下溢時還原） | 每次重試嘗試一次不可分割 RMW |
| `UpstreamPool.acquire`（命中） | `Mutex<IdlePool>` + 堆疊彈出 | 鎖取得／釋放 + 單調存活期檢查 |
| `UpstreamPool.acquire`（未命中） | 撥號在互斥鎖之外執行 | 受限於作業系統 TCP 連線 |
| `LbPool.pick`（`WeightedLeastConn`） | 每項目 `AtomicInt`（`Acquire`） | O(upstreams) 線性掃描 |

## 已知限制 {#deferred}

| 功能 | 目前狀態 |
| --- | --- |
| Maglev／一致性雜湊與二選一（power-of-two-choices） | 尚未實作 |
| 單一上游連線上之 HTTP/2 多工 | 尚未實作 — `UpstreamPool` 每次僅租借一條 TCP 串流 |
| `UpstreamPool` 內部 TLS 升級 | 僅限明文 TCP；請以 `core.net.tls.TlsStream` 包裝租借的串流 |
| KTLS / `io_uring` 零拷貝 splice 交接 | 尚未實作 |
| 基於觀察者的被動健康檢查 | 已有資料組態（`HealthCheck.Passive`）；即時流量觀察者接線尚未完成 |

## 狀態 {#status}

| 子模組 | 狀態 | 一致性測試套件 |
| --- | --- | --- |
| `core.net.proxy`（傘狀） | **partial** | [core-tests/net/proxy](https://github.com/verum-lang/verum/tree/main/core-tests/net/proxy) |
| `core.net.proxy.upstream_pool` | **partial** | [core-tests/net/proxy/upstream_pool](https://github.com/verum-lang/verum/tree/main/core-tests/net/proxy/upstream_pool) |
| `core.net.proxy.loadbalancer` | **partial** | [core-tests/net/proxy/loadbalancer](https://github.com/verum-lang/verum/tree/main/core-tests/net/proxy/loadbalancer) |
| `core.net.proxy.rate_limit` | **partial** | [core-tests/net/proxy/rate_limit](https://github.com/verum-lang/verum/tree/main/core-tests/net/proxy/rate_limit)（迴歸測試套件已通過；`KeyedRateLimiter.from_fn` 單元測試仍受阻於泛型 `Hash` 推斷） |
| `core.net.proxy.circuit_breaker` | **partial** | [core-tests/net/proxy/circuit_breaker](https://github.com/verum-lang/verum/tree/main/core-tests/net/proxy/circuit_breaker) |
| `core.net.proxy.health_check` | **partial** | [core-tests/net/proxy/health_check](https://github.com/verum-lang/verum/tree/main/core-tests/net/proxy/health_check) |
| `core.net.proxy.retry` | **partial** | [core-tests/net/proxy/retry](https://github.com/verum-lang/verum/tree/main/core-tests/net/proxy/retry) |

## 延伸閱讀 {#see-also}

- [`core.net.weft`](/zh-tw/docs/stdlib/net/weft/overview) — 具型別 HTTP 伺服器與中介軟體架構。
- [`core.net.weft.backpressure`](/zh-tw/docs/stdlib/net/weft/backpressure) — `ConcurrencyLimitLayer`、不可分割 `RateLimitLayer`、`LoadShedLayer`、`CoDelLayer` 與 `WfqLayer`。
- [`core.net`](/zh-tw/docs/stdlib/net) — TCP、UDP、DNS、TLS 1.3 與 HTTP 基礎層。
- [`core.metrics`](/zh-tw/docs/stdlib/metrics) — 用於代理伺服器遙測的計數器、量表與直方圖。
