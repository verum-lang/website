---
sidebar_position: 3
title: signal
description: Flussi asincroni di segnali coalescenti, disposizioni di processo e guardie di segnale con ambito su Linux e macOS.
status: partial
status_detail: "core-tests/signal offre una copertura parziale dell'interprete sulle varianti di Signal e sui numeri di segnale POSIX; i flussi di segnale asincroni e le guardie di processo sono esercitati nella suite di conformità del linguaggio."
locale: "it"
canonicalId: "stdlib/signal"
canonicalSha256: "1d14fa15cc7f4df2"
slug: "/it/docs/stdlib/signal"
---

# `core.signal` — Gestione dei segnali del sistema operativo {#core-signal-os-signal-handling}

La gestione dei segnali di processo in Verum è strutturata in tre livelli tra
il Ring 3 (`core.sys.signal` e `core.signal`) e il Ring 5 (`core.shell.signal`).
Su Linux e macOS (`@cfg(any(target_os = "linux", target_os = "macos"))`),
`core.signal` fornisce sottoscrizioni asincrone e coalescenti ai segnali
supportate da watch del kernel di proprietà del processo, mentre
`core.sys.signal` espone identificatori di segnale, callback sincrone e
disposizioni grezze.

| Livello | Modulo | Ring | Piattaforma | Caso d'uso principale |
|---|---|---|---|---|
| **Disposizioni e callback** | `core.sys.signal` | Ring 3 | Linux, macOS (numeri `Signal` mappati anche su Windows) | ADT `Signal`, `SignalFlag`, disposizioni grezze (`ignore_signal`, `reset_signal`, `raise_signal`), callback automatiche non catturanti (`on_signal`) e registrazioni catturanti con ambito (`SignalRegistration`). |
| **Flussi asincroni coalescenti** | `core.signal` | Ring 3 | `@cfg(any(target_os = "linux", target_os = "macos"))` | Attese asincrone one-shot (`ctrl_c`, `terminate`, `hup`, `shutdown_signals`, `wait_for`) e `SignalStream` multi-segnale (`AsyncIterator`). |
| **Guardie RAII per shell** | `core.shell.signal` | Ring 5 | Linux, macOS | Wrapper per CLI e script: `SignalGuard` (`@must_consume` `affine`), `trap`, `with_trap`, `cleanup_on_exit`. |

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

## Scegliere un'API di gestione dei segnali {#choosing-a-signal-api}

| Esigenza | API | Piattaforma / ciclo di vita |
| --- | --- | --- |
| Coordinare l'arresto controllato o il ricaricamento in server asincroni (`select`, `CancellationToken`) | `core.signal` (`shutdown_signals`, `ctrl_c`, `signal_stream`, `SignalStream`) | Linux e macOS; flussi asincroni coalescenti osservati dal kernel |
| Handler catturante eseguito deterministicamente su un thread scelto | `core.sys.signal.SignalRegistration` + `dispatch_pending()` | Linux e macOS; registrazione con ambito e polling esplicito |
| Flag di processo privo di catture o callback leggera | `core.sys.signal.on_signal` + `SignalFlag` | Overhead minimo; flag atomico impostato dal contesto del segnale |
| Ignorare o ripristinare la disposizione predefinita del segnale nel kernel (`SIGPIPE`, `SIGINT`) | `ignore_signal`, `reset_signal`, `raise_signal` (`core.sys.signal`) | Controllo diretto della disposizione del processo |
| Trap con ambito per CLI / script con ripristino automatico all'uscita | `core.shell.signal` (`SignalGuard`, `trap`, `with_trap`, `cleanup_on_exit`) | Linux e macOS; guardia RAII `@must_consume` `affine` |

---

## Avvio rapido {#quick-start}

### Metadati puri dei segnali e stato di `SignalFlag` (eseguibile senza segnali OS) {#pure-signal-helpers}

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

### Arresto controllato del server con `select` e `CancellationToken` {#graceful-server-shutdown-with-select-and-cancellationtoken}

