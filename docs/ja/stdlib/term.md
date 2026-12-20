---
sidebar_position: 4
title: term
description: "7 層構成の TUI フレームワーク — raw I/O、イベント、スタイル、レンダリング、レイアウト、ウィジェット、アプリ。"
status: partial
locale: "ja"
canonicalId: "stdlib/term"
canonicalSha256: "83f294eaf5b02fe2"
slug: "/ja/docs/stdlib/term"
---

# `core.term` — 端末 / TUI フレームワーク {#core-term-terminal-tui-framework}

7 層構成の TUI フレームワークです。各層は独立して完結しており、上位層は任意選択であるため、必要に応じて raw モードへ直接降りることができます。

```
Layer 6  アプリフレームワーク       Model, run, Command, Subscription, プロンプト, OSC 133 ゾーン
Layer 5  ウィジェットライブラリ     Block, Paragraph, List, Table, Chart, Tree, Menu, Dialog, Spinner
Layer 4  レイアウトエンジン         Rect, LayoutConstraint, TermLayout, Flex, FlexLayout, GridLayout
Layer 3  レンダリングエンジン       Cell, Buffer, Frame, DiffRender, Viewport, Terminal
Layer 2  スタイルと色               Color, Rgb, Hsl, Style, Theme, Modifier, ColorProfile
Layer 1  イベントシステム           Event, KeyEvent, MouseEvent, InputParser, EventStream
Layer 0  Raw 端末 I/O               RawTerminal, TerminalMode, TerminalSize, EscapeWriter
```

---

## Layer 0 — raw 端末 {#layer-0-raw-terminal}

端末モードを変更するには `RawTerminal` のメソッドを使用します。`TerminalMode` のフィールドは `core.term.raw` 内のバックエンドモジュールに制限されています。`TerminalSize` はセルグリッドおよび任意のピクセル寸法を公開フィールドとして露出します。

`Terminal.backend_mut()` はアクティブなバックエンドを排他的に借用します。Linux と macOS では `PosixTerminal` 参照を返します。Windows では `WindowsTerminal` 参照を返します。どちらの型もそれぞれのターゲット上で `core.term.raw` および `core.term` から利用できます。

Windows コンストラクタは標準入力および標準出力のコンソールモードを読み取ります。いずれかのハンドルがリダイレクトされている場合は `StreamError` で失敗することがあります。出力はバッファリングされます。部分書き込みの後にフラッシュが失敗した場合、フラッシュを再試行すると未確認の最初のバイトから再開されます。

macOS では、`core.term.raw.get_terminal_size(fd)` がそのディスクリプタのウィンドウサイズを読み取ります。ゼロのピクセル寸法は `Maybe.None` として返されます。ウィンドウサイズを報告できないディスクリプタは `StreamError` を返します。

`core.term.raw.screen.query_cursor_position(fd)` は `fd` に対して DSR リクエストを送信し、0 起算の `(row, column)` 座標を返します。呼び出す前に端末を raw モードにしてください。不正な完全応答は `InvalidData` を返します。不完全な応答は 100 ms でタイムアウトします。

`core.term.raw.query_background_color(fd)` は標準出力に OSC 11 を送信し、同じ期限内で `fd` から応答を読み取ります。終端として BEL または ST を受け付け、`Maybe<QueryRgb>` を返します。公開フィールド `r`、`g`、`b` には 8 ビット成分が格納されます。応答がない場合や不正な場合は `Maybe.None` を返します。

