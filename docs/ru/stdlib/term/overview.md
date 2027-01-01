---
sidebar_position: 1
title: Обзор
description: TUI-фреймворк Verum — семь слоёв от низкоуровневого терминала до среды выполнения приложений.
locale: "ru"
canonicalId: "stdlib/term/overview"
canonicalSha256: "a289fa7745a6780b"
slug: "/ru/docs/stdlib/term/overview"
status: partial
status_detail: "Тесты соответствия в интерпретаторе проходят по core-tests/term: raw/capabilities и app/accessibility имеют полный охват, app/command стабилен, а raw/{clipboard, escape, mod}, все подмодули style/*, все подмодули event/* (keys, mouse, parser, source, stream, types), все подмодули layout/*, render/{buffer, cell, frame, viewport}, app/{prompt, subscription} и наборы виджетов (включая частичное покрытие widget/canvas) имеют частичное покрытие; render/{diff, graphics} остаются непроверенными."
---

# `core.term` — фреймворк терминала / TUI {#core-term-terminal-tui-framework}

TUI-фреймворк Verum представляет собой семиуровневый стек. Каждый слой
самодостаточен: используйте сырой режим для оболочки, движок рендеринга для
сценарного вывода или полный фреймворк приложений для интерактивного интерфейса.

```mermaid
flowchart TB
    L6["Слой 6 — Фреймворк приложений<br/>Model · Update · View · Subscriptions · Commands"]
    L5["Слой 5 — Библиотека виджетов<br/>Block · Paragraph · SelectableList · Table · Tree · Canvas · …"]
    L4["Слой 4 — Движок компоновки<br/>Rect · Constraint · Flex · Grid · Responsive"]
    L3["Слой 3 — Движок рендеринга<br/>Cell · Buffer · Frame · Diff · Viewport"]
    L2["Слой 2 — Стиль и цвет<br/>Color · Rgb · Hsl · Style · Theme · Modifier"]
    L1["Слой 1 — Система событий<br/>Event · Key · Mouse · Resize · Paste · Focus"]
    L0["Слой 0 — Сырой терминальный ввод-вывод<br/>termios / WinCon · escape-последовательности · возможности"]
    L6 --> L5 --> L4 --> L3 --> L2 --> L1 --> L0
```

## Что делает его пригодным для промышленного использования {#what-makes-it-production-grade}

| Область | Verum `core.term` |
|---|---|
| **Асинхронность** | `Command.Async(Heap<dyn AppFuture<Msg>>)` и `Subscription` (`Interval`, `Every`, `Once`, `StreamSub`, `Batch`) кооперативно продвигаются внутри цикла приложения наряду с терминальным вводом. |
| **Отмена** | При `Command.Quit` или `Ctrl+C` опрос активных планов команд и подписок прекращается, выполняется `model.on_quit()`, `Terminal.restore()` восстанавливает курсор, альтернативный экран и сырой режим, а ожидающие планы освобождаются при завершении цикла. |
| **Юникод** | Курсор и ширина по кластерам графем (аппроксимация UAX #11 / UAX #29 / UTS #51) — поддерживаются широкие символы CJK, комбинируемые диакритики, ZWJ-последовательности, переопределения VS15/VS16 и флаги региональных индикаторов. |
| **Компоновка** | `TermLayout` (`LayoutConstraint`), CSS Flexbox Level 1 (`FlexLayout`) и CSS Grid Level 1 (`GridLayout`), а также готовые шаблоны и контрольные точки ширины. |
| **Стили** | Перцептивное адаптивное понижение глубины цвета на базе CIELAB; переход TrueColor → 256 → 16 без заметного искажения оттенка. |
| **Графика** | Kitty, Sixel, iTerm2 и резервный режим Брайля — автоматическое определение через `TermCapabilities`. |
| **Дифференциальный рендеринг** | Двойная буферизация, быстрый пропуск неизменённых строк, минимизация перемещений курсора, синхронизированный вывод (режим 2026). |
| **Мышь / вставка / фокус** | Расширенный протокол мыши SGR, события фокуса (режим 1004), декодирование вставки OSC 52 и `RawTerminal.set_bracketed_paste(Bool)` (переключатель режима 2004; обрамление CSI `200~`/`201~` пока не разбирается в `InputParser`). |
| **Буфер обмена** | Чтение и запись по OSC 52, встроенные в `core.term.raw.clipboard`. |
| **Доступность** | Семантические зоны OSC 133 (`Prompt` / `CommandInput` / `CommandOutput` / `CommandEnd` / `Region` / `Live`). |

## Выбор слоя терминала {#choosing-a-terminal-layer}

| Задача | Слой и модуль | Основной API |
| --- | --- | --- |
| Полноценное интерактивное TUI-приложение с циклом состояния в стиле Elm и асинхронными командами | Слой 6 — `core.term.app` | `Model`, `Command`, `Subscription`, `run`, `none`, `quit` |
| Переиспользуемые компоненты интерфейса (рамки, абзацы, таблицы, списки, деревья, вкладки) | Слой 5 — `core.term.widget` | `Widget`, `Block`, `Paragraph`, `Table`, `SelectableList`, `Tree` |
| Адаптивное разбиение областей: блочное, Flexbox и Grid | Слой 4 — `core.term.layout` | `Rect`, `TermLayout`, `LayoutConstraint`, `FlexLayout`, `GridLayout` |
| Внеэкранные буферы ячеек без терминала и дифференциальный рендеринг | Слой 3 — `core.term.render` | `Cell`, `Buffer`, `Frame`, `Viewport` |
| Перцептивное понижение глубины цвета, темы и проверки безопасности гиперссылок OSC-8 | Слой 2 — `core.term.style` | `Color`, `Rgb`, `Hsl`, `Style`, `Theme`, `is_safe_uri_for_osc` |
| Разбор событий клавиатуры, мыши SGR, фокуса и вставки | Слой 1 — `core.term.event` | `Event`, `KeyEvent`, `KeyCode`, `MouseEvent`, `InputParser` |
| Низкоуровневое управление TTY, построители escape-последовательностей ANSI/OSC, буфер обмена, определение возможностей | Слой 0 — `core.term.raw` | `RawTerminal`, `EscapeWriter`, `TermCapabilities`, `build_csi`, `build_osc` |

## Быстрый старт {#quick-start}

### Чистый внеэкранный рендеринг виджетов (запускается без TTY) {#pure-term-render}

Отрендерите виджет `Block` с рамкой в буфер `Buffer` в памяти без терминального ввода-вывода:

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

### Интерактивное приложение в архитектуре Elm {#interactive-term-app}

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

## Карта чтения {#reading-map}

* **Концепции** — [архитектура](./concepts/architecture.md), [паттерн Elm](./concepts/elm-pattern.md), [цикл событий](./concepts/event-loop.md), [рендеринг](./concepts/rendering.md), [компоновка](./concepts/layout-system.md).
* **Виджеты** — [каталог всех встроенных виджетов](./widgets/overview.md) с минимальными примерами.
* **Руководства** — [асинхронные команды и подписки](./guides/async-commands.md), [стилизация и темы](./guides/styling-theming.md), [рецепты компоновки](./guides/layout-guide.md).
* **Примеры** — [счётчик](./examples/counter.md), [приложение TODO](./examples/todo-app.md), [дашборд](./examples/dashboard.md).
* **Справочник** — полный набор API, сгруппированный по слоям, в [разделе справочника](./reference/api-widgets.md).
* **Сравнения** — [сравнение `core.term` с Ratatui, Textual, Ink и Bubble Tea](./comparisons.md).
