---
sidebar_position: 4
title: term
description: "7-Schichten-TUI-Framework — Rohe E/A, Ereignisse, Stil, Rendering, Layout, Widgets, App."
status: partial
locale: "de"
canonicalId: "stdlib/term"
canonicalSha256: "83f294eaf5b02fe2"
slug: "/de/docs/stdlib/term"
---

# `core.term` — Terminal- / TUI-Framework {#core-term-terminal-tui-framework}

Ein siebenschichtiges TUI-Framework. Jede Schicht ist in sich
abgeschlossen; höhere Schichten sind optional, sodass Sie bei Bedarf
jederzeit in den Raw-Modus hinabsteigen können.

```
Schicht 6  Anwendungs-Framework   Model, run, Command, Subscription, Eingabeaufforderungen, OSC-133-Zonen
Schicht 5  Widget-Bibliothek      Block, Paragraph, List, Table, Chart, Tree, Menu, Dialog, Spinner
Schicht 4  Layout-Engine          Rect, LayoutConstraint, TermLayout, Flex, FlexLayout, GridLayout
Schicht 3  Rendering-Engine       Cell, Buffer, Frame, DiffRender, Viewport, Terminal
Schicht 2  Stil & Farbe           Color, Rgb, Hsl, Style, Theme, Modifier, ColorProfile
Schicht 1  Ereignissystem         Event, KeyEvent, MouseEvent, InputParser, EventStream
Schicht 0  Rohe Terminal-E/A      RawTerminal, TerminalMode, TerminalSize, EscapeWriter
```

---

## Schicht 0 — Rohes Terminal {#layer-0-raw-terminal}

Verwenden Sie die Methoden von `RawTerminal`, um Terminalmodi zu
ändern. Die Felder von `TerminalMode` sind auf Backend-Module innerhalb
von `core.term.raw` beschränkt. `TerminalSize` stellt das Zellraster
sowie optionale Pixelabmessungen als öffentliche Felder bereit.

`Terminal.backend_mut()` leiht das aktive Backend exklusiv aus. Unter
Linux und macOS gibt es eine Referenz auf `PosixTerminal` zurück. Unter
Windows gibt es eine Referenz auf `WindowsTerminal` zurück. Beide Typen
sind auf ihren jeweiligen Zielplattformen über `core.term.raw` und
`core.term` verfügbar.

Der Windows-Konstruktor liest die Konsolenmodi für Standardeingabe und
-ausgabe. Er kann mit einem `StreamError` fehlschlagen, wenn eines der
beiden Handles umgeleitet ist. Die Ausgabe ist gepuffert. Schlägt ein
Flush nach einem teilweisen Schreibvorgang fehl, setzt ein erneuter Flush
beim ersten unbestätigten Byte fort.

Unter macOS liest `core.term.raw.get_terminal_size(fd)` die Fenstergröße
dieses Deskriptors. Eine Pixelabmessung von null wird als `Maybe.None`
zurückgegeben. Ein Deskriptor, der keine Fenstergröße melden kann, liefert
einen `StreamError`.

`core.term.raw.screen.query_cursor_position(fd)` sendet eine
DSR-Anfrage auf `fd` und gibt nullbasierte `(row, column)`-Koordinaten
zurück. Versetzen Sie das Terminal vor dem Aufruf in den Raw-Modus. Ein
fehlerhafter vollständiger Bericht liefert `InvalidData`. Ein
unvollständiger Bericht läuft nach 100 ms in ein Timeout.

`core.term.raw.query_background_color(fd)` sendet OSC 11 auf der
Standardausgabe und liest die Antwort von `fd` innerhalb derselben Frist.
Es akzeptiert einen BEL- oder ST-Terminator und liefert `Maybe<QueryRgb>`.
Die öffentlichen Felder `r`, `g` und `b` enthalten 8-Bit-Komponenten.
Eine fehlende oder fehlerhafte Antwort liefert `Maybe.None`.

