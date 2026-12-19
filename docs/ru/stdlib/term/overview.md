---
sidebar_position: 1
title: Обзор
description: "TUI-фреймворк Verum — семь слоёв от низкоуровневого терминала до среды выполнения приложений."
locale: "ru"
canonicalId: "stdlib/term/overview"
canonicalSha256: "b47b5fafedaaa7d9"
slug: "/ru/docs/stdlib/term/overview"
---

# `core.term` — фреймворк терминала / TUI {#core-term-terminal-tui-framework}

TUI-фреймворк Verum представляет собой семислойный стек. Каждый слой самодостаточен:
используйте raw-режим для оболочки, движок рендеринга для сценарного вывода или
полноценный фреймворк приложений для интерактивного приложения.

```mermaid
flowchart TB
    L6["Слой 6 — Фреймворк приложений<br/>Model · Update · View · Subscriptions · Commands"]
    L5["Слой 5 — Библиотека виджетов<br/>Block · Paragraph · List · Table · Tree · Canvas · …"]
    L4["Слой 4 — Движок компоновки<br/>Rect · Constraint · Flex · Grid · Responsive"]
    L3["Слой 3 — Движок рендеринга<br/>Cell · Buffer · Frame · Diff · Viewport"]
    L2["Слой 2 — Стили и цвет<br/>Color · Rgb · Hsl · Style · Theme · Modifier"]
    L1["Слой 1 — Система событий<br/>Event · Key · Mouse · Resize · Paste · Focus"]
    L0["Слой 0 — Низкоуровневый ввод-вывод терминала<br/>termios · escape-последовательности · возможности"]
    L6 --> L5 --> L4 --> L3 --> L2 --> L1 --> L0
```

## Что делает его готовым к промышленной эксплуатации {#what-makes-it-production-grade}

| Область | `core.term` в Verum |
|---|---|
| **Асинхронность** | Полноценная поддержка: `Command.Async(Future)` напрямую попадает в среду выполнения через `core.async`. Подписки работают как отсоединённые (detached) задачи. |
| **Отмена** | Каждая порождённая задача отслеживает `CancellationToken`; очистка при `Quit` выполняется автоматически. |
| **Unicode** | Курсор и ширина по кластерам графем (приближение UAX #29 + UTS #51) — ZWJ-эмодзи, модификаторы тона кожи и флаги отображаются корректно. |
| **Компоновка** | CSS Flexbox Level 1 (`flex-grow`/`shrink`/`basis`) и CSS Grid Level 1, а не только `Constraint`. |
| **Стили** | Адаптивное понижение разрядности цвета с учётом восприятия в пространстве CIELAB; переход TrueColor → 256 → 16 без заметного искажения оттенка. |
| **Графика** | Kitty, Sixel, iTerm2 и запасной вариант на символах Брайля — автоматическое определение по `TermCapabilities`. |
| **Дифференциальный рендеринг** | Двойная буферизация, быстрый пропуск неизменённых строк, минимизация перемещений курсора, синхронизированный вывод (Mode 2026). |
| **Мышь / вставка / фокус** | Расширенный протокол мыши SGR, вставка в скобках (bracketed paste, Mode 2004), события фокуса (Mode 1004). |
| **Буфер обмена** | Чтение и запись через OSC 52, встроено в `raw.clipboard`. |
| **Доступность** | Семантические зоны OSC 133 (Prompt / CommandInput / CommandOutput / CommandEnd / Live-области). |

## Быстрый старт {#quick-start}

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

## Карта чтения {#reading-map}

* **Концепции** — [архитектура](./concepts/architecture.md), [паттерн Elm](./concepts/elm-pattern.md), [цикл событий](./concepts/event-loop.md), [рендеринг](./concepts/rendering.md), [система компоновки](./concepts/layout-system.md).
* **Виджеты** — [указатель всех встроенных виджетов](./widgets/overview.md) с минимальными примерами.
* **Руководства** — [асинхронные команды и подписки](./guides/async-commands.md), [стили и темы](./guides/styling-theming.md), [рецепты компоновки](./guides/layout-guide.md).
* **Примеры** — [счётчик](./examples/counter.md), [приложение TODO](./examples/todo-app.md), [панель мониторинга](./examples/dashboard.md).
* **Справочник** — полный состав API по слоям в [справочном разделе](./reference/api-widgets.md).
* **Сравнения** — [как `core.term` сопоставляется с Ratatui, Textual, Ink и Bubble Tea](./comparisons.md).
