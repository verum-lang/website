---
sidebar_position: 1
title: Comandos e assinaturas assíncronos
description: Efeitos colaterais no estilo Verum — reificados, canceláveis e assíncronos.
locale: "pt-br"
canonicalId: "stdlib/term/guides/async-commands"
canonicalSha256: "02bfb8d41f5a4fd1"
slug: "/pt-br/docs/stdlib/term/guides/async-commands"
status: partial
status_detail: "Guia para Command e Subscription em core.term.app; core-tests/term/app/command está stable, enquanto assinaturas e execução completa do loop de eventos permanecem não verificadas em INVENTORY.md."
---

# Comandos e assinaturas assíncronos {#async-commands-subscriptions}

A dualidade `Command` / `Subscription` é como uma aplicação TUI mantém `update`
puro enquanto ainda realiza trabalho real — rede, disco, temporizadores,
streams. Esta página é um guia prático; para os tipos em si, consulte
[o padrão Elm](../concepts/elm-pattern.md).

## Resumo {#tl-dr}

| Você quer… | Use isto |
|---|---|
| Executar um thunk síncrono e transformar seu valor de retorno em um `Msg` | `perform(thunk)` |
| Disparar um future assíncrono e entregar seu resultado como um `Msg` | `task(future)` |
| Vários comandos em paralelo | `batch([c1, c2, c3])` |
| Vários comandos em sequência | `sequence([c1, c2, c3])` |
| Temporizador único → Msg após `d` | `tick(d, \|\| Msg.Timeout)` |
| Tick periódico | `interval(d, \|\| Msg.Tick)` |
| Tick com carimbo de data/hora | `every(d, \|t\| Msg.Clock(t))` |
| Receber de um `Heap<dyn Stream<Item = Msg>>` com posse | `sub_from_stream(stream)` |
| Sair | `quit()` |

Todo trabalho assíncrono observa o `CancellationToken` global da aplicação —
quando o usuário sai, todo future disponível é notificado e se encerra de forma
limpa.

## Exemplo: buscar dados {#example-fetch-data}

```verum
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
        task(async { Msg.Loaded(fetch_users().await) })
    }

    fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Load => {
                self.loading = true;
                self.error = None;
                task(async { Msg.Loaded(fetch_users().await) })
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
fn timer_and_stream<Msg>(
    log_stream: Heap<dyn Stream<Item = Msg>>,
    on_tick: fn() -> Msg,
) -> Subscription<Msg> {
    sub_batch([
        interval(Duration.from_millis(60), on_tick),
        sub_from_stream(log_stream),
    ])
}
```

Ambos executam concorrentemente; o loop drena as mensagens em round-robin.

## Cancelamento {#cancellation}

Todas as tarefas lançadas a partir de `Command.Async`, `Command.Tick` e de cada
variante de `Subscription` observam o `CancellationToken` da aplicação. Ao sair:

1. O loop é interrompido (retorna `Ok(())` ou o erro ocorrido).
2. `cancel_src.cancel()` ativa o token.
3. Toda tarefa em execução verifica `token.is_cancelled()` e retorna antecipadamente.
4. Seus clones de `Sender<Msg>` são descartados, fechando o canal.
5. `model.on_quit()` é executado; o terminal é restaurado.

Você raramente precisa escrever tratamento explícito de cancelamento; tudo já
está conectado. Se estiver fazendo algo excepcional (por exemplo, manter uma
conexão TCP aberta após a interface sair), lance sua própria tarefa com
`core.async.spawn` fora do sistema de `Command`.

## Contrapressão {#backpressure}

O canal de mensagens é ilimitado. Um stream que produz mais rápido do que o loop
consegue executar `update` fará o buffer do canal crescer até pressionar a
memória. Há duas soluções:

1. **Limitação de taxa / debounce na origem.**
   ```verum
   let throttled = raw.throttle(1, Duration.from_millis(50));
   ```

   Para o tipo de stream aceito pela assinatura, consulte
   [Contrapressão](../concepts/event-loop.md#backpressure).
2. **Descartar duplicatas em `update`.** Se o `Msg` mais recente substituir os
   mais antigos, basta descartar a transição de estado obsoleta.

## Testando comandos assíncronos {#testing-async-commands}

Como `Command` é um *valor*, não um efeito, você pode inspecioná-lo:

```verum
@test
fn increment_starts_no_fetch() {
    let mut m = State.default();
    let cmd = m.update(Msg.Increment);
    assert(cmd.is_noop());
}

@test
fn load_starts_fetch_task() {
    let mut m = State.default();
    let cmd = m.update(Msg.Load);
    match cmd {
        Command.Async(_) => {}
        _ => panic("expected an async command"),
    }
}
```

Passe para um teste de integração com um runtime real quando quiser exercitar o
caminho completo.
