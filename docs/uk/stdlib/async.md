---
sidebar_position: 1
title: async
description: Ф’ючери, завдання, канали, потоки, таймери, nursery, select, паралельні помічники.
status: partial
status_detail: "Покриття відповідністю залежить від API та бекенду. Деякі асинхронні програми компілюються й виконуються нативно, але це не встановлює паритет для кожного виконавця, дедлайну, шляху скасування чи очищення ресурсів. Наведена на цій сторінці послідовність LocalExecutor викликає паніку, щойно з’являється завдання для виконання, і block_on також завершується помилкою; натомість працює spawn з очікуванням дескриптора — див. розділ LocalExecutor."
locale: "uk"
canonicalId: "stdlib/async"
canonicalSha256: "1702f2246259f528"
slug: "/uk/docs/stdlib/async"
---

# `core.async` — Асинхронне виконання {#core-async-asynchronous-execution}

**Перевірки бекендів:** перевірки HTTP в інтерпретаторі охоплюють бінарні відповіді, дедлайни заголовків, скасування до початку читання та загальний дедлайн для заголовків, що надходять повільно. Той самий повний шлях HTTP не має нативної валідації AOT. Нативні перевірки охоплюють успішне енергійне виконання обробника, типізовані помилки та перехоплені паніки; вони не підтверджують загальної коректності скасування чи очищення ресурсів. Див. [енергійне асинхронне обчислення](/uk/docs/language/async-concurrency#async-functions) та [час життя вартового](/uk/docs/language/async-concurrency#mutex-rwlock).

Повний інструментарій для асинхронності в **Рівні 3 (`runtime`)**: протокол `Future`, виконавці, канали, асинхронні потоки, таймери та інтервали, структурована конкурентність (`nursery`), перегони (`select`), протоколи асинхронного вводу-виводу, межі паніки, діагностика, автоматичні вимикачі, політики повторних спроб і паралельні помічники.

## Вибір асинхронного примітива {#choosing-an-async-primitive}

Почніть із високорівневого примітива, який відповідає вашому шаблону координації; спускайтеся до `Poll<T>` і `Waker` нижче лише під час реалізації власних ф’ючерів або потоків.

| Потреба | Використовуйте | Модуль |
|---|---|---|
| Одинична асинхронна операція | `async fn` + `.await` | Вбудований у мову + `core.async.future` |
| Конкурентні дочірні завдання, обмежені областю видимості | `nursery { ... }` / `NurseryErrorBehavior` | `core.async.nursery` |
| Відокремлене фонове завдання | `spawn` + `JoinHandle<T>` | `core.async.task`, `core.async.spawn_with` |
| Передавання повідомлень точка-точка (MPSC / обмежений) | `channel` / `Sender` / `Receiver` | `core.async.channel` |
| Розсилання подій один-до-багатьох | `BroadcastChannel` / `LagPolicy` | `core.async.broadcast` |
| Перегони кількох асинхронних гілок | `select { ... }` / `Either<A, B>` | `core.async.select` |
| Асинхронна послідовність значень | `Stream` / `AsyncIterator` | `core.async.stream`, `core.async.async_iterator` |
| Обмеження кількості конкурентних операцій | `Semaphore` / `SemaphorePermit` | `core.async.semaphore` |
| Очікування, таймаут або періодичний тік | `sleep`, `timeout`, `Interval`, `Backoff` | `core.async.timer`, `core.async.interval`, `core.async.backoff` |
| Ізоляція панік усередині явного ф’ючера | `panic_safe(future)` | `core.async.panic_fence` |

## Швидкий старт {#quick-start}

Пишіть `async fn` і `.await` безпосередньо або компонуйте типізовані скінченні автомати `Poll<T>` під час реалізації власних ф’ючерів:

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

## Статус модулів {#module-status}

Кожен модуль `core.async.*` має явний статус відповідності, що описує виміряне покриття та область дії бекендів для кожного API. Статус є таблицею істинності для програмного інтерфейсу модуля, перевіреною тестами `core-tests/async/<module>/` як під `verum test --interp` (інтерпретатор VBC Рівня 0), так і під `verum test --aot` (нативний AOT LLVM Рівня 1, `--test-threads 1`).

| Статус | Значення |
|---|---|
| **complete** | Усе, що вимагає **stable**, плюс рівень покриття, який інвентар відповідності встановлює для найвищої оцінки: алгебричні закони зафіксовані тестами властивостей, міжмодульну інтеграцію зі стандартною бібліотекою верифіковано, а результати аудиту модуля реалізовано або маршрутизовано. Завершення також вимагає наскрізних перевірок як в інтерпретаторі, так і в нативному бекенді AOT; сам по собі статус **stable** цього не гарантує. |
| **stable** | Покритий набір тестів проходить під інтерпретатором. Нативне покриття має зазначатися окремо; цей статус не встановлює паритет бекендів. Див. [спільну конвенцію статусів](./status-convention.md#status-keywords). |
| **partial** | Лише підмножина API має виміряне покриття. Перш ніж використовувати модуль, ознайомтеся з обмеженнями конкретного бекенду; сам факт успішного або неігнорованого тесту не є гарантією безпечності для продакшену. |
| **regression-only** | Модуль заблоковано дефектами стандартної бібліотеки або рівня мови вище за течією. Тести публічного API не проходять; лише регресійні тести з позначкою `@ignore` фіксують відомі форми збоїв. Уникайте використання в продакшені. |
| **undocumented** | Документація в цьому довіднику є авторитетною, але модуль не маршрутизовано через набір відповідності `core-tests/`; подробиці виконання дивіться в оголошеннях вихідного коду. |
| **unverified** | Набір відповідності не запускався для цього модуля, тому жоден запис у цьому рядку не є вимірюванням. Відмінність від **undocumented**: модуль ДОДАНО до `core-tests/`, але в інвентарі відповідності не зафіксовано жодного результату. |

| Модуль | Статус | Набір відповідності |
|---|---|---|
| `poll.vr`          | **partial** | [core-tests/async/poll](https://github.com/verum-lang/verum/tree/main/core-tests/async/poll) — модульні тести, тести властивостей, інтеграційні тести та регресійні тести-запобіжники охоплюють двостанову алгебру. |
| `waker.vr` | **partial** | [core-tests/async/waker](https://github.com/verum-lang/verum/tree/main/core-tests/async/waker) — `Waker.will_wake` порівнює адресу даних і два зворотні виклики пробудження. Клон порівнюється як рівний своєму джерелу. Два незалежно створені значення `noop_waker()` можуть порівнюватися як нерівні в інтерпретаторі. |
| `future.vr`        | **partial**  | [core-tests/async/future](https://github.com/verum-lang/verum/tree/main/core-tests/async/future) — конструювання, варіанти `SelectResult` та взаємодія з `Maybe`. Самокерівні ф’ючери можуть повертати власне значення або посилання, яке утримується для викликача. Узагальнені `join` і `select` мають додаткові обмеження володіння. |
| `backoff.vr`       | **partial**  | [core-tests/async/backoff](https://github.com/verum-lang/verum/tree/main/core-tests/async/backoff) — варіанти `BackoffStrategy`, покриття зіставленням зі зразком і генератори затримок `Backoff` із джитером (`exponential_no_jitter`, `exponential_full_jitter`, `exponential_decorrelated`, `fibonacci_full_jitter`) на основі `random_u64` проходять під `--interp`. |
| `task.vr`          | **partial**  | [core-tests/async/task](https://github.com/verum-lang/verum/tree/main/core-tests/async/task) — ідентифікатори завдань та алгебра помилок приєднання мають сфокусоване покриття; повне виконання планувальника залишається обмеженим інтеграцією із середовищем виконання. |
| `diagnostics.vr`   | **partial**  | [core-tests/async/diagnostics](https://github.com/verum-lang/verum/tree/main/core-tests/async/diagnostics) — варіанти життєвого циклу `TaskLifecycleState`, розбиття, класифікація термінальних станів та гістограми `List`. Чистий модуль типів даних — без залежності від середовища виконання. |
| `cancellation.vr` | **partial** | [core-tests/async/cancellation](https://github.com/verum-lang/verum/tree/main/core-tests/async/cancellation) — очікувальний спостерігач може замінити свій waker або знятися з реєстрації при знищенні (drop). Скасування пробуджує зареєстрованих спостерігачів і публікує причину перед викликом зворотних викликів. |
| `channel.vr`       | **partial**  | [core-tests/async/channel](https://github.com/verum-lang/verum/tree/main/core-tests/async/channel) — алгебра варіантів `TrySendError` та `TryRecvError`, відновлення корисного навантаження та класифікація сигналів повтору. |
| `broadcast.vr`     | **partial**  | [core-tests/async/broadcast](https://github.com/verum-lang/verum/tree/main/core-tests/async/broadcast) — `BroadcastRecvError`, `TryRecvResult<T>`, `LagPolicy` та взаємодія з `Maybe`. |
| `select.vr`        | **partial**  | [core-tests/async/select](https://github.com/verum-lang/verum/tree/main/core-tests/async/select) — `Either<A,B>`, `SelectError` та облік результатів перегонів. |
| `nursery.vr`       | **partial**  | [core-tests/async/nursery](https://github.com/verum-lang/verum/tree/main/core-tests/async/nursery) — політики `NurseryErrorBehavior` та впорядкування пріоритетів і серйозності. |
| `spawn_config.vr`  | **partial**  | [core-tests/async/spawn_config](https://github.com/verum-lang/verum/tree/main/core-tests/async/spawn_config) — `RestartPolicy`, `IsolationLevel`, впорядкування `Priority` та класифікація перезапусків. |
| `spawn_with.vr`    | **partial**  | [core-tests/async/spawn_with](https://github.com/verum-lang/verum/tree/main/core-tests/async/spawn_with) — життєвий цикл автоматичного вимикача `CircuitState` (`Closed` → `Open` → `HalfOpen` → `Closed`) та класифікація спроб. |
| `executor.vr`      | **partial** (конфігураційна поверхня) | [core-tests/async/executor](https://github.com/verum-lang/verum/tree/main/core-tests/async/executor) — конфігураційна поверхня проходить під `--interp`: конструювання `RuntimeBuilder`, його сетери та повні ланцюжки будівника, пресети `AsyncRuntimeConfig` (`default` / `cpu_bound` / `io_bound`) і поверхня сетерів, масові контейнери будівників та алгебричні закони, яким підпорядковуються пресети. Живі цикли `block_on(future)` не мають паритету нативного середовища виконання. |
| `stream.vr`        | **partial**  | [core-tests/async/stream](https://github.com/verum-lang/verum/tree/main/core-tests/async/stream) — модульні, властивісні, інтеграційні та регресійні набори проходять під `--interp`, охоплюючи закони `size_hint` на межах `empty` / `once` / `repeat`, фіксацію вичерпання в циклі опитування, завершення під керуванням генератора через `stream_from_fn`, вичерпання `List` через ручний драйвер опитування та клонування узагальнених елементів. Покриття ланцюжків адаптерів (`map` / `filter` / `take` один поверх одного) залишається частковим через диспетчеризацію в обмежених блоках `implement`. |
| `generator.vr`     | **unverified** | [core-tests/async/generator](https://github.com/verum-lang/verum/tree/main/core-tests/async/generator) — прив’язаний до середовища виконання; потребує покриття на тестовому стенді виконавця |
| `timer.vr`         | **partial**  | [core-tests/async/timer](https://github.com/verum-lang/verum/tree/main/core-tests/async/timer) — поверхня конструювання для `Sleep`, `SleepUntil` та `Delay`, поділ `TimerInterval` на негайне спрацювання та перший тік, повні цикли скінченного автомата усунення брязкоту (debounce) і дроселювання (throttle), відхилення немонотонного моменту часу, скидання й повторне захоплення на репрезентативних інтервалах та рівність `TimeoutError`. |
| `interval.vr`      | **stable**   | [core-tests/time/interval](https://github.com/verum-lang/verum/tree/main/core-tests/time/interval) · [core-tests/async/interval](https://github.com/verum-lang/verum/tree/main/core-tests/async/interval) — компенсація дрейфу блокувального `Interval.tick()`, конструктори `AsyncInterval`, `reset()` та обмеження від’ємного періоду; живе опитування потоку `AsyncInterval` потребує активного виконавця. |
| `io_protocols.vr`  | **partial**  | [core-tests/io/async_protocols](https://github.com/verum-lang/verum/tree/main/core-tests/io/async_protocols) — `AsyncRead`, `AsyncWrite`, `AsyncBufRead` та опитування власного `WriteFuture<W>` через стани очікування, часткового прогресу, `WriteZero` та помилок вводу-виводу. |
| `parallel.vr` | **partial** (інтерпретатор) | Помічники для колекцій обробляють елементи по порядку. Інтерпретатор підтримує захоплення за володінням і відхиляє змінні захоплення зі стека у відвідувачі. [Тести колекцій](https://github.com/verum-lang/verum/tree/main/core-tests/async/parallel) |
| `panic_fence.vr` | **partial** (інтерпретатор) | [core-tests/async/panic_fence](https://github.com/verum-lang/verum/tree/main/core-tests/async/panic_fence) — обгорніть явний ф’ючер за допомогою `panic_safe(future)`. Опитування зі статусом `Pending` можна повторити. Готове опитування повертає `Result.Ok(value)`, а паніка під час внутрішнього опитування повертає `Result.Err(info)` з повідомленням і необов’язковим місцем виникнення. Обидва результати завершують бар’єр. Повторне його опитування спричиняє паніку. Бар’єр зберігає свій внутрішній ф’ючер до моменту знищення самого бар’єра, тому готове значення може позичати його. |
| `semaphore.vr` | **partial** | [core-tests/async/semaphore](https://github.com/verum-lang/verum/tree/main/core-tests/async/semaphore) — захоплення в черзі, скасування, повернення дозволу та закриття. |
| `async_iterator.vr`| **complete** (поверхня протоколів) | [core-tests/async/async_iterator](https://github.com/verum-lang/verum/tree/main/core-tests/async/async_iterator) — модульні тести, тести властивостей, інтеграційні та регресійні набори проходять під інтерпретатором. Охоплює підключення `AsyncIterator` та `IntoAsyncIterator`, узагальнення з обмеженнями протоколів (`A: AsyncIterator`, `B: IntoAsyncIterator + Clone`), загальне самоперетворення `IntoAsyncIterator`, проєкцію асоційованого типу `B.IntoAsyncIter` на межах функцій та сигнатури повного циклу `List<A: AsyncIterator>`. Загальна реалізація `Stream`→`AsyncIterator` не надається; кожен тип форми `Stream` містить власну пряму реалізацію `AsyncIterator` у своєму модулі. |
| `intrinsics.vr`    | **partial**  | [Тести опитування](https://github.com/verum-lang/verum/tree/main/core-tests/async/intrinsics) охоплюють готові корисні навантаження, очікувальний ф’ючер і надане викликачем сповіщення пробудження. Операції `spawn` та `sleep` вимагають налаштованого виконавця. |

### Покриття бекендів {#backend-coverage}

Базова енергійна асинхронна програма компілюється у нативний виконуваний файл:

```verum
async fn work() -> Int { 21 }

async fn main() {
    let v = work().await;
    print(f"async={v + v}");
}
```

`verum build` створює нативний бінарний файл, зафіксованим виведенням якого є `async=42`. Ця контрольна перевірка встановлює базове енергійне асинхронне виконання, але не повну коректність виконавця чи очищення ресурсів.

Захоплений дозвіл семафора споживає один слот. Явне звільнення і вихід з області видимості повертають цей слот один раз. Очікувачі захоплюють дозволи в порядку черги. Якщо сповіщеного очікувача знищено до того, як він забрав дозвіл, пробуджується наступний активний очікувач. Закриття семафора пробуджує очікувальних споживачів із помилкою `SemaphoreError.Closed`.

## `Poll<T>` — двостанова алгебра {#poll-the-two-state-algebra}

> **Статус: partial.**
> Покрито модульними тестами, тестами властивостей, інтеграційними тестами та
> регресійними тестами-запобіжниками в інтерпретаторі (`--interp`) та AOT
> (`--aot --test-threads 1`). Охоплює закони форми `Functor` (тотожність,
> композиція, `Pending` як поглинальний елемент), повний цикл ізоморфізму з
> `Maybe` та протоколи `Eq` / `Clone` / `Default` на репрезентативній області
> значень `Int`. Набір відповідності:
> [core-tests/async/poll](https://github.com/verum-lang/verum/tree/main/core-tests/async/poll).

Фундаментальна алгебра станів опитування. Кожна асинхронна поверхня у стандартній бібліотеці (`Future.poll`, `Stream.poll_next`, `AsyncIterator.poll_next`, перевірки скасування, …) повертає `Poll<T>` як сигнал завершення на гарячому шляху.

```verum
public type Poll<T> is
    | Ready(T)      // обчислення завершилося зі значенням
    | Pending;      // не завершено — викликач має опитати повторно
```

### Предикати {#predicates}

```verum
p.is_ready() -> Bool         // O(1), вбудовано (inlined)
p.is_pending() -> Bool       // O(1), вбудовано (inlined); is_ready ⊕ is_pending = true ∀ p
```

### Функторне відображення {#functorial-map}

```verum
p.map<U, F: fn(T) -> U>(self, f: F) -> Poll<U>
```

`Pending` є поглинальним елементом: `Pending.map(f) == Pending` для будь-якої `f`; замикання ніколи не викликається. `Ready(t).map(f)` матеріалізує `Ready(f(t))`.

```verum
let p: Poll<Int>  = Poll.Ready(3);
let q: Poll<Int>  = p.map(|x| x * 2);              // Poll.Ready(6)
let r: Poll<Text> = p.map(|x| f"{x}");             // Poll.Ready("3")
```

### Видобування значення {#extraction}

```verum
p.unwrap(self)            -> T                  // панікує, якщо Pending
p.unwrap_or(self, default: T) -> T              // Pending → default
p.ready(self)             -> Maybe<T>           // Pending → None
```

`p.ready()` — канонічний міст до `Maybe<T>`: `Ready(t) ↔ Some(t)` і `Pending ↔ None`. Зворотний напрямок забезпечує наведена нижче реалізація `From<Maybe<T>>`; разом вони утворюють структурний ізоморфізм між `Poll<T>` та `Maybe<T>` на спостережуваній поверхні.

### Перетворення {#conversions}

```verum
From<Maybe<T>> for Poll<T>           // Some(t) -> Ready(t), None -> Pending
```

> **Конструювання `Poll.Ready`.** Надається лише `From<Maybe<T>> for Poll<T>`,
> щоб перетворення з `Maybe<U>` ніколи не перекривалося з загальною реалізацією
> `From<T>`. Пишіть `Poll.Ready(value)` безпосередньо для обгортання конкретного
> значення; це явна й однозначна форма, що знижується безпосередньо в конструктор
> варіанта.

### `Poll<Result<T, E>>` — композиція асинхронних результатів {#poll-async-result-composition}

`map_ok` / `map_err` визначені на формі `Poll<Result<T, E>>`, щоб асинхронні функції з `Output`, що дорівнює `Result<T, E>`, компонувалися без проміжної деструктуризації.

```verum
Poll.ready_ok(t: T)   -> Poll<Result<T, E>>     // скорочення для Ready(Ok(t))
Poll.ready_err(e: E)  -> Poll<Result<T, E>>     // скорочення для Ready(Err(e))

p.map_ok<U, F>(self, f: F) -> Poll<Result<U, E>>      // F: fn(T) -> U
p.map_err<U, F>(self, f: F) -> Poll<Result<T, U>>     // F: fn(E) -> U
```

`Pending` залишається поглинальним елементом на обох гілках: `Pending.map_ok(f) == Pending` та `Pending.map_err(f) == Pending`. `Ready(Err(e)).map_ok(f) == Ready(Err(e))` (без повторного обгортання); симетрично для `map_err`.

```verum
let p: Poll<Result<Int, Text>> = Poll.ready_ok(10);
let mid: Poll<Result<Int, Text>> = p.map_ok(|x| x + 1);
let after: Poll<Result<Int, Text>> = mid.map_ok(|x| x * 2);  // Ready(Ok(22))
```

### Реалізації протоколів {#protocol-implementations}

```verum
implement<T: Eq>      Eq      for Poll<T>;     // структурна на Ready/Pending
implement<T: Clone>   Clone   for Poll<T>;
implement<T>          Default for Poll<T>;     // = Pending
implement<T: Debug>   Debug   for Poll<T>;     // "Ready(<t>)" | "Pending"
```

### Алгебричні закони {#algebraic-laws}

Усі зафіксовані у `core-tests/async/poll/property_test.vr`:

| Закон | Твердження |
|---|---|
| **Тотожність функтора** | `p.map(\|x\| x) == p` |
| **Композиція функтора** | `p.map(g).map(f) == p.map(\|x\| f(g(x)))` |
| **Pending поглинає map** | `Pending.map(f) == Pending` |
| **Повний цикл Maybe** | `Poll.from(p.ready()) == p` |
| **Збереження гілки Result** | `Ready(Err(e)).map_ok(f) == Ready(Err(e))`; симетрично для `map_err` |
| **Рефлексивність / симетричність / транзитивність Eq** | стандартні закони рівності на двоваріантному носії |
| **Інваріантність Default** | `Poll.default() = Pending` для кожного типу корисного навантаження |

### Зіставлення зі зразком {#pattern-matching}

`Poll<T>` є вичерпним на двох гілках; поєднуйте його вкладено з `Maybe` або `Result` для поширених складених зразків:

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

`FutureExt.map` викликає свій зворотний виклик один раз, коли вхідний ф’ючер видає `Ready`. Наприклад, припустімо, що `reading` видає `Pending` двічі, а потім `Ready(41)`. Якщо `adjust` додає `32` до цілого числа, `reading.map(adjust).await` поверне `73`.

`FutureExt.block()` споживає ф’ючер і опитує його за допомогою порожнього пробуджувача (no-op waker). Після `Pending` він поступається поточним потоком виконання (yields) та опитує знову. Використовуйте його для ф’ючерів, які просуваються на послідовних опитуваннях. Для ф’ючерів, яким для пробудження потрібна подія введення-виведення, таймер або канал, використовуйте асинхронне середовище виконання.

Ф’ючер може повертати посилання, передане його викликачем. Наприклад, ф’ючер, що містить `source: &Int`, може повертати `Pending`, доки оновлює поле `Bool`, а потім повернути `Poll.Ready(self.source)`. Викликач має тримати вихідне ціле число живим під час використання результату. Посилання на власне поле спожитого ф’ючера або на тимчасовий контекст опитування не може покинути `block()`.

Коли конкретний ф’ючер повертає посилання, надане викликачем, `.await` зберігає час життя цього посилання крізь `Pending` та `Ready`. Якщо `poll` повертає `&self.value`, зберігайте ф’ючер у локальному зв’язуванні. Використайте посилання до наступного опитування або зміни ф’ючера.

В інтерпретаторі очікування тимчасового ф’ючера знищує його один раз, коли опитування повертає `Ready` або викидає виняток. Викликач отримує вихідне викинуте значення. Очікування іменованого ф’ючера тримає його живим, доки власник його не знищить.

Очікування параметра типу `F: Future` викликає його вибраний метод `poll`. Узагальнена асинхронна функція може передати ф’ючер далі й повернути `F.Output`. Для результату, який позичає значення викликача, тримайте це значення живим до останнього використання результату. У нативному коді розіменування посилання, захопленого гілкою `select`, може повертати його адресу.

Узагальнена функція може публікувати, який саме ф’ючер вона очікує. Наприклад, `async fn finish<F: Future>(job: F) -> F.Output { job.await }` можна імпортувати й викликати з ф’ючером, який повертає посилання, надане викликачем. Викликачу потрібні докази, що вибраний `poll` повертає саме це посилання. Результат, що вказує всередину спожитого ф’ючера або його тимчасового контексту опитування, отримує `E312`. Функція, яка лише повертає окреме резервне значення, може прийняти той самий ф’ючер без його опитування.

Імпортована реалізація, архів якої надає лише оголошення `poll`, може видати `E312` для результату-посилання, зокрема повернутого через `Poll.Ready(self.source)`. Перевіряльнику потрібне походження цього посилання.

### Фабрики {#factories}

```verum
ready(value) -> ReadyFuture<T>             // завершується негайно
pending<T>() -> PendingFuture<T>         // ніколи не завершується
lazy(|| compute()) -> Lazy<F, T>           // відкладене замикання
```

### Комбінатори (також доступні на `FutureExt`) {#combinators-also-available-on-futureext}

```verum
join(fut1, fut2)               -> Join2<Fut1, Fut2>      // (O1, O2)
join3(fut1, fut2, fut3)        -> Join3                   // (O1, O2, O3)
join_all(futures).await        -> List<Output>
try_join_all(futures).await    -> Result<List<T>, E>      // для дочірніх, що повертають Result<T, E>
try_join(fut1, fut2)           -> Result<(O1, O2), E>     // швидка відмова на Err
select(fut1, fut2)             -> Select2                 // перемагає перший завершений
select_either(fut1, fut2)      -> Either<A, B>
race(fut1, fut2)               -> T                       // переможець; той, хто програв, скасовується
select_all(futures).await      -> Result<SelectAllResult<T, F>, SelectError>
try_first(futures).await       -> Result<T, TryFirstError<E>>
timeout(duration, future)      -> Timeout<F>             // Output = Result<F.Output, TimeoutError>
timeout_ms(ms, future)         -> Timeout<F>
```

`core.async.select.select_all` опитує ф’ючери в порядку вхідного списку, доки один не стане готовим. Його `value` та індекс з нуля `index` ідентифікують переможця. Список `remaining` передає решту ф’ючерів викликачу в їхньому початковому порядку. Порожній вхід повертає `SelectError.EmptyInput`.

`core.async.select.try_first` очікує кожен ф’ючер у порядку вхідного списку, доки один не завершиться успішно. Він повертає це значення та звільняє неопитані ф’ючери. Якщо кожен ф’ючер зазнає невдачі, повертає `TryFirstError.LastError` з останньою помилкою. Порожній вхід повертає `TryFirstError.EmptyInput`.

`try_join_all(futures).await` опитує дочірні ф’ючери в порядку вхідного списку. Коли дочірній ф’ючер повертає помилку, виклик негайно повертає цю помилку й звільняє інші дочірні ф’ючери. У разі успіху значення з’являються в порядку вхідного списку, навіть якщо пізніші дочірні ф’ючери завершуються першими. Порожній вхід успішно повертає порожній список.

`join(left, right).await` зберігає порядок двох входів. Якщо кожен дочірній ф’ючер повертає посилання, надане викликачем, пара утримує ці два посилання. Обидва посилання й надалі вказують на вихідні цілі числа. Наприклад, розіменування результатів для входів, що посилаються на `41` і `32`, дає суму `73`.

Очікувальне опитування залишає обидва дочірні ф’ючери живими. Коли обидва завершуються на наступному опитуванні, `join` повертає їхні результати та один раз звільняє кожен дочірній ф’ючер. У `select`, якщо лівий дочірній ф’ючер очікує, а правий повертає `73`, результатом буде `SelectResult.Right(73)`. Обидва дочірні ф’ючери вже звільнені на момент повернення цього опитування.

`core.async.future.select(left, right).await` опитує спершу лівий дочірній ф’ючер. Якщо обидва готові, повертає `SelectResult.Left` і знищує правий дочірній ф’ючер. Дочірній ф’ючер-переможець може повернути посилання на значення, що належить викликачу. Кожен дочірній ф’ючер має утримувати посилання на власні поля та на контекст опитування в межах свого `poll`. Якщо перевіряльник не може встановити цей час життя, виклик отримує `E312`.

---

## Завдання {#tasks}

API завдань оголошено в [`core.async.task`](https://github.com/verum-lang/verum/blob/main/core/async/task.vr). Отримуйте `TaskId` через `Task.id()`, `JoinHandle.id()` або `TaskId.new()` (його поле `public id: Int` доступне для читання безпосередньо або через `as_int()`), а порівнюйте чи хешуйте ідентифікатори через `PartialEq`, `Eq`, `Hash` і `Debug`. `JoinError` реалізує `PartialEq`, `Eq`, `Debug` та `Display`; його варіантами є `Cancelled` і `Panicked`.

| Операція | Результат / поведінка |
| --- | --- |
| `spawn(future)` | `JoinHandle<F.Output>` для переданого ф’ючера |
| `spawn_blocking(f)` | `JoinHandle<T>` для блокувальної функції, що повертає `T` |
| `spawn_detached(future)` | Запускає завдання без дескриптора приєднання |
| `yield_now()` | `YieldNow`, ф’ючер кооперативного планування |
| `h.cancel()` | Надсилає запит на скасування `JoinHandle` |
| `h.detach()` | Від’єднує дескриптор, тож завдання продовжує виконуватися незалежно |
| `h.is_finished()` | `Bool` |
| `h.id()` | `TaskId` |
| `h.await` | `Result<T, JoinError>` через реалізацію `Future` для дескриптора |

Блокувальний зворотний виклик може передати власне значення своєму робітникові. Передайте іменовану синхронну функцію або передайте `move`-замикання безпосередньо до `spawn_blocking`. Захоплені значення та результат мають реалізовувати `Send`. Наприклад, якщо `input` володіє записом `Send`, де `n` дорівнює `74`, то `spawn_blocking(move || { input.n + 3 })` створює дескриптор, який завершується з `Result.Ok(77)`. Захоплення посилання на локальну змінну викликача не проходить перевірку передачі.

Його реалізація `Future` додає результат приєднання: для завдання, чиє `T` дорівнює `Result<Value, WorkError>`, його `Output` становить `Result<Result<Value, WorkError>, JoinError>`. Помилка застосунку та помилка приєднання належать до різних рівнів; `Cancelled` і `Panicked` не мають корисного навантаження.

**Відоме обмеження:** ключове слово `spawn` також має шлях дескриптора завдання компілятора, який безпосередньо видає результат тіла завдання. Не слід припускати наявність методів бібліотечного запису та `Future.Output` для кожного дескриптора ключового слова або намагатися отримати їх додаванням анотації. Див. [контракти завершення завдань](/uk/docs/cookbook/async-basics#task-results-and-join-errors), перш ніж зберігати дескриптори в колекції або узагальненій обгортці.

### `JoinSet<T>` — динамічна колекція завдань {#joinset-dynamic-task-collection}

Імпортуйте `JoinSet` явно з `core.async.task` (корінь `core.async` його не реекспортує):

```verum
mount core.async.task.JoinSet;

let mut set: JoinSet<Int> = JoinSet.new();
set.spawn(task_a());
set.spawn(task_b());

// `JoinSet<T>` САМ є ф’ючером — `implement<T> Future for JoinSet<T>`
// з `Output = Result<T, JoinError>`. Його очікування видає ПЕРШЕ
// завершене завдання й видаляє його з набору, тому умовою циклу
// є перевірка на порожність. Методу `join_next` немає.
// Також надає `len()`, `cancel_all()` і `detach_all()`.
while !set.is_empty() {
    let res = set.await;
    match res {
        Result.Ok(value) => ...,
        Result.Err(JoinError.Cancelled) => ...,
        Result.Err(JoinError.Panicked)  => ...,   // без корисного навантаження
    }
}
```

---

## Канали {#channels}

### MPSC — `Sender<T>` / `Receiver<T>` {#mpsc-sender-receiver}

Кожна кінцева точка є афінною. Переміщення відправника в запис передає цього відправника записові. Викликайте `tx.clone()`, коли надсилати мають два власники. Знищення одного відправника залишає його колег під’єднаними. Після знищення останнього відправника отримувач може вичерпати повідомлення в черзі, а потім `try_recv()` повідомить `TryRecvError.Disconnected`. Знищення отримувача змушує `try_send(value)` повертати ненадіслане значення у `TrySendError.Disconnected(value)`.

```verum
channel<T>() -> (Sender<T>, Receiver<T>)                // необмежений (`core.async`)
bounded<T>(capacity) -> (Sender<T>, Receiver<T>)        // (`core.async.channel`)
unbounded_channel<T>()                                  // псевдонім у `core.async.channel`
bounded_channel<T>(cap)                                 // псевдонім у `core.async.channel`

// Синхронний API
tx.send(value)  -> Result<(), SendError<T>>               // блокується (futex), якщо обмежений канал заповнений
tx.try_send(value) -> Result<(), TrySendError<T>>         // Full | Disconnected
tx.send_timeout(value, d) -> Result<(), SendError<T>>     // з дедлайном

// Асинхронний API — очікуваний (awaitable) зі зворотним тиском на основі waker
tx.send_async(value) -> SendFut<T>                        // Future<Result<(), SendError<T>>>
tx.send_cancellable(value, &token).await                  // Result<(), CancellableSendError<T>>
tx.closed() -> ChannelClosed<T>                           // Future<()>; завершується при закритті

// Інспекція
tx.is_closed() -> Bool                                    // == is_disconnected
tx.is_disconnected() -> Bool
tx.capacity() -> Maybe<Int>
tx.len() -> Int

// Отримувач (також реалізує Future<Output = Maybe<T>> та AsyncIterator<Item = T>)
rx.recv() -> Maybe<T>                                     // синхронне блокування
rx.recv_fut() -> RecvFut<T>                               // явний асинхронний Future
rx.recv_cancellable(&token).await                         // Result<Maybe<T>, CancellationError>
rx.recv_many(&mut buf, max) -> Int                        // пакетне вичерпання в buf під одним блокуванням
rx.recv_batch(max) -> List<T>                             // пакетне вичерпання з поверненням List<T>
rx.try_recv() -> Result<T, TryRecvError>                  // Empty | Disconnected
rx.close() / rx.len() / rx.is_empty() / rx.is_closed()

// Receiver реалізує Stream<Item = T> — працює з `for await msg in rx { ... }`
// та всіма комбінаторами StreamExt (map, filter, take тощо).
```

### Асинхронний зворотний тиск {#async-backpressure}

Відправну кінцеву точку можна клонувати. Отримувальна кінцева точка має одного власника й може переміщуватися. Обмежений канал приймає `send_async(value)` негайно, якщо в ньому є місце. Готове надсилання завершується без клонування свого waker. Коли черга заповнена, опитування реєструє waker відправника. Якщо під час реєстрації звільняється місце або отримувач закривається, відправник планує ще одне опитування. Вилучення повідомлення пробуджує відправників, що очікують, для повторної спроби. Знищення очікувального надсилання видаляє його реєстрацію.

Кожен виклик `rx.recv_fut()` створює ф’ючер із власною реєстрацією пробудження. Кілька ф’ючерів отримання можуть очікувати на одній і тій самій кінцевій точці. Знищення одного скасовує його очікування й залишає інших читачів зареєстрованими. Повторне опитування очікувального отримання замінює його waker. Буферизоване повідомлення доставляється один раз, а закритий, вичерпаний канал повертає `Maybe.None`. Обидва готові шляхи пропускають клонування waker.

Закриття отримувача пробуджує очікувальні надсилання. Наступне опитування повертає `Result.Err(SendError(value))` із вихідним ненадісланим значенням. Посилання, збережене в повідомленні, утримує час життя свого референта. Повідомлення, що вже перебувають у черзі, залишаються доступними для отримувача. Синхронний `send(value)` очікує на ту саму умову місткості за допомогою слова очікування ОС.

### Інтеграція зі скасуванням {#cancellation-integration}

Обидва асинхронні варіанти приймають параметр `&CancellationToken` через `*_cancellable` — при спрацюванні токена ф’ючер негайно завершується з `Err(CancellationError)` або `Err(CancellableSendError.Cancelled(..))`, знімає реєстрацію свого waker і повертає керування. Шаблон:

```verum
select {
    msg = rx.recv_cancellable(&shutdown).await => match msg {
        Ok(Some(v)) => handle(v),
        Ok(None)    => return,   // канал закрито
        Err(_)      => return,   // спрацювало завершення роботи
    },
    _ = idle_timeout.await => return,
}
```

### Одноразовий канал — `oneshot<T>()` {#one-shot-oneshot}

```verum
mount core.async.channel.{oneshot, RecvError};


async fn one_reply() -> Result<Int, RecvError> {
    let (sender, receiver) = oneshot<Int>();
    let _ = sender.send(73);
    receiver.await
}
```

Кожна кінцева точка має одного власника. `oneshot<T>()` синхронізує публікацію (`OneshotSender.send`), закриття при знищенні відправника (`Drop for OneshotSender<T>`), опитування отримувача (`Future for OneshotReceiver<T>`) і знищення отримувача (`Drop for OneshotReceiver<T>`) під одним блокуванням стану, тож паралельні викликачі не можуть спостерігати хибний `RecvError` під час публікації відправником, а надіслане значення споживається щонайбільше один раз. Знищення ненадісланого відправника пробуджує очікувального отримувача з `Err(RecvError)`. Якщо отримувача вже знищено, `send(value)` повертає ненадіслане значення в `Err(value)`. Знищення `OneshotReceiver` негайно звільняє як очікуваний `Waker`, так і будь-яке неспожите надіслане значення, причому всі зворотні виклики `Waker` і знищення корисного навантаження чи `Waker` виконуються поза охоронцем м'ютекса.

### Широкомовний (MPMC) — `broadcast_channel` {#broadcast-mpmc-broadcastchannel}

```verum
broadcast_channel<T>(capacity) -> (BroadcastSender<T>, BroadcastReceiver<T>)
broadcast_channel_with<T>(capacity, policy) -> (BroadcastSender<T>, BroadcastReceiver<T>)

// Відправник
tx.send(value) -> Result<Int, BroadcastSendError<T>>      // повертає кількість слухачів
tx.clone() -> BroadcastSender<T>                           // багато виробників
tx.subscribe() -> BroadcastReceiver<T>                     // новий отримувач, починаючи з цього моменту
tx.receiver_count() -> Int
tx.sender_count() -> Int
tx.is_closed() -> Bool
tx.close()

// Отримувач — реалізує Future ТА Stream
rx.recv() -> BroadcastRecv<T>                              // очікуваний (awaitable) ф’ючер
rx.recv_cancellable(&token) -> Result<Result<T, BroadcastRecvError>, CancellationError>
rx.try_recv() -> TryRecvResult<T>                          // Value/Empty/Closed/Lagged
rx.len() -> Int
rx.is_empty() -> Bool
```

### Політики відставання — `LagPolicy` {#lag-policies-lagpolicy}

Отримувач застосовує свою політику відставання під час наступного опитування або виклику `try_recv()` після того, як кільцевий буфер перезаписав непрочитане повідомлення.

| Варіант | Семантика |
|---|---|
| `LagTolerant` (за замовчуванням) | Повернути `BroadcastRecvError.Lagged(n)`; перейти до найстарішого доступного повідомлення. |
| `DropOldest` | Перейти мовчки; ніколи не повертати `Lagged`. Відправники ніколи не блокуються. |
| `DropSlowReceiver` | Закрити цю підписку та одноразово зменшити лічильник активних отримувачів. Подальші операції отримання повертають `Closed`. |

Кожна кінцева точка є афінною. Присвоєння її новому зв’язуванню передає дескриптор. Викликайте `tx.clone()` для другого виробника та `tx.subscribe()` для отримувача з власним курсором. Новий отримувач починає з поточної позиції публікації.

Кожне отримання бере типізовану копію опублікованого значення. Читачі `Text` володіють своїм текстом, а копії `Shared<T>` утримують те саме виділення пам’яті. Щоб розгалужити доступ до афінного об’єкта, опублікуйте дескриптор `Shared<T>` до нього. Читання необгорнутого афінного значення з широкомовного каналу не проходить перевірку володіння.

`BroadcastReceiver<T>` реалізує як `Future<Output = Result<T, BroadcastRecvError>>` (безпосередній `.await`), так і `Stream<Item = Result<T, BroadcastRecvError>>` (цикли `for await` і комбінатори). Знищення останнього відправника закриває канал і пробуджує очікувальних отримувачів. Кожен отримувач може вичерпати решту своїх значень, перш ніж побачить `Closed`. Пробуджувачі запускаються після того, як канал звільнить блокування публікації та реєстрації.

---

## Потоки даних {#stream}

```verum
type Stream is protocol {
    type Item;
    fn poll_next(&mut self, cx: &mut Context) -> Poll<Maybe<Self.Item>>;
}
type IntoStream is protocol { ... };
type StreamExt is protocol extends Stream { ... };
```

`StreamNext.new(&mut stream)` створює ф’ючер для наступного елемента. Після очікувального опитування знищення ф’ючера звільняє його позичання потоку. Новий ф’ючер може продовжити опитування того самого потоку.

### Фабрики {#factories-1}

```verum
iter(iterator) -> StreamIter<I>              // вимагає I: Iterator
once(item) -> StreamOnce<T>
once_future(fut) -> OnceFuture<Fut>
empty<T>() -> StreamEmpty<T>
repeat(item) -> StreamRepeat<T>              // нескінченний (T: Clone)
stream_repeat_n(item, n) -> StreamRepeatN<T>
from_fn(|| produce_next()) -> StreamFromFn<F>
poll_fn(|cx| ...) -> StreamPollFn<F>
stream_unfold(initial, step) -> StreamUnfold<St, F, Fut>
interval(period_ms: Int) -> StreamInterval   // легка заглушка потоку; для часових інтервалів використовуйте core.async.interval.interval(Duration)
```

`once_future(fut)` продовжує опитувати той самий ф’ючер після `Pending`. Він видає один елемент після завершення. Наступні опитування повертають кінець потоку. Переданий ф’ючер залишається живим, доки потік не буде знищено.

`stream_repeat_n(item, n)` викликає `clone()` для перших `n - 1` елементів і переміщує збережене значення назовні під час останнього опитування. Недодатна кількість дає порожній потік із точною підказкою розміру нуль.

`stream_unfold(initial, step)` викликає `step` із поточним станом та опитує повернений ф’ючер. `Maybe.Some((item, next_state))` видає елемент і зберігає наступний стан. Кожен курсор зберігає свій власний крок крізь `Pending`. Знищення курсора також знищує його очікувальний крок. Щойно крок повертає `Maybe.None`, наступні опитування повідомляють про вичерпання без повторного виклику фабрики.

### Адаптери (повертають нові потоки) {#adapters-return-new-streams}

`first.chain(second)` приймає два типи потоків із однаковим типом елемента. Коли перший потік повертає `Pending`, другий потік залишається бездіяльним. Знищення адаптера в цей момент звільняє обидва курсори. Щойно перший потік повідомляє про вичерпання, адаптер знищує його й опитує другий у тому самому виклику.

Потік із можливістю підглядання (peekable) утримує готовий елемент, доки `poll_next` не передасть його викликачу. Повторні виклики `peek` позичають той самий елемент. Знищення курсора звільняє буферизований елемент. Курсор також кешує кінець потоку. Після `Pending` наступний `peek` знову опитує джерело.

`then(make)` опитує по одному відображеному ф’ючеру за раз. Якщо цей ф’ючер повертає `Pending`, наступне опитування відновлює його перед запитом іншого елемента з джерела. Знищення адаптера звільняє його очікувальний ф’ючер.

Очікувальне джерело залишає лічильник пропущених елементів незмінним. На вході `3`, `5`, `7`, `9` `skip(2)` видає `7` і `9`. Предикат `skip_while`, який перевіряє, чи менший елемент за `6`, переглядає `3`, `5` і `7`. Він видає `7` і `9` та завершується після трьох викликів предиката.

`intersperse(separator)` видає клон роздільника між сусідніми елементами. Для джерела, яке видає `2`, робить паузу, а потім видає `3` і `5`, використання `0` як роздільника дає `2, 0, 3, 0, 5`. Після видачі роздільника адаптер утримує наступний елемент, доки викликач не опитає знову або не знищить курсор.

`fuse()` знищує своє джерело за першого досягнення кінця потоку. Подальші опитування негайно повертають `Poll.Ready(Maybe.None)`. Знищення курсора, поки його джерело перебуває в очікуванні, також звільняє джерело.

`filter`, `take_while`, `find`, `any` та `all` передають кожен доступний елемент у предикат за спільним посиланням. Очікувальне джерело залишає предикат недоторканим. На потоці з `41`, `6` і `8` предикат парного числа змушує `filter` видати `6` і `8` по порядку. За того самого входу `find` повертає `6` після перегляду двох елементів. `take_while` зупиняється на `41`, і наступні опитування залишають предикат недоторканим.

```verum
s.map(|x| f(x))            s.filter(|x| pred(x))     s.filter_map(|x| ...)
s.take(n)                  s.skip(n)
s.take_while(|x| pred)     s.skip_while(|x| pred)
s.chain(other)             s.zip(other)              s.enumerate()
s.peekable()               s.flatten()               s.fuse()
s.throttle(count, per: Duration)   s.debounce(duration)   s.chunks(n)
```

`flatten()` викликає `into_stream()` один раз для кожного зовнішнього елемента. Він зберігає внутрішній курсор крізь `Pending` і опитує його до завершення перед просуванням зовнішнього потоку. Знищення адаптера також знищує його активний внутрішній курсор. `flat_map(f)` застосовує `f` до кожного зовнішнього елемента, перетворює результат на потік і зберігає цей курсор крізь `Pending`.

`inspect` спостерігає за кожним готовим елементом, а потім видає його без змін. З входами `2`, `3` і `5` зворотний виклик `scan`, який починається з `10`, додає кожен елемент і повертає `Maybe.Some(total)`, видає `12`, `15` і `20`. Очікувальне опитування джерела залишає обидва зворотні виклики бездіяльними.

`buffered(capacity)` зчитує наперед до `capacity` елементів і видає їх у порядку джерела. Місткість має бути додатною. Якщо джерело повертає `Pending`, адаптер усе одно може видати буферизований елемент. Він вичерпує буфер перед тим, як повідомити про кінець потоку.

`StreamExt` не має методів `buffer_unordered` або `timeout_each`. Для дедлайну на кожен елемент обгортайте кожен ф’ючер у `timeout`.

### Споживачі (термінальні) {#consumers-terminal}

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

`StreamExt.next(&mut self)` повертає ф’ючер `StreamNext<Self>`, чиїм `Output`
є `Maybe<Self.Item>` (на `StreamExt` немає методу `try_next`; для потоків із
помилками зіставляйте `Result<T, E>`, повернутий усередині `Maybe.Some`).

`for_each_concurrent(limit, f)` повертає ф’ючер, який викликає `f` для кожного елемента й опитує отримані ф’ючери. Кожен із них має повертати `()`. Використовуйте `Maybe.Some(n)` із додатним `n`, щоб обмежити кількість незавершених ф’ючерів. `Maybe.None` залишає цю кількість необмеженою.

Якщо джерело повертає `Pending`, споживач залишається в очікуванні, навіть коли жоден дочірній ф’ючер не виконується. Він завершується, щойно джерело закінчиться й усі дочірні ф’ючери завершаться. Для деяких зворотних викликів компілятор може відхиляти повторні виклики `StreamForEachConcurrent.poll` із помилкою `E312`. Логіка опитування міститься в `core/async/stream.vr`.

### Приклад {#example}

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

## Генератори {#generators}

Конструктори в `core.async.generator` породжують елементи на вимогу. Усі синхронні типи генераторів (`Generator<T>`, `FnGenerator<T, F>`, `UnfoldGenerator<T, St, F>`, `RangeGenerator`, `RepeatGenerator<T>` і `SuccessorGenerator<T, F>`) реалізують одночасно `Iterator` та `IntoIterator`, тож їх можна безпосередньо використовувати в циклах `for`. Синхронний зворотний виклик, переданий до `Generator.from_fn` або `generator_from_fn`, видає кожне `Maybe.Some(item)`. Перше `Maybe.None` звільняє зворотний виклик і його захоплення. `AsyncGenerator.from_fn` приймає зворотний виклик опитування із сигнатурою `fn(&mut Context) -> Poll<Maybe<T>>`. Він отримує контекст викликача на кожному опитуванні. `Pending` залишає зворотний виклик живим, а `Ready(None)` завершує потік. `close()` звільняє активний зворотний виклик завчасно. Подальші опитування повідомляють про вичерпання.

| Конструктор | Послідовність |
| --- | --- |
| `generator_range(start, end)` | Цілі числа від `start` до виключного `end`. Порожній або спадний діапазон не видає елементів. |
| `generator_repeat(value)` | Клони початкового значення, доки `close()` не звільнить його. |
| `generator_successors(first, step)` | Початкове значення, а далі послідовні результати `step`. Елемент реалізує `Copy`, і зворотний виклик приймає його за значенням. |
| `generator_unfold(initial, step)` | Кожен виклик перебирає володіння станом і повертає `(item, next_state)`. Це приймає афінний стан. |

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

`first_four_powers()` повертає 15. Цикл `for` може керувати ітератором зі зворотним викликом через кілька елементів. Два окремі вирази `next()` на тій самій локальній змінній зі зворотним викликом можуть бути відхилені під час перевірки часу життя, навіть для іменованої функції без захоплень.

Для генератора діапазону об’єднання `filter` і `map` у ланцюжок може завершитися помилкою під час пошуку методу. Збирання адаптера `take` у список може завершитися помилкою в інтерпретаторі під час розв’язання `FromIterator`.

### Синтаксис генераторних функцій {#generator-function-syntax}

Генераторні функції, оголошені за допомогою `fn*`, використовують призупинений мовний кадр. Інтерпретатор байткоду може відхилити перше відновлення функції на кшталт `fn* numbers(seed: Int) -> Int { yield seed; }` з помилкою `incompatible owned parameter calling conventions`. Наведені вище конструктори зі зворотними викликами працюють через звичайні методи ітераторів і потоків. [Синтаксис генераторів і приклади](/uk/docs/cookbook/generators).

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

- `fn* name(...) -> T` — синхронний генератор; повертає `Iterator<Item=T>`.
- `async fn* name(...) -> T` — асинхронний генератор; повертає `AsyncIterator<Item=T>` (це `Stream<T>`).

Усередині генератора:

```verum
yield value;                // видати значення
// `return` (без значення) завершує генератор
```

Асинхронні генератори підтримують `.await`:

```verum
// `Http.get_streaming` та `body.next_chunk()` не існують —
// `Response` зберігає своє тіло як поле `List<Byte>`, і відповідь
// повністю отримана до моменту, коли ви її тримаєте. Єдиний `.await`,
// який може використати генератор, — це сам запит.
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

## Nursery — структурована конкурентність {#nursery-structured-concurrency}

```verum
public type NurseryOptions is {
    timeout:   Maybe<Duration>,
    max_tasks: Maybe<Int>,
    on_error:  NurseryErrorBehavior,         // назва поля відповідає поверхневому синтаксису
};

public type NurseryErrorBehavior is CancelAll | WaitAll | FailFast;

public type NurseryError is
    | Single(Heap<Error>)                    // збій одного завдання
    | Multiple(List<Heap<Error>>)            // WaitAll зібрав кілька збоїв
    | Timeout { pending_count: Int, completed_count: Int }
    | Closed
    | Cancelled
    | Panic(Text)
    | TaskLimitExceeded { limit: Int, attempted: Int };

// Будівник
implement NurseryOptions {
    public fn new() -> Self;
    public fn default() -> Self;                                   // псевдонім для new
    public fn with_timeout(self, timeout: Duration) -> Self;
    public fn with_timeout_ms(self, ms: Int) -> Self;
    public fn with_max_tasks(self, max: Int) -> Self;
    public fn with_error_behavior(self, behavior: NurseryErrorBehavior) -> Self;
}

// Стандартнобібліотечні функції з областю дії:
public async fn with_nursery<T, F: fn(Shared<Nursery>) -> T>(
    options: NurseryOptions,
    f: F,
) -> Result<T, NurseryError>;

public async fn with_nursery_timeout<T, F: fn(Shared<Nursery>) -> T>(
    duration: Duration,
    f: F,
) -> Result<T, NurseryError>;
```

`with_nursery` передає у зворотний виклик `Shared<Nursery>`. Викликайте `scope.get().try_spawn(future)`, щоб передати дочірнє завдання активному середовищу виконання. Ф’ючер і його вивід повинні задовольняти `Send`. Успішний виклик повертає `TaskHandle<T>` для очікування результату або запиту скасування через `abort()`. Знищення цього дескриптора залишає відповідальність за дочірнє завдання за `nursery`.

```verum
mount core.async.nursery.{Nursery, NurseryOptions, NurseryError, with_nursery};

async fn closed_scope() -> Result<Shared<Nursery>, NurseryError> {
    with_nursery(NurseryOptions.new(), |scope| scope).await
}
```

Усі копії дескриптора спостерігають однаковий стан допуску. Після нормального завершення області дії `try_spawn` повертає `NurseryError.Closed`. Скасування повертає `NurseryError.Cancelled`. Досягнення налаштованого ліміту конкурентності повертає `NurseryError.TaskLimitExceeded { limit, attempted }`. Зручний метод `spawn` панікує в разі цих помилок.

### Дедлайн на лексичному nursery {#a-deadline-on-a-lexical-nursery}

В інтерпретаторі ця функція повертає 504. Завдання, що спить, переривається в наступній точці призупинення, а `nursery` чекає на нього перед поверненням. Бюджет використовує цілі мілісекунди. Блокувальна операція може подовжити очікування.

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

### Гарантії {#guarantees}

- Функції з областю дії чекають, доки кожен допущений виробник завершиться, зазнає невдачі або підтвердить скасування. Знищення безпосередньо належного `Nursery` надсилає запит на скасування решти його дочірніх завдань.
- `spawned_count()` підраховує допуски. `pending_count()` і `completed_count()` відображають завершення виробників незалежно від споживання результатів.
- `CancelAll` надсилає запит на скасування сусідніх завдань при першому спостереженому збої. `WaitAll` збирає всі збої. `FailFast` зберігає перший спостережений збій, а потім скасовує та вичерпує решту дочірніх завдань перед поверненням.
- Тайм-аут фіксує лічильники очікувальних і завершених завдань та запускає скасування. Потім функції з областю дії чекають на завершення решти виробників.
- Породжені завдання успадковують стек контекстів.

---

## Скасування {#cancellation}

Кооперативне скасування реалізується модулем `core.async.cancellation`. Скасоване завдання продовжує виконуватися, доки не досягне *точки скасування* (*cancel point*) — `.await` на ф’ючері з підтримкою скасування, явної перевірки `throw_if_cancelled` або виходу з `CancelScope`.

### Основні типи {#core-types}

```verum
// Джерело для прапорця скасування.
CancellationTokenSource.new()
CancellationTokenSource.linked_to(&parent)            // статичний конструктор; дочірнє джерело, що поширюється від батьківського
  .token()     -> CancellationToken                  // дескриптор спостерігача (дешеве клонування)
  .cancel()                                          // зі стандартним CancelReason.Cancelled
  .cancel_with(reason)
  .is_cancelled() -> Bool
  .reason() -> Maybe<CancelReason>

// Дескриптор для спостереження або скасування спільного прапорця.
token: CancellationToken
  .is_cancelled() -> Bool
  .reason() -> Maybe<CancelReason>
  .throw_if_cancelled() -> Result<(), CancellationError>
  .cancelled() -> CancelledFuture                    // Future<Output = CancelReason>
  .register(fn()) -> Registration                    // синхронний зворотний виклик; зняття з реєстрації через RAII
  .child_source() -> CancellationTokenSource          // дерево поширення
  .combine(&[t1, t2, ...]) -> CancellationToken       // агрегація "будь-який із" (статична функція)
  .with_timeout(Duration) -> CancellationToken        // автоскасування (статична функція)
  .with_deadline(Instant) -> CancellationToken
  .never() -> CancellationToken                       // сторожовий маркер; ніколи не спрацьовує
```

`CancellationTokenSource.token()` повертає власного спостерігача. Його можна повернути разом із джерелом або зберігати після виходу джерела з області видимості. Токен, повернутий `core.net.shutdown.GracefulShutdown.token()` (у [`core.net`](/uk/docs/stdlib/net), а не в `core.async.cancellation`), також поділяє прапорець без позичання контролера.

### Спільний стан — `CancellationFlag` {#shared-state-cancellationflag}

`CancellationFlag` — це публічний запис атомарного стану, що спільно використовується через `Shared<CancellationFlag>` кожним `CancellationToken`, `CancellationTokenSource` і `CancelScope` у групі скасування:

| Метод | Сигнатура | Поведінка |
|---|---|---|
| `CancellationFlag.new` | `fn new() -> CancellationFlag` | Створює активний (нескасований) прапорець із порожніми реєстрами очікувачів, зворотних викликів і слабких дочірніх прапорців. |
| `is_cancelled` | `fn is_cancelled(&self) -> Bool` | Безблокувальна перевірка з упорядкуванням `Acquire` слова стану скасування. |
| `reason` | `fn reason(&self) -> Maybe<CancelReason>` | Повертає клон причини скасування, що перемогла, або `Maybe.None`, доки прапорець активний. |
| `cancel_with` | `fn cancel_with(&self, r: CancelReason) -> Bool` | Одноразово переходить зі стану активності в стан скасування, вичерпує очікувачів, синхронні зворотні виклики та слабкі дочірні прапорці поза їхніми блокуваннями і повертає `true` лише для викликача-переможця. |

`CancellationToken` реалізує `Clone`. Оригінал і його копії поділяють один прапорець скасування, зокрема коли токен скопійовано всередині `Maybe<CancellationToken>`. Виклик `cancel()` на будь-якому з цих дескрипторів робить `is_cancelled()` істинним для всіх них. Окремий `CancellationToken.new()` має власний прапорець.

### Структуровані причини {#structured-reasons}

```verum
type CancelReason is
    | Cancelled
    | Timeout { deadline: Instant }
    | ParentCancelled
    | Aborted(Text);
```

`CancelReason` реалізує `Clone`, `Display`, `Debug`, `PartialEq` та `Eq`, а також надає `message(&self) -> Maybe<&Text>` і `is_timeout(&self) -> Bool`.
Дочірні завдання скасованого батьківського бачать `ParentCancelled` — а не власну причину батьківського. Це робить структуровану трасованість явною.

### Очікувана інтеграція {#awaitable-integration}

`token.cancelled()` повертає `CancelledFuture`, який завершується з `CancelReason` токена. Компонуйте за допомогою `select`:

```verum
select {
    r   = work().await            => Result.Ok(r),
    res = token.cancelled().await => Result.Err(res),
}
```

Повторні очікувальні опитування з еквівалентним waker зберігають одну реєстрацію. Коли адреса даних або зворотний виклик пробудження змінюється, наступне опитування замінює попередній waker. Скасування токена пробуджує поточний waker один раз. Знищення очікувального ф’ючера видаляє його реєстрацію.

### Міст для синхронних зворотних викликів — `Registration` {#sync-callback-bridge-registration}

```verum
let reg = token.register(|| close_file_handle(fd));
// ... виконання роботи ...
// Знищення `reg` знімає реєстрацію ДО того, як спрацює скасування. Якщо скасування вже
// відбулося, зворотний виклик спрацював синхронно всередині `register()`.
```

### Область скасування — `CancelScope` {#scoped-cancellation-cancelscope}

```verum
let scope = CancelScope.new();
let token = scope.token();
spawn worker(token.clone());
// ... робота ...
// Знищення `scope` скасовує `token` (якщо не було викликано `scope.dismiss()`).
```

Варіанти області дії:

```verum
CancelScope.new()                              // автоскасування при знищенні
CancelScope.linked_to(&parent_token)           // шаблон дочірнього джерела
CancelScope.with_timeout(Duration)             // автоскасування + тайм-аут
scope.dismiss()                                // відмова від скасування при знищенні
scope.cancel()                                 // явно
```

### Правила поширення (нормативні) {#propagation-rules-normative}

1. **Батьківський → дочірній**: `source.cancel()` поширюється на кожен токен, зв’язаний через `child_source()` / `linked_to()`. Дочірні спрацьовують із `CancelReason.ParentCancelled`.
2. **Об’єднання**: токени з `CancellationToken.combine(&inputs)` спрацьовують, коли спрацьовує будь-який вхідний токен.
3. **Ідемпотентність**: наступні виклики `cancel_with()` після скасування є порожніми операціями; перемагає причина першого виклику.
4. **Зареєстровані зворотні виклики та пробуджувачі** вичерпуються під блокуванням, а потім викликаються без утримання блокування (без повторного входу).
5. **Знищені реєстрації / ф’ючери** автоматично знімаються з реєстрації.

## Асинхронна підписка на сигнали — `core.signal` {#async-signal-subscription-core-signal}

У Linux і macOS `ctrl_c()`, `terminate()` та `hup()` очікують на SIGINT, SIGTERM і SIGHUP відповідно. Усі три повертають `Result<(), SignalStreamError>`. Сервіси, які обробляють кілька сигналів завершення, можуть використовувати повернений сигнал, щоб вирішити, чи виконувати перезавантаження, чи завершувати роботу.

```verum
mount core.signal.{shutdown_signals, SignalStreamError};
mount core.sys.signal.Signal;

async fn next_shutdown_signal() -> Result<Signal, SignalStreamError> {
    shutdown_signals().await
}
```

Для повторюваних сповіщень `signal_stream(&signals)?` створює `AsyncIterator` зі значеннями `Result<Signal, SignalStreamError>`. Кожен підписник може спостерігати за доставленням незалежно, а надходження того самого сигналу можуть об’єднуватися (coalesce). Див. [довідник із підписки на сигнали](./signal.md).

## Таймери {#timers}

Монотонні асинхронні таймери містяться в `core.async.timer`, а типи періодичних
інтервалів — у `core.async.interval` (а також `TimerInterval` у `core.async.timer`).

### Сон, затримка та тайм-аут (`core.async.timer`) {#sleep-delay-and-timeout-core-async-timer}

Зверніть увагу, що **`delay` і `timeout` приймають ПЕРШИМ аргументом `duration`, а ДРУГИМ — `future`**:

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

### Структури стану `Debounce` і `Throttle` (`core.async.timer`) {#debounce-and-throttle-state-structs-core-async-timer}

`Debounce` і `Throttle` — це структури керування частотою зі збереженням стану
(а не вільні функції, що обгортають один ф’ючер):

| Тип | Конструктори та методи | Семантика |
|---|---|---|
| `Debounce` | `Debounce.new(delay: Duration)`, `trigger(&mut self)`, `is_settled(&self) -> Bool`, `async fn settled(&self)`, `reset(&mut self)` | Кожен виклик `trigger()` відсуває дедлайн на `delay`; `settled().await` завершується, щойно минає `delay` без новішого виклику `trigger`. |
| `Throttle` | `Throttle.new(interval: Duration)`, `try_acquire(&mut self) -> Bool`, `async fn acquire(&mut self)`, `reset(&mut self)` | Дозволяє щонайбільше одну операцію за `interval`; перший виклик успішний негайно, наступні чекають до `last_allowed + interval`. |

```verum
mount core.async.timer.{Debounce, Throttle};

async fn debounced_search() {
    let mut debouncer = Debounce.new(250.millis());
    debouncer.trigger();
    debouncer.settled().await;
}

async fn rate_limited_poll() {
    let mut limiter = Throttle.new(100.millis());
    limiter.acquire().await;   // виконується негайно під час першого виклику
    limiter.acquire().await;   // чекає 100 мс після попереднього виклику
}
```

### Порівняння типів інтервалів {#interval-types-comparison}

У `core.async` існують чотири типи інтервалів для різних моделей виконання —
обирайте той, що відповідає тому, чи потрібен вам блокувальний цикл,
асинхронний `.tick().await` або композиційний `Stream`:

| Тип / Фабрика | Модуль | Форма API | Поведінка |
|---|---|---|---|
| `Interval` | `core.async.interval` | Блокувальний `tick(&mut self) -> Int` | Присипляє **потік викликача** через `Time.sleep`; повертає кількість пройдених періодів (`1` зазвичай, `> 1`, якщо тіки було пропущено) і наздоганяє без дрейфу. |
| `AsyncInterval` (`interval(period: Duration)`, `interval_ms(ms: Int)`) | `core.async.interval` | `Stream<Item = ()>` | Неблокувальний потік, що видає `()` кожні `period` (від’ємні періоди обмежуються до `0`); компонується з комбінаторами `StreamExt`. |
| `TimerInterval` | `core.async.timer` | Асинхронний `tick(&mut self).await -> Instant` | Асинхронний метод, що повертає запланований монотонний `Instant` кожного тіку за допомогою `sleep_until`. Конструктори: `TimerInterval.new(period)` і `TimerInterval.immediate(period)`. |
| `StreamInterval` (`interval(period_ms: Int)`) | `core.async.stream` | `Stream<Item = ()>` | Легка заглушка потоку з цілочисельними мілісекундами, чий `poll_next` наразі повертає `Poll.Ready(Maybe.Some(()))` негайно; для реального ритмування за часом використовуйте `core.async.interval.interval(Duration)` або `TimerInterval`. |

### Періодичні інтервали (`core.async.interval`) {#periodic-intervals-core-async-interval}

```verum
mount core.async.interval.{Interval, AsyncInterval, interval, interval_ms};
mount core.async.timer.TimerInterval;

// 1. Блокувальний таймер потоку (повертає кількість пройдених тіків)
fn blocking_heartbeat() {
    let mut ticker = Interval.new(500.millis());
    let elapsed_ticks = ticker.tick();
    if elapsed_ticks > 1 {
        print(f"missed {elapsed_ticks - 1} tick(s)");
    }
}

// 2. Асинхронний метод-таймер (повертає запланований Instant)
async fn async_heartbeat() {
    let mut ticker = TimerInterval.new(500.millis());
    loop {
        let _tick_at = ticker.tick().await;
        update_ui();
    }
}

// 3. Потоковий таймер (компонується зі StreamExt)
async fn five_ticks() {
    interval(100.millis())
        .take(5)
        .for_each(|_| { print("tick"); })
        .await;
}
```

| Тип | Конструктори та методи |
|---|---|
| `Interval` | `Interval.new(period: Duration)`, `Interval.immediate(period: Duration)`, `tick(&mut self) -> Int`, `period(&self) -> Duration`, `reset(&mut self)` |
| `AsyncInterval` | `AsyncInterval.new(period: Duration)`, `interval(period: Duration) -> AsyncInterval`, `interval_ms(ms: Int) -> AsyncInterval`, `period(&self) -> Duration`, `reset(&mut self)`, `Stream<Item = ()>` |

---

## Середовище виконання та виконавець {#runtime-and-executor}

```verum
type AsyncRuntimeConfig is { ... };
type AsyncRuntime is { ... };              // `core.async.executor`
type LocalExecutor is { ... };
type ExecutorTimeoutError is ();           // `core.async.executor` (`core.async.select` також визначає псевдонім `TimeoutError` для `SelectTimeoutError`)
// ExecutionEnv міститься в `core.runtime.env` (`core.runtime`), а не в `core.async.executor`.

RuntimeBuilder.new() -> RuntimeBuilder
builder.stack_size(bytes).max_tasks(n)
       .enable_work_stealing().enable_io().enable_time()
       .build() -> AsyncRuntime

rt.block_on(future) -> Output              // rt: AsyncRuntime
rt.spawn(future) -> JoinHandle<T>
rt.shutdown()                              // варіанта з дедлайном не існує
```

Усередині активного `AsyncRuntime` виклик `.await` на `Future` надає йому waker. Поки цей ф’ючер перебуває в очікуванні, середовище виконання обслуговує завдання в черзі та таймери, час яких настав. Завдання може очікувати `JoinHandle` сусіднього завдання одразу після його запуску. Поза зареєстрованим середовищем виконання очікування автономного ф’ючера продовжує опитувати його після кооперативних поступок (`yield`).

### Глобальні помічники {#global-helpers}

```verum
block_on(future) -> Output                 // автономний цикл опитування з noop_context(); не входить до AsyncRuntime
spawn(future) -> JoinHandle<T>
current_runtime() -> Maybe<&AsyncRuntime>
```

### `LocalExecutor` {#localexecutor}

Однопотоковий виконавець для `!Send`-ф’ючерів:

```verum
let mut exec = LocalExecutor.new();
exec.spawn_local(future);
exec.spawn_local(main_future);
// `run_until_complete(&mut self) -> Int` НЕ приймає ф’ючер і повертає
// кількість виконаних завдань. Спочатку запустіть усе, потім виконуйте.
// Методу `run_until` немає.
let completed = exec.run_until_complete();
```

:::warning

**Відоме обмеження:** наведена вище послідовність викликає паніку, щойно з’являється завдання для виконання.

```text
Panic: GetFieldNamed: receiver is not a heap object (kind=nil)
```

Кожен виклик окремо працює нормально — `new()`, поодинокий `spawn_local` і `run_until_complete` на порожньому виконавці повертають керування. Для паніки потрібне породжене завдання, яке справді починає виконуватися, тому перевірка, що зупинилася до цього кроку, повідомила б про справність API. `block_on` також завершується помилкою, але іншою: `method 'poll' not found on receiver of runtime kind Int`.

**Запуск ф’ючера через `spawn` та `.await`:**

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

`spawn` повертає дескриптор, і очікування цього дескриптора доводить завдання до завершення — очікування працює навіть із синхронної `fn main`. Це підтримувана точка входу для виконання асинхронних завдань.

:::

---

## Конфігурація запуску (`spawn`) {#spawn-configuration}

`core.async.spawn_config.spawn_with_config` передає ф’ючер активному середовищу виконання й повертає `JoinHandle` для його результату. Як сам ф’ючер, так і його результат мають реалізовувати `Send`. Планування використовує стандартні параметри активного середовища виконання. Налаштування пріоритету, ізоляції, відновлення, перезапуску, тайм-ауту та імені не впливають на планування через цю функцію.

```verum
fn submit<F: Future + Send>(future: F) -> JoinHandle<F.Output>
where F.Output: Send
{
    spawn_with_config(SpawnConfig.new(), future)
}
```

---

## Повторні спроби та автоматичний вимикач {#retry-and-circuit-breaker}

`execute_with_retry(f, max_attempts, backoff_ms)` викликає синхронну операцію, що повертає `Result<T, Text>`. Після кожної невдачі вона очікує базову затримку, помножену на кількість невдалих спроб. Вона повертає перший успішний результат або останню помилку. Порожній бюджет спроб негайно повертає помилку.

`execute_with_retry_config(f, config)` застосовує експоненційну затримку. `RetryConfig.new` приймає загальну кількість спроб, початкову затримку в мілісекундах, максимальну затримку в мілісекундах і цілочисельний коефіцієнт зростання. Максимум застосовується до кожної затримки, включно з першою. За замовчуванням дозволяється три спроби з початковою затримкою 100 мс, коефіцієнтом два та обмеженням 5 с.

```verum
let retry = RetryConfig.new(4, 25, 200, 2);
```

### Автоматичний вимикач {#circuit-breaker}

`CircuitBreakerConfig.new` приймає кількість послідовних збоїв, яка розмикає коло, час охолодження в мілісекундах та максимальну кількість пробних викликів під час відновлення. Усі три значення мають бути невід’ємними. Нульовий поріг збоїв розмикає коло вже на першому збої. Нульовий ліміт пробних викликів не дає розімкненому колу приймати виклики відновлення.

```verum
let mut breaker = CircuitBreaker.new(CircuitBreakerConfig.new(2, 30_000, 1));
assert(breaker.is_call_allowed());
breaker.record_failure();
assert(breaker.is_call_allowed());
breaker.record_failure();
assert(!breaker.is_call_allowed());
```

Після охолодження кожна успішна перевірка `is_call_allowed()` резервує одну пробну спробу. Подальші перевірки повертають `false`, щойно досягнуто ліміту пробних спроб. Успішна пробна спроба замикає коло. Невдала пробна спроба запускає чергове охолодження. Повідомлення про успіх, коли коло вже розімкнене, залишає його розімкненим.

---

## Паралельні помічники {#parallel-helpers}

Помічники споживають список у вхідному порядку. `parallel_map` повертає по одному значенню на кожен вхідний елемент, `parallel_filter_map` зберігає кожне корисне навантаження `Some`, а `parallel_for_each` викликає свого відвідувача по одному разу на елемент. Функція відображення може повертати власне значення або посилання на зовнішній аргумент, який живе достатньо довго. Інтерпретатор підтримує відвідувача, що захоплює `Shared<AtomicInt>` за значенням. Він відхиляє відвідувача, який змінює захоплену змінну зі стека.

`parallel_reduce` виконує ліве згортання та повертає `Maybe.None` для порожнього списку. Ці чотири помічники обробляють свої вхідні дані послідовно за будь-якої кількості робітників, включно з нулем.

`parallel_scan_exclusive` (імпортується з `core.async.parallel`) приймає асоціативну операцію та початкове значення. Його перший вивід — початкове значення, а кожен наступний вивід містить попередні вхідні значення. Порожній список дає порожній список. Непорожня довжина повинна бути степенем двійки. Інші довжини спричиняють паніку.

```verum
let inputs: List<Int> = [3, 1, 4, 1];
let doubled = parallel_map(inputs, 0, |n: Int| n * 2);
let prefixes = parallel_scan_exclusive(doubled, 0, |a: Int, b: Int| a + b);
assert(prefixes[3] == 16);
```

---

## Низькорівневі інтринсики (`intrinsics.vr`) {#low-level-intrinsics-intrinsics-vr}

```verum
type ExecutorHandle is { handle: Int };

ExecutorHandle.current() -> Maybe<ExecutorHandle>
ExecutorHandle.in_async_context() -> Bool

spawn_with_env(future) -> JoinHandle<T>
executor_spawn(&exec, future) -> JoinHandle<T>
executor_block_on(future) -> Output
future_poll_sync(&mut future, &mut cx) -> Maybe<Output>
yield_now() -> IntrinsicsYieldNow

async_sleep_ms(ms) / async_sleep_ns(ns)     // реекспортовано з core.intrinsics.runtime.async_ops
```

`ExecutorHandle.current()` зчитує слот `0` локального контексту потоку (`SLOT_RUNTIME = 0`) через `core.sys.common.ctx_get(0_u8)`, повертаючи `Maybe.Some(ExecutorHandle { handle: ptr as Int })`, коли в потоці активний `AsyncRuntime`, і `Maybe.None` в іншому разі. `ExecutorHandle.in_async_context()` повертає `ExecutorHandle.current().is_some()`.

`future_poll_sync` опитує `Future` один раз. Він повертає `Maybe.Some(output)` після завершення та `Maybe.None`, поки триває очікування. Ф’ючер отримує waker із `Context` викликача. Для ручного циклу опитування тримайте waker живим і створюйте з нього контекст для кожного опитування. Позичений вивід слідує за часом життя свого джерела. `yield_now()` повертає ф’ючер `IntrinsicsYieldNow`, який викликає `cx.waker().wake_by_ref()` і повертає `Poll.Pending` під час першого опитування, а потім `Poll.Ready(())` під час наступного опитування.

---

## `Waker` та `Context` {#waker-and-context}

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

| Операція | Сигнатура / Поведінка |
|---|---|
| `noop_waker()` | `-> Waker` — створює no-op waker |
| `noop_context()` | `-> Context` — створює контекст опитування на базі no-op waker |
| `Context.from_waker(waker: &Waker)` | `-> Context` — обгортає запозичений waker для опитування |
| `cx.waker()` | `-> &Waker` — запозичує waker із `Context` |
| `waker.wake()` | споживає waker і ставить завдання в чергу |
| `waker.wake_by_ref()` | ставить завдання в чергу без споживання waker |
| `waker.will_wake(&other)` | `-> Bool` — повідомляє, чи два waker вказують на одне й те саме завдання |
| `waker.clone()` | `-> Waker` — клонує дескриптор сповіщення |

Клон володіє своїм дескриптором сповіщення і може пережити початковий waker або контекст опитування. Адаптери, що реалізують низькорівневі зворотні виклики, конструюють waker за допомогою `unsafe { Waker.from_raw(raw) }`. Викликач передає один активний дескриптор і гарантує, що кожен клон зберігає дійсні дані та зворотні виклики. `wake_by_ref` зберігає дескриптор. Будь-який із викликів `wake` або `drop` споживає його.

---

## Успадкування контекстів крізь `.await` та `spawn` {#context-inheritance-across-await-and-spawn}

- `.await` зберігає поточний стек контекстів дослівно.
- `spawn` робить знімок стека контекстів батьківського завдання під час запуску.
- `nursery { spawn ... }` — завдання успадковують контексти `nursery`.
- Канали **не** поширюють контексти (це чисті канали даних).

Див. **[Мова → система контекстів](/uk/docs/language/context-system)** для ознайомлення з правилами.

---

## `semaphore` — кооперативний обмежувач завдань {#semaphore-cooperative-task-limiter}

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

Використовуйте `try_acquire()`, щоб спробувати захопити дозвіл без очікування. Передайте дозвіл операції, яка володіє слотом, або викличте `permit.release()`, щоб повернути його завчасно. `add_permits(n)` збільшує доступну місткість. Закриття семафора відхиляє нові захоплення й пробуджує очікувачів у черзі.

Типові сценарії застосування:

  - обмежене вихідне розгалуження (N одночасних HTTP-запитів)
  - отримання з’єднання з пулу БД
  - обмеження інтенсивності асинхронних CPU-обмежених завдань (N паралельних виведень)
  - зворотний тиск виробник/споживач без каналу

## `backoff` — політики затримки повторних спроб {#backoff-retry-delay-policies}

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

Чотири галузеві стандартні стратегії:

| Стратегія | Формула | Примітки |
| -------- | ------- | ----- |
| `ExponentialNoJitter` | `base × 2^n` | детермінована |
| `ExponentialFullJitter` | `rand(0, base × 2^n)` | стандарт AWS |
| `ExponentialDecorrelated` | `rand(base, prev × 3)` | технічний документ AWS; найкраще для великих флотів |
| `FibonacciFullJitter` | `base × F(n+1)` із джитером | плавніше наростання |

Захищена від переповнення цілочисельна арифметика в мікросекундах. Щойно `base × 2^attempt` переповнює `UInt64`, сире значення насичується на рівні `cap_us` — патологічні значення `max_attempts` виходять на плато налаштованої стелі замість циклічного переповнення.

---

## Протоколи асинхронного вводу-виводу (`core.async.io_protocols`) {#async-i-o-protocols-core-async-ioprotocols}

Асинхронні протоколи вводу-виводу на основі опитування та власні адаптери одноразових ф’ючерів (реекспортують `IoResult`, `IoErrorKind` і `StreamError` із `core.io.protocols`):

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

| Адаптер / Фабрика | Сигнатура | Поведінка |
|---|---|---|
| `ReadFuture<R>` / `read_async` | `fn read_async<R: AsyncRead>(reader: R, buf: List<Byte>) -> ReadFuture<R>` | `Future<Output = IoResult<Int>>`; опитує `reader.poll_read(cx, &mut self.buf)`. |
| `WriteFuture<W>` / `write_async` | `fn write_async<W: AsyncWrite>(writer: W, buf: List<Byte>) -> WriteFuture<W>` | `Future<Output = IoResult<Int>>`; повторює часткові записи, доки всі байти не будуть записані, повідомляючи `WriteZero` при нульовому записі для непорожнього входу та `InvalidData` при виході кількості байтів за допустимі межі. |
| `FlushFuture<W>` / `flush_async` | `fn flush_async<W: AsyncWrite>(writer: W) -> FlushFuture<W>` | `Future<Output = IoResult<()>>`; опитує `writer.poll_flush(cx)`. |

Див. [`core.io`](/uk/docs/stdlib/io) щодо синхронних протоколів `Read`/`Write`/`Seek`/`BufRead` і конкретних обгорток файлів та потоків.

---

## Межа асинхронної паніки (`core.async.panic_fence`) {#async-panic-boundary-core-async-panicfence}

`PanicFence<F>` обгортає явний `Future`, тож паніки, що виникають під час `F.poll`, перехоплюються і перетворюються на `Result.Err(IntrinsicPanicInfo)` замість тихого розмотування завдання виконавця:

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

- **Повторюваність у стані очікування:** `Poll.Pending` скидає прапорець завершення, тому наступні опитування просувають внутрішній ф’ючер у звичайному режимі.
- **Одноразове завершення:** як `Poll.Ready(Result.Ok(value))`, так і перехоплена паніка (`Poll.Ready(Result.Err(info))`) завершують бар’єр; повторне опитування спричиняє паніку з повідомленням `"PanicFence polled after completion"`.
- **Володіння на місці:** бар’єр утримує `inner` живим до моменту знищення самого бар’єра, що дозволяє готовому значенню позичати з `inner` або контексту викликача.
- **Явна межа `Future`:** передавайте явне значення `Future`; звичайні енергійні виклики `async fn` виконуються під час виклику й потребують межі в точці виклику. Використовуйте `panic_safe` для меж обробників окремих запитів або з’єднань, а не для суцільного обгортання інфраструктури виконавця.

---

## Діагностика середовища виконання (`core.async.diagnostics`) {#runtime-diagnostics-core-async-diagnostics}

Знімки стану асинхронних завдань лише для читання без поверхні мутації та без витоку продовжень (доповнення до `core.mem.diagnostics` і `core.diagnostics`):

### `TaskLifecycleState` {#tasklifecyclestate}

Реалізує `Display` (рядкові у нижньому регістрі `"pending"`..`"failed"`), `Debug`, `PartialEq` та `Eq`:

| Варіант | Термінальний? | Значення |
|---|---|---|
| `Pending` | Ні | Породжене, але ще не опитувалося. |
| `Running` | Ні | Наразі виконується у виконавці. |
| `Parked` | Ні | Повернуло `Poll.Pending`; очікує на `Waker`. |
| `Completed` | Так | Завершилося нормально зі значенням. |
| `Cancelled` | Так | Явно скасоване до видачі значення. |
| `Failed` | Так | Спричинило паніку під час виконання (повідомлення у `last_error`). |

### `TaskInfo` {#taskinfo}

Реалізує `Display` (однорядковий підсумок журналу) та `Debug` (багаторядковий посмертний звіт):

| Член | Сигнатура / Тип | Опис |
|---|---|---|
| `TaskInfo.new` | `fn new(id: TaskId, state: TaskLifecycleState, name: Text, poll_count: Int, last_error: Text) -> TaskInfo` | Конструює знімок завдання. |
| `id` | `fn id(&self) -> &TaskId` | Стабільний ідентифікатор завдання. |
| `is_terminal` | `fn is_terminal(&self) -> Bool` | `true` для `Completed`, `Cancelled` або `Failed`. |
| `format_panic_context` | `fn format_panic_context(&self) -> Text` | Блок контексту паніки з відступом у два пробіли, що містить `id`, `state`, `name`, `poll_count` і необов’язковий `last_error`. |

---

## Див. також {#see-also}

- **[sync](/uk/docs/stdlib/sync)** — атомарні операції, м’ютекси, умовні змінні, що використовуються в асинхронному коді.
- **[runtime](/uk/docs/stdlib/runtime)** — `ExecutionEnv`, супервізія.
- **[time](/uk/docs/stdlib/time)** — `Duration`, `Instant`, часові інтринсики.
- **[Мова → асинхронність і конкурентність](/uk/docs/language/async-concurrency)** — поверхневий синтаксис (`async fn`, `.await`, `spawn`, `nursery`, `select`).
- **[Архітектура → рівні середовища виконання](/uk/docs/architecture/runtime-tiers)** — внутрішня будова виконавця.
