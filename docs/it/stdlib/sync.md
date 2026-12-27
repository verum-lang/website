---
sidebar_position: 2
title: sync
description: Atomiche, Mutex, RwLock, Once, Semaphore, Condvar, Barrier, WaitGroup — primitive di sincronizzazione dei thread.
status: partial
status_detail: "Le API di sincronizzazione hanno una copertura parziale nei backend. La durata di vita dei guard di Mutex resta incompleta in entrambi i backend di esecuzione. OnceLock nativo supporta la pubblicazione e la lettura di un intero da thread in competizione su macOS. Le chiamate con inizializzatori generici e alcuni wrapper che inoltrano un record preso in prestito hanno un supporto nativo limitato."
status_defects:
  - area: "MutexGuard"
    summary: "L'interprete può segnalare un lock rilasciato mentre il suo guard è ancora nello scope. Anche la pulizia nativa all'uscita dallo scope è incompleta."
  - area: "Condvar"
    summary: "Un worker ThreadBuilder che chiama lock o notify_one può essere rifiutato durante il type checking. La pulizia dei guard nativi e il supporto futex specifico per il target limitano le attese bloccanti."
  - area: "OnceLock"
    summary: "La compilazione nativa può rifiutare chiamate tramite un inizializzatore generico. Un wrapper che inoltra un riferimento a un record memorizzato può fallire quando il chiamante legge un campo."
locale: "it"
canonicalId: "stdlib/sync"
canonicalSha256: "d4cc667ae03d24dd"
slug: "/it/docs/stdlib/sync"
---

# `core.sync` — Primitive di sincronizzazione {#core-sync-synchronisation-primitives}

Operazioni atomiche, tipi di locking, variabili di condizione, barriere
e protocolli marcatori `Send`/`Sync`.

### Stratificazione in ring e percorsi di mount {#ring-layering-and-mount-paths}

`core.sync` abbraccia due ring della libreria standard poiché le primitive atomiche risiedono al confine tra hardware e syscall mentre i contenitori con lock risiedono nel livello dati:

| Livello | Modulo | Ring | Riesportato da `core.sync`? |
|---|---|---|---|
| **Atomiche e lock a basso livello** | `core.sync.atomic` | **Ring 1 (`platform`, coeso)** | `AtomicInt`, `AtomicU8`..`AtomicU64`, `AtomicBool`, `AtomicPtr`, `MemoryOrdering`, `AtomicOrdering`, `fence` sono riesportati; monta `SpinLock` e `FutexLock` esplicitamente da `core.sync.atomic`. |
| **Primitive di livello superiore** | `core.sync` (`mutex`, `rwlock`, `once`, `semaphore`, `condvar`, `barrier`, `waitgroup`) | **Ring 2 (`data`)** | Tipi principali riesportati da `core.sync`; monta `OnceLock` esplicitamente da `core.sync.once`, e `LockResult`, `TryLockResult`, `PoisonError`, `TryLockError` da `core.sync.mutex`. |

| File | Ring | Contenuto |
|---|---|---|
| `atomic.vr` | Ring 1 | `AtomicInt`, `AtomicU8`..`AtomicU64`, `AtomicBool`, `AtomicPtr<T>`, `MemoryOrdering` (`Relaxed`/`Acquire`/`Release`/`AcqRel`/`SeqCst`), alias `AtomicOrdering`, `fence(order)`, `SpinLock`, `FutexLock` |
| `mutex.vr` | Ring 2 | `Mutex<T>`, `MutexGuard<T>`, `LockResult<T>`, `TryLockResult<T>`, `PoisonError<T>`, `TryLockError<T>` |
| `rwlock.vr` | Ring 2 | `RwLock<T>`, `RwLockReadGuard<T>`, `RwLockWriteGuard<T>` |
| `once.vr` | Ring 2 | `Once`, `OnceState` (`New`/`InProgress`/`Done`/`Poisoned`), `OnceLock<T>` |
| `semaphore.vr` | Ring 2 | `Semaphore`, `SemaphoreGuard` |
| `condvar.vr` | Ring 2 | `Condvar`, `CondvarNotifyGuard`, `WaitTimeoutResult`, `producer_consumer_pair<T>` |
| `barrier.vr` | Ring 2 | `Barrier`, `BarrierWaitResult`, `Phaser`, `CountDownLatch` |
| `waitgroup.vr` | Ring 2 | `WaitGroup` |
| `mod.vr` | Ring 2 | Riesportazioni di livello superiore + implementazioni dei protocolli marcatori `Send`/`Sync` + `prelude` |

