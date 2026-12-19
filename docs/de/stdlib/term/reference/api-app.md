---
sidebar_position: 2
title: "API-Referenz – App-Framework"
description: "Typen und Einstiegspunkte: Model, Command, Subscription, run und run_async."
locale: "de"
canonicalId: "stdlib/term/reference/api-app"
canonicalSha256: "1e5f02e46a6ccad6"
slug: "/de/docs/stdlib/term/reference/api-app"
---

# API-Referenz – Anwendungs-Framework {#api-reference-application-framework}

Alle Symbole befinden sich in `core.term.app`; die meisten werden über
`core.term.app.*` re-exportiert.

## `Model`-Protokoll {#model-protocol}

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
    | Async(Heap<dyn Future<Output = Msg>>)
    | Batch(List<Command<Msg>>)
    | Sequence(List<Command<Msg>>)
    | Tick(Duration, fn() -> Msg)
    | Quit;

// Konstruktoren
public fn none<Msg>() -> Command<Msg>
public fn perform<Msg>(f: fn() -> Msg) -> Command<Msg>
public fn task<Msg, F: Future<Output = Msg>>(fut: F) -> Command<Msg>
public fn batch<Msg>(cmds: List<Command<Msg>>) -> Command<Msg>
public fn sequence<Msg>(cmds: List<Command<Msg>>) -> Command<Msg>
public fn tick<Msg>(delay: Duration, f: fn() -> Msg) -> Command<Msg>
public fn quit<Msg>() -> Command<Msg>

// Kombinatoren
implement<Msg> Command<Msg> {
    fn is_noop(&self) -> Bool
    fn and(self, other: Command<Msg>) -> Command<Msg>    // Fan-out; absorbiert Noop
    fn then(self, other: Command<Msg>) -> Command<Msg>   // seriell; flacht Sequence ab
}
```

## `Subscription<Msg>` {#subscription}

```verum
public type Subscription<Msg> is
    | None
    | Interval(Duration, fn() -> Msg)
    | Every(Duration, fn(Instant) -> Msg)
    | Once(Duration, fn() -> Msg)
    | StreamSub(Heap<dyn Stream<Item = Msg>>)
    | Batch(List<Subscription<Msg>>);

public fn none<Msg>() -> Subscription<Msg>
public fn interval<Msg>(period: Duration, f: fn() -> Msg) -> Subscription<Msg>
public fn every<Msg>(period: Duration, f: fn(Instant) -> Msg) -> Subscription<Msg>
public fn once<Msg>(delay: Duration, f: fn() -> Msg) -> Subscription<Msg>
public fn from_stream<Msg>(s: Heap<dyn Stream<Item = Msg>>) -> Subscription<Msg>
public fn batch<Msg>(subs: List<Subscription<Msg>>) -> Subscription<Msg>
```

## Einstiegspunkte {#entry-points}

```verum
/// Synchroner Einstieg — blockiert intern auf der Async-Laufzeit.
public fn run<M: Model>(model: M) -> IoResult<()>;

/// Asynchroner Einstieg — integriert sich über select / join mit Benutzer-Futures.
public async fn run_async<M: Model>(model: M) -> IoResult<()>;
```

## Eingabeaufforderungen {#prompts}

```verum
public fn confirm(message: Text) -> IoResult<Bool>;
public fn select(message: Text, options: &List<Text>) -> IoResult<Maybe<Int>>;
public fn input(message: Text) -> IoResult<Text>;
public fn multi_select(message: Text, options: &List<Text>) -> IoResult<List<Int>>;
public fn password(message: Text) -> IoResult<Text>;
```

Eine interaktive Eingabeaufforderung rendert einen Frame, bevor sie das nächste
Tastenereignis von der Standardeingabe liest. Beim Beenden versucht sie, das
Terminal wiederherzustellen. Fehler bei Einrichtung, Darstellung und Eingabe
werden über `IoResult` propagiert. Wurde eine Antwort akzeptiert oder
abgebrochen, wird ein Wiederherstellungsfehler an den Aufrufer zurückgegeben.

Beide Auswahlfunktionen geben nullbasierte Indizes zurück. Leere Optionen
liefern sofort `Maybe.None` oder eine leere Liste. Escape gibt dieselben Werte
zurück. Bei `confirm` antworten Enter, Escape und `n` mit `false`, während `y`
mit `true` antwortet. Beide Buchstaben werden auch großgeschrieben akzeptiert.

`input` und `password` verwenden die Graphem-Grenzen-Approximation des
Text-Widgets. Beispielsweise bewegen und löschen sie einen Buchstaben mitsamt
seinem kombinierenden Akzent zusammen, und `password` zeigt für dieses Paar eine
einzelne Maskierungs-Glyphe an. Enter gibt den bearbeiteten Text zurück und ein
Escape-Ereignis liefert leeren Text.

Ein Terminal kann dasselbe Initialbyte für Escape, Alt und Pfeiltasten senden.
Der Ereignisleser wartet bis zu 30 Millisekunden auf das nächste Byte. Wird
Escape allein gedrückt, bricht dies die Eingabeaufforderung nach diesem Intervall
ab.

## Barrierefreiheit {#accessibility}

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

Diese emittieren OSC-133-Sequenzen; integrierende Shells (`iTerm`, `WezTerm`,
`Ghostty`, `Kitty`) nutzen sie für Scrollback-Semantik und
Screenreader-Integration.
