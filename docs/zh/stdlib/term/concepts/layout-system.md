---
sidebar_position: 5
title: "布局"
description: "Rect、Constraint、Flex、Grid——三种互补的布局引擎。"
locale: "zh"
canonicalId: "stdlib/term/concepts/layout-system"
canonicalSha256: "b76ef80b5c4bca97"
slug: "/zh/docs/stdlib/term/concepts/layout-system"
---

# 布局 {#layout}

`core.term.layout` 提供了三种布局引擎。它们并非互斥的替代品，而是各自针对不同形态布局问题的恰当工具。三者共享同一种输出类型——`List<Rect>`——因此你可以在同一个视图中自由混用它们。

## `Rect` {#rect}

布局引擎在终端单元格坐标系中生成矩形，小部件则在矩形内部进行渲染。原点位于左上角：`x` 增大向右移动，`y` 增大向下移动。右边界与下边界均为左闭右开（exclusive）。

```verum
mount core.term.layout.{Margin, Rect};

fn main() {
    let content = Rect.new(0, 0, 20, 8).inner(Margin.uniform(1));
    assert_eq(content.x, 1);
    assert_eq(content.width(), 18);
    assert_eq(content.height(), 6);
}
```

## `Constraint`——线性分割器 {#constraint-linear-splitter}

最简单的引擎：按一组尺寸规则沿单一坐标轴切分一个 `Rect`。

```verum
public type Constraint is
    | Length(Int)
    | Min(Int)
    | Max(Int)
    | Percentage(Int)
    | Ratio(Int, Int)
    | Fill(Int);

let chunks = TermLayout.vertical()
    .constraints([LayoutConstraint.Length(3), LayoutConstraint.Min(5), LayoutConstraint.Length(1)])
    .split(frame.size());
```

`Fill(n)` 是贪婪变体：所有 `Fill` 约束按权重 `n` 瓜分剩余空间。`Min` 和 `Max` 用于上下限夹紧。`Percentage(p)` 占据父区域的 `p/100`。`Ratio(a, b)` 占据父区域的 `a / (a + b)`。

当你只需要一维切分（如工具栏 / 主区域 / 状态栏）且不需要换行折行时，请使用 `Constraint`。

## `Flex`——CSS Flexbox Level 1 {#flex-css-flexbox-level-1}

```mermaid
flowchart LR
    direction LR
    C["容器 Rect"] --> Items
    Items -->|flex-grow/shrink| G["伸缩计算"]
    Items -->|flex-basis| B["基准尺寸"]
    Items -->|justify-content| J["主轴对齐"]
    Items -->|align-items| A["交叉轴对齐"]
    A --> Out["List&lt;Rect&gt;"]
```

完整的 CSS Flexbox 支持：

* `FlexDirection`：`Row | RowReverse | Column | ColumnReverse`
* `FlexWrap`：`NoWrap | Wrap | WrapReverse`
* `JustifyContent`：`FlexStart | FlexEnd | Center | SpaceBetween | SpaceAround | SpaceEvenly`
* `AlignItems` / `AlignContent`：`Stretch | FlexStart | FlexEnd | Center | Baseline | SpaceBetween | SpaceAround`
* 单项属性：`basis`、`grow`、`shrink`、`min_size`、`max_size`、`align_self`。

伸缩（grow/shrink）算法严格遵循 CSS 规范——触及 `min_size` 或 `max_size` 边界的项目会被冻结，随后将剩余可用空间在未冻结项目之间重新分配，直至所有项目都冻结或不再有可分配空间为止。

```verum
let layout = FlexLayout.row()
    .justify(JustifyContent.SpaceBetween)
    .align_items(AlignItems.Center)
    .gap(1);

let items = [
    FlexItem.new().fixed(10),
    FlexItem.new().grow(1.0),
    FlexItem.new().fixed(15),
];

let rects = layout.compute(frame.size(), &items);
```

对于工具栏、水平拉伸行以及任何需要逐项控制增长权重的一维布局，请使用 `Flex`。

## `Grid`——CSS Grid Level 1 {#grid-css-grid-level-1}

具备完整 CSS 单位词汇表的二维轨道布局：

```verum
public type GridTrack is
    | Fixed(Int)            // 固定尺寸
    | Fr(Float)             // 剩余比例份数
    | MinMax(Int, Int)      // 下限..上限
    | Auto;                 // 内容尺寸（回退为 1）

let grid = GridLayout.new(
        [GridTrack.Fr(1.0), GridTrack.Fr(2.0), GridTrack.Fixed(20)],
        [GridTrack.Fixed(3), GridTrack.Fr(1.0)],
    )
    .gap(1);

let cells = grid.compute(frame.size());  // List<List<Rect>>，按 [row][col] 索引
```

对于仪表盘、包含标签列与值列的表单，以及任何需要同时保持行列对齐的场景，请使用 `Grid`。

## 快捷方式 {#shortcuts}

最常见的布局已预置为快捷函数：

```verum
mount core.term.layout.shortcuts.*;

let (header, body, footer) = header_body_footer(area, 3, 1);
let (sidebar, main)        = sidebar_main(area, 25);
let (cells)                = equal_columns(area, 4);
let (rows)                 = equal_rows(area, 3);
let centered_area          = centered(area, 60, 20);  // 居中放置的 60×20 区域
```

## 响应式布局 {#responsive}

```verum
public fn current_breakpoint(width: Int) -> Breakpoint;
```

返回值依次为 `Breakpoint.Mobile`（< 80 列）、`Tablet`（< 120 列）、`Desktop`（< 180 列）、`Wide`（≥ 180 列）。可在 `view()` 中借助它针对不同尺寸选择不同布局：

```verum
match current_breakpoint(area.width()) {
    Mobile | Tablet => render_stacked(frame),
    _               => render_side_by_side(frame),
}
```

可配合 `Subscription.interval` 轮询尺寸变化，或直接挂载到 `Event.Resize`。

## 如何选择引擎 {#choosing-an-engine}

| 场景 | 引擎 |
|---|---|
| “工具栏 + 主区域 + 状态栏” | `Constraint` |
| “两栏布局，右侧自适应拉宽” | `Flex` |
| “卡片按每行 N 个自动折行” | 带 `Wrap` 的 `Flex` |
| “左侧窗格固定 30 列，右侧填满剩余空间” | `sidebar_main` 快捷函数 |
| “带顶部标题行 + 卡片网格的仪表盘” | `Constraint` + `Grid` |
| “带标签列和输入列的表单” | `Grid` |
| “可拖拽调整大小的双窗格分割” | [`Split`](../widgets/overview.md) 小部件 |
