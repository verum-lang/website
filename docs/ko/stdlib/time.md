---
sidebar_position: 2
title: "시간(time)"
description: "Duration, Instant, SystemTime, RFC 3339, cron, 기간 파싱 및 율리우스일 — 단조 시간과 벽시계 시간입니다."
status: partial
status_detail: "duration_parse, system_time, rfc3339, interval 및 cron에 대한 인터프리터 적합성 테스트가 통과(stable)했고, duration, julian 및 stopwatch는 partial 커버리지를 가지며, instant 및 mod는 INVENTORY.md에서 unverified 상태로 남아 있습니다."
locale: "ko"
canonicalId: "stdlib/time"
canonicalSha256: "c4d69a8a05d28ac7"
slug: "/ko/docs/stdlib/time"
---

# `core.time` — 기간, 시점, 달력 {#core-time-durations-instants-calendars}

단조 시간(`Instant`), 벽시계 시간(`SystemTime`), 부호 있는 나노초
기간(`Duration`), RFC 3339 타임스탬프, POSIX crontab 스케줄링, 사람이
읽을 수 있는 기간 파싱 및 율리우스일 변환을 제공합니다. `core.time`은
**Ring 2 (`data`)**에 위치하며, 반복 타이머(`Interval`과 `AsyncInterval`)는
`AsyncInterval`이 `Stream`을 구현하므로
[`core.async.interval`](/ko/docs/stdlib/async#timers)(Ring 3)에 위치합니다.

| 파일 | 내용 |
|---|---|
| `duration.vr` | `Duration` — 부호 있는 나노초 시간 간격 + 접미 `Int` 생성자 |
| `duration_parse.vr` | 사람이 읽을 수 있는 기간 문자열 파서 (`"1h30m"`, `"500ms"`, ISO 8601 `"PT…"`) |
| `instant.vr` | `Instant` — 단조 증가 시점 |
| `stopwatch.vr` | `Stopwatch` — 일시정지 가능한 단조 스톱워치 (`start`, `stop`, `lap`, `elapsed`, `restart`) |
| `system_time.vr` | `SystemTime`, `SystemTimeError`, Unix 에포크 도우미 (`now_unix_*`, `epoch_seconds`) |
| `rfc3339.vr` | RFC 3339 타임스탬프 파서 및 프린터 |
| `cron.vr` | POSIX 5필드 crontab 파서 및 다음 실행 시각 스케줄러 |
| `julian.vr` | 율리우스일 ↔ Unix / 그레고리력 변환 (Richards 1998) |
| `mod.vr` | `Time` 네임스페이스 및 재내보내기 |

## 빠른 시작 {#quick-start}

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

### 시간 타입 선택하기 {#choosing-a-time-type}

| 용도 | 사용할 타입 | 시계 보장 |
|---|---|---|
| 시간 간격, 타임아웃 또는 산술 차이 | `Duration` (`core.time`) | 부호 있는 나노초 (`Int`); 사람이 읽을 수 있는 문자열은 `core.time.duration_parse.parse`로 파싱 |
| 경과 지연 시간 또는 마감 기한 측정 | `Instant` / `Stopwatch` | 단조 증가 — NTP/DST 변경 시에도 뒤로 점프하지 않음 |
| 로그 또는 저장소용 벽시계 타임스탬프 | `SystemTime` / `core.time.rfc3339` | 상용 UTC / Unix 에포크; 시계 동기화 시 조정될 수 있음 |
| 반복 달력 스케줄 (`0 9 * * 1-5`) | `CronExpr` (`core.time.cron`) | 순수 UTC 5필드 POSIX crontab 다음 실행 시각 계산 |
| 역사적 날짜 / SQLite `julianday` | `core.time.julian` | 전산 그레고리력 ↔ 율리우스일 / 수정 율리우스일 |
| 비동기 주기적 틱 스트림 | [`core.async.interval`](/ko/docs/stdlib/async#timers) | Ring 3 비동기 실행기에서 `Stream` 구현 |

## 모듈 상태 {#module-status}

각 `core.time.*` 모듈은 [`core.base`](./base.md#module-status) 및
[`core.collections`](./collections.md#module-status)와 동일한 규약을 따르는
명시적 적합성 상태를 가집니다. 상태 행은 Tier 0(인터프리터)과 Tier 1(AOT)
모두에서 `core-tests/time/<module>/`로 검증된 모듈의 공개 API에 대한 진리표입니다.
티어 간의 불일치는 그 자체로 테스트 실패로 간주됩니다.

| 상태 | 의미 |
|---|---|
| **complete** | **stable**이 요구하는 모든 조건에 더해 적합성 목록이 최고 등급에 대해 정한 커버리지 기준까지 충족합니다: 대수적 법칙이 속성 테스트로 고정되고, 표준 라이브러리 간 통합이 검증되며, 해당 모듈의 감사 발견 사항이 반영되거나 경로가 지정됩니다. 이러한 사항이 충족될 때 **stable** 모듈이 **complete**로 승격되며, 두 등급은 동의어가 아닙니다. |
| **stable** | 모든 공개 메서드가 인터프리터와 AOT에서 적합성 테스트를 통과하고 대수적 법칙이 고정되어 있습니다. |
| **partial** | 일부 기능은 안정적이며, 나머지는 모듈별로 문서화된 상위 결함에 의해 제한됩니다. |
| **regression-only** | 언어 수준 결함(교차 모듈 도우미 호출 시 함수 ID 재매핑, 아카이브 기반 `monotonic_nanos` 해석 등)에 의해 테스트가 제한됩니다. |
| **undocumented** | 소스 기반 스냅샷 상태이며, 런타임 적합성 고정이 아직 없습니다. |
| **unverified** | 이 모듈에 대해 적합성 스위트가 실행되지 않았으므로, 해당 행의 어떤 내용도 실제 측정 결과가 아닙니다. **undocumented**와는 구분됩니다. 모듈이 `core-tests/`에 연결되어 있기는 하지만, 결과 기록을 요구하기 시작한 활성 점검 이후 기록된 결과가 없는 상태입니다. |

| 모듈 | 상태 | 적합성 스위트 |
|---|---|---|
| `duration.vr` | **partial** | [core-tests/time/duration](https://github.com/verum-lang/verum/tree/main/core-tests/time/duration) — 레코드 기반 생성자/접근자, 부호 있는 분해, 음수 Debug 출력 및 `Int.MIN × -1` 곱셈 가드에 대한 회귀 테스트가 마련되어 있습니다. 레코드 정렬과 테스트 파이프라인의 `d / Int`는 알려진 제한 사항으로 남아 있습니다. 더 넓은 범위의 네이티브 재검증이 대기 중입니다. |
| `duration_parse.vr` | **stable** | [core-tests/time/duration_parse](https://github.com/verum-lang/verum/tree/main/core-tests/time/duration_parse) — 인터프리터에서 통과하며 사람이 읽을 수 있는 형식 및 ISO 8601 기간 파싱과 구조화된 오류 경로를 포괄합니다. 더 넓은 AOT 동등성 검증이 추적 중입니다. |
| `instant.vr` | **unverified** | [core-tests/time/instant](https://github.com/verum-lang/verum/tree/main/core-tests/time/instant) — `Instant.now`와 `Time.monotonic`은 `core.intrinsics.runtime.time.monotonic_nanos`를 사용합니다. 부호 있는 산술과 레코드 왕복 변환에 대한 집중 대조군이 있으며, 레코드 정렬은 여전히 제한되어 있습니다. 이 시계는 프로세스 상대 시간이므로 뺄셈 대조군은 0보다 큰 값에서 시작해야 합니다. |
| `stopwatch.vr` | **partial** | [core-tests/time/stopwatch](https://github.com/verum-lang/verum/tree/main/core-tests/time/stopwatch) — `monotonic_nanos`와 `Duration` 기반의 크로스 플랫폼 `Stopwatch`로, `new`, `started`, `stopped`, `start`, `stop`, `reset`, `restart`, `elapsed`, `lap`, `is_running`을 포괄합니다. |
| `system_time.vr` | **stable** | [core-tests/time/system_time](https://github.com/verum-lang/verum/tree/main/core-tests/time/system_time) — `nanos ∈ [0, 1e9)`를 보존하는 자리올림 정규화된 부호 있는 `checked_add`/`checked_sub`, 에포크 이전 타임스탬프는 유효하게 유지하면서 `Int64` 오버플로 시 `Maybe.None`을 반환하는 부호 있는 타임라인 의미론(`from_timestamp(-100)`과 일관됨), 그리고 `from_timestamp_millis`의 내림(floor) 정규화된 음수 입력을 포괄합니다. 레코드 정렬은 알려진 제한 사항으로 남아 있습니다. |
| `rfc3339.vr` | **stable** | [core-tests/time/rfc3339](https://github.com/verum-lang/verum/tree/main/core-tests/time/rfc3339) — 인터프리터 커버리지에 UTC 및 오프셋 포맷팅, 유클리드 방식의 1970년 이전 일수 분할 및 왕복 파싱이 포함됩니다. |
| `cron.vr` | **stable** | [core-tests/time/cron](https://github.com/verum-lang/verum/tree/main/core-tests/time/cron) — 인터프리터 커버리지에 `decompose`의 내림(floor) 의미론과 에포크 이전 시점의 분 단위 정렬이 포함됩니다. |
| `julian.vr` | **partial** | [core-tests/time/julian](https://github.com/verum-lang/verum/tree/main/core-tests/time/julian) — 순수 `Int`/`Float` 달력 변환은 인터프리터에서 통과하며 AOT에서도 거의 모든 사례를 포괄합니다. |
| `mod.vr` | **unverified** | [core-tests/time/mod](https://github.com/verum-lang/verum/tree/main/core-tests/time/mod) — 집중 인터프리터 대조군이 음수 대기 시간, 실시간 시계 생성자/접근자 왕복, 단조/`Instant` 구간 측정을 포괄합니다. |

인터프리터 커버리지와 네이티브 커버리지는 별개입니다. 모듈별 감사에는
바이트 슬라이스 및 메서드 디스패치 경로를 포함한 대기 중인 네이티브 점검이
기록되어 있습니다. 인터프리터에서의 `stable` 결과가 AOT 동등성을 보장하지는
않으며, `complete`로의 승격에는 [상태 규약](./status-convention.md)에 정의된
커버리지가 필요합니다.

상태 표는 소스 파일의 `lifecycle` 어노테이션이 아니라 런타임 기준의 실제
상태입니다. `@arch_module(...)`의 `lifecycle: Lifecycle.Definition`은
소스 모듈의 수명 주기 선언인 반면, 위 표는 현재 런타임이 실제로 제공하는
기능을 기록합니다. 두 정보가 다를 경우 호출자에게는 위 표가 진실의 원천입니다.

---

## `Duration` {#duration}

나노초 해상도를 가진 시간 간격입니다.

### 생성 {#construction}

```verum
Duration.new(secs: Int, nanos: Int) -> Duration
```

| 생성자 | 짧은 별칭 | 의미 |
|---|---|---|
| `Duration.zero()` | — | 0 길이 기간 (`0 ns`) |
| `Duration.max_value()` | — | 표현 가능한 최대 부호 있는 기간 (`Int.max_value()` ns) |
| `Duration.from_nanos(n)` | `Duration.nanos(n)` | `n` 나노초 (부호 있음) |
| `Duration.from_micros(n)` | `Duration.micros(n)` | `n` 마이크로초 (부호 있음) |
| `Duration.from_millis(n)` | `Duration.millis(n)` | `n` 밀리초 (부호 있음) |
| `Duration.from_secs(n)` | `Duration.secs(n)` | `n` 초 (부호 있음) |
| `Duration.from_minutes(n)` | `Duration.mins(n)` | `n` 분 (부호 있음) |
| `Duration.from_hours(n)` | `Duration.hours(n)` | `n` 시간 (부호 있음) |
| `Duration.from_days(n)` | — | 24시간 기준 `n`일 (부호 있음) |
| `Duration.from_weeks(n)` | — | 7일 기준 `n`주 (부호 있음) |
| `Duration.from_secs_f64(f)` | — | 소수 초를 0 방향으로 잘라내어 나노초로 변환 |

`Duration`은 **부호 있는(signed)** 타입이며, 모든 생성자는 부호를 보존합니다:
`Duration.from_nanos(-1).as_nanos()`는 0이 아니라 `-1`입니다. 뺄셈 역시
0으로 고정(clamp)하지 않고 음수 결과를 유지합니다 — 0으로 고정하고 싶다면
`saturating_sub`를 사용하십시오. 덕분에 `duration_parse.parse(&Text.from("-15m"))`은
15분 전을 의미할 수 있으며, 이는 Rust보다는 Go, Java, C++의 방식과 일치합니다.

`Duration.zero()`와 `Duration.max_value()`는 정적 메서드입니다(`Duration.ZERO`나
`Duration.MAX` 연관 상수는 존재하지 않습니다). 짧은 생성자(`Duration.nanos`,
`.micros`, `.millis`, `.secs`, `.mins`, `.hours`)는 대응하는 `from_*` 생성자와
동일한 내부 표현으로 직접 위임합니다.

### 리터럴 편의 문법 (모든 정수에서 사용 가능) {#literal-sugar-on-any-integer}

```verum
5.nanos()       5.micros()      5.millis()
5.secs()        5.mins()        5.hours()
// The family stops at `hours` on purpose: it mirrors `Duration`'s own
// short constructors exactly, with no synonyms. For longer spans name
// the constructor — `Duration.from_days(5)`, `Duration.from_weeks(2)`.
```

### 조회 {#inspection}

```verum
d.as_nanos() -> Int        d.as_micros() -> Int
d.as_millis() -> Int       d.as_secs() -> Int
d.as_minutes() -> Int      d.as_hours() -> Int
d.as_days() -> Int         d.as_weeks() -> Int
d.as_secs_f64() -> Float
d.subsec_nanos() -> Int    d.subsec_micros() -> Int    d.subsec_millis() -> Int
d.is_zero() -> Bool
```

### 산술 연산 {#arithmetic}

```verum
d + d2        d - d2        d * n         d / n
d.checked_add(d2) / checked_sub / checked_mul / checked_div -> Maybe<Duration>
d.saturating_add(d2) / saturating_sub / saturating_mul
// Scaling is by `Int`. There is no float-factor multiply and no
// `saturating_div`: division can only fail on a zero divisor, which
// `checked_div` already reports.
```

`PartialEq`, `Eq`, `PartialOrd`, `Ord`, `Default`, `Clone`, `Copy`, `Hash`, `Debug` 및 `Display`를 구현합니다(그리고 `public nanos: Int`와 단위 배율 상수 `NANOS_PER_MICRO`, `NANOS_PER_MILLI`, `NANOS_PER_SEC`, `NANOS_PER_MIN`, `NANOS_PER_HOUR`, `MILLIS_PER_SEC`, `MICROS_PER_SEC`를 노출합니다).
모든 순수 `Duration` 생성자, 단위 접근자, `is_zero()`, `checked_*` / `saturating_*` 산술 메서드는 `pure fn`으로 선언되어 있어 `excludes {Async}` 바운드 오류를 발생시키지 않고 `Maybe.and_then` 같은 동기 콤비네이터 내부에서 직접 조합할 수 있습니다.

---

## `Instant` — 단조 시간 {#instant-monotonic-time}

항상 앞으로만 흐르며, 벽시계 조정(NTP, 서머타임, 수동 시간 변경)의 영향을
받지 않습니다. 경과 시간을 측정할 때 사용하십시오.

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

`Instant`는 `PartialEq`, `Eq`, `PartialOrd`, `Ord`, `Clone`, `Copy`,
`Hash`, `Debug` 및 `Display`를 구현합니다(또한 `Sub<Instant, Output = Duration>`도 구현합니다).

`cmp`로 두 시점을 비교하려면 `core.base.protocols.Ord`를 마운트하십시오.
`early = Instant.from_nanos(17)`과 `late = Instant.from_nanos(43)`에 대해
`early.cmp(&late)`는 `Ordering.Less`를 반환합니다. 인수를 바꾸면
`Ordering.Greater`를 반환합니다. 시점을 자기 자신과 비교하면 `Ordering.Equal`을
반환합니다.

### 일반적인 측정 방법 {#typical-measurement}

```verum
let start = Instant.now();
do_work();
let elapsed = start.elapsed();
print(f"took {elapsed.as_millis()} ms");
```

---

## `Stopwatch` — 일시정지 가능한 단조 시간 측정 {#stopwatch}

`Instant` 및 `Duration`과 동일한 단일 선언 패턴을 따르는 크로스 플랫폼 단조
스톱워치입니다. 시계 읽기는 `core.intrinsics.runtime.time.monotonic_nanos`에
위임하며, 경과 간격은 표준 `Duration` 값을 반환합니다. `Clone`과 `Copy`를
구현합니다.

```verum
mount core.time.{Stopwatch, Duration};

Stopwatch.new() -> Stopwatch        // 실행 상태로 생성
Stopwatch.started() -> Stopwatch    // new()의 명시적 별칭
Stopwatch.stopped() -> Stopwatch    // 0 ns에서 일시정지 상태로 생성

sw.start()                          // 재개 (실행 중이면 동작 없음)
sw.stop()                           // 누적 경과 시간을 유지한 채 일시정지
sw.reset()                          // 경과 시간을 초기화하고 정지
sw.restart()                        // 경과 시간을 초기화하고 즉시 시작
sw.elapsed() -> Duration            // 총 누적 시간 + 현재 실행 시간
sw.lap() -> Duration                // 경과 시간을 반환하고 카운터를 0으로 초기화 (실행 상태 유지)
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

## `SystemTime` — 벽시계 시간 {#systemtime-wall-clock-time}

실제 세계의 시각에 연동됩니다. 시간 조정(NTP, 서머타임, 윤초)의 영향을 받습니다.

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

`core.time.system_time`은 벽시계 Unix 타임스탬프를 위한 자유 편의 함수인
`now_unix_ns()`, `now_unix_us()`, `now_unix_ms()`, `now_unix_s()`, 그리고
`epoch_seconds()`(`now_unix_s()`의 별칭)도 내보냅니다.

### Unix 에포크 도우미 {#unix-epoch-helper}

```verum
let now = SystemTime.now();
let unix_ms = now.duration_since(&SystemTime.UNIX_EPOCH())
    .unwrap_or(Duration.zero())
    .as_millis();
```

### 상황별 선택 기준 {#when-to-use-which}

| 목적 | 사용 타입 |
|---|---|
| 경과 시간 측정 | `Instant` |
| 일시정지 / 재개 / 랩(lap) 시간 측정 | `Stopwatch` |
| 미래 작업 예약 | `Instant.now() + duration` |
| 로그용, 사용자 표시용 타임스탬프 | `SystemTime` |
| 파일시스템 `mtime`과 비교 | `SystemTime` |
| 영속 레코드로 저장 | `SystemTime` (UNIX 에포크로 변환) |

---

## 대기(Sleep) {#sleep}

```verum
Time.sleep(duration)                            // blocking
Time.sleep_ms(ms)                               Time.sleep_secs(secs)

sleep(duration).await                            // async (from core.async)
sleep_until(instant).await
```

---

## 반복 인터벌 (`core.async.interval`) {#repeating-intervals-core-async-interval}

`Interval`(블로킹 `tick() -> Int`)과 `AsyncInterval`(`Item = ()`인 `Stream`)은
`AsyncInterval`이 `core.async.poll`과 `core.async.stream`에 의존하므로
`core.time`이 아닌 **`core.async.interval`**(Ring 3)에 위치합니다.

```verum
mount core.async.interval.{Interval, AsyncInterval, interval, interval_ms};
```

전체 API 레퍼런스와 `core.async.interval.Interval`,
`core.async.interval.AsyncInterval`, `core.async.timer.TimerInterval`,
`core.async.stream.StreamInterval` 간의 비교 표는
**[`core.async` → 타이머와 인터벌](/ko/docs/stdlib/async#timers)**을 참고하십시오.

---

## `Time` 네임스페이스 {#time-namespace}

편의용 정적 메서드를 제공합니다. 벽시계 시간은 의도적으로 여기에 포함되지
않았습니다: 벽시계 시간은 누구나 호출할 수 있는 정적 메서드가 아니라 `Clock`
컨텍스트를 통해 접근하는 역량(capability)입니다. 단조 시점을 얻으려면
`Instant.now()`를 사용하십시오.

```verum
Time.now() -> Duration                  // monotonic, since epoch
Time.monotonic() -> Int                 // raw nanoseconds
Time.sleep(duration)
Time.sleep_ms(ms)                       Time.sleep_secs(secs)
```

---

## 저수준 인트린직 {#low-level-intrinsics}

이러한 `@requires_runtime` 인트린직은 `core.intrinsics.runtime.time`에 위치하며(`core.time`에서 다시 내보내지 않음) 상위 수준의 `Instant`, `SystemTime`, `Stopwatch` 및 `Time` API를 뒷받침합니다:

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

## 로그용 타임스탬프 {#timestamps-for-logs}

절대 시각과 단조 경과 시간을 함께 기록하는 일반적인 관용구입니다:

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

## `rfc3339` — ISO 8601 타임스탬프 {#rfc3339-iso-8601-timestamps}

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

외부 수학 인트린직 의존성 없이 Howard Hinnant의 `civil-from-days` 날짜
산술을 사용하는 완전한 RFC 3339 문법 구현입니다. 대소문자를 구분하지 않는
`T` / `Z` 구분자, `T` 대신 공백 허용, 나노초 정밀도 소수부(9자리로 채우거나
자름), 파싱 시 오프셋 보존 및 이를 적용한 `unix_seconds`의 실제 UTC 변환을
지원합니다. `core.time.rfc3339`는 `format_utc_with_nanos`,
`format_iso8601_basic`, `now_utc`, `add_seconds` 및 `diff_seconds`도
내보냅니다. `Rfc3339Time`은 `Eq`, `Clone` 및 `Debug`를 파생하며,
`Rfc3339Error`(`Malformed(Text) | InvalidField(Text) | OutOfRange(Text)`)는
`Display`, `Debug`, `PartialEq` 및 `Eq`를 구현합니다. 2012년 이전의 `:60` 윤초는
파싱 시 허용되며 Unix 초 출력에서는 `:59`로 병합됩니다.

## `cron` — crontab 표현식 평가기 {#cron-crontab-expression-evaluator}

```verum
mount core.time.cron.{CronExpr, CronError};

let c = CronExpr.parse(&Text.from("*/5 8-18 * * MON-FRI"))?;
let next_unix = c.next_after_unix(now_unix)?;
```

잘못된 형태의 스케줄은 `CronError`(`WrongFieldCount(Int) | InvalidField(Text) | ValueOutOfRange(Text)`이며 `Display`, `Debug`, `PartialEq`, `Eq`를 구현함)를 반환합니다.

POSIX 5필드 crontab을 파싱합니다:

```
┌─── minute (0-59)
│ ┌── hour (0-23)
│ │ ┌─ day-of-month (1-31)
│ │ │ ┌ month (1-12; JAN-DEC)
│ │ │ │ ┌ day-of-week (0-6; SUN-SAT)
│ │ │ │ │
* * * * *
```

모든 구문 형식(`*`, 리터럴, `a-b`, `a-b/s`, `*/s`, `a,b,c`), 대소문자를
구분하지 않는 `JAN..DEC` / `SUN..SAT` 별칭, 그리고 DOM과 DOW가 모두
명시적으로 제한될 때의 vixie-cron OR 의미론(1987년 Paul Vixie의 재작성
이후 표준 cron 동작)을 지원합니다.

`next_after_unix`는 가장 거친 필드 단위 건너뛰기 스케줄링을 사용하여,
일치 시점으로부터 멀리 떨어져 있을 때 최악의 경우 스캔을 분 단위에서 월
단위로 줄입니다. 실행 시점이 존재하지 않는 병리적 명세에 대비해 8년 탐색
상한이 적용됩니다.

---

## `duration_parse` — 사람이 읽을 수 있는 기간 문자열 {#durationparse-human-readable-duration-strings}

```verum
mount core.time.duration_parse;

let d: Duration = duration_parse.parse(&Text.from("1h30m"))?;       // 1 h + 30 min
let t: Duration = duration_parse.parse(&Text.from("500ms"))?;       // 500 ms
let f: Duration = duration_parse.parse(&Text.from("1.5s"))?;        // 1.5 s
let n: Duration = duration_parse.parse(&Text.from("-15m"))?;        // negative span
let i: Duration = duration_parse.parse(&Text.from("PT1H30M"))?;     // ISO 8601
```

두 가지 문법을 인식합니다:

| 형식 | 예제 | 비고 |
|------|---------|-------|
| 간결한 Go 스타일 | `1h30m`, `500ms`, `2h 30m` | 공백 허용, 소수점 허용 |
| ISO 8601 기간 | `PT1H30M`, `P1D`, `PT0.5S` | 다국어 설정 파일 호환 |

### 지원되는 단위 {#supported-units}

| 단위 | 접미사 | 예제 |
|------|--------|---------|
| 나노초 | `ns` | `100ns` |
| 마이크로초 | `us` / `µs` | `250us` |
| 밀리초 | `ms` | `500ms` |
| 초 | `s` | `30s` |
| 분 | `m` | `5m` |
| 시간 | `h` | `2h` |
| 일 | `d` | `7d` |
| 주 | `w` | `1w` |

설정 파일(`timeout = "30s"`), CLI 플래그(`--interval 5m`), 스케줄러 API에서
사용됩니다. `MAX_DURATION_INPUT_BYTES`(`256`)보다 긴 입력은 파싱 전에 거부됩니다.
`DurationParseError`(`Empty | Malformed(Text) | UnknownUnit(Text) | Overflow | InputTooLong { public limit_bytes: Int }`)는
`Display`, `Debug`, `PartialEq` 및 `Eq`를 구현하며, 오타가 발생하면 기본값으로 조용히
대체하는 대신 `DurationParseError.UnknownUnit` 오류를 반환합니다.

## `julian` — 율리우스일 ↔ Unix / 그레고리력 {#julian-julian-day-unix-gregorian}

```verum
mount core.time.julian;
```

율리우스일(Julian Day, JD)은 기원전 4713년 1월 1일(역산 율리우스력) UTC
정오부터의 연속 일수입니다. SQLite의 `julianday(...)` / `strftime('%J', ...)`는
타임스탬프를 이 형식으로 저장하며, 천문학 및 천체력 계산에서도 사용됩니다.

### 에포크 상수 {#epoch-constants}

| 상수 | 값 | 기준 |
|----------|-------|-----------|
| `JD_UNIX_EPOCH` | 2440587.5 | 1970-01-01 00:00 UTC |
| `JD_J2000` | 2451545.0 | 2000-01-01 12:00 UTC |
| `JD_MJD_EPOCH` | 2400000.5 | 수정 율리우스일 기준 (1858-11-17) |
| `SECS_PER_DAY` / `MILLIS_PER_DAY` | `86_400` / `86_400_000` | 정수 일 단위 배율 (`Float64`용 `SECS_PER_DAY_F`, `MILLIS_PER_DAY_F`) |

### 변환 API {#conversion-surface}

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

알고리즘은 Richards(*Mapping Time*, 1998)를 따릅니다. 일수(day-number) 경로는
정수 산술로 처리되며, 하루 중 소수 시각(fractional time-of-day)만 `Float64`를
사용합니다. `Float64`의 53비트 가수는 1970년 전후 ±8천만 년 동안 밀리초
해상도를 손실 없이 표현합니다.

---

## 알려진 제한 사항 {#open-defects}

`Duration`은 부호 있는 타입이므로 `Duration.nanos(-1).as_nanos()`와
`Duration.from_nanos(-1).as_nanos()`는 모두 `-1`을 반환하며,
`duration_parse.parse(&Text.from("-15m"))`은 음수 간격을 허용합니다.
`duration_since`는 `Int64` 나노초 범위를 초과할 때 결과를 감싸지(wrap) 않고
`Overflow`를 보고합니다. 나머지 제한 사항은 아래와 같습니다.

| 모듈 | 현재 제한 사항 | 비고 |
|---|---|---|
| `cron.vr` | vixie-cron 확장 구문(`@hourly`/`W`/`L`/`#n`)을 지원하지 않습니다. | 표준 5필드 POSIX crontab 표현식만 파싱됩니다. |

## 함께 보기 {#see-also}

- **[async → 타이머](/ko/docs/stdlib/async#timers)** — `sleep`, `timeout`, `Interval`.
- **[intrinsics](/ko/docs/stdlib/intrinsics)** — `monotonic_nanos`, `rdtsc`, `rdtscp`.
- **[sys](/ko/docs/stdlib/sys)** — 플랫폼 `clock_gettime` / libSystem 대응 함수.
- **[`stdlib/database`](/ko/docs/stdlib/database)** — 네이티브 SQLite는 `julianday(...)` / `date(...)` 타임스탬프에 `julian`을 사용합니다.
