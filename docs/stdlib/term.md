---
sidebar_position: 4
title: term
description: Seven-layer TUI framework — raw terminal I/O, ANSI events, adaptive color and styles, double-buffered rendering, constraint/flex/grid layout, 19 widgets, and Elm-architecture runtime.
status: partial
status_detail: "Interpreter conformance tests pass across core-tests/term: raw/capabilities and app/accessibility are complete, app/command is stable, and raw/{clipboard, cursor, escape, mod}, all style/* submodules, all event/* submodules (keys, mouse, parser, source, stream, types), all layout/* submodules, all render/* submodules (backend, buffer, cell, diff, frame, graphics, viewport), app/{app, prompt, subscription}, and all widget suites (including canvas and widget/protocol) carry partial interpreter coverage; TTY/OS backend I/O (termios, wincon, screen) and native AOT parity are tracked separately."
---

# `core.term` — Terminal / TUI Framework

`core.term` is Verum's seven-layer terminal and TUI subsystem (**Ring 5 — domain** in `core/rings.toml`). Each layer is self-contained and exposes protocols consumed by the layer above, so you can drop down to Layer 0 raw mode for a CLI tool or build a complete interactive application on Layer 6.

```text
Layer 6  App framework      Model, run, run_async, Command, Subscription, prompts, OSC 133 zones
Layer 5  Widget library     19 widgets (Block, Paragraph, SelectableList, Table, TextArea, Dropdown, Split, ...)
Layer 4  Layout engine      Rect, LayoutConstraint, TermLayout, Flex, FlexLayout, GridLayout
Layer 3  Rendering engine   Cell, Buffer, Frame, flush_diff, Viewport, Terminal
Layer 2  Style & color      Color, Rgb, Hsl, Lab, Style, Theme, Modifier, ColorProfile
Layer 1  Event system       Event, KeyEvent, MouseEvent, ResizeEvent, InputParser, EventStream
Layer 0  Raw terminal I/O   RawTerminal, TerminalMode, TerminalSize, EscapeWriter, TermCapabilities
```

## Choosing a `core.term` layer {#choosing-a-term-layer}

| Goal | Start at | Key types |
| --- | --- | --- |
| Full interactive TUI app with Elm-style state loop | Layer 6 (`core.term.app`) + Layer 5 (`core.term.widget`) | `Model`, `run`, `Command`, `Subscription`, `Block`, `Table`, `TextArea` |
| Off-screen layout calculation, cell buffers, and diffing tests | Layer 4 (`core.term.layout`) + Layer 3 (`core.term.render`) | `Rect`, `TermLayout`, `FlexLayout`, `GridLayout`, `Buffer`, `flush_diff` |
| Styled CLI output, themes, and perceptual color adaptation | Layer 2 (`core.term.style`) | `Color`, `Rgb`, `Style`, `Modifier`, `Theme`, `ColorProfile` |
| Low-level ANSI escape sequences, raw TTY mode, or custom input parsing | Layer 0 (`core.term.raw`) + Layer 1 (`core.term.event`) | `RawTerminal`, `EscapeWriter`, `InputParser`, `Event` |

## Quick start {#quick-start}

Split a layout rectangle, style a cell attribute, and write text into an off-screen `Buffer` without requiring a live TTY:

```verum
mount core.term.layout.rect.Rect;
mount core.term.render.buffer.Buffer;
mount core.term.style.color.{Color, Rgb};
mount core.term.style.style.Style;

fn main() {
    let area = Rect.new(0, 0, 16, 4);
    let (top, bottom) = area.split_vertical(2);
    assert_eq(top.height(), 2);
    assert_eq(bottom.height(), 2);

    let accent = Style.new()
        .fg(Color.TrueColor(Rgb.new(80, 180, 255)))
        .bold();

    let mut buf = Buffer.new(top.width(), top.height());
    let next_col = buf.set_string(0, 0, &"verum", accent);
    assert_eq(next_col, 5);
    assert(buf.in_bounds(0, 0));
    assert(buf.to_lines()[0].starts_with(&"verum"));
}
```

---

## Layer 0 — Raw terminal (`core.term.raw`)

