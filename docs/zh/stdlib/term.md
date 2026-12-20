---
sidebar_position: 4
title: term
description: "7 层 TUI 框架 —— 原始 I/O、事件、样式、渲染、布局、组件与应用程序。"
status: partial
locale: "zh"
canonicalId: "stdlib/term"
canonicalSha256: "83f294eaf5b02fe2"
slug: "/zh/docs/stdlib/term"
---

# `core.term` — 终端 / TUI 框架 {#core-term-terminal-tui-framework}

一个七层架构的 TUI 框架。每一层都独立自洽；高层是可选的，因此在需要时你可以随时下探到原始模式（raw mode）。

```
第 6 层  应用框架                 Model、run、Command、Subscription、提示器、OSC 133 区域
第 5 层  组件库                   Block、Paragraph、List、Table、Chart、Tree、Menu、Dialog、Spinner
第 4 层  布局引擎                 Rect、LayoutConstraint、TermLayout、Flex、FlexLayout、GridLayout
第 3 层  渲染引擎                 Cell、Buffer、Frame、DiffRender、Viewport、Terminal
第 2 层  样式与色彩               Color、Rgb、Hsl、Style、Theme、Modifier、ColorProfile
第 1 层  事件系统                 Event、KeyEvent、MouseEvent、InputParser、EventStream
第 0 层  原始终端 I/O             RawTerminal、TerminalMode、TerminalSize、EscapeWriter
```

---

## 第 0 层 — 原始终端 {#layer-0-raw-terminal}

使用 `RawTerminal` 的方法切换终端模式。`TerminalMode` 的字段仅限 `core.term.raw` 内部的后端模块访问。`TerminalSize` 以公共字段形式暴露单元格网格大小和可选的像素尺寸。

`Terminal.backend_mut()` 独占借用当前活动的后端。在 Linux 和 macOS 上它返回 `PosixTerminal` 引用；在 Windows 上它返回 `WindowsTerminal` 引用。这两种类型在各自的目标平台上均可通过 `core.term.raw` 和 `core.term` 获取。

Windows 构造函数会读取标准输入与标准输出的控制台模式。如果其中任一句柄被重定向，它会返回 `StreamError` 失败。输出是带缓冲的；如果在部分写入后刷新失败，重试刷新会从第一个未被确认的字节处恢复。

在 macOS 上，`core.term.raw.get_terminal_size(fd)` 读取该文件描述符的窗口尺寸。零值的像素尺寸会作为 `Maybe.None` 返回。无法报告窗口尺寸的描述符会返回 `StreamError`。

`core.term.raw.screen.query_cursor_position(fd)` 在 `fd` 上发送 DSR 请求并返回基于零的 `(row, column)` 坐标。调用前请先将终端置于原始模式。格式错误的完整响应会返回 `InvalidData`；不完整的响应会在 100 ms 后超时。

`core.term.raw.query_background_color(fd)` 在标准输出上发送 OSC 11，并在相同的超时期限内从 `fd` 读取回复。它接受 BEL 或 ST 终止符，并返回 `Maybe<QueryRgb>`。其公共字段 `r`、`g` 和 `b` 包含 8 位色彩分量。缺失或格式错误的回复会返回 `Maybe.None`。

