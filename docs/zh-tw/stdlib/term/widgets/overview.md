---
sidebar_position: 1
title: 元件目錄
description: 所有內建元件一覽，並為每個元件提供最小範例。
locale: "zh-tw"
canonicalId: "stdlib/term/widgets/overview"
canonicalSha256: "24daee6c05b0ee70"
slug: "/zh-tw/docs/stdlib/term/widgets/overview"
status: partial
status_detail: "core.term.widget 中 19 個內建元件的目錄總覽；19 個元件測試套件中有 18 個已於直譯器下通過 core-tests/term/widget/*，而 widget/canvas 仍為 unverified，原生 AOT 一致性另行追蹤。"
---

# 元件目錄 {#widget-catalogue}

`core.term.widget` 隨附 19 個可組合元件。其中 18 個實作 `Widget`（無狀態）或 `StatefulWidget`（帶有關聯的 `State` 型別）；`TermSplit` 透過 `layout` 計算窗格矩形並透過 `render_divider` 繪製分隔線。另有四個型別在 `core.term.widget` 與 `core.term` 中帶有較短的重新匯出別名：`TextSpan`（`Span`）、`TableRow`（`Row`）、`TermGauge`（`Gauge`）與 `TermSplit`（`Split`）。

## 快速開始 {#quick-start}

組合圓角 `Block` 外框與帶樣式的 `Paragraph`，並將其算繪至無頭模式 `Buffer`：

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

## 容器與邊框 {#containers-framing}

### `Block` {#block}
集邊框、標題與內距於一身的通用外框元件。

```verum
Block.new()
    .title(" Logs ")
    .borders(Borders.ALL)
    .border_type(BorderType.Rounded)
    .style(Style.new().fg(Color.Cyan))
```

若要使用自訂邊框，請將 `BorderType.Custom { chars }` 傳入 `border_type`。將 `chars` 建構為 `BorderChars` 記錄，為每個邊緣（`top`、`bottom`、`left`、`right`）與每個轉角（`top_left`、`top_right`、`bottom_left`、`bottom_right`）指定字形。

### `Split` {#split}
帶有互動式分隔線的雙窗格（水平或垂直分割）。尺寸設定位於 `SplitState`（`SplitState.ratio` 或 `SplitState.fixed`）。

```verum
let state = SplitState.ratio(0.3);
let (left, div, right) = TermSplit.horizontal().layout(area, &state);
TermSplit.horizontal().render_divider(div, buf, &state);
```

## 文字 {#text}

### `Paragraph` {#paragraph}
支援 `NoWrap`、`CharWrap` 或 `WordWrap` 的帶樣式多行文字。

```verum
Paragraph.new()
    .text([Line.raw("First line"), Line.styled("Second", Style.new().bold())])
    .wrap(Wrap.WordWrap)          // NoWrap | WordWrap | CharWrap
    .alignment(Alignment.Center)
```

## 清單與表格 {#lists-tables}

在 `Model.view(&self, frame: &mut Frame)` 內部，請使用 `frame.render_stateful_widget(widget, area, &mut state)` 算繪有狀態小工具（或在單元測試與自訂管線中直接算繪至獨立的 `&mut Buffer`，或針對 `TermSplit.render_divider` 等輔助函式借用 `frame.buffer_mut()`）。

### `SelectableList` {#selectablelist}
可捲動的單選清單。`new` 與 `highlight_symbol` 皆接受擁有所有權的值（`List<Line>` 與 `Text`）。

```verum
SelectableList.new(items)
    .block(Block.new().title("Files"))
    .highlight_style(Style.new().reversed())
    .highlight_symbol("> ")
    .render(area, &mut buf, &mut state);
```

### `Table` {#table}
具備各欄 `LayoutConstraint` 寬度設定的結構化資料列。欄寬為建構函式引數——沒有 `.widths(…)` 建構方法——而列型別為 `TableRow`（重新匯出為 `Row`）。

```verum
Table.new(rows, [LayoutConstraint.Percentage(40),
                 LayoutConstraint.Percentage(60)])
    .header(TableRow.new(["Name", "Value"]))
    .highlight_spacing(HighlightSpacing.WhenSelected)
    .render(area, &mut buf, &mut state);
```

### `Tree<T>` {#tree}
支援展開／收合、連接線與基於路徑選取的巢狀項目樹。

