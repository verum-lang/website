---
sidebar_position: 1
title: Огляд
description: TUI-фреймворк Verum — сім рівнів від сирого термінала до середовища виконання застосунку.
locale: "uk"
canonicalId: "stdlib/term/overview"
canonicalSha256: "b47b5fafedaaa7d9"
slug: "/uk/docs/stdlib/term/overview"
---

# `core.term` — термінальний / TUI-фреймворк {#core-term-terminal-tui-framework}

TUI-фреймворк Verum — це семишаровий стек. Кожен рівень є самодостатнім:
використовуйте сирий режим для оболонки, рушій рендерингу для
скриптованого виводу або повний фреймворк застосунків для інтерактивної
програми.

```mermaid
flowchart TB
    L6["Рівень 6 — Фреймворк застосунків<br/>Model · Update · View · Subscriptions · Commands"]
    L5["Рівень 5 — Бібліотека віджетів<br/>Block · Paragraph · List · Table · Tree · Canvas · …"]
    L4["Рівень 4 — Рушій розмітки<br/>Rect · Constraint · Flex · Grid · Responsive"]
    L3["Рівень 3 — Рушій рендерингу<br/>Cell · Buffer · Frame · Diff · Viewport"]
    L2["Рівень 2 — Стиль і колір<br/>Color · Rgb · Hsl · Style · Theme · Modifier"]
    L1["Рівень 1 — Система подій<br/>Event · Key · Mouse · Resize · Paste · Focus"]
    L0["Рівень 0 — Сирий термінальний ввід-вивід<br/>termios · escape-послідовності · можливості"]
    L6 --> L5 --> L4 --> L3 --> L2 --> L1 --> L0
```

## Що робить його готовим до промислової експлуатації {#what-makes-it-production-grade}

| Область | `core.term` у Verum |
|---|---|
| **Асинхронність** | Першокласна підтримка: `Command.Async(Future)` потрапляє безпосередньо в середовище виконання через `core.async`. Підписки виконуються як відокремлені завдання. |
| **Скасування** | Кожне породжене завдання відстежує `CancellationToken`; очищення при `Quit` відбувається автоматично. |
| **Unicode** | Курсор і ширина на рівні графемних кластерів (апроксимація UAX #29 + UTS #51) — ZWJ-емодзі, модифікатори тону шкіри та прапори відображаються коректно. |
| **Розмітка** | CSS Flexbox Level 1 (`flex-grow`/`shrink`/`basis`) і CSS Grid Level 1, а не лише `Constraint`. |
| **Стиль** | Перцептивне адаптивне масштабування кольорів у просторі CIELAB; TrueColor → 256 → 16 без помітного спотворення. |
| **Графіка** | Kitty, Sixel, iTerm2 та резервний режим Брайля — автоматичне визначення за `TermCapabilities`. |
| **Диференційний рендеринг** | Подвійна буферизація, швидке пропускання незмінених рядків, мінімізація переміщень курсора, синхронізований вивід (Mode 2026). |
| **Миша / вставка / фокус** | Розширена миша SGR, вставка в дужках (Mode 2004), події фокуса (Mode 1004). |
| **Буфер обміну** | Читання й запис через OSC 52, вбудовано в `raw.clipboard`. |
| **Доступність** | Семантичні зони OSC 133 (Prompt / CommandInput / CommandOutput / CommandEnd / Live-регіони). |

## Швидкий старт {#quick-start}

```verum
mount core.term.app.*;
mount core.term.widget.*;

type Model is {
    counter: Int,
};

type Msg is Increment | Decrement;

implement Model for Model {
    type Msg = Msg;

    fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Increment => { self.counter = self.counter + 1; none() }
            Decrement => { self.counter = self.counter - 1; none() }
        }
    }

    fn view(&self, frame: &mut Frame) {
        let title = f"Counter: {self.counter} — press ↑/↓ / q to quit";
        let block = Block.new().title(title).borders(Borders.ALL);
        frame.render_widget(&block, frame.size());
    }

    fn handle_event(&self, event: Event) -> Maybe<Msg> {
        match event {
            Event.Key(ke) => match ke.code() {
                KeyCode.Up   => Some(Increment),
                KeyCode.Down => Some(Decrement),
                _ => None,
            },
            _ => None,
        }
    }
}

fn main() -> IoResult<()> {
    run(Model { counter: 0 })
}
```

## Мапа читання {#reading-map}

* **Концепції** — [архітектура](./concepts/architecture.md), [патерн Elm](./concepts/elm-pattern.md), [цикл подій](./concepts/event-loop.md), [рендеринг](./concepts/rendering.md), [розмітка](./concepts/layout-system.md).
* **Віджети** — [вказівник усіх вбудованих віджетів](./widgets/overview.md) з мінімальними прикладами.
* **Посібники** — [асинхронні команди й підписки](./guides/async-commands.md), [стилізація та теми](./guides/styling-theming.md), [рецепти розмітки](./guides/layout-guide.md).
* **Приклади** — [лічильник](./examples/counter.md), [TODO-застосунок](./examples/todo-app.md), [панель моніторингу](./examples/dashboard.md).
* **Довідник** — повна поверхня API, організована за рівнями, у [довідковому розділі](./reference/api-widgets.md).
* **Порівняння** — [як `core.term` виглядає на тлі Ratatui, Textual, Ink і Bubble Tea](./comparisons.md).
