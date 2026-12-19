---
title: Zustand zwischen Tasks teilen
description: "Mutex, RwLock, Aktoren, Channels — das richtige Primitiv wählen."
locale: "de"
canonicalId: "cookbook/shared-state"
canonicalSha256: "58ecaf52145b1d2f"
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

## Die Entscheidungsmatrix {#the-decision-matrix}

| Zustand | Konkurrenz (Contention) | Verwendung |
|---|---|---|
| Nur lesend, beim Start eingefroren | — | `Shared<T>` (keine Sperre) |
| Überwiegend lesend, seltene Schreibvorgänge | Niedrig | `Shared<RwLock<T>>` |
| Lesen-Schreiben, einfaches CAS | — | `AtomicU64` / `AtomicBool` / `AtomicPtr<T>` |
| Lesen-Schreiben, kurze kritische Abschnitte | Niedrig–mittel | `Shared<Mutex<T>>` |
| Lesen-Schreiben, lange kritische Abschnitte | Beliebig | Aktor über `channel` |
| Append-only-Log | Hoch | `channel` (MPMC bei vielen Lesern) |
| Akkumulator mit vielen Schreibern | Hoch | Atomic + Fan-in |

---

## `Shared<T>` — beim Start eingefroren {#shared-frozen-at-start}

```verum
let cfg = Shared.new(load_config()?);
for _ in 0..num_workers {
    let c = cfg.clone();
    spawn async move {
        use_config(&c);          // unveränderlich; keine Sperre
    };
}
```

Die günstigste Option. Nutzen Sie sie immer dann, wenn sich die Daten nach
der Erstellung nicht mehr ändern.

---

## `Shared<Mutex<T>>` — kurze kritische Abschnitte {#shared-short-critical-sections}

```verum
let state = Shared.new(Mutex.new(Counter { value: 0 }));

let c = state.clone();
spawn async move {
    for _ in 0..1000 {
        let mut g = c.lock().await;
        g.value += 1;
    }
};
```

**Regel**: Kritische Abschnitte sollten kein `.await` auf unbeteiligten
Futures enthalten. Falls doch, ziehen Sie einen Aktor in Betracht.

---

## `Shared<RwLock<T>>` — überwiegend lesend {#shared-read-mostly}

```verum
let cache = Shared.new(RwLock.new(Map<Text, Value>.new()));

async fn get_or_compute(cache: &Shared<RwLock<Map<Text, Value>>>, key: &Text) -> Value {
    // Schneller Pfad: Lese-Sperre
    {
        let r = cache.read().await;
        if let Maybe.Some(v) = r.get(key) { return v.clone(); }
    }
    // Langsamer Pfad: Schreib-Sperre
    let v = compute_slow(key).await;
    let mut w = cache.write().await;
    w.insert(key.clone(), v.clone());
    v
}
```

Mehrere nebenläufige Leser; genau ein Schreiber. Achten Sie bei sehr
leselastigen Workloads auf das Aushungern von Schreibern.

---

## Atomics — sperrfreie Zähler / Flags {#atomics-lock-free-counters-flags}

```verum
let counter = Shared.new(AtomicU64.new(0));
let stopped = Shared.new(AtomicBool.new(false));

spawn async move {
    while !stopped.load(MemoryOrdering.Acquire) {
        counter.fetch_add(1, MemoryOrdering.Relaxed);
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
type Req is
    | Get { key: Text, reply: OneshotSender<Maybe<Value>> }
    | Put { key: Text, value: Value }
    | Shutdown;

async fn actor_loop(mut rx: Receiver<Req>) {
    let mut store: Map<Text, Value> = Map.new();
    while let Maybe.Some(req) = rx.recv().await {
        match req {
            Req.Get { key, reply } => {
                let _ = reply.send(store.get(&key).cloned());
            }
            Req.Put { key, value } => {
                store.insert(key, value);
            }
            Req.Shutdown => break,
        }
    }
}

// Client
fn make_actor() -> (ActorHandle, JoinHandle<()>) {
    let (tx, rx) = bounded<Req>(128);
    let h = spawn actor_loop(rx);
    (ActorHandle { tx }, h)
}

type ActorHandle is { tx: Sender<Req> };

implement ActorHandle {
    async fn get(&self, key: &Text) -> Maybe<Value> {
        let (reply, wait) = oneshot<Maybe<Value>>();
        self.tx.send(Req.Get { key: key.to_string(), reply }).await.unwrap();
        wait.await.unwrap()
    }
    async fn put(&self, key: Text, value: Value) {
        self.tx.send(Req.Put { key, value }).await.unwrap();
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

```verum
// NICHT SO
let mut guard = mu.lock().await;
let response = Http.get(url).await?;     // serialisiert alle Aufrufer!
guard.commit(response);
```

Holen Sie sich das Nötige, geben Sie den Guard frei und führen Sie dann
`await` aus:

```verum
let req = {
    let g = mu.lock().await;
    g.build_request()
};
let response = Http.get(req.url).await?;
{
    let mut g = mu.lock().await;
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
