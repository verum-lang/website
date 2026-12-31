---
sidebar_position: 39
title: "core.net.proxy — L7 反向代理工具包"
description: "上游连接池、主动健康检查、负载均衡器（轮询、随机、加权最少连接）、Hystrix 风格熔断器、带预算的重试层，以及令牌桶/漏桶/滑动窗口限流器。"
status: partial
status_detail: "解释器一致性测试已通过 core-tests/net/proxy 全部 7 个套件中的 6 个（伞状模块、upstream_pool、loadbalancer、circuit_breaker、health_check 与 retry）；rate_limit 通过了回归套件，而其单元测试套件仍受阻于 KeyedRateLimiter.from_fn 中的泛型 Hash 约束。实时时钟与上游传输测试夹具及原生 AOT 对等性单独追踪。"
locale: "zh"
canonicalId: "stdlib/proxy"
canonicalSha256: "7b4bde549aa0d262"
slug: "/zh/docs/stdlib/proxy"
---

# `core.net.proxy` — L7 反向代理工具包 {#core-net-proxy-l7-reverse-proxy-toolkit}

`core.net.proxy` 是 Verum 反向代理技术栈中可组合弹性机制的一半（位于 `core/rings.toml` 中的 **Ring 5 — domain**）。[`core.net.weft`](/zh/docs/stdlib/net/weft/overview) 提供了 HTTP 服务端框架（路由、中间件管道、请求/响应类型、连接管理），而 `core.net.proxy` 则提供了 API 网关与服务网格数据平面所需的弹性构件：上游连接池、主动健康检查、负载均衡器、熔断器、带预算的重试层以及独立限流器。

每个原语既可以单独使用——例如使用 `CircuitBreakerLayer` 包装后端客户端，或使用 `TokenBucket` 强制执行单调用方配额——也可以通过 `core.net.weft.service.{Layer, ServiceBuilder}` 将这些层类型直接组合进 Weft 中间件栈中。

## 选择代理原语 {#choosing-a-proxy-primitive}

| 需求 | 使用 | 模块 |
| --- | --- | --- |
| 按源站复用空闲 TCP 流，支持有界租约与 TTL 逐出 | `Upstream`、`UpstreamPool`、`ConnectionLease` | `core.net.proxy.upstream_pool` |
| 后台定期探测与共享原子健康状态 | `ActiveHealthChecker`、`HealthCheck`、`HealthProbe`、`ProxyHealthStatus` | `core.net.proxy.health_check` |
| 将请求分发至健康上游（轮询、随机、加权最少连接） | `LoadBalancer`、`LbPool`、`UpstreamEntry` | `core.net.proxy.loadbalancer` |
| 通过三态（开启/半开/闭合）熔断器隔离故障后端 | `CircuitBreakerLayer`、`CircuitBreakerHandler` | `core.net.proxy.circuit_breaker` |
| 在共享预算与幂等策略下重试瞬态故障 | `RetryLayer`、`RetryHandler`、`RetryBudget`、`NonIdempotentPolicy` | `core.net.proxy.retry` |
| 强制执行按请求或按键准入配额（令牌桶、漏桶、滑动窗口） | `RateLimiter`、`TokenBucket`、`LeakyBucket`、`SlidingWindow`、`KeyedRateLimiter` | `core.net.proxy.rate_limit` |
| 完整的 HTTP 服务端路由、提取器与中间件管道 | [`core.net.weft`](/zh/docs/stdlib/net/weft/overview)（`Layer`、`ServiceBuilder`） | `core.net.weft` |

## 快速开始 {#quick-start}

定义一个上游后端并通过令牌桶限流器放行一次请求：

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

## 模块布局 {#module-layout}

