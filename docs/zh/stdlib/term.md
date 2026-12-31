---
sidebar_position: 4
title: "term（终端 / TUI 框架）"
description: "七层 TUI 框架 —— 原始终端 I/O、ANSI 事件、自适应色彩与样式、双缓冲渲染、约束/弹性/网格布局、19 种组件以及 Elm 架构运行时。"
status: partial
status_detail: "解释器一致性测试已通过 core-tests/term：raw/capabilities 与 app/accessibility 为 complete，app/command 为 stable，raw/{clipboard, cursor, escape, mod}、全部 style/* 子模块、全部 event/* 子模块（keys、mouse、parser、source、stream、types）、全部 layout/* 子模块、全部 render/* 子模块（backend、buffer、cell、diff、frame、graphics、viewport）、app/{app, prompt, subscription} 以及全部组件套件（包括 canvas 与 widget/protocol）具备 partial 解释器覆盖；TTY/OS 后端 I/O（termios、wincon、screen）与原生 AOT 对等性另行跟踪。"
locale: "zh"
canonicalId: "stdlib/term"
canonicalSha256: "a5b1e0b0ad2939b2"
slug: "/zh/docs/stdlib/term"
---

# `core.term` — 终端 / TUI 框架 {#core-term-terminal-tui-framework}

`core.term` 是 Verum 的七层终端与 TUI 子系统（位于 `core/rings.toml` 的 **Ring 5 — domain**）。每一层都独立自洽，并向上层暴露协议供其消费，因此您既可以为 CLI 工具下探至第 0 层的原始模式（raw mode），也可以在第 6 层之上构建完整的交互式应用程序。

```text
第 6 层  应用框架     Model、run、run_async、Command、Subscription、交互提示、OSC 133 区域
第 5 层  组件库       19 种组件（Block、Paragraph、SelectableList、Table、TextArea、Dropdown、Split……）
第 4 层  布局引擎     Rect、LayoutConstraint、TermLayout、Flex、FlexLayout、GridLayout
第 3 层  渲染引擎     Cell、Buffer、Frame、flush_diff、Viewport、Terminal
第 2 层  样式与色彩   Color、Rgb、Hsl、Lab、Style、Theme、Modifier、ColorProfile
第 1 层  事件系统     Event、KeyEvent、MouseEvent、ResizeEvent、InputParser、EventStream
第 0 层  原始终端 I/O RawTerminal、TerminalMode、TerminalSize、EscapeWriter、TermCapabilities
```

## 选择 `core.term` 层级 {#choosing-a-term-layer}

| 目标 | 起始层级 | 核心类型 |
| --- | --- | --- |
| 带 Elm 风格状态循环的完整交互式 TUI 应用 | 第 6 层（`core.term.app`）+ 第 5 层（`core.term.widget`） | `Model`、`run`、`Command`、`Subscription`、`Block`、`Table`、`TextArea` |
| 离屏布局计算、单元格缓冲区与差异比对测试 | 第 4 层（`core.term.layout`）+ 第 3 层（`core.term.render`） | `Rect`、`TermLayout`、`FlexLayout`、`GridLayout`、`Buffer`、`flush_diff` |
| 带样式的 CLI 输出、主题与感知色彩适配 | 第 2 层（`core.term.style`） | `Color`、`Rgb`、`Style`、`Modifier`、`Theme`、`ColorProfile` |
| 底层 ANSI 转义序列、原始 TTY 模式或自定义输入解析 | 第 0 层（`core.term.raw`）+ 第 1 层（`core.term.event`） | `RawTerminal`、`EscapeWriter`、`InputParser`、`Event` |

## 快速开始 {#quick-start}

在不依赖实时 TTY 的情况下，拆分一个布局矩形、设置单元格样式属性并将文本写入离屏 `Buffer`：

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

## 第 0 层 — 原始终端（`core.term.raw`） {#layer-0-raw-terminal-core-term-raw}

