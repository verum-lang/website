---
sidebar_position: 3
title: API reference — layout
description: Rect, LayoutConstraint, TermLayout, Flex, FlexLayout, GridLayout, Responsive.
status: partial
status_detail: "core-tests/term/layout/{rect, flex, grid, responsive, shortcuts} pass under the interpreter (partial) alongside partial coverage in core-tests/term/layout/constraint; native AOT parity is tracked separately."
---

# API reference — layout

All types live in `core.term.layout`. See [the layout concept
page](../concepts/layout-system.md) for guided usage.

## Quick start {#quick-start}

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

## `Rect`

A rectangle covers a half-open range of terminal cells. Construct it with
`Rect.new(x, y, width, height)`. The origin is signed and writable. The
constructor clamps negative dimensions to zero. Read the dimensions with
`width()` and `height()`. `core.term.layout.rect` also provides `Position`
(`{ public x: Int, public y: Int }`) with `Position.new(x, y)`,
`Position.origin()`, and `distance(&other)` for Manhattan distance.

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

| Operation | Result |
| --- | --- |
| `left()`, `top()` | Coordinates of the first cell |
| `right()`, `bottom()` | Exclusive end coordinates |
| `area()`, `is_empty()` | Cell count and whether either dimension is zero |
| `contains(x, y)`, `clamp_position(x, y)` | Test membership or clamp a position to the bounds. An empty axis clamps to its origin. |
| `inner(margin)`, `centered(width, height)` | Inset the bounds or center a rectangle whose dimensions fit inside them |
| `intersection(&other)`, `union(&other)` | Overlap or bounding rectangle |
| `split_horizontal(at)`, `split_vertical(at)` | Two rectangles split at a clamped offset from the left or top edge |

## `Margin`

The signed fields are `top`, `right`, `bottom`, and `left`. Use `Margin.ZERO`,
`Margin.uniform(n)`, `Margin.horizontal(n)`, `Margin.vertical(n)`, or
`Margin.symmetric(horizontal, vertical)`. The methods `total_horizontal()`
and `total_vertical()` sum the corresponding sides.

## `LayoutConstraint`

Use `LayoutConstraint` and `TermLayout` for terminal layout.
`core.term.layout` also re-exports shorthand aliases `Constraint` and
`Layout`, though bare `Constraint` and `Layout` also exist in other stdlib
modules (`core.database.sqlite.native.vtabs.protocol.Constraint`, `core.mem.Layout`, and
`core.math.tensor.Layout`). Choose the split axis via the constructor
(`TermLayout.horizontal()` or `TermLayout.vertical()`).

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

| Method | Effect |
| --- | --- |
| `TermLayout.horizontal() -> TermLayout` | Create a horizontal layout splitting width into columns |
| `TermLayout.vertical() -> TermLayout` | Create a vertical layout splitting height into rows |
| `.constraints(cs: List<LayoutConstraint>) -> TermLayout` | Set the per-pane sizing constraints |
| `.margin(m: Margin) -> TermLayout` | Set outer margin inset before splitting |
| `.flex(f: Flex) -> TermLayout` | Set the free-space distribution mode |
| `.spacing(n: Int) -> TermLayout` | Set gap in cells between adjacent panes |
| `.split(&self, area: Rect) -> List<Rect>` | Solve constraints in five priority passes and return one `Rect` per constraint |

## Flex layout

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

| Method | Effect |
| --- | --- |
| `FlexLayout.row() -> FlexLayout` | Create a row-direction flex container with default alignment and no wrap |
| `FlexLayout.column() -> FlexLayout` | Create a column-direction flex container |
| `.wrap(w: FlexWrap) -> FlexLayout` | Control single-line vs wrapping flex lines |
| `.justify(j: JustifyContent) -> FlexLayout` | Distribute remaining space along the main axis |
| `.align_items(a: AlignItems) -> FlexLayout` | Set default cross-axis alignment for items |
| `.align_content(ac: AlignContent) -> FlexLayout` | Distribute wrapped lines along the cross axis |
| `.gap(n: Int) -> FlexLayout` | Set gap in cells between adjacent items |
| `.compute(&self, container: Rect, items: &List<FlexItem>) -> List<Rect>` | Compute positioned rectangles for all items |
| `FlexItem.new() -> FlexItem` | Create a default item (`Auto` basis, `grow: 0.0`, `shrink: 1.0`) |
| `.grow(f: Float) -> FlexItem` | Set the flex-grow weight |
| `.shrink(f: Float) -> FlexItem` | Set the flex-shrink weight |
| `.fixed(n: Int) -> FlexItem` | Set `FlexBasis.Fixed(n)` |
| `.percentage(p: Int) -> FlexItem` | Set `FlexBasis.Percentage(p)` |
| `.min(n: Int) -> FlexItem` | Set minimum main-axis size |
| `.max(n: Int) -> FlexItem` | Set maximum main-axis size |
| `.align(a: AlignItems) -> FlexItem` | Override cross-axis alignment for this item |

## Grid layout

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

| Method | Effect |
| --- | --- |
| `GridLayout.new(columns: List<GridTrack>, rows: List<GridTrack>) -> GridLayout` | Create a grid from explicit column and row tracks |
| `.column_gap(gap: Int) -> GridLayout` | Set spacing in cells between columns (clamped to `>= 0`) |
| `.row_gap(gap: Int) -> GridLayout` | Set spacing in cells between rows (clamped to `>= 0`) |
| `.gap(gap: Int) -> GridLayout` | Set both column and row gaps (clamped to `>= 0`) |
| `.compute(&self, area: &Rect) -> List<List<Rect>>` | Resolve tracks and return a 2D grid indexed as `[row][column]` |

## Shortcuts

All convenience helpers live in `core.term.layout.shortcuts` and are
re-exported from `core.term.layout`. `equal_columns` applies a 1-cell spacing
between columns; `equal_rows` uses zero spacing.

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

## Responsive

`Breakpoint` is a record carrying `public min_width: Int` and `public name: Text` (implementing `PartialEq`, `Eq`, `Clone`, and `Debug`), and the four
standard tiers are module constants so applications can define custom
breakpoints beside them. `core.term.layout` re-exports `Breakpoint`, `MOBILE`,
`TABLET`, `DESKTOP`, `WIDE`, `current_breakpoint`, and `responsive`;
`matches_breakpoint` and `responsive4` are imported from
`core.term.layout.responsive`.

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

Thresholds: `mobile < 80 ≤ tablet < 120 ≤ desktop < 160 ≤ wide` — the widest
boundary is 160 columns, and `current_breakpoint` compares against `min_width`
from widest down.