Combina `shutdown_signals()` con `CancellationTokenSource` da
`core.async.cancellation` in modo che `SIGINT`, `SIGTERM` o `SIGHUP` avvii un
drenaggio coordinato tra i worker attivi:

```verum
mount core.signal.{shutdown_signals, SignalStreamError};
mount core.sys.signal.{Signal, ignore_signal};
mount core.async.cancellation.{CancellationToken, CancellationTokenSource};

async fn serve(token: CancellationToken) -> Result<(), Text> {
    while !token.is_cancelled() {
        // Accetta connessioni o elabora unità di lavoro fino alla cancellazione.
        break;
    }
    Result.Ok(())
}

async fn run_service() -> Result<(), SignalStreamError> {
    // Ignora SIGPIPE così i socket disconnessi restituiscono errori invece di terminare il processo.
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

### Ricaricamento dal vivo della configurazione su `SIGHUP` {#live-configuration-reload-on-sighup}

Mantieni aperto un `SignalStream` persistente attraverso consegne ripetute per
ricaricare la configurazione senza riavviare il processo:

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

## Identificatori `Signal` (`core.sys.signal`) {#signal-identifiers-core-sys-signal}

`Signal` rappresenta i segnali POSIX standard (con mappature per gli eventi di
controllo della console per `to_raw` e `from_raw` su Windows). Implementa
`Debug`, `Display`, `PartialEq`, `Eq`, `Clone` e `Copy`.

### Varianti e numeri di piattaforma {#variants-and-platform-numbers}

| Variante | Nome POSIX | Linux | macOS | Windows `to_raw()` | Intercettabile | Significato |
|---|---|---:|---:|---:|---|---|
| `Signal.Hup` | `SIGHUP` | `1` | `1` | `-1` | Sì | Chiusura del terminale o ricaricamento configurazione |
| `Signal.Int` | `SIGINT` | `2` | `2` | `0` (`CTRL_C_EVENT`) | Sì | Interruzione interattiva (`Ctrl+C`) |
| `Signal.Quit` | `SIGQUIT` | `3` | `3` | `-1` | Sì | Uscita da tastiera (`Ctrl+\`) |
| `Signal.Ill` | `SIGILL` | `4` | `4` | `-1` | Sì | Istruzione non valida |
| `Signal.Abort` | `SIGABRT` | `6` | `6` | `6` | Sì | Interruzione anomala del processo |
| `Signal.Fpe` | `SIGFPE` | `8` | `8` | `-1` | Sì | Eccezione in virgola mobile |
| `Signal.Kill` | `SIGKILL` | `9` | `9` | `-1` | **No** | Terminazione incondizionata del processo |
| `Signal.Segv` | `SIGSEGV` | `11` | `11` | `-1` | Sì | Riferimento a memoria non valido |
| `Signal.Pipe` | `SIGPIPE` | `13` | `13` | `-1` | Sì | Scrittura su pipe o socket senza lettori |
| `Signal.Alarm` | `SIGALRM` | `14` | `14` | `-1` | Sì | Scadenza del timer di allarme |
| `Signal.Term` | `SIGTERM` | `15` | `15` | `2` (`CTRL_CLOSE_EVENT`) | Sì | Richiesta di terminazione controllata |
| `Signal.Usr1` | `SIGUSR1` | `10` | `30` | `-1` | Sì | Segnale definito dall'utente 1 |
| `Signal.Usr2` | `SIGUSR2` | `12` | `31` | `-1` | Sì | Segnale definito dall'utente 2 |
| `Signal.Child` | `SIGCHLD` | `17` | `20` | `-1` | Sì | Processo figlio fermato o terminato |
| `Signal.Cont` | `SIGCONT` | `18` | `19` | `-1` | Sì | Ripresa di un processo fermato |
| `Signal.Stop` | `SIGSTOP` | `19` | `17` | `-1` | **No** | Arresto incondizionato del processo |
| `Signal.Tstp` | `SIGTSTP` | `20` | `18` | `-1` | Sì | Arresto da terminale (`Ctrl+Z`) |
| `Signal.Winch` | `SIGWINCH` | `28` | `28` | `-1` | Sì | Cambio della dimensione della finestra del terminale |

### Metodi di `Signal` {#signal-methods}

| Metodo | Firma | Comportamento |
|---|---|---|
| `to_raw` | `pure fn to_raw(&self) -> Int` | Restituisce il numero di segnale grezzo per la piattaforma target (`-1` per segnali non supportati su Windows). |
| `from_raw` | `pure fn from_raw(signum: Int) -> Maybe<Signal>` | Converte un numero di segnale della piattaforma target in un `Signal`, o `Maybe.None` se non riconosciuto (`0`, `2` e `6` mappano a `Int`, `Term` e `Abort` su Windows). |
| `name` | `pure fn name(&self) -> Text` | Restituisce il nome POSIX canonico (`"SIGHUP"`, `"SIGINT"`, …, `"SIGWINCH"`). Usato anche da `Display` e `Debug`. |
| `is_catchable` | `pure fn is_catchable(&self) -> Bool` | Restituisce `false` per `Signal.Kill` e `Signal.Stop`, e `true` per tutte le altre varianti. |

---

## Attesa asincrona e streaming (`core.signal`) {#asynchronous-waiting-and-streaming-core-signal}

Tutti gli elementi in `core.signal` vengono compilati solo quando vale
`@cfg(any(target_os = "linux", target_os = "macos"))`.

### Funzioni asincrone one-shot {#one-shot-async-functions}

| Funzione | Firma | Si completa a |
|---|---|---|
| `ctrl_c` | `async fn ctrl_c() -> Result<(), SignalStreamError>` | Prima consegna di `Signal.Int` dopo la sottoscrizione |
| `terminate` | `async fn terminate() -> Result<(), SignalStreamError>` | Prima consegna di `Signal.Term` dopo la sottoscrizione |
| `hup` | `async fn hup() -> Result<(), SignalStreamError>` | Prima consegna di `Signal.Hup` dopo la sottoscrizione |
| `shutdown_signals` | `async fn shutdown_signals() -> Result<Signal, SignalStreamError>` | Prima consegna di `Signal.Int`, `Signal.Term` o `Signal.Hup` |
| `wait_for` | `async fn wait_for(signals: &[Signal]) -> Result<Signal, SignalStreamError>` | Prima consegna corrispondente a un qualsiasi segnale in `signals`; restituisce `SignalStreamError.EmptySubscription` per una slice vuota |

### Sottoscrizioni persistenti (`SignalStream`) {#persistent-subscriptions-signalstream}

`signal_stream(signals: &[Signal]) -> Result<SignalStream, SignalStreamError>`
convalida ogni segnale richiesto prima di installare alcun watch del kernel,
rimuove le voci duplicate, aggiorna ciascun watch per registrare l'epoca
iniziale del sottoscrittore e restituisce un `SignalStream`.

| Metodo / Impl | Firma | Comportamento |
|---|---|---|
| `signal_stream` | `fn signal_stream(signals: &[Signal]) -> Result<SignalStream, SignalStreamError>` | Crea un cursore di sottoscrizione indipendente sui watch del kernel di proprietà del processo. |
| `SignalStream.try_next` | `fn try_next(&mut self) -> Result<Maybe<Signal>, SignalStreamError>` | Poll non bloccante. Acquisisce il mutex del registro di processo, drena i watch del kernel in ordine circolare (round-robin) del cursore e restituisce `Maybe.Some(signal)` o `Maybe.None`. |
| `SignalStream.next` | `async fn next(&mut self) -> Maybe<Result<Signal, SignalStreamError>>` | Poll asincrono. Restituisce immediatamente `Maybe.None` per uno stream vuoto; altrimenti interroga `try_next()` e dorme 20 ms asincroni in assenza di eventi. |
| `AsyncIterator` | `type Item = Result<Signal, SignalStreamError>` | Implementa `core.async.async_iterator.AsyncIterator`, delegando a `SignalStream.next()`. |

### `SignalStreamError` {#signalstreamerror}

`SignalStreamError` implementa `Display` e `Debug`. I fallimenti di poll e
registrazione non sintetizzano mai una consegna di segnale.

| Variante | Causa |
|---|---|
| `Uncatchable(Signal)` | La sottoscrizione ha richiesto `Signal.Kill` o `Signal.Stop`. Convalidato in anticipo prima di installare qualsiasi watch. |
| `OperatingSystem(Signal, OSError)` | L'installazione o il drenaggio del `SignalWatch` della piattaforma è fallito con un errore del sistema operativo. |
| `Poisoned` | Il mutex del registro globale dei segnali del processo è stato avvelenato da un panic mentre era acquisito. |
| `SequenceExhausted(Signal)` | Il contatore a 64 bit dell'epoca di consegna per `Signal` è andato in overflow; le notifiche pendenti vengono comunque consegnate prima che emerga questo errore. |
| `EmptySubscription` | `wait_for(&[])` è stato chiamato con una slice di segnali vuota. |

### Semantica di consegna e proprietà {#delivery-and-ownership-semantics}

- **Notifiche coalescenti:** più consegne del sistema operativo tra due poll
  fanno avanzare l'epoca una sola volta per ciascun drenaggio non vuoto del
  kernel. `SignalStream` è uno stream di notifiche, non un contatore senza
  perdite di singole chiamate `kill(2)`.
- **Cursori indipendenti:** due valori `SignalStream` sovrapposti sottoscritti
  allo stesso segnale tracciano ciascuno la propria epoca osservata. Il poll di
  uno fa avanzare l'epoca condivisa senza consumare la notifica pendente
  dell'altro.
- **Nessuna riproduzione di consegne precedenti:** la creazione di uno stream
  stabilisce la propria base all'epoca corrente, quindi i segnali consegnati
  prima di `signal_stream(...)` non vengono riprodotti.
- **Equità round-robin:** ogni chiamata a `try_next()` ruota il cursore di
  partenza in modo che un segnale rumoroso non possa affamare gli altri segnali
  nella stessa sottoscrizione.
- **Watch a durata di vita del processo:** i watch installati tramite
  `core.signal` risiedono in un registro globale di processo e restano
  installati anche dopo che i singoli valori `SignalStream` sono stati
  eliminati. Se una richiesta multi-segnale fallisce a metà dell'installazione
  nel kernel, i watch già installati restano di proprietà del registro. Coordina
  eventuali chiamate dirette a `ignore_signal`, `reset_signal` o
  `SignalRegistration.install` con questo proprietario.

---

## Disposizioni e callback sincrone (`core.sys.signal`) {#dispositions-and-synchronous-callbacks-core-sys-signal}

Usa direttamente `core.sys.signal` quando hai bisogno del controllo grezzo delle
disposizioni, di un flag atomico sicuro rispetto ai segnali, di callback di
processo automatiche o di una callback con ambito che cattura stato locale.

### Funzioni libere {#free-functions}

| Funzione | Firma | Piattaforma e comportamento |
|---|---|---|
| `on_signal` | `fn on_signal(sig: Signal, handler: fn()) -> Result<(), SignalError>` | Installa una callback di processo priva di ambiente su Linux/macOS. Un worker asincrono in background (`dispatch_async_worker`) interroga i watch ogni 10 ms ed esegue l'handler una volta per batch coalescente. Una nuova registrazione sostituisce la callback. Le closure con cattura restituiscono `SignalError.RequiresOwnedRegistration(sig)`. |
| `ignore_signal` | `fn ignore_signal(sig: Signal) -> Result<(), SignalError>` | Installa `SIG_IGN` su Linux/macOS (o aggiorna un watch automatico attivo). Rifiuta `Kill` e `Stop`. Usato comunemente per `Signal.Pipe`. |
| `reset_signal` | `fn reset_signal(sig: Signal) -> Result<(), SignalError>` | Ripristina `SIG_DFL` su Linux/macOS (o aggiorna un watch automatico attivo). Rifiuta `Kill` e `Stop`. |
| `raise_signal` | `fn raise_signal(sig: Signal) -> Result<(), SignalError>` | Invia `sig` al processo corrente tramite `kill(getpid(), signum)`. Ritorna prima che un worker automatico abbia necessariamente terminato di invocare la callback. |

### `SignalFlag` — flag atomico sicuro per i segnali {#signalflag-atomic-signal-safe-flag}

Poiché `raise_signal` può ritornare prima che il worker dei segnali in
background esegua una callback `on_signal`, comunica il completamento da un
handler al ciclo principale tramite `SignalFlag` (supportato da `AtomicBool` con
ordinamenti `Acquire`/`Release`/`AcqRel`; implementa `Debug` e `Display`):

| Metodo | Firma | Ordinamento e comportamento |
|---|---|---|
| `SignalFlag.new` | `fn new() -> SignalFlag` | Crea un flag non impostato (`false`). Sicuro nei binding `static`. |
| `set` | `fn set(&self)` | Imposta il flag (`Release`). |
| `clear` | `fn clear(&self)` | Azzera il flag (`Release`). |
| `take` | `fn take(&self) -> Bool` | Legge atomicamente il valore precedente e lo reimposta a `false` (`AcqRel`). |
| `is_set` | `fn is_set(&self) -> Bool` | Legge lo stato corrente del flag (`Acquire`). |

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

### `SignalRegistration` — callback con ambito e cattura {#signalregistration-scoped-capturing-callbacks}

Su Linux e macOS, `SignalRegistration` è una risorsa `affine` che possiede sia
il watch di disposizione del sistema operativo sia una callback sincrona `fn()`
che **può catturare dati locali** validi per la durata di vita della
registrazione:

| Metodo | Firma | Comportamento |
|---|---|---|
| `SignalRegistration.install` | `fn install(sig: Signal, handler: fn()) -> Result<SignalRegistration, SignalError>` | Riserva esclusivamente la disposizione del sistema operativo per `sig` e associa `handler`. |
| `replace` | `fn replace(mut self, handler: fn()) -> SignalRegistration` | Sostituisce con una nuova callback; qualsiasi notifica già pendente invocherà il sostituto. |
| `dispatch_pending` | `fn dispatch_pending(&self) -> Result<Bool, SignalError>` | Drena il watch sul **thread chiamante**. Restituisce `Result.Ok(true)` dopo aver invocato `handler` una volta per un batch non vuoto, o `Result.Ok(false)` quando non vi sono eventi. |
| `close` | `fn close(&mut self) -> Result<(), SignalError>` | Ripristina esplicitamente la disposizione del sistema operativo che era attiva prima dell'installazione. |
| `Drop` | `fn drop(&mut self)` | Ripristina automaticamente la disposizione precedente quando la registrazione viene eliminata. |

Finché una `SignalRegistration` è attiva, detiene la proprietà esclusiva della
disposizione del sistema operativo per quel segnale: altri watch, `ignore_signal`
e `reset_signal` non possono sovrascriverla finché `close()` o il drop non
ripristinano la disposizione.

### `SignalError` {#signalerror}

`SignalError` implementa `Debug`, `Display`, `Describable`, `PartialEq` ed `Eq`.

| Variante | Causa |
|---|---|
| `Uncatchable(Signal)` | Tentativo di gestire, ignorare o reimpostare `Signal.Kill` o `Signal.Stop`. |
| `InvalidSignal(Int)` | Numero di segnale della piattaforma non riconosciuto. |
| `RequiresOwnedRegistration(Signal)` | Passata una closure con cattura a `on_signal` o `SignalGuard.install`; usa invece `SignalRegistration.install`. |
| `RegistrationFailed(Int)` | Installazione/ripristino del watch del kernel o di `sigaction` fallito, oppure disposizione già riservata in esclusiva. |
| `RaiseFailed(Signal, Int)` | `kill(2)` è fallito con il codice `errno` del sistema operativo trasportato. |
| `Unsupported(Signal)` | L'operazione non dispone di backend sulla piattaforma target (ad esempio Windows). |

---

## Guardie RAII per shell (`core.shell.signal`) {#shell-raii-guards-core-shell-signal}

Per utilità CLI e script, `core.shell.signal` (Ring 5) sovrappone guardie RAII
con tracciamento della generazione sopra `core.sys.signal`:

| Elemento | Firma | Comportamento |
|---|---|---|
| `SignalGuard` | `@must_consume public type affine SignalGuard` | Detiene una generazione di registrazione di segnale; `SignalGuard.install(sig, handler) -> Result<SignalGuard, SignalError>`, `release(mut self)` e `Drop`. Il rilascio della guardia corrente ripristina la disposizione precedente del sistema operativo; il rilascio di una guardia sostituita lascia attivo l'handler più recente. |
| `trap` | `fn trap(sig: Signal, handler: fn()) -> Result<(), SignalError>` | Installa un handler di processo privo di cattura (alias di `on_signal`). |
| `on_interrupt` | `fn on_interrupt(handler: fn()) -> Result<(), SignalError>` | Installa un handler per `Signal.Int`. |
| `on_terminate` | `fn on_terminate(handler: fn()) -> Result<(), SignalError>` | Installa un handler per `Signal.Term`. |
| `cleanup_on_exit` | `fn cleanup_on_exit(handler: fn()) -> Result<(), SignalError>` | Installa `handler` per `Signal.Int`, `Signal.Term` e `Signal.Hup`. |
| `with_trap` | `fn with_trap<T>(sig: Signal, handler: fn(), body: fn() -> T) -> T` | Installa `handler` tramite `SignalGuard` per la durata di `body()`, quindi rilascia la guardia (va in panic se l'installazione fallisce). |
| `with_interrupt_trap` | `fn with_interrupt_trap<T>(handler: fn(), body: fn() -> T) -> T` | `with_trap` specializzata per `Signal.Int`. |
| `with_signal_ignored` | `fn with_signal_ignored<T>(sig: Signal, body: fn() -> T) -> T` | Ignora `sig` durante `body()` e ripristina successivamente `SIG_DFL`. |

---

## Limitazioni attuali e stato {#current-limitations-and-status}

:::warning{title="Handler con cattura su Linux AArch64 freestanding"}
Un binario nativo Linux AArch64 freestanding che installa un handler
`SignalRegistration` con cattura fallisce attualmente in fase di linking perché
i suoi percorsi di allocazione delle closure e di eccezione fanno riferimento a
simboli di memoria, I/O e thread-local storage POSIX. Gli handler senza cattura
e le build hosted non sono interessati.
:::

- **Copertura Windows:** `Signal.to_raw` e `Signal.from_raw` mappano `Int`,
  `Term` e `Abort` su Windows, ma `core.signal` e le API di callback e
  disposizione in `core.sys.signal` hanno backend solo su Linux e macOS
  (`SignalError.Unsupported` sugli altri target).
- **Proprietà esclusiva della disposizione:** solo un watch del kernel alla
  volta (il registro globale di `core.signal`, `on_signal` o una
  `SignalRegistration`) può riservare la disposizione del sistema operativo per
  un dato segnale.

| Modulo | Stato | Suite di test |
|---|---|---|
| `core.signal` | `partial` | [`core-tests/signal`](https://github.com/verum-lang/verum/tree/main/core-tests/signal) |
| `core.sys.signal` | `partial` | [`core-tests/sys/signal`](https://github.com/verum-lang/verum/tree/main/core-tests/sys/signal) |

---

## Voci correlate {#see-also}

- **[`core.sys`](/it/docs/stdlib/sys)** — livelli di syscall della piattaforma, `OSError` e dettagli interni di `SignalWatch`.
- **[`core.async`](/it/docs/stdlib/async)** — `select`, `AsyncIterator`, `CancellationToken` e timer.
- **[`core.shell`](/it/docs/stdlib/shell)** — helper di scripting e `core.shell.signal`.
- **[`core.sync`](/it/docs/stdlib/sync)** — primitive atomiche alla base di `SignalFlag` e `DeliveryEpoch`.
- **[`core.runtime`](/it/docs/stdlib/runtime)** — pool di worker che pilota le callback automatiche dei segnali.
