---
sidebar_position: 38
title: "Стек QUIC, HTTP/3 и TLS 1.3"
description: "Обзор транспортного стека на чистом Verum: QUIC v1 (RFC 9000/9001/9002), TLS 1.3 (RFC 8446) и HTTP/3 (RFC 9114) + QPACK (RFC 9204)."
status: partial
status_detail: "TLS 1.3 на чистом Verum (включая клиентский и серверный конечные автоматы рукопожатия и сессии TlsClient/TlsServer с типизированным состоянием), QUIC v1, сетевые кодеки HTTP/3/QPACK, а также серверные адаптеры HTTP/3 и TLS для Weft реализованы в core.net.{tls13, quic, h3, http3, weft}; покрытие соответствия охватывает подмодули констант и кодеков со статусом stable и частичное (partial) покрытие времени выполнения."
locale: "ru"
canonicalId: "stdlib/quic-http3"
canonicalSha256: "f456cd893a0f7a0b"
slug: "/ru/docs/stdlib/quic-http3"
---

# Стек QUIC, HTTP/3 и TLS 1.3 {#quic-http-3-tls-1-3-stack}

Verum поставляет полноценный современный транспортный стек на чистом Verum на уровне **Ring 5 — domain** (`core/rings.toml`), построенный поверх криптографических примитивов Ring 1.5 (`core.security.{aead, cipher, ecc}`, `core.security.kdf.{hkdf, pbkdf2}`, `core.hash`, `core.mac`) и сокетов UDP/TCP V-LLSI без внешних библиотек TLS или QUIC на C.

## Выбор транспортного уровня {#choosing-a-transport-layer}

| Задача | Что использовать | Модуль |
| --- | --- | --- |
| Прикладной клиент или сервер HTTP/3 поверх QUIC v1 со сжатием заголовков QPACK | `Http3Client`, `Http3Server` | `core.net.http3` |
| Сырые мультиплексированные двунаправленные и однонаправленные потоки QUIC v1 поверх UDP | `QuicConnection`, `QuicListener`, `QuicStream`, `QuicConfig` | `core.net.quic` |
| Шифрованные потоки байтов TLS 1.3 поверх TCP | `TlsStream`, `TlsConnector`, `TlsAcceptor`, `TlsConfig` | `core.net.tls` |
| Детерминированные конечные автоматы протоколов sans-I/O для собственных циклов событий, прокси-серверов или DST | `core.net.tls13.*`, `core.net.quic.{packet, frame, recovery}`, `core.net.h3.*` | Сетевые движки sans-I/O |
| HTTP/2 поверх TCP+TLS или полноценная маршрутизация сервера Weft для HTTP/1.1–3 | [`core.net.http2`](/ru/docs/stdlib/http2) или [`core.net.weft`](/ru/docs/stdlib/net/weft/overview) | Смежные модули HTTP |

## Уровни протоколов {#protocol-layering}

```mermaid
flowchart TB
    APP["Application / Weft Server (core.net.weft.{http3, h3})"]
    H3["HTTP/3 + QPACK (core.net.http3 runtime & core.net.h3 wire engine)"]
    QUIC["QUIC v1 Transport (core.net.quic: streams, packets, recovery, CC)"]
    TLS["TLS 1.3 Handshake & Key Schedule (core.net.tls13)"]
    UDP["UDP Transport (core.net.udp / core.net.quic.transport)"]
    SYS["V-LLSI Platform Syscalls (core.sys)"]

    APP --> H3
    H3 --> QUIC
    QUIC <--> TLS
    QUIC --> UDP
    UDP --> SYS
```

В отличие от TCP+TLS, где TLS кадрирует записи непосредственно поверх потока байтов, QUIC переносит сообщения рукопожатия TLS 1.3 внутри фреймов `CRYPTO` и использует расписание ключей TLS 1.3 (`core.net.tls13.keyschedule`) для выведения ключей защиты пакетов и защиты заголовков QUIC (`core.net.quic.crypto`).

## Быстрый старт: клиентский запрос HTTP/3 {#quick-start-http-3-client-request}

`core.net.http3.Http3Client` открывает соединение QUIC v1 (согласуя ALPN `"h3"`), устанавливает однонаправленные управляющий поток HTTP/3 и потоки QPACK и отправляет запросы по двунаправленным потокам QUIC:

```verum
mount core.net.addr.{SocketAddr};
mount core.net.http.{Method};
mount core.net.http2.hpack.{HeaderField};
mount core.net.quic.{QuicConfig};
mount core.net.http3.{Http3Client, Http3Error};

async fn fetch_h3(peer: &SocketAddr) -> Result<Text, Http3Error> {
    let config = QuicConfig.client(&"example.com")
        .with_alpn(&["h3"]);

    let client = Http3Client.connect(peer, config).await?;
    let headers: List<HeaderField> = List.new();
    let resp = client.request(Method.Get, &"/health", &headers, b"").await?;
    let body = Text.from_utf8_lossy(resp.body.as_slice());
    client.close().await?;
    Result.Ok(body)
}
```

Для сырых мультиплексированных потоков QUIC без кадрирования HTTP/3 подключайтесь через `core.net.quic.QuicConnection.connect(&peer, config)` и открывайте потоки с помощью `conn.open_bidi_stream().await` или `conn.open_uni_stream().await`.

## Запускаемый быстрый старт {#quick-start}

Вы можете локально опробовать конфигурацию QUIC sans-I/O, валидацию идентификатора соединения и примитивы настроек HTTP/3 без открытия сокета:

