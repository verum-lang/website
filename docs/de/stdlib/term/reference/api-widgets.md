---
sidebar_position: 1
locale: "de"
canonicalId: "stdlib/term/reference/api-widgets"
canonicalSha256: "8cef2bd2f2e751ec"
slug: "/de/docs/stdlib/term/reference/api-widgets"
title: "API-Referenz — Widgets"
description: "Vollständige Signaturreferenz für jedes Widget in core.term.widget."
status: partial
status_detail: "18 von 19 integrierten Widgets bestehen unter dem Interpreter in core-tests/term/widget/{barchart, block, dialog, dropdown, gauge, input, list, menu, notification, paragraph, scrollbar, sparkline, spinner, split, table, tabs, textarea, tree}; widget/canvas bleibt unverifiziert und native AOT-Parität wird separat verfolgt."
---

# API-Referenz — Widgets {#api-reference-widgets}

Alle 19 Widget-Structs und ihre Zustandstypen befinden sich in `core.term.widget`
und werden sowohl aus `core.term.widget.*` als auch aus dem Wurzelmodul
`core.term.*` re-exportiert. Vier Typen nutzen in diesen Re-Exporten kürzere
Aliase, behalten aber ihre vollständigen Namen in ihren jeweiligen
Blatt-Untermodulen: `TextSpan` (`Span`), `TableRow` (`Row`), `TermGauge` (`Gauge`)
und `TermSplit` (`Split`). Unten referenzierte begleitende Konfigurationstypen
(`BorderChars`, `ScrollbarOrientation`, `CanvasMode`, `Marker`, `Shape`,
`SparkDirection`, `BarSet`, `Pos`) werden aus `core.term.widget` statt aus
`core.term` exportiert. `core.term.app` exportiert das Anwendungs-Framework
(`Model`, `Command`, `Subscription`, Eingabeaufforderungen, Barrierefreiheit)
anstelle von Widgets. Diese Seite ist eine kompakte Referenz; geführte
Erläuterungen finden Sie im [Widget-Katalog](../widgets/overview.md).

## Schnellstart {#quick-start}

Berechnen Sie das innere Rechteck eines `Block` und rendern Sie einen umrahmten `Paragraph` in einen Offscreen-`Buffer`:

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

`Block` implementiert `Widget` und `Styled`. Builder-Methoden konsumieren
`self` per Wert und geben `Block` zurück; `inner` leiht `&self` aus.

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

| Methode | Wirkung |
| --- | --- |
| `Block.new() -> Block` | Erzeugt einen Block mit `Borders.NONE`, `BorderType.Rounded`, `Alignment.Left` und `Margin.ZERO` |
| `.title(self, title: Text) -> Block` | Setzt den Titel auf dem oberen Rahmen |
| `.title_alignment(self, align: Alignment) -> Block` | Richtet den Titel aus (`Left`, `Center`, `Right`) |
| `.borders(self, borders: Borders) -> Block` | Wählt die Rahmenseiten (`NONE`, `TOP`, `RIGHT`, `BOTTOM`, `LEFT`, `ALL` oder `.union(other)`) |
| `.border_type(self, bt: BorderType) -> Block` | Wählt die Rahmenglyphen (`None`, `Plain`, `Rounded`, `Double`, `Thick` oder `Custom`) |
| `.border_style(self, style: Style) -> Block` | Setzt den Stil für Rahmenglyphen und Titel |
| `.style(self, style: Style) -> Block` | Setzt den Hintergrund-/Inhaltsfüllstil (`Styled`) |
| `.padding(self, padding: Margin) -> Block` | Rückt den inneren Inhalt um ein `Margin` ein |
| `.inner(&self, area: Rect) -> Rect` | Berechnet den inneren Bereich nach Abzug von Rahmen und Innenabstand |

## `Paragraph` {#paragraph}

`Paragraph` implementiert `Widget` und `Styled`. `TextSpan` wird aus
`core.term.widget` und `core.term` als `Span` re-exportiert.

```verum
public type Wrap is
    | NoWrap
    | WordWrap
    | CharWrap;
```

