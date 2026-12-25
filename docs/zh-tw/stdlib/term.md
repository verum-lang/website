---
sidebar_position: 4
title: "term — 終端機與 TUI 框架"
description: "七層式 TUI 框架 — 原始 I/O、事件、樣式、渲染、版面配置、小工具、應用程式。"
status: partial
locale: "zh-tw"
canonicalId: "stdlib/term"
canonicalSha256: "83f294eaf5b02fe2"
slug: "/zh-tw/docs/stdlib/term"
---

# `core.term` — 終端機／TUI 框架 {#core-term-terminal-tui-framework}

一個七層式的 TUI 框架。每一層皆獨立自足；較高層級為選用，因此你在需要時隨時可以降階至原始模式（raw mode）。

```
Layer 6  應用程式框架             Model、run、Command、Subscription、提示輸入、OSC 133 區域
Layer 5  小工具程式庫             Block、Paragraph、List、Table、Chart、Tree、Menu、Dialog、Spinner
Layer 4  版面配置引擎             Rect、LayoutConstraint、TermLayout、Flex、FlexLayout、GridLayout
Layer 3  渲染引擎                 Cell、Buffer、Frame、DiffRender、Viewport、Terminal
Layer 2  樣式與色彩               Color、Rgb、Hsl、Style、Theme、Modifier、ColorProfile
Layer 1  事件系統                 Event、KeyEvent、MouseEvent、InputParser、EventStream
Layer 0  原始終端機 I/O           RawTerminal、TerminalMode、TerminalSize、EscapeWriter
```

---

## Layer 0 — 原始終端機 {#layer-0-raw-terminal}

使用 `RawTerminal` 方法變更終端機模式。`TerminalMode` 的欄位僅限 `core.term.raw` 內的後端模組存取。`TerminalSize` 則將字元格網格與選填的像素尺寸公開為公開欄位。

`Terminal.backend_mut()` 會獨占借用作用中的後端。在 Linux 與 macOS 上，它會回傳 `PosixTerminal` 參考；在 Windows 上，它會回傳 `WindowsTerminal` 參考。這兩個型別皆可於各自目標平台的 `core.term.raw` 與 `core.term` 中取得。

Windows 建構函式會讀取標準輸入與標準輸出的主控台模式。如果任一控制代碼遭到重導向，它可能會以 `StreamError` 失敗。輸出會經過緩衝。如果排清（flush）在部分寫入後失敗，重試排清將會從第一個尚未確認的位元組接續執行。

在 macOS 上，`core.term.raw.get_terminal_size(fd)` 會讀取該檔案描述元的視窗大小。為零的像素尺寸會回傳為 `Maybe.None`。無法回報視窗大小的描述元則會回傳 `StreamError`。

`core.term.raw.screen.query_cursor_position(fd)` 會在 `fd` 上送出 DSR 請求並回傳以零為基準的 `(row, column)` 座標。呼叫前請先將終端機設為原始模式。格式錯誤的完整回應會回傳 `InvalidData`。不完整的回應會在 100 ms 後逾時。

`core.term.raw.query_background_color(fd)` 會在標準輸出上送出 OSC 11，並在相同期限內從 `fd` 讀取回覆。它接受 BEL 或 ST 終止符，並回傳 `Maybe<QueryRgb>`。公開欄位 `r`、`g` 與 `b` 包含 8 位元分量。缺少或格式錯誤的回覆會回傳 `Maybe.None`。

