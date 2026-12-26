---
sidebar_position: 16
title: Обробка помилок
description: "Документація Verum: Обробка помилок."
locale: "uk"
canonicalId: "language/error-handling"
canonicalSha256: "319eef3518946566"
slug: "/uk/docs/language/error-handling"
---

# Обробка помилок {#error-handling}

Verum має п'ятирівневий захист від помилок:

1. **Запобігання типами** — типи-уточнення роблять цілі класи помилок непредставними.
2. **Статична верифікація** — SMT доводить зобов'язання до часу виконання.
3. **Явна обробка** — `Result<T, E>` і `Maybe<T>` є звичайними значеннями.
4. **Відмовостійкість** — супервізія, перезапуск, автоматичні вимикачі (circuit breakers).
5. **Ізоляція паніки** — `panic` як крайній захід, ізольований.

## `Result<T, E>` {#result}

Канонічний тип помилки:

```verum
type Result<T, E> is
    | Ok(T)
    | Err(E);
```

### Поширення за допомогою `?` {#propagating-with}

```verum
fn load_config() -> Result<Config, Error> {
    let bytes = fs.read("config.toml")?;    // при Err — достроковий вихід
    let text  = Text.from_utf8(&bytes)?;
    toml.parse(&text)
}
```

`?` розгортає `Result.Ok` або `Maybe.Some`. Поза блоком `try` у тій самій функції чи замиканні збій достроково повертається з найближчої охопної функції або замикання. Її тип повернення визначає перетворення `FromResidual`. Поле запису, аргумент функції або анотована локальна змінна можуть задавати очікуваний тип для виразу; вони не змінюють цю межу повернення.

Обмеження зворотного виклику, наприклад `F: fn(Int) -> Result<Int, E>`, визначає тип помилки замикання `E` з обраного виклику. Вкладений зворотний виклик поширює `?` через власний тип результату.

Іменована узагальнена функція також може задавати операцію відновлення. Якщо маємо `value: Result<T, ParseError>`, передавання `recover<X>(ParseError) -> Result<X, FrameError>` до `value.or_else(recover)` обирає `X = T` і дає `Result<T, FrameError>`. Кожен параметр типу іменованої функції має визначатися викликом.

Коли операнд і тип повернення використовують різні типи помилок, `Result<_, F>` поширюється в `Result<_, E>` через `E.from(error)` з обмеженням `E: From<F>`. Поширення `Maybe.None` у `Result` вимагає `E: Default` і повертає `Result.Err(E.default())`. Навпаки, поширення `Result.Err` у `Maybe` повертає `Maybe.None` та відкидає помилку. Використовуйте `ok_or` або `ok_or_else` перед `?`, коли відсутнє значення потребує конкретної помилки.

