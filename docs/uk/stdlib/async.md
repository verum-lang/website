---
sidebar_position: 1
title: async
description: "Ф'ючерси, задачі, канали, потоки даних, таймери, nursery, select та паралельні допоміжні засоби."
status: partial
status_detail: "Покриття тестами відповідності різниться залежно від API та бекенду. Деякі асинхронні програми компілюються й виконуються нативно, однак це не встановлює паритету для кожного виконавця, дедлайну, шляху скасування чи очищення ресурсів. Послідовність LocalExecutor, наведена на цій сторінці, панікує щойно з'являється задача для виконання, а block_on також завершується з помилкою; водночас spawn з очікуванням дескриптора через await працює — див. розділ LocalExecutor."
locale: "uk"
canonicalId: "stdlib/async"
canonicalSha256: "46951bc403ce7c5f"
slug: "/uk/docs/stdlib/async"
---

# `core.async` — Асинхронне виконання {#core-async-asynchronous-execution}

**Перевірки бекендів:** перевірки HTTP в інтерпретаторі охоплюють
двійкові відповіді, дедлайни заголовків, скасування перед читанням і
загальний дедлайн для заголовків, що надходять повільно. Той самий повний
шлях HTTP ще не пройшов валідацію нативно. Нативні перевірки охоплюють
успішне виконання енергійних (eager) обробників, типізовані помилки та
перехоплені паніки; вони не встановлюють загальної коректності скасування
чи очищення ресурсів. Див.
[енергійне асинхронне обчислення](/uk/docs/language/async-concurrency#async-functions)
та [час життя охоронця блокування](/uk/docs/language/async-concurrency#mutex-rwlock).

Повний набір інструментів для асинхронного програмування: протокол `Future`,
виконавці, канали, асинхронні потоки даних, таймери, структурована
конкурентність (`nursery`), перегони (`select`), запобіжники (circuit breakers),
політики повторних спроб та паралельні допоміжні функції.

## Статус модулів {#module-status}

Кожен модуль `core.async.*` має явний статус відповідності, щоб ви
знали, на що можна покладатися вже сьогодні, а що ще перебуває в розробці.
Статус є таблицею істинності щодо поверхні API модуля, перевіреної
наборами `core-tests/async/<module>/` як під `verum test --interp`
(Рівень 0, інтерпретатор VBC), так і під `verum test --aot` (Рівень 1, LLVM
AOT, `--test-threads 1`).

| Статус | Значення |
|---|---|
| **complete** | Усе, чого вимагає **stable**, плюс поріг покриття, визначений реєстром відповідності для найвищої оцінки: алгебраїчні закони зафіксовані тестами властивостей, міжмодульна інтеграція в межах stdlib перевірена, а виявлені під час аудиту зауваження усунені або скеровані в роботу. Завершеність також вимагає наскрізних перевірок як в інтерпретаторі, так і в нативному бекенді AOT; сам по собі статус **stable** цього не гарантує. |
| **stable** | Охоплений набір тестів проходить в інтерпретаторі. Нативне покриття має зазначатися окремо; цей статус не встановлює паритету бекендів. Див. [спільну конвенцію статусів](./status-convention.md#status-keywords). |
| **partial** | Лише підмножина API має виміряне покриття. Перед використанням ознайомтеся з обмеженнями конкретного бекенду; сам факт проходження або наявності неігнорованого тесту не є гарантією придатності для продакшену. |
| **regression-only** | Модуль заблокований вищими дефектами рівня stdlib або мови. Тести публічного API ще не проходять — існують лише регресійні тести з `@ignore` для фіксації профілів помилок. Уникайте використання в продакшені до підвищення статусу. |
| **undocumented** | Документація в цьому довіднику є авторитетною, але модуль ще не пройшов крізь набір перевірки відповідності `core-tests/`. Поточна сторінка є максимально точним знімком вихідного коду; вона може розходитися з поведінкою під час виконання. |
| **unverified** | Набір перевірки відповідності не запускався для цього модуля, тому жоден рядок тут не є вимірюванням. Відмінність від **undocumented**: модуль ПІДКЛЮЧЕНО до `core-tests/`, але жодного результату не зафіксовано відтоді, як перевірка активності почала його вимагати. |

| Модуль | Статус | Набір тестів відповідності |
|---|---|---|
| `poll.vr`          | **partial** | [core-tests/async/poll](https://github.com/verum-lang/verum/tree/main/core-tests/async/poll) — 42 модульних + 21 тест властивостей + 14 інтеграційних + 7 регресійних тестів-запобіжників (79 робочих, 0 закріплених) |
| `waker.vr` | **partial** | `Waker.will_wake` порівнює адресу даних та обидва зворотні виклики пробудження. Клон порівнюється як рівний зі своїм джерелом. Два незалежно створені значення `noop_waker()` можуть порівнюватися як нерівні в інтерпретаторі. [Тести ідентичності Waker](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/async/cancellation/address_backed_waker.vr) |
| `future.vr`        | **partial**  | [core-tests/async/future](https://github.com/verum-lang/verum/tree/main/core-tests/async/future) — конструювання, варіанти SelectResult та взаємодія з Maybe. Самокеровані ф'ючерси можуть повертати власницьке значення або посилання, утримуване для викликача. Узагальнені join та select мають додаткові обмеження щодо володіння. |
| `backoff.vr`       | **partial**  | [core-tests/async/backoff](https://github.com/verum-lang/verum/tree/main/core-tests/async/backoff) — 14 робочих (варіант BackoffStrategy + покриття match) + 7 закріплених регресій (`Backoff.<ctor>` заблоковано вищою прогалиною інтринсика CSPRNG, спільною з reservoir) |
| `task.vr`          | **partial**  | [core-tests/async/task](https://github.com/verum-lang/verum/tree/main/core-tests/async/task) — ідентифікатори задач та алгебра помилок join мають сфокусоване покриття; повне виконання планувальником досі обмежене інтеграцією з середовищем виконання. |
| `diagnostics.vr`   | **partial**  | [core-tests/async/diagnostics](https://github.com/verum-lang/verum/tree/main/core-tests/async/diagnostics) — 15 робочих (6-варіантний життєвий цикл TaskLifecycleState + розбиття + класифікація термінальних станів + гістограма List). Модуль чистих типів даних — без залежності від середовища виконання. |
| `cancellation.vr` | **partial** | Очікуючий спостерігач може замінити свій waker або скасувати реєстрацію при знищенні (drop). Скасування пробуджує зареєстрованих спостерігачів і публікує причину перед викликом зворотних викликів. [Тести спостерігачів скасування](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/async/cancellation/observer_lifecycle.vr) |
| `channel.vr`       | **partial**  | [core-tests/async/channel](https://github.com/verum-lang/verum/tree/main/core-tests/async/channel) — 12 робочих (алгебра варіантів TrySendError + TryRecvError + відновлення корисного навантаження + класифікація сигналів повторної спроби). |
| `broadcast.vr`     | **partial**  | [core-tests/async/broadcast](https://github.com/verum-lang/verum/tree/main/core-tests/async/broadcast) — 18 робочих (BroadcastRecvError + 4-варіантний `TryRecvResult<T>` + 3-варіантна LagPolicy + взаємодія з Maybe). |
| `select.vr`        | **partial**  | [core-tests/async/select](https://github.com/verum-lang/verum/tree/main/core-tests/async/select) — 12 робочих (`Either<A,B>` + SelectError + облік результатів перегонів). |
| `nursery.vr`       | **partial**  | [core-tests/async/nursery](https://github.com/verum-lang/verum/tree/main/core-tests/async/nursery) — 8 робочих (3 політики NurseryErrorBehavior + впорядкування за пріоритетом/критичністю). |
| `spawn_config.vr`  | **partial**  | [core-tests/async/spawn_config](https://github.com/verum-lang/verum/tree/main/core-tests/async/spawn_config) — 21 робочий (RestartPolicy + IsolationLevel + 4-рангове впорядкування Priority + класифікація перезапуску). |
| `spawn_with.vr`    | **partial**  | [core-tests/async/spawn_with](https://github.com/verum-lang/verum/tree/main/core-tests/async/spawn_with) — 10 робочих (3-варіантний життєвий цикл запобіжника CircuitState Closed → Open → HalfOpen → Closed + класифікація допустимості спроби). |
| `executor.vr`      | **partial** (поверхня конфігурації) | [core-tests/async/executor](https://github.com/verum-lang/verum/tree/main/core-tests/async/executor) — уся поверхня конфігурації перевірена й успішно проходить в інтерпретаторі: конструювання `RuntimeBuilder`, його сетери та повні ланцюжки будівника, пресети `AsyncRuntimeConfig` (`default` / `cpu_bound` / `io_bound`) і поверхня сетерів, групові контейнери будівників, а також алгебраїчні закони, яким підпорядковуються пресети. Живий цикл `block_on(future)` очікує на компіляцію AOT. |
| `stream.vr`        | **partial**  | [core-tests/async/stream](https://github.com/verum-lang/verum/tree/main/core-tests/async/stream) — модульні тести, тести властивостей, інтеграційні та регресійні набори проходять в інтерпретаторі. Закріплена поведінка включає закони `size_hint` на межах empty / once / repeat, фіксацію вичерпання циклу опитування, завершення за ініціативою генератора через `stream_from_fn`, вичерпання `List` через ручний драйвер опитування та клонування узагальненого типу елемента. Покриття ланцюжків адаптерів (`map` / `filter` / `take` один поверх одного) відкладене до підтримки диспетчеризації через обмежені блоки `implement`. |
| `generator.vr`     | unverified   | — прив'язаний до середовища виконання; відкладено в очікуванні тестового стенда виконавця |
| `timer.vr`         | **partial**  | [core-tests/async/timer](https://github.com/verum-lang/verum/tree/main/core-tests/async/timer) — поверхня конструювання для `Sleep`, `SleepUntil` і `Delay`, поділ `TimerInterval` на негайний та перший тік, повні цикли скінченних автоматів усунення брязкоту (debounce) й обмеження частоти (throttle), відхилення немонотонного моменту часу, скидання-та-захоплення на репрезентативних інтервалах і рівність `TimeoutError`. Регресійні тести фіксують помилкову маршрутизацію `Duration.from_millis`, описану в розділі відомих обмежень. |
| `parallel.vr` | **partial** (інтерпретатор) | Допоміжні функції для колекцій обробляють елементи послідовно за порядком. Інтерпретатор підтримує власницькі захоплення та відхиляє змінювані стекові захоплення у відвідувачі. [Тести колекцій](https://github.com/verum-lang/verum/tree/main/core-tests/async/parallel) |
| `panic_fence.vr` | **partial** (інтерпретатор) | Обгорніть явний ф'ючерс за допомогою `panic_safe(future)`. Опитування зі статусом `Pending` можна повторити. Готове опитування повертає `Result.Ok(value)`, а паніка під час внутрішнього опитування повертає `Result.Err(info)` із повідомленням та необов'язковим розташуванням. Обидва результати завершують бар'єр (fence). Повторне його опитування викликає паніку. Бар'єр утримує внутрішній ф'ючерс до моменту власного знищення, тому готове значення може запозичувати з нього. [Тест життєвого циклу panic_fence](https://github.com/verum-lang/verum/blob/main/vcs/specs/core/async/panic_fence_lifecycle.vr) |
| `semaphore.vr` | **життєвий цикл дозволів** (інтерпретатор) | Постановка в чергу на отримання, скасування, повернення дозволу та закриття перевірені на стандартній бібліотеці. [Тест життєвого циклу семафора](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/tests/semaphore_waiters.rs) |
| `async_iterator.vr`| **complete** (поверхня протоколів) | [core-tests/async/async_iterator](https://github.com/verum-lang/verum/tree/main/core-tests/async/async_iterator) — 4 модульних + 3 тести властивостей + 2 інтеграційних + 1 регресійний проходять в інтерпретаторі. Закріплено: обидва протоколи (`AsyncIterator`, `IntoAsyncIterator`) монтуються чисто без паніки завантаження архіву; компілюються узагальнені функції з обмеженнями протоколів (`A: AsyncIterator`, `B: IntoAsyncIterator + Clone`); узагальнене покриття самоперетворення IntoAsyncIterator компілюється через тіло `@inline-identity`; проєкція асоційованого типу `B.IntoAsyncIter` розв'язується на межі функції; компілюється сигнатура повного циклу `List<A: AsyncIterator>`. Узагальнену реалізацію `Stream→AsyncIterator` відкладено до завершення робіт із редукції проєкцій у резолвері протоколів (кожен Stream-подібний тип має власну пряму реалізацію `AsyncIterator` у своєму модулі, доки резолвер не буде готовий). |
| `intrinsics.vr`    | **partial**  | [Тести опитування](https://github.com/verum-lang/verum/tree/main/core-tests/async/intrinsics) охоплюють готові корисні навантаження, ф'ючерс у стані очікування та сповіщення пробудження, надане викликачем. Операції `spawn` та `sleep` вимагають налаштованого виконавця. |

### Покриття бекендів {#backend-coverage}

Базова енергійна асинхронна програма компілюється у нативний виконуваний файл:

```verum
async fn work() -> Int { 21 }

async fn main() {
    let v = work().await;
    print(f"async={v + v}");
}
```

`verum build` створює нативний бінарний файл, зафіксований вивід якого — `async=42`.
Цей контрольний тест підтверджує базове енергійне асинхронне виконання, але не
повну коректність виконавця чи очищення ресурсів.

Отриманий дозвіл семафора споживає один слот. Явне звільнення та вихід з
області дії повертають цей слот один раз. Очікувачі отримують дозволи в
порядку черги. Якщо сповіщеного очікувача знищено до того, як він забере
дозвіл, пробуджується наступний активний очікувач. Закриття семафора пробуджує
очікувачів із помилкою `SemaphoreError.Closed`.

## `Poll<T>` — двостанова алгебра {#poll-the-two-state-algebra}

> **Статус: complete.**
> Повна відповідність публічного API на Рівні 0 (інтерпретатор) і Рівні 2
> (LLVM AOT, `--test-threads 1`). 42 модульних + 21 тест властивостей + 14
> інтеграційних + 7 регресійних тестів-запобіжників; кожен алгебраїчний закон
> структури `Functor` (тотожність, композиція, `Pending` як поглинальний
> елемент), повний цикл ізоморфізму з `Maybe` та протоколи `Eq` / `Clone`
> / `Default` вичерпно закріплені на репрезентативній області значень типу
> `Int`. Набір тестів відповідності:
> [core-tests/async/poll](https://github.com/verum-lang/verum/tree/main/core-tests/async/poll).

Базова алгебра стану опитування. Кожна асинхронна поверхня у stdlib
(`Future.poll`, `Stream.poll_next`, `AsyncIterator.poll_next`, перевірки
скасування, …) повертає `Poll<T>` як сигнал завершення на гарячому шляху.

```verum
public type Poll<T> is
    | Ready(T)      // обчислення завершилося зі значенням
    | Pending;      // ще не завершено — викликач має опитати повторно
```

### Предикати {#predicates}

```verum
p.is_ready() -> Bool         // O(1), вбудований (inlined)
p.is_pending() -> Bool       // O(1), вбудований; is_ready ⊕ is_pending = true ∀ p
```

### Функторне відображення {#functorial-map}

```verum
p.map<U, F: fn(T) -> U>(self, f: F) -> Poll<U>
```

`Pending` є поглинальним елементом: `Pending.map(f) == Pending` для будь-якої
`f`; замикання ніколи не викликається. `Ready(t).map(f)` матеріалізує
`Ready(f(t))`.

```verum
let p: Poll<Int>  = Poll.Ready(3);
let q: Poll<Int>  = p.map(|x| x * 2);              // Poll.Ready(6)
let r: Poll<Text> = p.map(|x| f"{x}");             // Poll.Ready("3")
```

### Видобування {#extraction}

```verum
p.unwrap(self)            -> T                  // панікує, якщо Pending
p.unwrap_or(self, default: T) -> T              // Pending → default
p.ready(self)             -> Maybe<T>           // Pending → None
```

`p.ready()` є канонічним містком до `Maybe<T>`: `Ready(t) ↔ Some(t)`
і `Pending ↔ None`. Зворотний напрям забезпечує реалізація `From<Maybe<T>>`
нижче; разом вони утворюють структурний ізоморфізм між
`Poll<T>` та `Maybe<T>` на спостережуваній поверхні.

### Перетворення {#conversions}

```verum
From<Maybe<T>> for Poll<T>           // Some(t) -> Ready(t), None -> Pending
```

> **Вилучена узагальнена реалізація.** Попередню узагальнену реалізацію
> `From<T> for Poll<T>` було видалено: за будь-якої підстановки `T = Maybe<U>` вона
> перекривалася з `From<Maybe<T>>`, і селектор когерентності реалізацій мовчки
> спрямовував `Poll.from(non_maybe_value)` через гілку `Maybe` —
> згортаючи результат до `Poll.Pending` незалежно від вхідного значення. Пишіть
> `Poll.Ready(value)` напряму; це явна, однозначна форма, яка
> породжує побайтно ідентичний код.

### `Poll<Result<T, E>>` — композиція асинхронних результатів {#poll-async-result-composition}

`map_ok` / `map_err` визначено на формі `Poll<Result<T, E>>`, щоб асинхронні
функції, чий `Output` має тип `Result<T, E>`, компонувалися без
проміжної деструктуризації.

```verum
Poll.ready_ok(t: T)   -> Poll<Result<T, E>>     // скорочення для Ready(Ok(t))
Poll.ready_err(e: E)  -> Poll<Result<T, E>>     // скорочення для Ready(Err(e))

p.map_ok<U, F>(self, f: F) -> Poll<Result<U, E>>      // F: fn(T) -> U
p.map_err<U, F>(self, f: F) -> Poll<Result<T, U>>     // F: fn(E) -> U
```

`Pending` залишається поглинальним елементом на обох гілках:
`Pending.map_ok(f) == Pending` і `Pending.map_err(f) == Pending`.
`Ready(Err(e)).map_ok(f) == Ready(Err(e))` (без повторного обгортання); симетрично
для `map_err`.

```verum
let p: Poll<Result<Int, Text>> = Poll.ready_ok(10);
let mid: Poll<Result<Int, Text>> = p.map_ok(|x| x + 1);
let after: Poll<Result<Int, Text>> = mid.map_ok(|x| x * 2);  // Ready(Ok(22))
```

### Реалізації протоколів {#protocol-implementations}

```verum
implement<T: Eq>      Eq      for Poll<T>;     // структурний на Ready/Pending
implement<T: Clone>   Clone   for Poll<T>;
implement<T>          Default for Poll<T>;     // = Pending
implement<T: Debug>   Debug   for Poll<T>;     // "Ready(<t>)" | "Pending"
```

### Алгебраїчні закони {#algebraic-laws}

Усі закріплені в `core-tests/async/poll/property_test.vr`:

| Закон | Твердження |
|---|---|
| **Тотожність функтора** | `p.map(\|x\| x) == p` |
| **Композиція функтора** | `p.map(g).map(f) == p.map(\|x\| f(g(x)))` |
| **Pending поглинає map** | `Pending.map(f) == Pending` |
| **Повний цикл Maybe** | `Poll.from(p.ready()) == p` |
| **Збереження гілок Result** | `Ready(Err(e)).map_ok(f) == Ready(Err(e))`; симетрично для `map_err` |
| **Рефлексивність / симетричність / транзитивність Eq** | стандартні закони рівності на двоваріантному носії |
| **Інваріантність Default** | `Poll.default() = Pending` для кожного типу навантаження |

### Зіставлення зі зразком {#pattern-matching}

`Poll<T>` є вичерпним на двох гілках; вкладайте з `Maybe` або `Result` для
поширених складених шаблонів:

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

`FutureExt.map` викликає свій зворотний виклик один раз, коли вхідний ф'ючерс видає `Ready`.
Наприклад, припустимо, що `reading` видає `Pending` двічі, а потім `Ready(41)`.
Якщо `adjust` додає `32` до цілого числа, `reading.map(adjust).await` поверне `73`.

`FutureExt.block()` поглинає ф'ючерс і опитує його з фіктивним пробуджувачем (no-op waker). Після
`Pending` він поступається поточним потоком і опитує знову. Використовуйте його для ф'ючерсів, які
просуваються вперед на послідовних опитуваннях. Для ф'ючерсів, яким для пробудження потрібна
подія вводу/виводу, таймер або канал, використовуйте асинхронне середовище виконання.

Ф'ючерс може повертати посилання, передане його викликачем. Наприклад, ф'ючерс,
що зберігає `source: &Int`, може повертати `Pending`, доки оновлює поле типу `Bool`,
а потім повернути `Poll.Ready(self.source)`. Викликач повинен тримати вихідне
ціле число живим протягом усього використання результату. Посилання на власне
поле поглинутого ф'ючерса або на тимчасовий контекст опитування не може вийти за межі `block()`.

Коли конкретний ф'ючерс повертає посилання, надане його викликачем, `.await`
зберігає час життя цього посилання крізь `Pending` і `Ready`. Якщо
`poll` повертає `&self.value`, тримайте ф'ючерс у локальному зв'язуванні. Використайте
посилання до того, як опитувати чи змінювати ф'ючерс знову.

В інтерпретаторі очікування тимчасового ф'ючерса знищує його один раз, коли опитування
повертає `Ready` або викидає помилку. Викликач отримує вихідне викинуте значення.
Очікування іменованого ф'ючерса зберігає його живим, доки його власник не знищить його.

Очікування параметра типу `F: Future` викликає його вибраний метод `poll`.
Узагальнена асинхронна функція може пробросити ф'ючерс і повернути `F.Output`.
Для результату, який запозичує значення викликача, тримайте це значення живим до
останнього використання результату. У нативному коді розіменування посилання, захопленого
гілкою `select`, наразі може повертати його адресу.

Узагальнена функція може публікувати, який саме ф'ючерс вона очікує. Наприклад,
`async fn finish<F: Future>(job: F) -> F.Output { job.await }` можна
імпортувати й викликати з ф'ючерсом, який повертає посилання, надане
викликачем. Викликачу потрібне підтвердження того, що вибраний `poll` повертає саме це
посилання. Результат, що вказує всередину поглинутого ф'ючерса або його тимчасового
контексту опитування, отримує `E312`. Функція, яка лише повертає окреме
резервне значення, може приймати той самий ф'ючерс без його опитування.

Імпортована реалізація, архів якої надає лише оголошення
`poll`, може спричинити `E312` для результату-посилання, зокрема повернутого через
`Poll.Ready(self.source)`. Засобу перевірки потрібне походження цього посилання.

### Фабрики {#factories}

```verum
ready(value) -> ReadyFuture<T>             // завершується негайно
pending<T>() -> PendingFuture<T>         // ніколи не завершується
lazy(|| compute()) -> Lazy<F, T>           // відкладене замикання
```

### Комбінатори (також доступні у `FutureExt`) {#combinators-also-available-on-futureext}

```verum
join(fut1, fut2)               -> Join2<Fut1, Fut2>      // (O1, O2)
join3(fut1, fut2, fut3)        -> Join3                   // (O1, O2, O3)
join_all(futures).await        -> List<Output>
try_join_all(futures).await    -> Result<List<T>, E>      // для дочірніх, що повертають Result<T, E>
try_join(fut1, fut2)           -> Result<(O1, O2), E>     // швидке завершення на Err
select(fut1, fut2)             -> Select2                 // виграє перший завершений
select_either(fut1, fut2)      -> Either<A, B>
race(fut1, fut2)               -> T                       // переможець; інший скасовується
select_all(futures).await      -> Result<SelectAllResult<T, F>, SelectError>
try_first(futures).await       -> Result<T, TryFirstError<E>>
timeout(fut, duration)         -> Result<T, TimeoutError>
```

`core.async.select.select_all` опитує ф'ючерси у вхідному порядку, доки один із них не стане
готовим. Його поля `value` та індекс із нуля `index` ідентифікують переможця. Список
`remaining` передає решту ф'ючерсів викликачу в їхньому початковому
порядку. Порожній вхід повертає `SelectError.EmptyInput`.

`core.async.select.try_first` очікує кожен ф'ючерс у вхідному порядку, доки один не
завершиться успішно. Він повертає це значення та звільняє неопитані ф'ючерси. Якщо всі
ф'ючерси завершуються помилкою, повертається `TryFirstError.LastError` з останньою помилкою. Порожній
вхід повертає `TryFirstError.EmptyInput`.

`try_join_all(futures).await` опитує дочірні ф'ючерси у вхідному порядку. Коли дочірній ф'ючерс
повертає помилку, виклик негайно повертає цю помилку та звільняє решту дочірніх
ф'ючерсів. У разі успіху значення з'являються у вхідному порядку, навіть якщо пізніші дочірні ф'ючерси
завершуються першими. Порожній вхід успішно повертає порожній список.

`join(left, right).await` зберігає порядок двох входів. Якщо кожен дочірній ф'ючерс
повертає посилання, надане викликачем, пара утримує ці два посилання.
Обидва посилання й надалі вказують на вихідні цілі числа. Наприклад, розіменування
результатів для входів, що посилаються на `41` і `32`, дає суму `73`.

Опитування, що повертає `Pending`, тримає обидва дочірні ф'ючерси живими. Коли обидва завершуються на наступному опитуванні,
`join` повертає їхні результати та звільняє кожен дочірній ф'ючерс один раз. У випадку `select`, якщо
лівий дочірній ф'ючерс перебуває в стані `Pending`, а правий повертає `73`, результатом буде
`SelectResult.Right(73)`. Обидва дочірні ф'ючерси вже звільнено, коли це опитування повертає результат.

`core.async.future.select(left, right).await` спершу опитує лівий дочірній ф'ючерс.
Якщо обидва готові, повертається `SelectResult.Left`, а правий дочірній ф'ючерс знищується.
Ф'ючерс-переможець може повертати посилання на значення, яким володіє викликач. Кожен дочірній ф'ючерс
повинен утримувати посилання на власні поля та на контекст опитування в межах свого
опитування. Якщо засіб перевірки не може встановити такий час життя, виклик отримує `E312`.

---

## Задачі {#tasks}

API задач оголошено в
[`core.async.task`](https://github.com/verum-lang/verum/blob/main/core/async/task.vr).
`TaskId` є непрозорим (opaque): отримуйте його з `Task.id()` або `JoinHandle.id()`, порівнюйте
ідентифікатори через `PartialEq` / `Eq` і використовуйте `as_int()` для зчитування їхньої числової
ідентичності. Його поле та конструктор є приватними. `JoinError` також підтримує
`PartialEq` і `Eq`; його варіанти — `Cancelled` і `Panicked`.

| Операція | Результат / поведінка |
| --- | --- |
| `spawn(future)` | `JoinHandle<F.Output>` для переданого ф'ючерса |
| `spawn_blocking(f)` | `JoinHandle<T>` для блокувальної функції, що повертає `T` |
| `spawn_detached(future)` | Запускає задачу без дескриптора приєднання (join handle) |
| `yield_now()` | `YieldNow`, ф'ючерс кооперативного планування |
| `h.cancel()` | Надсилає запит на скасування `JoinHandle` |
| `h.is_finished()` | `Bool` |
| `h.id()` | `TaskId` |
| `h.await` | `Result<T, JoinError>` через реалізацію `Future` у дескриптора |

Блокувальний зворотний виклик може передати власницьке значення своєму воркеру. Передайте іменовану
синхронну функцію або передайте `move`-замикання безпосередньо в `spawn_blocking`.
Захоплені значення та результат мають реалізовувати `Send`. Наприклад, якщо
`input` володіє записом `Send` із полем `n`, що дорівнює `74`, тоді
`spawn_blocking(move || { input.n + 3 })` створює дескриптор, який завершується
зі значенням `Result.Ok(77)`. Захоплення посилання на локальну змінну викликача
не проходить перевірку передавання.

Його реалізація `Future` додає результат приєднання: для задачі з типом `T`, що дорівнює
`Result<Value, WorkError>`, її `Output` має тип
`Result<Result<Value, WorkError>, JoinError>`. Прикладна помилка та
помилка приєднання належать до різних рівнів; `Cancelled` і `Panicked` не мають
корисного навантаження.

**Відоме обмеження:** ключове слово `spawn` також має шлях дескриптора задачі в компіляторі,
який безпосередньо повертає результат тіла задачі. Методи запису з бібліотеки
та `Future.Output` не слід припускати для кожного дескриптора, створеного через ключове слово,
або отримувати шляхом додавання анотації. Див.
[контракти завершення задач](/uk/docs/cookbook/async-basics#task-results-and-join-errors),
перш ніж зберігати дескриптори в колекції чи узагальненій обгортці.

### `JoinSet<T>` — динамічна колекція задач {#joinset-dynamic-task-collection}

```verum
let mut set: JoinSet<Int> = JoinSet.new();
set.spawn(task_a());
set.spawn(task_b());

// `JoinSet<T>` І Є ф'ючерсом — `implement<T> Future for JoinSet<T>`
// з `Output = Result<T, JoinError>`. Його очікування видає ПЕРШУ
// завершену задачу та видаляє її з множини, тож умовою циклу
// є перевірка на порожність. Методу `join_next` не існує.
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

Кожна кінцева точка є афінною. Переміщення відправника в запис передає цей відправник
запису. Викликайте `tx.clone()`, коли надсилати мають двоє власників. Знищення одного відправника
залишає його партнерів під'єднаними. Після знищення останнього відправника отримувач
може вибрати чергу повідомлень, а потім `try_recv()` поверне `TryRecvError.Disconnected`.
Знищення отримувача змушує `try_send(value)` повертати ненадіслане значення у
`TrySendError.Disconnected(value)`.

```verum
channel<T>() -> (Sender<T>, Receiver<T>)                // необмежений
bounded<T>(capacity) -> (Sender<T>, Receiver<T>)
unbounded_channel<T>()                                  // псевдонім для channel()
bounded_channel<T>(cap)                                 // псевдонім для bounded()

// Синхронний API
tx.send(value)  -> Result<(), SendError<T>>               // блокується (futex), якщо обмежений заповнений
tx.try_send(value) -> Result<(), TrySendError<T>>         // Full | Disconnected
tx.send_timeout(value, d) -> Result<(), SendError<T>>     // з дедлайном

// Асинхронний API — очікуваний через await зі зворотним тиском на основі waker
tx.send_async(value) -> SendFut<T>                        // Future<Result<(), SendError<T>>>
tx.send_cancellable(value, &token)                        // Future; Err(Cancelled) при спрацюванні токена
tx.closed() -> ChannelClosed<T>                           // Future<()>; завершується при закритті

// Інспектування
tx.is_closed() -> Bool                                    // == is_disconnected
tx.is_disconnected() -> Bool
tx.capacity() -> Maybe<Int>
tx.len() -> Int

// Отримувач
rx.recv() -> Maybe<T>                                     // синхронне блокувальне читання
rx.recv_fut() -> RecvFut<T>                               // явний асинхронний Future
rx.recv_cancellable(&token)                               // Future; Err(Cancelled) при спрацюванні токена
rx.recv_many(&mut buf, max) -> Int                        // пакетне вичитування під одним блокуванням
rx.try_recv() -> Result<T, TryRecvError>                  // Empty | Disconnected

// Receiver реалізує Stream<Item = T> — працює з `for await msg in rx { ... }`
// та всіма комбінаторами StreamExt (map, filter, take тощо).
```

### Асинхронний зворотний тиск (backpressure) {#async-backpressure}

Кінцеву точку відправника можна клонувати. Кінцева точка отримувача має одного власника
й може переміщуватися. Обмежений канал приймає `send_async(value)` негайно,
коли в ньому є місце. Готове надсилання завершується без клонування свого waker. Коли
черга заповнена, опитування реєструє waker відправника. Якщо під час реєстрації звільняється місце або
отримувач закривається, відправник планує ще одне опитування.
Вилучення повідомлення пробуджує очікувальних відправників для повторної спроби. Знищення незавершеного надсилання
видаляє його реєстрацію.

Кожен виклик `rx.recv_fut()` створює ф'ючерс із власною реєстрацією пробудження.
Кілька ф'ючерсів отримання можуть очікувати на одній і тій самій кінцевій точці. Знищення одного з них скасовує
його очікування та залишає інших читачів зареєстрованими. Повторне опитування очікувального отримання
замінює його waker. Буферизоване повідомлення доставляється один раз, а закритий,
вичерпаний канал повертає `Maybe.None`. Обидва готові шляхи пропускають клонування waker.

Закриття отримувача пробуджує очікувальні надсилання. Наступне опитування повертає
`Result.Err(SendError(value))` із вихідним ненадісланим значенням. Посилання,
збережене в повідомленні, утримує час життя свого референта. Повідомлення, що вже
перебувають у черзі, залишаються доступними для отримувача. Синхронне
`send(value)` очікує на тій самій умові місткості за допомогою слова очікування ОС.

### Інтеграція зі скасуванням {#cancellation-integration}

Обидва асинхронні варіанти приймають параметр `&CancellationToken` через
`*_cancellable` — при спрацюванні токена ф'ючерс негайно розв'язується
з `Err(CancellationError)` або `Err(CancellableSendError.Cancelled(..))`,
скасовує реєстрацію свого waker і повертає керування. Шаблон:

```verum
select {
    msg = rx.recv_cancellable(&shutdown).await => match msg {
        Ok(Some(v)) => handle(v),
        Ok(None)    => return,   // канал закрито
        Err(_)      => return,   // спрацював shutdown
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

Кожна кінцева точка має одного власника. Знищення відправника до того, як він надішле значення, пробуджує
очікувального отримувача, який повертає `Err(RecvError)`. Якщо отримувача вже
знищено, `send(value)` повертає ненадіслане значення в `Err(value)`.

### Широкомовний канал (MPMC) — `broadcast_channel` {#broadcast-mpmc-broadcastchannel}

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
rx.recv() -> BroadcastRecv<T>                              // ф'ючерс, доступний для await
rx.recv_cancellable(&token) -> Result<Result<T, BroadcastRecvError>, CancellationError>
rx.try_recv() -> TryRecvResult<T>                          // Value/Empty/Closed/Lagged
rx.len() -> Int
rx.is_empty() -> Bool
```

### Політики відставання — `LagPolicy` {#lag-policies-lagpolicy}

Отримувач застосовує свою політику відставання під час наступного опитування або виклику `try_recv()` після того, як кільцевий буфер перезаписав непрочитане повідомлення.

| Варіант | Семантика |
|---|---|
| `LagTolerant` (за замовчуванням) | Повертає `BroadcastRecvError.Lagged(n)`; переходить до найстарішого доступного повідомлення. |
| `DropOldest` | Переходить безшумно; ніколи не повертає `Lagged`. Відправники ніколи не блокуються. |
| `DropSlowReceiver` | Закриває цю підписку та одноразово зменшує лічильник активних отримувачів. Подальші спроби отримання повертають `Closed`. |

Кожна кінцева точка є афінною. Присвоєння її новому зв'язуванню передає дескриптор.
Викликайте `tx.clone()` для другого виробника і `tx.subscribe()` для отримувача
з власним курсором. Новий отримувач починає з поточної позиції публікації.

Кожне отримання бере типізовану копію опублікованого значення. Читачі `Text` володіють
своїм текстом, а копії `Shared<T>` зберігають те саме виділення пам'яті. Щоб розповсюдити
доступ до афінного об'єкта, публікуйте дескриптор `Shared<T>` на нього. Читання
необгорнутого афінного значення з широкомовного каналу не проходить перевірку володіння.

`BroadcastReceiver<T>` реалізує як `Future<Output = Result<T, BroadcastRecvError>>`
(прямий `.await`), так і `Stream<Item = Result<T, BroadcastRecvError>>` (цикли `for-await`
та комбінатори). Знищення останнього відправника закриває канал і пробуджує очікувальних
отримувачів. Кожен отримувач може вибрати решту своїх значень до того, як побачить
`Closed`. Пробуджувачі (wakers) запускаються після того, як канал звільняє блокування публікації та реєстрації.

---

## Потоки даних (`Stream`) {#stream}

```verum
type Stream is protocol {
    type Item;
    fn poll_next(&mut self, cx: &mut Context) -> Poll<Maybe<Self.Item>>;
}
type IntoStream is protocol { ... };
type StreamExt is protocol extends Stream { ... };
```

`StreamNext.new(&mut stream)` створює ф'ючерс для наступного елемента. Після опитування, що повернуло `Pending`, знищення ф'ючерса звільняє його запозичення потоку. Новий ф'ючерс може продовжити опитування того самого потоку.

### Фабрики {#factories-1}

```verum
iter(iterable) -> Iter<I>                    // будь-який IntoIterator
once(item) -> StreamOnce<T>
once_future(fut) -> OnceFuture<Fut>
empty<T>() -> StreamEmpty
repeat(item) -> StreamRepeat<T>              // нескінченний (T: Clone)
stream_repeat_n(item, n) -> StreamRepeatN<T>
from_fn(|| produce_next()) -> StreamFromFn
poll_fn(|cx| ...) -> StreamFromFn
stream_unfold(initial, step) -> StreamUnfold
interval(duration) -> Interval
```

`once_future(fut)` продовжує опитувати той самий ф'ючерс після `Pending`. Він видає один елемент після завершення. Наступні опитування повертають кінець потоку. Переданий ф'ючерс залишається живим, доки потік не буде знищено.

`stream_repeat_n(item, n)` викликає `clone()` для перших `n - 1` елементів і переміщує збережене значення назовні на фінальному опитуванні. Недодатна кількість дає порожній потік із точною підказкою розміру нуль.

`stream_unfold(initial, step)` викликає `step` із поточним станом та опитує
ф'ючерс, який він повертає. `Maybe.Some((item, next_state))` видає елемент і зберігає
наступний стан. Кожен курсор утримує власний крок крізь `Pending`.
Знищення курсора також знищує його незавершений крок. Щойно крок поверне `Maybe.None`,
подальші опитування повідомляють про вичерпання без повторного виклику фабрики.

### Адаптери (повертають нові потоки) {#adapters-return-new-streams}

`first.chain(second)` приймає два типи потоків із однаковим типом елемента. Коли
перший потік повертає `Pending`, другий потік залишається бездіяльним. Знищення адаптера
в цей момент звільняє обидва курсори. Щойно перший потік повідомляє про вичерпання,
адаптер знищує його й опитує другий у тому ж виклику.

Потік із можливістю підглядання (peekable) зберігає готовий елемент, доки `poll_next` не передасть його викликачу.
Повторні виклики `peek` запозичують той самий елемент. Знищення курсора звільняє
буферизований елемент. Курсор також кешує кінець потоку. Після `Pending` наступний
виклик `peek` знову опитує джерело.

`then(make)` опитує по одному відображеному ф'ючерсу за раз. Якщо цей ф'ючерс повертає `Pending`,
наступне опитування відновлює його перед запитом чергового елемента з джерела. Знищення адаптера звільняє його незавершений ф'ючерс.

Джерело в стані `Pending` залишає лічильник пропусків незмінним. На вході `3`, `5`, `7`, `9`
`skip(2)` видає `7` та `9`. Предикат `skip_while`, який перевіряє, чи елемент
менший за `6`, перевіряє `3`, `5` і `7`. Він видає `7` і `9` та завершується після
трьох викликів предиката.

`intersperse(separator)` видає клон роздільника між сусідніми
елементами. Для джерела, яке видає `2`, робить паузу, а потім видає `3` і `5`, використання
`0` як роздільника породжує `2, 0, 3, 0, 5`. Після видачі роздільника
адаптер утримує наступний елемент, доки викликач не опитає знову або не знищить курсор.

`fuse()` знищує своє джерело на першому кінці потоку. Наступні опитування негайно повертають
`Poll.Ready(Maybe.None)`. Знищення курсора, коли його джерело перебуває
в стані `Pending`, також звільняє джерело.

`filter`, `take_while`, `find`, `any` і `all` передають кожен доступний елемент предикату за спільним посиланням. Джерело в стані `Pending` залишає предикат незайманим. На потоці з `41`, `6` і `8` предикат парності змушує `filter` видати `6` та `8` по черзі. На тому самому вході `find` повертає `6` після перевірки двох елементів. `take_while` зупиняється на `41`, а подальші опитування не торкаються предиката.

```verum
s.map(|x| f(x))            s.filter(|x| pred(x))     s.filter_map(|x| ...)
s.take(n)                  s.skip(n)
s.take_while(|x| pred)     s.skip_while(|x| pred)
s.chain(other)             s.zip(other)              s.enumerate()
s.peekable()               s.flatten()               s.fuse()
s.throttle(rate)           s.debounce(duration)      s.chunks(n)
```

`flatten()` викликає `into_stream()` один раз для кожного зовнішнього елемента. Він утримує внутрішній курсор крізь `Pending` і опитує його до завершення, перш ніж просунути зовнішній потік. Знищення адаптера також знищує його активний внутрішній курсор. `flat_map(f)` застосовує `f` до кожного зовнішнього елемента, перетворює результат на потік і утримує цей курсор крізь `Pending`.

`inspect` спостерігає за кожним готовим елементом, а потім видає його без змін. На входах `2`, `3` і `5` зворотний виклик `scan`, який починається з `10`, додає кожен елемент і повертає `Maybe.Some(total)`, видає `12`, `15` і `20`. Опитування джерела, що повертає `Pending`, залишає обидва зворотні виклики бездіяльними.

`buffered(capacity)` читає наперед до `capacity` елементів і видає їх у
порядку джерела. Місткість має бути додатною. Якщо джерело повертає `Pending`,
адаптер усе одно може видати буферизований елемент. Він вичерпує буфер перед тим, як
повідомити про кінець потоку.

`StreamExt` не має методів `buffer_unordered` чи `timeout_each`. Для дедлайну на кожен
елемент обгортайте кожен ф'ючерс у `timeout`.

### Споживачі (термінальні операції) {#consumers-terminal}

```verum
s.next() -> Poll<Maybe<Item>>
s.try_next() -> Poll<Maybe<Result<T, E>>>
s.for_each(|x| side_effect(x))
s.fold(init, |acc, x| ...) -> B
s.reduce(|a, b| ...) -> Maybe<Item>
s.collect<C>() -> C
s.find(|x| pred) -> Maybe<Item>
s.any(|x| pred) / s.all(|x| pred)
s.count() / s.last() / s.nth(n)
s.position(|x| pred) -> Maybe<Int>
```

`for_each_concurrent(limit, f)` повертає ф'ючерс, який викликає `f` для кожного елемента
та опитує отримані ф'ючерси. Кожен із них має повертати `()`. Використовуйте `Maybe.Some(n)`
із додатним `n`, щоб обмежити кількість незавершених ф'ючерсів. `Maybe.None`
залишає цю кількість необмеженою.

Якщо джерело повертає `Pending`, споживач залишається в стані очікування, навіть коли жодні
дочірні ф'ючерси не виконуються. Він завершується, коли джерело закінчилося і всі
дочірні ф'ючерси завершилися. Із деякими зворотними викликами компілятор може відхилити повторні
виклики `StreamForEachConcurrent.poll` з помилкою `E312`. Логіка опитування міститься у
`core/async/stream.vr`.

### Приклад {#example}

```verum
async fn monitor(sensor: &Sensor) using [Logger] {
    let mut s = interval(1.secs())
        .map(|_| sensor.read())
        .filter(|r| r.is_ok())
        .map(|r| r.unwrap())
        .throttle_filter(|v| v.delta() > 0.01);

    while let Maybe.Some(reading) = s.next().await {
        Logger.info(&f"reading: {reading}");
    }
}
```

---

## Генератори {#generators}

Конструктори в `core.async.generator` породжують елементи за вимогою. Синхронний
зворотний виклик, переданий до `Generator.from_fn` або `generator_from_fn`, видає кожен
`Maybe.Some(item)`. Перше `Maybe.None` звільняє зворотний виклик та його захоплення.
`AsyncGenerator.from_fn` приймає зворотний виклик опитування із сигнатурою
`fn(&mut Context) -> Poll<Maybe<T>>`. Він отримує контекст викликача на кожному
опитуванні. `Pending` зберігає зворотний виклик живим, а `Ready(None)` завершує потік.
`close()` достроково звільняє активний зворотний виклик. Подальші опитування повідомляють про вичерпання.

| Конструктор | Послідовність |
| --- | --- |
| `generator_range(start, end)` | Цілі числа від `start` до виключного `end`. Порожній або спадний діапазон не видає жодного елемента. |
| `generator_repeat(value)` | Клони початкового значення, доки `close()` не звільнить його. |
| `generator_successors(first, step)` | Початкове значення, а потім послідовні результати `step`. Елемент реалізує `Copy`, а зворотний виклик приймає його за значенням. |
| `generator_unfold(initial, step)` | Кожен виклик перебирає володіння станом і повертає `(item, next_state)`. Це допускає афінний стан. |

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

`first_four_powers()` повертає 15. Цикл `for` може просувати ітератор зі зворотним
викликом крізь багато елементів. Два окремі вирази `next()` для однієї й тієї самої
локальної змінної зі зворотним викликом усе ще можуть бути відхилені під час перевірки часу життя, навіть для
іменованої функції без захоплень.

Для генератора діапазону об'єднання `filter` та `map` у ланцюжок може завершитися помилкою під час пошуку
методу. Збирання адаптера `take` у список може завершитися помилкою в інтерпретаторі
під час розв'язання `FromIterator`.

### Синтаксис функцій-генераторів {#generator-function-syntax}

Функції-генератори, оголошені за допомогою `fn*`, використовують призупинений мовний кадр.
Інтерпретатор байткоду може відхилити перше відновлення функції на кшталт
`fn* numbers(seed: Int) -> Int { yield seed; }` із помилкою
`incompatible owned parameter calling conventions`. Конструктори зі зворотними викликами,
наведені вище, працюють через звичайні методи ітераторів та потоків. [Синтаксис та
приклади генераторів](/uk/docs/cookbook/generators).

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
- `async fn* name(...) -> T` — асинхронний генератор; повертає `AsyncIterator<Item=T>` (`Stream<T>`).

Усередині генератора:

```verum
yield value;                // видати значення
// `return` (без значення) завершує генератор
```

Асинхронні генератори підтримують `.await`:

```verum
// `Http.get_streaming` та `body.next_chunk()` не існують —
// `Response` зберігає своє тіло як поле `List<Byte>`, і відповідь є
// повністю отриманою до того моменту, як ви нею володієте. Єдиний `.await`,
// який може використати генератор — це сам запит.
async fn* stream_events(url: &Text) -> Event using [Http] {
    let resp = Http.get(url).await?;
    for e in parse_events(resp.body_bytes()) {
        yield e;
    }
}

for await event in stream_events("wss://…") using [Http] {
    handle(event);
}
```

---

## Nursery — структурована конкурентність {#nursery-structured-concurrency}

```verum
public type NurseryOptions is {
    timeout:   Maybe<Duration>,
    max_tasks: Maybe<Int>,
    on_error:  NurseryErrorBehavior,         // ім'я поля відповідає поверхневому синтаксису
};

public type NurseryErrorBehavior is CancelAll | WaitAll | FailFast;

public type NurseryError is
    | Single(Heap<Error>)                    // збій однієї задачі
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

// Стандартні функції з областю дії (scoped):
public async fn with_nursery<T, F: fn(Shared<Nursery>) -> T>(
    options: NurseryOptions,
    f: F,
) -> Result<T, NurseryError>;

public async fn with_nursery_timeout<T, F: fn(Shared<Nursery>) -> T>(
    duration: Duration,
    f: F,
) -> Result<T, NurseryError>;
```

`with_nursery` передає зворотному виклику `Shared<Nursery>`. Викликайте
`scope.get().try_spawn(future)`, щоб передати дочірню задачу активному середовищу виконання.
Ф'ючерс і його результат повинні задовольняти `Send`. Успішний виклик повертає
`TaskHandle<T>` для очікування результату або запиту скасування через
`abort()`. Знищення цього дескриптора залишає відповідальність за дочірню задачу за `nursery`.

```verum
mount core.async.nursery.{Nursery, NurseryOptions, NurseryError, with_nursery};

async fn closed_scope() -> Result<Shared<Nursery>, NurseryError> {
    with_nursery(NurseryOptions.new(), |scope| scope).await
}
```

Усі копії дескриптора спостерігають один і той самий стан допуску. Після нормального
завершення області дії `try_spawn` повертає `NurseryError.Closed`. Скасування
повертає `NurseryError.Cancelled`. Досягнення налаштованого ліміту конкурентності
повертає `NurseryError.TaskLimitExceeded { limit, attempted }`. Зручний метод `spawn`
панікує при цих збоях.

### Дедлайн у лексичному блоці `nursery` {#a-deadline-on-a-lexical-nursery}

В інтерпретаторі ця функція повертає 504. Спляча задача переривається на наступній точці призупинення, а блок `nursery` очікує на неї перед поверненням. Бюджет використовує цілі мілісекунди. Блокувальна операція може подовжити очікування.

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

- Функції з областю дії очікують, доки кожен допущений виробник не завершиться, не зазнає невдачі або не
  підтвердить скасування. Знищення безпосередньо власного об'єкта `Nursery` надсилає запит на
  скасування для решти його дочірніх задач.
- `spawned_count()` підраховує допуски. `pending_count()` та
  `completed_count()` відображають завершення виробників незалежно від споживання
  результатів.
- `CancelAll` надсилає запит на скасування сусідніх задач при першому виявленому збої.
  `WaitAll` збирає всі збої. `FailFast` зберігає перший виявлений
  збій, а потім скасовує та дренує решту дочірніх задач перед поверненням.
- Таймаут фіксує лічильники очікувальних і завершених задач та запускає скасування.
  Потім функції з областю дії очікують на завершення решти виробників.
- Породжені задачі успадковують стек контекстів.

---

## Скасування {#cancellation}

Кооперативне скасування реалізовано в `core.async.cancellation`.
Скасована задача продовжує виконуватися, доки не досягне *точки скасування* —
`.await` на ф'ючерсі, що підтримує скасування, явної перевірки `throw_if_cancelled`
або виходу з `CancelScope`.

### Основні типи {#core-types}

```verum
// Джерело для прапорця скасування.
CancellationTokenSource.new()
  .token()     -> CancellationToken                  // дескриптор спостерігача (дешевий у клонуванні)
  .cancel()                                          // із причиною за замовчуванням CancelReason.Cancelled
  .cancel_with(reason)
  .is_cancelled() -> Bool
  .reason() -> Maybe<CancelReason>
  .linked_to(&parent)                                 // дочірнє джерело, поширює скасування від батьківського

// Дескриптор для спостереження або скасування спільного прапорця.
token: CancellationToken
  .is_cancelled() -> Bool
  .reason() -> Maybe<CancelReason>
  .throw_if_cancelled() -> Result<(), CancellationError>
  .cancelled() -> CancelledFuture                    // Future<Output = CancelReason>
  .register(fn()) -> Registration                    // синхронний зворотний виклик; зняття реєстрації за RAII
  .child_source() -> CancellationTokenSource          // дерево поширення
  .combine(&[t1, t2, ...]) -> CancellationToken       // агрегація будь-якого з (статична функція)
  .with_timeout(Duration) -> CancellationToken        // автоскасування (статична функція)
  .with_deadline(Instant) -> CancellationToken
  .never() -> CancellationToken                       // сторож; ніколи не спрацьовує
```

`CancellationTokenSource.token()` повертає власницького спостерігача. Ви можете повернути його разом із його джерелом або зберегти після того, як джерело вийде з області дії. Токен, повернутий через `GracefulShutdown.token()`, також поділяє прапорець без запозичення контролера.

`CancellationToken` реалізує `Clone`. Оригінал і його копії поділяють один прапорець скасування, зокрема коли токен копіюється всередині `Maybe<CancellationToken>`. Виклик `cancel()` на будь-якому з цих дескрипторів робить `is_cancelled()` істинним для всіх них. Окремий `CancellationToken.new()` має власний прапорець.

### Структуровані причини {#structured-reasons}

```verum
type CancelReason is
    | Cancelled
    | Timeout { deadline: Instant }
    | ParentCancelled
    | Aborted(Text);
```

Дочірні задачі скасованого батьківського джерела бачать `ParentCancelled` — а не власну
причину батьківського джерела. Це робить структуровану відстежуваність явною.

### Інтеграція з `await` {#awaitable-integration}

`token.cancelled()` повертає `CancelledFuture`, який завершується з
`CancelReason` токена. Компонуйте за допомогою `select`:

```verum
select {
    r   = work().await           => Ok(r),
    res = token.cancelled().await => Err(res),
}
```

Повторні опитування в стані очікування з еквівалентним waker зберігають одну реєстрацію. Коли адреса даних або зворотний виклик пробудження змінюються, наступне опитування замінює попередній waker. Скасування токена пробуджує поточний waker один раз. Знищення очікувального ф'ючерса видаляє його реєстрацію.

### Міст синхронних зворотних викликів — `Registration` {#sync-callback-bridge-registration}

```verum
let reg = token.register(|| close_file_handle(fd));
// ... виконання роботи ...
// Знищення `reg` знімає реєстрацію ДО того, як спрацює скасування. Якщо скасування вже
// відбулося, зворотний виклик виконався синхронно всередині `register()`.
```

### Скасування в межах області дії — `CancelScope` {#scoped-cancellation-cancelscope}

```verum
let scope = CancelScope.new();
let token = scope.token();
spawn worker(token.clone());
// ... робота ...
// Знищення `scope` скасовує `token` (якщо не було викликано `scope.dismiss()`).
```

Варіанти області дії:

```verum
CancelScope.new()                              // автоматичне скасування при знищенні
CancelScope.linked_to(&parent_token)           // шаблон дочірнього джерела
CancelScope.with_timeout(Duration)             // автоскасування + таймаут
scope.dismiss()                                // відмова від скасування при знищенні
scope.cancel()                                 // явне скасування
```

### Правила поширення (нормативні) {#propagation-rules-normative}

1. **Батьківський → дочірній**: `source.cancel()` поширюється на кожен токен, зв'язаний
   через `child_source()` / `linked_to()`. Дочірні токени спрацьовують із
   `CancelReason.ParentCancelled`.
2. **Об'єднання**: токени з `CancellationToken.combine(&inputs)` спрацьовують, коли
   спрацьовує будь-який із вхідних токенів.
3. **Ідемпотентність**: подальші виклики `cancel_with()` після скасування не
   мають ефекту; перемагає причина першого виклику.
4. **Зареєстровані зворотні виклики та waker-и** вибираються під блокуванням, а потім
   викликаються без утримання блокування (без повторного входу).
5. **Знищені реєстрації / ф'ючерси** знімають реєстрацію автоматично.

## Асинхронна підписка на сигнали — `core.signal` {#async-signal-subscription-core-signal}

У Linux та macOS `ctrl_c()`, `terminate()` і `hup()` очікують на SIGINT, SIGTERM та SIGHUP відповідно. Усі три повертають `Result<(), SignalStreamError>`. Сервіси, що обробляють кілька сигналів завершення роботи, можуть використовувати повернутий сигнал, щоб вирішити, перезавантажитися чи завершити роботу.

```verum
mount core.signal.{shutdown_signals, SignalStreamError};
mount core.sys.signal.Signal;

async fn next_shutdown_signal() -> Result<Signal, SignalStreamError> {
    shutdown_signals().await
}
```

Для повторюваних сповіщень `signal_stream(&signals)?` створює `AsyncIterator` зі значеннями `Result<Signal, SignalStreamError>`. Кожен підписник може спостерігати доставку незалежно, а надходження одного й того ж сигналу можуть зливатися. Див. [довідник підписки на сигнали](./signal.md).

## Таймери {#timers}

```verum
sleep(duration) -> Sleep                   // очікуйте через await для призупинення
sleep_ms(ms)                               sleep_secs(secs)
sleep_until(deadline: Instant) -> SleepUntil

delay(future) -> Delay<F>                  // затримати ф'ючерс на тривалість
timeout(future, duration) -> Timeout<F>    // -> Result<T, TimeoutError>
debounce(future) -> Debounce<F>            // приглушити часті виклики
throttle(future) -> Throttle<F>            // обмежити частоту

interval(duration) -> Interval              // потік, що спрацьовує за розкладом
```

```verum
let mut ticker = Interval.new(500.millis());
loop {
    ticker.tick().await;
    update_ui();
}
```

---

## Середовище виконання та виконавець {#runtime-and-executor}

```verum
type RuntimeConfig is { ... };
type AsyncRuntime is { ... };              // `core.async.executor`
type LocalExecutor is { ... };
type TimeoutError is ();
type ExecutionEnv is { ... };               // контекст θ+

RuntimeBuilder.new() -> RuntimeBuilder
builder.stack_size(bytes).max_tasks(n)
       .enable_work_stealing().enable_io().enable_time()
       .build() -> AsyncRuntime

rt.block_on(future) -> Output              // rt: AsyncRuntime
rt.spawn(future) -> JoinHandle<T>
rt.shutdown()                              // варіанта з дедлайном не існує
```

У межах запущеного `AsyncRuntime` оператор `.await` на `Future` надає йому waker. Доки цей ф'ючерс очікує, середовище виконання обслуговує задачі в черзі та таймери, час яких настав. Задача може очікувати `JoinHandle` сусідньої задачі одразу після її запуску. Поза зареєстрованим середовищем виконання очікування окремого ф'ючерса продовжує опитувати його після кооперативних поступок.

### Глобальні допоміжні функції {#global-helpers}

```verum
block_on(future) -> Output                 // використовує середовище виконання за замовчуванням
spawn(future) -> JoinHandle<T>
current_runtime() -> Maybe<&AsyncRuntime>
```

### `LocalExecutor` {#localexecutor}

Однопотоковий виконавець для `!Send`-ф'ючерсів:

```verum
let exec = LocalExecutor.new();
exec.spawn_local(future);
exec.spawn_local(main_future);
// `run_until_complete(&mut self) -> Int` НЕ приймає ф'ючерса і повертає
// кількість задач, які він виконав. Спочатку запустіть усе, потім керуйте.
// Функції `run_until` не існує.
let completed = exec.run_until_complete();
```

:::warning

**Відоме обмеження:** послідовність вище панікує,
щойно з'являється задача для виконання.

```text
Panic: GetFieldNamed: receiver is not a heap object (kind=nil)
```

Кожен виклик працює окремо — `new()`, поодинокий `spawn_local` і
`run_until_complete` на порожньому виконавці повертають керування. Для паніки потрібна
породжена задача, яка справді починає виконуватися, тож перевірка, що зупинилася раніше,
помилково визнала б API справним. `block_on` також завершується з помилкою, іншою:
`method 'poll' not found on receiver of runtime kind Int`.

**Що справді виконує ф'ючерс сьогодні** (перевірено запуском перед рекомендацією тут):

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

`spawn` повертає дескриптор, і очікування дескриптора доводить задачу до
завершення — очікування працює із синхронної `fn main`. Саме таку форму
використовує поставлений приклад async, і на неї слід спиратися,
доки це зауваження не зникне.

:::

---

## Конфігурація запуску {#spawn-configuration}

`core.async.spawn_config.spawn_with_config` передає ф'ючерс активному середовищу виконання та повертає `JoinHandle` для його результату. І ф'ючерс, і його результат повинні реалізовувати `Send`. Планування використовує усталені налаштування активного середовища виконання. Параметри пріоритету, ізоляції, відновлення, перезапуску, таймауту та імені наразі не впливають на планування через цю функцію.

```verum
fn submit<F: Future + Send>(future: F) -> JoinHandle<F.Output>
where F.Output: Send
{
    spawn_with_config(SpawnConfig.new(), future)
}
```

---

## Повторні спроби та запобіжник {#retry-and-circuit-breaker}

`execute_with_retry(f, max_attempts, backoff_ms)` викликає синхронну операцію, що повертає `Result<T, Text>`. Після кожного збою вона очікує протягом базової затримки, помноженої на кількість невдалих спроб. Вона повертає перший успішний результат або останню помилку. Порожній бюджет спроб негайно повертає помилку.

`execute_with_retry_config(f, config)` застосовує експоненційну затримку (exponential backoff). `RetryConfig.new` приймає загальну кількість спроб, початкову затримку в мілісекундах, максимальну затримку в мілісекундах та цілочисловий коефіцієнт зростання. Максимум застосовується до кожної затримки, включно з першою. За замовчуванням дозволяється три спроби з початковою затримкою 100 мс, коефіцієнтом два та обмеженням у 5 с.

```verum
let retry = RetryConfig.new(4, 25, 200, 2);
```

### Запобіжник {#circuit-breaker}

`CircuitBreakerConfig.new` приймає кількість послідовних збоїв, яка розмикає коло, час охолодження в мілісекундах та максимальну кількість пробних викликів під час відновлення. Усі три значення мають бути невід'ємними. Нульовий поріг збоїв розмикає коло на першому ж збої. Нульовий ліміт пробних викликів не дає розімкненому колу допускати виклики відновлення.

```verum
let mut breaker = CircuitBreaker.new(CircuitBreakerConfig.new(2, 30_000, 1));
assert(breaker.is_call_allowed());
breaker.record_failure();
assert(breaker.is_call_allowed());
breaker.record_failure();
assert(!breaker.is_call_allowed());
```

Після охолодження кожна успішна перевірка `is_call_allowed()` резервує одну пробу. Подальші перевірки повертають `false`, щойно досягнуто ліміту проб. Успішна проба замикає коло. Невдала проба запускає черговий період охолодження. Повідомлення про успіх, коли коло вже розімкнене, залишає його розімкненим.

---

## Паралельні допоміжні функції {#parallel-helpers}

Допоміжні функції споживають список у вхідному порядку. `parallel_map` повертає одне значення
на кожен вхідний елемент, `parallel_filter_map` зберігає кожне корисне навантаження `Some`, а
`parallel_for_each` викликає свого відвідувача по одному разу на кожен елемент. Функція відображення може повертати
власницьке значення або посилання на зовнішній аргумент, що живе достатньо довго.
Інтерпретатор підтримує відвідувача, який захоплює `Shared<AtomicInt>` за
значенням. Він відхиляє відвідувача, який змінює захоплену стекову змінну.

`parallel_reduce` виконує ліву згортку й повертає `Maybe.None` для
порожнього списку. Ці чотири допоміжні функції обробляють свій вхід послідовно для будь-якої
кількості воркерів, включно з нулем.

`parallel_scan_exclusive` приймає асоціативну операцію та початкове
значення. Його першим вихідним елементом є початкове значення, а кожен наступний вихідний елемент
включає попередні вхідні елементи. Порожній список породжує порожній список.
Довжина непорожнього списку має бути степенем двійки. Інші довжини викликають паніку.

```verum
let inputs: List<Int> = [3, 1, 4, 1];
let doubled = parallel_map(inputs, 0, |n: Int| n * 2);
let prefixes = parallel_scan_exclusive(doubled, 0, |a: Int, b: Int| a + b);
assert(prefixes[3] == 16);
```

---

## Низькорівневі інтринсики (`intrinsics.vr`) {#low-level-intrinsics-intrinsics-vr}

```verum
type ExecutorHandle is { ... };

ExecutorHandle.current() -> Maybe<ExecutorHandle>
ExecutorHandle.in_async_context() -> Bool

spawn_with_env(future) -> JoinHandle<T>
executor_spawn(&exec, future) -> JoinHandle<T>
executor_block_on(future) -> Output
future_poll_sync(&mut future, &mut cx) -> Maybe<Output>

async_sleep_ms(ms) / async_sleep_ns(ns)
```

`future_poll_sync` опитує `Future` один раз. Він повертає `Maybe.Some(output)` після завершення та `Maybe.None` під час очікування. Ф'ючерс отримує waker із `Context` викликача. Для ручного циклу опитування тримайте waker живим і створюйте з нього контекст для кожного опитування. Запозичений результат наслідує час життя свого джерела.

---

## `Waker` і `Context` {#waker-and-context}

```verum
type Waker is { ... };
type Context<'a> is { waker: &'a Waker };
type RawWaker     is { ... };
type RawWakerVTable is { ... };

noop_waker() -> Waker
Context.from_waker(&waker) -> Context<'a>

waker.wake()         // поглинути, поставити задачу в чергу
waker.wake_by_ref()  // поставити в чергу без поглинання
waker.clone()
```

Клон володіє власним дескриптором сповіщення й може пережити початковий waker або
контекст опитування. Адаптери, що реалізують сирі зворотні виклики, конструюють waker
за допомогою `unsafe { Waker.from_raw(raw) }`. Викликач передає один живий дескриптор
і гарантує, що кожен клон зберігає дійсні дані та зворотні виклики.
`wake_by_ref` зберігає дескриптор. І `wake`, і `drop` поглинають його.

---

## Успадкування контекстів через `.await` і `spawn` {#context-inheritance-across-await-and-spawn}

- `.await` дослівно зберігає поточний стек контекстів.
- `spawn` робить знімок батьківського стека контекстів у момент запуску.
- `nursery { spawn ... }` — задачі успадковують контексти блоку `nursery`.
- Канали **не** поширюють контексти (це чисті канали даних).

Правила див. у **[Мова → система контекстів](/uk/docs/language/context-system)**.

---

## `semaphore` — кооперативний обмежувач задач {#semaphore-cooperative-task-limiter}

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

Використовуйте `try_acquire()`, щоб спробувати отримати дозвіл без очікування. Передайте
дозвіл операції, яка володіє слотом, або викличте `permit.release()`, щоб
повернути його достроково. `add_permits(n)` збільшує доступну місткість.
Закриття семафора відхиляє нові запити на отримання та пробуджує очікувачів.

Типові сценарії розгортання:

  - обмежене вихідне розгалуження (N конкурентних HTTP-запитів)
  - отримання з'єднання з пулу БД
  - обмеження інтенсивності асинхронних CPU-залежних задач (N паралельних висновків)
  - зворотний тиск виробника/споживача без каналу

## `backoff` — політики затримки повторних спроб {#backoff-retry-delay-policies}

```verum
mount core.async.backoff.{Backoff, BackoffStrategy};

let mut bo = Backoff.exponential_full_jitter(
    Duration.from_millis(100),
    Duration.from_secs(30),
).with_max_attempts(5);

loop {
    match try_operation() {
        Ok(r)    => return r,
        Err(_)   => match bo.next_delay() {
            Some(d) => async_sleep(d).await,
            None    => return Err(MaxAttemptsReached),
        },
    }
}
```

Чотири загальноприйняті в індустрії стратегії:

| Стратегія | Формула | Примітки |
| -------- | ------- | ----- |
| `ExponentialNoJitter` | `base × 2^n` | детермінована |
| `ExponentialFullJitter` | `rand(0, base × 2^n)` | стандарт AWS |
| `ExponentialDecorrelated` | `rand(base, prev × 3)` | технічний документ AWS; найкраще для великих кластерів |
| `FibonacciFullJitter` | `base × F(n+1)` з тремтінням | плавніше наростання |

Цілочислова арифметика із захистом від переповнення над мікросекундами. Щойно
`base × 2^attempt` має переповнити `UInt64`, сире значення
насичується на рівні `cap_us` — патологічні значення `max_attempts`
виходять на плато налаштованої стелі замість циклічного переповнення.

---

## Див. також {#see-also}

- **[sync](/uk/docs/stdlib/sync)** — атомарні операції, м'ютекси, умовні змінні, що використовуються в асинхронному коді.
- **[runtime](/uk/docs/stdlib/runtime)** — `ExecutionEnv`, супервізія.
- **[time](/uk/docs/stdlib/time)** — `Duration`, `Instant`, інтринсики часу.
- **[Мова → асинхронність і конкурентність](/uk/docs/language/async-concurrency)** — поверхневий синтаксис (`async fn`, `.await`, `spawn`, `nursery`, `select`).
- **[Архітектура → рівні середовища виконання](/uk/docs/architecture/runtime-tiers)** — внутрішня будова виконавця.
