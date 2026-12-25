---
sidebar_position: 4
title: term
description: "Khung TUI 7 tầng — I/O thô, sự kiện, kiểu dáng, kết xuất, bố cục, widget, ứng dụng."
status: partial
locale: "vi"
canonicalId: "stdlib/term"
canonicalSha256: "83f294eaf5b02fe2"
slug: "/vi/docs/stdlib/term"
---

# `core.term` — Khung giao diện dòng lệnh / TUI {#core-term-terminal-tui-framework}

Một khung TUI bảy tầng. Mỗi tầng đều tự khép kín; các tầng cao hơn
là tùy chọn, nên bạn có thể hạ xuống chế độ thô (raw mode) bất cứ khi nào cần.

```
Tầng 6  Khung ứng dụng            Model, run, Command, Subscription, hộp thoại nhắc, vùng OSC 133
Tầng 5  Thư viện widget           Block, Paragraph, List, Table, Chart, Tree, Menu, Dialog, Spinner
Tầng 4  Bộ máy bố cục             Rect, LayoutConstraint, TermLayout, Flex, FlexLayout, GridLayout
Tầng 3  Bộ máy kết xuất           Cell, Buffer, Frame, DiffRender, Viewport, Terminal
Tầng 2  Kiểu dáng & màu sắc       Color, Rgb, Hsl, Style, Theme, Modifier, ColorProfile
Tầng 1  Hệ thống sự kiện          Event, KeyEvent, MouseEvent, InputParser, EventStream
Tầng 0  I/O đầu cuối thô          RawTerminal, TerminalMode, TerminalSize, EscapeWriter
```

---

## Tầng 0 — thiết bị đầu cuối thô {#layer-0-raw-terminal}

Dùng các phương thức của `RawTerminal` để thay đổi chế độ thiết bị đầu cuối. Các trường của
`TerminalMode` bị giới hạn cho các mô-đun backend bên trong `core.term.raw`.
`TerminalSize` phơi bày lưới ô và kích thước pixel tùy chọn dưới dạng
các trường công khai.

`Terminal.backend_mut()` mượn độc quyền backend đang hoạt động. Trên Linux
và macOS, nó trả về một tham chiếu `PosixTerminal`. Trên Windows, nó trả về một
tham chiếu `WindowsTerminal`. Cả hai kiểu đều có sẵn từ `core.term.raw`
và `core.term` trên các nền tảng đích tương ứng của chúng.

Hàm khởi tạo trên Windows đọc các chế độ console cho đầu vào và đầu ra chuẩn.
Nó có thể thất bại với `StreamError` nếu một trong hai handle bị chuyển hướng.
Đầu ra được đệm. Nếu thao tác xả (flush) thất bại sau khi ghi một phần, việc thử xả lại
sẽ tiếp tục tại byte chưa được xác nhận đầu tiên.

Trên macOS, `core.term.raw.get_terminal_size(fd)` đọc kích thước cửa sổ của
bộ mô tả tệp đó. Kích thước pixel bằng không được trả về dưới dạng `Maybe.None`.
Một bộ mô tả không thể báo cáo kích thước cửa sổ sẽ trả về `StreamError`.

`core.term.raw.screen.query_cursor_position(fd)` gửi một yêu cầu DSR trên
`fd` và trả về tọa độ `(row, column)` bắt đầu từ 0. Hãy đưa thiết bị đầu cuối
vào chế độ thô trước khi gọi nó. Một báo cáo đầy đủ nhưng sai định dạng trả về
`InvalidData`. Một báo cáo chưa hoàn chỉnh sẽ hết thời gian chờ sau 100 ms.

`core.term.raw.query_background_color(fd)` gửi OSC 11 trên đầu ra chuẩn
và đọc phản hồi từ `fd` trong cùng thời hạn đó. Nó chấp nhận ký tự kết thúc BEL hoặc
ST và trả về `Maybe<QueryRgb>`. Các trường công khai `r`, `g` và `b`
chứa các thành phần tám bit. Phản hồi bị thiếu hoặc sai định dạng trả về
`Maybe.None`.

