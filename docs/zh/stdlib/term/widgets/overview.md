---
sidebar_position: 1
title: 组件目录
description: 每个内置组件一览，并为每个组件提供最小化示例。
locale: "zh"
canonicalId: "stdlib/term/widgets/overview"
canonicalSha256: "69944f94c036de82"
slug: "/zh/docs/stdlib/term/widgets/overview"
---

# 组件目录 {#widget-catalogue}

`core.term.widget` 提供了二十个可组合组件。每个组件均实现了 `Widget`（无状态）或 `StatefulWidget`（带有相关联的 `State` 类型）。每个组件都支持传入 `Style` 以及可选的 `Block` 外框包装。

## 容器与边框 {#containers-framing}

### `Block` {#block}
边框 + 标题 + 内边距，通用的外框包装组件。

```verum
Block.new()
    .title(" Logs ")
    .borders(Borders.ALL)
    .border_type(BorderType.Rounded)
    .style(Style.new().fg(Color.Cyan))
```

如需自定义边框，请将 `BorderType.Custom { chars }` 传给 `border_type`。将 `chars` 构造为包含各条边（`top`、`bottom`、`left`、`right`）以及各个角（`top_left`、`top_right`、`bottom_left`、`bottom_right`）字形的 `BorderChars` 记录。

### `Split` {#split}
带有交互式分隔条的双窗格布局（水平或垂直）。

```verum
let (left, div, right) = TermSplit.horizontal().ratio(0.3).layout(area, &state);
TermSplit.horizontal().render_divider(div, buf, &state);
```

## 文本 {#text}

### `Paragraph` {#paragraph}
带样式的多行文本，支持 `NoWrap`、`CharWrap` 或 `WordWrap` 换行模式。

```verum
Paragraph.new()
    .text([Line.raw("First line"), Line.styled("Second", Style.new().bold())])
    .wrap(Wrap.WordWrap)          // NoWrap | WordWrap | CharWrap
    .alignment(Alignment.Center)
```

## 列表与表格 {#lists-tables}

### `SelectableList` {#selectablelist}
可滚动的单选列表。

```verum
SelectableList.new(&items)
    .block(Block.new().title("Files"))
    .highlight_style(Style.new().reversed())
    .highlight_symbol(&"> ")
    .render(area, f.buffer, &mut state);
```

### `Table` {#table}
按列指定 `LayoutConstraint` 宽度的结构化表格行。列宽是一个**构造函数**参数——不存在 `.widths(…)` 构建器方法——行类型为 `TableRow`。

```verum
Table.new(rows, [LayoutConstraint.Percentage(40),
                 LayoutConstraint.Percentage(60)])
    .header(TableRow.new(["Name", "Value"]))
    .highlight_spacing(HighlightSpacing.WhenSelected)
    .render(area, f.buffer, &mut state);
```

### `Tree<T>` {#tree}
支持展开/折叠、连接线以及基于路径选择的嵌套树形条目。

```verum
Tree.new(items)
    .highlight_style(Style.new().bg(Color.Blue).fg(Color.White))
    .highlight_symbol(&"> ")
    .render(area, f.buffer, &mut state);
```

## 输入组件 {#input}

### `TextInput` {#textinput}
单行编辑器，支持选区、撤销/重做、剪贴板、字素光标以及 Emacs 键位绑定。

```verum
TextInput.new()
    .block(Block.new().title("Search"))
    .placeholder("type here…")
    .render(area, f.buffer, &mut state);
```

### `TextArea` {#textarea}
多行编辑器，采用行数组存储，支持行号显示与制表符展开。

```verum
TextArea.new()
    .line_numbers(true)
    .wrap(WrapMode.NoWrap)
    .render(area, f.buffer, &mut state);
```

### `Dropdown<T>` {#dropdown}
下拉选择组件，支持可选的增量搜索过滤。

```verum
Dropdown.new(items, |x| x.name.clone())
    .searchable(true)
    .max_visible(8)
    .render(area, f.buffer, &mut state);
```

### `Menu` {#menu}
垂直菜单，支持子菜单、快捷键显示、禁用项和分隔符。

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
带操作按钮的模态对话框。

```verum
Dialog.new("Save changes?")
    .buttons([DialogButton.new("Save"), DialogButton.new("Discard"), DialogButton.new("Cancel")])
```

## 进度与反馈 {#progress-feedback}

### `Gauge` {#gauge}
平滑进度条（8 级亚单元格精度 ▏▎▍▌▋▊▉█）。

```verum
TermGauge.new().percent(state.progress).style(Style.new().fg(Color.Green))
```

### `Spinner` {#spinner}
基于帧的加载动画（`dots`、`line`、`moon`、`earth`、`arrows`、`blocks`）。

```verum
Spinner.dots().label_text("Loading…").render(area, f.buffer, &mut state);
```

### `Notification` {#notification}
带级别标识的提示条（`Info`、`Warning`、`Error`、`Success`）。

```verum
Notification.success("Saved!").title("IO").width(40).render(area, buf);
```

### `Scrollbar` {#scrollbar}
纤细的滚动指示条（垂直或水平）。

```verum
// 由方向选定构造函数；不存在 `Scrollbar.new`，且
// `ScrollbarOrientation` 仅包含 Vertical 和 Horizontal 两个变体。
Scrollbar.vertical()
    .render(area, f.buffer, &mut state);
```

## 图表 {#charts}

### `Sparkline` {#sparkline}
使用 8 级 Unicode 方块字符绘制的紧凑型柱状图。

```verum
Sparkline.new(data).bar_style(Style.new().fg(Color.Yellow))
```

### `BarChart` {#barchart}
带单柱标签与数值的分组柱状图，支持垂直或水平方向。

```verum
BarChart.new(groups).bar_width(4).group_gap(2).direction(Direction.Vertical)
```

### `Canvas` {#canvas}
盲文（Braille）单元格包含 2×4 个点，半块（half-block）单元格包含 1×2 个像素，整块（block）单元格代表 1 个像素。每个世界坐标范围的两端均可见。最小 x 映射到最左侧像素，最小 y 映射到最底部像素。绘制线段时包含两个端点。

```verum
let node = Heap.new(LineShape.new(-2.0, 10.0, 2.0, 20.0, Color.Green));
Canvas.new().mode(CanvasMode.Block).x_bounds(-2.0, 2.0).y_bounds(10.0, 20.0)
    .paint(node as Heap<dyn Shape>)
```

在 VBC（Verum 字节码）解释器中，释放拥有图形对象的画布时，在销毁该图形时可能会报告 `typed destruction lacks a concrete owned declaration`。

## 导航 {#navigation}

### `Tabs` {#tabs}
带分隔符的单行选项卡栏。

```verum
Tabs.new(["Overview", "Metrics", "Logs"]).select(1).divider(" | ")
```

---

每个组件在 `reference/` 下均有深度文档，包含完整的 API 以及至少一个截图风格的代码示例。在发布到生产环境之前，请务必查阅各个组件页面的注意事项（如宽字素处理、窗口缩放边界情况等）。
