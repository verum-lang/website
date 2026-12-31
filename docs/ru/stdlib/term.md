---
sidebar_position: 4
title: term
description: "Семиуровневый TUI-фреймворк — низкоуровневый ввод-вывод терминала, события ANSI, адаптивные цвета и стили, рендеринг с двойной буферизацией, компоновка на ограничениях/flex/grid, 19 виджетов и среда выполнения в архитектуре Elm."
status: partial
status_detail: "Тесты соответствия в интерпретаторе проходят по core-tests/term: raw/capabilities и app/accessibility имеют полный охват, app/command стабилен, а raw/{clipboard, cursor, escape, mod}, все подмодули style/*, все подмодули event/* (keys, mouse, parser, source, stream, types), все подмодули layout/*, все подмодули render/* (backend, buffer, cell, diff, frame, graphics, viewport), app/{app, prompt, subscription} и все наборы виджетов (включая canvas и widget/protocol) имеют частичное покрытие в интерпретаторе; ввод-вывод бэкендов TTY/ОС (termios, wincon, screen) и нативный паритет AOT отслеживаются отдельно."
locale: "ru"
canonicalId: "stdlib/term"
canonicalSha256: "a5b1e0b0ad2939b2"
slug: "/ru/docs/stdlib/term"
---

# `core.term` — Терминальный / TUI-фреймворк {#core-term-terminal-tui-framework}

`core.term` — это семиуровневая подсистема терминала и TUI в Verum (**Ring 5 — domain** в `core/rings.toml`). Каждый уровень самодостаточен и предоставляет протоколы для вышележащего уровня, поэтому можно спуститься на Уровень 0 в сырой режим (raw mode) для CLI-утилиты или построить полноценное интерактивное приложение на Уровне 6.

```text
Уровень 6  Фреймворк приложений  Model, run, run_async, Command, Subscription, запросы ввода, зоны OSC 133
Уровень 5  Библиотека виджетов   19 виджетов (Block, Paragraph, SelectableList, Table, TextArea, Dropdown, Split, ...)
Уровень 4  Движок компоновки     Rect, LayoutConstraint, TermLayout, Flex, FlexLayout, GridLayout
Уровень 3  Движок рендеринга     Cell, Buffer, Frame, flush_diff, Viewport, Terminal
Уровень 2  Стили и цвет          Color, Rgb, Hsl, Lab, Style, Theme, Modifier, ColorProfile
Уровень 1  Система событий       Event, KeyEvent, MouseEvent, ResizeEvent, InputParser, EventStream
Уровень 0  Сырой ввод-вывод      RawTerminal, TerminalMode, TerminalSize, EscapeWriter, TermCapabilities
```

## Выбор уровня `core.term` {#choosing-a-term-layer}

| Цель | С чего начать | Ключевые типы |
| --- | --- | --- |
| Полноценное интерактивное TUI-приложение с циклом состояния в стиле Elm | Уровень 6 (`core.term.app`) + Уровень 5 (`core.term.widget`) | `Model`, `run`, `Command`, `Subscription`, `Block`, `Table`, `TextArea` |
| Внеэкранный расчёт компоновки, буферы ячеек и тесты диффинга | Уровень 4 (`core.term.layout`) + Уровень 3 (`core.term.render`) | `Rect`, `TermLayout`, `FlexLayout`, `GridLayout`, `Buffer`, `flush_diff` |
| Стилизованный вывод CLI, темы и перцептивная адаптация цвета | Уровень 2 (`core.term.style`) | `Color`, `Rgb`, `Style`, `Modifier`, `Theme`, `ColorProfile` |
| Низкоуровневые управляющие последовательности ANSI, сырой режим TTY или собственный разбор ввода | Уровень 0 (`core.term.raw`) + Уровень 1 (`core.term.event`) | `RawTerminal`, `EscapeWriter`, `InputParser`, `Event` |

## Быстрый старт {#quick-start}

