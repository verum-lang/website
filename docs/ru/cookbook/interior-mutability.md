---
title: Внутренняя изменяемость
description: "Изменение через неизменяемую ссылку — Cell, RefCell, OnceCell, LazyCell, атомарные типы, Mutex, RwLock, OnceLock."
locale: "ru"
canonicalId: "cookbook/interior-mutability"
canonicalSha256: "ce4c5acc7319096a"
slug: "/ru/docs/cookbook/interior-mutability"
---

# Внутренняя изменяемость {#interior-mutability}

Иногда требуется изменять данные через ссылку `&T` — кэши, ленивая
инициализация, подсчёт ссылок, мемоизация и эпизодическое разделяемое
изменяемое состояние. Verum предоставляет подходящую ячейку для каждого сценария.

Общее правило: **предпочитайте обычное владение; используйте ячейку только тогда, когда
иначе нельзя**. Внутренняя изменяемость — это явный отказ от стандартных
правил неизменяемости, и каждый такой отказ добавляет когнитивные и накладные расходы во время выполнения.

## Матрица выбора {#decision-matrix}

| Ячейка            | Sync? | Когда использовать                                           |
|-------------------|-------|--------------------------------------------------------------|
| `Cell<T>`         | Нет   | `T: Copy`, однопоточный код, простое замещение значений.     |
| `RefCell<T>`      | Нет   | Однопоточный код, проверка заимствований во время выполнения.|
| `OnceCell<T>`     | Нет   | Однопоточный код, **однократная запись**.                    |
| `LazyCell<T>`     | Нет   | Однопоточный код, инициализация при первом обращении.        |
| `AtomicU64`, …    | Да    | Многопоточный код, примитивные типы.                         |
| `Mutex<T>`        | Да    | Многопоточный код, любой `T: Send`; один писатель за раз.    |
| `RwLock<T>`       | Да    | Многопоточный код, преобладает чтение.                       |
| `OnceLock<T>`     | Да    | Многопоточный код, однократная запись.                       |
| `AtomicArc<T>`    | Да    | Многопоточный код, атомарная подмена целых значений.         |

## `Cell<T>` — обмен копируемым значением {#cell-copy-swap}

```verum
type Counter is { n: Cell<Int> };

implement Counter {
    public fn new() -> Counter { Counter { n: Cell.new(0) } }

    public fn inc(&self) { self.n.set(self.n.get() + 1); }
    public fn get(&self) -> Int { self.n.get() }
}
```

Обратите внимание на `inc(&self)` — метод принимает разделяемую ссылку, а не `&mut`. Методы `set` и `get` у `Cell`
работают через `&self`, поскольку сама ячейка является точкой явного отступления от неизменяемости.

**`T` должен реализовывать `Copy`** для вызова `.get()`. Для `Clone` используйте `.take()`
(заменяет значение в ячейке на `Default.default()`) с последующим восстановлением:

```verum
let v: Text = cell.take();               // перемещает значение наружу, оставляет ""
process(&v);
cell.set(v);                              // восстановление
```

## `RefCell<T>` — проверка заимствований во время выполнения {#refcell-runtime-borrow-check}

```verum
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

`RefCell` гарантирует **одно `borrow_mut` или много `borrow`** во время выполнения.
Нарушение вызывает панику. Держите области действия заимствований короткими; при необходимости
освобождайте их явно:

```verum
let r = cell.borrow_mut();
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
static LOG_LEVEL: OnceCell<LogLevel> = OnceCell.new();

fn log_level() -> LogLevel {
    *LOG_LEVEL.get_or_init(|| {
        env.var("LOG_LEVEL")
            .and_then(|s| LogLevel.parse(&s).ok())
            .unwrap_or(LogLevel.Info)
    })
}
```

`.get_or_init(|| ...)` идемпотентен — инициализатор выполняется не более
одного раза, а результат кэшируется.

### `.set()` против `.get_or_init()` {#set-vs-getorinit}

- `.set(v)` — установить, если ещё не инициализировано; иначе возвращает `Err(v)`.
- `.get_or_init(|| compute())` — инициализировать при необходимости, вернуть `&T`.
- `.get_or_try_init(|| compute_result())` — то же самое, но с `Result<T, E>`.

## `LazyCell<T>` — ленивая инициализация с кэшированием {#lazycell-lazy-cached}

```verum
type Config is { data: LazyCell<Data> };

