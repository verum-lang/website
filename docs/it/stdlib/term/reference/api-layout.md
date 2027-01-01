---
sidebar_position: 3
title: "Riferimento API — layout"
description: "API di layout: Rect, LayoutConstraint, TermLayout, Flex, FlexLayout, GridLayout e layout reattivo."
locale: "it"
canonicalId: "stdlib/term/reference/api-layout"
canonicalSha256: "e520753f07b3a8a6"
slug: "/it/docs/stdlib/term/reference/api-layout"
status: partial
status_detail: "core-tests/term/layout/{rect, flex, grid, responsive, shortcuts} passano sotto l'interprete (partial) accanto alla copertura parziale in core-tests/term/layout/constraint; la parità AOT nativa è tracciata separatamente."
---

# Riferimento API — layout {#api-reference-layout}

Tutti i tipi risiedono in `core.term.layout`. Vedi [la pagina concettuale sul
layout](../concepts/layout-system.md) per una guida all'uso.

## Avvio rapido {#quick-start}

```verum
mount core.collections.list.List;
mount core.term.layout.rect.Rect;
mount core.term.layout.shortcuts.header_body_footer;
mount core.term.layout.responsive.{current_breakpoint, matches_breakpoint, DESKTOP};
mount core.term.layout.grid.{GridLayout, GridTrack};

fn main() {
    let screen = Rect.new(0, 0, 120, 30);
    assert(matches_breakpoint(screen.width(), &DESKTOP));
    assert_eq(current_breakpoint(screen.width()).name, "desktop");

    let (header, body, footer) = header_body_footer(screen, 3, 1);
    assert_eq(header.height(), 3);
    assert_eq(body.height(), 26);
    assert_eq(footer.height(), 1);

    let cols: List<GridTrack> = [GridTrack.Fixed(30), GridTrack.Fr(1.0)];
    let rows: List<GridTrack> = [GridTrack.Fr(1.0), GridTrack.Fr(1.0)];
    let cells = GridLayout.new(cols, rows).compute(&body);
    assert_eq(cells[0][0].width(), 30);
    assert_eq(cells[0][1].width(), 90);
    print("term api-layout quick start ok\n");
}
```

## `Rect` {#rect}

Un rettangolo copre un intervallo semiaperto di celle del terminale. Costruiscilo con
`Rect.new(x, y, width, height)`. L'origine ha segno ed è scrivibile. Il
costruttore limita a zero le dimensioni negative. Leggi le dimensioni con
`width()` e `height()`. `core.term.layout.rect` fornisce anche `Position`
(`{ public x: Int, public y: Int }`) con `Position.new(x, y)`,
`Position.origin()` e `distance(&other)` per la distanza di Manhattan.

```verum
mount core.term.layout.Rect;

fn main() {
    let viewport = Rect.new(-2, 3, 10, 5);
    let (left, right) = viewport.split_horizontal(4);
    assert_eq(left.width(), 4);
    assert_eq(right.x, 2);
    assert_eq(right.height(), 5);
    assert(!viewport.contains(8, 3));
}
```

| Operazione | Risultato |
| --- | --- |
| `left()`, `top()` | Coordinate della prima cella |
| `right()`, `bottom()` | Coordinate finali esclusive |
| `area()`, `is_empty()` | Numero di celle e se una delle dimensioni è zero |
| `contains(x, y)`, `clamp_position(x, y)` | Verifica l'appartenenza o limita una posizione ai bordi. Un asse vuoto limita alla propria origine. |
| `inner(margin)`, `centered(width, height)` | Rientra i bordi oppure centra un rettangolo le cui dimensioni entrano all'interno |
| `intersection(&other)`, `union(&other)` | Sovrapposizione o rettangolo contenitore |
| `split_horizontal(at)`, `split_vertical(at)` | Due rettangoli divisi a un offset limitato dal bordo sinistro o superiore |

## `Margin` {#margin}

I campi con segno sono `top`, `right`, `bottom` e `left`. Usa `Margin.ZERO`,
`Margin.uniform(n)`, `Margin.horizontal(n)`, `Margin.vertical(n)` oppure
`Margin.symmetric(horizontal, vertical)`. I metodi `total_horizontal()`
e `total_vertical()` sommano i lati corrispondenti.

## `LayoutConstraint` {#layoutconstraint}

