---
sidebar_position: 3
title: "Пакети QUIC (RFC 9000 §17)"
description: "Формати довгого та короткого заголовків пакетів, узгодження версій, Retry та конвеєр розбору й побудови."
locale: "uk"
canonicalId: "stdlib/net/quic/packets"
canonicalSha256: "e15a4cf96bf42324"
slug: "/uk/docs/stdlib/net/quic/packets"
---

# Пакети QUIC — RFC 9000 §17 {#quic-packets-rfc-9000-17}

Рівень пакетів міститься в `core.net.quic.packet`. Він надає суму типів `Packet` із трьома варіантами — `Long(LongPacket)`, `Short(ShortHeader)`, `VersionNegotiation { dcid, scid, versions }` — а також функції розбору та побудови, що розташовані між транспортом UDP і декодувальником кадрів.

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
| [лише Initial]     |
|   Token Length (i) |
|   Token (..)       |
+-------------------+
| Length (i)         |  ← охоплює байти PN + payload + 16-байтовий тег AEAD
| Packet Number (1..4) |
| Payload (..)         |
+-------------------+
```

Біти типу довгого заголовка `TT` обирають підтип:

| Біти типу | Підтип | Перший байт (після зняття HP) |
|:---------:|---------|----------------------|
| `00` | Initial | `0xC0 \| pn_len−1` |
| `01` | 0-RTT | `0xD0 \| pn_len−1` |
| `10` | Handshake | `0xE0 \| pn_len−1` |
| `11` | Retry | `0xF0` (без PN) |

Зарезервовані біти `RR` ПОВИННІ дорівнювати 0 після зняття захисту заголовка; якщо вони встановлені, отримувач ПОВИНЕН закрити з'єднання з кодом `PROTOCOL_VIOLATION`.

### Пакет Initial (§17.2.2) {#initial-packet-17-2-2}

Пакети Initial несуть перший кадр CRYPTO узгодження (`ClientHello` / `ServerHello`) та кадри ACK. Поле Token повторює серверний токен Retry (після Retry) або токен `NEW_TOKEN` (у відновлених з'єднаннях); інакше воно порожнє.

Дротова розкладка для пакета Initial із порожнім токеном і мінімальним DCID:

```
0xC0                                       ← перший байт, pn_len=1
0x00 0x00 0x00 0x01                        ← VERSION_1
0x04 0xAA 0xBB 0xCC 0xDD                   ← 4-байтовий DCID
0x00                                       ← порожній SCID
0x00                                       ← нульова довжина токена
0x04                                       ← Length = 4 (1 pn + 3 payload)
0x02                                       ← packet_number = 2
0x01 0x02 0x03                             ← корисне навантаження
```

[`initial_handshake_parse_kat`](#references) перевіряє саме цю розкладку, а також варіант із 4-байтовим токеном (`"tokn"`) та відхилення обрізаного токена.

### Пакети Handshake та 0-RTT (§17.2.3 / §17.2.4) {#handshake-and-0-rtt-17-2-3-17-2-4}

Ідентичні Initial за винятком відсутності полів Token. Змінюються лише біти типу. Пакети Handshake шифруються ключами AEAD етапу узгодження, виведеними з `handshake_secret`; 0-RTT використовує ключі ранніх даних, виведені під час відновлення сесії.

### Пакет Retry (§17.2.5) {#retry-17-2-5}

Пакет Retry у QUIC v1 несе обраний сервером вихідний ідентифікатор з'єднання, токен і 16-байтовий тег цілісності. Ідентифікатор призначення повторює вихідний ідентифікатор клієнта з його пакета Initial.

```
0xF0–0xFF                                  ← перший байт, type=11 (Retry)
0x00 0x00 0x00 0x01                        ← VERSION_1
[DCID length + DCID]
[SCID length + SCID]
[Retry Token (змінної довжини)]
[Integrity Tag (фіксовані 16 байтів)]
```

Тег обчислюється через AEAD_AES_128_GCM із фіксованими ключем і nonce з RFC 9001 §5.8:

```
RETRY_INTEGRITY_KEY_V1   = 0xbe0c690b9f66575a1d766b54e368c84e
RETRY_INTEGRITY_NONCE_V1 = 0x461599d35d632bf2239825bb
```

Додатковими автентифікованими даними (AAD) є початковий ідентифікатор призначення з префіксом довжини, за яким ідуть усі отримані байти пакета Retry перед тегом. Щоб побудувати пакет, передайте версію, початковий ідентифікатор призначення, вихідний ідентифікатор клієнта, вихідний ідентифікатор Retry сервера та токен до `build_server_retry` у `core.net.quic.connection_sm.retry`. Вихідний ідентифікатор Retry сервера є вхідним ключовим матеріалом HKDF для наступних ключів Initial. [RFC 9001 §5.2](https://www.rfc-editor.org/rfc/rfc9001#section-5.2)

### Узгодження версій (Version Negotiation, §17.2.1) {#version-negotiation-17-2-1}

Спеціальна форма першого байта — поле Version = `0x00000000` обирає гілку VN незалежно від бітів типу. Тіло містить список 4-байтових підтримуваних версій:

```
[перший байт: будь-який]
0x00 0x00 0x00 0x00                        ← version = 0 → маркер VN
[DCID length + DCID]
[SCID length + SCID]
[Підтримувані версії: по 4 байти кожна, N ≥ 1]
```

`parse_long` перемикається на розбір VN, коли бачить `version == 0`. QUIC v2 за RFC 9369 (`0x6B3343CF`) трапляється поруч із v1 (`0x00000001`) та змащеними (greased) версіями відповідно до RFC 8701 (кожен байт має молодший напівбайт `0xA` — наприклад, `0xAABAAAAA` є змащеною версією за специфікацією). Див. [`version_greased_predicate`](#references) та [`retry_vn_parse_kat`](#references).

## Пакети з коротким заголовком (§17.3) {#short-header-packets-17-3}

Пакети 1-RTT використовують компактний заголовок, де довжина DCID *не передається на дроті* — отримувач знає її з контексту видачі CID.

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
- **Біт 6 (fixed)** = 1; якщо отримано 0 без узгодження GREASE, отримувач ПОВИНЕН закрити з'єднання з кодом `PROTOCOL_VIOLATION`.
- **Біт 5 (spin)** — біт вимірювання затримки RFC 9000 §17.4; опціональний пасивний сигнал RTT.
- **Біти 4-3 (reserved)** — ПОВИННІ дорівнювати 0 після зняття захисту заголовка.
- **Біт 2 (key phase)** — сигнал оновлення ключів RFC 9001 §6 (перемикається під час кожної ротації).
- **Біти 1-0 (pn_len-1)** — `00`→1B, `01`→2B, `10`→3B, `11`→4B.

Захист заголовка маскує біти 0–4 (молодші 5 бітів) і байти PN; біти 5–7 (spin / fixed / form) залишаються відкритими для спостереження. Див. [`short_header_fields`](#references) та [`short_header_parse_roundtrip`](#references).

## Кодування номера пакета (§17.1) {#packet-number-encoding-17-1}

Номери пакетів є повними 62-бітовими значеннями, але на дроті скорочуються до 1–4 байтів згідно з бітами прапорців. `encode_packet_number_len(pn, largest_acked)` обирає мінімальну ширину, яка зберігає однозначність скороченої форми:

```
range_of_interest = 2 × (pn - largest_acked)
pn_nbits = ceil(log2(range_of_interest))
pn_len = (pn_nbits + 7) / 8
```

Декодувальник відновлює повне значення за допомогою `decode_packet_number(largest_pn, truncated_pn, pn_nbits)` за стандартним алгоритмом відновлення вікна (RFC 9000 §A.3). Див. [`pn_encoding_kat`](#references).

## Конвеєр побудови {#build-pipeline}

```
frames: List<QuicFrame>
  → encode_frame для кожного (→ байти корисного навантаження)
  → build header (перший байт | версія | CIDs | [токен] | довжина | pn)
  → AEAD-seal(aead_key, nonce = iv XOR pn, aad = header, payload)
  → apply HP mask із sample = ciphertext[4..20]
  → дротова датаграма
