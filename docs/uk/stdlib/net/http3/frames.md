---
locale: "uk"
sidebar_position: 2
title: "Фрейми HTTP/3 (RFC 9114 §7)"
description: "Дротовий формат кожного типу фреймів HTTP/3, правила допустимості потоків, ідентифікатори SETTINGS, префікси односпрямованих потоків і семантика GOAWAY."
status: partial
status_detail: "Кодеки фреймів HTTP/3 і допоміжні засоби типів потоків реалізовані в core.net.h3.{frame, settings} та мають часткове покриття тестами відповідності в інтерпретаторі у core-tests/net/h3/frame, core-tests/net/h3/settings і core-tests/net/h3; паритет нативного AOT відстежується окремо."
canonicalId: "stdlib/net/http3/frames"
canonicalSha256: "9cb78422f01a5002"
slug: "/uk/docs/stdlib/net/http3/frames"
---

# Фрейми HTTP/3 — RFC 9114 §7 {#http-3-frames-rfc-9114-7}

Кожен фрейм HTTP/3 має спільний дротовий формат RFC 9114 §7.1:

```text
HTTP/3 Frame Format {
    Type (i),              // ціле змінної довжини QUIC (varint)
    Length (i),            // ціле змінної довжини QUIC: довжина корисного навантаження в байтах
    Frame Payload (..),
}
```

Фрейми передаються в трьох категоріях потоків QUIC:

- **Потік керування (Control stream)** — односпрямований потік із префіксом типу потоку `0x00`, що відкривається один раз кожною стороною; переносить `SETTINGS`, `CANCEL_PUSH`, `GOAWAY` і `MAX_PUSH_ID`.
- **Потоки запитів і відповідей** — ініційовані клієнтом двоспрямовані потоки (ідентифікатори `4 * N`); переносять `DATA`, `HEADERS` і (від сервера до клієнта) `PUSH_PROMISE`.
- **Потоки примусової передачі (Push streams)** — ініційовані сервером односпрямовані потоки з префіксом типу потоку `0x01`, за яким іде `push_id`; переносять `HEADERS` і `DATA`.

Невідомі типи фреймів у потоках запитів чи керування зберігаються як `H3Frame.ReservedFrame` та ігноруються згідно з RFC 9114 §7.2.8 (включно з типами GREASE `0x1F * N + 0x21`).

## Швидкий старт {#quick-start}

```verum
mount core.collections.list.{List};
mount core.net.h3.frame.{
    H3Frame, UniStreamType,
    encode_frame, decode_frame, encode_stream_type, decode_stream_type,
    SETTING_QPACK_MAX_TABLE_CAPACITY, SETTING_MAX_FIELD_SECTION_SIZE,
};

fn main() {
    // Додаємо до потоку керування префікс 0x00, за яким іде фрейм SETTINGS.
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

    // Декодуємо префікс односпрямованого потоку, а потім фрейм SETTINGS.
    let (stream_kind, prefix_len) = decode_stream_type(wire.as_slice()).unwrap();
    assert(stream_kind is UniStreamType.ControlStream);

    let (decoded, end_pos) = decode_frame(wire.as_slice(), prefix_len).unwrap();
    assert_eq(end_pos, wire.len());
    assert(decoded.is_control_stream_legal());
    print(f"h3 control stream + settings ok: {wire.len()}B\n");
}
```

## Каталог фреймів {#frame-catalogue}

| Тип | Назва | Керування | Запит | Семантика |
| ---: | --- | :---: | :---: | --- |
| `0x00` | `DATA` | — | Так | Байтовий потік тіла повідомлення |
| `0x01` | `HEADERS` | — | Так | Секція полів у кодуванні QPACK |
| `0x03` | `CANCEL_PUSH` | Так | — | Відхилити серверну передачу push (`push_id` varint) |
| `0x04` | `SETTINGS` | Так | — | Список параметрів із пар `(id, value)` у форматі varint |
| `0x05` | `PUSH_PROMISE` | — | Так | Оголошення серверної передачі push (`push_id` + заголовки) |
| `0x07` | `GOAWAY` | Так | — | Плавне завершення роботи (`stream_id` або `push_id`) |
| `0x0D` | `MAX_PUSH_ID` | Так | — | Підвищення верхньої межі ID серверної передачі push |
| інший | `ReservedFrame` | Так | Так | Ігнороване розширення або фрейм GREASE (RFC 9114 §7.2.8) |

`core.net.h3.frame` надає `encode_frame(&H3Frame, &mut List<Byte>)` та `decode_frame(&[Byte], Int) -> Result<(H3Frame, Int), H3FrameError>` над `H3Frame` (`DataFrame`, `HeadersFrame`, `CancelPushFrame`, `SettingsFrame`, `PushPromiseFrame`, `GoawayFrame`, `MaxPushIdFrame`, `ReservedFrame`). Помилки декодування повідомляють `H3FrameError` (`Truncated`, `VarintFailure` або `InvalidValue(Text)`).