`RawTerminal` is a protocol extending `Read + Write` implemented by `PosixTerminal` (Linux/macOS) and `WindowsTerminal` (Windows). `Terminal.backend_mut()` borrows the active backend exclusively.

- On Windows, constructing `WindowsTerminal` queries stdin/stdout console modes and returns `StreamError` if either handle is redirected; buffered writes resume at the first unacknowledged byte after a partial flush.
- On Linux and macOS, `core.term.raw.get_terminal_size(fd)` reads the window grid (returning `Maybe.None` for zero pixel dimensions and `StreamError` when unsupported).
- `core.term.raw.screen.query_cursor_position(fd)` sends DSR and returns zero-based `(row, column)` coordinates (requires raw mode; returns `InvalidData` on malformed replies or times out after 100 ms).
- `core.term.raw.query_background_color(fd)` sends OSC 11 and returns `Maybe<QueryRgb>` (`r`, `g`, `b` 8-bit fields) under the same deadline, accepting BEL or ST terminators.

```verum
public type TerminalSize is {
    public columns: Int,
    public rows: Int,
    public pixel_width: Maybe<Int>,
    public pixel_height: Maybe<Int>,
};

public type CursorShape is
    | BlinkingBlock     | SteadyBlock
    | BlinkingUnderline | SteadyUnderline
    | BlinkingBar       | SteadyBar;

public type ClearMode is
    | All            // entire screen          (CSI 2 J)
    | Purge          // screen + scrollback    (CSI 3 J)
    | AfterCursor    // cursor to end          (CSI 0 J)
    | BeforeCursor   // start to cursor        (CSI 1 J)
    | CurrentLine    // current line           (CSI 2 K)
    | UntilNewLine;  // cursor to end of line  (CSI 0 K)
```

| Protocol | Key operations |
| --- | --- |
| `RawTerminal` | `enable_raw_mode()`, `disable_raw_mode()`, `enter_alternate_screen()`, `leave_alternate_screen()`, `size() -> IoResult<TerminalSize>`, `is_tty() -> Bool`, `set_mouse_capture(Bool)`, `set_focus_events(Bool)`, `set_bracketed_paste(Bool)`, `set_cursor_visible(Bool)`, `set_cursor_shape(CursorShape)` |
| `EscapeWriter` | `write_sequence(Text)`, `write_csi(List<Int>, Byte)`, `write_osc(Int, Text)`, `write_dcs(Text)`, `move_to(Int, Int)`, `clear(ClearMode)`, `begin_sync()`, `end_sync()` |

Each mode setter on `RawTerminal` takes a single `Bool` parameter rather than separate enable/disable pairs. `EscapeWriter` takes owned `Text`/`List<Int>` payloads so backends may buffer sequences safely.

---

## Layer 1 — Events (`core.term.event`)

```verum
public type Event is
    | Key(KeyEvent)
    | Mouse(MouseEvent)
    | Resize(ResizeEvent)
    | Paste(Text)
    | FocusGained
    | FocusLost;

public type KeyEvent is {
    code: KeyCode,
    modifiers: Modifiers,
    kind: KeyEventKind,
};

public type KeyCode is
    | Char(Char)
    | Fn(Int)                            // F1..F35
    | Backspace | Enter | Tab | BackTab
    | Escape | Space | Delete | Insert
    | Left | Right | Up | Down
    | Home | End | PageUp | PageDown
    | CapsLock | NumLock | ScrollLock
    | PrintScreen | Pause | Menu
    | KeypadBegin
    | Null;

public type KeyEventKind is Press | Release | Repeat;

public type Modifiers is { public bits: UInt8 };
// Constants: Modifiers.NONE, .SHIFT, .CTRL, .ALT, .SUPER, .HYPER, .META
// Methods:   m.contains(flag) -> Bool, m.is_empty() -> Bool

public type MouseEvent is {
    kind: MouseEventKind,
    column: Int,
    row: Int,
    modifiers: Modifiers,
};

public type MouseEventKind is
    | Down(MouseButton) | Up(MouseButton) | Drag(MouseButton)
    | Moved | ScrollDown | ScrollUp | ScrollLeft | ScrollRight;

public type MouseButton is Left | Right | Middle;
public type ResizeEvent is { public columns: Int, public rows: Int };
// Methods: r.columns() -> Int, r.rows() -> Int
```

