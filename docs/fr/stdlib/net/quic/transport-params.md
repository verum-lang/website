---
sidebar_position: 5
title: Paramètres de transport QUIC (RFC 9000 §18)
description: "Disposition sur le fil, catalogue complet des paramètres, théorème de bornes V9 et discipline d’encodage/décodage."
locale: "fr"
canonicalId: "stdlib/net/quic/transport-params"
canonicalSha256: "811f0058c02de8df"
slug: "/fr/docs/stdlib/net/quic/transport-params"
---

# Paramètres de transport QUIC — RFC 9000 §18 {#quic-transport-parameters-rfc-9000-18}

Les paramètres de transport sont échangés au sein de l’extension TLS 1.3
`quic_transport_parameters` (ID 57). Chaque paramètre est structuré ainsi :

```
Transport Parameter {
    Parameter ID (i),
    Parameter Length (i),     ← longueur en octets de la valeur
    Parameter Value (..),
}
```

Les paramètres scalaires encodent leur valeur comme un varint QUIC dans la
zone de valeur ; les paramètres indicateurs ont une valeur de longueur nulle ;
les paramètres complexes (`preferred_address`) transportent une sous-structure.

Une nouvelle connexion applique immédiatement ses limites locales de réception.
Le crédit d’envoi distant démarre à zéro. Après avoir authentifié les paramètres
de transport du pair, appelez `install_peer_parameters(params)` sur
`QuicConnectionSm<Handshaking>` pour installer les limites initiales d’octets
et de flux du pair. Elle renvoie `Result<(), QuicError>`, rejetant un appel
répété ou un ensemble de paramètres qui échoue à la vérification des bornes.

## Catalogue des paramètres {#parameter-catalogue}

| ID | Nom | Type | Par défaut | Porteur |
|----:|-----|------|------------|---------|
| 0x00 | `original_destination_connection_id` | CID (≤ 20 octets) | absent | serveur uniquement |
| 0x01 | `max_idle_timeout` | varint ms | 0 (désactivé) | les deux |
| 0x02 | `stateless_reset_token` | 16 octets | absent | serveur uniquement |
| 0x03 | `max_udp_payload_size` | varint | 65527 | les deux (≥ 1200) |
| 0x04 | `initial_max_data` | varint | 0 | les deux |
| 0x05 | `initial_max_stream_data_bidi_local` | varint | 0 | les deux |
| 0x06 | `initial_max_stream_data_bidi_remote` | varint | 0 | les deux |
| 0x07 | `initial_max_stream_data_uni` | varint | 0 | les deux |
| 0x08 | `initial_max_streams_bidi` | varint | 0 | les deux (≤ 2⁶⁰) |
| 0x09 | `initial_max_streams_uni` | varint | 0 | les deux (≤ 2⁶⁰) |
| 0x0A | `ack_delay_exponent` | varint u8 | 3 | les deux (≤ 20) |
| 0x0B | `max_ack_delay` | varint ms | 25 | les deux (< 16384) |
| 0x0C | `disable_active_migration` | indicateur | absent | les deux |
| 0x0D | `preferred_address` | structure | absent | serveur uniquement |
| 0x0E | `active_connection_id_limit` | varint | 2 | les deux (≥ 2) |
| 0x0F | `initial_source_connection_id` | CID | requis | les deux |
| 0x10 | `retry_source_connection_id` | CID | absent | serveur uniquement après Retry |
| 0x20 | `max_datagram_frame_size` | varint | absent | les deux (RFC 9221) |
| 0x2AB2 | `grease_quic_bit` | indicateur | absent | les deux (RFC 9287) |

Le type est `core.net.quic.transport_params.TransportParams` :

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

`TransportParams.defaults()` renvoie les valeurs par défaut de la RFC 9000 §18.2.
Les champs de l’enregistrement ont une portée limitée à `core.net.quic` ; les
appelants externes construisent des valeurs via `defaults()`, `client_defaults()`,
`server_defaults()` ou `decode(...)`.

## Théorème de bornes (V9) {#bounds-theorem-v9}

`core.net.quic.transport_params.TransportParams.bounds_ok()` impose les
contraintes §18.2 qui DOIVENT être vérifiées pour tout ensemble de paramètres
valide :

