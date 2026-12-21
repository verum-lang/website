---
sidebar_position: 2
title: Trames QUIC (RFC 9000 §19)
description: "Disposition fil exacte à l’octet près et classification de chaque type de trame QUIC dans core.net.quic.frame."
locale: "fr"
canonicalId: "stdlib/net/quic/frames"
canonicalSha256: "52b2e5475d33ba7b"
slug: "/fr/docs/stdlib/net/quic/frames"
---

# Trames QUIC — RFC 9000 §19 {#quic-frames-rfc-9000-19}

Chaque paquet QUIC transporte une suite de trames. La couche trames réside
dans `core.net.quic.frame` (`core/net/quic/frame.vr`) et expose un unique type
somme `QuicFrame` à 24 variantes. Ce nombre diffère du nombre de codes de type
RFC parce que certains codes partagent une même variante (`AckFrame` couvre
`0x02`/`0x03`, `StreamFrame` couvre `0x08`–`0x0F`, `Datagram` couvre
`0x30`/`0x31`) tandis que certains concepts sont séparés en deux variantes
(`MaxStreamsBidi` / `MaxStreamsUni`, `StreamsBlockedBidi` /
`StreamsBlockedUni`, `ConnectionCloseTransport` /
`ConnectionCloseApplication`). La dernière variante est `Datagram`, issue de
RFC 9221. Chaque trame est sérialisée sous la forme :

```
Type (QUIC varint) || [frame-specific fields]
```

`encode_frame(&QuicFrame, &mut List<Byte>) -> Int`,
`decode_frame(&[Byte], Int) -> Result<(QuicFrame, Int), FrameError>` et
`decode_all_frames(&[Byte]) -> Result<List<QuicFrame>, FrameError>` assurent
la sérialisation et l'analyse ; les erreurs de décodage renvoient `FrameError`
(`Truncated`, `InvalidType(UInt64)`, `InvalidValue(Text)` ou `VarintFailure`).

## Catalogue des trames {#frame-catalogue}

