---
title: "core.net.proxy — L7 反向代理工具組"
description: "上游連線池、主動式健康檢查、負載平衡器（round-robin、隨機、加權最少連線）、Hystrix 風格斷路器、具預算的重試層，以及權杖桶/漏桶/滑動視窗限流器。API 閘道與服務網格資料平面的建構積木。"
status: partial
locale: "zh-tw"
canonicalId: "stdlib/proxy"
canonicalSha256: "122d11e494cfe518"
slug: "/zh-tw/docs/stdlib/proxy"
---

# `core.net.proxy` — 反向代理工具組 {#core-net-proxy-reverse-proxy-toolkit}

`core.net.proxy` 是 Verum 反向代理堆疊中負責*可組合中介軟體*的半邊。相較於 `core.net.weft` 提供完整的伺服器端架構（路由、中介軟體管線、請求/回應型別、區域管理），`core.net.proxy` 則提供所有正式環境代理伺服器皆會用到的個別韌性原語：上游連線池、健康檢查、負載平衡器、斷路器、重試層與限流器。

每個模組都能獨立使用——斷路器可包裝資料庫驅動程式，限流器也能以已驗證使用者作為鍵值——同時它們全都能透過共用的 `Layer` / `Handler` 協定，乾淨俐落地組合進 Weft 中介軟體管線之中。

## 設計理念 {#design-rationale}

將機制劃分為六個建構積木（限流、重試、逾時、上游連線池、健康檢查、斷路器），是每個正式環境 L7 代理伺服器最終都會收斂出的共通形態——Envoy、HAProxy 與 Pingora 皆以不同名稱公開了這同一組元件。共用這套詞彙（狀態、門檻、預算）使 Verum 代理元件在維運層面上具備隨插即用的相容性：熟悉 Envoy 維運手冊（runbook）的維運人員無需重新學習概念，即可操作 Verum 堆疊。

## 模組配置 {#module-layout}

| 子模組 | 用途 |
|-----------|---------|
| `core.net.proxy.upstream_pool` | `Upstream`、`UpstreamPool`、`ConnectionLease` —— 依來源端（origin）複用 TCP |
| `core.net.proxy.health_check` | `ProxyHealthStatus`、`HealthProbe`、`ActiveHealthChecker` —— 探測結果與健康狀態轉移 |
| `core.net.proxy.loadbalancer` | `LoadBalancer`（RoundRobin / Random / WeightedLeastConn）、`UpstreamEntry` |
| `core.net.proxy.circuit_breaker` | `CircuitBreakerLayer` —— Hystrix 風格三態有限狀態機 |
| `core.net.proxy.retry` | `RetryLayer`、`RetryBudget` —— 搭配全域預算的指數退避（exponential backoff） |
| `core.net.proxy.rate_limit` | `RateLimiter` 協定 + `TokenBucket` / `LeakyBucket` / `SlidingWindow` |

## `Upstream` + 連線池 {#upstream-pool}

`Upstream` 透過協定配置（scheme）、主機與連接埠來識別一個來源端。其標籤與權重可變動，且不會改變其連線池鍵值。`UpstreamPool.acquire` 會開啟一條 TCP 串流，或為該來源端簽出一個新鮮的閒置串流。傳回的 `ConnectionLease` 在釋放前獨佔該串流的所有權。

```verum
mount core.net.http.HttpPoolConfig;
mount core.net.proxy.upstream_pool.{Upstream, UpstreamPool};

let origin = Upstream.new("http", "127.0.0.1", 8080);
let pool = UpstreamPool.new(HttpPoolConfig.new().with_max_idle(20).with_max_per_host(4));
```

### 釋放串流 {#releasing-a-stream}

捨棄租約（lease）會使其串流重新可用於複用。在應用程式或協定錯誤發生後，請呼叫 `lease.close()` 以捨棄該串流。在租約有效期間，可透過 `lease.stream_mut()` 借用該 TCP 串流。當來源端需要加密連線時，請另外套用 TLS。

預設連線池在所有來源端之間最多保留 100 條閒置串流，且每個來源端最多保留 10 條。容量設為零會停用保留功能。當某個來源端已滿時，連線池會取代其最舊的閒置串流。當總上限已滿時，將一條串流釋放至尚未達上限的來源端會直接關閉該連入串流。`idle_count(&origin)` 會回報已儲存的項目數。簽出時會捨棄閒置時間已達 `idle_timeout_ms`，或自開啟以來存活時間已達所設定最大生命週期的項目。這兩種時間計算皆使用單調時鐘。預設閒置逾時為 90 秒，而最大生命週期設為零則允許無限制的存活時間。

## 健康檢查 {#health-checks}

`ActiveHealthChecker` 將一個 `Upstream` 與一個共用的 `ProxyHealthStatus` 配對至一項 `HealthCheck` 策略。傳輸層實作非同步的 `HealthProbe.probe(&self, upstream, path, timeout_ms)` 並傳回 `Result<Bool, HealthCheckError>`。探測成功傳回 `Ok(true)`，不成功的回應傳回 `Ok(false)`，而傳輸失敗則傳回 `Err`。

