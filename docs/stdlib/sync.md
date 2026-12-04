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

| File | What's in it |
|---|---|
| `atomic.vr` | `AtomicInt`, `AtomicU8`..`AtomicU64`, `AtomicBool`, `AtomicPtr<T>`, `MemoryOrdering` (Relaxed/Acquire/Release/AcqRel/SeqCst), `AtomicOrdering` alias, `fence(order)`, `SpinLock`, `FutexLock` |
| `mutex.vr` | `Mutex<T>`, `MutexGuard<T>`, `LockResult<T>`, `TryLockResult<T>`, `PoisonError<T>`, `TryLockError<T>` |
| `rwlock.vr` | `RwLock<T>`, `RwLockReadGuard<T>`, `RwLockWriteGuard<T>` |
| `once.vr` | `Once`, `OnceState` (New/InProgress/Done/Poisoned), `OnceLock<T>` |
| `semaphore.vr` | `Semaphore`, `SemaphoreGuard` |
| `condvar.vr` | `Condvar`, `WaitTimeoutResult`, `CondvarNotifyGuard`, `producer_consumer_pair<T>` |
| `barrier.vr` | `Barrier`, `BarrierWaitResult`, `Phaser`, `CountDownLatch` |
| `waitgroup.vr` | `WaitGroup` |
| `mod.vr` | Top-level re-exports + `Send`/`Sync` marker-protocol implementations + `prelude` |

