---
sidebar_position: 5
title: "Довідник API — події"
description: "Event, KeyEvent, MouseEvent, ResizeEvent, EventStream, AsyncEventStream, InputParser та Modifiers."
locale: "uk"
canonicalId: "stdlib/term/reference/api-event"
canonicalSha256: "55e18813ed3398fc"
slug: "/uk/docs/stdlib/term/reference/api-event"
status: unverified
status_detail: "Типи подій, ANSI InputParser та синхронні/асинхронні потоки подій реалізовані в core.term.event; набори тестів core-tests/term/event/{keys, types} залишаються неперевіреними в INVENTORY.md."
---

# Довідник API — події {#api-reference-events}

Усі типи містяться в `core.term.event`.

## Швидкий старт {#quick-start}

Створюйте події клавіатури з модифікаторами, загортайте їх у `Event` та перевіряйте предикати й назви клавіш:

```verum
mount core.term.event.{Event, KeyEvent};
mount core.term.event.keys.{KeyCode, Modifiers};

fn main() {
    let ctrl_c = KeyEvent.with_mods(KeyCode.Char('c'), Modifiers.CTRL);
    assert(ctrl_c.is_ctrl_c());
    let ev = Event.Key(ctrl_c);
    assert(ev.is_key());
    let esc = KeyEvent.press(KeyCode.Escape);
    assert(esc.is_escape());
    assert_eq(KeyCode.Enter.name(), "Enter");
    print(f"term event ok: key={KeyCode.Enter.name()}, ctrl_c={ctrl_c.is_ctrl_c()}\n");
}
```

## `Event` {#event}

```verum
public type Event is
    | Key(KeyEvent)
    | Mouse(MouseEvent)
    | Resize(ResizeEvent)
    | Paste(Text)
    | FocusGained
    | FocusLost;
```

| Метод | Сигнатура |
| --- | --- |
| `is_key` | `fn is_key(&self) -> Bool` |
| `is_mouse` | `fn is_mouse(&self) -> Bool` |
| `is_resize` | `fn is_resize(&self) -> Bool` |
| `as_key` | `fn as_key(&self) -> Maybe<KeyEvent>` |
| `as_mouse` | `fn as_mouse(&self) -> Maybe<MouseEvent>` |

## `KeyEvent` {#keyevent}

```verum
public type KeyEventKind is Press | Release | Repeat;
```

| Метод | Сигнатура |
| --- | --- |
| `code` | `fn code(&self) -> KeyCode` |
| `modifiers` | `fn modifiers(&self) -> Modifiers` |
| `kind` | `fn kind(&self) -> KeyEventKind` |
| `press` | `KeyEvent.press(code: KeyCode) -> KeyEvent` |
| `with_mods` | `KeyEvent.with_mods(code: KeyCode, mods: Modifiers) -> KeyEvent` |
| `is_ctrl_c` | `fn is_ctrl_c(&self) -> Bool` |
| `is_escape` | `fn is_escape(&self) -> Bool` |
| `is_enter` | `fn is_enter(&self) -> Bool` |

## `KeyCode` {#keycode}

```verum
public type KeyCode is
    | Char(Char)
    | Fn(Int)               // Function keys F1..F35
    | Backspace | Enter  | Tab  | BackTab
    | Escape
    | Space | Delete | Insert
    | Left | Right | Up | Down
    | Home | End  | PageUp | PageDown
    | CapsLock | NumLock | ScrollLock
    | PrintScreen | Pause  | Menu
    | KeypadBegin           // Keypad 5 with numlock off
    | Null;                 // Ctrl+Space or a NUL byte
```

| Метод | Сигнатура |
| --- | --- |
| `is_char` | `fn is_char(&self) -> Bool` |
| `as_char` | `fn as_char(&self) -> Maybe<Char>` |
| `is_function_key` | `fn is_function_key(&self) -> Bool` |
| `is_navigation` | `fn is_navigation(&self) -> Bool` |
| `name` | `fn name(&self) -> Text` |

Мультимедійні клавіші та окремі клавіші-модифікатори, що надсилаються клавіатурним протоколом Kitty, у `KeyCode` не моделюються.

## `Modifiers` {#modifiers}

```verum
public type Modifiers is { public bits: UInt8 };
```

| Метод | Сигнатура |
| --- | --- |
| `contains` | `fn contains(&self, flag: Modifiers) -> Bool` |
| `union` | `fn union(self, other: Modifiers) -> Modifiers` |
| `difference` | `fn difference(self, other: Modifiers) -> Modifiers` |
| `is_empty` | `fn is_empty(&self) -> Bool` |
| `to_text` | `fn to_text(&self) -> Text` |

| Константа | Біт |
|---|---|
| `Modifiers.NONE` | `0` |
| `Modifiers.SHIFT` | `0b0000_0001` |
| `Modifiers.CTRL` | `0b0000_0010` |
| `Modifiers.ALT` | `0b0000_0100` |
| `Modifiers.SUPER` | `0b0000_1000` |
| `Modifiers.HYPER` | `0b0001_0000` |
| `Modifiers.META` | `0b0010_0000` |

## `MouseEvent` {#mouseevent}

