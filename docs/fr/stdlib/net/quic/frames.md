---
sidebar_position: 2
title: Trames QUIC (RFC 9000 §19)
description: "Disposition fil exacte à l’octet près et classification de chaque type de trame QUIC dans core.net.quic.frame."
locale: "fr"
canonicalId: "stdlib/net/quic/frames"
canonicalSha256: "9d927c0af3db9d76"
slug: "/fr/docs/stdlib/net/quic/frames"
---

# Trames QUIC — RFC 9000 §19 {#quic-frames-rfc-9000-19}

Chaque paquet QUIC transporte une séquence de trames. La couche trame réside
dans `core.net.quic.frame` et expose un unique type somme `QuicFrame` comptant
24 variantes (`core/net/quic/frame.vr:169`). Ce nombre ne correspond pas au
nombre de codes de type de la RFC : plusieurs codes partagent une même variante
(`AckFrame` couvre 0x02/0x03) et plusieurs variantes scindent un même concept
(`MaxStreamsBidi` / `MaxStreamsUni`, `ConnectionCloseTransport` /
`ConnectionCloseApplication`). La dernière est `Datagram`, issue de la RFC 9221.
Chaque trame est sérialisée sous la forme :

```
Type (varint QUIC) || [champs spécifiques à la trame]
```

## Catalogue des trames {#frame-catalogue}

