---
sidebar_position: 4
title: term
description: Framework TUI a 7 livelli — I/O grezzo, eventi, stile, rendering, layout, widget, applicazione.
status: partial
locale: "it"
canonicalId: "stdlib/term"
canonicalSha256: "83f294eaf5b02fe2"
slug: "/it/docs/stdlib/term"
---

# `core.term` — Framework per terminale / TUI {#core-term-terminal-tui-framework}

Un framework TUI a sette livelli. Ogni livello è autonomo; i livelli
superiori sono opzionali, così puoi scendere fino alla modalità grezza (raw mode)
quando ne hai bisogno.

```
Livello 6  Framework app           Model, run, Command, Subscription, prompt, zone OSC 133
Livello 5  Libreria widget         Block, Paragraph, List, Table, Chart, Tree, Menu, Dialog, Spinner
Livello 4  Motore di layout        Rect, LayoutConstraint, TermLayout, Flex, FlexLayout, GridLayout
Livello 3  Motore di rendering     Cell, Buffer, Frame, DiffRender, Viewport, Terminal
Livello 2  Stile e colore          Color, Rgb, Hsl, Style, Theme, Modifier, ColorProfile
Livello 1  Sistema di eventi       Event, KeyEvent, MouseEvent, InputParser, EventStream
Livello 0  I/O grezzo terminale    RawTerminal, TerminalMode, TerminalSize, EscapeWriter
```

---

## Livello 0 — terminale grezzo {#layer-0-raw-terminal}

Usa i metodi di `RawTerminal` per cambiare le modalità del terminale. I campi di
`TerminalMode` sono limitati ai moduli di backend all'interno di `core.term.raw`.
`TerminalSize` espone la griglia di celle e le dimensioni opzionali in pixel come
campi pubblici.

`Terminal.backend_mut()` prende in prestito esclusivo il backend attivo. Su Linux
e macOS restituisce un riferimento `PosixTerminal`. Su Windows restituisce un
riferimento `WindowsTerminal`. Entrambi i tipi sono disponibili da `core.term.raw`
e `core.term` sui rispettivi target.

Il costruttore Windows legge le modalità della console per standard input e
standard output. Può fallire con `StreamError` se uno dei due handle è reindirizzato.
L'output è bufferizzato. Se un flush fallisce dopo una scrittura parziale, ritentare il
flush riprende dal primo byte non confermato.

Su macOS, `core.term.raw.get_terminal_size(fd)` legge la dimensione della finestra di
quel descrittore. Una dimensione in pixel pari a zero viene restituita come `Maybe.None`.
Un descrittore che non può segnalare una dimensione della finestra restituisce un `StreamError`.

`core.term.raw.screen.query_cursor_position(fd)` invia una richiesta DSR su
`fd` e restituisce coordinate `(row, column)` in base zero. Imposta il terminale
in modalità grezza prima di chiamarla. Un report completo malformato restituisce
`InvalidData`. Un report incompleto scade dopo 100 ms.

`core.term.raw.query_background_color(fd)` invia OSC 11 sullo standard output
e legge la risposta da `fd` entro la stessa scadenza. Accetta un terminatore BEL o
ST e restituisce `Maybe<QueryRgb>`. I campi pubblici `r`, `g` e `b`
contengono componenti a otto bit. Una risposta mancante o malformata restituisce
`Maybe.None`.

