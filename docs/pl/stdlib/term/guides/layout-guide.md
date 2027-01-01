---
sidebar_position: 3
title: Wzorce układu
description: Typowe wzorce układu realizowane za pomocą TermLayout, FlexLayout i GridLayout.
locale: "pl"
canonicalId: "stdlib/term/guides/layout-guide"
canonicalSha256: "a47a5edd6daf84e5"
slug: "/pl/docs/stdlib/term/guides/layout-guide"
status: partial
status_detail: "Przewodnik po wzorcach układów w core.term.layout; core-tests/term/layout/{rect, flex, grid, responsive, shortcuts} przechodzą w interpreterze (partial) obok częściowego pokrycia w core-tests/term/layout/constraint, podczas gdy parytet natywnego AOT jest śledzony osobno."
---

# Wzorce układu {#layout-recipes}

Dziesięć układów, po które będziesz sięgać wielokrotnie.

## Szybki start {#quick-start}

Podziel prostokąt terminala 80×24 na nagłówek, treść oraz stopkę za pomocą `TermLayout`, a następnie podziel dalej treść przy użyciu `FlexLayout` i `GridLayout`:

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

## Nagłówek / treść / stopka {#header-body-footer}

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

Skrót: `header_body_footer(area, 3, 1)`.

## Pasek boczny + obszar główny {#sidebar-main}

```verum
let chunks = TermLayout.horizontal()
    .constraints([LayoutConstraint.Length(25), LayoutConstraint.Fill(1)])
    .split(area);
```

Skrót: `sidebar_main(area, 25)`. Aby uzyskać pasek boczny o **zmiennym rozmiarze**, użyj
widżetu [`Split`](../widgets/overview.md) (`TermSplit`).

## Równe kolumny {#equal-columns}

```verum
let cols = TermLayout.horizontal()
    .constraints([
        LayoutConstraint.Fill(1), LayoutConstraint.Fill(1),
        LayoutConstraint.Fill(1), LayoutConstraint.Fill(1),
    ])
    .spacing(1)
    .split(area);
```

Skrót: `equal_columns(area, 4)` (używa `Fill(1)` z odstępem 1 komórki;
użyj `LayoutConstraint.Ratio(1, 4)` lub pomiń `.spacing(1)`, jeśli nie chcesz żadnej
przerwy).

## Wyśrodkowane okno {#centered-box}

```verum
let pop = centered(area, 60, 20);       // okno 60×20 wyśrodkowane w obszarze area
```

Równoważne ręczne wyśrodkowanie poziome za pomocą `FlexLayout` (połącz z
pionowym `FlexLayout.column()`, aby ograniczyć również wysokość):

```verum
let rows = FlexLayout.column()
    .justify(JustifyContent.Center)
    .compute(area, &[FlexItem.new().fixed(20)]);

let centered_cols = FlexLayout.row()
    .justify(JustifyContent.Center)
    .compute(rows[0], &[FlexItem.new().fixed(60)]);
```

## Pasek narzędzi z elastycznym środkiem {#toolbar-with-flexible-middle}

```verum
let items = [
    FlexItem.new().fixed(10),              // lewe przyciski
    FlexItem.new().grow(1.0),              // środek — rozciąga się
    FlexItem.new().fixed(15),              // prawy status
];
let rects = FlexLayout.row().gap(1).compute(area, &items);
```

## Zawijające się karty {#wrapping-cards}

```verum
FlexLayout.row()
    .wrap(FlexWrap.Wrap)
    .justify(JustifyContent.FlexStart)
    .align_content(AlignContent.FlexStart)
    .gap(1)
    .compute(area, &cards)
```

Karty zawijają się do kolejnych wierszy po przepełnieniu głównej osi.

## Formularz z kolumną etykiet {#form-with-label-column}

```verum
let rows = GridLayout.new(
        [GridTrack.Fixed(12), GridTrack.Fr(1.0)],
        [GridTrack.Fixed(1), GridTrack.Fixed(1), GridTrack.Fixed(1)],
    )
    .gap(1)
    .compute(&area);

// rows[0] = [label_rect, input_rect]
```

## Panel (nagłówek + karty 2×2) {#dashboard-header-2-2-cards}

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

// grid[0][0], grid[0][1], grid[1][0], grid[1][1] to cztery karty
```

## Responsywne trzy kolumny {#responsive-three-column}

```verum
mount core.term.layout.responsive.{DESKTOP, matches_breakpoint};

let panes = if !matches_breakpoint(area.width(), &DESKTOP) {
    // Mniej niż 120 kolumn — ułóż pionowo
    TermLayout.vertical().constraints([
        LayoutConstraint.Fill(1),
        LayoutConstraint.Fill(1),
        LayoutConstraint.Fill(1),
    ]).split(area)
} else {
    // 120 lub więcej kolumn — obok siebie
    TermLayout.horizontal().constraints([
        LayoutConstraint.Fill(1),
        LayoutConstraint.Fill(1),
        LayoutConstraint.Fill(1),
    ]).split(area)
};
```

## Panele dzielone o zmiennym rozmiarze {#resizable-split-panes}

```verum
// Wewnątrz Widget.render(&self, area: Rect, buf: &mut Buffer):
let split = TermSplit.horizontal()
    .min_first(15)
    .min_second(20);
let (left, div, right) = split.layout(area, &self.split_state);
split.render_divider(div, buf, &self.split_state);
self.sidebar.render(left, buf);
self.main.render(right, buf);

// Tłumacz zdarzenia w `Model.handle_event(&self, event: Event) -> Maybe<Msg>`:
match event {
    Event.Mouse(me) => Maybe.Some(Msg.SplitMouse(me)),
    Event.Key(ke)   => Maybe.Some(Msg.SplitKey(ke)),
    _               => Maybe.None,
}

// Mutuj `self.split_state` w `Model.update(&mut self, msg: Msg) -> Command<Msg>`:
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

## Marginesy i dopełnienie {#margins-and-padding}

`Rect.inner(margin)` zmniejsza prostokąt ze wszystkich czterech stron, a `Block.padding(margin)`
stosuje dopełnienie wewnątrz obramowania:

```verum
let body = Block.new().borders(Borders.ALL).inner(frame.size());
let content = body.inner(Margin.symmetric(2, 1));   // 2 kolumny poziomo, 1 wiersz pionowo
```

`Block.inner` odejmuje po jednej komórce dla każdej obramowanej strony oraz ewentualne skonfigurowane
`Block.padding`; wywołanie `body.inner(...)` nakłada na to dodatkowy margines.
