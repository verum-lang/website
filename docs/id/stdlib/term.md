---
sidebar_position: 4
title: term
description: "Kerangka kerja TUI tujuh lapisan — I/O terminal mentah, kejadian ANSI, warna dan gaya adaptif, perenderan penyangga ganda, tata letak constraint/flex/grid, 19 widget, dan runtime arsitektur Elm."
status: partial
status_detail: "Pengujian kesesuaian interpreter lulus di seluruh core-tests/term: raw/capabilities dan app/accessibility berstatus complete, app/command berstatus stable, serta raw/{clipboard, cursor, escape, mod}, seluruh submodul style/*, seluruh submodul event/* (keys, mouse, parser, source, stream, types), seluruh submodul layout/*, seluruh submodul render/* (backend, buffer, cell, diff, frame, graphics, viewport), app/{app, prompt, subscription}, dan seluruh rangkaian widget (termasuk canvas dan widget/protocol) memiliki cakupan interpreter parsial; I/O backend TTY/OS (termios, wincon, screen) dan paritas AOT native dilacak secara terpisah."
locale: "id"
canonicalId: "stdlib/term"
canonicalSha256: "a5b1e0b0ad2939b2"
slug: "/id/docs/stdlib/term"
---

# `core.term` — Kerangka kerja Terminal / TUI {#core-term-terminal-tui-framework}

`core.term` adalah subsistem terminal dan TUI tujuh lapisan milik Verum (**Ring 5 — domain** di `core/rings.toml`). Setiap lapisan berdiri sendiri dan memaparkan protokol yang dikonsumsi oleh lapisan di atasnya, sehingga Anda dapat turun ke mode mentah Lapisan 0 untuk perkakas CLI atau membangun aplikasi interaktif lengkap di Lapisan 6.

```text
Lapisan 6  Kerangka aplikasi    Model, run, run_async, Command, Subscription, prompt, zona OSC 133
Lapisan 5  Pustaka widget       19 widget (Block, Paragraph, SelectableList, Table, TextArea, Dropdown, Split, ...)
Lapisan 4  Mesin tata letak     Rect, LayoutConstraint, TermLayout, Flex, FlexLayout, GridLayout
Lapisan 3  Mesin perenderan     Cell, Buffer, Frame, flush_diff, Viewport, Terminal
Lapisan 2  Gaya & warna         Color, Rgb, Hsl, Lab, Style, Theme, Modifier, ColorProfile
Lapisan 1  Sistem kejadian      Event, KeyEvent, MouseEvent, ResizeEvent, InputParser, EventStream
Lapisan 0  I/O terminal mentah  RawTerminal, TerminalMode, TerminalSize, EscapeWriter, TermCapabilities
```

## Memilih lapisan `core.term` {#choosing-a-term-layer}

| Tujuan | Mulai di | Tipe utama |
| --- | --- | --- |
| Aplikasi TUI interaktif lengkap dengan loop status bergaya Elm | Lapisan 6 (`core.term.app`) + Lapisan 5 (`core.term.widget`) | `Model`, `run`, `Command`, `Subscription`, `Block`, `Table`, `TextArea` |
| Perhitungan tata letak luar-layar, penyangga sel, dan pengujian diff | Lapisan 4 (`core.term.layout`) + Lapisan 3 (`core.term.render`) | `Rect`, `TermLayout`, `FlexLayout`, `GridLayout`, `Buffer`, `flush_diff` |
| Keluaran CLI bergaya, tema, dan adaptasi warna perseptual | Lapisan 2 (`core.term.style`) | `Color`, `Rgb`, `Style`, `Modifier`, `Theme`, `ColorProfile` |
| Urutan escape ANSI tingkat rendah, mode TTY mentah, atau penguraian masukan kustom | Lapisan 0 (`core.term.raw`) + Lapisan 1 (`core.term.event`) | `RawTerminal`, `EscapeWriter`, `InputParser`, `Event` |

## Mulai cepat {#quick-start}

Bagi persegi panjang tata letak, atur gaya atribut sel, dan tulis teks ke dalam `Buffer` luar-layar tanpa memerlukan TTY langsung:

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

