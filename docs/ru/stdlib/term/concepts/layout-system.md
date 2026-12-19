---
sidebar_position: 5
title: Компоновка
description: Rect, Constraint, Flex, Grid — три взаимодополняющих движка компоновки.
locale: "ru"
canonicalId: "stdlib/term/concepts/layout-system"
canonicalSha256: "b76ef80b5c4bca97"
slug: "/ru/docs/stdlib/term/concepts/layout-system"
---

# Компоновка {#layout}

`core.term.layout` поставляет три движка компоновки. Они не конкурируют друг с другом — каждый из них является подходящим инструментом для своей формы задачи. Все три выдают единый общий результат — `List<Rect>`, поэтому их можно свободно комбинировать внутри одного `view`.

## `Rect` {#rect}

Движки компоновки вычисляют прямоугольники в ячейках терминала, а виджеты отрисовываются внутри них. Начало координат находится в левом верхнем углу. Увеличение `x` смещает вправо, увеличение `y` — вниз. Правая и нижняя границы являются исключающими.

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

Простейший движок: делит один `Rect` вдоль одной оси по списку правил разбиения.

```verum
public type Constraint is
    | Length(Int)
    | Min(Int)
    | Max(Int)
    | Percentage(Int)
    | Ratio(Int, Int)
    | Fill(Int);

let chunks = TermLayout.vertical()
    .constraints([LayoutConstraint.Length(3), LayoutConstraint.Min(5), LayoutConstraint.Length(1)])
    .split(frame.size());
```

`Fill(n)` — жадный вариант: все ограничения `Fill` делят остаток пространства с весами `n`. `Min` и `Max` задают границы. `Percentage(p)` берёт `p/100` от родителя. `Ratio(a, b)` берёт `a / (a + b)` от родителя.

Используйте `Constraint`, когда нужно одномерное разбиение (панель инструментов / основная область / строка состояния) без переноса строк.

## `Flex` — CSS Flexbox Level 1 {#flex-css-flexbox-level-1}

```mermaid
flowchart LR
    direction LR
    C["Rect контейнера"] --> Items
    Items -->|flex-grow/shrink| G["Расширение"]
    Items -->|flex-basis| B["Базис"]
    Items -->|justify-content| J["Главная ось"]
    Items -->|align-items| A["Поперечная ось"]
    A --> Out[List&lt;Rect&gt;]
```

Полный CSS Flexbox:

* `FlexDirection`: `Row | RowReverse | Column | ColumnReverse`
* `FlexWrap`: `NoWrap | Wrap | WrapReverse`
* `JustifyContent`: `FlexStart | FlexEnd | Center | SpaceBetween | SpaceAround | SpaceEvenly`
* `AlignItems` / `AlignContent`: `Stretch | FlexStart | FlexEnd | Center | Baseline | SpaceBetween | SpaceAround`
* На каждый элемент: `basis`, `grow`, `shrink`, `min_size`, `max_size`, `align_self`.

Алгоритм роста и сжатия точно следует спецификации CSS: элементы, достигшие границы `min_size` или `max_size`, замораживаются, после чего оставшееся свободное пространство перераспределяется между незамороженными элементами до тех пор, пока не будут заморожены все или не закончится доступное место.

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

Используйте `Flex` для панелей инструментов, горизонтально растягивающихся строк и любой одномерной компоновки, где требуется индивидуальный контроль роста элементов.

## `Grid` — CSS Grid Level 1 {#grid-css-grid-level-1}

Двумерные треки с полным словарём единиц CSS:

```verum
public type GridTrack is
    | Fixed(Int)            // точный размер
    | Fr(Float)             // дробный остаток
    | MinMax(Int, Int)      // нижняя..верхняя граница
    | Auto;                 // размер содержимого (резерв 1)

let grid = GridLayout.new(
        [GridTrack.Fr(1.0), GridTrack.Fr(2.0), GridTrack.Fixed(20)],
        [GridTrack.Fixed(3), GridTrack.Fr(1.0)],
    )
    .gap(1);

let cells = grid.compute(frame.size());  // List<List<Rect>>, [row][col]
```

Используйте `Grid` для дашбордов, форм со столбцами «метка / значение» и везде, где одновременно нужны согласованные строки *и* столбцы.

## Готовые функции {#shortcuts}

Самые распространённые схемы уже подготовлены:

```verum
mount core.term.layout.shortcuts.*;

let (header, body, footer) = header_body_footer(area, 3, 1);
let (sidebar, main)        = sidebar_main(area, 25);
let (cells)                = equal_columns(area, 4);
let (rows)                 = equal_rows(area, 3);
let centered_area          = centered(area, 60, 20);  // область 60×20 по центру
```

## Адаптивность {#responsive}

```verum
public fn current_breakpoint(width: Int) -> Breakpoint;
```

Возвращает `Breakpoint.Mobile` (<80 столбцов), `Tablet` (<120), `Desktop` (<180), `Wide` (≥180). Используйте её в `view()`, чтобы выбирать разную компоновку под разные размеры:

```verum
match current_breakpoint(area.width()) {
    Mobile | Tablet => render_stacked(frame),
    _               => render_side_by_side(frame),
}
```

Сочетайте с `Subscription.interval` для опроса изменений размера или подключайтесь напрямую к `Event.Resize`.

## Выбор движка {#choosing-an-engine}

| Задача | Движок |
|---|---|
| «Панель инструментов + основная область + строка состояния» | `Constraint` |
| «Два столбца, правый растягивается» | `Flex` |
| «Перенос карточек по N в строке» | `Flex` с `Wrap` |
| «Левая панель фиксирована 30 столбцов, правая заполняет остаток» | функция `sidebar_main` |
| «Дашборд с заголовком + сеткой карточек» | `Constraint` + `Grid` |
| «Форма со столбцом меток и столбцом полей ввода» | `Grid` |
| «Разделение на две панели с изменяемым размером» | виджет [`Split`](../widgets/overview.md) |