Разбейте прямоугольник компоновки, настройте стиль атрибута ячейки и запишите текст во внеэкранный `Buffer`, не требуя живого TTY:

```verum
mount core.term.layout.rect.Rect;
mount core.term.render.buffer.Buffer;
mount core.term.style.color.{Color, Rgb};
mount core.term.style.style.Style;

fn main() {
    let area = Rect.new(0, 0, 16, 4);
    let (top, bottom) = area.split_vertical(2);
    assert_eq(top.height(), 2);
    assert_eq(bottom.height(), 2);

    let accent = Style.new()
        .fg(Color.TrueColor(Rgb.new(80, 180, 255)))
        .bold();

    let mut buf = Buffer.new(top.width(), top.height());
    let next_col = buf.set_string(0, 0, &"verum", accent);
    assert_eq(next_col, 5);
    assert(buf.in_bounds(0, 0));
    assert(buf.to_lines()[0].starts_with(&"verum"));
}
```

---

## Уровень 0 — Сырой терминал (`core.term.raw`) {#layer-0-raw-terminal-core-term-raw}

`RawTerminal` — это протокол, расширяющий `Read + Write`, реализованный типами `PosixTerminal` (Linux/macOS) и `WindowsTerminal` (Windows). `Terminal.backend_mut()` эксклюзивно заимствует активный бэкенд.

- В Windows конструирование `WindowsTerminal` запрашивает режимы консоли stdin/stdout и возвращает `StreamError`, если один из дескрипторов перенаправлен; буферизованная запись возобновляется с первого неподтверждённого байта после частичного сброса.
- В Linux и macOS `core.term.raw.get_terminal_size(fd)` считывает сетку окна (возвращая `Maybe.None` при нулевых пиксельных размерах и `StreamError`, если операция не поддерживается).
- `core.term.raw.screen.query_cursor_position(fd)` отправляет DSR и возвращает координаты `(row, column)` с нулевой индексацией (требует сырого режима; возвращает `InvalidData` при некорректных ответах или завершается по тайм-ауту через 100 мс).
- `core.term.raw.query_background_color(fd)` отправляет OSC 11 и возвращает `Maybe<QueryRgb>` (8-битные поля `r`, `g`, `b`) с тем же дедлайном, принимая терминаторы BEL или ST.

```verum
public type TerminalSize is {
    public columns: Int,
    public rows: Int,
    public pixel_width: Maybe<Int>,
    public pixel_height: Maybe<Int>,
};

public type CursorShape is
    | BlinkingBlock     | SteadyBlock
    | BlinkingUnderline | SteadyUnderline
    | BlinkingBar       | SteadyBar;

public type ClearMode is
    | All            // весь экран               (CSI 2 J)
    | Purge          // экран + буфер прокрутки  (CSI 3 J)
    | AfterCursor    // от курсора до конца      (CSI 0 J)
    | BeforeCursor   // от начала до курсора     (CSI 1 J)
    | CurrentLine    // текущая строка           (CSI 2 K)
    | UntilNewLine;  // от курсора до конца строки (CSI 0 K)
```

| Протокол | Ключевые операции |
| --- | --- |
| `RawTerminal` | `enable_raw_mode()`, `disable_raw_mode()`, `enter_alternate_screen()`, `leave_alternate_screen()`, `size() -> IoResult<TerminalSize>`, `is_tty() -> Bool`, `set_mouse_capture(Bool)`, `set_focus_events(Bool)`, `set_bracketed_paste(Bool)`, `set_cursor_visible(Bool)`, `set_cursor_shape(CursorShape)` |
| `EscapeWriter` | `write_sequence(Text)`, `write_csi(List<Int>, Byte)`, `write_osc(Int, Text)`, `write_dcs(Text)`, `move_to(Int, Int)`, `clear(ClearMode)`, `begin_sync()`, `end_sync()` |

Каждый сеттер режима в `RawTerminal` принимает единственный параметр `Bool` вместо раздельных пар enable/disable. `EscapeWriter` принимает владеемые значения `Text`/`List<Int>`, чтобы бэкенды могли безопасно буферизовать последовательности.

