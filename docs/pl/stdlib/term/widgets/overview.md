---
sidebar_position: 1
title: "Katalog widżetów"
description: "Przegląd wszystkich wbudowanych widżetów wraz z minimalnym przykładem dla każdego z nich."
locale: "pl"
canonicalId: "stdlib/term/widgets/overview"
canonicalSha256: "24daee6c05b0ee70"
slug: "/pl/docs/stdlib/term/widgets/overview"
status: partial
status_detail: "Katalog 19 wbudowanych widżetów w core.term.widget; 18 z 19 zestawów widżetów przechodzi w interpreterze w core-tests/term/widget/*, podczas gdy widget/canvas pozostaje niezweryfikowany, a parytet natywnego AOT jest śledzony osobno."
---

# Katalog widżetów {#widget-catalogue}

Moduł `core.term.widget` dostarcza dziewiętnaście komponowalnych widżetów. Osiemnaście z nich implementuje
`Widget` (bezstanowy) lub `StatefulWidget` (ze skojarzonym typem `State`);
`TermSplit` oblicza prostokąty paneli za pomocą `layout` i rysuje separator za pomocą
`render_divider`. Cztery typy posiadają również krótsze aliasy reeksportowane w
`core.term.widget` i `core.term`: `TextSpan` (`Span`), `TableRow` (`Row`),
`TermGauge` (`Gauge`) oraz `TermSplit` (`Split`).

## Szybki start {#quick-start}

Połącz zaokrągloną ramkę `Block` z ostylowanym widżetem `Paragraph` i wyrenderuj je do bezekranowego bufora `Buffer`:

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

## Kontenery i obramowania {#containers-framing}

### `Block` {#block}
Obramowanie + tytuł + odstęp wewnętrzny — uniwersalny widżet ramkujący.

```verum
Block.new()
    .title(" Logs ")
    .borders(Borders.ALL)
    .border_type(BorderType.Rounded)
    .style(Style.new().fg(Color.Cyan))
```

Aby użyć własnego obramowania, przekaż `BorderType.Custom { chars }` do
`border_type`. Skonstruuj `chars` jako rekord `BorderChars` zawierający glif dla każdej
krawędzi (`top`, `bottom`, `left`, `right`) oraz każdego narożnika (`top_left`,
`top_right`, `bottom_left`, `bottom_right`).

### `Split` {#split}
Dwa panele z interaktywnym separatorem (poziomym lub pionowym). Wymiarowanie znajduje się w
`SplitState` (`SplitState.ratio` lub `SplitState.fixed`).

```verum
let state = SplitState.ratio(0.3);
let (left, div, right) = TermSplit.horizontal().layout(area, &state);
TermSplit.horizontal().render_divider(div, buf, &state);
```

## Tekst {#text}

### `Paragraph` {#paragraph}
Stylowany tekst wielowierszowy z trybem `NoWrap`, `CharWrap` lub `WordWrap`.

```verum
Paragraph.new()
    .text([Line.raw("First line"), Line.styled("Second", Style.new().bold())])
    .wrap(Wrap.WordWrap)          // NoWrap | WordWrap | CharWrap
    .alignment(Alignment.Center)
```

## Listy i tabele {#lists-tables}

Wewnątrz `Model.view(&self, frame: &mut Frame)` renderuj widżety stanowe za pomocą `frame.render_stateful_widget(widget, area, &mut state)` (albo renderuj bezpośrednio do samodzielnego `&mut Buffer` w testach jednostkowych i własnych potokach, lub zapożycz `frame.buffer_mut()` dla funkcji pomocniczych takich jak `TermSplit.render_divider`).

### `SelectableList` {#selectablelist}
Przewijalna lista jednokrotnego wyboru. `new` oraz `highlight_symbol` przyjmują wartości na własność
(`List<Line>` i `Text`).

```verum
SelectableList.new(items)
    .block(Block.new().title("Files"))
    .highlight_style(Style.new().reversed())
    .highlight_symbol("> ")
    .render(area, &mut buf, &mut state);
```

### `Table` {#table}
Strukturalne wiersze z szerokościami opartymi na `LayoutConstraint` dla poszczególnych kolumn. Szerokości są
argumentem konstruktora — nie istnieje metoda budująca `.widths(…)` — a typ wiersza
to `TableRow` (reeksportowany jako `Row`).

```verum
Table.new(rows, [LayoutConstraint.Percentage(40),
                 LayoutConstraint.Percentage(60)])
    .header(TableRow.new(["Name", "Value"]))
    .highlight_spacing(HighlightSpacing.WhenSelected)
    .render(area, &mut buf, &mut state);
```

### `Tree<T>` {#tree}
Zagnieżdżone elementy z rozwijaniem/zwijaniem, łącznikami oraz wyborem opartym na ścieżce.

