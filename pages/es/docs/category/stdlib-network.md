---
id: "page:/es/docs/category/stdlib-network"
slug: "/es/docs/category/stdlib-network"
title: "Red"
description: "Índice de páginas de documentación de Verum bajo Red."
locale: "es"
canonicalId: "page:/docs/category/stdlib-network"
canonicalSha256: "9b97c191596d51d9"
---

# Red {#network}

Explora todas las guías y páginas de referencia en **Red**:

- [net](/es/docs/stdlib/net) — TCP, UDP, HTTP, TLS y DNS a través de las interfaces de red y de ejecución de plataforma de Verum.
- [core.net.http2 — RFC 7540 HTTP/2 + RFC 7541 HPACK](/es/docs/stdlib/http2) — Protocolo de red HTTP/2 en Verum puro (capa de tramas, SETTINGS, máquina de estados de flujo) y compresión de encabezados HPACK (tablas estática/dinámica, Huffman y formas literales). El sustrato para cualquier cliente, servidor o proxy HTTP/2.
- [QUIC y HTTP/3 — redirección](/es/docs/stdlib/quic-http3) — La pila en Verum puro de QUIC v1 (RFC el subconjunto cubierto/9002) + HTTP/3 (RFC 9114) + QPACK (RFC 9204) ahora reside en secciones dedicadas.
- [TLS 1.3](/es/docs/stdlib/net/tls)
- [QUIC](/es/docs/stdlib/net/quic)
- [HTTP/3](/es/docs/stdlib/net/http3)
- [Weft (marco de servidor)](/es/docs/stdlib/net/weft/overview)
- [core.net.proxy — conjunto de herramientas de proxy inverso L7](/es/docs/stdlib/proxy) — Pools de conexiones ascendentes, comprobaciones activas de estado, balanceadores de carga (round-robin, aleatorio, menor número de conexiones ponderado), disyuntores estilo Hystrix, capas de reintento con presupuestos y limitadores de tasa por cubeta de tokens, cubeta con fugas y ventana deslizante. Los bloques de construcción para pasarelas API y planos de datos de malla de servicios.
- [core.protobuf — códec del formato binario Protocol Buffers](/es/docs/stdlib/protobuf) — Codificador/decodificador de bajo nivel para el formato binario canónico de Protocol Buffers (google.protobuf de Google). Codificación tag / varint / fixed / length-delimited con un lector en flujo Cursor y utilidades de vista sin copia.
- [core.compress — códecs de compresión](/es/docs/stdlib/compress) — Compresión Gzip, DEFLATE puro, zlib, LZ4, Brotli y Zstd, decodificación acotada y selección de códec.
- [encoding](/es/docs/stdlib/encoding) — Codificación y serialización de datos (JSON, CBOR, MessagePack, Base64/el subconjunto cubierto, hexadecimal, PEM, JCS, JSON Pointer, varint y DER)
- [signal](/es/docs/stdlib/signal) — Suscripción a señales de proceso en Linux y macOS
- [mesh](/es/docs/stdlib/mesh) — Integración con mallas de servicios (Envoy xDS y Kubernetes Gateway API)
