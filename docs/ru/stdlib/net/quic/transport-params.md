---
sidebar_position: 5
title: "Параметры транспорта QUIC (RFC 9000 §18)"
description: "Сетевой формат, полный каталог параметров, теорема об ограничениях V9 и правила кодирования и декодирования."
locale: "ru"
canonicalId: "stdlib/net/quic/transport-params"
canonicalSha256: "811f0058c02de8df"
slug: "/ru/docs/stdlib/net/quic/transport-params"
---

# Параметры транспорта QUIC — RFC 9000 §18 {#quic-transport-parameters-rfc-9000-18}

Параметры транспорта передаются внутри расширения TLS 1.3 `quic_transport_parameters` (ID 57). Каждый параметр имеет вид:

```
Transport Parameter {
    Parameter ID (i),
    Parameter Length (i),     ← длина значения в байтах
    Parameter Value (..),
}
```

Скалярные параметры кодируют своё значение в виде varint QUIC в области значения; флаговые параметры имеют нулевую длину значения; составные параметры (`preferred_address`) несут вложенную структуру.

Новое соединение применяет свои локальные ограничения приёма немедленно. Кредит на отправку удалённой стороне изначально равен нулю. После аутентификации транспортных параметров партнёра вызовите `install_peer_parameters(params)` у `QuicConnectionSm<Handshaking>`, чтобы установить его начальные лимиты на байты и потоки. Метод возвращает `Result<(), QuicError>`, отклоняя повторный вызов или набор параметров, не прошедший проверку границ.

## Каталог параметров {#parameter-catalogue}

| ID | Имя | Тип | По умолчанию | Носитель |
|----:|------|------|---------|---------|
| 0x00 | `original_destination_connection_id` | CID (≤ 20 байт) | отсутствует | только сервер |
| 0x01 | `max_idle_timeout` | varint мс | 0 (отключён) | обе стороны |
| 0x02 | `stateless_reset_token` | 16 байт | отсутствует | только сервер |
| 0x03 | `max_udp_payload_size` | varint | 65527 | обе стороны (≥ 1200) |
| 0x04 | `initial_max_data` | varint | 0 | обе стороны |
| 0x05 | `initial_max_stream_data_bidi_local` | varint | 0 | обе стороны |
| 0x06 | `initial_max_stream_data_bidi_remote` | varint | 0 | обе стороны |
| 0x07 | `initial_max_stream_data_uni` | varint | 0 | обе стороны |
| 0x08 | `initial_max_streams_bidi` | varint | 0 | обе стороны (≤ 2⁶⁰) |
| 0x09 | `initial_max_streams_uni` | varint | 0 | обе стороны (≤ 2⁶⁰) |
| 0x0A | `ack_delay_exponent` | varint u8 | 3 | обе стороны (≤ 20) |
| 0x0B | `max_ack_delay` | varint мс | 25 | обе стороны (< 16384) |
| 0x0C | `disable_active_migration` | флаг | отсутствует | обе стороны |
| 0x0D | `preferred_address` | структура | отсутствует | только сервер |
| 0x0E | `active_connection_id_limit` | varint | 2 | обе стороны (≥ 2) |
| 0x0F | `initial_source_connection_id` | CID | обязателен | обе стороны |
| 0x10 | `retry_source_connection_id` | CID | отсутствует | только сервер после Retry |
| 0x20 | `max_datagram_frame_size` | varint | отсутствует | обе стороны (RFC 9221) |
| 0x2AB2 | `grease_quic_bit` | флаг | отсутствует | обе стороны (RFC 9287) |

Используемый тип — `core.net.quic.transport_params.TransportParams`:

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

`TransportParams.defaults()` возвращает значения по умолчанию из RFC 9000 §18.2. Поля записи ограничены областью видимости `core.net.quic`; внешний код создаёт значения через `defaults()`, `client_defaults()`, `server_defaults()` или `decode(...)`.

## Теорема об ограничениях (V9) {#bounds-theorem-v9}

`core.net.quic.transport_params.TransportParams.bounds_ok()` проверяет ограничения §18.2, которые ДОЛЖНЫ выполняться для каждого корректного набора параметров:

