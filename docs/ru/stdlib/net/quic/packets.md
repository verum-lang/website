---
sidebar_position: 3
title: "Пакеты QUIC (RFC 9000 §17)"
description: "Форматы пакетов с длинным и коротким заголовком, Version Negotiation, Retry и конвейер разбора и сборки."
locale: "ru"
canonicalId: "stdlib/net/quic/packets"
canonicalSha256: "e15a4cf96bf42324"
slug: "/ru/docs/stdlib/net/quic/packets"
---

# Пакеты QUIC — RFC 9000 §17 {#quic-packets-rfc-9000-17}

Уровень пакетов находится в `core.net.quic.packet`. Он предоставляет суммарный тип `Packet` с тремя вариантами — `Long(LongPacket)`, `Short(ShortHeader)`, `VersionNegotiation { dcid, scid, versions }` — а также функции разбора и сборки, расположенные между UDP-транспортом и декодером фреймов.

## Пакеты с длинным заголовком (§17.2) {#long-header-packets-17-2}

```
+-+-+-+-+-+-+-+-+
|1|1|T T|R R|P P|    ← первый байт: long(1) | fixed(1) | type(2) | reserved(2) | pn_len-1(2)
+-+-+-+-+-+-+-+-+
|     Version (32)   |
+-------------------+
| DCID Length (8)    |
| DCID (0..160)      |
| SCID Length (8)    |
| SCID (0..160)      |
+-------------------+
| [Только Initial]   |
|   Token Length (i) |
|   Token (..)       |
+-------------------+
| Length (i)         |  ← охватывает байты PN + полезную нагрузку + 16-байтовый тег AEAD
| Packet Number (1..4) |
| Payload (..)         |
+-------------------+
```

Биты длинного типа `TT` определяют подтип:

| Биты типа | Подтип | Первый байт (после снятия защиты заголовка) |
|:---------:|---------|----------------------|
| `00` | Initial | `0xC0 \| pn_len−1` |
| `01` | 0-RTT | `0xD0 \| pn_len−1` |
| `10` | Handshake | `0xE0 \| pn_len−1` |
| `11` | Retry | `0xF0` (без PN) |

Зарезервированные биты `RR` ДОЛЖНЫ быть равны 0 после снятия защиты заголовка; если хотя бы один из них установлен, получатель ДОЛЖЕН закрыть соединение с кодом `PROTOCOL_VIOLATION`.

### Пакет Initial (§17.2.2) {#initial-packet-17-2-2}

Пакеты Initial несут первый фрейм CRYPTO рукопожатия (ClientHello / ServerHello), а также подтверждения ACK. Поле Token повторяет токен сервера Retry (после пакета Retry) либо токен `NEW_TOKEN` (при возобновлении соединения); в остальных случаях оно пустое.

Сетевой формат для Initial с пустым токеном и минимальным DCID:

```
0xC0                                       ← первый байт, pn_len=1
0x00 0x00 0x00 0x01                        ← VERSION_1
0x04 0xAA 0xBB 0xCC 0xDD                   ← 4-байтовый DCID
0x00                                       ← пустой SCID
0x00                                       ← нулевая длина токена
0x04                                       ← Length = 4 (1 байт PN + 3 байта полезной нагрузки)
0x02                                       ← packet_number = 2
0x01 0x02 0x03                             ← полезная нагрузка
```

