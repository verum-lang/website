---
sidebar_position: 1
title: async
description: Фьючерсы, задачи, каналы, потоки, таймеры, nursery, select, параллельные помощники.
status: partial
status_detail: "Покрытие соответствия различается по API и бэкендам. Некоторые асинхронные программы компилируются и выполняются нативно, однако это не гарантирует паритета для каждого исполнителя, дедлайна, пути отмены или очистки ресурсов. Последовательность вызовов LocalExecutor, предписанная на этой странице, паникует, как только появляется задача для исполнения, а block_on также завершается ошибкой; при этом spawn с последующим ожиданием дескриптора работает — см. раздел LocalExecutor."
locale: "ru"
canonicalId: "stdlib/async"
canonicalSha256: "1702f2246259f528"
slug: "/ru/docs/stdlib/async"
---

# `core.async` — Асинхронное выполнение {#core-async-asynchronous-execution}

**Проверки бэкендов:** проверки HTTP в интерпретаторе охватывают
бинарные ответы, дедлайны заголовков, отмену до начала чтения и общий
дедлайн для медленно поступающих заголовков. Тот же полный путь HTTP не прошёл нативную AOT-валидацию. Нативные проверки охватывают
успешное выполнение энергичных обработчиков, типизированные ошибки и
перехваченные паники; они не доказывают общую корректность отмены или
очистки ресурсов. См.
[энергичное вычисление async](/ru/docs/language/async-concurrency#async-functions)
и [время жизни стражей](/ru/docs/language/async-concurrency#mutex-rwlock).

Полный инструментарий для асинхронного программирования в **Ring 3 (`runtime`)**:
протокол `Future`, исполнители (executors), каналы, асинхронные потоки (streams),
таймеры и интервалы, структурированная конкурентность (`nursery`), гонки (`select`),
протоколы асинхронного ввода-вывода, барьеры паники, диагностика,
автоматические выключатели (circuit breakers), политики повторных попыток и
вспомогательные средства параллельного выполнения.

## Выбор асинхронного примитива {#choosing-an-async-primitive}

Начинайте с высокоуровневого примитива, подходящего под ваш паттерн координации; спускайтесь к `Poll<T>` и `Waker` ниже только при реализации собственных фьючерсов или потоков.

| Задача | Используйте | Модуль |
|---|---|---|
| Одиночная асинхронная операция | `async fn` + `.await` | Встроенная возможность языка + `core.async.future` |
| Конкурентные дочерние задачи, ограниченные областью видимости | `nursery { ... }` / `NurseryErrorBehavior` | `core.async.nursery` |
| Отсоединённая фоновая задача | `spawn` + `JoinHandle<T>` | `core.async.task`, `core.async.spawn_with` |
| Передача сообщений «точка-точка» (MPSC / с ограничением) | `channel` / `Sender` / `Receiver` | `core.async.channel` |
| Рассылка событий «один ко многим» | `BroadcastChannel` / `LagPolicy` | `core.async.broadcast` |
| Гонка нескольких асинхронных веток | `select { ... }` / `Either<A, B>` | `core.async.select` |
| Асинхронная последовательность значений | `Stream` / `AsyncIterator` | `core.async.stream`, `core.async.async_iterator` |
| Ограничение числа одновременных операций | `Semaphore` / `SemaphorePermit` | `core.async.semaphore` |
| Сон, таймаут или периодический тик | `sleep`, `timeout`, `Interval`, `Backoff` | `core.async.timer`, `core.async.interval`, `core.async.backoff` |
| Изоляция паник внутри явного фьючерса | `panic_safe(future)` | `core.async.panic_fence` |

## Быстрый старт {#quick-start}

Пишите `async fn` и `.await` напрямую либо собирайте типизированные конечные автоматы `Poll<T>` при реализации собственных фьючерсов:

```verum
mount core.async.poll.Poll;

async fn compute(x: Int) -> Int {
    x * 2
}

async fn main() {
    let doubled = compute(21).await;
    assert_eq(doubled, 42);

    let ready: Poll<Int> = Poll.Ready(doubled);
    assert(ready.is_ready());
}
```

## Статус модулей {#module-status}

Каждый модуль `core.async.*` снабжён явным статусом соответствия,
описывающим измеренное покрытие и область поддержки бэкендов для каждой
поверхности API. Статус представляет собой таблицу истинности для публичного
API модуля по результатам прогонов `core-tests/async/<module>/` как под
`verum test --interp` (интерпретатор VBC (байткод Verum) Уровня 0), так и под
`verum test --aot` (LLVM AOT Уровня 1, `--test-threads 1`).

| Статус | Значение |
|---|---|
| **complete** | Всё, чего требует **stable**, плюс уровень покрытия, заданный в реестре соответствия для высшей оценки: алгебраические законы закреплены property-тестами, межмодульная интеграция в stdlib проверена, а замечания аудита модуля устранены или направлены в соответствующие задачи. Завершённость также требует сквозных проверок как в интерпретаторе, так и в нативном AOT-бэкенде; статус **stable** сам по себе этого не гарантирует. |
| **stable** | Покрытый набор тестов проходит в интерпретаторе. Нативное покрытие должно указываться отдельно; данный статус не означает паритета бэкендов. См. [общее соглашение о статусах](./status-convention.md#status-keywords). |
| **partial** | Измерено покрытие лишь для подмножества API. Перед использованием изучите ограничения конкретных бэкендов; один лишь проходящий или неигнорируемый тест не является гарантией пригодности для продакшена. |
| **regression-only** | Модуль заблокирован дефектами вышестоящих уровней stdlib или языка. Тесты публичного API не проходят; только регрессионные тесты с пометкой `@ignore` фиксируют известные формы сбоев. Избегайте использования в продакшене. |
| **undocumented** | Документация в этом справочнике является авторитетной, но модуль не проведён через набор тестов соответствия `core-tests/`; для подробностей поведения во время выполнения обращайтесь к объявлениям в исходном коде. |
| **unverified** | Набор тестов соответствия не запускался для этого модуля, поэтому ни одна запись в этой строке не является измерением. В отличие от **undocumented**, модуль включён в `core-tests/`, но в реестре соответствия не зафиксировано ни одного результата. |

| Модуль | Статус | Набор тестов соответствия |
|---|---|---|
| `poll.vr`          | **partial** | [core-tests/async/poll](https://github.com/verum-lang/verum/tree/main/core-tests/async/poll) — модульные, property-, интеграционные тесты и регрессионные тесты-ограничители покрывают двухсостоянную алгебру. |
| `waker.vr` | **partial** | [core-tests/async/waker](https://github.com/verum-lang/verum/tree/main/core-tests/async/waker) — `Waker.will_wake` сравнивает адрес данных и два обратных вызова пробуждения. Клон равен своему источнику. Два независимо сконструированных значения `noop_waker()` могут сравниваться как неравные в интерпретаторе. |
| `future.vr`        | **partial**  | [core-tests/async/future](https://github.com/verum-lang/verum/tree/main/core-tests/async/future) — конструирование, варианты `SelectResult` и взаимодействие с `Maybe`. Самостоятельно продвигающиеся фьючерсы могут возвращать владеемое значение или ссылку, удерживаемую для вызывающего кода. Обобщённые `join` и `select` имеют дополнительные ограничения владения. |
| `backoff.vr`       | **partial**  | [core-tests/async/backoff](https://github.com/verum-lang/verum/tree/main/core-tests/async/backoff) — варианты `BackoffStrategy`, покрытие сопоставления с образцом и генераторы задержек `Backoff` с джиттером (`exponential_no_jitter`, `exponential_full_jitter`, `exponential_decorrelated`, `fibonacci_full_jitter`) на базе `random_u64` проходят под `--interp`. |
| `task.vr`          | **partial**  | [core-tests/async/task](https://github.com/verum-lang/verum/tree/main/core-tests/async/task) — идентификаторы задач и алгебра ошибок присоединения имеют точечное покрытие; полноценное выполнение планировщиком ограничено интеграцией со средой выполнения. |
| `diagnostics.vr`   | **partial**  | [core-tests/async/diagnostics](https://github.com/verum-lang/verum/tree/main/core-tests/async/diagnostics) — варианты жизненного цикла `TaskLifecycleState`, разбиение, классификация терминальных состояний и гистограммы `List`. Модуль чистых типов данных — без зависимости от среды выполнения. |
| `cancellation.vr` | **partial** | [core-tests/async/cancellation](https://github.com/verum-lang/verum/tree/main/core-tests/async/cancellation) — ожидающий наблюдатель может заменить свой waker или снять регистрацию при удалении. Отмена пробуждает зарегистрированных наблюдателей и публикует причину перед вызовом обратных вызовов. |
| `channel.vr`       | **partial**  | [core-tests/async/channel](https://github.com/verum-lang/verum/tree/main/core-tests/async/channel) — алгебра вариантов `TrySendError` и `TryRecvError`, извлечение полезной нагрузки и классификация сигналов повторной попытки. |
| `broadcast.vr`     | **partial**  | [core-tests/async/broadcast](https://github.com/verum-lang/verum/tree/main/core-tests/async/broadcast) — `BroadcastRecvError`, `TryRecvResult<T>`, `LagPolicy` и взаимодействие с `Maybe`. |
| `select.vr`        | **partial**  | [core-tests/async/select](https://github.com/verum-lang/verum/tree/main/core-tests/async/select) — `Either<A,B>`, `SelectError` и учёт исходов гонки. |
| `nursery.vr`       | **partial**  | [core-tests/async/nursery](https://github.com/verum-lang/verum/tree/main/core-tests/async/nursery) — политики `NurseryErrorBehavior` и упорядочение по приоритету и серьёзности. |
| `spawn_config.vr`  | **partial**  | [core-tests/async/spawn_config](https://github.com/verum-lang/verum/tree/main/core-tests/async/spawn_config) — `RestartPolicy`, `IsolationLevel`, упорядочение `Priority` и классификация перезапуска. |
| `spawn_with.vr`    | **partial**  | [core-tests/async/spawn_with](https://github.com/verum-lang/verum/tree/main/core-tests/async/spawn_with) — жизненный цикл выключателя `CircuitState` (`Closed` → `Open` → `HalfOpen` → `Closed`) и классификация попыток. |
| `executor.vr`      | **partial** (поверхность конфигурации) | [core-tests/async/executor](https://github.com/verum-lang/verum/tree/main/core-tests/async/executor) — поверхность конфигурации проходит под `--interp`: конструирование `RuntimeBuilder`, его сеттеры и полные цепочки строителя, пресеты `AsyncRuntimeConfig` (`default` / `cpu_bound` / `io_bound`) и поверхность сеттеров, контейнеры строителей и алгебраические законы, которым подчиняются пресеты. Для живых циклов `block_on(future)` отсутствует паритет нативной среды выполнения. |
| `stream.vr`        | **partial**  | [core-tests/async/stream](https://github.com/verum-lang/verum/tree/main/core-tests/async/stream) — модульные, property-, интеграционные и регрессионные тесты проходят под `--interp`, охватывая законы `size_hint` на границах `empty` / `once` / `repeat`, «липкость» исчерпания в цикле опроса, завершение на базе генератора через `stream_from_fn`, опустошение `List` через ручной драйвер опроса и клонирование обобщённых элементов. Покрытие цепочек адаптеров (`map` / `filter` / `take` друг поверх друга) остаётся частичным из-за диспетчеризации через ограниченные блоки `implement`. |
| `generator.vr`     | **unverified** | [core-tests/async/generator](https://github.com/verum-lang/verum/tree/main/core-tests/async/generator) — привязан к среде выполнения; требует покрытия на тестовом стенде исполнителя |
| `timer.vr`         | **partial**  | [core-tests/async/timer](https://github.com/verum-lang/verum/tree/main/core-tests/async/timer) — поверхность конструирования для `Sleep`, `SleepUntil` и `Delay`, разбиение `TimerInterval` на немедленный и первый тик, полные циклы конечных автоматов `debounce` и `throttle`, отказ на немонотонном `Instant`, сброс и повторный захват на репрезентативных интервалах, а также равенство `TimeoutError`. |
| `interval.vr`      | **stable**   | [core-tests/time/interval](https://github.com/verum-lang/verum/tree/main/core-tests/time/interval) · [core-tests/async/interval](https://github.com/verum-lang/verum/tree/main/core-tests/async/interval) — компенсация дрейфа в блокирующем `Interval.tick()`, конструкторы `AsyncInterval`, `reset()` и ограничение отрицательного периода нулём; живой опрос потока `AsyncInterval` требует активного исполнителя. |
| `io_protocols.vr`  | **partial**  | [core-tests/io/async_protocols](https://github.com/verum-lang/verum/tree/main/core-tests/io/async_protocols) — `AsyncRead`, `AsyncWrite`, `AsyncBufRead` и опрос владеемого `WriteFuture<W>` при `Pending`, частичном прогрессе, `WriteZero` и ошибках ввода-вывода. |
| `parallel.vr` | **partial** (интерпретатор) | Вспомогательные функции коллекций обрабатывают элементы по порядку. Интерпретатор поддерживает захваты с передачей владения и отклоняет изменяемые стековые захваты в посетителе. [Тесты коллекций](https://github.com/verum-lang/verum/tree/main/core-tests/async/parallel) |
| `panic_fence.vr` | **partial** (интерпретатор) | [core-tests/async/panic_fence](https://github.com/verum-lang/verum/tree/main/core-tests/async/panic_fence) — оборачивайте явный фьючерс с помощью `panic_safe(future)`. Опрос, вернувший `Pending`, можно повторить. Готовый опрос возвращает `Result.Ok(value)`, а паника во время внутреннего опроса возвращает `Result.Err(info)` с сообщением и опциональным местом. Оба исхода завершают барьер. Повторный опрос вызывает панику. Барьер хранит свой внутренний фьючерс до собственного удаления, поэтому готовое значение может заимствовать из него. |
| `semaphore.vr` | **partial** | [core-tests/async/semaphore](https://github.com/verum-lang/verum/tree/main/core-tests/async/semaphore) — захват с очередью, отмена, возврат разрешения и закрытие. |
| `async_iterator.vr`| **complete** (поверхность протоколов) | [core-tests/async/async_iterator](https://github.com/verum-lang/verum/tree/main/core-tests/async/async_iterator) — модульные, property-, интеграционные и регрессионные наборы проходят в интерпретаторе. Охватывает подключение `AsyncIterator` и `IntoAsyncIterator`, обобщения с ограничениями протоколов (`A: AsyncIterator`, `B: IntoAsyncIterator + Clone`), общую реализацию самопреобразования `IntoAsyncIterator`, проекцию ассоциированного типа `B.IntoAsyncIter` на границах функций и сквозные сигнатуры `List<A: AsyncIterator>`. Общая реализация `Stream`→`AsyncIterator` не предоставляется; каждый тип формы `Stream` содержит собственную прямую реализацию `AsyncIterator` в своём модуле. |
| `intrinsics.vr`    | **partial**  | [Тесты опроса](https://github.com/verum-lang/verum/tree/main/core-tests/async/intrinsics) покрывают готовые значения, ожидающий фьючерс и уведомление о пробуждении, переданное вызывающим кодом. Операции запуска задач и сна требуют настроенного исполнителя. |

### Покрытие бэкендов {#backend-coverage}

Базовая энергичная асинхронная программа компилируется в нативный исполняемый файл:

```verum
async fn work() -> Int { 21 }

async fn main() {
    let v = work().await;
    print(f"async={v + v}");
}
```

Команда `verum build` создаёт нативный бинарный файл, зафиксированный вывод которого — `async=42`.
Эта контрольная проверка подтверждает базовое энергичное асинхронное выполнение, но не
корректность полноценного исполнителя или очистки ресурсов.

Захваченное разрешение семафора занимает один слот. Явный выпуск и выход
из области видимости возвращают этот слот ровно один раз. Ожидающие потоки
получают разрешения в порядке очереди. Если уведомлённый ожидающий удаляется
до получения разрешения, пробуждается следующий живой ожидающий. Закрытие
семафора пробуждает ожидающих с ошибкой `SemaphoreError.Closed`.

## `Poll<T>` — двухсостоянная алгебра {#poll-the-two-state-algebra}

> **Статус: partial.**
> Покрывается модульными, property-, интеграционными и регрессионными
> тестами-ограничителями в интерпретаторе (`--interp`) и AOT (`--aot --test-threads 1`).
> Охватывает законы формы `Functor` (тождественность, композиция, `Pending` как
> поглощающий элемент), изоморфизм в обе стороны с `Maybe`, а также протоколы
> `Eq` / `Clone` / `Default` на репрезентативной области значений `Int`.
> Набор тестов соответствия:
> [core-tests/async/poll](https://github.com/verum-lang/verum/tree/main/core-tests/async/poll).

Фундаментальная алгебра состояний опроса. Каждая асинхронная поверхность в stdlib
(`Future.poll`, `Stream.poll_next`, `AsyncIterator.poll_next`, проверки отмены
и т. д.) возвращает `Poll<T>` в качестве сигнала завершения на горячем пути.

```verum
public type Poll<T> is
    | Ready(T)      // вычисление завершилось со значением
    | Pending;      // не завершено — вызывающий код должен опросить повторно
```

### Предикаты {#predicates}

```verum
p.is_ready() -> Bool         // O(1), встраивается
p.is_pending() -> Bool       // O(1), встраивается; is_ready ⊕ is_pending = true ∀ p
```

### Функториальное отображение {#functorial-map}

```verum
p.map<U, F: fn(T) -> U>(self, f: F) -> Poll<U>
```

`Pending` является поглощающим элементом: `Pending.map(f) == Pending` для любого
`f`; замыкание никогда не вызывается. `Ready(t).map(f)` материализует
`Ready(f(t))`.

```verum
let p: Poll<Int>  = Poll.Ready(3);
let q: Poll<Int>  = p.map(|x| x * 2);              // Poll.Ready(6)
let r: Poll<Text> = p.map(|x| f"{x}");             // Poll.Ready("3")
```

### Извлечение {#extraction}

```verum
p.unwrap(self)            -> T                  // паникует при Pending
p.unwrap_or(self, default: T) -> T              // Pending → default
p.ready(self)             -> Maybe<T>           // Pending → None
```

`p.ready()` — канонический мост к `Maybe<T>`: `Ready(t) ↔ Some(t)`
и `Pending ↔ None`. Обратное направление задаёт реализация `From<Maybe<T>>`
ниже; вместе они образуют структурный изоморфизм между `Poll<T>` и `Maybe<T>`
на наблюдаемой поверхности.

### Преобразования {#conversions}

```verum
From<Maybe<T>> for Poll<T>           // Some(t) -> Ready(t), None -> Pending
```

> **Конструирование `Poll.Ready`.** Предоставляется только `From<Maybe<T>> for Poll<T>`,
> чтобы преобразование из `Maybe<U>` не пересекалось с общей реализацией `From<T>`.
> Записывайте `Poll.Ready(value)` напрямую для оборачивания конкретного значения;
> это явная и однозначная форма, напрямую снижающаяся в конструктор варианта.

### `Poll<Result<T, E>>` — композиция асинхронного результата {#poll-async-result-composition}

`map_ok` / `map_err` определены для формы `Poll<Result<T, E>>`, чтобы
асинхронные функции с типом `Output`, равным `Result<T, E>`, можно было
комбинировать без промежуточной деструктуризации.

```verum
Poll.ready_ok(t: T)   -> Poll<Result<T, E>>     // сокращение для Ready(Ok(t))
Poll.ready_err(e: E)  -> Poll<Result<T, E>>     // сокращение для Ready(Err(e))

p.map_ok<U, F>(self, f: F) -> Poll<Result<U, E>>      // F: fn(T) -> U
p.map_err<U, F>(self, f: F) -> Poll<Result<T, U>>     // F: fn(E) -> U
```

`Pending` остаётся поглощающим элементом в обеих ветвях:
`Pending.map_ok(f) == Pending` и `Pending.map_err(f) == Pending`.
`Ready(Err(e)).map_ok(f) == Ready(Err(e))` (без повторной обёртки);
симметрично для `map_err`.

```verum
let p: Poll<Result<Int, Text>> = Poll.ready_ok(10);
let mid: Poll<Result<Int, Text>> = p.map_ok(|x| x + 1);
let after: Poll<Result<Int, Text>> = mid.map_ok(|x| x * 2);  // Ready(Ok(22))
```

### Реализации протоколов {#protocol-implementations}

```verum
implement<T: Eq>      Eq      for Poll<T>;     // структурное по Ready/Pending
implement<T: Clone>   Clone   for Poll<T>;
implement<T>          Default for Poll<T>;     // = Pending
implement<T: Debug>   Debug   for Poll<T>;     // "Ready(<t>)" | "Pending"
```

### Алгебраические законы {#algebraic-laws}

Все законы закреплены в `core-tests/async/poll/property_test.vr`:

| Закон | Формулировка |
|---|---|
| **Тождественность функтора** | `p.map(\|x\| x) == p` |
| **Композиция функтора** | `p.map(g).map(f) == p.map(\|x\| f(g(x)))` |
| **Pending поглощает map** | `Pending.map(f) == Pending` |
| **Круговой перевод Maybe** | `Poll.from(p.ready()) == p` |
| **Сохранение ветви Result** | `Ready(Err(e)).map_ok(f) == Ready(Err(e))`; симметрично для `map_err` |
| **Рефлексивность / симметричность / транзитивность Eq** | стандартные законы равенства на двухвариантном носителе |
| **Инвариантность Default** | `Poll.default() = Pending` для каждого типа полезной нагрузки |

### Сопоставление с образцом {#pattern-matching}

`Poll<T>` исчерпывается двумя ветвями; сочетайте его с `Maybe` или `Result`
для распространённых составных шаблонов:

```verum
fn classify(p: Poll<Result<Int, Text>>) -> Text {
    match p {
        Poll.Ready(Ok(_))  => "ready-ok",
        Poll.Ready(Err(_)) => "ready-err",
        Poll.Pending       => "pending",
    }
}
```

---

## Протокол `Future` {#future-protocol}

```verum
type Future is protocol {
    type Output;
    fn poll(&mut self, cx: &mut Context) -> Poll<Self.Output>;
};

type IntoFuture is protocol {
    type Output;
    type Future: Future<Output = Self.Output>;
    fn into_future(self) -> Self.Future;
};

type FutureExt is protocol extends Future {
    fn map<T, F: fn(Self.Output) -> T>(self, f: F) -> MapFuture<Self, F>;
    fn and_then<Fut2: Future, F: fn(Self.Output) -> Fut2>(self, f: F) -> AndThenFuture<Self, F, Fut2>;
    fn block(mut self) -> Self.Output;
};
```

`FutureExt.map` вызывает свой обратный вызов один раз, когда входной фьючерс
возвращает `Ready`. Например, допустим, `reading` дважды возвращает `Pending`,
а затем `Ready(41)`. Если `adjust` прибавляет `32` к целому числу,
`reading.map(adjust).await` вернёт `73`.

`FutureExt.block()` поглощает фьючерс и опрашивает его с пустым (no-op) waker.
После `Pending` он уступает текущий поток и опрашивает снова. Используйте его
для фьючерсов, которые продвигаются вперёд при последовательных опросах.
Используйте асинхронную среду выполнения для фьючерсов, которым для пробуждения
требуется событие ввода-вывода, таймер или канал.

Фьючерс может возвращать ссылку, переданную ему вызывающим кодом. Например,
фьючерс, хранящий `source: &Int`, может возвращать `Pending`, пока обновляет
поле типа `Bool`, а затем вернуть `Poll.Ready(self.source)`. Вызывающий код
должен сохранять исходное целое число живым на всё время использования результата.
Ссылка на собственное поле поглощённого фьючерса или на временный контекст
опроса не может покинуть `block()`.

Когда конкретный фьючерс возвращает ссылку, предоставленную вызывающим кодом,
`.await` сохраняет время жизни этой ссылки через `Pending` и `Ready`. Если
`poll` возвращает `&self.value`, держите фьючерс в локальной привязке.
Используйте ссылку до следующего опроса или изменения фьючерса.

В интерпретаторе ожидание временного фьючерса удаляет его один раз, когда
опрос возвращает `Ready` или выбрасывает исключение. Вызывающий код получает
исходное выброшенное значение. Ожидание именованного фьючерса оставляет его
живым, пока его не удалит владелец.

Ожидание параметра типа `F: Future` вызывает его выбранный метод `poll`.
Обобщённая асинхронная функция может пробросить фьючерс дальше и вернуть `F.Output`.
Для результата, заимствующего значение вызывающего кода, сохраняйте это значение
живым до последнего использования результата. В нативном коде разыменование
ссылки, захваченной ветвью `select`, может вернуть её адрес.

Обобщённая функция может публиковать, какой именно фьючерс она ожидает. Например,
функцию `async fn finish<F: Future>(job: F) -> F.Output { job.await }` можно
импортировать и вызвать с фьючерсом, возвращающим ссылку, переданную вызывающим
кодом. Вызывающему коду нужно свидетельство того, что выбранный `poll` возвращает
именно эту ссылку. Результат, указывающий внутрь поглощённого фьючерса или его
временного контекста опроса, получает ошибку `E312`. Функция, которая лишь
возвращает отдельное резервное значение, может принять тот же фьючерс без опроса.

Импортированная реализация, архив которой содержит только объявление `poll`,
может выдать `E312` для ссылочного результата, включая возвращённый через
`Poll.Ready(self.source)`. Проверяющему необходимо знать происхождение этой ссылки.

### Фабрики {#factories}

```verum
ready(value) -> ReadyFuture<T>             // завершается немедленно
pending<T>() -> PendingFuture<T>         // никогда не завершается
lazy(|| compute()) -> Lazy<F, T>           // отложенное замыкание
```

### Комбинаторы (также доступны на `FutureExt`) {#combinators-also-available-on-futureext}

```verum
join(fut1, fut2)               -> Join2<Fut1, Fut2>      // (O1, O2)
join3(fut1, fut2, fut3)        -> Join3                   // (O1, O2, O3)
join_all(futures).await        -> List<Output>
try_join_all(futures).await    -> Result<List<T>, E>      // для дочерних с Result<T, E>
try_join(fut1, fut2)           -> Result<(O1, O2), E>     // быстрый отказ при Err
select(fut1, fut2)             -> Select2                 // побеждает первый завершившийся
select_either(fut1, fut2)      -> Either<A, B>
race(fut1, fut2)               -> T                       // победитель; проигравший отменяется
select_all(futures).await      -> Result<SelectAllResult<T, F>, SelectError>
try_first(futures).await       -> Result<T, TryFirstError<E>>
timeout(duration, future)      -> Timeout<F>             // Output = Result<F.Output, TimeoutError>
timeout_ms(ms, future)         -> Timeout<F>
```

`core.async.select.select_all` опрашивает фьючерсы во входном порядке, пока один
из них не станет готов. Его поля `value` и нулевой индекс `index` определяют
победителя. Список `remaining` передаёт вызывающему коду остальные фьючерсы
в их исходном порядке. Пустой ввод возвращает `SelectError.EmptyInput`.

`core.async.select.try_first` ожидает каждый фьючерс во входном порядке до первого
успеха. Возвращает это значение и освобождает неопрошенные фьючерсы. Если все
фьючерсы завершились неудачей, возвращается `TryFirstError.LastError` с последней
ошибкой. Пустой ввод возвращает `TryFirstError.EmptyInput`.

`try_join_all(futures).await` опрашивает дочерние фьючерсы во входном порядке.
Когда дочерний фьючерс возвращает ошибку, вызов немедленно возвращает эту ошибку
и освобождает остальные. При успехе значения появляются во входном порядке,
даже если более поздние дочерние задачи завершились раньше. Пустой ввод успешно
возвращает пустой список.

`join(left, right).await` сохраняет порядок двух входных фьючерсов. Если каждый
возвращает ссылку, предоставленную вызывающим кодом, пара содержит эти две ссылки.
Обе ссылки по-прежнему указывают на исходные целые числа. Например, разыменование
результатов для входов, ссылающихся на `41` и `32`, даёт сумму `73`.

Ожидающий опрос сохраняет оба дочерних фьючерса живыми. Когда оба завершаются на
следующем опросе, `join` возвращает их результаты и освобождает каждый дочерний
фьючерс один раз. При `select`, если левый дочерний фьючерс находится в состоянии
ожидания, а правый возвращает `73`, результатом будет `SelectResult.Right(73)`.
К моменту возврата из этого опроса оба дочерних фьючерса уже освобождены.

`core.async.future.select(left, right).await` сначала опрашивает левый дочерний
фьючерс. Если оба готовы, возвращается `SelectResult.Left`, а правый удаляется.
Победивший дочерний фьючерс может вернуть ссылку на значение, принадлежащее
вызывающему коду. Каждый дочерний фьючерс должен удерживать ссылки на свои поля
и на контекст опроса в пределах своего опроса. Если проверяющий не может доказать
такое время жизни, вызов получает ошибку `E312`.

---

## Задачи {#tasks}

API задач объявлены в
[`core.async.task`](https://github.com/verum-lang/verum/blob/main/core/async/task.vr).
Получайте `TaskId` из `Task.id()`, `JoinHandle.id()` или `TaskId.new()` (его
поле `public id: Int` доступно для чтения напрямую или через `as_int()`), и
сравнивайте или хешируйте идентификаторы через `PartialEq`, `Eq`, `Hash` и
`Debug`. `JoinError` реализует `PartialEq`, `Eq`, `Debug` и `Display`; его
варианты — `Cancelled` и `Panicked`.

| Операция | Результат / поведение |
| --- | --- |
| `spawn(future)` | `JoinHandle<F.Output>` для переданного фьючерса |
| `spawn_blocking(f)` | `JoinHandle<T>` для блокирующей функции, возвращающей `T` |
| `spawn_detached(future)` | Запускает задачу без дескриптора присоединения |
| `yield_now()` | `YieldNow`, фьючерс кооперативного планирования |
| `h.cancel()` | Запрашивает отмену для `JoinHandle` |
| `h.detach()` | Отсоединяет дескриптор, чтобы задача продолжала выполняться независимо |
| `h.is_finished()` | `Bool` |
| `h.id()` | `TaskId` |
| `h.await` | `Result<T, JoinError>` через реализацию `Future` для дескриптора |

Блокирующий обратный вызов может передать владеемое значение своему рабочему потоку.
Передайте именованную синхронную функцию или передайте `move`-замыкание напрямую
в `spawn_blocking`. Захваченные значения и результат должны реализовывать `Send`.
Например, если `input` владеет `Send`-записью с полем `n`, равным `74`, то
`spawn_blocking(move || { input.n + 3 })` создаёт дескриптор, завершающийся с
`Result.Ok(77)`. Захват ссылки на локальную переменную вызывающего кода не
проходит проверку передачи.

Его реализация `Future` добавляет результат присоединения: для задачи, чей `T` —
это `Result<Value, WorkError>`, её `Output` имеет тип
`Result<Result<Value, WorkError>, JoinError>`. Ошибка приложения и ошибка
присоединения занимают разные уровни; `Cancelled` и `Panicked` не имеют полезной нагрузки.

**Известное ограничение:** ключевое слово `spawn` также имеет путь дескриптора
задачи компилятора, который напрямую выдаёт результат тела задачи. Нельзя
предполагать наличие методов библиотечной записи и `Future.Output` для каждого
дескриптора от ключевого слова или получать их добавлением аннотации. См.
[контракты завершения задач](/ru/docs/cookbook/async-basics#task-results-and-join-errors),
прежде чем сохранять дескрипторы в коллекцию или обобщённую обёртку.

### `JoinSet<T>` — динамическая коллекция задач {#joinset-dynamic-task-collection}

Импортируйте `JoinSet` явно из `core.async.task` (корень `core.async` его не реэкспортирует):

```verum
mount core.async.task.JoinSet;

let mut set: JoinSet<Int> = JoinSet.new();
set.spawn(task_a());
set.spawn(task_b());

// `JoinSet<T>` САМ является фьючерсом — `implement<T> Future for JoinSet<T>`
// с `Output = Result<T, JoinError>`. Ожидание возвращает ПЕРВУЮ
// завершившуюся задачу и удаляет её из множества, поэтому условие цикла —
// пустота. Метода `join_next` нет.
// Также предоставляет `len()`, `cancel_all()` и `detach_all()`.
while !set.is_empty() {
    let res = set.await;
    match res {
        Result.Ok(value) => ...,
        Result.Err(JoinError.Cancelled) => ...,
        Result.Err(JoinError.Panicked)  => ...,   // без полезной нагрузки
    }
}
```

---

## Каналы {#channels}

### MPSC — `Sender<T>` / `Receiver<T>` {#mpsc-sender-receiver}

Каждая конечная точка является аффинной. Перемещение отправителя в запись
передаёт этого отправителя записи. Вызывайте `tx.clone()`, когда отправлять
нужно двум владельцам. Удаление одного отправителя оставляет его коллег
подключёнными. После удаления последнего отправителя получатель может
вычитать оставшиеся в очереди сообщения, после чего `try_recv()` сообщает
`TryRecvError.Disconnected`. Удаление получателя заставляет `try_send(value)`
вернуть неотправленное значение внутри `TrySendError.Disconnected(value)`.

```verum
channel<T>() -> (Sender<T>, Receiver<T>)                // неограниченный (`core.async`)
bounded<T>(capacity) -> (Sender<T>, Receiver<T>)        // (`core.async.channel`)
unbounded_channel<T>()                                  // псевдоним в `core.async.channel`
bounded_channel<T>(cap)                                 // псевдоним в `core.async.channel`

// Синхронный API
tx.send(value)  -> Result<(), SendError<T>>               // блокируется (futex), если ограниченный канал полон
tx.try_send(value) -> Result<(), TrySendError<T>>         // Full | Disconnected
tx.send_timeout(value, d) -> Result<(), SendError<T>>     // с дедлайном

// Асинхронный API — ожидаемый с обратным давлением на базе waker
tx.send_async(value) -> SendFut<T>                        // Future<Result<(), SendError<T>>>
tx.send_cancellable(value, &token).await                  // Result<(), CancellableSendError<T>>
tx.closed() -> ChannelClosed<T>                           // Future<()>; завершается при закрытии

// Инспекция
tx.is_closed() -> Bool                                    // == is_disconnected
tx.is_disconnected() -> Bool
tx.capacity() -> Maybe<Int>
tx.len() -> Int

// Получатель (также реализует Future<Output = Maybe<T>> и AsyncIterator<Item = T>)
rx.recv() -> Maybe<T>                                     // синхронное блокирующее чтение
rx.recv_fut() -> RecvFut<T>                               // явный асинхронный Future
rx.recv_cancellable(&token).await                         // Result<Maybe<T>, CancellationError>
rx.recv_many(&mut buf, max) -> Int                        // пакетное чтение в buf под одной блокировкой
rx.recv_batch(max) -> List<T>                             // пакетное чтение с возвратом List<T>
rx.try_recv() -> Result<T, TryRecvError>                  // Empty | Disconnected
rx.close() / rx.len() / rx.is_empty() / rx.is_closed()

// Receiver реализует Stream<Item = T> — работает с `for await msg in rx { ... }`
// и всеми комбинаторами StreamExt (map, filter, take и т. д.).
```

### Асинхронное обратное давление {#async-backpressure}

Отправляющую точку можно клонировать. Получающая точка имеет одного владельца
и может быть перемещена. Ограниченный канал немедленно принимает
`send_async(value)`, когда в нём есть место. Готовая отправка завершается без
клонирования своего waker. Когда очередь полна, опрос регистрирует waker
отправителя. Если во время регистрации освобождается место или закрывается
получатель, отправитель планирует ещё один опрос. Извлечение сообщения
пробуждает ожидающих отправителей для повторной попытки. Удаление ожидающей
отправки снимает её регистрацию.

Каждый вызов `rx.recv_fut()` создаёт фьючерс с собственной регистрацией
пробуждения. На одной и той же конечной точке могут ожидать несколько
фьючерсов приёма. Удаление одного отменяет его ожидание и оставляет остальных
читателей зарегистрированными. Повторный опрос ожидающего приёма заменяет
его waker. Буферизованное сообщение доставляется один раз, а закрытый и
опустошённый канал возвращает `Maybe.None`. Оба пути при немедленной готовности
пропускают клонирование waker.

Закрытие получателя пробуждает ожидающие отправки. Следующий опрос возвращает
`Result.Err(SendError(value))` с исходным неотправленным значением. Ссылка,
сохранённая в сообщении, сохраняет время жизни своего референта. Сообщения,
уже находящиеся в очереди, остаются доступными получателю. Синхронный
`send(value)` ожидает того же условия вместимости, используя слово ожидания ОС.

### Интеграция с отменой {#cancellation-integration}

Оба асинхронных варианта принимают параметр `&CancellationToken` через
`*_cancellable` — при срабатывании токена фьючерс немедленно разрешается с
`Err(CancellationError)` или `Err(CancellableSendError.Cancelled(..))`,
снимает регистрацию своего waker и возвращает управление. Шаблон использования:

```verum
select {
    msg = rx.recv_cancellable(&shutdown).await => match msg {
        Ok(Some(v)) => handle(v),
        Ok(None)    => return,   // канал закрыт
        Err(_)      => return,   // сработало завершение работы
    },
    _ = idle_timeout.await => return,
}
```

### Одноразовый канал — `oneshot<T>()` {#one-shot-oneshot}

```verum
mount core.async.channel.{oneshot, RecvError};

async fn one_reply() -> Result<Int, RecvError> {
    let (sender, receiver) = oneshot<Int>();
    let _ = sender.send(73);
    receiver.await
}
```

У каждой конечной точки один владелец. `oneshot<T>()` синхронизирует
публикацию (`OneshotSender.send`), закрытие при удалении отправителя
(`Drop for OneshotSender<T>`), опрос получателя (`Future for OneshotReceiver<T>`)
и удаление получателя (`Drop for OneshotReceiver<T>`) под одной блокировкой
состояния, поэтому параллельные вызывающие стороны не могут наблюдать ложный
`RecvError` во время публикации отправителем, а отправленное значение
потребляется не более одного раза. Удаление неотправленного отправителя
пробуждает ожидающего получателя с `Err(RecvError)`. Если получатель уже был
удалён, `send(value)` возвращает неотправленное значение внутри `Err(value)`.
Удаление `OneshotReceiver` немедленно освобождает и ожидающий `Waker`, и любое
непотреблённое отправленное значение, причём все обратные вызовы `Waker` и
удаление полезной нагрузки или `Waker` выполняются вне охранника мьютекса.

### Широковещательный канал (MPMC) — `broadcast_channel` {#broadcast-mpmc-broadcastchannel}

```verum
broadcast_channel<T>(capacity) -> (BroadcastSender<T>, BroadcastReceiver<T>)
broadcast_channel_with<T>(capacity, policy) -> (BroadcastSender<T>, BroadcastReceiver<T>)

// Отправитель
tx.send(value) -> Result<Int, BroadcastSendError<T>>      // возвращает число слушателей
tx.clone() -> BroadcastSender<T>                           // несколько производителей
tx.subscribe() -> BroadcastReceiver<T>                     // новый получатель с текущего момента
tx.receiver_count() -> Int
tx.sender_count() -> Int
tx.is_closed() -> Bool
tx.close()

// Получатель — реализует Future И Stream
rx.recv() -> BroadcastRecv<T>                              // ожидаемый фьючерс
rx.recv_cancellable(&token) -> Result<Result<T, BroadcastRecvError>, CancellationError>
rx.try_recv() -> TryRecvResult<T>                          // Value/Empty/Closed/Lagged
rx.len() -> Int
rx.is_empty() -> Bool
```

### Политики отставания — `LagPolicy` {#lag-policies-lagpolicy}

Получатель применяет свою политику отставания при следующем опросе или вызове
`try_recv()` после того, как кольцевой буфер перезаписал непрочитанное сообщение.

| Вариант | Семантика |
|---|---|
| `LagTolerant` (по умолчанию) | Вернуть `BroadcastRecvError.Lagged(n)`; переместиться к старейшему доступному сообщению. |
| `DropOldest` | Переместиться молча; никогда не возвращать `Lagged`. Отправители никогда не блокируются. |
| `DropSlowReceiver` | Закрыть эту подписку и один раз уменьшить счётчик активных получателей. Последующие чтения возвращают `Closed`. |

Каждая конечная точка аффинна. Присваивание её новой привязке передаёт дескриптор.
Вызовите `tx.clone()` для второго производителя и `tx.subscribe()` для получателя
с собственным курсором. Новый получатель начинает с текущей позиции публикации.

Каждое чтение берёт типизированную копию опубликованного значения. Читатели `Text`
владеют своим текстом, а копии `Shared<T>` сохраняют то же выделение памяти. Чтобы
распространить доступ к аффинному объекту, публикуйте дескриптор `Shared<T>` на него.
Чтение необёрнутого аффинного значения из широковещательного канала не проходит
проверку владения.

`BroadcastReceiver<T>` реализует как `Future<Output = Result<T, BroadcastRecvError>>`
(прямой `.await`), так и `Stream<Item = Result<T, BroadcastRecvError>>` (циклы
`for-await` и комбинаторы). Удаление последнего отправителя закрывает канал и
пробуждает ожидающих получателей. Каждый получатель может вычитать оставшиеся
у него значения, прежде чем увидит `Closed`. Выполнение waker происходит после того,
как канал освобождает блокировки публикации и регистрации.

---

## Потоки (`Stream`) {#stream}

```verum
type Stream is protocol {
    type Item;
    fn poll_next(&mut self, cx: &mut Context) -> Poll<Maybe<Self.Item>>;
}
type IntoStream is protocol { ... };
type StreamExt is protocol extends Stream { ... };
```

`StreamNext.new(&mut stream)` создаёт фьючерс для следующего элемента. После
опроса с результатом `Pending` удаление фьючерса освобождает заимствование потока.
Новый фьючерс может возобновить опрос того же потока.

### Фабрики {#factories-1}

```verum
iter(iterator) -> StreamIter<I>              // требует I: Iterator
once(item) -> StreamOnce<T>
once_future(fut) -> OnceFuture<Fut>
empty<T>() -> StreamEmpty<T>
repeat(item) -> StreamRepeat<T>              // бесконечный (T: Clone)
stream_repeat_n(item, n) -> StreamRepeatN<T>
from_fn(|| produce_next()) -> StreamFromFn<F>
poll_fn(|cx| ...) -> StreamPollFn<F>
stream_unfold(initial, step) -> StreamUnfold<St, F, Fut>
interval(period_ms: Int) -> StreamInterval   // облегчённая заглушка потока; для интервалов с таймером используйте core.async.interval.interval(Duration)
```

`once_future(fut)` продолжает опрашивать тот же фьючерс после `Pending`. По завершении
он выдаёт один элемент. Последующие опросы возвращают конец потока. Переданный
фьючерс остаётся живым до удаления потока.

`stream_repeat_n(item, n)` вызывает `clone()` для первых `n - 1` элементов и
перемещает сохранённое значение при финальном опросе. Неположительное количество
даёт пустой поток с точным `size_hint`, равным нулю.

`stream_unfold(initial, step)` вызывает `step` с текущим состоянием и опрашивает
возвращаемый им фьючерс. `Maybe.Some((item, next_state))` выдаёт элемент и сохраняет
следующее состояние. Каждый курсор сохраняет свой собственный шаг между `Pending`.
Удаление курсора также удаляет его ожидающий шаг. Как только шаг возвращает
`Maybe.None`, последующие опросы сообщают об исчерпании без повторного вызова фабрики.

### Адаптеры (возвращают новые потоки) {#adapters-return-new-streams}

`first.chain(second)` принимает два типа потоков с одинаковым типом элементов.
Когда первый поток возвращает `Pending`, второй остаётся в режиме ожидания.
Удаление адаптера в этот момент освобождает оба курсора. Как только первый поток
сообщает об исчерпании, адаптер удаляет его и опрашивает второй в том же вызове.

Подглядываемый (peekable) поток хранит готовый элемент до тех пор, пока `poll_next`
не передаст его вызывающему коду. Повторные вызовы `peek` заимствуют тот же элемент.
Удаление курсора освобождает буферизованный элемент. Курсор также кэширует конец
потока. После `Pending` следующий `peek` снова опрашивает источник.

`then(make)` опрашивает по одному отображённому фьючерсу за раз. Если этот фьючерс
возвращает `Pending`, следующий опрос возобновляет его до запроса следующего
элемента источника. Удаление адаптера освобождает его ожидающий фьючерс.

Ожидающий источник оставляет счётчик пропуска без изменений. На входе `3`, `5`,
`7`, `9` вызов `skip(2)` выдаёт `7` и `9`. Предикат `skip_while`, проверяющий,
меньше ли элемент `6`, просматривает `3`, `5` и `7`. Он выдаёт `7` и `9` и
завершается после трёх вызовов предиката.

`intersperse(separator)` вставляет клон разделителя между соседними элементами.
Для источника, который выдаёт `2`, делает паузу, а затем выдаёт `3` и `5`,
использование `0` в качестве разделителя даёт `2, 0, 3, 0, 5`. После выдачи
разделителя адаптер удерживает следующий элемент до повторного опроса или
удаления курсора вызывающим кодом.

`fuse()` удаляет свой источник при первом конце потока. Последующие опросы
немедленно возвращают `Poll.Ready(Maybe.None)`. Удаление курсора в то время,
когда источник возвращает `Pending`, также освобождает источник.

`filter`, `take_while`, `find`, `any` и `all` передают каждый доступный элемент
предикату по разделяемой ссылке. Ожидающий источник оставляет предикат нетронутым.
На потоке из `41`, `6` и `8` предикат чётности заставляет `filter` выдать `6` и `8`
по порядку. На том же входе `find` возвращает `6` после просмотра двух элементов.
`take_while` останавливается на `41`, и последующие опросы оставляют предикат нетронутым.

```verum
s.map(|x| f(x))            s.filter(|x| pred(x))     s.filter_map(|x| ...)
s.take(n)                  s.skip(n)
s.take_while(|x| pred)     s.skip_while(|x| pred)
s.chain(other)             s.zip(other)              s.enumerate()
s.peekable()               s.flatten()               s.fuse()
s.throttle(count, per: Duration)   s.debounce(duration)   s.chunks(n)
```

`flatten()` вызывает `into_stream()` один раз для каждого внешнего элемента. Он
сохраняет внутренний курсор между `Pending` и опрашивает его до завершения перед
переходом к следующему внешнему элементу. Удаление адаптера также удаляет его
активный внутренний курсор. `flat_map(f)` применяет `f` к каждому внешнему элементу,
преобразует результат в поток и сохраняет этот курсор между `Pending`.

`inspect` наблюдает за каждым готовым элементом и затем передаёт его дальше без
изменений. На входах `2`, `3` и `5` обратный вызов `scan`, начинающий с `10`,
прибавляющий каждый элемент и возвращающий `Maybe.Some(total)`, выдаёт `12`,
`15` и `20`. Опрос источника, вернувший `Pending`, оставляет оба обратных вызова
бездействующими.

`buffered(capacity)` читает с упреждением до `capacity` элементов и выдаёт их
в исходном порядке. Вместимость должна быть положительной. Если источник
возвращает `Pending`, адаптер всё равно может выдать буферизованный элемент.
Он опустошает буфер, прежде чем сообщить о конце потока.

`StreamExt` не содержит методов `buffer_unordered` или `timeout_each`. Для
дедлайна на каждый элемент оборачивайте каждый фьючерс в `timeout`.

### Потребители (терминальные) {#consumers-terminal}

```verum
s.next(&mut self) -> StreamNext<Self>           // Future<Output = Maybe<Self.Item>>
s.for_each(|x| side_effect(x))
s.fold(init, |acc, x| ...) -> StreamFold<Self, B, F>
s.reduce(|a, b| ...) -> StreamReduce<Self, F>
s.collect<C>() -> StreamCollect<Self, C>
s.find(|x| pred) -> StreamFind<Self, P>
s.find_map(|x| ...) -> StreamFindMap<Self, F, B>
s.any(|x| pred) / s.all(|x| pred)
s.count() / s.first() / s.last() / s.nth(n)
s.min() / s.max() / s.sum() / s.product()
```

`StreamExt.next(&mut self)` возвращает фьючерс `StreamNext<Self>`, чей `Output`
имеет тип `Maybe<Self.Item>` (метода `try_next` в `StreamExt` нет; для потоков
с ошибками сопоставляйте `Result<T, E>` внутри `Maybe.Some`).

`for_each_concurrent(limit, f)` возвращает фьючерс, вызывающий `f` для каждого
элемента и опрашивающий полученные фьючерсы. Каждый из них должен возвращать `()`.
Используйте `Maybe.Some(n)` с положительным `n`, чтобы ограничить число
незавершённых фьючерсов. `Maybe.None` оставляет это число неограниченным.

Если источник возвращает `Pending`, потребитель остаётся в состоянии ожидания,
даже когда не выполняется ни одного дочернего фьючерса. Он завершается после
окончания источника и завершения всех дочерних фьючерсов. При некоторых обратных
вызовах компилятор может отклонять повторные вызовы `StreamForEachConcurrent.poll`
с ошибкой `E312`. Логика опроса находится в `core/async/stream.vr`.

### Пример {#example}

```verum
mount core.async.interval.interval;
mount core.async.stream.StreamExt;

async fn monitor(sensor: &Sensor) using [Logger] {
    let mut s = interval(1.secs())
        .map(|_| sensor.read())
        .filter(|r| r.is_ok())
        .map(|r| r.unwrap())
        .filter(|v| v.delta() > 0.01)
        .throttle(1, 5.secs());

    while let Maybe.Some(reading) = s.next().await {
        Logger.info(f"reading: {reading}");
    }
}
```

---


## Генераторы {#generators}

Конструкторы в `core.async.generator` порождают элементы по требованию. Все
синхронные типы генераторов (`Generator<T>`, `FnGenerator<T, F>`,
`UnfoldGenerator<T, St, F>`, `RangeGenerator`, `RepeatGenerator<T>` и
`SuccessorGenerator<T, F>`) реализуют как `Iterator`, так и `IntoIterator`,
поэтому их можно использовать напрямую в циклах `for`.
Синхронный обратный вызов, переданный в `Generator.from_fn` или
`generator_from_fn`, выдаёт каждый `Maybe.Some(item)`. Первый `Maybe.None`
освобождает обратный вызов и его захваты. `AsyncGenerator.from_fn` принимает
обратный вызов опроса с сигнатурой `fn(&mut Context) -> Poll<Maybe<T>>`.
Он получает контекст вызывающего кода при каждом опросе. `Pending` оставляет
обратный вызов живым, а `Ready(None)` завершает поток. `close()` досрочно
освобождает активный обратный вызов. Последующие опросы сообщают об исчерпании.

| Конструктор | Последовательность |
| --- | --- |
| `generator_range(start, end)` | Целые числа от `start` до исключающего `end`. Пустой или убывающий диапазон не выдаёт элементов. |
| `generator_repeat(value)` | Клоны начального значения, пока `close()` не освободит генератор. |
| `generator_successors(first, step)` | Начальное значение, затем последовательные результаты `step`. Элемент реализует `Copy`, и обратный вызов принимает его по значению. |
| `generator_unfold(initial, step)` | Каждый вызов забирает владение состоянием и возвращает `(item, next_state)`. Это допускает аффинное состояние. |

```verum
mount core.async.generator.generator_successors;

fn double(n: Int) -> Int { n * 2 }

fn first_four_powers() -> Int {
    let mut total = 0;
    for n in generator_successors(1, double) {
        total = total + n;
        if n == 8 { break; }
    }
    total
}
```

`first_four_powers()` возвращает 15. Цикл `for` может протянуть итератор
с обратным вызовом через множество элементов. Два отдельных выражения `next()`
на одной и той же локальной переменной с обратным вызовом могут
отклоняться при проверке времени жизни, даже для именованной функции без захватов.

Для генератора диапазона объединение `filter` и `map` может завершаться ошибкой
при поиске метода. Сбор адаптера `take` в список может завершаться ошибкой
в интерпретаторе при разрешении `FromIterator`.

### Синтаксис функций-генераторов {#generator-function-syntax}

Функции-генераторы, объявленные через `fn*`, используют приостанавливаемый
языковой кадр (frame). Интерпретатор байткода может отклонить первое
возобновление функции вида `fn* numbers(seed: Int) -> Int { yield seed; }`
с ошибкой `incompatible owned parameter calling conventions`. Конструкторы
на базе обратных вызовов выше работают через обычные методы итераторов и потоков.
[Синтаксис и примеры генераторов](/ru/docs/cookbook/generators).

```verum
fn* fibonacci() -> Int {
    let (mut a, mut b) = (0, 1);
    loop {
        yield a;
        (a, b) = (b, a + b);
    }
}

for n in fibonacci().take(10) {
    print(f"{n}");
}
```

- `fn* name(...) -> T` — синхронный генератор; возвращает `Iterator<Item=T>`.
- `async fn* name(...) -> T` — асинхронный генератор; возвращает `AsyncIterator<Item=T>` (тип `Stream<T>`).

Внутри генератора:

```verum
yield value;                // выдать значение
// `return` (без значения) завершает генератор
```

Асинхронные генераторы поддерживают `.await`:

```verum
// `Http.get_streaming` и `body.next_chunk()` не существуют —
// `Response` хранит тело как поле `List<Byte>`, и ответ полностью
// получен к моменту, когда он оказывается у вас. Единственный `.await`,
// который может использовать генератор, — это сам запрос.
async fn* stream_events(url: &Text) -> Event using [Http] {
    let resp = Http.get(url).await?;
    for e in parse_events(resp.body_bytes()) {
        yield e;
    }
}

for await event in stream_events("wss://…") {
    handle(event);
}
```

---

## `Nursery` — структурированная конкурентность {#nursery-structured-concurrency}

```verum
public type NurseryOptions is {
    timeout:   Maybe<Duration>,
    max_tasks: Maybe<Int>,
    on_error:  NurseryErrorBehavior,         // имя поля совпадает с поверхностным синтаксисом
};

public type NurseryErrorBehavior is CancelAll | WaitAll | FailFast;

public type NurseryError is
    | Single(Heap<Error>)                    // ошибка одной задачи
    | Multiple(List<Heap<Error>>)            // WaitAll собрал несколько ошибок
    | Timeout { pending_count: Int, completed_count: Int }
    | Closed
    | Cancelled
    | Panic(Text)
    | TaskLimitExceeded { limit: Int, attempted: Int };

// Строитель
implement NurseryOptions {
    public fn new() -> Self;
    public fn default() -> Self;                                   // псевдоним для new
    public fn with_timeout(self, timeout: Duration) -> Self;
    public fn with_timeout_ms(self, ms: Int) -> Self;
    public fn with_max_tasks(self, max: Int) -> Self;
    public fn with_error_behavior(self, behavior: NurseryErrorBehavior) -> Self;
}

// Стандартные функции области видимости:
public async fn with_nursery<T, F: fn(Shared<Nursery>) -> T>(
    options: NurseryOptions,
    f: F,
) -> Result<T, NurseryError>;

public async fn with_nursery_timeout<T, F: fn(Shared<Nursery>) -> T>(
    duration: Duration,
    f: F,
) -> Result<T, NurseryError>;
```

`with_nursery` передаёт в обратный вызов `Shared<Nursery>`. Вызовите
`scope.get().try_spawn(future)`, чтобы отправить дочернюю задачу активной
среде выполнения. Фьючерс и его результат должны удовлетворять `Send`.
Успешный вызов возвращает `TaskHandle<T>` для ожидания результата или запроса
отмены через `abort()`. Удаление этого дескриптора оставляет ответственность
за дочернюю задачу за `nursery`.

```verum
mount core.async.nursery.{Nursery, NurseryOptions, NurseryError, with_nursery};

async fn closed_scope() -> Result<Shared<Nursery>, NurseryError> {
    with_nursery(NurseryOptions.new(), |scope| scope).await
}
```

Все копии дескриптора видят одно и то же состояние допуска задач. После
нормального завершения области видимости `try_spawn` возвращает
`NurseryError.Closed`. Отмена возвращает `NurseryError.Cancelled`. Достижение
настроенного предела конкурентности возвращает
`NurseryError.TaskLimitExceeded { limit, attempted }`. Удобный метод `spawn`
при этих ошибках паникует.

### Дедлайн для лексической `nursery` {#a-deadline-on-a-lexical-nursery}

В интерпретаторе эта функция возвращает 504. Спящая задача прерывается в своей
следующей точке приостановки, и `nursery` дожидается её перед возвратом.
Бюджет задаётся в целых миллисекундах. Блокирующая операция может продлить ожидание.

```verum
mount core.async.nursery.NurseryError;
mount core.async.timer.sleep_ms;

async fn read_part() { sleep_ms(650).await; }

public async fn probe_batch_status() -> Int {
    nursery(timeout: 140) {
        spawn read_part();
        200
    } recover |fault| {
        match fault {
            NurseryError.Timeout { .. } => 504,
            _ => 500,
        }
    }
}
```

### Гарантии {#guarantees}

- Функции области видимости ждут, пока каждый допущенный производитель не
  завершится, не упадёт с ошибкой или не подтвердит отмену. Удаление
  напрямую принадлежащей `Nursery` запрашивает отмену для оставшихся
  дочерних задач.
- `spawned_count()` подсчитывает допуски. `pending_count()` и
  `completed_count()` отражают завершение производителей независимо от
  потребления результатов.
- `CancelAll` запрашивает отмену соседних задач при первой наблюдаемой ошибке.
  `WaitAll` собирает все ошибки. `FailFast` сохраняет первую наблюдаемую
  ошибку, затем отменяет и дренирует оставшиеся дочерние задачи перед возвратом.
- Тайм-аут фиксирует число ожидающих и завершённых задач и запускает отмену.
  Затем функции области видимости ждут завершения оставшихся производителей.
- Запущенные задачи наследуют стек контекстов.

---

## Отмена {#cancellation}

Кооперативная отмена реализована в `core.async.cancellation`. Отменённая задача
продолжает выполняться, пока не достигнет *точки отмены* — `.await` на
фьючерсе с поддержкой отмены, явной проверки `throw_if_cancelled` или выхода
из `CancelScope`.

### Базовые типы {#core-types}

```verum
// Источник флага отмены.
CancellationTokenSource.new()
CancellationTokenSource.linked_to(&parent)            // статический конструктор; дочерний источник, распространяющийся от родителя
  .token()     -> CancellationToken                  // дескриптор наблюдателя (дешёвое клонирование)
  .cancel()                                          // с причиной по умолчанию CancelReason.Cancelled
  .cancel_with(reason)
  .is_cancelled() -> Bool
  .reason() -> Maybe<CancelReason>

// Дескриптор для наблюдения или отмены общего флага.
token: CancellationToken
  .is_cancelled() -> Bool
  .reason() -> Maybe<CancelReason>
  .throw_if_cancelled() -> Result<(), CancellationError>
  .cancelled() -> CancelledFuture                    // Future<Output = CancelReason>
  .register(fn()) -> Registration                    // синхронный callback; RAII-снятие регистрации
  .child_source() -> CancellationTokenSource          // дерево распространения
  .combine(&[t1, t2, ...]) -> CancellationToken       // агрегация «любой из» (статическая fn)
  .with_timeout(Duration) -> CancellationToken        // авто-отмена (статическая fn)
  .with_deadline(Instant) -> CancellationToken
  .never() -> CancellationToken                       // страж; никогда не срабатывает
```

`CancellationTokenSource.token()` возвращает владеемого наблюдателя. Его можно
вернуть вместе с его источником или хранить после того, как источник выйдет из
области видимости. Токен, возвращённый `core.net.shutdown.GracefulShutdown.token()`
(в [`core.net`](/ru/docs/stdlib/net), а не в `core.async.cancellation`), также
разделяет флаг без заимствования контроллера.

### Разделяемое состояние — `CancellationFlag` {#shared-state-cancellationflag}

`CancellationFlag` — это публичная атомарная запись состояния, разделяемая
через `Shared<CancellationFlag>` между всеми `CancellationToken`,
`CancellationTokenSource` и `CancelScope` в группе отмены:

| Метод | Сигнатура | Поведение |
|---|---|---|
| `CancellationFlag.new` | `fn new() -> CancellationFlag` | Создаёт активный (неотменённый) флаг с пустыми реестрами ожидающих, обратных вызовов и слабых дочерних ссылок. |
| `is_cancelled` | `fn is_cancelled(&self) -> Bool` | Неблокирующая проверка `Acquire` слова состояния отмены. |
| `reason` | `fn reason(&self) -> Maybe<CancelReason>` | Возвращает клон победившей причины отмены или `Maybe.None`, пока флаг активен. |
| `cancel_with` | `fn cancel_with(&self, r: CancelReason) -> Bool` | Однократно переводит из активного состояния в отменённое, дренирует ожидающих, синхронные обратные вызовы и слабые дочерние флаги вне их блокировок и возвращает `true` только для победившего вызывающего кода. |

`CancellationToken` реализует `Clone`. Оригинал и его копии разделяют один флаг
отмены, в том числе когда токен копируется внутри `Maybe<CancellationToken>`.
Вызов `cancel()` на любом из этих дескрипторов делает `is_cancelled()` истинным
для всех них. Отдельный `CancellationToken.new()` имеет собственный флаг.

### Структурированные причины {#structured-reasons}

```verum
type CancelReason is
    | Cancelled
    | Timeout { deadline: Instant }
    | ParentCancelled
    | Aborted(Text);
```

`CancelReason` реализует `Clone`, `Display`, `Debug`, `PartialEq` и `Eq`, а также
предоставляет методы `message(&self) -> Maybe<&Text>` и `is_timeout(&self) -> Bool`.
Дочерние задачи отменённого родителя видят `ParentCancelled`, а не собственную
причину родителя. Это делает структурированную трассируемость явной.

### Интеграция с ожиданием {#awaitable-integration}

`token.cancelled()` возвращает `CancelledFuture`, который завершается с
`CancelReason` токена. Компонуйте с `select`:

```verum
select {
    r   = work().await            => Result.Ok(r),
    res = token.cancelled().await => Result.Err(res),
}
```

Повторные опросы в состоянии ожидания с эквивалентным waker сохраняют одну
регистрацию. Когда адрес данных или обратный вызов пробуждения меняется,
следующий опрос заменяет предыдущий waker. Отмена токена пробуждает текущий
waker один раз. Удаление ожидающего фьючерса снимает его регистрацию.

### Мост для синхронных обратных вызовов — `Registration` {#sync-callback-bridge-registration}

```verum
let reg = token.register(|| close_file_handle(fd));
// ... выполняем работу ...
// Удаление `reg` снимает регистрацию ДО срабатывания отмены. Если отмена уже
// произошла, обратный вызов срабатывает синхронно внутри `register()`.
```

### Отмена в области видимости — `CancelScope` {#scoped-cancellation-cancelscope}

```verum
let scope = CancelScope.new();
let token = scope.token();
spawn worker(token.clone());
// ... работа ...
// Удаление `scope` отменяет `token` (если не был вызван `scope.dismiss()`).
```

Варианты области видимости:

```verum
CancelScope.new()                              // авто-отмена при удалении
CancelScope.linked_to(&parent_token)           // паттерн дочернего источника
CancelScope.with_timeout(Duration)             // авто-отмена + тайм-аут
scope.dismiss()                                // отказ от отмены при удалении
scope.cancel()                                 // явная отмена
```

### Правила распространения (нормативные) {#propagation-rules-normative}

1. **Родитель → потомок**: `source.cancel()` распространяется на каждый токен,
   связанный через `child_source()` / `linked_to()`. Дочерние токены срабатывают
   с `CancelReason.ParentCancelled`.
2. **Объединение**: токены из `CancellationToken.combine(&inputs)` срабатывают,
   когда срабатывает любой из входных токенов.
3. **Идемпотентность**: последующие вызовы `cancel_with()` после отмены являются
   пустой операцией (no-op); побеждает причина первого вызова.
4. **Зарегистрированные обратные вызовы и waker** извлекаются под блокировкой,
   а затем вызываются без удержания блокировки (без повторного входа).
5. **Удалённые регистрации / фьючерсы** снимают регистрацию автоматически.

## Асинхронная подписка на сигналы — `core.signal` {#async-signal-subscription-core-signal}

В Linux и macOS функции `ctrl_c()`, `terminate()` и `hup()` ожидают SIGINT,
SIGTERM и SIGHUP соответственно. Все три возвращают `Result<(), SignalStreamError>`.
Сервисы, обрабатывающие несколько сигналов завершения работы, могут использовать
возвращённый сигнал, чтобы решить, перезагрузиться или выйти.

```verum
mount core.signal.{shutdown_signals, SignalStreamError};
mount core.sys.signal.Signal;

async fn next_shutdown_signal() -> Result<Signal, SignalStreamError> {
    shutdown_signals().await
}
```

Для повторяющихся уведомлений `signal_stream(&signals)?` создаёт `AsyncIterator`
с типом элементов `Result<Signal, SignalStreamError>`. Каждый подписчик может
наблюдать доставку независимо, а поступления одного и того же сигнала могут
объединяться (coalesce). См. [справочник по подписке на сигналы](./signal.md).

## Таймеры {#timers}

Монотонные асинхронные таймеры находятся в `core.async.timer`, а типы
периодических интервалов — в `core.async.interval` (наряду с `TimerInterval` в
`core.async.timer`).

### Сон, задержка и тайм-аут (`core.async.timer`) {#sleep-delay-and-timeout-core-async-timer}

Обратите внимание, что **`delay` и `timeout` принимают СНАЧАЛА `duration`, а ЗАТЕМ `future`**:

```verum
sleep(duration: Duration) -> Sleep                     // Future<Output = ()>
sleep_ms(ms: Int) -> Sleep
sleep_secs(secs: Int) -> Sleep
sleep_until(deadline: Instant) -> SleepUntil           // Future<Output = ()>
poll_deadline(deadline: Instant, waker: &Waker) -> Poll<()>

delay<F: Future>(duration: Duration, future: F) -> Delay<F>             // Output = F.Output
timeout<F: Future>(duration: Duration, future: F) -> Timeout<F>         // Output = Result<F.Output, TimeoutError>
timeout_ms<F: Future>(ms: Int, future: F) -> Timeout<F>
```

```verum
mount core.async.timer.{timeout, TimeoutError};
mount core.time.Duration;

async fn fetch_bounded() -> Result<Text, TimeoutError> {
    timeout(Duration.from_secs(5), fetch_data()).await
}
```

### Структуры состояния `Debounce` и `Throttle` (`core.async.timer`) {#debounce-and-throttle-state-structs-core-async-timer}

`Debounce` и `Throttle` — это структуры с состоянием для управления частотой
(а не свободные функции, оборачивающие одиночный фьючерс):

| Тип | Конструкторы и методы | Семантика |
|---|---|---|
| `Debounce` | `Debounce.new(delay: Duration)`, `trigger(&mut self)`, `is_settled(&self) -> Bool`, `async fn settled(&self)`, `reset(&mut self)` | Каждый вызов `trigger()` сдвигает дедлайн на `delay`; `settled().await` завершается, когда проходит `delay` без более новых срабатываний. |
| `Throttle` | `Throttle.new(interval: Duration)`, `try_acquire(&mut self) -> Bool`, `async fn acquire(&mut self)`, `reset(&mut self)` | Разрешает не более одной операции за `interval`; первый вызов успешен немедленно, последующие ждут до `last_allowed + interval`. |

```verum
mount core.async.timer.{Debounce, Throttle};

async fn debounced_search() {
    let mut debouncer = Debounce.new(250.millis());
    debouncer.trigger();
    debouncer.settled().await;
}

async fn rate_limited_poll() {
    let mut limiter = Throttle.new(100.millis());
    limiter.acquire().await;   // выполняется немедленно при первом вызове
    limiter.acquire().await;   // ждёт до истечения 100 мс после предыдущего вызова
}
```

### Сравнение типов интервалов {#interval-types-comparison}

В `core.async` существуют четыре типа интервалов для различных моделей
выполнения — выбирайте тот, который соответствует блокирующему циклу,
асинхронному `.tick().await` или компонуемому `Stream`:

| Тип / Фабрика | Модуль | Форма API | Поведение |
|---|---|---|---|
| `Interval` | `core.async.interval` | Блокирующий `tick(&mut self) -> Int` | Усыпляет **вызывающий поток** через `Time.sleep`; возвращает число истёкших периодов (`1` в норме, `> 1`, если тики были пропущены) и догоняет расписание без дрейфа. |
| `AsyncInterval` (`interval(period: Duration)`, `interval_ms(ms: Int)`) | `core.async.interval` | `Stream<Item = ()>` | Неблокирующий поток, выдающий `()` каждый `period` (отрицательные периоды ограничиваются нулём); компонуется с комбинаторами `StreamExt`. |
| `TimerInterval` | `core.async.timer` | Асинхронный `tick(&mut self).await -> Instant` | Асинхронный метод, возвращающий запланированный монотонный `Instant` каждого тика с помощью `sleep_until`. Конструкторы: `TimerInterval.new(period)` и `TimerInterval.immediate(period)`. |
| `StreamInterval` (`interval(period_ms: Int)`) | `core.async.stream` | `Stream<Item = ()>` | Облегчённая целочисленная миллисекундная заглушка потока, чей `poll_next` сейчас немедленно возвращает `Poll.Ready(Maybe.Some(()))`; для реального отсчёта времени используйте `core.async.interval.interval(Duration)` или `TimerInterval`. |

### Периодические интервалы (`core.async.interval`) {#periodic-intervals-core-async-interval}

```verum
mount core.async.interval.{Interval, AsyncInterval, interval, interval_ms};
mount core.async.timer.TimerInterval;

// 1. Блокирующий тикер потока (возвращает число истёкших тиков)
fn blocking_heartbeat() {
    let mut ticker = Interval.new(500.millis());
    let elapsed_ticks = ticker.tick();
    if elapsed_ticks > 1 {
        print(f"missed {elapsed_ticks - 1} tick(s)");
    }
}

// 2. Асинхронный тикер-метод (возвращает запланированный Instant)
async fn async_heartbeat() {
    let mut ticker = TimerInterval.new(500.millis());
    loop {
        let _tick_at = ticker.tick().await;
        update_ui();
    }
}

// 3. Потоковый тикер (компонуется со StreamExt)
async fn five_ticks() {
    interval(100.millis())
        .take(5)
        .for_each(|_| { print("tick"); })
        .await;
}
```

| Тип | Конструкторы и методы |
|---|---|
| `Interval` | `Interval.new(period: Duration)`, `Interval.immediate(period: Duration)`, `tick(&mut self) -> Int`, `period(&self) -> Duration`, `reset(&mut self)` |
| `AsyncInterval` | `AsyncInterval.new(period: Duration)`, `interval(period: Duration) -> AsyncInterval`, `interval_ms(ms: Int) -> AsyncInterval`, `period(&self) -> Duration`, `reset(&mut self)`, `Stream<Item = ()>` |

---

## Среда выполнения и исполнитель {#runtime-and-executor}

```verum
type AsyncRuntimeConfig is { ... };
type AsyncRuntime is { ... };              // `core.async.executor`
type LocalExecutor is { ... };
type ExecutorTimeoutError is ();           // `core.async.executor` (`core.async.select` также задаёт псевдоним `TimeoutError` для `SelectTimeoutError`)
// ExecutionEnv находится в `core.runtime.env` (`core.runtime`), а не в `core.async.executor`.

RuntimeBuilder.new() -> RuntimeBuilder
builder.stack_size(bytes).max_tasks(n)
       .enable_work_stealing().enable_io().enable_time()
       .build() -> AsyncRuntime

rt.block_on(future) -> Output              // rt: AsyncRuntime
rt.spawn(future) -> JoinHandle<T>
rt.shutdown()                              // варианта с дедлайном нет
```

Внутри запущенного `AsyncRuntime` оператор `.await` на `Future` выдаёт ему waker.
Пока этот фьючерс находится в состоянии ожидания, среда выполнения обслуживает
задачи в очереди и наступившие таймеры. Задача может ожидать `JoinHandle`
соседней задачи сразу после её запуска. Вне зарегистрированной среды выполнения
ожидание отдельного фьючерса продолжает опрашивать его после кооперативных уступок.

### Глобальные помощники {#global-helpers}

```verum
block_on(future) -> Output                 // автономный цикл опроса с noop_context(); не входит в AsyncRuntime
spawn(future) -> JoinHandle<T>
current_runtime() -> Maybe<&AsyncRuntime>
```

### `LocalExecutor` {#localexecutor}

Однопоточный исполнитель для `!Send`-фьючерсов:

```verum
let mut exec = LocalExecutor.new();
exec.spawn_local(future);
exec.spawn_local(main_future);
// `run_until_complete(&mut self) -> Int` НЕ принимает фьючерс и возвращает
// число выполненных задач. Сначала запустите все задачи, затем выполняйте.
// Метода `run_until` нет.
let completed = exec.run_until_complete();
```

:::warning

**Известное ограничение:** приведённая выше последовательность паникует,
как только появляется задача для исполнения.

```text
Panic: GetFieldNamed: receiver is not a heap object (kind=nil)
```

Каждый вызов по отдельности работает нормально — `new()`, одиночный
`spawn_local` и `run_until_complete` на пустом исполнителе завершаются
успешно. Паника требует запущенной задачи, которая реально начинает
исполняться, поэтому проверка, остановившаяся раньше этого шага, сочла бы
API исправным. `block_on` тоже завершается ошибкой, но другой:
`method 'poll' not found on receiver of runtime kind Int`.

**Запуск фьючерса через `spawn` и `.await`:**

```verum
mount core.async.{spawn};

async fn work(n: Int) -> Int { return n * 2; }

fn main() {
    let handle = spawn(async {
        let v = work(3).await;
        print(f"spawned={v}");
    });
    handle.await;
    print("joined");
}
```

```text
spawned=6
joined
```

`spawn` возвращает дескриптор, а ожидание дескриптора доводит задачу до
завершения — ожидание работает из синхронной `fn main`. Это поддерживаемая
точка входа для выполнения асинхронных задач.

:::

---

## Конфигурация запуска {#spawn-configuration}

`core.async.spawn_config.spawn_with_config` отправляет фьючерс в активную
среду выполнения и возвращает `JoinHandle` для его результата. И фьючерс,
и его результат должны реализовывать `Send`. Планирование использует настройки
по умолчанию активной среды выполнения. Параметры приоритета, изоляции,
восстановления, перезапуска, тайм-аута и имени не влияют на
планирование при вызове через эту функцию.

```verum
fn submit<F: Future + Send>(future: F) -> JoinHandle<F.Output>
where F.Output: Send
{
    spawn_with_config(SpawnConfig.new(), future)
}
```

---

## Повторные попытки и автоматический выключатель {#retry-and-circuit-breaker}

`execute_with_retry(f, max_attempts, backoff_ms)` вызывает синхронную
операцию, возвращающую `Result<T, Text>`. После каждого сбоя она ждёт
базовую задержку, умноженную на число неудачных попыток. Возвращает первый
успешный результат или последнюю ошибку. Пустой бюджет попыток немедленно
возвращает ошибку.

`execute_with_retry_config(f, config)` применяет экспоненциальную задержку.
`RetryConfig.new` принимает общее число попыток, начальную задержку в
миллисекундах, максимальную задержку в миллисекундах и целочисленный
коэффициент роста. Максимум применяется к каждой задержке, включая первую.
Конфигурация по умолчанию допускает три попытки, с начальной задержкой
100 мс, коэффициентом 2 и потолком 5 с.

```verum
let retry = RetryConfig.new(4, 25, 200, 2);
```

### Автоматический выключатель (Circuit breaker) {#circuit-breaker}

`CircuitBreakerConfig.new` принимает число последовательных сбоев,
размыкающее цепь, время охлаждения (cooldown) в миллисекундах и максимальное
число пробных вызовов во время восстановления. Все три значения должны быть
неотрицательными. Нулевой порог сбоев размыкает цепь при первом же сбое.
Нулевой лимит пробных вызовов не позволяет разомкнутой цепи допускать
восстановительные вызовы.

```verum
let mut breaker = CircuitBreaker.new(CircuitBreakerConfig.new(2, 30_000, 1));
assert(breaker.is_call_allowed());
breaker.record_failure();
assert(breaker.is_call_allowed());
breaker.record_failure();
assert(!breaker.is_call_allowed());
```

После периода охлаждения каждая успешная проверка `is_call_allowed()`
резервирует одну пробную попытку. Последующие проверки возвращают `false`,
как только достигнут лимит проб. Успешная проба замыкает цепь. Неудачная
проба запускает новый период охлаждения. Сообщение об успехе при уже
разомкнутой цепи оставляет её разомкнутой.

---

## Параллельные помощники {#parallel-helpers}

Помощники потребляют список во входном порядке. `parallel_map` возвращает по
одному значению на каждый вход, `parallel_filter_map` сохраняет каждую полезную
нагрузку `Some`, а `parallel_for_each` вызывает своего посетителя один раз
на каждый элемент. Функция отображения может возвращать владеемое значение или
ссылку на внешний аргумент с достаточным временем жизни. Интерпретатор
поддерживает посетителя, захватывающего `Shared<AtomicInt>` по значению. Он
отклоняет посетителя, изменяющего захваченную стековую переменную.

`parallel_reduce` выполняет левую свёртку и возвращает `Maybe.None` для
пустого списка. Эти четыре помощника обрабатывают входные данные последовательно
при любом количестве воркеров, включая ноль.

`parallel_scan_exclusive` (импортируется из `core.async.parallel`) принимает ассоциативную операцию и начальное значение.
Его первый выход — это начальное значение, а каждый последующий выход
включает предшествующие входы. Пустой список даёт пустой список. Непустая
длина должна быть степенью двойки. Другие длины вызывают панику.

```verum
let inputs: List<Int> = [3, 1, 4, 1];
let doubled = parallel_map(inputs, 0, |n: Int| n * 2);
let prefixes = parallel_scan_exclusive(doubled, 0, |a: Int, b: Int| a + b);
assert(prefixes[3] == 16);
```

---

## Низкоуровневые интринсики (`intrinsics.vr`) {#low-level-intrinsics-intrinsics-vr}

```verum
type ExecutorHandle is { handle: Int };

ExecutorHandle.current() -> Maybe<ExecutorHandle>
ExecutorHandle.in_async_context() -> Bool

spawn_with_env(future) -> JoinHandle<T>
executor_spawn(&exec, future) -> JoinHandle<T>
executor_block_on(future) -> Output
future_poll_sync(&mut future, &mut cx) -> Maybe<Output>
yield_now() -> IntrinsicsYieldNow

async_sleep_ms(ms) / async_sleep_ns(ns)     // реэкспортируется из core.intrinsics.runtime.async_ops
```

`ExecutorHandle.current()` считывает слот `0` контекста локальной памяти потока (`SLOT_RUNTIME = 0`)
через `core.sys.common.ctx_get(0_u8)`, возвращая `Maybe.Some(ExecutorHandle { handle: ptr as Int })`,
когда в потоке активен `AsyncRuntime`, и `Maybe.None` в противном случае.
`ExecutorHandle.in_async_context()` возвращает `ExecutorHandle.current().is_some()`.

`future_poll_sync` опрашивает `Future` один раз. Возвращает `Maybe.Some(output)`
при завершении и `Maybe.None`, пока фьючерс ожидает. Фьючерс получает waker
из `Context` вызывающего кода. Для ручного цикла опроса держите waker живым
и создавайте контекст из него для каждого опроса. Заимствованный результат
следует времени жизни своего источника. `yield_now()` возвращает фьючерс
`IntrinsicsYieldNow`, который при первом опросе вызывает
`cx.waker().wake_by_ref()` и возвращает `Poll.Pending`, а при следующем
опросе — `Poll.Ready(())`.

---

## `Waker` и `Context` {#waker-and-context}

```verum
public type affine Waker is { raw: RawWaker };
public type Context is { waker: &Waker };
public type RawWaker is { data: &unsafe Byte, vtable: RawWakerVTable };
public type RawWakerVTable is {
    clone: fn(&unsafe Byte) -> RawWaker,
    wake: fn(&unsafe Byte),
    wake_by_ref: fn(&unsafe Byte),
    drop: fn(&unsafe Byte),
};
```

| Операция | Сигнатура / поведение |
|---|---|
| `noop_waker()` | `-> Waker` — создаёт пустой waker (no-op) |
| `noop_context()` | `-> Context` — создаёт контекст опроса на основе пустого waker |
| `Context.from_waker(waker: &Waker)` | `-> Context` — оборачивает заимствованный waker для опроса |
| `cx.waker()` | `-> &Waker` — заимствует waker из `Context` |
| `waker.wake()` | поглощает waker и ставит задачу в очередь |
| `waker.wake_by_ref()` | ставит задачу в очередь без поглощения waker |
| `waker.will_wake(&other)` | `-> Bool` — сообщает, указывают ли два waker на одну и ту же задачу |
| `waker.clone()` | `-> Waker` — клонирует дескриптор уведомления |

Клон владеет своим дескриптором уведомления и может пережить исходный waker
или контекст опроса. Адаптеры, реализующие сырые обратные вызовы, конструируют
waker с помощью `unsafe { Waker.from_raw(raw) }`. Вызывающий код передаёт один
живой дескриптор и гарантирует, что каждый клон сохраняет действительные данные
и обратные вызовы. `wake_by_ref` сохраняет дескриптор. Либо `wake`, либо `drop`
его поглощает.

---

## Наследование контекстов через `.await` и `spawn` {#context-inheritance-across-await-and-spawn}

- `.await` сохраняет текущий стек контекстов без изменений.
- `spawn` делает снимок стека контекстов родителя в момент запуска.
- `nursery { spawn ... }` — задачи наследуют контексты `nursery`.
- Каналы **не** распространяют контексты (это чистые каналы передачи данных).

Правила см. в разделе **[Язык → система контекстов](/ru/docs/language/context-system)**.

---

## `semaphore` — кооперативный ограничитель задач {#semaphore-cooperative-task-limiter}

```verum
mount core.async.semaphore.AsyncSemaphore;

async fn main() {
    let sem = AsyncSemaphore.new(1);
    {
        let permit = sem.acquire().await.unwrap();
        assert_eq(sem.available_permits(), 0);
    }
    assert_eq(sem.available_permits(), 1);
    sem.close();
    assert(sem.acquire().await.is_err());
}
```

Используйте `try_acquire()`, чтобы попытаться захватить разрешение без ожидания.
Передайте разрешение операции, владеющей слотом, или вызовите `permit.release()`,
чтобы вернуть его досрочно. `add_permits(n)` увеличивает доступную ёмкость.
Закрытие семафора отклоняет новые захваты и пробуждает ожидающих.

Типичные сценарии применения:

  - ограниченный исходящий fan-out (N одновременных HTTP-запросов)
  - выдача соединений из пула БД
  - ограничение числа асинхронных CPU-интенсивных задач (N параллельных инференсов)
  - обратное давление между производителем и потребителем без канала

## `backoff` — политики задержек повторных попыток {#backoff-retry-delay-policies}

```verum
mount core.async.backoff.{Backoff, BackoffStrategy};
mount core.async.timer.sleep;
mount core.time.Duration;

let mut bo = Backoff.exponential_full_jitter(
    Duration.from_millis(100),
    Duration.from_secs(30),
).with_max_attempts(5);

loop {
    match try_operation() {
        Result.Ok(r)  => return Result.Ok(r),
        Result.Err(_) => match bo.next_delay() {
            Maybe.Some(d) => sleep(d).await,
            Maybe.None    => return Result.Err(MaxAttemptsReached),
        },
    }
}
```

Четыре стандартные для индустрии стратегии:

| Стратегия | Формула | Примечания |
| -------- | ------- | ----- |
| `ExponentialNoJitter` | `base × 2^n` | детерминированная |
| `ExponentialFullJitter` | `rand(0, base × 2^n)` | по умолчанию в AWS |
| `ExponentialDecorrelated` | `rand(base, prev × 3)` | документ AWS; лучше всего для крупных кластеров |
| `FibonacciFullJitter` | `base × F(n+1)` с джиттером | более плавный рост |

Целочисленная арифметика в микросекундах с защитой от переполнения. Как только
`base × 2^attempt` переполнит `UInt64`, сырое значение насыщается до `cap_us` —
патологические значения `max_attempts` выходят на настроенное плато вместо
переполнения по модулю.

---

## Протоколы асинхронного ввода-вывода (`core.async.io_protocols`) {#async-i-o-protocols-core-async-ioprotocols}

Протоколы асинхронного ввода-вывода на базе опроса и владеемые одноразовые
адаптеры фьючерсов (реэкспортирующие `IoResult`, `IoErrorKind` и `StreamError`
из `core.io.protocols`):

```verum
public type AsyncRead is protocol {
    fn poll_read(&mut self, cx: &mut Context, buf: &mut List<Byte>) -> Poll<IoResult<Int>>;
};

public type AsyncWrite is protocol {
    fn poll_write(&mut self, cx: &mut Context, buf: List<Byte>) -> Poll<IoResult<Int>>;
    fn poll_flush(&mut self, cx: &mut Context) -> Poll<IoResult<()>>;
    fn poll_shutdown(&mut self, cx: &mut Context) -> Poll<IoResult<()>>;
};

public type AsyncBufRead is protocol {
    fn poll_fill_buf(&mut self, cx: &mut Context) -> Poll<IoResult<List<Byte>>>;
    fn consume(&mut self, amt: Int);
};
```

| Адаптер / Фабрика | Сигнатура | Поведение |
|---|---|---|
| `ReadFuture<R>` / `read_async` | `fn read_async<R: AsyncRead>(reader: R, buf: List<Byte>) -> ReadFuture<R>` | `Future<Output = IoResult<Int>>`; опрашивает `reader.poll_read(cx, &mut self.buf)`. |
| `WriteFuture<W>` / `write_async` | `fn write_async<W: AsyncWrite>(writer: W, buf: List<Byte>) -> WriteFuture<W>` | `Future<Output = IoResult<Int>>`; повторяет цикл при частичных записях до записи всех байтов, сообщая `WriteZero` при нулевой записи для непустого ввода и `InvalidData` при выходе счётчика байтов за допустимые пределы. |
| `FlushFuture<W>` / `flush_async` | `fn flush_async<W: AsyncWrite>(writer: W) -> FlushFuture<W>` | `Future<Output = IoResult<()>>`; опрашивает `writer.poll_flush(cx)`. |

См. [`core.io`](/ru/docs/stdlib/io) для синхронных протоколов
`Read`/`Write`/`Seek`/`BufRead` и конкретных обёрток файлов и потоков.

---

## Асинхронный барьер паники (`core.async.panic_fence`) {#async-panic-boundary-core-async-panicfence}

`PanicFence<F>` оборачивает явный `Future`, чтобы паники, возникшие внутри
`F.poll`, перехватывались и преобразовывались в `Result.Err(IntrinsicPanicInfo)`
вместо незаметной раскрутки задачи исполнителя:

```verum
mount core.async.panic_fence.{PanicFence, panic_safe};
mount core.intrinsics.control.IntrinsicPanicInfo;

public type PanicFence<F: Future> is {
    inner: F,
    complete: Bool,
};

public fn panic_safe<F: Future>(future: F) -> PanicFence<F>;
// implement<F: Future> Future for PanicFence<F> {
//     type Output = Result<F.Output, IntrinsicPanicInfo>;
// }
```

- **Повторяемость при ожидании:** `Poll.Pending` сбрасывает флаг завершения, поэтому последующие опросы штатно продвигают внутренний фьючерс.
- **Одноразовое завершение:** как `Poll.Ready(Result.Ok(value))`, так и перехваченная паника (`Poll.Ready(Result.Err(info))`) завершают барьер; повторный опрос паникует с `"PanicFence polled after completion"`.
- **Владение на месте:** барьер удерживает `inner` живым до собственного удаления, позволяя готовому значению заимствовать из `inner` или контекста вызывающей стороны.
- **Явная граница `Future`:** передавайте явное значение `Future`; обычные энергичные вызовы `async fn` исполняются в момент вызова и требуют барьера в точке вызова. Используйте `panic_safe` для границ обработчиков запросов или соединений, а не для сплошной обёртки инфраструктуры исполнителя.

---

## Диагностика среды выполнения (`core.async.diagnostics`) {#runtime-diagnostics-core-async-diagnostics}

Снимки состояния асинхронной задачи только для чтения без поверхности
мутации и без утечки продолжений (в пару к `core.mem.diagnostics` и
`core.diagnostics`):

### `TaskLifecycleState` {#tasklifecyclestate}

Реализует `Display` (в нижнем регистре от `"pending"` до `"failed"`), `Debug`, `PartialEq` и `Eq`:

| Вариант | Терминальный? | Значение |
|---|---|---|
| `Pending` | Нет | Запущена, но ещё не опрашивалась. |
| `Running` | Нет | В данный момент исполняется на исполнителе. |
| `Parked` | Нет | Вернула `Poll.Pending`; ожидает `Waker`. |
| `Completed` | Да | Завершилась штатно со значением. |
| `Cancelled` | Да | Явно отменена до получения значения. |
| `Failed` | Да | Паниковала во время выполнения (сообщение в `last_error`). |

### `TaskInfo` {#taskinfo}

Реализует `Display` (однострочная сводка для журнала) и `Debug` (многострочный посмертный дамп):

| Член | Сигнатура / Тип | Описание |
|---|---|---|
| `TaskInfo.new` | `fn new(id: TaskId, state: TaskLifecycleState, name: Text, poll_count: Int, last_error: Text) -> TaskInfo` | Конструирует снимок задачи. |
| `id` | `fn id(&self) -> &TaskId` | Устойчивый идентификатор задачи. |
| `is_terminal` | `fn is_terminal(&self) -> Bool` | `true` для `Completed`, `Cancelled` или `Failed`. |
| `format_panic_context` | `fn format_panic_context(&self) -> Text` | Блок контекста паники с отступом в два пробела, включающий `id`, `state`, `name`, `poll_count` и необязательный `last_error`. |

---

## См. также {#see-also}

- **[sync](/ru/docs/stdlib/sync)** — атомики, мьютексы и условные переменные, используемые асинхронным кодом.
- **[runtime](/ru/docs/stdlib/runtime)** — `ExecutionEnv`, супервизия.
- **[time](/ru/docs/stdlib/time)** — `Duration`, `Instant`, интринсики времени.
- **[Язык → асинхронность и конкурентность](/ru/docs/language/async-concurrency)** — поверхностный синтаксис (`async fn`, `.await`, `spawn`, `nursery`, `select`).
- **[Архитектура → уровни среды выполнения](/ru/docs/architecture/runtime-tiers)** — внутреннее устройство исполнителя.
