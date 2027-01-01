---
sidebar_position: 3
title: Рецепти компонування
description: Поширені шаблони компонування за допомогою TermLayout, FlexLayout і GridLayout.
locale: "uk"
canonicalId: "stdlib/term/guides/layout-guide"
canonicalSha256: "a47a5edd6daf84e5"
slug: "/uk/docs/stdlib/term/guides/layout-guide"
status: partial
status_detail: "Посібник із рецептів компонування в core.term.layout; core-tests/term/layout/{rect, flex, grid, responsive, shortcuts} проходять в інтерпретаторі (partial) поряд із частковим покриттям у core-tests/term/layout/constraint, тоді як паритет нативного AOT відстежується окремо."
---

# Рецепти компонування {#layout-recipes}

Десять розкладок, до яких ви звертатиметеся знову і знову.

## Швидкий старт {#quick-start}

Розділіть прямокутник термінала розміром 80×24 на шапку, основну частину та підвал за допомогою `TermLayout`, а потім поділіть основну частину за допомогою `FlexLayout` і `GridLayout`:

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

## Шапка / основна частина / підвал {#header-body-footer}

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

Швидка функція: `header_body_footer(area, 3, 1)`.

## Бічна панель + основна область {#sidebar-main}

```verum
let chunks = TermLayout.horizontal()
    .constraints([LayoutConstraint.Length(25), LayoutConstraint.Fill(1)])
    .split(area);
```

Швидка функція: `sidebar_main(area, 25)`. Для бічної панелі зі **змінним
розміром** використовуйте віджет [`Split`](../widgets/overview.md)
(`TermSplit`).

## Рівні стовпці {#equal-columns}

```verum
let cols = TermLayout.horizontal()
    .constraints([
        LayoutConstraint.Fill(1), LayoutConstraint.Fill(1),
        LayoutConstraint.Fill(1), LayoutConstraint.Fill(1),
    ])
    .spacing(1)
    .split(area);
```

Швидка функція: `equal_columns(area, 4)` (використовує `Fill(1)` з
інтервалом в 1 клітинку; застосуйте `LayoutConstraint.Ratio(1, 4)` або
приберіть `.spacing(1)`, якщо інтервал не потрібен).

## Центрований блок {#centered-box}

```verum
let pop = centered(area, 60, 20);       // вікно 60×20 по центру area
```

Еквівалентне ручне центрування через `FlexLayout` (поєднує вертикальний
`FlexLayout.column()` для висоти та горизонтальний `FlexLayout.row()`
для ширини):

```verum
let rows = FlexLayout.column()
    .justify(JustifyContent.Center)
    .compute(area, &[FlexItem.new().fixed(20)]);

let centered_cols = FlexLayout.row()
    .justify(JustifyContent.Center)
    .compute(rows[0], &[FlexItem.new().fixed(60)]);
```

## Панель інструментів із гнучкою серединою {#toolbar-with-flexible-middle}

```verum
let items = [
    FlexItem.new().fixed(10),              // кнопки ліворуч
    FlexItem.new().grow(1.0),              // середина — розширюється
    FlexItem.new().fixed(15),              // статус праворуч
];
let rects = FlexLayout.row().gap(1).compute(area, &items);
```

## Картки з перенесенням {#wrapping-cards}

```verum
FlexLayout.row()
    .wrap(FlexWrap.Wrap)
    .justify(JustifyContent.FlexStart)
    .align_content(AlignContent.FlexStart)
    .gap(1)
    .compute(area, &cards)
```

Картки переносяться на наступні рядки, коли головна вісь переповнюється.

## Форма зі стовпцем підписів {#form-with-label-column}

```verum
let rows = GridLayout.new(
        [GridTrack.Fixed(12), GridTrack.Fr(1.0)],
        [GridTrack.Fixed(1), GridTrack.Fixed(1), GridTrack.Fixed(1)],
    )
    .gap(1)
    .compute(&area);

// rows[0] = [label_rect, input_rect]
```

## Дашборд (шапка + картки 2×2) {#dashboard-header-2-2-cards}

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

// grid[0][0], grid[0][1], grid[1][0], grid[1][1] — чотири картки
```

## Адаптивні три стовпці {#responsive-three-column}

```verum
mount core.term.layout.responsive.{DESKTOP, matches_breakpoint};

let panes = if !matches_breakpoint(area.width(), &DESKTOP) {
    // Вужче 120 стовпців — вертикальний стек
    TermLayout.vertical().constraints([
        LayoutConstraint.Fill(1),
        LayoutConstraint.Fill(1),
        LayoutConstraint.Fill(1),
    ]).split(area)
} else {
    // 120 стовпців і ширше — поруч по горизонталі
    TermLayout.horizontal().constraints([
        LayoutConstraint.Fill(1),
        LayoutConstraint.Fill(1),
        LayoutConstraint.Fill(1),
    ]).split(area)
};
```

## Розділювані панелі зі змінним розміром {#resizable-split-panes}

```verum
// Усередині Widget.render(&self, area: Rect, buf: &mut Buffer):
let split = TermSplit.horizontal()
    .min_first(15)
    .min_second(20);
let (left, div, right) = split.layout(area, &self.split_state);
split.render_divider(div, buf, &self.split_state);
self.sidebar.render(left, buf);
self.main.render(right, buf);

// Перетворюйте події в `Model.handle_event(&self, event: Event) -> Maybe<Msg>`:
match event {
    Event.Mouse(me) => Maybe.Some(Msg.SplitMouse(me)),
    Event.Key(ke)   => Maybe.Some(Msg.SplitKey(ke)),
    _               => Maybe.None,
}

// Змінюйте `self.split_state` у `Model.update(&mut self, msg: Msg) -> Command<Msg>`:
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

## Зовнішні та внутрішні відступи {#margins-and-padding}

`Rect.inner(margin)` стискає область з усіх чотирьох боків, а
`Block.padding(margin)` додає внутрішній відступ усередині рамки:

```verum
let body = Block.new().borders(Borders.ALL).inner(frame.size());
let content = body.inner(Margin.symmetric(2, 1));   // 2 стовпці по горизонталі, 1 рядок по вертикалі
```

`Block.inner` уже віднімає по одній клітинці на кожну сторону з рамкою
та заданий `Block.padding`; виклик `body.inner(...)` додає відступ
поверх цього.
