---
title: "Server QUIC"
description: "Associare un QuicListener con credenziali TLS 1.3, accettare connessioni QUIC concorrenti e stream multiplati, gestire datagram ed esportare metriche dell'endpoint."
locale: "it"
canonicalId: "cookbook/quic-server"
canonicalSha256: "6c341c54298f0f9a"
slug: "/it/docs/cookbook/quic-server"
---

# Server QUIC {#quic-server}

Usa `QuicConfig.server()` e `QuicListener` da `core.net.quic` per accettare
connessioni RFC 9000 / RFC 9001 QUIC v1 su UDP con terminazione TLS 1.3 in puro
Verum. Per servizi HTTP/3, costruisci invece sopra
[`Server HTTP/3`](/it/docs/cookbook/h3-server).

## Caricare le credenziali e associare `QuicListener` {#load-credentials-and-bind-quiclistener}

Carica un certificato PEM (o una catena tramite `Certificate.from_pem_chain`) e
una chiave privata con `core.io.file.read_to_string`, allegali a
`QuicConfig.server()`, configura ALPN e i limiti del controllo di flusso e
associa un `SocketAddr` UDP:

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

`QuicListener` è una risorsa `affine` la cui implementazione `Drop` chiude il
listener sottostante e rilascia automaticamente il suo socket UDP all'uscita
dallo scope.

## Gestire stream e datagram in ingresso {#handle-incoming-streams-and-datagrams}

Ciascuna `QuicConnection` accettata consegna stream multiplati e datagram
RFC 9221 attraverso `conn.next_event().await`. Avvia un task figlio dentro una
`nursery` per connessione per ogni `IncomingStream`, così che gli stream
indipendenti procedano senza head-of-line blocking:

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

## Chiusura ordinata e gestione degli errori {#graceful-close-and-error-handling}

Chiudi esplicitamente una singola connessione con un codice di errore
applicativo e una stringa di motivazione:

```verum
mount core.net.quic.{ApplicationErrorCode, QuicConnection, QuicError};

async fn close_gracefully(conn: &QuicConnection) -> Result<(), QuicError> {
    conn.close(ApplicationErrorCode.new(0_u64), &"server shutting down").await
}
```

Nel gestire errori per singolo stream, confronta `QuicError.StreamReset { stream_id, code }`
per gli annullamenti di stream da parte del peer senza abbattere il resto della
connessione, mentre `QuicError.IdleTimeout`, `QuicError.StatelessReset`,
`QuicError.TransportError` e `QuicError.Closed` indicano che la connessione
stessa è terminata.

## Parametri di trasporto a basso livello e `core.net.quic.api` {#low-level-transport-parameters-and-core-net-quic-api}

Per ispezionare o codificare i parametri di trasporto del server RFC 9000 §18
indipendentemente da socket attivi, usa `TransportParams.server_defaults()` e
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

L'annuncio predefinito del server occupa 53 byte: una finestra di ricezione
della connessione di 10 MiB, 1 MiB per stream, 128 stream bidirezionali e 128
unidirezionali, un timeout di inattività di 30 secondi e un limite di quattro
ID di connessione attivi.

Per backend di firma personalizzati (come un HSM),
`QuicServerOptions.from_cert(chain, signer)` in `core.net.quic.api` accetta
una catena di certificati DER a partire dalla foglia (`List<List<Byte>>`) e un
`Heap<dyn CertSigner>` (`core.net.tls13.handshake.server_sm`), con
`.with_alpn(protocols)` e `.transport_params()`.

:::note{title="QuicListener rispetto a core.net.quic.api.QuicServer"}

Usa `core.net.quic.QuicListener.bind` (mostrato sopra) per associare un server
QUIC attivo su UDP + TLS 1.3. La facciata separata `core.net.quic.api.QuicServer`
analizza gli indirizzi tramite `SocketAddr.from_text` e restituisce
`QuicServerError.Bind` perché il suo hook di trasporto listener non è
collegato al runtime UDP; `accept()` su `QuicServer` restituisce
`QuicServerError.Closed` e `accept_loop(handler)` si arresta su
`QuicServerError.Closed`.

:::

## Osservabilità {#observability}

Mantieni un valore `EndpointStats` (`core.net.quic.stats`) per aggregare gli
snapshot per connessione e i contatori dell'endpoint
(`EndpointCounter.ConnectionsOpened`, `ConnectionsClosed`,
`StatelessResetsEmitted`, `VersionNegotiationsSent`, `RetriesEmitted`,
`AmplificationLimitHits`, `DatagramsDroppedUntracked`). Genera l'esposizione
in formato testo Prometheus con `render_endpoint`:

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

`render_endpoint` emette le serie a livello di endpoint sotto
`verum_quic_endpoint_*` seguite dalle metriche aggregate di connessione
etichettate con `conn="aggregate"`.

## Vedi anche {#see-also}

- [`core.net.quic`](/it/docs/stdlib/net/quic/) — riferimento del modulo.
- [Parametri di trasporto](/it/docs/stdlib/net/quic/transport-params) — ciò
  che viene annunciato nelle `EncryptedExtensions` del server.
- [Handshake TLS 1.3](/it/docs/stdlib/net/tls/handshake) — macchina a stati
  del server che guida ciascun handshake.
- [Client QUIC](/it/docs/cookbook/quic-client) — connessione e apertura di
  stream da un client.
- [Server HTTP/3](/it/docs/cookbook/h3-server) — servire app HTTP/3 e Weft su QUIC.
