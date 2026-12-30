---
sidebar_position: 1
locale: "ru"
title: "Справочник API — виджеты"
description: "Полный справочник сигнатур всех виджетов модуля core.term.widget."
canonicalId: "stdlib/term/reference/api-widgets"
canonicalSha256: "8cef2bd2f2e751ec"
slug: "/ru/docs/stdlib/term/reference/api-widgets"
status: partial
status_detail: "18 из 19 встроенных виджетов проходят в интерпретаторе в core-tests/term/widget/{barchart, block, dialog, dropdown, gauge, input, list, menu, notification, paragraph, scrollbar, sparkline, spinner, split, table, tabs, textarea, tree}; widget/canvas остаётся непроверенным, а паритет нативного AOT отслеживается отдельно."
---

# Справочник API — виджеты {#api-reference-widgets}

Все 19 структур виджетов и их типы состояния расположены в модуле
`core.term.widget` и реэкспортируются как из `core.term.widget.*`, так и из
корневого модуля `core.term.*`. Четыре типа используют сокращённые псевдонимы в
этих реэкспортах, сохраняя полные имена в своих конечных подмодулях:
`TextSpan` (`Span`), `TableRow` (`Row`), `TermGauge` (`Gauge`) и `TermSplit`
(`Split`). Сопутствующие типы конфигурации, упоминаемые ниже (`BorderChars`,
`ScrollbarOrientation`, `CanvasMode`, `Marker`, `Shape`, `SparkDirection`,
`BarSet`, `Pos`), экспортируются из `core.term.widget`, а не из `core.term`.
Модуль `core.term.app` экспортирует каркас приложения
(`Model`, `Command`, `Subscription`, интерактивные запросы, средства
доступности), а не виджеты. Эта страница представляет собой сжатый справочник;
подробные объяснения с примерами см. в [каталоге виджетов](../widgets/overview.md).

## Быстрый старт {#quick-start}

Вычислите внутренний прямоугольник `Block` и отрисуйте обрамлённый `Paragraph` в автономный буфер `Buffer`:

```verum
mount core.term.layout.{Rect};
mount core.term.render.{Buffer};
mount core.term.style.{Style};
mount core.term.widget.{Alignment, Block, Borders, Line, Paragraph, Widget};

fn main() {
    let block = Block.new()
        .title("Status")
        .title_alignment(Alignment.Center)
        .borders(Borders.ALL);
    let inner = block.inner(Rect.new(0, 0, 20, 5));
    assert_eq(inner.width(), 18);
    assert_eq(inner.height(), 3);
    let para = Paragraph.new()
        .text([Line.raw("Ready")])
        .block(block)
        .style(Style.new());
    let mut buf = Buffer.new(20, 5);
    para.render(Rect.new(0, 0, 20, 5), &mut buf);
    assert_eq(buf.width(), 20);
    print(f"term widgets ok: inner={inner.width()}x{inner.height()}");
}
```

## Протоколы {#protocols}

```verum
public type Widget is protocol {
    fn render(&self, area: Rect, buf: &mut Buffer);
};

public type StatefulWidget is protocol {
    type State;
    fn render(self, area: Rect, buf: &mut Buffer, state: &mut Self.State);
};

public type Styled is protocol {
    fn style(self, style: Style) -> Self;
};
```

## `Block` {#block}

`Block` реализует протоколы `Widget` и `Styled`. Методы-строители принимают
`self` по значению и возвращают `Block`; метод `inner` заимствует `&self`.

```verum
public type BorderType is
    | None
    | Plain
    | Rounded
    | Double
    | Thick
    | Custom { public chars: BorderChars };

public type Alignment is Left | Center | Right;
```

