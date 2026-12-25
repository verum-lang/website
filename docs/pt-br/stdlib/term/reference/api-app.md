---
sidebar_position: 2
title: Referência da API — framework de aplicação
description: "Referência da API para Model, Command, Subscription, run e run_async."
locale: "pt-br"
canonicalId: "stdlib/term/reference/api-app"
canonicalSha256: "48b344811306606c"
slug: "/pt-br/docs/stdlib/term/reference/api-app"
---

# Referência da API — framework de aplicação {#api-reference-application-framework}

Todos os símbolos residem em `core.term.app`; a maioria é reexportada de
`core.term.app.*`.

## Protocolo `Model` {#model-protocol}

```verum
public type Model is protocol {
    type Msg;

    fn init(&self) -> Command<Self.Msg> { none() }
    fn update(&mut self, msg: Self.Msg) -> Command<Self.Msg>;
    fn view(&self, frame: &mut Frame);
    fn handle_event(&self, event: Event) -> Maybe<Self.Msg> { None }
    fn subscriptions(&self) -> Subscription<Self.Msg> { Subscription.None }
    fn on_quit(&mut self) {}
};
```

## `Command<Msg>` {#command}

```verum
public type Command<Msg> is
    | Noop
    | Perform(fn() -> Msg)
    | Async(Heap<dyn AppFuture<Msg>>)
    | Batch(List<Command<Msg>>)
    | Sequence(List<Command<Msg>>)
    | Tick(Duration, fn() -> Msg)
    | Quit;

// construtores
public fn none<Msg>() -> Command<Msg>
public fn perform<Msg>(f: fn() -> Msg) -> Command<Msg>
public fn task<Msg, F: AppFuture<Msg>>(fut: F) -> Command<Msg>
public fn batch<Msg>(cmds: List<Command<Msg>>) -> Command<Msg>
public fn sequence<Msg>(cmds: List<Command<Msg>>) -> Command<Msg>
public fn tick<Msg>(delay: Duration, f: fn() -> Msg) -> Command<Msg>
public fn quit<Msg>() -> Command<Msg>

// combinadores
implement<Msg> Command<Msg> {
    fn is_noop(&self) -> Bool
    fn and(self, other: Command<Msg>) -> Command<Msg>    // execução paralela; absorve Noop
    fn then(self, other: Command<Msg>) -> Command<Msg>   // serial; achata Sequence
}
```

## `Subscription<Msg>` {#subscription}

```verum
public type Subscription<Msg> is
    | None
    | Interval(Duration, fn() -> Msg)
    | Every(Duration, fn(Instant) -> Msg)
    | Once(Duration, fn() -> Msg)
    | StreamSub(Heap<dyn AppStream<Msg>>)
    | Batch(List<Subscription<Msg>>);

public fn none<Msg>() -> Subscription<Msg>
public fn interval<Msg>(period: Duration, f: fn() -> Msg) -> Subscription<Msg>
public fn every<Msg>(period: Duration, f: fn(Instant) -> Msg) -> Subscription<Msg>
public fn once<Msg>(delay: Duration, f: fn() -> Msg) -> Subscription<Msg>
public fn from_stream<Msg>(s: Heap<dyn AppStream<Msg>>) -> Subscription<Msg>
public fn batch<Msg>(subs: List<Subscription<Msg>>) -> Subscription<Msg>
```

## Pontos de entrada {#entry-points}

```verum
/// Entrada síncrona — bloqueia internamente no runtime assíncrono.
public fn run<M: Model>(model: M) -> IoResult<()>;

/// Entrada assíncrona — integra-se com futures do usuário via select / join.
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

Um prompt interativo renderiza um quadro antes de ler o próximo evento de tecla da
entrada padrão. Ao sair, tenta restaurar o terminal. Falhas de configuração,
desenho e entrada se propagam através de `IoResult`. Se uma resposta
foi aceita ou cancelada, uma falha de restauração é retornada ao chamador.

Ambas as funções de seleção retornam índices baseados em zero. Opções vazias produzem
`Maybe.None` ou uma lista vazia imediatamente. Escape retorna os mesmos
valores. Em `confirm`, Enter, Escape e `n` respondem `false`, enquanto `y`
responde `true`. Ambas as letras também aceitam maiúsculas.

`input` e `password` usam a aproximação de limite de grafema do widget de
texto. Por exemplo, eles movem e apagam uma letra junto com seu
acento combinante, e `password` exibe um único glifo de máscara para
esse par. Enter retorna o texto editado e um evento Escape retorna texto
vazio.

Um terminal pode enviar o mesmo byte inicial para Escape, Alt e teclas de seta.
O leitor de eventos aguarda até 30 milissegundos pelo próximo byte. Pressionar
Escape sozinho cancela o prompt após esse intervalo.

## Acessibilidade {#accessibility}

```verum
public type SemanticZone is
    | Prompt
    | CommandInput
    | CommandOutput
    | CommandEnd { exit_code: Int }
    | Region { role: Text, label: Text }
    | Live { politeness: Politeness };

public type Politeness is Off | Polite | Assertive;

public fn write_semantic_zone(writer: &mut (dyn EscapeWriter), zone: SemanticZone) -> IoResult<()>;
public fn mark_prompt_start(writer: &mut (dyn EscapeWriter))      -> IoResult<()>;
public fn mark_command_input(writer: &mut (dyn EscapeWriter))     -> IoResult<()>;
public fn mark_command_output(writer: &mut (dyn EscapeWriter))    -> IoResult<()>;
public fn mark_command_end(writer: &mut (dyn EscapeWriter), exit_code: Int) -> IoResult<()>;
```

Essas funções emitem sequências OSC 133; shells integrados (`iTerm`, `WezTerm`,
`Ghostty`, `Kitty`) as utilizam para semântica de histórico de rolagem e integração
com leitores de tela.
