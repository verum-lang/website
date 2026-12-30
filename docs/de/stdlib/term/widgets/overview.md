---
sidebar_position: 1
title: "Widget-Katalog"
description: "Alle integrierten Widgets im Überblick, jeweils mit einem Minimalbeispiel."
locale: "de"
canonicalId: "stdlib/term/widgets/overview"
canonicalSha256: "24daee6c05b0ee70"
slug: "/de/docs/stdlib/term/widgets/overview"
status: partial
status_detail: "Katalog der 19 integrierten Widgets in core.term.widget; 18 von 19 Widget-Suiten bestehen unter dem Interpreter in core-tests/term/widget/*, während widget/canvas unverifiziert bleibt und native AOT-Parität separat verfolgt wird."
---

# Widget-Katalog {#widget-catalogue}

`core.term.widget` liefert neunzehn komponierbare Widgets. Achtzehn implementieren `Widget` (zustandslos) oder `StatefulWidget` (mit zugehörigem `State`-Typ); `TermSplit` berechnet Bereichsrechtecke über `layout` und zeichnet seinen Trenner über `render_divider`. Vier Typen besitzen zudem kürzere Re-Export-Aliase in `core.term.widget` und `core.term`: `TextSpan` (`Span`), `TableRow` (`Row`), `TermGauge` (`Gauge`) und `TermSplit` (`Split`).

## Schnellstart {#quick-start}

Kombinieren Sie einen abgerundeten `Block`-Rahmen mit einem gestalteten `Paragraph` und rendern Sie beide in einen Headless-`Buffer`:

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

## Container & Rahmen {#containers-framing}

### `Block` {#block}
Rahmen + Titel + Innenabstand — das universelle Rahmen-Widget.

```verum
Block.new()
    .title(" Logs ")
    .borders(Borders.ALL)
    .border_type(BorderType.Rounded)
    .style(Style.new().fg(Color.Cyan))
```

Für einen eigenen Rahmen übergeben Sie `BorderType.Custom { chars }` an `border_type`. Erstellen Sie `chars` als `BorderChars`-Record mit einem Zeichen für jede Kante (`top`, `bottom`, `left`, `right`) und jede Ecke (`top_left`, `top_right`, `bottom_left`, `bottom_right`).

### `Split` {#split}
Zwei Bereiche mit interaktivem Trenner (horizontal oder vertikal). Die Größenaufteilung liegt in `SplitState` (`SplitState.ratio` oder `SplitState.fixed`).

```verum
let state = SplitState.ratio(0.3);
let (left, div, right) = TermSplit.horizontal().layout(area, &state);
TermSplit.horizontal().render_divider(div, buf, &state);
```

## Text {#text}

### `Paragraph` {#paragraph}
Gestalteter mehrzeiliger Text mit `NoWrap`, `CharWrap` oder `WordWrap`.

```verum
Paragraph.new()
    .text([Line.raw("First line"), Line.styled("Second", Style.new().bold())])
    .wrap(Wrap.WordWrap)          // NoWrap | WordWrap | CharWrap
    .alignment(Alignment.Center)
```

## Listen & Tabellen {#lists-tables}

Innerhalb von `Model.view(&self, frame: &mut Frame)` rendern Sie zustandsbehaftete Widgets mit `frame.render_stateful_widget(widget, area, &mut state)` (oder rendern Sie in Unit-Tests und benutzerdefinierten Pipelines direkt in ein eigenständiges `&mut Buffer`, oder leihen Sie `frame.buffer_mut()` für Hilfsfunktionen wie `TermSplit.render_divider` aus).

### `SelectableList` {#selectablelist}
Scrollbare Liste mit Einzelauswahl. `new` und `highlight_symbol` nehmen besessene Werte (`List<Line>` und `Text`).

```verum
SelectableList.new(items)
    .block(Block.new().title("Files"))
    .highlight_style(Style.new().reversed())
    .highlight_symbol("> ")
    .render(area, &mut buf, &mut state);
```

### `Table` {#table}
Strukturierte Zeilen mit `LayoutConstraint`-Breiten pro Spalte. Die Breiten sind ein Konstruktorargument — es gibt keinen `.widths(…)`-Builder — und der Zeilentyp ist `TableRow` (re-exportiert als `Row`).

```verum
Table.new(rows, [LayoutConstraint.Percentage(40),
                 LayoutConstraint.Percentage(60)])
    .header(TableRow.new(["Name", "Value"]))
    .highlight_spacing(HighlightSpacing.WhenSelected)
    .render(area, &mut buf, &mut state);
```

### `Tree<T>` {#tree}
Verschachtelte Einträge mit Auf-/Zuklappen, Verbindungslinien und pfadbasierter Auswahl.

