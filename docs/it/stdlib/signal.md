---
title: signal
description: Sottoscrizione ai segnali di processo su Linux e macOS
status: partial
locale: "it"
canonicalId: "stdlib/signal"
canonicalSha256: "815ca6cc3481298b"
slug: "/it/docs/stdlib/signal"
---

# `core.signal` {#core-signal}

Su Linux e macOS, usare `core.signal` per attendere un segnale di processo o per mantenere aperta una sottoscrizione attraverso più consegne. I nomi dei segnali provengono da `core.sys.signal.Signal`.

## Attendere un singolo segnale {#wait-for-one-signal}

| Funzione | Risultato in caso di successo |
| --- | --- |
| `ctrl_c()` | `()` dopo `Signal.Int` |
| `terminate()` | `()` dopo `Signal.Term` |
| `hup()` | `()` dopo `Signal.Hup` |
| `shutdown_signals()` | Il primo `Signal.Int`, `Signal.Term` o `Signal.Hup` osservato |
| `wait_for(signals)` | Un segnale dalla slice fornita |

Ogni funzione è asincrona e restituisce un `Result` con tipo di errore `SignalStreamError` (`Result<(), SignalStreamError>` per `ctrl_c`, `terminate` e `hup`; `Result<Signal, SignalStreamError>` per `shutdown_signals` e `wait_for`). `wait_for` restituisce `SignalStreamError.EmptySubscription` per una slice vuota.

## Mantenere aperta una sottoscrizione {#keep-a-subscription-open}

`signal_stream(signals)` registra i segnali richiesti e restituisce `Result<SignalStream, SignalStreamError>`. Un'applicazione da terminale può sottoscriversi una sola volta alle variazioni della dimensione della finestra e mantenere lo stream accanto agli altri input.

```verum
mount core.signal.{signal_stream, SignalStream, SignalStreamError};
mount core.sys.signal.Signal;

fn window_changes() -> Result<SignalStream, SignalStreamError> {
    let signals = [Signal.Winch];
    signal_stream(&signals)
}
```

- `stream.try_next()` restituisce `Result.Ok(Maybe.Some(signal))` per una notifica pendente oppure `Result.Ok(Maybe.None)` quando non ce ne sono. Acquisisce il lock del registro e ritorna senza attendere una consegna.
- `stream.next().await` restituisce `Maybe.Some(Result.Ok(signal))` alla consegna e `Maybe.Some(Result.Err(error))` in caso di errore di polling. Uno stream vuoto restituisce immediatamente `Maybe.None`. Uno stream attivo ripete il polling dopo un'attesa asincrona di 20 ms quando non c'è nulla in sospeso.
- `SignalStream` implementa `AsyncIterator` con tipo di elemento `Result<Signal, SignalStreamError>`.

Ogni sottoscrizione parte dallo stato di consegna corrente. Due sottoscrizioni sovrapposte possono entrambe osservare una consegna successiva, e il polling su una lascia disponibile la notifica dell'altra. Ripetere un segnale nell'input crea una sola sottoscrizione a quel segnale. Più consegne possono coalescere in una sola notifica.

## Registrazione ed errori {#registration-and-errors}

Il processo mantiene ciascun watch del kernel per tutta la sua durata, anche dopo il drop dei singoli stream. Coordinare eventuali modifiche dirette alla disposizione dello stesso segnale con tale proprietario. Se la registrazione di un insieme fallisce a metà, le registrazioni già riuscite rimangono di proprietà del processo.

`SignalStreamError.Uncatchable(signal)` identifica `Signal.Kill` o `Signal.Stop`. `SignalStreamError.OperatingSystem(signal, error)` preserva un errore di piattaforma derivante dalla registrazione o dal polling del watch. `SignalStreamError.Poisoned` segnala un lock del registro corrotto (poisoned). `SignalStreamError.SequenceExhausted(signal)` segnala l'esaurimento della sequenza di notifiche per quel segnale.

## Callback automatiche {#automatic-callbacks}

Su macOS e Linux, `core.sys.signal.on_signal(signal, handler)` registra una
`fn()` sincrona senza catture. Un worker del runtime riceve le notifiche del
sistema operativo e invoca la callback corrente. Il processo può ricevere più
istanze di un segnale prima che il worker venga eseguito. La callback viene
eseguita una volta per quel batch. Una registrazione successiva sostituisce la
callback per le consegne future.

`raise_signal` può ritornare prima che il worker invochi la callback. Un
chiamante che debba osservare il completamento può attendere un contatore
atomico o un `core.sys.signal.SignalFlag` (`set()`, `clear()`, `take()`,
`is_set()`) aggiornato dall'handler.

`core.shell.signal.SignalGuard.install(signal, handler)` associa la callback
a una guardia. Il rilascio della guardia corrente ripristina la disposizione
precedente del sistema operativo. Il rilascio di una guardia più vecchia lascia
attiva la sua sostituta. Una callback che cattura dati restituisce
`SignalError.RequiresOwnedRegistration(signal)` da `on_signal`. Usare una
registrazione con ambito (scoped) per controllare dove e quando viene eseguita
tale callback.

## Consegna scoped delle callback {#scoped-callback-delivery}

Su macOS e Linux, `core.sys.signal.SignalRegistration.install(signal, handler)`
acquisisce un watch e memorizza una `fn()` sincrona in una registrazione
`affine`. L'handler può catturare dati che restano validi per la durata della
registrazione. Chiamare `dispatch_pending()` sul thread che deve eseguire
l'handler. Restituisce `Result.Ok(true)` dopo una callback per un batch non
vuoto di segnali, oppure `Result.Ok(false)` quando il watch è inattivo.

`registration.replace(handler)` restituisce la registrazione con la nuova
callback. La nuova callback riceve eventuali notifiche pendenti. `close()`
(o il drop della registrazione) ripristina la disposizione precedente. Una
registrazione con ambito impedisce ad altri watch e alle operazioni raw
`ignore_signal` e `reset_signal` di modificarne la disposizione.
In assenza di un watch attivo, `ignore_signal` installa l'azione di ignore del
sistema operativo e `reset_signal` ripristina l'azione predefinita. Entrambe
rifiutano `Signal.Kill` e `Signal.Stop`.

Un'applicazione nativa freestanding per Linux AArch64 che installa un handler
con cattura si arresta attualmente in fase di collegamento (link). I suoi
percorsi di allocazione ed eccezione fanno riferimento a funzioni di memoria e
I/O e all'API POSIX per lo storage thread-local.
