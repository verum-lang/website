---
sidebar_position: 6
title: Comparison
description: How core.term stacks up against Ratatui, Textual, Ink and Bubble Tea.
status: partial
status_detail: "Comparative overview of the core.term architecture; 30 of 33 suites in core-tests/term pass under the interpreter (raw/capabilities and app/accessibility complete, app/command stable, 18 of 19 widgets partial), while render/{diff, graphics} and widget/canvas remain unverified."
---

# Comparison with other TUI frameworks

Verum's TUI stack draws from established terminal frameworks while integrating directly with Verum's async runtime, CBGR memory model, and protocol system.

## Quick start {#quick-start}

Exercise a minimal TEA `update` transition alongside a headless `Buffer` snapshot without attaching a live TTY:

```verum
mount core.term.app.command.{Command, none, quit};
mount core.term.layout.{Rect};
mount core.term.render.{Buffer};

type Msg is Inc | Quit;
type Counter is { count: Int };

implement Counter {
    fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Msg.Inc => { self.count += 1; none() }
            Msg.Quit => quit(),
        }
    }
}

fn main() {
    let mut app = Counter { count: 0 };
    assert(app.update(Msg.Inc).is_noop());
    assert(!app.update(Msg.Quit).is_noop());
    let buf = Buffer.from_rect(Rect.new(0, 0, 24, 6));
    assert_eq(app.count, 1);
    assert_eq(buf.width(), 24);
    print(f"term comparisons ok: count={app.count}");
}
```

## At a glance

| Aspect | Verum `core.term` | Ratatui (Rust) | Textual (Python) | Ink (Node) | Bubble Tea (Go) |
| --- | --- | --- | --- | --- | --- |
| Architecture | TEA — Elm | Immediate | Reactive / CSS | React + hooks | TEA — Elm |
| Rendering | Double-buffer + diff + row-skip + sync-output | Double-buffer + diff | Diff + dirty regions | VDOM diff | Double-buffer + diff |
| Layout | Constraint + **Flex** + **Grid** | Constraint only | CSS Grid / Flex | Yoga flex | Lip Gloss manual |
| Widgets | 19 built-in | ~20 | ~40 | ~15 via Ink UI | Bubbles set (~15) |
| Async | `task(future)` native | `tokio` wired manually | `async def`, native | async/await | `tea.Cmd` = `func() Msg` |
| Subscriptions | First-class `Subscription` | Manual | CSS watchers, reactive | `useEffect` | `tea.Sub` (replaced by `Cmd`) |
| Cancellation | Structured, automatic | Manual | Automatic | Manual | Manual |
| Unicode | Grapheme-aware; ZWJ emoji, flags | Via `unicode-width` | Full | Full | `runewidth` |
| Mouse | SGR 1006 | SGR 1006 | SGR 1006 | SGR 1006 | SGR 1006 |
| Graphics | Kitty + Sixel + iTerm2 + Braille fallback | Via third-party | Limited | No | No |
| Clipboard | OSC 52 built-in | Via third-party | Via `pyperclip` | `clipboardy` | `clipboard-go` |
| Accessibility | OSC 133 zones | No | Partial | No | No |
| Colour profile | Auto-detect + CIELAB downsampling | Auto-detect (RGB) | CSS variables | Truecolor only | Auto-detect |
| Testing | Pure `update`, snapshot `Buffer` | Mock terminal | `pytest` snapshots | `ink-testing-library` | Model testing |

## What Verum does better

- **Out-of-box graphics.** Kitty + Sixel + iTerm2 + Braille fallback is selected automatically from `TermCapabilities`.
- **Structured async.** `task(fut)` accepts `AppFuture<Msg>` values stepped cooperatively inside the UI loop alongside `Subscription` plans; pending plans stop polling and drop cleanly on quit.
- **Perceptual colour adaptation.** CIELAB distance gives faithful fallback on 16-colour shells where naive RGB distance drifts.
- **Full Flex + Grid.** Alongside `TermLayout` constraints, Verum ships CSS Flexbox Level 1 (`FlexLayout`) and CSS Grid Level 1 (`GridLayout`) with `Fr` units and `MinMax`.
- **Strong typing end-to-end.** `Command<Msg>` and `Subscription<Msg>` are parameterized by your application's `Msg` type rather than untyped payloads.

## Where Textual offers more {#what-textual-does-better-today}

- **Declarative CSS.** Textual's TCSS is a dedicated terminal styling language. Verum's `Theme` + `Style` builder achieves the same styling explicitly in code — see the [theming guide](./guides/styling-theming.md).
- **Larger built-in widget catalogue.** Textual ships 40+ widgets. Verum ships 19 built-in widgets; additional composites (`DataTable`, `Switch`, `Markdown`, `DirectoryTree`) can be composed from existing `Widget` / `StatefulWidget` primitives.
- **Web deployment.** Textual apps can run in a browser via `textual serve`. Browser deployment for Verum TUIs via WASM + xterm.js is not implemented.

## What Ink / React-style does better

- **Component reuse.** React hooks make per-widget state lightweight to share between components. Verum's `StatefulWidget` with an associated `State` type is explicit and statically typed but more verbose.

## Migration notes

- **From Ratatui.** The rendering layer (`Buffer`, `Frame`, `Widget`) maps closely (`Cell`, `set_string`, `set_style`, `get_mut`), while Layer 6 uses TEA (`Model` / `update` / `view`) rather than an immediate event loop.
- **From Bubble Tea.** The Elm architecture maps straight across: `tea.Cmd` ↔ `Command<Msg>`, `tea.Sub` ↔ `Subscription<Msg>`, `tea.Model.Update` ↔ `Model.update`, `tea.Model.View` ↔ `Model.view`.
- **From Textual.** Reactive attributes become explicit `Msg` transitions in `update`. CSS rules become `Theme` + `Style` at render time. Timer watchers become free-function subscriptions such as `interval(period, || Msg.Tick)` from `core.term.app`.

### Minimal TEA model in Verum {#minimal-tea-model}

```verum
mount core.term.app.{Command, Model, none, quit};
mount core.term.render.Frame;

type CounterApp is { count: Int };
type CounterMsg is Inc | Quit;

implement Model for CounterApp {
    type Msg = CounterMsg;

    fn update(&mut self, msg: CounterMsg) -> Command<CounterMsg> {
        match msg {
            CounterMsg.Inc => { self.count = self.count + 1; none() }
            CounterMsg.Quit => quit(),
        }
    }

    fn view(&self, _frame: &mut Frame) {}
}
```
