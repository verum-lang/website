---
sidebar_position: 12
title: "決定論的シミュレーションテスト"
description: "TigerBeetle クラスの品質エンジニアリング。シード付きクロック、RNG、カオス注入付きシミュレートネットワーク、単一シードからのビット一致リプレイ。単体テストでは捕捉できないロジックバグを検出します。"
locale: "ja"
canonicalId: "stdlib/net/weft/dst"
canonicalSha256: "d36f386a5196275c"
slug: "/ja/docs/stdlib/net/weft/dst"
---

# `core.net.weft.dst` {#core-net-weft-dst}

決定論的シミュレーションテスト（Deterministic Simulation Testing、DST）は、1 日あたりシミュレート上の 2,000 年間を実行する TigerBeetle の 1000 コア VOPR、顧客流出バグ件数がほぼゼロである FoundationDB、そして Antithesis の商用決定論的ハイパーバイザを支える、過小評価されがちな品質保証メカニズムです。

Weft のような構築時検証可能（verifiable-by-construction）なフレームワークにおいて、SMT は実装のバグを捕捉し、DST は仕様におけるロジックのバグを捕捉します。

ソース: `core/net/weft/dst.vr`。

## なぜ DST なのか？ {#why-dst}

単体テストは、テスト作成者が思いついたケースにおいて実装が仕様と一致することを証明します。それが見逃すのは次のような問題です。

- スーパーバイザツリーにおける競合状態（同時障害時に OneForAll が子タスクを「誤った」順序で再起動してしまう）。
- カオス遅延下でキャンセル猶予期間が経過した際のタスクリーク。
- 上流が極めて低速で到着率が極めて高い場合のバックプレッシャー経路における OOM。
- タイムアウトとクローズが同時に発生した際のコネクションプール再利用における不整合。

DST は 3 つの非決定性の源をシード付きの代替手段に置き換えます。

1. **時間** — `TestClock` は壁時計ではなくシミュレーション時間を返します。
2. **乱数** — `SeededRng` はすべての乱数コンシューマ（LB ジッタ、バックオフ、サブプロトコル選択、HPACK の決定）に供給されます。
3. **ネットワーク** — `SimNetwork` は `TcpStream` を、遅延、ドロップ、順序入れ替え、分断の注入ノブを備えたシミュレートパイプに置き換えます。

さらに、すべての poll / yield イベントの順序をシード付きのインターリービングに強制的に一致させる `TaskSchedule` が加わるため、同一のシードを 2 回実行するとビット単位でまったく同じ実行が再現されます。

## `TestClock` — シード付き時間 {#testclock-seeded-time}

```verum
public type TestClock is { /* opaque */ };

implement TestClock {
    public fn seeded(seed: UInt64) -> TestClock;
    public fn advance(&self, by: Duration);
    public fn now_ns(&self) -> Int;
}
```

DST テストの内部では、すべての `Instant.now()` 呼び出しがシミュレーション時間を返します。`TestClock.advance` はシミュレーションを前進させ、前進ウィンドウ内に期限があるすべてのタイマーを発火させます。

```verum
let clk = TestClock.seeded(0x1234abcd);
clk.advance(Duration.from_millis(250));
assert(clk.now_ns() == 250_000_000);
```

## `SeededRng` — 決定論的乱数 {#seededrng-deterministic-randomness}

```verum
public type SeededRng is { /* opaque */ };

implement SeededRng {
    public fn new(seed: UInt64) -> SeededRng;
    public fn next_u64(&self) -> UInt64;
    public fn next_u32(&self) -> UInt32;
    public fn next_bounded(&self, max: Int) -> Int;
    public fn flip(&self) -> Bool;
}
```

再現性の保証: 同じシードは実行、ビルド、プラットフォームを跨いで同じバイトストリームを生成します。シミュレータは単一の RNG インスタンスを使用してすべてのコンシューマに引き回すため、乱数消費の順序自体が決定論的スケジュールの一部となります。

## `NetworkEvent` — カオスプリミティブ {#networkevent-chaos-primitives}

