---
title: "QUIC і HTTP/3 — перенаправлення"
description: "Посилання на спеціалізовані розділи документації стека QUIC v1 (RFC 9000/9001/9002), TLS 1.3 та HTTP/3 (RFC 9114) + QPACK (RFC 9204) чистою мовою Verum."
status: partial
locale: "uk"
canonicalId: "stdlib/quic-http3"
canonicalSha256: "5d6701f2c1c46126"
slug: "/uk/docs/stdlib/quic-http3"
---

# QUIC і HTTP/3 {#quic-and-http-3}

Документація для стека Verum чистою мовою Verum — QUIC v1 (RFC 9000, RFC 9001, RFC 9002), TLS 1.3 та HTTP/3 (RFC 9114) + QPACK (RFC 9204) — міститься в окремих довідкових розділах, що дзеркально відтворюють структуру модулів `core.net.*`:

- **[`core.net.quic`](/uk/docs/stdlib/net/quic)** — транспорт QUIC v1 (RFC
  9000 / 9001 / 9002) з окремими сторінками для
  [кадрів](/uk/docs/stdlib/net/quic/frames),
  [пакетів](/uk/docs/stdlib/net/quic/packets),
  [криптографії](/uk/docs/stdlib/net/quic/crypto),
  [параметрів транспорту](/uk/docs/stdlib/net/quic/transport-params) та
  [відновлення](/uk/docs/stdlib/net/quic/recovery).
- **[`core.net.h3`](/uk/docs/stdlib/net/http3)** — HTTP/3 (RFC 9114) і
  QPACK (RFC 9204) поверх QUIC з окремими сторінками для
  [кадрів](/uk/docs/stdlib/net/http3/frames),
  [QPACK](/uk/docs/stdlib/net/http3/qpack),
  [пріоритетів](/uk/docs/stdlib/net/http3/priority) та
  [серверного push](/uk/docs/stdlib/net/http3/server-push).
- **[`core.net.tls13`](/uk/docs/stdlib/net/tls)** — рукопотискання TLS 1.3, що передається
  всередині кадрів `CRYPTO` у QUIC, з окремими сторінками для
  [кінцевого автомата рукопотискання](/uk/docs/stdlib/net/tls/handshake),
  [каталогу розширень](/uk/docs/stdlib/net/tls/extensions),
  [розкладу ключів](/uk/docs/stdlib/net/tls/keyschedule) та
  [рівня записів](/uk/docs/stdlib/net/tls/record-layer).

## Огляд архітектури {#architecture-overview}

Транспорт, захист пакетів, виявлення втрат і керування перевантаженням
(NewReno, CUBIC, BBR), рукостискання TLS 1.3 та кодеки HTTP/3 + QPACK
реалізовано чистою мовою Verum без зовнішніх C-прошарків бібліотек QUIC.
Робочі точки входу середовища виконання на чистому Verum експортуються з
`core.net.quic` (`QuicConnection`, `QuicListener`, `QuicStream`, `QuicConfig`)
і `core.net.http3` (`Http3Client`, `Http3Server`, `Http3Request`,
`Http3Response`, `QpackEncoder`, `QpackDecoder`) поряд із типізованими
протокольними фасадами в `core.net.quic.api` (`QuicClient`, `QuicServer`) та
`core.net.h3.{client, server}` (`H3Client`, `H3Server`).

## Приклади з книги рецептів {#cookbook-examples}

Приклади запуску клієнта та сервера дивіться тут:

- [`quic-client`](/uk/docs/cookbook/quic-client)
- [`quic-server`](/uk/docs/cookbook/quic-server)
- [`h3-client`](/uk/docs/cookbook/h3-client)
- [`h3-server`](/uk/docs/cookbook/h3-server)

## Статус відповідності {#conformance-status}

Статус відповідності для кожного модуля та відомі обмеження відстежуються на окремих сторінках [`core.net.quic`](/uk/docs/stdlib/net/quic), [`core.net.h3`](/uk/docs/stdlib/net/http3) і [`core.net.tls13`](/uk/docs/stdlib/net/tls), а також у `core-tests/INVENTORY.md`.
