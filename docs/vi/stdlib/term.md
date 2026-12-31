---
sidebar_position: 4
title: term
description: "Khung TUI 7 tầng — I/O đầu cuối thô, sự kiện ANSI, màu sắc và kiểu dáng thích ứng, kết xuất đệm kép, bố cục ràng buộc/flex/lưới, 19 widget và runtime theo kiến trúc Elm."
status: partial
status_detail: "Các kiểm thử tuân thủ trên trình thông dịch vượt qua trên core-tests/term: raw/capabilities và app/accessibility ở trạng thái complete, app/command ở trạng thái stable, còn raw/{clipboard, cursor, escape, mod}, toàn bộ các mô-đun con style/*, toàn bộ các mô-đun con event/* (keys, mouse, parser, source, stream, types), toàn bộ các mô-đun con layout/*, toàn bộ các mô-đun con render/* (backend, buffer, cell, diff, frame, graphics, viewport), app/{app, prompt, subscription} và toàn bộ các bộ kiểm thử widget (bao gồm canvas và widget/protocol) có độ bao phủ trình thông dịch một phần; I/O backend TTY/hệ điều hành (termios, wincon, screen) và tính tương đương AOT gốc được theo dõi riêng."
locale: "vi"
canonicalId: "stdlib/term"
canonicalSha256: "a5b1e0b0ad2939b2"
slug: "/vi/docs/stdlib/term"
---

# `core.term` — Khung giao diện dòng lệnh / TUI {#core-term-terminal-tui-framework}

`core.term` là hệ thống con đầu cuối và TUI bảy tầng của Verum (**Ring 5 — domain** trong `core/rings.toml`). Mỗi tầng đều tự khép kín và công khai các giao thức để tầng phía trên sử dụng, nhờ đó bạn có thể hạ xuống chế độ thô Tầng 0 cho một công cụ CLI hoặc xây dựng một ứng dụng tương tác hoàn chỉnh trên Tầng 6.

```text
Tầng 6  Khung ứng dụng      Model, run, run_async, Command, Subscription, prompts, OSC 133 zones
Tầng 5  Thư viện widget     19 widget (Block, Paragraph, SelectableList, Table, TextArea, Dropdown, Split, ...)
Tầng 4  Bộ máy bố cục       Rect, LayoutConstraint, TermLayout, Flex, FlexLayout, GridLayout
Tầng 3  Bộ máy kết xuất     Cell, Buffer, Frame, flush_diff, Viewport, Terminal
Tầng 2  Kiểu dáng & màu sắc Color, Rgb, Hsl, Lab, Style, Theme, Modifier, ColorProfile
Tầng 1  Hệ thống sự kiện    Event, KeyEvent, MouseEvent, ResizeEvent, InputParser, EventStream
Tầng 0  I/O đầu cuối thô    RawTerminal, TerminalMode, TerminalSize, EscapeWriter, TermCapabilities
```

## Chọn một tầng `core.term` {#choosing-a-term-layer}

| Mục tiêu | Bắt đầu tại | Các kiểu chính |
| --- | --- | --- |
| Ứng dụng TUI tương tác hoàn chỉnh với vòng lặp trạng thái kiểu Elm | Tầng 6 (`core.term.app`) + Tầng 5 (`core.term.widget`) | `Model`, `run`, `Command`, `Subscription`, `Block`, `Table`, `TextArea` |
| Tính toán bố cục ngoài màn hình, bộ đệm ô và kiểm thử sai khác (diff) | Tầng 4 (`core.term.layout`) + Tầng 3 (`core.term.render`) | `Rect`, `TermLayout`, `FlexLayout`, `GridLayout`, `Buffer`, `flush_diff` |
| Đầu ra CLI có kiểu dáng, chủ đề và thích ứng màu sắc theo tri giác | Tầng 2 (`core.term.style`) | `Color`, `Rgb`, `Style`, `Modifier`, `Theme`, `ColorProfile` |
| Chuỗi thoát ANSI tầng thấp, chế độ TTY thô hoặc phân tích đầu vào tùy chỉnh | Tầng 0 (`core.term.raw`) + Tầng 1 (`core.term.event`) | `RawTerminal`, `EscapeWriter`, `InputParser`, `Event` |

## Bắt đầu nhanh {#quick-start}

Chia một hình chữ nhật bố cục, tạo kiểu cho một thuộc tính ô và ghi văn bản vào một `Buffer` ngoài màn hình mà không cần TTY trực tiếp:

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

