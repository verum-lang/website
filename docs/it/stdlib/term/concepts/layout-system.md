---
sidebar_position: 5
title: Layout
description: "Rect, LayoutConstraint, FlexLayout, GridLayout: tre motori di layout complementari."
locale: "it"
canonicalId: "stdlib/term/concepts/layout-system"
canonicalSha256: "98913873425fff36"
slug: "/it/docs/stdlib/term/concepts/layout-system"
status: partial
status_detail: "Guida concettuale a core.term.layout; core-tests/term/layout/{rect, flex, grid, responsive, shortcuts} passano sotto l'interprete (partial) accanto alla copertura parziale in core-tests/term/layout/constraint, mentre la parità AOT nativa è tracciata separatamente."
---

# Layout {#layout}

`core.term.layout` fornisce tre motori di layout. Non sono alternative tra loro;
ciascuno è lo strumento giusto per un diverso tipo di problema. Tutti e tre producono
aree `Rect` (`List<Rect>` da `TermLayout` e `FlexLayout`,
`List<List<Rect>>` da `GridLayout`), quindi puoi annidarli e mescolarli
liberamente all'interno di una singola vista.

## Avvio rapido {#quick-start}

```verum
mount core.collections.list.List;
mount core.term.layout.rect.{Margin, Rect};
mount core.term.layout.flex.{FlexLayout, FlexItem};
mount core.term.layout.grid.{GridLayout, GridTrack};

fn main() {
    let screen = Rect.new(0, 0, 80, 24).inner(Margin.uniform(1));
    assert_eq(screen.width(), 78);
    assert_eq(screen.height(), 22);

    // Layout 1-D a riga con barra laterale fissa + pannello principale espandibile.
    let flex_items: List<FlexItem> = [FlexItem.new().fixed(20), FlexItem.new().grow(1.0)];
    let panes = FlexLayout.row().gap(2).compute(screen, &flex_items);
    assert_eq(panes[0].width(), 20);
    assert_eq(panes[1].width(), 56);

    // Griglia 2-D all'interno del pannello principale.
    let cols: List<GridTrack> = [GridTrack.Fr(1.0), GridTrack.Fr(1.0)];
    let rows: List<GridTrack> = [GridTrack.Fixed(4), GridTrack.Auto];
    let cells = GridLayout.new(cols, rows).gap(2).compute(&panes[1]);
    assert_eq(cells.len(), 2);
    assert_eq(cells[0][0].width(), 27);
    assert_eq(cells[1][0].height(), 16);
    print("term layout quick start ok\n");
}
```

## `Rect` {#rect}

I motori di layout producono rettangoli in celle del terminale e i widget vi renderizzano
all'interno. L'origine si trova in alto a sinistra. Aumentare `x` sposta verso destra e aumentare
`y` sposta verso il basso. I bordi destro e inferiore sono esclusivi.

```verum
mount core.term.layout.{Margin, Rect};

fn main() {
    let content = Rect.new(0, 0, 20, 8).inner(Margin.uniform(1));
    assert_eq(content.x, 1);
    assert_eq(content.width(), 18);
    assert_eq(content.height(), 6);
}
```

## `Constraint` — divisore lineare {#constraint-linear-splitter}

Il motore più semplice: divide un `Rect` lungo un asse secondo un elenco di regole
di dimensionamento. `core.term.layout` definisce `LayoutConstraint` e `TermLayout` e li
riesporta anche sotto gli alias abbreviati `Constraint` e `Layout`.

```verum
public type LayoutConstraint is
    | Length(Int)
    | Min(Int)
    | Max(Int)
    | Percentage(Int)
    | Ratio(Int, Int)
    | Fill(Int);

let chunks = TermLayout.vertical()
    .constraints([
        LayoutConstraint.Length(3),
        LayoutConstraint.Fill(1),
        LayoutConstraint.Length(1),
    ])
    .split(frame.size());
```

Il risolutore elabora i vincoli in cinque passaggi greedy in ordine di priorità:
`Length` → `Min`/`Max` → `Percentage` → `Ratio` → `Fill`.

- `Length(n)` richiede esattamente `n` celle (limitato allo spazio rimanente).
- `Min(n)` garantisce almeno `n` celle e `Max(n)` impone un massimo di `n` celle.
- `Percentage(p)` prende `p / 100` dello spazio disponibile (limitato a `0..100` e allo spazio rimanente).
- `Ratio(num, den)` prende `num / den` dello spazio rimanente dopo i passaggi precedenti.
- `Fill(w)` è la variante greedy: tutti i vincoli `Fill` si dividono lo spazio rimanente in proporzione a `w`, assegnando l'eventuale resto di arrotondamento all'ultima voce `Fill`.

Usa `TermLayout` quando hai una suddivisione monodimensionale (barra degli strumenti / area principale /
barra di stato) e non hai bisogno dell'a capo automatico.

## `Flex` — CSS Flexbox Level 1 {#flex-css-flexbox-level-1}

```mermaid
flowchart LR
    direction LR
    C["Rect contenitore"] --> Items
    Items -->|flex-grow/shrink| G["Crescita"]
    Items -->|flex-basis| B["Base"]
    Items -->|justify-content| J["Giustificazione"]
    Items -->|align-items| A["Allineamento trasversale"]
    A --> Out["List&lt;Rect&gt;"]
```

