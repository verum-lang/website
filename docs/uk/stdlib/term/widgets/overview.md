---
sidebar_position: 1
title: Каталог віджетів
description: Усі вбудовані віджети на одному екрані з мінімальним прикладом для кожного.
locale: "uk"
canonicalId: "stdlib/term/widgets/overview"
canonicalSha256: "69944f94c036de82"
slug: "/uk/docs/stdlib/term/widgets/overview"
---

# Каталог віджетів {#widget-catalogue}

`core.term.widget` містить двадцять компонованих віджетів. Кожен
реалізує `Widget` (без стану) або `StatefulWidget` (з асоційованим типом
`State`). Кожен віджет приймає `Style` та необов'язкову обгортку `Block`.

## Контейнери та обрамлення {#containers-framing}

### `Block` {#block}
Межа + заголовок + внутрішні відступи, універсальний віджет обрамлення.

```verum
Block.new()
    .title(" Logs ")
    .borders(Borders.ALL)
    .border_type(BorderType.Rounded)
    .style(Style.new().fg(Color.Cyan))
```

Щоб задати власну межу, передайте `BorderType.Custom { chars }` у
`border_type`. Сформуйте `chars` як запис `BorderChars` із гліфом для
кожного краю (`top`, `bottom`, `left`, `right`) і кожного кута
(`top_left`, `top_right`, `bottom_left`, `bottom_right`).

### `Split` {#split}
Дві панелі з інтерактивним роздільником (горизонтальним або вертикальним).

```verum
let (left, div, right) = TermSplit.horizontal().ratio(0.3).layout(area, &state);
TermSplit.horizontal().render_divider(div, buf, &state);
```

## Текст {#text}

### `Paragraph` {#paragraph}
Стилізований багаторядковий текст із режимами `NoWrap`, `CharWrap` або `WordWrap`.

```verum
Paragraph.new()
    .text([Line.raw("First line"), Line.styled("Second", Style.new().bold())])
    .wrap(Wrap.WordWrap)          // NoWrap | WordWrap | CharWrap
    .alignment(Alignment.Center)
```

## Списки та таблиці {#lists-tables}

### `SelectableList` {#selectablelist}
Прокручуваний список із вибором одного елемента.

```verum
SelectableList.new(&items)
    .block(Block.new().title("Files"))
    .highlight_style(Style.new().reversed())
    .highlight_symbol(&"> ")
    .render(area, f.buffer, &mut state);
```

### `Table` {#table}
Структуровані рядки із ширинами стовпців через `LayoutConstraint`.
Ширини є аргументом КОНСТРУКТОРА — будівельника `.widths(…)` немає — а
типом рядка є `TableRow`.

```verum
Table.new(rows, [LayoutConstraint.Percentage(40),
                 LayoutConstraint.Percentage(60)])
    .header(TableRow.new(["Name", "Value"]))
    .highlight_spacing(HighlightSpacing.WhenSelected)
    .render(area, f.buffer, &mut state);
```

### `Tree<T>` {#tree}
Вкладені елементи зі згортанням/розгортанням, з'єднувачами та вибором
за шляхом.

```verum
Tree.new(items)
    .highlight_style(Style.new().bg(Color.Blue).fg(Color.White))
    .highlight_symbol(&"> ")
    .render(area, f.buffer, &mut state);
```

## Ввід {#input}

### `TextInput` {#textinput}
Однорядковий редактор із виділенням, undo/redo, буфером обміну,
графемним курсором та комбінаціями клавіш Emacs.

```verum
TextInput.new()
    .block(Block.new().title("Search"))
    .placeholder("type here…")
    .render(area, f.buffer, &mut state);
```

### `TextArea` {#textarea}
Багаторядковий редактор зі зберіганням у масиві рядків, нумерацією
рядків і розгортанням табуляції.

```verum
TextArea.new()
    .line_numbers(true)
    .wrap(WrapMode.NoWrap)
    .render(area, f.buffer, &mut state);
```

