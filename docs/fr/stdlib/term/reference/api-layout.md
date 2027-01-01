---
sidebar_position: 3
title: "Référence API — mise en page"
description: "Rect, LayoutConstraint, TermLayout, Flex, FlexLayout, GridLayout et mise en page adaptative."
locale: "fr"
canonicalId: "stdlib/term/reference/api-layout"
canonicalSha256: "e520753f07b3a8a6"
slug: "/fr/docs/stdlib/term/reference/api-layout"
status: partial
status_detail: "core-tests/term/layout/{rect, flex, grid, responsive, shortcuts} réussissent sous l'interpréteur (partial) aux côtés d'une couverture partielle dans core-tests/term/layout/constraint ; la parité AOT native est suivie séparément."
---

# Référence API — mise en page {#api-reference-layout}

Tous les types résident dans `core.term.layout`. Consultez [la page
conceptuelle du système de mise en page](../concepts/layout-system.md) pour une
présentation guidée.

## Démarrage rapide {#quick-start}

```verum
mount core.collections.list.List;
mount core.term.layout.rect.Rect;
mount core.term.layout.shortcuts.header_body_footer;
mount core.term.layout.responsive.{current_breakpoint, matches_breakpoint, DESKTOP};
mount core.term.layout.grid.{GridLayout, GridTrack};

fn main() {
    let screen = Rect.new(0, 0, 120, 30);
    assert(matches_breakpoint(screen.width(), &DESKTOP));
    assert_eq(current_breakpoint(screen.width()).name, "desktop");

    let (header, body, footer) = header_body_footer(screen, 3, 1);
    assert_eq(header.height(), 3);
    assert_eq(body.height(), 26);
    assert_eq(footer.height(), 1);

    let cols: List<GridTrack> = [GridTrack.Fixed(30), GridTrack.Fr(1.0)];
    let rows: List<GridTrack> = [GridTrack.Fr(1.0), GridTrack.Fr(1.0)];
    let cells = GridLayout.new(cols, rows).compute(&body);
    assert_eq(cells[0][0].width(), 30);
    assert_eq(cells[0][1].width(), 90);
    print("term api-layout quick start ok\n");
}
```

## `Rect` {#rect}

Un rectangle couvre un intervalle semi-ouvert de cellules de terminal.
Construisez-le avec `Rect.new(x, y, width, height)`. L'origine est signée et
modifiable. Le constructeur ramène les dimensions négatives à zéro. Lisez les
dimensions via `width()` et `height()`. `core.term.layout.rect` fournit
également `Position` (`{ public x: Int, public y: Int }`) avec
`Position.new(x, y)`, `Position.origin()` et `distance(&other)` pour la
distance de Manhattan.

```verum
mount core.term.layout.Rect;

fn main() {
    let viewport = Rect.new(-2, 3, 10, 5);
    let (left, right) = viewport.split_horizontal(4);
    assert_eq(left.width(), 4);
    assert_eq(right.x, 2);
    assert_eq(right.height(), 5);
    assert(!viewport.contains(8, 3));
}
```

| Opération | Résultat |
| --- | --- |
| `left()`, `top()` | Coordonnées de la première cellule |
| `right()`, `bottom()` | Coordonnées de fin exclusives |
| `area()`, `is_empty()` | Nombre de cellules et test d'une dimension nulle |
| `contains(x, y)`, `clamp_position(x, y)` | Teste l'appartenance ou borne une position dans les limites. Un axe vide est ramené à son origine. |
| `inner(margin)`, `centered(width, height)` | Réduit les bornes selon une marge ou centre un rectangle dont les dimensions tiennent à l'intérieur |
| `intersection(&other)`, `union(&other)` | Chevauchement ou rectangle englobant |
| `split_horizontal(at)`, `split_vertical(at)` | Deux rectangles découpés à un décalage borné depuis le bord gauche ou supérieur |

## `Margin` {#margin}

Les champs signés sont `top`, `right`, `bottom` et `left`. Utilisez
`Margin.ZERO`, `Margin.uniform(n)`, `Margin.horizontal(n)`, `Margin.vertical(n)`
ou `Margin.symmetric(horizontal, vertical)`. Les méthodes `total_horizontal()`
et `total_vertical()` additionnent les côtés correspondants.

## `LayoutConstraint` {#layoutconstraint}

