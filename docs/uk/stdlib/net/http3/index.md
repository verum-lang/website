---
sidebar_position: 1
title: "core.net.h3 & core.net.http3 — HTTP/3 + QPACK"
description: "Реалізація HTTP/3 (RFC 9114), QPACK (RFC 9204), розширюваних пріоритетів (RFC 9218), server push, потокового передавання та WebTransport поверх QUIC чистою мовою Verum."
status: partial
status_detail: "Тести відповідності в інтерпретаторі проходять для всіх наборів HTTP/3 і QPACK: core.net.h3.error та core.net.http3.qpack стабільні, а парасолькові набори net/h3 і net/http3 разом із h3/{frame, settings, request, connection, client, server, streaming, webtransport, priority, push, qpack.*} та http3/{client, error, frame, server} мають часткове покриття; паритет нативного AOT відстежується окремо."
locale: "uk"
canonicalId: "stdlib/net/http3/index"
canonicalSha256: "82e50a29179bf2a3"
slug: "/uk/docs/stdlib/net/http3"
---

# `core.net.h3` & `core.net.http3` — HTTP/3 + QPACK {#core-net-h3-core-net-http3-http-3-qpack}

Стек HTTP/3 чистою мовою Verum (**Кільце 5 — `domain`** у `core/rings.toml`) реалізує HTTP/3, стиснення заголовків QPACK, розширювані пріоритети, server push, потокові записувачі відповідей і WebTransport поверх [`core.net.quic`](/uk/docs/stdlib/net/quic/).

## Вибір шару HTTP/3 {#choosing-an-http3-layer}

| Потреба | Простір імен | Основні типи та точки входу |
| --- | --- | --- |
| Живий HTTP/3-клієнт або сервер поверх сокетів QUIC/UDP | `core.net.http3` | `Http3Client`, `Http3Server`, `Http3Request`, `Http3Response`, `ALPN` |
| Скінченний автомат RFC 9114 без вводу/виводу (sans-I/O), власні транспорти або детерміновані тести | `core.net.h3` | `H3Connection`, `H3Frame`, `H3Settings`, `H3Request`, `H3Response`, `H3Server` |
| Безстанове або динамічне стиснення заголовків QPACK (RFC 9204) | `core.net.h3.qpack` / `core.net.http3.qpack` | `QpackSession`, `encode_field_section`, `decode_field_section`, `QpackEncoder`, `QpackDecoder` |
| Розширювані пріоритети HTTP (RFC 9218) та планування у Weft | `core.net.h3.priority` / `core.net.weft.h3_priority` | `H3Priority`, `PriorityUpdate`, `parse_header`, `PrioritySlot` |
| Server push, потокові тіла зі зворотним тиском або WebTransport | `core.net.h3.{push, streaming, webtransport}` | `PushEmitter`, `H3StreamingResponse`, `WtSession`, `WebTransportHandler` |

## Швидкий старт {#quick-start}

Сконструюйте `H3Response` із повторюваними заголовками, трейлерами та явним обмеженням секції полів `H3Settings` без відкриття сокета UDP:

```verum
mount core.net.h3.request.{H3Response};
mount core.net.h3.qpack.{QpackHeaderField};
mount core.net.h3.settings.{H3Settings};

fn example_response() -> H3Response {
    let mut response = H3Response.status(404_u16)
        .with_header("vary", "accept-encoding")
        .with_header("vary", "origin");
    let body: List<Byte> = [0_u8, 255_u8];
    response.body = body;
    response.trailers.push(QpackHeaderField { name: "server", value: "" });
    response
}

fn main() {
    let response = example_response();
    let settings = H3Settings.defaults().with_field_section_limit(16_384_u64).unwrap();
    assert_eq(response.status, 404_u16);
    assert_eq(response.trailers.len(), 1);
    assert_eq(settings.field_section_limit(), Maybe.Some(16_384_u64));
    print(f"h3 ok: status={response.status}, body={response.body.len()}B\n");
}
```

## Відповідність специфікаціям {#specification-alignment}

