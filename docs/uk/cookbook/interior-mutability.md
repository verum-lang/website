---
title: Внутрішня змінюваність
description: Зміна даних через незмінне посилання — Cell, RefCell, OnceCell, LazyCell, Atomics, Mutex, RwLock, OnceLock.
locale: "uk"
canonicalId: "cookbook/interior-mutability"
canonicalSha256: "9e990ef99d57eeb6"
slug: "/uk/docs/cookbook/interior-mutability"
---

# Внутрішня змінюваність {#interior-mutability}

Іноді потрібно змінювати стан через `&T` — кеші, лінива
ініціалізація, підрахунок посилань, мемоїзація та епізодичний
спільний змінюваний стан. Verum надає комірку для кожного сценарію.

Золоте правило: **віддавайте перевагу звичайному володінню; використовуйте
комірку лише тоді, коли не можете без неї обійтися**. Внутрішня
змінюваність — це добровільний відступ від звичних правил незмінності, і
кожен такий відступ додає когнітивних та обчислювальних витрат.

## Швидкий старт {#quick-start}

Змінюйте спільний стан через `&self`, поєднуючи `AtomicInt` для лічильників без
блокувань, `Mutex<T>` для захищених оновлень та `OnceLock<T>` для одноразової
конфігурації:

```verum
mount core.sync.atomic.{AtomicInt, MemoryOrdering};
mount core.sync.mutex.{Mutex};
mount core.sync.once.{OnceLock};

type MetricsState is {
    requests: AtomicInt,
    active: Mutex<Int>,
    env: OnceLock<Text>,
};

implement MetricsState {
    fn new() -> MetricsState {
        MetricsState {
            requests: AtomicInt.new(0),
            active: Mutex.new(0),
            env: OnceLock.new(),
        }
    }

    fn record_hit(&self) {
        self.requests.fetch_add(1, MemoryOrdering.SeqCst);
        let mut guard = self.active.lock().unwrap();
        *guard += 1;
    }
}

fn main() {
    let state = MetricsState.new();
    assert(state.env.set("production").is_ok());
    assert(state.env.set("staging").is_err());

    state.record_hit();
    state.record_hit();
    assert_eq(state.requests.load(MemoryOrdering.SeqCst), 2);
    assert_eq(*state.active.lock().unwrap(), 2);
    assert_eq(*state.env.get().unwrap(), "production");
    print(f"interior ok: env={*state.env.get().unwrap()}, reqs={state.requests.load(MemoryOrdering.SeqCst)}");
}
```

## Матриця рішень {#decision-matrix}

| Комірка                     | Sync? | Коли використовувати                                              |
|-----------------------------|-------|-------------------------------------------------------------------|
| `Cell<T>`                   | Ні    | `T: Clone`, однопотоково, заміна значення.                        |
| `RefCell<T>`                | Ні    | Однопотоково, запозичення перевіряються під час виконання.        |
| `OnceCell<T>`               | Ні    | Однопотоково, **одноразовий запис**.                              |
| `LazyCell<T>`               | Ні    | Однопотоково, ініціалізація при першому доступі.                  |
| `AtomicInt`, `AtomicU64`, … | Так   | Багатопотоково, скаляр примітивного типу або сирий вказівник.     |
| `Mutex<T>`                  | Так   | Багатопотоково, будь-яке `T: Send`; один утримувач водночас.      |
| `RwLock<T>`                 | Так   | Багатопотоково, переважно для читання.                            |
| `OnceLock<T>`               | Так   | Багатопотоково, одноразовий запис.                                |

## `Cell<T>` — заміна значення {#cell-value-replacement}

```verum
mount core.base.cell.Cell;

type Counter is { n: Cell<Int> };

implement Counter {
    public fn new() -> Counter { Counter { n: Cell.new(0) } }

    public fn inc(&self) { self.n.set(self.n.get() + 1); }
    public fn get(&self) -> Int { self.n.get() }
}
```

Зверніть увагу на `inc(&self)` — приймає спільне посилання, а не `&mut`.
Методи `get`, `set`, `replace`, `update` і `swap` у `Cell` працюють через
`&self`, оскільки саме ця комірка забезпечує виняток.

**`T` має реалізовувати `Clone`** для операцій `Cell<T>` (`.get()`
повертає клоноване значення). Коли потрібно перемістити значення `Default`
назовні та змінити його без клонування, використовуйте `.take()` (замінює
значення комірки на `T.default()`) і відновіть його через `.set()`:

```verum
let mut v: Text = cell.take();            // переміщує назовні, залишає ""
process(&mut v);
cell.set(v);                              // відновлення
```

