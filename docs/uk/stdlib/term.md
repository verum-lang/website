---
sidebar_position: 4
title: term
description: "7-рівневий TUI-фреймворк — сирий ввід-вивід, події, стиль, рендеринг, компонування, віджети, застосунки."
status: partial
locale: "uk"
canonicalId: "stdlib/term"
canonicalSha256: "83f294eaf5b02fe2"
slug: "/uk/docs/stdlib/term"
---

# `core.term` — термінальний / TUI-фреймворк {#core-term-terminal-tui-framework}

Семирівневий TUI-фреймворк. Кожен рівень є самодостатнім; вищі рівні
необов'язкові, тож за потреби ви завжди можете спуститися до сирого
режиму.

```
Рівень 6  Каркас застосунків      Model, run, Command, Subscription, запити вводу, зони OSC 133
Рівень 5  Бібліотека віджетів     Block, Paragraph, List, Table, Chart, Tree, Menu, Dialog, Spinner
Рівень 4  Рушій компонування      Rect, LayoutConstraint, TermLayout, Flex, FlexLayout, GridLayout
Рівень 3  Рушій рендерингу        Cell, Buffer, Frame, DiffRender, Viewport, Terminal
Рівень 2  Стиль і колір           Color, Rgb, Hsl, Style, Theme, Modifier, ColorProfile
Рівень 1  Система подій           Event, KeyEvent, MouseEvent, InputParser, EventStream
Рівень 0  Сирий ввід-вивід        RawTerminal, TerminalMode, TerminalSize, EscapeWriter
```

---

## Рівень 0 — сирий термінал {#layer-0-raw-terminal}

Використовуйте методи `RawTerminal` для зміни режимів термінала. Поля
`TerminalMode` обмежені модулями бекендів усередині `core.term.raw`.
`TerminalSize` надає сітку комірок та необов'язкові піксельні розміри
як публічні поля.

`Terminal.backend_mut()` ексклюзивно запозичує активний бекенд. На Linux
і macOS він повертає посилання `PosixTerminal`. На Windows — посилання
`WindowsTerminal`. Обидва типи доступні з `core.term.raw` та `core.term`
на відповідних цільових платформах.

Конструктор для Windows зчитує режими консолі для стандартного вводу та
виводу. Він може завершитися з помилкою `StreamError`, якщо будь-який із
дескрипторів перенаправлено. Вивід буферизується. Якщо скидання буфера
(flush) зазнає невдачі після часткового запису, повторна спроба
продовжує з першого непідтвердженого байта.

На macOS `core.term.raw.get_terminal_size(fd)` зчитує розмір вікна цього
дескриптора. Нульовий піксельний розмір повертається як `Maybe.None`.
Дескриптор, що не може повідомити розмір вікна, повертає `StreamError`.

`core.term.raw.screen.query_cursor_position(fd)` надсилає запит DSR на
`fd` і повертає координати `(row, column)` з відліком від нуля. Перед
викликом переведіть термінал у сирий режим. Пошкоджений повний звіт
повертає `InvalidData`. Неповний звіт завершується за таймаутом через
100 мс.

`core.term.raw.query_background_color(fd)` надсилає OSC 11 у стандартний
вивід і читає відповідь із `fd` за тим самим дедлайном. Приймає
термінатор BEL або ST та повертає `Maybe<QueryRgb>`. Публічні поля `r`,
`g` і `b` містять восьмибітні компоненти. Відсутня або пошкоджена
відповідь повертає `Maybe.None`.

