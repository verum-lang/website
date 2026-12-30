---
sidebar_position: 1
title: "Référence API — widgets"
description: "Référence complète des signatures de tous les widgets de core.term.widget."
locale: "fr"
canonicalId: "stdlib/term/reference/api-widgets"
canonicalSha256: "8cef2bd2f2e751ec"
slug: "/fr/docs/stdlib/term/reference/api-widgets"
status: partial
status_detail: "18 widgets intégrés sur 19 réussissent sous l'interpréteur dans core-tests/term/widget/{barchart, block, dialog, dropdown, gauge, input, list, menu, notification, paragraph, scrollbar, sparkline, spinner, split, table, tabs, textarea, tree} ; widget/canvas reste non vérifié et la parité AOT native est suivie séparément."
---

# Référence API — widgets {#api-reference-widgets}

Toutes les 19 structures de widgets ainsi que leurs types d'état résident dans
`core.term.widget` et sont réexportées à la fois depuis `core.term.widget.*` et
depuis le module racine `core.term.*`. Quatre types utilisent des alias plus
courts dans ces réexports tout en conservant leur nom complet dans leurs
sous-modules feuilles : `TextSpan` (`Span`), `TableRow` (`Row`), `TermGauge`
(`Gauge`) et `TermSplit` (`Split`). Les types de configuration associés
référencés ci-dessous (`BorderChars`, `ScrollbarOrientation`, `CanvasMode`,
`Marker`, `Shape`, `SparkDirection`, `BarSet`, `Pos`) sont exportés depuis
`core.term.widget` plutôt que depuis `core.term`. `core.term.app` exporte
le framework d'application (`Model`, `Command`, `Subscription`, invites,
accessibilité) plutôt que les widgets. Cette page constitue une référence
condensée ; pour des explications guidées, consultez le
[catalogue des widgets](../widgets/overview.md).

## Démarrage rapide {#quick-start}

Calculez le rectangle intérieur d’un `Block` et effectuez le rendu d’un `Paragraph` encadré dans un `Buffer` hors écran :

```verum
mount core.term.layout.{Rect};
mount core.term.render.{Buffer};
mount core.term.style.{Style};
mount core.term.widget.{Alignment, Block, Borders, Line, Paragraph, Widget};

fn main() {
    let block = Block.new()
        .title("Status")
        .title_alignment(Alignment.Center)
        .borders(Borders.ALL);
    let inner = block.inner(Rect.new(0, 0, 20, 5));
    assert_eq(inner.width(), 18);
    assert_eq(inner.height(), 3);
    let para = Paragraph.new()
        .text([Line.raw("Ready")])
        .block(block)
        .style(Style.new());
    let mut buf = Buffer.new(20, 5);
    para.render(Rect.new(0, 0, 20, 5), &mut buf);
    assert_eq(buf.width(), 20);
    print(f"term widgets ok: inner={inner.width()}x{inner.height()}");
}
```

## Protocoles {#protocols}

```verum
public type Widget is protocol {
    fn render(&self, area: Rect, buf: &mut Buffer);
};

public type StatefulWidget is protocol {
    type State;
    fn render(self, area: Rect, buf: &mut Buffer, state: &mut Self.State);
};

public type Styled is protocol {
    fn style(self, style: Style) -> Self;
};
```

## `Block` {#block}

`Block` implémente `Widget` et `Styled`. Les méthodes de construction consomment
`self` par valeur et retournent `Block` ; `inner` emprunte `&self`.

```verum
public type BorderType is
    | None
    | Plain
    | Rounded
    | Double
    | Thick
    | Custom { public chars: BorderChars };

public type Alignment is Left | Center | Right;
```

