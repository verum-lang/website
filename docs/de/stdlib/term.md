---
sidebar_position: 4
title: term
description: "Siebenschichtiges TUI-Framework — Rohe Terminal-E/A, ANSI-Ereignisse, adaptive Farben und Stile, doppelt gepuffertes Rendering, Constraint-/Flex-/Grid-Layout, 19 Widgets und Laufzeit im Stil der Elm-Architektur."
status: partial
status_detail: "Interpreter-Konformitätstests bestehen über core-tests/term hinweg: raw/capabilities und app/accessibility sind complete, app/command ist stable, und raw/{clipboard, cursor, escape, mod}, alle style/*-Submodule, alle event/*-Submodule (keys, mouse, parser, source, stream, types), alle layout/*-Submodule, alle render/*-Submodule (backend, buffer, cell, diff, frame, graphics, viewport), app/{app, prompt, subscription} sowie alle Widget-Suiten (einschließlich canvas und widget/protocol) verfügen über partielle Interpreter-Abdeckung; TTY-/OS-Backend-E/A (termios, wincon, screen) und native AOT-Parität werden separat verfolgt."
locale: "de"
canonicalId: "stdlib/term"
canonicalSha256: "a5b1e0b0ad2939b2"
slug: "/de/docs/stdlib/term"
---

# `core.term` — Terminal- / TUI-Framework {#core-term-terminal-tui-framework}

`core.term` ist Verums siebenschichtiges Terminal- und TUI-Subsystem
(**Ring 5 — domain** in `core/rings.toml`). Jede Schicht ist in sich
abgeschlossen und stellt Protokolle bereit, die von der darüberliegenden Schicht
konsumiert werden — Sie können also für ein CLI-Werkzeug auf Schicht 0 in den
Raw-Modus hinabsteigen oder auf Schicht 6 eine vollständige interaktive
Anwendung bauen.

```text
Schicht 6  App-Framework         Model, run, run_async, Command, Subscription, Eingabeaufforderungen, OSC-133-Zonen
Schicht 5  Widget-Bibliothek     19 Widgets (Block, Paragraph, SelectableList, Table, TextArea, Dropdown, Split, ...)
Schicht 4  Layout-Engine         Rect, LayoutConstraint, TermLayout, Flex, FlexLayout, GridLayout
Schicht 3  Rendering-Engine      Cell, Buffer, Frame, flush_diff, Viewport, Terminal
Schicht 2  Stil & Farbe          Color, Rgb, Hsl, Lab, Style, Theme, Modifier, ColorProfile
Schicht 1  Ereignissystem        Event, KeyEvent, MouseEvent, ResizeEvent, InputParser, EventStream
Schicht 0  Rohe Terminal-E/A     RawTerminal, TerminalMode, TerminalSize, EscapeWriter, TermCapabilities
```

## Eine `core.term`-Schicht wählen {#choosing-a-term-layer}

| Ziel | Einstieg bei | Zentrale Typen |
| --- | --- | --- |
| Vollständige interaktive TUI-App mit Zustandsschleife im Elm-Stil | Schicht 6 (`core.term.app`) + Schicht 5 (`core.term.widget`) | `Model`, `run`, `Command`, `Subscription`, `Block`, `Table`, `TextArea` |
| Off-Screen-Layoutberechnung, Zellpuffer und Diffing-Tests | Schicht 4 (`core.term.layout`) + Schicht 3 (`core.term.render`) | `Rect`, `TermLayout`, `FlexLayout`, `GridLayout`, `Buffer`, `flush_diff` |
| Gestylte CLI-Ausgabe, Themes und perzeptuelle Farbanpassung | Schicht 2 (`core.term.style`) | `Color`, `Rgb`, `Style`, `Modifier`, `Theme`, `ColorProfile` |
| Low-Level-ANSI-Escape-Sequenzen, roher TTY-Modus oder eigenes Eingabe-Parsing | Schicht 0 (`core.term.raw`) + Schicht 1 (`core.term.event`) | `RawTerminal`, `EscapeWriter`, `InputParser`, `Event` |

## Schnellstart {#quick-start}

Teilen Sie ein Layout-Rechteck auf, stylen Sie ein Zellattribut und schreiben Sie Text in einen Off-Screen-`Buffer`, ohne dass ein aktives TTY erforderlich ist:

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

## Schicht 0 — Rohes Terminal (`core.term.raw`) {#layer-0-raw-terminal-core-term-raw}