## Фрейм `SETTINGS` (`0x04`, §7.2.4) {#settings-frame-0x04-7-2-4}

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

Зареєстровані ідентифікатори в `core.net.h3.frame` (перші три повторно експортуються з `core.net.h3`):

| ID | Константа | Типово | RFC |
| ---: | --- | ---: | --- |
| `0x01` | `SETTING_QPACK_MAX_TABLE_CAPACITY` | `0` | RFC 9204 §5 |
| `0x06` | `SETTING_MAX_FIELD_SECTION_SIZE` | Не вказано | RFC 9114 §7.2.4.1 |
| `0x07` | `SETTING_QPACK_BLOCKED_STREAMS` | `0` | RFC 9204 §5 |
| `0x08` | `SETTING_ENABLE_CONNECT_PROTOCOL` | `0` (вимк.) | RFC 9220 |
| `0x33` | `SETTING_H3_DATAGRAM` | `0` (вимк.) | RFC 9297 |

`H3Settings.defaults()` опускає `0x06`. Викличте `with_field_section_limit(n)`, щоб оголосити скінченний ліміт розміру нестиснених заголовків (включно з `0`); значення понад `2⁶² − 1` повертають `H3Error.SettingOutOfRange`. `field_section_limit()` повертає `Maybe.None`, якщо опущено, і `Maybe.Some(n)`, якщо задано. Невідомі ідентифікатори зберігаються всередині `H3Settings` (його поле `extras` є приватним) і можуть бути переглянуті через `H3Settings.to_entries(&self)`.

Приклад фрейму `SETTINGS` із `qpack_max_table_capacity = 4` та `max_field_section_size = 8`:

```text
[0x04]        // тип SETTINGS
[0x04]        // довжина = 4 байти
[0x01 0x04]   // qpack_max_table_capacity = 4
[0x06 0x08]   // max_field_section_size = 8
```

## Допустимість потоків (§7.2) {#stream-legality-7-2}

| Фрейм | Потік керування | Потік запиту | Потік push |
| --- | :---: | :---: | :---: |
| `DATA` | Ні | Так | Так |
| `HEADERS` | Ні | Так | Так |
| `CANCEL_PUSH` | Так | Ні | Ні |
| `SETTINGS` | Лише перший фрейм | Ні | Ні |
| `PUSH_PROMISE` | Ні | Так (сервер → клієнт) | Ні |
| `GOAWAY` | Так | Ні | Ні |
| `MAX_PUSH_ID` | Так | Ні | Ні |
| `ReservedFrame` | Так | Так | Так |

`H3Frame` надає методи `is_control_stream_legal(&self) -> Bool` та `is_request_stream_legal(&self) -> Bool`. Фрейми не на своєму місці породжують `H3Error.UnexpectedFrame { on_stream_kind, frame_type }`, а повторні фрейми `SETTINGS` породжують `H3Error.SettingsRepeat`; обидві помилки відображаються на дротовий код `H3ErrorCode.H3_FRAME_UNEXPECTED` (`0x0105`).

## Префікси односпрямованих потоків (§6.2) {#unidirectional-stream-prefixes-6-2}

Кожна сторона відкриває свій потік керування префіксом varint `0x00`, за яким одразу йде `SETTINGS`:

```text
[0x00]                                // ControlStream
[0x04] [len] [settings entries...]    // фрейм SETTINGS
[подальші фрейми керування...]
```

`UniStreamType` (`encode_stream_type` / `decode_stream_type` у `core.net.h3.frame`) охоплює:

- `0x00` — потік керування (`STREAM_TYPE_CONTROL`)
- `0x01` — потік push (`STREAM_TYPE_PUSH`, за яким іде `push_id` varint)
- `0x02` — потік кодера QPACK
- `0x03` — потік декодера QPACK

## `GOAWAY` (`0x07`) {#goaway-0x07}

Сигнал плавного завершення роботи в потоці керування, що переносить один varint:

- **Від сервера до клієнта**: останній ініційований клієнтом `stream_id` запиту, який сервер обробить.
- **Від клієнта до сервера**: останній `push_id`, який клієнт прийме.

Потоки поза цією межею відхиляються з кодом `H3ErrorCode.H3_REQUEST_CANCELLED` (`0x010C`).

## Див. також {#see-also}

- [Огляд `core.net.h3`](/uk/docs/stdlib/net/http3/) — карта модулів і статус відповідності.
- [QPACK](/uk/docs/stdlib/net/http3/qpack) — кодування секцій полів усередині `HEADERS` і `PUSH_PROMISE`.
- [Серверна передача push](/uk/docs/stdlib/net/http3/server-push) — `PUSH_PROMISE`, `MAX_PUSH_ID` та `CANCEL_PUSH`.
