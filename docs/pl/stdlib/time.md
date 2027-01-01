---
sidebar_position: 2
title: "Czas"
description: "Duration, Instant, SystemTime, RFC 3339, cron, parsowanie czasu trwania oraz Dzień Juliański — czas monotoniczny i czas zegara ściennego."
status: partial
status_detail: "Testy zgodności w interpreterze przechodzą dla duration_parse, system_time, rfc3339, interval oraz cron (stable); duration, julian, stopwatch, instant i mod mają zmierzone częściowe pokrycie w interpreterze, natomiast parytet natywnego AOT jest śledzony osobno."
locale: "pl"
canonicalId: "stdlib/time"
canonicalSha256: "b84d28f39ea73dae"
slug: "/pl/docs/stdlib/time"
---

# `core.time` — Przedziały czasu, punkty w czasie, kalendarze {#core-time-durations-instants-calendars}

Czas monotoniczny (`Instant`), czas zegara ściennego (`SystemTime`), przedziały czasu
ze znakiem o rozdzielczości nanosekundowej (`Duration`), znaczniki czasu RFC 3339,
harmonogramowanie crontaba POSIX, parsowanie czytelnych dla człowieka napisów czasu trwania
oraz konwersje Dnia Juliańskiego. `core.time` znajduje się w **Pierścieniu 2 (`data`)**;
cykliczne liczniki czasu (`Interval` oraz `AsyncInterval`) znajdują się w
[`core.async.interval`](/pl/docs/stdlib/async#timers) (Pierścień 3), ponieważ
`AsyncInterval` implementuje `Stream`.

| Plik | Zawartość |
|---|---|
| `duration.vr` | `Duration` — przedział czasu ze znakiem w nanosekundach + przyrostkowe konstruktory `Int` |
| `duration_parse.vr` | Parser czytelnych dla człowieka napisów czasu trwania (`"1h30m"`, `"500ms"`, ISO 8601 `"PT…"`) |
| `instant.vr` | `Instant` — monotoniczny punkt w czasie |
| `stopwatch.vr` | `Stopwatch` — wstrzymywalny stoper monotoniczny (`start`, `stop`, `lap`, `elapsed`, `restart`) |
| `system_time.vr` | `SystemTime`, `SystemTimeError`, pomocniki epoki Uniksa (`now_unix_*`, `epoch_seconds`) |
| `rfc3339.vr` | Parser i formater znaczników czasu RFC 3339 |
| `cron.vr` | Parser 5-polowego crontaba POSIX i harmonogram następnego uruchomienia |
| `julian.vr` | Konwersje Dzień Juliański ↔ czas uniksowy / kalendarz gregoriański (Richards 1998) |
| `mod.vr` | Przestrzeń nazw `Time` + reeksporty |

## Szybki start {#quick-start}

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

### Wybór typu czasu {#choosing-a-time-type}

| Potrzeba | Użyj | Gwarancja zegara |
|---|---|---|
| Przedział czasu, limit czasu lub różnica arytmetyczna | `Duration` (`core.time`) | Nanosekundy ze znakiem (`Int`); parsuj napisy czytelne dla człowieka przez `core.time.duration_parse.parse` |
| Pomiar czasu trwania lub terminów (deadlines) | `Instant` / `Stopwatch` | Monotoniczny — nigdy nie cofa się przy zmianach NTP/DST |
| Znacznik czasu zegara ściennego dla logów lub zapisu | `SystemTime` / `core.time.rfc3339` | Cywilny czas UTC / epoka Uniksa; może korygować się podczas synchronizacji zegara |
| Cykliczny harmonogram kalendarzowy (`0 9 * * 1-5`) | `CronExpr` (`core.time.cron`) | Czyste obliczanie następnego wyzwolenia 5-polowego crontaba POSIX w UTC |
| Daty historyczne / `julianday` z SQLite | `core.time.julian` | Proleptyczny kalendarz gregoriański ↔ Dzień Juliański / Zmodyfikowany Dzień Juliański |
| Asynchroniczny strumień okresowych tyknięć | [`core.async.interval`](/pl/docs/stdlib/async#timers) | Implementuje `Stream` na asynchronicznych egzekutorach Pierścienia 3 |

## Status modułów {#module-status}

Każdy moduł `core.time.*` ma jawny status zgodności — na mocy tego samego
kontraktu co [`core.base`](./base.md#module-status) oraz
[`core.collections`](./collections.md#module-status). Wiersz statusu stanowi
tabelę prawdy dla publicznego API modułu testowanego przez
`core-tests/time/<module>/` zarówno na Poziomie 0 (interpreter), jak i Poziomie 1
(AOT). Rozbieżność między poziomami sama w sobie jest błędem testu.

| Status | Znaczenie |
|---|---|
| **complete** | Wszystko, czego wymaga **stable**, plus próg pokrycia wyznaczony przez inwentarz zgodności dla najwyższej oceny: prawa algebraiczne przypięte testami własności, zweryfikowana integracja między modułami stdlib oraz wdrożone lub przekierowane wnioski z audytu modułu. Moduł **stable** awansuje do **complete**, gdy te warunki zostaną spełnione — te dwa statusy nie są synonimami. |
| **stable** | Każda metoda publiczna przetestowana pod kątem zgodności w interp + AOT; prawa algebraiczne przypięte. |
| **partial** | Podzbiór stabilny; reszta blokowana przez defekty nadrzędne, udokumentowana dla każdego modułu. |
| **regression-only** | Testy weryfikują wyłącznie defekty na poziomie języka (przemapowanie ID funkcji przy wywołaniach pomocniczych między modułami, rozwiązywanie `monotonic_nanos` sterowane archiwum, …). |
| **undocumented** | Migawka ze źródeł; brak jeszcze przypięcia zgodności w czasie wykonania. |
| **unverified** | Zestaw testów zgodności nie został uruchomiony dla tego modułu, więc nic w jego wierszu nie jest pomiarem. Status odrębny od **undocumented**: moduł JEST podpięty do `core-tests/`, ale nie odnotowano żadnego wyniku od czasu wprowadzenia kontroli aktywności wymagającej jego rejestracji. |

| Moduł | Status | Zestaw testów zgodności |
|---|---|---|
| `duration.vr` | **partial** | [core-tests/time/duration](https://github.com/verum-lang/verum/tree/main/core-tests/time/duration) — konstruktory/akcesory oparte na rekordach, dekompozycja ze znakiem, wyjście Debug dla wartości ujemnych oraz strażnik mnożenia `Int.MIN × -1` mają pokrycie regresyjne. Sortowanie rekordów oraz `d / Int` w potoku testowym pozostają odnotowanymi ograniczeniami. Szersza rewalidacja natywna jest w toku. |
| `duration_parse.vr` | **stable** | [core-tests/time/duration_parse](https://github.com/verum-lang/verum/tree/main/core-tests/time/duration_parse) — przechodzi w interpreterze i obejmuje parsowanie czasów trwania czytelnych dla człowieka oraz ISO 8601 wraz ze strukturalnymi ścieżkami błędów; szersza walidacja parytetu AOT pozostaje śledzona. |
| `instant.vr` | **partial** | [core-tests/time/instant](https://github.com/verum-lang/verum/tree/main/core-tests/time/instant) — `Instant.now` oraz `Time.monotonic` korzystają z `core.intrinsics.runtime.time.monotonic_nanos`. Arytmetyka ze znakiem, sprawdzenia czasu upływu oraz konwersje tam i z powrotem na rekordach przechodzą w interpreterze; przypadki brzegowe nasycenia oraz sortowanie rekordów pozostają śledzone osobno. |
| `stopwatch.vr` | **partial** | [core-tests/time/stopwatch](https://github.com/verum-lang/verum/tree/main/core-tests/time/stopwatch) — wieloplatformowy `Stopwatch` oparty na `monotonic_nanos` i `Duration`, obejmujący `new`, `started`, `stopped`, `start`, `stop`, `reset`, `restart`, `elapsed`, `lap` oraz `is_running`. |
| `system_time.vr` | **stable** | [core-tests/time/system_time](https://github.com/verum-lang/verum/tree/main/core-tests/time/system_time) — znormalizowane z przeniesieniem operacje ze znakiem `checked_add`/`checked_sub` zachowujące `nanos ∈ [0, 1e9)`, semantyka osi czasu ze znakiem, gdzie `Maybe.None` sygnalizuje przepełnienie `Int64`, podczas gdy znaczniki czasu sprzed epoki pozostają poprawne (spójne z `from_timestamp(-100)`), oraz znormalizowane funkcją podłogi wejścia ujemne w `from_timestamp_millis`. Sortowanie rekordów pozostaje znanym ograniczeniem. |
| `rfc3339.vr` | **stable** | [core-tests/time/rfc3339](https://github.com/verum-lang/verum/tree/main/core-tests/time/rfc3339) — pokrycie w interpreterze obejmuje formatowanie UTC i z przesunięciem strefy, euklidesowy podział dni sprzed 1970 roku oraz parsowanie tam i z powrotem. |
| `cron.vr` | **stable** | [core-tests/time/cron](https://github.com/verum-lang/verum/tree/main/core-tests/time/cron) — pokrycie w interpreterze obejmuje semantykę podłogi w `decompose` oraz wyrównywanie do minut dla chwil sprzed epoki. |
| `julian.vr` | **partial** | [core-tests/time/julian](https://github.com/verum-lang/verum/tree/main/core-tests/time/julian) — czyste konwersje kalendarzowe `Int`/`Float` przechodzą w interpreterze i pokrywają niemal wszystkie przypadki w AOT. |
| `mod.vr` | **partial** | [core-tests/time/mod](https://github.com/verum-lang/verum/tree/main/core-tests/time/mod) — ukierunkowane testy kontrolne w interpreterze obejmują ujemne czasy uśpienia, konwersje konstruktorów/akcesorów zegara na żywo oraz ujęcie w przedział monotoniczny/`Instant`; przypadki brzegowe formatowania pozostają śledzone osobno. |

Pokrycie w interpreterze i pokrycie natywne są rozdzielne. Audyty poszczególnych modułów
rejestrują oczekujące sprawdzenia natywne, w tym ścieżki wycinków bajtowych i wywołań metod.
Wynik `stable` w interpreterze nie ustanawia parytetu AOT; awans do statusu
`complete` wymaga pokrycia zdefiniowanego w [konwencji statusów](./status-convention.md).

Tabela statusów jest prawdą czasu wykonania, a nie adnotacją `lifecycle` w pliku:
`lifecycle: Lifecycle.Definition` w `@arch_module(...)` jest
deklaracją cyklu życia modułu źródłowego, podczas gdy powyższa tabela rejestruje to, co
obecnie dostarcza środowisko uruchomieniowe. Gdy te dwa źródła są rozbieżne, tabela jest źródłem
prawdy dla wywołujących.

---

## `Duration` {#duration}

Przedział czasu o rozdzielczości nanosekundowej.

### Konstrukcja {#construction}

```verum
Duration.new(secs: Int, nanos: Int) -> Duration
```

| Konstruktor | Krótki alias | Znaczenie |
|---|---|---|
| `Duration.zero()` | — | Przedział czasu o zerowej długości (`0 ns`) |
| `Duration.max_value()` | — | Maksymalny reprezentowalny przedział czasu ze znakiem (`Int.max_value()` ns) |
| `Duration.from_nanos(n)` | `Duration.nanos(n)` | `n` nanosekund (ze znakiem) |
| `Duration.from_micros(n)` | `Duration.micros(n)` | `n` mikrosekund (ze znakiem) |
| `Duration.from_millis(n)` | `Duration.millis(n)` | `n` milisekund (ze znakiem) |
| `Duration.from_secs(n)` | `Duration.secs(n)` | `n` sekund (ze znakiem) |
| `Duration.from_minutes(n)` | `Duration.mins(n)` | `n` minut (ze znakiem) |
| `Duration.from_hours(n)` | `Duration.hours(n)` | `n` godzin (ze znakiem) |
| `Duration.from_days(n)` | — | `n` dni 24-godzinnych (ze znakiem) |
| `Duration.from_weeks(n)` | — | `n` tygodni 7-dniowych (ze znakiem) |
| `Duration.from_secs_f64(f)` | — | Ułamkowe sekundy obcięte w stronę zera do nanosekund |

`Duration` ma **znak**, a każdy konstruktor zachowuje ten znak:
`Duration.from_nanos(-1).as_nanos()` wynosi `-1`, a nie zero. Odejmowanie
zachowuje wynik ujemny zamiast przycinać go do zera — sięgnij po
`saturating_sub`, gdy chcesz przycięcia do zera. Dzięki temu
`duration_parse.parse(&Text.from("-15m"))` oznacza piętnaście minut
wstecz, co odpowiada konwencji Go, Javy i C++, a nie Rusta.

`Duration.zero()` i `Duration.max_value()` są metodami statycznymi (nie
istnieją skojarzone stałe `Duration.ZERO` ani `Duration.MAX`). Krótkie
konstruktory (`Duration.nanos`, `.micros`, `.millis`, `.secs`, `.mins`,
`.hours`) delegują bezpośrednio do tej samej reprezentacji co ich
odpowiedniki `from_*`.

### Składnia literałowa (dla dowolnej liczby całkowitej) {#literal-sugar-on-any-integer}

```verum
5.nanos()       5.micros()      5.millis()
5.secs()        5.mins()        5.hours()
// The family stops at `hours` on purpose: it mirrors `Duration`'s own
// short constructors exactly, with no synonyms. For longer spans name
// the constructor — `Duration.from_days(5)`, `Duration.from_weeks(2)`.
```

### Inspekcja {#inspection}

```verum
d.as_nanos() -> Int        d.as_micros() -> Int
d.as_millis() -> Int       d.as_secs() -> Int
d.as_minutes() -> Int      d.as_hours() -> Int
d.as_days() -> Int         d.as_weeks() -> Int
d.as_secs_f64() -> Float
d.subsec_nanos() -> Int    d.subsec_micros() -> Int    d.subsec_millis() -> Int
d.is_zero() -> Bool
```

### Arytmetyka {#arithmetic}

```verum
d + d2        d - d2        d * n         d / n
d.checked_add(d2) / checked_sub / checked_mul / checked_div -> Maybe<Duration>
d.saturating_add(d2) / saturating_sub / saturating_mul
// Scaling is by `Int`. There is no float-factor multiply and no
// `saturating_div`: division can only fail on a zero divisor, which
// `checked_div` already reports.
```

Implementuje `PartialEq`, `Eq`, `PartialOrd`, `Ord`, `Default`, `Clone`, `Copy`, `Hash`, `Debug` oraz `Display` (i udostępnia `public nanos: Int` oraz stałe skali jednostek `NANOS_PER_MICRO`, `NANOS_PER_MILLI`, `NANOS_PER_SEC`, `NANOS_PER_MIN`, `NANOS_PER_HOUR`, `MILLIS_PER_SEC`, `MICROS_PER_SEC`).
Wszystkie czyste konstruktory `Duration`, akcesory jednostek, `is_zero()` oraz
metody arytmetyczne `checked_*` / `saturating_*` są zadeklarowane jako `pure fn`,
dzięki czemu komponują się bezpośrednio wewnątrz synchronicznych kombinatorów,
takich jak `Maybe.and_then`, bez wywoływania błędu ograniczenia `excludes {Async}`.

---

## `Instant` — czas monotoniczny {#instant-monotonic-time}

Zawsze płynie naprzód. Odporny na korekty zegara ściennego (NTP, czas letni/zimowy,
ręczne zmiany czasu). Służy do pomiaru upływającego czasu.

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

`Instant` implementuje `PartialEq`, `Eq`, `PartialOrd`, `Ord`, `Clone`, `Copy`,
`Hash`, `Debug` oraz `Display` (a także `Sub<Instant, Output = Duration>`).

Zamontuj `core.base.protocols.Ord`, aby porównywać dwie chwile za pomocą `cmp`. Dla
`early = Instant.from_nanos(17)` oraz `late = Instant.from_nanos(43)`
wywołanie `early.cmp(&late)` zwraca `Ordering.Less`. Zamiana argumentów miejscami zwraca
`Ordering.Greater`. Porównanie chwili z samą sobą zwraca `Ordering.Equal`.

### Typowy pomiar {#typical-measurement}

```verum
let start = Instant.now();
do_work();
let elapsed = start.elapsed();
print(f"took {elapsed.as_millis()} ms");
```

---

## `Stopwatch` — wstrzymywalny pomiar czasu monotonicznego {#stopwatch}

Wieloplatformowy stoper monotoniczny stosujący ten sam wzorzec pojedynczej
deklaracji co `Instant` i `Duration`. Odczyty zegara delegują do
`core.intrinsics.runtime.time.monotonic_nanos`, a zmierzone przedziały czasu
zwracają kanoniczne wartości `Duration`. Implementuje `Clone` oraz `Copy`.

```verum
mount core.time.{Stopwatch, Duration};

Stopwatch.new() -> Stopwatch        // utworzony jako uruchomiony
Stopwatch.started() -> Stopwatch    // jawny alias dla new()
Stopwatch.stopped() -> Stopwatch    // utworzony jako wstrzymany na 0 ns

sw.start()                          // wznowienie (brak efektu, jeśli już działa)
sw.stop()                           // wstrzymanie z zachowaniem zgromadzonego czasu
sw.reset()                          // wyzerowanie czasu i zatrzymanie
sw.restart()                        // wyzerowanie czasu i natychmiastowe uruchomienie
sw.elapsed() -> Duration            // łączny zgromadzony czas + bieżący odcinek pracy
sw.lap() -> Duration                // zwraca czas upływu i zeruje licznik (zachowuje stan pracy)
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

## `SystemTime` — czas zegara ściennego {#systemtime-wall-clock-time}

Powiązany z rzeczywistym czasem. Podlega korektom (NTP, czas letni/zimowy, sekundy przestępne).

```verum
SystemTime.now() -> SystemTime
SystemTime.UNIX_EPOCH() -> SystemTime    // 1970-01-01T00:00:00Z (funkcja statyczna)
SystemTime.from_timestamp(secs: Int) -> SystemTime
SystemTime.from_timestamp_millis(ms: Int) -> SystemTime

t.duration_since(&earlier) -> Result<Duration, SystemTimeError>
t.duration_since_epoch() -> Duration
t.elapsed() -> Result<Duration, SystemTimeError>
t.timestamp() -> Int                     // pełne sekundy Uniksa
t.timestamp_millis() -> Int              // milisekundy Uniksa
t.timestamp_nanos() -> Int               // nanosekundy Uniksa
t.checked_add(duration) -> Maybe<SystemTime>
t.checked_sub(duration) -> Maybe<SystemTime>
t + duration        t - duration
t < other    t == other

type SystemTimeError is
    | WentBackwards(Duration)      // `earlier` is later than `self`
    | Overflow;                    // the span will not fit in Int64 nanoseconds

err.duration() -> Duration         // the backwards span; zero for `Overflow`
```

`core.time.system_time` eksportuje również wolne funkcje pomocnicze dla
znaczników czasu epoki Uniksa zegara ściennego: `now_unix_ns()`,
`now_unix_us()`, `now_unix_ms()`, `now_unix_s()` oraz `epoch_seconds()`
(alias dla `now_unix_s()`).

### Pomocnik epoki Uniksa {#unix-epoch-helper}

```verum
let now = SystemTime.now();
let unix_ms = now.duration_since(&SystemTime.UNIX_EPOCH())
    .unwrap_or(Duration.zero())
    .as_millis();
```

### Kiedy używać którego typu {#when-to-use-which}

| Potrzeba | Użyj |
|---|---|
| Pomiar czasu wykonania | `Instant` |
| Pomiar ze wstrzymywaniem / wznawianiem / okrążeniami | `Stopwatch` |
| Planowanie przyszłych zadań | `Instant.now() + duration` |
| Znacznik czasu dla logów, wyświetlania użytkownikowi | `SystemTime` |
| Porównanie z `mtime` systemu plików | `SystemTime` |
| Zapis jako trwały rekord | `SystemTime` (konwersja do epoki UNIX) |

---

## Wstrzymywanie wykonania (Sleep) {#sleep}

```verum
Time.sleep(duration)                            // blocking
Time.sleep_ms(ms)                               Time.sleep_secs(secs)

sleep(duration).await                            // async (from core.async)
sleep_until(instant).await
```

---

## Interwały cykliczne (`core.async.interval`) {#repeating-intervals-core-async-interval}

`Interval` (blokujące `tick() -> Int`) oraz `AsyncInterval` (`Stream` z `Item = ()`)
znajdują się w **`core.async.interval`** (Pierścień 3), a nie w `core.time`,
ponieważ `AsyncInterval` zależy od `core.async.poll` i `core.async.stream`.

```verum
mount core.async.interval.{Interval, AsyncInterval, interval, interval_ms};
```

Zobacz **[`core.async` → Timery i interwały](/pl/docs/stdlib/async#timers)**,
aby zapoznać się z pełną dokumentacją API i tabelą porównawczą dla
`core.async.interval.Interval`, `core.async.interval.AsyncInterval`,
`core.async.timer.TimerInterval` oraz `core.async.stream.StreamInterval`.

---

## Przestrzeń nazw `Time` {#time-namespace}

Wygodne metody statyczne. Czas zegara ściennego celowo się tu nie znajduje:
jest to uprawnienie (capability), dostępne poprzez kontekst `Clock`, a nie funkcja statyczna,
którą każdy może wywołać. Dla punktu monotonicznego użyj `Instant.now()`.

```verum
Time.now() -> Duration                  // monotonic, since epoch
Time.monotonic() -> Int                 // raw nanoseconds
Time.sleep(duration)
Time.sleep_ms(ms)                       Time.sleep_secs(secs)
```

---

## Niskopoziomowe intrynzyki {#low-level-intrinsics}

Te intrynzyki z adnotacją `@requires_runtime` znajdują się w
`core.intrinsics.runtime.time` (nie są reeksportowane z `core.time`)
i stanowią zaplecze dla wyższego poziomu interfejsów API `Instant`,
`SystemTime`, `Stopwatch` oraz `Time`:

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

## Znaczniki czasu dla logów {#timestamps-for-logs}

Typowy idiom — zapisanie czasu bezwzględnego oraz monotonicznego czasu upływu:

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

## `rfc3339` — znaczniki czasu ISO 8601 {#rfc3339-iso-8601-timestamps}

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

Pełna gramatyka RFC 3339 z arytmetyką dat Howarda Hinnanta obliczającą datę cywilną z liczby dni
(bez zewnętrznej zależności od intrynzyków matematycznych). Separatory `T` / `Z`
niezależne od wielkości liter, tolerancja spacji zamiast `T`,
ułamki o precyzji nanosekundowej (dopełniane lub przycinane do 9 cyfr),
przesunięcie zachowywane przy parsowaniu i stosowane do przeliczenia `unix_seconds`
na rzeczywisty czas UTC. Pola spoza zakresu są typowane jako
`Rfc3339Error.OutOfRange`. `core.time.rfc3339` eksportuje również
`format_utc_with_nanos`, `format_iso8601_basic`, `now_utc`, `add_seconds`
oraz `diff_seconds`. `Rfc3339Time` wyprowadza `Eq`, `Clone` i `Debug`, a
`Rfc3339Error` (`Malformed(Text) | InvalidField(Text) | OutOfRange(Text)`)
implementuje `Display`, `Debug`, `PartialEq` oraz `Eq`. Sekundy przestępne `:60` sprzed 2012 roku są
akceptowane podczas parsowania i sprowadzane do `:59` w wyniku sekund uniksowych.

## `cron` — ewaluator wyrażeń crontab {#cron-crontab-expression-evaluator}

```verum
mount core.time.cron.{CronExpr, CronError};

let c = CronExpr.parse(&Text.from("*/5 8-18 * * MON-FRI"))?;
let next_unix = c.next_after_unix(now_unix)?;
```

Niepoprawnie sformułowane harmonogramy zwracają `CronError` (`WrongFieldCount(Int) | InvalidField(Text) | ValueOutOfRange(Text)`, implementujący `Display`, `Debug`, `PartialEq` oraz `Eq`).

Parsuje 5-polowy format crontab POSIX:

```
┌─── minuta (0-59)
│ ┌── godzina (0-23)
│ │ ┌─ dzień miesiąca (1-31)
│ │ │ ┌ miesiąc (1-12; JAN-DEC)
│ │ │ │ ┌ dzień tygodnia (0-6; SUN-SAT)
│ │ │ │ │
* * * * *
```

Wszystkie formy składniowe (`*`, literał, `a-b`, `a-b/s`, `*/s`, `a,b,c`),
niewrażliwe na wielkość liter aliasy `JAN..DEC` / `SUN..SAT` oraz semantyka OR z vixie-cron,
gdy zarówno DOM, jak i DOW są jawnie ograniczone
(domyślne zachowanie crona od czasu przepisania go przez Paula Vixiego w 1987 roku).

`next_after_unix` używa planowania z pomijaniem najgrubszego pola, aby zredukować
pesymistyczne skanowanie ze sprawdzania minuta po minucie do przeskoków miesiąc po miesiącu,
gdy jesteśmy daleko od dopasowania. 8-letni limit wyszukiwania chroni przed
patologicznymi specyfikacjami, które nie dopuszczają żadnego uruchomienia.

---

## `duration_parse` — czytelne dla człowieka napisy czasu trwania {#durationparse-human-readable-duration-strings}

```verum
mount core.time.duration_parse;

let d: Duration = duration_parse.parse(&Text.from("1h30m"))?;       // 1 h + 30 min
let t: Duration = duration_parse.parse(&Text.from("500ms"))?;       // 500 ms
let f: Duration = duration_parse.parse(&Text.from("1.5s"))?;        // 1.5 s
let n: Duration = duration_parse.parse(&Text.from("-15m"))?;        // negative span
let i: Duration = duration_parse.parse(&Text.from("PT1H30M"))?;     // ISO 8601
```

Rozpoznawane są dwie gramatyki:

| Forma | Przykład | Uwagi |
|------|---------|-------|
| Zwarta w stylu Go | `1h30m`, `500ms`, `2h 30m` | białe znaki tolerowane; części ułamkowe dozwolone |
| Czas trwania ISO 8601 | `PT1H30M`, `P1D`, `PT0.5S` | wielojęzyczne pliki konfiguracyjne |

### Obsługiwane jednostki {#supported-units}

| Jednostka | Przyrostek | Przykład |
|------|--------|---------|
| nanosekundy | `ns` | `100ns` |
| mikrosekundy | `us` / `µs` | `250us` |
| milisekundy | `ms` | `500ms` |
| sekundy | `s` | `30s` |
| minuty | `m` | `5m` |
| godziny | `h` | `2h` |
| dni | `d` | `7d` |
| tygodnie | `w` | `1w` |

Używane w plikach konfiguracyjnych (`timeout = "30s"`), flagach CLI (`--interval 5m`)
oraz interfejsach harmonogramowania. Dane wejściowe dłuższe niż `MAX_DURATION_INPUT_BYTES` (`256`)
są odrzucane przed parsowaniem. `DurationParseError`
(`Empty | Malformed(Text) | UnknownUnit(Text) | Overflow | InputTooLong { public limit_bytes: Int }`)
implementuje `Display`, `Debug`, `PartialEq` oraz `Eq`; literówki są sygnalizowane jako
`DurationParseError.UnknownUnit` zamiast cichego przyjmowania wartości domyślnej.

## `julian` — Dzień Juliański ↔ Unix / kalendarz gregoriański {#julian-julian-day-unix-gregorian}

```verum
mount core.time.julian;
```

Dzień Juliański (JD) to ciągła liczba dni od południa UTC dnia
4713-01-01 p.n.e. (proleptyczny kalendarz juliański). Funkcje SQLite
`julianday(...)` / `strftime('%J', ...)` przechowują znaczniki czasu w tej
postaci; korzystają z niej również obliczenia astronomiczne i efemerydalne.

### Stałe epokowe {#epoch-constants}

| Stała | Wartość | Odniesienie |
|----------|-------|-----------|
| `JD_UNIX_EPOCH` | 2440587.5 | 1970-01-01 00:00 UTC |
| `JD_J2000` | 2451545.0 | 2000-01-01 12:00 UTC |
| `JD_MJD_EPOCH` | 2400000.5 | Baza Zmodyfikowanego Dnia Juliańskiego (1858-11-17) |
| `SECS_PER_DAY` / `MILLIS_PER_DAY` | `86_400` / `86_400_000` | Całkowitoliczbowe skale doby (`SECS_PER_DAY_F`, `MILLIS_PER_DAY_F` dla `Float64`) |

### Interfejs konwersji {#conversion-surface}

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

Algorytmy pochodzą z pracy Richards (*Mapping Time*, 1998). Ścieżka numeru dnia
wykorzystuje arytmetykę całkowitoliczbową; jedynie ułamek pory dnia używa
`Float64` — 53-bitowa mantysa typu `Float64` zachowuje bezstratnie rozdzielczość milisekundową
w zakresie ±80 milionów lat wokół roku 1970.

---

## Znane ograniczenia {#open-defects}

`Duration` ma znak: zarówno `Duration.nanos(-1).as_nanos()`, jak i
`Duration.from_nanos(-1).as_nanos()` zwracają `-1`, a
`duration_parse.parse(&Text.from("-15m"))` akceptuje ujemny przedział czasu.
`duration_since` zgłasza `Overflow` poza zakresem nanosekund typu `Int64`,
zamiast zawijać wynik. Pozostałe ograniczenia zestawiono poniżej.

| Moduł | Obecne ograniczenie | Uwagi |
|---|---|---|
| `cron.vr` | Brak obsługi rozszerzeń vixie-cron (`@hourly`/`W`/`L`/`#n`). | Parsowane są wyłącznie standardowe 5-polowe wyrażenia crontab POSIX. |

## Zobacz także {#see-also}

- **[async → timery](/pl/docs/stdlib/async#timers)** — `sleep`, `timeout`, `Interval`.
- **[intrinsics](/pl/docs/stdlib/intrinsics)** — `monotonic_nanos`, `rdtsc`, `rdtscp`.
- **[sys](/pl/docs/stdlib/sys)** — platformowe odpowiedniki `clock_gettime` / libSystem.
- **[`stdlib/database`](/pl/docs/stdlib/database)** — natywny SQLite korzysta z `julian` dla znaczników czasu `julianday(...)` / `date(...)`.
