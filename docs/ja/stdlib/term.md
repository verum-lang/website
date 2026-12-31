---
sidebar_position: 4
title: term
description: "7 層構成の TUI フレームワーク — raw 端末 I/O、ANSI イベント、適応型カラーとスタイル、ダブルバッファレンダリング、制約／Flex／グリッドレイアウト、19 種類のウィジェット、および Elm アーキテクチャランタイム。"
status: partial
status_detail: "core-tests/term 全体でインタープリタ適合性テストが通過しています：raw/capabilities および app/accessibility は complete、app/command は stable、raw/{clipboard, cursor, escape, mod}、すべての style/* サブモジュール、すべての event/* サブモジュール（keys、mouse、parser、source、stream、types）、すべての layout/* サブモジュール、すべての render/* サブモジュール（backend、buffer、cell、diff、frame、graphics、viewport）、app/{app, prompt, subscription}、およびすべてのウィジェットスイート（canvas および widget/protocol を含む）は部分的なインタープリタカバレッジを持ちます。TTY/OS バックエンド I/O（termios、wincon、screen）およびネイティブ AOT パリティは別途追跡されています。"
locale: "ja"
canonicalId: "stdlib/term"
canonicalSha256: "a5b1e0b0ad2939b2"
slug: "/ja/docs/stdlib/term"
---

# `core.term` — 端末 / TUI フレームワーク {#core-term-terminal-tui-framework}

`core.term` は Verum の 7 層構成の端末および TUI サブシステムです（`core/rings.toml` の **Ring 5 — domain**）。各層は自己完結しており、上位層が利用するプロトコルを公開しているため、CLI ツール向けに Layer 0 の raw モードへ直接降りることも、Layer 6 上に完全なインタラクティブアプリケーションを構築することもできます。

```text
Layer 6  アプリフレームワーク       Model, run, run_async, Command, Subscription, プロンプト, OSC 133 ゾーン
Layer 5  ウィジェットライブラリ     19 種類のウィジェット (Block, Paragraph, SelectableList, Table, TextArea, Dropdown, Split, ...)
Layer 4  レイアウトエンジン         Rect, LayoutConstraint, TermLayout, Flex, FlexLayout, GridLayout
Layer 3  レンダリングエンジン       Cell, Buffer, Frame, flush_diff, Viewport, Terminal
Layer 2  スタイルと色               Color, Rgb, Hsl, Lab, Style, Theme, Modifier, ColorProfile
Layer 1  イベントシステム           Event, KeyEvent, MouseEvent, ResizeEvent, InputParser, EventStream
Layer 0  Raw 端末 I/O               RawTerminal, TerminalMode, TerminalSize, EscapeWriter, TermCapabilities
```

## `core.term` レイヤーの選択 {#choosing-a-term-layer}

| 目的 | 開始レイヤー | 主要な型 |
| --- | --- | --- |
| Elm スタイルの状態ループを備えた完全なインタラクティブ TUI アプリ | Layer 6（`core.term.app`）+ Layer 5（`core.term.widget`） | `Model`, `run`, `Command`, `Subscription`, `Block`, `Table`, `TextArea` |
| オフスクリーンでのレイアウト計算、セルバッファ、および差分テスト | Layer 4（`core.term.layout`）+ Layer 3（`core.term.render`） | `Rect`, `TermLayout`, `FlexLayout`, `GridLayout`, `Buffer`, `flush_diff` |
| スタイル付き CLI 出力、テーマ、および知覚色適応 | Layer 2（`core.term.style`） | `Color`, `Rgb`, `Style`, `Modifier`, `Theme`, `ColorProfile` |
| 低レベル ANSI エスケープシーケンス、raw TTY モード、またはカスタム入力パース | Layer 0（`core.term.raw`）+ Layer 1（`core.term.event`） | `RawTerminal`, `EscapeWriter`, `InputParser`, `Event` |

## クイックスタート {#quick-start}

ライブ TTY を必要とせず、レイアウト矩形を分割し、セル属性にスタイルを設定して、オフスクリーンの `Buffer` にテキストを書き込みます：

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

## Layer 0 — Raw 端末（`core.term.raw`） {#layer-0-raw-terminal-core-term-raw}

