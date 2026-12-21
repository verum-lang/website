---
title: signal
description: "Prozesssignale unter Linux und macOS abonnieren"
status: partial
locale: "de"
canonicalId: "stdlib/signal"
canonicalSha256: "815ca6cc3481298b"
slug: "/de/docs/stdlib/signal"
---

# `core.signal` {#core-signal}

Unter Linux und macOS verwenden Sie `core.signal`, um auf ein Prozesssignal zu warten oder ein Abonnement über mehrere Zustellungen hinweg offen zu halten. Die Signalnamen stammen aus `core.sys.signal.Signal`.

## Auf ein einzelnes Signal warten {#wait-for-one-signal}

| Funktion | Erfolgreiches Ergebnis |
| --- | --- |
| `ctrl_c()` | `()` nach `Signal.Int` |
| `terminate()` | `()` nach `Signal.Term` |
| `hup()` | `()` nach `Signal.Hup` |
| `shutdown_signals()` | Das erste beobachtete `Signal.Int`, `Signal.Term` oder `Signal.Hup` |
| `wait_for(signals)` | Ein Signal aus dem übergebenen Slice |

Jede Funktion ist asynchron und liefert ein `Result` mit dem Fehlertyp `SignalStreamError` (`Result<(), SignalStreamError>` für `ctrl_c`, `terminate` und `hup`; `Result<Signal, SignalStreamError>` für `shutdown_signals` und `wait_for`). `wait_for` liefert bei einem leeren Slice `SignalStreamError.EmptySubscription`.

## Ein Abonnement offen halten {#keep-a-subscription-open}

`signal_stream(signals)` registriert die angeforderten Signale und gibt `Result<SignalStream, SignalStreamError>` zurück. Eine Terminalanwendung kann einmalig Fenstergrößenänderungen abonnieren und den Stream neben ihren übrigen Eingaben offen halten.

```verum
mount core.signal.{signal_stream, SignalStream, SignalStreamError};
mount core.sys.signal.Signal;

fn window_changes() -> Result<SignalStream, SignalStreamError> {
    let signals = [Signal.Winch];
    signal_stream(&signals)
}
```

- `stream.try_next()` liefert `Result.Ok(Maybe.Some(signal))` bei einer ausstehenden Benachrichtigung oder `Result.Ok(Maybe.None)`, wenn keine vorliegt. Es erwirbt die Registry-Sperre und kehrt zurück, ohne auf eine Zustellung zu warten.
- `stream.next().await` liefert `Maybe.Some(Result.Ok(signal))` bei Zustellung und `Maybe.Some(Result.Err(error))` bei einem Polling-Fehler. Ein leerer Stream liefert sofort `Maybe.None`. Ein aktiver Stream fragt nach einem asynchronen Sleep von 20 ms erneut ab, wenn nichts aussteht.
- `SignalStream` implementiert `AsyncIterator` mit dem Elementtyp `Result<Signal, SignalStreamError>`.

Jedes Abonnement beginnt beim aktuellen Zustellungszustand. Zwei überlappende Abonnements können beide eine spätere Zustellung beobachten, und das Abfragen des einen lässt die Benachrichtigung des anderen verfügbar. Das Wiederholen eines Signals in der Eingabe erzeugt ein einziges Abonnement für dieses Signal. Mehrere Zustellungen können zu einer einzigen Benachrichtigung zusammengefasst werden.

## Registrierung und Fehler {#registration-and-errors}

Der Prozess behält jede Kernel-Überwachung (Watch) für seine gesamte Lebensdauer bei, auch nachdem einzelne Streams gedroppt wurden. Stimmen Sie direkte Änderungen an der Disposition desselben Signals mit diesem Eigentümer ab. Schlägt die Registrierung einer Signalmenge teilweise fehl, bleiben bereits erfolgreiche Registrierungen im Besitz des Prozesses.

`SignalStreamError.Uncatchable(signal)` kennzeichnet `Signal.Kill` oder `Signal.Stop`. `SignalStreamError.OperatingSystem(signal, error)` bewahrt einen Plattformfehler beim Registrieren oder Abfragen der Überwachung. `SignalStreamError.Poisoned` meldet eine vergiftete Registry-Sperre. `SignalStreamError.SequenceExhausted(signal)` meldet die Erschöpfung der Benachrichtigungssequenz für dieses Signal.

## Automatische Callbacks {#automatic-callbacks}

Unter macOS und Linux registriert `core.sys.signal.on_signal(signal, handler)` eine
synchrone `fn()` ohne Captures. Ein Runtime-Worker empfängt Benachrichtigungen des
Betriebssystems und ruft den aktuellen Callback auf. Der Prozess kann mehrere
Instanzen eines Signals empfangen, bevor der Worker läuft. Der Callback läuft
einmal für diesen Batch. Eine nachfolgende Registrierung ersetzt den Callback für
künftige Zustellungen.

`raise_signal` kann zurückkehren, bevor der Worker den Callback aufruft. Ein
Aufrufer, der den Abschluss beobachten muss, kann auf einen atomaren Zähler oder
ein `core.sys.signal.SignalFlag` (`set()`, `clear()`, `take()`, `is_set()`)
warten, das vom Handler aktualisiert wird.

`core.shell.signal.SignalGuard.install(signal, handler)` verknüpft den Callback
mit einem Guard. Das Freigeben des aktuellen Guards stellt die vorherige
Betriebssystem-Disposition wieder her. Das Freigeben eines älteren Guards lässt
dessen Ersatz aktiv. Ein Callback, der Daten erfasst (captures), liefert bei
`on_signal` `SignalError.RequiresOwnedRegistration(signal)` zurück. Verwenden
Sie eine bereichsgebundene Registrierung (Scoped Registration), um zu steuern,
wo und wann ein solcher Callback ausgeführt wird.

## Bereichsgebundene Callback-Zustellung {#scoped-callback-delivery}

Unter macOS und Linux erwirbt `core.sys.signal.SignalRegistration.install(signal, handler)`
eine Überwachung und speichert eine synchrone `fn()` in einer `affine`-Registrierung.
Der Handler kann Daten erfassen, die für die Dauer der Registrierung gültig
bleiben. Rufen Sie `dispatch_pending()` auf dem Thread auf, der den Handler
ausführen soll. Es gibt `Result.Ok(true)` nach einem Callback für einen
nichtleeren Signal-Batch zurück, oder `Result.Ok(false)`, wenn die Überwachung
ruhig ist.

`registration.replace(handler)` gibt die Registrierung mit ihrem neuen Callback
zurück. Der neue Callback empfängt jede ausstehende Benachrichtigung. `close()`
(oder das Droppen der Registrierung) stellt die vorherige Disposition wieder
her. Eine bereichsgebundene Registrierung
verhindert, dass andere Überwachungen sowie die rohen Operationen `ignore_signal`
und `reset_signal` ihre Disposition ändern. Ohne aktive Überwachung installiert
`ignore_signal` die Ignorier-Aktion des Betriebssystems und `reset_signal` stellt
die Standardaktion wieder her. Beide weisen `Signal.Kill` und `Signal.Stop` zurück.

Eine freistehende native Linux-AArch64-Anwendung, die einen erfassenden Handler
installiert, stoppt derzeit zur Link-Zeit. Ihre Allokations- und Ausnahmepfade
referenzieren Speicher- und E/A-Funktionen sowie die POSIX-API für Thread-Local
Storage.