```verum
public type TerminalSize is {
    public columns: Int,
    public rows: Int,
    public pixel_width: Maybe<Int>,
    public pixel_height: Maybe<Int>,
};

// 每种形状都是 BLINKING/STEADY 成对出现的 —— 没有裸 `Block`、
// `Line` 或 `Underline`，且第三对是 `Bar`，而非 `Line`。
type CursorShape is
    | BlinkingBlock     | SteadyBlock
    | BlinkingUnderline | SteadyUnderline
    | BlinkingBar       | SteadyBar;

type RawTerminal is { ... };
type EscapeWriter is { ... };

type ClearMode is
    | All            // 全屏                   (CSI 2 J)
    | Purge          // 屏幕 + 回滚缓冲区       (CSI 3 J)
    | AfterCursor    // 光标 → 屏幕末尾        (CSI 0 J)
    | BeforeCursor   // 屏幕开头 → 光标        (CSI 1 J)
    | CurrentLine    // 当前行                 (CSI 2 K)
    | UntilNewLine;  // 光标 → 行尾            (CSI 0 K)

type TermCapabilities is { ... };

// `RawTerminal` 是一个协议（`core/term/raw/mod.vr:112`，扩展自
// Read + Write），而不是由你直接构造的类型。`termios.vr` 和 `wincon.vr`
// 实现了该协议；你从平台层获取它的实例。
t.enable_raw_mode() -> IoResult<()>          t.disable_raw_mode() -> IoResult<()>
t.enter_alternate_screen() -> IoResult<()>   t.leave_alternate_screen() -> IoResult<()>
t.size() -> IoResult<TerminalSize>           t.is_tty() -> Bool

// 每种模式只有一个接收 Bool 的 setter —— 没有成对的 enable_/disable_。
t.set_mouse_capture(enable: Bool)   -> IoResult<()>
t.set_focus_events(enable: Bool)    -> IoResult<()>
t.set_bracketed_paste(enable: Bool) -> IoResult<()>
t.set_cursor_visible(visible: Bool) -> IoResult<()>
t.set_cursor_shape(shape: CursorShape) -> IoResult<()>

// EscapeWriter 扩展了 Write，负责处理光标移动与控制序列。
ew.write_sequence(sequence: Text)              -> IoResult<()>
ew.write_csi(params: List<Int>, final_byte: Byte) -> IoResult<()>
ew.write_osc(code: Int, data: Text)            -> IoResult<()>
ew.write_dcs(data: Text)                       -> IoResult<()>
ew.move_to(col: Int, row: Int)                 -> IoResult<()>
ew.clear(mode: ClearMode)                      -> IoResult<()>
ew.begin_sync()                                 ew.end_sync()
```

写入器会接管完整序列、CSI 参数列表或 OSC/DCS 载荷的所有权。后端可以在调用返回后缓冲这些值。在第 3 层请使用 `Style` 和渲染 `Buffer` 来组合样式。

当你需要底层控制或目标环境不受高层支持时，请使用第 0 层。

---

## 第 1 层 — 事件 {#layer-1-events}

```verum
type Event is
    | Key(KeyEvent)
    | Mouse(MouseEvent)
    | Resize(ResizeEvent)
    | Paste(Text)
    | FocusGained | FocusLost;

// 三个字段，不是四个 —— 没有 `state` 字段。
type KeyEvent is {
    code: KeyCode,
    modifiers: Modifiers,
    kind: KeyEventKind,
};

// 功能键变体是 `Fn`，而非 `F`；ESC 键是
// `Escape`，而非 `Esc`；且不存在 `Media(MediaKey)`。`Space` 和
// `KeypadBegin` 真实存在且此前被遗漏。
type KeyCode is
    | Char(Char)
    | Fn(Int)                            // F1–F35
    | Backspace | Enter | Tab | BackTab
    | Escape | Space | Delete | Insert
    | Left | Right | Up | Down
    | Home | End | PageUp | PageDown
    | CapsLock | NumLock | ScrollLock
    | PrintScreen | Pause | Menu
    | KeypadBegin                        // 关闭 NumLock 时的小键盘 5
    | Null;                              // Ctrl+Space 或 NUL 字节

type KeyEventKind is Press | Release | Repeat;

// `Modifiers` 是一个带有大写常量的位记录 —— 语言中
// 没有 `bitflags` 构造。
type Modifiers is { bits: UInt8 };
// Modifiers.SHIFT / .CTRL / .ALT / .SUPER / .HYPER / .META
// m.contains(flag) -> Bool     m.is_empty() -> Bool
type MouseEvent is { kind: MouseEventKind, column: Int, row: Int, modifiers: Modifiers };
type MouseEventKind is
    | Down(MouseButton) | Up(MouseButton) | Drag(MouseButton)
    | Moved | ScrollDown | ScrollUp | ScrollLeft | ScrollRight;
type MouseButton is Left | Right | Middle;
type ResizeEvent is { columns: Int, rows: Int };   // 是 `columns`，而非 `cols`

type InputParser is { ... };                      // ANSI 状态机
InputParser.new() -> InputParser
parser.feed(bytes: &[Byte]) -> List<Event>

type EventStream is { ... };
EventStream.new(...)   EventStream.stdin()
stream.read()          // 阻塞
stream.try_read()      // 非阻塞
stream.poll(...)       stream.drain_pending()      stream.reset()

// `next()` 位于异步版本上，且两者都没有
// `poll_with_timeout`。
type AsyncEventStream is { ... };
AsyncEventStream.new(...)   AsyncEventStream.stdin()   astream.next()
```

---