```verum
public type TerminalSize is {
    public columns: Int,
    public rows: Int,
    public pixel_width: Maybe<Int>,
    public pixel_height: Maybe<Int>,
};

// Кожна форма є парою BLINKING/STEADY — немає голих `Block`,
// `Line` чи `Underline`, а третя пара — це `Bar`, не `Line`.
type CursorShape is
    | BlinkingBlock     | SteadyBlock
    | BlinkingUnderline | SteadyUnderline
    | BlinkingBar       | SteadyBar;

type RawTerminal is { ... };
type EscapeWriter is { ... };

type ClearMode is
    | All            // увесь екран                (CSI 2 J)
    | Purge          // екран + історія прокрутки  (CSI 3 J)
    | AfterCursor    // курсор → кінець екрана     (CSI 0 J)
    | BeforeCursor   // початок → курсор           (CSI 1 J)
    | CurrentLine    // поточний рядок             (CSI 2 K)
    | UntilNewLine;  // курсор → кінець рядка      (CSI 0 K)

type TermCapabilities is { ... };

// `RawTerminal` — це ПРОТОКОЛ (`core/term/raw/mod.vr:112`, розширює
// Read + Write), а не тип, який ви конструюєте. Його реалізують
// `termios.vr` та `wincon.vr`; ви отримуєте екземпляр від платформного рівня.
t.enable_raw_mode() -> IoResult<()>          t.disable_raw_mode() -> IoResult<()>
t.enter_alternate_screen() -> IoResult<()>   t.leave_alternate_screen() -> IoResult<()>
t.size() -> IoResult<TerminalSize>           t.is_tty() -> Bool

// ОДИН сеттер на режим, що приймає Bool — пари enable_/disable_ немає.
t.set_mouse_capture(enable: Bool)   -> IoResult<()>
t.set_focus_events(enable: Bool)    -> IoResult<()>
t.set_bracketed_paste(enable: Bool) -> IoResult<()>
t.set_cursor_visible(visible: Bool) -> IoResult<()>
t.set_cursor_shape(shape: CursorShape) -> IoResult<()>

// EscapeWriter розширює Write й обробляє переміщення курсора та керувальні послідовності.
ew.write_sequence(sequence: Text)              -> IoResult<()>
ew.write_csi(params: List<Int>, final_byte: Byte) -> IoResult<()>
ew.write_osc(code: Int, data: Text)            -> IoResult<()>
ew.write_dcs(data: Text)                       -> IoResult<()>
ew.move_to(col: Int, row: Int)                 -> IoResult<()>
ew.clear(mode: ClearMode)                      -> IoResult<()>
ew.begin_sync()                                 ew.end_sync()
```

Записувач бере у володіння повну послідовність, список параметрів CSI або
корисне навантаження OSC та DCS. Бекенд може буферизувати ці значення
після виклику. Використовуйте `Style` та `Buffer` рендерингу для
композиції стилів на Рівні 3.

Використовуйте Рівень 0, коли потрібен безпосередній контроль або коли
ви орієнтуєтеся на середовища, не підтримувані вищими рівнями.

---

## Рівень 1 — події {#layer-1-events}

```verum
type Event is
    | Key(KeyEvent)
    | Mouse(MouseEvent)
    | Resize(ResizeEvent)
    | Paste(Text)
    | FocusGained | FocusLost;

// Три поля, не чотири — поля `state` немає.
type KeyEvent is {
    code: KeyCode,
    modifiers: Modifiers,
    kind: KeyEventKind,
};

// Варіант функціональних клавіш — `Fn`, не `F`; клавіша Escape —
// `Escape`, не `Esc`; варіанта `Media(MediaKey)` немає. `Space` і
// `KeypadBegin` існують насправді й були пропущені раніше.
type KeyCode is
    | Char(Char)
    | Fn(Int)                            // F1–F35
    | Backspace | Enter | Tab | BackTab
    | Escape | Space | Delete | Insert
    | Left | Right | Up | Down
    | Home | End | PageUp | PageDown
    | CapsLock | NumLock | ScrollLock
    | PrintScreen | Pause | Menu
    | KeypadBegin                        // клавіша 5 на цифровій панелі без NumLock
    | Null;                              // Ctrl+Space або байт NUL

type KeyEventKind is Press | Release | Repeat;

// `Modifiers` — це ЗАПИС бітів із константами у ВЕРХНЬОМУ РЕГІСТРІ —
// у мові немає конструкції `bitflags`.
type Modifiers is { bits: UInt8 };
// Modifiers.SHIFT / .CTRL / .ALT / .SUPER / .HYPER / .META
// m.contains(flag) -> Bool     m.is_empty() -> Bool
type MouseEvent is { kind: MouseEventKind, column: Int, row: Int, modifiers: Modifiers };
type MouseEventKind is
    | Down(MouseButton) | Up(MouseButton) | Drag(MouseButton)
    | Moved | ScrollDown | ScrollUp | ScrollLeft | ScrollRight;
type MouseButton is Left | Right | Middle;
type ResizeEvent is { columns: Int, rows: Int };   // `columns`, не `cols`

type InputParser is { ... };                      // ANSI-автомат (FSM)
InputParser.new() -> InputParser
parser.feed(bytes: &[Byte]) -> List<Event>

type EventStream is { ... };
EventStream.new(...)   EventStream.stdin()
stream.read()          // блокувальне читання
stream.try_read()      // неблокувальне читання
stream.poll(...)       stream.drain_pending()      stream.reset()

// `next()` є в АСИНХРОННОМУ потоці, і `poll_with_timeout` немає
// в жодному з них.
type AsyncEventStream is { ... };
AsyncEventStream.new(...)   AsyncEventStream.stdin()   astream.next()
```

