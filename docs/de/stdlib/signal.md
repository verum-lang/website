---
sidebar_position: 3
title: signal
description: "Asynchrone koaleszierende Signal-Streams, Prozessdispositionen und bereichsgebundene Signal-Guards unter Linux und macOS."
status: partial
status_detail: "core-tests/signal verfügt über partielle Interpreter-Abdeckung für Signal-Varianten und POSIX-Signalnummern; asynchrone Signal-Streams und Prozess-Guards werden in der Sprachkonformitätssuite geprüft."
locale: "de"
canonicalId: "stdlib/signal"
canonicalSha256: "1d14fa15cc7f4df2"
slug: "/de/docs/stdlib/signal"
---

# `core.signal` — Behandlung von Betriebssystemsignalen {#core-signal-os-signal-handling}

Die Behandlung von Prozesssignalen ist in Verum in drei Schichten über Ring 3
(`core.sys.signal` und `core.signal`) sowie Ring 5 (`core.shell.signal`)
gegliedert. Unter Linux und macOS
(`@cfg(any(target_os = "linux", target_os = "macos"))`) stellt `core.signal`
asynchrone, koaleszierende Signalabonnements bereit, die auf prozessweiten
Kernel-Watches basieren, während `core.sys.signal` Signalbezeichner, synchrone
Callbacks und rohe Dispositionen bereitstellt.

| Schicht | Modul | Ring | Plattform | Primärer Anwendungsfall |
|---|---|---|---|---|
| **Dispositionen & Callbacks** | `core.sys.signal` | Ring 3 | Linux, macOS (`Signal`-Nummern auch unter Windows abgebildet) | `Signal`-ADT, `SignalFlag`, rohe Dispositionen (`ignore_signal`, `reset_signal`, `raise_signal`), automatische nicht-erfassende Callbacks (`on_signal`) und bereichsgebundene erfassende Registrierungen (`SignalRegistration`). |
| **Asynchrone koaleszierende Streams** | `core.signal` | Ring 3 | `@cfg(any(target_os = "linux", target_os = "macos"))` | Einmalige asynchrone Warter (`ctrl_c`, `terminate`, `hup`, `shutdown_signals`, `wait_for`) und Multi-Signal-`SignalStream` (`AsyncIterator`). |
| **Shell-RAII-Guards** | `core.shell.signal` | Ring 5 | Linux, macOS | CLI- und Skript-Wrapper: `SignalGuard` (`@must_consume` `affine`), `trap`, `with_trap`, `cleanup_on_exit`. |

```mermaid
flowchart LR
    K["Kernel watch<br/>Linux rt_sigaction / macOS kqueue EVFILT_SIGNAL"]
    SYS["core.sys.signal<br/>Signal · SignalFlag · SignalRegistration · on_signal"]
    SIG["core.signal<br/>signal_stream · SignalStream · shutdown_signals"]
    SH["core.shell.signal<br/>SignalGuard · trap · with_trap"]
    K --> SYS
    K --> SIG
    SYS --> SIG
    SYS --> SH
```

## Eine Signalbehandlungs-API wählen {#choosing-a-signal-api}

| Bedarf | API | Plattform / Lebenszyklus |
| --- | --- | --- |
| Geordnetes Herunterfahren oder Neuladen in asynchronen Servern koordinieren (`select`, `CancellationToken`) | `core.signal` (`shutdown_signals`, `ctrl_c`, `signal_stream`, `SignalStream`) | Linux & macOS; koaleszierende, kernel-überwachte asynchrone Streams |
| Erfassender Handler mit deterministischer Auslieferung auf einem gewählten Thread | `core.sys.signal.SignalRegistration` + `dispatch_pending()` | Linux & macOS; bereichsgebundene Registrierung mit explizitem Polling |
| Prozessweites nicht-erfassendes Flag oder leichtgewichtiger Callback | `core.sys.signal.on_signal` + `SignalFlag` | Minimaler Overhead; atomares Flag aus dem Signalkontext gesetzt |
| Standard-Kernel-Signaldisposition ignorieren oder wiederherstellen (`SIGPIPE`, `SIGINT`) | `ignore_signal`, `reset_signal`, `raise_signal` (`core.sys.signal`) | Direkte Kontrolle der Prozessdisposition |
| Bereichsgebundene CLI- / Skript-Traps mit automatischer Wiederherstellung beim Verlassen | `core.shell.signal` (`SignalGuard`, `trap`, `with_trap`, `cleanup_on_exit`) | Linux & macOS; `@must_consume` `affine` RAII-Guard |