| Метод | Действие |
| --- | --- |
| `Block.new() -> Block` | Создать блок с параметрами `Borders.NONE`, `BorderType.Rounded`, `Alignment.Left` и `Margin.ZERO` |
| `.title(self, title: Text) -> Block` | Задать заголовок на верхней границе |
| `.title_alignment(self, align: Alignment) -> Block` | Выровнять заголовок (`Left`, `Center`, `Right`) |
| `.borders(self, borders: Borders) -> Block` | Выбрать стороны рамки (`NONE`, `TOP`, `RIGHT`, `BOTTOM`, `LEFT`, `ALL` или `.union(other)`) |
| `.border_type(self, bt: BorderType) -> Block` | Выбрать начертание линий рамки (`None`, `Plain`, `Rounded`, `Double`, `Thick` или `Custom`) |
| `.border_style(self, style: Style) -> Block` | Задать стиль для символов рамки и заголовка |
| `.style(self, style: Style) -> Block` | Задать стиль заполнения фона и содержимого (`Styled`) |
| `.padding(self, padding: Margin) -> Block` | Добавить внутренний отступ `Margin` вокруг содержимого |
| `.inner(&self, area: Rect) -> Rect` | Вычислить внутреннюю область, остающуюся после рамок и отступов |

## `Paragraph` {#paragraph}

`Paragraph` реализует `Widget` и `Styled`. Тип `TextSpan` реэкспортируется под
псевдонимом `Span` из `core.term.widget` и `core.term`.

```verum
public type Wrap is
    | NoWrap
    | WordWrap
    | CharWrap;
```

| Метод | Действие |
| --- | --- |
| `Paragraph.new() -> Paragraph` | Создать пустой абзац (`Wrap.NoWrap`, `Alignment.Left`, прокрутка `(0, 0)`) |
| `.text(self, text: List<Line>) -> Paragraph` | Задать отображаемые строки |
| `.wrap(self, wrap: Wrap) -> Paragraph` | Выбрать режим переноса (`NoWrap`, `WordWrap`, `CharWrap`) |
| `.alignment(self, alignment: Alignment) -> Paragraph` | Задать горизонтальное выравнивание строк |
| `.block(self, block: Block) -> Paragraph` | Обернуть абзац в `Block` |
| `.style(self, style: Style) -> Paragraph` | Задать базовый стиль (`Styled`) |
| `.scroll(self, scroll: (Int, Int)) -> Paragraph` | Задать смещение `(horizontal_offset, vertical_offset)` в ячейках/строках |

Строку из стилизованных фрагментов можно собрать с помощью `Line.from(spans)`,
`Line.raw(text)` или `Line.styled(text, style)`, либо соединить два значения
`TextSpan` вызовом `first.then(second)`. Для инспекции фрагментов и строк
предусмотрены следующие методы:

| Метод | Результат |
| --- | --- |
| `TextSpan.raw(content: Text) -> TextSpan` | Создать фрагмент без стиля |
| `TextSpan.styled(content: Text, style: Style) -> TextSpan` | Создать стилизованный фрагмент |
| `span.content(&self) -> &Text` | Общая ссылка на `Text` фрагмента |
| `span.style(&self) -> Style` | Копия `Style` фрагмента |
| `span.width(&self) -> Int` | Отображаемая ширина в столбцах терминала |
| `line.spans(&self) -> &[TextSpan]` | Срез фрагментов только для чтения в порядке отображения |
| `line.width(&self) -> Int` | Суммарная отображаемая ширина всех фрагментов |

## `SelectableList` {#selectablelist}

`SelectableList` реализует `Styled` и `StatefulWidget` с типом состояния
`type State = ListState`. И `new`, и `highlight_symbol` принимают значения во
владение (`List<Line>` и `Text`).

```verum
public type ListState is {
    public selected: Maybe<Int>,
    public offset: Int,
};
```