### Parsing and streaming events

`InputParser` is a stateful ANSI/UTF-8 DFA parser. Feed raw bytes with `feed(&mut self, data: &[Byte]) -> Int` (returning the count of newly recognized events) and drain events via `next_event(&mut self) -> Maybe<Event>`:

```verum
mount core.term.event.{InputParser, Event};

fn parse_bytes(raw: &[Byte]) -> List<Event> {
    let mut parser = InputParser.new();
    let _recognized = parser.feed(raw);
    let mut out: List<Event> = List.new();
    while let Maybe.Some(ev) = parser.next_event() {
        out.push(ev);
    }
    out
}
```

- **`EventStream`**: synchronous source (`EventStream.stdin()`, `read()`, `try_read()`, `poll(...)`, `drain_pending()`, `reset()`).
- **`AsyncEventStream`**: async source (`AsyncEventStream.stdin()`, `next()`).

---

## Layer 2 — Style & color (`core.term.style`)

```verum
public type Color is
    | Reset
    | Black   | DarkGrey
    | Red     | DarkRed
    | Green   | DarkGreen
    | Yellow  | DarkYellow
    | Blue    | DarkBlue
    | Magenta | DarkMagenta
    | Cyan    | DarkCyan
    | White   | Grey
    | Ansi256(Int)
    | TrueColor(Rgb)
    | FromHsl(Hsl);

public type Rgb is { public r: UInt8, public g: UInt8, public b: UInt8 };
public type Hsl is { public h: Float, public s: Float, public l: Float };
public type Lab is { public l: Float, public a: Float, public b: Float };

public type ColorProfile is NoColor | Base16 | Ansi256 | TrueColor;
```

- Hex parsing lives on `Rgb.from_hex(hex: &Text) -> Maybe<Rgb>` (plus convenience `core.term.style.color_utils.hex(h: Text) -> Color`).
- Perceptual color adaptation uses `Rgb.to_lab()`, `Rgb.to_hsl()`, `Hsl.to_rgb()`, `adapt_color(color, profile)`, `darken`, `lighten`, `lerp_color`, and `gradient`.

### `Modifier` bitfield (`core.term.style.modifier`)

`Modifier` is a `UInt16` bitfield record with `UPPERCASE` SGR constants and set operations (`union`, `intersection`, `difference`, `symmetric_difference`, `contains`, `is_empty`, `insert`, `remove`):

```verum
public type Modifier is {
    bits: UInt16,
};

implement Modifier {
    public const NONE:              Modifier = Modifier { bits: 0 };
    public const BOLD:              Modifier = Modifier { bits: 1 << 0 };
    public const DIM:               Modifier = Modifier { bits: 1 << 1 };
    public const ITALIC:            Modifier = Modifier { bits: 1 << 2 };
    public const UNDERLINED:        Modifier = Modifier { bits: 1 << 3 };
    public const SLOW_BLINK:        Modifier = Modifier { bits: 1 << 4 };
    public const RAPID_BLINK:       Modifier = Modifier { bits: 1 << 5 };
    public const REVERSED:          Modifier = Modifier { bits: 1 << 6 };
    public const HIDDEN:            Modifier = Modifier { bits: 1 << 7 };
    public const CROSSED_OUT:       Modifier = Modifier { bits: 1 << 8 };
    public const OVERLINED:         Modifier = Modifier { bits: 1 << 9 };
    public const DOUBLE_UNDERLINED: Modifier = Modifier { bits: 1 << 10 };
    public const CURLY_UNDERLINED:  Modifier = Modifier { bits: 1 << 11 };
}
```

### `Style` and `Theme`

`Style` tracks both `add_modifier` and `sub_modifier` so style patches can both enable and clear attributes:

