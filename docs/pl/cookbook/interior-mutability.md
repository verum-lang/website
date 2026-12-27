---
title: "Wewnętrzna mutowalność"
description: "Mutowanie przez niemutowalną referencję — Cell, RefCell, OnceCell, LazyCell, typy atomowe, Mutex, RwLock, OnceLock."
locale: "pl"
canonicalId: "cookbook/interior-mutability"
canonicalSha256: "9e990ef99d57eeb6"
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

## Szybki start {#quick-start}

Mutuj współdzielony stan przez `&self`, łącząc `AtomicInt` dla liczników
bez blokad, `Mutex<T>` dla strzeżonych aktualizacji oraz `OnceLock<T>` dla
konfiguracji zapisywanej jednokrotnie:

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

## Macierz decyzyjna {#decision-matrix}

| Komórka              | Sync? | Kiedy używać                                                        |
|----------------------|-------|---------------------------------------------------------------------|
| `Cell<T>`            | Nie   | `T: Clone`, jednowątkowo, podmiana wartości.                        |
| `RefCell<T>`         | Nie   | Jednowątkowo, wypożyczenia sprawdzane w czasie wykonania.           |
| `OnceCell<T>`        | Nie   | Jednowątkowo, **zapis tylko raz**.                                  |
| `LazyCell<T>`        | Nie   | Jednowątkowo, inicjalizacja przy pierwszym dostępie.                |
| `AtomicInt`, `AtomicU64`, … | Tak | Wielowątkowo, skalar o typie prymitywnym lub surowy wskaźnik.     |
| `Mutex<T>`           | Tak   | Wielowątkowo, dowolne `T: Send`; jeden posiadacz naraz.             |
| `RwLock<T>`          | Tak   | Wielowątkowo, przewaga odczytów.                                    |
| `OnceLock<T>`        | Tak   | Wielowątkowo, zapis tylko raz.                                      |

## `Cell<T>` — podmiana wartości {#cell-value-replacement}

```verum
mount core.base.cell.Cell;

type Counter is { n: Cell<Int> };

implement Counter {
    public fn new() -> Counter { Counter { n: Cell.new(0) } }

    public fn inc(&self) { self.n.set(self.n.get() + 1); }
    public fn get(&self) -> Int { self.n.get() }
}
```

Zwróć uwagę na `inc(&self)` — funkcja przyjmuje referencję współdzieloną,
a nie `&mut`. Metody `get`, `set`, `replace`, `update` oraz `swap` typu
`Cell` działają przez `&self`, ponieważ to sama komórka stanowi mechanizm
odstępstwa od niemutowalności.

**`T` musi implementować `Clone`** dla operacji na `Cell<T>` (`.get()`
zwraca sklonowaną wartość). Gdy chcesz przenieść wartość `Default` na
zewnątrz i zmodyfikować ją bez klonowania, użyj `.take()` (zastępuje
wartość komórki wynikiem `T.default()`), a następnie przywróć ją za
pomocą `.set()`:

```verum
let mut v: Text = cell.take();            // przenosi na zewnątrz, zostawia ""
process(&mut v);
cell.set(v);                              // przywraca
```

## `RefCell<T>` — sprawdzanie wypożyczeń w czasie wykonania {#refcell-runtime-borrow-check}

```verum
mount core.base.cell.RefCell;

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
let mut r = cell.borrow_mut();
// ... zaktualizuj r ...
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

Wywołanie `.get_or_init(|| ...)` jest idempotentne — inicjalizator
uruchamia się co najwyżej raz, wynik jest buforowany w pamięci podręcznej,
a metoda zwraca `T` przez wartość (co wymaga `T: Clone`). Dla globalnych
wartości bezpiecznych wątkowo lub inicjalizacji mogącej się nie powieść
użyj `OnceLock<T>` (`core.sync.once`).

### Operacje na `OnceCell` {#oncecell-operations}

- `.set(v)` — ustawia wartość, jeśli komórka jest niezainicjalizowana;
  zwraca `Result.Ok(())` lub `Result.Err(v)`, jeśli wartość została już
  ustawiona.
- `.get()` — zwraca `Maybe<T>` (klonując po inicjalizacji; `T: Clone`).
- `.get_or_init(|| compute())` — inicjalizuje w razie potrzeby i zwraca
  `T` przez wartość (`T: Clone`).
- `.take()` — wydobywa `Maybe<T>` i resetuje komórkę do stanu pustego
  (`T: Clone`).

`OnceCell` nie udostępnia `get_or_try_init`. Gdy inicjalizacja może się
nie powieść i potrzebujesz `Result<&T, E>`, użyj
`core.sync.once.OnceLock.get_or_try_init`.

## `LazyCell<T>` — leniwe obliczanie z buforowaniem {#lazycell-lazy-cached}

```verum
mount core.base.cell.LazyCell;

type Config is { data: LazyCell<Data> };

