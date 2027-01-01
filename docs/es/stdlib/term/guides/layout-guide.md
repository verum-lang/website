---
sidebar_position: 3
title: Recetas de disposición
description: Patrones comunes de disposición resueltos con TermLayout, FlexLayout y GridLayout.
locale: "es"
canonicalId: "stdlib/term/guides/layout-guide"
canonicalSha256: "a47a5edd6daf84e5"
slug: "/es/docs/stdlib/term/guides/layout-guide"
status: partial
status_detail: "Guía de recetas de core.term.layout; core-tests/term/layout/{rect, flex, grid, responsive, shortcuts} pasan bajo el intérprete (partial) junto con cobertura parcial en core-tests/term/layout/constraint, mientras que la paridad nativa AOT se sigue por separado."
---

# Recetas de disposición {#layout-recipes}

Diez diseños a los que volverás una y otra vez.

## Inicio rápido {#quick-start}

Divide un rectángulo de terminal de 80×24 en una cabecera, un cuerpo y un pie con `TermLayout`, y luego subdivide el cuerpo usando `FlexLayout` y `GridLayout`:

```verum
mount core.collections.list.List;
mount core.term.layout.{
    LayoutConstraint, Rect, TermLayout,
    FlexLayout, FlexItem, GridLayout, GridTrack,
};

fn main() {
    let area = Rect.new(0, 0, 80, 24);
    let chunks = TermLayout.vertical()
        .constraints([
            LayoutConstraint.Length(3),
            LayoutConstraint.Fill(1),
            LayoutConstraint.Length(1),
        ])
        .split(area);
    assert_eq(chunks[0].height(), 3);
    assert_eq(chunks[1].height(), 20);
    assert_eq(chunks[2].height(), 1);

    let items: List<FlexItem> = [FlexItem.new().fixed(20), FlexItem.new().grow(1.0)];
    let panes = FlexLayout.row().gap(2).compute(chunks[1], &items);
    assert_eq(panes[0].width(), 20);
    assert_eq(panes[1].width(), 58);

    let cols: List<GridTrack> = [GridTrack.Fr(1.0), GridTrack.Fr(1.0)];
    let rows: List<GridTrack> = [GridTrack.Fr(1.0), GridTrack.Fr(1.0)];
    let cards = GridLayout.new(cols, rows).compute(&panes[1]);
    assert_eq(cards[0][0].width(), 29);
    print(f"term layout ok: {chunks[0].height()}+{chunks[1].height()}+{chunks[2].height()}\n");
}
```

## Cabecera / cuerpo / pie {#header-body-footer}

```verum
let chunks = TermLayout.vertical()
    .constraints([
        LayoutConstraint.Length(3),
        LayoutConstraint.Fill(1),
        LayoutConstraint.Length(1),
    ])
    .split(frame.size());

let (header, body, footer) = (chunks[0], chunks[1], chunks[2]);
```

Atajo: `header_body_footer(area, 3, 1)`.

## Barra lateral + principal {#sidebar-main}

```verum
let chunks = TermLayout.horizontal()
    .constraints([LayoutConstraint.Length(25), LayoutConstraint.Fill(1)])
    .split(area);
```

Atajo: `sidebar_main(area, 25)`. Para una barra lateral
**redimensionable**, utiliza el widget [`Split`](../widgets/overview.md)
(`TermSplit`).

## Columnas iguales {#equal-columns}

```verum
let cols = TermLayout.horizontal()
    .constraints([
        LayoutConstraint.Fill(1), LayoutConstraint.Fill(1),
        LayoutConstraint.Fill(1), LayoutConstraint.Fill(1),
    ])
    .spacing(1)
    .split(area);
```

Atajo: `equal_columns(area, 4)` (usa `Fill(1)` con 1 celda de
separación; usa `LayoutConstraint.Ratio(1, 4)` u omite `.spacing(1)` si
deseas cero separación).

## Caja centrada {#centered-box}

```verum
let pop = centered(area, 60, 20);       // ventana de 60×20 centrada en area
```

Centrado manual equivalente con `FlexLayout` (combina un
`FlexLayout.column()` vertical para restringir la altura con un
`FlexLayout.row()` horizontal para la anchura):

