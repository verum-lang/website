---
sidebar_position: 5
title: "Компонування"
description: "Rect, Constraint, Flex, Grid — три взаємодоповнювальні рушії компонування."
locale: "uk"
canonicalId: "stdlib/term/concepts/layout-system"
canonicalSha256: "b76ef80b5c4bca97"
slug: "/uk/docs/stdlib/term/concepts/layout-system"
---

# Компонування {#layout}

`core.term.layout` постачає три рушії компонування. Вони не є взаємовиключними альтернативами; кожен із них є правильним інструментом для певної форми задачі. Усі три мають спільний вихід — `List<Rect>`, тож ви можете вільно комбінувати їх в одному поданні.

## `Rect` {#rect}

Рушії компонування генерують прямокутники в клітинках термінала, а віджети рендеряться всередині них. Початок координат міститься у верхньому лівому куті. Збільшення `x` зміщує вправо, а збільшення `y` — униз. Права та нижня межі не включаються (exclusive).

```verum
mount core.term.layout.{Margin, Rect};

fn main() {
    let content = Rect.new(0, 0, 20, 8).inner(Margin.uniform(1));
    assert_eq(content.x, 1);
    assert_eq(content.width(), 18);
    assert_eq(content.height(), 6);
}
```

## `Constraint` — лінійний розділювач {#constraint-linear-splitter}

Найпростіший рушій: розділяє один `Rect` уздовж однієї осі за списком правил розміру.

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

`Fill(n)` — жадібний варіант: усі обмеження `Fill` ділять залишок простору пропорційно до ваги `n`. `Min` і `Max` обмежують розмір. `Percentage(p)` займає `p/100` батьківського контейнера. `Ratio(a, b)` займає `a / (a + b)` батьківського контейнера.

Використовуйте `Constraint`, коли вам потрібен одновимірний поділ (панель інструментів / основна область / рядок стану) і не потрібне перенесення рядків.

## `Flex` — CSS Flexbox Level 1 {#flex-css-flexbox-level-1}

```mermaid
flowchart LR
    direction LR
    C["Rect контейнера"] --> Items
    Items -->|flex-grow/shrink| G["Розтягування / стискання"]
    Items -->|flex-basis| B["Базовий розмір"]
    Items -->|justify-content| J["Вирівнювання по головній осі"]
    Items -->|align-items| A["Вирівнювання по поперечній осі"]
    A --> Out[List&lt;Rect&gt;]
```

Повний CSS Flexbox:

* `FlexDirection`: `Row | RowReverse | Column | ColumnReverse`
* `FlexWrap`: `NoWrap | Wrap | WrapReverse`
* `JustifyContent`: `FlexStart | FlexEnd | Center | SpaceBetween | SpaceAround | SpaceEvenly`
* `AlignItems` / `AlignContent`: `Stretch | FlexStart | FlexEnd | Center | Baseline | SpaceBetween | SpaceAround`
* На елемент: `basis`, `grow`, `shrink`, `min_size`, `max_size`, `align_self`.

Алгоритм розтягування/стискання (grow/shrink) точно відповідає специфікації CSS — елементи, що досягли межі `min_size` або `max_size`, фіксуються, а решта вільного простору перерозподіляється між незафіксованими елементами, доки всі не будуть зафіксовані або не закінчиться простір для розподілу.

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

Використовуйте `Flex` для панелей інструментів, горизонтально розтягнутих рядків та будь-якого одновимірного компонування, де потрібен контроль зростання окремих елементів.

## `Grid` — CSS Grid Level 1 {#grid-css-grid-level-1}

Двовимірні треки з повним набором одиниць CSS:

```verum
public type GridTrack is
    | Fixed(Int)            // точний розмір
    | Fr(Float)               // частка залишкового простору
    | MinMax(Int, Int)      // нижня..верхня межа
    | Auto;                 // за вмістом (резервне значення 1)

let grid = GridLayout.new(
        [GridTrack.Fr(1.0), GridTrack.Fr(2.0), GridTrack.Fixed(20)],
        [GridTrack.Fixed(3), GridTrack.Fr(1.0)],
    )
    .gap(1);

let cells = grid.compute(frame.size());  // List<List<Rect>>, [рядок][стовпець]
```

Використовуйте `Grid` для дашбордів, форм зі стовпцями підписів/значень і всюди, де потрібні узгоджені рядки *та* стовпці одночасно.

## Готові шаблони {#shortcuts}

Найпоширеніші компонування вже підготовлено заздалегідь:

```verum
mount core.term.layout.shortcuts.*;

let (header, body, footer) = header_body_footer(area, 3, 1);
let (sidebar, main)        = sidebar_main(area, 25);
let (cells)                = equal_columns(area, 4);
let (rows)                 = equal_rows(area, 3);
let centered_area          = centered(area, 60, 20);  // область 60×20 по центру
```

## Адаптивність {#responsive}

```verum
public fn current_breakpoint(width: Int) -> Breakpoint;
```

Повертає `Breakpoint.Mobile` (<80 стовпців), `Tablet` (<120), `Desktop` (<180), `Wide` (≥180). Використовуйте це у `view()`, щоб обирати різні компонування залежно від розміру:

```verum
match current_breakpoint(area.width()) {
    Mobile | Tablet => render_stacked(frame),
    _               => render_side_by_side(frame),
}
```

Поєднуйте з `Subscription.interval` для опитування змін розміру або підключайтеся безпосередньо до `Event.Resize`.

## Вибір рушія {#choosing-an-engine}

| Задача | Рушій |
|---|---|
| «Панель інструментів + основна область + рядок стану» | `Constraint` |
| «Два стовпці, правий росте» | `Flex` |
| «Перенесення карток по N у рядку» | `Flex` із `Wrap` |
| «Ліва панель фіксована 30 стовпців, права заповнює решту» | готовий шаблон `sidebar_main` |
| «Дашборд із рядком заголовка + сіткою карток» | `Constraint` + `Grid` |
| «Форма зі стовпцем підписів і стовпцем вводу» | `Grid` |
| «Двопанельний поділ зі зміною розміру» | віджет [`Split`](../widgets/overview.md) |
