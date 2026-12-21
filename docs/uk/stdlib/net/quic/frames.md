---
sidebar_position: 2
title: "Кадри QUIC (RFC 9000 §19)"
description: "Побайтовий дротовий формат і класифікація кожного типу кадру QUIC у core.net.quic.frame."
locale: "uk"
canonicalId: "stdlib/net/quic/frames"
canonicalSha256: "52b2e5475d33ba7b"
slug: "/uk/docs/stdlib/net/quic/frames"
---

# Кадри QUIC — RFC 9000 §19 {#quic-frames-rfc-9000-19}

Кожен пакет QUIC переносить послідовність кадрів. Шар кадрів міститься в
`core.net.quic.frame` (`core/net/quic/frame.vr`) і надає єдиний тип-суму
`QuicFrame` із 24 варіантів. Кількість варіантів відрізняється від кількості
кодів типів у RFC, оскільки деякі дротові коди поділяють один варіант
(`AckFrame` охоплює `0x02`/`0x03`, `StreamFrame` — `0x08`–`0x0F`, `Datagram` —
`0x30`/`0x31`), тоді як інші концепції розділено між варіантами
(`MaxStreamsBidi` / `MaxStreamsUni`, `StreamsBlockedBidi` /
`StreamsBlockedUni`, `ConnectionCloseTransport` /
`ConnectionCloseApplication`). Останній варіант — `Datagram` із RFC 9221. Кожен
кадр серіалізується як:

```
Type (QUIC varint) || [frame-specific fields]
```

За дротову серіалізацію та розбір відповідають `encode_frame(&QuicFrame,
&mut List<Byte>) -> Int`, `decode_frame(&[Byte], Int) -> Result<(QuicFrame, Int),
FrameError>` і `decode_all_frames(&[Byte]) -> Result<List<QuicFrame>,
FrameError>`; помилки декодування повертають `FrameError` (`Truncated`,
`InvalidType(UInt64)`, `InvalidValue(Text)` або `VarintFailure`).

## Каталог кадрів {#frame-catalogue}

