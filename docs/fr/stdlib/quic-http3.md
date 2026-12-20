---
title: "QUIC et HTTP/3 — redirection"
description: "Pointeur vers les sections de documentation dédiées à la pile QUIC v1 (RFC 9000/9001/9002), TLS 1.3 et HTTP/3 (RFC 9114) + QPACK (RFC 9204) en Verum pur."
status: partial
locale: "fr"
canonicalId: "stdlib/quic-http3"
canonicalSha256: "5d6701f2c1c46126"
slug: "/fr/docs/stdlib/quic-http3"
---

# QUIC et HTTP/3 {#quic-and-http-3}

La documentation de la pile QUIC v1 (RFC 9000, RFC 9001, RFC 9002),
TLS 1.3 et HTTP/3 (RFC 9114) + QPACK (RFC 9204) en Verum pur se trouve
dans des sections de référence dédiées qui reflètent l’organisation des
modules `core.net.*` :

- **[`core.net.quic`](/fr/docs/stdlib/net/quic)** — transport QUIC v1 (RFC
  9000 / 9001 / 9002), avec des pages dédiées pour les
  [trames](/fr/docs/stdlib/net/quic/frames), les
  [paquets](/fr/docs/stdlib/net/quic/packets), la
  [cryptographie](/fr/docs/stdlib/net/quic/crypto), les
  [paramètres de transport](/fr/docs/stdlib/net/quic/transport-params) et la
  [reprise sur perte](/fr/docs/stdlib/net/quic/recovery).
- **[`core.net.h3`](/fr/docs/stdlib/net/http3)** — HTTP/3 (RFC 9114) et
  QPACK (RFC 9204) au-dessus de QUIC, avec des pages dédiées pour les
  [trames](/fr/docs/stdlib/net/http3/frames),
  [QPACK](/fr/docs/stdlib/net/http3/qpack), la
  [priorité](/fr/docs/stdlib/net/http3/priority) et le
  [server push](/fr/docs/stdlib/net/http3/server-push).
- **[`core.net.tls13`](/fr/docs/stdlib/net/tls)** — négociation TLS 1.3
  transportée dans des trames `CRYPTO` QUIC, avec des pages dédiées pour la
  [machine à états de négociation](/fr/docs/stdlib/net/tls/handshake), le
  [catalogue d’extensions](/fr/docs/stdlib/net/tls/extensions), la
  [dérivation de clés](/fr/docs/stdlib/net/tls/keyschedule) et la
  [couche d’enregistrement](/fr/docs/stdlib/net/tls/record-layer).

## Aperçu de l’architecture {#architecture-overview}

Le transport, la protection des paquets, la détection des pertes et le
contrôle de congestion (NewReno, CUBIC, BBR), la négociation TLS 1.3
ainsi que les codecs HTTP/3 + QPACK sont implémentés en Verum pur, sans
couche intermédiaire vers des bibliothèques QUIC en C externes. Les points
d’entrée d’exécution en Verum pur sont exportés depuis `core.net.quic`
(`QuicConnection`, `QuicListener`, `QuicStream`, `QuicConfig`) et
`core.net.http3` (`Http3Client`, `Http3Server`, `Http3Request`,
`Http3Response`, `QpackEncoder`, `QpackDecoder`), aux côtés des façades
protocolaires typées dans `core.net.quic.api` (`QuicClient`, `QuicServer`)
et `core.net.h3.{client, server}` (`H3Client`, `H3Server`).

## Exemples du Cookbook {#cookbook-examples}

Pour des exemples exécutables de clients et de serveurs, consultez :

- [`quic-client`](/fr/docs/cookbook/quic-client)
- [`quic-server`](/fr/docs/cookbook/quic-server)
- [`h3-client`](/fr/docs/cookbook/h3-client)
- [`h3-server`](/fr/docs/cookbook/h3-server)

## Statut de conformité {#conformance-status}

Le statut de conformité par module et les limitations connues sont suivis
sur les pages individuelles [`core.net.quic`](/fr/docs/stdlib/net/quic),
[`core.net.h3`](/fr/docs/stdlib/net/http3) et
[`core.net.tls13`](/fr/docs/stdlib/net/tls) ainsi que dans
`core-tests/INVENTORY.md`.
