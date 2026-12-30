---
sidebar_position: 1
locale: "es"
title: "Referencia de API — widgets"
description: "Referencia completa de firmas para cada widget de core.term.widget."
canonicalId: "stdlib/term/reference/api-widgets"
canonicalSha256: "8cef2bd2f2e751ec"
slug: "/es/docs/stdlib/term/reference/api-widgets"
status: partial
status_detail: "18 de 19 widgets integrados pasan bajo el intérprete en core-tests/term/widget/{barchart, block, dialog, dropdown, gauge, input, list, menu, notification, paragraph, scrollbar, sparkline, spinner, split, table, tabs, textarea, tree}; widget/canvas permanece unverified y la paridad nativa AOT se rastrea por separado."
---

# Referencia de API — widgets {#api-reference-widgets}

Las 19 estructuras de widgets y sus tipos de estado residen en
`core.term.widget` y se reexportan tanto desde `core.term.widget.*` como desde
el módulo raíz `core.term.*`. Cuatro tipos usan alias más breves en esas
reexportaciones mientras conservan sus nombres completos en sus submódulos hoja:
`TextSpan` (`Span`), `TableRow` (`Row`), `TermGauge` (`Gauge`) y `TermSplit`
(`Split`). Los tipos de configuración complementarios referenciados a
continuación (`BorderChars`, `ScrollbarOrientation`, `CanvasMode`, `Marker`,
`Shape`, `SparkDirection`, `BarSet`, `Pos`) se exportan desde `core.term.widget`
en lugar de `core.term`. `core.term.app` exporta el marco de aplicación
(`Model`, `Command`, `Subscription`, prompts, accesibilidad) en lugar de
widgets. Esta página es una referencia densa; para explicaciones guiadas,
consulta el [catálogo de widgets](../widgets/overview.md).

## Inicio rápido {#quick-start}

Calcula el rectángulo interior de un `Block` y renderiza un `Paragraph` enmarcado en un `Buffer` fuera de pantalla:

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

`Block` implementa `Widget` y `Styled`. Los métodos constructores consumen
`self` por valor y devuelven `Block`; `inner` toma prestado `&self`.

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

| Método | Efecto |
| --- | --- |
| `Block.new() -> Block` | Crea un bloque con `Borders.NONE`, `BorderType.Rounded`, `Alignment.Left` y `Margin.ZERO` |
| `.title(self, title: Text) -> Block` | Establece el título del borde superior |
| `.title_alignment(self, align: Alignment) -> Block` | Alinea el título (`Left`, `Center`, `Right`) |
| `.borders(self, borders: Borders) -> Block` | Selecciona los lados del borde (`NONE`, `TOP`, `RIGHT`, `BOTTOM`, `LEFT`, `ALL` o `.union(other)`) |
| `.border_type(self, bt: BorderType) -> Block` | Selecciona los glifos de las líneas del borde (`None`, `Plain`, `Rounded`, `Double`, `Thick` o `Custom`) |
| `.border_style(self, style: Style) -> Block` | Establece el estilo aplicado a los glifos del borde y al título |
| `.style(self, style: Style) -> Block` | Establece el estilo de relleno de fondo y contenido (`Styled`) |
| `.padding(self, padding: Margin) -> Block` | Inserta un margen interior alrededor del contenido mediante un `Margin` |
| `.inner(&self, area: Rect) -> Rect` | Calcula el área interior restante después de los bordes y el relleno |

## `Paragraph` {#paragraph}

`Paragraph` implementa `Widget` y `Styled`. `TextSpan` se reexporta como `Span`
desde `core.term.widget` y `core.term`.

```verum
public type Wrap is
    | NoWrap
    | WordWrap
    | CharWrap;
```

| Método | Efecto |
| --- | --- |
| `Paragraph.new() -> Paragraph` | Crea un párrafo vacío (`Wrap.NoWrap`, `Alignment.Left`, desplazamiento `(0, 0)`) |
| `.text(self, text: List<Line>) -> Paragraph` | Establece las líneas mostradas |
| `.wrap(self, wrap: Wrap) -> Paragraph` | Selecciona el modo de ajuste de línea (`NoWrap`, `WordWrap`, `CharWrap`) |
| `.alignment(self, alignment: Alignment) -> Paragraph` | Establece la alineación horizontal de las líneas |
| `.block(self, block: Block) -> Paragraph` | Envuelve el párrafo en un `Block` |
| `.style(self, style: Style) -> Paragraph` | Establece el estilo base (`Styled`) |
| `.scroll(self, scroll: (Int, Int)) -> Paragraph` | Establece `(horizontal_offset, vertical_offset)` en celdas/líneas |