```verum
Tree.new(items)
    .highlight_style(Style.new().bg(Color.Blue).fg(Color.White))
    .highlight_symbol("> ")
    .render(area, &mut buf, &mut state);
```

## 輸入 {#input}

### `TextInput` {#textinput}
具備選取、復原／重做、剪貼簿、字形簇游標與 Emacs 按鍵繫結的單行編輯器。

```verum
TextInput.new()
    .block(Block.new().title("Search"))
    .placeholder("type here…")
    .render(area, &mut buf, &mut state);
```

### `TextArea` {#textarea}
採用行陣列儲存、支援行號顯示與 Tab 展開的多行編輯器。

```verum
TextArea.new()
    .line_numbers(true)
    .wrap(WrapMode.NoWrap)
    .render(area, &mut buf, &mut state);
```

### `Dropdown<T>` {#dropdown}
具備選用漸進式搜尋功能的下拉選取元件。

```verum
Dropdown.new(items, |x| x.name.clone())
    .searchable(true)
    .max_visible(8)
    .render(area, &mut buf, &mut state);
```

### `Menu` {#menu}
支援子選單、快速鍵、停用項目與分隔線的垂直選單。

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
帶有按鈕的強制回應視窗（Modal window）。

```verum
Dialog.new("Save changes?")
    .buttons([DialogButton.new("Save"), DialogButton.new("Discard"), DialogButton.new("Cancel")])
```

## 進度與回饋 {#progress-feedback}

### `Gauge` {#gauge}
平滑進度條（8 階子儲存格精度 `▏▎▍▌▋▊▉█`）。`TermGauge` 重新匯出為 `Gauge`，可接受 `.percent(Int)` 或 `.ratio(Float)`。

```verum
TermGauge.new().percent(state.progress).style(Style.new().fg(Color.Green))
```

### `Spinner` {#spinner}
影格動畫指示器（`dots`、`line`、`moon`、`earth`、`arrows`、`blocks`，亦可透過 `Spinner.new` 使用 `SpinnerFrames.dots_pulse()`）。

```verum
Spinner.dots().label_text("Loading…").render(area, &mut buf, &mut state);
```

### `Notification` {#notification}
帶有嚴重等級 `NotificationLevel`（`Info`、`Warning`、`Error`、`Success`）的浮動通知訊息。

```verum
Notification.success("Saved!").title("IO").width(40).render(area, buf);
```

### `Scrollbar` {#scrollbar}
細長型捲軸指示器（垂直或水平）。

```verum
// 依方向選擇建構函式；沒有 `Scrollbar.new`，且
// `ScrollbarOrientation` 僅有兩個變體 — Vertical 與 Horizontal。
Scrollbar.vertical()
    .render(area, &mut buf, &mut state);
```

## 圖表 {#charts}

### `Sparkline` {#sparkline}
使用 8 階 Unicode 方塊字元的精簡長條圖。

```verum
Sparkline.new(data).bar_style(Style.new().fg(Color.Yellow))
```

### `BarChart` {#barchart}
帶有個別長條標籤與數值的分組長條圖，支援垂直或水平方向。

```verum
BarChart.new(groups).bar_width(4).group_gap(2).direction(Direction.Vertical)
```

### `Canvas` {#canvas}
點字（Braille）儲存格可容納 2×4 個點，半方塊儲存格可容納 1×2 個像素，而全方塊儲存格則容納一個像素。每個世界座標範圍的兩端點皆可見。最小 x 對應至最左側像素，最小 y 對應至最底部像素。線段包含兩端點。

```verum
let node = Heap.new(LineShape.new(-2.0, 10.0, 2.0, 20.0, Color.Green));
Canvas.new().mode(CanvasMode.Block).x_bounds(-2.0, 2.0).y_bounds(10.0, 20.0)
    .paint(node as Heap<dyn Shape>)
```

在 VBC（Verum 位元組碼）直譯器中，釋放擁有形狀的畫布並在卸除（drop）該形狀時，可能會回報 `typed destruction lacks a concrete owned declaration`。

## 導覽 {#navigation}

### `Tabs` {#tabs}
帶有分隔符號的單列分頁列。

```verum
Tabs.new(["Overview", "Metrics", "Logs"]).select(1).divider(" | ")
```

---

關於每個元件完整的建構函式、建構方法與狀態方法簽章，請參閱 [API 參考 — 元件](../reference/api-widgets)。
