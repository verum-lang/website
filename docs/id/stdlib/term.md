---
sidebar_position: 4
title: term
description: Kerangka kerja TUI 7-lapisan — I/O mentah, kejadian, gaya, render, tata letak, widget, aplikasi.
status: partial
locale: "id"
canonicalId: "stdlib/term"
canonicalSha256: "83f294eaf5b02fe2"
slug: "/id/docs/stdlib/term"
---

# `core.term` — Kerangka kerja Terminal / TUI {#core-term-terminal-tui-framework}

Kerangka kerja TUI tujuh lapisan. Setiap lapisan berdiri sendiri; lapisan yang lebih
tinggi bersifat opsional, sehingga Anda dapat turun ke mode mentah saat
membutuhkannya.

```
Lapisan 6  Kerangka aplikasi      Model, run, Command, Subscription, prompt, zona OSC 133
Lapisan 5  Pustaka widget         Block, Paragraph, List, Table, Chart, Tree, Menu, Dialog, Spinner
Lapisan 4  Mesin tata letak       Rect, LayoutConstraint, TermLayout, Flex, FlexLayout, GridLayout
Lapisan 3  Mesin perenderan       Cell, Buffer, Frame, DiffRender, Viewport, Terminal
Lapisan 2  Gaya & warna           Color, Rgb, Hsl, Style, Theme, Modifier, ColorProfile
Lapisan 1  Sistem kejadian        Event, KeyEvent, MouseEvent, InputParser, EventStream
Lapisan 0  I/O terminal mentah    RawTerminal, TerminalMode, TerminalSize, EscapeWriter
```

---

## Lapisan 0 — terminal mentah {#layer-0-raw-terminal}

Gunakan metode `RawTerminal` untuk mengubah mode terminal. Bidang dari
`TerminalMode` dibatasi hanya pada modul backend di dalam `core.term.raw`.
`TerminalSize` mengekspos grid sel dan dimensi piksel opsional sebagai
bidang publik.

`Terminal.backend_mut()` meminjam backend aktif secara eksklusif. Di Linux
dan macOS metode ini mengembalikan referensi `PosixTerminal`. Di Windows ia mengembalikan
referensi `WindowsTerminal`. Kedua tipe tersebut tersedia dari `core.term.raw`
dan `core.term` pada target masing-masing.

Konstruktor Windows membaca mode konsol untuk masukan dan keluaran standar.
Konstruktor ini dapat gagal dengan `StreamError` jika salah satu pegangan dialihkan.
Keluaran disangga (buffered). Jika flush gagal setelah penulisan parsial, mengulang
flush akan melanjutkan dari byte pertama yang belum diakui.

Di macOS, `core.term.raw.get_terminal_size(fd)` membaca ukuran jendela dari
deskriptor tersebut. Dimensi piksel bernilai nol dikembalikan sebagai `Maybe.None`.
Deskriptor yang tidak dapat melaporkan ukuran jendela mengembalikan `StreamError`.

`core.term.raw.screen.query_cursor_position(fd)` mengirim permintaan DSR pada
`fd` dan mengembalikan koordinat `(row, column)` berbasis nol. Masukkan terminal
ke mode mentah sebelum memanggilnya. Laporan lengkap yang salah format mengembalikan
`InvalidData`. Laporan yang tidak lengkap mengalami batas waktu (timeout) setelah 100 ms.

`core.term.raw.query_background_color(fd)` mengirim OSC 11 pada keluaran standar
dan membaca balasannya dari `fd` di bawah tenggat waktu yang sama. Metode ini menerima terminator
BEL atau ST dan mengembalikan `Maybe<QueryRgb>`. Bidang publik `r`, `g`, dan `b`
berisi komponen delapan-bit. Balasan yang hilang atau salah format mengembalikan
`Maybe.None`.