```verum
public type TerminalSize is {
    public columns: Int,
    public rows: Int,
    public pixel_width: Maybe<Int>,
    public pixel_height: Maybe<Int>,
};

// 每種形狀皆為 BLINKING/STEADY 成對變體 — 沒有單純的 `Block`、
// `Line` 或 `Underline`，且第三組是 `Bar`，而非 `Line`。
type CursorShape is
    | BlinkingBlock     | SteadyBlock
    | BlinkingUnderline | SteadyUnderline
    | BlinkingBar       | SteadyBar;

type RawTerminal is { ... };
type EscapeWriter is { ... };

type ClearMode is
    | All            // 整個畫面               (CSI 2 J)
    | Purge          // 畫面 + 捲動緩衝區      (CSI 3 J)
    | AfterCursor    // 游標 → 畫面結尾        (CSI 0 J)
    | BeforeCursor   // 開頭 → 游標            (CSI 1 J)
    | CurrentLine    // 該行                   (CSI 2 K)
    | UntilNewLine;  // 游標 → 行尾            (CSI 0 K)

type TermCapabilities is { ... };

// `RawTerminal` 是一個協定（`core/term/raw/mod.vr:112`，擴展
// Read + Write），而非可直接建構的型別。`termios.vr` 與 `wincon.vr`
// 實作了該協定；你可從平台層取得其實體。
t.enable_raw_mode() -> IoResult<()>          t.disable_raw_mode() -> IoResult<()>
t.enter_alternate_screen() -> IoResult<()>   t.leave_alternate_screen() -> IoResult<()>
t.size() -> IoResult<TerminalSize>           t.is_tty() -> Bool

// 每種模式僅有單一設定函式並接受 Bool — 不存在 enable_/disable_ 成對函式。
t.set_mouse_capture(enable: Bool)   -> IoResult<()>
t.set_focus_events(enable: Bool)    -> IoResult<()>
t.set_bracketed_paste(enable: Bool) -> IoResult<()>
t.set_cursor_visible(visible: Bool) -> IoResult<()>
t.set_cursor_shape(shape: CursorShape) -> IoResult<()>

// EscapeWriter 擴展了 Write，負責游標移動與控制序列。
ew.write_sequence(sequence: Text)              -> IoResult<()>
ew.write_csi(params: List<Int>, final_byte: Byte) -> IoResult<()>
ew.write_osc(code: Int, data: Text)            -> IoResult<()>
ew.write_dcs(data: Text)                       -> IoResult<()>
ew.move_to(col: Int, row: Int)                 -> IoResult<()>
ew.clear(mode: ClearMode)                      -> IoResult<()>
ew.begin_sync()                                 ew.end_sync()
```

寫入器會取得完整序列、CSI 參數清單或 OSC 與 DCS 酬載的所有權。後端可在呼叫後緩衝這些值。請在 Layer 3 使用 `Style` 與渲染 `Buffer` 來組合樣式。

當你需要底層控制，或目標環境不支援較高層級時，請使用 Layer 0。

---

## Layer 1 — 事件 {#layer-1-events}

```verum
type Event is
    | Key(KeyEvent)
    | Mouse(MouseEvent)
    | Resize(ResizeEvent)
    | Paste(Text)
    | FocusGained | FocusLost;

// 三個欄位，而非四個 — 沒有 `state`。
type KeyEvent is {
    code: KeyCode,
    modifiers: Modifiers,
    kind: KeyEventKind,
};

// 功能鍵變體為 `Fn`，而非 `F`；Esc 鍵為 `Escape`，而非 `Esc`；
// 且沒有 `Media(MediaKey)`。`Space` 與 `KeypadBegin` 為實際存在
// 但過去漏列的變體。
type KeyCode is
    | Char(Char)
    | Fn(Int)                            // F1–F35
    | Backspace | Enter | Tab | BackTab
    | Escape | Space | Delete | Insert
    | Left | Right | Up | Down
    | Home | End | PageUp | PageDown
    | CapsLock | NumLock | ScrollLock
    | PrintScreen | Pause | Menu
    | KeypadBegin                        // 關閉 NumLock 時的數字鍵盤 5
    | Null;                              // Ctrl+Space 或 NUL 位元組

type KeyEventKind is Press | Release | Repeat;

// `Modifiers` 是包含大寫常數的位元記錄 — 語言中沒有 `bitflags` 建構語法。
type Modifiers is { bits: UInt8 };
// Modifiers.SHIFT / .CTRL / .ALT / .SUPER / .HYPER / .META
// m.contains(flag) -> Bool     m.is_empty() -> Bool
type MouseEvent is { kind: MouseEventKind, column: Int, row: Int, modifiers: Modifiers };
type MouseEventKind is
    | Down(MouseButton) | Up(MouseButton) | Drag(MouseButton)
    | Moved | ScrollDown | ScrollUp | ScrollLeft | ScrollRight;
type MouseButton is Left | Right | Middle;
type ResizeEvent is { columns: Int, rows: Int };   // 是 `columns`，而非 `cols`

type InputParser is { ... };                      // ANSI 有限狀態機
InputParser.new() -> InputParser
parser.feed(bytes: &[Byte]) -> List<Event>

type EventStream is { ... };
EventStream.new(...)   EventStream.stdin()
stream.read()          // 阻塞讀取
stream.try_read()      // 非阻塞讀取
stream.poll(...)       stream.drain_pending()      stream.reset()

// `next()` 位於非同步版本上，且兩者皆無 `poll_with_timeout`。
type AsyncEventStream is { ... };
AsyncEventStream.new(...)   AsyncEventStream.stdin()   astream.next()
```

