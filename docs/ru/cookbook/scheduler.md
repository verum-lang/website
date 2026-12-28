---
title: "Планирование работы с интервалами и cron"
description: "Периодические таймеры (TimerInterval, Interval, AsyncInterval), расписания cron, джиттер и кучи дедлайнов."
locale: "ru"
canonicalId: "cookbook/scheduler"
canonicalSha256: "4aee94645c31b278"
slug: "/ru/docs/cookbook/scheduler"
---

# Планирование работы с интервалами и cron {#scheduling-work-with-intervals-and-cron}

Периодические задачи — пульсации (heartbeats), опрос (polling), сброс метрик и
календарные расписания — строятся на основе трёх примитивов таймеров в
`core.async` и 5-полевых выражений cron стандарта POSIX в `core.time.cron`:

| Примитив | Модуль | API тиков | Когда использовать |
|---|---|---|---|
| `TimerInterval` | `core.async.timer` | `async fn tick(&mut self) -> Instant` | Асинхронные циклы и ветви `select`. |
| `Interval` | `core.async.interval` | `fn tick(&mut self) -> Int` (блокирующий) | Выделенные потоки или блокирующие циклы, проверяющие пропущенные периоды. |
| `AsyncInterval` | `core.async.interval` | `Stream<Item = ()>` (`interval(period)`) | Потоковые конвейеры (комбинаторы `StreamExt`). |
| `CronExpr` | `core.time.cron` | `parse(&Text)` + `next_after_unix(Int)` | Повторяющиеся расписания по настенным часам. |

## Быстрый старт {#quick-start}

Разберите 5-полевое cron-выражение POSIX с помощью `CronExpr.parse` и
вычислите последовательные запланированные временные метки через `next_after_unix`:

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

### Базовый асинхронный цикл тиков {#basic-async-tick-loop}

Используйте `TimerInterval` (`core.async.timer`, также реэкспортируется из
`core.async`) для неблокирующих периодических циклов:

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

`TimerInterval.tick().await` возвращает дедлайн `Instant`, в который сработал
тик, и сдвигает следующий дедлайн на `period`. Используйте
`TimerInterval.immediate(period)`, если первый тик должен сработать немедленно,
и `ticker.reset()`, чтобы перезапустить ритм с текущего момента.

### Обработка пропущенных тиков (блокирующий `Interval`) {#handling-missed-ticks-blocking-interval}

При запуске выделенного блокирующего потока — или когда нужно точно знать,
сколько периодов прошло, пока цикл был занят — используйте блокирующий
`Interval` из `core.async.interval`. Его метод `tick()` синхронен и возвращает
число прошедших периодов (`Int`): `1`, если вызов пришёлся вовремя, или больше
`1`, если вызывающий код отстал.

Сеттера `set_missed_tick_behavior` не существует; вызывающая сторона напрямую
решает, пропустить ли накопившееся отставание, воспроизвести каждый пропущенный
период или перезапустить расписание с помощью `reset()`:

```verum
mount core.async.interval.Interval;

fn run_blocking_poller() {
    let mut ticker = Interval.new(100.millis());
    loop {
        let elapsed = ticker.tick();    // 1 когда вовремя, >1 при отставании
        if elapsed > 1 {
            // Пропустить отставание (обработать один раз), воспроизвести `elapsed` тиков
            // в цикле для event-sourcing либо перезапустить расписание с текущего момента:
            ticker.reset();
        }
        poll_once();
    }
}
```

Для потоковых комбинаторов `core.async.interval.{interval, interval_ms}`
возвращает `AsyncInterval`, реализующий `Stream<Item = ()>`.

### Одновременный запуск нескольких расписаний {#running-several-schedules-concurrently}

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

