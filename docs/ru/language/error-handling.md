---
sidebar_position: 16
title: Обработка ошибок
description: "Документация Verum: Обработка ошибок."
locale: "ru"
canonicalId: "language/error-handling"
canonicalSha256: "319eef3518946566"
slug: "/ru/docs/language/error-handling"
---

# Обработка ошибок {#error-handling}

В Verum предусмотрена пятиуровневая защита от ошибок:

1. **Предотвращение типами** — типы-уточнения делают целые классы ошибок непредставимыми.
2. **Статическая верификация** — SMT доказывает обязательства до запуска программы.
3. **Явная обработка** — `Result<T, E>` и `Maybe<T>` являются обычными значениями.
4. **Отказоустойчивость** — супервизоры, перезапуск и предохранители (circuit breakers).
5. **Локализация паники** — `panic` как крайняя мера, изолированная от остальной системы.

## `Result<T, E>` {#result}

Канонический тип ошибки:

```verum
type Result<T, E> is
    | Ok(T)
    | Err(E);
```

### Проброс через `?` {#propagating-with}

```verum
fn load_config() -> Result<Config, Error> {
    let bytes = fs.read("config.toml")?;    // при Err — ранний возврат
    let text  = Text.from_utf8(&bytes)?;
    toml.parse(&text)
}
```

Оператор `?` разворачивает `Result.Ok` или `Maybe.Some`. Вне блока `try` в той же вызываемой функции сбой приводит к раннему возврату из ближайшей объемлющей функции или замыкания. Её тип возврата выбирает преобразование `FromResidual`. Поле записи, аргумент функции или аннотированная локальная переменная могут задавать ожидаемый тип для выражения, но они не меняют эту границу возврата.

Ограничение обратного вызова вроде `F: fn(Int) -> Result<Int, E>` задаёт тип ошибки замыкания `E` из выбранного вызова. Вложенный обратный вызов пробрасывает `?` через собственный тип результата.

Операцию восстановления может также задавать именованная обобщённая функция. Если дано `value: Result<T, ParseError>`, передача `recover<X>(ParseError) -> Result<X, FrameError>` в `value.or_else(recover)` выбирает `X = T` и даёт `Result<T, FrameError>`. Каждый параметр типа именованной функции должен однозначно определяться вызовом.

Когда операнд и тип возврата используют разные типы ошибок, `Result<_, F>` преобразуется в `Result<_, E>` через `E.from(error)` с ограничением `E: From<F>`. Проброс `Maybe.None` в `Result` требует `E: Default` и возвращает `Result.Err(E.default())`. И наоборот, проброс `Result.Err` в `Maybe` возвращает `Maybe.None` и отбрасывает ошибку. Используйте `ok_or` или `ok_or_else` перед `?`, когда отсутствующему значению нужна конкретная ошибка.