implement Config {
    public fn new() -> Config {
        Config { data: LazyCell.new(|| load_config_from_disk()) }
    }
    public fn get(&self) -> &Data { self.data.force() }
}
```

Похоже на `OnceCell.get_or_init`, но инициализатор зашит внутрь самой
ячейки. Удобно для дорогих вычислений, которые могут вообще не понадобиться.

## Потокобезопасные аналоги (`core.sync`) {#thread-safe-equivalents-core-sync}

```verum
// Однопоточный Cell<u64>   ->   многопоточный AtomicU64
static HITS: AtomicU64 = AtomicU64.new(0);
HITS.fetch_add(1, MemoryOrdering.Relaxed);

// Однопоточный RefCell<T>  ->   многопоточный Mutex<T>
let state = Shared.new(Mutex.new(State.default()));

// Однопоточный OnceCell<T> ->   многопоточный OnceLock<T>
static CONFIG: OnceLock<Config> = OnceLock.new();
let cfg = CONFIG.get_or_init(|| load_config());

// Разделяемое состояние с преобладанием чтения -> RwLock<T>
let cache = Shared.new(RwLock.new(Map.new()));
```

Формы API намеренно повторяют друг друга — код переходит от
однопоточного к многопоточному заменой типов и
(иногда) добавлением `.await`.

## Атомарные операции {#atomics}

Атомарные операции размером с примитив работают через типы `AtomicT` из
`core.sync.atomic`:

```verum
type AtomicInt32  is core.sync.atomic.AtomicI32;
type AtomicInt64  is core.sync.atomic.AtomicI64;
type AtomicU64    is core.sync.atomic.AtomicU64;
type AtomicBool   is core.sync.atomic.AtomicBool;
type AtomicUsize  is core.sync.atomic.AtomicUsize;
```

API:

```verum
counter.fetch_add(1, MemoryOrdering.Relaxed);
counter.compare_exchange(old, new, MemoryOrdering.AcqRel, MemoryOrdering.Acquire);
flag.store(true, MemoryOrdering.Release);
let v = flag.load(MemoryOrdering.Acquire);
```

Порядки памяти — `Relaxed`, `Acquire`, `Release`, `AcqRel`,
`SeqCst` — следуют модели C++. Используйте `SeqCst`, если не уверены,
какой порядок вам нужен; это консервативный выбор.

## `Mutex<T>` — один писатель, много потребителей {#mutex-single-writer-multi-consumer}

```verum
let cache = Shared.new(Mutex.new(Map.new()));

async fn record(key: Text, value: Int, cache: &Shared<Mutex<Map<Text, Int>>>) {
    let mut guard = cache.lock().await;
    guard.insert(key, value);
}                                           // guard уничтожается, блокировка снимается
```

В Verum **мьютексы асинхронны по умолчанию** — попытка захватить занятую
блокировку приостанавливает текущую задачу вместо блокировки потока ОС.
Используйте `.lock_blocking()` только в неасинхронном коде (и предварительно дважды подумайте).

### Отравление (poisoning) {#poisoning}

Если задача паникует, удерживая `Mutex`, мьютекс становится **отравленным** (poisoned).
Последующие вызовы `lock()` возвращают `Err(PoisonError)`, содержащий
всё ещё доступное (но, возможно, несогласованное) внутреннее значение. Вы сами решаете,
восстанавливаться ли после этого.

## `RwLock<T>` — много читателей, один писатель {#rwlock-many-readers-one-writer}

```verum
context Settings {
    fn read() -> Shared<RwLock<SettingsData>>;
    fn write() -> Shared<RwLock<SettingsData>>;
}

async fn read_setting(key: &Text) -> Maybe<Value>
    using [Settings]
{
    Settings.read().await.get(key).cloned()
}

