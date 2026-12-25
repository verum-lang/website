---
title: "QUIC e HTTP/3 — reindirizzamento"
description: "Rimando alle sezioni di documentazione dedicate per QUIC v1 (RFC 9000/9001/9002), TLS 1.3 e HTTP/3 (RFC 9114) + QPACK (RFC 9204) in puro Verum."
status: partial
locale: "it"
canonicalId: "stdlib/quic-http3"
canonicalSha256: "5d6701f2c1c46126"
slug: "/it/docs/stdlib/quic-http3"
---

# QUIC e HTTP/3 {#quic-and-http-3}

La documentazione dello stack QUIC v1 (RFC 9000, RFC 9001, RFC 9002), TLS 1.3
e HTTP/3 (RFC 9114) + QPACK (RFC 9204) di Verum in puro Verum risiede nelle
sezioni di riferimento dedicate che rispecchiano la struttura dei moduli
`core.net.*`:

- **[`core.net.quic`](/it/docs/stdlib/net/quic)** — trasporto QUIC v1 (RFC
  9000 / 9001 / 9002), con pagine dedicate per
  [frame](/it/docs/stdlib/net/quic/frames),
  [pacchetti](/it/docs/stdlib/net/quic/packets),
  [crittografia](/it/docs/stdlib/net/quic/crypto),
  [parametri di trasporto](/it/docs/stdlib/net/quic/transport-params) e
  [ripristino](/it/docs/stdlib/net/quic/recovery).
- **[`core.net.h3`](/it/docs/stdlib/net/http3)** — HTTP/3 (RFC 9114) e
  QPACK (RFC 9204) stratificati su QUIC, con pagine dedicate per
  [frame](/it/docs/stdlib/net/http3/frames),
  [QPACK](/it/docs/stdlib/net/http3/qpack),
  [priorità](/it/docs/stdlib/net/http3/priority) e
  [server push](/it/docs/stdlib/net/http3/server-push).
- **[`core.net.tls13`](/it/docs/stdlib/net/tls)** — handshake TLS 1.3
  trasportato all'interno dei frame QUIC `CRYPTO`, con pagine dedicate per la
  [macchina a stati dell'handshake](/it/docs/stdlib/net/tls/handshake),
  [catalogo delle estensioni](/it/docs/stdlib/net/tls/extensions),
  [key schedule](/it/docs/stdlib/net/tls/keyschedule) e
  [livello record](/it/docs/stdlib/net/tls/record-layer).

## Panoramica dell'architettura {#architecture-overview}

Il trasporto, la protezione dei pacchetti, il rilevamento delle perdite e il
controllo di congestione (NewReno, CUBIC, BBR), l'handshake TLS 1.3 e i codec
HTTP/3 + QPACK sono implementati in puro Verum senza shim verso librerie C
QUIC esterne. I punti di ingresso attivi del runtime in puro Verum sono
esportati da `core.net.quic` (`QuicConnection`, `QuicListener`, `QuicStream`,
`QuicConfig`) e `core.net.http3` (`Http3Client`, `Http3Server`,
`Http3Request`, `Http3Response`, `QpackEncoder`, `QpackDecoder`), insieme alle
facciate di protocollo tipizzate in `core.net.quic.api` (`QuicClient`,
`QuicServer`) e `core.net.h3.{client, server}` (`H3Client`, `H3Server`).

## Esempi nel Cookbook {#cookbook-examples}

Per esempi eseguibili di client e server, consulta:

- [`quic-client`](/it/docs/cookbook/quic-client)
- [`quic-server`](/it/docs/cookbook/quic-server)
- [`h3-client`](/it/docs/cookbook/h3-client)
- [`h3-server`](/it/docs/cookbook/h3-server)

## Stato di conformità {#conformance-status}

Lo stato di conformità per singolo modulo e le limitazioni note sono
tracciati nelle rispettive pagine
[`core.net.quic`](/it/docs/stdlib/net/quic),
[`core.net.h3`](/it/docs/stdlib/net/http3) e
[`core.net.tls13`](/it/docs/stdlib/net/tls), nonché in `core-tests/INVENTORY.md`.
