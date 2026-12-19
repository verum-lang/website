---
sidebar_position: 5
title: Disposición
description: Rect, Constraint, Flex, Grid — tres motores de disposición complementarios.
locale: "es"
canonicalId: "stdlib/term/concepts/layout-system"
canonicalSha256: "b76ef80b5c4bca97"
slug: "/es/docs/stdlib/term/concepts/layout-system"
---

# Disposición {#layout}

`core.term.layout` incluye tres motores de disposición (*layout*). No son alternativas entre sí;
cada uno es la herramienta adecuada para una forma de problema distinta. Los tres comparten una
salida común —`List<Rect>`— para que pueda combinarlos libremente dentro de una misma
vista.

## `Rect` {#rect}

Los motores de disposición producen rectángulos en celdas de terminal y los widgets se renderizan dentro
de ellos. El origen está en la esquina superior izquierda. Aumentar `x` desplaza hacia la derecha y aumentar
`y` desplaza hacia abajo. Los bordes derecho e inferior son excluyentes.

```verum
mount core.term.layout.{Margin, Rect};

fn main() {
    let content = Rect.new(0, 0, 20, 8).inner(Margin.uniform(1));
    assert_eq(content.x, 1);
    assert_eq(content.width(), 18);
    assert_eq(content.height(), 6);
}
```

## `Constraint` — divisor lineal {#constraint-linear-splitter}

El motor más sencillo: divide un `Rect` a lo largo de un eje según una lista de reglas de
dimensionamiento.

```verum
public type Constraint is
    | Length(Int)
    | Min(Int)
    | Max(Int)
    | Percentage(Int)
    | Ratio(Int, Int)
    | Fill(Int);

let chunks = TermLayout.vertical()
    .constraints([LayoutConstraint.Length(3), LayoutConstraint.Min(5), LayoutConstraint.Length(1)])
    .split(frame.size());
```

`Fill(n)` es la variante voraz: todas las restricciones `Fill` se reparten el espacio restante
ponderado por `n`. `Min` y `Max` acotan el tamaño. `Percentage(p)` toma `p/100` del
contenedor padre. `Ratio(a, b)` toma `a / (a + b)` del contenedor padre.

Use `Constraint` cuando tenga una división unidimensional (barra de herramientas / principal /
línea de estado) y no necesite ajuste de línea (*wrapping*).

## `Flex` — CSS Flexbox Nivel 1 {#flex-css-flexbox-level-1}

```mermaid
flowchart LR
    direction LR
    C[Rect contenedor] --> Items
    Items -->|flex-grow/shrink| G[Crecimiento]
    Items -->|flex-basis| B[Base]
    Items -->|justify-content| J[Justificado]
    Items -->|align-items| A[Alineación transversal]
    A --> Out[List&lt;Rect&gt;]
```

CSS Flexbox completo:

* `FlexDirection`: `Row | RowReverse | Column | ColumnReverse`
* `FlexWrap`: `NoWrap | Wrap | WrapReverse`
* `JustifyContent`: `FlexStart | FlexEnd | Center | SpaceBetween | SpaceAround | SpaceEvenly`
* `AlignItems` / `AlignContent`: `Stretch | FlexStart | FlexEnd | Center | Baseline | SpaceBetween | SpaceAround`
* Por elemento: `basis`, `grow`, `shrink`, `min_size`, `max_size`, `align_self`.

El algoritmo de crecimiento y contracción sigue con precisión la especificación CSS: los elementos que alcanzan
un límite `min_size` o `max_size` se congelan y luego el espacio libre restante
se redistribuye entre los elementos no congelados hasta que todos queden congelados o no haya
más espacio por distribuir.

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

Use `Flex` para barras de herramientas, filas estiradas horizontalmente y cualquier disposición 1-D
que necesite control de crecimiento por elemento.

## `Grid` — CSS Grid Nivel 1 {#grid-css-grid-level-1}

Pistas bidimensionales con el vocabulario completo de unidades CSS:

```verum
public type GridTrack is
    | Fixed(Int)            // tamaño exacto
    | Fr(Float)             // resto fraccional
    | MinMax(Int, Int)      // inferior..superior
    | Auto;                 // tamaño del contenido (1 por defecto)

let grid = GridLayout.new(
        [GridTrack.Fr(1.0), GridTrack.Fr(2.0), GridTrack.Fixed(20)],
        [GridTrack.Fixed(3), GridTrack.Fr(1.0)],
    )
    .gap(1);

let cells = grid.compute(frame.size());  // List<List<Rect>>, [fila][col]
```

Use `Grid` para paneles de control, formularios con columnas de etiqueta/valor y en cualquier lugar
donde desee filas *y* columnas coherentes simultáneamente.

## Atajos {#shortcuts}

Las disposiciones más habituales ya vienen predefinidas:

```verum
mount core.term.layout.shortcuts.*;

let (header, body, footer) = header_body_footer(area, 3, 1);
let (sidebar, main)        = sidebar_main(area, 25);
let (cells)                = equal_columns(area, 4);
let (rows)                 = equal_rows(area, 3);
let centered_area          = centered(area, 60, 20);  // caja de 60×20 centrada en el centro
```

## Adaptabilidad {#responsive}

```verum
public fn current_breakpoint(width: Int) -> Breakpoint;
```

Devuelve `Breakpoint.Mobile` (<80 cols), `Tablet` (<120), `Desktop` (<180),
`Wide` (≥180). Úselo en `view()` para elegir una disposición distinta según el tamaño:

```verum
match current_breakpoint(area.width()) {
    Mobile | Tablet => render_stacked(frame),
    _               => render_side_by_side(frame),
}
```

Combínelo con `Subscription.interval` para sondear cambios de tamaño o conéctese directamente
a `Event.Resize`.

## Cómo elegir un motor {#choosing-an-engine}

| Problema | Motor |
|---|---|
| «Barra de herramientas + principal + barra de estado» | `Constraint` |
| «Dos columnas, la derecha crece» | `Flex` |
| «Ajustar tarjetas a N por fila» | `Flex` con `Wrap` |
| «Panel izquierdo fijo de 30 cols, derecho rellena» | atajo `sidebar_main` |
| «Panel con fila de cabecera + cuadrícula de tarjetas» | `Constraint` + `Grid` |
| «Formulario con columna de etiquetas y columna de entrada» | `Grid` |
| «División redimensionable en dos paneles» | widget [`Split`](../widgets/overview.md) |
