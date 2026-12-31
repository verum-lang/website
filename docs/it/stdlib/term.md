---
sidebar_position: 4
title: term
description: "Framework TUI a sette livelli — I/O grezzo del terminale, eventi ANSI, colori e stili adattivi, rendering a doppio buffer, layout a vincoli/flex/griglia, 19 widget e runtime in stile Elm."
status: partial
status_detail: "I test di conformità dell'interprete passano su core-tests/term: raw/capabilities e app/accessibility sono complete, app/command è stable, mentre raw/{clipboard, cursor, escape, mod}, tutti i sottomoduli style/*, tutti i sottomoduli event/* (keys, mouse, parser, source, stream, types), tutti i sottomoduli layout/*, tutti i sottomoduli render/* (backend, buffer, cell, diff, frame, graphics, viewport), app/{app, prompt, subscription} e tutte le suite di widget (inclusi canvas e widget/protocol) dispongono di copertura parziale nell'interprete; l'I/O dei backend TTY/OS (termios, wincon, screen) e la parità AOT nativa sono tracciati separatamente."
locale: "it"
canonicalId: "stdlib/term"
canonicalSha256: "a5b1e0b0ad2939b2"
slug: "/it/docs/stdlib/term"
---

# `core.term` — Framework per terminale / TUI {#core-term-terminal-tui-framework}

`core.term` è il sottosistema terminale e TUI a sette livelli di Verum (**Ring 5 — domain** in `core/rings.toml`). Ogni livello è autonomo ed espone protocolli consumati dal livello superiore, così puoi scendere al Livello 0 in modalità grezza (raw mode) per uno strumento CLI oppure costruire un'applicazione interattiva completa sul Livello 6.

```text
Livello 6  Framework app           Model, run, run_async, Command, Subscription, prompt, zone OSC 133
Livello 5  Libreria widget         19 widget (Block, Paragraph, SelectableList, Table, TextArea, Dropdown, Split, ...)
Livello 4  Motore di layout        Rect, LayoutConstraint, TermLayout, Flex, FlexLayout, GridLayout
Livello 3  Motore di rendering     Cell, Buffer, Frame, flush_diff, Viewport, Terminal
Livello 2  Stile e colore          Color, Rgb, Hsl, Lab, Style, Theme, Modifier, ColorProfile
Livello 1  Sistema di eventi       Event, KeyEvent, MouseEvent, ResizeEvent, InputParser, EventStream
Livello 0  I/O grezzo terminale    RawTerminal, TerminalMode, TerminalSize, EscapeWriter, TermCapabilities
```

## Scegliere un livello di `core.term` {#choosing-a-term-layer}

| Obiettivo | Inizia da | Tipi principali |
| --- | --- | --- |
| Applicazione TUI interattiva completa con ciclo di stato in stile Elm | Livello 6 (`core.term.app`) + Livello 5 (`core.term.widget`) | `Model`, `run`, `Command`, `Subscription`, `Block`, `Table`, `TextArea` |
| Calcolo del layout fuori schermo, buffer di celle e test di diffing | Livello 4 (`core.term.layout`) + Livello 3 (`core.term.render`) | `Rect`, `TermLayout`, `FlexLayout`, `GridLayout`, `Buffer`, `flush_diff` |
| Output CLI con stile, temi e adattamento percettivo dei colori | Livello 2 (`core.term.style`) | `Color`, `Rgb`, `Style`, `Modifier`, `Theme`, `ColorProfile` |
| Sequenze di escape ANSI a basso livello, modalità TTY grezza o parsing personalizzato dell'input | Livello 0 (`core.term.raw`) + Livello 1 (`core.term.event`) | `RawTerminal`, `EscapeWriter`, `InputParser`, `Event` |

## Avvio rapido {#quick-start}

Suddividi un rettangolo di layout, applica uno stile a un attributo di cella e scrivi del testo in un `Buffer` fuori schermo senza richiedere un TTY attivo:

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

## Livello 0 — Terminale grezzo (`core.term.raw`) {#layer-0-raw-terminal-core-term-raw}

