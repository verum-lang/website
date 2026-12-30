---
sidebar_position: 1
title: "Riferimento API — widget"
description: "Riferimento completo delle firme per ogni widget in core.term.widget."
locale: "it"
canonicalId: "stdlib/term/reference/api-widgets"
canonicalSha256: "8cef2bd2f2e751ec"
slug: "/it/docs/stdlib/term/reference/api-widgets"
status: partial
status_detail: "18 dei 19 widget integrati passano sotto l'interprete in core-tests/term/widget/{barchart, block, dialog, dropdown, gauge, input, list, menu, notification, paragraph, scrollbar, sparkline, spinner, split, table, tabs, textarea, tree}; widget/canvas rimane non verificato e la parità AOT nativa è tracciata separatamente."
---

# Riferimento API — widget {#api-reference-widgets}

Tutte le 19 strutture widget e i relativi tipi di stato risiedono in
`core.term.widget` e vengono riesportati sia da `core.term.widget.*` sia dal
modulo radice `core.term.*`. Quattro tipi usano alias più brevi in tali
riesportazioni mantenendo i rispettivi nomi completi nei propri sottomoduli
foglia: `TextSpan` (`Span`), `TableRow` (`Row`), `TermGauge` (`Gauge`) e
`TermSplit` (`Split`). I tipi di configurazione associati citati di seguito
(`BorderChars`, `ScrollbarOrientation`, `CanvasMode`, `Marker`, `Shape`,
`SparkDirection`, `BarSet`, `Pos`) sono esportati da `core.term.widget` anziché
da `core.term`. `core.term.app` esporta il framework applicativo
(`Model`, `Command`, `Subscription`, prompt, accessibilità) anziché i widget.
Questa pagina è un riferimento sintetico; per spiegazioni guidate consulta il
[catalogo dei widget](../widgets/overview.md).

## Avvio rapido {#quick-start}

Calcola il rettangolo interno di un `Block` e renderizza un `Paragraph` incorniciato in un `Buffer` off-screen:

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

## Protocolli {#protocols}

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

`Block` implementa `Widget` e `Styled`. I metodi builder consumano `self` per
valore e restituiscono `Block`; `inner` prende in prestito `&self`.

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

| Metodo | Effetto |
| --- | --- |
| `Block.new() -> Block` | Crea un blocco con `Borders.NONE`, `BorderType.Rounded`, `Alignment.Left` e `Margin.ZERO` |
| `.title(self, title: Text) -> Block` | Imposta il titolo del bordo superiore |
| `.title_alignment(self, align: Alignment) -> Block` | Allinea il titolo (`Left`, `Center`, `Right`) |
| `.borders(self, borders: Borders) -> Block` | Seleziona i lati del bordo (`NONE`, `TOP`, `RIGHT`, `BOTTOM`, `LEFT`, `ALL`, oppure `.union(other)`) |
| `.border_type(self, bt: BorderType) -> Block` | Seleziona i glifi delle linee del bordo (`None`, `Plain`, `Rounded`, `Double`, `Thick` o `Custom`) |
| `.border_style(self, style: Style) -> Block` | Imposta lo stile applicato ai glifi del bordo e al titolo |
| `.style(self, style: Style) -> Block` | Imposta lo stile di riempimento di sfondo/contenuto (`Styled`) |
| `.padding(self, padding: Margin) -> Block` | Rientra il contenuto interno tramite un `Margin` |
| `.inner(&self, area: Rect) -> Rect` | Calcola l'area interna rimanente dopo bordi e padding |

## `Paragraph` {#paragraph}

`Paragraph` implementa `Widget` e `Styled`. `TextSpan` è riesportato come
`Span` da `core.term.widget` e `core.term`.

```verum
public type Wrap is
    | NoWrap
    | WordWrap
    | CharWrap;
```

