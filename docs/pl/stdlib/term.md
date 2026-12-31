---
sidebar_position: 4
title: term
description: "Siedmiowarstwowy framework TUI — surowe we/wy terminala, zdarzenia ANSI, adaptacyjne kolory i style, renderowanie z podwójnym buforowaniem, układ oparty na ograniczeniach, flexbox i siatce, 19 widżetów oraz środowisko wykonawcze w architekturze Elm."
status: partial
status_detail: "Testy zgodności w interpreterze przechodzą w core-tests/term: raw/capabilities i app/accessibility mają status complete, app/command ma status stable, a raw/{clipboard, cursor, escape, mod}, wszystkie podmoduły style/*, wszystkie podmoduły event/* (keys, mouse, parser, source, stream, types), wszystkie podmoduły layout/*, wszystkie podmoduły render/* (backend, buffer, cell, diff, frame, graphics, viewport), app/{app, prompt, subscription} oraz wszystkie zestawy widżetów (w tym canvas i widget/protocol) mają częściowe pokrycie w interpreterze; we/wy backendów TTY/OS (termios, wincon, screen) oraz parytet natywnego AOT są śledzone osobno."
locale: "pl"
canonicalId: "stdlib/term"
canonicalSha256: "a5b1e0b0ad2939b2"
slug: "/pl/docs/stdlib/term"
---

# `core.term` — Framework terminala / TUI {#core-term-terminal-tui-framework}

`core.term` to siedmiowarstwowy podsystem terminala i TUI języka Verum
(**Pierścień 5 — domena** w `core/rings.toml`). Każda warstwa jest
samowystarczalna i udostępnia protokoły konsumowane przez warstwę powyżej,
dzięki czemu możesz zejść do surowego trybu Warstwy 0 w narzędziu CLI albo
zbudować kompletną aplikację interaktywną na Warstwie 6.

```text
Warstwa 6  Framework aplikacji      Model, run, run_async, Command, Subscription, monity, strefy OSC 133
Warstwa 5  Biblioteka widżetów      19 widżetów (Block, Paragraph, SelectableList, Table, TextArea, Dropdown, Split, ...)
Warstwa 4  Silnik układu            Rect, LayoutConstraint, TermLayout, Flex, FlexLayout, GridLayout
Warstwa 3  Silnik renderowania      Cell, Buffer, Frame, flush_diff, Viewport, Terminal
Warstwa 2  Styl i kolor             Color, Rgb, Hsl, Lab, Style, Theme, Modifier, ColorProfile
Warstwa 1  System zdarzeń           Event, KeyEvent, MouseEvent, ResizeEvent, InputParser, EventStream
Warstwa 0  Surowe we/wy terminala   RawTerminal, TerminalMode, TerminalSize, EscapeWriter, TermCapabilities
```

## Wybór warstwy `core.term` {#choosing-a-term-layer}

| Cel | Zacznij od | Kluczowe typy |
| --- | --- | --- |
| Pełna interaktywna aplikacja TUI z pętlą stanu w stylu Elm | Warstwa 6 (`core.term.app`) + Warstwa 5 (`core.term.widget`) | `Model`, `run`, `Command`, `Subscription`, `Block`, `Table`, `TextArea` |
| Obliczanie układu poza ekranem, bufory komórek i testy różnicowe (diffing) | Warstwa 4 (`core.term.layout`) + Warstwa 3 (`core.term.render`) | `Rect`, `TermLayout`, `FlexLayout`, `GridLayout`, `Buffer`, `flush_diff` |
| Stylowane wyjście CLI, motywy i percepcyjna adaptacja kolorów | Warstwa 2 (`core.term.style`) | `Color`, `Rgb`, `Style`, `Modifier`, `Theme`, `ColorProfile` |
| Niskopoziomowe sekwencje ucieczki ANSI, surowy tryb TTY lub własne parsowanie wejścia | Warstwa 0 (`core.term.raw`) + Warstwa 1 (`core.term.event`) | `RawTerminal`, `EscapeWriter`, `InputParser`, `Event` |

## Szybki start {#quick-start}

Podziel prostokąt układu, nadaj styl atrybutowi komórki i zapisz tekst w buforze `Buffer` poza ekranem bez wymagania aktywnego TTY:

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

## Warstwa 0 — Surowy terminal (`core.term.raw`) {#layer-0-raw-terminal-core-term-raw}

