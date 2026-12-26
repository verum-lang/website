---
title: QUIC-Client
description: "Über UDP und TLS 1.3 mit einem QUIC-v1-Server verbinden, gemultiplexte Streams öffnen, Datagramme austauschen, Fehler behandeln und Metriken exportieren."
locale: "de"
canonicalId: "cookbook/quic-client"
canonicalSha256: "69a2301ab8f45a4c"
slug: "/de/docs/cookbook/quic-client"
---

# QUIC-Client {#quic-client}

Verums QUIC-Transport in reinem Verum (`core.net.quic`) implementiert RFC 9000,
RFC 9001 (TLS-1.3-Schlüsselplan und Handshake) sowie RFC 9002 (Verlusterkennung
und Überlastkontrolle) direkt über UDP. Verwenden Sie `QuicConfig` und
`QuicConnection` für aktive Client-Verbindungen sowie
`core.net.quic.transport_params` / `core.net.quic.stats` für die Inspektion
von Wire-Parametern und Prometheus-Observability.

## Verbinden und Bytes über einen bidirektionalen Stream austauschen {#connect-and-exchange-bytes-on-a-bidirectional-stream}

Erstellen Sie eine Client-Konfiguration mit `QuicConfig.client(server_name)`
(was standardmäßig die Zertifikatsprüfung der Gegenstelle aktiviert), wählen
Sie ALPN-Protokolle und Flusskontrollgrenzen, lösen Sie das `SocketAddr` der
Gegenstelle auf und verbinden Sie sich mit `QuicConnection.connect(&peer, config).await?`:

```verum
mount core.collections.list.{List};
mount core.net.addr.{SocketAddr};
mount core.net.dns.{resolve_async};
mount core.net.quic.{
    ApplicationErrorCode, QuicConfig, QuicConnection, QuicError,
};
mount core.time.duration.{Duration};

async fn quic_echo(host: &Text, port: Int, payload: &[Byte]) -> Result<List<Byte>, Text> {
    let addrs = resolve_async(host, port).await.map_err(|e| f"dns: {e}")?;
    let peer: SocketAddr = addrs.first()
        .ok_or("dns returned no addresses")?;

    let alpn: [Text; 1] = ["echo-v1"];
    let config = QuicConfig.client(host)
        .with_alpn(&alpn)
        .with_initial_max_data(16 * 1024 * 1024)
        .with_initial_max_stream_data_bidi_local(1 * 1024 * 1024)
        .with_initial_max_streams_bidi(100)
        .with_max_idle_timeout(Duration.from_secs(30));

    let conn = QuicConnection.connect(&peer, config)
        .await
        .map_err(|e| f"connect: {e}")?;

    let stream = conn.open_bidi_stream()
        .await
        .map_err(|e| f"open stream: {e}")?;

    stream.write_all(payload).await.map_err(|e| f"write: {e}")?;
    stream.finish().await.map_err(|e| f"finish: {e}")?;

    let mut reply: List<Byte> = [];
    let mut buf: [Byte; 4096] = [0_u8; 4096];
    loop {
        let n = stream.read(&mut buf[..]).await.map_err(|e| f"read: {e}")?;
        if n == 0 {
            break; // Gegenstelle hat FIN gesendet
        }
        reply.extend_from_slice(&buf[..n]);
    }

    conn.close(ApplicationErrorCode.new(0_u64), &"done")
        .await
        .map_err(|e| f"close: {e}")?;

    Result.Ok(reply)
}
```

Wichtige Client-Builder auf `QuicConfig`:

| Builder | Wirkung |
| --- | --- |
| `QuicConfig.client(server_name)` | Client-Rolle mit SNI `server_name`, `verify_peer = true`, 30 s Leerlauf-Timeout, 16 MiB Verbindungsfenster. |
| `.with_alpn(&[Text])` | Hängt ALPN-Protokollbezeichner an (zum Beispiel `&["h3"]` oder `&["my-rpc"]`). |
| `.with_verify_peer(Bool)` | Aktiviert oder deaktiviert die Zertifikatsprüfung der Gegenstelle (in Produktion auf `true` belassen). |
| `.with_initial_max_data(UInt64)` | Empfangs-Flusskontrollfenster auf Verbindungsebene in Bytes. |
| `.with_initial_max_stream_data_bidi_local(UInt64)` | Initiales Empfangsfenster für lokal geöffnete bidirektionale Streams. |
| `.with_initial_max_streams_bidi(UInt64)` | Maximale gleichzeitige bidirektionale Streams, die von der Gegenstelle initiiert werden. |
| `.with_max_idle_timeout(Duration)` | Leerlauf-Timeout der Verbindung (begrenzt auch den Handshake-Abschluss). |
| `.with_datagrams(Bool)` | Kündigt Unterstützung für unzuverlässige Datagramme nach RFC 9221 an. |
| `.with_early_data(Bool)` | Aktiviert 0-RTT-Early-Data, sofern unterstützt. |

