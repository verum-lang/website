---
sidebar_position: 3
title: Layout-Rezepte
description: "Häufige Layout-Muster gelöst mit TermLayout, FlexLayout und GridLayout."
locale: "de"
canonicalId: "stdlib/term/guides/layout-guide"
canonicalSha256: "a47a5edd6daf84e5"
slug: "/de/docs/stdlib/term/guides/layout-guide"
status: partial
status_detail: "Leitfaden zu Layout-Rezepten für core.term.layout; core-tests/term/layout/{rect, flex, grid, responsive, shortcuts} bestehen unter dem Interpreter (partial) neben partieller Abdeckung in core-tests/term/layout/constraint, während die native AOT-Parität gesondert verfolgt wird."
---

# Layout-Rezepte {#layout-recipes}

Zehn Layouts, zu denen Sie immer wieder greifen werden.

## Schnellstart {#quick-start}

Teilen Sie ein 80×24-Terminal-Rechteck mit `TermLayout` in Kopfzeile, Hauptbereich und Fußzeile auf und unterteilen Sie den Hauptbereich anschließend mit `FlexLayout` und `GridLayout`:

```verum
mount core.collections.list.List;
mount core.term.layout.{
    LayoutConstraint, Rect, TermLayout,
    FlexLayout, FlexItem, GridLayout, GridTrack,
};

fn main() {
    let area = Rect.new(0, 0, 80, 24);
    let chunks = TermLayout.vertical()
        .constraints([
            LayoutConstraint.Length(3),
            LayoutConstraint.Fill(1),
            LayoutConstraint.Length(1),
        ])
        .split(area);
    assert_eq(chunks[0].height(), 3);
    assert_eq(chunks[1].height(), 20);
    assert_eq(chunks[2].height(), 1);

    let items: List<FlexItem> = [FlexItem.new().fixed(20), FlexItem.new().grow(1.0)];
    let panes = FlexLayout.row().gap(2).compute(chunks[1], &items);
    assert_eq(panes[0].width(), 20);
    assert_eq(panes[1].width(), 58);

    let cols: List<GridTrack> = [GridTrack.Fr(1.0), GridTrack.Fr(1.0)];
    let rows: List<GridTrack> = [GridTrack.Fr(1.0), GridTrack.Fr(1.0)];
    let cards = GridLayout.new(cols, rows).compute(&panes[1]);
    assert_eq(cards[0][0].width(), 29);
    print(f"term layout ok: {chunks[0].height()}+{chunks[1].height()}+{chunks[2].height()}\n");
}
```

## Kopfzeile / Hauptbereich / Fußzeile {#header-body-footer}

```verum
let chunks = TermLayout.vertical()
    .constraints([
        LayoutConstraint.Length(3),
        LayoutConstraint.Fill(1),
        LayoutConstraint.Length(1),
    ])
    .split(frame.size());

let (header, body, footer) = (chunks[0], chunks[1], chunks[2]);
```

Kurzform: `header_body_footer(area, 3, 1)`.

## Seitenleiste + Hauptbereich {#sidebar-main}

```verum
let chunks = TermLayout.horizontal()
    .constraints([LayoutConstraint.Length(25), LayoutConstraint.Fill(1)])
    .split(area);
```

Kurzform: `sidebar_main(area, 25)`. Für eine **größenveränderliche**
Seitenleiste nutzen Sie das [`Split`](../widgets/overview.md)-Widget
(`TermSplit`).

## Gleichbreite Spalten {#equal-columns}

```verum
let cols = TermLayout.horizontal()
    .constraints([
        LayoutConstraint.Fill(1), LayoutConstraint.Fill(1),
        LayoutConstraint.Fill(1), LayoutConstraint.Fill(1),
    ])
    .spacing(1)
    .split(area);
```

Kurzform: `equal_columns(area, 4)` (verwendet `Fill(1)` mit 1 Zelle
Abstand; nutzen Sie `LayoutConstraint.Ratio(1, 4)` oder lassen Sie
`.spacing(1)` weg, wenn kein Abstand gewünscht ist).

## Zentrierte Box {#centered-box}

```verum
let pop = centered(area, 60, 20);       // 60×20-Fenster zentriert in area
```

Entsprechende manuelle Zentrierung mit `FlexLayout` (kombiniert ein
vertikales `FlexLayout.column()` für die Höhe mit einem horizontalen
`FlexLayout.row()` für die Breite):

