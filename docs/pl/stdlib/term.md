---
sidebar_position: 4
title: term
description: "7-warstwowy framework TUI — surowe we/wy, zdarzenia, styl, renderowanie, układ, widżety, aplikacja."
status: partial
locale: "pl"
canonicalId: "stdlib/term"
canonicalSha256: "83f294eaf5b02fe2"
slug: "/pl/docs/stdlib/term"
---

# `core.term` — Framework terminala / TUI {#core-term-terminal-tui-framework}

Siedmiowarstwowy framework TUI. Każda warstwa jest samowystarczalna; wyższe
warstwy są opcjonalne, więc w razie potrzeby możesz zejść aż do trybu surowego.

```
Warstwa 6  Framework aplikacji      Model, run, Command, Subscription, monity, strefy OSC 133
Warstwa 5  Biblioteka widżetów      Block, Paragraph, List, Table, Chart, Tree, Menu, Dialog, Spinner
Warstwa 4  Silnik układu            Rect, LayoutConstraint, TermLayout, Flex, FlexLayout, GridLayout
Warstwa 3  Silnik renderowania      Cell, Buffer, Frame, DiffRender, Viewport, Terminal
Warstwa 2  Styl i kolor             Color, Rgb, Hsl, Style, Theme, Modifier, ColorProfile
Warstwa 1  System zdarzeń           Event, KeyEvent, MouseEvent, InputParser, EventStream
Warstwa 0  Surowe we/wy terminala   RawTerminal, TerminalMode, TerminalSize, EscapeWriter
```

---

## Warstwa 0 — surowy terminal {#layer-0-raw-terminal}

Używaj metod `RawTerminal`, aby zmieniać tryby terminala. Pola
`TerminalMode` są ograniczone do modułów backendowych wewnątrz `core.term.raw`.
`TerminalSize` udostępnia siatkę komórek oraz opcjonalne wymiary w pikselach jako
pola publiczne.

`Terminal.backend_mut()` pożycza aktywny backend na wyłączność. W systemach Linux
i macOS zwraca referencję `PosixTerminal`. W systemie Windows zwraca referencję
`WindowsTerminal`. Oba typy są dostępne z `core.term.raw`
i `core.term` na odpowiadających im celach.

Konstruktor dla Windows odczytuje tryby konsoli dla standardowego wejścia i
wyjścia. Może zawieść z błędem `StreamError`, jeśli którykolwiek uchwyt jest przekierowany.
Wyjście jest buforowane. Jeśli opróżnienie bufora (flush) zawiedzie po częściowym zapisie,
ponowne opróżnienie wznawia zapis od pierwszego niepotwierdzonego bajtu.

W systemie macOS `core.term.raw.get_terminal_size(fd)` odczytuje rozmiar okna dla
danego deskryptora. Zerowy wymiar w pikselach jest zwracany jako `Maybe.None`.
Deskryptor, który nie potrafi zgłosić rozmiaru okna, zwraca `StreamError`.

`core.term.raw.screen.query_cursor_position(fd)` wysyła żądanie DSR na
`fd` i zwraca współrzędne `(row, column)` liczone od zera. Przed jej wywołaniem
przełącz terminal w tryb surowy. Zniekształcona pełna odpowiedź zwraca
`InvalidData`. Niekompletna odpowiedź przekracza limit czasu po 100 ms.

`core.term.raw.query_background_color(fd)` wysyła sekwencję OSC 11 na standardowe wyjście
i odczytuje odpowiedź z `fd` z tym samym limitem czasu. Akceptuje terminator BEL lub
ST i zwraca `Maybe<QueryRgb>`. Publiczne pola `r`, `g` i `b`
zawierają składowe ośmiobitowe. Brakująca lub zniekształcona odpowiedź zwraca
`Maybe.None`.