---

## Layer 2 — 樣式與色彩 {#layer-2-style-colour}

```verum
// 16 種 ANSI 色彩以 base/Dark 命名，而非 base/Light — `DarkRed`
// 是 `Red` 的暗色半部，且完全沒有 `Light*` 系列。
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
    | Ansi256(Int)                  // 非 `Indexed`，且為 Int 而非 UInt8
    | TrueColor(Rgb)                // 非 `Rgb(Rgb)`
    | FromHsl(Hsl);                 // 非 `Hsl(Hsl)`

type Rgb is { public r: UInt8, public g: UInt8, public b: UInt8 };
type Hsl is { public h: Float, public s: Float, public l: Float };
type Lab is { public l: Float, public a: Float, public b: Float };

// 解析位於 Rgb 上並回傳 Maybe 而非 Result — 沒有
// `Color.from_hex` 也沒有 `ColorError`。
Rgb.from_hex(hex: &Text) -> Maybe<Rgb>          // "#RRGGBB" 或 "RRGGBB"
hex(h: Text) -> Color                            // core.term.style.color_utils
Rgb.to_hsl() -> Hsl              Hsl.to_rgb() -> Rgb
Rgb.to_lab() -> Lab              adapt_color(color: Color, profile: ColorProfile) -> Color

type ColorProfile is NoColor | Base16 | Ansi256 | TrueColor;
// 設定檔是傳入 `adapt_color` 的參數；`core.term` 中沒有任何函式會替你
// 偵測設定檔 — 並不存在 `detect_color_profile`。
darken(color: Rgb, amount: Float) -> Rgb    lighten(color: Rgb, amount: Float) -> Rgb
lerp_color(a: Rgb, b: Rgb, t: Float) -> Rgb gradient(start: Rgb, end: Rgb, steps: Int) -> List<Rgb>

type Modifier is bitflags {
    Bold, Dim, Italic, Underline, SlowBlink, RapidBlink,
    Reversed, Hidden, CrossedOut,
};

// 兩個修飾符欄位，而非一個。`Style` 支援修補（patchable）：`add_modifier`
// 表示修補要開啟的項目，而 `sub_modifier` 表示要關閉的項目，
// 因此 `.not_italic()` 可直接表達而不會在 API 中留下缺口。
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

## Layer 3 — 渲染 {#layer-3-rendering}

`Buffer` 儲存終端機欄位。一個字形叢集（grapheme）可能會佔用兩個欄位。第一個儲存格保存其文字與樣式，第二個儲存格則記錄接續標記（continuation）。當兩者都能放進目標緩衝區與所請求的矩形內時，合併操作會一併複製這兩個欄位。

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

`render_line()` 會回傳 `" 界"`。對於字形叢集字串，`Buffer.set_string` 會自動寫入接續儲存格並回傳下一個欄位索引。讀取外部提供的座標前，請先使用 `in_bounds(x, y)`。`get` 會借用儲存格，而 `get_mut` 會獨占借用它。在儲存格上，`grapheme()` 會借用文字、`style()` 會讀取樣式，且 `set_style` 會保留其欄位角色。儲存格的相等性比較包含底線色彩。

`Frame` 會提供小工具繪製區域並記錄請求的游標位置。`Viewport` 可覆蓋整個終端機、保留一定數量的行內列（inline rows），或佔據固定矩形。`Terminal.new()` 會開啟行程的終端機，其 `draw` 方法會渲染一個影格並排清緩衝區之間的差異。後端公開了游標可見性、清除與排清功能。

---

## Layer 4 — 版面配置 {#layer-4-layout}

使用 `Rect.new(x, y, width, height)` 建構矩形。其原點為有號數。請使用 `width()` 與 `height()` 讀取其非負尺寸。

```text
rect.area() -> Int              rect.contains(x, y) -> Bool
rect.left() / .right() / .top() / .bottom() -> Int
rect.is_empty() -> Bool         rect.centered(width, height) -> Rect
rect.intersection(&other) -> Rect               rect.union(&other) -> Rect
rect.inner(margin: Margin) -> Rect
// `split_horizontal` 會在單一位置裁切並回傳該組配對 — 它並不是
// 約束求解器。依據約束進行分割請使用 `TermLayout`。
rect.split_horizontal(at: Int) -> (Rect, Rect)
rect.split_vertical(at: Int) -> (Rect, Rect)

