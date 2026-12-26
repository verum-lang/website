---
sidebar_position: 1
title: Async commands & subscriptions
description: Side effects done the Verum way — reified, cancellable, async.
status: partial
status_detail: "Guide to Command and Subscription in core.term.app; core-tests/term/app/command is stable, while subscriptions and full event-loop execution remain unverified in INVENTORY.md."
---

# Async commands & subscriptions

The `Command` / `Subscription` duality is how a TUI app keeps `update` pure
while still doing real work — network, disk, timers, streams. This page is
a working guide; for the types themselves see [the Elm pattern](../concepts/elm-pattern.md).

## TL;DR

| You want… | Use this |
|---|---|
| Run a sync thunk and turn its return value into a `Msg` | `perform(thunk)` |
| Kick an async future, deliver its result as a `Msg` | `task(future)` |
| Several commands in parallel | `batch([c1, c2, c3])` |
| Several commands sequentially | `sequence([c1, c2, c3])` |
| One-shot timer → Msg after `d` | `tick(d, \|\| Msg.Timeout)` |
| Periodic tick | `interval(d, \|\| Msg.Tick)` |
| Tick with timestamp | `every(d, \|t\| Msg.Clock(t))` |
| Receive from an owned `Heap<dyn Stream<Item = Msg>>` | `sub_from_stream(stream)` |
| Quit | `quit()` |

All async work observes the app's global `CancellationToken` — when the
user quits, every available future is notified and bows out cleanly.

## Example: fetch data

```verum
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
        task(async { Msg.Loaded(fetch_users().await) })
    }

    fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Load => {
                self.loading = true;
                self.error = None;
                task(async { Msg.Loaded(fetch_users().await) })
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
fn timer_and_stream<Msg>(
    log_stream: Heap<dyn Stream<Item = Msg>>,
    on_tick: fn() -> Msg,
) -> Subscription<Msg> {
    sub_batch([
        interval(Duration.from_millis(60), on_tick),
        sub_from_stream(log_stream),
    ])
}
```

Both run concurrently; the loop drains messages round-robin.

## Cancellation

All tasks spawned from `Command.Async`, `Command.Tick`, and every
`Subscription` variant observe the app's `CancellationToken`. On quit:

1. Loop breaks out (returns `Ok(())` or whatever error).
2. `cancel_src.cancel()` flips the token.
3. Every running task checks `token.is_cancelled()` and returns early.
4. Their `Sender<Msg>` clones drop, closing the channel.
5. `model.on_quit()` runs; terminal is restored.

You rarely need to write explicit cancellation handling; it is all wired.
If you're doing something exceptional (e.g. keeping a TCP connection open
after the UI exits), spawn your own task with `core.async.spawn` outside
the Command system.

## Backpressure

The message channel is unbounded. A stream that produces faster than the
loop can `update` will grow the channel buffer until memory pressure.
Two remedies:

1. **Throttle / debounce at the source.**
   ```verum
   let throttled = raw.throttle(1, Duration.from_millis(50));
   ```

   For the stream type accepted by the subscription, see [Backpressure](../concepts/event-loop.md#backpressure).
2. **Drop duplicates in `update`.** If the newest Msg supersedes older
   ones, just discard the stale state transition.

## Testing async commands

Because `Command` is a *value*, not an effect, you can inspect it:

```verum
@test
fn increment_starts_no_fetch() {
    let mut m = State.default();
    let cmd = m.update(Msg.Increment);
    assert(cmd.is_noop());
}

@test
fn load_starts_fetch_task() {
    let mut m = State.default();
    let cmd = m.update(Msg.Load);
    match cmd {
        Command.Async(_) => {}
        _ => panic("expected an async command"),
    }
}
```

Drop into an integration test with a real runtime when you want to exercise
the full path.