```verum
public type TerminalSize is {
    public columns: Int,
    public rows: Int,
    public pixel_width: Maybe<Int>,
    public pixel_height: Maybe<Int>,
};

// Każdy kształt jest parą BLINKING/STEADY — nie ma gołego `Block`,
// `Line` ani `Underline`, a trzecia para to `Bar`, nie `Line`.
type CursorShape is
    | BlinkingBlock     | SteadyBlock
    | BlinkingUnderline | SteadyUnderline
    | BlinkingBar       | SteadyBar;

type RawTerminal is { ... };
type EscapeWriter is { ... };

type ClearMode is
    | All            // cały ekran                  (CSI 2 J)
    | Purge          // ekran + bufor przewijania   (CSI 3 J)
    | AfterCursor    // kursor → koniec ekranu      (CSI 0 J)
    | BeforeCursor   // początek → kursor           (CSI 1 J)
    | CurrentLine    // bieżący wiersz              (CSI 2 K)
    | UntilNewLine;  // kursor → koniec wiersza     (CSI 0 K)

type TermCapabilities is { ... };

// `RawTerminal` jest PROTOKOŁEM (`core/term/raw/mod.vr:112`, rozszerza
// Read + Write), a nie typem do skonstruowania. Implementują go `termios.vr`
// i `wincon.vr`; egzemplarz otrzymujesz z warstwy platformowej.
t.enable_raw_mode() -> IoResult<()>          t.disable_raw_mode() -> IoResult<()>
t.enter_alternate_screen() -> IoResult<()>   t.leave_alternate_screen() -> IoResult<()>
t.size() -> IoResult<TerminalSize>           t.is_tty() -> Bool

// JEDEN setter na tryb przyjmujący Bool — nie ma pary enable_/disable_.
t.set_mouse_capture(enable: Bool)   -> IoResult<()>
t.set_focus_events(enable: Bool)    -> IoResult<()>
t.set_bracketed_paste(enable: Bool) -> IoResult<()>
t.set_cursor_visible(visible: Bool) -> IoResult<()>
t.set_cursor_shape(shape: CursorShape) -> IoResult<()>

// EscapeWriter rozszerza Write i obsługuje ruch kursora oraz sekwencje sterujące.
ew.write_sequence(sequence: Text)              -> IoResult<()>
ew.write_csi(params: List<Int>, final_byte: Byte) -> IoResult<()>
ew.write_osc(code: Int, data: Text)            -> IoResult<()>
ew.write_dcs(data: Text)                       -> IoResult<()>
ew.move_to(col: Int, row: Int)                 -> IoResult<()>
ew.clear(mode: ClearMode)                      -> IoResult<()>
ew.begin_sync()                                 ew.end_sync()
```

Pisarz przejmuje własność pełnej sekwencji, listy parametrów CSI lub
ładunku OSC i DCS. Backend może buforować te wartości po wywołaniu.
Używaj `Style` oraz bufora renderowania `Buffer`, aby komponować style w Warstwie 3.

Używaj Warstwy 0, gdy potrzebujesz surowej kontroli lub kierujesz kod na
środowiska nieobsługiwane przez wyższe warstwy.

---

## Warstwa 1 — zdarzenia {#layer-1-events}

```verum
type Event is
    | Key(KeyEvent)
    | Mouse(MouseEvent)
    | Resize(ResizeEvent)
    | Paste(Text)
    | FocusGained | FocusLost;

// Trzy pola, nie cztery — nie ma pola `state`.
type KeyEvent is {
    code: KeyCode,
    modifiers: Modifiers,
    kind: KeyEventKind,
};

// Wariant klawisza funkcyjnego to `Fn`, nie `F`; klawisz escape to
// `Escape`, nie `Esc`; i nie ma `Media(MediaKey)`. `Space` oraz
// `KeypadBegin` istnieją naprawdę i wcześniej ich brakowało.
type KeyCode is
    | Char(Char)
    | Fn(Int)                            // F1–F35
    | Backspace | Enter | Tab | BackTab
    | Escape | Space | Delete | Insert
    | Left | Right | Up | Down
    | Home | End | PageUp | PageDown
    | CapsLock | NumLock | ScrollLock
    | PrintScreen | Pause | Menu
    | KeypadBegin                        // klawisz 5 na klawiaturze numerycznej bez NumLock
    | Null;                              // Ctrl+Space lub bajt NUL

type KeyEventKind is Press | Release | Repeat;

// `Modifiers` jest REKORDEM bitów ze stałymi PISANYMI WIELKIMI LITERAMI —
// w języku nie ma konstrukcji `bitflags`.
type Modifiers is { bits: UInt8 };
// Modifiers.SHIFT / .CTRL / .ALT / .SUPER / .HYPER / .META
// m.contains(flag) -> Bool     m.is_empty() -> Bool
type MouseEvent is { kind: MouseEventKind, column: Int, row: Int, modifiers: Modifiers };
type MouseEventKind is
    | Down(MouseButton) | Up(MouseButton) | Drag(MouseButton)
    | Moved | ScrollDown | ScrollUp | ScrollLeft | ScrollRight;
type MouseButton is Left | Right | Middle;
type ResizeEvent is { columns: Int, rows: Int };   // `columns`, nie `cols`

type InputParser is { ... };                      // automat skończony ANSI
InputParser.new() -> InputParser
parser.feed(bytes: &[Byte]) -> List<Event>

type EventStream is { ... };
EventStream.new(...)   EventStream.stdin()
stream.read()          // blokujące
stream.try_read()      // nieblokujące
stream.poll(...)       stream.drain_pending()      stream.reset()

// `next()` należy do strumienia ASYNCHRONICZNEGO i żaden z nich nie ma
// metody `poll_with_timeout`.
type AsyncEventStream is { ... };
AsyncEventStream.new(...)   AsyncEventStream.stdin()   astream.next()
```