| Метод | Действие |
| --- | --- |
| `SelectableList.new(items: List<Line>) -> SelectableList` | Создать список из принадлежащих ему элементов `Line` (префикс по умолчанию `">> "`) |
| `.block(self, block: Block) -> SelectableList` | Обернуть список в `Block` |
| `.style(self, style: Style) -> SelectableList` | Задать базовый стиль (`Styled`) |
| `.highlight_style(self, style: Style) -> SelectableList` | Задать стиль для выбранного элемента |
| `.highlight_symbol(self, symbol: Text) -> SelectableList` | Задать префикс, отрисовываемый перед выбранным элементом |
| `ListState.new() -> ListState` | Создать состояние без выделения со смещением `0` |
| `ListState.with_selected(idx: Int) -> ListState` | Создать состояние с выбранным элементом `idx` |
| `state.next(&mut self, total: Int)` | Переместить выделение на один элемент вниз с циклическим переходом от `total - 1` к `0` |
| `state.previous(&mut self, total: Int)` | Переместить выделение на один элемент вверх с циклическим переходом от `0` к `total - 1` |
| `state.unselect(&mut self)` | Сбросить `selected` в `Maybe.None` |

## `Table` {#table}

Ширины столбцов передаются аргументом конструктора — метода-строителя
`.widths(...)` нет. `TableRow` реэкспортируется как `Row` из `core.term.widget`
и `core.term`; `TableRow.new` принимает значения `Text` для ячеек, а `TableCell`
представляет ячейку с индивидуальным стилем. `Table` реализует `StatefulWidget`
с типом состояния `type State = TableState`.

```verum
public type HighlightSpacing is Always | WhenSelected | Never;

public type TableState is {
    selected: Maybe<Int>,
    offset: Int,
};
```

| Метод | Действие |
| --- | --- |
| `Table.new(rows: List<TableRow>, widths: List<LayoutConstraint>) -> Table` | Создать таблицу со списком строк и ограничениями ширин столбцов |
| `.header(self, row: TableRow) -> Table` | Задать необязательную строку заголовка |
| `.footer(self, row: TableRow) -> Table` | Задать необязательную итоговую строку |
| `.block(self, block: Block) -> Table` | Обернуть таблицу в `Block` |
| `.style(self, style: Style) -> Table` | Задать базовый стиль таблицы |
| `.highlight_style(self, style: Style) -> Table` | Задать стиль для выбранной строки |
| `.highlight_symbol(self, sym: Text) -> Table` | Задать префикс выбранной строки |
| `.highlight_spacing(self, hs: HighlightSpacing) -> Table` | Управлять резервированием места под префикс выделения |
| `.column_spacing(self, spacing: Int) -> Table` | Задать интервал между столбцами в ячейках (по умолчанию `1`) |
| `TableRow.new(cells: List<Text>) -> TableRow` | Собрать нестилизованную строку из текстовых значений |
| `TableRow.styled(cells: List<Text>, style: Style) -> TableRow` | Собрать строку с единым стилем |
| `row.height(self, h: Int) -> TableRow` | Задать высоту строки в линиях (по умолчанию `1`) |
| `row.style(self, s: Style) -> TableRow` | Задать стиль строки |
| `row.bottom_margin(self, m: Int) -> TableRow` | Задать отступ под строкой (по умолчанию `0`) |
| `TableCell.raw(text: Text) -> TableCell` | Создать простую ячейку |
| `TableCell.styled(text: Text, style: Style) -> TableCell` | Создать стилизованную ячейку |
| `TableCell.from_line(line: Line) -> TableCell` | Создать ячейку из существующего объекта `Line` |
| `TableState.new() -> TableState` | Создать состояние таблицы без выделения |
| `TableState.with_selected(idx: Int) -> TableState` | Создать состояние таблицы с выбранной строкой `idx` |
| `state.select(&mut self, index: Maybe<Int>)` | Установить или сбросить выбранную строку |
| `state.next(&mut self, total: Int)` | Переместиться вниз с ограничением на `total - 1` |
| `state.previous(&mut self)` | Переместиться вверх с ограничением на `0` |
| `state.first(&mut self)` | Перейти к строке `0` |
| `state.last(&mut self, total: Int)` | Перейти к строке `(total - 1).max(0)` |

## `TextInput` {#textinput}

`TextInput` реализует `Styled` и `StatefulWidget` с типом состояния
`type State = TextInputState`. И `TextInputState.new()`, и
`TextInputState.with_value(value)` являются ассоциированными конструкторами.

