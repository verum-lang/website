---
title: "QUIC und HTTP/3 — Weiterleitung"
description: "Der reine Verum-Stack für QUIC v1 (RFC der abgedeckte Teilbereich/9002) + HTTP/3 (RFC 9114) + QPACK (RFC 9204) befindet sich jetzt in eigenen Abschnitten."
status: undocumented
locale: "de"
canonicalId: "stdlib/quic-http3"
canonicalSha256: "41b5f9c422ef990a"
slug: "/de/docs/stdlib/quic-http3"
---

# QUIC und HTTP/3 {#quic-and-http-3}

Die Dokumentation zu QUIC + HTTP/3 ist in eigene Stack-Abschnitte umgezogen,
die den tatsächlichen Aufbau der Implementierung widerspiegeln:

- **[`core.net.quic`](/de/docs/stdlib/net/quic/)** — QUIC-v1-Transport (RFC
  9000 / 9001 / 9002) mit vertiefenden Seiten für
  [Frames](/de/docs/stdlib/net/quic/frames),
  [Pakete](/de/docs/stdlib/net/quic/packets),
  [Kryptographie](/de/docs/stdlib/net/quic/crypto),
  [Transportparameter](/de/docs/stdlib/net/quic/transport-params) und
  [Wiederherstellung](/de/docs/stdlib/net/quic/recovery).
- **[`core.net.tls13`](/de/docs/stdlib/net/tls/)** — TLS-1.3-Handshake, den
  QUIC-Initial- und -Handshake-Pakete in CRYPTO-Frames transportieren; Seiten
  für den [Handshake-Zustandsautomaten](/de/docs/stdlib/net/tls/handshake),
  den [Erweiterungskatalog](/de/docs/stdlib/net/tls/extensions),
  den [Schlüsselplan](/de/docs/stdlib/net/tls/keyschedule) und
  die [Record-Schicht](/de/docs/stdlib/net/tls/record-layer).
- **[`core.net.h3`](/de/docs/stdlib/net/http3/)** — HTTP/3 + QPACK auf Basis
  von QUIC, mit Seiten für [Frames](/de/docs/stdlib/net/http3/frames),
  [QPACK](/de/docs/stdlib/net/http3/qpack),
  [Priorität](/de/docs/stdlib/net/http3/priority) und
  [Server Push](/de/docs/stdlib/net/http3/server-push).

## Warum die Aufteilung {#why-the-split}

Das frühere einseitige Layout dokumentierte eine durch Intrinsics gestützte
Version, die an quiche / msquic / lsquic delegierte. Die aktuelle Implementierung
ist durchgängig **reines Verum**: Frame-Codec, Paket-Kryptographie (AEAD +
Header-Schutz), Verlust-Erkennung + Überlastungssteuerung (NewReno /
CUBIC / BBR), QPACK-Encoder / -Decoder sowie der TLS-1.3-Handshake, der
den Schlüsselplan steuert. Jede Schicht hat ihre eigene bytegenaue KAT-Suite,
gespiegelt in `vcs/specs/L2-standard/net/`.

Die High-Level-Fassade ist weiterhin `core.net.quic.api.{QuicClient,
QuicServer}`; die Semantik hat sich nicht geändert.

## Wo sich die High-Level-Fassade befindet {#where-the-high-level-facade-lives}

Siehe die Cookbook-Rezepte
[`quic-client`](/de/docs/cookbook/quic-client),
[`quic-server`](/de/docs/cookbook/quic-server),
[`h3-client`](/de/docs/cookbook/h3-client) und
[`h3-server`](/de/docs/cookbook/h3-server) für ausführbare Client- und
Server-Beispiele, die `core.net.quic.api` + `core.net.h3.client` +
`core.net.h3.server` direkt verwenden.

## Status {#status}

| Schicht | L2-Tests | Bestanden | V-Theoreme |
|---------|---------:|-----------|------------|
| `core.net.tls13` | 76 | 100 % | V1, V2, V8 |
| `core.net.quic` | 128 | 100 % | V3, V4, V5, V6, V7, V9 |
| `core.net.h3` | 24 | 100 % | — |
| `core.security.x509` | 31 | 100 % | V10 |
| RFC 8448 + 9001 KATs | 6 | 100 % | — |

Alle zehn verfeinerungstypisierten Verifikationspflichten (V1–V10) werden
von der SMT-Schicht als `verify-pass`-Theoreme entladen. Grüner Build über
`cd vcs && make test-l2` gegen die vollständige Suite.