`RawTerminal` è un protocollo che estende `Read + Write`, implementato da `PosixTerminal` (Linux/macOS) e `WindowsTerminal` (Windows). `Terminal.backend_mut()` prende in prestito esclusivo il backend attivo.

- Su Windows, la costruzione di `WindowsTerminal` interroga le modalità della console stdin/stdout e restituisce `StreamError` se uno degli handle è reindirizzato; le scritture bufferizzate riprendono dal primo byte non confermato dopo un flush parziale.
- Su Linux e macOS, `core.term.raw.get_terminal_size(fd)` legge la griglia della finestra (restituendo `Maybe.None` per dimensioni in pixel nulle e `StreamError` quando non supportato).
- `core.term.raw.screen.query_cursor_position(fd)` invia DSR e restituisce le coordinate `(row, column)` a base zero (richiede la modalità grezza; restituisce `InvalidData` su risposte malformate o scade dopo 100 ms).
- `core.term.raw.query_background_color(fd)` invia OSC 11 e restituisce `Maybe<QueryRgb>` (campi `r`, `g`, `b` a 8 bit) entro la stessa scadenza, accettando terminatori BEL o ST.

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
    | All            // intero schermo            (CSI 2 J)
    | Purge          // schermo + scrollback      (CSI 3 J)
    | AfterCursor    // dal cursore alla fine     (CSI 0 J)
    | BeforeCursor   // dall'inizio al cursore    (CSI 1 J)
    | CurrentLine    // riga corrente             (CSI 2 K)
    | UntilNewLine;  // dal cursore a fine riga   (CSI 0 K)
```

| Protocollo | Operazioni principali |
| --- | --- |
| `RawTerminal` | `enable_raw_mode()`, `disable_raw_mode()`, `enter_alternate_screen()`, `leave_alternate_screen()`, `size() -> IoResult<TerminalSize>`, `is_tty() -> Bool`, `set_mouse_capture(Bool)`, `set_focus_events(Bool)`, `set_bracketed_paste(Bool)`, `set_cursor_visible(Bool)`, `set_cursor_shape(CursorShape)` |
| `EscapeWriter` | `write_sequence(Text)`, `write_csi(List<Int>, Byte)`, `write_osc(Int, Text)`, `write_dcs(Text)`, `move_to(Int, Int)`, `clear(ClearMode)`, `begin_sync()`, `end_sync()` |

Ciascun setter di modalità su `RawTerminal` accetta un singolo parametro `Bool` anziché coppie separate abilita/disabilita. `EscapeWriter` accetta payload posseduti `Text`/`List<Int>` in modo che i backend possano bufferizzare le sequenze in sicurezza.

---

## Livello 1 — Eventi (`core.term.event`) {#layer-1-events-core-term-event}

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
// Costanti: Modifiers.NONE, .SHIFT, .CTRL, .ALT, .SUPER, .HYPER, .META
// Metodi:   m.contains(flag) -> Bool, m.is_empty() -> Bool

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
// Metodi: r.columns() -> Int, r.rows() -> Int
```

### Parsing e streaming degli eventi {#parsing-and-streaming-events}

`InputParser` è un parser DFA ANSI/UTF-8 con stato. Alimenta i byte grezzi con `feed(&mut self, data: &[Byte]) -> Int` (che restituisce il numero di nuovi eventi riconosciuti) e svuota gli eventi tramite `next_event(&mut self) -> Maybe<Event>`:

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

- **`EventStream`**: sorgente sincrona (`EventStream.stdin()`, `read()`, `try_read()`, `poll(...)`, `drain_pending()`, `reset()`).
- **`AsyncEventStream`**: sorgente asincrona (`AsyncEventStream.stdin()`, `next()`).

---

## Livello 2 — Stile e colore (`core.term.style`) {#layer-2-style-color-core-term-style}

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

