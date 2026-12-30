---
locale: "uk"
sidebar_position: 1
title: "Довідник API — віджети"
description: "Повний довідник сигнатур для кожного віджета в core.term.widget."
canonicalId: "stdlib/term/reference/api-widgets"
canonicalSha256: "8cef2bd2f2e751ec"
slug: "/uk/docs/stdlib/term/reference/api-widgets"
status: partial
status_detail: "18 із 19 вбудованих віджетів проходять в інтерпретаторі в core-tests/term/widget/{barchart, block, dialog, dropdown, gauge, input, list, menu, notification, paragraph, scrollbar, sparkline, spinner, split, table, tabs, textarea, tree}; widget/canvas залишається неперевіреним, а паритет нативного AOT відстежується окремо."
---

# Довідник API — віджети {#api-reference-widgets}

Усі 19 структур віджетів та їхні типи станів розташовані в `core.term.widget` і
реекспортуються як із `core.term.widget.*`, так і з кореневого модуля
`core.term.*`. Чотири типи мають коротші псевдоніми в цих реекспортах,
зберігаючи повні назви у своїх кінцевих підмодулях: `TextSpan` (`Span`),
`TableRow` (`Row`), `TermGauge` (`Gauge`) та `TermSplit` (`Split`).
Супутні типи конфігурації, згадані нижче (`BorderChars`,
`ScrollbarOrientation`, `CanvasMode`, `Marker`, `Shape`, `SparkDirection`,
`BarSet`, `Pos`), експортуються з `core.term.widget`, а не з `core.term`.
Модуль `core.term.app` експортує каркас застосунку
(`Model`, `Command`, `Subscription`, запити введення, засоби доступності), а не
віджети. Ця сторінка є стислим довідником; докладніші пояснення наведено в
[каталозі віджетів](../widgets/overview.md).

## Швидкий старт {#quick-start}

Обчисліть внутрішній прямокутник `Block` і відрендерьте `Paragraph` у рамці в позаекранний буфер `Buffer`:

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

`Block` реалізує `Widget` і `Styled`. Методи-будівельники споживають `self` за
значенням і повертають `Block`; метод `inner` позичає `&self`.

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

| Метод | Дія |
| --- | --- |
| `Block.new() -> Block` | Створити блок із `Borders.NONE`, `BorderType.Rounded`, `Alignment.Left` та `Margin.ZERO` |
| `.title(self, title: Text) -> Block` | Задати заголовок на верхній межі |
| `.title_alignment(self, align: Alignment) -> Block` | Вирівняти заголовок (`Left`, `Center`, `Right`) |
| `.borders(self, borders: Borders) -> Block` | Вибрати сторони рамки (`NONE`, `TOP`, `RIGHT`, `BOTTOM`, `LEFT`, `ALL` або `.union(other)`) |
| `.border_type(self, bt: BorderType) -> Block` | Вибрати гліфи ліній рамки (`None`, `Plain`, `Rounded`, `Double`, `Thick` або `Custom`) |
| `.border_style(self, style: Style) -> Block` | Задати стиль, що застосовується до гліфів рамки й заголовка |
| `.style(self, style: Style) -> Block` | Задати стиль тла та заповнення вмісту (`Styled`) |
| `.padding(self, padding: Margin) -> Block` | Задати внутрішні відступи вмісту за допомогою `Margin` |
| `.inner(&self, area: Rect) -> Rect` | Обчислити внутрішню область, що залишається після рамок і відступів |

## `Paragraph` {#paragraph}

`Paragraph` реалізує `Widget` і `Styled`. `TextSpan` реекспортується як `Span`
із `core.term.widget` і `core.term`.

```verum
public type Wrap is
    | NoWrap
    | WordWrap
    | CharWrap;
```

| Метод | Дія |
| --- | --- |
| `Paragraph.new() -> Paragraph` | Створити порожній абзац (`Wrap.NoWrap`, `Alignment.Left`, прокручування `(0, 0)`) |
| `.text(self, text: List<Line>) -> Paragraph` | Задати рядки для відображення |
| `.wrap(self, wrap: Wrap) -> Paragraph` | Вибрати режим перенесення (`NoWrap`, `WordWrap`, `CharWrap`) |
| `.alignment(self, alignment: Alignment) -> Paragraph` | Задати горизонтальне вирівнювання рядків |
| `.block(self, block: Block) -> Paragraph` | Обгорнути абзац у `Block` |
| `.style(self, style: Style) -> Paragraph` | Задати базовий стиль (`Styled`) |
| `.scroll(self, scroll: (Int, Int)) -> Paragraph` | Задати `(horizontal_offset, vertical_offset)` у клітинках/рядках |

