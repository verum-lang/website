---
sidebar_position: 3
title: Paquets QUIC (RFC 9000 §17)
description: "Dispositions des paquets à en-tête long et court, négociation de version, Retry et pipeline d’analyse/construction."
locale: "fr"
canonicalId: "stdlib/net/quic/packets"
canonicalSha256: "edebf42889a2bdb9"
slug: "/fr/docs/stdlib/net/quic/packets"
---

# Paquets QUIC — RFC 9000 §17 {#quic-packets-rfc-9000-17}

La couche paquets en clair est `core.net.quic.packet`. Elle expose un type
somme `Packet` à trois variantes — `Long(LongPacket)`, `Short(ShortHeader)`,
`VersionNegotiation { dcid, scid, versions }` — ainsi que les codecs d'en-tête
et de numéros de paquet en clair (`parse_long`, `parse_short`,
`encode_packet_number_len`, `decode_packet_number`). Les pipelines protégés de
construction, réception, regroupement et Retry combinant scellement AEAD et
protection d'en-tête résident dans
`core.net.quic.connection_sm.{tx, rx, coalesce, retry}`.

## Paquets à en-tête long (§17.2) {#long-header-packets-17-2}

```
+-+-+-+-+-+-+-+-+
|1|1|T T|R R|P P|    ← premier octet : long(1) | fixed(1) | type(2) | reserved(2) | pn_len-1(2)
+-+-+-+-+-+-+-+-+
|     Version (32)   |
+-------------------+
| DCID Length (8)    |
| DCID (0..160)      |
| SCID Length (8)    |
| SCID (0..160)      |
+-------------------+
| [Initial only]     |
|   Token Length (i) |
|   Token (..)       |
+-------------------+
| Length (i)         |  ← couvre octets PN + charge utile + étiquette AEAD de 16 octets
| Packet Number (1..4) |
| Payload (..)         |
+-------------------+
```

Les bits de type long `TT` sélectionnent le sous-type (`LongPacketType`) :

| Bits de type | Sous-type | Premier octet (après HP) |
|:---------:|---------|----------------------|
| `00` | Initial | `0xC0 \| pn_len−1` |
| `01` | 0-RTT | `0xD0 \| pn_len−1` |
| `10` | Handshake | `0xE0 \| pn_len−1` |
| `11` | Retry | `0xF0` (sans PN) |

Les bits réservés `RR` DOIVENT valoir 0 après retrait de la protection
d'en-tête ; s'ils sont à 1, le récepteur DOIT fermer la connexion avec
`TransportErrorCode.PROTOCOL_VIOLATION`.

### Paquet Initial (§17.2.2) {#initial-packet-17-2-2}

Les paquets Initial transportent la première trame `CRYPTO` de la poignée de
main (`ClientHello` / `ServerHello`) ainsi que les ACK. Le champ Token renvoie
un jeton Retry du serveur (après un Retry) ou un jeton `NEW_TOKEN` (sur les
connexions reprises) ; il est vide sinon.

Disposition sur le fil d'un Initial sans jeton avec DCID minimal :

```
0xC0                                       ← premier octet, pn_len=1
0x00 0x00 0x00 0x01                        ← VERSION_1
0x04 0xAA 0xBB 0xCC 0xDD                   ← DCID de 4 octets
0x00                                       ← SCID vide
0x00                                       ← longueur de jeton vide
0x04                                       ← Length = 4 (1 PN + 3 charge utile)
0x02                                       ← packet_number = 2
0x01 0x02 0x03                             ← charge utile
```

