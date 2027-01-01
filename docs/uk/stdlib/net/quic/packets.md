---
sidebar_position: 3
title: "Пакети QUIC (RFC 9000 §17)"
description: "Формати пакетів із довгим і коротким заголовками, узгодження версій (Version Negotiation), Retry, кодування номерів пакетів і захищений конвеєр формування/приймання."
status: partial
status_detail: "Кодеки заголовків пакетів, об’єднання пакетів (coalescing) та конвеєри TX/RX/Retry мають часткове покриття тестами відповідності в інтерпретаторі у core-tests/net/quic/packet та core-tests/net/quic/connection_sm/{tx, rx, coalesce, retry}; паритет нативного AOT відстежується окремо."
locale: "uk"
canonicalId: "stdlib/net/quic/packets"
canonicalSha256: "40f566b52b8d963b"
slug: "/uk/docs/stdlib/net/quic/packets"
---

# Пакети QUIC — RFC 9000 §17 {#quic-packets-rfc-9000-17}

Кодек відкритих пакетів міститься в `core.net.quic.packet` і відкриває тип-суму
`Packet` (`Long(LongPacket)`, `Short(ShortHeader)`, `VersionNegotiation { .. }`)
разом із `parse_long`, `parse_short`, `encode_packet_number_len` і `decode_packet_number` (усі поля `LongHeader`, `LongBody`, `LongPacket`, `ShortHeader` та `Packet.VersionNegotiation` є приватними для `core.net.quic.packet`).
Захищені конвеєри TX, RX, об'єднання пакетів і Retry, що поєднують запечатування AEAD та
захист заголовків, розташовані в `core.net.quic.connection_sm.{tx, rx, coalesce, retry}`.

## Швидкий старт {#quick-start}

```verum
mount core.net.quic.version.{is_supported, is_greased};
mount core.net.quic.packet.{
    Packet, parse_long, encode_packet_number_len, decode_packet_number,
};

fn main() {
    // Перевірити підтримку QUIC v1 і виявлення версій GREASE за RFC 8701.
    assert(is_supported(0x00000001_u32));
    assert(is_greased(0x0A1A2A3A_u32));

    // Усікти номер пакета 0x0001_0005 за заданого largest_acked = 0x0001_0000.
    let (truncated, pn_bytes) = encode_packet_number_len(65541_u64, Maybe.Some(65536_u64));
    let recovered = decode_packet_number(65536_u64, truncated, (pn_bytes as UInt32) * 8_u32);
    assert_eq(recovered, 65541_u64);

    // Декодувати відкритий пакет Initial (1-байтовий PN, 4-байтовий DCID, порожні SCID і токен).
    let raw: [Byte; 17] = [
        0xC0_u8,
        0x00_u8, 0x00_u8, 0x00_u8, 0x01_u8,
        0x04_u8, 0xAA_u8, 0xBB_u8, 0xCC_u8, 0xDD_u8,
        0x00_u8, 0x00_u8, 0x04_u8, 0x02_u8,
        0x01_u8, 0x02_u8, 0x03_u8,
    ];
    let packet = parse_long(&raw[..]).unwrap();
    assert(packet is Packet.Long(_));
    print(f"quic packet decode ok: pn={recovered}\n");
}
```

## Пакети з довгим заголовком (§17.2) {#long-header-packets-17-2}

```text
+-+-+-+-+-+-+-+-+
|1|1|T T|R R|P P|    // form(1) | fixed(1) | type(2) | reserved(2) | pn_len-1(2)
+-+-+-+-+-+-+-+-+
|     Version (32)   |
+--------------------+
| DCID Length (8)    |
| DCID (0..160)      |
| SCID Length (8)    |
| SCID (0..160)      |
+--------------------+
| [Лише Initial]     |
|   Token Length (i) |
|   Token (..)       |
+--------------------+
| Length (i)         |  // байти PN + корисне навантаження + 16-байтовий тег AEAD
| Packet Number (1..4) |
| Payload (..)       |
+--------------------+
```

Біти довгого типу `TT` обирають `LongPacketType`:

