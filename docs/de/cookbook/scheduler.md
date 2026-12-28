---
title: "Aufgabenplanung mit Intervallen und Cron"
description: "Periodische Timer (TimerInterval, Interval, AsyncInterval), Cron-Zeitpläne, Jitter und Deadline-Heaps."
locale: "de"
canonicalId: "cookbook/scheduler"
canonicalSha256: "4aee94645c31b278"
slug: "/de/docs/cookbook/scheduler"
---

# Aufgabenplanung mit Intervallen und Cron {#scheduling-work-with-intervals-and-cron}

Periodische Aufgaben — Heartbeats, Polling, Metrik-Flushes und kalenderartige
Zeitpläne — bauen auf drei Timer-Primitiven in `core.async` sowie
5-stelligen POSIX-Cron-Ausdrücken in `core.time.cron` auf:

| Primitiv | Modul | Tick-API | Einsatzbereich |
|---|---|---|---|
| `TimerInterval` | `core.async.timer` | `async fn tick(&mut self) -> Instant` | Asynchrone Schleifen und `select`-Zweige. |
| `Interval` | `core.async.interval` | `fn tick(&mut self) -> Int` (blockierend) | Dedizierte Threads oder blockierende Schleifen, die verpasste Perioden prüfen. |
| `AsyncInterval` | `core.async.interval` | `Stream<Item = ()>` (`interval(period)`) | Stream-Pipelines (`StreamExt`-Kombinatoren). |
| `CronExpr` | `core.time.cron` | `parse(&Text)` + `next_after_unix(Int)` | Wiederkehrende Zeitpläne nach Wanduhrzeit. |

## Schnellstart {#quick-start}

Parsen Sie einen 5-stelligen POSIX-Cron-Ausdruck mit `CronExpr.parse` und
berechnen Sie aufeinanderfolgende geplante Zeitstempel mit `next_after_unix`:

```verum
mount core.time.cron.{CronExpr};

fn main() {
    let expr = CronExpr.parse(&"*/5 * * * *").unwrap();
    let t0 = 1700000000;
    let next1 = expr.next_after_unix(t0).unwrap();
    let next2 = expr.next_after_unix(next1).unwrap();
    assert(next1 > t0);
    assert_eq(next2 - next1, 300);
    print(f"scheduler ok: next1={next1}, delta={next2 - next1}s");
}
```

### Einfache asynchrone Tick-Schleife {#basic-async-tick-loop}

Verwenden Sie `TimerInterval` (`core.async.timer`, ebenfalls re-exportiert von
`core.async`) für nicht-blockierende periodische Schleifen:

```verum
mount core.async.timer.TimerInterval;
mount core.context.standard.Logger;
mount core.time.Instant;

async fn heartbeat() using [Logger] {
    let mut ticker = TimerInterval.new(1.secs());
    loop {
        let _fired_at: Instant = ticker.tick().await;
        Logger.info("still alive");
    }
}
```

`TimerInterval.tick().await` liefert die `Instant`-Frist zurück, zu der der
Tick ausgelöst hat, und verschiebt die nächste Frist um `period`. Verwenden Sie
`TimerInterval.immediate(period)`, wenn der erste Tick sofort auslösen soll,
und `ticker.reset()`, um den Takt ab sofort neu zu starten.

### Umgang mit verpassten Ticks (blockierendes `Interval`) {#handling-missed-ticks-blocking-interval}

Wenn Sie einen dedizierten blockierenden Thread ausführen — oder genau wissen
müssen, wie viele Perioden vergangen sind, während die Schleife beschäftigt war
—, verwenden Sie das blockierende `Interval` aus `core.async.interval`. Dessen
`tick()` arbeitet synchron und gibt die Anzahl verstrichener Perioden (`Int`)
zurück: `1` bei pünktlicher Ausführung, oder größer als `1`, wenn der Aufrufer
in Rückstand geraten ist.