| Méthode | Effet |
| --- | --- |
| `Block.new() -> Block` | Crée un bloc avec `Borders.NONE`, `BorderType.Rounded`, `Alignment.Left` et `Margin.ZERO` |
| `.title(self, title: Text) -> Block` | Définit le titre de la bordure supérieure |
| `.title_alignment(self, align: Alignment) -> Block` | Aligne le titre (`Left`, `Center`, `Right`) |
| `.borders(self, borders: Borders) -> Block` | Sélectionne les côtés de bordure (`NONE`, `TOP`, `RIGHT`, `BOTTOM`, `LEFT`, `ALL` ou `.union(other)`) |
| `.border_type(self, bt: BorderType) -> Block` | Sélectionne les glyphes de ligne de bordure (`None`, `Plain`, `Rounded`, `Double`, `Thick` ou `Custom`) |
| `.border_style(self, style: Style) -> Block` | Définit le style appliqué aux glyphes de bordure et au titre |
| `.style(self, style: Style) -> Block` | Définit le style de remplissage d'arrière-plan et de contenu (`Styled`) |
| `.padding(self, padding: Margin) -> Block` | Décale le contenu intérieur d'une marge `Margin` |
| `.inner(&self, area: Rect) -> Rect` | Calcule la zone intérieure restante après les bordures et le remplissage |

## `Paragraph` {#paragraph}

`Paragraph` implémente `Widget` et `Styled`. `TextSpan` est réexporté sous le
nom `Span` depuis `core.term.widget` et `core.term`.

```verum
public type Wrap is
    | NoWrap
    | WordWrap
    | CharWrap;
```

| Méthode | Effet |
| --- | --- |
| `Paragraph.new() -> Paragraph` | Crée un paragraphe vide (`Wrap.NoWrap`, `Alignment.Left`, défilement `(0, 0)`) |
| `.text(self, text: List<Line>) -> Paragraph` | Définit les lignes affichées |
| `.wrap(self, wrap: Wrap) -> Paragraph` | Sélectionne le mode de retour à la ligne (`NoWrap`, `WordWrap`, `CharWrap`) |
| `.alignment(self, alignment: Alignment) -> Paragraph` | Définit l'alignement horizontal des lignes |
| `.block(self, block: Block) -> Paragraph` | Enveloppe le paragraphe dans un `Block` |
| `.style(self, style: Style) -> Paragraph` | Définit le style de base (`Styled`) |
| `.scroll(self, scroll: (Int, Int)) -> Paragraph` | Définit `(horizontal_offset, vertical_offset)` en cellules/lignes |

Construisez une ligne à partir de segments stylés avec `Line.from(spans)`,
`Line.raw(text)` ou `Line.styled(text, style)`, ou enchaînez deux valeurs
`TextSpan` avec `first.then(second)`. Utilisez les méthodes suivantes pour
inspecter les segments et les lignes :

| Méthode | Résultat |
| --- | --- |
| `TextSpan.raw(content: Text) -> TextSpan` | Construit un segment non stylé |
| `TextSpan.styled(content: Text, style: Style) -> TextSpan` | Construit un segment stylé |
| `span.content(&self) -> &Text` | Référence partagée vers le `Text` du segment |
| `span.style(&self) -> Style` | Copie du `Style` du segment |
| `span.width(&self) -> Int` | Largeur d'affichage en colonnes de terminal |
| `line.spans(&self) -> &[TextSpan]` | Tranche en lecture seule des segments dans l'ordre d'affichage |
| `line.width(&self) -> Int` | Largeur d'affichage totale sur tous les segments |

## `SelectableList` {#selectablelist}

`SelectableList` implémente `Styled` et `StatefulWidget` avec
`type State = ListState`. `new` et `highlight_symbol` prennent tous deux des
valeurs possédées (`List<Line>` et `Text`).

```verum
public type ListState is {
    public selected: Maybe<Int>,
    public offset: Int,
};
```

| Méthode | Effet |
| --- | --- |
| `SelectableList.new(items: List<Line>) -> SelectableList` | Crée une liste à partir d'éléments `Line` possédés (symbole par défaut `">> "`) |
| `.block(self, block: Block) -> SelectableList` | Enveloppe la liste dans un `Block` |
| `.style(self, style: Style) -> SelectableList` | Définit le style de base (`Styled`) |
| `.highlight_style(self, style: Style) -> SelectableList` | Définit le style de la ligne sélectionnée |
| `.highlight_symbol(self, symbol: Text) -> SelectableList` | Définit le préfixe dessiné devant la ligne sélectionnée |
| `ListState.new() -> ListState` | Crée un état sans sélection à l'offset `0` |
| `ListState.with_selected(idx: Int) -> ListState` | Crée un état avec l'élément `idx` sélectionné |
| `state.next(&mut self, total: Int)` | Avance la sélection d'un cran, avec retour de `total - 1` à `0` |
| `state.previous(&mut self, total: Int)` | Recule la sélection d'un cran, avec retour de `0` à `total - 1` |
| `state.unselect(&mut self)` | Réinitialise `selected` à `Maybe.None` |