`RawTerminal` ist ein Protokoll, das `Read + Write` erweitert und von
`PosixTerminal` (Linux/macOS) sowie `WindowsTerminal` (Windows) implementiert
wird. `Terminal.backend_mut()` leiht das aktive Backend exklusiv aus.

- Unter Windows fragt die Konstruktion von `WindowsTerminal` die Konsolenmodi
  von stdin/stdout ab und gibt `StreamError` zurück, falls eines der Handles
  umgeleitet ist; gepufferte Schreibvorgänge setzen nach einem teilweisen
  Flush am ersten unbestätigten Byte fort.
- Unter Linux und macOS liest `core.term.raw.get_terminal_size(fd)` das Fensterraster
  (gibt `Maybe.None` bei Pixeldimensionen von null und `StreamError` zurück,
  wenn dies nicht unterstützt wird).
- `core.term.raw.screen.query_cursor_position(fd)` sendet DSR und gibt
  nullbasierte `(row, column)`-Koordinaten zurück (erfordert den Raw-Modus;
  gibt bei fehlerhaften Antworten `InvalidData` zurück oder läuft nach 100 ms
  ab).
- `core.term.raw.query_background_color(fd)` sendet OSC 11 und gibt unter
  derselben Frist `Maybe<QueryRgb>` (`r`, `g`, `b` als 8-Bit-Felder) zurück,
  wobei BEL- oder ST-Terminatoren akzeptiert werden.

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
    | All            // gesamter Bildschirm           (CSI 2 J)
    | Purge          // Bildschirm + Scrollback       (CSI 3 J)
    | AfterCursor    // Cursor bis Ende               (CSI 0 J)
    | BeforeCursor   // Anfang bis Cursor             (CSI 1 J)
    | CurrentLine    // aktuelle Zeile                (CSI 2 K)
    | UntilNewLine;  // Cursor bis Zeilenende         (CSI 0 K)