```verum
public type TerminalSize is {
    public columns: Int,
    public rows: Int,
    public pixel_width: Maybe<Int>,
    public pixel_height: Maybe<Int>,
};

// 各形状は BLINKING/STEADY のペアです — 単独の `Block`、`Line`、
// `Underline` はなく、3 番目のペアは `Line` ではなく `Bar` です。
type CursorShape is
    | BlinkingBlock     | SteadyBlock
    | BlinkingUnderline | SteadyUnderline
    | BlinkingBar       | SteadyBar;

type RawTerminal is { ... };
type EscapeWriter is { ... };

type ClearMode is
    | All            // 画面全体                 (CSI 2 J)
    | Purge          // 画面 + スクロールバック  (CSI 3 J)
    | AfterCursor    // カーソル → 画面末尾      (CSI 0 J)
    | BeforeCursor   // 先頭 → カーソル          (CSI 1 J)
    | CurrentLine    // 現在行                   (CSI 2 K)
    | UntilNewLine;  // カーソル → 行末          (CSI 0 K)

type TermCapabilities is { ... };

// `RawTerminal` は構築する型ではなくプロトコル（`core/term/raw/mod.vr:112`、
// Read + Write を拡張）です。`termios.vr` と `wincon.vr` が実装しており、
// プラットフォーム層から取得します。
t.enable_raw_mode() -> IoResult<()>          t.disable_raw_mode() -> IoResult<()>
t.enter_alternate_screen() -> IoResult<()>   t.leave_alternate_screen() -> IoResult<()>
t.size() -> IoResult<TerminalSize>           t.is_tty() -> Bool

// モードごとに Bool を取るセッターが 1 つ — enable_/disable_ ペアはありません。
t.set_mouse_capture(enable: Bool)   -> IoResult<()>
t.set_focus_events(enable: Bool)    -> IoResult<()>
t.set_bracketed_paste(enable: Bool) -> IoResult<()>
t.set_cursor_visible(visible: Bool) -> IoResult<()>
t.set_cursor_shape(shape: CursorShape) -> IoResult<()>

// EscapeWriter は Write を拡張し、カーソル移動と制御シーケンスを扱います。
ew.write_sequence(sequence: Text)              -> IoResult<()>
ew.write_csi(params: List<Int>, final_byte: Byte) -> IoResult<()>
ew.write_osc(code: Int, data: Text)            -> IoResult<()>
ew.write_dcs(data: Text)                       -> IoResult<()>
ew.move_to(col: Int, row: Int)                 -> IoResult<()>
ew.clear(mode: ClearMode)                      -> IoResult<()>
ew.begin_sync()                                 ew.end_sync()
```

ライターは完全なシーケンス、CSI パラメータリスト、または OSC および DCS ペイロードの所有権を取得します。バックエンドは呼び出し後にこれらの値をバッファリングできます。Layer 3 でスタイルを合成するには `Style` と描画用 `Buffer` を使用してください。

生の制御が必要な場合や、上位層がサポートしていない環境を対象とする場合は Layer 0 を使用してください。

---

## Layer 1 — イベント {#layer-1-events}

```verum
type Event is
    | Key(KeyEvent)
    | Mouse(MouseEvent)
    | Resize(ResizeEvent)
    | Paste(Text)
    | FocusGained | FocusLost;

// フィールドは 4 つではなく 3 つ — `state` はありません。
type KeyEvent is {
    code: KeyCode,
    modifiers: Modifiers,
    kind: KeyEventKind,
};

// ファンクションキーのバリアントは `F` ではなく `Fn`、エスケープキーは `Esc` ではなく
// `Escape` であり、`Media(MediaKey)` は存在しません。`Space` と
// `KeypadBegin` は実在し、以前は抜けていました。
type KeyCode is
    | Char(Char)
    | Fn(Int)                            // F1–F35
    | Backspace | Enter | Tab | BackTab
    | Escape | Space | Delete | Insert
    | Left | Right | Up | Down
    | Home | End | PageUp | PageDown
    | CapsLock | NumLock | ScrollLock
    | PrintScreen | Pause | Menu
    | KeypadBegin                        // NumLock オフ時のテンキー 5
    | Null;                              // Ctrl+Space または NUL バイト

type KeyEventKind is Press | Release | Repeat;

// `Modifiers` は大文字定数を持つビットのレコードです — 言語に
// `bitflags` 構文はありません。
type Modifiers is { bits: UInt8 };
// Modifiers.SHIFT / .CTRL / .ALT / .SUPER / .HYPER / .META
// m.contains(flag) -> Bool     m.is_empty() -> Bool
type MouseEvent is { kind: MouseEventKind, column: Int, row: Int, modifiers: Modifiers };
type MouseEventKind is
    | Down(MouseButton) | Up(MouseButton) | Drag(MouseButton)
    | Moved | ScrollDown | ScrollUp | ScrollLeft | ScrollRight;
type MouseButton is Left | Right | Middle;
type ResizeEvent is { columns: Int, rows: Int };   // `cols` ではなく `columns`

type InputParser is { ... };                      // ANSI FSM
InputParser.new() -> InputParser
parser.feed(bytes: &[Byte]) -> List<Event>

type EventStream is { ... };
EventStream.new(...)   EventStream.stdin()
stream.read()          // ブロッキング
stream.try_read()      // ノンブロッキング
stream.poll(...)       stream.drain_pending()      stream.reset()

// `next()` があるのは ASYNC 版であり、`poll_with_timeout` は
// どちらにも存在しません。
type AsyncEventStream is { ... };
AsyncEventStream.new(...)   AsyncEventStream.stdin()   astream.next()
```

