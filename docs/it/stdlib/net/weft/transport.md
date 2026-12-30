---
sidebar_position: 9
title: "Transport — protocollo byte-duplex"
description: "WeftTransport — protocollo byte-duplex astratto su List<Byte> con letture sensibili alla cancellazione, scadenze di fase e implementazione concreta per TcpStream."
status: partial
status_detail: "core-tests/net/weft/transport passa sotto l'interprete coprendo read_deadline, la semantica ai limiti di read_deadline_elapsed e la formattazione di WeftReadError; l'I/O di WeftTransport su socket reali e la parità AOT nativa richiedono una validazione separata."
locale: "it"
canonicalId: "stdlib/net/weft/transport"
canonicalSha256: "ef30631607e4ed63"
slug: "/it/docs/stdlib/net/weft/transport"
---

# `core.net.weft.transport` {#core-net-weft-transport}

Infrastruttura che consente alla pipeline di connessione HTTP/1.1 di funzionare uniformemente su TCP semplice, TCP avvolto in TLS e altri vettori byte-duplex.

Sorgente: `core/net/weft/transport.vr`.

## Avvio rapido {#quick-start}

Calcolare una scadenza di fase opzionale con `read_deadline` e verificare se è trascorsa rispetto a `Instant.now()`:

```verum
mount core.net.weft.transport.{read_deadline, read_deadline_elapsed};
mount core.time.instant.{Instant};

fn main() {
    let no_deadline = read_deadline(0);
    assert(no_deadline.is_none());
    let deadline = read_deadline(5_000);
    assert(deadline.is_some());
    assert(!read_deadline_elapsed(deadline, Instant.now()));
    print("weft transport deadline ok\n");
}
```

## `WeftTransport` — il protocollo byte-duplex {#wefttransport-the-byte-duplex-protocol}

```verum
public type WeftTransport is protocol {
    /// Indirizzo del peer per logging, tracing e liste di controllo accessi.
    fn peer_addr(&self) -> Result<SocketAddr, IoError>;

    /// Esegue un tentativo di lettura non bloccante. Pending lascia `buf`
    /// invariato e richiede un altro poll in modo che cancellazione e scadenze
    /// restino osservabili tra un tentativo e l'altro.
    fn poll_transport_read(&mut self, cx: &mut Context, buf: &mut List<Byte>) -> Poll<Result<Int, IoError>>;

    /// Lettura cancellabile. Il Result esterno è il canale di cancellazione;
    /// il Result interno è il normale esito della lettura. La pipeline di connessione
    /// la guida affinché il token di arresto del listener possa
    /// raggiungere le letture disponibili in tempo limitato.
    async fn read_cancellable(
        &mut self,
        buf: &mut List<Byte>,
        token: &CancellationToken,
    ) -> Result<Result<Int, IoError>, CancellationError>;

    /// Esegue un tentativo di scrittura e riporta il numero di byte accettati.
    async fn write_async(&mut self, buf: &List<Byte>) -> Result<Int, IoError>;

    /// Assume l'ownership di un frame e restituisce successo una volta scritti tutti i byte.
    async fn write_frame(&mut self, bytes: List<Byte>) -> Result<(), IoError>;

    /// Semichiusura della direzione di scrittura. No-op consentito per i trasporti
    /// privi di un arresto significativo (loopback vsock, mock in memoria).
    async fn shutdown_write(&mut self) -> Result<(), IoError>;
};
```

Chi implementa il protocollo **deve** gestire la cancellazione in `read_cancellable` — è ciò che consente al token di arresto del listener di raggiungere le letture disponibili in tempo limitato.

`write_async` e `write_frame` **possono** ignorare la cancellazione — le risposte dovrebbero completare la scrittura una volta avviate. La fase di arresto forzato dello shutdown ordinato funge da valvola di sicurezza per le scritture bloccate.

## Scadenze di fase e `WeftReadFuture` {#phase-deadlines-and-weftreadfuture}

Accanto a `WeftTransport`, `core.net.weft.transport` fornisce primitive esplicite di polling cancellabili e sensibili alle scadenze:

```verum
// Implementa `Display` e `Debug`.
public type WeftReadError is
    | Io(IoError)
    | Cancelled(CancellationError)
    | TimedOut;

public fn read_deadline(ms: Int) -> Maybe<Instant>;
public fn read_deadline_elapsed(deadline: Maybe<Instant>, now: Instant) -> Bool;

// Tutti e quattro i campi sono privati; costruire tramite `read_until(...)`.
// Implementa `Future<Output = Result<Int, WeftReadError>>`.
public type WeftReadFuture<T: WeftTransport> is {
    stream: &mut T,
    buf: &mut List<Byte>,
    token: &CancellationToken,
    deadline: Maybe<Instant>,
};

public fn read_until<T: WeftTransport>(
    stream: &mut T,
    buf: &mut List<Byte>,
    token: &CancellationToken,
    deadline: Maybe<Instant>,
) -> WeftReadFuture<T>;

public async fn transport_read_cancellable<T: WeftTransport>(
    stream: &mut T,
    buf: &mut List<Byte>,
    token: &CancellationToken,
) -> Result<Result<Int, IoError>, CancellationError>;
```