| Metodo | Effetto |
| --- | --- |
| `Paragraph.new() -> Paragraph` | Crea un paragrafo vuoto (`Wrap.NoWrap`, `Alignment.Left`, scorrimento `(0, 0)`) |
| `.text(self, text: List<Line>) -> Paragraph` | Imposta le righe visualizzate |
| `.wrap(self, wrap: Wrap) -> Paragraph` | Seleziona la modalità di a capo (`NoWrap`, `WordWrap`, `CharWrap`) |
| `.alignment(self, alignment: Alignment) -> Paragraph` | Imposta l'allineamento orizzontale delle righe |
| `.block(self, block: Block) -> Paragraph` | Racchiude il paragrafo in un `Block` |
| `.style(self, style: Style) -> Paragraph` | Imposta lo stile di base (`Styled`) |
| `.scroll(self, scroll: (Int, Int)) -> Paragraph` | Imposta `(horizontal_offset, vertical_offset)` in celle/righe |

Costruisci una riga a partire da segmenti con stile tramite `Line.from(spans)`,
`Line.raw(text)` o `Line.styled(text, style)`, oppure concatena due valori
`TextSpan` con `first.then(second)`. Usa i seguenti metodi per ispezionare span
e righe:

| Metodo | Risultato |
| --- | --- |
| `TextSpan.raw(content: Text) -> TextSpan` | Costruisce un segmento privo di stile |
| `TextSpan.styled(content: Text, style: Style) -> TextSpan` | Costruisce un segmento con stile |
| `span.content(&self) -> &Text` | Riferimento condiviso al `Text` del segmento |
| `span.style(&self) -> Style` | Copia dello `Style` del segmento |
| `span.width(&self) -> Int` | Larghezza di visualizzazione in colonne del terminale |
| `line.spans(&self) -> &[TextSpan]` | Slice di sola lettura dei segmenti nell'ordine di visualizzazione |
| `line.width(&self) -> Int` | Larghezza totale di visualizzazione su tutti gli span |

## `SelectableList` {#selectablelist}

`SelectableList` implementa `Styled` e `StatefulWidget` con
`type State = ListState`. Sia `new` sia `highlight_symbol` accettano valori di
proprietà (`List<Line>` e `Text`).

```verum
public type ListState is {
    public selected: Maybe<Int>,
    public offset: Int,
};
```

| Metodo | Effetto |
| --- | --- |
| `SelectableList.new(items: List<Line>) -> SelectableList` | Crea una lista da elementi `Line` di proprietà (simbolo predefinito `">> "`) |
| `.block(self, block: Block) -> SelectableList` | Racchiude la lista in un `Block` |
| `.style(self, style: Style) -> SelectableList` | Imposta lo stile di base (`Styled`) |
| `.highlight_style(self, style: Style) -> SelectableList` | Imposta lo stile per la riga selezionata |
| `.highlight_symbol(self, symbol: Text) -> SelectableList` | Imposta il prefisso disegnato prima della riga selezionata |
| `ListState.new() -> ListState` | Crea uno stato senza selezione con offset `0` |
| `ListState.with_selected(idx: Int) -> ListState` | Crea uno stato con l'elemento `idx` selezionato |
| `state.next(&mut self, total: Int)` | Avanza la selezione di uno, tornando da `total - 1` a `0` |
| `state.previous(&mut self, total: Int)` | Sposta la selezione indietro di uno, tornando da `0` a `total - 1` |
| `state.unselect(&mut self)` | Imposta `selected` a `Maybe.None` |

## `Table` {#table}

Le larghezze delle colonne sono un argomento del costruttore — non esiste alcun
builder `.widths(...)`. `TableRow` è riesportato come `Row` da `core.term.widget`
e `core.term`; `TableRow.new` accetta valori `Text` per le celle, mentre
`TableCell` rappresenta una cella dotata di stile individuale. `Table`
implementa `StatefulWidget` con `type State = TableState`.

