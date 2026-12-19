---
sidebar_position: 10
title: "背压与过载丢弃"
description: "三层背压模型（poll_ready / 有界通道 / 流量控制）。涵盖 ConcurrencyLimitLayer、RateLimitLayer、LoadShedLayer、AdaptiveConcurrencyLayer (Vegas)、CoDelLayer（驻留时间准入）以及租户感知的 WFQ。"
locale: "zh"
canonicalId: "stdlib/net/weft/backpressure"
canonicalSha256: "6dc8b82ad3e29ae5"
slug: "/zh/docs/stdlib/net/weft/backpressure"
---

# `core.net.weft.backpressure` {#core-net-weft-backpressure}

三层背压机制，每一层都不可隐藏，且均是类型化与显式的。

源码：

- `core/net/weft/backpressure.vr` —— 固定限流层与 CoDel 驻留时间准入控制。
- `core/net/weft/adaptive.vr` —— Vegas 自适应并发控制。

## 三轴模型 {#three-axis-model}

| 轴 | 位置 | 机制 |
|---|---|---|
| 1. `Service.poll_ready` | 服务协议级别 | 返回 `Pending`（容量受限）或 `Err(Overloaded)`（拒绝）。 |
| 2. 有界 Nursery 通道 | 任务间通信 | 当下游队列已满时阻塞生产者。 |
| 3. 传输流量控制 | 线缆级别 | HTTP/2 `WINDOW_UPDATE`、HTTP/3 流信用、TCP 接收窗口。 |

隐藏队列（无界 `mpsc`、即发即忘式急切派生）在构造上就**不可能**被引入 —— Verum 默认采用有界通道，且公开标准库中不提供无界变体。

## 第一层：`ConcurrencyLimitLayer` {#layer-1-concurrencylimitlayer}

将可用请求数限制为一个固定整数。

```verum
// 一个活跃信号量，而非存储的上限值：该层持有许可，
// 因此在途计数即信号量自身的计数，无需额外状态与之保持同步。
public type ConcurrencyLimitLayer is { permits: Shared<Semaphore> };

implement ConcurrencyLimitLayer {
    public fn new(max_in_flight: Int) -> ConcurrencyLimitLayer;
}
```

行为：

- 跟踪当前可用计数。
- 达到上限时 `poll_ready` 返回 `Pending`。
- `call` 在分发前递增并在完成后递减。

适用场景：保护具有已知并发上限的下游服务（例如连接池较小的数据库）。

## 第一层：`RateLimitLayer` {#layer-1-ratelimitlayer}

令牌桶限流器。

```verum
// 没有 `RateConfig`。这两个数值作为构造函数参数传入，
// 该层自身保存的仅是运行中的令牌桶。
public type RateLimitLayer is { state: Shared<TokenBucket> };

implement RateLimitLayer {
    public fn new(rate_per_sec: Int, burst: Int) -> RateLimitLayer;
}
```

行为：

- 以每秒 `rps` 的速率补充令牌。
- 将桶容量上限设为 `burst`。
- 在令牌可用之前，`poll_ready` 返回 `Pending`。
- `call` 消耗一个令牌。

`Pending` 语义意味着具有背压感知的客户端（或上游层）会将该限制视为排队而非拒绝。若要改为直接拒绝，请使用 `LoadShedLayer` 包装内层服务。

## 第一层：`LoadShedLayer` {#layer-1-loadshedlayer}

将来自内层的 `Pending` 立即转换为 `Err(Overloaded)`。

```verum
// 非泛型，也不包装内层服务 —— 它是一个供调用栈查询的普通策略值，
// 携带在触发丢弃时对外通告的 Retry-After 秒数。
public type LoadShedLayer is { retry_after_seconds: Int };

implement LoadShedLayer {
    public fn default() -> LoadShedLayer;                    // 1 秒
    public fn with_retry_after(seconds: Int) -> LoadShedLayer;
}
```

来自内层服务的 `poll_ready == Pending` 会立即转换为 `call(req) -> Err(Overloaded)`。框架的响应为 503 Service Unavailable，并将 `retry_after_seconds` 作为 `Retry-After` 响应头。

适用场景：倾向于快速失败而非无限排队的边缘服务器。客户端在建议的延迟后重试，从而释放服务器，避免其持有过深的队列。

## 第一层：`AdaptiveConcurrencyLayer`（Vegas） {#layer-1-adaptiveconcurrencylayer-vegas}

移植自 Netflix concurrency-limits 算法（Vegas）。

```verum
public type AdaptiveConcurrencyLayer is { /* 不透明 */ };

implement AdaptiveConcurrencyLayer {
    public fn vegas() -> AdaptiveConcurrencyLayer;
}
```

行为：

