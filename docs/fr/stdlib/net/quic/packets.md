---
sidebar_position: 3
title: Paquets QUIC (RFC 9000 §17)
description: "Dispositions des paquets à en-tête long et court, négociation de version, Retry, codage des numéros de paquet et pipeline protégé de construction et de réception."
status: partial
status_detail: "Les codecs d’en-tête de paquet, le regroupement et les pipelines TX/RX/Retry disposent d’une couverture partielle de conformité sous l’interpréteur dans core-tests/net/quic/packet et core-tests/net/quic/connection_sm/{tx, rx, coalesce, retry} ; la parité AOT native est suivie séparément."
locale: "fr"
canonicalId: "stdlib/net/quic/packets"
canonicalSha256: "40f566b52b8d963b"
slug: "/fr/docs/stdlib/net/quic/packets"
---

# Paquets QUIC — RFC 9000 §17 {#quic-packets-rfc-9000-17}

Le codec des paquets en clair réside dans `core.net.quic.packet` et expose le type somme `Packet` (`Long(LongPacket)`, `Short(ShortHeader)`, `VersionNegotiation { .. }`) ainsi que `parse_long`, `parse_short`, `encode_packet_number_len` et `decode_packet_number` (tous les champs de `LongHeader`, `LongBody`, `LongPacket`, `ShortHeader` et `Packet.VersionNegotiation` sont privés à `core.net.quic.packet`). Les pipelines protégés TX, RX, de regroupement (*coalescing*) et Retry combinant le scellement AEAD et la protection d’en-tête résident dans `core.net.quic.connection_sm.{tx, rx, coalesce, retry}`.

## Démarrage rapide {#quick-start}

```verum
mount core.net.quic.version.{is_supported, is_greased};
mount core.net.quic.packet.{
    Packet, parse_long, encode_packet_number_len, decode_packet_number,
};

fn main() {
    // Vérifie la prise en charge de QUIC v1 et la détection des versions GREASE RFC 8701.
    assert(is_supported(0x00000001_u32));
    assert(is_greased(0x0A1A2A3A_u32));

    // Tronque le numéro de paquet 0x0001_0005 avec largest_acked = 0x0001_0000.
    let (truncated, pn_bytes) = encode_packet_number_len(65541_u64, Maybe.Some(65536_u64));
    let recovered = decode_packet_number(65536_u64, truncated, (pn_bytes as UInt32) * 8_u32);
    assert_eq(recovered, 65541_u64);

    // Décode un paquet Initial en clair (PN sur 1 octet, DCID de 4 octets, SCID et jeton vides).
    let raw: [Byte; 17] = [
        0xC0_u8,
        0x00_u8, 0x00_u8, 0x00_u8, 0x01_u8,
        0x04_u8, 0xAA_u8, 0xBB_u8, 0xCC_u8, 0xDD_u8,
        0x00_u8, 0x00_u8, 0x04_u8, 0x02_u8,
        0x01_u8, 0x02_u8, 0x03_u8,
    ];
    let packet = parse_long(&raw[..]).unwrap();
    assert(packet is Packet.Long(_));
    print(f"quic packet decode ok: pn={recovered}\n");
}
```

## Paquets à en-tête long (§17.2) {#long-header-packets-17-2}

```text
+-+-+-+-+-+-+-+-+
|1|1|T T|R R|P P|    // form(1) | fixed(1) | type(2) | reserved(2) | pn_len-1(2)
+-+-+-+-+-+-+-+-+
|     Version (32)   |
+--------------------+
| DCID Length (8)    |
| DCID (0..160)      |
| SCID Length (8)    |
| SCID (0..160)      |
+--------------------+
| [Initial uniquement] |
|   Token Length (i) |
|   Token (..)       |
+--------------------+
| Length (i)         |  // octets PN + charge utile + étiquette AEAD de 16 octets
| Packet Number (1..4) |
| Payload (..)       |
+--------------------+
```

Les bits de type long `TT` sélectionnent `LongPacketType` :