## 第 2 层 — 样式与色彩 {#layer-2-style-colour}

```verum
// 16 个 ANSI 颜色按 基础色/Dark 命名，而非 基础色/Light —— `DarkRed`
// 是 `Red` 的暗色版本，根本没有 `Light*` 系列。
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
    | Ansi256(Int)                  // 不是 `Indexed`，且参数为 Int 而非 UInt8
    | TrueColor(Rgb)                // 不是 `Rgb(Rgb)`
    | FromHsl(Hsl);                 // 不是 `Hsl(Hsl)`

type Rgb is { public r: UInt8, public g: UInt8, public b: UInt8 };
type Hsl is { public h: Float, public s: Float, public l: Float };
type Lab is { public l: Float, public a: Float, public b: Float };

// 解析方法位于 Rgb 上并返回 Maybe，而非 Result —— 没有
// `Color.from_hex` 和 `ColorError`。
Rgb.from_hex(hex: &Text) -> Maybe<Rgb>          // "#RRGGBB" 或 "RRGGBB"
hex(h: Text) -> Color                            // core.term.style.color_utils
Rgb.to_hsl() -> Hsl              Hsl.to_rgb() -> Rgb
Rgb.to_lab() -> Lab              adapt_color(color: Color, profile: ColorProfile) -> Color

type ColorProfile is NoColor | Base16 | Ansi256 | TrueColor;
// 配置文件需显式传入 `adapt_color`；core.term 中没有任何函数会
// 替你检测它 —— 不存在 `detect_color_profile`。
darken(color: Rgb, amount: Float) -> Rgb    lighten(color: Rgb, amount: Float) -> Rgb
lerp_color(a: Rgb, b: Rgb, t: Float) -> Rgb gradient(start: Rgb, end: Rgb, steps: Int) -> List<Rgb>

type Modifier is bitflags {
    Bold, Dim, Italic, Underline, SlowBlink, RapidBlink,
    Reversed, Hidden, CrossedOut,
};

// 两个 modifier 字段，不是一个。`Style` 是可打补丁的：`add_modifier`
// 表示补丁要开启的样式，`sub_modifier` 表示要关闭的样式，因此
// `.not_italic()` 可以被精确表达，而不是 API 中的漏洞。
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

## 第 3 层 — 渲染 {#layer-3-rendering}

`Buffer` 存储终端列。一个字素（grapheme）可能占用两列：第一个单元格保存其文本和样式，第二个单元格记录续接标记（continuation）。当两列均能落入目标区域和所请求的矩形内时，合并操作会同时复制这两列。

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

`render_line()` 返回 `" 界"`。对于一串字素，`Buffer.set_string` 会自动写入续接单元格并返回下一个列位置。在读取外部提供的坐标前，请先使用 `in_bounds(x, y)` 检查。`get` 借用单元格，而 `get_mut` 独占借用单元格。在单元格上，`grapheme()` 借用其文本，`style()` 读取样式，而 `set_style` 会保留其列角色。单元格相等性比较包含下划线颜色。

`Frame` 为组件提供绘制区域并记录请求的光标位置。`Viewport` 可以覆盖整个终端、保留若干内联行，或占据固定矩形区域。`Terminal.new()` 打开当前进程的终端，其 `draw` 方法负责渲染一帧并刷新前后缓冲区的差异部分。后端暴露了光标可见性、清屏和刷新控制。

---

## 第 4 层 — 布局 {#layer-4-layout}

使用 `Rect.new(x, y, width, height)` 构造矩形。其原点是有符号整数。使用 `width()` 和 `height()` 读取其非负尺寸。

```text
rect.area() -> Int              rect.contains(x, y) -> Bool
rect.left() / .right() / .top() / .bottom() -> Int
rect.is_empty() -> Bool         rect.centered(width, height) -> Rect
rect.intersection(&other) -> Rect               rect.union(&other) -> Rect
rect.inner(margin: Margin) -> Rect
// `split_horizontal` 在单个位置切分并返回一对矩形 —— 它不是
// 约束求解器。按约束切分应使用 `TermLayout`。
rect.split_horizontal(at: Int) -> (Rect, Rect)
rect.split_vertical(at: Int) -> (Rect, Rect)

type Margin is { top: Int, right: Int, bottom: Int, left: Int };   // CSS 顺序
Margin.uniform(n) / .horizontal(n) / .vertical(n) / .symmetric(h, v)

