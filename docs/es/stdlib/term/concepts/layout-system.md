---
sidebar_position: 5
title: Disposición
description: Rect, LayoutConstraint, FlexLayout, GridLayout — tres motores de disposición complementarios.
locale: "es"
canonicalId: "stdlib/term/concepts/layout-system"
canonicalSha256: "6302d4432ed90953"
slug: "/es/docs/stdlib/term/concepts/layout-system"
status: partial
status_detail: "Guía conceptual de core.term.layout; core-tests/term/layout/{constraint, rect} pasan bajo el intérprete (partial), mientras que las suites dedicadas de flex y grid y la paridad nativa AOT se mantienen por separado."
---

# Disposición {#layout}

`core.term.layout` incluye tres motores de disposición. No son
alternativas entre sí; cada uno es la herramienta adecuada para una
forma de problema distinta. Los tres producen áreas `Rect` (`List<Rect>`
en `TermLayout` y `FlexLayout`, `List<List<Rect>>` en `GridLayout`), de
modo que puedes anidarlos y combinarlos libremente en una misma vista.

## `Rect` {#rect}

Los motores de disposición producen rectángulos en celdas de terminal y
los widgets renderizan dentro de ellos. El origen está arriba a la
izquierda. Aumentar `x` avanza hacia la derecha y aumentar `y` avanza
hacia abajo. Los bordes derecho e inferior son exclusivos.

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

El motor más sencillo: divide un `Rect` a lo largo de un eje mediante
una lista de reglas de tamaño. `core.term.layout` define
`LayoutConstraint` y `TermLayout` y además los reexporta con los alias
abreviados `Constraint` y `Layout`.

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

El solucionador resuelve las restricciones en cinco pasadas voraces en
orden de prioridad: `Length` → `Min`/`Max` → `Percentage` → `Ratio` →
`Fill`.

- `Length(n)` reserva exactamente `n` celdas (limitado al espacio restante).
- `Min(n)` garantiza al menos `n` celdas y `Max(n)` limita a un máximo de `n` celdas.
- `Percentage(p)` toma `p / 100` del espacio disponible (acotado a `0..100` y al espacio restante).
- `Ratio(num, den)` toma `num / den` del espacio restante tras las pasadas anteriores.
- `Fill(w)` es la variante voraz: todas las restricciones `Fill` reparten el espacio restante ponderado por `w`, asignando cualquier residuo de redondeo a la última entrada `Fill`.

Usa `TermLayout` cuando necesites una división unidimensional (barra de
herramientas / cuerpo / línea de estado) sin ajuste en varias líneas.

## `Flex` — CSS Flexbox Nivel 1 {#flex-css-flexbox-level-1}

```mermaid
flowchart LR
    direction LR
    C["Rect del contenedor"] --> Items["Elementos"]
    Items -->|flex-grow/shrink| G["Expansión y contracción"]
    Items -->|flex-basis| B["Tamaño base"]
    Items -->|justify-content| J["En el eje principal"]
    Items -->|align-items| A["En el eje transversal"]
    A --> Out["List&lt;Rect&gt;"]
```

CSS Flexbox completo:

* `FlexDirection`: `Row | RowReverse | Column | ColumnReverse`
* `FlexWrap`: `NoWrap | Wrap | WrapReverse`
* `JustifyContent`: `FlexStart | FlexEnd | Center | SpaceBetween | SpaceAround | SpaceEvenly`
* `AlignItems`: `Stretch | FlexStart | FlexEnd | Center | Baseline`
* `AlignContent`: `FlexStart | FlexEnd | Center | Stretch | SpaceBetween | SpaceAround`
* `FlexBasis`: `Auto | Fixed(Int) | Percentage(Int)`
* Constructores por elemento en `FlexItem`: `.fixed(n)`, `.percentage(p)`, `.grow(g)`, `.shrink(s)`, `.min(n)`, `.max(n)`, `.align(alignment)`.

