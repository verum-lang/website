---
sidebar_position: 2
title: "Фреймы QUIC (RFC 9000 §19)"
description: "Побайтовый сетевой формат и классификация каждого типа фреймов QUIC в core.net.quic.frame."
locale: "ru"
canonicalId: "stdlib/net/quic/frames"
canonicalSha256: "52b2e5475d33ba7b"
slug: "/ru/docs/stdlib/net/quic/frames"
---

# Фреймы QUIC — RFC 9000 §19 {#quic-frames-rfc-9000-19}

Каждый пакет QUIC переносит последовательность фреймов. Уровень фреймов
расположен в `core.net.quic.frame` (`core/net/quic/frame.vr`) и предоставляет
единый тип-сумму `QuicFrame` из 24 вариантов. Число вариантов отличается от
числа кодов типов в RFC, поскольку некоторые проводные коды разделяют один
вариант (`AckFrame` охватывает `0x02`/`0x03`, `StreamFrame` — `0x08`–`0x0F`,
`Datagram` — `0x30`/`0x31`), тогда как другие концепции разделены на несколько
вариантов (`MaxStreamsBidi` / `MaxStreamsUni`, `StreamsBlockedBidi` /
`StreamsBlockedUni`, `ConnectionCloseTransport` /
`ConnectionCloseApplication`). Последний вариант — `Datagram` из RFC 9221.
Каждый фрейм сериализуется в виде:

```
Type (QUIC varint) || [frame-specific fields]
```

За проводную сериализацию и разбор отвечают `encode_frame(&QuicFrame,
&mut List<Byte>) -> Int`, `decode_frame(&[Byte], Int) -> Result<(QuicFrame, Int),
FrameError>` и `decode_all_frames(&[Byte]) -> Result<List<QuicFrame>,
FrameError>`; ошибки декодирования возвращают `FrameError` (`Truncated`,
`InvalidType(UInt64)`, `InvalidValue(Text)` или `VarintFailure`).

## Каталог фреймов {#frame-catalogue}