```verum
public type TerminalSize is {
    public columns: Int,
    public rows: Int,
    public pixel_width: Maybe<Int>,
    public pixel_height: Maybe<Int>,
};

// Mỗi hình dạng là một cặp BLINKING/STEADY — không có `Block`,
// `Line` hay `Underline` trần, và cặp thứ ba là `Bar`, không phải `Line`.
type CursorShape is
    | BlinkingBlock     | SteadyBlock
    | BlinkingUnderline | SteadyUnderline
    | BlinkingBar       | SteadyBar;

type RawTerminal is { ... };
type EscapeWriter is { ... };

type ClearMode is
    | All            // toàn màn hình           (CSI 2 J)
    | Purge          // màn hình + vùng cuộn   (CSI 3 J)
    | AfterCursor    // con trỏ → cuối màn     (CSI 0 J)
    | BeforeCursor   // đầu màn → con trỏ      (CSI 1 J)
    | CurrentLine    // cả dòng hiện tại       (CSI 2 K)
    | UntilNewLine;  // con trỏ → cuối dòng    (CSI 0 K)

type TermCapabilities is { ... };

// `RawTerminal` là một GIAO THỨC (`core/term/raw/mod.vr:112`, mở rộng
// Read + Write), không phải kiểu bạn tự khởi tạo. `termios.vr` và `wincon.vr`
// triển khai nó; bạn lấy một thực thể từ tầng nền tảng.
t.enable_raw_mode() -> IoResult<()>          t.disable_raw_mode() -> IoResult<()>
t.enter_alternate_screen() -> IoResult<()>   t.leave_alternate_screen() -> IoResult<()>
t.size() -> IoResult<TerminalSize>           t.is_tty() -> Bool

// MỘT hàm đặt cho mỗi chế độ, nhận Bool — không có cặp enable_/disable_.
t.set_mouse_capture(enable: Bool)   -> IoResult<()>
t.set_focus_events(enable: Bool)    -> IoResult<()>
t.set_bracketed_paste(enable: Bool) -> IoResult<()>
t.set_cursor_visible(visible: Bool) -> IoResult<()>
t.set_cursor_shape(shape: CursorShape) -> IoResult<()>

// EscapeWriter mở rộng Write và xử lý di chuyển con trỏ cùng các chuỗi điều khiển.
ew.write_sequence(sequence: Text)              -> IoResult<()>
ew.write_csi(params: List<Int>, final_byte: Byte) -> IoResult<()>
ew.write_osc(code: Int, data: Text)            -> IoResult<()>
ew.write_dcs(data: Text)                       -> IoResult<()>
ew.move_to(col: Int, row: Int)                 -> IoResult<()>
ew.clear(mode: ClearMode)                      -> IoResult<()>
ew.begin_sync()                                 ew.end_sync()
```

Trình ghi tiếp nhận quyền sở hữu một chuỗi hoàn chỉnh, danh sách tham số CSI, hoặc
phần tải OSC và DCS. Một backend có thể đệm các giá trị này sau lời gọi.
Dùng `Style` và `Buffer` kết xuất để kết hợp kiểu dáng ở Tầng 3.

Dùng Tầng 0 khi bạn cần điều khiển ở mức thô hoặc nhắm tới các môi trường mà
những tầng cao hơn không hỗ trợ.

---

## Tầng 1 — sự kiện {#layer-1-events}

```verum
type Event is
    | Key(KeyEvent)
    | Mouse(MouseEvent)
    | Resize(ResizeEvent)
    | Paste(Text)
    | FocusGained | FocusLost;

// Ba trường, không phải bốn — không có trường `state`.
type KeyEvent is {
    code: KeyCode,
    modifiers: Modifiers,
    kind: KeyEventKind,
};

// Biến thể phím chức năng là `Fn`, không phải `F`; phím Escape là
// `Escape`, không phải `Esc`; và không có `Media(MediaKey)`. `Space` và
// `KeypadBegin` là có thật và từng bị thiếu.
type KeyCode is
    | Char(Char)
    | Fn(Int)                            // F1–F35
    | Backspace | Enter | Tab | BackTab
    | Escape | Space | Delete | Insert
    | Left | Right | Up | Down
    | Home | End | PageUp | PageDown
    | CapsLock | NumLock | ScrollLock
    | PrintScreen | Pause | Menu
    | KeypadBegin                        // phím 5 bàn phím số khi tắt numlock
    | Null;                              // Ctrl+Space hoặc một byte NUL

type KeyEventKind is Press | Release | Repeat;

// `Modifiers` là một BẢN GHI bit với các hằng số VIẾT HOA — không có
// cấu trúc `bitflags` cho kiểu này trong ngôn ngữ.
type Modifiers is { bits: UInt8 };
// Modifiers.SHIFT / .CTRL / .ALT / .SUPER / .HYPER / .META
// m.contains(flag) -> Bool     m.is_empty() -> Bool
type MouseEvent is { kind: MouseEventKind, column: Int, row: Int, modifiers: Modifiers };
type MouseEventKind is
    | Down(MouseButton) | Up(MouseButton) | Drag(MouseButton)
    | Moved | ScrollDown | ScrollUp | ScrollLeft | ScrollRight;
type MouseButton is Left | Right | Middle;
type ResizeEvent is { columns: Int, rows: Int };   // `columns`, không phải `cols`

type InputParser is { ... };                      // máy trạng thái hữu hạn ANSI
InputParser.new() -> InputParser
parser.feed(bytes: &[Byte]) -> List<Event>

type EventStream is { ... };
EventStream.new(...)   EventStream.stdin()
stream.read()          // chặn (blocking)
stream.try_read()      // không chặn (non-blocking)
stream.poll(...)       stream.drain_pending()      stream.reset()

// `next()` nằm trên bản BẤT ĐỒNG BỘ, và không có `poll_with_timeout`
// trên cả hai kiểu.
type AsyncEventStream is { ... };
AsyncEventStream.new(...)   AsyncEventStream.stdin()   astream.next()
```

