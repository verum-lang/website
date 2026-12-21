---
sidebar_position: 9
title: Transport — Byte-Duplex-Protokoll
description: WeftTransport — abstraktes Byte-Duplex-Protokoll über List<Byte> mit abbruchbewussten Lesevorgängen, Phasenfristen und Blanket-Implementierung für TcpStream.
locale: "de"
canonicalId: "stdlib/net/weft/transport"
canonicalSha256: "9aa3516251634965"
slug: "/de/docs/stdlib/net/weft/transport"
---

# `core.net.weft.transport` {#core-net-weft-transport}

Infrastruktur, die es der HTTP/1.1-Verbindungspipeline ermöglicht, einheitlich
über einfaches TCP, TLS-umhülltes TCP und andere Byte-Duplex-Träger zu arbeiten.

Quelle: `core/net/weft/transport.vr`.

## `WeftTransport` — das Byte-Duplex-Protokoll {#wefttransport-the-byte-duplex-protocol}

```verum
public type WeftTransport is protocol {
    /// Peer-Adresse für Logging, Tracing und Zugriffslisten.
    fn peer_addr(&self) -> Result<SocketAddr, IoError>;

    /// Führt einen nicht-blockierenden Leseversuch aus. `Pending` lässt `buf`
    /// unverändert und fordert einen erneuten Poll an, damit Abbruch und
    /// Fristen zwischen den Versuchen beobachtbar bleiben.
    fn poll_transport_read(&mut self, cx: &mut Context, buf: &mut List<Byte>) -> Poll<Result<Int, IoError>>;

    /// Abbrechbarer Lesevorgang. Das äußere Result ist der Abbruchkanal;
    /// das innere Result ist das normale Leseergebnis. Die Verbindungs-
    /// pipeline steuert dies so, dass das Shutdown-Token des Listeners
    /// verfügbare Lesevorgänge in begrenzter Zeit erreicht.
    async fn read_cancellable(
        &mut self,
        buf: &mut List<Byte>,
        token: &CancellationToken,
    ) -> Result<Result<Int, IoError>, CancellationError>;

    /// Führt einen Schreibversuch aus und meldet die Anzahl akzeptierter Bytes.
    async fn write_async(&mut self, buf: &List<Byte>) -> Result<Int, IoError>;

    /// Übernimmt den Besitz eines Frames und meldet Erfolg, sobald alle Bytes geschrieben wurden.
    async fn write_frame(&mut self, bytes: List<Byte>) -> Result<(), IoError>;

    /// Schreibrichtung halb schließen. No-op zulässig für Transporte ohne
    /// sinnvolles Herunterfahren (vsock-Loopback, In-Memory-Mocks).
    async fn shutdown_write(&mut self) -> Result<(), IoError>;
};
```

Implementierer **müssen** bei `read_cancellable` abbruchbewusst sein — genau
dadurch erreicht das Shutdown-Token des Listeners verfügbare Lesevorgänge in
begrenzter Zeit.

`write_async` und `write_frame` **dürfen** einen Abbruch ignorieren — einmal
begonnene Antworten sollten zu Ende geschrieben werden. Die harte Stopp-Phase
des geordneten Herunterfahrens ist das Sicherheitsventil für blockierte
Schreibvorgänge.

## Phasenfristen und `WeftReadFuture` {#phase-deadlines-and-weftreadfuture}

Neben `WeftTransport` stellt `core.net.weft.transport` explizite,
fristbewusste und abbrechbare Polling-Primitive bereit:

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

`read_deadline(ms)` wandelt ein positives Millisekunden-Budget in einen
absoluten monotonen `Instant` um (`0` oder negative Werte liefern `Maybe.None`
und deaktivieren das Budget). Das Konstruieren eines `WeftReadFuture` über
`read_until` führt keine E/A aus. Bei jedem `poll` prüft es zuerst
`token.throw_if_cancelled()`, dann
`read_deadline_elapsed(deadline, Instant.now())` und ruft erst danach
`poll_transport_read` auf — ein Abbruch hat somit Vorrang, wenn er mit
Bereitschaft oder Fristablauf zusammenfällt. `transport_read_cancellable`
adaptiert `read_until` mit `Maybe.None` auf die verschachtelte Form
`Result<Result<Int, IoError>, CancellationError>`.

