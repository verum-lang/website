---
title: Condivisione dello stato tra task
description: Mutex, RwLock, attori, canali — scegli lo strumento giusto.
locale: "it"
canonicalId: "cookbook/shared-state"
canonicalSha256: "c8491e457eaa496e"
slug: "/it/docs/cookbook/shared-state"
---

# Condivisione dello stato tra task {#sharing-state-across-tasks}

Hai un singolo blocco logico di stato; più task devono leggerlo e
scriverlo. Quale primitiva è adatta?

:::caution{title="Il ciclo di vita delle guardie dei Mutex è ancora incompleto"}

I ricevitori atomici avvolti in `Shared` preservano il valore atomico
memorizzato nell'esecuzione tramite interprete e nativa. Tale verifica
copre l'identità del ricevitore primitivo, non ogni composizione
concorrente mostrata qui sotto.

La proprietà e la pulizia delle guardie dei mutex differiscono ancora tra
l'interprete e l'AOT nativo: un lock può essere rilasciato troppo presto
oppure rimanere trattenuto dopo l'uscita dallo scope. Considera gli esempi
basati su mutex come indicazioni sulle API finché il comportamento completo
del loro ciclo di vita non sarà verificato. Vedi
[limitazioni della sincronizzazione](/it/docs/stdlib/sync).
:::

## Avvio rapido {#quick-start}

Condividi una configurazione in sola lettura con `Shared<T>` e contatori
mutabili lock-free tra cloni con `Shared<AtomicInt>`:

```verum
mount core.sync.atomic.{AtomicInt, MemoryOrdering};

fn main() {
    let frozen: Shared<Int> = Shared.new(8080);
    let frozen_copy = frozen.clone();
    assert_eq(*frozen_copy, 8080);

    let hits = Shared.new(AtomicInt.new(0));
    let worker = hits.clone();
    hits.fetch_add(1, MemoryOrdering.SeqCst);
    worker.fetch_add(4, MemoryOrdering.SeqCst);
    assert_eq(hits.load(MemoryOrdering.SeqCst), 5);
    assert_eq(worker.load(MemoryOrdering.SeqCst), 5);
    print(f"shared-state ok: port={*frozen}, hits={hits.load(MemoryOrdering.SeqCst)}");
}
```

## La matrice decisionale {#the-decision-matrix}

| Stato | Contesa | Usa |
|---|---|---|
| Sola lettura, congelato all'avvio | — | `Shared<T>` (nessun lock) |
| Prevalenza di letture, scritture rare | Bassa | `Shared<RwLock<T>>` |
| Lettura-scrittura, semplice CAS | — | `AtomicU64` / `AtomicBool` / `AtomicPtr<T>` |
| Lettura-scrittura, sezioni critiche brevi | Bassa–media | `Shared<Mutex<T>>` |
| Lettura-scrittura, sezioni critiche lunghe | Qualsiasi | Attore tramite `channel` |
| Log append-only | Alta | `channel` / `broadcast_channel` (con molti lettori) |
| Accumulatore multi-scrittore | Alta | Atomico + fan-in |

---

## `Shared<T>` — congelato all'avvio {#shared-frozen-at-start}

```verum
let cfg = Shared.new(load_config()?);
for _ in 0..num_workers {
    let c = cfg.clone();
    spawn async {
        use_config(&c);          // immutabile; nessun lock
    };
}
```

Opzione più economica. Usala ogni volta che i dati non cambiano mai dopo
la creazione.

---

## `Shared<Mutex<T>>` — sezioni critiche brevi {#shared-short-critical-sections}

```verum
mount core.sync.{Mutex};

let state = Shared.new(Mutex.new(Counter { value: 0 }));

let c = state.clone();
spawn async {
    for _ in 0..1000 {
        let mut g = c.get().lock().unwrap();
        g.value += 1;
    }
};
```

`Mutex.lock()` è sincrono e restituisce
`Result<MutexGuard<T>, PoisonError<MutexGuard<T>>>`.
**Regola**: le sezioni critiche non devono attraversare un punto `.await`.
Se devono attendere I/O o altri future mentre possiedono lo stato, usa
invece un attore.

---

## `Shared<RwLock<T>>` — prevalenza di letture {#shared-read-mostly}

```verum
mount core.sync.{RwLock};

let cache = Shared.new(RwLock.new(Map<Text, Value>.new()));

async fn get_or_compute(cache: &Shared<RwLock<Map<Text, Value>>>, key: &Text) -> Value {
    // Percorso rapido: lock in lettura (sincrono)
    {
        let r = cache.get().read().unwrap();
        if let Maybe.Some(v) = r.get(key.clone()) { return v; }
    }
    // Percorso lento: calcola senza mantenere il lock, poi acquisisci il lock in scrittura
    let v = compute_slow(key).await;
    let mut w = cache.get().write().unwrap();
    w.insert(key.clone(), v.clone());
    v
}
```

