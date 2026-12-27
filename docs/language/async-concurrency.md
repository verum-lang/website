---
sidebar_position: 15
title: Async & Concurrency
description: "Verum documentation: Async & Concurrency."
---

# Async and Concurrency

Verum provides `async` / `.await` syntax, explicit futures, spawned tasks,
and structured concurrency. To compose these correctly, distinguish an
operation that has already run from a value that still needs polling.

## `async` functions

```verum
async fn answer() -> Int { 7 }
```

Calling an `async fn` executes its body eagerly and returns its declared
result. This is the language's call model in the interpreter and native
lowering. The `async` marker does not wrap that result in a future, and adding
`.await` to a direct call does not defer the work already performed.

An `async { … }` block follows the same eager rule: it executes immediately
and has the type of its body's result. It permits `.await` within the block
without making the enclosing function an async context. References returned
by the block retain their ordinary borrowing and lifetime restrictions;
`async` does not extend a local value's lifetime. Use `spawn { … }` when the
work must belong to a separate task.

Explicit futures and spawned tasks have separate completion mechanisms.
Their scheduling, cancellation and cross-tier limitations are described below;
the eager call law does not establish that those mechanisms are complete.

```verum
async fn answer() -> Int { 7 }
fn takes_int(value: Int) -> Int { value }

fn main() {
    // The eager call supplies Int directly.
    print(takes_int(answer()));
}
```

This matters when passing work to a timeout, cancellation boundary, or
panic handler: arguments are evaluated before the receiving function
runs. A wrapper given an already computed `Result` cannot interrupt or
catch the work that produced it. Use the API's deferred-operation form
(a closure or an explicit future) when the boundary must surround the
operation itself. Deferring the call is only the first requirement for
a timeout: a blocking closure can still occupy its thread until it
returns. The operation and timeout API must support cooperative polling
or another explicit interruption mechanism.

## `.await`

There are three distinct cases:

| Awaited expression | What drives completion |
|---|---|
| An explicit value implementing `Future` | Its `poll` method returns `Poll.Pending` or `Poll.Ready(value)`; `.await` yields the declared `Output`. |
| A handle inferred from the `spawn` keyword | Completion of the spawned task, yielding its body's result. |
| A direct `async fn` call | Its eagerly computed result; the call itself does not create a future. |

The explicit protocol is declared in `core.async.future`. Its `Output`
is an associated type, so a future may yield a scalar, record, or
`Result<T, E>`. `Poll.Ready(Result.Err(error))` means the future has
completed with an error; it is distinct from `Poll.Pending`.

Owned archived futures whose `Output` expands through generic or renamed type
aliases — such as `WriteFuture<TcpStream>` yielding `IoResult<Int>` — resolve
their owned output layout directly at `.await`, while futures carrying borrowed
references across suspension or return boundaries are rejected by loan checking
(`E312`).

**Known limitation:** arbitrary nested generic future outputs and custom
associated-type combinations outside verified owned wrappers require
verification in the execution mode your application uses.

## `spawn`

```verum
let handle = spawn { 7 };
let result = handle.await;
```

`spawn` produces a task handle. Use a block when the operation itself
must execute inside the child task:

```verum
let handle = spawn { fetch(url).await };
```

Handle completion and explicit `Future.poll` are separate mechanisms
from the eager lowering of a direct `async fn` call.

