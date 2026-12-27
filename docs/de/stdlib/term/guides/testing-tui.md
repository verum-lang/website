---
sidebar_position: 5
title: "TUI-Apps testen"
description: "Unit-Tests für update, Snapshot-Tests für view und Integrationstests mit einem virtuellen Terminal."
locale: "de"
canonicalId: "stdlib/term/guides/testing-tui"
canonicalSha256: "a8f02f15a4983446"
slug: "/de/docs/stdlib/term/guides/testing-tui"
status: partial
status_detail: "Leitfaden zum Testen von Modellen aus core.term und Buffer-Snapshots; core-tests/term/app/command ist stable und core-tests/term/app/accessibility ist complete, während die Layer-3-Rendering- und vollständigen App-Loop-Suiten in INVENTORY.md weiterhin unverified sind."
---

# TUI-Anwendungen testen {#testing-tui-applications}

Da die Elm-Architektur seiteneffektbehaftete Laufzeitaktionen als `Command`-Werte verdinglicht und
`view` eine reine Funktion ist, lassen sich Verum-TUI-Apps außergewöhnlich gut
testen. Drei Testschichten decken den gesamten Stack ab:

## Schnellstart {#quick-start}

Führen Sie einen deterministischen Modellübergang direkt in `main()` aus, ohne ein Terminal-Backend zu starten:

```verum
mount core.term.app.command.{Command, none};

type Msg is Increment | Decrement;
type Counter is { count: Int };

implement Counter {
    fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Msg.Increment => { self.count += 1; none() }
            Msg.Decrement => { self.count -= 1; none() }
        }
    }
}

fn main() {
    let mut m = Counter { count: 0 };
    let cmd = m.update(Msg.Increment);
    assert_eq(m.count, 1);
    assert(cmd.is_noop());
    print(f"term testing ok: count={m.count}");
}
```

## 1. `update` per Unit-Test prüfen {#1-unit-test-update}

Die beiden folgenden Modelle gehören IHNEN, nicht der Bibliothek – ein
TUI-Modell ist ein beliebiger Record, auf dem Ihr `update` implementiert ist.
Sowohl `CounterModel` als auch `DataModel` sind hier ausgeschrieben, sodass jeder
Testblock auf dieser Seite für sich allein steht:

```verum
mount core.async.poll.Poll;
mount core.async.waker.Context;
mount core.term.app.command.{AppFuture, Command, none, task};
mount core.term.event.{Event, KeyCode};
mount core.term.layout.Rect;
mount core.term.render.Buffer;
mount core.term.style.Style;
mount core.term.widget.{Block, Borders, Line, Paragraph, Widget};

type Msg is Increment | Decrement | Load;

type CounterModel is { count: Int };

implement CounterModel {
    public fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Msg.Increment => { self.count += 1; none() }
            Msg.Decrement => { self.count -= 1; none() }
            Msg.Load      => none(),
        }
    }

    public fn handle_event(&self, ev: Event) -> Maybe<Msg> {
        match ev {
            Event.Key(k) if k.code() is KeyCode.Up   => Maybe.Some(Msg.Increment),
            Event.Key(k) if k.code() is KeyCode.Down => Maybe.Some(Msg.Decrement),
            _ => Maybe.None,
        }
    }

    public fn widget(&self) -> Paragraph {
        Paragraph.new().text([Line.raw(" ↑ increment · ↓ decrement ")])
            .block(Block.new().borders(Borders.ALL).title(f" Counter: {self.count} "))
            .style(Style.new())
    }
}

type LoadRowsTask is ();

implement AppFuture<Msg> for LoadRowsTask {
    fn poll_msg(@noescape &mut self, @noescape _cx: &mut Context) -> Poll<Msg> {
        Poll.Ready(Msg.Increment)
    }
}

type DataModel is { rows: List<Text>, loading: Bool };

implement DataModel {
    public fn default() -> DataModel {
        DataModel { rows: [], loading: false }
    }

    public fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Msg.Load => {
                self.loading = true;
                task(LoadRowsTask)
            }
            _ => none(),
        }
    }
}

@test
fn increment_bumps_counter() {
    let mut m = CounterModel { count: 0 };
    let cmd = m.update(Msg.Increment);
    assert_eq(m.count, 1);
    assert(cmd.is_noop());
}

@test
fn load_dispatches_async_fetch() {
    let mut m = DataModel.default();
    let cmd = m.update(Msg.Load);
    match cmd {
        Command.Async(_) => {}       // gut — wir haben eine Aufgabe angefordert
        _ => panic("expected Async"),
    }
}
```

Da `update` rein ist, können Sie ganze Benutzerabläufe mit einer Liste von
`Msg`s durchspielen und den endgültigen Modellzustand prüfen – ganz ohne
Mocking.

## 2. `view` per Snapshot-Test prüfen {#2-snapshot-test-view}

Rendern Sie in einen Puffer fester Größe und vergleichen Sie dessen
Zeichenkettenprojektion:

`Frame` besitzt keinen öffentlichen Konstruktor – ein Test kann keinen erstellen –,
daher geht ein Snapshot-Test eine Ebene tiefer zum `Buffer`, in den ein Widget
rendert. `Widget.render(area, buf)` ist die Schnittstelle:

```verum
@test
fn counter_renders_expected_frame() {
    let m = CounterModel { count: 7 };
    let mut buf = Buffer.new(30, 5);
    m.widget().render(Rect.new(0, 0, 30, 5), &mut buf);

    let lines = buf.to_lines();
    assert_eq(lines[0], "╭ Counter: 7 ────────────────╮");
    assert_eq(lines[1], "│ ↑ increment · ↓ decrement  │");
}
```

`Buffer` bietet außerdem `from_rect`, `get`, `set_string`, `set_style`,
`fill`, `merge` und `reset`.

:::caution{title="Kein Snapshot-Hilfsprogramm"}
`snapshot_assert` und `core.test.snapshot` existieren nicht – es gibt kein
Verzeichnis `core/test/`. Vergleichen Sie wie oben direkt mit Literalen oder
schreiben Sie die Datei selbst; nichts in der Bibliothek übernimmt den
Schreib-und-Diff-Ablauf für Sie.
:::

## 3. Integrationstests mit einem virtuellen Terminal {#3-integration-tests-with-a-virtual-terminal}

:::caution{title="Kein virtueller Terminal-Harness"}
`core.term` stellt sieben Untermodule bereit (`raw`, `event`, `style`, `render`,
`layout`, `widget` und `app`). Es liefert kein Modul `core.term.testing`, keinen
virtuellen Terminal-Harness und keinen Async-Executor mit simulierter Uhr aus.
:::

Um mehrstufige Durchläufe von Ereignis → `Msg` → Rendering im Speicher zu testen,
erstellen Sie `Event`-Werte direkt mit `KeyEvent.press` (oder dekodieren Sie rohe
Bytesequenzen über `InputParser` aus `core.term.event`), übergeben Sie sie an
`handle_event` und `update` und rendern Sie das resultierende Modell in einen `Buffer`:

```verum
mount core.term.event.{Event, KeyCode, KeyEvent};
mount core.term.layout.Rect;
mount core.term.render.Buffer;

@test
fn key_event_updates_and_renders_buffer() {
    let mut m = CounterModel { count: 0 };
    let ev = Event.Key(KeyEvent.press(KeyCode.Up));
    if let Maybe.Some(msg) = m.handle_event(ev) {
        let cmd = m.update(msg);
        assert(cmd.is_noop());
    }
    assert_eq(m.count, 1);

    let mut buf = Buffer.new(30, 5);
    m.widget().render(Rect.new(0, 0, 30, 5), &mut buf);
    assert_eq(buf.to_lines()[0], "╭ Counter: 1 ────────────────╮");
}
```

### Deterministische Asynchronität {#deterministic-async}

Da `core.term.app` keinen manuellen Executor oder Executor mit simulierter Uhr
bereitstellt, testen Sie asynchrones und zeitgesteuertes Verhalten, indem Sie
die von `update` zurückgegebenen `Command`-Werte (`Command.Async`, `Command.Tick`,
`Command.Batch`, `Command.Sequence`) prüfen und das zugrunde liegende
`AppFuture<Msg>` oder Hilfsfunktionen direkt testen.

## Was getestet und was übersprungen werden sollte {#what-to-test-what-to-skip}

Testen Sie:

* Jeden Übergang `Msg` → Zustand in `update` (Normalfall + Randfälle).
* `view` für jede wesentliche Modellform (leer, ladend, Fehler, befüllt).
* Command-Routing: Stellen Sie sicher, dass `task(...)` (`Command.Async`) und
  andere Befehls-Builder aus `core.term.app.command` für die richtigen Msgs
  zurückgegeben werden.
* Tasten-Dispatcher: ordnen Sie `Event`- / `KeyEvent`-Eingaben über `handle_event`
  den passenden Msgs zu.

Testen Sie nicht:

* Die Ereignisschleife der Laufzeit selbst (vertrauen Sie dem Framework).
* Exakte Byte-Ausgaben von Escape-Sequenzen (der Diff-Algorithmus kann sich ändern).
* Zeitabhängiges Verhalten mit echten Uhren. Prüfen Sie auf das `Command`, das
  Ihr `update` zurückgibt (`Command.Async`, `Command.Tick`), und überlassen Sie
  das Warten der Laufzeit. Diese Prüfung ist rein und erkennt einen falschen
  Übergang, ohne zu schlafen.

## CI-Snapshots {#ci-snapshots}

Checken Sie Puffer-Snapshots in Git ein. Wenn sich das Rendering beabsichtigt
ändert, erzeugen Sie den gespeicherten Puffer von Hand neu – es gibt heute kein
Flag zur Snapshot-Aktualisierung –, und der Diff im Pull Request macht die
Änderung Zeile für Zeile überprüfbar.
