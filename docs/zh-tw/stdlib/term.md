---
sidebar_position: 4
title: "term — 終端機與 TUI 框架"
description: "七層式 TUI 框架 — 原始終端機 I/O、ANSI 事件、自適應色彩與樣式、雙緩衝區渲染、約束／彈性／網格版面配置、19 種小工具與 Elm 架構執行期。"
status: partial
status_detail: "直譯器一致性測試已通過 core-tests/term：raw/capabilities 與 app/accessibility 為 complete，app/command 為 stable，raw/{clipboard, cursor, escape, mod}、全部 style/* 子模組、全部 event/* 子模組（keys、mouse、parser、source、stream、types）、全部 layout/* 子模組、全部 render/* 子模組（backend、buffer、cell、diff、frame、graphics、viewport）、app/{app, prompt, subscription} 以及全部小工具測試套件（包含 canvas 與 widget/protocol）具備 partial 直譯器涵蓋範圍；TTY／OS 後端 I/O（termios、wincon、screen）與原生 AOT 對等性另行追蹤。"
locale: "zh-tw"
canonicalId: "stdlib/term"
canonicalSha256: "a5b1e0b0ad2939b2"
slug: "/zh-tw/docs/stdlib/term"
---

# `core.term` — 終端機／TUI 框架 {#core-term-terminal-tui-framework}

`core.term` 是 Verum 的七層式終端機與 TUI 子系統（位於 `core/rings.toml` 中的 **Ring 5 — domain**）。每一層皆獨立自足並公開供上一層使用的協定，因此你可以直接降階至 Layer 0 原始模式開發 CLI 工具，或在 Layer 6 建構完整的互動式應用程式。

```text
Layer 6  應用程式框架       Model、run、run_async、Command、Subscription、提示輸入、OSC 133 區域
Layer 5  小工具程式庫       19 種小工具（Block、Paragraph、SelectableList、Table、TextArea、Dropdown、Split 等）
Layer 4  版面配置引擎       Rect、LayoutConstraint、TermLayout、Flex、FlexLayout、GridLayout
Layer 3  渲染引擎           Cell、Buffer、Frame、flush_diff、Viewport、Terminal
Layer 2  樣式與色彩         Color、Rgb、Hsl、Lab、Style、Theme、Modifier、ColorProfile
Layer 1  事件系統           Event、KeyEvent、MouseEvent、ResizeEvent、InputParser、EventStream
Layer 0  原始終端機 I/O     RawTerminal、TerminalMode、TerminalSize、EscapeWriter、TermCapabilities
```

## 選擇 `core.term` 層級 {#choosing-a-term-layer}

| 目標 | 起始層級 | 關鍵型別 |
| --- | --- | --- |
| 具備 Elm 風格狀態迴圈的完整互動式 TUI 應用程式 | Layer 6（`core.term.app`）+ Layer 5（`core.term.widget`） | `Model`、`run`、`Command`、`Subscription`、`Block`、`Table`、`TextArea` |
| 離屏版面配置計算、儲存格緩衝區與差異比對測試 | Layer 4（`core.term.layout`）+ Layer 3（`core.term.render`） | `Rect`、`TermLayout`、`FlexLayout`、`GridLayout`、`Buffer`、`flush_diff` |
| 具樣式的 CLI 輸出、主題與感知色彩調適 | Layer 2（`core.term.style`） | `Color`、`Rgb`、`Style`、`Modifier`、`Theme`、`ColorProfile` |
| 低階 ANSI 逸出序列、原始 TTY 模式或自訂輸入剖析 | Layer 0（`core.term.raw`）+ Layer 1（`core.term.event`） | `RawTerminal`、`EscapeWriter`、`InputParser`、`Event` |

## 快速入門 {#quick-start}

在不需即時 TTY 的情況下，分割版面配置矩形、為儲存格屬性套用樣式，並將文字寫入離屏 `Buffer`：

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

## Layer 0 — 原始終端機（`core.term.raw`） {#layer-0-raw-terminal-core-term-raw}