- 持续测量最小 RTT（`alpha`）与当前 RTT。
- 若当前 RTT 相对于 `alpha` 上升 —— 表明下游出现队列积压 —— 则收窄并发上限。
- 若当前 RTT 处于或低于 `alpha` —— 说明容量尚非瓶颈 —— 则放宽并发上限。
- 上限以带阻尼的步长向上扩展至顶、向下收缩至底。

自调优：无需手动调整 `max`。在过载时倾向于拒绝而非排队的边缘场景中，可与 `LoadShedLayer` 配对使用。

## 第一层：`CoDelLayer` —— 驻留时间准入 {#layer-1-codellayer-sojourn-time-admission}

应用层 FQ-CoDel。

```verum
// 没有 `CoDelConfig`，也没有 `min_concurrency` 下限。这两个可调参数
// 直接置于该层上，位于运行状态旁边。
public type CoDelLayer is {
    target_ms:   Int,
    interval_ms: Int,
    state:       Shared<CoDelState>,
};

implement CoDelLayer {
    public fn new() -> CoDelLayer;      // 目标 5 ms，周期 100 ms
    public fn with_target_interval(target_ms: Int, interval_ms: Int) -> CoDelLayer;
}
```

行为：

- 读取监听器打标的 `x-weft-submitted-at` 请求头以计算每个请求的驻留时间。
- 跟踪 p95 驻留时间。
- 若 p95 连续 `interval_ms` 秒超过 `target_ms`，则将内层并发上限收窄 25 %。
- 若 p95 在 `interval_ms` 内持续低于目标值，则放宽 25 %，直至达到内层允许的上限。

适用场景：独立于内核级队列管理，在应用层保护应用程序免受缓冲膨胀（bufferbloat）影响。

## 基于租户权重的准入控制 {#tenant-weighted-admission}

`WfqLayer.with_quantum_us(quantum)` 创建一个准入控制器。`WfqLayer.new()` 的默认时间片（quantum）为 1,000 微秒。使用 `register_tenant(name, weight)` 注册正权重。更新权重会保留该租户已累积的信用额度。

每次调用 `admit(tenant, cost_us)` 都会为该租户的信用额度增加 `quantum × weight`。如果余额足以支付正开销，控制器会扣除该开销并准入请求。否则会保留信用额度以供下次尝试。非正开销会被拒绝。当已注册默认租户时，未注册租户共享 `_default` 余额。若未配置默认租户，具有正开销的未注册租户请求会被直接准入。

处理器读取 `x-weft-tenant` 和 `x-weft-cost-us`。缺失租户时选择 `_default`。开销缺失或无法解析时选择配置的时间片。拒绝会向调用方返回 `WeftError.Overloaded`。

## 用于处理器事件循环的 `select biased` {#select-biased-for-handler-event-loop}

供编写连接事件循环的处理器作者使用：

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

`select biased` 按声明顺序检查分支；若不加 `biased`，运行时会随机打乱分支顺序以防止饥饿。需要显式优先级时使用 `biased`，需要公平性时使用普通的 `select`。

## 组合顺序 {#composition-order}

典型的边缘服务器背压栈：

```verum
let svc = ServiceBuilder.new(handler)
    .layer(WfqLayer.new())                       // 或 .with_quantum_us(n)
    .layer(CoDelLayer.new())                     // 目标 5 ms，周期 100 ms
    .layer(AdaptiveConcurrencyLayer.vegas(16, 4, 256))   // 初始/最小/最大
    .layer(LoadShedLayer.default())              // 将 Pending 转换为 Err
    .build();
```

由外向内：

1. WFQ 在租户之间调度 —— 公平性门控。
2. CoDel 在缓冲膨胀时收窄内层并发 —— 健康度门控。
3. Vegas 自适应调整并发上限 —— 容量门控。
4. LoadShed 将任何剩余的 `Pending` 转换为 503 —— 快速失败门控。

## 过载丢弃策略 {#load-shedding-policy}

当 `poll_ready() == Err(Overloaded)` 时，框架返回：

- HTTP/1.1 / HTTP/2 / HTTP/3：`503 Service Unavailable`，附带 `Retry-After` 响应头（单位为秒）。
- WebSocket：带有状态码 1013（Try Again Later）的 `Close` 帧。
- Connect / gRPC：状态 `RESOURCE_EXHAUSTED` 以及等效的重试提示。

`retry-after` 值取自触发失败的层所给出的提示，或回退到特定于层的默认常量。

## 状态 {#status}

- **实现**：ConcurrencyLimit、RateLimit、LoadShed、Vegas 自适应、CoDel、WFQ —— 全部完成。
- **一致性**：`backpressure_basic`、`adaptive_basic`、`codel_wfq_admission`、`slow_loris_pool_exhaustion` 测试均已通过。
- **阶段**：第 2 阶段已关闭；跨租户 SLA 优先级划分是第 6 阶段的后续工作。

## 相关文档 {#related-documentation}

- [Service / Layer / ServiceBuilder](./service)
- [连接 —— HTTP/1.1 流水线](./connection)
- [错误模型](./error)
