---
sidebar_position: 5
title: "QUIC-Transportparameter (RFC 9000 §18)"
description: "Wire-Layout, vollständiger RFC-9000-Transportparameterkatalog, Schrankenvalidierung und Encode-/Decode-API."
status: partial
status_detail: "Transportparameter-Kodierung, -Dekodierung und Schrankenprüfungen nach RFC 9000 §18.2 in core.net.quic.transport_params verfügen über partielle Interpreter-Konformitätsabdeckung in core-tests/net/quic/transport_params; native AOT-Parität wird separat verfolgt."
locale: "de"
canonicalId: "stdlib/net/quic/transport-params"
canonicalSha256: "49cce540e516fc05"
slug: "/de/docs/stdlib/net/quic/transport-params"
---

# QUIC-Transportparameter — RFC 9000 §18 {#quic-transport-parameters-rfc-9000-18}

Transportparameter werden innerhalb der TLS-1.3-Erweiterung
`quic_transport_parameters` (ID `57`) ausgetauscht. Jeder Parameter wird als
Tripel `(id, length, value)` kodiert:

```text
Transport Parameter {
    Parameter ID (i),
    Parameter Length (i),     // Bytelänge des Werts
    Parameter Value (..),
}
```

Skalare Parameter tragen ein QUIC-Varint im Wertebereich; Flag-Parameter tragen
einen Wert der Länge null; `preferred_address` trägt einen zusammengesetzten
Binär-Record.

Eine Verbindung setzt ihre lokalen Empfangslimits sofort durch, während das
Sendekontingent für die Gegenstelle bei null beginnt. Rufen Sie nach
Authentifizierung der Transportparameter der Gegenstelle
`install_peer_parameters(params)` auf `QuicConnectionSm<Handshake>` auf, um
anfängliche Byte- und Stream-Limits einzurichten; wiederholte Aufrufe oder
ungültige Schranken liefern `Result.Err(QuicError)`.

## Schnellstart {#quick-start}

Validieren Sie die RFC-9000-Client-Standard-Transportparameter und führen Sie einen Round-Trip über Wire-Kodierung und -Dekodierung durch:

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

## Parameterkatalog {#parameter-catalogue}

| ID | Name | Wire-Typ | Standard | Träger |
| ---: | --- | --- | --- | --- |
| `0x00` | `original_destination_connection_id` | CID (≤ 20 B) | abwesend | Nur Server |
| `0x01` | `max_idle_timeout` | Varint ms | `0` (deaktiviert) | Beide |
| `0x02` | `stateless_reset_token` | 16 Bytes | abwesend | Nur Server |
| `0x03` | `max_udp_payload_size` | Varint | `65527` | Beide (≥ `1200`) |
| `0x04` | `initial_max_data` | Varint | `0` | Beide |
| `0x05` | `initial_max_stream_data_bidi_local` | Varint | `0` | Beide |
| `0x06` | `initial_max_stream_data_bidi_remote` | Varint | `0` | Beide |
| `0x07` | `initial_max_stream_data_uni` | Varint | `0` | Beide |
| `0x08` | `initial_max_streams_bidi` | Varint | `0` | Beide (≤ `2⁶⁰`) |
| `0x09` | `initial_max_streams_uni` | Varint | `0` | Beide (≤ `2⁶⁰`) |
| `0x0A` | `ack_delay_exponent` | Varint `UInt8` | `3` | Beide (≤ `20`) |
| `0x0B` | `max_ack_delay` | Varint ms | `25` | Beide (`< 16384`) |
| `0x0C` | `disable_active_migration` | Flag | abwesend | Beide |
| `0x0D` | `preferred_address` | zusammengesetzter Record | abwesend | Nur Server |
| `0x0E` | `active_connection_id_limit` | Varint | `2` | Beide (≥ `2`) |
| `0x0F` | `initial_source_connection_id` | CID | erforderlich | Beide |
| `0x10` | `retry_source_connection_id` | CID | abwesend | Nur Server nach Retry |
| `0x20` | `max_datagram_frame_size` | Varint | abwesend | Beide (RFC 9221) |
| `0x2AB2` | `grease_quic_bit` | Flag | abwesend | Beide (RFC 9287) |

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

Die Felder sind auf `core.net.quic` beschränkt; externe Aufrufer konstruieren
Instanzen über `defaults()`, `client_defaults()`, `server_defaults()` oder
`decode(...)`.

## Schrankenvalidierung nach RFC 9000 §18.2 {#rfc-9000-18-2-bounds-validation}

`TransportParams.bounds_ok(&self) -> Bool` prüft alle normativen Grenzwerte:

```text
initial_max_streams_bidi   <= 2^60   (MAX_STREAMS_LIMIT)
initial_max_streams_uni    <= 2^60
ack_delay_exponent         <= 20     (MAX_ACK_DELAY_EXPONENT)
max_ack_delay_ms           <  16384  (maximal akzeptierter Wert: 16383 ms)
active_connection_id_limit >= 2      (MIN_ACTIVE_CID_LIMIT)
max_udp_payload_size       >= 1200   (MIN_MAX_UDP_PAYLOAD_SIZE)
```

`decode` prüft `bounds_ok()`, bevor es `Result.Ok(params)` zurückgibt, und
erzwingt strikte Wire-Hygiene:

- Doppelte Parameter-IDs (einschließlich unbekannter IDs) werden mit `TpError.InvalidValue` abgewiesen; ein einzelnes Auftreten einer unbekannten ID wird gemäß RFC 9000 §18.1 ignoriert.
- Deklarierte Längen jenseits des Pufferendes liefern `TpError.Truncated`.
- Fehlerhafte Varints liefern `TpError.VarintFailure`; ungültige Fest-/Flag-Längen oder nachgestellte Bytes innerhalb eines Varint-Werts liefern `TpError.InvalidLength`.

## Beispiele für Wire-Kodierung {#wire-encoding-examples}

Skalare Parameter werden als drei Varints kodiert (`id`, `length`, `value`):

```text
0x01 0x01 0x00           // max_idle_timeout = 0
0x03 0x02 0x44 0xB0      // max_udp_payload_size = 1200 (0x4000 | 0x04B0)
0x04 0x01 0x05           // initial_max_data = 5
```

Flag-Parameter werden mit einem Längenbyte null kodiert:

```text
0x0C 0x00                // disable_active_migration
0x6A 0xB2 0x00           // grease_quic_bit (ID 0x2AB2 als 2-Byte-Varint)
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

Eine IPv4- oder IPv6-Adresse aus lauter Nullen zeigt an, dass diese
Adressfamilie nicht angeboten wird.

## Encode-/Decode-Beispiel {#encode-decode-example}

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

## Siehe auch {#see-also}

- [`core.net.quic` Übersicht](/de/docs/stdlib/net/quic/) — Modulübersicht und Status.
- [TLS-1.3-Erweiterungen](/de/docs/stdlib/net/tls/extensions) — Erweiterungs-ID `57`, die kodierte Transportparameter transportiert.
