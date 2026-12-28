---
title: Structured concurrency with nursery
description: Group child tasks, join them at the end of a block, and recover a typed failure.
---

# Structured concurrency with `nursery`

A **nursery** groups child tasks. The interpreter joins them on every exit
from the body, while its local values are still alive. A child can report a typed
failure to the surrounding `recover` block.

Verum's nursery grammar:

```ebnf
nursery_expr    = 'nursery' , [ nursery_options ] , block_expr , [ nursery_handlers ] ;
nursery_options = '(' , nursery_option , { ',' , nursery_option } , ')' ;
nursery_option  = 'timeout' , ':' , expression
                | 'on_error' , ':' , ( 'cancel_all' | 'wait_all' | 'fail_fast' )
                | 'max_tasks' , ':' , expression ;
nursery_handlers = nursery_cancel , [ nursery_recover ] | nursery_recover ;
nursery_cancel  = 'on_cancel' , block_expr ;
nursery_recover = 'recover' , recover_body ;
```

## Recover a child failure

The worker and its caller share the `NurseryError` declaration. The caller
checks the actual message and returns `37`.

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

## Scheduling options

An integer timeout sets the budget in milliseconds. The interpreter checks
the monotonic deadline when a child yields or awaits work. If the time
expires, the nursery interrupts pending work and waits for it to retire.
A child that handles the interruption or blocks its thread can extend
this wait. The interpreter records `max_tasks` and `on_error`. Their
scheduling behavior is described in the language reference. [Nursery options](/docs/language/async-concurrency#options)

## Bounded parallelism

```verum
mount core.async.semaphore.AsyncSemaphore;
mount core.base.memory.Shared;
mount core.sync.mutex.Mutex;

async fn process_bounded<T, U, F>(
    items: List<T>,
    concurrency: Int,
    f: fn(T) -> F,
) -> Result<List<U>, Error>
where
    F: Future<Output = Result<U, Error>> + Send,
{
    let sem = Shared.new(AsyncSemaphore.new(concurrency));
    let out = Shared.new(Mutex.new(List.with_capacity(items.len())));

    nursery(on_error: cancel_all) {
        for item in items {
            let sem = sem.clone();
            let out = out.clone();
            spawn async move {
                let _permit = sem.get().acquire().await.unwrap();
                let r = f(item).await?;
                out.get().lock().unwrap().push(r);
                Result.Ok(())
            };
        }
    }

    let mut guard = out.get().lock().unwrap();
    let len = guard.len();
    Result.Ok(guard.drain(0, len).collect())
}

// Usage:
let results = process_bounded(urls, 16, |u| client.get(u)).await?;
```

`AsyncSemaphore` (`core.async.semaphore`) supplies the non-blocking concurrency
limit; `Mutex.lock()` (`core.sync.mutex`) is synchronous and is acquired only
after `.await` completes. On normal exit the nursery joins the children.

## Fire-and-forget with supervision

For long-running background tasks that need restart semantics — use
`Supervisor` instead of `nursery`:

`Supervisor` is a **protocol** with no implementor in the tree;
`SupervisorHandle` is the concrete one. A child's start function is an
argument to `supervise`, not a field on its spec — `ChildSpec` carries
only policy: `name`, `restart`, `shutdown_timeout_ms`, `max_restarts`,
`restart_window_secs`, `priority`.

```verum
mount core.async.future.Future;
mount core.async.poll.Poll;
mount core.async.waker.Context;
mount core.runtime.supervisor.{
    ChildSpec, SupervisorConfig, SupervisorError, SupervisorHandle,
};

type MetricsPublisher is {};
implement Send for MetricsPublisher {}
implement Future for MetricsPublisher {
    type Output = ();
    fn poll(&mut self, _cx: &mut Context) -> Poll<()> { Poll.Ready(()) }
}

type CacheSweeper is {};
implement Send for CacheSweeper {}
implement Future for CacheSweeper {
    type Output = ();
    fn poll(&mut self, _cx: &mut Context) -> Poll<()> { Poll.Ready(()) }
}

async fn main() -> Result<(), SupervisorError> {
    let sup = SupervisorHandle.root(SupervisorConfig.one_for_one("root"));

    sup.supervise(
        || MetricsPublisher {},
        ChildSpec.permanent("metrics-publisher")
            .with_restart_limits(5, 60),        // 5 restarts per 60s
    ).await?;

    sup.supervise(
        || CacheSweeper {},
        ChildSpec.temporary("cache-sweeper"),
    ).await?;

    sup.shutdown().await
}
```

Supervisors extend nursery semantics with restart policies — see
[`stdlib/runtime`](/docs/stdlib/runtime).

## Handlers

Use `recover |error| { ... }` to handle a child failure. The body and its
recovery expression must produce the same type. A thrown `NurseryError`
retains its variant and payload. The surrounding function receives the
failure when the nursery has no recovery handler.

An early return waits for the children before releasing local values.
External cancellation through `on_cancel` requires scheduler support.

## Pitfalls

### Don't reach outside the nursery for resources it manages

A nursery may cancel a task mid-way; reaching "outside" may leak
half-built state:

```verum
// Wrong: `result` may contain inconsistent partial state on cancel
let mut result = List.new();
nursery {
    for x in items { spawn async { result.push(transform(x).await); }; }
}
// (syntactically rejected: `result` is shared mutably without Mutex)

// Right: scope result to the nursery's body and lock only after `.await`
let result = nursery {
    let m = Shared.new(Mutex.new(List.new()));
    for x in items {
        let m = m.clone();
        spawn async move {
            let v = transform(x).await;
            m.get().lock().unwrap().push(v);
        };
    }
    m
};
```

### Use a `Supervisor` for restart

`nursery` tasks are not restarted on failure. For long-running
services that need "if the worker crashes, start a new one", use
`SupervisorHandle`.

### A `spawn` without a `nursery` is still legal

A bare `spawn` with no enclosing nursery returns a `JoinHandle`
the caller must await. This is correct for ad-hoc two-task joins
(`let h = spawn work(); ...; h.await;`) — but makes it impossible
to guarantee the task cannot outlive its caller.

### Nesting nurseries

An inner nursery joins its own children. When a child creates its own nursery, the outer scope waits for that child as a single task.

## See also

- **[async → nursery](/docs/stdlib/async)** — full API.
- **[runtime → supervision](/docs/stdlib/runtime)** — `Supervisor`.
- **[language/async-concurrency](/docs/language/async-concurrency)** —
  grammar and normative reference.
- **[Resilience](/docs/cookbook/resilience)** — retry, circuit
  breakers, bulkheads layered on nurseries.
- **[Channels](/docs/cookbook/channels)** — for inter-task
  communication inside a nursery.
- **[Async pipeline tutorial](/docs/tutorials/async-pipeline)** —
  production-shaped example.