implement Config {
    public fn new() -> Config {
        Config { data: LazyCell.new(|| load_config_from_disk()) }
    }

    // Klonowanie przez wartość (wymaga Data: Clone):
    public fn get(&self) -> Data { self.data.force() }

    // Wypożyczenie przez referencję za pośrednictwem Deref (nie wymaga Clone):
    public fn as_ref(&self) -> &Data { &*self.data }
}
```

Działa podobnie do `OnceCell.get_or_init`, ale inicjalizator jest na
stałe wbudowany w komórkę. `force()` zwraca `T` przez wartość (`T: Clone`);
dereferencja (`*cell` / `&*cell`) wymusza ewaluację przy pierwszym
dostępie i wypożycza `&T` w miejscu bez wymogu `Clone`.

## Odpowiedniki bezpieczne wątkowo (`core.sync`) {#thread-safe-equivalents-core-sync}

```verum
mount core.base.memory.Shared;
mount core.sync.{AtomicU64, MemoryOrdering, Mutex, RwLock};
mount core.sync.once.OnceLock;

// Jednowątkowe Cell<UInt64>  →  wielowątkowe AtomicU64
static HITS: AtomicU64 = AtomicU64.new(0);
HITS.fetch_add(1, MemoryOrdering.Relaxed);

// Jednowątkowe RefCell<T>    →  wielowątkowe Mutex<T>
let state = Shared.new(Mutex.new(State.default()));

// Jednowątkowe OnceCell<T>   →  wielowątkowe OnceLock<T>
static CONFIG: OnceLock<Config> = OnceLock.new();
let cfg: &Config = CONFIG.get_or_init(|| load_config());

