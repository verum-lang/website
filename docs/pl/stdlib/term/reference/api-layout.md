---
sidebar_position: 3
title: Dokumentacja API — układ
description: Rect, LayoutConstraint, TermLayout, Flex, FlexLayout, GridLayout, układ responsywny.
locale: "pl"
canonicalId: "stdlib/term/reference/api-layout"
canonicalSha256: "e520753f07b3a8a6"
slug: "/pl/docs/stdlib/term/reference/api-layout"
status: partial
status_detail: "core-tests/term/layout/{rect, flex, grid, responsive, shortcuts} przechodzą w interpreterze (partial) obok częściowego pokrycia w core-tests/term/layout/constraint; parytet natywnego AOT jest śledzony osobno."
---

# Dokumentacja API — układ {#api-reference-layout}

Wszystkie typy znajdują się w `core.term.layout`. Zobacz [stronę opisującą koncepcje
układu](../concepts/layout-system.md), aby zapoznać się z przewodnikiem użycia.

## Szybki start {#quick-start}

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

Prostokąt obejmuje półotwarty zakres komórek terminala. Utwórz go za pomocą
`Rect.new(x, y, width, height)`. Punkt początkowy jest ze znakiem i zapisywalny.
Konstruktor przycina ujemne wymiary do zera. Odczytaj wymiary za pomocą
`width()` oraz `height()`. `core.term.layout.rect` udostępnia także `Position`
(`{ public x: Int, public y: Int }`) z metodami `Position.new(x, y)`,
`Position.origin()` oraz `distance(&other)` dla metryki Manhattan.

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

| Operacja | Wynik |
| --- | --- |
| `left()`, `top()` | Współrzędne pierwszej komórki |
| `right()`, `bottom()` | Wyłączne współrzędne końcowe |
| `area()`, `is_empty()` | Liczba komórek oraz informacja, czy któryś wymiar wynosi zero |
| `contains(x, y)`, `clamp_position(x, y)` | Sprawdza przynależność lub ogranicza pozycję do granic. Pusta oś jest ograniczana do swojego początku. |
| `inner(margin)`, `centered(width, height)` | Wcina granice lub centruje prostokąt o wymiarach mieszczących się w ich obrębie |
| `intersection(&other)`, `union(&other)` | Część wspólna lub prostokąt otaczający |
| `split_horizontal(at)`, `split_vertical(at)` | Dwa prostokąty podzielone przy ograniczonym przesunięciu od lewej lub górnej krawędzi |

## `Margin` {#margin}

Pola ze znakiem to `top`, `right`, `bottom` i `left`. Użyj `Margin.ZERO`,
`Margin.uniform(n)`, `Margin.horizontal(n)`, `Margin.vertical(n)` lub
`Margin.symmetric(horizontal, vertical)`. Metody `total_horizontal()`
i `total_vertical()` sumują odpowiednie strony.

## `LayoutConstraint` {#layoutconstraint}

Do układu terminala używaj `LayoutConstraint` i `TermLayout`.
`core.term.layout` reeksportuje także skrócone aliasy `Constraint` i
`Layout`, jednak gołe `Constraint` i `Layout` istnieją również w innych modułach
biblioteki standardowej (`core.database.sqlite.native.vtabs.protocol.Constraint`, `core.mem.Layout` oraz
`core.math.tensor.Layout`). Oś podziału wybiera się przez konstruktor
(`TermLayout.horizontal()` lub `TermLayout.vertical()`).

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

| Metoda | Działanie |
| --- | --- |
| `TermLayout.horizontal() -> TermLayout` | Tworzy układ poziomy dzielący szerokość na kolumny |
| `TermLayout.vertical() -> TermLayout` | Tworzy układ pionowy dzielący wysokość na wiersze |
| `.constraints(cs: List<LayoutConstraint>) -> TermLayout` | Ustawia ograniczenia rozmiaru dla poszczególnych paneli |
| `.margin(m: Margin) -> TermLayout` | Ustawia zewnętrzne wcięcie marginesu przed podziałem |
| `.flex(f: Flex) -> TermLayout` | Ustawia tryb rozdziału wolnej przestrzeni |
| `.spacing(n: Int) -> TermLayout` | Ustawia odstęp w komórkach między sąsiednimi panelami |
| `.split(&self, area: Rect) -> List<Rect>` | Rozwiązuje ograniczenia w pięciu przebiegach priorytetowych i zwraca jeden `Rect` na ograniczenie |