```verum
mount core.term.style.{Style, Color, Rgb, Theme};

fn build_styles() {
    let accent = Style.new()
        .fg(Color.Red)
        .bg(Color.TrueColor(Rgb.new(10, 10, 30)))
        .bold()
        .underlined()
        .not_italic();

    let theme = Theme.dark();
    let _primary = theme.role(&"primary");
    let _ = accent;
}
```

Use `Theme.dark()`, `Theme.light()`, or `Theme.auto_detect(bg_color: Maybe<Rgb>)`.

---

## Layer 3 — Rendering (`core.term.render`)

`Buffer` stores terminal cells with double-width grapheme continuation tracking. Merging buffers preserves both lead and continuation cells when they fit within the target rectangle:

```verum
mount core.term.render.buffer.{Buffer};
mount core.term.layout.rect.{Rect};
mount core.term.style.style.{Style};
mount core.term.style.color.{Color};

fn render_line() -> Text {
    let red = Style.new().underline_color(Color.Red);
    let mut src = Buffer.new(2, 1);
    src.get_mut(0, 0).set_char(&"界", red);
    src.get_mut(1, 0).set_continuation(red);

    let mut dst = Buffer.new(3, 1);
    dst.merge(&src, Rect.new(1, 0, 2, 1));
    assert(dst.get(2, 0).is_continuation());
    dst.to_lines()[0].clone()
}
```

- `Buffer.set_string` writes multi-column graphemes and continuation cells automatically and returns the next column. Check `in_bounds(x, y)` before indexing untrusted coordinates.
- `Frame` exposes `size() -> Rect`, `width()`, `height()`, `render_widget(&mut self, widget: &(dyn Widget), area: Rect)`, `render_stateful_widget<W: StatefulWidget>(&mut self, widget: W, area: Rect, state: &mut W.State)`, `buffer_mut(&mut self) -> &mut Buffer`, and `set_cursor(x, y)`.
- `Viewport` selects `Fullscreen`, `Inline { height }`, or `Fixed { area }`. `Terminal.new()` opens the terminal and `draw` diffs the new frame against the front buffer wrapped in synchronized output (Mode 2026: `begin_sync()` / `end_sync()`).

---

## Layer 4 — Layout (`core.term.layout`)

Three complementary layout engines operate over `Rect` (`Rect.new(x, y, width, height)`, `width()`, `height()`, `area()`, `inner(margin)`, `centered(w, h)`, `split_horizontal(at)`, `split_vertical(at)`):

| Engine | Types & builders | Use case |
| --- | --- | --- |
| Constraint solver | `TermLayout.{horizontal, vertical}`, `LayoutConstraint` (`Length`, `Min`, `Max`, `Percentage`, `Ratio`, `Fill(weight)`), `Direction`, `Flex`, `Margin` | Classic header/body/footer and proportional splits |
| Flexbox | `FlexLayout.{row, column}`, `.wrap`, `.justify`, `.align_items`, `.align_content`, `.gap`, `.compute` | CSS Flexbox Level 1 wrapping and alignment |
| Grid | `GridLayout.new(columns, rows)`, `GridTrack` (`Fixed`, `Fr`, `MinMax`, `Auto`), `.column_gap`, `.row_gap`, `.gap`, `.compute(&area)` -> `List<List<Rect>>` | Two-dimensional dashboards and multi-pane layouts |

Shortcuts re-exported from `core.term`: `header_body_footer`, `sidebar_main`, `centered`, `equal_columns`, `equal_rows`.

---

## Layer 5 — Widgets (`core.term.widget`)

### Protocols

```verum
public type Widget is protocol {
    fn render(&self, area: Rect, buf: &mut Buffer);
};

public type StatefulWidget is protocol {
    type State;
    fn render(self, area: Rect, buf: &mut Buffer, state: &mut Self.State);
};

public type Styled is protocol {
    fn style(self, style: Style) -> Self;
};
```

Note that `Widget.render` borrows `&self` while `StatefulWidget.render` consumes `self` and writes into `&mut Buffer` alongside `&mut Self.State`. Inside `Model.view(&self, frame: &mut Frame)`, call `frame.render_widget(&widget, area)` for stateless widgets and `frame.render_stateful_widget(widget, area, &mut state)` for stateful widgets (or borrow the backing cell grid via `frame.buffer_mut()` when calling custom render helpers such as `TermSplit.render_divider`).