// 类型名是 `LayoutConstraint`。（`Constraint` 是 core.database 中的
// 另一个类型。）没有 `Fixed` —— 固定尺寸是 `Length` —— 且
// `Fill` 携带权重参数，而不是无参变体。
type LayoutConstraint is
    | Length(Int)               // 精确单元格尺寸
    | Min(Int) | Max(Int)
    | Percentage(Int)           // 0..=100
    | Ratio(Int, Int)           // 分子, 分母
    | Fill(Int);                // 剩余空间份额，权重 > 0

type Direction is Horizontal | Vertical;

// `Flex` 是一个和类型 —— 控制空闲空间如何分配 —— 而非构建器。
type Flex is Start | Center | End | SpaceBetween | SpaceAround;

// `TermLayout` 才是切分 Rect 的工具。`Fill` 携带权重，`margin`
// 接收 `Margin` 记录，且 `split` 按值接收 Rect。
TermLayout.horizontal() / TermLayout.vertical() -> TermLayout
    .constraints(cs: List<LayoutConstraint>)
    .margin(m: Margin)          // { top, right, bottom, left }
    .flex(f: Flex) / .spacing(n)
    .split(area: Rect) -> List<Rect>

// 独立的 flexbox 引擎，用于 CSS 模型：
FlexLayout.row() / .column()
    .wrap(..) .justify(..) .align_items(..) .align_content(..) .gap(..)
    .compute(..)

type GridLayout is { ... };
type GridTrack is Fixed(Int) | Fr(Float) | MinMax(Int, Int) | Auto;

// 轨道是构造函数参数，而非构建器方法，且结果是
// 由 Rect 组成的行列表 —— 没有 `GridAreas` 类型。
GridLayout.new(columns: List<GridTrack>, rows: List<GridTrack>) -> GridLayout
    .column_gap(n) / .row_gap(n) / .gap(n)
    .compute(&area: &Rect) -> List<List<Rect>>
```

---

## 第 5 层 — 组件 {#layer-5-widgets}

### 协议 {#protocols}

```verum
// 摘自 core/term/widget/protocol.vr。两者都接收拥有的 `Rect` 和
// BUFFER —— 而非 `&mut Frame` —— 且有状态组件的方法也叫
// `render`；不存在 `render_stateful`。注意接收者不同：
// `Widget` 借用自身，`StatefulWidget` 消耗自身。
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

### 基础组件 {#primitive-widgets}

```verum
Block.new()
```

| | |
|---|---|
| `.title("  Title  ")` |  |
| `.title_alignment(Alignment.Center)` | Left \| Center \| Right |
| `.borders(Borders.ALL)` | `Borders` 是位集合，而非和类型：常量有 `NONE`、`TOP`、`RIGHT`、`BOTTOM`、`LEFT`、`ALL`，可通过 `.union(…)` 组合 |
| `.border_type(BorderType.Rounded)` | None \| Plain \| Rounded \| Double \| Thick \| Custom { chars } |
| `.border_style(Style.new().fg(Color.Cyan))` |  |
| `.padding(Margin.uniform(1))` |  |
| `.style(Style.new().bg(Color.TrueColor(Rgb.new(10, 10, 30))))` |  |
| `Paragraph.new()` | 不接收文本参数 —— 文本通过构建器设置 |
| `.text([Line.raw("body"), Line.styled("hi", st)])` | `List<Line>` |
| `.block(Block.new().borders(Borders.ALL))` |  |
| `.alignment(Alignment.Left)` |  |
| `.wrap(Wrap.WordWrap)` | NoWrap \| WordWrap \| CharWrap |
| `.scroll((0, 0))` | `(x, y)` 偏移量 |
| `.style(Style.new().fg(Color.White))` |  |
| `Line.from(spans)` | 单行带样式文本 —— 构造器为 `from`，`Line.raw(text)` / `Line.styled(text, style)` 可直接构建 |
| `TextSpan.raw("text")` | 行内片段；带样式的形式为 `TextSpan.styled("text", Style.new().fg(Color.Red))` |

文本片段的类型是 `TextSpan`。裸写 `Span` 并非它，而且不只是另一种东西，而是两种——已核实：

```
grep -rnE '^ *public type (Span|TextSpan)\b' core/ --include='*.vr'
# core/term/widget/paragraph.vr   TextSpan   <- 你需要的是这个
# core/meta/span.vr               Span = MetaSpan   （宏卫生性）
# core/tracing/data.vr            Span              （链路追踪 span）
```

