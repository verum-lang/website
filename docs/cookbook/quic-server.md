---
title: QUIC server
description: Bind a QuicListener with TLS 1.3 credentials, accept concurrent QUIC connections and multiplexed streams, handle datagrams, and export endpoint metrics.
---

# QUIC server

Use `QuicConfig.server()` and `QuicListener` from `core.net.quic` to accept
RFC 9000 / RFC 9001 QUIC v1 connections over UDP with pure-Verum TLS 1.3
termination. For HTTP/3 services, build on [`HTTP/3 server`](/docs/cookbook/h3-server)
instead.

## Load credentials and bind `QuicListener`

Load a PEM certificate (or chain via `Certificate.from_pem_chain`) and private
key with `core.io.file.read_to_string`, attach them to `QuicConfig.server()`,
configure ALPN and flow-control limits, and bind a UDP `SocketAddr`:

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

`QuicListener` is an `affine` resource whose `Drop` implementation closes the
underlying listener and releases its UDP socket automatically when it leaves
scope.

## Handle incoming streams and datagrams

Each accepted `QuicConnection` delivers multiplexed streams and RFC 9221
datagrams through `conn.next_event().await`. Spawn a child task inside a
per-connection `nursery` for each `IncomingStream` so independent streams make
progress without head-of-line blocking:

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

## Graceful close and error handling

Close an individual connection explicitly with an application error code and
reason string:

```verum
mount core.net.quic.{ApplicationErrorCode, QuicConnection, QuicError};

async fn close_gracefully(conn: &QuicConnection) -> Result<(), QuicError> {
    conn.close(ApplicationErrorCode.new(0_u64), &"server shutting down").await
}
```

When handling per-stream errors, match `QuicError.StreamReset { stream_id, code }`
for peer stream aborts without tearing down the rest of the connection, while
`QuicError.IdleTimeout`, `QuicError.StatelessReset`, `QuicError.TransportError`,
and `QuicError.Closed` indicate that the connection itself has terminated.

## Low-level transport parameters and `core.net.quic.api`

To inspect or encode RFC 9000 §18 server transport parameters independently of
live sockets, use `TransportParams.server_defaults()` and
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

The default server advertisement occupies 53 bytes: a 10 MiB connection receive
window, 1 MiB per stream, 128 bidirectional and 128 unidirectional streams, a
30-second idle timeout, and an active connection ID limit of four.

For custom signing backends (such as an HSM), `QuicServerOptions.from_cert(chain, signer)`
in `core.net.quic.api` accepts a leaf-first DER certificate chain
(`List<List<Byte>>`) and a `Heap<dyn CertSigner>` (`core.net.tls13.handshake.server_sm`),
with `.with_alpn(protocols)` and `.transport_params()`.

:::note{title="QuicListener vs. core.net.quic.api.QuicServer"}

Use `core.net.quic.QuicListener.bind` (shown above) to bind a live UDP + TLS 1.3
QUIC server. The separate `core.net.quic.api.QuicServer` facade parses
addresses via `SocketAddr.from_text` and returns `QuicServerError.Bind` because
its listener transport hook is not wired to the UDP runtime; `accept()` on
`QuicServer` returns `QuicServerError.Closed` and `accept_loop(handler)` stops
on `QuicServerError.Closed`.

:::

## Observability

Keep an `EndpointStats` value (`core.net.quic.stats`) to aggregate per-connection
snapshots and endpoint counters (`EndpointCounter.ConnectionsOpened`,
`ConnectionsClosed`, `StatelessResetsEmitted`, `VersionNegotiationsSent`,
`RetriesEmitted`, `AmplificationLimitHits`, `DatagramsDroppedUntracked`).
Render Prometheus text exposition with `render_endpoint`:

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

`render_endpoint` emits endpoint-level series under `verum_quic_endpoint_*`
followed by aggregate connection metrics labelled `conn="aggregate"`.

## See also

- [`core.net.quic`](/docs/stdlib/net/quic/) — module reference.
- [Transport parameters](/docs/stdlib/net/quic/transport-params) — what gets advertised in the server's `EncryptedExtensions`.
- [TLS 1.3 handshake](/docs/stdlib/net/tls/handshake) — server state machine driving each handshake.
- [QUIC client](/docs/cookbook/quic-client) — connecting and opening streams from a client.
- [HTTP/3 server](/docs/cookbook/h3-server) — serving HTTP/3 and Weft apps over QUIC.
