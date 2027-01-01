---
sidebar_position: 3
title: Рецепты компоновки
description: Распространённые шаблоны компоновки с помощью TermLayout, FlexLayout и GridLayout.
locale: "ru"
canonicalId: "stdlib/term/guides/layout-guide"
canonicalSha256: "a47a5edd6daf84e5"
slug: "/ru/docs/stdlib/term/guides/layout-guide"
status: partial
status_detail: "Руководство по рецептам компоновки в core.term.layout; core-tests/term/layout/{rect, flex, grid, responsive, shortcuts} проходят в интерпретаторе (частичное покрытие) наряду с частичным покрытием в core-tests/term/layout/constraint, тогда как паритет нативного AOT отслеживается отдельно."
---

# Рецепты компоновки {#layout-recipes}

Десять раскладок, к которым вы будете обращаться снова и снова.

## Быстрый старт {#quick-start}

Разделите прямоугольник терминала 80×24 на шапку, основную часть и подвал с помощью `TermLayout`, затем разбейте основную часть с помощью `FlexLayout` и `GridLayout`:

```verum
mount core.collections.list.List;
mount core.term.layout.{
    LayoutConstraint, Rect, TermLayout,
    FlexLayout, FlexItem, GridLayout, GridTrack,
};

fn main() {
    let area = Rect.new(0, 0, 80, 24);
    let chunks = TermLayout.vertical()
        .constraints([
            LayoutConstraint.Length(3),
            LayoutConstraint.Fill(1),
            LayoutConstraint.Length(1),
        ])
        .split(area);
    assert_eq(chunks[0].height(), 3);
    assert_eq(chunks[1].height(), 20);
    assert_eq(chunks[2].height(), 1);

    let items: List<FlexItem> = [FlexItem.new().fixed(20), FlexItem.new().grow(1.0)];
    let panes = FlexLayout.row().gap(2).compute(chunks[1], &items);
    assert_eq(panes[0].width(), 20);
    assert_eq(panes[1].width(), 58);

    let cols: List<GridTrack> = [GridTrack.Fr(1.0), GridTrack.Fr(1.0)];
    let rows: List<GridTrack> = [GridTrack.Fr(1.0), GridTrack.Fr(1.0)];
    let cards = GridLayout.new(cols, rows).compute(&panes[1]);
    assert_eq(cards[0][0].width(), 29);
    print(f"term layout ok: {chunks[0].height()}+{chunks[1].height()}+{chunks[2].height()}\n");
}
```

## Шапка / основная часть / подвал {#header-body-footer}

```verum
let chunks = TermLayout.vertical()
    .constraints([
        LayoutConstraint.Length(3),
        LayoutConstraint.Fill(1),
        LayoutConstraint.Length(1),
    ])
    .split(frame.size());

let (header, body, footer) = (chunks[0], chunks[1], chunks[2]);
```

Быстрая функция: `header_body_footer(area, 3, 1)`.

## Боковая панель + основная область {#sidebar-main}

```verum
let chunks = TermLayout.horizontal()
    .constraints([LayoutConstraint.Length(25), LayoutConstraint.Fill(1)])
    .split(area);
```

Быстрая функция: `sidebar_main(area, 25)`. Для боковой панели с
**изменяемым размером** используйте виджет
[`Split`](../widgets/overview.md) (`TermSplit`).

## Равные столбцы {#equal-columns}

```verum
let cols = TermLayout.horizontal()
    .constraints([
        LayoutConstraint.Fill(1), LayoutConstraint.Fill(1),
        LayoutConstraint.Fill(1), LayoutConstraint.Fill(1),
    ])
    .spacing(1)
    .split(area);
```

Быстрая функция: `equal_columns(area, 4)` (использует `Fill(1)` с
интервалом в 1 ячейку; примените `LayoutConstraint.Ratio(1, 4)` или
уберите `.spacing(1)`, если интервал не нужен).

## Блок по центру {#centered-box}

```verum
let pop = centered(area, 60, 20);       // окно 60×20 по центру area
```

Эквивалентное ручное центрирование через `FlexLayout` (сочетает
вертикальный `FlexLayout.column()` для высоты и горизонтальный
`FlexLayout.row()` для ширины):