```verum
public type TerminalSize is {
    public columns: Int,
    public rows: Int,
    public pixel_width: Maybe<Int>,
    public pixel_height: Maybe<Int>,
};

// Setiap bentuk berupa pasangan BLINKING/STEADY — tidak ada `Block`,
// `Line`, atau `Underline` polos, dan pasangan ketiganya adalah `Bar`, bukan `Line`.
type CursorShape is
    | BlinkingBlock     | SteadyBlock
    | BlinkingUnderline | SteadyUnderline
    | BlinkingBar       | SteadyBar;

type RawTerminal is { ... };
type EscapeWriter is { ... };

type ClearMode is
    | All            // seluruh layar          (CSI 2 J)
    | Purge          // layar + scrollback     (CSI 3 J)
    | AfterCursor    // kursor → akhir layar   (CSI 0 J)
    | BeforeCursor   // awal → kursor          (CSI 1 J)
    | CurrentLine    // baris saat ini         (CSI 2 K)
    | UntilNewLine;  // kursor → akhir baris   (CSI 0 K)

type TermCapabilities is { ... };

// `RawTerminal` adalah PROTOKOL (`core/term/raw/mod.vr:112`, memperluas
// Read + Write), bukan tipe yang Anda bangun. `termios.vr` dan `wincon.vr`
// mengimplementasikannya; Anda memperolehnya dari lapisan platform.
t.enable_raw_mode() -> IoResult<()>          t.disable_raw_mode() -> IoResult<()>
t.enter_alternate_screen() -> IoResult<()>   t.leave_alternate_screen() -> IoResult<()>
t.size() -> IoResult<TerminalSize>           t.is_tty() -> Bool

// SATU penyetel per mode, menerima Bool — tidak ada pasangan enable_/disable_.
t.set_mouse_capture(enable: Bool)   -> IoResult<()>
t.set_focus_events(enable: Bool)    -> IoResult<()>
t.set_bracketed_paste(enable: Bool) -> IoResult<()>
t.set_cursor_visible(visible: Bool) -> IoResult<()>
t.set_cursor_shape(shape: CursorShape) -> IoResult<()>

// EscapeWriter memperluas Write dan menangani pergerakan kursor serta urutan kendali.
ew.write_sequence(sequence: Text)              -> IoResult<()>
ew.write_csi(params: List<Int>, final_byte: Byte) -> IoResult<()>
ew.write_osc(code: Int, data: Text)            -> IoResult<()>
ew.write_dcs(data: Text)                       -> IoResult<()>
ew.move_to(col: Int, row: Int)                 -> IoResult<()>
ew.clear(mode: ClearMode)                      -> IoResult<()>
ew.begin_sync()                                 ew.end_sync()
```

Penulis mengambil kepemilikan atas urutan lengkap, daftar parameter CSI, atau
muatan OSC dan DCS. Backend dapat menyangga nilai-nilai ini setelah pemanggilan.
Gunakan `Style` dan `Buffer` render untuk menyusun gaya pada Lapisan 3.

Gunakan Lapisan 0 ketika Anda membutuhkan kendali mentah atau menargetkan lingkungan
yang tidak didukung oleh lapisan yang lebih tinggi.

---

## Lapisan 1 — kejadian {#layer-1-events}

```verum
type Event is
    | Key(KeyEvent)
    | Mouse(MouseEvent)
    | Resize(ResizeEvent)
    | Paste(Text)
    | FocusGained | FocusLost;

// Tiga bidang, bukan empat — tidak ada `state`.
type KeyEvent is {
    code: KeyCode,
    modifiers: Modifiers,
    kind: KeyEventKind,
};

// Varian tombol fungsi adalah `Fn`, bukan `F`; tombol escape adalah
// `Escape`, bukan `Esc`; dan tidak ada `Media(MediaKey)`. `Space` dan
// `KeypadBegin` adalah nyata dan sebelumnya terlewat.
type KeyCode is
    | Char(Char)
    | Fn(Int)                            // F1–F35
    | Backspace | Enter | Tab | BackTab
    | Escape | Space | Delete | Insert
    | Left | Right | Up | Down
    | Home | End | PageUp | PageDown
    | CapsLock | NumLock | ScrollLock
    | PrintScreen | Pause | Menu
    | KeypadBegin                        // keypad 5 saat numlock mati
    | Null;                              // Ctrl+Space atau byte NUL

type KeyEventKind is Press | Release | Repeat;

// `Modifiers` adalah REKAMAN bit dengan konstanta HURUF BESAR — tidak
// ada konstruksi `bitflags` dalam bahasa ini.
type Modifiers is { bits: UInt8 };
// Modifiers.SHIFT / .CTRL / .ALT / .SUPER / .HYPER / .META
// m.contains(flag) -> Bool     m.is_empty() -> Bool
type MouseEvent is { kind: MouseEventKind, column: Int, row: Int, modifiers: Modifiers };
type MouseEventKind is
    | Down(MouseButton) | Up(MouseButton) | Drag(MouseButton)
    | Moved | ScrollDown | ScrollUp | ScrollLeft | ScrollRight;
type MouseButton is Left | Right | Middle;
type ResizeEvent is { columns: Int, rows: Int };   // `columns`, bukan `cols`

type InputParser is { ... };                      // ANSI FSM
InputParser.new() -> InputParser
parser.feed(bytes: &[Byte]) -> List<Event>

type EventStream is { ... };
EventStream.new(...)   EventStream.stdin()
stream.read()          // pemblokiran
stream.try_read()      // non-pemblokiran
stream.poll(...)       stream.drain_pending()      stream.reset()

// `next()` ada pada versi ASINKRON, dan tidak ada `poll_with_timeout`
// pada keduanya.
type AsyncEventStream is { ... };
AsyncEventStream.new(...)   AsyncEventStream.stdin()   astream.next()
```

