---
sidebar_position: 3
title: "API-Referenz – Layout"
description: "Rect, LayoutConstraint, TermLayout, Flex, FlexLayout, GridLayout, Responsives Layout."
locale: "de"
canonicalId: "stdlib/term/reference/api-layout"
canonicalSha256: "e520753f07b3a8a6"
slug: "/de/docs/stdlib/term/reference/api-layout"
status: partial
status_detail: "core-tests/term/layout/{rect, flex, grid, responsive, shortcuts} bestehen unter dem Interpreter (partial) neben einer Teilabdeckung in core-tests/term/layout/constraint; native AOT-Parität wird separat nachverfolgt."
---

# API-Referenz – Layout {#api-reference-layout}

Alle Typen befinden sich in `core.term.layout`. Eine angeleitete Einführung
finden Sie auf [der Konzeptseite zum Layout](../concepts/layout-system.md).

## Schnellstart {#quick-start}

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

Ein Rechteck deckt einen halboffenen Bereich von Terminalzellen ab. Erstellen
Sie es mit `Rect.new(x, y, width, height)`. Der Ursprung ist vorzeichenbehaftet
und beschreibbar. Der Konstruktor klemmt negative Dimensionen auf null ab. Lesen
Sie die Dimensionen mit `width()` und `height()`. `core.term.layout.rect`
stellt außerdem `Position` (`{ public x: Int, public y: Int }`) mit
`Position.new(x, y)`, `Position.origin()` und `distance(&other)` für die
Manhattan-Distanz bereit.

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

Verwenden Sie `LayoutConstraint` und `TermLayout` für das Terminal-Layout.
`core.term.layout` re-exportiert zusätzlich die Kurzformen `Constraint` und
`Layout`, allerdings existieren bare Namen wie `Constraint` und `Layout` auch
in anderen Stdlib-Modulen (`core.database.sqlite.native.vtabs.protocol.Constraint`, `core.mem.Layout` und
`core.math.tensor.Layout`). Wählen Sie die Teilungsachse über den Konstruktor
(`TermLayout.horizontal()` oder `TermLayout.vertical()`).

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

| Methode | Wirkung |
| --- | --- |
| `TermLayout.horizontal() -> TermLayout` | Erstellt ein horizontales Layout, das die Breite in Spalten teilt |
| `TermLayout.vertical() -> TermLayout` | Erstellt ein vertikales Layout, das die Höhe in Zeilen teilt |
| `.constraints(cs: List<LayoutConstraint>) -> TermLayout` | Legt die Größenbedingungen pro Bereich fest |
| `.margin(m: Margin) -> TermLayout` | Setzt den Außenrand vor dem Aufteilen |
| `.flex(f: Flex) -> TermLayout` | Legt den Verteilungsmodus für freien Platz fest |
| `.spacing(n: Int) -> TermLayout` | Setzt den Abstand in Zellen zwischen benachbarten Bereichen |
| `.split(&self, area: Rect) -> List<Rect>` | Löst Constraints in fünf Prioritätsdurchläufen und liefert ein `Rect` pro Constraint |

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

| Methode | Wirkung |
| --- | --- |
| `FlexLayout.row() -> FlexLayout` | Erstellt einen Zeilen-Flex-Container mit Standardausrichtung ohne Umbruch |
| `FlexLayout.column() -> FlexLayout` | Erstellt einen Spalten-Flex-Container |
| `.wrap(w: FlexWrap) -> FlexLayout` | Steuert einzeilige vs. umbrechende Flex-Zeilen |
| `.justify(j: JustifyContent) -> FlexLayout` | Verteilt verbleibenden Platz entlang der Hauptachse |
| `.align_items(a: AlignItems) -> FlexLayout` | Setzt die Standardausrichtung auf der Querachse |
| `.align_content(ac: AlignContent) -> FlexLayout` | Verteilt umgebrochene Zeilen auf der Querachse |
| `.gap(n: Int) -> FlexLayout` | Setzt den Abstand in Zellen zwischen benachbarten Elementen |
| `.compute(&self, container: Rect, items: &List<FlexItem>) -> List<Rect>` | Berechnet positionierte Rechtecke für alle Elemente |
| `FlexItem.new() -> FlexItem` | Erstellt ein Standardelement (`Auto`-Basis, `grow: 0.0`, `shrink: 1.0`) |
| `.grow(f: Float) -> FlexItem` | Setzt den Flex-Grow-Faktor |
| `.shrink(f: Float) -> FlexItem` | Setzt den Flex-Shrink-Faktor |
| `.fixed(n: Int) -> FlexItem` | Setzt `FlexBasis.Fixed(n)` |
| `.percentage(p: Int) -> FlexItem` | Setzt `FlexBasis.Percentage(p)` |
| `.min(n: Int) -> FlexItem` | Setzt die Mindestgröße auf der Hauptachse |
| `.max(n: Int) -> FlexItem` | Setzt die Maximalgröße auf der Hauptachse |
| `.align(a: AlignItems) -> FlexItem` | Überschreibt die Querachsen-Ausrichtung für dieses Element |

## Grid-Layout {#grid-layout}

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

| Methode | Wirkung |
| --- | --- |
| `GridLayout.new(columns: List<GridTrack>, rows: List<GridTrack>) -> GridLayout` | Erstellt ein Raster aus expliziten Spalten- und Zeilenspuren |
| `.column_gap(gap: Int) -> GridLayout` | Setzt den Spaltenabstand in Zellen (geklemmt auf `>= 0`) |
| `.row_gap(gap: Int) -> GridLayout` | Setzt den Zeilenabstand in Zellen (geklemmt auf `>= 0`) |
| `.gap(gap: Int) -> GridLayout` | Setzt sowohl Spalten- als auch Zeilenabstand (geklemmt auf `>= 0`) |
| `.compute(&self, area: &Rect) -> List<List<Rect>>` | Löst Spuren auf und liefert ein 2D-Raster mit Index `[Zeile][Spalte]` |

## Kurzformen {#shortcuts}

Alle Hilfsfunktionen befinden sich in `core.term.layout.shortcuts` und werden
aus `core.term.layout` re-exportiert. `equal_columns` fügt 1 Zelle Abstand
zwischen Spalten ein; `equal_rows` verwendet keinen Abstand.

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

## Responsives Layout {#responsive}

`Breakpoint` ist ein Record mit `public min_width: Int` und `public name: Text` (der `PartialEq`, `Eq`, `Clone` und `Debug` implementiert); die vier
Standardstufen sind Modulkonstanten, sodass Anwendungen eigene Breakpoints
daneben definieren können. `core.term.layout` re-exportiert `Breakpoint`,
`MOBILE`, `TABLET`, `DESKTOP`, `WIDE`, `current_breakpoint` und `responsive`;
`matches_breakpoint` und `responsive4` werden aus `core.term.layout.responsive`
importiert.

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

Schwellenwerte: `mobile < 80 ≤ tablet < 120 ≤ desktop < 160 ≤ wide` – die
breiteste Grenze liegt bei 160 Spalten, und `current_breakpoint` vergleicht von
der breitesten Stufe abwärts gegen `min_width`.
