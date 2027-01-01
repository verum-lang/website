---
sidebar_position: 2
title: Referência da API — framework de aplicação
description: Model, Command, Subscription, run, run_async, prompts interativos e marcadores de acessibilidade OSC 133.
status: partial
status_detail: "core-tests/term/app/accessibility está complete e core-tests/term/app/command está stable sob o interpretador; core-tests/term/app/{app, prompt, subscription} possuem cobertura parcial sob o interpretador, enquanto a execução do loop de eventos em TTY ao vivo e a paridade nativa AOT são rastreadas separadamente."
locale: "pt-br"
canonicalId: "stdlib/term/reference/api-app"
canonicalSha256: "6ee9891e9412f363"
slug: "/pt-br/docs/stdlib/term/reference/api-app"
---

# Referência da API — framework de aplicação {#api-reference-application-framework}

Todos os tipos e funções da Camada 6 residem em `core.term.app` (implementados em `core.term.app.{app, command, subscription, prompt, accessibility}`).

## Início rápido {#quick-start}

Construa e combine valores tipados `Command<Msg>` e `Subscription<Msg>` com `none()`, `quit()`, `.and(...)`, `interval(...)` e `sub_batch(...)`:

```verum
mount core.time.Duration;
mount core.term.app.command.{Command, none, quit};
mount core.term.app.subscription.{
    Subscription, none as sub_none, interval, batch as sub_batch,
};

type Msg is Inc | Tick | Stop;

fn emit_tick() -> Msg { Msg.Tick }

fn main() {
    let c0: Command<Msg> = none();
    let c1: Command<Msg> = quit();
    let combined = c0.and(c1);
    assert(none<Msg>().is_noop());
    assert(!combined.is_noop());

    let sub: Subscription<Msg> = sub_batch([
        sub_none(),
        interval(Duration.from_millis(250), emit_tick),
    ]);
    assert(sub is Subscription.Batch(_));
    print("term app command + subscription ok\n");
}
```

## Protocolo `Model` {#model-protocol}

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

## `AppMessage<Msg>` {#appmessage}

Envelope interno de mensagens entregue ao loop de runtime (implementações de
`Model` do usuário observam apenas `Self.Msg`):

```verum
public type AppMessage<Msg> is
    | User(Msg)
    | TermEvent(Event)
    | Tick(Instant)
    | Quit;
```

## `Command<Msg>` {#command}

```verum
public type AppFuture<Msg> is protocol {
    fn poll_msg(@noescape &mut self, @noescape cx: &mut Context) -> Poll<Msg>;
};

public type Command<Msg> is
    | Noop
    | Perform(fn() -> Msg)
    | Async(Heap<dyn AppFuture<Msg>>)
    | Batch(List<Command<Msg>>)
    | Sequence(List<Command<Msg>>)
    | Tick(Duration, fn() -> Msg)
    | Quit;

// Construtores em função livre (reexportados por core.term.app)
public fn none<Msg>() -> Command<Msg>;
public fn perform<Msg>(f: fn() -> Msg) -> Command<Msg>;
public fn task<Msg, F: AppFuture<Msg>>(fut: F) -> Command<Msg>;
public fn batch<Msg>(cmds: List<Command<Msg>>) -> Command<Msg>;
public fn sequence<Msg>(cmds: List<Command<Msg>>) -> Command<Msg>;
public fn tick<Msg>(delay: Duration, f: fn() -> Msg) -> Command<Msg>;
public fn quit<Msg>() -> Command<Msg>;

// Combinadores
implement<Msg> Command<Msg> {
    public fn is_noop(&self) -> Bool;
    public fn and(self, other: Command<Msg>) -> Command<Msg>;   // fan-out; absorve Noop
    public fn then(self, other: Command<Msg>) -> Command<Msg>;  // serial; achata Sequence
}
```

## `Subscription<Msg>` {#subscription}

