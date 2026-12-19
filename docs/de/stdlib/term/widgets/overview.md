---
sidebar_position: 1
title: "Widget-Katalog"
description: "Alle integrierten Widgets im Überblick, jeweils mit einem Minimalbeispiel."
locale: "de"
canonicalId: "stdlib/term/widgets/overview"
canonicalSha256: "69944f94c036de82"
slug: "/de/docs/stdlib/term/widgets/overview"
---

# Widget-Katalog {#widget-catalogue}

`core.term.widget` liefert zwanzig zusammensetzbare Widgets aus. Jedes
implementiert `Widget` (zustandslos) oder `StatefulWidget` (mit einem
zugehörigen `State`-Typ). Jedes Widget akzeptiert einen `Style` und einen
optionalen `Block`-Rahmen.

## Container & Rahmen {#containers-framing}

### `Block` {#block}
Rahmen + Titel + Innenabstand, das universelle Rahmen-Widget.

```verum
Block.new()
    .title(" Logs ")
    .borders(Borders.ALL)
    .border_type(BorderType.Rounded)
    .style(Style.new().fg(Color.Cyan))
```

Für einen benutzerdefinierten Rahmen übergeben Sie `BorderType.Custom { chars }`
an `border_type`. Konstruieren Sie `chars` als `BorderChars`-Record mit einer
Glyphe für jede Kante (`top`, `bottom`, `left`, `right`) und jede Ecke
(`top_left`, `top_right`, `bottom_left`, `bottom_right`).

### `Split` {#split}
Zwei Bereiche mit einer interaktiven Trennlinie (horizontal oder vertikal).

```verum
let (left, div, right) = TermSplit.horizontal().ratio(0.3).layout(area, &state);
TermSplit.horizontal().render_divider(div, buf, &state);
```

## Text {#text}

### `Paragraph` {#paragraph}
Gestylter mehrzeiliger Text mit `NoWrap`, `CharWrap` oder `WordWrap`.

```verum
Paragraph.new()
    .text([Line.raw("First line"), Line.styled("Second", Style.new().bold())])
    .wrap(Wrap.WordWrap)          // NoWrap | WordWrap | CharWrap
    .alignment(Alignment.Center)
```

## Listen & Tabellen {#lists-tables}

### `SelectableList` {#selectablelist}
Scrollbare Liste mit Einzelauswahl.

```verum
SelectableList.new(&items)
    .block(Block.new().title("Files"))
    .highlight_style(Style.new().reversed())
    .highlight_symbol(&"> ")
    .render(area, f.buffer, &mut state);
```

### `Table` {#table}
Strukturierte Zeilen mit `LayoutConstraint`-Breiten pro Spalte. Die Breiten sind
ein KONSTRUKTOR-Argument – es gibt keinen `.widths(…)`-Builder – und der
Zeilentyp ist `TableRow`.

```verum
Table.new(rows, [LayoutConstraint.Percentage(40),
                 LayoutConstraint.Percentage(60)])
    .header(TableRow.new(["Name", "Value"]))
    .highlight_spacing(HighlightSpacing.WhenSelected)
    .render(area, f.buffer, &mut state);
```

### `Tree<T>` {#tree}
Verschachtelte Elemente mit Auf-/Zuklappen, Verbindungslinien und pfadbasierter
Auswahl.

```verum
Tree.new(items)
    .highlight_style(Style.new().bg(Color.Blue).fg(Color.White))
    .highlight_symbol(&"> ")
    .render(area, f.buffer, &mut state);
```

## Eingabe {#input}

### `TextInput` {#textinput}
Einzeiliger Editor mit Auswahl, Rückgängig/Wiederholen, Zwischenablage,
Graphem-Cursor und Emacs-Tastenbelegungen.

```verum
TextInput.new()
    .block(Block.new().title("Search"))
    .placeholder("type here…")
    .render(area, f.buffer, &mut state);
```

### `TextArea` {#textarea}
Mehrzeiliger Editor mit Zeilen-Array-Speicherung, Zeilennummern und
Tab-Erweiterung.

```verum
TextArea.new()
    .line_numbers(true)
    .wrap(WrapMode.NoWrap)
    .render(area, f.buffer, &mut state);
```

### `Dropdown<T>` {#dropdown}
Auswahl-Widget mit optionaler inkrementeller Suche.

```verum
Dropdown.new(items, |x| x.name.clone())
    .searchable(true)
    .max_visible(8)
    .render(area, f.buffer, &mut state);
```

### `Menu` {#menu}
Vertikales Menü mit Untermenüs, Tastenkürzeln, deaktivierten Einträgen und
Trennlinien.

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
Fein abgestufter Fortschrittsbalken (8 Subzell-Stufen ▏▎▍▌▋▊▉█).

```verum
TermGauge.new().percent(state.progress).style(Style.new().fg(Color.Green))
```

### `Spinner` {#spinner}
Frame-basierte Animation (`dots`, `line`, `moon`, `earth`, `arrows`, `blocks`).

```verum
Spinner.dots().label_text("Loading…").render(area, f.buffer, &mut state);
```

### `Notification` {#notification}
Toast-Benachrichtigung mit Stufe (`Info`, `Warning`, `Error`, `Success`).

```verum
Notification.success("Saved!").title("IO").width(40).render(area, buf);
```

### `Scrollbar` {#scrollbar}
Schmaler Scroll-Indikator (vertikal oder horizontal).

```verum
// Die Ausrichtung wählt den KONSTRUKTOR; es gibt kein `Scrollbar.new`, und
// `ScrollbarOrientation` hat zwei Varianten — Vertical und Horizontal.
Scrollbar.vertical()
    .render(area, f.buffer, &mut state);
```

## Diagramme {#charts}

### `Sparkline` {#sparkline}
Kompaktes Balkendiagramm mit 8-stufigen Unicode-Blöcken.

```verum
Sparkline.new(data).bar_style(Style.new().fg(Color.Yellow))
```

### `BarChart` {#barchart}
Gruppierte Balken mit Beschriftungen und Werten pro Balken, vertikal oder
horizontal.

```verum
BarChart.new(groups).bar_width(4).group_gap(2).direction(Direction.Vertical)
```

### `Canvas` {#canvas}
Eine Braille-Zelle fasst 2×4 Punkte, eine Halbblock-Zelle 1×2 Pixel und eine
Block-Zelle ein Pixel. Beide Enden jedes Weltkoordinatenbereichs sind sichtbar.
Das minimale x wird auf das linkeste Pixel und das minimale y auf das unterste
Pixel abgebildet. Linien schließen beide Endpunkte ein.

```verum
let node = Heap.new(LineShape.new(-2.0, 10.0, 2.0, 20.0, Color.Green));
Canvas.new().mode(CanvasMode.Block).x_bounds(-2.0, 2.0).y_bounds(10.0, 20.0)
    .paint(node as Heap<dyn Shape>)
```

Im VBC-Interpreter kann das Freigeben eines Canvas, das eine Form besitzt, beim
Verwerfen der Form `typed destruction lacks a concrete owned declaration` melden.

## Navigation {#navigation}

### `Tabs` {#tabs}
Einzeilige Tab-Leiste mit Trennzeichen.

```verum
Tabs.new(["Overview", "Metrics", "Logs"]).select(1).divider(" | ")
```

---

Jedes Widget ist unter `reference/` ausführlich mit der vollständigen API und
mindestens einem Screenshot-ähnlichen Codebeispiel dokumentiert. Konsultieren
Sie die einzelnen Seiten für Besonderheiten (Behandlung breiter Grapheme,
Randfälle beim Ändern der Größe usw.) vor dem produktiven Einsatz.
