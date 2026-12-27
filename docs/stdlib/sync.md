---
sidebar_position: 2
title: sync
description: Atomics, Mutex, RwLock, Once, Semaphore, Condvar, Barrier, WaitGroup — thread synchronization primitives.
status: partial
status_detail: "Synchronization APIs have partial backend coverage. Mutex guard lifetime remains incomplete in both execution backends. Native OnceLock supports publishing and reading an integer from competing threads on macOS. Generic initializer calls and some wrappers that forward a borrowed record have limited native support."
status_defects:
  - area: "MutexGuard"
    summary: "The interpreter can report a lock released while its guard is still in scope. Native scope-exit cleanup is also incomplete."
  - area: "Condvar"
    summary: "A ThreadBuilder worker that calls lock or notify_one can be rejected during type checking. Native guard cleanup and target-specific futex support limit blocking waits."
  - area: "OnceLock"
    summary: "Native compilation can reject calls through a generic initializer. A wrapper that forwards a reference to a stored record can fail when its caller reads a field."
---

# `core.sync` — Synchronisation primitives

Atomic operations, locking types, condition variables, barriers,
and `Send`/`Sync` marker protocols.

### Ring layering and mount paths

`core.sync` spans two standard-library rings because atomic primitives sit at the hardware/syscall boundary while lock containers sit in the data layer:

| Layer | Module | Ring | Re-exported by `core.sync`? |
|---|---|---|---|
| **Atomics & low-level locks** | `core.sync.atomic` | **Ring 1 (`platform`, cohesive)** | `AtomicInt`, `AtomicU8`..`AtomicU64`, `AtomicBool`, `AtomicPtr`, `MemoryOrdering`, `AtomicOrdering`, `fence` are re-exported; mount `SpinLock` and `FutexLock` explicitly from `core.sync.atomic`. |
| **Higher-level primitives** | `core.sync` (`mutex`, `rwlock`, `once`, `semaphore`, `condvar`, `barrier`, `waitgroup`) | **Ring 2 (`data`)** | Core types re-exported by `core.sync`; mount `OnceLock` explicitly from `core.sync.once`, and `LockResult`, `TryLockResult`, `PoisonError`, `TryLockError` from `core.sync.mutex`. |

| File | Ring | What's in it |
|---|---|---|
| `atomic.vr` | Ring 1 | `AtomicInt`, `AtomicU8`..`AtomicU64`, `AtomicBool`, `AtomicPtr<T>`, `MemoryOrdering` (`Relaxed`/`Acquire`/`Release`/`AcqRel`/`SeqCst`), `AtomicOrdering` alias, `fence(order)`, `SpinLock`, `FutexLock` |
| `mutex.vr` | Ring 2 | `Mutex<T>`, `MutexGuard<T>`, `LockResult<T>`, `TryLockResult<T>`, `PoisonError<T>`, `TryLockError<T>` |
| `rwlock.vr` | Ring 2 | `RwLock<T>`, `RwLockReadGuard<T>`, `RwLockWriteGuard<T>` |
| `once.vr` | Ring 2 | `Once`, `OnceState` (`New`/`InProgress`/`Done`/`Poisoned`), `OnceLock<T>` |
| `semaphore.vr` | Ring 2 | `Semaphore`, `SemaphoreGuard` |
| `condvar.vr` | Ring 2 | `Condvar`, `CondvarNotifyGuard`, `WaitTimeoutResult`, `producer_consumer_pair<T>` |
| `barrier.vr` | Ring 2 | `Barrier`, `BarrierWaitResult`, `Phaser`, `CountDownLatch` |
| `waitgroup.vr` | Ring 2 | `WaitGroup` |
| `mod.vr` | Ring 2 | Top-level re-exports + `Send`/`Sync` marker-protocol implementations + `prelude` |

All locks in this module are **futex-backed**: contention parks the thread
(or task on async runtimes) rather than busy-spinning.

## Quick start {#quick-start}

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

### Choosing a synchronisation primitive {#choosing-a-primitive}

