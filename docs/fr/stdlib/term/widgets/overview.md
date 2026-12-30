---
sidebar_position: 1
title: "Catalogue des widgets"
description: "Tous les widgets intégrés en un coup d'œil, accompagnés d'un exemple minimal pour chacun."
locale: "fr"
canonicalId: "stdlib/term/widgets/overview"
canonicalSha256: "24daee6c05b0ee70"
slug: "/fr/docs/stdlib/term/widgets/overview"
status: partial
status_detail: "Catalogue des 19 widgets intégrés dans core.term.widget ; 18 suites de widgets sur 19 réussissent sous l'interpréteur dans core-tests/term/widget/*, tandis que widget/canvas reste non vérifié et la parité AOT native est suivie séparément."
---

# Catalogue des widgets {#widget-catalogue}

`core.term.widget` fournit dix-neuf widgets composables. Dix-huit implémentent `Widget` (sans état) ou `StatefulWidget` (avec un type associé `State`) ; `TermSplit` calcule les rectangles des panneaux via `layout` et dessine son séparateur via `render_divider`. Quatre types disposent également d’alias courts réexportés dans `core.term.widget` et `core.term` : `TextSpan` (`Span`), `TableRow` (`Row`), `TermGauge` (`Gauge`) et `TermSplit` (`Split`).

## Démarrage rapide {#quick-start}

Combinez un cadre `Block` arrondi et un `Paragraph` stylé et effectuez leur rendu dans un `Buffer` sans tête :

```verum
mount core.term.layout.{Rect};
mount core.term.render.{Buffer};
mount core.term.style.{Color, Style};
mount core.term.widget.{Block, BorderType, Borders, Line, Paragraph, Widget};

fn main() {
    let panel = Block.new()
        .title(" Logs ")
        .borders(Borders.ALL)
        .border_type(BorderType.Rounded)
        .style(Style.new().fg(Color.Cyan));
    let para = Paragraph.new()
        .text([Line.raw("First line"), Line.styled("Second", Style.new().bold())])
        .block(panel);
    let mut buf = Buffer.new(30, 6);
    para.render(Rect.new(0, 0, 30, 6), &mut buf);
    assert_eq(buf.height(), 6);
    print("term widget overview ok");
}
```

## Conteneurs et encadrement {#containers-framing}

### `Block` {#block}
Bordure + titre + marge intérieure, le widget d’encadrement universel.

```verum
Block.new()
    .title(" Logs ")
    .borders(Borders.ALL)
    .border_type(BorderType.Rounded)
    .style(Style.new().fg(Color.Cyan))
```

Pour une bordure personnalisée, passez `BorderType.Custom { chars }` à `border_type`. Construisez `chars` comme un enregistrement `BorderChars` avec un glyphe pour chaque côté (`top`, `bottom`, `left`, `right`) et chaque coin (`top_left`, `top_right`, `bottom_left`, `bottom_right`).

### `Split` {#split}
Deux panneaux séparés par un diviseur interactif (horizontal ou vertical). Le dimensionnement des panneaux réside dans `SplitState` (`SplitState.ratio` ou `SplitState.fixed`).

```verum
let state = SplitState.ratio(0.3);
let (left, div, right) = TermSplit.horizontal().layout(area, &state);
TermSplit.horizontal().render_divider(div, buf, &state);
```

## Texte {#text}

### `Paragraph` {#paragraph}
Texte multiligne stylé avec retour à la ligne `NoWrap`, `CharWrap` ou `WordWrap`.

```verum
Paragraph.new()
    .text([Line.raw("First line"), Line.styled("Second", Style.new().bold())])
    .wrap(Wrap.WordWrap)          // NoWrap | WordWrap | CharWrap
    .alignment(Alignment.Center)
```

## Listes et tableaux {#lists-tables}

À l’intérieur de `Model.view(&self, frame: &mut Frame)`, effectuez le rendu des widgets à état avec `frame.render_stateful_widget(widget, area, &mut state)` (ou effectuez le rendu directement dans un `&mut Buffer` autonome dans les tests unitaires et pipelines personnalisés, ou encore empruntez `frame.buffer_mut()` pour des auxiliaires tels que `TermSplit.render_divider`).

### `SelectableList` {#selectablelist}
Liste défilante à sélection unique. `new` et `highlight_symbol` prennent des valeurs possédées (`List<Line>` et `Text`).

```verum
SelectableList.new(items)
    .block(Block.new().title("Files"))
    .highlight_style(Style.new().reversed())
    .highlight_symbol("> ")
    .render(area, &mut buf, &mut state);
```

### `Table` {#table}
Lignes structurées avec largeurs `LayoutConstraint` par colonne. Les largeurs sont un argument du constructeur — il n’existe pas de méthode `.widths(…)` — et le type de ligne est `TableRow` (réexporté sous le nom `Row`).