Складайте рядок зі стилізованих фрагментів через `Line.from(spans)`,
`Line.raw(text)` або `Line.styled(text, style)`, або об'єднуйте два значення
`TextSpan` за допомогою `first.then(second)`. Для інспектування фрагментів і
рядків використовуйте наведені нижче методи:

| Метод | Результат |
| --- | --- |
| `TextSpan.raw(content: Text) -> TextSpan` | Створити нестилізований фрагмент |
| `TextSpan.styled(content: Text, style: Style) -> TextSpan` | Створити стилізований фрагмент |
| `span.content(&self) -> &Text` | Спільне посилання на `Text` фрагмента |
| `span.style(&self) -> Style` | Копія `Style` фрагмента |
| `span.width(&self) -> Int` | Ширина відображення у стовпцях термінала |
| `line.spans(&self) -> &[TextSpan]` | Зріз фрагментів лише для читання у порядку відображення |
| `line.width(&self) -> Int` | Загальна ширина відображення всіх фрагментів |

## `SelectableList` {#selectablelist}

`SelectableList` реалізує `Styled` і `StatefulWidget` із
`type State = ListState`. Обидва методи `new` і `highlight_symbol` приймають
значення у власності (`List<Line>` і `Text`).

```verum
public type ListState is {
    public selected: Maybe<Int>,
    public offset: Int,
};
```

| Метод | Дія |
| --- | --- |
| `SelectableList.new(items: List<Line>) -> SelectableList` | Створити список із переданих у власність елементів `Line` (типовий маркер `">> "`) |
| `.block(self, block: Block) -> SelectableList` | Обгорнути список у `Block` |
| `.style(self, style: Style) -> SelectableList` | Задати базовий стиль (`Styled`) |
| `.highlight_style(self, style: Style) -> SelectableList` | Задати стиль для вибраного рядка |
| `.highlight_symbol(self, symbol: Text) -> SelectableList` | Задати префікс, що відображається перед вибраним рядком |
| `ListState.new() -> ListState` | Створити стан без вибору зі зміщенням `0` |
| `ListState.with_selected(idx: Int) -> ListState` | Створити стан із вибраним елементом `idx` |
| `state.next(&mut self, total: Int)` | Перемістити вибір на один елемент уперед із циклічним переходом від `total - 1` до `0` |
| `state.previous(&mut self, total: Int)` | Перемістити вибір на один елемент угору із циклічним переходом від `0` до `total - 1` |
| `state.unselect(&mut self)` | Скинути `selected` у `Maybe.None` |

## `Table` {#table}

Ширини стовпців є аргументом конструктора — методу-будівельника `.widths(...)`
немає. `TableRow` реекспортується як `Row` із `core.term.widget` і `core.term`;
`TableRow.new` приймає значення `Text` для комірок, а `TableCell` представляє
окремо стилізовану комірку. `Table` реалізує `StatefulWidget` із
`type State = TableState`.

```verum
public type HighlightSpacing is Always | WhenSelected | Never;

public type TableState is {
    selected: Maybe<Int>,
    offset: Int,
};
```

