---
sidebar_position: 3
title: Layout-Rezepte
description: "Häufige Layout-Muster gelöst mit Constraint, Flex und Grid."
locale: "de"
canonicalId: "stdlib/term/guides/layout-guide"
canonicalSha256: "c07d1af6ee2ac2da"
slug: "/de/docs/stdlib/term/guides/layout-guide"
---

# Layout-Rezepte {#layout-recipes}

Zehn Layouts, auf die Sie immer wieder zurückgreifen werden.

## Kopfzeile / Hauptbereich / Fußzeile {#header-body-footer}

```verum
let chunks = TermLayout.vertical()
    .constraints([
        LayoutConstraint.Length(3),
        LayoutConstraint.Min(1),
        LayoutConstraint.Length(1),
    ])
    .split(frame.size());

let (header, body, footer) = (chunks[0], chunks[1], chunks[2]);
```

Kurzform: `header_body_footer(area, 3, 1)`.

## Seitenleiste + Hauptbereich {#sidebar-main}

```verum
let chunks = TermLayout.horizontal()
    .constraints([LayoutConstraint.Length(25), LayoutConstraint.Min(1)])
    .split(area);
```

Kurzform: `sidebar_main(area, 25)`. Für eine **größenveränderbare**
Seitenleiste verwenden Sie das [`Split`](../widgets/overview.md)-Widget.

## Gleichmäßige Spalten {#equal-columns}

```verum
let cols = TermLayout.horizontal()
    .constraints([
        LayoutConstraint.Ratio(1, 4), LayoutConstraint.Ratio(1, 4),
        LayoutConstraint.Ratio(1, 4), LayoutConstraint.Ratio(1, 4),
    ])
    .split(area);
```

Kurzform: `equal_columns(area, 4)`.

## Zentrierte Box {#centered-box}

```verum
let pop = centered(area, 60, 20);       // 60×20-Fenster in `area` zentriert
```

Äquivalentes manuelles Layout mit `Flex`:

```verum
FlexLayout.row()
    .justify(JustifyContent.Center)
    .align_items(AlignItems.Center)
    .compute(area, &[FlexItem.new().fixed(60).align(AlignItems.Center)]);
```

## Symbolleiste mit flexibler Mitte {#toolbar-with-flexible-middle}

```verum
let items = [
    FlexItem.new().fixed(10),              // linke Schaltflächen
    FlexItem.new().grow(1.0),              // Mitte — dehnt sich aus
    FlexItem.new().fixed(15),              // rechter Status
];
let rects = FlexLayout.row().gap(1).compute(area, &items);
```

## Umbrechende Karten {#wrapping-cards}

```verum
FlexLayout.row()
    .wrap(FlexWrap.Wrap)
    .justify(JustifyContent.FlexStart)
    .align_content(AlignContent.FlexStart)
    .gap(1)
    .compute(area, &cards)
```

Karten brechen in weitere Zeilen um, sobald die Hauptachse überläuft.

## Formular mit Beschriftungsspalte {#form-with-label-column}

```verum
let rows = GridLayout.new(
        [GridTrack.Fixed(12), GridTrack.Fr(1.0)],
        [GridTrack.Fixed(1), GridTrack.Fixed(1), GridTrack.Fixed(1)],
    )
    .gap(1)
    .compute(area);

// rows[0] = [label_rect, input_rect]
```

## Dashboard (Kopfzeile + 2×2-Karten) {#dashboard-header-2-2-cards}

```verum
let page = TermLayout.vertical()
    .constraints([LayoutConstraint.Length(3), LayoutConstraint.Min(1)])
    .split(area);

let grid = GridLayout.new(
        [GridTrack.Fr(1.0), GridTrack.Fr(1.0)],
        [GridTrack.Fr(1.0), GridTrack.Fr(1.0)],
    )
    .gap(1)
    .compute(page[1]);

// grid[0][0], grid[0][1], grid[1][0], grid[1][1] sind die vier Karten
```

## Responsives Dreispalten-Layout {#responsive-three-column}

```verum
match current_breakpoint(area.width()) {
    Mobile | Tablet => {
        // Vertikal stapeln
        TermLayout.vertical().constraints([
            LayoutConstraint.Min(1), LayoutConstraint.Min(1), LayoutConstraint.Min(1),
        ]).split(area)
    }
    _ => {
        // Nebeneinander anordnen
        TermLayout.horizontal().constraints([
            LayoutConstraint.Ratio(1, 3), LayoutConstraint.Ratio(1, 3), LayoutConstraint.Ratio(1, 3),
        ]).split(area)
    }
}
```

## Größenveränderbare geteilte Bereiche {#resizable-split-panes}

```verum
let split = TermSplit.horizontal()
    .min_first(15)
    .min_second(20);
let (left, div, right) = split.layout(area, &self.split_state);
split.render_divider(div, f.buffer, &self.split_state);
self.sidebar.render(left, f.buffer);
self.main.render(right, f.buffer);

// In handle_event:
if let Event.Mouse(me) = event {
    self.split_state.handle_mouse(&split, area, me);
}
if let Event.Key(ke) = event {
    self.split_state.handle_resize_key(&split, area, ke, 2);
}
```

## Außen- und Innenabstände {#margins-and-padding}

`Rect.inner(margin)` verkleinert auf allen vier Seiten:

```verum
let body = Block.new().borders(Borders.ALL).inner(frame.size());
let content = body.inner(Margin.new(1, 2));   // 1 Zeile, 2 Spalten Innenabstand
```

Die Rahmen von `Block` ziehen bereits eine Zelle pro Seite ab; zusätzlicher
Innenabstand kommt oben drauf.