## `RefCell<T>` — перевірка запозичень під час виконання {#refcell-runtime-borrow-check}

```verum
mount core.base.cell.RefCell;

type Notes is { entries: RefCell<List<Text>> };

implement Notes {
    public fn new() -> Notes { Notes { entries: RefCell.new(List.new()) } }

    public fn add(&self, note: Text) {
        self.entries.borrow_mut().push(note);     // панікує при конкурентному запозиченні
    }
    public fn count(&self) -> Int {
        self.entries.borrow().len()
    }
    public fn snapshot(&self) -> List<Text> {
        self.entries.borrow().clone()
    }
}
```

`RefCell` забезпечує правило **одного `borrow_mut` або багатьох `borrow`**
під час виконання. Порушення спричиняє паніку. Тримайте області
запозичень короткими; звільняйте явно за потреби:

```verum
let mut r = cell.borrow_mut();
// ... оновлюємо r ...
drop(r);
// ... наступне запозичення тепер дозволене ...
```

Непанікуючі альтернативи:

```verum
match notes.entries.try_borrow_mut() {
    Result.Ok(mut w) => { w.push(note); }
    Result.Err(_)    => log("contended"),
}
```

## `OnceCell<T>` — одноразова ініціалізація {#oncecell-initialise-once}

```verum
mount core.base.cell.OnceCell;
mount core.base.env;

type LogSettings is {
    level: OnceCell<LogLevel>,
};

implement LogSettings {
    public fn new() -> LogSettings {
        LogSettings { level: OnceCell.new() }
    }

    public fn level(&self) -> LogLevel {
        self.level.get_or_init(|| {
            env.var_opt(&"LOG_LEVEL")
                .and_then(|s| LogLevel.parse(&s).ok())
                .unwrap_or(LogLevel.Info)
        })
    }
}
```

`.get_or_init(|| ...)` ідемпотентний — ініціалізатор виконується
щонайбільше один раз, результат кешується, а метод повертає `T` за
значенням (вимагає `T: Clone`). Для потокобезпечних глобальних значень або
ініціалізації, що може зазнати невдачі, використовуйте `OnceLock<T>`
(`core.sync.once`).

### Операції `OnceCell` {#oncecell-operations}

- `.set(v)` — записує, якщо не ініціалізовано; повертає `Result.Ok(())`,
  або `Result.Err(v)`, якщо вже встановлено.
- `.get()` — повертає `Maybe<T>` (клонуючи, коли ініціалізовано; `T: Clone`).
- `.get_or_init(|| compute())` — ініціалізує, якщо порожньо, та повертає
  `T` за значенням (`T: Clone`).
- `.take()` — видобуває `Maybe<T>` і скидає комірку в порожній стан (`T: Clone`).

`OnceCell` не надає `get_or_try_init`. Коли ініціалізація може зазнати
невдачі і вам потрібен `Result<&T, E>`, використовуйте
`core.sync.once.OnceLock.get_or_try_init`.

## `LazyCell<T>` — лінива ініціалізація з кешуванням {#lazycell-lazy-cached}

```verum
mount core.base.cell.LazyCell;

type Config is { data: LazyCell<Data> };

implement Config {
    public fn new() -> Config {
        Config { data: LazyCell.new(|| load_config_from_disk()) }
    }

    // Клон за значенням (вимагає Data: Clone):
    public fn get(&self) -> Data { self.data.force() }

    // Запозичення за посиланням через Deref (не вимагає Clone):
    public fn as_ref(&self) -> &Data { &*self.data }
}
```

Подібно до `OnceCell.get_or_init`, але ініціалізатор вбудований у саму
комірку. `force()` повертає `T` за значенням (`T: Clone`); розіменування
(`*cell` / `&*cell`) примушує обчислення при першому доступі та
запозичує `&T` на місці без вимоги `Clone`.

## Потокобезпечні аналоги (`core.sync`) {#thread-safe-equivalents-core-sync}

```verum
mount core.base.memory.Shared;
mount core.sync.{AtomicU64, MemoryOrdering, Mutex, RwLock};
mount core.sync.once.OnceLock;

// Однопотоковий Cell<UInt64>  →  багатопотоковий AtomicU64
static HITS: AtomicU64 = AtomicU64.new(0);
HITS.fetch_add(1, MemoryOrdering.Relaxed);

// Однопотоковий RefCell<T>    →  багатопотоковий Mutex<T>
let state = Shared.new(Mutex.new(State.default()));

// Однопотоковий OnceCell<T>   →  багатопотоковий OnceLock<T>
static CONFIG: OnceLock<Config> = OnceLock.new();
let cfg: &Config = CONFIG.get_or_init(|| load_config());

// Спільний стан переважно для читання → RwLock<T>
let cache = Shared.new(RwLock.new(Map<Text, Value>.new()));
```

