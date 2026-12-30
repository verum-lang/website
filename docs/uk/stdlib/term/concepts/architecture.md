---
sidebar_position: 1
title: "Архітектура"
description: "Семирівнева архітектура TUI-фреймворку Verum і чому вона організована саме так."
locale: "uk"
canonicalId: "stdlib/term/concepts/architecture"
canonicalSha256: "f40e9d8da41fc97b"
slug: "/uk/docs/stdlib/term/concepts/architecture"
status: partial
status_detail: "Архітектурний концептуальний посібник для core.term; 30 із 33 наборів для рівнів 0–6 проходять в інтерпретаторі (raw/capabilities і app/accessibility — complete, app/command — stable, 18 із 19 віджетів — partial), тоді як render/{diff, graphics} та widget/canvas залишаються неперевіреними."
---

# Архітектура {#architecture}

`core.term` декомпозовано на сім рівнів. Кожен рівень має єдину зону
відповідальності й залежить лише від рівнів під ним, тож ви можете підключитися
саме на тому рівні абстракції, який потрібен вашій програмі.

```mermaid
flowchart TB
    subgraph L6["Рівень 6 — Каркас застосунку"]
      direction LR
      M["Model"] --> U["update"]
      U --> V["view"]
      V --> S["Subscriptions"]
      S --> M
    end
    subgraph L5["Рівень 5 — Віджети"]
      W1["Block · Paragraph"]
      W2["SelectableList · Table · Tree"]
      W3["Canvas · Sparkline · BarChart"]
      W4["TextInput · TextArea · Dropdown · Split"]
    end
    subgraph L4["Рівень 4 — Компонування"]
      Rect --> Constraint --> FlexLayout --> GridLayout
    end
    subgraph L3["Рівень 3 — Рендеринг"]
      Cell --> Buffer --> Frame --> Diff
    end
    subgraph L2["Рівень 2 — Стилі"]
      Color --> Style --> Theme
    end
    subgraph L1["Рівень 1 — Події"]
      Parser["InputParser FSM"] --> Stream["EventStream / AsyncEventStream"]
    end
    subgraph L0["Рівень 0 — Сирий ввід-вивід"]
      Raw["RawTerminal"] --> Escape["EscapeWriter"]
      Escape --> Caps["TermCapabilities"]
    end
    L6 --> L5 --> L4 --> L3 --> L2 --> L1 --> L0
```

## Швидкий старт {#quick-start}

Скомпонуйте рівні 2, 3 і 4 (`Style`, `Buffer` і `Rect`) безпосередньо, не запускаючи цикл подій рівня 6:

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

## Принципи проєктування {#design-principles}

1. **Упредметнення замість магії.** Побічні ефекти є значеннями (`Command`, `Subscription`), які інтерпретує рантайм — функція `update` залишається чистою.
2. **Використання можливостей мови.** Фреймворк будується безпосередньо на протоколах `Poll`, `Context`, `noop_context`, `Stream`, `StreamNext` та `AsyncIterator` із `core.async` разом із таймерами `core.time.Instant` — не залучаючи окремий рантайм чи примітиви `core.sync`.
3. **Композиція, а не моноліт.** Віджети — це прості типи з методом `render`; рушії компонування — чисті функції, що відображають `Rect` і дочірні обмеження чи доріжки в `List<Rect>` (або `List<List<Rect>>` для `GridLayout`).
4. **Протоколи замість успадкування.** `Widget`, `StatefulWidget`, `Styled`, `Shape` — компактні протоколи; композиція замінює глибокі ієрархії класів.
5. **Повноцінний Unicode всюди.** Одиницею навігації курсора та ширини відображення повсюди є графемні кластери, а не байти UTF-8.

## Рівень 0 — Сирий ввід-вивід {#layer-0-raw-i-o}

Модуль: `core.term.raw`

