---
sidebar_position: 3
title: "Довідник API — розмітка"
description: "Rect, LayoutConstraint, TermLayout, Flex, FlexLayout, GridLayout, адаптивна розмітка."
locale: "uk"
canonicalId: "stdlib/term/reference/api-layout"
canonicalSha256: "5584a32f65edce21"
slug: "/uk/docs/stdlib/term/reference/api-layout"
---

# Довідник API — розмітка {#api-reference-layout}

Усі типи містяться в `core.term.layout`. Посібник із використання див. на
[сторінці концепції розмітки](../concepts/layout-system.md).

## `Rect` {#rect}

Прямокутник охоплює напіввідкритий діапазон комірок термінала.
Створюйте його через `Rect.new(x, y, width, height)`. Початок координат
має знаковий тип і доступний для запису. Конструктор обмежує від'ємні
розміри нулем. Розміри зчитуються методами `width()` та `height()`.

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

| Операція | Результат |
| --- | --- |
| `left()`, `top()` | Координати першої комірки |
| `right()`, `bottom()` | Виключні кінцеві координати |
| `area()`, `is_empty()` | Кількість комірок і перевірка, чи дорівнює нулю будь-який вимір |
| `contains(x, y)`, `clamp_position(x, y)` | Перевірка належності або обмеження позиції межами. Порожня вісь фіксується до свого початку. |
| `inner(margin)`, `centered(width, height)` | Зменшення меж на відступи або центрування прямокутника, розміри якого вміщуються всередині |
| `intersection(&other)`, `union(&other)` | Перетин або охоплюючий прямокутник |
| `split_horizontal(at)`, `split_vertical(at)` | Два прямокутники, розділені на обмеженому зміщенні від лівого або верхнього краю |

## `Margin` {#margin}

Знакові поля: `top`, `right`, `bottom` і `left`. Використовуйте
`Margin.ZERO`, `Margin.uniform(n)`, `Margin.horizontal(n)`,
`Margin.vertical(n)` або `Margin.symmetric(horizontal, vertical)`. Методи
`total_horizontal()` і `total_vertical()` підсумовують відповідні сторони.

## `LayoutConstraint` {#layoutconstraint}

Для розмітки термінала використовуйте `LayoutConstraint`.
`core.database.Constraint` — це окремий тип.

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

// Із core/term/layout/constraint.vr. Тип називається `TermLayout`, а не
// `Layout` — ім'я `Layout` уже зайняте у двох інших місцях стандартної
// бібліотеки (`core/math/tensor.vr` робить його псевдонімом `TensorLayout`,
// а `core/mem/allocator.vr` оголошує власний тип), і некваліфікований
// `Layout` тут розв'язався б в один із них.
//
// Напрямок обирається КОНСТРУКТОРОМ, тому будівельника `.direction(...)`
// немає.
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

## Flex-розмітка {#flex-layout}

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

## Grid-розмітка {#grid-layout}

```verum
public type GridTrack is
    | Fixed(Int)
    | Fr(Float)
    | MinMax(Int, Int)
    | Auto;

public type GridLayout is { ... };

GridLayout.new(columns: List<GridTrack>, rows: List<GridTrack>)
    .gap(n: Int)                  // або .column_gap(n) / .row_gap(n)
    .compute(area: &Rect) -> List<List<Rect>>   // [рядок][стовпець]
```

## Швидкі помічники {#shortcuts}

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

## Адаптивна розмітка {#responsive}

`Breakpoint` — це ЗАПИС, що зберігає власний поріг і назву, а не
чотириваріантна сума. Чотири стандартні значення є КОНСТАНТАМИ модуля,
тож проєкт може визначати власні поруч із ними.

```verum
public type Breakpoint is { min_width: Int, name: Text };

public const MOBILE:  Breakpoint = Breakpoint { min_width:   0, name: "mobile"  };
public const TABLET:  Breakpoint = Breakpoint { min_width:  80, name: "tablet"  };
public const DESKTOP: Breakpoint = Breakpoint { min_width: 120, name: "desktop" };
public const WIDE:    Breakpoint = Breakpoint { min_width: 160, name: "wide"    };

public fn current_breakpoint(width: Int) -> Breakpoint;
```

Пороги: `mobile < 80 ≤ tablet < 120 ≤ desktop < 160 ≤ wide` — остання
межа дорівнює 160, і `current_breakpoint` порівнює з `min_width`,
починаючи з найширшого вниз.