The library `core.async.task.JoinHandle<T>` declares a `Future.Output` of
`Result<T, JoinError>`. The keyword's task representation and this library
record do not share one checked completion path: an inferred keyword
handle can yield `T` directly. A library type annotation does not establish
cancellation support or insert a join-error layer. See
[task result boundaries](/docs/cookbook/async-basics#task-results-and-join-errors)
for the distinction, especially when `T` is itself a `Result`.

**Known limitation:** awaiting the same handle twice
is currently accepted. Do not rely on the checker to enforce a single-consumer
handle discipline. Consume handles by value when collecting task results.

### Context forwarding

By default, a spawned task **inherits the parent's context stack** —
the task sees the same `Database`, `Logger`, `Http`, and other
contexts the parent had when it called `spawn`.

Explicit forwarding names which contexts cross into the child; the
rest are dropped:

```verum
spawn using [Database, Logger] async { ... }
// ─ the child only sees Database and Logger, no Http / no Clock / ...
```

This is both a safety feature (prevents capability leaks across
task boundaries) and an audit tool (each `spawn` lists exactly what
the child may use).

## `select`

`select` polls explicit `Future` values or handles produced by the `spawn`
keyword. A ready arm supplies its result to the arm body. A pending arm does
not prevent other arms from being polled.

```verum
mount core.async.future.Future;
mount core.async.poll.Poll;
mount core.async.waker.Context;

type Countdown is { remaining: Int, value: Int };
implement Future for Countdown {
    type Output = Int;
    fn poll(&mut self, _context: &mut Context) -> Poll<Int> {
        if self.remaining > 0 {
            self.remaining = self.remaining - 1;
            Poll.Pending
        } else {
            Poll.Ready(self.value)
        }
    }
}

async fn main() {
    let result = select biased {
        first = Countdown { remaining: 2, value: 1 }.await => first,
        second = Countdown { remaining: 0, value: 7 }.await => second,
    };
    assert(result == 7);
    print(result);
}
```

This example prints `7`: the first arm is pending when the second becomes
ready. Each operand must use `.await`. A direct eager `async fn` result
cannot participate unless the returned value itself implements `Future`.

Guards run once, in source order, when entering the selection. A false guard
prevents construction of that arm's future. A completed result that does
not match its pattern disables the arm permanently for this selection;
it is not polled again. An `else` arm runs after one sweep if no enabled
arm produces a matching ready result. Without `else`, exhausting all
eligible arms raises an error.

With `biased`, each sweep starts at the first arm. Otherwise, selection
chooses a random starting arm and visits the arms cyclically. Random order
does not provide a deterministic fairness or latency bound.

Named futures and futures reached through fields or references are borrowed:
mutations made by `poll`, including replacement of the receiver, remain
visible to their owner. Temporary futures belong to the selection. Their
cleanup runs before the selected body, and a discarded ready result is
cleaned up using its declared output type. Unsupported ownership metadata
is refused; recursive owned declaration graphs are unsupported by
this cleanup path.

**Execution limit:** the driver yields cooperatively between pending sweeps.
It does not park on readiness notifications. A blocking `poll` method
blocks the driver, and a permanently pending selection keeps polling.
Full async state-machine lowering and reactor integration are required
for general scalable asynchronous execution.

## `nursery` — structured concurrency

A nursery scopes the tasks spawned in its body. In the interpreter, each
exit waits for the children before releasing the body’s local values. This
includes an early `return`, a loop exit and an exception. An ordinary spawn
inside a child also belongs to the scope. A nested nursery tracks its own
children and inherits the earlier deadline.

The `recover` parameter has type `core.async.nursery.NurseryError`. This
example returns `37`. The child supplies the message inspected by the
parent.

```verum
mount core.async.nursery.NurseryError;

async fn checked_step() -> Int {
    throw NurseryError.Panic("child 37")
}

public async fn recover_step() -> Int {
    nursery(on_error: wait_all) {
        spawn checked_step();
        0
    } recover |fault| {
        match fault {
            NurseryError.Panic(message) => if message == "child 37" { 37 } else { -1 },
            _ => -2,
        }
    }
}
```

### Options

| Option | Accepted source type or values | Interpreter behavior |
|---|---|---|
| `timeout` | `Duration` or integer milliseconds | An integer sets a monotonic deadline in milliseconds. Expiry interrupts pending children at cooperative suspension points and reports `NurseryError.Timeout` after they retire. |
| `max_tasks` | `Int` | Records the configured limit. The interpreter scheduler can start more tasks. |
| `on_error` | `cancel_all`, `wait_all`, `fail_fast` | Records the policy. At the end of the body the interpreter waits for the children, including remaining siblings after a failure. The default is `cancel_all`. |

### Completion and recovery

A successful nursery returns the value of its body. On a child failure,
the parent receives a `NurseryError`. A `recover` block can return a
replacement value of the same type as the body. A nursery without a
`recover` block propagates the failure. A source `throw 37` escaping a
child appears as `NurseryError.Panic` with the message
`unhandled exception: 37`.

The timeout records how many direct children were pending and how many
had finished successfully when the scheduler observed expiry. A task
that blocks its thread, or catches the interruption, can extend the wait.
The original exception from the body survives cleanup. The `on_cancel`
syntax requires external scheduler cancellation support that is unavailable
in the interpreter.

## Generators: `fn*` and `async fn*`

Verum has generators as first-class language features, orthogonal to
async. A **sync generator** `fn*` produces an iterator; an **async
generator** `async fn*` produces an async iterator.

```verum
context Http {
    async fn get_page(base: &Url, cursor: &Maybe<Text>) -> Result<Page, HttpError>;
}

fn* range(n: Int) -> Int {
    for i in 0..n { yield i; }
}

async fn* fetch_pages(base: &Url) -> Page
    using [Http]
{
    let mut cursor: Maybe<Text> = Maybe.None;
    loop {
        let page = Http.get_page(base, &cursor).await?;
        yield page.clone();
        cursor = page.next_cursor;
        if cursor.is_none() { break; }
    }
}
```

### Consumption

```verum
// Sync generator → ordinary for loop:
for i in range(10) { print(i); }

// Async generator → `for await`:
for await page in fetch_pages(&base) {
    process(&page);
}
```

### Grammar

```ebnf
fn_keyword  = 'fn' , [ '*' ] ;
yield_expr  = 'yield' , expression ;
for_await_loop = 'for' , 'await' , pattern , 'in' , expression
              , { loop_annotation } , block_expr ;
```

- `yield` is only valid inside a `fn*` or `async fn*` body.
- Generators cannot use `return expr` (only bare `return` to stop).
- All `yield` expressions must produce compatible types.

### Generators vs. `cofix`

Generators are the *imperative* producer form; `cofix` is the
*observational* producer form. See
[copatterns](/docs/language/copatterns) for when each is the better
choice.

## Cancellation

Cancellation is cooperative. A task is marked cancelled; the next
`.await` (or cancellation checkpoint) observes the flag and propagates.
The structured-concurrency contract includes cleanup and `on_cancel`
handlers. Native resource cleanup has the limitation described under
[Mutex / RwLock](#mutex-rwlock); cancellation syntax alone does not
establish that a guard has been released.

## `join` / `try_join`

```verum
let (a, b)    = join(fetch(u1), fetch(u2)).await;
let (a, b, c) = join3(fetch(u1), fetch(u2), fetch(u3)).await;
let (a, b)    = try_join(fetch(u1), fetch(u2)).await?;
```

`join`, `join3`, `join4`, `join5`, and `join_all` wait for all futures;
`try_join`, `try_join3`, and `try_join_all` fail fast on the first `Err`.

## Channels

```verum
let (tx, rx) = bounded<Event>(64);

spawn produce(tx);
consume(rx).await
```

Channel kinds, by the constructor that builds them:
- `bounded<T>(n)` / `channel<T>()` — MPSC: many producers, ONE consumer.
  The pair is `(Sender<T>, Receiver<T>)`; `Sender` is cloneable,
  `Receiver` deliberately is not.
- `broadcast_channel<T>(n)` — many producers, many consumers (every
  receiver sees every message). The pair is
  `(BroadcastSender<T>, BroadcastReceiver<T>)`, and `tx.subscribe()`
  hands out further receivers.
- `oneshot<T>()` — single send, single receive:
  `(OneshotSender<T>, OneshotReceiver<T>)`. Publication, sender drop,
  receiver poll, and receiver drop synchronize under one state lock so
  a sent value is consumed at most once without spurious `RecvError`,
  dropping either endpoint cleans up pending wakers and unconsumed
  values promptly, and all waker callbacks and drops run outside the
  mutex guard.

`Channel<T>` itself is the plain bounded ring underneath — construct it
with `Channel.new(capacity)` when you want one object rather than a
sender/receiver pair.

Channels are `Send`-safe when `T: Send`.

## Send / Sync

- `Send` — values of this type can be moved across threads.
- `Sync` — `&T` can be shared across threads (equivalent to `&T: Send`).

Both are auto-derived. Use `!Send` / `!Sync` to opt out explicitly.

## Atomics

```verum
mount core.sync.atomic.{AtomicInt, MemoryOrdering};

let counter = AtomicInt.new(0);
counter.fetch_add(1, MemoryOrdering.SeqCst);
```

`core.sync.atomic` exposes the standard atomic types with explicit memory
ordering (`Relaxed`, `Acquire`, `Release`, `AcqRel`, `SeqCst`).

## Mutex / RwLock

`core.sync.mutex.Mutex.lock()` is a **synchronous, blocking** operation.
It returns `Result<MutexGuard<T>, PoisonError<MutexGuard<T>>>`; it does
not become asynchronous by writing `.await` after the call. Avoid
blocking a cooperative executor thread while waiting for a contested lock.

A guard gives access to its protected value through `Deref`. Access and
resource lifetime are separate contracts: a successful read through a
guard does not demonstrate that dropping it unlocks the mutex.

**Known limitation:** guard lifetime is incomplete
in both backends. The interpreter can report a mutex unlocked while its
guard remains in scope. Native cleanup can leave a lock held after
scope exit. Verify ownership during guard use as well as release;
general native RAII and cancellation cleanup are not established. See
[references and resource lifetime](/docs/language/references#resource-lifetime).

## Work-stealing executor

The runtime contains a work-stealing scheduler and platform I/O drivers.
Those components do not make an eager function body suspendable. For an
operation to participate in cooperative polling, its API must actually
return a future and report readiness through that future.

The interpreter and native backend need separate validation for the
chosen API. See [execution modes](/docs/architecture/runtime-tiers#axis-1-execution-mode).

## Runtime configurations

The scheduler configuration uses the `[runtime]` section:

```toml
[runtime]
async_scheduler = "work_stealing"
async_worker_threads = 0          # automatic worker count
```

Execution mode is selected separately through `[codegen].tier` or the
CLI flags. The proposed runtime profiles are described in
[runtime profiles](/docs/architecture/runtime-tiers#axis-3-runtime-profiles);
`[runtime] kind = "full"` is not a supported profile selector.

## Worked patterns

### Fan-out / fan-in with bounded concurrency

```verum
mount core.async.semaphore.AsyncSemaphore;

async fn process_bounded<T, U, F: Future<Output = U>>(
    items: List<T>,
    workers: Int,
    f: fn(T) -> F,
) -> List<U>
{
    let sem = Shared.new(AsyncSemaphore.new(workers));
    nursery(on_error: cancel_all) {
        let handles: List<_> = items.into_iter().map(|item| {
            let sem = sem.clone();
            spawn async {
                let _permit = sem.acquire().await.unwrap();
                f(item).await
            }
        }).collect();
        join_all(handles).await
    }
}
```

See **[Cookbook → nursery](/docs/cookbook/nursery)** for more.

### Producer / consumer with backpressure

```verum
let (tx, mut rx) = bounded<Event>(128);

nursery {
    spawn async {
        while let Maybe.Some(ev) = fetch_next().await {
            tx.send_async(ev).await.unwrap();    // suspends if full
        }
    };
    spawn async {
        while let Maybe.Some(ev) = rx.recv_fut().await {
            process(ev).await;
        }
    };
}
```

Full pipeline in the **[async pipeline tutorial](/docs/tutorials/async-pipeline)**.

### Racing with timeout

Start the timeout around a deferred operation. If `fetch(url)` is an
eager `async fn`, passing `fetch(url)` into a timeout helper evaluates
the fetch before that helper starts. Passing a closure or an explicit
future is useful only when that helper's API accepts and drives it. A
closure that blocks without yielding is not made interruptible merely
by being passed as a callback.

For a multi-step operation, decide whether the deadline covers the
whole operation or each individual attempt. Resetting a timeout after
every received byte, for example, permits a slow peer to extend the
total request time indefinitely.

See [Cookbook → resilience](/docs/cookbook/resilience) for the
composition vocabulary, and check the evaluation contract of each API.

## See also

- **[Stdlib → async](/docs/stdlib/async)** — futures, executors, timers.
- **[Stdlib → sync](/docs/stdlib/sync)** — atomics, locks, barriers.
- **[Context system](/docs/language/context-system)** — propagation.
- **[Runtime tiers](/docs/architecture/runtime-tiers)** — how it works.
- **[Architecture → execution environment (θ+)](/docs/architecture/execution-environment)**
  — per-task context structure.
- **[Cookbook → async basics](/docs/cookbook/async-basics)**
- **[Cookbook → channels](/docs/cookbook/channels)**
- **[Cookbook → generators](/docs/cookbook/generators)**
- **[Cookbook → nursery](/docs/cookbook/nursery)**
- **[Cookbook → scheduler](/docs/cookbook/scheduler)**
- **[Async pipeline tutorial](/docs/tutorials/async-pipeline)**
