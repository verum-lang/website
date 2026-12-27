---
sidebar_position: 2
title: O padrão Elm
description: Model / update / view / subscriptions em Verum, com integração assíncrona completa.
locale: "pt-br"
canonicalId: "stdlib/term/concepts/elm-pattern"
canonicalSha256: "881c6406cff99c63"
slug: "/pt-br/docs/stdlib/term/concepts/elm-pattern"
status: partial
status_detail: "Guia conceitual da arquitetura Model / Command / Subscription de core.term.app; core-tests/term/app/command está stable e core-tests/term/app/accessibility está complete, enquanto o loop completo de eventos e prompts permanecem não verificados em INVENTORY.md."
---

# O padrão Elm em Verum {#the-elm-pattern-in-verum}

O framework TUI do Verum é construído em torno da Arquitetura Elm (TEA): uma
função pura de transição de estado, uma função pura de visualização e uma
descrição reificada das ações de runtime com efeitos colaterais (comandos) que o runtime deve executar — distintas das propriedades computacionais em tempo de compilação do Verum. A TEA não é apenas
uma escolha estilística — é o que permite ao framework oferecer concorrência
estruturada, testes determinísticos e cancelamento seguro sem esforço extra.

```mermaid
flowchart LR
    subgraph Runtime
      E["Event<br/>Teclado / Mouse / Redimensionamento"] --> H["handle_event"]
      H --> Msg
      Msg --> U["update(self, msg)"]
      U --> Cmd[Command]
      U --> State[(Novo estado)]
      Cmd --> Disp["dispatch<br/>Sync · Async · Tick · Batch · Sequence"]
      Disp --> Msg
      Sub["Subscription<br/>Interval · Every · Once · Stream"] --> Msg
      State --> V[view]
      V --> F[(Frame)]
      F --> R[Renderizar]
    end
```

## Início rápido {#quick-start}

Conduza uma máquina de estados TEA `update` pura diretamente em `main()` e verifique os valores `Command` emitidos:

```verum
mount core.term.app.command.{Command, none, quit};

type CounterMsg is Inc | Dec | Quit;
type ElmCounter is { value: Int };

implement ElmCounter {
    fn update(&mut self, msg: CounterMsg) -> Command<CounterMsg> {
        match msg {
            CounterMsg.Inc => { self.value += 1; none() }
            CounterMsg.Dec => { self.value -= 1; none() }
            CounterMsg.Quit => quit(),
        }
    }
}

fn main() {
    let mut app = ElmCounter { value: 0 };
    assert(app.update(CounterMsg.Inc).is_noop());
    assert(app.update(CounterMsg.Inc).is_noop());
    assert(app.update(CounterMsg.Dec).is_noop());
    assert(!app.update(CounterMsg.Quit).is_noop());
    assert_eq(app.value, 1);
    print(f"term elm ok: value={app.value}");
}
```

## O protocolo `Model` {#the-model-protocol}

```verum
public type Model is protocol {
    type Msg;

    fn init(@noescape &self) -> Command<Self.Msg> { Command.Noop }
    fn update(@noescape &mut self, msg: Self.Msg) -> Command<Self.Msg>;
    fn view(@noescape &self, @noescape frame: &mut Frame);
    fn handle_event(@noescape &self, event: Event) -> Maybe<Self.Msg> { Maybe.None }
    fn subscriptions(@noescape &self) -> Subscription<Self.Msg> { Subscription.None }
    fn on_quit(@noescape &mut self) {}
};
```

Apenas `update` e `view` são obrigatórios. Os demais possuem implementações
padrão sensatas.

### `init` {#init}

Retorna o primeiro `Command` a ser despachado na inicialização. Use-o para
carregar estado persistido, aquecer caches ou registrar um tick inicial único de
boas-vindas.

### `update` {#update}

Deve ser **puro**. Dado um `Msg`, atualize `self` e retorne um `Command`
descrevendo *o que o runtime deve fazer em seguida*. Não realize E/S aqui;
reifique-a como `Command.Async(future)` ou `Command.Tick(duration, thunk)`.

### `view` {#view}

Deve ser **puro** e **determinístico** em `self`. Chamado no máximo uma vez por
frame; sem mutação fora do `Frame` fornecido.

### `handle_event` {#handleevent}

Mapeia um `Event` de baixo nível em um `Msg` de alto nível. Retorne `None` para
ignorar o evento. Este método também é o lugar certo para filtrar eventos que
não interessam — por exemplo, retornar `None` para `Event.Mouse(_)` quando sua
aplicação usa apenas teclado.

### `subscriptions` {#subscriptions}

Descreve declarativamente fontes de mensagens que o runtime deve sondar a cada
frame: temporizadores (`interval`, `every`, `once`) e adaptadores
`AppStream<Msg>` personalizados (`sub_from_stream`). O loop rastreia assinaturas
ativas dentro de sua fila cooperativa `AppPlan` e as descarta automaticamente
ao sair.

