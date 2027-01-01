---
sidebar_position: 2
title: API reference — app framework
description: Model, Command, Subscription, run, run_async, interactive prompts, and OSC 133 accessibility markers.
status: partial
status_detail: "core-tests/term/app/accessibility is complete and core-tests/term/app/command is stable under the interpreter; core-tests/term/app/{app, prompt, subscription} carry partial interpreter coverage, while live TTY event-loop execution and native AOT parity are tracked separately."
---

# API reference — application framework

All Layer 6 types and functions live in `core.term.app` (implemented across `core.term.app.{app, command, subscription, prompt, accessibility}`).

## Quick start {#quick-start}

Build and combine typed `Command<Msg>` and `Subscription<Msg>` values with `none()`, `quit()`, `.and(...)`, `interval(...)`, and `sub_batch(...)`:

```verum
mount core.time.Duration;
mount core.term.app.command.{Command, none, quit};
mount core.term.app.subscription.{
    Subscription, none as sub_none, interval, batch as sub_batch,
};

type Msg is Inc | Tick | Stop;

fn emit_tick() -> Msg { Msg.Tick }

fn main() {
    let c0: Command<Msg> = none();
    let c1: Command<Msg> = quit();
    let combined = c0.and(c1);
    assert(none<Msg>().is_noop());
    assert(!combined.is_noop());

    let sub: Subscription<Msg> = sub_batch([
        sub_none(),
        interval(Duration.from_millis(250), emit_tick),
    ]);
    assert(sub is Subscription.Batch(_));
    print("term app command + subscription ok\n");
}
```

## `Model` protocol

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

## `AppMessage<Msg>`

Internal message envelope delivered to the runtime loop (user `Model`
implementations only observe `Self.Msg`):

```verum
public type AppMessage<Msg> is
    | User(Msg)
    | TermEvent(Event)
    | Tick(Instant)
    | Quit;
```

## `Command<Msg>`

```verum
public type AppFuture<Msg> is protocol {
    fn poll_msg(@noescape &mut self, @noescape cx: &mut Context) -> Poll<Msg>;
};

public type Command<Msg> is
    | Noop
    | Perform(fn() -> Msg)
    | Async(Heap<dyn AppFuture<Msg>>)
    | Batch(List<Command<Msg>>)
    | Sequence(List<Command<Msg>>)
    | Tick(Duration, fn() -> Msg)
    | Quit;

// Free-function builders (re-exported by core.term.app)
public fn none<Msg>() -> Command<Msg>;
public fn perform<Msg>(f: fn() -> Msg) -> Command<Msg>;
public fn task<Msg, F: AppFuture<Msg>>(fut: F) -> Command<Msg>;
public fn batch<Msg>(cmds: List<Command<Msg>>) -> Command<Msg>;
public fn sequence<Msg>(cmds: List<Command<Msg>>) -> Command<Msg>;
public fn tick<Msg>(delay: Duration, f: fn() -> Msg) -> Command<Msg>;
public fn quit<Msg>() -> Command<Msg>;

// Combinators
implement<Msg> Command<Msg> {
    public fn is_noop(&self) -> Bool;
    public fn and(self, other: Command<Msg>) -> Command<Msg>;   // fan-out; absorbs Noop
    public fn then(self, other: Command<Msg>) -> Command<Msg>;  // serial; flattens Sequence
}
```

## `Subscription<Msg>`

