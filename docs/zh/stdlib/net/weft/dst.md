---
sidebar_position: 12
title: "确定性仿真测试"
description: "TigerBeetle 级别的质量工程。带种子的时钟、随机数生成器、支持混沌注入的仿真网络，以及基于单个种子的逐比特精确回放。捕获单元测试无法发现的逻辑缺陷。"
locale: "zh"
canonicalId: "stdlib/net/weft/dst"
canonicalSha256: "d36f386a5196275c"
slug: "/zh/docs/stdlib/net/weft/dst"
---

# `core.net.weft.dst` {#core-net-weft-dst}

确定性仿真测试（DST，Deterministic Simulation Testing）是支撑 TigerBeetle 1000 核 VOPR 每日运行 2 个仿真千年、FoundationDB 接近零客户逃逸缺陷，以及 Antithesis 商业确定性虚拟机监控程序背后常被低估的质量工程机制。

对于像 Weft 这样通过构造即可验证（verifiable-by-construction）的框架，SMT 负责捕获实现中的缺陷，而 DST 则负责捕获规范本身中的逻辑缺陷。

源码：`core/net/weft/dst.vr`。

## 为什么需要 DST？ {#why-dst}

单元测试只能证明实现在测试作者想到编写的用例上符合规范。它们会遗漏：

- 监督树中的竞态条件（在并发失败下，`OneForAll` 以“错误”的顺序重启子任务）。
- 在混沌延迟下取消宽限期耗尽时发生的任务泄漏。
- 当上游极慢且到达速率极高时，背压路径中的 OOM。
- 在同时超时和关闭时连接池复用的不一致性。

DST 用带种子的替代品取代了三种非确定性来源：

1. **时间** —— `TestClock` 返回仿真时间，而非墙钟时间。
2. **随机性** —— `SeededRng` 为每个随机消费者提供输入（负载均衡抖动、退避、子协议选择、HPACK 决策）。
3. **网络** —— `SimNetwork` 将 `TcpStream` 替换为仿真管道，并带有延迟、丢包、乱序、分区等注入旋钮。

再加上一个 `TaskSchedule`，强制每次 poll / yield 事件顺序匹配带种子的交错序列 —— 两个相同的种子能够逐比特复现完全相同的执行过程。

## `TestClock` —— 带种子的时间 {#testclock-seeded-time}

```verum
public type TestClock is { /* 不透明 */ };

implement TestClock {
    public fn seeded(seed: UInt64) -> TestClock;
    public fn advance(&self, by: Duration);
    public fn now_ns(&self) -> Int;
}
```

在 DST 测试内部，每次调用 `Instant.now()` 都会返回仿真时间。`TestClock.advance` 推进仿真时间，并触发所有截止时间落在该推进窗口内的定时器。

```verum
let clk = TestClock.seeded(0x1234abcd);
clk.advance(Duration.from_millis(250));
assert(clk.now_ns() == 250_000_000);
```

## `SeededRng` —— 确定性随机性 {#seededrng-deterministic-randomness}

```verum
public type SeededRng is { /* 不透明 */ };

implement SeededRng {
    public fn new(seed: UInt64) -> SeededRng;
    public fn next_u64(&self) -> UInt64;
    public fn next_u32(&self) -> UInt32;
    public fn next_bounded(&self, max: Int) -> Int;
    public fn flip(&self) -> Bool;
}
```

可复现性保证：相同的种子在不同运行、构建和平台之间产生完全相同的字节流。仿真器使用单个 RNG 实例并将其串联传递到每一个消费者，因此随机数消耗的顺序本身也是确定性调度的一部分。

## `NetworkEvent` —— 混沌原语 {#networkevent-chaos-primitives}

```verum
// 一个事件代表发生在“单次”操作上的事情，而非附带概率的规则 ——
// 概率保存在 SimNetworkConfig 中，且事件流已经完成了掷骰。
public type NetworkEvent is
    | NoEvent
    | LatencyDelay(Duration)
    | PacketLoss                      // 丢弃本次发送或接收
    | Reorder                         // 与下一个待处理操作交换顺序
    | LatencySpike(Duration)          // 单次长延迟尖刺
    | PeerPartition { until_ms: Int } // 与对端完全网络分区
    | PeerReset;                      // 强制来自对端的 RST
```

`PacketLoss` 和 `Reorder` 不携带任何载荷：当事件对象存在时，此次操作的命运已经注定。`PeerPartition` 将对端隔离直至某个截止时间，而不是拆分一组具名端点 —— 仿真器仅对单条连接建模，因此不存在 `side_a` / `side_b` 列表。

