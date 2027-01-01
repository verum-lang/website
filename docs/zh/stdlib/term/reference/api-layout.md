---
sidebar_position: 3
title: "API 参考 —— 布局"
description: "Rect、LayoutConstraint、TermLayout、Flex、FlexLayout、GridLayout 及响应式断点。"
locale: "zh"
canonicalId: "stdlib/term/reference/api-layout"
canonicalSha256: "e520753f07b3a8a6"
slug: "/zh/docs/stdlib/term/reference/api-layout"
status: partial
status_detail: "core-tests/term/layout/{rect, flex, grid, responsive, shortcuts} 已在解释器下通过（partial），同时 core-tests/term/layout/constraint 已有部分覆盖；原生 AOT 对等性另行跟踪。"
---

# API 参考 —— 布局 {#api-reference-layout}

所有类型均位于 `core.term.layout`。引导式用法请参阅[布局系统概念页](../concepts/layout-system.md)。

## 快速开始 {#quick-start}

```verum
mount core.collections.list.List;
mount core.term.layout.rect.Rect;
mount core.term.layout.shortcuts.header_body_footer;
mount core.term.layout.responsive.{current_breakpoint, matches_breakpoint, DESKTOP};
mount core.term.layout.grid.{GridLayout, GridTrack};

fn main() {
    let screen = Rect.new(0, 0, 120, 30);
    assert(matches_breakpoint(screen.width(), &DESKTOP));
    assert_eq(current_breakpoint(screen.width()).name, "desktop");

    let (header, body, footer) = header_body_footer(screen, 3, 1);
    assert_eq(header.height(), 3);
    assert_eq(body.height(), 26);
    assert_eq(footer.height(), 1);

    let cols: List<GridTrack> = [GridTrack.Fixed(30), GridTrack.Fr(1.0)];
    let rows: List<GridTrack> = [GridTrack.Fr(1.0), GridTrack.Fr(1.0)];
    let cells = GridLayout.new(cols, rows).compute(&body);
    assert_eq(cells[0][0].width(), 30);
    assert_eq(cells[0][1].width(), 90);
    print("term api-layout quick start ok\n");
}
```

## `Rect` {#rect}

矩形覆盖终端单元格的半开区间，通过 `Rect.new(x, y, width, height)` 构造。原点坐标为有符号整数且可写。构造函数会将负尺寸钳制为零。使用 `width()` 和 `height()` 读取尺寸。`core.term.layout.rect` 还提供 `Position`（`{ public x: Int, public y: Int }`），包含 `Position.new(x, y)`、`Position.origin()` 以及计算曼哈顿距离的 `distance(&other)`。

```verum
mount core.term.layout.Rect;

fn main() {
    let viewport = Rect.new(-2, 3, 10, 5);
    let (left, right) = viewport.split_horizontal(4);
    assert_eq(left.width(), 4);
    assert_eq(right.x, 2);
    assert_eq(right.height(), 5);
    assert(!viewport.contains(8, 3));
}
```

| 操作 | 结果 |
| --- | --- |
| `left()`, `top()` | 首个单元格的坐标 |
| `right()`, `bottom()` | 不含端点的结束坐标 |
| `area()`, `is_empty()` | 单元格总数，以及任一维度是否为零 |
| `contains(x, y)`, `clamp_position(x, y)` | 判断点是否在区域内，或将位置钳制到边界内；空轴会钳制到其原点 |
| `inner(margin)`, `centered(width, height)` | 按边距收缩边界，或在区域内居中放置给定尺寸的矩形 |
| `intersection(&other)`, `union(&other)` | 重叠区域或最小包围矩形 |
| `split_horizontal(at)`, `split_vertical(at)` | 按距左边缘或上边缘的钳制偏移拆分为两个矩形 |

## `Margin` {#margin}

有符号字段为 `top`、`right`、`bottom` 和 `left`。可使用 `Margin.ZERO`、`Margin.uniform(n)`、`Margin.horizontal(n)`、`Margin.vertical(n)` 或 `Margin.symmetric(horizontal, vertical)`。方法 `total_horizontal()` 与 `total_vertical()` 分别返回对应两侧之和。