```verum
public type AppStream<Msg> is protocol {
    fn poll_msg_next(@noescape &mut self, @noescape cx: &mut Context) -> Poll<Maybe<Msg>>;
};

public type Subscription<Msg> is
    | None
    | Interval(Duration, fn() -> Msg)
    | Every(Duration, fn(Instant) -> Msg)
    | Once(Duration, fn() -> Msg)
    | StreamSub(Heap<dyn AppStream<Msg>>)
    | Batch(List<Subscription<Msg>>);

// Free-function builders as re-exported by `core.term.app`:
public fn sub_none<Msg>() -> Subscription<Msg>;
public fn interval<Msg>(period: Duration, f: fn() -> Msg) -> Subscription<Msg>;
public fn every<Msg>(period: Duration, f: fn(Instant) -> Msg) -> Subscription<Msg>;
public fn once<Msg>(delay: Duration, f: fn() -> Msg) -> Subscription<Msg>;
public fn sub_from_stream<Msg>(s: Heap<dyn AppStream<Msg>>) -> Subscription<Msg>;
public fn sub_batch<Msg>(subs: List<Subscription<Msg>>) -> Subscription<Msg>;
```

:::note{title="Subscription builder aliases in core.term.app"}
`core.term.app.subscription` defines `none`, `from_stream`, and `batch`. The umbrella `core.term.app` re-exports them as **`sub_none`**, **`sub_from_stream`**, and **`sub_batch`** so they do not collide with `core.term.app.command.{none, batch}`.
:::

## Entry points

```verum
/// Synchronous entry — runs the cooperative `AppPlan` polling loop
/// (`noop_context()`) alongside synchronous `EventStream` input.
public fn run<M: Model>(model: M) -> IoResult<()>;

/// Async entry — `async fn` wrapper delegating to the same synchronous
/// polling loop (currently blocks the calling thread without yielding).
public async fn run_async<M: Model>(model: M) -> IoResult<()>;
```

## Prompts

```verum
public fn confirm(message: Text) -> IoResult<Bool>;
public fn select(message: Text, options: &List<Text>) -> IoResult<Maybe<Int>>;
public fn input(message: Text) -> IoResult<Text>;
public fn multi_select(message: Text, options: &List<Text>) -> IoResult<List<Int>>;
public fn password(message: Text) -> IoResult<Text>;
```

An interactive prompt renders a frame before reading key events from standard input and restores the terminal on exit. Setup, drawing, input, and terminal-restoration failures propagate through `IoResult`.

- `select` and `multi_select` return zero-based indices; empty option lists return `Maybe.None` or an empty list immediately without opening the terminal. Pressing Escape cancels with the same empty result.
- In `confirm`, Enter, Escape, `n`, and `N` answer `false`; `y` and `Y` answer `true`.
- `input` and `password` use the grapheme-boundary approximation (moving and deleting a base character together with its combining mark, and displaying one mask glyph per cluster in `password`). Enter accepts; Escape returns empty text.
- Because Escape, Alt chords, and arrow sequences share the `0x1B` lead byte, the prompt reader waits up to 30 ms for a follow-up byte before treating a bare Escape as cancellation.

## Accessibility (`core.term.app.accessibility`)

`core.term.app` re-exports `SemanticZone`, `Politeness`, and `write_semantic_zone`. The four convenience `mark_*` helpers are mounted directly from `core.term.app.accessibility`:

```verum
public type SemanticZone is
    | Prompt
    | CommandInput
    | CommandOutput
    | CommandEnd { public exit_code: Int }
    | Region { public role: Text, public label: Text }
    | Live { public politeness: Politeness };

public type Politeness is Off | Polite | Assertive;

public fn write_semantic_zone(writer: &mut (dyn EscapeWriter), zone: SemanticZone) -> IoResult<()>;
public fn mark_prompt_start(writer: &mut (dyn EscapeWriter)) -> IoResult<()>;
public fn mark_command_input(writer: &mut (dyn EscapeWriter)) -> IoResult<()>;
public fn mark_command_output(writer: &mut (dyn EscapeWriter)) -> IoResult<()>;
public fn mark_command_end(writer: &mut (dyn EscapeWriter), exit_code: Int) -> IoResult<()>;
```

These emit OSC 133 sequences consumed by shells and terminal emulators (iTerm2, WezTerm, Ghostty, Kitty) for prompt jumping, command-output selection, and screen-reader navigation.
