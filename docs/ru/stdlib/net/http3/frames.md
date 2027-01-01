---
sidebar_position: 2
title: "Кадры HTTP/3 (RFC 9114 §7)"
description: "Сетевая раскладка каждого типа кадра HTTP/3, правила допустимости потоков, идентификаторы SETTINGS, префиксы однонаправленных потоков и семантика GOAWAY."
status: partial
status_detail: "Кодеки кадров HTTP/3 и вспомогательные средства типов потоков реализованы в core.net.h3.{frame, settings} и имеют частичное покрытие тестами соответствия в интерпретаторе в core-tests/net/h3/frame, core-tests/net/h3/settings и core-tests/net/h3; паритет нативного AOT отслеживается отдельно."
locale: "ru"
canonicalId: "stdlib/net/http3/frames"
canonicalSha256: "9cb78422f01a5002"
slug: "/ru/docs/stdlib/net/http3/frames"
---

# Кадры HTTP/3 — RFC 9114 §7 {#http-3-frames-rfc-9114-7}

Каждый кадр HTTP/3 имеет общий сетевой формат по RFC 9114 §7.1:

```text
HTTP/3 Frame Format {
    Type (i),              // целое число переменной длины QUIC (varint)
    Length (i),            // varint QUIC: длина полезной нагрузки в байтах
    Frame Payload (..),
}
```

Кадры передаются по трём категориям потоков QUIC:

- **Управляющий поток (Control stream)** — однонаправленный поток с префиксом
  типа потока `0x00`, открываемый по одному разу каждой стороной; переносит
  `SETTINGS`, `CANCEL_PUSH`, `GOAWAY` и `MAX_PUSH_ID`.
- **Потоки запросов и ответов (Request / response streams)** — двунаправленные
  потоки, инициируемые клиентом (идентификаторы `4 * N`); переносят `DATA`,
  `HEADERS` и (от сервера клиенту) `PUSH_PROMISE`.
- **Потоки push (Push streams)** — однонаправленные потоки, инициируемые
  сервером, с префиксом типа потока `0x01`, за которым следует `push_id`;
  переносят `HEADERS` и `DATA`.

Неизвестные типы кадров в потоках запросов или управляющем потоке сохраняются
как `H3Frame.ReservedFrame` и игнорируются согласно RFC 9114 §7.2.8 (включая
типы GREASE `0x1F * N + 0x21`).

## Быстрый старт {#quick-start}

```verum
mount core.collections.list.{List};
mount core.net.h3.frame.{
    H3Frame, UniStreamType,
    encode_frame, decode_frame, encode_stream_type, decode_stream_type,
    SETTING_QPACK_MAX_TABLE_CAPACITY, SETTING_MAX_FIELD_SECTION_SIZE,
};

fn main() {
    // Начинаем управляющий поток с префикса 0x00, за которым следует кадр SETTINGS.
    let mut wire: List<Byte> = List.new();
    encode_stream_type(&UniStreamType.ControlStream, &mut wire);

    let entries: List<(UInt64, UInt64)> = [
        (SETTING_QPACK_MAX_TABLE_CAPACITY, 4_u64),
        (SETTING_MAX_FIELD_SECTION_SIZE, 8_u64),
    ];
    let settings = H3Frame.SettingsFrame(entries);
    assert(settings.is_control_stream_legal());
    assert(!settings.is_request_stream_legal());
    encode_frame(&settings, &mut wire);

    // Декодируем префикс однонаправленного потока, а затем кадр SETTINGS.
    let (stream_kind, prefix_len) = decode_stream_type(wire.as_slice()).unwrap();
    assert(stream_kind is UniStreamType.ControlStream);

    let (decoded, end_pos) = decode_frame(wire.as_slice(), prefix_len).unwrap();
    assert_eq(end_pos, wire.len());
    assert(decoded.is_control_stream_legal());
    print(f"h3 control stream + settings ok: {wire.len()}B\n");
}
```

## Каталог кадров {#frame-catalogue}

| Тип | Имя | Управляющий | Запрос | Семантика |
| ---: | --- | :---: | :---: | --- |
| `0x00` | `DATA` | — | Да | Поток байтов тела сообщения |
| `0x01` | `HEADERS` | — | Да | Секция полей в кодировке QPACK |
| `0x03` | `CANCEL_PUSH` | Да | — | Отклонить серверный push (`push_id` varint) |
| `0x04` | `SETTINGS` | Да | — | Список параметров из пар varint `(id, value)` |
| `0x05` | `PUSH_PROMISE` | — | Да | Объявление серверного push (`push_id` + заголовки) |
| `0x07` | `GOAWAY` | Да | — | Плавное завершение работы (`stream_id` или `push_id`) |
| `0x0D` | `MAX_PUSH_ID` | Да | — | Повысить верхний предел ID серверного push |
| прочие | `ReservedFrame` | Да | Да | Игнорируемый кадр расширения или GREASE (RFC 9114 §7.2.8) |

