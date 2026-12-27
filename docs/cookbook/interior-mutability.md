---
title: Interior mutability
description: Mutating through an immutable reference — Cell, RefCell, OnceCell, LazyCell, Atomics, Mutex, RwLock, OnceLock.
---

# Interior mutability

Sometimes you need to mutate through an `&T` — caches, lazy
initialisation, reference counting, memoisation, and occasional
mutable shared state. Verum ships a cell for every scenario.

The rule of thumb: **prefer plain ownership; use a cell only when you
can't**. Interior mutability is an opt-in escape from the usual
immutability rules, and every escape adds cognitive and runtime cost.

## Quick Start {#quick-start}

Mutate shared state through `&self` by combining `AtomicInt` for lock-free
counters, `Mutex<T>` for guarded updates, and `OnceLock<T>` for write-once
configuration:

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

## Decision matrix

| Cell              | Sync? | When to use                                                  |
|-------------------|-------|--------------------------------------------------------------|
| `Cell<T>`         | No    | `T: Clone`, single-threaded, value replacement.              |
| `RefCell<T>`      | No    | Single-threaded, runtime-checked borrows.                    |
| `OnceCell<T>`     | No    | Single-threaded, **write-once**.                             |
| `LazyCell<T>`     | No    | Single-threaded, initialise-on-first-access.                 |
| `AtomicInt`, `AtomicU64`, … | Yes | Multi-threaded, primitive-typed scalar or raw pointer. |
| `Mutex<T>`        | Yes   | Multi-threaded, any `T: Send`; one holder at a time.         |
| `RwLock<T>`       | Yes   | Multi-threaded, read-mostly.                                 |
| `OnceLock<T>`     | Yes   | Multi-threaded, write-once.                                  |

## `Cell<T>` — value replacement

```verum
mount core.base.cell.Cell;

type Counter is { n: Cell<Int> };

implement Counter {
    public fn new() -> Counter { Counter { n: Cell.new(0) } }

    public fn inc(&self) { self.n.set(self.n.get() + 1); }
    public fn get(&self) -> Int { self.n.get() }
}
```

Note `inc(&self)` — takes a shared reference, not `&mut`. `Cell`'s
`get`, `set`, `replace`, `update`, and `swap` work through `&self`
because the cell is the opt-out.

**`T` must implement `Clone`** for `Cell<T>` operations (`.get()`
returns a cloned value). When you want to move a `Default` value out
and mutate it without cloning, use `.take()` (replaces the cell's
value with `T.default()`) and restore with `.set()`:

```verum
let mut v: Text = cell.take();            // moves out, leaves ""
process(&mut v);
cell.set(v);                              // restore
```

## `RefCell<T>` — runtime borrow check

```verum
mount core.base.cell.RefCell;

type Notes is { entries: RefCell<List<Text>> };

implement Notes {
    public fn new() -> Notes { Notes { entries: RefCell.new(List.new()) } }

    public fn add(&self, note: Text) {
        self.entries.borrow_mut().push(note);     // panics on concurrent borrow
    }
    public fn count(&self) -> Int {
        self.entries.borrow().len()
    }
    public fn snapshot(&self) -> List<Text> {
        self.entries.borrow().clone()
    }
}
```

`RefCell` enforces **one `borrow_mut` or many `borrow`** at runtime.
Violation panics. Keep borrow scopes small; drop explicitly if
needed:

```verum
let mut r = cell.borrow_mut();
// ... update r ...
drop(r);
// ... next borrow now legal ...
```

Non-panicking alternatives:

```verum
match notes.entries.try_borrow_mut() {
    Result.Ok(mut w) => { w.push(note); }
    Result.Err(_)    => log("contended"),
}
```

## `OnceCell<T>` — initialise-once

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

`.get_or_init(|| ...)` is idempotent — the initialiser runs at most
once, the result is cached, and the method returns `T` by value
(requiring `T: Clone`). Use `OnceLock<T>` (`core.sync.once`) for
thread-safe globals or fallible initialisation.

### `OnceCell` operations

- `.set(v)` — sets if uninitialised; returns `Result.Ok(())`, or
  `Result.Err(v)` if already set.