---

## Рівень 2 — стиль і колір {#layer-2-style-colour}

```verum
// 16 кольорів ANSI названі base/Dark, не base/Light — `DarkRed`
// є приглушеною половиною `Red`, і сімейства `Light*` немає взагалі.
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
    | Ansi256(Int)                  // не `Indexed`, і Int замість UInt8
    | TrueColor(Rgb)                // не `Rgb(Rgb)`
    | FromHsl(Hsl);                 // не `Hsl(Hsl)`

type Rgb is { public r: UInt8, public g: UInt8, public b: UInt8 };
type Hsl is { public h: Float, public s: Float, public l: Float };
type Lab is { public l: Float, public a: Float, public b: Float };

// Розбір живе на Rgb і повертає Maybe, не Result — `Color.from_hex`
// та `ColorError` не існують.
Rgb.from_hex(hex: &Text) -> Maybe<Rgb>          // "#RRGGBB" або "RRGGBB"
hex(h: Text) -> Color                            // core.term.style.color_utils
Rgb.to_hsl() -> Hsl              Hsl.to_rgb() -> Rgb
Rgb.to_lab() -> Lab              adapt_color(color: Color, profile: ColorProfile) -> Color

type ColorProfile is NoColor | Base16 | Ansi256 | TrueColor;
// Профіль передається ЗЗОВНІ в `adapt_color`; у core.term нічого не
// визначає його за вас — `detect_color_profile` не існує.
darken(color: Rgb, amount: Float) -> Rgb    lighten(color: Rgb, amount: Float) -> Rgb
lerp_color(a: Rgb, b: Rgb, t: Float) -> Rgb gradient(start: Rgb, end: Rgb, steps: Int) -> List<Rgb>

type Modifier is bitflags {
    Bold, Dim, Italic, Underline, SlowBlink, RapidBlink,
    Reversed, Hidden, CrossedOut,
};

// ДВА поля модифікаторів, не одне. `Style` підтримує патчі: `add_modifier` —
// те, що патч ВМИКАЄ, а `sub_modifier` — те, що ВИМИКАЄ, тож
// `.not_italic()` можна зобразити без прогалини в API.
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

## Рівень 3 — рендеринг {#layer-3-rendering}

`Buffer` зберігає стовпці термінала. Графема може займати два стовпці.
Перша комірка містить її текст і стиль, а друга фіксує продовження
(continuation). Злиття (`merge`) копіює обидва стовпці разом, коли вони
вміщуються в цільовий буфер та запитаний прямокутник.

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

`render_line()` повертає `" 界"`. Для рядка графем `Buffer.set_string`
записує комірки продовження автоматично й повертає наступний стовпець.
Використовуйте `in_bounds(x, y)` перед читанням координат, що надійшли
ззовні. `get` запозичує комірку, а `get_mut` запозичує її ексклюзивно.
На комірці `grapheme()` запозичує текст, `style()` читає стиль, а
`set_style` зберігає її роль у стовпці. Рівність комірок враховує колір
підкреслення.

`Frame` надає віджетам область малювання та записує запитану позицію
курсора. `Viewport` може охоплювати весь термінал, резервувати певну
кількість вбудованих рядків або займати фіксований прямокутник.
`Terminal.new()` відкриває термінал процесу. Його метод `draw` рендерить
кадр і скидає різницю між буферами. Бекенд надає керування видимістю
курсора, очищення та скидання буфера.

---

## Рівень 4 — компонування {#layer-4-layout}

Створіть прямокутник через `Rect.new(x, y, width, height)`. Його початок
координат знаковий. Зчитуйте невід'ємні розміри через `width()` і
`height()`.

```text
rect.area() -> Int              rect.contains(x, y) -> Bool
rect.left() / .right() / .top() / .bottom() -> Int
rect.is_empty() -> Bool         rect.centered(width, height) -> Rect
rect.intersection(&other) -> Rect               rect.union(&other) -> Rect
rect.inner(margin: Margin) -> Rect
// `split_horizontal` розрізає в ОДНІЙ позиції та повертає ПАРУ — це не
// розв'язувач обмежень. Поділ за обмеженнями — це `TermLayout`.
rect.split_horizontal(at: Int) -> (Rect, Rect)
rect.split_vertical(at: Int) -> (Rect, Rect)