| Метод | Дія |
| --- | --- |
| `Table.new(rows: List<TableRow>, widths: List<LayoutConstraint>) -> Table` | Створити таблицю зі списком рядків і обмеженнями стовпців |
| `.header(self, row: TableRow) -> Table` | Задати необов'язковий рядок заголовка |
| `.footer(self, row: TableRow) -> Table` | Задати необов'язковий підсумковий рядок |
| `.block(self, block: Block) -> Table` | Обгорнути таблицю в `Block` |
| `.style(self, style: Style) -> Table` | Задати базовий стиль таблиці |
| `.highlight_style(self, style: Style) -> Table` | Задати стиль, що застосовується до вибраного рядка |
| `.highlight_symbol(self, sym: Text) -> Table` | Задати префікс для вибраного рядка |
| `.highlight_spacing(self, hs: HighlightSpacing) -> Table` | Керувати резервуванням стовпця підсвічування |
| `.column_spacing(self, spacing: Int) -> Table` | Задати проміжок між стовпцями у клітинках (типово `1`) |
| `TableRow.new(cells: List<Text>) -> TableRow` | Побудувати нестилізований рядок із текстових рядків |
| `TableRow.styled(cells: List<Text>, style: Style) -> TableRow` | Побудувати рядок з єдиним стилем |
| `row.height(self, h: Int) -> TableRow` | Задати висоту рядка у лініях (типово `1`) |
| `row.style(self, s: Style) -> TableRow` | Задати стиль рядка |
| `row.bottom_margin(self, m: Int) -> TableRow` | Задати відступ під рядком (типово `0`) |
| `TableCell.raw(text: Text) -> TableCell` | Створити звичайну комірку |
| `TableCell.styled(text: Text, style: Style) -> TableCell` | Створити стилізовану комірку |
| `TableCell.from_line(line: Line) -> TableCell` | Створити комірку з наявного `Line` |
| `TableState.new() -> TableState` | Створити стан таблиці без вибору |
| `TableState.with_selected(idx: Int) -> TableState` | Створити стан таблиці з вибраним рядком `idx` |
| `state.select(&mut self, index: Maybe<Int>)` | Встановити або скинути вибраний рядок |
| `state.next(&mut self, total: Int)` | Переміститися вниз з обмеженням на `total - 1` |
| `state.previous(&mut self)` | Переміститися вгору з обмеженням на `0` |
| `state.first(&mut self)` | Перейти до рядка `0` |
| `state.last(&mut self, total: Int)` | Перейти до рядка `(total - 1).max(0)` |

## `TextInput` {#textinput}

`TextInput` реалізує `Styled` і `StatefulWidget` із
`type State = TextInputState`. Обидва `TextInputState.new()` і
`TextInputState.with_value(value)` є асоційованими конструкторами.

| Метод | Дія |
| --- | --- |
| `TextInput.new() -> TextInput` | Створити однорядкове поле введення тексту |
| `.block(self, block: Block) -> TextInput` | Обгорнути поле введення в `Block` |
| `.style(self, style: Style) -> TextInput` | Задати базовий стиль (`Styled`) |
| `.placeholder(self, text: Text) -> TextInput` | Задати текст-підказку, коли значення порожнє |
| `.placeholder_style(self, style: Style) -> TextInput` | Задати стиль тексту-підказки |
| `.cursor_style(self, style: Style) -> TextInput` | Задати стиль клітинки курсора |
| `.selection_style(self, style: Style) -> TextInput` | Задати стиль підсвічування виділення |
| `.mask(self, ch: Char) -> TextInput` | Маскувати кожну графему символом `ch` (наприклад, для паролів) |
| `TextInputState.new() -> TextInputState` | Створити порожній стан редактора (типовий ліміт скасувань `64`) |
| `TextInputState.with_value(value: Text) -> TextInputState` | Створити стан, ініціалізований значенням `value`, із курсором у кінці |
| `state.history_cap(self, cap: Int) -> TextInputState` | Задати максимальну кількість збережених знімків скасування (обмежується до `>= 1`) |
| `state.has_selection(&self) -> Bool` | Повернути `true`, коли якір відрізняється від позиції курсора |
| `state.selection_range(&self) -> (Int, Int)` | Повернути впорядковані байтові зміщення `(start, end)` |
| `state.selected_text(&self) -> Text` | Повернути виділений підрядок (порожній, якщо виділення немає) |
| `state.select_all(&mut self)` / `.clear_selection(&mut self)` | Виділити весь текст або згорнути виділення до курсора |
| `state.undo(&mut self) -> Bool` / `.redo(&mut self) -> Bool` | Перейти на крок назад або вперед в історії редагування |
| `state.insert_char(&mut self, ch: Char)` / `.insert_text(&mut self, text: &Text)` | Вставити в позиції курсора (замінюючи активне виділення) |
| `state.delete_backward(&mut self)` / `.delete_forward(&mut self)` | Видалити одну графему перед або після курсора (або виділення) |
| `state.delete_word_backward(&mut self)` / `.delete_word_forward(&mut self)` | Видалити слово перед або після курсора |
| `state.kill_to_end(&mut self) -> Text` / `.kill_to_start(&mut self) -> Text` | Вирізати від курсора до кінця або початку рядка |
| `state.delete_selection(&mut self) -> Text` / `.clear(&mut self)` | Видалити виділення або очистити весь буфер |
| `state.move_left` / `move_right` / `move_word_left` / `move_word_right` / `move_home` / `move_end(&mut self, extend_selection: Bool)` | Перемістити курсор; розширити виділення, якщо `extend_selection` дорівнює `true` |
| `state.copy(&self) -> Text` / `.cut(&mut self) -> Text` / `.paste(&mut self, text: &Text)` | Допоміжні методи буфера обміну на рівні віджета |
| `state.handle_key(&mut self, ke: KeyEvent) -> Bool` | Обробити стандартні комбінації клавіш Emacs/readline; повернути `true`, якщо подію оброблено |

