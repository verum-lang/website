---
title: "使用 `Interval` 排程工作"
description: "基於滴答（tick）的排程、類 cron 週期性執行與抖動。"
locale: "zh-tw"
canonicalId: "cookbook/scheduler"
canonicalSha256: "29ff9edf99ca477d"
slug: "/zh-tw/docs/cookbook/scheduler"
---

# 使用 `Interval` 排程 {#scheduling-with-interval}

週期性工作 — 心跳（heartbeat）、輪詢、指標刷新 — 皆建構在 `Interval` 之上。

### 基本滴答迴圈 {#basic-tick-loop}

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

`ticker.tick().await` 會回傳一個 `Instant` — 即該次滴答（tick）觸發的時間。此間隔是精確的：即使某次 `tick().await` 延遲了 50 ms，下一次滴答仍會依原定時間表觸發（而非順延 50 ms）。

### 「追趕錯過的滴答」行為 {#catch-up-on-missed-ticks-behaviour}

`Interval`（`core.async.interval`）提供 `Interval.new(period)`、`Interval.immediate(period)`、`tick()`、`period()` 與 `reset()`。目前沒有可組態的錯過滴答策略設定函式（不存在 `set_missed_tick_behavior`）。取而代之的是，`tick()` 會回報自前一次滴答以來經過了幾個週期 — 準時時為 `1`，若呼叫端落後則大於 `1` — 因此呼叫端可以直接決定要略過積壓、在迴圈中重播每個錯過的週期，或是從現在起重新設定節奏：

```verum
let mut ticker = Interval.new(100.millis());
let elapsed = ticker.tick();    // 準時為 1，落後時 > 1
if elapsed > 1 {
    // 略過積壓（預設僅處理一次）、在迴圈中重播 `elapsed` 次滴答
    // 以進行事件溯源（event-sourcing），或從現在起重新啟動排程：
    ticker.reset();
}
```

### 並行執行多個排程 {#running-several-schedules-concurrently}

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

### 搭配停止訊號 {#with-stop-signal}

```verum
async fn run_until_stop(stop: Shared<AtomicBool>) using [Logger] {
    let mut ticker = Interval.new(1.secs());
    while !stop.load(MemoryOrdering.Acquire) {
        select {
            _ = ticker.tick().await => do_work().await,
            _ = sleep(50.millis()).await => continue,     // 快速檢查旗標
        }
    }
}
```

### 含抖動的計時器 {#jittered-timers}

驚群效應（thundering herd，大量用戶端在同一時刻重新載入）會對下游伺服器造成衝擊。請加入抖動（jitter）：

```verum
async fn reload_with_jitter() using [Logger, Random] {
    let base = 30.secs();
    loop {
        // ±5 秒的抖動
        let jitter_ms = Random.int_range(-5000, 5000);
        sleep(base + jitter_ms.millis()).await;   // 使用 `millis`，而非 `milliseconds`
        reload_config().await;
    }
}
```

### 類 Cron 週期性執行 {#cron-like-recurrence}

標準程式庫並未內建完整的 cron 解析器，但對於簡單情境可以這樣實作：

```verum
/// 每天在本地時間 HH:MM 執行 `task`。
async fn daily_at(hour: Int, minute: Int, task: fn() -> Future<()>)
    using [Clock]
{
    loop {
        // `SystemTime` 提供 UNIX_EPOCH / checked_add / checked_sub /
        // duration_since / duration_since_epoch / elapsed /
        // from_timestamp / from_timestamp_millis / now / timestamp /
        // timestamp_millis / timestamp_nanos。沒有 `next_at`，
        // 且 `core/time` 完全沒有提供行事曆型別 — 沒有 `Date`，
        // 也沒有 `DateTime` — 因此「下一個 HH:MM」必須自行以紀元秒數計算，
        // 包含標準程式庫未代為處理的本地時區偏移與日光節約時間問題。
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

### 高精度排程 {#high-precision-scheduling}

對於亞毫秒級（sub-millisecond）的排程，`Interval` 並不理想 — 會受限於作業系統計時器的解析度。此時請在短時間突發內使用基於 `Instant` 的自旋迴圈（spin-loop）：

```verum
fn spin_until(deadline: Instant) {
    while Instant.now() < deadline { spin_hint(); }
}
```

切勿在共享執行器（shared executor）上這樣做 — 它會阻塞工作執行緒。請配置專用執行緒（`spawn_blocking`）。

### 計時器輪 {#timer-wheels}

如果你需要成千上萬個獨立的期限（例如 TCP 重傳計時器），請參閱 `time.TimerWheel`（程式庫層級）：其插入與到期操作皆為 O(1)，而非每個計時器 O(n)。

### 延伸閱讀 {#see-also}

- **[time](/zh-tw/docs/stdlib/time)** — `Duration`、`Instant`、`Interval`。
- **[async → 計時器](/zh-tw/docs/stdlib/async#timers)** — `sleep`、`timeout` 等。
- **[Nursery](/zh-tw/docs/cookbook/nursery)** — 當你的排程需要衍生（spawn）任務時。
