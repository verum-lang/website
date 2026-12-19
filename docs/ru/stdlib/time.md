---
sidebar_position: 2
title: time
description: "Duration, Instant, SystemTime, Interval — монотонное и календарное время."
status: partial
locale: "ru"
canonicalId: "stdlib/time"
canonicalSha256: "68a27c2fe22d9018"
slug: "/ru/docs/stdlib/time"
---

# `core.time` — Длительности, моменты времени, таймеры {#core-time-durations-instants-timers}

Монотонное время (`Instant`), календарное (системное) время (`SystemTime`), длительности и потоки интервалов.

| Файл | Содержимое |
|---|---|
| `duration.vr` | `Duration` — интервал времени |
| `duration_parse.vr` | Парсер человекочитаемых строк длительности (`"1h30m"`, `"500ms"`, ISO 8601 `"PT…"`) |
| `instant.vr` | `Instant` — монотонный момент времени |
| `system_time.vr` | `SystemTime`, `SystemTimeError` |
| `interval.vr` | `Interval`, `AsyncInterval` — потоки тиков |
| `rfc3339.vr` | Парсер и форматтер меток времени RFC 3339 |
| `cron.vr` | Парсер 5-польного crontab POSIX и планировщик следующего срабатывания |
| `julian.vr` | Преобразования юлианских дней ↔ Unix / григорианский календарь (Richards 1998) |
| `mod.vr` | Пространство имён `Time` + реэкспорты |

## Статус модулей {#module-status}

