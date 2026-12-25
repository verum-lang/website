---
title: Wewnętrzna mutowalność
description: "Mutowanie przez niemutowalną referencję — Cell, RefCell, OnceCell, LazyCell, typy atomowe, Mutex, RwLock, OnceLock."
locale: "pl"
canonicalId: "cookbook/interior-mutability"
canonicalSha256: "ce4c5acc7319096a"
slug: "/pl/docs/cookbook/interior-mutability"
---

# Wewnętrzna mutowalność {#interior-mutability}

Czasami zachodzi potrzeba mutowania wartości przez referencję `&T` —
dotyczy to pamięci podręcznych (cache), leniwej inicjalizacji, zliczania
referencji, memoizacji oraz sporadycznego współdzielonego stanu
mutowalnego. Verum dostarcza odpowiednią komórkę dla każdego scenariusza.

Ogólna zasada brzmi: **preferuj zwykłą własność; używaj komórki tylko
wtedy, gdy nie masz innego wyjścia**. Wewnętrzna mutowalność jest
świadomym odstępstwem od standardowych reguł niemutowalności, a każde
takie odstępstwo wiąże się z dodatkowym kosztem poznawczym oraz kosztem
w czasie wykonania.

## Macierz decyzyjna {#decision-matrix}

| Komórka           | Sync? | Kiedy używać                                                    |
|-------------------|-------|-----------------------------------------------------------------|
| `Cell<T>`         | Nie   | `T: Copy`, jednowątkowo, zwykła podmiana wartości.              |
| `RefCell<T>`      | Nie   | Jednowątkowo, wypożyczenia sprawdzane w czasie wykonania.       |
| `OnceCell<T>`     | Nie   | Jednowątkowo, **zapis tylko raz**.                              |
| `LazyCell<T>`     | Nie   | Jednowątkowo, inicjalizacja przy pierwszym dostępie.            |
| `AtomicU64`, …    | Tak   | Wielowątkowo, typy prymitywne.                                  |
| `Mutex<T>`        | Tak   | Wielowątkowo, dowolne `T: Send`; jeden piszący naraz.           |
| `RwLock<T>`       | Tak   | Wielowątkowo, przewaga odczytów.                                |
| `OnceLock<T>`     | Tak   | Wielowątkowo, zapis tylko raz.                                  |
| `AtomicArc<T>`    | Tak   | Wielowątkowo, atomowa podmiana całych wartości.                 |

## `Cell<T>` — podmiana przez kopiowanie {#cell-copy-swap}

```verum
type Counter is { n: Cell<Int> };

implement Counter {
    public fn new() -> Counter { Counter { n: Cell.new(0) } }

    public fn inc(&self) { self.n.set(self.n.get() + 1); }
    public fn get(&self) -> Int { self.n.get() }
}
```

Zwróć uwagę na `inc(&self)` — funkcja przyjmuje referencję współdzieloną,
a nie `&mut`. Metody `set` / `get` typu `Cell` działają przez `&self`,
ponieważ to sama komórka stanowi mechanizm odstępstwa od niemutowalności.

**`T` musi implementować `Copy`** dla metody `.get()`. Dla typu `Clone`
użyj `.take()` (zastępuje wartość w komórce przez `Default.default()`)
oraz ponownego zapisu.

```verum
let v: Text = cell.take();               // przenosi wartość na zewnątrz, zostawia ""
process(&v);
cell.set(v);                              // przywraca wartość
```

## `RefCell<T>` — sprawdzanie wypożyczeń w czasie wykonania {#refcell-runtime-borrow-check}

```verum
type Notes is { entries: RefCell<List<Text>> };

implement Notes {
    public fn new() -> Notes { Notes { entries: RefCell.new(List.new()) } }

    public fn add(&self, note: Text) {
        self.entries.borrow_mut().push(note);     // panikuje przy współbieżnym wypożyczeniu
    }
    public fn count(&self) -> Int {
        self.entries.borrow().len()
    }
    public fn snapshot(&self) -> List<Text> {
        self.entries.borrow().clone()
    }
}
```

`RefCell` wymusza w czasie wykonania zasadę **jednego `borrow_mut` lub
wielu `borrow`**. Jej naruszenie powoduje panikę. Utrzymuj małe zakresy
wypożyczeń; w razie potrzeby zwalniaj je jawnie:

```verum
let r = cell.borrow_mut();
// ... aktualizacja r ...
drop(r);
// ... kolejne wypożyczenie jest teraz dozwolone ...
```