```verum
public type TerminalSize is {
    public columns: Int,
    public rows: Int,
    public pixel_width: Maybe<Int>,
    public pixel_height: Maybe<Int>,
};

// Ogni forma è una coppia BLINKING/STEADY — non esiste alcun `Block`,
// `Line` o `Underline` semplice, e la terza coppia è `Bar`, non `Line`.
type CursorShape is
    | BlinkingBlock     | SteadyBlock
    | BlinkingUnderline | SteadyUnderline
    | BlinkingBar       | SteadyBar;

type RawTerminal is { ... };
type EscapeWriter is { ... };

type ClearMode is
    | All            // intero schermo            (CSI 2 J)
    | Purge          // schermo + scrollback      (CSI 3 J)
    | AfterCursor    // cursore → fine schermo    (CSI 0 J)
    | BeforeCursor   // inizio → cursore          (CSI 1 J)
    | CurrentLine    // la riga                   (CSI 2 K)
    | UntilNewLine;  // cursore → fine riga       (CSI 0 K)

type TermCapabilities is { ... };

// `RawTerminal` è un PROTOCOLLO (`core/term/raw/mod.vr:112`, estende
// Read + Write), non un tipo che costruisci. `termios.vr` e `wincon.vr`
// lo implementano; ne ottieni uno dallo strato di piattaforma.
t.enable_raw_mode() -> IoResult<()>          t.disable_raw_mode() -> IoResult<()>
t.enter_alternate_screen() -> IoResult<()>   t.leave_alternate_screen() -> IoResult<()>
t.size() -> IoResult<TerminalSize>           t.is_tty() -> Bool

// UN SOLO setter per modalità, con un Bool — non esiste una coppia enable_/disable_.
t.set_mouse_capture(enable: Bool)   -> IoResult<()>
t.set_focus_events(enable: Bool)    -> IoResult<()>
t.set_bracketed_paste(enable: Bool) -> IoResult<()>
t.set_cursor_visible(visible: Bool) -> IoResult<()>
t.set_cursor_shape(shape: CursorShape) -> IoResult<()>

// EscapeWriter estende Write e gestisce movimento del cursore e sequenze di controllo.
ew.write_sequence(sequence: Text)              -> IoResult<()>
ew.write_csi(params: List<Int>, final_byte: Byte) -> IoResult<()>
ew.write_osc(code: Int, data: Text)            -> IoResult<()>
ew.write_dcs(data: Text)                       -> IoResult<()>
ew.move_to(col: Int, row: Int)                 -> IoResult<()>
ew.clear(mode: ClearMode)                      -> IoResult<()>
ew.begin_sync()                                 ew.end_sync()
```

Lo scrittore prende possesso di una sequenza completa, della lista di parametri CSI oppure
del payload OSC e DCS. Un backend può bufferizzare questi valori dopo la chiamata.
Usa `Style` e il `Buffer` di rendering per comporre gli stili al Livello 3.

Usa il Livello 0 quando hai bisogno del controllo grezzo o quando punti ad ambienti
che i livelli superiori non supportano.

---

## Livello 1 — eventi {#layer-1-events}

```verum
type Event is
    | Key(KeyEvent)
    | Mouse(MouseEvent)
    | Resize(ResizeEvent)
    | Paste(Text)
    | FocusGained | FocusLost;

// Tre campi, non quattro — non c'è `state`.
type KeyEvent is {
    code: KeyCode,
    modifiers: Modifiers,
    kind: KeyEventKind,
};

// La variante per i tasti funzione è `Fn`, non `F`; il tasto Escape è
// `Escape`, non `Esc`; e non esiste `Media(MediaKey)`. `Space` e
// `KeypadBegin` esistono davvero e mancavano.
type KeyCode is
    | Char(Char)
    | Fn(Int)                            // F1–F35
    | Backspace | Enter | Tab | BackTab
    | Escape | Space | Delete | Insert
    | Left | Right | Up | Down
    | Home | End | PageUp | PageDown
    | CapsLock | NumLock | ScrollLock
    | PrintScreen | Pause | Menu
    | KeypadBegin                        // 5 del tastierino con numlock disattivo
    | Null;                              // Ctrl+Spazio o un byte NUL

type KeyEventKind is Press | Release | Repeat;

// `Modifiers` è un RECORD di bit con costanti MAIUSCOLE — non esiste
// alcun costrutto `bitflags` nel linguaggio.
type Modifiers is { bits: UInt8 };
// Modifiers.SHIFT / .CTRL / .ALT / .SUPER / .HYPER / .META
// m.contains(flag) -> Bool     m.is_empty() -> Bool
type MouseEvent is { kind: MouseEventKind, column: Int, row: Int, modifiers: Modifiers };
type MouseEventKind is
    | Down(MouseButton) | Up(MouseButton) | Drag(MouseButton)
    | Moved | ScrollDown | ScrollUp | ScrollLeft | ScrollRight;
type MouseButton is Left | Right | Middle;
type ResizeEvent is { columns: Int, rows: Int };   // `columns`, non `cols`

type InputParser is { ... };                      // FSM ANSI
InputParser.new() -> InputParser
parser.feed(bytes: &[Byte]) -> List<Event>

type EventStream is { ... };
EventStream.new(...)   EventStream.stdin()
stream.read()          // bloccante
stream.try_read()      // non bloccante
stream.poll(...)       stream.drain_pending()      stream.reset()

// `next()` è su quello ASINCRONO, e non esiste `poll_with_timeout`
// su nessuno dei due.
type AsyncEventStream is { ... };
AsyncEventStream.new(...)   AsyncEventStream.stdin()   astream.next()
```

