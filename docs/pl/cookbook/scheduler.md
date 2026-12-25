---
title: "Planowanie zadań za pomocą `Interval`"
description: "Planowanie oparte na tyknięciach, cykliczność w stylu cron i rozrzut losowy (jitter)."
locale: "pl"
canonicalId: "cookbook/scheduler"
canonicalSha256: "29ff9edf99ca477d"
slug: "/pl/docs/cookbook/scheduler"
---

# Planowanie za pomocą `Interval` {#scheduling-with-interval}

Praca okresowa — sygnały heartbeat, odpytywanie, zrzucanie metryk — opiera się
na `Interval`.

### Podstawowa pętla tyknięć {#basic-tick-loop}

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

`ticker.tick().await` zwraca `Instant` — czas wyzwolenia tyknięcia. Interwał
jest precyzyjny: jeśli `tick().await` spóźni się o 50 ms, kolejne tyknięcie
nadal wyzwoli się zgodnie z harmonogramem (a nie 50 ms później).

### Zachowanie przy „nadrabianiu pominiętych tyknięć” {#catch-up-on-missed-ticks-behaviour}

`Interval` (`core.async.interval`) udostępnia `Interval.new(period)`,
`Interval.immediate(period)`, `tick()`, `period()` oraz `reset()`. Nie ma
konfigurowalnego settera polityki pominiętych tyknięć (`set_missed_tick_behavior`
nie istnieje). Zamiast tego `tick()` informuje, ile okresów upłynęło od
poprzedniego tyknięcia — `1`, gdy na czas, lub więcej niż `1`, gdy wywołujący
miał opóźnienie — dzięki czemu wywołujący bezpośrednio wybiera, czy pominąć
zaległość, odtworzyć każdy pominięty okres, czy zresetować rytm od teraz:

```verum
let mut ticker = Interval.new(100.millis());
let elapsed = ticker.tick();    // 1 gdy na czas, >1 gdy z opóźnieniem
if elapsed > 1 {
    // Pomiń zaległość (domyślnie przez jednorazową obsługę), odtwórz `elapsed`
    // tyknięć w pętli dla event-sourcingu lub zrestartuj harmonogram od teraz:
    ticker.reset();
}
```

### Równoległe uruchamianie kilku harmonogramów {#running-several-schedules-concurrently}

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

### Z sygnałem zatrzymania {#with-stop-signal}

```verum
async fn run_until_stop(stop: Shared<AtomicBool>) using [Logger] {
    let mut ticker = Interval.new(1.secs());
    while !stop.load(MemoryOrdering.Acquire) {
        select {
            _ = ticker.tick().await => do_work().await,
            _ = sleep(50.millis()).await => continue,     // szybkie sprawdzenie flagi
        }
    }
}
```

### Timery z rozrzutem losowym (jitter) {#jittered-timers}

Zjawisko stada (thundering herd — wielu klientów przeładowujących się w tym
samym momencie) szkodzi serwerom podrzędnym. Dodaj rozrzut losowy:

```verum
async fn reload_with_jitter() using [Logger, Random] {
    let base = 30.secs();
    loop {
        // ±5 sekund rozrzutu losowego
        let jitter_ms = Random.int_range(-5000, 5000);
        sleep(base + jitter_ms.millis()).await;   // `millis`, nie `milliseconds`
        reload_config().await;
    }
}
```

### Cykliczność w stylu cron {#cron-like-recurrence}

Biblioteka standardowa nie dostarcza pełnego parsera crona, ale w prostych
przypadkach:

```verum
/// Uruchamiaj `task` codziennie o HH:MM (czas lokalny).
async fn daily_at(hour: Int, minute: Int, task: fn() -> Future<()>)
    using [Clock]
{
    loop {
        // `SystemTime` posiada UNIX_EPOCH / checked_add / checked_sub /
        // duration_since / duration_since_epoch / elapsed /
        // from_timestamp / from_timestamp_millis / now / timestamp /
        // timestamp_millis / timestamp_nanos. Nie ma `next_at`,
        // a `core/time` nie dostarcza żadnego typu kalendarzowego — brak `Date`,
        // brak `DateTime` — więc „kolejne HH:MM” to arytmetyka, którą wykonujesz
        // na sekundach epoki samodzielnie, wliczając przesunięcie lokalne i
        // kwestie czasu letniego/zimowego, na które stdlib nie odpowiada.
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

### Planowanie o wysokiej precyzji {#high-precision-scheduling}

Dla planowania podmilisekundowego `Interval` nie jest idealny — ogranicza go
rozdzielczość timerów systemu operacyjnego. Używaj pętli aktywnego czekania
opartych na `Instant` w krótkich impulsach:

```verum
fn spin_until(deadline: Instant) {
    while Instant.now() < deadline { spin_hint(); }
}
```

Nie rób tego na współdzielonym egzekutorze — blokuje to wątek roboczy.
Przeznacz na to osobny wątek (`spawn_blocking`).

### Koła timerów (timer wheels) {#timer-wheels}

Jeśli potrzebujesz tysięcy niezależnych terminów końcowych (np. timerów
retransmisji TCP), zobacz `time.TimerWheel` (poziom biblioteki):
wstawianie i wygasanie w czasie O(1) zamiast O(n) na timer.

### Zobacz także {#see-also}

- **[time](/pl/docs/stdlib/time)** — `Duration`, `Instant`, `Interval`.
- **[async → timers](/pl/docs/stdlib/async#timers)** — `sleep`,
  `timeout` itd.
- **[Nursery](/pl/docs/cookbook/nursery)** — jeśli Twój harmonogram uruchamia
  zadania.
