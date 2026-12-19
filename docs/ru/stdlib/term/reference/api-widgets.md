---
sidebar_position: 1
title: "Справочник API — виджеты"
description: "Полный справочник сигнатур для каждого виджета в `core.term.widget`."
locale: "ru"
canonicalId: "stdlib/term/reference/api-widgets"
canonicalSha256: "d299080d9b75e992"
slug: "/ru/docs/stdlib/term/reference/api-widgets"
---

# Справочник API — виджеты {#api-reference-widgets}

Все виджеты находятся в `core.term.widget`. Большинство из них реэкспортируется
из `core.term.widget.*`, а также из `core.term.app.*`. Эта страница представляет
собой плотный справочник; для пошаговых объяснений см. [каталог виджетов](../widgets/overview.md).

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

```verum
Block.new() -> Block
    .title(text: Text) -> Self
    .title_alignment(a: Alignment) -> Self
    .borders(b: Borders) -> Self
    .border_type(t: BorderType) -> Self
    .border_style(s: Style) -> Self
    .style(s: Style) -> Self
    .padding(top: Int, right: Int, bottom: Int, left: Int) -> Self
    .inner(area: Rect) -> Rect
```

## `Paragraph` {#paragraph}

```verum
Paragraph.new() -> Paragraph
    .text(lines: List<Line>) -> Self
    .wrap(w: Wrap) -> Self           // NoWrap | WordWrap | CharWrap
    .alignment(a: Alignment) -> Self
    .block(b: Block) -> Self
    .scroll(offset: (Int, Int)) -> Self   // (x, y), а не один Int
```

Соберите строку из стилизованных фрагментов с помощью `Line.from(spans)` или
соедините два фрагмента через `first.then(second)`. Для инспектирования строки
используйте следующие методы.

| Метод | Результат |
|--------|--------|
| `line.spans()` | Срез только для чтения `&[TextSpan]` в порядке отображения. |
| `span.content()` | Разделяемая ссылка на `Text` фрагмента. |
| `span.style()` | Значение `Style`, которое можно запросить или использовать как основу для другого стиля. |

## `SelectableList` {#selectablelist}

```verum
SelectableList.new(items: &List<Text>) -> Self
    .block(b: Block) -> Self
    .highlight_style(s: Style) -> Self
    .highlight_symbol(sym: &Text) -> Self
    .render(area, f.buffer, &mut ListState)

// Из core/term/widget/list.vr. `selected` — это ПОЛЕ, а не метод,
// а функции перемещения — `next` / `previous`, каждая принимает общее число
// элементов, так как состояние не хранит сам список.
type ListState is { selected: Maybe<Int>, offset: Int };

ListState.new() -> ListState
ListState.with_selected(idx: Int) -> ListState
    fn next(&mut self, total: Int)
    fn previous(&mut self, total: Int)
    fn unselect(&mut self)
```

## `Table` {#table}

Ширины столбцов передаются как аргумент КОНСТРУКТОРА — строителя
`.widths(…)` нет, — а типом строки является `TableRow`, чей `new` принимает
ТЕКСТЫ ячеек. `TableCell` — тип для стилизованной ячейки.

```verum
Table.new(rows: List<TableRow>, widths: List<LayoutConstraint>) -> Self
    .header(row: TableRow) -> Self
    .footer(row: TableRow) -> Self
    .block(b: Block) -> Self
    .style(s: Style) -> Self
    .highlight_style(s: Style) -> Self
    .highlight_symbol(sym: Text) -> Self
    .highlight_spacing(sp: HighlightSpacing) -> Self
    .column_spacing(n: Int) -> Self

TableRow.new(cells: List<Text>) -> TableRow
    .styled(cells: List<Text>, style: Style) -> TableRow   // конструктор
    .height(h: Int) -> Self
    .style(s: Style) -> Self
    .bottom_margin(m: Int) -> Self

TableCell.raw(text: Text) / .styled(text: Text, style: Style)
         / .from_line(line: Line)
```

## `TextInput` {#textinput}

```verum
TextInput.new() -> TextInput
    .block(b: Block) -> Self
    .placeholder(t: Text) -> Self
    .placeholder_style(s: Style) -> Self
    .cursor_style(s: Style) -> Self
    .selection_style(s: Style) -> Self
    .mask(ch: Char) -> Self           // для паролей

TextInputState.new() -> TextInputState
    .with_value(t: Text) -> Self
    .history_cap(n: Int) -> Self

    // выделение
    fn has_selection(&self) -> Bool
    fn selection_range(&self) -> (Int, Int)
    fn selected_text(&self) -> Text
    fn select_all(&mut self)
    fn clear_selection(&mut self)

    // история
    fn undo(&mut self) -> Bool
    fn redo(&mut self) -> Bool

    // изменение текста
    fn insert_char(&mut self, ch: Char)
    fn insert_text(&mut self, t: &Text)
    fn delete_backward(&mut self)
    fn delete_forward(&mut self)
    fn delete_word_backward(&mut self)
    fn delete_word_forward(&mut self)
    fn kill_to_end(&mut self) -> Text
    fn kill_to_start(&mut self) -> Text
    fn delete_selection(&mut self) -> Text
    fn clear(&mut self)

    // перемещение (extend_selection: bool)
    fn move_left(&mut self, extend: Bool)
    fn move_right(&mut self, extend: Bool)
    fn move_word_left(&mut self, extend: Bool)
    fn move_word_right(&mut self, extend: Bool)
    fn move_home(&mut self, extend: Bool)
    fn move_end(&mut self, extend: Bool)

    // буфер обмена
    fn copy(&self) -> Text
    fn cut(&mut self) -> Text
    fn paste(&mut self, t: &Text)

    // диспетчер по умолчанию с привязками клавиш Emacs
    fn handle_key(&mut self, ke: KeyEvent) -> Bool
```