---

## Livello 2 — stile e colore {#layer-2-style-colour}

```verum
// I 16 colori ANSI si chiamano base/Dark, non base/Light — `DarkRed`
// è la metà scura di `Red`, e non esiste alcuna famiglia `Light*`.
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
    | Ansi256(Int)                  // non `Indexed`, e Int non UInt8
    | TrueColor(Rgb)                // non `Rgb(Rgb)`
    | FromHsl(Hsl);                 // non `Hsl(Hsl)`

type Rgb is { public r: UInt8, public g: UInt8, public b: UInt8 };
type Hsl is { public h: Float, public s: Float, public l: Float };
type Lab is { public l: Float, public a: Float, public b: Float };

// Il parsing risiede su Rgb e restituisce Maybe, non Result — non esiste
// `Color.from_hex` né `ColorError`.
Rgb.from_hex(hex: &Text) -> Maybe<Rgb>          // "#RRGGBB" o "RRGGBB"
hex(h: Text) -> Color                            // core.term.style.color_utils
Rgb.to_hsl() -> Hsl              Hsl.to_rgb() -> Rgb
Rgb.to_lab() -> Lab              adapt_color(color: Color, profile: ColorProfile) -> Color

type ColorProfile is NoColor | Base16 | Ansi256 | TrueColor;
// Un profilo viene passato IN ingresso a `adapt_color`; nulla in core.term ne rileva
// uno automaticamente — non esiste `detect_color_profile`.
darken(color: Rgb, amount: Float) -> Rgb    lighten(color: Rgb, amount: Float) -> Rgb
lerp_color(a: Rgb, b: Rgb, t: Float) -> Rgb gradient(start: Rgb, end: Rgb, steps: Int) -> List<Rgb>

type Modifier is bitflags {
    Bold, Dim, Italic, Underline, SlowBlink, RapidBlink,
    Reversed, Hidden, CrossedOut,
};

// DUE campi modifier, non uno. `Style` è applicabile come patch: `add_modifier`
// è ciò che una patch ATTIVA e `sub_modifier` ciò che DISATTIVA, così
// `.not_italic()` è rappresentabile anziché essere un buco nell'API.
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

## Livello 3 — rendering {#layer-3-rendering}

`Buffer` memorizza le colonne del terminale. Un grafema può occupare due colonne. La prima cella ne contiene testo e stile, mentre la seconda registra la continuazione. Un merge copia entrambe le colonne insieme quando rientrano nella destinazione e nel rettangolo richiesto.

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

`render_line()` restituisce `" 界"`. Per una stringa di grafemi, `Buffer.set_string` scrive automaticamente le celle di continuazione e restituisce la colonna successiva. Usa `in_bounds(x, y)` prima di leggere coordinate fornite dall'esterno. `get` prende in prestito una cella e `get_mut` la prende in prestito esclusivo. Su una cella, `grapheme()` prende in prestito il testo, `style()` legge lo stile e `set_style` preserva il ruolo di colonna. L'uguaglianza tra celle include il colore della sottolineatura.

Un `Frame` fornisce ai widget la loro area di disegno e registra la posizione richiesta del cursore. Un `Viewport` può coprire l'intero terminale, riservare un certo numero di righe inline oppure occupare un rettangolo fisso. `Terminal.new()` apre il terminale del processo. Il suo metodo `draw` esegue il rendering di un frame ed effettua il flush della differenza tra i buffer. Il backend espone la visibilità del cursore, la pulizia e il flush.

---

## Livello 4 — layout {#layer-4-layout}

Costruisci un rettangolo con `Rect.new(x, y, width, height)`. La sua origine è con segno.
Leggi le sue dimensioni non negative con `width()` e `height()`.

```text
rect.area() -> Int              rect.contains(x, y) -> Bool
rect.left() / .right() / .top() / .bottom() -> Int
rect.is_empty() -> Bool         rect.centered(width, height) -> Rect
rect.intersection(&other) -> Rect               rect.union(&other) -> Rect
rect.inner(margin: Margin) -> Rect
// `split_horizontal` taglia in UNA posizione e restituisce la COPPIA — non è
// il risolutore a vincoli. La suddivisione per vincoli è `TermLayout`.
rect.split_horizontal(at: Int) -> (Rect, Rect)
rect.split_vertical(at: Int) -> (Rect, Rect)

