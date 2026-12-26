---
sidebar_position: 2
title: Das Elm-Muster
description: "Model / update / view / subscriptions in Verum, mit vollständiger Async-Integration."
locale: "de"
canonicalId: "stdlib/term/concepts/elm-pattern"
canonicalSha256: "2ca7c0be08c31d84"
slug: "/de/docs/stdlib/term/concepts/elm-pattern"
status: partial
status_detail: "Konzeptleitfaden zur Architektur (Model / Command / Subscription) von core.term.app; core-tests/term/app/command ist stable und core-tests/term/app/accessibility ist complete, während die vollständige Event-Loop und Prompts in INVENTORY.md weiterhin unverified sind."
---

# Das Elm-Muster in Verum {#the-elm-pattern-in-verum}

Verums TUI-Framework basiert auf The Elm Architecture (TEA): einer reinen
Zustandsübergangsfunktion, einer reinen View-Funktion und einer reifizierten
Beschreibung der seiteneffektbehafteten Laufzeitaktionen (Commands), welche die Laufzeitumgebung ausführen soll — abgegrenzt von Verums Berechnungseigenschaften zur Kompilierzeit. TEA ist
nicht bloß eine Stilentscheidung — es ist das Fundament, das Ihnen strukturierte
Nebenläufigkeit, deterministische Tests und sicheres Abbrechen (Cancellation)
ohne Zusatzaufwand ermöglicht.

```mermaid
flowchart LR
    subgraph Runtime
      E["Event<br/>Tastatur / Maus / Größenänderung"] --> H["handle_event"]
      H --> Msg
      Msg --> U["update(self, msg)"]
      U --> Cmd[Command]
      U --> State[("Neuer Zustand")]
      Cmd --> Disp["dispatch<br/>Sync · Async · Tick · Batch · Sequence"]
      Disp --> Msg
      Sub["Subscription<br/>Interval · Stream · Signal"] --> Msg
      State --> V[view]
      V --> F[(Frame)]
      F --> R[Render]
    end
```

## Das `Model`-Protokoll {#the-model-protocol}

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

Nur `update` und `view` sind verpflichtend. Die übrigen Methoden besitzen
sinnvolle Standardimplementierungen.

### `init` {#init}

Gibt das erste `Command` zurück, das beim Start ausgeführt (dispatched) wird.
Nutzen Sie es zum Laden persistierter Zustände, zum Vorwärmen von Caches oder
zum Registrieren eines einmaligen Begrüßungs-Ticks.

### `update` {#update}

Muss **rein (pure)** sein. Aktualisiert `self` anhand einer `Msg` und gibt ein
`Command` zurück, das beschreibt, *was die Laufzeitumgebung als Nächstes tun
soll*. Führen Sie hier keine I/O direkt aus; reifizieren Sie diese stattdessen
als `Command.Async(future)` oder `Command.Tick(duration, msg)`.

### `view` {#view}

Muss in `self` **rein (pure)** und **deterministisch** sein. Wird höchstens
einmal pro Frame aufgerufen; es darf keine Mutation außerhalb des
bereitgestellten `Frame` stattfinden.

### `handle_event` {#handleevent}

Bildet ein Low-Level-`Event` auf eine High-Level-`Msg` ab. Geben Sie `None`
zurück, um das Ereignis zu ignorieren. Diese Methode ist auch der richtige Ort,
um irrelevante Ereignisse herauszufiltern — etwa indem Sie `None` für
`Event.Mouse(_)` zurückgeben, wenn Ihre Anwendung rein tastaturgesteuert ist.

### `subscriptions` {#subscriptions}

Beschreibt deklarativ Nachrichtenquellen, welche die Laufzeitumgebung für Sie
aktiv halten soll: Timer, Streams, Signal-Handler. Jede zurückgegebene
`Subscription` wird in einen abgekoppelten (detached) Task ausgelagert, der
das globale `CancellationToken` überwacht.

### `on_quit` {#onquit}

Wird aufgerufen, nachdem die Event-Loop beendet wurde und bevor das Terminal
wiederhergestellt wird. Nutzen Sie die Methode, um Zustände zu speichern, eine
abschließende Zusammenfassung zu protokollieren usw.

## Commands — ausgehende Laufzeitaktionen {#commands-out-going-effects}

```verum
public type Command<Msg> is
    | Noop
    | Perform(fn() -> Msg)                          // synchroner Thunk
    | Async(Heap<dyn AppFuture<Msg>>)         // asynchrones Future
    | Batch(List<Command<Msg>>)                     // paralleles Fan-out
    | Sequence(List<Command<Msg>>)                  // serielle Kette
    | Tick(Duration, fn() -> Msg)                   // verzögerter Thunk
    | Quit;                                         // Laufzeit beenden
```