Utilisez `LayoutConstraint` et `TermLayout` pour la mise en page de terminal.
`core.term.layout` réexporte également les alias courts `Constraint` et
`Layout`, bien que les noms nus `Constraint` et `Layout` existent aussi dans
d'autres modules de la bibliothèque standard (`core.database.sqlite.native.vtabs.protocol.Constraint`,
`core.mem.Layout` et `core.math.tensor.Layout`). Choisissez l'axe de découpage
via le constructeur (`TermLayout.horizontal()` ou `TermLayout.vertical()`).

```verum
public type LayoutConstraint is
    | Length(Int)
    | Min(Int)
    | Max(Int)
    | Percentage(Int)
    | Ratio(Int, Int)
    | Fill(Int);

public type Direction is Horizontal | Vertical;

public type Flex is Start | Center | End | SpaceBetween | SpaceAround;

public type TermLayout is {
    direction: Direction,
    constraints: List<LayoutConstraint>,
    margin: Margin,
    flex: Flex,
    spacing: Int,
};
```

| Méthode | Effet |
| --- | --- |
| `TermLayout.horizontal() -> TermLayout` | Crée une mise en page horizontale divisant la largeur en colonnes |
| `TermLayout.vertical() -> TermLayout` | Crée une mise en page verticale divisant la hauteur en lignes |
| `.constraints(cs: List<LayoutConstraint>) -> TermLayout` | Définit les contraintes de taille par panneau |
| `.margin(m: Margin) -> TermLayout` | Définit la marge extérieure avant découpage |
| `.flex(f: Flex) -> TermLayout` | Définit le mode de répartition de l'espace libre |
| `.spacing(n: Int) -> TermLayout` | Définit l'espacement en cellules entre panneaux adjacents |
| `.split(&self, area: Rect) -> List<Rect>` | Résout les contraintes en cinq passes de priorité et renvoie un `Rect` par contrainte |

## Mise en page Flex {#flex-layout}

```verum
public type FlexLayout is {
    direction: FlexDirection,
    wrap: FlexWrap,
    justify_content: JustifyContent,
    align_items: AlignItems,
    align_content: AlignContent,
    gap: Int,
};

public type FlexDirection is Row | RowReverse | Column | ColumnReverse;
public type FlexWrap is NoWrap | Wrap | WrapReverse;

public type JustifyContent is
    | FlexStart | FlexEnd | Center
    | SpaceBetween | SpaceAround | SpaceEvenly;

public type AlignItems is Stretch | FlexStart | FlexEnd | Center | Baseline;
public type AlignContent is FlexStart | FlexEnd | Center | Stretch | SpaceBetween | SpaceAround;

public type FlexBasis is Auto | Fixed(Int) | Percentage(Int);

public type FlexItem is {
    basis: FlexBasis,
    grow: Float,
    shrink: Float,
    min_size: Maybe<Int>,
    max_size: Maybe<Int>,
    align_self: Maybe<AlignItems>,
};
```

| Méthode | Effet |
| --- | --- |
| `FlexLayout.row() -> FlexLayout` | Crée un conteneur flex en ligne avec alignement par défaut sans retour à la ligne |
| `FlexLayout.column() -> FlexLayout` | Crée un conteneur flex en colonne |
| `.wrap(w: FlexWrap) -> FlexLayout` | Contrôle l'affichage sur une ligne ou avec retour à la ligne |
| `.justify(j: JustifyContent) -> FlexLayout` | Répartit l'espace restant le long de l'axe principal |
| `.align_items(a: AlignItems) -> FlexLayout` | Définit l'alignement par défaut sur l'axe secondaire |
| `.align_content(ac: AlignContent) -> FlexLayout` | Répartit les lignes enveloppées le long de l'axe secondaire |
| `.gap(n: Int) -> FlexLayout` | Définit l'écart en cellules entre éléments adjacents |
| `.compute(&self, container: Rect, items: &List<FlexItem>) -> List<Rect>` | Calcule les rectangles positionnés pour tous les éléments |
| `FlexItem.new() -> FlexItem` | Crée un élément par défaut (base `Auto`, `grow: 0.0`, `shrink: 1.0`) |
| `.grow(f: Float) -> FlexItem` | Définit le poids de croissance flex |
| `.shrink(f: Float) -> FlexItem` | Définit le poids de rétrécissement flex |
| `.fixed(n: Int) -> FlexItem` | Définit `FlexBasis.Fixed(n)` |
| `.percentage(p: Int) -> FlexItem` | Définit `FlexBasis.Percentage(p)` |
| `.min(n: Int) -> FlexItem` | Définit la taille minimale sur l'axe principal |
| `.max(n: Int) -> FlexItem` | Définit la taille maximale sur l'axe principal |
| `.align(a: AlignItems) -> FlexItem` | Remplace l'alignement sur l'axe secondaire pour cet élément |

