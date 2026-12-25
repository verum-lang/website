---
title: "Pianificazione del lavoro con `Interval`"
description: "Pianificazione basata su tick, ricorrenze in stile cron e jitter."
locale: "it"
canonicalId: "cookbook/scheduler"
canonicalSha256: "29ff9edf99ca477d"
slug: "/it/docs/cookbook/scheduler"
---

# Pianificazione con `Interval` {#scheduling-with-interval}

Il lavoro periodico — heartbeat, polling, scarico delle metriche — si
costruisce su `Interval`.

### Ciclo di tick di base {#basic-tick-loop}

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

`ticker.tick().await` restituisce un `Instant` — l'istante in cui il tick
è scattato. L'intervallo è preciso: se `tick().await` arriva con 50 ms di
ritardo, il tick successivo scatta comunque in orario (non 50 ms dopo).

### Comportamento «recupero dei tick persi» {#catch-up-on-missed-ticks-behaviour}

`Interval` (`core.async.interval`) fornisce `Interval.new(period)`,
`Interval.immediate(period)`, `tick()`, `period()` e `reset()`. Non esiste
alcun setter configurabile per la politica dei tick persi
(`set_missed_tick_behavior` non esiste). Al contrario, `tick()` segnala
quanti periodi sono trascorsi dal tick precedente — `1` quando è puntuale,
oppure maggiore di `1` quando il chiamante è rimasto indietro — così il
chiamante decide direttamente se saltare l'arretrato, riprodurre ciascun
periodo perso o reimpostare la cadenza da adesso:

```verum
let mut ticker = Interval.new(100.millis());
let elapsed = ticker.tick();    // 1 se puntuale, >1 se in ritardo
if elapsed > 1 {
    // Salta l'arretrato (comportamento predefinito gestendo una volta sola), riproduci `elapsed` tick
    // in un ciclo per l'event-sourcing, oppure riavvia la pianificazione da ora:
    ticker.reset();
}
```

### Eseguire più pianificazioni in parallelo {#running-several-schedules-concurrently}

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

### Con segnale di arresto {#with-stop-signal}

```verum
async fn run_until_stop(stop: Shared<AtomicBool>) using [Logger] {
    let mut ticker = Interval.new(1.secs());
    while !stop.load(MemoryOrdering.Acquire) {
        select {
            _ = ticker.tick().await => do_work().await,
            _ = sleep(50.millis()).await => continue,     // controllo rapido del flag
        }
    }
}
```

### Timer con jitter {#jittered-timers}

Le «mandrie impazzite» (thundering herd, molti client che ricaricano nello
stesso istante) danneggiano i server a valle. Aggiungi del jitter:

```verum
async fn reload_with_jitter() using [Logger, Random] {
    let base = 30.secs();
    loop {
        // ±5 secondi di jitter
        let jitter_ms = Random.int_range(-5000, 5000);
        sleep(base + jitter_ms.millis()).await;   // `millis`, non `milliseconds`
        reload_config().await;
    }
}
```

### Ricorrenza in stile cron {#cron-like-recurrence}

La stdlib non include un parser cron completo, ma per i casi semplici:

```verum
/// Esegue `task` ogni giorno alle HH:MM (ora locale).
async fn daily_at(hour: Int, minute: Int, task: fn() -> Future<()>)
    using [Clock]
{
    loop {
        // `SystemTime` ha UNIX_EPOCH / checked_add / checked_sub /
        // duration_since / duration_since_epoch / elapsed /
        // from_timestamp / from_timestamp_millis / now / timestamp /
        // timestamp_millis / timestamp_nanos. Non esiste `next_at`,
        // e `core/time` non include alcun tipo calendario — né `Date`,
        // né `DateTime` — quindi "il prossimo HH:MM" è aritmetica che
        // esegui tu stesso sul secondo epoch, incluse le questioni su
        // fuso locale e ora legale a cui la stdlib non risponde al posto tuo.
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

### Pianificazione ad alta precisione {#high-precision-scheduling}

Per pianificazioni sub-millisecondo, `Interval` non è ideale per via della
risoluzione dei timer del sistema operativo. Usa cicli di spin basati su
`Instant` per brevi raffiche:

```verum
fn spin_until(deadline: Instant) {
    while Instant.now() < deadline { spin_hint(); }
}
```

Non farlo su un executor condiviso — blocca il worker. Dedicagli un
thread (`spawn_blocking`).

### Timer wheel {#timer-wheels}

Se ti servono migliaia di scadenze indipendenti (es. timer di
ritrasmissione TCP), vedi `time.TimerWheel` (a livello di libreria):
inserimento e scadenza in O(1) anziché O(n) per timer.

### Vedi anche {#see-also}

- **[time](/it/docs/stdlib/time)** — `Duration`, `Instant`, `Interval`.
- **[async → timers](/it/docs/stdlib/async#timers)** — `sleep`,
  `timeout`, ecc.
- **[Nursery](/it/docs/cookbook/nursery)** — se la tua pianificazione
  genera nuovi task.