## Tầng 0 — Thiết bị đầu cuối thô (`core.term.raw`) {#layer-0-raw-terminal-core-term-raw}

`RawTerminal` là một giao thức kế thừa `Read + Write`, được triển khai bởi `PosixTerminal` (Linux/macOS) và `WindowsTerminal` (Windows). `Terminal.backend_mut()` mượn độc quyền backend đang hoạt động.

- Trên Windows, việc khởi tạo `WindowsTerminal` truy vấn các chế độ console của stdin/stdout và trả về `StreamError` nếu một trong hai handle bị chuyển hướng; các thao tác ghi có bộ đệm tiếp tục tại byte chưa được xác nhận đầu tiên sau một lần xả từng phần.
- Trên Linux và macOS, `core.term.raw.get_terminal_size(fd)` đọc lưới cửa sổ (trả về `Maybe.None` khi kích thước điểm ảnh bằng 0 và `StreamError` khi không được hỗ trợ).
- `core.term.raw.screen.query_cursor_position(fd)` gửi DSR và trả về tọa độ `(row, column)` đánh số từ 0 (yêu cầu chế độ thô; trả về `InvalidData` khi phản hồi sai định dạng hoặc hết thời gian sau 100 ms).
- `core.term.raw.query_background_color(fd)` gửi OSC 11 và trả về `Maybe<QueryRgb>` (các trường 8-bit `r`, `g`, `b`) theo cùng thời hạn đó, chấp nhận ký tự kết thúc BEL hoặc ST.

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
    | All            // toàn bộ màn hình       (CSI 2 J)
    | Purge          // màn hình + vùng cuộn  (CSI 3 J)
    | AfterCursor    // con trỏ đến cuối      (CSI 0 J)
    | BeforeCursor   // đầu đến con trỏ       (CSI 1 J)
    | CurrentLine    // dòng hiện tại         (CSI 2 K)
    | UntilNewLine;  // con trỏ đến cuối dòng (CSI 0 K)