Più lettori concorrenti; esattamente uno scrittore. `core.sync.RwLock` usa
una politica di equità con preferenza allo scrittore — i lettori in arrivo
cedono il passo mentre uno scrittore è in coda.

---

## Atomici — contatori / flag lock-free {#atomics-lock-free-counters-flags}

```verum
mount core.sync.{AtomicU64, AtomicBool, MemoryOrdering};
mount core.async.timer.{sleep};

let counter = Shared.new(AtomicU64.new(0));
let stopped = Shared.new(AtomicBool.new(false));

spawn async {
    while !stopped.get().load(MemoryOrdering.Acquire) {
        counter.get().fetch_add(1, MemoryOrdering.Relaxed);
        sleep(10.millis()).await;
    }
};
```

`MemoryOrdering.Relaxed` per contatori privi di vincoli di ordinamento tra
thread; `Acquire`/`Release` per handshake. Nel dubbio, usa `SeqCst` — è
corretto; indebolisci l'ordinamento solo dopo aver profilato.

---

## Attore — sezioni critiche lunghe {#actor-long-critical-sections}

Invece di bloccare con un lock, affida lo stato a un task dedicato e
comunica tramite canale:

```verum
mount core.async.channel.{bounded, oneshot, Sender, Receiver, OneshotSender};

type Req is
    | Get { key: Text, reply: OneshotSender<Maybe<Value>> }
    | Put { key: Text, value: Value }
    | Shutdown;

async fn actor_loop(mut rx: Receiver<Req>) {
    let mut store: Map<Text, Value> = Map.new();
    while let Maybe.Some(req) = rx.recv_fut().await {
        match req {
            Req.Get { key, reply } => {
                let _ = reply.send(store.get(key));
            }
            Req.Put { key, value } => {
                store.insert(key, value);
            }
            Req.Shutdown => break,
        }
    }
}

// Client
fn start_actor() -> ActorHandle {
    let (tx, rx) = bounded<Req>(128);
    let _task = spawn actor_loop(rx);
    ActorHandle { tx }
}

type ActorHandle is { tx: Sender<Req> };

implement ActorHandle {
    async fn get(&self, key: &Text) -> Maybe<Value> {
        let (reply, wait) = oneshot<Maybe<Value>>();
        self.tx.send_async(Req.Get { key: key.clone(), reply }).await.unwrap();
        wait.await.unwrap()
    }
    async fn put(&self, key: Text, value: Value) {
        self.tx.send_async(Req.Put { key, value }).await.unwrap();
    }
}
```

Vantaggi:

- Nessuna contesa sui lock — le richieste si accodano.
- Codice asincrono arbitrario dentro l'attore (chiamate al DB, ecc.).
- Le mutazioni dello stato si linearizzano sull'attore.
- Facile sostituire le implementazioni nei test.

Compromesso: una latenza di round-trip per operazione.

---

## Insidia — `await` dentro un mutex {#pitfall-await-inside-a-mutex}

Poiché `core.sync.Mutex` è un lock sincrono basato su futex, trattenere
la sua guardia attraverso un `.await` serializza i chiamanti e può
bloccare o mandare in deadlock l'executor:

```verum
// DA NON FARE
let mut guard = mu.lock().unwrap();
let response = fetch_remote(&url).await?;     // blocca i chiamanti attraverso l'await!
guard.commit(response);
```

Prendi ciò che ti serve, rilascia la guardia, poi esegui `await`:

```verum
type ClientState is { url: Text, last: Maybe<Response> };

implement ClientState {
    fn build_request(&self) -> Request { Request { url: self.url.clone() } }
    fn commit(&mut self, resp: Response) { self.last = Maybe.Some(resp); }
}

let req = {
    let g = mu.lock().unwrap();
    g.build_request()
};
let response = fetch_remote(&req.url).await?;
{
    let mut g = mu.lock().unwrap();
    g.commit(response);
}
```

---

## Insidia — deadlock dovuto all'ordine dei lock {#pitfall-deadlock-from-lock-ordering}

Due lock + due task + ordine di acquisizione opposto = deadlock. Mitigazioni:

- Definisci un **ordine canonico dei lock** (documentalo!). Tutti i task
  acquisiscono nello stesso ordine.
- Preferisci **un solo lock** (o un attore) rispetto a molti.
- Usa `try_lock` con tentativi ripetuti se devi acquisirne più di uno.

---

## Vedi anche {#see-also}

- **[sync](/it/docs/stdlib/sync)** — atomici, mutex, rwlock, condvar.
- **[async → canali](/it/docs/stdlib/async#channels)** — la primitiva di
  comunicazione dell'attore.
- **[Prestazioni](/it/docs/guides/performance)** — quando il locking
  diventa il collo di bottiglia.