---

## Warstwa 2 — styl i kolor {#layer-2-style-colour}

```verum
// 16 kolorów ANSI nazywa się base/Dark, a nie base/Light — `DarkRed`
// jest przyciemnioną połową `Red`, i w ogóle nie ma rodziny `Light*`.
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
    | Ansi256(Int)                  // nie `Indexed`, oraz Int zamiast UInt8
    | TrueColor(Rgb)                // nie `Rgb(Rgb)`
    | FromHsl(Hsl);                 // nie `Hsl(Hsl)`

type Rgb is { public r: UInt8, public g: UInt8, public b: UInt8 };
type Hsl is { public h: Float, public s: Float, public l: Float };
type Lab is { public l: Float, public a: Float, public b: Float };

// Parsowanie znajduje się na Rgb i zwraca Maybe, nie Result — nie ma
// `Color.from_hex` ani `ColorError`.
Rgb.from_hex(hex: &Text) -> Maybe<Rgb>          // "#RRGGBB" lub "RRGGBB"
hex(h: Text) -> Color                            // core.term.style.color_utils
Rgb.to_hsl() -> Hsl              Hsl.to_rgb() -> Rgb
Rgb.to_lab() -> Lab              adapt_color(color: Color, profile: ColorProfile) -> Color

type ColorProfile is NoColor | Base16 | Ansi256 | TrueColor;
// Profil przekazuje się DO `adapt_color`; nic w core.term nie wykrywa go
// za Ciebie — nie ma funkcji `detect_color_profile`.
darken(color: Rgb, amount: Float) -> Rgb    lighten(color: Rgb, amount: Float) -> Rgb
lerp_color(a: Rgb, b: Rgb, t: Float) -> Rgb gradient(start: Rgb, end: Rgb, steps: Int) -> List<Rgb>

type Modifier is bitflags {
    Bold, Dim, Italic, Underline, SlowBlink, RapidBlink,
    Reversed, Hidden, CrossedOut,
};

// DWA pola modyfikatorów, nie jedno. `Style` można łatać: `add_modifier`
// to flagi, które łata WŁĄCZA, a `sub_modifier` to flagi, które WYŁĄCZA,
// dzięki czemu `.not_italic()` da się wyrazić bez luki w API.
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

## Warstwa 3 — renderowanie {#layer-3-rendering}

`Buffer` przechowuje kolumny terminala. Grafem może zajmować dwie kolumny. Pierwsza komórka przechowuje jego tekst i styl, a druga rejestruje kontynuację. Scalanie (`merge`) kopiuje obie kolumny razem, gdy mieszczą się wewnątrz bufora docelowego oraz żądanego prostokąta.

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

`render_line()` zwraca `" 界"`. Dla ciągu grafemów `Buffer.set_string` automatycznie zapisuje komórki kontynuacji i zwraca następną kolumnę. Używaj `in_bounds(x, y)` przed odczytem współrzędnych pochodzących z zewnątrz. `get` pożycza komórkę, a `get_mut` pożycza ją na wyłączność. Na komórce `grapheme()` pożycza tekst, `style()` odczytuje styl, a `set_style` zachowuje jej rolę kolumnową. Równość komórek uwzględnia kolor podkreślenia.

`Frame` daje widżetom ich obszar rysowania i zapisuje żądaną pozycję kursora. `Viewport` może obejmować cały terminal, rezerwować określoną liczbę wierszy w linii (inline) albo zajmować stały prostokąt. `Terminal.new()` otwiera terminal procesu. Jego metoda `draw` renderuje klatkę i wysyła różnicę między buforami. Backend udostępnia widoczność kursora, czyszczenie oraz opróżnianie bufora.

---

## Warstwa 4 — układ {#layer-4-layout}

Skonstruuj prostokąt za pomocą `Rect.new(x, y, width, height)`. Jego punkt początkowy jest ze znakiem.
Odczytaj jego nieujemne wymiary za pomocą `width()` i `height()`.

```text
rect.area() -> Int              rect.contains(x, y) -> Bool
rect.left() / .right() / .top() / .bottom() -> Int
rect.is_empty() -> Bool         rect.centered(width, height) -> Rect
rect.intersection(&other) -> Rect               rect.union(&other) -> Rect
rect.inner(margin: Margin) -> Rect
// `split_horizontal` tnie w JEDNEJ pozycji i zwraca PARĘ — nie jest to
// solver ograniczeń. Dzielenie według ograniczeń realizuje `TermLayout`.
rect.split_horizontal(at: Int) -> (Rect, Rect)
rect.split_vertical(at: Int) -> (Rect, Rect)