---

## Lapisan 2 — gaya & warna {#layer-2-style-colour}

```verum
// 16 warna ANSI dinamai dasar/Dark, bukan dasar/Light — `DarkRed`
// adalah separuh redup dari `Red`, dan tidak ada keluarga `Light*` sama sekali.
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
    | Ansi256(Int)                  // bukan `Indexed`, dan Int bukan UInt8
    | TrueColor(Rgb)                // bukan `Rgb(Rgb)`
    | FromHsl(Hsl);                 // bukan `Hsl(Hsl)`

type Rgb is { public r: UInt8, public g: UInt8, public b: UInt8 };
type Hsl is { public h: Float, public s: Float, public l: Float };
type Lab is { public l: Float, public a: Float, public b: Float };

// Penguraian berada di Rgb dan menjawab Maybe, bukan Result — tidak ada
// `Color.from_hex` dan tidak ada `ColorError`.
Rgb.from_hex(hex: &Text) -> Maybe<Rgb>          // "#RRGGBB" atau "RRGGBB"
hex(h: Text) -> Color                            // core.term.style.color_utils
Rgb.to_hsl() -> Hsl              Hsl.to_rgb() -> Rgb
Rgb.to_lab() -> Lab              adapt_color(color: Color, profile: ColorProfile) -> Color

type ColorProfile is NoColor | Base16 | Ansi256 | TrueColor;
// Profil diteruskan MASUK ke `adapt_color`; tidak ada di core.term yang
// mendeteksinya untuk Anda — tidak ada `detect_color_profile`.
darken(color: Rgb, amount: Float) -> Rgb    lighten(color: Rgb, amount: Float) -> Rgb
lerp_color(a: Rgb, b: Rgb, t: Float) -> Rgb gradient(start: Rgb, end: Rgb, steps: Int) -> List<Rgb>

type Modifier is bitflags {
    Bold, Dim, Italic, Underline, SlowBlink, RapidBlink,
    Reversed, Hidden, CrossedOut,
};

// DUA bidang pengubah, bukan satu. `Style` dapat ditambal: `add_modifier`
// adalah apa yang DINYALAKAN oleh tambalan dan `sub_modifier` apa yang DIMATIKAN,
// sehingga `.not_italic()` dapat direpresentasikan alih-alih menjadi celah di API.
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

## Lapisan 3 — perenderan {#layer-3-rendering}

`Buffer` menyimpan kolom terminal. Sebuah grafem dapat menempati dua kolom. Sel pertama menahan teks dan gayanya, dan sel kedua mencatat kelanjutannya. Penggabungan (merge) menyalin kedua kolom bersama-sama ketika keduanya muat di dalam tujuan dan persegi panjang yang diminta.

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

`render_line()` mengembalikan `" 界"`. Untuk string grafem, `Buffer.set_string` menulis sel kelanjutan secara otomatis dan mengembalikan kolom berikutnya. Gunakan `in_bounds(x, y)` sebelum membaca koordinat yang dipasok dari luar. `get` meminjam sel dan `get_mut` meminjamnya secara eksklusif. Pada sel, `grapheme()` meminjam teks, `style()` membaca gaya, dan `set_style` mempertahankan peran kolomnya. Kesetaraan sel mencakup warna garis bawah.

`Frame` memberi widget area gambarnya dan mencatat posisi kursor yang diminta. `Viewport` dapat mencakup seluruh terminal, mencadangkan sejumlah baris sebaris (inline), atau menempati persegi panjang tetap. `Terminal.new()` membuka terminal proses. Metode `draw`-nya merender bingkai dan mengalirkan perbedaan antar penyangga. Backend mengekspos visibilitas kursor, pembersihan, dan pengaliran (flushing).

---

## Lapisan 4 — tata letak {#layer-4-layout}

Buat persegi panjang dengan `Rect.new(x, y, width, height)`. Titik asalnya bertanda (signed).
Baca dimensinya yang non-negatif dengan `width()` dan `height()`.

```text
rect.area() -> Int              rect.contains(x, y) -> Bool
rect.left() / .right() / .top() / .bottom() -> Int
rect.is_empty() -> Bool         rect.centered(width, height) -> Rect
rect.intersection(&other) -> Rect               rect.union(&other) -> Rect
rect.inner(margin: Margin) -> Rect
// `split_horizontal` memotong pada SATU posisi dan mengembalikan PASANGAN — ini
// bukan pemecah batasan. Pemisahan berdasarkan batasan adalah `TermLayout`.
rect.split_horizontal(at: Int) -> (Rect, Rect)
rect.split_vertical(at: Int) -> (Rect, Rect)

