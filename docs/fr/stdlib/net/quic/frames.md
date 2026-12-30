---
sidebar_position: 2
title: Trames QUIC (RFC 9000 §19)
description: Disposition filaire exacte à l’octet près et classification de chaque type de trame QUIC dans core.net.quic.frame.
status: partial
status_detail: "core.net.quic.frame, core.net.quic.ack_ranges et core.net.quic.connection_sm.stream_assembler disposent d’une couverture partielle de conformité sous l’interpréteur aux côtés de la suite parapluie core-tests/net/quic ; le codec complet de charge utile et la parité AOT native restent suivis séparément."
locale: "fr"
canonicalId: "stdlib/net/quic/frames"
canonicalSha256: "0572cceb6dfc0607"
slug: "/fr/docs/stdlib/net/quic/frames"
---

# Trames QUIC — RFC 9000 §19 {#quic-frames-rfc-9000-19}

Chaque paquet QUIC transporte une suite de trames. Le codec de trames réside dans `core.net.quic.frame` et expose un unique type somme `QuicFrame` à 24 variantes. Le nombre de variantes diffère du nombre de codes de type RFC parce que plusieurs codes filaires partagent une variante (`AckFrame` couvre `0x02`/`0x03`, `StreamFrame` couvre `0x08`–`0x0F`, `Datagram` couvre `0x30`/`0x31`) tandis que des notions directionnelles se scindent en variantes distinctes (`MaxStreamsBidi`/`MaxStreamsUni`, `StreamsBlockedBidi`/`StreamsBlockedUni`, `ConnectionCloseTransport`/`ConnectionCloseApplication`).

Chaque trame est sérialisée sous la forme :

```text
Type (QUIC varint) || [frame-specific fields]
```

`encode_frame(&QuicFrame, &mut List<Byte>) -> Int`, `decode_frame(&[Byte], Int) -> Result<(QuicFrame, Int), FrameError>` et `decode_all_frames(&[Byte]) -> Result<List<QuicFrame>, FrameError>` assurent la sérialisation et l’analyse. Les échecs de décodage renvoient `FrameError` (`Truncated`, `InvalidType(UInt64)`, `InvalidValue(Text)` ou `VarintFailure`).

## Démarrage rapide {#quick-start}

Encodez et décodez en aller-retour une trame `MAX_DATA` RFC 9000 en pur Verum :

```verum
mount core.net.quic.frame.{QuicFrame, encode_frame, decode_frame};

fn main() {
    let f = QuicFrame.MaxData(1_048_576_u64);
    let mut wire: List<Byte> = [];
    encode_frame(&f, &mut wire);
    let (decoded, next_pos) = decode_frame(wire.as_slice(), 0).unwrap();
    assert_eq(next_pos, wire.len());
    match decoded {
        QuicFrame.MaxData(limit) => assert_eq(limit, 1_048_576_u64),
        _ => panic("expected MaxData frame"),
    }
    print(f"quic frame ok: {wire.len()} bytes\n");
}
```

## Catalogue des trames {#frame-catalogue}

| Type | Nom | Sollicite ACK | Sondage | Spécification |
| ---: | --- | :---: | :---: | --- |
| `0x00` | `PADDING` | — | Oui | RFC 9000 §19.1 |
| `0x01` | `PING` | Oui | — | RFC 9000 §19.2 |
| `0x02`/`0x03` | `ACK` / `ACK_ECN` | — | — | RFC 9000 §19.3 |
| `0x04` | `RESET_STREAM` | Oui | — | RFC 9000 §19.4 |
| `0x05` | `STOP_SENDING` | Oui | — | RFC 9000 §19.5 |
| `0x06` | `CRYPTO` | Oui | — | RFC 9000 §19.6 |
| `0x07` | `NEW_TOKEN` | Oui | — | RFC 9000 §19.7 |
| `0x08`–`0x0F` | `STREAM` (8 combinaisons d’indicateurs) | Oui | — | RFC 9000 §19.8 |
| `0x10` | `MAX_DATA` | Oui | — | RFC 9000 §19.9 |
| `0x11` | `MAX_STREAM_DATA` | Oui | — | RFC 9000 §19.10 |
| `0x12`/`0x13` | `MAX_STREAMS` (bidi/uni) | Oui | — | RFC 9000 §19.11 |
| `0x14` | `DATA_BLOCKED` | Oui | — | RFC 9000 §19.12 |
| `0x15` | `STREAM_DATA_BLOCKED` | Oui | — | RFC 9000 §19.13 |
| `0x16`/`0x17` | `STREAMS_BLOCKED` (bidi/uni) | Oui | — | RFC 9000 §19.14 |
| `0x18` | `NEW_CONNECTION_ID` | Oui | Oui | RFC 9000 §19.15 |
| `0x19` | `RETIRE_CONNECTION_ID` | Oui | — | RFC 9000 §19.16 |
| `0x1A` | `PATH_CHALLENGE` | Oui | Oui | RFC 9000 §19.17 |
| `0x1B` | `PATH_RESPONSE` | Oui | Oui | RFC 9000 §19.18 |
| `0x1C` | `CONNECTION_CLOSE` (transport) | — | — | RFC 9000 §19.19 |
| `0x1D` | `CONNECTION_CLOSE` (application) | — | — | RFC 9000 §19.19 |
| `0x1E` | `HANDSHAKE_DONE` | Oui | — | RFC 9000 §19.20 |
| `0x30`/`0x31` | `DATAGRAM` (sans longueur / avec longueur) | Oui | — | RFC 9221 |

`QuicFrame` expose trois prédicats : `is_ack_eliciting()` (déclenche l’obligation d’ACK du pair dans `max_ack_delay`), `is_probing()` (autorise la transmission sur des chemins non validés selon RFC 9000 §9.1) et `is_flow_controlled()` (`true` uniquement pour `StreamFrame`).