Типові комбінації клавіш (через `handle_key`):

| Клавіша | Дія |
|---|---|
| Ctrl+A / Home | На початок рядка |
| Ctrl+E / End | У кінець рядка |
| Ctrl+B / ← | На графему ліворуч |
| Ctrl+F / → | На графему праворуч |
| Alt+B / Ctrl+← | На слово ліворуч |
| Alt+F / Ctrl+→ | На слово праворуч |
| Ctrl+K | Вирізати до кінця |
| Ctrl+U | Вирізати до початку |
| Ctrl+W / Ctrl+Backspace | Видалити слово ліворуч |
| Alt+D / Ctrl+Delete | Видалити слово праворуч |
| Ctrl+H / Backspace | Видалити символ ліворуч |
| Ctrl+D / Delete | Видалити символ праворуч |
| Ctrl+Z | Скасувати |
| Ctrl+Y | Повторити |
| Shift+стрілка | Розширити виділення |

## `TextArea` {#textarea}

`TextArea` реалізує `Styled` і `StatefulWidget` із
`type State = TextAreaState`. `TextAreaState.new()` і
`TextAreaState.from_text(text)` є асоційованими конструкторами.

```verum
public type WrapMode is NoWrap | CharWrap | WordWrap;

public type Pos is {
    public line: Int,
    public col: Int,
};
// Методи: Pos.new(line: Int, col: Int) -> Pos, eq(&self, other: &Pos) -> Bool, lt(&self, other: &Pos) -> Bool
```

| Метод | Дія |
| --- | --- |
| `TextArea.new() -> TextArea` | Створити багаторядковий редактор (`WrapMode.NoWrap`, `tab_width: 4`) |
| `.block(self, b: Block) -> TextArea` | Обгорнути редактор у `Block` |
| `.style(self, st: Style) -> TextArea` | Задати базовий стиль (`Styled`) |
| `.cursor_style(self, s: Style) -> TextArea` | Задати стиль клітинки курсора |
| `.selection_style(self, s: Style) -> TextArea` | Задати стиль підсвічування виділення |
| `.line_numbers(self, on: Bool) -> TextArea` | Увімкнути або вимкнути поле нумерації рядків |
| `.line_number_style(self, s: Style) -> TextArea` | Задати стиль поля нумерації рядків |
| `.wrap(self, w: WrapMode) -> TextArea` | Задати режим перенесення під час відображення |
| `.tab_width(self, n: Int) -> TextArea` | Задати кількість пробілів на табуляцію (обмежується до `>= 1`) |
| `TextAreaState.new() -> TextAreaState` | Створити порожній однорядковий стан |
| `TextAreaState.from_text(text: &Text) -> TextAreaState` | Розбити `text` за `'\n'` і встановити курсор у кінці |
| `state.to_text(&self) -> Text` | Об'єднати рядки через `"\n"` |
| `state.has_selection(&self) -> Bool` / `.selection_range(&self) -> (Pos, Pos)` | Перевірити наявність виділення й отримати впорядковані позиції `(start, end)` |
| `state.select_all(&mut self)` / `.clear_selection(&mut self)` | Виділити весь документ або згорнути виділення |
| `state.undo(&mut self) -> Bool` / `.redo(&mut self) -> Bool` | Перейти в історії редагування (обмежена `64` знімками) |
| `state.insert_char(&mut self, ch: Char)` / `.insert_text(&mut self, text: &Text)` / `.insert_newline(&mut self)` | Вставити текст або розбити рядок у позиції курсора |
| `state.delete_backward(&mut self)` / `.delete_forward(&mut self)` | Видалити графему, об'єднати рядки або прибрати виділення |
| `state.move_left` / `move_right` / `move_up` / `move_down` / `move_line_start` / `move_line_end` / `move_document_start` / `move_document_end(&mut self, ext: Bool)` | Перемістити курсор із необов'язковим розширенням виділення |
| `state.copy(&self) -> Text` / `.cut(&mut self) -> Text` / `.paste(&mut self, text: &Text)` | Допоміжні методи буфера обміну для одного або кількох рядків |
| `state.handle_key(&mut self, ke: KeyEvent) -> Bool` | Обробити навігацію, редагування, Enter, Tab, Ctrl+A/E/Z/Y і Ctrl+Home/End |

