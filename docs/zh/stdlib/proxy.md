---
title: "core.net.proxy — L7 反向代理工具包"
description: "上游连接池、主动健康检查、负载均衡器（轮询、随机、加权最少连接）、Hystrix 风格熔断器、带预算的重试层，以及令牌桶/漏桶/滑动窗口限流器。用于构建 API 网关与服务网格数据平面的基础组件。"
status: undocumented
locale: "zh"
canonicalId: "stdlib/proxy"
canonicalSha256: "eb664bc39ee21f01"
slug: "/zh/docs/stdlib/proxy"
---

# `core.net.proxy` — 反向代理工具包 {#core-net-proxy-reverse-proxy-toolkit}

`core.net.proxy` 是 Verum 反向代理技术栈中*可组合中间件*的一半。`core.net.weft` 提供了完整的服务端框架（路由、中间件管道、请求/响应类型、Arena 管理），而 `core.net.proxy` 则提供了每个生产级代理都会用到的独立弹性（resilience）原语：上游连接池、健康检查、负载均衡器、熔断器、重试层以及限流器。

每个模块都可以单独使用——例如熔断器可以包裹数据库驱动，限流器可以按已认证用户做键值限流——同时所有模块都可以通过共享的 `Layer` / `Handler` 协议干净地组合进 Weft 中间件管道中。

## 设计理念 {#design-rationale}

六大构件的划分（限流、重试、超时、上游连接池、健康检查、熔断器）是每一个生产级 L7 代理最终都会收敛到的形态——Envoy、HAProxy 和 Pingora 都在不同名称下暴露了同一套组件。共享这套词汇表（状态、阈值、预算）使得 Verum 代理组件在运维层面具有即插即用的兼容性：熟悉 Envoy 运维手册的工程师无需重新学习概念即可驾驭 Verum 技术栈。

## 模块布局 {#module-layout}

| 子模块 | 用途 |
|---|---|
| `core.net.proxy.upstream_pool` | `Upstream`、`UpstreamPool`、`ConnectionLease` —— 按源站复用的 TCP 连接 |
| `core.net.proxy.health_check` | `ProxyHealthStatus`、`HealthProbe`、`ActiveHealthChecker` —— 探测结果与健康状态转换 |
| `core.net.proxy.loadbalancer` | `LoadBalancer`（RoundRobin / Random / WeightedLeastConn）、`UpstreamEntry` |
| `core.net.proxy.circuit_breaker` | `CircuitBreakerLayer` —— Hystrix 风格三态有限状态机 |
| `core.net.proxy.retry` | `RetryLayer`、`RetryBudget` —— 带全局预算的指数退避 |
| `core.net.proxy.rate_limit` | `RateLimiter` 协议 + `TokenBucket` / `LeakyBucket` / `SlidingWindow` |

## `Upstream` 与连接池 {#upstream-pool}

`Upstream` 通过协议方案（scheme）、主机名（host）和端口（port）唯一标识一个源站。其标签（label）与权重（weight）可以变化，而不会改变其连接池键。`UpstreamPool.acquire` 会打开一个新的 TCP 流，或者为该源站检出一个新鲜的空闲流。返回的 `ConnectionLease` 在释放前独占拥有该流的所有权。

```verum
mount core.net.http.HttpPoolConfig;
mount core.net.proxy.upstream_pool.{Upstream, UpstreamPool};

let origin = Upstream.new("http", "127.0.0.1", 8080);
let pool = UpstreamPool.new(HttpPoolConfig.new().with_max_idle(20).with_max_per_host(4));
```

### 释放流 {#releasing-a-stream}

丢弃租约（lease）会使其持有的流重新可用于复用。在发生应用层或协议层错误后，应调用 `lease.close()` 丢弃该流。当租约处于活动状态时，`lease.stream_mut()` 会借用底层的 TCP 流。当源站需要加密连接时，请另行启用 TLS。

默认连接池在所有源站之间最多保留 100 个空闲流，每个源站最多保留 10 个。将容量设为零将禁用连接保留。当某个源站达到上限时，连接池会替换掉其最旧的空闲流。当总容量已满时，向未达上限的源站归还连接会直接关闭传入的流。`idle_count(&origin)` 用于报告当前已存储的条目数。检出操作会丢弃空闲时间已达 `idle_timeout_ms` 或自打开以来存活时间已达配置最大生命周期的条目。两种时间均采用单调时钟计算。默认空闲超时为 90 秒，最大生命周期设为零表示允许无限期存活。

## 健康检查 {#health-checks}

`ActiveHealthChecker` 将一个 `Upstream` 与一个共享的 `ProxyHealthStatus` 同某条 `HealthCheck` 策略配对。传输层需实现异步的 `HealthProbe.probe(&self, upstream, path, timeout_ms)` 方法，并返回 `Result<Bool, HealthCheckError>`。探测成功返回 `Ok(true)`，响应失败返回 `Ok(false)`，传输层故障则返回 `Err`。

