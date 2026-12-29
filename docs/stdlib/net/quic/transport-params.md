---
sidebar_position: 5
title: QUIC transport parameters (RFC 9000 §18)
description: Wire layout, complete RFC 9000 transport-parameter catalogue, bounds validation, and encode/decode API.
status: partial
status_detail: "Transport parameter encoding, decoding, and RFC 9000 §18.2 bounds checks in core.net.quic.transport_params carry partial interpreter conformance coverage in core-tests/net/quic/transport_params; native AOT parity is tracked separately."
---

# QUIC transport parameters — RFC 9000 §18

Transport parameters are exchanged inside the TLS 1.3 `quic_transport_parameters` extension (ID `57`). Each parameter encodes as a `(id, length, value)` triple:

```text
Transport Parameter {
    Parameter ID (i),
    Parameter Length (i),     // byte length of value
    Parameter Value (..),
}
```

Scalar parameters carry a QUIC varint inside the value region; flag parameters carry a zero-length value; `preferred_address` carries a composite binary record.

A connection enforces its local receive limits immediately while remote send credit starts at zero. After authenticating the peer's transport parameters, call `install_peer_parameters(params)` on `QuicConnectionSm<Handshake>` to install initial byte and stream limits; repeated calls or invalid bounds return `Result.Err(QuicError)`.

## Quick start {#quick-start}

Validate RFC 9000 client default transport parameters and round-trip them through wire encoding and decoding:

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

## Parameter catalogue

| ID | Name | Wire type | Default | Carrier |
| ---: | --- | --- | --- | --- |
| `0x00` | `original_destination_connection_id` | CID (≤ 20 B) | absent | Server only |
| `0x01` | `max_idle_timeout` | varint ms | `0` (disabled) | Both |
| `0x02` | `stateless_reset_token` | 16 bytes | absent | Server only |
| `0x03` | `max_udp_payload_size` | varint | `65527` | Both (≥ `1200`) |
| `0x04` | `initial_max_data` | varint | `0` | Both |
| `0x05` | `initial_max_stream_data_bidi_local` | varint | `0` | Both |
| `0x06` | `initial_max_stream_data_bidi_remote` | varint | `0` | Both |
| `0x07` | `initial_max_stream_data_uni` | varint | `0` | Both |
| `0x08` | `initial_max_streams_bidi` | varint | `0` | Both (≤ `2⁶⁰`) |
| `0x09` | `initial_max_streams_uni` | varint | `0` | Both (≤ `2⁶⁰`) |
| `0x0A` | `ack_delay_exponent` | varint `UInt8` | `3` | Both (≤ `20`) |
| `0x0B` | `max_ack_delay` | varint ms | `25` | Both (`< 16384`) |
| `0x0C` | `disable_active_migration` | flag | absent | Both |
| `0x0D` | `preferred_address` | composite record | absent | Server only |
| `0x0E` | `active_connection_id_limit` | varint | `2` | Both (≥ `2`) |
| `0x0F` | `initial_source_connection_id` | CID | required | Both |
| `0x10` | `retry_source_connection_id` | CID | absent | Server only after Retry |
| `0x20` | `max_datagram_frame_size` | varint | absent | Both (RFC 9221) |
| `0x2AB2` | `grease_quic_bit` | flag | absent | Both (RFC 9287) |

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

Fields are scoped to `core.net.quic`; external callers construct instances via `defaults()`, `client_defaults()`, `server_defaults()`, or `decode(...)`.

## RFC 9000 §18.2 bounds validation

`TransportParams.bounds_ok(&self) -> Bool` verifies all normative limits:

```text
initial_max_streams_bidi   <= 2^60   (MAX_STREAMS_LIMIT)
initial_max_streams_uni    <= 2^60
ack_delay_exponent         <= 20     (MAX_ACK_DELAY_EXPONENT)
max_ack_delay_ms           <  16384  (max accepted value: 16383 ms)
active_connection_id_limit >= 2      (MIN_ACTIVE_CID_LIMIT)
max_udp_payload_size       >= 1200   (MIN_MAX_UDP_PAYLOAD_SIZE)
```

`decode` checks `bounds_ok()` before returning `Result.Ok(params)` and enforces strict wire hygiene:

- Duplicate parameter IDs (including unknown IDs) are rejected with `TpError.InvalidValue`; a single occurrence of an unknown ID is ignored per RFC 9000 §18.1.
- Declared lengths past buffer end return `TpError.Truncated`.
- Malformed varints return `TpError.VarintFailure`; invalid fixed/flag lengths or trailing bytes inside a varint value return `TpError.InvalidLength`.

## Wire encoding examples

Scalar parameters encode as three varints (`id`, `length`, `value`):

```text
0x01 0x01 0x00           // max_idle_timeout = 0
0x03 0x02 0x44 0xB0      // max_udp_payload_size = 1200 (0x4000 | 0x04B0)
0x04 0x01 0x05           // initial_max_data = 5
```

Flag parameters encode with a zero length byte:

```text
0x0C 0x00                // disable_active_migration
0x6A 0xB2 0x00           // grease_quic_bit (ID 0x2AB2 as 2-byte varint)
```

### `PreferredAddress` (`0x0D`)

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

An all-zero IPv4 or IPv6 address indicates that family is not offered.

## Encode / decode example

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

## See also

- [`core.net.quic` overview](/docs/stdlib/net/quic/) — module map and status.
- [TLS 1.3 extensions](/docs/stdlib/net/tls/extensions) — extension ID `57` carrying encoded transport parameters.