`tick` 會計入一次嘗試並記錄回應，同時將傳輸錯誤傳回給呼叫端。週期性的 `run` 迴圈會將此類錯誤各記錄為一次失敗的探測，並在設定的間隔後繼續執行。`HealthCheck.active(period_ms, path)` 使用 1,000 毫秒逾時，在連續三次失敗後將上游標記為不健康，並在連續兩次成功後將其恢復。`stop()` 請求結束該迴圈。停用與被動策略會在 `run` 時立即傳回。

## 負載平衡器 {#load-balancers}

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

| 策略 | 適用時機 |
|--------|-------------|
| `RoundRobin` | 均勻負載、同質上游——最簡單的選項 |
| `Random` | 傾斜負載；避免協調成本與在「下一個」計數器上發生驚群效應（thundering-herd） |
| `WeightedLeastConn` | 混合容量；挑選 `argmin(in_flight / weight)` —— Envoy / HAProxy 預設策略 |

`LbPool.pick(request_salt)` 會以 `Maybe<Int>` 傳回選中的項目索引。空連線池或沒有健康項目的連線池會傳回 `Maybe.None`。`entry(index)` 會借用對應項目，並在索引為負數或超出範圍時傳回 `Maybe.None`。指派請求時請呼叫 `mark_acquire()`，完成時請呼叫 `mark_release()`。加權最少連線會將小於 1 的權重視為 1。在解譯器中，標記某個項目會更新下一次的選擇結果。為原生 macOS 建置此連線池時，在其建構子中特化共用原子計數器可能會失敗。

## 斷路器（RFC 形態三態式） {#circuit-breaker-rfc-shaped-three-state}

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

### 失敗分類 {#failure-classification}

斷路器在以下**任一**條件成立時，才會將一次調用計為*失敗*：

- 內部處理常式傳回 `Err(_)` 且該錯誤的 `ErrorCategory` 為 `Transient` 或 `Upstream`（依循網路架構規格 §5.6 可重試性矩陣）。
- 回應狀態碼為 `502 / 503 / 504`。

4xx 回應**不會**視為失敗——格式錯誤的用戶端請求不應導致所有其他用戶端的斷路器跳脫。這是避免「對 400 Bad Request 盲目重試」這類缺陷的關鍵規格洞察。

## 具預算的重試層 {#retry-layer-with-budgets}

```verum
mount core.net.proxy.retry.{RetryLayer, RetryBudget};
mount core.time.duration.{Duration};

let budget = RetryBudget.new(/* 每秒重試上限 */ 100);
// `new` 僅接受嘗試次數上限；退避與預算為建構器
// 步驟，而非建構子引數。
let retry = RetryLayer.new(3)
    .with_backoff(25, 1000)
    .with_budget(budget.clone());
```

指數退避：第 *i* 次重試會等待 `2^i × backoff_base_ms`，上限為 `backoff_max_ms`。選用的 `RetryBudget` 是一個共用的權杖桶，用於防止*重試風暴（retry storms）*——當所有上游都降級時，重試只會加劇中斷。典型組態會將即時 RPS 的 10% 設為預留額度；預算會透過計時器任務定期呼叫 `refill` 補充。

### 可重試性 {#retryability}

預設情況下，該層會將諸如 POST 等非冪等請求轉送一次，並傳回其上游回應（包含狀態碼與內文）。對於諸如 GET 等冪等請求，HTTP 502、503 與 504 以及屬於 `Transient` 或 `Upstream` 類別的錯誤均具備再次嘗試的資格。該層會在等待退避前檢查共用預算。若預算已空，則傳回最後一次的上游錯誤。對於 HTTP 503，該錯誤為 `WeftError.UpstreamIo("upstream 503")`。成功的重試則傳回新的上游回應。

## 限流 {#rate-limiting}

```verum
public type RateDecision is
      Admit
    | NotNow(Duration);  // 供 429 回應使用的 retry-after

public type RateLimiter is protocol {
    fn try_admit(&mut self, cost: UInt64, now: Instant) -> RateDecision;
};
```

三種經典演算法，皆實作 `RateLimiter`：

| 限流器 | 語意 | 使用情境 |
|---------|-----------|----------|
| `TokenBucket` | 容量 *C*、補充速率 *R* —— 允許最高 *C* 的突發量，長期速率為 *R* | 容許突發流量的公平限制（API 金鑰） |
| `LeakyBucket` | 透過容量 *C* 的佇列以固定速率排空——將輸出平滑化為精確的 *R* req/s | 出口整形（egress shaping）、對外速率匹配 |
| `SlidingWindow` | 過去 *W* 秒內的 *N* 個事件，搭配平滑滾動 | 嚴格的「每分鐘 *N* 次」配額，不允許突發 |

