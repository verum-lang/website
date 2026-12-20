---
title: "QUIC und HTTP/3 — Weiterleitung"
description: "Verweis auf die dedizierten Dokumentationsabschnitte zu reinem Verum-QUIC v1 (RFC 9000/9001/9002), TLS 1.3 sowie HTTP/3 (RFC 9114) + QPACK (RFC 9204)."
status: partial
locale: "de"
canonicalId: "stdlib/quic-http3"
canonicalSha256: "5d6701f2c1c46126"
slug: "/de/docs/stdlib/quic-http3"
---

# QUIC und HTTP/3 {#quic-and-http-3}

Die Dokumentation für Verums reinen Verum-Stack aus QUIC v1 (RFC 9000, RFC 9001, RFC 9002),
TLS 1.3 sowie HTTP/3 (RFC 9114) + QPACK (RFC 9204) befindet sich in eigenen
Referenzabschnitten, die das Modullayout von `core.net.*` widerspiegeln:

- **[`core.net.quic`](/de/docs/stdlib/net/quic)** — QUIC-v1-Transport (RFC
  9000 / 9001 / 9002), mit eigenen Seiten zu
  [Frames](/de/docs/stdlib/net/quic/frames),
  [Paketen](/de/docs/stdlib/net/quic/packets),
  [Kryptografie](/de/docs/stdlib/net/quic/crypto),
  [Transportparametern](/de/docs/stdlib/net/quic/transport-params) und
  [Wiederherstellung](/de/docs/stdlib/net/quic/recovery).
- **[`core.net.h3`](/de/docs/stdlib/net/http3)** — HTTP/3 (RFC 9114) und
  QPACK (RFC 9204) über QUIC, mit eigenen Seiten zu
  [Frames](/de/docs/stdlib/net/http3/frames),
  [QPACK](/de/docs/stdlib/net/http3/qpack),
  [Priorität](/de/docs/stdlib/net/http3/priority) und
  [Server-Push](/de/docs/stdlib/net/http3/server-push).
- **[`core.net.tls13`](/de/docs/stdlib/net/tls)** — TLS-1.3-Handshake innerhalb
  von QUIC-`CRYPTO`-Frames, mit eigenen Seiten zur
  [Handshake-Zustandsmaschine](/de/docs/stdlib/net/tls/handshake),
  zum [Erweiterungskatalog](/de/docs/stdlib/net/tls/extensions),
  zur [Schlüsselableitung](/de/docs/stdlib/net/tls/keyschedule) und
  zur [Record-Schicht](/de/docs/stdlib/net/tls/record-layer).

## Architekturüberblick {#architecture-overview}

Der Transport, der Paketschutz, die Verlusterkennung und Überlastkontrolle
(NewReno, CUBIC, BBR), der TLS-1.3-Handshake sowie die HTTP/3- + QPACK-Codecs
sind in reinem Verum ohne externe C-QUIC-Bibliotheks-Shims implementiert.
Die aktiven Laufzeit-Einstiegspunkte in reinem Verum werden aus
`core.net.quic` (`QuicConnection`, `QuicListener`, `QuicStream`, `QuicConfig`)
und `core.net.http3` (`Http3Client`, `Http3Server`, `Http3Request`,
`Http3Response`, `QpackEncoder`, `QpackDecoder`) exportiert, neben den
typisierten Protokollfassaden in `core.net.quic.api` (`QuicClient`,
`QuicServer`) und `core.net.h3.{client, server}` (`H3Client`, `H3Server`).

## Cookbook-Beispiele {#cookbook-examples}

Ausführbare Client- und Server-Beispiele finden Sie unter:

- [`quic-client`](/de/docs/cookbook/quic-client)
- [`quic-server`](/de/docs/cookbook/quic-server)
- [`h3-client`](/de/docs/cookbook/h3-client)
- [`h3-server`](/de/docs/cookbook/h3-server)

## Konformitätsstatus {#conformance-status}

Der Konformitätsstatus je Modul sowie bekannte Einschränkungen werden auf den
einzelnen Seiten zu [`core.net.quic`](/de/docs/stdlib/net/quic),
[`core.net.h3`](/de/docs/stdlib/net/http3) und
[`core.net.tls13`](/de/docs/stdlib/net/tls) sowie in
`core-tests/INVENTORY.md` nachgeführt.
