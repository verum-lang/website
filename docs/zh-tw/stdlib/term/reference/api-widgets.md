---
sidebar_position: 1
title: "API 參考 — 元件"
description: "core.term.widget 中每個元件的完整簽章參考。"
locale: "zh-tw"
canonicalId: "stdlib/term/reference/api-widgets"
canonicalSha256: "8cef2bd2f2e751ec"
slug: "/zh-tw/docs/stdlib/term/reference/api-widgets"
status: partial
status_detail: "19 個內建元件中有 18 個已於直譯器下通過 core-tests/term/widget/{barchart, block, dialog, dropdown, gauge, input, list, menu, notification, paragraph, scrollbar, sparkline, spinner, split, table, tabs, textarea, tree}；widget/canvas 仍為 unverified，原生 AOT 一致性另行追蹤。"
---

# API 參考 — 元件 {#api-reference-widgets}

所有 19 個元件結構及其狀態型別都位於 `core.term.widget`，並同時從 `core.term.widget.*` 與根模組 `core.term.*` 重新匯出。有四個型別在這些重新匯出中使用較短的別名，同時在其葉節點子模組中保留完整名稱：`TextSpan`（`Span`）、`TableRow`（`Row`）、`TermGauge`（`Gauge`）與 `TermSplit`（`Split`）。下文所參考的隨附組態型別（`BorderChars`、`ScrollbarOrientation`、`CanvasMode`、`Marker`、`Shape`、`SparkDirection`、`BarSet`、`Pos`）是從 `core.term.widget` 而非 `core.term` 匯出。`core.term.app` 匯出的是應用程式框架（`Model`、`Command`、`Subscription`、提示與無障礙功能），而非元件。本頁為精簡的參考手冊；若需引導式說明，請參閱[元件目錄](../widgets/overview.md)。

## 快速開始 {#quick-start}

計算 `Block` 的內部矩形，並將帶外框的 `Paragraph` 算繪至離屏 `Buffer`：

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

## 協定 {#protocols}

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

`Block` 實作 `Widget` 與 `Styled`。建構方法會依值消耗 `self` 並回傳 `Block`；`inner` 則借用 `&self`。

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

| 方法 | 效果 |
| --- | --- |
| `Block.new() -> Block` | 建立一個區塊，預設為 `Borders.NONE`、`BorderType.Rounded`、`Alignment.Left` 與 `Margin.ZERO` |
| `.title(self, title: Text) -> Block` | 設定上邊框標題 |
| `.title_alignment(self, align: Alignment) -> Block` | 設定標題對齊方式（`Left`、`Center`、`Right`） |
| `.borders(self, borders: Borders) -> Block` | 選擇要顯示的邊框側邊（`NONE`、`TOP`、`RIGHT`、`BOTTOM`、`LEFT`、`ALL`，或 `.union(other)`） |
| `.border_type(self, bt: BorderType) -> Block` | 選擇邊框線字形（`None`、`Plain`、`Rounded`、`Double`、`Thick` 或 `Custom`） |
| `.border_style(self, style: Style) -> Block` | 設定套用至邊框字形與標題的樣式 |
| `.style(self, style: Style) -> Block` | 設定背景／內容填滿樣式（`Styled`） |
| `.padding(self, padding: Margin) -> Block` | 以 `Margin` 內縮內部內容區域 |
| `.inner(&self, area: Rect) -> Rect` | 計算扣除邊框與內距後剩餘的內部區域 |

## `Paragraph` {#paragraph}

`Paragraph` 實作 `Widget` 與 `Styled`。`TextSpan` 在 `core.term.widget` 與 `core.term` 中重新匯出為 `Span`。

```verum
public type Wrap is
    | NoWrap
    | WordWrap
    | CharWrap;
```

| 方法 | 效果 |
| --- | --- |
| `Paragraph.new() -> Paragraph` | 建立空段落（`Wrap.NoWrap`、`Alignment.Left`、捲動偏移 `(0, 0)`） |
| `.text(self, text: List<Line>) -> Paragraph` | 設定顯示的文字行 |
| `.wrap(self, wrap: Wrap) -> Paragraph` | 選擇換行模式（`NoWrap`、`WordWrap`、`CharWrap`） |
| `.alignment(self, alignment: Alignment) -> Paragraph` | 設定水平文字行對齊方式 |
| `.block(self, block: Block) -> Paragraph` | 將段落包裹在 `Block` 中 |
| `.style(self, style: Style) -> Paragraph` | 設定基礎樣式（`Styled`） |
| `.scroll(self, scroll: (Int, Int)) -> Paragraph` | 以儲存格／行數設定 `(horizontal_offset, vertical_offset)` |

