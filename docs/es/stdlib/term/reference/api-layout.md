---
sidebar_position: 3
title: Referencia de API — disposición
description: Rect, LayoutConstraint, TermLayout, Flex, FlexLayout, GridLayout y diseño adaptable.
locale: "es"
canonicalId: "stdlib/term/reference/api-layout"
canonicalSha256: "5584a32f65edce21"
slug: "/es/docs/stdlib/term/reference/api-layout"
---

# Referencia de API — disposición {#api-reference-layout}

Todos los tipos residen en `core.term.layout`. Consulte [la página conceptual
de disposición](../concepts/layout-system.md) para ver guías de uso.

## `Rect` {#rect}

Un rectángulo abarca un rango semiabierto de celdas de terminal. Constrúyalo con
`Rect.new(x, y, width, height)`. El origen tiene signo y es modificable. El
constructor limita las dimensiones negativas a cero. Lea las dimensiones con
`width()` y `height()`.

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
| `contains(x, y)`, `clamp_position(x, y)` | Comprobar pertenencia o limitar una posición a los límites. Un eje vacío se limita a su origen. |
| `inner(margin)`, `centered(width, height)` | Aplicar un margen interior a los límites o centrar un rectángulo cuyas dimensiones quepan dentro de ellos |
| `intersection(&other)`, `union(&other)` | Superposición o rectángulo delimitador |
| `split_horizontal(at)`, `split_vertical(at)` | Dos rectángulos divididos en un desplazamiento acotado desde el borde izquierdo o superior |

## `Margin` {#margin}

Los campos con signo son `top`, `right`, `bottom` y `left`. Utilice
`Margin.ZERO`, `Margin.uniform(n)`, `Margin.horizontal(n)`,
`Margin.vertical(n)` o `Margin.symmetric(horizontal, vertical)`. Los métodos
`total_horizontal()` y `total_vertical()` suman los lados correspondientes.

## `LayoutConstraint` {#layoutconstraint}

Utilice `LayoutConstraint` para la disposición de terminal.
`core.database.Constraint` es un tipo independiente.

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

// De core/term/layout/constraint.vr. El tipo es `TermLayout`, no
// `Layout` — `Layout` ya se usa en otros dos lugares de la stdlib
// (`core/math/tensor.vr` lo define como alias de `TensorLayout`, y
// `core/mem/allocator.vr` declara el suyo propio), y un `Layout` sin
// calificar aquí se resolvería a uno de esos.
//
// La dirección se elige mediante el CONSTRUCTOR, por lo que no existe
// ningún método constructor `.direction(...)`.
public type TermLayout is {
    direction: Direction, constraints: List<LayoutConstraint>,
    margin: Margin, flex: Flex, spacing: Int,
};

TermLayout.horizontal() -> TermLayout
TermLayout.vertical()   -> TermLayout
    .constraints(cs: List<LayoutConstraint>) -> TermLayout
    .margin(m: Margin) -> TermLayout
    .flex(f: Flex) -> TermLayout
    .spacing(n: Int) -> TermLayout
    .split(&self, area: Rect) -> List<Rect>
```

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

public type AlignItems  is Stretch | FlexStart | FlexEnd | Center | Baseline;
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

| | |
|---|---|
| `FlexLayout.row()` |  |
| `FlexLayout.column()` |  |
| `.wrap(w)` |  |
| `.justify(j)` |  |
| `.align_items(a)` |  |
| `.align_content(ac)  .gap(n)` |  |
| `.compute(container: Rect, items: &List<FlexItem>) -> List<Rect>` |  |
| `FlexItem.new()` |  |
| `.grow(f: Float)` |  |
| `.shrink(f: Float)` |  |
| `.fixed(n: Int)` |  |
| `.percentage(p: Int) .min(n: Int)` |  |
| `.max(n: Int)` |  |
| `.align(a: AlignItems)` |  |

## Disposición en cuadrícula {#grid-layout}

```verum
public type GridTrack is
    | Fixed(Int)
    | Fr(Float)
    | MinMax(Int, Int)
    | Auto;

public type GridLayout is { ... };

GridLayout.new(columns: List<GridTrack>, rows: List<GridTrack>)
    .gap(n: Int)                  // o .column_gap(n) / .row_gap(n)
    .compute(area: &Rect) -> List<List<Rect>>   // [fila][columna]
```

## Atajos {#shortcuts}

```verum
mount core.term.layout.shortcuts.*;

fn header_body_footer(area: Rect, header_h: Int, footer_h: Int) -> (Rect, Rect, Rect);
fn sidebar_main(area: Rect, sidebar_width: Int) -> (Rect, Rect);
fn centered(area: Rect, width: Int, height: Int) -> Rect;
fn equal_columns(area: Rect, n: Int) -> List<Rect>;
fn equal_rows(area: Rect, n: Int) -> List<Rect>;
fn percentage_split(area: Rect, percentages: &List<Int>) -> List<Rect>;
fn percentage_rows(area: Rect, percentages: &List<Int>) -> List<Rect>;
```

## Diseño adaptable {#responsive}

`Breakpoint` es un REGISTRO que porta su propio umbral y nombre, no un tipo
suma de cuatro variantes. Los cuatro estándares son CONSTANTES de módulo, de
modo que un proyecto puede definir los suyos propios junto a ellos.

```verum
public type Breakpoint is { min_width: Int, name: Text };

public const MOBILE:  Breakpoint = Breakpoint { min_width:   0, name: "mobile"  };
public const TABLET:  Breakpoint = Breakpoint { min_width:  80, name: "tablet"  };
public const DESKTOP: Breakpoint = Breakpoint { min_width: 120, name: "desktop" };
public const WIDE:    Breakpoint = Breakpoint { min_width: 160, name: "wide"    };

public fn current_breakpoint(width: Int) -> Breakpoint;
```

Umbrales: `mobile < 80 ≤ tablet < 120 ≤ desktop < 160 ≤ wide`: el último límite
es 160, y `current_breakpoint` compara contra `min_width` desde el más ancho
hacia abajo.