См. [таблицу преобразований стандартной библиотеки](/ru/docs/stdlib/base#controlflow-and-try) для контрактов `Try` и `FromResidual`.

### Сбор и разбиение результатов {#collecting-and-partitioning-results}

`collect_results` возвращает успешные значения по порядку и останавливается, как только встречает ошибку. `partition_results` потребляет весь вход и сохраняет исходный порядок внутри каждого из двух выходных списков.

```verum
mount core.base.iterator.IntoIterator;
mount core.base.result.{Result, collect_results, partition_results};
mount core.collections.list.List;

fn main() {
    let batch: List<Result<Int, Text>> = [Result.Ok(1), Result.Err("late")];
    match collect_results(batch.into_iter()) {
        Result.Err(message) => assert(message == "late"),
        Result.Ok(_) => panic("expected an error"),
    }

    let items: List<Result<Int, Text>> = [Result.Ok(3), Result.Err("bad"), Result.Ok(5)];
    let (values, errors) = partition_results(items.into_iter());
    assert(values.len() == 2 && values[0] == 3 && values[1] == 5);
    assert(errors.len() == 1 && errors[0] == "bad");
}
```

Пользовательские ленивые источники реализуют `core.base.iterator.ConsumingIterator`. Объявите его `Item` как `Result<T, E>`. Каждый вызов `into_next(self) -> Maybe<(Self.Item, Self)>` потребляет текущий курсор. Возвращайте `Maybe.Some((item, next_cursor))` для элемента и `Maybe.None` в конце. Это позволяет сборщику удерживать каждый элемент по мере продвижения или отбрасывания остатка курсора. Возвращаемая ссылка должна указывать на объект, время жизни которого превышает время жизни потреблённого курсора. Необязательный метод `remaining_lower_bound` даёт подсказку о вместимости и по умолчанию возвращает ноль.

## `throws` {#throws}

Некоторые функции объявляют типизированную границу ошибок:

```verum
fn parse_addr(s: Text) throws(ParseError | DnsError) -> Addr {
    let text_addr = validate_syntax(s)?;   // может выбросить ParseError
    resolve(text_addr)?                    // может выбросить DnsError
}
```

- `throws(E)` объявляет предполагаемые типы выбрасываемых ошибок. `throw` вне `try/recover` при отсутствующем или несовместимом объявлении `throws` сейчас выдаёт предупреждение. Эта аннотация сама по себе не гарантирует, что каждый сбой обработан.
- `throw ErrorValue` конструирует ошибку и выполняет её распространение.
- Несколько типов ошибок записываются как `throws(A | B | C)` — компилятор синтезирует сумму типов.

## `try` / `recover` / `finally` {#try-recover-finally}

Структурированная обработка ошибок:

```verum
try {
    risky_op()
} recover {
    Error.NotFound     => default_value(),
    Error.Timeout      => retry_op()?,
} finally {
    cleanup();
}
```

- `try` — блок, который может выбросить ошибку.
- `recover` — сопоставление с образцом по ошибке.
- `finally` — выполняется всегда (при успехе, сбое или раннем возврате).

Вариант в стиле замыкания:

```verum
try { risky_op() } recover |e| {
    log_error(&e);
    default_value()
}
```

Каждый обработчик восстановления владеет своими связываниями из паттерна. Они доступны в охранном условии (guard) и теле этого обработчика и недоступны в соседних обработчиках или после `recover`. Охранное условие должно иметь тип `Bool` независимо от того, выводится ли тип окружающего выражения или указан явно. Обработчик может затенять внешнее связывание, не заменяя его после выхода из обработчика.

Когда исключение покидает область видимости, очистка освобождает активных владельцев до того, как объемлющий обработчик получит исключение. Если синхронный деструктор `Drop.drop` выбрасывает явный `throw` при обычном выходе из области видимости — будь то скалярное значение или одноразовая владеемая запись, включая уничтожение `Heap<T>` и соседних элементов кортежа — выброшенное значение сохраняется через `try ... recover` как в исходных, так и в сериализованных образах VBC, в отличие от пакетов `PanicInfo` среды выполнения, порождаемых `panic(...)`. Именованные владеемые локальные переменные, переданные в `throw`, и владеемые связывания, захваченные в `recover`, уничтожаются ровно один раз. Если метод `Drop` выбрасывает исключение во время уже начавшейся раскрутки другого исключения, среда выполнения сообщает о вторичном сбое в стандартный поток ошибок, продолжает очистку и передаёт исходное исключение в `recover`.


### Вложенные вызываемые сущности и восстановление {#nested-callables-and-recovery}

Внутри блока `try` оператор `?` направляет сбой обработчику восстановления в этой же вызываемой сущности. Вложенная функция или замыкание имеет собственную область восстановления: объявление замыкания внутри внешнего `try` не заставляет внешний `recover` перехватывать `?` самого замыкания. Без локального `try` замыкание, возвращающее `Result`, возвращает свою ошибку вызывающему коду, в том числе при вызове после завершения окружающего `try`.

Блок `try` внутри замыкания обрабатывает сбои локально. Окружающая вызываемая сущность сохраняет собственный обработчик для последующих выражений. Если вызывающий код применяет `?` к возвращённому замыканием `Result` внутри собственного `try`, это отдельное распространение использует обработчик восстановления вызывающего кода.

## Предотвращение ошибок с помощью типов-уточнений {#preventing-errors-with-refinements}

Типы-уточнения делают целые категории ошибок недостижимыми:

```verum
fn divide(a: Int, b: Int { self != 0 }) -> Int { a / b }
```

Варианта `Err(DivByZero)` нет, потому что `b` не может быть нулём — вызов `divide` с `b`, который может оказаться нулём, является ошибкой типизации.

## Наблюдение (supervision) {#supervision}

Для долгоживущих конкурентных систем `SupervisorHandle` (реализующий протокол
`Supervisor` в `core.runtime.supervisor`) наблюдает за дочерними задачами и
перезапускает упавшие согласно стратегии `SupervisionStrategy`:

```verum
mount core.runtime.supervisor.{
    ChildSpec,
    SupervisorConfig,
    SupervisorError,
    SupervisorHandle,
};

async fn start_workers() -> Result<SupervisorHandle, SupervisorError> {
    let sup = SupervisorHandle.new(SupervisorConfig.one_for_one("workers"));
    sup.supervise(worker_loop, ChildSpec.permanent("worker")).await?;
    Result.Ok(sup)
}
```

Метод `supervise` принимает фабрику футур (`fn() -> F`), чтобы супервизор мог
создавать новую футуру при каждом перезапуске, в паре с `ChildSpec`,
настроенным стратегией `SupervisorRestartStrategy` (`Permanent`, `Transient`
или `Temporary`). Вызовите `sup.shutdown().await`, чтобы корректно остановить
супервизор и все наблюдаемые дочерние задачи.

Стратегии наблюдения (`SupervisionStrategy`):
- `OneForOne` — перезапустить только упавшую дочернюю задачу, оставив соседние работающими.
- `OneForAll` — перезапустить упавшую дочернюю задачу и все соседние с ней.
- `RestForOne` — перезапустить упавшую дочернюю задачу и все дочерние задачи, запущенные после неё.

## Предохранители (circuit breakers) {#circuit-breakers}

Для нестабильных внешних зависимостей:

```verum
let mut breaker = CircuitBreaker.new(CircuitBreakerConfig {
    failure_threshold:   5,
    reset_timeout_ms:    30_000,
    half_open_max_calls: 1,
});

// Предохранитель не оборачивает замыкания напрямую — проверяйте готовность перед вызовом.
// Он отвечает, разрешён ли вызов, и получает уведомление о его исходе.
async fn call_remote() -> Result<Data, Error> {
    if !breaker.is_call_allowed() {
        return Result.Err(Error.CircuitOpen);
    }
    match remote_api.fetch().await {
        Result.Ok(d)  => { breaker.record_success(); Result.Ok(d) }
        Result.Err(e) => { breaker.record_failure(); Result.Err(e) }
    }
}
```

`CircuitBreaker.with_defaults()` задаёт те же значения, что приведены выше. После `failure_threshold` последовательных сбоев предохранитель размыкается; `is_call_allowed` возвращает `false`, пока не пройдёт `reset_timeout_ms`, затем допускает `half_open_max_calls` пробных вызовов перед повторным замыканием.

Разделение решения и отчётности намеренно: предохранитель никогда не владеет футурой, поэтому одинаково работает для асинхронного вызова, блокирующего вызова или пакета, который вы подсчитываете сами.

## Повторные попытки {#retries}

Передайте политику по изменяемой ссылке и предоставьте функцию, создающую по одной футуре на попытку. Футура возвращает значение или ошибку этой попытки.

```verum
mount core.async.future.{ready, ReadyFuture};
mount core.base.result.Result;
mount core.runtime.recovery.{execute_with_retry, RecoveryRetryPolicy};

fn read_value() -> ReadyFuture<Result<Int, Text>> {
    ready(Result.Ok(73))
}

async fn read_with_retry(policy: &mut RecoveryRetryPolicy) -> Result<Int, Text> {
    execute_with_retry(policy, read_value).await
}
```

## `panic` и `assert` {#panic-and-assert}

```verum
assert(x > 0);
assert_eq(left, right);
panic("invariant violated");
```

- `assert(cond)` паникует, если `cond` ложно (или удаляется в релизных сборках при `@cfg(release)` + доказательстве `@verify(static)`).
- `panic(msg)` раскручивает текущую задачу. В наблюдаемом контексте супервизор решает, как отреагировать. Вне супервизора `panic` аварийно завершает процесс.

`unreachable()` и `todo()` — это паники с общепринятой семантикой.

## Не используйте panic для управления потоком выполнения {#don-t-use-panic-for-control-flow}

Паника предназначена для ситуаций «этого никогда не должно происходить». Используйте `Result` / `Maybe` для ситуаций «это может не удаться».

## Ошибки и `Drop` {#errors-and-drop}

Рассматривайте `Drop.drop` при проектировании API как безотказную очистку. Хотя явный `throw`, выброшенный при обычном синхронном уничтожении, распространяется к объемлющему обработчику `recover` (а вторичный сбой деструктора при раскрутке выводится в стандартный поток ошибок с сохранением первичного исключения), очистка, которая может закономерно завершиться сбоем, должна предоставлять явный метод `close()`, возвращающий `Result`, чтобы вызывающий код обрабатывал ошибки явно.

## Разбор на примере — композиция пяти уровней {#worked-example-composing-the-five-layers}

Отказоустойчивый клиент для нестабильного удалённого сервиса задействует каждый уровень в правильном порядке:

```verum
type Error is
    | InvalidInput(Text)
    | Upstream { status: Int, body: Text }
    | CircuitOpen
    | Exhausted;

type NonEmpty<T> is List<T> { self.len() > 0 };

async fn push_all(events: NonEmpty<Event>) -> Result<(), Error>
    using [Http, Logger]
{
    let mut breaker = CircuitBreaker.new(CircuitBreakerConfig {
        failure_threshold: 3, reset_timeout_ms: 10_000,
        half_open_max_calls: 1,
    });

    for ev in events.iter() {
        // Retry — это СВОБОДНАЯ функция, принимающая конфигурацию, а не метод
        // объекта `retry`: `execute_with_retry_config(f, config)` в
        // `core.async.spawn_with`. Она возвращается после `max_retries`, так что
        // ИСЧЕРПАНИЕ ПОПЫТОК — ЭТО `Err`; предиката `retry.exhausted()` нет,
        // а сами повторы происходят внутри.
        if !breaker.is_call_allowed() {
            return Result.Err(Error.CircuitOpen);
        }
        let outcome = execute_with_retry_config(
            || post_event(ev),
            RetryConfig.default(),
        );
        if outcome.is_ok() { breaker.record_success(); }
        else               { breaker.record_failure(); }

        match outcome {
            Result.Ok(_)  => Logger.info(&f"sent {ev.id}"),
            Result.Err(_) => return Result.Err(Error.Exhausted),
        }
    }
    Result.Ok(())
}
```

Уровень за уровнем:

1. **Предотвращение** — `events: NonEmpty<Event>` устраняет граничный случай пустого пакета на границе вызова.
2. **Верификация** — бюджет повторов хранится в `RetryConfig`, поэтому компилятор знает, что ветвь достижима только после исчерпания бюджета повторов.
3. **Обработка** — `Result` протягивается явно, без сокращений через `?`, которые скрыли бы сигнал разомкнутого предохранителя.
4. **Отказоустойчивость** — `CircuitBreaker` и `RetryConfig` компонуются; супервизор над этой функцией перезапустил бы её при панике.
5. **Локализация** — нигде нет `panic`; вызывающий код всегда получает типизированную ошибку `Error`.

См. **[Книга рецептов → отказоустойчивость](/ru/docs/cookbook/resilience)** о связывании дерева наблюдения вокруг этой функции.

## См. также {#see-also}

- **[Функции](/ru/docs/language/functions)** — `throws`, `ensures`, `requires`.
- **[Стандартная библиотека → base](/ru/docs/stdlib/base)** — `Result`, `Maybe`, типы ошибок.
- **[Верификация → контракты](/ru/docs/verification/contracts)** — как контракты превращают ошибки в обязательства времени компиляции.
- **[Книга рецептов → отказоустойчивость](/ru/docs/cookbook/resilience)** — повторные попытки + предохранитель + наблюдение в полном конвейере.
- **[Асинхронность и конкурентность](/ru/docs/language/async-concurrency)** — как структурированная конкурентность и отмена взаимодействуют с потоком ошибок.