async fn write_setting(key: Text, value: Value)
    using [Settings]
{
    Settings.write().await.set(key, value);
}
```

Конкретное значение задаётся там, где предоставляется контекст, а не в предложении
`using` — `provide Settings = Shared.new(RwLock.new(...));`. Предложение
`using` перечисляет контексты (необязательно с псевдонимом через `as`); оно не
привязывает их типы.

`read()` возвращает защитника (guard) только для чтения; их может сосуществовать много. `write()`
возвращает эксклюзивного защитника. Голодание писателей предотвращается политикой
планирования по умолчанию.

## Замена целых значений — состояние с преобладанием чтения {#swapping-whole-values-read-heavy-state}

:::caution{title="`AtomicArc<T>` не существует"}
В `core/sync/atomic.vr` есть `AtomicBool`, `AtomicInt`, `AtomicU8` …
`AtomicU64` и `AtomicPtr<T>` — скалярные ячейки и сырой указатель.
Атомарно подменяемого разделяемого указателя нет, поэтому для целого значения
нет пути читателя без ожидания (wait-free).
:::

Библиотека предоставляет `RwLock<Shared<T>>`: читатели разделяют доступ,
писатель заменяет дескриптор, а старое значение остаётся живым до тех пор, пока хотя бы один
читатель удерживает свой `Shared<_>`.

```verum
let config = RwLock.new(Shared.new(Config.default()));

// Читатель — разделяемый и дешёвый, но не wait-free:
{
    let snapshot = config.read().clone();     // клонируем дескриптор, а не сам Config
    process(&snapshot);
}

// Писатель — редкий, заменяет весь дескриптор:
let fresh = Config.new();          // конструктор, объявленный выше на этой странице
*config.write() = Shared.new(fresh);
```

Клонирование `Shared` внутри читающего защитника и немедленный сброс защитника
являются ключевым приёмом: работа в `process` затем выполняется вне
блокировки, поэтому медленный читатель не блокирует писателя.

## Подводные камни {#pitfalls}

### Два `borrow_mut` для `RefCell` {#two-borrowmut-on-refcell}

```verum
let r = cell.borrow_mut();
let q = cell.borrow_mut();       // ПАНИКА — второе изменяемое заимствование
```

Держите области видимости заимствований короткими; завершайте их (`drop(r);`) до следующего
`borrow_mut`. Либо перестройте код так, чтобы полностью избежать вложенного изменения.

### Удержание блокировки `Mutex` через `.await` {#holding-a-mutex-guard-across-await}

```verum
let guard = cache.lock().await;
let resp = Http.get(&url).await?;     // УДЕРЖИВАЕТ МЬЮТЕКС на время ввода-вывода
guard.insert(key, resp);
```

Это задерживает всех остальных вызывающих, пока не завершится HTTP-запрос. Перестройте код так,
чтобы вычисления шли вне блокировки:

```verum
let resp = Http.get(&url).await?;
cache.lock().await.insert(key, resp);
```

### `Cell` для типов без `Copy` и `Clone` {#cell-for-non-copy-non-clone-types}

`Cell<Large>` при `Large: !Copy` вынуждает делать `.take() + restore` — это
неудобно. Для таких типов предпочитайте `RefCell`.

### Паника инициализатора `OnceLock` {#oncelock-initialiser-panicking}

Если инициализатор, переданный в `OnceLock.get_or_init`, паникует, ячейка
**остаётся неинициализированной** — следующий вызов повторит попытку. Если вам нужно состояние
«окончательно завершилось ошибкой», используйте `OnceLock.get_or_try_init(|| ...)` и
обрабатывайте `Err`.

## Смотрите также {#see-also}

- **[`stdlib/base`](/ru/docs/stdlib/base)** — `Cell`, `RefCell`,
  `OnceCell`, `LazyCell`.
- **[`stdlib/sync`](/ru/docs/stdlib/sync)** — потокобезопасные примитивы.
- **[Разделяемое состояние](/ru/docs/cookbook/shared-state)** — стратегии
  разделения состояния между задачами.
- **[Разделяемое владение](/ru/docs/cookbook/shared-ownership)** — `Shared`,
  `Rc`, `Weak`.
- **[language/memory-model](/ru/docs/language/memory-model)** — основы
  владения, от которых отступает внутренняя изменяемость.
