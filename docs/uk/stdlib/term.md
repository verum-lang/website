---
sidebar_position: 4
title: term
description: "Семирівневий TUI-фреймворк — сирий термінальний ввід-вивід, події ANSI, адаптивні кольори та стилі, подвійно-буферизований рендеринг, компонування за обмеженнями/flex/сіткою, 19 віджетів і середовище виконання в архітектурі Elm."
status: partial
status_detail: "Тести відповідності в інтерпретаторі проходять у core-tests/term: raw/capabilities та app/accessibility мають статус complete, app/command має статус stable, а raw/{clipboard, cursor, escape, mod}, усі підмодулі style/*, усі підмодулі event/* (keys, mouse, parser, source, stream, types), усі підмодулі layout/*, усі підмодулі render/* (backend, buffer, cell, diff, frame, graphics, viewport), app/{app, prompt, subscription} і всі набори віджетів (включно з canvas та widget/protocol) мають часткове покриття в інтерпретаторі; ввід-вивід бекендів TTY/ОС (termios, wincon, screen) і нативний паритет AOT відстежуються окремо."
locale: "uk"
canonicalId: "stdlib/term"
canonicalSha256: "a5b1e0b0ad2939b2"
slug: "/uk/docs/stdlib/term"
---

# `core.term` — термінальний / TUI-фреймворк {#core-term-terminal-tui-framework}

`core.term` — це семирівнева підсистема терміналу та TUI мови Verum (**Рівень 5 — domain** у `core/rings.toml`). Кожен рівень є самодостатнім і відкриває протоколи, які споживає рівень вище, тож ви можете спуститися до сирого режиму Рівня 0 для утиліти CLI або побудувати повноцінний інтерактивний застосунок на Рівні 6.

```text
Рівень 6  Каркас застосунків      Model, run, run_async, Command, Subscription, запити вводу, зони OSC 133
Рівень 5  Бібліотека віджетів     19 віджетів (Block, Paragraph, SelectableList, Table, TextArea, Dropdown, Split, ...)
Рівень 4  Рушій компонування      Rect, LayoutConstraint, TermLayout, Flex, FlexLayout, GridLayout
Рівень 3  Рушій рендерингу        Cell, Buffer, Frame, flush_diff, Viewport, Terminal
Рівень 2  Стиль і колір           Color, Rgb, Hsl, Lab, Style, Theme, Modifier, ColorProfile
Рівень 1  Система подій           Event, KeyEvent, MouseEvent, ResizeEvent, InputParser, EventStream
Рівень 0  Сирий термінальний ввід-вивід  RawTerminal, TerminalMode, TerminalSize, EscapeWriter, TermCapabilities
```

## Вибір рівня `core.term` {#choosing-a-term-layer}

| Мета | Із чого почати | Ключові типи |
| --- | --- | --- |
| Повноцінний інтерактивний TUI-застосунок із циклом стану в стилі Elm | Рівень 6 (`core.term.app`) + Рівень 5 (`core.term.widget`) | `Model`, `run`, `Command`, `Subscription`, `Block`, `Table`, `TextArea` |
| Позаекранний розрахунок компонування, буфери комірок і тести дифінгу | Рівень 4 (`core.term.layout`) + Рівень 3 (`core.term.render`) | `Rect`, `TermLayout`, `FlexLayout`, `GridLayout`, `Buffer`, `flush_diff` |
| Стилізований вивід CLI, теми та перцептивна адаптація кольору | Рівень 2 (`core.term.style`) | `Color`, `Rgb`, `Style`, `Modifier`, `Theme`, `ColorProfile` |
| Низькорівневі керівні послідовності ANSI, сирий режим TTY або власний розбір вводу | Рівень 0 (`core.term.raw`) + Рівень 1 (`core.term.event`) | `RawTerminal`, `EscapeWriter`, `InputParser`, `Event` |

## Швидкий старт {#quick-start}

Розділіть прямокутник компонування, налаштуйте стиль атрибута комірки та запишіть текст у позаекранний `Buffer`, не потребуючи живого TTY:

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

## Рівень 0 — Сирий термінал (`core.term.raw`) {#layer-0-raw-terminal-core-term-raw}

