---
sidebar_position: 4
title: term
description: "7 katmanlı TUI çatısı — ham G/Ç, olaylar, stil, işleme, yerleşim, bileşenler, uygulama."
status: partial
locale: "tr"
canonicalId: "stdlib/term"
canonicalSha256: "83f294eaf5b02fe2"
slug: "/tr/docs/stdlib/term"
---

# `core.term` — Terminal / TUI çatısı {#core-term-terminal-tui-framework}

Yedi katmanlı bir TUI çatısı. Her katman kendi içinde bütünlüklüdür; üst
katmanlar isteğe bağlıdır, bu nedenle gerektiğinde ham moda inebilirsiniz.

```
Katman 6  Uygulama çatısı         Model, run, Command, Subscription, istemler, OSC 133 bölgeleri
Katman 5  Bileşen kitaplığı       Block, Paragraph, List, Table, Chart, Tree, Menu, Dialog, Spinner
Katman 4  Yerleşim motoru         Rect, LayoutConstraint, TermLayout, Flex, FlexLayout, GridLayout
Katman 3  İşleme motoru           Cell, Buffer, Frame, DiffRender, Viewport, Terminal
Katman 2  Stil ve renk            Color, Rgb, Hsl, Style, Theme, Modifier, ColorProfile
Katman 1  Olay sistemi            Event, KeyEvent, MouseEvent, InputParser, EventStream
Katman 0  Ham terminal G/Ç        RawTerminal, TerminalMode, TerminalSize, EscapeWriter
```

---

## Katman 0 — ham terminal {#layer-0-raw-terminal}

Terminal modlarını değiştirmek için `RawTerminal` yöntemlerini kullanın.
`TerminalMode` alanları `core.term.raw` içindeki arka uç modülleriyle
sınırlandırılmıştır. `TerminalSize`, hücre ızgarasını ve isteğe bağlı
piksel boyutlarını genel alanlar olarak sunar.

`Terminal.backend_mut()`, etkin arka ucu münhasıran ödünç alır. Linux ve
macOS üzerinde bir `PosixTerminal` referansı döndürür. Windows üzerinde
bir `WindowsTerminal` referansı döndürür. Her iki tür de ilgili
hedeflerinde `core.term.raw` ve `core.term` üzerinden kullanılabilir.

Windows yapıcısı standart girdi ve çıktı için konsol modlarını okur. Her
iki tutamaçtan biri yönlendirilmişse bir `StreamError` ile başarısız
olabilir. Çıktı arabelleğe alınır. Kısmi bir yazmadan sonra boşaltma
(flush) başarısız olursa, boşaltmayı yeniden denemek onaylanmamış ilk
bayttan devam eder.

macOS üzerinde `core.term.raw.get_terminal_size(fd)` o tanımlayıcının
pencere boyutunu okur. Sıfır piksel boyutu `Maybe.None` olarak döndürülür.
Pencere boyutu bildiremeyen bir tanımlayıcı `StreamError` döndürür.

`core.term.raw.screen.query_cursor_position(fd)`, `fd` üzerinde bir DSR
isteği gönderir ve sıfır tabanlı `(row, column)` koordinatlarını
döndürür. Çağırmadan önce terminali ham moda alın. Hatalı biçimlendirilmiş
tam bir rapor `InvalidData` döndürür. Eksik bir rapor 100 ms sonra zaman
aşımına uğrar.

`core.term.raw.query_background_color(fd)`, standart çıktı üzerinde OSC 11
gönderir ve yanıtı aynı süre sınırı altında `fd` üzerinden okur. BEL
veya ST sonlandırıcısını kabul eder ve `Maybe<QueryRgb>` döndürür. Genel
`r`, `g` ve `b` alanları sekiz bitlik bileşenleri içerir. Eksik veya
hatalı biçimlendirilmiş bir yanıt `Maybe.None` döndürür.

