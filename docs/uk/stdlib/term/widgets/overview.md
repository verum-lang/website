---
sidebar_position: 1
title: Каталог віджетів
description: "Усі вбудовані віджети з першого погляду з мінімальним прикладом для кожного."
locale: "uk"
canonicalId: "stdlib/term/widgets/overview"
canonicalSha256: "24daee6c05b0ee70"
slug: "/uk/docs/stdlib/term/widgets/overview"
status: partial
status_detail: "Каталог 19 вбудованих віджетів у core.term.widget; 18 із 19 наборів віджетів проходять в інтерпретаторі в core-tests/term/widget/*, тоді як widget/canvas залишається неперевіреним, а паритет нативного AOT відстежується окремо."
---

# Каталог віджетів {#widget-catalogue}

`core.term.widget` містить дев’ятнадцять компонованих віджетів. Вісімнадцять реалізують `Widget` (без стану) або `StatefulWidget` (із пов’язаним типом `State`); `TermSplit` обчислює прямокутники панелей через `layout` і малює роздільник через `render_divider`. Чотири типи також мають коротші псевдоніми реекспорту в `core.term.widget` і `core.term`: `TextSpan` (`Span`), `TableRow` (`Row`), `TermGauge` (`Gauge`) і `TermSplit` (`Split`).

## Швидкий старт {#quick-start}

Поєднайте рамку `Block` із закругленими кутами та стилізований `Paragraph` і відрендерьте їх в автономний `Buffer`:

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

## Контейнери та рамки {#containers-framing}

### `Block` {#block}
Рамка + заголовок + внутрішні відступи — універсальний віджет обрамлення.

```verum
Block.new()
    .title(" Logs ")
    .borders(Borders.ALL)
    .border_type(BorderType.Rounded)
    .style(Style.new().fg(Color.Cyan))
```

Для власної рамки передайте `BorderType.Custom { chars }` у `border_type`. Побудуйте `chars` як запис `BorderChars` із символом для кожного краю (`top`, `bottom`, `left`, `right`) і кожного кута (`top_left`, `top_right`, `bottom_left`, `bottom_right`).

### `Split` {#split}
Дві панелі з інтерактивним роздільником (горизонтальним або вертикальним). Розміри панелей зберігаються у `SplitState` (`SplitState.ratio` або `SplitState.fixed`).

```verum
let state = SplitState.ratio(0.3);
let (left, div, right) = TermSplit.horizontal().layout(area, &state);
TermSplit.horizontal().render_divider(div, buf, &state);
```

## Текст {#text}

### `Paragraph` {#paragraph}
Стилізований багаторядковий текст із перенесенням `NoWrap`, `CharWrap` або `WordWrap`.

```verum
Paragraph.new()
    .text([Line.raw("First line"), Line.styled("Second", Style.new().bold())])
    .wrap(Wrap.WordWrap)          // NoWrap | WordWrap | CharWrap
    .alignment(Alignment.Center)
```

## Списки й таблиці {#lists-tables}

Усередині `Model.view(&self, frame: &mut Frame)` рендерьте віджети зі станом за допомогою `frame.render_stateful_widget(widget, area, &mut state)` (або рендерьте безпосередньо в окремий `&mut Buffer` у модульних тестах та власних конвеєрах, чи позичайте `frame.buffer_mut()` для таких помічників, як `TermSplit.render_divider`).

### `SelectableList` {#selectablelist}
Прокручуваний список з одиничним вибором. `new` і `highlight_symbol` приймають власні значення (`List<Line>` і `Text`).

```verum
SelectableList.new(items)
    .block(Block.new().title("Files"))
    .highlight_style(Style.new().reversed())
    .highlight_symbol("> ")
    .render(area, &mut buf, &mut state);
```

### `Table` {#table}
Структуровані рядки із ширинами стовпців `LayoutConstraint`. Ширини є аргументом конструктора — методу `.widths(…)` немає — а тип рядка називається `TableRow` (реекспортується як `Row`).

```verum
Table.new(rows, [LayoutConstraint.Percentage(40),
                 LayoutConstraint.Percentage(60)])
    .header(TableRow.new(["Name", "Value"]))
    .highlight_spacing(HighlightSpacing.WhenSelected)
    .render(area, &mut buf, &mut state);
```

### `Tree<T>` {#tree}
Вкладені елементи з розгортанням/згортанням, з’єднувачами та вибором за шляхом.