| Файл | Відповідальність |
|---|---|
| `termios.vr` | `PosixTerminal` — збереження й відновлення стану POSIX-термінала через `core.sys.darwin.libsystem` на macOS і прямі системні виклики `ioctl` (`TCGETS`/`TCSETSF`) на Linux |
| `wincon.vr` | `WindowsTerminal` — Windows Console API / Virtual Terminal Processing через `core.sys.windows.kernel32` |
| `escape.vr` | `EscapeWriter`, `ClearMode` — допоміжні засоби CSI / OSC / DCS та конструктори escape-послідовностей |
| `screen.vr` | Вхід і вихід з альтернативного екрана, запити розміру термінала (`get_terminal_size`) та позиції курсора (`query_cursor_position`) |
| `cursor.vr` | Переміщення курсора, збереження/відновлення, видимість, форма (`CursorShape`) і DSR-запит позиції |
| `capabilities.vr` | `$TERM`/`$COLORTERM`/`$TERM_PROGRAM` → `TermCapabilities`, а також OSC 11-запит кольору фону (`query_background_color`) |
| `clipboard.vr` | Запис і читання OSC 52 (`clipboard_set`, `clipboard_get`) |

Ані `core.term.raw`, ані `core.term.event.source` не оголошують libc напряму: на
Linux керування режимами термінала, читання, запис і опитування проходять через
прямі виклики `core.sys.linux.syscall` (`ioctl`, `read`, `write`, `ppoll`); на
macOS — через задокументовану межу `core.sys.darwin.libsystem`; на Windows —
через `core.sys.windows.kernel32`. Докладніше про платформні правила для
згенерованих AOT-програм див. у розділі
[сувора межа цільової платформи](/uk/docs/architecture/no-libc-architecture).

`RawTerminal` розширює `Read + Write`: бекенди буферизують вихідні
escape-послідовності й надають читання сирих байтів і допоміжні запити відповідей
із тайм-аутом (`blocking_read`, `poll_read`, `query_cursor_position`,
`query_background_color`), тоді як декодування потоків байтів у структуровані
вхідні події є завданням рівня 1.

## Рівень 1 — Події {#layer-1-events}

Модуль: `core.term.event`

Скінченний автомат розбору вводу (`InputParser`) перетворює потоки байтів на
структуровані події (`Event.Key`, `Event.Mouse`, `Event.Resize`, `Event.Paste`,
`Event.FocusGained`, `Event.FocusLost`). Існують два інтерфейси:

* `EventStream` — синхронний, із блокуючим читанням (`read`) або опитуванням із тайм-аутом (`poll`, `poll_result`).
* `AsyncEventStream` — реалізує `AsyncIterator` (для `for await`) і `Stream`, а також надає `next_event()` для гілки `select` на Linux, macOS і Windows.

Події миші декодуються у форматі SGR Extended (Mode 1006, `CSI < ... M/m`) через
`parse_sgr_mouse`. `RawTerminal.set_mouse_capture(true)` вмикає звичайне
відстеження, відстеження будь-яких подій і кодування SGR Extended (`?1000h`,
`?1003h`, `?1006h`), щоб термінали передавали ввід миші у форматі SGR.

## Рівень 2 — Стилі та колір {#layer-2-style-color}

Модуль: `core.term.style`

`Color` — це тип-сума, що охоплює `Reset`, 16 іменованих базових кольорів ANSI
(від `Black` до `White`, плюс `DarkGrey` і `Grey`), `Ansi256(Int)`,
`TrueColor(Rgb)` та `FromHsl(Hsl)`. Профіль `ColorProfile` цільового термінала
визначається під час запуску; `adapt_color()` знижує `Color` до найкращого
наближення термінала за перцептивною відстанню CIELAB (`Lab`, через
`Rgb.to_lab()`) замість наївної евклідової відстані в RGB, зберігаючи видиму
яскравість і відтінок у 16-колірних оболонках.

Теми є першокласними значеннями: `Theme` призначає семантичні ролі стилів
(`surface`, `surface_dim`, `primary`, `secondary`, `error`, `warning`, `success`,
`info`, `text`, `text_muted`, `selection`, `cursor` та ролі рамок) замість сирих
кольорів, тож застосунок може перемикатися між темною та світлою темою під час
виконання простою заміною теми без змін у кожному віджеті.