---

## Layer 2 — スタイルと色 {#layer-2-style-colour}

```verum
// 16 色の ANSI カラーは base/Light ではなく base/Dark と命名されています — `DarkRed`
// は `Red` の暗い側であり、`Light*` ファミリーは一切存在しません。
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
    | Ansi256(Int)                  // `Indexed` ではなく、かつ UInt8 ではなく Int
    | TrueColor(Rgb)                // `Rgb(Rgb)` ではない
    | FromHsl(Hsl);                 // `Hsl(Hsl)` ではない

type Rgb is { public r: UInt8, public g: UInt8, public b: UInt8 };
type Hsl is { public h: Float, public s: Float, public l: Float };
type Lab is { public l: Float, public a: Float, public b: Float };

// パースは Rgb 上にあり Result ではなく Maybe を返します —
// `Color.from_hex` も `ColorError` も存在しません。
Rgb.from_hex(hex: &Text) -> Maybe<Rgb>          // "#RRGGBB" または "RRGGBB"
hex(h: Text) -> Color                            // core.term.style.color_utils
Rgb.to_hsl() -> Hsl              Hsl.to_rgb() -> Rgb
Rgb.to_lab() -> Lab              adapt_color(color: Color, profile: ColorProfile) -> Color

type ColorProfile is NoColor | Base16 | Ansi256 | TrueColor;
// プロファイルは `adapt_color` に外から渡します。core.term 内にプロファイルを
// 自動検出する機能はありません — `detect_color_profile` は存在しません。
darken(color: Rgb, amount: Float) -> Rgb    lighten(color: Rgb, amount: Float) -> Rgb
lerp_color(a: Rgb, b: Rgb, t: Float) -> Rgb gradient(start: Rgb, end: Rgb, steps: Int) -> List<Rgb>

type Modifier is bitflags {
    Bold, Dim, Italic, Underline, SlowBlink, RapidBlink,
    Reversed, Hidden, CrossedOut,
};

// modifier フィールドは 1 つではなく 2 つです。`Style` はパッチ適用可能で、
// `add_modifier` はパッチでオンにするもの、`sub_modifier` はオフにするものを表すため、
// API の欠落ではなく `.not_italic()` を表現できます。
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

## Layer 3 — レンダリング {#layer-3-rendering}

`Buffer` は端末の列を格納します。1 つの書記素は 2 列を占有することがあります。最初のセルがテキストとスタイルを保持し、2 番目のセルが継続（continuation）を記録します。マージでは、コピー先と要求された矩形の内側に収まる場合、両方の列が一緒にコピーされます。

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

`render_line()` は `" 界"` を返します。書記素の文字列に対しては、`Buffer.set_string` が継続セルを自動的に書き込み、次の列位置を返します。外部から渡された座標を読み取る前には `in_bounds(x, y)` を使用してください。`get` はセルを借用し、`get_mut` は排他的に借用します。セル上では、`grapheme()` がテキストを借用し、`style()` がスタイルを読み取り、`set_style` がその列役割を保持します。セルの等価比較には下線色も含まれます。

`Frame` はウィジェットに描画領域を与え、要求されたカーソル位置を記録します。`Viewport` は端末全体を覆うことも、インライン行を一定数確保することも、固定矩形を占有することもできます。`Terminal.new()` はプロセスの端末を開きます。その `draw` メソッドはフレームを描画し、バッファ間の差分をフラッシュします。バックエンドはカーソル可視性、消去、フラッシュを公開します。

---

## Layer 4 — レイアウト {#layer-4-layout}

`Rect.new(x, y, width, height)` で矩形を構築します。原点は符号付きです。非負の寸法は `width()` と `height()` で読み取ります。

```text
rect.area() -> Int              rect.contains(x, y) -> Bool
rect.left() / .right() / .top() / .bottom() -> Int
rect.is_empty() -> Bool         rect.centered(width, height) -> Rect
rect.intersection(&other) -> Rect               rect.union(&other) -> Rect
rect.inner(margin: Margin) -> Rect
// `split_horizontal` は 1 つの位置で分割してペアを返します — 制約ソルバーでは
// ありません。制約による分割は `TermLayout` です。
rect.split_horizontal(at: Int) -> (Rect, Rect)
rect.split_vertical(at: Int) -> (Rect, Rect)

