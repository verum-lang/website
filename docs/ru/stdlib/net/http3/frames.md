---
sidebar_position: 2
title: "Фреймы HTTP/3 (RFC 9114 §7)"
description: "Побайтовое сетевое представление каждого типа фреймов HTTP/3 на потоках запросов, ответов и управления."
locale: "ru"
canonicalId: "stdlib/net/http3/frames"
canonicalSha256: "221f2015c3d103a5"
slug: "/ru/docs/stdlib/net/http3/frames"
---

# Фреймы HTTP/3 — RFC 9114 §7 {#http-3-frames-rfc-9114-7}

Каждый фрейм HTTP/3 имеет общую структуру:

```
HTTP/3 Frame Format {
    Type (i),              ← QUIC varint
    Length (i),            ← QUIC varint: количество байт полезной нагрузки
    Frame Payload (..),
}
```

Фреймы передаются по следующим потокам:

- **Поток управления (Control stream)** — инициируемый сервером однонаправленный поток 0x03; SETTINGS,
  CANCEL_PUSH, GOAWAY, MAX_PUSH_ID.
- **Потоки запросов / ответов** — двунаправленные потоки 0x00–0xFFFFFFFC;
  DATA, HEADERS, PUSH_PROMISE.
- **Поток отправки (Push stream)** — инициируемый сервером однонаправленный поток 0x01; HEADERS, DATA.

И Type, и Length являются числами QUIC varint (§16). Неизвестные типы фреймов на
потоках запросов или управления ДОЛЖНЫ игнорироваться (§7.2.8). Типы фреймов GREASE
вида `0x1F × N + 0x21` из RFC 8701 проверяют соблюдение этого правила.

## Каталог фреймов {#frame-catalogue}

| Тип | Имя | Управление | Запрос | Семантика |
|-----:|------|:-------:|:-------:|-----------|
| 0x00 | `DATA` | — | ✓ | Поток байт тела |
| 0x01 | `HEADERS` | — | ✓ | Секция полей в кодировке QPACK |
| 0x03 | `CANCEL_PUSH` | ✓ | — | Отклонить серверную отправку (varint `push_id`) |
| 0x04 | `SETTINGS` | ✓ | — | Список параметров: пары varint `(id, value)` |
| 0x05 | `PUSH_PROMISE` | — | ✓ | Объявление серверной отправки (`push_id` + заголовки) |
| 0x07 | `GOAWAY` | ✓ | — | Плавное завершение (`stream_id` или `push_id`) |
| 0x0D | `MAX_PUSH_ID` | ✓ | — | Увеличить бюджет отправок (`max_push_id`) |
| любой | `ReservedFrame` | оба | оба | Сквозной пропуск, игнорировать .8 |

## Тело фрейма SETTINGS (§7.2.4) {#settings-frame-body-7-2-4}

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

Зарегистрированные идентификаторы:

| ID | Имя | По умолчанию | RFC |
|---:|------|--------:|-----|
| 0x01 | `QPACK_MAX_TABLE_CAPACITY` | 0 | RFC 9204 §5 |
| 0x06 | `MAX_FIELD_SECTION_SIZE` | Не указано | RFC 9114 §7.2.4.1 |
| 0x07 | `QPACK_BLOCKED_STREAMS` | 0 | RFC 9204 §5 |
| 0x08 | `ENABLE_CONNECT_PROTOCOL` | 0 (выкл.) | RFC 9220 |
| 0x33 | `H3_DATAGRAM` | 0 (выкл.) | RFC 9297 |