## Lapisan 0 — Terminal mentah (`core.term.raw`) {#layer-0-raw-terminal-core-term-raw}

`RawTerminal` adalah protokol yang memperluas `Read + Write` yang diimplementasikan oleh `PosixTerminal` (Linux/macOS) dan `WindowsTerminal` (Windows). `Terminal.backend_mut()` meminjam backend aktif secara eksklusif.

- Di Windows, mengonstruksi `WindowsTerminal` mengkueri mode konsol stdin/stdout dan mengembalikan `StreamError` jika salah satu handle dialihkan; penulisan berpenyangga melanjutkan pada bita tak terakui pertama setelah flush parsial.
- Di Linux dan macOS, `core.term.raw.get_terminal_size(fd)` membaca kisi jendela (mengembalikan `Maybe.None` untuk dimensi piksel nol dan `StreamError` bila tidak didukung).
- `core.term.raw.screen.query_cursor_position(fd)` mengirimkan DSR dan mengembalikan koordinat `(row, column)` berbasis nol (memerlukan mode mentah; mengembalikan `InvalidData` pada balasan cacat bentuk atau habis waktu setelah 100 ms).
- `core.term.raw.query_background_color(fd)` mengirimkan OSC 11 dan mengembalikan `Maybe<QueryRgb>` (bidang 8-bit `r`, `g`, `b`) di bawah tenggat waktu yang sama, menerima terminator BEL atau ST.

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

| Protokol | Operasi utama |
| --- | --- |
| `RawTerminal` | `enable_raw_mode()`, `disable_raw_mode()`, `enter_alternate_screen()`, `leave_alternate_screen()`, `size() -> IoResult<TerminalSize>`, `is_tty() -> Bool`, `set_mouse_capture(Bool)`, `set_focus_events(Bool)`, `set_bracketed_paste(Bool)`, `set_cursor_visible(Bool)`, `set_cursor_shape(CursorShape)` |
| `EscapeWriter` | `write_sequence(Text)`, `write_csi(List<Int>, Byte)`, `write_osc(Int, Text)`, `write_dcs(Text)`, `move_to(Int, Int)`, `clear(ClearMode)`, `begin_sync()`, `end_sync()` |

Setiap penyetel mode pada `RawTerminal` menerima satu parameter `Bool` alih-alih pasangan enable/disable terpisah. `EscapeWriter` mengambil payload `Text`/`List<Int>` milik sendiri sehingga backend dapat menyangga urutan secara aman.

---

## Lapisan 1 — Kejadian (`core.term.event`) {#layer-1-events-core-term-event}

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

### Mengurai dan mengalirkan kejadian {#parsing-and-streaming-events}

`InputParser` adalah parser DFA ANSI/UTF-8 berstatus. Masukkan bita mentah dengan `feed(&mut self, data: &[Byte]) -> Int` (mengembalikan jumlah kejadian yang baru dikenali) dan kuras kejadian melalui `next_event(&mut self) -> Maybe<Event>`:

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

- **`EventStream`**: sumber sinkron (`EventStream.stdin()`, `read()`, `try_read()`, `poll(...)`, `drain_pending()`, `reset()`).
- **`AsyncEventStream`**: sumber asinkron (`AsyncEventStream.stdin()`, `next()`).

---

## Lapisan 2 — Gaya & warna (`core.term.style`) {#layer-2-style-color-core-term-style}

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

- Penguraian heksadesimal berada di `Rgb.from_hex(hex: &Text) -> Maybe<Rgb>` (ditambah fungsi praktis `core.term.style.color_utils.hex(h: Text) -> Color`).
- Adaptasi warna perseptual menggunakan `Rgb.to_lab()`, `Rgb.to_hsl()`, `Hsl.to_rgb()`, `adapt_color(color, profile)`, `darken`, `lighten`, `lerp_color`, dan `gradient`.

### Medan bit `Modifier` (`core.term.style.modifier`) {#modifier-bitfield-core-term-style-modifier}

