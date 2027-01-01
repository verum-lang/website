---
sidebar_position: 2
title: time
description: "Duration, Instant, SystemTime, RFC 3339, Cron, Zeitspannen-Parsing und Julianisches Datum — monotone Zeit und Echtzeit."
status: partial
status_detail: "Interpreter-Konformitätstests bestehen für duration_parse, system_time, rfc3339, interval und cron (stable); duration, julian, stopwatch, instant und mod verfügen über gemessene partielle Interpreter-Abdeckung, während native AOT-Parität separat verfolgt wird."
locale: "de"
canonicalId: "stdlib/time"
canonicalSha256: "b84d28f39ea73dae"
slug: "/de/docs/stdlib/time"
---

# `core.time` — Zeitspannen, Zeitpunkte, Kalender {#core-time-durations-instants-calendars}

Monotone Zeit (`Instant`), Echtzeit (`SystemTime`), vorzeichenbehaftete
Nanosekunden-Zeitspannen (`Duration`), RFC-3339-Zeitstempel, POSIX-Crontab-Planung,
menschenlesbares Zeitspannen-Parsing und Umrechnungen für das Julianische Datum.
`core.time` liegt in **Ring 2 (`data`)**; periodische Timer (`Interval` und
`AsyncInterval`) befinden sich in [`core.async.interval`](/de/docs/stdlib/async#timers)
(Ring 3), da `AsyncInterval` `Stream` implementiert.

| Datei | Inhalt |
|---|---|
| `duration.vr` | `Duration` — vorzeichenbehaftete Nanosekunden-Zeitspanne + Postfix-`Int`-Konstruktoren |
| `duration_parse.vr` | Parser für menschenlesbare Zeitspannen-Zeichenketten (`"1h30m"`, `"500ms"`, ISO 8601 `"PT…"`) |
| `instant.vr` | `Instant` — monotoner Zeitpunkt |
| `stopwatch.vr` | `Stopwatch` — pausierbare monotone Stoppuhr (`start`, `stop`, `lap`, `elapsed`, `restart`) |
| `system_time.vr` | `SystemTime`, `SystemTimeError`, Unix-Epochen-Helfer (`now_unix_*`, `epoch_seconds`) |
| `rfc3339.vr` | RFC-3339-Zeitstempel-Parser und -Formatierer |
| `cron.vr` | POSIX-5-Feld-Crontab-Parser und Next-Fire-Scheduler |
| `julian.vr` | Umrechnungen Julianisches Datum ↔ Unix / Gregorianisch (Richards 1998) |
| `mod.vr` | Namensraum `Time` + Re-Exporte |

## Schnellstart {#quick-start}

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

### Zeittyp auswählen {#choosing-a-time-type}

| Bedarf | Verwenden | Uhrgarantie |
|---|---|---|
| Zeitspanne, Timeout oder arithmetisches Delta | `Duration` (`core.time`) | Vorzeichenbehaftete Nanosekunden (`Int`); menschenlesbare Strings mit `core.time.duration_parse.parse` parsen |
| Verstrichene Latenz oder Deadlines messen | `Instant` / `Stopwatch` | Monoton — springt bei NTP-/Zeitumstellungen niemals rückwärts |
| Wanduhr-Zeitstempel für Logs oder Persistenz | `SystemTime` / `core.time.rfc3339` | Zivile UTC / Unix-Epoche; kann bei Uhrensynchronisation angepasst werden |
| Wiederkehrender Kalenderzeitplan (`0 9 * * 1-5`) | `CronExpr` (`core.time.cron`) | Reine UTC-5-Feld-POSIX-Crontab-Berechnung des nächsten Auslösezeitpunkts |
| Historische Daten / SQLite `julianday` | `core.time.julian` | Proleptischer Gregorianischer Kalender ↔ Julianisches Datum / Modifiziertes Julianisches Datum |
| Asynchroner periodischer Tick-Stream | [`core.async.interval`](/de/docs/stdlib/async#timers) | Implementiert `Stream` auf Ring-3-Async-Executoren |

## Modulstatus {#module-status}

Jedes `core.time.*`-Modul trägt einen expliziten Konformitätsstatus — derselbe
Vertrag wie bei [`core.base`](./base.md#module-status) und
[`core.collections`](./collections.md#module-status). Die Statuszeile ist die
Wahrheitstabelle über die öffentliche API des Moduls, getestet durch
`core-tests/time/<module>/` sowohl unter Stufe 0 (Interpreter) als auch
Stufe 1 (AOT). Abweichungen zwischen den Stufen gelten selbst als Testfehler.

| Status | Bedeutung |
|---|---|
| **complete** | Alles, was **stable** verlangt, plus die Abdeckungsschwelle, die das Konformitätsinventar für die Bestnote festlegt: algebraische Gesetze durch Property-Tests abgesichert, standardbibliotheksübergreifende Integration verifiziert und Audit-Befunde des Moduls behoben oder eingeordnet. Ein als **stable** eingestuftes Modul rückt zu **complete** auf, sobald diese Punkte erfüllt sind — beide Begriffe sind keine Synonyme. |
| **stable** | Jede öffentliche Methode unter Interpreter + AOT auf Konformität getestet; algebraische Gesetze abgesichert. |
| **partial** | Teilmenge stabil; der Rest ist durch vorgelagerte Defekte blockiert und pro Modul dokumentiert. |
| **regression-only** | Tests scheitern an Defekten auf Sprachebene (Funktions-ID-Neuzuordnung bei modulübergreifenden Hilfsaufrufen, archivgestützte Auflösung von `monotonic_nanos`, …). |
| **undocumented** | Schnappschuss aus dem Quelltext; noch keine Laufzeit-Konformitätsabsicherung. |
| **unverified** | Die Konformitätssuite wurde gegen dieses Modul noch nicht ausgeführt, sodass kein Eintrag in seiner Zeile ein Messwert ist. Abzugrenzen von **undocumented**: Das Modul IST in `core-tests/` eingebunden, aber seit der Einführung der Liveness-Prüfung, die ein Ergebnis verlangt, wurde noch keines aufgezeichnet. |

| Modul | Status | Konformitätssuite |
|---|---|---|
| `duration.vr` | **partial** | [core-tests/time/duration](https://github.com/verum-lang/verum/tree/main/core-tests/time/duration) — Record-basierte Konstruktoren/Accessoren, vorzeichenbehaftete Zerlegung, negative Debug-Ausgabe und der Multiplikationsschutz `Int.MIN × -1` verfügen über Regressionsabdeckung. Das Sortieren von Records und `d / Int` in der Test-Pipeline bleiben bekannte Einschränkungen. Eine breitere native Revalidierung steht noch aus. |
| `duration_parse.vr` | **stable** | [core-tests/time/duration_parse](https://github.com/verum-lang/verum/tree/main/core-tests/time/duration_parse) — besteht unter dem Interpreter und deckt menschenlesbares sowie ISO-8601-Dauer-Parsing samt strukturierter Fehlerpfade ab; eine breitere AOT-Paritätsvalidierung wird weiter verfolgt. |
| `instant.vr` | **partial** | [core-tests/time/instant](https://github.com/verum-lang/verum/tree/main/core-tests/time/instant) — `Instant.now` und `Time.monotonic` nutzen `core.intrinsics.runtime.time.monotonic_nanos`. Vorzeichenbehaftete Arithmetik, Prüfungen verstrichener Zeit und Record-Roundtrips bestehen unter dem Interpreter; Sättigungs-Grenzfälle und das Sortieren von Records werden weiterhin separat verfolgt. |
| `stopwatch.vr` | **partial** | [core-tests/time/stopwatch](https://github.com/verum-lang/verum/tree/main/core-tests/time/stopwatch) — plattformübergreifende `Stopwatch` auf Basis von `monotonic_nanos` und `Duration`, die `new`, `started`, `stopped`, `start`, `stop`, `reset`, `restart`, `elapsed`, `lap` und `is_running` abdeckt. |
| `system_time.vr` | **stable** | [core-tests/time/system_time](https://github.com/verum-lang/verum/tree/main/core-tests/time/system_time) — übertragsnormalisiertes vorzeichenbehaftetes `checked_add`/`checked_sub` mit Erhalt von `nanos ∈ [0, 1e9)`, vorzeichenbehaftete Zeitachsen-Semantik, bei der `Maybe.None` einen `Int64`-Überlauf signalisiert während Zeitstempel vor der Epoche gültig bleiben (konsistent mit `from_timestamp(-100)`), sowie per Abrundung (`floor`) normalisierte negative Eingaben in `from_timestamp_millis`. Das Sortieren von Records bleibt eine bekannte Einschränkung. |
| `rfc3339.vr` | **stable** | [core-tests/time/rfc3339](https://github.com/verum-lang/verum/tree/main/core-tests/time/rfc3339) — die Interpreter-Abdeckung umfasst UTC- und Offset-Formatierung, euklidische Tagesaufteilung vor 1970 sowie Roundtrip-Parsing. |
| `cron.vr` | **stable** | [core-tests/time/cron](https://github.com/verum-lang/verum/tree/main/core-tests/time/cron) — die Interpreter-Abdeckung umfasst die Floor-Semantik von `decompose` und die Minutenausrichtung für Zeitpunkte vor der Epoche. |
| `julian.vr` | **partial** | [core-tests/time/julian](https://github.com/verum-lang/verum/tree/main/core-tests/time/julian) — reine `Int`/`Float`-Kalenderumrechnungen bestehen unter dem Interpreter und decken nahezu alle Fälle unter AOT ab. |
| `mod.vr` | **partial** | [core-tests/time/mod](https://github.com/verum-lang/verum/tree/main/core-tests/time/mod) — gezielte Interpreter-Kontrollen decken negative Sleep-Dauern, Live-Clock-Konstruktor/Accessor-Roundtrips und Monotonic/`Instant`-Eingrenzung ab; Formatierungs-Grenzfälle werden weiterhin separat verfolgt. |

Interpreter-Abdeckung und native Abdeckung sind getrennt. Die modulbezogenen
Audits dokumentieren ausstehende native Prüfungen einschließlich Byte-Slice-
und Method-Dispatch-Pfaden. Ein `stable`-Ergebnis im Interpreter begründet
keine AOT-Parität; ein Aufstieg nach `complete` erfordert die in der
[Statuskonvention](./status-convention.md) definierte Abdeckung.

Die Statustabelle ist die Laufzeitwahrheit, nicht die `lifecycle`-Annotation der
Datei: `lifecycle: Lifecycle.Definition` in `@arch_module(...)` ist die
Lebenszyklus-Deklaration des Quellmoduls, während die obige Tabelle festhält,
was die Laufzeit aktuell liefert. Weichen beide voneinander ab, ist die Tabelle
für Aufrufer die maßgebliche Quelle.

---

## `Duration` {#duration}

Zeitspanne mit Nanosekunden-Auflösung.

### Konstruktion {#construction}

```verum
Duration.new(secs: Int, nanos: Int) -> Duration
```

| Konstruktor | Kurzer Alias | Bedeutung |
|---|---|---|
| `Duration.zero()` | — | Zeitspanne der Länge null (`0 ns`) |
| `Duration.max_value()` | — | Maximal darstellbare vorzeichenbehaftete Zeitspanne (`Int.max_value()` ns) |
| `Duration.from_nanos(n)` | `Duration.nanos(n)` | `n` Nanosekunden (vorzeichenbehaftet) |
| `Duration.from_micros(n)` | `Duration.micros(n)` | `n` Mikrosekunden (vorzeichenbehaftet) |
| `Duration.from_millis(n)` | `Duration.millis(n)` | `n` Millisekunden (vorzeichenbehaftet) |
| `Duration.from_secs(n)` | `Duration.secs(n)` | `n` Sekunden (vorzeichenbehaftet) |
| `Duration.from_minutes(n)` | `Duration.mins(n)` | `n` Minuten (vorzeichenbehaftet) |
| `Duration.from_hours(n)` | `Duration.hours(n)` | `n` Stunden (vorzeichenbehaftet) |
| `Duration.from_days(n)` | — | `n` 24-Stunden-Tage (vorzeichenbehaftet) |
| `Duration.from_weeks(n)` | — | `n` 7-Tage-Wochen (vorzeichenbehaftet) |
| `Duration.from_secs_f64(f)` | — | Sekundenbruchteile, gegen null auf Nanosekunden abgeschnitten |

`Duration` ist **vorzeichenbehaftet**, und jeder Konstruktor erhält das
Vorzeichen: `Duration.from_nanos(-1).as_nanos()` ergibt `-1`, nicht Null.
Subtraktion behält ein negatives Ergebnis bei, statt es abzuschneiden — greifen
Sie zu `saturating_sub`, wenn Sie ein Klemmen auf Null wünschen. Dadurch
bedeutet `duration_parse.parse(&Text.from("-15m"))` fünfzehn Minuten rückwärts,
und dieses Verhalten entspricht Go, Java und C++ statt Rust.

`Duration.zero()` und `Duration.max_value()` sind statische Methoden (es gibt
keine assoziierten Konstanten `Duration.ZERO` oder `Duration.MAX`). Die kurzen
Konstruktoren (`Duration.nanos`, `.micros`, `.millis`, `.secs`, `.mins`,
`.hours`) delegieren direkt an dieselbe Repräsentation wie ihre `from_*`-Gegenstücke.

### Literal-Syntax (auf beliebigen Ganzzahlen) {#literal-sugar-on-any-integer}

```verum
5.nanos()       5.micros()      5.millis()
5.secs()        5.mins()        5.hours()
// Die Familie endet bewusst bei `hours`: Sie spiegelt genau die
// kurzen Konstruktoren von `Duration`, ohne Synonyme. Für längere
// Spannen verwenden Sie den Konstruktor — `Duration.from_days(5)`, `Duration.from_weeks(2)`.
```

### Inspektion {#inspection}

```verum
d.as_nanos() -> Int        d.as_micros() -> Int
d.as_millis() -> Int       d.as_secs() -> Int
d.as_minutes() -> Int      d.as_hours() -> Int
d.as_days() -> Int         d.as_weeks() -> Int
d.as_secs_f64() -> Float
d.subsec_nanos() -> Int    d.subsec_micros() -> Int    d.subsec_millis() -> Int
d.is_zero() -> Bool
```

### Arithmetik {#arithmetic}

```verum
d + d2        d - d2        d * n         d / n
d.checked_add(d2) / checked_sub / checked_mul / checked_div -> Maybe<Duration>
d.saturating_add(d2) / saturating_sub / saturating_mul
// Skaliert wird mit `Int`. Es gibt keine Multiplikation mit Float-Faktoren
// und kein `saturating_div`: Division kann nur bei einem Divisor von null
// fehlschlagen, was `checked_div` bereits meldet.
```

Implementiert `PartialEq`, `Eq`, `PartialOrd`, `Ord`, `Default`, `Clone`, `Copy`, `Hash`, `Debug` und `Display` (und stellt `public nanos: Int` sowie die Einheitenskalen-Konstanten `NANOS_PER_MICRO`, `NANOS_PER_MILLI`, `NANOS_PER_SEC`, `NANOS_PER_MIN`, `NANOS_PER_HOUR`, `MILLIS_PER_SEC` und `MICROS_PER_SEC` bereit).
Alle reinen `Duration`-Konstruktoren, Einheiten-Accessoren, `is_zero()` und
`checked_*`- / `saturating_*`-Arithmetikmethoden sind als `pure fn`
deklariert, sodass sie sich direkt innerhalb synchroner Kombinatoren wie
`Maybe.and_then` zusammensetzen lassen, ohne einen `excludes {Async}`-Bound-Fehler
auszulösen.

---

## `Instant` — monotone Zeit {#instant-monotonic-time}

Schreitet stets vorwärts. Unbeeinflusst von Echtzeitkorrekturen (NTP,
Sommerzeit, manuelle Uhrzeitänderungen). Zur Messung verstrichener Zeit
verwenden.

```verum
Instant.now() -> Instant

i.elapsed() -> Duration                 // seit diesem Zeitpunkt
i.duration_since(earlier) -> Maybe<Duration>   // None falls i < earlier
i.saturating_duration_since(earlier) -> Duration  // Null falls i < earlier

i.checked_add(duration) -> Maybe<Instant>
i.checked_sub(duration) -> Maybe<Instant>
Instant.from_nanos(nanos) -> Instant     i.as_nanos() -> Int
i + duration        i - duration        i - other -> Duration
i < other    i == other                   // Vergleich
```

`Instant` implementiert `PartialEq`, `Eq`, `PartialOrd`, `Ord`, `Clone`, `Copy`,
`Hash`, `Debug` und `Display` (sowie `Sub<Instant, Output = Duration>`).

Importieren Sie `core.base.protocols.Ord`, um zwei Zeitpunkte mit `cmp` zu
vergleichen. Für `early = Instant.from_nanos(17)` und
`late = Instant.from_nanos(43)` gibt `early.cmp(&late)` den Wert `Ordering.Less`
zurück. Ein Vertauschen der Argumente liefert `Ordering.Greater`. Der Vergleich
eines Zeitpunkts mit sich selbst liefert `Ordering.Equal`.

### Typische Messung {#typical-measurement}

```verum
let start = Instant.now();
do_work();
let elapsed = start.elapsed();
print(f"took {elapsed.as_millis()} ms");
```

---

## `Stopwatch` — pausierbare monotone Zeitmessung {#stopwatch}

Plattformübergreifende monotone Stoppuhr nach demselben
Einzeldeklarationsmuster wie `Instant` und `Duration`. Uhrabfragen
delegieren an `core.intrinsics.runtime.time.monotonic_nanos`, und
verstrichene Zeitspannen liefern kanonische `Duration`-Werte zurück.
Implementiert `Clone` und `Copy`.

```verum
mount core.time.{Stopwatch, Duration};

Stopwatch.new() -> Stopwatch        // laufend erzeugt
Stopwatch.started() -> Stopwatch    // expliziter Alias für new()
Stopwatch.stopped() -> Stopwatch    // pausiert bei 0 ns erzeugt

sw.start()                          // fortsetzen (No-Op, falls bereits laufend)
sw.stop()                           // pausieren unter Beibehaltung der aufsummierten Zeit
sw.reset()                          // verstrichene Zeit zurücksetzen und stoppen
sw.restart()                        // verstrichene Zeit zurücksetzen und sofort starten
sw.elapsed() -> Duration            // insgesamt aufsummierte + aktuell laufende Zeitspanne
sw.lap() -> Duration                // verstrichene Zeit zurückgeben und Zähler nullen (behält Laufzustand bei)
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

## `SystemTime` — Echtzeit {#systemtime-wall-clock-time}

An die reale Weltzeit gebunden. Unterliegt Anpassungen (NTP, Sommerzeit,
Schaltsekunden).

```verum
SystemTime.now() -> SystemTime
SystemTime.UNIX_EPOCH() -> SystemTime    // 1970-01-01T00:00:00Z (statische Funktion)
SystemTime.from_timestamp(secs: Int) -> SystemTime
SystemTime.from_timestamp_millis(ms: Int) -> SystemTime

t.duration_since(&earlier) -> Result<Duration, SystemTimeError>
t.duration_since_epoch() -> Duration
t.elapsed() -> Result<Duration, SystemTimeError>
t.timestamp() -> Int                     // ganze Unix-Sekunden
t.timestamp_millis() -> Int              // Unix-Millisekunden
t.timestamp_nanos() -> Int               // Unix-Nanosekunden
t.checked_add(duration) -> Maybe<SystemTime>
t.checked_sub(duration) -> Maybe<SystemTime>
t + duration        t - duration
t < other    t == other

type SystemTimeError is
    | WentBackwards(Duration)      // `earlier` liegt später als `self`
    | Overflow;                    // die Spanne passt nicht in Int64-Nanosekunden

err.duration() -> Duration         // die rückwärts gerichtete Spanne; Null bei `Overflow`
```

`core.time.system_time` exportiert außerdem freie Komfortfunktionen für Unix-Zeitstempel der Echtzeit: `now_unix_ns()`, `now_unix_us()`, `now_unix_ms()`, `now_unix_s()` und `epoch_seconds()` (Alias für `now_unix_s()`).

### Hilfsfunktion für die Unix-Epoche {#unix-epoch-helper}

```verum
let now = SystemTime.now();
let unix_ms = now.duration_since(&SystemTime.UNIX_EPOCH())
    .unwrap_or(Duration.zero())
    .as_millis();
```

### Wann welcher Typ zu verwenden ist {#when-to-use-which}

| Bedarf | Verwenden |
|---|---|
| Verstrichene Zeit messen | `Instant` |
| Zeitmessung pausieren / fortsetzen / Rundenzeiten erfassen | `Stopwatch` |
| Zukünftige Arbeit planen | `Instant.now() + duration` |
| Zeitstempel für Logs, Benutzeranzeige | `SystemTime` |
| Mit Dateisystem-`mtime` vergleichen | `SystemTime` |
| Als persistenten Datensatz speichern | `SystemTime` (in UNIX-Epoche umrechnen) |

---

## Warten (Sleep) {#sleep}

```verum
Time.sleep(duration)                            // blockierend
Time.sleep_ms(ms)                               Time.sleep_secs(secs)

sleep(duration).await                            // asynchron (aus core.async)
sleep_until(instant).await
```

---

## Periodische Intervalle (`core.async.interval`) {#repeating-intervals-core-async-interval}

`Interval` (blockierendes `tick() -> Int`) und `AsyncInterval` (`Stream` mit `Item = ()`) liegen in **`core.async.interval`** (Ring 3), nicht in `core.time`, da `AsyncInterval` von `core.async.poll` und `core.async.stream` abhängt.

```verum
mount core.async.interval.{Interval, AsyncInterval, interval, interval_ms};
```

Siehe **[`core.async` → Timer und Intervalle](/de/docs/stdlib/async#timers)** für die vollständige API-Referenz und die Vergleichstabelle zwischen `core.async.interval.Interval`, `core.async.interval.AsyncInterval`, `core.async.timer.TimerInterval` und `core.async.stream.StreamInterval`.

---


## Namensraum `Time` {#time-namespace}

Komfortable statische Methoden. Echtzeit fehlt hier bewusst: Sie ist eine
Capability, die über den `Clock`-Kontext bezogen wird, keine statische
Funktion, die jeder einfach aufrufen kann. Für einen monotonen Zeitpunkt
verwenden Sie `Instant.now()`.

```verum
Time.now() -> Duration                  // monoton, seit Epoche
Time.monotonic() -> Int                 // rohe Nanosekunden
Time.sleep(duration)
Time.sleep_ms(ms)                       Time.sleep_secs(secs)
```

---

## Hardwarenahe Intrinsics {#low-level-intrinsics}

Diese `@requires_runtime`-Intrinsics befinden sich in `core.intrinsics.runtime.time`
(nicht aus `core.time` re-exportiert) und liegen den höherstufigen APIs
`Instant`, `SystemTime`, `Stopwatch` und `Time` zugrunde:

```verum
mount core.intrinsics.runtime.time.{
    monotonic_nanos,
    realtime_nanos,
    realtime_secs,
    sleep_ms,
    sleep_ns,
};

// monotonic_nanos() -> UInt64           // CLOCK_MONOTONIC / Äquivalent
// realtime_nanos() -> UInt64            // CLOCK_REALTIME / Äquivalent
// realtime_secs() -> Int64
// sleep_ms(ms: UInt64) / sleep_ns(ns: UInt64)
```

---

## Zeitstempel für Logs {#timestamps-for-logs}

Gängiges Idiom — absolute Zeit und monoton verstrichene Zeit erfassen:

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

## `rfc3339` — ISO-8601-Zeitstempel {#rfc3339-iso-8601-timestamps}

```verum
mount core.time.rfc3339.{Rfc3339Time, parse, format_utc, format_with_offset};

// Parsen.
let t = parse(&Text.from("2026-04-22T14:30:00.123Z")).unwrap();
assert_eq(t.unix_seconds, 1_776_868_200);
assert_eq(t.nanos, 123_000_000);
assert_eq(t.offset_minutes, 0);

// Formatieren.
let s = format_utc(t.unix_seconds, t.nanos);
let tz = format_with_offset(t.unix_seconds, 0, 180);  // +03:00
```

Vollständige RFC-3339-Grammatik mit Datumsarithmetik nach Howard Hinnant
(`civil-from-days`, ohne Abhängigkeit von externen Mathe-Intrinsics).
Trennzeichen `T` / `Z` ohne Beachtung der Groß-/Kleinschreibung, Toleranz für
Leerzeichen anstelle von `T`, nanosekundengenaue Bruchteile (auf 9 Stellen
aufgefüllt bzw. gekürzt), Beibehaltung des Offsets beim Parsen und Verschiebung
von `unix_seconds` in echte UTC. `core.time.rfc3339` exportiert außerdem
`format_utc_with_nanos`, `format_iso8601_basic`, `now_utc`, `add_seconds`
und `diff_seconds`. `Rfc3339Time` leitet `Eq`, `Clone` und `Debug` ab, und
`Rfc3339Error` (`Malformed(Text) | InvalidField(Text) | OutOfRange(Text)`)
implementiert `Display`, `Debug`, `PartialEq` und `Eq`. Schaltsekunden `:60`
vor 2012 werden beim Parsen akzeptiert und in der Unix-Sekunden-Ausgabe auf
`:59` zusammengeführt.

## `cron` — Auswerter für Crontab-Ausdrücke {#cron-crontab-expression-evaluator}

```verum
mount core.time.cron.{CronExpr, CronError};

let c = CronExpr.parse(&Text.from("*/5 8-18 * * MON-FRI"))?;
let next_unix = c.next_after_unix(now_unix)?;
```

Fehlerhafte Zeitpläne liefern `CronError` (`WrongFieldCount(Int) | InvalidField(Text) | ValueOutOfRange(Text)`, implementiert `Display`, `Debug`, `PartialEq` und `Eq`).

Parst die POSIX-5-Feld-Crontab:

```
┌─── Minute (0-59)
│ ┌── Stunde (0-23)
│ │ ┌─ Tag des Monats (1-31)
│ │ │ ┌ Monat (1-12; JAN-DEC)
│ │ │ │ ┌ Wochentag (0-6; SUN-SAT)
│ │ │ │ │
* * * * *
```

Jede syntaktische Form (`*`, Literal, `a-b`, `a-b/s`, `*/s`, `a,b,c`),
Groß-/Kleinschreibung ignorierende Aliase `JAN..DEC` / `SUN..SAT` sowie
Vixie-Cron-ODER-Semantik, wenn sowohl DOM als auch DOW explizit eingeschränkt
sind (das Standardverhalten von Cron seit Paul Vixies Neufassung von 1987).

`next_after_unix` nutzt eine Sprungplanung über das gröbste Feld, um die
Worst-Case-Suche bei großem Abstand zu einem Treffer von Minute-zu-Minute auf
Monat-zu-Monat zu reduzieren. Eine 8-Jahres-Suchgrenze schützt vor
pathologischen Spezifikationen, die keinen Ausführungszeitpunkt zulassen.

---

## `duration_parse` — menschenlesbare Zeitspannen-Zeichenketten {#durationparse-human-readable-duration-strings}

```verum
mount core.time.duration_parse;

let d: Duration = duration_parse.parse(&Text.from("1h30m"))?;       // 1 Std + 30 Min
let t: Duration = duration_parse.parse(&Text.from("500ms"))?;       // 500 ms
let f: Duration = duration_parse.parse(&Text.from("1.5s"))?;        // 1,5 s
let n: Duration = duration_parse.parse(&Text.from("-15m"))?;        // negative Spanne
let i: Duration = duration_parse.parse(&Text.from("PT1H30M"))?;     // ISO 8601
```

Zwei Grammatiken werden erkannt:

| Form | Beispiel | Hinweise |
|------|---------|-------|
| Kompakt im Go-Stil | `1h30m`, `500ms`, `2h 30m` | Leerzeichen toleriert; Nachkommastellen zulässig |
| ISO-8601-Zeitspanne | `PT1H30M`, `P1D`, `PT0.5S` | sprachübergreifende Konfigurationsdateien |

### Unterstützte Einheiten {#supported-units}

| Einheit | Suffix | Beispiel |
|------|--------|---------|
| Nanosekunden | `ns` | `100ns` |
| Mikrosekunden | `us` / `µs` | `250us` |
| Millisekunden | `ms` | `500ms` |
| Sekunden | `s` | `30s` |
| Minuten | `m` | `5m` |
| Stunden | `h` | `2h` |
| Tage | `d` | `7d` |
| Wochen | `w` | `1w` |

Verwendet in Konfigurationsdateien (`timeout = "30s"`), CLI-Flags
(`--interval 5m`) und Scheduler-APIs. Eingaben, die länger als
`MAX_DURATION_INPUT_BYTES` (`256`) sind, werden vor dem Parsen abgewiesen.
`DurationParseError` (`Empty | Malformed(Text) | UnknownUnit(Text) | Overflow | InputTooLong { public limit_bytes: Int }`)
implementiert `Display`, `Debug`, `PartialEq` und `Eq`; Tippfehler erscheinen
als `DurationParseError.UnknownUnit`, statt stillschweigend einen Standardwert
anzunehmen.

## `julian` — Julianisches Datum ↔ Unix / Gregorianisch {#julian-julian-day-unix-gregorian}

```verum
mount core.time.julian;
```

Das Julianische Datum (JD) ist die fortlaufende Tageszählung seit 12:00 UTC am
01.01.4713 v. Chr. (proleptischer Julianischer Kalender). SQLites
`julianday(...)` / `strftime('%J', ...)` speichern Zeitstempel in dieser Form;
Astronomie- und Ephemeridenberechnungen nutzen sie ebenfalls.

### Epochenkonstanten {#epoch-constants}

| Konstante | Wert | Referenz |
|----------|-------|-----------|
| `JD_UNIX_EPOCH` | 2440587.5 | 1970-01-01 00:00 UTC |
| `JD_J2000` | 2451545.0 | 2000-01-01 12:00 UTC |
| `JD_MJD_EPOCH` | 2400000.5 | Basis des Modifizierten Julianischen Datums (1858-11-17) |
| `SECS_PER_DAY` / `MILLIS_PER_DAY` | `86_400` / `86_400_000` | Ganzzahlige Tagesskalen (`SECS_PER_DAY_F`, `MILLIS_PER_DAY_F` für `Float64`) |

### Konvertierungsoberfläche {#conversion-surface}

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

Die Algorithmen stammen von Richards (*Mapping Time*, 1998). Der Pfad für die
Tagesnummer ist reine Ganzzahlarithmetik; lediglich der Tageszeit-Bruchteil
verwendet `Float64` — die 53-Bit-Mantisse von `Float64` trägt
Millisekundenauflösung verlustfrei für ±80 Millionen Jahre um 1970.

---

## Bekannte Einschränkungen {#open-defects}

`Duration` ist vorzeichenbehaftet: `Duration.nanos(-1).as_nanos()` und
`Duration.from_nanos(-1).as_nanos()` liefern beide `-1`, und
`duration_parse.parse(&Text.from("-15m"))` akzeptiert eine negative Spanne.
`duration_since` meldet jenseits des `Int64`-Nanosekundenbereichs `Overflow`,
statt das Ergebnis zu überlaufen (`wrapping`). Verbleibende Einschränkungen sind
nachfolgend aufgeführt.

| Modul | Aktuelle Einschränkung | Hinweise |
|---|---|---|
| `cron.vr` | Keine Unterstützung für Vixie-Cron-Erweiterungen (`@hourly`/`W`/`L`/`#n`). | Es werden ausschließlich standardmäßige 5-Feld-POSIX-Crontab-Ausdrücke geparst. |

## Siehe auch {#see-also}

- **[async → Timer](/de/docs/stdlib/async#timers)** — `sleep`, `timeout`, `Interval`.
- **[intrinsics](/de/docs/stdlib/intrinsics)** — `monotonic_nanos`, `rdtsc`, `rdtscp`.
- **[sys](/de/docs/stdlib/sys)** — plattformspezifische `clock_gettime`- / libSystem-Äquivalente.
- **[`stdlib/database`](/de/docs/stdlib/database)** — natives SQLite verwendet `julian` für `julianday(...)`- / `date(...)`-Zeitstempel.