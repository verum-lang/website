---
sidebar_position: 5
title: "Транспортні параметри QUIC (RFC 9000 §18)"
description: "Дротовий формат, повний каталог транспортних параметрів RFC 9000, перевірка меж і API кодування та декодування."
status: partial
status_detail: "Кодування, декодування транспортних параметрів і перевірки меж RFC 9000 §18.2 у core.net.quic.transport_params мають часткове покриття тестами відповідності в інтерпретаторі у core-tests/net/quic/transport_params; паритет нативного AOT відстежується окремо."
locale: "uk"
canonicalId: "stdlib/net/quic/transport-params"
canonicalSha256: "49cce540e516fc05"
slug: "/uk/docs/stdlib/net/quic/transport-params"
---

# Транспортні параметри QUIC — RFC 9000 §18 {#quic-transport-parameters-rfc-9000-18}

Транспортні параметри передаються всередині розширення TLS 1.3 `quic_transport_parameters` (ID `57`). Кожен параметр кодується як трійка `(id, length, value)`:

```text
Transport Parameter {
    Parameter ID (i),
    Parameter Length (i),     // довжина значення в байтах
    Parameter Value (..),
}
```

Скалярні параметри переносять ціле змінної довжини QUIC (varint) усередині області значення; параметри-прапорці мають значення нульової довжини; `preferred_address` містить складений двійковий запис.

З’єднання застосовує свої локальні обмеження приймання негайно, тоді як віддалений кредит надсилання починається з нуля. Після автентифікації транспортних параметрів співрозмовника викличте `install_peer_parameters(params)` на `QuicConnectionSm<Handshake>`, щоб встановити початкові байтові та потокові обмеження; повторні виклики або некоректні межі повертають `Result.Err(QuicError)`.

## Швидкий старт {#quick-start}

Перевірте типові клієнтські транспортні параметри RFC 9000 та виконайте їхнє двостороннє дротове кодування й декодування:

```verum
mount core.net.quic.transport_params.{TransportParams, encode, decode};

fn main() {
    let params = TransportParams.client_defaults();
    assert(params.bounds_ok());
    let mut wire: List<Byte> = [];
    encode(&params, &mut wire);
    let decoded = decode(wire.as_slice()).unwrap();
    assert(decoded.bounds_ok());
    print(f"quic transport_params ok: {wire.len()} bytes\n");
}
```

## Каталог параметрів {#parameter-catalogue}

| ID | Назва | Дротовий тип | Типово | Носій |
| ---: | --- | --- | --- | --- |
| `0x00` | `original_destination_connection_id` | CID (≤ 20 B) | відсутній | Лише сервер |
| `0x01` | `max_idle_timeout` | varint мс | `0` (вимкнено) | Обидва |
| `0x02` | `stateless_reset_token` | 16 байтів | відсутній | Лише сервер |
| `0x03` | `max_udp_payload_size` | varint | `65527` | Обидва (≥ `1200`) |
| `0x04` | `initial_max_data` | varint | `0` | Обидва |
| `0x05` | `initial_max_stream_data_bidi_local` | varint | `0` | Обидва |
| `0x06` | `initial_max_stream_data_bidi_remote` | varint | `0` | Обидва |
| `0x07` | `initial_max_stream_data_uni` | varint | `0` | Обидва |
| `0x08` | `initial_max_streams_bidi` | varint | `0` | Обидва (≤ `2⁶⁰`) |
| `0x09` | `initial_max_streams_uni` | varint | `0` | Обидва (≤ `2⁶⁰`) |
| `0x0A` | `ack_delay_exponent` | varint `UInt8` | `3` | Обидва (≤ `20`) |
| `0x0B` | `max_ack_delay` | varint мс | `25` | Обидва (`< 16384`) |
| `0x0C` | `disable_active_migration` | прапорець | відсутній | Обидва |
| `0x0D` | `preferred_address` | складений запис | відсутній | Лише сервер |
| `0x0E` | `active_connection_id_limit` | varint | `2` | Обидва (≥ `2`) |
| `0x0F` | `initial_source_connection_id` | CID | обов’язковий | Обидва |
| `0x10` | `retry_source_connection_id` | CID | відсутній | Лише сервер після Retry |
| `0x20` | `max_datagram_frame_size` | varint | відсутній | Обидва (RFC 9221) |
| `0x2AB2` | `grease_quic_bit` | прапорець | відсутній | Обидва (RFC 9287) |

