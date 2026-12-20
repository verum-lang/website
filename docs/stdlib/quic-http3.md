---
title: QUIC and HTTP/3 — redirect
description: Pointer to the dedicated pure-Verum QUIC v1 (RFC 9000/9001/9002), TLS 1.3, and HTTP/3 (RFC 9114) + QPACK (RFC 9204) documentation sections.
status: partial
---

# QUIC and HTTP/3

Documentation for Verum's pure-Verum QUIC v1 (RFC 9000, RFC 9001, RFC 9002),
TLS 1.3, and HTTP/3 (RFC 9114) + QPACK (RFC 9204) stack lives in dedicated
reference sections mirroring the `core.net.*` module layout:

- **[`core.net.quic`](/docs/stdlib/net/quic)** — QUIC v1 transport (RFC
  9000 / 9001 / 9002), with dedicated pages for
  [frames](/docs/stdlib/net/quic/frames),
  [packets](/docs/stdlib/net/quic/packets),
  [cryptography](/docs/stdlib/net/quic/crypto),
  [transport parameters](/docs/stdlib/net/quic/transport-params), and
  [recovery](/docs/stdlib/net/quic/recovery).
- **[`core.net.h3`](/docs/stdlib/net/http3)** — HTTP/3 (RFC 9114) and
  QPACK (RFC 9204) layered over QUIC, with dedicated pages for
  [frames](/docs/stdlib/net/http3/frames),
  [QPACK](/docs/stdlib/net/http3/qpack),
  [priority](/docs/stdlib/net/http3/priority), and
  [server push](/docs/stdlib/net/http3/server-push).
- **[`core.net.tls13`](/docs/stdlib/net/tls)** — TLS 1.3 handshake carried
  inside QUIC `CRYPTO` frames, with dedicated pages for the
  [handshake state machine](/docs/stdlib/net/tls/handshake),
  [extension catalogue](/docs/stdlib/net/tls/extensions),
  [key schedule](/docs/stdlib/net/tls/keyschedule), and
  [record layer](/docs/stdlib/net/tls/record-layer).

## Architecture overview

The transport, packet protection, loss detection and congestion control
(NewReno, CUBIC, BBR), TLS 1.3 handshake, and HTTP/3 + QPACK codecs are
implemented in pure Verum without external C QUIC library shims. The live
pure-Verum runtime entry points are exported from `core.net.quic`
(`QuicConnection`, `QuicListener`, `QuicStream`, `QuicConfig`) and
`core.net.http3` (`Http3Client`, `Http3Server`, `Http3Request`,
`Http3Response`, `QpackEncoder`, `QpackDecoder`), alongside the typed protocol
facades in `core.net.quic.api` (`QuicClient`, `QuicServer`) and
`core.net.h3.{client, server}` (`H3Client`, `H3Server`).

## Cookbook examples

For runnable client and server examples, see:

- [`quic-client`](/docs/cookbook/quic-client)
- [`quic-server`](/docs/cookbook/quic-server)
- [`h3-client`](/docs/cookbook/h3-client)
- [`h3-server`](/docs/cookbook/h3-server)

## Conformance status

Per-module conformance status and known limitations are tracked on the
individual [`core.net.quic`](/docs/stdlib/net/quic),
[`core.net.h3`](/docs/stdlib/net/http3), and
[`core.net.tls13`](/docs/stdlib/net/tls) pages and in
`core-tests/INVENTORY.md`.