`RawTerminal` 是擴展自 `Read + Write` 的協定，由 `PosixTerminal`（Linux/macOS）與 `WindowsTerminal`（Windows）實作。`Terminal.backend_mut()` 會獨占借用作用中的後端。

- 在 Windows 上，建構 `WindowsTerminal` 時會查詢 stdin/stdout 主控台模式，若任一控制代碼遭重新導向則回傳 `StreamError`；緩衝寫入在部分刷新（partial flush）後會從第一個未確認的位元組處接續寫入。
- 在 Linux 與 macOS 上，`core.term.raw.get_terminal_size(fd)` 會讀取視窗網格（當像素尺寸為零時回傳 `Maybe.None`，不支援時回傳 `StreamError`）。
- `core.term.raw.screen.query_cursor_position(fd)` 會發送 DSR 並回傳以零為起始索引的 `(row, column)` 座標（需要原始模式；若回覆格式錯誤則回傳 `InvalidData`，或在 100 ms 後逾時）。
- `core.term.raw.query_background_color(fd)` 會發送 OSC 11 並在相同的期限內回傳 `Maybe<QueryRgb>`（8 位元 `r`、`g`、`b` 欄位），支援 BEL 或 ST 終止符。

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
    | All            // 整個螢幕           (CSI 2 J)
    | Purge          // 螢幕 + 捲動緩衝區  (CSI 3 J)
    | AfterCursor    // 游標至結尾         (CSI 0 J)
    | BeforeCursor   // 開頭至游標         (CSI 1 J)
    | CurrentLine    // 目前行             (CSI 2 K)
    | UntilNewLine;  // 游標至行尾         (CSI 0 K)
```

| 協定 | 關鍵操作 |
| --- | --- |
| `RawTerminal` | `enable_raw_mode()`、`disable_raw_mode()`、`enter_alternate_screen()`、`leave_alternate_screen()`、`size() -> IoResult<TerminalSize>`、`is_tty() -> Bool`、`set_mouse_capture(Bool)`、`set_focus_events(Bool)`、`set_bracketed_paste(Bool)`、`set_cursor_visible(Bool)`、`set_cursor_shape(CursorShape)` |
| `EscapeWriter` | `write_sequence(Text)`、`write_csi(List<Int>, Byte)`、`write_osc(Int, Text)`、`write_dcs(Text)`、`move_to(Int, Int)`、`clear(ClearMode)`、`begin_sync()`、`end_sync()` |

`RawTerminal` 上的每個模式設定器皆接收單一 `Bool` 參數，而非成對的啟用／停用函式。`EscapeWriter` 接收具有所有權的 `Text`/`List<Int>` 酬載，使後端得以安全地緩衝控制序列。

---

## Layer 1 — 事件（`core.term.event`） {#layer-1-events-core-term-event}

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
// 常數：Modifiers.NONE、.SHIFT、.CTRL、.ALT、.SUPER、.HYPER、.META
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
// Methods: r.columns() -> Int, r.rows() -> Int
```

### 解析與串流事件 {#parsing-and-streaming-events}

`InputParser` 是具狀態的 ANSI/UTF-8 DFA 解析器。透過 `feed(&mut self, data: &[Byte]) -> Int` 餵入原始位元組（回傳新辨識出的事件數量），並透過 `next_event(&mut self) -> Maybe<Event>` 取出事件：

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

- **`EventStream`**：同步來源（`EventStream.stdin()`、`read()`、`try_read()`、`poll(...)`、`drain_pending()`、`reset()`）。
- **`AsyncEventStream`**：非同步來源（`AsyncEventStream.stdin()`、`next()`）。

---

## Layer 2 — 樣式與色彩（`core.term.style`） {#layer-2-style-color-core-term-style}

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

- 十六進位解析位於 `Rgb.from_hex(hex: &Text) -> Maybe<Rgb>`（另提供便利函式 `core.term.style.color_utils.hex(h: Text) -> Color`）。
- 感知色彩自適應使用 `Rgb.to_lab()`、`Rgb.to_hsl()`、`Hsl.to_rgb()`、`adapt_color(color, profile)`、`darken`、`lighten`、`lerp_color` 與 `gradient`。