type Margin is { top: Int, right: Int, bottom: Int, left: Int };   // kolejność CSS
Margin.uniform(n) / .horizontal(n) / .vertical(n) / .symmetric(h, v)

// Typ nazywa się `LayoutConstraint`. (`Constraint` to inny typ w
// core.database.) Nie ma `Fixed` — dokładny rozmiar to `Length` — a
// `Fill` niesie WAGĘ, zamiast występować samodzielnie.
type LayoutConstraint is
    | Length(Int)               // dokładny rozmiar w komórkach
    | Min(Int) | Max(Int)
    | Percentage(Int)           // 0..=100
    | Ratio(Int, Int)           // licznik, mianownik
    | Fill(Int);                // udział w pozostałej przestrzeni, waga > 0

type Direction is Horizontal | Vertical;

// `Flex` jest TYPEM WYLICZENIOWYM — określa rozkład wolnej przestrzeni — a nie builderem.
type Flex is Start | Center | End | SpaceBetween | SpaceAround;

// `TermLayout` to obiekt dzielący Rect. `Fill` niesie WAGĘ, `margin`
// przyjmuje rekord `Margin`, a `split` przyjmuje Rect przez wartość.
TermLayout.horizontal() / TermLayout.vertical() -> TermLayout
    .constraints(cs: List<LayoutConstraint>)
    .margin(m: Margin)          // { top, right, bottom, left }
    .flex(f: Flex) / .spacing(n)
    .split(area: Rect) -> List<Rect>

// Osobny silnik flexboxa dla modelu CSS:
FlexLayout.row() / .column()
    .wrap(..) .justify(..) .align_items(..) .align_content(..) .gap(..)
    .compute(..)

type GridLayout is { ... };
type GridTrack is Fixed(Int) | Fr(Float) | MinMax(Int, Int) | Auto;

// Ścieżki (tracks) są argumentami KONSTRUKTORA, a nie builderami, a wynikiem jest
// lista wierszy zawierających Rect — nie ma typu `GridAreas`.
GridLayout.new(columns: List<GridTrack>, rows: List<GridTrack>) -> GridLayout
    .column_gap(n) / .row_gap(n) / .gap(n)
    .compute(&area: &Rect) -> List<List<Rect>>
```

---

## Warstwa 5 — widżety {#layer-5-widgets}

### Protokoły {#protocols}

```verum
// Z core/term/widget/protocol.vr. Oba przyjmują własnościowy `Rect` oraz
// BUFOR — a nie `&mut Frame` — a wariant stanowy również nazywa się
// `render`; nie ma metody `render_stateful`. Zwróć uwagę na różne odbiorniki:
// `Widget` pożycza, `StatefulWidget` konsumuje.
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