- Il parsing esadecimale risiede su `Rgb.from_hex(hex: &Text) -> Maybe<Rgb>` (oltre all'helper `core.term.style.color_utils.hex(h: Text) -> Color`).
- L'adattamento percettivo del colore usa `Rgb.to_lab()`, `Rgb.to_hsl()`, `Hsl.to_rgb()`, `adapt_color(color, profile)`, `darken`, `lighten`, `lerp_color` e `gradient`.

### Campo di bit `Modifier` (`core.term.style.modifier`) {#modifier-bitfield-core-term-style-modifier}

`Modifier` è un record bitfield `UInt16` con costanti SGR in `MAIUSCOLO` e operazioni insiemistiche (`union`, `intersection`, `difference`, `symmetric_difference`, `contains`, `is_empty`, `insert`, `remove`):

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

### `Style` e `Theme` {#style-and-theme}

`Style` traccia sia `add_modifier` sia `sub_modifier`, in modo che le patch di stile possano sia abilitare sia rimuovere attributi:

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

Usa `Theme.dark()`, `Theme.light()` oppure `Theme.auto_detect(bg_color: Maybe<Rgb>)`.

---

## Livello 3 — Rendering (`core.term.render`) {#layer-3-rendering-core-term-render}

`Buffer` memorizza celle del terminale con tracciamento della continuazione dei grafemi a doppia larghezza. La fusione dei buffer preserva sia le celle iniziali sia quelle di continuazione quando rientrano nel rettangolo di destinazione:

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

- `Buffer.set_string` scrive automaticamente grafemi multi-colonna e celle di continuazione e restituisce la colonna successiva. Verifica `in_bounds(x, y)` prima di indicizzare coordinate non fidate.
- `Frame` espone `size() -> Rect`, `width()`, `height()`, `render_widget(&mut self, widget: &(dyn Widget), area: Rect)`, `render_stateful_widget<W: StatefulWidget>(&mut self, widget: W, area: Rect, state: &mut W.State)`, `buffer_mut(&mut self) -> &mut Buffer` e `set_cursor(x, y)`.
- `Viewport` seleziona `Fullscreen`, `Inline { height }` o `Fixed { area }`. `Terminal.new()` apre il terminale e `draw` calcola le differenze del nuovo frame rispetto al front buffer racchiuso in un output sincronizzato (Mode 2026: `begin_sync()` / `end_sync()`).

---

## Livello 4 — Layout (`core.term.layout`) {#layer-4-layout-core-term-layout}

Tre motori di layout complementari operano su `Rect` (`Rect.new(x, y, width, height)`, `width()`, `height()`, `area()`, `inner(margin)`, `centered(w, h)`, `split_horizontal(at)`, `split_vertical(at)`):

| Motore | Tipi e builder | Caso d'uso |
| --- | --- | --- |
| Risolutore a vincoli | `TermLayout.{horizontal, vertical}`, `LayoutConstraint` (`Length`, `Min`, `Max`, `Percentage`, `Ratio`, `Fill(weight)`), `Direction`, `Flex`, `Margin` | Classiche suddivisioni header/body/footer e proporzionali |
| Flexbox | `FlexLayout.{row, column}`, `.wrap`, `.justify`, `.align_items`, `.align_content`, `.gap`, `.compute` | Ritorno a capo e allineamento CSS Flexbox Level 1 |
| Griglia | `GridLayout.new(columns, rows)`, `GridTrack` (`Fixed`, `Fr`, `MinMax`, `Auto`), `.column_gap`, `.row_gap`, `.gap`, `.compute(&area)` -> `List<List<Rect>>` | Dashboard bidimensionali e layout multipannello |

Scorciatoie riesportate da `core.term`: `header_body_footer`, `sidebar_main`, `centered`, `equal_columns`, `equal_rows`.

---

## Livello 5 — Widget (`core.term.widget`) {#layer-5-widgets-core-term-widget}

### Protocolli {#protocols}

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

Si noti che `Widget.render` prende in prestito `&self`, mentre `StatefulWidget.render` consuma `self` e scrive in `&mut Buffer` insieme a `&mut Self.State`. All'interno di `Model.view(&self, frame: &mut Frame)`, chiamare `frame.render_widget(&widget, area)` per i widget senza stato e `frame.render_stateful_widget(widget, area, &mut state)` per i widget con stato (oppure prendere in prestito la griglia di celle sottostante tramite `frame.buffer_mut()` quando si chiamano helper di rendering personalizzati come `TermSplit.render_divider`).

### Tutti i 19 widget integrati {#all-19-built-in-widgets}

I 19 struct widget e i rispettivi tipi di stato sono riesportati sia da `core.term.widget` sia da `core.term` (con quattro alias brevi: `TextSpan as Span`, `TableRow as Row`, `TermGauge as Gauge`, `TermSplit as Split`; i nomi completi `TextSpan`, `TableRow`, `TermGauge` risiedono nei rispettivi sottomoduli foglia, e gli enum di supporto come `CanvasMode` risiedono in `core.term.widget`):

| Widget | Tipo di stato | Builder principali e note |
| --- | --- | --- |
| `Block` | Senza stato | `Block.new().title(Text).title_alignment(Alignment).borders(Borders.ALL).border_type(BorderType.Rounded).border_style(Style).padding(Margin)` |
| `Paragraph` | Senza stato | `Paragraph.new().text(List<Line>).block(Block).alignment(Alignment).wrap(Wrap.WordWrap).scroll((x, y))`; righe costruite con `Line.raw(Text)` / `Line.styled(Text, Style)` / `Line.from(List<TextSpan>)` |
| `SelectableList` | `ListState` | `SelectableList.new(items).block(Block).highlight_style(Style).highlight_symbol(">> ")` |
| `Table` | `TableState` | `Table.new(rows, widths).header(TableRow).footer(TableRow).column_spacing(Int).highlight_style(Style).highlight_spacing(HighlightSpacing)` |
| `TextInput` | `TextInputState` | `TextInput.new().placeholder(Text).mask('*')` con selezione cursore/ancora e cronologia annulla/ripeti |
| `TextArea` | `TextAreaState` | Editor multiriga: `TextArea.new().block(Block).line_numbers(true).wrap(WrapMode.WordWrap).tab_width(4)` con `handle_key`, annulla/ripeti, copia/taglia/incolla |
| `Dropdown<T>` | `DropdownState` | Selettore con ricerca: `Dropdown.new(items, label_fn).placeholder(Text).searchable(true).max_visible(8)` con `DropdownState.handle_key(&dropdown, ke)` |
| `Split` (`TermSplit`) | `SplitState` | Layout ridimensionabile a due pannelli: `Split.horizontal()` / `Split.vertical()`, `.min_first(n).min_second(n).show_divider(true)`, `.layout(area, &state)` -> `(first, divider, second)`, `.render_divider(area, buf, &state)` |
| `Gauge` (`TermGauge`) | Senza stato | `TermGauge.new().ratio(0.72).label_text("72%").gauge_style(Style)` |
| `Tabs` | Senza stato | `Tabs.new(titles).select(index).divider("\|")` |
| `Scrollbar` | `ScrollbarState` | `Scrollbar.vertical()` / `Scrollbar.horizontal()`, `.thumb_style(Style).no_arrows()` |
| `Canvas` | Senza stato | `Canvas.new().mode(CanvasMode.Block).x_bounds(x0, x1).y_bounds(y0, y1).paint(shape)` |
| `Sparkline` | Senza stato | `Sparkline.new(values).max(100.0).style(Style)` |
| `BarChart` | Senza stato | `BarChart.new([BarGroup.new([Bar.new(3.0).label("mon")])]).bar_width(3).bar_gap(1)` |
| `Tree` | `TreeState` | `Tree.new(items)` su `List<TreeItem<T>>` con espansione/selezione basata su percorso |
| `Menu` | `MenuState` | Menu verticale con `MenuItem.new(label).shortcut(text)`, `MenuItem.separator()`, `.submenu(...)` |
| `Dialog` | `DialogState` | `Dialog.new(body).title(title).buttons([DialogButton.new("Cancel"), DialogButton.new("Delete")]).width_percent(40)` |
| `Spinner` | `SpinnerState` | `Spinner.dots()` (o `Spinner.new(SpinnerFrames.dots())`), `.label_text(text).style(Style)` |
| `Notification` | Senza stato | `Notification.info(msg)` / `.warning(msg)` / `.error(msg)` / `.success(msg)`, `.title(t).width(40)` |

:::note{title="Disambiguazione dei nomi: TextSpan vs Span"}
In `core.term.widget.paragraph`, il tipo per frammenti di testo inline con stile si chiama `TextSpan` (riesportato come `Span` da `core.term.widget` e `core.term`). Poiché `core.tracing.data.Span` condivide il nome breve `Span`, è preferibile importare `TextSpan` da `core.term.widget.paragraph` quando si combina codice TUI con i moduli di tracing.
:::

---

## Livello 6 — Framework applicativo (`core.term.app`) {#layer-6-application-framework-core-term-app}

Il Livello 6 implementa The Elm Architecture (TEA): `Model`, `Command<Msg>`, `Subscription<Msg>`, `run` / `run_async`, prompt interattivi e marcatori di accessibilità OSC 133.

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

- **Builder di `Command`** (funzioni libere in `core.term.app`): `none()`, `perform(f)`, `task(fut)`, `batch(cmds)`, `sequence(cmds)`, `tick(delay, f)`, `quit()`.
- **Builder di `Subscription`** (funzioni libere in `core.term.app`, con alias dove i nomi collidono con `Command`): `sub_none()`, `interval(period, f)`, `every(period, f)`, `once(delay, f)`, `sub_from_stream(stream)`, `sub_batch(subs)`.
- **Punti di ingresso:**
  - `run<M: Model>(model: M) -> IoResult<()>` — punto di ingresso sincrono che esegue il ciclo di polling cooperativo (coda `AppPlan` interrogata con `noop_context()` + `EventStream` sincrono).
  - `run_async<M: Model>(model: M) -> IoResult<()>` — wrapper `async fn` che delega allo stesso ciclo di polling sincrono (attualmente blocca il thread chiamante senza cedere il controllo a un executor esterno).

### Esempio completo di contatore {#complete-counter-example}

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
    // Ingresso sincrono; dentro una main asincrona usare `run_async(Counter { count: 0 }).await`.
    run(Counter { count: 0 })
}
```

### Prompt interattivi (non-TUI) {#interactive-prompts-non-tui}

I prompt sincroni in `core.term.app` leggono eventi da tastiera da stdin (Su/Giù o `k`/`j` scorrono le opzioni ciclicamente; Spazio commuta in `multi_select`; Invio accetta; Esc annulla restituendo `Maybe.None` o lista vuota; opzioni vuote ritornano immediatamente senza aprire il terminale):

```verum
mount core.term.app.{confirm, select, multi_select, input, password};

