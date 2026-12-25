---
title: Mutabilità interna
description: Mutare attraverso un riferimento immutabile — Cell, RefCell, OnceCell, LazyCell, Atomics, Mutex, RwLock, OnceLock.
locale: "it"
canonicalId: "cookbook/interior-mutability"
canonicalSha256: "ce4c5acc7319096a"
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

## Matrice decisionale {#decision-matrix}

| Cella             | Sync? | Quando usarla                                                |
|-------------------|-------|--------------------------------------------------------------|
| `Cell<T>`         | No    | `T: Copy`, single-thread, semplice scambio di valori.        |
| `RefCell<T>`      | No    | Single-thread, prestiti verificati a runtime.                |
| `OnceCell<T>`     | No    | Single-thread, **scrittura singola**.                        |
| `LazyCell<T>`     | No    | Single-thread, inizializzazione al primo accesso.            |
| `AtomicU64`, …    | Sì    | Multi-thread, tipi primitivi.                                |
| `Mutex<T>`        | Sì    | Multi-thread, qualsiasi `T: Send`; uno scrittore alla volta. |
| `RwLock<T>`       | Sì    | Multi-thread, prevalenza di letture.                         |
| `OnceLock<T>`     | Sì    | Multi-thread, scrittura singola.                             |
| `AtomicArc<T>`    | Sì    | Multi-thread, scambio atomico di interi valori.              |

## `Cell<T>` — scambio per copia {#cell-copy-swap}

```verum
type Counter is { n: Cell<Int> };

implement Counter {
    public fn new() -> Counter { Counter { n: Cell.new(0) } }

    public fn inc(&self) { self.n.set(self.n.get() + 1); }
    public fn get(&self) -> Int { self.n.get() }
}
```

Nota `inc(&self)` — accetta un riferimento condiviso, non `&mut`. I metodi
`set` e `get` di `Cell` funzionano attraverso `&self` perché è la cella stessa
a costituire l'eccezione esplicita.

**`T` deve implementare `Copy`** per `.get()`. Per `Clone`, usa `.take()`
(che sostituisce il valore della cella con `Default.default()`) + ripristino.

```verum
let v: Text = cell.take();               // estrae il valore, lascia ""
process(&v);
cell.set(v);                              // ripristina
```

## `RefCell<T>` — controllo dei prestiti a runtime {#refcell-runtime-borrow-check}

```verum
type Notes is { entries: RefCell<List<Text>> };

implement Notes {
    public fn new() -> Notes { Notes { entries: RefCell.new(List.new()) } }

    public fn add(&self, note: Text) {
        self.entries.borrow_mut().push(note);     // va in panic in caso di prestito concorrente
    }
    public fn count(&self) -> Int {
        self.entries.borrow().len()
    }
    public fn snapshot(&self) -> List<Text> {
        self.entries.borrow().clone()
    }
}
```

`RefCell` impone a runtime **un solo `borrow_mut` oppure più `borrow`**.
Una violazione provoca un panic. Mantieni brevi gli ambiti dei prestiti;
rilasciali esplicitamente con `drop` se necessario:

```verum
let r = cell.borrow_mut();
// ... aggiorna r ...
drop(r);
// ... il prestito successivo è ora consentito ...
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
static LOG_LEVEL: OnceCell<LogLevel> = OnceCell.new();

fn log_level() -> LogLevel {
    *LOG_LEVEL.get_or_init(|| {
        env.var("LOG_LEVEL")
            .and_then(|s| LogLevel.parse(&s).ok())
            .unwrap_or(LogLevel.Info)
    })
}
```

`.get_or_init(|| ...)` è idempotente — l'inizializzatore viene eseguito al
massimo una volta e il risultato viene memorizzato nella cache.

### `.set()` vs `.get_or_init()` {#set-vs-getorinit}

- `.set(v)` — imposta il valore se non è inizializzato; altrimenti restituisce `Err(v)`.
- `.get_or_init(|| compute())` — inizializza se necessario, restituisce `&T`.
- `.get_or_try_init(|| compute_result())` — equivalente, ma con
  `Result<T, E>`.

## `LazyCell<T>` — lazy + in cache {#lazycell-lazy-cached}

```verum
type Config is { data: LazyCell<Data> };

implement Config {
    public fn new() -> Config {
        Config { data: LazyCell.new(|| load_config_from_disk()) }
    }
    public fn get(&self) -> &Data { self.data.force() }
}
```

Simile a `OnceCell.get_or_init`, ma l'inizializzatore è incorporato nella
cella. Ideale per calcoli costosi che potresti non eseguire mai.

## Equivalenti thread-safe (`core.sync`) {#thread-safe-equivalents-core-sync}

```verum
// Single-thread Cell<u64>   →   multi-thread AtomicU64
static HITS: AtomicU64 = AtomicU64.new(0);
HITS.fetch_add(1, MemoryOrdering.Relaxed);

// Single-thread RefCell<T>  →   multi-thread Mutex<T>
let state = Shared.new(Mutex.new(State.default()));

// Single-thread OnceCell<T> →   multi-thread OnceLock<T>
static CONFIG: OnceLock<Config> = OnceLock.new();
let cfg = CONFIG.get_or_init(|| load_config());

// Stato condiviso a prevalenza di letture →   RwLock<T>
let cache = Shared.new(RwLock.new(Map.new()));
```

Le forme delle API si rispecchiano intenzionalmente — il codice passa da
single-thread a multi-thread sostituendo i tipi e (talvolta) aggiungendo
`.await`.

## Atomici {#atomics}

Le operazioni atomiche su tipi primitivi passano attraverso i tipi `AtomicT` in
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

