---
sidebar_position: 10
title: "背压与过载丢弃"
description: "ConcurrencyLimitLayer、RateLimitLayer、LoadShedLayer、AdaptiveConcurrencyLayer（Vegas）、CoDelLayer（驻留时间准入）以及租户公平的 WfqLayer。"
status: unverified
status_detail: "ConcurrencyLimitLayer、RateLimitLayer、LoadShedLayer、CoDelLayer、WfqLayer 与 AdaptiveConcurrencyLayer 已在 core.net.weft.{backpressure, adaptive} 中实现；INVENTORY.md 中尚无单独的逐子模块一致性状态行。"
locale: "zh"
canonicalId: "stdlib/net/weft/backpressure"
canonicalSha256: "ee57b7fb2ebf74f8"
slug: "/zh/docs/stdlib/net/weft/backpressure"
---

# `core.net.weft.backpressure` 与 `core.net.weft.adaptive` {#core-net-weft-backpressure-core-net-weft-adaptive}

Weft 沿三条轴强制实施显式、类型化的背压控制：

| 轴 | 层 | 机制 |
| --- | --- | --- |
| 1. 准入中间件 | `core.net.weft.{backpressure, adaptive}` | 通过信号量、CAS 令牌桶、Vegas 限流、CoDel 驻留门控或租户 WFQ 快速失败返回 `WeftError.Overloaded`（HTTP 503） |
| 2. 服务就绪度与有界队列 | `core.net.weft.service`、`core.async` | `Service.poll_ready` / 仿射类型 `Permit` 以及有界通道 |
| 3. 传输层流量控制 | `core.net.{tcp, http2, quic}` | TCP 接收窗口、HTTP/2 `WINDOW_UPDATE`、QUIC 流/连接信用额度 |

`ConcurrencyLimitLayer`、`RateLimitLayer`、`CoDelLayer`、`WfqLayer` 与 `AdaptiveConcurrencyLayer` 为满足 `H.Error: From<WeftError>` 的 `H: Handler` 实现了 `Layer<H>`，并以 `WeftError.Overloaded`（`WeftErrorCategory.ErrTransient`，HTTP `503 Service Unavailable`）拒绝超出限额的流量。`LoadShedLayer` 为任意 `H: Handler`（无需 `From<WeftError>` 约束）实现了 `Layer<H>`，并在 `Result.Ok` 的 `503` 响应上添加 `retry-after` 响应头，自身不会发出 `WeftError.Overloaded`。每一层都会将 `H` 包装为其对应的公开处理器类型（`ConcurrencyLimitHandler<H>`、`RateLimitHandler<H>`、`LoadShedHandler<H>`、`AdaptiveConcurrencyHandler<H>`、`CoDelHandler<H>`、`WfqHandler<H>`）。

## 快速开始 {#quick-start}

直接在内存中演练 `RateLimitLayer`、`LoadShedLayer` 与 Vegas `AdaptiveConcurrencyLayer` 准入控制：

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

使用 `core.sync.Semaphore` 对同时处于在途状态的 `handle` 调用实施硬上限：

```verum
public type ConcurrencyLimitLayer is { permits: Shared<Semaphore> }; // 私有字段

implement ConcurrencyLimitLayer {
    public fn new(max_in_flight: Int) -> ConcurrencyLimitLayer;
}
```

`ConcurrencyLimitHandler.handle` 调用非阻塞的 `permits.try_acquire_guard()`。当许可耗尽时，它会立即快速失败返回 `WeftError.Overloaded`，而不是无限期排队。当内部处理器完成执行时，信号量守卫会自动释放。

## `RateLimitLayer` {#ratelimitlayer}

在并发请求之间共享的无锁原子令牌桶限流器：

```verum
public type RateLimitLayer is { state: Shared<TokenBucket> }; // 私有字段（`TokenBucket` 为内部类型）

implement RateLimitLayer {
    public fn new(rate_per_sec: Int, burst: Int) -> RateLimitLayer;
    public fn try_consume(&self) -> Bool;
}
```

- 存储亚令牌储备（`tokens * 1000`），并使用 `MemoryOrdering.AcqRel` / `Acquire` 通过 CAS 循环补充令牌，使并发扣减在补充期间永不丢失。
- 当 `try_consume()` 返回 `false` 时，`RateLimitHandler` 快速失败返回 `WeftError.Overloaded`。
- 只要限流器在多个处理任务间共享，请优先选用 `RateLimitLayer`，而非单所有者 `&mut self` 的 `core.net.proxy.rate_limit.TokenBucket`。

## `LoadShedLayer` {#loadshedlayer}

在下游处理器返回的 `Result.Ok` HTTP `503` 响应上打上 `retry-after` 响应头（单位为秒；`Result.Err` 值原样透传）：

```verum
public type LoadShedLayer is {
    public retry_after_seconds: Int,
};

implement LoadShedLayer {
    public fn default() -> LoadShedLayer;                    // 固有构造器（1 秒）
    public fn with_retry_after(seconds: Int) -> LoadShedLayer;
}
```

## `AdaptiveConcurrencyLayer`（Vegas） {#adaptiveconcurrencylayer-vegas}

