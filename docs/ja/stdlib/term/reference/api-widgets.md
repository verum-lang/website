---
sidebar_position: 1
title: "API リファレンス — ウィジェット"
description: "core.term.widget に含まれる全ウィジェットの完全なシグネチャリファレンス。"
locale: "ja"
canonicalId: "stdlib/term/reference/api-widgets"
canonicalSha256: "8cef2bd2f2e751ec"
slug: "/ja/docs/stdlib/term/reference/api-widgets"
status: partial
status_detail: "core-tests/term/widget/{barchart, block, dialog, dropdown, gauge, input, list, menu, notification, paragraph, scrollbar, sparkline, spinner, split, table, tabs, textarea, tree} において、19 種類中 18 種類の組み込みウィジェットがインタプリタ下で通過しています。widget/canvas は未検証のままであり、ネイティブ AOT パリティは別途追跡されています。"
---

# API リファレンス — ウィジェット {#api-reference-widgets}

19 種類すべてのウィジェット構造体とその状態型は `core.term.widget` に定義されており、`core.term.widget.*` とルートモジュール `core.term.*` の両方から再エクスポートされています。以下の 4 つの型は、それぞれの末端サブモジュールでは正式名を維持しつつ、これらの再エクスポートでは短縮エイリアスを使用しています：`TextSpan`（`Span`）、`TableRow`（`Row`）、`TermGauge`（`Gauge`）、`TermSplit`（`Split`）。以下で参照されている関連設定型（`BorderChars`、`ScrollbarOrientation`、`CanvasMode`、`Marker`、`Shape`、`SparkDirection`、`BarSet`、`Pos`）は、`core.term` ではなく `core.term.widget` からエクスポートされます。`core.term.app` はウィジェットではなくアプリケーションフレームワーク（`Model`、`Command`、`Subscription`、プロンプト、アクセシビリティ）をエクスポートします。このページは簡潔なリファレンスです。順を追った解説については[ウィジェットカタログ](../widgets/overview.md)を参照してください。

## クイックスタート {#quick-start}

`Block` の内側矩形を計算し、枠付き `Paragraph` をオフスクリーンの `Buffer` に描画します：

```verum
mount core.term.layout.{Rect};
mount core.term.render.{Buffer};
mount core.term.style.{Style};
mount core.term.widget.{Alignment, Block, Borders, Line, Paragraph, Widget};

fn main() {
    let block = Block.new()
        .title("Status")
        .title_alignment(Alignment.Center)
        .borders(Borders.ALL);
    let inner = block.inner(Rect.new(0, 0, 20, 5));
    assert_eq(inner.width(), 18);
    assert_eq(inner.height(), 3);
    let para = Paragraph.new()
        .text([Line.raw("Ready")])
        .block(block)
        .style(Style.new());
    let mut buf = Buffer.new(20, 5);
    para.render(Rect.new(0, 0, 20, 5), &mut buf);
    assert_eq(buf.width(), 20);
    print(f"term widgets ok: inner={inner.width()}x{inner.height()}");
}
```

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

`Block` は `Widget` と `Styled` を実装します。ビルダーメソッドは `self` を値で消費して `Block` を返し、`inner` は `&self` を借用します。

```verum
public type BorderType is
    | None
    | Plain
    | Rounded
    | Double
    | Thick
    | Custom { public chars: BorderChars };

public type Alignment is Left | Center | Right;
```

