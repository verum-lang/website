---
sidebar_position: 2
title: sync
description: "Атомарные операции, Mutex, RwLock, Once, Semaphore, Condvar, Barrier, WaitGroup — примитивы синхронизации потоков."
status: partial
status_detail: "API синхронизации имеют частичное покрытие в бэкендах. Время жизни стража мьютекса остаётся неполным в обоих бэкендах исполнения. Нативный OnceLock поддерживает публикацию и чтение целого числа из конкурирующих потоков на macOS. Вызовы обобщённых инициализаторов и некоторые обёртки, перенаправляющие заимствованную запись, имеют ограниченную нативную поддержку."
status_defects:
  - area: "MutexGuard"
    summary: "Интерпретатор может сообщать об освобождении блокировки, пока её страж всё ещё находится в области видимости. Нативная очистка при выходе из области видимости также неполна."
  - area: "Condvar"
    summary: "Обработчик ThreadBuilder, вызывающий lock или notify_one, может быть отклонён на этапе проверки типов. Нативная очистка стража и платформенно-зависимая поддержка futex ограничивают блокирующее ожидание."
  - area: "OnceLock"
    summary: "Нативная компиляция может отклонять вызовы через обобщённый инициализатор. Обёртка, перенаправляющая ссылку на сохранённую запись, может завершиться сбоем, когда вызывающий код читает поле."
locale: "ru"
canonicalId: "stdlib/sync"
canonicalSha256: "d4cc667ae03d24dd"
slug: "/ru/docs/stdlib/sync"
---

# `core.sync` — Примитивы синхронизации {#core-sync-synchronisation-primitives}

Атомарные операции, типы блокировок, условные переменные, барьеры
и маркерные протоколы `Send`/`Sync`.

### Многослойность колец и пути импорта {#ring-layering-and-mount-paths}

`core.sync` охватывает два кольца стандартной библиотеки, поскольку атомарные примитивы находятся на границе оборудования и системных вызовов, а контейнеры блокировок — на уровне данных:

| Уровень | Модуль | Кольцо | Реэкспортируется из `core.sync`? |
|---|---|---|---|
| **Атомарные операции и низкоуровневые блокировки** | `core.sync.atomic` | **Кольцо 1 (`platform`, связный)** | `AtomicInt`, `AtomicU8`..`AtomicU64`, `AtomicBool`, `AtomicPtr`, `MemoryOrdering`, `AtomicOrdering`, `fence` реэкспортируются; `SpinLock` и `FutexLock` импортируйте явно из `core.sync.atomic`. |
| **Высокоуровневые примитивы** | `core.sync` (`mutex`, `rwlock`, `once`, `semaphore`, `condvar`, `barrier`, `waitgroup`) | **Кольцо 2 (`data`)** | Основные типы реэкспортируются из `core.sync`; `OnceLock` импортируйте явно из `core.sync.once`, а `LockResult`, `TryLockResult`, `PoisonError`, `TryLockError` — из `core.sync.mutex`. |

| Файл | Кольцо | Содержимое |
|---|---|---|
| `atomic.vr` | Кольцо 1 | `AtomicInt`, `AtomicU8`..`AtomicU64`, `AtomicBool`, `AtomicPtr<T>`, `MemoryOrdering` (`Relaxed`/`Acquire`/`Release`/`AcqRel`/`SeqCst`), псевдоним `AtomicOrdering`, `fence(order)`, `SpinLock`, `FutexLock` |
| `mutex.vr` | Кольцо 2 | `Mutex<T>`, `MutexGuard<T>`, `LockResult<T>`, `TryLockResult<T>`, `PoisonError<T>`, `TryLockError<T>` |
| `rwlock.vr` | Кольцо 2 | `RwLock<T>`, `RwLockReadGuard<T>`, `RwLockWriteGuard<T>` |
| `once.vr` | Кольцо 2 | `Once`, `OnceState` (`New`/`InProgress`/`Done`/`Poisoned`), `OnceLock<T>` |
| `semaphore.vr` | Кольцо 2 | `Semaphore`, `SemaphoreGuard` |
| `condvar.vr` | Кольцо 2 | `Condvar`, `CondvarNotifyGuard`, `WaitTimeoutResult`, `producer_consumer_pair<T>` |
| `barrier.vr` | Кольцо 2 | `Barrier`, `BarrierWaitResult`, `Phaser`, `CountDownLatch` |
| `waitgroup.vr` | Кольцо 2 | `WaitGroup` |
| `mod.vr` | Кольцо 2 | Реэкспорты верхнего уровня + реализации маркерных протоколов `Send`/`Sync` + `prelude` |