Prüfen Sie die aktiven Endpunkte über `conn.local_addr()`, `conn.peer_addr()`
und `conn.is_established()`.

## Unidirektionale Streams und Stream-Terminierung {#unidirectional-streams-and-stream-termination}

Verwenden Sie `conn.open_uni_stream().await?` für Fire-and-Forget-Steuerungs-
oder Telemetrienachrichten, bei denen auf demselben Stream keine Antwort
zurückfließt. Jeder `QuicStream` bietet `stream_id()`, `direction()`
(`StreamDirection.Bidirectional` oder `StreamDirection.Unidirectional`),
`write(&[Byte])`, `write_all(&[Byte])`, `read(&mut [Byte])`, `finish()`,
`reset(code)` (`RESET_STREAM` zum Abbruch der Senderseite) und
`stop_sending(code)` (`STOP_SENDING` zum Abbruch der Empfängerseite):

```verum
mount core.net.quic.{ApplicationErrorCode, QuicConnection, QuicError};

async fn send_telemetry(conn: &QuicConnection, frame: &[Byte]) -> Result<(), QuicError> {
    let stream = conn.open_uni_stream().await?;
    match stream.write_all(frame).await {
        Result.Ok(()) => stream.finish().await,
        Result.Err(err) => {
            let _ = stream.reset(ApplicationErrorCode.new(1_u64)).await;
            Result.Err(err)
        }
    }
}
```

## Verbindungsereignisse und unzuverlässige Datagramme (RFC 9221) {#connection-events-and-unreliable-datagrams-rfc-9221}

Aktivieren Sie Datagramme auf `QuicConfig` mit `.with_datagrams(true)` und
übertragen Sie Nutzlasten über `conn.send_datagram(bytes).await?`. Eingehende,
von der Gegenstelle initiierte Streams, empfangene Datagramme und
Lebenszyklusbenachrichtigungen empfangen Sie durch Abfragen von
`conn.next_event().await?`:

```verum
mount core.net.quic.{
    ApplicationErrorCode, ConnectionEvent, QuicConnection, QuicError, StreamDirection,
};

async fn drive_events(conn: &QuicConnection) -> Result<(), QuicError> {
    conn.send_datagram("heartbeat".as_bytes()).await?;

    loop {
        match conn.next_event().await? {
            ConnectionEvent.HandshakeCompleted => {}
            ConnectionEvent.DatagramReceived(bytes) => {
                print(f"datagram ({bytes.len()} bytes)");
            }
            ConnectionEvent.IncomingStream(stream) => {
                let id = stream.stream_id();
                match stream.direction() {
                    StreamDirection.Bidirectional => {
                        let _ = stream.stop_sending(ApplicationErrorCode.new(0_u64)).await;
                    }
                    StreamDirection.Unidirectional => {
                        let mut buf: [Byte; 1024] = [0_u8; 1024];
                        let n = stream.read(&mut buf[..]).await?;
                        print(f"uni stream {id}: {n} bytes");
                    }
                }
            }
            ConnectionEvent.PeerClosed { code, reason } => {
                print(f"peer closed connection ({code}): {reason}");
                break;
            }
            ConnectionEvent.Closed => break,
        }
    }
    Result.Ok(())
}
```

## Fehlerbehandlung {#error-handling}

`core.net.quic.QuicError` unterscheidet Fehler beim Verbindungsaufbau,
Transportfehler nach RFC 9000 §20 (`TransportErrorCode`), Schließ- und
Reset-Codes auf Anwendungsebene (`ApplicationErrorCode`) sowie Timeouts:

| `QuicError`-Variante | Bedeutung |
| --- | --- |
| `ConnectionRefused(Text)` | Gegenstelle oder lokale Sitzungstabelle hat die Verbindung abgelehnt. |
| `HandshakeFailed(Text)` | TLS-1.3-Handshake oder Zertifikatsprüfung fehlgeschlagen. |
| `TransportError { code, frame_type, reason }` | Transportfehler nach RFC 9000 §20.1 mit `TransportErrorCode` und auslösendem Frame-Typ. |
| `ApplicationError { code, reason }` | Gegenstelle hat die Verbindung mit einem `ApplicationErrorCode` geschlossen. |
| `StreamReset { stream_id, code }` | Gegenstelle hat `stream_id` über `RESET_STREAM` zurückgesetzt. |
| `IdleTimeout` | Handshake- oder Leerlauf-Timer ohne Fortschritt der Gegenstelle abgelaufen. |
| `StatelessReset` | Stateless-Reset-Token von der Gegenstelle empfangen (RFC 9000 §10.3). |
| `VersionMismatch` | Gegenstelle unterstützt QUIC v1 nicht. |
| `InvalidTransportParameter(Text)` | Fehlerhafter oder außerhalb des gültigen Bereichs liegender Transportparameter der Gegenstelle. |
| `Closed` | Operation auf einer geschlossenen Verbindung oder einem geschlossenen Stream versucht. |

## Low-Level-Transportparameter und `core.net.quic.api` {#low-level-transport-parameters-and-core-net-quic-api}

Wenn Sie QUIC-Transportparameter direkt kodieren oder validieren möchten
(RFC 9000 §18), verwenden Sie `core.net.quic.transport_params.{TransportParams, encode, decode}`
oder `core.net.quic.api.QuicClientOptions`:

- `QuicClientOptions.default()` erstellt ein TLS-1.3-Angebot und `TransportParams.client_defaults()` mit einem leeren Trust-Store (`TrustStore.empty()`).
- `QuicClientOptions.with_system_trust()` lädt System-Trust-Anchors, und `.with_alpn(protocols)` (`List<List<Byte>>`) konfiguriert drahtkodierte ALPN-Angebote.

```verum
mount core.collections.list.{List};
mount core.net.quic.api.{QuicClientOptions};
mount core.net.quic.transport_params.{encode};

fn main() {
    let opts = QuicClientOptions.default();
    let mut wire: List<Byte> = [];
    encode(opts.transport_params(), &mut wire);
    print(wire.len());
}
```

Das Standard-Client-Advertisement belegt 53 Bytes: ein Empfangsfenster von 1 MiB
für die Verbindung, 256 KiB je Stream, 100 bidirektionale und 100
unidirektionale Streams, ein 30-Sekunden-Leerlauf-Timeout sowie ein Limit von
zwei aktiven Verbindungs-IDs.

:::note{title="QuicConnection vs. core.net.quic.api.QuicClient"}

Verwenden Sie `core.net.quic.QuicConnection.connect` (siehe oben) für aktive
QUIC-Verbindungen über UDP + TLS 1.3. Die separate Fassade
`core.net.quic.api.QuicClient` löst Hostnamen über `core.net.dns.resolve_async`
auf (und meldet bei DNS-Fehlern `QuicClientError.Resolve`), gibt jedoch
`QuicClientError.Handshake` zurück, weil ihr Transport-Hook nicht an die
UDP-Laufzeit angebunden ist; Stream-, Datagramm- und Close-Aufrufe auf
`QuicClient` liefern `QuicClientError.Closed`.

:::

## Observability {#observability}

Erfassen Sie beobachtete Verbindungszähler und Gauges in einem
`QuicStats`-Snapshot und exportieren Sie das Prometheus-Textformat mit
`render_connection`:

```verum
mount core.net.quic.stats.{QuicCounter, QuicGauge, QuicStats};
mount core.net.quic.stats_prometheus.{render_connection};

fn connection_metrics(lost: UInt64, rtt_us: UInt64, cwnd_bytes: UInt64) -> Text {
    let mut stats = QuicStats.new();
    stats.set_counter(QuicCounter.PacketsLost, lost);
    stats.set_gauge(QuicGauge.RttSmoothedUs, rtt_us);
    stats.set_gauge(QuicGauge.CongestionWindowBytes, cwnd_bytes);
    render_connection(&stats, &Text.from("conn-1"))
}
```

Die gerenderten Messwerte tragen das Verbindungslabel `conn="conn-1"`.

## Siehe auch {#see-also}

- [`core.net.quic`](/de/docs/stdlib/net/quic/) — Modulreferenz und Vertragsmatrix.
- [Pakete](/de/docs/stdlib/net/quic/packets) — QUIC-Wire-Formate.
- [Transportparameter](/de/docs/stdlib/net/quic/transport-params) — Parameterkatalog nach RFC 9000 §18.
- [QUIC-Server](/de/docs/cookbook/quic-server) — QUIC-Verbindungen und -Streams entgegennehmen.
- [HTTP/3-Client](/de/docs/cookbook/h3-client) — HTTP/3-Anfrage-/Antwort-API auf Basis von `QuicConnection`.