```verum
public type HighlightSpacing is Always | WhenSelected | Never;

public type TableState is {
    selected: Maybe<Int>,
    offset: Int,
};
```

| Metodo | Effetto |
| --- | --- |
| `Table.new(rows: List<TableRow>, widths: List<LayoutConstraint>) -> Table` | Crea una tabella con lista di righe e vincoli di colonna |
| `.header(self, row: TableRow) -> Table` | Imposta una riga di intestazione opzionale |
| `.footer(self, row: TableRow) -> Table` | Imposta una riga di piè di pagina opzionale |
| `.block(self, block: Block) -> Table` | Racchiude la tabella in un `Block` |
| `.style(self, style: Style) -> Table` | Imposta lo stile di base della tabella |
| `.highlight_style(self, style: Style) -> Table` | Imposta lo stile applicato alla riga selezionata |
| `.highlight_symbol(self, sym: Text) -> Table` | Imposta il prefisso per la riga selezionata |
| `.highlight_spacing(self, hs: HighlightSpacing) -> Table` | Controlla la prenotazione della colonna di evidenziazione |
| `.column_spacing(self, spacing: Int) -> Table` | Imposta la spaziatura tra celle di colonne adiacenti (predefinita `1`) |
| `TableRow.new(cells: List<Text>) -> TableRow` | Costruisce una riga senza stile a partire da stringhe di testo |
| `TableRow.styled(cells: List<Text>, style: Style) -> TableRow` | Costruisce una riga con stile uniforme |
| `row.height(self, h: Int) -> TableRow` | Imposta l'altezza della riga in righe (predefinita `1`) |
| `row.style(self, s: Style) -> TableRow` | Imposta lo stile della riga |
| `row.bottom_margin(self, m: Int) -> TableRow` | Imposta la spaziatura sotto la riga (predefinita `0`) |
| `TableCell.raw(text: Text) -> TableCell` | Crea una cella semplice |
| `TableCell.styled(text: Text, style: Style) -> TableCell` | Crea una cella con stile |
| `TableCell.from_line(line: Line) -> TableCell` | Crea una cella da una `Line` esistente |
| `TableState.new() -> TableState` | Crea uno stato di tabella senza selezione |
| `TableState.with_selected(idx: Int) -> TableState` | Crea uno stato di tabella con la riga `idx` selezionata |
| `state.select(&mut self, index: Maybe<Int>)` | Imposta o cancella la riga selezionata |
| `state.next(&mut self, total: Int)` | Scende di una posizione, limitando a `total - 1` |
| `state.previous(&mut self)` | Sale di una posizione, limitando a `0` |
| `state.first(&mut self)` | Salta alla riga `0` |
| `state.last(&mut self, total: Int)` | Salta alla riga `(total - 1).max(0)` |

## `TextInput` {#textinput}

`TextInput` implementa `Styled` e `StatefulWidget` con
`type State = TextInputState`. Sia `TextInputState.new()` sia
`TextInputState.with_value(value)` sono costruttori associati.