`RawTerminal` jest protokołem rozszerzającym `Read + Write`, implementowanym
przez `PosixTerminal` (Linux/macOS) oraz `WindowsTerminal` (Windows).
`Terminal.backend_mut()` zapożycza aktywny backend na wyłączność.

- W systemie Windows konstrukcja `WindowsTerminal` odpytuje tryby konsoli stdin/stdout i zwraca `StreamError`, jeśli którykolwiek uchwyt jest przekierowany; buforowane zapisy wznawiają od pierwszego niepotwierdzonego bajtu po częściowym opróżnieniu.
- W systemach Linux i macOS `core.term.raw.get_terminal_size(fd)` odczytuje siatkę okna (zwracając `Maybe.None` dla zerowych wymiarów pikselowych i `StreamError`, gdy nie jest obsługiwane).
- `core.term.raw.screen.query_cursor_position(fd)` wysyła DSR i zwraca indeksowane od zera współrzędne `(row, column)` (wymaga trybu surowego; zwraca `InvalidData` przy zniekształconych odpowiedziach lub przekracza limit czasu po 100 ms).
- `core.term.raw.query_background_color(fd)` wysyła OSC 11 i zwraca `Maybe<QueryRgb>` (8-bitowe pola `r`, `g`, `b`) w tym samym limicie czasu, akceptując terminatory BEL lub ST.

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
    | All            // cały ekran              (CSI 2 J)
    | Purge          // ekran + bufor przewijania (CSI 3 J)
    | AfterCursor    // od kursora do końca     (CSI 0 J)
    | BeforeCursor   // od początku do kursora  (CSI 1 J)
    | CurrentLine    // bieżący wiersz          (CSI 2 K)
    | UntilNewLine;  // od kursora do końca wiersza (CSI 0 K)
```

| Protokół | Kluczowe operacje |
| --- | --- |
| `RawTerminal` | `enable_raw_mode()`, `disable_raw_mode()`, `enter_alternate_screen()`, `leave_alternate_screen()`, `size() -> IoResult<TerminalSize>`, `is_tty() -> Bool`, `set_mouse_capture(Bool)`, `set_focus_events(Bool)`, `set_bracketed_paste(Bool)`, `set_cursor_visible(Bool)`, `set_cursor_shape(CursorShape)` |
| `EscapeWriter` | `write_sequence(Text)`, `write_csi(List<Int>, Byte)`, `write_osc(Int, Text)`, `write_dcs(Text)`, `move_to(Int, Int)`, `clear(ClearMode)`, `begin_sync()`, `end_sync()` |

Każdy setter trybu w `RawTerminal` przyjmuje pojedynczy parametr `Bool` zamiast
osobnych par włączających i wyłączających. `EscapeWriter` przyjmuje posiadane
ładunki `Text`/`List<Int>`, dzięki czemu backendy mogą bezpiecznie buforować
sekwencje.

---

## Warstwa 1 — Zdarzenia (`core.term.event`) {#layer-1-events-core-term-event}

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
// Stałe: Modifiers.NONE, .SHIFT, .CTRL, .ALT, .SUPER, .HYPER, .META
// Metody: m.contains(flag) -> Bool, m.is_empty() -> Bool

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
// Metody: r.columns() -> Int, r.rows() -> Int
```

### Parsowanie i strumieniowanie zdarzeń {#parsing-and-streaming-events}

`InputParser` to stanowy parser DFA dla ANSI/UTF-8. Dostarczaj surowe bajty
przez `feed(&mut self, data: &[Byte]) -> Int` (zwraca liczbę nowo rozpoznanych
zdarzeń) i odbieraj zdarzenia przez `next_event(&mut self) -> Maybe<Event>`:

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

- **`EventStream`**: źródło synchroniczne (`EventStream.stdin()`, `read()`, `try_read()`, `poll(...)`, `drain_pending()`, `reset()`).
- **`AsyncEventStream`**: źródło asynchroniczne (`AsyncEventStream.stdin()`, `next()`).

---

## Warstwa 2 — Styl i kolor (`core.term.style`) {#layer-2-style-color-core-term-style}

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