Usa `LayoutConstraint` e `TermLayout` per il layout del terminale.
`core.term.layout` riesporta anche gli alias brevi `Constraint` e
`Layout`, ma `Constraint` e `Layout` senza qualifica esistono anche in altri moduli
della libreria standard (`core.database.sqlite.native.vtabs.protocol.Constraint`, `core.mem.Layout` e
`core.math.tensor.Layout`). Scegli l'asse di suddivisione tramite il costruttore
(`TermLayout.horizontal()` o `TermLayout.vertical()`).

```verum
public type LayoutConstraint is
    | Length(Int)
    | Min(Int)
    | Max(Int)
    | Percentage(Int)
    | Ratio(Int, Int)
    | Fill(Int);

public type Direction is Horizontal | Vertical;

public type Flex is Start | Center | End | SpaceBetween | SpaceAround;

public type TermLayout is {
    direction: Direction,
    constraints: List<LayoutConstraint>,
    margin: Margin,
    flex: Flex,
    spacing: Int,
};
```

| Metodo | Effetto |
| --- | --- |
| `TermLayout.horizontal() -> TermLayout` | Crea un layout orizzontale che suddivide la larghezza in colonne |
| `TermLayout.vertical() -> TermLayout` | Crea un layout verticale che suddivide l'altezza in righe |
| `.constraints(cs: List<LayoutConstraint>) -> TermLayout` | Imposta i vincoli di dimensionamento per ciascun pannello |
| `.margin(m: Margin) -> TermLayout` | Imposta il margine esterno prima della suddivisione |
| `.flex(f: Flex) -> TermLayout` | Imposta la modalità di distribuzione dello spazio libero |
| `.spacing(n: Int) -> TermLayout` | Imposta lo spazio in celle tra pannelli adiacenti |
| `.split(&self, area: Rect) -> List<Rect>` | Risolve i vincoli in cinque passaggi prioritari e restituisce un `Rect` per vincolo |

## Layout flex {#flex-layout}

```verum
public type FlexLayout is {
    direction: FlexDirection,
    wrap: FlexWrap,
    justify_content: JustifyContent,
    align_items: AlignItems,
    align_content: AlignContent,
    gap: Int,
};

public type FlexDirection is Row | RowReverse | Column | ColumnReverse;
public type FlexWrap is NoWrap | Wrap | WrapReverse;

public type JustifyContent is
    | FlexStart | FlexEnd | Center
    | SpaceBetween | SpaceAround | SpaceEvenly;

public type AlignItems is Stretch | FlexStart | FlexEnd | Center | Baseline;
public type AlignContent is FlexStart | FlexEnd | Center | Stretch | SpaceBetween | SpaceAround;

public type FlexBasis is Auto | Fixed(Int) | Percentage(Int);

public type FlexItem is {
    basis: FlexBasis,
    grow: Float,
    shrink: Float,
    min_size: Maybe<Int>,
    max_size: Maybe<Int>,
    align_self: Maybe<AlignItems>,
};
```

| Metodo | Effetto |
| --- | --- |
| `FlexLayout.row() -> FlexLayout` | Crea un contenitore flex in direzione riga con allineamento predefinito e senza a capo |
| `FlexLayout.column() -> FlexLayout` | Crea un contenitore flex in direzione colonna |
| `.wrap(w: FlexWrap) -> FlexLayout` | Controlla riga singola rispetto alle righe flex con a capo |
| `.justify(j: JustifyContent) -> FlexLayout` | Distribuisce lo spazio rimanente lungo l'asse principale |
| `.align_items(a: AlignItems) -> FlexLayout` | Imposta l'allineamento predefinito lungo l'asse trasversale per gli elementi |
| `.align_content(ac: AlignContent) -> FlexLayout` | Distribuisce le righe andate a capo lungo l'asse trasversale |
| `.gap(n: Int) -> FlexLayout` | Imposta lo spazio in celle tra elementi adiacenti |
| `.compute(&self, container: Rect, items: &List<FlexItem>) -> List<Rect>` | Calcola i rettangoli posizionati per tutti gli elementi |
| `FlexItem.new() -> FlexItem` | Crea un elemento predefinito (base `Auto`, `grow: 0.0`, `shrink: 1.0`) |
| `.grow(f: Float) -> FlexItem` | Imposta il peso `flex-grow` |
| `.shrink(f: Float) -> FlexItem` | Imposta il peso `flex-shrink` |
| `.fixed(n: Int) -> FlexItem` | Imposta `FlexBasis.Fixed(n)` |
| `.percentage(p: Int) -> FlexItem` | Imposta `FlexBasis.Percentage(p)` |
| `.min(n: Int) -> FlexItem` | Imposta la dimensione minima sull'asse principale |
| `.max(n: Int) -> FlexItem` | Imposta la dimensione massima sull'asse principale |
| `.align(a: AlignItems) -> FlexItem` | Sovrascrive l'allineamento sull'asse trasversale per questo elemento |

