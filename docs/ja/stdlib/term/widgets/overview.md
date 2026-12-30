---
sidebar_position: 1
title: "ウィジェットカタログ"
description: "すべての組み込みウィジェットの概要と最小使用例の一覧。"
locale: "ja"
canonicalId: "stdlib/term/widgets/overview"
canonicalSha256: "24daee6c05b0ee70"
slug: "/ja/docs/stdlib/term/widgets/overview"
status: partial
status_detail: "core.term.widget にある 19 種類の組み込みウィジェットのカタログです。core-tests/term/widget/* において 19 個中 18 個のウィジェットスイートがインタプリタ下で通過していますが、widget/canvas は未検証のままであり、ネイティブ AOT パリティは別途追跡されています。"
---

# ウィジェットカタログ {#widget-catalogue}

`core.term.widget` には 19 種類の合成可能なウィジェットが含まれています。そのうち 18 種類は `Widget`（ステートレス）または `StatefulWidget`（関連する `State` 型を持つ）を実装しています。`TermSplit` は `layout` でペイン矩形を計算し、`render_divider` で境界線を描画します。また、`core.term.widget` および `core.term` では 4 つの型に短い再エクスポート別名が用意されています：`TextSpan`（`Span`）、`TableRow`（`Row`）、`TermGauge`（`Gauge`）、`TermSplit`（`Split`）。

## クイックスタート {#quick-start}

角丸の `Block` 枠とスタイル付き `Paragraph` を組み合わせ、ヘッドレスの `Buffer` に描画します：

```verum
mount core.term.layout.{Rect};
mount core.term.render.{Buffer};
mount core.term.style.{Color, Style};
mount core.term.widget.{Block, BorderType, Borders, Line, Paragraph, Widget};

fn main() {
    let panel = Block.new()
        .title(" Logs ")
        .borders(Borders.ALL)
        .border_type(BorderType.Rounded)
        .style(Style.new().fg(Color.Cyan));
    let para = Paragraph.new()
        .text([Line.raw("First line"), Line.styled("Second", Style.new().bold())])
        .block(panel);
    let mut buf = Buffer.new(30, 6);
    para.render(Rect.new(0, 0, 30, 6), &mut buf);
    assert_eq(buf.height(), 6);
    print("term widget overview ok");
}
```

## コンテナと枠線 {#containers-framing}

### `Block` {#block}
枠線・タイトル・パディングを提供する汎用フレーミングウィジェットです。

```verum
Block.new()
    .title(" Logs ")
    .borders(Borders.ALL)
    .border_type(BorderType.Rounded)
    .style(Style.new().fg(Color.Cyan))
```

カスタム枠線を使うには、`border_type` に `BorderType.Custom { chars }` を渡します。`chars` は各辺（`top`、`bottom`、`left`、`right`）と各角（`top_left`、`top_right`、`bottom_left`、`bottom_right`）のグリフを持つ `BorderChars` レコードとして構築します。

### `Split` {#split}
対話的な区切り線を備えた 2 ペインレイアウト（水平または垂直）です。ペインの比率・固定幅は `SplitState`（`SplitState.ratio` または `SplitState.fixed`）に保持します。

```verum
let state = SplitState.ratio(0.3);
let (left, div, right) = TermSplit.horizontal().layout(area, &state);
TermSplit.horizontal().render_divider(div, buf, &state);
```

## テキスト {#text}

### `Paragraph` {#paragraph}
`NoWrap`、`CharWrap`、`WordWrap` に対応するスタイル付き複数行テキストです。

```verum
Paragraph.new()
    .text([Line.raw("First line"), Line.styled("Second", Style.new().bold())])
    .wrap(Wrap.WordWrap)          // NoWrap | WordWrap | CharWrap
    .alignment(Alignment.Center)
```

## リストとテーブル {#lists-tables}

`Model.view(&self, frame: &mut Frame)` の内部では、ステートフルウィジェットを `frame.render_stateful_widget(widget, area, &mut state)` で描画します（ユニットテストやカスタムパイプラインでは独立した `&mut Buffer` に直接描画し、`TermSplit.render_divider` のようなヘルパーには `frame.buffer_mut()` を借用してください）。

### `SelectableList` {#selectablelist}
スクロール可能な単一選択リストです。`new` と `highlight_symbol` は所有値（`List<Line>` と `Text`）を受け取ります。

```verum
SelectableList.new(items)
    .block(Block.new().title("Files"))
    .highlight_style(Style.new().reversed())
    .highlight_symbol("> ")
    .render(area, &mut buf, &mut state);
```

### `Table` {#table}
列ごとの `LayoutConstraint` 幅を持つ構造化テーブルです。列幅はコンストラクタ引数であり `.widths(…)` ビルダーは存在しません。行の型は `TableRow`（別名 `Row`）です。

```verum
Table.new(rows, [LayoutConstraint.Percentage(40),
                 LayoutConstraint.Percentage(60)])
    .header(TableRow.new(["Name", "Value"]))
    .highlight_spacing(HighlightSpacing.WhenSelected)
    .render(area, &mut buf, &mut state);
```

