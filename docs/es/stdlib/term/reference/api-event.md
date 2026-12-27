---
sidebar_position: 5
title: Referencia de API — eventos
description: "Event, KeyEvent, MouseEvent, ResizeEvent, EventStream, AsyncEventStream, InputParser y Modifiers."
locale: "es"
canonicalId: "stdlib/term/reference/api-event"
canonicalSha256: "55e18813ed3398fc"
slug: "/es/docs/stdlib/term/reference/api-event"
status: unverified
status_detail: "Los tipos de eventos, el InputParser ANSI y los flujos de eventos síncronos y asíncronos están implementados en core.term.event; core-tests/term/event/{keys, types} siguen sin verificar en INVENTORY.md."
---

# Referencia de API — eventos {#api-reference-events}

Todos los tipos residen en `core.term.event`.

## Inicio rápido {#quick-start}

Construya eventos de teclado con modificadores, envuélvalos en `Event` e inspeccione predicados y nombres de teclas:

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

| Método | Firma |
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

| Método | Firma |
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

| Método | Firma |
| --- | --- |
| `is_char` | `fn is_char(&self) -> Bool` |
| `as_char` | `fn as_char(&self) -> Maybe<Char>` |
| `is_function_key` | `fn is_function_key(&self) -> Bool` |
| `is_navigation` | `fn is_navigation(&self) -> Bool` |
| `name` | `fn name(&self) -> Text` |

Las teclas multimedia y modificadoras independientes informadas por el protocolo de teclado Kitty no están modeladas en `KeyCode`.

## `Modifiers` {#modifiers}

```verum
public type Modifiers is { public bits: UInt8 };
```

| Método | Firma |
| --- | --- |
| `contains` | `fn contains(&self, flag: Modifiers) -> Bool` |
| `union` | `fn union(self, other: Modifiers) -> Modifiers` |
| `difference` | `fn difference(self, other: Modifiers) -> Modifiers` |
| `is_empty` | `fn is_empty(&self) -> Bool` |
| `to_text` | `fn to_text(&self) -> Text` |

| Constante | Bit |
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

| Método | Firma |
| --- | --- |
| `kind` | `fn kind(&self) -> MouseEventKind` |
| `position` | `fn position(&self) -> (Int, Int)` |
| `modifiers` | `fn modifiers(&self) -> Modifiers` |

El decodificador SGR toma un código de botón y dos coordenadas positivas indexadas desde 1, y devuelve posiciones `(column, row)` indexadas desde 0. Devuelve `Maybe.None` para informes de botón no compatibles, un byte final inválido o una posición incompleta. Un informe de movimiento sin botón pulsado produce `MouseEventKind.Moved`. El analizador conserva la entrada parcial entre llamadas a `feed`. Consulta [XTerm mouse tracking](https://invisible-island.net/xterm/ctlseqs/ctlseqs.html#h2-Mouse-Tracking).

## `ResizeEvent` {#resizeevent}

```verum
public type ResizeEvent is {
    public columns: Int,
    public rows: Int,
};
```

Se construye con `ResizeEvent.new(columns: Int, rows: Int) -> ResizeEvent`, y sus dimensiones se leen mediante los campos públicos o `columns(&self) -> Int` y `rows(&self) -> Int`.

## `InputParser` {#inputparser}

`InputParser` es un decodificador de entrada ANSI de estados finitos que procesa caracteres UTF-8, teclas de control, secuencias CSI/SS3, cargas útiles OSC e informes de ratón SGR.

```text
InputParser.new() -> InputParser
InputParser.feed(&mut self, data: &[Byte]) -> Int
InputParser.next_event(&mut self) -> Maybe<Event>
InputParser.has_pending(&self) -> Bool
InputParser.reset(&mut self)
```

`feed` procesa un slice de bytes y devuelve el número de eventos reconocidos. `next_event` extrae los eventos encolados en orden FIFO. `reset` devuelve la máquina de estados al estado inicial descartando cualquier secuencia parcial.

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

El flujo entrega los eventos encolados antes de volver a leer del descriptor. Usa `poll_result(timeout)` para distinguir entre tiempo agotado (`Result.Ok(Maybe.None)`), evento decodificado (`Result.Ok(Maybe.Some(event))`) y error de entrada (`Result.Err(error)`). El fin de entrada informa `IoErrorKind.UnexpectedEof` tras el último evento encolado. Los métodos auxiliares `poll` y `try_read` devuelven `Maybe.None` ante un timeout o un error de entrada. El flujo debe ser el único lector del descriptor.

Un byte ESC aislado inicia una espera de 30 milisegundos para una tecla Alt o una secuencia de control del terminal. Si expira ese intervalo, el flujo emite un evento de tecla Escape. Los sondeos cortos comparten el mismo plazo. Un segundo byte recibido a tiempo puede convertir el prefijo en una tecla de flecha o una tecla Alt.

## `AsyncEventStream` {#asynceventstream}

```text
AsyncEventStream.new(fd: FileDesc) -> AsyncEventStream
AsyncEventStream.stdin() -> AsyncEventStream
AsyncEventStream.next_event(&mut self) -> StreamNext<AsyncEventStream>

// Protocol implementations:
//   AsyncIterator<Item = Event>  (async fn next(&mut self) -> Maybe<Event>)
//   Stream<Item = Event>         (fn poll_next(&mut self, cx: &mut Context) -> Poll<Maybe<Event>>)
```

En Linux y macOS, `events.next_event()` devuelve un `StreamNext<AsyncEventStream>` para usarlo con `select`. Sondea el descriptor una vez por turno y conserva la entrada parcial en el analizador del flujo. Descartar un futuro pendiente deja el siguiente evento disponible para un consumidor posterior. El fin de archivo o un error de lectura finalizan la iteración con `Maybe.None`.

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

El intérprete VBC admite esta ruta de descriptor en macOS. La compilación nativa en macOS puede detenerse al probar el almacenamiento usado para el búfer de sondeo de tamaño fijo.

## Auxiliares del protocolo de ratón {#mouse-protocol-helpers}

Reexportados tanto desde `core.term.event` como desde `core.term.event.mouse`:

```text
parse_sgr_mouse(params: &List<Int>, final_byte: Byte) -> Maybe<MouseEvent>
mouse_enable_sequence()  -> Text   // enable tracking (X10 + Any-event + SGR)
mouse_disable_sequence() -> Text   // disable tracking in reverse order
```