## Mise en page Grid {#grid-layout}

```verum
public type GridTrack is
    | Fixed(Int)
    | Fr(Float)
    | MinMax(Int, Int)
    | Auto;

public type GridLayout is {
    columns: List<GridTrack>,
    rows: List<GridTrack>,
    column_gap: Int,
    row_gap: Int,
};
```

| Méthode | Effet |
| --- | --- |
| `GridLayout.new(columns: List<GridTrack>, rows: List<GridTrack>) -> GridLayout` | Crée une grille à partir de pistes explicites de colonnes et de lignes |
| `.column_gap(gap: Int) -> GridLayout` | Définit l'écart en cellules entre colonnes (borné à `>= 0`) |
| `.row_gap(gap: Int) -> GridLayout` | Définit l'écart en cellules entre lignes (borné à `>= 0`) |
| `.gap(gap: Int) -> GridLayout` | Définit les deux écarts de colonnes et de lignes (bornés à `>= 0`) |
| `.compute(&self, area: &Rect) -> List<List<Rect>>` | Résout les pistes et renvoie une grille 2D indexée par `[ligne][colonne]` |

## Raccourcis {#shortcuts}

Toutes les fonctions utilitaires vivent dans `core.term.layout.shortcuts` et
sont réexportées depuis `core.term.layout`. `equal_columns` applique un
espacement d'une cellule entre colonnes ; `equal_rows` n'ajoute aucun
espacement.

```verum
mount core.term.layout.shortcuts.*;

public fn header_body_footer(area: Rect, header_h: Int, footer_h: Int) -> (Rect, Rect, Rect);
public fn sidebar_main(area: Rect, sidebar_width: Int) -> (Rect, Rect);
public fn centered(area: Rect, width: Int, height: Int) -> Rect;
public fn equal_columns(area: Rect, n: Int) -> List<Rect>;
public fn equal_rows(area: Rect, n: Int) -> List<Rect>;
public fn percentage_split(area: Rect, percentages: &List<Int>) -> List<Rect>;
public fn percentage_rows(area: Rect, percentages: &List<Int>) -> List<Rect>;
```

## Mise en page adaptative {#responsive}

`Breakpoint` est un enregistrement portant `public min_width: Int` et `public name: Text` (implémentant `PartialEq`, `Eq`, `Clone` et `Debug`), et
les quatre paliers standard sont des constantes de module afin que les
applications puissent définir leurs propres points de rupture à côté.
`core.term.layout` réexporte `Breakpoint`, `MOBILE`, `TABLET`, `DESKTOP`,
`WIDE`, `current_breakpoint` et `responsive` ; `matches_breakpoint` et
`responsive4` s'importent depuis `core.term.layout.responsive`.

```verum
public type Breakpoint is { public min_width: Int, public name: Text };

public const MOBILE:  Breakpoint = Breakpoint { min_width:   0, name: "mobile"  };
public const TABLET:  Breakpoint = Breakpoint { min_width:  80, name: "tablet"  };
public const DESKTOP: Breakpoint = Breakpoint { min_width: 120, name: "desktop" };
public const WIDE:    Breakpoint = Breakpoint { min_width: 160, name: "wide"    };

public fn current_breakpoint(width: Int) -> Breakpoint;
public fn matches_breakpoint(width: Int, bp: &Breakpoint) -> Bool;
public fn responsive<T>(width: Int, mobile: T, tablet: T, desktop: T) -> T;
public fn responsive4<T>(width: Int, mobile: T, tablet: T, desktop: T, wide: T) -> T;
```

Seuils : `mobile < 80 ≤ tablet < 120 ≤ desktop < 160 ≤ wide` — la borne la plus
large est 160 colonnes, et `current_breakpoint` compare `min_width` du palier
le plus large au plus étroit.
