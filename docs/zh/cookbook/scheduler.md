---
title: "使用 `Interval` 调度任务"
description: "基于节拍的调度、类 cron 周期任务与抖动。"
locale: "zh"
canonicalId: "cookbook/scheduler"
canonicalSha256: "ec4f7b9df97d99a4"
slug: "/zh/docs/cookbook/scheduler"
---

# 使用 `Interval` 进行调度 {#scheduling-with-interval}

周期性工作——心跳检测、轮询、指标刷盘——都构建在 `Interval` 之上。

### 基本节拍循环 {#basic-tick-loop}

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

`ticker.tick().await` 返回一个 `Instant`——节拍触发的时刻。间隔是精确的：即使某次 `tick().await` 晚了 50 ms，下一次节拍仍会按原定计划触发（不会顺延 50 ms）。

### “补齐错过的节拍”行为 {#catch-up-on-missed-ticks-behaviour}

:::caution{title="尚未发布"}
`MissedTickBehavior` 和 `set_missed_tick_behavior` 并不存在——这是实测结果，而非猜测：源码树中出现次数为零。`Interval` 确实存在（`core/async/interval.vr:69`），提供 `new(period)` 与 `tick()`，但其行为不可配置。它的做法是**上报**数量：`tick()` 返回自上次以来经过的周期数——“正常为 1，但如果调用方较慢且错过了一个或多个节拍，则返回更大的值”——从而由调用方决定是补齐执行还是跳过。

```verum
let mut ticker = Interval.new(100.millis());
let missed = ticker.tick();           // 准时为 1，落后时 >1
if missed > 1 { /* 跳过积压，或重放它们——由你决定 */ }
```

下表展示了可配置策略可能呈现的形态。
:::

```verum
let mut ticker = Interval.new(100.millis());
ticker.set_missed_tick_behavior(MissedTickBehavior.Skip);
```

| `MissedTickBehavior` | 当错过多个节拍时的行为 |
|---|---|
| `Burst` | 连续立即触发所有错过的节拍 |
| `Delay` | 跳过错过的节拍，从当前时刻重新计时 |
| `Skip`（默认） | 跳过错过的节拍，保持原始调度节奏 |

对于每个节拍都至关重要的事件溯源场景，选择 `Burst`；对于新鲜度比次数更重要的状态更新场景，选择 `Skip`。

### 并发运行多个调度任务 {#running-several-schedules-concurrently}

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

### 配合停止信号 {#with-stop-signal}

```verum
async fn run_until_stop(stop: Shared<AtomicBool>) using [Logger] {
    let mut ticker = Interval.new(1.secs());
    while !stop.load(MemoryOrdering.Acquire) {
        select {
            _ = ticker.tick().await => do_work().await,
            _ = sleep(50.millis()).await => continue,     // 快速检查标志位
        }
    }
}
```

### 带抖动的定时器 {#jittered-timers}

惊群效应（大量客户端在同一时刻重载配置）会对下游服务器造成冲击。为此可加入抖动：

```verum
async fn reload_with_jitter() using [Logger, Random] {
    let base = 30.secs();
    loop {
        // ±5 秒的抖动
        let jitter_ms = Random.int_range(-5000, 5000);
        sleep(base + jitter_ms.millis()).await;   // 是 `millis`，而非 `milliseconds`
        reload_config().await;
    }
}
```

### 类 Cron 周期调度 {#cron-like-recurrence}

标准库未内置完整的 cron 解析器，但对于简单场景可以这样实现：

```verum
/// 每天在 HH:MM（本地时间）运行 `task`。
async fn daily_at(hour: Int, minute: Int, task: fn() -> Future<()>)
    using [Clock]
{
    loop {
        // `SystemTime` 提供 UNIX_EPOCH / checked_add / checked_sub /
        // duration_since / duration_since_epoch / elapsed /
        // from_timestamp / from_timestamp_millis / now / timestamp /
        // timestamp_millis / timestamp_nanos。它没有 `next_at`，
        // 且 `core/time` 完全不提供日历类型——没有 `Date`、
        // 没有 `DateTime`——因此“下一个 HH:MM”需要你自己基于
        // 纪元秒做算术计算，包括标准库未替你处理的本地偏移与
        // 夏令时问题。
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

### 高精度调度 {#high-precision-scheduling}

对于亚毫秒级调度，`Interval` 受限于操作系统定时器分辨率而不够理想。可在短时间内使用基于 `Instant` 的自旋循环：

```verum
fn spin_until(deadline: Instant) {
    while Instant.now() < deadline { spin_hint(); }
}
```

不要在共享执行器上执行此类操作——这会阻塞工作线程。请为其分配专用线程（`spawn_blocking`）。

### 时间轮 {#timer-wheels}

如果你需要管理成千上万个独立的截止时间（例如 TCP 重传定时器），请参见 `time.TimerWheel`（库级实现）：其插入和到期均为 O(1)，而非每个定时器 O(n)。

### 延伸阅读 {#see-also}

- **[time](/zh/docs/stdlib/time)** — `Duration`、`Instant`、`Interval`。
- **[async → 定时器](/zh/docs/stdlib/async#timers)** — `sleep`、`timeout` 等。
- **[Nursery](/zh/docs/cookbook/nursery)** — 如果你的调度任务需要派生子任务。
