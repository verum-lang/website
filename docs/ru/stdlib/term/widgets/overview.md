---
sidebar_position: 1
title: Каталог виджетов
description: "Все встроенные виджеты в одном обзоре с минимальным примером для каждого."
locale: "ru"
canonicalId: "stdlib/term/widgets/overview"
canonicalSha256: "24daee6c05b0ee70"
slug: "/ru/docs/stdlib/term/widgets/overview"
status: partial
status_detail: "Каталог 19 встроенных виджетов в core.term.widget; 18 из 19 наборов виджетов проходят в интерпретаторе в core-tests/term/widget/*, тогда как widget/canvas остаётся непроверенным, а паритет нативного AOT отслеживается отдельно."
---

# Каталог виджетов {#widget-catalogue}

`core.term.widget` включает девятнадцать компонуемых виджетов. Восемнадцать из них реализуют `Widget` (без состояния) или `StatefulWidget` (со связанным типом `State`); `TermSplit` вычисляет прямоугольники панелей через `layout` и отрисовывает разделитель через `render_divider`. Четыре типа также реэкспортируются под короткими псевдонимами в `core.term.widget` и `core.term`: `TextSpan` (`Span`), `TableRow` (`Row`), `TermGauge` (`Gauge`) и `TermSplit` (`Split`).

## Быстрый старт {#quick-start}

Объедините рамку `Block` со скруглёнными углами и стилизованный `Paragraph` и отрисуйте их в автономный `Buffer`:

```verum
mount core.term.layout.{Rect};
mount core.term.render.{Buffer};
mount core.term.style.{Color, Style};
mount core.term.widget.{Block, BorderType, Borders, Line, Paragraph, Widget};

fn main() {
    let panel = Block.new()
        .title(" Logs ")
        .borders(Borders.ALL)
        .border_type(BorderType.Rounded)
        .style(Style.new().fg(Color.Cyan));
    let para = Paragraph.new()
        .text([Line.raw("First line"), Line.styled("Second", Style.new().bold())])
        .block(panel);
    let mut buf = Buffer.new(30, 6);
    para.render(Rect.new(0, 0, 30, 6), &mut buf);
    assert_eq(buf.height(), 6);
    print("term widget overview ok");
}
```

## Контейнеры и рамки {#containers-framing}

### `Block` {#block}
Рамка + заголовок + внутренние отступы — универсальный виджет обрамления.

```verum
Block.new()
    .title(" Logs ")
    .borders(Borders.ALL)
    .border_type(BorderType.Rounded)
    .style(Style.new().fg(Color.Cyan))
```

Для пользовательской рамки передайте `BorderType.Custom { chars }` в `border_type`. Соберите `chars` как запись `BorderChars` с символом для каждой стороны (`top`, `bottom`, `left`, `right`) и каждого угла (`top_left`, `top_right`, `bottom_left`, `bottom_right`).

### `Split` {#split}
Две панели с интерактивным разделителем (горизонтальным или вертикальным). Размеры панелей задаются в `SplitState` (`SplitState.ratio` или `SplitState.fixed`).

```verum
let state = SplitState.ratio(0.3);
let (left, div, right) = TermSplit.horizontal().layout(area, &state);
TermSplit.horizontal().render_divider(div, buf, &state);
```

## Текст {#text}

### `Paragraph` {#paragraph}
Стилизованный многострочный текст с переносом `NoWrap`, `CharWrap` или `WordWrap`.

```verum
Paragraph.new()
    .text([Line.raw("First line"), Line.styled("Second", Style.new().bold())])
    .wrap(Wrap.WordWrap)          // NoWrap | WordWrap | CharWrap
    .alignment(Alignment.Center)
```

## Списки и таблицы {#lists-tables}

Внутри `Model.view(&self, frame: &mut Frame)` рендерьте виджеты с состоянием через `frame.render_stateful_widget(widget, area, &mut state)` (или рендерьте напрямую в отдельный `&mut Buffer` в модульных тестах и пользовательских конвейерах, либо заимствуйте `frame.buffer_mut()` для помощников вроде `TermSplit.render_divider`).

### `SelectableList` {#selectablelist}
Прокручиваемый список с одиночным выбором. `new` и `highlight_symbol` принимают владеемые значения (`List<Line>` и `Text`).

```verum
SelectableList.new(items)
    .block(Block.new().title("Files"))
    .highlight_style(Style.new().reversed())
    .highlight_symbol("> ")
    .render(area, &mut buf, &mut state);
```

