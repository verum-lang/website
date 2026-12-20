---
title: "Планирование работы с `Interval`"
description: "Планирование по тикам, периодическое выполнение в стиле cron и джиттер."
locale: "ru"
canonicalId: "cookbook/scheduler"
canonicalSha256: "29ff9edf99ca477d"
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

`Interval` (`core.async.interval`) предоставляет `Interval.new(period)`,
`Interval.immediate(period)`, `tick()`, `period()` и `reset()`. Настраиваемого
метода выбора политики пропущенных тиков нет (`set_missed_tick_behavior` не
существует). Вместо этого `tick()` возвращает число периодов, прошедших с
предыдущего тика — `1`, если вызов пришёлся вовремя, или больше `1`, если
вызывающий код отстал — позволяя напрямую решить, пропустить ли накопленное
отставание, воспроизвести каждый пропущенный период или перезапустить расписание
с текущего момента:

```verum
let mut ticker = Interval.new(100.millis());
let elapsed = ticker.tick();    // 1 вовремя, >1 при отставании
if elapsed > 1 {
    // Пропустите отставание (обработав один раз), воспроизведите `elapsed`
    // тиков в цикле для event-sourcing или перезапустите расписание сейчас:
    ticker.reset();
}
```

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
