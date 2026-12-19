---
sidebar_position: 3
title: Die Event-Loop
description: "Wie Ereignisse von termios bis zu `update` fließen und wie asynchrone Commands wieder zurückkehren."
locale: "de"
canonicalId: "stdlib/term/concepts/event-loop"
canonicalSha256: "dc0932bb5ec5c7fd"
slug: "/de/docs/stdlib/term/concepts/event-loop"
---

# Die Event-Loop {#the-event-loop}

Das Verständnis der Laufzeitschleife ist der Schlüssel, um Performance,
Reihenfolge und Nebenläufigkeit in einer TUI-App sicher einzuschätzen. Diese
Seite begleitet einen Tick der Schleife von Anfang bis Ende.

## Der Tick {#the-tick}

```mermaid
sequenceDiagram
    autonumber
    participant U as Benutzer
    participant K as Kernel (tty)
    participant S as EventStream
    participant L as Hauptschleife
    participant M as Model
    participant D as Dispatcher
    participant C as channel&lt;Msg&gt;

    L->>+L: draw(frame) { model.view(frame) }
    L->>C: try_recv (bis zu 64 Msgs leeren)
    C-->>L: msgs
    L->>M: update(msg) pro geleerter Msg
    M-->>L: Command
    L->>D: dispatch(Cmd)
    D->>C: send(msg) aus gestartetem Async-Task
    U->>K: Tastendruck
    K->>S: Bytestrom
    L->>S: poll(16ms)
    S-->>L: Event
    L->>M: handle_event(Event) -> Maybe<Msg>
    L->>M: update(msg)
    M-->>L: Command
    L->>D: dispatch(Cmd)
    L->>L: nächster Tick
```

Jeder Tick führt **Render → Drain → Poll** aus. Ohne Last blockiert die
Schleife in `poll` für bis zu einen Frame (standardmäßig 16 ms) und wacht
entweder bei einem Ereignis oder beim Timeout wieder auf — was auch im Leerlauf
eine gleichmäßige Kadenz von ~60 FPS ergibt, sodass `Subscription.interval`
pünktlich auslöst.

## Frame-Budget {#frame-budget}

Das Standardbudget beträgt 16 ms (~60 FPS). Um eine andere Rate zu wählen,
können Sie (derzeit) dies nur anpassen, indem Sie die App umschließen und das
Poll-Timeout ersetzen; das nächste Release wird dies über `AppOptions`
bereitstellen, die an `run` übergeben werden.

## Nachrichtenpriorität {#message-priority}

Innerhalb eines einzelnen Ticks läuft der Drain **vor** dem Event-Poll. Das
bedeutet, dass Nachrichten aus `Command.Async` oder Subscriptions zuerst
eintreffen und den Zustand des Modells ändern können, bevor der nächste
Tastendruck des Benutzers verarbeitet wird. Der Drain ist begrenzt
(Standard 64), sodass selbst ein fehlverhaltender Stream die Eingabe nicht
aushungern kann.

## Asynchrone Commands — Roundtrip {#async-commands-round-trip}

```mermaid
flowchart LR
    update -->|Command.Async(fut)| D[dispatch]
    D -->|spawn_detached| Task
    Task -->|fut.await| Msg2["Msg-Wert"]
    Msg2 -->|try_send| C["channel&lt;Msg&gt;"]
    C --> Loop["Schleife"]
    Loop -->|update| NewCmd
```

* **`spawn_detached`** aus `core.async.task` legt das Future auf dem Executor
  ab; der Task unterliegt demselben `CancellationToken` wie die App-Schleife.
* **`try_send`** ist im Hot Path lock-free (ein einzelnes Push in eine
  MPSC-Warteschlange + Aufwecken).
* Wenn die App beendet wird, wechselt das Token auf abgebrochen (cancelled) und
  der Task kehrt vorzeitig zurück — es wird keine Nachricht an einen bereits
  abgebauten Kanal zugestellt.

## Subscriptions — Roundtrip {#subscriptions-round-trip}

Jede `Subscription`-Variante wird beim Start in einen abgekoppelten (detached)
Task ausgelagert:

| Variante | Task-Rumpf |
|---|---|
| `Interval(d, f)` | `loop { sleep(d).await; tx.try_send(f()) }` |
| `Every(d, f)` | `loop { sleep(d).await; tx.try_send(f(Instant.now())) }` |
| `Once(d, f)` | `sleep(d).await; tx.try_send(f())` |
| `StreamSub(s)` | `for await x in s { tx.try_send(x) }` |
| `Batch([s…])` | startet einen abgekoppelten Task pro verschachtelter Subscription |

Alle Tasks prüfen `cancel.is_cancelled()` rund um jedes `try_send`, sodass ein
`Quit` oder `Ctrl+C` sie sauber beendet.

## Reihenfolgegarantien {#ordering-guarantees}

* Commands, die aus einem einzelnen `update`-Aufruf stammen, werden in der
  Reihenfolge ausgeführt (dispatched), in der Sie sie innerhalb von
  `Batch`/`Sequence` notiert haben.
* `Sequence(a, b)` garantiert, dass `a` abgeschlossen wird, bevor `b` startet.
* `Batch(a, b)` gibt keine Reihenfolgegarantie; die Verschränkung ist beliebig.
* Innerhalb eines Ticks werden Nachrichten FIFO aus dem Kanal geleert.

## Globale Tastenkürzel {#global-hotkeys}

Unabhängig von `handle_event` fängt die Laufzeitumgebung Folgendes ab:

* `Ctrl+C` → kontrolliertes Beenden (wie das Senden von SIGINT).
* (Geplant) `Ctrl+Z` → Anhalten / Fortsetzen in Zusammenarbeit mit
  SIGTSTP/SIGCONT.

Sie können dies nicht deaktivieren, indem Sie `handle_event` überschreiben, um
`Ctrl+C` zuerst zu matchen und zu verschlucken — die Prüfungen der
Laufzeitumgebung finden *vor* `handle_event` statt, sodass es *nicht* möglich
ist, das Beenden durch Ctrl+C allein über `handle_event` zu verhindern. Eine
zukünftige Option `AppOptions { intercept_ctrl_c: false }` wird dies
konfigurierbar machen.

## Backpressure {#backpressure}

Der Standardkanal ist unbegrenzt — schnelle asynchrone Produzenten können den
Drain der Schleife überholen. Falls dies ein Problem darstellt, verpacken Sie
Ihre Produzenten mit den Methoden `throttle`/`debounce` aus
`core.async.stream.StreamExt`:

```verum
let throttled = raw_stream.throttle(1, Duration.from_millis(50));
```

`sub_from_stream` erwartet einen besessenen (owned)
`Heap<dyn Stream<Item = Msg>>`. Übergeben Sie einen Stream, der diesen Typ
bereits besitzt. Wenn Sie beispielsweise `Heap.new` auf den gedrosselten Stream
von `stream_once(7)` anwenden, entsteht ein Heap mit dessen konkretem Typ.
Diesen Wert direkt an `sub_from_stream` zu übergeben, löst `E400` aus.
