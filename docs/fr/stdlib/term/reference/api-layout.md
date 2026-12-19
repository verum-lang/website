---
sidebar_position: 3
title: "Référence API — mise en page"
description: "Rect, LayoutConstraint, TermLayout, Flex, FlexLayout, GridLayout et mise en page adaptative."
locale: "fr"
canonicalId: "stdlib/term/reference/api-layout"
canonicalSha256: "5584a32f65edce21"
slug: "/fr/docs/stdlib/term/reference/api-layout"
---

# Référence API — mise en page {#api-reference-layout}

Tous les types vivent dans `core.term.layout`. Consultez [la page de concepts sur la mise en
page](../concepts/layout-system.md) pour un guide d’utilisation.

## `Rect` {#rect}

Un rectangle couvre un intervalle semi-ouvert de cellules de terminal. Construisez-le avec
`Rect.new(x, y, width, height)`. L’origine est signée et modifiable. Le
constructeur ramène les dimensions négatives à zéro. Lisez les dimensions avec
`width()` et `height()`.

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

| Opération | Résultat |
| --- | --- |
| `left()`, `top()` | Coordonnées de la première cellule |
| `right()`, `bottom()` | Coordonnées de fin exclusives |
| `area()`, `is_empty()` | Nombre de cellules et si l’une des dimensions vaut zéro |
| `contains(x, y)`, `clamp_position(x, y)` | Teste l’appartenance ou borne une position aux limites. Un axe vide se borne à son origine. |
| `inner(margin)`, `centered(width, height)` | Réduit les limites par la marge ou centre un rectangle dont les dimensions tiennent à l’intérieur |
| `intersection(&other)`, `union(&other)` | Chevauchement ou rectangle englobant |
| `split_horizontal(at)`, `split_vertical(at)` | Deux rectangles découpés à un décalage borné depuis le bord gauche ou supérieur |

## `Margin` {#margin}

Les champs signés sont `top`, `right`, `bottom` et `left`. Utilisez `Margin.ZERO`,
`Margin.uniform(n)`, `Margin.horizontal(n)`, `Margin.vertical(n)` ou
`Margin.symmetric(horizontal, vertical)`. Les méthodes `total_horizontal()`
et `total_vertical()` additionnent les côtés correspondants.

## `LayoutConstraint` {#layoutconstraint}

Utilisez `LayoutConstraint` pour la mise en page du terminal. `core.database.Constraint` est
un type distinct.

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

// Issu de core/term/layout/constraint.vr. Le type est `TermLayout`, et non
// `Layout` — `Layout` est déjà pris deux fois ailleurs dans la stdlib
// (`core/math/tensor.vr` l’aliase vers `TensorLayout`, et
// `core/mem/allocator.vr` déclare le sien), et un `Layout` nu ici
// se résout vers l’un d’eux.
//
// La direction est choisie par le CONSTRUCTEUR, il n’y a donc pas
// de méthode constructrice `.direction(...)`.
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

## Mise en page Flex {#flex-layout}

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

## Mise en page Grid {#grid-layout}

```verum
public type GridTrack is
    | Fixed(Int)
    | Fr(Float)
    | MinMax(Int, Int)
    | Auto;

public type GridLayout is { ... };

GridLayout.new(columns: List<GridTrack>, rows: List<GridTrack>)
    .gap(n: Int)                  // ou .column_gap(n) / .row_gap(n)
    .compute(area: &Rect) -> List<List<Rect>>   // [ligne][colonne]
```

## Raccourcis {#shortcuts}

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

## Adaptatif {#responsive}

`Breakpoint` est un ENREGISTREMENT portant son propre seuil et son nom, et non un
type somme à quatre variantes. Les quatre seuils standards sont des CONSTANTES de module, afin qu’un
projet puisse définir les siens à côté.

```verum
public type Breakpoint is { min_width: Int, name: Text };

public const MOBILE:  Breakpoint = Breakpoint { min_width:   0, name: "mobile"  };
public const TABLET:  Breakpoint = Breakpoint { min_width:  80, name: "tablet"  };
public const DESKTOP: Breakpoint = Breakpoint { min_width: 120, name: "desktop" };
public const WIDE:    Breakpoint = Breakpoint { min_width: 160, name: "wide"    };

public fn current_breakpoint(width: Int) -> Breakpoint;
```

Seuils : `mobile < 80 ≤ tablet < 120 ≤ desktop < 160 ≤ wide` — la
dernière limite est 160, et `current_breakpoint` compare à
`min_width` en partant du plus large vers le plus étroit.
