---
sidebar_position: 5
title: "Параметры транспорта QUIC (RFC 9000 §18)"
description: "Сетевой формат, полный каталог транспортных параметров RFC 9000, проверка границ и API кодирования и декодирования."
status: partial
status_detail: "Кодирование и декодирование транспортных параметров, а также проверки границ по RFC 9000 §18.2 в core.net.quic.transport_params имеют частичное покрытие тестами соответствия в интерпретаторе в core-tests/net/quic/transport_params; паритет нативного AOT отслеживается отдельно."
locale: "ru"
canonicalId: "stdlib/net/quic/transport-params"
canonicalSha256: "49cce540e516fc05"
slug: "/ru/docs/stdlib/net/quic/transport-params"
---

# Параметры транспорта QUIC — RFC 9000 §18 {#quic-transport-parameters-rfc-9000-18}

Параметры транспорта передаются внутри расширения TLS 1.3
`quic_transport_parameters` (ID `57`). Каждый параметр кодируется в виде
тройки `(id, length, value)`:

```text
Transport Parameter {
    Parameter ID (i),
    Parameter Length (i),     // длина значения в байтах
    Parameter Value (..),
}
```

Скалярные параметры кодируют своё значение в виде varint QUIC внутри области
значения; флаговые параметры несут значение нулевой длины; `preferred_address`
несёт составную бинарную запись.

Соединение обеспечивает соблюдение локальных ограничений приёма немедленно,
тогда как удалённый кредит отправки изначально равен нулю. После
аутентификации транспортных параметров партнёра вызовите
`install_peer_parameters(params)` на `QuicConnectionSm<Handshake>`, чтобы
установить начальные лимиты на байты и потоки; повторные вызовы или
недопустимые границы возвращают `Result.Err(QuicError)`.

## Быстрый старт {#quick-start}

Проверьте транспортные параметры клиента по умолчанию согласно RFC 9000 и выполните их сетевое кодирование и декодирование:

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

## Каталог параметров {#parameter-catalogue}

| ID | Имя | Сетевой тип | По умолчанию | Носитель |
| ---: | --- | --- | --- | --- |
| `0x00` | `original_destination_connection_id` | CID (≤ 20 Б) | отсутствует | Только сервер |
| `0x01` | `max_idle_timeout` | varint мс | `0` (отключён) | Обе стороны |
| `0x02` | `stateless_reset_token` | 16 байт | отсутствует | Только сервер |
| `0x03` | `max_udp_payload_size` | varint | `65527` | Обе стороны (≥ `1200`) |
| `0x04` | `initial_max_data` | varint | `0` | Обе стороны |
| `0x05` | `initial_max_stream_data_bidi_local` | varint | `0` | Обе стороны |
| `0x06` | `initial_max_stream_data_bidi_remote` | varint | `0` | Обе стороны |
| `0x07` | `initial_max_stream_data_uni` | varint | `0` | Обе стороны |
| `0x08` | `initial_max_streams_bidi` | varint | `0` | Обе стороны (≤ `2⁶⁰`) |
| `0x09` | `initial_max_streams_uni` | varint | `0` | Обе стороны (≤ `2⁶⁰`) |
| `0x0A` | `ack_delay_exponent` | varint `UInt8` | `3` | Обе стороны (≤ `20`) |
| `0x0B` | `max_ack_delay` | varint мс | `25` | Обе стороны (`< 16384`) |
| `0x0C` | `disable_active_migration` | флаг | отсутствует | Обе стороны |
| `0x0D` | `preferred_address` | составная запись | отсутствует | Только сервер |
| `0x0E` | `active_connection_id_limit` | varint | `2` | Обе стороны (≥ `2`) |
| `0x0F` | `initial_source_connection_id` | CID | обязателен | Обе стороны |
| `0x10` | `retry_source_connection_id` | CID | отсутствует | Только сервер после Retry |
| `0x20` | `max_datagram_frame_size` | varint | отсутствует | Обе стороны (RFC 9221) |
| `0x2AB2` | `grease_quic_bit` | флаг | отсутствует | Обе стороны (RFC 9287) |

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

Поля ограничены областью `core.net.quic`; внешние вызывающие стороны
конструируют экземпляры через `defaults()`, `client_defaults()`,
`server_defaults()` или `decode(...)`.

## Проверка границ по RFC 9000 §18.2 {#rfc-9000-18-2-bounds-validation}

`TransportParams.bounds_ok(&self) -> Bool` проверяет все нормативные ограничения:

```text
initial_max_streams_bidi   <= 2^60   (MAX_STREAMS_LIMIT)
initial_max_streams_uni    <= 2^60
ack_delay_exponent         <= 20     (MAX_ACK_DELAY_EXPONENT)
max_ack_delay_ms           <  16384  (максимальное допустимое значение: 16383 мс)
active_connection_id_limit >= 2      (MIN_ACTIVE_CID_LIMIT)
max_udp_payload_size       >= 1200   (MIN_MAX_UDP_PAYLOAD_SIZE)
```

`decode` проверяет `bounds_ok()` перед возвратом `Result.Ok(params)` и
обеспечивает строгую сетевую гигиену:

- Повторяющиеся идентификаторы параметров (включая неизвестные ID) отклоняются
  с ошибкой `TpError.InvalidValue`; однократное появление неизвестного ID
  игнорируется согласно RFC 9000 §18.1.
- Объявленные длины за пределами буфера возвращают `TpError.Truncated`.
- Некорректные varint возвращают `TpError.VarintFailure`; недопустимые
  фиксированные/флаговые длины или лишние байты внутри значения varint
  возвращают `TpError.InvalidLength`.

## Примеры сетевого кодирования {#wire-encoding-examples}

Скалярные параметры кодируются тремя varint (`id`, `length`, `value`):

```text
0x01 0x01 0x00           // max_idle_timeout = 0
0x03 0x02 0x44 0xB0      // max_udp_payload_size = 1200 (0x4000 | 0x04B0)
0x04 0x01 0x05           // initial_max_data = 5
```

Флаговые параметры кодируются байтом нулевой длины:

```text
0x0C 0x00                // disable_active_migration
0x6A 0xB2 0x00           // grease_quic_bit (ID 0x2AB2 как 2-байтовый varint)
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

Полностью нулевой адрес IPv4 или IPv6 означает, что соответствующее семейство
не предлагается.

## Пример кодирования и декодирования {#encode-decode-example}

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

## См. также {#see-also}

- [Обзор `core.net.quic`](/ru/docs/stdlib/net/quic/) — карта модулей и статус.
- [Расширения TLS 1.3](/ru/docs/stdlib/net/tls/extensions) — расширение с ID `57`, переносящее закодированные параметры транспорта.