`RawTerminal` 是扩展自 `Read + Write` 的协议，由 `PosixTerminal`（Linux/macOS）与 `WindowsTerminal`（Windows）实现。`Terminal.backend_mut()` 以独占方式借用当前活跃的后端。

- 在 Windows 上，构造 `WindowsTerminal` 会查询 stdin/stdout 控制台模式，如果任一句柄被重定向则返回 `StreamError`；带缓冲的写入在部分刷新（partial flush）后会从首个未确认字节处恢复。
- 在 Linux 和 macOS 上，`core.term.raw.get_terminal_size(fd)` 读取窗口网格大小（像素尺寸为零时返回 `Maybe.None`，不支持时返回 `StreamError`）。
- `core.term.raw.screen.query_cursor_position(fd)` 发送 DSR 并返回从零开始的 `(row, column)` 坐标（需要原始模式；格式错误的回复返回 `InvalidData`，100 ms 后超时）。
- `core.term.raw.query_background_color(fd)` 发送 OSC 11 并在相同的截止时间内返回 `Maybe<QueryRgb>`（`r`、`g`、`b` 8 位字段），支持 BEL 或 ST 终止符。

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
    | All            // 整个屏幕                (CSI 2 J)
    | Purge          // 屏幕与回滚缓冲区        (CSI 3 J)
    | AfterCursor    // 光标至末尾              (CSI 0 J)
    | BeforeCursor   // 开头至光标              (CSI 1 J)
    | CurrentLine    // 当前行                  (CSI 2 K)
    | UntilNewLine;  // 光标至行尾              (CSI 0 K)
```

| 协议 | 核心操作 |
| --- | --- |
| `RawTerminal` | `enable_raw_mode()`、`disable_raw_mode()`、`enter_alternate_screen()`、`leave_alternate_screen()`、`size() -> IoResult<TerminalSize>`、`is_tty() -> Bool`、`set_mouse_capture(Bool)`、`set_focus_events(Bool)`、`set_bracketed_paste(Bool)`、`set_cursor_visible(Bool)`、`set_cursor_shape(CursorShape)` |
| `EscapeWriter` | `write_sequence(Text)`、`write_csi(List<Int>, Byte)`、`write_osc(Int, Text)`、`write_dcs(Text)`、`move_to(Int, Int)`、`clear(ClearMode)`、`begin_sync()`、`end_sync()` |

`RawTerminal` 上的每个模式设置器都接收单个 `Bool` 参数，而不是拆分为成对的启用/禁用方法。`EscapeWriter` 接收拥有所有权的 `Text`/`List<Int>` 载荷，以便后端能够安全地缓冲转义序列。

---

## 第 1 层 — 事件（`core.term.event`） {#layer-1-events-core-term-event}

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
// 常量：Modifiers.NONE、.SHIFT、.CTRL、.ALT、.SUPER、.HYPER、.META
// 方法：m.contains(flag) -> Bool、m.is_empty() -> Bool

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
// 方法：r.columns() -> Int, r.rows() -> Int
```

### 解析与流式事件 {#parsing-and-streaming-events}

`InputParser` 是一个有状态的 ANSI/UTF-8 DFA 解析器。使用 `feed(&mut self, data: &[Byte]) -> Int` 喂入原始字节（返回新识别的事件计数），并通过 `next_event(&mut self) -> Maybe<Event>` 排空事件：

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

- **`EventStream`**：同步事件源（`EventStream.stdin()`、`read()`、`try_read()`、`poll(...)`、`drain_pending()`、`reset()`）。
- **`AsyncEventStream`**：异步事件源（`AsyncEventStream.stdin()`、`next()`）。

---

## 第 2 层 — 样式与色彩（`core.term.style`） {#layer-2-style-color-core-term-style}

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

- 十六进制颜色解析位于 `Rgb.from_hex(hex: &Text) -> Maybe<Rgb>`（另提供便捷函数 `core.term.style.color_utils.hex(h: Text) -> Color`）。
- 感知色彩自适应使用 `Rgb.to_lab()`、`Rgb.to_hsl()`、`Hsl.to_rgb()`、`adapt_color(color, profile)`、`darken`、`lighten`、`lerp_color` 与 `gradient`。