使用 `Line.from(spans)`、`Line.raw(text)` 或 `Line.styled(text, style)` 從帶樣式的片段建構一行文字，或使用 `first.then(second)` 串接兩個 `TextSpan` 值。使用以下方法檢視片段與行：

| 方法 | 結果 |
| --- | --- |
| `TextSpan.raw(content: Text) -> TextSpan` | 建構無樣式的文字片段 |
| `TextSpan.styled(content: Text, style: Style) -> TextSpan` | 建構帶樣式的文字片段 |
| `span.content(&self) -> &Text` | 取得片段 `Text` 的共享參考 |
| `span.style(&self) -> Style` | 取得片段 `Style` 的複本 |
| `span.width(&self) -> Int` | 終端機欄位的顯示寬度 |
| `line.spans(&self) -> &[TextSpan]` | 依顯示順序排列的唯讀片段切片 |
| `line.width(&self) -> Int` | 所有片段的總顯示寬度 |

## `SelectableList` {#selectablelist}

`SelectableList` 實作 `Styled` 與 `StatefulWidget`，其關聯型別為 `type State = ListState`。`new` 與 `highlight_symbol` 皆接受擁有所有權的值（`List<Line>` 與 `Text`）。

```verum
public type ListState is {
    public selected: Maybe<Int>,
    public offset: Int,
};
```

| 方法 | 效果 |
| --- | --- |
| `SelectableList.new(items: List<Line>) -> SelectableList` | 從擁有的 `Line` 項目建立清單（預設符號為 `">> "`） |
| `.block(self, block: Block) -> SelectableList` | 將清單包裹在 `Block` 中 |
| `.style(self, style: Style) -> SelectableList` | 設定基礎樣式（`Styled`） |
| `.highlight_style(self, style: Style) -> SelectableList` | 設定選取列的樣式 |
| `.highlight_symbol(self, symbol: Text) -> SelectableList` | 設定繪製於選取列前方的字首符號 |
| `ListState.new() -> ListState` | 建立位移為 `0` 的未選取狀態 |
| `ListState.with_selected(idx: Int) -> ListState` | 建立預先選取第 `idx` 項的狀態 |
| `state.next(&mut self, total: Int)` | 將選取項往下移一項，並從 `total - 1` 循環至 `0` |
| `state.previous(&mut self, total: Int)` | 將選取項往上移一項，並從 `0` 循環至 `total - 1` |
| `state.unselect(&mut self)` | 將 `selected` 清除為 `Maybe.None` |

## `Table` {#table}

欄寬為建構函式引數——沒有 `.widths(...)` 建構方法。`TableRow` 在 `core.term.widget` 與 `core.term` 中重新匯出為 `Row`；`TableRow.new` 接受儲存格的 `Text` 值，而 `TableCell` 代表個別設定樣式的儲存格。`Table` 實作 `StatefulWidget`，其關聯型別為 `type State = TableState`。

```verum
public type HighlightSpacing is Always | WhenSelected | Never;

public type TableState is {
    selected: Maybe<Int>,
    offset: Int,
};
```

