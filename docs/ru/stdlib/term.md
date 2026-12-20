---
sidebar_position: 4
title: term
description: "7-уровневый TUI-фреймворк — низкоуровневый ввод-вывод, события, стили, рендеринг, компоновка, виджеты, приложение."
status: partial
locale: "ru"
canonicalId: "stdlib/term"
canonicalSha256: "83f294eaf5b02fe2"
slug: "/ru/docs/stdlib/term"
---

# `core.term` — Терминальный / TUI-фреймворк {#core-term-terminal-tui-framework}

Семиуровневый TUI-фреймворк. Каждый уровень самодостаточен; верхние уровни
необязательны, поэтому при необходимости можно опуститься до сырого режима
(raw mode).

```
Уровень 6  Фреймворк приложений   Model, run, Command, Subscription, запросы ввода, зоны OSC 133
Уровень 5  Библиотека виджетов    Block, Paragraph, List, Table, Chart, Tree, Menu, Dialog, Spinner
Уровень 4  Движок компоновки      Rect, LayoutConstraint, TermLayout, Flex, FlexLayout, GridLayout
Уровень 3  Движок рендеринга      Cell, Buffer, Frame, DiffRender, Viewport, Terminal
Уровень 2  Стили и цвет           Color, Rgb, Hsl, Style, Theme, Modifier, ColorProfile
Уровень 1  Система событий        Event, KeyEvent, MouseEvent, InputParser, EventStream
Уровень 0  Низкоуровневый I/O     RawTerminal, TerminalMode, TerminalSize, EscapeWriter
```

---

## Уровень 0 — низкоуровневый терминал {#layer-0-raw-terminal}

Используйте методы `RawTerminal` для смены режимов терминала. Поля
`TerminalMode` ограничены модулями бэкенда внутри `core.term.raw`.
`TerminalSize` открывает сетку ячеек и необязательные размеры в пикселях как
публичные поля.

`Terminal.backend_mut()` заимствует активный бэкенд эксклюзивно. На Linux и
macOS он возвращает ссылку `PosixTerminal`. На Windows он возвращает ссылку
`WindowsTerminal`. Оба типа доступны из `core.term.raw` и `core.term` на своих
целевых платформах.

Конструктор для Windows считывает режимы консоли для стандартного ввода и
вывода. Он может завершиться с ошибкой `StreamError`, если любой из
дескрипторов перенаправлен. Вывод буферизуется. Если сброс буфера (flush)
завершается ошибкой после частичной записи, повторный сброс возобновляется с
первого неподтверждённого байта.

На macOS `core.term.raw.get_terminal_size(fd)` считывает размер окна данного
дескриптора. Нулевой размер в пикселях возвращается как `Maybe.None`.
Дескриптор, который не может сообщить размер окна, возвращает `StreamError`.

`core.term.raw.screen.query_cursor_position(fd)` отправляет запрос DSR в `fd`
и возвращает координаты `(row, column)` с индексацией от нуля. Перед вызовом
переведите терминал в сырой режим. Некорректно сформированный полный ответ
возвращает `InvalidData`. Неполный ответ завершается по таймауту через 100 мс.

`core.term.raw.query_background_color(fd)` отправляет OSC 11 в стандартный
вывод и читает ответ из `fd` с тем же ограничением по времени. Он принимает
терминатор BEL или ST и возвращает `Maybe<QueryRgb>`. Публичные поля `r`, `g`
и `b` содержат 8-битные компоненты. Отсутствующий или некорректный ответ
возвращает `Maybe.None`.

