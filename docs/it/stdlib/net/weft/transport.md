---
sidebar_position: 9
title: "Transport — protocollo byte-duplex"
description: "WeftTransport — protocollo byte-duplex astratto su List<Byte> con letture sensibili alla cancellazione, scadenze di fase e implementazione blanket per TcpStream."
locale: "it"
canonicalId: "stdlib/net/weft/transport"
canonicalSha256: "9aa3516251634965"
slug: "/it/docs/stdlib/net/weft/transport"
---

# `core.net.weft.transport` {#core-net-weft-transport}

Infrastruttura che consente alla pipeline di connessione HTTP/1.1 di funzionare
uniformemente su TCP semplice, TCP avvolto in TLS e altri vettori byte-duplex.

Sorgente: `core/net/weft/transport.vr`.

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

    /// Assume la proprietà di un frame e restituisce successo una volta scritto ogni byte.
    async fn write_frame(&mut self, bytes: List<Byte>) -> Result<(), IoError>;

    /// Semi-chiusura in direzione di scrittura. È consentito un no-op per trasporti
    /// privi di un arresto significativo (loopback vsock, mock in memoria).
    async fn shutdown_write(&mut self) -> Result<(), IoError>;
};
```

Chi implementa questo protocollo **deve** essere sensibile alla cancellazione su `read_cancellable` —
questo è ciò che permette al token di arresto del listener di raggiungere le letture
disponibili in tempo limitato.

`write_async` e `write_frame` **possono** ignorare la cancellazione — le risposte dovrebbero
terminare la scrittura una volta avviate. La fase di arresto forzato (hard-stop) dello
spegnimento graduale costituisce la valvola di sicurezza per le scritture bloccate.

## Scadenze di fase e `WeftReadFuture` {#phase-deadlines-and-weftreadfuture}

Accanto a `WeftTransport`, `core.net.weft.transport` fornisce primitive di polling
cancellabili esplicitamente consapevoli delle scadenze:

```verum
public type WeftReadError is
    | Io(IoError)
    | Cancelled(CancellationError)
    | TimedOut;

public fn read_deadline(ms: Int) -> Maybe<Instant>;
public fn read_deadline_elapsed(deadline: Maybe<Instant>, now: Instant) -> Bool;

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

`read_deadline(ms)` converte un budget positivo in millisecondi in un `Instant`
monotonico assoluto (`0` o valori negativi restituiscono `Maybe.None`, disabilitando il
budget). La costruzione di `WeftReadFuture` tramite `read_until` non esegue alcun I/O. Ad
ogni `poll`, controlla prima `token.throw_if_cancelled()`, poi
`read_deadline_elapsed(deadline, Instant.now())`, e solo allora invoca
`poll_transport_read` — pertanto la cancellazione ha la precedenza se coincide con
la disponibilità o con la scadenza del termine. `transport_read_cancellable` adatta `read_until`
con `Maybe.None` alla forma annidata `Result<Result<Int, IoError>, CancellationError>`.

## Implementazione blanket per `TcpStream` {#blanket-impl-for-tcpstream}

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

Definire il protocollo separatamente da `core.net.tcp` consente a `TcpStream` di adottare
`WeftTransport` tramite un'implementazione blanket, offrendo al contempo agli adattatori TLS
e ai trasporti personalizzati un unico punto di collegamento.

## Altri implementatori {#other-implementors}

| Tipo | Modulo | Note |
|---|---|---|
| `TcpStream` | `core.net.tcp` | Implementazione blanket in `core.net.weft.transport`. |
| `TlsTransport` | `core.net.weft.tls` | Espone uno `TlsStream` stabilito ai runner HTTP e WebSocket. |
| Trasporti personalizzati / mock | Codice utente o di test | Qualsiasi tipo che implementi `WeftTransport` (come una pipe in memoria per i test) funziona con `serve_http1` e `WsSession`. |

Le implementazioni di `WeftTransport` per socket di dominio Unix (`UnixStream`), vsock e
stream bidirezionali QUIC non sono incluse in `core.net.weft`.

## Buffer tipizzati a byte {#byte-typed-buffers}

`WeftTransport` passa `List<Byte>` end-to-end attraverso `poll_transport_read`,
`read_cancellable`, `write_async` e `write_frame`, corrispondendo direttamente ad `AsyncRead` e
`AsyncWrite` senza alcuna conversione di elementi ad ogni await.

## Contratto di cancellazione {#cancellation-contract}

In `read_cancellable`, il `Result<_, CancellationError>` esterno trasporta la
cancellazione: quando il token viene attivato, `WeftReadFuture.poll` restituisce
`WeftReadError.Cancelled(reason)` e `transport_read_cancellable` lo mappa su
`Result.Err(reason)`. Il `Result<Int, IoError>` interno trasporta il normale
esito della lettura: byte letti o un errore di I/O, con `0` che indica EOF / chiusura
pulita.

Tra un poll in sospeso e il successivo, `WeftReadFuture` risveglia il `Waker` del chiamante
affinché la cancellazione e le scadenze di fase rimangano osservabili sotto polling cooperativo
anche qualora non arrivi un evento di disponibilità del trasporto; questo nuovo polling
cooperativo non è un risveglio del reattore parcheggiato e non garantisce una particolare
latenza di risveglio.

`write_async` e `write_frame` non espongono un canale di cancellazione esterno —
una volta che il runtime consegna un buffer al kernel, ritirarlo comporta una race condition.
Quando una scrittura deve essere interrotta durante un arresto forzato, il listener chiama
`shutdown_write` per eseguire la semi-chiusura del socket in modo che le scritture
successive falliscano e il task di connessione possa terminare.

## Stato {#status}

- **Implementazione**: protocollo `WeftTransport`, helper `WeftReadFuture` / `read_until` / `read_deadline`, implementazione blanket per `TcpStream` e adattatore `TlsTransport`.
- **Limitazioni**: gli adattatori integrati di `WeftTransport` per socket di dominio Unix, vsock e stream bidirezionali QUIC non sono disponibili; `WeftReadFuture` si affida al nuovo polling cooperativo anziché al parcheggio sul reattore.

## Documentazione correlata {#related-documentation}

- [Connection — pipeline HTTP/1.1](./connection)
- [TLS](../tls/)
- [Listener](./listener)
