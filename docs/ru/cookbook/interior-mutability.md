---
title: Внутренняя изменяемость
description: "Изменение через неизменяемую ссылку — Cell, RefCell, OnceCell, LazyCell, атомарные типы, Mutex, RwLock, OnceLock."
locale: "ru"
canonicalId: "cookbook/interior-mutability"
canonicalSha256: "9e990ef99d57eeb6"
slug: "/ru/docs/cookbook/interior-mutability"
---

# Внутренняя изменяемость {#interior-mutability}

Иногда требуется изменять данные через ссылку `&T` — для кэшей, ленивой
инициализации, подсчёта ссылок, мемоизации и эпизодического разделяемого
изменяемого состояния. Verum предоставляет подходящую ячейку для каждого
сценария.

Общее правило: **предпочитайте обычное владение; используйте ячейку только
тогда, когда иначе нельзя**. Внутренняя изменяемость — это явный отказ от
обычных правил неизменяемости, и каждый такой отказ добавляет когнитивные
и накладные расходы во время выполнения.

## Быстрый старт {#quick-start}

Изменяйте разделяемое состояние через `&self`, сочетая `AtomicInt` для
неблокирующих счётчиков, `Mutex<T>` для защищённых обновлений и `OnceLock<T>`
для однократно записываемой конфигурации:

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

## Матрица выбора {#decision-matrix}

| Ячейка            | Sync? | Когда использовать                                           |
|-------------------|-------|--------------------------------------------------------------|
| `Cell<T>`         | Нет   | `T: Clone`, однопоточный код, замещение значений.            |
| `RefCell<T>`      | Нет   | Однопоточный код, проверка заимствований во время выполнения.|
| `OnceCell<T>`     | Нет   | Однопоточный код, **однократная запись**.                    |
| `LazyCell<T>`     | Нет   | Однопоточный код, инициализация при первом обращении.        |
| `AtomicInt`, `AtomicU64`, … | Да | Многопоточный код, скаляр примитивного типа или сырой указатель. |
| `Mutex<T>`        | Да    | Многопоточный код, любой `T: Send`; один владелец за раз.    |
| `RwLock<T>`       | Да    | Многопоточный код, преобладает чтение.                       |
| `OnceLock<T>`     | Да    | Многопоточный код, однократная запись.                       |

## `Cell<T>` — замещение значений {#cell-value-replacement}

```verum
mount core.base.cell.Cell;

type Counter is { n: Cell<Int> };

implement Counter {
    public fn new() -> Counter { Counter { n: Cell.new(0) } }

    public fn inc(&self) { self.n.set(self.n.get() + 1); }
    public fn get(&self) -> Int { self.n.get() }
}
```

Обратите внимание на `inc(&self)` — метод принимает разделяемую ссылку, а
не `&mut`. Методы `get`, `set`, `replace`, `update` и `swap` у `Cell`
работают через `&self`, поскольку сама ячейка является точкой явного
отступления от неизменяемости.

**`T` должен реализовывать `Clone`** для операций `Cell<T>` (`.get()`
возвращает клонированное значение). Когда нужно переместить значение `Default`
наружу и изменить его без клонирования, используйте `.take()` (заменяет
значение в ячейке на `T.default()`) и восстановите его через `.set()`:

```verum
let mut v: Text = cell.take();            // перемещает значение наружу, оставляет ""
process(&mut v);
cell.set(v);                              // восстановление
```

## `RefCell<T>` — проверка заимствований во время выполнения {#refcell-runtime-borrow-check}

```verum
mount core.base.cell.RefCell;

type Notes is { entries: RefCell<List<Text>> };

implement Notes {
    public fn new() -> Notes { Notes { entries: RefCell.new(List.new()) } }

    public fn add(&self, note: Text) {
        self.entries.borrow_mut().push(note);     // паникует при одновременном заимствовании
    }
    public fn count(&self) -> Int {
        self.entries.borrow().len()
    }
    public fn snapshot(&self) -> List<Text> {
        self.entries.borrow().clone()
    }
}
```

`RefCell` гарантирует **одно `borrow_mut` или много `borrow`** во время
выполнения. Нарушение вызывает панику. Держите области действия заимствований
короткими; при необходимости освобождайте их явно:

```verum
let mut r = cell.borrow_mut();
// ... обновление r ...
drop(r);
// ... следующее заимствование теперь допустимо ...
```

Варианты без паники:

```verum
match notes.entries.try_borrow_mut() {
    Result.Ok(mut w) => { w.push(note); }
    Result.Err(_)    => log("contended"),
}
```

## `OnceCell<T>` — однократная инициализация {#oncecell-initialise-once}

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

`.get_or_init(|| ...)` идемпотентен — инициализатор выполняется не более
одного раза, результат кэшируется, а метод возвращает `T` по значению
(требуя `T: Clone`). Используйте `OnceLock<T>` (`core.sync.once`) для
потокобезопасных глобальных объектов или инициализации с возможностью ошибки.

### Операции `OnceCell` {#oncecell-operations}

- `.set(v)` — устанавливает значение, если ячейка ещё не инициализирована;
  возвращает `Result.Ok(())`, либо `Result.Err(v)`, если значение уже задано.
