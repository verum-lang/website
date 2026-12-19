---
title: "Структурированная конкурентность с nursery"
description: "Группируйте дочерние задачи, дожидайтесь их завершения в конце блока и восстанавливайте типизированные сбои."
locale: "ru"
canonicalId: "cookbook/nursery"
canonicalSha256: "147cefc9c448dbda"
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
async fn process_bounded<T, U>(
    items: List<T>,
    concurrency: Int,
    f: fn(T) -> Future<Output = Result<U, Error>>,
) -> Result<List<U>, Error>
{
    let sem = Shared.new(Semaphore.new(concurrency));
    let out = Shared.new(Mutex.new(Vec.with_capacity(items.len())));

    nursery(on_error: cancel_all) {
        for item in items {
            let sem = sem.clone();
            let out = out.clone();
            spawn async move {
                let _permit = sem.acquire().await;
                let r = f(item).await?;
                out.lock().await.push(r);
                Result.Ok<(), Error>(())
            };
        }
    }

    Result.Ok(out.lock().await.drain().collect())
}

// Использование:
let results = process_bounded(urls, 16, |u| Http.get(u)).await?;
```

Семафор задаёт предел параллелизма. При нормальном выходе `nursery` дожидается завершения всех дочерних задач.

## Запуск и забывание с супервизией {#fire-and-forget-with-supervision}

Для долгоживущих фоновых задач, которым нужна семантика перезапуска, используйте
`Supervisor` вместо `nursery`:

`Supervisor` — это **протокол**, не имеющий реализатора в дереве исходников;
конкретным типом является `SupervisorHandle`. Функция запуска дочерней задачи
передаётся как аргумент в `supervise`, а не как поле в её спецификации — `ChildSpec`
содержит только политику: `name`, `restart`, `shutdown_timeout_ms`, `max_restarts`,
`restart_window_secs`, `priority`.

```verum
async fn main() using [Logger] {
    let sup = SupervisorHandle.root(SupervisorConfig.one_for_one("root"));

    sup.supervise(
        || publish_loop(),
        ChildSpec.permanent("metrics-publisher")
            .with_restart_limits(5, 60),        // 5 перезапусков за 60 с
    ).await?;

    sup.supervise(
        || cache_sweep_loop(),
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
let mut result = Vec.new();
nursery {
    for x in items { spawn async { result.push(transform(x).await); }; }
}
// (синтаксически отвергается: `result` разделяется по мутабельной ссылке без Mutex)

// Правильно: ограничьте область видимости результата телом nursery
let result = nursery {
    let m = Shared.new(Mutex.new(Vec.new()));
    for x in items {
        let m = m.clone();
        spawn async move { m.lock().await.push(transform(x).await); };
    }
    m
};
```

### Используйте `Supervisor` для перезапуска {#use-a-supervisor-for-restart}

Задачи в `nursery` не перезапускаются при сбое. Для долгоживущих сервисов,
которым нужно поведение «если обработчик упал — запусти новый», используйте
`Supervisor`.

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