Каждый модуль `core.time.*` имеет явный статус соответствия — по тому же контракту, что и [`core.base`](./base.md#module-status) и [`core.collections`](./collections.md#module-status). Строка статуса представляет собой таблицу истинности по публичному API модуля, проверяемому в `core-tests/time/<module>/` как на Уровне 0 (интерпретатор), так и на Уровне 2 (AOT). Расхождение между уровнями само по себе является ошибкой теста.

| Статус | Значение |
|---|---|
| **complete** | Всё, что требуется для **stable**, плюс планка покрытия, установленная в инвентаре соответствия для высшей оценки: алгебраические законы закреплены property-тестами, проверена межмодульная интеграция со стандартной библиотекой, а замечания аудита модуля исправлены или маршрутизированы. Модуль **stable** переходит в **complete**, когда эти условия выполнены — эти два статуса не синонимы. |
| **stable** | Каждый публичный метод проверен тестами соответствия под интерпретатором + AOT; алгебраические законы закреплены. |
| **partial** | Подмножество стабильно; остальное заблокировано вышестоящими дефектами, задокументированными для каждого модуля. |
| **regression-only** | Тесты заблокированы дефектами уровня языка (переназначение идентификаторов функций при межмодульных вызовах вспомогательных функций, разрешение `monotonic_nanos` из архива, …). |
| **undocumented** | Снимок из исходного кода; подтверждения соответствия во время выполнения пока нет. |
| **unverified** | Набор тестов соответствия не запускался для этого модуля, поэтому ни одна запись в его строке не является результатом измерения. В отличие от **undocumented**, модуль УЖЕ включён в `core-tests/`, но результат ещё не зафиксирован с момента запуска проверки актуальности, которая стала его требовать. |

| Модуль | Статус | Набор тестов соответствия |
|---|---|---|
| `duration.vr` | **partial** | [core-tests/time/duration](https://github.com/verum-lang/verum/tree/main/core-tests/time/duration) — конструкторы и аксессоры на основе записей, знаковая декомпозиция, вывод `Debug` для отрицательных значений и защита умножения `Int.MIN × -1` покрыты регрессионными тестами. Сортировка записей и `d / Int` в тестовом конвейере остаются зафиксированными ограничениями. Более широкая нативная перепроверка ожидается. |
| `duration_parse.vr` | **stable** | [core-tests/time/duration_parse](https://github.com/verum-lang/verum/tree/main/core-tests/time/duration_parse) — проходит под интерпретатором; AOT проходит большую часть набора (остаётся небольшой хвост; модульный поднабор стабильно проходит 34/34 — остаточные сбои связаны с нестабильным падением компиляции слоя 4, а не с дефектами значений; историческая пара на путях ошибок ЗАКРЫТА четырьмя последовательными исправлениями, завершившимися контрактом правдоподобия без текста). |
| `instant.vr` | **unverified** | [core-tests/time/instant](https://github.com/verum-lang/verum/tree/main/core-tests/time/instant) — `Instant.now` и `Time.monotonic` используют `core.intrinsics.runtime.time.monotonic_nanos`. Знаковая арифметика и циклические преобразования записей имеют точечные проверки; сортировка записей остаётся зафиксированным ограничением. Часы привязаны к процессу, поэтому проверки вычитания должны начинаться вдали от нуля. |
| `system_time.vr`    | **stable** | [core-tests/time/system_time](https://github.com/verum-lang/verum/tree/main/core-tests/time/system_time) — интерпретатор 55/56 (1 красный = зафиксированное ограничение сортировки). Нормализованные по переносу знаковые `checked_add`/`checked_sub` (инвариант `nanos ∈ [0,1e9)` до исправления выполнялся для отрицательных длительностей лишь случайно); **семантика знаковой временной шкалы** — `Maybe.None` сигнализирует только переполнение Int64, значения до эпохи допустимы (согласовано с `from_timestamp(-100)`); `from_timestamp_millis` нормализует отрицательные входы округлением вниз (floor). Закреплено в `regression_test.vr §B–§D`. |
| `interval.vr` | **stable** | [core-tests/time/interval](https://github.com/verum-lang/verum/tree/main/core-tests/time/interval) — покрытие интерпретатора включает блокирующую интеграцию `tick()` и ограничение отрицательного периода. Полноценный асинхронный поллинг требует отдельного покрытия исполнителем. |
| `rfc3339.vr`        | **stable** | [core-tests/time/rfc3339](https://github.com/verum-lang/verum/tree/main/core-tests/time/rfc3339) — проходит под интерпретатором. **Исправлено форматирование дат до 1970 года** (переход от усечённого деления к евклидову разделению дней; до исправления `format_utc(-1)` выводил `"1970-01-01T00:00:01Z"`) и закреплено обратное преобразование (`regression_test.vr §E`). Модульные тесты смещения сами были дефектными (даты 2026 года с ожиданиями, привязанными к эпохе) — исправлены. |
| `cron.vr`           | **stable** | [core-tests/time/cron](https://github.com/verum-lang/verum/tree/main/core-tests/time/cron) — весь набор проходит под интерпретатором, включая семантику округления вниз в `decompose` и выравнивание по минутам для моментов до эпохи. |
| `julian.vr`         | **partial** | [core-tests/time/julian](https://github.com/verum-lang/verum/tree/main/core-tests/time/julian) — проходит под интерпретатором и все тесты, кроме одного, под AOT — лучший результат в семействе, так как использует чистую математику `Int`/`Float` без обхода срезов байтов. |
| `mod.vr` | **unverified** | [core-tests/time/mod](https://github.com/verum-lang/verum/tree/main/core-tests/time/mod) — точечные проверки интерпретатора охватывают отрицательные длительности сна, циклические преобразования конструкторов/аксессоров живых часов, интервальное bracketing для monotonic/`Instant` и блокирующий `Interval.tick()`, поведение при пропущенных и нулевых периодах. |

Покрытие интерпретатора и нативное покрытие учитываются раздельно. В аудитах по каждому модулю зафиксированы ожидающие нативные проверки, включая пути со срезами байтов и диспетчеризацией методов. Результат `stable` в интерпретаторе не устанавливает паритета с AOT; повышение до `complete` требует покрытия, определённого в [соглашении о статусах](./status-convention.md).

Таблица статусов отражает фактическое состояние среды выполнения, а не аннотацию `lifecycle` в файле: `lifecycle: Lifecycle.Theorem("v0.1")` — это жизненный цикл *спецификации* (что обещает контракт), а таблица выше — жизненный цикл *реализации* (что среда выполнения предоставляет сейчас). Когда они расходятся, источником истины для вызывающего кода служит таблица.

---

## `Duration` {#duration}

Интервал времени с наносекундным разрешением.

### Конструирование {#construction}

```verum
Duration.new(secs: Int, nanos: Int) -> Duration
```

| | |
|---|---|
| `Duration.from_secs(secs)` |  |
| `Duration.from_millis(ms)` |  |
| `Duration.from_micros(us)` |  |
| `Duration.from_nanos(ns)` |  |
| `Duration.from_secs_f64(f)` |  |
| `Duration.ZERO` |  |
| `Duration.MAX` |  |

`Duration` является **знаковым**, и каждый конструктор сохраняет знак: `Duration.from_nanos(-1).as_nanos()` равно `-1`, а не нулю. Вычитание сохраняет отрицательный результат вместо обрезки к нулю — используйте `saturating_sub`, когда требуется насыщение на нуле. Именно это позволяет `duration_parse.parse(&Text.from("-15m"))` означать пятнадцать минут назад и соответствует поведению Go, Java и C++, а не Rust.

У каждого конструктора есть краткий псевдоним без префикса `from_` — `Duration.nanos(n)`, `.micros(n)`, `.millis(n)`, `.secs(n)` — и обе записи обозначают одну и ту же функцию.

### Литеральный сахар (на любом целом числе) {#literal-sugar-on-any-integer}

```verum
5.nanos()       5.micros()      5.millis()
5.secs()        5.mins()        5.hours()
// Семейство намеренно останавливается на `hours`: оно в точности повторяет
// краткие конструкторы самого `Duration`, без синонимов. Для более длинных
// интервалов указывайте конструктор явно — `Duration.from_days(5)`, `Duration.from_weeks(2)`.
```

### Инспекция {#inspection}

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
// Масштабирование выполняется на `Int`. Умножения на дробный коэффициент и
// `saturating_div` нет: деление может завершиться ошибкой только при нулевом делителе,
// о чём уже сообщает `checked_div`.
```

Реализует протоколы `Eq`, `Ord`, `Clone`, `Copy`, `Hash`, `Debug`, `Display`.

---

## `Instant` — монотонное время {#instant-monotonic-time}

Всегда движется вперёд. Не зависит от корректировок системного времени (NTP, переход на летнее время, ручная смена часов). Используйте для измерения прошедшего времени.

```verum
Instant.now() -> Instant

i.elapsed() -> Duration                 // с данного момента
i.duration_since(earlier) -> Maybe<Duration>   // None, если i < earlier
i.saturating_duration_since(earlier) -> Duration  // ноль, если i < earlier

i.checked_add(duration) -> Maybe<Instant>
i.checked_sub(duration) -> Maybe<Instant>
Instant.from_nanos(nanos) -> Instant     i.as_nanos() -> Int
i + duration        i - duration
i < other    i == other                   // сравнение
```

Подключите `core.base.protocols.Ord`, чтобы сравнивать два момента времени через `cmp`. Для `early = Instant.from_nanos(17)` и `late = Instant.from_nanos(43)` вызов `early.cmp(&late)` возвращает `Ordering.Less`. Перестановка аргументов возвращает `Ordering.Greater`. Сравнение момента времени с самим собой возвращает `Ordering.Equal`.

### Типичное измерение {#typical-measurement}

```verum
let start = Instant.now();
do_work();
let elapsed = start.elapsed();
print(f"took {elapsed.as_millis()} ms");
```

---

## `SystemTime` — календарное время {#systemtime-wall-clock-time}

Привязано к реальному времени. Подвержено корректировкам (NTP, переход на летнее время, високосные секунды).

```verum
SystemTime.now() -> SystemTime
SystemTime.UNIX_EPOCH                    // 1970-01-01T00:00:00Z

t.duration_since(&earlier) -> Result<Duration, SystemTimeError>
t.elapsed() -> Result<Duration, SystemTimeError>
t.checked_add(duration) -> Maybe<SystemTime>
t.checked_sub(duration) -> Maybe<SystemTime>
t + duration        t - duration
t < other    t == other

type SystemTimeError is
    | WentBackwards(Duration)      // `earlier` позже, чем `self`
    | Overflow;                    // интервал не помещается в Int64 наносекунд

err.duration() -> Duration         // обратный интервал; ноль для `Overflow`
```

### Вспомогательный код для эпохи Unix {#unix-epoch-helper}

```verum
let now = SystemTime.now();
let unix_ms = now.duration_since(&SystemTime.UNIX_EPOCH)
    .unwrap_or(Duration.ZERO)
    .as_millis();
```

### Что и когда использовать {#when-to-use-which}

| Задача | Что использовать |
|---|---|
| Измерить прошедшее время | `Instant` |
| Запланировать будущую работу | `Instant.now() + duration` |
| Метка времени для логов, показа пользователю | `SystemTime` |
| Сравнить с `mtime` файловой системы | `SystemTime` |
| Сохранить в виде постоянной записи | `SystemTime` (преобразовать в эпоху UNIX) |

---

## Приостановка выполнения {#sleep}

```verum
Time.sleep(duration)                            // блокирующий вызов
Time.sleep_ms(ms)                               Time.sleep_secs(secs)

sleep(duration).await                            // асинхронный вызов (из core.async)
sleep_until(instant).await
```

---

## `Interval` — повторяющийся таймер {#interval-repeating-timer}

Существует два типа, и выбор неправильного — частая ошибка: `Interval` **блокирует вызывающий поток**, а `AsyncInterval` является `Stream`.

```verum
Interval.new(period: Duration) -> Interval        // первый тик через один период
Interval.immediate(period: Duration) -> Interval  // первый тик срабатывает сразу

iv.tick() -> Int          // БЛОКИРУЕТ до следующего тика; см. ниже
iv.period() -> Duration
iv.reset()                // следующий тик через один полный период от текущего момента
```

`tick()` возвращает **сколько периодов прошло**, обычно `1`. Медленный вызывающий код, пропустивший тики, получает число пропущенных периодов, а расписание сдвигается вперёд за них — благодаря этому интервал не накапливает дрейф, и вы сами решаете, что означает пропуск тика:

```verum
let mut iv = Interval.new(1.secs());
loop {
    let missed = iv.tick() - 1;
    if missed > 0 {
        print(f"fell behind by {missed} tick(s)");
    }
    heartbeat();
}
```

Настройки `MissedTickBehavior` нет: возвращаемое значение само является отчётом, а догоняние расписания — фиксированная политика.

### `AsyncInterval` — потоковая форма {#asyncinterval-the-stream-form}

```verum
interval(period: Duration) -> AsyncInterval
interval_ms(ms: Int) -> AsyncInterval
AsyncInterval.new(period) -> AsyncInterval
aiv.reset()
```

Он реализует `Stream` с `Item = ()`, поэтому композируется с комбинаторами потоков вместо ручного вызова тиков:

```verum
interval(Duration.millis(100))
    .take(5)
    .for_each(|_| { print("tick"); })
    .await;
```

---

## Пространство имён `Time` {#time-namespace}

Удобные статические методы. Календарное время намеренно здесь отсутствует: это полномочие (capability), к которому обращаются через контекст `Clock`, а не статический метод, доступный любому коду. Для получения монотонной точки времени используйте `Instant.now()`.

```verum
Time.now() -> Duration                  // монотонное, от эпохи
Time.monotonic() -> Int                 // сырые наносекунды
Time.sleep(duration)
Time.sleep_ms(ms)                       Time.sleep_secs(secs)
```

---

## Низкоуровневые интринсики {#low-level-intrinsics}

```verum
monotonic_nanos() -> UInt64              // CLOCK_MONOTONIC / эквивалент
realtime_nanos() -> UInt64               // CLOCK_REALTIME / эквивалент
realtime_secs() -> Int64
sleep_ms(ms)                             sleep_ns(ns)
```

Это интринсики с атрибутом `@requires_runtime`, лежащие в основе высокоуровневого API.

---

## Метки времени для логов {#timestamps-for-logs}

Типичная идиома — фиксировать абсолютное время и прошедшее монотонное время:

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

## `rfc3339` — метки времени ISO 8601 {#rfc3339-iso-8601-timestamps}

```verum
mount core.time.rfc3339.{Rfc3339Time, parse, format_utc, format_with_offset};

// Разбор.
let t = parse(&Text.from("2026-04-22T14:30:00.123Z")).unwrap();
assert_eq(t.unix_seconds, 1_776_868_200);
assert_eq(t.nanos, 123_000_000);
assert_eq(t.offset_minutes, 0);

// Форматирование.
let s = format_utc(t.unix_seconds, t.nanos);
let tz = format_with_offset(t.unix_seconds, 0, 180);  // +03:00
```

Полная грамматика RFC 3339 с календарной арифметикой Ховарда Хиннанта `civil-from-days` (без внешней зависимости от математических интринсиков). Регистронезависимые разделители `T` / `Z`, допуск пробела вместо `T`, дробные секунды с наносекундной точностью (дополняются или усекаются до 9 цифр), сохранение смещения при разборе и его применение для сдвига `unix_seconds` в истинный UTC. Вышедшие за допустимый диапазон поля типизируются как `Rfc3339Error.OutOfRange`. Високосные секунды `:60` до 2012 года принимаются при разборе и схлопываются в `:59` в значении unix-секунд.

## `cron` — вычислитель выражений crontab {#cron-crontab-expression-evaluator}

```verum
mount core.time.cron.{CronExpr};

let c = CronExpr.parse(&Text.from("*/5 8-18 * * MON-FRI"))?;
let next_unix = c.next_after_unix(now_unix)?;
```

Разбирает 5-польный crontab POSIX:

```
┌─── минута (0-59)
│ ┌── час (0-23)
│ │ ┌─ день месяца (1-31)
│ │ │ ┌ месяц (1-12; JAN-DEC)
│ │ │ │ ┌ день недели (0-6; SUN-SAT)
│ │ │ │ │
* * * * *
```

Поддерживаются все синтаксические формы (`*`, литерал, `a-b`, `a-b/s`, `*/s`, `a,b,c`), регистронезависимые псевдонимы `JAN..DEC` / `SUN..SAT` и семантика ИЛИ из vixie-cron, когда явно ограничены и DOM, и DOW (поведение cron по умолчанию со времён переписывания Полом Викси в 1987 году).

`next_after_unix` использует планирование с пропуском по самому крупному полю, сокращая худший случай сканирования с поминутного до помесячного, когда совпадение далеко. Предел поиска в 8 лет защищает от патологических спецификаций, не допускающих ни одного срабатывания.

---

## `duration_parse` — человекочитаемые строки длительности {#durationparse-human-readable-duration-strings}

```verum
mount core.time.duration_parse;

let d: Duration = duration_parse.parse(&Text.from("1h30m"))?;       // 1 ч + 30 мин
let t: Duration = duration_parse.parse(&Text.from("500ms"))?;       // 500 мс
let f: Duration = duration_parse.parse(&Text.from("1.5s"))?;        // 1.5 с
let n: Duration = duration_parse.parse(&Text.from("-15m"))?;        // отрицательный интервал
let i: Duration = duration_parse.parse(&Text.from("PT1H30M"))?;     // ISO 8601
```

Распознаются две грамматики:

| Форма | Пример | Примечания |
|------|---------|-------|
| Компактная в стиле Go | `1h30m`, `500ms`, `2h 30m` | пробелы допускаются; дробные значения допустимы |
| Длительность ISO 8601 | `PT1H30M`, `P1D`, `PT0.5S` | для межъязыковых конфигурационных файлов |

### Поддерживаемые единицы измерения {#supported-units}

| Единица | Суффикс | Пример |
|------|--------|---------|
| наносекунды | `ns` | `100ns` |
| микросекунды | `us` / `µs` | `250us` |
| миллисекунды | `ms` | `500ms` |
| секунды | `s` | `30s` |
| минуты | `m` | `5m` |
| часы | `h` | `2h` |
| дни | `d` | `7d` |
| недели | `w` | `1w` |

Используется в конфигурационных файлах (`timeout = "30s"`), флагах CLI (`--interval 5m`) и API планировщиков. Опечатки проявляются как `DurationParseError.UnknownUnit`, а не тихое значение по умолчанию.

## `julian` — Юлианский день ↔ Unix / Григорианский календарь {#julian-julian-day-unix-gregorian}

```verum
mount core.time.julian;
```

Юлианский день (JD) — это непрерывный счёт дней с полудня UTC 1 января 4713 года до н. э. (пролептический юлианский календарь). Функции SQLite `julianday(...)` / `strftime('%J', ...)` хранят метки времени в этой форме; астрономические и эфемеридные вычисления также используют её.

### Константы эпох {#epoch-constants}

| Константа | Значение | Опорная точка |
|----------|-------|-----------|
| `JD_UNIX_EPOCH` | 2440587.5 | 1970-01-01 00:00 UTC |
| `JD_J2000` | 2451545.0 | 2000-01-01 12:00 UTC |
| `JD_MJD_EPOCH` | 2400000.5 | База модифицированного юлианского дня (1858-11-17) |

### Интерфейс преобразований {#conversion-surface}

```verum
public fn julian_from_unix_ms(ms: Int64) -> Float64;
public fn unix_ms_from_julian(jd: Float64) -> Int64;
public fn julian_from_unix_secs(s: Int64) -> Float64;
public fn unix_secs_from_julian(jd: Float64) -> Int64;

public fn julian_from_ymd(year: Int, month: Int, day: Int) -> Float64;
public fn ymd_from_julian(jd: Float64) -> (Int, Int, Int);

public fn time_fraction_from_hms(hour: Int, min: Int, sec: Int, ms: Int) -> Float64;
public fn hms_from_julian(jd: Float64) -> (Int, Int, Int, Int);  // (ч, м, с, мс)

public fn julian_from_gregorian(y: Int, mo: Int, d: Int,
                                h: Int, mi: Int, s: Int, ms: Int) -> Float64;
public fn gregorian_from_julian(jd: Float64)
    -> (Int, Int, Int, Int, Int, Int, Int);  // (г, мес, д, ч, м, с, мс)

public fn mjd_from_julian(jd: Float64) -> Float64;
public fn julian_from_mjd(mjd: Float64) -> Float64;
```

Алгоритмы основаны на книге Ричардса (*Mapping Time*, 1998). Путь вычисления номера дня использует целочисленную арифметику; только дробная часть времени суток использует `Float64` — 53-битная мантисса `Float64` передаёт миллисекундное разрешение без потерь в пределах ±80 миллионов лет вокруг 1970 года.

---

## Открытые дефекты {#open-defects}

Тип `Duration` является знаковым: как `Duration.nanos(-1).as_nanos()`, так и `Duration.from_nanos(-1).as_nanos()` возвращают `-1`, а `duration_parse.parse(&Text.from("-15m"))` принимает отрицательный интервал. `duration_since` сообщает об `Overflow` за пределами диапазона `Int64` наносекунд вместо переполнения с переносом. Остальные ограничения перечислены ниже.

| ID | Модуль | Область | Путь решения |
|---|---|---|---|
| `cron §A` | `cron.vr` | Нет поддержки расширений vixie-cron (`@hourly`/`W`/`L`/`#n`). | Задокументированный пробел функциональности; планируемая форма — флаг конструктора `extensions: bool`. |
| `rfc3339 §A/§B/§C` | `rfc3339.vr` | Отсутствуют проверки для пустой дробной части / усечения 10+ цифр / смещения вне диапазона. | Проверки для этих трёх случаев плюс граничная защита. |
| `interval §A/§B` | `interval.vr` | Блокирующий `Interval.tick()` и тесты живого поллинга `AsyncInterval.poll_next` закрыты маркером `@slow` + обвязкой исполнителя. | Закрепить в `vcs/specs/L2-standard/async/` после появления обвязки исполнителя. |

## См. также {#see-also}

- **[async → таймеры](/ru/docs/stdlib/async#timers)** — `sleep`, `timeout`, `Interval`.
- **[intrinsics](/ru/docs/stdlib/intrinsics)** — `monotonic_nanos`, `rdtsc`, `rdtscp`.
- **[sys](/ru/docs/stdlib/sys)** — платформенные эквиваленты `clock_gettime` / libSystem.
- **[`stdlib/database`](/ru/docs/stdlib/database)** — нативный SQLite использует `julian` для меток времени `julianday(...)` / `date(...)`.
