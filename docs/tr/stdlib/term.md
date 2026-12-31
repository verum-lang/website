---
sidebar_position: 4
title: term
description: "Yedi katmanlı TUI çatısı — ham terminal G/Ç, ANSI olayları, uyarlanabilir renk ve stiller, çift tamponlu işleme, kısıt/flex/ızgara yerleşimi, 19 bileşen ve Elm mimarili çalışma zamanı."
status: partial
status_detail: "Yorumlayıcı uyumluluk testleri core-tests/term genelinde geçer: raw/capabilities ve app/accessibility complete durumundadır, app/command stable durumundadır; raw/{clipboard, cursor, escape, mod}, tüm style/* alt modülleri, tüm event/* alt modülleri (keys, mouse, parser, source, stream, types), tüm layout/* alt modülleri, tüm render/* alt modülleri (backend, buffer, cell, diff, frame, graphics, viewport), app/{app, prompt, subscription} ve tüm bileşen paketleri (canvas ve widget/protocol dahil) kısmi yorumlayıcı kapsamına sahiptir; TTY/işletim sistemi arka uç G/Ç'si (termios, wincon, screen) ve yerel AOT denkliği ayrı olarak izlenmektedir."
locale: "tr"
canonicalId: "stdlib/term"
canonicalSha256: "a5b1e0b0ad2939b2"
slug: "/tr/docs/stdlib/term"
---

# `core.term` — Terminal / TUI Çatısı {#core-term-terminal-tui-framework}

`core.term`, Verum'un yedi katmanlı terminal ve TUI alt sistemidir (`core/rings.toml` içinde **Katman 5 — domain**). Her katman kendi içinde bütünlüklüdür ve bir üst katmanın tükettiği protokolleri sunar; böylece bir CLI aracı için Katman 0 ham kipine inebilir veya Katman 6 üzerinde eksiksiz bir etkileşimli uygulama oluşturabilirsiniz.

```text
Katman 6  Uygulama çatısı      Model, run, run_async, Command, Subscription, istemler, OSC 133 bölgeleri
Katman 5  Bileşen kitaplığı    19 bileşen (Block, Paragraph, SelectableList, Table, TextArea, Dropdown, Split, ...)
Katman 4  Yerleşim motoru      Rect, LayoutConstraint, TermLayout, Flex, FlexLayout, GridLayout
Katman 3  İşleme motoru        Cell, Buffer, Frame, flush_diff, Viewport, Terminal
Katman 2  Stil ve renk         Color, Rgb, Hsl, Lab, Style, Theme, Modifier, ColorProfile
Katman 1  Olay sistemi         Event, KeyEvent, MouseEvent, ResizeEvent, InputParser, EventStream
Katman 0  Ham terminal G/Ç     RawTerminal, TerminalMode, TerminalSize, EscapeWriter, TermCapabilities
```

## Bir `core.term` katmanı seçme {#choosing-a-term-layer}

| Amaç | Başlangıç katmanı | Temel türler |
| --- | --- | --- |
| Elm tarzı durum döngüsüne sahip eksiksiz etkileşimli TUI uygulaması | Katman 6 (`core.term.app`) + Katman 5 (`core.term.widget`) | `Model`, `run`, `Command`, `Subscription`, `Block`, `Table`, `TextArea` |
| Ekran dışı yerleşim hesaplaması, hücre tamponları ve fark (diff) testleri | Katman 4 (`core.term.layout`) + Katman 3 (`core.term.render`) | `Rect`, `TermLayout`, `FlexLayout`, `GridLayout`, `Buffer`, `flush_diff` |
| Stilli CLI çıktısı, temalar ve algısal renk uyarlaması | Katman 2 (`core.term.style`) | `Color`, `Rgb`, `Style`, `Modifier`, `Theme`, `ColorProfile` |
| Düşük düzey ANSI kaçış dizileri, ham TTY kipi veya özel girdi ayrıştırma | Katman 0 (`core.term.raw`) + Katman 1 (`core.term.event`) | `RawTerminal`, `EscapeWriter`, `InputParser`, `Event` |

## Hızlı başlangıç {#quick-start}

Canlı bir TTY gerektirmeden bir yerleşim dikdörtgenini bölün, bir hücre özniteliğini stillendirin ve ekran dışı bir `Buffer` içine metin yazın:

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

## Katman 0 — Ham terminal (`core.term.raw`) {#layer-0-raw-terminal-core-term-raw}

