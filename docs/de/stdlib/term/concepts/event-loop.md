---
sidebar_position: 3
title: Die Event-Loop
description: "Wie Ereignisse von termios bis zu update fließen und wie asynchrone Commands wieder zurückkehren."
locale: "de"
canonicalId: "stdlib/term/concepts/event-loop"
canonicalSha256: "3f47f7f8137b9321"
slug: "/de/docs/stdlib/term/concepts/event-loop"
status: partial
status_detail: "Konzeptleitfaden zur Ereignisschleife von core.term; core-tests/term/app/command ist stable, core-tests/term/app/accessibility ist complete, und core-tests/term/event/{keys, types} sowie app/prompt bestehen unter dem Interpreter (partial), während die vollständige Ausführung der Live-TTY-Schleife eine gesonderte Validierung erfordert."
---

# Die Event-Loop {#the-event-loop}

Das Verständnis der Laufzeitschleife ist der Schlüssel, um Performance,
Reihenfolge und Nebenläufigkeit in einer TUI-App sicher einzuschätzen. Diese
Seite begleitet einen Tick der Schleife von Anfang bis Ende.

## Schnellstart {#quick-start}

Erzeugen Sie `Event.Key`- und `Event.Resize`-Eingaben und inspizieren Sie deren Klassifikations-Hilfsmethoden:

```verum
mount core.term.event.keys.{KeyCode};
mount core.term.event.types.{Event, KeyEvent, ResizeEvent};

fn main() {
    let esc = KeyEvent.press(KeyCode.Escape);
    let key_ev = Event.Key(esc);
    let resize_ev = Event.Resize(ResizeEvent.new(100, 30));
    assert(esc.is_escape());
    assert(key_ev.is_key());
    assert(resize_ev.is_resize());
    print(f"term event loop ok: {resize_ev.is_resize()}");
}
```

## Der Tick {#the-tick}

```mermaid
sequenceDiagram
    autonumber
    participant U as Benutzer
    participant K as Kernel (tty)
    participant S as EventStream
    participant L as Hauptschleife
    participant Q as AppPlan-Warteschlange
    participant M as Model

    L->>+L: draw(frame) { model.view(frame) }
    L->>Q: aktive Pläne schrittweise ausführen (bis zu 64 Schritte / Plan, noop_context)
    Q-->>L: bereite Msg
    L->>M: update(msg)
    M-->>L: Command
    L->>Q: AppPlan einreihen
    U->>K: Tastendruck
    K->>S: Bytestrom
    L->>S: poll_result(16ms)
    S-->>L: Event
    L->>M: handle_event(Event) -> Maybe<Msg>
    L->>M: update(msg)
    M-->>L: Command
    L->>Q: AppPlan einreihen
    L->>L: nächster Tick
```

Jeder Tick führt **Render → aktive Pläne schrittweise ausführen → Poll** aus.
Ohne Last blockiert `run_loop` in `events.poll_result(frame_budget)` für bis
zu einen Frame (16 ms) und wacht entweder bei einem Ereignis oder beim Timeout
wieder auf — was auch im Leerlauf eine gleichmäßige Kadenz von ~60 FPS ergibt,
sodass `Subscription.Interval`- und `Once`-Timer planmäßig auslösen.

## Frame-Budget {#frame-budget}

Das Frame-Budget ist innerhalb von `run` und `run_async` fest auf 16 ms
(~60 FPS) eingestellt. Anwendungen, die ein abweichendes Poll-Timeout
benötigen, steuern `Terminal` und `EventStream.poll_result` direkt.

## Nachrichtenpriorität {#message-priority}

Innerhalb eines einzelnen Ticks laufen aktive Command- und Subscription-Pläne
**vor** dem Event-Poll. Nachrichten aus `Command.Async`, Timern oder Streams
aktualisieren daher den Zustand des Modells, bevor der nächste Tastendruck
verarbeitet wird. Jeder Plan ist auf 64 Schritte pro Tick begrenzt, sodass ein
aktiver Produzent die Terminaleingabe nicht aushungern kann.

## Asynchrone Commands — Roundtrip {#async-commands-round-trip}