- `.get()` — returns `Maybe<T>` (cloning when initialised; `T: Clone`).
- `.get_or_init(|| compute())` — initialises if empty and returns `T`
  by value (`T: Clone`).
- `.take()` — extracts `Maybe<T>` and resets the cell to empty (`T: Clone`).

`OnceCell` does not provide `get_or_try_init`. When initialisation can
fail and you need `Result<&T, E>`, use `core.sync.once.OnceLock.get_or_try_init`.

## `LazyCell<T>` — lazy + cached

```verum
mount core.base.cell.LazyCell;

type Config is { data: LazyCell<Data> };

implement Config {
    public fn new() -> Config {
        Config { data: LazyCell.new(|| load_config_from_disk()) }
    }

    // By-value clone (requires Data: Clone):
    public fn get(&self) -> Data { self.data.force() }

    // By-reference borrow via Deref (does not require Clone):
    public fn as_ref(&self) -> &Data { &*self.data }
}
```

Like `OnceCell.get_or_init`, but the initialiser is baked into the
cell. `force()` returns `T` by value (`T: Clone`); dereferencing
(`*cell` / `&*cell`) forces evaluation on first access and borrows `&T`
in place without requiring `Clone`.

## Thread-safe equivalents (`core.sync`)

```verum
mount core.base.memory.Shared;
mount core.sync.{AtomicU64, MemoryOrdering, Mutex, RwLock};
mount core.sync.once.OnceLock;

// Single-threaded Cell<UInt64>  →  multi-threaded AtomicU64
static HITS: AtomicU64 = AtomicU64.new(0);
HITS.fetch_add(1, MemoryOrdering.Relaxed);

// Single-threaded RefCell<T>    →  multi-threaded Mutex<T>
let state = Shared.new(Mutex.new(State.default()));

// Single-threaded OnceCell<T>   →  multi-threaded OnceLock<T>
static CONFIG: OnceLock<Config> = OnceLock.new();
let cfg: &Config = CONFIG.get_or_init(|| load_config());

// Read-mostly shared state      →  RwLock<T>
let cache = Shared.new(RwLock.new(Map<Text, Value>.new()));
```

The API shapes mirror each other deliberately — code moves from
single-threaded to multi-threaded by substituting types from
`core.base.cell` with their `core.sync` counterparts.

## Atomics

Primitive-sized atomic operations go through the types in
`core.sync.atomic`:

```verum
mount core.sync.atomic.{
    AtomicInt,     // 64-bit signed Int
    AtomicU8,      // 8-bit unsigned Byte
    AtomicU16,     // 16-bit unsigned UInt16
    AtomicU32,     // 32-bit unsigned UInt32
    AtomicU64,     // 64-bit unsigned UInt64
    AtomicBool,    // Bool
    AtomicPtr,     // raw pointer (&unsafe T)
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

Memory orderings — `Relaxed`, `Acquire`, `Release`, `AcqRel`,
`SeqCst` — follow the C++ model. Use `SeqCst` if you don't know
which ordering you need; it's the conservative choice.

## `Mutex<T>` — single holder, multi-consumer

```verum
mount core.base.memory.Shared;
mount core.sync.Mutex;

let cache = Shared.new(Mutex.new(Map<Text, Int>.new()));