| メソッド | 効果 |
| --- | --- |
| `Block.new() -> Block` | `Borders.NONE`、`BorderType.Rounded`、`Alignment.Left`、`Margin.ZERO` でブロックを作成 |
| `.title(self, title: Text) -> Block` | 上枠線のタイトルを設定 |
| `.title_alignment(self, align: Alignment) -> Block` | タイトルの配置を設定（`Left`、`Center`、`Right`） |
| `.borders(self, borders: Borders) -> Block` | 枠線を描画する辺を選択（`NONE`、`TOP`、`RIGHT`、`BOTTOM`、`LEFT`、`ALL`、または `.union(other)`） |
| `.border_type(self, bt: BorderType) -> Block` | 枠線の罫線グリフを選択（`None`、`Plain`、`Rounded`、`Double`、`Thick`、または `Custom`） |
| `.border_style(self, style: Style) -> Block` | 枠線グリフとタイトルに適用するスタイルを設定 |
| `.style(self, style: Style) -> Block` | 背景およびコンテンツ塗りつぶしスタイルを設定（`Styled`） |
| `.padding(self, padding: Margin) -> Block` | 内側コンテンツを `Margin` 分だけ内側に寄せる |
| `.inner(&self, area: Rect) -> Rect` | 枠線とパディングを除いた残りの内側領域を計算 |

## `Paragraph` {#paragraph}

`Paragraph` は `Widget` と `Styled` を実装します。`TextSpan` は `core.term.widget` と `core.term` から `Span` として再エクスポートされます。

```verum
public type Wrap is
    | NoWrap
    | WordWrap
    | CharWrap;
```

| メソッド | 効果 |
| --- | --- |
| `Paragraph.new() -> Paragraph` | 空の段落を作成（`Wrap.NoWrap`、`Alignment.Left`、スクロール `(0, 0)`） |
| `.text(self, text: List<Line>) -> Paragraph` | 表示する行を設定 |
| `.wrap(self, wrap: Wrap) -> Paragraph` | 折り返しモードを選択（`NoWrap`、`WordWrap`、`CharWrap`） |
| `.alignment(self, alignment: Alignment) -> Paragraph` | 行の水平方向の配置を設定 |
| `.block(self, block: Block) -> Paragraph` | 段落を `Block` で囲む |
| `.style(self, style: Style) -> Paragraph` | ベーススタイルを設定（`Styled`） |
| `.scroll(self, scroll: (Int, Int)) -> Paragraph` | セル／行単位で `(horizontal_offset, vertical_offset)` を設定 |

スタイル付きテキストランから行を構築するには、`Line.from(spans)`、`Line.raw(text)`、`Line.styled(text, style)` を使用するか、`first.then(second)` で 2 つの `TextSpan` 値を連結します。スパンと行の検査には次のメソッドを使用します。

| メソッド | 戻り値 |
| --- | --- |
| `TextSpan.raw(content: Text) -> TextSpan` | スタイルなしのランを構築 |
| `TextSpan.styled(content: Text, style: Style) -> TextSpan` | スタイル付きのランを構築 |
| `span.content(&self) -> &Text` | ランの `Text` への共有参照 |
| `span.style(&self) -> Style` | ランの `Style` のコピー |
| `span.width(&self) -> Int` | 端末カラム単位の表示幅 |
| `line.spans(&self) -> &[TextSpan]` | 表示順のランの読み取り専用スライス |
| `line.width(&self) -> Int` | すべてのスパンの合計表示幅 |

## `SelectableList` {#selectablelist}

`SelectableList` は `Styled` と、`type State = ListState` を持つ `StatefulWidget` を実装します。`new` と `highlight_symbol` はどちらも所有値（`List<Line>` と `Text`）を受け取ります。

```verum
public type ListState is {
    public selected: Maybe<Int>,
    public offset: Int,
};
```

| メソッド | 効果 |
| --- | --- |
| `SelectableList.new(items: List<Line>) -> SelectableList` | 所有された `Line` 項目からリストを作成（デフォルトの記号は `">> "`） |
| `.block(self, block: Block) -> SelectableList` | リストを `Block` で囲む |
| `.style(self, style: Style) -> SelectableList` | ベーススタイルを設定（`Styled`） |
| `.highlight_style(self, style: Style) -> SelectableList` | 選択行のスタイルを設定 |
| `.highlight_symbol(self, symbol: Text) -> SelectableList` | 選択行の前に描画するプレフィックスを設定 |
| `ListState.new() -> ListState` | オフセット `0` の未選択状態を作成 |
| `ListState.with_selected(idx: Int) -> ListState` | 項目 `idx` が選択された状態を作成 |
| `state.next(&mut self, total: Int)` | 選択を 1 つ進める（`total - 1` から `0` へ折り返し） |
| `state.previous(&mut self, total: Int)` | 選択を 1 つ戻す（`0` から `total - 1` へ折り返し） |
| `state.unselect(&mut self)` | `selected` を `Maybe.None` にクリア |