`RawTerminal` — це протокол, що розширює `Read + Write` і реалізується типами `PosixTerminal` (Linux/macOS) та `WindowsTerminal` (Windows). `Terminal.backend_mut()` позичає активний бекенд ексклюзивно.

- У Windows конструювання `WindowsTerminal` запитує консольні режими stdin/stdout і повертає `StreamError`, якщо будь-який із дескрипторів переспрямовано; буферизований запис відновлюється з першого непідтвердженого байта після часткового скидання буфера (flush).
- У Linux та macOS `core.term.raw.get_terminal_size(fd)` зчитує сітку вікна (повертаючи `Maybe.None` для нульових піксельних розмірів і `StreamError`, якщо операція не підтримується).
- `core.term.raw.screen.query_cursor_position(fd)` надсилає DSR і повертає координати `(row, column)` з індексуванням із нуля (потребує сирого режиму; повертає `InvalidData` при некоректній відповіді або перевищенні таймауту 100 мс).
- `core.term.raw.query_background_color(fd)` надсилає OSC 11 і повертає `Maybe<QueryRgb>` (8-бітові поля `r`, `g`, `b`) за тим самим дедлайном, приймаючи термінатори BEL або ST.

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
    | All            // увесь екран                (CSI 2 J)
    | Purge          // екран + буфер прокрутки    (CSI 3 J)
    | AfterCursor    // від курсора до кінця       (CSI 0 J)
    | BeforeCursor   // від початку до курсора     (CSI 1 J)
    | CurrentLine    // поточний рядок             (CSI 2 K)
    | UntilNewLine;  // від курсора до кінця рядка (CSI 0 K)
```

| Протокол | Ключові операції |
| --- | --- |
| `RawTerminal` | `enable_raw_mode()`, `disable_raw_mode()`, `enter_alternate_screen()`, `leave_alternate_screen()`, `size() -> IoResult<TerminalSize>`, `is_tty() -> Bool`, `set_mouse_capture(Bool)`, `set_focus_events(Bool)`, `set_bracketed_paste(Bool)`, `set_cursor_visible(Bool)`, `set_cursor_shape(CursorShape)` |
| `EscapeWriter` | `write_sequence(Text)`, `write_csi(List<Int>, Byte)`, `write_osc(Int, Text)`, `write_dcs(Text)`, `move_to(Int, Int)`, `clear(ClearMode)`, `begin_sync()`, `end_sync()` |

Кожен сетер режиму на `RawTerminal` приймає один параметр `Bool` замість окремих пар увімкнення/вимкнення. `EscapeWriter` приймає власні корисні навантаження `Text`/`List<Int>`, щоб бекенди могли безпечно буферизувати послідовності.

---

## Рівень 1 — Події (`core.term.event`) {#layer-1-events-core-term-event}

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
// Константи: Modifiers.NONE, .SHIFT, .CTRL, .ALT, .SUPER, .HYPER, .META
// Методи:    m.contains(flag) -> Bool, m.is_empty() -> Bool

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
// Методи: r.columns() -> Int, r.rows() -> Int
```

### Розбір і потокова передача подій {#parsing-and-streaming-events}

`InputParser` — це DFA-парсер ANSI/UTF-8 зі збереженням стану. Подавайте сирі байти за допомогою `feed(&mut self, data: &[Byte]) -> Int` (повертає кількість щойно розпізнаних подій) і вичерпуйте події через `next_event(&mut self) -> Maybe<Event>`:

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

- **`EventStream`**: синхронне джерело (`EventStream.stdin()`, `read()`, `try_read()`, `poll(...)`, `drain_pending()`, `reset()`).
- **`AsyncEventStream`**: асинхронне джерело (`AsyncEventStream.stdin()`, `next()`).

---

## Рівень 2 — Стиль і колір (`core.term.style`) {#layer-2-style-color-core-term-style}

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

