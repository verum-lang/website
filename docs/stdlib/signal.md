---
title: signal
description: Subscribe to process signals on Linux and macOS
status: partial
---

# `core.signal`

On Linux and macOS, use `core.signal` to wait for a process signal or to keep a subscription open across several deliveries. Signal names come from `core.sys.signal.Signal`.

## Wait for one signal

| Function | Successful result |
| --- | --- |
| `ctrl_c()` | `()` after `Signal.Int` |
| `terminate()` | `()` after `Signal.Term` |
| `hup()` | `()` after `Signal.Hup` |
| `shutdown_signals()` | The first observed `Signal.Int`, `Signal.Term`, or `Signal.Hup` |
| `wait_for(signals)` | One signal from the supplied slice |

Each function is asynchronous and returns a `Result` with error type `SignalStreamError` (`Result<(), SignalStreamError>` for `ctrl_c`, `terminate`, and `hup`; `Result<Signal, SignalStreamError>` for `shutdown_signals` and `wait_for`). `wait_for` returns `SignalStreamError.EmptySubscription` for an empty slice.

## Keep a subscription open

`signal_stream(signals)` registers the requested signals and returns `Result<SignalStream, SignalStreamError>`. A terminal application can subscribe to window-size changes once and keep the stream alongside its other inputs.

```verum
mount core.signal.{signal_stream, SignalStream, SignalStreamError};
mount core.sys.signal.Signal;

fn window_changes() -> Result<SignalStream, SignalStreamError> {
    let signals = [Signal.Winch];
    signal_stream(&signals)
}
```

- `stream.try_next()` returns `Result.Ok(Maybe.Some(signal))` for a pending notification or `Result.Ok(Maybe.None)` when there is none. It acquires the registry lock and returns without waiting for a delivery.
- `stream.next().await` returns `Maybe.Some(Result.Ok(signal))` on delivery and `Maybe.Some(Result.Err(error))` on a polling failure. An empty stream returns `Maybe.None` immediately. An active stream polls again after an asynchronous 20 ms sleep when nothing is pending.
- `SignalStream` implements `AsyncIterator` with item type `Result<Signal, SignalStreamError>`.

Each subscription starts at the current delivery state. Two overlapping subscriptions can both observe a later delivery, and polling one leaves the other's notification available. Repeating a signal in the input creates one subscription to that signal. Multiple deliveries can coalesce into one notification.

## Registration and errors

The process retains each kernel watch for its lifetime, including after individual streams are dropped. Coordinate any direct changes to the same signal's disposition with that owner. If registering a set fails partway, registrations that already succeeded remain owned by the process.

`SignalStreamError.Uncatchable(signal)` identifies `Signal.Kill` or `Signal.Stop`. `SignalStreamError.OperatingSystem(signal, error)` preserves a platform error from registering or polling the watch. `SignalStreamError.Poisoned` reports a poisoned registry lock. `SignalStreamError.SequenceExhausted(signal)` reports exhaustion of the notification sequence for that signal.

## Automatic callbacks

On macOS and Linux, `core.sys.signal.on_signal(signal, handler)` registers a
synchronous `fn()` with no captures. A runtime worker receives operating-system
notifications and invokes the current callback. The process can receive several
instances of a signal before the worker runs. The callback runs once for that
batch. A subsequent registration replaces the callback for future deliveries.

`raise_signal` can return before the worker invokes the callback. A caller that
needs to observe completion can wait for an atomic counter or a
`core.sys.signal.SignalFlag` (`set()`, `clear()`, `take()`, `is_set()`) updated
by the handler.

`core.shell.signal.SignalGuard.install(signal, handler)` associates the callback
with a guard. Releasing the current guard restores the previous operating-system
disposition. Releasing an older guard leaves its replacement active. A callback
that captures data returns `SignalError.RequiresOwnedRegistration(signal)` from
`on_signal`. Use a scoped registration to control where and when such a callback
runs.

## Scoped callback delivery

On macOS and Linux, `core.sys.signal.SignalRegistration.install(signal, handler)`
acquires a watch and stores a synchronous `fn()` in an `affine` registration.
The handler can capture data that remains valid for the registration. Call
`dispatch_pending()` on the thread that should run the handler. It returns
`Result.Ok(true)` after one callback for a nonempty batch of signals, or
`Result.Ok(false)` when the watch is quiet.

`registration.replace(handler)` returns the registration with its new callback.
The new callback receives any pending notification. `close()` (or dropping the
registration) restores the previous disposition. A scoped registration prevents
other watches and the raw `ignore_signal` and `reset_signal` operations from
changing its disposition.
With no active watch, `ignore_signal` installs the operating system's ignore
action and `reset_signal` reinstates its default action. Both reject `Signal.Kill`
and `Signal.Stop`.

A freestanding native Linux AArch64 application that installs a capturing
handler currently stops at link time. Its allocation and exception paths
reference memory and I/O functions and the POSIX thread-local storage API.