| Need | Primitive | Notes |
|---|---|---|
| Single lock-free counter, flag, or pointer | `AtomicInt` / `AtomicU*` / `AtomicBool` / `AtomicPtr<T>` | Lowest overhead; pick explicit `MemoryOrdering`. |
| Mutual exclusion over shared mutable state | `Mutex<T>` | Exclusive access; advisory poisoning (`mutex.poison()`). |
| Read-heavy shared state with occasional writers | `RwLock<T>` | Concurrent readers, exclusive writer-preferring writes. |
| One-time lazy initialisation | `Once` / `OnceLock<T>` | Runs an initialiser once; `OnceLock<T>` stores the result. |
| Bounded concurrency permits | `Semaphore` / `SemaphoreGuard` | Counting permits; `Semaphore.binary()` equals `new(1)`. |
| Wait until a predicate becomes true | `Condvar` + `Mutex<T>` | Re-check predicate in a loop via `wait_while`. |
| Fixed-size N-thread rendezvous / phases | `Barrier` / `Phaser` / `CountDownLatch` | One `is_leader()` per `Barrier` generation. |
| Wait for a dynamic group of tasks to finish | `WaitGroup` | `add(n)` before launch, `done()` per worker, `wait()` to join. |
| Non-blocking async tasks on an executor | [`core.async`](/docs/stdlib/async) | Prefer async channels, `AsyncSemaphore`, and `Nursery` instead of blocking OS threads. |

## Module status

