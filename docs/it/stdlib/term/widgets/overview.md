---
sidebar_position: 1
title: Catalogo dei widget
description: Ogni widget integrato a colpo d'occhio, con un esempio minimale per ciascuno.
locale: "it"
canonicalId: "stdlib/term/widgets/overview"
canonicalSha256: "24daee6c05b0ee70"
slug: "/it/docs/stdlib/term/widgets/overview"
status: partial
status_detail: "Catalogo dei 19 widget integrati in core.term.widget; 18 suite di widget su 19 passano sotto l'interprete in core-tests/term/widget/*, mentre widget/canvas rimane non verificato e la parità AOT nativa è tracciata separatamente."
---

# Catalogo dei widget {#widget-catalogue}

`core.term.widget` fornisce diciannove widget componibili. Diciotto implementano
`Widget` (senza stato) o `StatefulWidget` (con un tipo associato `State`);
`TermSplit` calcola i rettangoli dei pannelli tramite `layout` e disegna il
proprio divisore tramite `render_divider`. Quattro tipi possiedono anche alias di
riesportazione più brevi in `core.term.widget` e `core.term`: `TextSpan`
(`Span`), `TableRow` (`Row`), `TermGauge` (`Gauge`) e `TermSplit` (`Split`).

## Avvio rapido {#quick-start}

Combina una cornice `Block` arrotondata e un `Paragraph` con stile e renderizzali in un `Buffer` headless:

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

## Contenitori e cornici {#containers-framing}

### `Block` {#block}
Bordo + titolo + spaziatura interna, il widget di incorniciatura universale.

```verum
Block.new()
    .title(" Logs ")
    .borders(Borders.ALL)
    .border_type(BorderType.Rounded)
    .style(Style.new().fg(Color.Cyan))
```

Per un bordo personalizzato, passa `BorderType.Custom { chars }` a
`border_type`. Costruisci `chars` come record `BorderChars` con un glifo per
ciascun lato (`top`, `bottom`, `left`, `right`) e ciascun angolo (`top_left`,
`top_right`, `bottom_left`, `bottom_right`).

### `Split` {#split}
Due pannelli con un divisore interattivo (orizzontale o verticale). Il
dimensionamento risiede in `SplitState` (`SplitState.ratio` o `SplitState.fixed`).

```verum
let state = SplitState.ratio(0.3);
let (left, div, right) = TermSplit.horizontal().layout(area, &state);
TermSplit.horizontal().render_divider(div, buf, &state);
```

## Testo {#text}

### `Paragraph` {#paragraph}
Testo multiriga con stile e supporto per `NoWrap`, `CharWrap` o `WordWrap`.

```verum
Paragraph.new()
    .text([Line.raw("First line"), Line.styled("Second", Style.new().bold())])
    .wrap(Wrap.WordWrap)          // NoWrap | WordWrap | CharWrap
    .alignment(Alignment.Center)
```

## Liste e tabelle {#lists-tables}

All'interno di `Model.view(&self, frame: &mut Frame)`, renderizza i widget con stato tramite `frame.render_stateful_widget(widget, area, &mut state)` (oppure renderizza direttamente su un `&mut Buffer` autonomo nei test unitari e nelle pipeline personalizzate, o prendi in prestito `frame.buffer_mut()` per helper come `TermSplit.render_divider`).

### `SelectableList` {#selectablelist}
Lista scorrevole a selezione singola. `new` e `highlight_symbol` accettano
valori di proprietà (`List<Line>` e `Text`).

```verum
SelectableList.new(items)
    .block(Block.new().title("Files"))
    .highlight_style(Style.new().reversed())
    .highlight_symbol("> ")
    .render(area, &mut buf, &mut state);
```

### `Table` {#table}
Righe strutturate con larghezze di colonna `LayoutConstraint`. Le larghezze sono
un argomento del costruttore — non esiste alcun builder `.widths(…)` — e il tipo
della riga è `TableRow` (riesportato come `Row`).

```verum
Table.new(rows, [LayoutConstraint.Percentage(40),
                 LayoutConstraint.Percentage(60)])
    .header(TableRow.new(["Name", "Value"]))
    .highlight_spacing(HighlightSpacing.WhenSelected)
    .render(area, &mut buf, &mut state);
```

### `Tree<T>` {#tree}
Elementi annidati con espansione/compressione, connettori e selezione basata su
percorso.