### Builder {#builders}

| Factory-Funktion | Beispiel |
|---|---|
| `none()` | `none()` |
| `perform(thunk)` | `perform(\|\| Msg.Loaded(read_file()))` |
| `task(fut)` | `task(async { fetch(url).await })` |
| `batch([a, b])` | startet beide parallel |
| `sequence([a, b])` | `a` wird abgeschlossen, bevor `b` startet |
| `tick(Duration.from_millis(500), \|\| Msg.Timeout)` | einmalig |
| `quit()` | kontrolliertes Beenden |

### Kombinatoren {#combinators}

`Command` bietet eine applikative DSL:

```verum
let c = task(load_profile())
    .and(task(load_friends()))          // Fan-out
    .then(perform(|| Msg.Ready));       // seriell
```

`and` absorbiert `Noop` und flacht verschachtelte `Batch`-Werte ab; `then`
flacht verschachtelte `Sequence`-Werte ab. Beide bewahren die
Reihenfolgesemantik.

## Subscriptions — eingehende Streams {#subscriptions-incoming-streams}

```verum
public type Subscription<Msg> is
    | None
    | Interval(Duration, fn() -> Msg)
    | Every(Duration, fn(Instant) -> Msg)
    | Once(Duration, fn() -> Msg)
    | StreamSub(Heap<dyn AppStream<Msg>>)
    | Batch(List<Subscription<Msg>>);
```

Für einen Animations-Tick alle 60 ms übergeben Sie einen Callback vom Typ
`fn() -> Msg` an `interval(Duration.from_millis(60), on_tick)`. Um eine Uhr
und einen Dateisystem-Watcher zu kombinieren, übergeben Sie den besessenen
(owned) Stream des Watchers an die Subscription.

```verum
fn clock_and_watcher<Msg>(
    watcher: Heap<dyn Stream<Item = Msg>>,
    on_clock: fn(Instant) -> Msg,
) -> Subscription<Msg> {
    sub_batch([
        every(Duration.from_secs(1), on_clock),
        sub_from_stream(watcher),
    ])
}
```

## Ausführungsmodell {#execution-model}

Intern führt `run(model)` den Aufruf `block_on(run_async(model))` aus. Die
asynchrone Variante erzeugt eine `CancellationTokenSource` sowie einen
unbegrenzten MPSC-Kanal für `Msg`, startet das initiale Command auf der
Laufzeitumgebung und tritt in die Event-Loop ein:

```mermaid
flowchart LR
    R[Render] --> D["Drain<br/>try_recv ×N"]
    D --> P["Event-Poll<br/>16 ms Budget"]
    P --> R
    P --> U["update bei Event→Msg"]
    U --> Disp["Cmd dispatchen"]
    Disp --> D
```

Das Leeren (Drain) ist pro Tick begrenzt (standardmäßig 64 Nachrichten), um zu
verhindern, dass eine Nachrichtenflut das Rendering aushungert. Das Frame-Budget
beträgt standardmäßig 16 ms (≈ 60 FPS).

Beim Beenden — durch `Command.Quit`, `Ctrl+C` oder ein `view`, das einen Fehler
ausgelöst hat — führt die Laufzeitumgebung folgende Schritte aus:

1. bricht das `CancellationToken` ab (alle Subscriptions und asynchronen
   Commands wachen auf und erkennen den Abbruch bei ihrer nächsten Prüfung);
2. ruft `model.on_quit()` auf;
3. stellt den Terminalzustand wieder her (Alt-Screen verlassen, Raw-Modus aus,
   Cursor anzeigen);
4. gibt das `IoResult<()>` der Schleife an den Aufrufer zurück.

## `update` testen {#testing-update}

Da `update` rein ist, sind Unit-Tests trivial:

```verum
@test
fn increments_counter() {
    let mut m = CounterModel { counter: 0 };
    let cmd = m.update(Msg.Increment);
    assert_eq(m.counter, 1);
    assert(cmd.is_noop());
}
```

Die Funktion `view` lässt sich ebenso einfach gegen ein Mock-`Frame`/`Buffer`
testen. Snapshot-Tests vergleichen das resultierende `Buffer.to_lines()` mit
einer eingecheckten erwarteten Ausgabe — siehe den
[Test-Leitfaden](../guides/testing-tui.md).