## `Dropdown<T>` {#dropdown}

`Dropdown<T>` реалізує `Styled` і `StatefulWidget` із
`type State = DropdownState`. `DropdownState.new()` і
`DropdownState.with_selected(idx)` є асоційованими конструкторами.

| Метод | Дія |
| --- | --- |
| `Dropdown.new(items: List<T>, label_fn: fn(&T) -> Text) -> Dropdown<T>` | Створити віджет вибору зі списком елементів і функцією форматування підписів |
| `.placeholder(self, t: Text) -> Dropdown<T>` | Задати текст, що показується, коли жоден елемент не вибрано (типово `"(select)"`) |
| `.closed_block(self, b: Block) -> Dropdown<T>` | Задати необов'язковий `Block` навколо згорнутого заголовка |
| `.open_block(self, b: Block) -> Dropdown<T>` | Задати `Block` навколо розгорнутого спливного списку |
| `.style(self, st: Style) -> Dropdown<T>` | Задати базовий стиль (`Styled`) |
| `.highlight_style(self, s: Style) -> Dropdown<T>` | Задати стиль підсвіченого елемента спливного списку |
| `.chevron_style(self, s: Style) -> Dropdown<T>` | Задати стиль шеврона відкритого/закритого стану |
| `.placeholder_style(self, s: Style) -> Dropdown<T>` | Задати стиль тексту-підказки |
| `.search_style(self, s: Style) -> Dropdown<T>` | Задати стиль рядка інкрементального пошуку |
| `.max_visible(self, n: Int) -> Dropdown<T>` | Задати кількість видимих рядків спливного списку (типово `8`, обмежується до `>= 1`) |
| `.searchable(self, on: Bool) -> Dropdown<T>` | Увімкнути або вимкнути регістронезалежну фільтрацію за підрядком |
| `DropdownState.new() -> DropdownState` | Створити закритий стан списку без вибору |
| `DropdownState.with_selected(idx: Int) -> DropdownState` | Створити закритий стан із попередньо вибраним елементом `idx` |
| `state.toggle(&mut self)` / `.close(&mut self)` / `.open_it(&mut self)` | Відкрити або закрити спливний список (закриття очищає пошуковий запит) |
| `state.selected_index(&self) -> Maybe<Int>` | Повернути індекс вибраного елемента в `items` |
| `state.handle_key<T>(&mut self, d: &Dropdown<T>, ke: KeyEvent) -> Bool` | Обробити Enter/Space/Escape/стрілки/PageUp/PageDown/Home/End та введення пошуку |

## `TermSplit` {#termsplit}

`TermSplit` реекспортується як `Split` із `core.term.widget` і `core.term`.
Замість безпосередньої реалізації `Widget` він обчислює прямокутники панелей
методом `layout` і малює роздільник методом `render_divider`. Розміри панелей
зберігаються в `SplitState` (`SplitState.ratio` або `SplitState.fixed`).

```verum
public type SplitOrientation is Horizontal | Vertical;

public type SplitSize is
    | Ratio(Float)
    | Fixed(Int);
```

| Метод | Дія |
| --- | --- |
| `TermSplit.horizontal() -> TermSplit` | Ліва й права панелі, розділені вертикальним роздільником (`min_first: 3`, `min_second: 3`) |
| `TermSplit.vertical() -> TermSplit` | Верхня й нижня панелі, розділені горизонтальним роздільником |
| `.divider_style(self, s: Style) -> TermSplit` | Задати стиль роздільника у стані спокою |
| `.dragging_style(self, s: Style) -> TermSplit` | Задати стиль роздільника під час перетягування |
| `.show_divider(self, on: Bool) -> TermSplit` | Показати або приховати роздільник |
| `.divider_width(self, w: Int) -> TermSplit` | Задати товщину роздільника у клітинках (типово `1`, обмежується до `>= 0`) |
| `.min_first(self, n: Int) -> TermSplit` | Задати мінімальний розмір першої панелі |
| `.min_second(self, n: Int) -> TermSplit` | Задати мінімальний розмір другої панелі |
| `.layout(&self, area: Rect, state: &SplitState) -> (Rect, Rect, Rect)` | Обчислити прямокутники `(first_pane, divider, second_pane)` |
| `.render_divider(&self, area: Rect, buf: &mut Buffer, state: &SplitState)` | Намалювати роздільник у прямокутнику роздільника |
| `SplitState.ratio(r: Float) -> SplitState` | Ініціалізувати частку першої панелі, обмежену діапазоном `[0.0, 1.0]` |
| `SplitState.fixed(n: Int) -> SplitState` | Ініціалізувати фіксовану кількість клітинок першої панелі (`>= 0`) |
| `state.resize(&mut self, delta: Int, available: Int, min_first: Int, min_second: Int)` | Змістити позицію роздільника на `delta` клітинок у межах допустимих обмежень |
| `state.set_ratio(&mut self, r: Float)` / `.set_fixed(&mut self, n: Int)` | Перемкнути режим розрахунку розміру й значення |
| `state.focus_next(&mut self)` | Перемкнути `focused_pane` між `0` і `1` |
| `state.handle_resize_key(&mut self, split: &TermSplit, area: Rect, ke: KeyEvent, step: Int) -> Bool` | Обробити зміну розміру через `Ctrl+Arrow` уздовж осі поділу |
| `state.handle_mouse(&mut self, split: &TermSplit, area: Rect, me: MouseEvent) -> Bool` | Відстежувати перетягування роздільника лівою кнопкою миші |

