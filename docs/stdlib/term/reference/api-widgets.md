---
sidebar_position: 1
title: API reference — widgets
description: Full signature reference for every widget in core.term.widget.
status: partial
status_detail: "18 of 19 built-in widgets pass under the interpreter in core-tests/term/widget/{barchart, block, dialog, dropdown, gauge, input, list, menu, notification, paragraph, scrollbar, sparkline, spinner, split, table, tabs, textarea, tree}; widget/canvas remains unverified and native AOT parity is tracked separately."
---

# API reference — widgets

All 19 widget structs and their state types live in `core.term.widget` and
are re-exported from both `core.term.widget.*` and the root module
`core.term.*`. Four types use shorter aliases in those re-exports while
keeping their full names in their leaf submodules: `TextSpan` (`Span`),
`TableRow` (`Row`), `TermGauge` (`Gauge`), and `TermSplit` (`Split`).
Companion configuration types referenced below (`BorderChars`,
`ScrollbarOrientation`, `CanvasMode`, `Marker`, `Shape`, `SparkDirection`,
`BarSet`, `Pos`) are exported from `core.term.widget` rather than `core.term`.
`core.term.app` exports the application framework
(`Model`, `Command`, `Subscription`, prompts, accessibility) rather than
widgets. This page is a dense reference; for guided explanations see the
[widget catalogue](../widgets/overview.md).

## Quick start {#quick-start}

Compute a `Block` inner rectangle and render a framed `Paragraph` into an off-screen `Buffer`:

```verum
mount core.term.layout.{Rect};
mount core.term.render.{Buffer};
mount core.term.style.{Style};
mount core.term.widget.{Alignment, Block, Borders, Line, Paragraph, Widget};

fn main() {
    let block = Block.new()
        .title("Status")
        .title_alignment(Alignment.Center)
        .borders(Borders.ALL);
    let inner = block.inner(Rect.new(0, 0, 20, 5));
    assert_eq(inner.width(), 18);
    assert_eq(inner.height(), 3);
    let para = Paragraph.new()
        .text([Line.raw("Ready")])
        .block(block)
        .style(Style.new());
    let mut buf = Buffer.new(20, 5);
    para.render(Rect.new(0, 0, 20, 5), &mut buf);
    assert_eq(buf.width(), 20);
    print(f"term widgets ok: inner={inner.width()}x{inner.height()}");
}
```

## Protocols

```verum
public type Widget is protocol {
    fn render(&self, area: Rect, buf: &mut Buffer);
};

public type StatefulWidget is protocol {
    type State;
    fn render(self, area: Rect, buf: &mut Buffer, state: &mut Self.State);
};

public type Styled is protocol {
    fn style(self, style: Style) -> Self;
};
```

## `Block`

`Block` implements `Widget` and `Styled`. Builder methods consume `self` by
value and return `Block`; `inner` borrows `&self`.

```verum
public type BorderType is
    | None
    | Plain
    | Rounded
    | Double
    | Thick
    | Custom { public chars: BorderChars };

public type Alignment is Left | Center | Right;
```

| Method | Effect |
| --- | --- |
| `Block.new() -> Block` | Create a block with `Borders.NONE`, `BorderType.Rounded`, `Alignment.Left`, and `Margin.ZERO` |
| `.title(self, title: Text) -> Block` | Set the top-border title |
| `.title_alignment(self, align: Alignment) -> Block` | Align the title (`Left`, `Center`, `Right`) |
| `.borders(self, borders: Borders) -> Block` | Select border sides (`NONE`, `TOP`, `RIGHT`, `BOTTOM`, `LEFT`, `ALL`, or `.union(other)`) |
| `.border_type(self, bt: BorderType) -> Block` | Select border line glyphs (`None`, `Plain`, `Rounded`, `Double`, `Thick`, or `Custom`) |
| `.border_style(self, style: Style) -> Block` | Set the style applied to border glyphs and title |
| `.style(self, style: Style) -> Block` | Set the background/content fill style (`Styled`) |
| `.padding(self, padding: Margin) -> Block` | Inset inner content by a `Margin` |
| `.inner(&self, area: Rect) -> Rect` | Compute the inner area remaining after borders and padding |

