---
sidebar_position: 2
title: "API-Referenz — App-Framework"
description: "Model, Command, Subscription, run, run_async, interaktive Prompts und OSC-133-Barrierefreiheitsmarker."
status: partial
status_detail: "core-tests/term/app/accessibility ist complete und core-tests/term/app/command ist unter dem Interpreter stable; core-tests/term/app/{app, prompt, subscription} verfügen über partielle Interpreter-Abdeckung, während die Live-TTY-Event-Loop-Ausführung und native AOT-Parität separat verfolgt werden."
locale: "de"
canonicalId: "stdlib/term/reference/api-app"
canonicalSha256: "6ee9891e9412f363"
slug: "/de/docs/stdlib/term/reference/api-app"
---

# API-Referenz — Anwendungs-Framework {#api-reference-application-framework}

Alle Schicht-6-Typen und -Funktionen befinden sich in `core.term.app`
(implementiert über `core.term.app.{app, command, subscription, prompt, accessibility}`).

## Schnellstart {#quick-start}

Erstellen und kombinieren Sie typisierte `Command<Msg>`- und `Subscription<Msg>`-Werte mit `none()`, `quit()`, `.and(...)`, `interval(...)` und `sub_batch(...)`:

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

## `Model`-Protokoll {#model-protocol}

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

Interner Nachrichtenumschlag, der an die Laufzeitschleife zugestellt wird (Benutzer-`Model`-Implementierungen
beobachten ausschließlich `Self.Msg`):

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

// Freie Builder-Funktionen (von core.term.app re-exportiert)
public fn none<Msg>() -> Command<Msg>;
public fn perform<Msg>(f: fn() -> Msg) -> Command<Msg>;
public fn task<Msg, F: AppFuture<Msg>>(fut: F) -> Command<Msg>;
public fn batch<Msg>(cmds: List<Command<Msg>>) -> Command<Msg>;
public fn sequence<Msg>(cmds: List<Command<Msg>>) -> Command<Msg>;
public fn tick<Msg>(delay: Duration, f: fn() -> Msg) -> Command<Msg>;
public fn quit<Msg>() -> Command<Msg>;

// Kombinatoren
implement<Msg> Command<Msg> {
    public fn is_noop(&self) -> Bool;
    public fn and(self, other: Command<Msg>) -> Command<Msg>;   // Fan-out; absorbiert Noop
    public fn then(self, other: Command<Msg>) -> Command<Msg>;  // seriell; flacht Sequence ab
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

// Freie Builder-Funktionen, wie von `core.term.app` re-exportiert:
public fn sub_none<Msg>() -> Subscription<Msg>;
public fn interval<Msg>(period: Duration, f: fn() -> Msg) -> Subscription<Msg>;
public fn every<Msg>(period: Duration, f: fn(Instant) -> Msg) -> Subscription<Msg>;
public fn once<Msg>(delay: Duration, f: fn() -> Msg) -> Subscription<Msg>;
public fn sub_from_stream<Msg>(s: Heap<dyn AppStream<Msg>>) -> Subscription<Msg>;
public fn sub_batch<Msg>(subs: List<Subscription<Msg>>) -> Subscription<Msg>;
```

:::note{title="Subscription-Builder-Aliase in core.term.app"}
`core.term.app.subscription` definiert `none`, `from_stream` und `batch`. Das
Dachmodul `core.term.app` re-exportiert sie als **`sub_none`**,
**`sub_from_stream`** und **`sub_batch`**, damit sie nicht mit
`core.term.app.command.{none, batch}` kollidieren.
:::

## Einstiegspunkte {#entry-points}

```verum
/// Synchroner Einstieg — führt die kooperative `AppPlan`-Polling-Schleife
/// (`noop_context()`) zusammen mit synchroner `EventStream`-Eingabe aus.
public fn run<M: Model>(model: M) -> IoResult<()>;

/// Asynchroner Einstieg — `async fn`-Wrapper, der an dieselbe synchrone
/// Polling-Schleife delegiert (blockiert derzeit den aufrufenden Thread ohne abzugeben).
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

Ein interaktiver Prompt rendert einen Frame, bevor Tastenereignisse von der
Standardeingabe gelesen werden, und stellt das Terminal beim Verlassen wieder
her. Setup-, Zeichen-, Eingabe- und Terminal-Wiederherstellungsfehler werden über
`IoResult` weitergeleitet.

- `select` und `multi_select` geben nullbasierte Indizes zurück; leere
  Optionslisten geben sofort `Maybe.None` bzw. eine leere Liste zurück, ohne
  das Terminal zu öffnen. Das Drücken von Escape bricht mit demselben leeren
  Ergebnis ab.
- Bei `confirm` antworten Enter, Escape, `n` und `N` mit `false`; `y` und `Y`
  antworten mit `true`.
- `input` und `password` verwenden die Graphem-Grenzen-Näherung (sie bewegen
  und löschen ein Basiszeichen zusammen mit seinem Kombinationszeichen und
  zeigen bei `password` eine Maskenglyphe pro Cluster). Enter bestätigt; Escape
  gibt leeren Text zurück.
- Da Escape, Alt-Kombinationen und Pfeilsequenzen das Einleitungsbyte `0x1B`
  teilen, wartet der Prompt-Reader bis zu 30 ms auf ein Folgebyte, bevor ein
  alleinstehendes Escape als Abbruch behandelt wird.

## Barrierefreiheit (`core.term.app.accessibility`) {#accessibility-core-term-app-accessibility}

`core.term.app` re-exportiert `SemanticZone`, `Politeness` und
`write_semantic_zone`. Die vier Komfort-Helfer `mark_*` werden direkt aus
`core.term.app.accessibility` eingebunden:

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

Diese geben OSC-133-Sequenzen aus, die von Shells und Terminal-Emulatoren
(iTerm2, WezTerm, Ghostty, Kitty) für Prompt-Sprünge, Befehlsausgabe-Auswahl
und Screenreader-Navigation ausgewertet werden.