```verum
public type TerminalSize is {
    public columns: Int,
    public rows: Int,
    public pixel_width: Maybe<Int>,
    public pixel_height: Maybe<Int>,
};

// Jede Form ist ein BLINKING/STEADY-Paar — es gibt kein bloßes `Block`,
// `Line` oder `Underline`, und das dritte Paar heißt `Bar`, nicht `Line`.
type CursorShape is
    | BlinkingBlock     | SteadyBlock
    | BlinkingUnderline | SteadyUnderline
    | BlinkingBar       | SteadyBar;

type RawTerminal is { ... };
type EscapeWriter is { ... };

type ClearMode is
    | All            // gesamter Bildschirm           (CSI 2 J)
    | Purge          // Bildschirm + Scrollback       (CSI 3 J)
    | AfterCursor    // Cursor → Bildschirmende       (CSI 0 J)
    | BeforeCursor   // Anfang → Cursor               (CSI 1 J)
    | CurrentLine    // die Zeile                     (CSI 2 K)
    | UntilNewLine;  // Cursor → Zeilenende           (CSI 0 K)

type TermCapabilities is { ... };

// `RawTerminal` ist ein PROTOKOLL (`core/term/raw/mod.vr:112`, erweitert
// Read + Write), kein Typ, den man konstruiert. `termios.vr` und `wincon.vr`
// implementieren es; man erhält eines von der Plattformschicht.
t.enable_raw_mode() -> IoResult<()>          t.disable_raw_mode() -> IoResult<()>
t.enter_alternate_screen() -> IoResult<()>   t.leave_alternate_screen() -> IoResult<()>
t.size() -> IoResult<TerminalSize>           t.is_tty() -> Bool

// EIN Setter pro Modus mit einem Bool — es gibt kein enable_/disable_-Paar.
t.set_mouse_capture(enable: Bool)   -> IoResult<()>
t.set_focus_events(enable: Bool)    -> IoResult<()>
t.set_bracketed_paste(enable: Bool) -> IoResult<()>
t.set_cursor_visible(visible: Bool) -> IoResult<()>
t.set_cursor_shape(shape: CursorShape) -> IoResult<()>

// EscapeWriter erweitert Write und behandelt Cursorbewegungen und Steuersequenzen.
ew.write_sequence(sequence: Text)              -> IoResult<()>
ew.write_csi(params: List<Int>, final_byte: Byte) -> IoResult<()>
ew.write_osc(code: Int, data: Text)            -> IoResult<()>
ew.write_dcs(data: Text)                       -> IoResult<()>
ew.move_to(col: Int, row: Int)                 -> IoResult<()>
ew.clear(mode: ClearMode)                      -> IoResult<()>
ew.begin_sync()                                 ew.end_sync()
```

Der Writer übernimmt die Eigentümerschaft einer vollständigen Sequenz,
der CSI-Parameterliste oder der OSC- bzw. DCS-Nutzdaten. Ein Backend
kann diese Werte nach dem Aufruf puffern. Verwenden Sie `Style` und den
Render-`Buffer`, um Stile auf Schicht 3 zusammenzusetzen.

Verwenden Sie Schicht 0, wenn Sie rohe Kontrolle benötigen oder Umgebungen
anvisieren, die von höheren Schichten nicht unterstützt werden.

---

## Schicht 1 — Ereignisse {#layer-1-events}

```verum
type Event is
    | Key(KeyEvent)
    | Mouse(MouseEvent)
    | Resize(ResizeEvent)
    | Paste(Text)
    | FocusGained | FocusLost;

// Drei Felder, nicht vier — es gibt kein `state`.
type KeyEvent is {
    code: KeyCode,
    modifiers: Modifiers,
    kind: KeyEventKind,
};

// Die Funktionstasten-Variante heißt `Fn`, nicht `F`; die Escape-Taste
// heißt `Escape`, nicht `Esc`; und es gibt kein `Media(MediaKey)`. `Space`
// und `KeypadBegin` sind real und hatten gefehlt.
type KeyCode is
    | Char(Char)
    | Fn(Int)                            // F1–F35
    | Backspace | Enter | Tab | BackTab
    | Escape | Space | Delete | Insert
    | Left | Right | Up | Down
    | Home | End | PageUp | PageDown
    | CapsLock | NumLock | ScrollLock
    | PrintScreen | Pause | Menu
    | KeypadBegin                        // Ziffernblock 5 ohne NumLock
    | Null;                              // Strg+Leertaste oder ein NUL-Byte

type KeyEventKind is Press | Release | Repeat;

// `Modifiers` ist ein RECORD von Bits mit GROSSBUCHSTABEN-Konstanten — es
// gibt in der Sprache kein `bitflags`-Konstrukt.
type Modifiers is { bits: UInt8 };
// Modifiers.SHIFT / .CTRL / .ALT / .SUPER / .HYPER / .META
// m.contains(flag) -> Bool     m.is_empty() -> Bool
type MouseEvent is { kind: MouseEventKind, column: Int, row: Int, modifiers: Modifiers };
type MouseEventKind is
    | Down(MouseButton) | Up(MouseButton) | Drag(MouseButton)
    | Moved | ScrollDown | ScrollUp | ScrollLeft | ScrollRight;
type MouseButton is Left | Right | Middle;
type ResizeEvent is { columns: Int, rows: Int };   // `columns`, nicht `cols`

type InputParser is { ... };                      // ANSI-FSM
InputParser.new() -> InputParser
parser.feed(bytes: &[Byte]) -> List<Event>

type EventStream is { ... };
EventStream.new(...)   EventStream.stdin()
stream.read()          // blockierend
stream.try_read()      // nicht-blockierend
stream.poll(...)       stream.drain_pending()      stream.reset()

// `next()` existiert auf der ASYNC-Variante, und auf keiner von beiden gibt
// es `poll_with_timeout`.
type AsyncEventStream is { ... };
AsyncEventStream.new(...)   AsyncEventStream.stdin()   astream.next()
```