---

## Уровень 1 — События (`core.term.event`) {#layer-1-events-core-term-event}

```verum
public type Event is
    | Key(KeyEvent)
    | Mouse(MouseEvent)
    | Resize(ResizeEvent)
    | Paste(Text)
    | FocusGained
    | FocusLost;

public type KeyEvent is {
    code: KeyCode,
    modifiers: Modifiers,
    kind: KeyEventKind,
};

public type KeyCode is
    | Char(Char)
    | Fn(Int)                            // F1..F35
    | Backspace | Enter | Tab | BackTab
    | Escape | Space | Delete | Insert
    | Left | Right | Up | Down
    | Home | End | PageUp | PageDown
    | CapsLock | NumLock | ScrollLock
    | PrintScreen | Pause | Menu
    | KeypadBegin
    | Null;

public type KeyEventKind is Press | Release | Repeat;

public type Modifiers is { public bits: UInt8 };
// Константы: Modifiers.NONE, .SHIFT, .CTRL, .ALT, .SUPER, .HYPER, .META
// Методы:    m.contains(flag) -> Bool, m.is_empty() -> Bool

public type MouseEvent is {
    kind: MouseEventKind,
    column: Int,
    row: Int,
    modifiers: Modifiers,
};

public type MouseEventKind is
    | Down(MouseButton) | Up(MouseButton) | Drag(MouseButton)
    | Moved | ScrollDown | ScrollUp | ScrollLeft | ScrollRight;

public type MouseButton is Left | Right | Middle;
public type ResizeEvent is { public columns: Int, public rows: Int };
// Методы: r.columns() -> Int, r.rows() -> Int
```

### Разбор и потоковая передача событий {#parsing-and-streaming-events}

`InputParser` — это ДКА-парсер ANSI/UTF-8 с состоянием. Передавайте сырые байты через `feed(&mut self, data: &[Byte]) -> Int` (возвращает число newly распознанных событий) и извлекайте события через `next_event(&mut self) -> Maybe<Event>`:

```verum
mount core.term.event.{InputParser, Event};

fn parse_bytes(raw: &[Byte]) -> List<Event> {
    let mut parser = InputParser.new();
    let _recognized = parser.feed(raw);
    let mut out: List<Event> = List.new();
    while let Maybe.Some(ev) = parser.next_event() {
        out.push(ev);
    }
    out
}
```

- **`EventStream`**: синхронный источник (`EventStream.stdin()`, `read()`, `try_read()`, `poll(...)`, `drain_pending()`, `reset()`).
- **`AsyncEventStream`**: асинхронный источник (`AsyncEventStream.stdin()`, `next()`).

---

## Уровень 2 — Стили и цвет (`core.term.style`) {#layer-2-style-color-core-term-style}

```verum
public type Color is
    | Reset
    | Black   | DarkGrey
    | Red     | DarkRed
    | Green   | DarkGreen
    | Yellow  | DarkYellow
    | Blue    | DarkBlue
    | Magenta | DarkMagenta
    | Cyan    | DarkCyan
    | White   | Grey
    | Ansi256(Int)
    | TrueColor(Rgb)
    | FromHsl(Hsl);

public type Rgb is { public r: UInt8, public g: UInt8, public b: UInt8 };
public type Hsl is { public h: Float, public s: Float, public l: Float };
public type Lab is { public l: Float, public a: Float, public b: Float };

public type ColorProfile is NoColor | Base16 | Ansi256 | TrueColor;
```

- Разбор hex-цветов реализован в `Rgb.from_hex(hex: &Text) -> Maybe<Rgb>` (плюс вспомогательная `core.term.style.color_utils.hex(h: Text) -> Color`).
- Перцептивная адаптация цвета использует `Rgb.to_lab()`, `Rgb.to_hsl()`, `Hsl.to_rgb()`, `adapt_color(color, profile)`, `darken`, `lighten`, `lerp_color` и `gradient`.