### All 19 built-in widgets

The 19 widget structs and their state types are re-exported from both `core.term.widget` and `core.term` (with four short aliases: `TextSpan as Span`, `TableRow as Row`, `TermGauge as Gauge`, `TermSplit as Split`; full names `TextSpan`, `TableRow`, `TermGauge` live in their leaf submodules, and companion enums such as `CanvasMode` live in `core.term.widget`):

| Widget | State type | Key builders & notes |
| --- | --- | --- |
| `Block` | Stateless | `Block.new().title(Text).title_alignment(Alignment).borders(Borders.ALL).border_type(BorderType.Rounded).border_style(Style).padding(Margin)` |
| `Paragraph` | Stateless | `Paragraph.new().text(List<Line>).block(Block).alignment(Alignment).wrap(Wrap.WordWrap).scroll((x, y))`; lines built with `Line.raw(Text)` / `Line.styled(Text, Style)` / `Line.from(List<TextSpan>)` |
| `SelectableList` | `ListState` | `SelectableList.new(items).block(Block).highlight_style(Style).highlight_symbol(">> ")` |
| `Table` | `TableState` | `Table.new(rows, widths).header(TableRow).footer(TableRow).column_spacing(Int).highlight_style(Style).highlight_spacing(HighlightSpacing)` |
| `TextInput` | `TextInputState` | `TextInput.new().placeholder(Text).mask('*')` with cursor/anchor selection and undo/redo history |
| `TextArea` | `TextAreaState` | Multi-line editor: `TextArea.new().block(Block).line_numbers(true).wrap(WrapMode.WordWrap).tab_width(4)` with `handle_key`, undo/redo, copy/cut/paste |
| `Dropdown<T>` | `DropdownState` | Searchable picker: `Dropdown.new(items, label_fn).placeholder(Text).searchable(true).max_visible(8)` with `DropdownState.handle_key(&dropdown, ke)` |
| `Split` (`TermSplit`) | `SplitState` | Resizable two-pane layout: `Split.horizontal()` / `Split.vertical()`, `.min_first(n).min_second(n).show_divider(true)`, `.layout(area, &state)` -> `(first, divider, second)`, `.render_divider(area, buf, &state)` |
| `Gauge` (`TermGauge`) | Stateless | `TermGauge.new().ratio(0.72).label_text("72%").gauge_style(Style)` |
| `Tabs` | Stateless | `Tabs.new(titles).select(index).divider("\|")` |
| `Scrollbar` | `ScrollbarState` | `Scrollbar.vertical()` / `Scrollbar.horizontal()`, `.thumb_style(Style).no_arrows()` |
| `Canvas` | Stateless | `Canvas.new().mode(CanvasMode.Block).x_bounds(x0, x1).y_bounds(y0, y1).paint(shape)` |
| `Sparkline` | Stateless | `Sparkline.new(values).max(100.0).style(Style)` |
| `BarChart` | Stateless | `BarChart.new([BarGroup.new([Bar.new(3.0).label("mon")])]).bar_width(3).bar_gap(1)` |
| `Tree` | `TreeState` | `Tree.new(items)` over `List<TreeItem<T>>` with path-based expand/select |
| `Menu` | `MenuState` | Vertical menu with `MenuItem.new(label).shortcut(text)`, `MenuItem.separator()`, `.submenu(...)` |
| `Dialog` | `DialogState` | `Dialog.new(body).title(title).buttons([DialogButton.new("Cancel"), DialogButton.new("Delete")]).width_percent(40)` |
| `Spinner` | `SpinnerState` | `Spinner.dots()` (or `Spinner.new(SpinnerFrames.dots())`), `.label_text(text).style(Style)` |
| `Notification` | Stateless | `Notification.info(msg)` / `.warning(msg)` / `.error(msg)` / `.success(msg)`, `.title(t).width(40)` |

