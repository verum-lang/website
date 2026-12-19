---
sidebar_position: 1
title: "API リファレンス — ウィジェット"
description: "`core.term.widget` 内のすべてのウィジェットの完全なシグネチャリファレンス。"
locale: "ja"
canonicalId: "stdlib/term/reference/api-widgets"
canonicalSha256: "d299080d9b75e992"
slug: "/ja/docs/stdlib/term/reference/api-widgets"
---

# API リファレンス — ウィジェット {#api-reference-widgets}

すべてのウィジェットは `core.term.widget` に定義されています。ほとんどは `core.term.widget.*` および `core.term.app.*` から再エクスポートされています。このページは密なリファレンスです。ガイド付きの説明については[ウィジェットカタログ](../widgets/overview.md)を参照してください。

## プロトコル {#protocols}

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

## `Block` {#block}

```verum
Block.new() -> Block
    .title(text: Text) -> Self
    .title_alignment(a: Alignment) -> Self
    .borders(b: Borders) -> Self
    .border_type(t: BorderType) -> Self
    .border_style(s: Style) -> Self
    .style(s: Style) -> Self
    .padding(top: Int, right: Int, bottom: Int, left: Int) -> Self
    .inner(area: Rect) -> Rect
```

## `Paragraph` {#paragraph}

```verum
Paragraph.new() -> Paragraph
    .text(lines: List<Line>) -> Self
    .wrap(w: Wrap) -> Self           // NoWrap | WordWrap | CharWrap
    .alignment(a: Alignment) -> Self
    .block(b: Block) -> Self
    .scroll(offset: (Int, Int)) -> Self   // 単一の Int ではなく (x, y)
```

`Line.from(spans)` でスタイル付きスパンから行を構築するか、`first.then(second)` で 2 つのスパンを連結します。行の内容を検査するには次のメソッドを使用します。

| メソッド | 結果 |
|--------|--------|
| `line.spans()` | 表示順の読み取り専用スライス `&[TextSpan]`。 |
| `span.content()` | スパンが保持する `Text` への共有参照。 |
| `span.style()` | 参照したり別のスタイルの起点にしたりできる `Style` 値。 |

## `SelectableList` {#selectablelist}

```verum
SelectableList.new(items: &List<Text>) -> Self
    .block(b: Block) -> Self
    .highlight_style(s: Style) -> Self
    .highlight_symbol(sym: &Text) -> Self
    .render(area, f.buffer, &mut ListState)

// core/term/widget/list.vr より。`selected` はメソッドではなくフィールドです。
// また移動メソッドは `next` / `previous` であり、状態がリスト本体を保持しないため
// それぞれ総項目数を引数に取ります。
type ListState is { selected: Maybe<Int>, offset: Int };

ListState.new() -> ListState
ListState.with_selected(idx: Int) -> ListState
    fn next(&mut self, total: Int)
    fn previous(&mut self, total: Int)
    fn unselect(&mut self)
```

## `Table` {#table}

列幅はコンストラクタ引数であり、`.widths(…)` ビルダーは存在しません。行の型は `TableRow` で、その `new` はセルの**テキスト**を受け取ります。スタイル付きセルの型は `TableCell` です。

```verum
Table.new(rows: List<TableRow>, widths: List<LayoutConstraint>) -> Self
    .header(row: TableRow) -> Self
    .footer(row: TableRow) -> Self
    .block(b: Block) -> Self
    .style(s: Style) -> Self
    .highlight_style(s: Style) -> Self
    .highlight_symbol(sym: Text) -> Self
    .highlight_spacing(sp: HighlightSpacing) -> Self
    .column_spacing(n: Int) -> Self

TableRow.new(cells: List<Text>) -> TableRow
    .styled(cells: List<Text>, style: Style) -> TableRow   // コンストラクタ
    .height(h: Int) -> Self
    .style(s: Style) -> Self
    .bottom_margin(m: Int) -> Self

TableCell.raw(text: Text) / .styled(text: Text, style: Style)
         / .from_line(line: Line)
```

## `TextInput` {#textinput}

```verum
TextInput.new() -> TextInput
    .block(b: Block) -> Self
    .placeholder(t: Text) -> Self
    .placeholder_style(s: Style) -> Self
    .cursor_style(s: Style) -> Self
    .selection_style(s: Style) -> Self
    .mask(ch: Char) -> Self           // パスワード入力用

TextInputState.new() -> TextInputState
    .with_value(t: Text) -> Self
    .history_cap(n: Int) -> Self

    // 選択
    fn has_selection(&self) -> Bool
    fn selection_range(&self) -> (Int, Int)
    fn selected_text(&self) -> Text
    fn select_all(&mut self)
    fn clear_selection(&mut self)

    // 履歴
    fn undo(&mut self) -> Bool
    fn redo(&mut self) -> Bool

    // 編集
    fn insert_char(&mut self, ch: Char)
    fn insert_text(&mut self, t: &Text)
    fn delete_backward(&mut self)
    fn delete_forward(&mut self)
    fn delete_word_backward(&mut self)
    fn delete_word_forward(&mut self)
    fn kill_to_end(&mut self) -> Text
    fn kill_to_start(&mut self) -> Text
    fn delete_selection(&mut self) -> Text
    fn clear(&mut self)

    // 移動 (extend_selection: bool)
    fn move_left(&mut self, extend: Bool)
    fn move_right(&mut self, extend: Bool)
    fn move_word_left(&mut self, extend: Bool)
    fn move_word_right(&mut self, extend: Bool)
    fn move_home(&mut self, extend: Bool)
    fn move_end(&mut self, extend: Bool)

    // クリップボード
    fn copy(&self) -> Text
    fn cut(&mut self) -> Text
    fn paste(&mut self, t: &Text)

    // Emacs キーバインド付きデフォルトディスパッチャ
    fn handle_key(&mut self, ke: KeyEvent) -> Bool
```

