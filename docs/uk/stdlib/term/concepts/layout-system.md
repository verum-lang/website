---
sidebar_position: 5
title: Компонування
description: Rect, LayoutConstraint, FlexLayout, GridLayout — три взаємодоповнювальні рушії компонування.
locale: "uk"
canonicalId: "stdlib/term/concepts/layout-system"
canonicalSha256: "6302d4432ed90953"
slug: "/uk/docs/stdlib/term/concepts/layout-system"
status: partial
status_detail: "Концептуальний посібник із core.term.layout; core-tests/term/layout/{constraint, rect} проходять в інтерпретаторі (partial), тоді як окремі набори тестів flex і grid та паритет нативного AOT відстежуються окремо."
---

# Компонування {#layout}

`core.term.layout` містить три рушії компонування. Вони не конкурують
між собою — кожен найкраще підходить для власної форми задачі. Усі три
повертають ділянки `Rect` (`List<Rect>` у `TermLayout` і `FlexLayout`,
`List<List<Rect>>` у `GridLayout`), тож ви можете вільно вкладати й
поєднувати їх в одному поданні.

## `Rect` {#rect}

Рушії компонування обчислюють прямокутники в клітинках термінала,
усередині яких відмальовуються віджети. Початок координат — у лівому
верхньому куті. Зростання `x` веде праворуч, зростання `y` — униз. Права
та нижня межі виключні.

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

Найпростіший рушій: ділить один `Rect` уздовж однієї осі за списком
правил розміру. `core.term.layout` визначає `LayoutConstraint` і
`TermLayout` і додатково реекспортує їх під короткими псевдонімами
`Constraint` і `Layout`.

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

Розв'язувач розподіляє розміри за п'ять жадібних проходів у порядку
пріоритету: `Length` → `Min`/`Max` → `Percentage` → `Ratio` → `Fill`.

- `Length(n)` забирає рівно `n` клітинок (обмежено залишком простору).
- `Min(n)` гарантує щонайменше `n` клітинок, а `Max(n)` обмежує зверху значенням `n`.
- `Percentage(p)` бере `p / 100` доступного простору (обмежено діапазоном `0..100` і залишком).
- `Ratio(num, den)` бере `num / den` простору, що лишився після попередніх проходів.
- `Fill(w)` — жадібний варіант: усі обмеження `Fill` ділять залишок пропорційно вазі `w`, а остачу округлення отримує останній `Fill`.

Використовуйте `TermLayout` для одновимірного поділу (панель інструментів
/ основна область / рядок стану), коли перенесення рядків не потрібне.

## `Flex` — CSS Flexbox Level 1 {#flex-css-flexbox-level-1}

```mermaid
flowchart LR
    direction LR
    C["Rect контейнера"] --> Items["Елементи"]
    Items -->|flex-grow/shrink| G["Розтягування й стискання"]
    Items -->|flex-basis| B["Базовий розмір"]
    Items -->|justify-content| J["Уздовж головної осі"]
    Items -->|align-items| A["Уздовж поперечної осі"]
    A --> Out["List&lt;Rect&gt;"]
```

Повноцінний CSS Flexbox:

* `FlexDirection`: `Row | RowReverse | Column | ColumnReverse`
* `FlexWrap`: `NoWrap | Wrap | WrapReverse`
* `JustifyContent`: `FlexStart | FlexEnd | Center | SpaceBetween | SpaceAround | SpaceEvenly`
* `AlignItems`: `Stretch | FlexStart | FlexEnd | Center | Baseline`
* `AlignContent`: `FlexStart | FlexEnd | Center | Stretch | SpaceBetween | SpaceAround`
* `FlexBasis`: `Auto | Fixed(Int) | Percentage(Int)`
* Побудовники елемента `FlexItem`: `.fixed(n)`, `.percentage(p)`, `.grow(g)`, `.shrink(s)`, `.min(n)`, `.max(n)`, `.align(alignment)`.

