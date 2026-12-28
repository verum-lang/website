---
title: "Планування роботи з інтервалами та cron"
description: "Періодичні таймери (TimerInterval, Interval, AsyncInterval), розклади cron, джитер і купи дедлайнів."
locale: "uk"
canonicalId: "cookbook/scheduler"
canonicalSha256: "4aee94645c31b278"
slug: "/uk/docs/cookbook/scheduler"
---

# Планування роботи з інтервалами та cron {#scheduling-work-with-intervals-and-cron}

Періодична робота — пульси (heartbeats), опитування, скидання метрик і
календарні розклади — будується на трьох примітивах таймерів у `core.async`
та 5-польових виразах POSIX cron у `core.time.cron`:

| Примітив | Модуль | API тиків | Коли використовувати |
|---|---|---|---|
| `TimerInterval` | `core.async.timer` | `async fn tick(&mut self) -> Instant` | Асинхронні цикли та гілки `select`. |
| `Interval` | `core.async.interval` | `fn tick(&mut self) -> Int` (блокуючий) | Виділені потоки або блокуючі цикли, що відстежують пропущені періоди. |
| `AsyncInterval` | `core.async.interval` | `Stream<Item = ()>` (`interval(period)`) | Конвеєри потоків (комбінатори `StreamExt`). |
| `CronExpr` | `core.time.cron` | `parse(&Text)` + `next_after_unix(Int)` | Повторювані розклади за реальним настінним часом. |

## Швидкий старт {#quick-start}

Розберіть 5-польовий вираз POSIX cron за допомогою `CronExpr.parse` і обчисліть
послідовні заплановані часові мітки через `next_after_unix`:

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

### Базовий асинхронний цикл тиків {#basic-async-tick-loop}

Використовуйте `TimerInterval` (`core.async.timer`, також повторно експортований із
`core.async`) для неблокуючих періодичних циклів:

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

`TimerInterval.tick().await` повертає дедлайн `Instant`, у який спрацював
тик, і зсуває наступний дедлайн на `period`. Використовуйте
`TimerInterval.immediate(period)`, якщо перший тик має спрацювати негайно,
і `ticker.reset()`, щоб перезапустити ритм від поточного моменту.

### Обробка пропущених тиків (блокуючий `Interval`) {#handling-missed-ticks-blocking-interval}

Коли ви виконуєте код у виділеному блокуючому потоці — або коли потрібно точно
знати, скільки періодів минуло, поки цикл був зайнятий — використовуйте
блокуючий `Interval` із `core.async.interval`. Його `tick()` є синхронним і
повертає кількість минулих періодів (`Int`): `1`, якщо вчасно, або більше `1`,
якщо викликаючий код відстав.

Сетера `set_missed_tick_behavior` немає; викликач сам безпосередньо вирішує,
чи пропустити накопичене відставання, відтворити кожен пропущений період, чи
перезапустити ритм за допомогою `reset()`:

```verum
mount core.async.interval.Interval;

fn run_blocking_poller() {
    let mut ticker = Interval.new(100.millis());
    loop {
        let elapsed = ticker.tick();    // 1, якщо вчасно; >1, якщо є відставання
        if elapsed > 1 {
            // Пропустити відставання (обробити раз), відтворити `elapsed` тиків
            // у циклі для event-sourcing або перезапустити розклад відтепер:
            ticker.reset();
        }
        poll_once();
    }
}
```

Для потокових комбінаторів `core.async.interval.{interval, interval_ms}`
повертає `AsyncInterval`, що реалізує `Stream<Item = ()>`.

### Одночасне виконання кількох розкладів {#running-several-schedules-concurrently}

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

### Із сигналом зупинки {#with-a-stop-signal}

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
            _ = sleep(50.millis()).await => continue,   // швидка перевірка прапорця
        }
    }
}
```

### Таймери з джитером {#jittered-timers}

Ефект «громового стада» (коли багато клієнтів перезавантажуються одночасно)
перевантажує сервери нижче за потоком. Додавайте випадковий джитер навколо
базового інтервалу:

```verum
mount core.async.timer.sleep;
mount core.context.standard.{Logger, Random};

async fn reload_with_jitter() using [Logger, Random] {
    loop {
        // 30 с ± 5 с джитеру
        let delay_ms = 30_000 + Random.int_range(-5_000, 5_000);
        sleep(delay_ms.millis()).await;
        reload_config().await;
    }
}
```

### Розклади cron {#cron-schedules}

`core.time.cron` (також повторно експортований із `core.time`) надає парсер і
обчислювач 5-польових виразів POSIX cron (`CronExpr`, `CronError`). Поля:
`minute hour day-of-month month day-of-week`; підтримуються `*`, літерали,
`a-b`, `a-b/s`, `*/s`, списки через кому, регістронезалежні `JAN..DEC` та
`SUN..SAT`, а також стандартна семантика АБО vixie-cron, коли обмежені і день
місяця, і день тижня.

```verum
mount core.async.future.Future;
mount core.async.timer.sleep;
mount core.context.standard.Clock;
mount core.time.{CronError, CronExpr, Duration};

/// Запускає `task` на кожне спрацьовування 5-польового UTC-виразу cron.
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

// Приклад: кожні 5 хвилин у робочі години будніх днів (UTC)
// run_cron(&"*/5 8-18 * * MON-FRI", || sync_metrics()).await?;
```

`next_after_unix` розкладає Unix-секунди в UTC без звернень до бази часових
поясів; зсуньте `after_unix` на ваше локальне зміщення UTC, якщо розклад
задано в місцевому часі. `core.time` також містить `Rfc3339Time`
(`core.time.rfc3339`) для розбору й форматування міток часу ISO 8601 / RFC 3339
та `core.time.julian` для календарної арифметики юліанських днів.

### Високоточне планування {#high-precision-scheduling}

Для субмілісекундних дедлайнів роздільна здатність таймера ОС занадто груба.
Використовуйте цикл очікування (spin loop) на базі `Instant` короткими серіями:

```verum
mount core.intrinsics.platform.spin_hint;
mount core.time.Instant;

fn spin_until(deadline: Instant) {
    while Instant.now() < deadline {
        spin_hint();
    }
}
```

Не запускайте цикл активного очікування на спільному робочому потоці
асинхронного виконавця — це позбавить процесорного часу інші завдання.
Виносьте його у виділений потік через `core.async.task.spawn_blocking`.

### Керування багатьма незалежними дедлайнами {#managing-many-independent-deadlines}

Коли один планувальник відстежує сотні або тисячі незалежних дедлайнів
(наприклад, тайм-аути окремих з'єднань або черги повторних спроб), зберігайте
іменований запис, що реалізує `Ord`, у мінімальній купі за допомогою
`core.collections.heap.{BinaryHeap, Reverse}` (кортежі не реалізують
`Ord`, а внутрішнє поле `Reverse` є приватним — витягайте його за допомогою
`into_inner()`) і заводьте один `sleep_until` на найближчий запис:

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

Додавання нового дедлайну та витягнення найближчого за терміном виконуються за
`O(log n)`, без породження окремого завдання-таймера на кожен елемент у черзі.

### Дивіться також {#see-also}

- **[time](/uk/docs/stdlib/time)** — `Duration`, `Instant`, `SystemTime`,
  `CronExpr`, `Rfc3339Time`.
- **[async → таймери](/uk/docs/stdlib/async#timers)** — `sleep`,
  `sleep_until`, `timeout`, `TimerInterval`, `Debounce`, `Throttle`.
- **[Nursery](/uk/docs/cookbook/nursery)** — якщо ваш планувальник породжує
  дочірні завдання.
