---
sidebar_position: 5
title: "Транспортні параметри QUIC (RFC 9000 §18)"
description: "Дротовий формат, повний каталог параметрів, теорема меж V9 та дисципліна кодування й декодування."
locale: "uk"
canonicalId: "stdlib/net/quic/transport-params"
canonicalSha256: "811f0058c02de8df"
slug: "/uk/docs/stdlib/net/quic/transport-params"
---

# Транспортні параметри QUIC — RFC 9000 §18 {#quic-transport-parameters-rfc-9000-18}

Транспортні параметри передаються всередині розширення TLS 1.3 `quic_transport_parameters` (ID 57). Кожен параметр має такий вигляд:

```
Transport Parameter {
    Parameter ID (i),
    Parameter Length (i),     ← довжина значення в байтах
    Parameter Value (..),
}
```

Скалярні параметри кодують своє значення як ціле змінної довжини QUIC (varint) всередині області значення; параметри-прапорці мають значення нульової довжини; складні параметри (`preferred_address`) містять підструктуру.

Нове з'єднання застосовує свої локальні обмеження приймання негайно. Віддалений кредит надсилання починається з нуля. Після автентифікації транспортних параметрів іншої сторони викличте `install_peer_parameters(params)` на `QuicConnectionSm<Handshaking>`, щоб встановити початкові байтові та потокові обмеження іншої сторони. Метод повертає `Result<(), QuicError>`, відхиляючи повторний виклик або набір параметрів, що не проходить перевірку меж.

## Каталог параметрів {#parameter-catalogue}

| ID | Назва | Тип | Типово | Відправник |
|----:|------|------|---------|---------|
| 0x00 | `original_destination_connection_id` | CID (≤ 20 байтів) | відсутній | лише сервер |
| 0x01 | `max_idle_timeout` | varint мс | 0 (вимкнено) | обидві сторони |
| 0x02 | `stateless_reset_token` | 16 байтів | відсутній | лише сервер |
| 0x03 | `max_udp_payload_size` | varint | 65527 | обидві сторони (≥ 1200) |
| 0x04 | `initial_max_data` | varint | 0 | обидві сторони |
| 0x05 | `initial_max_stream_data_bidi_local` | varint | 0 | обидві сторони |
| 0x06 | `initial_max_stream_data_bidi_remote` | varint | 0 | обидві сторони |
| 0x07 | `initial_max_stream_data_uni` | varint | 0 | обидві сторони |
| 0x08 | `initial_max_streams_bidi` | varint | 0 | обидві сторони (≤ 2⁶⁰) |
| 0x09 | `initial_max_streams_uni` | varint | 0 | обидві сторони (≤ 2⁶⁰) |
| 0x0A | `ack_delay_exponent` | varint u8 | 3 | обидві сторони (≤ 20) |
| 0x0B | `max_ack_delay` | varint мс | 25 | обидві сторони (< 16384) |
| 0x0C | `disable_active_migration` | прапорець | відсутній | обидві сторони |
| 0x0D | `preferred_address` | структура | відсутній | лише сервер |
| 0x0E | `active_connection_id_limit` | varint | 2 | обидві сторони (≥ 2) |
| 0x0F | `initial_source_connection_id` | CID | обов'язковий | обидві сторони |
| 0x10 | `retry_source_connection_id` | CID | відсутній | лише сервер після Retry |
| 0x20 | `max_datagram_frame_size` | varint | відсутній | обидві сторони (RFC 9221) |
| 0x2AB2 | `grease_quic_bit` | прапорець | відсутній | обидві сторони (RFC 9287) |

Тип визначено як `core.net.quic.transport_params.TransportParams`:

```verum
public type TransportParams is {
    original_destination_connection_id: Maybe<ConnectionId>,
    max_idle_timeout_ms:                 UInt64,
    stateless_reset_token:               Maybe<[Byte; 16]>,
    max_udp_payload_size:                UInt64,
    initial_max_data:                    UInt64,
    initial_max_stream_data_bidi_local:  UInt64,
    initial_max_stream_data_bidi_remote: UInt64,
    initial_max_stream_data_uni:         UInt64,
    initial_max_streams_bidi:            UInt64,
    initial_max_streams_uni:             UInt64,
    ack_delay_exponent:                  UInt8,
    max_ack_delay_ms:                    UInt64,
    disable_active_migration:            Bool,
    preferred_address:                   Maybe<PreferredAddress>,
    active_connection_id_limit:          UInt64,
    initial_source_connection_id:        Maybe<ConnectionId>,
    retry_source_connection_id:          Maybe<ConnectionId>,
    max_datagram_frame_size:             Maybe<UInt64>,
    grease_quic_bit:                     Bool,
};
```

`TransportParams.defaults()` повертає типові значення за RFC 9000 §18.2. Поля запису обмежені областю видимості `core.net.quic`; зовнішні виклики створюють значення через `defaults()`, `client_defaults()`, `server_defaults()` або `decode(...)`.

## Теорема меж (V9) {#bounds-theorem-v9}