## `Table` {#table}

Les largeurs de colonnes sont un argument du constructeur — il n'existe pas de
méthode de construction `.widths(...)`. `TableRow` est réexporté sous le nom
`Row` depuis `core.term.widget` et `core.term` ; `TableRow.new` prend des
valeurs `Text` de cellule et `TableCell` représente une cellule stylée
individuellement. `Table` implémente `StatefulWidget` avec
`type State = TableState`.

```verum
public type HighlightSpacing is Always | WhenSelected | Never;

public type TableState is {
    selected: Maybe<Int>,
    offset: Int,
};
```

| Méthode | Effet |
| --- | --- |
| `Table.new(rows: List<TableRow>, widths: List<LayoutConstraint>) -> Table` | Crée un tableau avec une liste de lignes et des contraintes de colonnes |
| `.header(self, row: TableRow) -> Table` | Définit une ligne d'en-tête facultative |
| `.footer(self, row: TableRow) -> Table` | Définit une ligne de pied de tableau facultative |
| `.block(self, block: Block) -> Table` | Enveloppe le tableau dans un `Block` |
| `.style(self, style: Style) -> Table` | Définit le style de base du tableau |
| `.highlight_style(self, style: Style) -> Table` | Définit le style appliqué à la ligne sélectionnée |
| `.highlight_symbol(self, sym: Text) -> Table` | Définit le préfixe de la ligne sélectionnée |
| `.highlight_spacing(self, hs: HighlightSpacing) -> Table` | Contrôle la réservation de la colonne de mise en surbrillance |
| `.column_spacing(self, spacing: Int) -> Table` | Définit l'espacement entre colonnes en cellules (par défaut `1`) |
| `TableRow.new(cells: List<Text>) -> TableRow` | Construit une ligne non stylée à partir de chaînes de texte |
| `TableRow.styled(cells: List<Text>, style: Style) -> TableRow` | Construit une ligne stylée uniformément |
| `row.height(self, h: Int) -> TableRow` | Définit la hauteur de la ligne en lignes de terminal (par défaut `1`) |
| `row.style(self, s: Style) -> TableRow` | Définit le style de la ligne |
| `row.bottom_margin(self, m: Int) -> TableRow` | Définit l'espacement sous la ligne (par défaut `0`) |
| `TableCell.raw(text: Text) -> TableCell` | Crée une cellule brute |
| `TableCell.styled(text: Text, style: Style) -> TableCell` | Crée une cellule stylée |
| `TableCell.from_line(line: Line) -> TableCell` | Crée une cellule à partir d'une `Line` existante |
| `TableState.new() -> TableState` | Crée un état de tableau sans sélection |
| `TableState.with_selected(idx: Int) -> TableState` | Crée un état de tableau avec la ligne `idx` sélectionnée |
| `state.select(&mut self, index: Maybe<Int>)` | Définit ou efface la ligne sélectionnée |
| `state.next(&mut self, total: Int)` | Descend d'une ligne en plafonnant à `total - 1` |
| `state.previous(&mut self)` | Remonte d'une ligne en plafonnant à `0` |
| `state.first(&mut self)` | Saute à la ligne `0` |
| `state.last(&mut self, total: Int)` | Saute à la ligne `(total - 1).max(0)` |

## `TextInput` {#textinput}

`TextInput` implémente `Styled` et `StatefulWidget` avec
`type State = TextInputState`. `TextInputState.new()` et
`TextInputState.with_value(value)` sont tous deux des constructeurs associés.