```verum
Tree.new(items)
    .highlight_style(Style.new().bg(Color.Blue).fg(Color.White))
    .highlight_symbol("> ")
    .render(area, &mut buf, &mut state);
```

## Введення {#input}

### `TextInput` {#textinput}
Однорядковий редактор із виділенням, скасуванням/повторенням, буфером обміну, графемним курсором і комбінаціями клавіш Emacs.

```verum
TextInput.new()
    .block(Block.new().title("Search"))
    .placeholder("type here…")
    .render(area, &mut buf, &mut state);
```

### `TextArea` {#textarea}
Багаторядковий редактор зі зберіганням у масиві рядків, номерами рядків і розкриттям табуляцій.

```verum
TextArea.new()
    .line_numbers(true)
    .wrap(WrapMode.NoWrap)
    .render(area, &mut buf, &mut state);
```

### `Dropdown<T>` {#dropdown}
Віджет вибору з опціональним інкрементальним пошуком.

```verum
Dropdown.new(items, |x| x.name.clone())
    .searchable(true)
    .max_visible(8)
    .render(area, &mut buf, &mut state);
```

### `Menu` {#menu}
Вертикальне меню з підменю, гарячими клавішами, вимкненими пунктами та роздільниками.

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

## Прогрес і зворотний зв’язок {#progress-feedback}

### `Gauge` {#gauge}
Плавний індикатор прогресу (8 підкоміркових рівнів ▏▎▍▌▋▊▉█). `TermGauge` реекспортується як `Gauge` і приймає `.percent(Int)` або `.ratio(Float)`.

```verum
TermGauge.new().percent(state.progress).style(Style.new().fg(Color.Green))
```

### `Spinner` {#spinner}
Покадрова анімація (`dots`, `line`, `moon`, `earth`, `arrows`, `blocks`, а також `SpinnerFrames.dots_pulse()` через `Spinner.new`).

```verum
Spinner.dots().label_text("Loading…").render(area, &mut buf, &mut state);
```

### `Notification` {#notification}
Спливне сповіщення із серйозністю `NotificationLevel` (`Info`, `Warning`, `Error`, `Success`).

```verum
Notification.success("Saved!").title("IO").width(40).render(area, buf);
```

### `Scrollbar` {#scrollbar}
Тонкий індикатор прокручування (вертикальний або горизонтальний).

```verum
// Orientation picks the constructor; there is no `Scrollbar.new`, and
// `ScrollbarOrientation` has two variants — Vertical and Horizontal.
Scrollbar.vertical()
    .render(area, &mut buf, &mut state);
```

## Діаграми {#charts}

### `Sparkline` {#sparkline}
Компактна стовпчикова діаграма з 8-рівневими блоками Unicode.

```verum
Sparkline.new(data).bar_style(Style.new().fg(Color.Yellow))
```

### `BarChart` {#barchart}
Згруповані стовпчики з підписами та значеннями для кожного стовпчика, вертикальні або горизонтальні.

```verum
BarChart.new(groups).bar_width(4).group_gap(2).direction(Direction.Vertical)
```

### `Canvas` {#canvas}
Комірка Брайля містить 2×4 крапки, комірка півблоків — 1×2 пікселі, а блочна комірка — один піксель. Обидва кінці кожного діапазону світових координат видимі. Мінімальне значення x відображається в крайній лівий піксель, а мінімальне значення y — у нижній піксель. Лінії включають обидві кінцеві точки.

```verum
let node = Heap.new(LineShape.new(-2.0, 10.0, 2.0, 20.0, Color.Green));
Canvas.new().mode(CanvasMode.Block).x_bounds(-2.0, 2.0).y_bounds(10.0, 20.0)
    .paint(node as Heap<dyn Shape>)
```

В інтерпретаторі VBC звільнення полотна, що володіє фігурою, може повідомляти `typed destruction lacks a concrete owned declaration` під час знищення фігури.

## Навігація {#navigation}

### `Tabs` {#tabs}
Однорядкова панель вкладок із роздільниками.

```verum
Tabs.new(["Overview", "Metrics", "Logs"]).select(1).divider(" | ")
```

---

Повні сигнатури конструкторів, методів налаштування та методів стану для кожного віджета дивіться в [довіднику API — віджети](../reference/api-widgets).