```verum
// イベントは確率が付随したルールではなく、1 つの操作に対して何が起こるかを
// 表します — 確率は SimNetworkConfig にあり、ストリームがすでにサイコロを振っています。
public type NetworkEvent is
    | NoEvent
    | LatencyDelay(Duration)
    | PacketLoss                      // この送信または受信をドロップ
    | Reorder                         // 次の保留中の操作と入れ替え
    | LatencySpike(Duration)          // 単発の長い遅延
    | PeerPartition { until_ms: Int } // ピアから完全に分断
    | PeerReset;                      // ピアからの RST を強制
```

`PacketLoss` と `Reorder` は何もペイロードを持ちません。イベントが存在する時点で、この操作に対するサイコロはすでに振られているためです。`PeerPartition` は名前付きエンドポイント集合を分割するのではなく、指定期限までピアを隔離します — シミュレータは単一の接続をモデル化するため、`side_a` / `side_b` リストは存在しません。

ネットワークイベントはシミュレータにストリーミングされます。シミュレータは利用可能なバイト列に対してそれらを順番に、決定論的に適用します。

```verum
// Float の確率ではなくパーミル整数: シードを受け取る決定論的シミュレータは、
// ドロップするかどうかを決めるために浮動小数点数を比較してはなりません。
public type SimNetworkConfig is {
    packet_loss_permille: Int,
    mean_latency_us:      Int,
    reorder_permille:     Int,
    partition_permille:   Int,
};

implement SimNetworkConfig {
    public fn default() -> SimNetworkConfig;    // 安定: 100 us、損失なし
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

public type NetworkEventStream is { /* opaque */ };

implement NetworkEventStream {
    public fn new(rng: SeededRng, config: SimNetworkConfig) -> NetworkEventStream;
    public fn next_event(&self) -> NetworkEvent;
}
```

## スケジューラ {#schedulers}

`TaskSchedule` はどのタスクが次の `poll` スロットを得るかを定義します。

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

テストではスケジュール（公平性のためのラウンドロビン、カオスのためのランダム）とシードを選択し、インターリービング全体を駆動できます。

## `WeftSimulator` — エントリポイント {#weftsimulator-the-entry-point}

```verum
// `scheduler` フィールドはありません — 決定性はシード付きクロックと rng から
// 得られるため、渡すべき TaskSchedule は存在しません。
public type SimConfig is {
    clock:   TestClock,
    rng:     SeededRng,
    network: SimNetworkConfig,
};

implement SimConfig {
    public fn from_seed(seed: UInt64) -> SimConfig;        // 安定ネットワーク
    public fn chaos_from_seed(seed: UInt64) -> SimConfig;  // カオスネットワーク
}

public type WeftSimulator is { /* opaque */ };

implement WeftSimulator {
    public fn new(cfg: SimConfig) -> WeftSimulator;
    public fn run<App>(app: App);                        // シミュレーション内でユーザーアプリを実行
    public fn advance(&self, by: Duration);              // シミュレーションを進める
    public fn check<F>(&self, predicate: F);             // チェックするプロパティを記録
    public fn invariants_ok(&self) -> Bool;              // すべてのチェックが終始成立したか
    public fn assert_invariant<F>(&self, predicate: F);  // 単発アサーション
}
```

## プロパティテストパターン {#property-test-pattern}

```verum
@test(dst, seed = 0x1234abcd, iterations = 1_000_000)
async fn property_no_connection_leak(
    events: Gen<List<NetworkEvent>>,
    schedule: Gen<TaskSchedule>,
) {
    // `SimConfig` には clock、rng、network のちょうど 3 つのフィールドがあり、
    // 1 つのシードが 3 つすべてを駆動します。これにより実行がリプレイ可能になります。
    let sim = WeftSimulator.new(SimConfig.from_seed(seed));
    // ...あるいは損失 + 遅延 + 順序入れ替え + 分断のプリセットである
    // `SimConfig.chaos_from_seed(seed)`。手動で調整するには:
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
    // `run` や `assert_invariant` はありません。呼び出し元が駆動します:
    // `advance(by: Duration)` はシード付きクロックを進めてティックカウンタを増加させ、
    // `check` は中断せずに違反を記録します。
    //
    // `check<F: fn() -> Bool>(&self, invariant: F)` は引数なしのクロージャを受け取ります —
    // シミュレータは渡されないため、述語は必要な状態をクロージャでキャプチャします。
    for _ in range(0, 10_000) {
        step_my_server_app(&sim);
        sim.check(|| my_app_connections_all_properly_closed());
    }

    // `check` は記録するだけです; 最後に結果を確認し、失敗したシードをステップ単位で
    // リプレイできるようティック数を報告します。
    assert(sim.invariants_ok(), &f"invariant broke after {sim.ticks()} ticks");
}
```

