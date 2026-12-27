---
sidebar_position: 5
title: "Riferimento API — eventi"
description: "Tipi e parser per gli eventi: Event, KeyEvent, MouseEvent, ResizeEvent, EventStream, AsyncEventStream, InputParser, Modifiers."
locale: "it"
canonicalId: "stdlib/term/reference/api-event"
canonicalSha256: "55e18813ed3398fc"
slug: "/it/docs/stdlib/term/reference/api-event"
status: unverified
status_detail: "I tipi di evento, InputParser ANSI e gli stream di eventi sincroni/asincroni sono implementati in core.term.event; core-tests/term/event/{keys, types} rimangono non verificati in INVENTORY.md."
---

# Riferimento API — eventi {#api-reference-events}

Tutti i tipi risiedono in `core.term.event`.

## Avvio rapido {#quick-start}

Costruisci eventi da tastiera con modificatori, incapsulali in `Event` e ispeziona i predicati e i nomi dei tasti:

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

| Metodo | Firma |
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

| Metodo | Firma |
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
    | Fn(Int)               // Tasti funzione F1..F35
    | Backspace | Enter  | Tab  | BackTab
    | Escape
    | Space | Delete | Insert
    | Left | Right | Up | Down
    | Home | End  | PageUp | PageDown
    | CapsLock | NumLock | ScrollLock
    | PrintScreen | Pause  | Menu
    | KeypadBegin           // Tastierino numerico 5 con Bloc Num disattivato
    | Null;                 // Ctrl+Spazio o un byte NUL
```

| Metodo | Firma |
| --- | --- |
| `is_char` | `fn is_char(&self) -> Bool` |
| `as_char` | `fn as_char(&self) -> Maybe<Char>` |
| `is_function_key` | `fn is_function_key(&self) -> Bool` |
| `is_navigation` | `fn is_navigation(&self) -> Bool` |
| `name` | `fn name(&self) -> Text` |

I tasti multimediali e i tasti modificatori isolati segnalati dal protocollo tastiera
Kitty non sono modellati in `KeyCode`.

## `Modifiers` {#modifiers}

```verum
public type Modifiers is { public bits: UInt8 };
```

| Metodo | Firma |
| --- | --- |
| `contains` | `fn contains(&self, flag: Modifiers) -> Bool` |
| `union` | `fn union(self, other: Modifiers) -> Modifiers` |
| `difference` | `fn difference(self, other: Modifiers) -> Modifiers` |
| `is_empty` | `fn is_empty(&self) -> Bool` |
| `to_text` | `fn to_text(&self) -> Text` |

| Costante | Bit |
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

| Metodo | Firma |
| --- | --- |
| `kind` | `fn kind(&self) -> MouseEventKind` |
| `position` | `fn position(&self) -> (Int, Int)` |
| `modifiers` | `fn modifiers(&self) -> Modifiers` |

Il decodificatore SGR accetta un codice pulsante e due coordinate positive in base 1,
restituendo posizioni `(column, row)` in base 0. Restituisce `Maybe.None` per segnalazioni
di pulsanti non supportate, un byte finale non valido o una posizione incompleta. Una
segnalazione di movimento senza pulsanti produce `MouseEventKind.Moved`. Il parser conserva
l'input parziale tra le chiamate a `feed`. Vedi [XTerm mouse tracking](https://invisible-island.net/xterm/ctlseqs/ctlseqs.html#h2-Mouse-Tracking).

## `ResizeEvent` {#resizeevent}

```verum
public type ResizeEvent is {
    public columns: Int,
    public rows: Int,
};
```

Costruisci con `ResizeEvent.new(columns: Int, rows: Int) -> ResizeEvent`, e leggi le dimensioni tramite i campi pubblici oppure con `columns(&self) -> Int` e `rows(&self) -> Int`.

## `InputParser` {#inputparser}

`InputParser` è un decodificatore ANSI di input a stati finiti che gestisce caratteri UTF-8,
tasti di controllo, sequenze CSI/SS3, payload OSC e segnalazioni mouse SGR.

```text
InputParser.new() -> InputParser
InputParser.feed(&mut self, data: &[Byte]) -> Int
InputParser.next_event(&mut self) -> Maybe<Event>
InputParser.has_pending(&self) -> Bool
InputParser.reset(&mut self)
```

`feed` elabora uno slice di byte e restituisce il numero di eventi riconosciuti. `next_event`
estrae gli eventi in coda in ordine FIFO. `reset` riporta la macchina a stati allo stato
iniziale, scartando eventuali sequenze parziali.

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

Lo stream consegna gli eventi in coda prima di leggere nuovamente il descrittore.
Usa `poll_result(timeout)` per distinguere un timeout (`Result.Ok(Maybe.None)`), un
evento decodificato (`Result.Ok(Maybe.Some(event))`) e un errore di input (`Result.Err(error)`).
La fine dell'input segnala `IoErrorKind.UnexpectedEof` dopo l'ultimo evento in coda. I
metodi di comodità `poll` e `try_read` restituiscono `Maybe.None` in caso di timeout o
errore di input. Lo stream deve essere l'unico lettore del descrittore.

Un singolo byte ESC avvia un'attesa di 30 millisecondi per un tasto Alt o una
sequenza di controllo del terminale. Se tale intervallo scade, lo stream emette
un evento tasto Escape. I poll brevi condividono la stessa scadenza. Un secondo
byte ricevuto in tempo può trasformare il prefisso in un tasto freccia o Alt.

## `AsyncEventStream` {#asynceventstream}

```text
AsyncEventStream.new(fd: FileDesc) -> AsyncEventStream
AsyncEventStream.stdin() -> AsyncEventStream
AsyncEventStream.next_event(&mut self) -> StreamNext<AsyncEventStream>

// Implementazioni di protocollo:
//   AsyncIterator<Item = Event>  (async fn next(&mut self) -> Maybe<Event>)
//   Stream<Item = Event>         (fn poll_next(&mut self, cx: &mut Context) -> Poll<Maybe<Event>>)
```

Su Linux e macOS, `events.next_event()` restituisce uno `StreamNext<AsyncEventStream>` da usare in `select`. Effettua il polling del descrittore una volta per turno e conserva l'input parziale nel parser dello stream. L'abbandono di una future pendente lascia l'evento successivo disponibile per un consumatore successivo. EOF o un errore di lettura termina l'iterazione con `Maybe.None`.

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

L'interprete VBC (bytecode Verum) supporta questo percorso del descrittore su macOS. La compilazione nativa su macOS può arrestarsi durante la dimostrazione della memoria usata per il buffer di polling a dimensione fissa.

## Helper per il protocollo mouse {#mouse-protocol-helpers}

Riesportati sia da `core.term.event` sia da `core.term.event.mouse`:

```text
parse_sgr_mouse(params: &List<Int>, final_byte: Byte) -> Maybe<MouseEvent>
mouse_enable_sequence()  -> Text   // abilita tracciamento (X10 + Any-event + SGR)
mouse_disable_sequence() -> Text   // disabilita tracciamento in ordine inverso
```
