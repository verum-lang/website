---
sidebar_position: 1
title: Архитектура
description: Семиуровневая архитектура TUI-фреймворка Verum и причины такой организации.
locale: "ru"
canonicalId: "stdlib/term/concepts/architecture"
canonicalSha256: "f40e9d8da41fc97b"
slug: "/ru/docs/stdlib/term/concepts/architecture"
status: partial
status_detail: "Архитектурное концептуальное руководство по core.term; 30 из 33 наборов уровней 0–6 проходят в интерпретаторе (raw/capabilities и app/accessibility — полный охват, app/command — стабилен, 18 из 19 виджетов — частичное покрытие), тогда как render/{diff, graphics} и widget/canvas остаются непроверенными."
---

# Архитектура {#architecture}

`core.term` разделён на семь уровней. Каждый уровень отвечает за одну задачу и
зависит только от уровней под ним, поэтому вы можете подключаться ровно на том
уровне абстракции, который нужен вашей программе.

```mermaid
flowchart TB
    subgraph L6["Уровень 6 — Каркас приложения"]
      direction LR
      M["Model"] --> U["update"]
      U --> V["view"]
      V --> S["Subscriptions"]
      S --> M
    end
    subgraph L5["Уровень 5 — Виджеты"]
      W1["Block · Paragraph"]
      W2["SelectableList · Table · Tree"]
      W3["Canvas · Sparkline · BarChart"]
      W4["TextInput · TextArea · Dropdown · Split"]
    end
    subgraph L4["Уровень 4 — Компоновка"]
      Rect --> Constraint --> FlexLayout --> GridLayout
    end
    subgraph L3["Уровень 3 — Рендеринг"]
      Cell --> Buffer --> Frame --> Diff
    end
    subgraph L2["Уровень 2 — Стили"]
      Color --> Style --> Theme
    end
    subgraph L1["Уровень 1 — События"]
      Parser["InputParser FSM"] --> Stream["EventStream / AsyncEventStream"]
    end
    subgraph L0["Уровень 0 — Низкоуровневый ввод-вывод"]
      Raw["RawTerminal"] --> Escape["EscapeWriter"]
      Escape --> Caps["TermCapabilities"]
    end
    L6 --> L5 --> L4 --> L3 --> L2 --> L1 --> L0
```

## Быстрый старт {#quick-start}

Скомпонуйте уровни 2, 3 и 4 (`Style`, `Buffer` и `Rect`) напрямую, не запуская цикл событий уровня 6:

```verum
mount core.term.layout.{Rect};
mount core.term.render.{Buffer};
mount core.term.style.{Color, Style};

fn main() {
    let area = Rect.new(0, 0, 40, 10);
    let inner = area.centered(20, 4);
    let mut buf = Buffer.from_rect(area);
    buf.set_style(inner, Style.new().fg(Color.Cyan));
    assert_eq(buf.width(), 40);
    assert_eq(inner.width(), 20);
    print(f"term arch ok: {buf.width()}x{buf.height()}");
}
```

## Принципы проектирования {#design-principles}

1. **Овеществление вместо магии.** Побочные эффекты представлены значениями (`Command`, `Subscription`), которые интерпретирует рантайм — функция `update` остаётся чистой.
2. **Использование средств языка.** Фреймворк опирается напрямую на протоколы `Poll`, `Context`, `noop_context`, `Stream`, `StreamNext` и `AsyncIterator` из `core.async` вместе с таймерами `core.time.Instant` — без привлечения отдельной среды выполнения или примитивов `core.sync`.
3. **Композиция вместо монолита.** Виджеты — обычные типы с методом `render`; движки компоновки — чистые функции, отображающие `Rect` и ограничения дочерних элементов или дорожки в `List<Rect>` (или `List<List<Rect>>` для `GridLayout`).
4. **Протоколы вместо наследования.** `Widget`, `StatefulWidget`, `Styled`, `Shape` — компактные протоколы; композиция заменяет глубокие иерархии классов.
5. **Полноценный Unicode повсюду.** Единицей перемещения курсора и расчёта ширины отображения везде выступают графемные кластеры, а не байты UTF-8.