type Margin is { top: Int, right: Int, bottom: Int, left: Int };   // ordine CSS
Margin.uniform(n) / .horizontal(n) / .vertical(n) / .symmetric(h, v)

// Il tipo è `LayoutConstraint`. (`Constraint` è un tipo diverso in
// core.database.) Non c'è `Fixed` — la dimensione esatta è `Length` — e
// `Fill` porta un PESO anziché stare da solo.
type LayoutConstraint is
    | Length(Int)               // dimensione esatta in celle
    | Min(Int) | Max(Int)
    | Percentage(Int)           // 0..=100
    | Ratio(Int, Int)           // numeratore, denominatore
    | Fill(Int);                // quota del resto, peso > 0

type Direction is Horizontal | Vertical;

// `Flex` è una ENUM — come viene distribuito lo spazio libero — non un builder.
type Flex is Start | Center | End | SpaceBetween | SpaceAround;

// `TermLayout` è ciò che suddivide un Rect. `Fill` porta un PESO, `margin`
// accetta un record `Margin`, e `split` accetta il Rect per valore.
TermLayout.horizontal() / TermLayout.vertical() -> TermLayout
    .constraints(cs: List<LayoutConstraint>)
    .margin(m: Margin)          // { top, right, bottom, left }
    .flex(f: Flex) / .spacing(n)
    .split(area: Rect) -> List<Rect>

// Un motore flexbox separato, per il modello CSS:
FlexLayout.row() / .column()
    .wrap(..) .justify(..) .align_items(..) .align_content(..) .gap(..)
    .compute(..)

type GridLayout is { ... };
type GridTrack is Fixed(Int) | Fr(Float) | MinMax(Int, Int) | Auto;

// Le tracce sono argomenti del COSTRUTTORE, non builder, e il risultato è una
// lista di righe di Rect — non esiste alcun tipo `GridAreas`.
GridLayout.new(columns: List<GridTrack>, rows: List<GridTrack>) -> GridLayout
    .column_gap(n) / .row_gap(n) / .gap(n)
    .compute(&area: &Rect) -> List<List<Rect>>
```

---

## Livello 5 — widget {#layer-5-widgets}

### Protocolli {#protocols}

```verum
// Da core/term/widget/protocol.vr. Entrambi accettano un `Rect` per valore e il
// BUFFER — non un `&mut Frame` — e quello con stato si chiama anch'esso
// `render`; non esiste `render_stateful`. Nota che i ricevitori differiscono:
// `Widget` prende in prestito, `StatefulWidget` consuma.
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

### Widget primitivi {#primitive-widgets}

```verum
Block.new()
```

