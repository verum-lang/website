---
sidebar_position: 2
title: sync
description: "Atomics, Mutex, RwLock, Once, Semaphore, Condvar, Barrier, WaitGroup — примитивы синхронизации потоков."
status: partial
status_detail: "API синхронизации имеют частичное покрытие бэкендами. Время жизни гарда мьютекса остаётся неполным в обоих бэкендах выполнения. Нативный OnceLock поддерживает публикацию и чтение целого числа из конкурирующих потоков на macOS. Обобщённые вызовы инициализатора и некоторые обёртки, перенаправляющие заимствованную запись, имеют ограниченную нативную поддержку."
status_defects:
  - area: "MutexGuard"
    summary: "Интерпретатор может сообщать о снятии блокировки, пока её гард всё ещё находится в области видимости. Нативная очистка при выходе из области видимости также неполна."
  - area: "Condvar"
    summary: "Рабочий поток ThreadBuilder, вызывающий lock или notify_one, может быть отклонён при проверке типов. Нативная очистка гардов и целевая поддержка futex ограничивают блокирующие ожидания."
  - area: "OnceLock"
    summary: "Нативная компиляция может отклонять вызовы через обобщённый инициализатор. Обёртка, перенаправляющая ссылку на сохранённую запись, может завершиться сбоем, когда вызывающий код читает поле."
locale: "ru"
canonicalId: "stdlib/sync"
canonicalSha256: "cc2cd4dd03eb8a23"
slug: "/ru/docs/stdlib/sync"
---

# `core.sync` — Примитивы синхронизации {#core-sync-synchronisation-primitives}

Атомарные операции, типы блокировок, условные переменные, барьеры и
маркерные протоколы `Send`/`Sync`.

| Файл | Содержимое |
|---|---|
| `atomic.vr` | `AtomicInt`, `AtomicU8`..`AtomicU64`, `AtomicBool`, `AtomicPtr<T>`, `MemoryOrdering` (Relaxed/Acquire/Release/AcqRel/SeqCst), псевдоним `AtomicOrdering`, `fence(order)`, `SpinLock`, `FutexLock` |
| `mutex.vr` | `Mutex<T>`, `MutexGuard<T>`, `LockResult<T>`, `TryLockResult<T>`, `PoisonError<T>`, `TryLockError<T>` |
| `rwlock.vr` | `RwLock<T>`, `RwLockReadGuard<T>`, `RwLockWriteGuard<T>` |
| `once.vr` | `Once`, `OnceState` (New/InProgress/Done/Poisoned), `OnceLock<T>` |
| `semaphore.vr` | `Semaphore`, `SemaphoreGuard` |
| `condvar.vr` | `Condvar`, `WaitTimeoutResult`, `CondvarNotifyGuard`, `producer_consumer_pair<T>` |
| `barrier.vr` | `Barrier`, `BarrierWaitResult`, `Phaser`, `CountDownLatch` |
| `waitgroup.vr` | `WaitGroup` |
| `mod.vr` | Реэкспорты верхнего уровня + реализации маркерных протоколов `Send`/`Sync` + `prelude` |

Все блокировки в этом модуле **основаны на futex**: при конкуренции поток
(или задача в асинхронных средах выполнения) паркуется, а не крутится в активном ожидании.

## Статус модуля {#module-status}

