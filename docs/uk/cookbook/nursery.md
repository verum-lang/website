---
title: "Структурована конкурентність із nursery"
description: "Групування дочірніх задач, очікування їх завершення наприкінці блоку та перехоплення типізованих помилок."
locale: "uk"
canonicalId: "cookbook/nursery"
canonicalSha256: "5abafb6a451ae2f4"
slug: "/uk/docs/cookbook/nursery"
---

# Структурована конкурентність із `nursery` {#structured-concurrency-with-nursery}

**Nursery** групує дочірні задачі. Інтерпретатор очікує їх завершення
(`join`) при кожному виході з тіла, поки його локальні значення ще живі.
Дочірня задача може повідомити про типізований збій навколишньому блоку
`recover`.

Граматика `nursery` у Verum:

```ebnf
nursery_expr    = 'nursery' , [ nursery_options ] , block_expr , [ nursery_handlers ] ;
nursery_options = '(' , nursery_option , { ',' , nursery_option } , ')' ;
nursery_option  = 'timeout' , ':' , expression
                | 'on_error' , ':' , ( 'cancel_all' | 'wait_all' | 'fail_fast' )
                | 'max_tasks' , ':' , expression ;
nursery_handlers = nursery_cancel , [ nursery_recover ] | nursery_recover ;
nursery_cancel  = 'on_cancel' , block_expr ;
nursery_recover = 'recover' , recover_body ;
```

## Перехоплення збою дочірньої задачі {#recover-a-child-failure}

Виконавець і код, що його викликає, спільно використовують оголошення
`NurseryError`. Викликач перевіряє фактичне повідомлення та повертає `37`.

```verum
mount core.async.nursery.NurseryError;

async fn checked_step() -> Int {
    throw NurseryError.Panic("child 37")
}

public async fn recover_step() -> Int {
    nursery(on_error: wait_all) {
        spawn checked_step();
        0
    } recover |fault| {
        match fault {
            NurseryError.Panic(message) => if message == "child 37" { 37 } else { -1 },
            _ => -2,
        }
    }
}
```

## Параметри планування {#scheduling-options}

