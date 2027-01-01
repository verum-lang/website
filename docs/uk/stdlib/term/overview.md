---
sidebar_position: 1
title: Огляд
description: TUI-фреймворк Verum — сім рівнів від сирого термінала до середовища виконання застосунку.
locale: "uk"
canonicalId: "stdlib/term/overview"
canonicalSha256: "a289fa7745a6780b"
slug: "/uk/docs/stdlib/term/overview"
status: partial
status_detail: "Тести відповідності в інтерпретаторі проходять у core-tests/term: raw/capabilities та app/accessibility мають статус complete, app/command має статус stable, а raw/{clipboard, escape, mod}, усі підмодулі style/*, усі підмодулі event/* (keys, mouse, parser, source, stream, types), усі підмодулі layout/*, render/{buffer, cell, frame, viewport}, app/{prompt, subscription} і набори віджетів (включно з частковим покриттям widget/canvas) мають часткове покриття (partial); render/{diff, graphics} залишаються зі статусом unverified."
---

# `core.term` — фреймворк термінала / TUI {#core-term-terminal-tui-framework}

TUI-фреймворк Verum побудований як семишаровий стек. Кожен шар є самодостатнім:
використовуйте сирий режим для оболонки, рушій рендерингу для сценарного виводу
або повний фреймворк застосунків для інтерактивної програми.

```mermaid
flowchart TB
    L6["Шар 6 — Фреймворк застосунків<br/>Model · Update · View · Subscriptions · Commands"]
    L5["Шар 5 — Бібліотека віджетів<br/>Block · Paragraph · SelectableList · Table · Tree · Canvas · …"]
    L4["Шар 4 — Рушій розмітки<br/>Rect · Constraint · Flex · Grid · Responsive"]
    L3["Шар 3 — Рушій рендерингу<br/>Cell · Buffer · Frame · Diff · Viewport"]
    L2["Шар 2 — Стиль і колір<br/>Color · Rgb · Hsl · Style · Theme · Modifier"]
    L1["Шар 1 — Система подій<br/>Event · Key · Mouse · Resize · Paste · Focus"]
    L0["Шар 0 — Сирий термінальний ввід-вивід<br/>termios / WinCon · escape-послідовності · можливості"]
    L6 --> L5 --> L4 --> L3 --> L2 --> L1 --> L0
```

## Що робить його придатним для промислового використання {#what-makes-it-production-grade}

