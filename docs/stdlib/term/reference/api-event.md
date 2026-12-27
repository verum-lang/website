---
sidebar_position: 5
title: API reference — events
description: Event, KeyEvent, MouseEvent, ResizeEvent, EventStream, AsyncEventStream, InputParser, Modifiers.
status: unverified
status_detail: "Event types, ANSI InputParser, and sync/async event streams are implemented in core.term.event; core-tests/term/event/{keys, types} remain unverified in INVENTORY.md."
---

# API reference — events

All types live in `core.term.event`.

## Quick start {#quick-start}

Construct keyboard events with modifiers, wrap them in `Event`, and inspect key predicates and names:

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

## `Event`

```verum
public type Event is
    | Key(KeyEvent)
    | Mouse(MouseEvent)
    | Resize(ResizeEvent)
    | Paste(Text)
    | FocusGained
    | FocusLost;
```

| Method | Signature |
| --- | --- |
| `is_key` | `fn is_key(&self) -> Bool` |
| `is_mouse` | `fn is_mouse(&self) -> Bool` |
| `is_resize` | `fn is_resize(&self) -> Bool` |
| `as_key` | `fn as_key(&self) -> Maybe<KeyEvent>` |
| `as_mouse` | `fn as_mouse(&self) -> Maybe<MouseEvent>` |

## `KeyEvent`

```verum
public type KeyEventKind is Press | Release | Repeat;
```

| Method | Signature |
| --- | --- |
| `code` | `fn code(&self) -> KeyCode` |
| `modifiers` | `fn modifiers(&self) -> Modifiers` |
| `kind` | `fn kind(&self) -> KeyEventKind` |
| `press` | `KeyEvent.press(code: KeyCode) -> KeyEvent` |
| `with_mods` | `KeyEvent.with_mods(code: KeyCode, mods: Modifiers) -> KeyEvent` |
| `is_ctrl_c` | `fn is_ctrl_c(&self) -> Bool` |
| `is_escape` | `fn is_escape(&self) -> Bool` |
| `is_enter` | `fn is_enter(&self) -> Bool` |

## `KeyCode`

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

| Method | Signature |
| --- | --- |
| `is_char` | `fn is_char(&self) -> Bool` |
| `as_char` | `fn as_char(&self) -> Maybe<Char>` |
| `is_function_key` | `fn is_function_key(&self) -> Bool` |
| `is_navigation` | `fn is_navigation(&self) -> Bool` |
| `name` | `fn name(&self) -> Text` |

Media and standalone modifier keys reported by the Kitty keyboard protocol are not modelled in `KeyCode`.

## `Modifiers`

```verum
public type Modifiers is { public bits: UInt8 };
```

| Method | Signature |
| --- | --- |
| `contains` | `fn contains(&self, flag: Modifiers) -> Bool` |
| `union` | `fn union(self, other: Modifiers) -> Modifiers` |
| `difference` | `fn difference(self, other: Modifiers) -> Modifiers` |
| `is_empty` | `fn is_empty(&self) -> Bool` |
| `to_text` | `fn to_text(&self) -> Text` |

| Constant | Bit |
|---|---|
| `Modifiers.NONE` | `0` |
| `Modifiers.SHIFT` | `0b0000_0001` |
| `Modifiers.CTRL` | `0b0000_0010` |
| `Modifiers.ALT` | `0b0000_0100` |
| `Modifiers.SUPER` | `0b0000_1000` |
| `Modifiers.HYPER` | `0b0001_0000` |
| `Modifiers.META` | `0b0010_0000` |

## `MouseEvent`

```verum
public type MouseEventKind is
    | Down(MouseButton) | Up(MouseButton) | Drag(MouseButton)
    | Moved
    | ScrollUp | ScrollDown | ScrollLeft | ScrollRight;

public type MouseButton is Left | Right | Middle;
```

| Method | Signature |
| --- | --- |
| `kind` | `fn kind(&self) -> MouseEventKind` |
| `position` | `fn position(&self) -> (Int, Int)` |
| `modifiers` | `fn modifiers(&self) -> Modifiers` |

The SGR decoder takes a button code and two positive 1-indexed coordinates, returning 0-indexed `(column, row)` positions. It returns `Maybe.None` for unsupported button reports, an invalid final byte, or an incomplete position. A button-free motion report yields `MouseEventKind.Moved`. The parser retains partial input between `feed` calls. See [XTerm mouse tracking](https://invisible-island.net/xterm/ctlseqs/ctlseqs.html#h2-Mouse-Tracking).

## `ResizeEvent`

```verum
public type ResizeEvent is {
    public columns: Int,
    public rows: Int,
};
```

Construct with `ResizeEvent.new(columns: Int, rows: Int) -> ResizeEvent`, and read dimensions via the public fields or `columns(&self) -> Int` and `rows(&self) -> Int`.

## `InputParser`

`InputParser` is a finite-state ANSI input decoder handling UTF-8 characters, control keys, CSI/SS3 sequences, OSC payloads, and SGR mouse reports.

```text
InputParser.new() -> InputParser
InputParser.feed(&mut self, data: &[Byte]) -> Int
InputParser.next_event(&mut self) -> Maybe<Event>
InputParser.has_pending(&self) -> Bool
InputParser.reset(&mut self)
```

`feed` processes a byte slice and returns the number of events recognized. `next_event` pops queued events in FIFO order. `reset` returns the state machine to its ground state, discarding any partial sequence.

## `EventStream`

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

The stream delivers queued events before it reads the descriptor again.
Use `poll_result(timeout)` to distinguish a timeout (`Result.Ok(Maybe.None)`), a
decoded event (`Result.Ok(Maybe.Some(event))`), and an input error (`Result.Err(error)`).
End of input reports `IoErrorKind.UnexpectedEof` after the last queued event. The
convenience methods `poll` and `try_read` return `Maybe.None` on a timeout or
input error. The stream must be the descriptor's only reader.

A single ESC byte starts a 30-millisecond wait for an Alt key or
terminal control sequence. If that interval expires, the stream emits
one Escape key event. Short polls share the same deadline. A second
byte received in time can turn the prefix into an arrow key or Alt key.

## `AsyncEventStream`

```text
AsyncEventStream.new(fd: FileDesc) -> AsyncEventStream
AsyncEventStream.stdin() -> AsyncEventStream
AsyncEventStream.next_event(&mut self) -> StreamNext<AsyncEventStream>

// Protocol implementations:
//   AsyncIterator<Item = Event>  (async fn next(&mut self) -> Maybe<Event>)
//   Stream<Item = Event>         (fn poll_next(&mut self, cx: &mut Context) -> Poll<Maybe<Event>>)
```

On Linux and macOS, `events.next_event()` returns a `StreamNext<AsyncEventStream>` for use in `select`. It polls the descriptor once per turn and retains partial input in the stream's parser. Dropping a pending future leaves the next event available to a subsequent consumer. EOF or a read error ends iteration with `Maybe.None`.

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

The VBC interpreter supports this descriptor path on macOS. Native macOS compilation can stop while proving the storage used for the fixed-size polling buffer.

## Mouse protocol helpers

Re-exported from both `core.term.event` and `core.term.event.mouse`:

```text
parse_sgr_mouse(params: &List<Int>, final_byte: Byte) -> Maybe<MouseEvent>
mouse_enable_sequence()  -> Text   // enable tracking (X10 + Any-event + SGR)
mouse_disable_sequence() -> Text   // disable tracking in reverse order
```