- Розбір шістнадцяткових кольорів міститься на `Rgb.from_hex(hex: &Text) -> Maybe<Rgb>` (а також зручна функція `core.term.style.color_utils.hex(h: Text) -> Color`).
- Перцептивна адаптація кольору використовує `Rgb.to_lab()`, `Rgb.to_hsl()`, `Hsl.to_rgb()`, `adapt_color(color, profile)`, `darken`, `lighten`, `lerp_color` та `gradient`.

### Бітове поле `Modifier` (`core.term.style.modifier`) {#modifier-bitfield-core-term-style-modifier}

`Modifier` — це запис бітового поля `UInt16` із константами SGR у `UPPERCASE` та операціями над множинами (`union`, `intersection`, `difference`, `symmetric_difference`, `contains`, `is_empty`, `insert`, `remove`):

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

### `Style` і `Theme` {#style-and-theme}

`Style` відстежує як `add_modifier`, так і `sub_modifier`, щоб латки стилів могли і вмикати, і скидати атрибути:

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

Використовуйте `Theme.dark()`, `Theme.light()` або `Theme.auto_detect(bg_color: Maybe<Rgb>)`.

---

## Рівень 3 — Рендеринг (`core.term.render`) {#layer-3-rendering-core-term-render}

`Buffer` зберігає комірки термінала з відстеженням продовжень графем подвійної ширини. Об’єднання буферів зберігає як провідні комірки, так і комірки продовження, коли вони вміщуються в цільовий прямокутник:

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

- `Buffer.set_string` автоматично записує багатостовпчикові графеми та комірки продовження і повертає наступний стовпець. Перевіряйте `in_bounds(x, y)` перед індексуванням недовірених координат.
- `Frame` надає `size() -> Rect`, `width()`, `height()`, `render_widget(&mut self, widget: &(dyn Widget), area: Rect)`, `render_stateful_widget<W: StatefulWidget>(&mut self, widget: W, area: Rect, state: &mut W.State)`, `buffer_mut(&mut self) -> &mut Buffer` і `set_cursor(x, y)`.
- `Viewport` обирає `Fullscreen`, `Inline { height }` або `Fixed { area }`. `Terminal.new()` відкриває термінал, а `draw` обчислює різницю нового кадру проти переднього буфера з обгортанням у синхронізований вивід (Mode 2026: `begin_sync()` / `end_sync()`).

---

## Рівень 4 — Компонування (`core.term.layout`) {#layer-4-layout-core-term-layout}

Три взаємодоповнювальні рушії компонування працюють поверх `Rect` (`Rect.new(x, y, width, height)`, `width()`, `height()`, `area()`, `inner(margin)`, `centered(w, h)`, `split_horizontal(at)`, `split_vertical(at)`):

| Рушій | Типи та будівники | Сценарій застосування |
| --- | --- | --- |
| Розв’язувач обмежень | `TermLayout.{horizontal, vertical}`, `LayoutConstraint` (`Length`, `Min`, `Max`, `Percentage`, `Ratio`, `Fill(weight)`), `Direction`, `Flex`, `Margin` | Класичні розбиття заголовок/тіло/підвал і пропорційні поділи |
| Flexbox | `FlexLayout.{row, column}`, `.wrap`, `.justify`, `.align_items`, `.align_content`, `.gap`, `.compute` | Перенесення та вирівнювання за CSS Flexbox Level 1 |
| Сітка | `GridLayout.new(columns, rows)`, `GridTrack` (`Fixed`, `Fr`, `MinMax`, `Auto`), `.column_gap`, `.row_gap`, `.gap`, `.compute(&area)` -> `List<List<Rect>>` | Двовимірні панелі приладів і багатопанельні макети |

Скорочення, реекспортовані з `core.term`: `header_body_footer`, `sidebar_main`, `centered`, `equal_columns`, `equal_rows`.

---

## Рівень 5 — Віджети (`core.term.widget`) {#layer-5-widgets-core-term-widget}

### Протоколи {#protocols}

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

Зверніть увагу, що `Widget.render` позичає `&self`, тоді як `StatefulWidget.render` споживає `self` і записує в `&mut Buffer` разом із `&mut Self.State`. Усередині `Model.view(&self, frame: &mut Frame)` викликайте `frame.render_widget(&widget, area)` для віджетів без стану та `frame.render_stateful_widget(widget, area, &mut state)` для віджетів зі станом (або позичайте опорну сітку комірок через `frame.buffer_mut()` під час виклику власних допоміжних функцій рендерингу, таких як `TermSplit.render_divider`).