### `Modifier` 位元欄位（`core.term.style.modifier`） {#modifier-bitfield-core-term-style-modifier}

`Modifier` 是一個 `UInt16` 位元欄位記錄，帶有大寫 SGR 常數與集合運算（`union`、`intersection`、`difference`、`symmetric_difference`、`contains`、`is_empty`、`insert`、`remove`）：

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

### `Style` 與 `Theme` {#style-and-theme}

`Style` 同時追蹤 `add_modifier` 與 `sub_modifier`，使樣式修補（patch）得以同時啟用與清除屬性：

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

## Layer 3 — 渲染（`core.term.render`） {#layer-3-rendering-core-term-render}

`Buffer` 儲存終端機字元格，並具備雙倍寬度字素（grapheme）接續追蹤功能。合併緩衝區時，只要目標矩形容納的下，便會同時保留前導字元格與接續字元格：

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

- `Buffer.set_string` 會自動寫入多欄字素與接續字元格，並回傳下一個欄位索引。在對不受信任的座標進行索引前，請先檢查 `in_bounds(x, y)`。
- `Frame` 公開了 `size() -> Rect`、`width()`、`height()`、`render_widget(&mut self, widget: &(dyn Widget), area: Rect)`、`render_stateful_widget<W: StatefulWidget>(&mut self, widget: W, area: Rect, state: &mut W.State)`、`buffer_mut(&mut self) -> &mut Buffer` 與 `set_cursor(x, y)`。
- `Viewport` 選擇 `Fullscreen`、`Inline { height }` 或 `Fixed { area }`。`Terminal.new()` 會開啟終端機，而 `draw` 會將新訊框與前緩衝區進行差異比對，並以同步輸出（Mode 2026：`begin_sync()` / `end_sync()`）包覆。

---

## Layer 4 — 版面配置（`core.term.layout`） {#layer-4-layout-core-term-layout}

三種互補的版面配置引擎皆運作於 `Rect`（`Rect.new(x, y, width, height)`、`width()`、`height()`、`area()`、`inner(margin)`、`centered(w, h)`、`split_horizontal(at)`、`split_vertical(at)`）之上：

| 引擎 | 型別與建構器 | 適用情境 |
| --- | --- | --- |
| 約束求解器 | `TermLayout.{horizontal, vertical}`、`LayoutConstraint`（`Length`、`Min`、`Max`、`Percentage`、`Ratio`、`Fill(weight)`）、`Direction`、`Flex`、`Margin` | 經典的頁首／主體／頁尾與比例分割 |
| 彈性盒（Flexbox） | `FlexLayout.{row, column}`、`.wrap`、`.justify`、`.align_items`、`.align_content`、`.gap`、`.compute` | CSS Flexbox Level 1 換行與對齊 |
| 網格（Grid） | `GridLayout.new(columns, rows)`、`GridTrack`（`Fixed`、`Fr`、`MinMax`、`Auto`）、`.column_gap`、`.row_gap`、`.gap`、`.compute(&area)` -> `List<List<Rect>>` | 二維儀表板與多窗格版面配置 |

從 `core.term` 重新匯出的捷徑函式：`header_body_footer`、`sidebar_main`、`centered`、`equal_columns`、`equal_rows`。

---

## Layer 5 — 小工具（`core.term.widget`） {#layer-5-widgets-core-term-widget}

### 協定 {#protocols}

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

請注意 `Widget.render` 借用 `&self`，而 `StatefulWidget.render` 則會消耗 `self` 並連同 `&mut Self.State` 寫入 `&mut Buffer`。在 `Model.view(&self, frame: &mut Frame)` 內部，對無狀態小工具請呼叫 `frame.render_widget(&widget, area)`，對有狀態小工具則呼叫 `frame.render_stateful_widget(widget, area, &mut state)`（或在呼叫自訂算繪輔助函式如 `TermSplit.render_divider` 時，透過 `frame.buffer_mut()` 借用底層字元格網格）。

