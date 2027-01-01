---
sidebar_position: 2
title: time
description: Duration, Instant, SystemTime, RFC 3339, cron, duration parsing, and Julian Day — monotonic and wall-clock time.
status: partial
status_detail: "Interpreter conformance tests pass for duration_parse, system_time, rfc3339, interval, and cron (stable); duration, julian, stopwatch, instant, and mod carry measured partial interpreter coverage, while native AOT parity is tracked separately."
---

# `core.time` — Durations, instants, calendars

Monotonic time (`Instant`), wall-clock time (`SystemTime`), signed
nanosecond durations (`Duration`), RFC 3339 timestamps, POSIX crontab
scheduling, human-readable duration parsing, and Julian Day conversions.
`core.time` sits in **Ring 2 (`data`)**; repeating timers (`Interval` and
`AsyncInterval`) live in [`core.async.interval`](/docs/stdlib/async#timers)
(Ring 3) because `AsyncInterval` implements `Stream`.

| File | What's in it |
|---|---|
| `duration.vr` | `Duration` — signed nanosecond time span + postfix `Int` constructors |
| `duration_parse.vr` | Human-readable duration string parser (`"1h30m"`, `"500ms"`, ISO 8601 `"PT…"`) |
| `instant.vr` | `Instant` — monotonic point in time |
| `stopwatch.vr` | `Stopwatch` — pausable monotonic stopwatch (`start`, `stop`, `lap`, `elapsed`, `restart`) |
| `system_time.vr` | `SystemTime`, `SystemTimeError`, Unix epoch helpers (`now_unix_*`, `epoch_seconds`) |
| `rfc3339.vr` | RFC 3339 timestamp parser and printer |
| `cron.vr` | POSIX 5-field crontab parser and next-fire scheduler |
| `julian.vr` | Julian Day ↔ Unix / Gregorian conversions (Richards 1998) |
| `mod.vr` | `Time` namespace + re-exports |

## Quick start {#quick-start}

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

### Choosing a time type {#choosing-a-time-type}

| Need | Use | Clock guarantee |
|---|---|---|
| Time span, timeout, or arithmetic delta | `Duration` (`core.time`) | Signed nanoseconds (`Int`); parse human strings with `core.time.duration_parse.parse` |
| Measure elapsed latency or deadlines | `Instant` / `Stopwatch` | Monotonic — never jumps backwards on NTP/DST changes |
| Wall-clock timestamp for logs or storage | `SystemTime` / `core.time.rfc3339` | Civil UTC / Unix epoch; may adjust on clock sync |
| Recurring calendar schedule (`0 9 * * 1-5`) | `CronExpr` (`core.time.cron`) | Pure UTC 5-field POSIX crontab next-fire calculation |
| Historical dates / SQLite `julianday` | `core.time.julian` | Proleptic Gregorian ↔ Julian Day / Modified Julian Day |
| Async periodic tick stream | [`core.async.interval`](/docs/stdlib/async#timers) | Implements `Stream` on Ring 3 async executors |

## Module status

Each `core.time.*` module carries an explicit conformance status — same
contract as [`core.base`](./base.md#module-status) and
[`core.collections`](./collections.md#module-status). The status row is
the truth-table over the module's public API exercised by
`core-tests/time/<module>/` under both Tier 0 (interpreter) and Tier 1
(AOT). Disagreement between tiers is itself a test failure.

| Status | Meaning |
|---|---|
| **complete** | Everything **stable** requires, plus the coverage bar the conformance inventory sets for its top mark: algebraic laws pinned by property tests, cross-stdlib integration verified, and the module's audit findings landed or routed. A **stable** module graduates to **complete** when those land — the two are not synonyms. |
| **stable** | Every public method conformance-tested under interp + AOT; algebraic laws pinned. |
| **partial** | Subset stable; remainder gated by upstream defects, documented per-module. |
| **regression-only** | Tests gate on language-level defects (function-id remap on cross-module helper calls, archive-driven `monotonic_nanos` resolution, …). |
| **undocumented** | Snapshot from source; no runtime conformance pin yet. |
| **unverified** | The conformance suite has not been run against this module, so nothing on its row is a measurement. Distinct from **undocumented**: the module IS routed into `core-tests/`, but no result has been recorded since the liveness check that began demanding one. |

| Module | Status | Conformance suite |
|---|---|---|
| `duration.vr` | **partial** | [core-tests/time/duration](https://github.com/verum-lang/verum/tree/main/core-tests/time/duration) — record-based constructors/accessors, signed decomposition, negative Debug output and the `Int.MIN × -1` multiplication guard have regression coverage. Sorting records and test-pipeline `d / Int` remain pinned limitations. Broader native revalidation is pending. |
| `duration_parse.vr` | **stable** | [core-tests/time/duration_parse](https://github.com/verum-lang/verum/tree/main/core-tests/time/duration_parse) — passes under the interpreter and covers human-readable and ISO 8601 duration parsing along with structured error paths; broader AOT parity validation remains tracked. |
| `instant.vr` | **partial** | [core-tests/time/instant](https://github.com/verum-lang/verum/tree/main/core-tests/time/instant) — `Instant.now` and `Time.monotonic` use `core.intrinsics.runtime.time.monotonic_nanos`. Signed arithmetic, elapsed-time checks, and record round-trips pass under the interpreter; saturation edge cases and record sorting remain tracked separately. |
| `stopwatch.vr` | **partial** | [core-tests/time/stopwatch](https://github.com/verum-lang/verum/tree/main/core-tests/time/stopwatch) — cross-platform `Stopwatch` backed by `monotonic_nanos` and `Duration`, covering `new`, `started`, `stopped`, `start`, `stop`, `reset`, `restart`, `elapsed`, `lap`, and `is_running`. |
| `system_time.vr` | **stable** | [core-tests/time/system_time](https://github.com/verum-lang/verum/tree/main/core-tests/time/system_time) — carry-normalised signed `checked_add`/`checked_sub` preserving `nanos ∈ [0, 1e9)`, signed-timeline semantics where `Maybe.None` signals `Int64` overflow while pre-epoch timestamps remain valid (consistent with `from_timestamp(-100)`), and floor-normalised negative inputs in `from_timestamp_millis`. Record sorting remains a known limitation. |
| `rfc3339.vr` | **stable** | [core-tests/time/rfc3339](https://github.com/verum-lang/verum/tree/main/core-tests/time/rfc3339) — interpreter coverage includes UTC and offset formatting, Euclidean pre-1970 day splitting, and round-trip parsing. |
| `cron.vr` | **stable** | [core-tests/time/cron](https://github.com/verum-lang/verum/tree/main/core-tests/time/cron) — interpreter coverage includes the floor semantics of `decompose` and minute alignment for instants before the epoch. |
| `julian.vr` | **partial** | [core-tests/time/julian](https://github.com/verum-lang/verum/tree/main/core-tests/time/julian) — pure `Int`/`Float` calendar conversions pass under the interpreter and cover nearly all cases under AOT. |
| `mod.vr` | **partial** | [core-tests/time/mod](https://github.com/verum-lang/verum/tree/main/core-tests/time/mod) — focused interpreter controls cover negative sleep durations, live-clock constructor/accessor round-trips, and monotonic/`Instant` bracketing; formatting edge cases remain tracked separately. |

Interpreter coverage and native coverage are separate. The per-module audits
record pending native checks, including byte-slice and method-dispatch paths.
A `stable` interpreter result does not establish AOT parity; promotion to
`complete` requires the coverage defined in the [status convention](./status-convention.md).

The status table is the runtime truth, not the file's `lifecycle`
annotation: `lifecycle: Lifecycle.Definition` in `@arch_module(...)` is the
source-module lifecycle declaration, whereas the table above records what the
runtime currently delivers. When the two diverge, the table is the source of
truth for callers.

---

## `Duration`

Time span with nanosecond resolution.

### Construction

```verum
Duration.new(secs: Int, nanos: Int) -> Duration
```

| Constructor | Short alias | Meaning |
|---|---|---|
| `Duration.zero()` | — | Zero-length duration (`0 ns`) |
| `Duration.max_value()` | — | Maximum representable signed duration (`Int.max_value()` ns) |
| `Duration.from_nanos(n)` | `Duration.nanos(n)` | `n` nanoseconds (signed) |
| `Duration.from_micros(n)` | `Duration.micros(n)` | `n` microseconds (signed) |
| `Duration.from_millis(n)` | `Duration.millis(n)` | `n` milliseconds (signed) |
| `Duration.from_secs(n)` | `Duration.secs(n)` | `n` seconds (signed) |
| `Duration.from_minutes(n)` | `Duration.mins(n)` | `n` minutes (signed) |
| `Duration.from_hours(n)` | `Duration.hours(n)` | `n` hours (signed) |
| `Duration.from_days(n)` | — | `n` 24-hour days (signed) |
| `Duration.from_weeks(n)` | — | `n` 7-day weeks (signed) |
| `Duration.from_secs_f64(f)` | — | Fractional seconds truncated toward zero to nanoseconds |

`Duration` is **signed**, and every constructor preserves the sign:
`Duration.from_nanos(-1).as_nanos()` is `-1`, not zero. Subtraction
keeps a negative result rather than clamping — reach for
`saturating_sub` when you want clamp-to-zero. This is what lets
`duration_parse.parse(&Text.from("-15m"))` mean fifteen minutes
backwards, and it matches Go, Java and C++ rather than Rust.

`Duration.zero()` and `Duration.max_value()` are static methods (there are
no `Duration.ZERO` or `Duration.MAX` associated constants). The short
constructors (`Duration.nanos`, `.micros`, `.millis`, `.secs`, `.mins`,
`.hours`) delegate directly to the same representation as their `from_*`
counterparts.

### Literal sugar (on any integer)

```verum
5.nanos()       5.micros()      5.millis()
5.secs()        5.mins()        5.hours()
// The family stops at `hours` on purpose: it mirrors `Duration`'s own
// short constructors exactly, with no synonyms. For longer spans name
// the constructor — `Duration.from_days(5)`, `Duration.from_weeks(2)`.
```

### Inspection

```verum
d.as_nanos() -> Int        d.as_micros() -> Int
d.as_millis() -> Int       d.as_secs() -> Int
d.as_minutes() -> Int      d.as_hours() -> Int
d.as_days() -> Int         d.as_weeks() -> Int
d.as_secs_f64() -> Float
d.subsec_nanos() -> Int    d.subsec_micros() -> Int    d.subsec_millis() -> Int
d.is_zero() -> Bool
```

### Arithmetic

```verum
d + d2        d - d2        d * n         d / n
d.checked_add(d2) / checked_sub / checked_mul / checked_div -> Maybe<Duration>
d.saturating_add(d2) / saturating_sub / saturating_mul
// Scaling is by `Int`. There is no float-factor multiply and no
// `saturating_div`: division can only fail on a zero divisor, which
// `checked_div` already reports.
```

Implements `PartialEq`, `Eq`, `PartialOrd`, `Ord`, `Default`, `Clone`, `Copy`, `Hash`, `Debug`, and `Display` (and exposes `public nanos: Int` plus unit-scale constants `NANOS_PER_MICRO`, `NANOS_PER_MILLI`, `NANOS_PER_SEC`, `NANOS_PER_MIN`, `NANOS_PER_HOUR`, `MILLIS_PER_SEC`, `MICROS_PER_SEC`).
All pure `Duration` constructors, unit accessors, `is_zero()`, and
`checked_*` / `saturating_*` arithmetic methods are declared `pure fn`, so
they compose directly inside synchronous combinators such as
`Maybe.and_then` without triggering an `excludes {Async}` bound error.

---

## `Instant` — monotonic time

Always moves forward. Unaffected by wall-clock adjustments (NTP, DST,
manual time changes). Use for measuring elapsed time.

```verum
Instant.now() -> Instant

i.elapsed() -> Duration                 // since this instant
i.duration_since(earlier) -> Maybe<Duration>   // None if i < earlier
i.saturating_duration_since(earlier) -> Duration  // zero if i < earlier

i.checked_add(duration) -> Maybe<Instant>
i.checked_sub(duration) -> Maybe<Instant>
Instant.from_nanos(nanos) -> Instant     i.as_nanos() -> Int
i + duration        i - duration        i - other -> Duration
i < other    i == other                   // comparison
```

`Instant` implements `PartialEq`, `Eq`, `PartialOrd`, `Ord`, `Clone`, `Copy`,
`Hash`, `Debug`, and `Display` (plus `Sub<Instant, Output = Duration>`).
Mount `core.base.protocols.Ord` to compare two instants with `cmp`. For
`early = Instant.from_nanos(17)` and `late = Instant.from_nanos(43)`,
`early.cmp(&late)` returns `Ordering.Less`. Swapping the arguments returns
`Ordering.Greater`. Comparing an instant with itself returns `Ordering.Equal`.

### Typical measurement

```verum
let start = Instant.now();
do_work();
let elapsed = start.elapsed();
print(f"took {elapsed.as_millis()} ms");
```

---

## `Stopwatch` — pausable monotonic timing {#stopwatch}

Cross-platform monotonic stopwatch following the same single-declaration
pattern as `Instant` and `Duration`. Clock reads delegate to
`core.intrinsics.runtime.time.monotonic_nanos`, and elapsed spans return
canonical `Duration` values. Implements `Clone` and `Copy`.

```verum
mount core.time.{Stopwatch, Duration};

Stopwatch.new() -> Stopwatch        // created running
Stopwatch.started() -> Stopwatch    // explicit alias for new()
Stopwatch.stopped() -> Stopwatch    // created paused at 0 ns

sw.start()                          // resume (no-op if running)
sw.stop()                           // pause, preserving accumulated elapsed time
sw.reset()                          // clear elapsed time and stop
sw.restart()                        // clear elapsed time and start immediately
sw.elapsed() -> Duration            // total accumulated + current run duration
sw.lap() -> Duration                // return elapsed time and zero counter (keeps running state)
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

## `SystemTime` — wall-clock time

Tied to real-world time. Subject to adjustments (NTP, DST, leap seconds).

```verum
SystemTime.now() -> SystemTime
SystemTime.UNIX_EPOCH() -> SystemTime    // 1970-01-01T00:00:00Z (static function)
SystemTime.from_timestamp(secs: Int) -> SystemTime
SystemTime.from_timestamp_millis(ms: Int) -> SystemTime

t.duration_since(&earlier) -> Result<Duration, SystemTimeError>
t.duration_since_epoch() -> Duration
t.elapsed() -> Result<Duration, SystemTimeError>
t.timestamp() -> Int                     // whole Unix seconds
t.timestamp_millis() -> Int              // Unix milliseconds
t.timestamp_nanos() -> Int               // Unix nanoseconds
t.checked_add(duration) -> Maybe<SystemTime>
t.checked_sub(duration) -> Maybe<SystemTime>
t + duration        t - duration
t < other    t == other

type SystemTimeError is
    | WentBackwards(Duration)      // `earlier` is later than `self`
    | Overflow;                    // the span will not fit in Int64 nanoseconds

err.duration() -> Duration         // the backwards span; zero for `Overflow`
```

`core.time.system_time` also exports free convenience functions for wall-clock Unix timestamps: `now_unix_ns()`, `now_unix_us()`, `now_unix_ms()`, `now_unix_s()`, and `epoch_seconds()` (alias for `now_unix_s()`).

### Unix epoch helper

```verum
let now = SystemTime.now();
let unix_ms = now.duration_since(&SystemTime.UNIX_EPOCH())
    .unwrap_or(Duration.zero())
    .as_millis();
```

### When to use which

| Need | Use |
|---|---|
| Measure elapsed time | `Instant` |
| Pause / resume / lap timing | `Stopwatch` |
| Schedule future work | `Instant.now() + duration` |
| Timestamp for logs, user display | `SystemTime` |
| Compare with filesystem `mtime` | `SystemTime` |
| Store as persistent record | `SystemTime` (convert to UNIX epoch) |

---

## Sleep

```verum
Time.sleep(duration)                            // blocking
Time.sleep_ms(ms)                               Time.sleep_secs(secs)

sleep(duration).await                            // async (from core.async)
sleep_until(instant).await
```

---

## Repeating intervals (`core.async.interval`)

`Interval` (blocking `tick() -> Int`) and `AsyncInterval` (`Stream` with `Item = ()`) live in **`core.async.interval`** (Ring 3), not `core.time`, because `AsyncInterval` depends on `core.async.poll` and `core.async.stream`.

```verum
mount core.async.interval.{Interval, AsyncInterval, interval, interval_ms};
```

See **[`core.async` → Timers and intervals](/docs/stdlib/async#timers)** for the full API reference and the comparison table across `core.async.interval.Interval`, `core.async.interval.AsyncInterval`, `core.async.timer.TimerInterval`, and `core.async.stream.StreamInterval`.

---

## `Time` namespace

Convenience static methods. Wall-clock time is deliberately not here:
it is a capability, reached through the `Clock` context, not a static
anyone can call. For a monotonic point use `Instant.now()`.

```verum
Time.now() -> Duration                  // monotonic, since epoch
Time.monotonic() -> Int                 // raw nanoseconds
Time.sleep(duration)
Time.sleep_ms(ms)                       Time.sleep_secs(secs)
```

---

## Low-level intrinsics

These `@requires_runtime` intrinsics live in `core.intrinsics.runtime.time`
(not re-exported from `core.time`) and back the higher-level `Instant`,
`SystemTime`, `Stopwatch`, and `Time` APIs:

```verum
mount core.intrinsics.runtime.time.{
    monotonic_nanos,
    realtime_nanos,
    realtime_secs,
    sleep_ms,
    sleep_ns,
};

// monotonic_nanos() -> UInt64           // CLOCK_MONOTONIC / equivalent
// realtime_nanos() -> UInt64            // CLOCK_REALTIME / equivalent
// realtime_secs() -> Int64
// sleep_ms(ms: UInt64) / sleep_ns(ns: UInt64)
```

---

## Timestamps for logs

Common idiom — record absolute time and monotonic elapsed:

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

## `rfc3339` — ISO 8601 timestamps

```verum
mount core.time.rfc3339.{Rfc3339Time, parse, format_utc, format_with_offset};

// Parse.
let t = parse(&Text.from("2026-04-22T14:30:00.123Z")).unwrap();
assert_eq(t.unix_seconds, 1_776_868_200);
assert_eq(t.nanos, 123_000_000);
assert_eq(t.offset_minutes, 0);

// Format.
let s = format_utc(t.unix_seconds, t.nanos);
let tz = format_with_offset(t.unix_seconds, 0, 180);  // +03:00
```

Full RFC 3339 grammar with Howard Hinnant civil-from-days date
arithmetic (no external math-intrinsic dependency). Case-
insensitive `T` / `Z` separators, space-for-`T` tolerance,
nanosecond-precision fractions (padded/truncated to 9 digits),
offset preserved on parse and applied to shift `unix_seconds`
into true UTC. `core.time.rfc3339` also exports `format_utc_with_nanos`,
`format_iso8601_basic`, `now_utc`, `add_seconds`, and `diff_seconds`.
`Rfc3339Time` derives `Eq`, `Clone`, and `Debug`, and `Rfc3339Error`
(`Malformed(Text) | InvalidField(Text) | OutOfRange(Text)`) implements
`Display`, `Debug`, `PartialEq`, and `Eq`. Pre-2012 `:60` leap seconds
accepted on parse, collapsed to `:59` in the unix-seconds output.

## `cron` — crontab expression evaluator

```verum
mount core.time.cron.{CronExpr, CronError};

let c = CronExpr.parse(&Text.from("*/5 8-18 * * MON-FRI"))?;
let next_unix = c.next_after_unix(now_unix)?;
```

Malformed schedules return `CronError` (`WrongFieldCount(Int) | InvalidField(Text) | ValueOutOfRange(Text)`, implementing `Display`, `Debug`, `PartialEq`, and `Eq`).

Parses the POSIX 5-field crontab:

```
┌─── minute (0-59)
│ ┌── hour (0-23)
│ │ ┌─ day-of-month (1-31)
│ │ │ ┌ month (1-12; JAN-DEC)
│ │ │ │ ┌ day-of-week (0-6; SUN-SAT)
│ │ │ │ │
* * * * *
```

Every syntactic form (`*`, literal, `a-b`, `a-b/s`, `*/s`, `a,b,c`),
case-insensitive `JAN..DEC` / `SUN..SAT` aliases, and vixie-cron
OR-semantics when both DOM and DOW are explicitly constrained
(the default cron behaviour since Paul Vixie's 1987 rewrite).

`next_after_unix` uses coarsest-field skip scheduling to reduce
the worst-case scan from minute-by-minute to month-by-month
when far from a match. 8-year search ceiling guards against
pathological specs that admit no firing.

---

## `duration_parse` — human-readable duration strings

```verum
mount core.time.duration_parse;

let d: Duration = duration_parse.parse(&Text.from("1h30m"))?;       // 1 h + 30 min
let t: Duration = duration_parse.parse(&Text.from("500ms"))?;       // 500 ms
let f: Duration = duration_parse.parse(&Text.from("1.5s"))?;        // 1.5 s
let n: Duration = duration_parse.parse(&Text.from("-15m"))?;        // negative span
let i: Duration = duration_parse.parse(&Text.from("PT1H30M"))?;     // ISO 8601
```

Two grammars recognised:

| Form | Example | Notes |
|------|---------|-------|
| Compact Go-style | `1h30m`, `500ms`, `2h 30m` | whitespace tolerated; fractional OK |
| ISO 8601 duration | `PT1H30M`, `P1D`, `PT0.5S` | cross-language config files |

### Supported units

| Unit | Suffix | Example |
|------|--------|---------|
| nanoseconds | `ns` | `100ns` |
| microseconds | `us` / `µs` | `250us` |
| milliseconds | `ms` | `500ms` |
| seconds | `s` | `30s` |
| minutes | `m` | `5m` |
| hours | `h` | `2h` |
| days | `d` | `7d` |
| weeks | `w` | `1w` |

Used in config files (`timeout = "30s"`), CLI flags (`--interval 5m`),
and scheduler APIs. Inputs longer than `MAX_DURATION_INPUT_BYTES` (`256`)
are rejected before parsing. `DurationParseError`
(`Empty | Malformed(Text) | UnknownUnit(Text) | Overflow | InputTooLong { public limit_bytes: Int }`)
implements `Display`, `Debug`, `PartialEq`, and `Eq`; typos surface as
`DurationParseError.UnknownUnit` rather than silently defaulting.

## `julian` — Julian Day ↔ Unix / Gregorian

```verum
mount core.time.julian;
```

Julian Day (JD) is the continuous count of days since noon UTC on
4713-01-01 BC (proleptic Julian calendar). SQLite's
`julianday(...)` / `strftime('%J', ...)` store timestamps in this
form; astronomy and ephemeris computations use it too.

### Epoch constants

| Constant | Value | Reference |
|----------|-------|-----------|
| `JD_UNIX_EPOCH` | 2440587.5 | 1970-01-01 00:00 UTC |
| `JD_J2000` | 2451545.0 | 2000-01-01 12:00 UTC |
| `JD_MJD_EPOCH` | 2400000.5 | Modified Julian Day base (1858-11-17) |
| `SECS_PER_DAY` / `MILLIS_PER_DAY` | `86_400` / `86_400_000` | Integer day scales (`SECS_PER_DAY_F`, `MILLIS_PER_DAY_F` for `Float64`) |

### Conversion surface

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

Algorithms are Richards (*Mapping Time*, 1998). The day-number path
is integer arithmetic; only the fractional time-of-day uses
`Float64` — Float64's 53-bit mantissa carries millisecond resolution
losslessly for ±80 million years around 1970.

---

## Known limitations {#open-defects}

`Duration` is signed: `Duration.nanos(-1).as_nanos()` and
`Duration.from_nanos(-1).as_nanos()` both return `-1`, and
`duration_parse.parse(&Text.from("-15m"))` accepts a negative span.
`duration_since` reports `Overflow` beyond the `Int64` nanosecond range
rather than wrapping the result. Remaining limitations are listed below.

| Module | Current limitation | Notes |
|---|---|---|
| `cron.vr` | No support for vixie-cron extensions (`@hourly`/`W`/`L`/`#n`). | Only standard 5-field POSIX crontab expressions are parsed. |

## See also

- **[async → timers](/docs/stdlib/async#timers)** — `sleep`, `timeout`, `Interval`.
- **[intrinsics](/docs/stdlib/intrinsics)** — `monotonic_nanos`, `rdtsc`, `rdtscp`.
- **[sys](/docs/stdlib/sys)** — platform `clock_gettime` / libSystem equivalents.
- **[`stdlib/database`](/docs/stdlib/database)** — native SQLite consumes `julian` for `julianday(...)` / `date(...)` timestamps.
