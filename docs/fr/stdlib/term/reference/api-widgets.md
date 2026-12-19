---
sidebar_position: 1
title: "Référence API — widgets"
description: "Référence complète des signatures pour chaque widget de `core.term.widget`."
locale: "fr"
canonicalId: "stdlib/term/reference/api-widgets"
canonicalSha256: "d299080d9b75e992"
slug: "/fr/docs/stdlib/term/reference/api-widgets"
---

# Référence API — widgets {#api-reference-widgets}

Tous les widgets vivent dans `core.term.widget`. La plupart sont réexportés depuis
`core.term.widget.*` ainsi que depuis `core.term.app.*`. Cette page est une
référence dense ; pour des explications guidées, consultez le [catalogue des widgets](../widgets/overview.md).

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

```verum
Block.new() -> Block
    .title(text: Text) -> Self
    .title_alignment(a: Alignment) -> Self
    .borders(b: Borders) -> Self
    .border_type(t: BorderType) -> Self
    .border_style(s: Style) -> Self
    .style(s: Style) -> Self
    .padding(top: Int, right: Int, bottom: Int, left: Int) -> Self
    .inner(area: Rect) -> Rect
```

## `Paragraph` {#paragraph}

```verum
Paragraph.new() -> Paragraph
    .text(lines: List<Line>) -> Self
    .wrap(w: Wrap) -> Self           // NoWrap | WordWrap | CharWrap
    .alignment(a: Alignment) -> Self
    .block(b: Block) -> Self
    .scroll(offset: (Int, Int)) -> Self   // (x, y), et non un seul Int
```

Construisez une ligne à partir de segments stylés avec `Line.from(spans)` ou enchaînez deux segments avec
`first.then(second)`. Utilisez les méthodes suivantes pour inspecter la ligne.

| Méthode | Résultat |
|--------|--------|
| `line.spans()` | Une tranche en lecture seule `&[TextSpan]` dans l’ordre d’affichage. |
| `span.content()` | Une référence partagée vers le `Text` du segment. |
| `span.style()` | Une valeur `Style` pouvant être interrogée ou servir de point de départ à un autre style. |

## `SelectableList` {#selectablelist}

```verum
SelectableList.new(items: &List<Text>) -> Self
    .block(b: Block) -> Self
    .highlight_style(s: Style) -> Self
    .highlight_symbol(sym: &Text) -> Self
    .render(area, f.buffer, &mut ListState)

// Issu de core/term/widget/list.vr. `selected` est un CHAMP, pas une méthode,
// et les déplacements sont `next` / `previous`, chacun prenant le nombre total
// d’éléments car l’état ne détient pas la liste.
type ListState is { selected: Maybe<Int>, offset: Int };

ListState.new() -> ListState
ListState.with_selected(idx: Int) -> ListState
    fn next(&mut self, total: Int)
    fn previous(&mut self, total: Int)
    fn unselect(&mut self)
```

## `Table` {#table}

Les largeurs de colonnes sont un argument du CONSTRUCTEUR — il n’y a pas de
méthode `.widths(…)` — et le type de ligne est `TableRow`, dont `new` prend
les TEXTES des cellules. `TableCell` est le type de cellule stylée.

```verum
Table.new(rows: List<TableRow>, widths: List<LayoutConstraint>) -> Self
    .header(row: TableRow) -> Self
    .footer(row: TableRow) -> Self
    .block(b: Block) -> Self
    .style(s: Style) -> Self
    .highlight_style(s: Style) -> Self
    .highlight_symbol(sym: Text) -> Self
    .highlight_spacing(sp: HighlightSpacing) -> Self
    .column_spacing(n: Int) -> Self

TableRow.new(cells: List<Text>) -> TableRow
    .styled(cells: List<Text>, style: Style) -> TableRow   // constructeur
    .height(h: Int) -> Self
    .style(s: Style) -> Self
    .bottom_margin(m: Int) -> Self

TableCell.raw(text: Text) / .styled(text: Text, style: Style)
         / .from_line(line: Line)
```

## `TextInput` {#textinput}

```verum
TextInput.new() -> TextInput
    .block(b: Block) -> Self
    .placeholder(t: Text) -> Self
    .placeholder_style(s: Style) -> Self
    .cursor_style(s: Style) -> Self
    .selection_style(s: Style) -> Self
    .mask(ch: Char) -> Self           // pour les mots de passe

TextInputState.new() -> TextInputState
    .with_value(t: Text) -> Self
    .history_cap(n: Int) -> Self

    // sélection
    fn has_selection(&self) -> Bool
    fn selection_range(&self) -> (Int, Int)
    fn selected_text(&self) -> Text
    fn select_all(&mut self)
    fn clear_selection(&mut self)

    // historique
    fn undo(&mut self) -> Bool
    fn redo(&mut self) -> Bool

    // modification
    fn insert_char(&mut self, ch: Char)
    fn insert_text(&mut self, t: &Text)
    fn delete_backward(&mut self)
    fn delete_forward(&mut self)
    fn delete_word_backward(&mut self)
    fn delete_word_forward(&mut self)
    fn kill_to_end(&mut self) -> Text
    fn kill_to_start(&mut self) -> Text
    fn delete_selection(&mut self) -> Text
    fn clear(&mut self)

    // déplacement (extend_selection: bool)
    fn move_left(&mut self, extend: Bool)
    fn move_right(&mut self, extend: Bool)
    fn move_word_left(&mut self, extend: Bool)
    fn move_word_right(&mut self, extend: Bool)
    fn move_home(&mut self, extend: Bool)
    fn move_end(&mut self, extend: Bool)

    // presse-papiers
    fn copy(&self) -> Text
    fn cut(&mut self) -> Text
    fn paste(&mut self, t: &Text)

    // répartiteur par défaut avec raccourcis Emacs
    fn handle_key(&mut self, ke: KeyEvent) -> Bool
```