`RawTerminal` は `Read + Write` を拡張するプロトコルであり、`PosixTerminal`（Linux/macOS）および `WindowsTerminal`（Windows）によって実装されます。`Terminal.backend_mut()` はアクティブなバックエンドを排他的に借用します。

- Windows では、`WindowsTerminal` を構築すると stdin/stdout のコンソールモードを照会し、いずれかのハンドルがリダイレクトされている場合は `StreamError` を返します。バッファリングされた書き込みは、部分フラッシュ後に未確認応答の最初のバイトから再開します。
- Linux および macOS では、`core.term.raw.get_terminal_size(fd)` がウィンドウグリッドを読み取ります（ピクセル寸法がゼロの場合は `Maybe.None`、未サポートの場合は `StreamError` を返します）。
- `core.term.raw.screen.query_cursor_position(fd)` は DSR を送信して 0 始まりの `(row, column)` 座標を返します（raw モード必須。不正な応答に対しては `InvalidData` を返し、100 ms でタイムアウトします）。
- `core.term.raw.query_background_color(fd)` は OSC 11 を送信し、同じデッドラインのもとで `Maybe<QueryRgb>`（`r`、`g`、`b` の 8 ビットフィールド）を返します。終端記号として BEL または ST を受け付けます。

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
    | All            // 画面全体                 (CSI 2 J)
    | Purge          // 画面 + スクロールバック  (CSI 3 J)
    | AfterCursor    // カーソルから末尾まで     (CSI 0 J)
    | BeforeCursor   // 先頭からカーソルまで     (CSI 1 J)
    | CurrentLine    // 現在行                   (CSI 2 K)
    | UntilNewLine;  // カーソルから行末まで     (CSI 0 K)
```

| プロトコル | 主な操作 |
| --- | --- |
| `RawTerminal` | `enable_raw_mode()`、`disable_raw_mode()`、`enter_alternate_screen()`、`leave_alternate_screen()`、`size() -> IoResult<TerminalSize>`、`is_tty() -> Bool`、`set_mouse_capture(Bool)`、`set_focus_events(Bool)`、`set_bracketed_paste(Bool)`、`set_cursor_visible(Bool)`、`set_cursor_shape(CursorShape)` |
| `EscapeWriter` | `write_sequence(Text)`、`write_csi(List<Int>, Byte)`、`write_osc(Int, Text)`、`write_dcs(Text)`、`move_to(Int, Int)`、`clear(ClearMode)`、`begin_sync()`、`end_sync()` |

`RawTerminal` の各モードセッターは、有効化／無効化のペアを分けるのではなく単一の `Bool` パラメータを受け取ります。`EscapeWriter` はバックエンドがシーケンスを安全にバッファリングできるよう、所有権付きの `Text`/`List<Int>` ペイロードを受け取ります。

---

## Layer 1 — イベント（`core.term.event`） {#layer-1-events-core-term-event}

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
// 定数: Modifiers.NONE, .SHIFT, .CTRL, .ALT, .SUPER, .HYPER, .META
// メソッド: m.contains(flag) -> Bool, m.is_empty() -> Bool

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
// メソッド: r.columns() -> Int, r.rows() -> Int
```

### イベントのパースとストリーミング {#parsing-and-streaming-events}

`InputParser` は状態を持つ ANSI/UTF-8 DFA パーサです。`feed(&mut self, data: &[Byte]) -> Int` で生バイト列を投入し（新たに認識されたイベント数を返します）、`next_event(&mut self) -> Maybe<Event>` でイベントを取り出します。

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

- **`EventStream`**: 同期ソース（`EventStream.stdin()`、`read()`、`try_read()`、`poll(...)`、`drain_pending()`、`reset()`）。
- **`AsyncEventStream`**: 非同期ソース（`AsyncEventStream.stdin()`、`next()`）。

---

## Layer 2 — スタイルと色（`core.term.style`） {#layer-2-style-color-core-term-style}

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

