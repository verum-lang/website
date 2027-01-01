---
sidebar_position: 3
title: "Довідник API — розмітка"
description: "Rect, LayoutConstraint, TermLayout, Flex, FlexLayout, GridLayout, адаптивна розмітка."
locale: "uk"
canonicalId: "stdlib/term/reference/api-layout"
canonicalSha256: "e520753f07b3a8a6"
slug: "/uk/docs/stdlib/term/reference/api-layout"
status: partial
status_detail: "core-tests/term/layout/{rect, flex, grid, responsive, shortcuts} проходять в інтерпретаторі (часткове покриття) поряд із частковим покриттям у core-tests/term/layout/constraint; паритет нативного AOT відстежується окремо."
---

# Довідник API — розмітка {#api-reference-layout}

Усі типи містяться в `core.term.layout`. Покрокове пояснення див. на
[сторінці концепції розмітки](../concepts/layout-system.md).

## Швидкий старт {#quick-start}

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

Прямокутник охоплює напіввідкритий діапазон комірок термінала. Створюйте його
за допомогою `Rect.new(x, y, width, height)`. Початкова точка має знак і
доступна для запису. Конструктор обмежує від’ємні розміри нулем. Зчитуйте
розміри через `width()` і `height()`. Модуль `core.term.layout.rect` також
надає `Position` (`{ public x: Int, public y: Int }`) із `Position.new(x, y)`,
`Position.origin()` і `distance(&other)` для манхеттенської відстані.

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
| `area()`, `is_empty()` | Кількість комірок і ознака нульового розміру по одній з осей |
| `contains(x, y)`, `clamp_position(x, y)` | Перевірка належності або обмеження точки межами; порожня вісь обмежується до початку координат |
| `inner(margin)`, `centered(width, height)` | Внутрішня область із відступами або центрування прямокутника, що вміщується всередині |
| `intersection(&other)`, `union(&other)` | Перетин або охоплювальний прямокутник |
| `split_horizontal(at)`, `split_vertical(at)` | Два прямокутники, розділені за обмеженим зміщенням від лівого або верхнього краю |

## `Margin` {#margin}

Знакові поля: `top`, `right`, `bottom` і `left`. Використовуйте `Margin.ZERO`,
`Margin.uniform(n)`, `Margin.horizontal(n)`, `Margin.vertical(n)` або
`Margin.symmetric(horizontal, vertical)`. Методи `total_horizontal()` і
`total_vertical()` підсумовують відповідні сторони.

## `LayoutConstraint` {#layoutconstraint}

Для термінальної розмітки використовуйте `LayoutConstraint` і `TermLayout`.
Модуль `core.term.layout` також реекспортує короткі псевдоніми `Constraint` і
`Layout`, однак некваліфіковані `Constraint` і `Layout` існують і в інших
модулях стандартної бібліотеки (`core.database.sqlite.native.vtabs.protocol.Constraint`, `core.mem.Layout`
і `core.math.tensor.Layout`). Вісь поділу задається конструктором
(`TermLayout.horizontal()` або `TermLayout.vertical()`).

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

| Метод | Дія |
| --- | --- |
| `TermLayout.horizontal() -> TermLayout` | Створює горизонтальну розмітку, що ділить ширину на стовпці |
| `TermLayout.vertical() -> TermLayout` | Створює вертикальну розмітку, що ділить висоту на рядки |
| `.constraints(cs: List<LayoutConstraint>) -> TermLayout` | Задає обмеження розмірів для кожної панелі |
| `.margin(m: Margin) -> TermLayout` | Задає зовнішні відступи перед поділом |
| `.flex(f: Flex) -> TermLayout` | Задає режим розподілу вільного простору |
| `.spacing(n: Int) -> TermLayout` | Задає проміжок у комірках між сусідніми панелями |
| `.split(&self, area: Rect) -> List<Rect>` | Розв’язує обмеження за п’ять пріоритетних проходів і повертає по `Rect` на кожне обмеження |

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