Each `core.sync.*` module carries an explicit conformance status — same
contract as [`core.base`](./base.md#module-status),
[`core.collections`](./collections.md#module-status), and
[`core.time`](./time.md#module-status). The status row is the truth-table
over the module's public API exercised by `core-tests/sync/<module>/`
for the interpreter (Tier 0) and native AOT (Tier 1). Read each row's
coverage together with the backend limitations below; an interpreter result
is not a native-parity guarantee. Status names follow the
[shared convention](./status-convention.md#status-keywords).

| Module | Status | Conformance suite |
|---|---|---|
| `atomic.vr`    | **stable** | [core-tests/sync/atomic](https://github.com/verum-lang/verum/tree/main/core-tests/sync/atomic) — `MemoryOrdering` variant disjointness, `name()` canonical-token injectivity, and `Eq` laws; single-threaded `AtomicInt`/`AtomicBool` load/store/fetch_add round-trips. Live atomic contention is covered in the language-level conformance suite. |
| `mutex.vr` | **partial** | [core-tests/sync/mutex](https://github.com/verum-lang/verum/tree/main/core-tests/sync/mutex) — construction and poison-state checks do not establish guard lifetime. See the backend limitations below. |
| `rwlock.vr` | **partial** | [core-tests/sync/rwlock](https://github.com/verum-lang/verum/tree/main/core-tests/sync/rwlock) — the source defines writer preference, poison recovery and separate wait queues; concurrent guard handoff still needs end-to-end runtime validation. |
| `semaphore.vr` | **stable** | [core-tests/sync/semaphore](https://github.com/verum-lang/verum/tree/main/core-tests/sync/semaphore) — sequential `try_acquire`/`release`/`try_acquire_many`/`release_many` cycles, `add_permits` capacity and availability updates, `forget_permit`, and `binary()` equivalence to `new(1)`. Live contention is in L2 specs. |
| `condvar.vr` | **partial** | [core-tests/sync/condvar](https://github.com/verum-lang/verum/tree/main/core-tests/sync/condvar) — the public API supports predicate waits, timeouts and guard recovery. Blocking delivery has interpreter and native limitations described below. [Condition variable](#condvar-condition-variable) |
| `barrier.vr`   | **stable** | [core-tests/sync/barrier](https://github.com/verum-lang/verum/tree/main/core-tests/sync/barrier) — `Barrier.new`, accessors, `BarrierWaitResult`, `Default`, `Phaser.new`, atomic accessors, and `CountDownLatch.new` zero-counter fast path pass; futex-dependent wait paths are covered at L2. |
| `waitgroup.vr` | **partial** | [core-tests/sync/waitgroup](https://github.com/verum-lang/verum/tree/main/core-tests/sync/waitgroup) — backed by the Tier-0 interpreter handle table in `crates/verum_vbc/src/interpreter/waitgroup.rs`; live concurrent `wait()`/`done()` coverage is at L2. |
| `once.vr`      | **stable** | [core-tests/sync/once](https://github.com/verum-lang/verum/tree/main/core-tests/sync/once) — `OnceState` variant disjointness, `name()` canonical tokens (`New` / `InProgress` / `Done` / `Poisoned`), and `Eq` laws. Multi-threaded `Once.call_once` / `call_once_force` coverage is at L2. |
| `mod.vr`       | **stable** | [core-tests/sync/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sync/mod) — top-level re-export resolution, submodule-direct equivalence, and curated prelude resolution (`Mutex`, `MutexGuard`, `RwLock`, `AtomicInt`, `AtomicBool`, `Send`, `Sync`). |

The status table above records current runtime conformance independently of each
file's `@arch_module(..., lifecycle: Lifecycle.Definition)` source declaration.
When evaluating what a backend delivers today, rely on the table above and the
linked conformance suites.

---

## Atomics

```verum
type MemoryOrdering is Relaxed | Acquire | Release | AcqRel | SeqCst;
type AtomicOrdering is MemoryOrdering;   // alias for atomic contexts
```

`MemoryOrdering` implements `name() -> Text` + `Display` + `Debug` + `PartialEq` + `Eq`
— useful for state-machine assertions:

```verum
assert_eq(o, MemoryOrdering.Acquire);
assert_eq(o.name(), "Acquire");
```

### Atomic integer types

`AtomicInt`, `AtomicU8`, `AtomicU16`, `AtomicU32`, `AtomicU64` and
`AtomicBool` expose operations on scalar values (all implement `Default`
and `Debug`; `AtomicPtr`, `SpinLock`, and `FutexLock` also implement
`Default`). `AtomicBool` exposes `new`, `load`, `store`, `swap`,
`compare_exchange`, `compare_exchange_weak`, and `get_mut` (no `fetch_*`
methods); `AtomicInt` additionally provides `increment(order)` and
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
a.fetch_and(mask, order)  / fetch_or  / fetch_xor       // bitwise (fetch_xor on AtomicU8 only)
a.fetch_max(value, order) / fetch_min                   // monotone (AtomicInt)
a.get_mut() -> &mut V                                   // unique access
```

On an `AtomicU16`, `swap`, `fetch_add`, `fetch_sub`, `fetch_and` and
`fetch_or` return the previous 16-bit value. Addition and subtraction wrap
modulo 65,536. A successful `compare_exchange` returns the previous value
in `Ok`. A failed comparison returns the observed value in `Err` and leaves
the counter unchanged. Each operation accesses the addressed counter.

Atomic load, store, compare-exchange, and read-modify-write operations work
uniformly across call boundaries on both exposed local scalar registers and
record fields across Tier 0 and Tier 1, while refusing incompatible carriers
(managed heap object headers, mismatched scalar widths, retired exposed
register addresses, non-integer operands, and writes through read-only
borrows) cleanly before memory access.

### Memory fence

```verum
mount core.sync.fence;
mount core.intrinsics.{compiler_fence, MemoryOrder};

fence(MemoryOrdering.SeqCst);          // standalone hardware barrier (mfence/lfence/sfence on x86_64;
                                       // dmb variants on aarch64)
compiler_fence(MemoryOrder.SeqCst);    // prevents compiler reordering only (mounted from core.intrinsics)
```

`core.sync` re-exports `fence(order: MemoryOrdering)` from `core.sync.atomic`, whereas `compiler_fence(order: MemoryOrder)` is not re-exported by `core.sync` and must be mounted explicitly from `core.intrinsics` (or `core.intrinsics.atomic`).

### Ordering guide

| Ordering | Use when |
|---|---|
| `Relaxed` | counters, statistics — no inter-thread ordering needed |
| `Acquire` | load that must see previous `Release` writes (read side of lock) |
| `Release` | store that publishes previous writes (write side of lock) |
| `AcqRel`  | read-modify-write that both acquires and releases |
| `SeqCst`  | total order across all `SeqCst` ops (strongest; use when in doubt) |

### Heap ownership and atomic pointers

`AtomicPtr.null()` creates an empty address slot. `Heap.new(value)` creates
an owner for the allocated value.

```verum
let slot: AtomicPtr<Int> = AtomicPtr.null();
assert(slot.is_null());
let owner: Heap<Int> = Heap.new(42);
assert_eq(*owner, 42);
```

`AtomicPtr.compare_exchange` takes an expected address and a replacement
address, both of type `&unsafe T`. A successful exchange publishes the
address. The caller must keep the allocation alive until all readers finish,
and reclaim each allocation handed out via `Heap.into_raw()` exactly once
through `unsafe { Heap.from_raw(raw) }` with its original element type.

---

## `Mutex<T>`

```verum
Mutex.new(value: T) -> Mutex<T>

let r = m.lock();                        // -> LockResult<MutexGuard<T>>
let r = m.try_lock();                    // -> TryLockResult<MutexGuard<T>>

m.is_poisoned() -> Bool
m.poison()           // advisory — explicit, not panic-driven
m.clear_poison()
m.is_locked() -> Bool                    // best-effort

m.get_mut() -> LockResult<&mut T>        // unique-borrow, no lock
m.into_inner() -> LockResult<T>          // consumes
```

`MutexGuard<T>` implements `Deref<Target=T>` + `DerefMut`. Its contract
is to hold the lock until the guard drops and release it on destruction.

**Known limitation:** this lifetime contract is not
yet reliable in either backend. The interpreter can report an unlocked
mutex while its guard is still in scope; native guard cleanup can fail
to release the lock at scope exit. Do not rely on the following intended
scope-exit pattern as a verified synchronization guarantee.

```verum
{
    let mut g = match config.lock() {
        Result.Ok(guard) => guard,
        Result.Err(poison) => poison.into_inner(),
    };
    g.apply(update);
}   // intended release point; see the lifetime limitation above
```

### Poisoning is advisory in Verum

Unlike Rust, Verum does NOT auto-poison on panic-during-guard-drop —
the language does not yet expose a "currently unwinding" predicate. Callers
that detect inconsistent state while holding the guard MUST invoke
`mutex.poison()` explicitly before raising. See `core/sync/mutex.vr` and [the regression suite](https://github.com/verum-lang/verum/tree/main/core-tests/sync/mutex/regression_test.vr).

---

## `RwLock<T>`

```verum
RwLock.new(value)

rw.read()       -> LockResult<RwLockReadGuard<T>>
rw.write()      -> LockResult<RwLockWriteGuard<T>>
rw.try_read()   -> TryLockResult<RwLockReadGuard<T>>
rw.try_write()  -> TryLockResult<RwLockWriteGuard<T>>

rw.is_poisoned() / rw.poison() / rw.clear_poison()
rw.get_mut() / rw.into_inner()
```

Multiple readers can hold the lock together. A writer needs exclusive access. Once a reader observes a queued writer, it waits until it can acquire a guard without delaying that writer. The last reader wakes one waiting writer. A writer releases the lock and signals both queues so that eligible readers can proceed together. Scheduling determines how long an individual writer waits.

A successful acquisition returns a guard. A poisoned acquisition returns an error containing the guard. Use `into_inner()` on the poison error to inspect or repair the protected value. `try_read()` and `try_write()` return `WouldBlock` on contention. [RwLock implementation](https://github.com/verum-lang/verum/blob/main/core/sync/rwlock.vr)

---

## `Once` — one-time initialisation

`Once.call_once(f)` runs one synchronous initializer. A caller that arrives during initialization waits for it to finish. A caller that sees a completed `Once` returns immediately. `state()` reports `OnceState.New`, `InProgress`, `Done` or `Poisoned`, and `is_completed()` reports whether initialization finished.

If the initializer panics, the caller receives the panic and a later `call_once` reports that the cell is poisoned. `call_once_force` can claim a poisoned cell and run a recovery initializer. `try_call_once` also accepts an initializer that returns `Result`. Returning `Err(e)` passes the error back to the caller and makes the cell available for another attempt.

`OnceLock<T>` stores the value produced by the winning initializer (`is_initialized()` checks presence without borrowing). `get()` returns `Maybe<&T>`. Use `get_or_init(f)` to borrow the stored value or initialize it first. The borrow must end before `take(&mut self)` moves the value out and makes the slot available again.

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

`set(value)` returns `Ok(())` when it installs the value. `try_get_or_set(value)` returns `Ok(&T)` to the winning caller. Both return the caller's supplied value in `Err(value)` if the slot is already initialized. `get_or_try_init(f)` leaves the slot available when the initializer returns an error. After an initializer panics, exclusive `take()` clears the poison.

On macOS, competing calls to `set` and `try_get_or_set` can publish an integer that each thread then reads through `get()`. Native compilation can still reject a call through a generic initializer. Forwarding a borrowed record through a wrapper can also fail when the caller reads a field. [Runtime coverage](./runtime.md#submodule-status-overview)

---

## `Semaphore` — counting permits

```verum
Semaphore.new(permits: Int)
Semaphore.binary()                       // alias for new(1)

sem.acquire()                            // blocks via futex until available
sem.try_acquire() -> Bool                // non-blocking
sem.acquire_many(n) / try_acquire_many(n) -> Bool

sem.release() / sem.release_many(n)
sem.acquire_guard() -> SemaphoreGuard    // RAII
sem.try_acquire_guard() -> Maybe<SemaphoreGuard>
sem.acquire_many_guard(n) -> SemaphoreGuard

sem.available_permits() -> Int           // clamped non-negative
sem.max_permits() -> Int
sem.add_permits(n)                       // grows capacity AND availability
sem.forget_permit()                      // shrinks capacity permanently
```

`SemaphoreGuard` releases the held permits on drop (call `guard.forget()` to consume the guard without returning permits).

### Missed-wakeup ordering rationale

`acquire()` / `acquire_many()` use `Release` ordering on the
`waiters.fetch_add` so the waiter-registration synchronises-with the
`Acquire` load in `release()` / `release_many()` / `add_permits()`. With
`Relaxed`, a concurrent releaser could read `waiters == 0` before the
waiter's increment becomes visible and skip the `futex_wake`. See
`core/sync/semaphore.vr`.

---

## `Condvar` — condition variable

```verum
Condvar.new()
cv.wait(mutex_guard) -> LockResult<MutexGuard<T>>
cv.wait_timeout(guard, timeout_ns) -> LockResult<(MutexGuard<T>, Bool)>
cv.wait_while(guard, predicate) -> LockResult<MutexGuard<T>>

cv.notify_one()                          // unconditional — no `if waiters > 0` gate
cv.notify_all()
cv.waiter_count() -> Int
```

A waiter snapshots a 32-bit sequence while holding the mutex, releases the guard, and parks if the sequence still matches. Each notification increments the sequence before waking waiters. This also covers a producer that releases the predicate mutex before notifying. `wait_while` checks the predicate under the reacquired mutex after each wake.

`wait_timeout` returns `LockResult<(MutexGuard<T>, Bool)>`: the reacquired guard paired directly with a boolean timeout flag (`true` on timeout, `false` on notification or spurious wakeup). A nonpositive duration requests immediate reacquisition. A poisoned mutex returns `PoisonError<(MutexGuard<T>, Bool)>` carrying both the guard and the timeout flag. `core.sync.condvar` also exports `WaitTimeoutResult` (`WaitTimeoutResult.new(timed_out)`, `.timed_out() -> Bool`) and `CondvarNotifyGuard` (RAII guard that calls `notify_one()` or `notify_all()` on drop).

The interpreter compares the sequence and registers the waiter under one queue lock. Waking an empty address returns zero. A broadcast reaches only threads registered at that address. A `ThreadBuilder.spawn` callback that calls `Mutex.lock` or `Condvar.notify_one` can be rejected because the compiler lacks synchronous property evidence for the imported method. Native blocking also depends on guard cleanup and the target's futex implementation (selecting Darwin `__ulock_wait`/`__ulock_wake` on macOS and direct `SYS_futex` on Linux via target-triple checks). [Interpreter parking implementation](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/interpreter/dispatch_table/handlers/ffi_extended.rs) · [Native futex implementation](https://github.com/verum-lang/verum/blob/main/crates/verum_codegen/src/llvm/platform_ir.rs)

```verum
// `producer_consumer_pair<T>(initial: T) -> (Mutex<T>, Condvar)` takes
// whatever you want guarded. There is no bare `Queue` in the library —
// `Deque` is the double-ended one.
let (mu, cv) = producer_consumer_pair(Deque.new());
// Producer
{
    let mut q = match mu.lock() {
        Result.Ok(guard) => guard,
        Result.Err(poison) => poison.into_inner(),
    };
    q.push_back(msg);
    cv.notify_one();
}
// Consumer
{
    let mut q = match mu.lock() {
        Result.Ok(guard) => guard,
        Result.Err(poison) => poison.into_inner(),
    };
    q = cv.wait_while(q, |q| q.is_empty()).unwrap();
    let msg = q.pop_front().unwrap();          // FIFO: front, not back
}
```

---

## `Barrier` — N-thread rendezvous

```verum
Barrier.new(n: Int)
barrier.wait() -> BarrierWaitResult       // is_leader: exactly one per sync
barrier.num_threads() -> Int
barrier.waiting_count() -> Int            // approximate
barrier.generation() -> Int               // increments each pass
```

`Barrier` is reusable — `generation` increments each time all N threads
have arrived, and the barrier resets to accept the next batch.

### `Phaser` — reusable, growable, terminable barrier

```verum
Phaser.new(initial_parties: Int)
phaser.register() -> Int                  // returns current phase
phaser.arrive_and_await() -> Int          // returns phase that just completed
phaser.arrive_and_deregister() -> Int

phaser.get_phase() / get_registered_parties() / get_arrived_parties()
phaser.is_terminated() -> Bool
phaser.terminate()
```

**Packed-state encoding** (see `core/sync/barrier.vr`):

```
Bits 0-15:  parties (≤ 0xFFFF)
Bits 16-31: arrived (≤ 0xFFFF)
Bits 32-61: phase (30 bits = ~1.07 billion phases)
Bit  62:    terminated
Bit  63:    UNUSED (sign bit — historically held terminated, which
            silently corrupted phase decoding via arithmetic-right-
            shift; the flag now lives at bit 62)
```

Phase-advance under concurrent register / arrive_and_await uses a CAS
loop that MUST preserve the TERMINATED_BIT — losing it silently un-
terminates the phaser on the next arrival. Same data-loss class as the
arrive_and_deregister fix; both pinned in
[core-tests/sync/barrier/regression_test.vr](https://github.com/verum-lang/verum/tree/main/core-tests/sync/barrier/regression_test.vr).

### `CountDownLatch` — single-use count-down barrier

```verum
let latch = CountDownLatch.new(N);
for _ in 0..N {
    spawn { do_work(); latch.count_down(); };
}
latch.wait_for_zero();
latch.wait_for_zero_timeout(timeout_ns) -> Bool
latch.get_count() -> Int                  // implements Debug
```

`wait_for_zero_timeout` loops on the predicate under the mutex,
recomputing remaining_ns against an absolute monotonic deadline each
iteration. Spurious wakes must recheck the predicate rather than report
a timeout. See `CountDownLatch.wait_for_zero_timeout` in `core/sync/barrier.vr`.

---

## `WaitGroup` — Go-style task-completion barrier

```verum
let wg = WaitGroup.new();
for item in items {
    wg.add(1);
    spawn { work(item); wg.done(); };
}
wg.wait();                                // blocks until counter == 0
wg.try_wait() -> Bool                     // non-blocking
wg.destroy();                             // explicitly release handle-table slot
```

### Tier-0 interpreter handle-table

The interpreter (`crates/verum_vbc/src/interpreter/waitgroup.rs`) provides a
thread-safe handle-table backing `WaitGroup` (`__waitgroup_new_raw`,
`__waitgroup_add_raw`, `__waitgroup_done_raw`, `__waitgroup_wait_raw`,
`__waitgroup_try_wait_raw`, `__waitgroup_destroy_raw`). The handle-table
allocates fresh, monotonically increasing handles per `new()`, tracks each
group's counter under a `Mutex`, and clamps `done()` on an already drained
counter rather than underflowing.

### Method dispatch on single-field `WaitGroup` {#single-field-record-add-intercept-removed}

Even under single-field-record unboxing, `WaitGroup.add(delta)` dispatches
through `WaitGroup`'s own method body and `__waitgroup_add_raw`, while
`Duration`'s `Add.add` dispatches separately through its standard-library body
and `time_duration_add`.

---

## `Send` and `Sync`

Marker protocols imported from `core.base.protocols` and re-exported by
`core.sync`. `core/sync/mod.vr` provides implementations for primitives,
`Text`, `Heap<T>`, `Shared<T>`, `List<T>`, `Map<K, V>`, `Set<T>`,
`Mutex<T>`, `Maybe<T>`, `Result<T, E>`, `AtomicInt`, and `AtomicBool`
under the appropriate `T: Send` / `T: Send + Sync` constraints.
Asynchronous message-passing channels live in
[`core.async.channel`](/docs/stdlib/async#channels) (`Sender<T>` and
`Receiver<T>`), not in `core.sync`.

```verum
type Send is protocol {};      // values can be transferred across threads
type Sync is protocol {};      // &T can be shared across threads
```

### Auto-derivation table

| Type | `Send` when | `Sync` when |
|---|---|---|
| primitives (`Int` / `Float` / `Bool` / `Byte` / `Char` / `Text`) | always | always |
| `Heap<T>` | `T: Send` | `T: Send + Sync` |
| `Shared<T>` | `T: Send + Sync` | `T: Send + Sync` |
| `List<T>` | `T: Send` | `T: Send + Sync` |
| `Set<T>` | `T: Hash + Eq + Send` | `T: Hash + Eq + Send + Sync` |
| `Map<K, V>` | `K: Hash + Eq + Send, V: Send` | `K: Hash + Eq + Send + Sync, V: Send + Sync` |
| `Mutex<T>` | `T: Send` | `T: Send` (the lock guarantees exclusion) |
| `Maybe<T>` / `Result<T, E>` | members all `Send` | members all `Send + Sync` |
| `AtomicInt` / `AtomicBool` | always | always |

### Opting out

```verum
// Exclude Sync in generic bounds or conditional protocol implementations:
fn requires_not_sync<T: !Sync>(x: T) { ... }
implement<T> MyProtocol for T where T: Send + !Sync { ... }
```

---

## Prelude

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

Import either the curated prelude, the full `core.sync` umbrella, or specific submodule-only types:

```verum
mount core.sync.prelude.*;                              // curated core sync types & Send/Sync markers
mount core.sync.*;                                      // umbrella re-exports
mount core.sync.once.OnceLock;                          // submodule-only (not in core.sync umbrella)
mount core.sync.atomic.{SpinLock, FutexLock};           // submodule-only low-level locks
mount core.sync.mutex.{LockResult, TryLockResult, PoisonError, TryLockError};
```

---

## Cross-references

- **[base → Cell/RefCell](/docs/stdlib/base)** — non-thread-safe equivalents (mutation without locking).
- **[async](/docs/stdlib/async)** — the executor that backs async-aware locks.
- **[intrinsics](/docs/stdlib/intrinsics)** — `atomic_load_*`, `atomic_store_*`, `atomic_cas_*`, `atomic_fetch_*`, `fence`, `futex_wait`, `futex_wake`, `spinlock_*`.
- **[runtime](/docs/stdlib/runtime)** — global runtime context bootstrap (uses `Once`).