Construye una línea a partir de fragmentos con estilo mediante
`Line.from(spans)`, `Line.raw(text)` o `Line.styled(text, style)`, o encadena
dos valores `TextSpan` con `first.then(second)`. Usa los siguientes métodos
para inspeccionar fragmentos y líneas:

| Método | Resultado |
| --- | --- |
| `TextSpan.raw(content: Text) -> TextSpan` | Construye un fragmento sin estilo |
| `TextSpan.styled(content: Text, style: Style) -> TextSpan` | Construye un fragmento con estilo |
| `span.content(&self) -> &Text` | Referencia compartida al `Text` del fragmento |
| `span.style(&self) -> Style` | Copia del `Style` del fragmento |
| `span.width(&self) -> Int` | Anchura de visualización en columnas de terminal |
| `line.spans(&self) -> &[TextSpan]` | Porción de solo lectura de fragmentos en orden de visualización |
| `line.width(&self) -> Int` | Anchura total de visualización sumando todos los fragmentos |

## `SelectableList` {#selectablelist}

`SelectableList` implementa `Styled` y `StatefulWidget` con
`type State = ListState`. Tanto `new` como `highlight_symbol` reciben valores
en propiedad (`List<Line>` y `Text`).

```verum
public type ListState is {
    public selected: Maybe<Int>,
    public offset: Int,
};
```

| Método | Efecto |
| --- | --- |
| `SelectableList.new(items: List<Line>) -> SelectableList` | Crea una lista a partir de elementos `Line` en propiedad (símbolo predeterminado `">> "`) |
| `.block(self, block: Block) -> SelectableList` | Envuelve la lista en un `Block` |
| `.style(self, style: Style) -> SelectableList` | Establece el estilo base (`Styled`) |
| `.highlight_style(self, style: Style) -> SelectableList` | Establece el estilo para la fila seleccionada |
| `.highlight_symbol(self, symbol: Text) -> SelectableList` | Establece el prefijo dibujado delante de la fila seleccionada |
| `ListState.new() -> ListState` | Crea un estado sin selección con desplazamiento `0` |
| `ListState.with_selected(idx: Int) -> ListState` | Crea un estado con el elemento `idx` seleccionado |
| `state.next(&mut self, total: Int)` | Avanza la selección una posición, volviendo de `total - 1` a `0` |
| `state.previous(&mut self, total: Int)` | Retrocede la selección una posición, volviendo de `0` a `total - 1` |
| `state.unselect(&mut self)` | Limpia `selected` a `Maybe.None` |

## `Table` {#table}

Las anchuras de columna son un argumento del constructor — no existe ningún
método constructor `.widths(...)`. `TableRow` se reexporta como `Row` desde
`core.term.widget` y `core.term`; `TableRow.new` acepta valores `Text` por
celda y `TableCell` representa una celda con estilo individual. `Table`
implementa `StatefulWidget` con `type State = TableState`.

```verum
public type HighlightSpacing is Always | WhenSelected | Never;

public type TableState is {
    selected: Maybe<Int>,
    offset: Int,
};
```