| Methode | Wirkung |
| --- | --- |
| `Paragraph.new() -> Paragraph` | Erzeugt einen leeren Absatz (`Wrap.NoWrap`, `Alignment.Left`, Scroll `(0, 0)`) |
| `.text(self, text: List<Line>) -> Paragraph` | Setzt die anzuzeigenden Zeilen |
| `.wrap(self, wrap: Wrap) -> Paragraph` | Wählt den Umbruchmodus (`NoWrap`, `WordWrap`, `CharWrap`) |
| `.alignment(self, alignment: Alignment) -> Paragraph` | Setzt die horizontale Zeilenausrichtung |
| `.block(self, block: Block) -> Paragraph` | Umschließt den Absatz mit einem `Block` |
| `.style(self, style: Style) -> Paragraph` | Setzt den Basisstil (`Styled`) |
| `.scroll(self, scroll: (Int, Int)) -> Paragraph` | Setzt `(horizontal_offset, vertical_offset)` in Zellen/Zeilen |

Erstellen Sie eine Zeile aus formatierten Textabschnitten mit
`Line.from(spans)`, `Line.raw(text)` oder `Line.styled(text, style)`, oder
verketten Sie zwei `TextSpan`-Werte mit `first.then(second)`. Mit den folgenden
Methoden lassen sich Spans und Zeilen untersuchen:

| Methode | Ergebnis |
| --- | --- |
| `TextSpan.raw(content: Text) -> TextSpan` | Konstruiert einen unformatierten Textabschnitt |
| `TextSpan.styled(content: Text, style: Style) -> TextSpan` | Konstruiert einen formatierten Textabschnitt |
| `span.content(&self) -> &Text` | Geteilte Referenz auf den `Text` des Abschnitts |
| `span.style(&self) -> Style` | Kopie des `Style` des Abschnitts |
| `span.width(&self) -> Int` | Anzeigebreite in Terminalspalten |
| `line.spans(&self) -> &[TextSpan]` | Nur-lesbares Slice der Abschnitte in Anzeigereihenfolge |
| `line.width(&self) -> Int` | Gesamte Anzeigebreite über alle Abschnitte |

## `SelectableList` {#selectablelist}

`SelectableList` implementiert `Styled` und `StatefulWidget` mit
`type State = ListState`. Sowohl `new` als auch `highlight_symbol` übernehmen
Werte per Eigentum (`List<Line>` bzw. `Text`).

```verum
public type ListState is {
    public selected: Maybe<Int>,
    public offset: Int,
};
```

| Methode | Wirkung |
| --- | --- |
| `SelectableList.new(items: List<Line>) -> SelectableList` | Erzeugt eine Liste aus eigenen `Line`-Einträgen (Standardsymbol `">> "`) |
| `.block(self, block: Block) -> SelectableList` | Umschließt die Liste mit einem `Block` |
| `.style(self, style: Style) -> SelectableList` | Setzt den Basisstil (`Styled`) |
| `.highlight_style(self, style: Style) -> SelectableList` | Setzt den Stil für die ausgewählte Zeile |
| `.highlight_symbol(self, symbol: Text) -> SelectableList` | Setzt das Präfix vor der ausgewählten Zeile |
| `ListState.new() -> ListState` | Erzeugt einen Zustand ohne Auswahl bei Offset `0` |
| `ListState.with_selected(idx: Int) -> ListState` | Erzeugt einen Zustand mit ausgewähltem Eintrag `idx` |
| `state.next(&mut self, total: Int)` | Verschiebt die Auswahl um eins nach unten, mit Umbruch von `total - 1` auf `0` |
| `state.previous(&mut self, total: Int)` | Verschiebt die Auswahl um eins nach oben, mit Umbruch von `0` auf `total - 1` |
| `state.unselect(&mut self)` | Setzt `selected` auf `Maybe.None` zurück |

## `Table` {#table}

Spaltenbreiten sind ein Konstruktorargument — es gibt keinen
`.widths(...)`-Builder. `TableRow` wird aus `core.term.widget` und `core.term`
als `Row` re-exportiert; `TableRow.new` nimmt `Text`-Werte für die Zellen
entgegen, und `TableCell` repräsentiert eine einzeln formatierte Zelle. `Table`
implementiert `StatefulWidget` mit `type State = TableState`.

