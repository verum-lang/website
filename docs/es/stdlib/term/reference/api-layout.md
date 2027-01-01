---
sidebar_position: 3
title: Referencia de API — disposición
description: Rect, LayoutConstraint, TermLayout, Flex, FlexLayout, GridLayout y diseño adaptable.
locale: "es"
canonicalId: "stdlib/term/reference/api-layout"
canonicalSha256: "e520753f07b3a8a6"
slug: "/es/docs/stdlib/term/reference/api-layout"
status: partial
status_detail: "core-tests/term/layout/{rect, flex, grid, responsive, shortcuts} pasan bajo el intérprete (cobertura parcial) junto con cobertura parcial en core-tests/term/layout/constraint; la paridad nativa AOT se sigue por separado."
---

# Referencia de API — disposición {#api-reference-layout}

Todos los tipos residen en `core.term.layout`. Consulta [la página conceptual
del sistema de disposición](../concepts/layout-system.md) para ver ejemplos
guiados.

## Inicio rápido {#quick-start}

```verum
mount core.collections.list.List;
mount core.term.layout.rect.Rect;
mount core.term.layout.shortcuts.header_body_footer;
mount core.term.layout.responsive.{current_breakpoint, matches_breakpoint, DESKTOP};
mount core.term.layout.grid.{GridLayout, GridTrack};

fn main() {
    let screen = Rect.new(0, 0, 120, 30);
    assert(matches_breakpoint(screen.width(), &DESKTOP));
    assert_eq(current_breakpoint(screen.width()).name, "desktop");

    let (header, body, footer) = header_body_footer(screen, 3, 1);
    assert_eq(header.height(), 3);
    assert_eq(body.height(), 26);
    assert_eq(footer.height(), 1);

    let cols: List<GridTrack> = [GridTrack.Fixed(30), GridTrack.Fr(1.0)];
    let rows: List<GridTrack> = [GridTrack.Fr(1.0), GridTrack.Fr(1.0)];
    let cells = GridLayout.new(cols, rows).compute(&body);
    assert_eq(cells[0][0].width(), 30);
    assert_eq(cells[0][1].width(), 90);
    print("term api-layout quick start ok\n");
}
```

## `Rect` {#rect}

Un rectángulo cubre un rango semiabierto de celdas de terminal. Constrúyelo con
`Rect.new(x, y, width, height)`. El origen es con signo y modificable. El
constructor acota a cero las dimensiones negativas. Lee las dimensiones con
`width()` y `height()`. `core.term.layout.rect` también proporciona `Position`
(`{ public x: Int, public y: Int }`) con `Position.new(x, y)`,
`Position.origin()` y `distance(&other)` para la distancia Manhattan.

```verum
mount core.term.layout.Rect;

fn main() {
    let viewport = Rect.new(-2, 3, 10, 5);
    let (left, right) = viewport.split_horizontal(4);
    assert_eq(left.width(), 4);
    assert_eq(right.x, 2);
    assert_eq(right.height(), 5);
    assert(!viewport.contains(8, 3));
}
```

| Operación | Resultado |
| --- | --- |
| `left()`, `top()` | Coordenadas de la primera celda |
| `right()`, `bottom()` | Coordenadas finales exclusivas |
| `area()`, `is_empty()` | Número de celdas y si alguna dimensión es cero |
| `contains(x, y)`, `clamp_position(x, y)` | Comprueba pertenencia o acota una posición a los límites. Un eje vacío acota a su origen. |
| `inner(margin)`, `centered(width, height)` | Reduce los límites según el margen o centra un rectángulo que quepa dentro |
| `intersection(&other)`, `union(&other)` | Solapamiento o rectángulo envolvente |
| `split_horizontal(at)`, `split_vertical(at)` | Dos rectángulos divididos en un desplazamiento acotado desde el borde izquierdo o superior |

## `Margin` {#margin}

Los campos con signo son `top`, `right`, `bottom` y `left`. Usa `Margin.ZERO`,
`Margin.uniform(n)`, `Margin.horizontal(n)`, `Margin.vertical(n)` o
`Margin.symmetric(horizontal, vertical)`. Los métodos `total_horizontal()` y
`total_vertical()` suman los lados correspondientes.

## `LayoutConstraint` {#layoutconstraint}

