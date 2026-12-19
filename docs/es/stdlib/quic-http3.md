---
title: "QUIC y HTTP/3 — redirección"
description: "La pila en Verum puro de QUIC v1 (RFC el subconjunto cubierto/9002) + HTTP/3 (RFC 9114) + QPACK (RFC 9204) ahora reside en secciones dedicadas."
status: undocumented
locale: "es"
canonicalId: "stdlib/quic-http3"
canonicalSha256: "41b5f9c422ef990a"
slug: "/es/docs/stdlib/quic-http3"
---

# QUIC y HTTP/3 {#quic-and-http-3}

La documentación de QUIC + HTTP/3 se ha movido a secciones dedicadas de la pila
que reflejan la disposición real de la implementación:

- **[`core.net.quic`](/es/docs/stdlib/net/quic/)** — transporte QUIC v1 (RFC
  9000 / 9001 / 9002) con páginas detalladas para
  [tramas](/es/docs/stdlib/net/quic/frames),
  [paquetes](/es/docs/stdlib/net/quic/packets),
  [criptografía](/es/docs/stdlib/net/quic/crypto),
  [parámetros de transporte](/es/docs/stdlib/net/quic/transport-params) y
  [recuperación](/es/docs/stdlib/net/quic/recovery).
- **[`core.net.tls13`](/es/docs/stdlib/net/tls/)** — protocolo de enlace TLS 1.3 que
  transportan los paquetes Initial + Handshake de QUIC dentro de tramas CRYPTO; páginas
  para la [máquina de estados del protocolo de enlace](/es/docs/stdlib/net/tls/handshake),
  [catálogo de extensiones](/es/docs/stdlib/net/tls/extensions),
  [planificación de claves](/es/docs/stdlib/net/tls/keyschedule) y
  [capa de registros](/es/docs/stdlib/net/tls/record-layer).
- **[`core.net.h3`](/es/docs/stdlib/net/http3/)** — HTTP/3 + QPACK sobre
  QUIC, con páginas para [tramas](/es/docs/stdlib/net/http3/frames),
  [QPACK](/es/docs/stdlib/net/http3/qpack),
  [prioridad](/es/docs/stdlib/net/http3/priority) y
  [envío del servidor (*server push*)](/es/docs/stdlib/net/http3/server-push).

## Por qué la división {#why-the-split}

La disposición anterior en una sola página documentaba una versión respaldada por intrínsecos
que delegaba en quiche / msquic / lsquic. La implementación actual
es **Verum puro** de extremo a extremo: códec de tramas, criptografía de paquetes (AEAD +
protección de cabeceras), detección de pérdidas + control de congestión (NewReno /
CUBIC / BBR), codificador / decodificador QPACK y el protocolo de enlace TLS 1.3 que
impulsa la planificación de claves. Cada capa tiene su propia suite KAT exacta a nivel de byte
reflejada en `vcs/specs/L2-standard/net/`.

La fachada de alto nivel sigue siendo `core.net.quic.api.{QuicClient,
QuicServer}`; la semántica no ha cambiado.

## Dónde reside la fachada de alto nivel {#where-the-high-level-facade-lives}

Consulta las recetas del recetario
[`quic-client`](/es/docs/cookbook/quic-client),
[`quic-server`](/es/docs/cookbook/quic-server),
[`h3-client`](/es/docs/cookbook/h3-client) y
[`h3-server`](/es/docs/cookbook/h3-server) para ver ejemplos ejecutables de cliente y
servidor que usan `core.net.quic.api` + `core.net.h3.client` +
`core.net.h3.server` directamente.

## Estado {#status}

| Capa | Pruebas L2 | Aprobadas | Teoremas V |
|------|-----------:|-----------|------------|
| `core.net.tls13` | 76 | 100 % | V1, V2, V8 |
| `core.net.quic` | 128 | 100 % | V3, V4, V5, V6, V7, V9 |
| `core.net.h3` | 24 | 100 % | — |
| `core.security.x509` | 31 | 100 % | V10 |
| KATs RFC 8448 + 9001 | 6 | 100 % | — |

Las diez obligaciones de verificación con tipos de refinamiento (V1–V10) son
descargadas por la capa SMT como teoremas `verify-pass`. La compilación pasa en verde mediante
`cd vcs && make test-l2` frente a toda la suite.