### Усі 19 вбудованих віджетів {#all-19-built-in-widgets}

Усі 19 структур віджетів та їхні типи стану реекспортовані як із `core.term.widget`, так і з `core.term` (із чотирма короткими псевдонімами: `TextSpan as Span`, `TableRow as Row`, `TermGauge as Gauge`, `TermSplit as Split`; повні імена `TextSpan`, `TableRow`, `TermGauge` містяться у своїх листових підмодулях, а супутні переліки, такі як `CanvasMode`, — у `core.term.widget`):

| Віджет | Тип стану | Ключові будівники та примітки |
| --- | --- | --- |
| `Block` | Без стану | `Block.new().title(Text).title_alignment(Alignment).borders(Borders.ALL).border_type(BorderType.Rounded).border_style(Style).padding(Margin)` |
| `Paragraph` | Без стану | `Paragraph.new().text(List<Line>).block(Block).alignment(Alignment).wrap(Wrap.WordWrap).scroll((x, y))`; рядки будуються через `Line.raw(Text)` / `Line.styled(Text, Style)` / `Line.from(List<TextSpan>)` |
| `SelectableList` | `ListState` | `SelectableList.new(items).block(Block).highlight_style(Style).highlight_symbol(">> ")` |
| `Table` | `TableState` | `Table.new(rows, widths).header(TableRow).footer(TableRow).column_spacing(Int).highlight_style(Style).highlight_spacing(HighlightSpacing)` |
| `TextInput` | `TextInputState` | `TextInput.new().placeholder(Text).mask('*')` із виділенням курсора/якоря та історією скасування/повтору |
| `TextArea` | `TextAreaState` | Багаторядковий редактор: `TextArea.new().block(Block).line_numbers(true).wrap(WrapMode.WordWrap).tab_width(4)` із `handle_key`, скасуванням/повтором, копіюванням/вирізанням/вставленням |
| `Dropdown<T>` | `DropdownState` | Випадний список із пошуком: `Dropdown.new(items, label_fn).placeholder(Text).searchable(true).max_visible(8)` із `DropdownState.handle_key(&dropdown, ke)` |
| `Split` (`TermSplit`) | `SplitState` | Двопанельний макет зі змінюваним розміром: `Split.horizontal()` / `Split.vertical()`, `.min_first(n).min_second(n).show_divider(true)`, `.layout(area, &state)` -> `(first, divider, second)`, `.render_divider(area, buf, &state)` |
| `Gauge` (`TermGauge`) | Без стану | `TermGauge.new().ratio(0.72).label_text("72%").gauge_style(Style)` |
| `Tabs` | Без стану | `Tabs.new(titles).select(index).divider("\|")` |
| `Scrollbar` | `ScrollbarState` | `Scrollbar.vertical()` / `Scrollbar.horizontal()`, `.thumb_style(Style).no_arrows()` |
| `Canvas` | Без стану | `Canvas.new().mode(CanvasMode.Block).x_bounds(x0, x1).y_bounds(y0, y1).paint(shape)` |
| `Sparkline` | Без стану | `Sparkline.new(values).max(100.0).style(Style)` |
| `BarChart` | Без стану | `BarChart.new([BarGroup.new([Bar.new(3.0).label("mon")])]).bar_width(3).bar_gap(1)` |
| `Tree` | `TreeState` | `Tree.new(items)` поверх `List<TreeItem<T>>` із розгортанням/виділенням за шляхом |
| `Menu` | `MenuState` | Вертикальне меню з `MenuItem.new(label).shortcut(text)`, `MenuItem.separator()`, `.submenu(...)` |
| `Dialog` | `DialogState` | `Dialog.new(body).title(title).buttons([DialogButton.new("Cancel"), DialogButton.new("Delete")]).width_percent(40)` |
| `Spinner` | `SpinnerState` | `Spinner.dots()` (або `Spinner.new(SpinnerFrames.dots())`), `.label_text(text).style(Style)` |
| `Notification` | Без стану | `Notification.info(msg)` / `.warning(msg)` / `.error(msg)` / `.success(msg)`, `.title(t).width(40)` |

