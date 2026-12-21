---
title: QUIC client
description: Build a QUIC client advertisement and encode its transport parameters.
---

# QUIC client

`QuicClientOptions.default()` constructs the client's TLS 1.3 offer and QUIC
transport parameters. The default trust store is empty (`TrustStore.empty()`).
Use `QuicClientOptions.with_system_trust()` to request system trust anchors,
and `with_alpn(protocols)` (`List<List<Byte>>`) to set the wire-encoded
application protocols to offer.

## Encode the client advertisement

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

The encoded advertisement occupies 53 bytes. It grants the peer a 1 MiB
connection receive window and 256 KiB on each stream. The initial stream
counts are 100 bidirectional and 100 unidirectional streams. The idle
timeout is 30 seconds and the active connection ID limit is two.

## Connecting

`QuicClient.connect(authority, opts).await` splits `authority` (`"host:port"`,
defaulting to port 443 when omitted) and resolves it through
`core.net.dns.resolve_async`. Resolution errors produce
`QuicClientError.Resolve`. After resolution, the high-level facade reports
`QuicClientError.Handshake` because the UDP/TLS client handshake transport is
unavailable. Opening streams (`open_bidi_stream`, `open_uni_stream`), sending
datagrams (`send_datagram`), and closing (`close`) return
`QuicClientError.Closed` until a negotiated connection and peer flow-control
credit exist.

## Observability

Record measurements collected by the application in a `QuicStats` snapshot.
A counter holds an observed cumulative total. Gauges hold individual
measurements such as the smoothed RTT in microseconds and the congestion
window in bytes.

```verum
mount core.net.quic.stats.{QuicStats, QuicCounter, QuicGauge};
mount core.net.quic.stats_prometheus.render_connection;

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

- [`core.net.quic`](/docs/stdlib/net/quic/) — module reference and
  refinement-contract matrix.
- [Packets](/docs/stdlib/net/quic/packets) — QUIC wire formats.
- [`core.net.h3.client`](/docs/stdlib/net/http3/) — HTTP/3 request/response
  API built on top.
