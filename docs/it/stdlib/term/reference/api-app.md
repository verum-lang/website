---
sidebar_position: 2
title: "Riferimento API — framework applicativo"
description: "Riferimento API per Model, Command, Subscription, run e run_async."
locale: "it"
canonicalId: "stdlib/term/reference/api-app"
canonicalSha256: "48b344811306606c"
slug: "/it/docs/stdlib/term/reference/api-app"
---

# Riferimento API — framework applicativo {#api-reference-application-framework}

Tutti i simboli risiedono in `core.term.app`; la maggior parte è riesportata da
`core.term.app.*`.

## Protocollo `Model` {#model-protocol}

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

// costruttori
public fn none<Msg>() -> Command<Msg>
public fn perform<Msg>(f: fn() -> Msg) -> Command<Msg>
public fn task<Msg, F: AppFuture<Msg>>(fut: F) -> Command<Msg>
public fn batch<Msg>(cmds: List<Command<Msg>>) -> Command<Msg>
public fn sequence<Msg>(cmds: List<Command<Msg>>) -> Command<Msg>
public fn tick<Msg>(delay: Duration, f: fn() -> Msg) -> Command<Msg>
public fn quit<Msg>() -> Command<Msg>

// combinatori
implement<Msg> Command<Msg> {
    fn is_noop(&self) -> Bool
    fn and(self, other: Command<Msg>) -> Command<Msg>    // esecuzione parallela; assorbe Noop
    fn then(self, other: Command<Msg>) -> Command<Msg>   // seriale; appiattisce Sequence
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

## Punti di ingresso {#entry-points}

```verum
/// Ingresso sincrono — blocca internamente sul runtime asincrono.
public fn run<M: Model>(model: M) -> IoResult<()>;

/// Ingresso asincrono — si integra con le future dell'utente tramite select / join.
public async fn run_async<M: Model>(model: M) -> IoResult<()>;
```

## Prompt {#prompts}

```verum
public fn confirm(message: Text) -> IoResult<Bool>;
public fn select(message: Text, options: &List<Text>) -> IoResult<Maybe<Int>>;
public fn input(message: Text) -> IoResult<Text>;
public fn multi_select(message: Text, options: &List<Text>) -> IoResult<List<Int>>;
public fn password(message: Text) -> IoResult<Text>;
```

Un prompt interattivo renderizza un frame prima di leggere il successivo evento da
tastiera dallo standard input. All'uscita tenta di ripristinare il terminale. Gli
errori di configurazione, disegno e input si propagano tramite `IoResult`. Se una
risposta è stata accettata o annullata, un errore di ripristino viene restituito al
chiamante.

Entrambe le funzioni di selezione restituiscono indici in base zero. Opzioni vuote
producono immediatamente `Maybe.None` oppure una lista vuota. Escape restituisce gli
stessi valori. In `confirm`, Invio, Escape e `n` rispondono `false`, mentre `y`
risponde `true`. Entrambe le lettere accettano anche il maiuscolo.

`input` e `password` usano l'approssimazione dei confini di grafema del widget di
testo. Ad esempio, spostano ed eliminano insieme una lettera con il proprio accento
combinante, e `password` mostra un solo glifo di mascheramento per quella coppia.
Invio restituisce il testo modificato e un evento Escape restituisce testo vuoto.

Un terminale può inviare lo stesso byte iniziale per Escape, Alt e i tasti freccia.
Il lettore di eventi attende fino a 30 millisecondi il byte successivo. Premere
Escape da solo annulla il prompt dopo tale intervallo.

## Accessibilità {#accessibility}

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

Queste funzioni emettono sequenze OSC 133; le shell che le integrano (`iTerm`, `WezTerm`,
`Ghostty`, `Kitty`) le usano per la semantica dello scrollback e l'integrazione con gli
screen reader.