All locks in this module are **futex-backed**: contention parks the thread
(or task on async runtimes) rather than busy-spinning.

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
| `atomic.vr`    | **stable** | [core-tests/sync/atomic](https://github.com/verum-lang/verum/tree/main/core-tests/sync/atomic) — 8 unit + 14 property + 10 regression. MemoryOrdering 5-variant pairwise disjointness + `name()` canonical-token injectivity + Eq laws. AtomicInt/AtomicBool single-threaded load/store/fetch_add round-trip in regression suite. Live atomic contention deferred to vcs/specs/L2-standard/sync/atomic/. |
| `mutex.vr` | **partial** | [core-tests/sync/mutex](https://github.com/verum-lang/verum/tree/main/core-tests/sync/mutex) — construction and poison-state checks do not establish guard lifetime. See the backend limitations below. |
| `rwlock.vr` | **partial** | The source defines writer preference, poison recovery and separate wait queues. Concurrent guard handoff still needs end-to-end runtime validation. [RwLock audit](https://github.com/verum-lang/verum/tree/main/core-tests/sync/rwlock) |
| `semaphore.vr` | **stable** | [core-tests/sync/semaphore](https://github.com/verum-lang/verum/tree/main/core-tests/sync/semaphore) — 15 unit + 8 property + 4 regression. try_acquire / release / try_acquire_many / release_many full sequential cycle. add_permits dual-bump (capacity AND availability) + forget_permit asymmetric shrink + binary() ≡ new(1) pinned in regression. Live contention at L2. |
| `condvar.vr` | **partial** | The public API supports predicate waits, timeouts and guard recovery. Blocking delivery has interpreter and native limitations described below. [Condition variable](#condvar--condition-variable) |
| `barrier.vr`   | **stable** | [core-tests/sync/barrier](https://github.com/verum-lang/verum/tree/main/core-tests/sync/barrier) — 21 unit + 8 property + 8 regression, of which 15 @ignore'd (audit § 3.1 secondary — same Tier-0 futex FFI symbol gap; Phaser.register/terminate and CountDownLatch.count_down-to-zero touch futex_wait/wake).  Live path (Barrier.new + accessors + BarrierWaitResult shape + Default + Phaser.new + atomic accessors + CountDownLatch.new + zero-counter drained-immediate fast-path) all GREEN.  Live multi-thread rendezvous + futex paths at L2. |
| `waitgroup.vr` | **partial** | [core-tests/sync/waitgroup](https://github.com/verum-lang/verum/tree/main/core-tests/sync/waitgroup) — 9 unit + 7 property + 4 regression. **§A closed this round**: Tier-0 interpreter handle-table at `crates/verum_vbc/src/interpreter/waitgroup.rs` replaces inert no-op stubs. **§B closed this round**: Duration-bias `"add"` intercept on Int-receivers at `method_dispatch.rs:4059` removed — fired for any single-field-record-unboxed receiver. Live concurrent wait()+done() at L2. |
| `once.vr`      | **stable** | [core-tests/sync/once](https://github.com/verum-lang/verum/tree/main/core-tests/sync/once) — 6 unit + 11 property + 6 regression. OnceState 4-variant pairwise disjointness matrix + `name()` canonical tokens ("New" / "InProgress" / "Done" / "Poisoned") + Eq reflexivity / inequality. Live Once.call_once / call_once_force multi-threaded at L2. |
| `mod.vr`       | **stable** | [core-tests/sync/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sync/mod) — 16 unit + 8 regression. Top-level re-export resolution + submodule-direct equivalence (Mutex / RwLock / MemoryOrdering / OnceState all resolve identically via `core.sync.X` and `core.sync.<sub>.X` paths) + curated prelude (Mutex / MutexGuard / RwLock / AtomicInt / AtomicBool / Send / Sync) resolution. |

The status table is the runtime truth, not the file's `lifecycle`
annotation: `lifecycle: Lifecycle.Theorem("v0.1")` is the *spec*
lifecycle (what the contract promises); the table above is the
*implementation* lifecycle (what the runtime currently delivers).
When the two diverge, the table is the source of truth for callers.

---

## Atomics

```verum
type MemoryOrdering is Relaxed | Acquire | Release | AcqRel | SeqCst;
type AtomicOrdering is MemoryOrdering;   // alias for atomic contexts
```

`MemoryOrdering` implements `name() -> Text` + `Display` + `Debug` + `Eq`
— useful for state-machine assertions:

```verum
assert_eq(o, MemoryOrdering.Acquire);
assert_eq(o.name(), "Acquire");
```

### Atomic integer types

`AtomicInt`, `AtomicU8`, `AtomicU16`, `AtomicU32`, `AtomicU64` and
`AtomicBool` expose operations on scalar values. The available
operations depend on the value type.

```verum
A.new(value) -> A
a.load(order) -> V
a.store(value, order)
a.swap(value, order) -> V
a.compare_exchange(current, new, success_order, failure_order) -> Result<V, V>
a.fetch_add(delta, order) -> V
a.fetch_sub(delta, order) -> V
a.fetch_and(mask, order)  / fetch_or  / fetch_xor       // bitwise
a.fetch_max(value, order) / fetch_min                   // monotone
a.get_mut() -> &mut V                                   // unique access
a.into_inner() -> V                                     // consumes
```

On an `AtomicU16`, `swap`, `fetch_add`, `fetch_sub`, `fetch_and` and
`fetch_or` return the previous 16-bit value. Addition and subtraction wrap
modulo 65,536. A successful `compare_exchange` returns the previous value
in `Ok`. A failed comparison returns the observed value in `Err` and leaves
the counter unchanged. Each operation accesses the addressed counter.

### Memory fence

```verum
fence(order)              // standalone barrier (mfence/lfence/sfence on x86_64;
                          // dmb variants on aarch64)
compiler_fence(order)     // prevents compiler reordering only
```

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
address. The caller must keep the allocation alive until all readers finish.
Reclaiming an allocation through `Heap.from_raw(raw)` can fail in the
interpreter with a null dereference in `AllocationHeader.load_generation`,
even when `raw` comes directly from `Heap.new(42).into_raw()`.

---

## `Mutex<T>`

```verum
Mutex.new(value: T) -> Mutex<T>

let r = m.lock();                        // -> LockResult<MutexGuard<T>>
let r = m.try_lock();                    // -> TryLockResult<MutexGuard<T>>

m.is_poisoned() -> Bool
m.poison()           // advisory — explicit (not panic-driven; see audit §3.2)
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
    let mut g = config.lock().unwrap_or_else(|p| p.into_inner());
    g.apply(update);
}   // intended release point; see the lifetime limitation above
```

### Poisoning is advisory in Verum

Unlike Rust, Verum does NOT auto-poison on panic-during-guard-drop —
the language does not yet expose a "currently unwinding" predicate. Callers
that detect inconsistent state while holding the guard MUST invoke
`mutex.poison()` explicitly before raising. Documented at
`core/sync/mutex.vr:91-104`; pinned in [the regression suite](https://github.com/verum-lang/verum/tree/main/core-tests/sync/mutex/regression_test.vr).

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

`Once.call_once(f)` runs one synchronous initializer. A caller that arrives during initialization waits for it to finish. A caller that sees a completed `Once` returns immediately. `state()` reports `OnceState.New`, `InProgress`, `Done` or `Poisoned`.

If the initializer panics, the caller receives the panic and a later `call_once` reports that the cell is poisoned. `call_once_force` can claim a poisoned cell and run a recovery initializer. `try_call_once` also accepts an initializer that returns `Result`. Returning `Err(e)` passes the error back to the caller and makes the cell available for another attempt.

`OnceLock<T>` stores the value produced by the winning initializer. `get()` returns `Maybe<&T>`. Use `get_or_init(f)` to borrow the stored value or initialize it first. The borrow must end before `take(&mut self)` moves the value out and makes the slot available again.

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

sem.available_permits() -> Int           // clamped non-negative
sem.max_permits() -> Int
sem.add_permits(n)                       // grows capacity AND availability
sem.forget_permit()                      // shrinks capacity permanently
```

`SemaphoreGuard` releases the held permits on drop.

### Missed-wakeup ordering rationale

`acquire()` / `acquire_many()` use `Release` ordering on the
`waiters.fetch_add` so the waiter-registration synchronises-with the
`Acquire` load in `release()` / `release_many()` / `add_permits()`. With
`Relaxed`, a concurrent releaser could read `waiters == 0` before the
waiter's increment becomes visible and skip the `futex_wake`. See
`core/sync/semaphore.vr:78-87`.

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

`wait_timeout` returns the reacquired guard and a timeout flag. A nonpositive duration requests immediate reacquisition. A poisoned mutex returns a `PoisonError` carrying the guard and the timeout flag.

The interpreter compares the sequence and registers the waiter under one queue lock. Waking an empty address returns zero. A broadcast reaches only threads registered at that address. A `ThreadBuilder.spawn` callback that calls `Mutex.lock` or `Condvar.notify_one` can be rejected because the compiler lacks synchronous property evidence for the imported method. Native blocking also depends on guard cleanup and the target's futex implementation. The native futex emitter generates Darwin operations without selecting the target OS. [Interpreter parking implementation](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/interpreter/dispatch_table/handlers/ffi_extended.rs) · [Native futex implementation](https://github.com/verum-lang/verum/blob/main/crates/verum_codegen/src/llvm/platform_ir.rs)

```verum
// `producer_consumer_pair<T>(initial: T) -> (Mutex<T>, Condvar)` takes
// whatever you want guarded. There is no bare `Queue` in the library —
// `Deque` is the double-ended one.
let (mu, cv) = producer_consumer_pair(Deque.new());
// Producer
{
    let mut q = mu.lock().unwrap_or_else(|p| p.into_inner());
    q.push_back(msg);
    cv.notify_one();
}
// Consumer
{
    let mut q = mu.lock().unwrap_or_else(|p| p.into_inner());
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

**Packed-state encoding** (see `core/sync/barrier.vr:262-298`):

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
```

`wait_for_zero_timeout` loops on the predicate under the mutex,
recomputing remaining_ns against an absolute monotonic deadline each
iteration. Spurious wakes must recheck the predicate rather than report
a timeout. See `core/sync/barrier.vr::CountDownLatch.wait_for_zero_timeout`.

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
```

### Tier-0 interpreter handle-table

The interpreter at `crates/verum_vbc/src/interpreter/waitgroup.rs`
provides a real, thread-safe handle-table for WaitGroup. Pre-fix the
intrinsics (`__waitgroup_new_raw`, `__waitgroup_add_raw`,
`__waitgroup_done_raw`, `__waitgroup_wait_raw`,
`__waitgroup_try_wait_raw`, `__waitgroup_destroy_raw`) were inert no-op
stubs that always returned 0/1 — every conformance test silently
passed against the wrong counter state (`try_wait` returning true even
on a non-drained group). The handle-table allocates fresh,
monotonically-increasing handles per `new()`, tracks a per-WG counter
under a `Mutex`, and clamps `done()` on a drained counter (instead of
underflowing).

### Single-field-record `"add"` intercept removed

`crates/verum_vbc/src/interpreter/dispatch_table/handlers/method_dispatch.rs:4059`
had a Duration-bias `"add"` intercept that fired for any `is_int()`
receiver and computed `v + other`. Combined with Verum's
single-field-record unboxing optimisation, this caused
`WaitGroup { handle: Int }.add(delta)` to silently drop the call to
the underlying `__waitgroup_add_raw` intrinsic and return a bare
`handle + delta` instead — corrupting every conformance test that
expected a counter increment. The intercept has been removed; Duration's
`Add.add` continues to dispatch through its Verum-side body + the
`time_duration_add` intrinsic. Same defect surface as
[Duration record-unboxing audit](https://github.com/verum-lang/verum/tree/main/core-tests/time/duration/audit.md#section-g).

---

## `Send` and `Sync`

Marker protocols imported from `core.base.protocols`. Auto-derived for
primitives, `Heap<T>`, `Shared<T>`, `List<T>`, `Map<K,V>`, `Set<T>`,
`Channel<T>`, `Mutex<T>`, `Maybe<T>`, `Result<T,E>`, `AtomicInt`,
`AtomicBool` under the appropriate `T: Send` / `T: Send + Sync`
constraints.

```verum
type Send is protocol {};      // values can be transferred across threads
type Sync is protocol {};      // &T can be shared across threads
```

### Auto-derivation table

| Type | `Send` when | `Sync` when |
|---|---|---|
| primitives (Int / Float / Bool / Byte / Char / Text) | always | always |
| `Heap<T>` | `T: Send` | `T: Send + Sync` |
| `Shared<T>` | `T: Send + Sync` | `T: Send + Sync` |
| `List<T>` / `Set<T>` | `T: Send` | `T: Send + Sync` |
| `Map<K, V>` | `K: Send, V: Send` | `K: Send + Sync, V: Send + Sync` |
| `Channel<T>` | `T: Send` | `T: Send` |
| `Mutex<T>` | `T: Send` | `T: Send` (the lock guarantees exclusion) |
| `Maybe<T>` / `Result<T, E>` | members all Send | members all Send + Sync |
| `AtomicInt` / `AtomicBool` | always | always |

### Opting out

```verum
type MyType<T>: !Sync = ...;             // in a generic bound
fn requires_not_sync<T: !Sync>(x: T) { ... }
```

---

## Prelude

```verum
public module prelude {
    public mount super.{Mutex, MutexGuard, RwLock, AtomicInt, AtomicBool, Send, Sync};
}
```

Add to your file with:

```verum
mount core.sync.*;              // no `prelude` submodule — `mod.vr`
                                // re-exports 35 names directly
```

---

## Cross-references

- **[base → Cell/RefCell](/docs/stdlib/base)** — non-thread-safe equivalents (mutation without locking).
- **[async](/docs/stdlib/async)** — the executor that backs async-aware locks.
- **[intrinsics](/docs/stdlib/intrinsics)** — `atomic_load_*`, `atomic_store_*`, `atomic_cas_*`, `atomic_fetch_*`, `fence`, `futex_wait`, `futex_wake`, `spinlock_*`.
- **[runtime](/docs/stdlib/runtime)** — global runtime context bootstrap (uses `Once`).
