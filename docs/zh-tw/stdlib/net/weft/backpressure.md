---
sidebar_position: 10
title: "背壓與負載卸載"
description: "ConcurrencyLimitLayer、RateLimitLayer、LoadShedLayer、AdaptiveConcurrencyLayer（Vegas）、CoDelLayer（駐留時間准入）與租戶公平 WfqLayer。"
status: unverified
status_detail: "ConcurrencyLimitLayer、RateLimitLayer、LoadShedLayer、CoDelLayer、WfqLayer 與 AdaptiveConcurrencyLayer 皆已實作於 core.net.weft.{backpressure, adaptive}；INVENTORY.md 中尚無專用的逐子模組一致性列。"
locale: "zh-tw"
canonicalId: "stdlib/net/weft/backpressure"
canonicalSha256: "ee57b7fb2ebf74f8"
slug: "/zh-tw/docs/stdlib/net/weft/backpressure"
---

# `core.net.weft.backpressure` 與 `core.net.weft.adaptive` {#core-net-weft-backpressure-core-net-weft-adaptive}

Weft 橫跨三個軸線強制執行明確且具型別的背壓機制：

| 軸線 | 層級 | 機制 |
| --- | --- | --- |
| 1. 准入中介層 | `core.net.weft.{backpressure, adaptive}` | 透過號誌（semaphore）、CAS 權杖桶、Vegas 限制、CoDel 駐留閘門或租戶 WFQ 快速失敗並回傳 `WeftError.Overloaded`（HTTP 503） |
| 2. 服務就緒度與有界佇列 | `core.net.weft.service`、`core.async` | `Service.poll_ready` / 仿射 `Permit` 與有界通道 |
| 3. 傳輸流量控制 | `core.net.{tcp, http2, quic}` | TCP 接收視窗、HTTP/2 `WINDOW_UPDATE`、QUIC 串流／連線額度 |

`ConcurrencyLimitLayer`、`RateLimitLayer`、`CoDelLayer`、`WfqLayer` 與 `AdaptiveConcurrencyLayer` 皆針對 `H: Handler`（其中 `H.Error: From<WeftError>`）實作 `Layer<H>`，並以 `WeftError.Overloaded`（`WeftErrorCategory.ErrTransient`，HTTP `503 Service Unavailable`）拒絕超額流量。`LoadShedLayer` 則針對任意 `H: Handler` 實作 `Layer<H>`（無須 `From<WeftError>` 約束），且會在 `Result.Ok` 的 `503` 回應上蓋上 `retry-after` 標頭，本身不會發出 `WeftError.Overloaded`。每一層皆會將 `H` 包裹為對應的公開處理器型別（`ConcurrencyLimitHandler<H>`、`RateLimitHandler<H>`、`LoadShedHandler<H>`、`AdaptiveConcurrencyHandler<H>`、`CoDelHandler<H>`、`WfqHandler<H>`）。

## 快速開始 {#quick-start}

直接在記憶體中測試 `RateLimitLayer`、`LoadShedLayer` 與 Vegas `AdaptiveConcurrencyLayer` 准入控制：

```verum
mount core.net.weft.backpressure.{LoadShedLayer, RateLimitLayer};
mount core.net.weft.adaptive.{AdaptiveConcurrencyLayer};

fn main() {
    let limiter = RateLimitLayer.new(100, 2);
    assert(limiter.try_consume());
    assert(limiter.try_consume());
    assert(!limiter.try_consume());

    let shed = LoadShedLayer.with_retry_after(5);
    assert_eq(shed.retry_after_seconds, 5);
    let vegas = AdaptiveConcurrencyLayer.vegas(16, 4, 64);
    assert_eq(vegas.current_limit(), 16);
    assert_eq(vegas.current_inflight(), 0);
    print(f"weft backpressure ok: limit={vegas.current_limit()}, inflight={vegas.current_inflight()}\n");
}
```

## `ConcurrencyLimitLayer` {#concurrencylimitlayer}

使用 `core.sync.Semaphore` 對同時執行中的 `handle` 呼叫強制執行硬性上限：

