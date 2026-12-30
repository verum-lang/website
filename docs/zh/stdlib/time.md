---
sidebar_position: 2
title: "time（时间）"
description: "Duration、Instant、SystemTime、RFC 3339、cron、时长解析与儒略日 —— 单调时间与挂钟时间。"
status: partial
status_detail: "解释器一致性测试已通过 duration_parse、system_time、rfc3339、interval 与 cron（stable）；duration、julian 与 stopwatch 具有 partial 覆盖率；instant 与 mod 在 INVENTORY.md 中仍为 unverified。"
locale: "zh"
canonicalId: "stdlib/time"
canonicalSha256: "c4d69a8a05d28ac7"
slug: "/zh/docs/stdlib/time"
---

# `core.time` —— 时长、时间点与日历 {#core-time-durations-instants-calendars}

单调时间（`Instant`）、挂钟时间（`SystemTime`）、有符号纳秒时长（`Duration`）、RFC 3339 时间戳、POSIX crontab 调度、人类可读时长解析以及儒略日转换。`core.time` 位于 **Ring 2（`data`）**；重复定时器（`Interval` 与 `AsyncInterval`）位于 [`core.async.interval`](/zh/docs/stdlib/async#timers)（Ring 3），因为 `AsyncInterval` 实现了 `Stream`。

| 文件 | 内容说明 |
|---|---|
| `duration.vr` | `Duration` —— 有符号纳秒时间跨度 + 整数后缀构造器 |
| `duration_parse.vr` | 人类可读时长字符串解析器（`"1h30m"`、`"500ms"`、ISO 8601 `"PT…"`） |
| `instant.vr` | `Instant` —— 单调时间点 |
| `stopwatch.vr` | `Stopwatch` —— 可暂停单调秒表（`start`、`stop`、`lap`、`elapsed`、`restart`） |
| `system_time.vr` | `SystemTime`、`SystemTimeError`、Unix 纪元辅助函数（`now_unix_*`、`epoch_seconds`） |
| `rfc3339.vr` | RFC 3339 时间戳解析器与格式化输出器 |
| `cron.vr` | POSIX 5 字段 crontab 解析器与下次触发调度器 |
| `julian.vr` | 儒略日 ↔ Unix / 格里高利历转换（Richards 1998） |
| `mod.vr` | `Time` 命名空间与重导出 |

## 快速开始 {#quick-start}

```verum
mount core.time.{Duration, Instant};
mount core.time.rfc3339.{parse as parse_rfc3339, format_rfc3339};
mount core.time.duration_parse.{parse as parse_duration};

fn main() {
    let budget: Duration = parse_duration(&"250ms").unwrap();
    assert_eq(budget.as_millis(), 250);

    let started = Instant.now();
    let elapsed = started.elapsed();
    assert(elapsed.as_nanos() >= 0);

    let ts = parse_rfc3339(&"2026-06-15T12:30:00Z").unwrap();
    assert_eq(format_rfc3339(&ts), "2026-06-15T12:30:00Z");
}
```

### 选择时间类型 {#choosing-a-time-type}

| 需求 | 使用 | 时钟保证 |
|---|---|---|
| 时间跨度、超时或算术差值 | `Duration`（`core.time`） | 有符号纳秒（`Int`）；可使用 `core.time.duration_parse.parse` 解析人类可读字符串 |
| 测量耗时延迟或截止期限 | `Instant` / `Stopwatch` | 单调递增 —— 不会因 NTP/DST 校时而倒退 |
| 用于日志或存储的挂钟时间戳 | `SystemTime` / `core.time.rfc3339` | 民用 UTC / Unix 纪元；可能会随系统时钟同步而调整 |
| 周期性日历调度（`0 9 * * 1-5`） | `CronExpr`（`core.time.cron`） | 纯 UTC 5 字段 POSIX crontab 下次触发计算 |
| 历史日期 / SQLite `julianday` | `core.time.julian` | 外推格里高利历 ↔ 儒略日 / 简化儒略日 |
| 异步周期滴答流 | [`core.async.interval`](/zh/docs/stdlib/async#timers) | 在 Ring 3 异步执行器上实现 `Stream` |

## 模块状态 {#module-status}

每个 `core.time.*` 模块都带有明确的一致性状态标识——其契约与 [`core.base`](./base.md#module-status) 及 [`core.collections`](./collections.md#module-status) 相同。状态行是该模块公开 API 在 Tier 0（解释器）与 Tier 1（AOT）下由 `core-tests/time/<module>/` 测试得到的真值表。两个层级之间的结果不一致本身即视为测试失败。

| 状态 | 含义 |
|---|---|
| **complete** | 满足 **stable** 的全部要求，并达到一致性清单为其最高评级设定的覆盖标准：代数定律由基于属性的测试锁定、跨标准库集成已验证，且模块的审计发现均已落地或完成分流。**stable** 模块在这些条件落地后方能晋升为 **complete**——二者并非同义词。 |
| **stable** | 每个公开方法均在解释器与 AOT 下完成一致性测试；代数定律已锁定。 |
| **partial** | 部分子集已稳定；其余部分受上游缺陷阻塞，并在各模块中记录。 |
| **regression-only** | 测试受限于语言级缺陷（跨模块辅助函数调用时的函数 ID 重映射、归档驱动的 `monotonic_nanos` 解析等）。 |
| **undocumented** | 基于源码的快照；尚无运行时一致性测试覆盖。 |
| **unverified** | 一致性测试套件尚未针对该模块运行，因此该行不代表任何实测结果。与 **undocumented** 的区别在于：该模块**已经**接入 `core-tests/`，但自活跃性检查开始要求记录结果以来尚未记录过测试结果。 |

| 模块 | 状态 | 一致性测试套件 |
|---|---|---|
| `duration.vr` | **partial** | [core-tests/time/duration](https://github.com/verum-lang/verum/tree/main/core-tests/time/duration) —— 基于记录类型的构造器/访问器、有符号分解、负数 `Debug` 输出以及 `Int.MIN × -1` 乘法保护均已有回归测试覆盖。记录排序与测试流水线 `d / Int` 仍为已记录的限制。更广泛的原生后端重新验证尚待完成。 |
| `duration_parse.vr` | **stable** | [core-tests/time/duration_parse](https://github.com/verum-lang/verum/tree/main/core-tests/time/duration_parse) —— 在解释器下通过，覆盖人类可读与 ISO 8601 时长解析及结构化错误路径；更广泛的 AOT 对等验证仍在跟进中。 |
| `instant.vr` | **unverified** | [core-tests/time/instant](https://github.com/verum-lang/verum/tree/main/core-tests/time/instant) —— `Instant.now` 与 `Time.monotonic` 使用 `core.intrinsics.runtime.time.monotonic_nanos`。有符号算术与记录往返已有针对性对照测试；记录排序仍被锁定。该时钟是进程相对的，因此减法对照测试必须从非零起点开始。 |
| `stopwatch.vr` | **partial** | [core-tests/time/stopwatch](https://github.com/verum-lang/verum/tree/main/core-tests/time/stopwatch) —— 基于 `monotonic_nanos` 与 `Duration` 的跨平台 `Stopwatch`，覆盖 `new`、`started`、`stopped`、`start`、`stop`、`reset`、`restart`、`elapsed`、`lap` 与 `is_running`。 |
| `system_time.vr` | **stable** | [core-tests/time/system_time](https://github.com/verum-lang/verum/tree/main/core-tests/time/system_time) —— 带进位规范化且保持 `nanos ∈ [0, 1e9)` 的有符号 `checked_add`/`checked_sub`、以 `Maybe.None` 表示 `Int64` 溢出而纪元前时间戳依然有效的有符号时间线语义（与 `from_timestamp(-100)` 一致），以及 `from_timestamp_millis` 中对负输入的向下取整规范化。记录排序仍为已知限制。 |
| `rfc3339.vr` | **stable** | [core-tests/time/rfc3339](https://github.com/verum-lang/verum/tree/main/core-tests/time/rfc3339) —— 解释器覆盖范围包括 UTC 与带偏移量格式化、1970 年之前的欧几里得天数拆分以及往返解析。 |
| `cron.vr` | **stable** | [core-tests/time/cron](https://github.com/verum-lang/verum/tree/main/core-tests/time/cron) —— 解释器覆盖范围包括 `decompose` 的向下取整语义以及纪元前时间点的分钟对齐。 |
| `julian.vr` | **partial** | [core-tests/time/julian](https://github.com/verum-lang/verum/tree/main/core-tests/time/julian) —— 纯 `Int`/`Float` 历法转换在解释器下通过，并在 AOT 下覆盖了几乎全部用例。 |
| `mod.vr` | **unverified** | [core-tests/time/mod](https://github.com/verum-lang/verum/tree/main/core-tests/time/mod) —— 针对性解释器对照测试覆盖了负休眠时长、实时时钟构造器/访问器往返以及单调时钟/`Instant` 区间界定。 |

解释器覆盖范围与原生后端覆盖范围是分开统计的。各模块的审计记录了待完成的原生检查，包括字节切片遍历和基于方法分派的路径。解释器达到 `stable` 并不代表已具备 AOT 对等性；晋升至 `complete` 需要满足[状态约定](./status-convention.md)中定义的覆盖要求。

状态表代表运行时实测真值，而非文件中的 `lifecycle` 注解：`@arch_module(...)` 中的 `lifecycle: Lifecycle.Definition` 是源码模块的生命周期声明，而上表记录了运行时当前实际交付的能力。当二者出现分歧时，调用方应以上表为准。

---

## `Duration` {#duration}

纳秒级分辨率的时间跨度。

### 构造 {#construction}

```verum
Duration.new(secs: Int, nanos: Int) -> Duration
```

| 构造器 | 简短别名 | 含义 |
|---|---|---|
| `Duration.zero()` | — | 零长度时长（`0 ns`） |
| `Duration.max_value()` | — | 最大可表示有符号时长（`Int.max_value()` ns） |
| `Duration.from_nanos(n)` | `Duration.nanos(n)` | `n` 纳秒（有符号） |
| `Duration.from_micros(n)` | `Duration.micros(n)` | `n` 微秒（有符号） |
| `Duration.from_millis(n)` | `Duration.millis(n)` | `n` 毫秒（有符号） |
| `Duration.from_secs(n)` | `Duration.secs(n)` | `n` 秒（有符号） |
| `Duration.from_minutes(n)` | `Duration.mins(n)` | `n` 分钟（有符号） |
| `Duration.from_hours(n)` | `Duration.hours(n)` | `n` 小时（有符号） |
| `Duration.from_days(n)` | — | `n` 个 24 小时制天数（有符号） |
| `Duration.from_weeks(n)` | — | `n` 个 7 天制周数（有符号） |
| `Duration.from_secs_f64(f)` | — | 向零截断至纳秒的小数秒 |

`Duration` 是**有符号的**，并且每个构造器都保留符号：`Duration.from_nanos(-1).as_nanos()` 的结果是 `-1`，而非零。减法会保留负结果而不是将其钳制为零——若希望钳制到零，请使用 `saturating_sub`。这一设计使得 `duration_parse.parse(&Text.from("-15m"))` 能够表示回退十五分钟，与 Go、Java 和 C++ 的语义一致，而不同于 Rust。

`Duration.zero()` 与 `Duration.max_value()` 是静态方法（不存在 `Duration.ZERO` 或 `Duration.MAX` 关联常量）。简短构造器（`Duration.nanos`、`.micros`、`.millis`、`.secs`、`.mins`、`.hours`）直接委托至与其 `from_*` 对应项相同的底层表示。

### 字面量语法糖（适用于任意整数） {#literal-sugar-on-any-integer}

```verum
5.nanos()       5.micros()      5.millis()
5.secs()        5.mins()        5.hours()
// 该系列刻意止步于 `hours`：它精确镜像 `Duration` 自身的简短构造器，
// 不设同义词。对于更长的跨度，请直接写出构造器名称——
// `Duration.from_days(5)`、`Duration.from_weeks(2)`。
```

### 检查 {#inspection}

```verum
d.as_nanos() -> Int        d.as_micros() -> Int
d.as_millis() -> Int       d.as_secs() -> Int
d.as_minutes() -> Int      d.as_hours() -> Int
d.as_days() -> Int         d.as_weeks() -> Int
d.as_secs_f64() -> Float
d.subsec_nanos() -> Int    d.subsec_micros() -> Int    d.subsec_millis() -> Int
d.is_zero() -> Bool
```

### 算术运算 {#arithmetic}

```verum
d + d2        d - d2        d * n         d / n
d.checked_add(d2) / checked_sub / checked_mul / checked_div -> Maybe<Duration>
d.saturating_add(d2) / saturating_sub / saturating_mul
// 缩放因子为 `Int`。不提供浮点倍率乘法，也不提供 `saturating_div`：
// 除法仅在除数为零时才会失败，而 `checked_div` 已对此作出报告。
```

实现了 `PartialEq`、`Eq`、`PartialOrd`、`Ord`、`Default`、`Clone`、`Copy`、`Hash`、`Debug` 与 `Display`（并公开了 `public nanos: Int` 以及单位换算常量 `NANOS_PER_MICRO`、`NANOS_PER_MILLI`、`NANOS_PER_SEC`、`NANOS_PER_MIN`、`NANOS_PER_HOUR`、`MILLIS_PER_SEC`、`MICROS_PER_SEC`）。所有纯 `Duration` 构造器、单位访问器、`is_zero()` 以及 `checked_*` / `saturating_*` 算术方法均声明为 `pure fn`，因此可以直接组合在 `Maybe.and_then` 等同步组合子中，而不会触发 `excludes {Async}` 约束错误。

---

## `Instant` —— 单调时间 {#instant-monotonic-time}

始终向前推进，不受挂钟调整（NTP、夏令时、手动修改系统时间）的影响。用于测量经过的时间间隔。

```verum
Instant.now() -> Instant

i.elapsed() -> Duration                 // 自该时间点以来经过的时长
i.duration_since(earlier) -> Maybe<Duration>   // 若 i < earlier 则返回 None
i.saturating_duration_since(earlier) -> Duration  // 若 i < earlier 则返回零

i.checked_add(duration) -> Maybe<Instant>
i.checked_sub(duration) -> Maybe<Instant>
Instant.from_nanos(nanos) -> Instant     i.as_nanos() -> Int
i + duration        i - duration        i - other -> Duration
i < other    i == other                   // 比较
```

`Instant` 实现了 `PartialEq`、`Eq`、`PartialOrd`、`Ord`、`Clone`、`Copy`、`Hash`、`Debug` 与 `Display`（以及 `Sub<Instant, Output = Duration>`）。
挂载 `core.base.protocols.Ord` 即可使用 `cmp` 比较两个时间点。对于 `early = Instant.from_nanos(17)` 与 `late = Instant.from_nanos(43)`，`early.cmp(&late)` 返回 `Ordering.Less`。交换参数顺序则返回 `Ordering.Greater`。将时间点与其自身比较返回 `Ordering.Equal`。

### 典型计时用法 {#typical-measurement}

```verum
let start = Instant.now();
do_work();
let elapsed = start.elapsed();
print(f"took {elapsed.as_millis()} ms");
```

---

## `Stopwatch` —— 可暂停单调计时 {#stopwatch}

跨平台单调秒表，遵循与 `Instant` 和 `Duration` 相同的单一声明模式。时钟读取委托给 `core.intrinsics.runtime.time.monotonic_nanos`，经过的时间跨度返回规范的 `Duration` 值。实现了 `Clone` 与 `Copy`。

```verum
mount core.time.{Stopwatch, Duration};

Stopwatch.new() -> Stopwatch        // 创建时即处于运行状态
Stopwatch.started() -> Stopwatch    // new() 的显式别名
Stopwatch.stopped() -> Stopwatch    // 创建时处于暂停状态，初始值为 0 ns

sw.start()                          // 恢复计时（若已在运行则为空操作）
sw.stop()                           // 暂停计时，保留已累计的经过时间
sw.reset()                          // 清零经过时间并停止
sw.restart()                        // 清零经过时间并立即开始
sw.elapsed() -> Duration            // 总累计时长 + 当前运行阶段时长
sw.lap() -> Duration                // 返回经过时间并清零计时器（保持运行状态）
sw.is_running() -> Bool
```

```verum
mount core.time.{Stopwatch, Duration};

fn measure_phases() -> (Duration, Duration) {
    let mut sw = Stopwatch.started();
    let phase1 = sw.lap();
    sw.stop();
    let paused = sw.elapsed();
    sw.start();
    let phase2 = sw.elapsed();
    assert(paused >= Duration.zero());
    (phase1, phase2)
}
```

---

## `SystemTime` —— 挂钟时间 {#systemtime-wall-clock-time}

与真实世界的时间绑定，受系统时钟调整（NTP、夏令时、闰秒）影响。

```verum
SystemTime.now() -> SystemTime
SystemTime.UNIX_EPOCH() -> SystemTime    // 1970-01-01T00:00:00Z（静态函数）
SystemTime.from_timestamp(secs: Int) -> SystemTime
SystemTime.from_timestamp_millis(ms: Int) -> SystemTime

t.duration_since(&earlier) -> Result<Duration, SystemTimeError>
t.duration_since_epoch() -> Duration
t.elapsed() -> Result<Duration, SystemTimeError>
t.timestamp() -> Int                     // 整 Unix 秒数
t.timestamp_millis() -> Int              // Unix 毫秒数
t.timestamp_nanos() -> Int               // Unix 纳秒数
t.checked_add(duration) -> Maybe<SystemTime>
t.checked_sub(duration) -> Maybe<SystemTime>
t + duration        t - duration
t < other    t == other

type SystemTimeError is
    | WentBackwards(Duration)      // `earlier` 晚于 `self`
    | Overflow;                    // 该时间跨度无法装入 Int64 纳秒范围

err.duration() -> Duration         // 回退的时长；对于 `Overflow` 返回零
```

`core.time.system_time` 还导出了用于获取挂钟 Unix 时间戳的自由便捷函数：`now_unix_ns()`、`now_unix_us()`、`now_unix_ms()`、`now_unix_s()` 与 `epoch_seconds()`（`now_unix_s()` 的别名）。

### Unix 纪元辅助用法 {#unix-epoch-helper}

```verum
let now = SystemTime.now();
let unix_ms = now.duration_since(&SystemTime.UNIX_EPOCH())
    .unwrap_or(Duration.zero())
    .as_millis();
```

### 何时使用哪种时间类型 {#when-to-use-which}

| 需求 | 使用 |
|---|---|
| 测量耗时 | `Instant` |
| 暂停 / 恢复 / 分段（lap）计时 | `Stopwatch` |
| 调度未来任务 | `Instant.now() + duration` |
| 日志或用户界面显示的时间戳 | `SystemTime` |
| 与文件系统 `mtime` 比较 | `SystemTime` |
| 作为持久化记录存储 | `SystemTime`（转换为 UNIX 纪元时间戳） |

---

## 休眠 {#sleep}

```verum
Time.sleep(duration)                            // 阻塞式
Time.sleep_ms(ms)                               Time.sleep_secs(secs)

sleep(duration).await                            // 异步（来自 core.async）
sleep_until(instant).await
```

---

## 重复定时间隔（`core.async.interval`） {#repeating-intervals-core-async-interval}

`Interval`（阻塞式 `tick() -> Int`）与 `AsyncInterval`（`Item = ()` 的 `Stream`）位于 **`core.async.interval`**（Ring 3），而非 `core.time`，因为 `AsyncInterval` 依赖 `core.async.poll` 与 `core.async.stream`。

```verum
mount core.async.interval.{Interval, AsyncInterval, interval, interval_ms};
```

完整 API 参考以及 `core.async.interval.Interval`、`core.async.interval.AsyncInterval`、`core.async.timer.TimerInterval` 与 `core.async.stream.StreamInterval` 的对比表请参阅 **[`core.async` → 定时器与间隔](/zh/docs/stdlib/async#timers)**。

---

## `Time` 命名空间 {#time-namespace}

便捷静态方法集合。挂钟时间刻意未置于此处：它是一项能力，须通过 `Clock` 上下文获取，而非任何代码都能调用的静态方法。如需单调时间点，请使用 `Instant.now()`。

```verum
Time.now() -> Duration                  // 单调时间，自纪元起
Time.monotonic() -> Int                 // 原始纳秒数
Time.sleep(duration)
Time.sleep_ms(ms)                       Time.sleep_secs(secs)
```

---

## 底层内建原语 {#low-level-intrinsics}

这些 `@requires_runtime` 内建原语位于 `core.intrinsics.runtime.time`（未从 `core.time` 重导出），用于支撑上层的 `Instant`、`SystemTime`、`Stopwatch` 与 `Time` API：

```verum
mount core.intrinsics.runtime.time.{
    monotonic_nanos,
    realtime_nanos,
    realtime_secs,
    sleep_ms,
    sleep_ns,
};

// monotonic_nanos() -> UInt64           // CLOCK_MONOTONIC / 等价实现
// realtime_nanos() -> UInt64            // CLOCK_REALTIME / 等价实现
// realtime_secs() -> Int64
// sleep_ms(ms: UInt64) / sleep_ns(ns: UInt64)
```

---

## 日志时间戳 {#timestamps-for-logs}

常见惯用法——同时记录绝对时间与单调耗时：

```verum
type LogLine is {
    wall_time: SystemTime,
    elapsed_ms: Int,
    message: Text,
};

fn now_line(msg: Text, program_start: Instant) -> LogLine {
    LogLine {
        wall_time: SystemTime.now(),
        elapsed_ms: program_start.elapsed().as_millis(),
        message: msg,
    }
}
```

---

## `rfc3339` —— ISO 8601 时间戳 {#rfc3339-iso-8601-timestamps}

```verum
mount core.time.rfc3339.{Rfc3339Time, parse, format_utc, format_with_offset};

// 解析。
let t = parse(&Text.from("2026-04-22T14:30:00.123Z")).unwrap();
assert_eq(t.unix_seconds, 1_776_868_200);
assert_eq(t.nanos, 123_000_000);
assert_eq(t.offset_minutes, 0);

// 格式化。
let s = format_utc(t.unix_seconds, t.nanos);
let tz = format_with_offset(t.unix_seconds, 0, 180);  // +03:00
```

完整的 RFC 3339 文法实现，采用 Howard Hinnant 的 civil-from-days 日期算术（不依赖外部数学内建原语）。支持不区分大小写的 `T` / `Z` 分隔符、兼容用空格替代 `T`、纳秒精度小数部分（补齐或截断至 9 位数字）；解析时保留偏移量，并将其应用以将 `unix_seconds` 换算为真正的 UTC 时间。`core.time.rfc3339` 还导出了 `format_utc_with_nanos`、`format_iso8601_basic`、`now_utc`、`add_seconds` 与 `diff_seconds`。`Rfc3339Time` 派生了 `Eq`、`Clone` 与 `Debug`，且 `Rfc3339Error`（`Malformed(Text) | InvalidField(Text) | OutOfRange(Text)`）实现了 `Display`、`Debug`、`PartialEq` 与 `Eq`。解析时接受 2012 年前的 `:60` 闰秒，并在输出的 unix 秒数中折叠为 `:59`。

## `cron` —— crontab 表达式求值器 {#cron-crontab-expression-evaluator}

```verum
mount core.time.cron.{CronExpr, CronError};

let c = CronExpr.parse(&Text.from("*/5 8-18 * * MON-FRI"))?;
let next_unix = c.next_after_unix(now_unix)?;
```

格式错误的调度表达式会返回 `CronError`（`WrongFieldCount(Int) | InvalidField(Text) | ValueOutOfRange(Text)`，实现了 `Display`、`Debug`、`PartialEq` 与 `Eq`）。

解析 POSIX 5 字段 crontab：

```
┌─── minute (0-59)
│ ┌── hour (0-23)
│ │ ┌─ day-of-month (1-31)
│ │ │ ┌ month (1-12; JAN-DEC)
│ │ │ │ ┌ day-of-week (0-6; SUN-SAT)
│ │ │ │ │
* * * * *
```

支持全部语法形式（`*`、字面量、`a-b`、`a-b/s`、`*/s`、`a,b,c`）、不区分大小写的 `JAN..DEC` / `SUN..SAT` 别名，以及当月份日期（DOM）与星期几（DOW）同时被显式约束时的 vixie-cron“或”语义（自 Paul Vixie 1987 年重写以来的默认 cron 行为）。

`next_after_unix` 采用最粗粒度字段跳转调度，当距离匹配点很远时，可将最坏情况下的扫描从逐分钟降为逐月。内置 8 年搜索上限，用于防止对永不触发的病态表达式进行无止境搜索。

---

## `duration_parse` —— 人类可读的时长字符串 {#durationparse-human-readable-duration-strings}

```verum
mount core.time.duration_parse;

let d: Duration = duration_parse.parse(&Text.from("1h30m"))?;       // 1 小时 + 30 分钟
let t: Duration = duration_parse.parse(&Text.from("500ms"))?;       // 500 毫秒
let f: Duration = duration_parse.parse(&Text.from("1.5s"))?;        // 1.5 秒
let n: Duration = duration_parse.parse(&Text.from("-15m"))?;        // 负时间跨度
let i: Duration = duration_parse.parse(&Text.from("PT1H30M"))?;     // ISO 8601
```

可识别两种文法：

| 形式 | 示例 | 说明 |
|------|------|------|
| 紧凑 Go 风格 | `1h30m`、`500ms`、`2h 30m` | 允许空白符；支持小数 |
| ISO 8601 时长 | `PT1H30M`、`P1D`、`PT0.5S` | 跨语言配置文件 |

### 支持的单位 {#supported-units}

| 单位 | 后缀 | 示例 |
|------|------|------|
| 纳秒 | `ns` | `100ns` |
| 微秒 | `us` / `µs` | `250us` |
| 毫秒 | `ms` | `500ms` |
| 秒 | `s` | `30s` |
| 分钟 | `m` | `5m` |
| 小时 | `h` | `2h` |
| 天 | `d` | `7d` |
| 周 | `w` | `1w` |

用于配置文件（`timeout = "30s"`）、CLI 标志（`--interval 5m`）和调度器 API。超过 `MAX_DURATION_INPUT_BYTES`（`256`）的输入会在解析前被拒绝。`DurationParseError`（`Empty | Malformed(Text) | UnknownUnit(Text) | Overflow | InputTooLong { public limit_bytes: Int }`）实现了 `Display`、`Debug`、`PartialEq` 与 `Eq`；拼写错误会显式报告为 `DurationParseError.UnknownUnit`，而不会静默回退为默认值。

## `julian` —— 儒略日 ↔ Unix / 格里高利历 {#julian-julian-day-unix-gregorian}

```verum
mount core.time.julian;
```

儒略日（JD）是自公元前 4713 年 1 月 1 日（外推儒略历）UTC 正午以来的连续天数计数。SQLite 的 `julianday(...)` / `strftime('%J', ...)` 以该形式存储时间戳；天文学和星历计算也使用它。

### 纪元常量 {#epoch-constants}

| 常量 | 值 | 参考基准 |
|------|----|----------|
| `JD_UNIX_EPOCH` | 2440587.5 | 1970-01-01 00:00 UTC |
| `JD_J2000` | 2451545.0 | 2000-01-01 12:00 UTC |
| `JD_MJD_EPOCH` | 2400000.5 | 简化儒略日基准（1858-11-17） |
| `SECS_PER_DAY` / `MILLIS_PER_DAY` | `86_400` / `86_400_000` | 整数日换算常量（`Float64` 对应 `SECS_PER_DAY_F`、`MILLIS_PER_DAY_F`） |

### 转换接口 {#conversion-surface}

```verum
public fn julian_from_unix_ms(ms: Int64) -> Float64;
public fn unix_ms_from_julian(jd: Float64) -> Int64;
public fn julian_from_unix_secs(s: Int64) -> Float64;
public fn unix_secs_from_julian(jd: Float64) -> Int64;

public fn julian_from_ymd(year: Int, month: Int, day: Int) -> Float64;
public fn ymd_from_julian(jd: Float64) -> (Int, Int, Int);

public fn time_fraction_from_hms(hour: Int, min: Int, sec: Int, ms: Int) -> Float64;
public fn hms_from_julian(jd: Float64) -> (Int, Int, Int, Int);  // (h, m, s, ms)

public fn julian_from_gregorian(y: Int, mo: Int, d: Int,
                                h: Int, mi: Int, s: Int, ms: Int) -> Float64;
public fn gregorian_from_julian(jd: Float64)
    -> (Int, Int, Int, Int, Int, Int, Int);  // (y, mo, d, h, mi, s, ms)

public fn mjd_from_julian(jd: Float64) -> Float64;
public fn julian_from_mjd(mjd: Float64) -> Float64;
```

算法源自 Richards（*Mapping Time*，1998）。整数日部分采用整数算术；仅一天中的小数时间部分使用 `Float64`——`Float64` 的 53 位尾数在 1970 年前后 ±8000 万年范围内均可无损保持毫秒级分辨率。

---

## 已知限制 {#open-defects}

`Duration` 是有符号的：`Duration.nanos(-1).as_nanos()` 与 `Duration.from_nanos(-1).as_nanos()` 均返回 `-1`，并且 `duration_parse.parse(&Text.from("-15m"))` 接受负时间跨度。`duration_since` 在超出 `Int64` 纳秒范围时会报告 `Overflow`，而不是对结果回绕。其余限制如下表所示。

| 模块 | 当前限制 | 备注 |
|---|---|---|
| `cron.vr` | 不支持 vixie-cron 扩展语法（`@hourly`/`W`/`L`/`#n`）。 | 仅解析标准 5 字段 POSIX crontab 表达式。 |

## 另见 {#see-also}

- **[async → 定时器](/zh/docs/stdlib/async#timers)** —— `sleep`、`timeout`、`Interval`。
- **[intrinsics](/zh/docs/stdlib/intrinsics)** —— `monotonic_nanos`、`rdtsc`、`rdtscp`。
- **[sys](/zh/docs/stdlib/sys)** —— 平台 `clock_gettime` / libSystem 等价接口。
- **[`stdlib/database`](/zh/docs/stdlib/database)** —— 原生 SQLite 使用 `julian` 处理 `julianday(...)` / `date(...)` 时间戳。
