---
title: "Scheduling work with intervals and cron"
description: "Periodic timers (TimerInterval, Interval, AsyncInterval), cron schedules, jitter, and deadline heaps."
---

# Scheduling work with intervals and cron

Periodic work — heartbeats, polling, metrics flushes, and calendar-like
schedules — builds on three timer primitives in `core.async` plus
POSIX 5-field cron expressions in `core.time.cron`:

| Primitive | Module | Tick API | Use when |
|---|---|---|---|
| `TimerInterval` | `core.async.timer` | `async fn tick(&mut self) -> Instant` | Async loops and `select` branches. |
| `Interval` | `core.async.interval` | `fn tick(&mut self) -> Int` (blocking) | Dedicated threads or blocking loops that inspect missed periods. |
| `AsyncInterval` | `core.async.interval` | `Stream<Item = ()>` (`interval(period)`) | Stream pipelines (`StreamExt` combinators). |
| `CronExpr` | `core.time.cron` | `parse(&Text)` + `next_after_unix(Int)` | Wall-clock recurring schedules. |

## Quick Start {#quick-start}

Parse a 5-field POSIX cron expression with `CronExpr.parse` and compute
consecutive scheduled timestamps with `next_after_unix`:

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

### Basic async tick loop

Use `TimerInterval` (`core.async.timer`, also re-exported by
`core.async`) for non-blocking periodic loops:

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

`TimerInterval.tick().await` returns the `Instant` deadline at which
the tick fired and advances the next deadline by `period`. Use
`TimerInterval.immediate(period)` if the first tick should fire
immediately, and `ticker.reset()` to restart the cadence from now.

### Handling missed ticks (blocking `Interval`)

When running a dedicated blocking thread — or when you need to know
exactly how many periods elapsed while the loop was busy — use the
blocking `Interval` from `core.async.interval`. Its `tick()` is
synchronous and returns the number of elapsed periods (`Int`): `1`
when on time, or greater than `1` when the caller fell behind.

There is no `set_missed_tick_behavior` setter; the caller decides
directly whether to skip a backlog, replay each missed period, or
restart the cadence with `reset()`:

```verum
mount core.async.interval.Interval;

fn run_blocking_poller() {
    let mut ticker = Interval.new(100.millis());
    loop {
        let elapsed = ticker.tick();    // 1 when on time, >1 when behind
        if elapsed > 1 {
            // Skip the backlog (handle once), replay `elapsed` ticks in a loop
            // for event-sourcing, or restart the schedule from now:
            ticker.reset();
        }
        poll_once();
    }
}
```

For stream combinators, `core.async.interval.{interval, interval_ms}`
returns an `AsyncInterval` implementing `Stream<Item = ()>`.

### Running several schedules concurrently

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

### With a stop signal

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
            _ = sleep(50.millis()).await => continue,   // quick check of the flag
        }
    }
}
```

### Jittered timers

Thundering herds (many clients reloading at the same moment) overload
downstream servers. Add random jitter around the base interval:

```verum
mount core.async.timer.sleep;
mount core.context.standard.{Logger, Random};

async fn reload_with_jitter() using [Logger, Random] {
    loop {
        // 30s ± 5s of jitter
        let delay_ms = 30_000 + Random.int_range(-5_000, 5_000);
        sleep(delay_ms.millis()).await;
        reload_config().await;
    }
}
```

### Cron schedules

`core.time.cron` (also re-exported from `core.time`) provides a 5-field
POSIX cron parser and evaluator (`CronExpr`, `CronError`). Fields are
`minute hour day-of-month month day-of-week`, supporting `*`, literals,
`a-b`, `a-b/s`, `*/s`, comma lists, case-insensitive `JAN..DEC` and
`SUN..SAT`, and standard vixie-cron OR semantics when both
day-of-month and day-of-week are constrained.

```verum
mount core.async.future.Future;
mount core.async.timer.sleep;
mount core.context.standard.Clock;
mount core.time.{CronError, CronExpr, Duration};

/// Run `task` on every firing of a 5-field UTC cron expression.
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

// Example: every 5 minutes during weekday business hours (UTC)
// run_cron(&"*/5 8-18 * * MON-FRI", || sync_metrics()).await?;
```

`next_after_unix` decomposes Unix seconds in UTC without timezone
database lookups; shift `after_unix` by your local UTC offset if your
schedule is defined in local time. `core.time` also ships
`Rfc3339Time` (`core.time.rfc3339`) for parsing and formatting ISO
8601 / RFC 3339 timestamps, and `core.time.julian` for Julian-day
calendar arithmetic.

### High-precision scheduling

For sub-millisecond deadlines, OS timer resolution is too coarse.
Use an `Instant`-based spin loop in short bursts:

```verum
mount core.intrinsics.platform.spin_hint;
mount core.time.Instant;

fn spin_until(deadline: Instant) {
    while Instant.now() < deadline {
        spin_hint();
    }
}
```

Do not run a spin loop on a shared async executor worker — it starves
other tasks. Offload it to a dedicated thread with
`core.async.task.spawn_blocking`.

### Managing many independent deadlines

When a single scheduler tracks hundreds or thousands of independent
deadlines (such as per-connection timeouts or retry queues), store a
named record implementing `Ord` in a min-heap using
`core.collections.heap.{BinaryHeap, Reverse}` (tuples do not implement
`Ord`, and `Reverse`'s inner field is private — extract it with
`into_inner()`) and arm a single `sleep_until` for the earliest entry:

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

Inserting a new deadline and popping the next due deadline are both
`O(log n)`, without spawning one timer task per pending item.

### See also

- **[time](/docs/stdlib/time)** — `Duration`, `Instant`, `SystemTime`,
  `CronExpr`, `Rfc3339Time`.
- **[async → timers](/docs/stdlib/async#timers)** — `sleep`,
  `sleep_until`, `timeout`, `TimerInterval`, `Debounce`, `Throttle`.
- **[Nursery](/docs/cookbook/nursery)** — if your schedule spawns
  child tasks.
