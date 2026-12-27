---
title: Zustand zwischen Tasks teilen
description: "Mutex, RwLock, Aktoren, Channels — das richtige Primitiv wählen."
locale: "de"
canonicalId: "cookbook/shared-state"
canonicalSha256: "c8491e457eaa496e"
slug: "/de/docs/cookbook/shared-state"
---

# Zustand zwischen Tasks teilen {#sharing-state-across-tasks}

Sie haben einen logischen Zustand; mehrere Tasks müssen ihn lesen oder
schreiben. Welches Primitiv passt?

:::caution{title="Lebensdauer von Mutex-Guards ist noch unvollständig"}

In `Shared` verpackte atomare Receiver bewahren den gespeicherten atomaren
Wert bei der Ausführung im Interpreter und nativ. Diese Prüfung deckt die
Identität primitiver Receiver ab, nicht jede nebenläufige Komposition unten.

Eigentümerschaft und Bereinigung von Mutex-Guards unterscheiden sich noch
zwischen Interpreter und nativem AOT: Eine Sperre kann zu früh freigegeben
werden oder nach Verlassen des Gültigkeitsbereichs gehalten bleiben.
Betrachten Sie Mutex-basierte Beispiele als API-Orientierung, bis ihr
vollständiges Lebensdauerverhalten verifiziert ist. Siehe
[Synchronisationseinschränkungen](/de/docs/stdlib/sync).
:::

## Schnellstart {#quick-start}

Teilen Sie schreibgeschützte Konfiguration mit `Shared<T>` und sperrfreie, veränderliche
Zähler über Klone hinweg mit `Shared<AtomicInt>`:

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

## Die Entscheidungsmatrix {#the-decision-matrix}

| Zustand | Konkurrenz (Contention) | Verwendung |
|---|---|---|
| Nur lesend, beim Start eingefroren | — | `Shared<T>` (keine Sperre) |
| Überwiegend lesend, seltene Schreibvorgänge | Niedrig | `Shared<RwLock<T>>` |
| Lesen-Schreiben, einfaches CAS | — | `AtomicU64` / `AtomicBool` / `AtomicPtr<T>` |
| Lesen-Schreiben, kurze kritische Abschnitte | Niedrig–mittel | `Shared<Mutex<T>>` |
| Lesen-Schreiben, lange kritische Abschnitte | Beliebig | Aktor über `channel` |
| Append-only-Log | Hoch | `channel` / `broadcast_channel` (bei vielen Lesern) |
| Akkumulator mit vielen Schreibern | Hoch | Atomic + Fan-in |

---

## `Shared<T>` — beim Start eingefroren {#shared-frozen-at-start}

```verum
let cfg = Shared.new(load_config()?);
for _ in 0..num_workers {
    let c = cfg.clone();
    spawn async {
        use_config(&c);          // unveränderlich; keine Sperre
    };
}
```

Die günstigste Option. Nutzen Sie sie immer dann, wenn sich die Daten nach
der Erstellung nicht mehr ändern.

---

## `Shared<Mutex<T>>` — kurze kritische Abschnitte {#shared-short-critical-sections}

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

`Mutex.lock()` ist synchron und gibt `Result<MutexGuard<T>, PoisonError<MutexGuard<T>>>`
zurück. **Regel**: Kritische Abschnitte dürfen keinen `.await`-Punkt
überspannen. Wenn während des Zustandshaltens auf E/A oder andere Futures
gewartet werden muss, verwenden Sie stattdessen einen Aktor.

---

## `Shared<RwLock<T>>` — überwiegend lesend {#shared-read-mostly}

```verum
mount core.sync.{RwLock};

let cache = Shared.new(RwLock.new(Map<Text, Value>.new()));

async fn get_or_compute(cache: &Shared<RwLock<Map<Text, Value>>>, key: &Text) -> Value {
    // Schneller Pfad: Lese-Sperre (synchron)
    {
        let r = cache.get().read().unwrap();
        if let Maybe.Some(v) = r.get(key.clone()) { return v; }
    }
    // Langsamer Pfad: ohne Sperre berechnen, dann Schreib-Sperre erwerben
    let v = compute_slow(key).await;
    let mut w = cache.get().write().unwrap();
    w.insert(key.clone(), v.clone());
    v
}
```

Mehrere nebenläufige Leser; genau ein Schreiber. `core.sync.RwLock` nutzt
Schreiber-Bevorzugung (*writer-preference fairness*) — neu eintreffende Leser
warten, sobald ein Schreiber in der Warteschlange steht.

---

## Atomics — sperrfreie Zähler / Flags {#atomics-lock-free-counters-flags}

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

`MemoryOrdering.Relaxed` für Zähler ohne Reihenfolgebedingungen zwischen
Threads; `Acquire`/`Release` für Handshakes. Im Zweifel `SeqCst` verwenden —
es ist korrekt; erst nach Profiling abschwächen.

---

## Aktor — lange kritische Abschnitte {#actor-long-critical-sections}

Statt zu sperren, übergeben Sie den Zustand an einen dedizierten Task und
kommunizieren per Channel:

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

Vorteile:

- Keine Lock-Konkurrenz — Anfragen werden eingereiht.
- Beliebige asynchrone Vorgänge innerhalb des Aktors (DB-Aufrufe usw.).
- Zustandsänderungen linearisieren sich auf dem Aktor.
- Implementierungen lassen sich für Tests leicht austauschen.

Kompromiss: eine Round-Trip-Latenz pro Operation.

---

## Fallstrick — `await` innerhalb eines Mutex {#pitfall-await-inside-a-mutex}

Da `core.sync.Mutex` eine synchrone, Futex-gestützte Sperre ist, serialisiert
das Halten ihres Guards über ein `.await` hinweg alle Aufrufer und kann den
Executor blockieren oder in einen Deadlock führen:

```verum
// NICHT SO
let mut guard = mu.lock().unwrap();
let response = fetch_remote(&url).await?;     // blockiert Aufrufer über await hinweg!
guard.commit(response);
```

Holen Sie sich das Nötige, geben Sie den Guard frei und führen Sie dann
`await` aus:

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

## Fallstrick — Deadlock durch Sperrreihenfolge {#pitfall-deadlock-from-lock-ordering}

Zwei Sperren + zwei Tasks + entgegengesetzte Erwerbsreihenfolge = Deadlock.
Gegenmaßnahmen:

- Definieren Sie eine **kanonische Sperrreihenfolge** (und dokumentieren Sie
  sie!). Alle Tasks erwerben Sperren in derselben Reihenfolge.
- Bevorzugen Sie **eine Sperre** (oder einen Aktor) gegenüber mehreren.
- Verwenden Sie `try_lock` mit Wiederholungsversuchen, falls Sie mehrere
  erwerben müssen.

---

## Siehe auch {#see-also}

- **[sync](/de/docs/stdlib/sync)** — Atomics, Mutex, RwLock, Condvar.
- **[async → Channels](/de/docs/stdlib/async#channels)** — das
  Kommunikationsprimitiv des Aktors.
- **[Performance](/de/docs/guides/performance)** — wann Sperren zum Engpass
  werden.