## `Paragraph`

`Paragraph` implements `Widget` and `Styled`. `TextSpan` is re-exported as
`Span` from `core.term.widget` and `core.term`.

```verum
public type Wrap is
    | NoWrap
    | WordWrap
    | CharWrap;
```

| Method | Effect |
| --- | --- |
| `Paragraph.new() -> Paragraph` | Create an empty paragraph (`Wrap.NoWrap`, `Alignment.Left`, scroll `(0, 0)`) |
| `.text(self, text: List<Line>) -> Paragraph` | Set the displayed lines |
| `.wrap(self, wrap: Wrap) -> Paragraph` | Select wrap mode (`NoWrap`, `WordWrap`, `CharWrap`) |
| `.alignment(self, alignment: Alignment) -> Paragraph` | Set horizontal line alignment |
| `.block(self, block: Block) -> Paragraph` | Wrap the paragraph in a `Block` |
| `.style(self, style: Style) -> Paragraph` | Set the base style (`Styled`) |
| `.scroll(self, scroll: (Int, Int)) -> Paragraph` | Set `(horizontal_offset, vertical_offset)` in cells/lines |

Build a line from styled runs with `Line.from(spans)`, `Line.raw(text)`, or
`Line.styled(text, style)`, or chain two `TextSpan` values with
`first.then(second)`. Use the following methods to inspect spans and lines:

| Method | Result |
| --- | --- |
| `TextSpan.raw(content: Text) -> TextSpan` | Construct an unstyled run |
| `TextSpan.styled(content: Text, style: Style) -> TextSpan` | Construct a styled run |
| `span.content(&self) -> &Text` | Shared reference to the run's `Text` |
| `span.style(&self) -> Style` | Copy of the run's `Style` |
| `span.width(&self) -> Int` | Display width in terminal columns |
| `line.spans(&self) -> &[TextSpan]` | Read-only slice of runs in display order |
| `line.width(&self) -> Int` | Total display width across all spans |

## `SelectableList`

`SelectableList` implements `Styled` and `StatefulWidget` with
`type State = ListState`. Both `new` and `highlight_symbol` take owned values
(`List<Line>` and `Text`).

```verum
public type ListState is {
    public selected: Maybe<Int>,
    public offset: Int,
};
```

| Method | Effect |
| --- | --- |
| `SelectableList.new(items: List<Line>) -> SelectableList` | Create a list from owned `Line` items (default symbol `">> "`) |
| `.block(self, block: Block) -> SelectableList` | Wrap the list in a `Block` |
| `.style(self, style: Style) -> SelectableList` | Set the base style (`Styled`) |
| `.highlight_style(self, style: Style) -> SelectableList` | Set the style for the selected row |
| `.highlight_symbol(self, symbol: Text) -> SelectableList` | Set the prefix drawn before the selected row |
| `ListState.new() -> ListState` | Create unselected state at offset `0` |
| `ListState.with_selected(idx: Int) -> ListState` | Create state with item `idx` selected |
| `state.next(&mut self, total: Int)` | Advance selection by one, wrapping from `total - 1` to `0` |
| `state.previous(&mut self, total: Int)` | Move selection up by one, wrapping from `0` to `total - 1` |
| `state.unselect(&mut self)` | Clear `selected` to `Maybe.None` |

## `Table`

Column widths are a constructor argument — there is no `.widths(...)` builder.
`TableRow` is re-exported as `Row` from `core.term.widget` and `core.term`;
`TableRow.new` takes cell `Text` values, and `TableCell` represents an
individually styled cell. `Table` implements `StatefulWidget` with
`type State = TableState`.

```verum
public type HighlightSpacing is Always | WhenSelected | Never;

public type TableState is {
    selected: Maybe<Int>,
    offset: Int,
};
```

