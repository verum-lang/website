---
sidebar_position: 5
title: "QUIC-Transportparameter (RFC 9000 §18)"
description: "Wire-Layout, vollständiger Parameterkatalog, V9-Schrankentheorem und Encode-/Decode-Disziplin."
locale: "de"
canonicalId: "stdlib/net/quic/transport-params"
canonicalSha256: "811f0058c02de8df"
slug: "/de/docs/stdlib/net/quic/transport-params"
---

# QUIC-Transportparameter — RFC 9000 §18 {#quic-transport-parameters-rfc-9000-18}

Transportparameter werden innerhalb der TLS-1.3-Erweiterung
`quic_transport_parameters` (ID 57) ausgetauscht. Jeder Parameter ist aufgebaut
als:

```
Transport Parameter {
    Parameter ID (i),
    Parameter Length (i),     ← Bytelänge des Werts
    Parameter Value (..),
}
```

Skalare Parameter kodieren ihren Wert als QUIC-Varint innerhalb des
Wertbereichs; Flag-Parameter besitzen einen Wert der Länge null; komplexe
Parameter (`preferred_address`) tragen eine Unterstruktur.

Eine neue Verbindung setzt ihre lokalen Empfangslimits sofort durch. Das
entfernte Sendeguthaben startet bei null. Nach Authentifizierung der
Transportparameter der Gegenstelle rufen Sie `install_peer_parameters(params)`
auf `QuicConnectionSm<Handshaking>` auf, um die anfänglichen Byte- und
Stream-Limits der Gegenstelle zu installieren. Die Methode gibt
`Result<(), QuicError>` zurück und weist einen wiederholten Aufruf oder einen
Parametersatz zurück, der die Schrankenprüfung nicht besteht.

## Parameterkatalog {#parameter-catalogue}

| ID | Name | Typ | Standard | Träger |
|----:|------|-----|----------|--------|
| 0x00 | `original_destination_connection_id` | CID (≤ 20 Bytes) | abwesend | nur Server |
| 0x01 | `max_idle_timeout` | Varint ms | 0 (deaktiviert) | beide |
| 0x02 | `stateless_reset_token` | 16 Bytes | abwesend | nur Server |
| 0x03 | `max_udp_payload_size` | Varint | 65527 | beide (≥ 1200) |
| 0x04 | `initial_max_data` | Varint | 0 | beide |
| 0x05 | `initial_max_stream_data_bidi_local` | Varint | 0 | beide |
| 0x06 | `initial_max_stream_data_bidi_remote` | Varint | 0 | beide |
| 0x07 | `initial_max_stream_data_uni` | Varint | 0 | beide |
| 0x08 | `initial_max_streams_bidi` | Varint | 0 | beide (≤ 2⁶⁰) |
| 0x09 | `initial_max_streams_uni` | Varint | 0 | beide (≤ 2⁶⁰) |
| 0x0A | `ack_delay_exponent` | Varint u8 | 3 | beide (≤ 20) |
| 0x0B | `max_ack_delay` | Varint ms | 25 | beide (< 16384) |
| 0x0C | `disable_active_migration` | Flag | abwesend | beide |
| 0x0D | `preferred_address` | Struct | abwesend | nur Server |
| 0x0E | `active_connection_id_limit` | Varint | 2 | beide (≥ 2) |
| 0x0F | `initial_source_connection_id` | CID | erforderlich | beide |
| 0x10 | `retry_source_connection_id` | CID | abwesend | nur Server nach Retry |
| 0x20 | `max_datagram_frame_size` | Varint | abwesend | beide (RFC 9221) |
| 0x2AB2 | `grease_quic_bit` | Flag | abwesend | beide (RFC 9287) |

Der Typ ist `core.net.quic.transport_params.TransportParams`:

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

`TransportParams.defaults()` gibt die Standardwerte nach RFC 9000 §18.2 zurück.
Die Record-Felder sind auf `core.net.quic` beschränkt; externe Aufrufer
konstruieren Werte über `defaults()`, `client_defaults()`, `server_defaults()`
oder `decode(...)`.

## Schrankentheorem (V9) {#bounds-theorem-v9}

`core.net.quic.transport_params.TransportParams.bounds_ok()` erzwingt die
Einschränkungen aus §18.2, die für jeden gültigen Parametersatz gelten MÜSSEN:

```
initial_max_streams_bidi     ≤ 2^60    (MAX_STREAMS_LIMIT)
initial_max_streams_uni      ≤ 2^60
ack_delay_exponent           ≤ 20      (MAX_ACK_DELAY_EXPONENT)
max_ack_delay                < 16384 ms
active_connection_id_limit   ≥ 2       (MIN_ACTIVE_CID_LIMIT)
max_udp_payload_size         ≥ 1200    (MIN_MAX_UDP_PAYLOAD_SIZE)
```

