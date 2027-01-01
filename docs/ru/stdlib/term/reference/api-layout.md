---
sidebar_position: 3
title: "Справочник API — компоновка"
description: "Rect, LayoutConstraint, TermLayout, Flex, FlexLayout, GridLayout, адаптивность."
locale: "ru"
canonicalId: "stdlib/term/reference/api-layout"
canonicalSha256: "e520753f07b3a8a6"
slug: "/ru/docs/stdlib/term/reference/api-layout"
status: partial
status_detail: "core-tests/term/layout/{rect, flex, grid, responsive, shortcuts} проходят в интерпретаторе (частичное покрытие) наряду с частичным покрытием в core-tests/term/layout/constraint; паритет нативного AOT отслеживается отдельно."
---

# Справочник API — компоновка {#api-reference-layout}

Все типы находятся в `core.term.layout`. Пошаговое руководство приведено на
[странице концепции компоновки](../concepts/layout-system.md).

## Быстрый старт {#quick-start}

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

Прямоугольник задаёт полуоткрытый диапазон ячеек терминала. Создавайте его
через `Rect.new(x, y, width, height)`. Координаты начала знаковые и доступны
для записи. Конструктор ограничивает отрицательные размеры нулём. Для чтения
размеров используйте `width()` и `height()`. В `core.term.layout.rect` также
определён тип `Position` (`{ public x: Int, public y: Int }`) с методами
`Position.new(x, y)`, `Position.origin()` и `distance(&other)` для
манхэттенского расстояния.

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

| Операция | Результат |
| --- | --- |
| `left()`, `top()` | Координаты первой ячейки |
| `right()`, `bottom()` | Исключающие конечные координаты |
| `area()`, `is_empty()` | Количество ячеек и признак нулевого размера по одной из осей |
| `contains(x, y)`, `clamp_position(x, y)` | Проверка принадлежности или ограничение точки границами; пустая ось ограничивается до начала координат |
| `inner(margin)`, `centered(width, height)` | Внутренняя область с отступами или центрирование прямоугольника, помещающегося внутри |
| `intersection(&other)`, `union(&other)` | Пересечение или описывающий прямоугольник |
| `split_horizontal(at)`, `split_vertical(at)` | Два прямоугольника, разделённые по ограниченному смещению от левого или верхнего края |

## `Margin` {#margin}

Знаковые поля: `top`, `right`, `bottom` и `left`. Используйте `Margin.ZERO`,
`Margin.uniform(n)`, `Margin.horizontal(n)`, `Margin.vertical(n)` или
`Margin.symmetric(horizontal, vertical)`. Методы `total_horizontal()` и
`total_vertical()` возвращают сумму соответствующих сторон.

## `LayoutConstraint` {#layoutconstraint}

Для терминальной компоновки используйте `LayoutConstraint` и `TermLayout`.
Модуль `core.term.layout` также реэкспортирует краткие псевдонимы `Constraint`
и `Layout`, однако неквалифицированные имена `Constraint` и `Layout` есть и в
других модулях стандартной библиотеки (`core.database.sqlite.native.vtabs.protocol.Constraint`,
`core.mem.Layout` и `core.math.tensor.Layout`). Ось разбиения выбирается
конструктором (`TermLayout.horizontal()` или `TermLayout.vertical()`).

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

| Метод | Действие |
| --- | --- |
| `TermLayout.horizontal() -> TermLayout` | Создаёт горизонтальную компоновку, делящую ширину на столбцы |
| `TermLayout.vertical() -> TermLayout` | Создаёт вертикальную компоновку, делящую высоту на строки |
| `.constraints(cs: List<LayoutConstraint>) -> TermLayout` | Задаёт ограничения размеров областей |
| `.margin(m: Margin) -> TermLayout` | Задаёт внешние отступы до разбиения |
| `.flex(f: Flex) -> TermLayout` | Задаёт режим распределения свободного места |
| `.spacing(n: Int) -> TermLayout` | Задаёт зазор в ячейках между соседними областями |
| `.split(&self, area: Rect) -> List<Rect>` | Решает ограничения в пять приоритетных проходов и возвращает по `Rect` на каждое ограничение |

