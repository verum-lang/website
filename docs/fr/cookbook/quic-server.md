---
title: "Serveur QUIC"
description: "Lier un QuicListener avec des justificatifs TLS 1.3, accepter des connexions QUIC concurrentes et des flux multiplexés, gérer les datagrammes et exporter les métriques du point de terminaison."
locale: "fr"
canonicalId: "cookbook/quic-server"
canonicalSha256: "6c341c54298f0f9a"
slug: "/fr/docs/cookbook/quic-server"
---

# Serveur QUIC {#quic-server}

Utilisez `QuicConfig.server()` et `QuicListener` depuis `core.net.quic` pour
accepter des connexions QUIC v1 conformes aux RFC 9000 / RFC 9001 sur UDP avec
terminaison TLS 1.3 en pur Verum. Pour les services HTTP/3, appuyez-vous plutôt
sur [`Serveur HTTP/3`](/fr/docs/cookbook/h3-server).

## Charger les justificatifs et lier `QuicListener` {#load-credentials-and-bind-quiclistener}

Chargez un certificat PEM (ou une chaîne via `Certificate.from_pem_chain`) et
une clé privée avec `core.io.file.read_to_string`, attachez-les à
`QuicConfig.server()`, configurez ALPN et les limites de contrôle de flux, puis
liez un `SocketAddr` UDP :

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

`QuicListener` est une ressource `affine` dont l'implémentation de `Drop` ferme
automatiquement l'écouteur sous-jacent et libère son socket UDP lorsqu'elle
sort de portée.

## Gérer les flux entrants et les datagrammes {#handle-incoming-streams-and-datagrams}

Chaque `QuicConnection` acceptée délivre des flux multiplexés et des datagrammes
RFC 9221 via `conn.next_event().await`. Lancez une tâche enfant dans une
`nursery` par connexion pour chaque `IncomingStream` afin que des flux
indépendants progressent sans blocage en tête de file :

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

## Fermeture gracieuse et gestion des erreurs {#graceful-close-and-error-handling}

Fermez explicitement une connexion individuelle avec un code d'erreur
applicatif et un motif textuel :

```verum
mount core.net.quic.{ApplicationErrorCode, QuicConnection, QuicError};

async fn close_gracefully(conn: &QuicConnection) -> Result<(), QuicError> {
    conn.close(ApplicationErrorCode.new(0_u64), &"server shutting down").await
}
```

Lors du traitement des erreurs par flux, filtrez
`QuicError.StreamReset { stream_id, code }` pour les abandons de flux par le
pair sans fermer le reste de la connexion, tandis que `QuicError.IdleTimeout`,
`QuicError.StatelessReset`, `QuicError.TransportError` et `QuicError.Closed`
indiquent que la connexion elle-même s'est terminée.

## Paramètres de transport bas niveau et `core.net.quic.api` {#low-level-transport-parameters-and-core-net-quic-api}

Pour inspecter ou encoder les paramètres de transport serveur RFC 9000 §18
indépendamment de sockets actifs, utilisez `TransportParams.server_defaults()` et
`core.net.quic.transport_params.encode` :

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

L'annonce serveur par défaut occupe 53 octets : une fenêtre de réception de
connexion de 10 Mio, 1 Mio par flux, 128 flux bidirectionnels et 128 flux
unidirectionnels, un délai d'inactivité de 30 secondes et une limite de quatre
identifiants de connexion actifs.

Pour les moteurs de signature personnalisés (tels qu'un HSM),
`QuicServerOptions.from_cert(chain, signer)` dans `core.net.quic.api` accepte
une chaîne de certificats DER commençant par la feuille (`List<List<Byte>>`) et
un `Heap<dyn CertSigner>` (`core.net.tls13.handshake.server_sm`), avec
`.with_alpn(protocols)` et `.transport_params()`.

:::note{title="QuicListener vs core.net.quic.api.QuicServer"}

Utilisez `core.net.quic.QuicListener.bind` (illustré ci-dessus) pour lier un
serveur QUIC UDP + TLS 1.3 actif. La façade distincte
`core.net.quic.api.QuicServer` analyse les adresses via `SocketAddr.from_text`
et renvoie `QuicServerError.Bind` car son point d'accroche de transport
d'écouteur n'est pas relié au runtime UDP ; `accept()` sur `QuicServer` renvoie
`QuicServerError.Closed` et `accept_loop(handler)` s'arrête sur
`QuicServerError.Closed`.

:::

## Observabilité {#observability}

Conservez une valeur `EndpointStats` (`core.net.quic.stats`) pour agréger les
instantanés par connexion et les compteurs de point de terminaison
(`EndpointCounter.ConnectionsOpened`, `ConnectionsClosed`,
`StatelessResetsEmitted`, `VersionNegotiationsSent`, `RetriesEmitted`,
`AmplificationLimitHits`, `DatagramsDroppedUntracked`). Générez l'exposition
textuelle Prometheus avec `render_endpoint` :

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

`render_endpoint` émet des séries au niveau du point de terminaison sous
`verum_quic_endpoint_*`, suivies des métriques de connexion agrégées
étiquetées `conn="aggregate"`.

## Voir aussi {#see-also}

- [`core.net.quic`](/fr/docs/stdlib/net/quic/) — référence du module.
- [Paramètres de transport](/fr/docs/stdlib/net/quic/transport-params) — ce qui est annoncé dans `EncryptedExtensions` du serveur.
- [Poignée de main TLS 1.3](/fr/docs/stdlib/net/tls/handshake) — machine à états serveur pilotant chaque poignée de main.
- [Client QUIC](/fr/docs/cookbook/quic-client) — se connecter et ouvrir des flux depuis un client.
- [Serveur HTTP/3](/fr/docs/cookbook/h3-server) — servir HTTP/3 et les applications Weft sur QUIC.