type Margin is { top: Int, right: Int, bottom: Int, left: Int };   // CSS 順序
Margin.uniform(n) / .horizontal(n) / .vertical(n) / .symmetric(h, v)

// 此型別為 `LayoutConstraint`。（`Constraint` 是 core.database 中的
// 另一個型別。）這裡沒有 `Fixed` — 精確大小為 `Length` — 且
// `Fill` 攜帶一個權重（WEIGHT）而非單獨存在。
type LayoutConstraint is
    | Length(Int)               // 以字元格為單位的精確大小
    | Min(Int) | Max(Int)
    | Percentage(Int)           // 0..=100
    | Ratio(Int, Int)           // 分子、分母
    | Fill(Int);                // 剩餘空間的份額，權重 > 0

type Direction is Horizontal | Vertical;

// `Flex` 是一個列舉（ENUM）— 決定剩餘空間如何分配 — 而非建構器。
type Flex is Start | Center | End | SpaceBetween | SpaceAround;

// `TermLayout` 用於分割 Rect。`Fill` 攜帶權重，`margin` 接受
// `Margin` 記錄，而 `split` 以傳值方式接受 Rect。
TermLayout.horizontal() / TermLayout.vertical() -> TermLayout
    .constraints(cs: List<LayoutConstraint>)
    .margin(m: Margin)          // { top, right, bottom, left }
    .flex(f: Flex) / .spacing(n)
    .split(area: Rect) -> List<Rect>

// 針對 CSS 模型的獨立 flexbox 引擎：
FlexLayout.row() / .column()
    .wrap(..) .justify(..) .align_items(..) .align_content(..) .gap(..)
    .compute(..)

type GridLayout is { ... };
type GridTrack is Fixed(Int) | Fr(Float) | MinMax(Int, Int) | Auto;

// 軌道（Tracks）為建構函式引數而非建構器方法，回傳結果為
// Rect 列的清單 — 並不存在 `GridAreas` 型別。
GridLayout.new(columns: List<GridTrack>, rows: List<GridTrack>) -> GridLayout
    .column_gap(n) / .row_gap(n) / .gap(n)
    .compute(&area: &Rect) -> List<List<Rect>>
```

---

## Layer 5 — 小工具 {#layer-5-widgets}

### 協定 {#protocols}

```verum
// 來自 core/term/widget/protocol.vr。兩者皆接受具所有權的 `Rect` 與
// BUFFER — 而非 `&mut Frame` — 且帶狀態的版本同樣稱為
// `render`；並不存在 `render_stateful`。請注意接收者（receiver）不同：
// `Widget` 使用借用，而 `StatefulWidget` 會消耗所有權。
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

