---
sidebar_position: 3
title: "Пакеты QUIC (RFC 9000 §17)"
description: "Форматы пакетов с длинным и коротким заголовком, Version Negotiation, Retry и конвейер разбора и сборки."
locale: "ru"
canonicalId: "stdlib/net/quic/packets"
canonicalSha256: "edebf42889a2bdb9"
slug: "/ru/docs/stdlib/net/quic/packets"
---

# Пакеты QUIC — RFC 9000 §17 {#quic-packets-rfc-9000-17}

Уровень открытых пакетов находится в `core.net.quic.packet`. Он предоставляет
тип-сумму `Packet` с тремя вариантами — `Long(LongPacket)`,
`Short(ShortHeader)`, `VersionNegotiation { dcid, scid, versions }` — а также
кодеки открытых заголовков и номеров пакетов (`parse_long`, `parse_short`,
`encode_packet_number_len`, `decode_packet_number`). Защищённые конвейеры
сборки, приёма, объединения пакетов и обработки Retry, сочетающие шифрование
AEAD и защиту заголовков, находятся в
`core.net.quic.connection_sm.{tx, rx, coalesce, retry}`.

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
| Length (i)         |  ← охватывает байты PN + полезную нагрузку + 16-байтный тег AEAD
| Packet Number (1..4) |
| Payload (..)         |
+-------------------+
```

Биты типа длинного заголовка `TT` выбирают подтип (`LongPacketType`):

| Биты типа | Подтип | Первый байт (после снятия HP) |
|:---------:|--------|-------------------------------|
| `00` | Initial | `0xC0 \| pn_len−1` |
| `01` | 0-RTT | `0xD0 \| pn_len−1` |
| `10` | Handshake | `0xE0 \| pn_len−1` |
| `11` | Retry | `0xF0` (без PN) |

Зарезервированные биты `RR` ДОЛЖНЫ быть равны 0 после снятия защиты заголовка;
если они установлены, получатель ДОЛЖЕН закрыть соединение с кодом
`TransportErrorCode.PROTOCOL_VIOLATION`.

### Пакет Initial (§17.2.2) {#initial-packet-17-2-2}

Пакеты Initial переносят первый фрейм `CRYPTO` рукопожатия (`ClientHello` /
`ServerHello`) и подтверждения ACK. Поле Token повторяет серверный токен Retry
(после Retry) или токен `NEW_TOKEN` (при возобновлении соединения); в остальных
случаях оно пустое.

Сетевая разметка пакета Initial с пустым токеном и минимальным DCID:

```
0xC0                                       ← первый байт, pn_len=1
0x00 0x00 0x00 0x01                        ← VERSION_1
0x04 0xAA 0xBB 0xCC 0xDD                   ← 4-байтный DCID
0x00                                       ← пустой SCID
0x00                                       ← пустая длина токена
0x04                                       ← Length = 4 (1 байт PN + 3 байта нагрузки)
0x02                                       ← packet_number = 2
0x01 0x02 0x03                             ← полезная нагрузка
```

[`initial_handshake_parse_kat`](#references) проверяет именно эту разметку, а
также вариант с 4-байтным токеном (`"tokn"`) и отклонение усечённого токена.

### Handshake и 0-RTT (§17.2.3 / §17.2.4) {#handshake-and-0-rtt-17-2-3-17-2-4}

Идентичны Initial за вычетом полей Token; меняются только биты типа. Пакеты
Handshake шифруются ключами AEAD этапа рукопожатия, выведенными из
`handshake_secret`; 0-RTT использует ключи ранних данных, выведенные при
возобновлении.

### Retry (§17.2.5) {#retry-17-2-5}

Пакет Retry в QUIC v1 содержит выбранный сервером исходный идентификатор
соединения (SCID), токен и 16-байтный тег целостности. Идентификатор получателя
(DCID) повторяет исходный идентификатор клиента из его пакета Initial.

```
0xF0–0xFF                                  ← первый байт, type=11 (Retry)
0x00 0x00 0x00 0x01                        ← VERSION_1
[DCID length + DCID]
[SCID length + SCID]
[Retry Token (variable)]
[Integrity Tag (16 bytes fixed)]
```

Тег вычисляется с помощью `AEAD_AES_128_GCM` с фиксированными ключом и nonce из
RFC 9001 §5.8 (`core.net.quic.crypto.retry`):

```
RETRY_INTEGRITY_KEY_V1   = 0xbe0c690b9f66575a1d766b54e368c84e
RETRY_INTEGRITY_NONCE_V1 = 0x461599d35d632bf2239825bb
```

В качестве AAD используется исходный DCID с префиксом длины, за которым следуют
все принятые байты пакета Retry до тега. Чтобы построить серверный Retry,
передайте версию, исходный DCID, клиентский SCID, выбранный сервером Retry SCID
и токен в `build_server_retry` из `core.net.quic.connection_sm.retry`. На
стороне клиента функция `accept_retry` проверяет тег целостности и выводит
следующие ключи защиты пакетов Initial, используя серверный Retry SCID как
входной ключевой материал HKDF.
[RFC 9001 §5.2](https://www.rfc-editor.org/rfc/rfc9001#section-5.2)

### Version Negotiation (§17.2.1) {#version-negotiation-17-2-1}

Особая форма первого байта: поле Version = `0x00000000` (`VERSION_NEGOTIATION`)
выбирает ветку согласования версий независимо от битов типа. Тело содержит
список 4-байтных поддерживаемых версий:

```
[first byte: any]
0x00 0x00 0x00 0x00                        ← version = 0 → маркер VN
[DCID length + DCID]
[SCID length + SCID]
[Supported Versions: по 4 байта каждая, N ≥ 1]
```

`parse_long` переходит к разбору VN, обнаружив `version == 0`. Модуль
`core.net.quic.version` определяет `VERSION_1` (`0x00000001`), `VERSION_2`
(`0x6B3343CF`, RFC 9369) и `VERSION_NEGOTIATION` (`0x00000000`). Предикат
`is_supported(v)` в настоящее время принимает `VERSION_1`; `VERSION_2` определена
для разбора Version Negotiation. `is_greased(v)` распознаёт версии GREASE по
RFC 8701, соответствующие шаблону `0x?A?A?A?A` (младший полубайт каждого байта
равен `0xA` — например, `0xAABAAAAA`). См.
[`version_greased_predicate`](#references) и [`retry_vn_parse_kat`](#references).

## Пакеты с коротким заголовком (§17.3) {#short-header-packets-17-3}

Пакеты 1-RTT используют компактный заголовок, в котором длина DCID *не
передаётся в сети* — получатель знает её из контекста выдачи CID.

```
+-+-+-+-+-+-+-+-+
|0|1|S|R R|K|P P|    ← form(0) | fixed(1) | spin | reserved(2) | key_phase | pn_len-1(2)
+-+-+-+-+-+-+-+-+
| Destination CID (dcid_len bytes)      |
| Packet Number (1..4 bytes)            |
| Payload (..)                           |
```

Семантика битов:

- **Бит 7 (form)** = 0 для короткого заголовка.
- **Бит 6 (fixed)** = 1; при получении 0 без согласования GREASE получатель
  ДОЛЖЕН закрыть соединение с `TransportErrorCode.PROTOCOL_VIOLATION`.
- **Бит 5 (spin)** — бит задержки RFC 9000 §17.4; необязательный пассивный
  сигнал RTT.
- **Биты 4–3 (reserved)** — ДОЛЖНЫ быть равны 0 после снятия HP.
- **Бит 2 (key phase)** — сигнал смены ключей RFC 9001 §6 (переключается при
  каждой ротации).
- **Биты 1–0 (pn_len-1)** — `00`→1Б, `01`→2Б, `10`→3Б, `11`→4Б.

Защита заголовка маскирует биты 0–4 (5 младших битов) и байты PN; биты 5–7
(spin / fixed / form) остаются наблюдаемыми. См.
[`short_header_fields`](#references) и
[`short_header_parse_roundtrip`](#references).

## Кодирование номера пакета (§17.1) {#packet-number-encoding-17-1}

Номера пакетов являются полными 62-битными значениями, однако в сети они
усекаются до 1–4 байт в соответствии с битами флагов. Функция
`encode_packet_number_len(pn: UInt64, largest_acked: Maybe<UInt64>) -> (UInt32,
UInt8)` выбирает минимальную ширину, при которой усечённая форма остаётся
однозначной:

```
range_of_interest = 2 × (pn - largest_acked)
pn_nbits = ceil(log2(range_of_interest))
pn_len = (pn_nbits + 7) / 8
```

Декодер выполняет обратное преобразование через
`decode_packet_number(largest_pn, truncated_pn, pn_nbits)` по стандартному
алгоритму восстановления окна (RFC 9000 §A.3). См.
[`pn_encoding_kat`](#references).

## Конвейер сборки {#build-pipeline}

```
frames: List<QuicFrame>
  → encode_frame для каждого (→ байты полезной нагрузки)
  → сборка заголовка (первый байт | version | CIDs | [token] | length | pn)
  → AEAD-seal(aead_key, nonce = iv XOR pn, aad = header, payload)
  → применение маски HP по выборке sample = wire[pn_offset+4..pn_offset+20]
  → сетевая дейтаграмма