`Modifier` adalah rekaman medan bit `UInt16` dengan konstanta SGR `HURUF_BESAR` dan operasi himpunan (`union`, `intersection`, `difference`, `symmetric_difference`, `contains`, `is_empty`, `insert`, `remove`):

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

### `Style` dan `Theme` {#style-and-theme}

`Style` melacak baik `add_modifier` maupun `sub_modifier` sehingga tambalan gaya dapat mengaktifkan sekaligus membersihkan atribut:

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

Gunakan `Theme.dark()`, `Theme.light()`, atau `Theme.auto_detect(bg_color: Maybe<Rgb>)`.

---

## Lapisan 3 — Perenderan (`core.term.render`) {#layer-3-rendering-core-term-render}

`Buffer` menyimpan sel terminal beserta pelacakan kelanjutan grafem selebar-ganda. Penggabungan penyangga mempertahankan baik sel utama maupun sel kelanjutan bila keduanya muat dalam persegi panjang target:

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

- `Buffer.set_string` menulis grafem multi-kolom dan sel kelanjutan secara otomatis lalu mengembalikan kolom berikutnya. Periksa `in_bounds(x, y)` sebelum mengindeks koordinat tak tepercaya.
- `Frame` memaparkan `size() -> Rect`, `width()`, `height()`, `render_widget(&mut self, widget: &(dyn Widget), area: Rect)`, `render_stateful_widget<W: StatefulWidget>(&mut self, widget: W, area: Rect, state: &mut W.State)`, `buffer_mut(&mut self) -> &mut Buffer`, dan `set_cursor(x, y)`.
- `Viewport` memilih `Fullscreen`, `Inline { height }`, atau `Fixed { area }`. `Terminal.new()` membuka terminal dan `draw` membandingkan (diff) frame baru terhadap penyangga depan yang dibungkus dalam keluaran tersinkronisasi (Mode 2026: `begin_sync()` / `end_sync()`).

---

## Lapisan 4 — Tata letak (`core.term.layout`) {#layer-4-layout-core-term-layout}

Tiga mesin tata letak yang saling melengkapi beroperasi di atas `Rect` (`Rect.new(x, y, width, height)`, `width()`, `height()`, `area()`, `inner(margin)`, `centered(w, h)`, `split_horizontal(at)`, `split_vertical(at)`):

| Mesin | Tipe & pembangun | Kasus penggunaan |
| --- | --- | --- |
| Pemecah kendala | `TermLayout.{horizontal, vertical}`, `LayoutConstraint` (`Length`, `Min`, `Max`, `Percentage`, `Ratio`, `Fill(weight)`), `Direction`, `Flex`, `Margin` | Pembagian header/body/footer klasik dan pembagian proporsional |
| Flexbox | `FlexLayout.{row, column}`, `.wrap`, `.justify`, `.align_items`, `.align_content`, `.gap`, `.compute` | Pembungkusan dan perataan CSS Flexbox Level 1 |
| Grid | `GridLayout.new(columns, rows)`, `GridTrack` (`Fixed`, `Fr`, `MinMax`, `Auto`), `.column_gap`, `.row_gap`, `.gap`, `.compute(&area)` -> `List<List<Rect>>` | Dasbor dua dimensi dan tata letak multi-panel |

Pintasan yang diekspor ulang dari `core.term`: `header_body_footer`, `sidebar_main`, `centered`, `equal_columns`, `equal_rows`.

---

## Lapisan 5 — Widget (`core.term.widget`) {#layer-5-widgets-core-term-widget}

### Protokol {#protocols}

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

Perhatikan bahwa `Widget.render` meminjam `&self` sedangkan `StatefulWidget.render` mengonsumsi `self` dan menulis ke `&mut Buffer` bersama `&mut Self.State`. Di dalam `Model.view(&self, frame: &mut Frame)`, panggil `frame.render_widget(&widget, area)` untuk widget tanpa status dan `frame.render_stateful_widget(widget, area, &mut state)` untuk widget berstatus (atau pinjam kisi sel pendukung melalui `frame.buffer_mut()` saat memanggil pembantu render kustom seperti `TermSplit.render_divider`).