| Método | Efecto |
| --- | --- |
| `Table.new(rows: List<TableRow>, widths: List<LayoutConstraint>) -> Table` | Crea una tabla con una lista de filas y restricciones de columna |
| `.header(self, row: TableRow) -> Table` | Establece una fila de cabecera opcional |
| `.footer(self, row: TableRow) -> Table` | Establece una fila de pie opcional |
| `.block(self, block: Block) -> Table` | Envuelve la tabla en un `Block` |
| `.style(self, style: Style) -> Table` | Establece el estilo base de la tabla |
| `.highlight_style(self, style: Style) -> Table` | Establece el estilo aplicado a la fila seleccionada |
| `.highlight_symbol(self, sym: Text) -> Table` | Establece el prefijo para la fila seleccionada |
| `.highlight_spacing(self, hs: HighlightSpacing) -> Table` | Controla la reserva de la columna de resaltado |
| `.column_spacing(self, spacing: Int) -> Table` | Establece la separación en celdas entre columnas (predeterminado `1`) |
| `TableRow.new(cells: List<Text>) -> TableRow` | Construye una fila sin estilo a partir de cadenas de texto |
| `TableRow.styled(cells: List<Text>, style: Style) -> TableRow` | Construye una fila con estilo uniforme |
| `row.height(self, h: Int) -> TableRow` | Establece la altura de la fila en líneas (predeterminado `1`) |
| `row.style(self, s: Style) -> TableRow` | Establece el estilo de la fila |
| `row.bottom_margin(self, m: Int) -> TableRow` | Establece el espacio inferior debajo de la fila (predeterminado `0`) |
| `TableCell.raw(text: Text) -> TableCell` | Crea una celda sin formato |
| `TableCell.styled(text: Text, style: Style) -> TableCell` | Crea una celda con estilo |
| `TableCell.from_line(line: Line) -> TableCell` | Crea una celda a partir de una `Line` existente |
| `TableState.new() -> TableState` | Crea un estado de tabla sin selección |
| `TableState.with_selected(idx: Int) -> TableState` | Crea un estado de tabla con la fila `idx` seleccionada |
| `state.select(&mut self, index: Maybe<Int>)` | Establece o borra la fila seleccionada |
| `state.next(&mut self, total: Int)` | Baja una fila, acotando en `total - 1` |
| `state.previous(&mut self)` | Sube una fila, acotando en `0` |
| `state.first(&mut self)` | Salta a la fila `0` |
| `state.last(&mut self, total: Int)` | Salta a la fila `(total - 1).max(0)` |

## `TextInput` {#textinput}

`TextInput` implementa `Styled` y `StatefulWidget` con
`type State = TextInputState`. Tanto `TextInputState.new()` como
`TextInputState.with_value(value)` son constructores asociados.

| Método | Efecto |
| --- | --- |
| `TextInput.new() -> TextInput` | Crea una entrada de texto de una sola línea |
| `.block(self, block: Block) -> TextInput` | Envuelve la entrada en un `Block` |
| `.style(self, style: Style) -> TextInput` | Establece el estilo base (`Styled`) |
| `.placeholder(self, text: Text) -> TextInput` | Establece el texto mostrado cuando el valor está vacío |
| `.placeholder_style(self, style: Style) -> TextInput` | Establece el estilo del marcador de posición |
| `.cursor_style(self, style: Style) -> TextInput` | Establece el estilo de la celda del cursor |
| `.selection_style(self, style: Style) -> TextInput` | Establece el estilo de resaltado de la selección |
| `.mask(self, ch: Char) -> TextInput` | Enmascara cada grafema con `ch` (por ejemplo, para contraseñas) |
| `TextInputState.new() -> TextInputState` | Crea un estado de editor vacío (límite predeterminado de deshacer `64`) |
| `TextInputState.with_value(value: Text) -> TextInputState` | Crea un estado inicializado con `value` y el cursor al final |
| `state.history_cap(self, cap: Int) -> TextInputState` | Establece el máximo de instantáneas de deshacer retenidas (acotado a `>= 1`) |
| `state.has_selection(&self) -> Bool` | Devuelve `true` cuando el ancla difiere del cursor |
| `state.selection_range(&self) -> (Int, Int)` | Devuelve los desplazamientos en bytes ordenados `(start, end)` |
| `state.selected_text(&self) -> Text` | Devuelve la subcadena seleccionada (vacía si no hay selección) |
| `state.select_all(&mut self)` / `.clear_selection(&mut self)` | Selecciona todo el texto o colapsa la selección sobre el cursor |
| `state.undo(&mut self) -> Bool` / `.redo(&mut self) -> Bool` | Retrocede o avanza en el historial de edición |
| `state.insert_char(&mut self, ch: Char)` / `.insert_text(&mut self, text: &Text)` | Inserta en la posición del cursor (reemplazando cualquier selección activa) |
| `state.delete_backward(&mut self)` / `.delete_forward(&mut self)` | Borra un grafema antes o después del cursor (o la selección) |
| `state.delete_word_backward(&mut self)` / `.delete_word_forward(&mut self)` | Borra la palabra anterior o posterior al cursor |
| `state.kill_to_end(&mut self) -> Text` / `.kill_to_start(&mut self) -> Text` | Corta desde el cursor hasta el final o el inicio de la línea |
| `state.delete_selection(&mut self) -> Text` / `.clear(&mut self)` | Elimina la selección o vacía todo el búfer |
| `state.move_left` / `move_right` / `move_word_left` / `move_word_right` / `move_home` / `move_end(&mut self, extend_selection: Bool)` | Mueve el cursor; amplía la selección cuando `extend_selection` es `true` |
| `state.copy(&self) -> Text` / `.cut(&mut self) -> Text` / `.paste(&mut self, text: &Text)` | Utilidades de portapapeles a nivel de widget |
| `state.handle_key(&mut self, ke: KeyEvent) -> Bool` | Despacha atajos estándar de Emacs/readline; devuelve `true` si se manejó |