## Blanket-Implementierung für `TcpStream` {#blanket-impl-for-tcpstream}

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

Die von `core.net.tcp` getrennte Definition des Protokolls ermöglicht es
`TcpStream`, `WeftTransport` über eine Blanket-Implementierung anzunehmen,
während TLS-Adapter und eigene Transporte einen einheitlichen Bindungspunkt
erhalten.

## Weitere Implementierer {#other-implementors}

| Typ | Modul | Hinweise |
|---|---|---|
| `TcpStream` | `core.net.tcp` | Blanket-Implementierung in `core.net.weft.transport`. |
| `TlsTransport` | `core.net.weft.tls` | Stellt HTTP- und WebSocket-Runnern einen aufgebauten `TlsStream` bereit. |
| Eigene / Mock-Transporte | Anwendungs- oder Testcode | Jeder Typ, der `WeftTransport` implementiert (etwa eine In-Memory-Pipe für Tests), funktioniert mit `serve_http1` und `WsSession`. |

Implementierungen von `WeftTransport` für Unix-Domain-Sockets (`UnixStream`),
vsock und bidirektionale QUIC-Streams sind in `core.net.weft` nicht enthalten.

## Byte-typisierte Puffer {#byte-typed-buffers}

`WeftTransport` reicht `List<Byte>` durchgängig über `poll_transport_read`,
`read_cancellable`, `write_async` und `write_frame` weiter und entspricht damit
unmittelbar `AsyncRead` und `AsyncWrite` ohne Elementkonvertierung pro `await`.

## Abbruchvertrag {#cancellation-contract}

In `read_cancellable` transportiert das äußere `Result<_, CancellationError>`
den Abbruch: Löst das Token aus, gibt `WeftReadFuture.poll`
`WeftReadError.Cancelled(reason)` zurück und `transport_read_cancellable`
bildet dies auf `Result.Err(reason)` ab. Das innere `Result<Int, IoError>`
transportiert das reguläre Leseergebnis: gelesene Bytes oder einen I/O-Fehler,
wobei `0` EOF / sauberes Schließen anzeigt.

Zwischen ausstehenden Polls weckt `WeftReadFuture` den `Waker` des Aufrufers,
sodass Abbruch und Phasenfristen beim kooperativen Polling auch dann
beobachtbar bleiben, wenn kein Bereitschaftsereignis des Transports eintrifft;
dieses kooperative erneute Pollen ist kein geparktes Reaktor-Aufwecken und
garantiert keine bestimmte Aufwecklatenz.

`write_async` und `write_frame` stellen keinen äußeren Abbruchkanal bereit —
hat die Laufzeit einmal einen Puffer an den Kernel übergeben, wäre das
Zurückziehen von Race-Conditions betroffen. Muss ein Schreibvorgang beim harten
Herunterfahren unterbrochen werden, ruft der Listener `shutdown_write` auf, um
den Socket halb zu schließen, sodass nachfolgende Schreibvorgänge fehlschlagen
und der Verbindungs-Task enden kann.

## Status {#status}

- **Implementierung**: `WeftTransport`-Protokoll, Hilfsfunktionen `WeftReadFuture` / `read_until` / `read_deadline`, Blanket-Implementierung für `TcpStream` sowie der `TlsTransport`-Adapter.
- **Einschränkungen**: Eingebaute `WeftTransport`-Adapter für Unix-Domain-Sockets, vsock und bidirektionale QUIC-Streams sind nicht verfügbar; `WeftReadFuture` stützt sich auf kooperatives erneutes Pollen statt auf Reaktor-Parken.

## Weiterführende Dokumentation {#related-documentation}

- [Connection — HTTP/1.1-Pipeline](./connection)
- [TLS](../tls/)
- [Listener](./listener)
