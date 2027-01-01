---
sidebar_position: 5
title: Layout
description: "Rect, LayoutConstraint, FlexLayout, GridLayout — drei komplementäre Layout-Engines."
locale: "de"
canonicalId: "stdlib/term/concepts/layout-system"
canonicalSha256: "98913873425fff36"
slug: "/de/docs/stdlib/term/concepts/layout-system"
status: partial
status_detail: "Konzeptleitfaden zu core.term.layout; core-tests/term/layout/{rect, flex, grid, responsive, shortcuts} bestehen unter dem Interpreter (partial) neben einer Teilabdeckung in core-tests/term/layout/constraint, während native AOT-Parität separat nachverfolgt wird."
---

# Layout {#layout}

`core.term.layout` liefert drei Layout-Engines. Sie sind keine
Alternativen; jede ist das richtige Werkzeug für eine andere
Problemform. Alle drei geben `Rect`-Bereiche aus (`List<Rect>` bei
`TermLayout` und `FlexLayout`, `List<List<Rect>>` bei `GridLayout`),
sodass Sie sie innerhalb einer einzigen Ansicht frei verschachteln und
mischen können.

## Schnellstart {#quick-start}

```verum
mount core.collections.list.List;
mount core.term.layout.rect.{Margin, Rect};
mount core.term.layout.flex.{FlexLayout, FlexItem};
mount core.term.layout.grid.{GridLayout, GridTrack};

fn main() {
    let screen = Rect.new(0, 0, 80, 24).inner(Margin.uniform(1));
    assert_eq(screen.width(), 78);
    assert_eq(screen.height(), 22);

    // 1D-Zeilenlayout mit fester Seitenleiste + wachsendem Hauptbereich.
    let flex_items: List<FlexItem> = [FlexItem.new().fixed(20), FlexItem.new().grow(1.0)];
    let panes = FlexLayout.row().gap(2).compute(screen, &flex_items);
    assert_eq(panes[0].width(), 20);
    assert_eq(panes[1].width(), 56);

    // 2D-Raster innerhalb des Hauptbereichs.
    let cols: List<GridTrack> = [GridTrack.Fr(1.0), GridTrack.Fr(1.0)];
    let rows: List<GridTrack> = [GridTrack.Fixed(4), GridTrack.Auto];
    let cells = GridLayout.new(cols, rows).gap(2).compute(&panes[1]);
    assert_eq(cells.len(), 2);
    assert_eq(cells[0][0].width(), 27);
    assert_eq(cells[1][0].height(), 16);
    print("term layout quick start ok\n");
}
```

## `Rect` {#rect}

Layout-Engines erzeugen Rechtecke in Terminalzellen, in denen Widgets
zeichnen. Der Ursprung liegt oben links. Steigendes `x` bewegt sich nach
rechts, steigendes `y` nach unten. Rechter und unterer Rand sind
exklusiv.

```verum
mount core.term.layout.{Margin, Rect};

fn main() {
    let content = Rect.new(0, 0, 20, 8).inner(Margin.uniform(1));
    assert_eq(content.x, 1);
    assert_eq(content.width(), 18);
    assert_eq(content.height(), 6);
}
```

## `Constraint` — linearer Teiler {#constraint-linear-splitter}

Die einfachste Engine: teilt ein `Rect` entlang einer Achse anhand einer
Liste von Größenregeln. `core.term.layout` definiert `LayoutConstraint`
und `TermLayout` und re-exportiert sie zusätzlich unter den Kurzformen
`Constraint` und `Layout`.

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

Der Solver löst Constraints in fünf Greedy-Durchläufen in
Prioritätsreihenfolge: `Length` → `Min`/`Max` → `Percentage` → `Ratio` →
`Fill`.

- `Length(n)` beansprucht exakt `n` Zellen (begrenzt auf den verbleibenden Raum).
- `Min(n)` garantiert mindestens `n` Zellen, und `Max(n)` deckelt bei `n` Zellen.
- `Percentage(p)` nimmt `p / 100` des verfügbaren Raums (auf `0..100` und den Rest geklemmt).
- `Ratio(num, den)` nimmt `num / den` des nach früheren Durchläufen verbleibenden Raums.
- `Fill(w)` ist die gierige Variante: Alle `Fill`-Constraints teilen sich den Rest gewichtet nach `w`, wobei ein eventueller Rundungsrest dem letzten `Fill`-Eintrag zufällt.

Nutzen Sie `TermLayout` für eindimensionale Aufteilungen (Werkzeugleiste
/ Hauptbereich / Statuszeile), wenn kein Umbruch erforderlich ist.

## `Flex` — CSS Flexbox Level 1 {#flex-css-flexbox-level-1}

```mermaid
flowchart LR
    direction LR
    C["Rect des Containers"] --> Items["Elemente"]
    Items -->|flex-grow/shrink| G["Wachsen und Schrumpfen"]
    Items -->|flex-basis| B["Basisgröße"]
    Items -->|justify-content| J["Auf der Hauptachse"]
    Items -->|align-items| A["Auf der Querachse"]
    A --> Out["List&lt;Rect&gt;"]
```

Vollständiges CSS Flexbox:

* `FlexDirection`: `Row | RowReverse | Column | ColumnReverse`
* `FlexWrap`: `NoWrap | Wrap | WrapReverse`
* `JustifyContent`: `FlexStart | FlexEnd | Center | SpaceBetween | SpaceAround | SpaceEvenly`
* `AlignItems`: `Stretch | FlexStart | FlexEnd | Center | Baseline`
* `AlignContent`: `FlexStart | FlexEnd | Center | Stretch | SpaceBetween | SpaceAround`
* `FlexBasis`: `Auto | Fixed(Int) | Percentage(Int)`
* Builder-Methoden pro `FlexItem`: `.fixed(n)`, `.percentage(p)`, `.grow(g)`, `.shrink(s)`, `.min(n)`, `.max(n)`, `.align(alignment)`.

Der Grow/Shrink-Algorithmus folgt der CSS-Spezifikation — Elemente, die
an eine `min_size`- oder `max_size`-Grenze stoßen, werden eingefroren,
und der verbleibende freie Platz wird neu auf die nicht eingefrorenen
Elemente verteilt, bis alle eingefroren sind oder kein Platz mehr zu
verteilen bleibt.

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

Nutzen Sie `FlexLayout` für Werkzeugleisten, horizontal gestreckte
Zeilen, umbrechende Kartenraster und jedes 1D-Layout mit individueller
Wachstumssteuerung.

## `Grid` — CSS Grid Level 1 {#grid-css-grid-level-1}

Zweidimensionale Spuren mit CSS-artiger Track-Größenbestimmung:

```verum
public type GridTrack is
    | Fixed(Int)            // exakte Zellenzahl
    | Fr(Float)             // anteiliger Restraum
    | MinMax(Int, Int)      // minimale und maximale Zellenzahl
    | Auto;                 // wird im Layout wie Fr(1.0) behandelt

let grid = GridLayout.new(
        [GridTrack.Fr(1.0), GridTrack.Fr(2.0), GridTrack.Fixed(20)],
        [GridTrack.Fixed(3), GridTrack.Fr(1.0)],
    )
    .gap(1);

let area = frame.size();
let cells = grid.compute(&area);  // List<List<Rect>>, [row][col]
```

Nutzen Sie `GridLayout` (mit `.gap(n)`, `.column_gap(n)` oder
`.row_gap(n)`) für Dashboards, Formulare mit Beschriftungs- und
Eingabespalten sowie überall dort, wo konsistente Zeilen *und* Spalten
gleichzeitig benötigt werden.

## Kurzformen {#shortcuts}

Die häufigsten Layouts sind in `core.term.layout.shortcuts` vorbereitet:

```verum
mount core.term.layout.shortcuts.*;

let (header, body, footer) = header_body_footer(area, 3, 1);
let (sidebar, main)        = sidebar_main(area, 25);
let cols                   = equal_columns(area, 4);
let rows                   = equal_rows(area, 3);
let centered_area          = centered(area, 60, 20);  // 60×20-Box zentriert
```

Für prozentuale Aufteilungen stehen außerdem `percentage_split(area, &pcts)`
und `percentage_rows(area, &pcts)` bereit.

## Responsives Layout {#responsive}

`core.term.layout.responsive` definiert `Breakpoint` als Record mit vier
Standard-Breitenschwellen: `MOBILE` (`0..79` Spalten), `TABLET`
(`80..119` Spalten), `DESKTOP` (`120..159` Spalten) und `WIDE` (`160+`
Spalten).

```verum
mount core.term.layout.responsive.{
    Breakpoint, MOBILE, TABLET, DESKTOP, WIDE,
    current_breakpoint, matches_breakpoint, responsive,
};

public fn current_breakpoint(width: Int) -> Breakpoint;
public fn matches_breakpoint(width: Int, bp: &Breakpoint) -> Bool;
```

Nutzen Sie `matches_breakpoint` oder `responsive` in `view()`, um je
nach Terminalbreite ein anderes Layout zu wählen:

```verum
if !matches_breakpoint(area.width(), &DESKTOP) {
    render_stacked(frame);
} else {
    render_side_by_side(frame);
}
```

Reagieren Sie über `Event.Resize(ResizeEvent)` auf Größenänderungen des
Terminals oder nutzen Sie `Subscription.Interval`
(`core.term.app.subscription.interval`) für periodische Aktualisierungen.

## Wahl der passenden Engine {#choosing-a-layout-engine}

| Aufgabe | Engine |
|---|---|
| „Werkzeugleiste + Hauptbereich + Statuszeile“ | `TermLayout` (`LayoutConstraint`) |
| „Zwei Spalten, rechte Seite wächst“ | `FlexLayout` |
| „Karten auf N pro Zeile umbrechen“ | `FlexLayout` mit `FlexWrap.Wrap` |
| „Linke Leiste fest 30 Spalten, rechts füllt“ | Kurzform `sidebar_main` |
| „Dashboard mit Kopfzeile + Kartenraster“ | `TermLayout` + `GridLayout` |
| „Formular mit Beschriftungs- und Eingabespalte“ | `GridLayout` |
| „Größenveränderliche Zweiteilung“ | [`Split`](../widgets/overview.md)-Widget (`TermSplit`) |
