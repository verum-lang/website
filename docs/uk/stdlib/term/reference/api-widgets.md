---
sidebar_position: 1
title: "Довідник API — віджети"
description: Повний довідник сигнатур для кожного віджета в `core.term.widget`.
locale: "uk"
canonicalId: "stdlib/term/reference/api-widgets"
canonicalSha256: "d299080d9b75e992"
slug: "/uk/docs/stdlib/term/reference/api-widgets"
---

# Довідник API — віджети {#api-reference-widgets}

Усі віджети містяться в `core.term.widget`. Більшість із них повторно
експортується з `core.term.widget.*`, а також із `core.term.app.*`. Ця
сторінка є стислим довідником; покрокові пояснення див. у
[каталозі віджетів](../widgets/overview.md).

## Протоколи {#protocols}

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

Формуйте рядок зі стилізованих фрагментів за допомогою `Line.from(spans)`
або поєднуйте два фрагменти викликом `first.then(second)`. Для огляду
рядка використовуйте такі методи:

| Метод | Результат |
|---|---|
| `line.spans()` | Зріз лише для читання `&[TextSpan]` у порядку відображення. |
| `span.content()` | Спільне посилання на `Text` фрагмента. |
| `span.style()` | Значення `Style`, яке можна опитувати або використовувати як основу для іншого стилю. |

## `SelectableList` {#selectablelist}

```verum
SelectableList.new(items: &List<Text>) -> Self
    .block(b: Block) -> Self
    .highlight_style(s: Style) -> Self
    .highlight_symbol(sym: &Text) -> Self
    .render(area, f.buffer, &mut ListState)

// Із core/term/widget/list.vr. `selected` — це ПОЛЕ, а не метод,
// а переміщення виконують `next` / `previous`, кожен із яких приймає
// загальну кількість елементів, оскільки стан не зберігає сам список.
type ListState is { selected: Maybe<Int>, offset: Int };

ListState.new() -> ListState
ListState.with_selected(idx: Int) -> ListState
    fn next(&mut self, total: Int)
    fn previous(&mut self, total: Int)
    fn unselect(&mut self)
```

## `Table` {#table}

Ширини стовпців передаються як аргумент КОНСТРУКТОРА — будівельника
`.widths(…)` немає — а типом рядка є `TableRow`, чий `new` приймає
ТЕКСТИ комірок. `TableCell` — це тип стилізованої комірки.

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
    .mask(ch: Char) -> Self           // для паролів

TextInputState.new() -> TextInputState
    .with_value(t: Text) -> Self
    .history_cap(n: Int) -> Self

    // виділення
    fn has_selection(&self) -> Bool
    fn selection_range(&self) -> (Int, Int)
    fn selected_text(&self) -> Text
    fn select_all(&mut self)
    fn clear_selection(&mut self)

    // історія
    fn undo(&mut self) -> Bool
    fn redo(&mut self) -> Bool

    // зміна тексту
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

    // навігація (extend: чи розширювати виділення)
    fn move_left(&mut self, extend: Bool)
    fn move_right(&mut self, extend: Bool)
    fn move_word_left(&mut self, extend: Bool)
    fn move_word_right(&mut self, extend: Bool)
    fn move_home(&mut self, extend: Bool)
    fn move_end(&mut self, extend: Bool)

    // буфер обміну
    fn copy(&self) -> Text
    fn cut(&mut self) -> Text
    fn paste(&mut self, t: &Text)

    // стандартний диспетчер із комбінаціями Emacs
    fn handle_key(&mut self, ke: KeyEvent) -> Bool
```

Типові комбінації клавіш (через `handle_key`):

| Клавіша | Дія |
|---|---|
| Ctrl+A / Home | Початок рядка |
| Ctrl+E / End | Кінець рядка |
| Ctrl+B / ← | На графему ліворуч |
| Ctrl+F / → | На графему праворуч |
| Alt+B / Ctrl+← | На слово ліворуч |
| Alt+F / Ctrl+→ | На слово праворуч |
| Ctrl+K | Видалити до кінця рядка |
| Ctrl+U | Видалити до початку рядка |
| Ctrl+W / Ctrl+Backspace | Видалити слово ліворуч |
| Alt+D / Ctrl+Delete | Видалити слово праворуч |
| Ctrl+H / Backspace | Видалити символ ліворуч |
| Ctrl+D / Delete | Видалити символ праворуч |
| Ctrl+Z | Скасувати |
| Ctrl+Y | Повторити |
| Shift+стрілка | Розширити виділення |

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

## Інші віджети {#other-widgets}

Наведені нижче віджети задокументовано безпосередньо в [каталозі
віджетів](../widgets/overview.md). Вони реалізують `Widget` або
`StatefulWidget`; їхні конструктори залежать від конкретного віджета:

```verum
TermGauge.new()                       // далі .ratio(f) або .percent(n)
Tabs.new(titles: List<Text>)
Scrollbar.vertical() / .horizontal()  // орієнтація задається конструктором;
                                      // Scrollbar.new немає
Canvas.new()                          // .x_bounds(min, max) приймає ДВА
                                      // Float; .paint приймає Shape
Sparkline.new(data: List<Float>) / .empty()
BarChart.new(groups: List<BarGroup>) / .empty()
Tree.new(items: List<TreeItem<T>>)
Menu.new(items: List<MenuItem>)
Dialog.new(body: Text)                // тіло передається в конструктор
DialogButton.new(label) / .styled(label, style, focused_style)
Spinner.new(frames: SpinnerFrames)    // або скорочені варіанти
Spinner.dots() / .line() / .moon() / .earth() / .arrows() / .blocks()
Notification.info(msg) / .warning(msg) / .error(msg) / .success(msg)
                                      // створюється за РІВНЕМ;
                                      // Notification.new немає
```
