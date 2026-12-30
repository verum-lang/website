---
sidebar_position: 2
title: "Фреймы QUIC (RFC 9000 §19)"
description: "Побайтовый сетевой формат и классификация каждого типа фреймов QUIC в core.net.quic.frame."
status: partial
status_detail: "core.net.quic.frame, core.net.quic.ack_ranges и core.net.quic.connection_sm.stream_assembler имеют частичное покрытие тестами соответствия в интерпретаторе наряду с зонтичным набором core-tests/net/quic; полные кодеки полезной нагрузки и паритет нативного AOT отслеживаются отдельно."
locale: "ru"
canonicalId: "stdlib/net/quic/frames"
canonicalSha256: "0572cceb6dfc0607"
slug: "/ru/docs/stdlib/net/quic/frames"
---

# Фреймы QUIC — RFC 9000 §19 {#quic-frames-rfc-9000-19}

Каждый пакет QUIC переносит последовательность фреймов. Кодек фреймов
расположен в `core.net.quic.frame` и предоставляет единый тип-сумму
`QuicFrame` из 24 вариантов. Число вариантов отличается от числа кодов типов
в RFC, поскольку несколько проводных кодов разделяют один вариант
(`AckFrame` охватывает `0x02`/`0x03`, `StreamFrame` — `0x08`–`0x0F`,
`Datagram` — `0x30`/`0x31`), тогда как направленные концепции разделены на
отдельные варианты (`MaxStreamsBidi`/`MaxStreamsUni`,
`StreamsBlockedBidi`/`StreamsBlockedUni`,
`ConnectionCloseTransport`/`ConnectionCloseApplication`).

Каждый фрейм сериализуется в виде:

```text
Type (QUIC varint) || [frame-specific fields]
```

За сериализацию и разбор отвечают функции `encode_frame(&QuicFrame, &mut List<Byte>) -> Int`,
`decode_frame(&[Byte], Int) -> Result<(QuicFrame, Int), FrameError>` и
`decode_all_frames(&[Byte]) -> Result<List<QuicFrame>, FrameError>`. Сбои
декодирования возвращают `FrameError` (`Truncated`, `InvalidType(UInt64)`,
`InvalidValue(Text)` или `VarintFailure`).

## Быстрый старт {#quick-start}

Выполните кодирование и декодирование фрейма `MAX_DATA` по RFC 9000 (round-trip) на чистом Verum:

```verum
mount core.net.quic.frame.{QuicFrame, encode_frame, decode_frame};

fn main() {
    let f = QuicFrame.MaxData(1_048_576_u64);
    let mut wire: List<Byte> = [];
    encode_frame(&f, &mut wire);
    let (decoded, next_pos) = decode_frame(wire.as_slice(), 0).unwrap();
    assert_eq(next_pos, wire.len());
    match decoded {
        QuicFrame.MaxData(limit) => assert_eq(limit, 1_048_576_u64),
        _ => panic("expected MaxData frame"),
    }
    print(f"quic frame ok: {wire.len()} bytes\n");
}
```

## Каталог фреймов {#frame-catalogue}

| Тип | Название | Вызывает ACK | Зондирующий (Probing) | Спецификация |
| ---: | --- | :---: | :---: | --- |
| `0x00` | `PADDING` | — | Да | RFC 9000 §19.1 |
| `0x01` | `PING` | Да | — | RFC 9000 §19.2 |
| `0x02`/`0x03` | `ACK` / `ACK_ECN` | — | — | RFC 9000 §19.3 |
| `0x04` | `RESET_STREAM` | Да | — | RFC 9000 §19.4 |
| `0x05` | `STOP_SENDING` | Да | — | RFC 9000 §19.5 |
| `0x06` | `CRYPTO` | Да | — | RFC 9000 §19.6 |
| `0x07` | `NEW_TOKEN` | Да | — | RFC 9000 §19.7 |
| `0x08`–`0x0F` | `STREAM` (8 комбинаций флагов) | Да | — | RFC 9000 §19.8 |
| `0x10` | `MAX_DATA` | Да | — | RFC 9000 §19.9 |
| `0x11` | `MAX_STREAM_DATA` | Да | — | RFC 9000 §19.10 |
| `0x12`/`0x13` | `MAX_STREAMS` (bidi/uni) | Да | — | RFC 9000 §19.11 |
| `0x14` | `DATA_BLOCKED` | Да | — | RFC 9000 §19.12 |
| `0x15` | `STREAM_DATA_BLOCKED` | Да | — | RFC 9000 §19.13 |
| `0x16`/`0x17` | `STREAMS_BLOCKED` (bidi/uni) | Да | — | RFC 9000 §19.14 |
| `0x18` | `NEW_CONNECTION_ID` | Да | Да | RFC 9000 §19.15 |
| `0x19` | `RETIRE_CONNECTION_ID` | Да | — | RFC 9000 §19.16 |
| `0x1A` | `PATH_CHALLENGE` | Да | Да | RFC 9000 §19.17 |
| `0x1B` | `PATH_RESPONSE` | Да | Да | RFC 9000 §19.18 |
| `0x1C` | `CONNECTION_CLOSE` (транспортный) | — | — | RFC 9000 §19.19 |
| `0x1D` | `CONNECTION_CLOSE` (прикладной) | — | — | RFC 9000 §19.19 |
| `0x1E` | `HANDSHAKE_DONE` | Да | — | RFC 9000 §19.20 |
| `0x30`/`0x31` | `DATAGRAM` (без длины / с длиной) | Да | — | RFC 9221 |

`QuicFrame` предоставляет три предиката: `is_ack_eliciting()` (формирует
обязательство пира ответить ACK в пределах `max_ack_delay`), `is_probing()`
(допускает передачу по неподтверждённым маршрутам согласно RFC 9000 §9.1) и
`is_flow_controlled()` (`true` только для `StreamFrame`).

