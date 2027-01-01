---
sidebar_position: 2
title: time
description: "Duration, Instant, SystemTime, RFC 3339, cron, разбор длительностей и юлианский день — монотонное и календарное время."
status: partial
status_detail: "Тесты соответствия в интерпретаторе проходят для duration_parse, system_time, rfc3339, interval и cron (stable); duration, julian, stopwatch, instant и mod имеют измеренное частичное покрытие в интерпретаторе, тогда как паритет с нативным AOT отслеживается отдельно."
locale: "ru"
canonicalId: "stdlib/time"
canonicalSha256: "b84d28f39ea73dae"
slug: "/ru/docs/stdlib/time"
---

# `core.time` — Длительности, моменты времени, календари {#core-time-durations-instants-calendars}

Монотонное время (`Instant`), календарное (системное) время (`SystemTime`), знаковые наносекундные длительности (`Duration`), метки времени RFC 3339, планировщик crontab POSIX, разбор человекочитаемых длительностей и преобразования юлианских дней. `core.time` находится в **Кольце 2 (`data`)**; повторяющиеся таймеры (`Interval` и `AsyncInterval`) живут в [`core.async.interval`](/ru/docs/stdlib/async#timers) (Кольцо 3), поскольку `AsyncInterval` реализует `Stream`.

| Файл | Содержимое |
|---|---|
| `duration.vr` | `Duration` — знаковый наносекундный интервал времени + постфиксные конструкторы `Int` |
| `duration_parse.vr` | Парсер человекочитаемых строк длительности (`"1h30m"`, `"500ms"`, ISO 8601 `"PT…"`) |
| `instant.vr` | `Instant` — монотонный момент времени |
| `stopwatch.vr` | `Stopwatch` — монотонный секундомер с паузой (`start`, `stop`, `lap`, `elapsed`, `restart`) |
| `system_time.vr` | `SystemTime`, `SystemTimeError`, вспомогательные функции эпохи Unix (`now_unix_*`, `epoch_seconds`) |
| `rfc3339.vr` | Парсер и форматтер меток времени RFC 3339 |
| `cron.vr` | Парсер 5-польного crontab POSIX и планировщик следующего срабатывания |
| `julian.vr` | Преобразования юлианских дней ↔ Unix / григорианский календарь (Richards 1998) |
| `mod.vr` | Пространство имён `Time` + реэкспорты |

## Быстрый старт {#quick-start}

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

### Выбор типа времени {#choosing-a-time-type}

| Задача | Что использовать | Гарантия часов |
|---|---|---|
| Интервал времени, таймаут или арифметическая дельта | `Duration` (`core.time`) | Знаковые наносекунды (`Int`); разбор человекочитаемых строк через `core.time.duration_parse.parse` |
| Измерение прошедшей задержки или дедлайнов | `Instant` / `Stopwatch` | Монотонные — никогда не скачут назад при корректировках NTP/DST |
| Календарная метка времени для журналов или хранения | `SystemTime` / `core.time.rfc3339` | Гражданское время UTC / эпоха Unix; может корректироваться при синхронизации часов |
| Повторяющееся календарное расписание (`0 9 * * 1-5`) | `CronExpr` (`core.time.cron`) | Чистый UTC 5-польный crontab POSIX для вычисления следующего срабатывания |
| Исторические даты / SQLite `julianday` | `core.time.julian` | Пролептический григорианский календарь ↔ юлианский день / модифицированный юлианский день |
| Асинхронный поток периодических тиков | [`core.async.interval`](/ru/docs/stdlib/async#timers) | Реализует `Stream` на асинхронных исполнителях Кольца 3 |

## Статус модулей {#module-status}

Каждый модуль `core.time.*` имеет явный статус соответствия — по тому же контракту, что и [`core.base`](./base.md#module-status) и [`core.collections`](./collections.md#module-status). Строка статуса представляет собой таблицу истинности по публичному API модуля, проверяемому в `core-tests/time/<module>/` как на Уровне 0 (интерпретатор), так и на Уровне 1 (AOT). Расхождение между уровнями само по себе является ошибкой теста.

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
| `duration_parse.vr` | **stable** | [core-tests/time/duration_parse](https://github.com/verum-lang/verum/tree/main/core-tests/time/duration_parse) — проходит под интерпретатором и покрывает разбор человекочитаемых длительностей и ISO 8601 вместе со структурированными путями ошибок; более широкая валидация паритета с AOT отслеживается отдельно. |
| `instant.vr` | **partial** | [core-tests/time/instant](https://github.com/verum-lang/verum/tree/main/core-tests/time/instant) — `Instant.now` и `Time.monotonic` используют `core.intrinsics.runtime.time.monotonic_nanos`. Знаковая арифметика, проверки прошедшего времени и циклические преобразования записей проходят под интерпретатором; крайние случаи насыщения и сортировка записей отслеживаются отдельно. |
| `stopwatch.vr` | **partial** | [core-tests/time/stopwatch](https://github.com/verum-lang/verum/tree/main/core-tests/time/stopwatch) — кроссплатформенный `Stopwatch` на базе `monotonic_nanos` и `Duration`, покрывающий `new`, `started`, `stopped`, `start`, `stop`, `reset`, `restart`, `elapsed`, `lap` и `is_running`. |
| `system_time.vr` | **stable** | [core-tests/time/system_time](https://github.com/verum-lang/verum/tree/main/core-tests/time/system_time) — нормализованные по переносу знаковые `checked_add`/`checked_sub` с сохранением `nanos ∈ [0, 1e9)`, семантика знаковой временной шкалы, где `Maybe.None` сигнализирует переполнение `Int64`, а метки времени до эпохи остаются допустимыми (согласовано с `from_timestamp(-100)`), и нормализация отрицательных входов округлением вниз в `from_timestamp_millis`. Сортировка записей остаётся известным ограничением. |
| `rfc3339.vr` | **stable** | [core-tests/time/rfc3339](https://github.com/verum-lang/verum/tree/main/core-tests/time/rfc3339) — покрытие интерпретатора включает форматирование в UTC и со смещениями, евклидово разделение дней до 1970 года и обратное преобразование при разборе. |
| `cron.vr` | **stable** | [core-tests/time/cron](https://github.com/verum-lang/verum/tree/main/core-tests/time/cron) — покрытие интерпретатора включает семантику округления вниз в `decompose` и выравнивание по минутам для моментов до эпохи. |
| `julian.vr` | **partial** | [core-tests/time/julian](https://github.com/verum-lang/verum/tree/main/core-tests/time/julian) — чистые календарные преобразования на `Int`/`Float` проходят под интерпретатором и покрывают почти все случаи под AOT. |
| `mod.vr` | **partial** | [core-tests/time/mod](https://github.com/verum-lang/verum/tree/main/core-tests/time/mod) — точечные проверки интерпретатора охватывают отрицательные длительности сна, циклические преобразования конструкторов/аксессоров живых часов и интервальное ограничение для monotonic/`Instant`; крайние случаи форматирования отслеживаются отдельно. |

Покрытие интерпретатора и нативное покрытие учитываются раздельно. В аудитах по каждому модулю зафиксированы ожидающие нативные проверки, включая пути со срезами байтов и диспетчеризацией методов. Результат `stable` в интерпретаторе не устанавливает паритета с AOT; повышение до `complete` требует покрытия, определённого в [соглашении о статусах](./status-convention.md).

Таблица статусов отражает фактическое состояние среды выполнения, а не аннотацию `lifecycle` в файле: `lifecycle: Lifecycle.Definition` в `@arch_module(...)` задаёт объявление жизненного цикла исходного модуля, тогда как таблица выше фиксирует то, что среда выполнения предоставляет сейчас. Когда они расходятся, источником истины для вызывающего кода служит таблица.

---

## `Duration` {#duration}

Интервал времени с наносекундным разрешением.

### Конструирование {#construction}

```verum
Duration.new(secs: Int, nanos: Int) -> Duration
```

| Конструктор | Краткий псевдоним | Значение |
|---|---|---|
| `Duration.zero()` | — | Нулевая длительность (`0 нс`) |
| `Duration.max_value()` | — | Максимальная представимая знаковая длительность (`Int.max_value()` нс) |
| `Duration.from_nanos(n)` | `Duration.nanos(n)` | `n` наносекунд (со знаком) |
| `Duration.from_micros(n)` | `Duration.micros(n)` | `n` микросекунд (со знаком) |
| `Duration.from_millis(n)` | `Duration.millis(n)` | `n` миллисекунд (со знаком) |
| `Duration.from_secs(n)` | `Duration.secs(n)` | `n` секунд (со знаком) |
| `Duration.from_minutes(n)` | `Duration.mins(n)` | `n` минут (со знаком) |
| `Duration.from_hours(n)` | `Duration.hours(n)` | `n` часов (со знаком) |
| `Duration.from_days(n)` | — | `n` 24-часовых дней (со знаком) |
| `Duration.from_weeks(n)` | — | `n` 7-дневных недель (со знаком) |
| `Duration.from_secs_f64(f)` | — | Дробные секунды, усечённые к нулю до наносекунд |

`Duration` является **знаковым**, и каждый конструктор сохраняет знак: `Duration.from_nanos(-1).as_nanos()` равно `-1`, а не нулю. Вычитание сохраняет отрицательный результат вместо обрезки к нулю — используйте `saturating_sub`, когда требуется насыщение на нуле. Именно это позволяет `duration_parse.parse(&Text.from("-15m"))` означать пятнадцать минут назад и соответствует поведению Go, Java и C++, а не Rust.

`Duration.zero()` и `Duration.max_value()` являются статическими методами (ассоциированных констант `Duration.ZERO` или `Duration.MAX` нет). Краткие конструкторы (`Duration.nanos`, `.micros`, `.millis`, `.secs`, `.mins`, `.hours`) делегируют непосредственно к тому же представлению, что и их аналоги с `from_*`.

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

Реализует `PartialEq`, `Eq`, `PartialOrd`, `Ord`, `Default`, `Clone`, `Copy`, `Hash`, `Debug` и `Display` (а также открывает поле `public nanos: Int` и константы масштаба единиц `NANOS_PER_MICRO`, `NANOS_PER_MILLI`, `NANOS_PER_SEC`, `NANOS_PER_MIN`, `NANOS_PER_HOUR`, `MILLIS_PER_SEC`, `MICROS_PER_SEC`).
Все чистые конструкторы `Duration`, методы доступа к единицам измерения, `is_zero()` и арифметические методы `checked_*` / `saturating_*` объявлены как `pure fn`, поэтому они напрямую компонуются внутри синхронных комбинаторов, таких как `Maybe.and_then`, не вызывая ошибки ограничения `excludes {Async}`.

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
i + duration        i - duration        i - other -> Duration
i < other    i == other                   // сравнение
```

`Instant` реализует `PartialEq`, `Eq`, `PartialOrd`, `Ord`, `Clone`, `Copy`,
`Hash`, `Debug` и `Display` (плюс `Sub<Instant, Output = Duration>`).

Подключите `core.base.protocols.Ord`, чтобы сравнивать два момента времени через `cmp`. Для `early = Instant.from_nanos(17)` и `late = Instant.from_nanos(43)` вызов `early.cmp(&late)` возвращает `Ordering.Less`. Перестановка аргументов возвращает `Ordering.Greater`. Сравнение момента времени с самим собой возвращает `Ordering.Equal`.

### Типичное измерение {#typical-measurement}

```verum
let start = Instant.now();
do_work();
let elapsed = start.elapsed();
print(f"took {elapsed.as_millis()} ms");
```

---

## `Stopwatch` — монотонное измерение времени с паузой {#stopwatch}

Кроссплатформенный монотонный секундомер, следующий тому же паттерну
единого объявления, что и `Instant` и `Duration`. Чтение часов делегируется
`core.intrinsics.runtime.time.monotonic_nanos`, а прошедшие интервалы
возвращаются в виде канонических значений `Duration`. Реализует `Clone` и `Copy`.

```verum
mount core.time.{Stopwatch, Duration};

Stopwatch.new() -> Stopwatch        // создаётся запущенным
Stopwatch.started() -> Stopwatch    // явный псевдоним для new()
Stopwatch.stopped() -> Stopwatch    // создаётся на паузе в 0 нс

sw.start()                          // возобновить (без эффекта, если уже запущен)
sw.stop()                           // поставить на паузу с сохранением накопленного времени
sw.reset()                          // сбросить прошедшее время и остановить
sw.restart()                        // сбросить прошедшее время и немедленно запустить
sw.elapsed() -> Duration            // суммарное накопленное время + текущий интервал работы
sw.lap() -> Duration                // вернуть прошедшее время и обнулить счётчик (сохраняя состояние запуска)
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

## `SystemTime` — календарное время {#systemtime-wall-clock-time}

Привязано к реальному времени. Подвержено корректировкам (NTP, переход на летнее время, високосные секунды).

```verum
SystemTime.now() -> SystemTime
SystemTime.UNIX_EPOCH() -> SystemTime    // 1970-01-01T00:00:00Z (статическая функция)
SystemTime.from_timestamp(secs: Int) -> SystemTime
SystemTime.from_timestamp_millis(ms: Int) -> SystemTime

t.duration_since(&earlier) -> Result<Duration, SystemTimeError>
t.duration_since_epoch() -> Duration
t.elapsed() -> Result<Duration, SystemTimeError>
t.timestamp() -> Int                     // целые секунды Unix
t.timestamp_millis() -> Int              // миллисекунды Unix
t.timestamp_nanos() -> Int               // наносекунды Unix
t.checked_add(duration) -> Maybe<SystemTime>
t.checked_sub(duration) -> Maybe<SystemTime>
t + duration        t - duration
t < other    t == other

type SystemTimeError is
    | WentBackwards(Duration)      // `earlier` позже, чем `self`
    | Overflow;                    // интервал не помещается в Int64 наносекунд

err.duration() -> Duration         // обратный интервал; ноль для `Overflow`
```

`core.time.system_time` также экспортирует свободные удобные функции для меток времени эпохи Unix: `now_unix_ns()`, `now_unix_us()`, `now_unix_ms()`, `now_unix_s()` и `epoch_seconds()` (псевдоним для `now_unix_s()`).

### Вспомогательный код для эпохи Unix {#unix-epoch-helper}

```verum
let now = SystemTime.now();
let unix_ms = now.duration_since(&SystemTime.UNIX_EPOCH())
    .unwrap_or(Duration.zero())
    .as_millis();
```

### Что и когда использовать {#when-to-use-which}

| Задача | Что использовать |
|---|---|
| Измерить прошедшее время | `Instant` |
| Измерение с паузой / возобновлением / отсечками | `Stopwatch` |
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

## Повторяющиеся интервалы (`core.async.interval`) {#repeating-intervals-core-async-interval}

`Interval` (блокирующий `tick() -> Int`) и `AsyncInterval` (`Stream` с `Item = ()`) находятся в **`core.async.interval`** (Кольцо 3), а не в `core.time`, так как `AsyncInterval` зависит от `core.async.poll` и `core.async.stream`.

```verum
mount core.async.interval.{Interval, AsyncInterval, interval, interval_ms};
```

Полный справочник API и сравнительную таблицу по `core.async.interval.Interval`, `core.async.interval.AsyncInterval`, `core.async.timer.TimerInterval` и `core.async.stream.StreamInterval` см. в **[`core.async` → Таймеры и интервалы](/ru/docs/stdlib/async#timers)**.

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

Эти интринсики с атрибутом `@requires_runtime` находятся в `core.intrinsics.runtime.time`
(не реэкспортируются из `core.time`) и лежат в основе высокоуровневых API
`Instant`, `SystemTime`, `Stopwatch` и `Time`:

```verum
mount core.intrinsics.runtime.time.{
    monotonic_nanos,
    realtime_nanos,
    realtime_secs,
    sleep_ms,
    sleep_ns,
};

// monotonic_nanos() -> UInt64           // CLOCK_MONOTONIC / эквивалент
// realtime_nanos() -> UInt64            // CLOCK_REALTIME / эквивалент
// realtime_secs() -> Int64
// sleep_ms(ms: UInt64) / sleep_ns(ns: UInt64)
```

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

Полная грамматика RFC 3339 с календарной арифметикой Ховарда Хиннанта `civil-from-days` (без внешней зависимости от математических интринсиков). Регистронезависимые разделители `T` / `Z`, допуск пробела вместо `T`, дробные секунды с наносекундной точностью (дополняются или усекаются до 9 цифр), сохранение смещения при разборе и его применение для сдвига `unix_seconds` в истинный UTC. `core.time.rfc3339` также экспортирует `format_utc_with_nanos`, `format_iso8601_basic`, `now_utc`, `add_seconds` и `diff_seconds`. `Rfc3339Time` выводит `Eq`, `Clone` и `Debug`, а `Rfc3339Error` (`Malformed(Text) | InvalidField(Text) | OutOfRange(Text)`) реализует `Display`, `Debug`, `PartialEq` и `Eq`. Високосные секунды `:60` до 2012 года принимаются при разборе и схлопываются в `:59` в значении unix-секунд.

## `cron` — вычислитель выражений crontab {#cron-crontab-expression-evaluator}

```verum
mount core.time.cron.{CronExpr, CronError};

let c = CronExpr.parse(&Text.from("*/5 8-18 * * MON-FRI"))?;
let next_unix = c.next_after_unix(now_unix)?;
```

Некорректные расписания возвращают `CronError` (`WrongFieldCount(Int) | InvalidField(Text) | ValueOutOfRange(Text)`, реализующий `Display`, `Debug`, `PartialEq` и `Eq`).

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

Используется в конфигурационных файлах (`timeout = "30s"`), флагах CLI (`--interval 5m`) и API планировщиков. Входные строки длиннее `MAX_DURATION_INPUT_BYTES` (`256`) отклоняются до разбора. `DurationParseError` (`Empty | Malformed(Text) | UnknownUnit(Text) | Overflow | InputTooLong { public limit_bytes: Int }`) реализует `Display`, `Debug`, `PartialEq` и `Eq`; опечатки проявляются как `DurationParseError.UnknownUnit`, а не тихое значение по умолчанию.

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
| `SECS_PER_DAY` / `MILLIS_PER_DAY` | `86_400` / `86_400_000` | Целочисленные масштабы суток (`SECS_PER_DAY_F`, `MILLIS_PER_DAY_F` для `Float64`) |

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

## Известные ограничения {#open-defects}

Тип `Duration` является знаковым: как `Duration.nanos(-1).as_nanos()`, так и `Duration.from_nanos(-1).as_nanos()` возвращают `-1`, а `duration_parse.parse(&Text.from("-15m"))` принимает отрицательный интервал. `duration_since` сообщает об `Overflow` за пределами диапазона `Int64` наносекунд вместо переполнения с переносом. Остальные ограничения перечислены ниже.

| Модуль | Текущее ограничение | Примечания |
|---|---|---|
| `cron.vr` | Нет поддержки расширений vixie-cron (`@hourly`/`W`/`L`/`#n`). | Разбираются только стандартные 5-польные выражения crontab POSIX. |

## См. также {#see-also}

- **[async → таймеры](/ru/docs/stdlib/async#timers)** — `sleep`, `timeout`, `Interval`.
- **[intrinsics](/ru/docs/stdlib/intrinsics)** — `monotonic_nanos`, `rdtsc`, `rdtscp`.
- **[sys](/ru/docs/stdlib/sys)** — платформенные эквиваленты `clock_gettime` / libSystem.
- **[`stdlib/database`](/ru/docs/stdlib/database)** — нативный SQLite использует `julian` для меток времени `julianday(...)` / `date(...)`.