CSS Flexbox completo:

* `FlexDirection`: `Row | RowReverse | Column | ColumnReverse`
* `FlexWrap`: `NoWrap | Wrap | WrapReverse`
* `JustifyContent`: `FlexStart | FlexEnd | Center | SpaceBetween | SpaceAround | SpaceEvenly`
* `AlignItems`: `Stretch | FlexStart | FlexEnd | Center | Baseline`
* `AlignContent`: `FlexStart | FlexEnd | Center | Stretch | SpaceBetween | SpaceAround`
* `FlexBasis`: `Auto | Fixed(Int) | Percentage(Int)`
* Costruttori per singolo elemento `FlexItem`: `.fixed(n)`, `.percentage(p)`, `.grow(g)`, `.shrink(s)`, `.min(n)`, `.max(n)`, `.align(alignment)`.

L'algoritmo di crescita/contrazione segue la specifica CSS — gli elementi che raggiungono un
limite `min_size` o `max_size` vengono congelati, poi lo spazio libero rimanente
viene ridistribuito tra gli elementi non congelati finché tutti non sono congelati o non
c'è più spazio da distribuire.

```verum
let layout = FlexLayout.row()
    .justify(JustifyContent.SpaceBetween)
    .align_items(AlignItems.Center)
    .gap(1);

let items = [
    FlexItem.new().fixed(10),
    FlexItem.new().grow(1.0),
    FlexItem.new().fixed(15),
];

let rects = layout.compute(frame.size(), &items);
```

Usa `FlexLayout` per barre degli strumenti, righe estese orizzontalmente, griglie di schede
con ritorno a capo e qualsiasi layout 1-D che richieda il controllo di crescita per singolo elemento.

## `Grid` — CSS Grid Level 1 {#grid-css-grid-level-1}

Tracce bidimensionali con dimensionamento in stile CSS:

```verum
public type GridTrack is
    | Fixed(Int)            // conteggio esatto di celle
    | Fr(Float)             // frazione dello spazio rimanente
    | MinMax(Int, Int)      // conteggio minimo e massimo di celle
    | Auto;                 // trattato come Fr(1.0) nel layout

let grid = GridLayout.new(
        [GridTrack.Fr(1.0), GridTrack.Fr(2.0), GridTrack.Fixed(20)],
        [GridTrack.Fixed(3), GridTrack.Fr(1.0)],
    )
    .gap(1);

let area = frame.size();
let cells = grid.compute(&area);  // List<List<Rect>>, [row][col]
```

Usa `GridLayout` (con `.gap(n)`, `.column_gap(n)` o `.row_gap(n)`) per
dashboard, moduli con colonne etichetta/valore e ovunque desideri
righe *e* colonne coerenti allo stesso tempo.

## Scorciatoie {#shortcuts}

I layout più comuni sono già pronti in `core.term.layout.shortcuts`:

```verum
mount core.term.layout.shortcuts.*;

let (header, body, footer) = header_body_footer(area, 3, 1);
let (sidebar, main)        = sidebar_main(area, 25);
let cols                   = equal_columns(area, 4);
let rows                   = equal_rows(area, 3);
let centered_area          = centered(area, 60, 20);  // riquadro 60×20 al centro
```

Sono inoltre disponibili `percentage_split(area, &pcts)` e `percentage_rows(area, &pcts)`
per suddivisioni basate su percentuali.

## Reattivo {#responsive}

`core.term.layout.responsive` definisce `Breakpoint` come un record con quattro
soglie standard di larghezza: `MOBILE` (`0..79` colonne), `TABLET` (`80..119`
colonne), `DESKTOP` (`120..159` colonne) e `WIDE` (`160+` colonne).

```verum
mount core.term.layout.responsive.{
    Breakpoint, MOBILE, TABLET, DESKTOP, WIDE,
    current_breakpoint, matches_breakpoint, responsive,
};

public fn current_breakpoint(width: Int) -> Breakpoint;
public fn matches_breakpoint(width: Int, bp: &Breakpoint) -> Bool;
```

Usa `matches_breakpoint` o `responsive` in `view()` per scegliere un
layout diverso in base alla larghezza del terminale:

```verum
if !matches_breakpoint(area.width(), &DESKTOP) {
    render_stacked(frame);
} else {
    render_side_by_side(frame);
}
```

Rispondi ai ridimensionamenti del terminale tramite `Event.Resize(ResizeEvent)`, oppure usa
`Subscription.Interval` (`core.term.app.subscription.interval`) per
aggiornamenti periodici.

## Scegliere un motore {#choosing-a-layout-engine}

| Problema | Motore |
|---|---|
| "Barra degli strumenti + area principale + barra di stato" | `TermLayout` (`LayoutConstraint`) |
| "Due colonne, il lato destro cresce" | `FlexLayout` |
| "Manda a capo le schede a N per riga" | `FlexLayout` con `FlexWrap.Wrap` |
| "Pannello sinistro fisso a 30 colonne, il destro riempie" | scorciatoia `sidebar_main` |
| "Dashboard con riga di intestazione + griglia di schede" | `TermLayout` + `GridLayout` |
| "Modulo con colonna etichette e colonna input" | `GridLayout` |
| "Divisione ridimensionabile a due pannelli" | widget [`Split`](../widgets/overview.md) (`TermSplit`) |