Alternatywy niepowodujące paniki:

```verum
match notes.entries.try_borrow_mut() {
    Result.Ok(mut w) => { w.push(note); }
    Result.Err(_)    => log("contended"),
}
```

## `OnceCell<T>` — jednokrotna inicjalizacja {#oncecell-initialise-once}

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

Wywołanie `.get_or_init(|| ...)` jest idempotentne — inicjalizator
uruchamia się co najwyżej raz, a wynik zostaje zapisany w pamięci podręcznej.

### `.set()` a `.get_or_init()` {#set-vs-getorinit}

- `.set(v)` — ustawia wartość, jeśli komórka jest niezainicjalizowana;
  w przeciwnym razie zwraca `Err(v)`.
- `.get_or_init(|| compute())` — inicjalizuje w razie potrzeby i zwraca `&T`.
- `.get_or_try_init(|| compute_result())` — działa tak samo, ale obsługuje
  `Result<T, E>`.

## `LazyCell<T>` — leniwe obliczanie z buforowaniem {#lazycell-lazy-cached}

```verum
type Config is { data: LazyCell<Data> };

implement Config {
    public fn new() -> Config {
        Config { data: LazyCell.new(|| load_config_from_disk()) }
    }
    public fn get(&self) -> &Data { self.data.force() }
}
```

Działa podobnie do `OnceCell.get_or_init`, ale inicjalizator jest na
stałe wbudowany w komórkę. Dobrze sprawdza się przy kosztownych
obliczeniach, które mogą nigdy nie być potrzebne.

## Odpowiedniki bezpieczne wątkowo (`core.sync`) {#thread-safe-equivalents-core-sync}

```verum
// Jednowątkowe Cell<u64>     →   wielowątkowe AtomicU64
static HITS: AtomicU64 = AtomicU64.new(0);
HITS.fetch_add(1, MemoryOrdering.Relaxed);

// Jednowątkowe RefCell<T>    →   wielowątkowe Mutex<T>
let state = Shared.new(Mutex.new(State.default()));

// Jednowątkowe OnceCell<T>   →   wielowątkowe OnceLock<T>
static CONFIG: OnceLock<Config> = OnceLock.new();
let cfg = CONFIG.get_or_init(|| load_config());

// Stan współdzielony głównie do odczytu → RwLock<T>
let cache = Shared.new(RwLock.new(Map.new()));
```

Kształty tych API celowo są do siebie zbliżone — przejście z kodu
jednowątkowego do wielowątkowego polega na podmianie typów oraz
(okazjonalnie) dodaniu oczekiwania `.await`.

## Typy atomowe {#atomics}

Operacje atomowe na typach o rozmiarze typów prymitywnych przechodzą przez
typy `AtomicT` w module `core.sync.atomic`:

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

Porządki pamięci — `Relaxed`, `Acquire`, `Release`, `AcqRel`, `SeqCst` —
podążają za modelem C++. Jeśli nie masz pewności, którego porządku użyć,
wybierz `SeqCst` — to konserwatywny, bezpieczny wybór.

## `Mutex<T>` — jeden piszący, wielu konsumentów {#mutex-single-writer-multi-consumer}

```verum
let cache = Shared.new(Mutex.new(Map.new()));

async fn record(key: Text, value: Int, cache: &Shared<Mutex<Map<Text, Int>>>) {
    let mut guard = cache.lock().await;
    guard.insert(key, value);
}                                           // strażnik (guard) jest zwalniany, blokada zdjęta
```

W języku Verum **muteksy są domyślnie asynchroniczne** — próba pozyskania
zajętej blokady zawiesza bieżące zadanie zamiast blokować wątek systemu
operacyjnego. Metody `.lock_blocking()` używaj wyłącznie w kodzie
nieasynchronicznym (i dobrze się nad tym zastanów).

### Zatrucie (poisoning) {#poisoning}

Jeśli zadanie spanikuje podczas trzymania blokady `Mutex`, muteks staje się
**zatruty** (poisoned). Kolejne wywołania `lock()` zwracają `Err(PoisonError)`
zawierający wciąż dostępną (choć potencjalnie uszkodzoną) wartość
wewnętrzną. To Ty decydujesz, czy ją odzyskać.

## `RwLock<T>` — wielu czytających, jeden piszący {#rwlock-many-readers-one-writer}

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

