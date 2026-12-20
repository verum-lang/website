---
title: "`Interval` を使った処理のスケジューリング"
description: "ティックベースのスケジューリング、cron 風の定期実行、およびジッター。"
locale: "ja"
canonicalId: "cookbook/scheduler"
canonicalSha256: "29ff9edf99ca477d"
slug: "/ja/docs/cookbook/scheduler"
---

# `Interval` によるスケジューリング {#scheduling-with-interval}

ハートビート、ポーリング、メトリクスのフラッシュといった定期的な処理は `Interval` を基盤として構築します。

### 基本的なティックループ {#basic-tick-loop}

```verum
mount core.async.*;
mount core.time.*;

async fn heartbeat() using [Logger] {
    let mut ticker = Interval.new(1.secs());
    loop {
        ticker.tick().await;
        Logger.info(&"still alive");
    }
}
```

`ticker.tick().await` は、ティックが発火した時刻を表す `Instant` を返します。間隔は厳密に保たれます。すなわち、`tick().await` が 50 ms 遅れたとしても、次のティックは予定どおりの時刻に発火します（50 ms 後ろにずれることはありません）。

### 「遅延ティックのキャッチアップ」の挙動 {#catch-up-on-missed-ticks-behaviour}

`Interval`（`core.async.interval`）は `Interval.new(period)`、`Interval.immediate(period)`、`tick()`、`period()`、および `reset()` を提供します。欠落ティックのポリシーを設定するセッター（`set_missed_tick_behavior`）は存在しません。代わりに `tick()` が前回のティックから経過した周期数（予定どおりなら `1`、遅延時は `1` より大きい値）を返すため、呼び出し側は滞留をスキップするか、欠落した各周期を再生するか、あるいは現在時刻から周期をリセットするかを直接選択できます:

```verum
let mut ticker = Interval.new(100.millis());
let elapsed = ticker.tick();    // 予定どおりなら 1、遅延時は >1
if elapsed > 1 {
    // 滞留をスキップ（1 回のみ処理）、イベントソーシング向けに `elapsed` 回
    // ループ再生、または現在時刻からスケジュールをリセット:
    ticker.reset();
}
```

### 複数のスケジュールを並行実行する {#running-several-schedules-concurrently}

```verum
async fn scheduler() using [Logger] {
    let mut fast = Interval.new(500.millis());
    let mut slow = Interval.new(10.secs());
    let mut hourly = Interval.new(1.hours());

    loop {
        select {
            _ = fast.tick().await   => handle_fast().await,
            _ = slow.tick().await   => handle_slow().await,
            _ = hourly.tick().await => handle_hourly().await,
        }
    }
}
```

### 停止シグナルと組み合わせる {#with-stop-signal}

```verum
async fn run_until_stop(stop: Shared<AtomicBool>) using [Logger] {
    let mut ticker = Interval.new(1.secs());
    while !stop.load(MemoryOrdering.Acquire) {
        select {
            _ = ticker.tick().await => do_work().await,
            _ = sleep(50.millis()).await => continue,     // フラグの迅速な確認
        }
    }
}
```

### ジッター付きタイマー {#jittered-timers}

サンダリングハード（多数のクライアントが同じ瞬間にリロードすること）は、下流サーバーにとって悪影響を与えます。ジッターを追加してください。

```verum
async fn reload_with_jitter() using [Logger, Random] {
    let base = 30.secs();
    loop {
        // ±5 秒のジッター
        let jitter_ms = Random.int_range(-5000, 5000);
        sleep(base + jitter_ms.millis()).await;   // `milliseconds` ではなく `millis`
        reload_config().await;
    }
}
```

### cron 風の定期実行 {#cron-like-recurrence}

標準ライブラリには本格的な cron パーサは同梱されていませんが、単純なケースであれば次のように書けます。

```verum
/// 毎日 HH:MM（ローカル時刻）に `task` を実行する。
async fn daily_at(hour: Int, minute: Int, task: fn() -> Future<()>)
    using [Clock]
{
    loop {
        // `SystemTime` が持つのは UNIX_EPOCH / checked_add / checked_sub /
        // duration_since / duration_since_epoch / elapsed /
        // from_timestamp / from_timestamp_millis / now / timestamp /
        // timestamp_millis / timestamp_nanos のみです。`next_at` は存在せず、
        // `core/time` にはカレンダー型（`Date` や `DateTime`）も一切含まれません。
        // そのため「次の HH:MM」はエポック秒に対する算術演算として自前で計算する必要があり、
        // ローカルオフセットや夏時間（DST）の扱いも標準ライブラリでは解決されません。
        let now  = Clock.system_time();
        let secs = now.timestamp();
        let today_midnight = secs - (secs % 86_400);          // UTC
        let mut target = today_midnight + hour * 3600 + minute * 60;
        if target <= secs { target = target + 86_400; }
        let wait = Duration.secs(target - secs);
        sleep(wait).await;
        task().await;
    }
}
```

### 高精度スケジューリング {#high-precision-scheduling}

サブミリ秒単位のスケジューリングでは、OS タイマーの分解能の制約から `Interval` は理想的ではありません。短いバーストであれば `Instant` ベースのスピンループを使用します。

```verum
fn spin_until(deadline: Instant) {
    while Instant.now() < deadline { spin_hint(); }
}
```

これを共有エグゼキュータ上で実行してはいけません — ワーカーをブロックしてしまいます。専用のスレッド（`spawn_blocking`）を割り当ててください。

### タイマーホイール {#timer-wheels}

数千もの独立したデッドライン（TCP の再送タイマーなど）が必要な場合は、`time.TimerWheel`（ライブラリレベル）を参照してください。タイマーあたり O(n) ではなく O(1) で挿入および期限切れ処理を行えます。

### 関連項目 {#see-also}

- **[time](/ja/docs/stdlib/time)** — `Duration`、`Instant`、`Interval`。
- **[async → タイマー](/ja/docs/stdlib/async#timers)** — `sleep`、`timeout` など。
- **[Nursery](/ja/docs/cookbook/nursery)** — スケジュールからタスクをスポーンする場合。