---

## Schicht 2 — Stil & Farbe {#layer-2-style-colour}

```verum
// Die 16 ANSI-Farben heißen Basis/Dark, nicht Basis/Light — `DarkRed`
// ist die abgedunkelte Hälfte von `Red`, und eine `Light*`-Familie gibt es gar nicht.
type Color is
    | Reset
    | Black   | DarkGrey
    | Red     | DarkRed
    | Green   | DarkGreen
    | Yellow  | DarkYellow
    | Blue    | DarkBlue
    | Magenta | DarkMagenta
    | Cyan    | DarkCyan
    | White   | Grey
    | Ansi256(Int)                  // nicht `Indexed`, und Int statt UInt8
    | TrueColor(Rgb)                // nicht `Rgb(Rgb)`
    | FromHsl(Hsl);                 // nicht `Hsl(Hsl)`

type Rgb is { public r: UInt8, public g: UInt8, public b: UInt8 };
type Hsl is { public h: Float, public s: Float, public l: Float };
type Lab is { public l: Float, public a: Float, public b: Float };

// Das Parsen lebt auf Rgb und liefert Maybe, nicht Result — es gibt kein
// `Color.from_hex` und kein `ColorError`.
Rgb.from_hex(hex: &Text) -> Maybe<Rgb>          // "#RRGGBB" oder "RRGGBB"
hex(h: Text) -> Color                            // core.term.style.color_utils
Rgb.to_hsl() -> Hsl              Hsl.to_rgb() -> Rgb
Rgb.to_lab() -> Lab              adapt_color(color: Color, profile: ColorProfile) -> Color

type ColorProfile is NoColor | Base16 | Ansi256 | TrueColor;
// Ein Profil wird IN `adapt_color` übergeben; nichts in core.term erkennt
// automatisch eines — es gibt kein `detect_color_profile`.
darken(color: Rgb, amount: Float) -> Rgb    lighten(color: Rgb, amount: Float) -> Rgb
lerp_color(a: Rgb, b: Rgb, t: Float) -> Rgb gradient(start: Rgb, end: Rgb, steps: Int) -> List<Rgb>

type Modifier is bitflags {
    Bold, Dim, Italic, Underline, SlowBlink, RapidBlink,
    Reversed, Hidden, CrossedOut,
};

// ZWEI Modifier-Felder, nicht eines. `Style` ist patchbar: `add_modifier`
// schaltet ein Patch EIN und `sub_modifier` schaltet es AUS, sodass
// `.not_italic()` darstellbar ist statt eine Lücke in der API zu lassen.
type Style is {
    fg: Maybe<Color>,
    bg: Maybe<Color>,
    underline_color: Maybe<Color>,
    add_modifier: Modifier,
    sub_modifier: Modifier,
};

Style.new()
    .fg(Color.Red)
    .bg(Color.TrueColor(Rgb.new(10, 10, 30)))
    .bold()
    .underlined()
    .not_italic()

type Theme is { ... };
Theme.dark() -> Theme                Theme.light() -> Theme
Theme.auto_detect(bg_color: Maybe<Rgb>) -> Theme
theme.role(&"primary")               theme.role(&"text_dim")
```

---

## Schicht 3 — Rendering {#layer-3-rendering}

`Buffer` speichert Terminalspalten. Ein Graphem kann zwei Spalten
belegen. Die erste Zelle hält Text und Stil, und die zweite vermerkt die
Fortsetzung. Ein Merge kopiert beide Spalten gemeinsam, wenn sie in das
Ziel und das angeforderte Rechteck passen.