## `Table` {#table}

列幅はコンストラクタ引数として渡します。`.widths(...)` ビルダーはありません。`TableRow` は `core.term.widget` と `core.term` から `Row` として再エクスポートされます。`TableRow.new` はセルの `Text` 値を受け取り、`TableCell` は個別にスタイル設定されたセルを表します。`Table` は `type State = TableState` を持つ `StatefulWidget` を実装します。

```verum
public type HighlightSpacing is Always | WhenSelected | Never;

public type TableState is {
    selected: Maybe<Int>,
    offset: Int,
};
```

| メソッド | 効果 |
| --- | --- |
| `Table.new(rows: List<TableRow>, widths: List<LayoutConstraint>) -> Table` | 行リストと列制約を指定してテーブルを作成 |
| `.header(self, row: TableRow) -> Table` | 任意のヘッダ行を設定 |
| `.footer(self, row: TableRow) -> Table` | 任意のフッタ行を設定 |
| `.block(self, block: Block) -> Table` | テーブルを `Block` で囲む |
| `.style(self, style: Style) -> Table` | テーブルのベーススタイルを設定 |
| `.highlight_style(self, style: Style) -> Table` | 選択行に適用するスタイルを設定 |
| `.highlight_symbol(self, sym: Text) -> Table` | 選択行のプレフィックスを設定 |
| `.highlight_spacing(self, hs: HighlightSpacing) -> Table` | ハイライト記号用カラムの確保方式を制御 |
| `.column_spacing(self, spacing: Int) -> Table` | 列間のセル間隔を設定（デフォルト `1`） |
| `TableRow.new(cells: List<Text>) -> TableRow` | テキスト文字列からスタイルなしの行を構築 |
| `TableRow.styled(cells: List<Text>, style: Style) -> TableRow` | 均一にスタイル設定された行を構築 |
| `row.height(self, h: Int) -> TableRow` | 行の高さを設定（行数単位、デフォルト `1`） |
| `row.style(self, s: Style) -> TableRow` | 行スタイルを設定 |
| `row.bottom_margin(self, m: Int) -> TableRow` | 行の下側の余白を設定（デフォルト `0`） |
| `TableCell.raw(text: Text) -> TableCell` | プレーンなセルを作成 |
| `TableCell.styled(text: Text, style: Style) -> TableCell` | スタイル付きセルを作成 |
| `TableCell.from_line(line: Line) -> TableCell` | 既存の `Line` からセルを作成 |
| `TableState.new() -> TableState` | 未選択のテーブル状態を作成 |
| `TableState.with_selected(idx: Int) -> TableState` | 行 `idx` が選択されたテーブル状態を作成 |
| `state.select(&mut self, index: Maybe<Int>)` | 選択行を設定またはクリア |
| `state.next(&mut self, total: Int)` | 下に移動（`total - 1` でクランプ） |
| `state.previous(&mut self)` | 上に移動（`0` でクランプ） |
| `state.first(&mut self)` | 行 `0` へ移動 |
| `state.last(&mut self, total: Int)` | 行 `(total - 1).max(0)` へ移動 |

## `TextInput` {#textinput}

`TextInput` は `Styled` と、`type State = TextInputState` を持つ `StatefulWidget` を実装します。`TextInputState.new()` と `TextInputState.with_value(value)` はどちらも関連コンストラクタです。

