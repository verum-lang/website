---
title: "使用间隔器与 cron 调度任务"
description: "周期定时器（TimerInterval、Interval、AsyncInterval）、cron 调度、抖动与截止时间堆。"
locale: "zh"
canonicalId: "cookbook/scheduler"
canonicalSha256: "4aee94645c31b278"
slug: "/zh/docs/cookbook/scheduler"
---

# 使用间隔器与 cron 调度任务 {#scheduling-work-with-intervals-and-cron}

周期性工作——心跳检测、轮询、指标刷盘以及类日历调度——构建在 `core.async` 中的三个定时器原语以及 `core.time.cron` 中的 POSIX 5 字段 cron 表达式之上：

| 原语 | 模块 | 节拍 API | 适用场景 |
|---|---|---|---|
| `TimerInterval` | `core.async.timer` | `async fn tick(&mut self) -> Instant` | 异步循环与 `select` 分支。 |
| `Interval` | `core.async.interval` | `fn tick(&mut self) -> Int`（阻塞） | 专用线程或需要检查错失周期数的阻塞循环。 |
| `AsyncInterval` | `core.async.interval` | `Stream<Item = ()>`（`interval(period)`） | 流处理流水线（`StreamExt` 组合子）。 |
| `CronExpr` | `core.time.cron` | `parse(&Text)` + `next_after_unix(Int)` | 基于挂钟时间的周期性调度。 |

## 快速开始 {#quick-start}

使用 `CronExpr.parse` 解析 5 字段 POSIX cron 表达式，并通过 `next_after_unix` 计算连续的调度时间戳：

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

### 基本异步节拍循环 {#basic-async-tick-loop}

对于非阻塞周期循环，请使用 `TimerInterval`（位于 `core.async.timer`，同时由 `core.async` 重导出）：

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

`TimerInterval.tick().await` 返回节拍触发的 `Instant` 截止时刻，并将下一次截止时刻推进 `period`。如果首次节拍应当立即触发，请使用 `TimerInterval.immediate(period)`；若要从当前时刻重新开始节拍节奏，请调用 `ticker.reset()`。

### 处理错失的节拍（阻塞式 `Interval`） {#handling-missed-ticks-blocking-interval}

当运行专用阻塞线程时——或者当你需要准确知道循环忙碌期间经过了多少个周期时——请使用 `core.async.interval` 中的阻塞式 `Interval`。它的 `tick()` 是同步的，并返回经过的周期数（`Int`）：准时时返回 `1`，若调用方落后则返回大于 `1` 的值。

这里没有 `set_missed_tick_behavior` 设置器；由调用方直接决定是跳过积压、重放每一个错失的周期，还是通过 `reset()` 从现在重启节拍节奏：

```verum
mount core.async.interval.Interval;

fn run_blocking_poller() {
    let mut ticker = Interval.new(100.millis());
    loop {
        let elapsed = ticker.tick();    // 准时时为 1，落后时 >1
        if elapsed > 1 {
            // 跳过积压（仅处理一次）、在循环中重放 `elapsed` 个节拍
            // 以用于事件溯源，或从当前时刻重启调度：
            ticker.reset();
        }
        poll_once();
    }
}
```

对于流组合子，`core.async.interval.{interval, interval_ms}` 会返回一个实现了 `Stream<Item = ()>` 的 `AsyncInterval`。

### 并发运行多个调度 {#running-several-schedules-concurrently}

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

### 配合停止信号 {#with-a-stop-signal}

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
            _ = sleep(50.millis()).await => continue,   // 快速检查停止标志
        }
    }
}
```

### 带抖动的定时器 {#jittered-timers}

惊群效应（大量客户端在同一时刻重新加载）会压垮下游服务器。围绕基础间隔添加随机抖动：

```verum
mount core.async.timer.sleep;
mount core.context.standard.{Logger, Random};

async fn reload_with_jitter() using [Logger, Random] {
    loop {
        // 30 秒 ± 5 秒抖动
        let delay_ms = 30_000 + Random.int_range(-5_000, 5_000);
        sleep(delay_ms.millis()).await;
        reload_config().await;
    }
}
```

### Cron 调度 {#cron-schedules}

`core.time.cron`（同样由 `core.time` 重导出）提供了一个 5 字段 POSIX cron 解析器与求值器（`CronExpr`、`CronError`）。各字段依次为 `minute hour day-of-month month day-of-week`，支持 `*`、字面量、`a-b`、`a-b/s`、`*/s`、逗号列表、不区分大小写的 `JAN..DEC` 与 `SUN..SAT`，以及在同时约束 day-of-month 与 day-of-week 时采用标准的 vixie-cron OR 语义。

```verum
mount core.async.future.Future;
mount core.async.timer.sleep;
mount core.context.standard.Clock;
mount core.time.{CronError, CronExpr, Duration};

/// 在 5 字段 UTC cron 表达式的每次触发时运行 `task`。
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

// 示例：工作日营业时间（UTC）内每 5 分钟执行一次
// run_cron(&"*/5 8-18 * * MON-FRI", || sync_metrics()).await?;
```

`next_after_unix` 在 UTC 下分解 Unix 秒数，不进行时区数据库查找；如果调度按本地时间定义，请将 `after_unix` 按本地 UTC 偏移量进行平移。`core.time` 还附带用于解析和格式化 ISO 8601 / RFC 3339 时间戳的 `Rfc3339Time`（`core.time.rfc3339`），以及用于儒略日历算术的 `core.time.julian`。

### 高精度调度 {#high-precision-scheduling}

对于亚毫秒级截止时间，操作系统定时器的分辨率过于粗糙。请在短时间内使用基于 `Instant` 的自旋循环：

```verum
mount core.intrinsics.platform.spin_hint;
mount core.time.Instant;

fn spin_until(deadline: Instant) {
    while Instant.now() < deadline {
        spin_hint();
    }
}
```

切勿在共享异步执行器工作线程上运行自旋循环——这会饿死其他任务。请通过 `core.async.task.spawn_blocking` 将其卸载到专用线程。

### 管理大量独立截止时间 {#managing-many-independent-deadlines}

当单个调度器需要跟踪数百或数千个独立截止时间（例如逐连接超时或重试队列）时，请使用 `core.collections.heap.{BinaryHeap, Reverse}` 将实现了 `Ord` 的具名记录存入最小堆（元组未实现 `Ord`，且 `Reverse` 的内部字段为私有——请通过 `into_inner()` 提取），并仅为最早到期的条目挂载单个 `sleep_until`：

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

插入新截止时间与弹出下一个到期截止时间的时间复杂度均为 `O(log n)`，无需为每个待处理项派生单独的定时器任务。

### 另请参阅 {#see-also}

- **[time](/zh/docs/stdlib/time)** —— `Duration`、`Instant`、`SystemTime`、`CronExpr`、`Rfc3339Time`。
- **[async → timers](/zh/docs/stdlib/async#timers)** —— `sleep`、`sleep_until`、`timeout`、`TimerInterval`、`Debounce`、`Throttle`。
- **[Nursery](/zh/docs/cookbook/nursery)** —— 如果你的调度需要派生子任务。