```
initial_max_streams_bidi     ≤ 2^60    (MAX_STREAMS_LIMIT)
initial_max_streams_uni      ≤ 2^60
ack_delay_exponent           ≤ 20      (MAX_ACK_DELAY_EXPONENT)
max_ack_delay                < 16384 ms
active_connection_id_limit   ≥ 2       (MIN_ACTIVE_CID_LIMIT)
max_udp_payload_size         ≥ 1200    (MIN_MAX_UDP_PAYLOAD_SIZE)
```

Публичный декодер проверяет эти границы до возврата `TransportParams`. Наибольшая допустимая задержка подтверждения составляет 16383 миллисекунды.

Декодирование отклоняет повторяющийся идентификатор параметра, включая неизвестный идентификатор. Единичный неизвестный параметр пропускается. Если объявленная длина превышает количество доступных байтов, декодирование возвращает `TpError.Truncated`. Повреждённые varint возвращают `TpError.VarintFailure`; неверная фиксированная или флаговая длина (либо лишние байты внутри значения varint) возвращает `TpError.InvalidLength`; некорректные числовые значения или дублирующиеся идентификаторы возвращают `TpError.InvalidValue`.

## Сетевое кодирование {#wire-encoding}

Каждый скалярный параметр представляет собой три вложенных varint: идентификатор, длину и значение. Побайтовый пример минимального серверного блока параметров с `max_idle_timeout=0 мс`, `max_udp_payload_size=1200 Б` и `initial_max_data=5`:

```
0x01 0x01 0x00                ← max_idle_timeout = 0
0x03 0x02 0x44 0xB0           ← max_udp_payload_size = 1200
0x04 0x01 0x05                ← initial_max_data = 5
```

Значение `max_udp_payload_size`, равное 1200 байтам, переходит в 2-байтовый varint: старшие 2 бита `01` (14-битный префикс) + 14-битное значение `0x4B0` → сетевые байты `0x44 0xB0` (`0x4000 | 0x04B0`).

Параметры с пустым телом (`disable_active_migration`, `grease_quic_bit`) кодируются как `[id_varint, 0x00]`:

```
0x0C 0x00                     ← присутствует disable_active_migration
0x6A 0xB2 0x00                ← grease_quic_bit (id 0x2AB2 → 2-байтовый varint)
```

Идентификатор `grease_quic_bit` (`0x2AB2`) кодируется как 2-байтовый varint QUIC: старшие 2 бита `01` (14-битный префикс) плюс значение `0x2AB2` → сетевые байты `0x6A 0xB2`. См. [`transport_params_encode_kat`](#references) и [`rfc9000_transport_params_roundtrip`](#references).

## Предпочтительный адрес {#preferred-address}

Серверный параметр `0x0D`, передающий подсказку для миграции соединения:

```
PreferredAddress {
    ipv4_addr: [Byte; 4],
    ipv4_port: UInt16,
    ipv6_addr: [Byte; 16],
    ipv6_port: UInt16,
    connection_id: ConnectionId,            ← байт длины + байты CID
    stateless_reset_token: [Byte; 16],
}
```

Адрес IPv4 или IPv6 может состоять из одних нулей, что означает «не предлагается». Длина CID задаётся одним байтом, за которым следуют байты самого CID. См. [`preferred_address_roundtrip`](#references).

## API {#api}

`TransportParams.defaults()` создаёт значения RFC по умолчанию для отсутствующих параметров. `TransportParams.client_defaults()` и `TransportParams.server_defaults()` формируют локальные объявления, используемые построителями конечных точек, включая их окна соединения и отдельных потоков. `encode(params: &TransportParams, out: &mut List<Byte>)` принимает любой из этих профилей либо заимствование, возвращённое методом `transport_params()` у параметров конфигурации. `decode(buf: &[Byte])` возвращает `Result<TransportParams, TpError>`.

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

## Ссылки {#references}

- `vcs/specs/L2-standard/net/quic/transport_params_defaults.vr`
- `vcs/specs/L2-standard/net/quic/transport_params_bounds.vr`
- `vcs/specs/L2-standard/net/quic/transport_params_encode_kat.vr`
- `vcs/specs/L2-standard/net/quic/transport_params_optionals_roundtrip.vr`
- `vcs/specs/L2-standard/net/quic/rfc9000_transport_params_roundtrip.vr`
- `vcs/specs/L2-standard/net/quic/preferred_address_roundtrip.vr`
- `vcs/specs/L2-standard/net/quic/v9_transport_params_theorem.vr`