Форми API навмисно дзеркальні — код переходить від однопотокового до
багатопотокового шляхом заміни типів із `core.base.cell` на їхніх
відповідників із `core.sync`.

## Атомарні операції {#atomics}

Атомарні операції примітивного розміру проходять через типи у
`core.sync.atomic`:

```verum
mount core.sync.atomic.{
    AtomicInt,     // 64-бітний знаковий Int
    AtomicU8,      // 8-бітний беззнаковий Byte
    AtomicU16,     // 16-бітний беззнаковий UInt16
    AtomicU32,     // 32-бітний беззнаковий UInt32
    AtomicU64,     // 64-бітний беззнаковий UInt64
    AtomicBool,    // Bool
    AtomicPtr,     // сирий вказівник (&unsafe T)
    MemoryOrdering,
};
```

API:

```verum
counter.fetch_add(1, MemoryOrdering.Relaxed);
let _ = counter.compare_exchange(
    old,
    new,
    MemoryOrdering.AcqRel,
    MemoryOrdering.Acquire,
);
flag.store(true, MemoryOrdering.Release);
let v = flag.load(MemoryOrdering.Acquire);
```

Порядки пам'яті — `Relaxed`, `Acquire`, `Release`, `AcqRel`,
`SeqCst` — відповідають моделі C++. Використовуйте `SeqCst`, якщо не
знаєте, який порядок вам потрібен; це консервативний вибір.

## `Mutex<T>` — один утримувач, багато споживачів {#mutex-single-holder-multi-consumer}

```verum
mount core.base.memory.Shared;
mount core.sync.Mutex;

let cache = Shared.new(Mutex.new(Map<Text, Int>.new()));

fn record(key: Text, value: Int, cache: &Shared<Mutex<Map<Text, Int>>>) {
    let mut guard = cache.get().lock().unwrap();
    guard.insert(key, value);
}                                           // охоронець знищується, блокування знімається
```

`core.sync.Mutex` є **синхронним блокуванням на базі OS futex**. `lock()`
блокує потік виклику, доки блокування не стане доступним, і повертає
`LockResult<MutexGuard<T>>` (`Result<MutexGuard<T>, PoisonError<MutexGuard<T>>>`).
Використовуйте `try_lock()` для неблокувальної спроби. Тримайте критичні
секції короткими та ніколи не утримуйте `MutexGuard` через точку `.await`;
для стану, який має залишатися заблокованим під час асинхронної роботи,
використовуйте актора поверх каналу (див.
[Спільний доступ до стану між завданнями](/uk/docs/cookbook/shared-state)).

### Отруєння {#poisoning}

`Mutex` несе рекомендаційний прапорець отруєння. Виклик `mutex.poison()`
позначає блокування як отруєне, тож подальші виклики `lock()` і
`try_lock()` повертають `Result.Err(PoisonError)` (що переносить охоронця
через `.into_inner()`, `.get_ref()` або `.get_mut()`), доки не буде
викликано `mutex.clear_poison()`. `MutexGuard.drop` не отруює блокування
автоматично при розмотуванні паніки; викликачі, що виявляють
неузгоджений стан перед панікою або перериванням операції, повинні явно
викликати `mutex.poison()`.

## `RwLock<T>` — багато читачів, один записувач {#rwlock-many-readers-one-writer}

```verum
mount core.base.memory.Shared;
mount core.sync.RwLock;

type SettingsStore is {
    entries: Shared<RwLock<Map<Text, Text>>>,
};

implement SettingsStore {
    public fn new() -> SettingsStore {
        SettingsStore { entries: Shared.new(RwLock.new(Map.new())) }
    }

    public fn get(&self, key: &Text) -> Maybe<Text> {
        let guard = self.entries.get().read().unwrap();
        guard.get(key.clone())
    }

    public fn set(&self, key: Text, value: Text) {
        let mut guard = self.entries.get().write().unwrap();
        guard.insert(key, value);
    }
}
```

Як і `Mutex.lock()`, `RwLock.read()` і `RwLock.write()` є синхронними та
повертають `LockResult<RwLockReadGuard<T>>` і
`LockResult<RwLockWriteGuard<T>>`. Одночасно можуть співіснувати багато
охоронців читання, тоді як охоронець запису є ексклюзивним.
`core.sync.RwLock` використовує справедливість із пріоритетом записувача,
тож вхідні читачі поступаються, коли в черзі стоїть записувач.

