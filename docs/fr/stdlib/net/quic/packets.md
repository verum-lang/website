---
sidebar_position: 3
title: Paquets QUIC (RFC 9000 §17)
description: "Dispositions des paquets à en-tête long et court, négociation de version, Retry et pipeline d’analyse/construction."
locale: "fr"
canonicalId: "stdlib/net/quic/packets"
canonicalSha256: "e15a4cf96bf42324"
slug: "/fr/docs/stdlib/net/quic/packets"
---

# Paquets QUIC — RFC 9000 §17 {#quic-packets-rfc-9000-17}

La couche paquet est `core.net.quic.packet`. Elle expose une somme `Packet` à
trois variantes — `Long(LongPacket)`, `Short(ShortHeader)`,
`VersionNegotiation { dcid, scid, versions }` — ainsi que les fonctions
d’analyse et de construction situées entre le transport UDP et le décodeur de
trames.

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
| [Initial uniquement] |
|   Token Length (i) |
|   Token (..)       |
+-------------------+
| Length (i)         |  ← couvre octets PN + charge utile + balise AEAD 16 octets
| Packet Number (1..4) |
| Payload (..)         |
+-------------------+
```

Les bits de type long `TT` sélectionnent le sous-type :

| Bits de type | Sous-type | Premier octet (post-HP) |
|:------------:|-----------|-------------------------|
| `00` | Initial | `0xC0 \| pn_len−1` |
| `01` | 0-RTT | `0xD0 \| pn_len−1` |
| `10` | Handshake | `0xE0 \| pn_len−1` |
| `11` | Retry | `0xF0` (pas de PN) |

Les bits réservés `RR` DOIVENT valoir 0 après retrait de la protection
d’en-tête ; s’ils sont positionnés, le récepteur DOIT fermer la connexion avec
PROTOCOL_VIOLATION.

### Paquet Initial (§17.2.2) {#initial-packet-17-2-2}

Les paquets Initial transportent la première trame CRYPTO de la négociation
(ClientHello / ServerHello) ainsi que des ACK. Le champ Token fait écho à un
jeton Retry du serveur (après Retry) ou à un jeton `NEW_TOKEN` (sur les
connexions reprises) ; il est vide sinon.

Disposition sur le fil pour un Initial à DCID minimal et jeton vide :

```
0xC0                                       ← premier octet, pn_len=1
0x00 0x00 0x00 0x01                        ← VERSION_1
0x04 0xAA 0xBB 0xCC 0xDD                   ← DCID de 4 octets
0x00                                       ← SCID vide
0x00                                       ← longueur de jeton vide
0x04                                       ← Length = 4 (1 pn + 3 charge utile)
0x02                                       ← packet_number = 2
0x01 0x02 0x03                             ← charge utile
```

[`initial_handshake_parse_kat`](#references) exerce exactement cette
disposition ainsi qu’une variante à jeton de 4 octets ("tokn") et le rejet de
jeton tronqué.

### Handshake et 0-RTT (§17.2.3 / §17.2.4) {#handshake-and-0-rtt-17-2-3-17-2-4}

Identiques à Initial sans les champs Token. Seuls les bits de type changent.
Les paquets Handshake sont chiffrés avec les clés AEAD de l’étape de
négociation dérivées de `handshake_secret` ; 0-RTT utilise les clés de données
précoces dérivées lors de la reprise.

### Retry (§17.2.5) {#retry-17-2-5}

Un paquet Retry QUIC v1 transporte l’ID de connexion source sélectionné par le
serveur, un jeton et une balise d’intégrité de 16 octets. L’ID de destination
reprend l’ID source du client issu de son paquet Initial.

```
0xF0–0xFF                                  ← premier octet, type=11 (Retry)
0x00 0x00 0x00 0x01                        ← VERSION_1
[DCID length + DCID]
[SCID length + SCID]
[Retry Token (variable)]
[Integrity Tag (16 octets fixes)]
```

La balise est un AEAD_AES_128_GCM avec la clé/nonce fixe de la RFC 9001 §5.8 :

```
RETRY_INTEGRITY_KEY_V1   = 0xbe0c690b9f66575a1d766b54e368c84e
RETRY_INTEGRITY_NONCE_V1 = 0x461599d35d632bf2239825bb
```

L’AAD est l’ID de destination d’origine préfixé par sa longueur suivi de chaque
octet reçu du paquet Retry précédant la balise. Pour construire un paquet, passez
la version, l’ID de destination d’origine, l’ID source du client, l’ID source
Retry du serveur et le jeton à `build_server_retry` dans
`core.net.quic.connection_sm.retry`. L’ID source Retry du serveur sert de
matériau clé d’entrée HKDF pour les clés Initial suivantes.
[RFC 9001 §5.2](https://www.rfc-editor.org/rfc/rfc9001#section-5.2)

### Négociation de version (§17.2.1) {#version-negotiation-17-2-1}

Forme particulière du premier octet — le champ Version = `0x00000000`
sélectionne la branche VN quels que soient les bits de type. Le corps est une
liste de versions prises en charge de 4 octets :

```
[premier octet : quelconque]
0x00 0x00 0x00 0x00                        ← version = 0 → sentinelle VN
[DCID length + DCID]
[SCID length + SCID]
[Supported Versions : 4 octets chacune, N ≥ 1]
```

`parse_long` aiguille vers l’analyse VN lorsqu’il observe `version == 0`.
QUIC v2 RFC 9369 (`0x6B3343CF`) apparaît aux côtés de v1 (`0x00000001`) ainsi
que des versions GREASE conformes à la RFC 8701 (chaque octet a un quartet de
poids faible égal à `0xA` — par ex. `0xAABAAAAA` est conforme au GREASE selon
la spécification). Voir [`version_greased_predicate`](#references) et
[`retry_vn_parse_kat`](#references).

## Paquets à en-tête court (§17.3) {#short-header-packets-17-3}

Les paquets 1-RTT utilisent un en-tête compact dans lequel la longueur du DCID
*ne figure pas sur le fil* — le récepteur la connaît grâce au contexte
d’émission des CID.

```
+-+-+-+-+-+-+-+-+
|0|1|S|R R|K|P P|    ← form(0) | fixed(1) | spin | reserved(2) | key_phase | pn_len-1(2)
+-+-+-+-+-+-+-+-+
| Destination CID (dcid_len octets)     |
| Packet Number (1..4 octets)           |
| Payload (..)                          |
```

Sémantique des bits :

- **Bit 7 (form)** = 0 pour l’en-tête court.
- **Bit 6 (fixed)** = 1 ; s’il est reçu à 0 sans négociation GREASE, le
  récepteur DOIT fermer avec PROTOCOL_VIOLATION.
- **Bit 5 (spin)** — bit de rotation de latence RFC 9000 §17.4 ; signal RTT
  passif facultatif.
- **Bits 4-3 (reserved)** — DOIVENT valoir 0 post-HP.
- **Bit 2 (key phase)** — signal de mise à jour de clé RFC 9001 §6 (bascule à
  chaque rotation).
- **Bits 1-0 (pn_len-1)** — 00→1o, 01→2o, 10→3o, 11→4o.

La protection d’en-tête masque les bits 0-4 (les 5 bits de poids faible) ainsi
que les octets PN ; les bits 5-7 (spin / fixed / form) restent observables. Voir
[`short_header_fields`](#references) et
[`short_header_parse_roundtrip`](#references).

## Encodage du numéro de paquet (§17.1) {#packet-number-encoding-17-1}

Les numéros de paquet sont des valeurs complètes sur 62 bits, mais la forme sur
le fil est tronquée à 1–4 octets selon les bits d’indicateur.
`encode_packet_number_len(pn, largest_acked)` choisit la largeur minimale qui
conserve la forme tronquée non ambiguë :

```
range_of_interest = 2 × (pn - largest_acked)
pn_nbits = ceil(log2(range_of_interest))
pn_len = (pn_nbits + 7) / 8
```

Le décodeur inverse ceci via `decode_packet_number(largest_pn, truncated_pn,
pn_nbits)` à l’aide de l’algorithme standard de récupération par fenêtre
(RFC 9000 §A.3). Voir [`pn_encoding_kat`](#references).

## Pipeline de construction {#build-pipeline}

```
frames: List<QuicFrame>
  → encode_frame pour chacune (→ octets de charge utile)
  → construire l’en-tête (premier octet | version | CIDs | [token] | length | pn)
  → AEAD-seal(aead_key, nonce = iv XOR pn, aad = header, payload)
  → appliquer le masque HP depuis sample = ciphertext[4..20]
  → datagramme sur le fil