Все блокировки в этом модуле **построены на futex**: при конкуренции поток
(или задача в асинхронной среде выполнения) паркуется, а не выполняет активное ожидание.

## Быстрый старт {#quick-start}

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

### Выбор примитива синхронизации {#choosing-a-primitive}

| Задача | Примитив | Примечания |
|---|---|---|
| Одиночный неблокирующий счётчик, флаг или указатель | `AtomicInt` / `AtomicU*` / `AtomicBool` / `AtomicPtr<T>` | Минимальные накладные расходы; задавайте явный `MemoryOrdering`. |
| Взаимное исключение для разделяемого изменяемого состояния | `Mutex<T>` | Эксклюзивный доступ; рекомендательное отравление (`mutex.poison()`). |
| Разделяемое состояние с преобладанием чтений и редкими записями | `RwLock<T>` | Конкурентные читатели, эксклюзивная запись с приоритетом писателей. |
| Однократная ленивая инициализация | `Once` / `OnceLock<T>` | Запускает инициализатор один раз; `OnceLock<T>` сохраняет результат. |
| Ограниченное число разрешений на параллелизм | `Semaphore` / `SemaphoreGuard` | Счётчик разрешений; `Semaphore.binary()` эквивалентен `new(1)`. |
| Ожидание выполнения предиката | `Condvar` + `Mutex<T>` | Повторно проверяйте предикат в цикле через `wait_while`. |
| Рандеву фиксированного числа N потоков / фазы | `Barrier` / `Phaser` / `CountDownLatch` | Ровно один `is_leader()` на поколение `Barrier`. |
| Ожидание завершения динамической группы задач | `WaitGroup` | `add(n)` до запуска, `done()` в каждом воркере, `wait()` для ожидания. |
| Неблокирующие асинхронные задачи на исполнителе | [`core.async`](/ru/docs/stdlib/async) | Предпочитайте асинхронные каналы, `AsyncSemaphore` и `Nursery` вместо блокировки потоков ОС. |

## Статус модулей {#module-status}