| | |
|---|---|
| `.title("  Titolo  ")` |  |
| `.title_alignment(Alignment.Center)` | Left \| Center \| Right |
| `.borders(Borders.ALL)` | `Borders` è un BIT SET, non un tipo somma: le costanti sono `NONE`, `TOP`, `RIGHT`, `BOTTOM`, `LEFT`, `ALL`, combinabili con `.union(…)` |
| `.border_type(BorderType.Rounded)` | None \| Plain \| Rounded \| Double \| Thick \| Custom { chars } |
| `.border_style(Style.new().fg(Color.Cyan))` |  |
| `.padding(Margin.uniform(1))` |  |
| `.style(Style.new().bg(Color.TrueColor(Rgb.new(10, 10, 30))))` |  |
| `Paragraph.new()` | NON accetta alcun argomento di testo — il testo è impostato tramite builder |
| `.text([Line.raw("body"), Line.styled("hi", st)])` | `List<Line>` |
| `.block(Block.new().borders(Borders.ALL))` |  |
| `.alignment(Alignment.Left)` |  |
| `.wrap(Wrap.WordWrap)` | NoWrap \| WordWrap \| CharWrap |
| `.scroll((0, 0))` | offset `(x, y)` |
| `.style(Style.new().fg(Color.White))` |  |
| `Line.from(spans)` | una singola riga stilizzata — il costruttore è `from`, e `Line.raw(text)` / `Line.styled(text, style)` ne costruiscono una direttamente |
| `TextSpan.raw("text")` | uno span inline; la forma stilizzata è `TextSpan.styled("text", Style.new().fg(Color.Red))` |

Il tipo span è `TextSpan`. Il semplice `Span` non è quello giusto, e non è un solo altro
tipo ma due — verificato:

```
grep -rnE '^ *public type (Span|TextSpan)\b' core/ --include='*.vr'
# core/term/widget/paragraph.vr   TextSpan   <- quello che ti serve
# core/meta/span.vr               Span = MetaSpan   (igiene delle macro)
# core/tracing/data.vr            Span              (uno span di tracing)
```

Quindi `Span.new(…)` scritto per analogia si lega a uno qualunque degli altri due
che i tuoi `mount` importano, senza una parola di avviso.

### Widget interattivi {#interactive-widgets}

Ogni riga sotto è stata letta direttamente dal blocco `implement` che la dichiara.
Dove la pagina precedente riportava una forma plausibile, quella reale è
indicata accanto — un builder mai esistito si legge esattamente come uno
che esiste davvero.