```

| Giao thức | Các thao tác chính |
| --- | --- |
| `RawTerminal` | `enable_raw_mode()`, `disable_raw_mode()`, `enter_alternate_screen()`, `leave_alternate_screen()`, `size() -> IoResult<TerminalSize>`, `is_tty() -> Bool`, `set_mouse_capture(Bool)`, `set_focus_events(Bool)`, `set_bracketed_paste(Bool)`, `set_cursor_visible(Bool)`, `set_cursor_shape(CursorShape)` |
| `EscapeWriter` | `write_sequence(Text)`, `write_csi(List<Int>, Byte)`, `write_osc(Int, Text)`, `write_dcs(Text)`, `move_to(Int, Int)`, `clear(ClearMode)`, `begin_sync()`, `end_sync()` |

Mỗi phương thức đặt chế độ trên `RawTerminal` nhận một tham số `Bool` duy nhất thay vì các cặp bật/tắt tách biệt. `EscapeWriter` nhận tải trọng `Text`/`List<Int>` thuộc quyền sở hữu để các backend có thể đệm chuỗi một cách an toàn.

---

## Tầng 1 — Sự kiện (`core.term.event`) {#layer-1-events-core-term-event}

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
// Hằng số: Modifiers.NONE, .SHIFT, .CTRL, .ALT, .SUPER, .HYPER, .META
// Phương thức: m.contains(flag) -> Bool, m.is_empty() -> Bool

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

### Phân tích và truyền luồng sự kiện {#parsing-and-streaming-events}

`InputParser` là một trình phân tích DFA ANSI/UTF-8 có trạng thái. Nạp byte thô bằng `feed(&mut self, data: &[Byte]) -> Int` (trả về số sự kiện mới được nhận diện) và rút sự kiện qua `next_event(&mut self) -> Maybe<Event>`:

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

- **`EventStream`**: nguồn đồng bộ (`EventStream.stdin()`, `read()`, `try_read()`, `poll(...)`, `drain_pending()`, `reset()`).
- **`AsyncEventStream`**: nguồn bất đồng bộ (`AsyncEventStream.stdin()`, `next()`).

---

## Tầng 2 — Kiểu dáng & màu sắc (`core.term.style`) {#layer-2-style-color-core-term-style}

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

- Phân tích mã hex nằm trên `Rgb.from_hex(hex: &Text) -> Maybe<Rgb>` (cùng hàm tiện ích `core.term.style.color_utils.hex(h: Text) -> Color`).
- Thích ứng màu tri giác sử dụng `Rgb.to_lab()`, `Rgb.to_hsl()`, `Hsl.to_rgb()`, `adapt_color(color, profile)`, `darken`, `lighten`, `lerp_color` và `gradient`.

### Trường bit `Modifier` (`core.term.style.modifier`) {#modifier-bitfield-core-term-style-modifier}

`Modifier` là bản ghi trường bit `UInt16` với các hằng số SGR viết hoa (`UPPERCASE`) và các phép toán tập hợp (`union`, `intersection`, `difference`, `symmetric_difference`, `contains`, `is_empty`, `insert`, `remove`):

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

### `Style` và `Theme` {#style-and-theme}

`Style` theo dõi cả `add_modifier` lẫn `sub_modifier` để các bản vá kiểu dáng có thể vừa bật vừa xóa thuộc tính:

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

Dùng `Theme.dark()`, `Theme.light()` hoặc `Theme.auto_detect(bg_color: Maybe<Rgb>)`.

---

## Tầng 3 — Kết xuất (`core.term.render`) {#layer-3-rendering-core-term-render}

`Buffer` lưu trữ các ô đầu cuối kèm theo dõi ô tiếp nối của cụm ký tự (grapheme) độ rộng kép. Việc gộp các bộ đệm bảo toàn cả ô dẫn lẫn ô tiếp nối khi chúng nằm vừa trong hình chữ nhật đích:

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

- `Buffer.set_string` ghi các cụm ký tự nhiều cột và các ô tiếp nối tự động rồi trả về cột tiếp theo. Hãy kiểm tra `in_bounds(x, y)` trước khi truy cập các tọa độ chưa được kiểm chứng.
- `Frame` công khai `size() -> Rect`, `width()`, `height()`, `render_widget(&mut self, widget: &(dyn Widget), area: Rect)`, `render_stateful_widget<W: StatefulWidget>(&mut self, widget: W, area: Rect, state: &mut W.State)`, `buffer_mut(&mut self) -> &mut Buffer`, và `set_cursor(x, y)`.
- `Viewport` chọn giữa `Fullscreen`, `Inline { height }`, hoặc `Fixed { area }`. `Terminal.new()` mở thiết bị đầu cuối và `draw` so sánh khung hình mới với bộ đệm trước được bọc trong đầu ra đồng bộ (Mode 2026: `begin_sync()` / `end_sync()`).

---

## Tầng 4 — Bố cục (`core.term.layout`) {#layer-4-layout-core-term-layout}

Ba bộ máy bố cục bổ trợ cho nhau hoạt động trên `Rect` (`Rect.new(x, y, width, height)`, `width()`, `height()`, `area()`, `inner(margin)`, `centered(w, h)`, `split_horizontal(at)`, `split_vertical(at)`):

| Bộ máy | Kiểu & bộ dựng | Trường hợp sử dụng |
| --- | --- | --- |
| Bộ giải ràng buộc | `TermLayout.{horizontal, vertical}`, `LayoutConstraint` (`Length`, `Min`, `Max`, `Percentage`, `Ratio`, `Fill(weight)`), `Direction`, `Flex`, `Margin` | Tiêu đề/thân/chân trang cổ điển và chia tỷ lệ |
| Flexbox | `FlexLayout.{row, column}`, `.wrap`, `.justify`, `.align_items`, `.align_content`, `.gap`, `.compute` | Xuống dòng và căn chỉnh theo CSS Flexbox Level 1 |
| Lưới (Grid) | `GridLayout.new(columns, rows)`, `GridTrack` (`Fixed`, `Fr`, `MinMax`, `Auto`), `.column_gap`, `.row_gap`, `.gap`, `.compute(&area)` -> `List<List<Rect>>` | Bảng điều khiển hai chiều và bố cục nhiều khung |

Các hàm rút gọn được xuất lại từ `core.term`: `header_body_footer`, `sidebar_main`, `centered`, `equal_columns`, `equal_rows`.

---

## Tầng 5 — Widget (`core.term.widget`) {#layer-5-widgets-core-term-widget}

### Các giao thức {#protocols}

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

Lưu ý rằng `Widget.render` mượn `&self` trong khi `StatefulWidget.render` tiêu thụ `self` và ghi vào `&mut Buffer` cùng với `&mut Self.State`. Bên trong `Model.view(&self, frame: &mut Frame)`, hãy gọi `frame.render_widget(&widget, area)` cho các widget không có trạng thái và `frame.render_stateful_widget(widget, area, &mut state)` cho các widget có trạng thái (hoặc mượn lưới ô nền thông qua `frame.buffer_mut()` khi gọi các hàm hỗ trợ kết xuất tùy chỉnh như `TermSplit.render_divider`).

### Tất cả 19 widget tích hợp sẵn {#all-19-built-in-widgets}

19 struct widget và các kiểu trạng thái của chúng được xuất lại từ cả `core.term.widget` lẫn `core.term` (với bốn bí danh ngắn gọn: `TextSpan as Span`, `TableRow as Row`, `TermGauge as Gauge`, `TermSplit as Split`; các tên đầy đủ `TextSpan`, `TableRow`, `TermGauge` nằm trong các mô-đun con lá của chúng, và các enum đi kèm như `CanvasMode` nằm trong `core.term.widget`):

| Widget | Kiểu trạng thái | Bộ dựng chính & ghi chú |
| --- | --- | --- |
| `Block` | Không trạng thái | `Block.new().title(Text).title_alignment(Alignment).borders(Borders.ALL).border_type(BorderType.Rounded).border_style(Style).padding(Margin)` |
| `Paragraph` | Không trạng thái | `Paragraph.new().text(List<Line>).block(Block).alignment(Alignment).wrap(Wrap.WordWrap).scroll((x, y))`; các dòng được dựng bằng `Line.raw(Text)` / `Line.styled(Text, Style)` / `Line.from(List<TextSpan>)` |
| `SelectableList` | `ListState` | `SelectableList.new(items).block(Block).highlight_style(Style).highlight_symbol(">> ")` |
| `Table` | `TableState` | `Table.new(rows, widths).header(TableRow).footer(TableRow).column_spacing(Int).highlight_style(Style).highlight_spacing(HighlightSpacing)` |
| `TextInput` | `TextInputState` | `TextInput.new().placeholder(Text).mask('*')` kèm lựa chọn con trỏ/neo và lịch sử hoàn tác/làm lại |
| `TextArea` | `TextAreaState` | Trình soạn thảo nhiều dòng: `TextArea.new().block(Block).line_numbers(true).wrap(WrapMode.WordWrap).tab_width(4)` với `handle_key`, hoàn tác/làm lại, sao chép/cắt/dán |
| `Dropdown<T>` | `DropdownState` | Bộ chọn có tìm kiếm: `Dropdown.new(items, label_fn).placeholder(Text).searchable(true).max_visible(8)` với `DropdownState.handle_key(&dropdown, ke)` |
| `Split` (`TermSplit`) | `SplitState` | Bố cục hai khung chỉnh kích thước được: `Split.horizontal()` / `Split.vertical()`, `.min_first(n).min_second(n).show_divider(true)`, `.layout(area, &state)` -> `(first, divider, second)`, `.render_divider(area, buf, &state)` |
| `Gauge` (`TermGauge`) | Không trạng thái | `TermGauge.new().ratio(0.72).label_text("72%").gauge_style(Style)` |
| `Tabs` | Không trạng thái | `Tabs.new(titles).select(index).divider("\|")` |
| `Scrollbar` | `ScrollbarState` | `Scrollbar.vertical()` / `Scrollbar.horizontal()`, `.thumb_style(Style).no_arrows()` |
| `Canvas` | Không trạng thái | `Canvas.new().mode(CanvasMode.Block).x_bounds(x0, x1).y_bounds(y0, y1).paint(shape)` |
| `Sparkline` | Không trạng thái | `Sparkline.new(values).max(100.0).style(Style)` |
| `BarChart` | Không trạng thái | `BarChart.new([BarGroup.new([Bar.new(3.0).label("mon")])]).bar_width(3).bar_gap(1)` |
| `Tree` | `TreeState` | `Tree.new(items)` trên `List<TreeItem<T>>` với mở rộng/chọn theo đường dẫn |
| `Menu` | `MenuState` | Trình đơn dọc với `MenuItem.new(label).shortcut(text)`, `MenuItem.separator()`, `.submenu(...)` |
| `Dialog` | `DialogState` | `Dialog.new(body).title(title).buttons([DialogButton.new("Cancel"), DialogButton.new("Delete")]).width_percent(40)` |
| `Spinner` | `SpinnerState` | `Spinner.dots()` (hoặc `Spinner.new(SpinnerFrames.dots())`), `.label_text(text).style(Style)` |
| `Notification` | Không trạng thái | `Notification.info(msg)` / `.warning(msg)` / `.error(msg)` / `.success(msg)`, `.title(t).width(40)` |

:::note{title="Phân biệt tên: TextSpan so với Span"}
Trong `core.term.widget.paragraph`, kiểu đoạn văn bản có kiểu dáng nội tuyến được đặt tên là `TextSpan` (được xuất lại là `Span` bởi `core.term.widget` và `core.term`). Vì `core.tracing.data.Span` dùng chung tên ngắn `Span`, hãy ưu tiên mount `TextSpan` từ `core.term.widget.paragraph` khi kết hợp mã TUI với các mô-đun tracing.
:::

---

## Tầng 6 — Khung ứng dụng (`core.term.app`) {#layer-6-application-framework-core-term-app}

Tầng 6 hiện thực Kiến trúc Elm (TEA): `Model`, `Command<Msg>`, `Subscription<Msg>`, `run` / `run_async`, các hộp thoại nhắc tương tác và các dấu ngữ nghĩa truy cập OSC 133.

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

- **Bộ dựng lệnh (Command builder)** (các hàm tự do trong `core.term.app`): `none()`, `perform(f)`, `task(fut)`, `batch(cmds)`, `sequence(cmds)`, `tick(delay, f)`, `quit()`.
- **Bộ dựng đăng ký (Subscription builder)** (các hàm tự do trong `core.term.app`, đặt bí danh nơi tên trùng với `Command`): `sub_none()`, `interval(period, f)`, `every(period, f)`, `once(delay, f)`, `sub_from_stream(stream)`, `sub_batch(subs)`.
- **Điểm vào:**
  - `run<M: Model>(model: M) -> IoResult<()>` — điểm vào đồng bộ thực thi vòng lặp thăm dò hợp tác (hàng đợi `AppPlan` được thăm dò bằng `noop_context()` + `EventStream` đồng bộ).
  - `run_async<M: Model>(model: M) -> IoResult<()>` — hàm bọc `async fn` ủy thác cho cùng vòng lặp thăm dò đồng bộ đó (hiện chặn luồng gọi mà không nhường quyền cho bộ thực thi bên ngoài).

### Ví dụ bộ đếm hoàn chỉnh {#complete-counter-example}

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
    // Điểm vào đồng bộ; bên trong hàm main bất đồng bộ hãy dùng `run_async(Counter { count: 0 }).await`.
    run(Counter { count: 0 })
}
```