シミュレータの設定では以下の型とメソッドを使用します。

* ネットワークフィールドは `SimNetwork` ではなく **`SimNetworkConfig`** を受け取ります。`SimNetwork` は別のサブシステム（`core/net/quic/transport/abstraction.vr`、QUIC データグラムシミュレータ）にある別の型であり、`with_events` を持ちません。Weft DST の調整パラメータは `SimNetworkConfig` であり、`default()` / `chaos()` プリセットおよび各次元のビルダーを備えています。
* `SimConfig` には **`scheduler` フィールドがありません**。スケジューリングポリシーは独立したオブジェクト（`RoundRobinSchedule.new()` または `RandomSchedule.new(rng)`）であり、生成された `TaskSchedule` は設定ではなく実行側に渡されます。

各反復で行われる処理:

1. 新しいシードを生成します。
2. そのシードからイベントリストとスケジュールを生成します。
3. シミュレータ内でユーザーのサーバーアプリを起動します。
4. 完了するまで（キューが空になり、保留中のタイマーがなくなり、すべてのスポーン済みタスクが完了するまで）シミュレーションを駆動します。
5. 不変条件を評価します。失敗した場合はリプレイ用にシードをダンプします。

## プロパティカタログ {#property-catalogue}

DST モジュールは、CI ファームが失敗率を集計できるよう、フレームワークの規範的プロパティをシンボル名で事前登録しています。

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

新しい不変条件をここに追加することでカタログに登録されます — それが「登録」ステップです。

## シードからのリプレイ {#replay-from-seed}

プロパティが失敗すると、シミュレータは以下をダンプします。

- シード、
- スケジュールトレース、
- ネットワークイベントストリーム、
- 最終状態スナップショット。

同じシードによる 2 回目の実行では、ビット単位でまったく同じ失敗が再現されます。シミュレータには、プロパティ違反を保持したままイベントリストを決定論的に最小化するシュリンクパス（shrinking pass）が含まれています。

## CI スケール目標 {#ci-scale-targets}

想定されている実行頻度:

| パイプライン | 反復回数 | 実時間 | 頻度 |
|---|---|---|---|
| PR ごと | プロパティごとに 1,000 個の一意なシード | ~10 分 | PR ごと |
| 夜間 | プロパティごとに 1,000,000 個のシード | 64 コアファームで ~6 時間 | 毎日深夜 |
| 継続的 | 無制限、1000 コアファームに分散 | 24 時間 365 日バックグラウンド | 常時稼働 |

反例は回帰テストコーパスにコミットされるため、将来のビルドでは失敗しやすいシードが最初に再実行されます。

## カオスエンジニアリングとの違い {#differences-from-chaos-engineering}

| 観点 | 実カオス（例：Jepsen） | DST |
|---|---|---|
| 速度 | 実時間の壁時計 | 1000 倍高速（I/O なし） |
| 決定性 | 非決定的、リプレイ困難 | ビット一致のリプレイ |
| リソースコスト | ノードクラスタ | 単一プロセス |
| スコープ | 分散システムレベル | 単一プロセスの正当性 |
| 最適な用途 | 運用時の挙動、実環境の遅延 | ロジックの不変条件、競合状態 |

どちらも価値があります。DST は上流に位置します — カオス実行を無駄に消費する前に、単体テストが見逃す問題を捕捉します。

## ステータス {#status}

- **実装**: シミュレータプリミティブ完了（TestClock、SeededRng、SimNetworkConfig、TaskSchedule、WeftSimulator）。
- **適合性**: `dst_basic` テストが合格。
- **フェーズ**: プリミティブについては Phase 6 完了。1000 コア CI ファームは Phase 7 のデプロイ目標です。
- **次期予定**: プロパティごとの回帰テストコーパス自動キュレーション、反例最小化のためのシュリンクパス。

## 関連ドキュメント {#related-documentation}

- [Service / Layer / ServiceBuilder](./service)
- [Listener](./listener)
- [Backpressure](./backpressure)
