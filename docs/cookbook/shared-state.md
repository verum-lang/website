---
title: Sharing state across tasks
description: Mutex, RwLock, actors, channels — pick the right one.
---

# Sharing state across tasks

You have one logical piece of state; several tasks need to read/write
it. Which primitive fits?

:::caution{title="Mutex guard lifetime remains incomplete"}

`Shared`-wrapped atomic receivers preserve the stored atomic value in
interpreter and native execution. That check covers primitive receiver
identity, not every concurrent composition below.

Mutex guard ownership and cleanup still differ between the interpreter
and native AOT: a lock can be released too early or remain held after
scope exit. Treat mutex-based examples as API guidance until their full
lifetime behavior is verified. See [synchronization limitations](/docs/stdlib/sync).
:::

## Quick Start {#quick-start}

Share read-only configuration with `Shared<T>` and lock-free mutable counters
across clones with `Shared<AtomicInt>`:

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

## The decision matrix

| State | Contention | Use |
|---|---|---|
| Read-only, frozen at start | — | `Shared<T>` (no lock) |
| Read-mostly, rare writes | Low | `Shared<RwLock<T>>` |
| Read-write, simple CAS | — | `AtomicU64` / `AtomicBool` / `AtomicPtr<T>` |
| Read-write, short critical sections | Low–medium | `Shared<Mutex<T>>` |
| Read-write, long critical sections | Any | Actor via `channel` |
| Append-only log | High | `channel` / `broadcast_channel` (if many readers) |
| Multi-writer accumulator | High | Atomic + fan-in |

---

## `Shared<T>` — frozen at start

```verum
let cfg = Shared.new(load_config()?);
for _ in 0..num_workers {
    let c = cfg.clone();
    spawn async {
        use_config(&c);          // immutable; no lock
    };
}
```

Cheapest option. Use whenever the data never changes after creation.

---

## `Shared<Mutex<T>>` — short critical sections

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

`Mutex.lock()` is synchronous and returns `Result<MutexGuard<T>, PoisonError<MutexGuard<T>>>`.
**Rule**: critical sections must not span an `.await` point. If they need to
await I/O or other futures while owning state, use an actor instead.

---

## `Shared<RwLock<T>>` — read-mostly

```verum
mount core.sync.{RwLock};

let cache = Shared.new(RwLock.new(Map<Text, Value>.new()));

async fn get_or_compute(cache: &Shared<RwLock<Map<Text, Value>>>, key: &Text) -> Value {
    // Fast path: reader lock (synchronous)
    {
        let r = cache.get().read().unwrap();
        if let Maybe.Some(v) = r.get(key.clone()) { return v; }
    }
    // Slow path: compute without holding the lock, then acquire writer lock
    let v = compute_slow(key).await;
    let mut w = cache.get().write().unwrap();
    w.insert(key.clone(), v.clone());
    v
}
```

Multiple concurrent readers; exactly one writer. `core.sync.RwLock` uses
writer-preference fairness — incoming readers yield while a writer is queued.

---

## Atomics — lock-free counters / flags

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

`MemoryOrdering.Relaxed` for counters without inter-thread ordering
constraints; `Acquire`/`Release` for handshakes. When in doubt, use
`SeqCst` — it's correct; only weaken after profiling.

---

## Actor — long critical sections

Instead of locking, give the state to a dedicated task and
communicate via channel:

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

Benefits:

- No lock contention — requests queue.
- Arbitrary async inside the actor (DB calls, etc.).
- State mutations linearise on the actor.
- Easy to swap implementations for tests.

Trade-off: one round-trip latency per operation.

---

## Pitfall — `await` inside a mutex

Because `core.sync.Mutex` is a synchronous futex-backed lock, holding its
guard across an `.await` serialises callers and can stall or deadlock the
executor:

```verum
// DO NOT
let mut guard = mu.lock().unwrap();
let response = fetch_remote(&url).await?;     // blocks callers across await!
guard.commit(response);
```

Get what you need, drop the guard, then `await`:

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

## Pitfall — deadlock from lock ordering

Two locks + two tasks + opposite acquisition order = deadlock. Mitigate:

- Define a **canonical lock order** (document it!). All tasks acquire
  in the same order.
- Prefer **one lock** (or actor) over many.
- Use `try_lock` with retries if you must acquire multiple.

---

## See also

- **[sync](/docs/stdlib/sync)** — atomics, mutex, rwlock, condvar.
- **[async → channels](/docs/stdlib/async#channels)** — the actor's
  communication primitive.
- **[Performance](/docs/guides/performance)** — when locking becomes
  the bottleneck.