```verum
public type TerminalSize is {
    public columns: Int,
    public rows: Int,
    public pixel_width: Maybe<Int>,
    public pixel_height: Maybe<Int>,
};

// Her şekil bir BLINKING/STEADY çiftidir — yalın `Block`, `Line` veya
// `Underline` yoktur ve üçüncü çift `Line` değil `Bar`dır.
type CursorShape is
    | BlinkingBlock     | SteadyBlock
    | BlinkingUnderline | SteadyUnderline
    | BlinkingBar       | SteadyBar;

type RawTerminal is { ... };
type EscapeWriter is { ... };

type ClearMode is
    | All            // tüm ekran              (CSI 2 J)
    | Purge          // ekran + kaydırma       (CSI 3 J)
    | AfterCursor    // imleç → ekran sonu     (CSI 0 J)
    | BeforeCursor   // başlangıç → imleç      (CSI 1 J)
    | CurrentLine    // bulunulan satır        (CSI 2 K)
    | UntilNewLine;  // imleç → satır sonu     (CSI 0 K)

type TermCapabilities is { ... };

// `RawTerminal` bir PROTOKOLDÜR (`core/term/raw/mod.vr:112`, Read + Write
// genişletir), oluşturduğunuz bir tür değildir. `termios.vr` ve `wincon.vr`
// bunu uygular; platform katmanından bir tane edinirsiniz.
t.enable_raw_mode() -> IoResult<()>          t.disable_raw_mode() -> IoResult<()>
t.enter_alternate_screen() -> IoResult<()>   t.leave_alternate_screen() -> IoResult<()>
t.size() -> IoResult<TerminalSize>           t.is_tty() -> Bool

// Mod başına Bool alan TEK ayarlayıcı — enable_/disable_ çifti yoktur.
t.set_mouse_capture(enable: Bool)   -> IoResult<()>
t.set_focus_events(enable: Bool)    -> IoResult<()>
t.set_bracketed_paste(enable: Bool) -> IoResult<()>
t.set_cursor_visible(visible: Bool) -> IoResult<()>
t.set_cursor_shape(shape: CursorShape) -> IoResult<()>

// EscapeWriter, Write'ı genişletir ve imleç hareketi ile kontrol dizilerini yönetir.
ew.write_sequence(sequence: Text)              -> IoResult<()>
ew.write_csi(params: List<Int>, final_byte: Byte) -> IoResult<()>
ew.write_osc(code: Int, data: Text)            -> IoResult<()>
ew.write_dcs(data: Text)                       -> IoResult<()>
ew.move_to(col: Int, row: Int)                 -> IoResult<()>
ew.clear(mode: ClearMode)                      -> IoResult<()>
ew.begin_sync()                                 ew.end_sync()
```

Yazıcı tam bir dizinin, CSI parametre listesinin veya OSC ve DCS yükünün
sahipliğini alır. Bir arka uç bu değerleri çağrıdan sonra arabelleğe
alabilir. Katman 3’te stilleri oluşturmak için `Style` ve işleme
`Buffer`’ını kullanın.

Ham kontrole gereksinim duyduğunuzda veya üst katmanların desteklemediği
ortamları hedeflediğinizde Katman 0’ı kullanın.

---

## Katman 1 — olaylar {#layer-1-events}

```verum
type Event is
    | Key(KeyEvent)
    | Mouse(MouseEvent)
    | Resize(ResizeEvent)
    | Paste(Text)
    | FocusGained | FocusLost;

// Dört değil üç alan — `state` yoktur.
type KeyEvent is {
    code: KeyCode,
    modifiers: Modifiers,
    kind: KeyEventKind,
};

// İşlev tuşu varyantı `F` değil `Fn`dir; escape tuşu `Esc` değil `Escape`tir;
// ve `Media(MediaKey)` yoktur. `Space` ve `KeypadBegin` gerçektir ve eksikti.
type KeyCode is
    | Char(Char)
    | Fn(Int)                            // F1–F35
    | Backspace | Enter | Tab | BackTab
    | Escape | Space | Delete | Insert
    | Left | Right | Up | Down
    | Home | End | PageUp | PageDown
    | CapsLock | NumLock | ScrollLock
    | PrintScreen | Pause | Menu
    | KeypadBegin                        // numlock kapalıyken tuş takımı 5
    | Null;                              // Ctrl+Space veya bir NUL baytı

type KeyEventKind is Press | Release | Repeat;

// `Modifiers`, BÜYÜK HARFLİ sabitlere sahip bir bit KAYDIDIR — dilde
// `bitflags` yapısı yoktur.
type Modifiers is { bits: UInt8 };
// Modifiers.SHIFT / .CTRL / .ALT / .SUPER / .HYPER / .META
// m.contains(flag) -> Bool     m.is_empty() -> Bool
type MouseEvent is { kind: MouseEventKind, column: Int, row: Int, modifiers: Modifiers };
type MouseEventKind is
    | Down(MouseButton) | Up(MouseButton) | Drag(MouseButton)
    | Moved | ScrollDown | ScrollUp | ScrollLeft | ScrollRight;
type MouseButton is Left | Right | Middle;
type ResizeEvent is { columns: Int, rows: Int };   // `cols` değil `columns`

type InputParser is { ... };                      // ANSI FSM
InputParser.new() -> InputParser
parser.feed(bytes: &[Byte]) -> List<Event>

type EventStream is { ... };
EventStream.new(...)   EventStream.stdin()
stream.read()          // engelleyici
stream.try_read()      // engelleyici olmayan
stream.poll(...)       stream.drain_pending()      stream.reset()

// `next()` ASENKRON olanın üzerindedir ve her ikisinde de `poll_with_timeout` yoktur.
type AsyncEventStream is { ... };
AsyncEventStream.new(...)   AsyncEventStream.stdin()   astream.next()
```