- `.get()` — возвращает `Maybe<T>` (клонируя при наличии значения; `T: Clone`).
- `.get_or_init(|| compute())` — инициализирует, если ячейка пуста, и
  возвращает `T` по значению (`T: Clone`).
- `.take()` — извлекает `Maybe<T>` и сбрасывает ячейку в пустое состояние (`T: Clone`).

`OnceCell` не предоставляет `get_or_try_init`. Если инициализация может
завершиться ошибкой и вам нужен `Result<&T, E>`, используйте
`core.sync.once.OnceLock.get_or_try_init`.

## `LazyCell<T>` — ленивая инициализация с кэшированием {#lazycell-lazy-cached}

```verum
mount core.base.cell.LazyCell;

type Config is { data: LazyCell<Data> };

implement Config {
    public fn new() -> Config {
        Config { data: LazyCell.new(|| load_config_from_disk()) }
    }

    // Клонирование по значению (требует Data: Clone):
    public fn get(&self) -> Data { self.data.force() }

    // Заимствование по ссылке через Deref (не требует Clone):
    public fn as_ref(&self) -> &Data { &*self.data }
}
```

Похоже на `OnceCell.get_or_init`, но инициализатор зашит внутрь самой
ячейки. `force()` возвращает `T` по значению (`T: Clone`); разыменование
(`*cell` / `&*cell`) принудительно вычисляет значение при первом обращении
и заимствует `&T` на месте, не требуя `Clone`.

## Потокобезопасные аналоги (`core.sync`) {#thread-safe-equivalents-core-sync}

```verum
mount core.base.memory.Shared;
mount core.sync.{AtomicU64, MemoryOrdering, Mutex, RwLock};
mount core.sync.once.OnceLock;

// Однопоточный Cell<UInt64>  →  многопоточный AtomicU64
static HITS: AtomicU64 = AtomicU64.new(0);
HITS.fetch_add(1, MemoryOrdering.Relaxed);

// Однопоточный RefCell<T>    →  многопоточный Mutex<T>
let state = Shared.new(Mutex.new(State.default()));

// Однопоточный OnceCell<T>   →  многопоточный OnceLock<T>
static CONFIG: OnceLock<Config> = OnceLock.new();
let cfg: &Config = CONFIG.get_or_init(|| load_config());

// Разделяемое состояние с преобладанием чтения → RwLock<T>
let cache = Shared.new(RwLock.new(Map<Text, Value>.new()));
```

Формы API намеренно повторяют друг друга — код переходит от
однопоточного к многопоточному заменой типов из `core.base.cell` их
аналогами из `core.sync`.

## Атомарные операции {#atomics}

Атомарные операции размером с примитив выполняются через типы из
`core.sync.atomic`:

```verum
mount core.sync.atomic.{
    AtomicInt,     // 64-битный знаковый Int
    AtomicU8,      // 8-битный беззнаковый Byte
    AtomicU16,     // 16-битный беззнаковый UInt16
    AtomicU32,     // 32-битный беззнаковый UInt32
    AtomicU64,     // 64-битный беззнаковый UInt64
    AtomicBool,    // Bool
    AtomicPtr,     // сырой указатель (&unsafe T)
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

Порядки памяти — `Relaxed`, `Acquire`, `Release`, `AcqRel`, `SeqCst` —
следуют модели C++. Используйте `SeqCst`, если не уверены, какой порядок
вам нужен; это консервативный выбор.

## `Mutex<T>` — один владелец, много потребителей {#mutex-single-holder-multi-consumer}

```verum
mount core.base.memory.Shared;
mount core.sync.Mutex;

let cache = Shared.new(Mutex.new(Map<Text, Int>.new()));