Konkretna wartość jest dostarczana w miejscu zapewnienia kontekstu,
a nie w klauzuli `using` — `provide Settings = Shared.new(RwLock.new(...));`.
Klauzula `using` wymienia nazwy kontekstów (opcjonalnie z aliasem `as`);
nie wiąże ich typów.

`read()` zwraca strażnika tylko do odczytu; wielu czytających może
współistnieć jednocześnie. `write()` zwraca strażnika wyłącznego.
Głodzeniu piszących zapobiega domyślna polityka szeregowania.

## Podmiana całych wartości — stan z przewagą odczytów {#swapping-whole-values-read-heavy-state}

:::caution{title="`AtomicArc<T>` nie istnieje"}
Moduł `core/sync/atomic.vr` zawiera `AtomicBool`, `AtomicInt`, `AtomicU8` …
`AtomicU64` oraz `AtomicPtr<T>` — komórki skalarne i surowy wskaźnik. Nie ma
atomowo podmienianego wskaźnika współdzielonego, więc nie istnieje ścieżka
odczytu wolna od oczekiwania (wait-free) dla całej wartości.
:::

Biblioteka standardowa oferuje natomiast `RwLock<Shared<T>>`: czytający
współdzielą dostęp, piszący podmienia uchwyt, a stara wartość pozostaje
żywa tak długo, jak długo dowolny czytający trzyma swoje `Shared<_>`.

```verum
let config = RwLock.new(Shared.new(Config.default()));

// Czytający — współdzielony i tani, choć nie wait-free:
{
    let snapshot = config.read().clone();     // klonuje uchwyt, a nie obiekt Config
    process(&snapshot);
}

// Piszący — rzadko, podmienia cały uchwyt:
let fresh = Config.new();          // konstruktor zadeklarowany powyżej na tej stronie
*config.write() = Shared.new(fresh);
```

Sklonowanie `Shared` wewnątrz strażnika odczytu i natychmiastowe
zwolnienie strażnika jest tu kluczowe: praca w `process` wykonuje się
już poza blokadą, dzięki czemu wolny czytający nie blokuje piszącego.

## Pułapki {#pitfalls}

### Dwa `borrow_mut` na `RefCell` {#two-borrowmut-on-refcell}

```verum
let r = cell.borrow_mut();
let q = cell.borrow_mut();       // PANIKA — drugie mutowalne wypożyczenie
```

Utrzymuj małe zakresy wypożyczeń; kończ je (`drop(r);`) przed kolejnym
`borrow_mut`. Możesz też przeprojektować kod, aby całkowicie uniknąć
zagnieżdżonych mutacji.

### Trzymanie strażnika `Mutex` przez punkt `.await` {#holding-a-mutex-guard-across-await}

```verum
let guard = cache.lock().await;
let resp = Http.get(&url).await?;     // TRZYMA MUTEX podczas operacji I/O
guard.insert(key, resp);
```

Wstrzymuje to wszystkich pozostałych wywołujących aż do zakończenia
żądania HTTP. Przebuduj kod tak, aby wykonywać obliczenia poza blokadą:

```verum
let resp = Http.get(&url).await?;
cache.lock().await.insert(key, resp);
```

### `Cell` dla typów innych niż `Copy` i `Clone` {#cell-for-non-copy-non-clone-types}

`Cell<Large>`, gdzie `Large: !Copy`, wymusza użycie `.take() + restore` —
co jest niewygodne. Dla takich typów preferuj `RefCell`.

### Panika w inicjalizatorze `OnceLock` {#oncelock-initialiser-panicking}

Jeśli inicjalizator przekazany do `OnceLock.get_or_init` spanikuje,
komórka **pozostaje niezainicjalizowana** — kolejne wywołanie ponowi próbę.
Jeśli chcesz zachowania typu „trwały błąd”, użyj `OnceLock.get_or_try_init(|| ...)`
i obsłuż `Err`.

## Zobacz także {#see-also}

- **[`stdlib/base`](/pl/docs/stdlib/base)** — `Cell`, `RefCell`,
  `OnceCell`, `LazyCell`.
- **[`stdlib/sync`](/pl/docs/stdlib/sync)** — prymitywy bezpieczne wątkowo.
- **[Współdzielenie stanu](/pl/docs/cookbook/shared-state)** — strategie
  współdzielenia między zadaniami.
- **[Współdzielona własność](/pl/docs/cookbook/shared-ownership)** — `Shared`,
  `Rc`, `Weak`.
- **[language/memory-model](/pl/docs/language/memory-model)** — fundamenty
  modelu własności, od których wewnętrzna mutowalność stanowi odstępstwo.