```verum
public type HighlightSpacing is Always | WhenSelected | Never;

public type TableState is {
    selected: Maybe<Int>,
    offset: Int,
};
```

| Methode | Wirkung |
| --- | --- |
| `Table.new(rows: List<TableRow>, widths: List<LayoutConstraint>) -> Table` | Erzeugt eine Tabelle mit Zeilenliste und Spaltenbeschränkungen |
| `.header(self, row: TableRow) -> Table` | Setzt eine optionale Kopfzeile |
| `.footer(self, row: TableRow) -> Table` | Setzt eine optionale Fußzeile |
| `.block(self, block: Block) -> Table` | Umschließt die Tabelle mit einem `Block` |
| `.style(self, style: Style) -> Table` | Setzt den Basisstil der Tabelle |
| `.highlight_style(self, style: Style) -> Table` | Setzt den Stil für die ausgewählte Zeile |
| `.highlight_symbol(self, sym: Text) -> Table` | Setzt das Präfix für die ausgewählte Zeile |
| `.highlight_spacing(self, hs: HighlightSpacing) -> Table` | Steuert die Platzreservierung für die Hervorhebungsspalte |
| `.column_spacing(self, spacing: Int) -> Table` | Setzt den Abstand zwischen Spalten in Zellen (Standard `1`) |
| `TableRow.new(cells: List<Text>) -> TableRow` | Erstellt eine unformatierte Zeile aus Zeichenketten |
| `TableRow.styled(cells: List<Text>, style: Style) -> TableRow` | Erstellt eine einheitlich formatierte Zeile |
| `row.height(self, h: Int) -> TableRow` | Setzt die Zeilenhöhe in Zeilen (Standard `1`) |
| `row.style(self, s: Style) -> TableRow` | Setzt den Zeilenstil |
| `row.bottom_margin(self, m: Int) -> TableRow` | Setzt den Abstand unterhalb der Zeile (Standard `0`) |
| `TableCell.raw(text: Text) -> TableCell` | Erzeugt eine einfache Zelle |
| `TableCell.styled(text: Text, style: Style) -> TableCell` | Erzeugt eine formatierte Zelle |
| `TableCell.from_line(line: Line) -> TableCell` | Erzeugt eine Zelle aus einer bestehenden `Line` |
| `TableState.new() -> TableState` | Erzeugt einen Tabellenzustand ohne Auswahl |
| `TableState.with_selected(idx: Int) -> TableState` | Erzeugt einen Tabellenzustand mit ausgewählter Zeile `idx` |
| `state.select(&mut self, index: Maybe<Int>)` | Setzt oder entfernt die Zeilenauswahl |
| `state.next(&mut self, total: Int)` | Bewegt die Auswahl nach unten und begrenzt bei `total - 1` |
| `state.previous(&mut self)` | Bewegt die Auswahl nach oben und begrenzt bei `0` |
| `state.first(&mut self)` | Springt zu Zeile `0` |
| `state.last(&mut self, total: Int)` | Springt zu Zeile `(total - 1).max(0)` |

## `TextInput` {#textinput}

`TextInput` implementiert `Styled` und `StatefulWidget` mit
`type State = TextInputState`. Sowohl `TextInputState.new()` als auch
`TextInputState.with_value(value)` sind assoziierte Konstruktoren.