Es gibt keinen Setter `set_missed_tick_behavior`; der Aufrufer entscheidet
direkt, ob ein Rückstau übersprungen wird, jede verpasste Periode nachgeholt
wird oder der Takt mit `reset()` neu gestartet wird:

```verum
mount core.async.interval.Interval;

fn run_blocking_poller() {
    let mut ticker = Interval.new(100.millis());
    loop {
        let elapsed = ticker.tick();    // 1 wenn pünktlich, >1 bei Rückstand
        if elapsed > 1 {
            // Rückstau überspringen (einmal behandeln), `elapsed` Ticks in einer Schleife
            // für Event-Sourcing nachholen oder den Zeitplan ab sofort neu starten:
            ticker.reset();
        }
        poll_once();
    }
}
```

Für Stream-Kombinatoren liefert `core.async.interval.{interval, interval_ms}`
ein `AsyncInterval`, das `Stream<Item = ()>` implementiert.

### Mehrere Zeitpläne nebenläufig ausführen {#running-several-schedules-concurrently}

```verum
mount core.async.timer.TimerInterval;
mount core.context.standard.Logger;

async fn scheduler() using [Logger] {
    let mut fast = TimerInterval.new(500.millis());
    let mut slow = TimerInterval.new(10.secs());
    let mut hourly = TimerInterval.new(1.hours());

    loop {
        select {
            _ = fast.tick().await   => handle_fast().await,
            _ = slow.tick().await   => handle_slow().await,
            _ = hourly.tick().await => handle_hourly().await,
        }
    }
}
```

### Mit Stopp-Signal {#with-a-stop-signal}

```verum
mount core.async.timer.{TimerInterval, sleep};
mount core.base.memory.Shared;
mount core.context.standard.Logger;
mount core.sync.{AtomicBool, MemoryOrdering};

async fn run_until_stop(stop: Shared<AtomicBool>) using [Logger] {
    let mut ticker = TimerInterval.new(1.secs());
    while !stop.get().load(MemoryOrdering.Acquire) {
        select {
            _ = ticker.tick().await      => do_work().await,
            _ = sleep(50.millis()).await => continue,   // schnelle Prüfung des Flags
        }
    }
}
```

### Timer mit Jitter {#jittered-timers}

Thundering Herds (viele Clients, die gleichzeitig neu laden) überlasten
nachgelagerte Server. Fügen Sie zufälligen Jitter um das Basisintervall hinzu:

```verum
mount core.async.timer.sleep;
mount core.context.standard.{Logger, Random};

async fn reload_with_jitter() using [Logger, Random] {
    loop {
        // 30s ± 5s Jitter
        let delay_ms = 30_000 + Random.int_range(-5_000, 5_000);
        sleep(delay_ms.millis()).await;
        reload_config().await;
    }
}
```

### Cron-Zeitpläne {#cron-schedules}

`core.time.cron` (ebenfalls aus `core.time` re-exportiert) bietet einen
5-stelligen POSIX-Cron-Parser und -Auswerter (`CronExpr`, `CronError`). Die
Felder lauten `minute hour day-of-month month day-of-week` und unterstützen `*`,
Literale, `a-b`, `a-b/s`, `*/s`, kommagetrennte Listen,
groß-/kleinschreibungsunabhängiges `JAN..DEC` und `SUN..SAT` sowie die
Standard-Vixie-Cron-ODER-Semantik, wenn sowohl Tag des Monats als auch
Wochentag eingeschränkt sind.

```verum
mount core.async.future.Future;
mount core.async.timer.sleep;
mount core.context.standard.Clock;
mount core.time.{CronError, CronExpr, Duration};

/// Führt `task` bei jedem Auslösen eines 5-stelligen UTC-Cron-Ausdrucks aus.
async fn run_cron<F: Future<Output = ()>>(
    spec: &Text,
    task: fn() -> F,
) -> Result<(), CronError>
    using [Clock]
{
    let cron = CronExpr.parse(spec)?;
    loop {
        let now_unix = Clock.system_time().timestamp();
        let next_unix = cron.next_after_unix(now_unix)?;
        let wait_secs = next_unix - now_unix;
        if wait_secs > 0 {
            sleep(Duration.secs(wait_secs)).await;
        }
        task().await;
    }
}

// Beispiel: alle 5 Minuten während der Geschäftszeiten unter der Woche (UTC)
// run_cron(&"*/5 8-18 * * MON-FRI", || sync_metrics()).await?;
```