| Type | Nom | Sollicite ACK | Sondage | Section | KAT |
|-----:|------|:---:|:---:|--------|-----|
| 0x00 | `PADDING` | — | ✓ | §19.1 | [`misc_frames_kat`](#references) |
| 0x01 | `PING` | ✓ | — | §19.2 | [`misc_frames_kat`](#references) |
| 0x02/03 | `ACK` / `ACK_ECN` | — | — | §19.3 | [`ack_frame_encode_kat`](#references), [`ack_frame_large_values_kat`](#references) |
| 0x04 | `RESET_STREAM` | ✓ | — | §19.4 | [`misc_frames_kat`](#references) |
| 0x05 | `STOP_SENDING` | ✓ | — | §19.5 | [`misc_frames_kat`](#references) |
| 0x06 | `CRYPTO` | ✓ | — | §19.6 | [`crypto_stream_frame_encode_kat`](#references) |
| 0x07 | `NEW_TOKEN` | ✓ | — | §19.7 | [`misc_frames_kat`](#references), [`new_token_datagram_surface`](#references) |
| 0x08–0x0F | `STREAM` (8 combinaisons de drapeaux) | ✓ | — | §19.8 | [`crypto_stream_frame_encode_kat`](#references), [`stream_frame_large_varint_kat`](#references) |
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
| 0x1D | `CONNECTION_CLOSE` (application) | — | — | §19.20 | [`connection_close_datagram_kat`](#references) |
| 0x1E | `HANDSHAKE_DONE` | ✓ | — | §19.21 | [`misc_frames_kat`](#references) |
| 0x30/31 | `DATAGRAM` (sans/avec longueur) | ✓ | — | RFC 9221 | [`connection_close_datagram_kat`](#references) |

La colonne « Sollicite ACK » indique si le pair doit émettre un ACK dans le
délai `max_ack_delay`. « Sondage » repère les trames qui PEUVENT transiter sur
un chemin non encore validé (RFC 9000 §9.1). `QuicFrame` expose trois
prédicats publics dans `core/net/quic/frame.vr` : `is_ack_eliciting()`,
`is_probing()` et `is_flow_controlled()` (`true` uniquement pour
`StreamFrame`).

## Encodage d’entiers de longueur variable {#variable-length-integer-encoding}

Chaque champ marqué `(i)` dans RFC 9000 est un varint QUIC (§16). Les 2 bits
de poids fort du premier octet codent la longueur totale :

| Préfixe | Longueur | Plage de valeurs |
|:------:|:------:|-------------|
| `00` | 1 octet | 0 ..= 63 |
| `01` | 2 octets | 0 ..= 16 383 |
| `10` | 4 octets | 0 ..= 2³⁰ − 1 |
| `11` | 8 octets | 0 ..= 2⁶² − 1 |

La primitive réside dans `core.encoding.varint` sous les noms `quic_encode`,
`quic_encode_into` et `quic_decode`. Tous les exemples de RFC 9000 §A.1 sont
couverts par [`varint_examples_errors_kat`](#references) :

```verum
mount core.collections.List;
mount core.encoding.varint.{quic_decode};

// RFC 9000 §A.1: 0x25 → 37
let b1: List<Byte> = [0x25_u8];
let (v1, _) = quic_decode(b1.as_slice(), 0).unwrap();
assert(v1 == 37_u64);

// 0x7b 0xbd → 15_293
let b2: List<Byte> = [0x7B_u8, 0xBD_u8];
let (v2, _) = quic_decode(b2.as_slice(), 0).unwrap();
assert(v2 == 15_293_u64);

// 0xc2 0x19 0x7c 0x5e 0xff 0x14 0xe8 0x8c → 151_288_809_941_952_652
let b8: List<Byte> = [
    0xC2_u8, 0x19_u8, 0x7C_u8, 0x5E_u8,
    0xFF_u8, 0x14_u8, 0xE8_u8, 0x8C_u8,
];
let (v8, _) = quic_decode(b8.as_slice(), 0).unwrap();
assert(v8 == 151_288_809_941_952_652_u64);
```

## Octet de type de trame STREAM {#stream-frame-type-byte}

`STREAM` (§19.8) encode trois bits de drapeau directement dans l'octet de type :

```
Type = 0b00001OLF   où
  O = bit OFF (champ offset présent)
  L = bit LEN (champ length présent)
  F = bit FIN (dernière trame de ce flux)
```

`core.net.quic.frame.encode_frame` positionne toujours `L`, positionne `O` si
et seulement si `offset > 0`, et positionne `F` selon le champ `fin` de la
trame. Les valeurs d'octet de type produites sont :

| Type | Condition |
|:----:|-----------|
| 0x0A | offset = 0, fin = false |
| 0x0B | offset = 0, fin = true |
| 0x0E | offset > 0, fin = false |
| 0x0F | offset > 0, fin = true |

Les valeurs `0x08`, `0x09`, `0x0C` et `0x0D` sont valides sur le fil (bit
`LEN` à zéro — longueur déduite du paquet englobant) et acceptées par
`decode_frame`. `encode_frame` n'émet que les formes avec `L` positionné afin
de pouvoir regrouper plusieurs trames par paquet.

Dans `core.net.quic.connection_sm.stream_assembler`, `assemble_stream_frames`
(associé à `AssemblyBudget.from_caps`) décompte la trame encodée complète sur
l'espace disponible du paquet et la fenêtre de congestion. Seuls les nouveaux
octets applicatifs consomment le crédit de contrôle de flux de la connexion.
Un flux fermé peut émettre un `FIN` vide dès que son en-tête tient, même avec
un crédit de données nul. Les nouvelles trames démarrent au prochain décalage
non envoyé, et le curseur retourné pointe sur le flux suivant le dernier ayant
émis une trame.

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

Les plages sont stockées par ordre décroissant de PN. L'écart entre la plage
`i` et la plage `i + 1` vérifie `prev.smallest = curr.largest + gap + 2`
(§19.3.1). Le bloc `ECN Counts` est présent si et seulement si Type = `0x03`
et porte trois varints pour les compteurs ECT(0), ECT(1) et CE.

`AckRanges` (`core.net.quic.ack_ranges`) encapsule `List<AckRange>` afin que
chaque appel à `insert_pn` préserve des intervalles disjoints, strictement
décroissants et séparés d'au moins 2 (vérifié à l'exécution par `is_valid()`,
les étapes d'ordre par paires, de singleton et de fusion adjacente étant
vérifiées formellement via `verum verify` dans `v3_ackranges_theorem.vr`).

## CONNECTION_CLOSE {#connectionclose}

Deux octets de type distincts distinguent les erreurs de transport et
d'application (§19.19 / §19.20) :

```
Transport (0x1C):   type(i) | error_code(i) | frame_type(i) | reason_len(i) | reason_bytes
Application (0x1D): type(i) | error_code(i) | reason_len(i) | reason_bytes
```

Le champ `frame_type` des variantes transport identifie la trame à l'origine
de l'erreur (`0` = générique). Aucune des deux variantes ne sollicite d'ACK
(§13.2.1) — le pair NE DOIT PAS acquitter un `CONNECTION_CLOSE`.
`core.net.quic.error.TransportErrorCode` recense les 17 erreurs de transport
enregistrées (`0x00` à `0x10`) plus `CRYPTO_ERROR_BASE = 0x0100` utilisé pour
relayer les alertes TLS.

## DATAGRAM (RFC 9221) {#datagram-rfc-9221}

Deux octets de type distinguent les datagrammes sans longueur et avec préfixe
de longueur :

```
0x30: type | data (consomme le reste du paquet)
0x31: type | length(i) | data
```

Utilisez la forme avec longueur (`with_length: true`) lorsque le datagramme
n'est pas la dernière trame du paquet ; la forme sans longueur est plus légère
mais doit être terminale. `max_datagram_frame_size` (paramètre de transport
`0x20`) annonce la prise en charge côté pair.

## Références {#references}

Fichiers KAT et spécifications de référence :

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