type Margin is { top: Int, right: Int, bottom: Int, left: Int };   // urutan CSS
Margin.uniform(n) / .horizontal(n) / .vertical(n) / .symmetric(h, v)

// Tipenya adalah `LayoutConstraint`. (`Constraint` adalah tipe berbeda di
// core.database.) Tidak ada `Fixed` — ukuran persis adalah `Length` — dan
// `Fill` membawa BOBOT alih-alih berdiri sendiri.
type LayoutConstraint is
    | Length(Int)               // ukuran persis dalam sel
    | Min(Int) | Max(Int)
    | Percentage(Int)           // 0..=100
    | Ratio(Int, Int)           // pembilang, penyebut
    | Fill(Int);                // bagian dari sisa, bobot > 0

type Direction is Horizontal | Vertical;

// `Flex` adalah ENUM — cara ruang bebas didistribusikan — bukan pembangun (builder).
type Flex is Start | Center | End | SpaceBetween | SpaceAround;

// `TermLayout` adalah yang memisahkan Rect. `Fill` membawa BOBOT, `margin`
// menerima rekaman `Margin`, dan `split` mengambil Rect berdasarkan nilai.
TermLayout.horizontal() / TermLayout.vertical() -> TermLayout
    .constraints(cs: List<LayoutConstraint>)
    .margin(m: Margin)          // { top, right, bottom, left }
    .flex(f: Flex) / .spacing(n)
    .split(area: Rect) -> List<Rect>

// Mesin flexbox terpisah, untuk model CSS:
FlexLayout.row() / .column()
    .wrap(..) .justify(..) .align_items(..) .align_content(..) .gap(..)
    .compute(..)

type GridLayout is { ... };
type GridTrack is Fixed(Int) | Fr(Float) | MinMax(Int, Int) | Auto;

// Track adalah argumen KONSTRUKTOR, bukan pembangun, dan hasilnya adalah
// daftar baris dari Rect — tidak ada tipe `GridAreas`.
GridLayout.new(columns: List<GridTrack>, rows: List<GridTrack>) -> GridLayout
    .column_gap(n) / .row_gap(n) / .gap(n)
    .compute(&area: &Rect) -> List<List<Rect>>
```

---

## Lapisan 5 — widget {#layer-5-widgets}

### Protokol {#protocols}

```verum
// Dari core/term/widget/protocol.vr. Keduanya mengambil `Rect` milik sendiri dan
// BUFFER — bukan `&mut Frame` — dan yang memiliki status juga disebut
// `render`; tidak ada `render_stateful`. Perhatikan penerima berbeda:
// `Widget` meminjam, `StatefulWidget` mengonsumsi.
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

