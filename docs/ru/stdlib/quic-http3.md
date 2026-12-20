---
title: QUIC и HTTP/3 — перенаправление
description: Указатель на отдельные разделы документации по стеку чистого Verum — QUIC v1 (RFC 9000/9001/9002), TLS 1.3 и HTTP/3 (RFC 9114) + QPACK (RFC 9204).
status: partial
locale: "ru"
canonicalId: "stdlib/quic-http3"
canonicalSha256: "5d6701f2c1c46126"
slug: "/ru/docs/stdlib/quic-http3"
---

# QUIC и HTTP/3 {#quic-and-http-3}

Документация по стеку на чистом Verum — QUIC v1 (RFC 9000, RFC 9001, RFC 9002),
TLS 1.3 и HTTP/3 (RFC 9114) + QPACK (RFC 9204) — размещена в отдельных
справочных разделах, повторяющих структуру модулей `core.net.*`:

- **[`core.net.quic`](/ru/docs/stdlib/net/quic)** — транспорт QUIC v1 (RFC
  9000 / 9001 / 9002), с отдельными страницами для
  [фреймов](/ru/docs/stdlib/net/quic/frames),
  [пакетов](/ru/docs/stdlib/net/quic/packets),
  [криптографии](/ru/docs/stdlib/net/quic/crypto),
  [параметров транспорта](/ru/docs/stdlib/net/quic/transport-params) и
  [восстановления потерь](/ru/docs/stdlib/net/quic/recovery).
- **[`core.net.h3`](/ru/docs/stdlib/net/http3)** — HTTP/3 (RFC 9114) и
  QPACK (RFC 9204) поверх QUIC, с отдельными страницами для
  [фреймов](/ru/docs/stdlib/net/http3/frames),
  [QPACK](/ru/docs/stdlib/net/http3/qpack),
  [приоритетов](/ru/docs/stdlib/net/http3/priority) и
  [серверного push](/ru/docs/stdlib/net/http3/server-push).
- **[`core.net.tls13`](/ru/docs/stdlib/net/tls)** — рукопожатие TLS 1.3,
  передаваемое внутри фреймов QUIC `CRYPTO`, с отдельными страницами для
  [конечного автомата рукопожатия](/ru/docs/stdlib/net/tls/handshake),
  [каталога расширений](/ru/docs/stdlib/net/tls/extensions),
  [расписания ключей](/ru/docs/stdlib/net/tls/keyschedule) и
  [уровня записей](/ru/docs/stdlib/net/tls/record-layer).

## Обзор архитектуры {#architecture-overview}

Транспорт, защита пакетов, обнаружение потерь и управление перегрузкой
(NewReno, CUBIC, BBR), рукопожатие TLS 1.3 и кодеки HTTP/3 + QPACK
реализованы на чистом Verum без прослоек к внешним C-библиотекам QUIC.
Рабочие точки входа среды выполнения на чистом Verum экспортируются из
`core.net.quic` (`QuicConnection`, `QuicListener`, `QuicStream`, `QuicConfig`)
и `core.net.http3` (`Http3Client`, `Http3Server`, `Http3Request`,
`Http3Response`, `QpackEncoder`, `QpackDecoder`) наряду с типизированными
протокольными фасадами в `core.net.quic.api` (`QuicClient`, `QuicServer`) и
`core.net.h3.{client, server}` (`H3Client`, `H3Server`).

## Примеры из книги рецептов {#cookbook-examples}

Запускаемые примеры клиента и сервера см. в разделах:

- [`quic-client`](/ru/docs/cookbook/quic-client)
- [`quic-server`](/ru/docs/cookbook/quic-server)
- [`h3-client`](/ru/docs/cookbook/h3-client)
- [`h3-server`](/ru/docs/cookbook/h3-server)

## Статус соответствия {#conformance-status}

Статус соответствия по каждому модулю и известные ограничения отслеживаются на
отдельных страницах [`core.net.quic`](/ru/docs/stdlib/net/quic),
[`core.net.h3`](/ru/docs/stdlib/net/http3) и
[`core.net.tls13`](/ru/docs/stdlib/net/tls), а также в
`core-tests/INVENTORY.md`.