:::note{title="Name disambiguation: TextSpan vs Span"}
In `core.term.widget.paragraph`, the inline styled run type is named `TextSpan` (re-exported as `Span` by `core.term.widget` and `core.term`). Because `core.tracing.data.Span` shares the short name `Span`, prefer mounting `TextSpan` from `core.term.widget.paragraph` when combining TUI code with tracing modules.
:::

---

## Layer 6 — Application framework (`core.term.app`)

Layer 6 implements The Elm Architecture (TEA): `Model`, `Command<Msg>`, `Subscription<Msg>`, `run` / `run_async`, interactive prompts, and OSC 133 accessibility markers.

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

- **Command builders** (free functions in `core.term.app`): `none()`, `perform(f)`, `task(fut)`, `batch(cmds)`, `sequence(cmds)`, `tick(delay, f)`, `quit()`.
- **Subscription builders** (free functions in `core.term.app`, aliased where names collide with `Command`): `sub_none()`, `interval(period, f)`, `every(period, f)`, `once(delay, f)`, `sub_from_stream(stream)`, `sub_batch(subs)`.
- **Entry points**:
  - `run<M: Model>(model: M) -> IoResult<()>` — synchronous entry executing the cooperative polling loop (`AppPlan` queue polled with `noop_context()` + synchronous `EventStream`).
  - `run_async<M: Model>(model: M) -> IoResult<()>` — `async fn` wrapper delegating to the same synchronous polling loop (currently blocks the calling thread without yielding to an outer executor).

### Complete counter example

```verum
mount core.io.{IoResult};
mount core.term.*;

type Counter is { count: Int };
type Msg is Increment | Decrement | Quit;

implement Model for Counter {
    type Msg = Msg;

    fn init(@noescape &self) -> Command<Msg> { none() }

    fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Msg.Increment => { self.count += 1; none() },
            Msg.Decrement => { self.count -= 1; none() },
            Msg.Quit      => quit(),
        }
    }

    fn view(&self, f: &mut Frame) {
        let area = f.size();
        let paragraph = Paragraph.new()
            .text([Line.raw(f"Count: {self.count}")])
            .block(Block.new().title(" counter ").borders(Borders.ALL));
        f.render_widget(&paragraph, area);
    }

    fn handle_event(&self, e: Event) -> Maybe<Msg> {
        match e {
            Event.Key(ke) => {
                let k: KeyEvent = ke;
                match k.code() {
                    KeyCode.Char('+') | KeyCode.Up     => Maybe.Some(Msg.Increment),
                    KeyCode.Char('-') | KeyCode.Down   => Maybe.Some(Msg.Decrement),
                    KeyCode.Char('q') | KeyCode.Escape => Maybe.Some(Msg.Quit),
                    _ => Maybe.None,
                }
            }
            _ => Maybe.None,
        }
    }
}

fn main() -> IoResult<()> {
    // Synchronous entry; inside an async main use `run_async(Counter { count: 0 }).await`.
    run(Counter { count: 0 })
}
```

### Interactive prompts (non-TUI)

Synchronous prompts in `core.term.app` read key events from stdin (Up/Down or `k`/`j` wrap options; Space toggles in `multi_select`; Enter accepts; Escape cancels to `Maybe.None` or empty list; empty options return immediately without opening the terminal):

```verum
mount core.term.app.{confirm, select, multi_select, input, password};

// confirm(message: Text)                         -> IoResult<Bool>
// select(message: Text, options: &List<Text>)    -> IoResult<Maybe<Int>>
// multi_select(message: Text, opts: &List<Text>) -> IoResult<List<Int>>
// input(message: Text)                           -> IoResult<Text>
// password(message: Text)                        -> IoResult<Text>
```

`core.shell.interactive` defines a separate family with overlapping names and no `IoResult` wrapper — mount only one family in a given scope.

:::note{title="Multi-screen apps"}
`core.term.app` does not ship a dedicated screen router or command palette widget; represent multi-screen navigation as a sum type in your `Model` state and switch on it inside `update`, `view`, and `handle_event`.
:::

### OSC 133 semantic zones (`core.term.app.accessibility`)

`core.term.app` re-exports `SemanticZone`, `Politeness`, and `write_semantic_zone(writer: &mut (dyn EscapeWriter), zone: SemanticZone) -> IoResult<()>`. Four convenience markers live in `core.term.app.accessibility`:

| Helper | OSC 133 sequence | Meaning |
| --- | --- | --- |
| `mark_prompt_start(writer)` | `OSC 133;A` | Prompt start (`SemanticZone.Prompt`) |
| `mark_command_input(writer)` | `OSC 133;B` | Command input start (`SemanticZone.CommandInput`) |
| `mark_command_output(writer)` | `OSC 133;C` | Command output start (`SemanticZone.CommandOutput`) |
| `mark_command_end(writer, exit_code)` | `OSC 133;D;<code>` | Command completion (`SemanticZone.CommandEnd { exit_code }`) |

`SemanticZone` also defines `Region { role: Text, label: Text }` and `Live { politeness: Politeness }` (`Off`, `Polite`, `Assertive`).

---

## Status

| Submodule | Status | Conformance suite |
| --- | --- | --- |
| `core.term.raw.capabilities` | **complete** | [core-tests/term/raw/capabilities](https://github.com/verum-lang/verum/tree/main/core-tests/term/raw/capabilities) |
| `core.term.app.accessibility` | **complete** | [core-tests/term/app/accessibility](https://github.com/verum-lang/verum/tree/main/core-tests/term/app/accessibility) |
| `core.term.app.command` | **stable** | [core-tests/term/app/command](https://github.com/verum-lang/verum/tree/main/core-tests/term/app/command) |
| `core.term.raw.{clipboard, cursor, escape, mod}` | **partial** | [core-tests/term/raw](https://github.com/verum-lang/verum/tree/main/core-tests/term/raw) — clipboard OSC 52, all 12 ANSI cursor sequence emitters, escape constants, and raw terminal types |
| `core.term.event` (`keys`, `mouse`, `parser`, `source`, `stream`, `types`) | **partial** | [core-tests/term/event](https://github.com/verum-lang/verum/tree/main/core-tests/term/event) |
| `core.term.style` (`color`, `color_utils`, `convert`, `hyperlink`, `modifier`, `profile`, `style`, `text_builder`, `theme`) | **partial** | [core-tests/term/style](https://github.com/verum-lang/verum/tree/main/core-tests/term/style) |
| `core.term.layout` (`constraint`, `rect`, `flex`, `grid`, `responsive`, `shortcuts`) | **partial** | [core-tests/term/layout](https://github.com/verum-lang/verum/tree/main/core-tests/term/layout) |
| `core.term.render` (`backend`, `buffer`, `cell`, `diff`, `frame`, `graphics`, `viewport`) | **partial** | [core-tests/term/render](https://github.com/verum-lang/verum/tree/main/core-tests/term/render) |
| `core.term.app.{app, prompt, subscription}` | **partial** | [core-tests/term/app](https://github.com/verum-lang/verum/tree/main/core-tests/term/app) — Elm `Model` protocol, `AppMessage`, prompts, and subscriptions |
| `core.term.widget` (all widgets plus `protocol`: `barchart`, `block`, `canvas`, `dialog`, `dropdown`, `gauge`, `input`, `list`, `menu`, `notification`, `paragraph`, `protocol`, `scrollbar`, `sparkline`, `spinner`, `split`, `table`, `tabs`, `textarea`, `tree`) | **partial** | [core-tests/term/widget](https://github.com/verum-lang/verum/tree/main/core-tests/term/widget) |
| `core.term.raw.{screen, termios, wincon}` | **unverified** | Platform TTY/WinCon I/O adapters — require interactive terminal fixtures |

## See also

- [TUI Overview & Reading Map](/docs/stdlib/term/overview) — full multi-page guide, concepts, recipes, and API references.
- [API Reference — Application Framework](/docs/stdlib/term/reference/api-app)
- [API Reference — Widgets](/docs/stdlib/term/reference/api-widgets)
- [Comparison with other TUI frameworks](/docs/stdlib/term/comparisons)
- [`core.async`](/docs/stdlib/async) — async streams and timers backing `Command` and `Subscription`.
- [`core.sys`](/docs/stdlib/sys) — platform termios / WinCon interfaces beneath Layer 0.
