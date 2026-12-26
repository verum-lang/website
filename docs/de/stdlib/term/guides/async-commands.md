---
sidebar_position: 1
title: Asynchrone Commands & Subscriptions
description: "Seiteneffekte auf Verum-Art — reifiziert, abbrechbar, asynchron."
locale: "de"
canonicalId: "stdlib/term/guides/async-commands"
canonicalSha256: "02bfb8d41f5a4fd1"
slug: "/de/docs/stdlib/term/guides/async-commands"
status: partial
status_detail: "Leitfaden zu Command und Subscription in core.term.app; core-tests/term/app/command ist stable, während Subscriptions und die vollständige Event-Loop-Ausführung in INVENTORY.md weiterhin unverified sind."
---

# Asynchrone Commands & Subscriptions {#async-commands-subscriptions}

Die Dualität aus `Command` und `Subscription` sorgt dafür, dass eine TUI-App
ihr `update` rein (pure) hält und dennoch echte Arbeit verrichtet — Netzwerk,
Festplatte, Timer, Streams. Diese Seite ist ein Praxisleitfaden; die Typen
selbst finden Sie unter [das Elm-Muster](../concepts/elm-pattern.md).

## Kurzfassung {#tl-dr}

| Sie möchten… | Verwenden Sie |
|---|---|
| Einen synchronen Thunk ausführen und den Rückgabewert in eine `Msg` umwandeln | `perform(thunk)` |
| Ein asynchrones Future starten und sein Ergebnis als `Msg` liefern | `task(future)` |
| Mehrere Commands parallel ausführen | `batch([c1, c2, c3])` |
| Mehrere Commands sequenziell ausführen | `sequence([c1, c2, c3])` |
| Einmaliger Timer → Msg nach `d` | `tick(d, \|\| Msg.Timeout)` |
| Periodischer Tick | `interval(d, \|\| Msg.Tick)` |
| Tick mit Zeitstempel | `every(d, \|t\| Msg.Clock(t))` |
| Aus einem besessenen `Heap<dyn Stream<Item = Msg>>` empfangen | `sub_from_stream(stream)` |
| Beenden | `quit()` |

Alle asynchrone Arbeit beachtet das globale `CancellationToken` der App —
wenn der Benutzer beendet, wird jedes verfügbare Future benachrichtigt und
beendet sich sauber.

## Beispiel: Daten abrufen {#example-fetch-data}

```verum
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
        task(async { Msg.Loaded(fetch_users().await) })
    }

    fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Load => {
                self.loading = true;
                self.error = None;
                task(async { Msg.Loaded(fetch_users().await) })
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
fn timer_and_stream<Msg>(
    log_stream: Heap<dyn Stream<Item = Msg>>,
    on_tick: fn() -> Msg,
) -> Subscription<Msg> {
    sub_batch([
        interval(Duration.from_millis(60), on_tick),
        sub_from_stream(log_stream),
    ])
}
```

Beide laufen nebenläufig; die Schleife leert Nachrichten im Round-Robin-Verfahren.

## Abbruch (Cancellation) {#cancellation}

Alle Tasks, die von `Command.Async`, `Command.Tick` und jeder
`Subscription`-Variante gestartet werden, beachten das `CancellationToken` der
App. Beim Beenden:

1. Die Schleife bricht aus (gibt `Ok(())` oder einen etwaigen Fehler zurück).
2. `cancel_src.cancel()` schaltet das Token um.
3. Jeder laufende Task prüft `token.is_cancelled()` und kehrt vorzeitig zurück.
4. Ihre `Sender<Msg>`-Klone werden gedroppt und schließen den Kanal.
5. `model.on_quit()` läuft; das Terminal wird wiederhergestellt.

Sie müssen nur selten explizite Abbruchlogik schreiben; alles ist bereits
verdrahtet. Wenn Sie etwas Außergewöhnliches tun (z. B. eine TCP-Verbindung
nach dem Beenden der UI offen halten), starten Sie Ihren eigenen Task mit
`core.async.spawn` außerhalb des Command-Systems.

## Backpressure {#backpressure}

Der Nachrichtenkanal ist unbegrenzt. Ein Stream, der schneller produziert, als
die Schleife `update` verarbeiten kann, lässt den Kanalpuffer bis zum
Speicherdruck anwachsen. Zwei Gegenmaßnahmen:

1. **An der Quelle drosseln / entprellen (Throttle / Debounce).**
   ```verum
   let throttled = raw.throttle(1, Duration.from_millis(50));
   ```

   Für den von der Subscription akzeptierten Stream-Typ siehe
   [Backpressure](../concepts/event-loop.md#backpressure).
2. **Duplikate in `update` verwerfen.** Wenn die neueste `Msg` ältere
   überholt, verwerfen Sie einfach den veralteten Zustandsübergang.

## Asynchrone Commands testen {#testing-async-commands}

Da `Command` ein *Wert* und kein Effekt ist, können Sie es inspizieren:

```verum
@test
fn increment_starts_no_fetch() {
    let mut m = State.default();
    let cmd = m.update(Msg.Increment);
    assert(cmd.is_noop());
}

@test
fn load_starts_fetch_task() {
    let mut m = State.default();
    let cmd = m.update(Msg.Load);
    match cmd {
        Command.Async(_) => {}
        _ => panic("expected an async command"),
    }
}
```

Wechseln Sie in einen Integrationstest mit einer echten Laufzeitumgebung, wenn
Sie den vollständigen Pfad durchlaufen möchten.
