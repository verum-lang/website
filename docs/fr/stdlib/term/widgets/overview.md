---
sidebar_position: 1
title: "Catalogue des widgets"
description: "Tous les widgets intégrés en un coup d’œil, avec un exemple minimal pour chacun."
locale: "fr"
canonicalId: "stdlib/term/widgets/overview"
canonicalSha256: "69944f94c036de82"
slug: "/fr/docs/stdlib/term/widgets/overview"
---

# Catalogue des widgets {#widget-catalogue}

`core.term.widget` fournit vingt widgets composables. Chacun implémente
`Widget` (sans état) ou `StatefulWidget` (avec un type `State` associé).
Chaque widget accepte un `Style` et un encadrement `Block` optionnel.

## Conteneurs et cadrage {#containers-framing}

### `Block` {#block}
Bordure + titre + marge intérieure, le widget d’encadrement universel.

```verum
Block.new()
    .title(" Logs ")
    .borders(Borders.ALL)
    .border_type(BorderType.Rounded)
    .style(Style.new().fg(Color.Cyan))
```

Pour une bordure personnalisée, passez `BorderType.Custom { chars }` à
`border_type`. Construisez `chars` comme un enregistrement `BorderChars` avec un glyphe pour chaque
bord (`top`, `bottom`, `left`, `right`) et chaque coin (`top_left`,
`top_right`, `bottom_left`, `bottom_right`).

### `Split` {#split}
Deux panneaux avec un séparateur interactif (horizontal ou vertical).

```verum
let (left, div, right) = TermSplit.horizontal().ratio(0.3).layout(area, &state);
TermSplit.horizontal().render_divider(div, buf, &state);
```

## Texte {#text}

### `Paragraph` {#paragraph}
Texte multiligne stylé avec `NoWrap`, `CharWrap` ou `WordWrap`.

```verum
Paragraph.new()
    .text([Line.raw("First line"), Line.styled("Second", Style.new().bold())])
    .wrap(Wrap.WordWrap)          // NoWrap | WordWrap | CharWrap
    .alignment(Alignment.Center)
```

## Listes et tableaux {#lists-tables}

### `SelectableList` {#selectablelist}
Liste défilante à sélection unique.

```verum
SelectableList.new(&items)
    .block(Block.new().title("Files"))
    .highlight_style(Style.new().reversed())
    .highlight_symbol(&"> ")
    .render(area, f.buffer, &mut state);
```

### `Table` {#table}
Lignes structurées avec des largeurs `LayoutConstraint` par colonne. Les largeurs sont
un argument du CONSTRUCTEUR — il n’y a pas de méthode `.widths(…)` — et le type
de ligne est `TableRow`.

```verum
Table.new(rows, [LayoutConstraint.Percentage(40),
                 LayoutConstraint.Percentage(60)])
    .header(TableRow.new(["Name", "Value"]))
    .highlight_spacing(HighlightSpacing.WhenSelected)
    .render(area, f.buffer, &mut state);
```

### `Tree<T>` {#tree}
Éléments imbriqués avec déploiement/repliement, connecteurs et sélection par chemin.

```verum
Tree.new(items)
    .highlight_style(Style.new().bg(Color.Blue).fg(Color.White))
    .highlight_symbol(&"> ")
    .render(area, f.buffer, &mut state);
```

## Saisie {#input}

### `TextInput` {#textinput}
Éditeur monoligne avec sélection, annuler/rétablir, presse-papiers, curseur par graphèmes et
raccourcis Emacs.

```verum
TextInput.new()
    .block(Block.new().title("Search"))
    .placeholder("type here…")
    .render(area, f.buffer, &mut state);
```

### `TextArea` {#textarea}
Éditeur multiligne avec stockage en tableau de lignes, numéros de ligne et expansion des tabulations.

```verum
TextArea.new()
    .line_numbers(true)
    .wrap(WrapMode.NoWrap)
    .render(area, f.buffer, &mut state);
```