```verum
public type ConcurrencyLimitLayer is { permits: Shared<Semaphore> }; // 私有欄位

implement ConcurrencyLimitLayer {
    public fn new(max_in_flight: Int) -> ConcurrencyLimitLayer;
}
```

`ConcurrencyLimitHandler.handle` 會呼叫非阻塞的 `permits.try_acquire_guard()`。當許可證耗盡時，它會快速失敗並回傳 `WeftError.Overloaded`，而非無限期排隊等候。當內層處理器完成時，號誌守衛會自動釋放。

## `RateLimitLayer` {#ratelimitlayer}

跨並行請求共用的無鎖原子權杖桶（token-bucket）速率限制器：

```verum
public type RateLimitLayer is { state: Shared<TokenBucket> }; // 私有欄位（`TokenBucket` 為內部型別）

implement RateLimitLayer {
    public fn new(rate_per_sec: Int, burst: Int) -> RateLimitLayer;
    public fn try_consume(&self) -> Bool;
}
```

- 儲存子權杖儲備量（`tokens * 1000`），並透過使用 `MemoryOrdering.AcqRel` / `Acquire` 的 CAS 迴圈進行補充，確保補充期間絕不會遺失並行的提取操作。
- 當 `try_consume()` 回傳 `false` 時，`RateLimitHandler` 會快速失敗並回傳 `WeftError.Overloaded`。
- 每當限制器需要在多個處理器任務間共用時，請優先使用 `RateLimitLayer` 而非 `core.net.proxy.rate_limit.TokenBucket`（後者為單一擁有者 `&mut self`）。

## `LoadShedLayer` {#loadshedlayer}

在下游處理器發出的 `Result.Ok` HTTP `503` 回應上蓋上 `retry-after` 回應標頭（單位為秒；`Result.Err` 值會原樣通過）：

```verum
public type LoadShedLayer is {
    public retry_after_seconds: Int,
};

implement LoadShedLayer {
    public fn default() -> LoadShedLayer;                    // 固有建構子（1 秒）
    public fn with_retry_after(seconds: Int) -> LoadShedLayer;
}
```

## `AdaptiveConcurrencyLayer`（Vegas） {#adaptiveconcurrencylayer-vegas}

位於 `core.net.weft.adaptive`、基於 TCP Vegas 壅塞演算法的自我調校並行限制：

```verum
public type AdaptiveConcurrencyLayer is { /* 不透明 */ };

implement AdaptiveConcurrencyLayer {
    public fn vegas(initial: Int, min_limit: Int, max_limit: Int) -> AdaptiveConcurrencyLayer;
    public fn default() -> AdaptiveConcurrencyLayer;
    public fn current_limit(&self) -> Int;
    public fn current_inflight(&self) -> Int;
}
```

將觀察到的最小 RTT 與目前 RTT 進行追蹤比對：當延遲上升（代表下游出現排隊）時，會將並行上限收窄至趨近 `min_limit`；當延遲維持在接近最小值時，則會將上限放寬至趨近 `max_limit`。

## `CoDelLayer` — 駐留時間准入（RFC 8289） {#codellayer-sojourn-time-admission-rfc-8289}

應用層的可控延遲（Controlled Delay）准入控制：

```verum
// 所有欄位皆為私有（`CoDelState` 為內部型別）。
public type CoDelLayer is {
    target_ms:   Int,
    interval_ms: Int,
    state:       Shared<CoDelState>,
};

implement CoDelLayer {
    public fn new() -> CoDelLayer;      // 目標 5 ms，區間 100 ms
    public fn with_target_interval(target_ms: Int, interval_ms: Int) -> CoDelLayer;
    public fn should_drop(&self, sojourn_ms: Int) -> Bool;
}
```

- `CoDelHandler` 讀取 `x-weft-submitted-at`（由 `core.net.weft.connection.serve_http1` 與 `core.net.weft.http3` 標記）以計算毫秒為單位的駐留時間。
- 追蹤每個滑動 `interval_ms` 視窗內觀察到的最小駐留時間。當視窗最小值超過 `target_ms` 時，CoDel 會進入丟棄模式，並以次線性控制區間 `interval_ms / sqrt(drop_count)` 拒絕請求（回傳 `WeftError.Overloaded`），直到視窗最小值回落至 `target_ms` 或更低。

