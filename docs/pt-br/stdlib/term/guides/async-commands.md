---
sidebar_position: 1
title: Comandos e assinaturas assíncronos
description: Efeitos colaterais no estilo Verum — reificados, canceláveis e assíncronos.
locale: "pt-br"
canonicalId: "stdlib/term/guides/async-commands"
canonicalSha256: "34a53845dc1908d9"
slug: "/pt-br/docs/stdlib/term/guides/async-commands"
status: partial
status_detail: "Guia para Command e Subscription em core.term.app; core-tests/term/app/command está stable e core-tests/term/app/subscription possui cobertura parcial no interpretador (fábricas e sondagem de AppStream), enquanto a execução do loop de eventos em TTY ao vivo e a paridade nativa AOT são rastreadas separadamente."
---

# Comandos e assinaturas assíncronos {#async-commands-subscriptions}

A dualidade `Command` / `Subscription` é como uma aplicação TUI mantém `update`
puro enquanto ainda realiza trabalho real — rede, disco, temporizadores,
streams. Esta página é um guia prático; para os tipos em si, consulte
[o padrão Elm](../concepts/elm-pattern.md).

## Início rápido {#quick-start}

Componha comandos em paralelo (`batch`) e em sequência (`sequence`) junto com assinaturas de temporizador (`interval`, `once`, `sub_batch`):

```verum
mount core.time.Duration;
mount core.term.app.command.{Command, batch, none, quit, sequence};
mount core.term.app.subscription.{
    Subscription, none as sub_none, interval, once, batch as sub_batch,
};

type Msg is Loaded | Tick | Done;

fn emit_tick() -> Msg { Msg.Tick }
fn emit_done() -> Msg { Msg.Done }

fn main() {
    let par: Command<Msg> = batch([none(), quit()]);
    let seq: Command<Msg> = sequence([none(), none()]);
    let sub: Subscription<Msg> = sub_batch([
        sub_none(),
        interval(Duration.from_millis(500), emit_tick),
        once(Duration.from_secs(2), emit_done),
    ]);
    assert(!par.is_noop());
    assert(!seq.is_noop());
    assert(sub is Subscription.Batch(_));
    print("term async commands ok\n");
}
```

## Resumo {#tl-dr}

| Você quer… | Use isto |
|---|---|
| Executar um thunk síncrono e transformar seu valor de retorno em um `Msg` | `perform(thunk)` |
| Disparar uma tarefa `AppFuture<Msg>` e entregar seu resultado como um `Msg` | `task(app_future)` |
| Vários comandos em paralelo | `batch([c1, c2, c3])` |
| Vários comandos em sequência | `sequence([c1, c2, c3])` |
| Temporizador único → Msg após `d` | `tick(d, \|\| Msg.Timeout)` |
| Tick periódico | `interval(d, \|\| Msg.Tick)` |
| Tick com carimbo de data/hora | `every(d, \|t\| Msg.Clock(t))` |
| Receber de um `Heap<dyn AppStream<Msg>>` com posse | `sub_from_stream(stream)` |
| Sair | `quit()` |

O loop de aplicação (`run` e `run_async` em `core.term.app`) executa comandos e
assinaturas cooperativamente em uma única fila `AppPlan` sondada com
`noop_context()` a cada frame (até 64 passos por plano por tick). Quando o
modelo emite `Command.Quit` ou o usuário pressiona `Ctrl+C`, o loop é encerrado
e para de sondar planos ativos, invoca `model.on_quit()`, restaura o terminal e
descarta os `AppPlan`s restantes quando o loop retorna.

## Exemplo: buscar dados {#example-fetch-data}

`task(fut)` aceita qualquer tipo que implemente `AppFuture<Msg>` (`fn poll_msg(@noescape &mut self, @noescape cx: &mut Context) -> Poll<Msg>`), não um bloco `async { ... }` simples (não há impl genérica de `Future` para `AppFuture`):