| Metodo | Effetto |
| --- | --- |
| `TextInput.new() -> TextInput` | Crea un campo di input testuale su singola riga |
| `.block(self, block: Block) -> TextInput` | Racchiude il campo di input in un `Block` |
| `.style(self, style: Style) -> TextInput` | Imposta lo stile di base (`Styled`) |
| `.placeholder(self, text: Text) -> TextInput` | Imposta il testo mostrato quando il valore è vuoto |
| `.placeholder_style(self, style: Style) -> TextInput` | Imposta lo stile del placeholder |
| `.cursor_style(self, style: Style) -> TextInput` | Imposta lo stile della cella del cursore |
| `.selection_style(self, style: Style) -> TextInput` | Imposta lo stile di evidenziazione della selezione |
| `.mask(self, ch: Char) -> TextInput` | Maschera ogni grafema con `ch` (ad es. per le password) |
| `TextInputState.new() -> TextInputState` | Crea uno stato editor vuoto (limite predefinito di annullamenti `64`) |
| `TextInputState.with_value(value: Text) -> TextInputState` | Crea uno stato inizializzato con `value`, cursore alla fine |
| `state.history_cap(self, cap: Int) -> TextInputState` | Imposta il numero massimo di snapshot di annullamento conservati (limitato a `>= 1`) |
| `state.has_selection(&self) -> Bool` | Restituisce `true` quando l'ancora differisce dal cursore |
| `state.selection_range(&self) -> (Int, Int)` | Restituisce gli offset in byte ordinati `(start, end)` |
| `state.selected_text(&self) -> Text` | Restituisce la sottostringa selezionata (vuota se assente) |
| `state.select_all(&mut self)` / `.clear_selection(&mut self)` | Seleziona tutto il testo o comprime la selezione sul cursore |
| `state.undo(&mut self) -> Bool` / `.redo(&mut self) -> Bool` | Scorre indietro o avanti nella cronologia delle modifiche |
| `state.insert_char(&mut self, ch: Char)` / `.insert_text(&mut self, text: &Text)` | Inserisce al cursore (sostituendo eventuale selezione attiva) |
| `state.delete_backward(&mut self)` / `.delete_forward(&mut self)` | Elimina un grafema prima o dopo il cursore (o la selezione) |
| `state.delete_word_backward(&mut self)` / `.delete_word_forward(&mut self)` | Elimina la parola prima o dopo il cursore |
| `state.kill_to_end(&mut self) -> Text` / `.kill_to_start(&mut self) -> Text` | Taglia dal cursore fino a fine riga o inizio riga |
| `state.delete_selection(&mut self) -> Text` / `.clear(&mut self)` | Rimuove la selezione o svuota l'intero buffer |
| `state.move_left` / `move_right` / `move_word_left` / `move_word_right` / `move_home` / `move_end(&mut self, extend_selection: Bool)` | Sposta il cursore; estende la selezione quando `extend_selection` è `true` |
| `state.copy(&self) -> Text` / `.cut(&mut self) -> Text` / `.paste(&mut self, text: &Text)` | Helper per appunti a livello di widget |
| `state.handle_key(&mut self, ke: KeyEvent) -> Bool` | Smista le scorciatoie standard Emacs/readline; restituisce `true` se gestite |

Scorciatoie da tastiera predefinite (tramite `handle_key`):

| Tasto | Azione |
|---|---|
| Ctrl+A / Home | Inizio riga |
| Ctrl+E / End | Fine riga |
| Ctrl+B / ← | Grafema a sinistra |
| Ctrl+F / → | Grafema a destra |
| Alt+B / Ctrl+← | Parola a sinistra |
| Alt+F / Ctrl+→ | Parola a destra |
| Ctrl+K | Taglia fino alla fine |
| Ctrl+U | Taglia fino all'inizio |
| Ctrl+W / Ctrl+Backspace | Elimina parola precedente |
| Alt+D / Ctrl+Delete | Elimina parola successiva |
| Ctrl+H / Backspace | Elimina indietro |
| Ctrl+D / Delete | Elimina avanti |
| Ctrl+Z | Annulla |
| Ctrl+Y | Ripeti |
| Shift+freccia | Estendi selezione |

## `TextArea` {#textarea}

`TextArea` implementa `Styled` e `StatefulWidget` con
`type State = TextAreaState`. `TextAreaState.new()` e
`TextAreaState.from_text(text)` sono costruttori associati.

```verum
public type WrapMode is NoWrap | CharWrap | WordWrap;

public type Pos is {
    public line: Int,
    public col: Int,
};
// Metodi: Pos.new(line: Int, col: Int) -> Pos, eq(&self, other: &Pos) -> Bool, lt(&self, other: &Pos) -> Bool
```