| Method | Effect |
| --- | --- |
| `Table.new(rows: List<TableRow>, widths: List<LayoutConstraint>) -> Table` | Create a table with row list and column constraints |
| `.header(self, row: TableRow) -> Table` | Set optional header row |
| `.footer(self, row: TableRow) -> Table` | Set optional footer row |
| `.block(self, block: Block) -> Table` | Wrap the table in a `Block` |
| `.style(self, style: Style) -> Table` | Set the base table style |
| `.highlight_style(self, style: Style) -> Table` | Set the style applied to the selected row |
| `.highlight_symbol(self, sym: Text) -> Table` | Set the prefix for the selected row |
| `.highlight_spacing(self, hs: HighlightSpacing) -> Table` | Control highlight column reservation |
| `.column_spacing(self, spacing: Int) -> Table` | Set cell gap between columns (default `1`) |
| `TableRow.new(cells: List<Text>) -> TableRow` | Build an unstyled row from text strings |
| `TableRow.styled(cells: List<Text>, style: Style) -> TableRow` | Build a uniformly styled row |
| `row.height(self, h: Int) -> TableRow` | Set row height in lines (default `1`) |
| `row.style(self, s: Style) -> TableRow` | Set row style |
| `row.bottom_margin(self, m: Int) -> TableRow` | Set gap below the row (default `0`) |
| `TableCell.raw(text: Text) -> TableCell` | Create a plain cell |
| `TableCell.styled(text: Text, style: Style) -> TableCell` | Create a styled cell |
| `TableCell.from_line(line: Line) -> TableCell` | Create a cell from an existing `Line` |
| `TableState.new() -> TableState` | Create unselected table state |
| `TableState.with_selected(idx: Int) -> TableState` | Create table state with row `idx` selected |
| `state.select(&mut self, index: Maybe<Int>)` | Set or clear the selected row |
| `state.next(&mut self, total: Int)` | Move down, clamping at `total - 1` |
| `state.previous(&mut self)` | Move up, clamping at `0` |
| `state.first(&mut self)` | Jump to row `0` |
| `state.last(&mut self, total: Int)` | Jump to row `(total - 1).max(0)` |

## `TextInput`

`TextInput` implements `Styled` and `StatefulWidget` with
`type State = TextInputState`. Both `TextInputState.new()` and
`TextInputState.with_value(value)` are associated constructors.

| Method | Effect |
| --- | --- |
| `TextInput.new() -> TextInput` | Create a single-line text input |
| `.block(self, block: Block) -> TextInput` | Wrap the input in a `Block` |
| `.style(self, style: Style) -> TextInput` | Set the base style (`Styled`) |
| `.placeholder(self, text: Text) -> TextInput` | Set text displayed when the value is empty |
| `.placeholder_style(self, style: Style) -> TextInput` | Set placeholder style |
| `.cursor_style(self, style: Style) -> TextInput` | Set cursor cell style |
| `.selection_style(self, style: Style) -> TextInput` | Set selection highlight style |
| `.mask(self, ch: Char) -> TextInput` | Mask each grapheme with `ch` (e.g. for passwords) |
| `TextInputState.new() -> TextInputState` | Create empty editor state (default undo cap `64`) |
| `TextInputState.with_value(value: Text) -> TextInputState` | Create state initialized with `value`, cursor at end |
| `state.history_cap(self, cap: Int) -> TextInputState` | Set maximum undo snapshots kept (clamped to `>= 1`) |
| `state.has_selection(&self) -> Bool` | Return `true` when anchor differs from cursor |
| `state.selection_range(&self) -> (Int, Int)` | Return ordered `(start, end)` byte offsets |
| `state.selected_text(&self) -> Text` | Return selected substring (empty if none) |
| `state.select_all(&mut self)` / `.clear_selection(&mut self)` | Select all text or collapse selection to cursor |
| `state.undo(&mut self) -> Bool` / `.redo(&mut self) -> Bool` | Step backward or forward in edit history |
| `state.insert_char(&mut self, ch: Char)` / `.insert_text(&mut self, text: &Text)` | Insert at cursor (replacing any active selection) |
| `state.delete_backward(&mut self)` / `.delete_forward(&mut self)` | Delete one grapheme before or after cursor (or selection) |
| `state.delete_word_backward(&mut self)` / `.delete_word_forward(&mut self)` | Delete word before or after cursor |
| `state.kill_to_end(&mut self) -> Text` / `.kill_to_start(&mut self) -> Text` | Kill from cursor to line end or start |
| `state.delete_selection(&mut self) -> Text` / `.clear(&mut self)` | Remove selection or clear entire buffer |
| `state.move_left` / `move_right` / `move_word_left` / `move_word_right` / `move_home` / `move_end(&mut self, extend_selection: Bool)` | Move caret; extend selection when `extend_selection` is `true` |
| `state.copy(&self) -> Text` / `.cut(&mut self) -> Text` / `.paste(&mut self, text: &Text)` | Widget-level clipboard helpers |
| `state.handle_key(&mut self, ke: KeyEvent) -> Bool` | Dispatch standard Emacs/readline bindings; return `true` if handled |