### 基礎小工具 {#primitive-widgets}

```verum
Block.new()
```

| | |
|---|---|
| `.title("  Title  ")` |  |
| `.title_alignment(Alignment.Center)` | Left \| Center \| Right |
| `.borders(Borders.ALL)` | `Borders` 是位元集合（BIT SET），而非和型別：常數為 `NONE`、`TOP`、`RIGHT`、`BOTTOM`、`LEFT`、`ALL`，可使用 `.union(…)` 組合 |
| `.border_type(BorderType.Rounded)` | None \| Plain \| Rounded \| Double \| Thick \| Custom { chars } |
| `.border_style(Style.new().fg(Color.Cyan))` |  |
| `.padding(Margin.uniform(1))` |  |
| `.style(Style.new().bg(Color.TrueColor(Rgb.new(10, 10, 30))))` |  |
| `Paragraph.new()` | 不接受文字引數 — 文字透過建構器方法設定 |
| `.text([Line.raw("body"), Line.styled("hi", st)])` | `List<Line>` |
| `.block(Block.new().borders(Borders.ALL))` |  |
| `.alignment(Alignment.Left)` |  |
| `.wrap(Wrap.WordWrap)` | NoWrap \| WordWrap \| CharWrap |
| `.scroll((0, 0))` | `(x, y)` 偏移量 |
| `.style(Style.new().fg(Color.White))` |  |
| `Line.from(spans)` | 單一帶樣式行 — 建構函式為 `from`，而 `Line.raw(text)` / `Line.styled(text, style)` 可直接建立一行 |
| `TextSpan.raw("text")` | 行內片段；帶樣式形式為 `TextSpan.styled("text", Style.new().fg(Color.Red))` |

片段型別為 `TextSpan`。單純的 `Span` 並非此型別，而且同名型別不只一個而是兩個 — 經查證：

```
grep -rnE '^ *public type (Span|TextSpan)\b' core/ --include='*.vr'
# core/term/widget/paragraph.vr   TextSpan   <- the one you want
# core/meta/span.vr               Span = MetaSpan   (macro hygiene)
# core/tracing/data.vr            Span              (a tracing span)
```

因此若依類比寫出 `Span.new(…)`，將會毫不抱怨地繫結到你所引入的另外兩者之一。

### 互動式小工具 {#interactive-widgets}

以下每一行皆直接讀自宣告它的 `implement` 區塊。凡是舊版文件曾寫出看似合理形式的地方，都在旁註明了實際形式 — 一個從未存在過的建構器讀起來與真實存在的建構器如出一轍。