```verum
mount core.term.render.buffer.Buffer;
mount core.term.layout.rect.Rect;
mount core.term.style.style.Style;
mount core.term.style.color.Color;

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

`render_line()` gibt `" 界"` zurück. Bei einer Zeichenkette aus
Graphemen schreibt `Buffer.set_string` Fortsetzungszellen automatisch und
gibt die nächste Spalte zurück. Verwenden Sie `in_bounds(x, y)`, bevor
Sie extern übergebene Koordinaten lesen. `get` leiht eine Zelle aus und
`get_mut` leiht sie exklusiv aus. Auf einer Zelle leiht `grapheme()` den
Text aus, `style()` liest den Stil, und `set_style` bewahrt ihre
Spaltenrolle. Zellgleichheit schließt die Unterstreichungsfarbe ein.

Ein `Frame` gibt Widgets ihren Zeichenbereich und vermerkt die
gewünschte Cursorposition. Ein `Viewport` kann das gesamte Terminal
abdecken, eine Anzahl von Inline-Zeilen reservieren oder ein festes
Rechteck belegen. `Terminal.new()` öffnet das Prozessterminal. Seine
Methode `draw` rendert einen Frame und flusht die Differenz zwischen den
Puffern. Das Backend stellt Cursor-Sichtbarkeit, Löschen und Flushen
bereit.

---

## Schicht 4 — Layout {#layer-4-layout}

Konstruieren Sie ein Rechteck mit `Rect.new(x, y, width, height)`. Sein
Ursprung ist vorzeichenbehaftet. Lesen Sie seine nicht-negativen
Abmessungen mit `width()` und `height()`.

```text
rect.area() -> Int              rect.contains(x, y) -> Bool
rect.left() / .right() / .top() / .bottom() -> Int
rect.is_empty() -> Bool         rect.centered(width, height) -> Rect
rect.intersection(&other) -> Rect               rect.union(&other) -> Rect
rect.inner(margin: Margin) -> Rect
// `split_horizontal` schneidet an EINER Position und gibt das PAAR zurück —
// es ist nicht der Constraint-Solver. Aufteilen nach Constraints ist `TermLayout`.
rect.split_horizontal(at: Int) -> (Rect, Rect)
rect.split_vertical(at: Int) -> (Rect, Rect)

type Margin is { top: Int, right: Int, bottom: Int, left: Int };   // CSS-Reihenfolge
Margin.uniform(n) / .horizontal(n) / .vertical(n) / .symmetric(h, v)

// Der Typ heißt `LayoutConstraint`. (`Constraint` ist ein anderer Typ in
// core.database.) Es gibt kein `Fixed` — exakte Größe ist `Length` — und
// `Fill` trägt ein GEWICHT, statt allein zu stehen.
type LayoutConstraint is
    | Length(Int)               // exakte Größe in Zellen
    | Min(Int) | Max(Int)
    | Percentage(Int)           // 0..=100
    | Ratio(Int, Int)           // Zähler, Nenner
    | Fill(Int);                // Anteil am Rest, Gewicht > 0

type Direction is Horizontal | Vertical;

// `Flex` ist ein SUMMENTYP — wie freier Raum verteilt wird — kein Builder.
type Flex is Start | Center | End | SpaceBetween | SpaceAround;

// `TermLayout` ist das, was ein Rect aufteilt. `Fill` trägt ein GEWICHT,
// `margin` nimmt einen `Margin`-Record, und `split` nimmt das Rect per Wert.
TermLayout.horizontal() / TermLayout.vertical() -> TermLayout
    .constraints(cs: List<LayoutConstraint>)
    .margin(m: Margin)          // { top, right, bottom, left }
    .flex(f: Flex) / .spacing(n)
    .split(area: Rect) -> List<Rect>

// Eine separate Flexbox-Engine, für das CSS-Modell:
FlexLayout.row() / .column()
    .wrap(..) .justify(..) .align_items(..) .align_content(..) .gap(..)
    .compute(..)

type GridLayout is { ... };
type GridTrack is Fixed(Int) | Fr(Float) | MinMax(Int, Int) | Auto;

// Tracks sind KONSTRUKTOR-Argumente, keine Builder, und das Ergebnis ist
// eine Liste von Zeilen aus Rect — es gibt keinen Typ `GridAreas`.
GridLayout.new(columns: List<GridTrack>, rows: List<GridTrack>) -> GridLayout
    .column_gap(n) / .row_gap(n) / .gap(n)
    .compute(&area: &Rect) -> List<List<Rect>>