```verum
Tree.new(items)
    .highlight_style(Style.new().bg(Color.Blue).fg(Color.White))
    .highlight_symbol("> ")
    .render(area, &mut buf, &mut state);
```

## Eingabe {#input}

### `TextInput` {#textinput}
Einzeiliger Editor mit Auswahl, Rückgängig/Wiederholen, Zwischenablage, Graphem-Cursor und Emacs-Tastenbelegungen.

```verum
TextInput.new()
    .block(Block.new().title("Search"))
    .placeholder("type here…")
    .render(area, &mut buf, &mut state);
```

### `TextArea` {#textarea}
Mehrzeiliger Editor mit Zeilenarray-Speicherung, Zeilennummern und Tab-Expansion.

```verum
TextArea.new()
    .line_numbers(true)
    .wrap(WrapMode.NoWrap)
    .render(area, &mut buf, &mut state);
```

### `Dropdown<T>` {#dropdown}
Auswahl-Widget mit optionaler inkrementeller Suche.

```verum
Dropdown.new(items, |x| x.name.clone())
    .searchable(true)
    .max_visible(8)
    .render(area, &mut buf, &mut state);
```

### `Menu` {#menu}
Vertikales Menü mit Untermenüs, Tastenkürzeln, deaktivierten Einträgen und Trennlinien.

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
Modales Fenster mit Schaltflächen.

```verum
Dialog.new("Save changes?")
    .buttons([DialogButton.new("Save"), DialogButton.new("Discard"), DialogButton.new("Cancel")])
```

## Fortschritt & Rückmeldung {#progress-feedback}

### `Gauge` {#gauge}
Feinstufiger Fortschrittsbalken (8 Unterzell-Stufen ▏▎▍▌▋▊▉█). `TermGauge` wird als `Gauge` re-exportiert und akzeptiert entweder `.percent(Int)` oder `.ratio(Float)`.

```verum
TermGauge.new().percent(state.progress).style(Style.new().fg(Color.Green))
```

### `Spinner` {#spinner}
Frame-basierte Animation (`dots`, `line`, `moon`, `earth`, `arrows`, `blocks` sowie `SpinnerFrames.dots_pulse()` über `Spinner.new`).

```verum
Spinner.dots().label_text("Loading…").render(area, &mut buf, &mut state);
```

### `Notification` {#notification}
Benachrichtigung mit Schweregrad `NotificationLevel` (`Info`, `Warning`, `Error`, `Success`).

```verum
Notification.success("Saved!").title("IO").width(40).render(area, buf);
```

### `Scrollbar` {#scrollbar}
Schmale Bildlaufleiste (vertikal oder horizontal).

```verum
// Orientation picks the constructor; there is no `Scrollbar.new`, and
// `ScrollbarOrientation` has two variants — Vertical and Horizontal.
Scrollbar.vertical()
    .render(area, &mut buf, &mut state);
```

## Diagramme {#charts}

### `Sparkline` {#sparkline}
Kompaktes Balkendiagramm mit 8-stufigen Unicode-Blöcken.

```verum
Sparkline.new(data).bar_style(Style.new().fg(Color.Yellow))
```

### `BarChart` {#barchart}
Gruppierte Balken mit Beschriftungen und Werten je Balken, vertikal oder horizontal.

```verum
BarChart.new(groups).bar_width(4).group_gap(2).direction(Direction.Vertical)
```

### `Canvas` {#canvas}
Eine Braille-Zelle enthält 2×4 Punkte, eine Halbblock-Zelle 1×2 Pixel und eine Block-Zelle ein Pixel. Beide Enden jedes Weltkoordinatenbereichs sind sichtbar. Das minimale x wird auf das linkeste Pixel und das minimale y auf das unterste Pixel abgebildet. Linien schließen beide Endpunkte ein.

```verum
let node = Heap.new(LineShape.new(-2.0, 10.0, 2.0, 20.0, Color.Green));
Canvas.new().mode(CanvasMode.Block).x_bounds(-2.0, 2.0).y_bounds(10.0, 20.0)
    .paint(node as Heap<dyn Shape>)
```

Im VBC-Interpreter kann das Freigeben eines Canvas, das eine Form besitzt, beim Verwerfen der Form `typed destruction lacks a concrete owned declaration` melden.

## Navigation {#navigation}

### `Tabs` {#tabs}
Einzeilige Registerleiste mit Trennzeichen.

```verum
Tabs.new(["Overview", "Metrics", "Logs"]).select(1).divider(" | ")
```

---

Vollständige Konstruktor-, Builder- und Zustandsmethoden-Signaturen für alle Widgets finden Sie in der [API-Referenz — Widgets](../reference/api-widgets).