### Widżety prymitywne {#primitive-widgets}

```verum
Block.new()
```

| | |
|---|---|
| `.title("  Tytuł  ")` |  |
| `.title_alignment(Alignment.Center)` | Left \| Center \| Right |
| `.borders(Borders.ALL)` | `Borders` jest ZBIOREM BITÓW, nie typem sumarycznym: stałe to `NONE`, `TOP`, `RIGHT`, `BOTTOM`, `LEFT`, `ALL`, łączone przez `.union(…)` |
| `.border_type(BorderType.Rounded)` | None \| Plain \| Rounded \| Double \| Thick \| Custom { chars } |
| `.border_style(Style.new().fg(Color.Cyan))` |  |
| `.padding(Margin.uniform(1))` |  |
| `.style(Style.new().bg(Color.TrueColor(Rgb.new(10, 10, 30))))` |  |
| `Paragraph.new()` | nie przyjmuje argumentu tekstowego — tekst ustawia się builderem |
| `.text([Line.raw("treść"), Line.styled("cześć", st)])` | `List<Line>` |
| `.block(Block.new().borders(Borders.ALL))` |  |
| `.alignment(Alignment.Left)` |  |
| `.wrap(Wrap.WordWrap)` | NoWrap \| WordWrap \| CharWrap |
| `.scroll((0, 0))` | przesunięcie `(x, y)` |
| `.style(Style.new().fg(Color.White))` |  |
| `Line.from(spans)` | pojedynczy stylowany wiersz — konstruktorem jest `from`, a `Line.raw(text)` / `Line.styled(text, style)` budują go bezpośrednio |
| `TextSpan.raw("tekst")` | fragment w linii; forma stylowana to `TextSpan.styled("tekst", Style.new().fg(Color.Red))` |

Typem fragmentu tekstu jest `TextSpan`. Goły `Span` nie jest nim, i nie jest jedną
inną rzeczą, lecz dwiema — sprawdzone:

```
grep -rnE '^ *public type (Span|TextSpan)\b' core/ --include='*.vr'
# core/term/widget/paragraph.vr   TextSpan   <- ten, którego potrzebujesz
# core/meta/span.vr               Span = MetaSpan   (higiena makr)
# core/tracing/data.vr            Span              (span śledzenia)
```

Zatem `Span.new(…)` napisane przez analogię wiąże się z tym z pozostałych dwóch,
którego wciągną Twoje dyrektywy `mount`, bez słowa ostrzeżenia.

### Widżety interaktywne {#interactive-widgets}

Każda poniższa linia została odczytana bezpośrednio z deklarującego ją bloku
`implement`. Tam, gdzie starsza strona zawierała wiarygodnie wyglądającą formę,
obok wskazano tę prawdziwą — nieistniejący builder brzmi dokładnie tak samo
jak taki, który istnieje.