| Methode | Wirkung |
| --- | --- |
| `TextInput.new() -> TextInput` | Erzeugt ein einzeiliges Texteingabefeld |
| `.block(self, block: Block) -> TextInput` | Umschließt das Eingabefeld mit einem `Block` |
| `.style(self, style: Style) -> TextInput` | Setzt den Basisstil (`Styled`) |
| `.placeholder(self, text: Text) -> TextInput` | Setzt den Text, der bei leerem Wert angezeigt wird |
| `.placeholder_style(self, style: Style) -> TextInput` | Setzt den Stil des Platzhalters |
| `.cursor_style(self, style: Style) -> TextInput` | Setzt den Stil der Cursorzelle |
| `.selection_style(self, style: Style) -> TextInput` | Setzt den Hervorhebungsstil der Auswahl |
| `.mask(self, ch: Char) -> TextInput` | Maskiert jedes Graphem mit `ch` (z. B. für Passwörter) |
| `TextInputState.new() -> TextInputState` | Erzeugt einen leeren Editorzustand (Standard-Undo-Limit `64`) |
| `TextInputState.with_value(value: Text) -> TextInputState` | Erzeugt einen mit `value` initialisierten Zustand, Cursor am Ende |
| `state.history_cap(self, cap: Int) -> TextInputState` | Setzt die maximale Anzahl gespeicherter Undo-Schnappschüsse (begrenzt auf `>= 1`) |
| `state.has_selection(&self) -> Bool` | Gibt `true` zurück, wenn sich Anker und Cursor unterscheiden |
| `state.selection_range(&self) -> (Int, Int)` | Gibt geordnete `(start, end)`-Byte-Offsets zurück |
| `state.selected_text(&self) -> Text` | Gibt die ausgewählte Teilzeichenkette zurück (leer, falls keine Auswahl besteht) |
| `state.select_all(&mut self)` / `.clear_selection(&mut self)` | Wählt den gesamten Text aus oder reduziert die Auswahl auf den Cursor |
| `state.undo(&mut self) -> Bool` / `.redo(&mut self) -> Bool` | Geht im Bearbeitungsverlauf rückwärts oder vorwärts |
| `state.insert_char(&mut self, ch: Char)` / `.insert_text(&mut self, text: &Text)` | Fügt am Cursor ein (und ersetzt eine etwaige aktive Auswahl) |
| `state.delete_backward(&mut self)` / `.delete_forward(&mut self)` | Löscht ein Graphem vor oder nach dem Cursor (oder die Auswahl) |
| `state.delete_word_backward(&mut self)` / `.delete_word_forward(&mut self)` | Löscht das Wort vor oder nach dem Cursor |
| `state.kill_to_end(&mut self) -> Text` / `.kill_to_start(&mut self) -> Text` | Schneidet vom Cursor bis zum Zeilenende bzw. Zeilenanfang ab |
| `state.delete_selection(&mut self) -> Text` / `.clear(&mut self)` | Entfernt die Auswahl oder leert den gesamten Puffer |
| `state.move_left` / `move_right` / `move_word_left` / `move_word_right` / `move_home` / `move_end(&mut self, extend_selection: Bool)` | Bewegt die Einfügemarke; erweitert die Auswahl, wenn `extend_selection` `true` ist |
| `state.copy(&self) -> Text` / `.cut(&mut self) -> Text` / `.paste(&mut self, text: &Text)` | Hilfsfunktionen für die Widget-Zwischenablage |
| `state.handle_key(&mut self, ke: KeyEvent) -> Bool` | Verarbeitet Standard-Emacs-/Readline-Tastenkürzel; gibt `true` zurück, wenn behandelt |

Standard-Tastenbelegungen (über `handle_key`):

| Taste | Aktion |
|---|---|
| Ctrl+A / Home | Zeilenanfang |
| Ctrl+E / End | Zeilenende |
| Ctrl+B / ← | Ein Graphem nach links |
| Ctrl+F / → | Ein Graphem nach rechts |
| Alt+B / Ctrl+← | Ein Wort nach links |
| Alt+F / Ctrl+→ | Ein Wort nach rechts |
| Ctrl+K | Bis Zeilenende löschen |
| Ctrl+U | Bis Zeilenanfang löschen |
| Ctrl+W / Ctrl+Backspace | Wort rückwärts löschen |
| Alt+D / Ctrl+Delete | Wort vorwärts löschen |
| Ctrl+H / Backspace | Rückwärts löschen |
| Ctrl+D / Delete | Vorwärts löschen |
| Ctrl+Z | Rückgängig |
| Ctrl+Y | Wiederholen |
| Shift+Pfeiltaste | Auswahl erweitern |

## `TextArea` {#textarea}

`TextArea` implementiert `Styled` und `StatefulWidget` mit
`type State = TextAreaState`. `TextAreaState.new()` und
`TextAreaState.from_text(text)` sind assoziierte Konstruktoren.

```verum
public type WrapMode is NoWrap | CharWrap | WordWrap;

public type Pos is {
    public line: Int,
    public col: Int,
};
// Methoden: Pos.new(line: Int, col: Int) -> Pos, eq(&self, other: &Pos) -> Bool, lt(&self, other: &Pos) -> Bool
```

