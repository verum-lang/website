---
sidebar_position: 12
title: "确定性仿真测试"
description: "为 Weft 服务端提供带种子的时钟、确定性伪随机数生成器、支持故障注入的网络事件流、确定性任务调度器以及不变量检查器。"
status: unverified
status_detail: "TestClock、SeededRng、SimNetworkConfig、NetworkEventStream、TaskSchedule、SimConfig 与 WeftSimulator 已在 core.net.weft.dst 中实现；INVENTORY.md 中尚无单独的逐子模块一致性状态行。"
locale: "zh"
canonicalId: "stdlib/net/weft/dst"
canonicalSha256: "adbeb79b3d3f1f5c"
slug: "/zh/docs/stdlib/net/weft/dst"
---

# `core.net.weft.dst` {#core-net-weft-dst}

`core.net.weft.dst` 提供确定性仿真测试（DST，Deterministic Simulation Testing）构建块，使协议与服务端逻辑能够在可复现的时间、随机性、故障注入以及任务交错调度下接受验证。

## 快速开始 {#quick-start}

推进一个带种子的 `TestClock`，并验证具有相同种子的两个 `SeededRng` 实例会生成完全相同的随机数：

```verum
mount core.net.weft.dst.{SeededRng, TestClock};
mount core.time.duration.{Duration};

fn main() {
    let clk = TestClock.seeded(0x1234abcd_u64);
    clk.advance(Duration.from_millis(250));
    assert_eq(clk.now_ns(), 250_000_000);

    let r1 = SeededRng.new(42_u64);
    let r2 = SeededRng.new(42_u64);
    let a = r1.next_u64();
    let b = r2.next_u64();
    assert_eq(a, b);
    print(f"weft dst ok: now_ns={clk.now_ns()}, draw={a}\n");
}
```

## 为什么需要 DST {#why-dst}

单元测试覆盖的是预期场景，而带种子的仿真则能探索罕见的执行交错：

- 并发子任务失败下的监督器重启顺序。
- 取消宽限期到期与停滞的下游对端之间的交互。
- 高到达速率与慢上游情况下的背压饱和。
- 连接池驱逐与空闲超时及对端重置之间的竞态。

`core.net.weft.dst` 用带种子的原语替代了四种非确定性来源：

1. **时间** —— `TestClock` 以纳秒为单位确定性地推进。
2. **随机性** —— `SeededRng` 生成可复现的整数与抛硬币（coin-flip）序列。
3. **网络故障** —— `SimNetworkConfig` + `NetworkEventStream` 产生可复现的丢包、乱序、分区（`until_ms: 500`）与抖动延迟事件（`NetworkEvent` 上还定义了 `NoEvent`、`LatencySpike` 与 `PeerReset` 变体以供自定义测试工具使用）。
4. **调度** —— `TaskSchedule`（`RoundRobinSchedule`、`RandomSchedule`）控制可运行任务的轮询顺序。

## `TestClock` {#testclock}

```verum
// 实现 `Clone`。
public type TestClock is { /* 不透明 */ };

implement TestClock {
    public fn seeded(seed: UInt64) -> TestClock;
    public fn advance(&self, delta: Duration);
    public fn now_ns(&self) -> Int;
    public fn as_instant(&self) -> Instant;
}
```

```verum
mount core.net.weft.dst.{TestClock};
mount core.time.duration.{Duration};

fn advance_clock() {
    let clk = TestClock.seeded(0x1234abcd_u64);
    clk.advance(Duration.from_millis(250));
    assert_eq(clk.now_ns(), 250_000_000);
}
```

## `SeededRng` {#seededrng}

```verum
// 实现 `Clone`。
public type SeededRng is { /* 不透明 */ };

implement SeededRng {
    public fn new(seed: UInt64) -> SeededRng;
    public fn next_u64(&self) -> UInt64;
    public fn next_u32(&self) -> UInt32;
    public fn next_bounded(&self, bound: Int) -> Int;
    public fn flip(&self) -> Bool;
}
```

同一个种子在不同运行与不同平台上均产生完全相同的序列。

## `NetworkEvent`、`SimNetworkConfig` 与 `NetworkEventStream` {#networkevent-simnetworkconfig-and-networkeventstream}

```verum
public type NetworkEvent is
    | NoEvent
    | LatencyDelay(Duration)
    | PacketLoss
    | Reorder
    | LatencySpike(Duration)
    | PeerPartition { until_ms: Int } // `until_ms` 在 `core.net.weft.dst` 之外为私有
    | PeerReset;

// 千分比整数（每千份的份数）用于避免跨平台浮点漂移。
// 所有字段均为私有；请通过构建器构造和配置。实现 `Clone`。
public type SimNetworkConfig is {
    packet_loss_permille: Int,
    mean_latency_us:      Int,
    reorder_permille:     Int,
    partition_permille:   Int,
};

implement SimNetworkConfig {
    public fn default() -> SimNetworkConfig;   // 100 us 延迟，0 丢包/乱序/分区
    public fn chaos() -> SimNetworkConfig;     // 0.5% 丢包，1 ms 延迟，1% 乱序，0.1% 分区
    public fn with_packet_loss_permille(self, permille: Int) -> SimNetworkConfig;
    public fn with_mean_latency_us(self, us: Int) -> SimNetworkConfig;
    public fn with_reorder_permille(self, permille: Int) -> SimNetworkConfig;
    public fn with_partition_permille(self, permille: Int) -> SimNetworkConfig;
}

// 字段均为私有；请通过 `NetworkEventStream.new(...)` 构造。
public type NetworkEventStream is {
    config: SimNetworkConfig,
    rng:    SeededRng,
};

implement NetworkEventStream {
    public fn new(rng: SeededRng, config: SimNetworkConfig) -> NetworkEventStream;
    public fn next_event(&self) -> NetworkEvent;
}
```

