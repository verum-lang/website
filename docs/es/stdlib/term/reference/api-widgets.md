---
sidebar_position: 1
title: Referencia de API — widgets
description: Referencia completa de firmas para cada widget en `core.term.widget`.
locale: "es"
canonicalId: "stdlib/term/reference/api-widgets"
canonicalSha256: "d299080d9b75e992"
slug: "/es/docs/stdlib/term/reference/api-widgets"
---

# Referencia de API — widgets {#api-reference-widgets}

Todos los widgets residen en `core.term.widget`. La mayoría se reexportan desde
`core.term.widget.*` y también desde `core.term.app.*`. Esta página es una
referencia densa; para explicaciones guiadas consulte el [catálogo de
widgets](../widgets/overview.md).

## Protocolos {#protocols}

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

## `Block` {#block}

```verum
Block.new() -> Block
    .title(text: Text) -> Self
    .title_alignment(a: Alignment) -> Self
    .borders(b: Borders) -> Self
    .border_type(t: BorderType) -> Self
    .border_style(s: Style) -> Self
    .style(s: Style) -> Self
    .padding(top: Int, right: Int, bottom: Int, left: Int) -> Self
    .inner(area: Rect) -> Rect
```

## `Paragraph` {#paragraph}

```verum
Paragraph.new() -> Paragraph
    .text(lines: List<Line>) -> Self
    .wrap(w: Wrap) -> Self           // NoWrap | WordWrap | CharWrap
    .alignment(a: Alignment) -> Self
    .block(b: Block) -> Self
    .scroll(offset: (Int, Int)) -> Self   // (x, y), no un único Int
```

Construya una línea a partir de fragmentos con estilo usando `Line.from(spans)`
o encadene dos fragmentos con `first.then(second)`. Utilice los siguientes
métodos para inspeccionar la línea.

| Método | Resultado |
|--------|-----------|
| `line.spans()` | Un fragmento de solo lectura `&[TextSpan]` en orden de visualización. |
| `span.content()` | Una referencia compartida al `Text` del fragmento. |
| `span.style()` | Un valor `Style` que puede consultarse o usarse como punto de partida para otro estilo. |

## `SelectableList` {#selectablelist}

```verum
SelectableList.new(items: &List<Text>) -> Self
    .block(b: Block) -> Self
    .highlight_style(s: Style) -> Self
    .highlight_symbol(sym: &Text) -> Self
    .render(area, f.buffer, &mut ListState)

// De core/term/widget/list.vr. `selected` es un CAMPO, no un método,
// y los desplazadores son `next` / `previous`, cada uno recibiendo el total
// de elementos porque el estado no almacena la lista.
type ListState is { selected: Maybe<Int>, offset: Int };

ListState.new() -> ListState
ListState.with_selected(idx: Int) -> ListState
    fn next(&mut self, total: Int)
    fn previous(&mut self, total: Int)
    fn unselect(&mut self)
```

## `Table` {#table}

Los anchos de columna son un argumento del CONSTRUCTOR —no existe ningún
método constructor `.widths(…)`— y el tipo de fila es `TableRow`, cuyo `new`
recibe los TEXTOS de celda. `TableCell` es el tipo de celda con estilo.

```verum
Table.new(rows: List<TableRow>, widths: List<LayoutConstraint>) -> Self
    .header(row: TableRow) -> Self
    .footer(row: TableRow) -> Self
    .block(b: Block) -> Self
    .style(s: Style) -> Self
    .highlight_style(s: Style) -> Self
    .highlight_symbol(sym: Text) -> Self
    .highlight_spacing(sp: HighlightSpacing) -> Self
    .column_spacing(n: Int) -> Self

TableRow.new(cells: List<Text>) -> TableRow
    .styled(cells: List<Text>, style: Style) -> TableRow   // constructor
    .height(h: Int) -> Self
    .style(s: Style) -> Self
    .bottom_margin(m: Int) -> Self

TableCell.raw(text: Text) / .styled(text: Text, style: Style)
         / .from_line(line: Line)
```

## `TextInput` {#textinput}

```verum
TextInput.new() -> TextInput
    .block(b: Block) -> Self
    .placeholder(t: Text) -> Self
    .placeholder_style(s: Style) -> Self
    .cursor_style(s: Style) -> Self
    .selection_style(s: Style) -> Self
    .mask(ch: Char) -> Self           // para contraseñas

TextInputState.new() -> TextInputState
    .with_value(t: Text) -> Self
    .history_cap(n: Int) -> Self

    // selección
    fn has_selection(&self) -> Bool
    fn selection_range(&self) -> (Int, Int)
    fn selected_text(&self) -> Text
    fn select_all(&mut self)
    fn clear_selection(&mut self)

    // historial
    fn undo(&mut self) -> Bool
    fn redo(&mut self) -> Bool

    // mutación
    fn insert_char(&mut self, ch: Char)
    fn insert_text(&mut self, t: &Text)
    fn delete_backward(&mut self)
    fn delete_forward(&mut self)
    fn delete_word_backward(&mut self)
    fn delete_word_forward(&mut self)
    fn kill_to_end(&mut self) -> Text
    fn kill_to_start(&mut self) -> Text
    fn delete_selection(&mut self) -> Text
    fn clear(&mut self)

    // movimiento (extend_selection: bool)
    fn move_left(&mut self, extend: Bool)
    fn move_right(&mut self, extend: Bool)
    fn move_word_left(&mut self, extend: Bool)
    fn move_word_right(&mut self, extend: Bool)
    fn move_home(&mut self, extend: Bool)
    fn move_end(&mut self, extend: Bool)

    // portapapeles
    fn copy(&self) -> Text
    fn cut(&mut self) -> Text
    fn paste(&mut self, t: &Text)

    // despachador predeterminado con atajos de teclado estilo Emacs
    fn handle_key(&mut self, ke: KeyEvent) -> Bool
```

