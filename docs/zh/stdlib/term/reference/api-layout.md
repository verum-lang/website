---
sidebar_position: 3
title: "API 参考 —— 布局"
description: "Rect、LayoutConstraint、TermLayout、Flex、FlexLayout、GridLayout 及响应式断点。"
locale: "zh"
canonicalId: "stdlib/term/reference/api-layout"
canonicalSha256: "5584a32f65edce21"
slug: "/zh/docs/stdlib/term/reference/api-layout"
---

# API 参考 —— 布局 {#api-reference-layout}

所有类型均位于 `core.term.layout`。引导式用法说明请参见 [布局系统概念页](../concepts/layout-system.md)。

## `Rect` {#rect}

矩形覆盖一段半开区间的终端单元格。通过 `Rect.new(x, y, width, height)` 构造。原点坐标为有符号整数且可修改。构造函数会将负尺寸钳位（clamp）为零。通过 `width()` 和 `height()` 读取尺寸。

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
| `right()`, `bottom()` | 右下角开区间边界坐标 |
| `area()`, `is_empty()` | 单元格总数，以及任一维度是否为零 |
| `contains(x, y)`, `clamp_position(x, y)` | 测试点是否在矩形内，或将位置钳位到边界内。空坐标轴会钳位到其原点。 |
| `inner(margin)`, `centered(width, height)` | 向内缩进边距，或将适配尺寸的子矩形居中放置 |
| `intersection(&other)`, `union(&other)` | 计算交集矩形或最小外接矩形 |
| `split_horizontal(at)`, `split_vertical(at)` | 在距左边或顶边钳位后的偏移处拆分为两个矩形 |

## `Margin` {#margin}

有符号字段包括 `top`、`right`、`bottom` 和 `left`。可使用 `Margin.ZERO`、`Margin.uniform(n)`、`Margin.horizontal(n)`、`Margin.vertical(n)` 或 `Margin.symmetric(horizontal, vertical)` 构造。`total_horizontal()` 和 `total_vertical()` 分别计算对应方向两侧边距之和。

## `LayoutConstraint` {#layoutconstraint}

终端布局请使用 `LayoutConstraint`。`core.database.Constraint` 是另一个独立的类型。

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

// 来自 core/term/layout/constraint.vr。该类型为 `TermLayout`，而非
// `Layout` —— `Layout` 在标准库其他位置被占用了两次
// （`core/math/tensor.vr` 将其别名为 `TensorLayout`，
// `core/mem/allocator.vr` 也声明了自己的 `Layout`），
// 此处若裸写 `Layout` 会解析为其中之一。
//
// 方向通过构造函数选定，因此不存在 `.direction(...)` 构建器方法。
public type TermLayout is {
    direction: Direction, constraints: List<LayoutConstraint>,
    margin: Margin, flex: Flex, spacing: Int,
};

TermLayout.horizontal() -> TermLayout
TermLayout.vertical()   -> TermLayout
    .constraints(cs: List<LayoutConstraint>) -> TermLayout
    .margin(m: Margin) -> TermLayout
    .flex(f: Flex) -> TermLayout
    .spacing(n: Int) -> TermLayout
    .split(&self, area: Rect) -> List<Rect>
```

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

public type AlignItems  is Stretch | FlexStart | FlexEnd | Center | Baseline;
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

| | |
|---|---|
| `FlexLayout.row()` |  |
| `FlexLayout.column()` |  |
| `.wrap(w)` |  |
| `.justify(j)` |  |
| `.align_items(a)` |  |
| `.align_content(ac)  .gap(n)` |  |
| `.compute(container: Rect, items: &List<FlexItem>) -> List<Rect>` |  |
| `FlexItem.new()` |  |
| `.grow(f: Float)` |  |
| `.shrink(f: Float)` |  |
| `.fixed(n: Int)` |  |
| `.percentage(p: Int) .min(n: Int)` |  |
| `.max(n: Int)` |  |
| `.align(a: AlignItems)` |  |

## Grid 布局 {#grid-layout}

```verum
public type GridTrack is
    | Fixed(Int)
    | Fr(Float)
    | MinMax(Int, Int)
    | Auto;

public type GridLayout is { ... };

GridLayout.new(columns: List<GridTrack>, rows: List<GridTrack>)
    .gap(n: Int)                  // 或使用 .column_gap(n) / .row_gap(n)
    .compute(area: &Rect) -> List<List<Rect>>   // [row][column]
```

## 快捷函数 {#shortcuts}

```verum
mount core.term.layout.shortcuts.*;

fn header_body_footer(area: Rect, header_h: Int, footer_h: Int) -> (Rect, Rect, Rect);
fn sidebar_main(area: Rect, sidebar_width: Int) -> (Rect, Rect);
fn centered(area: Rect, width: Int, height: Int) -> Rect;
fn equal_columns(area: Rect, n: Int) -> List<Rect>;
fn equal_rows(area: Rect, n: Int) -> List<Rect>;
fn percentage_split(area: Rect, percentages: &List<Int>) -> List<Rect>;
fn percentage_rows(area: Rect, percentages: &List<Int>) -> List<Rect>;
```

## 响应式断点 {#responsive}

`Breakpoint` 是一个携带自身阈值和名称的**记录类型**，而非四变体和类型。四个标准断点作为模块**常量**提供，因此项目可以在它们旁边定义自己的自定义断点。

```verum
public type Breakpoint is { min_width: Int, name: Text };

public const MOBILE:  Breakpoint = Breakpoint { min_width:   0, name: "mobile"  };
public const TABLET:  Breakpoint = Breakpoint { min_width:  80, name: "tablet"  };
public const DESKTOP: Breakpoint = Breakpoint { min_width: 120, name: "desktop" };
public const WIDE:    Breakpoint = Breakpoint { min_width: 160, name: "wide"    };

public fn current_breakpoint(width: Int) -> Breakpoint;
```

阈值区间：`mobile < 80 ≤ tablet < 120 ≤ desktop < 160 ≤ wide` —— 最后一个边界为 160，`current_breakpoint` 会从最宽的断点开始向下逐一与 `min_width` 比较。