### Битовое поле `Modifier` (`core.term.style.modifier`) {#modifier-bitfield-core-term-style-modifier}

`Modifier` — это запись битового поля `UInt16` с SGR-константами в `UPPERCASE` и операциями над множествами (`union`, `intersection`, `difference`, `symmetric_difference`, `contains`, `is_empty`, `insert`, `remove`):

```verum
public type Modifier is {
    bits: UInt16,
};

implement Modifier {
    public const NONE:              Modifier = Modifier { bits: 0 };
    public const BOLD:              Modifier = Modifier { bits: 1 << 0 };
    public const DIM:               Modifier = Modifier { bits: 1 << 1 };
    public const ITALIC:            Modifier = Modifier { bits: 1 << 2 };
    public const UNDERLINED:        Modifier = Modifier { bits: 1 << 3 };
    public const SLOW_BLINK:        Modifier = Modifier { bits: 1 << 4 };
    public const RAPID_BLINK:       Modifier = Modifier { bits: 1 << 5 };
    public const REVERSED:          Modifier = Modifier { bits: 1 << 6 };
    public const HIDDEN:            Modifier = Modifier { bits: 1 << 7 };
    public const CROSSED_OUT:       Modifier = Modifier { bits: 1 << 8 };
    public const OVERLINED:         Modifier = Modifier { bits: 1 << 9 };
    public const DOUBLE_UNDERLINED: Modifier = Modifier { bits: 1 << 10 };
    public const CURLY_UNDERLINED:  Modifier = Modifier { bits: 1 << 11 };
}
```

### `Style` и `Theme` {#style-and-theme}

`Style` отслеживает одновременно `add_modifier` и `sub_modifier`, чтобы патчи стилей могли как включать, так и сбрасывать атрибуты:

```verum
mount core.term.style.{Style, Color, Rgb, Theme};

fn build_styles() {
    let accent = Style.new()
        .fg(Color.Red)
        .bg(Color.TrueColor(Rgb.new(10, 10, 30)))
        .bold()
        .underlined()
        .not_italic();

    let theme = Theme.dark();
    let _primary = theme.role(&"primary");
    let _ = accent;
}
```

Используйте `Theme.dark()`, `Theme.light()` или `Theme.auto_detect(bg_color: Maybe<Rgb>)`.

---

## Уровень 3 — Рендеринг (`core.term.render`) {#layer-3-rendering-core-term-render}

`Buffer` хранит ячейки терминала с отслеживанием продолжения графем двойной ширины. Слияние буферов сохраняет как ведущую ячейку, так и ячейку продолжения, если они помещаются в целевой прямоугольник:

```verum
mount core.term.render.buffer.{Buffer};
mount core.term.layout.rect.{Rect};
mount core.term.style.style.{Style};
mount core.term.style.color.{Color};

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

- `Buffer.set_string` автоматически записывает многостолбцовые графемы и ячейки продолжения и возвращает следующий столбец. Проверяйте `in_bounds(x, y)` перед индексацией недоверенных координат.
- `Frame` предоставляет `size() -> Rect`, `width()`, `height()`, `render_widget(&mut self, widget: &(dyn Widget), area: Rect)`, `render_stateful_widget<W: StatefulWidget>(&mut self, widget: W, area: Rect, state: &mut W.State)`, `buffer_mut(&mut self) -> &mut Buffer` и `set_cursor(x, y)`.
- `Viewport` выбирает `Fullscreen`, `Inline { height }` или `Fixed { area }`. `Terminal.new()` открывает терминал, а `draw` вычисляет разницу нового кадра с передним буфером, оборачивая вывод в синхронизированный режим (Mode 2026: `begin_sync()` / `end_sync()`).

---

## Уровень 4 — Компоновка (`core.term.layout`) {#layer-4-layout-core-term-layout}

Три взаимодополняющих движка компоновки работают поверх `Rect` (`Rect.new(x, y, width, height)`, `width()`, `height()`, `area()`, `inner(margin)`, `centered(w, h)`, `split_horizontal(at)`, `split_vertical(at)`):

| Движок | Типы и строители | Сценарий применения |
| --- | --- | --- |
| Решатель ограничений | `TermLayout.{horizontal, vertical}`, `LayoutConstraint` (`Length`, `Min`, `Max`, `Percentage`, `Ratio`, `Fill(weight)`), `Direction`, `Flex`, `Margin` | Классические шапка/тело/подвал и пропорциональные разбиения |
| Flexbox | `FlexLayout.{row, column}`, `.wrap`, `.justify`, `.align_items`, `.align_content`, `.gap`, `.compute` | Перенос строк и выравнивание по CSS Flexbox Level 1 |
| Grid | `GridLayout.new(columns, rows)`, `GridTrack` (`Fixed`, `Fr`, `MinMax`, `Auto`), `.column_gap`, `.row_gap`, `.gap`, `.compute(&area)` -> `List<List<Rect>>` | Двумерные панели мониторинга и многопанельные макеты |

Сокращения, реэкспортируемые из `core.term`: `header_body_footer`, `sidebar_main`, `centered`, `equal_columns`, `equal_rows`.

---

## Уровень 5 — Виджеты (`core.term.widget`) {#layer-5-widgets-core-term-widget}

### Протоколы {#protocols}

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

Обратите внимание, что `Widget.render` заимствует `&self`, тогда как `StatefulWidget.render` поглощает `self` и пишет в `&mut Buffer` вместе с `&mut Self.State`. Внутри `Model.view(&self, frame: &mut Frame)` вызывайте `frame.render_widget(&widget, area)` для виджетов без состояния и `frame.render_stateful_widget(widget, area, &mut state)` для виджетов с состоянием (или заимствуйте базовую сетку ячеек через `frame.buffer_mut()` при вызове пользовательских помощников рендеринга, таких как `TermSplit.render_divider`).

### Все 19 встроенных виджетов {#all-19-built-in-widgets}

19 структур виджетов и их типы состояния реэкспортируются как из `core.term.widget`, так и из `core.term` (с четырьмя короткими псевдонимами: `TextSpan as Span`, `TableRow as Row`, `TermGauge as Gauge`, `TermSplit as Split`; полные имена `TextSpan`, `TableRow`, `TermGauge` находятся в своих листовых подмодулях, а сопутствующие перечисления, такие как `CanvasMode`, — в `core.term.widget`):

| Виджет | Тип состояния | Ключевые строители и примечания |
| --- | --- | --- |
| `Block` | Без состояния | `Block.new().title(Text).title_alignment(Alignment).borders(Borders.ALL).border_type(BorderType.Rounded).border_style(Style).padding(Margin)` |
| `Paragraph` | Без состояния | `Paragraph.new().text(List<Line>).block(Block).alignment(Alignment).wrap(Wrap.WordWrap).scroll((x, y))`; строки строятся через `Line.raw(Text)` / `Line.styled(Text, Style)` / `Line.from(List<TextSpan>)` |
| `SelectableList` | `ListState` | `SelectableList.new(items).block(Block).highlight_style(Style).highlight_symbol(">> ")` |
| `Table` | `TableState` | `Table.new(rows, widths).header(TableRow).footer(TableRow).column_spacing(Int).highlight_style(Style).highlight_spacing(HighlightSpacing)` |
| `TextInput` | `TextInputState` | `TextInput.new().placeholder(Text).mask('*')` с выделением курсор/якорь и историей отмены/повтора |
| `TextArea` | `TextAreaState` | Многострочный редактор: `TextArea.new().block(Block).line_numbers(true).wrap(WrapMode.WordWrap).tab_width(4)` с `handle_key`, undo/redo, копированием/вырезанием/вставкой |
| `Dropdown<T>` | `DropdownState` | Выбор с поиском: `Dropdown.new(items, label_fn).placeholder(Text).searchable(true).max_visible(8)` с `DropdownState.handle_key(&dropdown, ke)` |
| `Split` (`TermSplit`) | `SplitState` | Изменяемый двухпанельный макет: `Split.horizontal()` / `Split.vertical()`, `.min_first(n).min_second(n).show_divider(true)`, `.layout(area, &state)` -> `(first, divider, second)`, `.render_divider(area, buf, &state)` |
| `Gauge` (`TermGauge`) | Без состояния | `TermGauge.new().ratio(0.72).label_text("72%").gauge_style(Style)` |
| `Tabs` | Без состояния | `Tabs.new(titles).select(index).divider("\|")` |
| `Scrollbar` | `ScrollbarState` | `Scrollbar.vertical()` / `Scrollbar.horizontal()`, `.thumb_style(Style).no_arrows()` |
| `Canvas` | Без состояния | `Canvas.new().mode(CanvasMode.Block).x_bounds(x0, x1).y_bounds(y0, y1).paint(shape)` |
| `Sparkline` | Без состояния | `Sparkline.new(values).max(100.0).style(Style)` |
| `BarChart` | Без состояния | `BarChart.new([BarGroup.new([Bar.new(3.0).label("mon")])]).bar_width(3).bar_gap(1)` |
| `Tree` | `TreeState` | `Tree.new(items)` поверх `List<TreeItem<T>>` с раскрытием и выбором по пути |
| `Menu` | `MenuState` | Вертикальное меню с `MenuItem.new(label).shortcut(text)`, `MenuItem.separator()`, `.submenu(...)` |
| `Dialog` | `DialogState` | `Dialog.new(body).title(title).buttons([DialogButton.new("Cancel"), DialogButton.new("Delete")]).width_percent(40)` |
| `Spinner` | `SpinnerState` | `Spinner.dots()` (или `Spinner.new(SpinnerFrames.dots())`), `.label_text(text).style(Style)` |
| `Notification` | Без состояния | `Notification.info(msg)` / `.warning(msg)` / `.error(msg)` / `.success(msg)`, `.title(t).width(40)` |

:::note{title="Устранение неоднозначности имён: TextSpan vs Span"}
В `core.term.widget.paragraph` строковый стилизованный фрагмент называется `TextSpan` (реэкспортируется как `Span` из `core.term.widget` и `core.term`). Поскольку `core.tracing.data.Span` разделяет короткое имя `Span`, при совместном использовании TUI-кода с модулями трассировки предпочитайте монтировать `TextSpan` из `core.term.widget.paragraph`.
:::

---

## Уровень 6 — Фреймворк приложений (`core.term.app`) {#layer-6-application-framework-core-term-app}

Уровень 6 реализует архитектуру Elm (TEA): `Model`, `Command<Msg>`, `Subscription<Msg>`, `run` / `run_async`, интерактивные запросы ввода и маркеры доступности OSC 133.

```verum
public type Model is protocol {
    type Msg;
    fn init(@noescape &self) -> Command<Self.Msg> { Command.Noop }
    fn update(@noescape &mut self, msg: Self.Msg) -> Command<Self.Msg>;
    fn view(@noescape &self, @noescape frame: &mut Frame);
    fn handle_event(@noescape &self, event: Event) -> Maybe<Self.Msg> { Maybe.None }
    fn subscriptions(@noescape &self) -> Subscription<Self.Msg> { Subscription.None }
    fn on_quit(@noescape &mut self) {}
};
```

- **Строители команд** (свободные функции в `core.term.app`): `none()`, `perform(f)`, `task(fut)`, `batch(cmds)`, `sequence(cmds)`, `tick(delay, f)`, `quit()`.
- **Строители подписок** (свободные функции в `core.term.app`, с псевдонимами там, где имена пересекаются с `Command`): `sub_none()`, `interval(period, f)`, `every(period, f)`, `once(delay, f)`, `sub_from_stream(stream)`, `sub_batch(subs)`.
- **Точки входа**:
  - `run<M: Model>(model: M) -> IoResult<()>` — синхронный вход, выполняющий кооперативный цикл опроса (очередь `AppPlan`, опрашиваемая через `noop_context()`, + синхронный `EventStream`).
  - `run_async<M: Model>(model: M) -> IoResult<()>` — обёртка `async fn`, делегирующая тому же синхронному циклу опроса (сейчас блокирует вызывающий поток без передачи управления внешнему исполнителю).

### Полный пример счётчика {#complete-counter-example}

```verum
mount core.io.{IoResult};
mount core.term.*;

