---
sidebar_position: 3
title: "API-Referenz – Layout"
description: "Rect, LayoutConstraint, TermLayout, Flex, FlexLayout, GridLayout, Responsives Layout."
locale: "de"
canonicalId: "stdlib/term/reference/api-layout"
canonicalSha256: "5584a32f65edce21"
slug: "/de/docs/stdlib/term/reference/api-layout"
---

# API-Referenz – Layout {#api-reference-layout}

Alle Typen befinden sich in `core.term.layout`. Eine angeleitete Einführung
finden Sie auf [der Konzeptseite zum Layout](../concepts/layout-system.md).

## `Rect` {#rect}

Ein Rechteck deckt einen halboffenen Bereich von Terminalzellen ab. Erstellen
Sie es mit `Rect.new(x, y, width, height)`. Der Ursprung ist vorzeichenbehaftet
und beschreibbar. Der Konstruktor klemmt negative Dimensionen auf null ab. Lesen
Sie die Dimensionen mit `width()` und `height()`.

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

| Operation | Ergebnis |
| --- | --- |
| `left()`, `top()` | Koordinaten der ersten Zelle |
| `right()`, `bottom()` | Exklusive Endkoordinaten |
| `area()`, `is_empty()` | Zellanzahl und ob eine der Dimensionen null ist |
| `contains(x, y)`, `clamp_position(x, y)` | Zugehörigkeit prüfen oder Position auf die Grenzen abklemmen. Eine leere Achse klemmt auf ihren Ursprung ab. |
| `inner(margin)`, `centered(width, height)` | Grenzen einrücken oder ein Rechteck zentrieren, dessen Dimensionen hineinpassen |
| `intersection(&other)`, `union(&other)` | Überlappung oder umschließendes Rechteck |
| `split_horizontal(at)`, `split_vertical(at)` | Zwei Rechtecke, geteilt an einem abgeklemmten Versatz vom linken oder oberen Rand |

## `Margin` {#margin}

Die vorzeichenbehafteten Felder sind `top`, `right`, `bottom` und `left`.
Verwenden Sie `Margin.ZERO`, `Margin.uniform(n)`, `Margin.horizontal(n)`,
`Margin.vertical(n)` oder `Margin.symmetric(horizontal, vertical)`. Die Methoden
`total_horizontal()` und `total_vertical()` summieren die entsprechenden Seiten.

## `LayoutConstraint` {#layoutconstraint}

Verwenden Sie `LayoutConstraint` für das Terminal-Layout.
`core.database.Constraint` ist ein separater Typ.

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

// Aus core/term/layout/constraint.vr. Der Typ heißt `TermLayout`, nicht
// `Layout` — `Layout` ist an zwei anderen Stellen in der Stdlib belegt
// (`core/math/tensor.vr` definiert es als Alias auf `TensorLayout`, und
// `core/mem/allocator.vr` deklariert ein eigenes), und ein bloßes `Layout`
// würde hier zu einem dieser Typen aufgelöst werden.
//
// Die Richtung wird über den KONSTRUKTOR gewählt, daher gibt es keinen
// `.direction(...)`-Builder.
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

## Flex-Layout {#flex-layout}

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

## Grid-Layout {#grid-layout}

```verum
public type GridTrack is
    | Fixed(Int)
    | Fr(Float)
    | MinMax(Int, Int)
    | Auto;

public type GridLayout is { ... };

GridLayout.new(columns: List<GridTrack>, rows: List<GridTrack>)
    .gap(n: Int)                  // oder .column_gap(n) / .row_gap(n)
    .compute(area: &Rect) -> List<List<Rect>>   // [Zeile][Spalte]
```

## Kurzformen {#shortcuts}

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

## Responsives Layout {#responsive}

`Breakpoint` ist ein RECORD, der seinen eigenen Schwellenwert und Namen trägt,
kein viervariantiger Summentyp. Die vier Standardwerte sind Modul-KONSTANTEN,
sodass ein Projekt daneben eigene definieren kann.

```verum
public type Breakpoint is { min_width: Int, name: Text };

public const MOBILE:  Breakpoint = Breakpoint { min_width:   0, name: "mobile"  };
public const TABLET:  Breakpoint = Breakpoint { min_width:  80, name: "tablet"  };
public const DESKTOP: Breakpoint = Breakpoint { min_width: 120, name: "desktop" };
public const WIDE:    Breakpoint = Breakpoint { min_width: 160, name: "wide"    };

public fn current_breakpoint(width: Int) -> Breakpoint;
```

Schwellenwerte: `mobile < 80 ≤ tablet < 120 ≤ desktop < 160 ≤ wide` – die
letzte Grenze liegt bei 160, und `current_breakpoint` vergleicht von der
breitesten Stufe abwärts gegen `min_width`.
