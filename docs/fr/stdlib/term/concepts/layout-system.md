---
sidebar_position: 5
title: Mise en page
description: Rect, LayoutConstraint, FlexLayout, GridLayout — trois moteurs de mise en page complémentaires.
locale: "fr"
canonicalId: "stdlib/term/concepts/layout-system"
canonicalSha256: "98913873425fff36"
slug: "/fr/docs/stdlib/term/concepts/layout-system"
status: partial
status_detail: "Guide conceptuel de core.term.layout ; core-tests/term/layout/{rect, flex, grid, responsive, shortcuts} réussissent sous l'interpréteur (partial) aux côtés d'une couverture partielle dans core-tests/term/layout/constraint, tandis que la parité AOT native est suivie séparément."
---

# Mise en page {#layout}

`core.term.layout` fournit trois moteurs de mise en page. Ils ne se
remplacent pas ; chacun répond à une forme de problème différente. Tous
trois produisent des zones `Rect` (`List<Rect>` pour `TermLayout` et
`FlexLayout`, `List<List<Rect>>` pour `GridLayout`), ce qui vous permet
de les imbriquer et de les combiner librement dans une même vue.

## Démarrage rapide {#quick-start}

```verum
mount core.collections.list.List;
mount core.term.layout.rect.{Margin, Rect};
mount core.term.layout.flex.{FlexLayout, FlexItem};
mount core.term.layout.grid.{GridLayout, GridTrack};

fn main() {
    let screen = Rect.new(0, 0, 80, 24).inner(Margin.uniform(1));
    assert_eq(screen.width(), 78);
    assert_eq(screen.height(), 22);

    // Mise en page en ligne 1D avec barre latérale fixe + panneau principal extensible.
    let flex_items: List<FlexItem> = [FlexItem.new().fixed(20), FlexItem.new().grow(1.0)];
    let panes = FlexLayout.row().gap(2).compute(screen, &flex_items);
    assert_eq(panes[0].width(), 20);
    assert_eq(panes[1].width(), 56);

    // Grille 2D à l'intérieur du panneau principal.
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

Les moteurs de mise en page produisent des rectangles en cellules de
terminal dans lesquels les widgets se dessinent. L'origine est en haut à
gauche. Augmenter `x` déplace vers la droite et augmenter `y` vers le
bas. Les bords droit et inférieur sont exclusifs.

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

Le moteur le plus simple : découpe un `Rect` selon un axe à partir d'une
liste de règles de taille. `core.term.layout` définit `LayoutConstraint`
et `TermLayout` et les réexporte également sous les alias courts
`Constraint` et `Layout`.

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

Le solveur résout les contraintes en cinq passes gloutonnes par ordre de
priorité : `Length` → `Min`/`Max` → `Percentage` → `Ratio` → `Fill`.

- `Length(n)` alloue exactement `n` cellules (borné à l'espace restant).
- `Min(n)` garantit au moins `n` cellules et `Max(n)` plafonne à `n` cellules.
- `Percentage(p)` prend `p / 100` de l'espace disponible (borné à `0..100` et au reste).
- `Ratio(num, den)` prend `num / den` de l'espace restant après les passes précédentes.
- `Fill(w)` est la variante gloutonne : toutes les contraintes `Fill` se partagent l'espace restant pondéré par `w`, tout reste d'arrondi étant attribué à la dernière entrée `Fill`.

Utilisez `TermLayout` pour un découpage unidimensionnel (barre d'outils
/ contenu / barre d'état) sans passage à la ligne.

## `Flex` — CSS Flexbox Niveau 1 {#flex-css-flexbox-level-1}

```mermaid
flowchart LR
    direction LR
    C["Rect du conteneur"] --> Items["Éléments"]
    Items -->|flex-grow/shrink| G["Agrandissement et réduction"]
    Items -->|flex-basis| B["Taille de base"]
    Items -->|justify-content| J["Sur l’axe principal"]
    Items -->|align-items| A["Sur l’axe transversal"]
    A --> Out["List&lt;Rect&gt;"]