| Метод | Действие |
| --- | --- |
| `TextInput.new() -> TextInput` | Создать однострочное поле ввода |
| `.block(self, block: Block) -> TextInput` | Обернуть поле ввода в `Block` |
| `.style(self, style: Style) -> TextInput` | Задать базовый стиль (`Styled`) |
| `.placeholder(self, text: Text) -> TextInput` | Задать текст-подсказку, отображаемый при пустом значении |
| `.placeholder_style(self, style: Style) -> TextInput` | Задать стиль подсказки |
| `.cursor_style(self, style: Style) -> TextInput` | Задать стиль ячейки курсора |
| `.selection_style(self, style: Style) -> TextInput` | Задать стиль выделенного фрагмента |
| `.mask(self, ch: Char) -> TextInput` | Маскировать каждую графему символом `ch` (например, для паролей) |
| `TextInputState.new() -> TextInputState` | Создать пустое состояние редактора (лимит истории отмен по умолчанию — `64`) |
| `TextInputState.with_value(value: Text) -> TextInputState` | Создать состояние с начальным текстом `value` и курсором в конце |
| `state.history_cap(self, cap: Int) -> TextInputState` | Задать максимальное число хранимых снимков истории отмен (не менее `1`) |
| `state.has_selection(&self) -> Bool` | Вернуть `true`, если позиция якоря отличается от позиции курсора |
| `state.selection_range(&self) -> (Int, Int)` | Вернуть упорядоченную пару байтовых смещений `(start, end)` |
| `state.selected_text(&self) -> Text` | Вернуть выделенную подстроку (или пустую строку при отсутствии выделения) |
| `state.select_all(&mut self)` / `.clear_selection(&mut self)` | Выделить весь текст или свернуть выделение к курсору |
| `state.undo(&mut self) -> Bool` / `.redo(&mut self) -> Bool` | Шагнуть назад или вперёд по истории правок |
| `state.insert_char(&mut self, ch: Char)` / `.insert_text(&mut self, text: &Text)` | Вставить в позицию курсора (заменяя активное выделение) |
| `state.delete_backward(&mut self)` / `.delete_forward(&mut self)` | Удалить одну графему слева или справа от курсора (либо выделение) |
| `state.delete_word_backward(&mut self)` / `.delete_word_forward(&mut self)` | Удалить слово слева или справа от курсора |
| `state.kill_to_end(&mut self) -> Text` / `.kill_to_start(&mut self) -> Text` | Вырезать от курсора до конца или начала строки |
| `state.delete_selection(&mut self) -> Text` / `.clear(&mut self)` | Удалить выделение или полностью очистить буфер |
| `state.move_left` / `move_right` / `move_word_left` / `move_word_right` / `move_home` / `move_end(&mut self, extend_selection: Bool)` | Переместить курсор; при `extend_selection == true` расширить выделение |
| `state.copy(&self) -> Text` / `.cut(&mut self) -> Text` / `.paste(&mut self, text: &Text)` | Вспомогательные операции буфера обмена на уровне виджета |
| `state.handle_key(&mut self, ke: KeyEvent) -> Bool` | Обработать стандартные сочетания Emacs/readline; вернуть `true`, если событие обработано |

Сочетания клавиш по умолчанию (через `handle_key`):

| Клавиша | Действие |
|---|---|
| Ctrl+A / Home | Начало строки |
| Ctrl+E / End | Конец строки |
| Ctrl+B / ← | На графему влево |
| Ctrl+F / → | На графему вправо |
| Alt+B / Ctrl+← | На слово влево |
| Alt+F / Ctrl+→ | На слово вправо |
| Ctrl+K | Вырезать до конца строки |
| Ctrl+U | Вырезать до начала строки |
| Ctrl+W / Ctrl+Backspace | Удалить слово слева |
| Alt+D / Ctrl+Delete | Удалить слово справа |
| Ctrl+H / Backspace | Удалить символ слева |
| Ctrl+D / Delete | Удалить символ справа |
| Ctrl+Z | Отменить (Undo) |
| Ctrl+Y | Повторить (Redo) |
| Shift+стрелка | Расширить выделение |