## Encodage d’entier à longueur variable {#variable-length-integer-encoding}

Chaque champ de trame marqué `(i)` dans la RFC 9000 est un entier à longueur variable QUIC (§16). Les deux bits de poids fort du premier octet sélectionnent la largeur encodée en octets :

| Préfixe | Longueur | Plage de valeurs |
| :---: | :---: | --- |
| `00` | 1 octet | `0 ..= 63` |
| `01` | 2 octets | `0 ..= 16,383` |
| `10` | 4 octets | `0 ..= 2³⁰ − 1` |
| `11` | 8 octets | `0 ..= 2⁶² − 1` |

Le codec réside dans `core.encoding.varint` (`quic_encode`, `quic_encode_into`, `quic_decode`) :

```verum
mount core.collections.List;
mount core.encoding.varint.{quic_decode};

fn decode_rfc9000_varints() {
    // RFC 9000 §A.1 : 0x25 -> 37
    let b1: List<Byte> = [0x25_u8];
    let (v1, _) = quic_decode(b1.as_slice(), 0).unwrap();
    assert_eq(v1, 37_u64);

    // 0x7b 0xbd -> 15_293
    let b2: List<Byte> = [0x7B_u8, 0xBD_u8];
    let (v2, _) = quic_decode(b2.as_slice(), 0).unwrap();
    assert_eq(v2, 15_293_u64);

    // 0xc2 0x19 0x7c 0x5e 0xff 0x14 0xe8 0x8c -> 151_288_809_941_952_652
    let b8: List<Byte> = [
        0xC2_u8, 0x19_u8, 0x7C_u8, 0x5E_u8,
        0xFF_u8, 0x14_u8, 0xE8_u8, 0x8C_u8,
    ];
    let (v8, _) = quic_decode(b8.as_slice(), 0).unwrap();
    assert_eq(v8, 151_288_809_941_952_652_u64);
}
```

## Octet de type de trame `STREAM` {#stream-frame-type-byte}

`STREAM` (§19.8) compacte trois bits d’indicateurs dans les bits de poids faible de l’octet de type :

```text
Type = 0b00001OLF where
  O = OFF bit (offset field present)
  L = LEN bit (length field present)
  F = FIN bit (final frame on this stream)
```

`encode_frame` positionne toujours `L` (afin que les trames puissent être fusionnées en toute sûreté dans un paquet), positionne `O` ssi `offset > 0` et positionne `F` selon `fin` :

| Type | Condition |
| :---: | --- |
| `0x0A` | `offset == 0`, `fin == false` |
| `0x0B` | `offset == 0`, `fin == true` |
| `0x0E` | `offset > 0`, `fin == false` |
| `0x0F` | `offset > 0`, `fin == true` |

Les formes filaires `0x08`, `0x09`, `0x0C` et `0x0D` (`LEN` à zéro — la trame s’étend jusqu’à la fin du paquet) sont acceptées par `decode_frame`.

Dans `core.net.quic.connection_sm.stream_assembler`, `assemble_stream_frames` (associé à `AssemblyBudget.from_caps`) impute la taille complète de la trame encodée sur la capacité du paquet et la fenêtre de congestion tout en n’imputant que les octets applicatifs nouvellement émis sur le crédit de contrôle de flux de la connexion. Un flux fermé peut émettre une trame `FIN` vide lorsque son en-tête tient, même avec un crédit de données nul.

## Disposition de la trame `ACK` {#ack-frame-layout}

```text
ACK Frame {
    Type (i) = 0x02..0x03,
    Largest Acknowledged (i),
    ACK Delay (i),
    ACK Range Count (i),
    First ACK Range (i),       // length of first range
    ACK Range (..) ... ,       // (gap, range_length) pairs
    [ECN Counts (..)],         // three varints when Type == 0x03
}
```

Les plages sont ordonnées par numéro de paquet décroissant avec `prev.smallest = curr.largest + gap + 2` (§19.3.1). `AckRanges` (`core.net.quic.ack_ranges`) maintient des intervalles disjoints strictement décroissants avec un écart ≥ 2 à chaque appel `insert_pn` (vérifié via `is_valid()`).

## `CONNECTION_CLOSE` {#connectionclose}

Deux octets de type distincts distinguent les fermetures au niveau du transport et au niveau applicatif (RFC 9000 §19.19) :

```text
Transport (0x1C):   type(i) || error_code(i) || frame_type(i) || reason_len(i) || reason_bytes
Application (0x1D): type(i) || error_code(i) || reason_len(i) || reason_bytes
```

Aucune des deux variantes ne sollicite d’ACK (§13.2.1). `core.net.quic.error.TransportErrorCode` définit les 17 codes d’erreur de transport enregistrés (`0x00` à `0x10`) ainsi que `CRYPTO_ERROR_BASE = 0x0100` pour relayer les alertes TLS.

## `DATAGRAM` (RFC 9221) {#datagram-rfc-9221}

```text
0x30: type || data                 (consomme le reste du paquet)
0x31: type || length(i) || data    (longueur explicite, fusionnable en sûreté)
```

La prise en charge par le pair est annoncée via le paramètre de transport `max_datagram_frame_size` (`0x20`).

## Voir aussi {#see-also}

- [Aperçu de `core.net.quic`](/fr/docs/stdlib/net/quic/) — carte des modules et statut de conformité.
- [Paquets QUIC](/fr/docs/stdlib/net/quic/packets) — comment les trames encodées sont enveloppées et protégées.
- [Récupération QUIC](/fr/docs/stdlib/net/quic/recovery) — `AckRanges` et gestion par la détection de perte des trames sollicitant un ACK.