```verum
public type MouseEventKind is
    | Down(MouseButton) | Up(MouseButton) | Drag(MouseButton)
    | Moved
    | ScrollUp | ScrollDown | ScrollLeft | ScrollRight;

public type MouseButton is Left | Right | Middle;
```

| Метод | Сигнатура |
| --- | --- |
| `kind` | `fn kind(&self) -> MouseEventKind` |
| `position` | `fn position(&self) -> (Int, Int)` |
| `modifiers` | `fn modifiers(&self) -> Modifiers` |

Декодер SGR приймає код кнопки та дві додатні координати з індексацією від 1, повертаючи позиції `(column, row)` з індексацією від 0. Він повертає `Maybe.None` для непідтримуваних звітів кнопок, некоректного завершального байта або неповної позиції. Звіт про рух без натиснутої кнопки дає `MouseEventKind.Moved`. Парсер зберігає часткове введення між викликами `feed`. Див. [XTerm mouse tracking](https://invisible-island.net/xterm/ctlseqs/ctlseqs.html#h2-Mouse-Tracking).

## `ResizeEvent` {#resizeevent}

```verum
public type ResizeEvent is {
    public columns: Int,
    public rows: Int,
};
```

Створюється за допомогою `ResizeEvent.new(columns: Int, rows: Int) -> ResizeEvent`, а розміри зчитуються через публічні поля або методи `columns(&self) -> Int` і `rows(&self) -> Int`.

## `InputParser` {#inputparser}

`InputParser` — скінченний автомат декодування ANSI-введення, який опрацьовує символи UTF-8, керівні клавіші, послідовності CSI/SS3, корисне навантаження OSC та звіти миші SGR.

```text
InputParser.new() -> InputParser
InputParser.feed(&mut self, data: &[Byte]) -> Int
InputParser.next_event(&mut self) -> Maybe<Event>
InputParser.has_pending(&self) -> Bool
InputParser.reset(&mut self)
```

`feed` опрацьовує зріз байтів і повертає кількість розпізнаних подій. `next_event` дістає події з черги в порядку FIFO. `reset` повертає автомат у початковий стан, відкидаючи незавершені послідовності.

## `EventStream` {#eventstream}

```text
EventStream.new(fd: FileDesc) -> EventStream
EventStream.stdin() -> EventStream
EventStream.poll(&mut self, timeout: Duration) -> Maybe<Event>
EventStream.poll_result(&mut self, timeout: Duration) -> IoResult<Maybe<Event>>
EventStream.read(&mut self) -> IoResult<Event>
EventStream.try_read(&mut self) -> Maybe<Event>
EventStream.drain_pending(&mut self) -> List<Event>
EventStream.reset(&mut self)
```

Потік спершу видає події з черги, перш ніж знову читати дескриптор. Використовуйте `poll_result(timeout)`, щоб розрізняти таймаут (`Result.Ok(Maybe.None)`), декодовану подію (`Result.Ok(Maybe.Some(event))`) та помилку введення (`Result.Err(error)`). Кінець введення повідомляє `IoErrorKind.UnexpectedEof` після останньої події в черзі. Допоміжні методи `poll` і `try_read` повертають `Maybe.None` у разі таймауту або помилки введення. Потік має бути єдиним читачем дескриптора.

Одиничний байт ESC запускає 30-мілісекундне очікування клавіші Alt або керівної послідовності термінала. Якщо цей інтервал спливає, потік видає одну подію клавіші Escape. Короткі опитування поділяють той самий дедлайн. Другий байт, отриманий вчасно, може перетворити префікс на стрілку або клавішу Alt.

## `AsyncEventStream` {#asynceventstream}

```text
AsyncEventStream.new(fd: FileDesc) -> AsyncEventStream
AsyncEventStream.stdin() -> AsyncEventStream
AsyncEventStream.next_event(&mut self) -> StreamNext<AsyncEventStream>

// Protocol implementations:
//   AsyncIterator<Item = Event>  (async fn next(&mut self) -> Maybe<Event>)
//   Stream<Item = Event>         (fn poll_next(&mut self, cx: &mut Context) -> Poll<Maybe<Event>>)
```

У Linux та macOS `events.next_event()` повертає `StreamNext<AsyncEventStream>` для використання в `select`. Він опитує дескриптор один раз за крок і зберігає часткове введення в парсері потоку. Скидання незавершеної футури залишає наступну подію доступною для наступного споживача. EOF або помилка читання завершують ітерацію значенням `Maybe.None`.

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

Інтерпретатор VBC підтримує цей шлях дескриптора в macOS. Нативна компіляція в macOS може зупинятися під час доведення сховища, що використовується для буфера опитування фіксованого розміру.

## Допоміжні функції протоколу миші {#mouse-protocol-helpers}

Реекспортуються як із `core.term.event`, так і з `core.term.event.mouse`:

```text
parse_sgr_mouse(params: &List<Int>, final_byte: Byte) -> Maybe<MouseEvent>
mouse_enable_sequence()  -> Text   // enable tracking (X10 + Any-event + SGR)
mouse_disable_sequence() -> Text   // disable tracking in reverse order
```