type Margin is { top: Int, right: Int, bottom: Int, left: Int };   // CSS 順
Margin.uniform(n) / .horizontal(n) / .vertical(n) / .symmetric(h, v)

// 型名は `LayoutConstraint` です（`Constraint` は core.database にある別の型です）。
// `Fixed` は存在せず、固定サイズは `Length` です。また、`Fill` は単独ではなく重みを持ちます。
type LayoutConstraint is
    | Length(Int)               // セル単位の正確なサイズ
    | Min(Int) | Max(Int)
    | Percentage(Int)           // 0..=100
    | Ratio(Int, Int)           // 分子, 分母
    | Fill(Int);                // 残余領域の配分、重み > 0

type Direction is Horizontal | Vertical;

// `Flex` はビルダーではなく、余白をどう配分するかを表す列挙型（直和型）です。
type Flex is Start | Center | End | SpaceBetween | SpaceAround;

// `TermLayout` が Rect を分割します。`Fill` は重みを持ち、`margin` は
// `Margin` レコードを受け取り、`split` は値渡しで Rect を受け取ります。
TermLayout.horizontal() / TermLayout.vertical() -> TermLayout
    .constraints(cs: List<LayoutConstraint>)
    .margin(m: Margin)          // { top, right, bottom, left }
    .flex(f: Flex) / .spacing(n)
    .split(area: Rect) -> List<Rect>

// CSS モデル向けの別個なフレックスボックスエンジン:
FlexLayout.row() / .column()
    .wrap(..) .justify(..) .align_items(..) .align_content(..) .gap(..)
    .compute(..)

type GridLayout is { ... };
type GridTrack is Fixed(Int) | Fr(Float) | MinMax(Int, Int) | Auto;

// トラックはビルダーではなくコンストラクタ引数であり、結果は Rect の行のリストです —
// `GridAreas` 型は存在しません。
GridLayout.new(columns: List<GridTrack>, rows: List<GridTrack>) -> GridLayout
    .column_gap(n) / .row_gap(n) / .gap(n)
    .compute(&area: &Rect) -> List<List<Rect>>
```

---

## Layer 5 — ウィジェット {#layer-5-widgets}

### プロトコル {#protocols}

```verum
// core/term/widget/protocol.vr より。どちらも所有された `Rect` と
// `&mut Frame` ではなく BUFFER を受け取ります。また、ステートフル版も
// `render` という名前であり、`render_stateful` は存在しません。
// レシーバの違いにも注意してください: `Widget` は借用し、`StatefulWidget` は消費します。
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

