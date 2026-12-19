---
sidebar_position: 2
title: sync
description: "Атоміки, Mutex, RwLock, Once, Semaphore, Condvar, Barrier, WaitGroup — примітиви синхронізації потоків."
status: partial
status_detail: "API синхронізації мають часткове покриття бекендами. Час життя охоронця Mutex залишається неповним в обох бекендах виконання. Нативний OnceLock підтримує публікацію та читання цілого числа з конкуруючих потоків на macOS. Виклики узагальненого ініціалізатора та деякі обгортки, що прокидають запозичений запис, мають обмежену нативну підтримку."
status_defects:
  - area: "MutexGuard"
    summary: "Інтерпретатор може повідомляти про звільнення блокування, поки його охоронець ще перебуває в області видимості. Нативне очищення при виході з області видимості також неповне."
  - area: "Condvar"
    summary: "Робітник ThreadBuilder, що викликає lock або notify_one, може бути відхилений під час перевірки типів. Нативне очищення охоронця та платформозалежна підтримка futex обмежують блокуюче очікування."
  - area: "OnceLock"
    summary: "Нативна компіляція може відхиляти виклики через узагальнений ініціалізатор. Обгортка, що прокидає посилання на збережений запис, може зазнавати збою, коли викликач читає поле."
locale: "uk"
canonicalId: "stdlib/sync"
canonicalSha256: "cc2cd4dd03eb8a23"
slug: "/uk/docs/stdlib/sync"
---

# `core.sync` — примітиви синхронізації {#core-sync-synchronisation-primitives}

Атомарні операції, типи блокувань, умовні змінні, бар'єри та
маркерні протоколи `Send`/`Sync`.

| Файл | Що всередині |
|---|---|
| `atomic.vr` | `AtomicInt`, `AtomicU8`..`AtomicU64`, `AtomicBool`, `AtomicPtr<T>`, `MemoryOrdering` (Relaxed/Acquire/Release/AcqRel/SeqCst), псевдонім `AtomicOrdering`, `fence(order)`, `SpinLock`, `FutexLock` |
| `mutex.vr` | `Mutex<T>`, `MutexGuard<T>`, `LockResult<T>`, `TryLockResult<T>`, `PoisonError<T>`, `TryLockError<T>` |
| `rwlock.vr` | `RwLock<T>`, `RwLockReadGuard<T>`, `RwLockWriteGuard<T>` |
| `once.vr` | `Once`, `OnceState` (New/InProgress/Done/Poisoned), `OnceLock<T>` |
| `semaphore.vr` | `Semaphore`, `SemaphoreGuard` |
| `condvar.vr` | `Condvar`, `WaitTimeoutResult`, `CondvarNotifyGuard`, `producer_consumer_pair<T>` |
| `barrier.vr` | `Barrier`, `BarrierWaitResult`, `Phaser`, `CountDownLatch` |
| `waitgroup.vr` | `WaitGroup` |
| `mod.vr` | Реекспорти верхнього рівня + реалізації маркерних протоколів `Send`/`Sync` + `prelude` |

Усі блокування в цьому модулі **працюють на базі futex**: за конкуренції
потік (або завдання в асинхронних середовищах виконання) паркується,
замість активного очікування (busy-spinning).

## Статус модуля {#module-status}