| 子模块 | 挂载路径 | 核心类型与职责 |
| --- | --- | --- |
| 上游连接池 | `core.net.proxy.upstream_pool` | `Upstream`、`UpstreamPool`、`ConnectionLease` —— 按源站复用的空闲 TCP 连接 |
| 健康检查 | `core.net.proxy.health_check` | `ProxyHealthStatus`、`HealthCheck`、`HealthProbe`、`ActiveHealthChecker`、`HealthCheckError` |
| 负载均衡器 | `core.net.proxy.loadbalancer` | `LoadBalancer`（`RoundRobin`、`Random`、`WeightedLeastConn`）、`UpstreamEntry`、`LbPool` |
| 熔断器 | `core.net.proxy.circuit_breaker` | `CircuitBreakerLayer`、`CircuitBreakerHandler` —— 三态故障熔断器 |
| 重试 | `core.net.proxy.retry` | `RetryLayer`、`RetryHandler`、`RetryBudget`、`NonIdempotentPolicy` |
| 限流 | `core.net.proxy.rate_limit` | `RateLimiter`、`RateDecision`、`TokenBucket`、`LeakyBucket`、`SlidingWindow`、`KeyedRateLimiter`、`LimiterFactory`、`DEFAULT_MAX_KEYS` |

## 上游连接池（`upstream_pool`） {#upstream-connection-pool-upstreampool}

`Upstream` 通过 `(scheme, host, port)` 标识源站，并附带可选的人类可读 `name` 与调度 `weight`（默认为 `1`）。`PartialEq` 仅比较 `(scheme, host, port)`，因此修改 `name` 或 `weight` 不会改变连接池键。

`UpstreamPool.acquire(&upstream)` 会为该源站借出一条新鲜的空闲 TCP 流，或在释放连接池互斥锁的情况下异步拨号一条新的 `TcpStream`。返回的仿射 `ConnectionLease` 独占该流的所有权，直至其被丢弃或显式关闭。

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

    // 丢弃 `lease` 会将流归还到连接池。
    // 发生协议错误后，请丢弃而非归还：
    lease.close();
    Result.Ok(())
}
```

### 连接池保留语义 {#pool-retention-semantics}

- `UpstreamPool.default()` 总计保留至多 100 条空闲流、每个源站至多保留 10 条，并在 90 秒后使空闲流过期（当 `max_lifetime_ms <= 0` 时最大存活期不设上限）。
- 零容量（`max_idle <= 0`、`max_per_host <= 0` 或 `idle_timeout_ms <= 0`）会禁用保留。
- 当某个源站达到单主机上限时，归还连接会逐出该源站最旧的空闲流。当全局上限已满而该源站尚未达到单主机上限时，传入的流会在丢弃时关闭。
- `acquire` 会丢弃空闲时长达到 `idle_timeout_ms` 或自打开以来存活时长达到 `max_lifetime_ms` 的条目（二者均基于单调 `Instant` 计量）。
- `idle_count(&origin)` 报告当前为该源站保存的空闲流数量。当源站需要加密传输时，请单独应用 TLS。

## 健康检查（`health_check`） {#health-checks-healthcheck}

`ActiveHealthChecker` 将一个 `Upstream` 与一个共享 `ProxyHealthStatus`（通过 `status.clone_handle()` 克隆，使负载均衡器能够观测到同一组原子变量）和一条 `HealthCheck` 策略（`Disabled`、`Active { ... }` 或 `Passive { ... }`）配对。

调用方需提供实现 `HealthProbe` 的传输实现：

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

- 健康的 2xx 响应返回 `Result.Ok(true)`，不健康的 HTTP 状态返回 `Result.Ok(false)`，传输层故障则返回 `Result.Err(HealthCheckError)`（`Connect(Text)`、`Timeout`、`InvalidResponse`）。
- `ActiveHealthChecker.tick(&probe)` 递增 `probes_attempted()`，运行一次探测，通过 `record_outcome` 记录结果，并将传输错误返回给调用方。
- `ActiveHealthChecker.run(&probe)` 以 `period_ms` 为周期循环执行，将传输错误视为探测失败，从而不会因瞬时网络故障而中止循环。`stop()` 请求优雅关闭。`Disabled` 与 `Passive` 策略在调用 `run` 时会立即返回。
- `HealthCheck.active(period_ms, path)` 使用 `1000` ms 超时，在连续 `3` 次失败后将上游标记为不健康，并在连续 `2` 次成功后将其恢复。

## 负载均衡（`loadbalancer`） {#load-balancing-loadbalancer}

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

| 策略 | 选择规则 | 适用场景 |
| --- | --- | --- |
| `RoundRobin` | 原子游标对连接池大小取模，扫描首个健康条目 | 同构上游间的均匀负载分发 |
| `Random` | 基于调用方提供的 `req_salt` 计算确定性偏移量，扫描健康条目 | 存在偏斜的负载且无需共享游标争用 |
| `WeightedLeastConn` | 在健康条目中最小化 `(in_flight * 1000) / max(weight, 1)` | 混合容量集群或请求延迟波动较大的场景 |

`LbPool.pick(req_salt)` 返回索引 `entries` 的 `Maybe<Int>`，若连接池为空或没有健康条目则返回 `Maybe.None`。`LbPool.entry(index)` 借用 `&UpstreamEntry`（越界索引返回 `Maybe.None`）。派发请求时调用 `entry.mark_acquire()`，完成时调用 `entry.mark_release()`。

:::note{title="原生单态化说明"}
在解释器下，标记条目会按预期更新后续的加权选择。目前 `LbPool.new` 内部共享原子计数器的原生 macOS AOT 单态化存在代码生成限制。
:::

## 熔断器（`circuit_breaker`） {#circuit-breaker-circuitbreaker}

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
    3,       // success_threshold（已存储；HalfOpen 当前在 1 次探测成功后即闭合）
);
```