---

## Katman 2 — stil ve renk {#layer-2-style-colour}

```verum
// 16 ANSI rengi taban/Light değil taban/Dark olarak adlandırılır — `DarkRed`,
// `Red`in loş yarısıdır ve hiçbir `Light*` ailesi yoktur.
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
    | Ansi256(Int)                  // `Indexed` değil ve UInt8 değil Int
    | TrueColor(Rgb)                // `Rgb(Rgb)` değil
    | FromHsl(Hsl);                 // `Hsl(Hsl)` değil

type Rgb is { public r: UInt8, public g: UInt8, public b: UInt8 };
type Hsl is { public h: Float, public s: Float, public l: Float };
type Lab is { public l: Float, public a: Float, public b: Float };

// Ayrıştırma Rgb üzerindedir ve Result değil Maybe döndürür — `Color.from_hex`
// ve `ColorError` yoktur.
Rgb.from_hex(hex: &Text) -> Maybe<Rgb>          // "#RRGGBB" veya "RRGGBB"
hex(h: Text) -> Color                            // core.term.style.color_utils
Rgb.to_hsl() -> Hsl              Hsl.to_rgb() -> Rgb
Rgb.to_lab() -> Lab              adapt_color(color: Color, profile: ColorProfile) -> Color

type ColorProfile is NoColor | Base16 | Ansi256 | TrueColor;
// Bir profil `adapt_color` içine geçirilir; core.term içinde sizin yerinize
// bir profil algılayan hiçbir şey yoktur — `detect_color_profile` yoktur.
darken(color: Rgb, amount: Float) -> Rgb    lighten(color: Rgb, amount: Float) -> Rgb
lerp_color(a: Rgb, b: Rgb, t: Float) -> Rgb gradient(start: Rgb, end: Rgb, steps: Int) -> List<Rgb>

type Modifier is bitflags {
    Bold, Dim, Italic, Underline, SlowBlink, RapidBlink,
    Reversed, Hidden, CrossedOut,
};

// Bir değil İKİ değiştirici alanı. `Style` yamalanabilir: `add_modifier`
// bir yamanın AÇTIĞI şeydir ve `sub_modifier` KAPATTIĞI şeydir, böylece
// `.not_italic()` API'de bir boşluk yerine temsil edilebilir olur.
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

## Katman 3 — işleme (rendering) {#layer-3-rendering}

`Buffer`, terminal sütunlarını saklar. Bir grafem iki sütun kaplayabilir.
İlk hücre metnini ve stilini tutar, ikincisi ise devamlılığı (continuation)
kaydeder. Bir birleştirme (merge), hedef ve istenen dikdörtgen içine
sığdıklarında her iki sütunu birlikte kopyalar.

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

`render_line()`, `" 界"` döndürür. Bir grafem dizgisi için
`Buffer.set_string` devam hücrelerini otomatik olarak yazar ve sonraki
sütunu döndürür. Dışarıdan sağlanan koordinatları okumadan önce
`in_bounds(x, y)` kullanın. `get` bir hücreyi ödünç alır, `get_mut` ise
münhasıran ödünç alır. Bir hücre üzerinde `grapheme()` metni ödünç alır,
`style()` stili okur ve `set_style` sütun rolünü korur. Hücre eşitliği
alt çizgi rengini de içerir.

Bir `Frame`, bileşenlere çizim alanlarını verir ve istenen imleç konumunu
kaydeder. Bir `Viewport` tüm terminali kapsayabilir, belirli sayıda satır
içi satır ayırabilir veya sabit bir dikdörtgeni kaplayabilir.
`Terminal.new()`, işlem terminalini açar. `draw` yöntemi bir çerçeveyi
işler ve arabellekler arasındaki farkı boşaltır (flush). Arka uç, imleç
görünürlüğünü, temizlemeyi ve boşaltmayı sunar.

---

## Katman 4 — yerleşim {#layer-4-layout}

`Rect.new(x, y, width, height)` ile bir dikdörtgen oluşturun. Başlangıç
noktası işaretlidir. Negatif olmayan boyutlarını `width()` ve `height()`
ile okuyun.

```text
rect.area() -> Int              rect.contains(x, y) -> Bool
rect.left() / .right() / .top() / .bottom() -> Int
rect.is_empty() -> Bool         rect.centered(width, height) -> Rect
rect.intersection(&other) -> Rect               rect.union(&other) -> Rect
rect.inner(margin: Margin) -> Rect
// `split_horizontal` TEK bir konumdan keser ve ÇİFTİ döndürür — kısıt
// çözücüsü değildir. Kısıtlara göre bölen `TermLayout`tur.
rect.split_horizontal(at: Int) -> (Rect, Rect)
rect.split_vertical(at: Int) -> (Rect, Rect)