```verum
public type TerminalSize is {
    public columns: Int,
    public rows: Int,
    public pixel_width: Maybe<Int>,
    public pixel_height: Maybe<Int>,
};

// Каждая форма — пара BLINKING/STEADY: нет отдельных `Block`,
// `Line` или `Underline`, а третья пара называется `Bar`, а не `Line`.
type CursorShape is
    | BlinkingBlock     | SteadyBlock
    | BlinkingUnderline | SteadyUnderline
    | BlinkingBar       | SteadyBar;

type RawTerminal is { ... };
type EscapeWriter is { ... };

type ClearMode is
    | All            // весь экран                (CSI 2 J)
    | Purge          // экран + прокрутка         (CSI 3 J)
    | AfterCursor    // курсор → конец экрана     (CSI 0 J)
    | BeforeCursor   // начало → курсор           (CSI 1 J)
    | CurrentLine    // текущая строка            (CSI 2 K)
    | UntilNewLine;  // курсор → конец строки     (CSI 0 K)

type TermCapabilities is { ... };

// `RawTerminal` — это ПРОТОКОЛ (`core/term/raw/mod.vr:112`, расширяет
// Read + Write), а не конструируемый тип. Его реализуют `termios.vr` и
// `wincon.vr`; экземпляр получают от платформенного слоя.
t.enable_raw_mode() -> IoResult<()>          t.disable_raw_mode() -> IoResult<()>
t.enter_alternate_screen() -> IoResult<()>   t.leave_alternate_screen() -> IoResult<()>
t.size() -> IoResult<TerminalSize>           t.is_tty() -> Bool

// ОДИН сеттер на режим, принимающий Bool — пары enable_/disable_ нет.
t.set_mouse_capture(enable: Bool)   -> IoResult<()>
t.set_focus_events(enable: Bool)    -> IoResult<()>
t.set_bracketed_paste(enable: Bool) -> IoResult<()>
t.set_cursor_visible(visible: Bool) -> IoResult<()>
t.set_cursor_shape(shape: CursorShape) -> IoResult<()>

// EscapeWriter расширяет Write и обрабатывает перемещение курсора и управляющие последовательности.
ew.write_sequence(sequence: Text)              -> IoResult<()>
ew.write_csi(params: List<Int>, final_byte: Byte) -> IoResult<()>
ew.write_osc(code: Int, data: Text)            -> IoResult<()>
ew.write_dcs(data: Text)                       -> IoResult<()>
ew.move_to(col: Int, row: Int)                 -> IoResult<()>
ew.clear(mode: ClearMode)                      -> IoResult<()>
ew.begin_sync()                                 ew.end_sync()
```

Модуль записи принимает владение полной последовательностью, списком параметров
CSI или полезной нагрузкой OSC и DCS. Бэкенд может буферизовать эти значения
после вызова. Для композиции стилей на Уровне 3 используйте `Style` и буфер
рендеринга `Buffer`.

Используйте Уровень 0, когда нужен прямой контроль или целевая среда не
поддерживается более высокими уровнями.

---

## Уровень 1 — события {#layer-1-events}

```verum
type Event is
    | Key(KeyEvent)
    | Mouse(MouseEvent)
    | Resize(ResizeEvent)
    | Paste(Text)
    | FocusGained | FocusLost;

// Три поля, не четыре — поля `state` нет.
type KeyEvent is {
    code: KeyCode,
    modifiers: Modifiers,
    kind: KeyEventKind,
};

// Вариант функциональной клавиши — `Fn`, не `F`; клавиша Escape —
// `Escape`, не `Esc`; варианта `Media(MediaKey)` нет. `Space` и
// `KeypadBegin` существуют и ранее были пропущены.
type KeyCode is
    | Char(Char)
    | Fn(Int)                            // F1–F35
    | Backspace | Enter | Tab | BackTab
    | Escape | Space | Delete | Insert
    | Left | Right | Up | Down
    | Home | End | PageUp | PageDown
    | CapsLock | NumLock | ScrollLock
    | PrintScreen | Pause | Menu
    | KeypadBegin                        // цифровая клавиша 5 при выключенном NumLock
    | Null;                              // Ctrl+Space или байт NUL

type KeyEventKind is Press | Release | Repeat;

// `Modifiers` — ЗАПИСЬ битов с константами В ВЕРХНЕМ РЕГИСТРЕ — в языке
// нет конструкции `bitflags`.
type Modifiers is { bits: UInt8 };
// Modifiers.SHIFT / .CTRL / .ALT / .SUPER / .HYPER / .META
// m.contains(flag) -> Bool     m.is_empty() -> Bool
type MouseEvent is { kind: MouseEventKind, column: Int, row: Int, modifiers: Modifiers };
type MouseEventKind is
    | Down(MouseButton) | Up(MouseButton) | Drag(MouseButton)
    | Moved | ScrollDown | ScrollUp | ScrollLeft | ScrollRight;
type MouseButton is Left | Right | Middle;
type ResizeEvent is { columns: Int, rows: Int };   // `columns`, не `cols`

type InputParser is { ... };                      // конечный автомат ANSI
InputParser.new() -> InputParser
parser.feed(bytes: &[Byte]) -> List<Event>

type EventStream is { ... };
EventStream.new(...)   EventStream.stdin()
stream.read()          // блокирующее чтение
stream.try_read()      // неблокирующее чтение
stream.poll(...)       stream.drain_pending()      stream.reset()

// `next()` есть только у АСИНХРОННОГО потока, а `poll_with_timeout` нет ни у одного.
type AsyncEventStream is { ... };
AsyncEventStream.new(...)   AsyncEventStream.stdin()   astream.next()
```

