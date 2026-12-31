---
sidebar_position: 3
title: signal
description: Asynchronous coalescing signal streams, process dispositions, and scoped signal guards on Linux and macOS.
status: partial
status_detail: "core-tests/signal carries partial interpreter coverage over Signal variants and POSIX signal numbers; async signal streams and process guards are exercised in the language conformance suite."
---

# `core.signal` — OS Signal Handling

Process signal handling in Verum is structured into three layers spanning Ring 3 (`core.sys.signal` and `core.signal`) and Ring 5 (`core.shell.signal`). On Linux and macOS (`@cfg(any(target_os = "linux", target_os = "macos"))`), `core.signal` provides asynchronous, coalescing signal subscriptions backed by process-owned kernel watches, while `core.sys.signal` exposes signal identifiers, synchronous callbacks, and raw dispositions.

| Layer | Module | Ring | Platform | Primary use case |
|---|---|---|---|---|
| **Dispositions & callbacks** | `core.sys.signal` | Ring 3 | Linux, macOS (`Signal` numbers also mapped on Windows) | `Signal` ADT, `SignalFlag`, raw dispositions (`ignore_signal`, `reset_signal`, `raise_signal`), automatic non-capturing callbacks (`on_signal`), and scoped capturing registrations (`SignalRegistration`). |
| **Async coalescing streams** | `core.signal` | Ring 3 | `@cfg(any(target_os = "linux", target_os = "macos"))` | One-shot async waiters (`ctrl_c`, `terminate`, `hup`, `shutdown_signals`, `wait_for`) and multi-signal `SignalStream` (`AsyncIterator`). |
| **Shell RAII guards** | `core.shell.signal` | Ring 5 | Linux, macOS | CLI and script wrappers: `SignalGuard` (`@must_consume` `affine`), `trap`, `with_trap`, `cleanup_on_exit`. |

```mermaid
flowchart LR
    K["Kernel watch<br/>Linux rt_sigaction / macOS kqueue EVFILT_SIGNAL"]
    SYS["core.sys.signal<br/>Signal · SignalFlag · SignalRegistration · on_signal"]
    SIG["core.signal<br/>signal_stream · SignalStream · shutdown_signals"]
    SH["core.shell.signal<br/>SignalGuard · trap · with_trap"]
    K --> SYS
    K --> SIG
    SYS --> SIG
    SYS --> SH
```

## Choosing a signal-handling API {#choosing-a-signal-api}

| Need | API | Platform / lifecycle |
| --- | --- | --- |
| Coordinate graceful shutdown or reload in async servers (`select`, `CancellationToken`) | `core.signal` (`shutdown_signals`, `ctrl_c`, `signal_stream`, `SignalStream`) | Linux & macOS; coalescing kernel-watched async streams |
| Capturing handler dispatched deterministically on a chosen thread | `core.sys.signal.SignalRegistration` + `dispatch_pending()` | Linux & macOS; scoped registration with explicit polling |
| Process-wide non-capturing flag or lightweight callback | `core.sys.signal.on_signal` + `SignalFlag` | Minimal overhead; atomic flag set from signal context |
| Ignore or restore default kernel signal disposition (`SIGPIPE`, `SIGINT`) | `ignore_signal`, `reset_signal`, `raise_signal` (`core.sys.signal`) | Direct process disposition control |
| Scoped CLI / script traps with automatic restoration on exit | `core.shell.signal` (`SignalGuard`, `trap`, `with_trap`, `cleanup_on_exit`) | Linux & macOS; `@must_consume` `affine` RAII guard |

---

## Quick start {#quick-start}

### Pure signal metadata and `SignalFlag` state (runnable without OS signals) {#pure-signal-helpers}

```verum
mount core.sys.signal.{Signal, SignalFlag};

fn main() {
    let sig = Signal.Term;
    assert_eq(sig.name(), "SIGTERM");
    assert(sig.is_catchable());
    assert(!Signal.Kill.is_catchable());

    let flag = SignalFlag.new();
    assert(!flag.is_set());
    flag.set();
    assert(flag.take());
    assert(!flag.is_set());
    print(f"signal ok: {sig.name()} ({sig.to_raw()})\n");
}
```

### Graceful server shutdown with `select` and `CancellationToken`

Combine `shutdown_signals()` with `CancellationTokenSource` from `core.async.cancellation` so `SIGINT`, `SIGTERM`, or `SIGHUP` initiates a coordinated drain across active workers:

```verum
mount core.signal.{shutdown_signals, SignalStreamError};
mount core.sys.signal.{Signal, ignore_signal};
mount core.async.cancellation.{CancellationToken, CancellationTokenSource};

async fn serve(token: CancellationToken) -> Result<(), Text> {
    while !token.is_cancelled() {
        // Accept connections or process work units until cancelled.
        break;
    }
    Result.Ok(())
}

async fn run_service() -> Result<(), SignalStreamError> {
    // Ignore SIGPIPE so disconnected sockets return errors instead of killing the process.
    let _ = ignore_signal(Signal.Pipe);

    let shutdown = CancellationTokenSource.new();
    let worker_token = shutdown.token();

    select {
        result = serve(worker_token).await => {
            match result {
                Result.Ok(()) => print("Server exited normally"),
                Result.Err(msg) => print(f"Server error: {msg}"),
            }
        },
        sig = shutdown_signals().await => {
            let received: Signal = sig?;
            print(f"Received {received.name()}, starting graceful shutdown");
            shutdown.cancel();
        },
    }

    Result.Ok(())
}
```

### Live configuration reload on `SIGHUP`

Keep a persistent `SignalStream` open across repeated deliveries to reload configuration without restarting the process:

```verum
mount core.signal.{signal_stream, SignalStream, SignalStreamError};
mount core.sys.signal.Signal;

async fn watch_reloads() -> Result<(), SignalStreamError> {
    let mut stream: SignalStream = signal_stream(&[Signal.Hup, Signal.Term])?;

    while let Maybe.Some(item) = stream.next().await {
        match item? {
            Signal.Hup => {
                print("Reloading configuration after SIGHUP");
                reload_config();
            },
            Signal.Term => {
                print("Stopping reload watcher after SIGTERM");
                break;
            },
            _ => {},
        }
    }

    Result.Ok(())
}
```

---

## `Signal` identifiers (`core.sys.signal`)

`Signal` represents standard POSIX signals (with console control-event mappings for `to_raw` and `from_raw` on Windows). It implements `Debug`, `Display`, `PartialEq`, `Eq`, `Clone`, and `Copy`.

### Variants and platform numbers