Алгоритм розширення й стискання відповідає специфікації CSS: елементи,
що досягли межі `min_size` або `max_size`, заморожуються, а вільний
простір перерозподіляється між незамороженими елементами, доки всі не
будуть заморожені або не закінчиться вільне місце.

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

Використовуйте `FlexLayout` для панелей інструментів, горизонтально
розтягнутих рядків, сіток карток із перенесенням і будь-яких 1D-розкладок
із покомпонентним керуванням ростом.

## `Grid` — CSS Grid Level 1 {#grid-css-grid-level-1}

Двовимірні доріжки з CSS-подібними одиницями розміру:

```verum
public type GridTrack is
    | Fixed(Int)            // точна кількість клітинок
    | Fr(Float)             // частка залишкового простору
    | MinMax(Int, Int)      // мінімальна та максимальна кількість клітинок
    | Auto;                 // у компонуванні трактується як Fr(1.0)

let grid = GridLayout.new(
        [GridTrack.Fr(1.0), GridTrack.Fr(2.0), GridTrack.Fixed(20)],
        [GridTrack.Fixed(3), GridTrack.Fr(1.0)],
    )
    .gap(1);

let area = frame.size();
let cells = grid.compute(&area);  // List<List<Rect>>, [row][col]
```

Використовуйте `GridLayout` (із `.gap(n)`, `.column_gap(n)` або
`.row_gap(n)`) для дашбордів, форм зі стовпцями підписів і полів вводу
та скрізь, де потрібні узгоджені рядки *й* стовпці одночасно.

## Швидкі функції {#shortcuts}

Найпоширеніші розкладки вже готові в `core.term.layout.shortcuts`:

```verum
mount core.term.layout.shortcuts.*;

let (header, body, footer) = header_body_footer(area, 3, 1);
let (sidebar, main)        = sidebar_main(area, 25);
let cols                   = equal_columns(area, 4);
let rows                   = equal_rows(area, 3);
let centered_area          = centered(area, 60, 20);  // блок 60×20 по центру
```

Для відсоткових поділів також доступні `percentage_split(area, &pcts)` і
`percentage_rows(area, &pcts)`.

## Адаптивність {#responsive}

`core.term.layout.responsive` визначає `Breakpoint` як запис із чотирма
стандартними порогами ширини: `MOBILE` (`0..79` стовпців), `TABLET`
(`80..119` стовпців), `DESKTOP` (`120..159` стовпців) і `WIDE` (`160+`
стовпців).

```verum
mount core.term.layout.responsive.{
    Breakpoint, MOBILE, TABLET, DESKTOP, WIDE,
    current_breakpoint, matches_breakpoint, responsive,
};

public fn current_breakpoint(width: Int) -> Breakpoint;
public fn matches_breakpoint(width: Int, bp: &Breakpoint) -> Bool;
```

Використовуйте `matches_breakpoint` або `responsive` у `view()`, щоб
перемикати розкладку залежно від ширини термінала:

```verum
if !matches_breakpoint(area.width(), &DESKTOP) {
    render_stacked(frame);
} else {
    render_side_by_side(frame);
}
```

Реагуйте на зміну розмірів термінала через `Event.Resize(ResizeEvent)`
або використовуйте `Subscription.Interval`
(`core.term.app.subscription.interval`) для періодичних оновлень.

## Вибір рушія {#choosing-an-engine}

| Задача | Рушій |
|---|---|
| «Панель інструментів + основна область + рядок стану» | `TermLayout` (`LayoutConstraint`) |
| «Два стовпці, правий розширюється» | `FlexLayout` |
| «Переносити картки по N у рядок» | `FlexLayout` із `FlexWrap.Wrap` |
| «Ліва панель фіксовано 30 стовпців, права заповнює решту» | Швидка функція `sidebar_main` |
| «Дашборд: шапка + сітка карток» | `TermLayout` + `GridLayout` |
| «Форма зі стовпцем підписів і стовпцем вводу» | `GridLayout` |
| «Двопанельний поділ зі зміною розміру» | Віджет [`Split`](../widgets/overview.md) (`TermSplit`) |