```mermaid
flowchart LR
    update -->|"Command.Async(fut)"| P["AppPlan-Warteschlange"]
    P -->|poll_msg| F["AppFuture&lt;Msg&gt;"]
    F -->|"Poll.Ready(msg)"| M["Model.update"]
    M -->|Command| P
```

* `Command.Async` kapselt ein `Heap<dyn AppFuture<Msg>>` (erzeugt über
  `task(fut)` aus `core.term.app.command`), das in jedem Tick kooperativ
  innerhalb von `run_loop` mit `noop_context()` abgefragt (gepollt) wird.
* Sobald `poll_msg` den Wert `Poll.Ready(msg)` liefert, fließt die Nachricht
  direkt in `model.update(msg)`, und jeder daraus entstehende Command wird in
  die Warteschlange aktiver Pläne eingereiht.
* Bei `Command.Quit` oder `Ctrl+C` verlässt `run_loop` die Tick-Schleife,
  ruft `model.on_quit()` auf und stellt das Terminal mit `terminal.restore()`
  wieder her.

## Subscriptions — Roundtrip {#subscriptions-round-trip}

`model.subscriptions()` wird beim Start als aktiver `AppPlan` registriert:

| Variante | Laufzeitverhalten |
|---|---|
| `Interval(d, f)` | Prüft in jedem Tick das monotone `Instant.now()` und sendet `f()`, sobald `d` abgelaufen ist |
| `Every(d, f)` | Wie `Interval`, übergibt zusätzlich den Tick-Zeitstempel an `f(now)` |
| `Once(d, f)` | Sendet `f()` einmalig nach Ablauf von `d` und endet |
| `StreamSub(s)` | Pollt `Heap<dyn AppStream<Msg>>` über `poll_msg_next` und liefert Elemente bis `Maybe.None` |
| `Batch([s…])` | Entfaltet untergeordnete Subscriptions als parallele Arbeitsknoten im Plan |

Wenn `Command.Quit` oder `Ctrl+C` die Schleife beendet, wird das Polling aktiver
Pläne gestoppt, `model.on_quit()` und `terminal.restore()` werden ausgeführt
und verbleibende Pläne werden verworfen, sobald die Schleife zurückkehrt.

## Reihenfolgegarantien {#ordering-guarantees}

* Commands aus einem einzelnen `update`-Aufruf werden in der innerhalb von
  `Batch`/`Sequence` notierten Reihenfolge eingereiht.
* `Sequence(a, b)` garantiert, dass `a` abgeschlossen wird, bevor `b` startet.
* `Batch(a, b)` fächert untergeordnete Commands ohne strikte Abschlussreihenfolge
  auf.
* Innerhalb eines Ticks werden bereite Knoten im FIFO-Verfahren bis zum Limit
  von 64 Schritten pro Plan abgearbeitet.

## Globale Tastenkürzel {#global-hotkeys}

Unabhängig von `handle_event` fängt die Laufzeitumgebung Folgendes ab:

* `Ctrl+C` → kontrolliertes Beenden (verlässt die Schleife, ruft
  `model.on_quit()` auf und stellt das Terminal wieder her).
* Anhalten / Fortsetzen per `Ctrl+Z` in Zusammenarbeit mit `SIGTSTP`/`SIGCONT`
  ist nicht implementiert.

Die `Ctrl+C`-Prüfung erfolgt *vor* `handle_event` und ist bedingungslos, sodass
`handle_event` sie nicht unterdrücken kann.

## Backpressure {#backpressure}

Da jeder aktive Plan bis zu 64 Schritte pro Tick ausführt, können schnelle
Streams ihr Pro-Tick-Budget ausschöpfen. Drosseln Sie hochfrequente Produzenten
mit `throttle`/`debounce` aus `core.async.stream.StreamExt`:

```verum
let throttled = raw_stream.throttle(1, Duration.from_millis(50));
```

`sub_from_stream` erwartet ein besessenes (owned) `Heap<dyn AppStream<Msg>>`.
Übergeben Sie einen Stream, der bereits diesen Trait-Objekt-Typ besitzt. Wenn
Sie beispielsweise `Heap.new` auf den gedrosselten Stream von `stream_once(7)`
anwenden, entsteht ein Heap mit dessen konkretem Typ; diesen Wert direkt an
`sub_from_stream` zu übergeben, löst `E400` aus.