type Margin is { top: Int, right: Int, bottom: Int, left: Int };   // CSS sırası
Margin.uniform(n) / .horizontal(n) / .vertical(n) / .symmetric(h, v)

// Tür `LayoutConstraint`tir. (`Constraint`, core.database içinde farklı
// bir türdür.) `Fixed` yoktur — tam boyut `Length`tir — ve `Fill` tek başına
// durmak yerine bir AĞIRLIK taşır.
type LayoutConstraint is
    | Length(Int)               // hücre cinsinden tam boyut
    | Min(Int) | Max(Int)
    | Percentage(Int)           // 0..=100
    | Ratio(Int, Int)           // pay, payda
    | Fill(Int);                // kalan pay, ağırlık > 0

type Direction is Horizontal | Vertical;

// `Flex` bir NUMARALANDIRMADIR (enum) — boş alanın nasıl dağıtıldığı —
// bir kurucu (builder) değildir.
type Flex is Start | Center | End | SpaceBetween | SpaceAround;

// `TermLayout`, bir Rect'i bölen şeydir. `Fill` bir AĞIRLIK taşır, `margin`
// bir `Margin` kaydı alır ve `split`, Rect'i değerle alır.
TermLayout.horizontal() / TermLayout.vertical() -> TermLayout
    .constraints(cs: List<LayoutConstraint>)
    .margin(m: Margin)          // { top, right, bottom, left }
    .flex(f: Flex) / .spacing(n)
    .split(area: Rect) -> List<Rect>

// CSS modeli için ayrı bir flexbox motoru:
FlexLayout.row() / .column()
    .wrap(..) .justify(..) .align_items(..) .align_content(..) .gap(..)
    .compute(..)

type GridLayout is { ... };
type GridTrack is Fixed(Int) | Fr(Float) | MinMax(Int, Int) | Auto;

// İzler kurucu (builder) değil YAPICI (constructor) argümanlarıdır ve
// sonuç bir Rect satırları listesidir — `GridAreas` türü yoktur.
GridLayout.new(columns: List<GridTrack>, rows: List<GridTrack>) -> GridLayout
    .column_gap(n) / .row_gap(n) / .gap(n)
    .compute(&area: &Rect) -> List<List<Rect>>
```

---

## Katman 5 — bileşenler (widgets) {#layer-5-widgets}

### Protokoller {#protocols}

```verum
// core/term/widget/protocol.vr'dan. Her ikisi de sahipli bir `Rect` ve
// `&mut Frame` değil ARABELLEĞİ alır ve durumlu (stateful) olan da `render`
// olarak adlandırılır; `render_stateful` yoktur. Alıcıların (receiver)
// farklı olduğuna dikkat edin: `Widget` ödünç alır, `StatefulWidget` tüketir.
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

### Temel bileşenler {#primitive-widgets}