```

Будівники пакетів у `core.net.quic.connection_sm.tx` приймають запозичені вхідні дані. `LongPacketInput.new` приймає тип довгого пакета, версію, ідентифікатори з'єднання призначення й джерела, токен, номер пакета, найбільший підтверджений номер, кадри та спрямовані ключі. `ShortPacketInput.new` приймає ідентифікатор призначення, біт spin, фазу ключа, номер пакета, найбільший підтверджений номер, кадри та спрямовані ключі. Передайте вхідні дані до `build_long_packet` або `build_short_packet`. Наприклад, однобайтовий номер пакета й однобайтовий `PING` потребують двох байтів `PADDING`, щоб забезпечити вибірку для захисту заголовка. Номери пакетів мають бути меншими за 2⁶². Пакети Retry використовують власний формат тегу цілісності.

[`build_long_packet_integration_kat`](#references) запускає весь конвеєр із початковими ключами RFC 9001 §A.1 і перевіряє структурні інваріанти після застосування захисту заголовка (біти form/fixed, версія в порядку big-endian, збереження DCID, обмежене розширення AEAD). [`build_short_packet_integration_kat`](#references) є аналогом для 1-RTT.

Щоб об'єднати пакети в одну датаграму, передайте список значень `CoalescedPacket.initial`, `.zero_rtt`, `.handshake` або `.one_rtt` до `CoalescePlan.new(version, dcid, scid, packets, pad_to)` і викличте `assemble(&plan)`. Надайте номер пакета, найбільший підтверджений номер і спрямовані ключі для простору номерів кожного пакета. Пакет із коротким заголовком може траплятися лише один раз — наприкінці датаграми.

`pad_to` задає мінімальний розмір датаграми в байтах. Останній пакет несе додаткові кадри `PADDING` усередині свого автентифікованого корисного навантаження. Поле Length довгого пакета включає це доповнення, і перетин межі кодування довжини може зробити датаграму дещо більшою за запитаний мінімум. Порожній план може створити порожню датаграму, коли `pad_to` дорівнює нулю.

Функції приймання `parse_long_packet` і `parse_short_packet` повертають `InboundPacket`. Його метод `consumed()` дає кількість дротових байтів у пакеті, включно з пакетом Version Negotiation. Для варіантів `Long` і `Short` метод `packet_number()` повертає відновлений номер, а `payload()` запозичує автентифіковані байти кадрів. Невдала перевірка тегу повертає `RxError.AeadFailure`.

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
