---
title: "インターバルと cron による処理のスケジューリング"
description: "定期タイマー（TimerInterval、Interval、AsyncInterval）、cron スケジュール、ジッター、デッドラインヒープ。"
locale: "ja"
canonicalId: "cookbook/scheduler"
canonicalSha256: "4aee94645c31b278"
slug: "/ja/docs/cookbook/scheduler"
---

# インターバルと cron による処理のスケジューリング {#scheduling-work-with-intervals-and-cron}

ハートビート、ポーリング、メトリクスのフラッシュ、およびカレンダーに基づくスケジュールといった定期的な処理は、`core.async` の 3 つのタイマープリミティブと `core.time.cron` の POSIX 5 フィールド cron 式を基盤として構築します：

| プリミティブ | モジュール | ティック API | 使用する場面 |
|---|---|---|---|
| `TimerInterval` | `core.async.timer` | `async fn tick(&mut self) -> Instant` | 非同期ループおよび `select` 分岐。 |
| `Interval` | `core.async.interval` | `fn tick(&mut self) -> Int`（ブロッキング） | 専用スレッド、または遅延周期数を検査するブロッキングループ。 |
| `AsyncInterval` | `core.async.interval` | `Stream<Item = ()>` (`interval(period)`) | ストリームパイプライン（`StreamExt` コンビネータ）。 |
| `CronExpr` | `core.time.cron` | `parse(&Text)` + `next_after_unix(Int)` | 実時刻（wall-clock）に基づく定期スケジュール。 |

## クイックスタート {#quick-start}

`CronExpr.parse` で 5 フィールドの POSIX cron 式をパースし、`next_after_unix` で連続するスケジュール時刻を計算します：

```verum
mount core.time.cron.{CronExpr};

fn main() {
    let expr = CronExpr.parse(&"*/5 * * * *").unwrap();
    let t0 = 1700000000;
    let next1 = expr.next_after_unix(t0).unwrap();
    let next2 = expr.next_after_unix(next1).unwrap();
    assert(next1 > t0);
    assert_eq(next2 - next1, 300);
    print(f"scheduler ok: next1={next1}, delta={next2 - next1}s");
}
```

### 基本的な非同期ティックループ {#basic-async-tick-loop}

ノンブロッキングな定期ループには `TimerInterval`（`core.async.timer`、`core.async` からも再エクスポート）を使用します：

```verum
mount core.async.timer.TimerInterval;
mount core.context.standard.Logger;
mount core.time.Instant;

async fn heartbeat() using [Logger] {
    let mut ticker = TimerInterval.new(1.secs());
    loop {
        let _fired_at: Instant = ticker.tick().await;
        Logger.info("still alive");
    }
}
```

`TimerInterval.tick().await` はティックが発火した時刻を表す `Instant` デッドラインを返し、次のデッドラインを `period` だけ進めます。最初のティックを即座に発火させたい場合は `TimerInterval.immediate(period)` を、現在時刻から周期をリセットしたい場合は `ticker.reset()` を使用してください。

### 遅延ティックの扱い（ブロッキング `Interval`） {#handling-missed-ticks-blocking-interval}

専用のブロッキングスレッドを実行する場合、またはループがビジーな間に正確に何周期経過したかを把握する必要がある場合は、`core.async.interval` のブロッキング版 `Interval` を使用します。その `tick()` は同期関数であり、経過した周期数（`Int`）を返します。予定どおりであれば `1`、呼び出し側が遅れている場合は `1` より大きい値になります。

`set_missed_tick_behavior` セッターは存在しません。呼び出し側は滞留をスキップするか、遅延した各周期を再生するか、あるいは `reset()` で周期を再開するかを直接決定します：

```verum
mount core.async.interval.Interval;

fn run_blocking_poller() {
    let mut ticker = Interval.new(100.millis());
    loop {
        let elapsed = ticker.tick();    // 予定どおりなら 1、遅延時は >1
        if elapsed > 1 {
            // 滞留をスキップ（1 回のみ処理）、イベントソーシング向けに `elapsed` 回の
            // ティックをループで再生、または現在時刻からスケジュールをリセット:
            ticker.reset();
        }
        poll_once();
    }
}
```

ストリームコンビネータ向けには、`core.async.interval.{interval, interval_ms}` が `Stream<Item = ()>` を実装した `AsyncInterval` を返します。

### 複数のスケジュールを並行実行する {#running-several-schedules-concurrently}

```verum
mount core.async.timer.TimerInterval;
mount core.context.standard.Logger;

async fn scheduler() using [Logger] {
    let mut fast = TimerInterval.new(500.millis());
    let mut slow = TimerInterval.new(10.secs());
    let mut hourly = TimerInterval.new(1.hours());

    loop {
        select {
            _ = fast.tick().await   => handle_fast().await,
            _ = slow.tick().await   => handle_slow().await,
            _ = hourly.tick().await => handle_hourly().await,
        }
    }
}
```

### 停止シグナルと組み合わせる {#with-a-stop-signal}

```verum
mount core.async.timer.{TimerInterval, sleep};
mount core.base.memory.Shared;
mount core.context.standard.Logger;
mount core.sync.{AtomicBool, MemoryOrdering};

async fn run_until_stop(stop: Shared<AtomicBool>) using [Logger] {
    let mut ticker = TimerInterval.new(1.secs());
    while !stop.get().load(MemoryOrdering.Acquire) {
        select {
            _ = ticker.tick().await      => do_work().await,
            _ = sleep(50.millis()).await => continue,   // フラグの迅速な確認
        }
    }
}
```