```verum
// --- lista selezionabile --------------------------------------------
type ListState is { selected: Maybe<Int>, offset: Int };
SelectableList.new(items)                 // items: List<Line>
    .block(Block.new())
    .highlight_style(Style.new().reversed())
    .highlight_symbol(">> ")
    .render(area, f.buffer, &mut state)

// --- tabella --------------------------------------------------------
type TableState is { selected: Maybe<Int>, offset: Int };
// Le larghezze delle colonne sono un argomento del COSTRUTTORE, non un builder
// `.widths(…)`, e i tipi di riga/cella sono `TableRow` / `TableCell`.
// `TableRow.new` accetta i TESTI delle celle; `TableCell` è per celle stilizzate.
Table.new(rows, [LayoutConstraint.Length(8), LayoutConstraint.Fill(1)])
    .header(TableRow.new(["id", "name"]))
    .footer(TableRow.new(["", "2 rows"]))
    .column_spacing(1)
    .highlight_style(Style.new().bold())
    .highlight_spacing(HighlightSpacing.WhenSelected)

// --- albero ---------------------------------------------------------
type TreeState is {
    selected: Maybe<List<Int>>,   // percorso al nodo selezionato
    expanded: List<List<Int>>,    // percorsi dei nodi espansi
    offset: Int,
};
Tree.new(items)                           // items: List<TreeItem<T>>
    .render(area, f.buffer, &mut state)

// --- menu -----------------------------------------------------------
// Un menu è verticale; l'orientamento non è configurabile. Le schede orizzontali sono
// `Tabs`.
Menu.new([
    MenuItem.new("New").shortcut("Ctrl+N"),
    MenuItem.separator(),
    MenuItem.new("Export").submenu([MenuItem.new("JSON")]),
])
    .highlight_style(Style.new().reversed())
    .shortcut_style(Style.new().dim())
    .render(area, f.buffer, &mut state)

// --- campo di testo -------------------------------------------------
// Lo stato mantiene `value` più una COPPIA cursor/anchor — una selezione è
// l'intervallo tra i due, non un campo `Maybe<(Int, Int)>`.
type TextInputState is {
    value: Text, cursor: Int, anchor: Int, scroll_offset: Int,
    undo: List<InputSnapshot>, redo: List<InputSnapshot>, history_cap: Int,
};
TextInput.new()
    .placeholder("type…")
    .mask('*')                            // campo password: maschera il glifo
    .render(area, f.buffer, &mut state)

// --- indicatore (gauge) ---------------------------------------------
// `.label` accetta un `TextSpan`; quello per testo semplice è `.label_text`.
TermGauge.new()
    .ratio(0.72)                          // 0.0..=1.0   (oppure .percent(72))
    .label_text("72%")
    .gauge_style(Style.new().fg(Color.Green))

// --- schede (tabs) --------------------------------------------------
Tabs.new(titles)                          // titles: List<Text>
    .select(current_index)
    .divider("|")

// --- barra di scorrimento (scrollbar) -------------------------------
type ScrollbarState is {
    content_length: Int, position: Int, viewport_length: Int,
};
// L'orientamento sceglie il COSTRUTTORE; non esiste `Scrollbar.new`.
Scrollbar.vertical()                      // oppure Scrollbar.horizontal()
    .thumb_style(Style.new().fg(Color.DarkGrey))
    .no_arrows()
    .render(area, f.buffer, &mut state)

// --- canvas ---------------------------------------------------------
// Disegna una diagonale tra gli angoli opposti. Entrambi gli estremi sono visibili.
let node = Heap.new(LineShape.new(-2.0, 10.0, 2.0, 20.0, Color.Green));
Canvas.new().mode(CanvasMode.Block).x_bounds(-2.0, 2.0).y_bounds(10.0, 20.0)
    .paint(node as Heap<dyn Shape>)

// --- sparkline / grafico a barre ------------------------------------
Sparkline.new(values)                     // values: List<Float>
    .max(100.0)
    .style(Style.new().fg(Color.Green))

// Un grafico a barre accetta GRUPPI di barre; le opzioni per singola barra sono su `Bar`.
BarChart.new([BarGroup.new([Bar.new(3.0).label("mon")])])
    .bar_width(3)
    .bar_gap(1)

// --- finestra di dialogo --------------------------------------------
// Il corpo è un argomento del costruttore. Non esiste `.primary()` su un
// pulsante: quale pulsante sia evidenziato dipende da `DialogState`, e
// le due opzioni per singolo pulsante sono `.style` e `.focused_style`.
Dialog.new("Delete this file?")
    .title("Confirm")
    .buttons([DialogButton.new("Cancel"), DialogButton.new("Delete")])
    .width_percent(40)
    .render(area, f.buffer, &mut state)    // state: DialogState

// --- spinner / notifica ---------------------------------------------
// L'insieme dei frame è un argomento del costruttore, e gli insiemi con nome sono
// FUNZIONI: `SpinnerFrames.dots()`, oppure la scorciatoia `Spinner.dots()`.
Spinner.dots()                            // = Spinner.new(SpinnerFrames.dots())
    .label_text("working…")
    .style(Style.new().fg(Color.Yellow))

// Una notifica si costruisce dal suo LIVELLO: info / warning / error /
// success. Non esiste `Notification.new`.
Notification.warning("disk nearly full")
    .title("storage")
    .width(40)
    .render(area, f.buffer)
```

---

## Livello 6 — framework applicativo {#layer-6-application-framework}

