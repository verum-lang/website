---
title: A simple TUI with the Elm loop
description: Model / update / view — an interactive counter with core.term.
---

# A minimal TUI

Verum's `core.term` module follows the Elm architecture: a **Model**
holds state, **`update(&mut self, msg)`** updates state and returns a
`Command`, and **`view(&self, frame)`** renders the model into a `Frame`.

### The whole program

```verum
mount core.io.IoResult;
mount core.term.*;

type Counter is { count: Int };

type Msg is
    | Increment
    | Decrement
    | Reset
    | Quit;

implement Counter {
    fn new() -> Counter { Counter { count: 0 } }
}

implement Model for Counter {
    type Msg = Msg;

    fn init(@noescape &self) -> Command<Msg> { none() }

    fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Msg.Increment => { self.count += 1; none() }
            Msg.Decrement => { self.count -= 1; none() }
            Msg.Reset     => { self.count = 0;  none() }
            Msg.Quit      => quit(),
        }
    }

    fn view(&self, f: &mut Frame) {
        let area = f.size();
        let color = if self.count >= 0 { Color.Green } else { Color.Red };

        let block = Block.new()
            .title(" counter ")
            .borders(Borders.ALL)
            .border_type(BorderType.Rounded)
            .border_style(Style.new().fg(Color.Cyan));

        let body = Paragraph.new()
            .block(block)
            .text([Line.raw(f"Count: {self.count}")])
            .alignment(Alignment.Center)
            .style(Style.new().fg(color).bold());

        f.render_widget(&body, area);
    }

    fn handle_event(&self, event: Event) -> Maybe<Msg> {
        match event {
            Event.Key(ke) => {
                let k: KeyEvent = ke;
                match k.code() {
                    KeyCode.Char('+') | KeyCode.Up        => Maybe.Some(Msg.Increment),
                    KeyCode.Char('-') | KeyCode.Down      => Maybe.Some(Msg.Decrement),
                    KeyCode.Char('r') | KeyCode.Char('R') => Maybe.Some(Msg.Reset),
                    KeyCode.Char('q') | KeyCode.Escape    => Maybe.Some(Msg.Quit),
                    _ => Maybe.None,
                }
            }
            _ => Maybe.None,
        }
    }
}

fn main() -> IoResult<()> {
    run(Counter.new())
}
```

Run:

```bash
$ verum run --release
```

You see:

```text
╭──────────── counter ────────────╮
│                                 │
│            Count: 0             │
│                                 │
╰─────────────────────────────────╯
```

Press **Up** / **Down** (or `+` / `-`) to change the counter, **R**
to reset, **Q** / **Esc** (or **Ctrl+C**) to quit. Use `run_async(model).await`
when driving a TUI from an `async` entry point.

### The three pieces

**1. Model + `Msg`**. The `Counter` record and `Msg` sum type enumerate every
state transition. `Model` declares `type Msg;`.

**2. `update`**. State transition: mutates `self` and returns a `Command<Msg>`
describing any side effect. `none()` returns `Command.Noop`; `quit()` returns
`Command.Quit` to exit cleanly.

**3. `view`**. Pure rendering function: state → drawn `Frame`. Stateless
widgets render through `f.render_widget(&widget, area)`, and areas are
partitioned with `core.term.layout`.

Terminal input (keyboard, mouse, resize, paste, focus) arrives through
`handle_event(&self, event: Event) -> Maybe<Self.Msg>`. Time-based and
stream-based sources use `subscriptions(&self) -> Subscription<Self.Msg>` with
`core.term.app.subscription.{interval, every, once, from_stream, batch}`
(re-exported from `core.term.app` as `interval`, `every`, `once`,
`sub_from_stream`, and `sub_batch`).

### Layering widgets

```verum
mount core.term.layout.{LayoutConstraint, TermLayout};

fn view(&self, f: &mut Frame) {
    let chunks = TermLayout.vertical()
        .constraints([
            LayoutConstraint.Length(3),     // header
            LayoutConstraint.Fill(1),       // body
            LayoutConstraint.Length(1),     // status
        ])
        .split(f.size());

    render_header(f, chunks[0]);
    render_body(f, chunks[1], self);
    render_status(f, chunks[2], self);
}
```

### Scrollable list

`SelectableList` implements `StatefulWidget` (`render(self, area: Rect, buf: &mut Buffer, state: &mut ListState)`)
and takes an owned `List<Line>`. Because `Frame`'s internal buffer is private,
wrap stateful widgets in a `Widget` adapter whose `render` receives
`buf: &mut Buffer`, then call `f.render_widget(&adapter, area)`:

```verum
mount core.term.*;
mount core.term.app.none;
mount core.term.widget.protocol.{StatefulWidget, Widget};

type ListView is { items: List<Text>, selected: Int };

implement Widget for ListView {
    fn render(&self, area: Rect, buf: &mut Buffer) {
        let mut lines: List<Line> = List.new();
        for item in &self.items {
            lines.push(Line.raw(item.clone()));
        }
        let mut state = ListState.with_selected(self.selected);
        SelectableList.new(lines)
            .block(Block.new().title("Files").borders(Borders.ALL))
            .highlight_style(Style.new().reversed())
            .highlight_symbol(">> ")
            .render(area, buf, &mut state);
    }
}
```

Track the selected index in your model (or drive `ListState.previous(total)` /
`ListState.next(total)` when rendering directly to a `Buffer`) and pass the
adapter to `f.render_widget(&list_view, f.size())` inside `Model.view`.

### Async commands

Trigger deferred work from `update` by returning `Command.Async` with a type
implementing `AppFuture<Msg>` (polled cooperatively by the runtime loop via
`poll_msg`), or `Command.Perform(fn)` for a synchronous thunk:

```verum
mount core.async.poll.Poll;
mount core.async.waker.Context;
mount core.base.memory.Heap;
mount core.io.file.read_to_string;
mount core.term.app.{AppFuture, Command};

type ReadFileJob is { path: Text };

implement AppFuture<Msg> for ReadFileJob {
    fn poll_msg(@noescape &mut self, @noescape _cx: &mut Context) -> Poll<Msg> {
        let msg = match read_to_string(&self.path) {
            Result.Ok(text) => Msg.Loaded(text),
            Result.Err(e)   => Msg.Error(f"{e}"),
        };
        Poll.Ready(msg)
    }
}

fn load_file(path: Text) -> Command<Msg> {
    Command.Async(Heap.new(ReadFileJob { path: path }) as Heap<dyn AppFuture<Msg>>)
}
```

When `poll_msg` resolves to `Poll.Ready(msg)`, the runtime routes `msg` back
into `Model.update`.

### Text input

`TextInputState` provides Emacs-style single-line editing through
`handle_key(ke: KeyEvent) -> Bool`, plus `select_all()`, `copy()`, and
`clear()`. Forward key events from `handle_event`:

```verum
type AppState is { input: TextInputState };

fn handle_event(&self, event: Event) -> Maybe<Msg> {
    match event {
        Event.Key(ke) => Maybe.Some(Msg.InputKey(ke)),
        _ => Maybe.None,
    }
}

fn update(&mut self, msg: Msg) -> Command<Msg> {
    match msg {
        Msg.InputKey(ke) => {
            if ke.is_enter() {
                self.input.select_all();
                let submitted = self.input.copy();
                self.input.clear();
                let _ = submitted;
            } else {
                let _ = self.input.handle_key(ke);
            }
            none()
        }
        _ => none(),
    }
}
```

Like `SelectableList`, `TextInput` implements `StatefulWidget` and renders
with `TextInput.new().placeholder("type a name").render(area, buf, &mut state)`
against a `&mut Buffer`.

### Colour themes

`Theme` provides `Theme.dark()`, `Theme.light()`, and
`Theme.auto_detect(bg_color: Maybe<Rgb>)`. Query semantic styles by role name
through `theme.role(&name)` (`surface`, `surface_dim`, `on_surface`,
`primary`, `on_primary`, `secondary`, `on_secondary`, `error`, `warning`,
`success`, `info`, `border`, `border_focused`, `divider`, `text`, `text_dim`,
`text_muted`, `text_highlight`, `selection`, `cursor`; unknown names yield
`Style.new()`).

```verum
let theme = Theme.dark();          // or Theme.light()
// or follow a terminal background colour reported via OSC 11
let detected = Theme.auto_detect(Maybe.Some(Rgb.new(12, 12, 16)));

let body = Paragraph.new()
    .text(lines)
    .style(theme.role(&"text"));
f.render_widget(&body, area);

// Customize individual widgets by patching or overriding a role's Style
let accent = theme.role(&"primary").fg(Color.TrueColor(Rgb.new(255, 140, 0)));
```

`Theme`'s role fields are private to `core.term.style.theme`; customize
per-widget styles by deriving from `theme.role(&name)` with `Style` builders
and `.patch(...)`.

### See also

- **[term](/docs/stdlib/term)** — 7-layer TUI framework with every
  widget.
- **[Language → async & concurrency](/docs/language/async-concurrency)**
  — futures, streams, and cooperative scheduling that `Command.Async` and
  `Subscription` build on.