```verum
let rows = FlexLayout.column()
    .justify(JustifyContent.Center)
    .compute(area, &[FlexItem.new().fixed(20)]);

let centered_cols = FlexLayout.row()
    .justify(JustifyContent.Center)
    .compute(rows[0], &[FlexItem.new().fixed(60)]);
```

## Werkzeugleiste mit flexibler Mitte {#toolbar-with-flexible-middle}

```verum
let items = [
    FlexItem.new().fixed(10),              // linke Schaltflächen
    FlexItem.new().grow(1.0),              // Mitte — wächst mit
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

Karten brechen auf weitere Zeilen um, sobald die Hauptachse überläuft.

## Formular mit Beschriftungsspalte {#form-with-label-column}

```verum
let rows = GridLayout.new(
        [GridTrack.Fixed(12), GridTrack.Fr(1.0)],
        [GridTrack.Fixed(1), GridTrack.Fixed(1), GridTrack.Fixed(1)],
    )
    .gap(1)
    .compute(&area);

// rows[0] = [label_rect, input_rect]
```

## Dashboard (Kopfzeile + 2×2-Karten) {#dashboard-header-2-2-cards}

```verum
let page = TermLayout.vertical()
    .constraints([LayoutConstraint.Length(3), LayoutConstraint.Fill(1)])
    .split(area);

let grid = GridLayout.new(
        [GridTrack.Fr(1.0), GridTrack.Fr(1.0)],
        [GridTrack.Fr(1.0), GridTrack.Fr(1.0)],
    )
    .gap(1)
    .compute(&page[1]);

// grid[0][0], grid[0][1], grid[1][0], grid[1][1] sind die vier Karten
```

## Responsives Dreispalten-Layout {#responsive-three-column}

```verum
mount core.term.layout.responsive.{DESKTOP, matches_breakpoint};

let panes = if !matches_breakpoint(area.width(), &DESKTOP) {
    // Schmaler als 120 Spalten — vertikal stapeln
    TermLayout.vertical().constraints([
        LayoutConstraint.Fill(1),
        LayoutConstraint.Fill(1),
        LayoutConstraint.Fill(1),
    ]).split(area)
} else {
    // Ab 120 Spalten — nebeneinander
    TermLayout.horizontal().constraints([
        LayoutConstraint.Fill(1),
        LayoutConstraint.Fill(1),
        LayoutConstraint.Fill(1),
    ]).split(area)
};
```

## Größenveränderliche Split-Bereiche {#resizable-split-panes}

```verum
// Innerhalb von Widget.render(&self, area: Rect, buf: &mut Buffer):
let split = TermSplit.horizontal()
    .min_first(15)
    .min_second(20);
let (left, div, right) = split.layout(area, &self.split_state);
split.render_divider(div, buf, &self.split_state);
self.sidebar.render(left, buf);
self.main.render(right, buf);

// Ereignisse in `Model.handle_event(&self, event: Event) -> Maybe<Msg>` übersetzen:
match event {
    Event.Mouse(me) => Maybe.Some(Msg.SplitMouse(me)),
    Event.Key(ke)   => Maybe.Some(Msg.SplitKey(ke)),
    _               => Maybe.None,
}

// `self.split_state` in `Model.update(&mut self, msg: Msg) -> Command<Msg>` mutieren:
match msg {
    Msg.SplitMouse(me) => {
        self.split_state.handle_mouse(&split, area, me);
        none()
    }
    Msg.SplitKey(ke) => {
        self.split_state.handle_resize_key(&split, area, ke, 2);
        none()
    }
    _ => none(),
}
```

## Außen- und Innenabstände {#margins-and-padding}

`Rect.inner(margin)` verkleinert auf allen vier Seiten, und
`Block.padding(margin)` wendet Innenabstand innerhalb des Rahmens an:

```verum
let body = Block.new().borders(Borders.ALL).inner(frame.size());
let content = body.inner(Margin.symmetric(2, 1));   // 2 Spalten horizontal, 1 Zeile vertikal
```

`Block.inner` zieht bereits eine Zelle pro gerahmter Seite sowie ein
konfiguriertes `Block.padding` ab; `body.inner(...)` fügt zusätzlichen
Abstand darüber hinaus hinzu.