Ciclo ad architettura Elm. Implementa `Model` ed esegui.

```verum
// Copiato da core/term/app/app.vr. Il tipo associato è `Msg`, non
// `Message`; `subscriptions` restituisce UNA `Subscription`, non una lista; e
// l'input da terminale arriva tramite `handle_event` anziché tramite una
// subscription. `init`, `handle_event`, `subscriptions` e `on_quit`
// hanno tutti un'implementazione predefinita — `update` e `view` sono i due da scrivere.
type Model is protocol {
    type Msg;
    fn init(&self) -> Command<Self.Msg>;                      // predefinito
    fn update(&mut self, msg: Self.Msg) -> Command<Self.Msg>;
    fn view(&self, frame: &mut Frame);
    fn handle_event(&self, event: Event) -> Maybe<Self.Msg>;  // predefinito
    fn subscriptions(&self) -> Subscription<Self.Msg>;        // predefinito
    fn on_quit(&mut self);                                    // predefinito
}

type Command<Msg> is Noop | Perform(fn() -> Msg) | Async(...)
                   | Batch(...) | Sequence(...) | Tick(...) | Quit;
// FUNZIONI LIBERE, non associate — `Command.none()` non esiste.
none()            perform(|| msg)        task(future)
batch(cmds)       sequence(cmds)         tick(delay, || msg)
quit()

type Subscription<Msg> is None | Interval(Duration, fn() -> Msg)
                   | Every(Duration, fn(Instant) -> Msg)
                   | Once(Duration, fn() -> Msg)
                   | StreamSub(Heap<dyn AppStream<Msg>>)
                   | Batch(List<Subscription<Msg>>);
// Anch'esse funzioni libere. Riesportate da `core.term.app` con alias
// dove il nome entrerebbe in collisione con lo stesso builder di Command:
// `none` -> `sub_none`, `batch` -> `sub_batch`,
// `from_stream` -> `sub_from_stream`.
sub_none()        interval(period, || msg)      every(period, |at| msg)
once(delay, || msg)   sub_from_stream(stream)   sub_batch(subs)

// L'involucro del runtime attorno al `Msg` dell'utente. Un modello osserva
// soltanto `Msg`; `AppMessage<Msg>` è ciò che circola nel ciclo.
type AppMessage<Msg> is User(Msg) | TermEvent(Event) | Tick(Instant) | Quit;

fn run<M: Model>(initial: M) -> IoResult<()>    
```

### Esempio {#example}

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

### Prompt interattivi (non TUI) {#interactive-prompts-non-tui}

Questi prompt sincroni leggono gli eventi da tastiera dallo standard input. In un prompt
a scelta, Su e Giù (o `k` e `j`) scorrono ciclicamente tra le opzioni. Spazio
attiva/disattiva un elemento in una selezione multipla. Invio accetta l'indice
evidenziato oppure l'insieme degli indici selezionati nel loro ordine originale.

Escape annulla. Una selezione annullata o vuota restituisce `Maybe.None` per
`select` e una lista vuota per `multi_select`. Una lista di opzioni vuota ritorna
prima che il terminale venga aperto. In un prompt di conferma, Invio accetta la
risposta predefinita `false`.

```verum
mount core.term.app.{confirm, select, multi_select, input, password};

confirm(message: Text)                        -> IoResult<Bool>
select(message: Text, options: &List<Text>)   -> IoResult<Maybe<Int>>
multi_select(message: Text, opts: &List<Text>) -> IoResult<List<Int>>
input(message: Text)                          -> IoResult<Text>
password(message: Text)                       -> IoResult<Text>
```

`core.shell.interactive` contiene una seconda famiglia con gli stessi nomi e
nessun wrapper `IoResult` — `confirm(prompt: &Text) -> Bool`,
`select<T: Clone>(prompt: &Text, options: &[(Text, T)]) -> T`,
`input_default`, `input_validated`, `input_required`. Importa l'una o
l'altra; i tipi di ritorno differiscono.