---

## Уровень 2 — стили и цвет {#layer-2-style-colour}

```verum
// 16 цветов ANSI называются base/Dark, а не base/Light — `DarkRed`
// является тёмной половиной `Red`, а семейства `Light*` нет вообще.
type Color is
    | Reset
    | Black   | DarkGrey
    | Red     | DarkRed
    | Green   | DarkGreen
    | Yellow  | DarkYellow
    | Blue    | DarkBlue
    | Magenta | DarkMagenta
    | Cyan    | DarkCyan
    | White   | Grey
    | Ansi256(Int)                  // не `Indexed`, и Int вместо UInt8
    | TrueColor(Rgb)                // не `Rgb(Rgb)`
    | FromHsl(Hsl);                 // не `Hsl(Hsl)`

type Rgb is { public r: UInt8, public g: UInt8, public b: UInt8 };
type Hsl is { public h: Float, public s: Float, public l: Float };
type Lab is { public l: Float, public a: Float, public b: Float };

// Разбор определён на Rgb и возвращает Maybe, а не Result —
// `Color.from_hex` и `ColorError` не существуют.
Rgb.from_hex(hex: &Text) -> Maybe<Rgb>          // "#RRGGBB" или "RRGGBB"
hex(h: Text) -> Color                            // core.term.style.color_utils
Rgb.to_hsl() -> Hsl              Hsl.to_rgb() -> Rgb
Rgb.to_lab() -> Lab              adapt_color(color: Color, profile: ColorProfile) -> Color

type ColorProfile is NoColor | Base16 | Ansi256 | TrueColor;
// Профиль ПЕРЕДАЁТСЯ в `adapt_color`; ничто в core.term не определяет
// его за вас — `detect_color_profile` не существует.
darken(color: Rgb, amount: Float) -> Rgb    lighten(color: Rgb, amount: Float) -> Rgb
lerp_color(a: Rgb, b: Rgb, t: Float) -> Rgb gradient(start: Rgb, end: Rgb, steps: Int) -> List<Rgb>

type Modifier is bitflags {
    Bold, Dim, Italic, Underline, SlowBlink, RapidBlink,
    Reversed, Hidden, CrossedOut,
};

// ДВА поля модификаторов, не одно. `Style` можно дополнять патчами: `add_modifier`
// задаёт то, что патч ВКЛЮЧАЕТ, а `sub_modifier` — то, что ВЫКЛЮЧАЕТ, благодаря
// чему `.not_italic()` представимо явно, а не остаётся пробелом в API.
type Style is {
    fg: Maybe<Color>,
    bg: Maybe<Color>,
    underline_color: Maybe<Color>,
    add_modifier: Modifier,
    sub_modifier: Modifier,
};

Style.new()
    .fg(Color.Red)
    .bg(Color.TrueColor(Rgb.new(10, 10, 30)))
    .bold()
    .underlined()
    .not_italic()

type Theme is { ... };
Theme.dark() -> Theme                Theme.light() -> Theme
Theme.auto_detect(bg_color: Maybe<Rgb>) -> Theme
theme.role(&"primary")               theme.role(&"text_dim")
```

---

## Уровень 3 — рендеринг {#layer-3-rendering}

`Buffer` хранит столбцы терминала. Графема может занимать два столбца. Первая
ячейка хранит её текст и стиль, а вторая фиксирует продолжение (continuation).
Слияние (`merge`) копирует оба столбца вместе, если они помещаются в
назначение и запрошенный прямоугольник.

```verum
mount core.term.render.buffer.Buffer;
mount core.term.layout.rect.Rect;
mount core.term.style.style.Style;
mount core.term.style.color.Color;

fn render_line() -> Text {
    let red = Style.new().underline_color(Color.Red);
    let mut src = Buffer.new(2, 1);
    src.get_mut(0, 0).set_char(&"界", red);
    src.get_mut(1, 0).set_continuation(red);
    let mut dst = Buffer.new(3, 1);
    dst.merge(&src, Rect.new(1, 0, 2, 1));
    assert(dst.get(2, 0).is_continuation());
    dst.to_lines()[0].clone()
}
```

