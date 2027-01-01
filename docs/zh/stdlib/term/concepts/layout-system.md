---
sidebar_position: 5
title: 布局系统
description: Rect、LayoutConstraint、FlexLayout、GridLayout——三种互补的布局引擎。
locale: "zh"
canonicalId: "stdlib/term/concepts/layout-system"
canonicalSha256: "98913873425fff36"
slug: "/zh/docs/stdlib/term/concepts/layout-system"
status: partial
status_detail: "core.term.layout 的概念指南；core-tests/term/layout/{rect, flex, grid, responsive, shortcuts} 已在解释器下通过（partial），同时 core-tests/term/layout/constraint 已有部分覆盖，而原生 AOT 对等性另行跟踪。"
---

# 布局系统 {#layout}

`core.term.layout` 内置三种布局引擎。它们并非互相替代，而是各自适用于不同形态的布局问题。三者均产出 `Rect` 区域（`TermLayout` 与 `FlexLayout` 返回 `List<Rect>`，`GridLayout` 返回 `List<List<Rect>>`），因此可以在同一视图中自由嵌套与混用。

## 快速开始 {#quick-start}

```verum
mount core.collections.list.List;
mount core.term.layout.rect.{Margin, Rect};
mount core.term.layout.flex.{FlexLayout, FlexItem};
mount core.term.layout.grid.{GridLayout, GridTrack};

fn main() {
    let screen = Rect.new(0, 0, 80, 24).inner(Margin.uniform(1));
    assert_eq(screen.width(), 78);
    assert_eq(screen.height(), 22);

    // 一维行布局：固定宽度的侧边栏 + 自适应伸展的主面板。
    let flex_items: List<FlexItem> = [FlexItem.new().fixed(20), FlexItem.new().grow(1.0)];
    let panes = FlexLayout.row().gap(2).compute(screen, &flex_items);
    assert_eq(panes[0].width(), 20);
    assert_eq(panes[1].width(), 56);

    // 主面板内的二维网格。
    let cols: List<GridTrack> = [GridTrack.Fr(1.0), GridTrack.Fr(1.0)];
    let rows: List<GridTrack> = [GridTrack.Fixed(4), GridTrack.Auto];
    let cells = GridLayout.new(cols, rows).gap(2).compute(&panes[1]);
    assert_eq(cells.len(), 2);
    assert_eq(cells[0][0].width(), 27);
    assert_eq(cells[1][0].height(), 16);
    print("term layout quick start ok\n");
}
```

## `Rect` {#rect}

布局引擎以终端单元格为单位生成矩形，组件在其中完成渲染。原点位于左上角，`x` 向右递增，`y` 向下递增；右边界与下边界均为开区间。

```verum
mount core.term.layout.{Margin, Rect};

fn main() {
    let content = Rect.new(0, 0, 20, 8).inner(Margin.uniform(1));
    assert_eq(content.x, 1);
    assert_eq(content.width(), 18);
    assert_eq(content.height(), 6);
}
```

## `Constraint` — 线性分割器 {#constraint-linear-splitter}

最简洁的引擎：按尺寸规则列表沿单一坐标轴分割一个 `Rect`。`core.term.layout` 定义了 `LayoutConstraint` 与 `TermLayout`，同时将其重导出为简写别名 `Constraint` 与 `Layout`。

```verum
public type LayoutConstraint is
    | Length(Int)
    | Min(Int)
    | Max(Int)
    | Percentage(Int)
    | Ratio(Int, Int)
    | Fill(Int);

let chunks = TermLayout.vertical()
    .constraints([
        LayoutConstraint.Length(3),
        LayoutConstraint.Fill(1),
        LayoutConstraint.Length(1),
    ])
    .split(frame.size());
```

求解器按优先级顺序分五轮贪心分配：`Length` → `Min`/`Max` → `Percentage` → `Ratio` → `Fill`。

- `Length(n)` 分配精确的 `n` 个单元格（不超过剩余空间）。
- `Min(n)` 保证至少 `n` 个单元格，`Max(n)` 限制上限为 `n` 个单元格。
- `Percentage(p)` 占用可用空间的 `p / 100`（裁剪到 `0..100` 且不超过剩余空间）。
- `Ratio(num, den)` 占用前序轮次后剩余空间的 `num / den`。
- `Fill(w)` 为贪心变体：所有 `Fill` 约束按权重 `w` 分配剩余空间，取整余数归最后一个 `Fill` 项所有。

对于无需换行的一维切分（工具栏 / 主体 / 状态栏），优先选用 `TermLayout`。

## `Flex` — CSS Flexbox Level 1 {#flex-css-flexbox-level-1}

```mermaid
flowchart LR
    direction LR
    C["容器的 Rect"] --> Items["元素"]
    Items -->|flex-grow/shrink| G["伸缩"]
    Items -->|flex-basis| B["基础尺寸"]
    Items -->|justify-content| J["主轴对齐"]
    Items -->|align-items| A["交叉轴对齐"]
    A --> Out["List&lt;Rect&gt;"]
```

