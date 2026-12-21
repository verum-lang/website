---
sidebar_position: 3
title: "Пакети QUIC (RFC 9000 §17)"
description: "Формати довгого та короткого заголовків пакетів, узгодження версій, Retry та конвеєр розбору й побудови."
locale: "uk"
canonicalId: "stdlib/net/quic/packets"
canonicalSha256: "edebf42889a2bdb9"
slug: "/uk/docs/stdlib/net/quic/packets"
---

# Пакети QUIC — RFC 9000 §17 {#quic-packets-rfc-9000-17}

Шар відкритих пакетів міститься в `core.net.quic.packet`. Він надає тип-суму
`Packet` із трьома варіантами — `Long(LongPacket)`, `Short(ShortHeader)`,
`VersionNegotiation { dcid, scid, versions }` — а також кодеки відкритих
заголовків і номерів пакетів (`parse_long`, `parse_short`,
`encode_packet_number_len`, `decode_packet_number`). Захищені конвеєри побудови,
приймання, об'єднання пакетів та обробки Retry, які поєднують запечатування AEAD
і захист заголовків, розташовані в
`core.net.quic.connection_sm.{tx, rx, coalesce, retry}`.

## Пакети з довгим заголовком (§17.2) {#long-header-packets-17-2}

```
+-+-+-+-+-+-+-+-+
|1|1|T T|R R|P P|    ← перший байт: long(1) | fixed(1) | type(2) | reserved(2) | pn_len-1(2)
+-+-+-+-+-+-+-+-+
|     Version (32)   |
+-------------------+
| DCID Length (8)    |
| DCID (0..160)      |
| SCID Length (8)    |
| SCID (0..160)      |
+-------------------+
| [Лише Initial]     |
|   Token Length (i) |
|   Token (..)       |
+-------------------+
| Length (i)         |  ← охоплює байти PN + корисне навантаження + 16-байтний тег AEAD
| Packet Number (1..4) |
| Payload (..)         |
+-------------------+
```

Біти типу довгого заголовка `TT` обирають підтип (`LongPacketType`):

| Біти типу | Підтип | Перший байт (після зняття HP) |
|:---------:|--------|-------------------------------|
| `00` | Initial | `0xC0 \| pn_len−1` |
| `01` | 0-RTT | `0xD0 \| pn_len−1` |
| `10` | Handshake | `0xE0 \| pn_len−1` |
| `11` | Retry | `0xF0` (без PN) |

Зарезервовані біти `RR` ПОВИННІ дорівнювати 0 після зняття захисту заголовка;
якщо вони встановлені, отримувач ПОВИНЕН закрити з'єднання з кодом
`TransportErrorCode.PROTOCOL_VIOLATION`.

### Пакет Initial (§17.2.2) {#initial-packet-17-2-2}