### `Modifier` 位域（`core.term.style.modifier`） {#modifier-bitfield-core-term-style-modifier}

`Modifier` 是一个 `UInt16` 位域记录，提供大写（`UPPERCASE`）SGR 常量及集合运算（`union`、`intersection`、`difference`、`symmetric_difference`、`contains`、`is_empty`、`insert`、`remove`）：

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

### `Style` 与 `Theme` {#style-and-theme}

`Style` 同时追踪 `add_modifier` 与 `sub_modifier`，使样式补丁既能启用属性也能清除属性：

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

使用 `Theme.dark()`、`Theme.light()` 或 `Theme.auto_detect(bg_color: Maybe<Rgb>)`。

---

## 第 3 层 — 渲染（`core.term.render`） {#layer-3-rendering-core-term-render}

`Buffer` 存储终端单元格，并追踪双宽字素的续接单元。合并缓冲区时，只要能容纳在目标矩形内，首单元与续接单元都会得到保留：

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

- `Buffer.set_string` 自动写入多列字素及其续接单元格，并返回下一列索引。索引不可信坐标前请先检查 `in_bounds(x, y)`。
- `Frame` 暴露 `size() -> Rect`、`width()`、`height()`、`render_widget(&mut self, widget: &(dyn Widget), area: Rect)`、`render_stateful_widget<W: StatefulWidget>(&mut self, widget: W, area: Rect, state: &mut W.State)`、`buffer_mut(&mut self) -> &mut Buffer` 与 `set_cursor(x, y)`。
- `Viewport` 可选择 `Fullscreen`、`Inline { height }` 或 `Fixed { area }`。`Terminal.new()` 打开终端，而 `draw` 将新帧与前缓冲区进行差分比较，并将输出包裹在同步输出（Mode 2026：`begin_sync()` / `end_sync()`）中。

---

## 第 4 层 — 布局（`core.term.layout`） {#layer-4-layout-core-term-layout}

三种互补的布局引擎均工作在 `Rect`（`Rect.new(x, y, width, height)`、`width()`、`height()`、`area()`、`inner(margin)`、`centered(w, h)`、`split_horizontal(at)`、`split_vertical(at)`）之上：

| 引擎 | 类型与构建器 | 适用场景 |
| --- | --- | --- |
| 约束求解器 | `TermLayout.{horizontal, vertical}`、`LayoutConstraint`（`Length`、`Min`、`Max`、`Percentage`、`Ratio`、`Fill(weight)`）、`Direction`、`Flex`、`Margin` | 经典的页眉/主体/页脚与按比例切分 |
| 弹性布局（Flexbox） | `FlexLayout.{row, column}`、`.wrap`、`.justify`、`.align_items`、`.align_content`、`.gap`、`.compute` | CSS Flexbox Level 1 换行与对齐 |
| 网格布局（Grid） | `GridLayout.new(columns, rows)`、`GridTrack`（`Fixed`、`Fr`、`MinMax`、`Auto`）、`.column_gap`、`.row_gap`、`.gap`、`.compute(&area)` -> `List<List<Rect>>` | 二维仪表盘与多窗格布局 |

从 `core.term` 重新导出的快捷函数：`header_body_footer`、`sidebar_main`、`centered`、`equal_columns`、`equal_rows`。

---

## 第 5 层 — 组件（`core.term.widget`） {#layer-5-widgets-core-term-widget}

### 协议 {#protocols}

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

注意：`Widget.render` 借用 `&self`，而 `StatefulWidget.render` 消耗 `self` 并连同 `&mut Self.State` 一起写入 `&mut Buffer`。在 `Model.view(&self, frame: &mut Frame)` 中，无状态组件请调用 `frame.render_widget(&widget, area)`，有状态组件请调用 `frame.render_stateful_widget(widget, area, &mut state)`（或在调用 `TermSplit.render_divider` 等自定义渲染辅助函数时，通过 `frame.buffer_mut()` 借用底层单元格网格）。