```verum
mount core.net.h3.settings.{H3Settings};
mount core.net.quic.{QuicConfig};
mount core.net.quic.connection_id.{ConnectionId};

fn main() {
    let _cfg = QuicConfig.client(&"example.com").with_alpn(&["h3"]);
    let cid = ConnectionId.from_bytes(b"h3-demo").unwrap();
    let settings = H3Settings.defaults().with_field_section_limit(16_384_u64).unwrap();
    assert_eq(cid.len(), 7);
    assert_eq(settings.field_section_limit(), Maybe.Some(16_384_u64));
    print(f"quic-http3 overview ok: cid={cid.len()}B\n");
}
```

## Справочные разделы {#reference-sections}

Каждый уровень протокола имеет собственный многостраничный справочник, повторяющий дерево модулей `core.net.*`:

| Уровень | Модуль(и) | Справочный раздел | Подстраницы |
| --- | --- | --- | --- |
| **TLS 1.3** | `core.net.tls13` (и потоковая обёртка `core.net.tls`) | [`core.net.tls13`](/ru/docs/stdlib/net/tls/) | [Рукопожатие](/ru/docs/stdlib/net/tls/handshake), [Расширения](/ru/docs/stdlib/net/tls/extensions), [Расписание ключей](/ru/docs/stdlib/net/tls/keyschedule), [Уровень записей](/ru/docs/stdlib/net/tls/record-layer) |
| **QUIC v1** | `core.net.quic` | [`core.net.quic`](/ru/docs/stdlib/net/quic/) | [Фреймы](/ru/docs/stdlib/net/quic/frames), [Пакеты](/ru/docs/stdlib/net/quic/packets), [Криптография](/ru/docs/stdlib/net/quic/crypto), [Параметры транспорта](/ru/docs/stdlib/net/quic/transport-params), [Восстановление](/ru/docs/stdlib/net/quic/recovery) |
| **HTTP/3 и QPACK** | `core.net.h3` и `core.net.http3` | [`core.net.h3` / `core.net.http3`](/ru/docs/stdlib/net/http3/) | [Фреймы](/ru/docs/stdlib/net/http3/frames), [QPACK](/ru/docs/stdlib/net/http3/qpack), [Приоритеты](/ru/docs/stdlib/net/http3/priority), [Серверный push](/ru/docs/stdlib/net/http3/server-push) |

## Высокоуровневая среда выполнения против движков протоколов sans-I/O {#high-level-runtime-vs-sans-i-o-protocol-engines}

| Уровень | Высокоуровневый асинхронный API среды выполнения | Сетевой движок и конечные автоматы sans-I/O |
| --- | --- | --- |
| **TLS 1.3** | `core.net.tls.{TlsStream, TlsConnector, TlsAcceptor, TlsConfig}` | `core.net.tls13.{record, keyschedule, handshake, session}` |
| **QUIC v1** | `core.net.quic.{QuicConnection, QuicListener, QuicStream, QuicConfig}` | `core.net.quic.{packet, frame, crypto, recovery, stream_sm, connection_sm, api, transport}` |
| **HTTP/3** | `core.net.http3.{Http3Client, Http3Server}` | `core.net.h3.{connection, frame, settings, priority, push, streaming, webtransport, qpack, client, server}` |

Выбирайте высокоуровневые API среды выполнения при написании сетевых приложений. Используйте движки протоколов sans-I/O напрямую при встраивании в собственные циклы событий, написании детерминированных симуляционных тестов или создании прокси-серверов и анализаторов протоколов.

## Примеры в книге рецептов {#cookbook-examples}

- [`quic-client`](/ru/docs/cookbook/quic-client) — открытие соединения QUIC v1 и обмен данными по двунаправленным потокам.
- [`quic-server`](/ru/docs/cookbook/quic-server) — привязка `QuicListener` и приём мультиплексированных потоков.
- [`h3-client`](/ru/docs/cookbook/h3-client) — отправка запросов HTTP/3 поверх QUIC.
- [`h3-server`](/ru/docs/cookbook/h3-server) — обслуживание ответов HTTP/3 с помощью `Http3Server`.

## Статус {#status}

| Уровень / модуль | Статус | Набор тестов соответствия |
| --- | --- | --- |
| `core.net.tls` | **partial** | [core-tests/net/tls](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls) |
| `core.net.tls13` | **partial** | [core-tests/net/tls13](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13) — записи, расписание ключей, рукопожатия `ClientSm` / `ServerSm` и сессии `TlsClient` / `TlsServer` с типизированным состоянием |
| `core.net.quic` | **partial** | [core-tests/net/quic](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic) |
| `core.net.h3` | **partial** | [core-tests/net/h3](https://github.com/verum-lang/verum/tree/main/core-tests/net/h3) |
| `core.net.http3` | **partial** | [core-tests/net/http3](https://github.com/verum-lang/verum/tree/main/core-tests/net/http3) |
| `core.net.http3.qpack` | **stable** | [core-tests/net/http3/qpack](https://github.com/verum-lang/verum/tree/main/core-tests/net/http3/qpack) |
| `core.net.weft.{h3, tls}` | **partial** | [core-tests/net/weft/h3](https://github.com/verum-lang/verum/tree/main/core-tests/net/weft/h3) и [core-tests/net/weft/tls](https://github.com/verum-lang/verum/tree/main/core-tests/net/weft/tls) — `WeftH3Config` / `WeftH3RequestHandler` и `TlsHttp1Runner` |

## См. также {#see-also}

- [`core.net`](/ru/docs/stdlib/net) — обзор сетевой подсистемы, TCP, UDP, DNS, HTTP/1.1 и потоковая обёртка TLS.
- [`core.net.http2`](/ru/docs/stdlib/http2) — кадрирование HTTP/2 и HPACK поверх TCP+TLS.
- [`core.net.weft`](/ru/docs/stdlib/net/weft/overview) — фреймворк HTTP-сервера с интеграцией HTTP/1.1, HTTP/2 и HTTP/3.