fn record(key: Text, value: Int, cache: &Shared<Mutex<Map<Text, Int>>>) {
    let mut guard = cache.get().lock().unwrap();
    guard.insert(key, value);
}                                           // guard drops, lock released
```

`core.sync.Mutex` is a **synchronous, OS futex-backed lock**. `lock()`
blocks the calling thread until the lock is available and returns
`LockResult<MutexGuard<T>>` (`Result<MutexGuard<T>, PoisonError<MutexGuard<T>>>`).
Use `try_lock()` for a non-blocking attempt. Keep critical sections
short and never hold a `MutexGuard` across an `.await` point; for state
that must stay locked across async work, use an actor over a channel
(see [Sharing state across tasks](/docs/cookbook/shared-state)).

### Poisoning

`Mutex` carries an advisory poison flag. Calling `mutex.poison()`
marks the lock as poisoned so subsequent `lock()` and `try_lock()`
calls return `Result.Err(PoisonError)` (carrying the guard via
`.into_inner()`, `.get_ref()`, or `.get_mut()`) until
`mutex.clear_poison()` is called. `MutexGuard.drop` does not
automatically poison on panic unwind; callers that detect inconsistent
state before panicking or aborting an operation should call
`mutex.poison()` explicitly.

## `RwLock<T>` — many readers, one writer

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

Like `Mutex.lock()`, `RwLock.read()` and `RwLock.write()` are
synchronous and return `LockResult<RwLockReadGuard<T>>` and
`LockResult<RwLockWriteGuard<T>>`. Many read guards can coexist, while
a write guard is exclusive. `core.sync.RwLock` uses writer-preference
fairness so incoming readers yield when a writer is queued.

## Swapping whole values — read-heavy state

:::caution{title="AtomicArc<T> does not exist"}
`core.sync.atomic` provides `AtomicBool`, `AtomicInt`, `AtomicU8`,
`AtomicU16`, `AtomicU32`, `AtomicU64`, and `AtomicPtr<T>` — scalar
cells and a raw pointer. There is no atomically swappable shared
pointer, so there is no wait-free reader path for a whole value.
:::

What the library gives you is `RwLock<Shared<T>>`: readers share, the
writer replaces the handle, and the old value stays alive as long as
any reader still holds its `Shared<T>`.

```verum
mount core.base.memory.Shared;
mount core.sync.RwLock;

let config = RwLock.new(Shared.new(Config.default()));

// Reader — shared, and cheap, though not wait-free:
{
    let snapshot = config.read().unwrap().clone(); // clone the Shared handle, not Config
    process(&snapshot);
}

// Writer — rare, replaces the whole handle:
let fresh = load_config();
*config.write().unwrap() = Shared.new(fresh);
```

Cloning the `Shared` inside the read guard and dropping the guard
immediately is the point: the work in `process` then runs outside the
lock, so a slow reader does not block the writer.

## Pitfalls

### Two `borrow_mut` on `RefCell`

```verum
let r = cell.borrow_mut();
let q = cell.borrow_mut();       // PANIC — second mutable borrow
```

Keep borrow scopes small; end them (`drop(r);`) before the next
`borrow_mut`. Or restructure to avoid the nested mutation entirely.

### Holding a `Mutex` guard across `.await`

```verum
// DO NOT — holds a synchronous OS lock across an async suspension point
let mut guard = cache.get().lock().unwrap();
let value = fetch_value(&url).await?;
guard.insert(key, value);
```

This stalls every other caller until the I/O finishes and can deadlock
a worker thread. Restructure to compute outside the lock:

```verum
let value = fetch_value(&url).await?;
cache.get().lock().unwrap().insert(key, value);
```

### `Cell` for large or non-`Clone` types

`Cell<T>` requires `T: Clone`, and `.get()` clones the stored value on
every read. For large structures or non-`Clone` types, prefer
`RefCell<T>` so readers can borrow `&T` in place without cloning.

### `OnceLock` initialiser panicking vs returning `Err`

If the closure passed to `OnceLock.get_or_init` panics, the underlying
`Once` transitions to `OnceState.Poisoned` and subsequent
`get_or_init` calls panic with `"Once initializer panicked"`. Only
exclusive access via `OnceLock.take(&mut self)` resets the cell to
uninitialised.

If initialisation can fail recoverably and you want later callers to
retry, use `OnceLock.get_or_try_init(|| ...)` and return `Result.Err`:
returning an error resets the cell to uninitialised so a subsequent
caller may try again.

## See also

- **[`stdlib/base`](/docs/stdlib/base)** — `Cell`, `RefCell`,
  `OnceCell`, `LazyCell`.
- **[`stdlib/sync`](/docs/stdlib/sync)** — thread-safe primitives.
- **[Shared state](/docs/cookbook/shared-state)** — multi-task
  sharing strategies.
- **[Shared ownership](/docs/cookbook/shared-ownership)** — `Shared`,
  `Weak`, `Heap`.
- **[language/memory-model](/docs/language/memory-model)** — the
  ownership foundation interior mutability opts out of.
