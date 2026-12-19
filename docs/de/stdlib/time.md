---
sidebar_position: 2
title: time
description: "Duration, Instant, SystemTime, Interval — monotone Zeit und Echtzeit."
status: partial
locale: "de"
canonicalId: "stdlib/time"
canonicalSha256: "68a27c2fe22d9018"
slug: "/de/docs/stdlib/time"
---

# `core.time` — Zeitspannen, Zeitpunkte, Timer {#core-time-durations-instants-timers}

Monotone Zeit (`Instant`), Echtzeit (`SystemTime`), Zeitspannen (`Duration`)
und Intervall-Streams.

| Datei | Inhalt |
|---|---|
| `duration.vr` | `Duration` — Zeitspanne |
| `duration_parse.vr` | Parser für menschenlesbare Zeitspannen-Zeichenketten (`"1h30m"`, `"500ms"`, ISO 8601 `"PT…"`) |
| `instant.vr` | `Instant` — monotoner Zeitpunkt |
| `system_time.vr` | `SystemTime`, `SystemTimeError` |
| `interval.vr` | `Interval`, `AsyncInterval` — Tick-Streams |
| `rfc3339.vr` | RFC-3339-Zeitstempel-Parser und -Formatierer |
| `cron.vr` | POSIX-5-Feld-Crontab-Parser und Next-Fire-Scheduler |
| `julian.vr` | Umrechnungen Julianisches Datum ↔ Unix / Gregorianisch (Richards 1998) |
| `mod.vr` | Namensraum `Time` + Re-Exporte |

## Modulstatus {#module-status}