## `WfqLayer` — 租戶公平赤字輪詢（Deficit Round-Robin） {#wfqlayer-tenant-fair-deficit-round-robin}

`WfqLayer` 提供跨租戶的 $O(1)$ 赤字輪詢准入控制：

```verum
implement WfqLayer {
    public fn new() -> WfqLayer;                             // 預設配額 1000 us
    public fn with_quantum_us(quantum: Int) -> WfqLayer;
    public fn register_tenant(&self, name: Text, weight: Int);
    public fn admit(&self, tenant: &Text, cost_us: Int) -> Bool;
}
```

- `register_tenant(name, weight)` 接受具所有權的 `Text`，新增或更新租戶的正數權重，同時保留其累計赤字餘額。
- `admit(&tenant, cost_us)` 借用 `&Text`，計入 `quantum_us * weight` 額度，若餘額足以支應正數 `cost_us` 則准許請求，並在單一原子 CAS 更新中扣除 `cost_us`。非正數成本會遭到拒絕。
- `WfqHandler` 會讀取 `x-weft-tenant`（預設為 `_default`；當未註冊 `_default` 插槽時，具有正數成本的未註冊租戶將直接通過）與 `x-weft-cost-us`（預設為 `quantum_us`），拒絕時回傳 `WeftError.Overloaded`。

## 組合範例 {#composition-example}

請將每一層**以參考方式**（`&layer`）傳入 `ServiceBuilder.layer`。請注意，`LoadShedLayer` 僅會在 `Result.Ok` `503` 回應上蓋上 `retry-after`；由 `WfqLayer`、`CoDelLayer` 或 `AdaptiveConcurrencyLayer` 回傳的 `Result.Err(WeftError.Overloaded)` 若未先轉譯為 `Response`，將會原樣通過 `LoadShedHandler`：

```verum
mount core.net.weft.service.{ServiceBuilder};
mount core.net.weft.backpressure.{WfqLayer, CoDelLayer, LoadShedLayer};
mount core.net.weft.adaptive.{AdaptiveConcurrencyLayer};
mount core.net.weft.handler.{Handler};
mount core.net.weft.error.{WeftError};

fn wrap_edge<H: Handler<Error = WeftError>>(handler: H) {
    let wfq = WfqLayer.new();
    wfq.register_tenant("gold", 4);
    wfq.register_tenant("_default", 1);

    let codel = CoDelLayer.new();
    let vegas = AdaptiveConcurrencyLayer.vegas(16, 4, 256);
    let shed = LoadShedLayer.with_retry_after(2);

    // 連入執行順序：shed -> vegas -> codel -> wfq -> handler。
    let _svc = ServiceBuilder.new(handler)
        .layer(&wfq)
        .layer(&codel)
        .layer(&vegas)
        .layer(&shed)
        .build();
}
```

## 自訂處理器迴圈中的 `select biased` {#select-biased-in-custom-handler-loops}

撰寫自訂的優先權事件迴圈時，`select biased` 會依宣告順序輪詢分支（一般的 `select` 會基於公平性隨機選取就緒分支）：

```verum
select biased {
    _ = shutdown_signal.await => return drain_and_stop(),
    req = high_priority_queue.recv().await => handle_critical(req).await,
    req = normal_queue.recv().await => handle(req).await,
    _ = sleep_ms(100).await => continue,
}
```

## 已知限制 {#known-limitations}

- `LoadShedLayer` 尚未實作透過請求標頭進行的優先權感知負載卸載（所有請求皆一視同仁）。
- `WfqLayer` 尚未實作跨租戶 SLA 搶占（preemption）。

## 延伸閱讀 {#see-also}

- [Service / Layer / ServiceBuilder](./service)
- [Connection — HTTP/1.1 管線](./connection)
- [錯誤模型](./error)
- [`core.net.proxy`](/zh-tw/docs/stdlib/proxy) — 獨立的速率限制器、斷路器與重試預算。