type Counter is { count: Int };
type Msg is Increment | Decrement | Quit;

implement Model for Counter {
    type Msg = Msg;

    fn init(@noescape &self) -> Command<Msg> { none() }

    fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Msg.Increment => { self.count += 1; none() },
            Msg.Decrement => { self.count -= 1; none() },
            Msg.Quit      => quit(),
        }
    }

    fn view(&self, f: &mut Frame) {
        let area = f.size();
        let paragraph = Paragraph.new()
            .text([Line.raw(f"Count: {self.count}")])
            .block(Block.new().title(" counter ").borders(Borders.ALL));
        f.render_widget(&paragraph, area);
    }

    fn handle_event(&self, e: Event) -> Maybe<Msg> {
        match e {
            Event.Key(ke) => {
                let k: KeyEvent = ke;
                match k.code() {
                    KeyCode.Char('+') | KeyCode.Up     => Maybe.Some(Msg.Increment),
                    KeyCode.Char('-') | KeyCode.Down   => Maybe.Some(Msg.Decrement),
                    KeyCode.Char('q') | KeyCode.Escape => Maybe.Some(Msg.Quit),
                    _ => Maybe.None,
                }
            }
            _ => Maybe.None,
        }
    }
}

fn main() -> IoResult<()> {
    // Синхронный вход; внутри async main используйте `run_async(Counter { count: 0 }).await`.
    run(Counter { count: 0 })
}
```

### Интерактивные запросы ввода (вне TUI) {#interactive-prompts-non-tui}

Синхронные запросы в `core.term.app` считывают события клавиш из stdin (Up/Down или `k`/`j` циклически переключают варианты; Space переключает выбор в `multi_select`; Enter подтверждает; Escape отменяет, возвращая `Maybe.None` или пустой список; пустой список вариантов возвращается немедленно без открытия терминала):

```verum
mount core.term.app.{confirm, select, multi_select, input, password};