```verum
public type TransportParams is {
    pub(in core.net.quic) original_destination_connection_id: Maybe<ConnectionId>,
    pub(in core.net.quic) max_idle_timeout_ms:                 UInt64,
    pub(in core.net.quic) stateless_reset_token:               Maybe<[Byte; 16]>,
    pub(in core.net.quic) max_udp_payload_size:                UInt64,
    pub(in core.net.quic) initial_max_data:                    UInt64,
    pub(in core.net.quic) initial_max_stream_data_bidi_local:  UInt64,
    pub(in core.net.quic) initial_max_stream_data_bidi_remote: UInt64,
    pub(in core.net.quic) initial_max_stream_data_uni:         UInt64,
    pub(in core.net.quic) initial_max_streams_bidi:            UInt64,
    pub(in core.net.quic) initial_max_streams_uni:             UInt64,
    pub(in core.net.quic) ack_delay_exponent:                  UInt8,
    pub(in core.net.quic) max_ack_delay_ms:                    UInt64,
    pub(in core.net.quic) disable_active_migration:            Bool,
    pub(in core.net.quic) preferred_address:                   Maybe<PreferredAddress>,
    pub(in core.net.quic) active_connection_id_limit:          UInt64,
    pub(in core.net.quic) initial_source_connection_id:        Maybe<ConnectionId>,
    pub(in core.net.quic) retry_source_connection_id:          Maybe<ConnectionId>,
    pub(in core.net.quic) max_datagram_frame_size:             Maybe<UInt64>,
    pub(in core.net.quic) grease_quic_bit:                     Bool,
};
```

Поля мають область видимості `core.net.quic`; зовнішні викликачі конструюють екземпляри через `defaults()`, `client_defaults()`, `server_defaults()` або `decode(...)`.

## Перевірка меж RFC 9000 §18.2 {#rfc-9000-18-2-bounds-validation}

`TransportParams.bounds_ok(&self) -> Bool` перевіряє всі нормативні межі:

```text
initial_max_streams_bidi   <= 2^60   (MAX_STREAMS_LIMIT)
initial_max_streams_uni    <= 2^60
ack_delay_exponent         <= 20     (MAX_ACK_DELAY_EXPONENT)
max_ack_delay_ms           <  16384  (максимальне допустиме значення: 16383 мс)
active_connection_id_limit >= 2      (MIN_ACTIVE_CID_LIMIT)
max_udp_payload_size       >= 1200   (MIN_MAX_UDP_PAYLOAD_SIZE)
```

`decode` перевіряє `bounds_ok()` перед поверненням `Result.Ok(params)` та забезпечує сувору гігієну дротового формату:

- Повторювані ідентифікатори параметрів (включно з невідомими ID) відхиляються з `TpError.InvalidValue`; одиничне входження невідомого ID ігнорується згідно з RFC 9000 §18.1.
- Оголошені довжини за межами кінця буфера повертають `TpError.Truncated`.
- Некоректні varint повертають `TpError.VarintFailure`; невалідні фіксовані довжини або довжини прапорців, а також зайві байти всередині значення varint повертають `TpError.InvalidLength`.

## Приклади дротового кодування {#wire-encoding-examples}

Скалярні параметри кодуються як три varint (`id`, `length`, `value`):

```text
0x01 0x01 0x00           // max_idle_timeout = 0
0x03 0x02 0x44 0xB0      // max_udp_payload_size = 1200 (0x4000 | 0x04B0)
0x04 0x01 0x05           // initial_max_data = 5
```

Параметри-прапорці кодуються з нульовим байтом довжини:

```text
0x0C 0x00                // disable_active_migration
0x6A 0xB2 0x00           // grease_quic_bit (ID 0x2AB2 як 2-байтовий varint)
```

### `PreferredAddress` (`0x0D`) {#preferredaddress-0x0d}

```verum
public type PreferredAddress is {
    ipv4_addr: [Byte; 4],
    ipv4_port: UInt16,
    ipv6_addr: [Byte; 16],
    ipv6_port: UInt16,
    connection_id: ConnectionId,
    stateless_reset_token: [Byte; 16],
};
```

Повністю нульова адреса IPv4 або IPv6 означає, що відповідне сімейство не пропонується.

## Приклад кодування / декодування {#encode-decode-example}

```verum
mount core.collections.list.{List};
mount core.net.quic.api.{QuicClientOptions};
mount core.net.quic.transport_params.{encode, decode, TpError};

fn roundtrip_params() -> Result<(), TpError> {
    let opts = QuicClientOptions.default();
    let mut wire: List<Byte> = [];
    encode(opts.transport_params(), &mut wire);
    let parsed = decode(wire.as_slice())?;
    assert(parsed.bounds_ok());
    Result.Ok(())
}
```

## Див. також {#see-also}

- [Огляд `core.net.quic`](/uk/docs/stdlib/net/quic/) — карта модулів і статус.
- [Розширення TLS 1.3](/uk/docs/stdlib/net/tls/extensions) — розширення ID `57`, що переносить закодовані транспортні параметри.
