---
sidebar_position: 4
title: "Клавіатура та миша"
description: "Обробка вводу на кожному рівні — від зіставлення зі зразком для KeyCode до SGR-миші."
locale: "uk"
canonicalId: "stdlib/term/guides/keyboard-mouse"
canonicalSha256: "fa3cbab54158e0cb"
slug: "/uk/docs/stdlib/term/guides/keyboard-mouse"
status: partial
status_detail: "Посібник з обробки клавіатури та SGR-миші в core.term.event; core-tests/term/event/{keys, types} проходять в інтерпретаторі (partial), тоді як розбір живого вводу TTY та паритет нативного AOT потребують окремої валідації."
---

# Клавіатура та миша {#keyboard-mouse}

## Швидкий старт {#quick-start}

Створіть значення `KeyEvent` і `ResizeEvent` та перевірте допоміжні методи для модифікаторів, назв клавіш і типів подій:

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

## Події клавіатури {#key-events}

Ввід із клавіатури надходить як `Event.Key(ke)`. Зчитуйте код клавіші через `ke.code()` та перевіряйте прапорці модифікаторів через `ke.modifiers()`. ANSI-парсер `InputParser` генерує `KeyEventKind.Press` для розпізнаних послідовностей клавіш.

### Зіставлення {#matching}

```verum
match event {
    Event.Key(ke) => match ke.code() {
        KeyCode.Char('q') if ke.modifiers().is_empty() => quit(),
        KeyCode.Char('s') if ke.modifiers().contains(Modifiers.CTRL) => save(),
        KeyCode.Fn(5) => refresh(),        // варіант називається `Fn`, а не `F`
        KeyCode.Escape | KeyCode.Char('q') => quit(),
        _ => {}
    },
    _ => {}
}
```

### Типові шаблони {#common-patterns}

* **Навігація в стилі Vim** — `KeyCode.Char('j') | KeyCode.Down` в одній гілці.
* **Глобальні гарячі клавіші** — перехоплюйте до диспетчеризації за режимами в `handle_event`:
  ```verum
  if let Event.Key(ke) = &event {
      if ke.is_ctrl_c() { return Some(Msg.Quit); }
  }
  ```
* **Перемикачі режимів** — зберігайте `Mode` у моделі й спочатку зіставляйте саме його.

## Події миші {#mouse-events}

У режимі SGR звіт про дії миші надходить як `Event.Mouse(me)`. Парсер перетворює 1-індексовані стовпець і рядок термінала на 0-індексовану позицію. Використовуйте `me.kind()`, щоб розрізняти дії кнопок, рух і коліщатко прокрутки. Shift, Alt та Ctrl залишаються доступними через `me.modifiers()`.

Варіанти `MouseEventKind`:

* `Down(button)` / `Up(button)` / `Drag(button)` із `button: Left | Right | Middle`
* `Moved` — переміщення вказівника над терміналом без натиснутої кнопки
* `ScrollUp` / `ScrollDown` / `ScrollLeft` / `ScrollRight`

### Перевірка влучання (hit testing) {#hit-testing}

```verum
let r = some_widget_area;
let (column, row) = me.position();
if r.contains(column, row) {
    // клацнули всередині віджета
}
```

### Обробка перетягування {#drag-handling}

Зберігайте прапорець `dragging: Bool` у стані й обробляйте `Drag(button)`, доки його встановлено. `SplitState.handle_mouse` демонструє цей шаблон.

## Події вставки {#paste-events}

`RawTerminal.set_bracketed_paste(true)` перемикає режим 2004 (`?2004h` / `?2004l`),
проте `Terminal.enter()` не вмикає режим 2004 автоматично, а `InputParser`
наразі генерує `Event.Paste(Text)` лише під час декодування відповідей буфера обміну OSC 52,
а не послідовностей дужкової вставки CSI `200~` / `201~`.

## Події фокусу {#focus-events}

`Event.FocusGained` / `Event.FocusLost` на терміналах, що підтримують режим 1004. Корисно для:

* призупинення анімацій і таймерів, коли вікно перебуває у фоні
* виведення маркера «зараз редагується» для командних рядків оболонки
* оновлення даних, які могли змінитися, поки вікно було неактивним

## Стандартні диспетчери {#default-dispatchers}

Типи стану інтерактивних віджетів надають допоміжні методи обробки клавіш, які повертають `Bool`:

| Тип стану | Метод і прив'язки |
|---|---|
| `TextInputState` | `handle_key(&mut self, ke: KeyEvent) -> Bool` — у стилі Emacs (див. [довідник](../reference/api-widgets.md#textinput)) |
| `TextAreaState` | `handle_key(&mut self, ke: KeyEvent) -> Bool` — спрощений Emacs + Enter вставляє новий рядок |
| `DropdownState` | `handle_key(&mut self, d: &Dropdown<T>, ke: KeyEvent) -> Bool` — Up/Down/PgUp/PgDn/Home/End/Enter/Esc/Backspace для пошуку |
| `SplitState` | `handle_resize_key(&mut self, split: &TermSplit, area: Rect, ke: KeyEvent, step: Int) -> Bool` — зміна розміру через Ctrl+Стрілки |

Ваш `handle_event` має:

1. Спочатку обробляти глобальні гарячі клавіші.
2. Передавати керування методу `handle_key` сфокусованого віджета.
3. Переходити до дій рівня застосунку як запасного варіанта.

```verum
fn handle_event(&self, event: Event) -> Maybe<Msg> {
    let Event.Key(ke) = event else { return None; };

    // Глобальні
    if ke.is_ctrl_c() { return Some(Msg.Quit); }

    // Для сфокусованого віджета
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

Далі в `update`:

```verum
Msg.SearchKey(ke) => {
    let _ = self.search.handle_key(ke);
    none()
}
```