## `TextArea` {#textarea}

`TextArea` реализует `Styled` и `StatefulWidget` с типом состояния
`type State = TextAreaState`. `TextAreaState.new()` и
`TextAreaState.from_text(text)` являются ассоциированными конструкторами.

```verum
public type WrapMode is NoWrap | CharWrap | WordWrap;

public type Pos is {
    public line: Int,
    public col: Int,
};
// Методы: Pos.new(line: Int, col: Int) -> Pos, eq(&self, other: &Pos) -> Bool, lt(&self, other: &Pos) -> Bool
```

| Метод | Действие |
| --- | --- |
| `TextArea.new() -> TextArea` | Создать многострочный редактор (`WrapMode.NoWrap`, `tab_width: 4`) |
| `.block(self, b: Block) -> TextArea` | Обернуть редактор в `Block` |
| `.style(self, st: Style) -> TextArea` | Задать базовый стиль (`Styled`) |
| `.cursor_style(self, s: Style) -> TextArea` | Задать стиль ячейки курсора |
| `.selection_style(self, s: Style) -> TextArea` | Задать стиль подсветки выделения |
| `.line_numbers(self, on: Bool) -> TextArea` | Включить или скрыть поле номеров строк |
| `.line_number_style(self, s: Style) -> TextArea` | Задать стиль поля номеров строк |
| `.wrap(self, w: WrapMode) -> TextArea` | Задать режим переноса при отображении |
| `.tab_width(self, n: Int) -> TextArea` | Задать число отображаемых пробелов на табуляцию (не менее `1`) |
| `TextAreaState.new() -> TextAreaState` | Создать пустое однострочное состояние |
| `TextAreaState.from_text(text: &Text) -> TextAreaState` | Разбить `text` по `'\n'` и установить курсор в конец |
| `state.to_text(&self) -> Text` | Соединить строки через `"\n"` |
| `state.has_selection(&self) -> Bool` / `.selection_range(&self) -> (Pos, Pos)` | Проверить наличие выделения и получить упорядоченные позиции `(start, end)` |
| `state.select_all(&mut self)` / `.clear_selection(&mut self)` | Выделить весь документ или сбросить выделение |
| `state.undo(&mut self) -> Bool` / `.redo(&mut self) -> Bool` | Перейти по истории правок (ограничена `64` снимками) |
| `state.insert_char(&mut self, ch: Char)` / `.insert_text(&mut self, text: &Text)` / `.insert_newline(&mut self)` | Вставить текст или перенести строку в позиции курсора |
| `state.delete_backward(&mut self)` / `.delete_forward(&mut self)` | Удалить графему, объединить строки или удалить выделение |
| `state.move_left` / `move_right` / `move_up` / `move_down` / `move_line_start` / `move_line_end` / `move_document_start` / `move_document_end(&mut self, ext: Bool)` | Переместить курсор с возможностью расширения выделения |
| `state.copy(&self) -> Text` / `.cut(&mut self) -> Text` / `.paste(&mut self, text: &Text)` | Операции буфера обмена для одной или нескольких строк |
| `state.handle_key(&mut self, ke: KeyEvent) -> Bool` | Обработать навигацию, редактирование, Enter, Tab, Ctrl+A/E/Z/Y и Ctrl+Home/End |

## `Dropdown<T>` {#dropdown}

`Dropdown<T>` реализует `Styled` и `StatefulWidget` с типом состояния
`type State = DropdownState`. `DropdownState.new()` и
`DropdownState.with_selected(idx)` являются ассоциированными конструкторами.