```verum
Table.new(rows, [LayoutConstraint.Percentage(40),
                 LayoutConstraint.Percentage(60)])
    .header(TableRow.new(["Name", "Value"]))
    .highlight_spacing(HighlightSpacing.WhenSelected)
    .render(area, &mut buf, &mut state);
```

### `Tree<T>` {#tree}
Éléments imbriqués avec dépliage/repliage, connecteurs et sélection par chemin.

```verum
Tree.new(items)
    .highlight_style(Style.new().bg(Color.Blue).fg(Color.White))
    .highlight_symbol("> ")
    .render(area, &mut buf, &mut state);
```

## Saisie {#input}

### `TextInput` {#textinput}
Éditeur monoligne avec sélection, annulation/rétablissement, presse-papiers, curseur par graphèmes et raccourcis Emacs.

```verum
TextInput.new()
    .block(Block.new().title("Search"))
    .placeholder("type here…")
    .render(area, &mut buf, &mut state);
```

### `TextArea` {#textarea}
Éditeur multiligne avec stockage en tableau de lignes, numéros de ligne et expansion des tabulations.

```verum
TextArea.new()
    .line_numbers(true)
    .wrap(WrapMode.NoWrap)
    .render(area, &mut buf, &mut state);
```

### `Dropdown<T>` {#dropdown}
Widget de sélection avec recherche incrémentale facultative.

```verum
Dropdown.new(items, |x| x.name.clone())
    .searchable(true)
    .max_visible(8)
    .render(area, &mut buf, &mut state);
```

### `Menu` {#menu}
Menu vertical avec sous-menus, raccourcis, entrées désactivées et séparateurs.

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
Fenêtre modale dotée de boutons.

```verum
Dialog.new("Save changes?")
    .buttons([DialogButton.new("Save"), DialogButton.new("Discard"), DialogButton.new("Cancel")])
```

## Progression et retours {#progress-feedback}

### `Gauge` {#gauge}
Barre de progression fluide (8 niveaux sous-cellulaires ▏▎▍▌▋▊▉█). `TermGauge` est réexporté sous le nom `Gauge` et accepte `.percent(Int)` ou `.ratio(Float)`.

```verum
TermGauge.new().percent(state.progress).style(Style.new().fg(Color.Green))
```

### `Spinner` {#spinner}
Animation image par image (`dots`, `line`, `moon`, `earth`, `arrows`, `blocks`, ainsi que `SpinnerFrames.dots_pulse()` via `Spinner.new`).

```verum
Spinner.dots().label_text("Loading…").render(area, &mut buf, &mut state);
```

### `Notification` {#notification}
Notification toast avec sévérité `NotificationLevel` (`Info`, `Warning`, `Error`, `Success`).

```verum
Notification.success("Saved!").title("IO").width(40).render(area, buf);
```

### `Scrollbar` {#scrollbar}
Barre de défilement fine (verticale ou horizontale).

```verum
// Orientation picks the constructor; there is no `Scrollbar.new`, and
// `ScrollbarOrientation` has two variants — Vertical and Horizontal.
Scrollbar.vertical()
    .render(area, &mut buf, &mut state);
```

## Graphiques {#charts}

### `Sparkline` {#sparkline}
Histogramme compact utilisant des blocs Unicode à 8 niveaux.

```verum
Sparkline.new(data).bar_style(Style.new().fg(Color.Yellow))
```

### `BarChart` {#barchart}
Barres groupées avec étiquettes et valeurs par barre, à la verticale ou à l’horizontale.

```verum
BarChart.new(groups).bar_width(4).group_gap(2).direction(Direction.Vertical)
```

### `Canvas` {#canvas}
Une cellule Braille contient 2×4 points, une cellule demi-bloc contient 1×2 pixels et une cellule bloc contient un pixel. Les deux extrémités de chaque intervalle de coordonnées du monde sont visibles. Le x minimal correspond au pixel le plus à gauche et le y minimal au pixel le plus bas. Les segments incluent leurs deux extrémités.

```verum
let node = Heap.new(LineShape.new(-2.0, 10.0, 2.0, 20.0, Color.Green));
Canvas.new().mode(CanvasMode.Block).x_bounds(-2.0, 2.0).y_bounds(10.0, 20.0)
    .paint(node as Heap<dyn Shape>)
```

Dans l’interpréteur VBC, libérer un canevas qui possède une forme peut signaler `typed destruction lacks a concrete owned declaration` lors de la destruction de la forme.

## Navigation {#navigation}

### `Tabs` {#tabs}
Barre d’onglets sur une seule ligne avec séparateurs.

```verum
Tabs.new(["Overview", "Metrics", "Logs"]).select(1).divider(" | ")
```

---

Pour les signatures complètes des constructeurs, méthodes de configuration et méthodes d’état de chaque widget, consultez la [référence API — widgets](../reference/api-widgets).