### Hộp thoại nhắc tương tác (phi TUI) {#interactive-prompts-non-tui}

Các hộp thoại nhắc đồng bộ trong `core.term.app` đọc sự kiện phím từ stdin (Up/Down hoặc `k`/`j` cuộn vòng các tùy chọn; Space bật/tắt trong `multi_select`; Enter chấp nhận; Escape hủy thành `Maybe.None` hoặc danh sách rỗng; danh sách tùy chọn rỗng trả về ngay lập tức mà không mở thiết bị đầu cuối):

```verum
mount core.term.app.{confirm, select, multi_select, input, password};

// confirm(message: Text)                         -> IoResult<Bool>
// select(message: Text, options: &List<Text>)    -> IoResult<Maybe<Int>>
// multi_select(message: Text, opts: &List<Text>) -> IoResult<List<Int>>
// input(message: Text)                           -> IoResult<Text>
// password(message: Text)                        -> IoResult<Text>
```

`core.shell.interactive` định nghĩa một họ riêng với các tên trùng lặp và không có lớp bọc `IoResult` — chỉ mount một họ trong cùng một phạm vi.

:::note{title="Ứng dụng nhiều màn hình"}
`core.term.app` không cung cấp sẵn bộ định tuyến màn hình hay widget bảng lệnh riêng; hãy biểu diễn điều hướng nhiều màn hình dưới dạng một kiểu tổng trong trạng thái `Model` của bạn và rẽ nhánh trên nó bên trong `update`, `view` và `handle_event`.
:::

