---
title: "Планирование работы с `Interval`"
description: "Планирование по тикам, периодическое выполнение в стиле cron и джиттер."
locale: "ru"
canonicalId: "cookbook/scheduler"
canonicalSha256: "ec4f7b9df97d99a4"
slug: "/ru/docs/cookbook/scheduler"
---

# Планирование с помощью `Interval` {#scheduling-with-interval}

Периодические задачи — пульсации (heartbeats), опрос (polling), сброс метрик — строятся на основе `Interval`.

### Базовый цикл тиков {#basic-tick-loop}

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

`ticker.tick().await` возвращает `Instant` — момент срабатывания тика. Интервал точный: если `tick().await` опоздал на 50 мс, следующий тик всё равно сработает по исходному расписанию (а не на 50 мс позже).

### Поведение при «догонянии» пропущенных тиков {#catch-up-on-missed-ticks-behaviour}

:::caution{title="Не поставляется"}
`MissedTickBehavior` и `set_missed_tick_behavior` не существуют — проверено в кодовой базе: ноль вхождений в дереве исходников. Тип `Interval` реален (`core/async/interval.vr:69`) и имеет `new(period)` и `tick()`, но его поведение не настраивается. Вместо этого он СООБЩАЕТ о пропусках: `tick()` возвращает число периодов, прошедших с предыдущего вызова — «обычно 1, но может вернуть больше, если вызывающий код замедлился и пропустил один или несколько тиков», — поэтому вызывающий код сам решает, догонять их или пропускать.

```verum
let mut ticker = Interval.new(100.millis());
let missed = ticker.tick();           // 1, если вовремя; >1 при отставании
if missed > 1 { /* пропустить накопленное или воспроизвести — выбор за вами */ }
```

В таблице ниже показана форма, которую имела бы настраиваемая политика.
:::

```verum
let mut ticker = Interval.new(100.millis());
ticker.set_missed_tick_behavior(MissedTickBehavior.Skip);
```

| `MissedTickBehavior` | Что происходит при пропуске нескольких тиков |
|---|---|
| `Burst` | немедленно выполнить все пропущенные тики подряд |
| `Delay` | пропустить отставание и перезапустить расписание с текущего момента |
| `Skip` (по умолчанию) | пропустить отставание и сохранить исходное расписание |

Выбирайте `Burst` для event-sourcing, где важен каждый тик; `Skip` — для обновлений статуса, где свежесть важнее количества.

### Одновременное выполнение нескольких расписаний {#running-several-schedules-concurrently}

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

### С сигналом остановки {#with-stop-signal}

```verum
async fn run_until_stop(stop: Shared<AtomicBool>) using [Logger] {
    let mut ticker = Interval.new(1.secs());
    while !stop.load(MemoryOrdering.Acquire) {
        select {
            _ = ticker.tick().await => do_work().await,
            _ = sleep(50.millis()).await => continue,     // быстрая проверка флага
        }
    }
}
```

### Таймеры с джиттером {#jittered-timers}

Эффект «громового стада» (когда множество клиентов перезагружаются в один и тот же момент) перегружает нижестоящие серверы. Добавляйте джиттер:

```verum
async fn reload_with_jitter() using [Logger, Random] {
    let base = 30.secs();
    loop {
        // ±5 секунд джиттера
        let jitter_ms = Random.int_range(-5000, 5000);
        sleep(base + jitter_ms.millis()).await;   // `millis`, а не `milliseconds`
        reload_config().await;
    }
}
```

### Повторение в стиле cron {#cron-like-recurrence}

Стандартная библиотека не поставляет полноценный парсер cron, но для простых случаев подойдёт такой подход:

```verum
/// Запускать `task` каждый день в ЧЧ:ММ (локальное время).
async fn daily_at(hour: Int, minute: Int, task: fn() -> Future<()>)
    using [Clock]
{
    loop {
        // В `SystemTime` есть UNIX_EPOCH / checked_add / checked_sub /
        // duration_since / duration_since_epoch / elapsed /
        // from_timestamp / from_timestamp_millis / now / timestamp /
        // timestamp_millis / timestamp_nanos. Метода `next_at` нет,
        // а в `core/time` вообще нет календарных типов — ни `Date`,
        // ни `DateTime`, поэтому расчёт «следующего ЧЧ:ММ» выполняется
        // вручную над секундами эпохи, включая вопросы локального смещения
        // и перехода на летнее время, которые стандартная библиотека не решает.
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

### Высокоточное планирование {#high-precision-scheduling}

Для субмиллисекундного планирования `Interval` не подходит — мешает разрешение таймера ОС. Используйте короткие циклы ожидания на базе `Instant`:

```verum
fn spin_until(deadline: Instant) {
    while Instant.now() < deadline { spin_hint(); }
}
```

Не делайте этого на общем исполнителе — это блокирует рабочий поток. Выделите отдельный поток (`spawn_blocking`).

### Колёса таймеров {#timer-wheels}

Если вам нужны тысячи независимых дедлайнов (например, таймеры повторной передачи TCP), обратите внимание на `time.TimerWheel` (на уровне библиотеки): вставка и истечение за O(1) вместо O(n) на каждый таймер.

### Смотрите также {#see-also}

- **[time](/ru/docs/stdlib/time)** — `Duration`, `Instant`, `Interval`.
- **[async → таймеры](/ru/docs/stdlib/async#timers)** — `sleep`, `timeout` и др.
- **[Ясли (Nursery)](/ru/docs/cookbook/nursery)** — если ваше расписание порождает задачи.
