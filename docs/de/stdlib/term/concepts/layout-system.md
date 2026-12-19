---
sidebar_position: 5
title: Layout
description: "Rect, Constraint, Flex, Grid — drei komplementäre Layout-Engines."
locale: "de"
canonicalId: "stdlib/term/concepts/layout-system"
canonicalSha256: "b76ef80b5c4bca97"
slug: "/de/docs/stdlib/term/concepts/layout-system"
---

# Layout {#layout}

`core.term.layout` liefert drei Layout-Engines mit. Sie sind keine
Alternativen zueinander; jede ist das richtige Werkzeug für eine andere Art von
Problem. Alle drei teilen sich eine gemeinsame Ausgabe — `List<Rect>` — sodass
Sie sie innerhalb einer einzigen View frei mischen können.

## `Rect` {#rect}

Layout-Engines erzeugen Rechtecke in Terminalzellen, und Widgets rendern
innerhalb dieser Rechtecke. Der Ursprung liegt oben links. Steigendes `x` bewegt
sich nach rechts, steigendes `y` nach unten. Der rechte und der untere Rand
sind exklusiv.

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

Die einfachste Engine: teilt ein `Rect` entlang einer Achse anhand einer Liste
von Größenregeln auf.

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

`Fill(n)` ist die gierige Variante: Alle `Fill`-Constraints teilen sich den
Restplatz gewichtet nach `n`. `Min` und `Max` begrenzen (clampen).
`Percentage(p)` nimmt `p/100` des übergeordneten Bereichs ein. `Ratio(a, b)`
nimmt `a / (a + b)` des übergeordneten Bereichs ein.

Nutzen Sie `Constraint`, wenn Sie eine eindimensionale Aufteilung
(Symbolleiste / Hauptbereich / Statuszeile) haben und keinen Umbruch benötigen.

## `Flex` — CSS Flexbox Level 1 {#flex-css-flexbox-level-1}

```mermaid
flowchart LR
    direction LR
    C["Container-Rect"] --> Items
    Items -->|flex-grow/shrink| G["Wachsen"]
    Items -->|flex-basis| B["Basis"]
    Items -->|justify-content| J["Ausgerichtet (Hauptachse)"]
    Items -->|align-items| A["Ausgerichtet (Querachse)"]
    A --> Out["List&lt;Rect&gt;"]
```

Vollständiges CSS Flexbox:

* `FlexDirection`: `Row | RowReverse | Column | ColumnReverse`
* `FlexWrap`: `NoWrap | Wrap | WrapReverse`
* `JustifyContent`: `FlexStart | FlexEnd | Center | SpaceBetween | SpaceAround | SpaceEvenly`
* `AlignItems` / `AlignContent`: `Stretch | FlexStart | FlexEnd | Center | Baseline | SpaceBetween | SpaceAround`
* Pro Element: `basis`, `grow`, `shrink`, `min_size`, `max_size`, `align_self`.

Der Grow-/Shrink-Algorithmus folgt exakt der CSS-Spezifikation — Elemente, die
eine `min_size`- oder `max_size`-Grenze erreichen, werden eingefroren, danach
wird der verbleibende freie Raum auf die nicht eingefrorenen Elemente
umverteilt, bis alle eingefroren sind oder kein weiterer Raum zu verteilen ist.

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

Nutzen Sie `Flex` für Symbolleisten, horizontal gestreckte Zeilen und jedes
1D-Layout, das eine Steuerung des Wachstums pro Element erfordert.

## `Grid` — CSS Grid Level 1 {#grid-css-grid-level-1}

Zweidimensionale Tracks mit dem vollständigen CSS-Einheitenvokabular:

```verum
public type GridTrack is
    | Fixed(Int)            // exakte Größe
    | Fr(Float)             // anteiliger Restplatz
    | MinMax(Int, Int)      // Untergrenze..Obergrenze
    | Auto;                 // Inhaltsgröße (Fallback 1)

let grid = GridLayout.new(
        [GridTrack.Fr(1.0), GridTrack.Fr(2.0), GridTrack.Fixed(20)],
        [GridTrack.Fixed(3), GridTrack.Fr(1.0)],
    )
    .gap(1);

let cells = grid.compute(frame.size());  // List<List<Rect>>, [row][col]
```

Nutzen Sie `Grid` für Dashboards, Formulare mit Beschriftungs-/Wertspalten und
überall dort, wo Sie konsistente Zeilen *und* Spalten gleichzeitig wünschen.

## Kurzformen {#shortcuts}

Die gebräuchlichsten Layouts sind bereits vorgefertigt:

```verum
mount core.term.layout.shortcuts.*;

let (header, body, footer) = header_body_footer(area, 3, 1);
let (sidebar, main)        = sidebar_main(area, 25);
let (cells)                = equal_columns(area, 4);
let (rows)                 = equal_rows(area, 3);
let centered_area          = centered(area, 60, 20);  // 60×20-Box in der Mitte
```

## Responsives Layout {#responsive}

```verum
public fn current_breakpoint(width: Int) -> Breakpoint;
```

Gibt `Breakpoint.Mobile` (<80 Spalten), `Tablet` (<120), `Desktop` (<180) oder
`Wide` (≥180) zurück. Nutzen Sie dies in `view()`, um je nach Größe ein anderes
Layout zu wählen:

```verum
match current_breakpoint(area.width()) {
    Mobile | Tablet => render_stacked(frame),
    _               => render_side_by_side(frame),
}
```

Kombinieren Sie dies mit `Subscription.interval`, um Größenänderungen
abzufragen, oder hängen Sie sich direkt an `Event.Resize`.

## Eine Engine auswählen {#choosing-an-engine}

| Anwendungsfall | Engine |
|---|---|
| „Symbolleiste + Hauptbereich + Statusleiste“ | `Constraint` |
| „Zwei Spalten, rechte Seite wächst“ | `Flex` |
| „Karten auf N pro Zeile umbrechen“ | `Flex` mit `Wrap` |
| „Linker Bereich fest 30 Spalten, rechter füllt“ | Kurzform `sidebar_main` |
| „Dashboard mit Kopfzeile + Kartenraster“ | `Constraint` + `Grid` |
| „Formular mit Beschriftungs- und Eingabespalte“ | `Grid` |
| „Größenveränderbare Zweiteilung“ | [`Split`](../widgets/overview.md)-Widget |