| Methode | Wirkung |
| --- | --- |
| `TextArea.new() -> TextArea` | Erzeugt einen mehrzeiligen Editor (`WrapMode.NoWrap`, `tab_width: 4`) |
| `.block(self, b: Block) -> TextArea` | Umschließt den Editor mit einem `Block` |
| `.style(self, st: Style) -> TextArea` | Setzt den Basisstil (`Styled`) |
| `.cursor_style(self, s: Style) -> TextArea` | Setzt den Stil der Cursorzelle |
| `.selection_style(self, s: Style) -> TextArea` | Setzt den Hervorhebungsstil der Auswahl |
| `.line_numbers(self, on: Bool) -> TextArea` | Schaltet die Zeilennummernspalte ein oder aus |
| `.line_number_style(self, s: Style) -> TextArea` | Setzt den Stil der Zeilennummernspalte |
| `.wrap(self, w: WrapMode) -> TextArea` | Setzt den Umbruchmodus der Anzeige |
| `.tab_width(self, n: Int) -> TextArea` | Setzt die dargestellten Leerzeichen pro Tabulator (begrenzt auf `>= 1`) |
| `TextAreaState.new() -> TextAreaState` | Erzeugt einen leeren einzeiligen Zustand |
| `TextAreaState.from_text(text: &Text) -> TextAreaState` | Teilt `text` an `'\n'` und setzt den Cursor ans Ende |
| `state.to_text(&self) -> Text` | Verbindet Zeilen mit `"\n"` |
| `state.has_selection(&self) -> Bool` / `.selection_range(&self) -> (Pos, Pos)` | Fragt den Auswahlzustand und geordnete `(start, end)`-Positionen ab |
| `state.select_all(&mut self)` / `.clear_selection(&mut self)` | Wählt das gesamte Dokument aus oder hebt die Auswahl auf |
| `state.undo(&mut self) -> Bool` / `.redo(&mut self) -> Bool` | Navigiert im Bearbeitungsverlauf (begrenzt auf `64` Schnappschüsse) |
| `state.insert_char(&mut self, ch: Char)` / `.insert_text(&mut self, text: &Text)` / `.insert_newline(&mut self)` | Fügt Text ein oder teilt Zeilen am Cursor |
| `state.delete_backward(&mut self)` / `.delete_forward(&mut self)` | Löscht ein Graphem, verbindet Zeilen oder entfernt die Auswahl |
| `state.move_left` / `move_right` / `move_up` / `move_down` / `move_line_start` / `move_line_end` / `move_document_start` / `move_document_end(&mut self, ext: Bool)` | Bewegt den Cursor mit optionaler Auswahlerweiterung |
| `state.copy(&self) -> Text` / `.cut(&mut self) -> Text` / `.paste(&mut self, text: &Text)` | Zwischenablage-Hilfsfunktionen über eine oder mehrere Zeilen |
| `state.handle_key(&mut self, ke: KeyEvent) -> Bool` | Behandelt Navigation, Bearbeitung, Enter, Tab, Ctrl+A/E/Z/Y und Ctrl+Home/End |

## `Dropdown<T>` {#dropdown}

`Dropdown<T>` implementiert `Styled` und `StatefulWidget` mit
`type State = DropdownState`. `DropdownState.new()` und
`DropdownState.with_selected(idx)` sind assoziierte Konstruktoren.