### ジッター付きタイマー {#jittered-timers}

サンダリングハード（多数のクライアントが同じ瞬間にリロードすること）は、下流サーバーを過負荷にします。基準間隔の周囲にランダムなジッターを加えてください：

```verum
mount core.async.timer.sleep;
mount core.context.standard.{Logger, Random};

async fn reload_with_jitter() using [Logger, Random] {
    loop {
        // 30 秒 ± 5 秒のジッター
        let delay_ms = 30_000 + Random.int_range(-5_000, 5_000);
        sleep(delay_ms.millis()).await;
        reload_config().await;
    }
}
```

### cron スケジュール {#cron-schedules}

`core.time.cron`（`core.time` からも再エクスポート）は、5 フィールドの POSIX cron パーサおよび評価器（`CronExpr`、`CronError`）を提供します。フィールドは `minute hour day-of-month month day-of-week` であり、`*`、リテラル、`a-b`、`a-b/s`、`*/s`、カンマ区切りリスト、大文字・小文字を区別しない `JAN..DEC` と `SUN..SAT`、および日（day-of-month）と曜日（day-of-week）の両方が制約された場合の標準 vixie-cron OR セマンティクスをサポートします。

```verum
mount core.async.future.Future;
mount core.async.timer.sleep;
mount core.context.standard.Clock;
mount core.time.{CronError, CronExpr, Duration};

/// 5 フィールド UTC cron 式の各発火時刻に `task` を実行する。
async fn run_cron<F: Future<Output = ()>>(
    spec: &Text,
    task: fn() -> F,
) -> Result<(), CronError>
    using [Clock]
{
    let cron = CronExpr.parse(spec)?;
    loop {
        let now_unix = Clock.system_time().timestamp();
        let next_unix = cron.next_after_unix(now_unix)?;
        let wait_secs = next_unix - now_unix;
        if wait_secs > 0 {
            sleep(Duration.secs(wait_secs)).await;
        }
        task().await;
    }
}

// 例: 平日の営業時間（UTC）における 5 分ごとの実行
// run_cron(&"*/5 8-18 * * MON-FRI", || sync_metrics()).await?;
```

`next_after_unix` はタイムゾーンデータベース検索を行わず UTC で Unix 秒を分解します。スケジュールをローカル時刻で定義する場合は、`after_unix` をローカルの UTC オフセット分だけシフトしてください。`core.time` はさらに、ISO 8601 / RFC 3339 タイムスタンプのパースと整形を行う `Rfc3339Time`（`core.time.rfc3339`）と、ユリウス通日カレンダー算術のための `core.time.julian` も提供します。

### 高精度スケジューリング {#high-precision-scheduling}

サブミリ秒単位のデッドラインに対しては、OS タイマーの分解能が粗すぎます。短いバーストには `Instant` ベースのスピンループを使用してください：

```verum
mount core.intrinsics.platform.spin_hint;
mount core.time.Instant;

fn spin_until(deadline: Instant) {
    while Instant.now() < deadline {
        spin_hint();
    }
}
```

共有の非同期エグゼキュータワーカー上でスピンループを実行してはなりません — 他のタスクを飢餓状態にしてしまいます。`core.async.task.spawn_blocking` を使用して専用スレッドへオフロードしてください。

### 多くの独立したデッドラインの管理 {#managing-many-independent-deadlines}

単一のスケジューラが数百〜数千の独立したデッドライン（接続ごとのタイムアウトやリトライキューなど）を追跡する場合は、`core.collections.heap.{BinaryHeap, Reverse}` を使って `Ord` を実装した名前付きレコードを最小ヒープに格納し（タプルは `Ord` を実装せず、`Reverse` の内部フィールドはプライベートであるため `into_inner()` で取り出します）、最も早いエントリに対して単一の `sleep_until` を設定してください：

```verum
mount core.async.timer.sleep_until;
mount core.base.ordering.Ordering;
mount core.collections.heap.{BinaryHeap, Reverse};
mount core.time.Instant;

@derive(PartialEq, Eq)
type ScheduledTask is {
    deadline: Instant,
    task_id: Int,
};

implement Ord for ScheduledTask {
    fn cmp(&self, other: &ScheduledTask) -> Ordering {
        match self.deadline.cmp(&other.deadline) {
            Ordering.Equal => self.task_id.cmp(&other.task_id),
            ord            => ord,
        }
    }
}

async fn drain_deadlines(mut queue: BinaryHeap<Reverse<ScheduledTask>>) {
    while let Maybe.Some(entry) = queue.pop() {
        let task = entry.into_inner();
        sleep_until(task.deadline).await;
        fire_timeout(task.task_id).await;
    }
}
```

新しいデッドラインの挿入と次に期限を迎えるデッドラインの取り出しはどちらも `O(log n)` であり、保留項目ごとにタイマータスクを 1 つずつ spawn する必要はありません。

### 関連項目 {#see-also}

- **[time](/ja/docs/stdlib/time)** — `Duration`、`Instant`、`SystemTime`、`CronExpr`、`Rfc3339Time`。
- **[async → timers](/ja/docs/stdlib/async#timers)** — `sleep`、`sleep_until`、`timeout`、`TimerInterval`、`Debounce`、`Throttle`。
- **[Nursery](/ja/docs/cookbook/nursery)** — スケジュールから子タスクをスポーンする場合。