`H3Settings.defaults()` опускает идентификатор 0x06. Чтобы объявить конечный
максимальный размер несжатой секции полей, вызовите `with_field_section_limit(n)`.
Ноль кодируется явно. Значения больше 2⁶² − 1 возвращают
`H3Error.SettingOutOfRange`, поскольку не помещаются в целое переменной длины QUIC.
`field_section_limit()` возвращает `Maybe.None`, если собеседник опустил
этот параметр, и `Maybe.Some(n)`, если он передал значение.
[RFC 9114 §4.2.2](https://www.rfc-editor.org/rfc/rfc9114#section-4.2.2)

Побайтово точный фрейм SETTINGS с `qpack_max_table_capacity=4`,
`max_field_section_size=8`:

```
[0x04]        ← тип SETTINGS
[0x04]        ← длина = 4
[0x01 0x04]   ← qpack_max_table_capacity = 4
[0x06 0x08]   ← max_field_section_size = 8
```

См. [`frame_encode_kat`](#references) и
[`settings_codepoints`](#references).

## Допустимость фреймов (§7.2) {#frame-legality-7-2}

| Фрейм | На потоке управления | На потоке запроса | На потоке отправки |
|-------|:---:|:---:|:---:|
| DATA | ✗ | ✓ | ✓ |
| HEADERS | ✗ | ✓ | ✓ |
| CANCEL_PUSH | ✓ | ✗ | ✗ |
| SETTINGS | только первый | ✗ | ✗ |
| PUSH_PROMISE | ✗ | ✓ (клиент → сервер) | ✗ |
| GOAWAY | ✓ | ✗ | ✗ |
| MAX_PUSH_ID | ✓ | ✗ | ✗ |
| ReservedFrame | ✓ | ✓ | ✓ |

Алгебраический тип (ADT) выражает это через два метода-предиката:

```verum
implement H3Frame {
    public fn is_control_stream_legal(&self) -> Bool;
    public fn is_request_stream_legal(&self) -> Bool;
}
```

Недопустимый фрейм на неподходящем потоке вызывает ошибку `H3Error.FRAME_UNEXPECTED`.

## Установка соединения {#connection-establishment}

Первым байтом на потоке управления должен быть префикс типа потока
(varint `0x00` для управления), за которым сразу следует фрейм SETTINGS:

```
[0x00]                                ← тип потока управления (varint)
[0x04] [len] [settings entries...]    ← фрейм SETTINGS
[дальнейшие управляющие фреймы...]
```

Другие однонаправленные потоки, инициируемые сервером:

- **Поток кодировщика QPACK** — тип `0x02`
- **Поток декодера QPACK** — тип `0x03`

Клиент открывает собственные потоки кодировщика / декодера, зеркально повторяя эти роли.
См. [QPACK](./qpack).

## Схема серверной отправки (Server Push) {#server-push-flow}

Клиент разрешает отправку, объявляя `MAX_PUSH_ID`; сервер отправляет
PUSH_PROMISE на потоке запроса со ссылкой на `push_id` отправляемого ресурса;
затем сервер открывает однонаправленный поток отправки, несущий заголовки и тело ответа.

Сетевое представление PUSH_PROMISE:

```
[0x05]                          ← тип
[length]                        ← varint: push_id_len + encoded_headers_len
[push_id]                       ← varint
[encoded_headers ...]           ← секция полей QPACK
```

Управление потоком:

- `CANCEL_PUSH(push_id)` — любая сторона отклоняет ожидающую отправку.
- `MAX_PUSH_ID(id)` — клиент увеличивает лимит отправок сервера.

См. [server push](./server-push).

## GOAWAY {#goaway}

Сигнал плавного завершения на потоке управления. Полезная нагрузка — одиночный
varint:

- **От сервера:** последний `stream_id`, который сервер обработает.
- **От клиента:** последний `push_id`, который клиент примет.

Дальнейшие потоки с идентификатором выше указанного должны быть сброшены с кодом
`H3_REQUEST_CANCELLED`.

## Источники {#references}

- `core/net/h3/frame.vr`
- `vcs/specs/L2-standard/net/h3/frame_encode_kat.vr`
- `vcs/specs/L2-standard/net/h3/frame_roundtrip.vr`
- `vcs/specs/L2-standard/net/h3/frame_type_codepoints.vr`
- `vcs/specs/L2-standard/net/h3/settings_codepoints.vr`
- `vcs/specs/L2-standard/net/h3/frame_qpack_typecheck.vr`
- `vcs/specs/L2-standard/net/h3/h3_error_variants.vr`