Каждый модуль `core.sync.*` имеет явный статус соответствия — по тому же
контракту, что и [`core.base`](./base.md#module-status),
[`core.collections`](./collections.md#module-status) и
[`core.time`](./time.md#module-status). Строка статуса представляет собой
таблицу истинности по публичному API модуля, проверяемому в `core-tests/sync/<module>/`
для интерпретатора (Уровень 0) и нативного AOT (Уровень 1). Читайте покрытие
каждой строки совместно с ограничениями бэкендов ниже; результат интерпретатора
не гарантирует паритета с нативным бэкендом. Имена статусов следуют
[общему соглашению](./status-convention.md#status-keywords).

| Модуль | Статус | Набор тестов соответствия |
|---|---|---|
| `atomic.vr`    | **stable** | [core-tests/sync/atomic](https://github.com/verum-lang/verum/tree/main/core-tests/sync/atomic) — 8 модульных + 14 свойств + 10 регрессионных тестов. Попарная непересекаемость 5 вариантов MemoryOrdering + инъективность канонических токенов `name()` + законы Eq. Однопоточный цикл load/store/fetch_add для AtomicInt/AtomicBool в регрессионном наборе. Реальная конкуренция атомарных операций отложена в vcs/specs/L2-standard/sync/atomic/. |
| `mutex.vr` | **partial** | [core-tests/sync/mutex](https://github.com/verum-lang/verum/tree/main/core-tests/sync/mutex) — создание и проверки состояния отравления не подтверждают время жизни гарда. См. ограничения бэкендов ниже. |
| `rwlock.vr` | **partial** | Исходный код определяет приоритет писателей, восстановление после отравления и раздельные очереди ожидания. Конкурентная передача гардов всё ещё требует сквозной проверки во время выполнения. [Аудит RwLock](https://github.com/verum-lang/verum/tree/main/core-tests/sync/rwlock) |
| `semaphore.vr` | **stable** | [core-tests/sync/semaphore](https://github.com/verum-lang/verum/tree/main/core-tests/sync/semaphore) — 15 модульных + 8 свойств + 4 регрессионных теста. Полный последовательный цикл try_acquire / release / try_acquire_many / release_many. Двойное увеличение add_permits (ёмкость И доступность) + асимметричное уменьшение forget_permit + тождество binary() ≡ new(1) зафиксированы в регрессиях. Реальная конкуренция на уровне L2. |
| `condvar.vr` | **partial** | Публичный API поддерживает ожидание по предикату, таймауты и восстановление гарда. Доставка блокирующих уведомлений имеет ограничения интерпретатора и нативного бэкенда, описанные ниже. [Условная переменная](#condvar-condition-variable) |
| `barrier.vr`   | **stable** | [core-tests/sync/barrier](https://github.com/verum-lang/verum/tree/main/core-tests/sync/barrier) — 21 модульный + 8 свойств + 8 регрессионных тестов, из которых 15 помечены @ignore (вторичная причина из аудита § 3.1 — тот же пробел символов FFI futex на Уровне 0; Phaser.register/terminate и CountDownLatch.count_down до нуля обращаются к futex_wait/wake). Рабочий путь (Barrier.new + методы доступа + форма BarrierWaitResult + Default + Phaser.new + атомарные методы доступа + CountDownLatch.new + быстрый путь нулевого счётчика) полностью ЗЕЛЁНЫЙ. Реальное многопоточное рандеву и пути futex на уровне L2. |
| `waitgroup.vr` | **partial** | [core-tests/sync/waitgroup](https://github.com/verum-lang/verum/tree/main/core-tests/sync/waitgroup) — 9 модульных + 7 свойств + 4 регрессионных теста. **§A закрыт в этом раунде**: потокобезопасная таблица дескрипторов интерпретатора Уровня 0 в `crates/verum_vbc/src/interpreter/waitgroup.rs` заменяет пустые заглушки. **§B закрыт в этом раунде**: перехват `"add"` с приоритетом Duration на получателях Int в `method_dispatch.rs:4059` удалён — он срабатывал для любого распакованного получателя-записи с одним полем. Реальные конкурентные wait()+done() на уровне L2. |
| `once.vr`      | **stable** | [core-tests/sync/once](https://github.com/verum-lang/verum/tree/main/core-tests/sync/once) — 6 модульных + 11 свойств + 6 регрессионных тестов. Матрица попарной непересекаемости 4 вариантов OnceState + канонические токены `name()` ("New" / "InProgress" / "Done" / "Poisoned") + рефлексивность / неравенство Eq. Реальные многопоточные Once.call_once / call_once_force на уровне L2. |
| `mod.vr`       | **stable** | [core-tests/sync/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sync/mod) — 16 модульных + 8 регрессионных тестов. Разрешение реэкспортов верхнего уровня + прямая эквивалентность подмодулей (Mutex / RwLock / MemoryOrdering / OnceState разрешаются одинаково через пути `core.sync.X` и `core.sync.<sub>.X`) + разрешение курируемого prelude (Mutex / MutexGuard / RwLock / AtomicInt / AtomicBool / Send / Sync). |

Источником истины о работе среды выполнения является таблица статусов, а не
аннотация `lifecycle` в файле: `lifecycle: Lifecycle.Theorem("v0.1")` — это
жизненный цикл *спецификации* (что обещает контракт), а таблица выше —
жизненный цикл *реализации* (что среда выполнения предоставляет сейчас).
Когда они расходятся, источником истины для вызывающего кода служит таблица.

---

## Атомарные операции {#atomics}

```verum
type MemoryOrdering is Relaxed | Acquire | Release | AcqRel | SeqCst;
type AtomicOrdering is MemoryOrdering;   // псевдоним для контекстов атомарных операций
```

`MemoryOrdering` реализует `name() -> Text` + `Display` + `Debug` + `Eq`
— удобно для проверок конечных автоматов:

```verum
assert_eq(o, MemoryOrdering.Acquire);
assert_eq(o.name(), "Acquire");
```

### Атомарные целочисленные типы {#atomic-integer-types}

`AtomicInt`, `AtomicU8`, `AtomicU16`, `AtomicU32`, `AtomicU64` и
`AtomicBool` предоставляют операции над скалярными значениями. Доступные
операции зависят от типа значения.

```verum
A.new(value) -> A
a.load(order) -> V
a.store(value, order)
a.swap(value, order) -> V
a.compare_exchange(current, new, success_order, failure_order) -> Result<V, V>
a.fetch_add(delta, order) -> V
a.fetch_sub(delta, order) -> V
a.fetch_and(mask, order)  / fetch_or  / fetch_xor       // побитовые
a.fetch_max(value, order) / fetch_min                   // монотонные
a.get_mut() -> &mut V                                   // монопольный доступ
a.into_inner() -> V                                     // поглощает значение
```

Для `AtomicU16` методы `swap`, `fetch_add`, `fetch_sub`, `fetch_and` и
`fetch_or` возвращают предыдущее 16-битное значение. Сложение и вычитание
переносятся по модулю 65 536. Успешный `compare_exchange` возвращает прежнее
значение в `Ok`. Неудачное сравнение возвращает наблюдаемое значение в `Err`
и оставляет счётчик без изменений. Каждая операция обращается к адресуемому счётчику.

### Барьер памяти {#memory-fence}

```verum
fence(order)              // автономный барьер (mfence/lfence/sfence на x86_64;
                          // варианты dmb на aarch64)
compiler_fence(order)     // предотвращает только переупорядочивание компилятором
```

### Руководство по порядкам памяти {#ordering-guide}

| Порядок | Когда использовать |
|---|---|
| `Relaxed` | счётчики, статистика — межпоточное упорядочивание не требуется |
| `Acquire` | загрузка, которая должна видеть предшествующие записи `Release` (сторона чтения блокировки) |
| `Release` | запись, публикуя предыдущие записи (сторона записи блокировки) |
| `AcqRel`  | операция чтения-модификации-записи, выполняющая одновременно acquire и release |
| `SeqCst`  | строгий общий порядок для всех операций `SeqCst` (самый сильный; используйте при сомнениях) |

### Владение кучей и атомарные указатели {#heap-ownership-and-atomic-pointers}

`AtomicPtr.null()` создаёт пустой слот адреса. `Heap.new(value)` создаёт
владельца для выделенного в куче значения.

```verum
let slot: AtomicPtr<Int> = AtomicPtr.null();
assert(slot.is_null());
let owner: Heap<Int> = Heap.new(42);
assert_eq(*owner, 42);
```

`AtomicPtr.compare_exchange` принимает ожидаемый адрес и замещающий адрес,
оба типа `&unsafe T`. Успешный обмен публикует адрес. Вызывающий код обязан
поддерживать выделение в живом состоянии, пока все читатели не завершат работу.
Возврат владения через `Heap.from_raw(raw)` может завершиться сбоем в
интерпретаторе с разыменованием null в `AllocationHeader.load_generation`,
даже если `raw` получен напрямую из `Heap.new(42).into_raw()`.

---

## `Mutex<T>` {#mutex}

```verum
Mutex.new(value: T) -> Mutex<T>

let r = m.lock();                        // -> LockResult<MutexGuard<T>>
let r = m.try_lock();                    // -> TryLockResult<MutexGuard<T>>

m.is_poisoned() -> Bool
m.poison()           // рекомендательный — явный (не управляется паникой; см. аудит §3.2)
m.clear_poison()
m.is_locked() -> Bool                    // приблизительная проверка

m.get_mut() -> LockResult<&mut T>        // монопольное заимствование, без блокировки
m.into_inner() -> LockResult<T>          // поглощает значение
```

`MutexGuard<T>` реализует `Deref<Target=T>` + `DerefMut`. Его контракт —
удерживать блокировку до уничтожения гарда и освобождать её при удалении.

**Известное ограничение:** этот контракт времени жизни пока ненадёжен в обоих
бэкендах. Интерпретатор может сообщать о разблокированном мьютексе, пока его
гард ещё находится в области видимости; нативная очистка гарда может не
освободить блокировку при выходе из области видимости. Не полагайтесь на
следующий предполагаемый шаблон выхода из области видимости как на
подтверждённую гарантию синхронизации.

```verum
{
    let mut g = config.lock().unwrap_or_else(|p| p.into_inner());
    g.apply(update);
}   // предполагаемая точка освобождения; см. ограничение времени жизни выше
```

### В Verum отравление носит рекомендательный характер {#poisoning-is-advisory-in-verum}

В отличие от Rust, Verum НЕ выполняет автоматическое отравление при панике
во время удаления гарда — язык пока не предоставляет предикат «текущей раскрутки
стека». Вызывающий код, обнаруживший несогласованное состояние при удержании
гарда, ДОЛЖЕН явно вызвать `mutex.poison()` перед генерацией ошибки.
Документировано в `core/sync/mutex.vr:91-104`; зафиксировано в
[наборе регрессионных тестов](https://github.com/verum-lang/verum/tree/main/core-tests/sync/mutex/regression_test.vr).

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

Несколько читателей могут удерживать блокировку одновременно. Писателю нужен
эксклюзивный доступ. Как только читатель видит писателя в очереди, он ждёт,
пока не сможет получить гард, не задерживая этого писателя. Последний читатель
пробуждает одного ожидающего писателя. Писатель освобождает блокировку и подаёт
сигнал обеим очередям, чтобы допущенные читатели могли продолжить работу вместе.
Планировщик определяет, сколько времени ждёт отдельный писатель.

Успешное получение блокировки возвращает гард. Получение отравленной блокировки
возвращает ошибку, содержащую гард. Используйте `into_inner()` на ошибке
отравления, чтобы осмотреть или восстановить защищённое значение. `try_read()` и
`try_write()` возвращают `WouldBlock` при конкуренции.
[Реализация RwLock](https://github.com/verum-lang/verum/blob/main/core/sync/rwlock.vr)

---

## `Once` — однократная инициализация {#once-one-time-initialisation}

`Once.call_once(f)` запускает один синхронный инициализатор. Вызывающий поток,
пришедший во время инициализации, ждёт её завершения. Вызывающий поток, видящий
завершённый `Once`, возвращается немедленно. `state()` сообщает `OnceState.New`,
`InProgress`, `Done` или `Poisoned`.

Если инициализатор паникует, вызывающий поток получает панику, а последующий
вызов `call_once` сообщает, что ячейка отравлена. `call_once_force` может
захватить отравленную ячейку и запустить восстанавливающий инициализатор.
`try_call_once` также принимает инициализатор, возвращающий `Result`. Возврат
`Err(e)` передаёт ошибку обратно вызывающему коду и делает ячейку доступной для
следующей попытки.

`OnceLock<T>` хранит значение, созданное победившим инициализатором. `get()`
возвращает `Maybe<&T>`. Используйте `get_or_init(f)`, чтобы заимствовать
сохранённое значение или сначала инициализировать его. Заимствование должно
завершиться до того, как `take(&mut self)` извлечёт значение и снова сделает
слот доступным.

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

`set(value)` возвращает `Ok(())`, когда устанавливает значение.
`try_get_or_set(value)` возвращает `Ok(&T)` победившему вызывающему потоку.
Оба метода возвращают переданное значение вызывающего потока в `Err(value)`,
если слот уже инициализирован. `get_or_try_init(f)` оставляет слот доступным,
если инициализатор возвращает ошибку. После паники инициализатора эксклюзивный
вызов `take()` очищает отравление.

На macOS конкурирующие вызовы `set` и `try_get_or_set` могут опубликовать целое
число, которое затем каждый поток читает через `get()`. Нативная компиляция всё
ещё может отклонять вызов через обобщённый инициализатор. Перенаправление
заимствованной записи через обёртку также может завершиться сбоем, когда
вызывающий код читает поле. [Покрытие среды выполнения](./runtime.md#submodule-status-overview)

---

## `Semaphore` — подсчёт разрешений {#semaphore-counting-permits}

```verum
Semaphore.new(permits: Int)
Semaphore.binary()                       // псевдоним для new(1)

sem.acquire()                            // блокируется через futex до доступности
sem.try_acquire() -> Bool                // неблокирующий
sem.acquire_many(n) / try_acquire_many(n) -> Bool

sem.release() / sem.release_many(n)
sem.acquire_guard() -> SemaphoreGuard    // RAII

sem.available_permits() -> Int           // ограничен снизу нулём
sem.max_permits() -> Int
sem.add_permits(n)                       // увеличивает ёмкость И доступность
sem.forget_permit()                      // навсегда уменьшает ёмкость
```

`SemaphoreGuard` освобождает удерживаемые разрешения при удалении.

### Обоснование порядка памяти против пропущенного пробуждения {#missed-wakeup-ordering-rationale}

`acquire()` / `acquire_many()` используют порядок `Release` в
`waiters.fetch_add`, чтобы регистрация ожидающего синхронизировалась
(synchronises-with) с загрузкой `Acquire` в `release()` / `release_many()` /
`add_permits()`. При `Relaxed` конкурирующий освобождающий поток мог бы
прочитать `waiters == 0` до того, как инкремент ожидающего станет видимым, и
пропустить `futex_wake`. См. `core/sync/semaphore.vr:78-87`.

---

## `Condvar` — условная переменная {#condvar-condition-variable}

```verum
Condvar.new()
cv.wait(mutex_guard) -> LockResult<MutexGuard<T>>
cv.wait_timeout(guard, timeout_ns) -> LockResult<(MutexGuard<T>, Bool)>
cv.wait_while(guard, predicate) -> LockResult<MutexGuard<T>>

cv.notify_one()                          // безусловно — без проверки `if waiters > 0`
cv.notify_all()
cv.waiter_count() -> Int
```

Ожидающий поток делает снимок 32-битного порядкового номера, удерживая мьютекс,
освобождает гард и паркуется, если порядковый номер всё ещё совпадает. Каждое
уведомление увеличивает порядковый номер перед пробуждением ожидающих. Это также
покрывает производителя, который освобождает мьютекс предиката перед уведомлением.
`wait_while` проверяет предикат под повторно захваченным мьютексом после каждого
пробуждения.

`wait_timeout` возвращает повторно захваченный гард и флаг таймаута.
Неположительная длительность запрашивает немедленный повторный захват. Отравленный
мьютекс возвращает `PoisonError`, содержащий гард и флаг таймаута.

Интерпретатор сравнивает порядковый номер и регистрирует ожидающего под одной
блокировкой очереди. Пробуждение пустого адреса возвращает ноль. Широковещательное
пробуждение достигает только потоков, зарегистрированных по этому адресу.
Функция обратного вызова `ThreadBuilder.spawn`, вызывающая `Mutex.lock` или
`Condvar.notify_one`, может быть отклонена, так как у компилятора отсутствуют
доказательства синхронных вычислительных свойств для импортированного метода.
Нативная блокировка также зависит от очистки гарда и реализации futex для
целевой платформы. Нативный эмиттер futex генерирует операции Darwin без выбора
целевой ОС. [Реализация парковки в интерпретаторе](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/interpreter/dispatch_table/handlers/ffi_extended.rs) · [Нативная реализация futex](https://github.com/verum-lang/verum/blob/main/crates/verum_codegen/src/llvm/platform_ir.rs)

```verum
// `producer_consumer_pair<T>(initial: T) -> (Mutex<T>, Condvar)` принимает
// всё, что нужно защитить. В библиотеке нет простого `Queue` —
// `Deque` является двусторонней очередью.
let (mu, cv) = producer_consumer_pair(Deque.new());
// Производитель
{
    let mut q = mu.lock().unwrap_or_else(|p| p.into_inner());
    q.push_back(msg);
    cv.notify_one();
}
// Потребитель
{
    let mut q = mu.lock().unwrap_or_else(|p| p.into_inner());
    q = cv.wait_while(q, |q| q.is_empty()).unwrap();
    let msg = q.pop_front().unwrap();          // FIFO: front, не back
}
```

---

## `Barrier` — рандеву N потоков {#barrier-n-thread-rendezvous}

```verum
Barrier.new(n: Int)
barrier.wait() -> BarrierWaitResult       // is_leader: ровно один за синхронизацию
barrier.num_threads() -> Int
barrier.waiting_count() -> Int            // приблизительно
barrier.generation() -> Int               // увеличивается на каждом проходе
```

`Barrier` является многоразовым — `generation` увеличивается каждый раз, когда
прибывают все N потоков, и барьер сбрасывается для приёма следующей группы.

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

**Упакованное кодирование состояния** (см. `core/sync/barrier.vr:262-298`):

```
Bits 0-15:  parties (≤ 0xFFFF)
Bits 16-31: arrived (≤ 0xFFFF)
Bits 32-61: phase (30 бит = ~1.07 миллиарда фаз)
Bit  62:    terminated
Bit  63:    UNUSED (знаковый бит — исторически хранил terminated, что
            незаметно искажало декодирование фазы при арифметическом сдвиге
            вправо; теперь флаг живёт в бите 62)
```

Продвижение фазы при конкурентных `register` / `arrive_and_await` использует цикл
CAS, который ОБЯЗАН сохранять `TERMINATED_BIT` — его потеря незаметно отменяет
завершение фейзера при следующем прибытии. Тот же класс потери данных, что и в
исправлении `arrive_and_deregister`; оба зафиксированы в
[core-tests/sync/barrier/regression_test.vr](https://github.com/verum-lang/verum/tree/main/core-tests/sync/barrier/regression_test.vr).

### `CountDownLatch` — одноразовый барьер обратного отсчёта {#countdownlatch-single-use-count-down-barrier}

```verum
let latch = CountDownLatch.new(N);
for _ in 0..N {
    spawn { do_work(); latch.count_down(); };
}
latch.wait_for_zero();
latch.wait_for_zero_timeout(timeout_ns) -> Bool
```

`wait_for_zero_timeout` выполняет цикл по предикату под мьютексом, пересчитывая
`remaining_ns` относительно абсолютного монотонного дедлайна на каждой итерации.
Ложные пробуждения должны повторно проверять предикат, а не сообщать о таймауте.
См. `core/sync/barrier.vr::CountDownLatch.wait_for_zero_timeout`.

---

## `WaitGroup` — барьер завершения задач в стиле Go {#waitgroup-go-style-task-completion-barrier}

```verum
let wg = WaitGroup.new();
for item in items {
    wg.add(1);
    spawn { work(item); wg.done(); };
}
wg.wait();                                // блокируется до counter == 0
wg.try_wait() -> Bool                     // неблокирующий
```

### Таблица дескрипторов интерпретатора Уровня 0 {#tier-0-interpreter-handle-table}

Интерпретатор в `crates/verum_vbc/src/interpreter/waitgroup.rs` предоставляет
настоящую потокобезопасную таблицу дескрипторов для `WaitGroup`. До исправления
интринсики (`__waitgroup_new_raw`, `__waitgroup_add_raw`,
`__waitgroup_done_raw`, `__waitgroup_wait_raw`,
`__waitgroup_try_wait_raw`, `__waitgroup_destroy_raw`) были пустыми
заглушками, всегда возвращавшими 0/1 — каждый тест соответствия незаметно
проходил на неверном состоянии счётчика (`try_wait` возвращал true даже на
незавершённой группе). Таблица дескрипторов выделяет свежие монотонно
возрастающие дескрипторы на каждый `new()`, отслеживает счётчик для каждого WG
под `Mutex` и ограничивает `done()` при обнулённом счётчике (вместо ухода в минус).

### Перехват `"add"` для однопольной записи удалён {#single-field-record-add-intercept-removed}

В `crates/verum_vbc/src/interpreter/dispatch_table/handlers/method_dispatch.rs:4059`
присутствовал перехват `"add"` с приоритетом Duration, который срабатывал для
любого получателя `is_int()` и вычислял `v + other`. В сочетании с оптимизацией
распаковки однопольной записи в Verum это приводило к тому, что
`WaitGroup { handle: Int }.add(delta)` молча отбрасывал вызов базового
интринсика `__waitgroup_add_raw` и возвращал голое `handle + delta` — ломая
каждый тест соответствия, ожидавший увеличения счётчика. Перехват удалён;
`Add.add` у Duration продолжает диспетчеризоваться через своё тело на стороне
Verum + интринсик `time_duration_add`. Та же поверхность дефекта, что и в
[аудите распаковки записей Duration](https://github.com/verum-lang/verum/tree/main/core-tests/time/duration/audit.md#section-g).

---

## `Send` и `Sync` {#send-and-sync}

Маркерные протоколы, импортируемые из `core.base.protocols`. Автоматически
выводятся для примитивов, `Heap<T>`, `Shared<T>`, `List<T>`, `Map<K,V>`,
`Set<T>`, `Channel<T>`, `Mutex<T>`, `Maybe<T>`, `Result<T,E>`, `AtomicInt`,
`AtomicBool` при соответствующих ограничениях `T: Send` / `T: Send + Sync`.

```verum
type Send is protocol {};      // значения можно передавать между потоками
type Sync is protocol {};      // ссылки &T можно разделять между потоками
```

### Таблица автоматического вывода {#auto-derivation-table}

| Тип | `Send` когда | `Sync` когда |
|---|---|---|
| примитивы (Int / Float / Bool / Byte / Char / Text) | всегда | всегда |
| `Heap<T>` | `T: Send` | `T: Send + Sync` |
| `Shared<T>` | `T: Send + Sync` | `T: Send + Sync` |
| `List<T>` / `Set<T>` | `T: Send` | `T: Send + Sync` |
| `Map<K, V>` | `K: Send, V: Send` | `K: Send + Sync, V: Send + Sync` |
| `Channel<T>` | `T: Send` | `T: Send` |
| `Mutex<T>` | `T: Send` | `T: Send` (блокировка гарантирует исключительный доступ) |
| `Maybe<T>` / `Result<T, E>` | все компоненты Send | все компоненты Send + Sync |
| `AtomicInt` / `AtomicBool` | всегда | всегда |

### Отказ от реализации {#opting-out}

```verum
type MyType<T>: !Sync = ...;             // в ограничении обобщения
fn requires_not_sync<T: !Sync>(x: T) { ... }
```

---

## Прелюдия {#prelude}

```verum
public module prelude {
    public mount super.{Mutex, MutexGuard, RwLock, AtomicInt, AtomicBool, Send, Sync};
}
```

Подключите к своему файлу с помощью:

```verum
mount core.sync.*;              // подмодуля `prelude` нет — `mod.vr`
                                // напрямую реэкспортирует 35 имён
```

---

## Перекрёстные ссылки {#cross-references}

- **[base → Cell/RefCell](/ru/docs/stdlib/base)** — непотокобезопасные аналоги (изменение без блокировки).
- **[async](/ru/docs/stdlib/async)** — исполнитель, поддерживающий асинхронные блокировки.
- **[intrinsics](/ru/docs/stdlib/intrinsics)** — `atomic_load_*`, `atomic_store_*`, `atomic_cas_*`, `atomic_fetch_*`, `fence`, `futex_wait`, `futex_wake`, `spinlock_*`.
- **[runtime](/ru/docs/stdlib/runtime)** — инициализация глобального контекста среды выполнения (использует `Once`).
