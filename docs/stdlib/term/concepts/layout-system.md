---
sidebar_position: 5
title: Layout
description: Rect, LayoutConstraint, FlexLayout, GridLayout — three complementary layout engines.
status: partial
status_detail: "Conceptual guide to core.term.layout; core-tests/term/layout/{rect, flex, grid, responsive, shortcuts} pass under the interpreter (partial) alongside partial coverage in core-tests/term/layout/constraint, while native AOT parity is tracked separately."
---

# Layout

`core.term.layout` ships three layout engines. They are not alternatives;
each is the right tool for a different shape of problem. All three output
`Rect` areas (`List<Rect>` from `TermLayout` and `FlexLayout`,
`List<List<Rect>>` from `GridLayout`), so you can freely nest and mix
them inside a single view.

## Quick start {#quick-start}

```verum
mount core.collections.list.List;
mount core.term.layout.rect.{Margin, Rect};
mount core.term.layout.flex.{FlexLayout, FlexItem};
mount core.term.layout.grid.{GridLayout, GridTrack};

fn main() {
    let screen = Rect.new(0, 0, 80, 24).inner(Margin.uniform(1));
    assert_eq(screen.width(), 78);
    assert_eq(screen.height(), 22);

    // 1-D row layout with fixed sidebar + growing main pane.
    let flex_items: List<FlexItem> = [FlexItem.new().fixed(20), FlexItem.new().grow(1.0)];
    let panes = FlexLayout.row().gap(2).compute(screen, &flex_items);
    assert_eq(panes[0].width(), 20);
    assert_eq(panes[1].width(), 56);

    // 2-D grid inside the main pane.
    let cols: List<GridTrack> = [GridTrack.Fr(1.0), GridTrack.Fr(1.0)];
    let rows: List<GridTrack> = [GridTrack.Fixed(4), GridTrack.Auto];
    let cells = GridLayout.new(cols, rows).gap(2).compute(&panes[1]);
    assert_eq(cells.len(), 2);
    assert_eq(cells[0][0].width(), 27);
    assert_eq(cells[1][0].height(), 16);
    print("term layout quick start ok\n");
}
```

## `Rect`

Layout engines produce rectangles in terminal cells and widgets render inside
them. The origin is at the top left. Increasing `x` moves right and increasing
`y` moves down. The right and bottom edges are exclusive.

```verum
mount core.term.layout.{Margin, Rect};

fn main() {
    let content = Rect.new(0, 0, 20, 8).inner(Margin.uniform(1));
    assert_eq(content.x, 1);
    assert_eq(content.width(), 18);
    assert_eq(content.height(), 6);
}
```

## `Constraint` — linear splitter

The simplest engine: split one `Rect` along one axis by a list of sizing
rules. `core.term.layout` defines `LayoutConstraint` and `TermLayout` and
also re-exports them under the shorthand aliases `Constraint` and `Layout`.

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

The solver resolves constraints in five greedy passes in priority order:
`Length` → `Min`/`Max` → `Percentage` → `Ratio` → `Fill`.

- `Length(n)` claims an exact `n` cells (clamped to remaining space).
- `Min(n)` guarantees at least `n` cells and `Max(n)` caps at `n` cells.
- `Percentage(p)` takes `p / 100` of the available space (clamped to `0..100` and remaining space).
- `Ratio(num, den)` takes `num / den` of the remaining space after earlier passes.
- `Fill(w)` is the greedy variant: all `Fill` constraints share the remaining space weighted by `w`, with any rounding remainder assigned to the last `Fill` entry.

Use `TermLayout` when you have a one-dimensional split (toolbar / main /
status line) and do not need wrapping.

## `Flex` — CSS Flexbox Level 1

```mermaid
flowchart LR
    direction LR
    C[Container Rect] --> Items
    Items -->|flex-grow/shrink| G[Growing]
    Items -->|flex-basis| B[Basis]
    Items -->|justify-content| J[Justified]
    Items -->|align-items| A[Cross-aligned]
    A --> Out["List&lt;Rect&gt;"]
```

Full CSS Flexbox:

* `FlexDirection`: `Row | RowReverse | Column | ColumnReverse`
* `FlexWrap`: `NoWrap | Wrap | WrapReverse`
* `JustifyContent`: `FlexStart | FlexEnd | Center | SpaceBetween | SpaceAround | SpaceEvenly`
* `AlignItems`: `Stretch | FlexStart | FlexEnd | Center | Baseline`
* `AlignContent`: `FlexStart | FlexEnd | Center | Stretch | SpaceBetween | SpaceAround`
* `FlexBasis`: `Auto | Fixed(Int) | Percentage(Int)`
* Per-item `FlexItem` builders: `.fixed(n)`, `.percentage(p)`, `.grow(g)`, `.shrink(s)`, `.min(n)`, `.max(n)`, `.align(alignment)`.

The grow/shrink algorithm follows the CSS spec — items that hit a
`min_size` or `max_size` bound are frozen, then the remaining free space
is redistributed among the unfrozen items until everyone is frozen or there
is no more space to distribute.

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

Use `FlexLayout` for toolbars, horizontally-stretched rows, wrapping card
grids, and any 1-D layout that needs per-item growth control.

## `Grid` — CSS Grid Level 1

Two-dimensional tracks with CSS-style track sizing:

```verum
public type GridTrack is
    | Fixed(Int)            // exact cell count
    | Fr(Float)             // fractional remainder
    | MinMax(Int, Int)      // minimum and maximum cell count
    | Auto;                 // treated as Fr(1.0) in layout

let grid = GridLayout.new(
        [GridTrack.Fr(1.0), GridTrack.Fr(2.0), GridTrack.Fixed(20)],
        [GridTrack.Fixed(3), GridTrack.Fr(1.0)],
    )
    .gap(1);

let area = frame.size();
let cells = grid.compute(&area);  // List<List<Rect>>, [row][col]
```

Use `GridLayout` (with `.gap(n)`, `.column_gap(n)`, or `.row_gap(n)`) for
dashboards, forms with label/value columns, and anywhere you want
consistent rows *and* columns simultaneously.

## Shortcuts

The most common layouts are pre-cooked in `core.term.layout.shortcuts`:

```verum
mount core.term.layout.shortcuts.*;

let (header, body, footer) = header_body_footer(area, 3, 1);
let (sidebar, main)        = sidebar_main(area, 25);
let cols                   = equal_columns(area, 4);
let rows                   = equal_rows(area, 3);
let centered_area          = centered(area, 60, 20);  // 60×20 box in middle
```

`percentage_split(area, &pcts)` and `percentage_rows(area, &pcts)` are
also provided for percentage-based splits.

## Responsive

`core.term.layout.responsive` defines `Breakpoint` as a record with four
standard width thresholds: `MOBILE` (`0..79` cols), `TABLET` (`80..119`
cols), `DESKTOP` (`120..159` cols), and `WIDE` (`160+` cols).

```verum
mount core.term.layout.responsive.{
    Breakpoint, MOBILE, TABLET, DESKTOP, WIDE,
    current_breakpoint, matches_breakpoint, responsive,
};

public fn current_breakpoint(width: Int) -> Breakpoint;
public fn matches_breakpoint(width: Int, bp: &Breakpoint) -> Bool;
```

Use `matches_breakpoint` or `responsive` in `view()` to pick a different
layout per terminal width:

```verum
if !matches_breakpoint(area.width(), &DESKTOP) {
    render_stacked(frame);
} else {
    render_side_by_side(frame);
}
```

Respond to terminal resizes through `Event.Resize(ResizeEvent)`, or use
`Subscription.Interval` (`core.term.app.subscription.interval`) for
periodic updates.

## Choosing an engine {#choosing-a-layout-engine}

| Problem | Engine |
|---|---|
| "Toolbar + main + status bar" | `TermLayout` (`LayoutConstraint`) |
| "Two columns, right side grows" | `FlexLayout` |
| "Wrap cards to N per row" | `FlexLayout` with `FlexWrap.Wrap` |
| "Left pane fixed 30 cols, right fills" | `sidebar_main` shortcut |
| "Dashboard with header row + grid of cards" | `TermLayout` + `GridLayout` |
| "Form with label column and input column" | `GridLayout` |
| "Resizable two-pane split" | [`Split`](../widgets/overview.md) (`TermSplit`) widget |