:::note{title="Усунення неоднозначності імен: TextSpan проти Span"}
У `core.term.widget.paragraph` тип вбудованого стилізованого фрагмента має назву `TextSpan` (реекспортований як `Span` модулями `core.term.widget` і `core.term`). Оскільки `core.tracing.data.Span` також має коротке ім’я `Span`, підключайте `TextSpan` із `core.term.widget.paragraph`, коли поєднуєте код TUI з модулями трасування.
:::

---

## Рівень 6 — Каркас застосунків (`core.term.app`) {#layer-6-application-framework-core-term-app}

Рівень 6 реалізує архітектуру Elm (TEA): `Model`, `Command<Msg>`, `Subscription<Msg>`, `run` / `run_async`, інтерактивні запити вводу та маркери доступності OSC 133.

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

- **Будівники команд** (вільні функції в `core.term.app`): `none()`, `perform(f)`, `task(fut)`, `batch(cmds)`, `sequence(cmds)`, `tick(delay, f)`, `quit()`.
- **Будівники підписок** (вільні функції в `core.term.app`, із псевдонімами там, де імена збігаються з `Command`): `sub_none()`, `interval(period, f)`, `every(period, f)`, `once(delay, f)`, `sub_from_stream(stream)`, `sub_batch(subs)`.
- **Точки входу:**
  - `run<M: Model>(model: M) -> IoResult<()>` — синхронна точка входу, що виконує кооперативний цикл опитування (черга `AppPlan`, яка опитується за допомогою `noop_context()` + синхронний `EventStream`).
  - `run_async<M: Model>(model: M) -> IoResult<()>` — обгортка `async fn`, що делегує виконання тому самому синхронному циклу опитування (наразі блокує потік виклику без передачі керування зовнішньому виконавцю).

### Повний приклад лічильника {#complete-counter-example}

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
    // Синхронний вхід; усередині async main використовуйте `run_async(Counter { count: 0 }).await`.
    run(Counter { count: 0 })
}
```

### Інтерактивні запити вводу (поза TUI) {#interactive-prompts-non-tui}

Синхронні запити вводу в `core.term.app` зчитують клавіатурні події зі stdin (Up/Down або `k`/`j` циклічно перемикають варіанти; Space перемикає вибір у `multi_select`; Enter підтверджує; Escape скасовує з поверненням `Maybe.None` або порожнього списку; порожні списки варіантів повертаються негайно без відкриття термінала):

```verum
mount core.term.app.{confirm, select, multi_select, input, password};

