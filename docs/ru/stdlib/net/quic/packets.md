---
sidebar_position: 3
title: "Пакеты QUIC (RFC 9000 §17)"
description: "Форматы пакетов с длинным и коротким заголовком, Version Negotiation, Retry, кодирование номеров пакетов и защищённый конвейер сборки и приёма."
status: partial
status_detail: "Кодеки заголовков пакетов, объединение пакетов и конвейеры TX/RX/Retry имеют частичное покрытие тестами соответствия в интерпретаторе в core-tests/net/quic/packet и core-tests/net/quic/connection_sm/{tx, rx, coalesce, retry}; паритет нативного AOT отслеживается отдельно."
locale: "ru"
canonicalId: "stdlib/net/quic/packets"
canonicalSha256: "40f566b52b8d963b"
slug: "/ru/docs/stdlib/net/quic/packets"
---

# Пакеты QUIC — RFC 9000 §17 {#quic-packets-rfc-9000-17}

Кодек открытых пакетов находится в `core.net.quic.packet` и предоставляет тип-сумму `Packet` (`Long(LongPacket)`, `Short(ShortHeader)`, `VersionNegotiation { .. }`) наряду с `parse_long`, `parse_short`, `encode_packet_number_len` и `decode_packet_number` (все поля типов `LongHeader`, `LongBody`, `LongPacket`, `ShortHeader` и `Packet.VersionNegotiation` являются приватными для `core.net.quic.packet`). Защищённые конвейеры TX, RX, объединения пакетов и обработки Retry, сочетающие герметизацию AEAD и защиту заголовков, находятся в `core.net.quic.connection_sm.{tx, rx, coalesce, retry}`.

## Быстрый старт {#quick-start}

```verum
mount core.net.quic.version.{is_supported, is_greased};
mount core.net.quic.packet.{
    Packet, parse_long, encode_packet_number_len, decode_packet_number,
};

fn main() {
    // Проверка поддержки QUIC v1 и обнаружения GREASE-версий по RFC 8701.
    assert(is_supported(0x00000001_u32));
    assert(is_greased(0x0A1A2A3A_u32));

    // Усечение номера пакета 0x0001_0005 при largest_acked = 0x0001_0000.
    let (truncated, pn_bytes) = encode_packet_number_len(65541_u64, Maybe.Some(65536_u64));
    let recovered = decode_packet_number(65536_u64, truncated, (pn_bytes as UInt32) * 8_u32);
    assert_eq(recovered, 65541_u64);

    // Декодирование открытого пакета Initial (1-байтовый PN, 4-байтовый DCID, пустые SCID и токен).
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

## Пакеты с длинным заголовком (§17.2) {#long-header-packets-17-2}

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
| [Только Initial]   |
|   Token Length (i) |
|   Token (..)       |
+--------------------+
| Length (i)         |  // байты PN + полезная нагрузка + 16-байтовый тег AEAD
| Packet Number (1..4) |
| Payload (..)       |
+--------------------+
```

Биты длинного типа `TT` выбирают `LongPacketType`:

| Биты типа | Подтип | Первый байт (после снятия защиты заголовка) |
| :---: | --- | --- |
| `00` | `Initial` | `0xC0 \| (pn_len - 1)` |
| `01` | `ZeroRtt` | `0xD0 \| (pn_len - 1)` |
| `10` | `Handshake` | `0xE0 \| (pn_len - 1)` |
| `11` | `Retry` | `0xF0` (без номера пакета) |

Согласно RFC 9000 §17.2, зарезервированные биты `RR` должны быть равны `0` после снятия защиты заголовка (`TransportErrorCode.PROTOCOL_VIOLATION` при ненулевых битах; автоматическая проверка зарезервированных битов и фиксированного бита после снятия защиты заголовка в `packet.vr` / `rx.vr` пока не выполняется).

### Initial, Handshake и 0-RTT (§17.2.2–§17.2.4) {#initial-handshake-and-0-rtt-17-2-2-17-2-4}

Пакеты Initial переносят ранние кадры `CRYPTO` и `ACK`, а также опциональный токен Retry или `NEW_TOKEN`. Пример открытой раскладки для пакета Initial с пустым токеном и 4-байтовым DCID:

```text
0xC0                                       // первый байт, pn_len = 1
0x00 0x00 0x00 0x01                        // VERSION_1
0x04 0xAA 0xBB 0xCC 0xDD                   // 4-байтовый DCID
0x00                                       // пустой SCID
0x00                                       // нулевая длина токена
0x04                                       // Length = 4 (1 PN + 3 полезная нагрузка)
0x02                                       // packet_number = 2
0x01 0x02 0x03                             // полезная нагрузка
```

Пакеты Handshake и 0-RTT используют ту же раскладку заголовка без полей Token, различаясь только битами типа и ключами шифрования.

### Retry (§17.2.5) {#retry-17-2-5}

Пакет QUIC v1 Retry несёт выбранный сервером исходный CID, непрозрачный токен Retry и 16-байтовый тег целостности `AEAD_AES_128_GCM`, вычисленный на фиксированных ключе и nonce из RFC 9001 §5.8 (`core.net.quic.crypto.retry`):

```text
0xF0..0xFF                                 // первый байт, type = 11 (Retry)
0x00 0x00 0x00 0x01                        // VERSION_1
[длина DCID + DCID]
[длина SCID + SCID]
[Retry Token (переменной длины)]
[Тег целостности (16 байт)]
```

