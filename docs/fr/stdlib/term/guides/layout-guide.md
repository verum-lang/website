---
sidebar_position: 3
title: Recettes de mise en page
description: Motifs de mise en page courants résolus avec TermLayout, FlexLayout et GridLayout.
locale: "fr"
canonicalId: "stdlib/term/guides/layout-guide"
canonicalSha256: "a47a5edd6daf84e5"
slug: "/fr/docs/stdlib/term/guides/layout-guide"
status: partial
status_detail: "Guide des recettes de mise en page de core.term.layout ; core-tests/term/layout/{rect, flex, grid, responsive, shortcuts} réussissent sous l'interpréteur (partial) avec une couverture partielle dans core-tests/term/layout/constraint, tandis que la parité AOT native reste suivie séparément."
---

# Recettes de mise en page {#layout-recipes}

Dix mises en page dont vous vous servirez sans cesse.

## Démarrage rapide {#quick-start}

Découpez un rectangle de terminal 80×24 en un en-tête, un corps et un pied de page avec `TermLayout`, puis subdivisez le corps à l’aide de `FlexLayout` et `GridLayout` :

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

## En-tête / corps / pied de page {#header-body-footer}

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

Raccourci : `header_body_footer(area, 3, 1)`.

## Barre latérale + contenu principal {#sidebar-main}

```verum
let chunks = TermLayout.horizontal()
    .constraints([LayoutConstraint.Length(25), LayoutConstraint.Fill(1)])
    .split(area);
```

Raccourci : `sidebar_main(area, 25)`. Pour une barre latérale
**redimensionnable**, utilisez le widget [`Split`](../widgets/overview.md)
(`TermSplit`).

## Colonnes égales {#equal-columns}

```verum
let cols = TermLayout.horizontal()
    .constraints([
        LayoutConstraint.Fill(1), LayoutConstraint.Fill(1),
        LayoutConstraint.Fill(1), LayoutConstraint.Fill(1),
    ])
    .spacing(1)
    .split(area);
```

Raccourci : `equal_columns(area, 4)` (utilise `Fill(1)` avec un
espacement de 1 cellule ; utilisez `LayoutConstraint.Ratio(1, 4)` ou
omettez `.spacing(1)` si vous ne voulez aucun espacement).

## Boîte centrée {#centered-box}

```verum
let pop = centered(area, 60, 20);       // fenêtre 60×20 centrée dans area
```

Centrage manuel équivalent avec `FlexLayout` (combine un
`FlexLayout.column()` vertical pour fixer la hauteur et un
`FlexLayout.row()` horizontal pour la largeur) :

```verum
let rows = FlexLayout.column()
    .justify(JustifyContent.Center)
    .compute(area, &[FlexItem.new().fixed(20)]);

let centered_cols = FlexLayout.row()
    .justify(JustifyContent.Center)
    .compute(rows[0], &[FlexItem.new().fixed(60)]);
```

## Barre d'outils à centre flexible {#toolbar-with-flexible-middle}

```verum
let items = [
    FlexItem.new().fixed(10),              // boutons à gauche
    FlexItem.new().grow(1.0),              // centre — s'étend
    FlexItem.new().fixed(15),              // statut à droite
];
let rects = FlexLayout.row().gap(1).compute(area, &items);
```

## Cartes avec retour à la ligne {#wrapping-cards}

```verum
FlexLayout.row()
    .wrap(FlexWrap.Wrap)
    .justify(JustifyContent.FlexStart)
    .align_content(AlignContent.FlexStart)
    .gap(1)
    .compute(area, &cards)
```

Les cartes passent sur des rangées supplémentaires dès que l'axe
principal déborde.

## Formulaire avec colonne de libellés {#form-with-label-column}

```verum
let rows = GridLayout.new(
        [GridTrack.Fixed(12), GridTrack.Fr(1.0)],
        [GridTrack.Fixed(1), GridTrack.Fixed(1), GridTrack.Fixed(1)],
    )
    .gap(1)
    .compute(&area);

// rows[0] = [label_rect, input_rect]
```

## Tableau de bord (en-tête + cartes 2×2) {#dashboard-header-2-2-cards}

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

// grid[0][0], grid[0][1], grid[1][0], grid[1][1] sont les quatre cartes
```

## Trois colonnes adaptatives {#responsive-three-column}

```verum
mount core.term.layout.responsive.{DESKTOP, matches_breakpoint};

let panes = if !matches_breakpoint(area.width(), &DESKTOP) {
    // Moins de 120 colonnes — empiler verticalement
    TermLayout.vertical().constraints([
        LayoutConstraint.Fill(1),
        LayoutConstraint.Fill(1),
        LayoutConstraint.Fill(1),
    ]).split(area)
} else {
    // 120 colonnes et plus — côte à côte
    TermLayout.horizontal().constraints([
        LayoutConstraint.Fill(1),
        LayoutConstraint.Fill(1),
        LayoutConstraint.Fill(1),
    ]).split(area)
};
```

## Panneaux divisés redimensionnables {#resizable-split-panes}

```verum
// À l'intérieur de Widget.render(&self, area: Rect, buf: &mut Buffer) :
let split = TermSplit.horizontal()
    .min_first(15)
    .min_second(20);
let (left, div, right) = split.layout(area, &self.split_state);
split.render_divider(div, buf, &self.split_state);
self.sidebar.render(left, buf);
self.main.render(right, buf);

// Traduisez les événements dans `Model.handle_event(&self, event: Event) -> Maybe<Msg>` :
match event {
    Event.Mouse(me) => Maybe.Some(Msg.SplitMouse(me)),
    Event.Key(ke)   => Maybe.Some(Msg.SplitKey(ke)),
    _               => Maybe.None,
}

// Mutez `self.split_state` dans `Model.update(&mut self, msg: Msg) -> Command<Msg>` :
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

## Marges et marges intérieures {#margins-and-padding}

`Rect.inner(margin)` réduit les quatre côtés et `Block.padding(margin)`
applique une marge intérieure dans la bordure :

```verum
let body = Block.new().borders(Borders.ALL).inner(frame.size());
let content = body.inner(Margin.symmetric(2, 1));   // 2 cols horizontal, 1 ligne vertical
```

`Block.inner` retranche une cellule par côté bordé ainsi que tout
`Block.padding` configuré ; appeler `body.inner(...)` ajoute une marge
supplémentaire par-dessus.