### `Dropdown<T>` {#dropdown}
Віджет вибору з необов'язковим інкрементальним пошуком.

```verum
Dropdown.new(items, |x| x.name.clone())
    .searchable(true)
    .max_visible(8)
    .render(area, f.buffer, &mut state);
```

### `Menu` {#menu}
Вертикальне меню з підменю, клавіатурними скороченнями, вимкненими
пунктами та роздільниками.

```verum
Menu.new([
    MenuItem.new("New").shortcut("Ctrl+N"),
    MenuItem.new("Open").shortcut("Ctrl+O"),
    MenuItem.separator(),
    MenuItem.new("Export").submenu([
        MenuItem.new("JSON"),
        MenuItem.new("CSV"),
    ]),
])
```

### `Dialog` {#dialog}
Модальне вікно з кнопками.

```verum
Dialog.new("Save changes?")
    .buttons([DialogButton.new("Save"), DialogButton.new("Discard"), DialogButton.new("Cancel")])
```

## Прогрес і зворотний зв'язок {#progress-feedback}

### `Gauge` {#gauge}
Плавний індикатор прогресу (8 підкоміркових рівнів ▏▎▍▌▋▊▉█).

```verum
TermGauge.new().percent(state.progress).style(Style.new().fg(Color.Green))
```

### `Spinner` {#spinner}
Покадрова анімація (`dots`, `line`, `moon`, `earth`, `arrows`, `blocks`).

```verum
Spinner.dots().label_text("Loading…").render(area, f.buffer, &mut state);
```

### `Notification` {#notification}
Спливне сповіщення з рівнем (`Info`, `Warning`, `Error`, `Success`).

```verum
Notification.success("Saved!").title("IO").width(40).render(area, buf);
```

### `Scrollbar` {#scrollbar}
Тонкий індикатор прокручування (вертикальний або горизонтальний).

```verum
// Орієнтація визначається КОНСТРУКТОРОМ; `Scrollbar.new` немає, а
// `ScrollbarOrientation` має два варіанти — Vertical і Horizontal.
Scrollbar.vertical()
    .render(area, f.buffer, &mut state);
```

## Діаграми {#charts}

### `Sparkline` {#sparkline}
Компактна стовпчикова діаграма з використанням 8-рівневих блоків Unicode.

```verum
Sparkline.new(data).bar_style(Style.new().fg(Color.Yellow))
```

### `BarChart` {#barchart}
Згруповані стовпчики з підписами та значеннями для кожного стовпчика,
вертикальні або горизонтальні.

```verum
BarChart.new(groups).bar_width(4).group_gap(2).direction(Direction.Vertical)
```

### `Canvas` {#canvas}
Комірка Брайля містить 2×4 крапки, комірка напівблока — 1×2 пікселі, а
комірка блока — один піксель. Видимі обидва кінці кожного діапазону
світових координат. Мінімальне значення x відображається в крайній лівий
піксель, а мінімальне значення y — у нижній піксель. Лінії включають
обидві кінцеві точки.

```verum
let node = Heap.new(LineShape.new(-2.0, 10.0, 2.0, 20.0, Color.Green));
Canvas.new().mode(CanvasMode.Block).x_bounds(-2.0, 2.0).y_bounds(10.0, 20.0)
    .paint(node as Heap<dyn Shape>)
```

В інтерпретаторі VBC звільнення полотна, що володіє фігурою, при
видаленні фігури може повідомляти `typed destruction lacks a concrete owned declaration`.

## Навігація {#navigation}

### `Tabs` {#tabs}
Однорядкова панель вкладок із роздільниками.

```verum
Tabs.new(["Overview", "Metrics", "Logs"]).select(1).divider(" | ")
```

---

Кожен віджет детально описано в `reference/` із повним API та принаймні
одним прикладом коду у форматі скріншоту. Перед випуском у промислову
експлуатацію ознайомтеся зі сторінками окремих віджетів щодо застережень
(обробка широких графем, граничні випадки при зміні розміру тощо).