| メソッド | 効果 |
| --- | --- |
| `TextInput.new() -> TextInput` | 単一行テキスト入力を作成 |
| `.block(self, block: Block) -> TextInput` | 入力欄を `Block` で囲む |
| `.style(self, style: Style) -> TextInput` | ベーススタイルを設定（`Styled`） |
| `.placeholder(self, text: Text) -> TextInput` | 値が空のときに表示するテキストを設定 |
| `.placeholder_style(self, style: Style) -> TextInput` | プレースホルダのスタイルを設定 |
| `.cursor_style(self, style: Style) -> TextInput` | カーソルセルのスタイルを設定 |
| `.selection_style(self, style: Style) -> TextInput` | 選択範囲ハイライトのスタイルを設定 |
| `.mask(self, ch: Char) -> TextInput` | 各書記素を `ch` でマスク表示（パスワード入力など） |
| `TextInputState.new() -> TextInputState` | 空のエディタ状態を作成（デフォルトの Undo 上限は `64`） |
| `TextInputState.with_value(value: Text) -> TextInputState` | `value` で初期化し、カーソルを末尾に置いた状態を作成 |
| `state.history_cap(self, cap: Int) -> TextInputState` | 保持する Undo スナップショットの上限を設定（`>= 1` にクランプ） |
| `state.has_selection(&self) -> Bool` | アンカーとカーソルが異なる場合に `true` を返す |
| `state.selection_range(&self) -> (Int, Int)` | 昇順の `(start, end)` バイトオフセットを返す |
| `state.selected_text(&self) -> Text` | 選択中の部分文字列を返す（未選択なら空） |
| `state.select_all(&mut self)` / `.clear_selection(&mut self)` | テキスト全体を選択、または選択範囲をカーソル位置に解除 |
| `state.undo(&mut self) -> Bool` / `.redo(&mut self) -> Bool` | 編集履歴を戻る／進む |
| `state.insert_char(&mut self, ch: Char)` / `.insert_text(&mut self, text: &Text)` | カーソル位置に挿入（選択範囲があれば置換） |
| `state.delete_backward(&mut self)` / `.delete_forward(&mut self)` | カーソル直前または直後の 1 書記素（あるいは選択範囲）を削除 |
| `state.delete_word_backward(&mut self)` / `.delete_word_forward(&mut self)` | カーソル直前または直後の単語を削除 |
| `state.kill_to_end(&mut self) -> Text` / `.kill_to_start(&mut self) -> Text` | カーソルから行末または行頭までを削除して返す |
| `state.delete_selection(&mut self) -> Text` / `.clear(&mut self)` | 選択範囲を削除、またはバッファ全体をクリア |
| `state.move_left` / `move_right` / `move_word_left` / `move_word_right` / `move_home` / `move_end(&mut self, extend_selection: Bool)` | キャレットを移動（`extend_selection` が `true` の場合は選択範囲を拡張） |
| `state.copy(&self) -> Text` / `.cut(&mut self) -> Text` / `.paste(&mut self, text: &Text)` | ウィジェットレベルのクリップボードヘルパー |
| `state.handle_key(&mut self, ke: KeyEvent) -> Bool` | 標準の Emacs / readline キーバインドを処理し、処理済みなら `true` を返す |

デフォルトのキーバインド（`handle_key` 経由）:

| キー | 動作 |
|---|---|
| Ctrl+A / Home | 行頭へ移動 |
| Ctrl+E / End | 行末へ移動 |
| Ctrl+B / ← | 1 書記素左へ移動 |
| Ctrl+F / → | 1 書記素右へ移動 |
| Alt+B / Ctrl+← | 1 単語左へ移動 |
| Alt+F / Ctrl+→ | 1 単語右へ移動 |
| Ctrl+K | 行末まで削除 |
| Ctrl+U | 行頭まで削除 |
| Ctrl+W / Ctrl+Backspace | 直前の単語を削除 |
| Alt+D / Ctrl+Delete | 直後の単語を削除 |
| Ctrl+H / Backspace | 直前を削除 |
| Ctrl+D / Delete | 直後を削除 |
| Ctrl+Z | 元に戻す (Undo) |
| Ctrl+Y | やり直す (Redo) |
| Shift+arrow | 選択範囲を拡張 |

## `TextArea` {#textarea}