- Parsowanie zapisu szesnastkowego znajduje się w `Rgb.from_hex(hex: &Text) -> Maybe<Rgb>` (oraz pomocniczym `core.term.style.color_utils.hex(h: Text) -> Color`).
- Percepcyjna adaptacja kolorów używa `Rgb.to_lab()`, `Rgb.to_hsl()`, `Hsl.to_rgb()`, `adapt_color(color, profile)`, `darken`, `lighten`, `lerp_color` oraz `gradient`.

### Pole bitowe `Modifier` (`core.term.style.modifier`) {#modifier-bitfield-core-term-style-modifier}

`Modifier` jest rekordem pola bitowego `UInt16` ze stałymi SGR pisanymi
`WIELKIMI_LITERAMI` oraz operacjami na zbiorach (`union`, `intersection`,
`difference`, `symmetric_difference`, `contains`, `is_empty`, `insert`, `remove`):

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

### `Style` i `Theme` {#style-and-theme}

`Style` śledzi zarówno `add_modifier`, jak i `sub_modifier`, dzięki czemu
łatki stylów mogą zarówno włączać, jak i wyłączać atrybuty:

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

Używaj `Theme.dark()`, `Theme.light()` lub `Theme.auto_detect(bg_color: Maybe<Rgb>)`.

---

## Warstwa 3 — Renderowanie (`core.term.render`) {#layer-3-rendering-core-term-render}

`Buffer` przechowuje komórki terminala wraz ze śledzeniem kontynuacji
dwuszerokościowych grafemów. Scalanie buforów zachowuje zarówno komórki
prowadzące, jak i kontynuacyjne, gdy mieszczą się w docelowym prostokącie:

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

- `Buffer.set_string` zapisuje wielokolumnowe grafemy i komórki kontynuacji automatycznie oraz zwraca następną kolumnę. Przed indeksowaniem niezaufanych współrzędnych sprawdź `in_bounds(x, y)`.
- `Frame` udostępnia `size() -> Rect`, `width()`, `height()`, `render_widget(&mut self, widget: &(dyn Widget), area: Rect)`, `render_stateful_widget<W: StatefulWidget>(&mut self, widget: W, area: Rect, state: &mut W.State)`, `buffer_mut(&mut self) -> &mut Buffer` oraz `set_cursor(x, y)`.
- `Viewport` wybiera `Fullscreen`, `Inline { height }` lub `Fixed { area }`. `Terminal.new()` otwiera terminal, a `draw` porównuje nową klatkę z buforem przednim w ramach zsynchronizowanego wyjścia (Mode 2026: `begin_sync()` / `end_sync()`).

---

## Warstwa 4 — Układ (`core.term.layout`) {#layer-4-layout-core-term-layout}

Trzy uzupełniające się silniki układu operują na `Rect` (`Rect.new(x, y, width, height)`, `width()`, `height()`, `area()`, `inner(margin)`, `centered(w, h)`, `split_horizontal(at)`, `split_vertical(at)`):

| Silnik | Typy i budowniczy | Przypadek użycia |
| --- | --- | --- |
| Solver ograniczeń | `TermLayout.{horizontal, vertical}`, `LayoutConstraint` (`Length`, `Min`, `Max`, `Percentage`, `Ratio`, `Fill(weight)`), `Direction`, `Flex`, `Margin` | Klasyczne układy nagłówek/treść/stopka oraz podziały proporcjonalne |
| Flexbox | `FlexLayout.{row, column}`, `.wrap`, `.justify`, `.align_items`, `.align_content`, `.gap`, `.compute` | Zawijanie i wyrównywanie według CSS Flexbox Level 1 |
| Siatka (Grid) | `GridLayout.new(columns, rows)`, `GridTrack` (`Fixed`, `Fr`, `MinMax`, `Auto`), `.column_gap`, `.row_gap`, `.gap`, `.compute(&area)` -> `List<List<Rect>>` | Dwuwymiarowe pulpity i układy wielopanelowe |

Skróty re-eksportowane z `core.term`: `header_body_footer`, `sidebar_main`, `centered`, `equal_columns`, `equal_rows`.

---

## Warstwa 5 — Widżety (`core.term.widget`) {#layer-5-widgets-core-term-widget}

### Protokoły {#protocols}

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