## Flex-компоновка {#flex-layout}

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

| Метод | Действие |
| --- | --- |
| `FlexLayout.row() -> FlexLayout` | Создаёт строчный flex-контейнер с выравниванием по умолчанию без переноса |
| `FlexLayout.column() -> FlexLayout` | Создаёт столбцовый flex-контейнер |
| `.wrap(w: FlexWrap) -> FlexLayout` | Управляет однострочным режимом или переносом строк |
| `.justify(j: JustifyContent) -> FlexLayout` | Распределяет свободное место вдоль главной оси |
| `.align_items(a: AlignItems) -> FlexLayout` | Задаёт выравнивание элементов по умолчанию вдоль поперечной оси |
| `.align_content(ac: AlignContent) -> FlexLayout` | Распределяет перенесённые линии вдоль поперечной оси |
| `.gap(n: Int) -> FlexLayout` | Задаёт интервал в ячейках между соседними элементами |
| `.compute(&self, container: Rect, items: &List<FlexItem>) -> List<Rect>` | Вычисляет итоговые прямоугольники для всех элементов |
| `FlexItem.new() -> FlexItem` | Создаёт элемент по умолчанию (база `Auto`, `grow: 0.0`, `shrink: 1.0`) |
| `.grow(f: Float) -> FlexItem` | Задаёт коэффициент роста (`flex-grow`) |
| `.shrink(f: Float) -> FlexItem` | Задаёт коэффициент сжатия (`flex-shrink`) |
| `.fixed(n: Int) -> FlexItem` | Задаёт `FlexBasis.Fixed(n)` |
| `.percentage(p: Int) -> FlexItem` | Задаёт `FlexBasis.Percentage(p)` |
| `.min(n: Int) -> FlexItem` | Задаёт минимальный размер по главной оси |
| `.max(n: Int) -> FlexItem` | Задаёт максимальный размер по главной оси |
| `.align(a: AlignItems) -> FlexItem` | Переопределяет выравнивание по поперечной оси для элемента |

## Grid-компоновка {#grid-layout}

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

| Метод | Действие |
| --- | --- |
| `GridLayout.new(columns: List<GridTrack>, rows: List<GridTrack>) -> GridLayout` | Создаёт сетку по явным дорожкам столбцов и строк |
| `.column_gap(gap: Int) -> GridLayout` | Задаёт интервал в ячейках между столбцами (ограничивается `>= 0`) |
| `.row_gap(gap: Int) -> GridLayout` | Задаёт интервал в ячейках между строками (ограничивается `>= 0`) |
| `.gap(gap: Int) -> GridLayout` | Задаёт одновременно интервалы столбцов и строк (`>= 0`) |
| `.compute(&self, area: &Rect) -> List<List<Rect>>` | Вычисляет сетку и возвращает двумерный список `[строка][столбец]` |

## Готовые шаблоны {#shortcuts}

Все вспомогательные функции расположены в `core.term.layout.shortcuts` и
реэкспортируются из `core.term.layout`. Функция `equal_columns` добавляет
зазор в 1 ячейку между столбцами, а `equal_rows` использует нулевой зазор.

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

## Адаптивная компоновка {#responsive}

`Breakpoint` — это запись с полями `public min_width: Int` и `public name: Text` (реализующая `PartialEq`, `Eq`, `Clone` и `Debug`), а четыре
стандартных уровня являются константами модуля, поэтому приложения могут
определять собственные контрольные точки рядом с ними. Модуль `core.term.layout`
реэкспортирует `Breakpoint`, `MOBILE`, `TABLET`, `DESKTOP`, `WIDE`,
`current_breakpoint` и `responsive`; функции `matches_breakpoint` и
`responsive4` импортируются из `core.term.layout.responsive`.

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

Пороги: `mobile < 80 ≤ tablet < 120 ≤ desktop < 160 ≤ wide` — верхняя граница
равна 160 столбцам, а `current_breakpoint` сравнивает `min_width` от самой
широкой ступени к узкой.
