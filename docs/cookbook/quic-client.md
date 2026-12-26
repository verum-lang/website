---
title: QUIC client
description: Connect to a QUIC v1 server over UDP and TLS 1.3, open multiplexed streams, exchange datagrams, handle errors, and export metrics.
---

# QUIC client

Verum's pure-Verum QUIC transport (`core.net.quic`) implements RFC 9000,
RFC 9001 (TLS 1.3 key schedule and handshake), and RFC 9002 (loss detection and
congestion control) directly over UDP. Use `QuicConfig` and `QuicConnection`
for live client connections, and `core.net.quic.transport_params` /
`core.net.quic.stats` for wire-level parameter inspection and Prometheus
observability.

## Connect and exchange bytes on a bidirectional stream

Build a client configuration with `QuicConfig.client(server_name)` (which
enables peer certificate verification by default), select ALPN protocols and
flow-control limits, resolve the peer `SocketAddr`, and connect with
`QuicConnection.connect(&peer, config).await?`:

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
            break; // peer sent FIN
        }
        reply.extend_from_slice(&buf[..n]);
    }

    conn.close(ApplicationErrorCode.new(0_u64), &"done")
        .await
        .map_err(|e| f"close: {e}")?;

    Result.Ok(reply)
}
```

Key `QuicConfig` client builders:

| Builder | Effect |
| --- | --- |
| `QuicConfig.client(server_name)` | Client role with SNI `server_name`, `verify_peer = true`, 30 s idle timeout, 16 MiB connection window. |
| `.with_alpn(&[Text])` | Appends ALPN protocol identifiers (for example `&["h3"]` or `&["my-rpc"]`). |
| `.with_verify_peer(Bool)` | Enables or disables peer certificate validation (keep `true` in production). |
| `.with_initial_max_data(UInt64)` | Connection-level receive flow-control window in bytes. |
| `.with_initial_max_stream_data_bidi_local(UInt64)` | Initial receive window for locally opened bidirectional streams. |
| `.with_initial_max_streams_bidi(UInt64)` | Maximum concurrent peer-initiated bidirectional streams. |
| `.with_max_idle_timeout(Duration)` | Connection idle timeout (also bounds handshake completion). |
| `.with_datagrams(Bool)` | Advertises RFC 9221 unreliable datagram support. |
| `.with_early_data(Bool)` | Enables 0-RTT early data where supported. |

Inspect the active endpoints with `conn.local_addr()`, `conn.peer_addr()`, and
`conn.is_established()`.

## Unidirectional streams and stream termination

Use `conn.open_uni_stream().await?` for fire-and-forget control or telemetry
messages where no response flows back on the same stream. Each `QuicStream`
exposes `stream_id()`, `direction()` (`StreamDirection.Bidirectional` or
`StreamDirection.Unidirectional`), `write(&[Byte])`, `write_all(&[Byte])`,
`read(&mut [Byte])`, `finish()`, `reset(code)` (`RESET_STREAM`, aborting the
send side), and `stop_sending(code)` (`STOP_SENDING`, aborting the receive
side):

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

## Connection events and unreliable datagrams (RFC 9221)

Enable datagrams on `QuicConfig` with `.with_datagrams(true)` and transmit
payloads with `conn.send_datagram(bytes).await?`. Receive peer-initiated
streams, inbound datagrams, and lifecycle notifications by polling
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

## Error handling

`core.net.quic.QuicError` distinguishes connection establishment failures,
RFC 9000 §20 transport errors (`TransportErrorCode`), application-level close
and reset codes (`ApplicationErrorCode`), and timeouts:

| `QuicError` variant | Meaning |
| --- | --- |
| `ConnectionRefused(Text)` | Peer or local session table refused the connection. |
| `HandshakeFailed(Text)` | TLS 1.3 handshake or certificate verification failed. |
| `TransportError { code, frame_type, reason }` | RFC 9000 §20.1 transport error carrying a `TransportErrorCode` and triggering frame type. |
| `ApplicationError { code, reason }` | Peer closed the connection with an `ApplicationErrorCode`. |
| `StreamReset { stream_id, code }` | Peer reset `stream_id` via `RESET_STREAM`. |
| `IdleTimeout` | Handshake or idle timer expired with no peer progress. |
| `StatelessReset` | Stateless reset token received from peer (RFC 9000 §10.3). |
| `VersionMismatch` | Peer does not support QUIC v1. |
| `InvalidTransportParameter(Text)` | Malformed or out-of-range peer transport parameter. |
| `Closed` | Operation attempted on a closed connection or stream. |

## Low-level transport parameters and `core.net.quic.api`

When encoding or validating QUIC transport parameters directly (RFC 9000 §18),
use `core.net.quic.transport_params.{TransportParams, encode, decode}` or
`core.net.quic.api.QuicClientOptions`:

- `QuicClientOptions.default()` builds a TLS 1.3 offer and `TransportParams.client_defaults()` with an empty trust store (`TrustStore.empty()`).
- `QuicClientOptions.with_system_trust()` loads system trust anchors, and `.with_alpn(protocols)` (`List<List<Byte>>`) configures wire-encoded ALPN offers.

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

The default client advertisement occupies 53 bytes: a 1 MiB connection receive
window, 256 KiB per stream, 100 bidirectional and 100 unidirectional streams,
a 30-second idle timeout, and an active connection ID limit of two.

:::note{title="QuicConnection vs. core.net.quic.api.QuicClient"}

Use `core.net.quic.QuicConnection.connect` (shown above) for live UDP + TLS 1.3
QUIC connections. The separate `core.net.quic.api.QuicClient` facade resolves
hostnames via `core.net.dns.resolve_async` (reporting `QuicClientError.Resolve`
on DNS failure) and returns `QuicClientError.Handshake` because its transport
hook is not wired to the UDP runtime; stream, datagram, and close calls on
`QuicClient` return `QuicClientError.Closed`.

:::

## Observability

Record observed connection counters and gauges in a `QuicStats` snapshot and
export Prometheus text exposition with `render_connection`:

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

The rendered samples carry the connection label `conn="conn-1"`.

## See also

- [`core.net.quic`](/docs/stdlib/net/quic/) — module reference and contract matrix.
- [Packets](/docs/stdlib/net/quic/packets) — QUIC wire formats.
- [Transport parameters](/docs/stdlib/net/quic/transport-params) — RFC 9000 §18 parameter catalogue.
- [QUIC server](/docs/cookbook/quic-server) — accepting QUIC connections and streams.
- [HTTP/3 client](/docs/cookbook/h3-client) — HTTP/3 request/response API built on top of `QuicConnection`.
