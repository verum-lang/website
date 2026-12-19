---
id: "page:/docs/category/stdlib-network"
slug: "/docs/category/stdlib-network"
title: "Network"
description: "Index of Verum documentation pages under Network."
---

# Network

Browse all guides and reference pages in **Network**:

- [net](/docs/stdlib/net) — TCP, UDP, HTTP, TLS and DNS through Verum networking and platform runtime interfaces.
- [core.net.http2 — RFC 7540 HTTP/2 + RFC 7541 HPACK](/docs/stdlib/http2) — Pure-Verum HTTP/2 wire protocol (frame layer, SETTINGS, stream FSM) and HPACK header compression (static/dynamic tables, Huffman, literal forms). The substrate for any HTTP/2 client, server, or proxy.
- [QUIC and HTTP/3 — redirect](/docs/stdlib/quic-http3) — The pure-Verum QUIC v1 (RFC the covered subset/9002) + HTTP/3 (RFC 9114) + QPACK (RFC 9204) stack now lives under dedicated sections.
- [TLS 1.3](/docs/stdlib/net/tls)
- [QUIC](/docs/stdlib/net/quic)
- [HTTP/3](/docs/stdlib/net/http3)
- [Weft (server framework)](/docs/stdlib/net/weft/overview)
- [core.net.proxy — L7 reverse-proxy toolkit](/docs/stdlib/proxy) — Upstream connection pools, active health checks, load balancers (round-robin, random, weighted least-conn), Hystrix-style circuit breakers, retry layers with budgets, and token/leaky/sliding-window rate limiters. The building blocks for API gateways and service-mesh data planes.
- [core.protobuf — Protocol Buffers wire-format codec](/docs/stdlib/protobuf) — Low-level encoder / decoder for the canonical Protocol Buffers wire format (Google's google.protobuf). Tag / varint / fixed / length-delimited encoding with a streaming Cursor reader and zero-copy view helpers.
- [core.compress — compression codecs](/docs/stdlib/compress) — Gzip, raw DEFLATE, zlib, LZ4, Brotli and Zstd compression, bounded decoding and codec selection.
- [encoding](/docs/stdlib/encoding) — Data encoding and serialization (JSON, CBOR, MessagePack, Base64/the covered subset, hex, PEM, JCS, JSON Pointer, varint, DER)
- [signal](/docs/stdlib/signal) — Subscribe to process signals on Linux and macOS
- [mesh](/docs/stdlib/mesh) — Service-mesh integration (Envoy xDS, Kubernetes Gateway API)