```

| Protokoll | Zentrale Operationen |
| --- | --- |
| `RawTerminal` | `enable_raw_mode()`, `disable_raw_mode()`, `enter_alternate_screen()`, `leave_alternate_screen()`, `size() -> IoResult<TerminalSize>`, `is_tty() -> Bool`, `set_mouse_capture(Bool)`, `set_focus_events(Bool)`, `set_bracketed_paste(Bool)`, `set_cursor_visible(Bool)`, `set_cursor_shape(CursorShape)` |
| `EscapeWriter` | `write_sequence(Text)`, `write_csi(List<Int>, Byte)`, `write_osc(Int, Text)`, `write_dcs(Text)`, `move_to(Int, Int)`, `clear(ClearMode)`, `begin_sync()`, `end_sync()` |

Jeder Modus-Setter auf `RawTerminal` übernimmt einen einzelnen `Bool`-Parameter
statt separater Enable/Disable-Paare. `EscapeWriter` übernimmt besessene
`Text`-/`List<Int>`-Payloads, sodass Backends Sequenzen sicher puffern können.

---

## Schicht 1 — Ereignisse (`core.term.event`) {#layer-1-events-core-term-event}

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
// Konstanten: Modifiers.NONE, .SHIFT, .CTRL, .ALT, .SUPER, .HYPER, .META
// Methoden:   m.contains(flag) -> Bool, m.is_empty() -> Bool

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

### Ereignisse parsen und streamen {#parsing-and-streaming-events}

`InputParser` ist ein zustandsbehafteter ANSI-/UTF-8-DFA-Parser. Füttern Sie
Rohbytes über `feed(&mut self, data: &[Byte]) -> Int` (gibt die Anzahl der neu
erkannten Ereignisse zurück) und entnehmen Sie Ereignisse über
`next_event(&mut self) -> Maybe<Event>`:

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

- **`EventStream`**: synchrone Quelle (`EventStream.stdin()`, `read()`, `try_read()`, `poll(...)`, `drain_pending()`, `reset()`).
- **`AsyncEventStream`**: asynchrone Quelle (`AsyncEventStream.stdin()`, `next()`).

---

## Schicht 2 — Stil & Farbe (`core.term.style`) {#layer-2-style-color-core-term-style}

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

- Hex-Parsing liegt auf `Rgb.from_hex(hex: &Text) -> Maybe<Rgb>` (zuzüglich der
  Komfortfunktion `core.term.style.color_utils.hex(h: Text) -> Color`).
- Wahrnehmungsangepasste Farbanpassung verwendet `Rgb.to_lab()`, `Rgb.to_hsl()`,
  `Hsl.to_rgb()`, `adapt_color(color, profile)`, `darken`, `lighten`,
  `lerp_color` und `gradient`.

### `Modifier`-Bitfeld (`core.term.style.modifier`) {#modifier-bitfield-core-term-style-modifier}

`Modifier` ist ein `UInt16`-Bitfeld-Record mit großgeschriebenen SGR-Konstanten
(`UPPERCASE`) und Mengenoperationen (`union`, `intersection`, `difference`,
`symmetric_difference`, `contains`, `is_empty`, `insert`, `remove`):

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

### `Style` und `Theme` {#style-and-theme}

`Style` verfolgt sowohl `add_modifier` als auch `sub_modifier`, sodass
Stil-Patches Attribute sowohl aktivieren als auch löschen können:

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

Verwenden Sie `Theme.dark()`, `Theme.light()` oder
`Theme.auto_detect(bg_color: Maybe<Rgb>)`.

---

## Schicht 3 — Rendering (`core.term.render`) {#layer-3-rendering-core-term-render}

`Buffer` speichert Terminal-Zellen mit Verfolgung von Fortsetzungszellen für
doppelt breite Grapheme. Das Zusammenführen von Puffern bewahrt sowohl
Führungs- als auch Fortsetzungszellen, sofern sie in das Zielrechteck passen:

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

- `Buffer.set_string` schreibt mehrspaltige Grapheme und Fortsetzungszellen
  automatisch und gibt die nächste Spalte zurück. Prüfen Sie vor der
  Indizierung nicht vertrauenswürdiger Koordinaten mit `in_bounds(x, y)`.
- `Frame` stellt `size() -> Rect`, `width()`, `height()`,
  `render_widget(&mut self, widget: &(dyn Widget), area: Rect)`,
  `render_stateful_widget<W: StatefulWidget>(&mut self, widget: W, area: Rect, state: &mut W.State)`,
  `buffer_mut(&mut self) -> &mut Buffer` und
  `set_cursor(x, y)` bereit.
- `Viewport` wählt `Fullscreen`, `Inline { height }` oder `Fixed { area }`.
  `Terminal.new()` öffnet das Terminal, und `draw` bildet die Differenz zwischen
  dem neuen Frame und dem Front-Buffer, umschlossen von synchronisierter Ausgabe
  (Modus 2026: `begin_sync()` / `end_sync()`).

---

## Schicht 4 — Layout (`core.term.layout`) {#layer-4-layout-core-term-layout}

Drei komplementäre Layout-Engines arbeiten auf `Rect`
(`Rect.new(x, y, width, height)`, `width()`, `height()`, `area()`,
`inner(margin)`, `centered(w, h)`, `split_horizontal(at)`, `split_vertical(at)`):

| Engine | Typen & Builder | Anwendungsfall |
| --- | --- | --- |
| Constraint-Solver | `TermLayout.{horizontal, vertical}`, `LayoutConstraint` (`Length`, `Min`, `Max`, `Percentage`, `Ratio`, `Fill(weight)`), `Direction`, `Flex`, `Margin` | Klassische Kopf-/Rumpf-/Fußzeilen-Aufteilung und proportionale Splits |
| Flexbox | `FlexLayout.{row, column}`, `.wrap`, `.justify`, `.align_items`, `.align_content`, `.gap`, `.compute` | Umbruch und Ausrichtung gemäß CSS Flexbox Level 1 |
| Grid | `GridLayout.new(columns, rows)`, `GridTrack` (`Fixed`, `Fr`, `MinMax`, `Auto`), `.column_gap`, `.row_gap`, `.gap`, `.compute(&area)` -> `List<List<Rect>>` | Zweidimensionale Dashboards und Mehr-Paneel-Layouts |

Aus `core.term` re-exportierte Abkürzungen: `header_body_footer`,
`sidebar_main`, `centered`, `equal_columns`, `equal_rows`.

---

## Schicht 5 — Widgets (`core.term.widget`) {#layer-5-widgets-core-term-widget}

### Protokolle {#protocols}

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

Beachten Sie, dass `Widget.render` `&self` ausleiht, während
`StatefulWidget.render` `self` konsumiert und in `&mut Buffer` sowie
`&mut Self.State` schreibt. Rufen Sie innerhalb von
`Model.view(&self, frame: &mut Frame)` für zustandslose Widgets
`frame.render_widget(&widget, area)` und für zustandsbehaftete Widgets
`frame.render_stateful_widget(widget, area, &mut state)` auf (oder leihen Sie
das zugrunde liegende Zellraster über `frame.buffer_mut()` aus, wenn Sie
benutzerdefinierte Render-Hilfsfunktionen wie `TermSplit.render_divider`
aufrufen).

### Alle 19 eingebauten Widgets {#all-19-built-in-widgets}

Die 19 Widget-Structs und ihre Zustandstypen werden sowohl aus
`core.term.widget` als auch aus `core.term` re-exportiert (mit vier kurzen
Aliasen: `TextSpan as Span`, `TableRow as Row`, `TermGauge as Gauge`,
`TermSplit as Split`; die vollständigen Namen `TextSpan`, `TableRow` und
`TermGauge` befinden sich in ihren jeweiligen Blatt-Submodulen, und zugehörige
Enums wie `CanvasMode` liegen in `core.term.widget`):

| Widget | Zustandstyp | Zentrale Builder & Hinweise |
| --- | --- | --- |
| `Block` | Zustandslos | `Block.new().title(Text).title_alignment(Alignment).borders(Borders.ALL).border_type(BorderType.Rounded).border_style(Style).padding(Margin)` |
| `Paragraph` | Zustandslos | `Paragraph.new().text(List<Line>).block(Block).alignment(Alignment).wrap(Wrap.WordWrap).scroll((x, y))`; Zeilen erstellt über `Line.raw(Text)` / `Line.styled(Text, Style)` / `Line.from(List<TextSpan>)` |
| `SelectableList` | `ListState` | `SelectableList.new(items).block(Block).highlight_style(Style).highlight_symbol(">> ")` |
| `Table` | `TableState` | `Table.new(rows, widths).header(TableRow).footer(TableRow).column_spacing(Int).highlight_style(Style).highlight_spacing(HighlightSpacing)` |
| `TextInput` | `TextInputState` | `TextInput.new().placeholder(Text).mask('*')` mit Cursor-/Ankerauswahl und Undo-/Redo-Verlauf |
| `TextArea` | `TextAreaState` | Mehrzeiliger Editor: `TextArea.new().block(Block).line_numbers(true).wrap(WrapMode.WordWrap).tab_width(4)` mit `handle_key`, Undo/Redo, Kopieren/Ausschneiden/Einfügen |
| `Dropdown<T>` | `DropdownState` | Durchsuchbare Auswahl: `Dropdown.new(items, label_fn).placeholder(Text).searchable(true).max_visible(8)` mit `DropdownState.handle_key(&dropdown, ke)` |
| `Split` (`TermSplit`) | `SplitState` | Größenveränderbares Zwei-Paneel-Layout: `Split.horizontal()` / `Split.vertical()`, `.min_first(n).min_second(n).show_divider(true)`, `.layout(area, &state)` -> `(first, divider, second)`, `.render_divider(area, buf, &state)` |
| `Gauge` (`TermGauge`) | Zustandslos | `TermGauge.new().ratio(0.72).label_text("72%").gauge_style(Style)` |
| `Tabs` | Zustandslos | `Tabs.new(titles).select(index).divider("\|")` |
| `Scrollbar` | `ScrollbarState` | `Scrollbar.vertical()` / `Scrollbar.horizontal()`, `.thumb_style(Style).no_arrows()` |
| `Canvas` | Zustandslos | `Canvas.new().mode(CanvasMode.Block).x_bounds(x0, x1).y_bounds(y0, y1).paint(shape)` |
| `Sparkline` | Zustandslos | `Sparkline.new(values).max(100.0).style(Style)` |
| `BarChart` | Zustandslos | `BarChart.new([BarGroup.new([Bar.new(3.0).label("mon")])]).bar_width(3).bar_gap(1)` |
| `Tree` | `TreeState` | `Tree.new(items)` über `List<TreeItem<T>>` mit pfadbasiertem Aufklappen/Auswählen |
| `Menu` | `MenuState` | Vertikales Menü mit `MenuItem.new(label).shortcut(text)`, `MenuItem.separator()`, `.submenu(...)` |
| `Dialog` | `DialogState` | `Dialog.new(body).title(title).buttons([DialogButton.new("Cancel"), DialogButton.new("Delete")]).width_percent(40)` |
| `Spinner` | `SpinnerState` | `Spinner.dots()` (oder `Spinner.new(SpinnerFrames.dots())`), `.label_text(text).style(Style)` |
| `Notification` | Zustandslos | `Notification.info(msg)` / `.warning(msg)` / `.error(msg)` / `.success(msg)`, `.title(t).width(40)` |

:::note{title="Namensunterscheidung: TextSpan vs. Span"}
In `core.term.widget.paragraph` heißt der Typ für inline gestaltete
Textabschnitte `TextSpan` (re-exportiert als `Span` von `core.term.widget` und
`core.term`). Da `core.tracing.data.Span` den Kurznamen `Span` teilt, sollten
Sie `TextSpan` bevorzugt aus `core.term.widget.paragraph` einbinden, wenn Sie
TUI-Code mit Tracing-Modulen kombinieren.
:::

---

## Schicht 6 — Anwendungs-Framework (`core.term.app`) {#layer-6-application-framework-core-term-app}

Schicht 6 implementiert The Elm Architecture (TEA): `Model`, `Command<Msg>`,
`Subscription<Msg>`, `run` / `run_async`, interaktive Eingabeaufforderungen und
semantische Markierungen gemäß OSC 133.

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

- **Command-Builder** (freie Funktionen in `core.term.app`): `none()`,
  `perform(f)`, `task(fut)`, `batch(cmds)`, `sequence(cmds)`, `tick(delay, f)`,
  `quit()`.
- **Subscription-Builder** (freie Funktionen in `core.term.app`, bei
  Namenskonflikten mit `Command` mit Alias versehen): `sub_none()`,
  `interval(period, f)`, `every(period, f)`, `once(delay, f)`,
  `sub_from_stream(stream)`, `sub_batch(subs)`.
- **Einstiegspunkte**:
  - `run<M: Model>(model: M) -> IoResult<()>` — synchroner Einstieg, der die
    kooperative Polling-Schleife ausführt (`AppPlan`-Warteschlange, gepollt mit
    `noop_context()` + synchronem `EventStream`).
  - `run_async<M: Model>(model: M) -> IoResult<()>` — `async fn`-Wrapper, der
    an dieselbe synchrone Polling-Schleife delegiert (blockiert derzeit den
    aufrufenden Thread, ohne an einen äußeren Executor abzugeben).

### Vollständiges Zähler-Beispiel {#complete-counter-example}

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
    // Synchroner Einstieg; in einer async main `run_async(Counter { count: 0 }).await` verwenden.
    run(Counter { count: 0 })
}
```