## Układ Flex {#flex-layout}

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

| Metoda | Działanie |
| --- | --- |
| `FlexLayout.row() -> FlexLayout` | Tworzy kontener flex w kierunku wierszy z domyślnym wyrównaniem i bez zawijania |
| `FlexLayout.column() -> FlexLayout` | Tworzy kontener flex w kierunku kolumn |
| `.wrap(w: FlexWrap) -> FlexLayout` | Steruje pojedynczą linią względem zawijanych linii flex |
| `.justify(j: JustifyContent) -> FlexLayout` | Rozdziela pozostałą przestrzeń wzdłuż osi głównej |
| `.align_items(a: AlignItems) -> FlexLayout` | Ustawia domyślne wyrównanie elementów wzdłuż osi poprzecznej |
| `.align_content(ac: AlignContent) -> FlexLayout` | Rozdziela zawinięte linie wzdłuż osi poprzecznej |
| `.gap(n: Int) -> FlexLayout` | Ustawia odstęp w komórkach między sąsiednimi elementami |
| `.compute(&self, container: Rect, items: &List<FlexItem>) -> List<Rect>` | Oblicza wypozycjonowane prostokąty dla wszystkich elementów |
| `FlexItem.new() -> FlexItem` | Tworzy domyślny element (podstawa `Auto`, `grow: 0.0`, `shrink: 1.0`) |
| `.grow(f: Float) -> FlexItem` | Ustawia wagę rozciągania (flex-grow) |
| `.shrink(f: Float) -> FlexItem` | Ustawia wagę kurczenia (flex-shrink) |
| `.fixed(n: Int) -> FlexItem` | Ustawia `FlexBasis.Fixed(n)` |
| `.percentage(p: Int) -> FlexItem` | Ustawia `FlexBasis.Percentage(p)` |
| `.min(n: Int) -> FlexItem` | Ustawia minimalny rozmiar w osi głównej |
| `.max(n: Int) -> FlexItem` | Ustawia maksymalny rozmiar w osi głównej |
| `.align(a: AlignItems) -> FlexItem` | Nadpisuje wyrównanie w osi poprzecznej dla tego elementu |

## Układ siatki (Grid) {#grid-layout}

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

| Metoda | Działanie |
| --- | --- |
| `GridLayout.new(columns: List<GridTrack>, rows: List<GridTrack>) -> GridLayout` | Tworzy siatkę na podstawie jawnych ścieżek kolumn i wierszy |
| `.column_gap(gap: Int) -> GridLayout` | Ustawia odstęp w komórkach między kolumnami (ograniczony do `>= 0`) |
| `.row_gap(gap: Int) -> GridLayout` | Ustawia odstęp w komórkach między wierszami (ograniczony do `>= 0`) |
| `.gap(gap: Int) -> GridLayout` | Ustawia oba odstępy: między kolumnami i między wierszami (ograniczone do `>= 0`) |
| `.compute(&self, area: &Rect) -> List<List<Rect>>` | Wyznacza ścieżki i zwraca dwuwymiarową siatkę indeksowaną jako `[row][column]` |

## Skróty {#shortcuts}

Wszystkie funkcje pomocnicze znajdują się w `core.term.layout.shortcuts` i są
reeksportowane z `core.term.layout`. `equal_columns` stosuje odstęp 1 komórki
między kolumnami; `equal_rows` używa zerowego odstępu.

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

## Układ responsywny {#responsive}

`Breakpoint` to rekord zawierający pola `public min_width: Int` i `public name: Text` (implementujący `PartialEq`, `Eq`, `Clone` oraz `Debug`), a cztery
standardowe poziomy są stałymi modułowymi, dzięki czemu aplikacje mogą definiować obok nich własne
punkty przerwania. `core.term.layout` reeksportuje `Breakpoint`, `MOBILE`,
`TABLET`, `DESKTOP`, `WIDE`, `current_breakpoint` i `responsive`;
`matches_breakpoint` oraz `responsive4` importuje się z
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

Progi: `mobile < 80 ≤ tablet < 120 ≤ desktop < 160 ≤ wide` — najszersza
granica to 160 kolumn, a `current_breakpoint` porównuje wartość z `min_width`
poczynając od najszerszej.