```verum
Block.new()
```

| | |
|---|---|
| `.title("  Başlık  ")` |  |
| `.title_alignment(Alignment.Center)` | Left \| Center \| Right |
| `.borders(Borders.ALL)` | `Borders` bir toplam türü değil bir BİT KÜMESİDİR: sabitler `NONE`, `TOP`, `RIGHT`, `BOTTOM`, `LEFT`, `ALL` şeklindedir ve `.union(…)` ile birleştirilir |
| `.border_type(BorderType.Rounded)` | None \| Plain \| Rounded \| Double \| Thick \| Custom { chars } |
| `.border_style(Style.new().fg(Color.Cyan))` |  |
| `.padding(Margin.uniform(1))` |  |
| `.style(Style.new().bg(Color.TrueColor(Rgb.new(10, 10, 30))))` |  |
| `Paragraph.new()` | HİÇ metin argümanı almaz — metin bir kurucudur (builder) |
| `.text([Line.raw("gövde"), Line.styled("merhaba", st)])` | `List<Line>` |
| `.block(Block.new().borders(Borders.ALL))` |  |
| `.alignment(Alignment.Left)` |  |
| `.wrap(Wrap.WordWrap)` | NoWrap \| WordWrap \| CharWrap |
| `.scroll((0, 0))` | `(x, y)` kaydırması (offset) |
| `.style(Style.new().fg(Color.White))` |  |
| `Line.from(spans)` | tek bir stilli satır — yapıcı `from`dur ve `Line.raw(text)` / `Line.styled(text, style)` doğrudan bir satır oluşturur |
| `TextSpan.raw("metin")` | satır içi bir parça; stilli biçimi `TextSpan.styled("metin", Style.new().fg(Color.Red))` şeklindedir |

Span türü `TextSpan`dir. Yalın `Span` o değildir ve yalnızca bir başka
şey değil iki başka şeydir — kontrol edildi:

```
grep -rnE '^ *public type (Span|TextSpan)\b' core/ --include='*.vr'
# core/term/widget/paragraph.vr   TextSpan   <- istediğiniz budur
# core/meta/span.vr               Span = MetaSpan   (makro hijyeni)
# core/tracing/data.vr            Span              (bir izleme span'ı)
```

Bu nedenle benzetmeyle yazılan `Span.new(…)`, `mount` ifadelerinizin
hangisini içeri aldığına bağlı olarak hiç şikayet etmeden diğer ikisinden
birine bağlanır.

### Etkileşimli bileşenler {#interactive-widgets}

Aşağıdaki her satır, onu bildiren `implement` bloğundan doğrudan
okunmuştur. Eski sayfanın makul görünen bir biçim taşıdığı yerlerde
gerçek olanı yanında adlandırılmıştır — hiç var olmamış bir kurucu,
gerçekten var olan biri gibi okunur.