### Interaktive Eingabeaufforderungen (ohne TUI) {#interactive-prompts-non-tui}

Synchrone Eingabeaufforderungen in `core.term.app` lesen Tastenereignisse von
stdin (Hoch/Runter oder `k`/`j` rotieren durch die Optionen; Leertaste schaltet
in `multi_select` um; Eingabetaste bestätigt; Escape bricht mit `Maybe.None`
oder leerer Liste ab; leere Optionen kehren sofort zurück, ohne das Terminal zu
öffnen):

```verum
mount core.term.app.{confirm, select, multi_select, input, password};

// confirm(message: Text)                         -> IoResult<Bool>
// select(message: Text, options: &List<Text>)    -> IoResult<Maybe<Int>>
// multi_select(message: Text, opts: &List<Text>) -> IoResult<List<Int>>
// input(message: Text)                           -> IoResult<Text>
// password(message: Text)                        -> IoResult<Text>
```

`core.shell.interactive` definiert eine separate Familie mit überlappenden
Namen und ohne `IoResult`-Wrapper — binden Sie in einem Gültigkeitsbereich
jeweils nur eine Familie ein.

:::note{title="Anwendungen mit mehreren Bildschirmen"}
`core.term.app` liefert keinen eigenen Screen-Router oder ein
Command-Palette-Widget aus; modellieren Sie Navigation über mehrere Bildschirme
als Summentyp in Ihrem `Model`-Zustand und verzweigen Sie in `update`, `view`
und `handle_event` darauf.
:::

