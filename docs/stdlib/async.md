---
sidebar_position: 1
title: async
description: Futures, tasks, channels, streams, timers, nursery, select, parallel.
status: partial
status_detail: "Conformance coverage varies by API and backend. Some async programs compile and run natively, but this does not establish parity for every executor, deadline, cancellation or cleanup path. The LocalExecutor sequence this page prescribes panics as soon as it has a task to drive, and block_on fails too; spawn plus awaiting the handle works — see the LocalExecutor section."
---

# `core.async` — Asynchronous execution

**Backend checks:** interpreter HTTP checks cover
binary responses, header deadlines, cancellation before reading, and an
overall deadline across slowly arriving headers. The same complete HTTP
path lacks native AOT validation. Native checks cover eager
handler success, typed errors and caught panics; they do not establish
general cancellation or resource-cleanup correctness. See
[eager async evaluation](/docs/language/async-concurrency#async-functions)
and [guard lifetime](/docs/language/async-concurrency#mutex-rwlock).

Full async toolkit in **Ring 3 (`runtime`)**: `Future` protocol,
executors, channels, async streams, timers and intervals, structured
concurrency (`nursery`), racing (`select`), async I/O protocols,
panic boundaries, diagnostics, circuit breakers, retry policies, and
parallel helpers.

## Choosing an async primitive {#choosing-an-async-primitive}

Start with the high-level primitive that matches your coordination pattern; drop to `Poll<T>` and `Waker` below only when implementing custom futures or streams.

| Need | Use | Module |
|---|---|---|
| Single async operation | `async fn` + `.await` | Language built-in + `core.async.future` |
| Concurrent child tasks bounded to a scope | `nursery { ... }` / `NurseryErrorBehavior` | `core.async.nursery` |
| Detached background task | `spawn` + `JoinHandle<T>` | `core.async.task`, `core.async.spawn_with` |
| Point-to-point message passing (MPSC / bounded) | `channel` / `Sender` / `Receiver` | `core.async.channel` |
| One-to-many fan-out events | `BroadcastChannel` / `LagPolicy` | `core.async.broadcast` |
| Race multiple async branches | `select { ... }` / `Either<A, B>` | `core.async.select` |
| Async sequence of values | `Stream` / `AsyncIterator` | `core.async.stream`, `core.async.async_iterator` |
| Limit concurrent operations | `Semaphore` / `SemaphorePermit` | `core.async.semaphore` |
| Sleep, timeout, or periodic tick | `sleep`, `timeout`, `Interval`, `Backoff` | `core.async.timer`, `core.async.interval`, `core.async.backoff` |
| Isolate panics inside an explicit future | `panic_safe(future)` | `core.async.panic_fence` |

## Quick start {#quick-start}

Write `async fn` and `.await` directly, or compose typed `Poll<T>` state machines when implementing custom futures:

```verum
mount core.async.poll.Poll;

async fn compute(x: Int) -> Int {
    x * 2
}

async fn main() {
    let doubled = compute(21).await;
    assert_eq(doubled, 42);

    let ready: Poll<Int> = Poll.Ready(doubled);
    assert(ready.is_ready());
}
```

## Module status

Each `core.async.*` module carries an explicit conformance status
describing the measured coverage and backend scope of each API surface.
The status is the truth-table over the module's API surface as
exercised by `core-tests/async/<module>/` under both `verum test
--interp` (Tier 0 VBC interpreter) and `verum test --aot` (Tier 1 LLVM
AOT, `--test-threads 1`).

| Status | Meaning |
|---|---|
| **complete** | Everything **stable** requires, plus the coverage bar the conformance inventory sets for its top mark: algebraic laws pinned by property tests, cross-stdlib integration verified, and the module's audit findings landed or routed. Completion also requires end-to-end checks in both the interpreter and native AOT backend; **stable** alone does not imply this. |
| **stable** | The covered suite passes under the interpreter. Native coverage must be stated separately; this status does not establish backend parity. See the [shared status convention](./status-convention.md#status-keywords). |
| **partial** | Only a subset of the API has measured coverage. Consult the backend-specific limitations before using it; a passing or unignored test alone is not a production-safety guarantee. |
| **regression-only** | Module is gated by upstream stdlib or language-level defects. Public-API tests do not pass; only `@ignore`-marked regressions pin the known failure shapes. Avoid in production. |
| **undocumented** | Documentation in this reference is authoritative, but the module is not routed through the `core-tests/` conformance suite; consult the source declarations for runtime details. |
| **unverified** | The conformance suite has not been run against this module, so nothing on this row is a measurement. Distinct from **undocumented**: the module IS routed into `core-tests/`, but no result is recorded in the conformance inventory. |

| Module | Status | Conformance suite |
|---|---|---|
| `poll.vr`          | **partial** | [core-tests/async/poll](https://github.com/verum-lang/verum/tree/main/core-tests/async/poll) — unit, property, integration, and regression-as-guardrail suites cover the two-state algebra. |
| `waker.vr` | **partial** | [core-tests/async/waker](https://github.com/verum-lang/verum/tree/main/core-tests/async/waker) — `Waker.will_wake` compares the data address and the two wake callbacks. A clone compares equal to its source. Two independently constructed `noop_waker()` values can compare unequal in the interpreter. |
| `future.vr`        | **partial**  | [core-tests/async/future](https://github.com/verum-lang/verum/tree/main/core-tests/async/future) — construction, SelectResult variants and Maybe interop. Self-driving futures can return an owned value or a reference held for the caller. Generic join and select have additional ownership restrictions. |
| `backoff.vr`       | **partial**  | [core-tests/async/backoff](https://github.com/verum-lang/verum/tree/main/core-tests/async/backoff) — `BackoffStrategy` variants, match coverage, and `Backoff` jittered delay generators (`exponential_no_jitter`, `exponential_full_jitter`, `exponential_decorrelated`, `fibonacci_full_jitter`) backed by `random_u64` pass under `--interp`. |
| `task.vr`          | **partial**  | [core-tests/async/task](https://github.com/verum-lang/verum/tree/main/core-tests/async/task) — task identities and join-error algebra have focused coverage; complete scheduler execution remains limited by runtime integration. |
| `diagnostics.vr`   | **partial**  | [core-tests/async/diagnostics](https://github.com/verum-lang/verum/tree/main/core-tests/async/diagnostics) — `TaskLifecycleState` lifecycle variants, partition, terminal-state classification, and `List` histograms. Pure data-type module — no runtime dependency. |
| `cancellation.vr` | **partial** | [core-tests/async/cancellation](https://github.com/verum-lang/verum/tree/main/core-tests/async/cancellation) — a pending observer can replace its waker or deregister when dropped. Cancelling wakes registered observers and publishes the reason before invoking callbacks. |
| `channel.vr`       | **partial**  | [core-tests/async/channel](https://github.com/verum-lang/verum/tree/main/core-tests/async/channel) — `TrySendError` and `TryRecvError` variant algebra, payload recovery, and retry-signal classification. |
| `broadcast.vr`     | **partial**  | [core-tests/async/broadcast](https://github.com/verum-lang/verum/tree/main/core-tests/async/broadcast) — `BroadcastRecvError`, `TryRecvResult<T>`, `LagPolicy`, and `Maybe` interop. |
| `select.vr`        | **partial**  | [core-tests/async/select](https://github.com/verum-lang/verum/tree/main/core-tests/async/select) — `Either<A,B>`, `SelectError`, and race-outcome bookkeeping. |
| `nursery.vr`       | **partial**  | [core-tests/async/nursery](https://github.com/verum-lang/verum/tree/main/core-tests/async/nursery) — `NurseryErrorBehavior` policies and priority/severity ordering. |
| `spawn_config.vr`  | **partial**  | [core-tests/async/spawn_config](https://github.com/verum-lang/verum/tree/main/core-tests/async/spawn_config) — `RestartPolicy`, `IsolationLevel`, `Priority` ordering, and restart classification. |
| `spawn_with.vr`    | **partial**  | [core-tests/async/spawn_with](https://github.com/verum-lang/verum/tree/main/core-tests/async/spawn_with) — `CircuitState` breaker lifecycle (`Closed` → `Open` → `HalfOpen` → `Closed`) and attempt classification. |
| `executor.vr`      | **partial** (configuration surface) | [core-tests/async/executor](https://github.com/verum-lang/verum/tree/main/core-tests/async/executor) — the configuration surface passes under `--interp`: `RuntimeBuilder` construction, its setters and full builder chains, the `AsyncRuntimeConfig` presets (`default` / `cpu_bound` / `io_bound`) and setter surface, bulk containers of builders, and the algebraic laws the presets obey. Live `block_on(future)` round-trips lack native runtime parity. |
| `stream.vr`        | **partial**  | [core-tests/async/stream](https://github.com/verum-lang/verum/tree/main/core-tests/async/stream) — unit, property, integration, and regression suites pass under `--interp`, covering `size_hint` laws at the empty / once / repeat boundaries, poll-loop exhaustion stickiness, generator-driven termination through `stream_from_fn`, draining a `List` through a manual poll driver, and cloning generic elements. Coverage of chained adapters (`map` / `filter` / `take` over one another) remains partial behind constrained `implement` dispatch. |
| `generator.vr`     | **unverified** | [core-tests/async/generator](https://github.com/verum-lang/verum/tree/main/core-tests/async/generator) — runtime-bound; requires executor test-bed coverage |
| `timer.vr`         | **partial**  | [core-tests/async/timer](https://github.com/verum-lang/verum/tree/main/core-tests/async/timer) — the construction surface for `Sleep`, `SleepUntil` and `Delay`, the immediate-versus-first-tick partition of `TimerInterval`, debounce and throttle state-machine round-trips, refusal of a non-monotonic instant, reset-then-acquire across representative intervals, and `TimeoutError` equality. |
| `interval.vr`      | **stable**   | [core-tests/time/interval](https://github.com/verum-lang/verum/tree/main/core-tests/time/interval) · [core-tests/async/interval](https://github.com/verum-lang/verum/tree/main/core-tests/async/interval) — blocking `Interval.tick()` drift compensation, `AsyncInterval` constructors, `reset()`, and negative-period clamp; live `AsyncInterval` stream polling requires an active executor. |
| `io_protocols.vr`  | **partial**  | [core-tests/io/async_protocols](https://github.com/verum-lang/verum/tree/main/core-tests/io/async_protocols) — `AsyncRead`, `AsyncWrite`, `AsyncBufRead`, and owned `WriteFuture<W>` polling across pending, partial progress, `WriteZero`, and I/O errors. |
| `parallel.vr` | **partial** (interpreter) | The collection helpers process elements in order. The interpreter supports owned captures and rejects mutable stack captures in a visitor. [Collection tests](https://github.com/verum-lang/verum/tree/main/core-tests/async/parallel) |
| `panic_fence.vr` | **partial** (interpreter) | [core-tests/async/panic_fence](https://github.com/verum-lang/verum/tree/main/core-tests/async/panic_fence) — wrap an explicit future with `panic_safe(future)`. A pending poll can be retried. A ready poll returns `Result.Ok(value)`, and a panic during the inner poll returns `Result.Err(info)` with its message and optional location. Both outcomes complete the fence. Polling it again panics. The fence keeps its inner future until the fence is dropped, so a ready value can borrow it. |
| `semaphore.vr` | **partial** | [core-tests/async/semaphore](https://github.com/verum-lang/verum/tree/main/core-tests/async/semaphore) — queued acquisition, cancellation, permit return and closure. |
| `async_iterator.vr`| **complete** (protocol surface) | [core-tests/async/async_iterator](https://github.com/verum-lang/verum/tree/main/core-tests/async/async_iterator) — unit, property, integration, and regression suites pass under the interpreter. Covers mounting `AsyncIterator` and `IntoAsyncIterator`, protocol-bound generics (`A: AsyncIterator`, `B: IntoAsyncIterator + Clone`), `IntoAsyncIterator` self-conversion blanket, associated-type projection `B.IntoAsyncIter` at function boundaries, and `List<A: AsyncIterator>` round-trip signatures. A `Stream`→`AsyncIterator` blanket impl is not provided; each `Stream`-shaped type carries its own direct `AsyncIterator` impl in its owning module. |
| `intrinsics.vr`    | **partial**  | [Polling tests](https://github.com/verum-lang/verum/tree/main/core-tests/async/intrinsics) cover ready payloads, a pending future and caller-supplied wake notification. The spawn and sleep operations require a configured executor. |

### Backend coverage

A basic eager async program compiles to a native executable:

```verum
async fn work() -> Int { 21 }

async fn main() {
    let v = work().await;
    print(f"async={v + v}");
}
```

`verum build` produces a native binary whose recorded output is `async=42`.
This control establishes basic eager async execution, not full executor or
resource-cleanup correctness.

An acquired semaphore permit consumes one slot. Explicit release and scope
exit both return that slot once. Waiters acquire in queue order. If a notified
waiter is dropped before taking the permit, the next live waiter is woken.
Closing the semaphore wakes pending acquirers with `SemaphoreError.Closed`.

## `Poll<T>` — the two-state algebra

> **Status: partial.**
> Covered by unit, property, integration, and regression-as-guardrail suites
> under the interpreter (`--interp`) and AOT (`--aot --test-threads 1`).
> Covers the `Functor`-shape laws (identity, composition, `Pending` as
> absorbing element), the `Maybe`-isomorphism round-trip, and the `Eq` /
> `Clone` / `Default` protocols over a representative `Int` payload domain.
> Conformance suite:
> [core-tests/async/poll](https://github.com/verum-lang/verum/tree/main/core-tests/async/poll).

The foundational poll-state algebra. Every async surface in the stdlib
(`Future.poll`, `Stream.poll_next`, `AsyncIterator.poll_next`, cancellation
checks, …) returns `Poll<T>` as its hot-path completion signal.

```verum
public type Poll<T> is
    | Ready(T)      // computation completed with value
    | Pending;      // incomplete — the caller must re-poll
```

### Predicates

```verum
p.is_ready() -> Bool         // O(1), inlined
p.is_pending() -> Bool       // O(1), inlined; is_ready ⊕ is_pending = true ∀ p
```

### Functorial map

```verum
p.map<U, F: fn(T) -> U>(self, f: F) -> Poll<U>
```

`Pending` is the absorbing element: `Pending.map(f) == Pending` for any
`f`; the closure is never invoked. `Ready(t).map(f)` materialises
`Ready(f(t))`.

```verum
let p: Poll<Int>  = Poll.Ready(3);
let q: Poll<Int>  = p.map(|x| x * 2);              // Poll.Ready(6)
let r: Poll<Text> = p.map(|x| f"{x}");             // Poll.Ready("3")
```

### Extraction

```verum
p.unwrap(self)            -> T                  // panics if Pending
p.unwrap_or(self, default: T) -> T              // Pending → default
p.ready(self)             -> Maybe<T>           // Pending → None
```

`p.ready()` is the canonical bridge to `Maybe<T>`: `Ready(t) ↔ Some(t)`
and `Pending ↔ None`. The reverse direction is the `From<Maybe<T>>`
impl below; the two together form a structural isomorphism between
`Poll<T>` and `Maybe<T>` on the observable surface.

### Conversions

```verum
From<Maybe<T>> for Poll<T>           // Some(t) -> Ready(t), None -> Pending
```

> **Constructing `Poll.Ready`.** Only `From<Maybe<T>> for Poll<T>` is provided
> so conversion from `Maybe<U>` never overlaps a generic `From<T>` blanket
> implementation. Write `Poll.Ready(value)` directly to wrap a concrete value;
> it is explicit, unambiguous, and lowers directly to the variant constructor.

### `Poll<Result<T, E>>` — async-result composition

`map_ok` / `map_err` live on the `Poll<Result<T, E>>` shape so async
functions whose `Output` is `Result<T, E>` compose without
intermediate destructuring.

```verum
Poll.ready_ok(t: T)   -> Poll<Result<T, E>>     // shorthand for Ready(Ok(t))
Poll.ready_err(e: E)  -> Poll<Result<T, E>>     // shorthand for Ready(Err(e))

p.map_ok<U, F>(self, f: F) -> Poll<Result<U, E>>      // F: fn(T) -> U
p.map_err<U, F>(self, f: F) -> Poll<Result<T, U>>     // F: fn(E) -> U
```

`Pending` remains the absorbing element on both arms:
`Pending.map_ok(f) == Pending` and `Pending.map_err(f) == Pending`.
`Ready(Err(e)).map_ok(f) == Ready(Err(e))` (no re-wrapping); symmetric
for `map_err`.

```verum
let p: Poll<Result<Int, Text>> = Poll.ready_ok(10);
let mid: Poll<Result<Int, Text>> = p.map_ok(|x| x + 1);
let after: Poll<Result<Int, Text>> = mid.map_ok(|x| x * 2);  // Ready(Ok(22))
```

### Protocol implementations

```verum
implement<T: Eq>      Eq      for Poll<T>;     // structural on Ready/Pending
implement<T: Clone>   Clone   for Poll<T>;
implement<T>          Default for Poll<T>;     // = Pending
implement<T: Debug>   Debug   for Poll<T>;     // "Ready(<t>)" | "Pending"
```

### Algebraic laws

All pinned by `core-tests/async/poll/property_test.vr`:

| Law | Statement |
|---|---|
| **Functor identity** | `p.map(\|x\| x) == p` |
| **Functor composition** | `p.map(g).map(f) == p.map(\|x\| f(g(x)))` |
| **Pending absorbs map** | `Pending.map(f) == Pending` |
| **Maybe round-trip** | `Poll.from(p.ready()) == p` |
| **Result arm preservation** | `Ready(Err(e)).map_ok(f) == Ready(Err(e))`; symmetric for `map_err` |
| **Eq reflexive / symmetric / transitive** | standard equality laws on the two-variant carrier |
| **Default invariance** | `Poll.default() = Pending` for every payload type |

### Pattern matching

`Poll<T>` is exhaustive on two arms; nest with `Maybe` or `Result` for
the common composite patterns:

```verum
fn classify(p: Poll<Result<Int, Text>>) -> Text {
    match p {
        Poll.Ready(Ok(_))  => "ready-ok",
        Poll.Ready(Err(_)) => "ready-err",
        Poll.Pending       => "pending",
    }
}
```

---

## `Future` protocol

```verum
type Future is protocol {
    type Output;
    fn poll(&mut self, cx: &mut Context) -> Poll<Self.Output>;
};

type IntoFuture is protocol {
    type Output;
    type Future: Future<Output = Self.Output>;
    fn into_future(self) -> Self.Future;
};

type FutureExt is protocol extends Future {
    fn map<T, F: fn(Self.Output) -> T>(self, f: F) -> MapFuture<Self, F>;
    fn and_then<Fut2: Future, F: fn(Self.Output) -> Fut2>(self, f: F) -> AndThenFuture<Self, F, Fut2>;
    fn block(mut self) -> Self.Output;
};
```

`FutureExt.map` calls its callback once, when the input future yields `Ready`.
For example, suppose `reading` yields `Pending` twice, then `Ready(41)`.
If `adjust` adds `32` to an integer, `reading.map(adjust).await` returns `73`.

`FutureExt.block()` consumes the future and polls it with a no-op waker. After
`Pending` it yields the current thread and polls again. Use it for futures that
make progress on successive polls. Use the async runtime for futures that need
an I/O event, a timer, or a channel to wake them.

A future may return a reference supplied by its caller. For example, a future
holding `source: &Int` can return `Pending` while it updates a `Bool` field,
then return `Poll.Ready(self.source)`. The caller must keep the original
integer alive while using the result. A reference to the consumed future's
own field or to the temporary polling context cannot escape `block()`.

When a concrete future returns a reference supplied by its caller, `.await`
preserves the lifetime of that reference through `Pending` and `Ready`. If
`poll` returns `&self.value`, keep the future in a local binding. Use the
reference before polling or changing the future again.

In the interpreter, awaiting a temporary future drops it once when polling
returns `Ready` or throws. The caller receives the original thrown value.
Awaiting a named future keeps it alive until its owner drops it.

Awaiting a parameter of type `F: Future` calls its selected `poll` method.
A generic async function can forward the future and return `F.Output`.
For a result that borrows a caller's value, keep that value alive through the
last use of the result. In native code, dereferencing a reference captured by
a `select` arm can return its address.

A generic function can publish which future it awaits. For example,
`async fn finish<F: Future>(job: F) -> F.Output { job.await }` can be
imported and called with a future that returns a reference supplied by the
caller. The caller needs evidence that the selected `poll` returns that
reference. A result pointing into the consumed future or its temporary
polling context receives `E312`. A function that only returns a separate
fallback value can accept the same future without polling it.

An imported implementation whose archive supplies only the declaration of
`poll` can produce `E312` for a reference result, including one returned by
`Poll.Ready(self.source)`. The checker needs the origin of that reference.

### Factories

```verum
ready(value) -> ReadyFuture<T>             // immediately completes
pending<T>() -> PendingFuture<T>         // never completes
lazy(|| compute()) -> Lazy<F, T>           // deferred closure
```

### Combinators (also available on `FutureExt`)

```verum
join(fut1, fut2)               -> Join2<Fut1, Fut2>      // (O1, O2)
join3(fut1, fut2, fut3)        -> Join3                   // (O1, O2, O3)
join_all(futures).await        -> List<Output>
try_join_all(futures).await    -> Result<List<T>, E>      // for children returning Result<T, E>
try_join(fut1, fut2)           -> Result<(O1, O2), E>     // fail-fast on Err
select(fut1, fut2)             -> Select2                 // first to complete wins
select_either(fut1, fut2)      -> Either<A, B>
race(fut1, fut2)               -> T                       // winner; loser cancelled
select_all(futures).await      -> Result<SelectAllResult<T, F>, SelectError>
try_first(futures).await       -> Result<T, TryFirstError<E>>
timeout(duration, future)      -> Timeout<F>             // Output = Result<F.Output, TimeoutError>
timeout_ms(ms, future)         -> Timeout<F>
```

`core.async.select.select_all` polls the futures in input order until one is
ready. Its `value` and zero-based `index` identify the winner. The
`remaining` list transfers the other futures to the caller in their original
order. Empty input returns `SelectError.EmptyInput`.

`core.async.select.try_first` awaits each future in input order until one
succeeds. It returns that value and releases the unpolled futures. If every
future fails, it returns `TryFirstError.LastError` with the last error. Empty
input returns `TryFirstError.EmptyInput`.

`try_join_all(futures).await` polls the children in input order. When a child
returns an error, the call returns that error immediately and releases the other
children. On success, the values appear in input order even when later children
finish first. An empty input succeeds with an empty list.

`join(left, right).await` preserves the order of the two inputs. If each child
returns a reference supplied by the caller, the pair holds those two references.
Both references still point to the original integers. For example, dereferencing
the results for inputs that refer to `41` and `32` gives a sum of `73`.

A pending poll keeps both children alive. When both complete on the next poll,
`join` returns their outputs and releases each child once. With `select`, if the
left child is pending and the right child returns `73`, the result is
`SelectResult.Right(73)`. Both children have been released when this poll returns.

`core.async.future.select(left, right).await` polls the left child first.
If both are ready, it returns `SelectResult.Left` and drops the right child.
The winning child can return a reference to a caller-owned value. Each child
must keep references to its own fields and to the polling context within its
poll. If the checker cannot establish that lifetime, the call receives `E312`.

---

## Tasks

The task APIs are declared in
[`core.async.task`](https://github.com/verum-lang/verum/blob/main/core/async/task.vr).
Obtain a `TaskId` from `Task.id()`, `JoinHandle.id()`, or `TaskId.new()` (its
`public id: Int` field is readable directly or via `as_int()`), and compare or
hash identifiers via `PartialEq`, `Eq`, `Hash`, and `Debug`. `JoinError`
implements `PartialEq`, `Eq`, `Debug`, and `Display`; its cases are `Cancelled`
and `Panicked`.

| Operation | Result / behavior |
| --- | --- |
| `spawn(future)` | `JoinHandle<F.Output>` for the supplied future |
| `spawn_blocking(f)` | `JoinHandle<T>` for a blocking function returning `T` |
| `spawn_detached(future)` | Starts a task without a join handle |
| `yield_now()` | `YieldNow`, a cooperative scheduling future |
| `h.cancel()` | Requests cancellation of a `JoinHandle` |
| `h.detach()` | Detaches the handle so the task keeps running independently |
| `h.is_finished()` | `Bool` |
| `h.id()` | `TaskId` |
| `h.await` | `Result<T, JoinError>` through the handle's `Future` implementation |

A blocking callback can transfer an owned value to its worker. Pass a named
synchronous function, or pass a `move` closure directly to `spawn_blocking`.
The captured values and the result must implement `Send`. For example, if
`input` owns a `Send` record with `n` equal to `74`, then
`spawn_blocking(move || { input.n + 3 })` produces a handle that completes
with `Result.Ok(77)`. Capturing a reference to a caller's local variable
fails the transfer check.

Its `Future` implementation adds the join result: for a task whose `T` is
`Result<Value, WorkError>`, its `Output` is
`Result<Result<Value, WorkError>, JoinError>`. An application error and a
join error occupy different layers; `Cancelled` and `Panicked` have no
payload.

**Known limitation:** the `spawn` keyword also has a compiler task-handle
path that yields the task body's result directly. The library record's
methods and `Future.Output` must not be assumed for every keyword handle,
or obtained by adding an annotation. See
[task completion contracts](/docs/cookbook/async-basics#task-results-and-join-errors)
before storing handles in a collection or a generic wrapper.

### `JoinSet<T>` — dynamic task collection

Mount `JoinSet` explicitly from `core.async.task` (`core.async` root does not re-export it):

```verum
mount core.async.task.JoinSet;

let mut set: JoinSet<Int> = JoinSet.new();
set.spawn(task_a());
set.spawn(task_b());

// `JoinSet<T>` IS the future — `implement<T> Future for JoinSet<T>`
// with `Output = Result<T, JoinError>`. Awaiting it yields the FIRST
// task to finish and removes that task from the set, so the loop
// condition is emptiness. There is no `join_next`.
// Also exposes `len()`, `cancel_all()`, and `detach_all()`.
while !set.is_empty() {
    let res = set.await;
    match res {
        Result.Ok(value) => ...,
        Result.Err(JoinError.Cancelled) => ...,
        Result.Err(JoinError.Panicked)  => ...,   // no payload
    }
}
```

---

## Channels

### MPSC — `Sender<T>` / `Receiver<T>`

Each endpoint is affine. Moving a sender into a record transfers that sender to
the record. Call `tx.clone()` when two owners need to send. Dropping one sender
leaves its peers connected. After the last sender is dropped, the receiver
can drain queued messages, then `try_recv()` reports `TryRecvError.Disconnected`.
Dropping the receiver makes `try_send(value)` return the unsent value in
`TrySendError.Disconnected(value)`.

```verum
channel<T>() -> (Sender<T>, Receiver<T>)                // unbounded (`core.async`)
bounded<T>(capacity) -> (Sender<T>, Receiver<T>)        // (`core.async.channel`)
unbounded_channel<T>()                                  // alias in `core.async.channel`
bounded_channel<T>(cap)                                 // alias in `core.async.channel`

// Sync API
tx.send(value)  -> Result<(), SendError<T>>               // blocks (futex) if bounded full
tx.try_send(value) -> Result<(), TrySendError<T>>         // Full | Disconnected
tx.send_timeout(value, d) -> Result<(), SendError<T>>     // with deadline

// Async API — awaitable with waker-based backpressure
tx.send_async(value) -> SendFut<T>                        // Future<Result<(), SendError<T>>>
tx.send_cancellable(value, &token).await                  // Result<(), CancellableSendError<T>>
tx.closed() -> ChannelClosed<T>                           // Future<()>; completes on close

// Inspection
tx.is_closed() -> Bool                                    // == is_disconnected
tx.is_disconnected() -> Bool
tx.capacity() -> Maybe<Int>
tx.len() -> Int

// Receiver (also implements Future<Output = Maybe<T>> and AsyncIterator<Item = T>)
rx.recv() -> Maybe<T>                                     // sync blocking
rx.recv_fut() -> RecvFut<T>                               // explicit async Future
rx.recv_cancellable(&token).await                         // Result<Maybe<T>, CancellationError>
rx.recv_many(&mut buf, max) -> Int                        // batch-drain into buf in one lock
rx.recv_batch(max) -> List<T>                             // batch-drain returning List<T>
rx.try_recv() -> Result<T, TryRecvError>                  // Empty | Disconnected
rx.close() / rx.len() / rx.is_empty() / rx.is_closed()

// Receiver implements Stream<Item = T> — works with `for await msg in rx { ... }`
// and all StreamExt combinators (map, filter, take, etc.).
```

### Async backpressure

The sending endpoint can be cloned. The receiving endpoint has one owner
and can be moved. A bounded channel accepts `send_async(value)` immediately
when it has space. A ready send completes without cloning its waker. When the
queue is full, polling registers the sender's waker. If space opens or the
receiver closes during registration, the sender schedules another poll.
Removing a message wakes waiting senders to retry. Dropping a pending send
removes its registration.

Each call to `rx.recv_fut()` creates a future with its own wake registration.
Several receive futures can wait on the same endpoint. Dropping one cancels
its wait and leaves the other readers registered. Polling a pending receive
again replaces its waker. A buffered message is delivered once, and a closed,
drained channel returns `Maybe.None`. Both ready paths skip cloning the waker.

Closing the receiver wakes pending sends. The next poll returns
`Result.Err(SendError(value))` with the original unsent value. A reference
stored in the message keeps the lifetime of its referent. Messages already
in the queue remain available to the receiver. A synchronous
`send(value)` waits on the same capacity condition using an OS wait word.

### Cancellation integration

Both async variants accept a `&CancellationToken` parameter via
`*_cancellable` — on token fire the future resolves immediately
with `Err(CancellationError)` or `Err(CancellableSendError.Cancelled(..))`,
deregisters its waker, and returns control. Pattern:

```verum
select {
    msg = rx.recv_cancellable(&shutdown).await => match msg {
        Ok(Some(v)) => handle(v),
        Ok(None)    => return,   // channel closed
        Err(_)      => return,   // shutdown fired
    },
    _ = idle_timeout.await => return,
}
```

### One-shot — `oneshot<T>()`

```verum
mount core.async.channel.{oneshot, RecvError};

async fn one_reply() -> Result<Int, RecvError> {
    let (sender, receiver) = oneshot<Int>();
    let _ = sender.send(73);
    receiver.await
}
```

Each endpoint has one owner. `oneshot<T>()` synchronizes publication
(`OneshotSender.send`), sender drop closure (`Drop for OneshotSender<T>`),
receiver polling (`Future for OneshotReceiver<T>`), and receiver drop
(`Drop for OneshotReceiver<T>`) under a single state lock, so concurrent
callers cannot observe a spurious `RecvError` while a sender is publishing
and a sent value is consumed at most once. Dropping an unsent sender wakes a
waiting receiver with `Err(RecvError)`. If the receiver has already been
dropped, `send(value)` returns the unsent value in `Err(value)`. Dropping
`OneshotReceiver` immediately releases both any pending waker and any
unconsumed sent value, and all waker callbacks and payload or waker drops
execute outside the mutex guard.

### Broadcast (MPMC) — `broadcast_channel`

```verum
broadcast_channel<T>(capacity) -> (BroadcastSender<T>, BroadcastReceiver<T>)
broadcast_channel_with<T>(capacity, policy) -> (BroadcastSender<T>, BroadcastReceiver<T>)

// Sender
tx.send(value) -> Result<Int, BroadcastSendError<T>>      // returns listener count
tx.clone() -> BroadcastSender<T>                           // multi-producer
tx.subscribe() -> BroadcastReceiver<T>                     // new receiver starting now
tx.receiver_count() -> Int
tx.sender_count() -> Int
tx.is_closed() -> Bool
tx.close()

// Receiver — implements Future AND Stream
rx.recv() -> BroadcastRecv<T>                              // awaitable future
rx.recv_cancellable(&token) -> Result<Result<T, BroadcastRecvError>, CancellationError>
rx.try_recv() -> TryRecvResult<T>                          // Value/Empty/Closed/Lagged
rx.len() -> Int
rx.is_empty() -> Bool
```

### Lag policies — `LagPolicy`

A receiver applies its lag policy when it next polls or calls `try_recv()` after the ring has overwritten an unread message.

| Variant | Semantics |
|---|---|
| `LagTolerant` (default) | Return `BroadcastRecvError.Lagged(n)`; advance to oldest available message. |
| `DropOldest` | Advance silently; never return `Lagged`. Senders never block. |
| `DropSlowReceiver` | Close that subscription and decrement the active receiver count once. Further receives return `Closed`. |

Each endpoint is affine. Assigning it to a new binding transfers the handle.
Call `tx.clone()` for a second producer and `tx.subscribe()` for a receiver
with its own cursor. A new receiver starts at the current publication position.

Each receive takes a typed copy of the published value. `Text` readers own
their text, and copies of `Shared<T>` retain the same allocation. To fan out
access to an affine object, publish a `Shared<T>` handle to it. Reading an
unwrapped affine value from a broadcast channel fails the ownership check.

`BroadcastReceiver<T>` implements both `Future<Output = Result<T, BroadcastRecvError>>`
(direct `.await`) and `Stream<Item = Result<T, BroadcastRecvError>>` (for-await loops
and combinators). Dropping the last sender closes the channel and wakes pending
receivers. Each receiver can drain its remaining values before it observes
`Closed`. Wakers run after the channel releases its publication and registration
locks.

---

## Streams {#stream}

```verum
type Stream is protocol {
    type Item;
    fn poll_next(&mut self, cx: &mut Context) -> Poll<Maybe<Self.Item>>;
}
type IntoStream is protocol { ... };
type StreamExt is protocol extends Stream { ... };
```

`StreamNext.new(&mut stream)` creates a future for the next item. After a pending poll, dropping the future releases its borrow of the stream. A new future can resume polling the same stream.

### Factories

```verum
iter(iterator) -> StreamIter<I>              // requires I: Iterator
once(item) -> StreamOnce<T>
once_future(fut) -> OnceFuture<Fut>
empty<T>() -> StreamEmpty<T>
repeat(item) -> StreamRepeat<T>              // infinite (T: Clone)
stream_repeat_n(item, n) -> StreamRepeatN<T>
from_fn(|| produce_next()) -> StreamFromFn<F>
poll_fn(|cx| ...) -> StreamPollFn<F>
stream_unfold(initial, step) -> StreamUnfold<St, F, Fut>
interval(period_ms: Int) -> StreamInterval   // lightweight stream placeholder; for timed intervals use core.async.interval.interval(Duration)
```

`once_future(fut)` keeps polling the same future after `Pending`. It yields one item upon completion. Later polls return the end of the stream. The supplied future stays alive until the stream is dropped.

`stream_repeat_n(item, n)` calls `clone()` for the first `n - 1` items and moves the stored value out on the final poll. A nonpositive count gives an empty stream with an exact size hint of zero.

`stream_unfold(initial, step)` calls `step` with the current state and polls the
future it returns. `Maybe.Some((item, next_state))` yields the item and saves
the next state. Each cursor retains its own step across `Pending`.
Dropping a cursor also drops its pending step. Once a step returns `Maybe.None`,
later polls report exhaustion without calling the factory again.

### Adapters (return new streams)

`first.chain(second)` accepts two stream types with the same item type. When the
first stream returns `Pending`, the second stream stays idle. Dropping the adapter
at that point releases both cursors. Once the first stream reports exhaustion,
the adapter drops it and polls the second in the same call.

A peekable stream keeps a ready item until `poll_next` transfers it to the caller.
Repeated calls to `peek` borrow the same item. Dropping the cursor releases a
buffered item. The cursor also caches end-of-stream. After `Pending`, the next
peek polls the source again.

`then(make)` polls one mapped future at a time. If that future returns `Pending`,
the next poll resumes it before requesting another source item. Dropping the adapter releases its pending future.

A pending source leaves the skip count unchanged. On the input `3`, `5`, `7`, `9`,
`skip(2)` yields `7` and `9`. A `skip_while` predicate that tests whether an item
is below `6` examines `3`, `5`, and `7`. It yields `7` and `9` and finishes after
three predicate calls.

`intersperse(separator)` yields a clone of the separator between adjacent
items. For a source that yields `2`, pauses, then yields `3` and `5`, using
`0` as the separator produces `2, 0, 3, 0, 5`. After yielding a separator,
the adapter holds the next item until the caller polls again or drops the cursor.

`fuse()` drops its source at the first end-of-stream. Later polls return
`Poll.Ready(Maybe.None)` immediately. Dropping the cursor while its source
is pending also releases the source.

`filter`, `take_while`, `find`, `any`, and `all` pass each available item to the predicate by shared reference. A pending source leaves the predicate untouched. On a stream of `41`, `6`, and `8`, an even-number predicate makes `filter` yield `6` and `8` in order. With the same input, `find` returns `6` after examining two items. `take_while` stops at `41`, and subsequent polls leave the predicate untouched.

```verum
s.map(|x| f(x))            s.filter(|x| pred(x))     s.filter_map(|x| ...)
s.take(n)                  s.skip(n)
s.take_while(|x| pred)     s.skip_while(|x| pred)
s.chain(other)             s.zip(other)              s.enumerate()
s.peekable()               s.flatten()               s.fuse()
s.throttle(count, per: Duration)   s.debounce(duration)   s.chunks(n)
```

`flatten()` calls `into_stream()` once for each outer item. It keeps the inner cursor across `Pending` and polls it to completion before advancing the outer stream. Dropping the adapter also drops its active inner cursor. `flat_map(f)` applies `f` to each outer item, converts its result into a stream, and keeps that cursor across `Pending`.

`inspect` observes each ready item and then yields it unchanged. With inputs `2`, `3`, and `5`, a `scan` callback that starts at `10`, adds each item, and returns `Maybe.Some(total)` yields `12`, `15`, and `20`. A pending source poll leaves both callbacks idle.

`buffered(capacity)` reads ahead by up to `capacity` items and yields them in
source order. The capacity must be positive. If the source returns `Pending`,
the adapter can still yield a buffered item. It drains the buffer before
reporting the end of the stream.

`StreamExt` has no `buffer_unordered` or `timeout_each` method. For a per-item
deadline, wrap each future in a timeout.

### Consumers (terminal)

```verum
s.next(&mut self) -> StreamNext<Self>           // Future<Output = Maybe<Self.Item>>
s.for_each(|x| side_effect(x))
s.fold(init, |acc, x| ...) -> StreamFold<Self, B, F>
s.reduce(|a, b| ...) -> StreamReduce<Self, F>
s.collect<C>() -> StreamCollect<Self, C>
s.find(|x| pred) -> StreamFind<Self, P>
s.find_map(|x| ...) -> StreamFindMap<Self, F, B>
s.any(|x| pred) / s.all(|x| pred)
s.count() / s.first() / s.last() / s.nth(n)
s.min() / s.max() / s.sum() / s.product()
```

`StreamExt.next(&mut self)` returns a `StreamNext<Self>` future whose `Output`
is `Maybe<Self.Item>` (there is no `try_next` method on `StreamExt`; for
fallible streams, match the `Result<T, E>` returned inside `Maybe.Some`).

`for_each_concurrent(limit, f)` returns a future that calls `f` for each item
and polls the resulting futures. Each must return `()`. Use `Maybe.Some(n)`
with a positive `n` to bound the number of unfinished futures. `Maybe.None`
leaves that number unbounded.

If the source returns `Pending`, the consumer stays pending even when no
child futures are running. It completes once the source has ended and all
children have finished. With some callbacks, the compiler can reject repeated
calls to `StreamForEachConcurrent.poll` with `E312`. The polling logic is in
`core/async/stream.vr`.

### Example

```verum
mount core.async.interval.interval;
mount core.async.stream.StreamExt;

async fn monitor(sensor: &Sensor) using [Logger] {
    let mut s = interval(1.secs())
        .map(|_| sensor.read())
        .filter(|r| r.is_ok())
        .map(|r| r.unwrap())
        .filter(|v| v.delta() > 0.01)
        .throttle(1, 5.secs());

    while let Maybe.Some(reading) = s.next().await {
        Logger.info(f"reading: {reading}");
    }
}
```

---

## Generators

The constructors in `core.async.generator` produce items on demand. All
synchronous generator types (`Generator<T>`, `FnGenerator<T, F>`,
`UnfoldGenerator<T, St, F>`, `RangeGenerator`, `RepeatGenerator<T>`, and
`SuccessorGenerator<T, F>`) implement both `Iterator` and `IntoIterator`, so
they can be driven directly in `for` loops. A synchronous callback passed to
`Generator.from_fn` or `generator_from_fn` yields each `Maybe.Some(item)`. The
first `Maybe.None` releases the callback and its captures.
`AsyncGenerator.from_fn` accepts a poll callback with the signature
`fn(&mut Context) -> Poll<Maybe<T>>`. It receives the caller's context on each
poll. `Pending` keeps the callback live, and `Ready(None)` ends the stream.
`close()` releases an active callback early. Subsequent polls report exhaustion.

| Constructor | Sequence |
| --- | --- |
| `generator_range(start, end)` | Integers from `start` up to the exclusive `end`. An empty or descending range yields no items. |
| `generator_repeat(value)` | Clones of the seed until `close()` releases it. |
| `generator_successors(first, step)` | The seed, then the successive results of `step`. The item implements `Copy` and the callback takes it by value. |
| `generator_unfold(initial, step)` | Each call takes ownership of the state and returns `(item, next_state)`. This accepts affine state. |

```verum
mount core.async.generator.generator_successors;

fn double(n: Int) -> Int { n * 2 }

fn first_four_powers() -> Int {
    let mut total = 0;
    for n in generator_successors(1, double) {
        total = total + n;
        if n == 8 { break; }
    }
    total
}
```

`first_four_powers()` returns 15. A `for` loop can drive a callback-bearing
iterator through multiple items. Two separate `next()` expressions on the same
callback-bearing local can be rejected during lifetime checking, even for
a named function with no captures.

With a range generator, chaining `filter` and `map` can fail during method
lookup. Collecting a `take` adapter into a list can fail in the interpreter
when it resolves `FromIterator`.

### Generator function syntax

Generator functions declared with `fn*` use a suspended language frame. The
bytecode interpreter can reject the first resume of a function such as
`fn* numbers(seed: Int) -> Int { yield seed; }` with
`incompatible owned parameter calling conventions`. The callback constructors
above run through ordinary iterator and stream methods. [Generator syntax and
examples](/docs/cookbook/generators).

```verum
fn* fibonacci() -> Int {
    let (mut a, mut b) = (0, 1);
    loop {
        yield a;
        (a, b) = (b, a + b);
    }
}

for n in fibonacci().take(10) {
    print(f"{n}");
}
```

- `fn* name(...) -> T` — synchronous generator; returns `Iterator<Item=T>`.
- `async fn* name(...) -> T` — async generator; returns `AsyncIterator<Item=T>` (a `Stream<T>`).

Inside a generator:

```verum
yield value;                // emit
// `return` (no value) ends the generator
```

Async generators support `.await`:

```verum
// `Http.get_streaming` and `body.next_chunk()` do not exist —
// `Response` holds its body as a `List<Byte>` field and a response is
// fully received by the time you hold it. The `.await` a generator can
// use is the request itself.
async fn* stream_events(url: &Text) -> Event using [Http] {
    let resp = Http.get(url).await?;
    for e in parse_events(resp.body_bytes()) {
        yield e;
    }
}

for await event in stream_events("wss://…") {
    handle(event);
}
```

---

## Nursery — structured concurrency

```verum
public type NurseryOptions is {
    timeout:   Maybe<Duration>,
    max_tasks: Maybe<Int>,
    on_error:  NurseryErrorBehavior,         // field name matches the surface syntax
};

public type NurseryErrorBehavior is CancelAll | WaitAll | FailFast;

public type NurseryError is
    | Single(Heap<Error>)                    // single-task failure
    | Multiple(List<Heap<Error>>)            // WaitAll collected multiple failures
    | Timeout { pending_count: Int, completed_count: Int }
    | Closed
    | Cancelled
    | Panic(Text)
    | TaskLimitExceeded { limit: Int, attempted: Int };

// Builder
implement NurseryOptions {
    public fn new() -> Self;
    public fn default() -> Self;                                   // alias for new
    public fn with_timeout(self, timeout: Duration) -> Self;
    public fn with_timeout_ms(self, ms: Int) -> Self;
    public fn with_max_tasks(self, max: Int) -> Self;
    public fn with_error_behavior(self, behavior: NurseryErrorBehavior) -> Self;
}

// Scoped standard-library functions:
public async fn with_nursery<T, F: fn(Shared<Nursery>) -> T>(
    options: NurseryOptions,
    f: F,
) -> Result<T, NurseryError>;

public async fn with_nursery_timeout<T, F: fn(Shared<Nursery>) -> T>(
    duration: Duration,
    f: F,
) -> Result<T, NurseryError>;
```

`with_nursery` passes the callback a `Shared<Nursery>`. Call
`scope.get().try_spawn(future)` to submit a child to the active runtime.
The future and its output must satisfy `Send`. A successful call returns a
`TaskHandle<T>` for awaiting the result or requesting cancellation with
`abort()`. Dropping that handle leaves the nursery responsible for the child.

```verum
mount core.async.nursery.{Nursery, NurseryOptions, NurseryError, with_nursery};

async fn closed_scope() -> Result<Shared<Nursery>, NurseryError> {
    with_nursery(NurseryOptions.new(), |scope| scope).await
}
```

All copies of the handle observe the same admission state. After normal
scope completion, `try_spawn` returns `NurseryError.Closed`. Cancellation
returns `NurseryError.Cancelled`. Reaching a configured concurrency limit
returns `NurseryError.TaskLimitExceeded { limit, attempted }`. The `spawn`
convenience method panics on these failures.

### A deadline on a lexical nursery

In the interpreter, this function returns 504. The sleeping task is interrupted at its next suspension point, and the nursery waits for it before returning. The budget uses integer milliseconds. A blocking operation can extend the wait.

```verum
mount core.async.nursery.NurseryError;
mount core.async.timer.sleep_ms;

async fn read_part() { sleep_ms(650).await; }

public async fn probe_batch_status() -> Int {
    nursery(timeout: 140) {
        spawn read_part();
        200
    } recover |fault| {
        match fault {
            NurseryError.Timeout { .. } => 504,
            _ => 500,
        }
    }
}
```

### Guarantees

- The scoped functions wait until every admitted producer finishes, fails or
  acknowledges cancellation. Dropping a directly owned `Nursery` requests
  cancellation for its remaining children.
- `spawned_count()` counts admissions. `pending_count()` and
  `completed_count()` reflect producer retirement independently of result
  consumption.
- `CancelAll` requests sibling cancellation on the first observed failure.
  `WaitAll` collects all failures. `FailFast` preserves the first observed
  failure, then cancels and drains the remaining children before returning.
- A timeout records the pending and completed counts and starts cancellation.
  The scoped functions then wait for the remaining producers to retire.
- Spawned tasks inherit the context stack.

---

## Cancellation

Cooperative cancellation is implemented by `core.async.cancellation`.
A cancelled task continues running until it hits a *cancel point* — an
`.await` on a cancellation-aware future, an explicit `throw_if_cancelled`
check, or a `CancelScope` exit.

### Core types

```verum
// Source for a cancellation flag.
CancellationTokenSource.new()
CancellationTokenSource.linked_to(&parent)            // static constructor; child source propagating from parent
  .token()     -> CancellationToken                  // observer handle (clone-cheap)
  .cancel()                                          // with default CancelReason.Cancelled
  .cancel_with(reason)
  .is_cancelled() -> Bool
  .reason() -> Maybe<CancelReason>

// Handle for observing or cancelling the shared flag.
token: CancellationToken
  .is_cancelled() -> Bool
  .reason() -> Maybe<CancelReason>
  .throw_if_cancelled() -> Result<(), CancellationError>
  .cancelled() -> CancelledFuture                    // Future<Output = CancelReason>
  .register(fn()) -> Registration                    // sync callback; RAII-deregister
  .child_source() -> CancellationTokenSource          // propagation tree
  .combine(&[t1, t2, ...]) -> CancellationToken       // any-of aggregation (static fn)
  .with_timeout(Duration) -> CancellationToken        // auto-cancel (static fn)
  .with_deadline(Instant) -> CancellationToken
  .never() -> CancellationToken                       // sentinel; never fires
```

`CancellationTokenSource.token()` returns an owned observer. You can return it together with its source or keep it after the source goes out of scope. The token returned by `core.net.shutdown.GracefulShutdown.token()` (in [`core.net`](/docs/stdlib/net), not `core.async.cancellation`) also shares the flag without borrowing the controller.

### Shared state — `CancellationFlag`

`CancellationFlag` is the public atomic state record shared via
`Shared<CancellationFlag>` across every `CancellationToken`,
`CancellationTokenSource`, and `CancelScope` in a cancellation group:

| Method | Signature | Behaviour |
|---|---|---|
| `CancellationFlag.new` | `fn new() -> CancellationFlag` | Creates an active (uncancelled) flag with empty waiter, callback, and weak-child registries. |
| `is_cancelled` | `fn is_cancelled(&self) -> Bool` | Lock-free `Acquire` check against the cancellation state word. |
| `reason` | `fn reason(&self) -> Maybe<CancelReason>` | Returns a clone of the winning cancellation reason, or `Maybe.None` while active. |
| `cancel_with` | `fn cancel_with(&self, r: CancelReason) -> Bool` | Transitions once from active to cancelled, drains waiters, sync callbacks, and weak child flags outside their locks, and returns `true` only for the winning caller. |

`CancellationToken` implements `Clone`. The original and its copies share one cancellation flag, including when a token is copied inside `Maybe<CancellationToken>`. Calling `cancel()` on any of these handles makes `is_cancelled()` true for all of them. A separate `CancellationToken.new()` has its own flag.

### Structured reasons

```verum
type CancelReason is
    | Cancelled
    | Timeout { deadline: Instant }
    | ParentCancelled
    | Aborted(Text);
```

`CancelReason` implements `Clone`, `Display`, `Debug`, `PartialEq`, and `Eq`,
and exposes `message(&self) -> Maybe<&Text>` and `is_timeout(&self) -> Bool`.
Children of a cancelled parent see `ParentCancelled` — not the parent's
own reason. This makes structured traceability explicit.

### Awaitable integration

`token.cancelled()` returns a `CancelledFuture` that completes with the
token's `CancelReason`. Compose with `select`:

```verum
select {
    r   = work().await            => Result.Ok(r),
    res = token.cancelled().await => Result.Err(res),
}
```

Repeated pending polls with an equivalent waker keep one registration. When the data address or a wake callback changes, the next poll replaces the previous waker. Cancelling the token wakes the current waker once. Dropping the pending future removes its registration.

### Sync callback bridge — `Registration`

```verum
let reg = token.register(|| close_file_handle(fd));
// ... do work ...
// Drop of `reg` deregisters BEFORE cancel fires. If cancel already
// happened, the callback fired synchronously inside `register()`.
```

### Scoped cancellation — `CancelScope`

```verum
let scope = CancelScope.new();
let token = scope.token();
spawn worker(token.clone());
// ... work ...
// Dropping `scope` cancels `token` (unless `scope.dismiss()` was called).
```

Scope variants:

```verum
CancelScope.new()                              // auto-cancel on drop
CancelScope.linked_to(&parent_token)           // child-source pattern
CancelScope.with_timeout(Duration)             // auto-cancel + timeout
scope.dismiss()                                // opt-out of drop-cancel
scope.cancel()                                 // explicit
```

### Propagation rules (normative)

1. **Parent → child**: `source.cancel()` propagates to every token linked
   via `child_source()` / `linked_to()`. Children fire with
   `CancelReason.ParentCancelled`.
2. **Combine**: tokens from `CancellationToken.combine(&inputs)` fire when
   any input fires.
3. **Idempotent**: subsequent calls to `cancel_with()` after a cancel are
   no-ops; the first call's reason wins.
4. **Registered callbacks and wakers** are drained under lock, then
   invoked without the lock held (no re-entrancy).
5. **Dropped registrations / futures** deregister automatically.

## Async signal subscription — `core.signal`

On Linux and macOS, `ctrl_c()`, `terminate()`, and `hup()` wait for SIGINT, SIGTERM, and SIGHUP, respectively. All three return `Result<(), SignalStreamError>`. Services that handle several shutdown signals can use the returned signal to decide whether to reload or exit.

```verum
mount core.signal.{shutdown_signals, SignalStreamError};
mount core.sys.signal.Signal;

async fn next_shutdown_signal() -> Result<Signal, SignalStreamError> {
    shutdown_signals().await
}
```

For repeated notifications, `signal_stream(&signals)?` creates an `AsyncIterator` of `Result<Signal, SignalStreamError>`. Each subscriber can observe a delivery independently, and arrivals of the same signal can coalesce. See the [signal subscription reference](./signal.md).

## Timers

Monotonic async timers live in `core.async.timer`, and periodic interval
types live in `core.async.interval` (as well as `TimerInterval` in
`core.async.timer`).

### Sleep, delay, and timeout (`core.async.timer`)

Note that **`delay` and `timeout` take `duration` FIRST and `future` SECOND**:

```verum
sleep(duration: Duration) -> Sleep                     // Future<Output = ()>
sleep_ms(ms: Int) -> Sleep
sleep_secs(secs: Int) -> Sleep
sleep_until(deadline: Instant) -> SleepUntil           // Future<Output = ()>
poll_deadline(deadline: Instant, waker: &Waker) -> Poll<()>

delay<F: Future>(duration: Duration, future: F) -> Delay<F>             // Output = F.Output
timeout<F: Future>(duration: Duration, future: F) -> Timeout<F>         // Output = Result<F.Output, TimeoutError>
timeout_ms<F: Future>(ms: Int, future: F) -> Timeout<F>
```

```verum
mount core.async.timer.{timeout, TimeoutError};
mount core.time.Duration;

async fn fetch_bounded() -> Result<Text, TimeoutError> {
    timeout(Duration.from_secs(5), fetch_data()).await
}
```

### `Debounce` and `Throttle` state structs (`core.async.timer`)

`Debounce` and `Throttle` are stateful rate-control structs (not free
functions wrapping a single future):

| Type | Constructors & methods | Semantics |
|---|---|---|
| `Debounce` | `Debounce.new(delay: Duration)`, `trigger(&mut self)`, `is_settled(&self) -> Bool`, `async fn settled(&self)`, `reset(&mut self)` | Each `trigger()` pushes the deadline out by `delay`; `settled().await` completes once `delay` elapses without a newer trigger. |
| `Throttle` | `Throttle.new(interval: Duration)`, `try_acquire(&mut self) -> Bool`, `async fn acquire(&mut self)`, `reset(&mut self)` | Allows at most one operation per `interval`; the first call succeeds immediately, subsequent calls wait until `last_allowed + interval`. |

```verum
mount core.async.timer.{Debounce, Throttle};

async fn debounced_search() {
    let mut debouncer = Debounce.new(250.millis());
    debouncer.trigger();
    debouncer.settled().await;
}

async fn rate_limited_poll() {
    let mut limiter = Throttle.new(100.millis());
    limiter.acquire().await;   // runs immediately on first call
    limiter.acquire().await;   // waits until 100 ms after previous call
}
```

### Interval types comparison

Four interval types exist across `core.async` for distinct execution models —
pick the one matching whether you want a blocking loop, an async `.tick().await`,
or a composable `Stream`:

| Type / Factory | Module | API shape | Behaviour |
|---|---|---|---|
| `Interval` | `core.async.interval` | Blocking `tick(&mut self) -> Int` | Sleeps the **calling thread** via `Time.sleep`; returns elapsed period count (`1` normally, `> 1` if ticks were missed) and catches up without drift. |
| `AsyncInterval` (`interval(period: Duration)`, `interval_ms(ms: Int)`) | `core.async.interval` | `Stream<Item = ()>` | Non-blocking stream yielding `()` every `period` (negative periods clamped to `0`); composes with `StreamExt` combinators. |
| `TimerInterval` | `core.async.timer` | Async `tick(&mut self).await -> Instant` | Async method returning the scheduled monotonic `Instant` of each tick using `sleep_until`. Constructors: `TimerInterval.new(period)` and `TimerInterval.immediate(period)`. |
| `StreamInterval` (`interval(period_ms: Int)`) | `core.async.stream` | `Stream<Item = ()>` | Lightweight integer-millisecond stream placeholder whose `poll_next` currently returns `Poll.Ready(Maybe.Some(()))` immediately; prefer `core.async.interval.interval(Duration)` or `TimerInterval` for real timed pacing. |

### Periodic intervals (`core.async.interval`)

```verum
mount core.async.interval.{Interval, AsyncInterval, interval, interval_ms};
mount core.async.timer.TimerInterval;

// 1. Blocking thread ticker (returns elapsed tick count)
fn blocking_heartbeat() {
    let mut ticker = Interval.new(500.millis());
    let elapsed_ticks = ticker.tick();
    if elapsed_ticks > 1 {
        print(f"missed {elapsed_ticks - 1} tick(s)");
    }
}

// 2. Async method ticker (returns scheduled Instant)
async fn async_heartbeat() {
    let mut ticker = TimerInterval.new(500.millis());
    loop {
        let _tick_at = ticker.tick().await;
        update_ui();
    }
}

// 3. Stream-based ticker (composes with StreamExt)
async fn five_ticks() {
    interval(100.millis())
        .take(5)
        .for_each(|_| { print("tick"); })
        .await;
}
```

| Type | Constructors & methods |
|---|---|
| `Interval` | `Interval.new(period: Duration)`, `Interval.immediate(period: Duration)`, `tick(&mut self) -> Int`, `period(&self) -> Duration`, `reset(&mut self)` |
| `AsyncInterval` | `AsyncInterval.new(period: Duration)`, `interval(period: Duration) -> AsyncInterval`, `interval_ms(ms: Int) -> AsyncInterval`, `period(&self) -> Duration`, `reset(&mut self)`, `Stream<Item = ()>` |

---

## Runtime and executor

```verum
type AsyncRuntimeConfig is { ... };
type AsyncRuntime is { ... };              // `core.async.executor`
type LocalExecutor is { ... };
type ExecutorTimeoutError is ();           // `core.async.executor` (`core.async.select` also aliases `SelectTimeoutError` as `TimeoutError`)
// ExecutionEnv lives in `core.runtime.env` (`core.runtime`), not `core.async.executor`.

RuntimeBuilder.new() -> RuntimeBuilder
builder.stack_size(bytes).max_tasks(n)
       .enable_work_stealing().enable_io().enable_time()
       .build() -> AsyncRuntime

rt.block_on(future) -> Output              // rt: AsyncRuntime
rt.spawn(future) -> JoinHandle<T>
rt.shutdown()                              // no deadline variant exists
```

Within a running `AsyncRuntime`, `.await` on a `Future` gives it a waker. While that future is pending, the runtime services queued tasks and due timers. A task can await a sibling's `JoinHandle` immediately after spawning it. Outside a registered runtime, awaiting a standalone future continues to poll it after cooperative yields.

### Global helpers

```verum
block_on(future) -> Output                 // standalone polling loop with noop_context(); does not enter AsyncRuntime
spawn(future) -> JoinHandle<T>
current_runtime() -> Maybe<&AsyncRuntime>
```

### `LocalExecutor`

Single-threaded executor for `!Send` futures:

```verum
let mut exec = LocalExecutor.new();
exec.spawn_local(future);
exec.spawn_local(main_future);
// `run_until_complete(&mut self) -> Int` takes NO future and returns the
// number of tasks it drove. Spawn everything first, then drive.
// There is no `run_until`.
let completed = exec.run_until_complete();
```

:::warning

**Known limitation:** the sequence above panics as
soon as there is a task to drive.

```text
Panic: GetFieldNamed: receiver is not a heap object (kind=nil)
```

Each call is fine alone — `new()`, a lone `spawn_local`, and
`run_until_complete` on an empty executor all return. The panic needs a
spawned task that actually gets driven, so a probe that stopped short of
that would report the API healthy. `block_on` fails too, differently:
`method 'poll' not found on receiver of runtime kind Int`.

**Driving a future with `spawn` and `.await`:**

```verum
mount core.async.{spawn};

async fn work(n: Int) -> Int { return n * 2; }

fn main() {
    let handle = spawn(async {
        let v = work(3).await;
        print(f"spawned={v}");
    });
    handle.await;
    print("joined");
}
```

```text
spawned=6
joined
```

`spawn` returns a handle and awaiting the handle drives the task to
completion — awaiting works from a synchronous `fn main`. That is the
supported entry point for driving async tasks.

:::

---

## Spawn configuration

`core.async.spawn_config.spawn_with_config` submits a future to the active runtime and returns a `JoinHandle` for its output. Both the future and its output must implement `Send`. Scheduling uses the active runtime's defaults. The priority, isolation, recovery, restart, timeout and name settings have no scheduling effect through this function.

```verum
fn submit<F: Future + Send>(future: F) -> JoinHandle<F.Output>
where F.Output: Send
{
    spawn_with_config(SpawnConfig.new(), future)
}
```

---

## Retry and circuit breaker

`execute_with_retry(f, max_attempts, backoff_ms)` calls a synchronous operation returning `Result<T, Text>`. After each failure it waits for the base delay multiplied by the number of failed attempts. It returns the first successful result or the last error. An empty attempt budget returns an error immediately.

`execute_with_retry_config(f, config)` applies exponential backoff. `RetryConfig.new` takes the total number of attempts, initial delay in milliseconds, maximum delay in milliseconds and integer growth factor. The maximum applies to every delay, including the first. The default allows three attempts, with a 100 ms initial delay, a factor of two and a 5 s cap.

```verum
let retry = RetryConfig.new(4, 25, 200, 2);
```

### Circuit breaker

`CircuitBreakerConfig.new` accepts the number of consecutive failures that opens the circuit, the cooldown in milliseconds and the maximum number of trial calls during recovery. All three values must be nonnegative. A zero failure threshold opens the circuit on its first failure. A zero trial limit keeps an open circuit from admitting recovery calls.

```verum
let mut breaker = CircuitBreaker.new(CircuitBreakerConfig.new(2, 30_000, 1));
assert(breaker.is_call_allowed());
breaker.record_failure();
assert(breaker.is_call_allowed());
breaker.record_failure();
assert(!breaker.is_call_allowed());
```

After the cooldown, each successful `is_call_allowed()` check reserves one trial. Further checks return `false` once the trial limit is reached. A successful trial closes the circuit. A failed trial starts another cooldown. A success reported while the circuit is already open leaves it open.

---

## Parallel helpers

The helpers consume a list in input order. `parallel_map` returns one value
per input, `parallel_filter_map` keeps each `Some` payload, and
`parallel_for_each` calls its visitor once per element. A mapper can return
an owned value or a reference to an external argument that lives long enough.
The interpreter supports a visitor that captures a `Shared<AtomicInt>` by
value. It rejects a visitor that mutates a captured stack variable.

`parallel_reduce` performs a left fold and returns `Maybe.None` for an
empty list. These four helpers process their input sequentially for every
worker count, including zero.

`parallel_scan_exclusive` (mounted from `core.async.parallel`) takes an associative operation and an initial
value. Its first output is the initial value and each subsequent output
includes the preceding inputs. An empty list produces an empty list.
A nonempty length must be a power of two. Other lengths panic.

```verum
let inputs: List<Int> = [3, 1, 4, 1];
let doubled = parallel_map(inputs, 0, |n: Int| n * 2);
let prefixes = parallel_scan_exclusive(doubled, 0, |a: Int, b: Int| a + b);
assert(prefixes[3] == 16);
```

---

## Low-level intrinsics (`intrinsics.vr`)

```verum
type ExecutorHandle is { handle: Int };

ExecutorHandle.current() -> Maybe<ExecutorHandle>
ExecutorHandle.in_async_context() -> Bool

spawn_with_env(future) -> JoinHandle<T>
executor_spawn(&exec, future) -> JoinHandle<T>
executor_block_on(future) -> Output
future_poll_sync(&mut future, &mut cx) -> Maybe<Output>
yield_now() -> IntrinsicsYieldNow

async_sleep_ms(ms) / async_sleep_ns(ns)     // re-exported from core.intrinsics.runtime.async_ops
```

`ExecutorHandle.current()` reads thread-local context slot `0` (`SLOT_RUNTIME = 0`)
via `core.sys.common.ctx_get(0_u8)`, returning `Maybe.Some(ExecutorHandle { handle: ptr as Int })`
when an `AsyncRuntime` is active on the thread and `Maybe.None` otherwise.
`ExecutorHandle.in_async_context()` returns `ExecutorHandle.current().is_some()`.

`future_poll_sync` polls a `Future` once. It returns `Maybe.Some(output)` on completion and `Maybe.None` while pending. The future receives the waker from the caller’s `Context`. For a manual poll loop, keep the waker alive and create a context from it for each poll. A borrowed output follows the lifetime of its source. `yield_now()` returns an `IntrinsicsYieldNow` future that calls `cx.waker().wake_by_ref()` and returns `Poll.Pending` on its first poll, then `Poll.Ready(())` on the next poll.

---

## `Waker` and `Context`

```verum
public type affine Waker is { raw: RawWaker };
public type Context is { waker: &Waker };
public type RawWaker is { data: &unsafe Byte, vtable: RawWakerVTable };
public type RawWakerVTable is {
    clone: fn(&unsafe Byte) -> RawWaker,
    wake: fn(&unsafe Byte),
    wake_by_ref: fn(&unsafe Byte),
    drop: fn(&unsafe Byte),
};
```

| Operation | Signature / Behavior |
|---|---|
| `noop_waker()` | `-> Waker` — creates a no-op waker |
| `noop_context()` | `-> Context` — creates a poll context backed by a no-op waker |
| `Context.from_waker(waker: &Waker)` | `-> Context` — wraps a borrowed waker for polling |
| `cx.waker()` | `-> &Waker` — borrows the waker from `Context` |
| `waker.wake()` | consumes the waker and enqueues the task |
| `waker.wake_by_ref()` | enqueues the task without consuming the waker |
| `waker.will_wake(&other)` | `-> Bool` — reports whether two wakers target the same task |
| `waker.clone()` | `-> Waker` — clones the notification handle |

A clone owns its notification handle and can outlive the original waker or
the poll context. Adapters that implement raw callbacks construct a waker
with `unsafe { Waker.from_raw(raw) }`. The caller transfers one live handle
and guarantees that each clone retains valid data and callbacks.
`wake_by_ref` preserves the handle. Either `wake` or `drop` consumes it.

---

## Context inheritance across `.await` and `spawn`

- `.await` preserves the current context stack verbatim.
- `spawn` snapshots the parent's context stack at spawn time.
- `nursery { spawn ... }` — tasks inherit the nursery's contexts.
- Channels do **not** propagate contexts (they're pure data pipes).

See **[Language → context system](/docs/language/context-system)** for the rules.

---

## `semaphore` — cooperative task limiter

```verum
mount core.async.semaphore.AsyncSemaphore;

async fn main() {
    let sem = AsyncSemaphore.new(1);
    {
        let permit = sem.acquire().await.unwrap();
        assert_eq(sem.available_permits(), 0);
    }
    assert_eq(sem.available_permits(), 1);
    sem.close();
    assert(sem.acquire().await.is_err());
}
```

Use `try_acquire()` to attempt acquisition without waiting. Transfer the
permit to the operation that owns the slot, or call `permit.release()` to
return it early. `add_permits(n)` increases the available capacity.
Closing the semaphore rejects new acquisitions and wakes pending waiters.

Typical deployments:

  - bounded outbound fan-out (N concurrent HTTP fetches)
  - DB connection-pool checkout
  - rate-limit async CPU-bound tasks (N parallel inferences)
  - producer/consumer backpressure without a channel

## `backoff` — retry delay policies

```verum
mount core.async.backoff.{Backoff, BackoffStrategy};
mount core.async.timer.sleep;
mount core.time.Duration;

let mut bo = Backoff.exponential_full_jitter(
    Duration.from_millis(100),
    Duration.from_secs(30),
).with_max_attempts(5);

loop {
    match try_operation() {
        Result.Ok(r)  => return Result.Ok(r),
        Result.Err(_) => match bo.next_delay() {
            Maybe.Some(d) => sleep(d).await,
            Maybe.None    => return Result.Err(MaxAttemptsReached),
        },
    }
}
```

Four industry-standard strategies:

| Strategy | Formula | Notes |
| -------- | ------- | ----- |
| `ExponentialNoJitter` | `base × 2^n` | deterministic |
| `ExponentialFullJitter` | `rand(0, base × 2^n)` | AWS default |
| `ExponentialDecorrelated` | `rand(base, prev × 3)` | AWS whitepaper; best for large fleets |
| `FibonacciFullJitter` | `base × F(n+1)` jittered | gentler ramp |

Overflow-guarded integer arithmetic over microseconds. Once
`base × 2^attempt` would overflow UInt64, the raw value
saturates at `cap_us` — pathological `max_attempts` values
plateau at the configured ceiling instead of wrapping.

---

## Async I/O protocols (`core.async.io_protocols`)

Poll-based asynchronous I/O protocols and owned one-shot future adapters
(re-exporting `IoResult`, `IoErrorKind`, and `StreamError` from `core.io.protocols`):

```verum
public type AsyncRead is protocol {
    fn poll_read(&mut self, cx: &mut Context, buf: &mut List<Byte>) -> Poll<IoResult<Int>>;
};

public type AsyncWrite is protocol {
    fn poll_write(&mut self, cx: &mut Context, buf: List<Byte>) -> Poll<IoResult<Int>>;
    fn poll_flush(&mut self, cx: &mut Context) -> Poll<IoResult<()>>;
    fn poll_shutdown(&mut self, cx: &mut Context) -> Poll<IoResult<()>>;
};

public type AsyncBufRead is protocol {
    fn poll_fill_buf(&mut self, cx: &mut Context) -> Poll<IoResult<List<Byte>>>;
    fn consume(&mut self, amt: Int);
};
```

| Adapter / Factory | Signature | Behaviour |
|---|---|---|
| `ReadFuture<R>` / `read_async` | `fn read_async<R: AsyncRead>(reader: R, buf: List<Byte>) -> ReadFuture<R>` | `Future<Output = IoResult<Int>>`; polls `reader.poll_read(cx, &mut self.buf)`. |
| `WriteFuture<W>` / `write_async` | `fn write_async<W: AsyncWrite>(writer: W, buf: List<Byte>) -> WriteFuture<W>` | `Future<Output = IoResult<Int>>`; loops across partial writes until all bytes are written, reporting `WriteZero` on a zero write for non-empty input and `InvalidData` for an out-of-range byte count. |
| `FlushFuture<W>` / `flush_async` | `fn flush_async<W: AsyncWrite>(writer: W) -> FlushFuture<W>` | `Future<Output = IoResult<()>>`; polls `writer.poll_flush(cx)`. |

See [`core.io`](/docs/stdlib/io) for the synchronous `Read`/`Write`/`Seek`/`BufRead`
protocols and concrete file/stream wrappers.

---

## Async panic boundary (`core.async.panic_fence`)

`PanicFence<F>` wraps an explicit `Future` so panics raised during `F.poll`
are caught and converted into `Result.Err(IntrinsicPanicInfo)` instead of
unwinding the executor task silently:

```verum
mount core.async.panic_fence.{PanicFence, panic_safe};
mount core.intrinsics.control.IntrinsicPanicInfo;

public type PanicFence<F: Future> is {
    inner: F,
    complete: Bool,
};

public fn panic_safe<F: Future>(future: F) -> PanicFence<F>;
// implement<F: Future> Future for PanicFence<F> {
//     type Output = Result<F.Output, IntrinsicPanicInfo>;
// }
```

- **Retryable while pending:** `Poll.Pending` resets the completion flag so subsequent polls drive the inner future normally.
- **One-shot completion:** Both `Poll.Ready(Result.Ok(value))` and a caught panic (`Poll.Ready(Result.Err(info))`) complete the fence; polling again panics with `"PanicFence polled after completion"`.
- **In-place ownership:** The fence keeps `inner` alive until the fence itself is dropped, allowing a ready value to borrow from `inner` or the caller's context.
- **Explicit `Future` boundary:** Pass an explicit `Future` value; ordinary eager `async fn` calls execute at invocation time and need a call-site boundary. Reserve `panic_safe` for per-request or per-connection handler boundaries rather than blanket-wrapping executor infrastructure.

---

## Runtime diagnostics (`core.async.diagnostics`)

Read-only introspection snapshots of async task state with no mutation
surface and no continuation escapes (companion to `core.mem.diagnostics` and
`core.diagnostics`):

### `TaskLifecycleState`

Implements `Display` (lowercase `"pending"`..`"failed"`), `Debug`, `PartialEq`, and `Eq`:

| Variant | Terminal? | Meaning |
|---|---|---|
| `Pending` | No | Spawned but not yet polled. |
| `Running` | No | Currently executing on an executor. |
| `Parked` | No | Returned `Poll.Pending`; waiting on a `Waker`. |
| `Completed` | Yes | Finished normally with a value. |
| `Cancelled` | Yes | Explicitly cancelled before producing a value. |
| `Failed` | Yes | Panicked during execution (message in `last_error`). |

### `TaskInfo`

Implements `Display` (single-line log summary) and `Debug` (multi-line post-mortem dump):

| Member | Signature / Type | Description |
|---|---|---|
| `TaskInfo.new` | `fn new(id: TaskId, state: TaskLifecycleState, name: Text, poll_count: Int, last_error: Text) -> TaskInfo` | Constructs a task snapshot. |
| `id` | `fn id(&self) -> &TaskId` | Stable task identifier. |
| `is_terminal` | `fn is_terminal(&self) -> Bool` | `true` for `Completed`, `Cancelled`, or `Failed`. |
| `format_panic_context` | `fn format_panic_context(&self) -> Text` | Two-space indented panic-context block including `id`, `state`, `name`, `poll_count`, and optional `last_error`. |

---

## See also

- **[sync](/docs/stdlib/sync)** — atomics, mutexes, condvars used by async code.
- **[runtime](/docs/stdlib/runtime)** — `ExecutionEnv`, supervision.
- **[time](/docs/stdlib/time)** — `Duration`, `Instant`, time intrinsics.
- **[Language → async & concurrency](/docs/language/async-concurrency)** — surface syntax (`async fn`, `.await`, `spawn`, `nursery`, `select`).
- **[Architecture → runtime tiers](/docs/architecture/runtime-tiers)** — executor internals.