Jedes `core.time.*`-Modul trägt einen expliziten Konformitätsstatus — derselbe
Vertrag wie bei [`core.base`](./base.md#module-status) und
[`core.collections`](./collections.md#module-status). Die Statuszeile ist die
Wahrheitstabelle über die öffentliche API des Moduls, getestet durch
`core-tests/time/<module>/` sowohl unter Stufe 0 (Interpreter) als auch
Stufe 2 (AOT). Abweichungen zwischen den Stufen gelten selbst als Testfehler.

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
| `duration_parse.vr` | **stable** | [core-tests/time/duration_parse](https://github.com/verum-lang/verum/tree/main/core-tests/time/duration_parse) — grün im Interpreter; AOT besteht den Großteil der Suite (ein kleiner Rest verbleibt; die Unit-Teilsuite läuft wiederholbar zu 34/34 durch — verbleibende Fehlschläge stammen vom Layer-4-Compile-Crash-Flake, nicht von Wertdefekten; das historische Fehlerpfad-Paar ist über vier gestapelte Korrekturen bis hin zum textfreien Plausibilitätsvertrag GESCHLOSSEN). |
| `instant.vr` | **unverified** | [core-tests/time/instant](https://github.com/verum-lang/verum/tree/main/core-tests/time/instant) — `Instant.now` und `Time.monotonic` nutzen `core.intrinsics.runtime.time.monotonic_nanos`. Vorzeichenbehaftete Arithmetik und Record-Roundtrips verfügen über gezielte Kontrollen; das Sortieren von Records bleibt eingeschränkt. Die Uhr ist prozessrelativ, daher müssen Subtraktionskontrollen abseits von Null starten. |
| `system_time.vr`    | **stable** | [core-tests/time/system_time](https://github.com/verum-lang/verum/tree/main/core-tests/time/system_time) — Interpreter 55/56 (1 rot = Sortier-Pin). Übertragsnormalisiertes vorzeichenbehaftetes `checked_add`/`checked_sub` (die Invariante `nanos ∈ [0,1e9)` galt vor dem Fix für negative Zeitspannen nur zufällig); **vorzeichenbehaftete Zeitachsen-Semantik** — `Maybe.None` signalisiert ausschließlich Int64-Überlauf, Ergebnisse vor der Epoche sind gültig (konsistent mit `from_timestamp(-100)`); `from_timestamp_millis` normalisiert negative Eingaben per Abrundung (`floor`). Abgesichert in `regression_test.vr §B–§D`. |
| `interval.vr` | **stable** | [core-tests/time/interval](https://github.com/verum-lang/verum/tree/main/core-tests/time/interval) — die Interpreter-Abdeckung umfasst blockierende `tick()`-Integration und das Klemmen negativer Perioden. Live-Async-Polling erfordert separate Executor-Abdeckung. |
| `rfc3339.vr`        | **stable** | [core-tests/time/rfc3339](https://github.com/verum-lang/verum/tree/main/core-tests/time/rfc3339) — grün im Interpreter. **Formatierung vor 1970 korrigiert** (trunkierende → euklidische Tagesaufteilung; `format_utc(-1)` lieferte vor dem Fix `"1970-01-01T00:00:01Z"`) und Roundtrip abgesichert (`regression_test.vr §E`). Offset-Unit-Tests waren selbst fehlerhaft (2026er-Daten mit epochenverankerten Erwartungen) — korrigiert. |
| `cron.vr`           | **stable** | [core-tests/time/cron](https://github.com/verum-lang/verum/tree/main/core-tests/time/cron) — die vollständige Suite läuft im Interpreter durch, einschließlich der Floor-Semantik von `decompose` und der Minutenausrichtung für Zeitpunkte vor der Epoche. |
| `julian.vr`         | **partial** | [core-tests/time/julian](https://github.com/verum-lang/verum/tree/main/core-tests/time/julian) — grün im Interpreter und bis auf einen Fall auch unter AOT — das beste Modul der Familie, da es reine Int/Float-Mathematik ohne Byte-Slice-Durchlauf verwendet. |
| `mod.vr` | **unverified** | [core-tests/time/mod](https://github.com/verum-lang/verum/tree/main/core-tests/time/mod) — gezielte Interpreter-Kontrollen decken negative Sleep-Dauern, Live-Clock-Konstruktor/Accessor-Roundtrips, Monotonic/Instant-Eingrenzung sowie `Interval.tick()`-Blockierung, verpasste Perioden und Null-Perioden-Verhalten ab. |

Interpreter-Abdeckung und native Abdeckung sind getrennt. Die modulbezogenen
Audits dokumentieren ausstehende native Prüfungen einschließlich Byte-Slice-
und Method-Dispatch-Pfaden. Ein `stable`-Ergebnis im Interpreter begründet
keine AOT-Parität; ein Aufstieg nach `complete` erfordert die in der
[Statuskonvention](./status-convention.md) definierte Abdeckung.

Die Statustabelle ist die Laufzeitwahrheit, nicht die `lifecycle`-Annotation der
Datei: `lifecycle: Lifecycle.Theorem("v0.1")` ist der *Spezifikations*-Lebenszyklus
(was der Vertrag zusichert); die obige Tabelle ist der *Implementierungs*-Lebenszyklus
(was die Laufzeit aktuell liefert). Weichen beide voneinander ab, ist die Tabelle
für Aufrufer die maßgebliche Quelle.

---

## `Duration` {#duration}

Zeitspanne mit Nanosekunden-Auflösung.

### Konstruktion {#construction}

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

`Duration` ist **vorzeichenbehaftet**, und jeder Konstruktor erhält das
Vorzeichen: `Duration.from_nanos(-1).as_nanos()` ergibt `-1`, nicht Null.
Subtraktion behält ein negatives Ergebnis bei, statt es abzuschneiden — greifen
Sie zu `saturating_sub`, wenn Sie ein Klemmen auf Null wünschen. Dadurch
bedeutet `duration_parse.parse(&Text.from("-15m"))` fünfzehn Minuten rückwärts,
und dieses Verhalten entspricht Go, Java und C++ statt Rust.

Jeder Konstruktor besitzt einen kurzen Alias ohne das Präfix `from_` —
`Duration.nanos(n)`, `.micros(n)`, `.millis(n)`, `.secs(n)` — und beide
Schreibweisen bezeichnen dieselbe Funktion.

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

Implementiert `Eq`, `Ord`, `Clone`, `Copy`, `Hash`, `Debug`, `Display`.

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
i + duration        i - duration
i < other    i == other                   // Vergleich
```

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

## `SystemTime` — Echtzeit {#systemtime-wall-clock-time}

An die reale Weltzeit gebunden. Unterliegt Anpassungen (NTP, Sommerzeit,
Schaltsekunden).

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
    | WentBackwards(Duration)      // `earlier` liegt später als `self`
    | Overflow;                    // die Spanne passt nicht in Int64-Nanosekunden

err.duration() -> Duration         // die rückwärts gerichtete Spanne; Null bei `Overflow`
```

### Hilfsfunktion für die Unix-Epoche {#unix-epoch-helper}

```verum
let now = SystemTime.now();
let unix_ms = now.duration_since(&SystemTime.UNIX_EPOCH)
    .unwrap_or(Duration.ZERO)
    .as_millis();
```

### Wann welcher Typ zu verwenden ist {#when-to-use-which}

| Bedarf | Verwenden |
|---|---|
| Verstrichene Zeit messen | `Instant` |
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

## `Interval` — periodischer Timer {#interval-repeating-timer}

Zwei Typen, und den falschen zu wählen ist der häufigste Fehler: `Interval`
**blockiert den aufrufenden Thread**, `AsyncInterval` ist ein `Stream`.

```verum
Interval.new(period: Duration) -> Interval        // erster Tick nach einer Periode
Interval.immediate(period: Duration) -> Interval  // erster Tick feuert sofort

iv.tick() -> Int          // BLOCKIERT bis zum nächsten Tick; siehe unten
iv.period() -> Duration
iv.reset()                // nächster Tick eine volle Periode ab jetzt
```

`tick()` gibt zurück, **wie viele Perioden verstrichen sind**, normalerweise `1`.
Ein langsamer Aufrufer, der Ticks verpasst hat, erhält die Anzahl der
rückständigen Perioden, und der Zeitplan rückt über sie hinweg — so akkumuliert
das Intervall keinen Drift, und Sie entscheiden, was ein verpasster Tick
bedeutet:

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

Es gibt keinen Schalter `MissedTickBehavior`: Der Rückgabewert ist der Bericht,
und das Aufholen ist die festgelegte Strategie.

### `AsyncInterval` — die Stream-Variante {#asyncinterval-the-stream-form}

```verum
interval(period: Duration) -> AsyncInterval
interval_ms(ms: Int) -> AsyncInterval
AsyncInterval.new(period) -> AsyncInterval
aiv.reset()
```

Es implementiert `Stream` mit `Item = ()`, sodass es sich mit den
Stream-Kombinatoren verknüpfen lässt, statt von Hand getaktet zu werden:

```verum
interval(Duration.millis(100))
    .take(5)
    .for_each(|_| { print("tick"); })
    .await;
```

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

```verum
monotonic_nanos() -> UInt64              // CLOCK_MONOTONIC / Äquivalent
realtime_nanos() -> UInt64               // CLOCK_REALTIME / Äquivalent
realtime_secs() -> Int64
sleep_ms(ms)                             sleep_ns(ns)
```

Dies sind `@requires_runtime`-Intrinsics, die der höherstufigen API zugrunde
liegen.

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
von `unix_seconds` in echte UTC. Felder außerhalb des zulässigen Bereichs
werden als `Rfc3339Error.OutOfRange` typisiert. Schaltsekunden `:60` vor 2012
werden beim Parsen akzeptiert und in der Unix-Sekunden-Ausgabe auf `:59`
zusammengeführt.

## `cron` — Auswerter für Crontab-Ausdrücke {#cron-crontab-expression-evaluator}

```verum
mount core.time.cron.{CronExpr};

let c = CronExpr.parse(&Text.from("*/5 8-18 * * MON-FRI"))?;
let next_unix = c.next_after_unix(now_unix)?;
```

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
(`--interval 5m`) und Scheduler-APIs. Tippfehler erscheinen als
`DurationParseError.UnknownUnit`, statt stillschweigend einen Standardwert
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

## Offene Defekte {#open-defects}

`Duration` ist vorzeichenbehaftet: `Duration.nanos(-1).as_nanos()` und
`Duration.from_nanos(-1).as_nanos()` liefern beide `-1`, und
`duration_parse.parse(&Text.from("-15m"))` akzeptiert eine negative Spanne.
`duration_since` meldet jenseits des Int64-Nanosekundenbereichs `Overflow`,
statt das Ergebnis zu überlaufen (`wrapping`). Verbleibende Einschränkungen sind
nachfolgend aufgeführt.

| ID | Modul | Oberfläche | Lösungspfad |
|---|---|---|---|
| `cron §A` | `cron.vr` | Keine Unterstützung für Vixie-Cron-Erweiterungen (`@hourly`/`W`/`L`/`#n`). | Dokumentierte Funktionslücke; vorgesehene Form ist ein Konstruktor-Flag `extensions: bool`. |
| `rfc3339 §A/§B/§C` | `rfc3339.vr` | Absicherungen für leeren Bruchteil / Kürzung ab 10 Ziffern / Offset außerhalb des Bereichs fehlen. | Test-Pins für die drei Fälle plus eine Bereichsgrenzen-Prüfung. |
| `interval §A/§B` | `interval.vr` | Blockierendes `Interval.tick()` und Live-Poll-Tests für `AsyncInterval.poll_next` durch `@slow`-Marker + Executor-Harness blockiert. | In `vcs/specs/L2-standard/async/` absichern, sobald der Executor-Harness landet. |

## Siehe auch {#see-also}

- **[async → Timer](/de/docs/stdlib/async#timers)** — `sleep`, `timeout`, `Interval`.
- **[intrinsics](/de/docs/stdlib/intrinsics)** — `monotonic_nanos`, `rdtsc`, `rdtscp`.
- **[sys](/de/docs/stdlib/sys)** — plattformspezifische `clock_gettime`- / libSystem-Äquivalente.
- **[`stdlib/database`](/de/docs/stdlib/database)** — natives SQLite verwendet `julian` für `julianday(...)`- / `date(...)`-Zeitstempel.