`next_after_unix` zerlegt Unix-Sekunden in UTC ohne Abfragen einer
Zeitzonendatenbank; verschieben Sie `after_unix` um Ihren lokalen UTC-Versatz,
wenn Ihr Zeitplan in Ortszeit definiert ist. `core.time` liefert außerdem
`Rfc3339Time` (`core.time.rfc3339`) zum Parsen und Formatieren von
ISO-8601-/RFC-3339-Zeitstempeln sowie `core.time.julian` für
julianische Kalenderarithmetik.

### Hochpräzises Scheduling {#high-precision-scheduling}

Für Fristen im Sub-Millisekundenbereich ist die Timer-Auflösung des
Betriebssystems zu grob. Verwenden Sie eine auf `Instant` basierende
Spin-Schleife in kurzen Bursts:

```verum
mount core.intrinsics.platform.spin_hint;
mount core.time.Instant;

fn spin_until(deadline: Instant) {
    while Instant.now() < deadline {
        spin_hint();
    }
}
```

Führen Sie eine Spin-Schleife niemals auf einem gemeinsam genutzten Worker des
asynchronen Executors aus — sie hungert andere Tasks aus. Lagern Sie sie über
`core.async.task.spawn_blocking` auf einen dedizierten Thread aus.

### Viele unabhängige Deadlines verwalten {#managing-many-independent-deadlines}

Wenn ein einzelner Scheduler Hunderte oder Tausende unabhängiger Fristen
verfolgt (wie Verbindungs-Timeouts oder Retry-Warteschlangen), speichern Sie
einen benannten Record, der `Ord` implementiert, in einem Min-Heap über
`core.collections.heap.{BinaryHeap, Reverse}` (Tupel implementieren `Ord`
nicht, und das innere Feld von `Reverse` ist privat — extrahieren Sie es mit
`into_inner()`) und aktivieren Sie einen einzigen `sleep_until` für den
frühesten Eintrag:

```verum
mount core.async.timer.sleep_until;
mount core.base.ordering.Ordering;
mount core.collections.heap.{BinaryHeap, Reverse};
mount core.time.Instant;

@derive(PartialEq, Eq)
type ScheduledTask is {
    deadline: Instant,
    task_id: Int,
};

implement Ord for ScheduledTask {
    fn cmp(&self, other: &ScheduledTask) -> Ordering {
        match self.deadline.cmp(&other.deadline) {
            Ordering.Equal => self.task_id.cmp(&other.task_id),
            ord            => ord,
        }
    }
}

async fn drain_deadlines(mut queue: BinaryHeap<Reverse<ScheduledTask>>) {
    while let Maybe.Some(entry) = queue.pop() {
        let task = entry.into_inner();
        sleep_until(task.deadline).await;
        fire_timeout(task.task_id).await;
    }
}
```

Das Einfügen einer neuen Deadline und das Entnehmen der als Nächstes fälligen
Deadline laufen beide in `O(log n)`, ohne für jeden ausstehenden Eintrag einen
eigenen Timer-Task zu starten.

### Siehe auch {#see-also}

- **[time](/de/docs/stdlib/time)** — `Duration`, `Instant`, `SystemTime`,
  `CronExpr`, `Rfc3339Time`.
- **[async → timer](/de/docs/stdlib/async#timers)** — `sleep`,
  `sleep_until`, `timeout`, `TimerInterval`, `Debounce`, `Throttle`.
- **[Nursery](/de/docs/cookbook/nursery)** — wenn Ihr Zeitplan Kind-Tasks
  startet.
