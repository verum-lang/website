---
sidebar_position: 9
title: "Transport — Byte-Duplex-Protokoll"
description: "WeftTransport — abstraktes Byte-Duplex-Protokoll über List<Byte> mit abbruchbewussten Lesevorgängen, Phasenfristen und konkreter Implementierung für TcpStream."
status: partial
status_detail: "core-tests/net/weft/transport besteht unter dem Interpreter und deckt read_deadline, die Grenzsemantik von read_deadline_elapsed sowie die Formatierung von WeftReadError ab; Live-Socket-E/A über WeftTransport und native AOT-Parität erfordern eine gesonderte Validierung."
locale: "de"
canonicalId: "stdlib/net/weft/transport"
canonicalSha256: "ef30631607e4ed63"
slug: "/de/docs/stdlib/net/weft/transport"
---

# `core.net.weft.transport` {#core-net-weft-transport}

Infrastruktur, die es der HTTP/1.1-Verbindungspipeline ermöglicht, einheitlich
über einfaches TCP, TLS-umhülltes TCP und andere Byte-Duplex-Träger zu arbeiten.

Quelle: `core/net/weft/transport.vr`.

## Schnellstart {#quick-start}

Berechnen Sie mit `read_deadline` eine optionale Phasenfrist und prüfen Sie gegen `Instant.now()`, ob sie abgelaufen ist:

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

## `WeftTransport` — das Byte-Duplex-Protokoll {#wefttransport-the-byte-duplex-protocol}

```verum
public type WeftTransport is protocol {
    /// Peer-Adresse für Logging, Tracing und Zugriffslisten.
    fn peer_addr(&self) -> Result<SocketAddr, IoError>;

    /// Führt einen nicht-blockierenden Leseversuch aus. Pending lässt `buf`
    /// unverändert und fordert einen weiteren Poll an, sodass Abbruch und Fristen
    /// zwischen Versuchen beobachtbar bleiben.
    fn poll_transport_read(&mut self, cx: &mut Context, buf: &mut List<Byte>) -> Poll<Result<Int, IoError>>;

    /// Abbruchbewusstes Lesen. Das äußere Result ist der Abbruchkanal;
    /// das innere Result ist das reguläre Leseergebnis. Die Verbindungspipeline
    /// treibt dies an, sodass das Shutdown-Token des Listeners verfügbare
    /// Lesevorgänge in begrenzter Zeit erreichen kann.
    async fn read_cancellable(
        &mut self,
        buf: &mut List<Byte>,
        token: &CancellationToken,
    ) -> Result<Result<Int, IoError>, CancellationError>;

    /// Führt einen Schreibversuch aus und meldet die Anzahl akzeptierter Bytes.
    async fn write_async(&mut self, buf: &List<Byte>) -> Result<Int, IoError>;

    /// Übernimmt den Besitz an einem Frame und liefert Erfolg, sobald jedes Byte geschrieben wurde.
    async fn write_frame(&mut self, bytes: List<Byte>) -> Result<(), IoError>;

    /// Schließt die Schreibrichtung halbseitig. No-op zulässig für Transporte
    /// ohne sinnvolles Shutdown (vsock-Loopback, In-Memory-Mocks).
    async fn shutdown_write(&mut self) -> Result<(), IoError>;
};
```

Implementierer **müssen** bei `read_cancellable` abbruchbewusst sein —
dadurch erreicht das Shutdown-Token des Listeners verfügbare Lesevorgänge in
begrenzter Zeit.

`write_async` und `write_frame` **dürfen** einen Abbruch ignorieren — begonnene
Antworten sollten zu Ende geschrieben werden. Die Hard-Stop-Phase des
Graceful Shutdown bildet das Sicherheitsventil für feststeckende Schreibvorgänge.

## Phasenfristen und `WeftReadFuture` {#phase-deadlines-and-weftreadfuture}

Neben `WeftTransport` stellt `core.net.weft.transport` explizite
fristenbewusste, abbrechbare Polling-Primitive bereit:

```verum
// Implementiert `Display` und `Debug`.
public type WeftReadError is
    | Io(IoError)
    | Cancelled(CancellationError)
    | TimedOut;

public fn read_deadline(ms: Int) -> Maybe<Instant>;
public fn read_deadline_elapsed(deadline: Maybe<Instant>, now: Instant) -> Bool;

// Alle vier Felder sind privat; Konstruktion über `read_until(...)`.
// Implementiert `Future<Output = Result<Int, WeftReadError>>`.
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
absoluten monotonen `Instant` um (`0` oder negative Werte geben `Maybe.None`
zurück und deaktivieren damit das Budget). Die Konstruktion von
`WeftReadFuture` über `read_until` führt noch keine E/A aus. Bei jedem `poll`
prüft es zuerst `token.throw_if_cancelled()`, danach
`read_deadline_elapsed(deadline, Instant.now())` und ruft erst dann
`poll_transport_read` auf — sodass ein Abbruch Vorrang hat, wenn er mit
Bereitschaft oder dem Ablauf der Frist zusammenfällt. `transport_read_cancellable`
passt `read_until` mit `Maybe.None` an die verschachtelte Form
`Result<Result<Int, IoError>, CancellationError>` an.

## Implementierung für `TcpStream` {#blanket-impl-for-tcpstream}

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

Die getrennte Definition des Protokolls von `core.net.tcp` erlaubt es
`TcpStream`, `WeftTransport` über eine konkrete Implementierung zu übernehmen,
und gibt zugleich TLS-Adaptern und benutzerdefinierten Transporten einen
einheitlichen Anknüpfungspunkt.

## Weitere Implementierer {#other-implementors}

| Typ | Modul | Hinweise |
|---|---|---|
| `TcpStream` | `core.net.tcp` | Konkrete Implementierung in `core.net.weft.transport`. |
| `TlsTransport` | `core.net.weft.tls` | Stellt HTTP- und WebSocket-Runnern einen etablierten `TlsStream` bereit. |
| Benutzerdefinierte / Mock-Transporte | Benutzer- oder Testcode | Jeder Typ, der `WeftTransport` implementiert (etwa eine In-Memory-Pipe für Tests), arbeitet mit `serve_http1` und `WsSession` zusammen. |

Implementierungen von `WeftTransport` für Unix-Domain-Sockets (`UnixStream`),
vsock und bidirektionale QUIC-Streams sind in `core.net.weft` nicht enthalten.

## Byte-typisierte Puffer {#byte-typed-buffers}

`WeftTransport` reicht `List<Byte>` durchgängig über `poll_transport_read`,
`read_cancellable`, `write_async` und `write_frame` weiter und stimmt direkt
mit `AsyncRead` und `AsyncWrite` ohne Elementkonvertierung pro Await überein.

## Abbruchvertrag {#cancellation-contract}

Bei `read_cancellable` trägt das äußere `Result<_, CancellationError>` den
Abbruch: Löst das Token aus, gibt `WeftReadFuture.poll`
`Poll.Ready(Result.Err(WeftReadError.Cancelled(reason)))` zurück, und
`transport_read_cancellable` bildet dies auf `Result.Err(reason)` ab. Das innere `Result<Int, IoError>`
trägt das reguläre Leseergebnis: gelesene Bytes oder einen E/A-Fehler, wobei `0`
EOF bzw. ein sauberes Schließen anzeigt.

Zwischen wartenden Polls weckt `WeftReadFuture` den `Waker` des Aufrufers,
sodass Abbruch und Phasenfristen unter kooperativem Polling beobachtbar bleiben,
selbst wenn kein Transport-Bereitschaftsereignis eintrifft; dieses kooperative
Re-Polling ist kein geparkter Reaktor-Wakeup und garantiert keine bestimmte
Aufwachlatenz.

`write_async` und `write_frame` legen keinen äußeren Abbruchkanal offen —
sobald die Laufzeit einen Puffer an den Kernel übergeben hat, wäre ein
Zurückziehen mit Wettlaufsituationen behaftet. Muss ein Schreibvorgang während
eines harten Shutdowns unterbrochen werden, ruft der Listener `shutdown_write`
auf, um den Socket halbseitig zu schließen, sodass nachfolgende Schreibvorgänge
fehlschlagen und der Verbindungs-Task enden kann.

## Bekannte Einschränkungen {#known-limitations}

- Eingebaute `WeftTransport`-Adapter für Unix-Domain-Sockets, vsock und bidirektionale QUIC-Streams sind in `core.net.weft` nicht enthalten.
- `WeftReadFuture` stützt sich beim Prüfen von Fristen und Abbruch zwischen wartenden Lesevorgängen auf kooperatives Re-Polling statt auf geparkte Reaktor-Wakeups.

## Verwandte Dokumentation {#related-documentation}

- [Verbindung — HTTP/1.1-Pipeline](./connection)
- [TLS](../tls/)
- [Listener](./listener)