| 方法 | 效果 |
| --- | --- |
| `Table.new(rows: List<TableRow>, widths: List<LayoutConstraint>) -> Table` | 以列清單與欄位約束條件建立表格 |
| `.header(self, row: TableRow) -> Table` | 設定選用的標頭列 |
| `.footer(self, row: TableRow) -> Table` | 設定選用的頁尾列 |
| `.block(self, block: Block) -> Table` | 將表格包裹在 `Block` 中 |
| `.style(self, style: Style) -> Table` | 設定基礎表格樣式 |
| `.highlight_style(self, style: Style) -> Table` | 設定套用至選取列的樣式 |
| `.highlight_symbol(self, sym: Text) -> Table` | 設定選取列的字首符號 |
| `.highlight_spacing(self, hs: HighlightSpacing) -> Table` | 控制醒目提示欄位的空間保留方式 |
| `.column_spacing(self, spacing: Int) -> Table` | 設定欄位間的儲存格間距（預設 `1`） |
| `TableRow.new(cells: List<Text>) -> TableRow` | 從文字字串建立無樣式的列 |
| `TableRow.styled(cells: List<Text>, style: Style) -> TableRow` | 建立統一樣式的列 |
| `row.height(self, h: Int) -> TableRow` | 設定列高行數（預設 `1`） |
| `row.style(self, s: Style) -> TableRow` | 設定列樣式 |
| `row.bottom_margin(self, m: Int) -> TableRow` | 設定列下方的間距（預設 `0`） |
| `TableCell.raw(text: Text) -> TableCell` | 建立純文字儲存格 |
| `TableCell.styled(text: Text, style: Style) -> TableCell` | 建立帶樣式的儲存格 |
| `TableCell.from_line(line: Line) -> TableCell` | 從既有的 `Line` 建立儲存格 |
| `TableState.new() -> TableState` | 建立未選取的表格狀態 |
| `TableState.with_selected(idx: Int) -> TableState` | 建立選取第 `idx` 列的表格狀態 |
| `state.select(&mut self, index: Maybe<Int>)` | 設定或清除選取列 |
| `state.next(&mut self, total: Int)` | 往下移動，並限制於 `total - 1` |
| `state.previous(&mut self)` | 往上移動，並限制於 `0` |
| `state.first(&mut self)` | 跳至第 `0` 列 |
| `state.last(&mut self, total: Int)` | 跳至第 `(total - 1).max(0)` 列 |

## `TextInput` {#textinput}

`TextInput` 實作 `Styled` 與 `StatefulWidget`，其關聯型別為 `type State = TextInputState`。`TextInputState.new()` 與 `TextInputState.with_value(value)` 皆為關聯建構函式。

| 方法 | 效果 |
| --- | --- |
| `TextInput.new() -> TextInput` | 建立單行文字輸入元件 |
| `.block(self, block: Block) -> TextInput` | 將輸入元件包裹在 `Block` 中 |
| `.style(self, style: Style) -> TextInput` | 設定基礎樣式（`Styled`） |
| `.placeholder(self, text: Text) -> TextInput` | 設定值為空時顯示的提示文字 |
| `.placeholder_style(self, style: Style) -> TextInput` | 設定提示文字樣式 |
| `.cursor_style(self, style: Style) -> TextInput` | 設定游標儲存格樣式 |
| `.selection_style(self, style: Style) -> TextInput` | 設定選取反白樣式 |
| `.mask(self, ch: Char) -> TextInput` | 以 `ch` 遮罩每個字形簇（例如用於密碼輸入） |
| `TextInputState.new() -> TextInputState` | 建立空的編輯器狀態（預設復原上限為 `64`） |
| `TextInputState.with_value(value: Text) -> TextInputState` | 建立以 `value` 初始化且游標位於結尾的狀態 |
| `state.history_cap(self, cap: Int) -> TextInputState` | 設定保留的最大復原快照數（限制為 `>= 1`） |
| `state.has_selection(&self) -> Bool` | 當錨點與游標位置不同時回傳 `true` |
| `state.selection_range(&self) -> (Int, Int)` | 回傳已排序的 `(start, end)` 位元組位移 |
| `state.selected_text(&self) -> Text` | 回傳選取的子字串（若無選取則為空） |
| `state.select_all(&mut self)` / `.clear_selection(&mut self)` | 全選文字或將選取範圍收合至游標 |
| `state.undo(&mut self) -> Bool` / `.redo(&mut self) -> Bool` | 在編輯歷史中往後復原或往前重做 |
| `state.insert_char(&mut self, ch: Char)` / `.insert_text(&mut self, text: &Text)` | 在游標處插入字元或文字（會取代任何作用中的選取區） |
| `state.delete_backward(&mut self)` / `.delete_forward(&mut self)` | 刪除游標前或後的一個字形簇（或刪除選取區） |
| `state.delete_word_backward(&mut self)` / `.delete_word_forward(&mut self)` | 刪除游標前或後的單字 |
| `state.kill_to_end(&mut self) -> Text` / `.kill_to_start(&mut self) -> Text` | 剪除游標至行尾或行首的文字 |
| `state.delete_selection(&mut self) -> Text` / `.clear(&mut self)` | 移除選取區或清除整個緩衝區 |
| `state.move_left` / `move_right` / `move_word_left` / `move_word_right` / `move_home` / `move_end(&mut self, extend_selection: Bool)` | 移動游標；當 `extend_selection` 為 `true` 時延伸選取範圍 |
| `state.copy(&self) -> Text` / `.cut(&mut self) -> Text` / `.paste(&mut self, text: &Text)` | 元件層級的剪貼簿輔助方法 |
| `state.handle_key(&mut self, ke: KeyEvent) -> Bool` | 分派標準 Emacs／readline 按鍵繫結；若已處理則回傳 `true` |

