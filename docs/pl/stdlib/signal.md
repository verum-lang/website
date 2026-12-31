---
sidebar_position: 3
title: signal
description: "Asynchroniczne łączące strumienie sygnałów, dyspozycje procesowe oraz zakresowe strażniki sygnałów w systemach Linux i macOS."
status: partial
status_detail: "core-tests/signal ma częściowe pokrycie w interpreterze dla wariantów Signal i numerów sygnałów POSIX; asynchroniczne strumienie sygnałów oraz strażniki procesowe są sprawdzane w zestawie zgodności języka."
locale: "pl"
canonicalId: "stdlib/signal"
canonicalSha256: "1d14fa15cc7f4df2"
slug: "/pl/docs/stdlib/signal"
---

# `core.signal` — obsługa sygnałów systemu operacyjnego {#core-signal-os-signal-handling}

Obsługa sygnałów procesu w języku Verum jest podzielona na trzy warstwy obejmujące Ring 3 (`core.sys.signal` i `core.signal`) oraz Ring 5 (`core.shell.signal`). W systemach Linux i macOS (`@cfg(any(target_os = "linux", target_os = "macos"))`) `core.signal` dostarcza asynchroniczne, łączące (coalescing) subskrypcje sygnałów oparte na obserwatorach jądra będących własnością procesu, natomiast `core.sys.signal` udostępnia identyfikatory sygnałów, synchroniczne wywołania zwrotne oraz surowe dyspozycje.

| Warstwa | Moduł | Pierścień | Platforma | Główne zastosowanie |
|---|---|---|---|---|
| **Dyspozycje i wywołania zwrotne** | `core.sys.signal` | Ring 3 | Linux, macOS (numery `Signal` mapowane także w Windows) | ADT `Signal`, `SignalFlag`, surowe dyspozycje (`ignore_signal`, `reset_signal`, `raise_signal`), automatyczne wywołania bez przechwytywania (`on_signal`) oraz zakresowe rejestracje przechwytujące (`SignalRegistration`). |
| **Asynchroniczne strumienie łączące** | `core.signal` | Ring 3 | `@cfg(any(target_os = "linux", target_os = "macos"))` | Jednorazowe funkcje oczekujące async (`ctrl_c`, `terminate`, `hup`, `shutdown_signals`, `wait_for`) oraz wielosygnałowy `SignalStream` (`AsyncIterator`). |
| **Strażniki RAII powłoki** | `core.shell.signal` | Ring 5 | Linux, macOS | Opakowania dla CLI i skryptów: `SignalGuard` (`@must_consume` `affine`), `trap`, `with_trap`, `cleanup_on_exit`. |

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

## Wybór API obsługi sygnałów {#choosing-a-signal-api}

| Potrzeba | API | Platforma / cykl życia |
| --- | --- | --- |
| Koordynacja łagodnego zamykania lub przeładowania w serwerach asynchronicznych (`select`, `CancellationToken`) | `core.signal` (`shutdown_signals`, `ctrl_c`, `signal_stream`, `SignalStream`) | Linux i macOS; łączące (coalescing) asynchroniczne strumienie obserwowane przez jądro |
| Procedura obsługi przechwytująca stan, wykonywana deterministycznie w wybranym wątku | `core.sys.signal.SignalRegistration` + `dispatch_pending()` | Linux i macOS; rejestracja zakresowa z jawnym odpytywaniem |
| Ogólnoprocesowa flaga bez przechwytywania lub lekkie wywołanie zwrotne | `core.sys.signal.on_signal` + `SignalFlag` | Minimalny narzut; atomowa flaga ustawiana z kontekstu sygnału |
| Ignorowanie lub przywracanie domyślnej dyspozycji sygnału jądra (`SIGPIPE`, `SIGINT`) | `ignore_signal`, `reset_signal`, `raise_signal` (`core.sys.signal`) | Bezpośrednia kontrola dyspozycji procesu |
| Zakresowe pułapki dla CLI / skryptów z automatycznym przywracaniem przy wyjściu | `core.shell.signal` (`SignalGuard`, `trap`, `with_trap`, `cleanup_on_exit`) | Linux i macOS; strażnik RAII `@must_consume` `affine` |

---

## Szybki start {#quick-start}

### Czyste metadane sygnałów i stan `SignalFlag` (uruchamialne bez sygnałów systemu operacyjnego) {#pure-signal-helpers}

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

