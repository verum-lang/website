---
title: QUIC-Server
description: Einen QuicListener mit TLS-1.3-Zugangsdaten binden, nebenläufige QUIC-Verbindungen und gemultiplexte Streams annehmen, Datagramme verarbeiten und Endpunkt-Metriken exportieren.
locale: "de"
canonicalId: "cookbook/quic-server"
canonicalSha256: "6c341c54298f0f9a"
slug: "/de/docs/cookbook/quic-server"
---

# QUIC-Server {#quic-server}

Verwenden Sie `QuicConfig.server()` und `QuicListener` aus `core.net.quic`,
um RFC-9000- / RFC-9001-QUIC-v1-Verbindungen über UDP mit reiner
Verum-TLS-1.3-Terminierung anzunehmen. Für HTTP/3-Dienste bauen Sie
stattdessen auf dem [`HTTP/3-Server`](/de/docs/cookbook/h3-server) auf.

## Zugangsdaten laden und `QuicListener` binden {#load-credentials-and-bind-quiclistener}

Laden Sie ein PEM-Zertifikat (oder eine Zertifikatskette über
`Certificate.from_pem_chain`) und einen privaten Schlüssel mit
`core.io.file.read_to_string`, hängen Sie sie an `QuicConfig.server()`,
konfigurieren Sie ALPN und Flusskontroll-Limits und binden Sie eine
UDP-`SocketAddr`:

```verum
mount core.io.file.{read_to_string};
mount core.net.addr.{SocketAddr};
mount core.net.quic.{
    ApplicationErrorCode, ConnectionEvent, QuicConfig, QuicConnection,
    QuicError, QuicListener, QuicStream, StreamDirection,
};
mount core.security.x509.credential.{Certificate, PrivateKey};
mount core.time.duration.{Duration};

fn build_server_config(cert_path: &Text, key_path: &Text) -> Result<QuicConfig, Text> {
    let cert_pem = read_to_string(cert_path).map_err(|e| f"read cert: {e}")?;
    let key_pem  = read_to_string(key_path).map_err(|e| f"read key: {e}")?;

    let certs = Certificate.from_pem_chain(&cert_pem).map_err(|e| f"parse cert: {e}")?;
    let key   = PrivateKey.from_pem(&key_pem).map_err(|e| f"parse key: {e}")?;

    let alpn: [Text; 1] = ["echo-v1"];
    let mut config = QuicConfig.server()
        .with_private_key(key)
        .with_alpn(&alpn)
        .with_initial_max_data(16 * 1024 * 1024)
        .with_initial_max_streams_bidi(128)
        .with_max_idle_timeout(Duration.from_secs(30))
        .with_datagrams(true);

    for cert in certs {
        config = config.with_certificate(cert);
    }
    Result.Ok(config)
}

async fn run_quic_echo_server(bind_addr: &Text, config: QuicConfig) -> Result<(), Text> {
    let addr = SocketAddr.from_text(bind_addr).map_err(|e| f"addr: {e}")?;
    let listener = QuicListener.bind(&addr, config)
        .await
        .map_err(|e| f"bind: {e}")?;

    print(f"QUIC listening on {listener.local_addr()}");

    nursery(on_error: wait_all) {
        loop {
            match listener.accept().await {
                Result.Ok((conn, peer)) => {
                    spawn handle_connection(conn, peer);
                }
                Result.Err(QuicError.Closed) => break,
                Result.Err(err) => {
                    print(f"accept error: {err}");
                }
            }
        }
    }
    Result.Ok(())
}
```

`QuicListener` ist eine `affine`-Ressource, deren `Drop`-Implementierung den
zugrundeliegenden Listener schließt und seinen UDP-Socket automatisch
freigibt, sobald er den Gültigkeitsbereich verlässt.

## Eingehende Streams und Datagramme verarbeiten {#handle-incoming-streams-and-datagrams}

Jede angenommene `QuicConnection` liefert gemultiplexte Streams und
RFC-9221-Datagramme über `conn.next_event().await`. Spawnen Sie innerhalb
einer verbindungsbezogenen `nursery` eine Kind-Task für jeden `IncomingStream`,
damit unabhängige Streams ohne Head-of-Line-Blocking fortschreiten:

```verum
async fn handle_connection(conn: QuicConnection, peer: SocketAddr) {
    nursery(on_error: wait_all) {
        loop {
            match conn.next_event().await {
                Result.Ok(ConnectionEvent.HandshakeCompleted) => {}
                Result.Ok(ConnectionEvent.IncomingStream(stream)) => {
                    match stream.direction() {
                        StreamDirection.Bidirectional => {
                            spawn echo_bidi_stream(stream);
                        }
                        StreamDirection.Unidirectional => {
                            spawn drain_uni_stream(stream);
                        }
                    }
                }
                Result.Ok(ConnectionEvent.DatagramReceived(data)) => {
                    let _ = conn.send_datagram(data.as_slice()).await;
                }
                Result.Ok(ConnectionEvent.PeerClosed { code, reason }) => {
                    print(f"{peer} closed ({code}): {reason}");
                    break;
                }
                Result.Ok(ConnectionEvent.Closed) => break,
                Result.Err(err) => {
                    print(f"{peer} error: {err}");
                    break;
                }
            }
        }
    }
}

async fn echo_bidi_stream(stream: QuicStream) {
    let mut buf: [Byte; 4096] = [0_u8; 4096];
    loop {
        match stream.read(&mut buf[..]).await {
            Result.Ok(0) => {
                let _ = stream.finish().await;
                break;
            }
            Result.Ok(n) => {
                if stream.write_all(&buf[..n]).await.is_err() {
                    let _ = stream.reset(ApplicationErrorCode.new(1_u64)).await;
                    break;
                }
            }
            Result.Err(_) => break,
        }
    }
}

async fn drain_uni_stream(stream: QuicStream) {
    let mut buf: [Byte; 4096] = [0_u8; 4096];
    loop {
        match stream.read(&mut buf[..]).await {
            Result.Ok(0) | Result.Err(_) => break,
            Result.Ok(_) => {}
        }
    }
}
```