### Seluruh 19 widget bawaan {#all-19-built-in-widgets}

Ke-19 struct widget beserta tipe statusnya diekspor ulang dari `core.term.widget` dan `core.term` (dengan empat alias singkat: `TextSpan as Span`, `TableRow as Row`, `TermGauge as Gauge`, `TermSplit as Split`; nama lengkap `TextSpan`, `TableRow`, `TermGauge` berada di submodul daun masing-masing, dan enum pendamping seperti `CanvasMode` berada di `core.term.widget`):

| Widget | Tipe status | Pembangun utama & catatan |
| --- | --- | --- |
| `Block` | Tanpa status | `Block.new().title(Text).title_alignment(Alignment).borders(Borders.ALL).border_type(BorderType.Rounded).border_style(Style).padding(Margin)` |
| `Paragraph` | Tanpa status | `Paragraph.new().text(List<Line>).block(Block).alignment(Alignment).wrap(Wrap.WordWrap).scroll((x, y))`; baris dibangun dengan `Line.raw(Text)` / `Line.styled(Text, Style)` / `Line.from(List<TextSpan>)` |
| `SelectableList` | `ListState` | `SelectableList.new(items).block(Block).highlight_style(Style).highlight_symbol(">> ")` |
| `Table` | `TableState` | `Table.new(rows, widths).header(TableRow).footer(TableRow).column_spacing(Int).highlight_style(Style).highlight_spacing(HighlightSpacing)` |
| `TextInput` | `TextInputState` | `TextInput.new().placeholder(Text).mask('*')` dengan seleksi kursor/jangkar dan riwayat urung/ulang |
| `TextArea` | `TextAreaState` | Editor multi-baris: `TextArea.new().block(Block).line_numbers(true).wrap(WrapMode.WordWrap).tab_width(4)` dengan `handle_key`, urung/ulang, salin/potong/tempel |
| `Dropdown<T>` | `DropdownState` | Pemilih yang dapat dicari: `Dropdown.new(items, label_fn).placeholder(Text).searchable(true).max_visible(8)` dengan `DropdownState.handle_key(&dropdown, ke)` |
| `Split` (`TermSplit`) | `SplitState` | Tata letak dua panel yang dapat diubah ukurannya: `Split.horizontal()` / `Split.vertical()`, `.min_first(n).min_second(n).show_divider(true)`, `.layout(area, &state)` -> `(first, divider, second)`, `.render_divider(area, buf, &state)` |
| `Gauge` (`TermGauge`) | Tanpa status | `TermGauge.new().ratio(0.72).label_text("72%").gauge_style(Style)` |
| `Tabs` | Tanpa status | `Tabs.new(titles).select(index).divider("\|")` |
| `Scrollbar` | `ScrollbarState` | `Scrollbar.vertical()` / `Scrollbar.horizontal()`, `.thumb_style(Style).no_arrows()` |
| `Canvas` | Tanpa status | `Canvas.new().mode(CanvasMode.Block).x_bounds(x0, x1).y_bounds(y0, y1).paint(shape)` |
| `Sparkline` | Tanpa status | `Sparkline.new(values).max(100.0).style(Style)` |
| `BarChart` | Tanpa status | `BarChart.new([BarGroup.new([Bar.new(3.0).label("mon")])]).bar_width(3).bar_gap(1)` |
| `Tree` | `TreeState` | `Tree.new(items)` di atas `List<TreeItem<T>>` dengan perluas/pilih berbasis jalur |
| `Menu` | `MenuState` | Menu vertikal dengan `MenuItem.new(label).shortcut(text)`, `MenuItem.separator()`, `.submenu(...)` |
| `Dialog` | `DialogState` | `Dialog.new(body).title(title).buttons([DialogButton.new("Cancel"), DialogButton.new("Delete")]).width_percent(40)` |
| `Spinner` | `SpinnerState` | `Spinner.dots()` (atau `Spinner.new(SpinnerFrames.dots())`), `.label_text(text).style(Style)` |
| `Notification` | Tanpa status | `Notification.info(msg)` / `.warning(msg)` / `.error(msg)` / `.success(msg)`, `.title(t).width(40)` |