### 故障分类 {#failure-classification}

当且仅当满足以下任一条件时，`CircuitBreakerHandler` 将一次调用视为失败：

- 内层处理器返回 `Result.Err(e)`，且 `e.category().is_retryable()` 为 `true`（`Transient` 或 `Upstream`），或者
- 响应状态码为 `502`、`503` 或 `504`。

客户端 `4xx` 响应**不会**计入熔断器故障，从而防止畸形的客户端请求为其他调用方触发熔断。处于 `Open` 状态时，请求会直接快速失败并返回 `WeftError.Overloaded`，不会触及内层处理器。

## 带预算的重试层（`retry`） {#retry-layer-with-budgets-retry}

```verum
mount core.net.proxy.retry.{RetryLayer, RetryBudget};

let budget = RetryBudget.new(100);  // 每个补充窗口的重试上限
// RetryLayer.new 仅接收 max_attempts；退避与预算为构建器步骤。
let retry = RetryLayer.new(3)
    .with_backoff(25, 1_000)
    .with_budget(budget);
```

- **指数退避**：第 *i* 次尝试（首次重试从 `1` 开始）等待 `2^i * backoff_base_ms`，上限为 `backoff_max_ms`（默认值：基准 `50` ms，上限 `5_000` ms）。
- **重试预算**：`RetryBudget` 使用共享原子计数器（`try_consume` / `refill`），防止集群范围故障引发重试风暴。可调度定期定时器任务调用 `budget.refill()`。若在重试休眠前预算耗尽，该层会立即返回最近一次上游错误（对于 HTTP 503 为 `WeftError.UpstreamIo("upstream 503")`，若无记录则为 `WeftError.Overloaded`）。
- **幂等性**：默认情况下（`NonIdempotentPolicy.Disabled`），仅对幂等 HTTP 方法（`Method.is_idempotent()`）执行重试；`POST` 等非幂等方法仅转发一次。可通过 `.with_idempotency_key_retry()`（检查 `idempotency-key`）或 `.with_idempotency_header(name)` 开启基于幂等键的重试。

## 限流（`rate_limit`） {#rate-limiting-ratelimit}

```verum
public type RateDecision is
      Admit
    | NotNow(Duration);

public type RateLimiter is protocol {
    fn try_admit(&mut self, cost: UInt64, now: Instant) -> RateDecision;
};
```

`core.net.proxy.rate_limit` 提供了三种使用整数微秒算术的单所有者（`&mut self`）限流算法：

| 限流器 | 构造器 | 语义 | 适用场景 |
| --- | --- | --- | --- |
| `TokenBucket` | `TokenBucket.new(capacity, rate_per_s)` | 以 `rate_per_s` 速率补充至 `capacity`；允许最高 `capacity` 的突发流量 | 允许有界突发的公平限流（API 密钥） |
| `LeakyBucket` | `LeakyBucket.new(capacity, rate_per_s)` | 以固定 `rate_per_s` 速率排空排队流量 | 出口整形与出站流量平滑 |
| `SlidingWindow` | `SlidingWindow.new(limit, window_ms)` | 以 O(1) 空间与时间实现的双桶加权滚动估计 | 无突发尖峰的严格按窗口配额 |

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