---

## Tầng 2 — kiểu dáng & màu sắc {#layer-2-style-colour}

```verum
// 16 màu ANSI được đặt tên theo base/Dark, không phải base/Light — `DarkRed`
// là nửa tối của `Red`, và hoàn toàn không có họ `Light*`.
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
    | Ansi256(Int)                  // không phải `Indexed`, và là Int không phải UInt8
    | TrueColor(Rgb)                // không phải `Rgb(Rgb)`
    | FromHsl(Hsl);                 // không phải `Hsl(Hsl)`

type Rgb is { public r: UInt8, public g: UInt8, public b: UInt8 };
type Hsl is { public h: Float, public s: Float, public l: Float };
type Lab is { public l: Float, public a: Float, public b: Float };

// Việc phân tích cú pháp nằm trên Rgb và trả về Maybe, không phải Result — không có
// `Color.from_hex` và không có `ColorError`.
Rgb.from_hex(hex: &Text) -> Maybe<Rgb>          // "#RRGGBB" hoặc "RRGGBB"
hex(h: Text) -> Color                            // core.term.style.color_utils
Rgb.to_hsl() -> Hsl              Hsl.to_rgb() -> Rgb
Rgb.to_lab() -> Lab              adapt_color(color: Color, profile: ColorProfile) -> Color

type ColorProfile is NoColor | Base16 | Ansi256 | TrueColor;
// Một hồ sơ màu được truyền VÀO cho `adapt_color`; không có gì trong core.term tự động
// phát hiện giúp bạn — không có `detect_color_profile`.
darken(color: Rgb, amount: Float) -> Rgb    lighten(color: Rgb, amount: Float) -> Rgb
lerp_color(a: Rgb, b: Rgb, t: Float) -> Rgb gradient(start: Rgb, end: Rgb, steps: Int) -> List<Rgb>

type Modifier is bitflags {
    Bold, Dim, Italic, Underline, SlowBlink, RapidBlink,
    Reversed, Hidden, CrossedOut,
};

// HAI trường modifier, không phải một. `Style` có thể vá (patchable): `add_modifier`
// là thứ bản vá BẬT lên và `sub_modifier` là thứ nó TẮT đi, vì vậy
// `.not_italic()` có thể biểu diễn được thay vì là lỗ hổng trong API.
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

## Tầng 3 — kết xuất {#layer-3-rendering}

`Buffer` lưu trữ các cột của thiết bị đầu cuối. Một grapheme có thể chiếm hai cột. Ô đầu tiên giữ văn bản và kiểu dáng của nó, còn ô thứ hai ghi nhận phần tiếp nối (continuation). Thao tác gộp (merge) sao chép cả hai cột cùng nhau khi chúng nằm vừa bên trong đích và hình chữ nhật được yêu cầu.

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

`render_line()` trả về `" 界"`. Đối với một chuỗi các grapheme, `Buffer.set_string` tự động ghi các ô tiếp nối và trả về cột kế tiếp. Hãy dùng `in_bounds(x, y)` trước khi đọc các tọa độ được cung cấp từ bên ngoài. `get` mượn một ô và `get_mut` mượn ô đó độc quyền. Trên một ô, `grapheme()` mượn văn bản, `style()` đọc kiểu dáng, và `set_style` giữ nguyên vai trò cột của nó. Phép so sánh bằng giữa các ô có xét đến cả màu gạch chân.

Một `Frame` cấp cho các widget vùng vẽ của chúng và ghi nhận vị trí con trỏ được yêu cầu. Một `Viewport` có thể bao phủ toàn bộ thiết bị đầu cuối, dành riêng một số dòng nội tuyến (inline), hoặc chiếm một hình chữ nhật cố định. `Terminal.new()` mở thiết bị đầu cuối của tiến trình. Phương thức `draw` của nó kết xuất một khung hình và xả phần khác biệt giữa các bộ đệm. Backend phơi bày khả năng ẩn/hiện con trỏ, xóa màn hình và xả bộ đệm.

---

## Tầng 4 — bố cục {#layer-4-layout}

Khởi tạo một hình chữ nhật bằng `Rect.new(x, y, width, height)`. Gốc tọa độ của nó có dấu.
Đọc các kích thước không âm của nó bằng `width()` và `height()`.

```text
rect.area() -> Int              rect.contains(x, y) -> Bool
rect.left() / .right() / .top() / .bottom() -> Int
rect.is_empty() -> Bool         rect.centered(width, height) -> Rect
rect.intersection(&other) -> Rect               rect.union(&other) -> Rect
rect.inner(margin: Margin) -> Rect
// `split_horizontal` cắt tại MỘT vị trí và trả về CẶP hình chữ nhật — nó
// không phải bộ giải ràng buộc. Việc chia theo ràng buộc là `TermLayout`.
rect.split_horizontal(at: Int) -> (Rect, Rect)
rect.split_vertical(at: Int) -> (Rect, Rect)

