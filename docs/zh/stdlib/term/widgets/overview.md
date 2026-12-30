---
sidebar_position: 1
title: 组件目录
description: "一览所有内置终端组件，并附带每个组件的最小示例。"
locale: "zh"
canonicalId: "stdlib/term/widgets/overview"
canonicalSha256: "24daee6c05b0ee70"
slug: "/zh/docs/stdlib/term/widgets/overview"
status: partial
status_detail: "core.term.widget 中 19 个内置组件的目录概览；19 个组件套件中有 18 个已在解释器下通过 core-tests/term/widget/*，而 widget/canvas 仍为 unverified，原生 AOT 对等性另行跟踪。"
---

# 组件目录 {#widget-catalogue}

`core.term.widget` 提供十九个可组合的终端组件。其中十八个实现了 `Widget`（无状态）或 `StatefulWidget`（带有对应的 `State` 类型）；`TermSplit` 通过 `layout` 计算窗格矩形，并通过 `render_divider` 绘制分隔条。其中四个类型在 `core.term.widget` 与 `core.term` 中还提供了简短的重导出别名：`TextSpan`（`Span`）、`TableRow`（`Row`）、`TermGauge`（`Gauge`）和 `TermSplit`（`Split`）。

## 快速开始 {#quick-start}

将圆角 `Block` 外框与带样式的 `Paragraph` 组合起来，并渲染到无头 `Buffer` 中：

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

## 容器与边框 {#containers-framing}

### `Block` {#block}
边框 + 标题 + 内边距，通用的外框组件。

```verum
Block.new()
    .title(" Logs ")
    .borders(Borders.ALL)
    .border_type(BorderType.Rounded)
    .style(Style.new().fg(Color.Cyan))
```

若需自定义边框，可向 `border_type` 传入 `BorderType.Custom { chars }`。将 `chars` 构造为 `BorderChars` 记录，并为每条边（`top`、`bottom`、`left`、`right`）以及每个角（`top_left`、`top_right`、`bottom_left`、`bottom_right`）指定字符。

### `Split` {#split}
带有可交互分隔条的双窗格布局（水平或垂直）。窗格尺寸配置存放在 `SplitState`（`SplitState.ratio` 或 `SplitState.fixed`）中。

```verum
let state = SplitState.ratio(0.3);
let (left, div, right) = TermSplit.horizontal().layout(area, &state);
TermSplit.horizontal().render_divider(div, buf, &state);
```

## 文本 {#text}

### `Paragraph` {#paragraph}
支持 `NoWrap`、`CharWrap` 或 `WordWrap` 换行的带样式多行文本。

```verum
Paragraph.new()
    .text([Line.raw("First line"), Line.styled("Second", Style.new().bold())])
    .wrap(Wrap.WordWrap)          // NoWrap | WordWrap | CharWrap
    .alignment(Alignment.Center)
```

## 列表与表格 {#lists-tables}

在 `Model.view(&self, frame: &mut Frame)` 内部，请使用 `frame.render_stateful_widget(widget, area, &mut state)` 渲染有状态控件（在单元测试和自定义管线中也可直接渲染到独立的 `&mut Buffer` 中，或对 `TermSplit.render_divider` 等辅助函数借用 `frame.buffer_mut()`）。

### `SelectableList` {#selectablelist}
可滚动的单选列表。`new` 和 `highlight_symbol` 接收拥有所有权的值（`List<Line>` 和 `Text`）。

```verum
SelectableList.new(items)
    .block(Block.new().title("Files"))
    .highlight_style(Style.new().reversed())
    .highlight_symbol("> ")
    .render(area, &mut buf, &mut state);
```

### `Table` {#table}
带有按列 `LayoutConstraint` 宽度的结构化表格。列宽是构造函数参数 —— 不存在 `.widths(…)` 构建器方法 —— 行类型为 `TableRow`（重导出别名为 `Row`）。

```verum
Table.new(rows, [LayoutConstraint.Percentage(40),
                 LayoutConstraint.Percentage(60)])
    .header(TableRow.new(["Name", "Value"]))
    .highlight_spacing(HighlightSpacing.WhenSelected)
    .render(area, &mut buf, &mut state);
```

### `Tree<T>` {#tree}
支持展开/折叠、连接线及基于路径选择的嵌套树形组件。

