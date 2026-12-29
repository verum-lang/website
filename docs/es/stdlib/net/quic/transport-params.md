---
sidebar_position: 5
title: "Parámetros de transporte QUIC (RFC 9000 §18)"
description: "Disposición en el cable, catálogo completo de parámetros de transporte RFC 9000, validación de cotas y API de codificación y decodificación."
status: partial
status_detail: "La codificación y decodificación de parámetros de transporte y las comprobaciones de cotas RFC 9000 §18.2 en core.net.quic.transport_params cuentan con cobertura parcial de pruebas de conformidad del intérprete en core-tests/net/quic/transport_params; la paridad AOT nativa se sigue por separado."
locale: "es"
canonicalId: "stdlib/net/quic/transport-params"
canonicalSha256: "49cce540e516fc05"
slug: "/es/docs/stdlib/net/quic/transport-params"
---

# Parámetros de transporte QUIC — RFC 9000 §18 {#quic-transport-parameters-rfc-9000-18}

Los parámetros de transporte se intercambian dentro de la extensión
`quic_transport_parameters` de TLS 1.3 (ID `57`). Cada parámetro se codifica
como una terna `(id, length, value)`:

```text
Transport Parameter {
    Parameter ID (i),
    Parameter Length (i),     // longitud en bytes del valor
    Parameter Value (..),
}
```

Los parámetros escalares portan un varint QUIC dentro de la región de valor; los
parámetros de indicador portan un valor de longitud cero; `preferred_address`
porta un registro binario compuesto.

Una conexión aplica sus límites locales de recepción de inmediato mientras que
el crédito de envío remoto comienza en cero. Después de autenticar los
parámetros de transporte del par, llame a `install_peer_parameters(params)` en
`QuicConnectionSm<Handshake>` para instalar los límites iniciales de bytes y de
flujos; las llamadas repetidas o los límites inválidos devuelven
`Result.Err(QuicError)`.

## Inicio rápido {#quick-start}

Valide los parámetros de transporte predeterminados del cliente según RFC 9000 y realice un ciclo completo de codificación y decodificación en el cable:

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

## Catálogo de parámetros {#parameter-catalogue}

| ID | Nombre | Tipo en el cable | Valor predeterminado | Portador |
| ---: | --- | --- | --- | --- |
| `0x00` | `original_destination_connection_id` | CID (≤ 20 B) | ausente | Solo servidor |
| `0x01` | `max_idle_timeout` | varint ms | `0` (desactivado) | Ambos |
| `0x02` | `stateless_reset_token` | 16 bytes | ausente | Solo servidor |
| `0x03` | `max_udp_payload_size` | varint | `65527` | Ambos (≥ `1200`) |
| `0x04` | `initial_max_data` | varint | `0` | Ambos |
| `0x05` | `initial_max_stream_data_bidi_local` | varint | `0` | Ambos |
| `0x06` | `initial_max_stream_data_bidi_remote` | varint | `0` | Ambos |
| `0x07` | `initial_max_stream_data_uni` | varint | `0` | Ambos |
| `0x08` | `initial_max_streams_bidi` | varint | `0` | Ambos (≤ `2⁶⁰`) |
| `0x09` | `initial_max_streams_uni` | varint | `0` | Ambos (≤ `2⁶⁰`) |
| `0x0A` | `ack_delay_exponent` | varint `UInt8` | `3` | Ambos (≤ `20`) |
| `0x0B` | `max_ack_delay` | varint ms | `25` | Ambos (`< 16384`) |
| `0x0C` | `disable_active_migration` | indicador | ausente | Ambos |
| `0x0D` | `preferred_address` | registro compuesto | ausente | Solo servidor |
| `0x0E` | `active_connection_id_limit` | varint | `2` | Ambos (≥ `2`) |
| `0x0F` | `initial_source_connection_id` | CID | obligatorio | Ambos |
| `0x10` | `retry_source_connection_id` | CID | ausente | Solo servidor tras Retry |
| `0x20` | `max_datagram_frame_size` | varint | ausente | Ambos (RFC 9221) |
| `0x2AB2` | `grease_quic_bit` | indicador | ausente | Ambos (RFC 9287) |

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

Los campos tienen ámbito `core.net.quic`; los invocadores externos construyen
instancias mediante `defaults()`, `client_defaults()`, `server_defaults()` o
`decode(...)`.

## Validación de cotas RFC 9000 §18.2 {#rfc-9000-18-2-bounds-validation}

`TransportParams.bounds_ok(&self) -> Bool` verifica todos los límites normativos:

```text
initial_max_streams_bidi   <= 2^60   (MAX_STREAMS_LIMIT)
initial_max_streams_uni    <= 2^60
ack_delay_exponent         <= 20     (MAX_ACK_DELAY_EXPONENT)
max_ack_delay_ms           <  16384  (valor máximo aceptado: 16383 ms)
active_connection_id_limit >= 2      (MIN_ACTIVE_CID_LIMIT)
max_udp_payload_size       >= 1200   (MIN_MAX_UDP_PAYLOAD_SIZE)
```

`decode` comprueba `bounds_ok()` antes de devolver `Result.Ok(params)` y
aplica una higiene estricta en el cable:

- Los ID de parámetro duplicados (incluidos los ID desconocidos) se rechazan con `TpError.InvalidValue`; una única aparición de un ID desconocido se ignora según RFC 9000 §18.1.
- Las longitudes declaradas que superan el final del búfer devuelven `TpError.Truncated`.
- Los varints malformados devuelven `TpError.VarintFailure`; las longitudes fijas o de indicador inválidas o los bytes sobrantes dentro de un valor varint devuelven `TpError.InvalidLength`.

## Ejemplos de codificación en el cable {#wire-encoding-examples}

Los parámetros escalares se codifican como tres varints (`id`, `length`, `value`):

```text
0x01 0x01 0x00           // max_idle_timeout = 0
0x03 0x02 0x44 0xB0      // max_udp_payload_size = 1200 (0x4000 | 0x04B0)
0x04 0x01 0x05           // initial_max_data = 5
```

Los parámetros de indicador se codifican con un byte de longitud cero:

```text
0x0C 0x00                // disable_active_migration
0x6A 0xB2 0x00           // grease_quic_bit (ID 0x2AB2 como varint de 2 bytes)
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

Una dirección IPv4 o IPv6 todo ceros indica que esa familia no se ofrece.

## Ejemplo de codificación y decodificación {#encode-decode-example}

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

## Véase también {#see-also}

- [Visión general de `core.net.quic`](/es/docs/stdlib/net/quic/) — mapa de módulos y estado.
- [Extensiones de TLS 1.3](/es/docs/stdlib/net/tls/extensions) — extensión ID `57` que transporta parámetros de transporte codificados.