`tick` 会记录一次尝试与一次响应，并将传输层错误返回给调用方。周期性的 `run` 循环会将每一次此类错误记录为一次失败的探测，并在经过配置的间隔后继续下一轮探测。`HealthCheck.active(period_ms, path)` 使用 1,000 ms 超时，在连续三次失败后将上游标记为不健康，并在连续两次成功后恢复为健康。`stop()` 请求终止该循环。禁用策略（disabled）和被动策略（passive）在调用 `run` 时会立即返回。

## 负载均衡器 {#load-balancers}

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

| 策略 | 适用场景 |
|---|---|
| `RoundRobin` | 负载均匀、上游节点同构——最简单的选择 |
| `Random` | 负载倾斜；可避免协调开销以及在“next”计数器上的惊群效应 |
| `WeightedLeastConn` | 节点容量不均；选择 `argmin(in_flight / weight)` —— Envoy / HAProxy 默认策略 |

`LbPool.pick(request_salt)` 以 `Maybe<Int>` 的形式返回选中条目的索引。空池或没有健康条目的池会返回 `Maybe.None`。`entry(index)` 借用对应的条目，当索引为负或越界时返回 `Maybe.None`。分配请求时调用 `mark_acquire()`，请求完成时调用 `mark_release()`。加权最少连接会将小于 1 的权重视为 1。在解释器中，标记某个条目会更新下一次选择的结果。在 macOS 原生目标上构建此连接池时，特化其构造函数中的共享原子计数器可能会失败。

## 熔断器（符合 RFC 形态的三态设计） {#circuit-breaker-rfc-shaped-three-state}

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

### 失败分类 {#failure-classification}

当且仅当满足以下**任一**条件时，熔断器才将一次调用计为*失败*：

- 内层处理程序返回了 `Err(_)`，且该错误的 `ErrorCategory` 为 `Transient` 或 `Upstream`（依据网络框架规范 §5.6 的可重试性矩阵）。
- 响应状态码为 `502 / 503 / 504`。

4xx 响应**不是**失败——格式错误的客户端请求不应导致所有其他客户端的熔断器跳闸。这是规范中非常关键的洞察，可避免“对 400 Bad Request 盲目重试”这类缺陷。

## 带预算的重试层 {#retry-layer-with-budgets}

```verum
mount core.net.proxy.retry.{RetryLayer, RetryBudget};
mount core.time.duration.{Duration};

let budget = RetryBudget.new(/* 每秒重试上限 */ 100);
// `new` 仅接受尝试次数上限；退避与预算是构建器步骤，
// 而非构造函数参数。
let retry = RetryLayer.new(3)
    .with_backoff(25, 1000)
    .with_budget(budget.clone());
```

指数退避：第 *i* 次重试等待 `2^i × backoff_base_ms`，上限为 `backoff_max_ms`。可选的 `RetryBudget` 是一个共享令牌桶，用于防止*重试风暴*——当所有上游节点均处于降级状态时，重试只会放大故障。典型配置是预留实时 RPS 的 10% 作为余量；预算会通过定时任务周期性地执行 `refill`。

### 可重试性 {#retryability}

默认情况下，重试层对于非幂等请求（如 POST）仅转发一次，并直接返回其上游响应（包括状态码与响应体）。对于幂等请求（如 GET），HTTP 502、503 和 504 状态码以及属于 `Transient` 或 `Upstream` 类别的错误均符合再次尝试的条件。重试层在进入退避等待之前会先检查共享预算。如果预算已耗尽，则返回最近一次的上游错误。对于 HTTP 503，该错误为 `WeftError.UpstreamIo("upstream 503")`。重试成功则返回新的上游响应。

## 限流 {#rate-limiting}

```verum
public type RateDecision is
      Admit
    | NotNow(Duration);  // 用于 429 响应的 retry-after 时长

public type RateLimiter is protocol {
    fn try_admit(&mut self, cost: UInt64, now: Instant) -> RateDecision;
};
```

三种经典算法均实现了 `RateLimiter` 协议：

| 限流器 | 语义 | 使用场景 |
|---|---|---|
| `TokenBucket` | 容量 *C*，填充速率 *R* —— 允许最高 *C* 的突发流量，长期平均速率为 *R* | 允许合理突发的公平限流（API 密钥） |
| `LeakyBucket` | 通过容量为 *C* 的队列按固定速率排出——将输出平滑至精确的 *R* 请求/秒 | 出口流量整形、匹配下游/出站速率 |
| `SlidingWindow` | 过去 *W* 秒内允许 *N* 次事件，带平滑滚动 | 严格的“每分钟 *N* 次”配额，不允许突发 |

