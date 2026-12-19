---
title: "QUIC та HTTP/3 — перенаправлення"
description: "Чистий стек QUIC v1 на Verum (RFC: охоплена підмножина/9002) + HTTP/3 (RFC 9114) + QPACK (RFC 9204) тепер розміщено в окремих розділах."
status: undocumented
locale: "uk"
canonicalId: "stdlib/quic-http3"
canonicalSha256: "41b5f9c422ef990a"
slug: "/uk/docs/stdlib/quic-http3"
---

# QUIC та HTTP/3 {#quic-and-http-3}

Документацію щодо QUIC + HTTP/3 перенесено до окремих розділів стеку, які
відображають реальну структуру реалізації:

- **[`core.net.quic`](/uk/docs/stdlib/net/quic/)** — транспорт QUIC v1 (RFC
  9000 / 9001 / 9002) із детальними сторінками для
  [фреймів](/uk/docs/stdlib/net/quic/frames),
  [пакетів](/uk/docs/stdlib/net/quic/packets),
  [криптографії](/uk/docs/stdlib/net/quic/crypto),
  [параметрів транспорту](/uk/docs/stdlib/net/quic/transport-params) та
  [відновлення](/uk/docs/stdlib/net/quic/recovery).
- **[`core.net.tls13`](/uk/docs/stdlib/net/tls/)** — рукостискання TLS 1.3, яке
  переносять пакети QUIC Initial та Handshake всередині фреймів CRYPTO; сторінки
  для [скінченного автомата рукостискання](/uk/docs/stdlib/net/tls/handshake),
  [каталогу розширень](/uk/docs/stdlib/net/tls/extensions),
  [розкладу ключів](/uk/docs/stdlib/net/tls/keyschedule) та
  [шару записів](/uk/docs/stdlib/net/tls/record-layer).
- **[`core.net.h3`](/uk/docs/stdlib/net/http3/)** — HTTP/3 + QPACK поверх
  QUIC зі сторінками для [фреймів](/uk/docs/stdlib/net/http3/frames),
  [QPACK](/uk/docs/stdlib/net/http3/qpack),
  [пріоритетів](/uk/docs/stdlib/net/http3/priority) та
  [серверного push](/uk/docs/stdlib/net/http3/server-push).

## Чому розділено {#why-the-split}

Попередній односторінковий макет документував версію на інтринсиках, що
делегувала роботу quiche / msquic / lsquic. Поточна реалізація є **повністю на
чистому Verum** від початку до кінця: кодек фреймів, криптографія пакетів
(AEAD + захист заголовків), виявлення втрат + керування перевантаженням
(NewReno / CUBIC / BBR), кодер / декодер QPACK і рукостискання TLS 1.3, яке
керує розкладом ключів. Кожен шар має власний побайтно точний набір тестів KAT,
віддзеркалений у `vcs/specs/L2-standard/net/`.

Високорівневим фасадом досі є `core.net.quic.api.{QuicClient, QuicServer}`;
семантика не змінилася.

## Де міститься високорівневий фасад {#where-the-high-level-facade-lives}

Див. рецепти збірника рецептів
[`quic-client`](/uk/docs/cookbook/quic-client),
[`quic-server`](/uk/docs/cookbook/quic-server),
[`h3-client`](/uk/docs/cookbook/h3-client) та
[`h3-server`](/uk/docs/cookbook/h3-server), щоб побачити готові до запуску
приклади клієнта й сервера, які безпосередньо використовують
`core.net.quic.api` + `core.net.h3.client` + `core.net.h3.server`.

## Статус {#status}

| Шар | Тести L2 | Проходження | V-теореми |
|-----|---------:|-------------|-----------|
| `core.net.tls13` | 76 | 100 % | V1, V2, V8 |
| `core.net.quic` | 128 | 100 % | V3, V4, V5, V6, V7, V9 |
| `core.net.h3` | 24 | 100 % | — |
| `core.security.x509` | 31 | 100 % | V10 |
| RFC 8448 + 9001 KATs | 6 | 100 % | — |

Усі десять зобов'язань верифікації з типами-уточненнями (V1–V10) підтверджено
шаром SMT як теореми `verify-pass`. Повний набір тестів успішно проходить через
`cd vcs && make test-l2`.