type Margin is { top: Int, right: Int, bottom: Int, left: Int };   // порядок CSS
Margin.uniform(n) / .horizontal(n) / .vertical(n) / .symmetric(h, v)

// Тип називається `LayoutConstraint`. (`Constraint` — інший тип у
// core.database.) Немає `Fixed` — точний розмір це `Length`, а
// `Fill` несе ВАГУ замість того, щоб стояти без параметрів.
type LayoutConstraint is
    | Length(Int)               // точний розмір у комірках
    | Min(Int) | Max(Int)
    | Percentage(Int)           // 0..=100
    | Ratio(Int, Int)           // чисельник, знаменник
    | Fill(Int);                // частка залишку, вага > 0

type Direction is Horizontal | Vertical;

// `Flex` — це ПЕРЕЛІК (як розподіляється вільний простір), а не будівник.
type Flex is Start | Center | End | SpaceBetween | SpaceAround;

// `TermLayout` — це те, що ділить Rect. `Fill` несе ВАГУ, `margin`
// приймає запис `Margin`, а `split` приймає Rect за значенням.
TermLayout.horizontal() / TermLayout.vertical() -> TermLayout
    .constraints(cs: List<LayoutConstraint>)
    .margin(m: Margin)          // { top, right, bottom, left }
    .flex(f: Flex) / .spacing(n)
    .split(area: Rect) -> List<Rect>

// Окремий рушій flexbox для моделі CSS:
FlexLayout.row() / .column()
    .wrap(..) .justify(..) .align_items(..) .align_content(..) .gap(..)
    .compute(..)

type GridLayout is { ... };
type GridTrack is Fixed(Int) | Fr(Float) | MinMax(Int, Int) | Auto;

// Треки — це аргументи КОНСТРУКТОРА, не будівники, і результатом є
// список рядків із Rect — типу `GridAreas` немає.
GridLayout.new(columns: List<GridTrack>, rows: List<GridTrack>) -> GridLayout
    .column_gap(n) / .row_gap(n) / .gap(n)
    .compute(&area: &Rect) -> List<List<Rect>>
```

---

## Рівень 5 — віджети {#layer-5-widgets}

### Протоколи {#protocols}

```verum
// Із core/term/widget/protocol.vr. Обидва приймають власний `Rect` і
// БУФЕР — не `&mut Frame` — і варіант зі станом також називається
// `render`; `render_stateful` не існує. Зверніть увагу на різницю
// отримувачів: `Widget` запозичує, `StatefulWidget` поглинає.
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

