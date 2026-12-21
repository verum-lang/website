---
locale: "uk"
sidebar_position: 2
title: "Фрейми HTTP/3 (RFC 9114 §7)"
description: "Побайтова дротова структура кожного типу фрейму HTTP/3 у потоках запитів, відповідей і керування."
canonicalId: "stdlib/net/http3/frames"
canonicalSha256: "144379506a04d945"
slug: "/uk/docs/stdlib/net/http3/frames"
---

# Фрейми HTTP/3 — RFC 9114 §7 {#http-3-frames-rfc-9114-7}

Кожен фрейм HTTP/3 має спільну структуру:

```
HTTP/3 Frame Format {
    Type (i),              ← QUIC varint
    Length (i),            ← QUIC varint: кількість байтів корисного навантаження
    Frame Payload (..),
}
```

Фрейми передаються в таких потоках:

- **Потік керування (Control stream)** — односпрямований потік із префіксом
  типу потоку `0x00`, який відкривається один раз кожною стороною; переносить
  `SETTINGS`, `CANCEL_PUSH`, `GOAWAY` і `MAX_PUSH_ID`.
- **Потоки запитів і відповідей** — ініційовані клієнтом двоспрямовані потоки
  QUIC (ідентифікатори потоків `4 × N`, до `2⁶² − 4`); переносять `DATA`,
  `HEADERS` і (сервер → клієнт) `PUSH_PROMISE`.
- **Потік серверного надсилання (Push stream)** — ініційований сервером
  односпрямований потік із префіксом типу потоку `0x01`, за яким іде varint
  `push_id`; переносить `HEADERS` і `DATA`.

І `Type`, і `Length` є цілими числами змінної довжини QUIC (RFC 9000 §16).
Невідомі типи фреймів у потоках запитів або керування ПОВИННІ ігноруватися
(RFC 9114 §7.2.8). Типи фреймів GREASE `0x1F × N + 0x21` із RFC 8701
перевіряють дотримання цієї вимоги.

## Каталог фреймів {#frame-catalogue}

| Тип | Назва | Керування | Запит | Семантика |
|-----:|------|:-------:|:-------:|-----------|
| 0x00 | `DATA` | — | ✓ | Байтовий потік тіла |
| 0x01 | `HEADERS` | — | ✓ | Закодована QPACK секція полів |
| 0x03 | `CANCEL_PUSH` | ✓ | — | Відхилення серверного надсилання (varint `push_id`) |
| 0x04 | `SETTINGS` | ✓ | — | Список параметрів із пар varint `(id, value)` |
| 0x05 | `PUSH_PROMISE` | — | ✓ | Анонс серверного надсилання (`push_id` + заголовки) |
| 0x07 | `GOAWAY` | ✓ | — | Коректне завершення з'єднання (`stream_id` або `push_id`) |
| 0x0D | `MAX_PUSH_ID` | ✓ | — | Збільшення квоти серверних надсилань (`max_push_id`) |
| будь-який | `ReservedFrame` | обидва | обидва | Пропускається наскрізно; ігнорується за RFC 9114 §7.2.8 |

У `core.net.h3.frame` функції `encode_frame(&H3Frame, &mut List<Byte>)` та
`decode_frame(&[Byte], Int) -> Result<(H3Frame, Int), H3FrameError>`
серіалізують і розбирають тип-суму `H3Frame` (`DataFrame`, `HeadersFrame`,
`CancelPushFrame`, `SettingsFrame`, `PushPromiseFrame`, `GoawayFrame`,
`MaxPushIdFrame`, `ReservedFrame`). Помилки декодування повертаються як
`H3FrameError` (`Truncated`, `VarintFailure` або `InvalidValue(Text)`).

## Тіло фрейму SETTINGS (§7.2.4) {#settings-frame-body-7-2-4}

```
SETTINGS Frame {
    Type (i) = 0x04,
    Length (i),
    Settings Entries (..) {
        Identifier (i),
        Value (i),
    }
}
```

Зареєстровані ідентифікатори (`core.net.h3.frame` і `core.net.h3.settings`):

| ID | Назва | Типово | RFC |
|---:|------|--------:|-----|
| 0x01 | `QPACK_MAX_TABLE_CAPACITY` | 0 | RFC 9204 §5 |
| 0x06 | `MAX_FIELD_SECTION_SIZE` | Не задано | RFC 9114 §7.2.4.1 |
| 0x07 | `QPACK_BLOCKED_STREAMS` | 0 | RFC 9204 §5 |
| 0x08 | `ENABLE_CONNECT_PROTOCOL` | 0 (вимк.) | RFC 9220 |
| 0x33 | `H3_DATAGRAM` | 0 (вимк.) | RFC 9297 |