### 全部 19 種內建小工具 {#all-19-built-in-widgets}

這 19 種小工具結構與其狀態型別皆同時從 `core.term.widget` 與 `core.term` 重新匯出（附帶四個簡短別名：`TextSpan as Span`、`TableRow as Row`、`TermGauge as Gauge`、`TermSplit as Split`；完整名稱 `TextSpan`、`TableRow`、`TermGauge` 位於各自的葉子模組中，而像 `CanvasMode` 這類伴隨列舉則位於 `core.term.widget`）：

| 小工具 | 狀態型別 | 關鍵建構器與備註 |
| --- | --- | --- |
| `Block` | 無狀態 | `Block.new().title(Text).title_alignment(Alignment).borders(Borders.ALL).border_type(BorderType.Rounded).border_style(Style).padding(Margin)` |
| `Paragraph` | 無狀態 | `Paragraph.new().text(List<Line>).block(Block).alignment(Alignment).wrap(Wrap.WordWrap).scroll((x, y))`；行以 `Line.raw(Text)` / `Line.styled(Text, Style)` / `Line.from(List<TextSpan>)` 建構 |
| `SelectableList` | `ListState` | `SelectableList.new(items).block(Block).highlight_style(Style).highlight_symbol(">> ")` |
| `Table` | `TableState` | `Table.new(rows, widths).header(TableRow).footer(TableRow).column_spacing(Int).highlight_style(Style).highlight_spacing(HighlightSpacing)` |
| `TextInput` | `TextInputState` | `TextInput.new().placeholder(Text).mask('*')`，支援游標／錨點選取與復原／重做歷史 |
| `TextArea` | `TextAreaState` | 多行編輯器：`TextArea.new().block(Block).line_numbers(true).wrap(WrapMode.WordWrap).tab_width(4)`，支援 `handle_key`、復原／重做、複製／剪下／貼上 |
| `Dropdown<T>` | `DropdownState` | 可搜尋選單：`Dropdown.new(items, label_fn).placeholder(Text).searchable(true).max_visible(8)`，搭配 `DropdownState.handle_key(&dropdown, ke)` |
| `Split`（`TermSplit`） | `SplitState` | 可調整大小的雙窗格配置：`Split.horizontal()` / `Split.vertical()`、`.min_first(n).min_second(n).show_divider(true)`、`.layout(area, &state)` -> `(first, divider, second)`、`.render_divider(area, buf, &state)` |
| `Gauge`（`TermGauge`） | 無狀態 | `Gauge.new().ratio(0.72).label_text("72%").gauge_style(Style)` |
| `Tabs` | 無狀態 | `Tabs.new(titles).select(index).divider("\|")` |
| `Scrollbar` | `ScrollbarState` | `Scrollbar.vertical()` / `Scrollbar.horizontal()`、`.thumb_style(Style).no_arrows()` |
| `Canvas` | 無狀態 | `Canvas.new().mode(CanvasMode.Block).x_bounds(x0, x1).y_bounds(y0, y1).paint(shape)` |
| `Sparkline` | 無狀態 | `Sparkline.new(values).max(100.0).style(Style)` |
| `BarChart` | 無狀態 | `BarChart.new([BarGroup.new([Bar.new(3.0).label("mon")])]).bar_width(3).bar_gap(1)` |
| `Tree` | `TreeState` | 基於 `List<TreeItem<T>>` 的 `Tree.new(items)`，支援路徑式展開／選取 |
| `Menu` | `MenuState` | 垂直選單，支援 `MenuItem.new(label).shortcut(text)`、`MenuItem.separator()`、`.submenu(...)` |
| `Dialog` | `DialogState` | `Dialog.new(body).title(title).buttons([DialogButton.new("Cancel"), DialogButton.new("Delete")]).width_percent(40)` |
| `Spinner` | `SpinnerState` | `Spinner.dots()`（或 `Spinner.new(SpinnerFrames.dots())`）、`.label_text(text).style(Style)` |
| `Notification` | 無狀態 | `Notification.info(msg)` / `.warning(msg)` / `.error(msg)` / `.success(msg)`、`.title(t).width(40)` |