```

---

## Schicht 5 — Widgets {#layer-5-widgets}

### Protokolle {#protocols}

```verum
// Aus core/term/widget/protocol.vr. Beide nehmen ein eigenes `Rect` und den
// BUFFER — kein `&mut Frame` — und das zustandsbehaftete heißt ebenfalls
// `render`; es gibt kein `render_stateful`. Beachten Sie die unterschiedlichen
// Empfänger: `Widget` leiht aus, `StatefulWidget` konsumiert.
type Widget is protocol {
    fn render(&self, area: Rect, buf: &mut Buffer);
}
type StatefulWidget is protocol {
    type State;
    fn render(self, area: Rect, buf: &mut Buffer, state: &mut Self.State);
}
type Styled is protocol {
    fn style(self, style: Style) -> Self;
}
```

### Primitive Widgets {#primitive-widgets}

```verum
Block.new()
```

| | |
|---|---|
| `.title("  Title  ")` |  |
| `.title_alignment(Alignment.Center)` | Left \| Center \| Right |
| `.borders(Borders.ALL)` | `Borders` ist ein BIT-SET, kein Summentyp: die Konstanten sind `NONE`, `TOP`, `RIGHT`, `BOTTOM`, `LEFT`, `ALL`, kombiniert über `.union(…)` |
| `.border_type(BorderType.Rounded)` | None \| Plain \| Rounded \| Double \| Thick \| Custom { chars } |
| `.border_style(Style.new().fg(Color.Cyan))` |  |
| `.padding(Margin.uniform(1))` |  |
| `.style(Style.new().bg(Color.TrueColor(Rgb.new(10, 10, 30))))` |  |
| `Paragraph.new()` | nimmt KEIN Textargument — der Text wird über einen Builder gesetzt |
| `.text([Line.raw("body"), Line.styled("hi", st)])` | `List<Line>` |
| `.block(Block.new().borders(Borders.ALL))` |  |
| `.alignment(Alignment.Left)` |  |
| `.wrap(Wrap.WordWrap)` | NoWrap \| WordWrap \| CharWrap |
| `.scroll((0, 0))` | `(x, y)`-Versatz |
| `.style(Style.new().fg(Color.White))` |  |
| `Line.from(spans)` | eine einzelne gestylte Zeile — der Konstruktor heißt `from`, und `Line.raw(text)` / `Line.styled(text, style)` bauen direkt eine |
| `TextSpan.raw("text")` | ein Inline-Abschnitt; die gestylte Form ist `TextSpan.styled("text", Style.new().fg(Color.Red))` |

Der Span-Typ heißt `TextSpan`. Ein bloßes `Span` ist es nicht, und
genau genommen kollidiert es gleich mit zwei anderen Typen — geprüft:

```
grep -rnE '^ *public type (Span|TextSpan)\b' core/ --include='*.vr'
# core/term/widget/paragraph.vr   TextSpan   <- der gewünschte Typ
# core/meta/span.vr               Span = MetaSpan   (Makro-Hygiene)
# core/tracing/data.vr            Span              (ein Tracing-Span)
```

Ein analog hingeschriebenes `Span.new(…)` bindet daher ohne jedes
Murren an den jeweils anderen Typ, den Ihre `mount`-Anweisungen
einbinden.

### Interaktive Widgets {#interactive-widgets}

Jede Zeile unten wurde direkt aus dem `implement`-Block abgelesen, der
sie deklariert. Wo die ältere Seite eine plausibel klingende Form trug,
ist die echte Form direkt daneben benannt — ein Builder, den es nie gab,
liest sich exakt wie einer, den es gibt.

```verum
// --- auswählbare Liste ----------------------------------------------
type ListState is { selected: Maybe<Int>, offset: Int };
SelectableList.new(items)                 // items: List<Line>
    .block(Block.new())
    .highlight_style(Style.new().reversed())
    .highlight_symbol(">> ")
    .render(area, f.buffer, &mut state)

// --- Tabelle --------------------------------------------------------
type TableState is { selected: Maybe<Int>, offset: Int };
// Die Spaltenbreiten sind ein KONSTRUKTOR-Argument, kein `.widths(…)`-
// Builder, und die Zeilen-/Zellentypen heißen `TableRow` / `TableCell`.
// `TableRow.new` nimmt die Zell-TEXTE; `TableCell` ist für gestylte Zellen.
Table.new(rows, [LayoutConstraint.Length(8), LayoutConstraint.Fill(1)])
    .header(TableRow.new(["id", "name"]))
    .footer(TableRow.new(["", "2 rows"]))
    .column_spacing(1)
    .highlight_style(Style.new().bold())
    .highlight_spacing(HighlightSpacing.WhenSelected)

// --- Baum -----------------------------------------------------------
type TreeState is {
    selected: Maybe<List<Int>>,   // Pfad zum ausgewählten Knoten
    expanded: List<List<Int>>,    // Pfade ausgeklappter Knoten
    offset: Int,
};
Tree.new(items)                           // items: List<TreeItem<T>>
    .render(area, f.buffer, &mut state)