```verum
// --- seçilebilir liste ----------------------------------------------
type ListState is { selected: Maybe<Int>, offset: Int };
SelectableList.new(items)                 // items: List<Line>
    .block(Block.new())
    .highlight_style(Style.new().reversed())
    .highlight_symbol(">> ")
    .render(area, f.buffer, &mut state)

// --- tablo ----------------------------------------------------------
type TableState is { selected: Maybe<Int>, offset: Int };
// Sütun genişlikleri bir `.widths(…)` kurucusu değil bir YAPICI argümanıdır
// ve satır/hücre türleri `TableRow` / `TableCell`dir.
// `TableRow.new` hücre METİNLERİNİ alır; `TableCell` stilli hücreler içindir.
Table.new(rows, [LayoutConstraint.Length(8), LayoutConstraint.Fill(1)])
    .header(TableRow.new(["id", "name"]))
    .footer(TableRow.new(["", "2 rows"]))
    .column_spacing(1)
    .highlight_style(Style.new().bold())
    .highlight_spacing(HighlightSpacing.WhenSelected)

// --- ağaç -----------------------------------------------------------
type TreeState is {
    selected: Maybe<List<Int>>,   // seçili düğüme giden yol
    expanded: List<List<Int>>,    // genişletilmiş düğümlerin yolları
    offset: Int,
};
Tree.new(items)                           // items: List<TreeItem<T>>
    .render(area, f.buffer, &mut state)

// --- menü -----------------------------------------------------------
// Menü dikeydir; yönelim bir ayar değildir. Yatay sekmeler `Tabs`tır.
Menu.new([
    MenuItem.new("Yeni").shortcut("Ctrl+N"),
    MenuItem.separator(),
    MenuItem.new("Dışa Aktar").submenu([MenuItem.new("JSON")]),
])
    .highlight_style(Style.new().reversed())
    .shortcut_style(Style.new().dim())
    .render(area, f.buffer, &mut state)

// --- metin girişi ---------------------------------------------------
// Durum `value` yanında bir imleç/çapa ÇİFTİ tutar — seçim, bir
// `Maybe<(Int, Int)>` alanı değil, aralarındaki aralıktır.
type TextInputState is {
    value: Text, cursor: Int, anchor: Int, scroll_offset: Int,
    undo: List<InputSnapshot>, redo: List<InputSnapshot>, history_cap: Int,
};
TextInput.new()
    .placeholder("yazın…")
    .mask('*')                            // parola alanı: glifi maskele
    .render(area, f.buffer, &mut state)

// --- gösterge (gauge) -----------------------------------------------
// `.label` bir `TextSpan` alır; düz metin olanı `.label_text`tir.
TermGauge.new()
    .ratio(0.72)                          // 0.0..=1.0   (veya .percent(72))
    .label_text("72%")
    .gauge_style(Style.new().fg(Color.Green))

// --- sekmeler -------------------------------------------------------
Tabs.new(titles)                          // titles: List<Text>
    .select(current_index)
    .divider("|")

// --- kaydırma çubuğu ------------------------------------------------
type ScrollbarState is {
    content_length: Int, position: Int, viewport_length: Int,
};
// Yönelim YAPICIYI seçer; `Scrollbar.new` yoktur.
Scrollbar.vertical()                      // veya Scrollbar.horizontal()
    .thumb_style(Style.new().fg(Color.DarkGrey))
    .no_arrows()
    .render(area, f.buffer, &mut state)

// --- tuval (canvas) -------------------------------------------------
// Karşı köşeler arasına bir köşegen çizin. Her iki uç nokta görünür.
let node = Heap.new(LineShape.new(-2.0, 10.0, 2.0, 20.0, Color.Green));
Canvas.new().mode(CanvasMode.Block).x_bounds(-2.0, 2.0).y_bounds(10.0, 20.0)
    .paint(node as Heap<dyn Shape>)

// --- kıvılcım çizgisi / çubuk grafik --------------------------------
Sparkline.new(values)                     // values: List<Float>
    .max(100.0)
    .style(Style.new().fg(Color.Green))

// Çubuk grafik çubuk GRUPLARI alır; çubuk başına ayarlar `Bar` üzerindedir.
BarChart.new([BarGroup.new([Bar.new(3.0).label("pzt")])])
    .bar_width(3)
    .bar_gap(1)

// --- iletişim kutusu (dialog) ---------------------------------------
// Gövde bir yapıcı argümanıdır. Düğme üzerinde `.primary()` yoktur:
// hangi düğmenin vurgulandığı `DialogState`in işidir ve düğme başına
// iki ayar `.style` ile `.focused_style`dır.
Dialog.new("Bu dosya silinsin mi?")
    .title("Onayla")
    .buttons([DialogButton.new("İptal"), DialogButton.new("Sil")])
    .width_percent(40)
    .render(area, f.buffer, &mut state)    // state: DialogState

// --- döndürücü / bildirim -------------------------------------------
// Çerçeve kümesi bir yapıcı argümanıdır ve adlandırılmış kümeler
// İŞLEVLERDİR: `SpinnerFrames.dots()` veya kısaltma `Spinner.dots()`.
Spinner.dots()                            // = Spinner.new(SpinnerFrames.dots())
    .label_text("çalışıyor…")
    .style(Style.new().fg(Color.Yellow))

// Bir bildirim DÜZEYİNDEN oluşturulur: info / warning / error /
// success. `Notification.new` yoktur.
Notification.warning("disk neredeyse dolu")
    .title("depolama")
    .width(40)
    .render(area, f.buffer)
```

---

## Katman 6 — uygulama çatısı {#layer-6-application-framework}

Elm mimarisi döngüsü. `Model` protokolünü uygulayın ve çalıştırın.