### Semantische Zonen gemäß OSC 133 (`core.term.app.accessibility`) {#osc-133-semantic-zones-core-term-app-accessibility}

`core.term.app` re-exportiert `SemanticZone`, `Politeness` und
`write_semantic_zone(writer: &mut (dyn EscapeWriter), zone: SemanticZone) -> IoResult<()>`.
Vier Komfort-Marker liegen in `core.term.app.accessibility`:

| Hilfsfunktion | OSC-133-Sequenz | Bedeutung |
| --- | --- | --- |
| `mark_prompt_start(writer)` | `OSC 133;A` | Prompt-Beginn (`SemanticZone.Prompt`) |
| `mark_command_input(writer)` | `OSC 133;B` | Beginn der Befehlseingabe (`SemanticZone.CommandInput`) |
| `mark_command_output(writer)` | `OSC 133;C` | Beginn der Befehlsausgabe (`SemanticZone.CommandOutput`) |
| `mark_command_end(writer, exit_code)` | `OSC 133;D;<code>` | Befehlsabschluss (`SemanticZone.CommandEnd { exit_code }`) |

`SemanticZone` definiert außerdem `Region { role: Text, label: Text }` und
`Live { politeness: Politeness }` (`Off`, `Polite`, `Assertive`).

---

## Status {#status}

