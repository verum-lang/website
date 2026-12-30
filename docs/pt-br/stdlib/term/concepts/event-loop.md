---
sidebar_position: 3
title: O loop de eventos
description: "Como os eventos fluem do termios até update, e como comandos assíncronos completam o ciclo de retorno."
locale: "pt-br"
canonicalId: "stdlib/term/concepts/event-loop"
canonicalSha256: "3f47f7f8137b9321"
slug: "/pt-br/docs/stdlib/term/concepts/event-loop"
status: partial
status_detail: "Guia conceitual do loop de eventos de core.term; core-tests/term/app/command é stable, core-tests/term/app/accessibility é complete, e core-tests/term/event/{keys, types} e app/prompt passam no interpretador (partial), enquanto a execução completa do loop em TTY ao vivo exige validação separada."
---

# O loop de eventos {#the-event-loop}

Compreender o loop do runtime é a chave para raciocinar sobre desempenho,
ordenação e concorrência em uma aplicação TUI. Esta página percorre um tick do
loop de ponta a ponta.

## Início rápido {#quick-start}

Construa entradas `Event.Key` e `Event.Resize` e inspecione seus auxiliares de classificação:

```verum
mount core.term.event.keys.{KeyCode};
mount core.term.event.types.{Event, KeyEvent, ResizeEvent};

fn main() {
    let esc = KeyEvent.press(KeyCode.Escape);
    let key_ev = Event.Key(esc);
    let resize_ev = Event.Resize(ResizeEvent.new(100, 30));
    assert(esc.is_escape());
    assert(key_ev.is_key());
    assert(resize_ev.is_resize());
    print(f"term event loop ok: {resize_ev.is_resize()}");
}
```

## O tick {#the-tick}

```mermaid
sequenceDiagram
    autonumber
    participant U as Usuário
    participant K as Kernel (tty)
    participant S as EventStream
    participant L as Loop principal
    participant Q as Fila AppPlan
    participant M as Model

    L->>+L: draw(frame) { model.view(frame) }
    L->>Q: avançar planos ativos (até 64 passos / plano, noop_context)
    Q-->>L: Msg pronto
    L->>M: update(msg)
    M-->>L: Command
    L->>Q: enfileirar AppPlan
    U->>K: tecla pressionada
    K->>S: fluxo de bytes
    L->>S: poll_result(16ms)
    S-->>L: Event
    L->>M: handle_event(Event) -> Maybe<Msg>
    L->>M: update(msg)
    M-->>L: Command
    L->>Q: enfileirar AppPlan
    L->>L: próximo tick
```

Cada tick executa **renderizar → avançar planos ativos → sondar**. Sem carga,
`run_loop` bloqueia em `events.poll_result(frame_budget)` por até um frame
(16 ms) e então desbloqueia em um evento ou no timeout — produzindo uma cadência
estável de ~60 FPS mesmo em ociosidade, de modo que temporizadores
`Subscription.Interval` e `Once` disparam no horário.

## Orçamento de frame {#frame-budget}

O orçamento de frame é fixado em 16 ms (~60 FPS) dentro de `run` e `run_async`.
Aplicações que precisem de um timeout de sondagem diferente conduzem `Terminal`
e `EventStream.poll_result` diretamente.

## Prioridade de mensagens {#message-priority}

Dentro de um mesmo tick, planos ativos de comandos e assinaturas avançam **antes**
da sondagem de eventos. Mensagens produzidas por `Command.Async`, temporizadores
ou streams atualizam o estado do modelo antes que a próxima tecla seja
processada. Cada plano é limitado a 64 passos por tick para que um produtor
intenso não impeça a entrada do terminal.

## Comandos assíncronos — ciclo completo {#async-commands-round-trip}

```mermaid
flowchart LR
    update -->|"Command.Async(fut)"| P[Fila AppPlan]
    P -->|poll_msg| F["AppFuture&lt;Msg&gt;"]
    F -->|"Poll.Ready(msg)"| M[Model.update]
    M -->|Command| P
```

* `Command.Async` envolve um `Heap<dyn AppFuture<Msg>>` (construído via
  `task(fut)` de `core.term.app.command`), sondado cooperativamente a cada tick
  dentro de `run_loop` com `noop_context()`.
* Quando `poll_msg` retorna `Poll.Ready(msg)`, a mensagem alimenta diretamente
  `model.update(msg)` e qualquer comando resultante entra na fila de planos ativos.
* Em `Command.Quit` ou `Ctrl+C`, `run_loop` interrompe o loop de ticks, invoca
  `model.on_quit()` e restaura o terminal com `terminal.restore()`.

## Assinaturas — ciclo completo {#subscriptions-round-trip}

`model.subscriptions()` é registrado como um `AppPlan` ativo na inicialização:

| Variante | Comportamento em tempo de execução |
|---|---|
| `Interval(d, f)` | Consulta `Instant.now()` monotônico a cada tick e emite `f()` sempre que `d` decorre |
| `Every(d, f)` | Igual a `Interval`, passando o `Instant` do tick para `f(now)` |
| `Once(d, f)` | Dispara `f()` uma única vez após `d` decorrer e conclui |
| `StreamSub(s)` | Sonda `Heap<dyn AppStream<Msg>>` via `poll_msg_next`, emitindo itens até `Maybe.None` |
| `Batch([s…])` | Expande assinaturas filhas como nós de trabalho concorrentes dentro do plano |

Quando `Command.Quit` ou `Ctrl+C` encerra o loop, os planos ativos param de ser
sondados, `model.on_quit()` e `terminal.restore()` são executados, e os planos
restantes são descartados quando o loop retorna.

## Garantias de ordenação {#ordering-guarantees}

* Comandos produzidos por uma única chamada a `update` são enfileirados na
  ordem escrita dentro de `Batch`/`Sequence`.
* `Sequence(a, b)` garante que `a` conclua antes de `b` começar.
* `Batch(a, b)` dispara comandos filhos sem uma ordem estrita de conclusão.
* Dentro de um tick, nós prontos drenam em ordem FIFO até o limite de 64 passos
  por plano.

## Atalhos globais {#global-hotkeys}

Independentemente de `handle_event`, o runtime intercepta:

* `Ctrl+C` → saída graciosa (encerra o loop, chama `model.on_quit()` e restaura
  o terminal).
* Suspensão/retomada com `Ctrl+Z` cooperando com `SIGTSTP`/`SIGCONT` não está
  implementada.

A verificação de `Ctrl+C` ocorre *antes* de `handle_event` e é incondicional,
portanto `handle_event` não consegue suprimi-la.

## Contrapressão {#backpressure}

Como cada plano ativo avança até 64 vezes por tick, streams rápidos podem saturar
seu orçamento por tick. Envolva produtores de alta frequência com
`throttle`/`debounce` de `core.async.stream.StreamExt`:

```verum
let throttled = raw_stream.throttle(1, Duration.from_millis(50));
```

`sub_from_stream` recebe um `Heap<dyn AppStream<Msg>>` com posse. Passe um
stream que já tenha esse tipo de objeto de trait. Por exemplo, aplicar `Heap.new`
ao stream limitado produzido por `stream_once(7)` gera um heap contendo seu
tipo concreto; passar esse valor diretamente para `sub_from_stream` gera o erro
`E400`.