`render_line()` возвращает `" 界"`. Для строки графем `Buffer.set_string`
автоматически записывает ячейки продолжения и возвращает следующий столбец.
Используйте `in_bounds(x, y)` перед чтением координат, полученных извне.
`get` заимствует ячейку, а `get_mut` заимствует её эксклюзивно. У ячейки
`grapheme()` заимствует текст, `style()` читает стиль, а `set_style` сохраняет
её роль столбца. Равенство ячеек включает цвет подчёркивания.

`Frame` предоставляет виджетам область для рисования и записывает запрошенную
позицию курсора. `Viewport` может покрывать весь терминал, резервировать
несколько встроенных строк (inline) или занимать фиксированный прямоугольник.
`Terminal.new()` открывает терминал процесса. Его метод `draw` отрисовывает
кадр и сбрасывает разницу между буферами. Бэкенд предоставляет управление
видимостью курсора, очистку и сброс буфера.

---

## Уровень 4 — компоновка {#layer-4-layout}

Создавайте прямоугольник с помощью `Rect.new(x, y, width, height)`. Начало
координат имеет знак. Читайте неотрицательные размеры с помощью `width()` и
`height()`.

```text
rect.area() -> Int              rect.contains(x, y) -> Bool
rect.left() / .right() / .top() / .bottom() -> Int
rect.is_empty() -> Bool         rect.centered(width, height) -> Rect
rect.intersection(&other) -> Rect               rect.union(&other) -> Rect
rect.inner(margin: Margin) -> Rect
// `split_horizontal` разрезает в ОДНОЙ позиции и возвращает ПАРУ — это не
// решатель ограничений. Разбиение по ограничениям выполняет `TermLayout`.
rect.split_horizontal(at: Int) -> (Rect, Rect)
rect.split_vertical(at: Int) -> (Rect, Rect)

type Margin is { top: Int, right: Int, bottom: Int, left: Int };   // порядок CSS
Margin.uniform(n) / .horizontal(n) / .vertical(n) / .symmetric(h, v)

// Тип называется `LayoutConstraint`. (`Constraint` — другой тип в
// core.database.) Варианта `Fixed` нет — точный размер задаётся через `Length`,
// а `Fill` несёт ВЕС, вместо того чтобы использоваться без аргумента.
type LayoutConstraint is
    | Length(Int)               // точный размер в ячейках
    | Min(Int) | Max(Int)
    | Percentage(Int)           // 0..=100
    | Ratio(Int, Int)           // числитель, знаменатель
    | Fill(Int);                // доля остатка, вес > 0

type Direction is Horizontal | Vertical;

// `Flex` — ПЕРЕЧИСЛЕНИЕ (способ распределения свободного пространства), а не строитель.
type Flex is Start | Center | End | SpaceBetween | SpaceAround;

// `TermLayout` — то, что разбивает Rect. `Fill` принимает ВЕС, `margin`
// принимает запись `Margin`, а `split` принимает Rect по значению.
TermLayout.horizontal() / TermLayout.vertical() -> TermLayout
    .constraints(cs: List<LayoutConstraint>)
    .margin(m: Margin)          // { top, right, bottom, left }
    .flex(f: Flex) / .spacing(n)
    .split(area: Rect) -> List<Rect>

// Отдельный движок flexbox для модели CSS:
FlexLayout.row() / .column()
    .wrap(..) .justify(..) .align_items(..) .align_content(..) .gap(..)
    .compute(..)

type GridLayout is { ... };
type GridTrack is Fixed(Int) | Fr(Float) | MinMax(Int, Int) | Auto;

// Дорожки передаются как аргументы КОНСТРУКТОРА, а не через методы-строители,
// а результат представляет собой список строк из Rect — типа `GridAreas` нет.
GridLayout.new(columns: List<GridTrack>, rows: List<GridTrack>) -> GridLayout
    .column_gap(n) / .row_gap(n) / .gap(n)
    .compute(&area: &Rect) -> List<List<Rect>>
```

---

## Уровень 5 — виджеты {#layer-5-widgets}

### Протоколы {#protocols}