type Margin is { top: Int, right: Int, bottom: Int, left: Int };   // thứ tự CSS
Margin.uniform(n) / .horizontal(n) / .vertical(n) / .symmetric(h, v)

// Kiểu này là `LayoutConstraint`. (`Constraint` là một kiểu khác trong
// core.database.) Không có `Fixed` — kích thước chính xác là `Length` — và
// `Fill` mang một TRỌNG SỐ thay vì đứng một mình.
type LayoutConstraint is
    | Length(Int)               // kích thước chính xác tính bằng ô
    | Min(Int) | Max(Int)
    | Percentage(Int)           // 0..=100
    | Ratio(Int, Int)           // tử số, mẫu số
    | Fill(Int);                // phần chia của phần còn lại, trọng số > 0

type Direction is Horizontal | Vertical;

// `Flex` là một KIỂU LIỆT KÊ — cách phân phối không gian trống — không phải builder.
type Flex is Start | Center | End | SpaceBetween | SpaceAround;

// `TermLayout` là thứ chia một Rect. `Fill` mang TRỌNG SỐ, `margin`
// nhận một bản ghi `Margin`, và `split` nhận Rect theo giá trị.
TermLayout.horizontal() / TermLayout.vertical() -> TermLayout
    .constraints(cs: List<LayoutConstraint>)
    .margin(m: Margin)          // { top, right, bottom, left }
    .flex(f: Flex) / .spacing(n)
    .split(area: Rect) -> List<Rect>

// Một bộ máy flexbox riêng biệt, cho mô hình CSS:
FlexLayout.row() / .column()
    .wrap(..) .justify(..) .align_items(..) .align_content(..) .gap(..)
    .compute(..)

type GridLayout is { ... };
type GridTrack is Fixed(Int) | Fr(Float) | MinMax(Int, Int) | Auto;

// Các track là đối số HÀM KHỞI TẠO, không phải builder, và kết quả là
// danh sách các hàng chứa Rect — không có kiểu `GridAreas`.
GridLayout.new(columns: List<GridTrack>, rows: List<GridTrack>) -> GridLayout
    .column_gap(n) / .row_gap(n) / .gap(n)
    .compute(&area: &Rect) -> List<List<Rect>>
```

---

## Tầng 5 — widget {#layer-5-widgets}

### Giao thức {#protocols}

```verum
// Từ core/term/widget/protocol.vr. Cả hai đều nhận `Rect` sở hữu và
// BUFFER — không phải `&mut Frame` — và giao thức có trạng thái cũng được gọi
// là `render`; không có `render_stateful`. Lưu ý kiểu receiver khác nhau:
// `Widget` mượn, `StatefulWidget` tiêu thụ.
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