```verum
// --- lista wyboru ---------------------------------------------------
type ListState is { selected: Maybe<Int>, offset: Int };
SelectableList.new(items)                 // items: List<Line>
    .block(Block.new())
    .highlight_style(Style.new().reversed())
    .highlight_symbol(">> ")
    .render(area, f.buffer, &mut state)

// --- tabela ---------------------------------------------------------
type TableState is { selected: Maybe<Int>, offset: Int };
// Szerokości kolumn są argumentem KONSTRUKTORA, a nie builderem `.widths(…)`,
// a typy wiersza i komórki to `TableRow` / `TableCell`.
// `TableRow.new` przyjmuje TEKSTY komórek; `TableCell` służy do komórek stylowanych.
Table.new(rows, [LayoutConstraint.Length(8), LayoutConstraint.Fill(1)])
    .header(TableRow.new(["id", "name"]))
    .footer(TableRow.new(["", "2 rows"]))
    .column_spacing(1)
    .highlight_style(Style.new().bold())
    .highlight_spacing(HighlightSpacing.WhenSelected)

// --- drzewo ---------------------------------------------------------
type TreeState is {
    selected: Maybe<List<Int>>,   // ścieżka do zaznaczonego węzła
    expanded: List<List<Int>>,    // ścieżki rozwiniętych węzłów
    offset: Int,
};
Tree.new(items)                           // items: List<TreeItem<T>>
    .render(area, f.buffer, &mut state)

// --- menu -----------------------------------------------------------
// Menu jest pionowe; orientacja nie jest parametrem. Poziome karty to `Tabs`.
Menu.new([
    MenuItem.new("New").shortcut("Ctrl+N"),
    MenuItem.separator(),
    MenuItem.new("Export").submenu([MenuItem.new("JSON")]),
])
    .highlight_style(Style.new().reversed())
    .shortcut_style(Style.new().dim())
    .render(area, f.buffer, &mut state)

// --- pole tekstowe --------------------------------------------------
// Stan przechowuje `value` oraz PARĘ cursor/anchor — zaznaczenie to
// przedział między nimi, a nie pole `Maybe<(Int, Int)>`.
type TextInputState is {
    value: Text, cursor: Int, anchor: Int, scroll_offset: Int,
    undo: List<InputSnapshot>, redo: List<InputSnapshot>, history_cap: Int,
};
TextInput.new()
    .placeholder("type…")
    .mask('*')                            // pole hasła: maskuje znak
    .render(area, f.buffer, &mut state)

// --- wskaźnik postępu ----------------------------------------------
// `.label` przyjmuje `TextSpan`; wariant ze zwykłym tekstem to `.label_text`.
TermGauge.new()
    .ratio(0.72)                          // 0.0..=1.0   (lub .percent(72))
    .label_text("72%")
    .gauge_style(Style.new().fg(Color.Green))

// --- karty (tabs) ---------------------------------------------------
Tabs.new(titles)                          // titles: List<Text>
    .select(current_index)
    .divider("|")

// --- pasek przewijania ----------------------------------------------
type ScrollbarState is {
    content_length: Int, position: Int, viewport_length: Int,
};
// Orientacja wybiera KONSTRUKTOR; nie ma `Scrollbar.new`.
Scrollbar.vertical()                      // lub Scrollbar.horizontal()
    .thumb_style(Style.new().fg(Color.DarkGrey))
    .no_arrows()
    .render(area, f.buffer, &mut state)

// --- płótno (canvas) ------------------------------------------------
// Rysuje przekątną między przeciwległymi narożnikami. Oba końce są widoczne.
let node = Heap.new(LineShape.new(-2.0, 10.0, 2.0, 20.0, Color.Green));
Canvas.new().mode(CanvasMode.Block).x_bounds(-2.0, 2.0).y_bounds(10.0, 20.0)
    .paint(node as Heap<dyn Shape>)

// --- wykres iskrowy / wykres słupkowy -------------------------------
Sparkline.new(values)                     // values: List<Float>
    .max(100.0)
    .style(Style.new().fg(Color.Green))

// Wykres słupkowy przyjmuje GRUPY słupków; parametry poszczególnych słupków są na `Bar`.
BarChart.new([BarGroup.new([Bar.new(3.0).label("mon")])])
    .bar_width(3)
    .bar_gap(1)

// --- okno dialogowe -------------------------------------------------
// Treść jest argumentem konstruktora. Na przycisku nie ma `.primary()`:
// o tym, który przycisk jest podświetlony, decyduje `DialogState`, a
// dwie opcje stylu przycisku to `.style` i `.focused_style`.
Dialog.new("Delete this file?")
    .title("Confirm")
    .buttons([DialogButton.new("Cancel"), DialogButton.new("Delete")])
    .width_percent(40)
    .render(area, f.buffer, &mut state)    // state: DialogState

// --- spinner / powiadomienie ----------------------------------------
// Zestaw klatek jest argumentem konstruktora, a nazwane zestawy to
// FUNKCJE: `SpinnerFrames.dots()`, albo skrót `Spinner.dots()`.
Spinner.dots()                            // = Spinner.new(SpinnerFrames.dots())
    .label_text("working…")
    .style(Style.new().fg(Color.Yellow))

// Powiadomienie buduje się z jego POZIOMU: info / warning / error /
// success. Nie ma `Notification.new`.
Notification.warning("disk nearly full")
    .title("storage")
    .width(40)
    .render(area, f.buffer)
```

---