Atajos de teclado predeterminados (mediante `handle_key`):

| Tecla | Acción |
|---|---|
| Ctrl+A / Inicio | Inicio de línea |
| Ctrl+E / Fin | Fin de línea |
| Ctrl+B / ← | Grafema a la izquierda |
| Ctrl+F / → | Grafema a la derecha |
| Alt+B / Ctrl+← | Palabra a la izquierda |
| Alt+F / Ctrl+→ | Palabra a la derecha |
| Ctrl+K | Cortar hasta el final |
| Ctrl+U | Cortar hasta el inicio |
| Ctrl+W / Ctrl+Retroceso | Eliminar palabra hacia atrás |
| Alt+D / Ctrl+Supr | Eliminar palabra hacia adelante |
| Ctrl+H / Retroceso | Eliminar hacia atrás |
| Ctrl+D / Supr | Eliminar hacia adelante |
| Ctrl+Z | Deshacer |
| Ctrl+Y | Rehacer |
| Shift+flecha | Ampliar selección |

## `TextArea` {#textarea}

```verum
TextArea.new() -> TextArea
    .block(b: Block) -> Self
    .cursor_style(s: Style) -> Self
    .selection_style(s: Style) -> Self
    .line_numbers(on: Bool) -> Self
    .line_number_style(s: Style) -> Self
    .wrap(w: WrapMode) -> Self        // NoWrap | CharWrap | WordWrap
    .tab_width(n: Int) -> Self

TextAreaState.new() -> TextAreaState
    .from_text(t: &Text) -> Self
    fn to_text(&self) -> Text
    fn has_selection(&self) -> Bool
    fn selection_range(&self) -> (Pos, Pos)
    fn undo(&mut self) -> Bool
    fn redo(&mut self) -> Bool
    fn insert_char(&mut self, ch: Char)
    fn insert_text(&mut self, t: &Text)
    fn insert_newline(&mut self)
    fn delete_backward(&mut self)
    fn delete_forward(&mut self)
    fn move_left / right / up / down / line_start / line_end / document_start / document_end
    fn copy(&self) -> Text
    fn cut(&mut self) -> Text
    fn paste(&mut self, t: &Text)
    fn handle_key(&mut self, ke: KeyEvent) -> Bool
```

## `Dropdown<T>` {#dropdown}

```verum
Dropdown.new(items: List<T>, label_fn: fn(&T) -> Text) -> Dropdown<T>
    .placeholder(t: Text) -> Self
    .closed_block(b: Block) -> Self
    .open_block(b: Block) -> Self
    .highlight_style(s: Style) -> Self
    .chevron_style(s: Style) -> Self
    .placeholder_style(s: Style) -> Self
    .search_style(s: Style) -> Self
    .max_visible(n: Int) -> Self
    .searchable(on: Bool) -> Self

DropdownState.new() -> DropdownState
    .with_selected(idx: Int) -> Self
    fn toggle(&mut self)
    fn close(&mut self)
    fn open_it(&mut self)
    fn selected_index(&self) -> Maybe<Int>
    fn handle_key<T>(&mut self, d: &Dropdown<T>, ke: KeyEvent) -> Bool
```

## `TermSplit` {#termsplit}

```verum
TermSplit.horizontal() -> TermSplit
TermSplit.vertical()   -> TermSplit
    .divider_style(s: Style) -> Self
    .dragging_style(s: Style) -> Self
    .show_divider(on: Bool) -> Self
    .divider_width(n: Int) -> Self
    .min_first(n: Int) -> Self
    .min_second(n: Int) -> Self

    fn layout(&self, area: Rect, state: &SplitState) -> (Rect, Rect, Rect)
    fn render_divider(&self, area: Rect, buf: &mut Buffer, state: &SplitState)

SplitState.ratio(r: Float) -> SplitState
SplitState.fixed(n: Int)   -> SplitState
    fn resize(&mut self, delta, available, min_first, min_second)
    fn set_ratio(&mut self, r: Float)
    fn set_fixed(&mut self, n: Int)
    fn focus_next(&mut self)
    fn handle_resize_key(&mut self, split: &TermSplit, area: Rect, ke: KeyEvent, step: Int) -> Bool
    fn handle_mouse(&mut self, split: &TermSplit, area: Rect, me: MouseEvent) -> Bool
```

## Otros widgets {#other-widgets}

Los siguientes están documentados en línea en el [catálogo de
widgets](../widgets/overview.md). Implementan `Widget` o `StatefulWidget`; sus
constructores varían según el widget:

```verum
TermGauge.new()                       // luego .ratio(f) o .percent(n)
Tabs.new(titles: List<Text>)
Scrollbar.vertical() / .horizontal()  // la orientación elige el constructor;
                                      // no existe Scrollbar.new
Canvas.new()                          // .x_bounds(min, max) recibe DOS
                                      // Floats; .paint recibe un Shape
Sparkline.new(data: List<Float>) / .empty()
BarChart.new(groups: List<BarGroup>) / .empty()
Tree.new(items: List<TreeItem<T>>)
Menu.new(items: List<MenuItem>)
Dialog.new(body: Text)                // el cuerpo es un argumento del constructor
DialogButton.new(label) / .styled(label, style, focused_style)
Spinner.new(frames: SpinnerFrames)    // o las abreviaturas
Spinner.dots() / .line() / .moon() / .earth() / .arrows() / .blocks()
Notification.info(msg) / .warning(msg) / .error(msg) / .success(msg)
                                      // construido desde el NIVEL; no existe
                                      // Notification.new
```