| Metodo | Effetto |
| --- | --- |
| `TextArea.new() -> TextArea` | Crea un editor multiriga (`WrapMode.NoWrap`, `tab_width: 4`) |
| `.block(self, b: Block) -> TextArea` | Racchiude l'editor in un `Block` |
| `.style(self, st: Style) -> TextArea` | Imposta lo stile di base (`Styled`) |
| `.cursor_style(self, s: Style) -> TextArea` | Imposta lo stile della cella del cursore |
| `.selection_style(self, s: Style) -> TextArea` | Imposta lo stile di evidenziazione della selezione |
| `.line_numbers(self, on: Bool) -> TextArea` | Attiva o disattiva il margine con i numeri di riga |
| `.line_number_style(self, s: Style) -> TextArea` | Imposta lo stile del margine numerato |
| `.wrap(self, w: WrapMode) -> TextArea` | Imposta la modalità di a capo in visualizzazione |
| `.tab_width(self, n: Int) -> TextArea` | Imposta gli spazi renderizzati per tabulazione (limitato a `>= 1`) |
| `TextAreaState.new() -> TextAreaState` | Crea uno stato vuoto a singola riga |
| `TextAreaState.from_text(text: &Text) -> TextAreaState` | Suddivide `text` su `'\n'` e posiziona il cursore alla fine |
| `state.to_text(&self) -> Text` | Unisce le righe con `"\n"` |
| `state.has_selection(&self) -> Bool` / `.selection_range(&self) -> (Pos, Pos)` | Interroga lo stato della selezione e le posizioni ordinate `(start, end)` |
| `state.select_all(&mut self)` / `.clear_selection(&mut self)` | Seleziona l'intero documento o comprime la selezione |
| `state.undo(&mut self) -> Bool` / `.redo(&mut self) -> Bool` | Scorre la cronologia delle modifiche (limitata a `64` snapshot) |
| `state.insert_char(&mut self, ch: Char)` / `.insert_text(&mut self, text: &Text)` / `.insert_newline(&mut self)` | Inserisce testo o spezza la riga al cursore |
| `state.delete_backward(&mut self)` / `.delete_forward(&mut self)` | Elimina un grafema, unisce righe o rimuove la selezione |
| `state.move_left` / `move_right` / `move_up` / `move_down` / `move_line_start` / `move_line_end` / `move_document_start` / `move_document_end(&mut self, ext: Bool)` | Sposta il cursore con estensione opzionale della selezione |
| `state.copy(&self) -> Text` / `.cut(&mut self) -> Text` / `.paste(&mut self, text: &Text)` | Helper per appunti su una o più righe |
| `state.handle_key(&mut self, ke: KeyEvent) -> Bool` | Gestisce navigazione, modifica, Enter, Tab, Ctrl+A/E/Z/Y e Ctrl+Home/End |

## `Dropdown<T>` {#dropdown}

`Dropdown<T>` implementa `Styled` e `StatefulWidget` con
`type State = DropdownState`. `DropdownState.new()` e
`DropdownState.with_selected(idx)` sono costruttori associati.

