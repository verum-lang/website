---
sidebar_position: 16
title: Error Handling
description: "Verum documentation: Error Handling."
---

# Error Handling

Verum has a five-level defence for errors:

1. **Prevent with types** — refinements make entire error classes unrepresentable.
2. **Static verification** — SMT proves obligations before runtime.
3. **Explicit handling** — `Result<T, E>` and `Maybe<T>` are values.
4. **Fault tolerance** — supervision, restart, circuit breakers.
5. **Panic containment** — `panic` as last resort, isolated.

## `Result<T, E>`

The canonical error type:

```verum
type Result<T, E> is
    | Ok(T)
    | Err(E);
```

### Propagating with `?`

```verum
fn load_config() -> Result<Config, Error> {
    let bytes = fs.read("config.toml")?;    // on Err, return early
    let text  = Text.from_utf8(&bytes)?;
    toml.parse(&text)
}
```

`?` unwraps `Result.Ok` or `Maybe.Some`. Outside a `try` block in the
same callable, a failure returns early from the nearest enclosing
function or closure. Its return type selects the `FromResidual`
conversion. A record field, function argument or annotated local may
supply an expected type for an expression; it does not change that
return boundary.

A callback bound such as `F: fn(Int) -> Result<Int, E>` supplies the
closure's error type `E` from the selected call. A nested callback
propagates `?` through its own result type.

A named generic function can also supply the recovery operation. Given
`value: Result<T, ParseError>`, passing `recover<X>(ParseError) -> Result<X, FrameError>`
to `value.or_else(recover)` selects `X = T` and produces `Result<T, FrameError>`.
Each type parameter of the named function must be determined by the call.

When the operand and return type use different error types,
`Result<_, F>` propagates into `Result<_, E>` through `E.from(error)`
with the bound `E: From<F>`. Propagating `Maybe.None` into a `Result`
requires `E: Default` and returns `Result.Err(E.default())`. Conversely,
propagating a `Result.Err` into `Maybe` returns `Maybe.None` and discards
the error. Use `ok_or` or `ok_or_else` before `?` when an absent value
needs a specific error.