### С сигналом остановки {#with-a-stop-signal}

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
            _ = sleep(50.millis()).await => continue,   // быстрая проверка флага
        }
    }
}
```

### Таймеры со случайным сдвигом (джиттером) {#jittered-timers}

Эффект «громового стада» (множество клиентов перезагружаются в один и тот же
момент) перегружает нижестоящие серверы. Добавляйте случайный сдвиг (джиттер)
вокруг базового интервала:

```verum
mount core.async.timer.sleep;
mount core.context.standard.{Logger, Random};

async fn reload_with_jitter() using [Logger, Random] {
    loop {
        // 30 с ± 5 с джиттера
        let delay_ms = 30_000 + Random.int_range(-5_000, 5_000);
        sleep(delay_ms.millis()).await;
        reload_config().await;
    }
}
```

### Расписания cron {#cron-schedules}

`core.time.cron` (также реэкспортируется из `core.time`) предоставляет парсер и
вычислитель 5-полевых POSIX-выражений cron (`CronExpr`, `CronError`). Поля:
`minute hour day-of-month month day-of-week` с поддержкой `*`, литералов,
`a-b`, `a-b/s`, `*/s`, списков через запятую, регистронезависимых `JAN..DEC` и
`SUN..SAT`, а также стандартной семантики ИЛИ в стиле vixie-cron, когда
ограничены оба поля `day-of-month` и `day-of-week`.

```verum
mount core.async.future.Future;
mount core.async.timer.sleep;
mount core.context.standard.Clock;
mount core.time.{CronError, CronExpr, Duration};

/// Запускает `task` при каждом срабатывании 5-полевого UTC-выражения cron.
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

// Пример: каждые 5 минут в рабочие часы по будням (UTC)
// run_cron(&"*/5 8-18 * * MON-FRI", || sync_metrics()).await?;
```

`next_after_unix` раскладывает секунды Unix в UTC без обращения к базам данных
часовых поясов; сдвигайте `after_unix` на ваше локальное смещение UTC, если
расписание задано в местном времени. `core.time` также содержит `Rfc3339Time`
(`core.time.rfc3339`) для разбора и форматирования временных меток ISO 8601 /
RFC 3339 и `core.time.julian` для календарной арифметики юлианских дней.

### Высокоточное планирование {#high-precision-scheduling}

Для субмиллисекундных дедлайнов разрешение системных таймеров ОС слишком грубо.
Используйте цикл активного ожидания на базе `Instant` короткими сериями:

```verum
mount core.intrinsics.platform.spin_hint;
mount core.time.Instant;

fn spin_until(deadline: Instant) {
    while Instant.now() < deadline {
        spin_hint();
    }
}
```

Не запускайте цикл активного ожидания в общем рабочем потоке асинхронного
исполнителя — он лишит процессорного времени остальные задачи. Выносите его в
выделенный поток с помощью `core.async.task.spawn_blocking`.

### Управление множеством независимых дедлайнов {#managing-many-independent-deadlines}

Когда один планировщик отслеживает сотни или тысячи независимых дедлайнов
(например, таймауты по соединениям или очереди повторов), храните именованную
запись, реализующую `Ord`, в мин-куче с помощью
`core.collections.heap.{BinaryHeap, Reverse}` (кортежи не реализуют `Ord`, а
внутреннее поле `Reverse` является приватным — извлекайте его с помощью
`into_inner()`) и взводите один `sleep_until` для ближайшей записи:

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

Вставка нового дедлайна и извлечение следующего наступающего дедлайна выполняются
за `O(log n)` без порождения отдельной задачи-таймера на каждый ожидающий
элемент.

### Смотрите также {#see-also}

- **[time](/ru/docs/stdlib/time)** — `Duration`, `Instant`, `SystemTime`,
  `CronExpr`, `Rfc3339Time`.
- **[async → timers](/ru/docs/stdlib/async#timers)** — `sleep`,
  `sleep_until`, `timeout`, `TimerInterval`, `Debounce`, `Throttle`.
- **[Nursery](/ru/docs/cookbook/nursery)** — если ваше расписание порождает
  дочерние задачи.
