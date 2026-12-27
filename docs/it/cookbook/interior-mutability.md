---
title: Mutabilità interna
description: Mutare attraverso un riferimento immutabile — Cell, RefCell, OnceCell, LazyCell, Atomics, Mutex, RwLock, OnceLock.
locale: "it"
canonicalId: "cookbook/interior-mutability"
canonicalSha256: "9e990ef99d57eeb6"
slug: "/it/docs/cookbook/interior-mutability"
---

# Mutabilità interna {#interior-mutability}

A volte è necessario mutare attraverso un `&T` — cache, inizializzazione
lazy, conteggio dei riferimenti, memoizzazione e occasionale stato
condiviso mutabile. Verum fornisce una cella per ogni scenario.

La regola pratica è: **preferisci la proprietà ordinaria; usa una cella solo
quando non puoi farne a meno**. La mutabilità interna è un'eccezione esplicita
alle normali regole di immutabilità, e ogni eccezione introduce un costo
cognitivo e a runtime.

## Avvio rapido {#quick-start}

Muta lo stato condiviso attraverso `&self` combinando `AtomicInt` per contatori
lock-free, `Mutex<T>` per aggiornamenti protetti e `OnceLock<T>` per la
configurazione a scrittura singola:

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

## Matrice decisionale {#decision-matrix}

| Cella             | Sync? | Quando usarla                                                |
|-------------------|-------|--------------------------------------------------------------|
| `Cell<T>`         | No    | `T: Clone`, single-thread, sostituzione del valore.          |
| `RefCell<T>`      | No    | Single-thread, prestiti verificati a runtime.                |
| `OnceCell<T>`     | No    | Single-thread, **scrittura singola**.                        |
| `LazyCell<T>`     | No    | Single-thread, inizializzazione al primo accesso.            |
| `AtomicInt`, `AtomicU64`, … | Sì | Multi-thread, scalare primitivo o puntatore grezzo.    |
| `Mutex<T>`        | Sì    | Multi-thread, qualsiasi `T: Send`; un detentore alla volta.  |
| `RwLock<T>`       | Sì    | Multi-thread, prevalenza di letture.                         |
| `OnceLock<T>`     | Sì    | Multi-thread, scrittura singola.                             |

## `Cell<T>` — sostituzione del valore {#cell-value-replacement}

```verum
mount core.base.cell.Cell;

type Counter is { n: Cell<Int> };

implement Counter {
    public fn new() -> Counter { Counter { n: Cell.new(0) } }

    public fn inc(&self) { self.n.set(self.n.get() + 1); }
    public fn get(&self) -> Int { self.n.get() }
}
```

Nota `inc(&self)` — accetta un riferimento condiviso, non `&mut`. I metodi
`get`, `set`, `replace`, `update` e `swap` di `Cell` operano attraverso `&self`
perché la cella costituisce l'eccezione esplicita.

**`T` deve implementare `Clone`** per le operazioni su `Cell<T>` (`.get()`
restituisce un valore clonato). Quando desideri estrarre un valore `Default`
e mutarlo senza clonarlo, usa `.take()` (che sostituisce il valore nella
cella con `T.default()`) e ripristinalo con `.set()`:

```verum
let mut v: Text = cell.take();            // estrae spostando, lascia ""
process(&mut v);
cell.set(v);                              // ripristina
```

## `RefCell<T>` — verifica dei prestiti a runtime {#refcell-runtime-borrow-check}

```verum
mount core.base.cell.RefCell;

type Notes is { entries: RefCell<List<Text>> };

implement Notes {
    public fn new() -> Notes { Notes { entries: RefCell.new(List.new()) } }

    public fn add(&self, note: Text) {
        self.entries.borrow_mut().push(note);     // va in panic su prestito concorrente
    }
    public fn count(&self) -> Int {
        self.entries.borrow().len()
    }
    public fn snapshot(&self) -> List<Text> {
        self.entries.borrow().clone()
    }
}
```