### 基本ウィジェット {#primitive-widgets}

```verum
Block.new()
```

| | |
|---|---|
| `.title("  Title  ")` |  |
| `.title_alignment(Alignment.Center)` | Left \| Center \| Right |
| `.borders(Borders.ALL)` | `Borders` は直和型ではなくビットセットです。定数は `NONE`、`TOP`、`RIGHT`、`BOTTOM`、`LEFT`、`ALL` で、`.union(…)` で合成します |
| `.border_type(BorderType.Rounded)` | None \| Plain \| Rounded \| Double \| Thick \| Custom { chars } |
| `.border_style(Style.new().fg(Color.Cyan))` |  |
| `.padding(Margin.uniform(1))` |  |
| `.style(Style.new().bg(Color.TrueColor(Rgb.new(10, 10, 30))))` |  |
| `Paragraph.new()` | テキスト引数を取らず、テキストはビルダーで渡します |
| `.text([Line.raw("body"), Line.styled("hi", st)])` | `List<Line>` |
| `.block(Block.new().borders(Borders.ALL))` |  |
| `.alignment(Alignment.Left)` |  |
| `.wrap(Wrap.WordWrap)` | NoWrap \| WordWrap \| CharWrap |
| `.scroll((0, 0))` | `(x, y)` オフセット |
| `.style(Style.new().fg(Color.White))` |  |
| `Line.from(spans)` | 単一のスタイル付き行 — コンストラクタは `from` で、`Line.raw(text)` / `Line.styled(text, style)` で直接構築できます |
| `TextSpan.raw("text")` | インラインラン。スタイル付き形式は `TextSpan.styled("text", Style.new().fg(Color.Red))` |

スパン型は `TextSpan` です。単なる `Span` ではなく、しかも紛らわしい型が 1 つではなく 2 つ存在することを確認済みです。

```
grep -rnE '^ *public type (Span|TextSpan)\b' core/ --include='*.vr'
# core/term/widget/paragraph.vr   TextSpan   <- 目的の型
# core/meta/span.vr               Span = MetaSpan   (マクロ健全性)
# core/tracing/data.vr            Span              (トレーシングのスパン)
```

そのため類推で `Span.new(…)` と書くと、警告なしに `mount` で取り込んだ他の 2 つのいずれかに束縛されてしまいます。

### インタラクティブウィジェット {#interactive-widgets}

以下の各行は、それを宣言する `implement` ブロックから読み取ったものです。以前のページでもっともらしい形式が書かれていた箇所については、実際の形式を並記しています — 存在しなかったビルダーも、実在するビルダーとまったく同じように見えてしまうためです。