| Специфікація | Назва | Охоплення |
| --- | --- | --- |
| [RFC 9114](https://datatracker.ietf.org/doc/html/rfc9114) | HTTP/3 | Кодек фреймів, `SETTINGS`, однонаправлені потоки керування/push, запити, відповіді, server push |
| [RFC 9204](https://datatracker.ietf.org/doc/html/rfc9204) | QPACK: Field Compression for HTTP/3 | 99-записна статична таблиця, динамічна таблиця, префіксні цілі числа, потоки кодувальника/декодувальника, секції полів |
| [RFC 9218](https://datatracker.ietf.org/doc/html/rfc9218) | Extensible Prioritization Scheme for HTTP | Заголовок `priority`, фрейми `PRIORITY_UPDATE`, впорядкування `H3Priority` |
| [RFC 7541 App B](https://datatracker.ietf.org/doc/html/rfc7541) | Таблиця Гаффмана | Спільний канонічний кодек Гаффмана для HPACK і QPACK |

## `core.net.h3` проти `core.net.http3` {#core-net-h3-vs-core-net-http3}

Стек HTTP/3 розділено на два взаємодіючі простори імен, які поділяють єдине джерело істини для дротових констант і кодів помилок:

- **`core.net.h3`** — це **рушій протоколу без вводу/виводу (sans-I/O)**: дротові фрейми RFC 9114 (`H3Frame`), `H3Settings`, скінченний автомат `H3Connection`, `H3Request`/`H3Response`, повні кодеки QPACK (`static_table`, `dynamic_table`, `integer`, `huffman`, `instructions`, `encoder`, `decoder`, `session`), пріоритети RFC 9218 (`H3Priority`), server push (`PushEmitter`), потокове передавання зі зворотним тиском (`H3DataSink`/`H3StreamingResponse`), примітиви сесій WebTransport (`WtSession`) та типізовані фасади протоколу (`H3Client`/`H3Server`).
- **`core.net.http3`** — це **живий шар часу виконання QUIC**, побудований безпосередньо поверх `core.net.h3` і `core.net.quic.{QuicConnection, QuicListener, QuicStream}`: його парасольковий модуль повторно експортує `Http3Client`, `Http3Server`, `ALPN = "h3"`, `Http3Error`, `Http3ErrorCode`, `H3FrameType`, `Http3Frame`, а також адаптери `QpackEncoder`/`QpackDecoder`, що приймають значення `HeaderField` із HTTP/2 (тоді як `Http3Response` міститься в `core.net.http3.client`, а `Http3Request`/`Http3RequestHandle` — у `core.net.http3.server`). Його тип кодів помилок безпосередньо уніфікований через `public mount core.net.h3.error.H3ErrorCode as Http3ErrorCode;`, а `core.net.http3.frame` бере свої константи типів фреймів RFC 9114 (`FT_*`) та `SETTINGS` (`SETTING_*`) безпосередньо з `core.net.h3.frame`.

Використовуйте `core.net.http3.{Http3Client, Http3Server}` під час відкриття реальних мережевих з’єднань QUIC. Звертайтеся до `core.net.h3.*` безпосередньо, коли керуєте власним транспортом, проводите детерміноване тестування або вбудовуєте кодеки HTTP/3 і QPACK у проксі та фреймворки на кшталт `core.net.weft.h3` (`WeftH3Config`, `WeftH3Server<H>`, `WeftH3RequestHandler<H>`) та `core.net.weft.http3` (`WeftQuicConfig`, `Http3WeftServer<H>`).

## Мапа модулів {#module-map}

| Напрямок | Модуль | Основні типи та функції |
| --- | --- | --- |
| Кодек фреймів | `core.net.h3.frame` | `H3Frame`, `H3FrameError`, `UniStreamType`, `encode_frame`, `decode_frame` |
| Налаштування | `core.net.h3.settings` | `H3Settings`, `defaults`, `with_field_section_limit`, `from_entries`, `to_entries` |
| Запити / відповіді | `core.net.h3.request` | `H3Request`, `H3Response`, `H3Method`, `parse_request_from_fields`, `parse_response_from_fields` |
| Скінченний автомат з’єднання | `core.net.h3.connection` | `H3Connection`, `H3Role`, `H3Phase`, `StreamWrite`, `new_client`, `new_server`, `on_bidi_stream`, `on_uni_stream` |
| Пріоритет (RFC 9218) | `core.net.h3.priority` | `H3Priority`, `PriorityUpdate`, `PriorityUpdateTarget`, `PriorityParseError`, `parse_header`, `encode_header` |
| Server push (RFC 9114 §4.6) | `core.net.h3.push` | `PushEmitter`, `PushReservation`, `PushError`, `PUSH_STREAM_TYPE` |
| Потокові тіла | `core.net.h3.streaming` | `H3DataSink`, `H3DataDrain`, `H3StreamWriter`, `H3StreamingResponse`, `BytesWriter`, `CallbackWriter` |
| WebTransport | `core.net.h3.webtransport` | `SessionId`, `WtConnectRequest`, `WtSession`, `WtBidirectional`, `WtUnidirectional`, `WebTransportHandler` |
| Кодувальник / декодувальник QPACK | `core.net.h3.qpack.{encoder, decoder}` | `encode_field_section`, `decode_field_section`, `QpackHeaderField` |
| Сесія QPACK | `core.net.h3.qpack.session` | `QpackSession`, `QpackProgress` |
| Таблиці QPACK | `core.net.h3.qpack.{static_table, dynamic_table}` | `STATIC_TABLE_SIZE` (`99`), `get`, `find`, `DynamicTable`, `DynEntry` |
| Дротові примітиви QPACK | `core.net.h3.qpack.{instructions, integer, huffman}` | Інструкції потоків кодувальника/декодувальника, префіксні цілі RFC 9204 §4.1.1, Гаффман RFC 7541 §B |
| Фасади протоколу | `core.net.h3.{client, server}` | `H3Client`, `ClientOptions`, `H3Server`, `ServerOptions`, `H3Handler` |
| Помилки | `core.net.h3.error` | `H3Error`, `H3ErrorCode` (`H3_NO_ERROR` .. `H3_VERSION_FALLBACK`, коди QPACK `0x0200`–`0x0202`) |
| Живий клієнт QUIC | `core.net.http3.client` | `Http3Client`, `Http3Response` |
| Живий сервер QUIC | `core.net.http3.server` | `Http3Server`, `Http3Request`, `Http3RequestHandle` |
| Адаптери часу виконання | `core.net.http3.{frame, qpack, error}` | `Http3Frame`, `H3FrameType`, `H3_SETTINGS_*` (джерело `core.net.h3.frame`), `QpackEncoder`, `QpackDecoder`, `Http3Error`, `Http3ErrorCode` (повторний експорт `core.net.h3.error.H3ErrorCode`) |

## Дані запитів і відповідей {#request-and-response-data}

`H3Request.get(authority, path)` і `H3Request.post(authority, path, body)` конструюють запити, а `.with_header(name, value)` додає поля в порядку вставлення. Кожен `QpackHeaderField` відкриває публічні поля `name` і `value`. `H3Request.body_bytes()` позичає корисне навантаження, а `into_parts()` поглинає запит у `(method, scheme, authority, target, headers, body)`.

`H3Connection.send_response(stream_id, &response)` ставить у чергу фрейм `HEADERS`, що починається з `:status`, фрейм `DATA` для непорожніх корисних навантажень і завершальний фрейм `HEADERS` для непорожніх трейлерів із встановленим прапорцем `FIN`. Викличте `drain_outbound()` і `StreamWrite.into_parts()`, щоб вилучити `(stream_id, bytes, fin)`. Вузли можуть доставляти байти інкрементно; `take_request()` і `take_response(stream_id)` повертають завершені повідомлення один раз після `FIN`. Інформаційні відповіді `1xx` залишають потік відкритим для фінальної відповіді, тоді як `DATA` перед початковим `HEADERS` або `FIN` посередині фрейму повертають помилки протоколу.

Під час перетворення до Weft (`core.net.weft.h3_conversion`) цільові шляхи розбиваються за першим `?` (розрізняючи відсутній рядок запиту `/cogs` і порожній `/cogs?`), `authority` відображається на `host`, повторювані заголовки зберігають порядок, `TRACE` перетворюється на `Method.Trace`, а нерозпізнані методи повертають `WeftError.MethodNotAllowed`.

:::note{title="Примітка щодо нативного компілятора macOS"}
Шляхи перетворення відповідей HTTP/3 та декодування Гаффмана в QPACK працюють під інтерпретатором; нативна AOT-компіляція на macOS наразі відхиляє робочий масив фіксованого розміру в декодувальнику Гаффмана та читання з упакованих масивів крізь розгалуження керування в перетворенні Weft.
:::

## Уніфіковані коди помилок і дротові константи {#unified-error-codes-and-wire-constants}

`core.net.http3` повторно використовує протокольні означення з `core.net.h3` безпосередньо замість дублювання дротових таблиць:

- **`core.net.http3.error`**: уніфікує коди помилок через `public mount core.net.h3.error.H3ErrorCode as Http3ErrorCode;`, тож `Http3ErrorCode` та `H3ErrorCode` є ідентичними типами, що містять усі константи RFC 9114 §8.1 (`0x0100`–`0x0110`) і RFC 9204 §6 (`0x0200`–`0x0202`), а також реалізації `Display`, `Debug`, `PartialEq` та `Eq`.
- **`core.net.http3.frame`**: монтує константи типів фреймів RFC 9114 (`FT_DATA`, `FT_HEADERS`, `FT_CANCEL_PUSH`, `FT_SETTINGS`, `FT_PUSH_PROMISE`, `FT_GOAWAY`, `FT_MAX_PUSH_ID`) із `core.net.h3.frame` для `H3FrameType.to_u64` і створює псевдоніми для `H3_SETTINGS_QPACK_MAX_TABLE_CAPACITY`, `H3_SETTINGS_MAX_FIELD_SECTION_SIZE` та `H3_SETTINGS_QPACK_BLOCKED_STREAMS` безпосередньо на `core.net.h3.frame.{SETTING_QPACK_MAX_TABLE_CAPACITY, SETTING_MAX_FIELD_SECTION_SIZE, SETTING_QPACK_BLOCKED_STREAMS}`.

## Налаштування з’єднання та транспортні фасади {#connection-settings-and-transport-facades}

- `H3Settings.defaults()` опускає `MAX_FIELD_SECTION_SIZE` (`0x06`); викличте `with_field_section_limit(max)`, щоб оголосити явний ліміт (включно з `0`). Передавайте налаштування до `ClientOptions.with_settings` або `ServerOptions.with_settings`.
- У `core.net.h3` виклик `H3Server.bind` відкриває справжню кінцеву точку UDP (`port 0` призначає ефемерний порт, який перевіряється через `local_addr()` і звільняється через `close().await`), диспетчеризуючи кожен завершений запит до замикання (`run`) або до `H3Handler.serve` (`run_with`). Для застосунків Weft модуль `core.net.weft.h3` обгортає `H3Server` типами `WeftH3Config` (`server`, `with_max_concurrent_requests`, `with_alpn`, `with_idle_timeout`), `WeftH3Server<H>` (`bind`, `shutdown_token`, `shutdown`, `serve`) і `WeftH3RequestHandler<H>` (що реалізує `H3Handler`). Натомість `core.net.h3.client.H3Client` наразі підключає пару заглушок транспорту читання/запису — використовуйте **`core.net.http3.Http3Client`** для живого клієнтського вводу/виводу QUIC поверх UDP.
- `H3Client.connect` і `H3Client.connect_resumed` (`core.net.h3.client`) перевіряють HTTPS URL із хостом (типовий порт `443`, обробляють IPv6-літерали в квадратних дужках, видаляють userinfo та шлях з `:authority`), а `connect_resumed` відхиляє відновлені ранні дані, що перевищують ліміт сесійного квитка, ще до розв’язання вузла. `Http3Client.connect(peer: &SocketAddr, config: QuicConfig)` підключається безпосередньо до розв’язаної адреси `SocketAddr`.

## QPACK (`core.net.h3.qpack` & `core.net.http3.qpack`) {#qpack-core-net-h3-qpack-core-net-http3-qpack}

[QPACK](/uk/docs/stdlib/net/http3/qpack) стискає заголовки за допомогою 99-записної статичної таблиці, літералів/рядків Гаффмана та опційної динамічної таблиці, синхронізованої крізь виділені однонаправлені потоки кодувальника й декодувальника.

- Для безстанового кадрування лише зі статичною таблицею використовуйте `encode_field_section` / `decode_field_section` (або `QpackSession.new(0, 0)`).
- Для стиснення з динамічною таблицею створіть `QpackSession.new(encoder_cap, decoder_cap)` (або `core.net.http3.qpack.{QpackEncoder, QpackDecoder}`) та послідовно обмінюйтеся оновленнями кодувальника і підтвердженнями декодувальника. Коли декодування повертає `QpackProgress.Blocked`, збережіть блок заголовків і повторіть спробу після застосування додаткових байтів потоку кодувальника.

## Пріоритети (`core.net.h3.priority`) {#priorities-core-net-h3-priority}

`H3Priority` моделює терміновість RFC 9218 (`0..=7`, `0` — найвища, типова `3`) та інкрементальну доставку (`Bool`, типова `false`). Його поля приватні; зчитуйте їх через `urgency(&self) -> UInt8`, `is_incremental(&self) -> Bool` і порівнюйте порядок пріоритетів через `beats(&self, other: &H3Priority) -> Bool`:

```verum
mount core.net.h3.priority.{H3Priority, parse_header};

fn inspect_priority() {
    let p = parse_header("u=1, i".as_bytes())
        .unwrap_or(H3Priority.default());

    assert_eq(p.urgency(), 1_u8);
    assert(p.is_incremental());
    assert(p.beats(&H3Priority.default()));
}
```

`H3Priority` є рекомендаційним; планувальники та `core.net.weft.h3_priority.PrioritySlot` у Weft використовують його явно.

## Інваріанти протоколу {#protocol-invariants}

| Інваріант | Модуль |
| --- | --- |
| Зайнятий обсяг у байтах динамічної таблиці ніколи не перевищує узгодженої ємності; записи, на які є посилання, не витісняються | `core.net.h3.qpack.dynamic_table` |
| Канонічний декодувальник Гаффмана RFC 7541 Додаток B відхиляє символи EOS і некоректне доповнення | `core.net.h3.qpack.huffman` |
| Типи однонаправлених потоків керування, push і QPACK перевіряються до диспетчеризації фреймів | `core.net.h3.{frame, connection}` |

## Поглиблені сторінки {#deep-dive-pages}

- [Фрейми (RFC 9114 §7)](/uk/docs/stdlib/net/http3/frames) — усі варіанти фреймів, префікси типів потоків, правила допустимості, ідентифікатори `SETTINGS`, `GOAWAY`.
- [QPACK (RFC 9204)](/uk/docs/stdlib/net/http3/qpack) — префіксні цілі числа, статична/динамічна таблиці, інструкції потоків кодувальника/декодувальника, кодек Гаффмана, API сесії.
- [Пріоритет (RFC 9218)](/uk/docs/stdlib/net/http3/priority) — `H3Priority`, `PriorityUpdate`, розбір структурованих заголовків і `PrioritySlot` у Weft.
- [Server push (RFC 9114 §4.6)](/uk/docs/stdlib/net/http3/server-push) — `PushEmitter`, `PushReservation`, `MAX_PUSH_ID` і `CANCEL_PUSH`.

## Статус {#status}

| Підмодуль | Статус | Набір тестів відповідності |
| --- | --- | --- |
| `core.net.h3` (парасолька) | **partial** | [core-tests/net/h3](https://github.com/verum-lang/verum/tree/main/core-tests/net/h3) |
| `core.net.h3.error` | **stable** | [core-tests/net/h3/error](https://github.com/verum-lang/verum/tree/main/core-tests/net/h3/error) |
| `core.net.http3` (парасолька) | **partial** | [core-tests/net/http3](https://github.com/verum-lang/verum/tree/main/core-tests/net/http3) |
| `core.net.http3.qpack` | **stable** | [core-tests/net/http3/qpack](https://github.com/verum-lang/verum/tree/main/core-tests/net/http3/qpack) |
| `core.net.h3.{frame, settings, request, connection, client, server, streaming, webtransport, priority, push}` і `core.net.h3.qpack.*` | **partial** | [core-tests/net/h3](https://github.com/verum-lang/verum/tree/main/core-tests/net/h3) |
| `core.net.http3.error` | **partial** | [core-tests/net/http3/error](https://github.com/verum-lang/verum/tree/main/core-tests/net/http3/error) |

## Див. також {#see-also}

- [`core.net.quic`](/uk/docs/stdlib/net/quic/) — транспорт QUIC v1, що переносить потоки HTTP/3.
- [`core.net.tls13`](/uk/docs/stdlib/net/tls/) — рукостискання TLS 1.3, яке узгоджує ALPN `"h3"`.
- [`core.net.http2`](/uk/docs/stdlib/http2) — HTTP/2 + HPACK, що поділяє кодову книгу Гаффмана.
- [`core.net.weft`](/uk/docs/stdlib/net/weft/overview) — фреймворк HTTP-серверів, що інтегрує обробники та пріоритети HTTP/3.