`cost` 參數讓呼叫端得以對不同耗費的操作計費：例如對高負載端點呼叫 `try_admit(cost = 10)`，可讓單一請求從同一個桶中消耗十個權杖。

### 依鍵值區分的限流器 {#keyed-limiters}

```verum
public type KeyedRateLimiter<K> is { /* Map<K, Heap<RateLimiter>> */ };
```

為每個鍵值展開一個限流器——依 IP、依已驗證使用者、依 API 權杖。鍵值空間受到映射容量與 LRU 淘汰策略的雙重限制，因此惡意呼叫端無法透過大量新鍵值耗盡記憶體。

## 在 Weft 管線中的組合 {#composition-in-a-weft-pipeline}

```verum
mount core.net.weft.service.{Layer, ServiceBuilder};
mount core.net.weft.backpressure.{RateLimitLayer};
mount core.net.proxy.{circuit_breaker.CircuitBreakerLayer,
                      retry.{RetryLayer, RetryBudget},
                      upstream_pool.UpstreamPool};

fn build_proxy(pool: UpstreamPool) -> Service {
    // `Service` 是一個協定（`core/net/weft/service.vr`），沒有 `builder`；
    // 負責組合各層的型別是 `ServiceBuilder`，它會包裝最內層的服務——
    // 在此即為擁有連線池的處理常式——然後呼叫 `build()`。
    ServiceBuilder.new(proxy_handler(pool))
        .layer(RateLimitLayer.new(1000, 1000))      // rate_per_sec, burst
        .layer(CircuitBreakerLayer.new(5, 10_000, 3))
        .layer(RetryLayer.new(3)
                   .with_backoff(25, 1000)
                   .with_budget(RetryBudget.new(100)))
        .build()
}
```

每個 `Layer` 皆實作相同的協定（包裝一個 `Handler`，產生一個新的 `Handler`），因此上述堆疊順序是由*內而外*解讀：先限流、再斷路器、再重試，最後才是存取上游連線池的處理常式。

各層 API 採用以下宣告：

* 限流層為 **`RateLimitLayer`**（`core/net/weft/backpressure.vr`），建構方式為 `new(rate_per_sec, burst)`。`RateLimiter` 是 `TokenBucket` 等型別所實作的協定，且本身沒有 `token_bucket` 建構子；
* `RetryLayer.new` 接受**一個**引數 `max_attempts`。退避與預算是建構器方法——`.with_backoff(base_ms, max_ms)` 與 `.with_budget(..)`——而非位置參數，且包裝器為 `Maybe.Some`，絕非裸露的 `Some`；
* **`UpstreamPool` 並不是一個層。** 它沒有 `as_layer`，將其放入堆疊會錯誤描述此架構：連線池是最內層處理常式所持有的資源，而非用來包裝處理常式的結構。層包裝的是 `Handler`；連線池則是被包裝後的處理常式最終送出位元組的地方。

## 效能注意事項 {#performance-notes}

| 操作 | 成本 |
|-----------|------|
| `TokenBucket.try_admit` | 1 × 原子 fetch-sub + 時鐘讀取 —— 約 15 ns |
| `CircuitBreaker` 直接通過（Closed 狀態） | 1 × 原子載入 —— 約 5 ns |
| `UpstreamPool.acquire`（命中） | 1 × Mutex + FIFO 彈出 —— 約 80 ns |
| `UpstreamPool.acquire`（未命中，開啟新 TCP） | 受作業系統限制 —— 0.1 ms 至 100 ms |
| `LoadBalancer.WeightedLeastConn.pick` | O(upstreams) —— 每個項目 1 次原子載入 |

所有原子操作在消耗路徑上皆使用 `MemoryOrdering.AcqRel`，在補充路徑上則使用 `Release`——這足以防止指令重排，同時避免以 `SeqCst` 拖累熱路徑效能。

## 限制 {#deferred}

| 功能 | 狀態 |
|---------|--------|
| Maglev / 一致性雜湊 | 尚未實作 |
| 二選一最佳（Power-of-two-choices） | 尚未實作 |
| 每條上游連線上的 HTTP/2 多工複用 | 尚未實作——每條 TCP 連線僅處理一個請求 |
| KTLS / `io_uring send-zc` 交接 | 尚未實作 |
| 基於觀察者的被動健康檢查 | 內部掛勾已接線；公開介面尚未穩定 |

## 延伸閱讀 {#see-also}

- [`stdlib/net/weft`](/zh-tw/docs/stdlib/net/weft/overview) — 這些原語所處的完整反向代理架構。
- [`stdlib/net`](/zh-tw/docs/stdlib/net) — TCP、TLS、HTTP 基礎層。
- [`stdlib/metrics`](/zh-tw/docs/stdlib/metrics) — 此處每一層皆公開 Prometheus 形態的計數器 / 直方圖以提供可觀測性。