`cost` 参数允许调用方对非均匀操作进行计费：例如对昂贵接口调用 `try_admit(cost = 10)`，可让单次请求消耗同一个桶中的十个令牌。

### 按键限流器 {#keyed-limiters}

```verum
public type KeyedRateLimiter<K> is { /* Map<K, Heap<RateLimiter>> */ };
```

为每个键（按 IP、按已认证用户、按 API 令牌）分配一个独立的限流器。键空间受 Map 容量以及 LRU 淘汰策略限制，从而防止恶意调用方不断生成新键耗尽内存。

## 在 Weft 管道中的组合 {#composition-in-a-weft-pipeline}

```verum
mount core.net.weft.service.{Layer, ServiceBuilder};
mount core.net.weft.backpressure.{RateLimitLayer};
mount core.net.proxy.{circuit_breaker.CircuitBreakerLayer,
                      retry.{RetryLayer, RetryBudget},
                      upstream_pool.UpstreamPool};

fn build_proxy(pool: UpstreamPool) -> Service {
    // `Service` 是一个协议（`core/net/weft/service.vr`），它没有 `builder`；
    // 负责组合各层的类型是 `ServiceBuilder`，它包裹最内层的服务——
    // 这里即持有连接池的处理程序——然后调用 `build()`。
    ServiceBuilder.new(proxy_handler(pool))
        .layer(RateLimitLayer.new(1000, 1000))      // rate_per_sec, burst
        .layer(CircuitBreakerLayer.new(5, 10_000, 3))
        .layer(RetryLayer.new(3)
                   .with_backoff(25, 1000)
                   .with_budget(RetryBudget.new(100)))
        .build()
}
```

每个 `Layer` 都实现了相同的协议（包裹一个 `Handler`，生成一个新的 `Handler`），因此上述堆叠顺序是*由内而外*生效的：先限流，再熔断，再重试，最后由处理程序发送至上游连接池。

各层 API 使用如下声明方式：

* 限流层是 **`RateLimitLayer`**（`core/net/weft/backpressure.vr`），构造方式为 `new(rate_per_sec, burst)`。`RateLimiter` 是供 `TokenBucket` 等类型实现的**协议**，它本身没有 `token_bucket` 构造函数；
* `RetryLayer.new` 接受**一个**参数，即 `max_attempts`。退避与预算是构建器方法——`.with_backoff(base_ms, max_ms)` 与 `.with_budget(..)`——而非位置参数，且包装器必须写为 `Maybe.Some`，不能使用裸 `Some`；
* **`UpstreamPool` 不是一个层（Layer）。** 它没有 `as_layer`，将其放入层栈会误表架构设计：连接池是由最内层处理程序持有的资源，而不是包裹处理程序的中间件层。层用于包裹 `Handler`；连接池则是被包裹的处理程序最终发送字节的目的地。

## 性能说明 {#performance-notes}

| 操作 | 开销 |
|---|---|
| `TokenBucket.try_admit` | 1 次原子 fetch-sub + 时钟读取 — ~15 ns |
| `CircuitBreaker` 直通（Closed 状态） | 1 次原子加载 — ~5 ns |
| `UpstreamPool.acquire`（命中） | 1 次 Mutex + FIFO 出队 — ~80 ns |
| `UpstreamPool.acquire`（未命中，新建 TCP） | 受限于操作系统 — 0.1 ms 至 100 ms |
| `LoadBalancer.WeightedLeastConn.pick` | O(upstreams) — 每个条目 1 次原子加载 |

所有原子操作在消费路径上均使用 `MemoryOrdering.AcqRel`，在补充路径上使用 `Release`——足以防止重排序，同时避免在热路径上承受 `SeqCst` 的性能惩罚。

## 暂缓特性 {#deferred}

| 特性 | 状态 |
|---|---|
| Maglev / 一致性哈希 | 第 3 阶段 — 受限于缓存局部性需求 |
| Power-of-two-choices | 第 3 阶段 |
| 每个上游连接的 HTTP/2 多路复用 | 第 3 阶段 — 当前为每条 TCP 连接 1 个请求 |
| KTLS / `io_uring send-zc` 移交 | 推迟至网络框架 §6.17 |
| 基于观察者的被动健康检查 | 内部已接入；公开接口正在筹备中 |

## 另请参阅 {#see-also}

- [`stdlib/net/weft`](/zh/docs/stdlib/net/weft/overview) — 承载这些原语的更完整的反向代理框架。
- [`stdlib/net`](/zh/docs/stdlib/net) — TCP、TLS、HTTP 基础层。
- [`stdlib/metrics`](/zh/docs/stdlib/metrics) — 此处的每一层都暴露了 Prometheus 风格的计数器/直方图以提供可观测性。