| Біти типу | Підтип | Перший байт (після зняття HP) |
| :---: | --- | --- |
| `00` | `Initial` | `0xC0 \| (pn_len - 1)` |
| `01` | `ZeroRtt` | `0xD0 \| (pn_len - 1)` |
| `10` | `Handshake` | `0xE0 \| (pn_len - 1)` |
| `11` | `Retry` | `0xF0` (без номера пакета) |

Згідно з RFC 9000 §17.2, зарезервовані біти `RR` повинні дорівнювати `0` після зняття захисту заголовків (`TransportErrorCode.PROTOCOL_VIOLATION` для ненульових бітів; автоматична перевірка зарезервованих бітів і фіксованого біта після зняття HP ще не виконується в `packet.vr` / `rx.vr`).

### Initial, Handshake та 0-RTT (§17.2.2–§17.2.4) {#initial-handshake-and-0-rtt-17-2-2-17-2-4}

Пакети Initial переносять ранні фрейми `CRYPTO` й `ACK`, а також необов'язковий токен
Retry або `NEW_TOKEN`. Приклад відкритої розмітки для пакета Initial із порожнім токеном
і 4-байтовим DCID:

```text
0xC0                                       // перший байт, pn_len = 1
0x00 0x00 0x00 0x01                        // VERSION_1
0x04 0xAA 0xBB 0xCC 0xDD                   // 4-байтовий DCID
0x00                                       // порожній SCID
0x00                                       // нульова довжина токена
0x04                                       // Length = 4 (1 PN + 3 байти даних)
0x02                                       // packet_number = 2
0x01 0x02 0x03                             // корисне навантаження
```

Пакети Handshake та 0-RTT використовують ту саму розмітку заголовка без полів Token,
відрізняючись лише бітами типу та ключами шифрування.

### Retry (§17.2.5) {#retry-17-2-5}

Пакет Retry у QUIC v1 несе обраний сервером вихідний CID, непрозорий токен Retry та
16-байтовий тег цілісності `AEAD_AES_128_GCM`, обчислений із фіксованим ключем і nonce
згідно з RFC 9001 §5.8 (`core.net.quic.crypto.retry`):

```text
0xF0..0xFF                                 // перший байт, type = 11 (Retry)
0x00 0x00 0x00 0x01                        // VERSION_1
[DCID length + DCID]
[SCID length + SCID]
[Retry Token (змінна довжина)]
[Integrity Tag (16 байтів)]
```