## Уровень 0 — Низкоуровневый ввод-вывод {#layer-0-raw-i-o}

Модуль: `core.term.raw`

| Файл | Ответственность |
|---|---|
| `termios.vr` | `PosixTerminal` — сохранение и восстановление состояния POSIX-терминала через `core.sys.darwin.libsystem` на macOS и прямые системные вызовы `ioctl` (`TCGETS`/`TCSETSF`) на Linux |
| `wincon.vr` | `WindowsTerminal` — Windows Console API / Virtual Terminal Processing через `core.sys.windows.kernel32` |
| `escape.vr` | `EscapeWriter`, `ClearMode` — вспомогательные функции CSI / OSC / DCS и построители escape-последовательностей |
| `screen.vr` | Вход и выход из альтернативного экрана, запросы размера терминала (`get_terminal_size`) и позиции курсора (`query_cursor_position`) |
| `cursor.vr` | Перемещение курсора, сохранение/восстановление, видимость, форма (`CursorShape`) и DSR-запрос позиции |
| `capabilities.vr` | `$TERM`/`$COLORTERM`/`$TERM_PROGRAM` → `TermCapabilities`, а также OSC 11-запрос цвета фона (`query_background_color`) |
| `clipboard.vr` | Запись и чтение OSC 52 (`clipboard_set`, `clipboard_get`) |

Ни `core.term.raw`, ни `core.term.event.source` не объявляют libc напрямую: на
Linux управление режимами терминала, чтение, запись и опрос идут через прямые
вызовы `core.sys.linux.syscall` (`ioctl`, `read`, `write`, `ppoll`); на macOS —
через документированную границу `core.sys.darwin.libsystem`; на Windows — через
`core.sys.windows.kernel32`. Подробнее о платформенных правилах для
генерируемых AOT-программ см. в разделе
[строгая граница целевой платформы](/ru/docs/architecture/no-libc-architecture).

`RawTerminal` расширяет `Read + Write`: бэкенды буферизуют исходящие
escape-последовательности и предоставляют чтение сырых байтов и вспомогательные
запросы ответов с тайм-аутом (`blocking_read`, `poll_read`,
`query_cursor_position`, `query_background_color`), тогда как декодирование
потоков байтов в структурированные входные события — задача уровня 1.

## Уровень 1 — События {#layer-1-events}

Модуль: `core.term.event`

Конечный автомат разбора ввода (`InputParser`) преобразует потоки байтов в
структурированные события (`Event.Key`, `Event.Mouse`, `Event.Resize`,
`Event.Paste`, `Event.FocusGained`, `Event.FocusLost`). Предусмотрены два
интерфейса:

* `EventStream` — синхронный, с блокирующим чтением (`read`) или опросом с тайм-аутом (`poll`, `poll_result`).
* `AsyncEventStream` — реализует `AsyncIterator` (для `for await`) и `Stream`, а также предоставляет `next_event()` для ветви `select` на Linux, macOS и Windows.

События мыши декодируются в формате SGR Extended (Mode 1006, `CSI < ... M/m`)
через `parse_sgr_mouse`. Вызов `RawTerminal.set_mouse_capture(true)` включает
обычное отслеживание, отслеживание любых событий и кодировку SGR Extended
(`?1000h`, `?1003h`, `?1006h`), чтобы терминалы передавали ввод мыши в формате
SGR.

## Уровень 2 — Стили и цвет {#layer-2-style-color}

Модуль: `core.term.style`

`Color` — это тип-сумма, охватывающий `Reset`, 16 именованных базовых цветов
ANSI (от `Black` до `White`, плюс `DarkGrey` и `Grey`), `Ansi256(Int)`,
`TrueColor(Rgb)` и `FromHsl(Hsl)`. Профиль `ColorProfile` целевого терминала
определяется при запуске; `adapt_color()` понижает `Color` до наилучшего
приближения терминала по перцептивному расстоянию CIELAB (`Lab`, через
`Rgb.to_lab()`) вместо наивного евклидова расстояния в RGB, сохраняя видимую
яркость и оттенок в 16-цветных оболочках.

