---
sidebar_position: 2
title: "Фреймы QUIC (RFC 9000 §19)"
description: "Побайтовый сетевой формат и классификация каждого типа фреймов QUIC в core.net.quic.frame."
locale: "ru"
canonicalId: "stdlib/net/quic/frames"
canonicalSha256: "9d927c0af3db9d76"
slug: "/ru/docs/stdlib/net/quic/frames"
---

# Фреймы QUIC — RFC 9000 §19 {#quic-frames-rfc-9000-19}

Каждый пакет QUIC несёт последовательность фреймов. Уровень фреймов расположен в `core.net.quic.frame` и предоставляет единый суммарный тип `QuicFrame` с 24 вариантами (`core/net/quic/frame.vr:169`). Их количество не совпадает с числом кодов типов RFC: несколько кодов разделяют один вариант (`AckFrame` охватывает 0x02/0x03), а несколько вариантов разделяют одну концепцию (`MaxStreamsBidi` / `MaxStreamsUni`, `ConnectionCloseTransport` / `ConnectionCloseApplication`). Последний вариант — `Datagram` из RFC 9221. Каждый фрейм сериализуется в виде:

```
Type (QUIC varint) || [поля конкретного фрейма]
```

## Каталог фреймов {#frame-catalogue}

| Тип | Имя | Требует ACK | Зондирующий | Раздел | KAT |
|-----:|------|:---:|:---:|--------|-----|
| 0x00 | `PADDING` | — | ✓ | §19.1 | [`misc_frames_kat`](#references) |
| 0x01 | `PING` | ✓ | — | §19.2 | [`misc_frames_kat`](#references) |
| 0x02/03 | `ACK` / `ACK_ECN` | — | — | §19.3 | [`ack_frame_encode_kat`](#references), [`ack_frame_large_values_kat`](#references) |
| 0x04 | `RESET_STREAM` | ✓ | — | §19.4 | [`misc_frames_kat`](#references) |
| 0x05 | `STOP_SENDING` | ✓ | — | §19.5 | [`misc_frames_kat`](#references) |
| 0x06 | `CRYPTO` | ✓ | — | §19.6 | [`crypto_stream_frame_encode_kat`](#references) |
| 0x07 | `NEW_TOKEN` | ✓ | — | §19.7 | [`misc_frames_kat`](#references), [`new_token_datagram_surface`](#references) |
| 0x08–0x0F | `STREAM` (8 комбинаций флагов) | ✓ | — | §19.8 | [`crypto_stream_frame_encode_kat`](#references), [`stream_frame_large_varint_kat`](#references) |
| 0x10 | `MAX_DATA` | ✓ | — | §19.9 | [`flow_control_frames_kat`](#references) |
| 0x11 | `MAX_STREAM_DATA` | ✓ | — | §19.10 | [`flow_control_frames_kat`](#references) |
| 0x12/13 | `MAX_STREAMS` (bidi/uni) | ✓ | — | §19.11 | [`flow_control_frames_kat`](#references) |
| 0x14 | `DATA_BLOCKED` | ✓ | — | §19.12 | [`flow_control_frames_kat`](#references) |
| 0x15 | `STREAM_DATA_BLOCKED` | ✓ | — | §19.13 | [`flow_control_frames_kat`](#references) |
| 0x16/17 | `STREAMS_BLOCKED` (bidi/uni) | ✓ | — | §19.14 | [`flow_control_frames_kat`](#references) |
| 0x18 | `NEW_CONNECTION_ID` | ✓ | ✓ | §19.15 | [`new_retire_cid_frame_kat`](#references) |
| 0x19 | `RETIRE_CONNECTION_ID` | ✓ | — | §19.16 | [`new_retire_cid_frame_kat`](#references) |
| 0x1A | `PATH_CHALLENGE` | ✓ | ✓ | §19.17 | [`misc_frames_kat`](#references) |
| 0x1B | `PATH_RESPONSE` | ✓ | ✓ | §19.18 | [`misc_frames_kat`](#references) |
| 0x1C | `CONNECTION_CLOSE` (транспорт) | — | — | §19.19 | [`connection_close_datagram_kat`](#references) |
| 0x1D | `CONNECTION_CLOSE` (приложение) | — | — | §19.20 | [`connection_close_datagram_kat`](#references) |
| 0x1E | `HANDSHAKE_DONE` | ✓ | — | §19.21 | [`misc_frames_kat`](#references) |
| 0x30/31 | `DATAGRAM` (без длины / с длиной) | ✓ | — | RFC 9221 | [`connection_close_datagram_kat`](#references) |

Столбец «Требует ACK» определяет, обязана ли противоположная сторона отправить подтверждение ACK в течение `max_ack_delay`. Столбец «Зондирующий» отмечает фреймы, которые МОГУТ передаваться по пути, ещё не прошедшему валидацию (RFC 9000 §9.1). Оба свойства доступны как публичные предикаты типа `QuicFrame`: `QuicFrame.is_ack_eliciting()` и `QuicFrame.is_probing()` (`core/net/quic/frame.vr:205`, `:216`).

## Кодирование целых чисел переменной длины {#variable-length-integer-encoding}

Каждое поле фрейма, помеченное `(i)` в RFC 9000, представляет собой varint QUIC (§16). Старшие 2 бита первого байта задают общую длину:

| Префикс | Длина | Диапазон значений |
|:------:|:------:|-------------|
| `00` | 1 байт | 0 ..= 63 |
| `01` | 2 байта | 0 ..= 16 383 |
| `10` | 4 байта | 0 ..= 2³⁰ − 1 |
| `11` | 8 байт | 0 ..= 2⁶² − 1 |

Примитив находится в модуле `core.encoding.varint` под именами `quic_encode` и `quic_decode`. Каждый разобранный пример из RFC 9000 §A.1 побайтово зафиксирован в [`varint_examples_errors_kat`](#references):

```verum
mount core.encoding.varint.{quic_decode};

// RFC 9000 §A.1: 0x25 → 37
let (v, _) = quic_decode(&[0x25_u8], 0).unwrap();
assert(v == 37_u64);

// 0x7b 0xbd → 15293
let (v, _) = quic_decode(&[0x7B_u8, 0xBD_u8], 0).unwrap();
assert(v == 15_293_u64);

// 0xc2 0x19 0x7c 0x5e 0xff 0x14 0xe8 0x8c → 151_288_809_941_952_652
let wire: List<Byte> = [
    0xC2_u8, 0x19_u8, 0x7C_u8, 0x5E_u8,
    0xFF_u8, 0x14_u8, 0xE8_u8, 0x8C_u8,
];
let (v, _) = quic_decode(wire.as_slice(), 0).unwrap();
assert(v == 151_288_809_941_952_652_u64);
```

## Байт типа фрейма STREAM {#stream-frame-type-byte}

Фрейм `STREAM` (§19.8) кодирует три битовых флага непосредственно в байте типа:

```
Type = 0b00001OLF   где
  O = бит OFF (присутствует поле offset)
  L = бит LEN (присутствует поле length)
  F = бит FIN (финальный фрейм в этом потоке)
```

`core.net.quic.frame.encode_frame` всегда устанавливает `L`, устанавливает `O` тогда и только тогда, когда `offset > 0`, и задаёт `F` в соответствии с полем `fin` фрейма. Возможные значения байта типа:

| Тип | Условие |
|:----:|-----------|
| 0x0A | offset = 0, fin = false |
| 0x0B | offset = 0, fin = true |
| 0x0E | offset > 0, fin = false |
| 0x0F | offset > 0, fin = true |

Значения 0x08, 0x09, 0x0C, 0x0D допустимы в сетевом представлении (бит LEN сброшен — длина вычисляется по вмещающему пакету). warp генерирует только формы с установленным битом `L`, поскольку объединяет несколько фреймов в одном пакете.

`assemble_stream_frames` учитывает полный закодированный фрейм относительно пространства пакета и окна перегрузки. Кредит управления потоком соединения расходуют только новые прикладные байты. Закрытый поток может отправить один пустой FIN, если его заголовок помещается, даже при нулевом кредите данных. Новые фреймы начинаются со следующего неотправленного смещения. Возвращаемый курсор выбирает поток, следующий за последним потоком, породившим фрейм.

## Формат фрейма ACK {#ack-frame-layout}

```
ACK Frame {
    Type (i) = 0x02..0x03,
    Largest Acknowledged (i),
    ACK Delay (i),
    ACK Range Count (i),
    First ACK Range (i),       ← длина первого диапазона
    ACK Range (..) ... ,       ← пары (gap, range_length)
    [ECN Counts (..)],         ← три varint при Type = 0x03
}
```

Диапазоны хранятся в порядке убывания номеров пакетов (PN). Промежуток (gap) между диапазоном `i` и диапазоном `i+1` удовлетворяет соотношению `prev.smallest = curr.largest + gap + 2` (§19.3.1). Завершающая секция `ECN Counts` присутствует тогда и только тогда, когда `Type = 0x03`, и содержит три целых числа переменной длины для счётчиков ECT(0), ECT(1) и CE.

`AckRanges` представляет собой `List<AckRange>` с типом-уточнением, для которого на уровне SMT доказано, что любая последовательность вызовов `insert_pn` сохраняет отсутствие перекрытий, строгое убывание и промежуток ≥ 2 (теорема V3).

## CONNECTION_CLOSE {#connectionclose}

Два различных байта типа кодируют ошибки транспортного уровня и уровня приложения (§19.19 / §19.20):

```
Transport (0x1C):  type(i) | error_code(i) | frame_type(i) | reason_len(i) | reason_bytes
Application (0x1D): type(i) | error_code(i) | reason_len(i) | reason_bytes
```

Поле `frame_type` в транспортных вариантах указывает исходный фрейм, вызвавший ошибку (0 — общая ошибка). Ни один из вариантов не требует подтверждения (§13.2.1) — принимающая сторона НЕ ДОЛЖНА отправлять ACK в ответ на `CONNECTION_CLOSE`. `core.net.quic.error.TransportErrorCode` каталогизирует 17 зарегистрированных транспортных ошибок плюс диапазон `CRYPTO_ERROR_BASE = 0x0100`, используемый для передачи предупреждений TLS (TLS Alert).

## DATAGRAM (RFC 9221) {#datagram-rfc-9221}

Два байта типа различают дейтаграммы без поля длины и с префиксом длины:

```
0x30: type | data (занимает остаток пакета)
0x31: type | length(i) | data
```

Используйте форму с длиной, когда дейтаграмма не является последним фреймом в пакете; форма без длины компактнее, но должна завершать пакет. Поддержка со стороны партнёра объявляется транспортным параметром `max_datagram_frame_size` (0x20).

## Ссылки {#references}

Файлы KAT — все проходят проверку типов:

- `vcs/specs/L2-standard/net/quic/ack_frame_encode_kat.vr`
- `vcs/specs/L2-standard/net/quic/ack_frame_large_values_kat.vr`
- `vcs/specs/L2-standard/net/quic/crypto_stream_frame_encode_kat.vr`
- `vcs/specs/L2-standard/net/quic/stream_frame_large_varint_kat.vr`
- `vcs/specs/L2-standard/net/quic/flow_control_frames_kat.vr`
- `vcs/specs/L2-standard/net/quic/misc_frames_kat.vr`
- `vcs/specs/L2-standard/net/quic/new_retire_cid_frame_kat.vr`
- `vcs/specs/L2-standard/net/quic/connection_close_datagram_kat.vr`
- `vcs/specs/L2-standard/net/quic/new_token_datagram_surface.vr`
- `vcs/specs/L2-standard/net/quic/varint_kat.vr`
- `vcs/specs/L2-standard/net/quic/varint_examples_errors_kat.vr`
- `vcs/specs/L2-standard/net/quic/frame_type_codepoints.vr`