デフォルトのキーバインド（`handle_key` 経由）:

| キー | 操作 |
|---|---|
| Ctrl+A / Home | 行頭へ移動 |
| Ctrl+E / End | 行末へ移動 |
| Ctrl+B / ← | 左へ 1 書記素移動 |
| Ctrl+F / → | 右へ 1 書記素移動 |
| Alt+B / Ctrl+← | 左へ 1 単語移動 |
| Alt+F / Ctrl+→ | 右へ 1 単語移動 |
| Ctrl+K | 行末まで削除（キル） |
| Ctrl+U | 行頭まで削除（キル） |
| Ctrl+W / Ctrl+Backspace | 前の単語を削除 |
| Alt+D / Ctrl+Delete | 次の単語を削除 |
| Ctrl+H / Backspace | 後方削除 |
| Ctrl+D / Delete | 前方削除 |
| Ctrl+Z | 元に戻す（Undo） |
| Ctrl+Y | やり直し（Redo） |
| Shift+矢印 | 選択範囲を拡張 |

## `TextArea` {#textarea}

```verum
TextArea.new() -> TextArea
    .block(b: Block) -> Self
    .cursor_style(s: Style) -> Self
    .selection_style(s: Style) -> Self
    .line_numbers(on: Bool) -> Self
    .line_number_style(s: Style) -> Self
    .wrap(w: WrapMode) -> Self        // NoWrap | CharWrap | WordWrap
    .tab_width(n: Int) -> Self

TextAreaState.new() -> TextAreaState
    .from_text(t: &Text) -> Self
    fn to_text(&self) -> Text
    fn has_selection(&self) -> Bool
    fn selection_range(&self) -> (Pos, Pos)
    fn undo(&mut self) -> Bool
    fn redo(&mut self) -> Bool
    fn insert_char(&mut self, ch: Char)
    fn insert_text(&mut self, t: &Text)
    fn insert_newline(&mut self)
    fn delete_backward(&mut self)
    fn delete_forward(&mut self)
    fn move_left / right / up / down / line_start / line_end / document_start / document_end
    fn copy(&self) -> Text
    fn cut(&mut self) -> Text
    fn paste(&mut self, t: &Text)
    fn handle_key(&mut self, ke: KeyEvent) -> Bool
```

## `Dropdown<T>` {#dropdown}

```verum
Dropdown.new(items: List<T>, label_fn: fn(&T) -> Text) -> Dropdown<T>
    .placeholder(t: Text) -> Self
    .closed_block(b: Block) -> Self
    .open_block(b: Block) -> Self
    .highlight_style(s: Style) -> Self
    .chevron_style(s: Style) -> Self
    .placeholder_style(s: Style) -> Self
    .search_style(s: Style) -> Self
    .max_visible(n: Int) -> Self
    .searchable(on: Bool) -> Self

DropdownState.new() -> DropdownState
    .with_selected(idx: Int) -> Self
    fn toggle(&mut self)
    fn close(&mut self)
    fn open_it(&mut self)
    fn selected_index(&self) -> Maybe<Int>
    fn handle_key<T>(&mut self, d: &Dropdown<T>, ke: KeyEvent) -> Bool
```

## `TermSplit` {#termsplit}

```verum
TermSplit.horizontal() -> TermSplit
TermSplit.vertical()   -> TermSplit
    .divider_style(s: Style) -> Self
    .dragging_style(s: Style) -> Self
    .show_divider(on: Bool) -> Self
    .divider_width(n: Int) -> Self
    .min_first(n: Int) -> Self
    .min_second(n: Int) -> Self

    fn layout(&self, area: Rect, state: &SplitState) -> (Rect, Rect, Rect)
    fn render_divider(&self, area: Rect, buf: &mut Buffer, state: &SplitState)

SplitState.ratio(r: Float) -> SplitState
SplitState.fixed(n: Int)   -> SplitState
    fn resize(&mut self, delta, available, min_first, min_second)
    fn set_ratio(&mut self, r: Float)
    fn set_fixed(&mut self, n: Int)
    fn focus_next(&mut self)
    fn handle_resize_key(&mut self, split: &TermSplit, area: Rect, ke: KeyEvent, step: Int) -> Bool
    fn handle_mouse(&mut self, split: &TermSplit, area: Rect, me: MouseEvent) -> Bool
```

## その他のウィジェット {#other-widgets}

以下のウィジェットは[ウィジェットカタログ](../widgets/overview.md)にインラインで記載されています。いずれも `Widget` または `StatefulWidget` を実装しており、コンストラクタはウィジェットごとに異なります。

```verum
TermGauge.new()                       // 続けて .ratio(f) または .percent(n)
Tabs.new(titles: List<Text>)
Scrollbar.vertical() / .horizontal()  // 向きによってコンストラクタを選択。
                                      // Scrollbar.new は存在しません
Canvas.new()                          // .x_bounds(min, max) は 2 つの Float を取ります。
                                      // .paint は Shape を取ります
Sparkline.new(data: List<Float>) / .empty()
BarChart.new(groups: List<BarGroup>) / .empty()
Tree.new(items: List<TreeItem<T>>)
Menu.new(items: List<MenuItem>)
Dialog.new(body: Text)                // 本文はコンストラクタ引数
DialogButton.new(label) / .styled(label, style, focused_style)
Spinner.new(frames: SpinnerFrames)    // または以下の短縮形
Spinner.dots() / .line() / .moon() / .earth() / .arrows() / .blocks()
Notification.info(msg) / .warning(msg) / .error(msg) / .success(msg)
                                      // レベルから構築。Notification.new は
                                      // 存在しません
```