`RefCell` impone a runtime **un solo `borrow_mut` oppure molti `borrow`**.
La violazione provoca un panic. Mantieni brevi gli ambiti dei prestiti;
rilascia esplicitamente con `drop` se necessario:

```verum
let mut r = cell.borrow_mut();
// ... aggiorna r ...
drop(r);
// ... il prestito successivo è ora lecito ...
```

Alternative che non provocano panic:

```verum
match notes.entries.try_borrow_mut() {
    Result.Ok(mut w) => { w.push(note); }
    Result.Err(_)    => log("contended"),
}
```

## `OnceCell<T>` — inizializzazione singola {#oncecell-initialise-once}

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

`.get_or_init(|| ...)` è idempotente — l'inizializzatore viene eseguito al
massimo una volta, il risultato viene memorizzato in cache e il metodo
restituisce `T` per valore (richiedendo `T: Clone`). Usa `OnceLock<T>`
(`core.sync.once`) per variabili globali thread-safe o inizializzazioni
fallibili.

### Operazioni su `OnceCell` {#oncecell-operations}

- `.set(v)` — imposta se non inizializzata; restituisce `Result.Ok(())`,
  oppure `Result.Err(v)` se già impostata.
- `.get()` — restituisce `Maybe<T>` (clonando quando inizializzata;
  `T: Clone`).
- `.get_or_init(|| compute())` — inizializza se vuota e restituisce `T` per
  valore (`T: Clone`).
- `.take()` — estrae `Maybe<T>` e riporta la cella allo stato vuoto
  (`T: Clone`).

`OnceCell` non fornisce `get_or_try_init`. Quando l'inizializzazione può
fallire e ti serve `Result<&T, E>`, usa
`core.sync.once.OnceLock.get_or_try_init`.

## `LazyCell<T>` — lazy + cache {#lazycell-lazy-cached}

```verum
mount core.base.cell.LazyCell;

type Config is { data: LazyCell<Data> };

implement Config {
    public fn new() -> Config {
        Config { data: LazyCell.new(|| load_config_from_disk()) }
    }

    // Clone per valore (richiede Data: Clone):
    public fn get(&self) -> Data { self.data.force() }

    // Prestito per riferimento tramite Deref (non richiede Clone):
    public fn as_ref(&self) -> &Data { &*self.data }
}
```

Simile a `OnceCell.get_or_init`, ma l'inizializzatore è incorporato nella
cella. `force()` restituisce `T` per valore (`T: Clone`); la dereferenziazione
(`*cell` / `&*cell`) forza la valutazione al primo accesso e prende in
prestito `&T` sul posto senza richiedere `Clone`.

## Equivalenti thread-safe (`core.sync`) {#thread-safe-equivalents-core-sync}

```verum
mount core.base.memory.Shared;
mount core.sync.{AtomicU64, MemoryOrdering, Mutex, RwLock};
mount core.sync.once.OnceLock;

// Single-thread Cell<UInt64>  →  multi-thread AtomicU64
static HITS: AtomicU64 = AtomicU64.new(0);
HITS.fetch_add(1, MemoryOrdering.Relaxed);

// Single-thread RefCell<T>    →  multi-thread Mutex<T>
let state = Shared.new(Mutex.new(State.default()));

// Single-thread OnceCell<T>   →  multi-thread OnceLock<T>
static CONFIG: OnceLock<Config> = OnceLock.new();
let cfg: &Config = CONFIG.get_or_init(|| load_config());

// Stato condiviso a prevalenza di letture → RwLock<T>
let cache = Shared.new(RwLock.new(Map<Text, Value>.new()));
```

Le forme delle API si rispecchiano intenzionalmente — il codice passa da
single-thread a multi-thread sostituendo i tipi di `core.base.cell` con le
rispettive controparti di `core.sync`.