`RawTerminal`, `PosixTerminal` (Linux/macOS) ve `WindowsTerminal` (Windows) tarafından uygulanan `Read + Write` uzantılı bir protokoldür. `Terminal.backend_mut()` etkin arka ucu dışlayıcı olarak ödünç alır.

- Windows'ta `WindowsTerminal` oluşturmak stdin/stdout konsol kiplerini sorgular ve tutamaçlardan biri yönlendirilmişse `StreamError` döndürür; tamponlu yazmalar kısmi bir boşaltmadan (flush) sonra onaylanmamış ilk bayttan devam eder.
- Linux ve macOS'ta `core.term.raw.get_terminal_size(fd)` pencere ızgarasını okur (sıfır piksel boyutları için `Maybe.None`, desteklenmediğinde `StreamError` döndürür).
- `core.term.raw.screen.query_cursor_position(fd)` DSR gönderir ve sıfır tabanlı `(row, column)` koordinatlarını döndürür (ham kip gerektirir; bozuk yanıtlarda `InvalidData` döndürür veya 100 ms sonra zaman aşımına uğrar).
- `core.term.raw.query_background_color(fd)` OSC 11 gönderir ve aynı son süre altında BEL veya ST sonlandırıcılarını kabul ederek `Maybe<QueryRgb>` (`r`, `g`, `b` 8-bit alanları) döndürür.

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
    | All            // tüm ekran              (CSI 2 J)
    | Purge          // ekran + geri kaydırma  (CSI 3 J)
    | AfterCursor    // imleçten sona          (CSI 0 J)
    | BeforeCursor   // baştan imlece          (CSI 1 J)
    | CurrentLine    // geçerli satır          (CSI 2 K)
    | UntilNewLine;  // imleçten satır sonuna  (CSI 0 K)