| Methode | Wirkung |
| --- | --- |
| `Dropdown.new(items: List<T>, label_fn: fn(&T) -> Text) -> Dropdown<T>` | Erzeugt ein Auswahl-Widget mit Eintragsliste und Beschriftungsfunktion |
| `.placeholder(self, t: Text) -> Dropdown<T>` | Setzt den Text, wenn kein Eintrag ausgewählt ist (Standard `"(select)"`) |
| `.closed_block(self, b: Block) -> Dropdown<T>` | Setzt einen optionalen `Block` um die geschlossene Kopfzeile |
| `.open_block(self, b: Block) -> Dropdown<T>` | Setzt einen `Block` um die geöffnete Popup-Liste |
| `.style(self, st: Style) -> Dropdown<T>` | Setzt den Basisstil (`Styled`) |
| `.highlight_style(self, s: Style) -> Dropdown<T>` | Setzt den Stil des hervorgehobenen Popup-Eintrags |
| `.chevron_style(self, s: Style) -> Dropdown<T>` | Setzt den Stil des Auf-/Zuklapp-Chevron-Indikators |
| `.placeholder_style(self, s: Style) -> Dropdown<T>` | Setzt den Platzhalterstil |
| `.search_style(self, s: Style) -> Dropdown<T>` | Setzt den Stil der inkrementellen Suchzeile |
| `.max_visible(self, n: Int) -> Dropdown<T>` | Setzt die sichtbaren Popup-Zeilen (Standard `8`, begrenzt auf `>= 1`) |
| `.searchable(self, on: Bool) -> Dropdown<T>` | Schaltet die Groß-/Kleinschreibung-unabhängige Teilstring-Filterung um |
| `DropdownState.new() -> DropdownState` | Erzeugt einen geschlossenen Zustand ohne Auswahl |
| `DropdownState.with_selected(idx: Int) -> DropdownState` | Erzeugt einen geschlossenen Zustand mit vorausgewähltem Eintrag `idx` |
| `state.toggle(&mut self)` / `.close(&mut self)` / `.open_it(&mut self)` | Öffnet oder schließt das Popup (Schließen leert den Suchtext) |
| `state.selected_index(&self) -> Maybe<Int>` | Gibt den Index des ausgewählten Eintrags in `items` zurück |
| `state.handle_key<T>(&mut self, d: &Dropdown<T>, ke: KeyEvent) -> Bool` | Behandelt Enter/Space/Escape/Pfeile/PageUp/PageDown/Home/End und Sucheingaben |

## `TermSplit` {#termsplit}

`TermSplit` wird aus `core.term.widget` und `core.term` als `Split`
re-exportiert. Anstatt `Widget` direkt zu implementieren, berechnet es
Bereichsrechtecke mit `layout` und zeichnet den Trenner mit `render_divider`.
Die Größenaufteilung der Bereiche liegt auf `SplitState` (`SplitState.ratio`
oder `SplitState.fixed`).

```verum
public type SplitOrientation is Horizontal | Vertical;

public type SplitSize is
    | Ratio(Float)
    | Fixed(Int);
```

| Methode | Wirkung |
| --- | --- |
| `TermSplit.horizontal() -> TermSplit` | Linker/rechter Bereich getrennt durch einen vertikalen Trenner (`min_first: 3`, `min_second: 3`) |
| `TermSplit.vertical() -> TermSplit` | Oberer/unterer Bereich getrennt durch einen horizontalen Trenner |
| `.divider_style(self, s: Style) -> TermSplit` | Setzt den Stil des ruhenden Trenners |
| `.dragging_style(self, s: Style) -> TermSplit` | Setzt den Stil des Trenners während des Ziehens |
| `.show_divider(self, on: Bool) -> TermSplit` | Zeigt den Trenner an oder blendet ihn aus |
| `.divider_width(self, w: Int) -> TermSplit` | Setzt die Trennerbreite in Zellen (Standard `1`, begrenzt auf `>= 0`) |
| `.min_first(self, n: Int) -> TermSplit` | Setzt die Mindestgröße des ersten Bereichs |
| `.min_second(self, n: Int) -> TermSplit` | Setzt die Mindestgröße des zweiten Bereichs |
| `.layout(&self, area: Rect, state: &SplitState) -> (Rect, Rect, Rect)` | Berechnet die Rechtecke `(first_pane, divider, second_pane)` |
| `.render_divider(&self, area: Rect, buf: &mut Buffer, state: &SplitState)` | Zeichnet den Trenner in das Trenner-Rechteck |
| `SplitState.ratio(r: Float) -> SplitState` | Initialisiert das Verhältnis des ersten Bereichs, begrenzt auf `[0.0, 1.0]` |
| `SplitState.fixed(n: Int) -> SplitState` | Initialisiert eine feste Zellenzahl für den ersten Bereich (`>= 0`) |
| `state.resize(&mut self, delta: Int, available: Int, min_first: Int, min_second: Int)` | Passt die Trennerposition um `delta` Zellen innerhalb der Grenzen an |
| `state.set_ratio(&mut self, r: Float)` / `.set_fixed(&mut self, n: Int)` | Wechselt Größenmodus und Wert |
| `state.focus_next(&mut self)` | Schaltet `focused_pane` zwischen `0` und `1` um |
| `state.handle_resize_key(&mut self, split: &TermSplit, area: Rect, ke: KeyEvent, step: Int) -> Bool` | Behandelt Größenänderungen per `Ctrl+Arrow` entlang der Teilungsachse |
| `state.handle_mouse(&mut self, split: &TermSplit, area: Rect, me: MouseEvent) -> Bool` | Verfolgt das Ziehen des Trenners mit der linken Maustaste |