| Metodo | Effetto |
| --- | --- |
| `Dropdown.new(items: List<T>, label_fn: fn(&T) -> Text) -> Dropdown<T>` | Crea un widget di selezione con lista di elementi e formattatore di etichette |
| `.placeholder(self, t: Text) -> Dropdown<T>` | Imposta il testo mostrato quando nessun elemento è selezionato (predefinito `"(select)"`) |
| `.closed_block(self, b: Block) -> Dropdown<T>` | Imposta un `Block` opzionale attorno all'intestazione chiusa |
| `.open_block(self, b: Block) -> Dropdown<T>` | Imposta il `Block` attorno alla lista popup aperta |
| `.style(self, st: Style) -> Dropdown<T>` | Imposta lo stile di base (`Styled`) |
| `.highlight_style(self, s: Style) -> Dropdown<T>` | Imposta lo stile dell'elemento evidenziato nel popup |
| `.chevron_style(self, s: Style) -> Dropdown<T>` | Imposta lo stile dell'indicatore chevron aperto/chiuso |
| `.placeholder_style(self, s: Style) -> Dropdown<T>` | Imposta lo stile del placeholder |
| `.search_style(self, s: Style) -> Dropdown<T>` | Imposta lo stile del prompt di ricerca incrementale |
| `.max_visible(self, n: Int) -> Dropdown<T>` | Imposta le righe visibili del popup (predefinito `8`, limitato a `>= 1`) |
| `.searchable(self, on: Bool) -> Dropdown<T>` | Attiva o disattiva il filtro per sottostringa senza distinzione maiuscole/minuscole |
| `DropdownState.new() -> DropdownState` | Crea uno stato dropdown chiuso e senza selezione |
| `DropdownState.with_selected(idx: Int) -> DropdownState` | Crea uno stato chiuso con l'elemento `idx` preselezionato |
| `state.toggle(&mut self)` / `.close(&mut self)` / `.open_it(&mut self)` | Apre o chiude il popup (la chiusura azzera il testo di ricerca) |
| `state.selected_index(&self) -> Maybe<Int>` | Restituisce l'indice dell'elemento selezionato in `items` |
| `state.handle_key<T>(&mut self, d: &Dropdown<T>, ke: KeyEvent) -> Bool` | Gestisce Enter/Space/Escape/frecce/PageUp/PageDown/Home/End e l'input di ricerca |

## `TermSplit` {#termsplit}

`TermSplit` è riesportato come `Split` da `core.term.widget` e `core.term`.
Anziché implementare `Widget` direttamente, calcola i rettangoli dei pannelli
con `layout` e disegna il divisore con `render_divider`. Il dimensionamento dei
pannelli risiede in `SplitState` (`SplitState.ratio` o `SplitState.fixed`).

```verum
public type SplitOrientation is Horizontal | Vertical;

public type SplitSize is
    | Ratio(Float)
    | Fixed(Int);
```

| Metodo | Effetto |
| --- | --- |
| `TermSplit.horizontal() -> TermSplit` | Pannelli sinistro/destro separati da un divisore verticale (`min_first: 3`, `min_second: 3`) |
| `TermSplit.vertical() -> TermSplit` | Pannelli superiore/inferiore separati da un divisore orizzontale |
| `.divider_style(self, s: Style) -> TermSplit` | Imposta lo stile del divisore a riposo |
| `.dragging_style(self, s: Style) -> TermSplit` | Imposta lo stile del divisore durante il trascinamento |
| `.show_divider(self, on: Bool) -> TermSplit` | Mostra o nasconde il divisore |
| `.divider_width(self, w: Int) -> TermSplit` | Imposta lo spessore del divisore in celle (predefinito `1`, limitato a `>= 0`) |
| `.min_first(self, n: Int) -> TermSplit` | Imposta la dimensione minima del primo pannello |
| `.min_second(self, n: Int) -> TermSplit` | Imposta la dimensione minima del secondo pannello |
| `.layout(&self, area: Rect, state: &SplitState) -> (Rect, Rect, Rect)` | Calcola i rettangoli `(first_pane, divider, second_pane)` |
| `.render_divider(&self, area: Rect, buf: &mut Buffer, state: &SplitState)` | Disegna il divisore nel rettangolo del divisore |
| `SplitState.ratio(r: Float) -> SplitState` | Inizializza il rapporto del primo pannello limitato a `[0.0, 1.0]` |
| `SplitState.fixed(n: Int) -> SplitState` | Inizializza il numero fisso di celle del primo pannello (`>= 0`) |
| `state.resize(&mut self, delta: Int, available: Int, min_first: Int, min_second: Int)` | Regola la posizione del divisore di `delta` celle entro i limiti |
| `state.set_ratio(&mut self, r: Float)` / `.set_fixed(&mut self, n: Int)` | Cambia la modalità di dimensionamento e il valore |
| `state.focus_next(&mut self)` | Commuta `focused_pane` tra `0` e `1` |
| `state.handle_resize_key(&mut self, split: &TermSplit, area: Rect, ke: KeyEvent, step: Int) -> Bool` | Gestisce il ridimensionamento con `Ctrl+Freccia` lungo l'asse di divisione |
| `state.handle_mouse(&mut self, split: &TermSplit, area: Rect, me: MouseEvent) -> Bool` | Traccia il trascinamento con il pulsante sinistro sul divisore |