```

Сборщики пакетов в `core.net.quic.connection_sm.tx` принимают заимствованные
входные данные. `LongPacketInput.new` принимает тип длинного пакета, версию,
идентификаторы соединения получателя и отправителя, токен, номер пакета,
наибольший подтверждённый номер, фреймы и направленные ключи (`QuicSpaceKeys`).
`ShortPacketInput.new` принимает идентификатор получателя, бит spin, фазу ключа,
номер пакета, наибольший подтверждённый номер, фреймы и направленные ключи.
Передайте подготовленный вход в `build_long_packet` или `build_short_packet`.
Например, однобайтовый номер пакета и однобайтовый фрейм `PING` требуют двух
байтов `PADDING`, чтобы была доступна 16-байтная выборка защиты заголовка,
начинающаяся через 4 байта после смещения поля PN. Номера пакетов должны быть
меньше 2⁶² (`TxError.InvalidPacketNumber`), а `LongPacketType.Retry` отклоняется
с `TxError.InvalidLongPacketType`, поскольку пакеты Retry используют собственный
формат тега целостности.

[`build_long_packet_integration_kat`](#references) запускает весь конвейер с
ключами Initial из RFC 9001 §A.1 и проверяет структурные инварианты после HP
(биты form/fixed, версия в big-endian, сохранность DCID, ограниченное расширение
AEAD). [`build_short_packet_integration_kat`](#references) — аналог для 1-RTT.

Для объединения пакетов в одну дейтаграмму используйте
`core.net.quic.connection_sm.coalesce`: передайте список значений
`CoalescedPacket.initial`, `.zero_rtt`, `.handshake` или `.one_rtt` в
`CoalescePlan.new(version, dcid, scid, packets, pad_to)` и вызовите
`assemble(&plan)`. Для пространства номеров каждого пакета укажите номер пакета,
наибольший подтверждённый номер и направленные ключи. Пакет с коротким
заголовком может встречаться не более одного раза и только в самом конце
дейтаграммы (`CoalesceError.MultipleShortHeaders` /
`CoalesceError.ShortHeaderNotLast`).

Параметр `pad_to` задаёт минимальный размер дейтаграммы в байтах (ограничен
`MAX_PLPMTU`). Последний пакет несёт любые дополнительные фреймы `PADDING`
внутри своей аутентифицированной полезной нагрузки. Поле Length длинного пакета
включает это дополнение, и пересечение границы кодирования Length может сделать
дейтаграмму немного больше запрошенного минимума. Пустой план создаёт пустую
дейтаграмму при нулевом `pad_to` и возвращает
`CoalesceError.InvalidDatagramSize`, если `pad_to` не равен нулю.

В `core.net.quic.connection_sm.rx` функции `parse_long_packet` и
`parse_short_packet` возвращают `Result<InboundPacket, RxError>`.
`InboundPacket.consumed()` возвращает число сетевых байтов пакета для всех
вариантов (включая `VersionNegotiation`). Сопоставление
`InboundPacket.Long(packet)` или `InboundPacket.Short(packet)` даёт
`InboundLongPacket` или `InboundShortPacket`, метод `packet_number()` которого
возвращает восстановленный номер, а `payload()` заимствует аутентифицированные
байты фреймов. Ошибка тега AEAD возвращает `RxError.AeadFailure`.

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