```verum
// --- 選択可能リスト --------------------------------------------------
type ListState is { selected: Maybe<Int>, offset: Int };
SelectableList.new(items)                 // items: List<Line>
    .block(Block.new())
    .highlight_style(Style.new().reversed())
    .highlight_symbol(">> ")
    .render(area, f.buffer, &mut state)

// --- テーブル --------------------------------------------------------
type TableState is { selected: Maybe<Int>, offset: Int };
// 列幅は `.widths(…)` ビルダーではなくコンストラクタ引数であり、
// 行/セル型は `TableRow` / `TableCell` です。
// `TableRow.new` はセルの TEXT を受け取り、`TableCell` はスタイル付きセル用です。
Table.new(rows, [LayoutConstraint.Length(8), LayoutConstraint.Fill(1)])
    .header(TableRow.new(["id", "name"]))
    .footer(TableRow.new(["", "2 rows"]))
    .column_spacing(1)
    .highlight_style(Style.new().bold())
    .highlight_spacing(HighlightSpacing.WhenSelected)

// --- ツリー ----------------------------------------------------------
type TreeState is {
    selected: Maybe<List<Int>>,   // 選択されたノードへのパス
    expanded: List<List<Int>>,    // 展開されたノードのパス群
    offset: Int,
};
Tree.new(items)                           // items: List<TreeItem<T>>
    .render(area, f.buffer, &mut state)

// --- メニュー --------------------------------------------------------
// メニューは縦方向であり、向きという設定項目はありません。水平タブには `Tabs` を使います。
Menu.new([
    MenuItem.new("New").shortcut("Ctrl+N"),
    MenuItem.separator(),
    MenuItem.new("Export").submenu([MenuItem.new("JSON")]),
])
    .highlight_style(Style.new().reversed())
    .shortcut_style(Style.new().dim())
    .render(area, f.buffer, &mut state)

// --- テキスト入力 ----------------------------------------------------
// 状態は `value` に加えて cursor/anchor のペアを保持します —
// 選択範囲は `Maybe<(Int, Int)>` フィールドではなく、両者の間のスパンです。
type TextInputState is {
    value: Text, cursor: Int, anchor: Int, scroll_offset: Int,
    undo: List<InputSnapshot>, redo: List<InputSnapshot>, history_cap: Int,
};
TextInput.new()
    .placeholder("type…")
    .mask('*')                            // パスワード欄: グリフをマスク
    .render(area, f.buffer, &mut state)

// --- ゲージ ----------------------------------------------------------
// `.label` は `TextSpan` を受け取ります。プレーンテキスト版は `.label_text` です。
TermGauge.new()
    .ratio(0.72)                          // 0.0..=1.0   (または .percent(72))
    .label_text("72%")
    .gauge_style(Style.new().fg(Color.Green))

// --- タブ ------------------------------------------------------------
Tabs.new(titles)                          // titles: List<Text>
    .select(current_index)
    .divider("|")

// --- スクロールバー --------------------------------------------------
type ScrollbarState is {
    content_length: Int, position: Int, viewport_length: Int,
};
// 向きによってコンストラクタを選びます。`Scrollbar.new` は存在しません。
Scrollbar.vertical()                      // または Scrollbar.horizontal()
    .thumb_style(Style.new().fg(Color.DarkGrey))
    .no_arrows()
    .render(area, f.buffer, &mut state)

// --- キャンバス ------------------------------------------------------
// 対角の隅を結ぶ対角線を描画します。両端とも可視範囲内です。
let node = Heap.new(LineShape.new(-2.0, 10.0, 2.0, 20.0, Color.Green));
Canvas.new().mode(CanvasMode.Block).x_bounds(-2.0, 2.0).y_bounds(10.0, 20.0)
    .paint(node as Heap<dyn Shape>)

// --- スパークライン / 棒グラフ ---------------------------------------
Sparkline.new(values)                     // values: List<Float>
    .max(100.0)
    .style(Style.new().fg(Color.Green))

// 棒グラフはバーのグループを受け取ります。個々のバーの設定は `Bar` 上にあります。
BarChart.new([BarGroup.new([Bar.new(3.0).label("mon")])])
    .bar_width(3)
    .bar_gap(1)

// --- ダイアログ ------------------------------------------------------
// 本文はコンストラクタ引数です。ボタンに `.primary()` はなく、
// どのボタンが強調されるかは `DialogState` が管理し、
// ボタンごとの設定項目は `.style` と `.focused_style` の 2 つです。
Dialog.new("Delete this file?")
    .title("Confirm")
    .buttons([DialogButton.new("Cancel"), DialogButton.new("Delete")])
    .width_percent(40)
    .render(area, f.buffer, &mut state)    // state: DialogState

// --- スピナー / 通知 -------------------------------------------------
// フレームセットはコンストラクタ引数であり、名前付きセットは関数です:
// `SpinnerFrames.dots()`、または短縮形の `Spinner.dots()`。
Spinner.dots()                            // = Spinner.new(SpinnerFrames.dots())
    .label_text("working…")
    .style(Style.new().fg(Color.Yellow))

// 通知はレベルから構築します: info / warning / error / success。
// `Notification.new` は存在しません。
Notification.warning("disk nearly full")
    .title("storage")
    .width(40)
    .render(area, f.buffer)
```

---

