---
sidebar_position: 5
title: "API-Referenz – Ereignisse"
description: "Event, KeyEvent, MouseEvent, ResizeEvent, EventStream, AsyncEventStream, InputParser und Modifiers."
locale: "de"
canonicalId: "stdlib/term/reference/api-event"
canonicalSha256: "55e18813ed3398fc"
slug: "/de/docs/stdlib/term/reference/api-event"
status: unverified
status_detail: "Ereignistypen, ANSI InputParser sowie synchrone und asynchrone Ereignis-Streams sind in core.term.event implementiert; core-tests/term/event/{keys, types} sind in INVENTORY.md weiterhin unverifiziert."
---

# API-Referenz – Ereignisse {#api-reference-events}

Alle Typen liegen in `core.term.event`.

## Schnellstart {#quick-start}

Erzeugen Sie Tastaturereignisse mit Modifikatoren, verpacken Sie sie in `Event` und prüfen Sie Tastenprädikate sowie -namen:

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

| Methode | Signatur |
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

| Methode | Signatur |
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

| Methode | Signatur |
| --- | --- |
| `is_char` | `fn is_char(&self) -> Bool` |
| `as_char` | `fn as_char(&self) -> Maybe<Char>` |
| `is_function_key` | `fn is_function_key(&self) -> Bool` |
| `is_navigation` | `fn is_navigation(&self) -> Bool` |
| `name` | `fn name(&self) -> Text` |

Medien- und eigenständige Modifikatortasten des Kitty-Tastaturprotokolls werden in `KeyCode` nicht modelliert.

## `Modifiers` {#modifiers}

```verum
public type Modifiers is { public bits: UInt8 };
```

| Methode | Signatur |
| --- | --- |
| `contains` | `fn contains(&self, flag: Modifiers) -> Bool` |
| `union` | `fn union(self, other: Modifiers) -> Modifiers` |
| `difference` | `fn difference(self, other: Modifiers) -> Modifiers` |
| `is_empty` | `fn is_empty(&self) -> Bool` |
| `to_text` | `fn to_text(&self) -> Text` |

| Konstante | Bit |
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

| Methode | Signatur |
| --- | --- |
| `kind` | `fn kind(&self) -> MouseEventKind` |
| `position` | `fn position(&self) -> (Int, Int)` |
| `modifiers` | `fn modifiers(&self) -> Modifiers` |

Der SGR-Decoder erwartet einen Tastencode sowie zwei positive 1-basierte Koordinaten und liefert 0-basierte Positionen `(column, row)`. Bei nicht unterstützten Tastenmeldungen, ungültigem Abschlussbyte oder unvollständiger Position gibt er `Maybe.None` zurück. Eine Bewegungs­meldung ohne gedrückte Taste ergibt `MouseEventKind.Moved`. Der Parser behält unvollständige Eingaben zwischen `feed`-Aufrufen bei. Siehe [XTerm Mouse Tracking](https://invisible-island.net/xterm/ctlseqs/ctlseqs.html#h2-Mouse-Tracking).

## `ResizeEvent` {#resizeevent}

```verum
public type ResizeEvent is {
    public columns: Int,
    public rows: Int,
};
```

Konstruktion über `ResizeEvent.new(columns: Int, rows: Int) -> ResizeEvent`; lesen Sie die Dimensionen über die öffentlichen Felder oder über `columns(&self) -> Int` und `rows(&self) -> Int`.

## `InputParser` {#inputparser}

`InputParser` ist ein endlicher Automat zur Dekodierung von ANSI-Eingabesequenzen für UTF-8-Zeichen, Steuerungstasten, CSI/SS3-Sequenzen, OSC-Nutzlasten und SGR-Mausmeldungen.

```text
InputParser.new() -> InputParser
InputParser.feed(&mut self, data: &[Byte]) -> Int
InputParser.next_event(&mut self) -> Maybe<Event>
InputParser.has_pending(&self) -> Bool
InputParser.reset(&mut self)
```

`feed` verarbeitet einen Byte-Slice und gibt die Anzahl erkannter Ereignisse zurück. `next_event` entnimmt eingereihte Ereignisse in FIFO-Reihenfolge. `reset` setzt den Automaten in den Grundzustand zurück und verwirft unvollständige Sequenzen.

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

Der Stream liefert eingereihte Ereignisse aus, bevor er erneut vom Deskriptor liest. Verwenden Sie `poll_result(timeout)`, um zwischen Timeout (`Result.Ok(Maybe.None)`), dekodiertem Ereignis (`Result.Ok(Maybe.Some(event))`) und Eingabefehler (`Result.Err(error)`) zu unterscheiden. Das Eingabeende meldet nach dem letzten eingereihten Ereignis `IoErrorKind.UnexpectedEof`. Die Komfortmethoden `poll` und `try_read` geben bei Timeout oder Eingabefehler `Maybe.None` zurück. Der Stream muss der einzige Leser des Deskriptors sein.

Ein einzelnes ESC-Byte startet eine 30-Millisekunden-Wartezeit auf eine Alt-Taste oder eine Terminal-Steuersequenz. Läuft diese Frist ab, gibt der Stream genau ein Escape-Tastenereignis aus. Kurze Polls teilen dieselbe Frist. Ein rechtzeitig eintreffendes zweites Byte kann das Präfix in eine Pfeil- oder Alt-Taste umwandeln.

## `AsyncEventStream` {#asynceventstream}

```text
AsyncEventStream.new(fd: FileDesc) -> AsyncEventStream
AsyncEventStream.stdin() -> AsyncEventStream
AsyncEventStream.next_event(&mut self) -> StreamNext<AsyncEventStream>

// Protocol implementations:
//   AsyncIterator<Item = Event>  (async fn next(&mut self) -> Maybe<Event>)
//   Stream<Item = Event>         (fn poll_next(&mut self, cx: &mut Context) -> Poll<Maybe<Event>>)
```

Unter Linux und macOS liefert `events.next_event()` ein `StreamNext<AsyncEventStream>` zur Verwendung in `select`. Es fragt den Deskriptor einmal pro Durchlauf ab und behält Teileingaben im Parser des Streams bei. Das Verwerfen eines ausstehenden Futures lässt das nächste Ereignis für einen nachfolgenden Konsumenten verfügbar. EOF oder ein Lesefehler beendet die Iteration mit `Maybe.None`.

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

Der VBC-Interpreter unterstützt diesen Deskriptorpfad unter macOS. Die native macOS-Kompilierung kann beim Nachweis des Speichers für den fest dimensionierten Polling-Puffer abbrechen.

## Hilfsfunktionen für das Mausprotokoll {#mouse-protocol-helpers}

Re-exportiert sowohl aus `core.term.event` als auch aus `core.term.event.mouse`:

```text
parse_sgr_mouse(params: &List<Int>, final_byte: Byte) -> Maybe<MouseEvent>
mouse_enable_sequence()  -> Text   // enable tracking (X10 + Any-event + SGR)
mouse_disable_sequence() -> Text   // disable tracking in reverse order
```
