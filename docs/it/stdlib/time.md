---
sidebar_position: 2
title: Tempo
description: "Duration, Instant, SystemTime, RFC 3339, cron, parsing delle durate e Giorno Giuliano — tempo monotonico e orologio di sistema."
status: partial
status_detail: "I test di conformità dell'interprete passano per duration_parse, system_time, rfc3339, interval e cron (stable); duration, julian, stopwatch, instant e mod dispongono di copertura parziale misurata sotto l'interprete, mentre la parità nativa AOT è tracciata separatamente."
locale: "it"
canonicalId: "stdlib/time"
canonicalSha256: "b84d28f39ea73dae"
slug: "/it/docs/stdlib/time"
---

# `core.time` — Durate, istanti, calendari {#core-time-durations-instants-calendars}

Tempo monotonico (`Instant`), tempo dell'orologio di sistema (`SystemTime`),
durate con segno al nanosecondo (`Duration`), timestamp RFC 3339,
pianificazione crontab POSIX, parsing di durate leggibili e conversioni
in Giorno Giuliano.
`core.time` si trova nell'**Anello 2 (`data`)**; i timer periodici (`Interval` e
`AsyncInterval`) risiedono in [`core.async.interval`](/it/docs/stdlib/async#timers)
(Anello 3) poiché `AsyncInterval` implementa `Stream`.

| File | Contenuto |
|---|---|
| `duration.vr` | `Duration` — intervallo temporale con segno al nanosecondo + costruttori postfissi su `Int` |
| `duration_parse.vr` | Parser di stringhe di durata leggibili (`"1h30m"`, `"500ms"`, ISO 8601 `"PT…"`) |
| `instant.vr` | `Instant` — punto monotonico nel tempo |
| `stopwatch.vr` | `Stopwatch` — cronometro monotonico sospendibile (`start`, `stop`, `lap`, `elapsed`, `restart`) |
| `system_time.vr` | `SystemTime`, `SystemTimeError`, helper per l'epoca Unix (`now_unix_*`, `epoch_seconds`) |
| `rfc3339.vr` | Parser e formattatore di timestamp RFC 3339 |
| `cron.vr` | Parser crontab POSIX a 5 campi e pianificatore della prossima attivazione |
| `julian.vr` | Conversioni Giorno Giuliano ↔ Unix / Gregoriano (Richards 1998) |
| `mod.vr` | Spazio dei nomi `Time` + riesportazioni |

## Avvio rapido {#quick-start}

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

### Scegliere un tipo temporale {#choosing-a-time-type}

| Esigenza | Usa | Garanzia dell'orologio |
|---|---|---|
| Intervallo di tempo, timeout o delta aritmetico | `Duration` (`core.time`) | Nanosecondi con segno (`Int`); analizza stringhe leggibili con `core.time.duration_parse.parse` |
| Misurare latenze trascorse o scadenze | `Instant` / `Stopwatch` | Monotonico — non salta mai indietro su variazioni NTP/DST |
| Timestamp di orologio di sistema per log o archiviazione | `SystemTime` / `core.time.rfc3339` | UTC civile / epoca Unix; può aggiustarsi alla sincronizzazione dell'orologio |
| Pianificazione di calendario ricorrente (`0 9 * * 1-5`) | `CronExpr` (`core.time.cron`) | Calcolo puro UTC della prossima attivazione crontab POSIX a 5 campi |
| Date storiche / `julianday` di SQLite | `core.time.julian` | Gregoriano prolettico ↔ Giorno Giuliano / Giorno Giuliano Modificato |
| Stream periodico asincrono di tick | [`core.async.interval`](/it/docs/stdlib/async#timers) | Implementa `Stream` sugli esecutori asincroni di Ring 3 |

## Stato dei moduli {#module-status}

Ogni modulo `core.time.*` reca uno stato di conformità esplicito — lo stesso
contratto di [`core.base`](./base.md#module-status) e
[`core.collections`](./collections.md#module-status). La riga di stato è la
tabella di verità sull'API pubblica del modulo esercitata da
`core-tests/time/<module>/` sia al Livello 0 (interprete) sia al Livello 1
(AOT). La discordanza tra livelli costituisce di per sé un fallimento del test.

| Stato | Significato |
|---|---|
| **complete** | Tutto ciò che richiede **stable**, più la soglia di copertura fissata dall'inventario di conformità per il livello massimo: leggi algebriche fissate da test basati su proprietà, integrazione trasversale nella stdlib verificata e rilievi di audit integrati o instradati. Un modulo **stable** passa a **complete** quando questi requisiti sono soddisfatti — i due termini non sono sinonimi. |
| **stable** | Ogni metodo pubblico sottoposto a test di conformità sotto interprete + AOT; leggi algebriche fissate. |
| **partial** | Sottoinsieme stabile; la parte restante è bloccata da difetti a monte, documentati per ciascun modulo. |
| **regression-only** | I test sono bloccati da difetti a livello di linguaggio (rimappatura degli ID di funzione su chiamate helper tra moduli, risoluzione di `monotonic_nanos` guidata dall'archivio, …). |
| **undocumented** | Istantanea dal sorgente; nessun vincolo di conformità a runtime al momento. |
| **unverified** | La suite di conformità non è stata eseguita su questo modulo, quindi nulla nella sua riga rappresenta una misurazione. Distinto da **undocumented**: il modulo È instradato in `core-tests/`, ma non è stato registrato alcun risultato dopo il controllo di vitalità che ha iniziato a richiederlo. |

| Modulo | Stato | Suite di conformità |
|---|---|---|
| `duration.vr` | **partial** | [core-tests/time/duration](https://github.com/verum-lang/verum/tree/main/core-tests/time/duration) — i costruttori/accessori basati su record, la scomposizione con segno, l'output `Debug` negativo e la guardia di moltiplicazione `Int.MIN × -1` dispongono di copertura di regressione. L'ordinamento di record e `d / Int` nella pipeline di test restano limitazioni fissate. È in attesa una più ampia rivalidazione nativa. |
| `duration_parse.vr` | **stable** | [core-tests/time/duration_parse](https://github.com/verum-lang/verum/tree/main/core-tests/time/duration_parse) — supera i test sotto l'interprete e copre il parsing di durate leggibili e ISO 8601 insieme ai percorsi di errore strutturati; resta tracciata una più ampia validazione della parità AOT. |
| `instant.vr` | **partial** | [core-tests/time/instant](https://github.com/verum-lang/verum/tree/main/core-tests/time/instant) — `Instant.now` e `Time.monotonic` usano `core.intrinsics.runtime.time.monotonic_nanos`. L'aritmetica con segno, i controlli del tempo trascorso e i cicli di andata e ritorno su record superano i test sotto l'interprete; i casi limite di saturazione e l'ordinamento dei record restano tracciati separatamente. |
| `stopwatch.vr` | **partial** | [core-tests/time/stopwatch](https://github.com/verum-lang/verum/tree/main/core-tests/time/stopwatch) — `Stopwatch` multipiattaforma basato su `monotonic_nanos` e `Duration`, che copre `new`, `started`, `stopped`, `start`, `stop`, `reset`, `restart`, `elapsed`, `lap` e `is_running`. |
| `system_time.vr` | **stable** | [core-tests/time/system_time](https://github.com/verum-lang/verum/tree/main/core-tests/time/system_time) — `checked_add`/`checked_sub` con segno normalizzati per riporto che preservano `nanos ∈ [0, 1e9)`, semantica della linea temporale con segno in cui `Maybe.None` segnala overflow di `Int64` mentre i timestamp pre-epoca restano validi (coerentemente con `from_timestamp(-100)`), e ingressi negativi normalizzati per difetto in `from_timestamp_millis`. L'ordinamento dei record resta una limitazione nota. |
| `rfc3339.vr` | **stable** | [core-tests/time/rfc3339](https://github.com/verum-lang/verum/tree/main/core-tests/time/rfc3339) — la copertura sotto interprete include la formattazione UTC e con offset, la suddivisione euclidea dei giorni precedenti al 1970 e il parsing di andata e ritorno. |
| `cron.vr` | **stable** | [core-tests/time/cron](https://github.com/verum-lang/verum/tree/main/core-tests/time/cron) — la copertura sotto interprete include la semantica per difetto di `decompose` e l'allineamento ai minuti per istanti precedenti all'epoca. |
| `julian.vr` | **partial** | [core-tests/time/julian](https://github.com/verum-lang/verum/tree/main/core-tests/time/julian) — le conversioni di calendario pure `Int`/`Float` superano i test sotto l'interprete e coprono quasi tutti i casi sotto AOT. |
| `mod.vr` | **partial** | [core-tests/time/mod](https://github.com/verum-lang/verum/tree/main/core-tests/time/mod) — controlli mirati sotto interprete coprono durate di sleep negative, cicli costruttore/accessore su orologio dal vivo e delimitazione monotonic/`Instant`; i casi limite di formattazione restano tracciati separatamente. |

La copertura tramite interprete e la copertura nativa sono separate. Gli audit
per modulo registrano le verifiche native in sospeso, inclusi i percorsi
byte-slice e di smistamento dei metodi. Un risultato `stable` sotto interprete
non stabilisce la parità AOT; la promozione a `complete` richiede la copertura
definita nella [convenzione sullo stato](./status-convention.md).

La tabella di stato costituisce la verità a runtime, non l'annotazione
`lifecycle` del file: `lifecycle: Lifecycle.Definition` in `@arch_module(...)` è
la dichiarazione di ciclo di vita del modulo sorgente, mentre la tabella sopra
registra ciò che il runtime offre attualmente. Quando le due divergono, la
tabella è la fonte di verità per i chiamanti.

---

## `Duration` {#duration}

Intervallo temporale con risoluzione al nanosecondo.

### Costruzione {#construction}

```verum
Duration.new(secs: Int, nanos: Int) -> Duration
```

| Costruttore | Alias breve | Significato |
|---|---|---|
| `Duration.zero()` | — | Durata nulla (`0 ns`) |
| `Duration.max_value()` | — | Massima durata con segno rappresentabile (`Int.max_value()` ns) |
| `Duration.from_nanos(n)` | `Duration.nanos(n)` | `n` nanosecondi (con segno) |
| `Duration.from_micros(n)` | `Duration.micros(n)` | `n` microsecondi (con segno) |
| `Duration.from_millis(n)` | `Duration.millis(n)` | `n` millisecondi (con segno) |
| `Duration.from_secs(n)` | `Duration.secs(n)` | `n` secondi (con segno) |
| `Duration.from_minutes(n)` | `Duration.mins(n)` | `n` minuti (con segno) |
| `Duration.from_hours(n)` | `Duration.hours(n)` | `n` ore (con segno) |
| `Duration.from_days(n)` | — | `n` giorni da 24 ore (con segno) |
| `Duration.from_weeks(n)` | — | `n` settimane da 7 giorni (con segno) |
| `Duration.from_secs_f64(f)` | — | Secondi frazionari troncati verso lo zero in nanosecondi |

`Duration` ha **segno** e ogni costruttore preserva il segno:
`Duration.from_nanos(-1).as_nanos()` vale `-1`, non zero. La sottrazione
mantiene un risultato negativo anziché troncarlo — ricorri a `saturating_sub`
quando desideri il troncamento a zero. È questo che consente a
`duration_parse.parse(&Text.from("-15m"))` di significare quindici minuti
indietro, ed è coerente con Go, Java e C++ anziché con Rust.

`Duration.zero()` e `Duration.max_value()` sono metodi statici (non esistono
costanti associate `Duration.ZERO` o `Duration.MAX`). I costruttori brevi
(`Duration.nanos`, `.micros`, `.millis`, `.secs`, `.mins`, `.hours`) delegano
direttamente alla stessa rappresentazione delle corrispondenti forme `from_*`.

### Zucchero sintattico sui letterali (su qualsiasi intero) {#literal-sugar-on-any-integer}

```verum
5.nanos()       5.micros()      5.millis()
5.secs()        5.mins()        5.hours()
// La famiglia si ferma di proposito a `hours`: rispecchia esattamente i
// costruttori brevi di `Duration`, senza sinonimi. Per intervalli più lunghi
// nomina il costruttore — `Duration.from_days(5)`, `Duration.from_weeks(2)`.
```

### Ispezione {#inspection}

```verum
d.as_nanos() -> Int        d.as_micros() -> Int
d.as_millis() -> Int       d.as_secs() -> Int
d.as_minutes() -> Int      d.as_hours() -> Int
d.as_days() -> Int         d.as_weeks() -> Int
d.as_secs_f64() -> Float
d.subsec_nanos() -> Int    d.subsec_micros() -> Int    d.subsec_millis() -> Int
d.is_zero() -> Bool
```

### Aritmetica {#arithmetic}

```verum
d + d2        d - d2        d * n         d / n
d.checked_add(d2) / checked_sub / checked_mul / checked_div -> Maybe<Duration>
d.saturating_add(d2) / saturating_sub / saturating_mul
// Il ridimensionamento avviene per `Int`. Non esiste alcuna moltiplicazione per
// fattore float né `saturating_div`: la divisione può fallire solo con un
// divisore zero, che `checked_div` segnala già.
```

Implementa `PartialEq`, `Eq`, `PartialOrd`, `Ord`, `Default`, `Clone`, `Copy`, `Hash`, `Debug` e `Display` (ed espone `public nanos: Int` oltre alle costanti di scala delle unità `NANOS_PER_MICRO`, `NANOS_PER_MILLI`, `NANOS_PER_SEC`, `NANOS_PER_MIN`, `NANOS_PER_HOUR`, `MILLIS_PER_SEC`, `MICROS_PER_SEC`).
Tutti i costruttori puri di `Duration`, i metodi di accesso alle unità,
`is_zero()` e i metodi aritmetici `checked_*` / `saturating_*` sono
dichiarati `pure fn`, quindi si compongono direttamente all'interno di
combinatori sincroni come `Maybe.and_then` senza generare un errore di
vincolo `excludes {Async}`.

---

## `Instant` — tempo monotonico {#instant-monotonic-time}

Avanza sempre. Non è influenzato da aggiustamenti dell'orologio di sistema
(NTP, ora legale, modifiche manuali dell'ora). Da usare per misurare il tempo
trascorso.

```verum
Instant.now() -> Instant

i.elapsed() -> Duration                 // da questo istante
i.duration_since(earlier) -> Maybe<Duration>   // None se i < earlier
i.saturating_duration_since(earlier) -> Duration  // zero se i < earlier

i.checked_add(duration) -> Maybe<Instant>
i.checked_sub(duration) -> Maybe<Instant>
Instant.from_nanos(nanos) -> Instant     i.as_nanos() -> Int
i + duration        i - duration        i - other -> Duration
i < other    i == other                   // confronto
```

`Instant` implementa `PartialEq`, `Eq`, `PartialOrd`, `Ord`, `Clone`, `Copy`,
`Hash`, `Debug` e `Display` (oltre a `Sub<Instant, Output = Duration>`).

Importa `core.base.protocols.Ord` per confrontare due istanti con `cmp`. Per
`early = Instant.from_nanos(17)` e `late = Instant.from_nanos(43)`,
`early.cmp(&late)` restituisce `Ordering.Less`. Scambiando gli argomenti si
ottiene `Ordering.Greater`. Confrontando un istante con sé stesso si ottiene
`Ordering.Equal`.

### Misurazione tipica {#typical-measurement}

```verum
let start = Instant.now();
do_work();
let elapsed = start.elapsed();
print(f"took {elapsed.as_millis()} ms");
```

---

## `Stopwatch` — misurazione monotonica sospendibile {#stopwatch}

Cronometro monotonico multipiattaforma che segue lo stesso schema a singola
dichiarazione di `Instant` e `Duration`. Le letture dell'orologio delegano a
`core.intrinsics.runtime.time.monotonic_nanos` e gli intervalli trascorsi
restituiscono valori `Duration` canonici. Implementa `Clone` e `Copy`.

```verum
mount core.time.{Stopwatch, Duration};

Stopwatch.new() -> Stopwatch        // creato in esecuzione
Stopwatch.started() -> Stopwatch    // alias esplicito di new()
Stopwatch.stopped() -> Stopwatch    // creato in pausa a 0 ns

sw.start()                          // riprende (nessuna operazione se già in esecuzione)
sw.stop()                           // mette in pausa, conservando il tempo trascorso accumulato
sw.reset()                          // azzera il tempo trascorso e ferma
sw.restart()                        // azzera il tempo trascorso e avvia immediatamente
sw.elapsed() -> Duration            // durata totale accumulata + esecuzione corrente
sw.lap() -> Duration                // restituisce il tempo trascorso e azzera il contatore (mantiene lo stato di esecuzione)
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

## `SystemTime` — tempo dell'orologio di sistema {#systemtime-wall-clock-time}

Legato al tempo reale. Soggetto ad aggiustamenti (NTP, ora legale, secondi
intercalari).

```verum
SystemTime.now() -> SystemTime
SystemTime.UNIX_EPOCH() -> SystemTime    // 1970-01-01T00:00:00Z (funzione statica)
SystemTime.from_timestamp(secs: Int) -> SystemTime
SystemTime.from_timestamp_millis(ms: Int) -> SystemTime

t.duration_since(&earlier) -> Result<Duration, SystemTimeError>
t.duration_since_epoch() -> Duration
t.elapsed() -> Result<Duration, SystemTimeError>
t.timestamp() -> Int                     // secondi Unix interi
t.timestamp_millis() -> Int              // millisecondi Unix
t.timestamp_nanos() -> Int               // nanosecondi Unix
t.checked_add(duration) -> Maybe<SystemTime>
t.checked_sub(duration) -> Maybe<SystemTime>
t + duration        t - duration
t < other    t == other

type SystemTimeError is
    | WentBackwards(Duration)      // `earlier` è successivo a `self`
    | Overflow;                    // l'intervallo non rientra in Int64 nanosecondi

err.duration() -> Duration         // l'intervallo all'indietro; zero per `Overflow`
```

`core.time.system_time` esporta inoltre funzioni libere di comodo per i timestamp Unix dell'orologio di sistema: `now_unix_ns()`, `now_unix_us()`, `now_unix_ms()`, `now_unix_s()` e `epoch_seconds()` (alias per `now_unix_s()`).

### Helper per l'epoca Unix {#unix-epoch-helper}

```verum
let now = SystemTime.now();
let unix_ms = now.duration_since(&SystemTime.UNIX_EPOCH())
    .unwrap_or(Duration.zero())
    .as_millis();
```

### Quando usare quale {#when-to-use-which}

| Esigenza | Usa |
|---|---|
| Misurare il tempo trascorso | `Instant` |
| Mettere in pausa / riprendere / misurare giri (lap) | `Stopwatch` |
| Pianificare lavoro futuro | `Instant.now() + duration` |
| Timestamp per log, visualizzazione utente | `SystemTime` |
| Confronto con `mtime` del filesystem | `SystemTime` |
| Salvataggio come record persistente | `SystemTime` (converti in epoca UNIX) |

---

## Sospensione {#sleep}

```verum
Time.sleep(duration)                            // bloccante
Time.sleep_ms(ms)                               Time.sleep_secs(secs)

sleep(duration).await                            // asincrono (da core.async)
sleep_until(instant).await
```

---

## Intervalli periodici (`core.async.interval`) {#repeating-intervals-core-async-interval}

`Interval` (`tick() -> Int` bloccante) e `AsyncInterval` (`Stream` con `Item = ()`) risiedono in **`core.async.interval`** (Anello 3), non in `core.time`, poiché `AsyncInterval` dipende da `core.async.poll` e `core.async.stream`.

```verum
mount core.async.interval.{Interval, AsyncInterval, interval, interval_ms};
```

Consulta **[`core.async` → Timer e intervalli](/it/docs/stdlib/async#timers)** per il riferimento completo dell'API e la tabella comparativa tra `core.async.interval.Interval`, `core.async.interval.AsyncInterval`, `core.async.timer.TimerInterval` e `core.async.stream.StreamInterval`.

---

## Spazio dei nomi `Time` {#time-namespace}

Metodi statici di comodo. Il tempo dell'orologio di sistema è deliberatamente
assente qui: è una capability, accessibile tramite il contesto `Clock`, non una
funzione statica che chiunque possa invocare. Per un punto monotonico usa
`Instant.now()`.

```verum
Time.now() -> Duration                  // monotonico, dall'epoca
Time.monotonic() -> Int                 // nanosecondi grezzi
Time.sleep(duration)
Time.sleep_ms(ms)                       Time.sleep_secs(secs)
```

---

## Intrinsic a basso livello {#low-level-intrinsics}

Questi intrinsic `@requires_runtime` risiedono in `core.intrinsics.runtime.time`
(non riesportati da `core.time`) e sostengono le API di livello più alto
`Instant`, `SystemTime`, `Stopwatch` e `Time`:

```verum
mount core.intrinsics.runtime.time.{
    monotonic_nanos,
    realtime_nanos,
    realtime_secs,
    sleep_ms,
    sleep_ns,
};

// monotonic_nanos() -> UInt64           // CLOCK_MONOTONIC / equivalente
// realtime_nanos() -> UInt64            // CLOCK_REALTIME / equivalente
// realtime_secs() -> Int64
// sleep_ms(ms: UInt64) / sleep_ns(ns: UInt64)
```

---

## Timestamp per i log {#timestamps-for-logs}

Idioma comune — registra il tempo assoluto e il tempo monotonico trascorso:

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

## `rfc3339` — timestamp ISO 8601 {#rfc3339-iso-8601-timestamps}

```verum
mount core.time.rfc3339.{Rfc3339Time, parse, format_utc, format_with_offset};

// Parsing.
let t = parse(&Text.from("2026-04-22T14:30:00.123Z")).unwrap();
assert_eq(t.unix_seconds, 1_776_868_200);
assert_eq(t.nanos, 123_000_000);
assert_eq(t.offset_minutes, 0);

// Formattazione.
let s = format_utc(t.unix_seconds, t.nanos);
let tz = format_with_offset(t.unix_seconds, 0, 180);  // +03:00
```

Grammatica RFC 3339 completa con aritmetica delle date civile-da-giorni di
Howard Hinnant (nessuna dipendenza da intrinsic matematici esterni). Separatori
`T` / `Z` senza distinzione tra maiuscole e minuscole, tolleranza per lo spazio
al posto di `T`, frazioni con precisione al nanosecondo (riempite/troncate a 9
cifre), offset conservato in fase di parsing e applicato per spostare
`unix_seconds` nel vero UTC. `core.time.rfc3339` esporta inoltre `format_utc_with_nanos`,
`format_iso8601_basic`, `now_utc`, `add_seconds` e `diff_seconds`.
`Rfc3339Time` deriva `Eq`, `Clone` e `Debug`, e `Rfc3339Error`
(`Malformed(Text) | InvalidField(Text) | OutOfRange(Text)`) implementa
`Display`, `Debug`, `PartialEq` ed `Eq`. I secondi intercalari `:60` precedenti al 2012 sono
accettati in fase di parsing e compressi a `:59` nell'output in secondi Unix.

## `cron` — valutatore di espressioni crontab {#cron-crontab-expression-evaluator}

```verum
mount core.time.cron.{CronExpr, CronError};

let c = CronExpr.parse(&Text.from("*/5 8-18 * * MON-FRI"))?;
let next_unix = c.next_after_unix(now_unix)?;
```

Le pianificazioni malformate restituiscono `CronError` (`WrongFieldCount(Int) | InvalidField(Text) | ValueOutOfRange(Text)`, che implementa `Display`, `Debug`, `PartialEq` ed `Eq`).

Analizza la crontab POSIX a 5 campi:

```
┌─── minuto (0-59)
│ ┌── ora (0-23)
│ │ ┌─ giorno del mese (1-31)
│ │ │ ┌ mese (1-12; JAN-DEC)
│ │ │ │ ┌ giorno della settimana (0-6; SUN-SAT)
│ │ │ │ │
* * * * *
```

Ogni forma sintattica (`*`, letterale, `a-b`, `a-b/s`, `*/s`, `a,b,c`), gli
alias `JAN..DEC` / `SUN..SAT` senza distinzione tra maiuscole e minuscole e la
semantica OR in stile vixie-cron quando sia DOM sia DOW sono vincolati
esplicitamente (il comportamento predefinito di cron fin dalla riscrittura di
Paul Vixie del 1987).

`next_after_unix` utilizza la pianificazione a salti sul campo più grossolano
per ridurre la scansione nel caso peggiore da minuto per minuto a mese per mese
quando si è lontani da una corrispondenza. Un tetto di ricerca di 8 anni protegge
da specifiche patologiche che non ammettono alcuna attivazione.

---

## `duration_parse` — stringhe di durata leggibili {#durationparse-human-readable-duration-strings}

```verum
mount core.time.duration_parse;

let d: Duration = duration_parse.parse(&Text.from("1h30m"))?;       // 1 h + 30 min
let t: Duration = duration_parse.parse(&Text.from("500ms"))?;       // 500 ms
let f: Duration = duration_parse.parse(&Text.from("1.5s"))?;        // 1.5 s
let n: Duration = duration_parse.parse(&Text.from("-15m"))?;        // intervallo negativo
let i: Duration = duration_parse.parse(&Text.from("PT1H30M"))?;     // ISO 8601
```

Due grammatiche riconosciute:

| Forma | Esempio | Note |
|------|---------|-------|
| Compatta in stile Go | `1h30m`, `500ms`, `2h 30m` | spazi bianchi tollerati; valori frazionari ammessi |
| Durata ISO 8601 | `PT1H30M`, `P1D`, `PT0.5S` | file di configurazione cross-linguaggio |

### Unità supportate {#supported-units}

| Unità | Suffisso | Esempio |
|------|--------|---------|
| nanosecondi | `ns` | `100ns` |
| microsecondi | `us` / `µs` | `250us` |
| millisecondi | `ms` | `500ms` |
| secondi | `s` | `30s` |
| minuti | `m` | `5m` |
| ore | `h` | `2h` |
| giorni | `d` | `7d` |
| settimane | `w` | `1w` |

Usato nei file di configurazione (`timeout = "30s"`), nei flag CLI
(`--interval 5m`) e nelle API di pianificazione. Gli input più lunghi di `MAX_DURATION_INPUT_BYTES` (`256`)
vengono rifiutati prima del parsing. `DurationParseError`
(`Empty | Malformed(Text) | UnknownUnit(Text) | Overflow | InputTooLong { public limit_bytes: Int }`)
implementa `Display`, `Debug`, `PartialEq` ed `Eq`; gli errori di battitura
emergono come `DurationParseError.UnknownUnit` invece di ripiegare
silenziosamente su un valore predefinito.

## `julian` — Giorno Giuliano ↔ Unix / Gregoriano {#julian-julian-day-unix-gregorian}

```verum
mount core.time.julian;
```

Il Giorno Giuliano (JD) è il conteggio continuo dei giorni a partire dal
mezzogiorno UTC del 4713-01-01 a.C. (calendario giuliano prolettico).
`julianday(...)` / `strftime('%J', ...)` di SQLite memorizzano i timestamp in
questa forma; la utilizzano anche l'astronomia e i calcoli delle effemeridi.

### Costanti d'epoca {#epoch-constants}

| Costante | Valore | Riferimento |
|----------|-------|-----------|
| `JD_UNIX_EPOCH` | 2440587.5 | 1970-01-01 00:00 UTC |
| `JD_J2000` | 2451545.0 | 2000-01-01 12:00 UTC |
| `JD_MJD_EPOCH` | 2400000.5 | Base del Giorno Giuliano Modificato (1858-11-17) |
| `SECS_PER_DAY` / `MILLIS_PER_DAY` | `86_400` / `86_400_000` | Scale giornaliere intere (`SECS_PER_DAY_F`, `MILLIS_PER_DAY_F` per `Float64`) |

### Superficie di conversione {#conversion-surface}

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

Gli algoritmi sono quelli di Richards (*Mapping Time*, 1998). Il percorso del
numero di giorno è in aritmetica intera; soltanto la frazione dell'ora del giorno
usa `Float64` — la mantissa a 53 bit di `Float64` trasporta la risoluzione al
millisecondo senza perdite per ±80 milioni di anni attorno al 1970.

---

## Limitazioni note {#open-defects}

`Duration` ha segno: `Duration.nanos(-1).as_nanos()` e
`Duration.from_nanos(-1).as_nanos()` restituiscono entrambi `-1`, e
`duration_parse.parse(&Text.from("-15m"))` accetta un intervallo negativo.
`duration_since` segnala `Overflow` oltre l'intervallo di nanosecondi di
`Int64` anziché far ripartire il risultato da capo. Le limitazioni rimanenti sono
elencate di seguito.

| Modulo | Limitazione attuale | Note |
|---|---|---|
| `cron.vr` | Nessun supporto per le estensioni vixie-cron (`@hourly`/`W`/`L`/`#n`). | Vengono analizzate solo espressioni crontab POSIX standard a 5 campi. |

## Vedi anche {#see-also}

- **[async → timer](/it/docs/stdlib/async#timers)** — `sleep`, `timeout`, `Interval`.
- **[intrinsics](/it/docs/stdlib/intrinsics)** — `monotonic_nanos`, `rdtsc`, `rdtscp`.
- **[sys](/it/docs/stdlib/sys)** — equivalenti di piattaforma `clock_gettime` / libSystem.
- **[`stdlib/database`](/it/docs/stdlib/database)** — SQLite nativo utilizza `julian` per i timestamp `julianday(...)` / `date(...)`.