| Méthode | Effet |
| --- | --- |
| `TextInput.new() -> TextInput` | Crée un champ de saisie texte monoligne |
| `.block(self, block: Block) -> TextInput` | Enveloppe le champ dans un `Block` |
| `.style(self, style: Style) -> TextInput` | Définit le style de base (`Styled`) |
| `.placeholder(self, text: Text) -> TextInput` | Définit le texte affiché lorsque la valeur est vide |
| `.placeholder_style(self, style: Style) -> TextInput` | Définit le style du texte indicatif |
| `.cursor_style(self, style: Style) -> TextInput` | Définit le style de la cellule du curseur |
| `.selection_style(self, style: Style) -> TextInput` | Définit le style de surbrillance de la sélection |
| `.mask(self, ch: Char) -> TextInput` | Masque chaque graphème avec `ch` (par exemple pour les mots de passe) |
| `TextInputState.new() -> TextInputState` | Crée un état d'édition vide (limite d'annulation par défaut `64`) |
| `TextInputState.with_value(value: Text) -> TextInputState` | Crée un état initialisé avec `value`, curseur en fin de chaîne |
| `state.history_cap(self, cap: Int) -> TextInputState` | Définit le nombre maximal d'instantanés d'annulation conservés (borné à `>= 1`) |
| `state.has_selection(&self) -> Bool` | Retourne `true` lorsque l'ancre diffère du curseur |
| `state.selection_range(&self) -> (Int, Int)` | Retourne les offsets d'octets ordonnés `(start, end)` |
| `state.selected_text(&self) -> Text` | Retourne la sous-chaîne sélectionnée (vide s'il n'y en a aucune) |
| `state.select_all(&mut self)` / `.clear_selection(&mut self)` | Sélectionne tout le texte ou replie la sélection sur le curseur |
| `state.undo(&mut self) -> Bool` / `.redo(&mut self) -> Bool` | Recule ou avance dans l'historique d'édition |
| `state.insert_char(&mut self, ch: Char)` / `.insert_text(&mut self, text: &Text)` | Insère au curseur (en remplaçant toute sélection active) |
| `state.delete_backward(&mut self)` / `.delete_forward(&mut self)` | Supprime un graphème avant ou après le curseur (ou la sélection) |
| `state.delete_word_backward(&mut self)` / `.delete_word_forward(&mut self)` | Supprime le mot avant ou après le curseur |
| `state.kill_to_end(&mut self) -> Text` / `.kill_to_start(&mut self) -> Text` | Coupe du curseur jusqu'à la fin ou au début de la ligne |
| `state.delete_selection(&mut self) -> Text` / `.clear(&mut self)` | Supprime la sélection ou vide tout le tampon |
| `state.move_left` / `move_right` / `move_word_left` / `move_word_right` / `move_home` / `move_end(&mut self, extend_selection: Bool)` | Déplace le curseur ; étend la sélection lorsque `extend_selection` vaut `true` |
| `state.copy(&self) -> Text` / `.cut(&mut self) -> Text` / `.paste(&mut self, text: &Text)` | Fonctions de presse-papiers au niveau du widget |
| `state.handle_key(&mut self, ke: KeyEvent) -> Bool` | Traite les raccourcis Emacs/readline standard ; retourne `true` si traité |

Raccourcis clavier par défaut (via `handle_key`) :

| Touche | Action |
|---|---|
| Ctrl+A / Home | Début de ligne |
| Ctrl+E / End | Fin de ligne |
| Ctrl+B / ← | Graphème à gauche |
| Ctrl+F / → | Graphème à droite |
| Alt+B / Ctrl+← | Mot à gauche |
| Alt+F / Ctrl+→ | Mot à droite |
| Ctrl+K | Couper jusqu'à la fin |
| Ctrl+U | Couper jusqu'au début |
| Ctrl+W / Ctrl+Backspace | Supprimer le mot précédent |
| Alt+D / Ctrl+Delete | Supprimer le mot suivant |
| Ctrl+H / Backspace | Supprimer vers l'arrière |
| Ctrl+D / Delete | Supprimer vers l'avant |
| Ctrl+Z | Annuler |
| Ctrl+Y | Rétablir |
| Shift+flèche | Étendre la sélection |