## Warstwa 6 — framework aplikacji {#layer-6-application-framework}

Pętla w architekturze Elm. Zaimplementuj `Model` i uruchom.

```verum
// Skopiowano z core/term/app/app.vr. Typ stowarzyszony to `Msg`, nie
// `Message`; `subscriptions` zwraca JEDNĄ `Subscription`, a nie listę; a
// wejście z terminala trafia przez `handle_event` zamiast przez
// subskrypcję. `init`, `handle_event`, `subscriptions` i `on_quit`
// wszystkie mają implementacje domyślne — musisz napisać tylko `update` i `view`.
type Model is protocol {
    type Msg;
    fn init(&self) -> Command<Self.Msg>;                   // domyślna
    fn update(&mut self, msg: Self.Msg) -> Command<Self.Msg>;
    fn view(&self, frame: &mut Frame);
    fn handle_event(&self, event: Event) -> Maybe<Self.Msg>;  // domyślna
    fn subscriptions(&self) -> Subscription<Self.Msg>;        // domyślna
    fn on_quit(&mut self);                                    // domyślna
}

type Command<Msg> is Noop | Perform(fn() -> Msg) | Async(...)
                   | Batch(...) | Sequence(...) | Tick(...) | Quit;
// WOLNE FUNKCJE, nie metody stowarzyszone — `Command.none()` nie istnieje.
none()            perform(|| msg)        task(future)
batch(cmds)       sequence(cmds)         tick(delay, || msg)
quit()

type Subscription<Msg> is None | Interval(Duration, fn() -> Msg)
                   | Every(Duration, fn(Instant) -> Msg)
                   | Once(Duration, fn() -> Msg)
                   | StreamSub(Heap<dyn AppStream<Msg>>)
                   | Batch(List<Subscription<Msg>>);
// Również wolne funkcje. Re-eksportowane z `core.term.app` pod aliasami
// tam, gdzie nazwa kolidowałaby z konstruktorem Command o tej samej
// nazwie: `none` -> `sub_none`, `batch` -> `sub_batch`,
// `from_stream` -> `sub_from_stream`.
sub_none()        interval(period, || msg)      every(period, |at| msg)
once(delay, || msg)   sub_from_stream(stream)   sub_batch(subs)

// Koperta środowiska uruchomieniowego wokół własnego Msg użytkownika. Model
// obserwuje wyłącznie `Msg`; `AppMessage<Msg>` to to, co pętla przekazuje dalej.
type AppMessage<Msg> is User(Msg) | TermEvent(Event) | Tick(Instant) | Quit;

fn run<M: Model>(initial: M) -> IoResult<()>    
```

### Przykład {#example}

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

### Interaktywne monity (poza TUI) {#interactive-prompts-non-tui}

Te synchroniczne monity odczytują zdarzenia klawiatury ze standardowego wejścia. W monicie
wyboru klawisze Strzałka w górę i Strzałka w dół (albo `k` i `j`) zawijają się po opcjach.
Spacja przełącza element przy wielokrotnym wyborze. Enter zatwierdza podświetlony
indeks albo zbiór zaznaczonych indeksów w ich oryginalnej kolejności.

Escape anuluje. Anulowany lub pusty wybór zwraca `Maybe.None` dla
`select` oraz pustą listę dla `multi_select`. Pusta lista opcji wraca
przed otwarciem terminala. W monicie potwierdzenia Enter akceptuje
domyślną odpowiedź `false`.

```verum
mount core.term.app.{confirm, select, multi_select, input, password};

confirm(message: Text)                        -> IoResult<Bool>
select(message: Text, options: &List<Text>)   -> IoResult<Maybe<Int>>
multi_select(message: Text, opts: &List<Text>) -> IoResult<List<Int>>
input(message: Text)                          -> IoResult<Text>
password(message: Text)                       -> IoResult<Text>
```

`core.shell.interactive` zawiera drugą rodzinę o tych samych nazwach i bez
opakowania `IoResult` — `confirm(prompt: &Text) -> Bool`,
`select<T: Clone>(prompt: &Text, options: &[(Text, T)]) -> T`,
`input_default`, `input_validated`, `input_required`. Zaimportuj jedną albo
drugą; kształty zwracanych wartości się różnią.