```

| Protokol | Temel işlemler |
| --- | --- |
| `RawTerminal` | `enable_raw_mode()`, `disable_raw_mode()`, `enter_alternate_screen()`, `leave_alternate_screen()`, `size() -> IoResult<TerminalSize>`, `is_tty() -> Bool`, `set_mouse_capture(Bool)`, `set_focus_events(Bool)`, `set_bracketed_paste(Bool)`, `set_cursor_visible(Bool)`, `set_cursor_shape(CursorShape)` |
| `EscapeWriter` | `write_sequence(Text)`, `write_csi(List<Int>, Byte)`, `write_osc(Int, Text)`, `write_dcs(Text)`, `move_to(Int, Int)`, `clear(ClearMode)`, `begin_sync()`, `end_sync()` |

`RawTerminal` üzerindeki her kip ayarlayıcı, ayrı etkinleştir/devre dışı bırak çiftleri yerine tek bir `Bool` parametresi alır. `EscapeWriter`, arka uçların dizileri güvenle tamponlayabilmesi için sahip olunan `Text`/`List<Int>` yükleri alır.

---

## Katman 1 — Olaylar (`core.term.event`) {#layer-1-events-core-term-event}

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
// Sabitler: Modifiers.NONE, .SHIFT, .CTRL, .ALT, .SUPER, .HYPER, .META
// Yöntemler: m.contains(flag) -> Bool, m.is_empty() -> Bool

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

### Olayları ayrıştırma ve akışla okuma {#parsing-and-streaming-events}

`InputParser` durumlu bir ANSI/UTF-8 DFA ayrıştırıcısıdır. Ham baytları `feed(&mut self, data: &[Byte]) -> Int` ile besleyin (yeni tanınan olay sayısını döndürür) ve olayları `next_event(&mut self) -> Maybe<Event>` üzerinden boşaltın:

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

- **`EventStream`**: eşzamanlı kaynak (`EventStream.stdin()`, `read()`, `try_read()`, `poll(...)`, `drain_pending()`, `reset()`).
- **`AsyncEventStream`**: asenkron kaynak (`AsyncEventStream.stdin()`, `next()`).

---

## Katman 2 — Stil ve renk (`core.term.style`) {#layer-2-style-color-core-term-style}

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

- Hex ayrıştırma `Rgb.from_hex(hex: &Text) -> Maybe<Rgb>` üzerinde yer alır (ayrıca kolaylık işlevi `core.term.style.color_utils.hex(h: Text) -> Color`).
- Algısal renk uyarlaması `Rgb.to_lab()`, `Rgb.to_hsl()`, `Hsl.to_rgb()`, `adapt_color(color, profile)`, `darken`, `lighten`, `lerp_color` ve `gradient` kullanır.

### `Modifier` bit alanı (`core.term.style.modifier`) {#modifier-bitfield-core-term-style-modifier}

`Modifier`, `BÜYÜK_HARF` SGR sabitleri ve küme işlemleri (`union`, `intersection`, `difference`, `symmetric_difference`, `contains`, `is_empty`, `insert`, `remove`) sunan bir `UInt16` bit alanı kaydıdır:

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

### `Style` ve `Theme` {#style-and-theme}

`Style`, stil yamalarının öznitelikleri hem etkinleştirebilmesi hem de temizleyebilmesi için hem `add_modifier` hem de `sub_modifier` alanlarını izler:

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

`Theme.dark()`, `Theme.light()` veya `Theme.auto_detect(bg_color: Maybe<Rgb>)` kullanın.

---

## Katman 3 — İşleme (`core.term.render`) {#layer-3-rendering-core-term-render}

`Buffer`, çift genişlikli grafem devamlılık takibiyle terminal hücrelerini saklar. Tamponları birleştirmek, hedef dikdörtgene sığdıklarında hem öncü hem de devam hücrelerini korur:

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

- `Buffer.set_string` çok sütunlu grafemleri ve devam hücrelerini otomatik olarak yazar ve bir sonraki sütunu döndürür. Güvenilmeyen koordinatları indekslemeden önce `in_bounds(x, y)` kontrolü yapın.
- `Frame`; `size() -> Rect`, `width()`, `height()`, `render_widget(&mut self, widget: &(dyn Widget), area: Rect)`, `render_stateful_widget<W: StatefulWidget>(&mut self, widget: W, area: Rect, state: &mut W.State)`, `buffer_mut(&mut self) -> &mut Buffer` ve `set_cursor(x, y)` sunar.
- `Viewport`; `Fullscreen`, `Inline { height }` veya `Fixed { area }` seçer. `Terminal.new()` terminali açar ve `draw` yeni kareyi ön tamponla karşılaştırıp farkı eşzamanlı çıktı (Mode 2026: `begin_sync()` / `end_sync()`) içine sararak yazar.

---

## Katman 4 — Yerleşim (`core.term.layout`) {#layer-4-layout-core-term-layout}

Üç tamamlayıcı yerleşim motoru `Rect` üzerinde çalışır (`Rect.new(x, y, width, height)`, `width()`, `height()`, `area()`, `inner(margin)`, `centered(w, h)`, `split_horizontal(at)`, `split_vertical(at)`):

| Motor | Türler ve oluşturucular | Kullanım alanı |
| --- | --- | --- |
| Kısıt çözücü | `TermLayout.{horizontal, vertical}`, `LayoutConstraint` (`Length`, `Min`, `Max`, `Percentage`, `Ratio`, `Fill(weight)`), `Direction`, `Flex`, `Margin` | Klasik üstbilgi/gövde/altbilgi ve oransal bölmeler |
| Flexbox | `FlexLayout.{row, column}`, `.wrap`, `.justify`, `.align_items`, `.align_content`, `.gap`, `.compute` | CSS Flexbox Level 1 sarmalama ve hizalama |
| Grid | `GridLayout.new(columns, rows)`, `GridTrack` (`Fixed`, `Fr`, `MinMax`, `Auto`), `.column_gap`, `.row_gap`, `.gap`, `.compute(&area)` -> `List<List<Rect>>` | İki boyutlu panolar ve çok bölmeli yerleşimler |

`core.term` üzerinden yeniden dışa aktarılan kısayollar: `header_body_footer`, `sidebar_main`, `centered`, `equal_columns`, `equal_rows`.

---

## Katman 5 — Bileşenler (`core.term.widget`) {#layer-5-widgets-core-term-widget}

### Protokoller {#protocols}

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

`Widget.render` yönteminin `&self` ödünç almasına karşılık `StatefulWidget.render` yönteminin `self` tükettiğine ve `&mut Self.State` yanında `&mut Buffer` içine yazdığına dikkat edin. `Model.view(&self, frame: &mut Frame)` içinde durumsuz bileşenler için `frame.render_widget(&widget, area)` ve durumlu bileşenler için `frame.render_stateful_widget(widget, area, &mut state)` çağırın (veya `TermSplit.render_divider` gibi özel işleme yardımcılarını çağırırken `frame.buffer_mut()` üzerinden destekleyici hücre ızgarasını ödünç alın).

### Yerleşik 19 bileşenin tamamı {#all-19-built-in-widgets}

19 bileşen yapısı ve durum türleri hem `core.term.widget` hem de `core.term` üzerinden yeniden dışa aktarılır (dört kısa takma adla: `TextSpan as Span`, `TableRow as Row`, `TermGauge as Gauge`, `TermSplit as Split`; tam adlar olan `TextSpan`, `TableRow`, `TermGauge` kendi yaprak alt modüllerinde, `CanvasMode` gibi eşlikçi numaralandırmalar ise `core.term.widget` içinde yer alır):

| Bileşen | Durum türü | Temel oluşturucular ve notlar |
| --- | --- | --- |
| `Block` | Durumsuz | `Block.new().title(Text).title_alignment(Alignment).borders(Borders.ALL).border_type(BorderType.Rounded).border_style(Style).padding(Margin)` |
| `Paragraph` | Durumsuz | `Paragraph.new().text(List<Line>).block(Block).alignment(Alignment).wrap(Wrap.WordWrap).scroll((x, y))`; satırlar `Line.raw(Text)` / `Line.styled(Text, Style)` / `Line.from(List<TextSpan>)` ile oluşturulur |
| `SelectableList` | `ListState` | `SelectableList.new(items).block(Block).highlight_style(Style).highlight_symbol(">> ")` |
| `Table` | `TableState` | `Table.new(rows, widths).header(TableRow).footer(TableRow).column_spacing(Int).highlight_style(Style).highlight_spacing(HighlightSpacing)` |
| `TextInput` | `TextInputState` | İmleç/çapa seçimi ve geri al/yinele geçmişiyle `TextInput.new().placeholder(Text).mask('*')` |
| `TextArea` | `TextAreaState` | Çok satırlı düzenleyici: `handle_key`, geri al/yinele, kopyala/kes/yapıştır ile `TextArea.new().block(Block).line_numbers(true).wrap(WrapMode.WordWrap).tab_width(4)` |
| `Dropdown<T>` | `DropdownState` | Aranabilir seçici: `DropdownState.handle_key(&dropdown, ke)` ile `Dropdown.new(items, label_fn).placeholder(Text).searchable(true).max_visible(8)` |
| `Split` (`TermSplit`) | `SplitState` | Yeniden boyutlandırılabilir iki bölmeli yerleşim: `Split.horizontal()` / `Split.vertical()`, `.min_first(n).min_second(n).show_divider(true)`, `.layout(area, &state)` -> `(first, divider, second)`, `.render_divider(area, buf, &state)` |
| `Gauge` (`TermGauge`) | Durumsuz | `TermGauge.new().ratio(0.72).label_text("72%").gauge_style(Style)` |
| `Tabs` | Durumsuz | `Tabs.new(titles).select(index).divider("\|")` |
| `Scrollbar` | `ScrollbarState` | `Scrollbar.vertical()` / `Scrollbar.horizontal()`, `.thumb_style(Style).no_arrows()` |
| `Canvas` | Durumsuz | `Canvas.new().mode(CanvasMode.Block).x_bounds(x0, x1).y_bounds(y0, y1).paint(shape)` |
| `Sparkline` | Durumsuz | `Sparkline.new(values).max(100.0).style(Style)` |
| `BarChart` | Durumsuz | `BarChart.new([BarGroup.new([Bar.new(3.0).label("mon")])]).bar_width(3).bar_gap(1)` |
| `Tree` | `TreeState` | Yol tabanlı genişletme/seçme ile `List<TreeItem<T>>` üzerinde `Tree.new(items)` |
| `Menu` | `MenuState` | `MenuItem.new(label).shortcut(text)`, `MenuItem.separator()`, `.submenu(...)` ile dikey menü |
| `Dialog` | `DialogState` | `Dialog.new(body).title(title).buttons([DialogButton.new("Cancel"), DialogButton.new("Delete")]).width_percent(40)` |
| `Spinner` | `SpinnerState` | `Spinner.dots()` (veya `Spinner.new(SpinnerFrames.dots())`), `.label_text(text).style(Style)` |
| `Notification` | Durumsuz | `Notification.info(msg)` / `.warning(msg)` / `.error(msg)` / `.success(msg)`, `.title(t).width(40)` |

:::note{title="Ad ayrımı: TextSpan ve Span"}
`core.term.widget.paragraph` içinde satır içi stillendirilmiş dizi türü `TextSpan` olarak adlandırılmıştır (`core.term.widget` ve `core.term` tarafından `Span` olarak yeniden dışa aktarılır). `core.tracing.data.Span` kısa `Span` adını paylaştığından, TUI kodunu izleme modülleriyle birleştirirken `core.term.widget.paragraph` içinden `TextSpan` bağlamayı tercih edin.
:::

---

## Katman 6 — Uygulama çatısı (`core.term.app`) {#layer-6-application-framework-core-term-app}

Katman 6, Elm Mimarisini (TEA) uygular: `Model`, `Command<Msg>`, `Subscription<Msg>`, `run` / `run_async`, etkileşimli istemler ve OSC 133 erişilebilirlik işaretçileri.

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

- **Komut oluşturucuları** (`core.term.app` içindeki serbest işlevler): `none()`, `perform(f)`, `task(fut)`, `batch(cmds)`, `sequence(cmds)`, `tick(delay, f)`, `quit()`.
- **Abonelik oluşturucuları** (`core.term.app` içindeki serbest işlevler; adların `Command` ile çakıştığı yerlerde takma adlandırılmıştır): `sub_none()`, `interval(period, f)`, `every(period, f)`, `once(delay, f)`, `sub_from_stream(stream)`, `sub_batch(subs)`.
- **Giriş noktaları**:
  - `run<M: Model>(model: M) -> IoResult<()>` — `AppPlan` kuyruğunu `noop_context()` ve eşzamanlı `EventStream` ile yoklayan işbirlikçi yoklama döngüsünü yürüten eşzamanlı giriş.
  - `run_async<M: Model>(model: M) -> IoResult<()>` — aynı eşzamanlı yoklama döngüsüne devreden `async fn` sarmalayıcısı (şu anda dış bir yürütücüye teslim etmeden çağıran iş parçacığını engeller).

### Eksiksiz sayaç örneği {#complete-counter-example}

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
    // Eşzamanlı giriş; asenkron bir main içinde `run_async(Counter { count: 0 }).await` kullanın.
    run(Counter { count: 0 })
}
```

