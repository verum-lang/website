---
sidebar_position: 2
title: "Кадри QUIC (RFC 9000 §19)"
description: "Побайтовий дротовий формат і класифікація кожного типу кадру QUIC у core.net.quic.frame."
status: partial
status_detail: "core.net.quic.frame, core.net.quic.ack_ranges та core.net.quic.connection_sm.stream_assembler мають часткове покриття тестами відповідності в інтерпретаторі поряд із парасольковим набором core-tests/net/quic; повні кодеки корисного навантаження та паритет нативного AOT відстежуються окремо."
locale: "uk"
canonicalId: "stdlib/net/quic/frames"
canonicalSha256: "0572cceb6dfc0607"
slug: "/uk/docs/stdlib/net/quic/frames"
---

# Кадри QUIC — RFC 9000 §19 {#quic-frames-rfc-9000-19}

Кожен пакет QUIC переносить послідовність кадрів. Кодек кадрів міститься в
`core.net.quic.frame` і відкриває єдиний тип-суму `QuicFrame` із 24 варіантів.
Кількість варіантів відрізняється від кількості кодів типів RFC, оскільки кілька
дротових кодів поділяють один варіант (`AckFrame` охоплює `0x02`/`0x03`,
`StreamFrame` охоплює `0x08`–`0x0F`, `Datagram` охоплює `0x30`/`0x31`), тоді як
направлені концепції розділені на окремі варіанти (`MaxStreamsBidi`/`MaxStreamsUni`,
`StreamsBlockedBidi`/`StreamsBlockedUni`, `ConnectionCloseTransport`/`ConnectionCloseApplication`).

Кожен кадр серіалізується як:

```text
Type (QUIC varint) || [frame-specific fields]
```

`encode_frame(&QuicFrame, &mut List<Byte>) -> Int`, `decode_frame(&[Byte], Int) -> Result<(QuicFrame, Int), FrameError>` і `decode_all_frames(&[Byte]) -> Result<List<QuicFrame>, FrameError>` виконують серіалізацію та розбір. Помилки декодування повертають `FrameError` (`Truncated`, `InvalidType(UInt64)`, `InvalidValue(Text)` або `VarintFailure`).

## Швидкий старт {#quick-start}

Кодуйте та декодуйте кадр RFC 9000 `MAX_DATA` із двостороннім перетворенням на чистому Verum:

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

## Каталог кадрів {#frame-catalogue}

| Тип | Назва | Вимагає ACK | Пробний (Probing) | Специфікація |
| ---: | --- | :---: | :---: | --- |
| `0x00` | `PADDING` | — | Так | RFC 9000 §19.1 |
| `0x01` | `PING` | Так | — | RFC 9000 §19.2 |
| `0x02`/`0x03` | `ACK` / `ACK_ECN` | — | — | RFC 9000 §19.3 |
| `0x04` | `RESET_STREAM` | Так | — | RFC 9000 §19.4 |
| `0x05` | `STOP_SENDING` | Так | — | RFC 9000 §19.5 |
| `0x06` | `CRYPTO` | Так | — | RFC 9000 §19.6 |
| `0x07` | `NEW_TOKEN` | Так | — | RFC 9000 §19.7 |
| `0x08`–`0x0F` | `STREAM` (8 комбінацій прапорців) | Так | — | RFC 9000 §19.8 |
| `0x10` | `MAX_DATA` | Так | — | RFC 9000 §19.9 |
| `0x11` | `MAX_STREAM_DATA` | Так | — | RFC 9000 §19.10 |
| `0x12`/`0x13` | `MAX_STREAMS` (bidi/uni) | Так | — | RFC 9000 §19.11 |
| `0x14` | `DATA_BLOCKED` | Так | — | RFC 9000 §19.12 |
| `0x15` | `STREAM_DATA_BLOCKED` | Так | — | RFC 9000 §19.13 |
| `0x16`/`0x17` | `STREAMS_BLOCKED` (bidi/uni) | Так | — | RFC 9000 §19.14 |
| `0x18` | `NEW_CONNECTION_ID` | Так | Так | RFC 9000 §19.15 |
| `0x19` | `RETIRE_CONNECTION_ID` | Так | — | RFC 9000 §19.16 |
| `0x1A` | `PATH_CHALLENGE` | Так | Так | RFC 9000 §19.17 |
| `0x1B` | `PATH_RESPONSE` | Так | Так | RFC 9000 §19.18 |
| `0x1C` | `CONNECTION_CLOSE` (транспортний) | — | — | RFC 9000 §19.19 |
| `0x1D` | `CONNECTION_CLOSE` (застосунковий) | — | — | RFC 9000 §19.19 |
| `0x1E` | `HANDSHAKE_DONE` | Так | — | RFC 9000 §19.20 |
| `0x30`/`0x31` | `DATAGRAM` (без довжини / з довжиною) | Так | — | RFC 9221 |