| Метод | Действие |
| --- | --- |
| `Dropdown.new(items: List<T>, label_fn: fn(&T) -> Text) -> Dropdown<T>` | Создать выпадающий список из набора элементов и функции форматирования подписей |
| `.placeholder(self, t: Text) -> Dropdown<T>` | Задать текст при отсутствии выбранного элемента (по умолчанию `"(select)"`) |
| `.closed_block(self, b: Block) -> Dropdown<T>` | Задать необязательный `Block` вокруг заголовка в закрытом состоянии |
| `.open_block(self, b: Block) -> Dropdown<T>` | Задать `Block` вокруг открытого всплывающего списка |
| `.style(self, st: Style) -> Dropdown<T>` | Задать базовый стиль (`Styled`) |
| `.highlight_style(self, s: Style) -> Dropdown<T>` | Задать стиль подсвеченного элемента во всплывающем списке |
| `.chevron_style(self, s: Style) -> Dropdown<T>` | Задать стиль индикатора раскрытия (шеврона) |
| `.placeholder_style(self, s: Style) -> Dropdown<T>` | Задать стиль текста-подсказки |
| `.search_style(self, s: Style) -> Dropdown<T>` | Задать стиль строки инкрементального поиска |
| `.max_visible(self, n: Int) -> Dropdown<T>` | Задать число видимых строк во всплывающем списке (по умолчанию `8`, не менее `1`) |
| `.searchable(self, on: Bool) -> Dropdown<T>` | Включить или отключить регистронезависимую фильтрацию по подстроке |
| `DropdownState.new() -> DropdownState` | Создать закрытое состояние без выбранного элемента |
| `DropdownState.with_selected(idx: Int) -> DropdownState` | Создать закрытое состояние с предварительно выбранным элементом `idx` |
| `state.toggle(&mut self)` / `.close(&mut self)` / `.open_it(&mut self)` | Открыть или закрыть всплывающий список (закрытие очищает строку поиска) |
| `state.selected_index(&self) -> Maybe<Int>` | Вернуть индекс выбранного элемента в `items` |
| `state.handle_key<T>(&mut self, d: &Dropdown<T>, ke: KeyEvent) -> Bool` | Обработать Enter/Space/Escape/стрелки/PageUp/PageDown/Home/End и ввод в строку поиска |

## `TermSplit` {#termsplit}

`TermSplit` реэкспортируется как `Split` из `core.term.widget` и `core.term`.
Вместо прямой реализации `Widget` он вычисляет прямоугольники панелей методом
`layout` и отрисовывает разделитель методом `render_divider`. Размеры панелей
хранятся в `SplitState` (`SplitState.ratio` или `SplitState.fixed`).

```verum
public type SplitOrientation is Horizontal | Vertical;

public type SplitSize is
    | Ratio(Float)
    | Fixed(Int);
```

| Метод | Действие |
| --- | --- |
| `TermSplit.horizontal() -> TermSplit` | Левая и правая панели с вертикальным разделителем (`min_first: 3`, `min_second: 3`) |
| `TermSplit.vertical() -> TermSplit` | Верхняя и нижняя панели с горизонтальным разделителем |
| `.divider_style(self, s: Style) -> TermSplit` | Задать стиль разделителя в обычном состоянии |
| `.dragging_style(self, s: Style) -> TermSplit` | Задать стиль разделителя при перетаскивании |
| `.show_divider(self, on: Bool) -> TermSplit` | Показать или скрыть разделитель |
| `.divider_width(self, w: Int) -> TermSplit` | Задать толщину разделителя в ячейках (по умолчанию `1`, не менее `0`) |
| `.min_first(self, n: Int) -> TermSplit` | Задать минимальный размер первой панели |
| `.min_second(self, n: Int) -> TermSplit` | Задать минимальный размер второй панели |
| `.layout(&self, area: Rect, state: &SplitState) -> (Rect, Rect, Rect)` | Вычислить прямоугольники `(first_pane, divider, second_pane)` |
| `.render_divider(&self, area: Rect, buf: &mut Buffer, state: &SplitState)` | Отрисовать разделитель в его прямоугольной области |
| `SplitState.ratio(r: Float) -> SplitState` | Инициализировать долю первой панели с ограничением в `[0.0, 1.0]` |
| `SplitState.fixed(n: Int) -> SplitState` | Инициализировать фиксированный размер первой панели в ячейках (`>= 0`) |
| `state.resize(&mut self, delta: Int, available: Int, min_first: Int, min_second: Int)` | Сдвинуть разделитель на `delta` ячеек в пределах допустимых границ |
| `state.set_ratio(&mut self, r: Float)` / `.set_fixed(&mut self, n: Int)` | Переключить режим задания размера и его значение |
| `state.focus_next(&mut self)` | Переключить `focused_pane` между `0` и `1` |
| `state.handle_resize_key(&mut self, split: &TermSplit, area: Rect, ke: KeyEvent, step: Int) -> Bool` | Обработать изменение размера сочетанием `Ctrl+стрелка` вдоль оси разделения |
| `state.handle_mouse(&mut self, split: &TermSplit, area: Rect, me: MouseEvent) -> Bool` | Отслеживать перетаскивание разделителя левой кнопкой мыши |

