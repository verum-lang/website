---
title: Внутрішня змінюваність
description: Зміна даних через незмінне посилання — Cell, RefCell, OnceCell, LazyCell, Atomics, Mutex, RwLock, OnceLock.
locale: "uk"
canonicalId: "cookbook/interior-mutability"
canonicalSha256: "ce4c5acc7319096a"
slug: "/uk/docs/cookbook/interior-mutability"
---

# Внутрішня змінюваність {#interior-mutability}

Іноді потрібно змінювати стан через `&T` — кеші, лінива
ініціалізація, підрахунок посилань, мемоїзація та епізодичний
спільний змінюваний стан. Verum надає комірку для кожного сценарію.

Золоте правило: **віддавайте перевагу звичайному володінню; використовуйте комірку лише тоді, коли
не можете без неї обійтися**. Внутрішня змінюваність — це добровільний відступ від звичних
правил незмінності, і кожен такий відступ додає когнітивних та обчислювальних витрат.

## Матриця рішень {#decision-matrix}

| Комірка           | Sync? | Коли використовувати                                           |
|-------------------|-------|----------------------------------------------------------------|
| `Cell<T>`         | Ні    | `T: Copy`, однопотоково, просто обмін значеннями.              |
| `RefCell<T>`      | Ні    | Однопотоково, запозичення перевіряються під час виконання.     |
| `OnceCell<T>`     | Ні    | Однопотоково, **одноразовий запис**.                           |
| `LazyCell<T>`     | Ні    | Однопотоково, ініціалізація при першому доступі.               |
| `AtomicU64`, …    | Так   | Багатопотоково, примітивні типи.                               |
| `Mutex<T>`        | Так   | Багатопотоково, будь-яке `T: Send`; один записувач водночас.   |
| `RwLock<T>`       | Так   | Багатопотоково, переважно для читання.                         |
| `OnceLock<T>`     | Так   | Багатопотоково, одноразовий запис.                             |
| `AtomicArc<T>`    | Так   | Багатопотоково, атомарна заміна цілих значень.                 |

## `Cell<T>` — обмін копіюванням {#cell-copy-swap}

```verum
type Counter is { n: Cell<Int> };

implement Counter {
    public fn new() -> Counter { Counter { n: Cell.new(0) } }

    public fn inc(&self) { self.n.set(self.n.get() + 1); }
    public fn get(&self) -> Int { self.n.get() }
}
```

Зверніть увагу на `inc(&self)` — приймає спільне посилання, а не `&mut`. Методи `set` / `get`
у `Cell` працюють через `&self`, оскільки саме ця комірка забезпечує виняток.

**`T` має реалізовувати `Copy`** для `.get()`. Для `Clone` використовуйте `.take()`
(замінює значення комірки на `Default.default()`) + відновлення.

```verum
let v: Text = cell.take();               // переміщує назовні, залишає ""
process(&v);
cell.set(v);                              // відновлення
```

## `RefCell<T>` — перевірка запозичень під час виконання {#refcell-runtime-borrow-check}

```verum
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

`RefCell` забезпечує правило **одного `borrow_mut` або багатьох `borrow`** під час виконання.
Порушення спричиняє паніку. Тримайте області запозичень короткими; звільняйте явно за
потреби:

```verum
let r = cell.borrow_mut();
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
static LOG_LEVEL: OnceCell<LogLevel> = OnceCell.new();

fn log_level() -> LogLevel {
    *LOG_LEVEL.get_or_init(|| {
        env.var("LOG_LEVEL")
            .and_then(|s| LogLevel.parse(&s).ok())
            .unwrap_or(LogLevel.Info)
    })
}
```

`.get_or_init(|| ...)` ідемпотентний — ініціалізатор виконується щонайбільше
один раз, результат кешується.

### `.set()` проти `.get_or_init()` {#set-vs-getorinit}

- `.set(v)` — записати, якщо не ініціалізовано; інакше повертає `Err(v)`.
- `.get_or_init(|| compute())` — ініціалізувати за потреби, повернути `&T`.
- `.get_or_try_init(|| compute_result())` — те саме, але з
  `Result<T, E>`.

## `LazyCell<T>` — лінива ініціалізація з кешуванням {#lazycell-lazy-cached}

```verum
type Config is { data: LazyCell<Data> };

implement Config {
    public fn new() -> Config {
        Config { data: LazyCell.new(|| load_config_from_disk()) }
    }
    public fn get(&self) -> &Data { self.data.force() }
}
```

Як `OnceCell.get_or_init`, але ініціалізатор вбудований у саму
комірку. Добре підходить для дорогих обчислень, які можуть узагалі не знадобитися.

## Потокобезпечні аналоги (`core.sync`) {#thread-safe-equivalents-core-sync}

```verum
// Однопотоковий Cell<u64>     →   багатопотоковий AtomicU64
static HITS: AtomicU64 = AtomicU64.new(0);
HITS.fetch_add(1, MemoryOrdering.Relaxed);

// Однопотоковий RefCell<T>    →   багатопотоковий Mutex<T>
let state = Shared.new(Mutex.new(State.default()));

// Однопотоковий OnceCell<T>   →   багатопотоковий OnceLock<T>
static CONFIG: OnceLock<Config> = OnceLock.new();
let cfg = CONFIG.get_or_init(|| load_config());