Atajos de teclado predeterminados (mediante `handle_key`):

| Tecla | Acción |
|---|---|
| Ctrl+A / Home | Inicio de línea |
| Ctrl+E / End | Final de línea |
| Ctrl+B / ← | Un grafema a la izquierda |
| Ctrl+F / → | Un grafema a la derecha |
| Alt+B / Ctrl+← | Palabra a la izquierda |
| Alt+F / Ctrl+→ | Palabra a la derecha |
| Ctrl+K | Cortar hasta el final |
| Ctrl+U | Cortar hasta el inicio |
| Ctrl+W / Ctrl+Backspace | Borrar palabra hacia atrás |
| Alt+D / Ctrl+Delete | Borrar palabra hacia delante |
| Ctrl+H / Backspace | Borrar hacia atrás |
| Ctrl+D / Delete | Borrar hacia delante |
| Ctrl+Z | Deshacer |
| Ctrl+Y | Rehacer |
| Shift+flecha | Ampliar selección |

## `TextArea` {#textarea}

`TextArea` implementa `Styled` y `StatefulWidget` con
`type State = TextAreaState`. `TextAreaState.new()` y
`TextAreaState.from_text(text)` son constructores asociados.

```verum
public type WrapMode is NoWrap | CharWrap | WordWrap;

public type Pos is {
    public line: Int,
    public col: Int,
};
// Métodos: Pos.new(line: Int, col: Int) -> Pos, eq(&self, other: &Pos) -> Bool, lt(&self, other: &Pos) -> Bool
```

| Método | Efecto |
| --- | --- |
| `TextArea.new() -> TextArea` | Crea un editor multilínea (`WrapMode.NoWrap`, `tab_width: 4`) |
| `.block(self, b: Block) -> TextArea` | Envuelve el editor en un `Block` |
| `.style(self, st: Style) -> TextArea` | Establece el estilo base (`Styled`) |
| `.cursor_style(self, s: Style) -> TextArea` | Establece el estilo de la celda del cursor |
| `.selection_style(self, s: Style) -> TextArea` | Establece el estilo de resaltado de la selección |
| `.line_numbers(self, on: Bool) -> TextArea` | Activa o desactiva el margen de números de línea |
| `.line_number_style(self, s: Style) -> TextArea` | Establece el estilo del margen de números de línea |
| `.wrap(self, w: WrapMode) -> TextArea` | Establece el modo de ajuste visual |
| `.tab_width(self, n: Int) -> TextArea` | Establece los espacios renderizados por tabulación (acotado a `>= 1`) |
| `TextAreaState.new() -> TextAreaState` | Crea un estado vacío de una sola línea |
| `TextAreaState.from_text(text: &Text) -> TextAreaState` | Divide `text` por `'\n'` y coloca el cursor al final |
| `state.to_text(&self) -> Text` | Une las líneas con `"\n"` |
| `state.has_selection(&self) -> Bool` / `.selection_range(&self) -> (Pos, Pos)` | Consulta el estado de la selección y las posiciones ordenadas `(start, end)` |
| `state.select_all(&mut self)` / `.clear_selection(&mut self)` | Selecciona todo el documento o colapsa la selección |
| `state.undo(&mut self) -> Bool` / `.redo(&mut self) -> Bool` | Avanza o retrocede en el historial de edición (acotado a `64` instantáneas) |
| `state.insert_char(&mut self, ch: Char)` / `.insert_text(&mut self, text: &Text)` / `.insert_newline(&mut self)` | Inserta texto o divide líneas en la posición del cursor |
| `state.delete_backward(&mut self)` / `.delete_forward(&mut self)` | Borra un grafema, une líneas o elimina la selección |
| `state.move_left` / `move_right` / `move_up` / `move_down` / `move_line_start` / `move_line_end` / `move_document_start` / `move_document_end(&mut self, ext: Bool)` | Mueve el cursor con ampliación opcional de la selección |
| `state.copy(&self) -> Text` / `.cut(&mut self) -> Text` / `.paste(&mut self, text: &Text)` | Utilidades de portapapeles en una o varias líneas |
| `state.handle_key(&mut self, ke: KeyEvent) -> Bool` | Gestiona navegación, edición, Enter, Tab, Ctrl+A/E/Z/Y y Ctrl+Home/End |

