---
sidebar_position: 5
title: Компоновка
description: Rect, LayoutConstraint, FlexLayout, GridLayout — три взаимодополняющих движка компоновки.
locale: "ru"
canonicalId: "stdlib/term/concepts/layout-system"
canonicalSha256: "98913873425fff36"
slug: "/ru/docs/stdlib/term/concepts/layout-system"
status: partial
status_detail: "Концептуальное руководство по core.term.layout; core-tests/term/layout/{rect, flex, grid, responsive, shortcuts} проходят в интерпретаторе (частичное покрытие) наряду с частичным покрытием в core-tests/term/layout/constraint, тогда как паритет нативного AOT отслеживается отдельно."
---

# Компоновка {#layout}

`core.term.layout` включает три движка компоновки. Они не конкурируют
друг с другом — каждый лучше подходит для своего класса задач. Все три
выдают области `Rect` (`List<Rect>` у `TermLayout` и `FlexLayout`,
`List<List<Rect>>` у `GridLayout`), поэтому их можно свободно вкладывать
и сочетать в одном представлении.

## Быстрый старт {#quick-start}

```verum
mount core.collections.list.List;
mount core.term.layout.rect.{Margin, Rect};
mount core.term.layout.flex.{FlexLayout, FlexItem};
mount core.term.layout.grid.{GridLayout, GridTrack};

fn main() {
    let screen = Rect.new(0, 0, 80, 24).inner(Margin.uniform(1));
    assert_eq(screen.width(), 78);
    assert_eq(screen.height(), 22);

    // Одномерная строчная компоновка: фиксированная боковая панель + растягиваемая основная область.
    let flex_items: List<FlexItem> = [FlexItem.new().fixed(20), FlexItem.new().grow(1.0)];
    let panes = FlexLayout.row().gap(2).compute(screen, &flex_items);
    assert_eq(panes[0].width(), 20);
    assert_eq(panes[1].width(), 56);

    // Двумерная сетка внутри основной области.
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

Движки компоновки вычисляют прямоугольники в ячейках терминала, внутри
которых отрисовываются виджеты. Начало координат — левый верхний угол.
Рост `x` ведёт вправо, рост `y` — вниз. Правая и нижняя границы
исключающие.

```verum
mount core.term.layout.{Margin, Rect};

fn main() {
    let content = Rect.new(0, 0, 20, 8).inner(Margin.uniform(1));
    assert_eq(content.x, 1);
    assert_eq(content.width(), 18);
    assert_eq(content.height(), 6);
}
```

## `Constraint` — линейный разделитель {#constraint-linear-splitter}

Самый простой движок: делит один `Rect` вдоль одной оси по списку правил
размера. `core.term.layout` определяет `LayoutConstraint` и `TermLayout`
и дополнительно реэкспортирует их под короткими псевдонимами
`Constraint` и `Layout`.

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

Решатель распределяет размеры за пять жадных проходов в порядке
приоритета: `Length` → `Min`/`Max` → `Percentage` → `Ratio` → `Fill`.

- `Length(n)` забирает ровно `n` ячеек (не больше оставшегося места).
- `Min(n)` гарантирует не менее `n` ячеек, а `Max(n)` ограничивает сверху значением `n`.
- `Percentage(p)` берёт `p / 100` от доступного пространства (ограничиваясь диапазоном `0..100` и остатком).
- `Ratio(num, den)` берёт `num / den` от пространства, оставшегося после предыдущих проходов.
- `Fill(w)` — жадный вариант: все ограничения `Fill` делят остаток пропорционально весу `w`, а остаток от округления достаётся последнему `Fill`.

Используйте `TermLayout`, когда нужно одномерное разбиение (панель
инструментов / основная область / строка состояния) без переноса строк.

## `Flex` — CSS Flexbox Level 1 {#flex-css-flexbox-level-1}

```mermaid
flowchart LR
    direction LR
    C["Rect контейнера"] --> Items["Элементы"]
    Items -->|flex-grow/shrink| G["Растяжение и сжатие"]
    Items -->|flex-basis| B["Базовый размер"]
    Items -->|justify-content| J["По главной оси"]
    Items -->|align-items| A["По поперечной оси"]
    A --> Out["List&lt;Rect&gt;"]