### Widget nguyên thủy {#primitive-widgets}

```verum
Block.new()
```

| | |
|---|---|
| `.title("  Title  ")` |  |
| `.title_alignment(Alignment.Center)` | Left \| Center \| Right |
| `.borders(Borders.ALL)` | `Borders` là một TẬP BIT (BIT SET), không phải kiểu tổng: các hằng số là `NONE`, `TOP`, `RIGHT`, `BOTTOM`, `LEFT`, `ALL`, kết hợp bằng `.union(…)` |
| `.border_type(BorderType.Rounded)` | None \| Plain \| Rounded \| Double \| Thick \| Custom { chars } |
| `.border_style(Style.new().fg(Color.Cyan))` |  |
| `.padding(Margin.uniform(1))` |  |
| `.style(Style.new().bg(Color.TrueColor(Rgb.new(10, 10, 30))))` |  |
| `Paragraph.new()` | KHÔNG nhận đối số văn bản — văn bản được truyền qua builder |
| `.text([Line.raw("body"), Line.styled("hi", st)])` | `List<Line>` |
| `.block(Block.new().borders(Borders.ALL))` |  |
| `.alignment(Alignment.Left)` |  |
| `.wrap(Wrap.WordWrap)` | NoWrap \| WordWrap \| CharWrap |
| `.scroll((0, 0))` | độ lệch `(x, y)` |
| `.style(Style.new().fg(Color.White))` |  |
| `Line.from(spans)` | một dòng có định dạng kiểu dáng — hàm khởi tạo là `from`, và `Line.raw(text)` / `Line.styled(text, style)` tạo trực tiếp một dòng |
| `TextSpan.raw("text")` | một đoạn nội tuyến; dạng có kiểu dáng là `TextSpan.styled("text", Style.new().fg(Color.Red))` |

Kiểu span là `TextSpan`. `Span` trần không phải là nó, và không chỉ là một thứ khác
mà là tận hai thứ — đã kiểm chứng:

```
grep -rnE '^ *public type (Span|TextSpan)\b' core/ --include='*.vr'
# core/term/widget/paragraph.vr   TextSpan   <- cái bạn cần
# core/meta/span.vr               Span = MetaSpan   (vệ sinh macro)
# core/tracing/data.vr            Span              (một tracing span)
```

Do đó `Span.new(…)` viết theo lối suy đoán tương tự sẽ gắn vào bất kỳ kiểu nào trong hai kiểu kia
mà các lệnh `mount` của bạn đưa vào, mà không một lời cảnh báo.

### Widget tương tác {#interactive-widgets}

Mọi dòng dưới đây đều được đọc trực tiếp từ khối `implement` khai báo nó.
Ở những nơi trang tài liệu cũ từng mang một dạng trông có vẻ hợp lý, dạng thực tế được
ghi tên ngay bên cạnh — một builder chưa từng tồn tại đọc lên trông giống hệt một builder
thực sự.