Der öffentliche Decoder prüft diese Schranken, bevor er `TransportParams`
zurückgibt. Die größte akzeptierte Bestätigungsverzögerung beträgt 16383
Millisekunden.

Die Dekodierung weist eine wiederholte Parameter-ID zurück, einschließlich einer
unbekannten ID. Ein einzelner unbekannter Parameter wird übersprungen.
Überschreitet die angegebene Länge die verfügbaren Bytes, gibt die Dekodierung
`TpError.Truncated` zurück. Fehlerhafte Varints liefern `TpError.VarintFailure`;
falsche feste Längen oder Flag-Längen (sowie nachlaufende Bytes innerhalb eines
Varint-Werts) liefern `TpError.InvalidLength`; ungültige numerische Werte oder
doppelte IDs liefern `TpError.InvalidValue`.

## Wire-Kodierung {#wire-encoding}

Jeder skalare Parameter besteht aus drei geschachtelten Varints: ID, Länge,
Wert. Byte-exaktes Beispiel für einen minimalen Server-Parameterblock mit
`max_idle_timeout=0 ms`, `max_udp_payload_size=1200 B` und
`initial_max_data=5`:

```
0x01 0x01 0x00                ← max_idle_timeout = 0
0x03 0x02 0x44 0xB0           ← max_udp_payload_size = 1200
0x04 0x01 0x05                ← initial_max_data = 5
```

Die 1200 Bytes große `max_udp_payload_size` läuft in ein 2-Byte-Varint über:
obere 2 Bits `01` (14-Bit-Präfix) + 14-Bit-Wert `0x4B0` → Wire-Bytes
`0x44 0xB0` (`0x4000 | 0x04B0`).

Parameter mit leerem Rumpf (`disable_active_migration`, `grease_quic_bit`) geben
`[id_varint, 0x00]` aus:

```
0x0C 0x00                     ← disable_active_migration vorhanden
0x6A 0xB2 0x00                ← grease_quic_bit (ID 0x2AB2 → 2-Byte-Varint)
```

Die gegreaste `grease_quic_bit`-ID (`0x2AB2`) wird als 2-Byte-QUIC-Varint
kodiert: obere 2 Bits `01` (14-Bit-Präfix) plus Wert `0x2AB2` → Wire-Bytes
`0x6A 0xB2`. Siehe [`transport_params_encode_kat`](#references) und
[`rfc9000_transport_params_roundtrip`](#references).

## Bevorzugte Adresse {#preferred-address}

Nur vom Server genutzter Parameter `0x0D` mit einem Migrationshinweis:

```
PreferredAddress {
    ipv4_addr: [Byte; 4],
    ipv4_port: UInt16,
    ipv6_addr: [Byte; 16],
    ipv6_port: UInt16,
    connection_id: ConnectionId,            ← Längenbyte + CID-Bytes
    stateless_reset_token: [Byte; 16],
}
```

Entweder IPv4 oder IPv6 darf komplett aus Nullen bestehen mit der Bedeutung
„nicht angeboten“. Die CID-Länge ist ein einzelnes Byte, gefolgt von den
CID-Bytes. Siehe [`preferred_address_roundtrip`](#references).

## API {#api}

`TransportParams.defaults()` konstruiert die RFC-Standardwerte für abwesende
Parameter. `TransportParams.client_defaults()` und
`TransportParams.server_defaults()` konstruieren die lokalen Ankündigungen, die
von den Endpunkt-Buildern verwendet werden, einschließlich ihrer Verbindungs-
und Per-Stream-Fenster. `encode(params: &TransportParams, out: &mut List<Byte>)`
akzeptiert beide Profile oder die Ausleihe, die von der Methode
`transport_params()` der Optionen zurückgegeben wird. `decode(buf: &[Byte])`
gibt `Result<TransportParams, TpError>` zurück.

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

## Referenzen {#references}

- `vcs/specs/L2-standard/net/quic/transport_params_defaults.vr`
- `vcs/specs/L2-standard/net/quic/transport_params_bounds.vr`
- `vcs/specs/L2-standard/net/quic/transport_params_encode_kat.vr`
- `vcs/specs/L2-standard/net/quic/transport_params_optionals_roundtrip.vr`
- `vcs/specs/L2-standard/net/quic/rfc9000_transport_params_roundtrip.vr`
- `vcs/specs/L2-standard/net/quic/preferred_address_roundtrip.vr`
- `vcs/specs/L2-standard/net/quic/v9_transport_params_theorem.vr`