| Область | Verum `core.term` |
|---|---|
| **Асинхронність** | `Command.Async(Heap<dyn AppFuture<Msg>>)` і `Subscription` (`Interval`, `Every`, `Once`, `StreamSub`, `Batch`) кооперативно виконуються по кроках у циклі застосунку поруч із термінальним вводом. |
| **Скасування** | При `Command.Quit` або `Ctrl+C` опитування активних планів команд і підписок припиняється, запускається `model.on_quit()`, `Terminal.restore()` відновлює курсор, альтернативний екран і сирий режим, а незавершені плани звільняються при поверненні з циклу. |
| **Юнікод** | Курсор і ширина за кластерами графем (апроксимація UAX #11 / UAX #29 / UTS #51) — підтримуються широкі символи CJK, комбінувальні знаки, ZWJ-послідовності, перевизначення VS15/VS16 і прапори регіональних індикаторів. |
| **Розмітка** | `TermLayout` (`LayoutConstraint`), CSS Flexbox Level 1 (`FlexLayout`) і CSS Grid Level 1 (`GridLayout`), а також готові шаблони й контрольні точки ширини. |
| **Стилі** | Перцептивне адаптивне зменшення глибини кольору на основі CIELAB; перехід TrueColor → 256 → 16 без помітного спотворення. |
| **Графіка** | Kitty, Sixel, iTerm2 і резервний режим Брайля — автоматичне визначення через `TermCapabilities`. |
| **Диференціальний рендеринг** | Подвійна буферизація, швидкий пропуск незмінених рядків, мінімізація переміщень курсора, синхронізований вивід (режим 2026). |
| **Миша / вставка / фокус** | Розширений протокол миші SGR, події фокусу (режим 1004), декодування вставки OSC 52 та `RawTerminal.set_bracketed_paste(Bool)` (перемикач режиму 2004; обрамлення CSI `200~`/`201~` ще не розбирається в `InputParser`). |
| **Буфер обміну** | Читання й запис через OSC 52, вбудовані в `core.term.raw.clipboard`. |
| **Доступність** | Семантичні зони OSC 133 (`Prompt` / `CommandInput` / `CommandOutput` / `CommandEnd` / `Region` / `Live`). |

## Вибір шару термінала {#choosing-a-terminal-layer}

| Потреба | Шар і модуль | Основний API |
| --- | --- | --- |
| Повноцінний інтерактивний TUI-застосунок із циклом стану в стилі Elm і асинхронними командами | Шар 6 — `core.term.app` | `Model`, `Command`, `Subscription`, `run`, `none`, `quit` |
| Повторно використовувані UI-компоненти (рамки, абзаци, таблиці, списки, дерева, вкладки) | Шар 5 — `core.term.widget` | `Widget`, `Block`, `Paragraph`, `Table`, `SelectableList`, `Tree` |
| Адаптивне розбиття областей: блокове, Flexbox і Grid | Шар 4 — `core.term.layout` | `Rect`, `TermLayout`, `LayoutConstraint`, `FlexLayout`, `GridLayout` |
| Позаекранні буфери комірок без термінала та диференціальний рендеринг | Шар 3 — `core.term.render` | `Cell`, `Buffer`, `Frame`, `Viewport` |
| Перцептивне зменшення глибини кольору, теми й перевірки безпеки гіперпосилань OSC-8 | Шар 2 — `core.term.style` | `Color`, `Rgb`, `Hsl`, `Style`, `Theme`, `is_safe_uri_for_osc` |
| Розбір подій клавіатури, миші SGR, фокусу та вставки | Шар 1 — `core.term.event` | `Event`, `KeyEvent`, `KeyCode`, `MouseEvent`, `InputParser` |
| Сире керування TTY, будівники escape-послідовностей ANSI/OSC, буфер обміну, визначення можливостей | Шар 0 — `core.term.raw` | `RawTerminal`, `EscapeWriter`, `TermCapabilities`, `build_csi`, `build_osc` |

## Швидкий старт {#quick-start}

### Чистий позаекранний рендеринг віджетів (запускається без TTY) {#pure-term-render}

Виконайте рендеринг віджета `Block` із рамкою в буфер `Buffer` у пам’яті без термінального вводу-виводу:

```verum
mount core.term.layout.Rect;
mount core.term.render.Buffer;
mount core.term.widget.{Widget, Block, Borders};

fn main() {
    let area = Rect.new(0, 0, 24, 5);
    let mut buf = Buffer.new(area.width(), area.height());
    let block = Block.new().title("Verum TUI").borders(Borders.ALL);
    block.render(area, &mut buf);

    assert_eq(buf.width(), 24);
    assert_eq(buf.height(), 5);
}
```

### Інтерактивний застосунок в архітектурі Elm {#interactive-term-app}

```verum
mount core.io.IoResult;
mount core.term.*;

type Counter is {
    counter: Int,
};

type Msg is Increment | Decrement | Quit;

implement Model for Counter {
    type Msg = Msg;

    fn init(@noescape &self) -> Command<Msg> { none() }

    fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Msg.Increment => { self.counter = self.counter + 1; none() }
            Msg.Decrement => { self.counter = self.counter - 1; none() }
            Msg.Quit      => quit(),
        }
    }

    fn view(&self, frame: &mut Frame) {
        let title = f"Counter: {self.counter} — press ↑/↓ / q to quit";
        let block = Block.new().title(title).borders(Borders.ALL);
        frame.render_widget(&block, frame.size());
    }

    fn handle_event(&self, event: Event) -> Maybe<Msg> {
        match event {
            Event.Key(ke) => {
                let k: KeyEvent = ke;
                match k.code() {
                    KeyCode.Up                         => Maybe.Some(Msg.Increment),
                    KeyCode.Down                       => Maybe.Some(Msg.Decrement),
                    KeyCode.Char('q') | KeyCode.Escape => Maybe.Some(Msg.Quit),
                    _ => Maybe.None,
                }
            }
            _ => Maybe.None,
        }
    }
}

fn main() -> IoResult<()> {
    run(Counter { counter: 0 })
}
```

## Карта читання {#reading-map}

* **Концепції** — [архітектура](./concepts/architecture.md), [патерн Elm](./concepts/elm-pattern.md), [цикл подій](./concepts/event-loop.md), [рендеринг](./concepts/rendering.md), [розмітка](./concepts/layout-system.md).
* **Віджети** — [каталог усіх вбудованих віджетів](./widgets/overview.md) із мінімальними прикладами.
* **Посібники** — [асинхронні команди та підписки](./guides/async-commands.md), [стилізація й теми](./guides/styling-theming.md), [рецепти розмітки](./guides/layout-guide.md).
* **Приклади** — [лічильник](./examples/counter.md), [застосунок TODO](./examples/todo-app.md), [дашборд](./examples/dashboard.md).
* **Довідник** — повна поверхня API, впорядкована за шарами, у [розділі довідника](./reference/api-widgets.md).
* **Порівняння** — [як `core.term` виглядає порівняно з Ratatui, Textual, Ink і Bubble Tea](./comparisons.md).