### `on_quit` {#onquit}

Invocado depois que o loop de eventos termina e antes de o terminal ser
restaurado. Use-o para descarregar estado em disco, registrar um resumo final,
etc.

## Comandos — ações de runtime de saída {#commands-out-going-effects}

```verum
public type Command<Msg> is
    | Noop
    | Perform(fn() -> Msg)                          // thunk síncrono
    | Async(Heap<dyn AppFuture<Msg>>)         // future assíncrono
    | Batch(List<Command<Msg>>)                     // fan-out paralelo
    | Sequence(List<Command<Msg>>)                  // cadeia serial
    | Tick(Duration, fn() -> Msg)                   // thunk atrasado
    | Quit;                                         // encerrar runtime
```

### Construtores {#builders}

| Fábrica | Exemplo |
|---|---|
| `none()` | `none()` |
| `perform(thunk)` | `perform(\|\| Msg.Loaded(read_file()))` |
| `task(fut)` | `task(FetchUsersTask.new(url))` (`fut: F where F: AppFuture<Msg>`) |
| `batch([a, b])` | dispara ambos em paralelo |
| `sequence([a, b])` | `a` conclui antes de `b` começar |
| `tick(Duration.from_millis(500), \|\| Msg.Timeout)` | disparo único |
| `quit()` | encerramento gracioso |

### Combinadores {#combinators}

`Command` fornece uma DSL em estilo aplicativo:

```verum
let c = task(load_profile())
    .and(task(load_friends()))          // fan-out
    .then(perform(|| Msg.Ready));       // serial
```

`and` absorve `Noop` e achata `Batch`es aninhados; `then` achata `Sequence`s
aninhadas. Ambos preservam a semântica de ordenação.

## Assinaturas — streams de entrada {#subscriptions-incoming-streams}

```verum
public type Subscription<Msg> is
    | None
    | Interval(Duration, fn() -> Msg)
    | Every(Duration, fn(Instant) -> Msg)
    | Once(Duration, fn() -> Msg)
    | StreamSub(Heap<dyn AppStream<Msg>>)
    | Batch(List<Subscription<Msg>>);
```

Para um tick de animação a cada 60 ms, passe um callback do tipo `fn() -> Msg`
para `interval(Duration.from_millis(60), on_tick)`.
Para combinar um relógio e um observador de sistema de arquivos, passe o stream
com posse do observador para a assinatura.

```verum
mount core.term.app.subscription.AppStream;

fn clock_and_watcher<Msg>(
    watcher: Heap<dyn AppStream<Msg>>,
    on_clock: fn(Instant) -> Msg,
) -> Subscription<Msg> {
    sub_batch([
        every(Duration.from_secs(1), on_clock),
        sub_from_stream(watcher),
    ])
}
```

## Modelo de execução {#execution-model}

Tanto `run(model)` quanto `run_async(model)` conduzem o mesmo `run_loop(model)`
cooperativo (`core/term/app/app.vr`). O loop inicializa uma fila ativa
`List<AppPlan<M.Msg>>` com `model.init()` e `model.subscriptions()`, e então
repete:

```mermaid
flowchart LR
    R[Renderizar frame] --> S[Avançar AppPlans<br/>≤64 passos / plano]
    S --> U[model.update → enfileirar AppPlan]
    U --> P[Sondagem de eventos<br/>orçamento de 16ms]
    P --> R
    P --> E[handle_event → update]
    E --> S
```

Cada `AppPlan` ativo é sondado com `noop_context()` por até 64 passos por tick
(evitando que uma enxurrada de mensagens impeça a renderização), e a entrada do
terminal é sondada com um orçamento de frame de 16 ms (≈ 60 FPS).

Ao sair — `Command.Quit`, `Ctrl+C`, EOF na entrada ou um erro de E/S do terminal
— o runtime:

1. sai do loop de ticks e para de sondar os nós ativos de `AppPlan`;
2. invoca `model.on_quit()`;
3. restaura o estado do terminal (sai da tela alternativa, desativa o modo raw e
   exibe o cursor);
4. descarta os nós `AppPlan` restantes quando o loop retorna e devolve `IoResult<()>` ao chamador.

## Testando `update` {#testing-update}

Como `update` é puro, testes unitários são triviais:

```verum
@test
fn increments_counter() {
    let mut m = CounterModel { counter: 0 };
    let cmd = m.update(Msg.Increment);
    assert_eq(m.counter, 1);
    assert(cmd.is_noop());
}
```

A função `view` é igualmente testável contra um `Frame`/`Buffer` simulado.
Testes de snapshot comparam o `Buffer.to_lines()` resultante com uma saída
esperada versionada — consulte o [guia de testes](../guides/testing-tui.md).