```verum
let rows = FlexLayout.column()
    .justify(JustifyContent.Center)
    .compute(area, &[FlexItem.new().fixed(20)]);

let centered_cols = FlexLayout.row()
    .justify(JustifyContent.Center)
    .compute(rows[0], &[FlexItem.new().fixed(60)]);
```

## Панель инструментов с гибкой серединой {#toolbar-with-flexible-middle}

```verum
let items = [
    FlexItem.new().fixed(10),              // кнопки слева
    FlexItem.new().grow(1.0),              // середина — расширяется
    FlexItem.new().fixed(15),              // статус справа
];
let rects = FlexLayout.row().gap(1).compute(area, &items);
```

## Переносимые карточки {#wrapping-cards}

```verum
FlexLayout.row()
    .wrap(FlexWrap.Wrap)
    .justify(JustifyContent.FlexStart)
    .align_content(AlignContent.FlexStart)
    .gap(1)
    .compute(area, &cards)
```

Карточки переносятся на следующие строки при переполнении главной оси.

## Форма со столбцом подписей {#form-with-label-column}

```verum
let rows = GridLayout.new(
        [GridTrack.Fixed(12), GridTrack.Fr(1.0)],
        [GridTrack.Fixed(1), GridTrack.Fixed(1), GridTrack.Fixed(1)],
    )
    .gap(1)
    .compute(&area);

// rows[0] = [label_rect, input_rect]
```

## Дашборд (шапка + карточки 2×2) {#dashboard-header-2-2-cards}

```verum
let page = TermLayout.vertical()
    .constraints([LayoutConstraint.Length(3), LayoutConstraint.Fill(1)])
    .split(area);

let grid = GridLayout.new(
        [GridTrack.Fr(1.0), GridTrack.Fr(1.0)],
        [GridTrack.Fr(1.0), GridTrack.Fr(1.0)],
    )
    .gap(1)
    .compute(&page[1]);

// grid[0][0], grid[0][1], grid[1][0], grid[1][1] — четыре карточки
```

## Адаптивные три столбца {#responsive-three-column}

```verum
mount core.term.layout.responsive.{DESKTOP, matches_breakpoint};

let panes = if !matches_breakpoint(area.width(), &DESKTOP) {
    // Уже 120 столбцов — вертикальный стек
    TermLayout.vertical().constraints([
        LayoutConstraint.Fill(1),
        LayoutConstraint.Fill(1),
        LayoutConstraint.Fill(1),
    ]).split(area)
} else {
    // 120 столбцов и шире — рядом по горизонтали
    TermLayout.horizontal().constraints([
        LayoutConstraint.Fill(1),
        LayoutConstraint.Fill(1),
        LayoutConstraint.Fill(1),
    ]).split(area)
};
```

## Разделяемые панели с изменяемым размером {#resizable-split-panes}

```verum
// Внутри Widget.render(&self, area: Rect, buf: &mut Buffer):
let split = TermSplit.horizontal()
    .min_first(15)
    .min_second(20);
let (left, div, right) = split.layout(area, &self.split_state);
split.render_divider(div, buf, &self.split_state);
self.sidebar.render(left, buf);
self.main.render(right, buf);

// Преобразуйте события в `Model.handle_event(&self, event: Event) -> Maybe<Msg>`:
match event {
    Event.Mouse(me) => Maybe.Some(Msg.SplitMouse(me)),
    Event.Key(ke)   => Maybe.Some(Msg.SplitKey(ke)),
    _               => Maybe.None,
}

// Изменяйте `self.split_state` в `Model.update(&mut self, msg: Msg) -> Command<Msg>`:
match msg {
    Msg.SplitMouse(me) => {
        self.split_state.handle_mouse(&split, area, me);
        none()
    }
    Msg.SplitKey(ke) => {
        self.split_state.handle_resize_key(&split, area, ke, 2);
        none()
    }
    _ => none(),
}
```

## Внешние и внутренние отступы {#margins-and-padding}

`Rect.inner(margin)` сжимает область со всех четырёх сторон, а
`Block.padding(margin)` добавляет внутренний отступ внутри рамки:

```verum
let body = Block.new().borders(Borders.ALL).inner(frame.size());
let content = body.inner(Margin.symmetric(2, 1));   // 2 столбца по горизонтали, 1 строка по вертикали
```

`Block.inner` уже вычитает по одной ячейке на каждую сторону с рамкой и
заданный `Block.padding`; вызов `body.inner(...)` добавляет отступ сверх
этого.