fn record(key: Text, value: Int, cache: &Shared<Mutex<Map<Text, Int>>>) {
    let mut guard = cache.get().lock().unwrap();
    guard.insert(key, value);
}                                           // guard уничтожается, блокировка снимается
```

`core.sync.Mutex` — это **синхронная блокировка на основе системного
futex**. `lock()` блокирует вызывающий поток до освобождения блокировки и
возвращает `LockResult<MutexGuard<T>>`
(`Result<MutexGuard<T>, PoisonError<MutexGuard<T>>>`). Для неблокирующей
попытки используйте `try_lock()`. Держите критические секции короткими и
никогда не удерживайте `MutexGuard` через точку `.await`; для состояния,
которое должно оставаться защищённым во время асинхронной работы,
используйте актор поверх канала (см.
[Разделение состояния между задачами](/ru/docs/cookbook/shared-state)).

### Отравление (poisoning) {#poisoning}

`Mutex` несёт рекомендательный флаг отравления. Вызов `mutex.poison()`
помечает блокировку как отравленную, после чего последующие вызовы
`lock()` и `try_lock()` возвращают `Result.Err(PoisonError)` (несущую
страж через `.into_inner()`, `.get_ref()` или `.get_mut()`) до вызова
`mutex.clear_poison()`. `MutexGuard.drop` не отравляет блокировку
автоматически при раскрутке паники; вызывающий код, обнаруживший
несогласованное состояние перед паникой или прерыванием операции, должен
вызвать `mutex.poison()` явно.

## `RwLock<T>` — много читателей, один писатель {#rwlock-many-readers-one-writer}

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

Как и `Mutex.lock()`, методы `RwLock.read()` и `RwLock.write()`
синхронны и возвращают `LockResult<RwLockReadGuard<T>>` и
`LockResult<RwLockWriteGuard<T>>`. Одновременно могут сосуществовать
множество стражей чтения, тогда как страж записи является эксклюзивным.
`core.sync.RwLock` использует политику справедливости с приоритетом
писателя, поэтому входящие читатели уступают очередь при ожидании писателя.

## Замена целых значений — состояние с преобладанием чтения {#swapping-whole-values-read-heavy-state}

:::caution{title="AtomicArc<T> не существует"}
`core.sync.atomic` предоставляет `AtomicBool`, `AtomicInt`, `AtomicU8`,
`AtomicU16`, `AtomicU32`, `AtomicU64` и `AtomicPtr<T>` — скалярные ячейки
и сырой указатель. Атомарно подменяемого разделяемого указателя нет,
поэтому для целого значения нет пути читателя без ожидания (wait-free).
:::

Библиотека предоставляет `RwLock<Shared<T>>`: читатели разделяют доступ,
писатель заменяет дескриптор, а старое значение остаётся живым до тех пор,
пока хотя бы один читатель удерживает свой `Shared<T>`.

```verum
mount core.base.memory.Shared;
mount core.sync.RwLock;

let config = RwLock.new(Shared.new(Config.default()));

// Читатель — разделяемый и дешёвый, хотя и не wait-free:
{
    let snapshot = config.read().unwrap().clone(); // клонируем дескриптор Shared, а не Config
    process(&snapshot);
}

// Писатель — редкий, заменяет весь дескриптор:
let fresh = load_config();
*config.write().unwrap() = Shared.new(fresh);
```

Клонирование `Shared` внутри стража чтения и немедленный сброс стража
являются ключевым приёмом: работа в `process` затем выполняется вне
блокировки, поэтому медленный читатель не блокирует писателя.

## Подводные камни {#pitfalls}

### Два `borrow_mut` для `RefCell` {#two-borrowmut-on-refcell}

```verum
let r = cell.borrow_mut();
let q = cell.borrow_mut();       // ПАНИКА — второе изменяемое заимствование
```

Держите области видимости заимствований короткими; завершайте их
(`drop(r);`) до следующего `borrow_mut`. Либо перестройте код так, чтобы
полностью избежать вложенного изменения.

### Удержание стража `Mutex` через `.await` {#holding-a-mutex-guard-across-await}

```verum
// НЕ ДЕЛАЙТЕ ТАК — удерживает синхронную блокировку ОС через точку асинхронного ожидания
let mut guard = cache.get().lock().unwrap();
let value = fetch_value(&url).await?;
guard.insert(key, value);
```

Это задерживает всех остальных вызывающих до завершения ввода-вывода и
может привести к взаимной блокировке рабочего потока. Перестройте код так,
чтобы вычисления выполнялись вне блокировки:

```verum
let value = fetch_value(&url).await?;
cache.get().lock().unwrap().insert(key, value);
```

### `Cell` для больших типов или типов без `Clone` {#cell-for-large-or-non-clone-types}

`Cell<T>` требует `T: Clone`, а `.get()` клонирует хранимое значение при
каждом чтении. Для крупных структур или типов без `Clone` предпочитайте
`RefCell<T>`, чтобы читатели могли заимствовать `&T` на месте без
клонирования.

### Паника инициализатора `OnceLock` против возврата `Err` {#oncelock-initialiser-panicking-vs-returning-err}

Если замыкание, переданное в `OnceLock.get_or_init`, паникует,
нижележащий `Once` переходит в состояние `OnceState.Poisoned`, и
последующие вызовы `get_or_init` паникуют с сообщением
`"Once initializer panicked"`. Только эксклюзивный доступ через
`OnceLock.take(&mut self)` сбрасывает ячейку обратно в
неинициализированное состояние.

Если инициализация может завершиться восстановимой ошибкой и вы хотите,
чтобы последующие вызывающие могли повторить попытку, используйте
`OnceLock.get_or_try_init(|| ...)` и возвращайте `Result.Err`: возврат
ошибки сбрасывает ячейку в неинициализированное состояние, позволяя
следующему вызывающему попробовать снова.

## Смотрите также {#see-also}

- **[`stdlib/base`](/ru/docs/stdlib/base)** — `Cell`, `RefCell`,
  `OnceCell`, `LazyCell`.
- **[`stdlib/sync`](/ru/docs/stdlib/sync)** — потокобезопасные примитивы.
- **[Разделяемое состояние](/ru/docs/cookbook/shared-state)** — стратегии
  разделения состояния между задачами.
- **[Разделяемое владение](/ru/docs/cookbook/shared-ownership)** — `Shared`,
  `Weak`, `Heap`.
- **[language/memory-model](/ru/docs/language/memory-model)** — основы
  владения, от которых отступает внутренняя изменяемость.