Zwróć uwagę, że `Widget.render` zapożycza `&self`, podczas gdy
`StatefulWidget.render` konsumuje `self` i zapisuje do `&mut Buffer` obok
`&mut Self.State`. Wewnątrz `Model.view(&self, frame: &mut Frame)` wywołaj `frame.render_widget(&widget, area)`
dla widżetów bezstanowych oraz `frame.render_stateful_widget(widget, area, &mut state)` dla widżetów stanowych (albo zapożycz bazową siatkę komórek przez `frame.buffer_mut()` przy wywoływaniu własnych funkcji pomocniczych renderowania, takich jak `TermSplit.render_divider`).

### Wszystkie 19 wbudowanych widżetów {#all-19-built-in-widgets}

19 struktur widżetów oraz ich typy stanu są re-eksportowane zarówno z `core.term.widget`, jak i z `core.term` (z czterema krótkimi aliasami: `TextSpan as Span`, `TableRow as Row`, `TermGauge as Gauge`, `TermSplit as Split`; pełne nazwy `TextSpan`, `TableRow`, `TermGauge` znajdują się w swoich podmodułach końcowych, a towarzyszące wyliczenia, takie jak `CanvasMode`, w `core.term.widget`):

| Widżet | Typ stanu | Kluczowi budowniczy i uwagi |
| --- | --- | --- |
| `Block` | Bezstanowy | `Block.new().title(Text).title_alignment(Alignment).borders(Borders.ALL).border_type(BorderType.Rounded).border_style(Style).padding(Margin)` |
| `Paragraph` | Bezstanowy | `Paragraph.new().text(List<Line>).block(Block).alignment(Alignment).wrap(Wrap.WordWrap).scroll((x, y))`; wiersze budowane przez `Line.raw(Text)` / `Line.styled(Text, Style)` / `Line.from(List<TextSpan>)` |
| `SelectableList` | `ListState` | `SelectableList.new(items).block(Block).highlight_style(Style).highlight_symbol(">> ")` |
| `Table` | `TableState` | `Table.new(rows, widths).header(TableRow).footer(TableRow).column_spacing(Int).highlight_style(Style).highlight_spacing(HighlightSpacing)` |
| `TextInput` | `TextInputState` | `TextInput.new().placeholder(Text).mask('*')` z zaznaczeniem kursor/kotwica i historią cofania/ponawiania |
| `TextArea` | `TextAreaState` | Edytor wielowierszowy: `TextArea.new().block(Block).line_numbers(true).wrap(WrapMode.WordWrap).tab_width(4)` z `handle_key`, cofaniem/ponawianiem, kopiowaniem/wycinaniem/wklejaniem |
| `Dropdown<T>` | `DropdownState` | Selektor z wyszukiwaniem: `Dropdown.new(items, label_fn).placeholder(Text).searchable(true).max_visible(8)` z `DropdownState.handle_key(&dropdown, ke)` |
| `Split` (`TermSplit`) | `SplitState` | Układ dwupanelowy o zmiennym rozmiarze: `Split.horizontal()` / `Split.vertical()`, `.min_first(n).min_second(n).show_divider(true)`, `.layout(area, &state)` -> `(first, divider, second)`, `.render_divider(area, buf, &state)` |
| `Gauge` (`TermGauge`) | Bezstanowy | `TermGauge.new().ratio(0.72).label_text("72%").gauge_style(Style)` |
| `Tabs` | Bezstanowy | `Tabs.new(titles).select(index).divider("\|")` |
| `Scrollbar` | `ScrollbarState` | `Scrollbar.vertical()` / `Scrollbar.horizontal()`, `.thumb_style(Style).no_arrows()` |
| `Canvas` | Bezstanowy | `Canvas.new().mode(CanvasMode.Block).x_bounds(x0, x1).y_bounds(y0, y1).paint(shape)` |
| `Sparkline` | Bezstanowy | `Sparkline.new(values).max(100.0).style(Style)` |
| `BarChart` | Bezstanowy | `BarChart.new([BarGroup.new([Bar.new(3.0).label("mon")])]).bar_width(3).bar_gap(1)` |
| `Tree` | `TreeState` | `Tree.new(items)` nad `List<TreeItem<T>>` z rozwijaniem/wyborem opartym na ścieżce |
| `Menu` | `MenuState` | Pionowe menu z `MenuItem.new(label).shortcut(text)`, `MenuItem.separator()`, `.submenu(...)` |
| `Dialog` | `DialogState` | `Dialog.new(body).title(title).buttons([DialogButton.new("Cancel"), DialogButton.new("Delete")]).width_percent(40)` |
| `Spinner` | `SpinnerState` | `Spinner.dots()` (lub `Spinner.new(SpinnerFrames.dots())`), `.label_text(text).style(Style)` |
| `Notification` | Bezstanowy | `Notification.info(msg)` / `.warning(msg)` / `.error(msg)` / `.success(msg)`, `.title(t).width(40)` |