### Łagodne zamykanie serwera z `select` i `CancellationToken` {#graceful-server-shutdown-with-select-and-cancellationtoken}

Połącz `shutdown_signals()` z `CancellationTokenSource` z `core.async.cancellation`, aby `SIGINT`, `SIGTERM` lub `SIGHUP` inicjował skoordynowane opróżnianie aktywnych wątków roboczych:

```verum
mount core.signal.{shutdown_signals, SignalStreamError};
mount core.sys.signal.{Signal, ignore_signal};
mount core.async.cancellation.{CancellationToken, CancellationTokenSource};

async fn serve(token: CancellationToken) -> Result<(), Text> {
    while !token.is_cancelled() {
        // Akceptuj połączenia lub przetwarzaj jednostki pracy do czasu anulowania.
        break;
    }
    Result.Ok(())
}

async fn run_service() -> Result<(), SignalStreamError> {
    // Ignoruj SIGPIPE, aby rozłączone gniazda zwracały błędy zamiast zabijać proces.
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

### Przeładowanie konfiguracji na żywo przy `SIGHUP` {#live-configuration-reload-on-sighup}

Utrzymuj otwarty trwały `SignalStream` przez wielokrotne dostarczenia, aby przeładowywać konfigurację bez restartowania procesu:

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

## Identyfikatory `Signal` (`core.sys.signal`) {#signal-identifiers-core-sys-signal}

`Signal` reprezentuje standardowe sygnały POSIX (wraz z mapowaniem zdarzeń sterujących konsoli dla `to_raw` i `from_raw` w Windows). Implementuje `Debug`, `Display`, `PartialEq`, `Eq`, `Clone` i `Copy`.

### Warianty i numery platformowe {#variants-and-platform-numbers}

| Wariant | Nazwa POSIX | Linux | macOS | Windows `to_raw()` | Przechwytywalny | Znaczenie |
|---|---|---:|---:|---:|---|---|
| `Signal.Hup` | `SIGHUP` | `1` | `1` | `-1` | Tak | Rozłączenie terminala lub przeładowanie konfiguracji |
| `Signal.Int` | `SIGINT` | `2` | `2` | `0` (`CTRL_C_EVENT`) | Tak | Interaktywne przerwanie (`Ctrl+C`) |
| `Signal.Quit` | `SIGQUIT` | `3` | `3` | `-1` | Tak | Wyjście z klawiatury (`Ctrl+\`) |
| `Signal.Ill` | `SIGILL` | `4` | `4` | `-1` | Tak | Nielegalna instrukcja |
| `Signal.Abort` | `SIGABRT` | `6` | `6` | `6` | Tak | Przerwanie procesu |
| `Signal.Fpe` | `SIGFPE` | `8` | `8` | `-1` | Tak | Wyjątek zmiennoprzecinkowy |
| `Signal.Kill` | `SIGKILL` | `9` | `9` | `-1` | **Nie** | Bezwarunkowe zakończenie procesu |
| `Signal.Segv` | `SIGSEGV` | `11` | `11` | `-1` | Tak | Nieprawidłowe odwołanie do pamięci |
| `Signal.Pipe` | `SIGPIPE` | `13` | `13` | `-1` | Tak | Zapis do potoku lub gniazda bez czytelników |
| `Signal.Alarm` | `SIGALRM` | `14` | `14` | `-1` | Tak | Wygaśnięcie czasomierza alarmowego |
| `Signal.Term` | `SIGTERM` | `15` | `15` | `2` (`CTRL_CLOSE_EVENT`) | Tak | Żądanie łagodnego zakończenia |
| `Signal.Usr1` | `SIGUSR1` | `10` | `30` | `-1` | Tak | Sygnał zdefiniowany przez użytkownika 1 |
| `Signal.Usr2` | `SIGUSR2` | `12` | `31` | `-1` | Tak | Sygnał zdefiniowany przez użytkownika 2 |
| `Signal.Child` | `SIGCHLD` | `17` | `20` | `-1` | Tak | Proces potomny zatrzymany lub zakończony |
| `Signal.Cont` | `SIGCONT` | `18` | `19` | `-1` | Tak | Wznowienie zatrzymanego procesu |
| `Signal.Stop` | `SIGSTOP` | `19` | `17` | `-1` | **Nie** | Bezwarunkowe zatrzymanie procesu |
| `Signal.Tstp` | `SIGTSTP` | `20` | `18` | `-1` | Tak | Zatrzymanie terminala (`Ctrl+Z`) |
| `Signal.Winch` | `SIGWINCH` | `28` | `28` | `-1` | Tak | Zmiana rozmiaru okna terminala |

### Metody `Signal` {#signal-methods}

| Metoda | Sygnatura | Zachowanie |
|---|---|---|
| `to_raw` | `pure fn to_raw(&self) -> Int` | Zwraca surowy numer sygnału docelowej platformy (`-1` dla nieobsługiwanych sygnałów w Windows). |
| `from_raw` | `pure fn from_raw(signum: Int) -> Maybe<Signal>` | Konwertuje numer sygnału platformy docelowej na `Signal` lub `Maybe.None`, jeśli nierozpoznany (`0`, `2` i `6` mapują na `Int`, `Term` i `Abort` w Windows). |
| `name` | `pure fn name(&self) -> Text` | Zwraca kanoniczną nazwę POSIX (`"SIGHUP"`, `"SIGINT"`, …, `"SIGWINCH"`). Używane także przez `Display` i `Debug`. |
| `is_catchable` | `pure fn is_catchable(&self) -> Bool` | Zwraca `false` dla `Signal.Kill` i `Signal.Stop`, a `true` dla wszystkich pozostałych wariantów. |

---

## Asynchroniczne oczekiwanie i strumieniowanie (`core.signal`) {#asynchronous-waiting-and-streaming-core-signal}

Wszystkie elementy w `core.signal` są kompilowane wyłącznie wtedy, gdy zachodzi `@cfg(any(target_os = "linux", target_os = "macos"))`.

### Jednorazowe funkcje asynchroniczne {#one-shot-async-functions}

| Funkcja | Sygnatura | Kończy się po |
|---|---|---|
| `ctrl_c` | `async fn ctrl_c() -> Result<(), SignalStreamError>` | Pierwszym dostarczeniu `Signal.Int` po subskrypcji |
| `terminate` | `async fn terminate() -> Result<(), SignalStreamError>` | Pierwszym dostarczeniu `Signal.Term` po subskrypcji |
| `hup` | `async fn hup() -> Result<(), SignalStreamError>` | Pierwszym dostarczeniu `Signal.Hup` po subskrypcji |
| `shutdown_signals` | `async fn shutdown_signals() -> Result<Signal, SignalStreamError>` | Pierwszym dostarczeniu `Signal.Int`, `Signal.Term` lub `Signal.Hup` |
| `wait_for` | `async fn wait_for(signals: &[Signal]) -> Result<Signal, SignalStreamError>` | Pierwszym dostarczeniu pasującym do dowolnego sygnału w `signals`; zwraca `SignalStreamError.EmptySubscription` dla pustego wycinka |

### Trwałe subskrypcje (`SignalStream`) {#persistent-subscriptions-signalstream}

`signal_stream(signals: &[Signal]) -> Result<SignalStream, SignalStreamError>` waliduje każdy żądany sygnał przed zainstalowaniem jakiegokolwiek obserwatora jądra, usuwa powtarzające się wpisy, odświeża każdego obserwatora w celu zapisania początkowej epoki subskrybenta i zwraca `SignalStream`.

| Metoda / Impl | Sygnatura | Zachowanie |
|---|---|---|
| `signal_stream` | `fn signal_stream(signals: &[Signal]) -> Result<SignalStream, SignalStreamError>` | Tworzy niezależny kursor subskrypcji nad obserwatorami jądra będącymi własnością procesu. |
| `SignalStream.try_next` | `fn try_next(&mut self) -> Result<Maybe<Signal>, SignalStreamError>` | Nieblokujące odpytywanie. Przejmuje muteks rejestru procesu, opróżnia obserwatory jądra w kolejności karuzelowej i zwraca `Maybe.Some(signal)` lub `Maybe.None`. |
| `SignalStream.next` | `async fn next(&mut self) -> Maybe<Result<Signal, SignalStreamError>>` | Asynchroniczne odpytywanie. Dla pustego strumienia natychmiast zwraca `Maybe.None`; w przeciwnym razie odpytuje `try_next()` i śpi asynchronicznie 20 ms, gdy jest cicho. |
| `AsyncIterator` | `type Item = Result<Signal, SignalStreamError>` | Implementuje `core.async.async_iterator.AsyncIterator`, delegując do `SignalStream.next()`. |

### `SignalStreamError` {#signalstreamerror}

`SignalStreamError` implementuje `Display` i `Debug`. Błędy odpytywania i rejestracji nigdy nie syntetyzują dostarczenia sygnału.

| Wariant | Przyczyna |
|---|---|
| `Uncatchable(Signal)` | Subskrypcja żądała `Signal.Kill` lub `Signal.Stop`. Walidowane z góry przed instalacją obserwatora. |
| `OperatingSystem(Signal, OSError)` | Instalacja lub opróżnienie platformowego `SignalWatch` zakończyło się błędem systemu operacyjnego. |
| `Poisoned` | Ogólnoprocesowy muteks rejestru sygnałów został zatruty przez panikę w stanie zablokowanym. |
| `SequenceExhausted(Signal)` | 64-bitowy licznik epok dostarczeń dla `Signal` przepełnił się; oczekujące powiadomienia są nadal dostarczane przed pojawieniem się tego błędu. |
| `EmptySubscription` | Wywołano `wait_for(&[])` z pustym wycinkiem sygnałów. |

### Semantyka dostarczania i własności {#delivery-and-ownership-semantics}

- **Łączenie powiadomień (coalescing):** wielokrotne dostarczenia z systemu operacyjnego między odpytaniami przesuwają epokę raz na niepuste opróżnienie jądra. `SignalStream` jest strumieniem powiadomień, a nie bezstratnym licznikiem pojedynczych wywołań `kill(2)`.
- **Niezależne kursory:** dwie nakładające się wartości `SignalStream` subskrybujące ten sam sygnał śledzą osobno własną zaobserwowaną epokę. Odpytanie jednego przesuwa współdzieloną epokę bez konsumowania oczekującego powiadomienia drugiego.
- **Brak odtwarzania wcześniejszych dostarczeń:** utworzenie strumienia ustala jego punkt odniesienia na bieżącej epoce, dzięki czemu sygnały dostarczone przed `signal_stream(...)` nie są odtwarzane.
- **Sprawiedliwość karuzelowa (round-robin):** każde wywołanie `try_next()` obraca swój kursor początkowy, aby głośny sygnał nie zagłodził innych sygnałów w tej samej subskrypcji.
- **Obserwatory o czasie życia procesu:** obserwatory instalowane przez `core.signal` żyją w rejestrze globalnym procesu i pozostają zainstalowane nawet po porzuceniu poszczególnych wartości `SignalStream`. Jeśli żądanie wielosygnałowe zawiedzie w trakcie instalacji w jądrze, już zainstalowane obserwatory pozostają własnością rejestru. Koordynuj z tym właścicielem wszelkie bezpośrednie wywołania `ignore_signal`, `reset_signal` lub `SignalRegistration.install`.

---

## Dyspozycje i synchroniczne wywołania zwrotne (`core.sys.signal`) {#dispositions-and-synchronous-callbacks-core-sys-signal}

Użyj `core.sys.signal` bezpośrednio, gdy potrzebujesz kontroli nad surowymi dyspozycjami, bezpiecznej dla sygnałów flagi atomowej, automatycznych wywołań zwrotnych procesu lub zakresowego wywołania zwrotnego przechwytującego stan lokalny.

### Wolne funkcje {#free-functions}

| Funkcja | Sygnatura | Platforma i zachowanie |
|---|---|---|
| `on_signal` | `fn on_signal(sig: Signal, handler: fn()) -> Result<(), SignalError>` | Instaluje w Linux/macOS bezśrodowiskowe wywołanie zwrotne procesu. Asynchroniczny wątek roboczy w tle (`dispatch_async_worker`) odpytuje obserwatory co 10 ms i uruchamia handler raz na połączoną partię. Ponowna rejestracja zastępuje wywołanie zwrotne. Przechwytujące domknięcia zwracają `SignalError.RequiresOwnedRegistration(sig)`. |
| `ignore_signal` | `fn ignore_signal(sig: Signal) -> Result<(), SignalError>` | Instaluje `SIG_IGN` w Linux/macOS (lub aktualizuje aktywnego automatycznego obserwatora). Odrzuca `Kill` i `Stop`. Często używane dla `Signal.Pipe`. |
| `reset_signal` | `fn reset_signal(sig: Signal) -> Result<(), SignalError>` | Przywraca `SIG_DFL` w Linux/macOS (lub aktualizuje aktywnego automatycznego obserwatora). Odrzuca `Kill` i `Stop`. |
| `raise_signal` | `fn raise_signal(sig: Signal) -> Result<(), SignalError>` | Wysyła `sig` do bieżącego procesu przez `kill(getpid(), signum)`. Zwraca sterowanie, zanim automatyczny wątek roboczy zdąży zakończyć wywołanie zwrotne. |

### `SignalFlag` — atomowa flaga bezpieczna dla sygnałów {#signalflag-atomic-signal-safe-flag}

Ponieważ `raise_signal` może wrócić, zanim wątek sygnałowy w tle uruchomi wywołanie zwrotne `on_signal`, komunikuj zakończenie z handlera do pętli głównej przez `SignalFlag` (opartą na `AtomicBool` z porządkami `Acquire`/`Release`/`AcqRel`; implementuje `Debug` i `Display`):

| Metoda | Sygnatura | Porządkowanie i zachowanie |
|---|---|---|
| `SignalFlag.new` | `fn new() -> SignalFlag` | Tworzy wyzerowaną flagę (`false`). Bezpieczne w wiązaniach `static`. |
| `set` | `fn set(&self)` | Ustawia flagę (`Release`). |
| `clear` | `fn clear(&self)` | Czyści flagę (`Release`). |
| `take` | `fn take(&self) -> Bool` | Atomowo odczytuje poprzednią wartość i resetuje ją do `false` (`AcqRel`). |
| `is_set` | `fn is_set(&self) -> Bool` | Odczytuje bieżący stan flagi (`Acquire`). |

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

### `SignalRegistration` — zakresowe wywołania przechwytujące {#signalregistration-scoped-capturing-callbacks}

W systemach Linux i macOS `SignalRegistration` jest zasobem `affine`, który jest właścicielem zarówno obserwatora dyspozycji OS, jak i synchronicznego wywołania zwrotnego `fn()`, które **może przechwytywać dane lokalne** ważne przez czas życia rejestracji:

| Metoda | Sygnatura | Zachowanie |
|---|---|---|
| `SignalRegistration.install` | `fn install(sig: Signal, handler: fn()) -> Result<SignalRegistration, SignalError>` | Rezerwuje dyspozycję OS wyłącznie dla `sig` i wiąże `handler`. |
| `replace` | `fn replace(mut self, handler: fn()) -> SignalRegistration` | Podmienia wywołanie zwrotne na nowe; każde oczekujące już powiadomienie wywoła zamiennik. |
| `dispatch_pending` | `fn dispatch_pending(&self) -> Result<Bool, SignalError>` | Opróżnia obserwatora w **wątku wywołującym**. Zwraca `Result.Ok(true)` po jednokrotnym wywołaniu `handler` dla niepustej partii lub `Result.Ok(false)`, gdy jest cicho. |
| `close` | `fn close(&mut self) -> Result<(), SignalError>` | Jawnie przywraca dyspozycję OS aktywną przed instalacją. |
| `Drop` | `fn drop(&mut self)` | Automatycznie przywraca poprzednią dyspozycję przy porzuceniu rejestracji. |

Dopóki `SignalRegistration` jest aktywne, utrzymuje wyłączną własność dyspozycji OS dla tego sygnału: inne obserwatory, `ignore_signal` i `reset_signal` nie mogą jej nadpisać, dopóki `close()` lub porzucenie nie przywróci dyspozycji.

### `SignalError` {#signalerror}

`SignalError` implementuje `Debug`, `Display`, `Describable`, `PartialEq` i `Eq`.

| Wariant | Przyczyna |
|---|---|
| `Uncatchable(Signal)` | Próba obsłużenia, zignorowania lub zresetowania `Signal.Kill` lub `Signal.Stop`. |
| `InvalidSignal(Int)` | Nierozpoznany numer sygnału platformy. |
| `RequiresOwnedRegistration(Signal)` | Przekazano przechwytujące domknięcie do `on_signal` lub `SignalGuard.install`; zamiast tego użyj `SignalRegistration.install`. |
| `RegistrationFailed(Int)` | Instalacja/przywrócenie obserwatora jądra lub `sigaction` nie powiodło się albo dyspozycja jest już zarezerwowana na wyłączność. |
| `RaiseFailed(Signal, Int)` | `kill(2)` nie powiodło się z niesionym kodem `errno` systemu operacyjnego. |
| `Unsupported(Signal)` | Operacja nie ma backendu na platformie docelowej (na przykład w Windows). |

---

## Strażniki RAII powłoki (`core.shell.signal`) {#shell-raii-guards-core-shell-signal}

Dla narzędzi CLI i skryptów `core.shell.signal` (Ring 5) nakłada śledzone generacyjnie strażniki RAII nad `core.sys.signal`:

| Element | Sygnatura | Zachowanie |
|---|---|---|
| `SignalGuard` | `@must_consume public type affine SignalGuard` | Przechowuje generację rejestracji sygnału; `SignalGuard.install(sig, handler) -> Result<SignalGuard, SignalError>`, `release(mut self)` i `Drop`. Zwolnienie bieżącego strażnika przywraca poprzednią dyspozycję OS; zwolnienie zastąpionego strażnika pozostawia aktywny nowszy handler. |
| `trap` | `fn trap(sig: Signal, handler: fn()) -> Result<(), SignalError>` | Instaluje nieprzechwytujący handler procesu (alias dla `on_signal`). |
| `on_interrupt` | `fn on_interrupt(handler: fn()) -> Result<(), SignalError>` | Instaluje handler dla `Signal.Int`. |
| `on_terminate` | `fn on_terminate(handler: fn()) -> Result<(), SignalError>` | Instaluje handler dla `Signal.Term`. |
| `cleanup_on_exit` | `fn cleanup_on_exit(handler: fn()) -> Result<(), SignalError>` | Instaluje `handler` dla `Signal.Int`, `Signal.Term` i `Signal.Hup`. |
| `with_trap` | `fn with_trap<T>(sig: Signal, handler: fn(), body: fn() -> T) -> T` | Instaluje `handler` przez `SignalGuard` na czas trwania `body()`, a następnie zwalnia strażnika (panikuje, jeśli instalacja się nie powiedzie). |
| `with_interrupt_trap` | `fn with_interrupt_trap<T>(handler: fn(), body: fn() -> T) -> T` | `with_trap` wyspecjalizowana dla `Signal.Int`. |
| `with_signal_ignored` | `fn with_signal_ignored<T>(sig: Signal, body: fn() -> T) -> T` | Ignoruje `sig` podczas `body()`, a następnie przywraca `SIG_DFL`. |

---

## Bieżące ograniczenia i status {#current-limitations-and-status}

:::warning{title="Przechwytujące handlery na samodzielnym Linux AArch64"}
Samodzielna (freestanding) natywna binarka Linux AArch64 instalująca przechwytujący handler `SignalRegistration` kończy się obecnie błędem na etapie konsolidacji (linkowania), ponieważ jej ścieżki alokacji domknięcia i wyjątków odwołują się do symboli pamięci, I/O oraz lokalnego magazynu wątków POSIX. Handlery nieprzechwytujące oraz kompilacje hostowane nie są tym objęte.
:::

- **Pokrycie Windows:** `Signal.to_raw` i `Signal.from_raw` mapują `Int`, `Term` i `Abort` w Windows, jednak `core.signal` oraz interfejsy wywołań zwrotnych i dyspozycji w `core.sys.signal` mają backendy wyłącznie w systemach Linux i macOS (`SignalError.Unsupported` na innych celach).
- **Wyłączna własność dyspozycji:** jednocześnie tylko jeden obserwator jądra (rejestr globalny `core.signal`, `on_signal` albo `SignalRegistration`) może zarezerwować dyspozycję OS danego sygnału.

| Moduł | Status | Zestaw testów |
|---|---|---|
| `core.signal` | `partial` | [`core-tests/signal`](https://github.com/verum-lang/verum/tree/main/core-tests/signal) |
| `core.sys.signal` | `partial` | [`core-tests/sys/signal`](https://github.com/verum-lang/verum/tree/main/core-tests/sys/signal) |

---

## Zobacz też {#see-also}

- **[`core.sys`](/pl/docs/stdlib/sys)** — platformowe warstwy wywołań systemowych, `OSError` i wnętrze `SignalWatch`.
- **[`core.async`](/pl/docs/stdlib/async)** — `select`, `AsyncIterator`, `CancellationToken` i czasomierze.
- **[`core.shell`](/pl/docs/stdlib/shell)** — pomocniki skryptowe i `core.shell.signal`.
- **[`core.sync`](/pl/docs/stdlib/sync)** — prymitywy atomowe wspierające `SignalFlag` i `DeliveryEpoch`.
- **[`core.runtime`](/pl/docs/stdlib/runtime)** — pula wątków roboczych napędzająca automatyczne wywołania zwrotne sygnałów.