```verum
let rows = FlexLayout.column()
    .justify(JustifyContent.Center)
    .compute(area, &[FlexItem.new().fixed(20)]);

let centered_cols = FlexLayout.row()
    .justify(JustifyContent.Center)
    .compute(rows[0], &[FlexItem.new().fixed(60)]);
```

## Barra de herramientas con centro flexible {#toolbar-with-flexible-middle}

```verum
let items = [
    FlexItem.new().fixed(10),              // botones a la izquierda
    FlexItem.new().grow(1.0),              // centro — se expande
    FlexItem.new().fixed(15),              // estado a la derecha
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

Las tarjetas pasan a filas adicionales cuando se desborda el eje
principal.

## Formulario con columna de etiquetas {#form-with-label-column}

```verum
let rows = GridLayout.new(
        [GridTrack.Fixed(12), GridTrack.Fr(1.0)],
        [GridTrack.Fixed(1), GridTrack.Fixed(1), GridTrack.Fixed(1)],
    )
    .gap(1)
    .compute(&area);

// rows[0] = [label_rect, input_rect]
```

## Panel (cabecera + tarjetas 2×2) {#dashboard-header-2-2-cards}

```verum
let page = TermLayout.vertical()
    .constraints([LayoutConstraint.Length(3), LayoutConstraint.Fill(1)])
    .split(area);

let grid = GridLayout.new(
        [GridTrack.Fr(1.0), GridTrack.Fr(1.0)],
        [GridTrack.Fr(1.0), GridTrack.Fr(1.0)],
    )
    .gap(1)
    .compute(&page[1]);

// grid[0][0], grid[0][1], grid[1][0], grid[1][1] son las cuatro tarjetas
```

## Tres columnas adaptables {#responsive-three-column}

```verum
mount core.term.layout.responsive.{DESKTOP, matches_breakpoint};

let panes = if !matches_breakpoint(area.width(), &DESKTOP) {
    // Menos de 120 columnas — apilar verticalmente
    TermLayout.vertical().constraints([
        LayoutConstraint.Fill(1),
        LayoutConstraint.Fill(1),
        LayoutConstraint.Fill(1),
    ]).split(area)
} else {
    // 120 columnas o más — lado a lado
    TermLayout.horizontal().constraints([
        LayoutConstraint.Fill(1),
        LayoutConstraint.Fill(1),
        LayoutConstraint.Fill(1),
    ]).split(area)
};
```

## Paneles divididos redimensionables {#resizable-split-panes}

```verum
// Dentro de Widget.render(&self, area: Rect, buf: &mut Buffer):
let split = TermSplit.horizontal()
    .min_first(15)
    .min_second(20);
let (left, div, right) = split.layout(area, &self.split_state);
split.render_divider(div, buf, &self.split_state);
self.sidebar.render(left, buf);
self.main.render(right, buf);

// Traduzca los eventos en `Model.handle_event(&self, event: Event) -> Maybe<Msg>`:
match event {
    Event.Mouse(me) => Maybe.Some(Msg.SplitMouse(me)),
    Event.Key(ke)   => Maybe.Some(Msg.SplitKey(ke)),
    _               => Maybe.None,
}

// Mute `self.split_state` en `Model.update(&mut self, msg: Msg) -> Command<Msg>`:
match msg {
    Msg.SplitMouse(me) => {
        self.split_state.handle_mouse(&split, area, me);
        none()
    }
    Msg.SplitKey(ke) => {
        self.split_state.handle_resize_key(&split, area, ke, 2);
        none()
    }
    _ => none(),
}
```

## Márgenes y relleno {#margins-and-padding}

`Rect.inner(margin)` reduce los cuatro lados, y `Block.padding(margin)`
aplica relleno dentro del borde:

```verum
let body = Block.new().borders(Borders.ALL).inner(frame.size());
let content = body.inner(Margin.symmetric(2, 1));   // 2 cols horizontal, 1 fila vertical
```

`Block.inner` descuenta una celda por lado con borde más cualquier
`Block.padding` configurado; llamar a `body.inner(...)` aplica margen
adicional encima.
