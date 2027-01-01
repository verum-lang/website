---
sidebar_position: 1
title: Async commands & subscriptions
description: Side effects done the Verum way — reified, cancellable, async.
status: partial
status_detail: "Guide to Command and Subscription in core.term.app; core-tests/term/app/command is stable and core-tests/term/app/subscription carries partial interpreter coverage (factories and AppStream polling), while live TTY event-loop execution and native AOT parity are tracked separately."
---

# Async commands & subscriptions

The `Command` / `Subscription` duality is how a TUI app keeps `update` pure
while still doing real work — network, disk, timers, streams. This page is
a working guide; for the types themselves see [the Elm pattern](../concepts/elm-pattern.md).

## Quick start {#quick-start}

Compose parallel (`batch`) and serial (`sequence`) commands alongside timer subscriptions (`interval`, `once`, `sub_batch`):

```verum
mount core.time.Duration;
mount core.term.app.command.{Command, batch, none, quit, sequence};
mount core.term.app.subscription.{
    Subscription, none as sub_none, interval, once, batch as sub_batch,
};

type Msg is Loaded | Tick | Done;

fn emit_tick() -> Msg { Msg.Tick }
fn emit_done() -> Msg { Msg.Done }

fn main() {
    let par: Command<Msg> = batch([none(), quit()]);
    let seq: Command<Msg> = sequence([none(), none()]);
    let sub: Subscription<Msg> = sub_batch([
        sub_none(),
        interval(Duration.from_millis(500), emit_tick),
        once(Duration.from_secs(2), emit_done),
    ]);
    assert(!par.is_noop());
    assert(!seq.is_noop());
    assert(sub is Subscription.Batch(_));
    print("term async commands ok\n");
}
```

## TL;DR

| You want… | Use this |
|---|---|
| Run a sync thunk and turn its return value into a `Msg` | `perform(thunk)` |
| Kick an `AppFuture<Msg>` task, deliver its result as a `Msg` | `task(app_future)` |
| Several commands in parallel | `batch([c1, c2, c3])` |
| Several commands sequentially | `sequence([c1, c2, c3])` |
| One-shot timer → Msg after `d` | `tick(d, \|\| Msg.Timeout)` |
| Periodic tick | `interval(d, \|\| Msg.Tick)` |
| Tick with timestamp | `every(d, \|t\| Msg.Clock(t))` |
| Receive from an owned `Heap<dyn AppStream<Msg>>` | `sub_from_stream(stream)` |
| Quit | `quit()` |

The application loop (`run` and `run_async` in `core.term.app`) executes
commands and subscriptions cooperatively in a single `AppPlan` queue polled with
`noop_context()` on each frame (up to 64 steps per plan per tick). When
the model emits `Command.Quit` or the user presses `Ctrl+C`, the loop exits and
stops polling active plans, invokes `model.on_quit()`, restores the terminal,
and drops remaining `AppPlan`s when the loop returns.

## Example: fetch data

`task(fut)` accepts any type implementing `AppFuture<Msg>` (`fn poll_msg(@noescape &mut self, @noescape cx: &mut Context) -> Poll<Msg>`), not a bare `async { ... }` block (there is no blanket impl from `Future` to `AppFuture`):

```verum
mount core.async.poll.Poll;
mount core.async.waker.Context;
mount core.term.app.command.{AppFuture, Command, none, task};

type FetchUsersTask is { done: Bool };

implement AppFuture<Msg> for FetchUsersTask {
    fn poll_msg(@noescape &mut self, @noescape _cx: &mut Context) -> Poll<Msg> {
        Poll.Ready(Msg.Loaded(fetch_users_sync()))
    }
}

type State is {
    loading: Bool,
    users: List<User>,
    error: Maybe<Text>,
};

type Msg is
    | Load
    | Loaded(Result<List<User>, Text>);

implement Model for State {
    type Msg = Msg;

    fn init(&self) -> Command<Msg> {
        task(FetchUsersTask { done: false })
    }

    fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Load => {
                self.loading = true;
                self.error = None;
                task(FetchUsersTask { done: false })
            }
            Loaded(Ok(users)) => {
                self.loading = false;
                self.users = users;
                none()
            }
            Loaded(Err(e)) => {
                self.loading = false;
                self.error = Some(e);
                none()
            }
        }
    }

    fn view(&self, f: &mut Frame) { /* … */ }
}
```

* `init` kicks the first fetch.
* `update` on `Load` starts another fetch.
* `Loaded(Ok|Err)` records the result. No `.await` in `update` — only value
  construction.

## Example: a clock

```verum
implement Model for ClockApp {
    type Msg = Msg;
    fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Tick(now) => { self.time = now; none() }
        }
    }
    fn subscriptions(&self) -> Subscription<Msg> {
        every(Duration.from_secs(1), |now| Msg.Tick(now))
    }
    fn view(&self, f: &mut Frame) { /* show self.time */ }
}
```

## Example: combining timer + stream

```verum
mount core.term.app.subscription.AppStream;

fn timer_and_stream<Msg>(
    log_stream: Heap<dyn AppStream<Msg>>,
    on_tick: fn() -> Msg,
) -> Subscription<Msg> {
    sub_batch([
        interval(Duration.from_millis(60), on_tick),
        sub_from_stream(log_stream),
    ])
}
```

Both are stepped cooperatively inside the active `AppPlan` queue on each frame.

## Cancellation and shutdown {#cancellation}

Because `run` / `run_async` own every active `AppPlan` directly on the UI loop (without spawning detached background tasks or an MPSC channel), shutdown is deterministic:

1. `Command.Quit`, `Ctrl+C`, input EOF, or a terminal I/O error breaks out of the loop and stops polling active `AppPlan`s.
2. `model.on_quit()` runs.
3. `terminal.restore()` leaves raw mode and restores the screen.
4. Remaining `AppPlan`s — including pending `AppFuture`, `Tick`, and `Subscription` nodes — are dropped when the loop returns.

If you need non-blocking background I/O (such as network requests that must not stall the UI tick), run your own task with `core.async.spawn` communicating through a bounded channel and poll `try_recv()` inside an `AppFuture` or `AppStream` adapter.

## Backpressure

Each active `AppPlan` is stepped at most **64 times per frame** so a fast-producing `AppStream` cannot starve rendering or keyboard input. Still, keep your `AppStream` implementations bounded:

1. **Throttle or coalesce inside the `AppStream` adapter** (or read from a bounded channel) so `poll_msg_next` returns `Poll.Pending` once the current frame's budget is spent.
   For details on the cooperative polling loop, see [Backpressure](../concepts/event-loop.md#backpressure).
2. **Drop duplicates in `update`.** If the newest `Msg` supersedes older ones, overwrite the pending state directly.

## Testing async commands

Because `Command` is a *value*, not an effect, you can inspect it:

```verum
@test
fn loaded_starts_no_fetch() {
    let mut m = State { loading: true, users: [], error: None };
    let cmd = m.update(Msg.Loaded(Result.Ok([])));
    assert(!m.loading);
    assert(cmd.is_noop());
}

@test
fn load_starts_fetch_task() {
    let mut m = State { loading: false, users: [], error: None };
    let cmd = m.update(Msg.Load);
    match cmd {
        Command.Async(_) => {}
        _ => panic("expected an async command"),
    }
}
```

Drop into an integration test with a real runtime when you want to exercise
the full path.