`core.net.weft.adaptive` 中基于 TCP Vegas 拥塞控制算法的自适应并发限制器：

```verum
public type AdaptiveConcurrencyLayer is { /* 不透明 */ };

implement AdaptiveConcurrencyLayer {
    public fn vegas(initial: Int, min_limit: Int, max_limit: Int) -> AdaptiveConcurrencyLayer;
    public fn default() -> AdaptiveConcurrencyLayer;
    public fn current_limit(&self) -> Int;
    public fn current_inflight(&self) -> Int;
}
```

将观测到的最小 RTT 与当前 RTT 进行比较：当延迟上升（表明下游发生排队）时，将并发上限向 `min_limit` 收窄；当延迟维持在最小值附近时，将其向 `max_limit` 放宽。

## `CoDelLayer` — 驻留时间准入控制（RFC 8289） {#codellayer-sojourn-time-admission-rfc-8289}

应用层受控延迟（Controlled Delay）准入控制：

```verum
// 所有字段均为私有（`CoDelState` 为内部类型）。
public type CoDelLayer is {
    target_ms:   Int,
    interval_ms: Int,
    state:       Shared<CoDelState>,
};

implement CoDelLayer {
    public fn new() -> CoDelLayer;      // 目标 5 ms，窗口间隔 100 ms
    public fn with_target_interval(target_ms: Int, interval_ms: Int) -> CoDelLayer;
    public fn should_drop(&self, sojourn_ms: Int) -> Bool;
}
```

- `CoDelHandler` 读取 `x-weft-submitted-at`（由 `core.net.weft.connection.serve_http1` 与 `core.net.weft.http3` 标记）以计算毫秒级的驻留时间。
- 在每个滑动的 `interval_ms` 窗口内追踪观测到的最小驻留时间。当窗口最小值超过 `target_ms` 时，CoDel 进入丢弃模式，并按亚线性控制间隔 `interval_ms / sqrt(drop_count)` 使用 `WeftError.Overloaded` 拒绝请求，直到窗口最小值回落至 `target_ms` 或以下。

## `WfqLayer` — 租户公平赤字轮询（Deficit Round-Robin） {#wfqlayer-tenant-fair-deficit-round-robin}

`WfqLayer` 在多租户之间提供 $O(1)$ 的赤字轮询准入控制：

```verum
implement WfqLayer {
    public fn new() -> WfqLayer;                             // 默认配额 1000 us
    public fn with_quantum_us(quantum: Int) -> WfqLayer;
    public fn register_tenant(&self, name: Text, weight: Int);
    public fn admit(&self, tenant: &Text, cost_us: Int) -> Bool;
}
```

- `register_tenant(name, weight)` 接收拥有所有权的 `Text`，添加或更新租户的正权重，同时保留其累计赤字余额。
- `admit(&tenant, cost_us)` 借用 `&Text`，记入 `quantum_us * weight`，若余额足以覆盖正的 `cost_us`，则在单次原子 CAS 更新中扣除 `cost_us` 并准入请求。非正数开销会被拒绝。
- `WfqHandler` 读取 `x-weft-tenant`（默认为 `_default`；若未注册 `_default` 槽位，具有正开销的未注册租户直接放行）与 `x-weft-cost-us`（默认为 `quantum_us`），拒绝时返回 `WeftError.Overloaded`。

## 组合示例 {#composition-example}

将每一层**按引用**（`&layer`）传给 `ServiceBuilder.layer`。请注意，`LoadShedLayer` 仅会在 `Result.Ok` 的 `503` 响应上打上 `retry-after` 响应头；除非先渲染为 `Response`，否则由 `WfqLayer`、`CoDelLayer` 或 `AdaptiveConcurrencyLayer` 返回的 `Result.Err(WeftError.Overloaded)` 会原样穿过 `LoadShedHandler`：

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

    // 入站执行顺序：shed -> vegas -> codel -> wfq -> handler。
    let _svc = ServiceBuilder.new(handler)
        .layer(&wfq)
        .layer(&codel)
        .layer(&vegas)
        .layer(&shed)
        .build();
}
```

## 自定义处理循环中的 `select biased` {#select-biased-in-custom-handler-loops}

编写带优先级的自定义事件循环时，`select biased` 按声明顺序轮询分支（普通的 `select` 为了公平性会随机选择就绪分支）：

```verum
select biased {
    _ = shutdown_signal.await => return drain_and_stop(),
    req = high_priority_queue.recv().await => handle_critical(req).await,
    req = normal_queue.recv().await => handle(req).await,
    _ = sleep_ms(100).await => continue,
}
```

## 已知限制 {#known-limitations}

- `LoadShedLayer` 尚未实现基于请求头的优先级感知过载丢弃（所有请求均被一视同仁）。
- `WfqLayer` 尚未实现跨租户 SLA 抢占。

## 另请参阅 {#see-also}

- [Service / Layer / ServiceBuilder](./service)
- [连接 —— HTTP/1.1 管线](./connection)
- [错误模型](./error)
- [`core.net.proxy`](/zh/docs/stdlib/proxy) —— 独立的限流器、熔断器与重试预算。