### Etkileşimli istemler (TUI olmayan) {#interactive-prompts-non-tui}

`core.term.app` içindeki eşzamanlı istemler stdin'den tuş olaylarını okur (Yukarı/Aşağı veya `k`/`j` seçenekler arasında dolaşır; Space `multi_select` içinde seçim durumunu değiştirir; Enter onaylar; Escape `Maybe.None` veya boş liste döndürerek iptal eder; boş seçenekler terminali açmadan hemen döner):

```verum
mount core.term.app.{confirm, select, multi_select, input, password};

// confirm(message: Text)                         -> IoResult<Bool>
// select(message: Text, options: &List<Text>)    -> IoResult<Maybe<Int>>
// multi_select(message: Text, opts: &List<Text>) -> IoResult<List<Int>>
// input(message: Text)                           -> IoResult<Text>
// password(message: Text)                        -> IoResult<Text>
```

`core.shell.interactive`, örtüşen adlara sahip ve `IoResult` sarmalayıcısı olmayan ayrı bir aile tanımlar — belirli bir kapsamda yalnızca bir aileyi bağlayın (`mount`).

:::note{title="Çok ekranlı uygulamalar"}
`core.term.app` özel bir ekran yönlendiricisi veya komut paleti bileşeni sunmaz; çok ekranlı gezinmeyi `Model` durumunuzda bir toplam türü olarak temsil edin ve `update`, `view` ile `handle_event` içinde bunun üzerinde dallanın.
:::