```

CSS Flexbox complet :

* `FlexDirection` : `Row | RowReverse | Column | ColumnReverse`
* `FlexWrap` : `NoWrap | Wrap | WrapReverse`
* `JustifyContent` : `FlexStart | FlexEnd | Center | SpaceBetween | SpaceAround | SpaceEvenly`
* `AlignItems` : `Stretch | FlexStart | FlexEnd | Center | Baseline`
* `AlignContent` : `FlexStart | FlexEnd | Center | Stretch | SpaceBetween | SpaceAround`
* `FlexBasis` : `Auto | Fixed(Int) | Percentage(Int)`
* Constructeurs par élément sur `FlexItem` : `.fixed(n)`, `.percentage(p)`, `.grow(g)`, `.shrink(s)`, `.min(n)`, `.max(n)`, `.align(alignment)`.

L'algorithme d'extension et de rétrécissement suit la spécification CSS :
les éléments qui atteignent une borne `min_size` ou `max_size` sont
figés, puis l'espace libre restant est redistribué aux éléments non
figés jusqu'à ce que tous soient figés ou qu'il ne reste plus d'espace à
répartir.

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

Utilisez `FlexLayout` pour les barres d'outils, les lignes étirées
horizontalement, les grilles de cartes avec retour à la ligne et toute
mise en page 1D nécessitant un contrôle fin de croissance par élément.

## `Grid` — CSS Grid Niveau 1 {#grid-css-grid-level-1}

Pistes bidimensionnelles avec dimensionnement à la CSS :

```verum
public type GridTrack is
    | Fixed(Int)            // nombre exact de cellules
    | Fr(Float)             // fraction de l'espace restant
    | MinMax(Int, Int)      // nombre minimal et maximal de cellules
    | Auto;                 // traité comme Fr(1.0) lors du calcul

let grid = GridLayout.new(
        [GridTrack.Fr(1.0), GridTrack.Fr(2.0), GridTrack.Fixed(20)],
        [GridTrack.Fixed(3), GridTrack.Fr(1.0)],
    )
    .gap(1);

let area = frame.size();
let cells = grid.compute(&area);  // List<List<Rect>>, [row][col]
```

Utilisez `GridLayout` (avec `.gap(n)`, `.column_gap(n)` ou
`.row_gap(n)`) pour les tableaux de bord, les formulaires avec colonnes
libellé/champ et partout où vous souhaitez des lignes *et* colonnes
cohérentes simultanément.

## Raccourcis {#shortcuts}

Les mises en page les plus courantes sont prêtes à l'emploi dans
`core.term.layout.shortcuts` :

```verum
mount core.term.layout.shortcuts.*;

let (header, body, footer) = header_body_footer(area, 3, 1);
let (sidebar, main)        = sidebar_main(area, 25);
let cols                   = equal_columns(area, 4);
let rows                   = equal_rows(area, 3);
let centered_area          = centered(area, 60, 20);  // boîte 60×20 centrée
```

`percentage_split(area, &pcts)` et `percentage_rows(area, &pcts)` sont
également fournis pour les découpages en pourcentages.

## Mise en page adaptative {#responsive}

`core.term.layout.responsive` définit `Breakpoint` comme un
enregistrement avec quatre seuils de largeur standard : `MOBILE`
(`0..79` colonnes), `TABLET` (`80..119` colonnes), `DESKTOP` (`120..159`
colonnes) et `WIDE` (`160+` colonnes).

```verum
mount core.term.layout.responsive.{
    Breakpoint, MOBILE, TABLET, DESKTOP, WIDE,
    current_breakpoint, matches_breakpoint, responsive,
};

public fn current_breakpoint(width: Int) -> Breakpoint;
public fn matches_breakpoint(width: Int, bp: &Breakpoint) -> Bool;
```

Utilisez `matches_breakpoint` ou `responsive` dans `view()` pour choisir
une disposition différente selon la largeur du terminal :

```verum
if !matches_breakpoint(area.width(), &DESKTOP) {
    render_stacked(frame);
} else {
    render_side_by_side(frame);
}
```

Réagissez aux redimensionnements du terminal via
`Event.Resize(ResizeEvent)` ou utilisez `Subscription.Interval`
(`core.term.app.subscription.interval`) pour des mises à jour
périodiques.

## Choisir un moteur {#choosing-a-layout-engine}

| Problème | Moteur |
|---|---|
| « Barre d'outils + contenu + barre d'état » | `TermLayout` (`LayoutConstraint`) |
| « Deux colonnes, le côté droit s'étend » | `FlexLayout` |
| « Retour à la ligne des cartes à N par rangée » | `FlexLayout` avec `FlexWrap.Wrap` |
| « Panneau gauche fixe 30 cols, droite remplit » | Raccourci `sidebar_main` |
| « Tableau de bord avec en-tête + grille de cartes » | `TermLayout` + `GridLayout` |
| « Formulaire avec colonne libellé et colonne saisie » | `GridLayout` |
| « Séparation redimensionnable à deux panneaux » | Widget [`Split`](../widgets/overview.md) (`TermSplit`) |