### Примітивні віджети {#primitive-widgets}

```verum
Block.new()
```

| | |
|---|---|
| `.title("  Title  ")` |  |
| `.title_alignment(Alignment.Center)` | Left \| Center \| Right |
| `.borders(Borders.ALL)` | `Borders` — це БІТОВА МНОЖИНА, а не сума типів: константами є `NONE`, `TOP`, `RIGHT`, `BOTTOM`, `LEFT`, `ALL`, які поєднуються через `.union(…)` |
| `.border_type(BorderType.Rounded)` | None \| Plain \| Rounded \| Double \| Thick \| Custom { chars } |
| `.border_style(Style.new().fg(Color.Cyan))` |  |
| `.padding(Margin.uniform(1))` |  |
| `.style(Style.new().bg(Color.TrueColor(Rgb.new(10, 10, 30))))` |  |
| `Paragraph.new()` | НЕ приймає текстового аргументу — текст задається будівником |
| `.text([Line.raw("body"), Line.styled("hi", st)])` | `List<Line>` |
| `.block(Block.new().borders(Borders.ALL))` |  |
| `.alignment(Alignment.Left)` |  |
| `.wrap(Wrap.WordWrap)` | NoWrap \| WordWrap \| CharWrap |
| `.scroll((0, 0))` | зміщення `(x, y)` |
| `.style(Style.new().fg(Color.White))` |  |
| `Line.from(spans)` | один стилізований рядок — конструктором є `from`, а `Line.raw(text)` / `Line.styled(text, style)` створюють його напряму |
| `TextSpan.raw("text")` | вбудований фрагмент тексту; стилізована форма — `TextSpan.styled("text", Style.new().fg(Color.Red))` |

Типом фрагмента тексту є `TextSpan`. Голий `Span` — це не він, і
навіть не один інший тип, а два — перевірено:

```
grep -rnE '^ *public type (Span|TextSpan)\b' core/ --include='*.vr'
# core/term/widget/paragraph.vr   TextSpan   <- саме той, що вам потрібен
# core/meta/span.vr               Span = MetaSpan   (гігієна макросів)
# core/tracing/data.vr            Span              (span трасування)
```

Тож `Span.new(…)`, написаний за аналогією, прив'язується до будь-якого з
інших двох, що підключать ваші `mount`, без жодного попередження.

### Інтерактивні віджети {#interactive-widgets}

Кожен рядок нижче вичитано безпосередньо з блока `implement`, який його
оголошує. Там, де старіша версія сторінки містила правдоподібну на
вигляд форму, справжню форму наведено поруч — будівник, якого ніколи не
існувало, читається точно так само, як той, що існує.

