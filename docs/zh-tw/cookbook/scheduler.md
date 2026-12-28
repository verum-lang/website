---
title: "使用間隔計時器與 cron 排程工作"
description: "週期性計時器（TimerInterval、Interval、AsyncInterval）、cron 排程、抖動（jitter）與期限堆積（deadline heap）。"
locale: "zh-tw"
canonicalId: "cookbook/scheduler"
canonicalSha256: "4aee94645c31b278"
slug: "/zh-tw/docs/cookbook/scheduler"
---

# 使用間隔計時器與 cron 排程工作 {#scheduling-work-with-intervals-and-cron}

週期性工作 — 心跳（heartbeat）、輪詢、指標刷新與類行事曆排程 — 建構於 `core.async` 中的三個計時器原語，以及 `core.time.cron` 中的 POSIX 五欄位 cron 表達式之上：

| 原語 | 模組 | 滴答（Tick）API | 適用情境 |
|---|---|---|---|
| `TimerInterval` | `core.async.timer` | `async fn tick(&mut self) -> Instant` | 非同步迴圈與 `select` 分支。 |
| `Interval` | `core.async.interval` | `fn tick(&mut self) -> Int`（阻塞式） | 需要檢查錯過週期的專用執行緒或阻塞式迴圈。 |
| `AsyncInterval` | `core.async.interval` | `Stream<Item = ()>`（`interval(period)`） | 串流管線（`StreamExt` 組合子）。 |
| `CronExpr` | `core.time.cron` | `parse(&Text)` + `next_after_unix(Int)` | 依系統牆上時間週期性觸發的排程。 |

## 快速入門 {#quick-start}

使用 `CronExpr.parse` 剖析五欄位的 POSIX cron 表達式，並透過 `next_after_unix` 計算連續的排程時間戳記：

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

### 基本非同步滴答迴圈 {#basic-async-tick-loop}

針對非阻塞的週期性迴圈，請使用 `TimerInterval`（位於 `core.async.timer`，同時也由 `core.async` 重新匯出）：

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

`TimerInterval.tick().await` 會回傳該次滴答觸發時的 `Instant` 期限，並將下一次期限推進一個 `period`。若第一次滴答應立即觸發，請使用 `TimerInterval.immediate(period)`；若要從此刻起重新啟動節奏，請使用 `ticker.reset()`。

### 處理錯過的滴答（阻塞式 `Interval`） {#handling-missed-ticks-blocking-interval}

當執行專用阻塞執行緒時 — 或當你需要確切知道迴圈忙碌期間經過了多少個週期時 — 請使用來自 `core.async.interval` 的阻塞式 `Interval`。其 `tick()` 為同步呼叫，並回傳經過的週期數（`Int`）：準時時為 `1`，若呼叫端落後則大於 `1`。

目前沒有 `set_missed_tick_behavior` 設定函式；呼叫端可直接決定要略過積壓、重播每個錯過的週期，或是使用 `reset()` 重新啟動節奏：

```verum
mount core.async.interval.Interval;

fn run_blocking_poller() {
    let mut ticker = Interval.new(100.millis());
    loop {
        let elapsed = ticker.tick();    // 準時為 1，落後時 > 1
        if elapsed > 1 {
            // 略過積壓（僅處理一次）、在迴圈中重播 `elapsed` 次滴答
            // 以進行事件溯源（event-sourcing），或從現在起重新啟動排程：
            ticker.reset();
        }
        poll_once();
    }
}
```

針對串流組合子，`core.async.interval.{interval, interval_ms}` 會回傳一個實作了 `Stream<Item = ()>` 的 `AsyncInterval`。

### 並行執行多個排程 {#running-several-schedules-concurrently}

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

### 搭配停止訊號 {#with-a-stop-signal}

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
            _ = sleep(50.millis()).await => continue,   // 快速檢查旗標
        }
    }
}
```

### 具抖動（jitter）的計時器 {#jittered-timers}

驚群效應（thundering herds，大量用戶端在同一時刻重新載入）會使下游伺服器過載。在基礎間隔周圍加入隨機抖動：

```verum
mount core.async.timer.sleep;
mount core.context.standard.{Logger, Random};

async fn reload_with_jitter() using [Logger, Random] {
    loop {
        // 30 秒 ± 5 秒的抖動
        let delay_ms = 30_000 + Random.int_range(-5_000, 5_000);
        sleep(delay_ms.millis()).await;
        reload_config().await;
    }
}
```

### Cron 排程 {#cron-schedules}

`core.time.cron`（亦由 `core.time` 重新匯出）提供五欄位 POSIX cron 解析器與求值器（`CronExpr`、`CronError`）。欄位順序為 `minute hour day-of-month month day-of-week`，支援 `*`、字面值、`a-b`、`a-b/s`、`*/s`、逗號清單、不分大小寫的 `JAN..DEC` 與 `SUN..SAT`，以及當日期（day-of-month）與星期（day-of-week）同時受限時的標準 vixie-cron OR 語意。

```verum
mount core.async.future.Future;
mount core.async.timer.sleep;
mount core.context.standard.Clock;
mount core.time.{CronError, CronExpr, Duration};

/// 在五欄位 UTC cron 表達式的每次觸發時刻執行 `task`。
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

// 範例：平日工作時段（UTC）每 5 分鐘執行一次
// run_cron(&"*/5 8-18 * * MON-FRI", || sync_metrics()).await?;
```

`next_after_unix` 會在不查詢時區資料庫的情況下以 UTC 分解 Unix 秒數；若你的排程以當地時間定義，請將 `after_unix` 加上當地 UTC 偏移量。`core.time` 也提供用於解析與格式化 ISO 8601 / RFC 3339 時間戳記的 `Rfc3339Time`（`core.time.rfc3339`），以及用於儒略日（Julian-day）曆法算術的 `core.time.julian`。

### 高精度排程 {#high-precision-scheduling}

對於次毫秒級（sub-millisecond）的期限，作業系統計時器解析度過於粗糙。請在短時間突發中使用基於 `Instant` 的自旋迴圈（spin loop）：

```verum
mount core.intrinsics.platform.spin_hint;
mount core.time.Instant;

fn spin_until(deadline: Instant) {
    while Instant.now() < deadline {
        spin_hint();
    }
}
```

切勿在共用的非同步執行器背景工作執行緒上執行自旋迴圈 —— 這會導致其他任務飢餓。請使用 `core.async.task.spawn_blocking` 將其卸載至專用執行緒。

### 管理大量獨立期限 {#managing-many-independent-deadlines}

當單一排程器追蹤數百或數千個獨立期限（例如每條連線的逾時或重試佇列）時，請使用 `core.collections.heap.{BinaryHeap, Reverse}` 將實作 `Ord` 的具名記錄儲存在最小堆積（min-heap）中（元組未實作 `Ord`，且 `Reverse` 的內部欄位為私有 — 請使用 `into_inner()` 取出），並僅針對最早到期的項目設定單一 `sleep_until`：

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

插入新期限與彈出下一個到期期限的時間複雜度皆為 `O(log n)`，無須為每個待處理項目產生一個計時器任務。

### 延伸閱讀 {#see-also}

- **[time](/zh-tw/docs/stdlib/time)** — `Duration`、`Instant`、`SystemTime`、`CronExpr`、`Rfc3339Time`。
- **[async → timers](/zh-tw/docs/stdlib/async#timers)** — `sleep`、`sleep_until`、`timeout`、`TimerInterval`、`Debounce`、`Throttle`。
- **[Nursery](/zh-tw/docs/cookbook/nursery)** — 若你的排程會產生子任務。
