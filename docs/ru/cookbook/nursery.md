---
title: "Структурированная конкурентность с nursery"
description: "Группируйте дочерние задачи, дожидайтесь их завершения в конце блока и восстанавливайте типизированные сбои."
locale: "ru"
canonicalId: "cookbook/nursery"
canonicalSha256: "5abafb6a451ae2f4"
slug: "/ru/docs/cookbook/nursery"
---

# Структурированная конкурентность с `nursery` {#structured-concurrency-with-nursery}

Блок **`nursery`** группирует дочерние задачи. Интерпретатор дожидается их завершения
при любом выходе из тела блока, пока его локальные значения ещё живы. Дочерняя
задача может сообщить о типизированном сбое окружающему блоку `recover`.

Грамматика `nursery` в Verum:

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

## Восстановление после сбоя дочерней задачи {#recover-a-child-failure}

Исполнитель и его вызывающий код разделяют объявление `NurseryError`. Вызывающий
проверяет фактическое сообщение и возвращает `37`.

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

## Опции планирования {#scheduling-options}

Целочисленный `timeout` задаёт бюджет времени в миллисекундах. Интерпретатор
проверяет монотонный дедлайн, когда дочерняя задача уступает управление или ожидает
операцию. Если время истекает, `nursery` прерывает незавершённую работу и ждёт
её завершения. Дочерняя задача, которая обрабатывает прерывание или блокирует свой
поток, может продлить это ожидание. Интерпретатор сохраняет `max_tasks` и
`on_error`. Их поведение при планировании описано в справочнике языка: [Опции nursery](/ru/docs/language/async-concurrency#options).

## Ограниченный параллелизм {#bounded-parallelism}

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

// Использование:
let results = process_bounded(urls, 16, |u| client.get(u)).await?;
```

`AsyncSemaphore` (`core.async.semaphore`) задаёт неблокирующий предел
параллелизма; `Mutex.lock()` (`core.sync.mutex`) синхронен и захватывается
только после завершения `.await`. При нормальном выходе `nursery` дожидается
завершения всех дочерних задач.

## Запуск и забывание с супервизией {#fire-and-forget-with-supervision}

Для долгоживущих фоновых задач, которым нужна семантика перезапуска, используйте
`Supervisor` вместо `nursery`:

`Supervisor` — это **протокол**, не имеющий реализатора в дереве исходников;
конкретным типом является `SupervisorHandle`. Функция запуска дочерней задачи
передаётся как аргумент в `supervise`, а не как поле в её спецификации — `ChildSpec`
содержит только политику: `name`, `restart`, `shutdown_timeout_ms`, `max_restarts`,
`restart_window_secs`, `priority`.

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
            .with_restart_limits(5, 60),        // 5 перезапусков за 60 с
    ).await?;

    sup.supervise(
        || CacheSweeper {},
        ChildSpec.temporary("cache-sweeper"),
    ).await?;

    sup.shutdown().await
}
```

Супервизоры расширяют семантику `nursery` политиками перезапуска — см.
[`stdlib/runtime`](/ru/docs/stdlib/runtime).

## Обработчики {#handlers}

Используйте `recover |error| { ... }` для обработки сбоя дочерней задачи. Тело
и выражение восстановления должны возвращать один и тот же тип. Выброшенная
ошибка `NurseryError` сохраняет свой вариант и полезную нагрузку. Окружающая
функция получает сбой, если у `nursery` нет обработчика восстановления.

Ранний возврат ожидает завершения дочерних задач перед освобождением локальных
значений. Внешняя отмена через `on_cancel` требует поддержки со стороны планировщика.

## Подводные камни {#pitfalls}

### Не обращайтесь за пределы nursery к ресурсам, которыми она управляет {#don-t-reach-outside-the-nursery-for-resources-it-manages}

Блок `nursery` может отменить задачу на полпути; обращение «наружу» способно
оставить частично построенное состояние:

```verum
// Неправильно: `result` может содержать несогласованное частичное состояние при отмене
let mut result = List.new();
nursery {
    for x in items { spawn async { result.push(transform(x).await); }; }
}
// (синтаксически отвергается: `result` разделяется по мутабельной ссылке без Mutex)

// Правильно: ограничьте область видимости результата телом nursery и захватывайте мьютекс после `.await`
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

### Используйте `Supervisor` для перезапуска {#use-a-supervisor-for-restart}

Задачи в `nursery` не перезапускаются при сбое. Для долгоживущих сервисов,
которым нужно поведение «если обработчик упал — запусти новый», используйте
`SupervisorHandle`.

### `spawn` без `nursery` по-прежнему допустим {#a-spawn-without-a-nursery-is-still-legal}

Голый `spawn` без объемлющего `nursery` возвращает `JoinHandle`, который
вызывающий код должен дождаться через `.await`. Это корректно для ситуативного
объединения двух задач (`let h = spawn work(); ...; h.await;`) — но не позволяет
гарантировать, что задача не переживёт своего вызывающего.

### Вложенные блоки nursery {#nesting-nurseries}

Внутренний `nursery` дожидается собственных дочерних задач. Когда дочерняя задача
создаёт собственный `nursery`, внешняя область ждёт эту дочернюю задачу как единую задачу.

## См. также {#see-also}

- **[async → nursery](/ru/docs/stdlib/async)** — полный API.
- **[runtime → supervision](/ru/docs/stdlib/runtime)** — `Supervisor`.
- **[language/async-concurrency](/ru/docs/language/async-concurrency)** —
  грамматика и нормативный справочник.
- **[Отказоустойчивость](/ru/docs/cookbook/resilience)** — повторные попытки,
  автоматические выключатели и изоляция (bulkheads) поверх `nursery`.
- **[Каналы](/ru/docs/cookbook/channels)** — для межзадачной коммуникации
  внутри `nursery`.
- **[Руководство по асинхронному конвейеру](/ru/docs/tutorials/async-pipeline)** —
  пример, близкий к промышленной эксплуатации.