| Тип | Имя | Требует ACK | Зондирующий | Раздел | KAT |
|----:|-----|:-----------:|:-----------:|--------|-----|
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
| 0x1C | `CONNECTION_CLOSE` (transport) | — | — | §19.19 | [`connection_close_datagram_kat`](#references) |
| 0x1D | `CONNECTION_CLOSE` (app) | — | — | §19.20 | [`connection_close_datagram_kat`](#references) |
| 0x1E | `HANDSHAKE_DONE` | ✓ | — | §19.21 | [`misc_frames_kat`](#references) |
| 0x30/31 | `DATAGRAM` (без длины / с длиной) | ✓ | — | RFC 9221 | [`connection_close_datagram_kat`](#references) |

Столбец «Требует ACK» определяет, обязан ли собеседник отправить ACK в пределах
`max_ack_delay`. Столбец «Зондирующий» отмечает фреймы, которые МОГУТ
передаваться по пути, ещё не прошедшему проверку (RFC 9000 §9.1). Тип
`QuicFrame` предоставляет три открытых предиката в `core/net/quic/frame.vr`:
`is_ack_eliciting()`, `is_probing()` и `is_flow_controlled()` (`true` только для
`StreamFrame`).

## Кодирование целых чисел переменной длины {#variable-length-integer-encoding}

Каждое поле фрейма с пометкой `(i)` в RFC 9000 — это QUIC varint (§16). Два
старших бита первого байта задают общую длину:

| Префикс | Длина | Диапазон значений |
|:-------:|:-----:|-------------------|
| `00` | 1 байт | 0 ..= 63 |
| `01` | 2 байта | 0 ..= 16 383 |
| `10` | 4 байта | 0 ..= 2³⁰ − 1 |
| `11` | 8 байт | 0 ..= 2⁶² − 1 |

Примитив находится в `core.encoding.varint` в виде функций `quic_encode`,
`quic_encode_into` и `quic_decode`. Все разобранные примеры из RFC 9000 §A.1
покрыты в [`varint_examples_errors_kat`](#references):

```verum
mount core.collections.List;
mount core.encoding.varint.{quic_decode};

// RFC 9000 §A.1: 0x25 → 37
let b1: List<Byte> = [0x25_u8];
let (v1, _) = quic_decode(b1.as_slice(), 0).unwrap();
assert(v1 == 37_u64);

// 0x7b 0xbd → 15_293
let b2: List<Byte> = [0x7B_u8, 0xBD_u8];
let (v2, _) = quic_decode(b2.as_slice(), 0).unwrap();
assert(v2 == 15_293_u64);

// 0xc2 0x19 0x7c 0x5e 0xff 0x14 0xe8 0x8c → 151_288_809_941_952_652
let b8: List<Byte> = [
    0xC2_u8, 0x19_u8, 0x7C_u8, 0x5E_u8,
    0xFF_u8, 0x14_u8, 0xE8_u8, 0x8C_u8,
];
let (v8, _) = quic_decode(b8.as_slice(), 0).unwrap();
assert(v8 == 151_288_809_941_952_652_u64);
```

## Байт типа фрейма STREAM {#stream-frame-type-byte}

Фрейм `STREAM` (§19.8) кодирует три бита флагов прямо в байте типа:

```
Type = 0b00001OLF   где
  O = бит OFF (присутствует поле смещения)
  L = бит LEN (присутствует поле длины)
  F = бит FIN (последний фрейм в этом потоке)
```

Функция `core.net.quic.frame.encode_frame` всегда устанавливает `L`, выставляет
`O` тогда и только тогда, когда `offset > 0`, и устанавливает `F` по полю `fin`
фрейма. Возможные значения байта типа:

| Тип | Условие |
|:---:|---------|
| 0x0A | offset = 0, fin = false |
| 0x0B | offset = 0, fin = true |
| 0x0E | offset > 0, fin = false |
| 0x0F | offset > 0, fin = true |

Значения `0x08`, `0x09`, `0x0C` и `0x0D` допустимы в сети (сброшенный бит `LEN`
означает, что длина выводится из вмещающего пакета) и принимаются функцией
`decode_frame`. `encode_frame` формирует только варианты с установленным `L`,
чтобы в одном пакете можно было объединять несколько фреймов.

В `core.net.quic.connection_sm.stream_assembler` функция
`assemble_stream_frames` (в паре с `AssemblyBudget.from_caps`) учитывает полный
закодированный фрейм в бюджете пространства пакета и окна перегрузки. Кредит
управления потоком соединения расходуют только вновь отправляемые байты
прикладных данных. Закрытый поток способен отправить пустой `FIN`, если его
заголовок помещается, даже при нулевом кредите данных. Новые фреймы начинаются
со следующего неотправленного смещения, а возвращаемый курсор указывает на
поток, следующий за последним потоком, выдавшим фрейм.

## Формат фрейма ACK {#ack-frame-layout}

```
ACK Frame {
    Type (i) = 0x02..0x03,
    Largest Acknowledged (i),
    ACK Delay (i),
    ACK Range Count (i),
    First ACK Range (i),       ← длина первого диапазона
    ACK Range (..) ... ,       ← пары (gap, range_length)
    [ECN Counts (..)],         ← три varint при type = 0x03
}
```

Диапазоны хранятся в порядке убывания номеров пакетов. Разрыв между диапазоном
`i` и диапазоном `i + 1` удовлетворяет `prev.smallest = curr.largest + gap + 2`
(§19.3.1). Хвост `ECN Counts` присутствует тогда и только тогда, когда Type =
`0x03`, и содержит три varint для счётчиков ECT(0), ECT(1) и CE.

`AckRanges` (`core.net.quic.ack_ranges`) оборачивает `List<AckRange>`, так что
каждый вызов `insert_pn` сохраняет непересекающиеся, строго убывающие интервалы
с разрывом ≥ 2 (проверяется во время выполнения через `is_valid()`, а шаги
попарного упорядочения, одноэлементного интервала и слияния смежных интервалов
формально верифицированы через `verum verify` в `v3_ackranges_theorem.vr`).

## CONNECTION_CLOSE {#connectionclose}

Два разных байта типа разделяют ошибки транспортного и прикладного уровней
(§19.19 / §19.20):

```
Transport (0x1C):   type(i) | error_code(i) | frame_type(i) | reason_len(i) | reason_bytes
Application (0x1D): type(i) | error_code(i) | reason_len(i) | reason_bytes
```

Поле `frame_type` в транспортном варианте указывает исходный тип фрейма,
вызвавший ошибку (`0` = общая ошибка). Ни один из вариантов не требует ACK
(§13.2.1) — собеседник НЕ ДОЛЖЕН отправлять ACK на `CONNECTION_CLOSE`.
`core.net.quic.error.TransportErrorCode` перечисляет 17 зарегистрированных
транспортных ошибок (от `0x00` до `0x10`) плюс `CRYPTO_ERROR_BASE = 0x0100`,
используемый для передачи оповещений TLS.

## DATAGRAM (RFC 9221) {#datagram-rfc-9221}

Два байта типа различают дейтаграммы без префикса длины и с префиксом длины:

```
0x30: type | data (занимает остаток пакета)
0x31: type | length(i) | data
```

Используйте форму с длиной (`with_length: true`), если дейтаграмма не является
последним фреймом в пакете; форма без длины компактнее, но обязана быть
завершающей. Поддержку собеседника объявляет транспортный параметр
`max_datagram_frame_size` (`0x20`).

## Ссылки {#references}

Справочные файлы KAT и спецификаций:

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
