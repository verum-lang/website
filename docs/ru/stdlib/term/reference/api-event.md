---
sidebar_position: 5
title: "Справочник API — события"
description: "Event, KeyEvent, MouseEvent, ResizeEvent, EventStream, AsyncEventStream, InputParser и Modifiers."
locale: "ru"
canonicalId: "stdlib/term/reference/api-event"
canonicalSha256: "55e18813ed3398fc"
slug: "/ru/docs/stdlib/term/reference/api-event"
status: unverified
status_detail: "Типы событий, ANSI-парсер InputParser и синхронные/асинхронные потоки событий реализованы в core.term.event; core-tests/term/event/{keys, types} остаются непроверенными в INVENTORY.md."
---

# Справочник API — события {#api-reference-events}

Все типы находятся в `core.term.event`.

## Быстрый старт {#quick-start}

Создавайте события клавиатуры с модификаторами, оборачивайте их в `Event` и проверяйте предикаты и имена клавиш:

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

Мультимедийные клавиши и отдельные клавиши-модификаторы, сообщаемые клавиатурным протоколом Kitty, в `KeyCode` не моделируются.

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

| Константа | Бит |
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

Декодер SGR принимает код кнопки и две положительные координаты с индексацией от 1, возвращая позиции `(column, row)` с индексацией от 0. Он возвращает `Maybe.None` при неподдерживаемых отчётах кнопок, недопустимом завершающем байте или неполной позиции. Отчёт о перемещении без нажатых кнопок даёт `MouseEventKind.Moved`. Парсер сохраняет неполный ввод между вызовами `feed`. См. [XTerm mouse tracking](https://invisible-island.net/xterm/ctlseqs/ctlseqs.html#h2-Mouse-Tracking).

## `ResizeEvent` {#resizeevent}

```verum
public type ResizeEvent is {
    public columns: Int,
    public rows: Int,
};
```

Создаётся с помощью `ResizeEvent.new(columns: Int, rows: Int) -> ResizeEvent`, а размеры считываются через публичные поля или методы `columns(&self) -> Int` и `rows(&self) -> Int`.

## `InputParser` {#inputparser}

`InputParser` — конечный автомат декодирования ANSI-ввода, обрабатывающий символы UTF-8, управляющие клавиши, последовательности CSI/SS3, полезную нагрузку OSC и отчёты мыши SGR.

```text
InputParser.new() -> InputParser
InputParser.feed(&mut self, data: &[Byte]) -> Int
InputParser.next_event(&mut self) -> Maybe<Event>
InputParser.has_pending(&self) -> Bool
InputParser.reset(&mut self)
```

`feed` обрабатывает срез байтов и возвращает число распознанных событий. `next_event` извлекает события из очереди в порядке FIFO. `reset` возвращает автомат в исходное состояние, отбрасывая незавершённые последовательности.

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

Поток сначала выдаёт уже поставленные в очередь события, прежде чем снова читать дескриптор. Используйте `poll_result(timeout)`, чтобы различать таймаут (`Result.Ok(Maybe.None)`), декодированное событие (`Result.Ok(Maybe.Some(event))`) и ошибку ввода (`Result.Err(error)`). Конец ввода сообщает `IoErrorKind.UnexpectedEof` после последнего события из очереди. Вспомогательные методы `poll` и `try_read` возвращают `Maybe.None` при таймауте или ошибке ввода. Поток должен быть единственным читателем дескриптора.

Одиночный байт ESC запускает 30-миллисекундное ожидание клавиши Alt или управляющей последовательности терминала. По истечении этого интервала поток выдаёт одно событие клавиши Escape. Короткие опросы разделяют один и тот же дедлайн. Второй байт, поступивший вовремя, может превратить префикс в стрелку или клавишу Alt.

## `AsyncEventStream` {#asynceventstream}

```text
AsyncEventStream.new(fd: FileDesc) -> AsyncEventStream
AsyncEventStream.stdin() -> AsyncEventStream
AsyncEventStream.next_event(&mut self) -> StreamNext<AsyncEventStream>

// Protocol implementations:
//   AsyncIterator<Item = Event>  (async fn next(&mut self) -> Maybe<Event>)
//   Stream<Item = Event>         (fn poll_next(&mut self, cx: &mut Context) -> Poll<Maybe<Event>>)
```

В Linux и macOS `events.next_event()` возвращает `StreamNext<AsyncEventStream>` для использования в `select`. Он опрашивает дескриптор один раз за шаг и сохраняет неполный ввод в парсере потока. Отбрасывание незавершённой футуры оставляет следующее событие доступным для последующего потребителя. EOF или ошибка чтения завершают итерацию значением `Maybe.None`.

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

Интерпретатор VBC поддерживает этот путь работы с дескриптором на macOS. Нативная компиляция на macOS может останавливаться при проверке хранилища, используемого для буфера опроса фиксированного размера.

## Вспомогательные функции протокола мыши {#mouse-protocol-helpers}

Реэкспортируются как из `core.term.event`, так и из `core.term.event.mouse`:

```text
parse_sgr_mouse(params: &List<Int>, final_byte: Byte) -> Maybe<MouseEvent>
mouse_enable_sequence()  -> Text   // enable tracking (X10 + Any-event + SGR)
mouse_disable_sequence() -> Text   // disable tracking in reverse order
```
