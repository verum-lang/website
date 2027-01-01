---
sidebar_position: 2
title: time
description: "Duration, Instant, SystemTime, RFC 3339, cron, розбір тривалостей і юліанський день — монотонний та системний час."
status: partial
status_detail: "Тести відповідності в інтерпретаторі проходять для duration_parse, system_time, rfc3339, interval та cron (stable); duration, julian, stopwatch, instant і mod мають виміряне часткове покриття в інтерпретаторі, тоді як паритет із нативним AOT відстежується окремо."
locale: "uk"
canonicalId: "stdlib/time"
canonicalSha256: "b84d28f39ea73dae"
slug: "/uk/docs/stdlib/time"
---

# `core.time` — Тривалості, моменти часу, календарі {#core-time-durations-instants-calendars}

Монотонний час (`Instant`), системний час (`SystemTime`), знакові
наносекундні тривалості (`Duration`), часові мітки RFC 3339, планування за
POSIX crontab, людинозрозумілий розбір тривалостей та перетворення юліанського дня.
`core.time` розташований у **Кільці 2 (`data`)**; повторювані таймери (`Interval` та
`AsyncInterval`) живуть у [`core.async.interval`](/uk/docs/stdlib/async#timers)
(Кільце 3), оскільки `AsyncInterval` реалізує `Stream`.

| Файл | Вміст |
|---|---|
| `duration.vr` | `Duration` — знаковий наносекундний проміжок часу + постфіксні конструктори на `Int` |
| `duration_parse.vr` | Парсер людинозрозумілих рядків тривалості (`"1h30m"`, `"500ms"`, ISO 8601 `"PT…"`) |
| `instant.vr` | `Instant` — монотонна точка в часі |
| `stopwatch.vr` | `Stopwatch` — монотонний секундомір із паузою (`start`, `stop`, `lap`, `elapsed`, `restart`) |
| `system_time.vr` | `SystemTime`, `SystemTimeError`, допоміжні функції епохи Unix (`now_unix_*`, `epoch_seconds`) |
| `rfc3339.vr` | Парсер і форматувальник часових міток RFC 3339 |
| `cron.vr` | 5-польний POSIX-парсер crontab та планувальник наступного спрацювання |
| `julian.vr` | Перетворення юліанського дня ↔ Unix / григоріанський календар (Richards 1998) |
| `mod.vr` | Простір імен `Time` + реекспорти |

## Швидкий старт {#quick-start}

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

### Вибір типу часу {#choosing-a-time-type}

| Потреба | Використовуйте | Гарантія годинника |
|---|---|---|
| Проміжок часу, тайм-аут або арифметична різниця | `Duration` (`core.time`) | Знакові наносекунди (`Int`); розбирайте людиночитані рядки за допомогою `core.time.duration_parse.parse` |
| Вимірювання витраченої затримки або дедлайнів | `Instant` / `Stopwatch` | Монотонний — ніколи не стрибає назад при змінах NTP/DST |
| Календарна мітка часу для журналів або сховища | `SystemTime` / `core.time.rfc3339` | Цивільний UTC / епоха Unix; може коригуватися при синхронізації годинника |
| Повторюваний календарний розклад (`0 9 * * 1-5`) | `CronExpr` (`core.time.cron`) | Чисте обчислення наступного спрацювання 5-польного POSIX crontab у UTC |
| Історичні дати / SQLite `julianday` | `core.time.julian` | Пролептичний григоріанський календар ↔ юліанський день / модифікований юліанський день |
| Асинхронний періодичний потік тіків | [`core.async.interval`](/uk/docs/stdlib/async#timers) | Реалізує `Stream` на асинхронних виконавцях Кільця 3 |

## Статус модуля {#module-status}

Кожен модуль `core.time.*` має явний статус відповідності — той самий
контракт, що й [`core.base`](./base.md#module-status) та
[`core.collections`](./collections.md#module-status). Рядок статусу —
це таблиця істинності щодо публічного API модуля, перевіреного набором
`core-tests/time/<module>/` на обох рівнях: Рівень 0 (інтерпретатор) і Рівень 1
(AOT). Розбіжність між рівнями сама по собі є помилкою тесту.

| Статус | Значення |
|---|---|
| **complete** | Усе, що вимагає **stable**, плюс поріг покриття, який інвентар відповідності встановлює для найвищої оцінки: алгебраїчні закони зафіксовано тестами властивостей, міжмодульну інтеграцію зі стандартною бібліотекою перевірено, а результати аудиту модуля впроваджено або маршрутизовано. Модуль зі статусом **stable** переходить у **complete** лише після виконання цих умов — ці два статуси не є синонімами. |
| **stable** | Кожен публічний метод перевірено тестами відповідності в інтерпретаторі + AOT; алгебраїчні закони зафіксовано. |
| **partial** | Підмножина стабільна; решта заблокована дефектами вищих рівнів, задокументованими для кожного модуля. |
| **regression-only** | Тести впираються в дефекти рівня мови (перемапування ідентифікаторів функцій при міжмодульних викликах допоміжних функцій, розв'язання `monotonic_nanos` через архів, …). |
| **undocumented** | Знімок із вихідного коду; фіксації відповідності під час виконання ще немає. |
| **unverified** | Набір тестів відповідності ще не запускався для цього модуля, тож жоден запис у його рядку не є вимірюванням. Відмінність від **undocumented**: модуль УЖЕ маршрутизовано в `core-tests/`, але жодного результату не зафіксовано з часу перевірки життєздатності, яка почала його вимагати. |

| Модуль | Статус | Набір тестів відповідності |
|---|---|---|
| `duration.vr` | **partial** | [core-tests/time/duration](https://github.com/verum-lang/verum/tree/main/core-tests/time/duration) — конструктори й аксесори на основі записів, знакове розкладання, від'ємний вивід `Debug` та захист множення `Int.MIN × -1` мають регресійне покриття. Сортування записів та `d / Int` у тестовому конвеєрі залишаються зафіксованими обмеженнями. Ширша нативна ревалідація очікує виконання. |
| `duration_parse.vr` | **stable** | [core-tests/time/duration_parse](https://github.com/verum-lang/verum/tree/main/core-tests/time/duration_parse) — проходить під інтерпретатором і покриває розбір людиночитаних тривалостей та ISO 8601 разом зі структурованими шляхами помилок; ширша валідація паритету з AOT відстежується окремо. |
| `instant.vr` | **partial** | [core-tests/time/instant](https://github.com/verum-lang/verum/tree/main/core-tests/time/instant) — `Instant.now` та `Time.monotonic` використовують `core.intrinsics.runtime.time.monotonic_nanos`. Знакова арифметика, перевірки пройденого часу та оборотні перетворення записів проходять під інтерпретатором; граничні випадки насичення та сортування записів відстежуються окремо. |
| `stopwatch.vr` | **partial** | [core-tests/time/stopwatch](https://github.com/verum-lang/verum/tree/main/core-tests/time/stopwatch) — кросплатформний `Stopwatch` на основі `monotonic_nanos` і `Duration`, що охоплює `new`, `started`, `stopped`, `start`, `stop`, `reset`, `restart`, `elapsed`, `lap` та `is_running`. |
| `system_time.vr` | **stable** | [core-tests/time/system_time](https://github.com/verum-lang/verum/tree/main/core-tests/time/system_time) — нормалізовані з переносом знакові `checked_add`/`checked_sub` зі збереженням `nanos ∈ [0, 1e9)`, семантика знакової шкали часу, де `Maybe.None` сигналізує переповнення `Int64`, а доепохові мітки часу залишаються валідними (узгоджено з `from_timestamp(-100)`), та нормалізація від'ємних вхідних значень через `floor` у `from_timestamp_millis`. Сортування записів залишається відомим обмеженням. |
| `rfc3339.vr` | **stable** | [core-tests/time/rfc3339](https://github.com/verum-lang/verum/tree/main/core-tests/time/rfc3339) — покриття інтерпретатором включає форматування в UTC і зі зміщеннями, евклідове розбиття днів до 1970 року та оборотний розбір. |
| `cron.vr` | **stable** | [core-tests/time/cron](https://github.com/verum-lang/verum/tree/main/core-tests/time/cron) — покриття інтерпретатором включає floor-семантику `decompose` та вирівнювання хвилин для моментів до епохи. |
| `julian.vr` | **partial** | [core-tests/time/julian](https://github.com/verum-lang/verum/tree/main/core-tests/time/julian) — чисті календарні перетворення на `Int`/`Float` проходять під інтерпретатором і покривають майже всі випадки під AOT. |
| `mod.vr` | **partial** | [core-tests/time/mod](https://github.com/verum-lang/verum/tree/main/core-tests/time/mod) — сфокусовані контрольні тести інтерпретатора покривають від'ємні тривалості сну, оборотні перетворення конструкторів/аксесорів живого годинника та обрамлення monotonic/`Instant`; граничні випадки форматування відстежуються окремо. |

Покриття інтерпретатором і нативне покриття є роздільними. Помодульні
аудити фіксують незавершені нативні перевірки, включно зі шляхами байтових
зрізів та диспетчеризації методів. Результат `stable` в інтерпретаторі
не встановлює паритету з AOT; підвищення до `complete` вимагає покриття,
визначеного в [конвенції статусів](./status-convention.md).

Таблиця статусів є істиною часу виконання, а не анотацією `lifecycle`
у файлі: `lifecycle: Lifecycle.Definition` в `@arch_module(...)` є оголошенням
життєвого циклу вихідного модуля, тоді як таблиця вище фіксує те, що середовище
виконання надає зараз. Коли вони розходяться, джерелом істини для викликачів є
таблиця.

---

## `Duration` {#duration}

Проміжок часу з наносекундною точністю.

### Створення {#construction}

```verum
Duration.new(secs: Int, nanos: Int) -> Duration
```

| Конструктор | Короткий псевдонім | Значення |
|---|---|---|
| `Duration.zero()` | — | Тривалість нульової довжини (`0 нс`) |
| `Duration.max_value()` | — | Максимальна представна знакова тривалість (`Int.max_value()` нс) |
| `Duration.from_nanos(n)` | `Duration.nanos(n)` | `n` наносекунд (зі знаком) |
| `Duration.from_micros(n)` | `Duration.micros(n)` | `n` мікросекунд (зі знаком) |
| `Duration.from_millis(n)` | `Duration.millis(n)` | `n` мілісекунд (зі знаком) |
| `Duration.from_secs(n)` | `Duration.secs(n)` | `n` секунд (зі знаком) |
| `Duration.from_minutes(n)` | `Duration.mins(n)` | `n` хвилин (зі знаком) |
| `Duration.from_hours(n)` | `Duration.hours(n)` | `n` годин (зі знаком) |
| `Duration.from_days(n)` | — | `n` 24-годинних діб (зі знаком) |
| `Duration.from_weeks(n)` | — | `n` 7-денних тижнів (зі знаком) |
| `Duration.from_secs_f64(f)` | — | Дробові секунди, усічені в бік нуля до наносекунд |

`Duration` є **знаковим**, і кожен конструктор зберігає знак:
`Duration.from_nanos(-1).as_nanos()` дорівнює `-1`, а не нулю. Віднімання
зберігає від'ємний результат замість обмеження нулем — звертайтеся до
`saturating_sub`, коли потрібне обмеження до нуля. Саме це дає змогу
`duration_parse.parse(&Text.from("-15m"))` означати п'ятнадцять хвилин
назад, і це відповідає Go, Java та C++, а не Rust.

`Duration.zero()` та `Duration.max_value()` є статичними методами (асоційованих
констант `Duration.ZERO` або `Duration.MAX` немає). Короткі
конструктори (`Duration.nanos`, `.micros`, `.millis`, `.secs`, `.mins`,
`.hours`) делегують безпосередньо до того самого подання, що й їхні
відповідники `from_*`.

### Літеральний цукор (на будь-якому цілому числі) {#literal-sugar-on-any-integer}

```verum
5.nanos()       5.micros()      5.millis()
5.secs()        5.mins()        5.hours()
// Сімейство навмисно зупиняється на `hours`: воно точно дзеркалить власні
// короткі конструктори `Duration` без синонімів. Для довших інтервалів називайте
// конструктор явно — `Duration.from_days(5)`, `Duration.from_weeks(2)`.
```

### Перегляд значень {#inspection}

```verum
d.as_nanos() -> Int        d.as_micros() -> Int
d.as_millis() -> Int       d.as_secs() -> Int
d.as_minutes() -> Int      d.as_hours() -> Int
d.as_days() -> Int         d.as_weeks() -> Int
d.as_secs_f64() -> Float
d.subsec_nanos() -> Int    d.subsec_micros() -> Int    d.subsec_millis() -> Int
d.is_zero() -> Bool
```

### Арифметика {#arithmetic}

```verum
d + d2        d - d2        d * n         d / n
d.checked_add(d2) / checked_sub / checked_mul / checked_div -> Maybe<Duration>
d.saturating_add(d2) / saturating_sub / saturating_mul
// Масштабування виконується на `Int`. Множення на дійсний множник і
// `saturating_div` відсутні: ділення може завершитися помилкою лише при нульовому дільнику,
// про що вже повідомляє `checked_div`.
```

Реалізує протоколи `PartialEq`, `Eq`, `PartialOrd`, `Ord`, `Default`, `Clone`, `Copy`, `Hash`, `Debug` і `Display` (та відкриває `public nanos: Int`, а також константи масштабів одиниць `NANOS_PER_MICRO`, `NANOS_PER_MILLI`, `NANOS_PER_SEC`, `NANOS_PER_MIN`, `NANOS_PER_HOUR`, `MILLIS_PER_SEC`, `MICROS_PER_SEC`).
Усі чисті конструктори `Duration`, методи доступу до одиниць, `is_zero()` та
арифметичні методи `checked_*` / `saturating_*` оголошені як `pure fn`, тому
вони безпосередньо поєднуються всередині синхронних комбінаторів на кшталт
`Maybe.and_then`, не викликаючи помилки обмеження `excludes {Async}`.

---

## `Instant` — монотонний час {#instant-monotonic-time}

Завжди рухається вперед. Не піддається коригуванням системного часу (NTP, перехід
на літній/зимовий час, ручні зміни часу). Використовуйте для вимірювання витраченого часу.

```verum
Instant.now() -> Instant

i.elapsed() -> Duration                 // від цього моменту
i.duration_since(earlier) -> Maybe<Duration>   // None, якщо i < earlier
i.saturating_duration_since(earlier) -> Duration  // нуль, якщо i < earlier

i.checked_add(duration) -> Maybe<Instant>
i.checked_sub(duration) -> Maybe<Instant>
Instant.from_nanos(nanos) -> Instant     i.as_nanos() -> Int
i + duration        i - duration        i - other -> Duration
i < other    i == other                   // порівняння
```

`Instant` реалізує `PartialEq`, `Eq`, `PartialOrd`, `Ord`, `Clone`, `Copy`,
`Hash`, `Debug` і `Display` (а також `Sub<Instant, Output = Duration>`).

Підключіть `core.base.protocols.Ord`, щоб порівнювати два моменти часу через `cmp`. Для
`early = Instant.from_nanos(17)` і `late = Instant.from_nanos(43)`
виклик `early.cmp(&late)` повертає `Ordering.Less`. Перестановка аргументів повертає
`Ordering.Greater`. Порівняння моменту часу із самим собою повертає `Ordering.Equal`.

### Типове вимірювання {#typical-measurement}

```verum
let start = Instant.now();
do_work();
let elapsed = start.elapsed();
print(f"took {elapsed.as_millis()} ms");
```

---

## `Stopwatch` — монотонний секундомір із паузою {#stopwatch}

Кросплатформний монотонний секундомір, що дотримується того самого патерну
єдиного оголошення, як і `Instant` та `Duration`. Зчитування годинника
делегується до `core.intrinsics.runtime.time.monotonic_nanos`, а витрачені
інтервали повертаються як канонічні значення `Duration`. Реалізує `Clone` та `Copy`.

```verum
mount core.time.{Stopwatch, Duration};

Stopwatch.new() -> Stopwatch        // створюється запущеним
Stopwatch.started() -> Stopwatch    // явний псевдонім для new()
Stopwatch.stopped() -> Stopwatch    // створюється на паузі з 0 нс

sw.start()                          // відновити (без дії, якщо вже працює)
sw.stop()                           // поставити на паузу, зберігши накопичений витрачений час
sw.reset()                          // очистити витрачений час і зупинити
sw.restart()                        // очистити витрачений час і одразу запустити
sw.elapsed() -> Duration            // загальний накопичений час + тривалість поточного запуску
sw.lap() -> Duration                // повернути витрачений час і обнулити лічильник (зберігає стан роботи)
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

## `SystemTime` — системний час {#systemtime-wall-clock-time}

Прив'язаний до реального календарного часу. Підлягає коригуванням (NTP, літній/зимовий час, високосні секунди).

```verum
SystemTime.now() -> SystemTime
SystemTime.UNIX_EPOCH() -> SystemTime    // 1970-01-01T00:00:00Z (статична функція)
SystemTime.from_timestamp(secs: Int) -> SystemTime
SystemTime.from_timestamp_millis(ms: Int) -> SystemTime

t.duration_since(&earlier) -> Result<Duration, SystemTimeError>
t.duration_since_epoch() -> Duration
t.elapsed() -> Result<Duration, SystemTimeError>
t.timestamp() -> Int                     // цілі секунди Unix
t.timestamp_millis() -> Int              // мілісекунди Unix
t.timestamp_nanos() -> Int               // наносекунди Unix
t.checked_add(duration) -> Maybe<SystemTime>
t.checked_sub(duration) -> Maybe<SystemTime>
t + duration        t - duration
t < other    t == other

type SystemTimeError is
    | WentBackwards(Duration)      // `earlier` пізніше за `self`
    | Overflow;                    // інтервал не вміщується в наносекунди Int64

err.duration() -> Duration         // зворотний інтервал; нуль для `Overflow`
```

`core.time.system_time` також експортує вільні допоміжні функції для системних міток часу Unix: `now_unix_ns()`, `now_unix_us()`, `now_unix_ms()`, `now_unix_s()` та `epoch_seconds()` (псевдонім для `now_unix_s()`).

### Допоміжний приклад з епохою Unix {#unix-epoch-helper}

```verum
let now = SystemTime.now();
let unix_ms = now.duration_since(&SystemTime.UNIX_EPOCH())
    .unwrap_or(Duration.zero())
    .as_millis();
```

### Коли що використовувати {#when-to-use-which}

| Потреба | Що використовувати |
|---|---|
| Виміряти витрачений час | `Instant` |
| Відлік із паузою / відновленням / колами (lap) | `Stopwatch` |
| Запланувати майбутню роботу | `Instant.now() + duration` |
| Часова мітка для журналів, показу користувачеві | `SystemTime` |
| Порівняти з `mtime` файлової системи | `SystemTime` |
| Зберегти як персистентний запис | `SystemTime` (перетворити в епоху UNIX) |

---

## Затримка виконання (Sleep) {#sleep}

```verum
Time.sleep(duration)                            // блокувальний
Time.sleep_ms(ms)                               Time.sleep_secs(secs)

sleep(duration).await                            // асинхронний (з core.async)
sleep_until(instant).await
```

---

## Повторювані інтервали (`core.async.interval`) {#repeating-intervals-core-async-interval}

`Interval` (блокувальний `tick() -> Int`) та `AsyncInterval` (`Stream` із `Item = ()`) живуть у **`core.async.interval`** (Кільце 3), а не в `core.time`, оскільки `AsyncInterval` залежить від `core.async.poll` і `core.async.stream`.

```verum
mount core.async.interval.{Interval, AsyncInterval, interval, interval_ms};
```

Див. **[`core.async` → Таймери та інтервали](/uk/docs/stdlib/async#timers)** для повного довідника API та порівняльної таблиці між `core.async.interval.Interval`, `core.async.interval.AsyncInterval`, `core.async.timer.TimerInterval` і `core.async.stream.StreamInterval`.

---

## Простір імен `Time` {#time-namespace}

Зручні статичні методи. Системного часу тут навмисно немає:
це можливість (capability), доступ до якої відбувається через контекст `Clock`, а не статичний
метод, який може викликати будь-хто. Для монотонного моменту використовуйте `Instant.now()`.

```verum
Time.now() -> Duration                  // монотонний, від епохи
Time.monotonic() -> Int                 // сирі наносекунди
Time.sleep(duration)
Time.sleep_ms(ms)                       Time.sleep_secs(secs)
```

---

## Низькорівневі інтринсики {#low-level-intrinsics}

Ці інтринсики з `@requires_runtime` містяться в `core.intrinsics.runtime.time`
(вони не реекспортуються з `core.time`) і забезпечують роботу високорівневих
API `Instant`, `SystemTime`, `Stopwatch` та `Time`:

```verum
mount core.intrinsics.runtime.time.{
    monotonic_nanos,
    realtime_nanos,
    realtime_secs,
    sleep_ms,
    sleep_ns,
};

// monotonic_nanos() -> UInt64           // CLOCK_MONOTONIC / еквівалент
// realtime_nanos() -> UInt64            // CLOCK_REALTIME / еквівалент
// realtime_secs() -> Int64
// sleep_ms(ms: UInt64) / sleep_ns(ns: UInt64)
```

---

## Часові мітки для журналів {#timestamps-for-logs}

Поширена ідіома — записувати абсолютний час і монотонний витрачений час:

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

## `rfc3339` — часові мітки ISO 8601 {#rfc3339-iso-8601-timestamps}

```verum
mount core.time.rfc3339.{Rfc3339Time, parse, format_utc, format_with_offset};

// Розбір.
let t = parse(&Text.from("2026-04-22T14:30:00.123Z")).unwrap();
assert_eq(t.unix_seconds, 1_776_868_200);
assert_eq(t.nanos, 123_000_000);
assert_eq(t.offset_minutes, 0);

// Форматування.
let s = format_utc(t.unix_seconds, t.nanos);
let tz = format_with_offset(t.unix_seconds, 0, 180);  // +03:00
```

Повна граматика RFC 3339 з календарною арифметикою Говарда Гіннанта civil-from-days
(без зовнішньої залежності від математичних інтринсиків). Нечутливі до
регістру роздільники `T` / `Z`, допуск пробілу замість `T`,
дробові частки з наносекундною точністю (доповнені/усічені до 9 цифр),
зміщення зберігається при розборі й застосовується для зсуву `unix_seconds`
до істинного UTC. `core.time.rfc3339` також експортує `format_utc_with_nanos`,
`format_iso8601_basic`, `now_utc`, `add_seconds` і `diff_seconds`.
`Rfc3339Time` виводить `Eq`, `Clone` і `Debug`, а `Rfc3339Error`
(`Malformed(Text) | InvalidField(Text) | OutOfRange(Text)`) реалізує
`Display`, `Debug`, `PartialEq` та `Eq`. Високосні секунди `:60` до 2012 року
приймаються при розборі та зводяться до `:59` у виході `unix_seconds`.

## `cron` — обчислювач виразів crontab {#cron-crontab-expression-evaluator}

```verum
mount core.time.cron.{CronExpr, CronError};

let c = CronExpr.parse(&Text.from("*/5 8-18 * * MON-FRI"))?;
let next_unix = c.next_after_unix(now_unix)?;
```

Некоректні розклади повертають `CronError` (`WrongFieldCount(Int) | InvalidField(Text) | ValueOutOfRange(Text)`, що реалізує `Display`, `Debug`, `PartialEq` та `Eq`).

Розбирає 5-польний POSIX crontab:

```
┌─── хвилина (0-59)
│ ┌── година (0-23)
│ │ ┌─ день місяця (1-31)
│ │ │ ┌ місяць (1-12; JAN-DEC)
│ │ │ │ ┌ день тижня (0-6; SUN-SAT)
│ │ │ │ │
* * * * *
```

Підтримує кожну синтаксичну форму (`*`, літерал, `a-b`, `a-b/s`, `*/s`, `a,b,c`),
нечутливі до регістру псевдоніми `JAN..DEC` / `SUN..SAT` та OR-семантику
vixie-cron, коли явно обмежені як день місяця (DOM), так і день тижня (DOW)
(типова поведінка cron із часів переписування Пола Віксі у 1987 році).

`next_after_unix` використовує планування з пропуском за найгрубшим полем, щоб скоротити
найгірший випадок сканування з похвилинного до помісячного,
коли збіг далеко. 8-річна межа пошуку захищає від
патологічних специфікацій, які не допускають жодного спрацювання.

---

## `duration_parse` — людинозрозумілі рядки тривалості {#durationparse-human-readable-duration-strings}

```verum
mount core.time.duration_parse;

let d: Duration = duration_parse.parse(&Text.from("1h30m"))?;       // 1 год + 30 хв
let t: Duration = duration_parse.parse(&Text.from("500ms"))?;       // 500 мс
let f: Duration = duration_parse.parse(&Text.from("1.5s"))?;        // 1.5 с
let n: Duration = duration_parse.parse(&Text.from("-15m"))?;        // від'ємний інтервал
let i: Duration = duration_parse.parse(&Text.from("PT1H30M"))?;     // ISO 8601
```

Розпізнаються дві граматики:

| Форма | Приклад | Примітки |
|---|---|---|
| Компактна в стилі Go | `1h30m`, `500ms`, `2h 30m` | пробіли допускаються; дробові значення дозволені |
| Тривалість ISO 8601 | `PT1H30M`, `P1D`, `PT0.5S` | міжмовні конфігураційні файли |

### Підтримувані одиниці {#supported-units}

| Одиниця | Суфікс | Приклад |
|---|---|---|
| наносекунди | `ns` | `100ns` |
| мікросекунди | `us` / `µs` | `250us` |
| мілісекунди | `ms` | `500ms` |
| секунди | `s` | `30s` |
| хвилини | `m` | `5m` |
| години | `h` | `2h` |
| дні | `d` | `7d` |
| тижні | `w` | `1w` |

Використовується у конфігураційних файлах (`timeout = "30s"`), прапорцях CLI (`--interval 5m`)
та API планувальника. Вхідні рядки, довші за `MAX_DURATION_INPUT_BYTES` (`256`),
відхиляються перед розбором. `DurationParseError`
(`Empty | Malformed(Text) | UnknownUnit(Text) | Overflow | InputTooLong { public limit_bytes: Int }`)
реалізує `Display`, `Debug`, `PartialEq` та `Eq`; друкарські помилки виявляються як
`DurationParseError.UnknownUnit`, а не підміняються мовчазним значенням за замовчуванням.

## `julian` — юліанський день ↔ Unix / григоріанський календар {#julian-julian-day-unix-gregorian}

```verum
mount core.time.julian;
```

Юліанський день (JD) — це безперервний лічильник днів від полудня UTC
4713-01-01 до н. е. (пролептичний юліанський календар). Функції SQLite
`julianday(...)` / `strftime('%J', ...)` зберігають часові мітки в цій
формі; астрономічні та ефемеридні обчислення також використовують її.

### Константи епох {#epoch-constants}

| Константа | Значення | Опорна дата |
|---|---|---|
| `JD_UNIX_EPOCH` | 2440587.5 | 1970-01-01 00:00 UTC |
| `JD_J2000` | 2451545.0 | 2000-01-01 12:00 UTC |
| `JD_MJD_EPOCH` | 2400000.5 | База модифікованого юліанського дня (1858-11-17) |
| `SECS_PER_DAY` / `MILLIS_PER_DAY` | `86_400` / `86_400_000` | Цілочисельні масштаби доби (`SECS_PER_DAY_F`, `MILLIS_PER_DAY_F` для `Float64`) |

### Інтерфейс перетворень {#conversion-surface}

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

Алгоритми взято з Річардса (*Mapping Time*, 1998). Шлях номера дня
використовує цілочисельну арифметику; лише дробова частка часу доби використовує
`Float64` — 53-бітова мантиса `Float64` переносить мілісекундну точність
без втрат у межах ±80 мільйонів років навколо 1970 року.

---

## Відомі обмеження {#open-defects}

`Duration` є знаковим: `Duration.nanos(-1).as_nanos()` і
`Duration.from_nanos(-1).as_nanos()` обидва повертають `-1`, а
`duration_parse.parse(&Text.from("-15m"))` приймає від'ємний інтервал.
`duration_since` повідомляє про `Overflow` за межами наносекундного діапазону `Int64`,
а не зациклює результат. Решту обмежень наведено нижче.

| Модуль | Поточне обмеження | Примітки |
|---|---|---|
| `cron.vr` | Немає підтримки розширень vixie-cron (`@hourly`/`W`/`L`/`#n`). | Розбираються лише стандартні 5-польні вирази crontab POSIX. |

## Див. також {#see-also}

- **[async → timers](/uk/docs/stdlib/async#timers)** — `sleep`, `timeout`, `Interval`.
- **[intrinsics](/uk/docs/stdlib/intrinsics)** — `monotonic_nanos`, `rdtsc`, `rdtscp`.
- **[sys](/uk/docs/stdlib/sys)** — платформні `clock_gettime` / еквіваленти libSystem.
- **[`stdlib/database`](/uk/docs/stdlib/database)** — нативний SQLite використовує `julian` для часових міток `julianday(...)` / `date(...)`.
