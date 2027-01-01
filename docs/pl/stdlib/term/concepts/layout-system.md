---
sidebar_position: 5
title: Układ
description: Rect, LayoutConstraint, FlexLayout, GridLayout — trzy uzupełniające się silniki układu.
locale: "pl"
canonicalId: "stdlib/term/concepts/layout-system"
canonicalSha256: "98913873425fff36"
slug: "/pl/docs/stdlib/term/concepts/layout-system"
status: partial
status_detail: "Przewodnik koncepcyjny po core.term.layout; core-tests/term/layout/{rect, flex, grid, responsive, shortcuts} przechodzą w interpreterze (partial) obok częściowego pokrycia w core-tests/term/layout/constraint, podczas gdy parytet natywnego AOT jest śledzony osobno."
---

# Układ {#layout}

Moduł `core.term.layout` dostarcza trzy silniki układu. Nie są one względem siebie alternatywami;
każdy jest właściwym narzędziem dla innego kształtu problemu. Wszystkie trzy zwracają
obszary `Rect` (`List<Rect>` z `TermLayout` i `FlexLayout`,
`List<List<Rect>>` z `GridLayout`), dzięki czemu możesz je swobodnie zagnieżdżać i łączyć
wewnątrz jednego widoku.

## Szybki start {#quick-start}

```verum
mount core.collections.list.List;
mount core.term.layout.rect.{Margin, Rect};
mount core.term.layout.flex.{FlexLayout, FlexItem};
mount core.term.layout.grid.{GridLayout, GridTrack};

fn main() {
    let screen = Rect.new(0, 0, 80, 24).inner(Margin.uniform(1));
    assert_eq(screen.width(), 78);
    assert_eq(screen.height(), 22);

    // Jednowymiarowy układ wierszowy ze stałym panelem bocznym + rozciągającym się panelem głównym.
    let flex_items: List<FlexItem> = [FlexItem.new().fixed(20), FlexItem.new().grow(1.0)];
    let panes = FlexLayout.row().gap(2).compute(screen, &flex_items);
    assert_eq(panes[0].width(), 20);
    assert_eq(panes[1].width(), 56);

    // Siatka 2-D wewnątrz panelu głównego.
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

Silniki układu tworzą prostokąty w komórkach terminala, a widżety renderują wewnątrz
nich. Początek układu współrzędnych znajduje się w lewym górnym rogu. Zwiększanie `x` przesuwa w prawo, a zwiększanie
`y` przesuwa w dół. Prawa i dolna krawędź są wykluczone (przedział prawostronnie otwarty).

```verum
mount core.term.layout.{Margin, Rect};

fn main() {
    let content = Rect.new(0, 0, 20, 8).inner(Margin.uniform(1));
    assert_eq(content.x, 1);
    assert_eq(content.width(), 18);
    assert_eq(content.height(), 6);
}
```

## `Constraint` — podział liniowy {#constraint-linear-splitter}

Najprostszy silnik: dzieli jeden prostokąt `Rect` wzdłuż jednej osi według listy reguł
wymiarowania. `core.term.layout` definiuje `LayoutConstraint` i `TermLayout`, a także
eksportuje je ponownie pod skróconymi aliasami `Constraint` i `Layout`.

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

Solwer rozwiązuje ograniczenia w pięciu zachłannych przebiegach w kolejności priorytetów:
`Length` → `Min`/`Max` → `Percentage` → `Ratio` → `Fill`.

- `Length(n)` rezerwuje dokładnie `n` komórek (ograniczone do pozostałego miejsca).
- `Min(n)` gwarantuje co najmniej `n` komórek, a `Max(n)` ogranicza maksymalnie do `n` komórek.
- `Percentage(p)` zajmuje `p / 100` dostępnej przestrzeni (ograniczone do `0..100` oraz pozostałego miejsca).
- `Ratio(num, den)` zajmuje `num / den` pozostałego miejsca po wcześniejszych przebiegach.
- `Fill(w)` jest wariantem zachłannym: wszystkie ograniczenia `Fill` dzielą pozostałą przestrzeń proporcjonalnie do wagi `w`, a ewentualna reszta z zaokrąglenia przypada ostatniemu wpisowi `Fill`.

Użyj `TermLayout`, gdy potrzebujesz jednowymiarowego podziału (pasek narzędzi / treść główna /
linia stanu) i nie potrzebujesz zawijania.

## `Flex` — CSS Flexbox Level 1 {#flex-css-flexbox-level-1}

```mermaid
flowchart LR
    direction LR
    C["Prostokąt kontenera"] --> Items
    Items -->|flex-grow/shrink| G["Rozciąganie/kurczenie"]
    Items -->|flex-basis| B["Baza"]
    Items -->|justify-content| J["Wyrównanie osi głównej"]
    Items -->|align-items| A["Wyrównanie osi poprzecznej"]
    A --> Out["List&lt;Rect&gt;"]