```verum
Tree.new(items)
    .highlight_style(Style.new().bg(Color.Blue).fg(Color.White))
    .highlight_symbol("> ")
    .render(area, &mut buf, &mut state);
```

## 输入 {#input}

### `TextInput` {#textinput}
支持选区、撤销/重做、剪贴板、字素簇光标和 Emacs 快捷键的单行输入框。

```verum
TextInput.new()
    .block(Block.new().title("Search"))
    .placeholder("type here…")
    .render(area, &mut buf, &mut state);
```

### `TextArea` {#textarea}
采用行数组存储、支持行号显示与制表符展开的多行文本编辑器。

```verum
TextArea.new()
    .line_numbers(true)
    .wrap(WrapMode.NoWrap)
    .render(area, &mut buf, &mut state);
```

### `Dropdown<T>` {#dropdown}
支持可选增量搜索的下拉选择组件。

```verum
Dropdown.new(items, |x| x.name.clone())
    .searchable(true)
    .max_visible(8)
    .render(area, &mut buf, &mut state);
```

### `Menu` {#menu}
支持子菜单、快捷键提示、禁用项与分隔线的垂直菜单。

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
带按钮的模态对话框。

```verum
Dialog.new("Save changes?")
    .buttons([DialogButton.new("Save"), DialogButton.new("Discard"), DialogButton.new("Cancel")])
```

## 进度与反馈 {#progress-feedback}

### `Gauge` {#gauge}
平滑进度条（8 级子单元格精度 ▏▎▍▌▋▊▉█）。`TermGauge` 重导出为 `Gauge`，支持 `.percent(Int)` 或 `.ratio(Float)`。

```verum
TermGauge.new().percent(state.progress).style(Style.new().fg(Color.Green))
```

### `Spinner` {#spinner}
基于帧序列的加载动画（`dots`、`line`、`moon`、`earth`、`arrows`、`blocks`，另可通过 `Spinner.new` 使用 `SpinnerFrames.dots_pulse()`）。

```verum
Spinner.dots().label_text("Loading…").render(area, &mut buf, &mut state);
```

### `Notification` {#notification}
带有严重级别 `NotificationLevel`（`Info`、`Warning`、`Error`、`Success`）的轻提示通知。

```verum
Notification.success("Saved!").title("IO").width(40).render(area, buf);
```

### `Scrollbar` {#scrollbar}
纤细的滚动条指示器（垂直或水平）。

```verum
// Orientation picks the constructor; there is no `Scrollbar.new`, and
// `ScrollbarOrientation` has two variants — Vertical and Horizontal.
Scrollbar.vertical()
    .render(area, &mut buf, &mut state);
```

## 图表 {#charts}

### `Sparkline` {#sparkline}
使用 8 级 Unicode 块字符的紧凑型柱状迷你图。

```verum
Sparkline.new(data).bar_style(Style.new().fg(Color.Yellow))
```

### `BarChart` {#barchart}
支持垂直或水平方向、带独立柱标签与数值的分组柱状图。

```verum
BarChart.new(groups).bar_width(4).group_gap(2).direction(Direction.Vertical)
```

### `Canvas` {#canvas}
盲文（Braille）单元格包含 2×4 个点，半块单元格包含 1×2 个像素，整块单元格包含 1 个像素。每个世界坐标范围的两端均可见。最小 x 映射到最左侧像素，最小 y 映射到最底部像素。线段包含两个端点。

```verum
let node = Heap.new(LineShape.new(-2.0, 10.0, 2.0, 20.0, Color.Green));
Canvas.new().mode(CanvasMode.Block).x_bounds(-2.0, 2.0).y_bounds(10.0, 20.0)
    .paint(node as Heap<dyn Shape>)
```

在 VBC 解释器中，释放持有图形的画布时，在销毁图形阶段可能会报告 `typed destruction lacks a concrete owned declaration`。

## 导航 {#navigation}

### `Tabs` {#tabs}
带分隔符的单行标签栏。

```verum
Tabs.new(["Overview", "Metrics", "Logs"]).select(1).divider(" | ")
```

---

关于每个组件完整的构造函数、构建器与状态方法签名，请参阅 [API 参考 —— 组件](../reference/api-widgets)。
