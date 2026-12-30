---
sidebar_position: 1
title: Catálogo de widgets
description: "Todos los widgets integrados de un vistazo, con un ejemplo mínimo para cada uno."
locale: "es"
canonicalId: "stdlib/term/widgets/overview"
canonicalSha256: "24daee6c05b0ee70"
slug: "/es/docs/stdlib/term/widgets/overview"
status: partial
status_detail: "Catálogo de los 19 widgets integrados en core.term.widget; 18 de 19 suites de widgets pasan bajo el intérprete en core-tests/term/widget/*, mientras que widget/canvas permanece unverified y la paridad nativa AOT se rastrea por separado."
---

# Catálogo de widgets {#widget-catalogue}

`core.term.widget` incluye diecinueve widgets componibles. Dieciocho implementan `Widget` (sin estado) o `StatefulWidget` (con un tipo `State` asociado); `TermSplit` calcula rectángulos de paneles mediante `layout` y dibuja su divisor mediante `render_divider`. Cuatro tipos disponen además de alias cortos reexportados en `core.term.widget` y `core.term`: `TextSpan` (`Span`), `TableRow` (`Row`), `TermGauge` (`Gauge`) y `TermSplit` (`Split`).

## Inicio rápido {#quick-start}

Combina un marco `Block` redondeado con un `Paragraph` con estilo y renderízalos en un `Buffer` sin terminal:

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

## Contenedores y marcos {#containers-framing}

### `Block` {#block}
Borde + título + relleno, el widget de enmarcado universal.

```verum
Block.new()
    .title(" Logs ")
    .borders(Borders.ALL)
    .border_type(BorderType.Rounded)
    .style(Style.new().fg(Color.Cyan))
```

Para un borde personalizado, pasa `BorderType.Custom { chars }` a `border_type`. Construye `chars` como un registro `BorderChars` con un glifo para cada lado (`top`, `bottom`, `left`, `right`) y cada esquina (`top_left`, `top_right`, `bottom_left`, `bottom_right`).

### `Split` {#split}
Dos paneles con un divisor interactivo (horizontal o vertical). El tamaño de los paneles vive en `SplitState` (`SplitState.ratio` o `SplitState.fixed`).

```verum
let state = SplitState.ratio(0.3);
let (left, div, right) = TermSplit.horizontal().layout(area, &state);
TermSplit.horizontal().render_divider(div, buf, &state);
```

## Texto {#text}

### `Paragraph` {#paragraph}
Texto multilínea con estilo y ajuste `NoWrap`, `CharWrap` o `WordWrap`.

```verum
Paragraph.new()
    .text([Line.raw("First line"), Line.styled("Second", Style.new().bold())])
    .wrap(Wrap.WordWrap)          // NoWrap | WordWrap | CharWrap
    .alignment(Alignment.Center)
```

## Listas y tablas {#lists-tables}

Dentro de `Model.view(&self, frame: &mut Frame)`, renderice los widgets con estado mediante `frame.render_stateful_widget(widget, area, &mut state)` (o renderice directamente en un `&mut Buffer` independiente en pruebas unitarias y canalizaciones personalizadas, o tome prestado `frame.buffer_mut()` para auxiliares como `TermSplit.render_divider`).

### `SelectableList` {#selectablelist}
Lista desplazable con selección única. `new` y `highlight_symbol` reciben valores con propiedad (`List<Line>` y `Text`).

```verum
SelectableList.new(items)
    .block(Block.new().title("Files"))
    .highlight_style(Style.new().reversed())
    .highlight_symbol("> ")
    .render(area, &mut buf, &mut state);
```

### `Table` {#table}
Filas estructuradas con anchos `LayoutConstraint` por columna. Los anchos son un argumento del constructor — no existe ningún método `.widths(…)` — y el tipo de fila es `TableRow` (reexportado como `Row`).

```verum
Table.new(rows, [LayoutConstraint.Percentage(40),
                 LayoutConstraint.Percentage(60)])
    .header(TableRow.new(["Name", "Value"]))
    .highlight_spacing(HighlightSpacing.WhenSelected)
    .render(area, &mut buf, &mut state);
```

### `Tree<T>` {#tree}
Elementos anidados con expansión/colapso, conectores y selección por ruta.