| Variant | POSIX name | Linux | macOS | Windows `to_raw()` | Catchable | Meaning |
|---|---|---:|---:|---:|---|---|
| `Signal.Hup` | `SIGHUP` | `1` | `1` | `-1` | Yes | Terminal hangup or configuration reload |
| `Signal.Int` | `SIGINT` | `2` | `2` | `0` (`CTRL_C_EVENT`) | Yes | Interactive interrupt (`Ctrl+C`) |
| `Signal.Quit` | `SIGQUIT` | `3` | `3` | `-1` | Yes | Quit from keyboard (`Ctrl+\`) |
| `Signal.Ill` | `SIGILL` | `4` | `4` | `-1` | Yes | Illegal instruction |
| `Signal.Abort` | `SIGABRT` | `6` | `6` | `6` | Yes | Process abort |
| `Signal.Fpe` | `SIGFPE` | `8` | `8` | `-1` | Yes | Floating-point exception |
| `Signal.Kill` | `SIGKILL` | `9` | `9` | `-1` | **No** | Unconditional process termination |
| `Signal.Segv` | `SIGSEGV` | `11` | `11` | `-1` | Yes | Invalid memory reference |
| `Signal.Pipe` | `SIGPIPE` | `13` | `13` | `-1` | Yes | Write to a pipe or socket with no readers |
| `Signal.Alarm` | `SIGALRM` | `14` | `14` | `-1` | Yes | Alarm timer expired |
| `Signal.Term` | `SIGTERM` | `15` | `15` | `2` (`CTRL_CLOSE_EVENT`) | Yes | Graceful termination request |
| `Signal.Usr1` | `SIGUSR1` | `10` | `30` | `-1` | Yes | User-defined signal 1 |
| `Signal.Usr2` | `SIGUSR2` | `12` | `31` | `-1` | Yes | User-defined signal 2 |
| `Signal.Child` | `SIGCHLD` | `17` | `20` | `-1` | Yes | Child process stopped or terminated |
| `Signal.Cont` | `SIGCONT` | `18` | `19` | `-1` | Yes | Continue a stopped process |
| `Signal.Stop` | `SIGSTOP` | `19` | `17` | `-1` | **No** | Unconditional process stop |
| `Signal.Tstp` | `SIGTSTP` | `20` | `18` | `-1` | Yes | Terminal stop (`Ctrl+Z`) |
| `Signal.Winch` | `SIGWINCH` | `28` | `28` | `-1` | Yes | Terminal window size changed |

### `Signal` methods

| Method | Signature | Behaviour |
|---|---|---|
| `to_raw` | `pure fn to_raw(&self) -> Int` | Returns the target-platform raw signal number (`-1` for unsupported signals on Windows). |
| `from_raw` | `pure fn from_raw(signum: Int) -> Maybe<Signal>` | Converts a target-platform signal number to a `Signal`, or `Maybe.None` if unrecognised (`0`, `2`, and `6` map to `Int`, `Term`, and `Abort` on Windows). |
| `name` | `pure fn name(&self) -> Text` | Returns the canonical POSIX name (`"SIGHUP"`, `"SIGINT"`, …, `"SIGWINCH"`). Also used by `Display` and `Debug`. |
| `is_catchable` | `pure fn is_catchable(&self) -> Bool` | Returns `false` for `Signal.Kill` and `Signal.Stop`, and `true` for all other variants. |

---

## Asynchronous waiting and streaming (`core.signal`)

All items in `core.signal` are compiled only when `@cfg(any(target_os = "linux", target_os = "macos"))` holds.

### One-shot async functions

| Function | Signature | Completes on |
|---|---|---|
| `ctrl_c` | `async fn ctrl_c() -> Result<(), SignalStreamError>` | First `Signal.Int` delivery after subscription |
| `terminate` | `async fn terminate() -> Result<(), SignalStreamError>` | First `Signal.Term` delivery after subscription |
| `hup` | `async fn hup() -> Result<(), SignalStreamError>` | First `Signal.Hup` delivery after subscription |
| `shutdown_signals` | `async fn shutdown_signals() -> Result<Signal, SignalStreamError>` | First `Signal.Int`, `Signal.Term`, or `Signal.Hup` delivery |
| `wait_for` | `async fn wait_for(signals: &[Signal]) -> Result<Signal, SignalStreamError>` | First delivery matching any signal in `signals`; returns `SignalStreamError.EmptySubscription` for an empty slice |

### Persistent subscriptions (`SignalStream`)

`signal_stream(signals: &[Signal]) -> Result<SignalStream, SignalStreamError>` validates every requested signal before installing any kernel watch, deduplicates repeated entries, refreshes each watch to record the subscriber's starting epoch, and returns a `SignalStream`.

| Method / Impl | Signature | Behaviour |
|---|---|---|
| `signal_stream` | `fn signal_stream(signals: &[Signal]) -> Result<SignalStream, SignalStreamError>` | Creates an independent subscription cursor over process-owned kernel watches. |
| `SignalStream.try_next` | `fn try_next(&mut self) -> Result<Maybe<Signal>, SignalStreamError>` | Non-blocking poll. Acquires the process registry mutex, drains kernel watches in round-robin cursor order, and returns `Maybe.Some(signal)` or `Maybe.None`. |
| `SignalStream.next` | `async fn next(&mut self) -> Maybe<Result<Signal, SignalStreamError>>` | Async poll. Returns `Maybe.None` immediately for an empty stream; otherwise polls `try_next()` and sleeps 20 ms asynchronously while quiet. |
| `AsyncIterator` | `type Item = Result<Signal, SignalStreamError>` | Implements `core.async.async_iterator.AsyncIterator`, delegating to `SignalStream.next()`. |

### `SignalStreamError`

`SignalStreamError` implements `Display` and `Debug`. Poll and registration failures never synthesize a signal delivery.

| Variant | Cause |
|---|---|
| `Uncatchable(Signal)` | Subscription requested `Signal.Kill` or `Signal.Stop`. Validated upfront before installing any watch. |
| `OperatingSystem(Signal, OSError)` | Installing or draining the platform `SignalWatch` failed with an OS error. |
| `Poisoned` | The process-global signal registry mutex was poisoned by a panic while locked. |
| `SequenceExhausted(Signal)` | The 64-bit delivery epoch counter for `Signal` overflowed; pending notifications are still delivered before this error surfaces. |
| `EmptySubscription` | `wait_for(&[])` was called with an empty signal slice. |

### Delivery and ownership semantics

- **Coalescing notifications:** Multiple OS deliveries between polls advance the epoch once per non-empty kernel drain. `SignalStream` is a notification stream, not a lossless counter of individual `kill(2)` calls.
- **Independent cursors:** Two overlapping `SignalStream` values subscribed to the same signal each track their own observed epoch. Polling one advances the shared epoch without consuming the other's pending notification.
- **No replay of prior deliveries:** Creating a stream establishes its baseline at the current epoch so signals delivered before `signal_stream(...)` are not replayed.
- **Round-robin fairness:** Each `try_next()` call rotates its starting cursor so a noisy signal cannot starve other signals in the same subscription.
- **Process-lifetime watches:** Watches installed through `core.signal` live in a process-global registry and stay installed even after individual `SignalStream` values are dropped. If a multi-signal request fails partway through kernel installation, watches already installed remain owned by the registry. Coordinate any direct calls to `ignore_signal`, `reset_signal`, or `SignalRegistration.install` with this owner.

---

## Dispositions and synchronous callbacks (`core.sys.signal`)

Use `core.sys.signal` directly when you need raw disposition control, a signal-safe atomic flag, automatic process callbacks, or a scoped callback that captures local state.

### Free functions

| Function | Signature | Platform & behaviour |
|---|---|---|
| `on_signal` | `fn on_signal(sig: Signal, handler: fn()) -> Result<(), SignalError>` | Installs an environment-free process callback on Linux/macOS. A background async worker (`dispatch_async_worker`) polls watches every 10 ms and runs the handler once per coalesced batch. Re-registering replaces the callback. Capturing closures return `SignalError.RequiresOwnedRegistration(sig)`. |
| `ignore_signal` | `fn ignore_signal(sig: Signal) -> Result<(), SignalError>` | Installs `SIG_IGN` on Linux/macOS (or updates an active automatic watch). Rejects `Kill` and `Stop`. Commonly used for `Signal.Pipe`. |
| `reset_signal` | `fn reset_signal(sig: Signal) -> Result<(), SignalError>` | Restores `SIG_DFL` on Linux/macOS (or updates an active automatic watch). Rejects `Kill` and `Stop`. |
| `raise_signal` | `fn raise_signal(sig: Signal) -> Result<(), SignalError>` | Sends `sig` to the current process via `kill(getpid(), signum)`. Returns before an automatic worker necessarily finishes invoking the callback. |

### `SignalFlag` — atomic signal-safe flag

Because `raise_signal` can return before the background signal worker runs an `on_signal` callback, communicate completion from a handler to the main loop through `SignalFlag` (backed by `AtomicBool` with `Acquire`/`Release`/`AcqRel` ordering; implements `Debug` and `Display`):

| Method | Signature | Ordering & behaviour |
|---|---|---|
| `SignalFlag.new` | `fn new() -> SignalFlag` | Creates an unset flag (`false`). Safe in `static` bindings. |
| `set` | `fn set(&self)` | Sets the flag (`Release`). |
| `clear` | `fn clear(&self)` | Clears the flag (`Release`). |
| `take` | `fn take(&self) -> Bool` | Atomically reads the previous value and resets it to `false` (`AcqRel`). |
| `is_set` | `fn is_set(&self) -> Bool` | Reads the current flag state (`Acquire`). |

```verum
mount core.sys.signal.{Signal, SignalFlag, on_signal};

static STOP_REQUESTED: SignalFlag = SignalFlag.new();

fn mark_stop() {
    STOP_REQUESTED.set();
}

fn run_loop() {
    let _ = on_signal(Signal.Int, mark_stop);
    while !STOP_REQUESTED.is_set() {
        do_unit_of_work();
    }
    print("Exiting after SIGINT");
}
```

### `SignalRegistration` — scoped capturing callbacks

On Linux and macOS, `SignalRegistration` is an `affine` resource that owns both the OS disposition watch and a synchronous `fn()` callback that **may capture local data** valid for the registration's lifetime:

| Method | Signature | Behaviour |
|---|---|---|
| `SignalRegistration.install` | `fn install(sig: Signal, handler: fn()) -> Result<SignalRegistration, SignalError>` | Reserves the OS disposition exclusively for `sig` and binds `handler`. |
| `replace` | `fn replace(mut self, handler: fn()) -> SignalRegistration` | Swaps in a new callback; any already-pending notification will invoke the replacement. |
| `dispatch_pending` | `fn dispatch_pending(&self) -> Result<Bool, SignalError>` | Drains the watch on the **calling thread**. Returns `Result.Ok(true)` after invoking `handler` once for a non-empty batch, or `Result.Ok(false)` when quiet. |
| `close` | `fn close(&mut self) -> Result<(), SignalError>` | Explicitly restores the OS disposition that was active before installation. |
| `Drop` | `fn drop(&mut self)` | Automatically restores the previous disposition when the registration is dropped. |

While a `SignalRegistration` is active, it holds exclusive ownership of that signal's OS disposition: other watches, `ignore_signal`, and `reset_signal` cannot overwrite it until `close()` or drop restores the disposition.

### `SignalError`

`SignalError` implements `Debug`, `Display`, `Describable`, `PartialEq`, and `Eq`.

| Variant | Cause |
|---|---|
| `Uncatchable(Signal)` | Attempted to handle, ignore, or reset `Signal.Kill` or `Signal.Stop`. |
| `InvalidSignal(Int)` | Unrecognised platform signal number. |
| `RequiresOwnedRegistration(Signal)` | Passed a capturing closure to `on_signal` or `SignalGuard.install`; use `SignalRegistration.install` instead. |
| `RegistrationFailed(Int)` | Kernel watch or `sigaction` installation/restoration failed, or the disposition is already exclusively reserved. |
| `RaiseFailed(Signal, Int)` | `kill(2)` failed with the carried OS `errno` code. |
| `Unsupported(Signal)` | Operation has no backend on the target platform (for example, Windows). |

---

## Shell RAII guards (`core.shell.signal`)

For CLI utilities and scripts, `core.shell.signal` (Ring 5) layers generation-tracked RAII guards over `core.sys.signal`:

| Item | Signature | Behaviour |
|---|---|---|
| `SignalGuard` | `@must_consume public type affine SignalGuard` | Holds a signal registration generation; `SignalGuard.install(sig, handler) -> Result<SignalGuard, SignalError>`, `release(mut self)`, and `Drop`. Releasing the current guard restores the previous OS disposition; releasing a superseded guard leaves the newer handler active. |
| `trap` | `fn trap(sig: Signal, handler: fn()) -> Result<(), SignalError>` | Installs a non-capturing process handler (alias for `on_signal`). |
| `on_interrupt` | `fn on_interrupt(handler: fn()) -> Result<(), SignalError>` | Installs a handler for `Signal.Int`. |
| `on_terminate` | `fn on_terminate(handler: fn()) -> Result<(), SignalError>` | Installs a handler for `Signal.Term`. |
| `cleanup_on_exit` | `fn cleanup_on_exit(handler: fn()) -> Result<(), SignalError>` | Installs `handler` for `Signal.Int`, `Signal.Term`, and `Signal.Hup`. |
| `with_trap` | `fn with_trap<T>(sig: Signal, handler: fn(), body: fn() -> T) -> T` | Installs `handler` via `SignalGuard` for the duration of `body()`, then releases the guard (panics if installation fails). |
| `with_interrupt_trap` | `fn with_interrupt_trap<T>(handler: fn(), body: fn() -> T) -> T` | `with_trap` specialised for `Signal.Int`. |
| `with_signal_ignored` | `fn with_signal_ignored<T>(sig: Signal, body: fn() -> T) -> T` | Ignores `sig` during `body()` and restores `SIG_DFL` afterwards. |

---

## Current limitations and status

:::warning{title="Freestanding Linux AArch64 capturing handlers"}
A freestanding native Linux AArch64 binary that installs a capturing `SignalRegistration` handler currently fails at link time because its closure allocation and exception paths reference memory, I/O, and POSIX thread-local storage symbols. Non-capturing handlers and hosted builds are unaffected.
:::

- **Windows coverage:** `Signal.to_raw` and `Signal.from_raw` map `Int`, `Term`, and `Abort` on Windows, but `core.signal` and the callback/disposition APIs in `core.sys.signal` have backends only on Linux and macOS (`SignalError.Unsupported` on other targets).
- **Exclusive disposition ownership:** Only one kernel watch (`core.signal`'s global registry, `on_signal`, or a `SignalRegistration`) may reserve a given signal's OS disposition at a time.

| Module | Status | Test suite |
|---|---|---|
| `core.signal` | `partial` | [`core-tests/signal`](https://github.com/verum-lang/verum/tree/main/core-tests/signal) |
| `core.sys.signal` | `partial` | [`core-tests/sys/signal`](https://github.com/verum-lang/verum/tree/main/core-tests/sys/signal) |

---

## See also

- **[`core.sys`](/docs/stdlib/sys)** — platform syscall layers, `OSError`, and `SignalWatch` internals.
- **[`core.async`](/docs/stdlib/async)** — `select`, `AsyncIterator`, `CancellationToken`, and timers.
- **[`core.shell`](/docs/stdlib/shell)** — scripting helpers and `core.shell.signal`.
- **[`core.sync`](/docs/stdlib/sync)** — atomic primitives backing `SignalFlag` and `DeliveryEpoch`.
- **[`core.runtime`](/docs/stdlib/runtime)** — worker pool driving automatic signal callbacks.
