---
sidebar_position: 3
title: "API リファレンス — レイアウト"
description: "Rect、LayoutConstraint、TermLayout、Flex、FlexLayout、GridLayout、レスポンシブ。"
locale: "ja"
canonicalId: "stdlib/term/reference/api-layout"
canonicalSha256: "5584a32f65edce21"
slug: "/ja/docs/stdlib/term/reference/api-layout"
---

# API リファレンス — レイアウト {#api-reference-layout}

すべての型は `core.term.layout` に定義されています。ガイド付きの説明については、[レイアウトのコンセプトページ](../concepts/layout-system.md)を参照してください。

## `Rect` {#rect}

矩形はターミナルセルの半開区間をカバーします。`Rect.new(x, y, width, height)` で構築します。原点は符号付きで書き込み可能です。コンストラクタは負の寸法を 0 にクランプします。寸法の読み取りには `width()` と `height()` を使用します。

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

| 操作 | 結果 |
| --- | --- |
| `left()`, `top()` | 最初のセルの座標 |
| `right()`, `bottom()` | 排他的終端座標 |
| `area()`, `is_empty()` | セル数、およびいずれかの寸法が 0 かどうか |
| `contains(x, y)`, `clamp_position(x, y)` | 領域内判定、または位置の境界内へのクランプ。空の軸はその原点にクランプされます。 |
| `inner(margin)`, `centered(width, height)` | 境界を内側に縮小、または領域内に収まる寸法の矩形を中央配置 |
| `intersection(&other)`, `union(&other)` | 重複領域または包含矩形 |
| `split_horizontal(at)`, `split_vertical(at)` | 左端または上端からのクランプ済みオフセットで分割された 2 つの矩形 |

## `Margin` {#margin}

符号付きフィールドは `top`、`right`、`bottom`、`left` です。`Margin.ZERO`、`Margin.uniform(n)`、`Margin.horizontal(n)`、`Margin.vertical(n)`、または `Margin.symmetric(horizontal, vertical)` を使用します。`total_horizontal()` と `total_vertical()` メソッドは、それぞれ対応する辺の合計を返します。

## `LayoutConstraint` {#layoutconstraint}

ターミナルレイアウトには `LayoutConstraint` を使用してください。`core.database.Constraint` は別の型です。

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

// core/term/layout/constraint.vr より。型名は `Layout` ではなく
// `TermLayout` です — `Layout` は標準ライブラリの他の 2 箇所で使用されており
// (`core/math/tensor.vr` では `TensorLayout` のエイリアス、
// `core/mem/allocator.vr` では独自の型として宣言)、ここで単に `Layout` と書くと
// それらのいずれかに解決されてしまいます。
//
// 方向はコンストラクタで選択するため、`.direction(...)` ビルダーはありません。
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

## Flex レイアウト {#flex-layout}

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

## Grid レイアウト {#grid-layout}

```verum
public type GridTrack is
    | Fixed(Int)
    | Fr(Float)
    | MinMax(Int, Int)
    | Auto;

public type GridLayout is { ... };

GridLayout.new(columns: List<GridTrack>, rows: List<GridTrack>)
    .gap(n: Int)                  // または .column_gap(n) / .row_gap(n)
    .compute(area: &Rect) -> List<List<Rect>>   // [row][column]
```

## ショートカット {#shortcuts}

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

## レスポンシブ {#responsive}

`Breakpoint` は 4 バリアントの直和型ではなく、自身の閾値と名前を保持する**レコード型**です。標準の 4 つのブレークポイントはモジュール**定数**として定義されているため、プロジェクト側でそれらと並べて独自の定数を定義できます。

```verum
public type Breakpoint is { min_width: Int, name: Text };

public const MOBILE:  Breakpoint = Breakpoint { min_width:   0, name: "mobile"  };
public const TABLET:  Breakpoint = Breakpoint { min_width:  80, name: "tablet"  };
public const DESKTOP: Breakpoint = Breakpoint { min_width: 120, name: "desktop" };
public const WIDE:    Breakpoint = Breakpoint { min_width: 160, name: "wide"    };

public fn current_breakpoint(width: Int) -> Breakpoint;
```

閾値は `mobile < 80 ≤ tablet < 120 ≤ desktop < 160 ≤ wide` です。最後の境界は 160 であり、`current_breakpoint` は最も広い値から降順に `min_width` を比較します。
