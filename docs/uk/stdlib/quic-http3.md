---
sidebar_position: 38
title: "Стек QUIC, HTTP/3 і TLS 1.3"
description: "Огляд стека транспорту QUIC v1 (RFC 9000/9001/9002), TLS 1.3 (RFC 8446) і HTTP/3 (RFC 9114) + QPACK (RFC 9204) на чистому Verum."
status: partial
status_detail: "TLS 1.3 на чистому Verum (включно з клієнтським і серверним скінченними автоматами рукостискання та сесіями TlsClient/TlsServer із типізованим станом), QUIC v1, мережеві кодеки HTTP/3/QPACK, а також серверні адаптери HTTP/3 і TLS для Weft реалізовано в core.net.{tls13, quic, h3, http3, weft}; відповідність охоплює стабільні підмодулі мережевих констант і кодеків та часткове покриття часу виконання."
locale: "uk"
canonicalId: "stdlib/quic-http3"
canonicalSha256: "f456cd893a0f7a0b"
slug: "/uk/docs/stdlib/quic-http3"
---

# Стек QUIC, HTTP/3 і TLS 1.3 {#quic-http-3-tls-1-3-stack}

Verum постачає повний сучасний транспортний стек на чистому Verum на **Рівні 5 — domain** (`core/rings.toml`), побудований поверх криптографічних примітивів Рівня 1.5 (`core.security.{aead, cipher, ecc}`, `core.security.kdf.{hkdf, pbkdf2}`, `core.hash`, `core.mac`) та сокетів UDP/TCP V-LLSI без зовнішніх бібліотек C для TLS чи QUIC.

## Вибір транспортного рівня {#choosing-a-transport-layer}

| Потреба | Використовуйте | Модуль |
| --- | --- | --- |
| Прикладний клієнт або сервер HTTP/3 поверх QUIC v1 зі стисненням заголовків QPACK | `Http3Client`, `Http3Server` | `core.net.http3` |
| Сирі мультиплексовані двоспрямовані/односпрямовані потоки QUIC v1 поверх UDP | `QuicConnection`, `QuicListener`, `QuicStream`, `QuicConfig` | `core.net.quic` |
| Шифровані байтові потоки TLS 1.3 поверх TCP | `TlsStream`, `TlsConnector`, `TlsAcceptor`, `TlsConfig` | `core.net.tls` |
| Детерміновані скінченні автомати протоколів sans-I/O для власних циклів подій, проксі або DST | `core.net.tls13.*`, `core.net.quic.{packet, frame, recovery}`, `core.net.h3.*` | Мережеві рушії sans-I/O |
| HTTP/2 поверх TCP+TLS або повна маршрутизація сервера Weft для HTTP/1.1–3 | [`core.net.http2`](/uk/docs/stdlib/http2) або [`core.net.weft`](/uk/docs/stdlib/net/weft/overview) | Суміжні модулі HTTP |

## Шарування протоколів {#protocol-layering}

```mermaid
flowchart TB
    APP["Застосунок / Сервер Weft (core.net.weft.{http3, h3})"]
    H3["HTTP/3 + QPACK (середовище виконання core.net.http3 і мережевий рушій core.net.h3)"]
    QUIC["Транспорт QUIC v1 (core.net.quic: потоки, пакети, відновлення, CC)"]
    TLS["Рукостискання та розклад ключів TLS 1.3 (core.net.tls13)"]
    UDP["Транспорт UDP (core.net.udp / core.net.quic.transport)"]
    SYS["Платформні системні виклики V-LLSI (core.sys)"]

    APP --> H3
    H3 --> QUIC
    QUIC <--> TLS
    QUIC --> UDP
    UDP --> SYS
```

На відміну від TCP+TLS, де TLS кадрує записи безпосередньо поверх байтового потоку, QUIC переносить повідомлення рукостискання TLS 1.3 усередині кадрів `CRYPTO` та використовує розклад ключів TLS 1.3 (`core.net.tls13.keyschedule`) для виведення ключів захисту пакетів і заголовків QUIC (`core.net.quic.crypto`).

## Швидкий старт: клієнтський запит HTTP/3 {#quick-start-http-3-client-request}

`core.net.http3.Http3Client` відкриває з’єднання QUIC v1 (узгоджуючи ALPN `"h3"`), встановлює односпрямовані потоки керування HTTP/3 і QPACK та надсилає запити поверх двоспрямованих потоків QUIC:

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

Для сирих мультиплексованих потоків QUIC без кадрування HTTP/3 підключайтеся через `core.net.quic.QuicConnection.connect(&peer, config)` і відкривайте потоки за допомогою `conn.open_bidi_stream().await` або `conn.open_uni_stream().await`.

## Виконуваний швидкий старт {#quick-start}

Ви можете локально випробувати безввідну (sans-I/O) конфігурацію QUIC, валідацію ідентифікатора з’єднання та примітиви налаштувань HTTP/3 без відкриття сокета:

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

## Довідкові розділи {#reference-sections}

Кожен рівень протоколу має окремий багатосторінковий довідник, що дзеркально відтворює дерево модулів `core.net.*`:

| Рівень | Модуль(і) | Довідковий розділ | Підсторінки |
| --- | --- | --- | --- |
| **TLS 1.3** | `core.net.tls13` (та потокова обгортка `core.net.tls`) | [`core.net.tls13`](/uk/docs/stdlib/net/tls/) | [Рукостискання](/uk/docs/stdlib/net/tls/handshake), [Розширення](/uk/docs/stdlib/net/tls/extensions), [Розклад ключів](/uk/docs/stdlib/net/tls/keyschedule), [Рівень записів](/uk/docs/stdlib/net/tls/record-layer) |
| **QUIC v1** | `core.net.quic` | [`core.net.quic`](/uk/docs/stdlib/net/quic/) | [Кадри](/uk/docs/stdlib/net/quic/frames), [Пакети](/uk/docs/stdlib/net/quic/packets), [Криптографія](/uk/docs/stdlib/net/quic/crypto), [Параметри транспорту](/uk/docs/stdlib/net/quic/transport-params), [Відновлення](/uk/docs/stdlib/net/quic/recovery) |
| **HTTP/3 і QPACK** | `core.net.h3` та `core.net.http3` | [`core.net.h3` / `core.net.http3`](/uk/docs/stdlib/net/http3/) | [Кадри](/uk/docs/stdlib/net/http3/frames), [QPACK](/uk/docs/stdlib/net/http3/qpack), [Пріоритет](/uk/docs/stdlib/net/http3/priority), [Серверний push](/uk/docs/stdlib/net/http3/server-push) |

## Високорівневе середовище виконання проти sans-I/O рушіїв протоколів {#high-level-runtime-vs-sans-i-o-protocol-engines}

| Рівень | Високорівневий асинхронний API часу виконання | Безввідний (sans-I/O) рушій мережевого формату та скінченних автоматів |
| --- | --- | --- |
| **TLS 1.3** | `core.net.tls.{TlsStream, TlsConnector, TlsAcceptor, TlsConfig}` | `core.net.tls13.{record, keyschedule, handshake, session}` |
| **QUIC v1** | `core.net.quic.{QuicConnection, QuicListener, QuicStream, QuicConfig}` | `core.net.quic.{packet, frame, crypto, recovery, stream_sm, connection_sm, api, transport}` |
| **HTTP/3** | `core.net.http3.{Http3Client, Http3Server}` | `core.net.h3.{connection, frame, settings, priority, push, streaming, webtransport, qpack, client, server}` |

Обирайте високорівневі API часу виконання, коли пишете мережеві застосунки. Використовуйте безпосередньо sans-I/O рушії протоколів при вбудовуванні у власні цикли подій, написанні детермінованих симуляційних тестів або створенні проксі та аналізаторів протоколів.

## Приклади зі збірки рецептів {#cookbook-examples}

- [`quic-client`](/uk/docs/cookbook/quic-client) — відкриття з’єднання QUIC v1 та обмін даними двоспрямованими потоками.
- [`quic-server`](/uk/docs/cookbook/quic-server) — прив’язка `QuicListener` і приймання мультиплексованих потоків.
- [`h3-client`](/uk/docs/cookbook/h3-client) — виконання HTTP/3-запитів поверх QUIC.
- [`h3-server`](/uk/docs/cookbook/h3-server) — обслуговування HTTP/3-відповідей за допомогою `Http3Server`.

## Статус {#status}

| Рівень / модуль | Статус | Набір відповідності |
| --- | --- | --- |
| `core.net.tls` | **partial** | [core-tests/net/tls](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls) |
| `core.net.tls13` | **partial** | [core-tests/net/tls13](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13) — записи, розклад ключів, рукостискання `ClientSm` / `ServerSm` і сесії `TlsClient` / `TlsServer` із типізованим станом |
| `core.net.quic` | **partial** | [core-tests/net/quic](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic) |
| `core.net.h3` | **partial** | [core-tests/net/h3](https://github.com/verum-lang/verum/tree/main/core-tests/net/h3) |
| `core.net.http3` | **partial** | [core-tests/net/http3](https://github.com/verum-lang/verum/tree/main/core-tests/net/http3) |
| `core.net.http3.qpack` | **stable** | [core-tests/net/http3/qpack](https://github.com/verum-lang/verum/tree/main/core-tests/net/http3/qpack) |
| `core.net.weft.{h3, tls}` | **partial** | [core-tests/net/weft/h3](https://github.com/verum-lang/verum/tree/main/core-tests/net/weft/h3) і [core-tests/net/weft/tls](https://github.com/verum-lang/verum/tree/main/core-tests/net/weft/tls) — `WeftH3Config` / `WeftH3RequestHandler` і `TlsHttp1Runner` |

## Див. також {#see-also}

- [`core.net`](/uk/docs/stdlib/net) — огляд мережі, TCP, UDP, DNS, HTTP/1.1 та потокова обгортка TLS.
- [`core.net.http2`](/uk/docs/stdlib/http2) — кадрування HTTP/2 і HPACK поверх TCP+TLS.
- [`core.net.weft`](/uk/docs/stdlib/net/weft/overview) — фреймворк HTTP-сервера з інтеграцією HTTP/1.1, HTTP/2 і HTTP/3.