### 全部 19 种内置组件 {#all-19-built-in-widgets}

这 19 个组件结构体及其状态类型均同时从 `core.term.widget` 与 `core.term` 重新导出（包含四个简短别名：`TextSpan as Span`、`TableRow as Row`、`TermGauge as Gauge`、`TermSplit as Split`；完整名称 `TextSpan`、`TableRow`、`TermGauge` 位于各自的子模块中，而 `CanvasMode` 等配套枚举位于 `core.term.widget` 中）：

| 组件 | 状态类型 | 核心构建器与说明 |
| --- | --- | --- |
| `Block` | 无状态 | `Block.new().title(Text).title_alignment(Alignment).borders(Borders.ALL).border_type(BorderType.Rounded).border_style(Style).padding(Margin)` |
| `Paragraph` | 无状态 | `Paragraph.new().text(List<Line>).block(Block).alignment(Alignment).wrap(Wrap.WordWrap).scroll((x, y))`；行可通过 `Line.raw(Text)` / `Line.styled(Text, Style)` / `Line.from(List<TextSpan>)` 构建 |
| `SelectableList` | `ListState` | `SelectableList.new(items).block(Block).highlight_style(Style).highlight_symbol(">> ")` |
| `Table` | `TableState` | `Table.new(rows, widths).header(TableRow).footer(TableRow).column_spacing(Int).highlight_style(Style).highlight_spacing(HighlightSpacing)` |
| `TextInput` | `TextInputState` | `TextInput.new().placeholder(Text).mask('*')`，支持光标/锚点选区以及撤销/重做历史 |
| `TextArea` | `TextAreaState` | 多行编辑器：`TextArea.new().block(Block).line_numbers(true).wrap(WrapMode.WordWrap).tab_width(4)`，支持 `handle_key`、撤销/重做与复制/剪切/粘贴 |
| `Dropdown<T>` | `DropdownState` | 可搜索选择器：`Dropdown.new(items, label_fn).placeholder(Text).searchable(true).max_visible(8)`，配合 `DropdownState.handle_key(&dropdown, ke)` |
| `Split`（`TermSplit`） | `SplitState` | 可调整大小的双窗格布局：`Split.horizontal()` / `Split.vertical()`、`.min_first(n).min_second(n).show_divider(true)`、`.layout(area, &state)` -> `(first, divider, second)`、`.render_divider(area, buf, &state)` |
| `Gauge`（`TermGauge`） | 无状态 | `TermGauge.new().ratio(0.72).label_text("72%").gauge_style(Style)` |
| `Tabs` | 无状态 | `Tabs.new(titles).select(index).divider("\|")` |
| `Scrollbar` | `ScrollbarState` | `Scrollbar.vertical()` / `Scrollbar.horizontal()`、`.thumb_style(Style).no_arrows()` |
| `Canvas` | 无状态 | `Canvas.new().mode(CanvasMode.Block).x_bounds(x0, x1).y_bounds(y0, y1).paint(shape)` |
| `Sparkline` | 无状态 | `Sparkline.new(values).max(100.0).style(Style)` |
| `BarChart` | 无状态 | `BarChart.new([BarGroup.new([Bar.new(3.0).label("mon")])]).bar_width(3).bar_gap(1)` |
| `Tree` | `TreeState` | 基于 `List<TreeItem<T>>` 的 `Tree.new(items)`，支持按路径展开/选中 |
| `Menu` | `MenuState` | 垂直菜单，支持 `MenuItem.new(label).shortcut(text)`、`MenuItem.separator()`、`.submenu(...)` |
| `Dialog` | `DialogState` | `Dialog.new(body).title(title).buttons([DialogButton.new("Cancel"), DialogButton.new("Delete")]).width_percent(40)` |
| `Spinner` | `SpinnerState` | `Spinner.dots()`（或 `Spinner.new(SpinnerFrames.dots())`）、`.label_text(text).style(Style)` |
| `Notification` | 无状态 | `Notification.info(msg)` / `.warning(msg)` / `.error(msg)` / `.success(msg)`、`.title(t).width(40)` |