[`initial_handshake_parse_kat`](#references) проверяет именно этот формат, а также вариант с 4-байтовым токеном (`"tokn"`) и отклонение усечённого токена.

### Handshake и 0-RTT (§17.2.3 / §17.2.4) {#handshake-and-0-rtt-17-2-3-17-2-4}

Идентичны Initial за вычетом полей Token. Меняются только биты типа. Пакеты Handshake шифруются ключами AEAD этапа рукопожатия, выработанными из `handshake_secret`; пакеты 0-RTT используют ключи ранних данных (early-data), полученные при возобновлении сессии.

### Retry (§17.2.5) {#retry-17-2-5}

Пакет Retry в QUIC v1 несёт выбранный сервером исходный идентификатор соединения (SCID), токен и 16-байтовый тег целостности. Идентификатор назначения повторяет исходный идентификатор клиента из его пакета Initial.

```
0xF0–0xFF                                  ← первый байт, type=11 (Retry)
0x00 0x00 0x00 0x01                        ← VERSION_1
[длина DCID + DCID]
[длина SCID + SCID]
[Retry Token (переменной длины)]
[Integrity Tag (фиксированные 16 байт)]
```

Тег вычисляется с помощью AEAD_AES_128_GCM с фиксированными ключом и вектором инициализации из RFC 9001 §5.8:

```
RETRY_INTEGRITY_KEY_V1   = 0xbe0c690b9f66575a1d766b54e368c84e
RETRY_INTEGRITY_NONCE_V1 = 0x461599d35d632bf2239825bb
```

Дополнительными аутентифицируемыми данными (AAD) служит исходный идентификатор назначения с префиксом длины, за которым следуют все принятые байты пакета Retry до тега. Чтобы построить пакет, передайте версию, исходный идентификатор назначения, исходный идентификатор клиента, исходный идентификатор сервера Retry и токен в функцию `build_server_retry` в `core.net.quic.connection_sm.retry`. Исходный идентификатор сервера Retry служит входным ключевым материалом HKDF для следующих ключей Initial. [RFC 9001 §5.2](https://www.rfc-editor.org/rfc/rfc9001#section-5.2)

### Согласование версии — Version Negotiation (§17.2.1) {#version-negotiation-17-2-1}

Особая форма первого байта — поле Version, равное `0x00000000`, выбирает ветку VN независимо от битов типа. Тело представляет собой список 4-байтовых поддерживаемых версий:

```
[первый байт: любой]
0x00 0x00 0x00 0x00                        ← version = 0 → маркер VN
[длина DCID + DCID]
[длина SCID + SCID]
[Поддерживаемые версии: по 4 байта каждая, N ≥ 1]
```

`parse_long` переходит к разбору VN при обнаружении `version == 0`. QUIC v2 из RFC 9369 (`0x6B3343CF`) встречается наряду с v1 (`0x00000001`), а также замаскированными версиями (greased), соответствующими RFC 8701 (у каждого байта младший полубайт равен `0xA` — например, `0xAABAAAAA` является допустимым значением grease по спецификации). См. [`version_greased_predicate`](#references) и [`retry_vn_parse_kat`](#references).

## Пакеты с коротким заголовком (§17.3) {#short-header-packets-17-3}

Пакеты 1-RTT используют компактный заголовок, в котором длина DCID *не передаётся в сети* — получатель знает её из контекста выпуска CID.

```
+-+-+-+-+-+-+-+-+
|0|1|S|R R|K|P P|    ← form(0) | fixed(1) | spin | reserved(2) | key_phase | pn_len-1(2)
+-+-+-+-+-+-+-+-+
| Destination CID (dcid_len байт)       |
| Packet Number (1..4 байта)            |
| Payload (..)                          |
+-+-+-+-+-+-+-+-+
```

Семантика битов:

- **Бит 7 (form)** = 0 для короткого заголовка.
- **Бит 6 (fixed)** = 1; если принят 0 без согласования GREASE, получатель ДОЛЖЕН закрыть соединение с `PROTOCOL_VIOLATION`.
- **Бит 5 (spin)** — бит задержки из RFC 9000 §17.4; необязательный пассивный сигнал RTT.
- **Биты 4–3 (reserved)** — ДОЛЖНЫ быть равны 0 после снятия защиты заголовка.
- **Бит 2 (key phase)** — сигнал обновления ключей из RFC 9001 §6 (переключается при каждой ротации).
- **Биты 1–0 (pn_len-1)** — `00`→1 байт, `01`→2 байта, `10`→3 байта, `11`→4 байта.

Защита заголовка маскирует биты 0–4 (младшие 5 бит) и байты номера пакета; биты 5–7 (spin / fixed / form) остаются открытыми. См. [`short_header_fields`](#references) и [`short_header_parse_roundtrip`](#references).

## Кодирование номера пакета (§17.1) {#packet-number-encoding-17-1}

Номера пакетов являются полноценными 62-битными значениями, однако в сетевой форме усекаются до 1–4 байт в соответствии с битами флагов. `encode_packet_number_len(pn, largest_acked)` выбирает минимальную ширину, при которой усечённая форма остаётся однозначной:

```
range_of_interest = 2 × (pn - largest_acked)
pn_nbits = ceil(log2(range_of_interest))
pn_len = (pn_nbits + 7) / 8
```

Декодер обращает эту операцию через `decode_packet_number(largest_pn, truncated_pn, pn_nbits)` по стандартному алгоритму восстановления окна (RFC 9000 §A.3). См. [`pn_encoding_kat`](#references).

## Конвейер сборки {#build-pipeline}

```
frames: List<QuicFrame>
  → encode_frame для каждого (→ байты полезной нагрузки)
  → сборка заголовка (первый байт | version | CIDs | [token] | length | pn)
  → AEAD-seal(aead_key, nonce = iv XOR pn, aad = header, payload)
  → применение маски HP из выборки sample = ciphertext[4..20]
  → сетевая дейтаграмма
```

Построители пакетов в `core.net.quic.connection_sm.tx` принимают заимствованные входные данные. `LongPacketInput.new` принимает тип длинного пакета, версию, идентификаторы соединения назначения и источника, токен, номер пакета, наибольший подтверждённый номер, фреймы и направленные ключи. `ShortPacketInput.new` принимает идентификатор назначения, бит spin, фазу ключа, номер пакета, наибольший подтверждённый номер, фреймы и направленные ключи. Передайте входную структуру в `build_long_packet` или `build_short_packet`. Например, однобайтовый номер пакета и однобайтовый фрейм `PING` требуют двух байтов `PADDING` для формирования выборки защиты заголовка. Номера пакетов должны быть меньше 2⁶². Пакеты Retry используют собственный формат тега целостности.

[`build_long_packet_integration_kat`](#references) прогоняет весь конвейер с начальными ключами из RFC 9001 §A.1 и проверяет структурные инварианты после защиты заголовка (биты form/fixed, big-endian версия, сохранность DCID, ограниченное расширение AEAD). [`build_short_packet_integration_kat`](#references) — аналогичный тест для 1-RTT.

Для объединения (coalescing) пакетов передайте список значений `CoalescedPacket.initial`, `.zero_rtt`, `.handshake` или `.one_rtt` в `CoalescePlan.new(version, dcid, scid, packets, pad_to)` и вызовите `assemble(&plan)`. Укажите номер пакета, наибольший подтверждённый номер и направленные ключи для каждого пространства номеров пакетов. Пакет с коротким заголовком может присутствовать не более одного раза, в конце дейтаграммы.

`pad_to` задаёт минимальный размер дейтаграммы в байтах. Последний пакет несёт дополнительные фреймы `PADDING` внутри своей аутентифицированной полезной нагрузки. Поле Length длинного пакета включает это дополнение, а пересечение границы кодирования длины может сделать дейтаграмму немного больше запрошенного минимума. Пустой план может породить пустую дейтаграмму, когда `pad_to` равен нулю.

Функции приёма `parse_long_packet` и `parse_short_packet` возвращают `InboundPacket`. Его метод `consumed()` сообщает число байтов пакета в сети, включая пакет Version Negotiation. Для вариантов `Long` и `Short` метод `packet_number()` возвращает восстановленный номер, а `payload()` заимствует аутентифицированные байты фреймов. Сбой проверки тега возвращает `RxError.AeadFailure`.

## Ссылки {#references}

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
