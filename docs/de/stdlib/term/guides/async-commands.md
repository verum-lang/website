---
sidebar_position: 1
title: Asynchrone Commands & Subscriptions
description: "Seiteneffekte auf Verum-Art — reifiziert, abbrechbar, asynchron."
locale: "de"
canonicalId: "stdlib/term/guides/async-commands"
canonicalSha256: "34a53845dc1908d9"
slug: "/de/docs/stdlib/term/guides/async-commands"
status: partial
status_detail: "Leitfaden zu Command und Subscription in core.term.app; core-tests/term/app/command ist stable und core-tests/term/app/subscription verfügt über partielle Interpreter-Abdeckung (Factory-Funktionen und AppStream-Polling), während die Live-TTY-Event-Loop-Ausführung und native AOT-Parität separat verfolgt werden."
---

# Asynchrone Commands & Subscriptions {#async-commands-subscriptions}

Die Dualität aus `Command` und `Subscription` sorgt dafür, dass eine TUI-App
ihr `update` rein (pure) hält und dennoch echte Arbeit verrichtet — Netzwerk,
Festplatte, Timer, Streams. Diese Seite ist ein Praxisleitfaden; die Typen
selbst finden Sie unter [das Elm-Muster](../concepts/elm-pattern.md).

## Schnellstart {#quick-start}

Komponieren Sie parallele (`batch`) und serielle (`sequence`) Commands zusammen mit Timer-Subscriptions (`interval`, `once`, `sub_batch`):

```verum
mount core.time.Duration;
mount core.term.app.command.{Command, batch, none, quit, sequence};
mount core.term.app.subscription.{
    Subscription, none as sub_none, interval, once, batch as sub_batch,
};

type Msg is Loaded | Tick | Done;

fn emit_tick() -> Msg { Msg.Tick }
fn emit_done() -> Msg { Msg.Done }

fn main() {
    let par: Command<Msg> = batch([none(), quit()]);
    let seq: Command<Msg> = sequence([none(), none()]);
    let sub: Subscription<Msg> = sub_batch([
        sub_none(),
        interval(Duration.from_millis(500), emit_tick),
        once(Duration.from_secs(2), emit_done),
    ]);
    assert(!par.is_noop());
    assert(!seq.is_noop());
    assert(sub is Subscription.Batch(_));
    print("term async commands ok\n");
}
```

## Kurzfassung {#tl-dr}

| Sie möchten… | Verwenden Sie |
|---|---|
| Einen synchronen Thunk ausführen und den Rückgabewert in eine `Msg` umwandeln | `perform(thunk)` |
| Eine `AppFuture<Msg>`-Aufgabe starten und ihr Ergebnis als `Msg` liefern | `task(app_future)` |
| Mehrere Commands parallel ausführen | `batch([c1, c2, c3])` |
| Mehrere Commands sequenziell ausführen | `sequence([c1, c2, c3])` |
| Einmaliger Timer → Msg nach `d` | `tick(d, \|\| Msg.Timeout)` |
| Periodischer Tick | `interval(d, \|\| Msg.Tick)` |
| Tick mit Zeitstempel | `every(d, \|t\| Msg.Clock(t))` |
| Aus einem besessenen `Heap<dyn AppStream<Msg>>` empfangen | `sub_from_stream(stream)` |
| Beenden | `quit()` |

Die Anwendungsschleife (`run` und `run_async` in `core.term.app`) führt
Commands und Subscriptions kooperativ in einer einzigen `AppPlan`-Warteschlange
aus, die bei jedem Frame mit `noop_context()` abgefragt wird (bis zu 64 Schritte
pro Plan und Tick). Wenn das Modell `Command.Quit` ausgibt oder der Benutzer
`Ctrl+C` drückt, wird die Schleife beendet und fragt aktive Pläne nicht mehr ab,
ruft `model.on_quit()` auf, stellt das Terminal wieder her und verwirft die
verbleibenden `AppPlan`s, sobald die Schleife zurückkehrt.

## Beispiel: Daten abrufen {#example-fetch-data}

`task(fut)` akzeptiert jeden Typ, der `AppFuture<Msg>` (`fn poll_msg(@noescape &mut self, @noescape cx: &mut Context) -> Poll<Msg>`) implementiert, jedoch keinen bloßen `async { ... }`-Block (es gibt keine Blanket-Implementierung von `Future` zu `AppFuture`):