```verum
// --- danh sách có thể chọn ------------------------------------------
type ListState is { selected: Maybe<Int>, offset: Int };
SelectableList.new(items)                 // items: List<Line>
    .block(Block.new())
    .highlight_style(Style.new().reversed())
    .highlight_symbol(">> ")
    .render(area, f.buffer, &mut state)

// --- bảng -----------------------------------------------------------
type TableState is { selected: Maybe<Int>, offset: Int };
// Độ rộng cột là đối số HÀM KHỞI TẠO, không phải builder `.widths(…)`,
// và các kiểu hàng/ô là `TableRow` / `TableCell`.
// `TableRow.new` nhận CÁC VĂN BẢN ô; `TableCell` dùng cho ô có kiểu dáng.
Table.new(rows, [LayoutConstraint.Length(8), LayoutConstraint.Fill(1)])
    .header(TableRow.new(["id", "name"]))
    .footer(TableRow.new(["", "2 rows"]))
    .column_spacing(1)
    .highlight_style(Style.new().bold())
    .highlight_spacing(HighlightSpacing.WhenSelected)

// --- cây ------------------------------------------------------------
type TreeState is {
    selected: Maybe<List<Int>>,   // đường dẫn tới nút đang chọn
    expanded: List<List<Int>>,    // đường dẫn của các nút đang mở rộng
    offset: Int,
};
Tree.new(items)                           // items: List<TreeItem<T>>
    .render(area, f.buffer, &mut state)

// --- trình đơn ------------------------------------------------------
// Trình đơn mặc định theo chiều dọc; hướng không phải là một tùy chọn. Tab ngang là
// `Tabs`.
Menu.new([
    MenuItem.new("New").shortcut("Ctrl+N"),
    MenuItem.separator(),
    MenuItem.new("Export").submenu([MenuItem.new("JSON")]),
])
    .highlight_style(Style.new().reversed())
    .shortcut_style(Style.new().dim())
    .render(area, f.buffer, &mut state)

// --- ô nhập văn bản -------------------------------------------------
// Trạng thái giữ `value` cùng CẶP con trỏ/mỏ neo — vùng chọn là
// khoảng giữa chúng, không phải một trường `Maybe<(Int, Int)>`.
type TextInputState is {
    value: Text, cursor: Int, anchor: Int, scroll_offset: Int,
    undo: List<InputSnapshot>, redo: List<InputSnapshot>, history_cap: Int,
};
TextInput.new()
    .placeholder("type…")
    .mask('*')                            // trường mật khẩu: che ký tự hiển thị
    .render(area, f.buffer, &mut state)

// --- thanh đo tiến độ (gauge) ---------------------------------------
// `.label` nhận một `TextSpan`; phiên bản văn bản thuần là `.label_text`.
TermGauge.new()
    .ratio(0.72)                          // 0.0..=1.0   (hoặc .percent(72))
    .label_text("72%")
    .gauge_style(Style.new().fg(Color.Green))

// --- thẻ (tabs) -----------------------------------------------------
Tabs.new(titles)                          // titles: List<Text>
    .select(current_index)
    .divider("|")

// --- thanh cuộn -----------------------------------------------------
type ScrollbarState is {
    content_length: Int, position: Int, viewport_length: Int,
};
// Hướng chọn HÀM KHỞI TẠO; không có `Scrollbar.new`.
Scrollbar.vertical()                      // hoặc Scrollbar.horizontal()
    .thumb_style(Style.new().fg(Color.DarkGrey))
    .no_arrows()
    .render(area, f.buffer, &mut state)

// --- canvas ---------------------------------------------------------
// Vẽ một đường chéo giữa hai góc đối diện. Cả hai điểm đầu cuối đều hiển thị.
let node = Heap.new(LineShape.new(-2.0, 10.0, 2.0, 20.0, Color.Green));
Canvas.new().mode(CanvasMode.Block).x_bounds(-2.0, 2.0).y_bounds(10.0, 20.0)
    .paint(node as Heap<dyn Shape>)

// --- sparkline / biểu đồ cột ----------------------------------------
Sparkline.new(values)                     // values: List<Float>
    .max(100.0)
    .style(Style.new().fg(Color.Green))

// Biểu đồ cột nhận các NHÓM cột; các tùy chỉnh từng cột nằm trên `Bar`.
BarChart.new([BarGroup.new([Bar.new(3.0).label("mon")])])
    .bar_width(3)
    .bar_gap(1)

// --- hộp thoại ------------------------------------------------------
// Phần thân là đối số hàm khởi tạo. Không có `.primary()` trên một
// nút: nút nào được tô sáng là việc của `DialogState`, và
// hai tùy chỉnh trên từng nút là `.style` và `.focused_style`.
Dialog.new("Delete this file?")
    .title("Confirm")
    .buttons([DialogButton.new("Cancel"), DialogButton.new("Delete")])
    .width_percent(40)
    .render(area, f.buffer, &mut state)    // state: DialogState

// --- vòng xoay chờ (spinner) / thông báo ----------------------------
// Tập khung hình là đối số hàm khởi tạo, và các tập đặt tên sẵn là
// CÁC HÀM: `SpinnerFrames.dots()`, hoặc dạng rút gọn `Spinner.dots()`.
Spinner.dots()                            // = Spinner.new(SpinnerFrames.dots())
    .label_text("working…")
    .style(Style.new().fg(Color.Yellow))

// Thông báo được tạo từ CẤP ĐỘ của nó: info / warning / error /
// success. Không có `Notification.new`.
Notification.warning("disk nearly full")
    .title("storage")
    .width(40)
    .render(area, f.buffer)
```

---

## Tầng 6 — khung ứng dụng {#layer-6-application-framework}

Vòng lặp kiến trúc Elm. Triển khai `Model` và chạy.