Tutti i lock in questo modulo sono **basati su futex**: in caso di contesa il thread viene sospeso
(o il task sui runtime asincroni) anziché eseguire busy-spinning.

## Avvio rapido {#quick-start}

```verum
mount core.sync.{AtomicInt, MemoryOrdering, Mutex, Once};

fn main() {
    let counter = AtomicInt.new(0);
    counter.fetch_add(1, MemoryOrdering.Relaxed);
    assert_eq(counter.load(MemoryOrdering.Acquire), 1);

    let shared = Mutex.new(41);
    let mut guard = match shared.lock() {
        Result.Ok(g) => g,
        Result.Err(p) => p.into_inner(),
    };
    *guard = *guard + 1;
    assert_eq(*guard, 42);

    let init = Once.new();
    let mut runs = 0;
    init.call_once(|| { runs = runs + 1; });
    init.call_once(|| { runs = runs + 1; });
    assert_eq(runs, 1);
}
```

### Scelta di una primitiva di sincronizzazione {#choosing-a-primitive}

| Esigenza | Primitiva | Note |
|---|---|---|
| Singolo contatore, flag o puntatore lock-free | `AtomicInt` / `AtomicU*` / `AtomicBool` / `AtomicPtr<T>` | Overhead minimo; scegliere esplicitamente `MemoryOrdering`. |
| Mutua esclusione su stato mutabile condiviso | `Mutex<T>` | Accesso esclusivo; poisoning consultivo (`mutex.poison()`). |
| Stato condiviso a prevalenza di lettura con scrittori occasionali | `RwLock<T>` | Lettori concorrenti, scritture esclusive con precedenza agli scrittori. |
| Inizializzazione lazy una tantum | `Once` / `OnceLock<T>` | Esegue un inizializzatore una sola volta; `OnceLock<T>` memorizza il risultato. |
| Permessi di concorrenza limitata | `Semaphore` / `SemaphoreGuard` | Conteggio di permessi; `Semaphore.binary()` equivale a `new(1)`. |
| Attesa finché un predicato non diventa vero | `Condvar` + `Mutex<T>` | Ricontrollare il predicato in un ciclo tramite `wait_while`. |
| Rendezvous / fasi di N thread a dimensione fissa | `Barrier` / `Phaser` / `CountDownLatch` | Un solo `is_leader()` per generazione di `Barrier`. |
| Attesa del completamento di un gruppo dinamico di task | `WaitGroup` | `add(n)` prima dell'avvio, `done()` per ciascun worker, `wait()` per attendere il termine. |
| Task asincroni non bloccanti su un esecutore | [`core.async`](/it/docs/stdlib/async) | Preferire i canali asincroni, `AsyncSemaphore` e `Nursery` invece di bloccare i thread del sistema operativo. |

## Stato del modulo {#module-status}

