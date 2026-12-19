---
sidebar_position: 5
title: Mise en page
description: "Rect, Constraint, Flex, Grid — trois moteurs de mise en page complémentaires."
locale: "fr"
canonicalId: "stdlib/term/concepts/layout-system"
canonicalSha256: "b76ef80b5c4bca97"
slug: "/fr/docs/stdlib/term/concepts/layout-system"
---

# Mise en page {#layout}

`core.term.layout` fournit trois moteurs de mise en page. Ce ne sont pas des alternatives ;
chacun est l'outil adapté à une forme de problème différente. Tous trois partagent une
sortie commune — `List<Rect>` — ce qui vous permet de les combiner librement au sein d'une même
vue.

## `Rect` {#rect}

Les moteurs de mise en page produisent des rectangles en cellules de terminal et les widgets s'affichent à l'intérieur.
L'origine se trouve en haut à gauche. Augmenter `x` déplace vers la droite et augmenter
`y` déplace vers le bas. Les bords droit et inférieur sont exclusifs.

```verum
mount core.term.layout.{Margin, Rect};

fn main() {
    let content = Rect.new(0, 0, 20, 8).inner(Margin.uniform(1));
    assert_eq(content.x, 1);
    assert_eq(content.width(), 18);
    assert_eq(content.height(), 6);
}
```

## `Constraint` — découpage linéaire {#constraint-linear-splitter}

Le moteur le plus simple : découper un `Rect` le long d'un axe selon une liste de règles
de dimensionnement.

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

`Fill(n)` est la variante gloutonne : toutes les contraintes `Fill` se partagent le reste
pondéré par `n`. `Min` et `Max` bornent la taille. `Percentage(p)` prend `p/100` du
parent. `Ratio(a, b)` prend `a / (a + b)` du parent.

Utilisez `Constraint` lorsque vous avez un découpage unidimensionnel (barre d'outils / zone principale /
ligne d'état) et que vous n'avez pas besoin de retour à la ligne.

## `Flex` — CSS Flexbox niveau 1 {#flex-css-flexbox-level-1}

```mermaid
flowchart LR
    direction LR
    C[Rect conteneur] --> Items
    Items -->|flex-grow/shrink| G[Croissance]
    Items -->|flex-basis| B[Base]
    Items -->|justify-content| J[Justifié]
    Items -->|align-items| A[Aligné sur l'axe secondaire]
    A --> Out[List&lt;Rect&gt;]
```

CSS Flexbox complet :

* `FlexDirection` : `Row | RowReverse | Column | ColumnReverse`
* `FlexWrap` : `NoWrap | Wrap | WrapReverse`
* `JustifyContent` : `FlexStart | FlexEnd | Center | SpaceBetween | SpaceAround | SpaceEvenly`
* `AlignItems` / `AlignContent` : `Stretch | FlexStart | FlexEnd | Center | Baseline | SpaceBetween | SpaceAround`
* Par élément : `basis`, `grow`, `shrink`, `min_size`, `max_size`, `align_self`.

L'algorithme d'expansion/rétrécissement suit précisément la spécification CSS — les éléments qui atteignent
une borne `min_size` ou `max_size` sont figés, puis l'espace libre restant
est redistribué entre les éléments non figés jusqu'à ce que tous soient figés ou qu'il n'y ait
plus d'espace à distribuer.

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

Utilisez `Flex` pour les barres d'outils, les rangées étirées horizontalement et toute mise en page 1-D
nécessitant un contrôle de croissance par élément.

## `Grid` — CSS Grid niveau 1 {#grid-css-grid-level-1}

Pistes bidimensionnelles avec le vocabulaire complet des unités CSS :

```verum
public type GridTrack is
    | Fixed(Int)            // taille exacte
    | Fr(Float)               // fraction de l'espace restant
    | MinMax(Int, Int)      // borne_inf..borne_sup
    | Auto;                 // taille du contenu (1 par défaut)

let grid = GridLayout.new(
        [GridTrack.Fr(1.0), GridTrack.Fr(2.0), GridTrack.Fixed(20)],
        [GridTrack.Fixed(3), GridTrack.Fr(1.0)],
    )
    .gap(1);

let cells = grid.compute(frame.size());  // List<List<Rect>>, [ligne][colonne]
```

Utilisez `Grid` pour les tableaux de bord, les formulaires avec colonnes libellé/valeur et partout où
vous voulez des lignes *et* des colonnes cohérentes simultanément.

## Raccourcis {#shortcuts}

Les mises en page les plus courantes sont pré-assemblées :

```verum
mount core.term.layout.shortcuts.*;

let (header, body, footer) = header_body_footer(area, 3, 1);
let (sidebar, main)        = sidebar_main(area, 25);
let (cells)                = equal_columns(area, 4);
let (rows)                 = equal_rows(area, 3);
let centered_area          = centered(area, 60, 20);  // boîte 60×20 centrée
```

## Adaptatif {#responsive}

```verum
public fn current_breakpoint(width: Int) -> Breakpoint;
```

Retourne `Breakpoint.Mobile` (<80 colonnes), `Tablet` (<120), `Desktop` (<180),
`Wide` (≥180). Utilisez cette fonction dans `view()` pour choisir une mise en page différente selon la taille :

```verum
match current_breakpoint(area.width()) {
    Mobile | Tablet => render_stacked(frame),
    _               => render_side_by_side(frame),
}
```

Combinez avec `Subscription.interval` pour interroger les changements de taille, ou branchez-vous directement
sur `Event.Resize`.

## Choisir un moteur {#choosing-an-engine}

| Problème | Moteur |
|---|---|
| « Barre d'outils + zone principale + barre d'état » | `Constraint` |
| « Deux colonnes, la partie droite s'agrandit » | `Flex` |
| « Envelopper des cartes à N par ligne » | `Flex` avec `Wrap` |
| « Panneau gauche fixe de 30 col., droite remplit l'espace » | raccourci `sidebar_main` |
| « Tableau de bord avec ligne d'en-tête + grille de cartes » | `Constraint` + `Grid` |
| « Formulaire avec colonne de libellés et colonne de saisie » | `Grid` |
| « Panneau divisé en deux volets redimensionnables » | widget [`Split`](../widgets/overview.md) |
