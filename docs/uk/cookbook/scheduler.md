---
title: "Планування роботи з `Interval`"
description: "Планування на основі тиків, періодичність у стилі cron і джитер."
locale: "uk"
canonicalId: "cookbook/scheduler"
canonicalSha256: "ec4f7b9df97d99a4"
slug: "/uk/docs/cookbook/scheduler"
---

# Планування з `Interval` {#scheduling-with-interval}

Періодична робота — пульси (heartbeats), опитування, скидання метрик — будується на
`Interval`.

### Базовий цикл тиків {#basic-tick-loop}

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

`ticker.tick().await` повертає `Instant` — момент спрацьовування тику. Інтервал є точним: якщо `tick().await` запізнився на 50 мс, наступний тик усе одно спрацює за розкладом (а не на 50 мс пізніше).

### Поведінка «наздогнати пропущені тики» {#catch-up-on-missed-ticks-behaviour}

:::caution{title="Не реалізовано"}
`MissedTickBehavior` і `set_missed_tick_behavior` не існують —
перевірено за фактом, а не припущенням: нуль згадок у дереві коду. `Interval` справді є
(`core/async/interval.vr:69`) з `new(period)` і `tick()`, але ця
поведінка не налаштовується. Натомість він ПОВІДОМЛЯЄ: `tick()`
повертає кількість періодів, що минули від попереднього тику — «зазвичай 1, але
може повернути більше, якщо викликач був повільним і пропустив один або кілька тиків» — тож
викликач сам вирішує, наздоганяти чи пропускати.

```verum
let mut ticker = Interval.new(100.millis());
let missed = ticker.tick();           // 1, якщо вчасно; >1, якщо є відставання
if missed > 1 { /* пропустити накопичене або відтворити — ваш вибір */ }
```

Таблиця нижче описує форму політики, яку можна було б налаштовувати.
:::

```verum
let mut ticker = Interval.new(100.millis());
ticker.set_missed_tick_behavior(MissedTickBehavior.Skip);
```

| `MissedTickBehavior` | Що відбувається, якщо пропущено кілька тиків |
|---|---|
| `Burst` | випустити всі пропущені тики поспіль |
| `Delay` | пропустити пропущені, почати відлік відтепер |
| `Skip` (типово) | пропустити пропущені, зберегти початковий розклад |

Обирайте `Burst` для event-sourcing, де важливий кожен тик; `Skip` — для
оновлень стану, де актуальність важливіша за кількість.

### Одночасне виконання кількох розкладів {#running-several-schedules-concurrently}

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

### Із сигналом зупинки {#with-stop-signal}

```verum
async fn run_until_stop(stop: Shared<AtomicBool>) using [Logger] {
    let mut ticker = Interval.new(1.secs());
    while !stop.load(MemoryOrdering.Acquire) {
        select {
            _ = ticker.tick().await => do_work().await,
            _ = sleep(50.millis()).await => continue,     // швидка перевірка прапорця
        }
    }
}
```

### Таймери з джитером {#jittered-timers}

Ефект «громового стада» (коли багато клієнтів перезавантажуються в одну мить) шкодить
нижчестоячим серверам. Додайте джитер:

```verum
async fn reload_with_jitter() using [Logger, Random] {
    let base = 30.secs();
    loop {
        // ±5 секунд джитеру
        let jitter_ms = Random.int_range(-5000, 5000);
        sleep(base + jitter_ms.millis()).await;   // `millis`, а не `milliseconds`
        reload_config().await;
    }
}
```

### Періодичність у стилі cron {#cron-like-recurrence}

Стандартна бібліотека не постачає повноцінного парсера cron, але для простих випадків:

```verum
/// Запускати `task` щодня о HH:MM (за локальним часом).
async fn daily_at(hour: Int, minute: Int, task: fn() -> Future<()>)
    using [Clock]
{
    loop {
        // `SystemTime` має UNIX_EPOCH / checked_add / checked_sub /
        // duration_since / duration_since_epoch / elapsed /
        // from_timestamp / from_timestamp_millis / now / timestamp /
        // timestamp_millis / timestamp_nanos. Немає `next_at`,
        // і `core/time` не містить жодного календарного типу — ні `Date`,
        // ні `DateTime` — тому «наступні HH:MM» ви обчислюєте самостійно
        // через арифметику над секундами епохи, включно з локальним зсувом
        // та переходом на літній час, на які стандартна бібліотека не відповідає.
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

### Високоточне планування {#high-precision-scheduling}

Для субмілісекундного планування `Interval` не підходить — заважає роздільна здатність таймерів ОС. Використовуйте цикли очікування (spin-loops) на базі `Instant` короткими серіями:

```verum
fn spin_until(deadline: Instant) {
    while Instant.now() < deadline { spin_hint(); }
}
```

Не робіть цього на спільному виконавці — це блокує робочий потік. Виділіть
окремий потік (`spawn_blocking`).

### Колеса таймерів {#timer-wheels}

Якщо вам потрібні тисячі незалежних граничних термінів (наприклад, таймери
повторної передачі TCP), зверніться до `time.TimerWheel` (на рівні бібліотеки):
O(1) на вставляння й завершення терміну замість O(n) на кожен таймер.

### Дивіться також {#see-also}

- **[time](/uk/docs/stdlib/time)** — `Duration`, `Instant`, `Interval`.
- **[async → timers](/uk/docs/stdlib/async#timers)** — `sleep`,
  `timeout` тощо.
- **[Ясла (Nursery)](/uk/docs/cookbook/nursery)** — якщо ваш розклад породжує
  завдання.