### Router e tavolozza dei comandi — non distribuiti {#router-and-command-palette-not-shipped}

:::caution{title="Non distribuito"}
`Router`, `Screen` e `CommandPalette` non fanno parte del framework per
terminale. Verificato:

```
grep -rlE '^ *(public )?type (App|Router|Screen|CommandPalette)\b' \
    core/term/ --include='*.vr' | wc -l          # 0
```

Il `\b` è essenziale: senza di esso il pattern corrisponde anche a
`public type AppMessage`, che È distribuito, e il comando
contraddirebbe il riquadro di cui costituisce la prova.

```
```

La ricerca delle dichiarazioni è limitata a `core/term/`. Altri moduli definiscono
tipi diversi con nomi sovrapposti: `core/net/weft/router.vr` fornisce
un `Router` HTTP e `core/cli/runtime.vr` fornisce una `App` a riga di comando.
Nessuno dei due fornisce un builder per la navigazione da terminale o per la tavolozza dei comandi.

La superficie del Livello 6 attualmente distribuita consiste nelle cinque riesportazioni di
`core/term/app/mod.vr` — `grep '^public mount' core/term/app/mod.vr` —
e null'altro:

    Model, AppMessage, run, run_async          il ciclo Elm sopra descritto
    Command  + none/perform/task/batch/sequence/tick/quit
    Subscription + none/interval/every/once/from_stream/batch
    confirm, select, input, multi_select, password
    SemanticZone, Politeness, write_semantic_zone

Oggi un'app multi-schermata è un unico `Model` il cui stato mantiene la schermata
corrente, con `handle_event` che smista su di essa.
:::

### Zone di accessibilità {#accessibility-zones}

`write_semantic_zone` accetta lo SCRITTORE di escape e una zona — due
argomenti, non un frame e un'area — e le zone sono zone shell
OSC 133. Non ci sono `Heading` né `ListItem`; la cosa più vicina è
`Region { role, label }`, che la dichiarazione contrassegna come estensione
futura.

```verum
type SemanticZone is
    | Prompt                                  // OSC 133;A
    | CommandInput                            // OSC 133;B
    | CommandOutput                           // OSC 133;C
    | CommandEnd { exit_code: Int }           // OSC 133;D
    | Region { role: Text, label: Text }      // estensione futura
    | Live { politeness: Politeness };        // futuro: regioni live

type Politeness is Off | Polite | Assertive;
```

La superficie — `core/term/app/accessibility.vr` scrive il ricevitore come
`&mut (dyn EscapeWriter)`:

```text
write_semantic_zone(writer: &mut (dyn EscapeWriter), zone: SemanticZone)
    -> IoResult<()>

// Le abbreviazioni con nome, stesso file:
mark_prompt_start(writer)     mark_command_input(writer)
```

Il livello di rendering emette marcatori OSC 133 conformi agli standard che
shell, multiplexer di terminale e screen reader possono consumare.

---

## Idiomi trasversali {#cross-cutting-idioms}

### Rendering differenziale {#differential-rendering}

`Terminal.draw(|f| ...)` costruisce un nuovo `Frame`, calcola la differenza rispetto al
frame precedente ed emette soltanto le celle modificate. Consente animazioni
fluide senza sfarfallio.

### Composizione degli stili {#style-composition}

Gli stili sono additivi — `Style.new().fg(Color.Red).bold()` costruisce lo stile
in modo incrementale. `Style.reset()` azzera tutto.

### Layout reattivo {#responsive-layout}

```verum
let layout = if area.width() > 120 {
    TermLayout.horizontal().constraints(cs)
} else {
    TermLayout.vertical().constraints(cs)
};
```

---

## Vedi anche {#see-also}

- **[Per iniziare → tour](/it/docs/getting-started/tour)** — esempio TUI
  rapido.
- **[async → flussi](/it/docs/stdlib/async)** — flussi di eventi.
- **[sys → terminale grezzo](/it/docs/stdlib/sys)** — termios / kqueue della piattaforma.
