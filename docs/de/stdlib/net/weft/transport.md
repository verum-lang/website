---
sidebar_position: 9
title: Transport — Byte-Duplex-Protokoll
description: WeftTransport — abstrakter Byte-Duplex mit abbrechbarem Lesevorgang, Blanket-Implementierung für TcpStream, Grundlage für einfaches TCP, TLS, UDS, vsock und künftige bidirektionale QUIC-Stream-Träger.
locale: "de"
canonicalId: "stdlib/net/weft/transport"
canonicalSha256: "42134df461ee5f7d"
slug: "/de/docs/stdlib/net/weft/transport"
---

# `core.net.weft.transport` {#core-net-weft-transport}

Infrastruktur, die es der HTTP/1.1-Verbindungspipeline ermöglicht, einheitlich
über einfaches TCP, TLS-umhülltes TCP, Unix-Domain-Sockets und (künftig)
bidirektionale QUIC-Streams zu arbeiten.

Quelle: `core/net/weft/transport.vr`.

## `WeftTransport` — das Byte-Duplex-Protokoll {#wefttransport-the-byte-duplex-protocol}

```verum
public type WeftTransport is protocol {
    /// Peer-Adresse für Logging, Tracing und Zugriffslisten.
    fn peer_addr(&self) -> Result<SocketAddr, IoError>;

    /// Führt einen nicht-blockierenden Leseversuch aus. `Pending` muss `buf`
    /// unverändert lassen und einen erneuten Poll anfordern, damit Abbruch und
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

    /// Schreibvorgang — darf partiell sein; die Verbindungspipeline
    /// wiederholt, bis `buf` vollständig geleert ist.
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

`write_async` **darf** einen Abbruch ignorieren — einmal begonnene Antworten
sollten stets zu Ende geschrieben werden. Die harte Stopp-Phase des geordneten
Herunterfahrens ist das Sicherheitsventil für blockierte Schreibvorgänge.

## Blanket-Implementierung für `TcpStream` {#blanket-impl-for-tcpstream}

```verum
mount core.net.tcp.{TcpStream, Shutdown};

implement WeftTransport for TcpStream {
    fn peer_addr(&self) -> Result<SocketAddr, IoError> {
        TcpStream.peer_addr(self)
    }

    async fn read_cancellable(
        &mut self,
        buf: &mut List<Byte>,
        token: &CancellationToken,
    ) -> Result<Result<Int, IoError>, CancellationError> {
        TcpStream.read_cancellable(self, buf, token).await
    }

    async fn write_async(&mut self, buf: &List<Byte>) -> Result<Int, IoError> {
        TcpStream.write_async(self, buf).await
    }

    async fn shutdown_write(&mut self) -> Result<(), IoError> {
        TcpStream.shutdown(self, Shutdown.Write)
    }
}
```

`TcpStream` stellt die hier erwarteten Methoden bereits bereit — die separate
Definition des Protokolls erlaubt eine Blanket-Implementierung, ohne das
zugrunde liegende TCP-Modul anzufassen, und schafft einen einheitlichen
Bindungspunkt für TLS-, UDS-, vsock- und bidirektionale QUIC-Stream-Adapter.

## Weitere Implementierer {#other-implementors}

| Typ | Modul | Hinweise |
|---|---|---|
| `TcpStream` | `core.net.tcp` | Blanket-Implementierung, diese Datei. |
| `TlsTransport` | `core.net.weft.tls` | Stellt dem HTTP-Runner einen aufgebauten `TlsStream` bereit. |
| `UnixStream` | `core.net.unix` | UDS — Blanket-Implementierung im Unix-Modul. |
| `VsockStream` | (geplant) | vsock für VM-Host-Sonderfälle. |
| `QuicBidiStream` | (geplant) | Ein bidirektionaler QUIC-Stream als Transport. |
| `MemPipe` | Tests | In-Memory-Transport für Unit-Tests. |

## Warum `List<Int>`-Puffer? {#why-list-buffers}

Die bestehende Socket-Schicht der Stdlib marshallt Bytes über `List<Int>`
(siehe `core.net.tcp`). Das Transport-Protokoll behält diese Form bei, um eine
disruptive Überarbeitung der gesamten Stdlib zu vermeiden. Eine künftige
Migration auf `List<Byte>` (Optimierung in Phase 5) ändert nur diese eine
Datei, ohne die Verbindungspipeline anzutasten.

## Abbruchvertrag {#cancellation-contract}

Das äußere `Result<_, CancellationError>` ist der Abbruchkanal: Wird das Token
abgebrochen, gibt `read_cancellable` `Err(CancellationError.Cancelled)` zurück,
statt unbegrenzt zu blockieren. Die Laufzeit registriert einen Abbruch-Handler,
der den verfügbaren Kernel-Syscall `recv` abbricht.

Das innere `Result<Int, IoError>` ist das normale Leseergebnis: gelesene Bytes
oder ein I/O-Fehler. `0` bedeutet EOF / sauberes Schließen.

`write_async` besitzt keinen äußeren Abbruchkanal — hat die Laufzeit einmal
einen Puffer an den Kernel übergeben, wäre das Zurückziehen von Race-Conditions
betroffen und die Komplexität nicht wert. Muss ein Schreibvorgang unterbrochen
werden, ruft der Listener `shutdown_write` auf, um den Socket halb zu schließen;
der nächste Schreibvorgang schlägt fehl und der Verbindungs-Task kann
zurückkehren.

## Status {#status}

- **Implementierung**: vollständig (Protokoll plus `TcpStream`-Blanket-Implementierung).
- **Konformität**: implizit getestet durch jede Suite, die Transporte nutzt.
- **Phase**: 1 abgeschlossen; UDS- und vsock-Implementierungen sind Folgeschritte
  in Phase 4.

## Weiterführende Dokumentation {#related-documentation}

- [Connection — HTTP/1.1-Pipeline](./connection)
- [TLS](../tls/)
- [Listener](./listener)
