---
title: "Planowanie pracy za pomocą interwałów i wyrażeń cron"
description: "Timery okresowe (TimerInterval, Interval, AsyncInterval), harmonogramy cron, rozrzut losowy (jitter) oraz kopce terminów granicznych."
locale: "pl"
canonicalId: "cookbook/scheduler"
canonicalSha256: "4aee94645c31b278"
slug: "/pl/docs/cookbook/scheduler"
---

# Planowanie pracy za pomocą interwałów i wyrażeń cron {#scheduling-work-with-intervals-and-cron}

Praca okresowa — sygnały heartbeat, odpytywanie, zrzucanie metryk oraz
harmonogramy kalendarzowe — opiera się na trzech prymitywach timerów w
`core.async` oraz 5-polowych wyrażeniach cron POSIX w `core.time.cron`:

| Prymityw | Moduł | API tyknięcia | Kiedy używać |
|---|---|---|---|
| `TimerInterval` | `core.async.timer` | `async fn tick(&mut self) -> Instant` | Pętle asynchroniczne i gałęzie `select`. |
| `Interval` | `core.async.interval` | `fn tick(&mut self) -> Int` (blokujący) | Dedykowane wątki lub pętle blokujące sprawdzające pominięte okresy. |
| `AsyncInterval` | `core.async.interval` | `Stream<Item = ()>` (`interval(period)`) | Potoki strumieniowe (kombinatory `StreamExt`). |
| `CronExpr` | `core.time.cron` | `parse(&Text)` + `next_after_unix(Int)` | Powtarzalne harmonogramy czasu zegarowego. |

## Szybki start {#quick-start}

Sparsuj 5-polowe wyrażenie cron POSIX za pomocą `CronExpr.parse` i oblicz
kolejne zaplanowane znaczniki czasu za pomocą `next_after_unix`:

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

### Podstawowa asynchroniczna pętla tyknięć {#basic-async-tick-loop}

Użyj `TimerInterval` (`core.async.timer`, reeksportowanego również przez
`core.async`) dla nieblokujących pętli okresowych:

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

`TimerInterval.tick().await` zwraca termin `Instant`, w którym nastąpiło
tyknięcie, i przesuwa kolejny termin o `period`. Użyj
`TimerInterval.immediate(period)`, jeśli pierwsze tyknięcie ma nastąpić
natychmiast, oraz `ticker.reset()`, aby zrestartować cykl od teraz.

### Obsługa pominiętych tyknięć (blokujący `Interval`) {#handling-missed-ticks-blocking-interval}

Gdy uruchamiasz dedykowany wątek blokujący — lub gdy musisz wiedzieć
dokładnie, ile okresów upłynęło, kiedy pętla była zajęta — użyj
blokującego `Interval` z `core.async.interval`. Jego `tick()` jest
synchroniczne i zwraca liczbę upłyniętych okresów (`Int`): `1` przy pracy
na czas lub więcej niż `1`, gdy wywołujący pozostał w tyle.

Nie ma ustawienia `set_missed_tick_behavior`; wywołujący sam decyduje,
czy pominąć zaległości, odtworzyć każdy pominięty okres, czy zrestartować
harmonogram przez `reset()`:

```verum
mount core.async.interval.Interval;

fn run_blocking_poller() {
    let mut ticker = Interval.new(100.millis());
    loop {
        let elapsed = ticker.tick();    // 1 gdy na czas, >1 gdy z opóźnieniem
        if elapsed > 1 {
            // Pomiń zaległość (obsłuż raz), odtwórz `elapsed` tyknięć w pętli
            // dla event-sourcingu albo zrestartuj harmonogram od teraz:
            ticker.reset();
        }
        poll_once();
    }
}
```

Dla kombinatorów strumieniowych `core.async.interval.{interval, interval_ms}`
zwraca `AsyncInterval` implementujący `Stream<Item = ()>`.

### Równoległe uruchamianie kilku harmonogramów {#running-several-schedules-concurrently}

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

### Z sygnałem zatrzymania {#with-a-stop-signal}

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
            _ = sleep(50.millis()).await => continue,   // szybkie sprawdzenie flagi
        }
    }
}
```

### Timery z rozrzutem losowym (jitter) {#jittered-timers}

Stada pędzące (wiele klientów przeładowujących jednocześnie) przeciążają
serwery podrzędne. Dodaj losowy rozrzut wokół interwału bazowego:

```verum
mount core.async.timer.sleep;
mount core.context.standard.{Logger, Random};