- 16 進数パースは `Rgb.from_hex(hex: &Text) -> Maybe<Rgb>`（および利便関数 `core.term.style.color_utils.hex(h: Text) -> Color`）にあります。
- 知覚的色適応には `Rgb.to_lab()`、`Rgb.to_hsl()`、`Hsl.to_rgb()`、`adapt_color(color, profile)`、`darken`、`lighten`、`lerp_color`、および `gradient` を使用します。

### `Modifier` ビットフィールド（`core.term.style.modifier`） {#modifier-bitfield-core-term-style-modifier}

`Modifier` は大文字の SGR 定数および集合演算（`union`、`intersection`、`difference`、`symmetric_difference`、`contains`、`is_empty`、`insert`、`remove`）を備えた `UInt16` ビットフィールドレコードです。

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

### `Style` と `Theme` {#style-and-theme}

`Style` は `add_modifier` と `sub_modifier` の両方を追跡するため、スタイルパッチで属性の有効化とクリアの両方を行えます。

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

`Theme.dark()`、`Theme.light()`、または `Theme.auto_detect(bg_color: Maybe<Rgb>)` を使用してください。

---

## Layer 3 — レンダリング（`core.term.render`） {#layer-3-rendering-core-term-render}

`Buffer` は全角書記素の継続セル追跡を備えた端末セルを格納します。バッファのマージでは、対象矩形内に収まる場合に先頭セルと継続セルの両方を保持します。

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

- `Buffer.set_string` は複数列幅の書記素と継続セルを自動的に書き込み、次の列位置を返します。信頼できない座標でインデックス参照する前に `in_bounds(x, y)` を確認してください。
- `Frame` は `size() -> Rect`、`width()`、`height()`、`render_widget(&mut self, widget: &(dyn Widget), area: Rect)`、`render_stateful_widget<W: StatefulWidget>(&mut self, widget: W, area: Rect, state: &mut W.State)`、`buffer_mut(&mut self) -> &mut Buffer`、および `set_cursor(x, y)` を公開します。
- `Viewport` は `Fullscreen`、`Inline { height }`、または `Fixed { area }` を選択します。`Terminal.new()` は端末を開き、`draw` は同期出力（Mode 2026: `begin_sync()` / `end_sync()`）でラップして新しいフレームとフロントバッファの差分を描画します。

---

## Layer 4 — レイアウト（`core.term.layout`） {#layer-4-layout-core-term-layout}

3 つの相補的なレイアウトエンジンが `Rect`（`Rect.new(x, y, width, height)`、`width()`、`height()`、`area()`、`inner(margin)`、`centered(w, h)`、`split_horizontal(at)`、`split_vertical(at)`）上で動作します。

| エンジン | 型とビルダー | ユースケース |
| --- | --- | --- |
| 制約ソルバ | `TermLayout.{horizontal, vertical}`、`LayoutConstraint`（`Length`、`Min`、`Max`、`Percentage`、`Ratio`、`Fill(weight)`）、`Direction`、`Flex`、`Margin` | 典型的なヘッダー／ボディ／フッターや比例分割 |
| Flexbox | `FlexLayout.{row, column}`、`.wrap`、`.justify`、`.align_items`、`.align_content`、`.gap`、`.compute` | CSS Flexbox Level 1 の折り返しと整列 |
| Grid | `GridLayout.new(columns, rows)`、`GridTrack`（`Fixed`、`Fr`、`MinMax`、`Auto`）、`.column_gap`、`.row_gap`、`.gap`、`.compute(&area)` -> `List<List<Rect>>` | 2 次元ダッシュボードおよびマルチペインレイアウト |

`core.term` から再エクスポートされるショートカット：`header_body_footer`、`sidebar_main`、`centered`、`equal_columns`、`equal_rows`。

---

## Layer 5 — ウィジェット（`core.term.widget`） {#layer-5-widgets-core-term-widget}

### プロトコル {#protocols}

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

`Widget.render` は `&self` を借用するのに対し、`StatefulWidget.render` は `self` を消費して `&mut Self.State` とともに `&mut Buffer` に書き込む点に注意してください。`Model.view(&self, frame: &mut Frame)` の内部では、ステートレスウィジェットには `frame.render_widget(&widget, area)` を、ステートフルウィジェットには `frame.render_stateful_widget(widget, area, &mut state)` を呼び出してください（`TermSplit.render_divider` のようなカスタム描画ヘルパーを呼び出す場合は、`frame.buffer_mut()` を介して背後のセルグリッドを借用してください）。