// Спільний стан переважно для читання → RwLock<T>
let cache = Shared.new(RwLock.new(Map.new()));
```

Форми API навмисно дзеркальні — код переходить від
однопотокового до багатопотокового шляхом заміни типів і
(інколи) додавання `.await`.

## Атомарні операції {#atomics}

Атомарні операції примітивного розміру проходять через типи `AtomicT` у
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

Порядки пам'яті — `Relaxed`, `Acquire`, `Release`, `AcqRel`,
`SeqCst` — відповідають моделі C++. Використовуйте `SeqCst`, якщо не знаєте,
який порядок вам потрібен; це консервативний вибір.

## `Mutex<T>` — один записувач, багато споживачів {#mutex-single-writer-multi-consumer}

```verum
let cache = Shared.new(Mutex.new(Map.new()));

async fn record(key: Text, value: Int, cache: &Shared<Mutex<Map<Text, Int>>>) {
    let mut guard = cache.lock().await;
    guard.insert(key, value);
}                                           // охоронець знищується, блокування знімається
```

У Verum **м'ютекси асинхронні за замовчуванням** — захоплення зайнятого
блокування призупиняє поточну задачу, а не блокує потік ОС.
Використовуйте `.lock_blocking()` лише в неасинхронному коді (і двічі подумайте).

### Отруєння (poisoning) {#poisoning}

Якщо задача панікує, утримуючи `Mutex`, м'ютекс стає **отруєним**.
Наступні виклики `lock()` повертають `Err(PoisonError)`, що містить
усе ще доступне (але, можливо, пошкоджене) внутрішнє значення. Ви самі вирішуєте,
чи відновлювати його.

## `RwLock<T>` — багато читачів, один записувач {#rwlock-many-readers-one-writer}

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

Конкретне значення передається там, де надається контекст, а не в
клаузулі `using` — `provide Settings = Shared.new(RwLock.new(...));`. Клаузула
`using` іменує контексти (за бажанням з псевдонімом через `as`); вона не
прив'язує їхні типи.

`read()` повертає охоронця лише для читання; багато з них можуть співіснувати. `write()`
повертає ексклюзивного охоронця. Голодування записувачів запобігається політикою
планування за замовчуванням.

## Заміна цілих значень — стан із переважанням читання {#swapping-whole-values-read-heavy-state}

:::caution{title="`AtomicArc<T>` не існує"}
`core/sync/atomic.vr` містить `AtomicBool`, `AtomicInt`, `AtomicU8` …
`AtomicU64` і `AtomicPtr<T>` — скалярні комірки та сирий вказівник. Немає
спільного вказівника з атомарною заміною, тож немає шляху читання без
очікування (wait-free) для цілого значення.
:::

Бібліотека надає `RwLock<Shared<T>>`: читачі спільно читають,
записувач замінює дескриптор, і старе значення лишається живим, доки хоча б один
читач усе ще утримує свій `Shared<_>`.

```verum
let config = RwLock.new(Shared.new(Config.default()));

// Читач — спільний доступ і дешево, але не wait-free:
{
    let snapshot = config.read().clone();     // клонуємо дескриптор, а не сам Config
    process(&snapshot);
}

// Записувач — рідко, замінює весь дескриптор:
let fresh = Config.new();          // конструктор, який ця сторінка оголошує вище
*config.write() = Shared.new(fresh);
```

Клонування `Shared` усередині охоронця читання та негайне знищення охоронця
і є головною ідеєю: робота в `process` тоді виконується поза
блокуванням, тож повільний читач не блокує записувача.

## Підводні камені {#pitfalls}

### Два `borrow_mut` на `RefCell` {#two-borrowmut-on-refcell}

```verum
let r = cell.borrow_mut();
let q = cell.borrow_mut();       // ПАНІКА — друге змінюване запозичення
```

Тримайте області запозичень короткими; завершуйте їх (`drop(r);`) перед наступним
`borrow_mut`. Або перебудуйте код, щоб уникнути вкладеної мутації взагалі.

### Утримання охоронця `Mutex` через `.await` {#holding-a-mutex-guard-across-await}

```verum
let guard = cache.lock().await;
let resp = Http.get(&url).await?;     // УТРИМУЄ MUTEX під час IO
guard.insert(key, resp);
```

Це зупиняє всіх інших викликачів, доки не завершиться HTTP-запит. Перебудуйте код,
щоб обчислення відбувалися поза блокуванням:

```verum
let resp = Http.get(&url).await?;
cache.lock().await.insert(key, resp);
```

### `Cell` для типів без `Copy` та без `Clone` {#cell-for-non-copy-non-clone-types}

`Cell<Large>`, де `Large: !Copy`, змушує робити `.take() + відновлення` —
це незручно. Для таких типів краще використовувати `RefCell`.

### Паніка в ініціалізаторі `OnceLock` {#oncelock-initialiser-panicking}

Якщо ініціалізатор, переданий у `OnceLock.get_or_init`, панікує,
комірка **залишається неініціалізованою** — наступний виклик повторить спробу. Якщо вам потрібно
«зазнало збою назавжди», використовуйте `OnceLock.get_or_try_init(|| ...)` і
обробляйте `Err`.

## Див. також {#see-also}

- **[`stdlib/base`](/uk/docs/stdlib/base)** — `Cell`, `RefCell`,
  `OnceCell`, `LazyCell`.
- **[`stdlib/sync`](/uk/docs/stdlib/sync)** — потокобезпечні примітиви.
- **[Спільний стан](/uk/docs/cookbook/shared-state)** — стратегії
  спільного доступу між задачами.
- **[Спільне володіння](/uk/docs/cookbook/shared-ownership)** — `Shared`,
  `Rc`, `Weak`.
- **[language/memory-model](/uk/docs/language/memory-model)** —
  основи володіння, з-під яких виходить внутрішня змінюваність.