:::note{title="名稱消歧：TextSpan 與 Span"}
在 `core.term.widget.paragraph` 中，行內樣式區段型別名為 `TextSpan`（由 `core.term.widget` 與 `core.term` 重新匯出為 `Span`）。由於 `core.tracing.data.Span` 也共用簡稱 `Span`，將 TUI 程式碼與追蹤模組併用時，建議直接從 `core.term.widget.paragraph` 掛載 `TextSpan`。
:::

---

## Layer 6 — 應用程式框架（`core.term.app`） {#layer-6-application-framework-core-term-app}

Layer 6 實作了 Elm 架構（TEA）：`Model`、`Command<Msg>`、`Subscription<Msg>`、`run` / `run_async`、互動式提示與 OSC 133 無障礙標記。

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

- **命令建構子**（`core.term.app` 中的自由函式）：`none()`、`perform(f)`、`task(fut)`、`batch(cmds)`、`sequence(cmds)`、`tick(delay, f)`、`quit()`。
- **訂閱建構子**（`core.term.app` 中的自由函式，與 `Command` 撞名處另設別名）：`sub_none()`、`interval(period, f)`、`every(period, f)`、`once(delay, f)`、`sub_from_stream(stream)`、`sub_batch(subs)`。
- **進入點**：
  - `run<M: Model>(model: M) -> IoResult<()>` — 執行協作式輪詢迴圈（以 `noop_context()` 輪詢 `AppPlan` 佇列並搭配同步 `EventStream`）的同步進入點。
  - `run_async<M: Model>(model: M) -> IoResult<()>` — 委派給相同同步輪詢迴圈的 `async fn` 包裝函式（目前會阻塞呼叫端執行緒，不會將控制權讓渡給外部執行器）。

### 完整計數器範例 {#complete-counter-example}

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
    // 同步進入點；在 async main 中請使用 `run_async(Counter { count: 0 }).await`。
    run(Counter { count: 0 })
}
```

### 互動式提示（非 TUI） {#interactive-prompts-non-tui}

`core.term.app` 中的同步提示會從 stdin 讀取按鍵事件（上/下鍵或 `k`/`j` 切換選項；空白鍵在 `multi_select` 中切換勾選；Enter 確認；Escape 取消並回傳 `Maybe.None` 或空清單；若選項為空則不開啟終端機並立即回傳）：

```verum
mount core.term.app.{confirm, select, multi_select, input, password};