:::note{title="Disambiguasi nama: TextSpan vs Span"}
Di `core.term.widget.paragraph`, tipe bentangan bergaya sebaris bernama `TextSpan` (diekspor ulang sebagai `Span` oleh `core.term.widget` dan `core.term`). Karena `core.tracing.data.Span` berbagi nama singkat `Span`, utamakan me-mount `TextSpan` dari `core.term.widget.paragraph` saat menggabungkan kode TUI dengan modul tracing.
:::

---

## Lapisan 6 — Kerangka aplikasi (`core.term.app`) {#layer-6-application-framework-core-term-app}

Lapisan 6 mengimplementasikan The Elm Architecture (TEA): `Model`, `Command<Msg>`, `Subscription<Msg>`, `run` / `run_async`, prompt interaktif, dan penanda aksesibilitas OSC 133.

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

- **Pembangun perintah** (fungsi bebas di `core.term.app`): `none()`, `perform(f)`, `task(fut)`, `batch(cmds)`, `sequence(cmds)`, `tick(delay, f)`, `quit()`.
- **Pembangun langganan** (fungsi bebas di `core.term.app`, diberi alias saat nama bertabrakan dengan `Command`): `sub_none()`, `interval(period, f)`, `every(period, f)`, `once(delay, f)`, `sub_from_stream(stream)`, `sub_batch(subs)`.
- **Titik masuk**:
  - `run<M: Model>(model: M) -> IoResult<()>` — titik masuk sinkron yang mengeksekusi loop polling kooperatif (antrean `AppPlan` di-poll dengan `noop_context()` + `EventStream` sinkron).
  - `run_async<M: Model>(model: M) -> IoResult<()>` — pembungkus `async fn` yang mendelegasikan ke loop polling sinkron yang sama (saat ini memblokir thread pemanggil tanpa menyerahkan kontrol ke eksekutor luar).

### Contoh penghitung lengkap {#complete-counter-example}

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

### Prompt interaktif (non-TUI) {#interactive-prompts-non-tui}

Prompt sinkron di `core.term.app` membaca kejadian tombol dari stdin (Up/Down atau `k`/`j` menggilir opsi; Spasi mengaktifkan/menonaktifkan pada `multi_select`; Enter menerima; Escape membatalkan ke `Maybe.None` atau daftar kosong; opsi kosong langsung kembali tanpa membuka terminal):

```verum
mount core.term.app.{confirm, select, multi_select, input, password};

// confirm(message: Text)                         -> IoResult<Bool>
// select(message: Text, options: &List<Text>)    -> IoResult<Maybe<Int>>
// multi_select(message: Text, opts: &List<Text>) -> IoResult<List<Int>>
// input(message: Text)                           -> IoResult<Text>
// password(message: Text)                        -> IoResult<Text>
```

`core.shell.interactive` mendefinisikan keluarga terpisah dengan nama yang tumpang tindih dan tanpa pembungkus `IoResult` — mount hanya satu keluarga dalam cakupan tertentu.

:::note{title="Aplikasi multi-layar"}
`core.term.app` tidak menyertakan router layar khusus atau widget palet perintah; representasikan navigasi multi-layar sebagai tipe jumlah di dalam status `Model` Anda dan alihkan berdasarkan tipe tersebut di dalam `update`, `view`, dan `handle_event`.
:::

### Zona semantik OSC 133 (`core.term.app.accessibility`) {#osc-133-semantic-zones-core-term-app-accessibility}

`core.term.app` mengekspor ulang `SemanticZone`, `Politeness`, dan `write_semantic_zone(writer: &mut (dyn EscapeWriter), zone: SemanticZone) -> IoResult<()>`. Empat penanda praktis berada di `core.term.app.accessibility`:

| Pembantu | Urutan OSC 133 | Arti |
| --- | --- | --- |
| `mark_prompt_start(writer)` | `OSC 133;A` | Awal prompt (`SemanticZone.Prompt`) |
| `mark_command_input(writer)` | `OSC 133;B` | Awal masukan perintah (`SemanticZone.CommandInput`) |
| `mark_command_output(writer)` | `OSC 133;C` | Awal keluaran perintah (`SemanticZone.CommandOutput`) |
| `mark_command_end(writer, exit_code)` | `OSC 133;D;<code>` | Penyelesaian perintah (`SemanticZone.CommandEnd { exit_code }`) |

`SemanticZone` juga mendefinisikan `Region { role: Text, label: Text }` dan `Live { politeness: Politeness }` (`Off`, `Polite`, `Assertive`).

---

## Status {#status}

| Submodul | Status | Rangkaian kesesuaian |
| --- | --- | --- |
| `core.term.raw.capabilities` | **complete** | [core-tests/term/raw/capabilities](https://github.com/verum-lang/verum/tree/main/core-tests/term/raw/capabilities) |
| `core.term.app.accessibility` | **complete** | [core-tests/term/app/accessibility](https://github.com/verum-lang/verum/tree/main/core-tests/term/app/accessibility) |
| `core.term.app.command` | **stable** | [core-tests/term/app/command](https://github.com/verum-lang/verum/tree/main/core-tests/term/app/command) |
| `core.term.raw.{clipboard, cursor, escape, mod}` | **partial** | [core-tests/term/raw](https://github.com/verum-lang/verum/tree/main/core-tests/term/raw) — papan klip OSC 52, seluruh 12 pemancar urutan kursor ANSI, konstanta escape, dan tipe terminal mentah |
| `core.term.event` (`keys`, `mouse`, `parser`, `source`, `stream`, `types`) | **partial** | [core-tests/term/event](https://github.com/verum-lang/verum/tree/main/core-tests/term/event) |
| `core.term.style` (`color`, `color_utils`, `convert`, `hyperlink`, `modifier`, `profile`, `style`, `text_builder`, `theme`) | **partial** | [core-tests/term/style](https://github.com/verum-lang/verum/tree/main/core-tests/term/style) |
| `core.term.layout` (`constraint`, `rect`, `flex`, `grid`, `responsive`, `shortcuts`) | **partial** | [core-tests/term/layout](https://github.com/verum-lang/verum/tree/main/core-tests/term/layout) |
| `core.term.render` (`backend`, `buffer`, `cell`, `diff`, `frame`, `graphics`, `viewport`) | **partial** | [core-tests/term/render](https://github.com/verum-lang/verum/tree/main/core-tests/term/render) |
| `core.term.app.{app, prompt, subscription}` | **partial** | [core-tests/term/app](https://github.com/verum-lang/verum/tree/main/core-tests/term/app) — protokol `Model` Elm, `AppMessage`, prompt, dan langganan |
| `core.term.widget` (seluruh widget beserta `protocol`: `barchart`, `block`, `canvas`, `dialog`, `dropdown`, `gauge`, `input`, `list`, `menu`, `notification`, `paragraph`, `protocol`, `scrollbar`, `sparkline`, `spinner`, `split`, `table`, `tabs`, `textarea`, `tree`) | **partial** | [core-tests/term/widget](https://github.com/verum-lang/verum/tree/main/core-tests/term/widget) |
| `core.term.raw.{screen, termios, wincon}` | **unverified** | Adapter I/O TTY/WinCon platform — memerlukan perlengkapan terminal interaktif |

## Lihat juga {#see-also}

- [Ringkasan & Peta Bacaan TUI](/id/docs/stdlib/term/overview) — panduan multi-halaman lengkap, konsep, resep, dan referensi API.
- [Referensi API — Kerangka Aplikasi](/id/docs/stdlib/term/reference/api-app)
- [Referensi API — Widget](/id/docs/stdlib/term/reference/api-widgets)
- [Perbandingan dengan kerangka kerja TUI lainnya](/id/docs/stdlib/term/comparisons)
- [`core.async`](/id/docs/stdlib/async) — aliran asinkron dan pewaktu yang menopang `Command` dan `Subscription`.
- [`core.sys`](/id/docs/stdlib/sys) — antarmuka termios / WinCon platform di bawah Lapisan 0.
