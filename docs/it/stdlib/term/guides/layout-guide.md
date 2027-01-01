---
sidebar_position: 3
title: Ricette di layout
description: "Pattern di layout comuni risolti con TermLayout, FlexLayout e GridLayout."
locale: "it"
canonicalId: "stdlib/term/guides/layout-guide"
canonicalSha256: "a47a5edd6daf84e5"
slug: "/it/docs/stdlib/term/guides/layout-guide"
status: partial
status_detail: "Guida alle ricette di core.term.layout; core-tests/term/layout/{rect, flex, grid, responsive, shortcuts} passano sotto l'interprete (partial) insieme a una copertura parziale in core-tests/term/layout/constraint, mentre la parità AOT nativa è tracciata separatamente."
---

# Ricette di layout {#layout-recipes}

Dieci layout a cui ricorrerai continuamente.

## Avvio rapido {#quick-start}

Suddividi un rettangolo di terminale 80×24 in un'intestazione, un corpo e un piè di pagina con `TermLayout`, poi suddividi ulteriormente il corpo usando `FlexLayout` e `GridLayout`:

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

## Intestazione / corpo / piè di pagina {#header-body-footer}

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

Scorciatoia: `header_body_footer(area, 3, 1)`.

## Barra laterale + area principale {#sidebar-main}

```verum
let chunks = TermLayout.horizontal()
    .constraints([LayoutConstraint.Length(25), LayoutConstraint.Fill(1)])
    .split(area);
```

Scorciatoia: `sidebar_main(area, 25)`. Per una barra laterale **ridimensionabile** usa il
widget [`Split`](../widgets/overview.md) (`TermSplit`).

## Colonne uguali {#equal-columns}

```verum
let cols = TermLayout.horizontal()
    .constraints([
        LayoutConstraint.Fill(1), LayoutConstraint.Fill(1),
        LayoutConstraint.Fill(1), LayoutConstraint.Fill(1),
    ])
    .spacing(1)
    .split(area);
```

Scorciatoia: `equal_columns(area, 4)` (usa `Fill(1)` con spaziatura di 1 cella;
usa `LayoutConstraint.Ratio(1, 4)` oppure ometti `.spacing(1)` se non vuoi alcun
margine tra le colonne).

## Riquadro centrato {#centered-box}

```verum
let pop = centered(area, 60, 20);       // finestra 60×20 centrata in area
```

Centratura orizzontale manuale equivalente con `FlexLayout` (combina con un
`FlexLayout.column()` verticale per vincolare anche l'altezza):

```verum
let rows = FlexLayout.column()
    .justify(JustifyContent.Center)
    .compute(area, &[FlexItem.new().fixed(20)]);

let centered_cols = FlexLayout.row()
    .justify(JustifyContent.Center)
    .compute(rows[0], &[FlexItem.new().fixed(60)]);
```

## Barra degli strumenti con parte centrale flessibile {#toolbar-with-flexible-middle}

```verum
let items = [
    FlexItem.new().fixed(10),              // pulsanti a sinistra
    FlexItem.new().grow(1.0),              // centro — si espande
    FlexItem.new().fixed(15),              // stato a destra
];
let rects = FlexLayout.row().gap(1).compute(area, &items);
```

## Schede con a capo automatico {#wrapping-cards}

```verum
FlexLayout.row()
    .wrap(FlexWrap.Wrap)
    .justify(JustifyContent.FlexStart)
    .align_content(AlignContent.FlexStart)
    .gap(1)
    .compute(area, &cards)
```

Le schede vanno a capo su righe aggiuntive quando l'asse principale trabocca.

## Modulo con colonna delle etichette {#form-with-label-column}

```verum
let rows = GridLayout.new(
        [GridTrack.Fixed(12), GridTrack.Fr(1.0)],
        [GridTrack.Fixed(1), GridTrack.Fixed(1), GridTrack.Fixed(1)],
    )
    .gap(1)
    .compute(&area);

// rows[0] = [label_rect, input_rect]
```

## Dashboard (intestazione + schede 2×2) {#dashboard-header-2-2-cards}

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

// grid[0][0], grid[0][1], grid[1][0], grid[1][1] sono le quattro schede
```

## Tre colonne reattive {#responsive-three-column}

```verum
mount core.term.layout.responsive.{DESKTOP, matches_breakpoint};

let panes = if !matches_breakpoint(area.width(), &DESKTOP) {
    // Meno di 120 colonne — impila verticalmente
    TermLayout.vertical().constraints([
        LayoutConstraint.Fill(1),
        LayoutConstraint.Fill(1),
        LayoutConstraint.Fill(1),
    ]).split(area)
} else {
    // 120 o più colonne — affiancate
    TermLayout.horizontal().constraints([
        LayoutConstraint.Fill(1),
        LayoutConstraint.Fill(1),
        LayoutConstraint.Fill(1),
    ]).split(area)
};
```

## Pannelli ridimensionabili {#resizable-split-panes}

```verum
// Dentro Widget.render(&self, area: Rect, buf: &mut Buffer):
let split = TermSplit.horizontal()
    .min_first(15)
    .min_second(20);
let (left, div, right) = split.layout(area, &self.split_state);
split.render_divider(div, buf, &self.split_state);
self.sidebar.render(left, buf);
self.main.render(right, buf);

// Traduci gli eventi in `Model.handle_event(&self, event: Event) -> Maybe<Msg>`:
match event {
    Event.Mouse(me) => Maybe.Some(Msg.SplitMouse(me)),
    Event.Key(ke)   => Maybe.Some(Msg.SplitKey(ke)),
    _               => Maybe.None,
}

// Modifica `self.split_state` in `Model.update(&mut self, msg: Msg) -> Command<Msg>`:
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

## Margini e spaziatura interna {#margins-and-padding}

`Rect.inner(margin)` restringe su tutti e quattro i lati, mentre `Block.padding(margin)`
applica la spaziatura interna dentro il bordo:

```verum
let body = Block.new().borders(Borders.ALL).inner(frame.size());
let content = body.inner(Margin.symmetric(2, 1));   // 2 colonne orizzontali, 1 riga verticale
```

`Block.inner` sottrae una cella per ciascun lato con bordo e qualsiasi `Block.padding`
configurato; chiamare `body.inner(...)` applica un margine aggiuntivo sopra di essi.