因此，凭直觉写下的 `Span.new(…)` 会静默绑定到你所引入的另外两者之一，而不会有任何报错提示。

### 交互式组件 {#interactive-widgets}

下面每一行代码均直接对照声明它的 `implement` 块核对过。当旧版文档出现看似合理的写法时，真实形式已并列标出——一个从未存在过的构建器方法读起来往往和真实存在的一样自然。

```verum
// --- 可选择列表 ------------------------------------------------------
type ListState is { selected: Maybe<Int>, offset: Int };
SelectableList.new(items)                 // items: List<Line>
    .block(Block.new())
    .highlight_style(Style.new().reversed())
    .highlight_symbol(">> ")
    .render(area, f.buffer, &mut state)

// --- 表格 ------------------------------------------------------------
type TableState is { selected: Maybe<Int>, offset: Int };
// 列宽是构造函数参数，而非 `.widths(…)` 构建器方法，
// 且行/单元格类型为 `TableRow` / `TableCell`。
// `TableRow.new` 接收单元格文本列表；`TableCell` 用于带样式单元格。
Table.new(rows, [LayoutConstraint.Length(8), LayoutConstraint.Fill(1)])
    .header(TableRow.new(["id", "name"]))
    .footer(TableRow.new(["", "2 rows"]))
    .column_spacing(1)
    .highlight_style(Style.new().bold())
    .highlight_spacing(HighlightSpacing.WhenSelected)

// --- 树形视图 --------------------------------------------------------
type TreeState is {
    selected: Maybe<List<Int>>,   // 指向选中节点的路径
    expanded: List<List<Int>>,    // 已展开节点的路径列表
    offset: Int,
};
Tree.new(items)                           // items: List<TreeItem<T>>
    .render(area, f.buffer, &mut state)

// --- 菜单 ------------------------------------------------------------
// Menu 是垂直排列的；方向不可配置。水平标签页请使用 `Tabs`。
Menu.new([
    MenuItem.new("New").shortcut("Ctrl+N"),
    MenuItem.separator(),
    MenuItem.new("Export").submenu([MenuItem.new("JSON")]),
])
    .highlight_style(Style.new().reversed())
    .shortcut_style(Style.new().dim())
    .render(area, f.buffer, &mut state)

// --- 文本输入框 ------------------------------------------------------
// 状态保留 `value` 以及一对 cursor/anchor —— 选区是
// 两者之间的跨度，而不是 `Maybe<(Int, Int)>` 字段。
type TextInputState is {
    value: Text, cursor: Int, anchor: Int, scroll_offset: Int,
    undo: List<InputSnapshot>, redo: List<InputSnapshot>, history_cap: Int,
};
TextInput.new()
    .placeholder("type…")
    .mask('*')                            // 密码框：遮罩显示字符
    .render(area, f.buffer, &mut state)

// --- 进度条 ----------------------------------------------------------
// `.label` 接收 `TextSpan`；纯文本形式为 `.label_text`。
TermGauge.new()
    .ratio(0.72)                          // 0.0..=1.0   （或使用 .percent(72)）
    .label_text("72%")
    .gauge_style(Style.new().fg(Color.Green))

// --- 标签页 ----------------------------------------------------------
Tabs.new(titles)                          // titles: List<Text>
    .select(current_index)
    .divider("|")

// --- 滚动条 ----------------------------------------------------------
type ScrollbarState is {
    content_length: Int, position: Int, viewport_length: Int,
};
// 方向决定了构造函数；没有 `Scrollbar.new`。
Scrollbar.vertical()                      // 或 Scrollbar.horizontal()
    .thumb_style(Style.new().fg(Color.DarkGrey))
    .no_arrows()
    .render(area, f.buffer, &mut state)

// --- 画布 ------------------------------------------------------------
// 在对角之间绘制一条斜线。两个端点均可见。
let node = Heap.new(LineShape.new(-2.0, 10.0, 2.0, 20.0, Color.Green));
Canvas.new().mode(CanvasMode.Block).x_bounds(-2.0, 2.0).y_bounds(10.0, 20.0)
    .paint(node as Heap<dyn Shape>)

// --- 迷你折线图 / 柱状图 ---------------------------------------------
Sparkline.new(values)                     // values: List<Float>
    .max(100.0)
    .style(Style.new().fg(Color.Green))

// 柱状图接收柱组（GROUPS of bars）；单柱属性设置在 `Bar` 上。
BarChart.new([BarGroup.new([Bar.new(3.0).label("mon")])])
    .bar_width(3)
    .bar_gap(1)

// --- 对话框 ----------------------------------------------------------
// 正文是构造函数参数。按钮上没有 `.primary()`：
// 哪个按钮高亮由 `DialogState` 决定，每个按钮的两个样式旋钮
// 分别是 `.style` 和 `.focused_style`。
Dialog.new("Delete this file?")
    .title("Confirm")
    .buttons([DialogButton.new("Cancel"), DialogButton.new("Delete")])
    .width_percent(40)
    .render(area, f.buffer, &mut state)    // state: DialogState

// --- 加载指示器 / 通知 -----------------------------------------------
// 帧集是构造函数参数，具名帧集是函数：
// `SpinnerFrames.dots()`，或简写 `Spinner.dots()`。
Spinner.dots()                            // = Spinner.new(SpinnerFrames.dots())
    .label_text("working…")
    .style(Style.new().fg(Color.Yellow))

// 通知按其级别构建：info / warning / error / success。
// 没有 `Notification.new`。
Notification.warning("disk nearly full")
    .title("storage")
    .width(40)
    .render(area, f.buffer)
```