Default keybindings (via `handle_key`):

| Key | Action |
|---|---|
| Ctrl+A / Home | Line start |
| Ctrl+E / End | Line end |
| Ctrl+B / ← | Grapheme left |
| Ctrl+F / → | Grapheme right |
| Alt+B / Ctrl+← | Word left |
| Alt+F / Ctrl+→ | Word right |
| Ctrl+K | Kill to end |
| Ctrl+U | Kill to start |
| Ctrl+W / Ctrl+Backspace | Delete word backward |
| Alt+D / Ctrl+Delete | Delete word forward |
| Ctrl+H / Backspace | Delete backward |
| Ctrl+D / Delete | Delete forward |
| Ctrl+Z | Undo |
| Ctrl+Y | Redo |
| Shift+arrow | Extend selection |

## `TextArea`

`TextArea` implements `Styled` and `StatefulWidget` with
`type State = TextAreaState`. `TextAreaState.new()` and
`TextAreaState.from_text(text)` are associated constructors.

```verum
public type WrapMode is NoWrap | CharWrap | WordWrap;

public type Pos is {
    public line: Int,
    public col: Int,
};
// Methods: Pos.new(line: Int, col: Int) -> Pos, eq(&self, other: &Pos) -> Bool, lt(&self, other: &Pos) -> Bool
```

| Method | Effect |
| --- | --- |
| `TextArea.new() -> TextArea` | Create a multi-line editor (`WrapMode.NoWrap`, `tab_width: 4`) |
| `.block(self, b: Block) -> TextArea` | Wrap the editor in a `Block` |
| `.style(self, st: Style) -> TextArea` | Set the base style (`Styled`) |
| `.cursor_style(self, s: Style) -> TextArea` | Set cursor cell style |
| `.selection_style(self, s: Style) -> TextArea` | Set selection highlight style |
| `.line_numbers(self, on: Bool) -> TextArea` | Toggle the line-number gutter |
| `.line_number_style(self, s: Style) -> TextArea` | Set gutter style |
| `.wrap(self, w: WrapMode) -> TextArea` | Set display wrap mode |
| `.tab_width(self, n: Int) -> TextArea` | Set rendered spaces per tab (clamped to `>= 1`) |
| `TextAreaState.new() -> TextAreaState` | Create empty single-line state |
| `TextAreaState.from_text(text: &Text) -> TextAreaState` | Split `text` on `'\n'` and place cursor at the end |
| `state.to_text(&self) -> Text` | Join lines with `"\n"` |
| `state.has_selection(&self) -> Bool` / `.selection_range(&self) -> (Pos, Pos)` | Query selection state and ordered `(start, end)` positions |
| `state.select_all(&mut self)` / `.clear_selection(&mut self)` | Select entire document or collapse selection |
| `state.undo(&mut self) -> Bool` / `.redo(&mut self) -> Bool` | Step edit history (bounded to `64` snapshots) |
| `state.insert_char(&mut self, ch: Char)` / `.insert_text(&mut self, text: &Text)` / `.insert_newline(&mut self)` | Insert text or split lines at cursor |
| `state.delete_backward(&mut self)` / `.delete_forward(&mut self)` | Delete grapheme, join lines, or remove selection |
| `state.move_left` / `move_right` / `move_up` / `move_down` / `move_line_start` / `move_line_end` / `move_document_start` / `move_document_end(&mut self, ext: Bool)` | Move cursor with optional selection extension |
| `state.copy(&self) -> Text` / `.cut(&mut self) -> Text` / `.paste(&mut self, text: &Text)` | Clipboard helpers across single or multiple lines |
| `state.handle_key(&mut self, ke: KeyEvent) -> Bool` | Handle navigation, editing, Enter, Tab, Ctrl+A/E/Z/Y, and Ctrl+Home/End |

