---
sidebar_position: 5
title: Referência da API — eventos
description: "Referência de tipos e fluxos de eventos: Event, KeyEvent, MouseEvent, ResizeEvent, EventStream, AsyncEventStream, InputParser e Modifiers."
locale: "pt-br"
canonicalId: "stdlib/term/reference/api-event"
canonicalSha256: "55e18813ed3398fc"
slug: "/pt-br/docs/stdlib/term/reference/api-event"
status: unverified
status_detail: "Tipos de evento, InputParser ANSI e fluxos de eventos síncronos e assíncronos estão implementados em core.term.event; core-tests/term/event/{keys, types} permanecem não verificadas em INVENTORY.md."
---

# Referência da API — eventos {#api-reference-events}

Todos os tipos residem em `core.term.event`.

## Início rápido {#quick-start}

Construa eventos de teclado com modificadores, envolva-os em `Event` e inspecione predicados e nomes de teclas:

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

| Método | Assinatura |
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

| Método | Assinatura |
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
    | Fn(Int)               // Teclas de função F1..F35
    | Backspace | Enter  | Tab  | BackTab
    | Escape
    | Space | Delete | Insert
    | Left | Right | Up | Down
    | Home | End  | PageUp | PageDown
    | CapsLock | NumLock | ScrollLock
    | PrintScreen | Pause  | Menu
    | KeypadBegin           // Tecla 5 do teclado numérico com numlock desligado
    | Null;                 // Ctrl+Space ou um byte NUL
```

| Método | Assinatura |
| --- | --- |
| `is_char` | `fn is_char(&self) -> Bool` |
| `as_char` | `fn as_char(&self) -> Maybe<Char>` |
| `is_function_key` | `fn is_function_key(&self) -> Bool` |
| `is_navigation` | `fn is_navigation(&self) -> Bool` |
| `name` | `fn name(&self) -> Text` |

Teclas de mídia e modificadores autônomos relatados pelo protocolo de teclado Kitty não são modelados em `KeyCode`.

## `Modifiers` {#modifiers}

```verum
public type Modifiers is { public bits: UInt8 };
```

| Método | Assinatura |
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

| Método | Assinatura |
| --- | --- |
| `kind` | `fn kind(&self) -> MouseEventKind` |
| `position` | `fn position(&self) -> (Int, Int)` |
| `modifiers` | `fn modifiers(&self) -> Modifiers` |

O decodificador SGR recebe um código de botão e duas coordenadas positivas indexadas em 1, retornando posições `(column, row)` indexadas em 0. Ele retorna `Maybe.None` para relatórios de botão não suportados, um byte final inválido ou uma posição incompleta. Um relatório de movimento sem botão produz `MouseEventKind.Moved`. O parser retém entrada parcial entre chamadas `feed`. Veja [rastreamento de mouse do XTerm](https://invisible-island.net/xterm/ctlseqs/ctlseqs.html#h2-Mouse-Tracking).

## `ResizeEvent` {#resizeevent}

```verum
public type ResizeEvent is {
    public columns: Int,
    public rows: Int,
};
```

Construa com `ResizeEvent.new(columns: Int, rows: Int) -> ResizeEvent` e leia as dimensões através dos campos públicos ou de `columns(&self) -> Int` e `rows(&self) -> Int`.

## `InputParser` {#inputparser}

`InputParser` é um decodificador de entrada ANSI baseado em máquina de estados finitos que trata caracteres UTF-8, teclas de controle, sequências CSI/SS3, cargas OSC e relatórios de mouse SGR.

```text
InputParser.new() -> InputParser
InputParser.feed(&mut self, data: &[Byte]) -> Int
InputParser.next_event(&mut self) -> Maybe<Event>
InputParser.has_pending(&self) -> Bool
InputParser.reset(&mut self)
```

`feed` processa uma fatia de bytes e retorna o número de eventos reconhecidos. `next_event` remove e retorna eventos enfileirados em ordem FIFO. `reset` retorna a máquina de estados ao seu estado inicial, descartando qualquer sequência parcial.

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

O fluxo entrega eventos enfileirados antes de ler o descritor novamente.
Use `poll_result(timeout)` para distinguir um tempo limite esgotado (`Result.Ok(Maybe.None)`), um
evento decodificado (`Result.Ok(Maybe.Some(event))`) e um erro de entrada (`Result.Err(error)`).
O fim da entrada relata `IoErrorKind.UnexpectedEof` após o último evento enfileirado. Os
métodos de conveniência `poll` e `try_read` retornam `Maybe.None` em caso de tempo limite esgotado ou
erro de entrada. O fluxo deve ser o único leitor do descritor.

Um único byte ESC inicia uma espera de 30 milissegundos por uma tecla Alt ou
sequência de controle do terminal. Se esse intervalo expirar, o fluxo emite
um evento de tecla Escape. Consultas (polls) curtas compartilham o mesmo prazo. Um segundo
byte recebido a tempo pode transformar o prefixo em uma tecla de seta ou tecla Alt.

## `AsyncEventStream` {#asynceventstream}

```text
AsyncEventStream.new(fd: FileDesc) -> AsyncEventStream
AsyncEventStream.stdin() -> AsyncEventStream
AsyncEventStream.next_event(&mut self) -> StreamNext<AsyncEventStream>

// Implementações de protocolo:
//   AsyncIterator<Item = Event>  (async fn next(&mut self) -> Maybe<Event>)
//   Stream<Item = Event>         (fn poll_next(&mut self, cx: &mut Context) -> Poll<Maybe<Event>>)
```

No Linux e no macOS, `events.next_event()` retorna um `StreamNext<AsyncEventStream>` para uso em `select`. Ele consulta o descritor uma vez por turno e retém entrada parcial no parser do fluxo. Descartar um future pendente deixa o próximo evento disponível para um consumidor subsequente. EOF ou um erro de leitura encerra a iteração com `Maybe.None`.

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

O interpretador VBC suporta esse caminho de descritor no macOS. A compilação nativa no macOS pode parar ao comprovar o armazenamento usado para o buffer de sondagem de tamanho fixo.

## Auxiliares do protocolo de mouse {#mouse-protocol-helpers}

Reexportado tanto de `core.term.event` quanto de `core.term.event.mouse`:

```text
parse_sgr_mouse(params: &List<Int>, final_byte: Byte) -> Maybe<MouseEvent>
mouse_enable_sequence()  -> Text   // habilita rastreamento (X10 + Any-event + SGR)
mouse_disable_sequence() -> Text   // desabilita rastreamento na ordem inversa
```