### `Dropdown<T>` {#dropdown}
Widget de sélection avec recherche incrémentale optionnelle.

```verum
Dropdown.new(items, |x| x.name.clone())
    .searchable(true)
    .max_visible(8)
    .render(area, f.buffer, &mut state);
```

### `Menu` {#menu}
Menu vertical avec sous-menus, raccourcis, éléments désactivés et séparateurs.

```verum
Menu.new([
    MenuItem.new("New").shortcut("Ctrl+N"),
    MenuItem.new("Open").shortcut("Ctrl+O"),
    MenuItem.separator(),
    MenuItem.new("Export").submenu([
        MenuItem.new("JSON"),
        MenuItem.new("CSV"),
    ]),
])
```

### `Dialog` {#dialog}
Fenêtre modale avec boutons.

```verum
Dialog.new("Save changes?")
    .buttons([DialogButton.new("Save"), DialogButton.new("Discard"), DialogButton.new("Cancel")])
```

## Progression et retour d’état {#progress-feedback}

### `Gauge` {#gauge}
Barre de progression fluide (8 niveaux sous-cellulaires ▏▎▍▌▋▊▉█).

```verum
TermGauge.new().percent(state.progress).style(Style.new().fg(Color.Green))
```

### `Spinner` {#spinner}
Animation par images (`dots`, `line`, `moon`, `earth`, `arrows`, `blocks`).

```verum
Spinner.dots().label_text("Loading…").render(area, f.buffer, &mut state);
```

### `Notification` {#notification}
Toast avec niveau (`Info`, `Warning`, `Error`, `Success`).

```verum
Notification.success("Saved!").title("IO").width(40).render(area, buf);
```

### `Scrollbar` {#scrollbar}
Indicateur de défilement fin (vertical ou horizontal).

```verum
// L’orientation choisit le CONSTRUCTEUR ; il n’y a pas de `Scrollbar.new`, et
// `ScrollbarOrientation` possède deux variantes — Vertical et Horizontal.
Scrollbar.vertical()
    .render(area, f.buffer, &mut state);
```

## Graphiques {#charts}

### `Sparkline` {#sparkline}
Graphique à barres compact utilisant des blocs Unicode à 8 niveaux.

```verum
Sparkline.new(data).bar_style(Style.new().fg(Color.Yellow))
```

### `BarChart` {#barchart}
Barres groupées avec étiquettes et valeurs par barre, verticales ou horizontales.

```verum
BarChart.new(groups).bar_width(4).group_gap(2).direction(Direction.Vertical)
```

### `Canvas` {#canvas}
Une cellule Braille contient 2×4 points, une cellule demi-bloc contient 1×2 pixels et une
cellule bloc contient un pixel. Les deux extrémités de chaque intervalle de coordonnées du monde sont
visibles. Le minimum en x correspond au pixel le plus à gauche et le minimum en y correspond au
pixel le plus bas. Les lignes incluent les deux extrémités.

```verum
let node = Heap.new(LineShape.new(-2.0, 10.0, 2.0, 20.0, Color.Green));
Canvas.new().mode(CanvasMode.Block).x_bounds(-2.0, 2.0).y_bounds(10.0, 20.0)
    .paint(node as Heap<dyn Shape>)
```

Dans l’interpréteur VBC (Verum Bytecode), la libération d’un canevas qui possède une forme peut signaler
`typed destruction lacks a concrete owned declaration` lorsque la forme est
détruite.

## Navigation {#navigation}

### `Tabs` {#tabs}
Barre d’onglets sur une seule ligne avec séparateurs.

```verum
Tabs.new(["Overview", "Metrics", "Logs"]).select(1).divider(" | ")
```

---

Chaque widget est documenté en profondeur sous `reference/` avec l’API complète
et au moins un exemple de code illustrant le rendu. Consultez les pages
individuelles pour les mises en garde (gestion des graphèmes larges, cas limites lors du redimensionnement, etc.)
avant de passer en production.