Темы являются сущностями первого класса: `Theme` задаёт семантические роли
стилей (`surface`, `surface_dim`, `primary`, `secondary`, `error`, `warning`,
`success`, `info`, `text`, `text_muted`, `selection`, `cursor` и роли рамок)
вместо сырых цветов, позволяя приложению переключаться между тёмной и светлой
темой на лету заменой темы без изменения каждого виджета.

## Уровень 3 — Рендеринг {#layer-3-rendering}

Модуль: `core.term.render`

Движок рендеринга использует двойную буферизацию. На каждом кадре:

1. Приложение отрисовывает виджеты в `next: Buffer`.
2. `flush_diff(writer, prev, next, profile)` выдаёт минимальный набор
   escape-последовательностей для перехода терминала из `prev` в `next`.
3. Буферы меняются местами; прежний `next` становится `prev`.

Алгоритм вычисления различий имеет три быстрых пути:

* **Пропуск строк** — строка, совпадающая в обоих буферах, не выводит ни одного байта.
* **Естественное продвижение** — соседние ячейки одной строки не требуют команд перемещения курсора.
* **Свёртка CUF/CUB** — любой горизонтальный перескок курсора сжимается в единую последовательность `ESC [ n C` / `ESC [ n D`.

Весь кадр оборачивается в синхронизированный вывод Mode 2026 (`begin_sync` /
`end_sync`), поэтому терминал показывает либо полный новый кадр, либо полный
предыдущий — без разорванных промежуточных состояний.

## Уровень 4 — Компоновка {#layer-4-layout}

Модуль: `core.term.layout`

Три движка компоновки, каждый для своего класса задач:

* **`TermLayout` (`Layout`)** — 5-проходный решатель ограничений, разбивающий прямоугольник по `LayoutConstraint` (`Constraint`): `Length`, `Min`, `Max`, `Percentage`, `Ratio`, `Fill`. Самый быстрый.
* **`FlexLayout`** — CSS Flexbox Level 1, включая многострочный перенос (`FlexWrap`), `grow`, `shrink` и режимы выравнивания `JustifyContent` / `AlignItems` / `AlignContent`.
* **`GridLayout`** — CSS Grid Level 1 с вариантами `GridTrack` `Fixed(Int)`, `Fr(Float)`, `MinMax(Int, Int)` и `Auto` (размер рассчитывается как `Fr(1.0)`), плюс межколоночные и межстрочные промежутки.

`TermLayout.split` и `FlexLayout.compute` возвращают `List<Rect>`, а
`GridLayout.compute` — двумерный список `List<List<Rect>>`, индексируемый как
`cells[row][col]`; виджеты принимают обычные области `Rect` независимо от того,
какой движок их вычислил.

## Уровень 5 — Виджеты {#layer-5-widgets}

Модуль: `core.term.widget`

Восемнадцать из девятнадцати встроенных виджетов реализуют либо `Widget` (без состояния —
`render(&self, area: Rect, buf: &mut Buffer)`), либо `StatefulWidget` (со
связанным `type State` и
`render(self, area: Rect, buf: &mut Buffer, state: &mut Self.State)`), тогда как
`TermSplit` (`core.term.widget.split`) предоставляет `layout(...)` и
`render_divider(...)` напрямую. Полный список см. в
[указателе виджетов](../widgets/overview.md).

## Уровень 6 — Каркас приложения {#layer-6-app-framework}

Модуль: `core.term.app`

Архитектура Elm: `Model` (`type Msg`, `update(&mut self, msg) -> Command<Self.Msg>`,
`view(&self, frame: &mut Frame)`, а также необязательные методы по умолчанию
`init`, `handle_event`, `subscriptions` и `on_quit`), запускаемая через `run`
или `run_async`. Рантайм интерпретирует `Command` и `Subscription` как значения —
`update` остаётся чистым, пока активные узлы `AppPlan` кооперативно выполняют шаги в цикле
UI через `noop_context()`. `core.term.app` также предоставляет интерактивные
подсказки (`confirm`, `select`, `input`, `multi_select`, `password`) и
семантические зоны OSC 133 (`SemanticZone`, `write_semantic_zone`).

Подробное описание см. в разделе [паттерн Elm в Verum](./elm-pattern.md).