`TextArea` は `Styled` と、`type State = TextAreaState` を持つ `StatefulWidget` を実装します。`TextAreaState.new()` と `TextAreaState.from_text(text)` は関連コンストラクタです。

```verum
public type WrapMode is NoWrap | CharWrap | WordWrap;

public type Pos is {
    public line: Int,
    public col: Int,
};
// メソッド: Pos.new(line: Int, col: Int) -> Pos, eq(&self, other: &Pos) -> Bool, lt(&self, other: &Pos) -> Bool
```

| メソッド | 効果 |
| --- | --- |
| `TextArea.new() -> TextArea` | 複数行エディタを作成（`WrapMode.NoWrap`、`tab_width: 4`） |
| `.block(self, b: Block) -> TextArea` | エディタを `Block` で囲む |
| `.style(self, st: Style) -> TextArea` | ベーススタイルを設定（`Styled`） |
| `.cursor_style(self, s: Style) -> TextArea` | カーソルセルのスタイルを設定 |
| `.selection_style(self, s: Style) -> TextArea` | 選択範囲ハイライトのスタイルを設定 |
| `.line_numbers(self, on: Bool) -> TextArea` | 行番号ガターの表示を切り替え |
| `.line_number_style(self, s: Style) -> TextArea` | ガターのスタイルを設定 |
| `.wrap(self, w: WrapMode) -> TextArea` | 表示の折り返しモードを設定 |
| `.tab_width(self, n: Int) -> TextArea` | タブ 1 つあたりの描画スペース幅を設定（`>= 1` にクランプ） |
| `TextAreaState.new() -> TextAreaState` | 空の単一行状態を作成 |
| `TextAreaState.from_text(text: &Text) -> TextAreaState` | `text` を `'\n'` で分割し、カーソルを末尾に配置 |
| `state.to_text(&self) -> Text` | 各行を `"\n"` で連結して返す |
| `state.has_selection(&self) -> Bool` / `.selection_range(&self) -> (Pos, Pos)` | 選択状態および昇順の `(start, end)` 位置を取得 |
| `state.select_all(&mut self)` / `.clear_selection(&mut self)` | ドキュメント全体を選択、または選択範囲を解除 |
| `state.undo(&mut self) -> Bool` / `.redo(&mut self) -> Bool` | 編集履歴を移動（上限 `64` スナップショット） |
| `state.insert_char(&mut self, ch: Char)` / `.insert_text(&mut self, text: &Text)` / `.insert_newline(&mut self)` | テキストを挿入、またはカーソル位置で改行 |
| `state.delete_backward(&mut self)` / `.delete_forward(&mut self)` | 書記素の削除、行の結合、または選択範囲の削除 |
| `state.move_left` / `move_right` / `move_up` / `move_down` / `move_line_start` / `move_line_end` / `move_document_start` / `move_document_end(&mut self, ext: Bool)` | 任意の選択拡張を伴うカーソル移動 |
| `state.copy(&self) -> Text` / `.cut(&mut self) -> Text` / `.paste(&mut self, text: &Text)` | 単一行・複数行に対応したクリップボードヘルパー |
| `state.handle_key(&mut self, ke: KeyEvent) -> Bool` | ナビゲーション、編集、Enter、Tab、Ctrl+A/E/Z/Y、および Ctrl+Home/End を処理 |

## `Dropdown<T>` {#dropdown}

`Dropdown<T>` は `Styled` と、`type State = DropdownState` を持つ `StatefulWidget` を実装します。`DropdownState.new()` と `DropdownState.with_selected(idx)` は関連コンストラクタです。