### Widget primitif {#primitive-widgets}

```verum
Block.new()
```

| | |
|---|---|
| `.title("  Title  ")` |  |
| `.title_alignment(Alignment.Center)` | Left \| Center \| Right |
| `.borders(Borders.ALL)` | `Borders` adalah HIMPUNAN BIT (BIT SET), bukan tipe jumlah: konstantanya adalah `NONE`, `TOP`, `RIGHT`, `BOTTOM`, `LEFT`, `ALL`, digabungkan dengan `.union(…)` |
| `.border_type(BorderType.Rounded)` | None \| Plain \| Rounded \| Double \| Thick \| Custom { chars } |
| `.border_style(Style.new().fg(Color.Cyan))` |  |
| `.padding(Margin.uniform(1))` |  |
| `.style(Style.new().bg(Color.TrueColor(Rgb.new(10, 10, 30))))` |  |
| `Paragraph.new()` | TIDAK mengambil argumen teks — teks adalah pembangun (builder) |
| `.text([Line.raw("body"), Line.styled("hi", st)])` | `List<Line>` |
| `.block(Block.new().borders(Borders.ALL))` |  |
| `.alignment(Alignment.Left)` |  |
| `.wrap(Wrap.WordWrap)` | NoWrap \| WordWrap \| CharWrap |
| `.scroll((0, 0))` | ofset `(x, y)` |
| `.style(Style.new().fg(Color.White))` |  |
| `Line.from(spans)` | satu baris bergaya — konstruktornya adalah `from`, dan `Line.raw(text)` / `Line.styled(text, style)` membangun satu secara langsung |
| `TextSpan.raw("text")` | rentang sebaris (inline run); bentuk bergayanya adalah `TextSpan.styled("text", Style.new().fg(Color.Red))` |

Tipe rentangnya adalah `TextSpan`. `Span` polos bukanlah tipe itu, dan bukan hanya
satu hal lain melainkan dua — telah diperiksa:

```
grep -rnE '^ *public type (Span|TextSpan)\b' core/ --include='*.vr'
# core/term/widget/paragraph.vr   TextSpan   <- yang Anda inginkan
# core/meta/span.vr               Span = MetaSpan   (kebersihan makro)
# core/tracing/data.vr            Span              (rentang pelacakan)
```

Jadi `Span.new(…)` yang ditulis berdasarkan analogi akan terikat ke salah satu dari dua lainnya
yang dibawa oleh mount Anda, tanpa sepatah kata keluhan pun.

### Widget interaktif {#interactive-widgets}

Setiap baris di bawah ini dibaca dari blok `implement` yang mendeklarasikannya.
Di mana halaman lama memuat bentuk yang tampak masuk akal, bentuk nyatanya
disebutkan di sebelahnya — pembangun yang tidak pernah ada terbaca persis seperti yang
memang ada.

