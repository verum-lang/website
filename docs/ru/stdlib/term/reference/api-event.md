---
sidebar_position: 5
title: "Справочник API — события"
description: "События терминала: Event, KeyEvent, MouseEvent, EventStream, InputParser, Modifiers."
locale: "ru"
canonicalId: "stdlib/term/reference/api-event"
canonicalSha256: "aea1fab139df42e3"
slug: "/ru/docs/stdlib/term/reference/api-event"
---

# Справочник API — события {#api-reference-events}

Все типы находятся в модуле `core.term.event`.

## `Event` {#event}

```verum
public type Event is
    | Key(KeyEvent)
    | Mouse(MouseEvent)
    | Resize(ResizeEvent)
    | Paste(Text)
    | FocusGained
    | FocusLost;

implement Event {
    fn is_key(&self)    -> Bool;
    fn is_mouse(&self)  -> Bool;
    fn is_resize(&self) -> Bool;
    fn as_key(&self)    -> Maybe<KeyEvent>;
    fn as_mouse(&self)  -> Maybe<MouseEvent>;
}
```

## `KeyEvent` {#keyevent}

```verum
public type KeyEventKind is Press | Release | Repeat;

implement KeyEvent {
    fn code(&self) -> KeyCode;
    fn modifiers(&self) -> Modifiers;
    fn kind(&self) -> KeyEventKind;
    fn press(code: KeyCode) -> KeyEvent;
    fn with_mods(code: KeyCode, mods: Modifiers) -> KeyEvent;
    fn is_ctrl_c(&self) -> Bool;
    fn is_escape(&self) -> Bool;
    fn is_enter(&self)  -> Bool;
}
```

## `KeyCode` {#keycode}

```verum
public type KeyCode is
    | Char(Char)
    | Fn(Int)               // F1..F35 — вариант называется `Fn`, а не `F`
    | Backspace | Enter  | Tab  | BackTab
    | Escape                // не `Esc`
    | Space | Delete | Insert
    | Left | Right | Up | Down
    | Home | End  | PageUp | PageDown
    | CapsLock | NumLock | ScrollLock
    | PrintScreen | Pause  | Menu
    | KeypadBegin           // клавиша 5 на цифровой клавиатуре при выключенном NumLock
    | Null;                 // Ctrl+Space или байт NUL
```

Вариантов `Media(MediaKey)` и `Modifier(ModifierKey)` нет — мультимедийные клавиши
и отдельные клавиши-модификаторы, о которых сообщает протокол Kitty, здесь не
моделируются. Варианты `KeypadBegin` и `Null` реально существуют и ранее не были отражены.

## `Modifiers` {#modifiers}

```verum
public type Modifiers is { bits: UInt8 };

implement Modifiers {
    fn contains(&self, flag: Modifiers) -> Bool;
    fn union(self, other: Modifiers)      -> Modifiers;
    fn difference(self, other: Modifiers) -> Modifiers;
    fn is_empty(&self) -> Bool;           // `is_empty`, а не `empty`
    fn to_text(&self) -> Text;
}
```

| константа | | |
|---|---|---|
| `Modifiers.NONE` | | |
| `Modifiers.SHIFT` | `Modifiers.CTRL` | |
| `Modifiers.ALT` | `Modifiers.SUPER` | |
| `Modifiers.HYPER` | `Modifiers.META` | |

## `MouseEvent` {#mouseevent}

```verum
implement MouseEvent {
    fn kind(&self) -> MouseEventKind;
    fn position(&self) -> (Int, Int);
    fn modifiers(&self) -> Modifiers;
}

public type MouseEventKind is
    | Down(MouseButton) | Up(MouseButton) | Drag(MouseButton)
    | Moved
    | ScrollUp | ScrollDown | ScrollLeft | ScrollRight;

public type MouseButton is Left | Right | Middle;
```

Декодер SGR принимает код кнопки и две положительные координаты. Он возвращает
`Maybe.None` при неподдерживаемых сообщениях о кнопках, недопустимом завершающем
байте или неполной позиции. Отчёт о перемещении без нажатых кнопок даёт `Moved`.
Парсер сохраняет неполные входные данные между вызовами `feed`. [Отслеживание мыши XTerm](https://invisible-island.net/xterm/ctlseqs/ctlseqs.html#h2-Mouse-Tracking)

## `EventStream` {#eventstream}

```verum
public type EventStream is { ... };

EventStream.new(fd: FileDesc) -> EventStream
EventStream.stdin() -> EventStream
    fn poll(&mut self, timeout: Duration) -> Maybe<Event>
    fn poll_result(&mut self, timeout: Duration) -> IoResult<Maybe<Event>>
    fn read(&mut self) -> IoResult<Event>
    fn try_read(&mut self) -> Maybe<Event>
    fn drain_pending(&mut self) -> List<Event>
    fn reset(&mut self)
```

Поток выдаёт события из очереди до повторного чтения дескриптора.
Используйте `poll_result(timeout)`, чтобы различать тайм-аут (`Ok(None)`),
декодированное событие (`Ok(Some(event))`) и ошибку ввода (`Err(error)`).
Конец ввода сообщает об ошибке `UnexpectedEof` после последнего события из очереди.
Вспомогательные методы `poll` и `try_read` возвращают `None` при тайм-ауте или
ошибке ввода. Поток должен быть единственным читателем данного дескриптора.

Одиночный байт ESC запускает 30-миллисекундное ожидание клавиши Alt или
управляющей последовательности терминала. Если этот интервал истекает, поток
генерирует одно событие клавиши Escape. Короткие опросы (`poll`) разделяют этот же
крайний срок. Второй байт, полученный вовремя, может превратить префикс в клавишу
со стрелкой или клавишу с модификатором Alt.

## `AsyncEventStream` {#asynceventstream}

```verum
public type AsyncEventStream is { ... };

AsyncEventStream.new(fd: FileDesc) -> AsyncEventStream
AsyncEventStream.stdin() -> AsyncEventStream

implement AsyncIterator for AsyncEventStream {
    type Item = Event;
    async fn next(&mut self) -> Maybe<Event>
}
```

На Linux и macOS вызов `events.next_event()` возвращает `StreamNext<AsyncEventStream>`
для использования в `select`. Он опрашивает дескриптор один раз за итерацию и
сохраняет неполные входные данные в парсере потока. Отмена (drop) ожидающей футуры
оставляет следующее событие доступным для последующего потребителя. EOF или ошибка
чтения завершают итерацию значением `Maybe.None`.

```verum
mount core.async.future.ready;
mount core.term.event.{AsyncEventStream, Event};

async fn event_if_ready(events: &mut AsyncEventStream) -> Maybe<Event> {
    select biased {
        event = events.next_event().await => event,
        _ = ready(()).await => Maybe.None,
    }
}
```

Интерпретатор VBC поддерживает этот путь через дескриптор на macOS. Нативная
компиляция под macOS может остановиться на этапе доказательства хранилища,
используемого для буфера опроса фиксированного размера.

## Вспомогательные функции протокола мыши {#mouse-protocol-helpers}

```verum
mount core.term.event.mouse.*;

fn parse_sgr_mouse(params: &List<Int>, final_byte: Byte) -> Maybe<MouseEvent>;
fn mouse_enable_sequence()  -> Text;   // включить отслеживание (X10 + Any + SGR)
fn mouse_disable_sequence() -> Text;
```