:::note{title="所有权与并发"}
`TokenBucket`、`LeakyBucket` 与 `SlidingWindow` 均为单所有者 `&mut self` 类型，内部不包含原子操作或锁。在并发任务之间共享同一个限流器时，请将其包装在 `Shared<Mutex<TokenBucket>>` 中，或使用 `core.net.weft.backpressure.RateLimitLayer` 获取无锁原子令牌桶中间件层。
:::

### 按键限流器（`KeyedRateLimiter`） {#keyed-limiters-keyedratelimiter}

`KeyedRateLimiter<K: Hash + Eq, L>` 会在首次准入时为每个键（例如客户端 IP、租户或 API 令牌）惰性创建一个独立的限流器，并通过 [`core.collections.lru.LruCache<K, L>`](/zh/docs/stdlib/collections#caches) 以 O(1) 时间复杂度限制键的基数：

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

| 方法 | 签名 | 行为 |
| --- | --- | --- |
| `new` | `fn(factory: Heap<dyn LimiterFactory<L>>) -> KeyedRateLimiter<K, L>` | 构造具有 `DEFAULT_MAX_KEYS`（`65_536`）容量的按键限流器 |
| `with_max_keys` | `fn(factory: Heap<dyn LimiterFactory<L>>, max_keys: Int) -> KeyedRateLimiter<K, L>` | 构造具有显式 LRU 上限的按键限流器（`max_keys < 1` 会被钳制为 `1`） |
| `from_fn` | `fn(builder: fn() -> L, max_keys: Int) -> KeyedRateLimiter<K, L>` | 直接基于普通构建函数构造按键限流器，无需装箱 `dyn LimiterFactory<L>` |
| `try_admit` | `fn(&mut self, key: K, cost: UInt64, now: Instant) -> RateDecision` *（要求 `K: Hash + Eq + Clone`、`L: RateLimiter`）* | 更新最近使用顺序并通过 `LruCache.get_mut` 委派给现有限流器；对于未见过的键惰性构建新限流器，并在达到 `max_keys` 时逐出最近最少使用的键 |
| `len` / `keys` | `fn(&self) -> Int` | 返回当前保留的活跃键数量 |
| `max_keys` | `fn(&self) -> Int` | 返回配置的 LRU 键容量 |
| `evictions` | `fn(&self) -> UInt64` | 返回因 LRU 容量压力而被逐出的键累计数量 |
| `contains_key` | `fn(&self, key: &K) -> Bool` | 检查键是否存在，且不改变最近使用顺序 |
| `remove` | `fn(&mut self, key: &K) -> Bool` | 立即移除 `key`；若原本存在则返回 `true` |
| `clear` | `fn(&mut self)` | 丢弃所有被追踪的键并重置 LRU 顺序，同时保留 `evictions()` 计数 |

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

与独立限流器一样，`KeyedRateLimiter` 也是单所有者 `&mut self` 类型；在并发任务之间共享时请将其包装在 `Shared<Mutex<KeyedRateLimiter<K, L>>>` 中。

## 在 Weft 管道中的组合 {#composition-in-a-weft-pipeline}

`ServiceBuilder.layer` **按引用**（`&L`）接收每个层，并由内向外包裹处理器：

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

组合各层时的关键架构边界：

- **限流层 vs 限流协议**：`core.net.weft.backpressure.RateLimitLayer`（`RateLimitLayer.new(rate_per_sec, burst)`）是原子化的 Weft `Layer`；`core.net.proxy.rate_limit.RateLimiter` 是由 `TokenBucket`、`LeakyBucket` 与 `SlidingWindow` 实现的独立 `&mut self` 协议。
- **`ServiceBuilder.layer` 借用 `&L`**：请先将每个层绑定到变量，再将 `&layer` 传入 `.layer(&layer)`。
- **`UpstreamPool` 不是层**：请将 `UpstreamPool` 持有在最内层的 `Handler` 实现中；中间件层包裹的是处理器，而非连接池。

## 并发与开销特征 {#concurrency-cost-profile}

| 组件 | 同步模型 | 热路径开销 |
| --- | --- | --- |
| `TokenBucket` / `LeakyBucket` / `SlidingWindow` | 单所有者 `&mut self`（无原子操作） | 整数算术 + 调用方提供的 `Instant` |
| `KeyedRateLimiter.try_admit` | 单所有者 `&mut self`（共享时包装在 `Shared<Mutex<...>>` 中） | 平均 O(1) 的 `LruCache.get_mut` 访问 + 容量溢出时的 O(1) LRU 逐出 |
| `RateLimitLayer`（`weft.backpressure`） | 无锁原子 CAS 循环（`AcqRel` / `Acquire`） | 亚令牌级原子补充 + CAS 扣减 |
| `CircuitBreakerLayer` | 共享原子操作（`Acquire` / `Release` / `AcqRel`） | `Closed` 状态下读取 `SystemTime.now()` + 一次原子状态读取 |
| `RetryBudget.try_consume` | 共享 `AtomicInt`（`AcqRel` fetch-sub，下溢时恢复） | 每次重试尝试一次原子 RMW |
| `UpstreamPool.acquire`（命中） | `Mutex<IdlePool>` + 栈弹出 | 加锁/解锁 + 单调存活时间检查 |
| `UpstreamPool.acquire`（未命中） | 拨号在互斥锁外执行 | 受限于操作系统 TCP 连接耗时 |
| `LbPool.pick`（`WeightedLeastConn`） | 每条目 `AtomicInt`（`Acquire`） | O(upstreams) 线性扫描 |

## 已知限制 {#deferred}

| 特性 | 当前状态 |
| --- | --- |
| Maglev / 一致性哈希与二选一幂次法则（power-of-two-choices） | 未实现 |
| 单上游连接上的 HTTP/2 多路复用 | 未实现 —— `UpstreamPool` 每次借出一条 TCP 流 |
| `UpstreamPool` 内部 TLS 升级 | 仅明文 TCP；请使用 `core.net.tls.TlsStream` 包装借出的流 |
| KTLS / `io_uring` 零拷贝 splice 交接 | 未实现 |
| 基于观察者的被动健康检查 | 数据配置已存在（`HealthCheck.Passive`）；实时流量观察者接入尚不完整 |

## 状态 {#status}

| 子模块 | 状态 | 一致性测试套件 |
| --- | --- | --- |
| `core.net.proxy`（伞状模块） | **partial** | [core-tests/net/proxy](https://github.com/verum-lang/verum/tree/main/core-tests/net/proxy) |
| `core.net.proxy.upstream_pool` | **partial** | [core-tests/net/proxy/upstream_pool](https://github.com/verum-lang/verum/tree/main/core-tests/net/proxy/upstream_pool) |
| `core.net.proxy.loadbalancer` | **partial** | [core-tests/net/proxy/loadbalancer](https://github.com/verum-lang/verum/tree/main/core-tests/net/proxy/loadbalancer) |
| `core.net.proxy.rate_limit` | **partial** | [core-tests/net/proxy/rate_limit](https://github.com/verum-lang/verum/tree/main/core-tests/net/proxy/rate_limit)（回归套件已通过；`KeyedRateLimiter.from_fn` 单元测试仍受阻于泛型 `Hash` 推导） |
| `core.net.proxy.circuit_breaker` | **partial** | [core-tests/net/proxy/circuit_breaker](https://github.com/verum-lang/verum/tree/main/core-tests/net/proxy/circuit_breaker) |
| `core.net.proxy.health_check` | **partial** | [core-tests/net/proxy/health_check](https://github.com/verum-lang/verum/tree/main/core-tests/net/proxy/health_check) |
| `core.net.proxy.retry` | **partial** | [core-tests/net/proxy/retry](https://github.com/verum-lang/verum/tree/main/core-tests/net/proxy/retry) |

## 另请参阅 {#see-also}

- [`core.net.weft`](/zh/docs/stdlib/net/weft/overview) —— 类型化 HTTP 服务端与中间件框架。
- [`core.net.weft.backpressure`](/zh/docs/stdlib/net/weft/backpressure) —— `ConcurrencyLimitLayer`、原子 `RateLimitLayer`、`LoadShedLayer`、`CoDelLayer` 与 `WfqLayer`。
- [`core.net`](/zh/docs/stdlib/net) —— TCP、UDP、DNS、TLS 1.3 与 HTTP 基础层。
- [`core.metrics`](/zh/docs/stdlib/metrics) —— 用于代理遥测的计数器、仪表盘与直方图。