## `Dropdown<T>`

`Dropdown<T>` implements `Styled` and `StatefulWidget` with
`type State = DropdownState`. `DropdownState.new()` and
`DropdownState.with_selected(idx)` are associated constructors.

| Method | Effect |
| --- | --- |
| `Dropdown.new(items: List<T>, label_fn: fn(&T) -> Text) -> Dropdown<T>` | Create a select widget with item list and label formatter |
| `.placeholder(self, t: Text) -> Dropdown<T>` | Set text shown when no item is selected (default `"(select)"`) |
| `.closed_block(self, b: Block) -> Dropdown<T>` | Set optional `Block` around the closed header |
| `.open_block(self, b: Block) -> Dropdown<T>` | Set `Block` around the open popup list |
| `.style(self, st: Style) -> Dropdown<T>` | Set base style (`Styled`) |
| `.highlight_style(self, s: Style) -> Dropdown<T>` | Set style of the highlighted popup item |
| `.chevron_style(self, s: Style) -> Dropdown<T>` | Set style of the open/closed chevron indicator |
| `.placeholder_style(self, s: Style) -> Dropdown<T>` | Set placeholder style |
| `.search_style(self, s: Style) -> Dropdown<T>` | Set incremental search prompt style |
| `.max_visible(self, n: Int) -> Dropdown<T>` | Set visible popup rows (default `8`, clamped to `>= 1`) |
| `.searchable(self, on: Bool) -> Dropdown<T>` | Toggle case-insensitive substring filtering |
| `DropdownState.new() -> DropdownState` | Create closed, unselected dropdown state |
| `DropdownState.with_selected(idx: Int) -> DropdownState` | Create closed state with item `idx` preselected |
| `state.toggle(&mut self)` / `.close(&mut self)` / `.open_it(&mut self)` | Open or close the popup (closing clears search text) |
| `state.selected_index(&self) -> Maybe<Int>` | Return the selected item's index in `items` |
| `state.handle_key<T>(&mut self, d: &Dropdown<T>, ke: KeyEvent) -> Bool` | Handle Enter/Space/Escape/arrows/PageUp/PageDown/Home/End and search input |

## `TermSplit`

`TermSplit` is re-exported as `Split` from `core.term.widget` and `core.term`.
Rather than implementing `Widget` directly, it computes pane rectangles with
`layout` and draws the divider with `render_divider`. Pane sizing lives on
`SplitState` (`SplitState.ratio` or `SplitState.fixed`).

```verum
public type SplitOrientation is Horizontal | Vertical;

public type SplitSize is
    | Ratio(Float)
    | Fixed(Int);
```

| Method | Effect |
| --- | --- |
| `TermSplit.horizontal() -> TermSplit` | Left/right panes separated by a vertical divider (`min_first: 3`, `min_second: 3`) |
| `TermSplit.vertical() -> TermSplit` | Top/bottom panes separated by a horizontal divider |
| `.divider_style(self, s: Style) -> TermSplit` | Set idle divider style |
| `.dragging_style(self, s: Style) -> TermSplit` | Set divider style while dragging |
| `.show_divider(self, on: Bool) -> TermSplit` | Show or hide the divider |
| `.divider_width(self, w: Int) -> TermSplit` | Set divider thickness in cells (default `1`, clamped to `>= 0`) |
| `.min_first(self, n: Int) -> TermSplit` | Set minimum size of the first pane |
| `.min_second(self, n: Int) -> TermSplit` | Set minimum size of the second pane |
| `.layout(&self, area: Rect, state: &SplitState) -> (Rect, Rect, Rect)` | Compute `(first_pane, divider, second_pane)` rectangles |
| `.render_divider(&self, area: Rect, buf: &mut Buffer, state: &SplitState)` | Draw the divider into the divider rectangle |
| `SplitState.ratio(r: Float) -> SplitState` | Initialize first-pane ratio clamped to `[0.0, 1.0]` |
| `SplitState.fixed(n: Int) -> SplitState` | Initialize fixed first-pane cell count (`>= 0`) |
| `state.resize(&mut self, delta: Int, available: Int, min_first: Int, min_second: Int)` | Adjust divider position by `delta` cells within bounds |
| `state.set_ratio(&mut self, r: Float)` / `.set_fixed(&mut self, n: Int)` | Switch sizing mode and value |
| `state.focus_next(&mut self)` | Toggle `focused_pane` between `0` and `1` |
| `state.handle_resize_key(&mut self, split: &TermSplit, area: Rect, ke: KeyEvent, step: Int) -> Bool` | Handle `Ctrl+Arrow` resizing along the split axis |
| `state.handle_mouse(&mut self, split: &TermSplit, area: Rect, me: MouseEvent) -> Bool` | Track left-button drag on the divider |