Цілочисельний тайм-аут задає бюджет у мілісекундах. Інтерпретатор
перевіряє монотонний дедлайн, коли дочірня задача поступається керуванням
(`yield`) або очікує роботу (`await`). Якщо час спливає, `nursery`
перериває незавершену роботу й чекає, поки вона завершиться. Дочірня
задача, яка обробляє переривання або блокує свій потік, може подовжити
це очікування. Інтерпретатор фіксує `max_tasks` і `on_error`. Їхню
поведінку планування описано в довіднику мови. [Параметри nursery](/uk/docs/language/async-concurrency#options)

## Обмежений паралелізм {#bounded-parallelism}

```verum
mount core.async.semaphore.AsyncSemaphore;
mount core.base.memory.Shared;
mount core.sync.mutex.Mutex;

async fn process_bounded<T, U, F>(
    items: List<T>,
    concurrency: Int,
    f: fn(T) -> F,
) -> Result<List<U>, Error>
where
    F: Future<Output = Result<U, Error>> + Send,
{
    let sem = Shared.new(AsyncSemaphore.new(concurrency));
    let out = Shared.new(Mutex.new(List.with_capacity(items.len())));

    nursery(on_error: cancel_all) {
        for item in items {
            let sem = sem.clone();
            let out = out.clone();
            spawn async move {
                let _permit = sem.get().acquire().await.unwrap();
                let r = f(item).await?;
                out.get().lock().unwrap().push(r);
                Result.Ok(())
            };
        }
    }

    let mut guard = out.get().lock().unwrap();
    let len = guard.len();
    Result.Ok(guard.drain(0, len).collect())
}

// Використання:
let results = process_bounded(urls, 16, |u| client.get(u)).await?;
```

`AsyncSemaphore` (`core.async.semaphore`) забезпечує неблокувальне обмеження
рівня паралелізму; `Mutex.lock()` (`core.sync.mutex`) є синхронним і захоплюється
лише після завершення `.await`. При нормальному виході `nursery` очікує
завершення дочірніх задач.

## Запуск у фоні з наглядом {#fire-and-forget-with-supervision}

Для довготривалих фонових задач, яким потрібна семантика перезапуску,
використовуйте `Supervisor` замість `nursery`:

`Supervisor` — це **протокол** без реалізатора в дереві; конкретним
реалізатором є `SupervisorHandle`. Функція запуску дочірньої задачі є
аргументом для `supervise`, а не полем її специфікації — `ChildSpec`
містить лише політику: `name`, `restart`, `shutdown_timeout_ms`,
`max_restarts`, `restart_window_secs`, `priority`.

```verum
mount core.async.future.Future;
mount core.async.poll.Poll;
mount core.async.waker.Context;
mount core.runtime.supervisor.{
    ChildSpec, SupervisorConfig, SupervisorError, SupervisorHandle,
};

type MetricsPublisher is {};
implement Send for MetricsPublisher {}
implement Future for MetricsPublisher {
    type Output = ();
    fn poll(&mut self, _cx: &mut Context) -> Poll<()> { Poll.Ready(()) }
}

type CacheSweeper is {};
implement Send for CacheSweeper {}
implement Future for CacheSweeper {
    type Output = ();
    fn poll(&mut self, _cx: &mut Context) -> Poll<()> { Poll.Ready(()) }
}

async fn main() -> Result<(), SupervisorError> {
    let sup = SupervisorHandle.root(SupervisorConfig.one_for_one("root"));

    sup.supervise(
        || MetricsPublisher {},
        ChildSpec.permanent("metrics-publisher")
            .with_restart_limits(5, 60),        // 5 перезапусків за 60 с
    ).await?;

    sup.supervise(
        || CacheSweeper {},
        ChildSpec.temporary("cache-sweeper"),
    ).await?;

    sup.shutdown().await
}
```

Наглядачі (`Supervisor`) розширюють семантику `nursery` політиками
перезапуску — дивіться [`stdlib/runtime`](/uk/docs/stdlib/runtime).

## Обробники {#handlers}

Використовуйте `recover |error| { ... }`, щоб обробити збій дочірньої
задачі. Тіло та його вираз відновлення мають повертати однаковий тип.
Кинутий `NurseryError` зберігає свій варіант і корисне навантаження.
Навколишня функція отримує збій, якщо `nursery` не має обробника
відновлення.

Передчасне повернення очікує завершення дочірніх задач перед звільненням
локальних значень. Зовнішнє скасування через `on_cancel` потребує
підтримки планувальника.

## Підводні камені {#pitfalls}

### Не звертайтеся за межі `nursery` по ресурси, якими він керує {#don-t-reach-outside-the-nursery-for-resources-it-manages}

`nursery` може скасувати задачу посеред виконання; звернення «назовні»
може залишити напівзбудований стан:

```verum
// Неправильно: `result` може містити неузгоджений частковий стан при скасуванні
let mut result = List.new();
nursery {
    for x in items { spawn async { result.push(transform(x).await); }; }
}
// (синтаксично відхилено: `result` використовується спільно зі змінюваністю без Mutex)

// Правильно: обмежити область видимості результату тілом nursery і блокувати м'ютекс після `.await`
let result = nursery {
    let m = Shared.new(Mutex.new(List.new()));
    for x in items {
        let m = m.clone();
        spawn async move {
            let v = transform(x).await;
            m.get().lock().unwrap().push(v);
        };
    }
    m
};
```

### Використовуйте `Supervisor` для перезапуску {#use-a-supervisor-for-restart}

Задачі `nursery` не перезапускаються у разі збою. Для довготривалих
сервісів, яким потрібно «якщо виконавець впав — запустити нового»,
використовуйте `SupervisorHandle`.

### `spawn` без `nursery` усе ще законний {#a-spawn-without-a-nursery-is-still-legal}

Окремий `spawn` без навколишнього `nursery` повертає `JoinHandle`, який
викликач має очікувати через `.await`. Це доречно для ситуативних
очікувань двох задач (`let h = spawn work(); ...; h.await;`) — але
унеможливлює гарантію того, що задача не переживе свого викликача.

### Вкладені `nursery` {#nesting-nurseries}

Внутрішній `nursery` очікує завершення власних дочірніх задач. Коли
дочірня задача створює власний `nursery`, зовнішня область видимості
очікує цю дочірню задачу як єдину задачу.

## Дивіться також {#see-also}

- **[async → nursery](/uk/docs/stdlib/async)** — повний API.
- **[runtime → supervision](/uk/docs/stdlib/runtime)** — `Supervisor`.
- **[language/async-concurrency](/uk/docs/language/async-concurrency)** —
  граматика та нормативний довідник.
- **[Стійкість](/uk/docs/cookbook/resilience)** — повторні спроби,
  запобіжники (circuit breakers) і перебірки поверх `nursery`.
- **[Канали](/uk/docs/cookbook/channels)** — для міжзадачної комунікації
  всередині `nursery`.
- **[Підручник з асинхронного конвеєра](/uk/docs/tutorials/async-pipeline)** —
  приклад продакшн-рівня.