```verum
// --- список із вибором ----------------------------------------------
type ListState is { selected: Maybe<Int>, offset: Int };
SelectableList.new(items)                 // items: List<Line>
    .block(Block.new())
    .highlight_style(Style.new().reversed())
    .highlight_symbol(">> ")
    .render(area, f.buffer, &mut state)

// --- таблиця --------------------------------------------------------
type TableState is { selected: Maybe<Int>, offset: Int };
// Ширини стовпців — це аргумент КОНСТРУКТОРА, а не будівник `.widths(…)`,
// а типи рядків/комірок — `TableRow` / `TableCell`.
// `TableRow.new` приймає ТЕКСТИ комірок; `TableCell` — для стилізованих комірок.
Table.new(rows, [LayoutConstraint.Length(8), LayoutConstraint.Fill(1)])
    .header(TableRow.new(["id", "name"]))
    .footer(TableRow.new(["", "2 rows"]))
    .column_spacing(1)
    .highlight_style(Style.new().bold())
    .highlight_spacing(HighlightSpacing.WhenSelected)

// --- дерево ---------------------------------------------------------
type TreeState is {
    selected: Maybe<List<Int>>,   // шлях до вибраного вузла
    expanded: List<List<Int>>,    // шляхи розгорнутих вузлів
    offset: Int,
};
Tree.new(items)                           // items: List<TreeItem<T>>
    .render(area, f.buffer, &mut state)

// --- меню -----------------------------------------------------------
// Меню вертикальне; орієнтація не налаштовується. Горизонтальні вкладки —
// це `Tabs`.
Menu.new([
    MenuItem.new("New").shortcut("Ctrl+N"),
    MenuItem.separator(),
    MenuItem.new("Export").submenu([MenuItem.new("JSON")]),
])
    .highlight_style(Style.new().reversed())
    .shortcut_style(Style.new().dim())
    .render(area, f.buffer, &mut state)

// --- текстовий ввід -------------------------------------------------
// Стан зберігає `value` і ПАРУ cursor/anchor — виділення є
// проміжком між ними, а не полем `Maybe<(Int, Int)>`.
type TextInputState is {
    value: Text, cursor: Int, anchor: Int, scroll_offset: Int,
    undo: List<InputSnapshot>, redo: List<InputSnapshot>, history_cap: Int,
};
TextInput.new()
    .placeholder("type…")
    .mask('*')                            // поле пароля: маскує символ
    .render(area, f.buffer, &mut state)

// --- індикатор прогресу ---------------------------------------------
// `.label` приймає `TextSpan`; для звичайного тексту є `.label_text`.
TermGauge.new()
    .ratio(0.72)                          // 0.0..=1.0   (або .percent(72))
    .label_text("72%")
    .gauge_style(Style.new().fg(Color.Green))

// --- вкладки --------------------------------------------------------
Tabs.new(titles)                          // titles: List<Text>
    .select(current_index)
    .divider("|")

// --- смуга прокрутки ------------------------------------------------
type ScrollbarState is {
    content_length: Int, position: Int, viewport_length: Int,
};
// Орієнтація вибирає КОНСТРУКТОР; `Scrollbar.new` не існує.
Scrollbar.vertical()                      // або Scrollbar.horizontal()
    .thumb_style(Style.new().fg(Color.DarkGrey))
    .no_arrows()
    .render(area, f.buffer, &mut state)

// --- полотно --------------------------------------------------------
// Намалювати діагональ між протилежними кутами. Видимі обидві кінцеві точки.
let node = Heap.new(LineShape.new(-2.0, 10.0, 2.0, 20.0, Color.Green));
Canvas.new().mode(CanvasMode.Block).x_bounds(-2.0, 2.0).y_bounds(10.0, 20.0)
    .paint(node as Heap<dyn Shape>)

// --- спарклайн / стовпчикова діаграма -------------------------------
Sparkline.new(values)                     // values: List<Float>
    .max(100.0)
    .style(Style.new().fg(Color.Green))

// Стовпчикова діаграма приймає ГРУПИ стовпців; параметри окремого стовпця задаються на `Bar`.
BarChart.new([BarGroup.new([Bar.new(3.0).label("mon")])])
    .bar_width(3)
    .bar_gap(1)

// --- діалог ---------------------------------------------------------
// Текст тіла є аргументом конструктора. У кнопки немає `.primary()`:
// яка кнопка підсвічена — вирішує `DialogState`, а два параметри
// стилю окремої кнопки — `.style` та `.focused_style`.
Dialog.new("Delete this file?")
    .title("Confirm")
    .buttons([DialogButton.new("Cancel"), DialogButton.new("Delete")])
    .width_percent(40)
    .render(area, f.buffer, &mut state)    // state: DialogState

// --- спінер / сповіщення --------------------------------------------
// Набір кадрів — аргумент конструктора, а іменовані набори —
// ФУНКЦІЇ: `SpinnerFrames.dots()` або скорочення `Spinner.dots()`.
Spinner.dots()                            // = Spinner.new(SpinnerFrames.dots())
    .label_text("working…")
    .style(Style.new().fg(Color.Yellow))

// Сповіщення будується від свого РІВНЯ: info / warning / error /
// success. `Notification.new` не існує.
Notification.warning("disk nearly full")
    .title("storage")
    .width(40)
    .render(area, f.buffer)
```