## Рівень 3 — Рендеринг {#layer-3-rendering}

Модуль: `core.term.render`

Рушій рендерингу використовує подвійну буферизацію. На кожному кадрі:

1. Застосунок рендерить віджети в `next: Buffer`.
2. `flush_diff(writer, prev, next, profile)` видає мінімальні
   escape-послідовності для переходу термінала з `prev` у `next`.
3. Буфери міняються місцями; попередній `next` стає `prev`.

Алгоритм обчислення різниці має три швидкі шляхи:

* **Пропуск рядків** — рядок, однаковий в обох буферах, не виводить жодного байта.
* **Природне просування** — сусідні комірки в одному рядку не потребують команд переміщення курсора.
* **Згортання CUF/CUB** — будь-який горизонтальний стрибок курсора стискається в одну послідовність `ESC [ n C` / `ESC [ n D`.

Увесь кадр обгортається в синхронізований вивід Mode 2026 (`begin_sync` /
`end_sync`), тому термінал показує або повний новий кадр, або повний
попередній — ніколи не розірваний проміжний стан.

## Рівень 4 — Компонування {#layer-4-layout}

Модуль: `core.term.layout`

Три рушії компонування, кожен пристосований до свого завдання:

* **`TermLayout` (`Layout`)** — 5-прохідний розв'язувач обмежень, що розбиває прямокутник за `LayoutConstraint` (`Constraint`): `Length`, `Min`, `Max`, `Percentage`, `Ratio`, `Fill`. Найшвидший.
* **`FlexLayout`** — CSS Flexbox Level 1, включно з багаторядковим перенесенням (`FlexWrap`), `grow`, `shrink` і режимами вирівнювання `JustifyContent` / `AlignItems` / `AlignContent`.
* **`GridLayout`** — CSS Grid Level 1 із варіантами `GridTrack` `Fixed(Int)`, `Fr(Float)`, `MinMax(Int, Int)` і `Auto` (розмір обчислюється як `Fr(1.0)`), плюс проміжки між стовпцями й рядками.

`TermLayout.split` і `FlexLayout.compute` повертають `List<Rect>`, тоді як
`GridLayout.compute` повертає двовимірний `List<List<Rect>>`, що індексується як
`cells[row][col]` — віджети споживають звичайні області `Rect` незалежно від
того, який рушій їх обчислив.

## Рівень 5 — Віджети {#layer-5-widgets}

Модуль: `core.term.widget`

Вісімнадцять із дев'ятнадцяти вбудованих віджетів реалізують або `Widget` (без стану —
`render(&self, area: Rect, buf: &mut Buffer)`), або `StatefulWidget` (із
пов'язаним `type State` та
`render(self, area: Rect, buf: &mut Buffer, state: &mut Self.State)`), тоді як
`TermSplit` (`core.term.widget.split`) надає `layout(...)` і
`render_divider(...)` безпосередньо. Повний перелік див. у
[покажчику віджетів](../widgets/overview.md).

## Рівень 6 — Каркас застосунку {#layer-6-app-framework}

Модуль: `core.term.app`

Архітектура Elm: `Model` (`type Msg`, `update(&mut self, msg) -> Command<Self.Msg>`,
`view(&self, frame: &mut Frame)`, а також необов'язкові методи за замовчуванням
`init`, `handle_event`, `subscriptions` та `on_quit`), якою керує `run` або
`run_async`. Рантайм інтерпретує `Command` і `Subscription` як значення —
`update` залишається чистим, тоді як активні вузли `AppPlan` кооперативно
виконують кроки в UI-циклі через `noop_context()`. `core.term.app` також надає інтерактивні
запити (`confirm`, `select`, `input`, `multi_select`, `password`) і семантичні
зони OSC 133 (`SemanticZone`, `write_semantic_zone`).

Повний розгляд див. у [патерні Elm у Verum](./elm-pattern.md).
