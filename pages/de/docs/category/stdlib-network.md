---
id: "page:/de/docs/category/stdlib-network"
slug: "/de/docs/category/stdlib-network"
title: "Netzwerk"
description: "Verzeichnis der Verum-Dokumentationsseiten unter Netzwerk."
locale: "de"
canonicalId: "page:/docs/category/stdlib-network"
canonicalSha256: "9b97c191596d51d9"
---

# Netzwerk {#network}

Alle Leitfäden und Referenzseiten unter **Netzwerk** durchsuchen:

- [net](/de/docs/stdlib/net) — TCP, UDP, HTTP, TLS und DNS über Verum-Netzwerk- und Plattform-Laufzeitschnittstellen.
- [core.net.http2 — RFC 7540 HTTP/2 + RFC 7541 HPACK](/de/docs/stdlib/http2) — HTTP/2-Wire-Protokoll in reinem Verum (Frame-Schicht, SETTINGS, Stream-FSM) und HPACK-Header-Komprimierung (statische/dynamische Tabellen, Huffman, Literalformen). Das Fundament für jeden HTTP/2-Client, -Server oder -Proxy.
- [QUIC und HTTP/3 — Weiterleitung](/de/docs/stdlib/quic-http3) — Der Stack aus QUIC v1 (RFC – abgedeckter Teilbereich/9002) + HTTP/3 (RFC 9114) + QPACK (RFC 9204) in reinem Verum befindet sich nun in eigenen Abschnitten.
- [TLS 1.3](/de/docs/stdlib/net/tls)
- [QUIC](/de/docs/stdlib/net/quic)
- [HTTP/3](/de/docs/stdlib/net/http3)
- [Weft (Server-Framework)](/de/docs/stdlib/net/weft/overview)
- [core.net.proxy — L7-Reverse-Proxy-Toolkit](/de/docs/stdlib/proxy) — Upstream-Verbindungspools, aktive Health-Checks, Load-Balancer (Round-Robin, Random, Weighted Least-Conn), Circuit-Breaker im Hystrix-Stil, Retry-Schichten mit Budgets sowie Token-/Leaky-/Sliding-Window-Rate-Limiter. Die Bausteine für API-Gateways und Service-Mesh-Datenebenen.
- [core.protobuf — Protocol-Buffers-Wire-Format-Codec](/de/docs/stdlib/protobuf) — Low-Level-Encoder / -Decoder für das kanonische Protocol-Buffers-Wire-Format (Googles google.protobuf). Tag- / Varint- / Fixed- / Length-Delimited-Kodierung mit einem Streaming-Cursor-Reader und Zero-Copy-View-Hilfsfunktionen.
- [core.compress — Komprimierungs-Codecs](/de/docs/stdlib/compress) — Gzip-, Raw-DEFLATE-, zlib-, LZ4-, Brotli- und Zstd-Komprimierung, beschränkte Dekodierung und Codec-Auswahl.
- [encoding](/de/docs/stdlib/encoding) — Datenkodierung und Serialisierung (JSON, CBOR, MessagePack, Base64/abgedeckter Teilbereich, Hex, PEM, JCS, JSON Pointer, Varint, DER)
- [signal](/de/docs/stdlib/signal) — Prozesssignale unter Linux und macOS abonnieren
- [mesh](/de/docs/stdlib/mesh) — Service-Mesh-Integration (Envoy xDS, Kubernetes Gateway API)