## Другие виджеты {#other-widgets}

Остальные виджеты описаны с примерами в [каталоге виджетов](../widgets/overview.md).
Каждый из них реализует `Widget` или `StatefulWidget`; ниже приведены их
конструкторы и основные методы настройки:

| Виджет | Протокол | Конструкторы и примечания |
| --- | --- | --- |
| `TermGauge` (реэкспорт `Gauge`) | `Widget` | `TermGauge.new()` — цепочка `.ratio(Float)` или `.percent(Int)`, `.label(TextSpan)` / `.label_text(Text)`, `.block(Block)`, `.gauge_style(Style)`, `.style(Style)`, `.use_unicode(Bool)` |
| `Tabs` | `Widget` | `Tabs.new(titles: List<Text>)` или `Tabs.from_lines(titles: List<Line>)` — цепочка `.select(Int)`, `.block(Block)`, `.divider(Text)`, `.padding(left: Int, right: Int)` |
| `Scrollbar` | `StatefulWidget` (`ScrollbarState`) | `Scrollbar.vertical()` или `Scrollbar.horizontal()` (`Scrollbar.new` отсутствует); `ScrollbarState.new(content_length: Int, viewport_length: Int)` |
| `Canvas` | `Widget`, `Styled` | `Canvas.new()` — цепочка `.mode(CanvasMode)` (режим диспетчеризации, используемый в `render`), `.x_bounds(min: Float, max: Float)`, `.y_bounds(min: Float, max: Float)`, `.paint(shape: Heap<dyn Shape>)` (примечание: `.marker(Marker)` сохраняется, но в настоящее время игнорируется в `render`) |
| `Sparkline` | `Widget` | `Sparkline.new(data: List<Float>)` или `Sparkline.empty()` — цепочка `.data(List<Float>)`, `.max(Float)`, `.direction(SparkDirection)`, `.bar_set(BarSet)` |
| `BarChart` | `Widget` | `BarChart.new(groups: List<BarGroup>)` или `BarChart.empty()` — `Bar.new(value: Float)`, `BarGroup.new(bars)` / `BarGroup.labeled(label, bars)` |
| `Tree<T>` | `StatefulWidget` (`TreeState`), `Styled` | `Tree.new(items: List<TreeItem<T>>)` — `TreeItem.leaf(text: Line, data: T)` или `TreeItem.node(text: Line, children: List<TreeItem<T>>, data: T)` |
| `Menu` | `StatefulWidget` (`MenuState`), `Styled` | `Menu.new(items: List<MenuItem>)` — `MenuItem.new(label: Text)` или `MenuItem.separator()` |
| `Dialog` | `StatefulWidget` (`DialogState`) | `Dialog.new(body: Text)` — `DialogButton.new(label: Text)` или `DialogButton.styled(label: Text, style: Style, focused_style: Style)` |
| `Spinner` | `StatefulWidget` (`SpinnerState`) | `Spinner.new(frames: SpinnerFrames)` или сокращения `Spinner.dots()`, `.line()`, `.moon()`, `.earth()`, `.arrows()`, `.blocks()` |
| `Notification` | `Widget` | `Notification.info(msg: Text)`, `.warning(msg: Text)`, `.error(msg: Text)`, `.success(msg: Text)` (`Notification.new` отсутствует) |