---

## Рівень 6 — каркас застосунків {#layer-6-application-framework}

Цикл в архітектурі Elm. Реалізуйте `Model` і запустіть.

```verum
// Скопійовано з core/term/app/app.vr. Асоційований тип — `Msg`, не
// `Message`; `subscriptions` повертає ОДНУ `Subscription`, а не список;
// ввід термінала надходить через `handle_event`, а не через підписку.
// `init`, `handle_event`, `subscriptions` і `on_quit` усі мають реалізації
// за замовчуванням — обов'язково потрібно написати лише `update` і `view`.
type Model is protocol {
    type Msg;
    fn init(&self) -> Command<Self.Msg>;                   // за замовчуванням
    fn update(&mut self, msg: Self.Msg) -> Command<Self.Msg>;
    fn view(&self, frame: &mut Frame);
    fn handle_event(&self, event: Event) -> Maybe<Self.Msg>;  // за замовчуванням
    fn subscriptions(&self) -> Subscription<Self.Msg>;        // за замовчуванням
    fn on_quit(&mut self);                                    // за замовчуванням
}

type Command<Msg> is Noop | Perform(fn() -> Msg) | Async(...)
                   | Batch(...) | Sequence(...) | Tick(...) | Quit;
// ВІЛЬНІ ФУНКЦІЇ, а не асоційовані — `Command.none()` не існує.
none()            perform(|| msg)        task(future)
batch(cmds)       sequence(cmds)         tick(delay, || msg)
quit()

type Subscription<Msg> is None | Interval(Duration, fn() -> Msg)
                   | Every(Duration, fn(Instant) -> Msg)
                   | Once(Duration, fn() -> Msg)
                   | StreamSub(Heap<dyn AppStream<Msg>>)
                   | Batch(List<Subscription<Msg>>);
// Також вільні функції. Реекспортуються з `core.term.app` під псевдонімами
// там, де ім'я збігалося б із однойменним будівником Command:
// `none` -> `sub_none`, `batch` -> `sub_batch`,
// `from_stream` -> `sub_from_stream`.
sub_none()        interval(period, || msg)      every(period, |at| msg)
once(delay, || msg)   sub_from_stream(stream)   sub_batch(subs)

// Обгортка середовища виконання навколо власного Msg користувача. Модель
// бачить лише `Msg`; `AppMessage<Msg>` — це те, що передається всередині циклу.
type AppMessage<Msg> is User(Msg) | TermEvent(Event) | Tick(Instant) | Quit;

fn run<M: Model>(initial: M) -> IoResult<()>    
```

### Приклад {#example}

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

### Інтерактивні запити вводу (поза TUI) {#interactive-prompts-non-tui}

Ці синхронні запити читають події клавіш зі стандартного вводу. У
запиті вибору клавіші Вгору та Вниз (або `k` і `j`) циклічно
перемикаються між варіантами. Пробіл перемикає елемент у множинному
виборі. Enter приймає підсвічений індекс або набір позначених індексів у
їхньому початковому порядку.

Escape скасовує. Скасований або порожній вибір повертає `Maybe.None` для
`select` і порожній список для `multi_select`. Порожній список варіантів
повертає керування ще до відкриття термінала. У запиті підтвердження
Enter приймає відповідь за замовчуванням `false`.

```verum
mount core.term.app.{confirm, select, multi_select, input, password};

confirm(message: Text)                        -> IoResult<Bool>
select(message: Text, options: &List<Text>)   -> IoResult<Maybe<Int>>
multi_select(message: Text, opts: &List<Text>) -> IoResult<List<Int>>
input(message: Text)                          -> IoResult<Text>
password(message: Text)                       -> IoResult<Text>
```

`core.shell.interactive` містить друге сімейство з тими самими іменами та
без обгортки `IoResult` — `confirm(prompt: &Text) -> Bool`,
`select<T: Clone>(prompt: &Text, options: &[(Text, T)]) -> T`,
`input_default`, `input_validated`, `input_required`. Підключайте через
`mount` одне або інше; форми значень, що повертаються, відрізняються.