Пакети Initial переносять перший кадр `CRYPTO` рукостискання (`ClientHello` /
`ServerHello`) та підтвердження ACK. Поле Token відтворює серверний токен Retry
(після Retry) або токен `NEW_TOKEN` (при відновленні з'єднання); в інших
випадках воно порожнє.

Дротовий формат пакета Initial із порожнім токеном і мінімальним DCID:

```
0xC0                                       ← перший байт, pn_len=1
0x00 0x00 0x00 0x01                        ← VERSION_1
0x04 0xAA 0xBB 0xCC 0xDD                   ← 4-байтний DCID
0x00                                       ← порожній SCID
0x00                                       ← порожня довжина токена
0x04                                       ← Length = 4 (1 байт PN + 3 байти навантаження)
0x02                                       ← packet_number = 2
0x01 0x02 0x03                             ← корисне навантаження
```

[`initial_handshake_parse_kat`](#references) перевіряє саме цей формат, а також
варіант із 4-байтним токеном (`"tokn"`) і відхилення усіченого токена.

### Handshake і 0-RTT (§17.2.3 / §17.2.4) {#handshake-and-0-rtt-17-2-3-17-2-4}

Ідентичні Initial за винятком полів Token; змінюються лише біти типу. Пакети
Handshake шифруються ключами AEAD етапу рукостискання, виведеними з
`handshake_secret`; 0-RTT використовує ключі ранніх даних, виведені під час
відновлення.

### Retry (§17.2.5) {#retry-17-2-5}

Пакет Retry у QUIC v1 переносить обраний сервером вихідний ідентифікатор
з'єднання (SCID), токен і 16-байтний тег цілісності. Ідентифікатор призначення
(DCID) повторює вихідний ідентифікатор клієнта з його пакета Initial.

```
0xF0–0xFF                                  ← перший байт, type=11 (Retry)
0x00 0x00 0x00 0x01                        ← VERSION_1
[DCID length + DCID]
[SCID length + SCID]
[Retry Token (variable)]
[Integrity Tag (16 bytes fixed)]
```

Тег обчислюється через `AEAD_AES_128_GCM` із фіксованими ключем і nonce із
RFC 9001 §5.8 (`core.net.quic.crypto.retry`):

```
RETRY_INTEGRITY_KEY_V1   = 0xbe0c690b9f66575a1d766b54e368c84e
RETRY_INTEGRITY_NONCE_V1 = 0x461599d35d632bf2239825bb
```

AAD складається з початкового DCID із префіксом довжини, за яким ідуть усі
отримані байти пакета Retry перед тегом. Щоб побудувати серверний Retry,
передайте версію, початковий DCID, клієнтський SCID, обраний сервером Retry SCID
і токен у `build_server_retry` із `core.net.quic.connection_sm.retry`. На боці
клієнта функція `accept_retry` перевіряє тег цілісності та виводить наступні
ключі захисту пакетів Initial, використовуючи серверний Retry SCID як вхідний
ключовий матеріал HKDF.
[RFC 9001 §5.2](https://www.rfc-editor.org/rfc/rfc9001#section-5.2)

### Узгодження версій (§17.2.1) {#version-negotiation-17-2-1}

Особлива форма першого байта — поле Version = `0x00000000`
(`VERSION_NEGOTIATION`) обирає гілку VN незалежно від бітів типу. Тіло містить
список 4-байтних підтримуваних версій:

```
[first byte: any]
0x00 0x00 0x00 0x00                        ← version = 0 → маркер VN
[DCID length + DCID]
[SCID length + SCID]
[Supported Versions: по 4 байти кожна, N ≥ 1]
```

`parse_long` переходить до розбору VN, коли виявляє `version == 0`.
`core.net.quic.version` визначає `VERSION_1` (`0x00000001`), `VERSION_2`
(`0x6B3343CF`, RFC 9369) та `VERSION_NEGOTIATION` (`0x00000000`). Предикат
`is_supported(v)` наразі приймає `VERSION_1`; `VERSION_2` визначено для розбору
Version Negotiation. `is_greased(v)` розпізнає версії GREASE за RFC 8701, що
відповідають шаблону `0x?A?A?A?A` (молодший півбайт кожного байта дорівнює
`0xA` — наприклад, `0xAABAAAAA`). Див.
[`version_greased_predicate`](#references) та [`retry_vn_parse_kat`](#references).

## Пакети з коротким заголовком (§17.3) {#short-header-packets-17-3}

Пакети 1-RTT використовують компактний заголовок, у якому довжина DCID *не
передається на дроті* — отримувач знає її з контексту видачі CID.

```
+-+-+-+-+-+-+-+-+
|0|1|S|R R|K|P P|    ← form(0) | fixed(1) | spin | reserved(2) | key_phase | pn_len-1(2)
+-+-+-+-+-+-+-+-+
| Destination CID (dcid_len bytes)      |
| Packet Number (1..4 bytes)            |
| Payload (..)                           |
```

Семантика бітів:

- **Біт 7 (form)** = 0 для короткого заголовка.
- **Біт 6 (fixed)** = 1; якщо отримано 0 без узгодження GREASE, отримувач
  ПОВИНЕН закрити з'єднання з `TransportErrorCode.PROTOCOL_VIOLATION`.
- **Біт 5 (spin)** — біт затримки RFC 9000 §17.4; необов'язковий пасивний сигнал
  RTT.
- **Біти 4–3 (reserved)** — ПОВИННІ бути 0 після зняття HP.
- **Біт 2 (key phase)** — сигнал оновлення ключів RFC 9001 §6 (перемикається при
  кожній ротації).
- **Біти 1–0 (pn_len-1)** — `00`→1Б, `01`→2Б, `10`→3Б, `11`→4Б.

Захист заголовка маскує біти 0–4 (5 молодших бітів) і байти PN; біти 5–7
(spin / fixed / form) залишаються видимими. Див.
[`short_header_fields`](#references) та
[`short_header_parse_roundtrip`](#references).

## Кодування номера пакета (§17.1) {#packet-number-encoding-17-1}

Номери пакетів є повними 62-бітними значеннями, але в дротовій формі усікаються
до 1–4 байтів відповідно до бітів прапорців. Функція
`encode_packet_number_len(pn: UInt64, largest_acked: Maybe<UInt64>) -> (UInt32,
UInt8)` обирає мінімальну ширину, за якої усічена форма залишається однозначною:

```
range_of_interest = 2 × (pn - largest_acked)
pn_nbits = ceil(log2(range_of_interest))
pn_len = (pn_nbits + 7) / 8
```

Декодер виконує зворотну операцію через `decode_packet_number(largest_pn,
truncated_pn, pn_nbits)` за стандартним алгоритмом відновлення вікна (RFC 9000
§A.3). Див. [`pn_encoding_kat`](#references).

## Конвеєр побудови {#build-pipeline}

```
frames: List<QuicFrame>
  → encode_frame для кожного (→ байти корисного навантаження)
  → побудова заголовка (перший байт | version | CIDs | [token] | length | pn)
  → AEAD-seal(aead_key, nonce = iv XOR pn, aad = header, payload)
  → застосування маски HP із вибірки sample = wire[pn_offset+4..pn_offset+20]
  → дротова дейтаграма
```

Конструктори пакетів у `core.net.quic.connection_sm.tx` приймають запозичені
вхідні дані. `LongPacketInput.new` приймає тип довгого пакета, версію,
ідентифікатори з'єднання призначення та джерела, токен, номер пакета, найбільший
підтверджений номер, кадри та напрямні ключі (`QuicSpaceKeys`).
`ShortPacketInput.new` приймає ідентифікатор призначення, біт spin, фазу ключа,
номер пакета, найбільший підтверджений номер, кадри та напрямні ключі. Передайте
вхід до `build_long_packet` або `build_short_packet`. Наприклад, однобайтний
номер пакета та однобайтний `PING` потребують двох байтів `PADDING`, щоб була
доступна 16-байтна вибірка захисту заголовка, яка починається через 4 байти
після зміщення поля PN. Номери пакетів мають бути меншими за 2⁶²
(`TxError.InvalidPacketNumber`), а `LongPacketType.Retry` відхиляється з
`TxError.InvalidLongPacketType`, оскільки пакети Retry використовують власний
формат тега цілісності.

[`build_long_packet_integration_kat`](#references) запускає весь конвеєр із
ключами Initial із RFC 9001 §A.1 і перевіряє структурні інваріанти після HP
(біти form/fixed, версія big-endian, збереження DCID, обмежене розширення AEAD).
[`build_short_packet_integration_kat`](#references) — аналог для 1-RTT.

Щоб об'єднати пакети в одну дейтаграму, скористайтеся
`core.net.quic.connection_sm.coalesce`: передайте список значень
`CoalescedPacket.initial`, `.zero_rtt`, `.handshake` або `.one_rtt` у
`CoalescePlan.new(version, dcid, scid, packets, pad_to)` і викличте
`assemble(&plan)`. Для простору номерів кожного пакета задайте номер пакета,
найбільший підтверджений номер і напрямні ключі. Пакет із коротким заголовком
може з'являтися щонайбільше один раз і лише в кінці дейтаграми
(`CoalesceError.MultipleShortHeaders` / `CoalesceError.ShortHeaderNotLast`).

Параметр `pad_to` задає мінімальний розмір дейтаграми в байтах (обмежений
`MAX_PLPMTU`). Останній пакет несе будь-які додаткові кадри `PADDING` усередині
свого автентифікованого корисного навантаження. Поле Length довгого пакета
включає це доповнення, і перетин межі кодування Length може зробити дейтаграму
трохи більшою за запитаний мінімум. Порожній план дає порожню дейтаграму, коли
`pad_to` дорівнює нулю, і повертає `CoalesceError.InvalidDatagramSize`, коли
`pad_to` ненульовий.

У `core.net.quic.connection_sm.rx` функції `parse_long_packet` і
`parse_short_packet` повертають `Result<InboundPacket, RxError>`.
`InboundPacket.consumed()` повертає кількість дротових байтів у пакеті для всіх
варіантів (включно з `VersionNegotiation`). Зіставлення
`InboundPacket.Long(packet)` або `InboundPacket.Short(packet)` дає
`InboundLongPacket` або `InboundShortPacket`, метод `packet_number()` якого
повертає відновлений номер, а `payload()` запозичує автентифіковані байти
кадрів. Помилка тега AEAD повертає `RxError.AeadFailure`.

## Посилання {#references}

- `vcs/specs/L2-standard/net/quic/initial_handshake_parse_kat.vr`
- `vcs/specs/L2-standard/net/quic/retry_vn_parse_kat.vr`
- `vcs/specs/L2-standard/net/quic/short_header_fields.vr`
- `vcs/specs/L2-standard/net/quic/short_header_parse_roundtrip.vr`
- `vcs/specs/L2-standard/net/quic/long_packet_type_bits.vr`
- `vcs/specs/L2-standard/net/quic/pn_encoding_kat.vr`
- `vcs/specs/L2-standard/net/quic/build_long_packet_integration_kat.vr`
- `vcs/specs/L2-standard/net/quic/build_short_packet_integration_kat.vr`
- `vcs/specs/L2-standard/net/quic/version_greased_predicate.vr`
- `vcs/specs/L2-standard/net/quic/version_negotiation_parse.vr`
- `vcs/specs/L2-standard/net/quic/rfc9001_retry_integrity_kat.vr`