### OSC 133 anlamsal bölgeleri (`core.term.app.accessibility`) {#osc-133-semantic-zones-core-term-app-accessibility}

`core.term.app`; `SemanticZone`, `Politeness` ve `write_semantic_zone(writer: &mut (dyn EscapeWriter), zone: SemanticZone) -> IoResult<()>` öğelerini yeniden dışa aktarır. `core.term.app.accessibility` içinde dört kolaylık işaretçisi bulunur:

| Yardımcı | OSC 133 dizisi | Anlam |
| --- | --- | --- |
| `mark_prompt_start(writer)` | `OSC 133;A` | İstem başlangıcı (`SemanticZone.Prompt`) |
| `mark_command_input(writer)` | `OSC 133;B` | Komut girdisi başlangıcı (`SemanticZone.CommandInput`) |
| `mark_command_output(writer)` | `OSC 133;C` | Komut çıktısı başlangıcı (`SemanticZone.CommandOutput`) |
| `mark_command_end(writer, exit_code)` | `OSC 133;D;<code>` | Komut tamamlanması (`SemanticZone.CommandEnd { exit_code }`) |

`SemanticZone` ayrıca `Region { role: Text, label: Text }` ve `Live { politeness: Politeness }` (`Off`, `Polite`, `Assertive`) varyantlarını da tanımlar.