## `Dropdown<T>` {#dropdown}

`Dropdown<T>` implementa `Styled` y `StatefulWidget` con
`type State = DropdownState`. `DropdownState.new()` y
`DropdownState.with_selected(idx)` son constructores asociados.

| Método | Efecto |
| --- | --- |
| `Dropdown.new(items: List<T>, label_fn: fn(&T) -> Text) -> Dropdown<T>` | Crea un widget selector con una lista de elementos y un formateador de etiquetas |
| `.placeholder(self, t: Text) -> Dropdown<T>` | Establece el texto mostrado cuando no hay ningún elemento seleccionado (predeterminado `"(select)"`) |
| `.closed_block(self, b: Block) -> Dropdown<T>` | Establece un `Block` opcional alrededor de la cabecera cerrada |
| `.open_block(self, b: Block) -> Dropdown<T>` | Establece un `Block` alrededor de la lista desplegable abierta |
| `.style(self, st: Style) -> Dropdown<T>` | Establece el estilo base (`Styled`) |
| `.highlight_style(self, s: Style) -> Dropdown<T>` | Establece el estilo del elemento resaltado en el desplegable |
| `.chevron_style(self, s: Style) -> Dropdown<T>` | Establece el estilo del indicador de despliegue abierto/cerrado |
| `.placeholder_style(self, s: Style) -> Dropdown<T>` | Establece el estilo del marcador de posición |
| `.search_style(self, s: Style) -> Dropdown<T>` | Establece el estilo del indicador de búsqueda incremental |
| `.max_visible(self, n: Int) -> Dropdown<T>` | Establece el número de filas visibles del desplegable (predeterminado `8`, acotado a `>= 1`) |
| `.searchable(self, on: Bool) -> Dropdown<T>` | Activa o desactiva el filtrado por subcadena sin distinción de mayúsculas |
| `DropdownState.new() -> DropdownState` | Crea un estado desplegable cerrado y sin selección |
| `DropdownState.with_selected(idx: Int) -> DropdownState` | Crea un estado cerrado con el elemento `idx` preseleccionado |
| `state.toggle(&mut self)` / `.close(&mut self)` / `.open_it(&mut self)` | Abre o cierra el desplegable (cerrarlo borra el texto de búsqueda) |
| `state.selected_index(&self) -> Maybe<Int>` | Devuelve el índice del elemento seleccionado dentro de `items` |
| `state.handle_key<T>(&mut self, d: &Dropdown<T>, ke: KeyEvent) -> Bool` | Gestiona Enter/Space/Escape/flechas/PageUp/PageDown/Home/End y entrada de búsqueda |

## `TermSplit` {#termsplit}

`TermSplit` se reexporta como `Split` desde `core.term.widget` y `core.term`.
En lugar de implementar `Widget` directamente, calcula los rectángulos de los
paneles con `layout` y dibuja el divisor con `render_divider`. El tamaño de los
paneles reside en `SplitState` (`SplitState.ratio` o `SplitState.fixed`).

```verum
public type SplitOrientation is Horizontal | Vertical;

public type SplitSize is
    | Ratio(Float)
    | Fixed(Int);
```