| Type | Nom | Sollicitant un ACK | Sondage | Module | KAT |
|-----:|-----|:------------------:|:-------:|--------|-----|
| 0x00 | `PADDING` | — | ✓ | §19.1 | [`misc_frames_kat`](#references) |
| 0x01 | `PING` | ✓ | — | §19.2 | [`misc_frames_kat`](#references) |
| 0x02/03 | `ACK` / `ACK_ECN` | — | — | §19.3 | [`ack_frame_encode_kat`](#references), [`ack_frame_large_values_kat`](#references) |
| 0x04 | `RESET_STREAM` | ✓ | — | §19.4 | [`misc_frames_kat`](#references) |
| 0x05 | `STOP_SENDING` | ✓ | — | §19.5 | [`misc_frames_kat`](#references) |
| 0x06 | `CRYPTO` | ✓ | — | §19.6 | [`crypto_stream_frame_encode_kat`](#references) |
| 0x07 | `NEW_TOKEN` | ✓ | — | §19.7 | [`misc_frames_kat`](#references), [`new_token_datagram_surface`](#references) |
| 0x08–0x0F | `STREAM` (8 combinaisons d’indicateurs) | ✓ | — | §19.8 | [`crypto_stream_frame_encode_kat`](#references), [`stream_frame_large_varint_kat`](#references) |
| 0x10 | `MAX_DATA` | ✓ | — | §19.9 | [`flow_control_frames_kat`](#references) |
| 0x11 | `MAX_STREAM_DATA` | ✓ | — | §19.10 | [`flow_control_frames_kat`](#references) |
| 0x12/13 | `MAX_STREAMS` (bidi/uni) | ✓ | — | §19.11 | [`flow_control_frames_kat`](#references) |
| 0x14 | `DATA_BLOCKED` | ✓ | — | §19.12 | [`flow_control_frames_kat`](#references) |
| 0x15 | `STREAM_DATA_BLOCKED` | ✓ | — | §19.13 | [`flow_control_frames_kat`](#references) |
| 0x16/17 | `STREAMS_BLOCKED` (bidi/uni) | ✓ | — | §19.14 | [`flow_control_frames_kat`](#references) |
| 0x18 | `NEW_CONNECTION_ID` | ✓ | ✓ | §19.15 | [`new_retire_cid_frame_kat`](#references) |
| 0x19 | `RETIRE_CONNECTION_ID` | ✓ | — | §19.16 | [`new_retire_cid_frame_kat`](#references) |
| 0x1A | `PATH_CHALLENGE` | ✓ | ✓ | §19.17 | [`misc_frames_kat`](#references) |
| 0x1B | `PATH_RESPONSE` | ✓ | ✓ | §19.18 | [`misc_frames_kat`](#references) |
| 0x1C | `CONNECTION_CLOSE` (transport) | — | — | §19.19 | [`connection_close_datagram_kat`](#references) |
| 0x1D | `CONNECTION_CLOSE` (app) | — | — | §19.20 | [`connection_close_datagram_kat`](#references) |
| 0x1E | `HANDSHAKE_DONE` | ✓ | — | §19.21 | [`misc_frames_kat`](#references) |
| 0x30/31 | `DATAGRAM` (sans longueur / avec longueur) | ✓ | — | RFC 9221 | [`connection_close_datagram_kat`](#references) |

La colonne « Sollicitant un ACK » détermine si le pair doit envoyer un ACK
dans le délai `max_ack_delay`. « Sondage » identifie les trames qui PEUVENT
circuler sur un chemin qui n’a pas encore été validé (RFC 9000 §9.1). Ces deux
attributs sont des prédicats publics sur `QuicFrame` :
`QuicFrame.is_ack_eliciting()` et `QuicFrame.is_probing()`
(`core/net/quic/frame.vr:205`, `:216`).

## Encodage des entiers à longueur variable {#variable-length-integer-encoding}

Chaque champ de trame annoté `(i)` dans la RFC 9000 est un varint QUIC (§16).
Les 2 bits de poids fort du premier octet encodent la longueur totale :

| Préfixe | Longueur | Plage de valeurs |
|:-------:|:--------:|------------------|
| `00` | 1 octet | 0 ..= 63 |
| `01` | 2 octets | 0 ..= 16 383 |
| `10` | 4 octets | 0 ..= 2³⁰ − 1 |
| `11` | 8 octets | 0 ..= 2⁶² − 1 |

La primitive réside dans `core.encoding.varint` sous les noms `quic_encode` /
`quic_decode`. Chaque exemple traité de la RFC 9000 §A.1 est vérifié à l’octet
près dans [`varint_examples_errors_kat`](#references) :

```verum
mount core.encoding.varint.{quic_decode};

// RFC 9000 §A.1 : 0x25 → 37
let (v, _) = quic_decode(&[0x25_u8], 0).unwrap();
assert(v == 37_u64);

// 0x7b 0xbd → 15293
let (v, _) = quic_decode(&[0x7B_u8, 0xBD_u8], 0).unwrap();
assert(v == 15_293_u64);

// 0xc2 0x19 0x7c 0x5e 0xff 0x14 0xe8 0x8c → 151_288_809_941_952_652
let wire: List<Byte> = [
    0xC2_u8, 0x19_u8, 0x7C_u8, 0x5E_u8,
    0xFF_u8, 0x14_u8, 0xE8_u8, 0x8C_u8,
];
let (v, _) = quic_decode(wire.as_slice(), 0).unwrap();
assert(v == 151_288_809_941_952_652_u64);
```

## Octet de type de la trame STREAM {#stream-frame-type-byte}

`STREAM` (§19.8) encode trois bits d’indicateur directement dans l’octet de
type :

```
Type = 0b00001OLF   où
  O = bit OFF (champ offset présent)
  L = bit LEN (champ length présent)
  F = bit FIN (trame finale sur ce flux)
```

`core.net.quic.frame.encode_frame` positionne toujours `L`, positionne `O` si
et seulement si `offset > 0`, et positionne `F` selon le champ `fin` de la
trame. Les valeurs d’octet de type résultantes sont :

| Type | Condition |
|:----:|-----------|
| 0x0A | offset = 0, fin = false |
| 0x0B | offset = 0, fin = true |
| 0x0E | offset > 0, fin = false |
| 0x0F | offset > 0, fin = true |

Les valeurs 0x08, 0x09, 0x0C, 0x0D sont valides sur le fil (bit LEN à zéro —
longueur déduite du paquet englobant). warp n’émet que les formes avec `L`
positionné car il coalesce plusieurs trames par paquet.

`assemble_stream_frames` comptabilise l’intégralité de la trame encodée vis-à-vis
de l’espace du paquet et de la fenêtre de congestion. Seuls les nouveaux octets
applicatifs consomment le crédit de contrôle de flux de la connexion. Un flux
fermé peut envoyer un FIN vide lorsque son en-tête tient dans le paquet, même
avec un crédit de données nul. Les nouvelles trames démarrent au prochain
décalage non envoyé. Le curseur renvoyé sélectionne le flux suivant le dernier
qui a émis une trame.

## Disposition de la trame ACK {#ack-frame-layout}

```
ACK Frame {
    Type (i) = 0x02..0x03,
    Largest Acknowledged (i),
    ACK Delay (i),
    ACK Range Count (i),
    First ACK Range (i),       ← longueur de la première plage
    ACK Range (..) ... ,       ← paires (gap, range_length)
    [ECN Counts (..)],         ← trois varints lorsque type = 0x03
}
```

Les plages sont stockées par ordre décroissant de PN. L’écart entre la plage `i`
et la plage `i+1` satisfait `prev.smallest = curr.largest + gap + 2` (§19.3.1).
La queue `ECN Counts` est présente si et seulement si Type = 0x03 et transporte
trois varints pour les compteurs ECT(0), ECT(1) et CE.

`AckRanges` est un `List<AckRange>` muni d’un type de raffinement pour lequel la
couche SMT prouve que toute séquence d’appels à `insert_pn` préserve la
non-superposition + la décroissance stricte + un écart ≥ 2 (théorème V3).

## CONNECTION_CLOSE {#connectionclose}

Deux octets de type distincts encodent les erreurs au niveau transport vs au
niveau applicatif (§19.19 / §19.20) :

```
Transport (0x1C):  type(i) | error_code(i) | frame_type(i) | reason_len(i) | reason_bytes
Application (0x1D): type(i) | error_code(i) | reason_len(i) | reason_bytes
```

Le champ `frame_type` sur les variantes transport identifie la trame source à
l’origine de l’erreur (0 = générique). Aucune des deux variantes ne sollicite
d’ACK (§13.2.1) — le pair NE DOIT PAS acquitter un `CONNECTION_CLOSE`.
`core.net.quic.error.TransportErrorCode` répertorie les 17 erreurs de transport
enregistrées ainsi que la plage `CRYPTO_ERROR_BASE = 0x0100` utilisée pour le
relais d’alertes TLS.

## DATAGRAM (RFC 9221) {#datagram-rfc-9221}

Deux octets de type distinguent les datagrammes sans longueur des datagrammes
préfixés par leur longueur :

```
0x30: type | data (consomme le reste du paquet)
0x31: type | length(i) | data
```

Utilisez la forme avec longueur lorsque le datagramme n’est pas la dernière
trame du paquet ; la forme sans longueur est plus légère mais doit être
terminale. `max_datagram_frame_size` (paramètre de transport 0x20) annonce la
prise en charge par le pair.

## Références {#references}

Fichiers KAT, tous validés au contrôle de types :

- `vcs/specs/L2-standard/net/quic/ack_frame_encode_kat.vr`
- `vcs/specs/L2-standard/net/quic/ack_frame_large_values_kat.vr`
- `vcs/specs/L2-standard/net/quic/crypto_stream_frame_encode_kat.vr`
- `vcs/specs/L2-standard/net/quic/stream_frame_large_varint_kat.vr`
- `vcs/specs/L2-standard/net/quic/flow_control_frames_kat.vr`
- `vcs/specs/L2-standard/net/quic/misc_frames_kat.vr`
- `vcs/specs/L2-standard/net/quic/new_retire_cid_frame_kat.vr`
- `vcs/specs/L2-standard/net/quic/connection_close_datagram_kat.vr`
- `vcs/specs/L2-standard/net/quic/new_token_datagram_surface.vr`
- `vcs/specs/L2-standard/net/quic/varint_kat.vr`
- `vcs/specs/L2-standard/net/quic/varint_examples_errors_kat.vr`
- `vcs/specs/L2-standard/net/quic/frame_type_codepoints.vr`
