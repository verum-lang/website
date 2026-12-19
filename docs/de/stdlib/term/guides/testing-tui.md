---
sidebar_position: 5
title: "TUI-Apps testen"
description: "Unit-Tests für `update`, Snapshot-Tests für `view` und Integrationstests mit einem virtuellen Terminal."
locale: "de"
canonicalId: "stdlib/term/guides/testing-tui"
canonicalSha256: "1ca0ea433fcdc824"
slug: "/de/docs/stdlib/term/guides/testing-tui"
---

# TUI-Anwendungen testen {#testing-tui-applications}

Da die Elm-Architektur alle Effekte als `Command`-Werte verdinglicht und
`view` eine reine Funktion ist, lassen sich Verum-TUI-Apps außergewöhnlich gut
testen. Drei Testschichten decken den gesamten Stack ab:

## 1. `update` per Unit-Test prüfen {#1-unit-test-update}

Die beiden folgenden Modelle gehören IHNEN, nicht der Bibliothek – ein
TUI-Modell ist ein beliebiger Record, auf dem Ihr `update` implementiert ist.
`CounterModel` wird auf der Modell-Seite eingeführt; `DataModel` ist das zweite
Modell, das diese Datei verwendet, und wird hier ausgeschrieben, sodass der
Codeblock für sich allein steht:

```verum
type DataModel is { rows: List<Text>, loading: Bool };

implement DataModel {
    public fn default() -> DataModel {
        DataModel { rows: [], loading: false }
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
    assert_eq(lines[0], "╭─ Counter: 7 ──────────────╮");
    assert_eq(lines[2], "│ ↑ increment · ↓ decrement │");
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

:::caution{title="Nicht ausgeliefert"}
Nichts aus diesem Abschnitt existiert. `VirtualTerminal`, `ManualRuntime`,
`type_keys`, `expect_row`, `run_one_frame` und
`block_on_with_fake_clock` sind in `core/` nicht vorhanden. Die Quellcode-Suche
nach dieser vorgeschlagenen Testoberfläche lautet:

```
grep -rlE 'VirtualTerminal|ManualRuntime|type_keys|expect_row|\
run_one_frame|block_on_with_fake_clock' core/ --include='*.vr' | wc -l   # 0
```

Die folgende Darstellung zeigt, wie eine solche Testumgebung aussehen würde;
heute bilden die Schichten 1 und 2 die gesamte Lösung, und sie decken mehr ab,
als es zunächst scheint, da `update` rein ist und `view` in einen `Buffer`
rendert, den Sie selbst besitzen.
:::

Für Tests, die echte Durchläufe von Event → Msg → Render benötigen, steuern Sie
ein Mock-Terminal an:

```verum
// NUR SKIZZE — keiner dieser Namen existiert; siehe den Warnhinweis oben.
let mut vt = VirtualTerminal.new(80, 24);
let mut app = MyModel.new();

vt.type_keys("hello\n");
vt.run_one_frame(&mut app);
vt.expect_row(0).contains("Hello, hello!");

vt.paste("pasted text");
vt.run_one_frame(&mut app);
vt.expect_row(1).contains("pasted text");
```

Ein solches `VirtualTerminal` WÜRDE einen In-Memory-`EscapeWriter`, einen
simulierten `EventStream` und einen `Buffer` besitzen, sodass das Einspeisen von
Ereignissen und Ausführen von Ticks die echte Terminal-Schleife deterministisch
reproduziert. Ein Modul `core.term.testing` existiert heute nicht – das
gesamte `core/term` besteht aus `app`, `event`, `layout`, `raw`, `render`,
`style` und `widget`.

### Deterministische Asynchronität {#deterministic-async}

Für Tests von `Command.Async` ersetzen Sie den Executor der Laufzeit durch
einen manuellen:

```verum
// NUR SKIZZE — `ManualRuntime` und `block_on_with_fake_clock` existieren
// ebenfalls nicht.
let mut rt = ManualRuntime.new();
let (done_rx, result) = rt.block_on_with_fake_clock(
    run_async(my_model),
    |events| {
        events.push(Msg.Tick(Instant.from_nanos(0)));
        events.push(Msg.Tick(Instant.from_nanos(0) + Duration.from_secs(1)));
    },
);
```

Eine solche `ManualRuntime` WÜRDE niemals echte Timer planen, und `sleep(d)`
WÜRDE sofort mit einer um `d` vorgerückten simulierten Uhr zurückkehren. Der
Konjunktiv ist entscheidend: Nichts in `core/` leistet dies heute.

## Was getestet und was übersprungen werden sollte {#what-to-test-what-to-skip}

Testen Sie:

* Jeden Übergang `Msg` → Zustand in `update` (Normalfall + Randfälle).
* `view` für jede wesentliche Modellform (leer, ladend, Fehler, befüllt).
* Command-Routing: Stellen Sie sicher, dass `Command.task` bei den richtigen
  Msgs und mit den richtigen Eingaben zurückgegeben wird.
* Tasten-Dispatcher: ordnen Sie Tastenkombinationen den passenden Msgs zu.

Testen Sie nicht:

* Die Ereignisschleife der Laufzeit selbst (vertrauen Sie dem Framework).
* Exakte Byte-Ausgaben von Escape-Sequenzen (der Diff-Algorithmus kann sich ändern).
* Zeitabhängiges Verhalten mit echten Uhren. Es gibt keine simulierte Uhr, auf
  die man zurückgreifen könnte – `ManualRuntime` ist die oben skizzierte Form,
  kein Typ, den Sie benennen können –, prüfen Sie daher auf das `Command`, das
  Ihr `update` ZURÜCKGIBT (`Command.Async`, `Command.Tick`), und überlassen Sie
  das Warten der Laufzeit. Diese Prüfung ist rein und deckt einen falschen
  Übergang zuverlässig auf; ein Test, der tatsächlich schläft, erkennt nichts
  Zusätzliches.

## CI-Snapshots {#ci-snapshots}

Checken Sie Puffer-Snapshots in Git ein. Wenn sich das Rendering beabsichtigt
ändert, erzeugen Sie den gespeicherten Puffer von Hand neu – es gibt heute kein
Flag zur Snapshot-Aktualisierung –, und der Diff im Pull Request macht die
Änderung Zeile für Zeile überprüfbar.