async fn reload_with_jitter() using [Logger, Random] {
    loop {
        // 30s ± 5s rozrzutu
        let delay_ms = 30_000 + Random.int_range(-5_000, 5_000);
        sleep(delay_ms.millis()).await;
        reload_config().await;
    }
}
```

### Harmonogramy cron {#cron-schedules}

`core.time.cron` (reeksportowany również z `core.time`) udostępnia
5-polowy parser i ewaluator wyrażeń cron POSIX (`CronExpr`, `CronError`).
Pola to `minute hour day-of-month month day-of-week`, obsługujące `*`,
literały, `a-b`, `a-b/s`, `*/s`, listy rozdzielane przecinkami,
niewrażliwe na wielkość liter `JAN..DEC` i `SUN..SAT` oraz standardową
semantykę LUB (OR) z vixie-cron, gdy ograniczone są jednocześnie dzień
miesiąca i dzień tygodnia.

```verum
mount core.async.future.Future;
mount core.async.timer.sleep;
mount core.context.standard.Clock;
mount core.time.{CronError, CronExpr, Duration};

/// Uruchom `task` przy każdym wyzwoleniu 5-polowego wyrażenia cron w UTC.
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

// Przykład: co 5 minut w dni robocze w godzinach biznesowych (UTC)
// run_cron(&"*/5 8-18 * * MON-FRI", || sync_metrics()).await?;
```

`next_after_unix` rozkłada sekundy uniksowe w UTC bez odwołań do bazy
stref czasowych; przesuń `after_unix` o lokalne przesunięcie względem
UTC, jeśli harmonogram jest zdefiniowany w czasie lokalnym. `core.time`
dostarcza również `Rfc3339Time` (`core.time.rfc3339`) do parsowania i
formatowania znaczników czasu ISO 8601 / RFC 3339 oraz `core.time.julian`
do arytmetyki kalendarzowej dni juliańskich.

### Planowanie wysokiej precyzji {#high-precision-scheduling}

Dla terminów poniżej milisekundy rozdzielczość timerów systemu operacyjnego
jest zbyt zgrubna. Użyj krótkich serii pętli aktywnego oczekiwania opartych
na `Instant`:

```verum
mount core.intrinsics.platform.spin_hint;
mount core.time.Instant;

fn spin_until(deadline: Instant) {
    while Instant.now() < deadline {
        spin_hint();
    }
}
```

Nie uruchamiaj pętli aktywnego oczekiwania na współdzielonym wątku roboczym
wykonawcy asynchronicznego — głodzi to inne zadania. Przenieś ją na
dedykowany wątek za pomocą `core.async.task.spawn_blocking`.

### Zarządzanie wieloma niezależnymi terminami granicznymi {#managing-many-independent-deadlines}

Gdy pojedynczy harmonogram śledzi setki lub tysiące niezależnych terminów
granicznych (np. limity czasu dla połączeń lub kolejki ponowień), przechowuj
nazwany rekord implementujący `Ord` w kopcu minimum przy użyciu
`core.collections.heap.{BinaryHeap, Reverse}` (krotki nie implementują
`Ord`, a wewnętrzne pole `Reverse` jest prywatne — wyodrębnij je za pomocą
`into_inner()`) i uzbrajaj pojedyncze `sleep_until` dla najwcześniejszego
wpisu:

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

Wstawienie nowego terminu granicznego oraz pobranie najbliższego mają
złożoność `O(log n)`, bez tworzenia osobnego zadania timera dla każdego
oczekującego elementu.

### Zobacz także {#see-also}

- **[time](/pl/docs/stdlib/time)** — `Duration`, `Instant`, `SystemTime`,
  `CronExpr`, `Rfc3339Time`.
- **[async → timery](/pl/docs/stdlib/async#timers)** — `sleep`,
  `sleep_until`, `timeout`, `TimerInterval`, `Debounce`, `Throttle`.
- **[Nursery](/pl/docs/cookbook/nursery)** — jeśli Twój harmonogram tworzy
  zadania potomne.