| Método | Efecto |
| --- | --- |
| `TermSplit.horizontal() -> TermSplit` | Paneles izquierdo/derecho separados por un divisor vertical (`min_first: 3`, `min_second: 3`) |
| `TermSplit.vertical() -> TermSplit` | Paneles superior/inferior separados por un divisor horizontal |
| `.divider_style(self, s: Style) -> TermSplit` | Establece el estilo del divisor en reposo |
| `.dragging_style(self, s: Style) -> TermSplit` | Establece el estilo del divisor durante el arrastre |
| `.show_divider(self, on: Bool) -> TermSplit` | Muestra u oculta el divisor |
| `.divider_width(self, w: Int) -> TermSplit` | Establece el grosor del divisor en celdas (predeterminado `1`, acotado a `>= 0`) |
| `.min_first(self, n: Int) -> TermSplit` | Establece el tamaño mínimo del primer panel |
| `.min_second(self, n: Int) -> TermSplit` | Establece el tamaño mínimo del segundo panel |
| `.layout(&self, area: Rect, state: &SplitState) -> (Rect, Rect, Rect)` | Calcula los rectángulos `(first_pane, divider, second_pane)` |
| `.render_divider(&self, area: Rect, buf: &mut Buffer, state: &SplitState)` | Dibuja el divisor dentro de su rectángulo |
| `SplitState.ratio(r: Float) -> SplitState` | Inicializa la proporción del primer panel acotada a `[0.0, 1.0]` |
| `SplitState.fixed(n: Int) -> SplitState` | Inicializa el número fijo de celdas del primer panel (`>= 0`) |
| `state.resize(&mut self, delta: Int, available: Int, min_first: Int, min_second: Int)` | Ajusta la posición del divisor en `delta` celdas dentro de los límites |
| `state.set_ratio(&mut self, r: Float)` / `.set_fixed(&mut self, n: Int)` | Cambia el modo de dimensionado y su valor |
| `state.focus_next(&mut self)` | Alterna `focused_pane` entre `0` y `1` |
| `state.handle_resize_key(&mut self, split: &TermSplit, area: Rect, ke: KeyEvent, step: Int) -> Bool` | Gestiona el redimensionado con `Ctrl+Flecha` a lo largo del eje de división |
| `state.handle_mouse(&mut self, split: &TermSplit, area: Rect, me: MouseEvent) -> Bool` | Rastrea el arrastre del botón izquierdo sobre el divisor |

## Otros widgets {#other-widgets}

Los widgets restantes están documentados con ejemplos en el
[catálogo de widgets](../widgets/overview.md). Cada uno implementa `Widget` o
`StatefulWidget`; sus constructores y métodos clave de configuración son:

| Widget | Protocolo | Constructores y notas |
| --- | --- | --- |
| `TermGauge` (reexportado como `Gauge`) | `Widget` | `TermGauge.new()` — encadena `.ratio(Float)` o `.percent(Int)`, `.label(TextSpan)` / `.label_text(Text)`, `.block(Block)`, `.gauge_style(Style)`, `.style(Style)`, `.use_unicode(Bool)` |
| `Tabs` | `Widget` | `Tabs.new(titles: List<Text>)` o `Tabs.from_lines(titles: List<Line>)` — encadena `.select(Int)`, `.block(Block)`, `.divider(Text)`, `.padding(left: Int, right: Int)` |
| `Scrollbar` | `StatefulWidget` (`ScrollbarState`) | `Scrollbar.vertical()` o `Scrollbar.horizontal()` (sin `Scrollbar.new`); `ScrollbarState.new(content_length: Int, viewport_length: Int)` |
| `Canvas` | `Widget`, `Styled` | `Canvas.new()` — encadena `.mode(CanvasMode)` (modo de despacho usado por `render`), `.x_bounds(min: Float, max: Float)`, `.y_bounds(min: Float, max: Float)`, `.paint(shape: Heap<dyn Shape>)` (nota: `.marker(Marker)` se almacena, pero actualmente `render` lo ignora) |
| `Sparkline` | `Widget` | `Sparkline.new(data: List<Float>)` o `Sparkline.empty()` — encadena `.data(List<Float>)`, `.max(Float)`, `.direction(SparkDirection)`, `.bar_set(BarSet)` |
| `BarChart` | `Widget` | `BarChart.new(groups: List<BarGroup>)` o `BarChart.empty()` — `Bar.new(value: Float)`, `BarGroup.new(bars)` / `BarGroup.labeled(label, bars)` |
| `Tree<T>` | `StatefulWidget` (`TreeState`), `Styled` | `Tree.new(items: List<TreeItem<T>>)` — `TreeItem.leaf(text: Line, data: T)` o `TreeItem.node(text: Line, children: List<TreeItem<T>>, data: T)` |
| `Menu` | `StatefulWidget` (`MenuState`), `Styled` | `Menu.new(items: List<MenuItem>)` — `MenuItem.new(label: Text)` o `MenuItem.separator()` |
| `Dialog` | `StatefulWidget` (`DialogState`) | `Dialog.new(body: Text)` — `DialogButton.new(label: Text)` o `DialogButton.styled(label: Text, style: Style, focused_style: Style)` |
| `Spinner` | `StatefulWidget` (`SpinnerState`) | `Spinner.new(frames: SpinnerFrames)` o los atajos `Spinner.dots()`, `.line()`, `.moon()`, `.earth()`, `.arrows()`, `.blocks()` |
| `Notification` | `Widget` | `Notification.info(msg: Text)`, `.warning(msg: Text)`, `.error(msg: Text)`, `.success(msg: Text)` (sin `Notification.new`) |
