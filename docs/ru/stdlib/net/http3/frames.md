---
sidebar_position: 2
locale: "ru"
title: "Кадры HTTP/3 (RFC 9114 §7)"
description: "Побайтовая сетевая раскладка всех типов кадров HTTP/3 в потоках запросов, ответов и управления."
canonicalId: "stdlib/net/http3/frames"
canonicalSha256: "144379506a04d945"
slug: "/ru/docs/stdlib/net/http3/frames"
---

# Кадры HTTP/3 — RFC 9114 §7 {#http-3-frames-rfc-9114-7}

Каждый кадр HTTP/3 имеет общую структуру:

```
HTTP/3 Frame Format {
    Type (i),              ← QUIC varint
    Length (i),            ← QUIC varint: длина полезной нагрузки в байтах
    Frame Payload (..),
}
```

Кадры передаются по трём видам потоков:

- **Управляющий поток (Control stream)** — однонаправленный поток с префиксом
  типа `0x00`, открываемый каждой стороной один раз; переносит `SETTINGS`,
  `CANCEL_PUSH`, `GOAWAY` и `MAX_PUSH_ID`.
- **Потоки запросов и ответов (Request / response streams)** — двунаправленные
  QUIC-потоки, инициируемые клиентом (идентификаторы потоков `4 × N`, до
  `2⁶² − 4`); переносят `DATA`, `HEADERS` и (от сервера клиенту)
  `PUSH_PROMISE`.
- **Поток отправки (Push stream)** — однонаправленный поток, инициируемый
  сервером, с префиксом типа `0x01`, за которым следует varint `push_id`;
  переносит `HEADERS` и `DATA`.

Оба поля — `Type` и `Length` — являются целыми числами переменной длины QUIC
(RFC 9000 §16). Неизвестные типы кадров в потоках запросов или управления
ДОЛЖНЫ игнорироваться (RFC 9114 §7.2.8). Это требование проверяется GREASE-типами
кадров `0x1F × N + 0x21` из RFC 8701.

## Каталог кадров {#frame-catalogue}

| Тип | Имя | Управляющий | Запрос | Семантика |
|-----:|------|:-------:|:-------:|-----------|
| 0x00 | `DATA` | — | ✓ | Байтовый поток тела сообщения |
| 0x01 | `HEADERS` | — | ✓ | Секция полей в кодировке QPACK |
| 0x03 | `CANCEL_PUSH` | ✓ | — | Отклонить серверную отправку (`push_id` varint) |
| 0x04 | `SETTINGS` | ✓ | — | Список параметров в виде пар varint `(id, value)` |
| 0x05 | `PUSH_PROMISE` | — | ✓ | Анонс серверной отправки (`push_id` + заголовки) |
| 0x07 | `GOAWAY` | ✓ | — | Плавное завершение соединения (`stream_id` или `push_id`) |
| 0x0D | `MAX_PUSH_ID` | ✓ | — | Увеличение лимита отправок (`max_push_id`) |
| любой | `ReservedFrame` | оба | оба | Пропускается без обработки согласно RFC 9114 §7.2.8 |

В модуле `core.net.h3.frame` функции `encode_frame(&H3Frame, &mut List<Byte>)` и
`decode_frame(&[Byte], Int) -> Result<(H3Frame, Int), H3FrameError>` выполняют
сериализацию и разбор типа-суммы `H3Frame` (`DataFrame`, `HeadersFrame`,
`CancelPushFrame`, `SettingsFrame`, `PushPromiseFrame`, `GoawayFrame`,
`MaxPushIdFrame`, `ReservedFrame`). Ошибки декодирования возвращаются как
`H3FrameError` (`Truncated`, `VarintFailure` или `InvalidValue(Text)`).

## Тело кадра SETTINGS (§7.2.4) {#settings-frame-body-7-2-4}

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

Зарегистрированные идентификаторы (`core.net.h3.frame` и `core.net.h3.settings`):

| ID | Имя | По умолчанию | RFC |
|---:|------|--------:|-----|
| 0x01 | `QPACK_MAX_TABLE_CAPACITY` | 0 | RFC 9204 §5 |
| 0x06 | `MAX_FIELD_SECTION_SIZE` | Не задано | RFC 9114 §7.2.4.1 |
| 0x07 | `QPACK_BLOCKED_STREAMS` | 0 | RFC 9204 §5 |
| 0x08 | `ENABLE_CONNECT_PROTOCOL` | 0 (выкл.) | RFC 9220 |
| 0x33 | `H3_DATAGRAM` | 0 (выкл.) | RFC 9297 |

