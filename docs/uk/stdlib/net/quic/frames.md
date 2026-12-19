---
sidebar_position: 2
title: "Кадри QUIC (RFC 9000 §19)"
description: "Побайтовий дротовий формат і класифікація кожного типу кадру QUIC у core.net.quic.frame."
locale: "uk"
canonicalId: "stdlib/net/quic/frames"
canonicalSha256: "9d927c0af3db9d76"
slug: "/uk/docs/stdlib/net/quic/frames"
---

# Кадри QUIC — RFC 9000 §19 {#quic-frames-rfc-9000-19}

Кожен пакет QUIC несе послідовність кадрів. Рівень кадрів міститься в `core.net.quic.frame` і надає єдину суму типів `QuicFrame` із 24 варіантами (`core/net/quic/frame.vr:169`). Кількість варіантів не збігається з кількістю кодів типів RFC: кілька кодів поділяють один варіант (`AckFrame` охоплює `0x02`/`0x03`), а кілька варіантів розділяють одну концепцію (`MaxStreamsBidi` / `MaxStreamsUni`, `ConnectionCloseTransport` / `ConnectionCloseApplication`). Останнім є `Datagram` з RFC 9221. Кожен кадр серіалізується так:

```
Type (QUIC varint) || [frame-specific fields]
```

## Каталог кадрів {#frame-catalogue}

| Тип | Назва | Вимагає ACK | Зондувальний | Розділ | KAT |
|-----:|------|:---:|:---:|--------|-----|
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
| 0x30/31 | `DATAGRAM` (без довж. / з довж.) | ✓ | — | RFC 9221 | [`connection_close_datagram_kat`](#references) |

Стовпець «Вимагає ACK» визначає, чи повинна інша сторона надіслати `ACK` протягом `max_ack_delay`. Стовпець «Зондувальний» позначає кадри, які МОЖУТЬ передаватися маршрутом, що ще не пройшов перевірку (RFC 9000 §9.1). Обидва атрибути є публічними предикатами типу `QuicFrame`: `QuicFrame.is_ack_eliciting()` та `QuicFrame.is_probing()` (`core/net/quic/frame.vr:205`, `:216`).

## Кодування цілих чисел змінної довжини {#variable-length-integer-encoding}

Кожне поле кадру з позначкою `(i)` в RFC 9000 є цілим змінної довжини QUIC (varint, §16). Старші 2 біти першого байта кодують загальну довжину:

| Префікс | Довжина | Діапазон значень |
|:------:|:------:|-------------|
| `00` | 1 байт | 0 ..= 63 |
| `01` | 2 байти | 0 ..= 16,383 |
| `10` | 4 байти | 0 ..= 2³⁰ − 1 |
| `11` | 8 байтів | 0 ..= 2⁶² − 1 |

Примітив міститься в `core.encoding.varint` у вигляді `quic_encode` / `quic_decode`. Кожен розібраний приклад із RFC 9000 §A.1 закріплено побайтово у [`varint_examples_errors_kat`](#references):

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

## Байт типу кадру STREAM {#stream-frame-type-byte}

`STREAM` (§19.8) кодує три біти прапорців безпосередньо в байті типу:

```
Type = 0b00001OLF   де
  O = біт OFF (присутнє поле offset)
  L = біт LEN (присутнє поле length)
  F = біт FIN (завершальний кадр у цьому потоці)
```

`core.net.quic.frame.encode_frame` завжди встановлює `L`, встановлює `O` тоді й лише тоді, коли `offset > 0`, та встановлює `F` відповідно до поля `fin` кадру. Результуючі значення байта типу:

| Тип | Умова |
|:----:|-----------|
| 0x0A | offset = 0, fin = false |
| 0x0B | offset = 0, fin = true |
| 0x0E | offset > 0, fin = false |
| 0x0F | offset > 0, fin = true |

Значення `0x08`, `0x09`, `0x0C`, `0x0D` є коректними на дроті (біт LEN очищено — довжина виводиться з охоплюючого пакета). warp генерує лише форми зі встановленим `L`, оскільки об'єднує кілька кадрів в одному пакеті.

`assemble_stream_frames` обліковує повний закодований кадр у межах простору пакета та вікна перевантаження. Лише нові прикладні байти витрачають кредит керування потоком з'єднання. Закритий потік може надіслати один порожній FIN, коли його заголовок уміщується, навіть за нульового кредиту даних. Нові кадри починаються з наступного ненадісланого зміщення. Повернутий курсор обирає потік після останнього, що видав кадр.

## Розкладка кадру ACK {#ack-frame-layout}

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

Діапазони зберігаються у спадному порядку PN. Проміжок між діапазоном `i` та діапазоном `i+1` задовольняє `prev.smallest = curr.largest + gap + 2` (§19.3.1). Завершення `ECN Counts` присутнє тоді й лише тоді, коли `Type = 0x03`, і містить три цілі змінної довжини (varint) для лічильників ECT(0), ECT(1) та CE.

`AckRanges` — це `List<AckRange>` із типом-уточненням, де кожна послідовність викликів `insert_pn` доведена шаром SMT як така, що зберігає відсутність перетинів + строге спадання + `gap ≥ 2` (теорема V3).

## Кадр CONNECTION_CLOSE {#connectionclose}

Два окремі байти типу кодують помилки транспортного та прикладного рівнів (§19.19 / §19.20):

```
Transport (0x1C):  type(i) | error_code(i) | frame_type(i) | reason_len(i) | reason_bytes
Application (0x1D): type(i) | error_code(i) | reason_len(i) | reason_bytes
```

Поле `frame_type` у транспортному варіанті визначає вихідний кадр, що спричинив помилку (`0` = загальна). Жоден із варіантів не вимагає ACK (§13.2.1) — інша сторона НЕ ПОВИННА підтверджувати `CONNECTION_CLOSE` кадром ACK. `core.net.quic.error.TransportErrorCode` каталогізує 17 зареєстрованих транспортних помилок плюс діапазон `CRYPTO_ERROR_BASE = 0x0100`, що використовується для передавання сповіщень TLS (TLS Alert).

## Кадр DATAGRAM (RFC 9221) {#datagram-rfc-9221}

Два байти типу розрізняють датаграми без поля довжини та з префіксом довжини:

```
0x30: type | data (займає решту пакета)
0x31: type | length(i) | data
```

Використовуйте форму з довжиною, коли датаграма не є останнім кадром у пакеті; форма без довжини легша, але повинна бути завершальною. Параметр `max_datagram_frame_size` (транспортний параметр `0x20`) оголошує підтримку іншою стороною.

## Посилання {#references}

Файли KAT, усі проходять перевірку типів:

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