```verum
// core/term/app/app.vr'dan kopyalandı. İlişkili tür `Message` değil `Msg`dir;
// `subscriptions` bir liste değil TEK bir `Subscription` döndürür; ve
// terminal girdisi bir abonelik üzerinden değil `handle_event` üzerinden
// gelir. `init`, `handle_event`, `subscriptions` ve `on_quit` hepsi
// varsayılanlara sahiptir — yazmanız gereken ikisi `update` ve `view`dır.
type Model is protocol {
    type Msg;
    fn init(&self) -> Command<Self.Msg>;                   // varsayılan
    fn update(&mut self, msg: Self.Msg) -> Command<Self.Msg>;
    fn view(&self, frame: &mut Frame);
    fn handle_event(&self, event: Event) -> Maybe<Self.Msg>;  // varsayılan
    fn subscriptions(&self) -> Subscription<Self.Msg>;        // varsayılan
    fn on_quit(&mut self);                                    // varsayılan
}

type Command<Msg> is Noop | Perform(fn() -> Msg) | Async(...)
                   | Batch(...) | Sequence(...) | Tick(...) | Quit;
// İlişkili değil SERBEST İŞLEVLER — `Command.none()` yoktur.
none()            perform(|| msg)        task(future)
batch(cmds)       sequence(cmds)         tick(delay, || msg)
quit()

type Subscription<Msg> is None | Interval(Duration, fn() -> Msg)
                   | Every(Duration, fn(Instant) -> Msg)
                   | Once(Duration, fn() -> Msg)
                   | StreamSub(Heap<dyn AppStream<Msg>>)
                   | Batch(List<Subscription<Msg>>);
// Bunlar da serbest işlevlerdir. Adın aynı adlı Command kurucusuyla
// çakışacağı yerlerde `core.term.app`den takma adlarla yeniden dışa
// aktarılır: `none` -> `sub_none`, `batch` -> `sub_batch`,
// `from_stream` -> `sub_from_stream`.
sub_none()        interval(period, || msg)      every(period, |at| msg)
once(delay, || msg)   sub_from_stream(stream)   sub_batch(subs)

// Çalışma zamanının kullanıcının kendi Msg'si etrafındaki zarfı. Bir model
// yalnızca `Msg`yi gözlemler; `AppMessage<Msg>`, döngünün etrafta dolaştırdığıdır.
type AppMessage<Msg> is User(Msg) | TermEvent(Event) | Tick(Instant) | Quit;

fn run<M: Model>(initial: M) -> IoResult<()>    
```

### Örnek {#example}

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
        Paragraph.new().text([Line.raw(&f"Sayaç: {self.count}")])
            .block(Block.new().title(&" sayaç ").borders(Borders.All))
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

### Etkileşimli istemler (TUI dışı) {#interactive-prompts-non-tui}

Bu eşzamanlı istemler standart girdiden tuş olaylarını okur. Bir seçim
isteminde Yukarı ve Aşağı (veya `k` ve `j`) seçenekler arasında sararak
dolaşır. Boşluk (Space) çoklu seçimde bir öğeyi açıp kapatır. Enter
vurgulanan dizini veya özgün sıralarıyla işaretlenen dizin kümesini
kabul eder.

Escape iptal eder. İptal edilen veya boş bırakılan bir seçim `select` için
`Maybe.None` ve `multi_select` için boş bir liste döndürür. Boş bir
seçenek listesi terminal açılmadan önce döner. Bir onay isteminde Enter
varsayılan `false` yanıtını kabul eder.

```verum
mount core.term.app.{confirm, select, multi_select, input, password};

confirm(message: Text)                        -> IoResult<Bool>
select(message: Text, options: &List<Text>)   -> IoResult<Maybe<Int>>
multi_select(message: Text, opts: &List<Text>) -> IoResult<List<Int>>
input(message: Text)                          -> IoResult<Text>
password(message: Text)                       -> IoResult<Text>
```

`core.shell.interactive` aynı adlara sahip ve `IoResult` sarmalayıcısı
olmayan ikinci bir aile taşır — `confirm(prompt: &Text) -> Bool`,
`select<T: Clone>(prompt: &Text, options: &[(Text, T)]) -> T`,
`input_default`, `input_validated`, `input_required`. Birini veya
diğerini bağlayın (mount); dönüş biçimleri farklıdır.