// Stan współdzielony głównie do odczytu  →  RwLock<T>
let cache = Shared.new(RwLock.new(Map<Text, Value>.new()));
```

Kształty tych API celowo są do siebie zbliżone — przejście z kodu
jednowątkowego do wielowątkowego polega na podmianie typów z
`core.base.cell` na ich odpowiedniki z `core.sync`.

## Typy atomowe {#atomics}

Operacje atomowe o rozmiarze typów prymitywnych przechodzą przez typy
w `core.sync.atomic`:

```verum
mount core.sync.atomic.{
    AtomicInt,     // 64-bitowy typ ze znakiem Int
    AtomicU8,      // 8-bitowy bez znaku Byte
    AtomicU16,     // 16-bitowy bez znaku UInt16
    AtomicU32,     // 32-bitowy bez znaku UInt32
    AtomicU64,     // 64-bitowy bez znaku UInt64
    AtomicBool,    // Bool
    AtomicPtr,     // surowy wskaźnik (&unsafe T)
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

Porządki pamięci — `Relaxed`, `Acquire`, `Release`, `AcqRel`,
`SeqCst` — podążają za modelem C++. Jeśli nie masz pewności, którego
porządku użyć, wybierz `SeqCst` — to konserwatywny wybór.

## `Mutex<T>` — jeden posiadacz, wielu konsumentów {#mutex-single-holder-multi-consumer}

```verum
mount core.base.memory.Shared;
mount core.sync.Mutex;

let cache = Shared.new(Mutex.new(Map<Text, Int>.new()));

fn record(key: Text, value: Int, cache: &Shared<Mutex<Map<Text, Int>>>) {
    let mut guard = cache.get().lock().unwrap();
    guard.insert(key, value);
}                                           // guard porzucony, blokada zwolniona
```

`core.sync.Mutex` jest **synchroniczną blokadą opartą na futexie systemu
operacyjnego**. `lock()` blokuje wywołujący wątek do czasu zwolnienia
blokady i zwraca `LockResult<MutexGuard<T>>`
(`Result<MutexGuard<T>, PoisonError<MutexGuard<T>>>`). Użyj `try_lock()`
dla próby nieblokującej. Utrzymuj krótkie sekcje krytyczne i nigdy nie
trzymaj `MutexGuard` przez punkt `.await`; dla stanu, który musi
pozostać zablokowany na czas pracy asynchronicznej, użyj aktora przez
kanał (zobacz [Współdzielenie stanu między zadaniami](/pl/docs/cookbook/shared-state)).

### Zatrucie (poisoning) {#poisoning}

`Mutex` niesie doradczą flagę zatrucia. Wywołanie `mutex.poison()`
oznacza blokadę jako zatrutą, dzięki czemu kolejne wywołania `lock()` i
`try_lock()` zwracają `Result.Err(PoisonError)` (przenoszący strażnika
przez `.into_inner()`, `.get_ref()` lub `.get_mut()`) aż do wywołania
`mutex.clear_poison()`. `MutexGuard.drop` nie zatruwa blokady
automatycznie przy rozwijaniu paniki; wywołujący wykrywający niespójny
stan przed wywołaniem paniki lub przerwaniem operacji powinni wywołać
`mutex.poison()` jawnie.

## `RwLock<T>` — wielu czytających, jeden piszący {#rwlock-many-readers-one-writer}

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

Podobnie jak `Mutex.lock()`, metody `RwLock.read()` i `RwLock.write()`
są synchroniczne i zwracają odpowiednio `LockResult<RwLockReadGuard<T>>`
oraz `LockResult<RwLockWriteGuard<T>>`. Wiele strażników odczytu może
współistnieć jednocześnie, natomiast strażnik zapisu jest wyłączny.
`core.sync.RwLock` stosuje sprawiedliwość z priorytetem piszącego, więc
nadchodzący czytający ustępują, gdy w kolejce oczekuje piszący.

## Podmiana całych wartości — stan z przewagą odczytów {#swapping-whole-values-read-heavy-state}

:::caution{title="AtomicArc<T> nie istnieje"}
`core.sync.atomic` udostępnia `AtomicBool`, `AtomicInt`, `AtomicU8`,
`AtomicU16`, `AtomicU32`, `AtomicU64` oraz `AtomicPtr<T>` — komórki
skalarne i surowy wskaźnik. Nie istnieje atomowo podmienialny wskaźnik
współdzielony, więc nie ma ścieżki odczytu wolnej od oczekiwania
(wait-free) dla całej wartości.
:::

Biblioteka oferuje natomiast `RwLock<Shared<T>>`: czytający
współdzielą dostęp, piszący podmienia uchwyt, a stara wartość pozostaje
żywa tak długo, jak długo dowolny czytający trzyma swoje `Shared<T>`.

```verum
mount core.base.memory.Shared;
mount core.sync.RwLock;

let config = RwLock.new(Shared.new(Config.default()));

// Czytający — współdzielony i tani, choć nie wait-free:
{
    let snapshot = config.read().unwrap().clone(); // klonuje uchwyt Shared, nie Config
    process(&snapshot);
}

// Piszący — rzadko, podmienia cały uchwyt:
let fresh = load_config();
*config.write().unwrap() = Shared.new(fresh);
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

### Trzymanie strażnika `Mutex` przez `.await` {#holding-a-mutex-guard-across-await}

```verum
// NIE RÓB TEGO — trzyma synchroniczną blokadę OS przez asynchroniczny punkt zawieszenia
let mut guard = cache.get().lock().unwrap();
let value = fetch_value(&url).await?;
guard.insert(key, value);
```

Wstrzymuje to każdego innego wywołującego aż do zakończenia I/O i może
zakleszczyć wątek roboczy. Przebuduj kod tak, aby wykonywać obliczenia
poza blokadą:

```verum
let value = fetch_value(&url).await?;
cache.get().lock().unwrap().insert(key, value);
```

### `Cell` dla typów dużych lub nieimplementujących `Clone` {#cell-for-large-or-non-clone-types}

`Cell<T>` wymaga `T: Clone`, a `.get()` klonuje przechowywaną wartość
przy każdym odczycie. Dla dużych struktur lub typów nieimplementujących
`Clone` preferuj `RefCell<T>`, aby czytający mogli wypożyczać `&T` w
miejscu bez klonowania.

### Panika w inicjalizatorze `OnceLock` a zwracanie `Err` {#oncelock-initialiser-panicking-vs-returning-err}

Jeśli domknięcie przekazane do `OnceLock.get_or_init` spanikuje,
wewnętrzny obiekt `Once` przechodzi w stan `OnceState.Poisoned`, a
kolejne wywołania `get_or_init` panikują z komunikatem
`"Once initializer panicked"`. Jedynie dostęp wyłączny przez
`OnceLock.take(&mut self)` resetuje komórkę do stanu
niezainicjalizowanego.

Jeśli inicjalizacja może się nie powieść w sposób odzyskiwalny i chcesz,
aby późniejsi wywołujący mogli spróbować ponownie, użyj
`OnceLock.get_or_try_init(|| ...)` i zwróć `Result.Err`: zwrócenie błędu
resetuje komórkę do stanu niezainicjalizowanego, dzięki czemu kolejny
wywołujący może podjąć próbę jeszcze raz.

## Zobacz także {#see-also}

- **[`stdlib/base`](/pl/docs/stdlib/base)** — `Cell`, `RefCell`,
  `OnceCell`, `LazyCell`.
- **[`stdlib/sync`](/pl/docs/stdlib/sync)** — prymitywy bezpieczne wątkowo.
- **[Współdzielenie stanu](/pl/docs/cookbook/shared-state)** — strategie
  współdzielenia między zadaniami.
- **[Współdzielona własność](/pl/docs/cookbook/shared-ownership)** —
  `Shared`, `Weak`, `Heap`.
- **[language/memory-model](/pl/docs/language/memory-model)** —
  fundamenty modelu własności, od których wewnętrzna mutowalność stanowi
  odstępstwo.
