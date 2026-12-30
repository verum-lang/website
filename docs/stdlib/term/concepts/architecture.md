---
sidebar_position: 1
title: Architecture
description: The seven-layer architecture of the Verum TUI framework and why it's organised that way.
status: partial
status_detail: "Architectural concept guide for core.term; 30 of 33 suites across Layers 0–6 pass under the interpreter (raw/capabilities and app/accessibility complete, app/command stable, 18 of 19 widgets partial), while render/{diff, graphics} and widget/canvas remain unverified."
---

# Architecture

`core.term` is decomposed into seven layers. Each layer has a single
responsibility and depends only on the layers beneath it, so you can drop in
at the exact level of abstraction your program needs.

```mermaid
flowchart TB
    subgraph L6["Layer 6 — App framework"]
      direction LR
      M["Model"] --> U["update"]
      U --> V["view"]
      V --> S["Subscriptions"]
      S --> M
    end
    subgraph L5["Layer 5 — Widgets"]
      W1["Block · Paragraph"]
      W2["SelectableList · Table · Tree"]
      W3["Canvas · Sparkline · BarChart"]
      W4["TextInput · TextArea · Dropdown · Split"]
    end
    subgraph L4["Layer 4 — Layout"]
      Rect --> Constraint --> FlexLayout --> GridLayout
    end
    subgraph L3["Layer 3 — Rendering"]
      Cell --> Buffer --> Frame --> Diff
    end
    subgraph L2["Layer 2 — Style"]
      Color --> Style --> Theme
    end
    subgraph L1["Layer 1 — Events"]
      Parser["InputParser FSM"] --> Stream["EventStream / AsyncEventStream"]
    end
    subgraph L0["Layer 0 — Raw I/O"]
      Raw["RawTerminal"] --> Escape["EscapeWriter"]
      Escape --> Caps["TermCapabilities"]
    end
    L6 --> L5 --> L4 --> L3 --> L2 --> L1 --> L0
```

## Quick start {#quick-start}

Compose Layers 2, 3, and 4 (`Style`, `Buffer`, and `Rect`) directly without starting the Layer 6 event loop:

```verum
mount core.term.layout.{Rect};
mount core.term.render.{Buffer};
mount core.term.style.{Color, Style};

fn main() {
    let area = Rect.new(0, 0, 40, 10);
    let inner = area.centered(20, 4);
    let mut buf = Buffer.from_rect(area);
    buf.set_style(inner, Style.new().fg(Color.Cyan));
    assert_eq(buf.width(), 40);
    assert_eq(inner.width(), 20);
    print(f"term arch ok: {buf.width()}x{buf.height()}");
}
```

## Design principles

1. **Reification over magic.** Side effects are values (`Command`, `Subscription`) interpreted by the runtime — `update` stays pure.
2. **Use the language.** The framework builds directly on `core.async`'s `Poll`, `Context`, `noop_context`, `Stream`, `StreamNext`, and `AsyncIterator` protocols alongside `core.time.Instant` timers — without pulling in a separate runtime or `core.sync` primitives.
3. **Composable, not monolithic.** Widgets are plain types with a `render` method; layouts are pure functions mapping a `Rect` and child constraints or tracks to `List<Rect>` (or `List<List<Rect>>` for `GridLayout`).
4. **Protocols over inheritance.** `Widget`, `StatefulWidget`, `Styled`, `Shape` are small protocols; composition replaces deep class hierarchies.
5. **Industrial-grade Unicode, always.** Grapheme clusters are the unit of cursor navigation and display width everywhere, not UTF-8 bytes.

## Layer 0 — Raw I/O

Module: `core.term.raw`

| File | Responsibility |
|---|---|
| `termios.vr` | `PosixTerminal` — POSIX terminal state save/restore via `core.sys.darwin.libsystem` on macOS and direct `ioctl` (`TCGETS`/`TCSETSF`) syscalls on Linux |
| `wincon.vr` | `WindowsTerminal` — Windows Console API / Virtual Terminal Processing via `core.sys.windows.kernel32` |
| `escape.vr` | `EscapeWriter`, `ClearMode` — CSI / OSC / DCS helpers and escape builders |
| `screen.vr` | Alternate screen enter/leave, terminal size queries (`get_terminal_size`), and cursor position query (`query_cursor_position`) |
| `cursor.vr` | Cursor movement, save/restore, visibility, shape (`CursorShape`), and DSR position query |
| `capabilities.vr` | `$TERM`/`$COLORTERM`/`$TERM_PROGRAM` → `TermCapabilities`, plus OSC 11 background query (`query_background_color`) |
| `clipboard.vr` | OSC 52 set/get (`clipboard_set`, `clipboard_get`) |

Neither `core.term.raw` nor `core.term.event.source` declares libc directly:
on Linux, terminal mode control, reads, writes, and polling route through
direct `core.sys.linux.syscall` calls (`ioctl`, `read`, `write`, `ppoll`);
on macOS, they route through the documented `core.sys.darwin.libsystem`
boundary; on Windows, they use `core.sys.windows.kernel32`. See the
[strict target boundary](/docs/architecture/no-libc-architecture) for the
platform rules governing generated AOT programs.