```verum
Tree.new(items)
    .highlight_style(Style.new().bg(Color.Blue).fg(Color.White))
    .highlight_symbol("> ")
    .render(area, &mut buf, &mut state);
```

## Input {#input}

### `TextInput` {#textinput}
Editor su singola riga con selezione, annulla/ripeti, appunti, cursore a grafemi
e scorciatoie Emacs.

```verum
TextInput.new()
    .block(Block.new().title("Search"))
    .placeholder("type here…")
    .render(area, &mut buf, &mut state);
```

### `TextArea` {#textarea}
Editor multiriga con archiviazione per array di righe, numeri di riga ed
espansione delle tabulazioni.

```verum
TextArea.new()
    .line_numbers(true)
    .wrap(WrapMode.NoWrap)
    .render(area, &mut buf, &mut state);
```

### `Dropdown<T>` {#dropdown}
Widget di selezione con ricerca incrementale opzionale.

```verum
Dropdown.new(items, |x| x.name.clone())
    .searchable(true)
    .max_visible(8)
    .render(area, &mut buf, &mut state);
```

### `Menu` {#menu}
Menu verticale con sottomenu, scorciatoie, voci disabilitate e separatori.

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
Finestra modale con pulsanti.

```verum
Dialog.new("Save changes?")
    .buttons([DialogButton.new("Save"), DialogButton.new("Discard"), DialogButton.new("Cancel")])
```

## Avanzamento e feedback {#progress-feedback}

### `Gauge` {#gauge}
Barra di avanzamento fluida (8 livelli sub-cella ▏▎▍▌▋▊▉█). `TermGauge` è
riesportato come `Gauge` e accetta `.percent(Int)` oppure `.ratio(Float)`.

```verum
TermGauge.new().percent(state.progress).style(Style.new().fg(Color.Green))
```

### `Spinner` {#spinner}
Animazione basata su fotogrammi (`dots`, `line`, `moon`, `earth`, `arrows`,
`blocks`, più `SpinnerFrames.dots_pulse()` tramite `Spinner.new`).

```verum
Spinner.dots().label_text("Loading…").render(area, &mut buf, &mut state);
```

### `Notification` {#notification}
Notifica toast con livello di gravità `NotificationLevel` (`Info`, `Warning`, `Error`, `Success`).

```verum
Notification.success("Saved!").title("IO").width(40).render(area, buf);
```

### `Scrollbar` {#scrollbar}
Indicatore di scorrimento sottile (verticale o orizzontale).

```verum
// L'orientamento sceglie il costruttore; non esiste `Scrollbar.new`, e
// `ScrollbarOrientation` ha due varianti — Vertical e Horizontal.
Scrollbar.vertical()
    .render(area, &mut buf, &mut state);
```

## Grafici {#charts}

### `Sparkline` {#sparkline}
Grafico a barre compatto che utilizza blocchi Unicode a 8 livelli.

```verum
Sparkline.new(data).bar_style(Style.new().fg(Color.Yellow))
```

### `BarChart` {#barchart}
Barre raggruppate con etichette e valori per singola barra, verticali o
orizzontali.

```verum
BarChart.new(groups).bar_width(4).group_gap(2).direction(Direction.Vertical)
```

### `Canvas` {#canvas}
Una cella Braille contiene 2×4 punti, una cella a mezzo blocco contiene 1×2
pixel e una cella a blocco contiene un pixel. Entrambi gli estremi di ciascun
intervallo di coordinate del mondo sono visibili. La x minima corrisponde al
pixel più a sinistra e la y minima corrisponde al pixel inferiore. Le linee
includono entrambi gli estremi.

```verum
let node = Heap.new(LineShape.new(-2.0, 10.0, 2.0, 20.0, Color.Green));
Canvas.new().mode(CanvasMode.Block).x_bounds(-2.0, 2.0).y_bounds(10.0, 20.0)
    .paint(node as Heap<dyn Shape>)
```

Nell'interprete VBC, il rilascio di un canvas che possiede una forma può
segnalare `typed destruction lacks a concrete owned declaration` quando la forma
viene distrutta.

## Navigazione {#navigation}

### `Tabs` {#tabs}
Barra delle schede su una singola riga con divisori.

```verum
Tabs.new(["Overview", "Metrics", "Logs"]).select(1).divider(" | ")
```

---

Per le firme complete di costruttori, builder e metodi di stato per ogni widget,
consulta il [riferimento API — widget](../reference/api-widgets).