`QuicFrame` надає три предикати: `is_ack_eliciting()` (зумовлює обов'язок партнера надіслати ACK у межах `max_ack_delay`), `is_probing()` (дозволяє передавання неперевіреними шляхами згідно з RFC 9000 §9.1) та `is_flow_controlled()` (`true` лише для `StreamFrame`).

## Кодування цілих змінної довжини {#variable-length-integer-encoding}

Кожне поле кадру, позначене `(i)` в RFC 9000, є цілим числом змінної довжини QUIC (§16). Два старші біти першого байта визначають ширину кодування в байтах:

| Префікс | Довжина | Діапазон значень |
| :---: | :---: | --- |
| `00` | 1 байт | `0 ..= 63` |
| `01` | 2 байти | `0 ..= 16,383` |
| `10` | 4 байти | `0 ..= 2³⁰ − 1` |
| `11` | 8 байтів | `0 ..= 2⁶² − 1` |

Кодек міститься в `core.encoding.varint` (`quic_encode`, `quic_encode_into`, `quic_decode`):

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

## Байт типу кадру `STREAM` {#stream-frame-type-byte}

`STREAM` (§19.8) пакує три біти прапорців у молодші біти байта типу:

```text
Type = 0b00001OLF where
  O = OFF bit (offset field present)
  L = LEN bit (length field present)
  F = FIN bit (final frame on this stream)
```

`encode_frame` завжди встановлює `L` (щоб кадри можна було безпечно об'єднувати в одному пакеті), встановлює `O` тоді й лише тоді, коли `offset > 0`, і встановлює `F` відповідно до `fin`:

| Тип | Умова |
| :---: | --- |
| `0x0A` | `offset == 0`, `fin == false` |
| `0x0B` | `offset == 0`, `fin == true` |
| `0x0E` | `offset > 0`, `fin == false` |
| `0x0F` | `offset > 0`, `fin == true` |

Дротові форми `0x08`, `0x09`, `0x0C` і `0x0D` (скинутий біт `LEN` — кадр триває до кінця пакета) приймаються функцією `decode_frame`.

У `core.net.quic.connection_sm.stream_assembler` функція `assemble_stream_frames` (у парі з `AssemblyBudget.from_caps`) списує повний закодований розмір кадру з місткості пакета та вікна перевантаження, водночас списуючи лише щойно випущені байти застосунку з кредиту керування потоком з'єднання. Закритий потік може випустити порожній кадр `FIN`, коли його заголовок вміщується, навіть за нульового кредиту даних.

## Структура кадру `ACK` {#ack-frame-layout}

```text
ACK Frame {
    Type (i) = 0x02..0x03,
    Largest Acknowledged (i),
    ACK Delay (i),
    ACK Range Count (i),
    First ACK Range (i),       // довжина першого діапазону
    ACK Range (..) ... ,       // пари (gap, range_length)
    [ECN Counts (..)],         // три varint, коли Type == 0x03
}
```

Діапазони впорядковані за спаданням номерів пакетів із співвідношенням `prev.smallest = curr.largest + gap + 2` (§19.3.1). `AckRanges` (`core.net.quic.ack_ranges`) підтримує неперетинні, строго спадні інтервали із зазором ≥ 2 під час кожного виклику `insert_pn` (перевіряється через `is_valid()`).

## `CONNECTION_CLOSE` {#connectionclose}

Два різні байти типів розрізняють закриття транспортного та застосункового рівнів (RFC 9000 §19.19):

```text
Transport (0x1C):   type(i) || error_code(i) || frame_type(i) || reason_len(i) || reason_bytes
Application (0x1D): type(i) || error_code(i) || reason_len(i) || reason_bytes
```

Жоден із варіантів не вимагає ACK (§13.2.1). `core.net.quic.error.TransportErrorCode` визначає 17 зареєстрованих кодів транспортних помилок (`0x00` до `0x10`), а також `CRYPTO_ERROR_BASE = 0x0100` для передавання попереджень TLS.

## `DATAGRAM` (RFC 9221) {#datagram-rfc-9221}

```text
0x30: type || data                 (споживає решту пакета)
0x31: type || length(i) || data    (явна довжина, безпечно об'єднувати)
```

Підтримка вузлом оголошується через транспортний параметр `max_datagram_frame_size` (`0x20`).

## Див. також {#see-also}

- [Огляд `core.net.quic`](/uk/docs/stdlib/net/quic/) — карта модулів і статус відповідності.
- [Пакети QUIC](/uk/docs/stdlib/net/quic/packets) — як закодовані кадри обгортаються й захищаються.
- [Відновлення QUIC](/uk/docs/stdlib/net/quic/recovery) — `AckRanges` та обробка виявлення втрат для кадрів, що вимагають ACK.