## Інші віджети {#other-widgets}

Решту віджетів описано з прикладами в [каталозі віджетів](../widgets/overview.md).
Кожен із них реалізує `Widget` або `StatefulWidget`; нижче наведено їхні
конструктори й основні методи налаштування:

| Віджет | Протокол | Конструктори та примітки |
| --- | --- | --- |
| `TermGauge` (реекспортується як `Gauge`) | `Widget` | `TermGauge.new()` — ланцюжок `.ratio(Float)` або `.percent(Int)`, `.label(TextSpan)` / `.label_text(Text)`, `.block(Block)`, `.gauge_style(Style)`, `.style(Style)`, `.use_unicode(Bool)` |
| `Tabs` | `Widget` | `Tabs.new(titles: List<Text>)` або `Tabs.from_lines(titles: List<Line>)` — ланцюжок `.select(Int)`, `.block(Block)`, `.divider(Text)`, `.padding(left: Int, right: Int)` |
| `Scrollbar` | `StatefulWidget` (`ScrollbarState`) | `Scrollbar.vertical()` або `Scrollbar.horizontal()` (немає `Scrollbar.new`); `ScrollbarState.new(content_length: Int, viewport_length: Int)` |
| `Canvas` | `Widget`, `Styled` | `Canvas.new()` — ланцюжок `.mode(CanvasMode)` (режим диспетчеризації, що використовується в `render`), `.x_bounds(min: Float, max: Float)`, `.y_bounds(min: Float, max: Float)`, `.paint(shape: Heap<dyn Shape>)` (примітка: `.marker(Marker)` зберігається, але наразі ігнорується в `render`) |
| `Sparkline` | `Widget` | `Sparkline.new(data: List<Float>)` або `Sparkline.empty()` — ланцюжок `.data(List<Float>)`, `.max(Float)`, `.direction(SparkDirection)`, `.bar_set(BarSet)` |
| `BarChart` | `Widget` | `BarChart.new(groups: List<BarGroup>)` або `BarChart.empty()` — `Bar.new(value: Float)`, `BarGroup.new(bars)` / `BarGroup.labeled(label, bars)` |
| `Tree<T>` | `StatefulWidget` (`TreeState`), `Styled` | `Tree.new(items: List<TreeItem<T>>)` — `TreeItem.leaf(text: Line, data: T)` або `TreeItem.node(text: Line, children: List<TreeItem<T>>, data: T)` |
| `Menu` | `StatefulWidget` (`MenuState`), `Styled` | `Menu.new(items: List<MenuItem>)` — `MenuItem.new(label: Text)` або `MenuItem.separator()` |
| `Dialog` | `StatefulWidget` (`DialogState`) | `Dialog.new(body: Text)` — `DialogButton.new(label: Text)` або `DialogButton.styled(label: Text, style: Style, focused_style: Style)` |
| `Spinner` | `StatefulWidget` (`SpinnerState`) | `Spinner.new(frames: SpinnerFrames)` або скорочення `Spinner.dots()`, `.line()`, `.moon()`, `.earth()`, `.arrows()`, `.blocks()` |
| `Notification` | `Widget` | `Notification.info(msg: Text)`, `.warning(msg: Text)`, `.error(msg: Text)`, `.success(msg: Text)` (немає `Notification.new`) |
