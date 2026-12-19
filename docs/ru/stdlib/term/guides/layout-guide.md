---
sidebar_position: 3
title: Рецепты компоновки
description: Типовые шаблоны компоновки с использованием Constraint, Flex и Grid.
locale: "ru"
canonicalId: "stdlib/term/guides/layout-guide"
canonicalSha256: "c07d1af6ee2ac2da"
slug: "/ru/docs/stdlib/term/guides/layout-guide"
---

# Рецепты компоновки {#layout-recipes}

Десять схем компоновки, которые пригодятся снова и снова.

## Заголовок / основная область / подвал {#header-body-footer}

```verum
let chunks = TermLayout.vertical()
    .constraints([
        LayoutConstraint.Length(3),
        LayoutConstraint.Min(1),
        LayoutConstraint.Length(1),
    ])
    .split(frame.size());

let (header, body, footer) = (chunks[0], chunks[1], chunks[2]);
```

Сокращение: `header_body_footer(area, 3, 1)`.

## Боковая панель + основная область {#sidebar-main}

```verum
let chunks = TermLayout.horizontal()
    .constraints([LayoutConstraint.Length(25), LayoutConstraint.Min(1)])
    .split(area);
```

Сокращение: `sidebar_main(area, 25)`. Для боковой панели с **изменяемым размером** используйте виджет [`Split`](../widgets/overview.md).

## Равные столбцы {#equal-columns}

```verum
let cols = TermLayout.horizontal()
    .constraints([
        LayoutConstraint.Ratio(1, 4), LayoutConstraint.Ratio(1, 4),
        LayoutConstraint.Ratio(1, 4), LayoutConstraint.Ratio(1, 4),
    ])
    .split(area);
```

Сокращение: `equal_columns(area, 4)`.

## Центрированный блок {#centered-box}

```verum
let pop = centered(area, 60, 20);       // окно 60×20 по центру area
```

Эквивалентная ручная компоновка с `Flex`:

```verum
FlexLayout.row()
    .justify(JustifyContent.Center)
    .align_items(AlignItems.Center)
    .compute(area, &[FlexItem.new().fixed(60).align(AlignItems.Center)]);
```

## Панель инструментов с гибкой серединой {#toolbar-with-flexible-middle}

```verum
let items = [
    FlexItem.new().fixed(10),              // левые кнопки
    FlexItem.new().grow(1.0),              // середина — растягивается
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

Карточки переносятся на дополнительные строки при переполнении главной оси.

## Форма со столбцом меток {#form-with-label-column}

```verum
let rows = GridLayout.new(
        [GridTrack.Fixed(12), GridTrack.Fr(1.0)],
        [GridTrack.Fixed(1), GridTrack.Fixed(1), GridTrack.Fixed(1)],
    )
    .gap(1)
    .compute(area);

// rows[0] = [label_rect, input_rect]
```

## Дашборд (заголовок + карточки 2×2) {#dashboard-header-2-2-cards}

```verum
let page = TermLayout.vertical()
    .constraints([LayoutConstraint.Length(3), LayoutConstraint.Min(1)])
    .split(area);

let grid = GridLayout.new(
        [GridTrack.Fr(1.0), GridTrack.Fr(1.0)],
        [GridTrack.Fr(1.0), GridTrack.Fr(1.0)],
    )
    .gap(1)
    .compute(page[1]);

// grid[0][0], grid[0][1], grid[1][0], grid[1][1] — четыре карточки
```

## Адаптивные три столбца {#responsive-three-column}

```verum
match current_breakpoint(area.width()) {
    Mobile | Tablet => {
        // Расположить вертикально
        TermLayout.vertical().constraints([
            LayoutConstraint.Min(1), LayoutConstraint.Min(1), LayoutConstraint.Min(1),
        ]).split(area)
    }
    _ => {
        // Рядом по горизонтали
        TermLayout.horizontal().constraints([
            LayoutConstraint.Ratio(1, 3), LayoutConstraint.Ratio(1, 3), LayoutConstraint.Ratio(1, 3),
        ]).split(area)
    }
}
```

## Разделяемые панели с изменяемым размером {#resizable-split-panes}

```verum
let split = TermSplit.horizontal()
    .min_first(15)
    .min_second(20);
let (left, div, right) = split.layout(area, &self.split_state);
split.render_divider(div, f.buffer, &self.split_state);
self.sidebar.render(left, f.buffer);
self.main.render(right, f.buffer);

// В handle_event:
if let Event.Mouse(me) = event {
    self.split_state.handle_mouse(&split, area, me);
}
if let Event.Key(ke) = event {
    self.split_state.handle_resize_key(&split, area, ke, 2);
}
```

## Поля и внутренние отступы {#margins-and-padding}

`Rect.inner(margin)` сжимает прямоугольник со всех четырёх сторон:

```verum
let body = Block.new().borders(Borders.ALL).inner(frame.size());
let content = body.inner(Margin.new(1, 2));   // отступ 1 строка, 2 столбца
```

Рамки `Block` уже вычитают по одной ячейке с каждой стороны; дополнительный внутренний отступ накладывается поверх них.