| Bits de type | Sous-type | Premier octet (après protection d’en-tête) |
| :---: | --- | --- |
| `00` | `Initial` | `0xC0 \| (pn_len - 1)` |
| `01` | `ZeroRtt` | `0xD0 \| (pn_len - 1)` |
| `10` | `Handshake` | `0xE0 \| (pn_len - 1)` |
| `11` | `Retry` | `0xF0` (pas de numéro de paquet) |

Selon la RFC 9000 §17.2, les bits réservés `RR` doivent valoir `0` après le retrait de la protection d’en-tête (`TransportErrorCode.PROTOCOL_VIOLATION` si des bits sont non nuls ; la validation des bits réservés et du bit fixe après retrait de la protection d’en-tête n’est pas encore appliquée automatiquement dans `packet.vr` / `rx.vr`).

### Initial, Handshake et 0-RTT (§17.2.2–§17.2.4) {#initial-handshake-and-0-rtt-17-2-2-17-2-4}

Les paquets Initial transportent les premières trames `CRYPTO` et `ACK` ainsi qu’un jeton Retry ou `NEW_TOKEN` optionnel. Exemple de disposition en clair pour un paquet Initial à jeton vide avec un DCID de 4 octets :

```text
0xC0                                       // premier octet, pn_len = 1
0x00 0x00 0x00 0x01                        // VERSION_1
0x04 0xAA 0xBB 0xCC 0xDD                   // DCID de 4 octets
0x00                                       // SCID vide
0x00                                       // longueur de jeton vide
0x04                                       // Length = 4 (1 PN + 3 charge utile)
0x02                                       // packet_number = 2
0x01 0x02 0x03                             // charge utile
```

Les paquets Handshake et 0-RTT utilisent la même disposition d’en-tête sans les champs Token, en ne différant que par les bits de type et les clés de chiffrement.

### Retry (§17.2.5) {#retry-17-2-5}

Un paquet Retry QUIC v1 transporte le SCID choisi par le serveur, un jeton Retry opaque et une étiquette d’intégrité `AEAD_AES_128_GCM` de 16 octets calculée avec la clé et le nonce fixes de la RFC 9001 §5.8 (`core.net.quic.crypto.retry`) :

```text
0xF0..0xFF                                 // premier octet, type = 11 (Retry)
0x00 0x00 0x00 0x01                        // VERSION_1
[DCID length + DCID]
[SCID length + SCID]
[Retry Token (variable)]
[Integrity Tag (16 octets)]
```