```verum
// --- daftar yang dapat dipilih --------------------------------------
type ListState is { selected: Maybe<Int>, offset: Int };
SelectableList.new(items)                 // items: List<Line>
    .block(Block.new())
    .highlight_style(Style.new().reversed())
    .highlight_symbol(">> ")
    .render(area, f.buffer, &mut state)

// --- tabel ----------------------------------------------------------
type TableState is { selected: Maybe<Int>, offset: Int };
// Lebar kolom adalah argumen KONSTRUKTOR, bukan pembangun `.widths(…)`,
// dan tipe baris/sel adalah `TableRow` / `TableCell`.
// `TableRow.new` mengambil TEKS sel; `TableCell` untuk sel bergaya.
Table.new(rows, [LayoutConstraint.Length(8), LayoutConstraint.Fill(1)])
    .header(TableRow.new(["id", "name"]))
    .footer(TableRow.new(["", "2 rows"]))
    .column_spacing(1)
    .highlight_style(Style.new().bold())
    .highlight_spacing(HighlightSpacing.WhenSelected)

// --- pohon ----------------------------------------------------------
type TreeState is {
    selected: Maybe<List<Int>>,   // jalur ke simpul yang dipilih
    expanded: List<List<Int>>,    // jalur simpul yang diperluas
    offset: Int,
};
Tree.new(items)                           // items: List<TreeItem<T>>
    .render(area, f.buffer, &mut state)

// --- menu -----------------------------------------------------------
// Menu bersifat vertikal; orientasi bukanlah kenop. Tab horizontal adalah
// `Tabs`.
Menu.new([
    MenuItem.new("New").shortcut("Ctrl+N"),
    MenuItem.separator(),
    MenuItem.new("Export").submenu([MenuItem.new("JSON")]),
])
    .highlight_style(Style.new().reversed())
    .shortcut_style(Style.new().dim())
    .render(area, f.buffer, &mut state)

// --- masukan teks ---------------------------------------------------
// Status menyimpan `value` ditambah PASANGAN kursor/jangkar — seleksi adalah
// rentang di antara keduanya, bukan bidang `Maybe<(Int, Int)>`.
type TextInputState is {
    value: Text, cursor: Int, anchor: Int, scroll_offset: Int,
    undo: List<InputSnapshot>, redo: List<InputSnapshot>, history_cap: Int,
};
TextInput.new()
    .placeholder("type…")
    .mask('*')                            // bidang kata sandi: samarkan glif
    .render(area, f.buffer, &mut state)

// --- pengukur -------------------------------------------------------
// `.label` mengambil `TextSpan`; yang teks biasa adalah `.label_text`.
TermGauge.new()
    .ratio(0.72)                          // 0.0..=1.0   (atau .percent(72))
    .label_text("72%")
    .gauge_style(Style.new().fg(Color.Green))

// --- tab ------------------------------------------------------------
Tabs.new(titles)                          // titles: List<Text>
    .select(current_index)
    .divider("|")

// --- bilah gulir ----------------------------------------------------
type ScrollbarState is {
    content_length: Int, position: Int, viewport_length: Int,
};
// Orientasi memilih KONSTRUKTOR; tidak ada `Scrollbar.new`.
Scrollbar.vertical()                      // atau Scrollbar.horizontal()
    .thumb_style(Style.new().fg(Color.DarkGrey))
    .no_arrows()
    .render(area, f.buffer, &mut state)

// --- kanvas ---------------------------------------------------------
// Lukis garis diagonal di antara sudut yang berlawanan. Kedua titik akhir terlihat.
let node = Heap.new(LineShape.new(-2.0, 10.0, 2.0, 20.0, Color.Green));
Canvas.new().mode(CanvasMode.Block).x_bounds(-2.0, 2.0).y_bounds(10.0, 20.0)
    .paint(node as Heap<dyn Shape>)

// --- sparkline / diagram batang -------------------------------------
Sparkline.new(values)                     // values: List<Float>
    .max(100.0)
    .style(Style.new().fg(Color.Green))

// Diagram batang mengambil GRUP batang; kenop per-batang ada di `Bar`.
BarChart.new([BarGroup.new([Bar.new(3.0).label("mon")])])
    .bar_width(3)
    .bar_gap(1)

// --- dialog ---------------------------------------------------------
// Badan adalah argumen konstruktor. Tidak ada `.primary()` pada
// tombol: tombol mana yang disorot adalah urusan `DialogState`, dan
// dua kenop per-tombol adalah `.style` dan `.focused_style`.
Dialog.new("Delete this file?")
    .title("Confirm")
    .buttons([DialogButton.new("Cancel"), DialogButton.new("Delete")])
    .width_percent(40)
    .render(area, f.buffer, &mut state)    // state: DialogState

// --- pemutar / notifikasi -------------------------------------------
// Set bingkai adalah argumen konstruktor, dan set bernama adalah
// FUNGSI: `SpinnerFrames.dots()`, atau pintasan `Spinner.dots()`.
Spinner.dots()                            // = Spinner.new(SpinnerFrames.dots())
    .label_text("working…")
    .style(Style.new().fg(Color.Yellow))

// Notifikasi dibangun dari TINGKAT-nya: info / warning / error /
// success. Tidak ada `Notification.new`.
Notification.warning("disk nearly full")
    .title("storage")
    .width(40)
    .render(area, f.buffer)
```

---

