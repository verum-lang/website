---
sidebar_position: 5
title: API reference — events
description: Event, KeyEvent, MouseEvent, EventStream, InputParser, Modifiers.
---

# API reference — events

All types live in `core.term.event`.

## `Event`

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

## `KeyEvent`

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

## `KeyCode`

```verum
public type KeyCode is
    | Char(Char)
    | Fn(Int)               // F1..F35 — the variant is `Fn`, not `F`
    | Backspace | Enter  | Tab  | BackTab
    | Escape                // not `Esc`
    | Space | Delete | Insert
    | Left | Right | Up | Down
    | Home | End  | PageUp | PageDown
    | CapsLock | NumLock | ScrollLock
    | PrintScreen | Pause  | Menu
    | KeypadBegin           // keypad 5 with numlock off
    | Null;                 // Ctrl+Space or a NUL byte
```

There is no `Media(MediaKey)` and no `Modifier(ModifierKey)` — the
media and modifier keys the Kitty protocol reports are not modelled
here. `KeypadBegin` and `Null` are real and were missing.

## `Modifiers`

```verum
public type Modifiers is { bits: UInt8 };

implement Modifiers {
    fn contains(&self, flag: Modifiers) -> Bool;
    fn union(self, other: Modifiers)      -> Modifiers;
    fn difference(self, other: Modifiers) -> Modifiers;
    fn is_empty(&self) -> Bool;           // `is_empty`, not `empty`
    fn to_text(&self) -> Text;
}
```

| constant | | |
|---|---|---|
| `Modifiers.NONE` | | |
| `Modifiers.SHIFT` | `Modifiers.CTRL` | |
| `Modifiers.ALT` | `Modifiers.SUPER` | |
| `Modifiers.HYPER` | `Modifiers.META` | |

## `MouseEvent`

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

The SGR decoder takes a button code and two positive coordinates. It returns
`Maybe.None` for unsupported button reports, an invalid final byte, or an
incomplete position. A button-free motion report yields `Moved`. The parser
retains partial input between `feed` calls. [XTerm mouse tracking](https://invisible-island.net/xterm/ctlseqs/ctlseqs.html#h2-Mouse-Tracking)

## `EventStream`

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

The stream delivers queued events before it reads the descriptor again.
Use `poll_result(timeout)` to distinguish a timeout (`Ok(None)`), a
decoded event (`Ok(Some(event))`), and an input error (`Err(error)`).
End of input reports `UnexpectedEof` after the last queued event. The
convenience methods `poll` and `try_read` return `None` on a timeout or
input error. The stream must be the descriptor’s only reader.

A single ESC byte starts a 30-millisecond wait for an Alt key or
terminal control sequence. If that interval expires, the stream emits
one Escape key event. Short polls share the same deadline. A second
byte received in time can turn the prefix into an arrow key or Alt key.

## `AsyncEventStream`

```verum
public type AsyncEventStream is { ... };

AsyncEventStream.new(fd: FileDesc) -> AsyncEventStream
AsyncEventStream.stdin() -> AsyncEventStream

implement AsyncIterator for AsyncEventStream {
    type Item = Event;
    async fn next(&mut self) -> Maybe<Event>
}
```

On Linux and macOS, `events.next_event()` returns a `StreamNext<AsyncEventStream>` for use in `select`. It polls the descriptor once per turn and retains partial input in the stream’s parser. Dropping a pending future leaves the next event available to a subsequent consumer. EOF or a read error ends iteration with `Maybe.None`.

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

```verum
mount core.term.event.mouse.*;

fn parse_sgr_mouse(params: &List<Int>, final_byte: Byte) -> Maybe<MouseEvent>;
fn mouse_enable_sequence()  -> Text;   // enable tracking (X10 + Any + SGR)
fn mouse_disable_sequence() -> Text;
```