```verum
// --- 可選清單 -------------------------------------------------------
type ListState is { selected: Maybe<Int>, offset: Int };
SelectableList.new(items)                 // items: List<Line>
    .block(Block.new())
    .highlight_style(Style.new().reversed())
    .highlight_symbol(">> ")
    .render(area, f.buffer, &mut state)

// --- 表格 -----------------------------------------------------------
type TableState is { selected: Maybe<Int>, offset: Int };
// 欄寬是建構函式引數，而非 `.widths(…)` 建構器方法，
// 且列／儲存格型別為 `TableRow` / `TableCell`。
// `TableRow.new` 接受儲存格文字；`TableCell` 用於帶樣式的儲存格。
Table.new(rows, [LayoutConstraint.Length(8), LayoutConstraint.Fill(1)])
    .header(TableRow.new(["id", "name"]))
    .footer(TableRow.new(["", "2 rows"]))
    .column_spacing(1)
    .highlight_style(Style.new().bold())
    .highlight_spacing(HighlightSpacing.WhenSelected)

// --- 樹狀檢視 -------------------------------------------------------
type TreeState is {
    selected: Maybe<List<Int>>,   // 指向所選節點的路徑
    expanded: List<List<Int>>,    // 已展開節點的路徑
    offset: Int,
};
Tree.new(items)                           // items: List<TreeItem<T>>
    .render(area, f.buffer, &mut state)

// --- 選單 -----------------------------------------------------------
// 選單固定為垂直方向；方向並非可調選項。水平分頁請使用 `Tabs`。
Menu.new([
    MenuItem.new("New").shortcut("Ctrl+N"),
    MenuItem.separator(),
    MenuItem.new("Export").submenu([MenuItem.new("JSON")]),
])
    .highlight_style(Style.new().reversed())
    .shortcut_style(Style.new().dim())
    .render(area, f.buffer, &mut state)

// --- 文字輸入框 -----------------------------------------------------
// 狀態保留 `value` 與游標／錨點配對 — 選取範圍是兩者之間的區間，
// 而非 `Maybe<(Int, Int)>` 欄位。
type TextInputState is {
    value: Text, cursor: Int, anchor: Int, scroll_offset: Int,
    undo: List<InputSnapshot>, redo: List<InputSnapshot>, history_cap: Int,
};
TextInput.new()
    .placeholder("type…")
    .mask('*')                            // 密碼欄位：遮罩顯示字元
    .render(area, f.buffer, &mut state)

// --- 進度計量表 -----------------------------------------------------
// `.label` 接受 `TextSpan`；純文字版本為 `.label_text`。
TermGauge.new()
    .ratio(0.72)                          // 0.0..=1.0（或 .percent(72)）
    .label_text("72%")
    .gauge_style(Style.new().fg(Color.Green))

// --- 分頁標籤 -------------------------------------------------------
Tabs.new(titles)                          // titles: List<Text>
    .select(current_index)
    .divider("|")

// --- 捲動軸 ---------------------------------------------------------
type ScrollbarState is {
    content_length: Int, position: Int, viewport_length: Int,
};
// 方向決定建構函式；並不存在 `Scrollbar.new`。
Scrollbar.vertical()                      // 或 Scrollbar.horizontal()
    .thumb_style(Style.new().fg(Color.DarkGrey))
    .no_arrows()
    .render(area, f.buffer, &mut state)

// --- 畫布 -----------------------------------------------------------
// 在對角線兩端之間繪製線段。兩個端點皆可見。
let node = Heap.new(LineShape.new(-2.0, 10.0, 2.0, 20.0, Color.Green));
Canvas.new().mode(CanvasMode.Block).x_bounds(-2.0, 2.0).y_bounds(10.0, 20.0)
    .paint(node as Heap<dyn Shape>)

// --- 走勢圖 / 長條圖 ------------------------------------------------
Sparkline.new(values)                     // values: List<Float>
    .max(100.0)
    .style(Style.new().fg(Color.Green))

// 長條圖接受長條群組（GROUPS）；個別長條的調整選項位於 `Bar` 上。
BarChart.new([BarGroup.new([Bar.new(3.0).label("mon")])])
    .bar_width(3)
    .bar_gap(1)

// --- 對話方塊 -------------------------------------------------------
// 主體文字為建構函式引數。按鈕上沒有 `.primary()`：哪個按鈕
// 處於醒目提示狀態由 `DialogState` 決定，個別按鈕的兩個調整
// 選項為 `.style` 與 `.focused_style`。
Dialog.new("Delete this file?")
    .title("Confirm")
    .buttons([DialogButton.new("Cancel"), DialogButton.new("Delete")])
    .width_percent(40)
    .render(area, f.buffer, &mut state)    // state: DialogState

// --- 旋轉指示器 / 通知 ----------------------------------------------
// 影格集為建構函式引數，且具名影格集為函式：`SpinnerFrames.dots()`，
// 或簡寫 `Spinner.dots()`。
Spinner.dots()                            // = Spinner.new(SpinnerFrames.dots())
    .label_text("working…")
    .style(Style.new().fg(Color.Yellow))

// 通知依據其等級建立：info / warning / error / success。
// 並不存在 `Notification.new`。
Notification.warning("disk nearly full")
    .title("storage")
    .width(40)
    .render(area, f.buffer)
```