### Маршрутизатор і палітра команд — не випущено {#router-and-command-palette-not-shipped}

:::caution{title="Не випущено"}
`Router`, `Screen` і `CommandPalette` не входять до термінального
фреймворку. Перевірено:

```
grep -rlE '^ *(public )?type (App|Router|Screen|CommandPalette)\b' \
    core/term/ --include='*.vr' | wc -l          # 0
```

`\b` тут критичний: без нього шаблон також знаходить
`public type AppMessage`, який СПРАВДІ випущено, і команда суперечила б
блоку, доказом для якого вона є.

```
```

Пошук оголошень обмежено каталогом `core/term/`. Інші модулі визначають
інші типи з подібними іменами: `core/net/weft/router.vr` надає HTTP
`Router`, а `core/cli/runtime.vr` надає консольний `App`. Жоден із них
не надає термінальної навігації чи будівника палітри команд.

Наразі випущений інтерфейс Рівня 6 складається з п'яти реекспортів із
`core/term/app/mod.vr` — `grep '^public mount' core/term/app/mod.vr` —
і нічого більше:

    Model, AppMessage, run, run_async          цикл Elm вище
    Command  + none/perform/task/batch/sequence/tick/quit
    Subscription + none/interval/every/once/from_stream/batch
    confirm, select, input, multi_select, password
    SemanticZone, Politeness, write_semantic_zone

Багатоекранний застосунок сьогодні — це одна `Model`, стан якої
зберігає поточний екран, а `handle_event` перемикається за ним.
:::

### Зони доступності {#accessibility-zones}

`write_semantic_zone` приймає ЗАПИСУВАЧ escape-послідовностей і зону —
два аргументи, а не кадр і область — і ці зони є оболонковими зонами
OSC 133. Немає ані `Heading`, ані `ListItem`; найближче за змістом — це
`Region { role, label }`, яке оголошення позначає як майбутнє розширення.

```verum
type SemanticZone is
    | Prompt                                  // OSC 133;A
    | CommandInput                            // OSC 133;B
    | CommandOutput                           // OSC 133;C
    | CommandEnd { exit_code: Int }           // OSC 133;D
    | Region { role: Text, label: Text }      // майбутнє розширення
    | Live { politeness: Politeness };        // майбутнє: живі регіони

type Politeness is Off | Polite | Assertive;
```

Інтерфейс — `core/term/app/accessibility.vr` записує отримувача як
`&mut (dyn EscapeWriter)`:

```text
write_semantic_zone(writer: &mut (dyn EscapeWriter), zone: SemanticZone)
    -> IoResult<()>

// Іменовані скорочення, той самий файл:
mark_prompt_start(writer)     mark_command_input(writer)
```

Рівень рендерингу видає сумісні зі стандартом маркери OSC 133, які можуть
споживати оболонки, термінальні мультиплексори та зчитувачі з екрана.

---

## Наскрізні ідіоми {#cross-cutting-idioms}

### Диференційний рендеринг {#differential-rendering}

`Terminal.draw(|f| ...)` будує новий `Frame`, обчислює різницю відносно
попереднього кадру й виводить лише змінені комірки. Це забезпечує плавну
анімацію без мерехтіння.

### Композиція стилів {#style-composition}

Стилі є адитивними — `Style.new().fg(Color.Red).bold()` будується
інкрементально. `Style.reset()` скидає все.

### Адаптивне компонування {#responsive-layout}

```verum
let layout = if area.width() > 120 {
    TermLayout.horizontal().constraints(cs)
} else {
    TermLayout.vertical().constraints(cs)
};
```

---

## Див. також {#see-also}

- **[Швидкий старт → тур](/uk/docs/getting-started/tour)** — швидкий приклад TUI.
- **[async → потоки](/uk/docs/stdlib/async)** — потоки подій.
- **[sys → сирий термінал](/uk/docs/stdlib/sys)** — платформні termios / kqueue.