El algoritmo de crecimiento y contracción sigue la especificación CSS:
los elementos que alcanzan un límite `min_size` o `max_size` se congelan
y el espacio libre restante se redistribuye entre los elementos no
congelados hasta que todos quedan congelados o no queda espacio por
repartir.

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

Usa `FlexLayout` para barras de herramientas, filas estiradas
horizontalmente, cuadrículas de tarjetas con salto de línea y cualquier
disposición unidimensional con control de crecimiento por elemento.

## `Grid` — CSS Grid Nivel 1 {#grid-css-grid-level-1}

Pistas bidimensionales con dimensionamiento al estilo CSS:

```verum
public type GridTrack is
    | Fixed(Int)            // número exacto de celdas
    | Fr(Float)             // resto fraccional
    | MinMax(Int, Int)      // número mínimo y máximo de celdas
    | Auto;                 // tratado como Fr(1.0) en el diseño

let grid = GridLayout.new(
        [GridTrack.Fr(1.0), GridTrack.Fr(2.0), GridTrack.Fixed(20)],
        [GridTrack.Fixed(3), GridTrack.Fr(1.0)],
    )
    .gap(1);

let area = frame.size();
let cells = grid.compute(&area);  // List<List<Rect>>, [row][col]
```

Usa `GridLayout` (con `.gap(n)`, `.column_gap(n)` o `.row_gap(n)`) para
paneles de control, formularios con columnas de etiqueta y valor, y
siempre que quieras filas *y* columnas coherentes a la vez.

## Atajos {#shortcuts}

Las disposiciones más frecuentes ya vienen listas en
`core.term.layout.shortcuts`:

```verum
mount core.term.layout.shortcuts.*;

let (header, body, footer) = header_body_footer(area, 3, 1);
let (sidebar, main)        = sidebar_main(area, 25);
let cols                   = equal_columns(area, 4);
let rows                   = equal_rows(area, 3);
let centered_area          = centered(area, 60, 20);  // caja de 60×20 centrada
```

También se incluyen `percentage_split(area, &pcts)` y
`percentage_rows(area, &pcts)` para divisiones por porcentaje.

## Diseño adaptable {#responsive}

`core.term.layout.responsive` define `Breakpoint` como un registro con
cuatro umbrales estándar de anchura: `MOBILE` (`0..79` columnas),
`TABLET` (`80..119` columnas), `DESKTOP` (`120..159` columnas) y `WIDE`
(`160+` columnas).

```verum
mount core.term.layout.responsive.{
    Breakpoint, MOBILE, TABLET, DESKTOP, WIDE,
    current_breakpoint, matches_breakpoint, responsive,
};

public fn current_breakpoint(width: Int) -> Breakpoint;
public fn matches_breakpoint(width: Int, bp: &Breakpoint) -> Bool;
```

Usa `matches_breakpoint` o `responsive` dentro de `view()` para elegir
una disposición distinta según la anchura del terminal:

```verum
if !matches_breakpoint(area.width(), &DESKTOP) {
    render_stacked(frame);
} else {
    render_side_by_side(frame);
}
```

Responde a los cambios de tamaño del terminal mediante
`Event.Resize(ResizeEvent)` o utiliza `Subscription.Interval`
(`core.term.app.subscription.interval`) para actualizaciones periódicas.

## Elección del motor {#choosing-an-engine}

| Problema | Motor |
|---|---|
| «Barra de herramientas + cuerpo + barra de estado» | `TermLayout` (`LayoutConstraint`) |
| «Dos columnas, la derecha crece» | `FlexLayout` |
| «Ajustar tarjetas a N por fila» | `FlexLayout` con `FlexWrap.Wrap` |
| «Panel izquierdo fijo de 30 cols, derecho rellena» | Atajo `sidebar_main` |
| «Panel con cabecera + cuadrícula de tarjetas» | `TermLayout` + `GridLayout` |
| «Formulario con columna de etiquetas y de campos» | `GridLayout` |
| «División redimensionable de dos paneles» | Widget [`Split`](../widgets/overview.md) (`TermSplit`) |