注意，Weft 的 `SimNetworkConfig` 不同于 `core.net.quic.transport.SimNetwork`（内存中的 QUIC UDP 数据报模拟器）。

## 确定性调度器（`TaskSchedule`） {#deterministic-schedulers-taskschedule}

```verum
public type TaskSchedule is protocol {
    fn pick_next(&self, n_ready: Int) -> Int;
};

// 两种类型均实现 `TaskSchedule`；字段均为私有。
public type RoundRobinSchedule is { /* ... */ };
public type RandomSchedule is { rng: SeededRng };

implement RoundRobinSchedule {
    public fn new() -> RoundRobinSchedule;
}

implement RandomSchedule {
    public fn new(rng: SeededRng) -> RandomSchedule;
}
```

## `SimConfig` 与 `WeftSimulator` {#simconfig-and-weftsimulator}

```verum
// 字段均为私有；将 `SimConfig` 传入 `WeftSimulator.new(...)`，并通过 `sim.clock()` 与 `sim.rng()` 读取克隆后的句柄。
public type SimConfig is {
    clock:   TestClock,
    rng:     SeededRng,
    network: SimNetworkConfig,
};

implement SimConfig {
    public fn from_seed(seed: UInt64) -> SimConfig;
    public fn chaos_from_seed(seed: UInt64) -> SimConfig;
}

public type WeftSimulator is { /* 不透明 */ };

implement WeftSimulator {
    public fn new(config: SimConfig) -> WeftSimulator;
    public fn clock(&self) -> TestClock;
    public fn rng(&self) -> SeededRng;
    public fn advance(&self, by: Duration);
    public fn check<F: fn() -> Bool>(&self, invariant: F);
    public fn invariants_ok(&self) -> Bool;
    public fn ticks(&self) -> Int;
}
```

`SimConfig` 私有地持有 `clock`、`rng` 和 `network`（没有 `scheduler` 字段；请单独实例化 `RoundRobinSchedule` 或 `RandomSchedule`）。`WeftSimulator` 由调用方驱动：通过 `advance(by)` 推进虚拟时间，通过向 `check(|| ...)` 传入零元闭包记录不变量，并在末尾断言 `sim.invariants_ok()`。

```verum
mount core.net.weft.dst.{
    SimConfig, SimNetworkConfig, WeftSimulator, NetworkEventStream, RandomSchedule,
};
mount core.time.duration.{Duration};

fn run_simulation_seed(seed: UInt64) {
    let cfg = SimConfig.chaos_from_seed(seed);
    let sim = WeftSimulator.new(cfg);
    let events = NetworkEventStream.new(sim.rng(), SimNetworkConfig.chaos());
    let _sched = RandomSchedule.new(sim.rng());

    let mut step = 0;
    while step < 1_000 {
        let _ev = events.next_event();
        sim.advance(Duration.from_millis(1));
        sim.check(|| true);
        step = step + 1;
    }

    assert(sim.invariants_ok(), &f"invariant violated after {sim.ticks()} ticks (seed={seed})");
}
```

## 标准属性名称 {#standard-property-names}

`core.net.weft.dst` 导出了用于测试报告的规范属性标识符：

```verum
public const PROPERTY_NO_TASK_LEAK: Text = "no_task_leak";
public const PROPERTY_NO_MESSAGE_LOSS: Text = "no_message_loss";
public const PROPERTY_GRACEFUL_SHUTDOWN_ZERO_DROP: Text = "graceful_shutdown_zero_drop";
public const PROPERTY_SUPERVISOR_EVENTUALLY_RECOVERS: Text = "supervisor_eventually_recovers";
public const PROPERTY_BACKPRESSURE_NEVER_OOM: Text = "backpressure_never_OOM";
public const PROPERTY_CANCEL_REACHES_ALL_CHILDREN: Text =
    "cancel_signal_reaches_all_children_within_grace";
```

## DST 与线上混沌工程对比 {#dst-vs-live-chaos-engineering}

| 维度 | 线上混沌测试 | 确定性仿真（`dst`） |
| --- | --- | --- |
| 时钟速度 | 真实挂钟时间 | 虚拟 `TestClock`（快数个数量级） |
| 可复现性 | 非确定性 | 由单个 `UInt64` 种子逐比特精确回放 |
| 资源占用 | 多节点集群 | 单进程 |
| 核心价值 | 运维与基础设施验证 | 协议、并发与状态机不变量验证 |

## 已知限制 {#known-limitations}

- `core.net.weft.dst` 尚未实现自动反例缩减（shrinking）与分布式种子运行器编排；由调用方直接驱动仿真循环并记录失败种子。

## 另请参阅 {#see-also}

- [Service / Layer / ServiceBuilder](./service)
- [监听器（Listener）](./listener)
- [背压与过载丢弃](./backpressure)
