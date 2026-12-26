---
title: Servidor QUIC
description: Vincula un QuicListener con credenciales TLS 1.3, acepta conexiones QUIC concurrentes y flujos multiplexados, gestiona datagramas y exporta métricas del endpoint.
locale: "es"
canonicalId: "cookbook/quic-server"
canonicalSha256: "6c341c54298f0f9a"
slug: "/es/docs/cookbook/quic-server"
---

# Servidor QUIC {#quic-server}

Usa `QuicConfig.server()` y `QuicListener` de `core.net.quic` para aceptar
conexiones QUIC v1 RFC 9000 / RFC 9001 sobre UDP con terminación TLS 1.3 en
Verum puro. Para servicios HTTP/3, construye sobre
[`Servidor HTTP/3`](/es/docs/cookbook/h3-server) en su lugar.

## Cargar credenciales y vincular `QuicListener` {#load-credentials-and-bind-quiclistener}

Carga un certificado PEM (o cadena mediante `Certificate.from_pem_chain`) y una
clave privada con `core.io.file.read_to_string`, adjúntalos a
`QuicConfig.server()`, configura ALPN y los límites de control de flujo, y
vincula un `SocketAddr` UDP:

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

`QuicListener` es un recurso `affine` cuya implementación de `Drop` cierra el
listener subyacente y libera su socket UDP automáticamente al salir del ámbito.

## Gestionar flujos entrantes y datagramas {#handle-incoming-streams-and-datagrams}

Cada `QuicConnection` aceptada entrega flujos multiplexados y datagramas RFC 9221
mediante `conn.next_event().await`. Lanza una tarea hija dentro de un `nursery`
por conexión para cada `IncomingStream`, de modo que los flujos independientes
avancen sin bloqueo de cabecera de línea:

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

## Cierre ordenado y manejo de errores {#graceful-close-and-error-handling}

Cierra una conexión individual explícitamente con un código de error de
aplicación y una cadena de motivo:

```verum
mount core.net.quic.{ApplicationErrorCode, QuicConnection, QuicError};

async fn close_gracefully(conn: &QuicConnection) -> Result<(), QuicError> {
    conn.close(ApplicationErrorCode.new(0_u64), &"server shutting down").await
}
```

Al gestionar errores por flujo, empareja `QuicError.StreamReset { stream_id, code }`
para cancelaciones de flujo del par sin derribar el resto de la conexión,
mientras que `QuicError.IdleTimeout`, `QuicError.StatelessReset`,
`QuicError.TransportError` y `QuicError.Closed` indican que la propia conexión
ha terminado.

## Parámetros de transporte de bajo nivel y `core.net.quic.api` {#low-level-transport-parameters-and-core-net-quic-api}

Para inspeccionar o codificar los parámetros de transporte del servidor RFC 9000
§18 independientemente de sockets activos, usa
`TransportParams.server_defaults()` y `core.net.quic.transport_params.encode`:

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

El anuncio predeterminado del servidor ocupa 53 bytes: una ventana de recepción
de conexión de 10 MiB, 1 MiB por flujo, 128 flujos bidireccionales y 128
unidireccionales, un tiempo de inactividad de 30 segundos y un límite de cuatro
identificadores de conexión activos.

Para backends de firma personalizados (como un HSM),
`QuicServerOptions.from_cert(chain, signer)` en `core.net.quic.api` acepta una
cadena de certificados DER con la hoja primero (`List<List<Byte>>`) y un
`Heap<dyn CertSigner>` (`core.net.tls13.handshake.server_sm`), con
`.with_alpn(protocols)` y `.transport_params()`.

:::note{title="QuicListener frente a core.net.quic.api.QuicServer"}

Usa `core.net.quic.QuicListener.bind` (mostrado arriba) para vincular un
servidor QUIC activo UDP + TLS 1.3. La fachada separada
`core.net.quic.api.QuicServer` analiza direcciones mediante
`SocketAddr.from_text` y devuelve `QuicServerError.Bind` porque su gancho de
transporte de listener no está conectado al entorno de ejecución UDP; `accept()`
en `QuicServer` devuelve `QuicServerError.Closed` y `accept_loop(handler)` se
detiene ante `QuicServerError.Closed`.

:::

## Observabilidad {#observability}

Mantén un valor `EndpointStats` (`core.net.quic.stats`) para agregar
instantáneas por conexión y contadores del endpoint
(`EndpointCounter.ConnectionsOpened`, `ConnectionsClosed`,
`StatelessResetsEmitted`, `VersionNegotiationsSent`, `RetriesEmitted`,
`AmplificationLimitHits`, `DatagramsDroppedUntracked`). Genera la exposición en
texto Prometheus con `render_endpoint`:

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

`render_endpoint` emite series a nivel de endpoint bajo
`verum_quic_endpoint_*` seguidas de métricas agregadas de conexión etiquetadas
con `conn="aggregate"`.

## Véase también {#see-also}

- [`core.net.quic`](/es/docs/stdlib/net/quic/) — referencia del módulo.
- [Parámetros de transporte](/es/docs/stdlib/net/quic/transport-params) — qué se anuncia en el mensaje `EncryptedExtensions` del servidor.
- [Protocolo de enlace TLS 1.3](/es/docs/stdlib/net/tls/handshake) — máquina de estados del servidor que dirige cada protocolo de enlace.
- [Cliente QUIC](/es/docs/cookbook/quic-client) — conexión y apertura de flujos desde un cliente.
- [Servidor HTTP/3](/es/docs/cookbook/h3-server) — servicio de aplicaciones HTTP/3 y Weft sobre QUIC.