## Kontrolliertes Schließen und Fehlerbehandlung {#graceful-close-and-error-handling}

Schließen Sie eine einzelne Verbindung explizit mit einem
Anwendungsfehlercode und einer Begründungszeichenkette:

```verum
mount core.net.quic.{ApplicationErrorCode, QuicConnection, QuicError};

async fn close_gracefully(conn: &QuicConnection) -> Result<(), QuicError> {
    conn.close(ApplicationErrorCode.new(0_u64), &"server shutting down").await
}
```

Bei der Behandlung streambezogener Fehler matchen Sie
`QuicError.StreamReset { stream_id, code }` für Stream-Abbrüche durch die
Gegenstelle, ohne den Rest der Verbindung abzureißen, während
`QuicError.IdleTimeout`, `QuicError.StatelessReset`,
`QuicError.TransportError` und `QuicError.Closed` anzeigen, dass die
Verbindung selbst beendet wurde.

## Low-Level-Transportparameter und `core.net.quic.api` {#low-level-transport-parameters-and-core-net-quic-api}

Um RFC-9000-§18-Server-Transportparameter unabhängig von aktiven Sockets zu
prüfen oder zu kodieren, verwenden Sie `TransportParams.server_defaults()` und
`core.net.quic.transport_params.encode`:

```verum
mount core.collections.list.{List};
mount core.net.quic.transport_params.{TransportParams, encode};

fn main() {
    let params = TransportParams.server_defaults();
    let mut wire: List<Byte> = [];
    encode(&params, &mut wire);
    print(wire.len());
}
```

Das Standard-Server-Advertisement belegt 53 Bytes: ein 10-MiB-Empfangsfenster
für die Verbindung, 1 MiB pro Stream, 128 bidirektionale und 128
unidirektionale Streams, ein 30-Sekunden-Idle-Timeout und ein Limit von vier
aktiven Verbindungs-IDs.

Für eigene Signier-Backends (wie etwa ein HSM) akzeptiert
`QuicServerOptions.from_cert(chain, signer)` in `core.net.quic.api` eine
Leaf-first-DER-Zertifikatskette (`List<List<Byte>>`) und ein
`Heap<dyn CertSigner>` (`core.net.tls13.handshake.server_sm`), mit
`.with_alpn(protocols)` und `.transport_params()`.

:::note{title="QuicListener vs. core.net.quic.api.QuicServer"}

Verwenden Sie `core.net.quic.QuicListener.bind` (oben gezeigt), um einen
echten UDP-+-TLS-1.3-QUIC-Server zu binden. Die separate Fassade
`core.net.quic.api.QuicServer` parst Adressen über `SocketAddr.from_text` und
liefert `QuicServerError.Bind`, weil ihr Listener-Transport-Hook nicht an die
UDP-Laufzeitumgebung verdrahtet ist; `accept()` auf `QuicServer` liefert
`QuicServerError.Closed` und `accept_loop(handler)` stoppt bei
`QuicServerError.Closed`.

:::

## Beobachtbarkeit {#observability}

Führen Sie einen `EndpointStats`-Wert (`core.net.quic.stats`), um
verbindungsbezogene Snapshots und Endpunkt-Zähler zu aggregieren
(`EndpointCounter.ConnectionsOpened`, `ConnectionsClosed`,
`StatelessResetsEmitted`, `VersionNegotiationsSent`, `RetriesEmitted`,
`AmplificationLimitHits`, `DatagramsDroppedUntracked`). Erzeugen Sie die
Prometheus-Textausgabe mit `render_endpoint`:

```verum
mount core.net.quic.stats.{EndpointCounter, EndpointStats, QuicStats};
mount core.net.quic.stats_prometheus.{render_endpoint};

fn record_closed_connection(
    endpoint: &mut EndpointStats,
    final_stats: &QuicStats,
    closed_total: UInt64,
    active: UInt64,
) -> Text {
    endpoint.merge_connection(final_stats);
    endpoint.set_counter(EndpointCounter.ConnectionsClosed, closed_total);
    endpoint.set_active_connections(active);
    render_endpoint(endpoint)
}
```

`render_endpoint` gibt Serien auf Endpunktebene unter `verum_quic_endpoint_*`
aus, gefolgt von aggregierten Verbindungsmetriken mit dem Label
`conn="aggregate"`.

## Siehe auch {#see-also}

- [`core.net.quic`](/de/docs/stdlib/net/quic/) — Modulreferenz.
- [Transportparameter](/de/docs/stdlib/net/quic/transport-params) — was in
  den `EncryptedExtensions` des Servers beworben wird.
- [TLS-1.3-Handshake](/de/docs/stdlib/net/tls/handshake) — Server-Zustandsmaschine,
  die jeden Handshake steuert.
- [QUIC-Client](/de/docs/cookbook/quic-client) — Verbinden und Öffnen von
  Streams von einem Client aus.
- [HTTP/3-Server](/de/docs/cookbook/h3-server) — Ausliefern von HTTP/3- und
  Weft-Apps über QUIC.