---

## Schnellstart {#quick-start}

### Reine Signal-Metadaten und `SignalFlag`-Zustand (ohne Betriebssystemsignale ausführbar) {#pure-signal-helpers}

```verum
mount core.sys.signal.{Signal, SignalFlag};

fn main() {
    let sig = Signal.Term;
    assert_eq(sig.name(), "SIGTERM");
    assert(sig.is_catchable());
    assert(!Signal.Kill.is_catchable());

    let flag = SignalFlag.new();
    assert(!flag.is_set());
    flag.set();
    assert(flag.take());
    assert(!flag.is_set());
    print(f"signal ok: {sig.name()} ({sig.to_raw()})\n");
}
```

### Geordnetes Herunterfahren des Servers mit `select` und `CancellationToken` {#graceful-server-shutdown-with-select-and-cancellationtoken}

Kombinieren Sie `shutdown_signals()` mit `CancellationTokenSource` aus
`core.async.cancellation`, sodass `SIGINT`, `SIGTERM` oder `SIGHUP` ein
koordiniertes Leeren über aktive Worker hinweg einleitet:

```verum
mount core.signal.{shutdown_signals, SignalStreamError};
mount core.sys.signal.{Signal, ignore_signal};
mount core.async.cancellation.{CancellationToken, CancellationTokenSource};

async fn serve(token: CancellationToken) -> Result<(), Text> {
    while !token.is_cancelled() {
        // Verbindungen annehmen oder Arbeitseinheiten verarbeiten, bis abgebrochen wird.
        break;
    }
    Result.Ok(())
}

async fn run_service() -> Result<(), SignalStreamError> {
    // SIGPIPE ignorieren, damit getrennte Sockets Fehler liefern, statt den Prozess zu beenden.
    let _ = ignore_signal(Signal.Pipe);

    let shutdown = CancellationTokenSource.new();
    let worker_token = shutdown.token();

    select {
        result = serve(worker_token).await => {
            match result {
                Result.Ok(()) => print("Server exited normally"),
                Result.Err(msg) => print(f"Server error: {msg}"),
            }
        },
        sig = shutdown_signals().await => {
            let received: Signal = sig?;
            print(f"Received {received.name()}, starting graceful shutdown");
            shutdown.cancel();
        },
    }

    Result.Ok(())
}
```

### Live-Neuladen der Konfiguration bei `SIGHUP` {#live-configuration-reload-on-sighup}

Halten Sie einen persistenten `SignalStream` über wiederholte Zustellungen
hinweg offen, um die Konfiguration ohne Neustart des Prozesses neu zu laden:

```verum
mount core.signal.{signal_stream, SignalStream, SignalStreamError};
mount core.sys.signal.Signal;

async fn watch_reloads() -> Result<(), SignalStreamError> {
    let mut stream: SignalStream = signal_stream(&[Signal.Hup, Signal.Term])?;

    while let Maybe.Some(item) = stream.next().await {
        match item? {
            Signal.Hup => {
                print("Reloading configuration after SIGHUP");
                reload_config();
            },
            Signal.Term => {
                print("Stopping reload watcher after SIGTERM");
                break;
            },
            _ => {},
        }
    }

    Result.Ok(())
}
```

---

## `Signal`-Bezeichner (`core.sys.signal`) {#signal-identifiers-core-sys-signal}

`Signal` repräsentiert Standard-POSIX-Signale (mit Zuordnungen zu
Konsolen-Kontrollereignissen für `to_raw` und `from_raw` unter Windows). Es
implementiert `Debug`, `Display`, `PartialEq`, `Eq`, `Clone` und `Copy`.

### Varianten und Plattformnummern {#variants-and-platform-numbers}