[`initial_handshake_parse_kat`](#references) teste exactement cette
disposition, une variante avec jeton de 4 octets (`"tokn"`) et le rejet des
jetons tronqués.

### Handshake et 0-RTT (§17.2.3 / §17.2.4) {#handshake-and-0-rtt-17-2-3-17-2-4}

Identiques à Initial sans les champs Token ; seuls les bits de type changent.
Les paquets Handshake sont chiffrés avec les clés AEAD de phase de négociation
dérivées de `handshake_secret` ; 0-RTT utilise les clés de données anticipées
dérivées lors de la reprise.

### Retry (§17.2.5) {#retry-17-2-5}

Un Retry QUIC v1 transporte l'identifiant de connexion source choisi par le
serveur, un jeton et une étiquette d'intégrité de 16 octets. L'identifiant de
destination reprend l'identifiant source du client issu de son paquet Initial.

```
0xF0–0xFF                                  ← premier octet, type=11 (Retry)
0x00 0x00 0x00 0x01                        ← VERSION_1
[longueur DCID + DCID]
[longueur SCID + SCID]
[Jeton Retry (variable)]
[Étiquette d'intégrité (16 octets fixes)]
```

L'étiquette est calculée par `AEAD_AES_128_GCM` avec la clé et le nonce fixes
de RFC 9001 §5.8 (`core.net.quic.crypto.retry`) :

```
RETRY_INTEGRITY_KEY_V1   = 0xbe0c690b9f66575a1d766b54e368c84e
RETRY_INTEGRITY_NONCE_V1 = 0x461599d35d632bf2239825bb
```

L'AAD est l'identifiant de destination d'origine préfixé par sa longueur,
suivi de tous les octets reçus du Retry précédant l'étiquette. Pour construire
un Retry côté serveur, passez la version, l'identifiant de destination
d'origine, l'identifiant source client, l'identifiant source Retry du serveur
et le jeton à `build_server_retry` dans `core.net.quic.connection_sm.retry`.
Côté client, `accept_retry` vérifie l'étiquette d'intégrité et dérive les
clés de protection des paquets Initial suivants en prenant l'identifiant
source Retry du serveur comme matériel d'entrée HKDF.
[RFC 9001 §5.2](https://www.rfc-editor.org/rfc/rfc9001#section-5.2)

### Négociation de version (§17.2.1) {#version-negotiation-17-2-1}

Forme particulière du premier octet — un champ Version = `0x00000000`
(`VERSION_NEGOTIATION`) sélectionne la branche VN quels que soient les bits de
type. Le corps est une liste de versions prises en charge de 4 octets :

```
[premier octet : quelconque]
0x00 0x00 0x00 0x00                        ← version = 0 → sentinelle VN
[longueur DCID + DCID]
[longueur SCID + SCID]
[Versions prises en charge : 4 octets chacune, N ≥ 1]
```

`parse_long` aiguille vers l'analyse VN dès qu'il observe `version == 0`.
`core.net.quic.version` définit `VERSION_1` (`0x00000001`), `VERSION_2`
(`0x6B3343CF`, RFC 9369) et `VERSION_NEGOTIATION` (`0x00000000`).
`is_supported(v)` accepte actuellement `VERSION_1` ; `VERSION_2` est défini
pour l'analyse de négociation de version. `is_greased(v)` reconnaît les
versions GREASE conformes à RFC 8701 suivant le motif `0x?A?A?A?A` (chaque
octet a pour quartet bas `0xA` — par ex. `0xAABAAAAA`). Voir
[`version_greased_predicate`](#references) et
[`retry_vn_parse_kat`](#references).

## Paquets à en-tête court (§17.3) {#short-header-packets-17-3}

Les paquets 1-RTT utilisent un en-tête compact où la longueur du DCID *ne
figure pas sur le fil* — le récepteur la connaît grâce au contexte d'émission
des CID.

```
+-+-+-+-+-+-+-+-+
|0|1|S|R R|K|P P|    ← form(0) | fixed(1) | spin | reserved(2) | key_phase | pn_len-1(2)
+-+-+-+-+-+-+-+-+
| Destination CID (dcid_len bytes)      |
| Packet Number (1..4 bytes)            |
| Payload (..)                           |
```

Sémantique des bits :

- **Bit 7 (form)** = 0 pour un en-tête court.
- **Bit 6 (fixed)** = 1 ; reçu à 0 sans négociation GREASE, le récepteur DOIT
  fermer avec `TransportErrorCode.PROTOCOL_VIOLATION`.
- **Bit 5 (spin)** — bit spin de latence RFC 9000 §17.4 ; signal passif
  optionnel de RTT.
- **Bits 4-3 (reserved)** — DOIVENT valoir 0 après retrait de HP.
- **Bit 2 (key phase)** — signal de rotation de clé RFC 9001 §6 (bascule à
  chaque rotation).
- **Bits 1-0 (pn_len-1)** — `00`→1o, `01`→2o, `10`→3o, `11`→4o.

La protection d'en-tête masque les bits 0–4 (5 bits bas) et les octets PN ;
les bits 5–7 (spin / fixed / form) restent visibles. Voir
[`short_header_fields`](#references) et
[`short_header_parse_roundtrip`](#references).

## Encodage du numéro de paquet (§17.1) {#packet-number-encoding-17-1}

Les numéros de paquet sont des valeurs complètes sur 62 bits, mais leur forme
sur le fil est tronquée à 1–4 octets selon les bits de drapeau.
`encode_packet_number_len(pn: UInt64, largest_acked: Maybe<UInt64>) -> (UInt32, UInt8)`
choisit la largeur minimale garantissant l'absence d'ambiguïté :

```
range_of_interest = 2 × (pn - largest_acked)
pn_nbits = ceil(log2(range_of_interest))
pn_len = (pn_nbits + 7) / 8
```

Le décodeur inverse ce procédé via `decode_packet_number(largest_pn,
truncated_pn, pn_nbits)` selon l'algorithme standard de récupération par
fenêtre (RFC 9000 §A.3). Voir [`pn_encoding_kat`](#references).

## Pipeline de construction {#build-pipeline}

```
frames: List<QuicFrame>
  → encode_frame pour chaque trame (→ octets de charge utile)
  → construire l'en-tête (premier octet | version | CIDs | [jeton] | longueur | pn)
  → AEAD-seal(aead_key, nonce = iv XOR pn, aad = header, payload)
  → appliquer le masque HP depuis sample = wire[pn_offset+4..pn_offset+20]
  → datagramme fil
```

Les constructeurs de paquets de `core.net.quic.connection_sm.tx` acceptent des
entrées empruntées. `LongPacketInput.new` prend le type de paquet long, la
version, les identifiants de connexion destination et source, le jeton, le
numéro de paquet, le plus grand numéro acquitté, les trames et les clés
directionnelles (`QuicSpaceKeys`). `ShortPacketInput.new` prend l'identifiant
de destination, le bit spin, la phase de clé, le numéro de paquet, le plus
grand numéro acquitté, les trames et les clés directionnelles. Passez l'entrée
à `build_long_packet` ou `build_short_packet`. Par exemple, un numéro de
paquet d'un octet et un `PING` d'un octet nécessitent deux octets de `PADDING`
afin de disposer de l'échantillon de protection d'en-tête de 16 octets
commençant 4 octets après le début du champ PN. Les numéros de paquet doivent
être inférieurs à 2⁶² (`TxError.InvalidPacketNumber`), et
`LongPacketType.Retry` est rejeté avec `TxError.InvalidLongPacketType` car les
paquets Retry utilisent leur propre format d'étiquette d'intégrité.

[`build_long_packet_integration_kat`](#references) exécute tout le pipeline
avec les clés Initial de RFC 9001 §A.1 et vérifie les invariants structurels
post-HP (bits form/fixed, version big-endian, DCID préservé, expansion AEAD
bornée). [`build_short_packet_integration_kat`](#references) est l'analogue
1-RTT.

Pour regrouper des paquets, utilisez `core.net.quic.connection_sm.coalesce` :
passez une liste de valeurs `CoalescedPacket.initial`, `.zero_rtt`,
`.handshake` ou `.one_rtt` à
`CoalescePlan.new(version, dcid, scid, packets, pad_to)` puis appelez
`assemble(&plan)`. Fournissez le numéro de paquet, le plus grand numéro
acquitté et les clés directionnelles pour chaque espace. Un paquet à en-tête
court peut apparaître au plus une fois, et uniquement en fin de datagramme
(`CoalesceError.MultipleShortHeaders` / `CoalesceError.ShortHeaderNotLast`).

`pad_to` fixe la taille minimale du datagramme en octets (bornée par
`MAX_PLPMTU`). Le dernier paquet porte les trames `PADDING` supplémentaires
dans sa charge utile authentifiée. Le champ Length d'un paquet long inclut ce
bourrage, et le franchissement d'une frontière d'encodage de Length peut
rendre le datagramme légèrement plus grand que le minimum demandé. Un plan
vide produit un datagramme vide lorsque `pad_to` vaut zéro et renvoie
`CoalesceError.InvalidDatagramSize` lorsque `pad_to` est non nul.

Dans `core.net.quic.connection_sm.rx`, `parse_long_packet` et
`parse_short_packet` renvoient `Result<InboundPacket, RxError>`.
`InboundPacket.consumed()` donne le nombre d'octets consommés sur le fil pour
toutes les variantes (y compris `VersionNegotiation`). La correspondance sur
`InboundPacket.Long(packet)` ou `InboundPacket.Short(packet)` extrait un
`InboundLongPacket` ou `InboundShortPacket`, dont `packet_number()` retourne
le numéro reconstruit et `payload()` emprunte les octets de trames
authentifiés. Un échec d'étiquette AEAD renvoie `RxError.AeadFailure`.

## Références {#references}

- `vcs/specs/L2-standard/net/quic/initial_handshake_parse_kat.vr`
- `vcs/specs/L2-standard/net/quic/retry_vn_parse_kat.vr`
- `vcs/specs/L2-standard/net/quic/short_header_fields.vr`
- `vcs/specs/L2-standard/net/quic/short_header_parse_roundtrip.vr`
- `vcs/specs/L2-standard/net/quic/long_packet_type_bits.vr`
- `vcs/specs/L2-standard/net/quic/pn_encoding_kat.vr`
- `vcs/specs/L2-standard/net/quic/build_long_packet_integration_kat.vr`
- `vcs/specs/L2-standard/net/quic/build_short_packet_integration_kat.vr`
- `vcs/specs/L2-standard/net/quic/version_greased_predicate.vr`
- `vcs/specs/L2-standard/net/quic/version_negotiation_parse.vr`
- `vcs/specs/L2-standard/net/quic/rfc9001_retry_integrity_kat.vr`
