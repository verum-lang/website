---
title: Współdzielenie stanu między zadaniami
description: Mutex, RwLock, aktorzy, kanały — wybór właściwego prymitywu.
locale: "pl"
canonicalId: "cookbook/shared-state"
canonicalSha256: "c8491e457eaa496e"
slug: "/pl/docs/cookbook/shared-state"
---

# Współdzielenie stanu między zadaniami {#sharing-state-across-tasks}

Masz jeden logiczny fragment stanu; kilka zadań musi go odczytywać i
zapisywać. Który prymityw pasuje najlepiej?

:::caution{title="Czas życia strażnika Mutex pozostaje niepełny"}

Odbiorcy atomowi opakowani w `Shared` zachowują przechowywaną wartość atomową
zarówno w wykonaniu interpretowanym, jak i natywnym. Sprawdzenie to obejmuje
tożsamość prymitywnego odbiorcy, a nie każdą współbieżną kompozycję poniżej.

Własność strażnika muteksu i jego sprzątanie nadal różnią się między
interpreterem a natywnym AOT: blokada może zostać zwolniona zbyt wcześnie lub
pozostać utrzymana po wyjściu z zakresu. Traktuj przykłady oparte na muteksie
jako wskazówkę dotyczącą API do czasu zweryfikowania ich pełnego zachowania
czasu życia. Zobacz [ograniczenia synchronizacji](/pl/docs/stdlib/sync).
:::

## Szybki start {#quick-start}

Współdziel konfigurację tylko do odczytu za pomocą `Shared<T>` oraz bezblokadowe
mutowalne liczniki między klonami przy użyciu `Shared<AtomicInt>`:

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

## Macierz decyzji {#the-decision-matrix}

| Stan | Rywalizacja | Użyj |
|---|---|---|
| Tylko do odczytu, zamrożony na starcie | — | `Shared<T>` (bez blokady) |
| Głównie odczyty, rzadkie zapisy | Niska | `Shared<RwLock<T>>` |
| Odczyt-zapis, proste CAS | — | `AtomicU64` / `AtomicBool` / `AtomicPtr<T>` |
| Odczyt-zapis, krótkie sekcje krytyczne | Niska–średnia | `Shared<Mutex<T>>` |
| Odczyt-zapis, długie sekcje krytyczne | Dowolna | Aktor przez `channel` |
| Dziennik tylko do dopisywania | Wysoka | `channel` / `broadcast_channel` (przy wielu czytających) |
| Akumulator z wieloma piszącymi | Wysoka | Typy atomowe + fan-in |

---

## `Shared<T>` — zamrożone na starcie {#shared-frozen-at-start}

```verum
let cfg = Shared.new(load_config()?);
for _ in 0..num_workers {
    let c = cfg.clone();
    spawn async {
        use_config(&c);          // niemutowalne; bez blokady
    };
}
```

Najtańsza opcja. Używaj zawsze wtedy, gdy dane nigdy się nie zmieniają po
utworzeniu.

---

## `Shared<Mutex<T>>` — krótkie sekcje krytyczne {#shared-short-critical-sections}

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

`Mutex.lock()` jest synchroniczne i zwraca
`Result<MutexGuard<T>, PoisonError<MutexGuard<T>>>`.
**Zasada**: sekcje krytyczne nie mogą obejmować punktu `.await`. Jeśli podczas
posiadania stanu muszą oczekiwać na I/O lub inne obiekty future, użyj zamiast
tego aktora.

---

## `Shared<RwLock<T>>` — przewaga odczytów {#shared-read-mostly}

```verum
mount core.sync.{RwLock};

let cache = Shared.new(RwLock.new(Map<Text, Value>.new()));

async fn get_or_compute(cache: &Shared<RwLock<Map<Text, Value>>>, key: &Text) -> Value {
    // Szybka ścieżka: blokada do odczytu (synchroniczna)
    {
        let r = cache.get().read().unwrap();
        if let Maybe.Some(v) = r.get(key.clone()) { return v; }
    }
    // Wolna ścieżka: oblicz bez trzymania blokady, potem pozyskaj blokadę zapisu
    let v = compute_slow(key).await;
    let mut w = cache.get().write().unwrap();
    w.insert(key.clone(), v.clone());
    v
}
```

Wielu równoczesnych czytających; dokładnie jeden piszący. `core.sync.RwLock`
stosuje sprawiedliwość z priorytetem piszącego — nadchodzący czytający ustępują,
gdy piszący oczekuje w kolejce.

---

## Atomiki — bezblokadowe liczniki i flagi {#atomics-lock-free-counters-flags}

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

`MemoryOrdering.Relaxed` dla liczników bez więzów kolejności między wątkami;
`Acquire`/`Release` dla uzgodnień (handshakes). W razie wątpliwości użyj
`SeqCst` — jest poprawne; osłabiaj je dopiero po profilowaniu.

---

## Aktor — długie sekcje krytyczne {#actor-long-critical-sections}

Zamiast blokować, oddaj stan dedykowanemu zadaniu i komunikuj się przez kanał:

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

// Klient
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

Korzyści:

- Brak rywalizacji o blokadę — żądania ustawiają się w kolejce.
- Dowolne operacje async wewnątrz aktora (wywołania DB itp.).
- Mutacje stanu linearyzują się w aktorze.
- Łatwa podmiana implementacji w testach.

Kompromis: opóźnienie jednego cyklu komunikacji (round-trip) na operację.

---

## Pułapka — `await` wewnątrz muteksu {#pitfall-await-inside-a-mutex}

Ponieważ `core.sync.Mutex` jest synchroniczną blokadą opartą na futexie,
trzymanie jej strażnika przez `.await` serializuje wywołujących i może
zablokować albo zakleszczyć egzekutor:

```verum
// NIE RÓB TEGO
let mut guard = mu.lock().unwrap();
let response = fetch_remote(&url).await?;     // blokuje wywołujących przez await!
guard.commit(response);
```

Pobierz to, czego potrzebujesz, zwolnij strażnika, a dopiero potem wywołaj
`await`:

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

## Pułapka — zakleszczenie przez kolejność blokad {#pitfall-deadlock-from-lock-ordering}

Dwie blokady + dwa zadania + odwrotna kolejność pozyskiwania = zakleszczenie.
Zapobieganie:

- Zdefiniuj **kanoniczną kolejność blokad** (udokumentuj ją!). Wszystkie
  zadania pozyskują blokady w tej samej kolejności.
- Preferuj **jedną blokadę** (lub aktora) zamiast wielu.
- Używaj `try_lock` z ponowieniami, jeśli musisz pozyskać kilka blokad.

---

## Zobacz także {#see-also}

- **[sync](/pl/docs/stdlib/sync)** — atomiki, mutex, rwlock, condvar.
- **[async → channels](/pl/docs/stdlib/async#channels)** — prymityw
  komunikacji aktora.
- **[Wydajność](/pl/docs/guides/performance)** — kiedy blokowanie staje się
  wąskim gardłem.