| Метод | Дія |
| --- | --- |
| `FlexLayout.row() -> FlexLayout` | Створює рядковий flex-контейнер зі стандартним вирівнюванням без перенесення |
| `FlexLayout.column() -> FlexLayout` | Створює стовпцевий flex-контейнер |
| `.wrap(w: FlexWrap) -> FlexLayout` | Керує однорядковим режимом або перенесенням рядків |
| `.justify(j: JustifyContent) -> FlexLayout` | Розподіляє залишковий простір уздовж головної осі |
| `.align_items(a: AlignItems) -> FlexLayout` | Задає стандартне вирівнювання елементів уздовж поперечної осі |
| `.align_content(ac: AlignContent) -> FlexLayout` | Розподіляє перенесені лінії уздовж поперечної осі |
| `.gap(n: Int) -> FlexLayout` | Задає проміжок у комірках між сусідніми елементами |
| `.compute(&self, container: Rect, items: &List<FlexItem>) -> List<Rect>` | Обчислює розташовані прямокутники для всіх елементів |
| `FlexItem.new() -> FlexItem` | Створює типовий елемент (база `Auto`, `grow: 0.0`, `shrink: 1.0`) |
| `.grow(f: Float) -> FlexItem` | Задає коефіцієнт розширення (`flex-grow`) |
| `.shrink(f: Float) -> FlexItem` | Задає коефіцієнт стискання (`flex-shrink`) |
| `.fixed(n: Int) -> FlexItem` | Задає `FlexBasis.Fixed(n)` |
| `.percentage(p: Int) -> FlexItem` | Задає `FlexBasis.Percentage(p)` |
| `.min(n: Int) -> FlexItem` | Задає мінімальний розмір уздовж головної осі |
| `.max(n: Int) -> FlexItem` | Задає максимальний розмір уздовж головної осі |
| `.align(a: AlignItems) -> FlexItem` | Перевизначає вирівнювання вздовж поперечної осі для цього елемента |

## Grid-розмітка {#grid-layout}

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

| Метод | Дія |
| --- | --- |
| `GridLayout.new(columns: List<GridTrack>, rows: List<GridTrack>) -> GridLayout` | Створює сітку з явних доріжок стовпців і рядків |
| `.column_gap(gap: Int) -> GridLayout` | Задає проміжок у комірках між стовпцями (обмежується `>= 0`) |
| `.row_gap(gap: Int) -> GridLayout` | Задає проміжок у комірках між рядками (обмежується `>= 0`) |
| `.gap(gap: Int) -> GridLayout` | Задає обидва проміжки між стовпцями та рядками (`>= 0`) |
| `.compute(&self, area: &Rect) -> List<List<Rect>>` | Розв’язує доріжки й повертає двовимірну сітку `[рядок][стовпець]` |

## Готові шаблони {#shortcuts}

Усі допоміжні функції розташовані в `core.term.layout.shortcuts` і
реекспортуються з `core.term.layout`. `equal_columns` додає проміжок в 1
комірку між стовпцями; `equal_rows` має нульовий проміжок.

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

## Адаптивна розмітка {#responsive}

`Breakpoint` — це запис із полями `public min_width: Int` та `public name: Text` (що реалізує `PartialEq`, `Eq`, `Clone` і `Debug`), а чотири стандартні
рівні визначені як константи модуля, щоб застосунки могли додавати власні
контрольні точки поруч із ними. `core.term.layout` реекспортує `Breakpoint`,
`MOBILE`, `TABLET`, `DESKTOP`, `WIDE`, `current_breakpoint` і `responsive`;
`matches_breakpoint` і `responsive4` імпортуються з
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

Пороги: `mobile < 80 ≤ tablet < 120 ≤ desktop < 160 ≤ wide` — найширша межа
дорівнює 160 стовпцям, а `current_breakpoint` порівнює `min_width` від
найширшого рівня донизу.