---

## Durum {#status}

| Alt modül | Durum | Uyumluluk paketi |
| --- | --- | --- |
| `core.term.raw.capabilities` | **complete** | [core-tests/term/raw/capabilities](https://github.com/verum-lang/verum/tree/main/core-tests/term/raw/capabilities) |
| `core.term.app.accessibility` | **complete** | [core-tests/term/app/accessibility](https://github.com/verum-lang/verum/tree/main/core-tests/term/app/accessibility) |
| `core.term.app.command` | **stable** | [core-tests/term/app/command](https://github.com/verum-lang/verum/tree/main/core-tests/term/app/command) |
| `core.term.raw.{clipboard, cursor, escape, mod}` | **partial** | [core-tests/term/raw](https://github.com/verum-lang/verum/tree/main/core-tests/term/raw) — pano OSC 52, tüm 12 ANSI imleç dizisi üreticisi, kaçış sabitleri ve ham terminal türleri |
| `core.term.event` (`keys`, `mouse`, `parser`, `source`, `stream`, `types`) | **partial** | [core-tests/term/event](https://github.com/verum-lang/verum/tree/main/core-tests/term/event) |
| `core.term.style` (`color`, `color_utils`, `convert`, `hyperlink`, `modifier`, `profile`, `style`, `text_builder`, `theme`) | **partial** | [core-tests/term/style](https://github.com/verum-lang/verum/tree/main/core-tests/term/style) |
| `core.term.layout` (`constraint`, `rect`, `flex`, `grid`, `responsive`, `shortcuts`) | **partial** | [core-tests/term/layout](https://github.com/verum-lang/verum/tree/main/core-tests/term/layout) |
| `core.term.render` (`backend`, `buffer`, `cell`, `diff`, `frame`, `graphics`, `viewport`) | **partial** | [core-tests/term/render](https://github.com/verum-lang/verum/tree/main/core-tests/term/render) |
| `core.term.app.{app, prompt, subscription}` | **partial** | [core-tests/term/app](https://github.com/verum-lang/verum/tree/main/core-tests/term/app) — Elm `Model` protokolü, `AppMessage`, istemler ve abonelikler |
| `core.term.widget` (tüm bileşenler ve `protocol`: `barchart`, `block`, `canvas`, `dialog`, `dropdown`, `gauge`, `input`, `list`, `menu`, `notification`, `paragraph`, `protocol`, `scrollbar`, `sparkline`, `spinner`, `split`, `table`, `tabs`, `textarea`, `tree`) | **partial** | [core-tests/term/widget](https://github.com/verum-lang/verum/tree/main/core-tests/term/widget) |
| `core.term.raw.{screen, termios, wincon}` | **unverified** | Platform TTY/WinCon G/Ç bağdaştırıcıları — etkileşimli terminal düzenekleri gerektirir |

## Ayrıca bakınız {#see-also}

- [TUI Genel Bakış ve Okuma Haritası](/tr/docs/stdlib/term/overview) — eksiksiz çok sayfalı kılavuz, kavramlar, tarifler ve API başvuruları.
- [API Başvurusu — Uygulama Çatısı](/tr/docs/stdlib/term/reference/api-app)
- [API Başvurusu — Bileşenler](/tr/docs/stdlib/term/reference/api-widgets)
- [Diğer TUI çatılarıyla karşılaştırma](/tr/docs/stdlib/term/comparisons)
- [`core.async`](/tr/docs/stdlib/async) — `Command` ve `Subscription` arkasındaki asenkron akışlar ve zamanlayıcılar.
- [`core.sys`](/tr/docs/stdlib/sys) — Katman 0 altındaki platform termios / WinCon arayüzleri.