```verum
// Из core/term/widget/protocol.vr. Оба принимают собственный `Rect` и
// БУФЕР `Buffer`, а не `&mut Frame`; метод виджета с состоянием также
// называется `render` — метода `render_stateful` нет. Обратите внимание,
// что получатели различаются: `Widget` заимствует, `StatefulWidget` поглощает.
type Widget is protocol {
    fn render(&self, area: Rect, buf: &mut Buffer);
}
type StatefulWidget is protocol {
    type State;
    fn render(self, area: Rect, buf: &mut Buffer, state: &mut Self.State);
}
type Styled is protocol {
    fn style(self, style: Style) -> Self;
}
```

### Базовые виджеты {#primitive-widgets}

```verum
Block.new()
```

| | |
|---|---|
| `.title("  Title  ")` |  |
| `.title_alignment(Alignment.Center)` | Left \| Center \| Right |
| `.borders(Borders.ALL)` | `Borders` — это БИТОВОЕ МНОЖЕСТВО, а не сумма типов: константы `NONE`, `TOP`, `RIGHT`, `BOTTOM`, `LEFT`, `ALL`, объединяются через `.union(…)` |
| `.border_type(BorderType.Rounded)` | None \| Plain \| Rounded \| Double \| Thick \| Custom { chars } |
| `.border_style(Style.new().fg(Color.Cyan))` |  |
| `.padding(Margin.uniform(1))` |  |
| `.style(Style.new().bg(Color.TrueColor(Rgb.new(10, 10, 30))))` |  |
| `Paragraph.new()` | не принимает аргумента текста — текст задаётся методом-строителем |
| `.text([Line.raw("body"), Line.styled("hi", st)])` | `List<Line>` |
| `.block(Block.new().borders(Borders.ALL))` |  |
| `.alignment(Alignment.Left)` |  |
| `.wrap(Wrap.WordWrap)` | NoWrap \| WordWrap \| CharWrap |
| `.scroll((0, 0))` | смещение `(x, y)` |
| `.style(Style.new().fg(Color.White))` |  |
| `Line.from(spans)` | отдельная стилизованная строка — конструктор `from`, а `Line.raw(text)` / `Line.styled(text, style)` строят её напрямую |
| `TextSpan.raw("text")` | строковый фрагмент; стилизованная форма — `TextSpan.styled("text", Style.new().fg(Color.Red))` |

Тип текстового фрагмента — `TextSpan`. Обычный `Span` — это не он, и причём
в кодовой базе есть не один, а сразу два других `Span` — проверено:

```
grep -rnE '^ *public type (Span|TextSpan)\b' core/ --include='*.vr'
# core/term/widget/paragraph.vr   TextSpan   <- нужный вам тип
# core/meta/span.vr               Span = MetaSpan   (гигиена макросов)
# core/tracing/data.vr            Span              (спан трассировки)
```

Поэтому написанный по аналогии `Span.new(…)` привяжется к тому из двух
других типов, который окажется в ваших `mount`, без единого предупреждения.

### Интерактивные виджеты {#interactive-widgets}

Каждая строка ниже сверена с объявляющим её блоком `implement`.
Там, где в предыдущей версии страницы приводилась правдоподобная на вид форма,
рядом указана настоящая — несуществующий строитель читается точно так же,
как существующий.

