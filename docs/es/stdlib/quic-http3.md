---
title: QUIC y HTTP/3 — redirección
description: "Referencia a las secciones dedicadas de documentación para QUIC v1 (RFC 9000/9001/9002), TLS 1.3 y HTTP/3 (RFC 9114) + QPACK (RFC 9204) implementados en Verum puro."
status: partial
locale: "es"
canonicalId: "stdlib/quic-http3"
canonicalSha256: "5d6701f2c1c46126"
slug: "/es/docs/stdlib/quic-http3"
---

# QUIC y HTTP/3 {#quic-and-http-3}

La documentación de la pila en Verum puro de QUIC v1 (RFC 9000, RFC 9001, RFC 9002),
TLS 1.3 y HTTP/3 (RFC 9114) + QPACK (RFC 9204) se encuentra en secciones
de referencia dedicadas que reflejan la estructura de módulos `core.net.*`:

- **[`core.net.quic`](/es/docs/stdlib/net/quic)**: transporte QUIC v1 (RFC
  9000 / 9001 / 9002), con páginas dedicadas para
  [tramas](/es/docs/stdlib/net/quic/frames),
  [paquetes](/es/docs/stdlib/net/quic/packets),
  [criptografía](/es/docs/stdlib/net/quic/crypto),
  [parámetros de transporte](/es/docs/stdlib/net/quic/transport-params) y
  [recuperación](/es/docs/stdlib/net/quic/recovery).
- **[`core.net.h3`](/es/docs/stdlib/net/http3)**: HTTP/3 (RFC 9114) y
  QPACK (RFC 9204) en capas sobre QUIC, con páginas dedicadas para
  [tramas](/es/docs/stdlib/net/http3/frames),
  [QPACK](/es/docs/stdlib/net/http3/qpack),
  [prioridad](/es/docs/stdlib/net/http3/priority) y
  [envío desde el servidor](/es/docs/stdlib/net/http3/server-push).
- **[`core.net.tls13`](/es/docs/stdlib/net/tls)**: negociación TLS 1.3 transportada
  dentro de tramas `CRYPTO` de QUIC, con páginas dedicadas para la
  [máquina de estados de negociación](/es/docs/stdlib/net/tls/handshake),
  el [catálogo de extensiones](/es/docs/stdlib/net/tls/extensions),
  el [calendario de claves](/es/docs/stdlib/net/tls/keyschedule) y
  la [capa de registros](/es/docs/stdlib/net/tls/record-layer).

## Descripción general de la arquitectura {#architecture-overview}

El transporte, la protección de paquetes, la detección de pérdidas y el
control de congestión (NewReno, CUBIC, BBR), la negociación TLS 1.3 y los
códecs de HTTP/3 + QPACK están implementados en Verum puro sin adaptadores
externos en C de bibliotecas QUIC. Los puntos de entrada activos del tiempo
de ejecución en Verum puro se exportan desde `core.net.quic`
(`QuicConnection`, `QuicListener`, `QuicStream`, `QuicConfig`) y
`core.net.http3` (`Http3Client`, `Http3Server`, `Http3Request`,
`Http3Response`, `QpackEncoder`, `QpackDecoder`), junto con las fachadas
tipadas de protocolo en `core.net.quic.api` (`QuicClient`, `QuicServer`) y
`core.net.h3.{client, server}` (`H3Client`, `H3Server`).

## Ejemplos del recetario {#cookbook-examples}

Para ver ejemplos ejecutables de cliente y servidor, consulta:

- [`quic-client`](/es/docs/cookbook/quic-client)
- [`quic-server`](/es/docs/cookbook/quic-server)
- [`h3-client`](/es/docs/cookbook/h3-client)
- [`h3-server`](/es/docs/cookbook/h3-server)

## Estado de conformidad {#conformance-status}

El estado de conformidad por módulo y las limitaciones conocidas se registran en las
páginas individuales [`core.net.quic`](/es/docs/stdlib/net/quic),
[`core.net.h3`](/es/docs/stdlib/net/http3) y
[`core.net.tls13`](/es/docs/stdlib/net/tls), así como en
`core-tests/INVENTORY.md`.