:::note{title="Rozróżnienie nazw: TextSpan vs Span"}
W `core.term.widget.paragraph` typ odcinka ostylowanego w wierszu nazywa się `TextSpan` (re-eksportowany jako `Span` przez `core.term.widget` i `core.term`). Ponieważ `core.tracing.data.Span` dzieli krótką nazwę `Span`, przy łączeniu kodu TUI z modułami śledzenia preferuj montowanie `TextSpan` z `core.term.widget.paragraph`.
:::

---

## Warstwa 6 — Framework aplikacji (`core.term.app`) {#layer-6-application-framework-core-term-app}

Warstwa 6 implementuje architekturę Elm (TEA): `Model`, `Command<Msg>`,
`Subscription<Msg>`, `run` / `run_async`, interaktywne monity oraz znaczniki
dostępności OSC 133.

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

- **Budowniczy poleceń** (wolne funkcje w `core.term.app`): `none()`, `perform(f)`, `task(fut)`, `batch(cmds)`, `sequence(cmds)`, `tick(delay, f)`, `quit()`.
- **Budowniczy subskrypcji** (wolne funkcje w `core.term.app`, z aliasami przy kolizji nazw z `Command`): `sub_none()`, `interval(period, f)`, `every(period, f)`, `once(delay, f)`, `sub_from_stream(stream)`, `sub_batch(subs)`.
- **Punkty wejścia**:
  - `run<M: Model>(model: M) -> IoResult<()>` — synchroniczny punkt wejścia wykonujący kooperacyjną pętlę odpytywania (kolejka `AppPlan` odpytywana za pomocą `noop_context()` + synchroniczny `EventStream`).
  - `run_async<M: Model>(model: M) -> IoResult<()>` — opakowanie `async fn` delegujące do tej samej synchronicznej pętli odpytywania (obecnie blokuje wątek wywołujący bez oddawania sterowania zewnętrznemu egzekutorowi).

### Kompletny przykład licznika {#complete-counter-example}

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
    // Synchroniczny punkt wejścia; wewnątrz asynchronicznego main użyj `run_async(Counter { count: 0 }).await`.
    run(Counter { count: 0 })
}
```

### Interaktywne monity (poza TUI) {#interactive-prompts-non-tui}

Synchroniczne monity w `core.term.app` odczytują zdarzenia klawiatury ze stdin (Góra/Dół lub `k`/`j` zawijają opcje; Spacja przełącza w `multi_select`; Enter akceptuje; Escape anuluje do `Maybe.None` lub pustej listy; puste opcje zwracają natychmiast bez otwierania terminala):

```verum
mount core.term.app.{confirm, select, multi_select, input, password};

