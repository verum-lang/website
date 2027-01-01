---
sidebar_position: 1
title: "core.net.h3 и core.net.http3 — HTTP/3 + QPACK"
description: "Реализация HTTP/3 (RFC 9114), QPACK (RFC 9204), расширяемых приоритетов (RFC 9218), серверного push, потоковой передачи и WebTransport поверх QUIC на чистом Verum."
status: partial
status_detail: "Тесты соответствия в интерпретаторе проходят по всем наборам HTTP/3 и QPACK: модули core.net.h3.error и core.net.http3.qpack стабильны, а зонтичные наборы net/h3 и net/http3, а также h3/{frame, settings, request, connection, client, server, streaming, webtransport, priority, push, qpack.*} и http3/{client, error, frame, server} имеют частичное покрытие; паритет нативного AOT отслеживается отдельно."
locale: "ru"
canonicalId: "stdlib/net/http3/index"
canonicalSha256: "82e50a29179bf2a3"
slug: "/ru/docs/stdlib/net/http3"
---

# `core.net.h3` и `core.net.http3` — HTTP/3 + QPACK {#core-net-h3-core-net-http3-http-3-qpack}

Стек HTTP/3 на чистом Verum (**Кольцо 5 — `domain`** в `core/rings.toml`)
реализует HTTP/3, сжатие заголовков QPACK, расширяемые приоритеты, серверный
push, потоковую запись ответов и WebTransport поверх
[`core.net.quic`](/ru/docs/stdlib/net/quic/).

## Выбор слоя HTTP/3 {#choosing-an-http3-layer}

| Задача | Пространство имён | Основные типы и точки входа |
| --- | --- | --- |
| Живой HTTP/3-клиент или сервер поверх сокетов QUIC/UDP | `core.net.http3` | `Http3Client`, `Http3Server`, `Http3Request`, `Http3Response`, `ALPN` |
| Конечный автомат RFC 9114 без собственного ввода-вывода (sans-I/O), пользовательские транспорты или детерминированные тесты | `core.net.h3` | `H3Connection`, `H3Frame`, `H3Settings`, `H3Request`, `H3Response`, `H3Server` |
| Сжатие заголовков QPACK без состояния или с динамической таблицей (RFC 9204) | `core.net.h3.qpack` / `core.net.http3.qpack` | `QpackSession`, `encode_field_section`, `decode_field_section`, `QpackEncoder`, `QpackDecoder` |
| Расширяемые приоритеты HTTP (RFC 9218) и планирование в Weft | `core.net.h3.priority` / `core.net.weft.h3_priority` | `H3Priority`, `PriorityUpdate`, `parse_header`, `PrioritySlot` |
| Серверный push, потоковые тела с обратным давлением или WebTransport | `core.net.h3.{push, streaming, webtransport}` | `PushEmitter`, `H3StreamingResponse`, `WtSession`, `WebTransportHandler` |

## Быстрый старт {#quick-start}

Сконструируйте `H3Response` с повторяющимися заголовками, трейлерами и явным ограничением секции полей `H3Settings` без открытия сокета UDP:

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

## Соответствие спецификациям {#specification-alignment}