預設按鍵繫結（透過 `handle_key`）：

| 按鍵 | 動作 |
|---|---|
| Ctrl+A / Home | 移至行首 |
| Ctrl+E / End | 移至行尾 |
| Ctrl+B / ← | 向左移動一個字形簇 |
| Ctrl+F / → | 向右移動一個字形簇 |
| Alt+B / Ctrl+← | 向左移動一個單字 |
| Alt+F / Ctrl+→ | 向右移動一個單字 |
| Ctrl+K | 剪除至行尾 |
| Ctrl+U | 剪除至行首 |
| Ctrl+W / Ctrl+Backspace | 向前（左）刪除單字 |
| Alt+D / Ctrl+Delete | 向後（右）刪除單字 |
| Ctrl+H / Backspace | 向前（左）刪除 |
| Ctrl+D / Delete | 向後（右）刪除 |
| Ctrl+Z | 復原 |
| Ctrl+Y | 重做 |
| Shift+方向鍵 | 延伸選取範圍 |

## `TextArea` {#textarea}

`TextArea` 實作 `Styled` 與 `StatefulWidget`，其關聯型別為 `type State = TextAreaState`。`TextAreaState.new()` 與 `TextAreaState.from_text(text)` 皆為關聯建構函式。

```verum
public type WrapMode is NoWrap | CharWrap | WordWrap;

public type Pos is {
    public line: Int,
    public col: Int,
};
// 方法：Pos.new(line: Int, col: Int) -> Pos, eq(&self, other: &Pos) -> Bool, lt(&self, other: &Pos) -> Bool
```

| 方法 | 效果 |
| --- | --- |
| `TextArea.new() -> TextArea` | 建立多行編輯器（`WrapMode.NoWrap`、`tab_width: 4`） |
| `.block(self, b: Block) -> TextArea` | 將編輯器包裹在 `Block` 中 |
| `.style(self, st: Style) -> TextArea` | 設定基礎樣式（`Styled`） |
| `.cursor_style(self, s: Style) -> TextArea` | 設定游標儲存格樣式 |
| `.selection_style(self, s: Style) -> TextArea` | 設定選取反白樣式 |
| `.line_numbers(self, on: Bool) -> TextArea` | 切換行號邊欄顯示 |
| `.line_number_style(self, s: Style) -> TextArea` | 設定行號邊欄樣式 |
| `.wrap(self, w: WrapMode) -> TextArea` | 設定顯示換行模式 |
| `.tab_width(self, n: Int) -> TextArea` | 設定每個 Tab 轉譯顯示的空白字元數（限制為 `>= 1`） |
| `TextAreaState.new() -> TextAreaState` | 建立空的單行狀態 |
| `TextAreaState.from_text(text: &Text) -> TextAreaState` | 依 `'\n'` 分割 `text` 並將游標置於結尾 |
| `state.to_text(&self) -> Text` | 以 `"\n"` 連接所有文字行 |
| `state.has_selection(&self) -> Bool` / `.selection_range(&self) -> (Pos, Pos)` | 查詢選取狀態與已排序的 `(start, end)` 位置 |
| `state.select_all(&mut self)` / `.clear_selection(&mut self)` | 選取整份文件或收合選取範圍 |
| `state.undo(&mut self) -> Bool` / `.redo(&mut self) -> Bool` | 步進編輯歷史（上限為 `64` 筆快照） |
| `state.insert_char(&mut self, ch: Char)` / `.insert_text(&mut self, text: &Text)` / `.insert_newline(&mut self)` | 在游標處插入文字或換行拆行 |
| `state.delete_backward(&mut self)` / `.delete_forward(&mut self)` | 刪除字形簇、合併行或移除選取區 |
| `state.move_left` / `move_right` / `move_up` / `move_down` / `move_line_start` / `move_line_end` / `move_document_start` / `move_document_end(&mut self, ext: Bool)` | 移動游標並可選擇延伸選取範圍 |
| `state.copy(&self) -> Text` / `.cut(&mut self) -> Text` / `.paste(&mut self, text: &Text)` | 跨單行或多行的剪貼簿輔助方法 |
| `state.handle_key(&mut self, ke: KeyEvent) -> Bool` | 處理導覽、編輯、Enter、Tab、Ctrl+A/E/Z/Y 與 Ctrl+Home/End |

