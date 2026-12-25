---
title: "QUIC i HTTP/3 — przekierowanie"
description: "Odnośnik do dedykowanych sekcji dokumentacji stosu QUIC v1 (RFC 9000/9001/9002), TLS 1.3 oraz HTTP/3 (RFC 9114) + QPACK (RFC 9204) w czystym Verum."
status: partial
locale: "pl"
canonicalId: "stdlib/quic-http3"
canonicalSha256: "5d6701f2c1c46126"
slug: "/pl/docs/stdlib/quic-http3"
---

# QUIC i HTTP/3 {#quic-and-http-3}

Dokumentacja stosu QUIC v1 (RFC 9000, RFC 9001, RFC 9002), TLS 1.3 oraz
HTTP/3 (RFC 9114) + QPACK (RFC 9204) w czystym Verum znajduje się w dedykowanych
sekcjach referencyjnych odzwierciedlających strukturę modułów `core.net.*`:

- **[`core.net.quic`](/pl/docs/stdlib/net/quic)** — transport QUIC v1 (RFC
  9000 / 9001 / 9002), z dedykowanymi stronami dla
  [ramek](/pl/docs/stdlib/net/quic/frames),
  [pakietów](/pl/docs/stdlib/net/quic/packets),
  [kryptografii](/pl/docs/stdlib/net/quic/crypto),
  [parametrów transportowych](/pl/docs/stdlib/net/quic/transport-params) oraz
  [odzyskiwania po utracie pakietów](/pl/docs/stdlib/net/quic/recovery).
- **[`core.net.h3`](/pl/docs/stdlib/net/http3)** — HTTP/3 (RFC 9114) i
  QPACK (RFC 9204) osadzone na warstwie QUIC, z dedykowanymi stronami dla
  [ramek](/pl/docs/stdlib/net/http3/frames),
  [QPACK](/pl/docs/stdlib/net/http3/qpack),
  [priorytetów](/pl/docs/stdlib/net/http3/priority) oraz
  [wypychania przez serwer (server push)](/pl/docs/stdlib/net/http3/server-push).
- **[`core.net.tls13`](/pl/docs/stdlib/net/tls)** — uzgadnianie (handshake)
  TLS 1.3 przenoszone wewnątrz ramek `CRYPTO` protokołu QUIC, z dedykowanymi
  stronami dla [automatu stanów uzgadniania](/pl/docs/stdlib/net/tls/handshake),
  [katalogu rozszerzeń](/pl/docs/stdlib/net/tls/extensions),
  [harmonogramu kluczy](/pl/docs/stdlib/net/tls/keyschedule) oraz
  [warstwy rekordów](/pl/docs/stdlib/net/tls/record-layer).

## Przegląd architektury {#architecture-overview}

Warstwa transportowa, ochrona pakietów, wykrywanie utraty pakietów i kontrola
przeciążeń (NewReno, CUBIC, BBR), uzgadnianie TLS 1.3 oraz kodeki HTTP/3 + QPACK
zostały zaimplementowane w czystym Verum bez zewnętrznych warstw pośrednich
bibliotek QUIC w języku C. Aktywne punkty wejścia czasu wykonania w czystym Verum
są eksportowane przez `core.net.quic` (`QuicConnection`, `QuicListener`,
`QuicStream`, `QuicConfig`) oraz `core.net.http3` (`Http3Client`, `Http3Server`,
`Http3Request`, `Http3Response`, `QpackEncoder`, `QpackDecoder`), obok typowanych
fasad protokołów w `core.net.quic.api` (`QuicClient`, `QuicServer`) i
`core.net.h3.{client, server}` (`H3Client`, `H3Server`).

## Przykłady z poradnika Cookbook {#cookbook-examples}

Uruchamialne przykłady klienta i serwera znajdziesz tutaj:

- [`quic-client`](/pl/docs/cookbook/quic-client)
- [`quic-server`](/pl/docs/cookbook/quic-server)
- [`h3-client`](/pl/docs/cookbook/h3-client)
- [`h3-server`](/pl/docs/cookbook/h3-server)

## Status zgodności {#conformance-status}

Status zgodności poszczególnych modułów oraz znane ograniczenia są śledzone na
indywidualnych stronach [`core.net.quic`](/pl/docs/stdlib/net/quic),
[`core.net.h3`](/pl/docs/stdlib/net/http3) i
[`core.net.tls13`](/pl/docs/stdlib/net/tls) oraz w pliku
`core-tests/INVENTORY.md`.