网络事件以流式方式输入仿真器。仿真器确定性地按顺序将其应用于可用字节。

```verum
// 使用千分比整数，而非 Float 比率：接受种子的确定性仿真器
// 不得通过比较浮点数来决定是否丢包。
public type SimNetworkConfig is {
    packet_loss_permille: Int,
    mean_latency_us:      Int,
    reorder_permille:     Int,
    partition_permille:   Int,
};

implement SimNetworkConfig {
    public fn default() -> SimNetworkConfig;    // 安静模式：100 us，无丢包
    public fn chaos() -> SimNetworkConfig {
        SimNetworkConfig {
            packet_loss_permille: 5,      // 0.5%
            mean_latency_us: 1_000,       // 1 ms
            reorder_permille: 10,         // 1%
            partition_permille: 1,        // 0.1%
        }
    }
    public fn with_packet_loss_permille(self, permille: Int) -> SimNetworkConfig;
}

public type NetworkEventStream is { /* 不透明 */ };

implement NetworkEventStream {
    public fn new(rng: SeededRng, config: SimNetworkConfig) -> NetworkEventStream;
    public fn next_event(&self) -> NetworkEvent;
}
```

## 调度器 {#schedulers}

`TaskSchedule` 定义哪个任务获得下一个 `poll` 时间槽：

```verum
public type TaskSchedule is protocol {
    fn pick_next(&self, ready_count: Int) -> Int;
};

public type RoundRobinSchedule is { /* ... */ };
public type RandomSchedule is { rng: SeededRng };

implement RoundRobinSchedule {
    public fn new() -> RoundRobinSchedule;
    public fn pick_next(&self, ready_count: Int) -> Int;
}

implement RandomSchedule {
    public fn new(rng: SeededRng) -> RandomSchedule;
    public fn pick_next(&self, ready_count: Int) -> Int;
}
```

测试可以选择调度策略（轮询用于公平性，随机用于混沌），并配合种子来驱动整个交错过程。

## `WeftSimulator` —— 入口点 {#weftsimulator-the-entry-point}

```verum
// 没有 `scheduler` 字段 —— 确定性来自带种子的时钟和 RNG，
// 也不存在需要传入的 TaskSchedule。
public type SimConfig is {
    clock:   TestClock,
    rng:     SeededRng,
    network: SimNetworkConfig,
};

implement SimConfig {
    public fn from_seed(seed: UInt64) -> SimConfig;        // 安静网络
    public fn chaos_from_seed(seed: UInt64) -> SimConfig;  // 混沌网络
}

public type WeftSimulator is { /* 不透明 */ };

implement WeftSimulator {
    public fn new(cfg: SimConfig) -> WeftSimulator;
    public fn run<App>(app: App);                        // 在仿真器中运行用户应用
    public fn advance(&self, by: Duration);              // 步进仿真
    public fn check<F>(&self, predicate: F);             // 记录待检查的属性
    public fn invariants_ok(&self) -> Bool;              // 所有检查全程成立
    public fn assert_invariant<F>(&self, predicate: F);  // 单次断言
}
```

## 属性测试模式 {#property-test-pattern}

```verum
@test(dst, seed = 0x1234abcd, iterations = 1_000_000)
async fn property_no_connection_leak(
    events: Gen<List<NetworkEvent>>,
    schedule: Gen<TaskSchedule>,
) {
    // `SimConfig` 恰好有三个字段 —— clock、rng、network ——
    // 单个种子同时驱动三者，这正是运行可回放的原因：
    let sim = WeftSimulator.new(SimConfig.from_seed(seed));
    // ...或使用 `SimConfig.chaos_from_seed(seed)` 启用丢包 + 延迟 +
    // 乱序 + 分区预设。若要手动调参：
    //
    //   SimConfig {
    //       clock:   TestClock.seeded(seed),
    //       rng:     SeededRng.new(seed),
    //       network: SimNetworkConfig.default()
    //                    .with_packet_loss_permille(5)
    //                    .with_mean_latency_us(800)
    //                    .with_reorder_permille(2)
    //                    .with_partition_permille(1),
    //   }
    // 不存在 `run` 也不存在 `assert_invariant`。由调用方负责驱动：
    // `advance(by: Duration)` 推进带种子的时钟并递增 tick 计数器，
    // `check` 记录违反情况而不会立即中止。
    //
    // `check<F: fn() -> Bool>(&self, invariant: F)` 接收一个零参闭包 ——
    // 它不会获传仿真器实例，因此谓词会捕获其所需的任何状态。
    for _ in range(0, 10_000) {
        step_my_server_app(&sim);
        sim.check(|| my_app_connections_all_properly_closed());
    }

    // `check` 仅作记录；在末尾查询结果，并报告 tick 计数，
    // 以便失败的种子可以精确回放到对应步。
    assert(sim.invariants_ok(), &f"invariant broke after {sim.ticks()} ticks");
}
```