Кожен модуль `core.sync.*` має явний статус відповідності — той самий
контракт, що й у [`core.base`](./base.md#module-status),
[`core.collections`](./collections.md#module-status) та
[`core.time`](./time.md#module-status). Рядок статусу — це таблиця
істинності щодо публічного API модуля, перевіреного тестами
`core-tests/sync/<module>/` для інтерпретатора (Рівень 0) і нативної
AOT-компіляції (Рівень 1). Читайте покриття кожного рядка разом із
обмеженнями бекендів нижче; результат в інтерпретаторі не гарантує
паритету в нативному режимі. Назви статусів відповідають
[спільній конвенції](./status-convention.md#status-keywords).

| Модуль | Статус | Набір тестів відповідності |
|---|---|---|
| `atomic.vr`    | **stable** | [core-tests/sync/atomic](https://github.com/verum-lang/verum/tree/main/core-tests/sync/atomic) — 8 модульних + 14 властивостей + 10 регресійних. Попарна неперетинність 5 варіантів MemoryOrdering + ін'єктивність канонічного токена `name()` + закони Eq. Однопотоковий цикл load/store/fetch_add для AtomicInt/AtomicBool у регресійному наборі. Жива конкуренція атоміків відкладена до `vcs/specs/L2-standard/sync/atomic/`. |
| `mutex.vr` | **partial** | [core-tests/sync/mutex](https://github.com/verum-lang/verum/tree/main/core-tests/sync/mutex) — конструювання та перевірки стану отруєння не встановлюють час життя охоронця. Див. обмеження бекендів нижче. |
| `rwlock.vr` | **partial** | Джерело визначає пріоритет записувача, відновлення після отруєння та окремі черги очікування. Конкурентне передавання охоронця все ще потребує наскрізної перевірки під час виконання. [Аудит RwLock](https://github.com/verum-lang/verum/tree/main/core-tests/sync/rwlock) |
| `semaphore.vr` | **stable** | [core-tests/sync/semaphore](https://github.com/verum-lang/verum/tree/main/core-tests/sync/semaphore) — 15 модульних + 8 властивостей + 4 регресійних. Повний послідовний цикл try_acquire / release / try_acquire_many / release_many. Подвійне збільшення add_permits (місткість І доступність) + асиметричне звуження forget_permit + зафіксована у регресії тотожність binary() ≡ new(1). Жива конкуренція на L2. |
| `condvar.vr` | **partial** | Публічний API підтримує очікування за предикатом, таймаути та відновлення охоронця. Доставка блокування має обмеження в інтерпретаторі та нативному бекенді, описані нижче. [Умовна змінна](#condvar-condition-variable) |
| `barrier.vr`   | **stable** | [core-tests/sync/barrier](https://github.com/verum-lang/verum/tree/main/core-tests/sync/barrier) — 21 модульний + 8 властивостей + 8 регресійних, з яких 15 із `@ignore` (вторинний пункт аудиту § 3.1 — та сама прогалина FFI-символу futex на Рівні 0; Phaser.register/terminate та CountDownLatch.count_down до нуля торкаються futex_wait/wake). Живий шлях (Barrier.new + аксесори + форма BarrierWaitResult + Default + Phaser.new + атомарні аксесори + CountDownLatch.new + швидкий шлях із нульовим лічильником) увесь GREEN. Живе багатопотокове рандеву + шляхи futex на L2. |
| `waitgroup.vr` | **partial** | [core-tests/sync/waitgroup](https://github.com/verum-lang/verum/tree/main/core-tests/sync/waitgroup) — 9 модульних + 7 властивостей + 4 регресійних. **§A закрито в цьому раунді**: таблиця дескрипторів інтерпретатора Рівня 0 у `crates/verum_vbc/src/interpreter/waitgroup.rs` замінює неактивні заглушки. **§B закрито в цьому раунді**: перехоплення `"add"` із ухилом під Duration на отримувачах Int у `method_dispatch.rs:4059` видалено — воно спрацьовувало для будь-якого розпакованого отримувача-запису з одним полем. Живі конкурентні wait()+done() на L2. |
| `once.vr`      | **stable** | [core-tests/sync/once](https://github.com/verum-lang/verum/tree/main/core-tests/sync/once) — 6 модульних + 11 властивостей + 6 регресійних. Матриця попарної неперетинності 4 варіантів OnceState + канонічні токени `name()` ("New" / "InProgress" / "Done" / "Poisoned") + рефлексивність / нерівність Eq. Живі багатопотокові Once.call_once / call_once_force на L2. |
| `mod.vr`       | **stable** | [core-tests/sync/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sync/mod) — 16 модульних + 8 регресійних. Розв'язання реекспортів верхнього рівня + еквівалентність прямих підмодулів (Mutex / RwLock / MemoryOrdering / OnceState розв'язуються ідентично через шляхи `core.sync.X` та `core.sync.<sub>.X`) + розв'язання курованої прелюдії (Mutex / MutexGuard / RwLock / AtomicInt / AtomicBool / Send / Sync). |

Джерелом істини щодо часу виконання є таблиця статусів, а не анотація
`lifecycle` у файлі: `lifecycle: Lifecycle.Theorem("v0.1")` — це *життєвий
цикл специфікації* (що обіцяє контракт); таблиця вище — *життєвий цикл
реалізації* (що середовище виконання надає наразі). Коли вони розходяться,
для викликачів істиною є таблиця.

---

## Атоміки {#atomics}

```verum
type MemoryOrdering is Relaxed | Acquire | Release | AcqRel | SeqCst;
type AtomicOrdering is MemoryOrdering;   // псевдонім для атомарних контекстів
```

`MemoryOrdering` реалізує `name() -> Text` + `Display` + `Debug` + `Eq`
— зручно для перевірок скінченного автомата:

```verum
assert_eq(o, MemoryOrdering.Acquire);
assert_eq(o.name(), "Acquire");
```

### Атомарні цілочислові типи {#atomic-integer-types}

`AtomicInt`, `AtomicU8`, `AtomicU16`, `AtomicU32`, `AtomicU64` та
`AtomicBool` надають операції над скалярними значеннями. Доступні
операції залежать від типу значення.

```verum
A.new(value) -> A
a.load(order) -> V
a.store(value, order)
a.swap(value, order) -> V
a.compare_exchange(current, new, success_order, failure_order) -> Result<V, V>
a.fetch_add(delta, order) -> V
a.fetch_sub(delta, order) -> V
a.fetch_and(mask, order)  / fetch_or  / fetch_xor       // побітові
a.fetch_max(value, order) / fetch_min                   // монотонні
a.get_mut() -> &mut V                                   // унікальний доступ
a.into_inner() -> V                                     // поглинає значення
```

Для `AtomicU16` методи `swap`, `fetch_add`, `fetch_sub`, `fetch_and` і
`fetch_or` повертають попереднє 16-бітне значення. Додавання та
віднімання виконуються за модулем 65 536. Успішний `compare_exchange`
повертає попереднє значення в `Ok`. Невдале порівняння повертає
спостережене значення в `Err` і залишає лічильник незмінним. Кожна
операція звертається до адресованого лічильника.

### Бар'єр пам'яті {#memory-fence}

```verum
fence(order)              // окремий бар'єр (mfence/lfence/sfence на x86_64;
                          // варіанти dmb на aarch64)
compiler_fence(order)     // запобігає лише перевпорядкуванню компілятором
```

### Посібник з упорядкування {#ordering-guide}

| Упорядкування | Коли використовувати |
|---|---|
| `Relaxed` | лічильники, статистика — міжпотокове впорядкування не потрібне |
| `Acquire` | читання, що має бачити попередні записи `Release` (бік захоплення блокування) |
| `Release` | запис, що публікує попередні записи (бік звільнення блокування) |
| `AcqRel`  | операція читання-модифікації-запису, що одночасно захоплює та звільняє |
| `SeqCst`  | повний порядок для всіх операцій `SeqCst` (найсуворіший; використовуйте, коли сумніваєтеся) |

### Володіння в купі та атомарні вказівники {#heap-ownership-and-atomic-pointers}

`AtomicPtr.null()` створює порожній слот адреси. `Heap.new(value)` створює
власника для алокованого значення.

```verum
let slot: AtomicPtr<Int> = AtomicPtr.null();
assert(slot.is_null());
let owner: Heap<Int> = Heap.new(42);
assert_eq(*owner, 42);
```

`AtomicPtr.compare_exchange` приймає очікувану адресу та адресу заміни,
обидві типу `&unsafe T`. Успішний обмін публікує адресу. Викликач
повинен утримувати алокацію живою, доки всі читачі не завершать роботу.
Повернення алокації через `Heap.from_raw(raw)` може завершитися в
інтерпретаторі розіменуванням null у `AllocationHeader.load_generation`,
навіть якщо `raw` отримано безпосередньо з `Heap.new(42).into_raw()`.

---

## `Mutex<T>` {#mutex}

```verum
Mutex.new(value: T) -> Mutex<T>

let r = m.lock();                        // -> LockResult<MutexGuard<T>>
let r = m.try_lock();                    // -> TryLockResult<MutexGuard<T>>

m.is_poisoned() -> Bool
m.poison()           // рекомендаційне — явне (не спричиняється панікою; див. аудит §3.2)
m.clear_poison()
m.is_locked() -> Bool                    // наближено (best-effort)

m.get_mut() -> LockResult<&mut T>        // унікальне запозичення, без блокування
m.into_inner() -> LockResult<T>          // поглинає м'ютекс
```

`MutexGuard<T>` реалізує `Deref<Target=T>` + `DerefMut`. Його контракт —
утримувати блокування до знищення охоронця та звільняти його при
знищенні.

**Відоме обмеження:** цей контракт часу життя ще не є надійним в
жодному з бекендів. Інтерпретатор може повідомляти про розблокований
м'ютекс, поки його охоронець ще перебуває в області видимості; нативне
очищення охоронця може не звільнити блокування при виході з області
видимості. Не покладайтеся на наведений нижче цільовий шаблон виходу з
області видимості як на верифіковану гарантію синхронізації.

```verum
{
    let mut g = config.lock().unwrap_or_else(|p| p.into_inner());
    g.apply(update);
}   // очікувана точка звільнення; див. обмеження часу життя вище
```

### Отруєння у Verum є рекомендаційним {#poisoning-is-advisory-in-verum}

На відміну від Rust, Verum НЕ виконує автоматичного отруєння при паніці
під час знищення охоронця — мова ще не надає предиката «зараз
відбувається розмотування стека». Викликачі, які виявляють неузгоджений
стан під час утримання охоронця, ПОВИННІ явно викликати `mutex.poison()`
перед збудженням помилки. Задокументовано у `core/sync/mutex.vr:91-104`;
зафіксовано в [наборі регресійних тестів](https://github.com/verum-lang/verum/tree/main/core-tests/sync/mutex/regression_test.vr).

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

Кілька читачів можуть утримувати блокування одночасно. Записувачу
потрібен ексклюзивний доступ. Щойно читач помічає записувача в черзі,
він очікує, доки не зможе отримати охоронця без затримки цього
записувача. Останній читач пробуджує одного записувача, що очікує.
Записувач звільняє блокування й сигналізує обом чергам, щоб допустимі
читачі могли продовжити разом. Планувальник визначає, як довго очікує
конкретний записувач.

Успішне захоплення повертає охоронця. Отруєне захоплення повертає
помилку, що містить охоронця. Використовуйте `into_inner()` на помилці
отруєння, щоб оглянути або виправити захищене значення. `try_read()` і
`try_write()` повертають `WouldBlock` за конкуренції. [Реалізація RwLock](https://github.com/verum-lang/verum/blob/main/core/sync/rwlock.vr)

---

## `Once` — одноразова ініціалізація {#once-one-time-initialisation}

`Once.call_once(f)` запускає один синхронний ініціалізатор. Викликач,
який приходить під час ініціалізації, чекає на її завершення. Викликач,
який бачить завершений `Once`, повертається негайно. `state()` повертає
`OnceState.New`, `InProgress`, `Done` або `Poisoned`.

Якщо ініціалізатор панікує, викликач отримує паніку, а наступний
`call_once` повідомляє, що комірка отруєна. `call_once_force` може
захопити отруєну комірку й запустити відновлювальний ініціалізатор.
`try_call_once` також приймає ініціалізатор, що повертає `Result`.
Повернення `Err(e)` передає помилку назад викликачу й залишає комірку
доступною для ще однієї спроби.

`OnceLock<T>` зберігає значення, створене ініціалізатором-переможцем.
`get()` повертає `Maybe<&T>`. Використовуйте `get_or_init(f)`, щоб
позичити збережене значення або спершу ініціалізувати його. Запозичення
має завершитися до того, як `take(&mut self)` винесе значення назовні й
знову зробить слот доступним.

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

`set(value)` повертає `Ok(())`, коли встановлює значення.
`try_get_or_set(value)` повертає `Ok(&T)` викликачу-переможцю. Обидва
повертають передане викликачем значення в `Err(value)`, якщо слот уже
ініціалізовано. `get_or_try_init(f)` залишає слот доступним, коли
ініціалізатор повертає помилку. Після паніки ініціалізатора ексклюзивний
`take()` очищує отруєння.

На macOS конкуруючі виклики `set` і `try_get_or_set` можуть публікувати
ціле число, яке потім кожен потік читає через `get()`. Нативна
компіляція досі може відхиляти виклик через узагальнений ініціалізатор.
Прокидання запозиченого запису через обгортку також може зазнавати збою,
коли викликач читає поле. [Покриття середовища виконання](./runtime.md#submodule-status-overview)

---

## `Semaphore` — підрахунок дозволів {#semaphore-counting-permits}

```verum
Semaphore.new(permits: Int)
Semaphore.binary()                       // псевдонім для new(1)

sem.acquire()                            // блокує через futex до появи дозволу
sem.try_acquire() -> Bool                // без блокування
sem.acquire_many(n) / try_acquire_many(n) -> Bool

sem.release() / sem.release_many(n)
sem.acquire_guard() -> SemaphoreGuard    // RAII

sem.available_permits() -> Int           // обмежено знизу нулем
sem.max_permits() -> Int
sem.add_permits(n)                       // збільшує місткість І доступність
sem.forget_permit()                      // незворотно зменшує місткість
```

`SemaphoreGuard` звільняє утримувані дозволи при знищенні.

### Обґрунтування впорядкування для уникнення втрачених пробуджень {#missed-wakeup-ordering-rationale}

`acquire()` / `acquire_many()` використовують упорядкування `Release` для
`waiters.fetch_add`, щоб реєстрація очікувача синхронізувалася-з
(`synchronises-with`) читанням `Acquire` у `release()` / `release_many()` /
`add_permits()`. Із `Relaxed` конкурентний звільнювач міг би прочитати
`waiters == 0` до того, як інкремент очікувача стане видимим, і
пропустити `futex_wake`. Див. `core/sync/semaphore.vr:78-87`.

---

## `Condvar` — умовна змінна {#condvar-condition-variable}

```verum
Condvar.new()
cv.wait(mutex_guard) -> LockResult<MutexGuard<T>>
cv.wait_timeout(guard, timeout_ns) -> LockResult<(MutexGuard<T>, Bool)>
cv.wait_while(guard, predicate) -> LockResult<MutexGuard<T>>

cv.notify_one()                          // безумовно — без перевірки `if waiters > 0`
cv.notify_all()
cv.waiter_count() -> Int
```

Очікувач фіксує 32-бітну послідовність, утримуючи м'ютекс, звільняє
охоронця і паркується, якщо послідовність досі збігається. Кожне
сповіщення збільшує послідовність перед пробудженням очікувачів. Це
також покриває випадок виробника, що звільняє м'ютекс предиката перед
сповіщенням. `wait_while` перевіряє предикат під повторно захопленим
м'ютексом після кожного пробудження.

`wait_timeout` повертає повторно захопленого охоронця та прапорець
таймауту. Недодатна тривалість вимагає негайного повторного захоплення.
Отруєний м'ютекс повертає `PoisonError`, що несе охоронця та прапорець
таймауту.

Інтерпретатор порівнює послідовність і реєструє очікувача під одним
блокуванням черги. Пробудження порожньої адреси повертає нуль. Широкомовне
сповіщення досягає лише потоків, зареєстрованих за цією адресою.
Зворотний виклик `ThreadBuilder.spawn`, що викликає `Mutex.lock` або
`Condvar.notify_one`, може бути відхилений, оскільки компілятору
бракує доказів синхронних властивостей для імпортованого методу. Нативне
блокування також залежить від очищення охоронця та реалізації futex на
цільовій платформі. Нативний генератор futex створює операції Darwin
без вибору цільової ОС. [Реалізація паркування в інтерпретаторі](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/interpreter/dispatch_table/handlers/ffi_extended.rs) · [Нативна реалізація futex](https://github.com/verum-lang/verum/blob/main/crates/verum_codegen/src/llvm/platform_ir.rs)

```verum
// `producer_consumer_pair<T>(initial: T) -> (Mutex<T>, Condvar)` приймає
// будь-що, що потрібно захистити. Окремого `Queue` у бібліотеці немає —
// двобічною чергою є `Deque`.
let (mu, cv) = producer_consumer_pair(Deque.new());
// Виробник
{
    let mut q = mu.lock().unwrap_or_else(|p| p.into_inner());
    q.push_back(msg);
    cv.notify_one();
}
// Споживач
{
    let mut q = mu.lock().unwrap_or_else(|p| p.into_inner());
    q = cv.wait_while(q, |q| q.is_empty()).unwrap();
    let msg = q.pop_front().unwrap();          // FIFO: front, не back
}
```

---

## `Barrier` — рандеву N потоків {#barrier-n-thread-rendezvous}

```verum
Barrier.new(n: Int)
barrier.wait() -> BarrierWaitResult       // is_leader: рівно один на синхронізацію
barrier.num_threads() -> Int
barrier.waiting_count() -> Int            // наближено
barrier.generation() -> Int               // збільшується на кожному проході
```

`Barrier` є багаторазовим — `generation` збільшується щоразу, коли
прибувають усі N потоків, і бар'єр скидається, щоб прийняти наступну
партію.

### `Phaser` — багаторазовий бар'єр із динамічною кількістю учасників та завершенням {#phaser-reusable-growable-terminable-barrier}

```verum
Phaser.new(initial_parties: Int)
phaser.register() -> Int                  // повертає поточну фазу
phaser.arrive_and_await() -> Int          // повертає щойно завершену фазу
phaser.arrive_and_deregister() -> Int

phaser.get_phase() / get_registered_parties() / get_arrived_parties()
phaser.is_terminated() -> Bool
phaser.terminate()
```

**Упаковане кодування стану** (див. `core/sync/barrier.vr:262-298`):

```
Біти 0-15:  parties (≤ 0xFFFF)
Біти 16-31: arrived (≤ 0xFFFF)
Біти 32-61: phase (30 бітів = ~1.07 мільярда фаз)
Біт  62:    terminated
Біт  63:    UNUSED (знаковий біт — історично містив terminated, що
            непомітно спотворювало декодування фази через арифметичний зсув
            праворуч; тепер прапорець живе у біті 62)
```

Перехід фази за конкурентних `register` / `arrive_and_await`
використовує цикл CAS, який ПОВИНЕН зберігати `TERMINATED_BIT` — його
втрата непомітно скасовує завершення phaser на наступному прибутті.
Той самий клас втрати даних, що й у виправленні `arrive_and_deregister`;
обидва зафіксовані в
[core-tests/sync/barrier/regression_test.vr](https://github.com/verum-lang/verum/tree/main/core-tests/sync/barrier/regression_test.vr).

### `CountDownLatch` — одноразовий бар'єр зворотного відліку {#countdownlatch-single-use-count-down-barrier}

```verum
let latch = CountDownLatch.new(N);
for _ in 0..N {
    spawn { do_work(); latch.count_down(); };
}
latch.wait_for_zero();
latch.wait_for_zero_timeout(timeout_ns) -> Bool
```

`wait_for_zero_timeout` циклічно перевіряє предикат під м'ютексом,
перераховуючи `remaining_ns` відносно абсолютного монотонного дедлайну
на кожній ітерації. Хибні пробудження мають повторно перевіряти
предикат, а не повідомляти про таймаут. Див.
`core/sync/barrier.vr::CountDownLatch.wait_for_zero_timeout`.

---

## `WaitGroup` — бар'єр завершення завдань у стилі Go {#waitgroup-go-style-task-completion-barrier}

```verum
let wg = WaitGroup.new();
for item in items {
    wg.add(1);
    spawn { work(item); wg.done(); };
}
wg.wait();                                // блокує до counter == 0
wg.try_wait() -> Bool                     // без блокування
```

### Таблиця дескрипторів інтерпретатора Рівня 0 {#tier-0-interpreter-handle-table}

Інтерпретатор у `crates/verum_vbc/src/interpreter/waitgroup.rs` надає
реальну потокобезпечну таблицю дескрипторів для `WaitGroup`. До
виправлення інтринсики (`__waitgroup_new_raw`, `__waitgroup_add_raw`,
`__waitgroup_done_raw`, `__waitgroup_wait_raw`,
`__waitgroup_try_wait_raw`, `__waitgroup_destroy_raw`) були неактивними
заглушками, які завжди повертали 0/1 — кожен тест відповідності
непомітно проходив на неправильному стані лічильника (`try_wait`
повертав `true` навіть для неспорожнілої групи). Таблиця дескрипторів
виділяє свіжі, монотонно зростаючі дескриптори для кожного `new()`,
відстежує лічильник для кожної WG під `Mutex` та обмежує `done()` на
спорожнілому лічильнику (замість переповнення вниз).

### Видалено перехоплення `"add"` для запису з одним полем {#single-field-record-add-intercept-removed}

У `crates/verum_vbc/src/interpreter/dispatch_table/handlers/method_dispatch.rs:4059`
існувало перехоплення `"add"` з ухилом під Duration, що спрацьовувало
для будь-якого отримувача `is_int()` і обчислювало `v + other`. У
поєднанні з оптимізацією розпакування записів з одним полем у Verum це
призводило до того, що `WaitGroup { handle: Int }.add(delta)` непомітно
пропускав виклик базового інтринсика `__waitgroup_add_raw` і повертав
голе `handle + delta` — псуючи кожен тест відповідності, що очікував
інкременту лічильника. Перехоплення видалено; `Add.add` для Duration і
надалі диспетчеризується через своє тіло на боці Verum + інтринсик
`time_duration_add`. Та сама поверхня дефекту, що й в
[аудиті розпакування запису Duration](https://github.com/verum-lang/verum/tree/main/core-tests/time/duration/audit.md#section-g).

---

## `Send` і `Sync` {#send-and-sync}

Маркерні протоколи, імпортовані з `core.base.protocols`. Автоматично
виводяться для примітивів, `Heap<T>`, `Shared<T>`, `List<T>`, `Map<K,V>`,
`Set<T>`, `Channel<T>`, `Mutex<T>`, `Maybe<T>`, `Result<T,E>`,
`AtomicInt`, `AtomicBool` за відповідних обмежень `T: Send` / `T: Send + Sync`.

```verum
type Send is protocol {};      // значення можна передавати між потоками
type Sync is protocol {};      // &T можна спільно використовувати між потоками
```

### Таблиця автоматичного виведення {#auto-derivation-table}

| Тип | `Send`, коли | `Sync`, коли |
|---|---|---|
| примітиви (Int / Float / Bool / Byte / Char / Text) | завжди | завжди |
| `Heap<T>` | `T: Send` | `T: Send + Sync` |
| `Shared<T>` | `T: Send + Sync` | `T: Send + Sync` |
| `List<T>` / `Set<T>` | `T: Send` | `T: Send + Sync` |
| `Map<K, V>` | `K: Send, V: Send` | `K: Send + Sync, V: Send + Sync` |
| `Channel<T>` | `T: Send` | `T: Send` |
| `Mutex<T>` | `T: Send` | `T: Send` (блокування гарантує виключний доступ) |
| `Maybe<T>` / `Result<T, E>` | усі елементи Send | усі елементи Send + Sync |
| `AtomicInt` / `AtomicBool` | завжди | завжди |

### Відмова від автоматичного виведення {#opting-out}

```verum
type MyType<T>: !Sync = ...;             // в узагальненому обмеженні
fn requires_not_sync<T: !Sync>(x: T) { ... }
```

---

## Прелюдія {#prelude}

```verum
public module prelude {
    public mount super.{Mutex, MutexGuard, RwLock, AtomicInt, AtomicBool, Send, Sync};
}
```

Додайте до свого файлу через:

```verum
mount core.sync.*;              // підмодуля `prelude` немає — `mod.vr`
                                // реекспортує 35 імен напряму
```

---

## Перехресні посилання {#cross-references}

- **[base → Cell/RefCell](/uk/docs/stdlib/base)** — непотокобезпечні еквіваленти (мутація без блокування).
- **[async](/uk/docs/stdlib/async)** — виконавець, що забезпечує роботу асинхронних блокувань.
- **[intrinsics](/uk/docs/stdlib/intrinsics)** — `atomic_load_*`, `atomic_store_*`, `atomic_cas_*`, `atomic_fetch_*`, `fence`, `futex_wait`, `futex_wake`, `spinlock_*`.
- **[runtime](/uk/docs/stdlib/runtime)** — початкове завантаження глобального контексту середовища виконання (використовує `Once`).
