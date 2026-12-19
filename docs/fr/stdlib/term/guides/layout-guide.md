---
sidebar_position: 3
title: Recettes de mise en page
description: "Motifs de mise en page courants résolus avec Constraint, Flex et Grid."
locale: "fr"
canonicalId: "stdlib/term/guides/layout-guide"
canonicalSha256: "c07d1af6ee2ac2da"
slug: "/fr/docs/stdlib/term/guides/layout-guide"
---

# Recettes de mise en page {#layout-recipes}

Dix mises en page dont vous aurez besoin encore et encore.

## En-tête / corps / pied de page {#header-body-footer}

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

Raccourci : `header_body_footer(area, 3, 1)`.

## Panneau latéral + zone principale {#sidebar-main}

```verum
let chunks = TermLayout.horizontal()
    .constraints([LayoutConstraint.Length(25), LayoutConstraint.Min(1)])
    .split(area);
```

Raccourci : `sidebar_main(area, 25)`. Pour un panneau latéral **redimensionnable**, utilisez le
widget [`Split`](../widgets/overview.md).

## Colonnes égales {#equal-columns}

```verum
let cols = TermLayout.horizontal()
    .constraints([
        LayoutConstraint.Ratio(1, 4), LayoutConstraint.Ratio(1, 4),
        LayoutConstraint.Ratio(1, 4), LayoutConstraint.Ratio(1, 4),
    ])
    .split(area);
```

Raccourci : `equal_columns(area, 4)`.

## Boîte centrée {#centered-box}

```verum
let pop = centered(area, 60, 20);       // fenêtre 60×20 centrée dans area
```

Mise en page manuelle équivalente avec `Flex` :

```verum
FlexLayout.row()
    .justify(JustifyContent.Center)
    .align_items(AlignItems.Center)
    .compute(area, &[FlexItem.new().fixed(60).align(AlignItems.Center)]);
```

## Barre d'outils avec milieu flexible {#toolbar-with-flexible-middle}

```verum
let items = [
    FlexItem.new().fixed(10),              // boutons de gauche
    FlexItem.new().grow(1.0),              // milieu — s'étend
    FlexItem.new().fixed(15),              // état à droite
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

Les cartes passent sur des lignes supplémentaires lorsque l'axe principal déborde.

## Formulaire avec colonne de libellés {#form-with-label-column}

```verum
let rows = GridLayout.new(
        [GridTrack.Fixed(12), GridTrack.Fr(1.0)],
        [GridTrack.Fixed(1), GridTrack.Fixed(1), GridTrack.Fixed(1)],
    )
    .gap(1)
    .compute(area);

// rows[0] = [label_rect, input_rect]
```

## Tableau de bord (en-tête + cartes 2×2) {#dashboard-header-2-2-cards}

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

// grid[0][0], grid[0][1], grid[1][0], grid[1][1] sont les quatre cartes
```

## Trois colonnes adaptatives {#responsive-three-column}

```verum
match current_breakpoint(area.width()) {
    Mobile | Tablet => {
        // Empiler verticalement
        TermLayout.vertical().constraints([
            LayoutConstraint.Min(1), LayoutConstraint.Min(1), LayoutConstraint.Min(1),
        ]).split(area)
    }
    _ => {
        // Côte à côte
        TermLayout.horizontal().constraints([
            LayoutConstraint.Ratio(1, 3), LayoutConstraint.Ratio(1, 3), LayoutConstraint.Ratio(1, 3),
        ]).split(area)
    }
}
```

## Volets divisés redimensionnables {#resizable-split-panes}

```verum
let split = TermSplit.horizontal()
    .min_first(15)
    .min_second(20);
let (left, div, right) = split.layout(area, &self.split_state);
split.render_divider(div, f.buffer, &self.split_state);
self.sidebar.render(left, f.buffer);
self.main.render(right, f.buffer);

// Dans handle_event :
if let Event.Mouse(me) = event {
    self.split_state.handle_mouse(&split, area, me);
}
if let Event.Key(ke) = event {
    self.split_state.handle_resize_key(&split, area, ke, 2);
}
```

## Marges et remplissage {#margins-and-padding}

`Rect.inner(margin)` réduit sur les quatre côtés :

```verum
let body = Block.new().borders(Borders.ALL).inner(frame.size());
let content = body.inner(Margin.new(1, 2));   // 1 ligne, 2 colonnes de marge interne
```

Les bordures de `Block` soustraient déjà une cellule par côté ; le remplissage supplémentaire s'ajoute
par-dessus.
