---
sidebar_position: 1
title: "API-Referenz – Widgets"
description: "Vollständige Signaturreferenz für jedes Widget in `core.term.widget`."
locale: "de"
canonicalId: "stdlib/term/reference/api-widgets"
canonicalSha256: "d299080d9b75e992"
slug: "/de/docs/stdlib/term/reference/api-widgets"
---

# API-Referenz – Widgets {#api-reference-widgets}

Alle Widgets befinden sich in `core.term.widget`. Die meisten werden über
`core.term.widget.*` und auch über `core.term.app.*` re-exportiert. Diese Seite
ist eine kompakte Referenz; für angeleitete Erklärungen siehe den
[Widget-Katalog](../widgets/overview.md).

## Protokolle {#protocols}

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
    .scroll(offset: (Int, Int)) -> Self   // (x, y), kein einzelner Int
```

Erstellen Sie eine Zeile aus gestylten Abschnitten mit `Line.from(spans)` oder
verketten Sie zwei Abschnitte mit `first.then(second)`. Verwenden Sie die
folgenden Methoden, um die Zeile zu inspizieren.

| Methode | Ergebnis |
|--------|--------|
| `line.spans()` | Ein schreibgeschützter Slice `&[TextSpan]` in Anzeigereihenfolge. |
| `span.content()` | Eine geteilte Referenz auf das `Text` des Abschnitts. |
| `span.style()` | Ein `Style`-Wert, der abgefragt oder als Ausgangspunkt für einen anderen Stil verwendet werden kann. |

## `SelectableList` {#selectablelist}

```verum
SelectableList.new(items: &List<Text>) -> Self
    .block(b: Block) -> Self
    .highlight_style(s: Style) -> Self
    .highlight_symbol(sym: &Text) -> Self
    .render(area, f.buffer, &mut ListState)

// Aus core/term/widget/list.vr. `selected` ist ein FELD, keine Methode,
// und die Bewegungsfunktionen heißen `next` / `previous`, die jeweils die
// Gesamtzahl der Elemente entgegennehmen, da der Zustand die Liste nicht hält.
type ListState is { selected: Maybe<Int>, offset: Int };

ListState.new() -> ListState
ListState.with_selected(idx: Int) -> ListState
    fn next(&mut self, total: Int)
    fn previous(&mut self, total: Int)
    fn unselect(&mut self)
```

## `Table` {#table}

Die Spaltenbreiten sind ein KONSTRUKTOR-Argument – es gibt keinen
`.widths(…)`-Builder – und der Zeilentyp ist `TableRow`, dessen `new` die
Zellen-TEXTE entgegennimmt. `TableCell` ist der Typ für gestylte Zellen.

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
    .styled(cells: List<Text>, style: Style) -> TableRow   // Konstruktor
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
    .mask(ch: Char) -> Self           // für Passwörter

TextInputState.new() -> TextInputState
    .with_value(t: Text) -> Self
    .history_cap(n: Int) -> Self

    // Auswahl
    fn has_selection(&self) -> Bool
    fn selection_range(&self) -> (Int, Int)
    fn selected_text(&self) -> Text
    fn select_all(&mut self)
    fn clear_selection(&mut self)

    // Verlauf
    fn undo(&mut self) -> Bool
    fn redo(&mut self) -> Bool

    // Veränderung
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

    // Bewegung (extend_selection: bool)
    fn move_left(&mut self, extend: Bool)
    fn move_right(&mut self, extend: Bool)
    fn move_word_left(&mut self, extend: Bool)
    fn move_word_right(&mut self, extend: Bool)
    fn move_home(&mut self, extend: Bool)
    fn move_end(&mut self, extend: Bool)

    // Zwischenablage
    fn copy(&self) -> Text
    fn cut(&mut self) -> Text
    fn paste(&mut self, t: &Text)

    // Standard-Dispatcher mit Emacs-Tastenbelegungen
    fn handle_key(&mut self, ke: KeyEvent) -> Bool
```

Standard-Tastenbelegungen (über `handle_key`):

| Taste | Aktion |
|---|---|
| Strg+A / Pos1 | Zeilenanfang |
| Strg+E / Ende | Zeilenende |
| Strg+B / ← | Graphem links |
| Strg+F / → | Graphem rechts |
| Alt+B / Strg+← | Wort links |
| Alt+F / Strg+→ | Wort rechts |
| Strg+K | Bis zum Ende löschen |
| Strg+U | Bis zum Anfang löschen |
| Strg+W / Strg+Rücktaste | Wort rückwärts löschen |
| Alt+D / Strg+Entf | Wort vorwärts löschen |
| Strg+H / Rücktaste | Rückwärts löschen |
| Strg+D / Entf | Vorwärts löschen |
| Strg+Z | Rückgängig |
| Strg+Y | Wiederholen |
| Umschalt+Pfeil | Auswahl erweitern |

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

## Weitere Widgets {#other-widgets}

Die folgenden Widgets sind inline im [Widget-Katalog](../widgets/overview.md)
dokumentiert. Sie implementieren `Widget` oder `StatefulWidget`; ihre
Konstruktoren variieren je nach Widget:

```verum
TermGauge.new()                       // danach .ratio(f) oder .percent(n)
Tabs.new(titles: List<Text>)
Scrollbar.vertical() / .horizontal()  // die Ausrichtung wählt den Konstruktor;
                                      // es gibt kein Scrollbar.new
Canvas.new()                          // .x_bounds(min, max) nimmt ZWEI
                                      // Floats; .paint nimmt ein Shape
Sparkline.new(data: List<Float>) / .empty()
BarChart.new(groups: List<BarGroup>) / .empty()
Tree.new(items: List<TreeItem<T>>)
Menu.new(items: List<MenuItem>)
Dialog.new(body: Text)                // der Textkörper ist ein Konstruktor-Argument
DialogButton.new(label) / .styled(label, style, focused_style)
Spinner.new(frames: SpinnerFrames)    // oder die Kurzformen
Spinner.dots() / .line() / .moon() / .earth() / .arrows() / .blocks()
Notification.info(msg) / .warning(msg) / .error(msg) / .success(msg)
                                      // erstellt über die STUFE; es gibt
                                      // kein Notification.new
```