## Layer 6 — アプリケーションフレームワーク {#layer-6-application-framework}

Elm アーキテクチャのループです。`Model` を実装して `run` を呼び出します。

```verum
// core/term/app/app.vr より抜粋。関連型は `Message` ではなく `Msg`、
// `subscriptions` はリストではなく 1 つの `Subscription` を返し、
// 端末入力はサブスクリプションではなく `handle_event` を通じて届きます。
// `init`、`handle_event`、`subscriptions`、`on_quit` にはすべてデフォルト実装があり、
// 記述が必須なのは `update` と `view` の 2 つです。
type Model is protocol {
    type Msg;
    fn init(&self) -> Command<Self.Msg>;                   // デフォルトあり
    fn update(&mut self, msg: Self.Msg) -> Command<Self.Msg>;
    fn view(&self, frame: &mut Frame);
    fn handle_event(&self, event: Event) -> Maybe<Self.Msg>;  // デフォルトあり
    fn subscriptions(&self) -> Subscription<Self.Msg>;        // デフォルトあり
    fn on_quit(&mut self);                                    // デフォルトあり
}

type Command<Msg> is Noop | Perform(fn() -> Msg) | Async(...)
                   | Batch(...) | Sequence(...) | Tick(...) | Quit;
// 関連関数ではなくフリー関数です — `Command.none()` は存在しません。
none()            perform(|| msg)        task(future)
batch(cmds)       sequence(cmds)         tick(delay, || msg)
quit()

type Subscription<Msg> is None | Interval(Duration, fn() -> Msg)
                   | Every(Duration, fn(Instant) -> Msg)
                   | Once(Duration, fn() -> Msg)
                   | StreamSub(Heap<dyn AppStream<Msg>>)
                   | Batch(List<Subscription<Msg>>);
// こちらもフリー関数です。同名の Command ビルダーと衝突する場合は
// 別名で `core.term.app` から再エクスポートされます:
// `none` -> `sub_none`, `batch` -> `sub_batch`, `from_stream` -> `sub_from_stream`.
sub_none()        interval(period, || msg)      every(period, |at| msg)
once(delay, || msg)   sub_from_stream(stream)   sub_batch(subs)

// ユーザー独自の Msg を包むランタイムのエンベロープ。モデルが観測するのは
// 常に `Msg` のみであり、`AppMessage<Msg>` はループ内部で受け渡されます。
type AppMessage<Msg> is User(Msg) | TermEvent(Event) | Tick(Instant) | Quit;

fn run<M: Model>(initial: M) -> IoResult<()>    
```

### 例 {#example}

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

### インタラクティブプロンプト（非 TUI） {#interactive-prompts-non-tui}

これらの同期プロンプトは標準入力からキーイベントを読み取ります。選択プロンプトでは、Up と Down（または `k` と `j`）で選択肢を循環移動します。Space で複数選択の項目を切り替えます。Enter で強調表示されたインデックス、またはチェックされたインデックス群を元の順序で確定します。

Escape でキャンセルします。キャンセルまたは空の選択は、`select` では `Maybe.None` を、`multi_select` では空のリストを返します。空の選択肢リストを渡すと端末を開く前に返ります。確認プロンプトでは、Enter は既定の回答 `false` を確定します。

```verum
mount core.term.app.{confirm, select, multi_select, input, password};

confirm(message: Text)                        -> IoResult<Bool>
select(message: Text, options: &List<Text>)   -> IoResult<Maybe<Int>>
multi_select(message: Text, opts: &List<Text>) -> IoResult<List<Int>>
input(message: Text)                          -> IoResult<Text>
password(message: Text)                       -> IoResult<Text>
```

`core.shell.interactive` には、同じ名前で `IoResult` ラッパーを持たない第 2 のファミリーがあります — `confirm(prompt: &Text) -> Bool`、`select<T: Clone>(prompt: &Text, options: &[(Text, T)]) -> T`、`input_default`、`input_validated`、`input_required`。戻り値の型形状が異なるため、どちらか一方のみを `mount` してください。