Usa `LayoutConstraint` y `TermLayout` para la disposición de terminal.
`core.term.layout` también reexporta los alias cortos `Constraint` y `Layout`,
aunque los nombres sin calificar `Constraint` y `Layout` también existen en
otros módulos de la biblioteca estándar (`core.database.sqlite.native.vtabs.protocol.Constraint`,
`core.mem.Layout` y `core.math.tensor.Layout`). Elige el eje de división
mediante el constructor (`TermLayout.horizontal()` o `TermLayout.vertical()`).

```verum
public type LayoutConstraint is
    | Length(Int)
    | Min(Int)
    | Max(Int)
    | Percentage(Int)
    | Ratio(Int, Int)
    | Fill(Int);

public type Direction is Horizontal | Vertical;

public type Flex is Start | Center | End | SpaceBetween | SpaceAround;

public type TermLayout is {
    direction: Direction,
    constraints: List<LayoutConstraint>,
    margin: Margin,
    flex: Flex,
    spacing: Int,
};
```

| Método | Efecto |
| --- | --- |
| `TermLayout.horizontal() -> TermLayout` | Crea una disposición horizontal que divide el ancho en columnas |
| `TermLayout.vertical() -> TermLayout` | Crea una disposición vertical que divide el alto en filas |
| `.constraints(cs: List<LayoutConstraint>) -> TermLayout` | Establece las restricciones de tamaño por panel |
| `.margin(m: Margin) -> TermLayout` | Establece el margen exterior antes de dividir |
| `.flex(f: Flex) -> TermLayout` | Establece el modo de distribución del espacio libre |
| `.spacing(n: Int) -> TermLayout` | Establece la separación en celdas entre paneles adyacentes |
| `.split(&self, area: Rect) -> List<Rect>` | Resuelve restricciones en cinco pasadas de prioridad y devuelve un `Rect` por restricción |

## Disposición Flex {#flex-layout}

```verum
public type FlexLayout is {
    direction: FlexDirection,
    wrap: FlexWrap,
    justify_content: JustifyContent,
    align_items: AlignItems,
    align_content: AlignContent,
    gap: Int,
};

public type FlexDirection is Row | RowReverse | Column | ColumnReverse;
public type FlexWrap is NoWrap | Wrap | WrapReverse;

public type JustifyContent is
    | FlexStart | FlexEnd | Center
    | SpaceBetween | SpaceAround | SpaceEvenly;

public type AlignItems is Stretch | FlexStart | FlexEnd | Center | Baseline;
public type AlignContent is FlexStart | FlexEnd | Center | Stretch | SpaceBetween | SpaceAround;

public type FlexBasis is Auto | Fixed(Int) | Percentage(Int);

public type FlexItem is {
    basis: FlexBasis,
    grow: Float,
    shrink: Float,
    min_size: Maybe<Int>,
    max_size: Maybe<Int>,
    align_self: Maybe<AlignItems>,
};
```

| Método | Efecto |
| --- | --- |
| `FlexLayout.row() -> FlexLayout` | Crea un contenedor flex en fila con alineación predeterminada sin salto de línea |
| `FlexLayout.column() -> FlexLayout` | Crea un contenedor flex en columna |
| `.wrap(w: FlexWrap) -> FlexLayout` | Controla líneas simples frente a líneas con salto |
| `.justify(j: JustifyContent) -> FlexLayout` | Distribuye el espacio sobrante a lo largo del eje principal |
| `.align_items(a: AlignItems) -> FlexLayout` | Establece la alineación predeterminada en el eje transversal |
| `.align_content(ac: AlignContent) -> FlexLayout` | Distribuye líneas envueltas a lo largo del eje transversal |
| `.gap(n: Int) -> FlexLayout` | Establece la separación en celdas entre elementos adyacentes |
| `.compute(&self, container: Rect, items: &List<FlexItem>) -> List<Rect>` | Calcula los rectángulos posicionados para todos los elementos |
| `FlexItem.new() -> FlexItem` | Crea un elemento predeterminado (base `Auto`, `grow: 0.0`, `shrink: 1.0`) |
| `.grow(f: Float) -> FlexItem` | Establece el peso de crecimiento flex |
| `.shrink(f: Float) -> FlexItem` | Establece el peso de contracción flex |
| `.fixed(n: Int) -> FlexItem` | Establece `FlexBasis.Fixed(n)` |
| `.percentage(p: Int) -> FlexItem` | Establece `FlexBasis.Percentage(p)` |
| `.min(n: Int) -> FlexItem` | Establece el tamaño mínimo en el eje principal |
| `.max(n: Int) -> FlexItem` | Establece el tamaño máximo en el eje principal |
| `.align(a: AlignItems) -> FlexItem` | Anula la alineación transversal para este elemento |

