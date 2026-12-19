---
sidebar_position: 3
title: "Справочник API — компоновка"
description: "Rect, LayoutConstraint, TermLayout, Flex, FlexLayout, GridLayout, адаптивность."
locale: "ru"
canonicalId: "stdlib/term/reference/api-layout"
canonicalSha256: "5584a32f65edce21"
slug: "/ru/docs/stdlib/term/reference/api-layout"
---

# Справочник API — компоновка {#api-reference-layout}

Все типы находятся в модуле `core.term.layout`. Руководство по применению см. на
[странице концепций компоновки](../concepts/layout-system.md).

## `Rect` {#rect}

Прямоугольник охватывает полуоткрытый диапазон ячеек терминала. Создаётся с помощью
`Rect.new(x, y, width, height)`. Начальная точка имеет знаковый тип и доступна для
записи. Конструктор ограничивает отрицательные размеры снизу нулём. Размеры
считываются методами `width()` и `height()`.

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
| `area()`, `is_empty()` | Число ячеек и признак того, что хотя бы одно измерение равно нулю |
| `contains(x, y)`, `clamp_position(x, y)` | Проверка принадлежности или ограничение координат границами прямоугольника. Пустая ось ограничивается её началом. |
| `inner(margin)`, `centered(width, height)` | Внутренний отступ границ или центрирование прямоугольника, чьи размеры помещаются внутри |
| `intersection(&other)`, `union(&other)` | Пересечение или ограничивающий прямоугольник |
| `split_horizontal(at)`, `split_vertical(at)` | Два прямоугольника, разделённых по ограниченному смещению от левого или верхнего края |

## `Margin` {#margin}

Знаковые поля: `top`, `right`, `bottom` и `left`. Используйте `Margin.ZERO`,
`Margin.uniform(n)`, `Margin.horizontal(n)`, `Margin.vertical(n)` или
`Margin.symmetric(horizontal, vertical)`. Методы `total_horizontal()`
и `total_vertical()` суммируют соответствующие стороны.

## `LayoutConstraint` {#layoutconstraint}

Для компоновки терминала используйте `LayoutConstraint`. `core.database.Constraint` —
это отдельный тип.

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

// Из core/term/layout/constraint.vr. Тип называется `TermLayout`, а не
// `Layout` — имя `Layout` занято дважды в других модулях stdlib
// (`core/math/tensor.vr` делает его псевдонимом для `TensorLayout`, а
// `core/mem/allocator.vr` объявляет собственный тип), и голое имя `Layout` здесь
// разрешается в один из них.
//
// Направление выбирается КОНСТРУКТОРОМ, поэтому строителя
// `.direction(...)` нет.
public type TermLayout is {
    direction: Direction, constraints: List<LayoutConstraint>,
    margin: Margin, flex: Flex, spacing: Int,
};

TermLayout.horizontal() -> TermLayout
TermLayout.vertical()   -> TermLayout
    .constraints(cs: List<LayoutConstraint>) -> TermLayout
    .margin(m: Margin) -> TermLayout
    .flex(f: Flex) -> TermLayout
    .spacing(n: Int) -> TermLayout
    .split(&self, area: Rect) -> List<Rect>
```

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

public type AlignItems  is Stretch | FlexStart | FlexEnd | Center | Baseline;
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

| | |
|---|---|
| `FlexLayout.row()` |  |
| `FlexLayout.column()` |  |
| `.wrap(w)` |  |
| `.justify(j)` |  |
| `.align_items(a)` |  |
| `.align_content(ac)  .gap(n)` |  |
| `.compute(container: Rect, items: &List<FlexItem>) -> List<Rect>` |  |
| `FlexItem.new()` |  |
| `.grow(f: Float)` |  |
| `.shrink(f: Float)` |  |
| `.fixed(n: Int)` |  |
| `.percentage(p: Int) .min(n: Int)` |  |
| `.max(n: Int)` |  |
| `.align(a: AlignItems)` |  |

## Grid-компоновка {#grid-layout}

```verum
public type GridTrack is
    | Fixed(Int)
    | Fr(Float)
    | MinMax(Int, Int)
    | Auto;

public type GridLayout is { ... };

GridLayout.new(columns: List<GridTrack>, rows: List<GridTrack>)
    .gap(n: Int)                  // или .column_gap(n) / .row_gap(n)
    .compute(area: &Rect) -> List<List<Rect>>   // [строка][столбец]
```

## Быстрые функции (Shortcuts) {#shortcuts}

```verum
mount core.term.layout.shortcuts.*;

fn header_body_footer(area: Rect, header_h: Int, footer_h: Int) -> (Rect, Rect, Rect);
fn sidebar_main(area: Rect, sidebar_width: Int) -> (Rect, Rect);
fn centered(area: Rect, width: Int, height: Int) -> Rect;
fn equal_columns(area: Rect, n: Int) -> List<Rect>;
fn equal_rows(area: Rect, n: Int) -> List<Rect>;
fn percentage_split(area: Rect, percentages: &List<Int>) -> List<Rect>;
fn percentage_rows(area: Rect, percentages: &List<Int>) -> List<Rect>;
```

## Адаптивность {#responsive}

`Breakpoint` — это ЗАПИСЬ, содержащая собственные порог и имя, а не сумма
четырёх вариантов. Четыре стандартные точки излома являются КОНСТАНТАМИ модуля,
так что проект может определить собственные рядом с ними.

```verum
public type Breakpoint is { min_width: Int, name: Text };

public const MOBILE:  Breakpoint = Breakpoint { min_width:   0, name: "mobile"  };
public const TABLET:  Breakpoint = Breakpoint { min_width:  80, name: "tablet"  };
public const DESKTOP: Breakpoint = Breakpoint { min_width: 120, name: "desktop" };
public const WIDE:    Breakpoint = Breakpoint { min_width: 160, name: "wide"    };

public fn current_breakpoint(width: Int) -> Breakpoint;
```

Пороги: `mobile < 80 ≤ tablet < 120 ≤ desktop < 160 ≤ wide` — последняя
граница равна 160, и `current_breakpoint` сравнивает с `min_width`, начиная
с самого широкого диапазона вниз.
