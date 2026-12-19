---
sidebar_position: 1
title: Catálogo de widgets
description: Cada widget integrado de un vistazo, con un ejemplo mínimo para cada uno.
locale: "es"
canonicalId: "stdlib/term/widgets/overview"
canonicalSha256: "69944f94c036de82"
slug: "/es/docs/stdlib/term/widgets/overview"
---

# Catálogo de widgets {#widget-catalogue}

`core.term.widget` incluye veinte widgets componibles. Cada uno implementa
`Widget` (sin estado) o `StatefulWidget` (con un tipo `State` asociado). Cada
widget acepta un `Style` y un contenedor `Block` opcional.

## Contenedores y encuadre {#containers-framing}

### `Block` {#block}
Borde + título + relleno interior, el widget de encuadre universal.

```verum
Block.new()
    .title(" Logs ")
    .borders(Borders.ALL)
    .border_type(BorderType.Rounded)
    .style(Style.new().fg(Color.Cyan))
```

Para un borde personalizado, pase `BorderType.Custom { chars }` a
`border_type`. Construya `chars` como un registro `BorderChars` con un glifo
para cada lado (`top`, `bottom`, `left`, `right`) y cada esquina (`top_left`,
`top_right`, `bottom_left`, `bottom_right`).

### `Split` {#split}
Dos paneles con un divisor interactivo (horizontal o vertical).

```verum
let (left, div, right) = TermSplit.horizontal().ratio(0.3).layout(area, &state);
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

### `SelectableList` {#selectablelist}
Lista desplazable de selección única.

```verum
SelectableList.new(&items)
    .block(Block.new().title("Files"))
    .highlight_style(Style.new().reversed())
    .highlight_symbol(&"> ")
    .render(area, f.buffer, &mut state);
```

### `Table` {#table}
Filas estructuradas con anchos `LayoutConstraint` por columna. Los anchos son
un argumento del CONSTRUCTOR —no existe ningún método constructor
`.widths(…)`— y el tipo de fila es `TableRow`.

```verum
Table.new(rows, [LayoutConstraint.Percentage(40),
                 LayoutConstraint.Percentage(60)])
    .header(TableRow.new(["Name", "Value"]))
    .highlight_spacing(HighlightSpacing.WhenSelected)
    .render(area, f.buffer, &mut state);
```

### `Tree<T>` {#tree}
Elementos anidados con expandir/contraer, conectores y selección basada en ruta.

```verum
Tree.new(items)
    .highlight_style(Style.new().bg(Color.Blue).fg(Color.White))
    .highlight_symbol(&"> ")
    .render(area, f.buffer, &mut state);
```

## Entrada {#input}

### `TextInput` {#textinput}
Editor de una sola línea con selección, deshacer/rehacer, portapapeles, cursor
por grafemas y atajos estilo Emacs.

```verum
TextInput.new()
    .block(Block.new().title("Search"))
    .placeholder("type here…")
    .render(area, f.buffer, &mut state);
```

### `TextArea` {#textarea}
Editor multilínea con almacenamiento por arreglo de líneas, números de línea y
expansión de tabulaciones.

```verum
TextArea.new()
    .line_numbers(true)
    .wrap(WrapMode.NoWrap)
    .render(area, f.buffer, &mut state);
```

### `Dropdown<T>` {#dropdown}
Widget desplegable con búsqueda incremental opcional.

```verum
Dropdown.new(items, |x| x.name.clone())
    .searchable(true)
    .max_visible(8)
    .render(area, f.buffer, &mut state);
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
Barra de progreso continua (8 niveles subcelda ▏▎▍▌▋▊▉█).

```verum
TermGauge.new().percent(state.progress).style(Style.new().fg(Color.Green))
```

### `Spinner` {#spinner}
Animación basada en fotogramas (`dots`, `line`, `moon`, `earth`, `arrows`,
`blocks`).

```verum
Spinner.dots().label_text("Loading…").render(area, f.buffer, &mut state);
```

### `Notification` {#notification}
Aviso emergente con nivel (`Info`, `Warning`, `Error`, `Success`).

```verum
Notification.success("Saved!").title("IO").width(40).render(area, buf);
```

### `Scrollbar` {#scrollbar}
Indicador de desplazamiento delgado (vertical u horizontal).

```verum
// La orientación elige el CONSTRUCTOR; no existe `Scrollbar.new`, y
// `ScrollbarOrientation` tiene dos variantes — Vertical y Horizontal.
Scrollbar.vertical()
    .render(area, f.buffer, &mut state);
```

## Gráficos {#charts}

### `Sparkline` {#sparkline}
Gráfico de barras compacto mediante bloques Unicode de 8 niveles.

```verum
Sparkline.new(data).bar_style(Style.new().fg(Color.Yellow))
```

### `BarChart` {#barchart}
Barras agrupadas con etiquetas y valores por barra, en vertical u horizontal.

```verum
BarChart.new(groups).bar_width(4).group_gap(2).direction(Direction.Vertical)
```

### `Canvas` {#canvas}
Una celda Braille contiene 2×4 puntos, una celda de medio bloque contiene 1×2
píxeles y una celda de bloque contiene un píxel. Ambos extremos de cada rango
de coordenadas del mundo son visibles. La x mínima se asigna al píxel más a la
izquierda y la y mínima al píxel inferior. Las líneas incluyen ambos extremos.

```verum
let node = Heap.new(LineShape.new(-2.0, 10.0, 2.0, 20.0, Color.Green));
Canvas.new().mode(CanvasMode.Block).x_bounds(-2.0, 2.0).y_bounds(10.0, 20.0)
    .paint(node as Heap<dyn Shape>)
```

En el intérprete de VBC, liberar un lienzo que posee una figura puede informar
`typed destruction lacks a concrete owned declaration` cuando se libera la
figura.

## Navegación {#navigation}

### `Tabs` {#tabs}
Barra de pestañas de una sola fila con divisores.

```verum
Tabs.new(["Overview", "Metrics", "Logs"]).select(1).divider(" | ")
```

---

Cada widget está documentado en profundidad bajo `reference/` con la API
completa y al menos un ejemplo de código al estilo de captura de pantalla.
Consulte las páginas individuales para conocer las advertencias (manejo de
grafemas anchos, casos límite al redimensionar, etc.) antes de llevarlo a
producción.