---

## 第 6 层 — 应用框架 {#layer-6-application-framework}

Elm 架构循环。实现 `Model` 并运行即可。

```verum
// 复制自 core/term/app/app.vr。关联类型名为 `Msg`，而非
// `Message`；`subscriptions` 返回单个 `Subscription`，而非列表；且
// 终端输入通过 `handle_event` 到达，而非通过订阅到达。
// `init`、`handle_event`、`subscriptions` 和 `on_quit` 都有默认实现 ——
// `update` 和 `view` 是你必须编写的两个方法。
type Model is protocol {
    type Msg;
    fn init(&self) -> Command<Self.Msg>;                   // 默认实现
    fn update(&mut self, msg: Self.Msg) -> Command<Self.Msg>;
    fn view(&self, frame: &mut Frame);
    fn handle_event(&self, event: Event) -> Maybe<Self.Msg>;  // 默认实现
    fn subscriptions(&self) -> Subscription<Self.Msg>;        // 默认实现
    fn on_quit(&mut self);                                    // 默认实现
}

type Command<Msg> is Noop | Perform(fn() -> Msg) | Async(...)
                   | Batch(...) | Sequence(...) | Tick(...) | Quit;
// 自由函数，而非关联函数 —— `Command.none()` 不存在。
none()            perform(|| msg)        task(future)
batch(cmds)       sequence(cmds)         tick(delay, || msg)
quit()

type Subscription<Msg> is None | Interval(Duration, fn() -> Msg)
                   | Every(Duration, fn(Instant) -> Msg)
                   | Once(Duration, fn() -> Msg)
                   | StreamSub(Heap<dyn AppStream<Msg>>)
                   | Batch(List<Subscription<Msg>>);
// 同样是自由函数。从 `core.term.app` 重导出时，凡是会与同名
// Command 构建器冲突的名称均使用了别名：
// `none` -> `sub_none`，`batch` -> `sub_batch`，`from_stream` -> `sub_from_stream`。
sub_none()        interval(period, || msg)      every(period, |at| msg)
once(delay, || msg)   sub_from_stream(stream)   sub_batch(subs)

// 运行时在用户自定义 Msg 外层包裹的信封类型。模型本身永远只观测到
// `Msg`；`AppMessage<Msg>` 是事件循环内部流转的消息。
type AppMessage<Msg> is User(Msg) | TermEvent(Event) | Tick(Instant) | Quit;

fn run<M: Model>(initial: M) -> IoResult<()>    
```

### 示例 {#example}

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

### 交互式提示（非 TUI） {#interactive-prompts-non-tui}

这些同步提示器直接从标准输入读取按键事件。在选择提示器中，方向键上和下（或 `k` 与 `j`）会在选项间循环切换。空格键用于切换多选中的某一项。回车键确认当前高亮索引，或按原始顺序返回已勾选的索引集合。

按 Escape 取消。取消选择或空选择时，`select` 返回 `Maybe.None`，`multi_select` 返回空列表。传入空的选项列表会在打开终端之前直接返回。在确认提示器中，直接按回车键会接受默认答案 `false`。