```verum
mount core.async.poll.Poll;
mount core.async.waker.Context;
mount core.term.app.command.{AppFuture, Command, none, task};

type FetchUsersTask is { done: Bool };

implement AppFuture<Msg> for FetchUsersTask {
    fn poll_msg(@noescape &mut self, @noescape _cx: &mut Context) -> Poll<Msg> {
        Poll.Ready(Msg.Loaded(fetch_users_sync()))
    }
}

type State is {
    loading: Bool,
    users: List<User>,
    error: Maybe<Text>,
};

type Msg is
    | Load
    | Loaded(Result<List<User>, Text>);

implement Model for State {
    type Msg = Msg;

    fn init(&self) -> Command<Msg> {
        task(FetchUsersTask { done: false })
    }

    fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Load => {
                self.loading = true;
                self.error = None;
                task(FetchUsersTask { done: false })
            }
            Loaded(Ok(users)) => {
                self.loading = false;
                self.users = users;
                none()
            }
            Loaded(Err(e)) => {
                self.loading = false;
                self.error = Some(e);
                none()
            }
        }
    }

    fn view(&self, f: &mut Frame) { /* … */ }
}
```

* `init` dispara a primeira busca.
* `update` em `Load` inicia outra busca.
* `Loaded(Ok|Err)` registra o resultado. Nenhum `.await` em `update` — apenas
  construção de valor.

## Exemplo: um relógio {#example-a-clock}

```verum
implement Model for ClockApp {
    type Msg = Msg;
    fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Tick(now) => { self.time = now; none() }
        }
    }
    fn subscriptions(&self) -> Subscription<Msg> {
        every(Duration.from_secs(1), |now| Msg.Tick(now))
    }
    fn view(&self, f: &mut Frame) { /* exibe self.time */ }
}
```

## Exemplo: combinando temporizador + stream {#example-combining-timer-stream}

```verum
mount core.term.app.subscription.AppStream;

fn timer_and_stream<Msg>(
    log_stream: Heap<dyn AppStream<Msg>>,
    on_tick: fn() -> Msg,
) -> Subscription<Msg> {
    sub_batch([
        interval(Duration.from_millis(60), on_tick),
        sub_from_stream(log_stream),
    ])
}
```

Ambos são avançados cooperativamente dentro da fila ativa `AppPlan` a cada frame.

## Cancelamento e encerramento {#cancellation}

Como `run` / `run_async` detêm a posse de cada `AppPlan` ativo diretamente no loop de UI (sem lançar tarefas destacadas em segundo plano nem um canal MPSC), o encerramento é determinístico:

1. `Command.Quit`, `Ctrl+C`, EOF na entrada ou um erro de E/S do terminal interrompem o loop e param de sondar `AppPlan`s ativos.
2. `model.on_quit()` é executado.
3. `terminal.restore()` sai do modo raw e restaura a tela.
4. `AppPlan`s restantes — incluindo nós pendentes de `AppFuture`, `Tick` e `Subscription` — são descartados quando o loop retorna.

Se você precisar de E/S não bloqueante em segundo plano (como requisições de rede que não podem travar o tick da UI), execute sua própria tarefa com `core.async.spawn` comunicando-se por meio de um canal limitado e sonde `try_recv()` dentro de um adaptador `AppFuture` ou `AppStream`.

## Contrapressão {#backpressure}

Cada `AppPlan` ativo é avançado no máximo **64 vezes por frame**, para que um `AppStream` que produza rápido demais não impeça a renderização nem a entrada de teclado. Ainda assim, mantenha suas implementações de `AppStream` limitadas:

1. **Faça limitação de taxa ou coalescência dentro do adaptador `AppStream`** (ou leia de um canal limitado) para que `poll_msg_next` retorne `Poll.Pending` assim que o orçamento do frame atual for gasto.
   Para detalhes sobre o loop cooperativo de sondagem, consulte
   [Contrapressão](../concepts/event-loop.md#backpressure).
2. **Descarte duplicatas em `update`.** Se o `Msg` mais recente substituir os
   mais antigos, sobrescreva o estado pendente diretamente.

## Testando comandos assíncronos {#testing-async-commands}

Como `Command` é um *valor*, não um efeito, você pode inspecioná-lo:

```verum
@test
fn loaded_starts_no_fetch() {
    let mut m = State { loading: true, users: [], error: None };
    let cmd = m.update(Msg.Loaded(Result.Ok([])));
    assert(!m.loading);
    assert(cmd.is_noop());
}

@test
fn load_starts_fetch_task() {
    let mut m = State { loading: false, users: [], error: None };
    let cmd = m.update(Msg.Load);
    match cmd {
        Command.Async(_) => {}
        _ => panic("expected an async command"),
    }
}
```

Passe para um teste de integração com um runtime real quando quiser exercitar o
caminho completo.