## Atomici {#atomics}

Le operazioni atomiche su dimensioni primitive passano per i tipi in
`core.sync.atomic`:

```verum
mount core.sync.atomic.{
    AtomicInt,     // Int con segno a 64 bit
    AtomicU8,      // Byte senza segno a 8 bit
    AtomicU16,     // UInt16 senza segno a 16 bit
    AtomicU32,     // UInt32 senza segno a 32 bit
    AtomicU64,     // UInt64 senza segno a 64 bit
    AtomicBool,    // Bool
    AtomicPtr,     // puntatore grezzo (&unsafe T)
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

Gli ordinamenti di memoria — `Relaxed`, `Acquire`, `Release`, `AcqRel`,
`SeqCst` — seguono il modello del C++. Usa `SeqCst` se non sai di quale
ordinamento hai bisogno; è la scelta conservativa.

## `Mutex<T>` — un solo detentore, più consumatori {#mutex-single-holder-multi-consumer}

```verum
mount core.base.memory.Shared;
mount core.sync.Mutex;

let cache = Shared.new(Mutex.new(Map<Text, Int>.new()));

fn record(key: Text, value: Int, cache: &Shared<Mutex<Map<Text, Int>>>) {
    let mut guard = cache.get().lock().unwrap();
    guard.insert(key, value);
}                                           // la guardia viene rilasciata, il lock si libera
```

`core.sync.Mutex` è un **lock sincrono basato sui futex del sistema
operativo**. `lock()` blocca il thread chiamante finché il lock non è
disponibile e restituisce `LockResult<MutexGuard<T>>`
(`Result<MutexGuard<T>, PoisonError<MutexGuard<T>>>`). Usa `try_lock()` per
un tentativo non bloccante. Mantieni brevi le sezioni critiche e non
trattenere mai un `MutexGuard` attraverso un punto `.await`; per uno stato
che deve restare bloccato durante lavoro asincrono, usa un attore su un
canale (vedi [Condivisione dello stato tra task](/it/docs/cookbook/shared-state)).

### Avvelenamento (Poisoning) {#poisoning}

`Mutex` trasporta un flag consultivo di avvelenamento. Chiamare
`mutex.poison()` contrassegna il lock come avvelenato cosicché le
chiamate successive a `lock()` e `try_lock()` restituiscano
`Result.Err(PoisonError)` (che trasporta la guardia tramite `.into_inner()`,
`.get_ref()` o `.get_mut()`) finché non viene chiamato
`mutex.clear_poison()`. `MutexGuard.drop` non avvelena automaticamente
durante lo svolgimento di un panic; i chiamanti che rilevano uno stato
incoerente prima di andare in panic o interrompere un'operazione dovrebbero
chiamare esplicitamente `mutex.poison()`.

## `RwLock<T>` — molti lettori, uno scrittore {#rwlock-many-readers-one-writer}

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

Come `Mutex.lock()`, `RwLock.read()` e `RwLock.write()` sono sincroni e
restituiscono `LockResult<RwLockReadGuard<T>>` e
`LockResult<RwLockWriteGuard<T>>`. Molte guardie di lettura possono
coesistere, mentre una guardia di scrittura è esclusiva. `core.sync.RwLock`
adotta un'equità con preferenza allo scrittore, così i lettori in arrivo
cedono il passo quando uno scrittore è in coda.

## Scambio di interi valori — stato a prevalenza di letture {#swapping-whole-values-read-heavy-state}

:::caution{title="AtomicArc<T> non esiste"}
`core.sync.atomic` fornisce `AtomicBool`, `AtomicInt`, `AtomicU8`,
`AtomicU16`, `AtomicU32`, `AtomicU64` e `AtomicPtr<T>` — celle scalari e un
puntatore grezzo. Non esiste un puntatore condiviso scambiabile
atomicamente, quindi non esiste un percorso di lettura wait-free per un
intero valore.
:::

Ciò che la libreria mette a disposizione è `RwLock<Shared<T>>`: i lettori
condividono, lo scrittore sostituisce l'handle e il vecchio valore rimane in
vita finché un qualsiasi lettore detiene ancora il proprio `Shared<T>`.

```verum
mount core.base.memory.Shared;
mount core.sync.RwLock;