## Weitere Widgets {#other-widgets}

Die übrigen Widgets sind mit Beispielen im
[Widget-Katalog](../widgets/overview.md) dokumentiert. Jedes implementiert
`Widget` oder `StatefulWidget`; ihre Konstruktoren und wichtigsten
Konfigurationsmethoden sind:

| Widget | Protokoll | Konstruktoren & Hinweise |
| --- | --- | --- |
| `TermGauge` (re-exportiert als `Gauge`) | `Widget` | `TermGauge.new()` — verkettbar mit `.ratio(Float)` oder `.percent(Int)`, `.label(TextSpan)` / `.label_text(Text)`, `.block(Block)`, `.gauge_style(Style)`, `.style(Style)`, `.use_unicode(Bool)` |
| `Tabs` | `Widget` | `Tabs.new(titles: List<Text>)` oder `Tabs.from_lines(titles: List<Line>)` — verkettbar mit `.select(Int)`, `.block(Block)`, `.divider(Text)`, `.padding(left: Int, right: Int)` |
| `Scrollbar` | `StatefulWidget` (`ScrollbarState`) | `Scrollbar.vertical()` oder `Scrollbar.horizontal()` (kein `Scrollbar.new`); `ScrollbarState.new(content_length: Int, viewport_length: Int)` |
| `Canvas` | `Widget`, `Styled` | `Canvas.new()` — verkettbar mit `.mode(CanvasMode)` (von `render` verwendeter Dispatch-Modus), `.x_bounds(min: Float, max: Float)`, `.y_bounds(min: Float, max: Float)`, `.paint(shape: Heap<dyn Shape>)` (Hinweis: `.marker(Marker)` wird gespeichert, aber derzeit von `render` ignoriert) |
| `Sparkline` | `Widget` | `Sparkline.new(data: List<Float>)` oder `Sparkline.empty()` — verkettbar mit `.data(List<Float>)`, `.max(Float)`, `.direction(SparkDirection)`, `.bar_set(BarSet)` |
| `BarChart` | `Widget` | `BarChart.new(groups: List<BarGroup>)` oder `BarChart.empty()` — `Bar.new(value: Float)`, `BarGroup.new(bars)` / `BarGroup.labeled(label, bars)` |
| `Tree<T>` | `StatefulWidget` (`TreeState`), `Styled` | `Tree.new(items: List<TreeItem<T>>)` — `TreeItem.leaf(text: Line, data: T)` oder `TreeItem.node(text: Line, children: List<TreeItem<T>>, data: T)` |
| `Menu` | `StatefulWidget` (`MenuState`), `Styled` | `Menu.new(items: List<MenuItem>)` — `MenuItem.new(label: Text)` oder `MenuItem.separator()` |
| `Dialog` | `StatefulWidget` (`DialogState`) | `Dialog.new(body: Text)` — `DialogButton.new(label: Text)` oder `DialogButton.styled(label: Text, style: Style, focused_style: Style)` |
| `Spinner` | `StatefulWidget` (`SpinnerState`) | `Spinner.new(frames: SpinnerFrames)` oder Kurzformen `Spinner.dots()`, `.line()`, `.moon()`, `.earth()`, `.arrows()`, `.blocks()` |
| `Notification` | `Widget` | `Notification.info(msg: Text)`, `.warning(msg: Text)`, `.error(msg: Text)`, `.success(msg: Text)` (kein `Notification.new`) |
