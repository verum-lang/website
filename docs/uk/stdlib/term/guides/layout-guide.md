---
sidebar_position: 3
title: "Рецепти компонування"
description: "Поширені шаблони компонування, реалізовані за допомогою Constraint, Flex і Grid."
locale: "uk"
canonicalId: "stdlib/term/guides/layout-guide"
canonicalSha256: "c07d1af6ee2ac2da"
slug: "/uk/docs/stdlib/term/guides/layout-guide"
---

# Рецепти компонування {#layout-recipes}

Десять компонувань, до яких ви звертатиметеся знову й знову.

## Заголовок / основна частина / нижній колонтитул {#header-body-footer}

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

Готовий шаблон: `header_body_footer(area, 3, 1)`.

## Бічна панель + основна область {#sidebar-main}

```verum
let chunks = TermLayout.horizontal()
    .constraints([LayoutConstraint.Length(25), LayoutConstraint.Min(1)])
    .split(area);
```

Готовий шаблон: `sidebar_main(area, 25)`. Для бічної панелі зі **змінним розміром** використовуйте віджет [`Split`](../widgets/overview.md).

## Рівні стовпці {#equal-columns}

```verum
let cols = TermLayout.horizontal()
    .constraints([
        LayoutConstraint.Ratio(1, 4), LayoutConstraint.Ratio(1, 4),
        LayoutConstraint.Ratio(1, 4), LayoutConstraint.Ratio(1, 4),
    ])
    .split(area);
```

Готовий шаблон: `equal_columns(area, 4)`.

## Центрований блок {#centered-box}

```verum
let pop = centered(area, 60, 20);       // вікно 60×20, відцентроване в area
```

Еквівалентне ручне компонування за допомогою `Flex`:

```verum
FlexLayout.row()
    .justify(JustifyContent.Center)
    .align_items(AlignItems.Center)
    .compute(area, &[FlexItem.new().fixed(60).align(AlignItems.Center)]);
```

## Панель інструментів із гнучкою серединою {#toolbar-with-flexible-middle}

```verum
let items = [
    FlexItem.new().fixed(10),              // ліві кнопки
    FlexItem.new().grow(1.0),              // середина — розтягується
    FlexItem.new().fixed(15),              // статус праворуч
];
let rects = FlexLayout.row().gap(1).compute(area, &items);
```

## Перенесення карток {#wrapping-cards}

```verum
FlexLayout.row()
    .wrap(FlexWrap.Wrap)
    .justify(JustifyContent.FlexStart)
    .align_content(AlignContent.FlexStart)
    .gap(1)
    .compute(area, &cards)
```

Картки переносяться на додаткові рядки, коли головна вісь переповнюється.

## Форма зі стовпцем підписів {#form-with-label-column}

```verum
let rows = GridLayout.new(
        [GridTrack.Fixed(12), GridTrack.Fr(1.0)],
        [GridTrack.Fixed(1), GridTrack.Fixed(1), GridTrack.Fixed(1)],
    )
    .gap(1)
    .compute(area);

// rows[0] = [label_rect, input_rect]
```

## Дашборд (заголовок + картки 2×2) {#dashboard-header-2-2-cards}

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

// grid[0][0], grid[0][1], grid[1][0], grid[1][1] — це чотири картки
```

## Адаптивне тристовпчикове компонування {#responsive-three-column}

```verum
match current_breakpoint(area.width()) {
    Mobile | Tablet => {
        // Скласти вертикально
        TermLayout.vertical().constraints([
            LayoutConstraint.Min(1), LayoutConstraint.Min(1), LayoutConstraint.Min(1),
        ]).split(area)
    }
    _ => {
        // Поруч горизонтально
        TermLayout.horizontal().constraints([
            LayoutConstraint.Ratio(1, 3), LayoutConstraint.Ratio(1, 3), LayoutConstraint.Ratio(1, 3),
        ]).split(area)
    }
}
```

## Панелі зі зміною розміру {#resizable-split-panes}

```verum
let split = TermSplit.horizontal()
    .min_first(15)
    .min_second(20);
let (left, div, right) = split.layout(area, &self.split_state);
split.render_divider(div, f.buffer, &self.split_state);
self.sidebar.render(left, f.buffer);
self.main.render(right, f.buffer);

// У handle_event:
if let Event.Mouse(me) = event {
    self.split_state.handle_mouse(&split, area, me);
}
if let Event.Key(ke) = event {
    self.split_state.handle_resize_key(&split, area, ke, 2);
}
```

## Зовнішні та внутрішні відступи {#margins-and-padding}

`Rect.inner(margin)` стискає область з усіх чотирьох боків:

```verum
let body = Block.new().borders(Borders.ALL).inner(frame.size());
let content = body.inner(Margin.new(1, 2));   // відступ: 1 рядок, 2 стовпці
```

Рамки `Block` уже віднімають по одній клітинці з кожного боку; додатковий відступ додається поверх цього.