## `TextArea` {#textarea}

`TextArea` implémente `Styled` et `StatefulWidget` avec
`type State = TextAreaState`. `TextAreaState.new()` et
`TextAreaState.from_text(text)` sont des constructeurs associés.

```verum
public type WrapMode is NoWrap | CharWrap | WordWrap;

public type Pos is {
    public line: Int,
    public col: Int,
};
// Méthodes : Pos.new(line: Int, col: Int) -> Pos, eq(&self, other: &Pos) -> Bool, lt(&self, other: &Pos) -> Bool
```

| Méthode | Effet |
| --- | --- |
| `TextArea.new() -> TextArea` | Crée un éditeur multiligne (`WrapMode.NoWrap`, `tab_width: 4`) |
| `.block(self, b: Block) -> TextArea` | Enveloppe l'éditeur dans un `Block` |
| `.style(self, st: Style) -> TextArea` | Définit le style de base (`Styled`) |
| `.cursor_style(self, s: Style) -> TextArea` | Définit le style de la cellule du curseur |
| `.selection_style(self, s: Style) -> TextArea` | Définit le style de surbrillance de la sélection |
| `.line_numbers(self, on: Bool) -> TextArea` | Active ou désactive la gouttière des numéros de ligne |
| `.line_number_style(self, s: Style) -> TextArea` | Définit le style de la gouttière |
| `.wrap(self, w: WrapMode) -> TextArea` | Définit le mode de retour à la ligne à l'affichage |
| `.tab_width(self, n: Int) -> TextArea` | Définit le nombre d'espaces rendus par tabulation (borné à `>= 1`) |
| `TextAreaState.new() -> TextAreaState` | Crée un état vide sur une seule ligne |
| `TextAreaState.from_text(text: &Text) -> TextAreaState` | Découpe `text` sur `'\n'` et place le curseur à la fin |
| `state.to_text(&self) -> Text` | Joint les lignes avec `"\n"` |
| `state.has_selection(&self) -> Bool` / `.selection_range(&self) -> (Pos, Pos)` | Interroge l'état de la sélection et les positions ordonnées `(start, end)` |
| `state.select_all(&mut self)` / `.clear_selection(&mut self)` | Sélectionne tout le document ou replie la sélection |
| `state.undo(&mut self) -> Bool` / `.redo(&mut self) -> Bool` | Parcourt l'historique d'édition (limité à `64` instantanés) |
| `state.insert_char(&mut self, ch: Char)` / `.insert_text(&mut self, text: &Text)` / `.insert_newline(&mut self)` | Insère du texte ou coupe la ligne au curseur |
| `state.delete_backward(&mut self)` / `.delete_forward(&mut self)` | Supprime un graphème, fusionne des lignes ou supprime la sélection |
| `state.move_left` / `move_right` / `move_up` / `move_down` / `move_line_start` / `move_line_end` / `move_document_start` / `move_document_end(&mut self, ext: Bool)` | Déplace le curseur avec extension facultative de la sélection |
| `state.copy(&self) -> Text` / `.cut(&mut self) -> Text` / `.paste(&mut self, text: &Text)` | Fonctions de presse-papiers sur une ou plusieurs lignes |
| `state.handle_key(&mut self, ke: KeyEvent) -> Bool` | Gère la navigation, l'édition, Enter, Tab, Ctrl+A/E/Z/Y et Ctrl+Home/End |

## `Dropdown<T>` {#dropdown}

`Dropdown<T>` implémente `Styled` et `StatefulWidget` avec
`type State = DropdownState`. `DropdownState.new()` et
`DropdownState.with_selected(idx)` sont des constructeurs associés.