Використовуйте `core.net.quic.connection_sm.retry.build_server_retry` на сервері та
`accept_retry` на клієнті; `accept_retry` перевіряє тег і виводить свіжі ключі
Initial із серверного Retry SCID ([RFC 9001 §5.2](https://www.rfc-editor.org/rfc/rfc9001#section-5.2)).

### Узгодження версій (§17.2.1) {#version-negotiation-17-2-1}

Коли `Version == 0x00000000` (`VERSION_NEGOTIATION`), `parse_long` декодує пакет
Version Negotiation, що містить список 4-байтових підтримуваних версій. `core.net.quic.version`
визначає `VERSION_1` (`0x00000001`), `VERSION_2` (`0x6B3343CF`, RFC 9369) і
`VERSION_NEGOTIATION` (`0x00000000`). `is_supported(v)` приймає `VERSION_1`;
`is_greased(v)` зіставляється зі значеннями GREASE за RFC 8701 вигляду `0x?A?A?A?A`.

## Пакети з коротким заголовком (§17.3) {#short-header-packets-17-3}

Пакети 1-RTT пропускають довжину DCID на дроті (вона відома з локальної довжини CID):

```text
+-+-+-+-+-+-+-+-+
|0|1|S|R R|K|P P|    // form(0) | fixed(1) | spin | reserved(2) | key_phase | pn_len-1(2)
+-+-+-+-+-+-+-+-+
| Destination CID (dcid_len байтів)     |
| Packet Number (1..4 байти)            |
| Payload (..)                          |
```

- Біт 7 (`form`) = `0`; біт 6 (`fixed`) = `1` (обов'язковий, якщо не узгоджено біт GREASE).
- Біт 5 (`spin`) = біт вимірювання затримки за RFC 9000 §17.4.
- Біти 4–3 (`reserved`) = повинні дорівнювати `0` після зняття захисту заголовків.
- Біт 2 (`key_phase`) = перемикається під час кожної ротації ключів за RFC 9001 §6.
- Біти 1–0 (`pn_len - 1`) = 1, 2, 3 або 4 байти PN.

Захист заголовків маскує молодші 5 бітів першого байта та байти номера пакета,
залишаючи біти `form`, `fixed` і `spin` відкритими для спостереження.

## Кодування номера пакета (§17.1) {#packet-number-encoding-17-1}

Номери пакетів — це 62-бітові цілі числа, усічені до 1–4 байтів на дроті.
`encode_packet_number_len(pn: UInt64, largest_acked: Maybe<UInt64>) -> (UInt32, UInt8)`
обирає найкоротше однозначне кодування:

```text
range_of_interest = 2 * (pn - largest_acked)
pn_nbits = floor(log2(range_of_interest)) + 1   // RFC 9000 §A.2
pn_len   = (pn_nbits + 7) / 8
```

`decode_packet_number(largest_pn, truncated_pn, pn_nbits)` відновлює повний номер
пакета згідно з RFC 9000 §A.3.

## Захищені конвеєри TX, об'єднання пакетів та RX {#protected-tx-coalescing-and-rx-pipelines}

```text
frames: List<QuicFrame>
  -> encode_frame для кожного фрейму
  -> побудова відкритого заголовка (перший байт, версія, CID, [токен], довжина, PN)
  -> запечатування AEAD seal(key, nonce = iv XOR pn, aad = header, payload)
  -> застосування маски захисту заголовків із вибірки sample = wire[pn_offset + 4 .. pn_offset + 20]
  -> мережева дейтаграма
```

- **TX (`core.net.quic.connection_sm.tx`)**: `LongPacketInput.new` і `ShortPacketInput.new` позичають CID, фрейми та спрямовані `QuicSpaceKeys`, а далі передаються до `build_long_packet` або `build_short_packet`. Короткі корисні навантаження (наприклад, 1-байтовий PN плюс 1-байтовий `PING`) автоматично доповнюються функцією `encode_frames` щонайменше до `4 - pn_len` байтів, щоб 16-байтова вибірка захисту заголовків була доступна без ручного додавання `PADDING`. Номери пакетів `>= 2⁶²` завершуються з `TxError.InvalidPacketNumber`; передавання `LongPacketType.Retry` повертає `TxError.InvalidLongPacketType`.
- **Об'єднання пакетів (`core.net.quic.connection_sm.coalesce`)**: передавайте записи `CoalescedPacket.{initial, zero_rtt, handshake, one_rtt}` до `CoalescePlan.new(version, dcid, scid, packets, pad_to)` і викликайте `assemble(&plan)`. У дейтаграмі може бути щонайбільше один пакет із коротким заголовком, і лише останнім (`CoalesceError.MultipleShortHeaders` / `CoalesceError.ShortHeaderNotLast`). `pad_to` задає мінімальну довжину дейтаграми до `MAX_PLPMTU`, додаючи `PADDING` усередину автентифікованого корисного навантаження останнього пакета (порожній план із ненульовим `pad_to` повертає `CoalesceError.InvalidDatagramSize`).
- **RX (`core.net.quic.connection_sm.rx`)**: `parse_long_packet` і `parse_short_packet` повертають `Result<InboundPacket, RxError>`. `InboundPacket.consumed()` повідомляє кількість спожитих байтів дроту для всіх варіантів; `InboundLongPacket` та `InboundShortPacket` надають `packet_number()` і `payload()`. Збої перевірки тегу повертають `RxError.AeadFailure`.

## Див. також {#see-also}

- [Огляд `core.net.quic`](/uk/docs/stdlib/net/quic/) — карта модулів і статус відповідності.
- [Фрейми QUIC](/uk/docs/stdlib/net/quic/frames) — кодування фреймів корисного навантаження.
- [Криптографія QUIC](/uk/docs/stdlib/net/quic/crypto) — ключі AEAD, захист заголовків і тег Retry.
