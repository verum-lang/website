---
sidebar_position: 2
title: "時間"
description: "Duration、Instant、SystemTime、RFC 3339、cron、持續時間解析與儒略日 — 單調時間與掛鐘時間。"
status: partial
status_detail: "直譯器一致性測試在 duration_parse、system_time、rfc3339、interval 與 cron（stable）下通過；duration、julian 與 stopwatch 具 partial 涵蓋率；instant 與 mod 在 INVENTORY.md 中仍為 unverified。"
locale: "zh-tw"
canonicalId: "stdlib/time"
canonicalSha256: "c4d69a8a05d28ac7"
slug: "/zh-tw/docs/stdlib/time"
---

# `core.time` — 持續時間、時間點與行事曆 {#core-time-durations-instants-calendars}

單調時間（`Instant`）、掛鐘時間（`SystemTime`）、有號奈秒持續時間（`Duration`）、RFC 3339 時間戳記、POSIX crontab 排程、人類可讀持續時間解析，以及儒略日轉換。`core.time` 位於 **Ring 2（`data`）**；週期性計時器（`Interval` 與 `AsyncInterval`）則位於 [`core.async.interval`](/zh-tw/docs/stdlib/async#timers)（Ring 3），因為 `AsyncInterval` 實作了 `Stream`。

| 檔案 | 內容說明 |
|---|---|
| `duration.vr` | `Duration` — 有號奈秒時間區間 + `Int` 後置建構函式 |
| `duration_parse.vr` | 人類可讀持續時間字串解析器（`"1h30m"`、`"500ms"`、ISO 8601 `"PT…"`） |
| `instant.vr` | `Instant` — 單調時間點 |
| `stopwatch.vr` | `Stopwatch` — 可暫停的單調碼錶（`start`、`stop`、`lap`、`elapsed`、`restart`） |
| `system_time.vr` | `SystemTime`、`SystemTimeError`、Unix 紀元輔助函式（`now_unix_*`、`epoch_seconds`） |
| `rfc3339.vr` | RFC 3339 時間戳記解析器與輸出格式化器 |
| `cron.vr` | POSIX 5 欄式 crontab 解析器與下次觸發排程器 |
| `julian.vr` | 儒略日 ↔ Unix / 格里曆轉換（Richards 1998） |
| `mod.vr` | `Time` 命名空間與重新匯出 |

## 快速入門 {#quick-start}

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

### 選擇時間型別 {#choosing-a-time-type}

| 需求 | 使用 | 時鐘保證 |
|---|---|---|
| 時間跨度、逾時或算術差值 | `Duration`（`core.time`） | 有號奈秒（`Int`）；使用 `core.time.duration_parse.parse` 解析人類可讀字串 |
| 量測經過的延遲或截止期限 | `Instant` / `Stopwatch` | 單調遞增 — 不會因 NTP/DST 變更而向後跳動 |
| 用於日誌或儲存的掛鐘時間戳記 | `SystemTime` / `core.time.rfc3339` | 民用 UTC / Unix 紀元；可能隨時鐘同步而調整 |
| 週期性行事曆排程（`0 9 * * 1-5`） | `CronExpr`（`core.time.cron`） | 純 UTC 5 欄式 POSIX crontab 下次觸發時間計算 |
| 歷史日期 / SQLite `julianday` | `core.time.julian` | 外推格里曆（Proleptic Gregorian）↔ 儒略日 / 修正儒略日 |
| 非同步週期性滴答（tick）串流 | [`core.async.interval`](/zh-tw/docs/stdlib/async#timers) | 在 Ring 3 非同步執行器上實作 `Stream` |

## 模組狀態 {#module-status}

每個 `core.time.*` 模組都帶有明確的一致性狀態——與 [`core.base`](./base.md#module-status) 及 [`core.collections`](./collections.md#module-status) 採用相同的契約。狀態列是該模組公開 API 在 Tier 0（直譯器）與 Tier 1（AOT 編譯）下由 `core-tests/time/<module>/` 測試的真值表。層級之間的結果不一致本身即構成測試失敗。

| 狀態 | 意義 |
|---|---|
| **complete** | 涵蓋 **stable** 的所有要求，並達到一致性清單為最高等級設定的覆蓋門檻：由性質測試釘住的代數定律、通過跨標準程式庫整合驗證，以及模組的稽核發現均已落實或分派處理。當這些條件達成時，**stable** 模組會升級為 **complete** —— 兩者並非同義詞。 |
| **stable** | 每個公開方法皆已在直譯器與 AOT 下通過一致性測試；代數定律亦已釘住。 |
| **partial** | 子集已穩定；其餘部分受限於上游缺陷，並依個別模組記載。 |
| **regression-only** | 測試受限於語言層級的缺陷（跨模組輔助呼叫的函式 ID 重新對應、由封存驅動的 `monotonic_nanos` 解析等）。 |
| **undocumented** | 來自原始碼的快照；尚無執行階段一致性釘選。 |
| **unverified** | 尚未針對此模組執行一致性測試套件，因此該列中沒有任何項目屬於實測結果。與 **undocumented** 不同的是：該模組**已**納入 `core-tests/` 路由中，但自從活性檢查開始要求提供實測結果以來，尚未有任何結果紀錄。 |

| 模組 | 狀態 | 一致性測試套件 |
|---|---|---|
| `duration.vr` | **partial** | [core-tests/time/duration](https://github.com/verum-lang/verum/tree/main/core-tests/time/duration) — 基於記錄的建構函式／存取器、有號分解、負值 Debug 輸出與 `Int.MIN × -1` 乘法防護已具迴歸測試覆蓋。記錄排序與測試管線中的 `d / Int` 仍為既定限制。更廣泛的原生重新驗證尚待進行。 |
| `duration_parse.vr` | **stable** | [core-tests/time/duration_parse](https://github.com/verum-lang/verum/tree/main/core-tests/time/duration_parse) — 在直譯器下通過測試，涵蓋人類可讀與 ISO 8601 持續時間解析以及結構化錯誤路徑；更廣泛的 AOT 一致性驗證仍在追蹤中。 |
| `instant.vr` | **unverified** | [core-tests/time/instant](https://github.com/verum-lang/verum/tree/main/core-tests/time/instant) — `Instant.now` 與 `Time.monotonic` 使用 `core.intrinsics.runtime.time.monotonic_nanos`。有號算術與記錄往返已具重點對照測試；記錄排序仍為既定限制。由於該時鐘為行程相對時間，減法對照必須從非零值開始。 |
| `stopwatch.vr` | **partial** | [core-tests/time/stopwatch](https://github.com/verum-lang/verum/tree/main/core-tests/time/stopwatch) — 以 `monotonic_nanos` 與 `Duration` 實作的跨平台 `Stopwatch`，涵蓋 `new`、`started`、`stopped`、`start`、`stop`、`reset`、`restart`、`elapsed`、`lap` 與 `is_running`。 |
| `system_time.vr` | **stable** | [core-tests/time/system_time](https://github.com/verum-lang/verum/tree/main/core-tests/time/system_time) — 具備進位正規化的有號 `checked_add`/`checked_sub`（維持 `nanos ∈ [0, 1e9)`）、有號時間軸語意（其中 `Maybe.None` 表示 `Int64` 溢位，而紀元前時間戳記仍屬有效，與 `from_timestamp(-100)` 一致），以及 `from_timestamp_millis` 中採向下取整正規化的負數輸入。記錄排序仍為已知限制。 |
| `rfc3339.vr` | **stable** | [core-tests/time/rfc3339](https://github.com/verum-lang/verum/tree/main/core-tests/time/rfc3339) — 直譯器覆蓋範圍包含 UTC 與時區偏移格式化、1970 年以前的歐幾里得天數分割，以及往返解析。 |
| `cron.vr` | **stable** | [core-tests/time/cron](https://github.com/verum-lang/verum/tree/main/core-tests/time/cron) — 直譯器覆蓋範圍包含 `decompose` 的向下取整語意與紀元前時間點的分鐘對齊。 |
| `julian.vr` | **partial** | [core-tests/time/julian](https://github.com/verum-lang/verum/tree/main/core-tests/time/julian) — 純 `Int`/`Float` 曆法轉換在直譯器下全數通過，在 AOT 下亦涵蓋幾乎所有測試案例。 |
| `mod.vr` | **unverified** | [core-tests/time/mod](https://github.com/verum-lang/verum/tree/main/core-tests/time/mod) — 重點直譯器對照測試涵蓋負值休眠時間、即時時鐘建構函式／存取器往返，以及單調／`Instant` 區間包夾。 |

直譯器覆蓋與原生覆蓋彼此獨立。各模組稽核紀錄了待補的原生檢查項目，包含位元組切片與方法分派路徑。直譯器的 `stable` 結果並不代表已達成 AOT 一致性；升級至 `complete` 須符合[狀態慣例](./status-convention.md)中定義的覆蓋要求。

此狀態表為執行階段的真實狀態，而非檔案的 `lifecycle` 註解：`@arch_module(...)` 中的 `lifecycle: Lifecycle.Definition` 是原始碼模組的生命週期宣告，而上表記錄的則是執行階段目前實際提供的能力。當兩者出現分歧時，呼叫端應以上表為準。

---

## `Duration` {#duration}

具有奈秒解析度的時間區間。

### 建構 {#construction}

```verum
Duration.new(secs: Int, nanos: Int) -> Duration
```

| 建構函式 | 簡短別名 | 意義 |
|---|---|---|
| `Duration.zero()` | — | 零長度持續時間（`0 ns`） |
| `Duration.max_value()` | — | 可表示的最大有號持續時間（`Int.max_value()` ns） |
| `Duration.from_nanos(n)` | `Duration.nanos(n)` | `n` 奈秒（有號） |
| `Duration.from_micros(n)` | `Duration.micros(n)` | `n` 微秒（有號） |
| `Duration.from_millis(n)` | `Duration.millis(n)` | `n` 毫秒（有號） |
| `Duration.from_secs(n)` | `Duration.secs(n)` | `n` 秒（有號） |
| `Duration.from_minutes(n)` | `Duration.mins(n)` | `n` 分鐘（有號） |
| `Duration.from_hours(n)` | `Duration.hours(n)` | `n` 小時（有號） |
| `Duration.from_days(n)` | — | `n` 個 24 小時天（有號） |
| `Duration.from_weeks(n)` | — | `n` 個 7 天週（有號） |
| `Duration.from_secs_f64(f)` | — | 小數秒向零截斷為奈秒 |

`Duration` 為**有號（signed）**型別，且每個建構函式都會保留正負號：`Duration.from_nanos(-1).as_nanos()` 的結果為 `-1`，而非零。減法會保留負數結果而不會進行夾限（clamp）——若需要夾限至零，請改用 `saturating_sub`。這正是 `duration_parse.parse(&Text.from("-15m"))` 能代表「往前 15 分鐘」的原因，此設計與 Go、Java 及 C++ 一致，而非 Rust 的做法。

`Duration.zero()` 與 `Duration.max_value()` 為靜態方法（不存在 `Duration.ZERO` 或 `Duration.MAX` 關聯常數）。簡短建構函式（`Duration.nanos`、`.micros`、`.millis`、`.secs`、`.mins`、`.hours`）直接委派至與對應 `from_*` 版本相同的內部表示。

### 字面值語法糖（適用於任意整數） {#literal-sugar-on-any-integer}

```verum
5.nanos()       5.micros()      5.millis()
5.secs()        5.mins()        5.hours()
// 此系列刻意止步於 `hours`：它與 `Duration` 自身的簡短建構函式完全對應，
// 不設同義詞。對於更長的時間區間，請指名建構函式 — `Duration.from_days(5)`、`Duration.from_weeks(2)`。
```

### 檢視 {#inspection}

```verum
d.as_nanos() -> Int        d.as_micros() -> Int
d.as_millis() -> Int       d.as_secs() -> Int
d.as_minutes() -> Int      d.as_hours() -> Int
d.as_days() -> Int         d.as_weeks() -> Int
d.as_secs_f64() -> Float
d.subsec_nanos() -> Int    d.subsec_micros() -> Int    d.subsec_millis() -> Int
d.is_zero() -> Bool
```

### 算術運算 {#arithmetic}

```verum
d + d2        d - d2        d * n         d / n
d.checked_add(d2) / checked_sub / checked_mul / checked_div -> Maybe<Duration>
d.saturating_add(d2) / saturating_sub / saturating_mul
// 縮放運算使用 `Int`。沒有浮點數因子的乘法，也沒有 `saturating_div`：
// 除法僅會在除數為零時失敗，而 `checked_div` 已涵蓋此回報。
```

實作 `PartialEq`、`Eq`、`PartialOrd`、`Ord`、`Default`、`Clone`、`Copy`、`Hash`、`Debug` 與 `Display`（並公開 `public nanos: Int` 及單位換算常數 `NANOS_PER_MICRO`、`NANOS_PER_MILLI`、`NANOS_PER_SEC`、`NANOS_PER_MIN`、`NANOS_PER_HOUR`、`MILLIS_PER_SEC`、`MICROS_PER_SEC`）。
所有純 `Duration` 建構函式、單位存取子、`is_zero()`，以及 `checked_*`／`saturating_*` 算術方法皆宣告為 `pure fn`，因此能直接在諸如 `Maybe.and_then` 的同步組合子中組合使用，而不會觸發 `excludes {Async}` 約束錯誤。

---

## `Instant` — 單調時間 {#instant-monotonic-time}

永遠單調遞增。不受掛鐘時間調整（NTP、日光節約時間 DST、手動變更時間）影響。請用於量測經過時間。

```verum
Instant.now() -> Instant

i.elapsed() -> Duration                 // 自此時間點起經過的時間
i.duration_since(earlier) -> Maybe<Duration>   // 若 i < earlier 則為 None
i.saturating_duration_since(earlier) -> Duration  // 若 i < earlier 則為零

i.checked_add(duration) -> Maybe<Instant>
i.checked_sub(duration) -> Maybe<Instant>
Instant.from_nanos(nanos) -> Instant     i.as_nanos() -> Int
i + duration        i - duration        i - other -> Duration
i < other    i == other                   // 比較運算
```

`Instant` 實作 `PartialEq`、`Eq`、`PartialOrd`、`Ord`、`Clone`、`Copy`、`Hash`、`Debug` 與 `Display`（另包含 `Sub<Instant, Output = Duration>`）。

掛載 `core.base.protocols.Ord` 即可使用 `cmp` 比較兩個時間點。對於 `early = Instant.from_nanos(17)` 與 `late = Instant.from_nanos(43)`，`early.cmp(&late)` 會回傳 `Ordering.Less`。交換引數則會回傳 `Ordering.Greater`。將時間點與自身比較則會回傳 `Ordering.Equal`。

### 典型量測方式 {#typical-measurement}

```verum
let start = Instant.now();
do_work();
let elapsed = start.elapsed();
print(f"took {elapsed.as_millis()} ms");
```

---

## `Stopwatch` — 可暫停的單調計時 {#stopwatch}

跨平台單調碼錶，遵循與 `Instant` 及 `Duration` 相同的單一宣告模式。時鐘讀取委派給 `core.intrinsics.runtime.time.monotonic_nanos`，而經過的時間區間則回傳正準 `Duration` 值。實作 `Clone` 與 `Copy`。

```verum
mount core.time.{Stopwatch, Duration};

Stopwatch.new() -> Stopwatch        // 建立時即開始計時
Stopwatch.started() -> Stopwatch    // new() 的明確別名
Stopwatch.stopped() -> Stopwatch    // 建立時暫停於 0 ns

sw.start()                          // 繼續計時（若已在執行中則為空操作）
sw.stop()                           // 暫停，並保留累計的經過時間
sw.reset()                          // 清除經過時間並停止
sw.restart()                        // 清除經過時間並立即開始
sw.elapsed() -> Duration            // 累計總時間 + 目前執行區段時間
sw.lap() -> Duration                // 回傳經過時間並歸零計數器（維持執行狀態）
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

## `SystemTime` — 掛鐘時間 {#systemtime-wall-clock-time}

與真實世界時間連動。會受到系統時間調整（NTP、日光節約時間 DST、閏秒）影響。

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
    | WentBackwards(Duration)      // `earlier` 晚於 `self`
    | Overflow;                    // 時間區間無法容納於 Int64 奈秒範圍內

err.duration() -> Duration         // 時間倒退的差值；若為 `Overflow` 則為零
```

`core.time.system_time` 亦匯出用於掛鐘 Unix 時間戳記的獨立便利函式：`now_unix_ns()`、`now_unix_us()`、`now_unix_ms()`、`now_unix_s()`，以及 `epoch_seconds()`（`now_unix_s()` 的別名）。

### Unix 紀元輔助寫法 {#unix-epoch-helper}

```verum
let now = SystemTime.now();
let unix_ms = now.duration_since(&SystemTime.UNIX_EPOCH())
    .unwrap_or(Duration.zero())
    .as_millis();
```

### 使用時機比較 {#when-to-use-which}

| 需求 | 選用型別 |
|---|---|
| 量測經過時間 | `Instant` |
| 暫停／繼續／分段計時 | `Stopwatch` |
| 排程未來工作 | `Instant.now() + duration` |
| 用於日誌與使用者顯示的時間戳記 | `SystemTime` |
| 與檔案系統 `mtime` 比較 | `SystemTime` |
| 儲存為持久化記錄 | `SystemTime`（轉換為 UNIX 紀元） |

---

## 休眠 {#sleep}

```verum
Time.sleep(duration)                            // 阻塞式休眠
Time.sleep_ms(ms)                               Time.sleep_secs(secs)

sleep(duration).await                            // 非同步休眠（來自 core.async）
sleep_until(instant).await
```

---

## 週期性間隔（`core.async.interval`） {#repeating-intervals-core-async-interval}

`Interval`（阻塞式 `tick() -> Int`）與 `AsyncInterval`（`Item = ()` 的 `Stream`）位於 **`core.async.interval`**（Ring 3），而非 `core.time`，因為 `AsyncInterval` 相依於 `core.async.poll` 與 `core.async.stream`。

```verum
mount core.async.interval.{Interval, AsyncInterval, interval, interval_ms};
```

完整 API 參考以及 `core.async.interval.Interval`、`core.async.interval.AsyncInterval`、`core.async.timer.TimerInterval` 與 `core.async.stream.StreamInterval` 之間的比較表，請參閱 **[`core.async` → 計時器與間隔](/zh-tw/docs/stdlib/async#timers)**。

---

## `Time` 命名空間 {#time-namespace}

方便的靜態方法。掛鐘時間刻意不放在此處：它是一種能力（capability），必須透過 `Clock` 上下文（context）取得，而非任何程式碼都能隨意呼叫的靜態函式。若需取得單調時間點，請使用 `Instant.now()`。

```verum
Time.now() -> Duration                  // 單調時間，自紀元起算
Time.monotonic() -> Int                 // 原始奈秒數
Time.sleep(duration)
Time.sleep_ms(ms)                       Time.sleep_secs(secs)
```

---

## 底層內建函式 {#low-level-intrinsics}

這些 `@requires_runtime` 內建函式位於 `core.intrinsics.runtime.time`
（未由 `core.time` 重新匯出），並支撐高階的 `Instant`、
`SystemTime`、`Stopwatch` 與 `Time` API：

```verum
mount core.intrinsics.runtime.time.{
    monotonic_nanos,
    realtime_nanos,
    realtime_secs,
    sleep_ms,
    sleep_ns,
};

// monotonic_nanos() -> UInt64           // CLOCK_MONOTONIC / 同等介面
// realtime_nanos() -> UInt64            // CLOCK_REALTIME / 同等介面
// realtime_secs() -> Int64
// sleep_ms(ms: UInt64) / sleep_ns(ns: UInt64)
```

---

## 日誌時間戳記 {#timestamps-for-logs}

常見慣用法——同時記錄絕對時間與單調經過時間：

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

## `rfc3339` — ISO 8601 時間戳記 {#rfc3339-iso-8601-timestamps}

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

完整的 RFC 3339 文法，採用 Howard Hinnant 的 civil-from-days 日期演算法（無外部數學內建函式相依性）。支援不區分大小寫的 `T` / `Z` 分隔字元、容許以空白替代 `T`、奈秒精度的小數秒（補零或截斷至 9 位數），並在解析時保留時區偏移量且套用偏移以將 `unix_seconds` 轉換為真實 UTC。`core.time.rfc3339` 亦匯出 `format_utc_with_nanos`、`format_iso8601_basic`、`now_utc`、`add_seconds` 與 `diff_seconds`。`Rfc3339Time` 衍生 `Eq`、`Clone` 與 `Debug`，而 `Rfc3339Error`（`Malformed(Text) | InvalidField(Text) | OutOfRange(Text)`）實作 `Display`、`Debug`、`PartialEq` 與 `Eq`。解析時會接受 2012 年以前的 `:60` 閏秒，並在 unix 秒數輸出中摺疊為 `:59`。

## `cron` — crontab 運算式求值器 {#cron-crontab-expression-evaluator}

```verum
mount core.time.cron.{CronExpr, CronError};

let c = CronExpr.parse(&Text.from("*/5 8-18 * * MON-FRI"))?;
let next_unix = c.next_after_unix(now_unix)?;
```

格式錯誤的排程會回傳 `CronError`（`WrongFieldCount(Int) | InvalidField(Text) | ValueOutOfRange(Text)`，實作 `Display`、`Debug`、`PartialEq` 與 `Eq`）。

解析 POSIX 5 欄式 crontab：

```
┌─── 分鐘 (0-59)
│ ┌── 小時 (0-23)
│ │ ┌─ 每月第幾天 (1-31)
│ │ │ ┌ 月份 (1-12；JAN-DEC)
│ │ │ │ ┌ 星期幾 (0-6；SUN-SAT)
│ │ │ │ │
* * * * *
```

支援所有語法形式（`*`、字面值、`a-b`、`a-b/s`、`*/s`、`a,b,c`）、不區分大小寫的 `JAN..DEC` / `SUN..SAT` 別名，以及當「每月第幾天（DOM）」與「星期幾（DOW）」兩者皆明確受限時的 vixie-cron OR 語意（自 Paul Vixie 於 1987 年重寫以來即為標準的 cron 預設行為）。

`next_after_unix` 使用最粗粒度欄位的跳躍排程演算法，在距離符合時間點較遠時，將最壞情況的掃描從逐分鐘推進縮減為逐月推進。並設有 8 年的搜尋上限，以防範永遠無法觸發的病態規格。

---

## `duration_parse` — 人類可讀的持續時間字串 {#durationparse-human-readable-duration-strings}

```verum
mount core.time.duration_parse;

let d: Duration = duration_parse.parse(&Text.from("1h30m"))?;       // 1 小時 + 30 分鐘
let t: Duration = duration_parse.parse(&Text.from("500ms"))?;       // 500 毫秒
let f: Duration = duration_parse.parse(&Text.from("1.5s"))?;        // 1.5 秒
let n: Duration = duration_parse.parse(&Text.from("-15m"))?;        // 負時間區間
let i: Duration = duration_parse.parse(&Text.from("PT1H30M"))?;     // ISO 8601
```

支援兩種文法：

| 形式 | 範例 | 備註 |
|------|------|------|
| 精簡 Go 風格 | `1h30m`、`500ms`、`2h 30m` | 容許空白字元；支援小數 |
| ISO 8601 持續時間 | `PT1H30M`、`P1D`、`PT0.5S` | 跨語言設定檔 |

### 支援單位 {#supported-units}

| 單位 | 字尾 | 範例 |
|------|------|------|
| 奈秒 | `ns` | `100ns` |
| 微秒 | `us` / `µs` | `250us` |
| 毫秒 | `ms` | `500ms` |
| 秒 | `s` | `30s` |
| 分鐘 | `m` | `5m` |
| 小時 | `h` | `2h` |
| 天 | `d` | `7d` |
| 週 | `w` | `1w` |

廣泛用於設定檔（`timeout = "30s"`）、CLI 旗標（`--interval 5m`）與排程器 API。超過 `MAX_DURATION_INPUT_BYTES`（`256`）的輸入會在解析前遭到拒絕。`DurationParseError`（`Empty | Malformed(Text) | UnknownUnit(Text) | Overflow | InputTooLong { public limit_bytes: Int }`）實作 `Display`、`Debug`、`PartialEq` 與 `Eq`；拼寫錯誤會回報為 `DurationParseError.UnknownUnit`，而不會靜默採用預設值。

## `julian` — 儒略日 ↔ Unix / 格里曆 {#julian-julian-day-unix-gregorian}

```verum
mount core.time.julian;
```

儒略日（Julian Day，JD）是自西元前 4713 年 1 月 1 日 UTC 正午起算（逆推儒略曆）的連續天數計數。SQLite 的 `julianday(...)` / `strftime('%J', ...)` 皆以此格式儲存時間戳記；天文學與星曆計算亦使用此表示法。

### 紀元常數 {#epoch-constants}

| 常數 | 數值 | 參考基準 |
|------|------|----------|
| `JD_UNIX_EPOCH` | 2440587.5 | 1970-01-01 00:00 UTC |
| `JD_J2000` | 2451545.0 | 2000-01-01 12:00 UTC |
| `JD_MJD_EPOCH` | 2400000.5 | 修正儒略日（Modified Julian Day）基準（1858-11-17） |
| `SECS_PER_DAY` / `MILLIS_PER_DAY` | `86_400` / `86_400_000` | 整數日換算常數（`Float64` 使用 `SECS_PER_DAY_F`、`MILLIS_PER_DAY_F`） |

### 轉換介面 {#conversion-surface}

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

演算法採用 Richards（*Mapping Time*，1998）。日數路徑為純整數算術；僅當日時間的小數部分使用 `Float64`——`Float64` 的 53 位元尾數在 1970 年前後 ±8000 萬年的範圍內皆能無損承載毫秒解析度。

---

## 已知限制 {#open-defects}

`Duration` 為有號型別：`Duration.nanos(-1).as_nanos()` 與 `Duration.from_nanos(-1).as_nanos()` 皆回傳 `-1`，而 `duration_parse.parse(&Text.from("-15m"))` 亦接受負時間區間。當超出 `Int64` 奈秒範圍時，`duration_since` 會回報 `Overflow` 而非將結果環繞（wrap）。其餘已知限制如下表所列。

| 模組 | 目前限制 | 備註 |
|---|---|---|
| `cron.vr` | 不支援 vixie-cron 擴充語法（`@hourly`/`W`/`L`/`#n`）。 | 僅解析標準 5 欄式 POSIX crontab 運算式。 |

## 延伸閱讀 {#see-also}

- **[async → 計時器](/zh-tw/docs/stdlib/async#timers)** — `sleep`、`timeout`、`Interval`。
- **[intrinsics](/zh-tw/docs/stdlib/intrinsics)** — `monotonic_nanos`、`rdtsc`、`rdtscp`。
- **[sys](/zh-tw/docs/stdlib/sys)** — 各平台的 `clock_gettime` / libSystem 等效介面。
- **[`stdlib/database`](/zh-tw/docs/stdlib/database)** — 原生 SQLite 使用 `julian` 處理 `julianday(...)` / `date(...)` 時間戳記。
