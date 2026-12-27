---
sidebar_position: 5
title: Dokumentacja API — zdarzenia
description: "Typy i strumienie zdarzeń: Event, KeyEvent, MouseEvent, ResizeEvent, EventStream, AsyncEventStream, InputParser, Modifiers."
locale: "pl"
canonicalId: "stdlib/term/reference/api-event"
canonicalSha256: "55e18813ed3398fc"
slug: "/pl/docs/stdlib/term/reference/api-event"
status: unverified
status_detail: "Typy zdarzeń, parser ANSI InputParser oraz synchroniczne i asynchroniczne strumienie zdarzeń są zaimplementowane w core.term.event; core-tests/term/event/{keys, types} pozostają niezweryfikowane w INVENTORY.md."
---

# Dokumentacja API — zdarzenia {#api-reference-events}

Wszystkie typy znajdują się w `core.term.event`.

## Szybki start {#quick-start}

Twórz zdarzenia klawiatury z modyfikatorami, opakowuj je w `Event` oraz sprawdzaj predykaty i nazwy klawiszy:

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

| Metoda | Sygnatura |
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

| Metoda | Sygnatura |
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
    | Fn(Int)               // Klawisze funkcyjne F1..F35
    | Backspace | Enter  | Tab  | BackTab
    | Escape
    | Space | Delete | Insert
    | Left | Right | Up | Down
    | Home | End  | PageUp | PageDown
    | CapsLock | NumLock | ScrollLock
    | PrintScreen | Pause  | Menu
    | KeypadBegin           // Klawisz 5 na klawiaturze numerycznej przy wyłączonym NumLock
    | Null;                 // Ctrl+Spacja lub bajt NUL