## Lapisan 6 — kerangka kerja aplikasi {#layer-6-application-framework}

Perulangan arsitektur Elm. Implementasikan `Model` dan jalankan.

```verum
// Disalin dari core/term/app/app.vr. Tipe terkaitnya adalah `Msg`, bukan
// `Message`; `subscriptions` mengembalikan SATU `Subscription`, bukan daftar; dan
// masukan terminal tiba melalui `handle_event` alih-alih melalui
// langganan. `init`, `handle_event`, `subscriptions`, dan `on_quit`
// semuanya memiliki bawaan — `update` dan `view` adalah dua yang harus Anda tulis.
type Model is protocol {
    type Msg;
    fn init(&self) -> Command<Self.Msg>;                   // bawaan
    fn update(&mut self, msg: Self.Msg) -> Command<Self.Msg>;
    fn view(&self, frame: &mut Frame);
    fn handle_event(&self, event: Event) -> Maybe<Self.Msg>;  // bawaan
    fn subscriptions(&self) -> Subscription<Self.Msg>;        // bawaan
    fn on_quit(&mut self);                                    // bawaan
}

type Command<Msg> is Noop | Perform(fn() -> Msg) | Async(...)
                   | Batch(...) | Sequence(...) | Tick(...) | Quit;
// FUNGSI BEBAS, bukan fungsi terkait — `Command.none()` tidak ada.
none()            perform(|| msg)        task(future)
batch(cmds)       sequence(cmds)         tick(delay, || msg)
quit()

type Subscription<Msg> is None | Interval(Duration, fn() -> Msg)
                   | Every(Duration, fn(Instant) -> Msg)
                   | Once(Duration, fn() -> Msg)
                   | StreamSub(Heap<dyn AppStream<Msg>>)
                   | Batch(List<Subscription<Msg>>);
// Juga fungsi bebas. Diekspor ulang dari `core.term.app` di bawah alias
// di mana namanya akan bertabrakan dengan pembangun Command dengan nama yang
// sama: `none` -> `sub_none`, `batch` -> `sub_batch`,
// `from_stream` -> `sub_from_stream`.
sub_none()        interval(period, || msg)      every(period, |at| msg)
once(delay, || msg)   sub_from_stream(stream)   sub_batch(subs)

// Amplop runtime di sekitar Msg milik pengguna sendiri. Model hanya pernah
// mengamati `Msg`; `AppMessage<Msg>` adalah apa yang diedarkan oleh perulangan.
type AppMessage<Msg> is User(Msg) | TermEvent(Event) | Tick(Instant) | Quit;

fn run<M: Model>(initial: M) -> IoResult<()>    
```

### Contoh {#example}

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

### Prompt interaktif (non-TUI) {#interactive-prompts-non-tui}

Prompt sinkron ini membaca kejadian tombol dari masukan standar. Dalam prompt
pilihan, Up dan Down (atau `k` dan `j`) berputar melewati opsi. Space
mengaktifkan/menonaktifkan item dalam pilihan ganda. Enter menerima indeks yang disorot
atau himpunan indeks yang dicentang sesuai urutan aslinya.

Escape membatalkan. Pilihan yang dibatalkan atau kosong mengembalikan `Maybe.None` untuk
`select` dan daftar kosong untuk `multi_select`. Daftar opsi yang kosong kembali
sebelum terminal dibuka. Dalam prompt konfirmasi, Enter menerima
jawaban bawaan `false`.

```verum
mount core.term.app.{confirm, select, multi_select, input, password};

confirm(message: Text)                        -> IoResult<Bool>
select(message: Text, options: &List<Text>)   -> IoResult<Maybe<Int>>
multi_select(message: Text, opts: &List<Text>) -> IoResult<List<Int>>
input(message: Text)                          -> IoResult<Text>
password(message: Text)                       -> IoResult<Text>
```

`core.shell.interactive` membawa keluarga kedua dengan nama yang sama dan
tanpa pembungkus `IoResult` — `confirm(prompt: &Text) -> Bool`,
`select<T: Clone>(prompt: &Text, options: &[(Text, T)]) -> T`,
`input_default`, `input_validated`, `input_required`. Mount salah satu atau yang
lainnya; bentuk kembaliannya berbeda.