// confirm(message: Text)                         -> IoResult<Bool>
// select(message: Text, options: &List<Text>)    -> IoResult<Maybe<Int>>
// multi_select(message: Text, opts: &List<Text>) -> IoResult<List<Int>>
// input(message: Text)                           -> IoResult<Text>
// password(message: Text)                        -> IoResult<Text>
```

`core.shell.interactive` 定義了另一組名稱重疊且不具 `IoResult` 包裝器的函式家族——在同一作用域內請僅掛載其中一組。

:::note{title="多畫面應用程式"}
`core.term.app` 未提供專用的畫面路由器或指令面板小工具；請在你的 `Model` 狀態中以和型別（sum type）表示多畫面導覽，並在 `update`、`view` 與 `handle_event` 內對其進行切換。
:::

### OSC 133 語意區域（`core.term.app.accessibility`） {#osc-133-semantic-zones-core-term-app-accessibility}

`core.term.app` 重新匯出了 `SemanticZone`、`Politeness` 與 `write_semantic_zone(writer: &mut (dyn EscapeWriter), zone: SemanticZone) -> IoResult<()>`。四個便利標記函式位於 `core.term.app.accessibility`：

| 輔助函式 | OSC 133 序列 | 意義 |
| --- | --- | --- |
| `mark_prompt_start(writer)` | `OSC 133;A` | 提示字元開始（`SemanticZone.Prompt`） |
| `mark_command_input(writer)` | `OSC 133;B` | 指令輸入開始（`SemanticZone.CommandInput`） |
| `mark_command_output(writer)` | `OSC 133;C` | 指令輸出開始（`SemanticZone.CommandOutput`） |
| `mark_command_end(writer, exit_code)` | `OSC 133;D;<code>` | 指令完成（`SemanticZone.CommandEnd { exit_code }`） |

`SemanticZone` 亦定義了 `Region { role: Text, label: Text }` 與 `Live { politeness: Politeness }`（`Off`、`Polite`、`Assertive`）。

---

## 狀態 {#status}

| 子模組 | 狀態 | 一致性測試套件 |
| --- | --- | --- |
| `core.term.raw.capabilities` | **complete** | [core-tests/term/raw/capabilities](https://github.com/verum-lang/verum/tree/main/core-tests/term/raw/capabilities) |
| `core.term.app.accessibility` | **complete** | [core-tests/term/app/accessibility](https://github.com/verum-lang/verum/tree/main/core-tests/term/app/accessibility) |
| `core.term.app.command` | **stable** | [core-tests/term/app/command](https://github.com/verum-lang/verum/tree/main/core-tests/term/app/command) |
| `core.term.raw.{clipboard, cursor, escape, mod}` | **partial** | [core-tests/term/raw](https://github.com/verum-lang/verum/tree/main/core-tests/term/raw) — 剪貼簿 OSC 52、全部 12 種 ANSI 游標序列發射器、跳脫常數與原始終端型別 |
| `core.term.event`（`keys`、`mouse`、`parser`、`source`、`stream`、`types`） | **partial** | [core-tests/term/event](https://github.com/verum-lang/verum/tree/main/core-tests/term/event) |
| `core.term.style`（`color`、`color_utils`、`convert`、`hyperlink`、`modifier`、`profile`、`style`、`text_builder`、`theme`） | **partial** | [core-tests/term/style](https://github.com/verum-lang/verum/tree/main/core-tests/term/style) |
| `core.term.layout`（`constraint`、`rect`、`flex`、`grid`、`responsive`、`shortcuts`） | **partial** | [core-tests/term/layout](https://github.com/verum-lang/verum/tree/main/core-tests/term/layout) |
| `core.term.render`（`backend`、`buffer`、`cell`、`diff`、`frame`、`graphics`、`viewport`） | **partial** | [core-tests/term/render](https://github.com/verum-lang/verum/tree/main/core-tests/term/render) |
| `core.term.app.{app, prompt, subscription}` | **partial** | [core-tests/term/app](https://github.com/verum-lang/verum/tree/main/core-tests/term/app) — Elm `Model` 協定、`AppMessage`、提示與訂閱 |
| `core.term.widget`（全部小工具及 `protocol`：`barchart`、`block`、`canvas`、`dialog`、`dropdown`、`gauge`、`input`、`list`、`menu`、`notification`、`paragraph`、`protocol`、`scrollbar`、`sparkline`、`spinner`、`split`、`table`、`tabs`、`textarea`、`tree`） | **partial** | [core-tests/term/widget](https://github.com/verum-lang/verum/tree/main/core-tests/term/widget) |
| `core.term.raw.{screen, termios, wincon}` | **unverified** | 平台 TTY／WinCon I/O 配接器 — 需要互動式終端測試治具 |

## 另請參閱 {#see-also}

- [TUI 概觀與導覽地圖](/zh-tw/docs/stdlib/term/overview) — 完整的多頁指南、概念、範例集與 API 參考。
- [API 參考 — 應用程式框架](/zh-tw/docs/stdlib/term/reference/api-app)
- [API 參考 — 小工具](/zh-tw/docs/stdlib/term/reference/api-widgets)
- [與其他 TUI 框架的比較](/zh-tw/docs/stdlib/term/comparisons)
- [`core.async`](/zh-tw/docs/stdlib/async) — 支撐 `Command` 與 `Subscription` 的非同步串流與計時器。
- [`core.sys`](/zh-tw/docs/stdlib/sys) — Layer 0 底層的平台 termios / WinCon 介面。
