---
sidebar_position: 5
title: Testing TUI apps
description: Unit tests for update, snapshot tests for view, and integration tests with a virtual terminal.
status: partial
status_detail: "Guide to testing core.term models and Buffer snapshots; core-tests/term/app/command is stable and core-tests/term/app/accessibility is complete, while Layer 3 rendering and full app-loop suites remain unverified in INVENTORY.md."
---

# Testing TUI applications

Because the Elm architecture reifies side-effecting runtime actions as `Command` values and
`view` is a pure function, Verum TUI apps are unusually amenable to
testing. Three layers of tests cover the whole stack:

## Quick start {#quick-start}

Run a deterministic model transition directly in `main()` without starting a terminal backend:

```verum
mount core.term.app.command.{Command, none};

type Msg is Increment | Decrement;
type Counter is { count: Int };

implement Counter {
    fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Msg.Increment => { self.count += 1; none() }
            Msg.Decrement => { self.count -= 1; none() }
        }
    }
}

fn main() {
    let mut m = Counter { count: 0 };
    let cmd = m.update(Msg.Increment);
    assert_eq(m.count, 1);
    assert(cmd.is_noop());
    print(f"term testing ok: count={m.count}");
}
```

## 1. Unit-test `update`

The two models below are YOURS, not the library's — a TUI model is
whatever record your `update` is implemented on. Both `CounterModel`
and `DataModel` are spelled out here so every test block on this page
stands alone:

```verum
mount core.async.poll.Poll;
mount core.async.waker.Context;
mount core.term.app.command.{AppFuture, Command, none, task};
mount core.term.event.{Event, KeyCode};
mount core.term.layout.Rect;
mount core.term.render.Buffer;
mount core.term.style.Style;
mount core.term.widget.{Block, Borders, Line, Paragraph, Widget};

type Msg is Increment | Decrement | Load;

type CounterModel is { count: Int };

implement CounterModel {
    public fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Msg.Increment => { self.count += 1; none() }
            Msg.Decrement => { self.count -= 1; none() }
            Msg.Load      => none(),
        }
    }

    public fn handle_event(&self, ev: Event) -> Maybe<Msg> {
        match ev {
            Event.Key(k) if k.code() is KeyCode.Up   => Maybe.Some(Msg.Increment),
            Event.Key(k) if k.code() is KeyCode.Down => Maybe.Some(Msg.Decrement),
            _ => Maybe.None,
        }
    }

    public fn widget(&self) -> Paragraph {
        Paragraph.new().text([Line.raw(" ↑ increment · ↓ decrement ")])
            .block(Block.new().borders(Borders.ALL).title(f" Counter: {self.count} "))
            .style(Style.new())
    }
}

type LoadRowsTask is ();

implement AppFuture<Msg> for LoadRowsTask {
    fn poll_msg(@noescape &mut self, @noescape _cx: &mut Context) -> Poll<Msg> {
        Poll.Ready(Msg.Increment)
    }
}

type DataModel is { rows: List<Text>, loading: Bool };

implement DataModel {
    public fn default() -> DataModel {
        DataModel { rows: [], loading: false }
    }

    public fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Msg.Load => {
                self.loading = true;
                task(LoadRowsTask)
            }
            _ => none(),
        }
    }
}

@test
fn increment_bumps_counter() {
    let mut m = CounterModel { count: 0 };
    let cmd = m.update(Msg.Increment);
    assert_eq(m.count, 1);
    assert(cmd.is_noop());
}

@test
fn load_dispatches_async_fetch() {
    let mut m = DataModel.default();
    let cmd = m.update(Msg.Load);
    match cmd {
        Command.Async(_) => {}       // good — we asked for a task
        _ => panic("expected Async"),
    }
}
```

Because `update` is pure, you can drive entire user journeys with a list
of `Msg`s and assert the final model state — no mocking required.

## 2. Snapshot-test `view`

Render into a buffer of fixed size and compare its string projection:

`Frame` has no public constructor — a test cannot build one — so a
snapshot test goes one level down, to the `Buffer` a widget renders
into. `Widget.render(area, buf)` is the seam:

```verum
@test
fn counter_renders_expected_frame() {
    let m = CounterModel { count: 7 };
    let mut buf = Buffer.new(30, 5);
    m.widget().render(Rect.new(0, 0, 30, 5), &mut buf);

    let lines = buf.to_lines();
    assert_eq(lines[0], "╭ Counter: 7 ────────────────╮");
    assert_eq(lines[1], "│ ↑ increment · ↓ decrement  │");
}
```

`Buffer` also carries `from_rect`, `get`, `set_string`, `set_style`,
`fill`, `merge` and `reset`.

:::caution{title="No snapshot helper"}
`snapshot_assert` and `core.test.snapshot` do not exist — there is no
`core/test/` directory. Compare against literals as above, or write the
file yourself; nothing in the library does the write-then-diff dance.
:::

## 3. Integration tests with a virtual terminal

:::caution{title="No virtual terminal harness"}
`core.term` provides seven submodules (`raw`, `event`, `style`, `render`,
`layout`, `widget`, and `app`). It does not ship a `core.term.testing`
module, a virtual terminal harness, or a fake-clock async executor.
:::

To test multi-step event → `Msg` → render round-trips in memory, construct
`Event` values directly with `KeyEvent.press` (or decode raw byte sequences
through `InputParser` from `core.term.event`), pass them to `handle_event`
and `update`, and render the resulting model into a `Buffer`:

```verum
mount core.term.event.{Event, KeyCode, KeyEvent};
mount core.term.layout.Rect;
mount core.term.render.Buffer;

@test
fn key_event_updates_and_renders_buffer() {
    let mut m = CounterModel { count: 0 };
    let ev = Event.Key(KeyEvent.press(KeyCode.Up));
    if let Maybe.Some(msg) = m.handle_event(ev) {
        let cmd = m.update(msg);
        assert(cmd.is_noop());
    }
    assert_eq(m.count, 1);

    let mut buf = Buffer.new(30, 5);
    m.widget().render(Rect.new(0, 0, 30, 5), &mut buf);
    assert_eq(buf.to_lines()[0], "╭ Counter: 1 ────────────────╮");
}
```

### Deterministic async

Because `core.term.app` does not provide a manual or fake-clock executor,
test asynchronous and timed behavior by asserting on the `Command` values
that `update` returns (`Command.Async`, `Command.Tick`, `Command.Batch`,
`Command.Sequence`) and testing the underlying `AppFuture<Msg>` or helper
functions directly.

## What to test, what to skip

Test:

* Every `Msg` → state transition in `update` (happy path + edge cases).
* `view` for each significant model shape (empty, loading, error, populated).
* Command routing: make sure `task(...)` (`Command.Async`) and other command
  builders from `core.term.app.command` are returned from the right Msgs.
* Key dispatchers: map `Event` / `KeyEvent` inputs to Msgs via `handle_event`.

Don't test:

* The runtime's event loop itself (trust the framework).
* Exact escape-sequence byte output (the diff algorithm may change).
* Timing-dependent behaviour with real clocks. Assert on the `Command`
  your `update` returns (`Command.Async`, `Command.Tick`) and leave the
  waiting to the runtime. That check is pure, and it catches a wrong
  transition without sleeping.

## CI snapshots

Check buffer snapshots into git. When rendering changes intentionally,
regenerate the stored buffer by hand — there is no snapshot-update
flag today — and the diff in the PR makes the change reviewable
line-by-line.