## Disposición Grid {#grid-layout}

```verum
public type GridTrack is
    | Fixed(Int)
    | Fr(Float)
    | MinMax(Int, Int)
    | Auto;

public type GridLayout is {
    columns: List<GridTrack>,
    rows: List<GridTrack>,
    column_gap: Int,
    row_gap: Int,
};
```

| Método | Efecto |
| --- | --- |
| `GridLayout.new(columns: List<GridTrack>, rows: List<GridTrack>) -> GridLayout` | Crea una cuadrícula a partir de pistas explícitas de columnas y filas |
| `.column_gap(gap: Int) -> GridLayout` | Establece el espacio en celdas entre columnas (acotado a `>= 0`) |
| `.row_gap(gap: Int) -> GridLayout` | Establece el espacio en celdas entre filas (acotado a `>= 0`) |
| `.gap(gap: Int) -> GridLayout` | Establece ambos espacios de columna y fila (acotados a `>= 0`) |
| `.compute(&self, area: &Rect) -> List<List<Rect>>` | Resuelve las pistas y devuelve una cuadrícula 2D indexada como `[fila][columna]` |

## Atajos {#shortcuts}

Todos los ayudantes de conveniencia residen en `core.term.layout.shortcuts` y
se reexportan desde `core.term.layout`. `equal_columns` aplica un espaciado de
1 celda entre columnas; `equal_rows` no añade espaciado.

```verum
mount core.term.layout.shortcuts.*;

public fn header_body_footer(area: Rect, header_h: Int, footer_h: Int) -> (Rect, Rect, Rect);
public fn sidebar_main(area: Rect, sidebar_width: Int) -> (Rect, Rect);
public fn centered(area: Rect, width: Int, height: Int) -> Rect;
public fn equal_columns(area: Rect, n: Int) -> List<Rect>;
public fn equal_rows(area: Rect, n: Int) -> List<Rect>;
public fn percentage_split(area: Rect, percentages: &List<Int>) -> List<Rect>;
public fn percentage_rows(area: Rect, percentages: &List<Int>) -> List<Rect>;
```

## Diseño adaptable {#responsive}

`Breakpoint` es un registro que contiene `public min_width: Int` y `public name: Text` (que implementa `PartialEq`, `Eq`, `Clone` y `Debug`), y los
cuatro niveles estándar son constantes del módulo para que las aplicaciones
puedan definir puntos de ruptura propios junto a ellos. `core.term.layout`
reexporta `Breakpoint`, `MOBILE`, `TABLET`, `DESKTOP`, `WIDE`,
`current_breakpoint` y `responsive`; `matches_breakpoint` y `responsive4` se
importan desde `core.term.layout.responsive`.

```verum
public type Breakpoint is { public min_width: Int, public name: Text };

public const MOBILE:  Breakpoint = Breakpoint { min_width:   0, name: "mobile"  };
public const TABLET:  Breakpoint = Breakpoint { min_width:  80, name: "tablet"  };
public const DESKTOP: Breakpoint = Breakpoint { min_width: 120, name: "desktop" };
public const WIDE:    Breakpoint = Breakpoint { min_width: 160, name: "wide"    };

public fn current_breakpoint(width: Int) -> Breakpoint;
public fn matches_breakpoint(width: Int, bp: &Breakpoint) -> Bool;
public fn responsive<T>(width: Int, mobile: T, tablet: T, desktop: T) -> T;
public fn responsive4<T>(width: Int, mobile: T, tablet: T, desktop: T, wide: T) -> T;
```

Umbrales: `mobile < 80 ≤ tablet < 120 ≤ desktop < 160 ≤ wide` — el umbral más
ancho es 160 columnas, y `current_breakpoint` compara contra `min_width` desde
el más ancho hacia abajo.