| Спецификация | Название | Область охвата |
| --- | --- | --- |
| [RFC 9114](https://datatracker.ietf.org/doc/html/rfc9114) | HTTP/3 | Кодек фреймов, `SETTINGS`, однонаправленные потоки управления/push, запросы, ответы, серверный push |
| [RFC 9204](https://datatracker.ietf.org/doc/html/rfc9204) | QPACK: Field Compression for HTTP/3 | Статическая таблица из 99 записей, динамическая таблица, префиксные целые числа, потоки кодировщика/декодера, секции полей |
| [RFC 9218](https://datatracker.ietf.org/doc/html/rfc9218) | Extensible Prioritization Scheme for HTTP | Заголовок `priority`, фреймы `PRIORITY_UPDATE`, упорядочение `H3Priority` |
| [RFC 7541 App B](https://datatracker.ietf.org/doc/html/rfc7541) | Таблица Хаффмана | Общий канонический кодек Хаффмана для HPACK и QPACK |

## `core.net.h3` и `core.net.http3` {#core-net-h3-vs-core-net-http3}

Стек HTTP/3 разделён на два взаимодействующих пространства имён, использующих
единый источник истины для сетевых констант и кодов ошибок:

- **`core.net.h3`** — это **протокольный движок без собственного ввода-вывода** (sans-I/O): сетевые фреймы RFC 9114 (`H3Frame`), `H3Settings`, конечный автомат `H3Connection`, `H3Request`/`H3Response`, полные кодеки QPACK (`static_table`, `dynamic_table`, `integer`, `huffman`, `instructions`, `encoder`, `decoder`, `session`), приоритеты RFC 9218 (`H3Priority`), серверный push (`PushEmitter`), потоковая передача с обратным давлением (`H3DataSink`/`H3StreamingResponse`), примитивы сессий WebTransport (`WtSession`) и типизированные протокольные фасады (`H3Client`/`H3Server`).
- **`core.net.http3`** — это **живой слой среды выполнения QUIC**, построенный непосредственно поверх `core.net.h3` и `core.net.quic.{QuicConnection, QuicListener, QuicStream}`: его зонтичный модуль реэкспортирует `Http3Client`, `Http3Server`, `ALPN = "h3"`, `Http3Error`, `Http3ErrorCode`, `H3FrameType`, `Http3Frame` и адаптеры `QpackEncoder`/`QpackDecoder`, принимающие значения `HeaderField` из HTTP/2 (тогда как `Http3Response` находится в `core.net.http3.client`, а `Http3Request`/`Http3RequestHandle` — в `core.net.http3.server`). Его тип кодов ошибок унифицирован напрямую через `public mount core.net.h3.error.H3ErrorCode as Http3ErrorCode;`, а `core.net.http3.frame` берёт константы типов фреймов RFC 9114 (`FT_*`) и `SETTINGS` (`SETTING_*`) напрямую из `core.net.h3.frame`.

Используйте `core.net.http3.{Http3Client, Http3Server}` при открытии реальных
сетевых соединений QUIC. Используйте `core.net.h3.*` напрямую при управлении
пользовательским транспортом, детерминированном тестировании или встраивании
кодеков HTTP/3 и QPACK в прокси и фреймворки, такие как `core.net.weft.h3`
(`WeftH3Config`, `WeftH3Server<H>`, `WeftH3RequestHandler<H>`) и
`core.net.weft.http3` (`WeftQuicConfig`, `Http3WeftServer<H>`).

## Карта модулей {#module-map}

| Направление | Модуль | Ключевые типы и функции |
| --- | --- | --- |
| Кодек фреймов | `core.net.h3.frame` | `H3Frame`, `H3FrameError`, `UniStreamType`, `encode_frame`, `decode_frame` |
| Настройки | `core.net.h3.settings` | `H3Settings`, `defaults`, `with_field_section_limit`, `from_entries`, `to_entries` |
| Запросы / ответы | `core.net.h3.request` | `H3Request`, `H3Response`, `H3Method`, `parse_request_from_fields`, `parse_response_from_fields` |
| Конечный автомат соединения | `core.net.h3.connection` | `H3Connection`, `H3Role`, `H3Phase`, `StreamWrite`, `new_client`, `new_server`, `on_bidi_stream`, `on_uni_stream` |
| Приоритет (RFC 9218) | `core.net.h3.priority` | `H3Priority`, `PriorityUpdate`, `PriorityUpdateTarget`, `PriorityParseError`, `parse_header`, `encode_header` |
| Серверный push (RFC 9114 §4.6) | `core.net.h3.push` | `PushEmitter`, `PushReservation`, `PushError`, `PUSH_STREAM_TYPE` |
| Потоковые тела | `core.net.h3.streaming` | `H3DataSink`, `H3DataDrain`, `H3StreamWriter`, `H3StreamingResponse`, `BytesWriter`, `CallbackWriter` |
| WebTransport | `core.net.h3.webtransport` | `SessionId`, `WtConnectRequest`, `WtSession`, `WtBidirectional`, `WtUnidirectional`, `WebTransportHandler` |
| Кодировщик / декодер QPACK | `core.net.h3.qpack.{encoder, decoder}` | `encode_field_section`, `decode_field_section`, `QpackHeaderField` |
| Сессия QPACK | `core.net.h3.qpack.session` | `QpackSession`, `QpackProgress` |
| Таблицы QPACK | `core.net.h3.qpack.{static_table, dynamic_table}` | `STATIC_TABLE_SIZE` (`99`), `get`, `find`, `DynamicTable`, `DynEntry` |
| Сетевые примитивы QPACK | `core.net.h3.qpack.{instructions, integer, huffman}` | Инструкции потоков кодировщика/декодера, префиксные целые RFC 9204 §4.1.1, Хаффман RFC 7541 §B |
| Протокольные фасады | `core.net.h3.{client, server}` | `H3Client`, `ClientOptions`, `H3Server`, `ServerOptions`, `H3Handler` |
| Ошибки | `core.net.h3.error` | `H3Error`, `H3ErrorCode` (`H3_NO_ERROR` .. `H3_VERSION_FALLBACK`, коды QPACK `0x0200`–`0x0202`) |
| Живой клиент среды QUIC | `core.net.http3.client` | `Http3Client`, `Http3Response` |
| Живой сервер среды QUIC | `core.net.http3.server` | `Http3Server`, `Http3Request`, `Http3RequestHandle` |
| Адаптеры среды выполнения | `core.net.http3.{frame, qpack, error}` | `Http3Frame`, `H3FrameType`, `H3_SETTINGS_*` (из `core.net.h3.frame`), `QpackEncoder`, `QpackDecoder`, `Http3Error`, `Http3ErrorCode` (реэкспорт `core.net.h3.error.H3ErrorCode`) |

## Данные запроса и ответа {#request-and-response-data}

`H3Request.get(authority, path)` и `H3Request.post(authority, path, body)`
конструируют запросы, а `.with_header(name, value)` добавляет поля в порядке
вставки. Каждый `QpackHeaderField` открывает публичные поля `name` и `value`.
`H3Request.body_bytes()` заимствует полезную нагрузку, а `into_parts()`
поглощает запрос в кортеж `(method, scheme, authority, target, headers, body)`.

`H3Connection.send_response(stream_id, &response)` ставит в очередь фрейм
`HEADERS`, начинающийся со `:status`, фрейм `DATA` для непустых полезных
нагрузок и завершающий фрейм `HEADERS` для непустых трейлеров с установленным
флагом `FIN`. Вызовите `drain_outbound()` и `StreamWrite.into_parts()`, чтобы
извлечь `(stream_id, bytes, fin)`. Удалённая сторона может доставлять байты
инкрементально; `take_request()` и `take_response(stream_id)` возвращают
завершённые сообщения единожды после `FIN`. Информационные ответы `1xx`
оставляют поток открытым для итогового ответа, тогда как `DATA` до начального
`HEADERS` или `FIN` посреди фрейма возвращают ошибки протокола.

При преобразовании в Weft (`core.net.weft.h3_conversion`) цели разбиваются по
первому `?` (различая отсутствующий запрос `/cogs` и пустой запрос `/cogs?`),
`authority` отображается в `host`, повторяющиеся заголовки сохраняют порядок,
`TRACE` отображается в `Method.Trace`, а нераспознанные методы возвращают
`WeftError.MethodNotAllowed`.

:::note{title="Примечание для нативного компилятора macOS"}
Преобразование ответов HTTP/3 и декодирование Хаффмана QPACK выполняются в
интерпретаторе; нативная AOT-компиляция на macOS в настоящее время отклоняет
рабочий массив фиксированного размера в декодере Хаффмана и чтения из
упакованного массива через границу потока управления при преобразовании в Weft.
:::

## Унифицированные коды ошибок и сетевые константы {#unified-error-codes-and-wire-constants}

`core.net.http3` напрямую переиспользует определения протокола из `core.net.h3`,
вместо того чтобы дублировать сетевые таблицы:

- **`core.net.http3.error`**: унифицирует коды ошибок с помощью
  `public mount core.net.h3.error.H3ErrorCode as Http3ErrorCode;`, благодаря чему
  `Http3ErrorCode` и `H3ErrorCode` — один и тот же тип, содержащий все
  константы RFC 9114 §8.1 (`0x0100`–`0x0110`) и RFC 9204 §6 (`0x0200`–`0x0202`)
  вместе с реализациями `Display`, `Debug`, `PartialEq` и `Eq`.
- **`core.net.http3.frame`**: монтирует константы типов фреймов RFC 9114
  (`FT_DATA`, `FT_HEADERS`, `FT_CANCEL_PUSH`, `FT_SETTINGS`, `FT_PUSH_PROMISE`,
  `FT_GOAWAY`, `FT_MAX_PUSH_ID`) из `core.net.h3.frame` для
  `H3FrameType.to_u64` и задаёт псевдонимы
  `H3_SETTINGS_QPACK_MAX_TABLE_CAPACITY`, `H3_SETTINGS_MAX_FIELD_SECTION_SIZE` и
  `H3_SETTINGS_QPACK_BLOCKED_STREAMS` напрямую на
  `core.net.h3.frame.{SETTING_QPACK_MAX_TABLE_CAPACITY, SETTING_MAX_FIELD_SECTION_SIZE, SETTING_QPACK_BLOCKED_STREAMS}`.

## Настройки соединения и транспортные фасады {#connection-settings-and-transport-facades}

- `H3Settings.defaults()` опускает `MAX_FIELD_SECTION_SIZE` (`0x06`); вызовите
  `with_field_section_limit(max)`, чтобы явно объявить предел (включая `0`).
  Передавайте настройки в `ClientOptions.with_settings` или
  `ServerOptions.with_settings`.
- В `core.net.h3` вызов `H3Server.bind` открывает реальную конечную точку UDP
  (`port 0` назначает эфемерный порт, проверяемый через `local_addr()` и
  освобождаемый через `close().await`), диспетчеризуя каждый завершённый
  запрос в замыкание (`run`) или `H3Handler.serve` (`run_with`). Для приложений
  Weft модуль `core.net.weft.h3` оборачивает `H3Server` типами `WeftH3Config`
  (`server`, `with_max_concurrent_requests`, `with_alpn`, `with_idle_timeout`),
  `WeftH3Server<H>` (`bind`, `shutdown_token`, `shutdown`, `serve`) и
  `WeftH3RequestHandler<H>` (реализующим `H3Handler`). Напротив,
  `core.net.h3.client.H3Client` в настоящее время подключает заглушечную пару
  чтения/записи транспорта — используйте **`core.net.http3.Http3Client`** для
  живого клиентского ввода-вывода QUIC поверх UDP.
- `H3Client.connect` и `H3Client.connect_resumed` (`core.net.h3.client`) проверяют
  HTTPS URL с указанным хостом (по умолчанию порт `443`, обрабатывают литералы
  IPv6 в квадратных скобках, удаляют userinfo и путь из `:authority`), а
  `connect_resumed` отклоняет возобновлённые ранние данные (0-RTT), превышающие
  квоту билета сессии, ещё до разрешения адреса удалённого узла.
  `Http3Client.connect(peer: &SocketAddr, config: QuicConfig)` подключается
  напрямую к разрешённому адресу `SocketAddr`.

## QPACK (`core.net.h3.qpack` и `core.net.http3.qpack`) {#qpack-core-net-h3-qpack-core-net-http3-qpack}

[QPACK](/ru/docs/stdlib/net/http3/qpack) сжимает заголовки, используя
статическую таблицу из 99 записей, литеральные строки и строки Хаффмана, а
также опциональную динамическую таблицу, синхронизируемую по выделенным
однонаправленным потокам кодировщика и декодера.

- Для кадрирования без состояния (только статическая таблица) используйте
  `encode_field_section` / `decode_field_section` (или `QpackSession.new(0, 0)`).
- Для сжатия с динамической таблицей создайте
  `QpackSession.new(encoder_cap, decoder_cap)` (или
  `core.net.http3.qpack.{QpackEncoder, QpackDecoder}`) и обменивайтесь
  обновлениями кодировщика и подтверждениями декодера по порядку. Когда
  декодирование возвращает `QpackProgress.Blocked`, сохраните блок заголовков
  и повторите попытку после применения дополнительных байтов потока
  кодировщика.

## Приоритеты (`core.net.h3.priority`) {#priorities-core-net-h3-priority}

`H3Priority` моделирует срочность по RFC 9218 (`0..=7`, `0` — наивысшая, по
умолчанию `3`) и инкрементальную доставку (`Bool`, по умолчанию `false`). Его
поля приватны; читайте их через `urgency(&self) -> UInt8`,
`is_incremental(&self) -> Bool` и сравнивайте порядок приоритетов через
`beats(&self, other: &H3Priority) -> Bool`:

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

`H3Priority` носит рекомендательный характер; планировщики и
`core.net.weft.h3_priority.PrioritySlot` в Weft используют его явно.

## Инварианты протокола {#protocol-invariants}

| Инвариант | Модуль |
| --- | --- |
| Занятый объём динамической таблицы в байтах никогда не превышает согласованную ёмкость; записи, на которые есть ссылки, не вытесняются | `core.net.h3.qpack.dynamic_table` |
| Канонический декодер Хаффмана по RFC 7541 Appendix B отклоняет символы EOS и недопустимое дополнение | `core.net.h3.qpack.huffman` |
| Типы однонаправленных потоков управления, push и QPACK проверяются до диспетчеризации фреймов | `core.net.h3.{frame, connection}` |

## Подробные руководства {#deep-dive-pages}

- [Фреймы (RFC 9114 §7)](/ru/docs/stdlib/net/http3/frames) — все варианты фреймов, префиксы типов потоков, правила допустимости, идентификаторы `SETTINGS`, `GOAWAY`.
- [QPACK (RFC 9204)](/ru/docs/stdlib/net/http3/qpack) — префиксные целые числа, статическая и динамическая таблицы, инструкции потоков кодировщика/декодера, кодек Хаффмана, API сессии.
- [Приоритеты (RFC 9218)](/ru/docs/stdlib/net/http3/priority) — `H3Priority`, `PriorityUpdate`, разбор Structured-Header и `PrioritySlot` в Weft.
- [Серверный push (RFC 9114 §4.6)](/ru/docs/stdlib/net/http3/server-push) — `PushEmitter`, `PushReservation`, `MAX_PUSH_ID` и `CANCEL_PUSH`.

## Статус {#status}

| Подмодуль | Статус | Набор соответствия |
| --- | --- | --- |
| `core.net.h3` (зонтик) | **partial** | [core-tests/net/h3](https://github.com/verum-lang/verum/tree/main/core-tests/net/h3) |
| `core.net.h3.error` | **stable** | [core-tests/net/h3/error](https://github.com/verum-lang/verum/tree/main/core-tests/net/h3/error) |
| `core.net.http3` (зонтик) | **partial** | [core-tests/net/http3](https://github.com/verum-lang/verum/tree/main/core-tests/net/http3) |
| `core.net.http3.qpack` | **stable** | [core-tests/net/http3/qpack](https://github.com/verum-lang/verum/tree/main/core-tests/net/http3/qpack) |
| `core.net.h3.{frame, settings, request, connection, client, server, streaming, webtransport, priority, push}` и `core.net.h3.qpack.*` | **partial** | [core-tests/net/h3](https://github.com/verum-lang/verum/tree/main/core-tests/net/h3) |
| `core.net.http3.error` | **partial** | [core-tests/net/http3/error](https://github.com/verum-lang/verum/tree/main/core-tests/net/http3/error) |

## См. также {#see-also}

- [`core.net.quic`](/ru/docs/stdlib/net/quic/) — транспорт QUIC v1, переносящий потоки HTTP/3.
- [`core.net.tls13`](/ru/docs/stdlib/net/tls/) — рукопожатие TLS 1.3, согласующее ALPN `"h3"`.
- [`core.net.http2`](/ru/docs/stdlib/http2) — HTTP/2 + HPACK, разделяющий кодовую таблицу Хаффмана.
- [`core.net.weft`](/ru/docs/stdlib/net/weft/overview) — фреймворк HTTP-сервера с интеграцией обработчиков и приоритетов HTTP/3.