// --- Menü -----------------------------------------------------------
// Ein Menü ist vertikal; die Ausrichtung ist keine Stellschraube.
// Horizontale Tabs sind `Tabs`.
Menu.new([
    MenuItem.new("New").shortcut("Ctrl+N"),
    MenuItem.separator(),
    MenuItem.new("Export").submenu([MenuItem.new("JSON")]),
])
    .highlight_style(Style.new().reversed())
    .shortcut_style(Style.new().dim())
    .render(area, f.buffer, &mut state)

// --- Texteingabe ----------------------------------------------------
// Der Zustand hält `value` plus ein Cursor/Anker-PAAR — eine Auswahl ist
// die Spanne zwischen beiden, kein `Maybe<(Int, Int)>`-Feld.
type TextInputState is {
    value: Text, cursor: Int, anchor: Int, scroll_offset: Int,
    undo: List<InputSnapshot>, redo: List<InputSnapshot>, history_cap: Int,
};
TextInput.new()
    .placeholder("type…")
    .mask('*')                            // Passwortfeld: Glyphe maskieren
    .render(area, f.buffer, &mut state)

// --- Fortschrittsbalken (Gauge) -------------------------------------
// `.label` nimmt ein `TextSpan`; die Klartext-Variante ist `.label_text`.
TermGauge.new()
    .ratio(0.72)                          // 0.0..=1.0   (oder .percent(72))
    .label_text("72%")
    .gauge_style(Style.new().fg(Color.Green))

// --- Tabs -----------------------------------------------------------
Tabs.new(titles)                          // titles: List<Text>
    .select(current_index)
    .divider("|")

// --- Bildlaufleiste (Scrollbar) -------------------------------------
type ScrollbarState is {
    content_length: Int, position: Int, viewport_length: Int,
};
// Die Ausrichtung wählt den KONSTRUKTOR; es gibt kein `Scrollbar.new`.
Scrollbar.vertical()                      // oder Scrollbar.horizontal()
    .thumb_style(Style.new().fg(Color.DarkGrey))
    .no_arrows()
    .render(area, f.buffer, &mut state)

// --- Leinwand (Canvas) ----------------------------------------------
// Zeichne eine Diagonale zwischen den gegenüberliegenden Ecken. Beide Endpunkte sind sichtbar.
let node = Heap.new(LineShape.new(-2.0, 10.0, 2.0, 20.0, Color.Green));
Canvas.new().mode(CanvasMode.Block).x_bounds(-2.0, 2.0).y_bounds(10.0, 20.0)
    .paint(node as Heap<dyn Shape>)

// --- Sparkline / Balkendiagramm -------------------------------------
Sparkline.new(values)                     // values: List<Float>
    .max(100.0)
    .style(Style.new().fg(Color.Green))

// Ein Balkendiagramm nimmt GRUPPEN von Balken; die Pro-Balken-Regler liegen auf `Bar`.
BarChart.new([BarGroup.new([Bar.new(3.0).label("mon")])])
    .bar_width(3)
    .bar_gap(1)

// --- Dialog ---------------------------------------------------------
// Der Rumpf ist ein Konstruktorargument. Auf einem Button gibt es kein
// `.primary()`: welcher Button hervorgehoben ist, ist Sache von
// `DialogState`, und die beiden Pro-Button-Regler sind `.style` und `.focused_style`.
Dialog.new("Delete this file?")
    .title("Confirm")
    .buttons([DialogButton.new("Cancel"), DialogButton.new("Delete")])
    .width_percent(40)
    .render(area, f.buffer, &mut state)    // state: DialogState

// --- Spinner / Benachrichtigung -------------------------------------
// Der Frame-Satz ist ein Konstruktorargument, und die benannten Sätze sind
// FUNKTIONEN: `SpinnerFrames.dots()`, oder die Kurzform `Spinner.dots()`.
Spinner.dots()                            // = Spinner.new(SpinnerFrames.dots())
    .label_text("working…")
    .style(Style.new().fg(Color.Yellow))

// Eine Benachrichtigung wird über ihr LEVEL gebaut: info / warning / error /
// success. Es gibt kein `Notification.new`.
Notification.warning("disk nearly full")
    .title("storage")
    .width(40)
    .render(area, f.buffer)
```

---

## Schicht 6 — Anwendungs-Framework {#layer-6-application-framework}

Schleife nach der Elm-Architektur. Implementieren Sie `Model` und
starten Sie `run`.

```verum
// Aus core/term/app/app.vr übernommen. Der assoziierte Typ heißt `Msg`,
// nicht `Message`; `subscriptions` gibt EINE `Subscription` zurück, keine
// Liste; und Terminaleingaben kommen über `handle_event` statt über eine
// Subscription an. `init`, `handle_event`, `subscriptions` und `on_quit`
// haben alle Standardimplementierungen — `update` und `view` müssen Sie schreiben.
type Model is protocol {
    type Msg;
    fn init(&self) -> Command<Self.Msg>;                   // Standard
    fn update(&mut self, msg: Self.Msg) -> Command<Self.Msg>;
    fn view(&self, frame: &mut Frame);
    fn handle_event(&self, event: Event) -> Maybe<Self.Msg>;  // Standard
    fn subscriptions(&self) -> Subscription<Self.Msg>;        // Standard
    fn on_quit(&mut self);                                    // Standard
}