### 全 19 種類の組み込みウィジェット {#all-19-built-in-widgets}

19 種類のウィジェット構造体とその状態型は `core.term.widget` と `core.term` の双方から再エクスポートされます（4 つの短縮エイリアスを含む：`TextSpan as Span`、`TableRow as Row`、`TermGauge as Gauge`、`TermSplit as Split`。正式名 `TextSpan`、`TableRow`、`TermGauge` はそれぞれのリーフサブモジュールにあり、`CanvasMode` などの関連列挙型は `core.term.widget` に定義されています）：

| ウィジェット | 状態型 | 主なビルダーと備考 |
| --- | --- | --- |
| `Block` | ステートレス | `Block.new().title(Text).title_alignment(Alignment).borders(Borders.ALL).border_type(BorderType.Rounded).border_style(Style).padding(Margin)` |
| `Paragraph` | ステートレス | `Paragraph.new().text(List<Line>).block(Block).alignment(Alignment).wrap(Wrap.WordWrap).scroll((x, y))`。行は `Line.raw(Text)` / `Line.styled(Text, Style)` / `Line.from(List<TextSpan>)` で構築 |
| `SelectableList` | `ListState` | `SelectableList.new(items).block(Block).highlight_style(Style).highlight_symbol(">> ")` |
| `Table` | `TableState` | `Table.new(rows, widths).header(TableRow).footer(TableRow).column_spacing(Int).highlight_style(Style).highlight_spacing(HighlightSpacing)` |
| `TextInput` | `TextInputState` | `TextInput.new().placeholder(Text).mask('*')`。カーソル／アンカー選択およびアンドゥ／リドゥ履歴付き |
| `TextArea` | `TextAreaState` | 複数行エディタ：`TextArea.new().block(Block).line_numbers(true).wrap(WrapMode.WordWrap).tab_width(4)`、`handle_key`、アンドゥ／リドゥ、コピー／カット／ペースト付き |
| `Dropdown<T>` | `DropdownState` | 検索可能ピッカー：`Dropdown.new(items, label_fn).placeholder(Text).searchable(true).max_visible(8)`、`DropdownState.handle_key(&dropdown, ke)` 付き |
| `Split` (`TermSplit`) | `SplitState` | サイズ変更可能な 2 ペインレイアウト：`Split.horizontal()` / `Split.vertical()`、`.min_first(n).min_second(n).show_divider(true)`、`.layout(area, &state)` -> `(first, divider, second)`、`.render_divider(area, buf, &state)` |
| `Gauge` (`TermGauge`) | ステートレス | `Gauge.new().ratio(0.72).label_text("72%").gauge_style(Style)` |
| `Tabs` | ステートレス | `Tabs.new(titles).select(index).divider("\|")` |
| `Scrollbar` | `ScrollbarState` | `Scrollbar.vertical()` / `Scrollbar.horizontal()`、`.thumb_style(Style).no_arrows()` |
| `Canvas` | ステートレス | `Canvas.new().mode(CanvasMode.Block).x_bounds(x0, x1).y_bounds(y0, y1).paint(shape)` |
| `Sparkline` | ステートレス | `Sparkline.new(values).max(100.0).style(Style)` |
| `BarChart` | ステートレス | `BarChart.new([BarGroup.new([Bar.new(3.0).label("mon")])]).bar_width(3).bar_gap(1)` |
| `Tree` | `TreeState` | パスベースの展開／選択機能を備えた `List<TreeItem<T>>` 上の `Tree.new(items)` |
| `Menu` | `MenuState` | `MenuItem.new(label).shortcut(text)`、`MenuItem.separator()`、`.submenu(...)` を備えた垂直メニュー |
| `Dialog` | `DialogState` | `Dialog.new(body).title(title).buttons([DialogButton.new("Cancel"), DialogButton.new("Delete")]).width_percent(40)` |
| `Spinner` | `SpinnerState` | `Spinner.dots()`（または `Spinner.new(SpinnerFrames.dots())`）、`.label_text(text).style(Style)` |
| `Notification` | ステートレス | `Notification.info(msg)` / `.warning(msg)` / `.error(msg)` / `.success(msg)`、`.title(t).width(40)` |