```verum
Tree.new(items)
    .highlight_style(Style.new().bg(Color.Blue).fg(Color.White))
    .highlight_symbol("> ")
    .render(area, &mut buf, &mut state);
```

## Wprowadzanie danych {#input}

### `TextInput` {#textinput}
Edytor jednowierszowy z zaznaczaniem, cofaniem/ponawianiem, schowkiem, kursorem grafemowym oraz
skrótami Emacsa.

```verum
TextInput.new()
    .block(Block.new().title("Search"))
    .placeholder("type here…")
    .render(area, &mut buf, &mut state);
```

### `TextArea` {#textarea}
Edytor wielowierszowy przechowujący tablicę wierszy, z numeracją wierszy i rozwijaniem tabulatorów.

```verum
TextArea.new()
    .line_numbers(true)
    .wrap(WrapMode.NoWrap)
    .render(area, &mut buf, &mut state);
```

### `Dropdown<T>` {#dropdown}
Widżet wyboru z opcjonalnym wyszukiwaniem przyrostowym.

```verum
Dropdown.new(items, |x| x.name.clone())
    .searchable(true)
    .max_visible(8)
    .render(area, &mut buf, &mut state);
```

### `Menu` {#menu}
Pionowe menu z podmenu, skrótami klawiszowymi, elementami wyłączonymi oraz separatorami.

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
Okno modalne z przyciskami.

```verum
Dialog.new("Save changes?")
    .buttons([DialogButton.new("Save"), DialogButton.new("Discard"), DialogButton.new("Cancel")])
```

## Postęp i powiadomienia {#progress-feedback}

### `Gauge` {#gauge}
Płynny pasek postępu (8 poziomów podkomórkowych ▏▎▍▌▋▊▉█). `TermGauge` jest reeksportowany jako
`Gauge` i przyjmuje `.percent(Int)` albo `.ratio(Float)`.

```verum
TermGauge.new().percent(state.progress).style(Style.new().fg(Color.Green))
```

### `Spinner` {#spinner}
Animacja oparta na klatkach (`dots`, `line`, `moon`, `earth`, `arrows`, `blocks`, a także
`SpinnerFrames.dots_pulse()` poprzez `Spinner.new`).

```verum
Spinner.dots().label_text("Loading…").render(area, &mut buf, &mut state);
```

### `Notification` {#notification}
Powiadomienie typu toast z poziomem ważności `NotificationLevel` (`Info`, `Warning`, `Error`, `Success`).

```verum
Notification.success("Saved!").title("IO").width(40).render(area, buf);
```

### `Scrollbar` {#scrollbar}
Wąski wskaźnik przewijania (pionowy lub poziomy).

```verum
// Orientacja wybiera konstruktor; nie ma `Scrollbar.new`, a
// `ScrollbarOrientation` ma dwa warianty — Vertical oraz Horizontal.
Scrollbar.vertical()
    .render(area, &mut buf, &mut state);
```

## Wykresy {#charts}

### `Sparkline` {#sparkline}
Kompaktowy wykres słupkowy wykorzystujący 8-poziomowe bloki Unicode.

```verum
Sparkline.new(data).bar_style(Style.new().fg(Color.Yellow))
```

### `BarChart` {#barchart}
Grupowane słupki z etykietami i wartościami dla każdego słupka, w układzie pionowym lub poziomym.

```verum
BarChart.new(groups).bar_width(4).group_gap(2).direction(Direction.Vertical)
```

### `Canvas` {#canvas}
Komórka Braille'a mieści 2×4 punkty, komórka półblokowa mieści 1×2 piksele, a
komórka blokowa mieści jeden piksel. Widoczne są oba końce każdego zakresu współrzędnych świata.
Minimalne x odwzorowywane jest na skrajny lewy piksel, a minimalne y na
dolny piksel. Odcinki zawierają oba punkty końcowe.

```verum
let node = Heap.new(LineShape.new(-2.0, 10.0, 2.0, 20.0, Color.Green));
Canvas.new().mode(CanvasMode.Block).x_bounds(-2.0, 2.0).y_bounds(10.0, 20.0)
    .paint(node as Heap<dyn Shape>)
```

W interpreterze VBC zwolnienie płótna będącego właścicielem kształtu może zgłosić błąd
`typed destruction lacks a concrete owned declaration` podczas zwalniania kształtu.

## Nawigacja {#navigation}

### `Tabs` {#tabs}
Jednowierszowy pasek zakładek z separatorami.

```verum
Tabs.new(["Overview", "Metrics", "Logs"]).select(1).divider(" | ")
```

---

Pełne sygnatury konstruktorów, metod budujących oraz metod stanu dla każdego widżetu
znajdują się w [dokumentacji API — widżety](../reference/api-widgets).
