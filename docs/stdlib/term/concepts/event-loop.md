---
sidebar_position: 3
title: The event loop
description: How events flow from termios up to update, and how async commands round-trip back.
status: partial
status_detail: "Conceptual guide to the core.term event loop; core-tests/term/app/command is stable, core-tests/term/app/accessibility is complete, and core-tests/term/event/{keys, types} and app/prompt pass under the interpreter (partial), while full live TTY loop execution requires separate validation."
---

# The event loop

Understanding the runtime's loop is the key to reasoning about performance,
ordering, and concurrency in a TUI app. This page walks through one tick of
the loop end-to-end.

## Quick start {#quick-start}

Construct `Event.Key` and `Event.Resize` inputs and inspect their classification helpers:

```verum
mount core.term.event.keys.{KeyCode};
mount core.term.event.types.{Event, KeyEvent, ResizeEvent};

fn main() {
    let esc = KeyEvent.press(KeyCode.Escape);
    let key_ev = Event.Key(esc);
    let resize_ev = Event.Resize(ResizeEvent.new(100, 30));
    assert(esc.is_escape());
    assert(key_ev.is_key());
    assert(resize_ev.is_resize());
    print(f"term event loop ok: {resize_ev.is_resize()}");
}
```

## The tick

```mermaid
sequenceDiagram
    autonumber
    participant U as User
    participant K as Kernel (tty)
    participant S as EventStream
    participant L as Main loop
    participant Q as AppPlan queue
    participant M as Model

    L->>+L: draw(frame) { model.view(frame) }
    L->>Q: step active plans (up to 64 steps / plan, noop_context)
    Q-->>L: ready Msg
    L->>M: update(msg)
    M-->>L: Command
    L->>Q: enqueue AppPlan
    U->>K: keypress
    K->>S: byte stream
    L->>S: poll_result(16ms)
    S-->>L: Event
    L->>M: handle_event(Event) -> Maybe<Msg>
    L->>M: update(msg)
    M-->>L: Command
    L->>Q: enqueue AppPlan
    L->>L: next tick
```

Each tick performs **render → step active plans → poll**. Under no load,
`run_loop` blocks in `events.poll_result(frame_budget)` for up to one frame
(16 ms), then unblocks on either an event or the timeout — yielding a steady
~60 FPS cadence even when idle, so `Subscription.Interval` and `Once` timers
fire on schedule.

## Frame budget

The frame budget is fixed at 16 ms (~60 FPS) inside `run` and `run_async`.
Applications that require a different poll timeout drive `Terminal` and
`EventStream.poll_result` directly.

## Message priority

Inside a single tick, active command and subscription plans step **before**
the event poll. Messages produced by `Command.Async`, timers, or streams
therefore update model state before the next keypress is processed. Each plan
is capped at 64 steps per tick so a busy producer cannot starve terminal input.

## Async commands — round trip

```mermaid
flowchart LR
    update -->|"Command.Async(fut)"| P[AppPlan queue]
    P -->|poll_msg| F["AppFuture&lt;Msg&gt;"]
    F -->|"Poll.Ready(msg)"| M[Model.update]
    M -->|Command| P
```

* `Command.Async` wraps a `Heap<dyn AppFuture<Msg>>` (constructed via
  `task(fut)` from `core.term.app.command`), polled cooperatively on each tick
  inside `run_loop` with `noop_context()`.
* When `poll_msg` returns `Poll.Ready(msg)`, the message feeds directly into
  `model.update(msg)` and any resulting command enters the active plan queue.
* On `Command.Quit` or `Ctrl+C`, `run_loop` breaks out of the tick loop,
  invokes `model.on_quit()`, and restores the terminal with `terminal.restore()`.

## Subscriptions — round trip

`model.subscriptions()` is registered as an active `AppPlan` on startup:

| Variant | Runtime behaviour |
|---|---|
| `Interval(d, f)` | Polls monotonic `Instant.now()` each tick and emits `f()` whenever `d` elapses |
| `Every(d, f)` | Same as `Interval`, passing the tick `Instant` to `f(now)` |
| `Once(d, f)` | Fires `f()` once after `d` elapses and completes |
| `StreamSub(s)` | Polls `Heap<dyn AppStream<Msg>>` via `poll_msg_next`, emitting items until `Maybe.None` |
| `Batch([s…])` | Expands child subscriptions as concurrent work nodes inside the plan |

When `Command.Quit` or `Ctrl+C` exits the loop, active plans stop being polled,
`model.on_quit()` and `terminal.restore()` run, and remaining plans are dropped
when the loop returns.

## Ordering guarantees

* Commands produced from a single `update` call are queued in the order
  written inside `Batch`/`Sequence`.
* `Sequence(a, b)` guarantees `a` completes before `b` starts.
* `Batch(a, b)` fans child commands out without a strict completion order.
* Inside a tick, ready nodes drain FIFO up to the 64-step per-plan cap.

## Global hotkeys

Regardless of `handle_event`, the runtime intercepts:

* `Ctrl+C` → graceful quit (exits the loop, calls `model.on_quit()`, and
  restores the terminal).
* `Ctrl+Z` suspend / resume with `SIGTSTP`/`SIGCONT` cooperation is
  unimplemented.

The `Ctrl+C` check runs *before* `handle_event` and is unconditional, so
`handle_event` cannot suppress it.

## Backpressure

Because each active plan steps up to 64 times per tick, fast streams can
saturate their per-tick budget. Wrap high-frequency producers with
`throttle`/`debounce` from `core.async.stream.StreamExt`:

```verum
let throttled = raw_stream.throttle(1, Duration.from_millis(50));
```

`sub_from_stream` takes an owned `Heap<dyn AppStream<Msg>>`. Pass a stream
that already has this trait-object type. For example, applying `Heap.new` to
the throttled stream from `stream_once(7)` produces a heap containing its
concrete type; passing that value directly to `sub_from_stream` raises `E400`.
