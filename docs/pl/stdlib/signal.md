---
title: signal
description: Subskrypcja sygnałów procesowych w systemach Linux i macOS
status: partial
locale: "pl"
canonicalId: "stdlib/signal"
canonicalSha256: "815ca6cc3481298b"
slug: "/pl/docs/stdlib/signal"
---

# `core.signal` {#core-signal}

W systemach Linux i macOS użyj `core.signal`, aby oczekiwać na sygnał procesu lub utrzymać otwartą subskrypcję przez wiele dostarczeń. Nazwy sygnałów pochodzą z `core.sys.signal.Signal`.

## Oczekiwanie na pojedynczy sygnał {#wait-for-one-signal}

| Funkcja | Wynik pomyślny |
| --- | --- |
| `ctrl_c()` | `()` po odebraniu `Signal.Int` |
| `terminate()` | `()` po odebraniu `Signal.Term` |
| `hup()` | `()` po odebraniu `Signal.Hup` |
| `shutdown_signals()` | Pierwszy zaobserwowany sygnał `Signal.Int`, `Signal.Term` lub `Signal.Hup` |
| `wait_for(signals)` | Jeden sygnał z przekazanego wycinka |

Każda funkcja jest asynchroniczna i zwraca `Result` z typem błędu `SignalStreamError` (`Result<(), SignalStreamError>` dla `ctrl_c`, `terminate` oraz `hup`; `Result<Signal, SignalStreamError>` dla `shutdown_signals` i `wait_for`). `wait_for` zwraca `SignalStreamError.EmptySubscription` dla pustego wycinka.

## Utrzymywanie otwartej subskrypcji {#keep-a-subscription-open}

`signal_stream(signals)` rejestruje żądane sygnały i zwraca `Result<SignalStream, SignalStreamError>`. Aplikacja terminalowa może raz zasubskrybować zmiany rozmiaru okna i trzymać ten strumień obok innych źródeł wejścia.

```verum
mount core.signal.{signal_stream, SignalStream, SignalStreamError};
mount core.sys.signal.Signal;

fn window_changes() -> Result<SignalStream, SignalStreamError> {
    let signals = [Signal.Winch];
    signal_stream(&signals)
}
```

- `stream.try_next()` zwraca `Result.Ok(Maybe.Some(signal))` dla oczekującego powiadomienia albo `Result.Ok(Maybe.None)`, gdy żadne nie czeka. Pozyskuje blokadę rejestru i wraca bez oczekiwania na dostarczenie.
- `stream.next().await` zwraca `Maybe.Some(Result.Ok(signal))` przy dostarczeniu oraz `Maybe.Some(Result.Err(error))` przy błędzie odpytywania. Pusty strumień natychmiast zwraca `Maybe.None`. Aktywny strumień odpytuje ponownie po asynchronicznym uśpieniu na 20 ms, gdy nic nie oczekuje.
- `SignalStream` implementuje `AsyncIterator` z typem elementu `Result<Signal, SignalStreamError>`.

Każda subskrypcja rozpoczyna się od bieżącego stanu dostarczeń. Dwie nakładające się subskrypcje mogą obie zaobserwować późniejsze dostarczenie, a odpytanie jednej pozostawia powiadomienie drugiej dostępne. Powtórzenie sygnału na wejściu tworzy jedną subskrypcję tego sygnału. Wielokrotne dostarczenia mogą ulec połączeniu w jedno powiadomienie.

## Rejestracja i błędy {#registration-and-errors}

Proces zachowuje każdą obserwację jądra (kernel watch) przez cały czas swojego życia, także po usunięciu poszczególnych strumieni. Wszelkie bezpośrednie zmiany dyspozycji tego samego sygnału należy koordynować z tym właścicielem. Jeśli rejestracja zestawu sygnałów zawiedzie w połowie, rejestracje, które już się powiodły, pozostają własnością procesu.

`SignalStreamError.Uncatchable(signal)` wskazuje na `Signal.Kill` lub `Signal.Stop`. `SignalStreamError.OperatingSystem(signal, error)` zachowuje błąd platformy z rejestracji lub odpytywania obserwacji. `SignalStreamError.Poisoned` zgłasza zatrutą blokadę rejestru. `SignalStreamError.SequenceExhausted(signal)` zgłasza wyczerpanie sekwencji powiadomień dla tego sygnału.

## Automatyczne wywołania zwrotne {#automatic-callbacks}

W systemach macOS i Linux `core.sys.signal.on_signal(signal, handler)` rejestruje
synchroniczną funkcję `fn()` bez przechwyceń. Worker środowiska uruchomieniowego odbiera
powiadomienia systemu operacyjnego i wywołuje bieżącą funkcję zwrotną. Proces może otrzymać kilka
wystąpień sygnału, zanim uruchomi się worker. Wywołanie zwrotne uruchamia się raz dla całej
takiej partii. Kolejna rejestracja zastępuje wywołanie zwrotne dla przyszłych dostarczeń.

`raise_signal` może wrócić, zanim worker wywoła funkcję zwrotną. Wywołujący, który
musi zaobserwować zakończenie, może oczekiwać na atomowy licznik lub
`core.sys.signal.SignalFlag` (`set()`, `clear()`, `take()`, `is_set()`) aktualizowany
przez procedurę obsługi.

`core.shell.signal.SignalGuard.install(signal, handler)` wiąże wywołanie zwrotne
ze strażnikiem (guard). Zwolnienie bieżącego strażnika przywraca poprzednią dyspozycję
systemu operacyjnego. Zwolnienie starszego strażnika pozostawia aktywny jego zamiennik. Wywołanie zwrotne,
które przechwytuje dane, zwraca `SignalError.RequiresOwnedRegistration(signal)` z
`on_signal`. Użyj rejestracji zakresowej (scoped registration), aby kontrolować, gdzie i kiedy takie wywołanie zwrotne
zostanie uruchomione.

## Zakresowe dostarczanie wywołań zwrotnych {#scoped-callback-delivery}

W systemach macOS i Linux `core.sys.signal.SignalRegistration.install(signal, handler)`
pozyskuje obserwację i zapisuje synchroniczną funkcję `fn()` w rejestracji typu `affine`.
Procedura obsługi może przechwytywać dane, które pozostają ważne przez czas życia rejestracji. Wywołaj
`dispatch_pending()` w wątku, który powinien uruchomić procedurę obsługi. Zwraca ono
`Result.Ok(true)` po jednym wywołaniu zwrotnym dla niepustej partii sygnałów lub
`Result.Ok(false)`, gdy obserwacja jest spokojna.

`registration.replace(handler)` zwraca rejestrację z nową funkcją zwrotną.
Nowa funkcja zwrotna otrzymuje wszelkie oczekujące powiadomienia. `close()` (lub usunięcie
rejestracji) przywraca poprzednią dyspozycję. Rejestracja zakresowa zapobiega zmianie jej dyspozycji przez
inne obserwacje oraz surowe operacje `ignore_signal` i `reset_signal`.
Gdy nie ma aktywnej obserwacji, `ignore_signal` instaluje akcję ignorowania systemu
operacyjnego, a `reset_signal` przywraca jego akcję domyślną. Obie odrzucają `Signal.Kill`
oraz `Signal.Stop`.

Samodzielna (freestanding) natywna aplikacja dla Linux AArch64 instalująca przechwytującą
procedurę obsługi zatrzymuje się obecnie na etapie linkowania. Jej ścieżki alokacji i wyjątków
odwołują się do funkcji pamięciowych i wejścia/wyjścia oraz do API pamięci lokalnej wątku (TLS) POSIX.