| メソッド | 効果 |
| --- | --- |
| `Dropdown.new(items: List<T>, label_fn: fn(&T) -> Text) -> Dropdown<T>` | 項目リストとラベル整形関数から選択ウィジェットを作成 |
| `.placeholder(self, t: Text) -> Dropdown<T>` | 未選択時に表示するテキストを設定（デフォルト `"(select)"`） |
| `.closed_block(self, b: Block) -> Dropdown<T>` | 閉じたヘッダ周囲の任意の `Block` を設定 |
| `.open_block(self, b: Block) -> Dropdown<T>` | 開いたポップアップリスト周囲の `Block` を設定 |
| `.style(self, st: Style) -> Dropdown<T>` | ベーススタイルを設定（`Styled`） |
| `.highlight_style(self, s: Style) -> Dropdown<T>` | ポップアップ内のハイライト項目のスタイルを設定 |
| `.chevron_style(self, s: Style) -> Dropdown<T>` | 開閉インジケータ（シェブロン）のスタイルを設定 |
| `.placeholder_style(self, s: Style) -> Dropdown<T>` | プレースホルダのスタイルを設定 |
| `.search_style(self, s: Style) -> Dropdown<T>` | インクリメンタル検索プロンプトのスタイルを設定 |
| `.max_visible(self, n: Int) -> Dropdown<T>` | ポップアップの最大表示行数を設定（デフォルト `8`、`>= 1` にクランプ） |
| `.searchable(self, on: Bool) -> Dropdown<T>` | 大文字・小文字を区別しない部分一致フィルタリングを切り替え |
| `DropdownState.new() -> DropdownState` | 閉じた未選択のドロップダウン状態を作成 |
| `DropdownState.with_selected(idx: Int) -> DropdownState` | 項目 `idx` が事前選択された閉じた状態を作成 |
| `state.toggle(&mut self)` / `.close(&mut self)` / `.open_it(&mut self)` | ポップアップを開閉（閉じると検索テキストをクリア） |
| `state.selected_index(&self) -> Maybe<Int>` | `items` 内の選択項目のインデックスを返す |
| `state.handle_key<T>(&mut self, d: &Dropdown<T>, ke: KeyEvent) -> Bool` | Enter / Space / Escape / 矢印キー / PageUp / PageDown / Home / End および検索入力を処理 |

## `TermSplit` {#termsplit}

`TermSplit` は `core.term.widget` と `core.term` から `Split` として再エクスポートされます。`Widget` を直接実装するのではなく、`layout` で各ペインの矩形を計算し、`render_divider` で区切り線を描画します。ペインのサイズは `SplitState`（`SplitState.ratio` または `SplitState.fixed`）で管理します。

```verum
public type SplitOrientation is Horizontal | Vertical;

public type SplitSize is
    | Ratio(Float)
    | Fixed(Int);
```

| メソッド | 効果 |
| --- | --- |
| `TermSplit.horizontal() -> TermSplit` | 垂直の区切り線で区切られた左右ペイン（`min_first: 3`、`min_second: 3`） |
| `TermSplit.vertical() -> TermSplit` | 水平の区切り線で区切られた上下ペイン |
| `.divider_style(self, s: Style) -> TermSplit` | 通常時の区切り線スタイルを設定 |
| `.dragging_style(self, s: Style) -> TermSplit` | ドラッグ中の区切り線スタイルを設定 |
| `.show_divider(self, on: Bool) -> TermSplit` | 区切り線の表示・非表示を切り替え |
| `.divider_width(self, w: Int) -> TermSplit` | 区切り線の太さをセル数で設定（デフォルト `1`、`>= 0` にクランプ） |
| `.min_first(self, n: Int) -> TermSplit` | 第 1 ペインの最小サイズを設定 |
| `.min_second(self, n: Int) -> TermSplit` | 第 2 ペインの最小サイズを設定 |
| `.layout(&self, area: Rect, state: &SplitState) -> (Rect, Rect, Rect)` | `(first_pane, divider, second_pane)` の矩形を計算 |
| `.render_divider(&self, area: Rect, buf: &mut Buffer, state: &SplitState)` | 区切り線矩形に区切り線を描画 |
| `SplitState.ratio(r: Float) -> SplitState` | 第 1 ペインの比率を `[0.0, 1.0]` にクランプして初期化 |
| `SplitState.fixed(n: Int) -> SplitState` | 第 1 ペインの固定セル数を初期化（`>= 0`） |
| `state.resize(&mut self, delta: Int, available: Int, min_first: Int, min_second: Int)` | 制限範囲内で区切り線位置を `delta` セル分だけ調整 |
| `state.set_ratio(&mut self, r: Float)` / `.set_fixed(&mut self, n: Int)` | サイズ指定モードと値を切り替え |
| `state.focus_next(&mut self)` | `focused_pane` を `0` と `1` の間で切り替え |
| `state.handle_resize_key(&mut self, split: &TermSplit, area: Rect, ke: KeyEvent, step: Int) -> Bool` | 分割軸に沿った `Ctrl+Arrow` リサイズを処理 |
| `state.handle_mouse(&mut self, split: &TermSplit, area: Rect, me: MouseEvent) -> Bool` | 区切り線上の左ボタンドラッグを追跡 |