### Vùng ngữ nghĩa OSC 133 (`core.term.app.accessibility`) {#osc-133-semantic-zones-core-term-app-accessibility}

`core.term.app` xuất lại `SemanticZone`, `Politeness` và `write_semantic_zone(writer: &mut (dyn EscapeWriter), zone: SemanticZone) -> IoResult<()>`. Bốn dấu tiện ích nằm trong `core.term.app.accessibility`:

| Hàm trợ giúp | Chuỗi OSC 133 | Ý nghĩa |
| --- | --- | --- |
| `mark_prompt_start(writer)` | `OSC 133;A` | Bắt đầu dấu nhắc (`SemanticZone.Prompt`) |
| `mark_command_input(writer)` | `OSC 133;B` | Bắt đầu nhập lệnh (`SemanticZone.CommandInput`) |
| `mark_command_output(writer)` | `OSC 133;C` | Bắt đầu đầu ra lệnh (`SemanticZone.CommandOutput`) |
| `mark_command_end(writer, exit_code)` | `OSC 133;D;<code>` | Kết thúc lệnh (`SemanticZone.CommandEnd { exit_code }`) |

`SemanticZone` cũng định nghĩa `Region { role: Text, label: Text }` và `Live { politeness: Politeness }` (`Off`, `Polite`, `Assertive`).

