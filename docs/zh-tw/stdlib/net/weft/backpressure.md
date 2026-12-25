---
sidebar_position: 10
title: "背壓與負載卸載"
description: "三層背壓機制（poll_ready／有界通道／流量控制）。包含 ConcurrencyLimitLayer、RateLimitLayer、LoadShedLayer、AdaptiveConcurrencyLayer（Vegas）、CoDelLayer（駐留時間准入）與租戶感知 WFQ。"
locale: "zh-tw"
canonicalId: "stdlib/net/weft/backpressure"
canonicalSha256: "ed5dcd6d83f60e56"
slug: "/zh-tw/docs/stdlib/net/weft/backpressure"
---

# `core.net.weft.backpressure` {#core-net-weft-backpressure}

三層背壓機制，每一層皆不可隱藏，且皆具備明確型別與顯式定義。

原始碼：

- `core/net/weft/backpressure.vr` — 固定上限層與 CoDel 駐留時間准入。
- `core/net/weft/adaptive.vr` — Vegas 自適應並行控制。

## 三軸模型 {#three-axis-model}

| 軸線 | 位置 | 機制 |
|---|---|---|
| 1. `Service.poll_ready` | 服務協定層級 | 回傳 `Pending`（容量已滿）或 `Err(Overloaded)`（拒絕）。 |
| 2. 有界 Nursery 通道 | 任務間通訊 | 當下游佇列已滿時，生產者會阻塞。 |
| 3. 傳輸流量控制 | 網路連線層級 | HTTP/2 `WINDOW_UPDATE`、HTTP/3 串流額度、TCP 接收視窗。 |

從建構設計上就**不可能**引入隱藏佇列（無界 `mpsc`、急切產生後放任不管的任務）— Verum 預設使用有界通道，且公開標準程式庫中並不提供無界變體。

## 第一層：`ConcurrencyLimitLayer` {#layer-1-concurrencylimitlayer}

將可用請求數量限制在固定整數。

```verum
// 這是一個即時信號量，而非單純儲存的上限：此層持有許可證，
// 因此進行中計數即為信號量的計數，無須另外同步任何狀態。
public type ConcurrencyLimitLayer is { permits: Shared<Semaphore> };

implement ConcurrencyLimitLayer {
    public fn new(max_in_flight: Int) -> ConcurrencyLimitLayer;
}
```

行為：

- 追蹤目前可用計數。
- 達到上限時，`poll_ready` 回傳 `Pending`。
- `call` 在分派前遞增計數，結束後遞減。

使用情境：保護已知並行上限的下游服務（例如連線池較小的資料庫）。

## 第一層：`RateLimitLayer` {#layer-1-ratelimitlayer}

權杖桶（Token-bucket）速率限制器。

```verum
// 沒有 `RateConfig`。這兩個數值直接作為建構子引數，
// 而此層保留的是執行中的權杖桶。
public type RateLimitLayer is { state: Shared<TokenBucket> };

implement RateLimitLayer {
    public fn new(rate_per_sec: Int, burst: Int) -> RateLimitLayer;
}
```

行為：

- 每秒補充 `rps` 個權杖。
- 權杖桶上限為 `burst`。
- 在有可用權杖之前，`poll_ready` 回傳 `Pending`。
- `call` 消耗一個權杖。

`Pending` 語意代表感知背壓的用戶端（或上游層）會將此限制視為排隊而非拒絕。若要改為拒絕請求，請在外層包覆 `LoadShedLayer`。

## 第一層：`LoadShedLayer` {#layer-1-loadshedlayer}

將內層傳來的 `Pending` 立即轉換為 `Err(Overloaded)`。

```verum
// 非泛型，且不會包覆內層服務 — 它是一個由堆疊查詢的純粹策略值，
// 攜帶著在卸載時將宣告的 Retry-After 秒數。
public type LoadShedLayer is { retry_after_seconds: Int };

implement LoadShedLayer {
    public fn default() -> LoadShedLayer;                    // 1 秒
    public fn with_retry_after(seconds: Int) -> LoadShedLayer;
}
```

來自內層服務的 `poll_ready == Pending` 會立即轉譯為 `call(req) -> Err(Overloaded)`。框架的回應為 503 Service Unavailable，並以 `retry_after_seconds` 作為 `Retry-After` 標頭。

使用情境：偏好快速失敗（fast-fail）而非無限期排隊的邊緣伺服器。用戶端會在建議的延遲時間後重試，從而讓伺服器無需維持佇列深度。

## 第一層：`AdaptiveConcurrencyLayer`（Vegas） {#layer-1-adaptiveconcurrencylayer-vegas}

移植自 Netflix 的 concurrency-limits 演算法（Vegas）。

```verum
public type AdaptiveConcurrencyLayer is { /* opaque */ };

implement AdaptiveConcurrencyLayer {
    public fn vegas() -> AdaptiveConcurrencyLayer;
}
```

行為：

- 持續量測最小 RTT（`alpha`）與目前 RTT。
- 若目前 RTT 相對於 alpha 上升 — 顯示下游正在累積佇列 — 則縮減並行上限。
- 若目前 RTT 低於或等於 alpha — 容量並非瓶頸 — 則放寬上限。
- 上限會在天花板與下限之間以阻尼步階進行縮放調整。

