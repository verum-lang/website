---
sidebar_position: 2
title: "Фрейми HTTP/3 (RFC 9114 §7)"
description: "Поточний до байта мережевий формат кожного типу фрейму HTTP/3 у потоках запитів, відповідей і керування."
locale: "uk"
canonicalId: "stdlib/net/http3/frames"
canonicalSha256: "221f2015c3d103a5"
slug: "/uk/docs/stdlib/net/http3/frames"
---

# Фрейми HTTP/3 — RFC 9114 §7 {#http-3-frames-rfc-9114-7}

Кожен фрейм HTTP/3 має спільну форму:

```
HTTP/3 Frame Format {
    Type (i),              ← QUIC varint
    Length (i),            ← QUIC varint: кількість байтів корисного навантаження
    Frame Payload (..),
}
```

Фрейми передаються в:

- **Потоці керування (control stream)** — однонаправленому потоці 0x03, ініційованому сервером; SETTINGS,
  CANCEL_PUSH, GOAWAY, MAX_PUSH_ID.
- **Потоках запитів / відповідей** — двонаправлених потоках 0x00–0xFFFFFFFC;
  DATA, HEADERS, PUSH_PROMISE.
- **Потоці проштовхування (push stream)** — однонаправленому потоці 0x01, ініційованому сервером; HEADERS, DATA.

І Type, і Length є цілими числами змінної довжини QUIC (QUIC varint, §16). Невідомі типи фреймів у
потоках запитів або керування ПОВИННІ ігноруватися (§7.2.8). Типи фреймів GREASE
`0x1F × N + 0x21` із RFC 8701 перевіряють дотримання цього правила.

## Каталог фреймів {#frame-catalogue}

| Тип | Назва | Керування | Запит | Семантика |
|----:|-------|:---------:|:-----:|-----------|
| 0x00 | `DATA` | — | ✓ | Потік байтів тіла |
| 0x01 | `HEADERS` | — | ✓ | Секція полів, закодована в QPACK |
| 0x03 | `CANCEL_PUSH` | ✓ | — | Відхилення серверного проштовхування (varint `push_id`) |
| 0x04 | `SETTINGS` | ✓ | — | Список параметрів: пари varint (id, value) |
| 0x05 | `PUSH_PROMISE` | — | ✓ | Оголошення серверного проштовхування (push_id + заголовки) |
| 0x07 | `GOAWAY` | ✓ | — | Плавне завершення (stream_id або push_id) |
| 0x0D | `MAX_PUSH_ID` | ✓ | — | Підвищення бюджету проштовхувань (max_push_id) |
| будь-який | `ReservedFrame` | обидва | обидва | Наскрізне передавання, ігнорувати .8 |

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

Зареєстровані ідентифікатори:

| ID | Назва | За замовчуванням | RFC |
|---:|-------|-----------------:|-----|
| 0x01 | `QPACK_MAX_TABLE_CAPACITY` | 0 | RFC 9204 §5 |
| 0x06 | `MAX_FIELD_SECTION_SIZE` | Не вказано | RFC 9114 §7.2.4.1 |
| 0x07 | `QPACK_BLOCKED_STREAMS` | 0 | RFC 9204 §5 |
| 0x08 | `ENABLE_CONNECT_PROTOCOL` | 0 (вимкнено) | RFC 9220 |
| 0x33 | `H3_DATAGRAM` | 0 (вимкнено) | RFC 9297 |

`H3Settings.defaults()` опускає ідентифікатор 0x06. Щоб оголосити скінченний
максимальний розмір нестисненої секції полів, викличте `with_field_section_limit(n)`.
Нуль кодується явно. Значення понад 2⁶² − 1 повертають
`H3Error.SettingOutOfRange`, оскільки вони не вміщуються у ціле змінної довжини
QUIC. `field_section_limit()` повертає `Maybe.None`, якщо співрозмовник не вказав
цей параметр, і `Maybe.Some(n)`, якщо він передав значення.
[RFC 9114 §4.2.2](https://www.rfc-editor.org/rfc/rfc9114#section-4.2.2)

Побайтово точний SETTINGS із `qpack_max_table_capacity=4`,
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

| Фрейм | У потоці керування | У потоці запиту | У потоці проштовхування |
|-------|:---:|:---:|:---:|
| DATA | ✗ | ✓ | ✓ |
| HEADERS | ✗ | ✓ | ✓ |
| CANCEL_PUSH | ✓ | ✗ | ✗ |
| SETTINGS | лише першим | ✗ | ✗ |
| PUSH_PROMISE | ✗ | ✓ (клієнт → сервер) | ✗ |
| GOAWAY | ✓ | ✗ | ✗ |
| MAX_PUSH_ID | ✓ | ✗ | ✗ |
| ReservedFrame | ✓ | ✓ | ✓ |

Алгебраїчний тип даних містить це у двох предикатних методах:

```verum
implement H3Frame {
    public fn is_control_stream_legal(&self) -> Bool;
    public fn is_request_stream_legal(&self) -> Bool;
}
```

Недопустимий фрейм у невідповідному потоці спричиняє `H3Error.FRAME_UNEXPECTED`.

## Встановлення з'єднання {#connection-establishment}

Перший байт у потоці керування має бути префіксом типу потоку
(varint `0x00` для потоку керування), за яким одразу йде фрейм SETTINGS:

```
[0x00]                                ← тип потоку керування (varint)
[0x04] [len] [settings entries...]    ← фрейм SETTINGS
[further control frames...]
```

Інші однонаправлені потоки, ініційовані сервером:

- **Потік кодувальника QPACK** — тип `0x02`
- **Потік декодувальника QPACK** — тип `0x03`

Клієнт відкриває власні потоки кодувальника / декодувальника, що віддзеркалюють ці ролі.
Див. [QPACK](./qpack).

## Схема серверного проштовхування {#server-push-flow}

Клієнт дозволяє проштовхування, оголошуючи `MAX_PUSH_ID`; сервер відкриває
PUSH_PROMISE у потоці запиту з посиланням на `push_id` проштовхуваного ресурсу;
згодом сервер відкриває однонаправлений потік проштовхування, що несе
заголовки та тіло відповіді.

Мережевий формат PUSH_PROMISE:

```
[0x05]                          ← тип
[length]                        ← varint: push_id_len + encoded_headers_len
[push_id]                       ← varint
[encoded_headers ...]           ← секція полів QPACK
```

Керування потоком:

- `CANCEL_PUSH(push_id)` — будь-яка зі сторін відхиляє активне проштовхування.
- `MAX_PUSH_ID(id)` — клієнт підвищує ліміт проштовхувань сервера.

Див. [серверне проштовхування](./server-push).

## GOAWAY {#goaway}

Сигнал плавного завершення в потоці керування. Корисне навантаження — одне
ціле змінної довжини varint:

- **Від сервера:** останній `stream_id`, який сервер обробить.
- **Від клієнта:** останній `push_id`, який клієнт прийме.

Подальші потоки з ідентифікатором вище за цей мають бути скинуті з кодом
`H3_REQUEST_CANCELLED`.

## Посилання {#references}

- `core/net/h3/frame.vr`
- `vcs/specs/L2-standard/net/h3/frame_encode_kat.vr`
- `vcs/specs/L2-standard/net/h3/frame_roundtrip.vr`
- `vcs/specs/L2-standard/net/h3/frame_type_codepoints.vr`
- `vcs/specs/L2-standard/net/h3/settings_codepoints.vr`
- `vcs/specs/L2-standard/net/h3/frame_qpack_typecheck.vr`
- `vcs/specs/L2-standard/net/h3/h3_error_variants.vr`
