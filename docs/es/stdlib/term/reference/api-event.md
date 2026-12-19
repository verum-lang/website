---
sidebar_position: 5
title: Referencia de API — eventos
description: "Tipos y flujos de eventos: Event, KeyEvent, MouseEvent, EventStream, InputParser y Modifiers."
locale: "es"
canonicalId: "stdlib/term/reference/api-event"
canonicalSha256: "aea1fab139df42e3"
slug: "/es/docs/stdlib/term/reference/api-event"
---

# Referencia de API — eventos {#api-reference-events}

Todos los tipos residen en `core.term.event`.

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
    | Fn(Int)               // F1..F35 — la variante es `Fn`, no `F`
    | Backspace | Enter  | Tab  | BackTab
    | Escape                // no `Esc`
    | Space | Delete | Insert
    | Left | Right | Up | Down
    | Home | End  | PageUp | PageDown
    | CapsLock | NumLock | ScrollLock
    | PrintScreen | Pause  | Menu
    | KeypadBegin           // tecla 5 del teclado numérico con Bloq Num desactivado
    | Null;                 // Ctrl+Espacio o un byte NUL
```

No existe `Media(MediaKey)` ni `Modifier(ModifierKey)`: las teclas multimedia
y modificadoras que informa el protocolo Kitty no están modeladas aquí.
`KeypadBegin` y `Null` sí existen y faltaban en la documentación anterior.

## `Modifiers` {#modifiers}

```verum
public type Modifiers is { bits: UInt8 };

implement Modifiers {
    fn contains(&self, flag: Modifiers) -> Bool;
    fn union(self, other: Modifiers)      -> Modifiers;
    fn difference(self, other: Modifiers) -> Modifiers;
    fn is_empty(&self) -> Bool;           // `is_empty`, no `empty`
    fn to_text(&self) -> Text;
}
```

| constante | | |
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

El decodificador SGR toma un código de botón y dos coordenadas positivas.
Devuelve `Maybe.None` para informes de botón no compatibles, un byte final no
válido o una posición incompleta. Un informe de movimiento sin botón produce
`Moved`. El analizador conserva la entrada parcial entre llamadas a `feed`.
[Seguimiento del ratón en XTerm](https://invisible-island.net/xterm/ctlseqs/ctlseqs.html#h2-Mouse-Tracking)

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

El flujo entrega los eventos en cola antes de volver a leer el descriptor.
Utilice `poll_result(timeout)` para distinguir un tiempo de espera agotado
(`Ok(None)`), un evento decodificado (`Ok(Some(event))`) y un error de entrada
(`Err(error)`). El fin de entrada informa `UnexpectedEof` después del último
evento en cola. Los métodos de conveniencia `poll` y `try_read` devuelven
`None` ante un tiempo de espera agotado o un error de entrada. El flujo debe ser
el único lector del descriptor.

Un único byte ESC inicia una espera de 30 milisegundos para una tecla Alt o una
secuencia de control de terminal. Si ese intervalo expira, el flujo emite un
evento de tecla Escape. Las comprobaciones breves comparten el mismo plazo límite.
Un segundo byte recibido a tiempo puede convertir el prefijo en una tecla de
flecha o una tecla Alt.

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

En Linux y macOS, `events.next_event()` devuelve un `StreamNext<AsyncEventStream>` para su uso en `select`. Sondea el descriptor una vez por turno y conserva la entrada parcial en el analizador del flujo. Descartar un futuro pendiente deja el siguiente evento disponible para un consumidor posterior. EOF o un error de lectura finalizan la iteración con `Maybe.None`.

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

El intérprete de VBC admite esta ruta de descriptor en macOS. La compilación nativa en macOS puede detenerse al probar el almacenamiento utilizado para el búfer de sondeo de tamaño fijo.

## Ayudantes del protocolo de ratón {#mouse-protocol-helpers}

```verum
mount core.term.event.mouse.*;

fn parse_sgr_mouse(params: &List<Int>, final_byte: Byte) -> Maybe<MouseEvent>;
fn mouse_enable_sequence()  -> Text;   // habilita el seguimiento (X10 + Any + SGR)
fn mouse_disable_sequence() -> Text;
```