```

Pełny CSS Flexbox:

* `FlexDirection`: `Row | RowReverse | Column | ColumnReverse`
* `FlexWrap`: `NoWrap | Wrap | WrapReverse`
* `JustifyContent`: `FlexStart | FlexEnd | Center | SpaceBetween | SpaceAround | SpaceEvenly`
* `AlignItems`: `Stretch | FlexStart | FlexEnd | Center | Baseline`
* `AlignContent`: `FlexStart | FlexEnd | Center | Stretch | SpaceBetween | SpaceAround`
* `FlexBasis`: `Auto | Fixed(Int) | Percentage(Int)`
* Konstruktory per element `FlexItem`: `.fixed(n)`, `.percentage(p)`, `.grow(g)`, `.shrink(s)`, `.min(n)`, `.max(n)`, `.align(alignment)`.

Algorytm rozciągania/kurczenia podąża za specyfikacją CSS — elementy, które osiągną granicę
`min_size` lub `max_size`, zostają zamrożone, a następnie pozostała wolna przestrzeń
jest rozdzielana ponownie między niezamrożone elementy, aż wszystkie zostaną zamrożone lub zabraknie
miejsca do rozdysponowania.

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

Użyj `FlexLayout` do pasków narzędzi, rozciąganych poziomo wierszy, zawijanych siatek
kart oraz każdego układu 1-D wymagającego kontroli przyrostu poszczególnych elementów.

## `Grid` — CSS Grid Level 1 {#grid-css-grid-level-1}

Dwuwymiarowe ścieżki z wymiarowaniem w stylu CSS:

```verum
public type GridTrack is
    | Fixed(Int)            // exact cell count
    | Fr(Float)             // fractional remainder
    | MinMax(Int, Int)      // minimum and maximum cell count
    | Auto;                 // treated as Fr(1.0) in layout

let grid = GridLayout.new(
        [GridTrack.Fr(1.0), GridTrack.Fr(2.0), GridTrack.Fixed(20)],
        [GridTrack.Fixed(3), GridTrack.Fr(1.0)],
    )
    .gap(1);

let area = frame.size();
let cells = grid.compute(&area);  // List<List<Rect>>, [row][col]
```

Użyj `GridLayout` (z `.gap(n)`, `.column_gap(n)` lub `.row_gap(n)`) do
paneli monitorowania, formularzy z kolumnami etykiet i pól oraz wszędzie tam, gdzie potrzebujesz
jednocześnie spójnych wierszy *oraz* kolumn.

## Skróty {#shortcuts}

Najpopularniejsze układy są wstępnie przygotowane w `core.term.layout.shortcuts`:

```verum
mount core.term.layout.shortcuts.*;

let (header, body, footer) = header_body_footer(area, 3, 1);
let (sidebar, main)        = sidebar_main(area, 25);
let cols                   = equal_columns(area, 4);
let rows                   = equal_rows(area, 3);
let centered_area          = centered(area, 60, 20);  // 60×20 box in middle
```

Udostępniono również `percentage_split(area, &pcts)` oraz `percentage_rows(area, &pcts)` do
podziałów procentowych.

## Responsywność {#responsive}

`core.term.layout.responsive` definiuje `Breakpoint` jako typ rekordowy z czterema
standardowymi progami szerokości: `MOBILE` (`0..79` kol.), `TABLET` (`80..119`
kol.), `DESKTOP` (`120..159` kol.) oraz `WIDE` (`160+` kol.).

```verum
mount core.term.layout.responsive.{
    Breakpoint, MOBILE, TABLET, DESKTOP, WIDE,
    current_breakpoint, matches_breakpoint, responsive,
};

public fn current_breakpoint(width: Int) -> Breakpoint;
public fn matches_breakpoint(width: Int, bp: &Breakpoint) -> Bool;
```

Użyj `matches_breakpoint` lub `responsive` w funkcji `view()`, aby wybrać inny
układ w zależności od szerokości terminala:

```verum
if !matches_breakpoint(area.width(), &DESKTOP) {
    render_stacked(frame);
} else {
    render_side_by_side(frame);
}
```

Reaguj na zmiany rozmiaru terminala poprzez `Event.Resize(ResizeEvent)` lub użyj
`Subscription.Interval` (`core.term.app.subscription.interval`) do
okresowych aktualizacji.

## Wybór silnika {#choosing-a-layout-engine}

| Problem | Silnik |
|---|---|
| „Pasek narzędzi + część główna + pasek stanu” | `TermLayout` (`LayoutConstraint`) |
| „Dwie kolumny, prawa strona się rozciąga” | `FlexLayout` |
| „Zawijanie kart po N w wierszu” | `FlexLayout` z `FlexWrap.Wrap` |
| „Lewy panel stałe 30 kolumn, prawy wypełnia resztę” | Skrót `sidebar_main` |
| „Panel z wierszem nagłówka + siatką kart” | `TermLayout` + `GridLayout` |
| „Formularz z kolumną etykiet i kolumną pól” | `GridLayout` |
| „Dwupanelowy podział ze zmianą rozmiaru” | Widżet [`Split`](../widgets/overview.md) (`TermSplit`) |