完整实现 CSS Flexbox：

* `FlexDirection`：`Row | RowReverse | Column | ColumnReverse`
* `FlexWrap`：`NoWrap | Wrap | WrapReverse`
* `JustifyContent`：`FlexStart | FlexEnd | Center | SpaceBetween | SpaceAround | SpaceEvenly`
* `AlignItems`：`Stretch | FlexStart | FlexEnd | Center | Baseline`
* `AlignContent`：`FlexStart | FlexEnd | Center | Stretch | SpaceBetween | SpaceAround`
* `FlexBasis`：`Auto | Fixed(Int) | Percentage(Int)`
* `FlexItem` 单项构造器：`.fixed(n)`、`.percentage(p)`、`.grow(g)`、`.shrink(s)`、`.min(n)`、`.max(n)`、`.align(alignment)`。

伸缩算法遵循 CSS 规范：触及 `min_size` 或 `max_size` 边界的子项会被冻结，随后将剩余自由空间重新分配给未冻结项，直至全部冻结或无空间可分。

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

工具栏、横向拉伸行、自动换行卡片网格以及需要按项控制伸缩的一维布局均适合使用 `FlexLayout`。

## `Grid` — CSS Grid Level 1 {#grid-css-grid-level-1}

具备 CSS 风格轨道尺寸语法的二维网格：

```verum
public type GridTrack is
    | Fixed(Int)            // 精确单元格数
    | Fr(Float)             // 剩余空间比例份额
    | MinMax(Int, Int)      // 最小与最大单元格数
    | Auto;                 // 布局计算中按 Fr(1.0) 处理

let grid = GridLayout.new(
        [GridTrack.Fr(1.0), GridTrack.Fr(2.0), GridTrack.Fixed(20)],
        [GridTrack.Fixed(3), GridTrack.Fr(1.0)],
    )
    .gap(1);

let area = frame.size();
let cells = grid.compute(&area);  // List<List<Rect>>, [row][col]
```

仪表盘、带标签列与输入列的表单以及需要行列同时对齐的场景适合使用 `GridLayout`（支持 `.gap(n)`、`.column_gap(n)` 与 `.row_gap(n)`）。

## 快捷函数 {#shortcuts}

最常用的布局已预置在 `core.term.layout.shortcuts` 中：

```verum
mount core.term.layout.shortcuts.*;

let (header, body, footer) = header_body_footer(area, 3, 1);
let (sidebar, main)        = sidebar_main(area, 25);
let cols                   = equal_columns(area, 4);
let rows                   = equal_rows(area, 3);
let centered_area          = centered(area, 60, 20);  // 居中的 60×20 区域
```

此外还提供按百分比分割的 `percentage_split(area, &pcts)` 与 `percentage_rows(area, &pcts)`。

## 响应式布局 {#responsive}

`core.term.layout.responsive` 将 `Breakpoint` 定义为记录类型，并内置四个标准宽度阈值：`MOBILE`（`0..79` 列）、`TABLET`（`80..119` 列）、`DESKTOP`（`120..159` 列）与 `WIDE`（`160+` 列）。

```verum
mount core.term.layout.responsive.{
    Breakpoint, MOBILE, TABLET, DESKTOP, WIDE,
    current_breakpoint, matches_breakpoint, responsive,
};

public fn current_breakpoint(width: Int) -> Breakpoint;
public fn matches_breakpoint(width: Int, bp: &Breakpoint) -> Bool;
```

在 `view()` 中借助 `matches_breakpoint` 或 `responsive` 按终端宽度切换布局：

```verum
if !matches_breakpoint(area.width(), &DESKTOP) {
    render_stacked(frame);
} else {
    render_side_by_side(frame);
}
```

可通过 `Event.Resize(ResizeEvent)` 响应终端尺寸变化，或使用 `Subscription.Interval`（`core.term.app.subscription.interval`）驱动周期性刷新。

## 引擎选型 {#choosing-a-layout-engine}

| 场景 | 推荐引擎 |
|---|---|
| “工具栏 + 主内容区 + 状态栏” | `TermLayout`（`LayoutConstraint`） |
| “两栏布局，右侧自动伸展” | `FlexLayout` |
| “卡片每行排 N 个并自动换行” | 开启 `FlexWrap.Wrap` 的 `FlexLayout` |
| “左侧固定 30 列，右侧填满” | `sidebar_main` 快捷函数 |
| “顶部标题栏 + 卡片网格仪表盘” | `TermLayout` + `GridLayout` |
| “带标签列与输入列的表单” | `GridLayout` |
| “可拖拽调整的双栏分隔” | [`Split`](../widgets/overview.md)（`TermSplit`）组件 |