## Заміна цілих значень — стан із переважанням читання {#swapping-whole-values-read-heavy-state}

:::caution{title="AtomicArc<T> не існує"}
`core.sync.atomic` надає `AtomicBool`, `AtomicInt`, `AtomicU8`,
`AtomicU16`, `AtomicU32`, `AtomicU64` та `AtomicPtr<T>` — скалярні
комірки та сирий вказівник. Спільного вказівника з атомарною заміною немає,
тож немає й шляху читання без очікування (wait-free) для цілого значення.
:::

Бібліотека надає `RwLock<Shared<T>>`: читачі спільно читають, записувач
замінює дескриптор, і старе значення лишається живим, доки хоча б один
читач усе ще утримує свій `Shared<T>`.

```verum
mount core.base.memory.Shared;
mount core.sync.RwLock;

let config = RwLock.new(Shared.new(Config.default()));

// Читач — спільний доступ і дешево, хоча й не wait-free:
{
    let snapshot = config.read().unwrap().clone(); // клонуємо дескриптор Shared, а не Config
    process(&snapshot);
}

// Записувач — рідко, замінює весь дескриптор:
let fresh = load_config();
*config.write().unwrap() = Shared.new(fresh);
```

Клонування `Shared` усередині охоронця читання та негайне знищення
охоронця і є головною ідеєю: робота в `process` тоді виконується поза
блокуванням, тож повільний читач не блокує записувача.

## Підводні камені {#pitfalls}

### Два `borrow_mut` на `RefCell` {#two-borrowmut-on-refcell}

```verum
let r = cell.borrow_mut();
let q = cell.borrow_mut();       // ПАНІКА — друге змінюване запозичення
```

Тримайте області запозичень короткими; завершуйте їх (`drop(r);`) перед
наступним `borrow_mut`. Або перебудуйте код, щоб уникнути вкладеної
мутації взагалі.

### Утримання охоронця `Mutex` через `.await` {#holding-a-mutex-guard-across-await}

```verum
// НЕ РОБІТЬ ТАК — утримує синхронне блокування ОС через точку призупинення async
let mut guard = cache.get().lock().unwrap();
let value = fetch_value(&url).await?;
guard.insert(key, value);
```

Це зупиняє всіх інших викликачів, доки не завершиться ввід-вивід, і може
призвести до взаємоблокування робочого потоку. Перебудуйте код так, щоб
обчислення відбувалися поза блокуванням:

```verum
let value = fetch_value(&url).await?;
cache.get().lock().unwrap().insert(key, value);
```

### `Cell` для великих або не-`Clone` типів {#cell-for-large-or-non-clone-types}

`Cell<T>` вимагає `T: Clone`, і `.get()` клонує збережене значення під
час кожного читання. Для великих структур або типів без `Clone` віддавайте
перевагу `RefCell<T>`, щоб читачі могли запозичувати `&T` на місці без
клонування.

### Паніка в ініціалізаторі `OnceLock` проти повернення `Err` {#oncelock-initialiser-panicking-vs-returning-err}

Якщо замикання, передане в `OnceLock.get_or_init`, панікує, базовий
`Once` переходить у `OnceState.Poisoned`, і подальші виклики `get_or_init`
панікують із повідомленням `"Once initializer panicked"`. Лише
ексклюзивний доступ через `OnceLock.take(&mut self)` скидає комірку в
неініціалізований стан.

Якщо ініціалізація може завершитися зворотною помилкою і ви хочете, щоб
пізніші викликачі повторили спробу, використовуйте
`OnceLock.get_or_try_init(|| ...)` та повертайте `Result.Err`: повернення
помилки скидає комірку в неініціалізований стан, тож наступний викликач
зможе спробувати знову.

## Див. також {#see-also}

- **[`stdlib/base`](/uk/docs/stdlib/base)** — `Cell`, `RefCell`,
  `OnceCell`, `LazyCell`.
- **[`stdlib/sync`](/uk/docs/stdlib/sync)** — потокобезпечні примітиви.
- **[Спільний стан](/uk/docs/cookbook/shared-state)** — стратегії
  спільного доступу між задачами.
- **[Спільне володіння](/uk/docs/cookbook/shared-ownership)** — `Shared`,
  `Weak`, `Heap`.
- **[language/memory-model](/uk/docs/language/memory-model)** —
  основи володіння, з-під яких виходить внутрішня змінюваність.
