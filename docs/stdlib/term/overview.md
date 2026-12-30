---
sidebar_position: 1
title: Overview
description: The Verum TUI framework — seven layers from raw terminal to application runtime.
status: partial
status_detail: "Interpreter conformance tests pass across core-tests/term: raw/capabilities and app/accessibility are complete, app/command is stable, and raw/{clipboard, escape, mod}, all style/* submodules, all event/* submodules (keys, mouse, parser, source, stream, types), all layout/* submodules, render/{buffer, cell, frame, viewport}, app/{prompt, subscription}, and the widget suites carry partial coverage; render/{diff, graphics} and widget/canvas remain unverified."
---

# `core.term` — Terminal / TUI framework

Verum's TUI framework is a seven-layer stack. Each layer is self-contained:
use raw mode for a shell, the rendering engine for scripted output, or the
full application framework for an interactive app.

```mermaid
flowchart TB
    L6["Layer 6 — App framework<br/>Model · Update · View · Subscriptions · Commands"]
    L5["Layer 5 — Widget library<br/>Block · Paragraph · SelectableList · Table · Tree · Canvas · …"]
    L4["Layer 4 — Layout engine<br/>Rect · Constraint · Flex · Grid · Responsive"]
    L3["Layer 3 — Rendering engine<br/>Cell · Buffer · Frame · Diff · Viewport"]
    L2["Layer 2 — Style &amp; color<br/>Color · Rgb · Hsl · Style · Theme · Modifier"]
    L1["Layer 1 — Event system<br/>Event · Key · Mouse · Resize · Paste · Focus"]
    L0["Layer 0 — Raw terminal I/O<br/>termios / WinCon · escape sequences · capabilities"]
    L6 --> L5 --> L4 --> L3 --> L2 --> L1 --> L0
```

## What makes it production-grade

| Area | Verum `core.term` |
|---|---|
| **Async** | `Command.Async(Heap<dyn AppFuture<Msg>>)` and `Subscription` (`Interval`, `Every`, `Once`, `StreamSub`, `Batch`) step cooperatively inside the application loop alongside terminal input. |
| **Cancellation** | On `Command.Quit` or `Ctrl+C`, active command and subscription plans stop being polled, `model.on_quit()` runs, `Terminal.restore()` restores the cursor, alternate screen, and raw mode, and pending plans drop when the loop returns. |
| **Unicode** | Grapheme-cluster cursor & width (UAX #11 / UAX #29 / UTS #51 approximation) — handles CJK wide characters, combining marks, ZWJ sequences, VS15/VS16 presentation overrides, and regional-indicator flags. |
| **Layout** | `TermLayout` (`LayoutConstraint`), CSS Flexbox Level 1 (`FlexLayout`), and CSS Grid Level 1 (`GridLayout`), plus shortcuts and width breakpoints. |
| **Style** | CIELAB-perceptual adaptive color downscaling; TrueColor → 256 → 16 without perceptible drift. |
| **Graphics** | Kitty, Sixel, iTerm2, and Braille fallback — auto-detected from `TermCapabilities`. |
| **Diff render** | Double-buffered, row-level fast-path skip, cursor-motion minimisation, synchronized output (Mode 2026). |
| **Mouse / paste / focus** | SGR extended mouse, focus events (Mode 1004), OSC 52 paste decoding, and `RawTerminal.set_bracketed_paste(Bool)` (Mode 2004 toggle; CSI `200~`/`201~` framing is not yet parsed by `InputParser`). |
| **Clipboard** | OSC 52 read & write, built into `core.term.raw.clipboard`. |
| **Accessibility** | OSC 133 semantic zones (`Prompt` / `CommandInput` / `CommandOutput` / `CommandEnd` / `Region` / `Live`). |

## Quick start

```verum
mount core.io.IoResult;
mount core.term.*;

type Counter is {
    counter: Int,
};

type Msg is Increment | Decrement | Quit;

implement Model for Counter {
    type Msg = Msg;

    fn init(@noescape &self) -> Command<Msg> { none() }

    fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Msg.Increment => { self.counter = self.counter + 1; none() }
            Msg.Decrement => { self.counter = self.counter - 1; none() }
            Msg.Quit      => quit(),
        }
    }

    fn view(&self, frame: &mut Frame) {
        let title = f"Counter: {self.counter} — press ↑/↓ / q to quit";
        let block = Block.new().title(title).borders(Borders.ALL);
        frame.render_widget(&block, frame.size());
    }

    fn handle_event(&self, event: Event) -> Maybe<Msg> {
        match event {
            Event.Key(ke) => {
                let k: KeyEvent = ke;
                match k.code() {
                    KeyCode.Up                         => Maybe.Some(Msg.Increment),
                    KeyCode.Down                       => Maybe.Some(Msg.Decrement),
                    KeyCode.Char('q') | KeyCode.Escape => Maybe.Some(Msg.Quit),
                    _ => Maybe.None,
                }
            }
            _ => Maybe.None,
        }
    }
}

fn main() -> IoResult<()> {
    run(Counter { counter: 0 })
}
```

## Reading map

* **Concepts** — [architecture](./concepts/architecture.md), [Elm pattern](./concepts/elm-pattern.md), [event loop](./concepts/event-loop.md), [rendering](./concepts/rendering.md), [layout](./concepts/layout-system.md).
* **Widgets** — [index of every built-in widget](./widgets/overview.md) with minimal examples.
* **Guides** — [async commands & subscriptions](./guides/async-commands.md), [styling & themes](./guides/styling-theming.md), [layout recipes](./guides/layout-guide.md).
* **Examples** — [counter](./examples/counter.md), [TODO app](./examples/todo-app.md), [dashboard](./examples/dashboard.md).
* **Reference** — the full API surface organised by layer in the [reference section](./reference/api-widgets.md).
* **Comparisons** — [how `core.term` stacks up against Ratatui, Textual, Ink and Bubble Tea](./comparisons.md).