```
initial_max_streams_bidi     ≤ 2^60    (MAX_STREAMS_LIMIT)
initial_max_streams_uni      ≤ 2^60
ack_delay_exponent           ≤ 20      (MAX_ACK_DELAY_EXPONENT)
max_ack_delay                < 16384 ms
active_connection_id_limit   ≥ 2       (MIN_ACTIVE_CID_LIMIT)
max_udp_payload_size         ≥ 1200    (MIN_MAX_UDP_PAYLOAD_SIZE)
```

Le décodeur public vérifie ces bornes avant de renvoyer `TransportParams`. Le
plus grand délai d’acquittement accepté est 16383 millisecondes.

Le décodage rejette un ID de paramètre répété, y compris un ID inconnu. Un
paramètre inconnu unique est ignoré. Si la longueur déclarée dépasse les octets
disponibles, le décodage renvoie `TpError.Truncated`. Les varints mal formés
renvoient `TpError.VarintFailure` ; les longueurs fixes ou d’indicateur
incorrectes (ou les octets excédentaires à l’intérieur d’une valeur varint)
renvoient `TpError.InvalidLength` ; les valeurs numériques invalides ou les ID
dupliqués renvoient `TpError.InvalidValue`.

## Encodage sur le fil {#wire-encoding}

Chaque paramètre scalaire est composé de trois varints imbriqués : identifiant,
longueur, valeur. Exemple exact à l’octet près pour un bloc minimal de
paramètres serveur avec `max_idle_timeout=0 ms`, `max_udp_payload_size=1200 B`
et `initial_max_data=5` :

```
0x01 0x01 0x00                ← max_idle_timeout = 0
0x03 0x02 0x44 0xB0           ← max_udp_payload_size = 1200
0x04 0x01 0x05                ← initial_max_data = 5
```

La valeur 1200 octets de `max_udp_payload_size` déborde sur un varint de 2
octets : les 2 bits de poids fort `01` (préfixe 14 bits) + valeur sur 14 bits
0x4B0 → octets sur le fil `0x44 0xB0` (0x4000 | 0x04B0).

Les paramètres à corps vide (`disable_active_migration`, `grease_quic_bit`)
émettent `[id_varint, 0x00]` :

```
0x0C 0x00                     ← disable_active_migration présent
0x6A 0xB2 0x00                ← grease_quic_bit (id 0x2AB2 → varint 2 octets)
```

L’identifiant GREASE `grease_quic_bit` (0x2AB2) s’encode comme un varint QUIC
de 2 octets : les 2 bits de poids fort `01` (préfixe 14 bits) plus la valeur
0x2AB2 → octets sur le fil `0x6A 0xB2`. Voir
[`transport_params_encode_kat`](#references) et
[`rfc9000_transport_params_roundtrip`](#references).

## Adresse préférée {#preferred-address}

Paramètre serveur uniquement 0x0D transportant une indication de migration :

```
PreferredAddress {
    ipv4_addr: [Byte; 4],
    ipv4_port: UInt16,
    ipv6_addr: [Byte; 16],
    ipv6_port: UInt16,
    connection_id: ConnectionId,            ← octet de longueur + octets CID
    stateless_reset_token: [Byte; 16],
}
```

IPv4 ou IPv6 peut être entièrement à zéro, ce qui signifie « non proposé ». La
longueur du CID est un octet unique suivi des octets du CID. Voir
[`preferred_address_roundtrip`](#references).

## API {#api}

`TransportParams.defaults()` construit les valeurs par défaut RFC pour les
paramètres absents. `TransportParams.client_defaults()` et
`TransportParams.server_defaults()` construisent les annonces locales utilisées
par les constructeurs de points d’extrémité, y compris leurs fenêtres de
connexion et par flux. `encode(params: &TransportParams, out: &mut List<Byte>)`
accepte l’un ou l’autre profil ou l’emprunt renvoyé par la méthode
`transport_params()` des options. `decode(buf: &[Byte])` renvoie
`Result<TransportParams, TpError>`.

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

## Références {#references}

- `vcs/specs/L2-standard/net/quic/transport_params_defaults.vr`
- `vcs/specs/L2-standard/net/quic/transport_params_bounds.vr`
- `vcs/specs/L2-standard/net/quic/transport_params_encode_kat.vr`
- `vcs/specs/L2-standard/net/quic/transport_params_optionals_roundtrip.vr`
- `vcs/specs/L2-standard/net/quic/rfc9000_transport_params_roundtrip.vr`
- `vcs/specs/L2-standard/net/quic/preferred_address_roundtrip.vr`
- `vcs/specs/L2-standard/net/quic/v9_transport_params_theorem.vr`
