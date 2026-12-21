---
title: QUIC server
description: Encode the QUIC server transport parameters and inspect the listener API.
---

# QUIC server

`QuicServerOptions.from_cert(chain, signer)` takes a leaf-first DER
certificate chain (`List<List<Byte>>`) and a `Heap<dyn CertSigner>`. Implement
the `CertSigner` protocol from `core.net.tls13.handshake.server_sm` to select
a TLS signature scheme (`scheme(&self) -> SignatureScheme`) and sign a
CertificateVerify input (`sign(&self, scheme, signed_input)`). Reading the
advertised transport parameters does not invoke the signing key. To inspect
the server advertisement independently of credentials, use
`TransportParams.server_defaults()`.

For PEM certificate chains, `Certificate.from_pem_chain` in
`core.security.x509.credential` preserves the order of the certificate blocks.

## Server advertisement

`opts.transport_params()` borrows the parameters to pass to
`core.net.quic.transport_params.encode`. The server grants its peer a 10 MiB
connection receive window and 1 MiB on each stream. It advertises 128
streams of each direction, a 30-second idle timeout, and an active connection
ID limit of four. Use `opts.with_alpn(protocols)` (`List<List<Byte>>`) to set
the server's ALPN preferences.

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

The encoded default server advertisement occupies 53 bytes.

## Listening

`QuicServer.bind(addr, opts).await` parses `addr` via `SocketAddr.from_text`.
The high-level facade returns `QuicServerError.Bind` for an address parse
failure or an unavailable UDP listener transport. `accept().await` returns
`QuicServerError.Closed` without a bound listener, and `accept_loop(handler)`
drives `accept()` until `QuicServerError.Closed`. A bound listener transport
and a completed TLS handshake are prerequisites for an accepted connection
and its streams.

## Observability

Keep an `EndpointStats` in the component that collects measurements.
Merge each connection's final snapshot once and update the active-connection
gauge when the count changes.

```verum
mount core.net.quic.stats.{EndpointStats, QuicStats};

fn record_closed_connection(endpoint: &mut EndpointStats, final_stats: &QuicStats, active: UInt64) {
    endpoint.merge_connection(final_stats);
    endpoint.set_active_connections(active);
}
```

Pass the endpoint snapshot to `render_endpoint` from
`core.net.quic.stats_prometheus` to produce Prometheus text exposition output
for a metrics response.

## See also

- [`core.net.quic`](/docs/stdlib/net/quic/) — module reference.
- [Transport parameters](/docs/stdlib/net/quic/transport-params) —
  what gets advertised in the server's EncryptedExtensions.
- [TLS 1.3 handshake](/docs/stdlib/net/tls/handshake) — server
  typed-state machine driving each handshake.
