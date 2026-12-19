---
sidebar_position: 1
title: Каталог виджетов
description: "Обзор всех встроенных виджетов с минимальным примером для каждого."
locale: "ru"
canonicalId: "stdlib/term/widgets/overview"
canonicalSha256: "69944f94c036de82"
slug: "/ru/docs/stdlib/term/widgets/overview"
---

# Каталог виджетов {#widget-catalogue}

Модуль `core.term.widget` поставляет двадцать компонуемых виджетов. Каждый из них
реализует протокол `Widget` (без состояния) или `StatefulWidget` (со связанным
типом `State`). Каждый виджет принимает `Style` и необязательную обёртку `Block`.

## Контейнеры и обрамление {#containers-framing}

### `Block` {#block}
Рамка + заголовок + внутренние отступы — универсальный виджет обрамления.

```verum
Block.new()
    .title(" Logs ")
    .borders(Borders.ALL)
    .border_type(BorderType.Rounded)
    .style(Style.new().fg(Color.Cyan))
```

Для пользовательской рамки передайте `BorderType.Custom { chars }` в
`border_type`. Сконструируйте `chars` как запись `BorderChars` с глифом для
каждой стороны (`top`, `bottom`, `left`, `right`) и каждого угла (`top_left`,
`top_right`, `bottom_left`, `bottom_right`).

### `Split` {#split}
Две панели с интерактивным разделителем (горизонтальным или вертикальным).

```verum
let (left, div, right) = TermSplit.horizontal().ratio(0.3).layout(area, &state);
TermSplit.horizontal().render_divider(div, buf, &state);
```

## Текст {#text}

### `Paragraph` {#paragraph}
Стилизованный многострочный текст с режимами переноса `NoWrap`, `CharWrap` или `WordWrap`.

```verum
Paragraph.new()
    .text([Line.raw("First line"), Line.styled("Second", Style.new().bold())])
    .wrap(Wrap.WordWrap)          // NoWrap | WordWrap | CharWrap
    .alignment(Alignment.Center)
```

## Списки и таблицы {#lists-tables}

### `SelectableList` {#selectablelist}
Прокручиваемый список с одиночным выбором.

```verum
SelectableList.new(&items)
    .block(Block.new().title("Files"))
    .highlight_style(Style.new().reversed())
    .highlight_symbol(&"> ")
    .render(area, f.buffer, &mut state);
```

### `Table` {#table}
Структурированные строки с ширинами столбцов на основе `LayoutConstraint`.
Ширины передаются как аргумент КОНСТРУКТОРА — строителя `.widths(…)` нет, —
а типом строки является `TableRow`.

```verum
Table.new(rows, [LayoutConstraint.Percentage(40),
                 LayoutConstraint.Percentage(60)])
    .header(TableRow.new(["Name", "Value"]))
    .highlight_spacing(HighlightSpacing.WhenSelected)
    .render(area, f.buffer, &mut state);
```

### `Tree<T>` {#tree}
Вложенные элементы с раскрытием/сворачиванием, соединительными линиями и
выбором по пути.

```verum
Tree.new(items)
    .highlight_style(Style.new().bg(Color.Blue).fg(Color.White))
    .highlight_symbol(&"> ")
    .render(area, f.buffer, &mut state);
```

## Ввод {#input}

### `TextInput` {#textinput}
Однострочный редактор с выделением, отменой/повтором (undo/redo), буфером обмена,
графемо-ориентированным курсором и привязками клавиш Emacs.

```verum
TextInput.new()
    .block(Block.new().title("Search"))
    .placeholder("type here…")
    .render(area, f.buffer, &mut state);
```

### `TextArea` {#textarea}
Многострочный редактор с построчным хранением, нумерацией строк и раскрытием табуляции.

```verum
TextArea.new()
    .line_numbers(true)
    .wrap(WrapMode.NoWrap)
    .render(area, f.buffer, &mut state);
```

### `Dropdown<T>` {#dropdown}
Выпадающий список выбора с опциональным инкрементальным поиском.

```verum
Dropdown.new(items, |x| x.name.clone())
    .searchable(true)
    .max_visible(8)
    .render(area, f.buffer, &mut state);
```

### `Menu` {#menu}
Вертикальное меню с подменю, горячими клавишами, отключёнными пунктами и разделителями.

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
Модальное окно с кнопками.

```verum
Dialog.new("Save changes?")
    .buttons([DialogButton.new("Save"), DialogButton.new("Discard"), DialogButton.new("Cancel")])
```

## Прогресс и обратная связь {#progress-feedback}

### `Gauge` {#gauge}
Плавный индикатор прогресса (8 субъячеечных уровней `▏▎▍▌▋▊▉█`).

```verum
TermGauge.new().percent(state.progress).style(Style.new().fg(Color.Green))
```

### `Spinner` {#spinner}
Покадровая анимация (`dots`, `line`, `moon`, `earth`, `arrows`, `blocks`).

```verum
Spinner.dots().label_text("Loading…").render(area, f.buffer, &mut state);
```

### `Notification` {#notification}
Всплывающее уведомление с уровнем важности (`Info`, `Warning`, `Error`, `Success`).

```verum
Notification.success("Saved!").title("IO").width(40).render(area, buf);
```

### `Scrollbar` {#scrollbar}
Тонкий индикатор прокрутки (вертикальный или горизонтальный).

```verum
// Ориентация задаётся КОНСТРУКТОРОМ; `Scrollbar.new` не существует, а
// `ScrollbarOrientation` имеет два варианта — Vertical и Horizontal.
Scrollbar.vertical()
    .render(area, f.buffer, &mut state);
```

## Диаграммы {#charts}

### `Sparkline` {#sparkline}
Компактная столбчатая диаграмма с использованием 8-уровневых блоков Unicode.

```verum
Sparkline.new(data).bar_style(Style.new().fg(Color.Yellow))
```

### `BarChart` {#barchart}
Сгруппированные столбцы с подписями и значениями для каждого столбца,
вертикальные или горизонтальные.

```verum
BarChart.new(groups).bar_width(4).group_gap(2).direction(Direction.Vertical)
```

### `Canvas` {#canvas}
Ячейка Брайля содержит 2×4 точки, полублочная ячейка — 1×2 пикселя, а блочная
ячейка — один пиксель. Оба конца каждого диапазона мировых координат видимы.
Минимальное значение x отображается на самый левый пиксель, а минимальное y — на
нижний пиксель. Линии включают обе конечные точки.

```verum
let node = Heap.new(LineShape.new(-2.0, 10.0, 2.0, 20.0, Color.Green));
Canvas.new().mode(CanvasMode.Block).x_bounds(-2.0, 2.0).y_bounds(10.0, 20.0)
    .paint(node as Heap<dyn Shape>)
```

В интерпретаторе VBC освобождение холста, владеющего фигурой, может сообщать об
ошибке `typed destruction lacks a concrete owned declaration` при уничтожении фигуры.

## Навигация {#navigation}

### `Tabs` {#tabs}
Однострочная панель вкладок с разделителями.

```verum
Tabs.new(["Overview", "Metrics", "Logs"]).select(1).divider(" | ")
```

---

Каждый виджет подробно документирован в разделе `reference/` с полным описанием API
и как минимум одним примером кода в стиле снимка экрана. Перед выводом в продакшен
изучите отдельные страницы на предмет нюансов (обработка широких графем, граничные
случаи при изменении размера и т.д.).