## `Dropdown<T>` {#dropdown}

`Dropdown<T>` 實作 `Styled` 與 `StatefulWidget`，其關聯型別為 `type State = DropdownState`。`DropdownState.new()` 與 `DropdownState.with_selected(idx)` 皆為關聯建構函式。

| 方法 | 效果 |
| --- | --- |
| `Dropdown.new(items: List<T>, label_fn: fn(&T) -> Text) -> Dropdown<T>` | 以項目清單與標籤格式化函式建立下拉選單元件 |
| `.placeholder(self, t: Text) -> Dropdown<T>` | 設定未選取項目時顯示的文字（預設 `"(select)"`） |
| `.closed_block(self, b: Block) -> Dropdown<T>` | 設定收合標頭外圍的選用 `Block` |
| `.open_block(self, b: Block) -> Dropdown<T>` | 設定展開彈出清單外圍的 `Block` |
| `.style(self, st: Style) -> Dropdown<T>` | 設定基礎樣式（`Styled`） |
| `.highlight_style(self, s: Style) -> Dropdown<T>` | 設定彈出清單中反白項目的樣式 |
| `.chevron_style(self, s: Style) -> Dropdown<T>` | 設定展開／收合箭號指示符的樣式 |
| `.placeholder_style(self, s: Style) -> Dropdown<T>` | 設定提示文字樣式 |
| `.search_style(self, s: Style) -> Dropdown<T>` | 設定漸進式搜尋提示的樣式 |
| `.max_visible(self, n: Int) -> Dropdown<T>` | 設定彈出清單的可見列數（預設 `8`，限制為 `>= 1`） |
| `.searchable(self, on: Bool) -> Dropdown<T>` | 切換不區分大小寫的子字串過濾功能 |
| `DropdownState.new() -> DropdownState` | 建立已收合且未選取的下拉選單狀態 |
| `DropdownState.with_selected(idx: Int) -> DropdownState` | 建立已收合且預先選取第 `idx` 項的狀態 |
| `state.toggle(&mut self)` / `.close(&mut self)` / `.open_it(&mut self)` | 開啟或關閉彈出清單（關閉時會清除搜尋文字） |
| `state.selected_index(&self) -> Maybe<Int>` | 回傳已選取項目在 `items` 中的索引 |
| `state.handle_key<T>(&mut self, d: &Dropdown<T>, ke: KeyEvent) -> Bool` | 處理 Enter/Space/Escape/方向鍵/PageUp/PageDown/Home/End 與搜尋輸入 |

## `TermSplit` {#termsplit}

`TermSplit` 在 `core.term.widget` 與 `core.term` 中重新匯出為 `Split`。它不直接實作 `Widget`，而是透過 `layout` 計算窗格矩形，並以 `render_divider` 繪製分隔線。窗格大小設定位於 `SplitState`（`SplitState.ratio` 或 `SplitState.fixed`）。

```verum
public type SplitOrientation is Horizontal | Vertical;

public type SplitSize is
    | Ratio(Float)
    | Fixed(Int);
```

| 方法 | 效果 |
| --- | --- |
| `TermSplit.horizontal() -> TermSplit` | 由垂直分隔線隔開的左／右窗格（`min_first: 3`、`min_second: 3`） |
| `TermSplit.vertical() -> TermSplit` | 由水平分隔線隔開的上／下窗格 |
| `.divider_style(self, s: Style) -> TermSplit` | 設定閒置時的分隔線樣式 |
| `.dragging_style(self, s: Style) -> TermSplit` | 設定拖曳時的分隔線樣式 |
| `.show_divider(self, on: Bool) -> TermSplit` | 顯示或隱藏分隔線 |
| `.divider_width(self, w: Int) -> TermSplit` | 以儲存格設定分隔線寬度（預設 `1`，限制為 `>= 0`） |
| `.min_first(self, n: Int) -> TermSplit` | 設定第一個窗格的最小尺寸 |
| `.min_second(self, n: Int) -> TermSplit` | 設定第二個窗格的最小尺寸 |
| `.layout(&self, area: Rect, state: &SplitState) -> (Rect, Rect, Rect)` | 計算 `(first_pane, divider, second_pane)` 矩形區域 |
| `.render_divider(&self, area: Rect, buf: &mut Buffer, state: &SplitState)` | 將分隔線繪製至分隔線矩形區域 |
| `SplitState.ratio(r: Float) -> SplitState` | 初始化限制於 `[0.0, 1.0]` 範圍內的第一窗格比例 |
| `SplitState.fixed(n: Int) -> SplitState` | 初始化第一窗格的固定儲存格數（`>= 0`） |
| `state.resize(&mut self, delta: Int, available: Int, min_first: Int, min_second: Int)` | 在邊界範圍內依 `delta` 個儲存格調整分隔線位置 |
| `state.set_ratio(&mut self, r: Float)` / `.set_fixed(&mut self, n: Int)` | 切換尺寸模式與數值 |
| `state.focus_next(&mut self)` | 在 `0` 與 `1` 之間切換 `focused_pane` |
| `state.handle_resize_key(&mut self, split: &TermSplit, area: Rect, ke: KeyEvent, step: Int) -> Bool` | 處理沿分割軸向的 `Ctrl+方向鍵` 調整大小 |
| `state.handle_mouse(&mut self, split: &TermSplit, area: Rect, me: MouseEvent) -> Bool` | 追蹤分隔線上的滑鼠左鍵拖曳事件 |

