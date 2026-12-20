---
title: "Aufgabenplanung mit `Interval`"
description: "Tick-basiertes Scheduling, Cron-ähnliche Wiederholung und Jitter."
locale: "de"
canonicalId: "cookbook/scheduler"
canonicalSha256: "29ff9edf99ca477d"
slug: "/de/docs/cookbook/scheduler"
---

# Scheduling mit `Interval` {#scheduling-with-interval}

Periodische Aufgaben — Heartbeats, Polling, Metrik-Flushes — bauen auf
`Interval` auf.

### Einfache Tick-Schleife {#basic-tick-loop}

```verum
mount core.async.*;
mount core.time.*;

async fn heartbeat() using [Logger] {
    let mut ticker = Interval.new(1.secs());
    loop {
        ticker.tick().await;
        Logger.info(&"still alive");
    }
}
```

`ticker.tick().await` gibt ein `Instant` zurück — den Zeitpunkt, zu dem
der Tick ausgelöst wurde. Das Intervall ist präzise: Wenn `tick().await`
50 ms verspätet ist, feuert der nächste Tick dennoch planmäßig (nicht
50 ms später).

### „Verpasste Ticks nachholen“-Verhalten {#catch-up-on-missed-ticks-behaviour}

`Interval` (`core.async.interval`) stellt `Interval.new(period)`,
`Interval.immediate(period)`, `tick()`, `period()` und `reset()` bereit. Es
gibt keinen konfigurierbaren Setter für verpasste Ticks
(`set_missed_tick_behavior` existiert nicht). Stattdessen meldet `tick()`, wie
viele Perioden seit dem vorherigen Tick vergangen sind — `1` bei rechtzeitigem
Aufruf oder mehr als `1` bei Rückstand — sodass der Aufrufer direkt entscheiden
kann, den Rückstand zu überspringen, jede verpasste Periode nachzuholen oder
den Takt ab sofort neu zu starten:

```verum
let mut ticker = Interval.new(100.millis());
let elapsed = ticker.tick();    // 1 im Takt, >1 im Rückstand
if elapsed > 1 {
    // Rückstand überspringen (einmal verarbeiten), `elapsed` Ticks für
    // Event-Sourcing nachholen oder den Zeitplan ab sofort neu starten:
    ticker.reset();
}
```

### Mehrere Zeitpläne nebenläufig ausführen {#running-several-schedules-concurrently}

```verum
async fn scheduler() using [Logger] {
    let mut fast = Interval.new(500.millis());
    let mut slow = Interval.new(10.secs());
    let mut hourly = Interval.new(1.hours());

    loop {
        select {
            _ = fast.tick().await   => handle_fast().await,
            _ = slow.tick().await   => handle_slow().await,
            _ = hourly.tick().await => handle_hourly().await,
        }
    }
}
```

### Mit Stopp-Signal {#with-stop-signal}

```verum
async fn run_until_stop(stop: Shared<AtomicBool>) using [Logger] {
    let mut ticker = Interval.new(1.secs());
    while !stop.load(MemoryOrdering.Acquire) {
        select {
            _ = ticker.tick().await => do_work().await,
            _ = sleep(50.millis()).await => continue,     // schnelle Prüfung des Flags
        }
    }
}
```

### Timer mit Jitter {#jittered-timers}

Thundering Herds (viele Clients, die exakt im selben Moment neu laden)
schaden nachgelagerten Servern. Fügen Sie Jitter hinzu:

```verum
async fn reload_with_jitter() using [Logger, Random] {
    let base = 30.secs();
    loop {
        // ±5 Sekunden Jitter
        let jitter_ms = Random.int_range(-5000, 5000);
        sleep(base + jitter_ms.millis()).await;   // `millis`, nicht `milliseconds`
        reload_config().await;
    }
}
```

### Cron-ähnliche Wiederholung {#cron-like-recurrence}

Die Standardbibliothek liefert keinen vollständigen Cron-Parser aus, aber
für einfache Fälle gilt:

```verum
/// Führt `task` jeden Tag um HH:MM (Ortszeit) aus.
async fn daily_at(hour: Int, minute: Int, task: fn() -> Future<()>)
    using [Clock]
{
    loop {
        // `SystemTime` bietet UNIX_EPOCH / checked_add / checked_sub /
        // duration_since / duration_since_epoch / elapsed /
        // from_timestamp / from_timestamp_millis / now / timestamp /
        // timestamp_millis / timestamp_nanos. Es gibt kein `next_at`,
        // und `core/time` liefert gar keinen Kalendertyp aus — kein `Date`,
        // kein `DateTime` — daher ist „das nächste HH:MM“ eine Arithmetik,
        // die Sie selbst auf der Epoch-Sekunde ausführen, einschließlich
        // der Fragen zu lokalem Offset und Sommerzeit, die Ihnen die
        // Standardbibliothek nicht abnimmt.
        let now  = Clock.system_time();
        let secs = now.timestamp();
        let today_midnight = secs - (secs % 86_400);          // UTC
        let mut target = today_midnight + hour * 3600 + minute * 60;
        if target <= secs { target = target + 86_400; }
        let wait = Duration.secs(target - secs);
        sleep(wait).await;
        task().await;
    }
}
```

### Hochpräzises Scheduling {#high-precision-scheduling}

Für Sub-Millisekunden-Scheduling ist `Interval` nicht ideal — wegen der
Auflösung der OS-Timer. Verwenden Sie `Instant`-basierte Spin-Schleifen in
kurzen Bursts:

```verum
fn spin_until(deadline: Instant) {
    while Instant.now() < deadline { spin_hint(); }
}
```

Tun Sie dies nicht auf einem geteilten Executor — es blockiert den Worker.
Reservieren Sie dafür einen eigenen Thread (`spawn_blocking`).

### Timer-Wheels {#timer-wheels}

Wenn Sie tausende unabhängige Deadlines benötigen (z. B.
TCP-Retransmission-Timer), siehe `time.TimerWheel` (auf
Bibliotheksebene): O(1)-Einfügen und -Ablaufen statt O(n) pro Timer.

### Siehe auch {#see-also}

- **[time](/de/docs/stdlib/time)** — `Duration`, `Instant`, `Interval`.
- **[async → Timer](/de/docs/stdlib/async#timers)** — `sleep`,
  `timeout` usw.
- **[Nursery](/de/docs/cookbook/nursery)** — falls Ihr Zeitplan Tasks
  spawnt.
