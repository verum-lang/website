---
sidebar_position: 2
title: "Riferimento API — framework applicativo"
description: "Model, Command, Subscription, run, run_async, prompt interattivi e marcatori di accessibilità OSC 133."
status: partial
status_detail: "core-tests/term/app/accessibility è complete e core-tests/term/app/command è stable sotto l'interprete; core-tests/term/app/{app, prompt, subscription} dispongono di copertura parziale sotto l'interprete, mentre l'esecuzione del ciclo degli eventi su TTY dal vivo e la parità nativa AOT sono tracciate separatamente."
locale: "it"
canonicalId: "stdlib/term/reference/api-app"
canonicalSha256: "6ee9891e9412f363"
slug: "/it/docs/stdlib/term/reference/api-app"
---

# Riferimento API — framework applicativo {#api-reference-application-framework}

Tutti i tipi e le funzioni del Livello 6 risiedono in `core.term.app`
(implementati attraverso `core.term.app.{app, command, subscription, prompt, accessibility}`).

## Avvio rapido {#quick-start}

Costruisci e combina valori tipizzati `Command<Msg>` e `Subscription<Msg>` con `none()`, `quit()`, `.and(...)`, `interval(...)` e `sub_batch(...)`:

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

## Protocollo `Model` {#model-protocol}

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

Busta interna dei messaggi consegnata al loop di runtime (le implementazioni
utente di `Model` osservano soltanto `Self.Msg`):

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

// Builder a funzione libera (riesportati da core.term.app)
public fn none<Msg>() -> Command<Msg>;
public fn perform<Msg>(f: fn() -> Msg) -> Command<Msg>;
public fn task<Msg, F: AppFuture<Msg>>(fut: F) -> Command<Msg>;
public fn batch<Msg>(cmds: List<Command<Msg>>) -> Command<Msg>;
public fn sequence<Msg>(cmds: List<Command<Msg>>) -> Command<Msg>;
public fn tick<Msg>(delay: Duration, f: fn() -> Msg) -> Command<Msg>;
public fn quit<Msg>() -> Command<Msg>;

// Combinatori
implement<Msg> Command<Msg> {
    public fn is_noop(&self) -> Bool;
    public fn and(self, other: Command<Msg>) -> Command<Msg>;   // fan-out; assorbe Noop
    public fn then(self, other: Command<Msg>) -> Command<Msg>;  // seriale; appiattisce Sequence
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

// Builder a funzione libera così come riesportati da `core.term.app`:
public fn sub_none<Msg>() -> Subscription<Msg>;
public fn interval<Msg>(period: Duration, f: fn() -> Msg) -> Subscription<Msg>;
public fn every<Msg>(period: Duration, f: fn(Instant) -> Msg) -> Subscription<Msg>;
public fn once<Msg>(delay: Duration, f: fn() -> Msg) -> Subscription<Msg>;
public fn sub_from_stream<Msg>(s: Heap<dyn AppStream<Msg>>) -> Subscription<Msg>;
public fn sub_batch<Msg>(subs: List<Subscription<Msg>>) -> Subscription<Msg>;
```

:::note{title="Alias dei builder di Subscription in core.term.app"}
`core.term.app.subscription` definisce `none`, `from_stream` e `batch`.
L'ombrello `core.term.app` li riesporta come **`sub_none`**,
**`sub_from_stream`** e **`sub_batch`** affinché non entrino in collisione con
`core.term.app.command.{none, batch}`.
:::

## Punti d'ingresso {#entry-points}

```verum
/// Punto d'ingresso sincrono — esegue il ciclo di polling cooperativo `AppPlan`
/// (`noop_context()`) insieme all'input sincrono di `EventStream`.
public fn run<M: Model>(model: M) -> IoResult<()>;

/// Punto d'ingresso asincrono — wrapper `async fn` che delega allo stesso ciclo
/// di polling sincrono (attualmente blocca il thread chiamante senza cedere il controllo).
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

Un prompt interattivo renderizza un frame prima di leggere gli eventi da
tastiera dallo standard input e ripristina il terminale all'uscita. I fallimenti
di impostazione, disegno, input e ripristino del terminale si propagano tramite
`IoResult`.

- `select` e `multi_select` restituiscono indici in base zero; liste di opzioni
  vuote restituiscono immediatamente `Maybe.None` o una lista vuota senza aprire
  il terminale. Premere Esc annulla con lo stesso risultato vuoto.
- In `confirm`, Invio, Esc, `n` e `N` rispondono `false`; `y` e `Y` rispondono
  `true`.
- `input` e `password` usano l'approssimazione del confine di grafema (spostando
  ed eliminando un carattere base insieme al suo segno combinante, e mostrando
  un glifo maschera per cluster in `password`). Invio accetta; Esc restituisce
  testo vuoto.
- Poiché Esc, le combinazioni con Alt e le sequenze dei tasti freccia
  condividono il byte iniziale `0x1B`, il lettore dei prompt attende fino a 30
  ms un byte successivo prima di trattare un Esc isolato come annullamento.

## Accessibilità (`core.term.app.accessibility`) {#accessibility-core-term-app-accessibility}

`core.term.app` riesporta `SemanticZone`, `Politeness` e
`write_semantic_zone`. I quattro helper di comodo `mark_*` si montano
direttamente da `core.term.app.accessibility`:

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

Questi emettono sequenze OSC 133 consumate da shell ed emulatori di terminale
(iTerm2, WezTerm, Ghostty, Kitty) per il salto tra i prompt, la selezione
dell'output dei comandi e la navigazione tramite screen reader.
