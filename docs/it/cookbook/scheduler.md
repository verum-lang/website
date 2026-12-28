---
title: "Pianificazione del lavoro con intervalli e cron"
description: "Timer periodici (TimerInterval, Interval, AsyncInterval), pianificazioni cron, jitter e heap di scadenze."
locale: "it"
canonicalId: "cookbook/scheduler"
canonicalSha256: "4aee94645c31b278"
slug: "/it/docs/cookbook/scheduler"
---

# Pianificazione del lavoro con intervalli e cron {#scheduling-work-with-intervals-and-cron}

Il lavoro periodico — heartbeat, polling, scarico delle metriche e
pianificazioni di calendario — si basa su tre primitive timer in `core.async`
oltre alle espressioni cron POSIX a 5 campi in `core.time.cron`:

| Primitiva | Modulo | API di tick | Quando usarla |
|---|---|---|---|
| `TimerInterval` | `core.async.timer` | `async fn tick(&mut self) -> Instant` | Cicli asincroni e rami `select`. |
| `Interval` | `core.async.interval` | `fn tick(&mut self) -> Int` (bloccante) | Thread dedicati o cicli bloccanti che ispezionano i periodi persi. |
| `AsyncInterval` | `core.async.interval` | `Stream<Item = ()>` (`interval(period)`) | Pipeline di stream (combinatori `StreamExt`). |
| `CronExpr` | `core.time.cron` | `parse(&Text)` + `next_after_unix(Int)` | Pianificazioni ricorrenti su orologio reale (wall-clock). |

## Avvio rapido {#quick-start}

Analizza un'espressione cron POSIX a 5 campi con `CronExpr.parse` e calcola
i timestamp pianificati consecutivi con `next_after_unix`:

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

### Ciclo di tick asincrono di base {#basic-async-tick-loop}

Usa `TimerInterval` (`core.async.timer`, riesportato anche da `core.async`) per
cicli periodici non bloccanti:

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

`TimerInterval.tick().await` restituisce la scadenza `Instant` a cui il tick
è scattato e avanza la scadenza successiva di `period`. Usa
`TimerInterval.immediate(period)` se il primo tick deve scattare subito e
`ticker.reset()` per riavviare la cadenza da adesso.

### Gestione dei tick persi (`Interval` bloccante) {#handling-missed-ticks-blocking-interval}

Quando esegui un thread bloccante dedicato — oppure quando devi sapere
esattamente quanti periodi sono trascorsi mentre il ciclo era occupato — usa
il tipo bloccante `Interval` da `core.async.interval`. Il suo `tick()` è
sincrono e restituisce il numero di periodi trascorsi (`Int`): `1` quando è
puntuale, oppure maggiore di `1` quando il chiamante è rimasto indietro.

Non esiste alcun setter `set_missed_tick_behavior`; il chiamante decide
direttamente se saltare un arretrato, rieseguire ogni periodo perso o riavviare
la cadenza con `reset()`:

```verum
mount core.async.interval.Interval;

fn run_blocking_poller() {
    let mut ticker = Interval.new(100.millis());
    loop {
        let elapsed = ticker.tick();    // 1 quando è puntuale, >1 quando è in ritardo
        if elapsed > 1 {
            // Salta l'arretrato (gestisci una volta), riesegui `elapsed` tick in un ciclo
            // per event-sourcing oppure riavvia la pianificazione da adesso:
            ticker.reset();
        }
        poll_once();
    }
}
```

Per i combinatori di stream, `core.async.interval.{interval, interval_ms}`
restituisce un `AsyncInterval` che implementa `Stream<Item = ()>`.

### Esecuzione concorrente di più pianificazioni {#running-several-schedules-concurrently}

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