Привязки клавиш по умолчанию (через `handle_key`):

| Клавиша | Действие |
|---|---|
| Ctrl+A / Home | Начало строки |
| Ctrl+E / End | Конец строки |
| Ctrl+B / ← | Графема влево |
| Ctrl+F / → | Графема вправо |
| Alt+B / Ctrl+← | Слово влево |
| Alt+F / Ctrl+→ | Слово вправо |
| Ctrl+K | Удалить до конца строки |
| Ctrl+U | Удалить до начала строки |
| Ctrl+W / Ctrl+Backspace | Удалить слово назад |
| Alt+D / Ctrl+Delete | Удалить слово вперёд |
| Ctrl+H / Backspace | Удалить символ назад |
| Ctrl+D / Delete | Удалить символ вперёд |
| Ctrl+Z | Отменить (Undo) |
| Ctrl+Y | Повторить (Redo) |
| Shift+стрелка | Расширить выделение |

## `TextArea` {#textarea}

```verum
TextArea.new() -> TextArea
    .block(b: Block) -> Self
    .cursor_style(s: Style) -> Self
    .selection_style(s: Style) -> Self
    .line_numbers(on: Bool) -> Self
    .line_number_style(s: Style) -> Self
    .wrap(w: WrapMode) -> Self        // NoWrap | CharWrap | WordWrap
    .tab_width(n: Int) -> Self

TextAreaState.new() -> TextAreaState
    .from_text(t: &Text) -> Self
    fn to_text(&self) -> Text
    fn has_selection(&self) -> Bool
    fn selection_range(&self) -> (Pos, Pos)
    fn undo(&mut self) -> Bool
    fn redo(&mut self) -> Bool
    fn insert_char(&mut self, ch: Char)
    fn insert_text(&mut self, t: &Text)
    fn insert_newline(&mut self)
    fn delete_backward(&mut self)
    fn delete_forward(&mut self)
    fn move_left / right / up / down / line_start / line_end / document_start / document_end
    fn copy(&self) -> Text
    fn cut(&mut self) -> Text
    fn paste(&mut self, t: &Text)
    fn handle_key(&mut self, ke: KeyEvent) -> Bool
```

## `Dropdown<T>` {#dropdown}

```verum
Dropdown.new(items: List<T>, label_fn: fn(&T) -> Text) -> Dropdown<T>
    .placeholder(t: Text) -> Self
    .closed_block(b: Block) -> Self
    .open_block(b: Block) -> Self
    .highlight_style(s: Style) -> Self
    .chevron_style(s: Style) -> Self
    .placeholder_style(s: Style) -> Self
    .search_style(s: Style) -> Self
    .max_visible(n: Int) -> Self
    .searchable(on: Bool) -> Self

DropdownState.new() -> DropdownState
    .with_selected(idx: Int) -> Self
    fn toggle(&mut self)
    fn close(&mut self)
    fn open_it(&mut self)
    fn selected_index(&self) -> Maybe<Int>
    fn handle_key<T>(&mut self, d: &Dropdown<T>, ke: KeyEvent) -> Bool
```

## `TermSplit` {#termsplit}

```verum
TermSplit.horizontal() -> TermSplit
TermSplit.vertical()   -> TermSplit
    .divider_style(s: Style) -> Self
    .dragging_style(s: Style) -> Self
    .show_divider(on: Bool) -> Self
    .divider_width(n: Int) -> Self
    .min_first(n: Int) -> Self
    .min_second(n: Int) -> Self

    fn layout(&self, area: Rect, state: &SplitState) -> (Rect, Rect, Rect)
    fn render_divider(&self, area: Rect, buf: &mut Buffer, state: &SplitState)

SplitState.ratio(r: Float) -> SplitState
SplitState.fixed(n: Int)   -> SplitState
    fn resize(&mut self, delta, available, min_first, min_second)
    fn set_ratio(&mut self, r: Float)
    fn set_fixed(&mut self, n: Int)
    fn focus_next(&mut self)
    fn handle_resize_key(&mut self, split: &TermSplit, area: Rect, ke: KeyEvent, step: Int) -> Bool
    fn handle_mouse(&mut self, split: &TermSplit, area: Rect, me: MouseEvent) -> Bool
```

## Прочие виджеты {#other-widgets}

Перечисленные ниже виджеты подробно документированы в [каталоге
виджетов](../widgets/overview.md). Они реализуют `Widget` или
`StatefulWidget`; их конструкторы зависят от конкретного виджета:

```verum
TermGauge.new()                       // затем .ratio(f) или .percent(n)
Tabs.new(titles: List<Text>)
Scrollbar.vertical() / .horizontal()  // ориентация задаётся конструктором;
                                      // Scrollbar.new не существует
Canvas.new()                          // .x_bounds(min, max) принимает ДВА
                                      // Float; .paint принимает Shape
Sparkline.new(data: List<Float>) / .empty()
BarChart.new(groups: List<BarGroup>) / .empty()
Tree.new(items: List<TreeItem<T>>)
Menu.new(items: List<MenuItem>)
Dialog.new(body: Text)                // текст диалога — аргумент конструктора
DialogButton.new(label) / .styled(label, style, focused_style)
Spinner.new(frames: SpinnerFrames)    // или сокращённые варианты
Spinner.dots() / .line() / .moon() / .earth() / .arrows() / .blocks()
Notification.info(msg) / .warning(msg) / .error(msg) / .success(msg)
                                      // создаётся по УРОВНЮ;
                                      // Notification.new не существует
```