## `LayoutConstraint` {#layoutconstraint}

终端布局请使用 `LayoutConstraint` 与 `TermLayout`。`core.term.layout` 也重新导出了简写别名 `Constraint` 和 `Layout`，但无修饰的 `Constraint` 与 `Layout` 在其他标准库模块中同样存在（`core.database.sqlite.native.vtabs.protocol.Constraint`、`core.mem.Layout` 和 `core.math.tensor.Layout`）。拆分轴向通过构造函数（`TermLayout.horizontal()` 或 `TermLayout.vertical()`）指定。

```verum
public type LayoutConstraint is
    | Length(Int)
    | Min(Int)
    | Max(Int)
    | Percentage(Int)
    | Ratio(Int, Int)
    | Fill(Int);

public type Direction is Horizontal | Vertical;

public type Flex is Start | Center | End | SpaceBetween | SpaceAround;

public type TermLayout is {
    direction: Direction,
    constraints: List<LayoutConstraint>,
    margin: Margin,
    flex: Flex,
    spacing: Int,
};
```

| 方法 | 作用 |
| --- | --- |
| `TermLayout.horizontal() -> TermLayout` | 创建水平布局，将宽度拆分为列 |
| `TermLayout.vertical() -> TermLayout` | 创建垂直布局，将高度拆分为行 |
| `.constraints(cs: List<LayoutConstraint>) -> TermLayout` | 设置各面板的尺寸约束 |
| `.margin(m: Margin) -> TermLayout` | 设置拆分前的外边距内缩 |
| `.flex(f: Flex) -> TermLayout` | 设置剩余空间的分布模式 |
| `.spacing(n: Int) -> TermLayout` | 设置相邻面板之间的单元格间距 |
| `.split(&self, area: Rect) -> List<Rect>` | 按五个优先级轮次求解约束，为每条约束返回一个 `Rect` |

## Flex 布局 {#flex-layout}

```verum
public type FlexLayout is {
    direction: FlexDirection,
    wrap: FlexWrap,
    justify_content: JustifyContent,
    align_items: AlignItems,
    align_content: AlignContent,
    gap: Int,
};

public type FlexDirection is Row | RowReverse | Column | ColumnReverse;
public type FlexWrap is NoWrap | Wrap | WrapReverse;

public type JustifyContent is
    | FlexStart | FlexEnd | Center
    | SpaceBetween | SpaceAround | SpaceEvenly;

public type AlignItems is Stretch | FlexStart | FlexEnd | Center | Baseline;
public type AlignContent is FlexStart | FlexEnd | Center | Stretch | SpaceBetween | SpaceAround;

public type FlexBasis is Auto | Fixed(Int) | Percentage(Int);

public type FlexItem is {
    basis: FlexBasis,
    grow: Float,
    shrink: Float,
    min_size: Maybe<Int>,
    max_size: Maybe<Int>,
    align_self: Maybe<AlignItems>,
};
```

| 方法 | 作用 |
| --- | --- |
| `FlexLayout.row() -> FlexLayout` | 创建行方向弹性容器（默认对齐且不换行） |
| `FlexLayout.column() -> FlexLayout` | 创建列方向弹性容器 |
| `.wrap(w: FlexWrap) -> FlexLayout` | 控制单行或多行换行行为 |
| `.justify(j: JustifyContent) -> FlexLayout` | 沿主轴分配剩余空间 |
| `.align_items(a: AlignItems) -> FlexLayout` | 设置子项在交叉轴上的默认对齐方式 |
| `.align_content(ac: AlignContent) -> FlexLayout` | 沿交叉轴分配换行后的多条轴线 |
| `.gap(n: Int) -> FlexLayout` | 设置相邻子项之间的单元格间距 |
| `.compute(&self, container: Rect, items: &List<FlexItem>) -> List<Rect>` | 计算所有子项的定位矩形 |
| `FlexItem.new() -> FlexItem` | 创建默认子项（`Auto` 基准、`grow: 0.0`、`shrink: 1.0`） |
| `.grow(f: Float) -> FlexItem` | 设置弹性放大权重 |
| `.shrink(f: Float) -> FlexItem` | 设置弹性收缩权重 |
| `.fixed(n: Int) -> FlexItem` | 设置 `FlexBasis.Fixed(n)` |
| `.percentage(p: Int) -> FlexItem` | 设置 `FlexBasis.Percentage(p)` |
| `.min(n: Int) -> FlexItem` | 设置主轴最小尺寸 |
| `.max(n: Int) -> FlexItem` | 设置主轴最大尺寸 |
| `.align(a: AlignItems) -> FlexItem` | 覆盖该子项的交叉轴对齐方式 |