// confirm(message: Text)                         -> IoResult<Bool>
// select(message: Text, options: &List<Text>)    -> IoResult<Maybe<Int>>
// multi_select(message: Text, opts: &List<Text>) -> IoResult<List<Int>>
// input(message: Text)                           -> IoResult<Text>
// password(message: Text)                        -> IoResult<Text>
```

`core.shell.interactive` definisce una famiglia separata con nomi sovrapposti e senza wrapper `IoResult` — importare una sola famiglia in un dato scope.

:::note{title="Applicazioni multischermata"}
`core.term.app` non include un router di schermate dedicato né un widget command palette; rappresentare la navigazione multischermata come tipo somma nello stato del proprio `Model` e selezionare la vista in `update`, `view` e `handle_event`.
:::

### Zone semantiche OSC 133 (`core.term.app.accessibility`) {#osc-133-semantic-zones-core-term-app-accessibility}

`core.term.app` riesporta `SemanticZone`, `Politeness` e `write_semantic_zone(writer: &mut (dyn EscapeWriter), zone: SemanticZone) -> IoResult<()>`. Quattro marcatori di comodità risiedono in `core.term.app.accessibility`:

| Helper | Sequenza OSC 133 | Significato |
| --- | --- | --- |
| `mark_prompt_start(writer)` | `OSC 133;A` | Inizio del prompt (`SemanticZone.Prompt`) |
| `mark_command_input(writer)` | `OSC 133;B` | Inizio dell'input del comando (`SemanticZone.CommandInput`) |
| `mark_command_output(writer)` | `OSC 133;C` | Inizio dell'output del comando (`SemanticZone.CommandOutput`) |
| `mark_command_end(writer, exit_code)` | `OSC 133;D;<code>` | Completamento del comando (`SemanticZone.CommandEnd { exit_code }`) |

`SemanticZone` definisce inoltre `Region { role: Text, label: Text }` e `Live { politeness: Politeness }` (`Off`, `Polite`, `Assertive`).

---

## Stato {#status}

| Sottomodulo | Stato | Suite di conformità |
| --- | --- | --- |
| `core.term.raw.capabilities` | **complete** | [core-tests/term/raw/capabilities](https://github.com/verum-lang/verum/tree/main/core-tests/term/raw/capabilities) |
| `core.term.app.accessibility` | **complete** | [core-tests/term/app/accessibility](https://github.com/verum-lang/verum/tree/main/core-tests/term/app/accessibility) |
| `core.term.app.command` | **stable** | [core-tests/term/app/command](https://github.com/verum-lang/verum/tree/main/core-tests/term/app/command) |
| `core.term.raw.{clipboard, cursor, escape, mod}` | **partial** | [core-tests/term/raw](https://github.com/verum-lang/verum/tree/main/core-tests/term/raw) — appunti OSC 52, tutti i 12 emettitori di sequenze cursore ANSI, costanti di escape e tipi grezzi del terminale |
| `core.term.event` (`keys`, `mouse`, `parser`, `source`, `stream`, `types`) | **partial** | [core-tests/term/event](https://github.com/verum-lang/verum/tree/main/core-tests/term/event) |
| `core.term.style` (`color`, `color_utils`, `convert`, `hyperlink`, `modifier`, `profile`, `style`, `text_builder`, `theme`) | **partial** | [core-tests/term/style](https://github.com/verum-lang/verum/tree/main/core-tests/term/style) |
| `core.term.layout` (`constraint`, `rect`, `flex`, `grid`, `responsive`, `shortcuts`) | **partial** | [core-tests/term/layout](https://github.com/verum-lang/verum/tree/main/core-tests/term/layout) |
| `core.term.render` (`backend`, `buffer`, `cell`, `diff`, `frame`, `graphics`, `viewport`) | **partial** | [core-tests/term/render](https://github.com/verum-lang/verum/tree/main/core-tests/term/render) |
| `core.term.app.{app, prompt, subscription}` | **partial** | [core-tests/term/app](https://github.com/verum-lang/verum/tree/main/core-tests/term/app) — protocollo Elm `Model`, `AppMessage`, prompt e sottoscrizioni |
| `core.term.widget` (tutti i widget più `protocol`: `barchart`, `block`, `canvas`, `dialog`, `dropdown`, `gauge`, `input`, `list`, `menu`, `notification`, `paragraph`, `protocol`, `scrollbar`, `sparkline`, `spinner`, `split`, `table`, `tabs`, `textarea`, `tree`) | **partial** | [core-tests/term/widget](https://github.com/verum-lang/verum/tree/main/core-tests/term/widget) |
| `core.term.raw.{screen, termios, wincon}` | **unverified** | Adattatori I/O TTY/WinCon di piattaforma — richiedono fixture di terminale interattivo |

## Vedere anche {#see-also}

- [Panoramica TUI e mappa di lettura](/it/docs/stdlib/term/overview) — guida completa multipagina, concetti, ricette e riferimenti API.
- [Riferimento API — Framework applicativo](/it/docs/stdlib/term/reference/api-app)
- [Riferimento API — Widget](/it/docs/stdlib/term/reference/api-widgets)
- [Confronto con altri framework TUI](/it/docs/stdlib/term/comparisons)
- [`core.async`](/it/docs/stdlib/async) — stream asincroni e timer alla base di `Command` e `Subscription`.
- [`core.sys`](/it/docs/stdlib/sys) — interfacce termios / WinCon di piattaforma sotto il Livello 0.