`core.net.quic.transport_params.TransportParams.bounds_ok()` забезпечує виконання обмежень §18.2, які ПОВИННІ діяти для кожного валідного набору параметрів:

```
initial_max_streams_bidi     ≤ 2^60    (MAX_STREAMS_LIMIT)
initial_max_streams_uni      ≤ 2^60
ack_delay_exponent           ≤ 20      (MAX_ACK_DELAY_EXPONENT)
max_ack_delay                < 16384 ms
active_connection_id_limit   ≥ 2       (MIN_ACTIVE_CID_LIMIT)
max_udp_payload_size         ≥ 1200    (MIN_MAX_UDP_PAYLOAD_SIZE)
```

Публічний декодувальник перевіряє ці межі перед поверненням `TransportParams`. Найбільша припустима затримка підтвердження становить 16383 мілісекунди.

Декодування відхиляє повторюваний ідентифікатор параметра, включно з невідомим ідентифікатором. Поодинокий невідомий параметр пропускається. Якщо оголошена довжина перевищує доступні байти, декодування повертає `TpError.Truncated`. Пошкоджені varint повертають `TpError.VarintFailure`; неправильні фіксовані або прапорцеві довжини (або зайві байти всередині значення varint) повертають `TpError.InvalidLength`; некоректні числові значення або дубльовані ідентифікатори повертають `TpError.InvalidValue`.

## Дротове кодування {#wire-encoding}

Кожен скалярний параметр складається з трьох вкладених varint: ідентифікатора, довжини та значення. Побайтово точний приклад для мінімального блока параметрів сервера з `max_idle_timeout=0 мс`, `max_udp_payload_size=1200 Б` та `initial_max_data=5`:

```
0x01 0x01 0x00                ← max_idle_timeout = 0
0x03 0x02 0x44 0xB0           ← max_udp_payload_size = 1200
0x04 0x01 0x05                ← initial_max_data = 5
```

Значення `max_udp_payload_size` 1200 байтів переходить у 2-байтовий varint: старші 2 біти `01` (14-бітовий префікс) + 14-бітове значення `0x4B0` → дротові байти `0x44 0xB0` (`0x4000 | 0x04B0`).

Параметри з порожнім тілом (`disable_active_migration`, `grease_quic_bit`) видають `[id_varint, 0x00]`:

```
0x0C 0x00                     ← присутній disable_active_migration
0x6A 0xB2 0x00                ← grease_quic_bit (id 0x2AB2 → 2-байтовий varint)
```

Змащений ідентифікатор `grease_quic_bit` (`0x2AB2`) кодується як 2-байтовий QUIC varint: старші 2 біти `01` (14-бітовий префікс) плюс значення `0x2AB2` → дротові байти `0x6A 0xB2`. Див. [`transport_params_encode_kat`](#references) та [`rfc9000_transport_params_roundtrip`](#references).

## Бажана адреса (Preferred address) {#preferred-address}

Лише серверний параметр `0x0D`, що містить підказку для міграції:

```
PreferredAddress {
    ipv4_addr: [Byte; 4],
    ipv4_port: UInt16,
    ipv6_addr: [Byte; 16],
    ipv6_port: UInt16,
    connection_id: ConnectionId,            ← байт довжини + байти CID
    stateless_reset_token: [Byte; 16],
}
```

Адреса IPv4 або IPv6 може складатися з самих нулів, що означає «не пропонується». Довжина CID є одним байтом, за яким ідуть байти CID. Див. [`preferred_address_roundtrip`](#references).

## Програмний інтерфейс {#api}

`TransportParams.defaults()` конструює типові значення за RFC для відсутніх параметрів. `TransportParams.client_defaults()` і `TransportParams.server_defaults()` конструюють локальні оголошення, що використовуються будівниками кінцевих точок, включно з їхніми вікнами з'єднання та окремих потоків. `encode(params: &TransportParams, out: &mut List<Byte>)` приймає будь-який із профілів або запозичення, повернене методом `transport_params()` об'єкта параметрів. `decode(buf: &[Byte])` повертає `Result<TransportParams, TpError>`.

```verum
mount core.collections.list.{List};
mount core.net.quic.api.{QuicClientOptions};
mount core.net.quic.transport_params.{encode, decode};

fn main() {
    let opts = QuicClientOptions.default();
    let mut wire: List<Byte> = [];
    encode(opts.transport_params(), &mut wire);
    let parsed = decode(wire.as_slice()).unwrap();
    assert(parsed.bounds_ok());
}
```

## Посилання {#references}

- `vcs/specs/L2-standard/net/quic/transport_params_defaults.vr`
- `vcs/specs/L2-standard/net/quic/transport_params_bounds.vr`
- `vcs/specs/L2-standard/net/quic/transport_params_encode_kat.vr`
- `vcs/specs/L2-standard/net/quic/transport_params_optionals_roundtrip.vr`
- `vcs/specs/L2-standard/net/quic/rfc9000_transport_params_roundtrip.vr`
- `vcs/specs/L2-standard/net/quic/preferred_address_roundtrip.vr`
- `vcs/specs/L2-standard/net/quic/v9_transport_params_theorem.vr`