## その他のウィジェット {#other-widgets}

残りのウィジェットはサンプル付きで[ウィジェットカタログ](../widgets/overview.md)にドキュメント化されています。それぞれ `Widget` または `StatefulWidget` を実装しており、主なコンストラクタと設定メソッドは以下のとおりです。

| ウィジェット | プロトコル | コンストラクタと補足 |
| --- | --- | --- |
| `TermGauge`（`Gauge` として再エクスポート） | `Widget` | `TermGauge.new()` — `.ratio(Float)` または `.percent(Int)`、`.label(TextSpan)` / `.label_text(Text)`、`.block(Block)`、`.gauge_style(Style)`、`.style(Style)`、`.use_unicode(Bool)` をチェーン |
| `Tabs` | `Widget` | `Tabs.new(titles: List<Text>)` または `Tabs.from_lines(titles: List<Line>)` — `.select(Int)`、`.block(Block)`、`.divider(Text)`、`.padding(left: Int, right: Int)` をチェーン |
| `Scrollbar` | `StatefulWidget`（`ScrollbarState`） | `Scrollbar.vertical()` または `Scrollbar.horizontal()`（`Scrollbar.new` はなし）；`ScrollbarState.new(content_length: Int, viewport_length: Int)` |
| `Canvas` | `Widget`, `Styled` | `Canvas.new()` — `.mode(CanvasMode)`（`render` が使用するディスパッチモード）、`.x_bounds(min: Float, max: Float)`、`.y_bounds(min: Float, max: Float)`、`.paint(shape: Heap<dyn Shape>)` をチェーン（注：`.marker(Marker)` は保持されますが、現在のところ `render` では無視されます） |
| `Sparkline` | `Widget` | `Sparkline.new(data: List<Float>)` または `Sparkline.empty()` — `.data(List<Float>)`、`.max(Float)`、`.direction(SparkDirection)`、`.bar_set(BarSet)` をチェーン |
| `BarChart` | `Widget` | `BarChart.new(groups: List<BarGroup>)` または `BarChart.empty()` — `Bar.new(value: Float)`、`BarGroup.new(bars)` / `BarGroup.labeled(label, bars)` |
| `Tree<T>` | `StatefulWidget`（`TreeState`）, `Styled` | `Tree.new(items: List<TreeItem<T>>)` — `TreeItem.leaf(text: Line, data: T)` または `TreeItem.node(text: Line, children: List<TreeItem<T>>, data: T)` |
| `Menu` | `StatefulWidget`（`MenuState`）, `Styled` | `Menu.new(items: List<MenuItem>)` — `MenuItem.new(label: Text)` または `MenuItem.separator()` |
| `Dialog` | `StatefulWidget`（`DialogState`） | `Dialog.new(body: Text)` — `DialogButton.new(label: Text)` または `DialogButton.styled(label: Text, style: Style, focused_style: Style)` |
| `Spinner` | `StatefulWidget`（`SpinnerState`） | `Spinner.new(frames: SpinnerFrames)` または短縮形 `Spinner.dots()`、`.line()`、`.moon()`、`.earth()`、`.arrows()`、`.blocks()` |
| `Notification` | `Widget` | `Notification.info(msg: Text)`、`.warning(msg: Text)`、`.error(msg: Text)`、`.success(msg: Text)`（`Notification.new` はなし） |