```

Les constructeurs de paquets dans `core.net.quic.connection_sm.tx` acceptent des
entrées empruntées. `LongPacketInput.new` prend le type de paquet long, la
version, les identifiants de connexion de destination et source, le jeton, le
numéro de paquet, le plus grand numéro acquitté, les trames et les clés
directionnelles. `ShortPacketInput.new` prend l’ID de destination, le bit spin,
la phase de clé, le numéro de paquet, le plus grand numéro acquitté, les
trames et les clés directionnelles. Passez l’entrée à `build_long_packet` ou
`build_short_packet`. Par exemple, un numéro de paquet d’un octet et un PING
d’un octet nécessitent deux octets PADDING pour fournir l’échantillon de
protection d’en-tête. Les numéros de paquet doivent être inférieurs à 2⁶². Les
paquets Retry utilisent leur propre format de balise d’intégrité.

[`build_long_packet_integration_kat`](#references) pilote l’ensemble du
pipeline avec les clés Initial RFC 9001 §A.1 et vérifie les invariants
structurels post-HP (bits form/fixed, version big-endian, DCID préservé,
expansion AEAD bornée).
[`build_short_packet_integration_kat`](#references) est l’équivalent 1-RTT.

Pour coalescer des paquets, passez une liste de valeurs
`CoalescePacket` (`CoalescedPacket.initial`, `.zero_rtt`, `.handshake` ou
`.one_rtt`) à `CoalescePlan.new(version, dcid, scid, packets, pad_to)` et
appelez `assemble(&plan)`. Fournissez le numéro de paquet, le plus grand numéro
acquitté et les clés directionnelles pour l’espace de numérotation de chaque
paquet. Un paquet à en-tête court peut apparaître une fois, à la fin du
datagramme.

`pad_to` fixe la taille minimale du datagramme en octets. Le dernier paquet
transporte les trames PADDING supplémentaires à l’intérieur de sa charge utile
authentifiée. Le champ Length d’un paquet long inclut ce remplissage, et le
franchissement d’un seuil d’encodage de Length peut rendre le datagramme
légèrement plus grand que le minimum demandé. Un plan vide peut produire un
datagramme vide lorsque `pad_to` vaut zéro.

Les fonctions de réception `parse_long_packet` et `parse_short_packet`
renvoient `InboundPacket`. Sa méthode `consumed()` donne le nombre d’octets sur
le fil dans le paquet, y compris pour un paquet de négociation de version. Pour
les variantes `Long` et `Short`, `packet_number()` renvoie le numéro reconstruit
et `payload()` emprunte les octets authentifiés des trames. Un échec de balise
renvoie `RxError.AeadFailure`.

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