---

## Trạng thái {#status}

| Mô-đun con | Trạng thái | Bộ kiểm thử tuân thủ |
| --- | --- | --- |
| `core.term.raw.capabilities` | **complete** | [core-tests/term/raw/capabilities](https://github.com/verum-lang/verum/tree/main/core-tests/term/raw/capabilities) |
| `core.term.app.accessibility` | **complete** | [core-tests/term/app/accessibility](https://github.com/verum-lang/verum/tree/main/core-tests/term/app/accessibility) |
| `core.term.app.command` | **stable** | [core-tests/term/app/command](https://github.com/verum-lang/verum/tree/main/core-tests/term/app/command) |
| `core.term.raw.{clipboard, cursor, escape, mod}` | **partial** | [core-tests/term/raw](https://github.com/verum-lang/verum/tree/main/core-tests/term/raw) — bảng tạm OSC 52, cả 12 bộ phát chuỗi con trỏ ANSI, hằng số thoát và các kiểu đầu cuối thô |
| `core.term.event` (`keys`, `mouse`, `parser`, `source`, `stream`, `types`) | **partial** | [core-tests/term/event](https://github.com/verum-lang/verum/tree/main/core-tests/term/event) |
| `core.term.style` (`color`, `color_utils`, `convert`, `hyperlink`, `modifier`, `profile`, `style`, `text_builder`, `theme`) | **partial** | [core-tests/term/style](https://github.com/verum-lang/verum/tree/main/core-tests/term/style) |
| `core.term.layout` (`constraint`, `rect`, `flex`, `grid`, `responsive`, `shortcuts`) | **partial** | [core-tests/term/layout](https://github.com/verum-lang/verum/tree/main/core-tests/term/layout) |
| `core.term.render` (`backend`, `buffer`, `cell`, `diff`, `frame`, `graphics`, `viewport`) | **partial** | [core-tests/term/render](https://github.com/verum-lang/verum/tree/main/core-tests/term/render) |
| `core.term.app.{app, prompt, subscription}` | **partial** | [core-tests/term/app](https://github.com/verum-lang/verum/tree/main/core-tests/term/app) — giao thức `Model` kiểu Elm, `AppMessage`, dấu nhắc và đăng ký sự kiện |
| `core.term.widget` (toàn bộ các widget cùng `protocol`: `barchart`, `block`, `canvas`, `dialog`, `dropdown`, `gauge`, `input`, `list`, `menu`, `notification`, `paragraph`, `protocol`, `scrollbar`, `sparkline`, `spinner`, `split`, `table`, `tabs`, `textarea`, `tree`) | **partial** | [core-tests/term/widget](https://github.com/verum-lang/verum/tree/main/core-tests/term/widget) |
| `core.term.raw.{screen, termios, wincon}` | **unverified** | Các bộ tiếp hợp I/O TTY/WinCon theo nền tảng — cần bộ cố định đầu cuối tương tác |

## Xem thêm {#see-also}

- [Tổng quan & Bản đồ đọc TUI](/vi/docs/stdlib/term/overview) — hướng dẫn nhiều trang đầy đủ, khái niệm, công thức và tham chiếu API.
- [Tham chiếu API — Khung ứng dụng](/vi/docs/stdlib/term/reference/api-app)
- [Tham chiếu API — Widget](/vi/docs/stdlib/term/reference/api-widgets)
- [So sánh với các khung TUI khác](/vi/docs/stdlib/term/comparisons)
- [`core.async`](/vi/docs/stdlib/async) — các luồng và bộ định thời bất đồng bộ hỗ trợ `Command` và `Subscription`.
- [`core.sys`](/vi/docs/stdlib/sys) — giao diện termios / WinCon nền tảng bên dưới Tầng 0.