### Con un segnale di arresto {#with-a-stop-signal}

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
            _ = sleep(50.millis()).await => continue,   // controllo rapido del flag
        }
    }
}
```

### Timer con jitter {#jittered-timers}

Le mandrie tonanti (molti client che ricaricano nello stesso istante)
sovraccaricano i server a valle. Aggiungi jitter casuale attorno all'intervallo
di base:

```verum
mount core.async.timer.sleep;
mount core.context.standard.{Logger, Random};

async fn reload_with_jitter() using [Logger, Random] {
    loop {
        // 30s ± 5s di jitter
        let delay_ms = 30_000 + Random.int_range(-5_000, 5_000);
        sleep(delay_ms.millis()).await;
        reload_config().await;
    }
}
```

### Pianificazioni cron {#cron-schedules}

`core.time.cron` (riesportato anche da `core.time`) fornisce un parser e
valutatore cron POSIX a 5 campi (`CronExpr`, `CronError`). I campi sono
`minute hour day-of-month month day-of-week` e supportano `*`, letterali,
`a-b`, `a-b/s`, `*/s`, liste separate da virgola, `JAN..DEC` e `SUN..SAT`
insensibili alle maiuscole/minuscole e la semantica standard OR di vixie-cron
quando sia il giorno del mese sia il giorno della settimana sono vincolati.

```verum
mount core.async.future.Future;
mount core.async.timer.sleep;
mount core.context.standard.Clock;
mount core.time.{CronError, CronExpr, Duration};

/// Esegue `task` a ogni attivazione di un'espressione cron UTC a 5 campi.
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

// Esempio: ogni 5 minuti durante l'orario lavorativo dei giorni feriali (UTC)
// run_cron(&"*/5 8-18 * * MON-FRI", || sync_metrics()).await?;
```

`next_after_unix` scompone i secondi Unix in UTC senza consultare database di
fusi orari; sposta `after_unix` del tuo offset UTC locale se la pianificazione è
definita in ora locale. `core.time` include anche `Rfc3339Time`
(`core.time.rfc3339`) per l'analisi e la formattazione dei timestamp ISO 8601 /
RFC 3339 e `core.time.julian` per l'aritmetica del calendario in giorni giuliani.

### Pianificazione ad alta precisione {#high-precision-scheduling}

Per scadenze inferiori al millisecondo, la risoluzione dei timer del sistema
operativo è troppo grossolana. Usa un ciclo di spin basato su `Instant` per
brevi raffiche:

```verum
mount core.intrinsics.platform.spin_hint;
mount core.time.Instant;

fn spin_until(deadline: Instant) {
    while Instant.now() < deadline {
        spin_hint();
    }
}
```

Non eseguire un ciclo di spin su un worker condiviso dell'executor asincrono —
lascerebbe senza risorse gli altri task. Scaricalo su un thread dedicato con
`core.async.task.spawn_blocking`.

### Gestire molte scadenze indipendenti {#managing-many-independent-deadlines}

Quando un singolo scheduler traccia centinaia o migliaia di scadenze
indipendenti (come timeout per connessione o code di retry), memorizza un
record con nome che implementa `Ord` in un min-heap usando
`core.collections.heap.{BinaryHeap, Reverse}` (le tuple non implementano
`Ord` e il campo interno di `Reverse` è privato — estrailo con
`into_inner()`) e arma un unico `sleep_until` per l'elemento più vicino alla
scadenza:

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

L'inserimento di una nuova scadenza e l'estrazione della prossima scadenza
sono entrambi `O(log n)`, senza avviare un task timer per ciascun elemento in
coda.

### Vedi anche {#see-also}

- **[time](/it/docs/stdlib/time)** — `Duration`, `Instant`, `SystemTime`,
  `CronExpr`, `Rfc3339Time`.
- **[async → timer](/it/docs/stdlib/async#timers)** — `sleep`,
  `sleep_until`, `timeout`, `TimerInterval`, `Debounce`, `Throttle`.
- **[Nursery](/it/docs/cookbook/nursery)** — se la tua pianificazione avvia
  task figli.