```verum
// --- выбираемый список -----------------------------------------------
type ListState is { selected: Maybe<Int>, offset: Int };
SelectableList.new(items)                 // items: List<Line>
    .block(Block.new())
    .highlight_style(Style.new().reversed())
    .highlight_symbol(">> ")
    .render(area, f.buffer, &mut state)

// --- таблица --------------------------------------------------------
type TableState is { selected: Maybe<Int>, offset: Int };
// Ширины столбцов — аргумент КОНСТРУКТОРА, а не строитель `.widths(…)`,
// а типы строки и ячейки — `TableRow` / `TableCell`.
// `TableRow.new` принимает ТЕКСТЫ ячеек; `TableCell` нужен для стилизованных ячеек.
Table.new(rows, [LayoutConstraint.Length(8), LayoutConstraint.Fill(1)])
    .header(TableRow.new(["id", "name"]))
    .footer(TableRow.new(["", "2 rows"]))
    .column_spacing(1)
    .highlight_style(Style.new().bold())
    .highlight_spacing(HighlightSpacing.WhenSelected)

// --- дерево ---------------------------------------------------------
type TreeState is {
    selected: Maybe<List<Int>>,   // путь к выбранному узлу
    expanded: List<List<Int>>,    // пути раскрытых узлов
    offset: Int,
};
Tree.new(items)                           // items: List<TreeItem<T>>
    .render(area, f.buffer, &mut state)

// --- меню -----------------------------------------------------------
// Меню вертикальное; ориентация не настраивается. Горизонтальные вкладки —
// это `Tabs`.
Menu.new([
    MenuItem.new("New").shortcut("Ctrl+N"),
    MenuItem.separator(),
    MenuItem.new("Export").submenu([MenuItem.new("JSON")]),
])
    .highlight_style(Style.new().reversed())
    .shortcut_style(Style.new().dim())
    .render(area, f.buffer, &mut state)

// --- текстовое поле ввода -------------------------------------------
// Состояние хранит `value` и ПАРУ cursor/anchor — выделение задаётся
// промежутком между ними, а не полем `Maybe<(Int, Int)>`.
type TextInputState is {
    value: Text, cursor: Int, anchor: Int, scroll_offset: Int,
    undo: List<InputSnapshot>, redo: List<InputSnapshot>, history_cap: Int,
};
TextInput.new()
    .placeholder("type…")
    .mask('*')                            // поле пароля: маскировка символом
    .render(area, f.buffer, &mut state)

// --- индикатор прогресса (gauge) ------------------------------------
// `.label` принимает `TextSpan`; для обычного текста используется `.label_text`.
TermGauge.new()
    .ratio(0.72)                          // 0.0..=1.0   (или .percent(72))
    .label_text("72%")
    .gauge_style(Style.new().fg(Color.Green))

// --- вкладки --------------------------------------------------------
Tabs.new(titles)                          // titles: List<Text>
    .select(current_index)
    .divider("|")

// --- полоса прокрутки -----------------------------------------------
type ScrollbarState is {
    content_length: Int, position: Int, viewport_length: Int,
};
// Ориентация задаётся выбором КОНСТРУКТОРА; `Scrollbar.new` не существует.
Scrollbar.vertical()                      // или Scrollbar.horizontal()
    .thumb_style(Style.new().fg(Color.DarkGrey))
    .no_arrows()
    .render(area, f.buffer, &mut state)

// --- холст (canvas) -------------------------------------------------
// Рисует диагональ между противоположными углами. Видны обе конечные точки.
let node = Heap.new(LineShape.new(-2.0, 10.0, 2.0, 20.0, Color.Green));
Canvas.new().mode(CanvasMode.Block).x_bounds(-2.0, 2.0).y_bounds(10.0, 20.0)
    .paint(node as Heap<dyn Shape>)

// --- спарклайн / столбчатая диаграмма -------------------------------
Sparkline.new(values)                     // values: List<Float>
    .max(100.0)
    .style(Style.new().fg(Color.Green))

// Столбчатая диаграмма принимает ГРУППЫ столбцов; параметры отдельного столбца — на `Bar`.
BarChart.new([BarGroup.new([Bar.new(3.0).label("mon")])])
    .bar_width(3)
    .bar_gap(1)

// --- диалоговое окно ------------------------------------------------
// Основной текст — аргумент конструктора. Метода `.primary()` у кнопки нет:
// какая кнопка подсвечена, решает `DialogState`, а для каждой кнопки есть
// два параметра: `.style` и `.focused_style`.
Dialog.new("Delete this file?")
    .title("Confirm")
    .buttons([DialogButton.new("Cancel"), DialogButton.new("Delete")])
    .width_percent(40)
    .render(area, f.buffer, &mut state)    // state: DialogState

// --- спиннер / уведомление ------------------------------------------
// Набор кадров — аргумент конструктора, а именованные наборы —
// ФУНКЦИИ: `SpinnerFrames.dots()` или сокращение `Spinner.dots()`.
Spinner.dots()                            // = Spinner.new(SpinnerFrames.dots())
    .label_text("working…")
    .style(Style.new().fg(Color.Yellow))

// Уведомление создаётся от своего УРОВНЯ: info / warning / error /
// success. `Notification.new` не существует.
Notification.warning("disk nearly full")
    .title("storage")
    .width(40)
    .render(area, f.buffer)
```

---

## Уровень 6 — фреймворк приложений {#layer-6-application-framework}

Цикл в стиле архитектуры Elm. Реализуйте `Model` и запустите `run`.