```verum
Tree.new(items)
    .highlight_style(Style.new().bg(Color.Blue).fg(Color.White))
    .highlight_symbol("> ")
    .render(area, &mut buf, &mut state);
```

## Entrada {#input}

### `TextInput` {#textinput}
Editor de una línea con selección, deshacer/rehacer, portapapeles, cursor por grafemas y atajos de Emacs.

```verum
TextInput.new()
    .block(Block.new().title("Search"))
    .placeholder("type here…")
    .render(area, &mut buf, &mut state);
```

### `TextArea` {#textarea}
Editor multilínea con almacenamiento por arreglo de líneas, números de línea y expansión de tabulaciones.

```verum
TextArea.new()
    .line_numbers(true)
    .wrap(WrapMode.NoWrap)
    .render(area, &mut buf, &mut state);
```

### `Dropdown<T>` {#dropdown}
Widget desplegable con búsqueda incremental opcional.

```verum
Dropdown.new(items, |x| x.name.clone())
    .searchable(true)
    .max_visible(8)
    .render(area, &mut buf, &mut state);
```

### `Menu` {#menu}
Menú vertical con submenús, atajos, elementos deshabilitados y separadores.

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

### `Dialog` {#dialog}
Ventana modal con botones.

```verum
Dialog.new("Save changes?")
    .buttons([DialogButton.new("Save"), DialogButton.new("Discard"), DialogButton.new("Cancel")])
```

## Progreso y retroalimentación {#progress-feedback}

### `Gauge` {#gauge}
Barra de progreso suave (8 niveles subcelda ▏▎▍▌▋▊▉█). `TermGauge` se reexporta como `Gauge` y acepta tanto `.percent(Int)` como `.ratio(Float)`.

```verum
TermGauge.new().percent(state.progress).style(Style.new().fg(Color.Green))
```

### `Spinner` {#spinner}
Animación por fotogramas (`dots`, `line`, `moon`, `earth`, `arrows`, `blocks`, además de `SpinnerFrames.dots_pulse()` mediante `Spinner.new`).

```verum
Spinner.dots().label_text("Loading…").render(area, &mut buf, &mut state);
```

### `Notification` {#notification}
Notificación flotante con severidad `NotificationLevel` (`Info`, `Warning`, `Error`, `Success`).

```verum
Notification.success("Saved!").title("IO").width(40).render(area, buf);
```

### `Scrollbar` {#scrollbar}
Indicador fino de desplazamiento (vertical u horizontal).

```verum
// Orientation picks the constructor; there is no `Scrollbar.new`, and
// `ScrollbarOrientation` has two variants — Vertical and Horizontal.
Scrollbar.vertical()
    .render(area, &mut buf, &mut state);
```

## Gráficos {#charts}

### `Sparkline` {#sparkline}
Gráfico de barras compacto mediante bloques Unicode de 8 niveles.

```verum
Sparkline.new(data).bar_style(Style.new().fg(Color.Yellow))
```

### `BarChart` {#barchart}
Barras agrupadas con etiquetas y valores por barra, en orientación vertical u horizontal.

```verum
BarChart.new(groups).bar_width(4).group_gap(2).direction(Direction.Vertical)
```

### `Canvas` {#canvas}
Una celda Braille contiene 2×4 puntos, una celda de medio bloque 1×2 píxeles y una celda de bloque un píxel. Ambos extremos de cada rango de coordenadas del mundo son visibles. El mínimo de x se asigna al píxel más a la izquierda y el mínimo de y al píxel inferior. Las líneas incluyen ambos extremos.

```verum
let node = Heap.new(LineShape.new(-2.0, 10.0, 2.0, 20.0, Color.Green));
Canvas.new().mode(CanvasMode.Block).x_bounds(-2.0, 2.0).y_bounds(10.0, 20.0)
    .paint(node as Heap<dyn Shape>)
```

En el intérprete VBC, liberar un lienzo que posee una figura puede informar `typed destruction lacks a concrete owned declaration` al descartarse la figura.

## Navegación {#navigation}

### `Tabs` {#tabs}
Barra de pestañas de una sola fila con divisores.

```verum
Tabs.new(["Overview", "Metrics", "Logs"]).select(1).divider(" | ")
```

---

Para consultar todas las firmas de constructores, constructores encadenados y métodos de estado de cada widget, consulta la [referencia de API — widgets](../reference/api-widgets).
