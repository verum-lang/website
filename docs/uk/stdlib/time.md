---
sidebar_position: 2
title: time
description: "Duration, Instant, SystemTime, Interval — монотонний та системний (стінний) час."
status: partial
locale: "uk"
canonicalId: "stdlib/time"
canonicalSha256: "68a27c2fe22d9018"
slug: "/uk/docs/stdlib/time"
---

# `core.time` — Тривалості, моменти часу, таймери {#core-time-durations-instants-timers}

Монотонний час (`Instant`), системний час (`SystemTime`), тривалості
та інтервальні потоки.

| Файл | Вміст |
|---|---|
| `duration.vr` | `Duration` — проміжок часу |
| `duration_parse.vr` | Парсер людинозрозумілих рядків тривалості (`"1h30m"`, `"500ms"`, ISO 8601 `"PT…"`) |
| `instant.vr` | `Instant` — монотонна точка в часі |
| `system_time.vr` | `SystemTime`, `SystemTimeError` |
| `interval.vr` | `Interval`, `AsyncInterval` — потоки тіків |
| `rfc3339.vr` | Парсер і форматувальник часових міток RFC 3339 |
| `cron.vr` | 5-польний POSIX-парсер crontab та планувальник наступного спрацювання |
| `julian.vr` | Перетворення юліанського дня ↔ Unix / григоріанський календар (Richards 1998) |
| `mod.vr` | Простір імен `Time` + реекспорти |

## Статус модуля {#module-status}