`H3Settings.defaults()` опускає ідентифікатор `0x06`. Щоб оголосити скінченний
максимальний розмір нестисненої секції полів, викликайте
`with_field_section_limit(n)`. Нуль кодується явно. Значення, більші за
`2⁶² − 1` (`QUIC_VARINT_MAX`), повертають `H3Error.SettingOutOfRange`, оскільки
вони не вміщуються в ціле змінної довжини QUIC. `field_section_limit()`
повертає `Maybe.None`, коли співрозмовник опустив це налаштування, і
`Maybe.Some(n)`, коли він передав значення. Невідомі ідентифікатори
зберігаються в `H3Settings.extras`.
Див. [RFC 9114 §4.2.2](https://www.rfc-editor.org/rfc/rfc9114#section-4.2.2).

Побайтовий `SETTINGS` із `qpack_max_table_capacity=4`,
`max_field_section_size=8`:

```
[0x04]        ← тип SETTINGS
[0x04]        ← довжина = 4
[0x01 0x04]   ← qpack_max_table_capacity = 4
[0x06 0x08]   ← max_field_section_size = 8
```

Див. [`frame_encode_kat`](#references) та
[`settings_codepoints`](#references).

## Допустимість фреймів (§7.2) {#frame-legality-7-2}

| Фрейм | У потоці керування | У потоці запиту | У push-потоці |
|-------|:---:|:---:|:---:|
| `DATA` | ✗ | ✓ | ✓ |
| `HEADERS` | ✗ | ✓ | ✓ |
| `CANCEL_PUSH` | ✓ | ✗ | ✗ |
| `SETTINGS` | лише першим | ✗ | ✗ |
| `PUSH_PROMISE` | ✗ | ✓ (сервер → клієнт) | ✗ |
| `GOAWAY` | ✓ | ✗ | ✗ |
| `MAX_PUSH_ID` | ✓ | ✗ | ✗ |
| `ReservedFrame` | ✓ | ✓ | ✓ |

Тип `H3Frame` надає два методи-предикати:

```verum
implement H3Frame {
    public fn is_control_stream_legal(&self) -> Bool;
    public fn is_request_stream_legal(&self) -> Bool;
}
```

Недопустимий фрейм у невідповідному потоці породжує
`H3Error.UnexpectedFrame { on_stream_kind, frame_type }` (а повторний фрейм
`SETTINGS` породжує `H3Error.SettingsRepeat`); обидві помилки відображаються на
дротовий прикладний код `H3ErrorCode.H3_FRAME_UNEXPECTED` (`0x0105`).

## Встановлення з'єднання {#connection-establishment}

Кожна сторона відкриває свій потік керування, записуючи префікс типу потоку
(varint `0x00` для керування), одразу за яким іде фрейм `SETTINGS`:

```
[0x00]                                ← тип потоку керування (varint)
[0x04] [len] [settings entries...]    ← фрейм SETTINGS
[подальші фрейми керування...]
```

Інші типи односпрямованих потоків (`UniStreamType`, кодуються й декодуються
функціями `encode_stream_type` і `decode_stream_type`):

- **Push-потік** — тип `0x01` (за яким іде varint `push_id`, ініціюється сервером)
- **Потік кодувальника QPACK** — тип `0x02`
- **Потік декодувальника QPACK** — тип `0x03`

Кожна кінцева точка створює власні односпрямовані потоки керування, кодувальника
й декодувальника. Див. [QPACK](./qpack).

## Сценарій серверного надсилання (Server Push) {#server-push-flow}

Клієнт дозволяє серверне надсилання, оголошуючи `MAX_PUSH_ID`; сервер надсилає
`PUSH_PROMISE` у потоці запиту з посиланням на `push_id` ресурсу, що
надсилається, після чого відкриває односпрямований push-потік із заголовками та
тілом відповіді.

Дротова структура `PUSH_PROMISE`:

```
[0x05]                          ← тип
[length]                        ← varint: push_id_len + encoded_headers_len
[push_id]                       ← varint
[encoded_headers ...]           ← секція полів QPACK
```

Керування потоком:

- `CANCEL_PUSH(push_id)` — будь-яка сторона відхиляє активне серверне надсилання.
- `MAX_PUSH_ID(id)` — клієнт підвищує допустиму квоту серверних надсилань.

Див. [серверне надсилання](./server-push).

## GOAWAY {#goaway}

Сигнал коректного завершення з'єднання в потоці керування. Корисне навантаження
— одне ціле змінної довжини (varint):

- **Від сервера:** останній `stream_id` ініційованого клієнтом запиту, який
  сервер обробить.
- **Від клієнта:** останній `push_id`, який клієнт прийме.

Подальші потоки з ідентифікаторами вище за вказаний відхиляються з кодом
`H3ErrorCode.H3_REQUEST_CANCELLED` (`0x010C`).

## Джерела {#references}

- `core/net/h3/frame.vr`
- `vcs/specs/L2-standard/net/h3/frame_encode_kat.vr`
- `vcs/specs/L2-standard/net/h3/frame_roundtrip.vr`
- `vcs/specs/L2-standard/net/h3/frame_type_codepoints.vr`
- `vcs/specs/L2-standard/net/h3/settings_codepoints.vr`
- `vcs/specs/L2-standard/net/h3/frame_qpack_typecheck.vr`
- `vcs/specs/L2-standard/net/h3/h3_error_variants.vr`