Каждый модуль `core.sync.*` имеет явный статус соответствия — по тому же
контракту, что и [`core.base`](./base.md#module-status),
[`core.collections`](./collections.md#module-status) и
[`core.time`](./time.md#module-status). Строка статуса представляет собой
таблицу истинности по публичному API модуля, проверяемому в `core-tests/sync/<module>/`
для интерпретатора (Уровень 0) и нативного AOT (Уровень 1). Читайте покрытие
в каждой строке вместе с ограничениями бэкендов ниже; результат интерпретатора
не гарантирует паритета с нативным исполнением. Названия статусов следуют
[общему соглашению](./status-convention.md#status-keywords).

| Модуль | Статус | Набор тестов соответствия |
|---|---|---|
| `atomic.vr`    | **stable** | [core-tests/sync/atomic](https://github.com/verum-lang/verum/tree/main/core-tests/sync/atomic) — непересекаемость вариантов `MemoryOrdering`, инъективность канонических токенов `name()` и законы `Eq`; однопоточные циклы load/store/fetch_add для `AtomicInt`/`AtomicBool`. Конкурентные атомарные операции в реальном времени покрыты в наборе тестов соответствия уровня языка. |
| `mutex.vr` | **partial** | [core-tests/sync/mutex](https://github.com/verum-lang/verum/tree/main/core-tests/sync/mutex) — проверки создания и состояния отравления не подтверждают время жизни стража. См. ограничения бэкендов ниже. |
| `rwlock.vr` | **partial** | [core-tests/sync/rwlock](https://github.com/verum-lang/verum/tree/main/core-tests/sync/rwlock) — исходный код определяет приоритет писателей, восстановление после отравления и раздельные очереди ожидания; конкурентная передача стражей всё ещё требует сквозной проверки во время выполнения. |
| `semaphore.vr` | **stable** | [core-tests/sync/semaphore](https://github.com/verum-lang/verum/tree/main/core-tests/sync/semaphore) — последовательные циклы `try_acquire`/`release`/`try_acquire_many`/`release_many`, обновления ёмкости и доступности через `add_permits`, `forget_permit` и эквивалентность `binary()` вызову `new(1)`. Конкурентная работа в реальном времени покрыта в спецификациях L2. |
| `condvar.vr` | **partial** | [core-tests/sync/condvar](https://github.com/verum-lang/verum/tree/main/core-tests/sync/condvar) — публичный API поддерживает ожидание по предикату, таймауты и восстановление стража. Блокирующая доставка уведомлений имеет ограничения в интерпретаторе и нативном бэкенде, описанные ниже. [Условная переменная](#condvar-condition-variable) |
| `barrier.vr`   | **stable** | [core-tests/sync/barrier](https://github.com/verum-lang/verum/tree/main/core-tests/sync/barrier) — проходят `Barrier.new`, аксессоры, `BarrierWaitResult`, `Default`, `Phaser.new`, атомарные аксессоры и быстрый путь нулевого счётчика `CountDownLatch.new`; пути ожидания, зависящие от futex, покрыты на уровне L2. |
| `waitgroup.vr` | **partial** | [core-tests/sync/waitgroup](https://github.com/verum-lang/verum/tree/main/core-tests/sync/waitgroup) — опирается на таблицу дескрипторов интерпретатора Уровня 0 в `crates/verum_vbc/src/interpreter/waitgroup.rs`; конкурентное покрытие `wait()`/`done()` в реальном времени находится на уровне L2. |
| `once.vr`      | **stable** | [core-tests/sync/once](https://github.com/verum-lang/verum/tree/main/core-tests/sync/once) — непересекаемость вариантов `OnceState`, канонические токены `name()` (`New` / `InProgress` / `Done` / `Poisoned`) и законы `Eq`. Многопоточное покрытие `Once.call_once` / `call_once_force` находится на уровне L2. |
| `mod.vr`       | **stable** | [core-tests/sync/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sync/mod) — разрешение реэкспортов верхнего уровня, эквивалентность прямого импорта подмодулей и разрешение курируемой прелюдии (`Mutex`, `MutexGuard`, `RwLock`, `AtomicInt`, `AtomicBool`, `Send`, `Sync`). |

Таблица статусов выше фиксирует текущее соответствие среды выполнения независимо от объявления `@arch_module(..., lifecycle: Lifecycle.Definition)` в исходном файле. Оценивая возможности бэкенда на сегодня, опирайтесь на эту таблицу и связанные наборы тестов соответствия.

---

## Атомарные операции {#atomics}

```verum
type MemoryOrdering is Relaxed | Acquire | Release | AcqRel | SeqCst;
type AtomicOrdering is MemoryOrdering;   // псевдоним для атомарных контекстов
```

`MemoryOrdering` реализует `name() -> Text` + `Display` + `Debug` + `PartialEq` + `Eq`
— удобно для проверок конечных автоматов:

```verum
assert_eq(o, MemoryOrdering.Acquire);
assert_eq(o.name(), "Acquire");
```

### Атомарные целочисленные типы {#atomic-integer-types}

`AtomicInt`, `AtomicU8`, `AtomicU16`, `AtomicU32`, `AtomicU64` и
`AtomicBool` предоставляют операции над скалярными значениями (все они
реализуют `Default` и `Debug`; `AtomicPtr`, `SpinLock` и `FutexLock` также
реализуют `Default`). `AtomicBool` предоставляет `new`, `load`, `store`,
`swap`, `compare_exchange`, `compare_exchange_weak` и `get_mut` (без методов
`fetch_*`); `AtomicInt` дополнительно предоставляет `increment(order)` и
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
a.fetch_and(mask, order)  / fetch_or  / fetch_xor       // побитовые (fetch_xor только для AtomicU8)
a.fetch_max(value, order) / fetch_min                   // монотонные (AtomicInt)
a.get_mut() -> &mut V                                   // эксклюзивный доступ
```

Для `AtomicU16` операции `swap`, `fetch_add`, `fetch_sub`, `fetch_and` и
`fetch_or` возвращают предыдущее 16-битное значение. Сложение и вычитание выполняются
с переполнением по модулю 65 536. Успешный `compare_exchange` возвращает предыдущее
значение в `Ok`. Неудачное сравнение возвращает наблюдаемое значение в `Err` и оставляет
счётчик неизменным. Каждая операция обращается к адресуемому счётчику.

Атомарные операции загрузки, записи, сравнения с обменом и чтения-модификации-записи
единообразно работают через границы вызовов как для экспонируемых локальных скалярных
регистров, так и для полей записей на уровнях 0 и 1, при этом корректно отклоняя
несовместимые носители (заголовки управляемых объектов кучи, несовпадение ширины скаляра,
выведенные из эксплуатации адреса экспонированных регистров, нецелочисленные операнды и
записи через заимствования только для чтения) до обращения к памяти.

### Барьеры памяти {#memory-fence}

```verum
mount core.sync.fence;
mount core.intrinsics.{compiler_fence, MemoryOrder};

fence(MemoryOrdering.SeqCst);          // отдельный аппаратный барьер (mfence/lfence/sfence на x86_64;
                                       // варианты dmb на aarch64)
compiler_fence(MemoryOrder.SeqCst);    // предотвращает только переупорядочивание компилятором (импортируется из core.intrinsics)
```

`core.sync` реэкспортирует `fence(order: MemoryOrdering)` из `core.sync.atomic`, тогда как `compiler_fence(order: MemoryOrder)` не реэкспортируется в `core.sync` и должен импортироваться явно из `core.intrinsics` (или `core.intrinsics.atomic`).

### Руководство по упорядочиванию памяти {#ordering-guide}

| Упорядочивание | Когда использовать |
|---|---|
| `Relaxed` | счётчики, статистика — межпоточное упорядочивание не требуется |
| `Acquire` | загрузка, которая должна видеть предшествующие записи `Release` (сторона чтения при блокировке) |
| `Release` | сохранение, публикующее предшествующие записи (сторона записи при блокировке) |
| `AcqRel`  | операция чтения-модификации-записи, которая одновременно выполняет захват и освобождение |
| `SeqCst`  | полный порядок для всех операций `SeqCst` (самый строгий; используйте при сомнениях) |

### Владение в куче и атомарные указатели {#heap-ownership-and-atomic-pointers}

`AtomicPtr.null()` создаёт пустой слот адреса. `Heap.new(value)` создаёт
владельца для выделенного в куче значения.

```verum
let slot: AtomicPtr<Int> = AtomicPtr.null();
assert(slot.is_null());
let owner: Heap<Int> = Heap.new(42);
assert_eq(*owner, 42);
```

`AtomicPtr.compare_exchange` принимает ожидаемый адрес и адрес
замены, оба типа `&unsafe T`. Успешный обмен публикует адрес.
Вызывающий код должен сохранять время жизни выделенной памяти, пока все читатели
не завершат работу, и освобождать каждое выделение, полученное через `Heap.into_raw()`,
ровно один раз с помощью `unsafe { Heap.from_raw(raw) }` с исходным типом элемента.

---

## `Mutex<T>` {#mutex}

```verum
Mutex.new(value: T) -> Mutex<T>

let r = m.lock();                        // -> LockResult<MutexGuard<T>>
let r = m.try_lock();                    // -> TryLockResult<MutexGuard<T>>

m.is_poisoned() -> Bool
m.poison()           // рекомендательно — явно, не вызывается паникой
m.clear_poison()
m.is_locked() -> Bool                    // приблизительно (best-effort)

m.get_mut() -> LockResult<&mut T>        // уникальное заимствование, без блокировки
m.into_inner() -> LockResult<T>          // поглощает мьютекс
```

`MutexGuard<T>` реализует `Deref<Target=T>` + `DerefMut`. Его контракт
заключается в удержании блокировки до тех пор, пока страж не будет уничтожен, и освобождении её при разрушении.

**Известное ограничение:** этот контракт времени жизни пока
ненадёжен в обоих бэкендах. Интерпретатор может сообщать о разблокированном
мьютексе, пока его страж всё ещё находится в области видимости; нативная очистка стража может
не освобождать блокировку при выходе из области видимости. Не полагайтесь на следующий предполагаемый
шаблон выхода из области видимости как на верифицированную гарантию синхронизации.

```verum
{
    let mut g = match config.lock() {
        Result.Ok(guard) => guard,
        Result.Err(poison) => poison.into_inner(),
    };
    g.apply(update);
}   // предполагаемая точка освобождения; см. ограничение времени жизни выше
```

### Отравление в Verum носит рекомендательный характер {#poisoning-is-advisory-in-verum}

В отличие от Rust, Verum НЕ отравляет мьютекс автоматически при панике во время уничтожения стража —
язык пока не предоставляет предикат «в процессе раскрутки стека». Вызывающий код,
обнаруживший несогласованное состояние при удержании стража, ДОЛЖЕН явно вызвать
`mutex.poison()` перед возбуждением паники. См. `core/sync/mutex.vr` и [набор регрессионных тестов](https://github.com/verum-lang/verum/tree/main/core-tests/sync/mutex/regression_test.vr).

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

Множество читателей могут удерживать блокировку одновременно. Писателю требуется эксклюзивный доступ. Как только читатель обнаруживает писателя в очереди, он ждёт, пока не сможет получить страж без задержки этого писателя. Последний читатель пробуждает одного ожидающего писателя. Писатель освобождает блокировку и сигнализирует обеим очередям, чтобы допущенные читатели могли продолжить работу вместе. Планировщик определяет, как долго ждёт отдельный писатель.

Успешный захват возвращает страж. Захват отравленной блокировки возвращает ошибку, содержащую страж. Используйте `into_inner()` у ошибки отравления для проверки или восстановления защищённого значения. `try_read()` и `try_write()` возвращают `WouldBlock` при конкуренции. [Реализация RwLock](https://github.com/verum-lang/verum/blob/main/core/sync/rwlock.vr)

---

## `Once` — однократная инициализация {#once-one-time-initialisation}

`Once.call_once(f)` запускает один синхронный инициализатор. Вызывающий код, пришедший во время инициализации, ожидает её завершения. Вызывающий код, видящий завершённую `Once`, возвращается немедленно. `state()` возвращает `OnceState.New`, `InProgress`, `Done` или `Poisoned`, а `is_completed()` сообщает, завершилась ли инициализация.

Если инициализатор паникует, вызывающий код получает панику, а последующий `call_once` сообщает, что ячейка отравлена. `call_once_force` может захватить отравленную ячейку и выполнить восстановительный инициализатор. `try_call_once` также принимает инициализатор, возвращающий `Result`. Возврат `Err(e)` передаёт ошибку обратно вызывающему коду и делает ячейку доступной для следующей попытки.

`OnceLock<T>` хранит значение, созданное победившим инициализатором (`is_initialized()` проверяет наличие значения без заимствования). `get()` возвращает `Maybe<&T>`. Используйте `get_or_init(f)`, чтобы заимствовать сохранённое значение или сначала инициализировать его. Заимствование должно завершиться до того, как `take(&mut self)` извлечёт значение и снова сделает слот доступным.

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

`set(value)` возвращает `Ok(())` при успешной установке значения. `try_get_or_set(value)` возвращает `Ok(&T)` победившему вызывающему коду. Оба метода возвращают переданное значение в `Err(value)`, если слот уже инициализирован. `get_or_try_init(f)` оставляет слот доступным, когда инициализатор возвращает ошибку. После паники инициализатора эксклюзивный вызов `take()` снимает отравление.

На macOS конкурирующие вызовы `set` и `try_get_or_set` могут опубликовать целое число, которое каждый поток затем читает через `get()`. Нативная компиляция всё ещё может отклонять вызов через обобщённый инициализатор. Перенаправление заимствованной записи через обёртку также может завершиться сбоем, когда вызывающий код читает поле. [Покрытие среды выполнения](./runtime.md#submodule-status-overview)

---

## `Semaphore` — подсчёт разрешений {#semaphore-counting-permits}

```verum
Semaphore.new(permits: Int)
Semaphore.binary()                       // псевдоним для new(1)

sem.acquire()                            // блокирует через futex до освобождения
sem.try_acquire() -> Bool                // неблокирующий
sem.acquire_many(n) / try_acquire_many(n) -> Bool

sem.release() / sem.release_many(n)
sem.acquire_guard() -> SemaphoreGuard    // RAII
sem.try_acquire_guard() -> Maybe<SemaphoreGuard>
sem.acquire_many_guard(n) -> SemaphoreGuard

sem.available_permits() -> Int           // ограничено снизу нулём
sem.max_permits() -> Int
sem.add_permits(n)                       // увеличивает ёмкость И доступность
sem.forget_permit()                      // навсегда уменьшает ёмкость
```

`SemaphoreGuard` освобождает удерживаемые разрешения при уничтожении (вызовите `guard.forget()`, чтобы поглотить страж без возврата разрешений).

### Обоснование упорядочивания против потерянных пробуждений {#missed-wakeup-ordering-rationale}

`acquire()` / `acquire_many()` используют упорядочивание `Release` для
`waiters.fetch_add`, чтобы регистрация ожидающего синхронизировалась с
загрузкой `Acquire` в `release()` / `release_many()` / `add_permits()`. При
`Relaxed` конкурирующий освобождающий поток мог бы прочитать `waiters == 0` до того, как
инкремент ожидающего станет видимым, и пропустить `futex_wake`. См.
`core/sync/semaphore.vr`.

---

## `Condvar` — условная переменная {#condvar-condition-variable}

```verum
Condvar.new()
cv.wait(mutex_guard) -> LockResult<MutexGuard<T>>
cv.wait_timeout(guard, timeout_ns) -> LockResult<(MutexGuard<T>, Bool)>
cv.wait_while(guard, predicate) -> LockResult<MutexGuard<T>>

cv.notify_one()                          // безусловный — без проверки `if waiters > 0`
cv.notify_all()
cv.waiter_count() -> Int
```

Ожидающий поток фиксирует снимок 32-битного порядкового номера, удерживая мьютекс, освобождает страж и паркуется, если порядковый номер всё ещё совпадает. Каждое уведомление увеличивает порядковый номер перед пробуждением ожидающих потоков. Это также охватывает случай производителя, который освобождает мьютекс предиката перед отправкой уведомления. `wait_while` проверяет предикат под повторно захваченным мьютексом после каждого пробуждения.

`wait_timeout` возвращает `LockResult<(MutexGuard<T>, Bool)>`: повторно захваченный страж в паре с логическим флагом таймаута (`true` при истечении времени ожидания, `false` при уведомлении или ложном пробуждении). Неположительная длительность запрашивает немедленный повторный захват. Отравленный мьютекс возвращает `PoisonError<(MutexGuard<T>, Bool)>`, содержащую и страж, и флаг таймаута. `core.sync.condvar` также экспортирует `WaitTimeoutResult` (`WaitTimeoutResult.new(timed_out)`, `.timed_out() -> Bool`) и `CondvarNotifyGuard` (RAII-страж, который вызывает `notify_one()` или `notify_all()` при уничтожении).

Интерпретатор сравнивает порядковый номер и регистрирует ожидающий поток под одной блокировкой очереди. Пробуждение по пустому адресу возвращает ноль. Широковещательное уведомление достигает только потоков, зарегистрированных по этому адресу. Обработчик `ThreadBuilder.spawn`, вызывающий `Mutex.lock` или `Condvar.notify_one`, может быть отклонён, поскольку компилятору не хватает подтверждения синхронного свойства для импортированного метода. Нативная блокировка также зависит от очистки стража и реализации futex на целевой платформе (выбирая операции Darwin `__ulock_wait`/`__ulock_wake` на macOS и прямой `SYS_futex` на Linux через проверки target-triple `target_is_darwin` / `target_is_linux`). [Реализация парковки в интерпретаторе](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/interpreter/dispatch_table/handlers/ffi_extended.rs) · [Нативная реализация futex](https://github.com/verum-lang/verum/blob/main/crates/verum_codegen/src/llvm/platform_ir.rs)

```verum
// `producer_consumer_pair<T>(initial: T) -> (Mutex<T>, Condvar)` принимает
// любое значение под защиту. В библиотеке нет отдельного `Queue` —
// используется двусторонняя очередь `Deque`.
let (mu, cv) = producer_consumer_pair(Deque.new());
// Производитель
{
    let mut q = match mu.lock() {
        Result.Ok(guard) => guard,
        Result.Err(poison) => poison.into_inner(),
    };
    q.push_back(msg);
    cv.notify_one();
}
// Потребитель
{
    let mut q = match mu.lock() {
        Result.Ok(guard) => guard,
        Result.Err(poison) => poison.into_inner(),
    };
    q = cv.wait_while(q, |q| q.is_empty()).unwrap();
    let msg = q.pop_front().unwrap();          // FIFO: спереди, а не сзади
}
```

---

## `Barrier` — рандеву N потоков {#barrier-n-thread-rendezvous}

```verum
Barrier.new(n: Int)
barrier.wait() -> BarrierWaitResult       // is_leader: ровно один за синхронизацию
barrier.num_threads() -> Int
barrier.waiting_count() -> Int            // приблизительно
barrier.generation() -> Int               // увеличивается при каждом проходе
```

`Barrier` является многоразовым — `generation` увеличивается каждый раз, когда все N потоков
прибывают, и барьер сбрасывается для приёма следующей партии.

### `Phaser` — многоразовый, расширяемый, завершаемый барьер {#phaser-reusable-growable-terminable-barrier}

```verum
Phaser.new(initial_parties: Int)
phaser.register() -> Int                  // возвращает текущую фазу
phaser.arrive_and_await() -> Int          // возвращает только что завершённую фазу
phaser.arrive_and_deregister() -> Int

phaser.get_phase() / get_registered_parties() / get_arrived_parties()
phaser.is_terminated() -> Bool
phaser.terminate()
```

**Упакованное представление состояния** (см. `core/sync/barrier.vr`):

```
Биты 0–15:  parties (≤ 0xFFFF)
Биты 16–31: arrived (≤ 0xFFFF)
Биты 32–61: phase (30 бит ≈ 1,07 млрд фаз)
Бит  62:    terminated
Бит  63:    НЕ ИСПОЛЬЗУЕТСЯ (знаковый бит — исторически хранил terminated, что
            незаметно искажало декодирование фазы при арифметическом сдвиге
            вправо; теперь флаг находится в бите 62)
```

Переход к следующей фазе при конкурентных `register` / `arrive_and_await` использует цикл CAS,
который ДОЛЖЕН сохранять `TERMINATED_BIT` — его потеря незаметно отменяет
завершение phaser при следующем прибытии. Тот же класс потери данных, что и в
исправлении `arrive_and_deregister`; оба случая закреплены в
[core-tests/sync/barrier/regression_test.vr](https://github.com/verum-lang/verum/tree/main/core-tests/sync/barrier/regression_test.vr).

### `CountDownLatch` — одноразовый барьер обратного отсчёта {#countdownlatch-single-use-count-down-barrier}

```verum
let latch = CountDownLatch.new(N);
for _ in 0..N {
    spawn { do_work(); latch.count_down(); };
}
latch.wait_for_zero();
latch.wait_for_zero_timeout(timeout_ns) -> Bool
latch.get_count() -> Int                  // реализует Debug
```

`wait_for_zero_timeout` выполняет цикл по предикату под мьютексом,
пересчитывая `remaining_ns` относительно абсолютного монотонного крайнего срока на каждой
итерации. Ложные пробуждения должны повторно проверять предикат, а не сообщать
о таймауте. См. `CountDownLatch.wait_for_zero_timeout` в `core/sync/barrier.vr`.

---

## `WaitGroup` — барьер завершения задач в стиле Go {#waitgroup-go-style-task-completion-barrier}

```verum
let wg = WaitGroup.new();
for item in items {
    wg.add(1);
    spawn { work(item); wg.done(); };
}
wg.wait();                                // блокирует до тех пор, пока счётчик не станет 0
wg.try_wait() -> Bool                     // неблокирующий
wg.destroy();                             // явное освобождение слота в таблице дескрипторов
```

### Таблица дескрипторов интерпретатора Уровня 0 {#tier-0-interpreter-handle-table}

Интерпретатор (`crates/verum_vbc/src/interpreter/waitgroup.rs`) предоставляет
потокобезопасную таблицу дескрипторов для `WaitGroup` (`__waitgroup_new_raw`,
`__waitgroup_add_raw`, `__waitgroup_done_raw`, `__waitgroup_wait_raw`,
`__waitgroup_try_wait_raw`, `__waitgroup_destroy_raw`). Таблица дескрипторов
выделяет свежие монотонно возрастающие дескрипторы при каждом `new()`,
отслеживает счётчик каждой группы под `Mutex` и ограничивает `done()` на уже
обнулённом счётчике вместо переполнения снизу.

### Диспетчеризация методов на однопольном `WaitGroup` {#single-field-record-add-intercept-removed}

Даже при распаковке записей с одним полем `WaitGroup.add(delta)`
диспетчеризуется через собственное тело метода `WaitGroup` и
`__waitgroup_add_raw`, тогда как `Add.add` для `Duration` диспетчеризуется
отдельно через тело из стандартной библиотеки и `time_duration_add`.

---

## `Send` и `Sync` {#send-and-sync}

Маркерные протоколы, импортируемые из `core.base.protocols` и реэкспортируемые
в `core.sync`. Модуль `core/sync/mod.vr` предоставляет реализации для примитивов,
`Text`, `Heap<T>`, `Shared<T>`, `List<T>`, `Map<K, V>`, `Set<T>`,
`Mutex<T>`, `Maybe<T>`, `Result<T, E>`, `AtomicInt` и `AtomicBool`
при соблюдении соответствующих ограничений `T: Send` / `T: Send + Sync`.
Асинхронные каналы передачи сообщений находятся в
[`core.async.channel`](/ru/docs/stdlib/async#channels) (`Sender<T>` и
`Receiver<T>`), а не в `core.sync`.

```verum
type Send is protocol {};      // значения можно передавать между потоками
type Sync is protocol {};      // &T можно разделять между потоками
```

### Таблица автоматического вывода {#auto-derivation-table}

| Тип | `Send`, когда | `Sync`, когда |
|---|---|---|
| примитивы (`Int` / `Float` / `Bool` / `Byte` / `Char` / `Text`) | всегда | всегда |
| `Heap<T>` | `T: Send` | `T: Send + Sync` |
| `Shared<T>` | `T: Send + Sync` | `T: Send + Sync` |
| `List<T>` | `T: Send` | `T: Send + Sync` |
| `Set<T>` | `T: Hash + Eq + Send` | `T: Hash + Eq + Send + Sync` |
| `Map<K, V>` | `K: Hash + Eq + Send, V: Send` | `K: Hash + Eq + Send + Sync, V: Send + Sync` |
| `Mutex<T>` | `T: Send` | `T: Send` (блокировка гарантирует эксклюзивность) |
| `Maybe<T>` / `Result<T, E>` | все члены `Send` | все члены `Send` + `Sync` |
| `AtomicInt` / `AtomicBool` | всегда | всегда |

### Явный отказ от реализации {#opting-out}

```verum
// Исключение Sync в обобщённых ограничениях или условных реализациях протоколов:
fn requires_not_sync<T: !Sync>(x: T) { ... }
implement<T> MyProtocol for T where T: Send + !Sync { ... }
```

---

## Прелюдия {#prelude}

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

Импортируйте либо кураторскую прелюдию, либо полный зонтичный модуль `core.sync`, либо отдельные типы только из подмодулей:

```verum
mount core.sync.prelude.*;                              // основные типы синхронизации и маркеры Send/Sync
mount core.sync.*;                                      // зонтичные реэкспорты
mount core.sync.once.OnceLock;                          // только из подмодуля (нет в зонтике core.sync)
mount core.sync.atomic.{SpinLock, FutexLock};           // низкоуровневые блокировки только из подмодуля
mount core.sync.mutex.{LockResult, TryLockResult, PoisonError, TryLockError};
```

---

## Перекрёстные ссылки {#cross-references}

- **[base → Cell/RefCell](/ru/docs/stdlib/base)** — непотокобезопасные эквиваленты (мутация без блокировки).
- **[async](/ru/docs/stdlib/async)** — исполнитель, поддерживающий асинхронные блокировки.
- **[intrinsics](/ru/docs/stdlib/intrinsics)** — `atomic_load_*`, `atomic_store_*`, `atomic_cas_*`, `atomic_fetch_*`, `fence`, `futex_wait`, `futex_wake`, `spinlock_*`.
- **[runtime](/ru/docs/stdlib/runtime)** — начальная загрузка глобального контекста среды выполнения (использует `Once`).
