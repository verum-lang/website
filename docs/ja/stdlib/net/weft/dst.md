---
sidebar_position: 12
title: "決定論的シミュレーションテスト"
description: "Weft サーバー向けのシード付きクロック、決定論的 PRNG、フォールト注入型ネットワークイベントストリーム、決定論的タスクスケジューラ、および不変条件チェッカ。"
status: unverified
status_detail: "TestClock、SeededRng、SimNetworkConfig、NetworkEventStream、TaskSchedule、SimConfig、および WeftSimulator は core.net.weft.dst に実装されていますが、INVENTORY.md に専用のサブモジュール別適合性行はまだ存在しません。"
locale: "ja"
canonicalId: "stdlib/net/weft/dst"
canonicalSha256: "29491d4bb54a1307"
slug: "/ja/docs/stdlib/net/weft/dst"
---

# `core.net.weft.dst` {#core-net-weft-dst}

`core.net.weft.dst` は決定論的シミュレーションテスト（Deterministic Simulation Testing、DST）の構成要素を提供し、再現可能な時間、乱数、フォールト注入、およびタスクインターリービングの下でプロトコルおよびサーバーロジックを実行・検証できるようにします。

## クイックスタート {#quick-start}

シード付き `TestClock` を進め、同じシードを持つ 2 つの `SeededRng` インスタンスが同一の乱数を生成することを検証します：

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

## なぜ DST なのか {#why-dst}

単体テストは想定されたシナリオをカバーする一方、シード付きシミュレーションはまれなインターリービングを探索します。

- 複数の子タスクが同時に失敗したときのスーパーバイザ再起動順序。
- 停止した下流ピアと相互作用するキャンセル猶予期限の満了。
- 高い到着率と低速なアップストリーム下でのバックプレッシャー飽和。
- アイドルタイムアウトおよびピアリセットと競合するコネクションプールの追い出し。

`core.net.weft.dst` は非決定性の源をシード付きプリミティブに置き換えます。

1. **時間** — `TestClock` はナノ秒単位で決定論的に進行します。
2. **乱数** — `SeededRng` は再現可能な整数列およびコイントス列を生成します。
3. **ネットワーク障害** — `SimNetworkConfig` + `NetworkEventStream` は再現可能な遅延、パケット損失、並べ替え、分断、およびリセットイベントを出力します。
4. **スケジューリング** — `TaskSchedule`（`RoundRobinSchedule`、`RandomSchedule`）は実行可能タスクのポーリング順序を制御します。

## `TestClock` {#testclock}

```verum
public type TestClock is { /* 不透明 */ };

implement TestClock {
    public fn seeded(seed: UInt64) -> TestClock;
    public fn advance(&self, by: Duration);
    public fn now_ns(&self) -> Int;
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
public type SeededRng is { /* 不透明 */ };

implement SeededRng {
    public fn new(seed: UInt64) -> SeededRng;
    public fn next_u64(&self) -> UInt64;
    public fn next_u32(&self) -> UInt32;
    public fn next_bounded(&self, bound: Int) -> Int;
    public fn flip(&self) -> Bool;
}
```

単一のシードは実行ごと・プラットフォームを跨いで同じシーケンスを生成します。

## `NetworkEvent`、`SimNetworkConfig`、および `NetworkEventStream` {#networkevent-simnetworkconfig-and-networkeventstream}

```verum
public type NetworkEvent is
    | NoEvent
    | LatencyDelay(Duration)
    | PacketLoss
    | Reorder
    | LatencySpike(Duration)
    | PeerPartition { until_ms: Int }
    | PeerReset;

// 千分率整数（1000 分の 1 単位）によりプラットフォーム間の浮動小数点誤差を回避する。
public type SimNetworkConfig is {
    packet_loss_permille: Int,
    mean_latency_us:      Int,
    reorder_permille:     Int,
    partition_permille:   Int,
};

implement SimNetworkConfig {
    public fn default() -> SimNetworkConfig;   // 100 us 遅延、損失/並べ替え/分断 0
    public fn chaos() -> SimNetworkConfig;     // 0.5% 損失、1 ms 遅延、1% 並べ替え、0.1% 分断
    public fn with_packet_loss_permille(self, permille: Int) -> SimNetworkConfig;
    public fn with_mean_latency_us(self, us: Int) -> SimNetworkConfig;
    public fn with_reorder_permille(self, permille: Int) -> SimNetworkConfig;
    public fn with_partition_permille(self, permille: Int) -> SimNetworkConfig;
}

public type NetworkEventStream is {
    config: SimNetworkConfig,
    rng:    SeededRng,
};

implement NetworkEventStream {
    public fn new(rng: SeededRng, config: SimNetworkConfig) -> NetworkEventStream;
    public fn next_event(&self) -> NetworkEvent;
}
```