### ルーターとコマンドパレット — 未出荷 {#router-and-command-palette-not-shipped}

:::caution{title="未出荷"}
`Router`、`Screen`、および `CommandPalette` は端末フレームワークの一部ではありません。確認済み:

```
grep -rlE '^ *(public )?type (App|Router|Screen|CommandPalette)\b' \
    core/term/ --include='*.vr' | wc -l          # 0
```

この `\b` には重要な意味があります。これがないとパターンが実在する `public type AppMessage` にも一致してしまい、コマンドがその根拠となるはずの注意書きと矛盾してしまうためです。

```
```

この宣言検索は `core/term/` を対象としています。他モジュールでは名前が重なる別の型が定義されています：`core/net/weft/router.vr` は HTTP の `Router` を提供し、`core/cli/runtime.vr` はコマンドラインの `App` を提供します。いずれも端末ナビゲーションやコマンドパレットのビルダーを提供するものではありません。

出荷済みの Layer 6 サーフェスは `core/term/app/mod.vr` の 5 つの再エクスポート — `grep '^public mount' core/term/app/mod.vr` — のみであり、それ以外は存在しません:

    Model, AppMessage, run, run_async          上記の Elm ループ
    Command  + none/perform/task/batch/sequence/tick/quit
    Subscription + none/interval/every/once/from_stream/batch
    confirm, select, input, multi_select, password
    SemanticZone, Politeness, write_semantic_zone

現在のマルチスクリーンのアプリは、現在の画面を状態に保持する 1 つの `Model` として書き、`handle_event` でそれを分岐させます。
:::

### アクセシビリティゾーン {#accessibility-zones}

`write_semantic_zone` はフレームと領域ではなく、エスケープ WRITER とゾーンの 2 引数を受け取ります。また、ゾーンは OSC 133 シェルゾーンです。`Heading` も `ListItem` も存在せず、最も近いものは宣言で将来の拡張と記されている `Region { role, label }` です。

```verum
type SemanticZone is
    | Prompt                                  // OSC 133;A
    | CommandInput                            // OSC 133;B
    | CommandOutput                           // OSC 133;C
    | CommandEnd { exit_code: Int }           // OSC 133;D
    | Region { role: Text, label: Text }      // 将来の拡張
    | Live { politeness: Politeness };        // 将来: ライブリージョン

type Politeness is Off | Polite | Assertive;
```

サーフェス — `core/term/app/accessibility.vr` ではレシーバを `&mut (dyn EscapeWriter)` と記述しています:

```text
write_semantic_zone(writer: &mut (dyn EscapeWriter), zone: SemanticZone)
    -> IoResult<()>

// 同じファイルにある名前付き短縮形:
mark_prompt_start(writer)     mark_command_input(writer)
```

レンダリング層は、シェル、端末マルチプレクサ、スクリーンリーダーが利用できる標準準拠の OSC 133 マーカーを出力します。

---

## 横断的イディオム {#cross-cutting-idioms}

### 差分レンダリング {#differential-rendering}

`Terminal.draw(|f| ...)` は新しい `Frame` を構築し、前のフレームとの差分を取って、変更されたセルだけを出力します。これによりちらつきのない滑らかなアニメーションが可能になります。

### スタイル合成 {#style-composition}

スタイルは加算的です — `Style.new().fg(Color.Red).bold()` のように段階的に構築できます。`Style.reset()` ですべてをクリアします。

### レスポンシブレイアウト {#responsive-layout}

```verum
let layout = if area.width() > 120 {
    TermLayout.horizontal().constraints(cs)
} else {
    TermLayout.vertical().constraints(cs)
};
```

---

## 関連項目 {#see-also}

- **[はじめに → ツアー](/ja/docs/getting-started/tour)** — 簡単な TUI の例。
- **[async → ストリーム](/ja/docs/stdlib/async)** — イベントストリーム。
- **[sys → raw 端末](/ja/docs/stdlib/sys)** — プラットフォームの termios / kqueue。