Див. [таблицю перетворень стандартної бібліотеки](/uk/docs/stdlib/base#controlflow-and-try) щодо контрактів `Try` та `FromResidual`.

### Збирання та розділення результатів {#collecting-and-partitioning-results}

`collect_results` повертає успішні значення в початковому порядку і зупиняється, щойно натрапляє на помилку. `partition_results` споживає весь вхід і зберігає початковий порядок у кожному з двох вихідних списків.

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

Власні ліниві джерела реалізують `core.base.iterator.ConsumingIterator`. Оголосіть його `Item` як `Result<T, E>`. Кожен виклик `into_next(self) -> Maybe<(Self.Item, Self)>` споживає поточний курсор. Повертайте `Maybe.Some((item, next_cursor))` для чергового елемента та `Maybe.None` наприкінці. Це дає збирачу змогу утримувати кожен елемент, просуваючи або відкидаючи решту курсора. Повернуте посилання повинне мати референт, який живе довше за спожитий курсор. Необов'язковий метод `remaining_lower_bound` надає підказку щодо місткості й типово повертає нуль.

## `throws` {#throws}

Деякі функції оголошують типізовану межу помилок:

```verum
fn parse_addr(s: Text) throws(ParseError | DnsError) -> Addr {
    let text_addr = validate_syntax(s)?;   // може викинути ParseError
    resolve(text_addr)?                    // може викинути DnsError
}
```

- `throws(E)` оголошує очікувані типи викинутих помилок. `throw` поза `try/recover` із відсутнім або несумісним оголошенням `throws` наразі видає попередження. Ця анотація не встановлює, що кожен збій оброблено.
- `throw ErrorValue` конструює та поширює помилку.
- Кілька типів помилок записуються як `throws(A | B | C)` — компілятор синтезує сумарний тип.

## `try` / `recover` / `finally` {#try-recover-finally}

Структурована обробка помилок:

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

- `try` — блок, який може викидати помилку.
- `recover` — зіставлення зі зразком над помилкою.
- `finally` — виконується завжди (успіх, збій або достроковий вихід).

Варіант у стилі замикання:

```verum
try { risky_op() } recover |e| {
    log_error(&e);
    default_value()
}
```

Кожен обробник відновлення володіє власними зв'язуваннями зразка. Вони доступні в охоронній умові (guard) та тілі цього обробника і недоступні в сусідніх обробниках чи після `recover`. Охоронна умова повинна мати тип `Bool` незалежно від того, чи тип навколишнього виразу виводиться, чи анотований. Обробник може затіняти зовнішнє зв'язування, не змінюючи його після завершення обробника.

Коли виняток залишає область видимості, очищення вивільняє живих власників до того, як охопний обробник отримає виняток. Якщо синхронний деструктор `Drop.drop` викидає явний `throw` під час звичайного виходу з області видимості — скалярне значення або одноразово володіваний запис, включно зі знищенням `Heap<T>` і сусідніх елементів кортежу — викинуте значення зберігається крізь `try ... recover` як у вихідних, так і в серіалізованих образах VBC, окремо від пакетів `PanicInfo` середовища виконання, які породжує `panic(...)`. Іменовані володівані локальні змінні, передані в `throw`, і володівані зв'язування, захоплені в `recover`, знищуються рівно один раз. Якщо метод `Drop` викидає виняток під час уже розпочатого розкручування попереднього винятку, середовище виконання повідомляє про вторинний збій у стандартний потік помилок (`stderr`), продовжує очищення і доставляє початковий виняток до `recover`.

### Вкладені функції та відновлення {#nested-callables-and-recovery}

Усередині блоку `try` оператор `?` спрямовує збій до обробника відновлення в цій самій функції. Вкладена функція або замикання має власну область відновлення: оголошення замикання всередині зовнішнього `try` не змушує зовнішній `recover` обробляти власний `?` цього замикання. Без локального `try` замикання, що повертає `Result`, повертає свою помилку викликачу, зокрема й тоді, коли викликається вже після завершення навколишнього `try`.

`try` усередині замикання обробляє збої локально. Навколишня функція зберігає власний обробник для подальших виразів. Якщо викликач застосовує `?` до повернутого замиканням `Result` усередині власного `try`, це окреме поширення використовує обробник відновлення викликача.

## Запобігання помилкам за допомогою типів-уточнень {#preventing-errors-with-refinements}

Типи-уточнення роблять цілі категорії помилок недосяжними:

```verum
fn divide(a: Int, b: Int { self != 0 }) -> Int { a / b }
```

Варіанта `Err(DivByZero)` немає, оскільки `b` не може дорівнювати нулю — виклик `divide` із `b`, яке може бути нулем, є помилкою типізації.

## Супервізія {#supervision}

Для довготривалих конкурентних систем `SupervisorHandle` (що реалізує протокол
`Supervisor` у `core.runtime.supervisor`) наглядає за дочірніми завданнями й
перезапускає ті, що зазнали збою, згідно з `SupervisionStrategy`:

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

`supervise` приймає фабрику футур (`fn() -> F`), щоб супервізор міг
створювати нову футуру під час кожного перезапуску, у парі з `ChildSpec`,
налаштованим через `SupervisorRestartStrategy` (`Permanent`, `Transient`
або `Temporary`). Викликайте `sup.shutdown().await`, щоб коректно зупинити
супервізор і всі піднаглядні дочірні завдання.

Стратегії супервізії (`SupervisionStrategy`):
- `OneForOne` — перезапустити лише дочірнє завдання, що зазнало збою, залишивши сусідні працювати.
- `OneForAll` — перезапустити дочірнє завдання, що зазнало збою, та всі сусідні.
- `RestForOne` — перезапустити дочірнє завдання, що зазнало збою, та всі запущені після нього.

## Автоматичні вимикачі (Circuit breakers) {#circuit-breakers}

Для нестабільних зовнішніх залежностей:

```verum
let mut breaker = CircuitBreaker.new(CircuitBreakerConfig {
    failure_threshold:   5,
    reset_timeout_ms:    30_000,
    half_open_max_calls: 1,
});

// Вимикач не обгортає замикання напряму — перевіряйте готовність перед викликом.
// Він відповідає, чи дозволено виклик, і отримує повідомлення про його результат.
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

`CircuitBreaker.with_defaults()` — те саме, але з наведеними вище значеннями. Після `failure_threshold` послідовних збоїв вимикач розмикається; `is_call_allowed` повертає `false`, доки не мине `reset_timeout_ms`, після чого пропускає `half_open_max_calls` пробних викликів, перш ніж знову замкнутися.

Розділення рішення та звітування є навмисним: вимикач ніколи не володіє футурою, тому він однаково працює для асинхронного виклику, блокувального виклику або пакету, який ви підраховуєте самостійно.

## Повторні спроби {#retries}

Передайте політику за змінним посиланням і надайте функцію, яка створює одну футуру на кожну спробу. Футура повертає значення або помилку цієї спроби.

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

## `panic` та `assert` {#panic-and-assert}

```verum
assert(x > 0);
assert_eq(left, right);
panic("invariant violated");
```

- `assert(cond)` панікує, якщо `cond` є хибним (або вилучається в релізних збірках за допомогою `@cfg(release)` + доведення `@verify(static)`).
- `panic(msg)` розкручує поточне завдання. У контексті під супервізією супервізор вирішує, як реагувати. Поза супервізором `panic` аварійно завершує процес.

`unreachable()` та `todo()` — це паніки зі звичайною семантикою.

## Не використовуйте `panic` для керування потоком виконання {#don-t-use-panic-for-control-flow}

Паніка призначена для ситуацій «цього ніколи не має статися». Використовуйте `Result` / `Maybe` для «це може не вдатися».

## Помилки та `Drop` {#errors-and-drop}

Під час проєктування API трактуйте `Drop.drop` як безвідмовне очищення. Хоча явний `throw`, викинутий під час звичайного синхронного знищення, поширюється до охопного обробника `recover` (а вторинний збій деструктора під час розкручування повідомляється в стандартний потік помилок зі збереженням первинного винятку), очищення, що може закономірно зазнати невдачі, має надавати явний метод `close()`, який повертає `Result`, щоб викликач обробляв помилки явно.

## Розібраний приклад — поєднання п'яти рівнів {#worked-example-composing-the-five-layers}

Відмовостійкий клієнт для нестабільного віддаленого сервісу залучає кожен рівень у правильному порядку:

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
        // Повторна спроба — це ВІЛЬНА функція, що приймає конфігурацію, а не метод
        // на об'єкті `retry`: `execute_with_retry_config(f, config)` у
        // `core.async.spawn_with`. Вона повертається після `max_retries`, тож
        // ВИЧЕРПАННЯ СПРОБ Є `Err` — немає предиката `retry.exhausted()`,
        // який можна опитувати, а самі повтори відбуваються всередині.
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

Рівень за рівнем:

1. **Запобігання** — `events: NonEmpty<Event>` усуває крайній випадок порожнього пакету на межі виклику.
2. **Верифікація** — бюджет повторних спроб міститься в `RetryConfig`, тож компілятор знає, що гілка досяжна лише після вичерпання бюджету спроб.
3. **Обробка** — `Result` проводиться наскрізно, без скорочень через `?`, які б приховали сигнал розімкнутого вимикача.
4. **Відмовостійкість** — `CircuitBreaker` та `RetryConfig` компонуються; супервізор над цією функцією перезапустив би її у разі паніки.
5. **Ізоляція** — ніде немає `panic`; викликач завжди отримує типізований `Error`.

Див. **[Кулінарна книга → відмовостійкість](/uk/docs/cookbook/resilience)** щодо побудови дерева супервізії навколо цієї функції.

## Див. також {#see-also}

- **[Функції](/uk/docs/language/functions)** — `throws`, `ensures`, `requires`.
- **[Stdlib → base](/uk/docs/stdlib/base)** — `Result`, `Maybe`, типи помилок.
- **[Верифікація → контракти](/uk/docs/verification/contracts)** — як контракти перетворюють помилки на зобов'язання часу компіляції.
- **[Кулінарна книга → відмовостійкість](/uk/docs/cookbook/resilience)** — повторні спроби + автоматичний вимикач + супервізія в повному конвеєрі.
- **[Async і конкурентність](/uk/docs/language/async-concurrency)** — як структурована конкурентність і скасування взаємодіють із потоком помилок.
