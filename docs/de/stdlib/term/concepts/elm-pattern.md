---
sidebar_position: 2
title: Das Elm-Muster
description: "Model / update / view / subscriptions in Verum, mit vollständiger Async-Integration."
locale: "de"
canonicalId: "stdlib/term/concepts/elm-pattern"
canonicalSha256: "881c6406cff99c63"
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
      Sub["Subscription<br/>Interval · Every · Once · Stream"] --> Msg
      State --> V[view]
      V --> F[(Frame)]
      F --> R[Render]
    end
```

## Schnellstart {#quick-start}

Steuern Sie einen reinen TEA-`update`-Zustandsautomaten direkt in `main()` und überprüfen Sie die ausgegebenen `Command`-Werte:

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

## Das `Model`-Protokoll {#the-model-protocol}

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
als `Command.Async(future)` oder `Command.Tick(duration, thunk)`.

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

Beschreibt deklarativ Nachrichtenquellen, welche die Laufzeitumgebung bei jedem
Frame abfragen soll: Timer (`interval`, `every`, `once`) und benutzerdefinierte
`AppStream<Msg>`-Adapter (`sub_from_stream`). Die Schleife verfolgt aktive
Subscriptions in ihrer kooperativen `AppPlan`-Warteschlange und verwirft sie
beim Beenden automatisch.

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
| `task(fut)` | `task(FetchUsersTask.new(url))` (`fut: F where F: AppFuture<Msg>`) |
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

## Ausführungsmodell {#execution-model}

Sowohl `run(model)` als auch `run_async(model)` treiben dieselbe kooperative
`run_loop(model)` (`core/term/app/app.vr`). Die Schleife initialisiert eine
aktive `List<AppPlan<M.Msg>>`-Warteschlange mit `model.init()` und
`model.subscriptions()` und wiederholt dann:

```mermaid
flowchart LR
    R["Frame rendern"] --> S["AppPlans schrittweise ausführen<br/>≤64 Schritte / Plan"]
    S --> U["model.update → AppPlan einreihen"]
    U --> P["Event-Poll<br/>16 ms Budget"]
    P --> R
    P --> E["handle_event → update"]
    E --> S
```

Jeder aktive `AppPlan` wird mit `noop_context()` bis zu 64 Schritte pro Tick
abgefragt (um zu verhindern, dass eine Nachrichtenflut das Rendering
aushungert), und die Terminaleingabe wird mit einem Frame-Budget von 16 ms
(≈ 60 FPS) abgefragt.

Beim Beenden — durch `Command.Quit`, `Ctrl+C`, Eingabe-EOF oder einen
Terminal-I/O-Fehler — führt die Laufzeitumgebung folgende Schritte aus:

1. verlässt die Tick-Schleife und beendet das Polling aktiver `AppPlan`-Knoten;
2. ruft `model.on_quit()` auf;
3. stellt den Terminalzustand wieder her (Alt-Screen verlassen, Raw-Modus aus,
   Cursor anzeigen);
4. verwirft verbleibende `AppPlan`-Knoten bei der Rückkehr der Schleife und gibt `IoResult<()>` an den Aufrufer zurück.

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