// confirm(message: Text)                         -> IoResult<Bool>
// select(message: Text, options: &List<Text>)    -> IoResult<Maybe<Int>>
// multi_select(message: Text, opts: &List<Text>) -> IoResult<List<Int>>
// input(message: Text)                           -> IoResult<Text>
// password(message: Text)                        -> IoResult<Text>
```

`core.shell.interactive` определяет отдельное семейство функций с пересекающимися именами и без обёртки `IoResult` — монтируйте в одной области видимости только одно семейство.

:::note{title="Многоэкранные приложения"}
`core.term.app` не содержит отдельного маршрутизатора экранов или виджета палитры команд; представляйте многоэкранную навигацию как тип-сумму в состоянии вашей `Model` и переключайтесь по нему внутри `update`, `view` и `handle_event`.
:::

### Семантические зоны OSC 133 (`core.term.app.accessibility`) {#osc-133-semantic-zones-core-term-app-accessibility}

`core.term.app` реэкспортирует `SemanticZone`, `Politeness` и `write_semantic_zone(writer: &mut (dyn EscapeWriter), zone: SemanticZone) -> IoResult<()>`. Четыре вспомогательных маркера находятся в `core.term.app.accessibility`:

| Помощник | Последовательность OSC 133 | Смысл |
| --- | --- | --- |
| `mark_prompt_start(writer)` | `OSC 133;A` | Начало приглашения (`SemanticZone.Prompt`) |
| `mark_command_input(writer)` | `OSC 133;B` | Начало ввода команды (`SemanticZone.CommandInput`) |
| `mark_command_output(writer)` | `OSC 133;C` | Начало вывода команды (`SemanticZone.CommandOutput`) |
| `mark_command_end(writer, exit_code)` | `OSC 133;D;<code>` | Завершение команды (`SemanticZone.CommandEnd { exit_code }`) |

`SemanticZone` также определяет `Region { role: Text, label: Text }` и `Live { politeness: Politeness }` (`Off`, `Polite`, `Assertive`).

---

## Статус {#status}

| Подмодуль | Статус | Набор тестов соответствия |
| --- | --- | --- |
| `core.term.raw.capabilities` | **complete** | [core-tests/term/raw/capabilities](https://github.com/verum-lang/verum/tree/main/core-tests/term/raw/capabilities) |
| `core.term.app.accessibility` | **complete** | [core-tests/term/app/accessibility](https://github.com/verum-lang/verum/tree/main/core-tests/term/app/accessibility) |
| `core.term.app.command` | **stable** | [core-tests/term/app/command](https://github.com/verum-lang/verum/tree/main/core-tests/term/app/command) |
| `core.term.raw.{clipboard, cursor, escape, mod}` | **partial** | [core-tests/term/raw](https://github.com/verum-lang/verum/tree/main/core-tests/term/raw) — буфер обмена OSC 52, все 12 генераторов ANSI-последовательностей курсора, константы escape-последовательностей и низкоуровневые типы терминала |
| `core.term.event` (`keys`, `mouse`, `parser`, `source`, `stream`, `types`) | **partial** | [core-tests/term/event](https://github.com/verum-lang/verum/tree/main/core-tests/term/event) |
| `core.term.style` (`color`, `color_utils`, `convert`, `hyperlink`, `modifier`, `profile`, `style`, `text_builder`, `theme`) | **partial** | [core-tests/term/style](https://github.com/verum-lang/verum/tree/main/core-tests/term/style) |
| `core.term.layout` (`constraint`, `rect`, `flex`, `grid`, `responsive`, `shortcuts`) | **partial** | [core-tests/term/layout](https://github.com/verum-lang/verum/tree/main/core-tests/term/layout) |
| `core.term.render` (`backend`, `buffer`, `cell`, `diff`, `frame`, `graphics`, `viewport`) | **partial** | [core-tests/term/render](https://github.com/verum-lang/verum/tree/main/core-tests/term/render) |
| `core.term.app.{app, prompt, subscription}` | **partial** | [core-tests/term/app](https://github.com/verum-lang/verum/tree/main/core-tests/term/app) — протокол `Model` архитектуры Elm, `AppMessage`, запросы ввода и подписки |
| `core.term.widget` (все виджеты плюс `protocol`: `barchart`, `block`, `canvas`, `dialog`, `dropdown`, `gauge`, `input`, `list`, `menu`, `notification`, `paragraph`, `protocol`, `scrollbar`, `sparkline`, `spinner`, `split`, `table`, `tabs`, `textarea`, `tree`) | **partial** | [core-tests/term/widget](https://github.com/verum-lang/verum/tree/main/core-tests/term/widget) |
| `core.term.raw.{screen, termios, wincon}` | **unverified** | Платформенные адаптеры ввода-вывода TTY/WinCon — требуют интерактивных терминальных фикстур |

## См. также {#see-also}

- [Обзор TUI и карта чтения](/ru/docs/stdlib/term/overview) — полное многостраничное руководство, концепции, рецепты и справочники API.
- [Справочник API — Фреймворк приложений](/ru/docs/stdlib/term/reference/api-app)
- [Справочник API — Виджеты](/ru/docs/stdlib/term/reference/api-widgets)
- [Сравнение с другими TUI-фреймворками](/ru/docs/stdlib/term/comparisons)
- [`core.async`](/ru/docs/stdlib/async) — асинхронные потоки и таймеры, лежащие в основе `Command` и `Subscription`.
- [`core.sys`](/ru/docs/stdlib/sys) — платформенные интерфейсы termios / WinCon под Уровнем 0.