:::note{title="名称消歧：TextSpan 与 Span"}
在 `core.term.widget.paragraph` 中，行内样式片段类型名为 `TextSpan`（在 `core.term.widget` 和 `core.term` 中被重导出为 `Span`）。由于 `core.tracing.data.Span` 也使用短名称 `Span`，因此在将 TUI 代码与追踪模块结合使用时，建议优先从 `core.term.widget.paragraph` 挂载 `TextSpan`。
:::

---

## 第 6 层 — 应用框架（`core.term.app`） {#layer-6-application-framework-core-term-app}

第 6 层实现了 Elm 架构（TEA）：`Model`、`Command<Msg>`、`Subscription<Msg>`、`run` / `run_async`、交互式提示以及 OSC 133 无障碍标记。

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

- **Command 构建器**（`core.term.app` 中的自由函数）：`none()`、`perform(f)`、`task(fut)`、`batch(cmds)`、`sequence(cmds)`、`tick(delay, f)`、`quit()`。
- **Subscription 构建器**（`core.term.app` 中的自由函数，与 `Command` 重名处配有别名）：`sub_none()`、`interval(period, f)`、`every(period, f)`、`once(delay, f)`、`sub_from_stream(stream)`、`sub_batch(subs)`。
- **入口点**：
  - `run<M: Model>(model: M) -> IoResult<()>` —— 同步入口，执行协作式轮询循环（使用 `noop_context()` 轮询 `AppPlan` 队列并配合同步 `EventStream`）。
  - `run_async<M: Model>(model: M) -> IoResult<()>` —— `async fn` 包装器，委托给同一同步轮询循环（当前会阻塞调用线程而不会让出给外层执行器）。

### 完整计数器示例 {#complete-counter-example}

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
    // 同步入口；在异步 main 内部请使用 `run_async(Counter { count: 0 }).await`。
    run(Counter { count: 0 })
}
```

### 交互式提示（非 TUI） {#interactive-prompts-non-tui}

`core.term.app` 中的同步提示从 stdin 读取按键事件（Up/Down 或 `k`/`j` 循环切换选项；在 `multi_select` 中按空格键切换选中；Enter 确认；Escape 取消并返回 `Maybe.None` 或空列表；选项为空时不打开终端直接返回）：

```verum
mount core.term.app.{confirm, select, multi_select, input, password};