仿真器配置使用以下类型与方法：

* `network` 字段接收 **`SimNetworkConfig`**，而非 `SimNetwork`。`SimNetwork` 是位于另一子系统（`core/net/quic/transport/abstraction.vr`，QUIC 数据报仿真器）中的不同类型，且没有 `with_events`。Weft DST 的控制旋钮是 `SimNetworkConfig`，带有 `default()` / `chaos()` 预设及逐维度构建器；
* `SimConfig` **没有 `scheduler` 字段**。调度策略是一个独立对象 —— `RoundRobinSchedule.new()` 或 `RandomSchedule.new(rng)` —— 生成的 `TaskSchedule` 传递给运行过程，而非配置对象。

每次迭代：

1. 生成一个新鲜种子。
2. 从该种子生成事件列表与调度。
3. 在仿真器内部启动用户的服务端应用。
4. 驱动仿真直至完成（队列排空、无待触发定时器、所有派生任务完成）。
5. 评估不变量。失败时转储种子以便回放。

## 属性目录 {#property-catalogue}

DST 模块按符号名称预注册了框架的规范性属性，以便 CI 集群聚合失败率：

```verum
public const PROPERTY_NO_TASK_LEAK: Text = "no_task_leak";
public const PROPERTY_NO_MESSAGE_LOSS: Text = "no_message_loss";
public const PROPERTY_GRACEFUL_SHUTDOWN_ZERO_DROP: Text =
    "graceful_shutdown_zero_drop";
public const PROPERTY_SUPERVISOR_EVENTUALLY_RECOVERS: Text =
    "supervisor_eventually_recovers";
public const PROPERTY_BACKPRESSURE_NEVER_OOM: Text =
    "backpressure_never_OOM";
public const PROPERTY_CANCEL_REACHES_ALL_CHILDREN: Text =
    "cancel_signal_reaches_all_children_within_grace";
```

通过在此处添加新不变量即可将其加入目录 —— 这就是“注册”步骤。

## 从种子回放 {#replay-from-seed}

当某条属性失败时，仿真器会转储：

- 种子，
- 调度轨迹，
- 网络事件流，
- 最终状态快照。

使用同一种子进行第二次调用即可逐比特复现该失败。仿真器包含一个缩减（shrinking）阶段，能在保持属性违反的前提下确定性地最小化事件列表。

## CI 规模目标 {#ci-scale-targets}

计划的执行节奏：

| 流水线 | 迭代次数 | 墙钟耗时 | 频率 |
|---|---|---|---|
| Per-PR | 每条属性 1,000 个唯一种子 | ~10 分钟 | 每次 PR |
| Nightly | 每条属性 1,000,000 个种子 | 64 核集群约 6 小时 | 每日夜间 |
| Continuous | 无上限，分布在 1000 核集群上 | 24/7 后台运行 | 常驻运行 |

反例会被提交到回归测试语料库，以便后续构建优先重新运行易触发失败的种子。

## 与混沌工程的区别 {#differences-from-chaos-engineering}

| 维度 | 真实混沌工程（例如 Jepsen） | DST |
|---|---|---|
| 速度 | 真实墙钟时间 | 快 1000 倍（无真实 I/O） |
| 确定性 | 非确定性，难以回放 | 逐比特精确回放 |
| 资源成本 | 节点集群 | 单进程 |
| 范围 | 分布式系统级别 | 单进程正确性 |
| 最适用于 | 运维行为、真实网络延迟 | 逻辑不变量、竞态条件 |

两者皆有价值。DST 处于更上游的位置 —— 它能在任何混沌测试耗费资源之前捕获单元测试遗漏的问题。

## 状态 {#status}

- **实现**：仿真器原语已完成（TestClock、SeededRng、SimNetworkConfig、TaskSchedule、WeftSimulator）。
- **一致性**：`dst_basic` 测试已通过。
- **阶段**：第 6 阶段的原语部分已关闭；1000 核 CI 集群是第 7 阶段的部署目标。
- **下一步**：按属性自动整理回归语料库；用于反例最小化的缩减（shrinking）阶段。

## 相关文档 {#related-documentation}

- [Service / Layer / ServiceBuilder](./service)
- [监听器](./listener)
- [背压](./backpressure)