// confirm(message: Text)                         -> IoResult<Bool>
// select(message: Text, options: &List<Text>)    -> IoResult<Maybe<Int>>
// multi_select(message: Text, opts: &List<Text>) -> IoResult<List<Int>>
// input(message: Text)                           -> IoResult<Text>
// password(message: Text)                        -> IoResult<Text>
```

`core.shell.interactive` definiuje osobną rodzinę o pokrywających się nazwach i bez opakowania `IoResult` — montuj tylko jedną rodzinę w danym zakresie.

:::note{title="Aplikacje wieloekranowe"}
`core.term.app` nie dostarcza dedykowanego routera ekranów ani widżetu palety poleceń; reprezentuj nawigację wieloekranową jako typ sumaryczny w stanie `Model` i przełączaj go wewnątrz `update`, `view` i `handle_event`.
:::

### Strefy semantyczne OSC 133 (`core.term.app.accessibility`) {#osc-133-semantic-zones-core-term-app-accessibility}

`core.term.app` re-eksportuje `SemanticZone`, `Politeness` oraz `write_semantic_zone(writer: &mut (dyn EscapeWriter), zone: SemanticZone) -> IoResult<()>`. Cztery wygodne znaczniki znajdują się w `core.term.app.accessibility`:

| Funkcja pomocnicza | Sekwencja OSC 133 | Znaczenie |
| --- | --- | --- |
| `mark_prompt_start(writer)` | `OSC 133;A` | Początek zachęty (`SemanticZone.Prompt`) |
| `mark_command_input(writer)` | `OSC 133;B` | Początek wejścia polecenia (`SemanticZone.CommandInput`) |
| `mark_command_output(writer)` | `OSC 133;C` | Początek wyjścia polecenia (`SemanticZone.CommandOutput`) |
| `mark_command_end(writer, exit_code)` | `OSC 133;D;<code>` | Zakończenie polecenia (`SemanticZone.CommandEnd { exit_code }`) |

`SemanticZone` definiuje również `Region { role: Text, label: Text }` oraz `Live { politeness: Politeness }` (`Off`, `Polite`, `Assertive`).

---

## Status {#status}

| Podmoduł | Status | Zestaw testów zgodności |
| --- | --- | --- |
| `core.term.raw.capabilities` | **complete** | [core-tests/term/raw/capabilities](https://github.com/verum-lang/verum/tree/main/core-tests/term/raw/capabilities) |
| `core.term.app.accessibility` | **complete** | [core-tests/term/app/accessibility](https://github.com/verum-lang/verum/tree/main/core-tests/term/app/accessibility) |
| `core.term.app.command` | **stable** | [core-tests/term/app/command](https://github.com/verum-lang/verum/tree/main/core-tests/term/app/command) |
| `core.term.raw.{clipboard, cursor, escape, mod}` | **partial** | [core-tests/term/raw](https://github.com/verum-lang/verum/tree/main/core-tests/term/raw) — schowek OSC 52, wszystkie 12 emiterów sekwencji kursora ANSI, stałe escape oraz surowe typy terminala |
| `core.term.event` (`keys`, `mouse`, `parser`, `source`, `stream`, `types`) | **partial** | [core-tests/term/event](https://github.com/verum-lang/verum/tree/main/core-tests/term/event) |
| `core.term.style` (`color`, `color_utils`, `convert`, `hyperlink`, `modifier`, `profile`, `style`, `text_builder`, `theme`) | **partial** | [core-tests/term/style](https://github.com/verum-lang/verum/tree/main/core-tests/term/style) |
| `core.term.layout` (`constraint`, `rect`, `flex`, `grid`, `responsive`, `shortcuts`) | **partial** | [core-tests/term/layout](https://github.com/verum-lang/verum/tree/main/core-tests/term/layout) |
| `core.term.render` (`backend`, `buffer`, `cell`, `diff`, `frame`, `graphics`, `viewport`) | **partial** | [core-tests/term/render](https://github.com/verum-lang/verum/tree/main/core-tests/term/render) |
| `core.term.app.{app, prompt, subscription}` | **partial** | [core-tests/term/app](https://github.com/verum-lang/verum/tree/main/core-tests/term/app) — protokół Elm `Model`, `AppMessage`, monity (prompts) i subskrypcje |
| `core.term.widget` (wszystkie widżety oraz `protocol`: `barchart`, `block`, `canvas`, `dialog`, `dropdown`, `gauge`, `input`, `list`, `menu`, `notification`, `paragraph`, `protocol`, `scrollbar`, `sparkline`, `spinner`, `split`, `table`, `tabs`, `textarea`, `tree`) | **partial** | [core-tests/term/widget](https://github.com/verum-lang/verum/tree/main/core-tests/term/widget) |
| `core.term.raw.{screen, termios, wincon}` | **unverified** | Platformowe adaptery we/wy TTY/WinCon — wymagają interaktywnego środowiska testowego terminala |

## Zobacz także {#see-also}

- [Przegląd TUI i mapa lektury](/pl/docs/stdlib/term/overview) — pełny wielostronicowy przewodnik, pojęcia, przepisy i dokumentacja API.
- [Dokumentacja API — Framework aplikacji](/pl/docs/stdlib/term/reference/api-app)
- [Dokumentacja API — Widżety](/pl/docs/stdlib/term/reference/api-widgets)
- [Porównanie z innymi frameworkami TUI](/pl/docs/stdlib/term/comparisons)
- [`core.async`](/pl/docs/stdlib/async) — strumienie asynchroniczne i timery wspierające `Command` i `Subscription`.
- [`core.sys`](/pl/docs/stdlib/sys) — platformowe interfejsy termios / WinCon pod Warstwą 0.