```

Полноценный CSS Flexbox:

* `FlexDirection`: `Row | RowReverse | Column | ColumnReverse`
* `FlexWrap`: `NoWrap | Wrap | WrapReverse`
* `JustifyContent`: `FlexStart | FlexEnd | Center | SpaceBetween | SpaceAround | SpaceEvenly`
* `AlignItems`: `Stretch | FlexStart | FlexEnd | Center | Baseline`
* `AlignContent`: `FlexStart | FlexEnd | Center | Stretch | SpaceBetween | SpaceAround`
* `FlexBasis`: `Auto | Fixed(Int) | Percentage(Int)`
* Построители элемента `FlexItem`: `.fixed(n)`, `.percentage(p)`, `.grow(g)`, `.shrink(s)`, `.min(n)`, `.max(n)`, `.align(alignment)`.

Алгоритм роста и сжатия следует спецификации CSS: элементы, упёршиеся в
границу `min_size` или `max_size`, замораживаются, а оставшееся
свободное пространство перераспределяется между незамороженными
элементами, пока все не будут заморожены или не иссякнет свободное
место.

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

Используйте `FlexLayout` для панелей инструментов, растягивающихся строк,
переносимых рядов карточек и любых 1D-раскладок с индивидуальным
управлением ростом.

## `Grid` — CSS Grid Level 1 {#grid-css-grid-level-1}

Двумерные дорожки с CSS-подобными единицами размеров:

```verum
public type GridTrack is
    | Fixed(Int)            // точное число ячеек
    | Fr(Float)             // доля оставшегося места
    | MinMax(Int, Int)      // минимальное и максимальное число ячеек
    | Auto;                 // трактуется в раскладке как Fr(1.0)

let grid = GridLayout.new(
        [GridTrack.Fr(1.0), GridTrack.Fr(2.0), GridTrack.Fixed(20)],
        [GridTrack.Fixed(3), GridTrack.Fr(1.0)],
    )
    .gap(1);

let area = frame.size();
let cells = grid.compute(&area);  // List<List<Rect>>, [row][col]
```

Используйте `GridLayout` (с `.gap(n)`, `.column_gap(n)` или `.row_gap(n)`)
для панелей мониторинга, форм со столбцами меток и полей ввода и везде,
где нужны согласованные строки *и* столбцы одновременно.

## Быстрые функции {#shortcuts}

Наиболее частые раскладки готовы к применению в `core.term.layout.shortcuts`:

```verum
mount core.term.layout.shortcuts.*;

let (header, body, footer) = header_body_footer(area, 3, 1);
let (sidebar, main)        = sidebar_main(area, 25);
let cols                   = equal_columns(area, 4);
let rows                   = equal_rows(area, 3);
let centered_area          = centered(area, 60, 20);  // окно 60×20 по центру
```

Для процентных разбиений также предусмотрены `percentage_split(area, &pcts)`
и `percentage_rows(area, &pcts)`.

## Адаптивность {#responsive}

`core.term.layout.responsive` определяет `Breakpoint` как запись с
четырьмя стандартными порогами ширины: `MOBILE` (`0..79` столбцов),
`TABLET` (`80..119` столбцов), `DESKTOP` (`120..159` столбцов) и `WIDE`
(`160+` столбцов).

```verum
mount core.term.layout.responsive.{
    Breakpoint, MOBILE, TABLET, DESKTOP, WIDE,
    current_breakpoint, matches_breakpoint, responsive,
};

public fn current_breakpoint(width: Int) -> Breakpoint;
public fn matches_breakpoint(width: Int, bp: &Breakpoint) -> Bool;
```

Используйте `matches_breakpoint` или `responsive` в `view()`, чтобы
переключать раскладку в зависимости от ширины терминала:

```verum
if !matches_breakpoint(area.width(), &DESKTOP) {
    render_stacked(frame);
} else {
    render_side_by_side(frame);
}
```

Реагируйте на изменение размеров терминала через
`Event.Resize(ResizeEvent)` или используйте `Subscription.Interval`
(`core.term.app.subscription.interval`) для периодических обновлений.

## Выбор движка {#choosing-a-layout-engine}

| Задача | Движок |
|---|---|
| «Панель инструментов + основная область + строка состояния» | `TermLayout` (`LayoutConstraint`) |
| «Два столбца, правый растягивается» | `FlexLayout` |
| «Переносить карточки по N в ряд» | `FlexLayout` с `FlexWrap.Wrap` |
| «Левая панель 30 столбцов, правая заполняет остаток» | Быстрая функция `sidebar_main` |
| «Дашборд: шапка + сетка карточек» | `TermLayout` + `GridLayout` |
| «Форма со столбцом подписей и столбцом ввода» | `GridLayout` |
| «Изменяемое разделение на две панели» | Виджет [`Split`](../widgets/overview.md) (`TermSplit`) |
