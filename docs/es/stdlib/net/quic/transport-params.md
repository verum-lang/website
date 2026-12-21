---
sidebar_position: 5
title: Parámetros de transporte QUIC (RFC 9000 §18)
description: Disposición en el cable, catálogo completo de parámetros, teorema de cotas V9 y disciplina de codificación y decodificación.
locale: "es"
canonicalId: "stdlib/net/quic/transport-params"
canonicalSha256: "811f0058c02de8df"
slug: "/es/docs/stdlib/net/quic/transport-params"
---

# Parámetros de transporte QUIC — RFC 9000 §18 {#quic-transport-parameters-rfc-9000-18}

Los parámetros de transporte se intercambian dentro de la extensión
`quic_transport_parameters` de TLS 1.3 (ID 57). Cada parámetro es:

```
Transport Parameter {
    Parameter ID (i),
    Parameter Length (i),     ← longitud en bytes del valor
    Parameter Value (..),
}
```

Los parámetros escalares codifican su valor como un varint QUIC dentro de la
región de valor; los parámetros de indicador tienen un valor de longitud cero;
los parámetros complejos (`preferred_address`) transportan una subestructura.

Una conexión nueva aplica inmediatamente sus límites locales de recepción. El
crédito de envío remoto comienza en cero. Después de autenticar los parámetros
de transporte del par, llame a `install_peer_parameters(params)` en
`QuicConnectionSm<Handshaking>` para instalar los límites iniciales de bytes y
flujos del par. Devuelve `Result<(), QuicError>`, rechazando una llamada
repetida o un conjunto de parámetros que no supere la comprobación de cotas.

## Catálogo de parámetros {#parameter-catalogue}

| ID | Nombre | Tipo | Predeterminado | Portador |
|---:|--------|------|----------------|----------|
| 0x00 | `original_destination_connection_id` | CID (≤ 20 bytes) | ausente | solo servidor |
| 0x01 | `max_idle_timeout` | varint ms | 0 (deshabilitado) | ambos |
| 0x02 | `stateless_reset_token` | 16 bytes | ausente | solo servidor |
| 0x03 | `max_udp_payload_size` | varint | 65527 | ambos (≥ 1200) |
| 0x04 | `initial_max_data` | varint | 0 | ambos |
| 0x05 | `initial_max_stream_data_bidi_local` | varint | 0 | ambos |
| 0x06 | `initial_max_stream_data_bidi_remote` | varint | 0 | ambos |
| 0x07 | `initial_max_stream_data_uni` | varint | 0 | ambos |
| 0x08 | `initial_max_streams_bidi` | varint | 0 | ambos (≤ 2⁶⁰) |
| 0x09 | `initial_max_streams_uni` | varint | 0 | ambos (≤ 2⁶⁰) |
| 0x0A | `ack_delay_exponent` | varint u8 | 3 | ambos (≤ 20) |
| 0x0B | `max_ack_delay` | varint ms | 25 | ambos (< 16384) |
| 0x0C | `disable_active_migration` | indicador | ausente | ambos |
| 0x0D | `preferred_address` | struct | ausente | solo servidor |
| 0x0E | `active_connection_id_limit` | varint | 2 | ambos (≥ 2) |
| 0x0F | `initial_source_connection_id` | CID | obligatorio | ambos |
| 0x10 | `retry_source_connection_id` | CID | ausente | solo servidor tras Retry |
| 0x20 | `max_datagram_frame_size` | varint | ausente | ambos (RFC 9221) |
| 0x2AB2 | `grease_quic_bit` | indicador | ausente | ambos (RFC 9287) |

El tipo es `core.net.quic.transport_params.TransportParams`:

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

`TransportParams.defaults()` devuelve los valores predeterminados del RFC 9000
§18.2. Los campos del registro están restringidos a `core.net.quic`; los
llamadores externos construyen valores mediante `defaults()`,
`client_defaults()`, `server_defaults()` o `decode(...)`.

## Teorema de cotas (V9) {#bounds-theorem-v9}

`core.net.quic.transport_params.TransportParams.bounds_ok()` hace cumplir las
restricciones del §18.2 que DEBEN verificarse en todo conjunto válido de
parámetros:

```
initial_max_streams_bidi     ≤ 2^60    (MAX_STREAMS_LIMIT)
initial_max_streams_uni      ≤ 2^60
ack_delay_exponent           ≤ 20      (MAX_ACK_DELAY_EXPONENT)
max_ack_delay                < 16384 ms
active_connection_id_limit   ≥ 2       (MIN_ACTIVE_CID_LIMIT)
max_udp_payload_size         ≥ 1200    (MIN_MAX_UDP_PAYLOAD_SIZE)
```

El decodificador público comprueba estas cotas antes de devolver
`TransportParams`. El mayor retardo de confirmación (acknowledgment delay)
aceptado es de 16383 milisegundos.

La decodificación rechaza un ID de parámetro repetido, incluido un ID
desconocido. Un único parámetro desconocido se omite. Si la longitud declarada
supera los bytes disponibles, la decodificación devuelve `TpError.Truncated`.
Los varints malformados devuelven `TpError.VarintFailure`; las longitudes fijas
o de indicador incorrectas (o los bytes sobrantes dentro de un valor varint)
devuelven `TpError.InvalidLength`; los valores numéricos inválidos o los ID
duplicados devuelven `TpError.InvalidValue`.

## Codificación en el cable {#wire-encoding}

Cada parámetro escalar consta de tres varints anidados: id, longitud, valor.
Ejemplo exacto a nivel de bytes para un bloque mínimo de parámetros de
servidor con `max_idle_timeout=0 ms`, `max_udp_payload_size=1200 B` e
`initial_max_data=5`:

```
0x01 0x01 0x00                ← max_idle_timeout = 0
0x03 0x02 0x44 0xB0           ← max_udp_payload_size = 1200
0x04 0x01 0x05                ← initial_max_data = 5
```

El `max_udp_payload_size` de 1200 bytes pasa a un varint de 2 bytes: los 2
bits superiores `01` (prefijo de 14 bits) + valor de 14 bits 0x4B0 → bytes en
el cable `0x44 0xB0` (0x4000 | 0x04B0).

Los parámetros de cuerpo vacío (`disable_active_migration`, `grease_quic_bit`)
emiten `[id_varint, 0x00]`:

```
0x0C 0x00                     ← disable_active_migration presente
0x6A 0xB2 0x00                ← grease_quic_bit (id 0x2AB2 → varint de 2 bytes)
```

El ID grease `grease_quic_bit` (0x2AB2) se codifica como un varint QUIC de
2 bytes: los 2 bits superiores `01` (prefijo de 14 bits) más el valor 0x2AB2 →
bytes en el cable `0x6A 0xB2`. Véanse [`transport_params_encode_kat`](#references)
y [`rfc9000_transport_params_roundtrip`](#references).

## Dirección preferida {#preferred-address}

Parámetro 0x0D exclusivo del servidor que transporta una sugerencia de
migración:

```
PreferredAddress {
    ipv4_addr: [Byte; 4],
    ipv4_port: UInt16,
    ipv6_addr: [Byte; 16],
    ipv6_port: UInt16,
    connection_id: ConnectionId,            ← byte de longitud + bytes de CID
    stateless_reset_token: [Byte; 16],
}
```

Tanto IPv4 como IPv6 pueden ser todo ceros para indicar «no ofrecida». La
longitud del CID es un único byte seguido de los bytes del CID. Véase
[`preferred_address_roundtrip`](#references).

## API {#api}

`TransportParams.defaults()` construye los valores predeterminados del RFC
para parámetros ausentes. `TransportParams.client_defaults()` y
`TransportParams.server_defaults()` construyen los anuncios locales usados por
los constructores de extremo, incluidas sus ventanas de conexión y por flujo.
`encode(params: &TransportParams, out: &mut List<Byte>)` acepta cualquiera de
los dos perfiles o el préstamo devuelto por el método `transport_params()` de
las opciones. `decode(buf: &[Byte])` devuelve `Result<TransportParams, TpError>`.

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

## Referencias {#references}

- `vcs/specs/L2-standard/net/quic/transport_params_defaults.vr`
- `vcs/specs/L2-standard/net/quic/transport_params_bounds.vr`
- `vcs/specs/L2-standard/net/quic/transport_params_encode_kat.vr`
- `vcs/specs/L2-standard/net/quic/transport_params_optionals_roundtrip.vr`
- `vcs/specs/L2-standard/net/quic/rfc9000_transport_params_roundtrip.vr`
- `vcs/specs/L2-standard/net/quic/preferred_address_roundtrip.vr`
- `vcs/specs/L2-standard/net/quic/v9_transport_params_theorem.vr`