```verum
mount core.term.app.{confirm, select, multi_select, input, password};

confirm(message: Text)                        -> IoResult<Bool>
select(message: Text, options: &List<Text>)   -> IoResult<Maybe<Int>>
multi_select(message: Text, opts: &List<Text>) -> IoResult<List<Int>>
input(message: Text)                          -> IoResult<Text>
password(message: Text)                       -> IoResult<Text>
```

`core.shell.interactive` 提供了另一组同名函数，但不带 `IoResult` 包装——包括 `confirm(prompt: &Text) -> Bool`、`select<T: Clone>(prompt: &Text, options: &[(Text, T)]) -> T`、`input_default`、`input_validated`、`input_required`。请择一引入；两者的返回形态不同。

### 路由与命令面板 —— 尚未发布 {#router-and-command-palette-not-shipped}

:::caution{title="尚未发布"}
`Router`、`Screen` 和 `CommandPalette` 并不属于当前终端框架的一部分。已核实：

```
grep -rlE '^ *(public )?type (App|Router|Screen|CommandPalette)\b' \
    core/term/ --include='*.vr' | wc -l          # 0
```

这里的 `\b` 边界至关重要：如果不加 `\b`，该正则还会匹配到确实已发布的 `public type AppMessage`，从而使命令输出与本提示框的结论自相矛盾。

```
```

该声明检索仅限于 `core/term/` 目录。其他模块定义了名称重叠的不同类型：`core/net/weft/router.vr` 提供了 HTTP `Router`，而 `core/cli/runtime.vr` 提供了命令行 `App`。两者均不提供终端页面导航或命令面板构建器。

已发布的第 6 层对外接口就是 `core/term/app/mod.vr` 中的五组重导出——即 `grep '^public mount' core/term/app/mod.vr` 的结果——别无其他：

    Model, AppMessage, run, run_async          上述 Elm 循环
    Command  + none/perform/task/batch/sequence/tick/quit
    Subscription + none/interval/every/once/from_stream/batch
    confirm, select, input, multi_select, password
    SemanticZone, Politeness, write_semantic_zone

目前编写多页面应用的方式是定义一个 `Model`，在其状态中保存当前页面，并由 `handle_event` 根据当前页面进行分发。
:::

### 无障碍区域 {#accessibility-zones}

`write_semantic_zone` 接收转义写入器（`writer`）与一个区域（`zone`）——共两个参数，而非帧和区域矩形——且这些区域对应 OSC 133 shell 区域。目前没有 `Heading` 或 `ListItem`；最接近的变体是 `Region { role, label }`，其声明处已标注为未来扩展。

```verum
type SemanticZone is
    | Prompt                                  // OSC 133;A
    | CommandInput                            // OSC 133;B
    | CommandOutput                           // OSC 133;C
    | CommandEnd { exit_code: Int }           // OSC 133;D
    | Region { role: Text, label: Text }      // 未来扩展
    | Live { politeness: Politeness };        // 未来扩展：实时区域

type Politeness is Off | Polite | Assertive;
```

`core/term/app/accessibility.vr` 中将接收者拼写为 `&mut (dyn EscapeWriter)`：

```text
write_semantic_zone(writer: &mut (dyn EscapeWriter), zone: SemanticZone)
    -> IoResult<()>

// 同一文件中的具名简写函数：
mark_prompt_start(writer)     mark_command_input(writer)
```

渲染层会输出符合标准的 OSC 133 标记，供 shell、终端复用器以及屏幕阅读器消费。

---

## 横切惯用法 {#cross-cutting-idioms}

### 差分渲染 {#differential-rendering}

`Terminal.draw(|f| ...)` 会构建一个新的 `Frame`，与上一帧做差分对比，并仅输出发生变化的单元格，从而实现无闪烁的流畅动画。

### 样式组合 {#style-composition}

样式是可叠加的——`Style.new().fg(Color.Red).bold()` 支持增量构建。`Style.reset()` 清除所有样式设置。

### 响应式布局 {#responsive-layout}

```verum
let layout = if area.width() > 120 {
    TermLayout.horizontal().constraints(cs)
} else {
    TermLayout.vertical().constraints(cs)
};
```

---

## 另请参阅 {#see-also}

- **[快速入门 → 导览](/zh/docs/getting-started/tour)** — 快速 TUI 示例。
- **[async → 流](/zh/docs/stdlib/async)** — 事件流。
- **[sys → 原始终端](/zh/docs/stdlib/sys)** — 平台 termios / kqueue。
