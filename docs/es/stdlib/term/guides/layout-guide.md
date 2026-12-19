---
sidebar_position: 3
title: Recetas de disposición
description: Patrones comunes de disposición resueltos con Constraint, Flex y Grid.
locale: "es"
canonicalId: "stdlib/term/guides/layout-guide"
canonicalSha256: "c07d1af6ee2ac2da"
slug: "/es/docs/stdlib/term/guides/layout-guide"
---

# Recetas de disposición {#layout-recipes}

Diez disposiciones a las que recurrirá una y otra vez.

## Cabecera / cuerpo / pie {#header-body-footer}

```verum
let chunks = TermLayout.vertical()
    .constraints([
        LayoutConstraint.Length(3),
        LayoutConstraint.Min(1),
        LayoutConstraint.Length(1),
    ])
    .split(frame.size());

let (header, body, footer) = (chunks[0], chunks[1], chunks[2]);
```

Atajo: `header_body_footer(area, 3, 1)`.

## Barra lateral + principal {#sidebar-main}

```verum
let chunks = TermLayout.horizontal()
    .constraints([LayoutConstraint.Length(25), LayoutConstraint.Min(1)])
    .split(area);
```

Atajo: `sidebar_main(area, 25)`. Para una barra lateral **redimensionable** use el
widget [`Split`](../widgets/overview.md).

## Columnas iguales {#equal-columns}

```verum
let cols = TermLayout.horizontal()
    .constraints([
        LayoutConstraint.Ratio(1, 4), LayoutConstraint.Ratio(1, 4),
        LayoutConstraint.Ratio(1, 4), LayoutConstraint.Ratio(1, 4),
    ])
    .split(area);
```

Atajo: `equal_columns(area, 4)`.

## Caja centrada {#centered-box}

```verum
let pop = centered(area, 60, 20);       // ventana de 60×20 centrada en el área
```

Disposición manual equivalente con `Flex`:

```verum
FlexLayout.row()
    .justify(JustifyContent.Center)
    .align_items(AlignItems.Center)
    .compute(area, &[FlexItem.new().fixed(60).align(AlignItems.Center)]);
```

## Barra de herramientas con centro flexible {#toolbar-with-flexible-middle}

```verum
let items = [
    FlexItem.new().fixed(10),              // botones izquierdos
    FlexItem.new().grow(1.0),              // centro — se expande
    FlexItem.new().fixed(15),              // estado derecho
];
let rects = FlexLayout.row().gap(1).compute(area, &items);
```

## Tarjetas con ajuste de línea {#wrapping-cards}

```verum
FlexLayout.row()
    .wrap(FlexWrap.Wrap)
    .justify(JustifyContent.FlexStart)
    .align_content(AlignContent.FlexStart)
    .gap(1)
    .compute(area, &cards)
```

Las tarjetas pasan a filas adicionales cuando se desborda el eje principal.

## Formulario con columna de etiquetas {#form-with-label-column}

```verum
let rows = GridLayout.new(
        [GridTrack.Fixed(12), GridTrack.Fr(1.0)],
        [GridTrack.Fixed(1), GridTrack.Fixed(1), GridTrack.Fixed(1)],
    )
    .gap(1)
    .compute(area);

// rows[0] = [label_rect, input_rect]
```

## Panel de métricas (cabecera + tarjetas 2×2) {#dashboard-header-2-2-cards}

```verum
let page = TermLayout.vertical()
    .constraints([LayoutConstraint.Length(3), LayoutConstraint.Min(1)])
    .split(area);

let grid = GridLayout.new(
        [GridTrack.Fr(1.0), GridTrack.Fr(1.0)],
        [GridTrack.Fr(1.0), GridTrack.Fr(1.0)],
    )
    .gap(1)
    .compute(page[1]);

// grid[0][0], grid[0][1], grid[1][0], grid[1][1] son las cuatro tarjetas
```

## Tres columnas adaptables {#responsive-three-column}

```verum
match current_breakpoint(area.width()) {
    Mobile | Tablet => {
        // Apilar verticalmente
        TermLayout.vertical().constraints([
            LayoutConstraint.Min(1), LayoutConstraint.Min(1), LayoutConstraint.Min(1),
        ]).split(area)
    }
    _ => {
        // Lado a lado
        TermLayout.horizontal().constraints([
            LayoutConstraint.Ratio(1, 3), LayoutConstraint.Ratio(1, 3), LayoutConstraint.Ratio(1, 3),
        ]).split(area)
    }
}
```

## Paneles divididos redimensionables {#resizable-split-panes}

```verum
let split = TermSplit.horizontal()
    .min_first(15)
    .min_second(20);
let (left, div, right) = split.layout(area, &self.split_state);
split.render_divider(div, f.buffer, &self.split_state);
self.sidebar.render(left, f.buffer);
self.main.render(right, f.buffer);

// En handle_event:
if let Event.Mouse(me) = event {
    self.split_state.handle_mouse(&split, area, me);
}
if let Event.Key(ke) = event {
    self.split_state.handle_resize_key(&split, area, ke, 2);
}
```

## Márgenes y relleno {#margins-and-padding}

`Rect.inner(margin)` reduce por los cuatro lados:

```verum
let body = Block.new().borders(Borders.ALL).inner(frame.size());
let content = body.inner(Margin.new(1, 2));   // 1 fila, 2 cols de relleno
```

Los bordes de `Block` ya restan una celda por lado; el relleno adicional se aplica sobre
esa reducción.