Кожен модуль `core.time.*` має явний статус відповідності — той самий
контракт, що й [`core.base`](./base.md#module-status) та
[`core.collections`](./collections.md#module-status). Рядок статусу —
це таблиця істинності щодо публічного API модуля, перевіреного набором
`core-tests/time/<module>/` на обох рівнях: Рівень 0 (інтерпретатор) і Рівень 2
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
| `duration_parse.vr` | **stable** | [core-tests/time/duration_parse](https://github.com/verum-lang/verum/tree/main/core-tests/time/duration_parse) — зелений під інтерпретатором; AOT проходить більшу частину набору (залишається невеликий хвіст; модульний піднабір повторно проходить 34/34 — залишкові збої є нестабільністю збою компіляції шару 4, а не дефектами значень; історична пара шляхів помилок ЗАКРИТА чотирма послідовними виправленнями, що завершилися контрактом правдоподібності без тексту). |
| `instant.vr` | **unverified** | [core-tests/time/instant](https://github.com/verum-lang/verum/tree/main/core-tests/time/instant) — `Instant.now` та `Time.monotonic` використовують `core.intrinsics.runtime.time.monotonic_nanos`. Знакова арифметика та оборотні перетворення записів мають сфокусовані контрольні тести; сортування записів залишається зафіксованим. Годинник відлічується відносно процесу, тому контрольні тести віднімання мають починатися не з нуля. |
| `system_time.vr` | **stable** | [core-tests/time/system_time](https://github.com/verum-lang/verum/tree/main/core-tests/time/system_time) — інтерпретатор 55/56 (1 червоний = зафіксоване сортування). Нормалізовані з переносом знакові `checked_add`/`checked_sub` (інваріант `nanos ∈ [0,1e9)` для від'ємних тривалостей до виправлення тримався лише випадково); **семантика знакової шкали часу** — `Maybe.None` сигналізує лише переповнення Int64, доепохові результати є валідними (узгоджено з `from_timestamp(-100)`); `from_timestamp_millis` нормалізує від'ємні вхідні значення через `floor`. Зафіксовано в `regression_test.vr §B–§D`. |
| `interval.vr` | **stable** | [core-tests/time/interval](https://github.com/verum-lang/verum/tree/main/core-tests/time/interval) — покриття інтерпретатором включає блокувальну інтеграцію `tick()` та обмеження від'ємного періоду. Живе асинхронне опитування потребує окремого покриття виконавцем. |
| `rfc3339.vr` | **stable** | [core-tests/time/rfc3339](https://github.com/verum-lang/verum/tree/main/core-tests/time/rfc3339) — зелений під інтерпретатором. **Форматування до 1970 року виправлено** (розбиття днів з усіченням → евклідове; `format_utc(-1)` до виправлення видавав `"1970-01-01T00:00:01Z"`), оборотне перетворення зафіксовано (`regression_test.vr §E`). Модульні тести зміщень самі містили дефект (дати 2026 року з очікуваннями, прив'язаними до епохи) — виправлено. |
| `cron.vr` | **stable** | [core-tests/time/cron](https://github.com/verum-lang/verum/tree/main/core-tests/time/cron) — весь набір проходить під інтерпретатором, включно з floor-семантикою `decompose` та вирівнюванням хвилин для моментів до епохи. |
| `julian.vr` | **partial** | [core-tests/time/julian](https://github.com/verum-lang/verum/tree/main/core-tests/time/julian) — зелений під інтерпретатором і всі тести, крім одного, під AOT — найкращий у сімействі, оскільки це чиста Int/Float-математика без обходу байтових зрізів. |
| `mod.vr` | **unverified** | [core-tests/time/mod](https://github.com/verum-lang/verum/tree/main/core-tests/time/mod) — сфокусовані контрольні тести інтерпретатора покривають від'ємні тривалості сну, оборотні перетворення конструкторів/аксесорів живого годинника, обрамлення monotonic/Instant та блокування `Interval.tick()`, поведінку при пропущеному та нульовому періодах. |

Покриття інтерпретатором і нативне покриття є роздільними. Помодульні
аудити фіксують незавершені нативні перевірки, включно зі шляхами байтових
зрізів та диспетчеризації методів. Результат `stable` в інтерпретаторі
не встановлює паритету з AOT; підвищення до `complete` вимагає покриття,
визначеного в [конвенції статусів](./status-convention.md).

Таблиця статусів є істиною часу виконання, а не анотацією `lifecycle`
у файлі: `lifecycle: Lifecycle.Theorem("v0.1")` — це життєвий цикл *специфікації*
(що обіцяє контракт); таблиця вище — це життєвий цикл *реалізації*
(що середовище виконання надає зараз).
Коли вони розходяться, джерелом істини для викликачів є таблиця.

---

## `Duration` {#duration}

Проміжок часу з наносекундною точністю.

### Створення {#construction}

```verum
Duration.new(secs: Int, nanos: Int) -> Duration
```

| | |
|---|---|
| `Duration.from_secs(secs)` | |
| `Duration.from_millis(ms)` | |
| `Duration.from_micros(us)` | |
| `Duration.from_nanos(ns)` | |
| `Duration.from_secs_f64(f)` | |
| `Duration.ZERO` | |
| `Duration.MAX` | |

`Duration` є **знаковим**, і кожен конструктор зберігає знак:
`Duration.from_nanos(-1).as_nanos()` дорівнює `-1`, а не нулю. Віднімання
зберігає від'ємний результат замість обмеження нулем — звертайтеся до
`saturating_sub`, коли потрібне обмеження до нуля. Саме це дає змогу
`duration_parse.parse(&Text.from("-15m"))` означати п'ятнадцять хвилин
назад, і це відповідає Go, Java та C++, а не Rust.

Кожен конструктор має короткий псевдонім без префікса `from_` —
`Duration.nanos(n)`, `.micros(n)`, `.millis(n)`, `.secs(n)` — і ці
два написання позначають одну й ту саму функцію.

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

Реалізує протоколи `Eq`, `Ord`, `Clone`, `Copy`, `Hash`, `Debug`, `Display`.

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
i + duration        i - duration
i < other    i == other                   // порівняння
```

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

## `SystemTime` — системний час {#systemtime-wall-clock-time}

Прив'язаний до реального календарного часу. Підлягає коригуванням (NTP, літній/зимовий час, високосні секунди).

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
    | WentBackwards(Duration)      // `earlier` пізніше за `self`
    | Overflow;                    // інтервал не вміщується в наносекунди Int64

err.duration() -> Duration         // зворотний інтервал; нуль для `Overflow`
```

### Допоміжний приклад з епохою Unix {#unix-epoch-helper}

```verum
let now = SystemTime.now();
let unix_ms = now.duration_since(&SystemTime.UNIX_EPOCH)
    .unwrap_or(Duration.ZERO)
    .as_millis();
```

### Коли що використовувати {#when-to-use-which}

| Потреба | Що використовувати |
|---|---|
| Виміряти витрачений час | `Instant` |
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

## `Interval` — повторюваний таймер {#interval-repeating-timer}

Є два типи, і вибір неправильного — типова помилка: `Interval`
**блокує потік виклику**, а `AsyncInterval` є потоком (`Stream`).

```verum
Interval.new(period: Duration) -> Interval        // перший тік після одного періоду
Interval.immediate(period: Duration) -> Interval  // перший тік спрацьовує одразу

iv.tick() -> Int          // БЛОКУЄ до наступного тіка; див. нижче
iv.period() -> Duration
iv.reset()                // наступний тік через повний період відтепер
```

`tick()` повертає **скільки періодів минуло**, зазвичай `1`. Повільний
викликач, що пропустив тіки, отримує кількість пропущених періодів, на яку
він відстав, а розклад просувається далі за них — тож інтервал не накопичує
дрейф, а ви самі вирішуєте, що означає пропущений тік:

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

Перемикача `MissedTickBehavior` немає: значення, що повертається, є звітом,
а надолуження є фіксованою політикою.

### `AsyncInterval` — потокова форма {#asyncinterval-the-stream-form}

```verum
interval(period: Duration) -> AsyncInterval
interval_ms(ms: Int) -> AsyncInterval
AsyncInterval.new(period) -> AsyncInterval
aiv.reset()
```

Він реалізує `Stream` з `Item = ()`, тому поєднується з комбінаторами
потоків замість ручного виклику тіків:

```verum
interval(Duration.millis(100))
    .take(5)
    .for_each(|_| { print("tick"); })
    .await;
```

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

```verum
monotonic_nanos() -> UInt64              // CLOCK_MONOTONIC / еквівалент
realtime_nanos() -> UInt64               // CLOCK_REALTIME / еквівалент
realtime_secs() -> Int64
sleep_ms(ms)                             sleep_ns(ns)
```

Це інтринсики з `@requires_runtime`, які забезпечують роботу високорівневого API.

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
до істинного UTC. Поля поза діапазоном типізуються як
`Rfc3339Error.OutOfRange`. Високосні секунди `:60` до 2012 року
приймаються при розборі та зводяться до `:59` у виході `unix_seconds`.

## `cron` — обчислювач виразів crontab {#cron-crontab-expression-evaluator}

```verum
mount core.time.cron.{CronExpr};

let c = CronExpr.parse(&Text.from("*/5 8-18 * * MON-FRI"))?;
let next_unix = c.next_after_unix(now_unix)?;
```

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
та API планувальника. Друкарські помилки виявляються як `DurationParseError.UnknownUnit`,
а не підміняються мовчазним значенням за замовчуванням.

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

## Відкриті дефекти {#open-defects}

`Duration` є знаковим: `Duration.nanos(-1).as_nanos()` і
`Duration.from_nanos(-1).as_nanos()` обидва повертають `-1`, а
`duration_parse.parse(&Text.from("-15m"))` приймає від'ємний інтервал.
`duration_since` повідомляє про `Overflow` за межами наносекундного діапазону Int64,
а не зациклює результат. Решту обмежень наведено нижче.

| ID | Модуль | Область | Шлях вирішення |
|---|---|---|---|
| `cron §A` | `cron.vr` | Немає підтримки розширень vixie-cron (`@hourly`/`W`/`L`/`#n`). | Задокументована прогалина функціональності; очікувана форма — прапорець конструктора `extensions: bool`. |
| `rfc3339 §A/§B/§C` | `rfc3339.vr` | Бракує фіксації тестів для порожньої дробової частки / усічення 10+ цифр / зміщення поза діапазоном. | Тести для цих трьох випадків плюс граничний захист. |
| `interval §A/§B` | `interval.vr` | Блокувальний `Interval.tick()` та тести живого опитування `AsyncInterval.poll_next` заблоковані маркером `@slow` + обв'язкою виконавця. | Зафіксувати в `vcs/specs/L2-standard/async/` після появи обв'язки виконавця. |

## Див. також {#see-also}

- **[async → timers](/uk/docs/stdlib/async#timers)** — `sleep`, `timeout`, `Interval`.
- **[intrinsics](/uk/docs/stdlib/intrinsics)** — `monotonic_nanos`, `rdtsc`, `rdtscp`.
- **[sys](/uk/docs/stdlib/sys)** — платформні `clock_gettime` / еквіваленти libSystem.
- **[`stdlib/database`](/uk/docs/stdlib/database)** — нативний SQLite використовує `julian` для часових міток `julianday(...)` / `date(...)`.