## Layout a griglia {#grid-layout}

```verum
public type GridTrack is
    | Fixed(Int)
    | Fr(Float)
    | MinMax(Int, Int)
    | Auto;

public type GridLayout is {
    columns: List<GridTrack>,
    rows: List<GridTrack>,
    column_gap: Int,
    row_gap: Int,
};
```

| Metodo | Effetto |
| --- | --- |
| `GridLayout.new(columns: List<GridTrack>, rows: List<GridTrack>) -> GridLayout` | Crea una griglia da tracce esplicite di colonne e righe |
| `.column_gap(gap: Int) -> GridLayout` | Imposta la spaziatura in celle tra le colonne (limitata a `>= 0`) |
| `.row_gap(gap: Int) -> GridLayout` | Imposta la spaziatura in celle tra le righe (limitata a `>= 0`) |
| `.gap(gap: Int) -> GridLayout` | Imposta sia la spaziatura di colonna sia quella di riga (limitata a `>= 0`) |
| `.compute(&self, area: &Rect) -> List<List<Rect>>` | Risolve le tracce e restituisce una griglia 2D indicizzata come `[row][column]` |

## Scorciatoie {#shortcuts}

Tutti gli helper di comodità risiedono in `core.term.layout.shortcuts` e sono
riesportati da `core.term.layout`. `equal_columns` applica una spaziatura di 1 cella
tra le colonne; `equal_rows` usa spaziatura zero.

```verum
mount core.term.layout.shortcuts.*;

public fn header_body_footer(area: Rect, header_h: Int, footer_h: Int) -> (Rect, Rect, Rect);
public fn sidebar_main(area: Rect, sidebar_width: Int) -> (Rect, Rect);
public fn centered(area: Rect, width: Int, height: Int) -> Rect;
public fn equal_columns(area: Rect, n: Int) -> List<Rect>;
public fn equal_rows(area: Rect, n: Int) -> List<Rect>;
public fn percentage_split(area: Rect, percentages: &List<Int>) -> List<Rect>;
public fn percentage_rows(area: Rect, percentages: &List<Int>) -> List<Rect>;
```

## Layout reattivo {#responsive}

`Breakpoint` è un record che contiene `public min_width: Int` e `public name: Text` (implementando `PartialEq`, `Eq`, `Clone` e `Debug`), e i quattro
livelli standard sono costanti di modulo in modo che le applicazioni possano definire
breakpoint personalizzati accanto ad essi. `core.term.layout` riesporta `Breakpoint`, `MOBILE`,
`TABLET`, `DESKTOP`, `WIDE`, `current_breakpoint` e `responsive`;
`matches_breakpoint` e `responsive4` si importano da
`core.term.layout.responsive`.

```verum
public type Breakpoint is { public min_width: Int, public name: Text };

public const MOBILE:  Breakpoint = Breakpoint { min_width:   0, name: "mobile"  };
public const TABLET:  Breakpoint = Breakpoint { min_width:  80, name: "tablet"  };
public const DESKTOP: Breakpoint = Breakpoint { min_width: 120, name: "desktop" };
public const WIDE:    Breakpoint = Breakpoint { min_width: 160, name: "wide"    };

public fn current_breakpoint(width: Int) -> Breakpoint;
public fn matches_breakpoint(width: Int, bp: &Breakpoint) -> Bool;
public fn responsive<T>(width: Int, mobile: T, tablet: T, desktop: T) -> T;
public fn responsive4<T>(width: Int, mobile: T, tablet: T, desktop: T, wide: T) -> T;
```

Soglie: `mobile < 80 ≤ tablet < 120 ≤ desktop < 160 ≤ wide` — la soglia più ampia
è 160 colonne, e `current_breakpoint` confronta con `min_width`
a partire dalla più grande.