| Méthode | Effet |
| --- | --- |
| `Dropdown.new(items: List<T>, label_fn: fn(&T) -> Text) -> Dropdown<T>` | Crée un widget de sélection avec une liste d'éléments et un formateur de libellé |
| `.placeholder(self, t: Text) -> Dropdown<T>` | Définit le texte affiché lorsqu'aucun élément n'est sélectionné (par défaut `"(select)"`) |
| `.closed_block(self, b: Block) -> Dropdown<T>` | Définit un `Block` facultatif autour de l'en-tête fermé |
| `.open_block(self, b: Block) -> Dropdown<T>` | Définit le `Block` autour de la liste déroulante ouverte |
| `.style(self, st: Style) -> Dropdown<T>` | Définit le style de base (`Styled`) |
| `.highlight_style(self, s: Style) -> Dropdown<T>` | Définit le style de l'élément mis en surbrillance dans la liste ouverte |
| `.chevron_style(self, s: Style) -> Dropdown<T>` | Définit le style de l'indicateur chevron ouvert/fermé |
| `.placeholder_style(self, s: Style) -> Dropdown<T>` | Définit le style du texte indicatif |
| `.search_style(self, s: Style) -> Dropdown<T>` | Définit le style de l'invite de recherche incrémentale |
| `.max_visible(self, n: Int) -> Dropdown<T>` | Définit le nombre de lignes visibles dans le menu ouvert (par défaut `8`, borné à `>= 1`) |
| `.searchable(self, on: Bool) -> Dropdown<T>` | Active ou désactive le filtrage par sous-chaîne insensible à la casse |
| `DropdownState.new() -> DropdownState` | Crée un état de menu déroulant fermé et sans sélection |
| `DropdownState.with_selected(idx: Int) -> DropdownState` | Crée un état fermé avec l'élément `idx` présélectionné |
| `state.toggle(&mut self)` / `.close(&mut self)` / `.open_it(&mut self)` | Ouvre ou ferme le menu déroulant (la fermeture efface le texte de recherche) |
| `state.selected_index(&self) -> Maybe<Int>` | Retourne l'indice de l'élément sélectionné dans `items` |
| `state.handle_key<T>(&mut self, d: &Dropdown<T>, ke: KeyEvent) -> Bool` | Gère Enter/Space/Escape/flèches/PageUp/PageDown/Home/End et la saisie de recherche |

## `TermSplit` {#termsplit}

`TermSplit` est réexporté sous le nom `Split` depuis `core.term.widget` et
`core.term`. Plutôt que d'implémenter directement `Widget`, il calcule les
rectangles des panneaux avec `layout` et dessine le séparateur avec
`render_divider`. Le dimensionnement des panneaux réside dans `SplitState`
(`SplitState.ratio` ou `SplitState.fixed`).

```verum
public type SplitOrientation is Horizontal | Vertical;

public type SplitSize is
    | Ratio(Float)
    | Fixed(Int);
```

| Méthode | Effet |
| --- | --- |
| `TermSplit.horizontal() -> TermSplit` | Panneaux gauche/droite séparés par un séparateur vertical (`min_first: 3`, `min_second: 3`) |
| `TermSplit.vertical() -> TermSplit` | Panneaux haut/bas séparés par un séparateur horizontal |
| `.divider_style(self, s: Style) -> TermSplit` | Définit le style du séparateur au repos |
| `.dragging_style(self, s: Style) -> TermSplit` | Définit le style du séparateur pendant le glissement |
| `.show_divider(self, on: Bool) -> TermSplit` | Affiche ou masque le séparateur |
| `.divider_width(self, w: Int) -> TermSplit` | Définit l'épaisseur du séparateur en cellules (par défaut `1`, borné à `>= 0`) |
| `.min_first(self, n: Int) -> TermSplit` | Définit la taille minimale du premier panneau |
| `.min_second(self, n: Int) -> TermSplit` | Définit la taille minimale du second panneau |
| `.layout(&self, area: Rect, state: &SplitState) -> (Rect, Rect, Rect)` | Calcule les rectangles `(first_pane, divider, second_pane)` |
| `.render_divider(&self, area: Rect, buf: &mut Buffer, state: &SplitState)` | Dessine le séparateur dans son rectangle |
| `SplitState.ratio(r: Float) -> SplitState` | Initialise le ratio du premier panneau, borné à `[0.0, 1.0]` |
| `SplitState.fixed(n: Int) -> SplitState` | Initialise un nombre fixe de cellules pour le premier panneau (`>= 0`) |
| `state.resize(&mut self, delta: Int, available: Int, min_first: Int, min_second: Int)` | Ajuste la position du séparateur de `delta` cellules dans les bornes |
| `state.set_ratio(&mut self, r: Float)` / `.set_fixed(&mut self, n: Int)` | Change le mode de dimensionnement et sa valeur |
| `state.focus_next(&mut self)` | Bascule `focused_pane` entre `0` et `1` |
| `state.handle_resize_key(&mut self, split: &TermSplit, area: Rect, ke: KeyEvent, step: Int) -> Bool` | Gère le redimensionnement par `Ctrl+Flèche` selon l'axe de division |
| `state.handle_mouse(&mut self, split: &TermSplit, area: Rect, me: MouseEvent) -> Bool` | Suit le glissement au bouton gauche sur le séparateur |

