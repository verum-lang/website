---
sidebar_position: 6
title: "Порівняння"
description: "Як core.term виглядає у порівнянні з Ratatui, Textual, Ink та Bubble Tea."
status: partial
status_detail: "Порівняльний огляд архітектури core.term; 30 із 33 наборів у core-tests/term проходять в інтерпретаторі (raw/capabilities і app/accessibility — complete, app/command — stable, 18 із 19 віджетів — partial), тоді як render/{diff, graphics} та widget/canvas залишаються неперевіреними."
locale: "uk"
canonicalId: "stdlib/term/comparisons"
canonicalSha256: "f8786fb9d7fc8d98"
slug: "/uk/docs/stdlib/term/comparisons"
---

# Порівняння з іншими TUI-фреймворками {#comparison-with-other-tui-frameworks}

Стек TUI у Verum спирається на усталені термінальні фреймворки, водночас
безпосередньо інтегруючись з асинхронним середовищем виконання Verum,
моделлю пам'яті CBGR і системою протоколів.

## Швидкий старт {#quick-start}

Випробуйте мінімальний перехід `update` у TEA разом з автономним знімком `Buffer` без підключення до живого TTY:

```verum
mount core.term.app.command.{Command, none, quit};
mount core.term.layout.{Rect};
mount core.term.render.{Buffer};

type Msg is Inc | Quit;
type Counter is { count: Int };

implement Counter {
    fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Msg.Inc => { self.count += 1; none() }
            Msg.Quit => quit(),
        }
    }
}

fn main() {
    let mut app = Counter { count: 0 };
    assert(app.update(Msg.Inc).is_noop());
    assert(!app.update(Msg.Quit).is_noop());
    let buf = Buffer.from_rect(Rect.new(0, 0, 24, 6));
    assert_eq(app.count, 1);
    assert_eq(buf.width(), 24);
    print(f"term comparisons ok: count={app.count}");
}
```

## Короткий огляд {#at-a-glance}

| Аспект | Verum `core.term` | Ratatui (Rust) | Textual (Python) | Ink (Node) | Bubble Tea (Go) |
| --- | --- | --- | --- | --- | --- |
| Архітектура | TEA — Elm | Immediate | Реактивна / CSS | React + хуки | TEA — Elm |
| Рендеринг | Подвійна буферизація + diff + пропуск рядків + синхронізований вивід | Подвійна буферизація + diff | Diff + брудні регіони | VDOM diff | Подвійна буферизація + diff |
| Компонування | Constraint + **Flex** + **Grid** | Лише Constraint | CSS Grid / Flex | Yoga flex | Lip Gloss вручну |
| Віджети | 19 вбудованих | ~20 | ~40 | ~15 через Ink UI | Набір Bubbles (~15) |
| Асинхронність | `task(future)` нативно | `tokio` підключаєте самі | `async def`, нативно | async/await | `tea.Cmd` = `func() Msg` |
| Підписки | Першокласна `Subscription` | Вручну | Спостерігачі CSS, реактивні | `useEffect` | `tea.Sub` (замінено на `Cmd`) |
| Скасування | Структуроване, автоматичне | Вручну | Автоматичне | Вручну | Вручну |
| Unicode | З урахуванням графем; емодзі ZWJ, прапори | Через `unicode-width` | Повна | Повна | `runewidth` |
| Миша | SGR 1006 | SGR 1006 | SGR 1006 | SGR 1006 | SGR 1006 |
| Графіка | Kitty + Sixel + iTerm2 + резервний Брайль | Через сторонні пакети | Обмежена | Ні | Ні |
| Буфер обміну | Вбудований OSC 52 | Через сторонні пакети | Через `pyperclip` | `clipboardy` | `clipboard-go` |
| Доступність | Зони OSC 133 | Ні | Часткова | Ні | Ні |
| Колірний профіль | Автовизначення + зниження дискретизації в CIELAB | Автовизначення (RGB) | Змінні CSS | Лише Truecolor | Автовизначення |
| Тестування | Чистий `update`, знімки `Buffer` | Імітований термінал | Знімки `pytest` | `ink-testing-library` | Тестування моделей |