Utilisez `core.net.quic.connection_sm.retry.build_server_retry` côté serveur et `accept_retry` côté client ; `accept_retry` vérifie l’étiquette et dérive de nouvelles clés Initial à partir du SCID Retry du serveur ([RFC 9001 §5.2](https://www.rfc-editor.org/rfc/rfc9001#section-5.2)).

### Négociation de version (§17.2.1) {#version-negotiation-17-2-1}

Lorsque `Version == 0x00000000` (`VERSION_NEGOTIATION`), `parse_long` décode un paquet Version Negotiation contenant une liste de versions prises en charge sur 4 octets. `core.net.quic.version` définit `VERSION_1` (`0x00000001`), `VERSION_2` (`0x6B3343CF`, RFC 9369) et `VERSION_NEGOTIATION` (`0x00000000`). `is_supported(v)` accepte `VERSION_1` ; `is_greased(v)` correspond aux valeurs GREASE RFC 8701 de la forme `0x?A?A?A?A`.

## Paquets à en-tête court (§17.3) {#short-header-packets-17-3}

Les paquets 1-RTT omettent la longueur du DCID sur le réseau (connue d’après la longueur du CID local) :

```text
+-+-+-+-+-+-+-+-+
|0|1|S|R R|K|P P|    // form(0) | fixed(1) | spin | reserved(2) | key_phase | pn_len-1(2)
+-+-+-+-+-+-+-+-+
| Destination CID (dcid_len octets)     |
| Packet Number (1..4 octets)           |
| Payload (..)                          |
```

- Bit 7 (`form`) = `0` ; Bit 6 (`fixed`) = `1` (requis sauf si le bit GREASE a été négocié).
- Bit 5 (`spin`) = bit de rotation de latence RFC 9000 §17.4.
- Bits 4–3 (`reserved`) = doivent valoir `0` après protection d’en-tête.
- Bit 2 (`key_phase`) = bascule à chaque rotation de clés RFC 9001 §6.
- Bits 1–0 (`pn_len - 1`) = 1, 2, 3 ou 4 octets de numéro de paquet.

La protection d’en-tête masque les 5 bits de poids faible du premier octet ainsi que les octets du numéro de paquet, laissant observables les bits `form`, `fixed` et `spin`.

## Codage des numéros de paquet (§17.1) {#packet-number-encoding-17-1}

Les numéros de paquet sont des entiers sur 62 bits tronqués à 1–4 octets sur le réseau. `encode_packet_number_len(pn: UInt64, largest_acked: Maybe<UInt64>) -> (UInt32, UInt8)` choisit le plus court codage sans ambiguïté :

```text
range_of_interest = 2 * (pn - largest_acked)
pn_nbits = floor(log2(range_of_interest)) + 1   // RFC 9000 §A.2
pn_len   = (pn_nbits + 7) / 8
```

`decode_packet_number(largest_pn, truncated_pn, pn_nbits)` reconstitue le numéro de paquet complet conformément à la RFC 9000 §A.3.

## Pipelines protégés TX, regroupement et RX {#protected-tx-coalescing-and-rx-pipelines}

```text
frames: List<QuicFrame>
  -> encode_frame pour chaque trame
  -> construction de l'en-tête en clair (premier octet, version, CID, [jeton], longueur, PN)
  -> scellement AEAD seal(key, nonce = iv XOR pn, aad = header, payload)
  -> application du masque de protection d'en-tête à partir de sample = wire[pn_offset + 4 .. pn_offset + 20]
  -> datagramme filaire
```

- **TX (`core.net.quic.connection_sm.tx`) :** `LongPacketInput.new` et `ShortPacketInput.new` empruntent les CID, les trames et les `QuicSpaceKeys` directionnelles, puis passent à `build_long_packet` ou `build_short_packet`. Les charges utiles courtes (telles qu’un PN sur 1 octet suivi d’un `PING` sur 1 octet) sont automatiquement complétées par `encode_frames` à au moins `4 - pn_len` octets afin que l’échantillon de protection d’en-tête de 16 octets soit disponible sans ajouter manuellement de `PADDING`. Les numéros de paquet `>= 2⁶²` échouent avec `TxError.InvalidPacketNumber` ; passer `LongPacketType.Retry` renvoie `TxError.InvalidLongPacketType`.
- **Regroupement (`core.net.quic.connection_sm.coalesce`) :** passez les entrées `CoalescedPacket.{initial, zero_rtt, handshake, one_rtt}` dans `CoalescePlan.new(version, dcid, scid, packets, pad_to)` et appelez `assemble(&plan)`. Au plus un paquet à en-tête court peut apparaître, et uniquement en dernier (`CoalesceError.MultipleShortHeaders` / `CoalesceError.ShortHeaderNotLast`). `pad_to` fixe la longueur minimale du datagramme jusqu’à `MAX_PLPMTU` en ajoutant du `PADDING` à l’intérieur de la charge utile authentifiée du dernier paquet (un plan vide avec `pad_to` non nul renvoie `CoalesceError.InvalidDatagramSize`).
- **RX (`core.net.quic.connection_sm.rx`) :** `parse_long_packet` et `parse_short_packet` renvoient `Result<InboundPacket, RxError>`. `InboundPacket.consumed()` indique les octets réseau consommés pour toutes les variantes ; `InboundLongPacket` et `InboundShortPacket` exposent `packet_number()` et `payload()`. Les échecs de vérification d’étiquette renvoient `RxError.AeadFailure`.

## Voir aussi {#see-also}

- [Vue d’ensemble de `core.net.quic`](/fr/docs/stdlib/net/quic/) — carte des modules et statut de conformité.
- [Trames QUIC](/fr/docs/stdlib/net/quic/frames) — encodage des trames de charge utile.
- [Cryptographie QUIC](/fr/docs/stdlib/net/quic/crypto) — clés AEAD, protection d’en-tête et étiquette Retry.