### Router i paleta poleceń — niedostarczone {#router-and-command-palette-not-shipped}

:::caution{title="Niedostarczone"}
`Router`, `Screen` oraz `CommandPalette` nie są częścią frameworka
terminalowego. Sprawdzone:

```
grep -rlE '^ *(public )?type (App|Router|Screen|CommandPalette)\b' \
    core/term/ --include='*.vr' | wc -l          # 0
```

Granica słowa `\b` jest istotna: bez niej wzorzec dopasowuje również
`public type AppMessage`, które JEST dostarczone, a polecenie zaprzeczałoby
ramce, dla której stanowi dowód.

```
```

Wyszukiwanie deklaracji jest ograniczone do `core/term/`. Inne moduły definiują
inne typy o nakładających się nazwach: `core/net/weft/router.vr` dostarcza
`Router` HTTP, a `core/cli/runtime.vr` dostarcza `App` wiersza poleceń.
Żaden z nich nie dostarcza nawigacji terminalowej ani buildera palety poleceń.

Dostarczona powierzchnia Warstwy 6 to pięć re-eksportów z
`core/term/app/mod.vr` — `grep '^public mount' core/term/app/mod.vr` —
i nic więcej:

    Model, AppMessage, run, run_async          pętla Elm powyżej
    Command  + none/perform/task/batch/sequence/tick/quit
    Subscription + none/interval/every/once/from_stream/batch
    confirm, select, input, multi_select, password
    SemanticZone, Politeness, write_semantic_zone

Aplikacja wieloekranowa jest dziś jednym typem `Model`, którego stan przechowuje
bieżący ekran, z metodą `handle_event` przełączającą się na jego podstawie.
:::

### Strefy dostępności {#accessibility-zones}

`write_semantic_zone` przyjmuje PISARZA sekwencji sterujących oraz strefę — dwa
argumenty, a nie klatkę i obszar — przy czym strefy to strefy powłoki
OSC 133. Nie ma `Heading` ani `ListItem`; najbliższą rzeczą jest
`Region { role, label }`, które deklaracja oznacza jako przyszłe
rozszerzenie.

```verum
type SemanticZone is
    | Prompt                                  // OSC 133;A
    | CommandInput                            // OSC 133;B
    | CommandOutput                           // OSC 133;C
    | CommandEnd { exit_code: Int }           // OSC 133;D
    | Region { role: Text, label: Text }      // przyszłe rozszerzenie
    | Live { politeness: Politeness };        // przyszłość: regiony na żywo

type Politeness is Off | Polite | Assertive;
```

Powierzchnia — `core/term/app/accessibility.vr` zapisuje odbiornik jako
`&mut (dyn EscapeWriter)`:

```text
write_semantic_zone(writer: &mut (dyn EscapeWriter), zone: SemanticZone)
    -> IoResult<()>

// Nazwane skróty, ten sam plik:
mark_prompt_start(writer)     mark_command_input(writer)
```

Warstwa renderowania emituje zgodne ze standardami znaczniki OSC 133, które
mogą być konsumowane przez powłoki, multipleksery terminala i czytniki ekranu.

---

## Idiomy przekrojowe {#cross-cutting-idioms}

### Renderowanie różnicowe {#differential-rendering}

`Terminal.draw(|f| ...)` buduje nową `Frame`, porównuje ją różnicowo z
poprzednią klatką i wysyła tylko zmienione komórki. Pozwala to na płynne
animacje bez migotania.

### Kompozycja stylów {#style-composition}

Style są addytywne — `Style.new().fg(Color.Red).bold()` buduje styl
przyrostowo. `Style.reset()` czyści wszystko.

### Układ responsywny {#responsive-layout}

```verum
let layout = if area.width() > 120 {
    TermLayout.horizontal().constraints(cs)
} else {
    TermLayout.vertical().constraints(cs)
};
```

---

## Zobacz też {#see-also}

- **[Pierwsze kroki → przewodnik](/pl/docs/getting-started/tour)** — szybki
  przykład TUI.
- **[async → strumienie](/pl/docs/stdlib/async)** — strumienie zdarzeń.
- **[sys → surowy terminal](/pl/docs/stdlib/sys)** — platformowy termios / kqueue.