type Command<Msg> is Noop | Perform(fn() -> Msg) | Async(...)
                   | Batch(...) | Sequence(...) | Tick(...) | Quit;
// FREIE FUNKTIONEN, keine assoziierten — `Command.none()` existiert nicht.
none()            perform(|| msg)        task(future)
batch(cmds)       sequence(cmds)         tick(delay, || msg)
quit()

type Subscription<Msg> is None | Interval(Duration, fn() -> Msg)
                   | Every(Duration, fn(Instant) -> Msg)
                   | Once(Duration, fn() -> Msg)
                   | StreamSub(Heap<dyn AppStream<Msg>>)
                   | Batch(List<Subscription<Msg>>);
// Ebenfalls freie Funktionen. Aus `core.term.app` unter Aliasen re-exportiert,
// wo der Name mit dem gleichnamigen Command-Builder kollidieren würde:
// `none` -> `sub_none`, `batch` -> `sub_batch`, `from_stream` -> `sub_from_stream`.
sub_none()        interval(period, || msg)      every(period, |at| msg)
once(delay, || msg)   sub_from_stream(stream)   sub_batch(subs)

// Der Umschlag der Runtime um das eigene Msg des Benutzers. Ein Model
// beobachtet immer nur `Msg`; `AppMessage<Msg>` ist das, was die Schleife weitergibt.
type AppMessage<Msg> is User(Msg) | TermEvent(Event) | Tick(Instant) | Quit;

fn run<M: Model>(initial: M) -> IoResult<()>    
```

### Beispiel {#example}

```verum
type Counter is { count: Int, running: Bool };
type Msg is Increment | Decrement | Quit;

implement Model for Counter {
    type Message = Msg;

    fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Msg.Increment => { self.count += 1; none() }
            Msg.Decrement => { self.count -= 1; none() }
            Msg.Quit      => { self.running = false; Command.exit() }
        }
    }

    fn view(&self, f: &mut Frame) {
        let area = f.area();
        Paragraph.new().text([Line.raw(&f"Count: {self.count}")])
            .block(Block.new().title(&" counter ").borders(Borders.All))
            .render(f, area);
    }

    fn handle_event(&self, e: Event) -> Maybe<Msg> {
        match e {
            Event.Key(k) => match k.code() {
                KeyCode.Char('+') | KeyCode.Up   => Maybe.Some(Msg.Increment),
                KeyCode.Char('-') | KeyCode.Down => Maybe.Some(Msg.Decrement),
                KeyCode.Char('q') | KeyCode.Escape  => Maybe.Some(Msg.Quit),
                _ => Maybe.None,
            },
            _ => Maybe.None,
        }
    }
}

async fn main() {
    run(Counter { count: 0, running: true }).await.expect("tui");
}
```

### Interaktive Eingabeaufforderungen (ohne TUI) {#interactive-prompts-non-tui}

Diese synchronen Eingabeaufforderungen lesen Tastenereignisse von der
Standardeingabe. In einer Auswahlaufforderung bewegen Hoch und Runter
(oder `k` und `j`) umlaufend durch die Optionen. Die Leertaste schaltet
einen Eintrag in einer Mehrfachauswahl um. Enter übernimmt den
hervorgehobenen Index oder die Menge der angehakten Indizes in ihrer
ursprünglichen Reihenfolge.

Escape bricht ab. Eine abgebrochene oder leere Auswahl gibt `Maybe.None`
für `select` und eine leere Liste für `multi_select` zurück. Eine leere
Optionsliste kehrt zurück, bevor das Terminal geöffnet wird. In einer
Bestätigungsaufforderung übernimmt Enter die Standardantwort `false`.

```verum
mount core.term.app.{confirm, select, multi_select, input, password};