`H3Settings.defaults()` опускает идентификатор `0x06`. Чтобы объявить конечный
максимальный размер несжатой секции полей, вызовите `with_field_section_limit(n)`.
Ноль кодируется явно. Значения свыше `2⁶² − 1` (`QUIC_VARINT_MAX`) возвращают
`H3Error.SettingOutOfRange`, поскольку не помещаются в целое число переменной
длины QUIC. Метод `field_section_limit()` возвращает `Maybe.None`, если
удалённая сторона не передала параметр, и `Maybe.Some(n)`, если значение задано.
Неизвестные идентификаторы сохраняются в `H3Settings.extras`.
См. [RFC 9114 §4.2.2](https://www.rfc-editor.org/rfc/rfc9114#section-4.2.2).

Побайтовый кадр `SETTINGS` со значениями `qpack_max_table_capacity=4`,
`max_field_section_size=8`:

```
[0x04]        ← тип SETTINGS
[0x04]        ← длина = 4
[0x01 0x04]   ← qpack_max_table_capacity = 4
[0x06 0x08]   ← max_field_section_size = 8
```

См. [`frame_encode_kat`](#references) и [`settings_codepoints`](#references).

## Допустимость кадров (§7.2) {#frame-legality-7-2}

| Кадр | В управляющем | В запросе | В push-потоке |
|-------|:---:|:---:|:---:|
| `DATA` | ✗ | ✓ | ✓ |
| `HEADERS` | ✗ | ✓ | ✓ |
| `CANCEL_PUSH` | ✓ | ✗ | ✗ |
| `SETTINGS` | только первым | ✗ | ✗ |
| `PUSH_PROMISE` | ✗ | ✓ (сервер → клиент) | ✗ |
| `GOAWAY` | ✓ | ✗ | ✗ |
| `MAX_PUSH_ID` | ✓ | ✗ | ✗ |
| `ReservedFrame` | ✓ | ✓ | ✓ |

Тип `H3Frame` предоставляет два метода-предиката:

```verum
implement H3Frame {
    public fn is_control_stream_legal(&self) -> Bool;
    public fn is_request_stream_legal(&self) -> Bool;
}
```

Недопустимый кадр в неподходящем потоке порождает
`H3Error.UnexpectedFrame { on_stream_kind, frame_type }` (а повторный кадр
`SETTINGS` — `H3Error.SettingsRepeat`); оба варианта отображаются в сетевой код
приложения `H3ErrorCode.H3_FRAME_UNEXPECTED` (`0x0105`).

## Установление соединения {#connection-establishment}

Каждая сторона открывает свой управляющий поток, записывая префикс типа потока
(varint `0x00` для управляющего), сразу после которого идёт кадр `SETTINGS`:

```
[0x00]                                ← тип управляющего потока (varint)
[0x04] [len] [settings entries...]    ← кадр SETTINGS
[последующие управляющие кадры...]
```

Другие типы однонаправленных потоков (`UniStreamType`, кодируются и декодируются
функциями `encode_stream_type` и `decode_stream_type`):

- **Поток отправки (Push stream)** — тип `0x01` (далее varint `push_id`,
  инициируется сервером)
- **Поток кодировщика QPACK** — тип `0x02`
- **Поток декодировщика QPACK** — тип `0x03`

Каждая конечная точка открывает собственные однонаправленные потоки:
управляющий, кодировщика и декодировщика. См. [QPACK](./qpack).

## Поток серверной отправки (Server Push) {#server-push-flow}

Клиент разрешает серверную отправку, объявляя `MAX_PUSH_ID`; сервер отправляет
кадр `PUSH_PROMISE` в потоке запроса с указанием `push_id` проталкиваемого
ресурса, а затем открывает однонаправленный push-поток с заголовками и телом
ответа.

Сетевая раскладка `PUSH_PROMISE`:

```
[0x05]                          ← тип
[length]                        ← varint: push_id_len + encoded_headers_len
[push_id]                       ← varint
[encoded_headers ...]           ← секция полей QPACK
```

Управление потоком:

- `CANCEL_PUSH(push_id)` — любая из сторон отклоняет активную отправку.
- `MAX_PUSH_ID(id)` — клиент увеличивает квоту отправок для сервера.

См. [серверную отправку (Server Push)](./server-push).

## GOAWAY {#goaway}

Сигнал плавного завершения в управляющем потоке. Полезная нагрузка состоит из
одного varint:

- **От сервера:** идентификатор `stream_id` последнего клиентского запроса,
  который сервер обработает.
- **От клиента:** последний `push_id`, который клиент примет.

Последующие потоки с идентификатором выше указанного отклоняются с кодом
`H3ErrorCode.H3_REQUEST_CANCELLED` (`0x010C`).

## Ссылки {#references}

- `core/net/h3/frame.vr`
- `vcs/specs/L2-standard/net/h3/frame_encode_kat.vr`
- `vcs/specs/L2-standard/net/h3/frame_roundtrip.vr`
- `vcs/specs/L2-standard/net/h3/frame_type_codepoints.vr`
- `vcs/specs/L2-standard/net/h3/settings_codepoints.vr`
- `vcs/specs/L2-standard/net/h3/frame_qpack_typecheck.vr`
- `vcs/specs/L2-standard/net/h3/h3_error_variants.vr`
