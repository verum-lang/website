---
sidebar_position: 12
title: "確定性模擬測試"
description: "用於 Weft 伺服器的種子化時鐘、確定性偽亂數產生器、可注入錯誤的網路事件串流、確定性任務排程器與不變量檢查器。"
status: unverified
status_detail: "TestClock、SeededRng、SimNetworkConfig、NetworkEventStream、TaskSchedule、SimConfig 與 WeftSimulator 皆已實作於 core.net.weft.dst；INVENTORY.md 中尚無專用的逐子模組一致性列。"
locale: "zh-tw"
canonicalId: "stdlib/net/weft/dst"
canonicalSha256: "adbeb79b3d3f1f5c"
slug: "/zh-tw/docs/stdlib/net/weft/dst"
---

# `core.net.weft.dst` {#core-net-weft-dst}

`core.net.weft.dst` 提供確定性模擬測試（Deterministic Simulation Testing，簡稱 DST）建構模組，使協定與伺服器邏輯能在可重現的時間、隨機性、錯誤注入與任務交錯下進行測試。

## 快速入門 {#quick-start}

推進已設定種子的 `TestClock`，並驗證兩個具有相同種子的 `SeededRng` 實例會產生相同的抽取結果：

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

## 為什麼需要 DST {#why-dst}

單元測試涵蓋預期情境，而種子化模擬則負責探索罕見的執行交錯：

- 在同時發生多個子任務失敗下的監督者（supervisor）重啟順序。
- 取消寬限期屆滿與停滯下游對端之間的交互作用。
- 在高請求抵達率與緩慢上游下的背壓飽和。
- 連線池驅逐與閒置逾時及對端重設之間的競爭條件。

`core.net.weft.dst` 將四個非確定性來源替換為種子化原語：

1. **時間** — `TestClock` 以奈秒為單位確定性地推進。
2. **隨機性** — `SeededRng` 產生可重現的整數與擲幣序列。
3. **網路錯誤** — `SimNetworkConfig` + `NetworkEventStream` 產生可重現的封包遺失、重排序、分區（`until_ms: 500`）與抖動延遲事件（`NetworkEvent` 上亦定義了 `NoEvent`、`LatencySpike` 與 `PeerReset` 變體，供自訂測試框架使用）。
4. **排程** — `TaskSchedule`（`RoundRobinSchedule`、`RandomSchedule`）控制可執行任務的輪詢順序。

## `TestClock` {#testclock}

```verum
// 實作 `Clone`。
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
// 實作 `Clone`。
public type SeededRng is { /* 不透明 */ };

implement SeededRng {
    public fn new(seed: UInt64) -> SeededRng;
    public fn next_u64(&self) -> UInt64;
    public fn next_u32(&self) -> UInt32;
    public fn next_bounded(&self, bound: Int) -> Int;
    public fn flip(&self) -> Bool;
}
```

單一種子在跨次執行與跨平台上都會產生完全相同的序列。

## `NetworkEvent`、`SimNetworkConfig` 與 `NetworkEventStream` {#networkevent-simnetworkconfig-and-networkeventstream}

```verum
public type NetworkEvent is
    | NoEvent
    | LatencyDelay(Duration)
    | PacketLoss
    | Reorder
    | LatencySpike(Duration)
    | PeerPartition { until_ms: Int } // `until_ms` 在 `core.net.weft.dst` 之外為私有
    | PeerReset;

// 千分比整數（每 1000 份）可避免跨平台的浮點數漂移。
// 所有欄位皆為私有；請透過建構器建構與設定。實作 `Clone`。
public type SimNetworkConfig is {
    packet_loss_permille: Int,
    mean_latency_us:      Int,
    reorder_permille:     Int,
    partition_permille:   Int,
};

implement SimNetworkConfig {
    public fn default() -> SimNetworkConfig;   // 100 us 延遲，0 遺失／重排序／分區
    public fn chaos() -> SimNetworkConfig;     // 0.5% 遺失、1 ms 延遲、1% 重排序、0.1% 分區
    public fn with_packet_loss_permille(self, permille: Int) -> SimNetworkConfig;
    public fn with_mean_latency_us(self, us: Int) -> SimNetworkConfig;
    public fn with_reorder_permille(self, permille: Int) -> SimNetworkConfig;
    public fn with_partition_permille(self, permille: Int) -> SimNetworkConfig;
}

// 欄位皆為私有；請透過 `NetworkEventStream.new(...)` 建構。
public type NetworkEventStream is {
    config: SimNetworkConfig,
    rng:    SeededRng,
};

implement NetworkEventStream {
    public fn new(rng: SeededRng, config: SimNetworkConfig) -> NetworkEventStream;
    public fn next_event(&self) -> NetworkEvent;
}
```