:::note{title="名前の曖昧性解消：TextSpan と Span"}
`core.term.widget.paragraph` では、インラインのスタイル付きラン型は `TextSpan` という名前です（`core.term.widget` および `core.term` からは `Span` として再エクスポートされます）。`core.tracing.data.Span` も短縮名 `Span` を共有しているため、TUI コードをトレーシングモジュールと組み合わせる場合は `core.term.widget.paragraph` から `TextSpan` をマウントすることを推奨します。
:::

---

## Layer 6 — アプリケーションフレームワーク（`core.term.app`） {#layer-6-application-framework-core-term-app}

Layer 6 は The Elm Architecture（TEA）を実装しています：`Model`、`Command<Msg>`、`Subscription<Msg>`、`run` / `run_async`、インタラクティブプロンプト、および OSC 133 アクセシビリティマーカー。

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

- **コマンドビルダー**（`core.term.app` 内の自由関数）：`none()`、`perform(f)`、`task(fut)`、`batch(cmds)`、`sequence(cmds)`、`tick(delay, f)`、`quit()`。
- **サブスクリプションビルダー**（`core.term.app` 内の自由関数、`Command` と名前が衝突する箇所にはエイリアス）：`sub_none()`、`interval(period, f)`、`every(period, f)`、`once(delay, f)`、`sub_from_stream(stream)`、`sub_batch(subs)`。
- **エントリポイント：**
  - `run<M: Model>(model: M) -> IoResult<()>` — 協調的ポーリングループを実行する同期エントリ（`noop_context()` でポーリングされる `AppPlan` キュー + 同期 `EventStream`）。
  - `run_async<M: Model>(model: M) -> IoResult<()>` — 同じ同期ポーリングループに委譲する `async fn` ラッパー（現時点では外部エグゼキュータへ制御を譲らず呼び出しスレッドをブロックします）。

### 完全なカウンターの例 {#complete-counter-example}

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
    // 同期エントリ。async main の内部では `run_async(Counter { count: 0 }).await` を使用。
    run(Counter { count: 0 })
}
```

### インタラクティブプロンプト（非 TUI） {#interactive-prompts-non-tui}

`core.term.app` の同期プロンプトは stdin からキーイベントを読み取ります（Up/Down または `k`/`j` で選択肢を循環移動、Space で `multi_select` のトグル、Enter で決定、Escape でキャンセルして `Maybe.None` または空リストを返却。空の選択肢リストでは端末を開かずに即座に戻ります）。

```verum
mount core.term.app.{confirm, select, multi_select, input, password};

