---
sidebar_position: 5
title: "Довідник API — події"
description: "Типи та потоки подій термінала: Event, KeyEvent, MouseEvent, EventStream, InputParser, Modifiers."
locale: "uk"
canonicalId: "stdlib/term/reference/api-event"
canonicalSha256: "aea1fab139df42e3"
slug: "/uk/docs/stdlib/term/reference/api-event"
---

# Довідник API — події {#api-reference-events}

Усі типи містяться в `core.term.event`.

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
    | Fn(Int)               // F1..F35 — варіант називається `Fn`, а не `F`
    | Backspace | Enter  | Tab  | BackTab
    | Escape                // не `Esc`
    | Space | Delete | Insert
    | Left | Right | Up | Down
    | Home | End  | PageUp | PageDown
    | CapsLock | NumLock | ScrollLock
    | PrintScreen | Pause  | Menu
    | KeypadBegin           // клавіша 5 на цифровому блоці з вимкненим NumLock
    | Null;                 // Ctrl+Space або байт NUL
```

Тут немає ні `Media(MediaKey)`, ні `Modifier(ModifierKey)` — клавіші
медіа та модифікаторів, про які повідомляє протокол Kitty, тут не
змодельовані. `KeypadBegin` та `Null` справді присутні, хоча раніше були
відсутні.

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

Декодер SGR приймає код кнопки та дві додатні координати. Він повертає
`Maybe.None` для непідтримуваних звітів кнопок, некоректного фінального
байта або неповної позиції. Повідомлення про рух без натиснутої кнопки
дає `Moved`. Парсер зберігає частковий ввід між викликами `feed`.
[Відстеження миші XTerm](https://invisible-island.net/xterm/ctlseqs/ctlseqs.html#h2-Mouse-Tracking)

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

Потік видає поставлені в чергу події, перш ніж знову читати з
дескриптора. Використовуйте `poll_result(timeout)`, щоб розрізняти
тайм-аут (`Ok(None)`), декодовану подію (`Ok(Some(event))`) і помилку
вводу (`Err(error)`). Кінець вводу повідомляє `UnexpectedEof` після
останньої події з черги. Допоміжні методи `poll` і `try_read` повертають
`None` при тайм-ауті або помилці вводу. Потік має бути єдиним читачем
цього дескриптора.

Одиночний байт ESC запускає 30-мілісекундне очікування клавіші Alt або
керівної послідовності термінала. Якщо цей інтервал спливає, потік видає
одну подію клавіші Escape. Короткі опитування поділяють той самий
дедлайн. Другий байт, отриманий вчасно, може перетворити префікс на
клавішу зі стрілкою або комбінацію з Alt.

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

У Linux і macOS `events.next_event()` повертає `StreamNext<AsyncEventStream>`
для використання в `select`. Він опитує дескриптор один раз за такт і
зберігає частковий ввід у парсері потоку. Скидання (drop) незавершеного
future залишає наступну подію доступною для подальшого споживача. EOF або
помилка читання завершує ітерацію значенням `Maybe.None`.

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

Інтерпретатор VBC (байткод Verum) підтримує цей шлях дескриптора на macOS. Нативна
компіляція під macOS може зупинятися під час доведення пам'яті, що
використовується для буфера опитування фіксованого розміру.

## Допоміжні функції протоколу миші {#mouse-protocol-helpers}

```verum
mount core.term.event.mouse.*;

fn parse_sgr_mouse(params: &List<Int>, final_byte: Byte) -> Maybe<MouseEvent>;
fn mouse_enable_sequence()  -> Text;   // увімкнути відстеження (X10 + Any + SGR)
fn mouse_disable_sequence() -> Text;
```