`RawTerminal` extends `Read + Write`: backends buffer outbound escape
sequences and expose raw byte reads and timed reply helpers (`blocking_read`,
`poll_read`, `query_cursor_position`, `query_background_color`), while
decoding byte streams into structured input events is Layer 1's job.

## Layer 1 — Events

Module: `core.term.event`

A finite-state-machine input parser (`InputParser`) translates byte streams
into structured events (`Event.Key`, `Event.Mouse`, `Event.Resize`,
`Event.Paste`, `Event.FocusGained`, `Event.FocusLost`). Two front-ends exist:

* `EventStream` — synchronous, blocking (`read`) or timed poll (`poll`, `poll_result`).
* `AsyncEventStream` — implements `AsyncIterator` (for `for await`) and `Stream`, and provides `next_event()` for a `select` arm across Linux, macOS, and Windows.

Mouse events are decoded in SGR Extended (Mode 1006, `CSI < ... M/m`) format
via `parse_sgr_mouse`. `RawTerminal.set_mouse_capture(true)` enables normal
tracking, any-event tracking, and SGR Extended encoding (`?1000h`, `?1003h`,
`?1006h`) so terminals report mouse input in SGR format.

## Layer 2 — Style & color

Module: `core.term.style`

`Color` is a sum type covering `Reset`, the 16 named ANSI base colors
(`Black` through `White`, plus `DarkGrey` and `Grey`), `Ansi256(Int)`,
`TrueColor(Rgb)`, and `FromHsl(Hsl)`. The `ColorProfile` of the target
terminal is detected at startup; `adapt_color()` lowers a `Color` to the
terminal's best approximation using CIELAB (`Lab`, via `Rgb.to_lab()`)
perceptual distance rather than naive RGB-Euclidean distance, preserving
apparent brightness and hue on 16-color shells.

Themes are first-class: a `Theme` assigns semantic style roles (`surface`,
`surface_dim`, `primary`, `secondary`, `error`, `warning`, `success`, `info`,
`text`, `text_muted`, `selection`, `cursor`, and border roles) rather than raw
colors, so an application can switch dark↔light at runtime by replacing the
theme instead of touching every widget.

## Layer 3 — Rendering

Module: `core.term.render`

The rendering engine is double-buffered. Each frame:

1. The application renders widgets into `next: Buffer`.
2. `flush_diff(writer, prev, next, profile)` emits the minimal escape
   sequences to transition the terminal from `prev` to `next`.
3. Buffers swap; the previous `next` becomes `prev`.

The diff algorithm has three fast paths:

* **Row-level skip** — a row equal in both buffers emits no bytes.
* **Natural advancement** — consecutive cells in the same row need no cursor motion.
* **CUF/CUB collapse** — any horizontal cursor jump becomes a single `ESC [ n C` / `ESC [ n D`.

The whole frame is wrapped in Mode 2026 synchronized output (`begin_sync` /
`end_sync`) so the terminal either shows the complete new frame or the
complete previous one — never a torn intermediate.

## Layer 4 — Layout

Module: `core.term.layout`

Three layout engines, each suited to a different problem:

* **`TermLayout` (`Layout`)** — 5-pass constraint solver splitting a rectangle by `LayoutConstraint` (`Constraint`): `Length`, `Min`, `Max`, `Percentage`, `Ratio`, `Fill`. Fastest.
* **`FlexLayout`** — CSS Flexbox Level 1, including multi-line wrap (`FlexWrap`), `grow`, `shrink`, and `JustifyContent` / `AlignItems` / `AlignContent` alignment modes.
* **`GridLayout`** — CSS Grid Level 1 with `GridTrack` variants `Fixed(Int)`, `Fr(Float)`, `MinMax(Int, Int)`, and `Auto` (sized like `Fr(1.0)`), plus column and row gaps.

`TermLayout.split` and `FlexLayout.compute` return `List<Rect>`, while
`GridLayout.compute` returns a 2D `List<List<Rect>>` indexed as
`cells[row][col]` — widgets consume plain `Rect` areas regardless of which
engine computed them.

## Layer 5 — Widgets

Module: `core.term.widget`

Eighteen of the nineteen built-in widgets implement either `Widget` (stateless —
`render(&self, area: Rect, buf: &mut Buffer)`) or `StatefulWidget` (with an
associated `type State` and
`render(self, area: Rect, buf: &mut Buffer, state: &mut Self.State)`), while
`TermSplit` (`core.term.widget.split`) exposes `layout(...)` and
`render_divider(...)` directly. See the [widget index](../widgets/overview.md)
for the full list.

## Layer 6 — App framework

Module: `core.term.app`

The Elm Architecture: `Model` (`type Msg`, `update(&mut self, msg) -> Command<Self.Msg>`,
`view(&self, frame: &mut Frame)`, plus optional defaults `init`,
`handle_event`, `subscriptions`, and `on_quit`), driven by `run` or
`run_async`. The runtime interprets `Command` and `Subscription` as values —
`update` stays pure while active `AppPlan` nodes step cooperatively on the UI
loop via `noop_context()`. `core.term.app` also provides interactive prompts
(`confirm`, `select`, `input`, `multi_select`, `password`) and OSC 133
semantic zones (`SemanticZone`, `write_semantic_zone`).

See [The Elm pattern in Verum](./elm-pattern.md) for a full treatment.