let config = RwLock.new(Shared.new(Config.default()));

// Lettore — condiviso ed economico, sebbene non wait-free:
{
    let snapshot = config.read().unwrap().clone(); // clona l'handle Shared, non Config
    process(&snapshot);
}

// Scrittore — raro, sostituisce l'intero handle:
let fresh = load_config();
*config.write().unwrap() = Shared.new(fresh);
```

Clonare `Shared` dentro la guardia di lettura e rilasciare immediatamente la
guardia è il punto centrale: il lavoro in `process` viene poi eseguito fuori
dal lock, così un lettore lento non blocca lo scrittore.

## Insidie {#pitfalls}

### Due `borrow_mut` su `RefCell` {#two-borrowmut-on-refcell}

```verum
let r = cell.borrow_mut();
let q = cell.borrow_mut();       // PANIC — secondo prestito mutabile
```

Mantieni piccoli gli ambiti di prestito; terminalo (`drop(r);`) prima del
successivo `borrow_mut`. Oppure ristruttura il codice per evitare del tutto
la mutazione annidata.

### Trattenere una guardia `Mutex` attraverso `.await` {#holding-a-mutex-guard-across-await}

```verum
// DA NON FARE — trattiene un lock sincrono del sistema operativo attraverso un punto di sospensione asincrono
let mut guard = cache.get().lock().unwrap();
let value = fetch_value(&url).await?;
guard.insert(key, value);
```

Ciò blocca ogni altro chiamante fino al completamento dell'I/O e può mandare
in deadlock un thread worker. Ristruttura per calcolare fuori dal lock:

```verum
let value = fetch_value(&url).await?;
cache.get().lock().unwrap().insert(key, value);
```

### `Cell` per tipi grandi o non `Clone` {#cell-for-large-or-non-clone-types}

`Cell<T>` richiede `T: Clone`, e `.get()` clona il valore memorizzato a
ogni lettura. Per strutture grandi o tipi non `Clone`, preferisci
`RefCell<T>` così i lettori possono prendere in prestito `&T` sul posto
senza clonare.

### Panic nell'inizializzatore di `OnceLock` rispetto al ritorno di `Err` {#oncelock-initialiser-panicking-vs-returning-err}

Se la closure passata a `OnceLock.get_or_init` va in panic, il `Once`
sottostante transita a `OnceState.Poisoned` e le chiamate successive a
`get_or_init` vanno in panic con `"Once initializer panicked"`. Solo
l'accesso esclusivo tramite `OnceLock.take(&mut self)` riporta la cella
allo stato non inizializzato.

Se l'inizializzazione può fallire in modo recuperabile e vuoi che i
chiamanti successivi possano riprovare, usa `OnceLock.get_or_try_init(|| ...)`
e restituisci `Result.Err`: restituire un errore riporta la cella allo stato
non inizializzato affinché un chiamante successivo possa riprovare.

## Vedi anche {#see-also}

- **[`stdlib/base`](/it/docs/stdlib/base)** — `Cell`, `RefCell`,
  `OnceCell`, `LazyCell`.
- **[`stdlib/sync`](/it/docs/stdlib/sync)** — primitive thread-safe.
- **[Stato condiviso](/it/docs/cookbook/shared-state)** — strategie di
  condivisione multi-task.
- **[Proprietà condivisa](/it/docs/cookbook/shared-ownership)** — `Shared`,
  `Weak`, `Heap`.
- **[language/memory-model](/it/docs/language/memory-model)** — la base
  sulla proprietà a cui la mutabilità interna deroga.
