---
sidebar_position: 4
title: Клавиатура и мышь
description: Обработка ввода на всех уровнях — от сопоставления KeyCode до событий мыши SGR.
locale: "ru"
canonicalId: "stdlib/term/guides/keyboard-mouse"
canonicalSha256: "fa3cbab54158e0cb"
slug: "/ru/docs/stdlib/term/guides/keyboard-mouse"
status: partial
status_detail: "Руководство по обработке клавиатуры и SGR-событий мыши в core.term.event; core-tests/term/event/{keys, types} проходят в интерпретаторе (частичное покрытие), тогда как разбор живого ввода TTY и паритет нативного AOT требуют отдельной валидации."
---

# Клавиатура и мышь {#keyboard-mouse}

## Быстрый старт {#quick-start}

Создайте значения `KeyEvent` и `ResizeEvent` и проверьте вспомогательные методы модификаторов, имён клавиш и типов событий:

```verum
mount core.term.event.keys.{KeyCode, Modifiers};
mount core.term.event.types.{Event, KeyEvent, ResizeEvent};

fn main() {
    let quit_key = KeyEvent.with_mods(KeyCode.Char('q'), Modifiers.CTRL);
    let enter_key = KeyEvent.press(KeyCode.Enter);
    let ev = Event.Key(enter_key);
    let resize = ResizeEvent.new(120, 40);
    assert(ev.is_key());
    assert(enter_key.is_enter());
    assert_eq(resize.columns(), 120);
    assert_eq(KeyCode.Enter.name(), "Enter");
    let _q = quit_key;
    print(f"term keys ok: {resize.columns()}x{resize.rows()}");
}
```

## События клавиатуры {#key-events}

Ввод с клавиатуры поступает как `Event.Key(ke)`. Код клавиши можно получить через `ke.code()`, а флаги модификаторов проверить через `ke.modifiers()`. ANSI-парсер `InputParser` формирует `KeyEventKind.Press` для распознанных клавиатурных последовательностей.

### Сопоставление с образцом {#matching}

```verum
match event {
    Event.Key(ke) => match ke.code() {
        KeyCode.Char('q') if ke.modifiers().is_empty() => quit(),
        KeyCode.Char('s') if ke.modifiers().contains(Modifiers.CTRL) => save(),
        KeyCode.Fn(5) => refresh(),        // вариант называется `Fn`, а не `F`
        KeyCode.Escape | KeyCode.Char('q') => quit(),
        _ => {}
    },
    _ => {}
}
```

### Распространённые паттерны {#common-patterns}

* **Навигация в стиле Vim** — `KeyCode.Char('j') | KeyCode.Down` в одной ветке.
* **Глобальные горячие клавиши** — перехватывайте в `handle_event` до диспетчеризации по режимам:
  ```verum
  if let Event.Key(ke) = &event {
      if ke.is_ctrl_c() { return Some(Msg.Quit); }
  }
  ```
* **Переключение режимов** — храните `Mode` в модели и сопоставляйте его в первую очередь.

## События мыши {#mouse-events}

В режиме SGR отчёт мыши приходит как `Event.Mouse(me)`. Парсер преобразует единичную нумерацию столбцов и строк терминала в нулевую позицию. Используйте `me.kind()`, чтобы различать нажатия кнопок, перемещение и колесо прокрутки. Состояния Shift, Alt и Ctrl по-прежнему доступны через `me.modifiers()`.

Варианты `MouseEventKind`:

* `Down(button)` / `Up(button)` / `Drag(button)` с `button: Left | Right | Middle`
* `Moved` — движение указателя над терминалом без нажатых кнопок
* `ScrollUp` / `ScrollDown` / `ScrollLeft` / `ScrollRight`

### Проверка попадания {#hit-testing}

```verum
let r = some_widget_area;
let (column, row) = me.position();
if r.contains(column, row) {
    // щелчок внутри виджета
}
```

### Обработка перетаскивания {#drag-handling}

Храните в состоянии флаг `dragging: Bool` и обрабатывайте `Drag(button)`, пока он установлен. `SplitState.handle_mouse` демонстрирует этот паттерн.

## События вставки {#paste-events}

`RawTerminal.set_bracketed_paste(true)` переключает режим 2004 (`?2004h` / `?2004l`), но `Terminal.enter()` не включает режим 2004 автоматически, а `InputParser` сейчас порождает `Event.Paste(Text)` только при декодировании ответов буфера обмена OSC 52, а не последовательностей вставки в скобках CSI `200~` / `201~`.

## События фокуса {#focus-events}

`Event.FocusGained` / `Event.FocusLost` в терминалах, поддерживающих режим 1004. Полезно для:

* приостановки анимаций и таймеров, когда окно находится в фоне
* отображения индикатора «идёт редактирование» в приглашениях командной оболочки
* обновления данных, которые могли измениться, пока окно не было в фокусе

## Диспетчеры по умолчанию {#default-dispatchers}

Типы состояния интерактивных виджетов предоставляют вспомогательные методы обработки клавиш, возвращающие `Bool`:

| Тип состояния | Метод и привязки |
|---|---|
| `TextInputState` | `handle_key(&mut self, ke: KeyEvent) -> Bool` — в стиле Emacs (см. [справочник](../reference/api-widgets.md#textinput)) |
| `TextAreaState` | `handle_key(&mut self, ke: KeyEvent) -> Bool` — облегчённый Emacs + Enter вставляет перевод строки |
| `DropdownState` | `handle_key(&mut self, d: &Dropdown<T>, ke: KeyEvent) -> Bool` — Up/Down/PgUp/PgDn/Home/End/Enter/Esc/Backspace для поиска |
| `SplitState` | `handle_resize_key(&mut self, split: &TermSplit, area: Rect, ke: KeyEvent, step: Int) -> Bool` — изменение размера по Ctrl+Стрелка |

Ваш `handle_event` должен:

1. Сначала обработать глобальные горячие клавиши.
2. Передать событие в `handle_key` виджета в фокусе.
3. Перейти к действиям уровня приложения.

```verum
fn handle_event(&self, event: Event) -> Maybe<Msg> {
    let Event.Key(ke) = event else { return None; };

    // Глобальные
    if ke.is_ctrl_c() { return Some(Msg.Quit); }

    // По виду виджета в фокусе
    match self.focus {
        FocusSearch => Some(Msg.SearchKey(ke)),
        FocusList   => match ke.code() {
            KeyCode.Up   => Some(Msg.ListUp),
            KeyCode.Down => Some(Msg.ListDown),
            _ => None,
        },
    }
}
```

Затем в `update`:

```verum
Msg.SearchKey(ke) => {
    let _ = self.search.handle_key(ke);
    none()
}
```