| Variante | POSIX-Name | Linux | macOS | Windows `to_raw()` | Abfangbar | Bedeutung |
|---|---|---:|---:|---:|---|---|
| `Signal.Hup` | `SIGHUP` | `1` | `1` | `-1` | Ja | Terminal-Auflegen oder Konfigurations-Reload |
| `Signal.Int` | `SIGINT` | `2` | `2` | `0` (`CTRL_C_EVENT`) | Ja | Interaktive Unterbrechung (`Ctrl+C`) |
| `Signal.Quit` | `SIGQUIT` | `3` | `3` | `-1` | Ja | Beenden über Tastatur (`Ctrl+\`) |
| `Signal.Ill` | `SIGILL` | `4` | `4` | `-1` | Ja | Ungültige Instruktion |
| `Signal.Abort` | `SIGABRT` | `6` | `6` | `6` | Ja | Prozessabbruch |
| `Signal.Fpe` | `SIGFPE` | `8` | `8` | `-1` | Ja | Gleitkomma-Ausnahme |
| `Signal.Kill` | `SIGKILL` | `9` | `9` | `-1` | **Nein** | Bedingungslose Prozessbeendigung |
| `Signal.Segv` | `SIGSEGV` | `11` | `11` | `-1` | Ja | Ungültige Speicherreferenz |
| `Signal.Pipe` | `SIGPIPE` | `13` | `13` | `-1` | Ja | Schreiben in eine Pipe oder einen Socket ohne Leser |
| `Signal.Alarm` | `SIGALRM` | `14` | `14` | `-1` | Ja | Alarm-Timer abgelaufen |
| `Signal.Term` | `SIGTERM` | `15` | `15` | `2` (`CTRL_CLOSE_EVENT`) | Ja | Aufforderung zum geordneten Beenden |
| `Signal.Usr1` | `SIGUSR1` | `10` | `30` | `-1` | Ja | Benutzerdefiniertes Signal 1 |
| `Signal.Usr2` | `SIGUSR2` | `12` | `31` | `-1` | Ja | Benutzerdefiniertes Signal 2 |
| `Signal.Child` | `SIGCHLD` | `17` | `20` | `-1` | Ja | Kindprozess gestoppt oder beendet |
| `Signal.Cont` | `SIGCONT` | `18` | `19` | `-1` | Ja | Gestoppten Prozess fortsetzen |
| `Signal.Stop` | `SIGSTOP` | `19` | `17` | `-1` | **Nein** | Bedingungsloses Anhalten des Prozesses |
| `Signal.Tstp` | `SIGTSTP` | `20` | `18` | `-1` | Ja | Terminal-Stopp (`Ctrl+Z`) |
| `Signal.Winch` | `SIGWINCH` | `28` | `28` | `-1` | Ja | Größe des Terminalfensters geändert |

### `Signal`-Methoden {#signal-methods}

| Methode | Signatur | Verhalten |
|---|---|---|
| `to_raw` | `pure fn to_raw(&self) -> Int` | Gibt die rohe Signalnummer der Zielplattform zurück (`-1` für nicht unterstützte Signale unter Windows). |
| `from_raw` | `pure fn from_raw(signum: Int) -> Maybe<Signal>` | Wandelt eine Signalnummer der Zielplattform in ein `Signal` um oder gibt `Maybe.None` zurück, falls unbekannt (`0`, `2` und `6` werden unter Windows auf `Int`, `Term` bzw. `Abort` abgebildet). |
| `name` | `pure fn name(&self) -> Text` | Gibt den kanonischen POSIX-Namen zurück (`"SIGHUP"`, `"SIGINT"`, …, `"SIGWINCH"`). Wird auch von `Display` und `Debug` verwendet. |
| `is_catchable` | `pure fn is_catchable(&self) -> Bool` | Gibt `false` für `Signal.Kill` und `Signal.Stop` sowie `true` für alle anderen Varianten zurück. |

---

## Asynchrones Warten und Streaming (`core.signal`) {#asynchronous-waiting-and-streaming-core-signal}

Alle Elemente in `core.signal` werden nur kompiliert, wenn
`@cfg(any(target_os = "linux", target_os = "macos"))` erfüllt ist.

### Einmalige asynchrone Funktionen {#one-shot-async-functions}

| Funktion | Signatur | Schließt ab bei |
|---|---|---|
| `ctrl_c` | `async fn ctrl_c() -> Result<(), SignalStreamError>` | Erster Zustellung von `Signal.Int` nach Abonnement |
| `terminate` | `async fn terminate() -> Result<(), SignalStreamError>` | Erster Zustellung von `Signal.Term` nach Abonnement |
| `hup` | `async fn hup() -> Result<(), SignalStreamError>` | Erster Zustellung von `Signal.Hup` nach Abonnement |
| `shutdown_signals` | `async fn shutdown_signals() -> Result<Signal, SignalStreamError>` | Erster Zustellung von `Signal.Int`, `Signal.Term` oder `Signal.Hup` |
| `wait_for` | `async fn wait_for(signals: &[Signal]) -> Result<Signal, SignalStreamError>` | Erster Zustellung eines Signals aus `signals`; gibt für ein leeres Slice `SignalStreamError.EmptySubscription` zurück |

### Persistente Abonnements (`SignalStream`) {#persistent-subscriptions-signalstream}

`signal_stream(signals: &[Signal]) -> Result<SignalStream, SignalStreamError>`
validiert jedes angeforderte Signal vor der Installation eines Kernel-Watch,
dedupliziert doppelte Einträge, aktualisiert jeden Watch zur Erfassung der
Startepoche des Abonnenten und gibt einen `SignalStream` zurück.

| Methode / Impl | Signatur | Verhalten |
|---|---|---|
| `signal_stream` | `fn signal_stream(signals: &[Signal]) -> Result<SignalStream, SignalStreamError>` | Erstellt einen unabhängigen Abonnement-Cursor über prozessweite Kernel-Watches. |
| `SignalStream.try_next` | `fn try_next(&mut self) -> Result<Maybe<Signal>, SignalStreamError>` | Nicht-blockierendes Polling. Erwirbt den Prozess-Registry-Mutex, leert Kernel-Watches in Round-Robin-Cursor-Reihenfolge und gibt `Maybe.Some(signal)` oder `Maybe.None` zurück. |
| `SignalStream.next` | `async fn next(&mut self) -> Maybe<Result<Signal, SignalStreamError>>` | Asynchrones Polling. Gibt bei einem leeren Stream sofort `Maybe.None` zurück; pollt andernfalls `try_next()` und schläft bei Ruhe asynchron 20 ms. |
| `AsyncIterator` | `type Item = Result<Signal, SignalStreamError>` | Implementiert `core.async.async_iterator.AsyncIterator` und delegiert an `SignalStream.next()`. |

### `SignalStreamError` {#signalstreamerror}

`SignalStreamError` implementiert `Display` und `Debug`. Poll- und
Registrierungsfehler erzeugen niemals synthetisch eine Signalzustellung.

| Variante | Ursache |
|---|---|
| `Uncatchable(Signal)` | Abonnement forderte `Signal.Kill` oder `Signal.Stop` an. Wird vorab geprüft, bevor ein Watch installiert wird. |
| `OperatingSystem(Signal, OSError)` | Installation oder Entleeren des plattformspezifischen `SignalWatch` ist mit einem OS-Fehler fehlgeschlagen. |
| `Poisoned` | Der prozessglobale Signal-Registry-Mutex wurde durch ein Panic während einer Sperre vergiftet. |
| `SequenceExhausted(Signal)` | Der 64-Bit-Zustellungsepochenzähler für `Signal` ist übergelaufen; ausstehende Benachrichtigungen werden noch ausgeliefert, bevor dieser Fehler erscheint. |
| `EmptySubscription` | `wait_for(&[])` wurde mit einem leeren Signal-Slice aufgerufen. |

### Zustellungs- und Eigentumssemantik {#delivery-and-ownership-semantics}

- **Koaleszierende Benachrichtigungen:** Mehrere OS-Zustellungen zwischen
  Abfragen (Polls) erhöhen die Epoche einmal pro nicht-leerer Kernel-Entleerung.
  `SignalStream` ist ein Benachrichtigungs-Stream, kein verlustfreier Zähler
  einzelner `kill(2)`-Aufrufe.
- **Unabhängige Cursor:** Zwei überlappende `SignalStream`-Werte, die dasselbe
  Signal abonnieren, verfolgen jeweils ihre eigene beobachtete Epoche. Das
  Pollen des einen rückt die gemeinsame Epoche vor, ohne die ausstehende
  Benachrichtigung des anderen zu verbrauchen.
- **Kein Replay früherer Zustellungen:** Das Erstellen eines Streams setzt
  seine Ausgangslinie auf die aktuelle Epoche, sodass Signale, die vor
  `signal_stream(...)` zugestellt wurden, nicht erneut abgespielt werden.
- **Round-Robin-Fairness:** Jeder `try_next()`-Aufruf rotiert seinen
  Start-Cursor, sodass ein häufiges Signal andere Signale im selben Abonnement
  nicht aushungern kann.
- **Watches über die Prozesslebensdauer:** Über `core.signal` installierte
  Watches leben in einer prozessglobalen Registry und bleiben installiert, auch
  nachdem einzelne `SignalStream`-Werte verworfen wurden. Schlägt eine
  Anfrage für mehrere Signale während der Kernel-Installation teilweise fehl,
  bleiben bereits installierte Watches im Besitz der Registry. Stimmen Sie
  direkte Aufrufe von `ignore_signal`, `reset_signal` oder
  `SignalRegistration.install` mit diesem Eigentümer ab.

---

## Dispositionen und synchrone Callbacks (`core.sys.signal`) {#dispositions-and-synchronous-callbacks-core-sys-signal}

Verwenden Sie `core.sys.signal` direkt, wenn Sie rohe Dispositionskontrolle,
ein signalsicheres atomares Flag, automatische Prozess-Callbacks oder einen
bereichsgebundenen Callback benötigen, der lokalen Zustand erfasst.

### Freie Funktionen {#free-functions}

| Funktion | Signatur | Plattform & Verhalten |
|---|---|---|
| `on_signal` | `fn on_signal(sig: Signal, handler: fn()) -> Result<(), SignalError>` | Installiert einen umgebungsfreien Prozess-Callback unter Linux/macOS. Ein Hintergrund-Async-Worker (`dispatch_async_worker`) pollt Watches alle 10 ms und führt den Handler einmal pro koalesziertem Stapel aus. Erneute Registrierung ersetzt den Callback. Erfassende Closures geben `SignalError.RequiresOwnedRegistration(sig)` zurück. |
| `ignore_signal` | `fn ignore_signal(sig: Signal) -> Result<(), SignalError>` | Installiert `SIG_IGN` unter Linux/macOS (oder aktualisiert einen aktiven automatischen Watch). Lehnt `Kill` und `Stop` ab. Häufig für `Signal.Pipe` verwendet. |
| `reset_signal` | `fn reset_signal(sig: Signal) -> Result<(), SignalError>` | Stellt `SIG_DFL` unter Linux/macOS wieder her (oder aktualisiert einen aktiven automatischen Watch). Lehnt `Kill` und `Stop` ab. |
| `raise_signal` | `fn raise_signal(sig: Signal) -> Result<(), SignalError>` | Sendet `sig` über `kill(getpid(), signum)` an den aktuellen Prozess. Kehrt zurück, bevor ein automatischer Worker den Aufruf des Callbacks notwendigerweise abgeschlossen hat. |

### `SignalFlag` — atomares signalsicheres Flag {#signalflag-atomic-signal-safe-flag}

Da `raise_signal` zurückkehren kann, bevor der Hintergrund-Signal-Worker einen
`on_signal`-Callback ausführt, kommunizieren Sie den Abschluss vom Handler an
die Hauptschleife über `SignalFlag` (gestützt durch `AtomicBool` mit
`Acquire`/`Release`/`AcqRel`-Ordnung; implementiert `Debug` und `Display`):

| Methode | Signatur | Ordnung & Verhalten |
|---|---|---|
| `SignalFlag.new` | `fn new() -> SignalFlag` | Erzeugt ein ungesetztes Flag (`false`). Sicher in `static`-Bindungen. |
| `set` | `fn set(&self)` | Setzt das Flag (`Release`). |
| `clear` | `fn clear(&self)` | Löscht das Flag (`Release`). |
| `take` | `fn take(&self) -> Bool` | Liest atomar den vorherigen Wert und setzt ihn auf `false` zurück (`AcqRel`). |
| `is_set` | `fn is_set(&self) -> Bool` | Liest den aktuellen Flag-Zustand (`Acquire`). |

```verum
mount core.sys.signal.{Signal, SignalFlag, on_signal};

static STOP_REQUESTED: SignalFlag = SignalFlag.new();

fn mark_stop() {
    STOP_REQUESTED.set();
}

fn run_loop() {
    let _ = on_signal(Signal.Int, mark_stop);
    while !STOP_REQUESTED.is_set() {
        do_unit_of_work();
    }
    print("Exiting after SIGINT");
}
```

### `SignalRegistration` — bereichsgebundene erfassende Callbacks {#signalregistration-scoped-capturing-callbacks}

Unter Linux und macOS ist `SignalRegistration` eine `affine` Ressource, die
sowohl den OS-Dispositions-Watch als auch einen synchronen `fn()`-Callback
besitzt, der **lokale Daten erfassen darf**, die für die Lebensdauer der
Registrierung gültig sind:

| Methode | Signatur | Verhalten |
|---|---|---|
| `SignalRegistration.install` | `fn install(sig: Signal, handler: fn()) -> Result<SignalRegistration, SignalError>` | Reserviert die OS-Disposition exklusiv für `sig` und bindet `handler`. |
| `replace` | `fn replace(mut self, handler: fn()) -> SignalRegistration` | Tauscht gegen einen neuen Callback aus; eine bereits ausstehende Benachrichtigung ruft den Ersatz auf. |
| `dispatch_pending` | `fn dispatch_pending(&self) -> Result<Bool, SignalError>` | Leert den Watch auf dem **aufrufenden Thread**. Gibt `Result.Ok(true)` zurück, nachdem `handler` einmal für einen nicht-leeren Stapel aufgerufen wurde, oder `Result.Ok(false)` bei Ruhe. |
| `close` | `fn close(&mut self) -> Result<(), SignalError>` | Stellt explizit die OS-Disposition wieder her, die vor der Installation aktiv war. |
| `Drop` | `fn drop(&mut self)` | Stellt beim Verwerfen der Registrierung automatisch die vorherige Disposition wieder her. |

Solange eine `SignalRegistration` aktiv ist, hält sie das exklusive Eigentum
an der OS-Disposition dieses Signals: Andere Watches, `ignore_signal` und
`reset_signal` können sie nicht überschreiben, bis `close()` oder Drop die
Disposition wiederherstellt.

### `SignalError` {#signalerror}

`SignalError` implementiert `Debug`, `Display`, `Describable`, `PartialEq` und
`Eq`.

| Variante | Ursache |
|---|---|
| `Uncatchable(Signal)` | Versuch, `Signal.Kill` oder `Signal.Stop` zu behandeln, zu ignorieren oder zurückzusetzen. |
| `InvalidSignal(Int)` | Unbekannte Plattform-Signalnummer. |
| `RequiresOwnedRegistration(Signal)` | Übergabe einer erfassenden Closure an `on_signal` oder `SignalGuard.install`; verwenden Sie stattdessen `SignalRegistration.install`. |
| `RegistrationFailed(Int)` | Kernel-Watch- oder `sigaction`-Installation/-Wiederherstellung fehlgeschlagen, oder die Disposition ist bereits exklusiv reserviert. |
| `RaiseFailed(Signal, Int)` | `kill(2)` ist mit dem mitgeführten OS-`errno`-Code fehlgeschlagen. |
| `Unsupported(Signal)` | Operation hat auf der Zielplattform kein Backend (z. B. Windows). |

---

## Shell-RAII-Guards (`core.shell.signal`) {#shell-raii-guards-core-shell-signal}

Für CLI-Hilfsprogramme und Skripte schichtet `core.shell.signal` (Ring 5)
generationsverfolgte RAII-Guards über `core.sys.signal`:

| Element | Signatur | Verhalten |
|---|---|---|
| `SignalGuard` | `@must_consume public type affine SignalGuard` | Hält eine Signalregistrierungs-Generation; `SignalGuard.install(sig, handler) -> Result<SignalGuard, SignalError>`, `release(mut self)` und `Drop`. Das Freigeben des aktuellen Guards stellt die vorherige OS-Disposition wieder her; das Freigeben eines überholten Guards belässt den neueren Handler aktiv. |
| `trap` | `fn trap(sig: Signal, handler: fn()) -> Result<(), SignalError>` | Installiert einen nicht-erfassenden Prozess-Handler (Alias für `on_signal`). |
| `on_interrupt` | `fn on_interrupt(handler: fn()) -> Result<(), SignalError>` | Installiert einen Handler für `Signal.Int`. |
| `on_terminate` | `fn on_terminate(handler: fn()) -> Result<(), SignalError>` | Installiert einen Handler für `Signal.Term`. |
| `cleanup_on_exit` | `fn cleanup_on_exit(handler: fn()) -> Result<(), SignalError>` | Installiert `handler` für `Signal.Int`, `Signal.Term` und `Signal.Hup`. |
| `with_trap` | `fn with_trap<T>(sig: Signal, handler: fn(), body: fn() -> T) -> T` | Installiert `handler` über `SignalGuard` für die Dauer von `body()` und gibt den Guard anschließend frei (löst bei Installationsfehler eine Panic aus). |
| `with_interrupt_trap` | `fn with_interrupt_trap<T>(handler: fn(), body: fn() -> T) -> T` | `with_trap` spezialisiert für `Signal.Int`. |
| `with_signal_ignored` | `fn with_signal_ignored<T>(sig: Signal, body: fn() -> T) -> T` | Ignoriert `sig` während `body()` und stellt anschließend `SIG_DFL` wieder her. |

---

## Aktuelle Einschränkungen und Status {#current-limitations-and-status}

:::warning{title="Freistehende Linux-AArch64-Binaries mit erfassenden Handlern"}
Ein freistehendes natives Linux-AArch64-Binary, das einen erfassenden
`SignalRegistration`-Handler installiert, schlägt derzeit zur Link-Zeit fehl, da
seine Closure-Allokations- und Ausnahmepfade auf Speicher-, E/A- und
POSIX-Thread-Local-Storage-Symbole verweisen. Nicht-erfassende Handler und
Hosted-Builds sind nicht betroffen.
:::

- **Windows-Abdeckung:** `Signal.to_raw` und `Signal.from_raw` bilden unter
  Windows `Int`, `Term` und `Abort` ab, aber `core.signal` sowie die Callback-
  und Dispositions-APIs in `core.sys.signal` besitzen nur unter Linux und macOS
  Backends (`SignalError.Unsupported` auf anderen Zielen).
- **Exklusive Dispositions-Eigentümerschaft:** Zu einem Zeitpunkt darf nur ein
  Kernel-Watch (die globale Registry von `core.signal`, `on_signal` oder eine
  `SignalRegistration`) die OS-Disposition eines bestimmten Signals reservieren.

| Modul | Status | Testsuite |
|---|---|---|
| `core.signal` | `partial` | [`core-tests/signal`](https://github.com/verum-lang/verum/tree/main/core-tests/signal) |
| `core.sys.signal` | `partial` | [`core-tests/sys/signal`](https://github.com/verum-lang/verum/tree/main/core-tests/sys/signal) |

---

## Siehe auch {#see-also}

- **[`core.sys`](/de/docs/stdlib/sys)** — Plattform-Syscall-Schichten, `OSError` und Interna von `SignalWatch`.
- **[`core.async`](/de/docs/stdlib/async)** — `select`, `AsyncIterator`, `CancellationToken` und Timer.
- **[`core.shell`](/de/docs/stdlib/shell)** — Scripting-Helfer und `core.shell.signal`.
- **[`core.sync`](/de/docs/stdlib/sync)** — atomare Primitive hinter `SignalFlag` und `DeliveryEpoch`.
- **[`core.runtime`](/de/docs/stdlib/runtime)** — Worker-Pool für automatische Signal-Callbacks.