// confirm(message: Text)                         -> IoResult<Bool>
// select(message: Text, options: &List<Text>)    -> IoResult<Maybe<Int>>
// multi_select(message: Text, opts: &List<Text>) -> IoResult<List<Int>>
// input(message: Text)                           -> IoResult<Text>
// password(message: Text)                        -> IoResult<Text>
```

`core.shell.interactive` 定义了另一套名称重叠但无 `IoResult` 包装器的交互家族——同一作用域中请仅挂载其中之一。

:::note{title="多屏幕应用"}
`core.term.app` 未内置专用的屏幕路由器或命令面板组件；请在您的 `Model` 状态中用和类型表示多屏幕导航，并在 `update`、`view` 和 `handle_event` 内部对其分支处理。
:::

### OSC 133 语义区域（`core.term.app.accessibility`） {#osc-133-semantic-zones-core-term-app-accessibility}

`core.term.app` 重新导出 `SemanticZone`、`Politeness` 以及 `write_semantic_zone(writer: &mut (dyn EscapeWriter), zone: SemanticZone) -> IoResult<()>`。四个便捷标记函数位于 `core.term.app.accessibility`：

| 辅助函数 | OSC 133 序列 | 含义 |
| --- | --- | --- |
| `mark_prompt_start(writer)` | `OSC 133;A` | 提示符开始（`SemanticZone.Prompt`） |
| `mark_command_input(writer)` | `OSC 133;B` | 命令输入开始（`SemanticZone.CommandInput`） |
| `mark_command_output(writer)` | `OSC 133;C` | 命令输出开始（`SemanticZone.CommandOutput`） |
| `mark_command_end(writer, exit_code)` | `OSC 133;D;<code>` | 命令完成（`SemanticZone.CommandEnd { exit_code }`） |

`SemanticZone` 还定义了 `Region { role: Text, label: Text }` 与 `Live { politeness: Politeness }`（`Off`、`Polite`、`Assertive`）。

---

## 状态 {#status}

| 子模块 | 状态 | 一致性套件 |
| --- | --- | --- |
| `core.term.raw.capabilities` | **complete** | [core-tests/term/raw/capabilities](https://github.com/verum-lang/verum/tree/main/core-tests/term/raw/capabilities) |
| `core.term.app.accessibility` | **complete** | [core-tests/term/app/accessibility](https://github.com/verum-lang/verum/tree/main/core-tests/term/app/accessibility) |
| `core.term.app.command` | **stable** | [core-tests/term/app/command](https://github.com/verum-lang/verum/tree/main/core-tests/term/app/command) |
| `core.term.raw.{clipboard, cursor, escape, mod}` | **partial** | [core-tests/term/raw](https://github.com/verum-lang/verum/tree/main/core-tests/term/raw) — 剪贴板 OSC 52、全部 12 种 ANSI 光标序列发射器、转义常量与原始终端类型 |
| `core.term.event`（`keys`、`mouse`、`parser`、`source`、`stream`、`types`） | **partial** | [core-tests/term/event](https://github.com/verum-lang/verum/tree/main/core-tests/term/event) |
| `core.term.style`（`color`、`color_utils`、`convert`、`hyperlink`、`modifier`、`profile`、`style`、`text_builder`、`theme`） | **partial** | [core-tests/term/style](https://github.com/verum-lang/verum/tree/main/core-tests/term/style) |
| `core.term.layout`（`constraint`、`rect`、`flex`、`grid`、`responsive`、`shortcuts`） | **partial** | [core-tests/term/layout](https://github.com/verum-lang/verum/tree/main/core-tests/term/layout) |
| `core.term.render`（`backend`、`buffer`、`cell`、`diff`、`frame`、`graphics`、`viewport`） | **partial** | [core-tests/term/render](https://github.com/verum-lang/verum/tree/main/core-tests/term/render) |
| `core.term.app.{app, prompt, subscription}` | **partial** | [core-tests/term/app](https://github.com/verum-lang/verum/tree/main/core-tests/term/app) — Elm `Model` 协议、`AppMessage`、提示交互与订阅 |
| `core.term.widget`（全部组件及 `protocol`：`barchart`、`block`、`canvas`、`dialog`、`dropdown`、`gauge`、`input`、`list`、`menu`、`notification`、`paragraph`、`protocol`、`scrollbar`、`sparkline`、`spinner`、`split`、`table`、`tabs`、`textarea`、`tree`） | **partial** | [core-tests/term/widget](https://github.com/verum-lang/verum/tree/main/core-tests/term/widget) |
| `core.term.raw.{screen, termios, wincon}` | **unverified** | 平台 TTY/WinCon I/O 适配器 — 需要交互式终端夹具 |

## 另见 {#see-also}

- [TUI 概览与阅读地图](/zh/docs/stdlib/term/overview) — 完整的多页指南、概念、实战示例与 API 参考。
- [API 参考 — 应用框架](/zh/docs/stdlib/term/reference/api-app)
- [API 参考 — 组件](/zh/docs/stdlib/term/reference/api-widgets)
- [与其他 TUI 框架的对比](/zh/docs/stdlib/term/comparisons)
- [`core.async`](/zh/docs/stdlib/async) — 支撑 `Command` 与 `Subscription` 的异步流和定时器。
- [`core.sys`](/zh/docs/stdlib/sys) — 第 0 层之下的平台 termios / WinCon 接口。
