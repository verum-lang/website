---
sidebar_position: 6
title: Сравнение
description: "Как core.term сопоставляется с Ratatui, Textual, Ink и Bubble Tea."
status: partial
status_detail: "Сравнительный обзор архитектуры core.term; 30 из 33 наборов в core-tests/term проходят в интерпретаторе (raw/capabilities и app/accessibility — полный охват, app/command — стабилен, 18 из 19 виджетов — частичное покрытие), тогда как render/{diff, graphics} и widget/canvas остаются непроверенными."
locale: "ru"
canonicalId: "stdlib/term/comparisons"
canonicalSha256: "f8786fb9d7fc8d98"
slug: "/ru/docs/stdlib/term/comparisons"
---

# Сравнение с другими TUI-фреймворками {#comparison-with-other-tui-frameworks}

TUI-стек Verum опирается на зарекомендовавшие себя терминальные фреймворки,
при этом напрямую интегрируясь с асинхронной средой выполнения Verum, моделью
памяти CBGR и системой протоколов.

## Быстрый старт {#quick-start}

Проверьте минимальный переход `update` в архитектуре TEA вместе со снимком автономного буфера `Buffer` без подключения к живому TTY:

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

## Обзор {#at-a-glance}

| Аспект | Verum `core.term` | Ratatui (Rust) | Textual (Python) | Ink (Node) | Bubble Tea (Go) |
| --- | --- | --- | --- | --- | --- |
| Архитектура | TEA — Elm | Непосредственная (Immediate) | Реактивная / CSS | React + хуки | TEA — Elm |
| Рендеринг | Двойной буфер + diff + пропуск строк + sync-вывод | Двойной буфер + diff | Diff + грязные области | VDOM diff | Двойной буфер + diff |
| Компоновка | Constraint + **Flex** + **Grid** | Только Constraint | CSS Grid / Flex | Yoga flex | Ручная (Lip Gloss) |
| Виджеты | 19 встроенных | ~20 | ~40 | ~15 через Ink UI | Набор Bubbles (~15) |
| Асинхронность | Нативный `task(future)` | `tokio`, подключаемый вручную | Нативный `async def` | async/await | `tea.Cmd` = `func() Msg` |
| Подписки | Полноценный `Subscription` | Вручную | CSS-наблюдатели, реактивность | `useEffect` | `tea.Sub` (заменён на `Cmd`) |
| Отмена | Структурированная, автоматическая | Вручную | Автоматическая | Вручную | Вручную |
| Юникод | С учётом графем; ZWJ-эмодзи, флаги | Через `unicode-width` | Полная | Полная | `runewidth` |
| Мышь | SGR 1006 | SGR 1006 | SGR 1006 | SGR 1006 | SGR 1006 |
| Графика | Kitty + Sixel + iTerm2 + откат на шрифт Брайля | Через сторонние библиотеки | Ограниченная | Нет | Нет |
| Буфер обмена | Встроенный OSC 52 | Через сторонние библиотеки | Через `pyperclip` | `clipboardy` | `clipboard-go` |
| Доступность | Зоны OSC 133 | Нет | Частичная | Нет | Нет |
| Цветовой профиль | Автоопределение + понижение цветности через CIELAB | Автоопределение (RGB) | CSS-переменные | Только Truecolor | Автоопределение |
| Тестирование | Чистый `update`, снимки `Buffer` | Мок-терминал | Снимки `pytest` | `ink-testing-library` | Тестирование модели |

## В чём Verum сильнее {#what-verum-does-better}

- **Графика из коробки.** Режимы Kitty + Sixel + iTerm2 + откат на шрифт Брайля выбираются автоматически на основе `TermCapabilities`.
- **Структурированная асинхронность.** `task(fut)` принимает значения `AppFuture<Msg>`, которые кооперативно продвигаются внутри цикла UI наряду с планами `Subscription`; ожидающие планы прекращают опрос и корректно освобождаются при выходе.
- **Перцептивная адаптация цветов.** Расстояние CIELAB обеспечивает точную деградацию на 16-цветных оболочках, где наивное расстояние в RGB искажает оттенки.
- **Полноценные Flex + Grid.** Наряду с ограничениями `TermLayout`, Verum поставляет CSS Flexbox Level 1 (`FlexLayout`) и CSS Grid Level 1 (`GridLayout`) с единицами `Fr` и `MinMax`.
- **Строгая сквозная типизация.** `Command<Msg>` и `Subscription<Msg>` параметризуются типом `Msg` вашего приложения, а не нетипизированными данными.

## Где Textual предлагает больше {#what-textual-does-better-today}

- **Декларативный CSS.** TCSS в Textual — специализированный язык стилизации терминалов. Построитель `Theme` + `Style` в Verum обеспечивает ту же стилизацию явно в коде — см. [руководство по стилям и темам](./guides/styling-theming.md).
- **Более крупный каталог встроенных виджетов.** Textual поставляет более 40 виджетов. В Verum встроено 19 виджетов; дополнительные составные виджеты (`DataTable`, `Switch`, `Markdown`, `DirectoryTree`) можно собрать из существующих примитивов `Widget` / `StatefulWidget`.
- **Веб-развёртывание.** Приложения Textual могут работать в браузере через `textual serve`. Развёртывание TUI-приложений Verum в браузере через WASM + xterm.js не реализовано.

## В чём сильнее Ink и React-подход {#what-ink-react-style-does-better}

- **Переиспользование компонентов.** Хуки React делают совместное использование состояния отдельных виджетов между компонентами очень компактным. `StatefulWidget` в Verum с ассоциированным типом `State` явен и статически типизирован, но более многословен.

## Заметки по миграции {#migration-notes}

- **С Ratatui.** Слой рендеринга (`Buffer`, `Frame`, `Widget`) сопоставляется очень близко (`Cell`, `set_string`, `set_style`, `get_mut`), тогда как Уровень 6 использует TEA (`Model` / `update` / `view`) вместо цикла событий в непосредственном режиме.
- **С Bubble Tea.** Архитектура Elm переносится напрямую: `tea.Cmd` ↔ `Command<Msg>`, `tea.Sub` ↔ `Subscription<Msg>`, `tea.Model.Update` ↔ `Model.update`, `tea.Model.View` ↔ `Model.view`.
- **С Textual.** Реактивные атрибуты становятся явными переходами `Msg` в `update`. Правила CSS становятся вызовами `Theme` + `Style` во время рендеринга. Наблюдатели таймеров становятся подписками через свободные функции, например `interval(period, || Msg.Tick)` из `core.term.app`.

### Минимальная модель TEA на Verum {#minimal-tea-model}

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