```verum
// Sao chép từ core/term/app/app.vr. Kiểu liên kết là `Msg`, không phải
// `Message`; `subscriptions` trả về MỘT `Subscription`, không phải danh sách; và
// đầu vào thiết bị đầu cuối đến qua `handle_event` thay vì qua một
// subscription. `init`, `handle_event`, `subscriptions` và `on_quit`
// đều có cài đặt mặc định — `update` và `view` là hai phương thức bạn bắt buộc phải viết.
type Model is protocol {
    type Msg;
    fn init(&self) -> Command<Self.Msg>;                   // mặc định
    fn update(&mut self, msg: Self.Msg) -> Command<Self.Msg>;
    fn view(&self, frame: &mut Frame);
    fn handle_event(&self, event: Event) -> Maybe<Self.Msg>;  // mặc định
    fn subscriptions(&self) -> Subscription<Self.Msg>;        // mặc định
    fn on_quit(&mut self);                                    // mặc định
}

type Command<Msg> is Noop | Perform(fn() -> Msg) | Async(...)
                   | Batch(...) | Sequence(...) | Tick(...) | Quit;
// HÀM TỰ DO, không phải hàm liên kết — `Command.none()` không tồn tại.
none()            perform(|| msg)        task(future)
batch(cmds)       sequence(cmds)         tick(delay, || msg)
quit()

type Subscription<Msg> is None | Interval(Duration, fn() -> Msg)
                   | Every(Duration, fn(Instant) -> Msg)
                   | Once(Duration, fn() -> Msg)
                   | StreamSub(Heap<dyn AppStream<Msg>>)
                   | Batch(List<Subscription<Msg>>);
// Cũng là hàm tự do. Được tái xuất từ `core.term.app` dưới các bí danh
// tại những nơi tên bị trùng với trình tạo Command cùng tên:
// `none` -> `sub_none`, `batch` -> `sub_batch`,
// `from_stream` -> `sub_from_stream`.
sub_none()        interval(period, || msg)      every(period, |at| msg)
once(delay, || msg)   sub_from_stream(stream)   sub_batch(subs)

// Phong bì của runtime bao quanh Msg của chính người dùng. Một model chỉ từng
// quan sát `Msg`; `AppMessage<Msg>` là thứ vòng lặp truyền qua lại.
type AppMessage<Msg> is User(Msg) | TermEvent(Event) | Tick(Instant) | Quit;

fn run<M: Model>(initial: M) -> IoResult<()>    
```

### Ví dụ {#example}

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

### Hộp thoại nhắc tương tác (không phải TUI) {#interactive-prompts-non-tui}

Các hộp thoại nhắc đồng bộ này đọc sự kiện phím từ đầu vào chuẩn. Trong hộp thoại
chọn lựa, Up và Down (hoặc `k` và `j`) cuộn vòng qua các tùy chọn. Space
bật/tắt một mục trong chế độ chọn nhiều. Enter chấp nhận chỉ mục đang được tô sáng
hoặc tập hợp các chỉ mục đã đánh dấu theo đúng thứ tự ban đầu của chúng.

Escape hủy thao tác. Một lựa chọn bị hủy hoặc rỗng trả về `Maybe.None` cho
`select` và một danh sách rỗng cho `multi_select`. Danh sách tùy chọn rỗng trả về
trước khi thiết bị đầu cuối mở ra. Trong hộp thoại xác nhận, Enter chấp nhận
câu trả lời mặc định `false`.

```verum
mount core.term.app.{confirm, select, multi_select, input, password};

confirm(message: Text)                        -> IoResult<Bool>
select(message: Text, options: &List<Text>)   -> IoResult<Maybe<Int>>
multi_select(message: Text, opts: &List<Text>) -> IoResult<List<Int>>
input(message: Text)                          -> IoResult<Text>
password(message: Text)                       -> IoResult<Text>
```

`core.shell.interactive` mang một họ thứ hai có cùng tên gọi và
không có lớp bọc `IoResult` — `confirm(prompt: &Text) -> Bool`,
`select<T: Clone>(prompt: &Text, options: &[(Text, T)]) -> T`,
`input_default`, `input_validated`, `input_required`. Chỉ mount một trong
hai; hình dạng giá trị trả về của chúng khác nhau.

### Bộ định tuyến và bảng lệnh — chưa phát hành {#router-and-command-palette-not-shipped}

:::caution{title="Chưa phát hành"}
`Router`, `Screen` và `CommandPalette` không thuộc khung
thiết bị đầu cuối. Đã kiểm tra:

```
grep -rlE '^ *(public )?type (App|Router|Screen|CommandPalette)\b' \
    core/term/ --include='*.vr' | wc -l          # 0
```

Ký tự `\b` đóng vai trò quyết định: thiếu nó thì mẫu cũng khớp luôn với
`public type AppMessage`, vốn CÓ được phát hành, và lệnh sẽ tự mâu thuẫn
với chính khung cảnh báo mà nó làm bằng chứng.

```
```

Phép tìm kiếm khai báo được giới hạn trong `core/term/`. Các mô-đun khác định nghĩa
các kiểu khác nhau có tên trùng lắp: `core/net/weft/router.vr` cung cấp
HTTP `Router`, và `core/cli/runtime.vr` cung cấp `App` dòng lệnh.
Không mô-đun nào cung cấp trình dựng điều hướng thiết bị đầu cuối hay bảng lệnh.

Bề mặt Tầng 6 được phát hành gồm năm lệnh tái xuất của
`core/term/app/mod.vr` — `grep '^public mount' core/term/app/mod.vr` —
và không có gì khác:

    Model, AppMessage, run, run_async          vòng lặp Elm ở trên
    Command  + none/perform/task/batch/sequence/tick/quit
    Subscription + none/interval/every/once/from_stream/batch
    confirm, select, input, multi_select, password
    SemanticZone, Politeness, write_semantic_zone

Một ứng dụng nhiều màn hình hiện nay là một `Model` duy nhất có trạng thái lưu giữ
màn hình hiện tại, cùng `handle_event` rẽ nhánh dựa trên trạng thái đó.
:::

### Vùng trợ năng {#accessibility-zones}

`write_semantic_zone` nhận TRÌNH GHI chuỗi thoát (escape writer) và một vùng — hai
đối số, không phải một khung hình và một vùng diện tích — và các vùng là vùng shell
OSC 133. Không có `Heading` và không có `ListItem`; thứ gần nhất là
`Region { role, label }`, mà phần khai báo đánh dấu là phần mở rộng
trong tương lai.

```verum
type SemanticZone is
    | Prompt                                  // OSC 133;A
    | CommandInput                            // OSC 133;B
    | CommandOutput                           // OSC 133;C
    | CommandEnd { exit_code: Int }           // OSC 133;D
    | Region { role: Text, label: Text }      // phần mở rộng tương lai
    | Live { politeness: Politeness };        // tương lai: vùng trực tiếp (live regions)

type Politeness is Off | Polite | Assertive;
```

Bề mặt — `core/term/app/accessibility.vr` viết receiver là
`&mut (dyn EscapeWriter)`:

```text
write_semantic_zone(writer: &mut (dyn EscapeWriter), zone: SemanticZone)
    -> IoResult<()>

// Các hàm rút gọn được đặt tên, cùng tệp:
mark_prompt_start(writer)     mark_command_input(writer)
```

Tầng kết xuất phát ra các điểm đánh dấu OSC 133 tuân thủ chuẩn mà
shell, trình ghép kênh đầu cuối và trình đọc màn hình có thể tiêu thụ.

---

## Các thành ngữ xuyên suốt {#cross-cutting-idioms}

### Kết xuất vi phân {#differential-rendering}

`Terminal.draw(|f| ...)` dựng một `Frame` mới, tính vi phân (diff) với
khung hình trước đó, và chỉ phát ra những ô bị thay đổi. Cho phép tạo hoạt ảnh mượt mà
không bị nhấp nháy.

### Kết hợp kiểu dáng {#style-composition}

Các kiểu dáng có tính cộng gộp — `Style.new().fg(Color.Red).bold()` xây dựng
tăng dần. `Style.reset()` xóa sạch mọi thiết lập.

### Bố cục đáp ứng {#responsive-layout}

```verum
let layout = if area.width() > 120 {
    TermLayout.horizontal().constraints(cs)
} else {
    TermLayout.vertical().constraints(cs)
};
```

---

## Xem thêm {#see-also}

- **[Bắt đầu → tham quan](/vi/docs/getting-started/tour)** — ví dụ TUI
  nhanh.
- **[async → luồng dữ liệu](/vi/docs/stdlib/async)** — các luồng sự kiện.
- **[sys → thiết bị đầu cuối thô](/vi/docs/stdlib/sys)** — termios / kqueue nền tảng.
