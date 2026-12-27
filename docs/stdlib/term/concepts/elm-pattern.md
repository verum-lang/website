---
sidebar_position: 2
title: The Elm pattern
description: Model / update / view / subscriptions in Verum, with full async integration.
status: partial
status_detail: "Conceptual guide to core.term.app's Model / Command / Subscription architecture; core-tests/term/app/command is stable and core-tests/term/app/accessibility is complete, while the full event loop and prompts remain unverified in INVENTORY.md."
---

# The Elm pattern in Verum

Verum's TUI framework is built around The Elm Architecture (TEA): a pure
state-transition function, a pure view function, and a reified description
of the side-effecting runtime actions (commands) the runtime should perform
— distinct from Verum's compile-time computational properties. TEA is not just a stylistic
choice — it is what lets the framework give you structured concurrency,
deterministic tests, and safe cancellation for free.

```mermaid
flowchart LR
    subgraph Runtime
      E["Event<br/>Keyboard / Mouse / Resize"] --> H["handle_event"]
      H --> Msg
      Msg --> U["update(self, msg)"]
      U --> Cmd[Command]
      U --> State[(New state)]
      Cmd --> Disp["dispatch<br/>Sync · Async · Tick · Batch · Sequence"]
      Disp --> Msg
      Sub["Subscription<br/>Interval · Every · Once · Stream"] --> Msg
      State --> V[view]
      V --> F[(Frame)]
      F --> R[Render]
    end
```

## Quick start {#quick-start}

Drive a pure TEA `update` state machine directly in `main()` and verify the emitted `Command` values:

```verum
mount core.term.app.command.{Command, none, quit};

type CounterMsg is Inc | Dec | Quit;
type ElmCounter is { value: Int };

implement ElmCounter {
    fn update(&mut self, msg: CounterMsg) -> Command<CounterMsg> {
        match msg {
            CounterMsg.Inc => { self.value += 1; none() }
            CounterMsg.Dec => { self.value -= 1; none() }
            CounterMsg.Quit => quit(),
        }
    }
}

fn main() {
    let mut app = ElmCounter { value: 0 };
    assert(app.update(CounterMsg.Inc).is_noop());
    assert(app.update(CounterMsg.Inc).is_noop());
    assert(app.update(CounterMsg.Dec).is_noop());
    assert(!app.update(CounterMsg.Quit).is_noop());
    assert_eq(app.value, 1);
    print(f"term elm ok: value={app.value}");
}
```

## The `Model` protocol

```verum
public type Model is protocol {
    type Msg;

    fn init(@noescape &self) -> Command<Self.Msg> { Command.Noop }
    fn update(@noescape &mut self, msg: Self.Msg) -> Command<Self.Msg>;
    fn view(@noescape &self, @noescape frame: &mut Frame);
    fn handle_event(@noescape &self, event: Event) -> Maybe<Self.Msg> { Maybe.None }
    fn subscriptions(@noescape &self) -> Subscription<Self.Msg> { Subscription.None }
    fn on_quit(@noescape &mut self) {}
};
```

Only `update` and `view` are mandatory. The others have sensible defaults.

### `init`

Returns the first `Command` to dispatch at startup. Use it for loading
persisted state, priming caches, or registering a one-shot greeter tick.

### `update`

Must be **pure**. Given a `Msg`, update `self` and return a `Command`
describing *what the runtime should do next*. Don't perform I/O here;
reify it as `Command.Async(future)` or `Command.Tick(duration, thunk)`.

### `view`

Must be **pure** and **deterministic** in `self`. Called at most once per
frame; no mutation outside the provided `Frame`.

### `handle_event`

Maps a low-level `Event` into a high-level `Msg`. Return `None` to ignore
the event. This method is also the place to filter out events you don't
care about — e.g. returning `None` for `Event.Mouse(_)` when your app is
keyboard-only.

### `subscriptions`

Declaratively describes message sources the runtime should poll on each frame: timers (`interval`, `every`, `once`) and custom `AppStream<Msg>` adapters (`sub_from_stream`). The loop tracks active subscriptions inside its cooperative `AppPlan` queue and drops them automatically on exit.