請注意，Weft 的 `SimNetworkConfig` 與 `core.net.quic.transport.SimNetwork`（記憶體內 QUIC UDP 資料報模擬器）不同。

## 確定性排程器（`TaskSchedule`） {#deterministic-schedulers-taskschedule}

```verum
public type TaskSchedule is protocol {
    fn pick_next(&self, n_ready: Int) -> Int;
};

// 兩種型別皆實作 `TaskSchedule`；欄位皆為私有。
public type RoundRobinSchedule is { /* ... */ };
public type RandomSchedule is { rng: SeededRng };

implement RoundRobinSchedule {
    public fn new() -> RoundRobinSchedule;
}

implement RandomSchedule {
    public fn new(rng: SeededRng) -> RandomSchedule;
}
```

## `SimConfig` 與 `WeftSimulator` {#simconfig-and-weftsimulator}

```verum
// 欄位皆為私有；請將 `SimConfig` 傳入 `WeftSimulator.new(...)`，並透過
// `sim.clock()` 與 `sim.rng()` 讀取複製後的控制代碼。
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

`SimConfig` 私有地持有 `clock`、`rng` 與 `network`（沒有 `scheduler` 欄位；請另外具現化 `RoundRobinSchedule` 或 `RandomSchedule`）。`WeftSimulator` 由呼叫端驅動：透過 `advance(by)` 推進虛擬時間、透過傳入 `check(|| ...)` 的無參數閉包記錄不變量，並在最後斷言 `sim.invariants_ok()`。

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

## 標準性質名稱 {#standard-property-names}

`core.net.weft.dst` 匯出用於測試報告的規範性質識別字：

```verum
public const PROPERTY_NO_TASK_LEAK: Text = "no_task_leak";
public const PROPERTY_NO_MESSAGE_LOSS: Text = "no_message_loss";
public const PROPERTY_GRACEFUL_SHUTDOWN_ZERO_DROP: Text = "graceful_shutdown_zero_drop";
public const PROPERTY_SUPERVISOR_EVENTUALLY_RECOVERS: Text = "supervisor_eventually_recovers";
public const PROPERTY_BACKPRESSURE_NEVER_OOM: Text = "backpressure_never_OOM";
public const PROPERTY_CANCEL_REACHES_ALL_CHILDREN: Text =
    "cancel_signal_reaches_all_children_within_grace";
```

## DST 與即時混沌工程比較 {#dst-vs-live-chaos-engineering}

| 面向 | 即時混沌測試 | 確定性模擬（`dst`） |
| --- | --- | --- |
| 時鐘速度 | 真實系統時鐘 | 虛擬 `TestClock`（快數個數量級） |
| 可重現性 | 非確定性 | 透過單一 `UInt64` 種子逐位元重播 |
| 資源足跡 | 多節點叢集 | 單一程序 |
| 主要價值 | 維運與基礎設施驗證 | 協定、並行與狀態機不變量 |

## 已知限制 {#known-limitations}

- `core.net.weft.dst` 尚未實作自動反例縮減（counterexample shrinking）與分散式種子執行器調度；呼叫端需直接驅動模擬迴圈並記錄失敗的種子。

## 延伸閱讀 {#see-also}

- [Service / Layer / ServiceBuilder](./service)
- [Listener](./listener)
- [背壓與負載卸載](./backpressure)