### Yönlendirici ve komut paleti — yayınlanmadı {#router-and-command-palette-not-shipped}

:::caution{title="Yayınlanmadı"}
`Router`, `Screen` ve `CommandPalette` terminal çatısının bir parçası
değildir. Kontrol edildi:

```
grep -rlE '^ *(public )?type (App|Router|Screen|CommandPalette)\b' \
    core/term/ --include='*.vr' | wc -l          # 0
```

`\b` yük taşıyıcıdır: onsuz örüntü yayınlanmış olan `public type AppMessage`
ile de eşleşir ve komut, kanıtı olduğu kutuyla çelişirdi.

```
```

Bildirim araması `core/term/` ile kapsamlandırılmıştır. Diğer modüller
örtüşen adlara sahip farklı türler tanımlar: `core/net/weft/router.vr`
bir HTTP `Router` sağlar ve `core/cli/runtime.vr` bir komut satırı `App`
sağlar. İkisi de bir terminal gezinme veya komut paleti kurucusu sağlamaz.

Yayınlanan Katman 6 yüzeyi `core/term/app/mod.vr` içindeki beş yeniden
dışa aktarımdır — `grep '^public mount' core/term/app/mod.vr` — ve
başka hiçbir şey değildir:

    Model, AppMessage, run, run_async          yukarıdaki Elm döngüsü
    Command  + none/perform/task/batch/sequence/tick/quit
    Subscription + none/interval/every/once/from_stream/batch
    confirm, select, input, multi_select, password
    SemanticZone, Politeness, write_semantic_zone

Bugün çok ekranlı bir uygulama, durumu geçerli ekranı taşıyan ve
`handle_event` işlevinin bunun üzerinde dallandığı tek bir `Model`dir.
:::

### Erişilebilirlik bölgeleri {#accessibility-zones}

`write_semantic_zone`, bir çerçeve ve bir alan değil, kaçış YAZICISINI
ve bir bölgeyi — iki argüman — alır ve bölgeler OSC 133 kabuk
bölgeleridir. `Heading` ve `ListItem` yoktur; en yakın şey, bildirimin
gelecekteki bir uzantı olarak işaretlediği `Region { role, label }`
varyantıdır.

```verum
type SemanticZone is
    | Prompt                                  // OSC 133;A
    | CommandInput                            // OSC 133;B
    | CommandOutput                           // OSC 133;C
    | CommandEnd { exit_code: Int }           // OSC 133;D
    | Region { role: Text, label: Text }      // gelecekteki uzantı
    | Live { politeness: Politeness };        // gelecek: canlı bölgeler

type Politeness is Off | Polite | Assertive;
```

Yüzey — `core/term/app/accessibility.vr` alıcıyı `&mut (dyn EscapeWriter)`
olarak yazar:

```text
write_semantic_zone(writer: &mut (dyn EscapeWriter), zone: SemanticZone)
    -> IoResult<()>

// Aynı dosyadaki adlandırılmış kısaltmalar:
mark_prompt_start(writer)     mark_command_input(writer)
```

İşleme katmanı kabukların, terminal çoklayıcılarının ve ekran
okuyucularının tüketebileceği standartlara uygun OSC 133 işaretçileri
yayar.

---

## Çapraz kesen deyimler {#cross-cutting-idioms}

### Diferansiyel işleme {#differential-rendering}

`Terminal.draw(|f| ...)` yeni bir `Frame` oluşturur, bunu önceki
çerçeveyle karşılaştırır (diff) ve yalnızca değişen hücreleri yayar.
Titreşimsiz akıcı animasyonlara olanak tanır.

### Stil bileşimi {#style-composition}

Stiller eklemelidir — `Style.new().fg(Color.Red).bold()` artımlı olarak
oluşturulur. `Style.reset()` her şeyi temizler.

### Duyarlı yerleşim {#responsive-layout}

```verum
let layout = if area.width() > 120 {
    TermLayout.horizontal().constraints(cs)
} else {
    TermLayout.vertical().constraints(cs)
};
```

---

## Ayrıca bkz. {#see-also}

- **[Başlangıç → tur](/tr/docs/getting-started/tour)** — hızlı TUI örneği.
- **[async → akışlar](/tr/docs/stdlib/async)** — olay akışları.
- **[sys → ham terminal](/tr/docs/stdlib/sys)** — platform termios / kqueue.