## Autres widgets {#other-widgets}

Les autres widgets sont documentés avec des exemples dans le
[catalogue des widgets](../widgets/overview.md). Chacun implémente `Widget` ou
`StatefulWidget` ; voici leurs constructeurs et principales méthodes de
configuration :

| Widget | Protocole | Constructeurs et remarques |
| --- | --- | --- |
| `TermGauge` (réexporté en `Gauge`) | `Widget` | `TermGauge.new()` — enchaîner `.ratio(Float)` ou `.percent(Int)`, `.label(TextSpan)` / `.label_text(Text)`, `.block(Block)`, `.gauge_style(Style)`, `.style(Style)`, `.use_unicode(Bool)` |
| `Tabs` | `Widget` | `Tabs.new(titles: List<Text>)` ou `Tabs.from_lines(titles: List<Line>)` — enchaîner `.select(Int)`, `.block(Block)`, `.divider(Text)`, `.padding(left: Int, right: Int)` |
| `Scrollbar` | `StatefulWidget` (`ScrollbarState`) | `Scrollbar.vertical()` ou `Scrollbar.horizontal()` (pas de `Scrollbar.new`) ; `ScrollbarState.new(content_length: Int, viewport_length: Int)` |
| `Canvas` | `Widget`, `Styled` | `Canvas.new()` — enchaîner `.mode(CanvasMode)` (mode de distribution utilisé par `render`), `.x_bounds(min: Float, max: Float)`, `.y_bounds(min: Float, max: Float)`, `.paint(shape: Heap<dyn Shape>)` (remarque : `.marker(Marker)` est stocké mais actuellement ignoré par `render`) |
| `Sparkline` | `Widget` | `Sparkline.new(data: List<Float>)` ou `Sparkline.empty()` — enchaîner `.data(List<Float>)`, `.max(Float)`, `.direction(SparkDirection)`, `.bar_set(BarSet)` |
| `BarChart` | `Widget` | `BarChart.new(groups: List<BarGroup>)` ou `BarChart.empty()` — `Bar.new(value: Float)`, `BarGroup.new(bars)` / `BarGroup.labeled(label, bars)` |
| `Tree<T>` | `StatefulWidget` (`TreeState`), `Styled` | `Tree.new(items: List<TreeItem<T>>)` — `TreeItem.leaf(text: Line, data: T)` ou `TreeItem.node(text: Line, children: List<TreeItem<T>>, data: T)` |
| `Menu` | `StatefulWidget` (`MenuState`), `Styled` | `Menu.new(items: List<MenuItem>)` — `MenuItem.new(label: Text)` ou `MenuItem.separator()` |
| `Dialog` | `StatefulWidget` (`DialogState`) | `Dialog.new(body: Text)` — `DialogButton.new(label: Text)` ou `DialogButton.styled(label: Text, style: Style, focused_style: Style)` |
| `Spinner` | `StatefulWidget` (`SpinnerState`) | `Spinner.new(frames: SpinnerFrames)` ou raccourcis `Spinner.dots()`, `.line()`, `.moon()`, `.earth()`, `.arrows()`, `.blocks()` |
| `Notification` | `Widget` | `Notification.info(msg: Text)`, `.warning(msg: Text)`, `.error(msg: Text)`, `.success(msg: Text)` (pas de `Notification.new`) |
