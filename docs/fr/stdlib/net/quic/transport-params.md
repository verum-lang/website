---
sidebar_position: 5
title: Paramètres de transport QUIC (RFC 9000 §18)
description: "Disposition sur le fil, catalogue complet des paramètres de transport RFC 9000, validation des bornes et API d'encodage/décodage."
status: partial
status_detail: "L'encodage, le décodage des paramètres de transport et les contrôles de bornes RFC 9000 §18.2 dans core.net.quic.transport_params disposent d'une couverture partielle de conformité sous l'interpréteur dans core-tests/net/quic/transport_params ; la parité AOT native est suivie séparément."
locale: "fr"
canonicalId: "stdlib/net/quic/transport-params"
canonicalSha256: "49cce540e516fc05"
slug: "/fr/docs/stdlib/net/quic/transport-params"
---

# Paramètres de transport QUIC — RFC 9000 §18 {#quic-transport-parameters-rfc-9000-18}

Les paramètres de transport sont échangés au sein de l'extension TLS 1.3
`quic_transport_parameters` (ID `57`). Chaque paramètre est encodé sous la forme
d'un triplet `(id, length, value)` :

```text
Transport Parameter {
    Parameter ID (i),
    Parameter Length (i),     // longueur en octets de la valeur
    Parameter Value (..),
}
```

Les paramètres scalaires contiennent un varint QUIC dans la zone de valeur ;
les paramètres indicateurs portent une valeur de longueur nulle ;
`preferred_address` porte un enregistrement binaire composite.

Une connexion applique immédiatement ses limites locales de réception tandis
que le crédit d'envoi distant démarre à zéro. Après avoir authentifié les
paramètres de transport du pair, appelez `install_peer_parameters(params)` sur
`QuicConnectionSm<Handshake>` pour installer les limites initiales d'octets et
de flux ; des appels répétés ou des bornes invalides renvoient
`Result.Err(QuicError)`.

## Démarrage rapide {#quick-start}

Validez les paramètres de transport client par défaut RFC 9000 et effectuez un aller-retour d’encodage et de décodage filaires :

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

## Catalogue des paramètres {#parameter-catalogue}

| ID | Nom | Type sur le fil | Défaut | Porteur |
| ---: | --- | --- | --- | --- |
| `0x00` | `original_destination_connection_id` | CID (≤ 20 o) | absent | Serveur uniquement |
| `0x01` | `max_idle_timeout` | varint ms | `0` (désactivé) | Les deux |
| `0x02` | `stateless_reset_token` | 16 octets | absent | Serveur uniquement |
| `0x03` | `max_udp_payload_size` | varint | `65527` | Les deux (≥ `1200`) |
| `0x04` | `initial_max_data` | varint | `0` | Les deux |
| `0x05` | `initial_max_stream_data_bidi_local` | varint | `0` | Les deux |
| `0x06` | `initial_max_stream_data_bidi_remote` | varint | `0` | Les deux |
| `0x07` | `initial_max_stream_data_uni` | varint | `0` | Les deux |
| `0x08` | `initial_max_streams_bidi` | varint | `0` | Les deux (≤ `2⁶⁰`) |
| `0x09` | `initial_max_streams_uni` | varint | `0` | Les deux (≤ `2⁶⁰`) |
| `0x0A` | `ack_delay_exponent` | varint `UInt8` | `3` | Les deux (≤ `20`) |
| `0x0B` | `max_ack_delay` | varint ms | `25` | Les deux (`< 16384`) |
| `0x0C` | `disable_active_migration` | indicateur | absent | Les deux |
| `0x0D` | `preferred_address` | enregistrement composite | absent | Serveur uniquement |
| `0x0E` | `active_connection_id_limit` | varint | `2` | Les deux (≥ `2`) |
| `0x0F` | `initial_source_connection_id` | CID | requis | Les deux |
| `0x10` | `retry_source_connection_id` | CID | absent | Serveur uniquement après Retry |
| `0x20` | `max_datagram_frame_size` | varint | absent | Les deux (RFC 9221) |
| `0x2AB2` | `grease_quic_bit` | indicateur | absent | Les deux (RFC 9287) |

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

Les champs ont une portée restreinte à `core.net.quic` ; les appelants externes
construisent des instances via `defaults()`, `client_defaults()`,
`server_defaults()` ou `decode(...)`.

## Validation des bornes RFC 9000 §18.2 {#rfc-9000-18-2-bounds-validation}

`TransportParams.bounds_ok(&self) -> Bool` vérifie toutes les limites normatives :

```text
initial_max_streams_bidi   <= 2^60   (MAX_STREAMS_LIMIT)
initial_max_streams_uni    <= 2^60
ack_delay_exponent         <= 20     (MAX_ACK_DELAY_EXPONENT)
max_ack_delay_ms           <  16384  (valeur maximale acceptée : 16383 ms)
active_connection_id_limit >= 2      (MIN_ACTIVE_CID_LIMIT)
max_udp_payload_size       >= 1200   (MIN_MAX_UDP_PAYLOAD_SIZE)
```

`decode` vérifie `bounds_ok()` avant de renvoyer `Result.Ok(params)` et impose
une hygiène stricte sur le fil :

- Les identifiants de paramètres dupliqués (y compris les identifiants
  inconnus) sont rejetés avec `TpError.InvalidValue` ; une occurrence unique
  d'un identifiant inconnu est ignorée conformément à la RFC 9000 §18.1.
- Les longueurs déclarées dépassant la fin du tampon renvoient
  `TpError.Truncated`.
- Les varints mal formés renvoient `TpError.VarintFailure` ; les longueurs
  fixes/indicateurs invalides ou les octets en queue à l'intérieur d'une valeur
  varint renvoient `TpError.InvalidLength`.

## Exemples d'encodage sur le fil {#wire-encoding-examples}

Les paramètres scalaires s'encodent en trois varints (`id`, `length`, `value`) :

```text
0x01 0x01 0x00           // max_idle_timeout = 0
0x03 0x02 0x44 0xB0      // max_udp_payload_size = 1200 (0x4000 | 0x04B0)
0x04 0x01 0x05           // initial_max_data = 5
```

Les paramètres indicateurs s'encodent avec un octet de longueur nul :

```text
0x0C 0x00                // disable_active_migration
0x6A 0xB2 0x00           // grease_quic_bit (ID 0x2AB2 en varint de 2 octets)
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

Une adresse IPv4 ou IPv6 entièrement nulle indique que cette famille n'est pas
proposée.

## Exemple d'encodage / décodage {#encode-decode-example}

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

## Voir aussi {#see-also}

- [Vue d'ensemble de `core.net.quic`](/fr/docs/stdlib/net/quic/) — carte des modules et statut.
- [Extensions TLS 1.3](/fr/docs/stdlib/net/tls/extensions) — extension ID `57` transportant les paramètres de transport encodés.