```verum
public type AppStream<Msg> is protocol {
    fn poll_msg_next(@noescape &mut self, @noescape cx: &mut Context) -> Poll<Maybe<Msg>>;
};

public type Subscription<Msg> is
    | None
    | Interval(Duration, fn() -> Msg)
    | Every(Duration, fn(Instant) -> Msg)
    | Once(Duration, fn() -> Msg)
    | StreamSub(Heap<dyn AppStream<Msg>>)
    | Batch(List<Subscription<Msg>>);

// Construtores em função livre conforme reexportados por `core.term.app`:
public fn sub_none<Msg>() -> Subscription<Msg>;
public fn interval<Msg>(period: Duration, f: fn() -> Msg) -> Subscription<Msg>;
public fn every<Msg>(period: Duration, f: fn(Instant) -> Msg) -> Subscription<Msg>;
public fn once<Msg>(delay: Duration, f: fn() -> Msg) -> Subscription<Msg>;
public fn sub_from_stream<Msg>(s: Heap<dyn AppStream<Msg>>) -> Subscription<Msg>;
public fn sub_batch<Msg>(subs: List<Subscription<Msg>>) -> Subscription<Msg>;
```

:::note{title="Aliases dos construtores de assinatura em core.term.app"}
`core.term.app.subscription` define `none`, `from_stream` e `batch`. O módulo agregador `core.term.app` os reexporta como **`sub_none`**, **`sub_from_stream`** e **`sub_batch`** para que não colidam com `core.term.app.command.{none, batch}`.
:::

## Pontos de entrada {#entry-points}

```verum
/// Entrada síncrona — executa o loop de sondagem cooperativo `AppPlan`
/// (`noop_context()`) em conjunto com entrada síncrona `EventStream`.
public fn run<M: Model>(model: M) -> IoResult<()>;

/// Entrada assíncrona — wrapper `async fn` que delega para o mesmo loop
/// de sondagem síncrono (atualmente bloqueia a thread chamadora sem ceder).
public async fn run_async<M: Model>(model: M) -> IoResult<()>;
```

## Prompts {#prompts}

```verum
public fn confirm(message: Text) -> IoResult<Bool>;
public fn select(message: Text, options: &List<Text>) -> IoResult<Maybe<Int>>;
public fn input(message: Text) -> IoResult<Text>;
public fn multi_select(message: Text, options: &List<Text>) -> IoResult<List<Int>>;
public fn password(message: Text) -> IoResult<Text>;
```

Um prompt interativo renderiza um quadro antes de ler eventos de tecla da entrada padrão e restaura o terminal na saída. Falhas de configuração, desenho, entrada e restauração do terminal propagam-se através de `IoResult`.

- `select` e `multi_select` retornam índices baseados em zero; listas de opções vazias retornam `Maybe.None` ou uma lista vazia imediatamente sem abrir o terminal. Pressionar Escape cancela com o mesmo resultado vazio.
- Em `confirm`, Enter, Escape, `n` e `N` respondem `false`; `y` e `Y` respondem `true`.
- `input` e `password` usam a aproximação de fronteira de grafema (movendo e apagando um caractere base junto com sua marca combinante, e exibindo um glifo de máscara por agrupamento em `password`). Enter aceita; Escape retorna texto vazio.
- Como Escape, combinações com Alt e sequências de setas compartilham o byte inicial `0x1B`, o leitor de prompt aguarda até 30 ms por um byte seguinte antes de tratar um Escape isolado como cancelamento.

## Acessibilidade (`core.term.app.accessibility`) {#accessibility-core-term-app-accessibility}

`core.term.app` reexporta `SemanticZone`, `Politeness` e `write_semantic_zone`. Os quatro auxiliares de conveniência `mark_*` são importados diretamente de `core.term.app.accessibility`:

```verum
public type SemanticZone is
    | Prompt
    | CommandInput
    | CommandOutput
    | CommandEnd { public exit_code: Int }
    | Region { public role: Text, public label: Text }
    | Live { public politeness: Politeness };

public type Politeness is Off | Polite | Assertive;

public fn write_semantic_zone(writer: &mut (dyn EscapeWriter), zone: SemanticZone) -> IoResult<()>;
public fn mark_prompt_start(writer: &mut (dyn EscapeWriter)) -> IoResult<()>;
public fn mark_command_input(writer: &mut (dyn EscapeWriter)) -> IoResult<()>;
public fn mark_command_output(writer: &mut (dyn EscapeWriter)) -> IoResult<()>;
public fn mark_command_end(writer: &mut (dyn EscapeWriter), exit_code: Int) -> IoResult<()>;
```

Essas funções emitem sequências OSC 133 consumidas por shells e emuladores de terminal (iTerm2, WezTerm, Ghostty, Kitty) para salto entre prompts, seleção de saída de comandos e navegação por leitores de tela.