### `on_quit`

Invoked after the event loop exits and before the terminal is restored.
Use it to flush state, log a final summary, etc.

## Commands — outgoing runtime actions {#commands-out-going-effects}

```verum
public type Command<Msg> is
    | Noop
    | Perform(fn() -> Msg)                          // sync thunk
    | Async(Heap<dyn AppFuture<Msg>>)         // async future
    | Batch(List<Command<Msg>>)                     // parallel fan-out
    | Sequence(List<Command<Msg>>)                  // serial chain
    | Tick(Duration, fn() -> Msg)                   // delayed thunk
    | Quit;                                         // exit runtime
```

### Builders

| Factory | Example |
|---|---|
| `none()` | `none()` |
| `perform(thunk)` | `perform(\|\| Msg.Loaded(read_file()))` |
| `task(fut)` | `task(FetchUsersTask.new(url))` (`fut: F where F: AppFuture<Msg>`) |
| `batch([a, b])` | kicks both in parallel |
| `sequence([a, b])` | `a` completes before `b` starts |
| `tick(Duration.from_millis(500), \|\| Msg.Timeout)` | one-shot |
| `quit()` | graceful shutdown |

### Combinators

`Command` provides an applicative-style DSL:

```verum
let c = task(load_profile())
    .and(task(load_friends()))          // fan-out
    .then(perform(|| Msg.Ready));       // serial
```

`and` absorbs `Noop` and flattens nested `Batch`es; `then` flattens nested
`Sequence`s. Both preserve ordering semantics.

## Subscriptions — incoming streams

```verum
public type Subscription<Msg> is
    | None
    | Interval(Duration, fn() -> Msg)
    | Every(Duration, fn(Instant) -> Msg)
    | Once(Duration, fn() -> Msg)
    | StreamSub(Heap<dyn AppStream<Msg>>)
    | Batch(List<Subscription<Msg>>);
```

For an animation tick every 60 ms, pass a callback of type `fn() -> Msg`
to `interval(Duration.from_millis(60), on_tick)`.
To combine a clock and a filesystem watcher, pass the watcher's owned stream to the subscription.

```verum
mount core.term.app.subscription.AppStream;

fn clock_and_watcher<Msg>(
    watcher: Heap<dyn AppStream<Msg>>,
    on_clock: fn(Instant) -> Msg,
) -> Subscription<Msg> {
    sub_batch([
        every(Duration.from_secs(1), on_clock),
        sub_from_stream(watcher),
    ])
}
```

## Execution model

Both `run(model)` and `run_async(model)` drive the same cooperative `run_loop(model)` (`core/term/app/app.vr`). The loop seeds an active `List<AppPlan<M.Msg>>` queue with `model.init()` and `model.subscriptions()`, then repeats:

```mermaid
flowchart LR
    R[Render Frame] --> S[Step AppPlans<br/>≤64 steps / plan]
    S --> U[model.update → enqueue AppPlan]
    U --> P[Event poll<br/>16ms budget]
    P --> R
    P --> E[handle_event → update]
    E --> S
```

Each active `AppPlan` is polled with `noop_context()` up to 64 steps per tick (preventing a message flood from starving render), and terminal input is polled with a 16 ms frame budget (≈ 60 FPS).

On exit — `Command.Quit`, `Ctrl+C`, input EOF, or a terminal I/O error — the runtime:

1. exits the tick loop and stops polling active `AppPlan` nodes;
2. invokes `model.on_quit()`;
3. restores terminal state (alt-screen leave, raw mode off, cursor show);
4. drops remaining `AppPlan` nodes as the loop returns and hands back `IoResult<()>` to the caller.

## Testing `update`

Because `update` is pure, unit-testing is trivial:

```verum
@test
fn increments_counter() {
    let mut m = CounterModel { counter: 0 };
    let cmd = m.update(Msg.Increment);
    assert_eq(m.counter, 1);
    assert(cmd.is_noop());
}
```

The `view` function is equally testable against a mock `Frame`/`Buffer`.
Snapshot testing compares the resulting `Buffer.to_lines()` to a checked-in
expected output — see the [testing guide](../guides/testing-tui.md).