See [the standard-library conversion table](/docs/stdlib/base#controlflow-and-try)
for the `Try` and `FromResidual` contracts.

### Collecting and partitioning results

`collect_results` returns the successful values in order and stops as soon
as it sees an error. `partition_results` consumes the whole input and keeps
the original order within each of its two output lists.

```verum
mount core.base.iterator.IntoIterator;
mount core.base.result.{Result, collect_results, partition_results};
mount core.collections.list.List;

fn main() {
    let batch: List<Result<Int, Text>> = [Result.Ok(1), Result.Err("late")];
    match collect_results(batch.into_iter()) {
        Result.Err(message) => assert(message == "late"),
        Result.Ok(_) => panic("expected an error"),
    }

    let items: List<Result<Int, Text>> = [Result.Ok(3), Result.Err("bad"), Result.Ok(5)];
    let (values, errors) = partition_results(items.into_iter());
    assert(values.len() == 2 && values[0] == 3 && values[1] == 5);
    assert(errors.len() == 1 && errors[0] == "bad");
}
```

Custom lazy sources implement `core.base.iterator.ConsumingIterator`.
Declare its `Item` as `Result<T, E>`. Each call to
`into_next(self) -> Maybe<(Self.Item, Self)>` consumes the current cursor.
Return `Maybe.Some((item, next_cursor))` for an item and `Maybe.None` at
the end. This lets a collector retain each item while it advances or drops
the rest of the cursor. A returned reference must have a referent that
outlives the consumed cursor. The optional `remaining_lower_bound` method
provides a capacity hint and defaults to zero.

## `throws`

Some functions declare a typed error boundary:

```verum
fn parse_addr(s: Text) throws(ParseError | DnsError) -> Addr {
    let text_addr = validate_syntax(s)?;   // may throw ParseError
    resolve(text_addr)?                    // may throw DnsError
}
```

- `throws(E)` declares the intended thrown error types. A `throw` outside
  `try/recover` with a missing or incompatible `throws` declaration currently
  produces a warning. This annotation does not establish that every failure
  is handled.
- `throw ErrorValue` constructs and propagates.
- Multiple error types are written `throws(A | B | C)` — the compiler
  synthesises the sum type.

## `try` / `recover` / `finally`

Structured error handling:

```verum
try {
    risky_op()
} recover {
    Error.NotFound     => default_value(),
    Error.Timeout      => retry_op()?,
} finally {
    cleanup();
}
```

- `try` — block that may throw.
- `recover` — pattern-matching over the error.
- `finally` — always runs (success, failure, or early return).

A closure-style variant:

```verum
try { risky_op() } recover |e| {
    log_error(&e);
    default_value()
}
```

Each recovery handler owns its pattern bindings. They are available in
that handler's guard and body, and are unavailable in sibling handlers or
after `recover`. A guard must have type `Bool`, whether the surrounding
expression's type is inferred or annotated. A handler may shadow an outer
binding without replacing it after the handler exits.

When an exception leaves a scope, cleanup retires the live owners before
the enclosing handler receives the exception. If a synchronous `Drop.drop`
destructor raises an explicit `throw` during ordinary scope exit — whether a
scalar value or a once-owned record, including `Heap<T>` drops and tuple
sibling drops — the thrown value is preserved across `try ... recover` on both
source and wire VBC images, distinct from runtime `PanicInfo` packets raised
by `panic(...)`. Named owned locals transferred into `throw` and owned bindings
captured by `recover` each drop cleanly once. If a `Drop` method raises while
an earlier exception is already unwinding, the runtime reports the secondary
failure on standard error, continues cleanup, and delivers the original
exception to `recover`.


### Nested callables and recovery

Inside a `try` block, `?` routes a failure to the recovery handler in
that callable. A nested function or closure has its own recovery scope:
declaring a closure inside an outer `try` does not make the outer
`recover` handle the closure's own `?`. Without a local `try`, a
`Result`-returning closure returns its error to its caller, including
when invoked after the surrounding `try` has finished.

A `try` inside the closure handles failures locally. The surrounding
callable keeps its own handler for subsequent expressions. If the
caller applies `?` to the closure's returned `Result` inside its own
`try`, that separate propagation uses the caller's recovery handler.

## Preventing errors with refinements

Refinement types make whole categories of errors unreachable:

```verum
fn divide(a: Int, b: Int { self != 0 }) -> Int { a / b }
```

There is no `Err(DivByZero)` case because `b` cannot be zero — it is
a type error to call `divide` with a `b` that might be.

## Supervision

For long-running concurrent systems, `SupervisorHandle` (implementing the
`Supervisor` protocol in `core.runtime.supervisor`) supervises and
restarts failed child tasks according to a `SupervisionStrategy`:

```verum
mount core.runtime.supervisor.{
    ChildSpec,
    SupervisorConfig,
    SupervisorError,
    SupervisorHandle,
};

async fn start_workers() -> Result<SupervisorHandle, SupervisorError> {
    let sup = SupervisorHandle.new(SupervisorConfig.one_for_one("workers"));
    sup.supervise(worker_loop, ChildSpec.permanent("worker")).await?;
    Result.Ok(sup)
}
```

`supervise` accepts a future factory (`fn() -> F`) so the supervisor can
construct a fresh future on each restart, paired with a `ChildSpec`
configured with a `SupervisorRestartStrategy` (`Permanent`, `Transient`,
or `Temporary`). Call `sup.shutdown().await` to stop the supervisor and
all supervised children cleanly.

Supervision strategies (`SupervisionStrategy`):
- `OneForOne` — restart only the failed child, leaving siblings running.
- `OneForAll` — restart the failed child and all its siblings.
- `RestForOne` — restart the failed child and all children started after it.

## Circuit breakers

For flaky downstream dependencies:

```verum
let mut breaker = CircuitBreaker.new(CircuitBreakerConfig {
    failure_threshold:   5,
    reset_timeout_ms:    30_000,
    half_open_max_calls: 1,
});

// The breaker does not wrap closures directly — check readiness before the call.
// It answers whether a call is allowed and is told how the call went.
async fn call_remote() -> Result<Data, Error> {
    if !breaker.is_call_allowed() {
        return Result.Err(Error.CircuitOpen);
    }
    match remote_api.fetch().await {
        Result.Ok(d)  => { breaker.record_success(); Result.Ok(d) }
        Result.Err(e) => { breaker.record_failure(); Result.Err(e) }
    }
}
```

`CircuitBreaker.with_defaults()` is the same thing with the values above.
After `failure_threshold` consecutive failures the breaker opens;
`is_call_allowed` answers `false` until `reset_timeout_ms` has passed,
then admits `half_open_max_calls` probes before closing again.

Keeping the decision and the reporting separate is deliberate: the
breaker never owns the future, so it works the same for an async call, a
blocking one, or a batch you count yourself.

## Retries

Pass the policy by mutable reference and supply a function that creates one future per attempt. The future returns the value or error of that attempt.

```verum
mount core.async.future.{ready, ReadyFuture};
mount core.base.result.Result;
mount core.runtime.recovery.{execute_with_retry, RecoveryRetryPolicy};

fn read_value() -> ReadyFuture<Result<Int, Text>> {
    ready(Result.Ok(73))
}

async fn read_with_retry(policy: &mut RecoveryRetryPolicy) -> Result<Int, Text> {
    execute_with_retry(policy, read_value).await
}
```

## `panic` and `assert`

```verum
assert(x > 0);
assert_eq(left, right);
panic("invariant violated");
```

- `assert(cond)` panics if `cond` is false (or is stripped in release
  builds with `@cfg(release)` + `@verify(static)` proof).
- `panic(msg)` unwinds the current task. In a supervised context, the
  supervisor decides how to respond. Outside a supervisor, `panic`
  aborts the process.

`unreachable()` and `todo()` are panics with conventional semantics.

## Don't use panic for control flow

Panics are for "this should never happen." Use `Result` / `Maybe` for
"this might not succeed."

## Errors and `Drop`

Treat `Drop.drop` as infallible cleanup in API design. Although an explicit
`throw` raised during an ordinary synchronous drop propagates to an enclosing
`recover` handler (and a secondary destructor failure during unwind is reported
on standard error while keeping the original exception primary), cleanup that
can legitimately fail should expose a fallible `close()` method returning
`Result` so callers handle errors explicitly.

## Worked example — composing the five layers

A resilient client for a flaky remote service touches every layer
in the right order:

```verum
type Error is
    | InvalidInput(Text)
    | Upstream { status: Int, body: Text }
    | CircuitOpen
    | Exhausted;

type NonEmpty<T> is List<T> { self.len() > 0 };

async fn push_all(events: NonEmpty<Event>) -> Result<(), Error>
    using [Http, Logger]
{
    let mut breaker = CircuitBreaker.new(CircuitBreakerConfig {
        failure_threshold: 3, reset_timeout_ms: 10_000,
        half_open_max_calls: 1,
    });

    for ev in events.iter() {
        // Retry is a FREE function taking a config, not a method on a
        // `retry` object: `execute_with_retry_config(f, config)` in
        // `core.async.spawn_with`. It returns after `max_retries`, so
        // EXHAUSTION IS THE `Err` — there is no `retry.exhausted()`
        // predicate to ask, and the retrying happens inside.
        if !breaker.is_call_allowed() {
            return Result.Err(Error.CircuitOpen);
        }
        let outcome = execute_with_retry_config(
            || post_event(ev),
            RetryConfig.default(),
        );
        if outcome.is_ok() { breaker.record_success(); }
        else               { breaker.record_failure(); }

        match outcome {
            Result.Ok(_)  => Logger.info(&f"sent {ev.id}"),
            Result.Err(_) => return Result.Err(Error.Exhausted),
        }
    }
    Result.Ok(())
}
```

Layer-by-layer:

1. **Prevent** — `events: NonEmpty<Event>` removes the empty-batch
   edge case at the call boundary.
2. **Verify** — the retry budget is carried in `RetryConfig` so the
   compiler knows the branch is reachable only after the retry budget
   is spent.
3. **Handle** — `Result` is threaded through, no `?`-shortcuts that
   would hide the circuit-open signal.
4. **Tolerate** — `CircuitBreaker` and `RetryConfig` compose; a
   supervisor above this function would restart it on panic.
5. **Contain** — no `panic` anywhere; the caller always sees a typed
   `Error`.

See **[Cookbook → resilience](/docs/cookbook/resilience)** for the
supervision-tree wiring around this function.

## See also

- **[Functions](/docs/language/functions)** — `throws`, `ensures`,
  `requires`.
- **[Stdlib → base](/docs/stdlib/base)** — `Result`, `Maybe`, error
  types.
- **[Verification → contracts](/docs/verification/contracts)** — how
  contracts turn errors into compile-time obligations.
- **[Cookbook → resilience](/docs/cookbook/resilience)** — retry +
  circuit breaker + supervision in a full pipeline.
- **[Async & concurrency](/docs/language/async-concurrency)** —
  structured concurrency and cancellation interact with error flow.