confirm(message: Text)                        -> IoResult<Bool>
select(message: Text, options: &List<Text>)   -> IoResult<Maybe<Int>>
multi_select(message: Text, opts: &List<Text>) -> IoResult<List<Int>>
input(message: Text)                          -> IoResult<Text>
password(message: Text)                       -> IoResult<Text>
```

`core.shell.interactive` führt eine zweite Familie mit denselben Namen
und ohne `IoResult`-Wrapper — `confirm(prompt: &Text) -> Bool`,
`select<T: Clone>(prompt: &Text, options: &[(Text, T)]) -> T`,
`input_default`, `input_validated`, `input_required`. Binden Sie nur eine
der beiden ein; die Rückgabeformen unterscheiden sich.

### Router und Befehlspalette — nicht ausgeliefert {#router-and-command-palette-not-shipped}

:::caution{title="Nicht ausgeliefert"}
`Router`, `Screen` und `CommandPalette` sind nicht Teil des
Terminal-Frameworks. Geprüft:

```
grep -rlE '^ *(public )?type (App|Router|Screen|CommandPalette)\b' \
    core/term/ --include='*.vr' | wc -l          # 0
```

Das `\b` ist entscheidend: ohne es trifft das Muster auch auf
`public type AppMessage` zu, das TATSÄCHLICH ausgeliefert wird, und der
Befehl würde dem Kasten widersprechen, für den er als Beleg dient.

```
```

Die Deklarationssuche ist auf `core/term/` beschränkt. Andere Module
definieren andere Typen mit überschneidenden Namen:
`core/net/weft/router.vr` stellt einen HTTP-`Router` bereit, und
`core/cli/runtime.vr` stellt eine Kommandozeilen-`App` bereit. Keines
von beiden liefert einen Builder für Terminal-Navigation oder
Befehlspaletten.

Die ausgelieferte Oberfläche von Schicht 6 besteht aus den fünf
Re-Exporten von `core/term/app/mod.vr` — `grep '^public mount' core/term/app/mod.vr`
— und sonst nichts:

    Model, AppMessage, run, run_async          die Elm-Schleife oben
    Command  + none/perform/task/batch/sequence/tick/quit
    Subscription + none/interval/every/once/from_stream/batch
    confirm, select, input, multi_select, password
    SemanticZone, Politeness, write_semantic_zone

Eine Anwendung mit mehreren Bildschirmen ist heute ein `Model`, dessen
Zustand den aktuellen Bildschirm mitführt und bei dem `handle_event`
darauf verzweigt.
:::

### Zonen für Barrierefreiheit {#accessibility-zones}

`write_semantic_zone` nimmt den Escape-WRITER und eine Zone — zwei
Argumente, nicht einen Frame und einen Bereich — und die Zonen sind
OSC-133-Shell-Zonen. Es gibt kein `Heading` und kein `ListItem`; das
Nächstliegende ist `Region { role, label }`, das die Deklaration als
zukünftige Erweiterung kennzeichnet.

```verum
type SemanticZone is
    | Prompt                                  // OSC 133;A
    | CommandInput                            // OSC 133;B
    | CommandOutput                           // OSC 133;C
    | CommandEnd { exit_code: Int }           // OSC 133;D
    | Region { role: Text, label: Text }      // zukünftige Erweiterung
    | Live { politeness: Politeness };        // zukünftig: Live-Regionen

type Politeness is Off | Polite | Assertive;
```

Die Oberfläche — `core/term/app/accessibility.vr` schreibt den Empfänger
als `&mut (dyn EscapeWriter)`:

```text
write_semantic_zone(writer: &mut (dyn EscapeWriter), zone: SemanticZone)
    -> IoResult<()>

// Die benannten Kurzformen, selbe Datei:
mark_prompt_start(writer)     mark_command_input(writer)
```

Die Rendering-Schicht gibt standardkonforme OSC-133-Markierungen aus,
die Shells, Terminal-Multiplexer und Screenreader verarbeiten können.

---

## Übergreifende Idiome {#cross-cutting-idioms}

### Differentielles Rendering {#differential-rendering}

`Terminal.draw(|f| ...)` baut einen neuen `Frame`, ermittelt die
Differenz zum vorherigen Frame und gibt nur die geänderten Zellen aus.
Ermöglicht flüssige Animationen ohne Flackern.

### Stilkomposition {#style-composition}

Stile sind additiv — `Style.new().fg(Color.Red).bold()` baut schrittweise
auf. `Style.reset()` setzt alles zurück.

### Responsives Layout {#responsive-layout}

```verum
let layout = if area.width() > 120 {
    TermLayout.horizontal().constraints(cs)
} else {
    TermLayout.vertical().constraints(cs)
};
```

---

## Siehe auch {#see-also}

- **[Erste Schritte → Tour](/de/docs/getting-started/tour)** — kurzes
  TUI-Beispiel.
- **[async → Streams](/de/docs/stdlib/async)** — Ereignisströme.
- **[sys → Rohes Terminal](/de/docs/stdlib/sys)** — Plattform-termios / kqueue.