// confirm(message: Text)                         -> IoResult<Bool>
// select(message: Text, options: &List<Text>)    -> IoResult<Maybe<Int>>
// multi_select(message: Text, opts: &List<Text>) -> IoResult<List<Int>>
// input(message: Text)                           -> IoResult<Text>
// password(message: Text)                        -> IoResult<Text>
```

`core.shell.interactive` визначає окреме сімейство зі збіжними іменами та без обгортки `IoResult` — підключайте лише одне сімейство в одній області видимості.

:::note{title="Багатоекранні застосунки"}
`core.term.app` не постачає окремого маршрутизатора екранів чи віджета палітри команд; подавайте багатоекранну навігацію як тип-суму у вашому стані `Model` і перемикайтеся за ним усередині `update`, `view` і `handle_event`.
:::

### Семантичні зони OSC 133 (`core.term.app.accessibility`) {#osc-133-semantic-zones-core-term-app-accessibility}

`core.term.app` реекспортує `SemanticZone`, `Politeness` та `write_semantic_zone(writer: &mut (dyn EscapeWriter), zone: SemanticZone) -> IoResult<()>`. Чотири зручні маркери містяться в `core.term.app.accessibility`:

| Помічник | Послідовність OSC 133 | Значення |
| --- | --- | --- |
| `mark_prompt_start(writer)` | `OSC 133;A` | Початок запрошення (`SemanticZone.Prompt`) |
| `mark_command_input(writer)` | `OSC 133;B` | Початок вводу команди (`SemanticZone.CommandInput`) |
| `mark_command_output(writer)` | `OSC 133;C` | Початок виводу команди (`SemanticZone.CommandOutput`) |
| `mark_command_end(writer, exit_code)` | `OSC 133;D;<code>` | Завершення команди (`SemanticZone.CommandEnd { exit_code }`) |

`SemanticZone` також визначає `Region { role: Text, label: Text }` і `Live { politeness: Politeness }` (`Off`, `Polite`, `Assertive`).

---

## Статус {#status}

| Підмодуль | Статус | Набір відповідності |
| --- | --- | --- |
| `core.term.raw.capabilities` | **complete** | [core-tests/term/raw/capabilities](https://github.com/verum-lang/verum/tree/main/core-tests/term/raw/capabilities) |
| `core.term.app.accessibility` | **complete** | [core-tests/term/app/accessibility](https://github.com/verum-lang/verum/tree/main/core-tests/term/app/accessibility) |
| `core.term.app.command` | **stable** | [core-tests/term/app/command](https://github.com/verum-lang/verum/tree/main/core-tests/term/app/command) |
| `core.term.raw.{clipboard, cursor, escape, mod}` | **partial** | [core-tests/term/raw](https://github.com/verum-lang/verum/tree/main/core-tests/term/raw) — буфер обміну OSC 52, усі 12 генераторів ANSI-послідовностей курсора, константи escape-послідовностей і низькорівневі типи термінала |
| `core.term.event` (`keys`, `mouse`, `parser`, `source`, `stream`, `types`) | **partial** | [core-tests/term/event](https://github.com/verum-lang/verum/tree/main/core-tests/term/event) |
| `core.term.style` (`color`, `color_utils`, `convert`, `hyperlink`, `modifier`, `profile`, `style`, `text_builder`, `theme`) | **partial** | [core-tests/term/style](https://github.com/verum-lang/verum/tree/main/core-tests/term/style) |
| `core.term.layout` (`constraint`, `rect`, `flex`, `grid`, `responsive`, `shortcuts`) | **partial** | [core-tests/term/layout](https://github.com/verum-lang/verum/tree/main/core-tests/term/layout) |
| `core.term.render` (`backend`, `buffer`, `cell`, `diff`, `frame`, `graphics`, `viewport`) | **partial** | [core-tests/term/render](https://github.com/verum-lang/verum/tree/main/core-tests/term/render) |
| `core.term.app.{app, prompt, subscription}` | **partial** | [core-tests/term/app](https://github.com/verum-lang/verum/tree/main/core-tests/term/app) — протокол `Model` архітектури Elm, `AppMessage`, запити введення та підписки |
| `core.term.widget` (усі віджети плюс `protocol`: `barchart`, `block`, `canvas`, `dialog`, `dropdown`, `gauge`, `input`, `list`, `menu`, `notification`, `paragraph`, `protocol`, `scrollbar`, `sparkline`, `spinner`, `split`, `table`, `tabs`, `textarea`, `tree`) | **partial** | [core-tests/term/widget](https://github.com/verum-lang/verum/tree/main/core-tests/term/widget) |
| `core.term.raw.{screen, termios, wincon}` | **unverified** | Платформні адаптери вводу-виводу TTY/WinCon — потребують інтерактивних термінальних фікстур |

## Див. також {#see-also}

- [Огляд і мапа читання TUI](/uk/docs/stdlib/term/overview) — повний багатосторінковий посібник, концепції, рецепти та довідники API.
- [Довідник API — Каркас застосунків](/uk/docs/stdlib/term/reference/api-app)
- [Довідник API — Віджети](/uk/docs/stdlib/term/reference/api-widgets)
- [Порівняння з іншими TUI-фреймворками](/uk/docs/stdlib/term/comparisons)
- [`core.async`](/uk/docs/stdlib/async) — асинхронні потоки та таймери, що підтримують `Command` і `Subscription`.
- [`core.sys`](/uk/docs/stdlib/sys) — платформні інтерфейси termios / WinCon під Рівнем 0.