```verum
// Скопировано из core/term/app/app.vr. Ассоциированный тип — `Msg`, а не
// `Message`; `subscriptions` возвращает ОДНУ `Subscription`, а не список; а
// терминальный ввод поступает через `handle_event`, а не через подписку.
// У `init`, `handle_event`, `subscriptions` и `on_quit` есть реализации по
// умолчанию — обязательно нужно написать только `update` и `view`.
type Model is protocol {
    type Msg;
    fn init(&self) -> Command<Self.Msg>;                   // по умолчанию
    fn update(&mut self, msg: Self.Msg) -> Command<Self.Msg>;
    fn view(&self, frame: &mut Frame);
    fn handle_event(&self, event: Event) -> Maybe<Self.Msg>;  // по умолчанию
    fn subscriptions(&self) -> Subscription<Self.Msg>;        // по умолчанию
    fn on_quit(&mut self);                                    // по умолчанию
}

type Command<Msg> is Noop | Perform(fn() -> Msg) | Async(...)
                   | Batch(...) | Sequence(...) | Tick(...) | Quit;
// СВОБОДНЫЕ ФУНКЦИИ, а не ассоциированные — `Command.none()` не существует.
none()            perform(|| msg)        task(future)
batch(cmds)       sequence(cmds)         tick(delay, || msg)
quit()

type Subscription<Msg> is None | Interval(Duration, fn() -> Msg)
                   | Every(Duration, fn(Instant) -> Msg)
                   | Once(Duration, fn() -> Msg)
                   | StreamSub(Heap<dyn AppStream<Msg>>)
                   | Batch(List<Subscription<Msg>>);
// Также свободные функции. Реэкспортированы из `core.term.app` под
// псевдонимами там, где имя совпадало бы со строителем Command:
// `none` -> `sub_none`, `batch` -> `sub_batch`, `from_stream` -> `sub_from_stream`.
sub_none()        interval(period, || msg)      every(period, |at| msg)
once(delay, || msg)   sub_from_stream(stream)   sub_batch(subs)

// Обёртка среды выполнения вокруг собственного Msg пользователя. Модель
// всегда наблюдает только `Msg`; цикл передаёт внутри себя `AppMessage<Msg>`.
type AppMessage<Msg> is User(Msg) | TermEvent(Event) | Tick(Instant) | Quit;

fn run<M: Model>(initial: M) -> IoResult<()>    
```

### Пример {#example}

```verum
type Counter is { count: Int, running: Bool };
type Msg is Increment | Decrement | Quit;

implement Model for Counter {
    type Message = Msg;

    fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Msg.Increment => { self.count += 1; none() }
            Msg.Decrement => { self.count -= 1; none() }
            Msg.Quit      => { self.running = false; Command.exit() }
        }
    }

    fn view(&self, f: &mut Frame) {
        let area = f.area();
        Paragraph.new().text([Line.raw(&f"Count: {self.count}")])
            .block(Block.new().title(&" counter ").borders(Borders.All))
            .render(f, area);
    }

    fn handle_event(&self, e: Event) -> Maybe<Msg> {
        match e {
            Event.Key(k) => match k.code() {
                KeyCode.Char('+') | KeyCode.Up   => Maybe.Some(Msg.Increment),
                KeyCode.Char('-') | KeyCode.Down => Maybe.Some(Msg.Decrement),
                KeyCode.Char('q') | KeyCode.Escape  => Maybe.Some(Msg.Quit),
                _ => Maybe.None,
            },
            _ => Maybe.None,
        }
    }
}

async fn main() {
    run(Counter { count: 0, running: true }).await.expect("tui");
}
```

### Интерактивные запросы ввода (не-TUI) {#interactive-prompts-non-tui}

Эти синхронные запросы считывают события клавиш со стандартного ввода. В запросе
выбора клавиши Вверх и Вниз (или `k` и `j`) циклически перемещаются по
вариантам. Пробел переключает элемент при множественном выборе. Enter принимает
подсвеченный индекс или набор отмеченных индексов в их исходном порядке.

Escape отменяет ввод. Отменённый или пустой выбор возвращает `Maybe.None` для
`select` и пустой список для `multi_select`. Пустой список вариантов возвращается
до открытия терминала. В запросе подтверждения Enter принимает ответ по
умолчанию `false`.

```verum
mount core.term.app.{confirm, select, multi_select, input, password};

confirm(message: Text)                        -> IoResult<Bool>
select(message: Text, options: &List<Text>)   -> IoResult<Maybe<Int>>
multi_select(message: Text, opts: &List<Text>) -> IoResult<List<Int>>
input(message: Text)                          -> IoResult<Text>
password(message: Text)                       -> IoResult<Text>
```