```verum
mount core.async.poll.Poll;
mount core.async.waker.Context;
mount core.term.app.command.{AppFuture, Command, none, task};

type FetchUsersTask is { done: Bool };

implement AppFuture<Msg> for FetchUsersTask {
    fn poll_msg(@noescape &mut self, @noescape _cx: &mut Context) -> Poll<Msg> {
        Poll.Ready(Msg.Loaded(fetch_users_sync()))
    }
}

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
        task(FetchUsersTask { done: false })
    }

    fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Load => {
                self.loading = true;
                self.error = None;
                task(FetchUsersTask { done: false })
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

* `init` stößt den ersten Abruf an.
* `update` bei `Load` startet einen weiteren Abruf.
* `Loaded(Ok|Err)` hält das Ergebnis fest. Kein `.await` in `update` — nur
  Wertkonstruktion.

## Beispiel: Eine Uhr {#example-a-clock}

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
    fn view(&self, f: &mut Frame) { /* self.time anzeigen */ }
}
```

## Beispiel: Timer + Stream kombinieren {#example-combining-timer-stream}

```verum
mount core.term.app.subscription.AppStream;

fn timer_and_stream<Msg>(
    log_stream: Heap<dyn AppStream<Msg>>,
    on_tick: fn() -> Msg,
) -> Subscription<Msg> {
    sub_batch([
        interval(Duration.from_millis(60), on_tick),
        sub_from_stream(log_stream),
    ])
}
```

Beide werden bei jedem Frame kooperativ in der aktiven `AppPlan`-Warteschlange
schrittweise ausgeführt.

## Abbruch und Herunterfahren {#cancellation}

Da `run` / `run_async` jeden aktiven `AppPlan` direkt auf der UI-Schleife besitzen (ohne
abgekoppelte Hintergrund-Tasks oder einen MPSC-Kanal zu starten), ist das
Herunterfahren deterministisch:

1. `Command.Quit`, `Ctrl+C`, Eingabe-EOF oder ein Terminal-I/O-Fehler beendet
   die Schleife und fragt aktive `AppPlan`s nicht mehr ab.
2. `model.on_quit()` wird ausgeführt.
3. `terminal.restore()` verlässt den Raw-Modus und stellt den Bildschirm wieder
   her.
4. Verbleibende `AppPlan`s — einschließlich ausstehender `AppFuture`-, `Tick`- und
   `Subscription`-Knoten — werden verworfen, sobald die Schleife zurückkehrt.

Wenn Sie nicht-blockierende Hintergrund-I/O benötigen (etwa Netzwerkanfragen,
die den UI-Tick nicht blockieren dürfen), starten Sie mit `core.async.spawn`
Ihren eigenen Task, der über einen begrenzten Kanal kommuniziert, und fragen
Sie `try_recv()` innerhalb eines `AppFuture`- oder `AppStream`-Adapters ab.

## Backpressure {#backpressure}

Jeder aktive `AppPlan` wird pro Frame höchstens **64-mal schrittweise
ausgeführt**, sodass ein schnell produzierender `AppStream` weder das Rendering
noch die Tastatureingabe aushungern kann. Halten Sie Ihre
`AppStream`-Implementierungen dennoch begrenzt:

1. **Innerhalb des `AppStream`-Adapters drosseln oder zusammenführen** (oder
   aus einem begrenzten Kanal lesen), sodass `poll_msg_next` `Poll.Pending`
   zurückgibt, sobald das Budget des aktuellen Frames aufgebraucht ist.
   Details zur kooperativen Abfrageschleife finden Sie unter
   [Backpressure](../concepts/event-loop.md#backpressure).
2. **Duplikate in `update` verwerfen.** Wenn die neueste `Msg` ältere
   überholt, überschreiben Sie den ausstehenden Zustand direkt.

## Asynchrone Commands testen {#testing-async-commands}

Da `Command` ein *Wert* und kein Effekt ist, können Sie es inspizieren:

```verum
@test
fn loaded_starts_no_fetch() {
    let mut m = State { loading: true, users: [], error: None };
    let cmd = m.update(Msg.Loaded(Result.Ok([])));
    assert(!m.loading);
    assert(cmd.is_noop());
}

@test
fn load_starts_fetch_task() {
    let mut m = State { loading: false, users: [], error: None };
    let cmd = m.update(Msg.Load);
    match cmd {
        Command.Async(_) => {}
        _ => panic("expected an async command"),
    }
}
```

Wechseln Sie in einen Integrationstest mit einer echten Laufzeitumgebung, wenn
Sie den vollständigen Pfad durchlaufen möchten.
