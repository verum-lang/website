---
sidebar_position: 5
title: "API-Referenz – Ereignisse"
description: "Ereignistypen: Event, KeyEvent, MouseEvent, EventStream, InputParser und Modifiers."
locale: "de"
canonicalId: "stdlib/term/reference/api-event"
canonicalSha256: "aea1fab139df42e3"
slug: "/de/docs/stdlib/term/reference/api-event"
---

# API-Referenz – Ereignisse {#api-reference-events}

Alle Typen befinden sich in `core.term.event`.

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
    | Fn(Int)               // F1..F35 — die Variante heißt `Fn`, nicht `F`
    | Backspace | Enter  | Tab  | BackTab
    | Escape                // nicht `Esc`
    | Space | Delete | Insert
    | Left | Right | Up | Down
    | Home | End  | PageUp | PageDown
    | CapsLock | NumLock | ScrollLock
    | PrintScreen | Pause  | Menu
    | KeypadBegin           // Ziffernblock 5 bei ausgeschaltetem NumLock
    | Null;                 // Strg+Leertaste oder ein NUL-Byte
```

Es gibt kein `Media(MediaKey)` und kein `Modifier(ModifierKey)` – die vom
Kitty-Protokoll gemeldeten Medien- und Modifikatortasten werden hier nicht
modelliert. `KeypadBegin` und `Null` sind real vorhanden und fehlten zuvor.

## `Modifiers` {#modifiers}

```verum
public type Modifiers is { bits: UInt8 };

implement Modifiers {
    fn contains(&self, flag: Modifiers) -> Bool;
    fn union(self, other: Modifiers)      -> Modifiers;
    fn difference(self, other: Modifiers) -> Modifiers;
    fn is_empty(&self) -> Bool;           // `is_empty`, nicht `empty`
    fn to_text(&self) -> Text;
}
```

| Konstante | | |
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

Der SGR-Decoder nimmt einen Tastencode und zwei positive Koordinaten entgegen.
Er gibt `Maybe.None` zurück bei nicht unterstützten Tastenmeldungen, einem
ungültigen Abschlussbyte oder einer unvollständigen Position. Eine
Bewegungsmeldung ohne gedrückte Taste ergibt `Moved`. Der Parser behält
Teileingaben zwischen `feed`-Aufrufen bei. [XTerm-Mausverfolgung](https://invisible-island.net/xterm/ctlseqs/ctlseqs.html#h2-Mouse-Tracking)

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

Der Stream liefert eingereihte Ereignisse aus, bevor er den Deskriptor erneut
liest. Verwenden Sie `poll_result(timeout)`, um zwischen einer Zeitüberschreitung
(`Ok(None)`), einem dekodierten Ereignis (`Ok(Some(event))`) und einem
Eingabefehler (`Err(error)`) zu unterscheiden. Das Eingabeende meldet
`UnexpectedEof` nach dem letzten eingereihten Ereignis. Die Komfortmethoden
`poll` und `try_read` geben bei Zeitüberschreitung oder Eingabefehler `None`
zurück. Der Stream muss der einzige Leser des Deskriptors sein.

Ein einzelnes ESC-Byte startet eine 30-Millisekunden-Wartezeit auf eine
Alt-Taste oder eine Terminal-Steuersequenz. Läuft dieses Intervall ab, emittiert
der Stream ein Escape-Tastenereignis. Kurze Polls teilen sich dieselbe Frist.
Ein rechtzeitig empfangenes zweites Byte kann das Präfix in eine Pfeiltaste oder
Alt-Taste umwandeln.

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

Unter Linux und macOS gibt `events.next_event()` einen
`StreamNext<AsyncEventStream>` zur Verwendung in `select` zurück. Es fragt den
Deskriptor einmal pro Durchlauf ab und behält Teileingaben im Parser des Streams
bei. Das Verwerfen eines ausstehenden Futures lässt das nächste Ereignis für
einen nachfolgenden Konsumenten verfügbar. EOF oder ein Lesefehler beendet die
Iteration mit `Maybe.None`.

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

Der VBC-Interpreter unterstützt diesen Deskriptor-Pfad unter macOS. Die native
macOS-Kompilierung kann beim Beweisen des für den Polling-Puffer fester Größe
verwendeten Speichers anhalten.

## Hilfsfunktionen für das Mausprotokoll {#mouse-protocol-helpers}

```verum
mount core.term.event.mouse.*;

fn parse_sgr_mouse(params: &List<Int>, final_byte: Byte) -> Maybe<MouseEvent>;
fn mouse_enable_sequence()  -> Text;   // Tracking aktivieren (X10 + Any + SGR)
fn mouse_disable_sequence() -> Text;
```