| Submodul | Status | Konformitätssuite |
| --- | --- | --- |
| `core.term.raw.capabilities` | **complete** | [core-tests/term/raw/capabilities](https://github.com/verum-lang/verum/tree/main/core-tests/term/raw/capabilities) |
| `core.term.app.accessibility` | **complete** | [core-tests/term/app/accessibility](https://github.com/verum-lang/verum/tree/main/core-tests/term/app/accessibility) |
| `core.term.app.command` | **stable** | [core-tests/term/app/command](https://github.com/verum-lang/verum/tree/main/core-tests/term/app/command) |
| `core.term.raw.{clipboard, cursor, escape, mod}` | **partial** | [core-tests/term/raw](https://github.com/verum-lang/verum/tree/main/core-tests/term/raw) — OSC-52-Zwischenablage, alle 12 ANSI-Cursorsequenz-Emitter, Escape-Konstanten und rohe Terminal-Typen |
| `core.term.event` (`keys`, `mouse`, `parser`, `source`, `stream`, `types`) | **partial** | [core-tests/term/event](https://github.com/verum-lang/verum/tree/main/core-tests/term/event) |
| `core.term.style` (`color`, `color_utils`, `convert`, `hyperlink`, `modifier`, `profile`, `style`, `text_builder`, `theme`) | **partial** | [core-tests/term/style](https://github.com/verum-lang/verum/tree/main/core-tests/term/style) |
| `core.term.layout` (`constraint`, `rect`, `flex`, `grid`, `responsive`, `shortcuts`) | **partial** | [core-tests/term/layout](https://github.com/verum-lang/verum/tree/main/core-tests/term/layout) |
| `core.term.render` (`backend`, `buffer`, `cell`, `diff`, `frame`, `graphics`, `viewport`) | **partial** | [core-tests/term/render](https://github.com/verum-lang/verum/tree/main/core-tests/term/render) |
| `core.term.app.{app, prompt, subscription}` | **partial** | [core-tests/term/app](https://github.com/verum-lang/verum/tree/main/core-tests/term/app) — Elm-`Model`-Protokoll, `AppMessage`, Eingabeaufforderungen und Abonnements |
| `core.term.widget` (alle Widgets plus `protocol`: `barchart`, `block`, `canvas`, `dialog`, `dropdown`, `gauge`, `input`, `list`, `menu`, `notification`, `paragraph`, `protocol`, `scrollbar`, `sparkline`, `spinner`, `split`, `table`, `tabs`, `textarea`, `tree`) | **partial** | [core-tests/term/widget](https://github.com/verum-lang/verum/tree/main/core-tests/term/widget) |
| `core.term.raw.{screen, termios, wincon}` | **unverified** | Plattform-TTY-/WinCon-E/A-Adapter — erfordern interaktive Terminal-Fixtures |

## Siehe auch {#see-also}

- [TUI-Übersicht & Lesepfad](/de/docs/stdlib/term/overview) — vollständiger mehrseitiger Leitfaden, Konzepte, Rezepte und API-Referenzen.
- [API-Referenz — Anwendungs-Framework](/de/docs/stdlib/term/reference/api-app)
- [API-Referenz — Widgets](/de/docs/stdlib/term/reference/api-widgets)
- [Vergleich mit anderen TUI-Frameworks](/de/docs/stdlib/term/comparisons)
- [`core.async`](/de/docs/stdlib/async) — asynchrone Streams und Timer hinter `Command` und `Subscription`.
- [`core.sys`](/de/docs/stdlib/sys) — Plattform-Schnittstellen termios / WinCon unterhalb von Schicht 0.