---

## Layer 6 — 應用程式框架 {#layer-6-application-framework}

Elm 架構迴圈。實作 `Model` 並執行即可。

```verum
// 複製自 core/term/app/app.vr。關聯型別為 `Msg`，而非 `Message`；
// `subscriptions` 回傳單一 `Subscription`，而非清單；且終端機輸入
// 透過 `handle_event` 傳入，而非透過訂閱。`init`、`handle_event`、
// `subscriptions` 與 `on_quit` 皆有預設實作 — 你只需撰寫
// `update` 與 `view`。
type Model is protocol {
    type Msg;
    fn init(&self) -> Command<Self.Msg>;                   // 預設實作
    fn update(&mut self, msg: Self.Msg) -> Command<Self.Msg>;
    fn view(&self, frame: &mut Frame);
    fn handle_event(&self, event: Event) -> Maybe<Self.Msg>;  // 預設實作
    fn subscriptions(&self) -> Subscription<Self.Msg>;        // 預設實作
    fn on_quit(&mut self);                                    // 預設實作
}

type Command<Msg> is Noop | Perform(fn() -> Msg) | Async(...)
                   | Batch(...) | Sequence(...) | Tick(...) | Quit;
// 自由函式，而非關聯函式 — `Command.none()` 並不存在。
none()            perform(|| msg)        task(future)
batch(cmds)       sequence(cmds)         tick(delay, || msg)
quit()

type Subscription<Msg> is None | Interval(Duration, fn() -> Msg)
                   | Every(Duration, fn(Instant) -> Msg)
                   | Once(Duration, fn() -> Msg)
                   | StreamSub(Heap<dyn AppStream<Msg>>)
                   | Batch(List<Subscription<Msg>>);
// 同樣為自由函式。凡名稱會與同名 Command 建構器衝突之處，皆以別名
// 從 `core.term.app` 重新匯出：`none` -> `sub_none`、`batch` -> `sub_batch`、
// `from_stream` -> `sub_from_stream`。
sub_none()        interval(period, || msg)      every(period, |at| msg)
once(delay, || msg)   sub_from_stream(stream)   sub_batch(subs)

// 執行階段對使用者自有 Msg 的外層封裝。模型本身只會觀察到
// `Msg`；`AppMessage<Msg>` 是事件迴圈內部傳遞的訊息型別。
type AppMessage<Msg> is User(Msg) | TermEvent(Event) | Tick(Instant) | Quit;

fn run<M: Model>(initial: M) -> IoResult<()>    
```

### 範例 {#example}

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

### 互動式提示輸入（非 TUI） {#interactive-prompts-non-tui}

這些同步提示輸入會從標準輸入讀取按鍵事件。在選擇題提示中，Up 與 Down（或 `k` 與 `j`）會在選項間循環移動。Space 會在多選提示中切換選取項目。Enter 會接受反白顯示的索引，或按原始順序接受所有已勾選的索引集合。

Escape 會取消操作。取消或空白選取時，`select` 會回傳 `Maybe.None`，而 `multi_select` 會回傳空清單。空的選項清單會在開啟終端機前直接返回。在確認提示中，Enter 會接受預設答案 `false`。

```verum
mount core.term.app.{confirm, select, multi_select, input, password};

confirm(message: Text)                        -> IoResult<Bool>
select(message: Text, options: &List<Text>)   -> IoResult<Maybe<Int>>
multi_select(message: Text, opts: &List<Text>) -> IoResult<List<Int>>
input(message: Text)                          -> IoResult<Text>
password(message: Text)                       -> IoResult<Text>
```

`core.shell.interactive` 帶有第二組同名但不包含 `IoResult` 包裝的函式 — `confirm(prompt: &Text) -> Bool`、`select<T: Clone>(prompt: &Text, options: &[(Text, T)]) -> T`、`input_default`、`input_validated`、`input_required`。請擇一引入；兩者的回傳型別結構不同。