### Router dan palet perintah — belum dirilis {#router-and-command-palette-not-shipped}

:::caution{title="Belum dirilis"}
`Router`, `Screen`, dan `CommandPalette` bukanlah bagian dari kerangka kerja
terminal. Telah diperiksa:

```
grep -rlE '^ *(public )?type (App|Router|Screen|CommandPalette)\b' \
    core/term/ --include='*.vr' | wc -l          # 0
```

`\b` berperan penting: tanpanya pola tersebut juga cocok dengan
`public type AppMessage`, yang MEMANG dirilis, dan perintahnya akan
bertentangan dengan kotak yang menjadi buktinya.

```
```

Pencarian deklarasi dibatasi cakupannya ke `core/term/`. Modul lain mendefinisikan
tipe berbeda dengan nama yang tumpang tindih: `core/net/weft/router.vr` menyediakan
`Router` HTTP, dan `core/cli/runtime.vr` menyediakan `App` baris perintah.
Keduanya tidak menyediakan pembangun navigasi terminal atau palet perintah.

Permukaan Lapisan 6 yang dirilis adalah lima ekspor ulang dari
`core/term/app/mod.vr` — `grep '^public mount' core/term/app/mod.vr` —
dan tidak ada yang lain:

    Model, AppMessage, run, run_async          perulangan Elm di atas
    Command  + none/perform/task/batch/sequence/tick/quit
    Subscription + none/interval/every/once/from_stream/batch
    confirm, select, input, multi_select, password
    SemanticZone, Politeness, write_semantic_zone

Aplikasi multi-layar saat ini adalah satu `Model` yang statusnya membawa layar
saat ini, dengan `handle_event` beralih di atasnya.
:::

### Zona aksesibilitas {#accessibility-zones}

`write_semantic_zone` mengambil PENULIS escape dan sebuah zona — dua
argumen, bukan bingkai dan area — dan zonanya adalah zona shell
OSC 133. Tidak ada `Heading` dan tidak ada `ListItem`; hal terdekatnya adalah
`Region { role, label }`, yang ditandai oleh deklarasi sebagai perluasan
masa mendatang.

```verum
type SemanticZone is
    | Prompt                                  // OSC 133;A
    | CommandInput                            // OSC 133;B
    | CommandOutput                           // OSC 133;C
    | CommandEnd { exit_code: Int }           // OSC 133;D
    | Region { role: Text, label: Text }      // perluasan masa mendatang
    | Live { politeness: Politeness };        // masa mendatang: wilayah langsung

type Politeness is Off | Polite | Assertive;
```

Permukaannya — `core/term/app/accessibility.vr` mengeja penerimanya
`&mut (dyn EscapeWriter)`:

```text
write_semantic_zone(writer: &mut (dyn EscapeWriter), zone: SemanticZone)
    -> IoResult<()>

// Singkatan bernama, berkas yang sama:
mark_prompt_start(writer)     mark_command_input(writer)
```

Lapisan perenderan memancarkan penanda OSC 133 yang patuh standar yang dapat
dikonsumsi oleh shell, multiplekser terminal, dan pembaca layar.

---

## Idiom lintas bagian {#cross-cutting-idioms}

### Perenderan diferensial {#differential-rendering}

`Terminal.draw(|f| ...)` membangun `Frame` baru, membandingkannya (diff) terhadap
bingkai sebelumnya, dan hanya memancarkan sel yang berubah. Memungkinkan animasi mulus
tanpa kedipan.

### Komposisi gaya {#style-composition}

Gaya bersifat aditif — `Style.new().fg(Color.Red).bold()` dibangun
secara inkremental. `Style.reset()` membersihkan semuanya.

### Tata letak responsif {#responsive-layout}

```verum
let layout = if area.width() > 120 {
    TermLayout.horizontal().constraints(cs)
} else {
    TermLayout.vertical().constraints(cs)
};
```

---

## Lihat juga {#see-also}

- **[Memulai → tur](/id/docs/getting-started/tour)** — contoh
  TUI cepat.
- **[async → aliran](/id/docs/stdlib/async)** — aliran kejadian.
- **[sys → terminal mentah](/id/docs/stdlib/sys)** — termios / kqueue platform.