自我調校：無需手動調整 `max`。在過載時偏好拒絕而非排隊的邊緣使用情境中，可搭配 `LoadShedLayer` 使用。

## 第一層：`CoDelLayer` — 駐留時間准入 {#layer-1-codellayer-sojourn-time-admission}

應用程式層級的 FQ-CoDel。

```verum
// 沒有 `CoDelConfig`，也沒有 `min_concurrency` 下限。
// 這兩個可調參數與執行中狀態一同置於此層上。
public type CoDelLayer is {
    target_ms:   Int,
    interval_ms: Int,
    state:       Shared<CoDelState>,
};

implement CoDelLayer {
    public fn new() -> CoDelLayer;      // 目標 5 ms，區間 100 ms
    public fn with_target_interval(target_ms: Int, interval_ms: Int) -> CoDelLayer;
}
```

行為：

- 讀取由監聽器標記的 `x-weft-submitted-at` 標頭，以計算每個請求的駐留時間（sojourn time）。
- 追蹤 p95 駐留時間。
- 若 p95 連續 `interval_ms` 秒超過 `target_ms`，則將內層並行上限縮減 25%。
- 若 p95 在 `interval_ms` 內維持低於目標值，則將上限放寬 25%，最高至內層所允許的上限。

使用情境：在應用程式層級保護應用程式免於緩衝膨脹（bufferbloat），獨立於核心層級的佇列管理之外。

## 租戶加權准入 {#tenant-weighted-admission}

`WfqLayer.with_quantum_us(quantum)` 建立一個准入控制器。`WfqLayer.new()` 的預設時間配額（quantum）為 1,000 微秒。使用 `register_tenant(name, weight)` 註冊正數權重。更新權重時會保留該租戶已累積的額度（credit）。

每次呼叫 `admit(tenant, cost_us)` 都會將 `quantum × weight` 加入該租戶的額度中。若餘額足以支應正數成本，控制器會扣除該成本並准許請求；否則保留額度供下次嘗試使用。非正數成本會被拒絕。當已註冊預設租戶時，未註冊的租戶會共用 `_default` 餘額；若未註冊預設租戶，則來自未註冊租戶且成本為正數的請求會獲得准許。

處理器會讀取 `x-weft-tenant` 與 `x-weft-cost-us`。缺少租戶時選用 `_default`；缺少或無法解析成本時則選用已設定的量子值。拒絕時會向呼叫端回傳 `WeftError.Overloaded`。

## 用於處理器事件迴圈的 `select biased` {#select-biased-for-handler-event-loop}

供撰寫連線事件迴圈的處理器作者使用：

```verum
select biased {
    _ = shutdown_signal.await => return drain_and_stop(),
    req = high_priority_queue.recv().await => handle_critical(req).await,
    req = normal_queue.recv().await => handle(req).await,
    req = low_priority_queue.recv().await => {
        if admission_limit.try_acquire() {
            handle(req).await
        } else {
            respond(503, "Retry-After: 5")
        }
    },
    _ = timeout(100.millis()).await => continue,
}
```

`select biased` 會依宣告順序檢查各分支；若不使用 `biased`，執行期會隨機化分支順序以防止飢餓現象（starvation）。需要明確優先序時請使用 `biased`，追求公平性時則使用普通的 `select`。

## 組合順序 {#composition-order}

典型的邊緣伺服器背壓堆疊：

```verum
let svc = ServiceBuilder.new(handler)
    .layer(WfqLayer.new())                       // 或 .with_quantum_us(n)
    .layer(CoDelLayer.new())                     // 5 ms 目標，100 ms 區間
    .layer(AdaptiveConcurrencyLayer.vegas(16, 4, 256))   // 初始／最小／最大
    .layer(LoadShedLayer.default())              // 將 Pending 轉為 Err
    .build();
```

由外而內：

1. WFQ 跨租戶排程 — 公平性閘門。
2. CoDel 在發生緩衝膨脹時縮減內層並行度 — 健康度閘門。
3. Vegas 自適應調整並行上限 — 容量閘門。
4. LoadShed 將任何剩餘的 `Pending` 轉換為 503 — 快速失敗閘門。

## 負載卸載策略 {#load-shedding-policy}

當 `poll_ready() == Err(Overloaded)` 時，框架的回應如下：

- HTTP/1.1 / HTTP/2 / HTTP/3：`503 Service Unavailable`，附帶 `Retry-After` 標頭（單位為秒）。
- WebSocket：代碼為 1013（Try Again Later）的 `Close` 幀。
- Connect / gRPC：狀態 `RESOURCE_EXHAUSTED` 加上等效的重試提示。

`Retry-After` 的值取自失敗層的提示，或預設為該層專屬的常數。

## 狀態 {#status}

- **實作**：ConcurrencyLimit、RateLimit、LoadShed、Vegas 自適應、CoDel 與 WFQ 皆已實作；跨租戶 SLA 優先權排程尚未實作。
- **一致性**：`backpressure_basic`、`adaptive_basic`、`codel_wfq_admission` 與 `slow_loris_pool_exhaustion` 測試皆已通過。

## 相關文件 {#related-documentation}

- [Service / Layer / ServiceBuilder](./service)
- [連線 — HTTP/1.1 管線](./connection)
- [錯誤模型](./error)