### 路由器與指令面板 — 尚未隨附 {#router-and-command-palette-not-shipped}

:::caution{title="尚未隨附"}
`Router`、`Screen` 與 `CommandPalette` 並不屬於終端機框架的一部分。經查證：

```
grep -rlE '^ *(public )?type (App|Router|Screen|CommandPalette)\b' \
    core/term/ --include='*.vr' | wc -l          # 0
```

這裡的 `\b` 至關重要：若省略它，該樣式也會匹配到**確實已隨附**的 `public type AppMessage`，進而讓此指令與它所佐證的警告框相互矛盾。

```
```

此宣告搜尋僅限於 `core/term/` 範圍內。其他模組定義了名稱重疊但用途不同的型別：`core/net/weft/router.vr` 提供 HTTP `Router`，而 `core/cli/runtime.vr` 提供命令列 `App`。兩者皆不提供終端機導覽或指令面板建構器。

目前已隨附的 Layer 6 介面即為 `core/term/app/mod.vr` 中的五項重新匯出 — `grep '^public mount' core/term/app/mod.vr` — 別無其他：

    Model, AppMessage, run, run_async          上方的 Elm 迴圈
    Command  + none/perform/task/batch/sequence/tick/quit
    Subscription + none/interval/every/once/from_stream/batch
    confirm, select, input, multi_select, password
    SemanticZone, Politeness, write_semantic_zone

目前要實作多畫面應用程式，需使用單一 `Model` 在其狀態中保存目前的畫面，並由 `handle_event` 依畫面切換分派。
:::

### 無障礙區域 {#accessibility-zones}

`write_semantic_zone` 接受逸出序列寫入器（escape writer）與一個區域 — 兩個引數，而非影格與區域矩形 — 且這些區域為 OSC 133 shell 區域。目前沒有 `Heading` 也沒有 `ListItem`；最接近的變體是 `Region { role, label }`，其宣告中標記為未來擴展。

```verum
type SemanticZone is
    | Prompt                                  // OSC 133;A
    | CommandInput                            // OSC 133;B
    | CommandOutput                           // OSC 133;C
    | CommandEnd { exit_code: Int }           // OSC 133;D
    | Region { role: Text, label: Text }      // 未來擴展
    | Live { politeness: Politeness };        // 未來：即時區域

type Politeness is Off | Polite | Assertive;
```

該介面 — `core/term/app/accessibility.vr` 將接收者拼寫為 `&mut (dyn EscapeWriter)`：

```text
write_semantic_zone(writer: &mut (dyn EscapeWriter), zone: SemanticZone)
    -> IoResult<()>

// 同檔案中的具名簡寫：
mark_prompt_start(writer)     mark_command_input(writer)
```

渲染層會發出符合標準的 OSC 133 標記，供 shell、終端機多工器與螢幕閱讀器使用。

---

## 跨層級慣用語 {#cross-cutting-idioms}

### 差異渲染 {#differential-rendering}

`Terminal.draw(|f| ...)` 會建構一個新的 `Frame`，將其與前一個影格進行差異比對，並僅輸出有變更的儲存格。這能實現流暢且無閃爍的動畫。

### 樣式組合 {#style-composition}

樣式具有疊加性 — `Style.new().fg(Color.Red).bold()` 會漸進式建構樣式。`Style.reset()` 則會清除所有屬性。

### 響應式版面配置 {#responsive-layout}

```verum
let layout = if area.width() > 120 {
    TermLayout.horizontal().constraints(cs)
} else {
    TermLayout.vertical().constraints(cs)
};
```

---

## 另請參閱 {#see-also}

- **[快速入門 → 導覽](/zh-tw/docs/getting-started/tour)** — 快速 TUI 範例。
- **[async → 串流](/zh-tw/docs/stdlib/async)** — 事件串流。
- **[sys → 原始終端機](/zh-tw/docs/stdlib/sys)** — 平台 termios / kqueue。