Ogni modulo `core.sync.*` porta uno stato di conformità esplicito — stesso
contratto di [`core.base`](./base.md#module-status),
[`core.collections`](./collections.md#module-status) e
[`core.time`](./time.md#module-status). La riga di stato rappresenta la tabella di verità
sull'API pubblica del modulo esercitata da `core-tests/sync/<module>/`
per l'interprete (Livello 0) e la compilazione nativa AOT (Livello 1). Leggi la copertura
di ciascuna riga insieme alle limitazioni del backend riportate sotto; un risultato nell'interprete
non costituisce una garanzia di parità nativa. I nomi degli stati seguono la
[convenzione condivisa](./status-convention.md#status-keywords).

| Modulo | Stato | Suite di conformità |
|---|---|---|
| `atomic.vr`    | **stable** | [core-tests/sync/atomic](https://github.com/verum-lang/verum/tree/main/core-tests/sync/atomic) — disgiunzione delle varianti di `MemoryOrdering`, iniettività del token canonico `name()` e leggi di `Eq`; round-trip a singolo thread di `AtomicInt`/`AtomicBool` per load/store/fetch_add. La contesa atomica dal vivo è coperta nella suite di conformità a livello di linguaggio. |
| `mutex.vr` | **partial** | [core-tests/sync/mutex](https://github.com/verum-lang/verum/tree/main/core-tests/sync/mutex) — i controlli di costruzione e stato di poison non garantiscono la durata di vita del guard. Vedi le limitazioni del backend sotto. |
| `rwlock.vr` | **partial** | [core-tests/sync/rwlock](https://github.com/verum-lang/verum/tree/main/core-tests/sync/rwlock) — il sorgente definisce precedenza agli scrittori, recupero dal poison e code di attesa separate; il passaggio concorrente dei guard necessita ancora di validazione runtime end-to-end. |
| `semaphore.vr` | **stable** | [core-tests/sync/semaphore](https://github.com/verum-lang/verum/tree/main/core-tests/sync/semaphore) — cicli sequenziali di `try_acquire`/`release`/`try_acquire_many`/`release_many`, aggiornamenti di capacità e disponibilità di `add_permits`, `forget_permit` ed equivalenza tra `binary()` e `new(1)`. La contesa dal vivo è nelle specifiche L2. |
| `condvar.vr` | **partial** | [core-tests/sync/condvar](https://github.com/verum-lang/verum/tree/main/core-tests/sync/condvar) — l'API pubblica supporta attese con predicato, timeout e recupero del guard. La consegna delle notifiche bloccanti presenta limitazioni nell'interprete e in nativo descritte sotto. [Variabile di condizione](#condvar-condition-variable) |
| `barrier.vr`   | **stable** | [core-tests/sync/barrier](https://github.com/verum-lang/verum/tree/main/core-tests/sync/barrier) — `Barrier.new`, i metodi di accesso, `BarrierWaitResult`, `Default`, `Phaser.new`, i metodi di accesso atomici e il percorso rapido a contatore zero di `CountDownLatch.new` superano i test; i percorsi di attesa dipendenti da futex sono coperti in L2. |
| `waitgroup.vr` | **partial** | [core-tests/sync/waitgroup](https://github.com/verum-lang/verum/tree/main/core-tests/sync/waitgroup) — supportato dalla tabella di handle dell'interprete di Livello 0 in `crates/verum_vbc/src/interpreter/waitgroup.rs`; la copertura concorrente dal vivo di `wait()`/`done()` è in L2. |
| `once.vr`      | **stable** | [core-tests/sync/once](https://github.com/verum-lang/verum/tree/main/core-tests/sync/once) — disgiunzione delle varianti di `OnceState`, token canonici `name()` (`New` / `InProgress` / `Done` / `Poisoned`) e leggi di `Eq`. La copertura multi-thread di `Once.call_once` / `call_once_force` è in L2. |
| `mod.vr`       | **stable** | [core-tests/sync/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sync/mod) — risoluzione delle riesportazioni di livello superiore, equivalenza con l'importazione diretta dai sottomoduli e risoluzione del preludio curato (`Mutex`, `MutexGuard`, `RwLock`, `AtomicInt`, `AtomicBool`, `Send`, `Sync`). |

La tabella di stato sopra riportata registra la conformità runtime attuale indipendentemente dalla
dichiarazione sorgente `@arch_module(..., lifecycle: Lifecycle.Definition)` di ciascun file.
Nel valutare ciò che un backend garantisce oggi, fai riferimento alla tabella qui sopra e alle
suite di conformità collegate.

---

## Atomiche {#atomics}

```verum
type MemoryOrdering is Relaxed | Acquire | Release | AcqRel | SeqCst;
type AtomicOrdering is MemoryOrdering;   // alias per contesti atomici
```

`MemoryOrdering` implementa `name() -> Text` + `Display` + `Debug` + `PartialEq` + `Eq`
— utile per le asserzioni sulle macchine a stati:

```verum
assert_eq(o, MemoryOrdering.Acquire);
assert_eq(o.name(), "Acquire");
```

### Tipi interi atomici {#atomic-integer-types}

`AtomicInt`, `AtomicU8`, `AtomicU16`, `AtomicU32`, `AtomicU64` e
`AtomicBool` espongono operazioni su valori scalari (tutti implementano `Default`
e `Debug`; `AtomicPtr`, `SpinLock` e `FutexLock` implementano anch'essi
`Default`). `AtomicBool` espone `new`, `load`, `store`, `swap`,
`compare_exchange`, `compare_exchange_weak` e `get_mut` (nessun metodo
`fetch_*`); `AtomicInt` fornisce inoltre `increment(order)` e
`decrement(order)`.

```verum
A.new(value) -> A
a.load(order) -> V
a.store(value, order)
a.swap(value, order) -> V
a.compare_exchange(current, new, success_order, failure_order) -> Result<V, V>
a.compare_exchange_weak(current, new, success_order, failure_order) -> Result<V, V>
a.fetch_add(delta, order) -> V
a.fetch_sub(delta, order) -> V
a.increment(order) / decrement(order)                   // AtomicInt
a.fetch_and(mask, order)  / fetch_or  / fetch_xor       // bit a bit (fetch_xor solo su AtomicU8)
a.fetch_max(value, order) / fetch_min                   // monotono (AtomicInt)
a.get_mut() -> &mut V                                   // accesso esclusivo
```

Su un `AtomicU16`, `swap`, `fetch_add`, `fetch_sub`, `fetch_and` e
`fetch_or` restituiscono il valore precedente a 16 bit. Addizione e sottrazione eseguono il wrap
modulo 65.536. Una `compare_exchange` riuscita restituisce il valore precedente
in `Ok`. Un confronto fallito restituisce il valore osservato in `Err` e lascia
invariato il contatore. Ciascuna operazione accede al contatore indirizzato.

Le operazioni atomiche load, store, compare-exchange e read-modify-write funzionano
in modo uniforme oltre i confini di chiamata sia su registri scalari locali esposti sia su
campi di record attraverso Livello 0 e Livello 1, rifiutando in modo pulito prima dell'accesso
alla memoria i carrier incompatibili (intestazioni di oggetti heap gestiti, ampiezze scalari
non corrispondenti, indirizzi di registri esposti ritirati, operandi non interi e scritture
attraverso prestiti in sola lettura).

### Barriera di memoria {#memory-fence}

```verum
mount core.sync.fence;
mount core.intrinsics.{compiler_fence, MemoryOrder};

fence(MemoryOrdering.SeqCst);          // barriera hardware autonoma (mfence/lfence/sfence su x86_64;
                                       // varianti dmb su aarch64)
compiler_fence(MemoryOrder.SeqCst);    // impedisce solo il riordinamento del compilatore (montata da core.intrinsics)
```

`core.sync` riesporta `fence(order: MemoryOrdering)` da `core.sync.atomic`, mentre `compiler_fence(order: MemoryOrder)` non è riesportata da `core.sync` e deve essere montata esplicitamente da `core.intrinsics` (o `core.intrinsics.atomic`).

### Guida agli ordinamenti {#ordering-guide}

| Ordinamento | Quando usarlo |
|---|---|
| `Relaxed` | contatori, statistiche — nessun ordinamento tra thread necessario |
| `Acquire` | load che deve vedere le scritture `Release` precedenti (lato di lettura del lock) |
| `Release` | store che pubblica le scritture precedenti (lato di scrittura del lock) |
| `AcqRel`  | read-modify-write che esegue sia acquire sia release |
| `SeqCst`  | ordine totale su tutte le operazioni `SeqCst` (il più forte; usalo in caso di dubbio) |

### Proprietà sull'heap e puntatori atomici {#heap-ownership-and-atomic-pointers}

`AtomicPtr.null()` crea uno slot di indirizzo vuoto. `Heap.new(value)` crea
un proprietario per il valore allocato.

```verum
let slot: AtomicPtr<Int> = AtomicPtr.null();
assert(slot.is_null());
let owner: Heap<Int> = Heap.new(42);
assert_eq(*owner, 42);
```

`AtomicPtr.compare_exchange` accetta un indirizzo atteso e un indirizzo
sostitutivo, entrambi di tipo `&unsafe T`. Uno scambio riuscito pubblica
l'indirizzo. Il chiamante deve mantenere viva l'allocazione finché tutti i lettori terminano
e reclamare ciascuna allocazione consegnata tramite `Heap.into_raw()` esattamente una volta
attraverso `unsafe { Heap.from_raw(raw) }` con il suo tipo di elemento originale.

---

## `Mutex<T>` {#mutex}

```verum
Mutex.new(value: T) -> Mutex<T>

let r = m.lock();                        // -> LockResult<MutexGuard<T>>
let r = m.try_lock();                    // -> TryLockResult<MutexGuard<T>>

m.is_poisoned() -> Bool
m.poison()           // consultivo — esplicito, non guidato dal panic
m.clear_poison()
m.is_locked() -> Bool                    // best-effort

m.get_mut() -> LockResult<&mut T>        // prestito esclusivo, nessun lock
m.into_inner() -> LockResult<T>          // consuma
```

`MutexGuard<T>` implementa `Deref<Target=T>` + `DerefMut`. Il suo contratto
è trattenere il lock finché il guard non viene distrutto e rilasciarlo alla distruzione.

**Limitazione nota:** questo contratto sulla durata di vita non è
ancora affidabile in nessuno dei due backend. L'interprete può segnalare un mutex
sbloccato mentre il suo guard è ancora nello scope; la pulizia nativa del guard può non
rilasciare il lock all'uscita dallo scope. Non fare affidamento sul seguente pattern
previsto di uscita dallo scope come garanzia di sincronizzazione verificata.

```verum
{
    let mut g = match config.lock() {
        Result.Ok(guard) => guard,
        Result.Err(poison) => poison.into_inner(),
    };
    g.apply(update);
}   // punto di rilascio previsto; vedi la limitazione sulla durata di vita sopra
```

### Il poisoning è consultivo in Verum {#poisoning-is-advisory-in-verum}

A differenza di Rust, Verum NON applica il poison automaticamente in caso di panic durante
il drop del guard — il linguaggio non espone ancora un predicato «attualmente in unwinding». I chiamanti
che rilevano uno stato incoerente mentre detengono il guard DEVONO invocare
`mutex.poison()` esplicitamente prima di sollevare l'errore. Vedi `core/sync/mutex.vr` e la [suite di regressione](https://github.com/verum-lang/verum/tree/main/core-tests/sync/mutex/regression_test.vr).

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

Più lettori possono detenere il lock contemporaneamente. Uno scrittore richiede accesso esclusivo. Quando un lettore osserva uno scrittore in coda, attende finché non può acquisire un guard senza ritardare tale scrittore. L'ultimo lettore sveglia uno scrittore in attesa. Uno scrittore rilascia il lock e segnala entrambe le code in modo che i lettori idonei possano procedere insieme. Lo scheduling determina per quanto tempo attende un singolo scrittore.

Un'acquisizione riuscita restituisce un guard. Un'acquisizione su lock avvelenato restituisce un errore contenente il guard. Usa `into_inner()` sull'errore di poison per ispezionare o riparare il valore protetto. `try_read()` e `try_write()` restituiscono `WouldBlock` in caso di contesa. [Implementazione di RwLock](https://github.com/verum-lang/verum/blob/main/core/sync/rwlock.vr)

---

## `Once` — inizializzazione una tantum {#once-one-time-initialisation}

`Once.call_once(f)` esegue un inizializzatore sincrono. Un chiamante che arriva durante l'inizializzazione attende che termini. Un chiamante che osserva un `Once` completato ritorna immediatamente. `state()` segnala `OnceState.New`, `InProgress`, `Done` o `Poisoned`, e `is_completed()` segnala se l'inizializzazione è terminata.

Se l'inizializzatore va in panic, il chiamante riceve il panic e una successiva `call_once` segnala che la cella è avvelenata (`Poisoned`). `call_once_force` può reclamare una cella avvelenata ed eseguire un inizializzatore di ripristino. `try_call_once` accetta inoltre un inizializzatore che restituisce `Result`. Restituire `Err(e)` propaga l'errore al chiamante e rende la cella nuovamente disponibile per un altro tentativo.

`OnceLock<T>` memorizza il valore prodotto dall'inizializzatore vincente (`is_initialized()` verifica la presenza senza prendere in prestito). `get()` restituisce `Maybe<&T>`. Usa `get_or_init(f)` per prendere in prestito il valore memorizzato o inizializzarlo prima. Il prestito deve terminare prima che `take(&mut self)` sposti fuori il valore e renda lo slot nuovamente disponibile.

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

`set(value)` restituisce `Ok(())` quando installa il valore. `try_get_or_set(value)` restituisce `Ok(&T)` al chiamante vincente. Entrambi restituiscono il valore fornito dal chiamante in `Err(value)` se lo slot è già inizializzato. `get_or_try_init(f)` lascia lo slot disponibile quando l'inizializzatore restituisce un errore. Dopo il panic di un inizializzatore, un `take()` esclusivo cancella il poison.

Su macOS, chiamate in competizione a `set` e `try_get_or_set` possono pubblicare un intero che ciascun thread legge poi attraverso `get()`. La compilazione nativa può ancora rifiutare una chiamata tramite un inizializzatore generico. Anche l'inoltro di un record preso in prestito attraverso un wrapper può fallire quando il chiamante legge un campo. [Copertura runtime](./runtime.md#submodule-status-overview)

---

## `Semaphore` — conteggio dei permessi {#semaphore-counting-permits}

```verum
Semaphore.new(permits: Int)
Semaphore.binary()                       // alias per new(1)

sem.acquire()                            // blocca tramite futex finché disponibile
sem.try_acquire() -> Bool                // non bloccante
sem.acquire_many(n) / try_acquire_many(n) -> Bool

sem.release() / sem.release_many(n)
sem.acquire_guard() -> SemaphoreGuard    // RAII
sem.try_acquire_guard() -> Maybe<SemaphoreGuard>
sem.acquire_many_guard(n) -> SemaphoreGuard

sem.available_permits() -> Int           // limitato a valori non negativi
sem.max_permits() -> Int
sem.add_permits(n)                       // aumenta capacità E disponibilità
sem.forget_permit()                      // riduce la capacità permanentemente
```

`SemaphoreGuard` rilascia i permessi detenuti al momento del drop (chiama `guard.forget()` per consumare il guard senza restituire i permessi).

### Motivazione dell'ordinamento contro risvegli mancati {#missed-wakeup-ordering-rationale}

`acquire()` / `acquire_many()` utilizzano l'ordinamento `Release` su
`waiters.fetch_add` in modo che la registrazione del waiter si sincronizzi-con il
caricamento `Acquire` in `release()` / `release_many()` / `add_permits()`. Con
`Relaxed`, un thread che rilascia in concorrenza potrebbe leggere `waiters == 0` prima che
l'incremento del waiter diventi visibile e saltare il `futex_wake`. Vedi
`core/sync/semaphore.vr`.

---

## `Condvar` — variabile di condizione {#condvar-condition-variable}

```verum
Condvar.new()
cv.wait(mutex_guard) -> LockResult<MutexGuard<T>>
cv.wait_timeout(guard, timeout_ns) -> LockResult<(MutexGuard<T>, Bool)>
cv.wait_while(guard, predicate) -> LockResult<MutexGuard<T>>

cv.notify_one()                          // incondizionato — nessuna guardia `if waiters > 0`
cv.notify_all()
cv.waiter_count() -> Int
```

Un waiter acquisisce un'istantanea di una sequenza a 32 bit mentre detiene il mutex, rilascia il guard e si sospende se la sequenza corrisponde ancora. Ciascuna notifica incrementa la sequenza prima di svegliare i waiter. Ciò copre anche un produttore che rilascia il mutex del predicato prima di notificare. `wait_while` controlla il predicato sotto il mutex riacquisito dopo ogni risveglio.

`wait_timeout` restituisce `LockResult<(MutexGuard<T>, Bool)>`: il guard riacquisito abbinato direttamente a un flag booleano di timeout (`true` alla scadenza, `false` in caso di notifica o risveglio spurio). Una durata non positiva richiede il riacquisto immediato. Un mutex avvelenato restituisce `PoisonError<(MutexGuard<T>, Bool)>` contenente sia il guard sia il flag di timeout. `core.sync.condvar` esporta inoltre `WaitTimeoutResult` (`WaitTimeoutResult.new(timed_out)`, `.timed_out() -> Bool`) e `CondvarNotifyGuard` (guard RAII che chiama `notify_one()` o `notify_all()` al momento del drop).

L'interprete confronta la sequenza e registra il waiter sotto un unico lock di coda. Svegliare un indirizzo vuoto restituisce zero. Un broadcast raggiunge solo i thread registrati a quell'indirizzo. Una callback `ThreadBuilder.spawn` che chiama `Mutex.lock` o `Condvar.notify_one` può essere rifiutata perché il compilatore manca di evidenza delle proprietà sincrone per il metodo importato. Il blocco nativo dipende inoltre dalla pulizia del guard e dall'implementazione futex del target (selezionando `__ulock_wait`/`__ulock_wake` di Darwin su macOS e `SYS_futex` diretto su Linux tramite controlli sul target-triple). [Implementazione del parking nell'interprete](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/interpreter/dispatch_table/handlers/ffi_extended.rs) · [Implementazione futex nativa](https://github.com/verum-lang/verum/blob/main/crates/verum_codegen/src/llvm/platform_ir.rs)

```verum
// `producer_consumer_pair<T>(initial: T) -> (Mutex<T>, Condvar)` accetta
// qualunque struttura si voglia proteggere. Non esiste una `Queue` semplice nella libreria —
// `Deque` è la coda a doppia estremità.
let (mu, cv) = producer_consumer_pair(Deque.new());
// Produttore
{
    let mut q = match mu.lock() {
        Result.Ok(guard) => guard,
        Result.Err(poison) => poison.into_inner(),
    };
    q.push_back(msg);
    cv.notify_one();
}
// Consumatore
{
    let mut q = match mu.lock() {
        Result.Ok(guard) => guard,
        Result.Err(poison) => poison.into_inner(),
    };
    q = cv.wait_while(q, |q| q.is_empty()).unwrap();
    let msg = q.pop_front().unwrap();          // FIFO: davanti, non dietro
}
```

---

## `Barrier` — rendezvous di N thread {#barrier-n-thread-rendezvous}

```verum
Barrier.new(n: Int)
barrier.wait() -> BarrierWaitResult       // is_leader: esattamente uno per sincronizzazione
barrier.num_threads() -> Int
barrier.waiting_count() -> Int            // approssimativo
barrier.generation() -> Int               // si incrementa a ogni passaggio
```

`Barrier` è riutilizzabile — `generation` si incrementa ogni volta che tutti gli N thread
sono arrivati e la barriera si azzera per accettare il gruppo successivo.

### `Phaser` — barriera riutilizzabile, espandibile e terminabile {#phaser-reusable-growable-terminable-barrier}

```verum
Phaser.new(initial_parties: Int)
phaser.register() -> Int                  // restituisce la fase corrente
phaser.arrive_and_await() -> Int          // restituisce la fase appena completata
phaser.arrive_and_deregister() -> Int

phaser.get_phase() / get_registered_parties() / get_arrived_parties()
phaser.is_terminated() -> Bool
phaser.terminate()
```

**Codifica a stato impaccato** (vedi `core/sync/barrier.vr`):

```
Bit 0-15:   parties (≤ 0xFFFF)
Bit 16-31:  arrived (≤ 0xFFFF)
Bit 32-61:  phase (30 bit = ~1,07 miliardi di fasi)
Bit 62:     terminated
Bit 63:     INUTILIZZATO (bit di segno — storicamente conteneva terminated, che
            corrompeva silenziosamente la decodifica della fase tramite shift aritmetico
            a destra; il flag risiede ora al bit 62)
```

L'avanzamento di fase sotto `register` / `arrive_and_await` concorrenti usa un ciclo CAS
che DEVE preservare `TERMINATED_BIT` — perderlo annullerebbe silenziosamente la terminazione
del phaser all'arrivo successivo. Stessa classe di perdita di dati della correzione su
`arrive_and_deregister`; entrambi fissati in
[core-tests/sync/barrier/regression_test.vr](https://github.com/verum-lang/verum/tree/main/core-tests/sync/barrier/regression_test.vr).

### `CountDownLatch` — barriera con conto alla rovescia a singolo utilizzo {#countdownlatch-single-use-count-down-barrier}

```verum
let latch = CountDownLatch.new(N);
for _ in 0..N {
    spawn { do_work(); latch.count_down(); };
}
latch.wait_for_zero();
latch.wait_for_zero_timeout(timeout_ns) -> Bool
latch.get_count() -> Int                  // implementa Debug
```

`wait_for_zero_timeout` esegue un ciclo sul predicato sotto il mutex,
ricalcolando `remaining_ns` rispetto a una scadenza monotonica assoluta a ogni
iterazione. I risvegli spuri devono ricontrollare il predicato anziché segnalare
un timeout. Vedi `CountDownLatch.wait_for_zero_timeout` in `core/sync/barrier.vr`.

---

## `WaitGroup` — barriera di completamento task in stile Go {#waitgroup-go-style-task-completion-barrier}

```verum
let wg = WaitGroup.new();
for item in items {
    wg.add(1);
    spawn { work(item); wg.done(); };
}
wg.wait();                                // blocca finché contatore == 0
wg.try_wait() -> Bool                     // non bloccante
wg.destroy();                             // rilascia esplicitamente lo slot nella tabella di handle
```

### Tabella di handle dell'interprete di Livello 0 {#tier-0-interpreter-handle-table}

L'interprete (`crates/verum_vbc/src/interpreter/waitgroup.rs`) fornisce una
tabella di handle thread-safe a supporto di `WaitGroup` (`__waitgroup_new_raw`,
`__waitgroup_add_raw`, `__waitgroup_done_raw`, `__waitgroup_wait_raw`,
`__waitgroup_try_wait_raw`, `__waitgroup_destroy_raw`). La tabella di handle
alloca handle nuovi e monotonicamente crescenti per ogni `new()`, traccia il contatore
di ciascun gruppo sotto un `Mutex` ed esegue il clamp di `done()` su un contatore già
azzerato anziché andare in underflow.

### Dispatch dei metodi su `WaitGroup` a campo singolo {#single-field-record-add-intercept-removed}

Anche con l'unboxing dei record a campo singolo, `WaitGroup.add(delta)` esegue il dispatch
attraverso il proprio corpo di metodo di `WaitGroup` e `__waitgroup_add_raw`, mentre
`Add.add` di `Duration` esegue il dispatch separatamente attraverso il proprio corpo della
libreria standard e `time_duration_add`.

---

## `Send` e `Sync` {#send-and-sync}

Protocolli marcatori importati da `core.base.protocols` e riesportati da
`core.sync`. `core/sync/mod.vr` fornisce implementazioni per primitive,
`Text`, `Heap<T>`, `Shared<T>`, `List<T>`, `Map<K, V>`, `Set<T>`,
`Mutex<T>`, `Maybe<T>`, `Result<T, E>`, `AtomicInt` e `AtomicBool`
sotto gli opportuni vincoli `T: Send` / `T: Send + Sync`.
I canali asincroni a passaggio di messaggi risiedono in
[`core.async.channel`](/it/docs/stdlib/async#channels) (`Sender<T>` e
`Receiver<T>`), non in `core.sync`.

```verum
type Send is protocol {};      // i valori possono essere trasferiti tra thread
type Sync is protocol {};      // &T può essere condiviso tra thread
```

### Tabella di auto-derivazione {#auto-derivation-table}

| Tipo | `Send` quando | `Sync` quando |
|---|---|---|
| primitive (`Int` / `Float` / `Bool` / `Byte` / `Char` / `Text`) | sempre | sempre |
| `Heap<T>` | `T: Send` | `T: Send + Sync` |
| `Shared<T>` | `T: Send + Sync` | `T: Send + Sync` |
| `List<T>` | `T: Send` | `T: Send + Sync` |
| `Set<T>` | `T: Hash + Eq + Send` | `T: Hash + Eq + Send + Sync` |
| `Map<K, V>` | `K: Hash + Eq + Send, V: Send` | `K: Hash + Eq + Send + Sync, V: Send + Sync` |
| `Mutex<T>` | `T: Send` | `T: Send` (il lock garantisce l'esclusione) |
| `Maybe<T>` / `Result<T, E>` | tutti i membri `Send` | tutti i membri `Send + Sync` |
| `AtomicInt` / `AtomicBool` | sempre | sempre |

### Esclusione esplicita {#opting-out}

```verum
// Escludi Sync nei vincoli generici o nelle implementazioni condizionali di protocolli:
fn requires_not_sync<T: !Sync>(x: T) { ... }
implement<T> MyProtocol for T where T: Send + !Sync { ... }
```

---

## Preludio {#prelude}

```verum
public module prelude {
    public mount super.Mutex;
    public mount super.MutexGuard;
    public mount super.RwLock;
    public mount super.AtomicInt;
    public mount super.AtomicBool;
    public mount super.Send;
    public mount super.Sync;
}
```

Importa il preludio curato, l'intero modulo ombrello `core.sync`, oppure tipi specifici presenti solo nei sottomoduli:

```verum
mount core.sync.prelude.*;                              // tipi core sync curati e marcatori Send/Sync
mount core.sync.*;                                      // riesportazioni del modulo ombrello
mount core.sync.once.OnceLock;                          // solo sottomodulo (non nel modulo ombrello core.sync)
mount core.sync.atomic.{SpinLock, FutexLock};           // lock a basso livello solo nel sottomodulo
mount core.sync.mutex.{LockResult, TryLockResult, PoisonError, TryLockError};
```

---

## Riferimenti incrociati {#cross-references}

- **[base → Cell/RefCell](/it/docs/stdlib/base)** — equivalenti non thread-safe (mutazione senza locking).
- **[async](/it/docs/stdlib/async)** — l'esecutore alla base dei lock async-aware.
- **[intrinsics](/it/docs/stdlib/intrinsics)** — `atomic_load_*`, `atomic_store_*`, `atomic_cas_*`, `atomic_fetch_*`, `fence`, `futex_wait`, `futex_wake`, `spinlock_*`.
- **[runtime](/it/docs/stdlib/runtime)** — bootstrap del contesto di runtime globale (usa `Once`).