Gli ordinamenti di memoria — `Relaxed`, `Acquire`, `Release`, `AcqRel`,
`SeqCst` — seguono il modello del C++. Usa `SeqCst` se non sai di quale
ordinamento hai bisogno; è la scelta conservativa.

## `Mutex<T>` — singolo scrittore, più consumatori {#mutex-single-writer-multi-consumer}

```verum
let cache = Shared.new(Mutex.new(Map.new()));

async fn record(key: Text, value: Int, cache: &Shared<Mutex<Map<Text, Int>>>) {
    let mut guard = cache.lock().await;
    guard.insert(key, value);
}                                           // la guardia viene rilasciata, lock liberato
```

In Verum, **i mutex sono asincroni per impostazione predefinita** — acquisire
un lock conteso sospende il task corrente invece di bloccare il thread del
sistema operativo. Usa `.lock_blocking()` solo in codice non asincrono (e
pensaci due volte).

### Avvelenamento (poisoning) {#poisoning}

Se un task va in panic mentre detiene un `Mutex`, il mutex risulta **avvelenato**
(*poisoned*). Le chiamate successive a `lock()` restituiscono `Err(PoisonError)`
che trasporta il valore interno ancora accessibile (ma potenzialmente incoerente).
Sta a te decidere se recuperarlo.

## `RwLock<T>` — molti lettori, uno scrittore {#rwlock-many-readers-one-writer}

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

Il valore concreto viene fornito nel punto in cui il contesto è provvisto, non
nella clausola `using` — `provide Settings = Shared.new(RwLock.new(...));`. Una
clausola `using` elenca i contesti (eventualmente con alias tramite `as`), ma non
ne vincola i tipi.

`read()` restituisce una guardia di sola lettura; ne possono coesistere molte.
`write()` restituisce una guardia esclusiva. La starvation degli scrittori è
prevenuta dalla politica di scheduling predefinita.

## Scambio di valori interi — stato con letture frequenti {#swapping-whole-values-read-heavy-state}

:::caution{title="`AtomicArc<T>` non esiste"}
`core/sync/atomic.vr` dispone di `AtomicBool`, `AtomicInt`, `AtomicU8` …
`AtomicU64` e `AtomicPtr<T>` — celle scalari e un puntatore raw. Non esiste
alcun puntatore condiviso scambiabile atomicamente, quindi non c'è un percorso
di lettura wait-free per un intero valore.
:::

Ciò che offre la libreria è `RwLock<Shared<T>>`: i lettori condividono, lo
scrittore sostituisce l'handle e il vecchio valore rimane vivo finché almeno
un lettore detiene ancora il proprio `Shared<_>`.

```verum
let config = RwLock.new(Shared.new(Config.default()));

// Lettore — condiviso ed economico, ma non wait-free:
{
    let snapshot = config.read().clone();     // clona l'handle, non la Config
    process(&snapshot);
}

// Scrittore — raro, sostituisce l'intero handle:
let fresh = Config.new();          // il costruttore dichiarato sopra in questa pagina
*config.write() = Shared.new(fresh);
```

Clonare `Shared` all'interno della guardia di lettura e rilasciare subito la
guardia è il punto chiave: il lavoro in `process` viene poi eseguito fuori dal
lock, così un lettore lento non blocca lo scrittore.

## Insidie comuni {#pitfalls}

### Due `borrow_mut` su `RefCell` {#two-borrowmut-on-refcell}

```verum
let r = cell.borrow_mut();
let q = cell.borrow_mut();       // PANIC — secondo prestito mutabile
```

Mantieni piccoli gli ambiti di prestito; terminalo (`drop(r);`) prima del
`borrow_mut` successivo. Oppure ristruttura il codice per evitare del tutto la
mutazione annidata.

### Mantenere una guardia di `Mutex` attraverso `.await` {#holding-a-mutex-guard-across-await}

```verum
let guard = cache.lock().await;
let resp = Http.get(&url).await?;     // MANTIENE IL MUTEX durante l'I/O
guard.insert(key, resp);
```

Questo blocca ogni altro chiamante fino al completamento dell'HTTP. Ristruttura
il codice per eseguire il calcolo fuori dal lock:

```verum
let resp = Http.get(&url).await?;
cache.lock().await.insert(key, resp);
```

### Cell per tipi non-`Copy` e non-`Clone` {#cell-for-non-copy-non-clone-types}

`Cell<Large>` dove `Large: !Copy` costringe a usare `.take() + restore` —
scomodo. Preferisci `RefCell` per questo tipo di dati.

### Panico nell'inizializzatore di `OnceLock` {#oncelock-initialiser-panicking}

Se l'inizializzatore passato a `OnceLock.get_or_init` va in panic, la cella
**rimane non inizializzata** — la chiamata successiva riproverà. Se vuoi
ottenere un "fallimento permanente", usa `OnceLock.get_or_try_init(|| ...)` e
gestisci `Err`.

## Vedi anche {#see-also}

- **[`stdlib/base`](/it/docs/stdlib/base)** — `Cell`, `RefCell`,
  `OnceCell`, `LazyCell`.
- **[`stdlib/sync`](/it/docs/stdlib/sync)** — primitive thread-safe.
- **[Stato condiviso](/it/docs/cookbook/shared-state)** — strategie di
  condivisione multi-task.
- **[Proprietà condivisa](/it/docs/cookbook/shared-ownership)** — `Shared`,
  `Rc`, `Weak`.
- **[language/memory-model](/it/docs/language/memory-model)** — le basi del
  modello di proprietà da cui la mutabilità interna deroga.
