---
sidebar_position: 6
title: "Порівняння"
description: "Як core.term виглядає у порівнянні з Ratatui, Textual, Ink та Bubble Tea."
locale: "uk"
canonicalId: "stdlib/term/comparisons"
canonicalSha256: "09e1440dab4b32a4"
slug: "/uk/docs/stdlib/term/comparisons"
---

# Порівняння з іншими TUI-фреймворками {#comparison-with-other-tui-frameworks}

TUI-стек Verum з'явився пізніше на ринку, де вже існують зрілі рішення.
Він вільно запозичує вдалі ідеї з усіх них і водночас має кілька
принципових відмінностей.

## Короткий огляд {#at-a-glance}

| Аспект | Verum `core.term` | Ratatui (Rust) | Textual (Python) | Ink (Node) | Bubble Tea (Go) |
|---|---|---|---|---|---|
| Архітектура | TEA — Elm | Immediate | Реактивна / CSS | React + хуки | TEA — Elm |
| Рендеринг | Подвійна буферизація + diff + пропуск рядків + синхронізований вивід | Подвійна буферизація + diff | Diff + брудні регіони | VDOM diff | Подвійна буферизація + diff |
| Компонування | Constraint + **Flex** + **Grid** | Лише Constraint | CSS Grid / Flex | Yoga flex | Lip Gloss вручну |
| Віджети | 20 вбудованих | ~20 | ~40 | ~15 через Ink UI | Набір Bubbles (~15) |
| Асинхронність | `task(future)` нативно | `tokio` підключаєте самі | `async def`, нативно | async/await | `tea.Cmd` = `func() Msg` |
| Підписки | Повноцінний `Subscription` | Вручну | CSS-спостерігачі, реактивні | `useEffect` | `tea.Sub` (застаріло — тепер `Cmd`) |
| Скасування | Структуроване, автоматичне | Вручну | Автоматичне | Вручну | Вручну |
| Unicode | Із урахуванням графем; ZWJ-емодзі, прапори | Через `unicode-width` | Повна підтримка | Повна підтримка | `runewidth` |
| Миша | SGR 1006 | SGR 1006 | SGR 1006 | SGR 1006 | SGR 1006 |
| Графіка | Kitty + Sixel + iTerm2 + запасний Braille | Через сторонні крейти | Обмежена | Ні | Ні |
| Буфер обміну | OSC 52 вбудовано | Через сторонні крейти | Через `pyperclip` | `clipboardy` | `clipboard-go` |
| Доступність | Зони OSC 133 | Ні | Часткова | Ні | Ні |
| Профіль кольорів | Автовизначення + зниження палітри CIELAB | Автовизначення (наївне) | CSS-змінні | Лише Truecolor | Автовизначення |
| Тестування | Чиста `update`, знімки `Buffer` | Мок-термінал | Знімки `pytest` | `ink-testing-library` | Тестування моделей |

## Що Verum робить краще {#what-verum-does-better}

* **Графіка з коробки.** Kitty + Sixel + iTerm + запасний Braille — це
  один виклик функції (`create_graphics_renderer(caps, writer)`).
* **Структурована асинхронність.** `task(future)` запускається на тому
  самому виконавці, що стоїть за `core.async`; скасування підключене
  автоматично.
* **Перцептивна адаптація кольорів.** Відстань CIELAB дає правильний
  запасний колір на 16-колірних оболонках; наївна RGB-відстань (Ratatui,
  Bubble Tea) — ні.
* **Повні Flex + Grid.** Ratatui постачає лише `Constraint`; у Verum є
  CSS Flex Level 1 і CSS Grid Level 1 із одиницями `fr` та `minmax()`.
* **Сувора типізація наскрізь.** У Verum `Command<Msg>` параметризована;
  у Bubble Tea це `func() tea.Msg` із корисним навантаженням `interface{}`.

## Що Textual робить краще (сьогодні) {#what-textual-does-better-today}

* **Декларативний CSS.** TCSS у Textual — найергономічніша мова стилізації
  для термінала. Будівник `Theme` + `Style` у Verum еквівалентний за
  виразністю, але поступається стислістю для статичних тем оформлення. Це
  заплановано — див. [посібник зі стилізації та тем](./guides/styling-theming.md).
* **40+ віджетів.** Бібліотека віджетів Textual — найбільша в індустрії.
  Verum постачає 20 продакшн-віджетів; більшість відсутніх
  (`DataTable`, `Switch`, `TabbedContent`, `Markdown`, `DirectoryTree`)
  можна зібрати з наявних примітивів менш ніж за 200 рядків.
* **Веб-розгортання.** Застосунки Textual можуть працювати в браузері
  через `textual serve`. Шлях Verum тут іде через WASM + xterm.js; ще не
  випущено.

## Що робить краще підхід Ink/React {#what-ink-react-style-does-better}

* **Повторне використання компонентів.** Хуки React роблять спільне
  використання стану окремих віджетів між компонентами тривіальним.
  `StatefulWidget` у Verum з асоційованим типом `State` є еквівалентним,
  але потребує більше шаблонного коду.

## Нотатки щодо міграції {#migration-notes}

* **З Ratatui.** Рівень рендерингу (`Buffer`, `Frame`, `Widget`) збігається
  майже 1:1 — `Cell`, `set_string`, `set_style`, `get_mut` — тож
  перенесення віджетів є здебільшого синтаксичною вправою. Рівень `app`
  інший (TEA проти immediate); але якщо ваш застосунок на Ratatui
  використовував `tokio` + скінченний автомат станів, ви вже на півдорозі
  до TEA.
* **З Bubble Tea.** Архітектура Elm переноситься напряму.
  `tea.Cmd` ↔ `Command`; `tea.Sub` ↔ `Subscription`; `tea.Model.Update`
  ↔ `Model.update`; `tea.Model.View` ↔ `Model.view`. Найбільша відмінність:
  команди Verum типізовані параметром `Msg`, а не `interface{}`.
* **З Textual.** Реактивні атрибути стають явними переходами `Msg` в
  `update`. Правила CSS стають `Theme` + `Style` під час рендерингу.
  Спостерігачі за таймерами стають `Subscription.interval`.