`read_deadline(ms)` converte un budget positivo in millisecondi in un `Instant` monotono assoluto (`0` o valori negativi restituiscono `Maybe.None`, disabilitando il budget). Costruire `WeftReadFuture` tramite `read_until` non esegue alcun I/O. A ogni `poll`, controlla prima `token.throw_if_cancelled()`, poi `read_deadline_elapsed(deadline, Instant.now())` e solo allora invoca `poll_transport_read` — così la cancellazione ha la precedenza se coincide con la disponibilità dei dati o la scadenza. `transport_read_cancellable` adatta `read_until` con `Maybe.None` alla forma annidata `Result<Result<Int, IoError>, CancellationError>`.

## Implementazione per `TcpStream` {#blanket-impl-for-tcpstream}

```verum
mount core.net.tcp.{TcpStream, Shutdown};

implement WeftTransport for TcpStream {
    fn peer_addr(&self) -> Result<SocketAddr, IoError> {
        self.peer_addr()
    }

    fn poll_transport_read(&mut self, cx: &mut Context, buf: &mut List<Byte>) -> Poll<Result<Int, IoError>> {
        self.poll_read(cx, buf)
    }

    async fn read_cancellable(
        &mut self,
        buf: &mut List<Byte>,
        token: &CancellationToken,
    ) -> Result<Result<Int, IoError>, CancellationError> {
        transport_read_cancellable(self, buf, token).await
    }

    async fn write_async(&mut self, buf: &List<Byte>) -> Result<Int, IoError> {
        self.write_async(buf).await
    }

    async fn write_frame(&mut self, bytes: List<Byte>) -> Result<(), IoError> {
        self.write_all_bytes(bytes.as_slice()).await
    }

    async fn shutdown_write(&mut self) -> Result<(), IoError> {
        self.shutdown(Shutdown.Write)
    }
}
```

Definire il protocollo separatamente da `core.net.tcp` consente a `TcpStream` di adottare `WeftTransport` tramite un'implementazione concreta, offrendo al contempo agli adattatori TLS e ai trasporti personalizzati un unico punto di collegamento.

## Altre implementazioni {#other-implementors}

| Tipo | Modulo | Note |
|---|---|---|
| `TcpStream` | `core.net.tcp` | Implementazione concreta in `core.net.weft.transport`. |
| `TlsTransport` | `core.net.weft.tls` | Espone uno `TlsStream` stabilito ai runner HTTP e WebSocket. |
| Trasporti personalizzati / mock | Codice utente o di test | Qualsiasi tipo che implementa `WeftTransport` (come una pipe in memoria per i test) funziona con `serve_http1` e `WsSession`. |

Le implementazioni di `WeftTransport` per socket Unix-domain (`UnixStream`), vsock e stream bidirezionali QUIC non sono incluse in `core.net.weft`.

## Buffer tipizzati a byte {#byte-typed-buffers}

`WeftTransport` passa `List<Byte>` end-to-end attraverso `poll_transport_read`, `read_cancellable`, `write_async` e `write_frame`, corrispondendo direttamente ad `AsyncRead` e `AsyncWrite` senza alcuna conversione per elemento a ogni `await`.

## Contratto di cancellazione {#cancellation-contract}

In `read_cancellable`, il `Result<_, CancellationError>` esterno trasporta la cancellazione: quando il token si attiva, `WeftReadFuture.poll` restituisce `Poll.Ready(Result.Err(WeftReadError.Cancelled(reason)))` e `transport_read_cancellable` lo mappa in `Result.Err(reason)`. Il `Result<Int, IoError>` interno trasporta l'esito normale della lettura: byte letti o un errore di I/O, dove `0` indica EOF / chiusura pulita.

Tra un poll pendente e il successivo, `WeftReadFuture` risveglia il `Waker` del chiamante in modo che la cancellazione e le scadenze di fase restino osservabili sotto polling cooperativo anche se non arriva un evento di prontezza del trasporto; questo ri-polling cooperativo non è un risveglio parcheggiato del reattore e non garantisce una latenza di risveglio determinata.

`write_async` e `write_frame` non espongono un canale di cancellazione esterno — una volta che il runtime consegna un buffer al kernel, ritirarlo comporta condizioni di gara. Quando una scrittura deve essere interrotta durante uno shutdown forzato, il listener chiama `shutdown_write` per semichiudere il socket in modo che le scritture successive falliscano e il task di connessione possa terminare.

## Limitazioni note {#known-limitations}

- Gli adattatori `WeftTransport` integrati per socket Unix-domain, vsock e stream bidirezionali QUIC non sono inclusi in `core.net.weft`.
- `WeftReadFuture` si affida al ri-polling cooperativo anziché a risvegli parcheggiati del reattore quando verifica scadenze e cancellazione tra letture pendenti.

## Documentazione correlata {#related-documentation}

- [Connection — pipeline HTTP/1.1](./connection)
- [TLS](../tls/)
- [Listener](./listener)