### `Tree<T>` {#tree}
展開・折りたたみ、接続線、パスベース選択を備えた入れ子ツリーです。

```verum
Tree.new(items)
    .highlight_style(Style.new().bg(Color.Blue).fg(Color.White))
    .highlight_symbol("> ")
    .render(area, &mut buf, &mut state);
```

## 入力 {#input}

### `TextInput` {#textinput}
選択、Undo/Redo、クリップボード、書記素カーソル、Emacs キーバインドを備えた 1 行エディタです。

```verum
TextInput.new()
    .block(Block.new().title("Search"))
    .placeholder("type here…")
    .render(area, &mut buf, &mut state);
```

### `TextArea` {#textarea}
行配列ストレージ、行番号表示、タブ展開を備えた複数行エディタです。

```verum
TextArea.new()
    .line_numbers(true)
    .wrap(WrapMode.NoWrap)
    .render(area, &mut buf, &mut state);
```

### `Dropdown<T>` {#dropdown}
オプションのインクリメンタル検索を備えた選択ウィジェットです。

```verum
Dropdown.new(items, |x| x.name.clone())
    .searchable(true)
    .max_visible(8)
    .render(area, &mut buf, &mut state);
```

### `Menu` {#menu}
サブメニュー、ショートカット、無効項目、区切り線を備えた垂直メニューです。

```verum
Menu.new([
    MenuItem.new("New").shortcut("Ctrl+N"),
    MenuItem.new("Open").shortcut("Ctrl+O"),
    MenuItem.separator(),
    MenuItem.new("Export").submenu([
        MenuItem.new("JSON"),
        MenuItem.new("CSV"),
    ]),
])
```

### `Dialog` {#dialog}
ボタン付きのモーダルウィンドウです。

```verum
Dialog.new("Save changes?")
    .buttons([DialogButton.new("Save"), DialogButton.new("Discard"), DialogButton.new("Cancel")])
```

## 進捗とフィードバック {#progress-feedback}

### `Gauge` {#gauge}
滑らかなプログレスバー（8 段階のサブセル表示 ▏▎▍▌▋▊▉█）。`TermGauge` は `Gauge` として再エクスポートされ、`.percent(Int)` または `.ratio(Float)` を受け付けます。

```verum
TermGauge.new().percent(state.progress).style(Style.new().fg(Color.Green))
```

### `Spinner` {#spinner}
フレームベースのアニメーション（`dots`、`line`、`moon`、`earth`、`arrows`、`blocks`、および `Spinner.new` 経由の `SpinnerFrames.dots_pulse()`）です。

```verum
Spinner.dots().label_text("Loading…").render(area, &mut buf, &mut state);
```

### `Notification` {#notification}
重大度 `NotificationLevel`（`Info`、`Warning`、`Error`、`Success`）付きのトースト通知です。

```verum
Notification.success("Saved!").title("IO").width(40).render(area, buf);
```

### `Scrollbar` {#scrollbar}
細いスクロールインジケータ（垂直または水平）です。

```verum
// Orientation picks the constructor; there is no `Scrollbar.new`, and
// `ScrollbarOrientation` has two variants — Vertical and Horizontal.
Scrollbar.vertical()
    .render(area, &mut buf, &mut state);
```

## チャート {#charts}

### `Sparkline` {#sparkline}
8 段階の Unicode ブロック文字を用いたコンパクトな棒グラフです。

```verum
Sparkline.new(data).bar_style(Style.new().fg(Color.Yellow))
```

### `BarChart` {#barchart}
バーごとのラベルと値を備えたグループ化棒グラフ（垂直または水平）です。

```verum
BarChart.new(groups).bar_width(4).group_gap(2).direction(Direction.Vertical)
```

### `Canvas` {#canvas}
点字（Braille）セルは 2×4 ドット、半ブロックセルは 1×2 ピクセル、ブロックセルは 1 ピクセルを保持します。各ワールド座標範囲の両端が表示されます。最小の x が最左ピクセル、最小の y が最下ピクセルに対応し、線分は両端点を含みます。

```verum
let node = Heap.new(LineShape.new(-2.0, 10.0, 2.0, 20.0, Color.Green));
Canvas.new().mode(CanvasMode.Block).x_bounds(-2.0, 2.0).y_bounds(10.0, 20.0)
    .paint(node as Heap<dyn Shape>)
```

VBC インタプリタでは、図形を所有するキャンバスを解放する際に、図形の破棄時に `typed destruction lacks a concrete owned declaration` が報告されることがあります。

## ナビゲーション {#navigation}

### `Tabs` {#tabs}
区切り文字付きの 1 行タブバーです。

```verum
Tabs.new(["Overview", "Metrics", "Logs"]).select(1).divider(" | ")
```

---

すべてのウィジェットのコンストラクタ、ビルダー、および状態メソッドの完全なシグネチャについては、[API リファレンス — ウィジェット](../reference/api-widgets)を参照してください。