## Other widgets

The remaining widgets are documented with examples in the
[widget catalogue](../widgets/overview.md). Each implements `Widget` or
`StatefulWidget`; their constructors and key configuration methods are:

| Widget | Protocol | Constructors & notes |
| --- | --- | --- |
| `TermGauge` (re-exported as `Gauge`) | `Widget` | `TermGauge.new()` — chain `.ratio(Float)` or `.percent(Int)`, `.label(TextSpan)` / `.label_text(Text)`, `.block(Block)`, `.gauge_style(Style)`, `.style(Style)`, `.use_unicode(Bool)` |
| `Tabs` | `Widget` | `Tabs.new(titles: List<Text>)` or `Tabs.from_lines(titles: List<Line>)` — chain `.select(Int)`, `.block(Block)`, `.divider(Text)`, `.padding(left: Int, right: Int)` |
| `Scrollbar` | `StatefulWidget` (`ScrollbarState`) | `Scrollbar.vertical()` or `Scrollbar.horizontal()` (no `Scrollbar.new`); `ScrollbarState.new(content_length: Int, viewport_length: Int)` |
| `Canvas` | `Widget`, `Styled` | `Canvas.new()` — chain `.mode(CanvasMode)` (dispatch mode used by `render`), `.x_bounds(min: Float, max: Float)`, `.y_bounds(min: Float, max: Float)`, `.paint(shape: Heap<dyn Shape>)` (note: `.marker(Marker)` is stored but currently ignored by `render`) |
| `Sparkline` | `Widget` | `Sparkline.new(data: List<Float>)` or `Sparkline.empty()` — chain `.data(List<Float>)`, `.max(Float)`, `.direction(SparkDirection)`, `.bar_set(BarSet)` |
| `BarChart` | `Widget` | `BarChart.new(groups: List<BarGroup>)` or `BarChart.empty()` — `Bar.new(value: Float)`, `BarGroup.new(bars)` / `BarGroup.labeled(label, bars)` |
| `Tree<T>` | `StatefulWidget` (`TreeState`), `Styled` | `Tree.new(items: List<TreeItem<T>>)` — `TreeItem.leaf(text: Line, data: T)` or `TreeItem.node(text: Line, children: List<TreeItem<T>>, data: T)` |
| `Menu` | `StatefulWidget` (`MenuState`), `Styled` | `Menu.new(items: List<MenuItem>)` — `MenuItem.new(label: Text)` or `MenuItem.separator()` |
| `Dialog` | `StatefulWidget` (`DialogState`) | `Dialog.new(body: Text)` — `DialogButton.new(label: Text)` or `DialogButton.styled(label: Text, style: Style, focused_style: Style)` |
| `Spinner` | `StatefulWidget` (`SpinnerState`) | `Spinner.new(frames: SpinnerFrames)` or shorthands `Spinner.dots()`, `.line()`, `.moon()`, `.earth()`, `.arrows()`, `.blocks()` |
| `Notification` | `Widget` | `Notification.info(msg: Text)`, `.warning(msg: Text)`, `.error(msg: Text)`, `.success(msg: Text)` (no `Notification.new`) |