## У чому Verum кращий {#what-verum-does-better}

- **Графіка з коробки.** Kitty + Sixel + iTerm2 + резервний Брайль обираються автоматично з `TermCapabilities`.
- **Структурована асинхронність.** `task(fut)` приймає значення `AppFuture<Msg>`, які кооперативно виконуються по кроках усередині циклу UI поруч із планами `Subscription`; незавершені плани припиняють опитування й коректно звільняються при виході.
- **Перцепційна адаптація кольорів.** Відстань у просторі CIELAB забезпечує точне наближення в 16-колірних оболонках, де наївна відстань RGB дає зсув.
- **Повні Flex + Grid.** Поруч з обмеженнями `TermLayout`, Verum постачає CSS Flexbox Level 1 (`FlexLayout`) і CSS Grid Level 1 (`GridLayout`) з одиницями `Fr` і `MinMax`.
- **Строга типізація наскрізь.** `Command<Msg>` і `Subscription<Msg>` параметризовані типом `Msg` вашого застосунку замість нетипізованих корисних навантажень.

## Де Textual пропонує більше {#what-textual-does-better-today}

- **Декларативний CSS.** TCSS у Textual — це спеціалізована мова стилізації термінала. Комбінація `Theme` + конструктор `Style` у Verum досягає того самого стилювання явно в коді — див. [посібник зі стилізації та тем](./guides/styling-theming.md).
- **Більший каталог вбудованих віджетів.** Textual постачає понад 40 віджетів. Verum постачає 19 вбудованих віджетів; додаткові складені віджети (`DataTable`, `Switch`, `Markdown`, `DirectoryTree`) можна побудувати з наявних примітивів `Widget` / `StatefulWidget`.
- **Веб-розгортання.** Застосунки Textual можна запускати у браузері через `textual serve`. Браузерне розгортання для Verum TUI через WASM + xterm.js не реалізоване.

## У чому кращий Ink / стиль React {#what-ink-react-style-does-better}

- **Повторне використання компонентів.** Хуки React роблять стан окремого віджета легким для спільного використання між компонентами. `StatefulWidget` у Verum з асоційованим типом `State` є явним і статично типізованим, але багатослівнішим.

## Нотатки щодо міграції {#migration-notes}

- **З Ratatui.** Шар рендерингу (`Buffer`, `Frame`, `Widget`) відображається майже один-в-один (`Cell`, `set_string`, `set_style`, `get_mut`), тоді як Рівень 6 використовує TEA (`Model` / `update` / `view`) замість безпосереднього циклу подій.
- **З Bubble Tea.** Архітектура Elm переноситься напряму: `tea.Cmd` ↔ `Command<Msg>`, `tea.Sub` ↔ `Subscription<Msg>`, `tea.Model.Update` ↔ `Model.update`, `tea.Model.View` ↔ `Model.view`.
- **З Textual.** Реактивні атрибути стають явними переходами `Msg` в `update`. Правила CSS стають `Theme` + `Style` під час рендерингу. Спостерігачі таймерів стають вільними функціями підписок, такими як `interval(period, || Msg.Tick)` з `core.term.app`.

### Мінімальна модель TEA у Verum {#minimal-tea-model}

```verum
mount core.term.app.{Command, Model, none, quit};
mount core.term.render.Frame;

type CounterApp is { count: Int };
type CounterMsg is Inc | Quit;

implement Model for CounterApp {
    type Msg = CounterMsg;

    fn update(&mut self, msg: CounterMsg) -> Command<CounterMsg> {
        match msg {
            CounterMsg.Inc => { self.count = self.count + 1; none() }
            CounterMsg.Quit => quit(),
        }
    }

    fn view(&self, _frame: &mut Frame) {}
}
```