`core.shell.interactive` содержит второе семейство с теми же именами и без
обёртки `IoResult` — `confirm(prompt: &Text) -> Bool`,
`select<T: Clone>(prompt: &Text, options: &[(Text, T)]) -> T`,
`input_default`, `input_validated`, `input_required`. Импортируйте одно или
другое; формы возвращаемых значений различаются.

### Маршрутизатор и палитра команд — не поставляются {#router-and-command-palette-not-shipped}

:::caution{title="Не поставляется"}
`Router`, `Screen` и `CommandPalette` не входят в состав терминального
фреймворка. Проверено:

```
grep -rlE '^ *(public )?type (App|Router|Screen|CommandPalette)\b' \
    core/term/ --include='*.vr' | wc -l          # 0
```

Граница `\b` здесь критична: без неё шаблон также совпадает с
`public type AppMessage`, который ДЕЙСТВИТЕЛЬНО поставляется, и команда
противоречила бы утверждению, которое должна доказывать.

```
```

Поиск объявлений ограничен `core/term/`. Другие модули определяют
иные типы с пересекающимися именами: `core/net/weft/router.vr` предоставляет
HTTP-маршрутизатор `Router`, а `core/cli/runtime.vr` предоставляет тип CLI-приложения `App`.
Ни один из них не предоставляет навигацию по экранам терминала или строитель палитры команд.

Поставляемая поверхность Уровня 6 состоит из пяти реэкспортов
`core/term/app/mod.vr` — `grep '^public mount' core/term/app/mod.vr` —
и ничего больше:

    Model, AppMessage, run, run_async          цикл Elm выше
    Command  + none/perform/task/batch/sequence/tick/quit
    Subscription + none/interval/every/once/from_stream/batch
    confirm, select, input, multi_select, password
    SemanticZone, Politeness, write_semantic_zone

Многоэкранное приложение сегодня — это одна `Model`, состояние которой хранит
текущий экран, а `handle_event` переключается по нему.
:::

### Зоны доступности {#accessibility-zones}

`write_semantic_zone` принимает модуль записи escape-последовательностей и зону —
два аргумента, а не кадр и область — причём эти зоны представляют собой
оболочечные зоны OSC 133. Здесь нет ни `Heading`, ни `ListItem`; ближайшая
конструкция — `Region { role, label }`, которую объявление помечает как
будущее расширение.

```verum
type SemanticZone is
    | Prompt                                  // OSC 133;A
    | CommandInput                            // OSC 133;B
    | CommandOutput                           // OSC 133;C
    | CommandEnd { exit_code: Int }           // OSC 133;D
    | Region { role: Text, label: Text }      // будущее расширение
    | Live { politeness: Politeness };        // будущее: живые области

type Politeness is Off | Polite | Assertive;
```

Интерфейс в `core/term/app/accessibility.vr` записывает тип получателя как
`&mut (dyn EscapeWriter)`:

```text
write_semantic_zone(writer: &mut (dyn EscapeWriter), zone: SemanticZone)
    -> IoResult<()>

// Именованные сокращения в том же файле:
mark_prompt_start(writer)     mark_command_input(writer)
```

Слой рендеринга испускает соответствующие стандарту маркеры OSC 133, которые
могут обрабатывать оболочки, терминальные мультиплексоры и программы чтения с
экрана.

---

## Сквозные идиомы {#cross-cutting-idioms}

### Дифференциальный рендеринг {#differential-rendering}

`Terminal.draw(|f| ...)` строит новый `Frame`, вычисляет разницу с предыдущим
кадром и выводит только изменившиеся ячейки. Это позволяет создавать плавные
анимации без мерцания.

### Композиция стилей {#style-composition}

Стили аддитивны — `Style.new().fg(Color.Red).bold()` строится инкрементально.
`Style.reset()` сбрасывает всё.

### Адаптивная компоновка {#responsive-layout}

```verum
let layout = if area.width() > 120 {
    TermLayout.horizontal().constraints(cs)
} else {
    TermLayout.vertical().constraints(cs)
};
```

---

## См. также {#see-also}

- **[Начало работы → обзорный тур](/ru/docs/getting-started/tour)** — краткий пример TUI.
- **[async → потоки (streams)](/ru/docs/stdlib/async)** — потоки событий.
- **[sys → низкоуровневый терминал](/ru/docs/stdlib/sys)** — платформенные termios / kqueue.
