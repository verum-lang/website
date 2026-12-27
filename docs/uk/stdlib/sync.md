---
sidebar_position: 2
title: sync
description: Атомарні операції, Mutex, RwLock, Once, Semaphore, Condvar, Barrier, WaitGroup — примітиви синхронізації потоків.
status: partial
status_detail: "API синхронізації мають часткове покриття бекендів. Час життя охоронця м'ютекса залишається неповним в обох бекендах виконання. Нативний OnceLock підтримує публікацію та читання цілого числа з конкуруючих потоків на macOS. Виклики узагальнених ініціалізаторів та деякі обгортки, що передають позичений запис, мають обмежену нативну підтримку."
status_defects:
  - area: "MutexGuard"
    summary: "Інтерпретатор може повідомляти про звільнення блокування, поки його охоронець ще перебуває в області видимості. Нативне очищення при виході з області видимості також є неповним."
  - area: "Condvar"
    summary: "Виконавець ThreadBuilder, що викликає lock або notify_one, може бути відхилений під час перевірки типів. Нативне очищення охоронця та цільова підтримка futex обмежують блокувальні очікування."
  - area: "OnceLock"
    summary: "Нативна компіляція може відхиляти виклики через узагальнений ініціалізатор. Обгортка, що передає посилання на збережений запис, може зазнати невдачі, коли її викликач читає поле."
locale: "uk"
canonicalId: "stdlib/sync"
canonicalSha256: "d4cc667ae03d24dd"
slug: "/uk/docs/stdlib/sync"
---

# `core.sync` — Примітиви синхронізації {#core-sync-synchronisation-primitives}

Атомарні операції, типи блокувань, умовні змінні, бар'єри
та маркерні протоколи `Send`/`Sync`.

### Розшарування за кільцями та шляхи монтування {#ring-layering-and-mount-paths}

`core.sync` охоплює два кільця стандартної бібліотеки, оскільки атомарні примітиви розташовані на межі апаратного забезпечення та системних викликів, тоді як контейнери блокувань містяться в шарі даних:

| Шар | Модуль | Кільце | Реекспортується в `core.sync`? |
|---|---|---|---|
| **Атомарні операції та низькорівневі блокування** | `core.sync.atomic` | **Кільце 1 (`platform`, зв'язне)** | `AtomicInt`, `AtomicU8`..`AtomicU64`, `AtomicBool`, `AtomicPtr`, `MemoryOrdering`, `AtomicOrdering`, `fence` реекспортуються; `SpinLock` і `FutexLock` монтуйте явно з `core.sync.atomic`. |
| **Високорівневі примітиви** | `core.sync` (`mutex`, `rwlock`, `once`, `semaphore`, `condvar`, `barrier`, `waitgroup`) | **Кільце 2 (`data`)** | Основні типи реекспортуються в `core.sync`; `OnceLock` монтуйте явно з `core.sync.once`, а `LockResult`, `TryLockResult`, `PoisonError`, `TryLockError` — з `core.sync.mutex`. |

| Файл | Кільце | Вміст |
|---|---|---|
| `atomic.vr` | Кільце 1 | `AtomicInt`, `AtomicU8`..`AtomicU64`, `AtomicBool`, `AtomicPtr<T>`, `MemoryOrdering` (`Relaxed`/`Acquire`/`Release`/`AcqRel`/`SeqCst`), псевдонім `AtomicOrdering`, `fence(order)`, `SpinLock`, `FutexLock` |
| `mutex.vr` | Кільце 2 | `Mutex<T>`, `MutexGuard<T>`, `LockResult<T>`, `TryLockResult<T>`, `PoisonError<T>`, `TryLockError<T>` |
| `rwlock.vr` | Кільце 2 | `RwLock<T>`, `RwLockReadGuard<T>`, `RwLockWriteGuard<T>` |
| `once.vr` | Кільце 2 | `Once`, `OnceState` (`New`/`InProgress`/`Done`/`Poisoned`), `OnceLock<T>` |
| `semaphore.vr` | Кільце 2 | `Semaphore`, `SemaphoreGuard` |
| `condvar.vr` | Кільце 2 | `Condvar`, `CondvarNotifyGuard`, `WaitTimeoutResult`, `producer_consumer_pair<T>` |
| `barrier.vr` | Кільце 2 | `Barrier`, `BarrierWaitResult`, `Phaser`, `CountDownLatch` |
| `waitgroup.vr` | Кільце 2 | `WaitGroup` |
| `mod.vr` | Кільце 2 | Реекспорти верхнього рівня + реалізації маркерних протоколів `Send`/`Sync` + `prelude` |

Усі блокування в цьому модулі **побудовані на основі futex**: за конкуренції потік
(або задача в асинхронних середовищах виконання) паркується, а не виконує активне очікування.

## Швидкий старт {#quick-start}

```verum
mount core.sync.{AtomicInt, MemoryOrdering, Mutex, Once};

fn main() {
    let counter = AtomicInt.new(0);
    counter.fetch_add(1, MemoryOrdering.Relaxed);
    assert_eq(counter.load(MemoryOrdering.Acquire), 1);

    let shared = Mutex.new(41);
    let mut guard = match shared.lock() {
        Result.Ok(g) => g,
        Result.Err(p) => p.into_inner(),
    };
    *guard = *guard + 1;
    assert_eq(*guard, 42);

    let init = Once.new();
    let mut runs = 0;
    init.call_once(|| { runs = runs + 1; });
    init.call_once(|| { runs = runs + 1; });
    assert_eq(runs, 1);
}
```

### Вибір примітива синхронізації {#choosing-a-primitive}

| Потреба | Примітив | Примітки |
|---|---|---|
| Одиночний неблокувальний лічильник, прапорець або вказівник | `AtomicInt` / `AtomicU*` / `AtomicBool` / `AtomicPtr<T>` | Найменші накладні витрати; оберіть явний `MemoryOrdering`. |
| Взаємне виключення для спільного змінного стану | `Mutex<T>` | Ексклюзивний доступ; рекомендаційне отруєння (`mutex.poison()`). |
| Спільний стан із переважанням читання та рідкісними записами | `RwLock<T>` | Конкурентні читачі, ексклюзивні записи з пріоритетом записувачів. |
| Одноразова лінива ініціалізація | `Once` / `OnceLock<T>` | Виконує ініціалізатор один раз; `OnceLock<T>` зберігає результат. |
| Обмежені дозволи на конкурентність | `Semaphore` / `SemaphoreGuard` | Підрахунок дозволів; `Semaphore.binary()` еквівалентно `new(1)`. |
| Очікування, доки предикат стане істинним | `Condvar` + `Mutex<T>` | Повторно перевіряйте предикат у циклі через `wait_while`. |
| Рандеву / фази для фіксованої кількості N потоків | `Barrier` / `Phaser` / `CountDownLatch` | Рівно один `is_leader()` на покоління `Barrier`. |
| Очікування завершення динамічної групи задач | `WaitGroup` | `add(n)` перед запуском, `done()` на робітника, `wait()` для очікування завершення. |
| Неблокувальні асинхронні задачі у виконавці | [`core.async`](/uk/docs/stdlib/async) | Надавайте перевагу асинхронним каналам, `AsyncSemaphore` та `Nursery` замість блокування потоків ОС. |

## Статус модулів {#module-status}

Кожен модуль `core.sync.*` має явний статус відповідності — той самий
контракт, що й [`core.base`](./base.md#module-status),
[`core.collections`](./collections.md#module-status) та
[`core.time`](./time.md#module-status). Рядок статусу є таблицею істинності
для публічного API модуля, що перевіряється в `core-tests/sync/<module>/`
для інтерпретатора (Рівень 0) та нативного AOT (Рівень 1). Читайте покриття
кожного рядка разом із наведеними нижче обмеженнями бекендів; результат інтерпретатора
не гарантує паритету нативної компіляції. Назви статусів відповідають
[спільній конвенції](./status-convention.md#status-keywords).

| Модуль | Статус | Набір тестів відповідності |
|---|---|---|
| `atomic.vr`    | **stable** | [core-tests/sync/atomic](https://github.com/verum-lang/verum/tree/main/core-tests/sync/atomic) — неперетинність варіантів `MemoryOrdering`, ін'єктивність канонічних токенів `name()` та закони `Eq`; однопотокові цикли читання/запису/атомарного додавання (`load`/`store`/`fetch_add`) для `AtomicInt`/`AtomicBool`. Конкуренція атомарних операцій наживо покрита у наборі тестів відповідності рівня мови. |
| `mutex.vr` | **partial** | [core-tests/sync/mutex](https://github.com/verum-lang/verum/tree/main/core-tests/sync/mutex) — перевірки створення та стану отруєння не підтверджують час життя охоронця. Див. обмеження бекендів нижче. |
| `rwlock.vr` | **partial** | [core-tests/sync/rwlock](https://github.com/verum-lang/verum/tree/main/core-tests/sync/rwlock) — початковий код визначає пріоритет письменника, відновлення після отруєння та окремі черги очікування; конкурентна передача охоронців усе ще потребує наскрізної перевірки під час виконання. |
| `semaphore.vr` | **stable** | [core-tests/sync/semaphore](https://github.com/verum-lang/verum/tree/main/core-tests/sync/semaphore) — послідовні цикли `try_acquire`/`release`/`try_acquire_many`/`release_many`, оновлення місткості та доступності через `add_permits`, `forget_permit` та еквівалентність `binary()` до `new(1)`. Конкуренція наживо перевіряється у специфікаціях L2. |
| `condvar.vr` | **partial** | [core-tests/sync/condvar](https://github.com/verum-lang/verum/tree/main/core-tests/sync/condvar) — публічний API підтримує очікування за предикатом, тайм-аути та відновлення охоронця. Доставлення блокувальних сповіщень має описані нижче обмеження інтерпретатора та нативного бекенду. [Умовна змінна](#condvar-condition-variable) |
| `barrier.vr`   | **stable** | [core-tests/sync/barrier](https://github.com/verum-lang/verum/tree/main/core-tests/sync/barrier) — проходять `Barrier.new`, методи доступу, `BarrierWaitResult`, `Default`, `Phaser.new`, атомарні методи доступу та швидкий шлях нульового лічильника `CountDownLatch.new`; залежні від futex шляхи очікування покрито на рівні L2. |
| `waitgroup.vr` | **partial** | [core-tests/sync/waitgroup](https://github.com/verum-lang/verum/tree/main/core-tests/sync/waitgroup) — спирається на таблицю дескрипторів інтерпретатора Рівня 0 у `crates/verum_vbc/src/interpreter/waitgroup.rs`; конкурентне покриття `wait()`/`done()` наживо міститься на рівні L2. |
| `once.vr`      | **stable** | [core-tests/sync/once](https://github.com/verum-lang/verum/tree/main/core-tests/sync/once) — неперетинність варіантів `OnceState`, канонічні токени `name()` (`New` / `InProgress` / `Done` / `Poisoned`) та закони `Eq`. Багатопотокове покриття `Once.call_once` / `call_once_force` міститься на рівні L2. |
| `mod.vr`       | **stable** | [core-tests/sync/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sync/mod) — розв'язання реекспортів верхнього рівня, еквівалентність прямих підмодулів та розв'язання курованої прелюдії (`Mutex`, `MutexGuard`, `RwLock`, `AtomicInt`, `AtomicBool`, `Send`, `Sync`). |

Таблиця статусів вище фіксує поточну відповідність середовища виконання незалежно від оголошення `@arch_module(..., lifecycle: Lifecycle.Definition)` у вихідному файлі. Оцінюючи можливості бекенда на сьогодні, покладайтеся на наведену вище таблицю та пов’язані набори тестів відповідності.

---

## Атомарні операції {#atomics}

```verum
type MemoryOrdering is Relaxed | Acquire | Release | AcqRel | SeqCst;
type AtomicOrdering is MemoryOrdering;   // псевдонім для атомарних контекстів
```

`MemoryOrdering` реалізує `name() -> Text` + `Display` + `Debug` + `PartialEq` + `Eq`
— це корисно для тверджень у скінченних автоматах:

```verum
assert_eq(o, MemoryOrdering.Acquire);
assert_eq(o.name(), "Acquire");
```

### Атомарні цілочисельні типи {#atomic-integer-types}

`AtomicInt`, `AtomicU8`, `AtomicU16`, `AtomicU32`, `AtomicU64` та
`AtomicBool` надають операції над скалярними значеннями (усі реалізують
`Default` і `Debug`; `AtomicPtr`, `SpinLock` і `FutexLock` також реалізують
`Default`). `AtomicBool` надає `new`, `load`, `store`, `swap`,
`compare_exchange`, `compare_exchange_weak` і `get_mut` (без методів
`fetch_*`); `AtomicInt` додатково надає `increment(order)` і
`decrement(order)`.

```verum
A.new(value) -> A
a.load(order) -> V
a.store(value, order)
a.swap(value, order) -> V
a.compare_exchange(current, new, success_order, failure_order) -> Result<V, V>
a.compare_exchange_weak(current, new, success_order, failure_order) -> Result<V, V>
a.fetch_add(delta, order) -> V
a.fetch_sub(delta, order) -> V
a.increment(order) / decrement(order)                   // AtomicInt
a.fetch_and(mask, order)  / fetch_or  / fetch_xor       // побітові (fetch_xor лише для AtomicU8)
a.fetch_max(value, order) / fetch_min                   // монотонні (AtomicInt)
a.get_mut() -> &mut V                                   // унікальний доступ
```

Для `AtomicU16` операції `swap`, `fetch_add`, `fetch_sub`, `fetch_and` та
`fetch_or` повертають попереднє 16-бітне значення. Додавання та віднімання
виконуються з циклічним перенесенням за модулем 65 536. Успішний `compare_exchange`
повертає попереднє значення в `Ok`. Невдале порівняння повертає спостережене
значення в `Err` і залишає лічильник без змін. Кожна операція звертається до адресованого лічильника.

Атомарні операції завантаження, запису, порівняння з обміном і читання-модифікації-запису
однаково працюють через межі викликів як на відкритих локальних скалярних регістрах, так і
на полях записів на рівнях 0 і 1, водночас коректно відхиляючи несумісні носії (заголовки
керованих об'єктів купи, невідповідність ширини скаляра, виведені з обігу адреси відкритих
регістрів, нецілочисельні операнди та записи через запозичення лише для читання) ще до
звернення до пам'яті.

### Бар'єр пам'яті {#memory-fence}

```verum
mount core.sync.fence;
mount core.intrinsics.{compiler_fence, MemoryOrder};

fence(MemoryOrdering.SeqCst);          // автономний апаратний бар'єр (mfence/lfence/sfence на x86_64;
                                       // варіанти dmb на aarch64)
compiler_fence(MemoryOrder.SeqCst);    // запобігає лише перевпорядкуванню компілятором (монтується з core.intrinsics)
```

`core.sync` реекспортує `fence(order: MemoryOrdering)` з `core.sync.atomic`, тоді як `compiler_fence(order: MemoryOrder)` не реекспортується в `core.sync` і має монтуватися явно з `core.intrinsics` (або `core.intrinsics.atomic`).

### Посібник з упорядкування {#ordering-guide}

| Упорядкування | Коли використовувати |
|---|---|
| `Relaxed` | лічильники, статистика — міжпотокове впорядкування не потрібне |
| `Acquire` | читання, яке має бачити попередні записи `Release` (бік читання блокування) |
| `Release` | запис, що публікує попередні записи (бік запису блокування) |
| `AcqRel`  | операція читання-модифікації-запису, що водночас захоплює та звільняє |
| `SeqCst`  | повний порядок між усіма операціями `SeqCst` (найсуворіше; використовуйте за сумнівів) |

### Володіння купою та атомарні вказівники {#heap-ownership-and-atomic-pointers}

`AtomicPtr.null()` створює порожню комірку адреси. `Heap.new(value)` створює
власника для виділеного значення.

```verum
let slot: AtomicPtr<Int> = AtomicPtr.null();
assert(slot.is_null());
let owner: Heap<Int> = Heap.new(42);
assert_eq(*owner, 42);
```

`AtomicPtr.compare_exchange` приймає очікувану адресу та адресу заміни,
обидві типу `&unsafe T`. Успішний обмін публікує
адресу. Викликач повинен підтримувати алокацію живою, доки не завершать роботу всі
читачі, та повернути кожну алокацію, видану через `Heap.into_raw()`, рівно один раз
за допомогою `unsafe { Heap.from_raw(raw) }` з її початковим типом елемента.

---

## `Mutex<T>` {#mutex}

```verum
Mutex.new(value: T) -> Mutex<T>

let r = m.lock();                        // -> LockResult<MutexGuard<T>>
let r = m.try_lock();                    // -> TryLockResult<MutexGuard<T>>

m.is_poisoned() -> Bool
m.poison()           // рекомендаційний — явний, не через паніку
m.clear_poison()
m.is_locked() -> Bool                    // за найкращим зусиллям

m.get_mut() -> LockResult<&mut T>        // унікальне позичання, без блокування
m.into_inner() -> LockResult<T>          // споживає
```

`MutexGuard<T>` реалізує `Deref<Target=T>` + `DerefMut`. Його контракт
полягає в тому, щоб утримувати блокування до знищення охоронця та звільняти його під час деструкції.

**Відоме обмеження:** цей контракт часу життя ще не є
надійним у жодному з бекендів. Інтерпретатор може повідомляти про розблокований
м'ютекс, поки його охоронець ще перебуває в області видимості; нативне очищення охоронця може
не звільнити блокування при виході з області видимості. Не покладайтеся на наведений нижче задуманий
шаблон виходу з області видимості як на верифіковану гарантію синхронізації.

```verum
{
    let mut g = match config.lock() {
        Result.Ok(guard) => guard,
        Result.Err(poison) => poison.into_inner(),
    };
    g.apply(update);
}   // запланована точка звільнення; див. обмеження часу життя вище
```

### Отруєння має рекомендаційний характер у Verum {#poisoning-is-advisory-in-verum}

На відміну від Rust, Verum НЕ виконує автоматичне отруєння при паніці під час знищення охоронця —
мова ще не надає предиката «зараз відбувається розкручування стека». Викликачі,
які виявляють неузгоджений стан під час утримання охоронця, ПОВИННІ явно викликати
`mutex.poison()` перед збудженням помилки. Див. `core/sync/mutex.vr` та [набір регресійних тестів](https://github.com/verum-lang/verum/tree/main/core-tests/sync/mutex/regression_test.vr).

---

## `RwLock<T>` {#rwlock}

```verum
RwLock.new(value)

rw.read()       -> LockResult<RwLockReadGuard<T>>
rw.write()      -> LockResult<RwLockWriteGuard<T>>
rw.try_read()   -> TryLockResult<RwLockReadGuard<T>>
rw.try_write()  -> TryLockResult<RwLockWriteGuard<T>>

rw.is_poisoned() / rw.poison() / rw.clear_poison()
rw.get_mut() / rw.into_inner()
```

Кілька читачів можуть утримувати блокування одночасно. Письменник потребує ексклюзивного доступу. Щойно читач бачить письменника в черзі, він чекає, поки зможе отримати охоронця, не затримуючи цього письменника. Останній читач пробуджує одного письменника, що очікує. Письменник звільняє блокування й подає сигнал обом чергам, щоб відповідні читачі могли продовжити роботу разом. Планування визначає, як довго чекає окремий письменник.

Успішне захоплення повертає охоронця. Отруєне захоплення повертає помилку, що містить охоронця. Використовуйте `into_inner()` на помилці отруєння, щоб оглянути або відновити захищене значення. `try_read()` та `try_write()` повертають `WouldBlock` у разі конкуренції. [Реалізація RwLock](https://github.com/verum-lang/verum/blob/main/core/sync/rwlock.vr)

---

## `Once` — одноразова ініціалізація {#once-one-time-initialisation}

`Once.call_once(f)` виконує один синхронний ініціалізатор. Викликач, що прибуває під час ініціалізації, чекає на її завершення. Викликач, який бачить завершений `Once`, повертається негайно. `state()` повідомляє `OnceState.New`, `InProgress`, `Done` або `Poisoned`, а `is_completed()` повідомляє, чи завершилася ініціалізація.

Якщо ініціалізатор панікує, викликач отримує паніку, а наступний `call_once` повідомляє, що комірка отруєна. `call_once_force` може захопити отруєну комірку й запустити відновлювальний ініціалізатор. `try_call_once` також приймає ініціалізатор, що повертає `Result`. Повернення `Err(e)` передає помилку назад викликачу й робить комірку доступною для нової спроби.

`OnceLock<T>` зберігає значення, створене ініціалізатором-переможцем (`is_initialized()` перевіряє наявність без запозичення). `get()` повертає `Maybe<&T>`. Використовуйте `get_or_init(f)`, щоб позичити збережене значення або спершу ініціалізувати його. Позичання має завершитися до того, як `take(&mut self)` перемістить значення назовні й знову зробить слот доступним.

```verum
mount core.sync.once.OnceLock;

fn read_limit() -> Int { 64 }

fn probe_limit() -> Int {
    let mut limit: OnceLock<Int> = OnceLock.new();
    {
        let value: &Int = limit.get_or_init(read_limit);
        if *value != 64 { return 0; }
    }
    match limit.take() {
        Maybe.Some(64) => 1,
        _ => 0,
    }
}
```

`set(value)` повертає `Ok(())`, коли встановлює значення. `try_get_or_set(value)` повертає `Ok(&T)` викликачу-переможцю. Обидва методи повертають передане викликачем значення в `Err(value)`, якщо слот уже ініціалізовано. `get_or_try_init(f)` залишає слот доступним, коли ініціалізатор повертає помилку. Після паніки ініціалізатора ексклюзивний виклик `take()` очищає отруєння.

На macOS конкуруючі виклики `set` та `try_get_or_set` можуть опублікувати ціле число, яке кожен потік потім читає через `get()`. Нативна компіляція все ще може відхиляти виклик через узагальнений ініціалізатор. Пересилання позиченого запису через обгортку також може зазнавати невдачі, коли викликач читає поле. [Покриття середовища виконання](./runtime.md#submodule-status-overview)

---

## `Semaphore` — підрахунок дозволів {#semaphore-counting-permits}

```verum
Semaphore.new(permits: Int)
Semaphore.binary()                       // псевдонім для new(1)

sem.acquire()                            // блокується через futex до появи доступних дозволів
sem.try_acquire() -> Bool                // неблокувальний
sem.acquire_many(n) / try_acquire_many(n) -> Bool

sem.release() / sem.release_many(n)
sem.acquire_guard() -> SemaphoreGuard    // RAII
sem.try_acquire_guard() -> Maybe<SemaphoreGuard>
sem.acquire_many_guard(n) -> SemaphoreGuard

sem.available_permits() -> Int           // обмежено знизу нулем
sem.max_permits() -> Int
sem.add_permits(n)                       // збільшує місткість І доступність
sem.forget_permit()                      // зменшує місткість назавжди
```

`SemaphoreGuard` звільняє утримувані дозволи під час знищення (викличте `guard.forget()`, щоб спожити охоронця без повернення дозволів).

### Обґрунтування упорядкування для уникнення пропущених пробуджень {#missed-wakeup-ordering-rationale}

`acquire()` / `acquire_many()` використовують упорядкування `Release` для
`waiters.fetch_add`, щоб реєстрація очікувача синхронізувалася-з (`synchronises-with`)
завантаженням `Acquire` у `release()` / `release_many()` / `add_permits()`. За
`Relaxed` конкурентний потік, що звільняє ресурс, міг би прочитати `waiters == 0` до того, як
інкремент очікувача стане видимим, і пропустити `futex_wake`. Див.
`core/sync/semaphore.vr`.

---

## `Condvar` — умовна змінна {#condvar-condition-variable}

```verum
Condvar.new()
cv.wait(mutex_guard) -> LockResult<MutexGuard<T>>
cv.wait_timeout(guard, timeout_ns) -> LockResult<(MutexGuard<T>, Bool)>
cv.wait_while(guard, predicate) -> LockResult<MutexGuard<T>>

cv.notify_one()                          // безумовний — без перевірки `if waiters > 0`
cv.notify_all()
cv.waiter_count() -> Int
```

Потік, що очікує, робить знімок 32-бітної послідовності, утримуючи м'ютекс, звільняє охоронця та паркується, якщо послідовність усе ще збігається. Кожне сповіщення збільшує послідовність перед пробудженням очікувачів. Це також охоплює випадок виробника, який звільняє м'ютекс предиката перед сповіщенням. `wait_while` перевіряє предикат під повторно захопленим м'ютексом після кожного пробудження.

`wait_timeout` повертає `LockResult<(MutexGuard<T>, Bool)>`: повторно захопленого охоронця безпосередньо в парі з булевим прапорцем тайм-ауту (`true` при перевищенні часу очікування, `false` при сповіщенні або хибному пробудженні). Недодатна тривалість запитує негайне повторне захоплення. Отруєний м'ютекс повертає `PoisonError<(MutexGuard<T>, Bool)>`, що містить як охоронця, так і прапорець тайм-ауту. `core.sync.condvar` також експортує `WaitTimeoutResult` (`WaitTimeoutResult.new(timed_out)`, `.timed_out() -> Bool`) і `CondvarNotifyGuard` (охоронець RAII, що викликає `notify_one()` або `notify_all()` під час знищення).

Інтерпретатор порівнює послідовність і реєструє очікувача під одним блокуванням черги. Пробудження порожньої адреси повертає нуль. Широкомовне пробудження досягає лише потоків, зареєстрованих за цією адресою. Зворотний виклик `ThreadBuilder.spawn`, що викликає `Mutex.lock` або `Condvar.notify_one`, може бути відхилений, оскільки компілятору бракує доказів синхронної властивості для імпортованого методу. Нативне блокування також залежить від очищення охоронця та цільової реалізації futex (вибір `__ulock_wait`/`__ulock_wake` для Darwin на macOS і прямого `SYS_futex` на Linux через перевірки target-triple). [Реалізація паркування в інтерпретаторі](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/interpreter/dispatch_table/handlers/ffi_extended.rs) · [Нативна реалізація futex](https://github.com/verum-lang/verum/blob/main/crates/verum_codegen/src/llvm/platform_ir.rs)

```verum
// `producer_consumer_pair<T>(initial: T) -> (Mutex<T>, Condvar)` приймає
// будь-що, що потрібно захистити. У бібліотеці немає голого `Queue` —
// двобічною чергою є `Deque`.
let (mu, cv) = producer_consumer_pair(Deque.new());
// Виробник
{
    let mut q = match mu.lock() {
        Result.Ok(guard) => guard,
        Result.Err(poison) => poison.into_inner(),
    };
    q.push_back(msg);
    cv.notify_one();
}
// Споживач
{
    let mut q = match mu.lock() {
        Result.Ok(guard) => guard,
        Result.Err(poison) => poison.into_inner(),
    };
    q = cv.wait_while(q, |q| q.is_empty()).unwrap();
    let msg = q.pop_front().unwrap();          // FIFO: з початку, не з кінця
}
```

---

## `Barrier` — рандеву для N потоків {#barrier-n-thread-rendezvous}

```verum
Barrier.new(n: Int)
barrier.wait() -> BarrierWaitResult       // is_leader: рівно один на синхронізацію
barrier.num_threads() -> Int
barrier.waiting_count() -> Int            // приблизно
barrier.generation() -> Int               // збільшується на кожному проході
```

`Barrier` є багаторазовим — `generation` збільшується щоразу, коли всі N потоків
прибули, і бар'єр скидається, щоб прийняти наступну партію.

### `Phaser` — багаторазовий розширюваний бар'єр із завершенням {#phaser-reusable-growable-terminable-barrier}

```verum
Phaser.new(initial_parties: Int)
phaser.register() -> Int                  // повертає поточну фазу
phaser.arrive_and_await() -> Int          // повертає фазу, що щойно завершилася
phaser.arrive_and_deregister() -> Int

phaser.get_phase() / get_registered_parties() / get_arrived_parties()
phaser.is_terminated() -> Bool
phaser.terminate()
```

**Упаковане кодування стану** (див. `core/sync/barrier.vr`):

```
Біти 0-15:  parties (≤ 0xFFFF)
Біти 16-31: arrived (≤ 0xFFFF)
Біти 32-61: phase (30 бітів = ~1,07 мільярда фаз)
Біт  62:    terminated
Біт  63:    НЕ ВИКОРИСТОВУЄТЬСЯ (знаковий біт — історично містив terminated, що
            тихо спотворювало декодування фази через арифметичний зсув
            праворуч; тепер прапорець розміщено в біті 62)
```

Просування фази за конкурентних викликів `register` / `arrive_and_await` використовує цикл CAS,
який ПОВИНЕН зберігати `TERMINATED_BIT` — його втрата тихо скасовує
завершення фазера під час наступного прибуття. Той самий клас втрати даних, що й у
виправленні `arrive_and_deregister`; обидва зафіксовані в
[core-tests/sync/barrier/regression_test.vr](https://github.com/verum-lang/verum/tree/main/core-tests/sync/barrier/regression_test.vr).

### `CountDownLatch` — одноразовий бар'єр зворотного відліку {#countdownlatch-single-use-count-down-barrier}

```verum
let latch = CountDownLatch.new(N);
for _ in 0..N {
    spawn { do_work(); latch.count_down(); };
}
latch.wait_for_zero();
latch.wait_for_zero_timeout(timeout_ns) -> Bool
latch.get_count() -> Int                  // реалізує Debug
```

`wait_for_zero_timeout` виконує цикл за предикатом під м'ютексом,
щоітерації переобчислюючи `remaining_ns` відносно абсолютного монотонного дедлайну.
Хибні пробудження мають повторно перевіряти предикат, а не повідомляти про
тайм-аут. Див. `CountDownLatch.wait_for_zero_timeout` у `core/sync/barrier.vr`.

---

## `WaitGroup` — бар'єр завершення задач у стилі Go {#waitgroup-go-style-task-completion-barrier}

```verum
let wg = WaitGroup.new();
for item in items {
    wg.add(1);
    spawn { work(item); wg.done(); };
}
wg.wait();                                // блокується, доки лічильник == 0
wg.try_wait() -> Bool                     // неблокувальний
wg.destroy();                             // явне звільнення слота таблиці дескрипторів
```

### Таблиця дескрипторів інтерпретатора Рівня 0 {#tier-0-interpreter-handle-table}

Інтерпретатор (`crates/verum_vbc/src/interpreter/waitgroup.rs`) надає
потокобезпечну таблицю дескрипторів для `WaitGroup` (`__waitgroup_new_raw`,
`__waitgroup_add_raw`, `__waitgroup_done_raw`, `__waitgroup_wait_raw`,
`__waitgroup_try_wait_raw`, `__waitgroup_destroy_raw`). Таблиця дескрипторів
виділяє свіжі монотонно зростаючі дескриптори для кожного `new()`, відстежує
лічильник кожної групи під `Mutex` та обмежує `done()` на вже вичерпаному
лічильнику замість переповнення вниз.

### Диспетчеризація методів на однопольному `WaitGroup` {#single-field-record-add-intercept-removed}

Навіть за розпакування записів із одним полем `WaitGroup.add(delta)`
диспетчеризується через власне тіло методу `WaitGroup` і `__waitgroup_add_raw`,
тоді як `Add.add` для `Duration` диспетчеризується окремо через своє тіло зі
стандартної бібліотеки та `time_duration_add`.

---

## `Send` та `Sync` {#send-and-sync}

Маркерні протоколи, імпортовані з `core.base.protocols` і реекспортовані в
`core.sync`. `core/sync/mod.vr` надає реалізації для примітивів,
`Text`, `Heap<T>`, `Shared<T>`, `List<T>`, `Map<K, V>`, `Set<T>`,
`Mutex<T>`, `Maybe<T>`, `Result<T, E>`, `AtomicInt` і `AtomicBool`
за відповідних обмежень `T: Send` / `T: Send + Sync`.
Асинхронні канали передавання повідомлень містяться в
[`core.async.channel`](/uk/docs/stdlib/async#channels) (`Sender<T>` і
`Receiver<T>`), а не в `core.sync`.

```verum
type Send is protocol {};      // значення можна передавати між потоками
type Sync is protocol {};      // &T можна спільно використовувати між потоками
```

### Таблиця автоматичного виведення {#auto-derivation-table}

| Тип | `Send` коли | `Sync` коли |
|---|---|---|
| примітиви (`Int` / `Float` / `Bool` / `Byte` / `Char` / `Text`) | завжди | завжди |
| `Heap<T>` | `T: Send` | `T: Send + Sync` |
| `Shared<T>` | `T: Send + Sync` | `T: Send + Sync` |
| `List<T>` | `T: Send` | `T: Send + Sync` |
| `Set<T>` | `T: Hash + Eq + Send` | `T: Hash + Eq + Send + Sync` |
| `Map<K, V>` | `K: Hash + Eq + Send, V: Send` | `K: Hash + Eq + Send + Sync, V: Send + Sync` |
| `Mutex<T>` | `T: Send` | `T: Send` (блокування гарантує взаємне виключення) |
| `Maybe<T>` / `Result<T, E>` | усі члени `Send` | усі члени `Send + Sync` |
| `AtomicInt` / `AtomicBool` | завжди | завжди |

### Відмова від автоматичного виведення {#opting-out}

```verum
// Виключення Sync в узагальнених обмеженнях або умовних реалізаціях протоколів:
fn requires_not_sync<T: !Sync>(x: T) { ... }
implement<T> MyProtocol for T where T: Send + !Sync { ... }
```

---

## Прелюдія {#prelude}

```verum
public module prelude {
    public mount super.Mutex;
    public mount super.MutexGuard;
    public mount super.RwLock;
    public mount super.AtomicInt;
    public mount super.AtomicBool;
    public mount super.Send;
    public mount super.Sync;
}
```

Імпортуйте куровану прелюдію, повний парасольковий модуль `core.sync` або конкретні типи з підмодулів:

```verum
mount core.sync.prelude.*;                              // основні типи синхронізації та маркери Send/Sync
mount core.sync.*;                                      // реекспорти парасолькового модуля
mount core.sync.once.OnceLock;                          // лише з підмодуля (немає в парасольці core.sync)
mount core.sync.atomic.{SpinLock, FutexLock};           // низькорівневі блокування лише з підмодуля
mount core.sync.mutex.{LockResult, TryLockResult, PoisonError, TryLockError};
```

---

## Перехресні посилання {#cross-references}

- **[base → Cell/RefCell](/uk/docs/stdlib/base)** — непотокобезпечні еквіваленти (мутація без блокування).
- **[async](/uk/docs/stdlib/async)** — виконавець, що забезпечує роботу асинхронно-обізнаних блокувань.
- **[intrinsics](/uk/docs/stdlib/intrinsics)** — `atomic_load_*`, `atomic_store_*`, `atomic_cas_*`, `atomic_fetch_*`, `fence`, `futex_wait`, `futex_wake`, `spinlock_*`.
- **[runtime](/uk/docs/stdlib/runtime)** — початкове завантаження глобального контексту середовища виконання (використовує `Once`).