// confirm(message: Text)                         -> IoResult<Bool>
// select(message: Text, options: &List<Text>)    -> IoResult<Maybe<Int>>
// multi_select(message: Text, opts: &List<Text>) -> IoResult<List<Int>>
// input(message: Text)                           -> IoResult<Text>
// password(message: Text)                        -> IoResult<Text>
```

`core.shell.interactive` は名前が重複し `IoResult` ラッパーを持たない別のファミリーを定義しています。同じスコープ内ではどちらか一方のファミリーのみをマウントしてください。

:::note{title="複数画面を持つアプリ"}
`core.term.app` には専用の画面ルーターやコマンドパレットウィジェットは同梱されていません。複数画面間の遷移は `Model` 状態内の直和型として表現し、`update`、`view`、および `handle_event` 内で切り替えてください。
:::

### OSC 133 セマンティックゾーン（`core.term.app.accessibility`） {#osc-133-semantic-zones-core-term-app-accessibility}

`core.term.app` は `SemanticZone`、`Politeness`、および `write_semantic_zone(writer: &mut (dyn EscapeWriter), zone: SemanticZone) -> IoResult<()>` を再エクスポートします。4 つの便利なマーカーが `core.term.app.accessibility` に定義されています。

| ヘルパー | OSC 133 シーケンス | 意味 |
| --- | --- | --- |
| `mark_prompt_start(writer)` | `OSC 133;A` | プロンプト開始（`SemanticZone.Prompt`） |
| `mark_command_input(writer)` | `OSC 133;B` | コマンド入力開始（`SemanticZone.CommandInput`） |
| `mark_command_output(writer)` | `OSC 133;C` | コマンド出力開始（`SemanticZone.CommandOutput`） |
| `mark_command_end(writer, exit_code)` | `OSC 133;D;<code>` | コマンド完了（`SemanticZone.CommandEnd { exit_code }`） |

`SemanticZone` は `Region { role: Text, label: Text }` および `Live { politeness: Politeness }`（`Off`、`Polite`、`Assertive`）も定義しています。

---

## ステータス {#status}

| サブモジュール | ステータス | 適合性スイート |
| --- | --- | --- |
| `core.term.raw.capabilities` | **complete** | [core-tests/term/raw/capabilities](https://github.com/verum-lang/verum/tree/main/core-tests/term/raw/capabilities) |
| `core.term.app.accessibility` | **complete** | [core-tests/term/app/accessibility](https://github.com/verum-lang/verum/tree/main/core-tests/term/app/accessibility) |
| `core.term.app.command` | **stable** | [core-tests/term/app/command](https://github.com/verum-lang/verum/tree/main/core-tests/term/app/command) |
| `core.term.raw.{clipboard, cursor, escape, mod}` | **partial** | [core-tests/term/raw](https://github.com/verum-lang/verum/tree/main/core-tests/term/raw) — OSC 52 クリップボード、全 12 種類の ANSI カーソルシーケンス出力、エスケープ定数、および raw 端末型 |
| `core.term.event` (`keys`, `mouse`, `parser`, `source`, `stream`, `types`) | **partial** | [core-tests/term/event](https://github.com/verum-lang/verum/tree/main/core-tests/term/event) |
| `core.term.style` (`color`, `color_utils`, `convert`, `hyperlink`, `modifier`, `profile`, `style`, `text_builder`, `theme`) | **partial** | [core-tests/term/style](https://github.com/verum-lang/verum/tree/main/core-tests/term/style) |
| `core.term.layout` (`constraint`, `rect`, `flex`, `grid`, `responsive`, `shortcuts`) | **partial** | [core-tests/term/layout](https://github.com/verum-lang/verum/tree/main/core-tests/term/layout) |
| `core.term.render` (`backend`, `buffer`, `cell`, `diff`, `frame`, `graphics`, `viewport`) | **partial** | [core-tests/term/render](https://github.com/verum-lang/verum/tree/main/core-tests/term/render) |
| `core.term.app.{app, prompt, subscription}` | **partial** | [core-tests/term/app](https://github.com/verum-lang/verum/tree/main/core-tests/term/app) — Elm `Model` プロトコル、`AppMessage`、プロンプト、およびサブスクリプション |
| `core.term.widget`（全ウィジェットおよび `protocol`：`barchart`、`block`、`canvas`、`dialog`、`dropdown`、`gauge`、`input`、`list`、`menu`、`notification`、`paragraph`、`protocol`、`scrollbar`、`sparkline`、`spinner`、`split`、`table`、`tabs`、`textarea`、`tree`） | **partial** | [core-tests/term/widget](https://github.com/verum-lang/verum/tree/main/core-tests/term/widget) |
| `core.term.raw.{screen, termios, wincon}` | **unverified** | プラットフォーム TTY/WinCon I/O アダプタ — 対話型端末フィクスチャが必要 |

## 関連項目 {#see-also}

- [TUI 概要とリーディングマップ](/ja/docs/stdlib/term/overview) — 完全な複数ページガイド、概念、レシピ、および API リファレンス。
- [API リファレンス — アプリケーションフレームワーク](/ja/docs/stdlib/term/reference/api-app)
- [API リファレンス — ウィジェット](/ja/docs/stdlib/term/reference/api-widgets)
- [他の TUI フレームワークとの比較](/ja/docs/stdlib/term/comparisons)
- [`core.async`](/ja/docs/stdlib/async) — `Command` と `Subscription` を支える非同期ストリームおよびタイマー。
- [`core.sys`](/ja/docs/stdlib/sys) — Layer 0 の下位にあるプラットフォーム固有の termios / WinCon インターフェース。