## 其他元件 {#other-widgets}

其餘元件的範例說明記載於[元件目錄](../widgets/overview.md)。每個元件皆實作 `Widget` 或 `StatefulWidget`；其建構函式與關鍵組態方法如下：

| 元件 | 協定 | 建構函式與備註 |
| --- | --- | --- |
| `TermGauge`（重新匯出為 `Gauge`） | `Widget` | `TermGauge.new()` — 串接 `.ratio(Float)` 或 `.percent(Int)`、`.label(TextSpan)` / `.label_text(Text)`、`.block(Block)`、`.gauge_style(Style)`、`.style(Style)`、`.use_unicode(Bool)` |
| `Tabs` | `Widget` | `Tabs.new(titles: List<Text>)` 或 `Tabs.from_lines(titles: List<Line>)` — 串接 `.select(Int)`、`.block(Block)`、`.divider(Text)`、`.padding(left: Int, right: Int)` |
| `Scrollbar` | `StatefulWidget`（`ScrollbarState`） | `Scrollbar.vertical()` 或 `Scrollbar.horizontal()`（無 `Scrollbar.new`）；`ScrollbarState.new(content_length: Int, viewport_length: Int)` |
| `Canvas` | `Widget`、`Styled` | `Canvas.new()` — 串接 `.mode(CanvasMode)`（`render` 使用的分派模式）、`.x_bounds(min: Float, max: Float)`、`.y_bounds(min: Float, max: Float)`、`.paint(shape: Heap<dyn Shape>)`（備註：`.marker(Marker)` 會被儲存，但目前 `render` 會忽略它） |
| `Sparkline` | `Widget` | `Sparkline.new(data: List<Float>)` 或 `Sparkline.empty()` — 串接 `.data(List<Float>)`、`.max(Float)`、`.direction(SparkDirection)`、`.bar_set(BarSet)` |
| `BarChart` | `Widget` | `BarChart.new(groups: List<BarGroup>)` 或 `BarChart.empty()` — `Bar.new(value: Float)`、`BarGroup.new(bars)` / `BarGroup.labeled(label, bars)` |
| `Tree<T>` | `StatefulWidget`（`TreeState`）、`Styled` | `Tree.new(items: List<TreeItem<T>>)` — `TreeItem.leaf(text: Line, data: T)` 或 `TreeItem.node(text: Line, children: List<TreeItem<T>>, data: T)` |
| `Menu` | `StatefulWidget`（`MenuState`）、`Styled` | `Menu.new(items: List<MenuItem>)` — `MenuItem.new(label: Text)` 或 `MenuItem.separator()` |
| `Dialog` | `StatefulWidget`（`DialogState`） | `Dialog.new(body: Text)` — `DialogButton.new(label: Text)` 或 `DialogButton.styled(label: Text, style: Style, focused_style: Style)` |
| `Spinner` | `StatefulWidget`（`SpinnerState`） | `Spinner.new(frames: SpinnerFrames)` 或捷徑方法 `Spinner.dots()`、`.line()`、`.moon()`、`.earth()`、`.arrows()`、`.blocks()` |
| `Notification` | `Widget` | `Notification.info(msg: Text)`、`.warning(msg: Text)`、`.error(msg: Text)`、`.success(msg: Text)`（無 `Notification.new`） |