## Кодирование целых чисел переменной длины {#variable-length-integer-encoding}

Каждое поле фрейма, помеченное `(i)` в RFC 9000, представляет собой целое
число переменной длины QUIC (§16). Два старших бита первого байта определяют
длину закодированного значения в байтах:

| Префикс | Длина | Диапазон значений |
| :---: | :---: | --- |
| `00` | 1 байт | `0 ..= 63` |
| `01` | 2 байта | `0 ..= 16,383` |
| `10` | 4 байта | `0 ..= 2³⁰ − 1` |
| `11` | 8 байт | `0 ..= 2⁶² − 1` |

Кодек находится в `core.encoding.varint` (`quic_encode`, `quic_encode_into`, `quic_decode`):

```verum
mount core.collections.List;
mount core.encoding.varint.{quic_decode};

fn decode_rfc9000_varints() {
    // RFC 9000 §A.1: 0x25 -> 37
    let b1: List<Byte> = [0x25_u8];
    let (v1, _) = quic_decode(b1.as_slice(), 0).unwrap();
    assert_eq(v1, 37_u64);

    // 0x7b 0xbd -> 15_293
    let b2: List<Byte> = [0x7B_u8, 0xBD_u8];
    let (v2, _) = quic_decode(b2.as_slice(), 0).unwrap();
    assert_eq(v2, 15_293_u64);

    // 0xc2 0x19 0x7c 0x5e 0xff 0x14 0xe8 0x8c -> 151_288_809_941_952_652
    let b8: List<Byte> = [
        0xC2_u8, 0x19_u8, 0x7C_u8, 0x5E_u8,
        0xFF_u8, 0x14_u8, 0xE8_u8, 0x8C_u8,
    ];
    let (v8, _) = quic_decode(b8.as_slice(), 0).unwrap();
    assert_eq(v8, 151_288_809_941_952_652_u64);
}
```

## Байт типа фрейма `STREAM` {#stream-frame-type-byte}

Фрейм `STREAM` (§19.8) упаковывает три бита флагов в младшие биты байта типа:

```text
Type = 0b00001OLF where
  O = OFF bit (offset field present)
  L = LEN bit (length field present)
  F = FIN bit (final frame on this stream)
```

`encode_frame` всегда устанавливает бит `L` (чтобы фреймы можно было безопасно
объединять в одном пакете), устанавливает `O` тогда и только тогда, когда
`offset > 0`, и устанавливает `F` в соответствии с `fin`:

| Тип | Условие |
| :---: | --- |
| `0x0A` | `offset == 0`, `fin == false` |
| `0x0B` | `offset == 0`, `fin == true` |
| `0x0E` | `offset > 0`, `fin == false` |
| `0x0F` | `offset > 0`, `fin == true` |

Проводные формы `0x08`, `0x09`, `0x0C` и `0x0D` (`LEN` сброшен — фрейм
простирается до конца пакета) принимаются функцией `decode_frame`.

В `core.net.quic.connection_sm.stream_assembler` функция
`assemble_stream_frames` (в паре с `AssemblyBudget.from_caps`) списывает
полный закодированный размер фрейма из ёмкости пакета и окна перегрузки, тогда
как из кредита управления потоком соединения списываются только вновь
отправленные байты приложения. Закрытый поток может отправить пустой фрейм
`FIN`, если его заголовок помещается в пакет, даже при нулевом кредите данных.

## Формат фрейма `ACK` {#ack-frame-layout}

```text
ACK Frame {
    Type (i) = 0x02..0x03,
    Largest Acknowledged (i),
    ACK Delay (i),
    ACK Range Count (i),
    First ACK Range (i),       // length of first range
    ACK Range (..) ... ,       // (gap, range_length) pairs
    [ECN Counts (..)],         // three varints when Type == 0x03
}
```

Диапазоны упорядочены по убыванию номеров пакетов с условием
`prev.smallest = curr.largest + gap + 2` (§19.3.1). `AckRanges`
(`core.net.quic.ack_ranges`) поддерживает непересекающиеся, строго убывающие
интервалы с зазором `>= 2` при каждом вызове `insert_pn` (проверяется через
`is_valid()`).

## `CONNECTION_CLOSE` {#connectionclose}

Два различных байта типа разделяют закрытие на уровне транспорта и на уровне
приложения (RFC 9000 §19.19):

```text
Transport (0x1C):   type(i) || error_code(i) || frame_type(i) || reason_len(i) || reason_bytes
Application (0x1D): type(i) || error_code(i) || reason_len(i) || reason_bytes
```

Ни один из вариантов не вызывает ACK (§13.2.1). `core.net.quic.error.TransportErrorCode`
определяет 17 зарегистрированных транспортных кодов ошибок (от `0x00` до `0x10`)
плюс `CRYPTO_ERROR_BASE = 0x0100` для передачи оповещений TLS.

## `DATAGRAM` (RFC 9221) {#datagram-rfc-9221}

```text
0x30: type || data                 (consumes remainder of packet)
0x31: type || length(i) || data    (explicit length, safe to coalesce)
```

Поддержка со стороны пира объявляется через транспортный параметр
`max_datagram_frame_size` (`0x20`).

## См. также {#see-also}

- [Обзор `core.net.quic`](/ru/docs/stdlib/net/quic/) — карта модулей и статус соответствия.
- [Пакеты QUIC](/ru/docs/stdlib/net/quic/packets) — как закодированные фреймы упаковываются и защищаются.
- [Восстановление в QUIC](/ru/docs/stdlib/net/quic/recovery) — `AckRanges` и обработка фреймов, вызывающих ACK, при обнаружении потерь.