## Grid 布局 {#grid-layout}

```verum
public type GridTrack is
    | Fixed(Int)
    | Fr(Float)
    | MinMax(Int, Int)
    | Auto;

public type GridLayout is {
    columns: List<GridTrack>,
    rows: List<GridTrack>,
    column_gap: Int,
    row_gap: Int,
};
```

| 方法 | 作用 |
| --- | --- |
| `GridLayout.new(columns: List<GridTrack>, rows: List<GridTrack>) -> GridLayout` | 根据显式列轨道与行轨道创建网格 |
| `.column_gap(gap: Int) -> GridLayout` | 设置列间单元格间距（钳制为 `>= 0`） |
| `.row_gap(gap: Int) -> GridLayout` | 设置行间单元格间距（钳制为 `>= 0`） |
| `.gap(gap: Int) -> GridLayout` | 同时设置列间距与行间距（钳制为 `>= 0`） |
| `.compute(&self, area: &Rect) -> List<List<Rect>>` | 求解轨道并返回按 `[row][column]` 索引的二维网格 |

## 快捷函数 {#shortcuts}

所有便捷辅助函数都定义在 `core.term.layout.shortcuts` 中，并由 `core.term.layout` 重新导出。`equal_columns` 在列之间添加 1 个单元格的间距；`equal_rows` 不添加间距。

```verum
mount core.term.layout.shortcuts.*;

public fn header_body_footer(area: Rect, header_h: Int, footer_h: Int) -> (Rect, Rect, Rect);
public fn sidebar_main(area: Rect, sidebar_width: Int) -> (Rect, Rect);
public fn centered(area: Rect, width: Int, height: Int) -> Rect;
public fn equal_columns(area: Rect, n: Int) -> List<Rect>;
public fn equal_rows(area: Rect, n: Int) -> List<Rect>;
public fn percentage_split(area: Rect, percentages: &List<Int>) -> List<Rect>;
public fn percentage_rows(area: Rect, percentages: &List<Int>) -> List<Rect>;
```

## 响应式布局 {#responsive}

`Breakpoint` 是保存 `public min_width: Int` 与 `public name: Text`（实现了 `PartialEq`、`Eq`、`Clone` 与 `Debug`）的记录类型，四个标准档位为模块常量，便于应用在旁边定义自定义断点。`core.term.layout` 重新导出了 `Breakpoint`、`MOBILE`、`TABLET`、`DESKTOP`、`WIDE`、`current_breakpoint` 和 `responsive`；`matches_breakpoint` 与 `responsive4` 需从 `core.term.layout.responsive` 导入。

```verum
public type Breakpoint is { public min_width: Int, public name: Text };

public const MOBILE:  Breakpoint = Breakpoint { min_width:   0, name: "mobile"  };
public const TABLET:  Breakpoint = Breakpoint { min_width:  80, name: "tablet"  };
public const DESKTOP: Breakpoint = Breakpoint { min_width: 120, name: "desktop" };
public const WIDE:    Breakpoint = Breakpoint { min_width: 160, name: "wide"    };

public fn current_breakpoint(width: Int) -> Breakpoint;
public fn matches_breakpoint(width: Int, bp: &Breakpoint) -> Bool;
public fn responsive<T>(width: Int, mobile: T, tablet: T, desktop: T) -> T;
public fn responsive4<T>(width: Int, mobile: T, tablet: T, desktop: T, wide: T) -> T;
```

阈值区间为 `mobile < 80 ≤ tablet < 120 ≤ desktop < 160 ≤ wide` —— 最宽边界为 160 列，`current_breakpoint` 从最宽档位向下依次与 `min_width` 比较。
