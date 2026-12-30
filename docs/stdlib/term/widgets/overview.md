---
sidebar_position: 1
title: Widget catalogue
description: Every built-in widget at a glance, with a minimal example for each.
status: partial
status_detail: "Catalogue of the 19 built-in widgets in core.term.widget; 18 of 19 widget suites pass under the interpreter in core-tests/term/widget/*, while widget/canvas remains unverified and native AOT parity is tracked separately."
---

# Widget catalogue

`core.term.widget` ships nineteen composable widgets. Eighteen implement
`Widget` (stateless) or `StatefulWidget` (with an associated `State` type);
`TermSplit` computes pane rectangles via `layout` and draws its divider via
`render_divider`. Four types also carry shorter re-export aliases in
`core.term.widget` and `core.term`: `TextSpan` (`Span`), `TableRow` (`Row`),
`TermGauge` (`Gauge`), and `TermSplit` (`Split`).

## Quick start {#quick-start}

Combine a rounded `Block` frame and a styled `Paragraph` and render them into a headless `Buffer`:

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

## Containers & framing

### `Block`
Border + title + padding, the universal framing widget.

```verum
Block.new()
    .title(" Logs ")
    .borders(Borders.ALL)
    .border_type(BorderType.Rounded)
    .style(Style.new().fg(Color.Cyan))
```

For a custom border, pass `BorderType.Custom { chars }` to
`border_type`. Construct `chars` as a `BorderChars` record with a glyph for each
edge (`top`, `bottom`, `left`, `right`) and each corner (`top_left`,
`top_right`, `bottom_left`, `bottom_right`).

### `Split`
Two panes with an interactive divider (horizontal or vertical). Sizing lives on
`SplitState` (`SplitState.ratio` or `SplitState.fixed`).

```verum
let state = SplitState.ratio(0.3);
let (left, div, right) = TermSplit.horizontal().layout(area, &state);
TermSplit.horizontal().render_divider(div, buf, &state);
```

## Text

### `Paragraph`
Styled multi-line text with `NoWrap`, `CharWrap`, or `WordWrap`.

```verum
Paragraph.new()
    .text([Line.raw("First line"), Line.styled("Second", Style.new().bold())])
    .wrap(Wrap.WordWrap)          // NoWrap | WordWrap | CharWrap
    .alignment(Alignment.Center)
```

## Lists & tables

Inside `Model.view(&self, frame: &mut Frame)`, render stateful widgets with `frame.render_stateful_widget(widget, area, &mut state)` (or render directly into a standalone `&mut Buffer` in unit tests and custom pipelines, or borrow `frame.buffer_mut()` for helpers like `TermSplit.render_divider`).

### `SelectableList`
Scrollable single-select list. `new` and `highlight_symbol` take owned values
(`List<Line>` and `Text`).

```verum
SelectableList.new(items)
    .block(Block.new().title("Files"))
    .highlight_style(Style.new().reversed())
    .highlight_symbol("> ")
    .render(area, &mut buf, &mut state);
```

### `Table`
Structured rows with per-column `LayoutConstraint` widths. The widths are
a constructor argument — there is no `.widths(…)` builder — and the row
type is `TableRow` (re-exported as `Row`).

```verum
Table.new(rows, [LayoutConstraint.Percentage(40),
                 LayoutConstraint.Percentage(60)])
    .header(TableRow.new(["Name", "Value"]))
    .highlight_spacing(HighlightSpacing.WhenSelected)
    .render(area, &mut buf, &mut state);
```

### `Tree<T>`
Nested items with expand/collapse, connectors, and path-based selection.

```verum
Tree.new(items)
    .highlight_style(Style.new().bg(Color.Blue).fg(Color.White))
    .highlight_symbol("> ")
    .render(area, &mut buf, &mut state);
```

## Input

### `TextInput`
Single-line editor with selection, undo/redo, clipboard, grapheme cursor, and
Emacs bindings.

```verum
TextInput.new()
    .block(Block.new().title("Search"))
    .placeholder("type here…")
    .render(area, &mut buf, &mut state);
```

### `TextArea`
Multi-line editor with line-array storage, line numbers, and tab expansion.

```verum
TextArea.new()
    .line_numbers(true)
    .wrap(WrapMode.NoWrap)
    .render(area, &mut buf, &mut state);
```

### `Dropdown<T>`
Select widget with optional incremental search.

```verum
Dropdown.new(items, |x| x.name.clone())
    .searchable(true)
    .max_visible(8)
    .render(area, &mut buf, &mut state);
```

### `Menu`
Vertical menu with submenus, shortcuts, disabled items, and separators.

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

### `Dialog`
Modal window with buttons.

```verum
Dialog.new("Save changes?")
    .buttons([DialogButton.new("Save"), DialogButton.new("Discard"), DialogButton.new("Cancel")])
```

## Progress & feedback

### `Gauge`
Smooth progress bar (8 sub-cell levels ▏▎▍▌▋▊▉█). `TermGauge` is re-exported as
`Gauge` and accepts either `.percent(Int)` or `.ratio(Float)`.

```verum
TermGauge.new().percent(state.progress).style(Style.new().fg(Color.Green))
```

### `Spinner`
Frame-based animation (`dots`, `line`, `moon`, `earth`, `arrows`, `blocks`, plus
`SpinnerFrames.dots_pulse()` via `Spinner.new`).

```verum
Spinner.dots().label_text("Loading…").render(area, &mut buf, &mut state);
```

### `Notification`
Toast with severity `NotificationLevel` (`Info`, `Warning`, `Error`, `Success`).

```verum
Notification.success("Saved!").title("IO").width(40).render(area, buf);
```

### `Scrollbar`
Thin scroll indicator (vertical or horizontal).

```verum
// Orientation picks the constructor; there is no `Scrollbar.new`, and
// `ScrollbarOrientation` has two variants — Vertical and Horizontal.
Scrollbar.vertical()
    .render(area, &mut buf, &mut state);
```

## Charts

### `Sparkline`
Compact bar chart using 8-level Unicode blocks.

```verum
Sparkline.new(data).bar_style(Style.new().fg(Color.Yellow))
```

### `BarChart`
Grouped bars with per-bar labels and values, vertical or horizontal.

```verum
BarChart.new(groups).bar_width(4).group_gap(2).direction(Direction.Vertical)
```

### `Canvas`
A Braille cell holds 2×4 dots, a half-block cell holds 1×2 pixels, and a
block cell holds one pixel. Both ends of each world-coordinate range are
visible. The minimum x maps to the leftmost pixel and the minimum y maps to
the bottom pixel. Lines include both endpoints.

```verum
let node = Heap.new(LineShape.new(-2.0, 10.0, 2.0, 20.0, Color.Green));
Canvas.new().mode(CanvasMode.Block).x_bounds(-2.0, 2.0).y_bounds(10.0, 20.0)
    .paint(node as Heap<dyn Shape>)
```

In the VBC interpreter, releasing a canvas that owns a shape can report
`typed destruction lacks a concrete owned declaration` when the shape is
dropped.

## Navigation

### `Tabs`
Single-row tab bar with dividers.

```verum
Tabs.new(["Overview", "Metrics", "Logs"]).select(1).divider(" | ")
```

---

For full constructor, builder, and state method signatures across every widget,
see the [API reference — widgets](../reference/api-widgets).