| Тип | Назва | Вимагає ACK | Зондувальний | Розділ | KAT |
|----:|-------|:-----------:|:------------:|--------|-----|
| 0x00 | `PADDING` | — | ✓ | §19.1 | [`misc_frames_kat`](#references) |
| 0x01 | `PING` | ✓ | — | §19.2 | [`misc_frames_kat`](#references) |
| 0x02/03 | `ACK` / `ACK_ECN` | — | — | §19.3 | [`ack_frame_encode_kat`](#references), [`ack_frame_large_values_kat`](#references) |
| 0x04 | `RESET_STREAM` | ✓ | — | §19.4 | [`misc_frames_kat`](#references) |
| 0x05 | `STOP_SENDING` | ✓ | — | §19.5 | [`misc_frames_kat`](#references) |
| 0x06 | `CRYPTO` | ✓ | — | §19.6 | [`crypto_stream_frame_encode_kat`](#references) |
| 0x07 | `NEW_TOKEN` | ✓ | — | §19.7 | [`misc_frames_kat`](#references), [`new_token_datagram_surface`](#references) |
| 0x08–0x0F | `STREAM` (8 комбінацій прапорців) | ✓ | — | §19.8 | [`crypto_stream_frame_encode_kat`](#references), [`stream_frame_large_varint_kat`](#references) |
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
| 0x30/31 | `DATAGRAM` (без довжини / з довжиною) | ✓ | — | RFC 9221 | [`connection_close_datagram_kat`](#references) |

Стовпець «Вимагає ACK» визначає, чи зобов'язаний співрозмовник надіслати ACK у
межах `max_ack_delay`. Стовпець «Зондувальний» позначає кадри, які МОЖУТЬ
передаватися шляхом, що ще не пройшов перевірку (RFC 9000 §9.1). `QuicFrame`
надає три публічні предикати в `core/net/quic/frame.vr`: `is_ack_eliciting()`,
`is_probing()` та `is_flow_controlled()` (`true` лише для `StreamFrame`).

## Кодування цілих чисел змінної довжини {#variable-length-integer-encoding}

Кожне поле кадру з позначкою `(i)` у RFC 9000 є QUIC varint (§16). Два старші
біти першого байта кодують загальну довжину:

| Префікс | Довжина | Діапазон значень |
|:-------:|:-------:|------------------|
| `00` | 1 байт | 0 ..= 63 |
| `01` | 2 байти | 0 ..= 16 383 |
| `10` | 4 байти | 0 ..= 2³⁰ − 1 |
| `11` | 8 байтів | 0 ..= 2⁶² − 1 |

Примітив міститься в `core.encoding.varint` у вигляді функцій `quic_encode`,
`quic_encode_into` та `quic_decode`. Усі приклади з RFC 9000 §A.1 покрито в
[`varint_examples_errors_kat`](#references):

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

## Байт типу кадру STREAM {#stream-frame-type-byte}

Кадр `STREAM` (§19.8) кодує три біти прапорців безпосередньо в байті типу:

```
Type = 0b00001OLF   де
  O = біт OFF (наявне поле зміщення)
  L = біт LEN (наявне поле довжини)
  F = біт FIN (останній кадр у цьому потоці)
```

`core.net.quic.frame.encode_frame` завжди встановлює `L`, виставляє `O` тоді й
лише тоді, коли `offset > 0`, та встановлює `F` за полем `fin` кадру. Отримані
значення байта типу:

| Тип | Умова |
|:---:|-------|
| 0x0A | offset = 0, fin = false |
| 0x0B | offset = 0, fin = true |
| 0x0E | offset > 0, fin = false |
| 0x0F | offset > 0, fin = true |

Значення `0x08`, `0x09`, `0x0C` і `0x0D` є коректними на дроті (біт `LEN`
скинуто — довжина виводиться з охоплюючого пакета) і приймаються функцією
`decode_frame`. `encode_frame` видає лише форми з установленим `L`, щоб у межах
одного пакета можна було об'єднувати кілька кадрів.

У `core.net.quic.connection_sm.stream_assembler` функція
`assemble_stream_frames` (у парі з `AssemblyBudget.from_caps`) обліковує повний
закодований кадр у просторі пакета та вікні перевантаження. Кредит керування
потоком з'єднання витрачають лише нововипущені байти прикладних даних. Закритий
потік може надіслати порожній `FIN`, якщо вміщується його заголовок, навіть за
нульового кредиту даних. Нові кадри починаються з наступного ненадісланого
зміщення, а повернений курсор вибирає потік після останнього потоку, що випустив
кадр.

## Структура кадру ACK {#ack-frame-layout}

```
ACK Frame {
    Type (i) = 0x02..0x03,
    Largest Acknowledged (i),
    ACK Delay (i),
    ACK Range Count (i),
    First ACK Range (i),       ← довжина першого діапазону
    ACK Range (..) ... ,       ← пари (gap, range_length)
    [ECN Counts (..)],         ← три varint при type = 0x03
}
```

Діапазони зберігаються в порядку спадання номерів пакетів. Розрив між діапазоном
`i` і діапазоном `i + 1` задовольняє `prev.smallest = curr.largest + gap + 2`
(§19.3.1). Хвіст `ECN Counts` наявний тоді й лише тоді, коли Type = `0x03`, і
містить три varint для лічильників ECT(0), ECT(1) і CE.

`AckRanges` (`core.net.quic.ack_ranges`) обгортає `List<AckRange>`, тож кожен
виклик `insert_pn` зберігає неперетинні, строго спадні інтервали з розривом ≥ 2
(перевіряється під час виконання через `is_valid()`, а кроки попарного
впорядкування, одноелементного інтервалу та злиття суміжних інтервалів формально
верифіковано через `verum verify` у `v3_ackranges_theorem.vr`).

## CONNECTION_CLOSE {#connectionclose}

Два різні байти типу розрізняють помилки транспортного та прикладного рівнів
(§19.19 / §19.20):

```
Transport (0x1C):   type(i) | error_code(i) | frame_type(i) | reason_len(i) | reason_bytes
Application (0x1D): type(i) | error_code(i) | reason_len(i) | reason_bytes
```

Поле `frame_type` у транспортному варіанті визначає вихідний тип кадру, що
спричинив помилку (`0` = загальна помилка). Жоден із варіантів не вимагає ACK
(§13.2.1) — співрозмовник НЕ ПОВИНЕН надсилати ACK на `CONNECTION_CLOSE`.
`core.net.quic.error.TransportErrorCode` містить каталог 17 зареєстрованих
транспортних помилок (від `0x00` до `0x10`) плюс `CRYPTO_ERROR_BASE = 0x0100`,
який використовується для ретрансляції сповіщень TLS.

## DATAGRAM (RFC 9221) {#datagram-rfc-9221}

Два байти типу розрізняють дейтаграми без довжини та з префіксом довжини:

```
0x30: type | data (займає решту пакета)
0x31: type | length(i) | data
```

Використовуйте форму з довжиною (`with_length: true`), коли дейтаграма не є
останнім кадром у пакеті; форма без довжини компактніша, але має бути
завершальною. Підтримку співрозмовника оголошує транспортний параметр
`max_datagram_frame_size` (`0x20`).

## Посилання {#references}

Довідкові файли KAT та специфікацій:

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