### `Table` {#table}
Структурированные строки с ширинами столбцов `LayoutConstraint`. Ширины передаются аргументом конструктора — метода `.widths(…)` нет — а тип строки называется `TableRow` (реэкспортируется как `Row`).

```verum
Table.new(rows, [LayoutConstraint.Percentage(40),
                 LayoutConstraint.Percentage(60)])
    .header(TableRow.new(["Name", "Value"]))
    .highlight_spacing(HighlightSpacing.WhenSelected)
    .render(area, &mut buf, &mut state);
```

### `Tree<T>` {#tree}
Вложенные элементы с раскрытием/сворачиванием, соединительными линиями и выбором по пути.

```verum
Tree.new(items)
    .highlight_style(Style.new().bg(Color.Blue).fg(Color.White))
    .highlight_symbol("> ")
    .render(area, &mut buf, &mut state);
```

## Ввод {#input}

### `TextInput` {#textinput}
Однострочный редактор с выделением, отменой/повтором, буфером обмена, графемным курсором и сочетаниями клавиш Emacs.

```verum
TextInput.new()
    .block(Block.new().title("Search"))
    .placeholder("type here…")
    .render(area, &mut buf, &mut state);
```

### `TextArea` {#textarea}
Многострочный редактор с хранением в массиве строк, нумерацией строк и раскрытием табуляций.

```verum
TextArea.new()
    .line_numbers(true)
    .wrap(WrapMode.NoWrap)
    .render(area, &mut buf, &mut state);
```

### `Dropdown<T>` {#dropdown}
Выпадающий список с опциональным инкрементальным поиском.

```verum
Dropdown.new(items, |x| x.name.clone())
    .searchable(true)
    .max_visible(8)
    .render(area, &mut buf, &mut state);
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
Плавный индикатор прогресса (8 субъячеечных уровней ▏▎▍▌▋▊▉█). `TermGauge` реэкспортируется как `Gauge` и принимает `.percent(Int)` или `.ratio(Float)`.

```verum
TermGauge.new().percent(state.progress).style(Style.new().fg(Color.Green))
```

### `Spinner` {#spinner}
Покадровая анимация (`dots`, `line`, `moon`, `earth`, `arrows`, `blocks`, а также `SpinnerFrames.dots_pulse()` через `Spinner.new`).

```verum
Spinner.dots().label_text("Loading…").render(area, &mut buf, &mut state);
```

### `Notification` {#notification}
Всплывающее уведомление с уровнем важности `NotificationLevel` (`Info`, `Warning`, `Error`, `Success`).

```verum
Notification.success("Saved!").title("IO").width(40).render(area, buf);
```

### `Scrollbar` {#scrollbar}
Тонкая полоса прокрутки (вертикальная или горизонтальная).

```verum
// Orientation picks the constructor; there is no `Scrollbar.new`, and
// `ScrollbarOrientation` has two variants — Vertical and Horizontal.
Scrollbar.vertical()
    .render(area, &mut buf, &mut state);
```

## Графики {#charts}

### `Sparkline` {#sparkline}
Компактная столбчатая диаграмма с 8-уровневыми блоками Unicode.

```verum
Sparkline.new(data).bar_style(Style.new().fg(Color.Yellow))
```

### `BarChart` {#barchart}
Сгруппированные столбцы с подписями и значениями для каждого столбца, вертикальные или горизонтальные.

```verum
BarChart.new(groups).bar_width(4).group_gap(2).direction(Direction.Vertical)
```

### `Canvas` {#canvas}
Ячейка Брайля содержит 2×4 точки, ячейка полублоков — 1×2 пикселя, а блочная ячейка — один пиксель. Оба конца каждого диапазона мировых координат видны. Минимальное значение x отображается в самый левый пиксель, а минимальное значение y — в самый нижний пиксель. Отрезки включают обе конечные точки.

```verum
let node = Heap.new(LineShape.new(-2.0, 10.0, 2.0, 20.0, Color.Green));
Canvas.new().mode(CanvasMode.Block).x_bounds(-2.0, 2.0).y_bounds(10.0, 20.0)
    .paint(node as Heap<dyn Shape>)
```

В интерпретаторе VBC освобождение холста, владеющего фигурой, может сообщать `typed destruction lacks a concrete owned declaration` при уничтожении фигуры.

## Навигация {#navigation}

### `Tabs` {#tabs}
Однострочная панель вкладок с разделителями.

```verum
Tabs.new(["Overview", "Metrics", "Logs"]).select(1).divider(" | ")
```

---

Полные сигнатуры конструкторов, методов настройки и методов состояния для каждого виджета см. в [справочнике API — виджеты](../reference/api-widgets).