`core.net.h3.frame` предоставляет `encode_frame(&H3Frame, &mut List<Byte>)` и
`decode_frame(&[Byte], Int) -> Result<(H3Frame, Int), H3FrameError>` над
`H3Frame` (`DataFrame`, `HeadersFrame`, `CancelPushFrame`, `SettingsFrame`,
`PushPromiseFrame`, `GoawayFrame`, `MaxPushIdFrame`, `ReservedFrame`). Ошибки
декодирования возвращают `H3FrameError` (`Truncated`, `VarintFailure` или
`InvalidValue(Text)`).

## Кадр `SETTINGS` (`0x04`, §7.2.4) {#settings-frame-0x04-7-2-4}

```text
SETTINGS Frame {
    Type (i) = 0x04,
    Length (i),
    Settings Entries (..) {
        Identifier (i),
        Value (i),
    }
}
```

Зарегистрированные идентификаторы в `core.net.h3.frame` (первые три реэкспортируются из `core.net.h3`):

| ID | Константа | По умолчанию | RFC |
| ---: | --- | ---: | --- |
| `0x01` | `SETTING_QPACK_MAX_TABLE_CAPACITY` | `0` | RFC 9204 §5 |
| `0x06` | `SETTING_MAX_FIELD_SECTION_SIZE` | Не указано | RFC 9114 §7.2.4.1 |
| `0x07` | `SETTING_QPACK_BLOCKED_STREAMS` | `0` | RFC 9204 §5 |
| `0x08` | `SETTING_ENABLE_CONNECT_PROTOCOL` | `0` (выкл.) | RFC 9220 |
| `0x33` | `SETTING_H3_DATAGRAM` | `0` (выкл.) | RFC 9297 |

`H3Settings.defaults()` опускает `0x06`. Вызовите `with_field_section_limit(n)`,
чтобы объявить конечный предел размера несжатых заголовков (включая `0`);
значения свыше `2⁶² − 1` возвращают `H3Error.SettingOutOfRange`.
`field_section_limit()` возвращает `Maybe.None`, если параметр не задан, и
`Maybe.Some(n)`, если он указан. Неизвестные идентификаторы сохраняются внутри
`H3Settings` (его поле `extras` приватно) и могут быть просмотрены через
`H3Settings.to_entries(&self)`.

Пример кадра `SETTINGS` с `qpack_max_table_capacity = 4` и
`max_field_section_size = 8`:

```text
[0x04]        // тип SETTINGS
[0x04]        // длина = 4 байта
[0x01 0x04]   // qpack_max_table_capacity = 4
[0x06 0x08]   // max_field_section_size = 8
```

## Допустимость потоков (§7.2) {#stream-legality-7-2}

| Кадр | Управляющий поток | Поток запроса | Поток push |
| --- | :---: | :---: | :---: |
| `DATA` | Нет | Да | Да |
| `HEADERS` | Нет | Да | Да |
| `CANCEL_PUSH` | Да | Нет | Нет |
| `SETTINGS` | Только первый кадр | Нет | Нет |
| `PUSH_PROMISE` | Нет | Да (от сервера к клиенту) | Нет |
| `GOAWAY` | Да | Нет | Нет |
| `MAX_PUSH_ID` | Да | Нет | Нет |
| `ReservedFrame` | Да | Да | Да |

`H3Frame` предоставляет `is_control_stream_legal(&self) -> Bool` и
`is_request_stream_legal(&self) -> Bool`. Кадры, размещённые не в том потоке,
порождают `H3Error.UnexpectedFrame { on_stream_kind, frame_type }`, а
повторные кадры `SETTINGS` порождают `H3Error.SettingsRepeat`; оба варианта
отображаются на сетевой код ошибки `H3ErrorCode.H3_FRAME_UNEXPECTED` (`0x0105`).

## Префиксы однонаправленных потоков (§6.2) {#unidirectional-stream-prefixes-6-2}

Каждая сторона открывает свой управляющий поток префиксом varint `0x00`, за
которым немедленно следует `SETTINGS`:

```text
[0x00]                                // ControlStream
[0x04] [len] [settings entries...]    // кадр SETTINGS
[последующие управляющие кадры...]
```

`UniStreamType` (`encode_stream_type` / `decode_stream_type` в
`core.net.h3.frame`) охватывает:

- `0x00` — управляющий поток (`STREAM_TYPE_CONTROL`)
- `0x01` — поток push (`STREAM_TYPE_PUSH`, далее следует varint `push_id`)
- `0x02` — поток кодировщика QPACK
- `0x03` — поток декодера QPACK

## `GOAWAY` (`0x07`) {#goaway-0x07}

Сигнал плавного завершения работы в управляющем потоке, несущий один varint:

- **От сервера клиенту**: последний инициированный клиентом `stream_id`
  запроса, который сервер обработает.
- **От клиента серверу**: последний `push_id`, который клиент примет.

Потоки за пределами этого порога отклоняются с кодом
`H3ErrorCode.H3_REQUEST_CANCELLED` (`0x010C`).

## См. также {#see-also}

- [Обзор `core.net.h3`](/ru/docs/stdlib/net/http3/) — карта модулей и статус соответствия.
- [QPACK](/ru/docs/stdlib/net/http3/qpack) — кодирование секции полей внутри `HEADERS` и `PUSH_PROMISE`.
- [Серверный push](/ru/docs/stdlib/net/http3/server-push) — `PUSH_PROMISE`, `MAX_PUSH_ID` и `CANCEL_PUSH`.