```

| Metoda | Sygnatura |
| --- | --- |
| `is_char` | `fn is_char(&self) -> Bool` |
| `as_char` | `fn as_char(&self) -> Maybe<Char>` |
| `is_function_key` | `fn is_function_key(&self) -> Bool` |
| `is_navigation` | `fn is_navigation(&self) -> Bool` |
| `name` | `fn name(&self) -> Text` |

Klawisze multimedialne oraz samodzielne klawisze modyfikatorów raportowane przez protokół klawiatury Kitty nie są modelowane w `KeyCode`.

## `Modifiers` {#modifiers}

```verum
public type Modifiers is { public bits: UInt8 };
```

| Metoda | Sygnatura |
| --- | --- |
| `contains` | `fn contains(&self, flag: Modifiers) -> Bool` |
| `union` | `fn union(self, other: Modifiers) -> Modifiers` |
| `difference` | `fn difference(self, other: Modifiers) -> Modifiers` |
| `is_empty` | `fn is_empty(&self) -> Bool` |
| `to_text` | `fn to_text(&self) -> Text` |

| Stała | Bit |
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

| Metoda | Sygnatura |
| --- | --- |
| `kind` | `fn kind(&self) -> MouseEventKind` |
| `position` | `fn position(&self) -> (Int, Int)` |
| `modifiers` | `fn modifiers(&self) -> Modifiers` |

Dekoder SGR przyjmuje kod przycisku oraz dwie dodatnie współrzędne indeksowane od 1 i zwraca pozycje `(column, row)` indeksowane od 0. Zwraca `Maybe.None` dla nieobsługiwanych raportów przycisków, nieprawidłowego bajtu końcowego lub niekompletnej pozycji. Raport ruchu bez wciśniętego przycisku daje `MouseEventKind.Moved`. Parser zachowuje częściowe dane wejściowe pomiędzy wywołaniami `feed`. Zobacz [śledzenie myszy XTerm](https://invisible-island.net/xterm/ctlseqs/ctlseqs.html#h2-Mouse-Tracking).

## `ResizeEvent` {#resizeevent}

```verum
public type ResizeEvent is {
    public columns: Int,
    public rows: Int,
};
```

Utwórz za pomocą `ResizeEvent.new(columns: Int, rows: Int) -> ResizeEvent`, a wymiary odczytuj przez pola publiczne lub metody `columns(&self) -> Int` i `rows(&self) -> Int`.

## `InputParser` {#inputparser}

`InputParser` to automat skończony dekodujący wejście ANSI, obsługujący znaki UTF-8, klawisze sterujące, sekwencje CSI/SS3, ładunki OSC oraz raporty myszy SGR.

```text
InputParser.new() -> InputParser
InputParser.feed(&mut self, data: &[Byte]) -> Int
InputParser.next_event(&mut self) -> Maybe<Event>
InputParser.has_pending(&self) -> Bool
InputParser.reset(&mut self)
```

`feed` przetwarza wycinek bajtów i zwraca liczbę rozpoznanych zdarzeń. `next_event` zdejmuje zakolejkowane zdarzenia w kolejności FIFO. `reset` przywraca automat do stanu początkowego, odrzucając każdą częściową sekwencję.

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

Strumień dostarcza zakolejkowane zdarzenia przed ponownym odczytem deskryptora.
Użyj `poll_result(timeout)`, aby odróżnić przekroczenie czasu (`Result.Ok(Maybe.None)`),
zdekodowane zdarzenie (`Result.Ok(Maybe.Some(event))`) oraz błąd wejścia (`Result.Err(error)`).
Koniec wejścia zgłasza `IoErrorKind.UnexpectedEof` po ostatnim zakolejkowanym zdarzeniu.
Metody pomocnicze `poll` i `try_read` zwracają `Maybe.None` w przypadku przekroczenia czasu lub
błędu wejścia. Strumień musi być wyłącznym czytelnikiem deskryptora.

Pojedynczy bajt ESC rozpoczyna 30-milisekundowe oczekiwanie na klawisz Alt lub
sekwencję sterującą terminala. Jeśli ten przedział czasu upłynie, strumień emituje
jedno zdarzenie klawisza Escape. Krótkie wywołania `poll` współdzielą ten sam termin. Drugi
bajt odebrany na czas może przekształcić prefiks w klawisz strzałki lub klawisz Alt.

## `AsyncEventStream` {#asynceventstream}

```text
AsyncEventStream.new(fd: FileDesc) -> AsyncEventStream
AsyncEventStream.stdin() -> AsyncEventStream
AsyncEventStream.next_event(&mut self) -> StreamNext<AsyncEventStream>

// Implementacje protokołów:
//   AsyncIterator<Item = Event>  (async fn next(&mut self) -> Maybe<Event>)
//   Stream<Item = Event>         (fn poll_next(&mut self, cx: &mut Context) -> Poll<Maybe<Event>>)
```

W systemach Linux i macOS `events.next_event()` zwraca `StreamNext<AsyncEventStream>` do użycia w `select`. Odpytuje deskryptor raz na obrót i zachowuje częściowe dane wejściowe w parserze strumienia. Porzucenie oczekującego obiektu future pozostawia kolejne zdarzenie dostępne dla następnego konsumenta. EOF lub błąd odczytu kończy iterację wartością `Maybe.None`.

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

Interpreter VBC obsługuje tę ścieżkę deskryptora na macOS. Natywna kompilacja na macOS może się zatrzymać podczas dowodzenia pamięci używanej dla bufora odpytywania o stałym rozmiarze.

## Funkcje pomocnicze protokołu myszy {#mouse-protocol-helpers}

Reeksportowane zarówno z `core.term.event`, jak i z `core.term.event.mouse`:

```text
parse_sgr_mouse(params: &List<Int>, final_byte: Byte) -> Maybe<MouseEvent>
mouse_enable_sequence()  -> Text   // włącz śledzenie (X10 + Any-event + SGR)
mouse_disable_sequence() -> Text   // wyłącz śledzenie w odwrotnej kolejności
```