Используйте `core.net.quic.connection_sm.retry.build_server_retry` на сервере и `accept_retry` на клиенте; `accept_retry` проверяет тег и выводит новые ключи Initial из серверного Retry SCID ([RFC 9001 §5.2](https://www.rfc-editor.org/rfc/rfc9001#section-5.2)).

### Version Negotiation (§17.2.1) {#version-negotiation-17-2-1}

Когда `Version == 0x00000000` (`VERSION_NEGOTIATION`), `parse_long` декодирует пакет согласования версий, содержащий список 4-байтовых поддерживаемых версий. `core.net.quic.version` определяет `VERSION_1` (`0x00000001`), `VERSION_2` (`0x6B3343CF`, RFC 9369) и `VERSION_NEGOTIATION` (`0x00000000`). `is_supported(v)` принимает `VERSION_1`; `is_greased(v)` распознаёт значения GREASE по RFC 8701 вида `0x?A?A?A?A`.

## Пакеты с коротким заголовком (§17.3) {#short-header-packets-17-3}

Пакеты 1-RTT опускают длину DCID в сетевом представлении (она известна из длины локального CID):

```text
+-+-+-+-+-+-+-+-+
|0|1|S|R R|K|P P|    // form(0) | fixed(1) | spin | reserved(2) | key_phase | pn_len-1(2)
+-+-+-+-+-+-+-+-+
| Destination CID (dcid_len байт)       |
| Packet Number (1..4 байта)            |
| Payload (..)                          |
```

- Бит 7 (`form`) = `0`; бит 6 (`fixed`) = `1` (обязателен, если не согласовано GREASE-изменение бита).
- Бит 5 (`spin`) = бит измерения задержки (spin bit) по RFC 9000 §17.4.
- Биты 4–3 (`reserved`) = должны быть `0` после снятия защиты заголовка.
- Бит 2 (`key_phase`) = переключается при каждой ротации ключей по RFC 9001 §6.
- Биты 1–0 (`pn_len - 1`) = 1, 2, 3 или 4 байта номера пакета.

Защита заголовка маскирует младшие 5 бит первого байта и байты номера пакета, оставляя наблюдаемыми биты `form`, `fixed` и `spin`.

## Кодирование номера пакета (§17.1) {#packet-number-encoding-17-1}

Номера пакетов — это 62-битные целые числа, усекаемые до 1–4 байт в сетевом формате. `encode_packet_number_len(pn: UInt64, largest_acked: Maybe<UInt64>) -> (UInt32, UInt8)` выбирает кратчайшее однозначное кодирование:

```text
range_of_interest = 2 * (pn - largest_acked)
pn_nbits = floor(log2(range_of_interest)) + 1   // RFC 9000 §A.2
pn_len   = (pn_nbits + 7) / 8
```

`decode_packet_number(largest_pn, truncated_pn, pn_nbits)` восстанавливает полный номер пакета согласно RFC 9000 §A.3.

## Защищённые конвейеры TX, объединения и RX {#protected-tx-coalescing-and-rx-pipelines}

```text
frames: List<QuicFrame>
  -> encode_frame для каждого кадра
  -> сборка открытого заголовка (первый байт, версия, CID, [токен], длина, PN)
  -> AEAD seal(key, nonce = iv XOR pn, aad = header, payload)
  -> наложение маски защиты заголовка по выборке sample = wire[pn_offset + 4 .. pn_offset + 20]
  -> сетевая дейтаграмма
```

- **TX (`core.net.quic.connection_sm.tx`)**: `LongPacketInput.new` и `ShortPacketInput.new` заимствуют CID, кадры и направленные ключи `QuicSpaceKeys`, а затем передаются в `build_long_packet` или `build_short_packet`. Короткие полезные нагрузки (например, 1-байтовый PN и 1-байтовый `PING`) автоматически дополняются функцией `encode_frames` как минимум до `4 - pn_len` байт, чтобы 16-байтовая выборка для защиты заголовка была доступна без ручного добавления `PADDING`. Номера пакетов `>= 2⁶²` завершаются ошибкой `TxError.InvalidPacketNumber`; передача `LongPacketType.Retry` возвращает `TxError.InvalidLongPacketType`.
- **Объединение (`core.net.quic.connection_sm.coalesce`)**: передавайте записи `CoalescedPacket.{initial, zero_rtt, handshake, one_rtt}` в `CoalescePlan.new(version, dcid, scid, packets, pad_to)` и вызывайте `assemble(&plan)`. Может присутствовать не более одного пакета с коротким заголовком, и только последним (`CoalesceError.MultipleShortHeaders` / `CoalesceError.ShortHeaderNotLast`). `pad_to` задаёт минимальную длину дейтаграммы вплоть до `MAX_PLPMTU`, добавляя `PADDING` внутрь аутентифицированной полезной нагрузки последнего пакета (пустой план с ненулевым `pad_to` возвращает `CoalesceError.InvalidDatagramSize`).
- **RX (`core.net.quic.connection_sm.rx`)**: `parse_long_packet` и `parse_short_packet` возвращают `Result<InboundPacket, RxError>`. `InboundPacket.consumed()` сообщает число потреблённых сетевых байтов для всех вариантов; `InboundLongPacket` и `InboundShortPacket` предоставляют `packet_number()` и `payload()`. Ошибки проверки тега возвращают `RxError.AeadFailure`.

## См. также {#see-also}

- [Обзор `core.net.quic`](/ru/docs/stdlib/net/quic/) — карта модулей и статус соответствия.
- [Кадры QUIC](/ru/docs/stdlib/net/quic/frames) — кодирование кадров полезной нагрузки.
- [Криптография QUIC](/ru/docs/stdlib/net/quic/crypto) — ключи AEAD, защита заголовков и тег Retry.
