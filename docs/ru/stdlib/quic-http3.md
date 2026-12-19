---
title: "QUIC и HTTP/3 — перенаправление"
description: "Реализованный полностью на Verum стек QUIC v1 (охваченное подмножество RFC/9002) + HTTP/3 (RFC 9114) + QPACK (RFC 9204) теперь находится в отдельных разделах."
status: undocumented
locale: "ru"
canonicalId: "stdlib/quic-http3"
canonicalSha256: "41b5f9c422ef990a"
slug: "/ru/docs/stdlib/quic-http3"
---

# QUIC и HTTP/3 {#quic-and-http-3}

Документация по QUIC + HTTP/3 перенесена в отдельные разделы стека,
которые зеркально отражают реальную структуру реализации:

- **[`core.net.quic`](/ru/docs/stdlib/net/quic/)** — транспорт QUIC v1 (RFC
  9000 / 9001 / 9002) с подробными страницами о
  [фреймах](/ru/docs/stdlib/net/quic/frames),
  [пакетах](/ru/docs/stdlib/net/quic/packets),
  [криптографии](/ru/docs/stdlib/net/quic/crypto),
  [параметрах транспорта](/ru/docs/stdlib/net/quic/transport-params) и
  [восстановлении](/ru/docs/stdlib/net/quic/recovery).
- **[`core.net.tls13`](/ru/docs/stdlib/net/tls/)** — рукопожатие TLS 1.3, которое
  пакеты QUIC Initial + Handshake переносят внутри фреймов CRYPTO; страницы
  для [конечного автомата рукопожатия](/ru/docs/stdlib/net/tls/handshake),
  [каталога расширений](/ru/docs/stdlib/net/tls/extensions),
  [расписания ключей](/ru/docs/stdlib/net/tls/keyschedule) и
  [уровня записей](/ru/docs/stdlib/net/tls/record-layer).
- **[`core.net.h3`](/ru/docs/stdlib/net/http3/)** — HTTP/3 + QPACK поверх
  QUIC, со страницами о [фреймах](/ru/docs/stdlib/net/http3/frames),
  [QPACK](/ru/docs/stdlib/net/http3/qpack),
  [приоритетах](/ru/docs/stdlib/net/http3/priority) и
  [серверном push](/ru/docs/stdlib/net/http3/server-push).

## Почему выполнено разделение {#why-the-split}

Более ранняя одностраничная схема документировала версию на базе интринсиков,
которая делегировала работу quiche / msquic / lsquic. Текущая реализация
написана **полностью на чистом Verum** от начала до конца: кодек фреймов, криптография пакетов (AEAD +
защита заголовков), обнаружение потерь + управление перегрузкой (NewReno /
CUBIC / BBR), кодер / декодер QPACK и рукопожатие TLS 1.3, которое
управляет расписанием ключей. Каждый уровень имеет собственный побайтово точный набор KAT-тестов,
отражённый в `vcs/specs/L2-standard/net/`.

Высокоуровневым фасадом по-прежнему остаётся `core.net.quic.api.{QuicClient,
QuicServer}`; семантика не изменилась.

## Где находится высокоуровневый фасад {#where-the-high-level-facade-lives}

См. рецепты книги рецептов:
[`quic-client`](/ru/docs/cookbook/quic-client),
[`quic-server`](/ru/docs/cookbook/quic-server),
[`h3-client`](/ru/docs/cookbook/h3-client) и
[`h3-server`](/ru/docs/cookbook/h3-server) с запускаемыми примерами клиента и
сервера, напрямую использующими `core.net.quic.api` + `core.net.h3.client` +
`core.net.h3.server`.

## Статус {#status}

| Слой | Тесты L2 | Пройдено | V-теоремы |
|------|---------:|----------|-----------|
| `core.net.tls13` | 76 | 100 % | V1, V2, V8 |
| `core.net.quic` | 128 | 100 % | V3, V4, V5, V6, V7, V9 |
| `core.net.h3` | 24 | 100 % | — |
| `core.security.x509` | 31 | 100 % | V10 |
| RFC 8448 + 9001 KAT | 6 | 100 % | — |

Все десять верификационных обязательств с типами-уточнениями (V1–V10)
подтверждены SMT-слоем как теоремы `verify-pass`. Сборка проходит успешно через
`cd vcs && make test-l2` на полном наборе тестов.