## Altri widget {#other-widgets}

I widget rimanenti sono documentati con esempi nel
[catalogo dei widget](../widgets/overview.md). Ciascuno implementa `Widget` o
`StatefulWidget`; i rispettivi costruttori e metodi di configurazione principali
sono:

| Widget | Protocollo | Costruttori e note |
| --- | --- | --- |
| `TermGauge` (riesportato come `Gauge`) | `Widget` | `TermGauge.new()` — concatena `.ratio(Float)` o `.percent(Int)`, `.label(TextSpan)` / `.label_text(Text)`, `.block(Block)`, `.gauge_style(Style)`, `.style(Style)`, `.use_unicode(Bool)` |
| `Tabs` | `Widget` | `Tabs.new(titles: List<Text>)` o `Tabs.from_lines(titles: List<Line>)` — concatena `.select(Int)`, `.block(Block)`, `.divider(Text)`, `.padding(left: Int, right: Int)` |
| `Scrollbar` | `StatefulWidget` (`ScrollbarState`) | `Scrollbar.vertical()` o `Scrollbar.horizontal()` (nessun `Scrollbar.new`); `ScrollbarState.new(content_length: Int, viewport_length: Int)` |
| `Canvas` | `Widget`, `Styled` | `Canvas.new()` — concatena `.mode(CanvasMode)` (modalità di dispatch usata da `render`), `.x_bounds(min: Float, max: Float)`, `.y_bounds(min: Float, max: Float)`, `.paint(shape: Heap<dyn Shape>)` (nota: `.marker(Marker)` viene memorizzato ma al momento è ignorato da `render`) |
| `Sparkline` | `Widget` | `Sparkline.new(data: List<Float>)` o `Sparkline.empty()` — concatena `.data(List<Float>)`, `.max(Float)`, `.direction(SparkDirection)`, `.bar_set(BarSet)` |
| `BarChart` | `Widget` | `BarChart.new(groups: List<BarGroup>)` o `BarChart.empty()` — `Bar.new(value: Float)`, `BarGroup.new(bars)` / `BarGroup.labeled(label, bars)` |
| `Tree<T>` | `StatefulWidget` (`TreeState`), `Styled` | `Tree.new(items: List<TreeItem<T>>)` — `TreeItem.leaf(text: Line, data: T)` o `TreeItem.node(text: Line, children: List<TreeItem<T>>, data: T)` |
| `Menu` | `StatefulWidget` (`MenuState`), `Styled` | `Menu.new(items: List<MenuItem>)` — `MenuItem.new(label: Text)` o `MenuItem.separator()` |
| `Dialog` | `StatefulWidget` (`DialogState`) | `Dialog.new(body: Text)` — `DialogButton.new(label: Text)` o `DialogButton.styled(label: Text, style: Style, focused_style: Style)` |
| `Spinner` | `StatefulWidget` (`SpinnerState`) | `Spinner.new(frames: SpinnerFrames)` o scorciatoie `Spinner.dots()`, `.line()`, `.moon()`, `.earth()`, `.arrows()`, `.blocks()` |
| `Notification` | `Widget` | `Notification.info(msg: Text)`, `.warning(msg: Text)`, `.error(msg: Text)`, `.success(msg: Text)` (nessun `Notification.new`) |
