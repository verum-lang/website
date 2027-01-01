---
sidebar_position: 3
title: "API リファレンス — レイアウト"
description: "Rect、LayoutConstraint、TermLayout、Flex、FlexLayout、GridLayout、レスポンシブ。"
locale: "ja"
canonicalId: "stdlib/term/reference/api-layout"
canonicalSha256: "e520753f07b3a8a6"
slug: "/ja/docs/stdlib/term/reference/api-layout"
status: partial
status_detail: "core-tests/term/layout/{rect, flex, grid, responsive, shortcuts} はインタプリタ下で通過しており（partial）、core-tests/term/layout/constraint にも部分的なカバレッジがあります。ネイティブ AOT パリティは個別に追跡されています。"
---

# API リファレンス — レイアウト {#api-reference-layout}

すべての型は `core.term.layout` に定義されています。ガイド付きの説明については、[レイアウトのコンセプトページ](../concepts/layout-system.md)を参照してください。

## クイックスタート {#quick-start}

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

矩形はターミナルセルの半開区間をカバーします。`Rect.new(x, y, width, height)` で構築します。原点は符号付きで書き込み可能です。コンストラクタは負の寸法を 0 にクランプします。寸法の読み取りには `width()` と `height()` を使用します。`core.term.layout.rect` ではさらに、マンハッタン距離を計算する `distance(&other)` と `Position.new(x, y)`、`Position.origin()` を持つ `Position`（`{ public x: Int, public y: Int }`）も提供されます。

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

ターミナルレイアウトには `LayoutConstraint` と `TermLayout` を使用してください。`core.term.layout` は短縮エイリアスとして `Constraint` と `Layout` も再エクスポートしていますが、修飾なしの `Constraint` や `Layout` は他の標準ライブラリモジュール（`core.database.sqlite.native.vtabs.protocol.Constraint`、`core.mem.Layout`、`core.math.tensor.Layout`）にも存在します。分割軸はコンストラクタ（`TermLayout.horizontal()` または `TermLayout.vertical()`）で選択します。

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

| メソッド | 効果 |
| --- | --- |
| `TermLayout.horizontal() -> TermLayout` | 幅を列に分割する水平レイアウトを作成 |
| `TermLayout.vertical() -> TermLayout` | 高さを列（行）に分割する垂直レイアウトを作成 |
| `.constraints(cs: List<LayoutConstraint>) -> TermLayout` | 各ペインのサイズ制約を設定 |
| `.margin(m: Margin) -> TermLayout` | 分割前に適用する外側マージンを設定 |
| `.flex(f: Flex) -> TermLayout` | 余白の配分モードを設定 |
| `.spacing(n: Int) -> TermLayout` | 隣接するペイン間のセル間隔を設定 |
| `.split(&self, area: Rect) -> List<Rect>` | 5 段階の優先パスで制約を解決し、制約ごとに `Rect` を返却 |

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

| メソッド | 効果 |
| --- | --- |
| `FlexLayout.row() -> FlexLayout` | 折り返しなし・既定の整列で行方向の Flex コンテナを作成 |
| `FlexLayout.column() -> FlexLayout` | 列方向の Flex コンテナを作成 |
| `.wrap(w: FlexWrap) -> FlexLayout` | 単一行または折り返し行の挙動を設定 |
| `.justify(j: JustifyContent) -> FlexLayout` | 主軸に沿った余白の配分を設定 |
| `.align_items(a: AlignItems) -> FlexLayout` | 交差軸の既定の整列を設定 |
| `.align_content(ac: AlignContent) -> FlexLayout` | 折り返された行を交差軸に沿って配分 |
| `.gap(n: Int) -> FlexLayout` | 隣接する要素間のセル間隔を設定 |
| `.compute(&self, container: Rect, items: &List<FlexItem>) -> List<Rect>` | 全要素の配置済み矩形を計算 |
| `FlexItem.new() -> FlexItem` | 既定の要素（`Auto` ベース、`grow: 0.0`、`shrink: 1.0`）を作成 |
| `.grow(f: Float) -> FlexItem` | flex-grow 重みを設定 |
| `.shrink(f: Float) -> FlexItem` | flex-shrink 重みを設定 |
| `.fixed(n: Int) -> FlexItem` | `FlexBasis.Fixed(n)` を設定 |
| `.percentage(p: Int) -> FlexItem` | `FlexBasis.Percentage(p)` を設定 |
| `.min(n: Int) -> FlexItem` | 主軸の最小サイズを設定 |
| `.max(n: Int) -> FlexItem` | 主軸の最大サイズを設定 |
| `.align(a: AlignItems) -> FlexItem` | この要素の交差軸整列を個別に上書き |

## Grid レイアウト {#grid-layout}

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

| メソッド | 効果 |
| --- | --- |
| `GridLayout.new(columns: List<GridTrack>, rows: List<GridTrack>) -> GridLayout` | 明示的な列・行トラックからグリッドを作成 |
| `.column_gap(gap: Int) -> GridLayout` | 列間のセル間隔を設定（`>= 0` にクランプ） |
| `.row_gap(gap: Int) -> GridLayout` | 行間のセル間隔を設定（`>= 0` にクランプ） |
| `.gap(gap: Int) -> GridLayout` | 列間・行間の両方の間隔を設定（`>= 0` にクランプ） |
| `.compute(&self, area: &Rect) -> List<List<Rect>>` | トラックを解決し `[row][column]` 形式の 2 次元グリッドを返却 |

## ショートカット {#shortcuts}

すべての便利ヘルパーは `core.term.layout.shortcuts` に定義され、`core.term.layout` から再エクスポートされています。`equal_columns` は列間に 1 セルの間隔を適用し、`equal_rows` は間隔なしになります。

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

## レスポンシブ {#responsive}

`Breakpoint` は `public min_width: Int` と `public name: Text` を持つレコード型であり（`PartialEq`、`Eq`、`Clone`、および `Debug` を実装）、4 つの標準段階はモジュール定数として定義されているため、アプリケーション独自のブレークポイントを並べて定義できます。`core.term.layout` は `Breakpoint`、`MOBILE`、`TABLET`、`DESKTOP`、`WIDE`、`current_breakpoint`、`responsive` を再エクスポートしており、`matches_breakpoint` と `responsive4` は `core.term.layout.responsive` からインポートします。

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

閾値は `mobile < 80 ≤ tablet < 120 ≤ desktop < 160 ≤ wide` です。最大の境界は 160 列であり、`current_breakpoint` は最も広い値から降順に `min_width` を比較します。