Raccourcis clavier par défaut (via `handle_key`) :

| Touche | Action |
|---|---|
| Ctrl+A / Origine (Home) | Début de ligne |
| Ctrl+E / Fin (End) | Fin de ligne |
| Ctrl+B / ← | Graphème précédent |
| Ctrl+F / → | Graphème suivant |
| Alt+B / Ctrl+← | Mot précédent |
| Alt+F / Ctrl+→ | Mot suivant |
| Ctrl+K | Couper jusqu’à la fin |
| Ctrl+U | Couper jusqu’au début |
| Ctrl+W / Ctrl+Retour arrière | Supprimer le mot précédent |
| Alt+D / Ctrl+Suppr | Supprimer le mot suivant |
| Ctrl+H / Retour arrière | Supprimer en arrière |
| Ctrl+D / Suppr | Supprimer en avant |
| Ctrl+Z | Annuler |
| Ctrl+Y | Rétablir |
| Maj+flèche | Étendre la sélection |

## `TextArea` {#textarea}

```verum
TextArea.new() -> TextArea
    .block(b: Block) -> Self
    .cursor_style(s: Style) -> Self
    .selection_style(s: Style) -> Self
    .line_numbers(on: Bool) -> Self
    .line_number_style(s: Style) -> Self
    .wrap(w: WrapMode) -> Self        // NoWrap | CharWrap | WordWrap
    .tab_width(n: Int) -> Self

TextAreaState.new() -> TextAreaState
    .from_text(t: &Text) -> Self
    fn to_text(&self) -> Text
    fn has_selection(&self) -> Bool
    fn selection_range(&self) -> (Pos, Pos)
    fn undo(&mut self) -> Bool
    fn redo(&mut self) -> Bool
    fn insert_char(&mut self, ch: Char)
    fn insert_text(&mut self, t: &Text)
    fn insert_newline(&mut self)
    fn delete_backward(&mut self)
    fn delete_forward(&mut self)
    fn move_left / right / up / down / line_start / line_end / document_start / document_end
    fn copy(&self) -> Text
    fn cut(&mut self) -> Text
    fn paste(&mut self, t: &Text)
    fn handle_key(&mut self, ke: KeyEvent) -> Bool
```

## `Dropdown<T>` {#dropdown}

```verum
Dropdown.new(items: List<T>, label_fn: fn(&T) -> Text) -> Dropdown<T>
    .placeholder(t: Text) -> Self
    .closed_block(b: Block) -> Self
    .open_block(b: Block) -> Self
    .highlight_style(s: Style) -> Self
    .chevron_style(s: Style) -> Self
    .placeholder_style(s: Style) -> Self
    .search_style(s: Style) -> Self
    .max_visible(n: Int) -> Self
    .searchable(on: Bool) -> Self

DropdownState.new() -> DropdownState
    .with_selected(idx: Int) -> Self
    fn toggle(&mut self)
    fn close(&mut self)
    fn open_it(&mut self)
    fn selected_index(&self) -> Maybe<Int>
    fn handle_key<T>(&mut self, d: &Dropdown<T>, ke: KeyEvent) -> Bool
```

## `TermSplit` {#termsplit}

```verum
TermSplit.horizontal() -> TermSplit
TermSplit.vertical()   -> TermSplit
    .divider_style(s: Style) -> Self
    .dragging_style(s: Style) -> Self
    .show_divider(on: Bool) -> Self
    .divider_width(n: Int) -> Self
    .min_first(n: Int) -> Self
    .min_second(n: Int) -> Self

    fn layout(&self, area: Rect, state: &SplitState) -> (Rect, Rect, Rect)
    fn render_divider(&self, area: Rect, buf: &mut Buffer, state: &SplitState)

SplitState.ratio(r: Float) -> SplitState
SplitState.fixed(n: Int)   -> SplitState
    fn resize(&mut self, delta, available, min_first, min_second)
    fn set_ratio(&mut self, r: Float)
    fn set_fixed(&mut self, n: Int)
    fn focus_next(&mut self)
    fn handle_resize_key(&mut self, split: &TermSplit, area: Rect, ke: KeyEvent, step: Int) -> Bool
    fn handle_mouse(&mut self, split: &TermSplit, area: Rect, me: MouseEvent) -> Bool
```

## Autres widgets {#other-widgets}

Les widgets suivants sont documentés directement dans le [catalogue des
widgets](../widgets/overview.md). Ils implémentent `Widget` ou
`StatefulWidget` ; leurs constructeurs varient selon le widget :

```verum
TermGauge.new()                       // puis .ratio(f) ou .percent(n)
Tabs.new(titles: List<Text>)
Scrollbar.vertical() / .horizontal()  // l’orientation choisit le constructeur ;
                                      // il n’y a pas de Scrollbar.new
Canvas.new()                          // .x_bounds(min, max) prend DEUX
                                      // Floats ; .paint prend une Shape
Sparkline.new(data: List<Float>) / .empty()
BarChart.new(groups: List<BarGroup>) / .empty()
Tree.new(items: List<TreeItem<T>>)
Menu.new(items: List<MenuItem>)
Dialog.new(body: Text)                // le corps est un argument du constructeur
DialogButton.new(label) / .styled(label, style, focused_style)
Spinner.new(frames: SpinnerFrames)    // ou les raccourcis
Spinner.dots() / .line() / .moon() / .earth() / .arrows() / .blocks()
Notification.info(msg) / .warning(msg) / .error(msg) / .success(msg)
                                      // construit à partir du NIVEAU ; il n’y a
                                      // pas de Notification.new
```