Weft の `SimNetworkConfig` は `core.net.quic.transport.SimNetwork`（インメモリ QUIC UDP データグラムシミュレータ）とは別物であることに注意してください。

## 決定論的スケジューラ（`TaskSchedule`） {#deterministic-schedulers-taskschedule}

```verum
public type TaskSchedule is protocol {
    fn pick_next(&self, n_ready: Int) -> Int;
};

public type RoundRobinSchedule is { /* ... */ };
public type RandomSchedule is { rng: SeededRng };

implement RoundRobinSchedule {
    public fn new() -> RoundRobinSchedule;
}

implement RandomSchedule {
    public fn new(rng: SeededRng) -> RandomSchedule;
}
```

## `SimConfig` と `WeftSimulator` {#simconfig-and-weftsimulator}

```verum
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

`SimConfig` は `clock`、`rng`、および `network` を保持します（`scheduler` フィールドはありません。`RoundRobinSchedule` または `RandomSchedule` を個別にインスタンス化してください）。`WeftSimulator` は呼び出し側駆動です。`advance(by)` で仮想時間を進め、`check(|| ...)` に渡す 0 引数クロージャで不変条件を記録し、最後に `sim.invariants_ok()` をアサートします。

```verum
mount core.net.weft.dst.{SimConfig, WeftSimulator, NetworkEventStream, RandomSchedule};
mount core.time.duration.{Duration};

fn run_simulation_seed(seed: UInt64) {
    let cfg = SimConfig.chaos_from_seed(seed);
    let events = NetworkEventStream.new(cfg.rng.clone(), cfg.network.clone());
    let _sched = RandomSchedule.new(cfg.rng.clone());
    let sim = WeftSimulator.new(cfg);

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

## 標準プロパティ名 {#standard-property-names}

`core.net.weft.dst` はテストレポート用の正規プロパティ識別子をエクスポートします。

```verum
public const PROPERTY_NO_TASK_LEAK: Text = "no_task_leak";
public const PROPERTY_NO_MESSAGE_LOSS: Text = "no_message_loss";
public const PROPERTY_GRACEFUL_SHUTDOWN_ZERO_DROP: Text = "graceful_shutdown_zero_drop";
public const PROPERTY_SUPERVISOR_EVENTUALLY_RECOVERS: Text = "supervisor_eventually_recovers";
public const PROPERTY_BACKPRESSURE_NEVER_OOM: Text = "backpressure_never_OOM";
public const PROPERTY_CANCEL_REACHES_ALL_CHILDREN: Text =
    "cancel_signal_reaches_all_children_within_grace";
```

## DST とライブカオスエンジニアリングの比較 {#dst-vs-live-chaos-engineering}

| 観点 | ライブカオステスト | 決定論的シミュレーション（`dst`） |
| --- | --- | --- |
| クロック速度 | 実時間（壁時計） | 仮想 `TestClock`（桁違いに高速） |
| 再現性 | 非決定論的 | 単一 `UInt64` シードからのビット一致リプレイ |
| リソースフットプリント | マルチノードクラスタ | 単一プロセス |
| 主な価値 | 運用およびインフラの検証 | プロトコル、並行性、および状態機械の不変条件 |

## 既知の制限事項 {#known-limitations}

- 自動反例縮小（shrinking）および分散シードランナーオーケストレーションは `core.net.weft.dst` には実装されていません。呼び出し側が直接シミュレーションループを駆動し、失敗したシードを記録します。

## 関連項目 {#see-also}

- [Service / Layer / ServiceBuilder](./service)
- [Listener](./listener)
- [バックプレッシャーと負荷制限](./backpressure)
