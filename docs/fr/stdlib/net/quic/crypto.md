---
sidebar_position: 4
title: Cryptographie QUIC (RFC 9001)
description: "Dérivation du secret Initial, chiffrement/déchiffrement AEAD par paquet, protection d’en-tête, balise d’intégrité Retry et mise à jour de clé."
locale: "fr"
canonicalId: "stdlib/net/quic/crypto"
canonicalSha256: "ad9376a46c3df12e"
slug: "/fr/docs/stdlib/net/quic/crypto"
---

# Cryptographie QUIC — RFC 9001 {#quic-cryptography-rfc-9001}

La hiérarchie de clés QUIC v1 dérive des clés distinctes pour chaque sens de
trafic. Les opérations sur les paquets acceptent une valeur opaque
`QuicSpaceKeys`.

## Dérivation du secret Initial (§5.2) {#initial-secret-derivation-5-2}

Le CID de destination du client initialise la hiérarchie de clés Initial :

```
initial_salt = 0x38762cf7f55934b34d179ae6a4c80cadccbb7f0a

initial_secret          = HKDF-Extract(initial_salt, client_dst_cid)
client_initial_secret   = HKDF-Expand-Label(initial_secret, "client in", "", 32)
server_initial_secret   = HKDF-Expand-Label(initial_secret, "server in", "", 32)

client_key / server_key = HKDF-Expand-Label(role_secret, "quic key", "", 16)
client_iv  / server_iv  = HKDF-Expand-Label(role_secret, "quic iv",  "", 12)
client_hp  / server_hp  = HKDF-Expand-Label(role_secret, "quic hp",  "", 16)
```

Vecteur à réponse connue RFC 9001 §A.1 pour le DCID client `0x8394c8f03e515708` :

| Sortie | Attendu |
|--------|---------|
| `client_initial_secret` | `c00cf151ca5be075ed0ebfb5c80323c4 2d6b7db67881289af4008f1f6c357aea` |
| `client_initial_key` | `1f369613dd76d5467730efcbe3b1a22d` |
| `client_initial_iv` | `fa044b2f42a3fd3b46fb255c` |
| `client_initial_hp` | `9f50449e04a0e810283a1e9933adedd2` |

`derive_initial_secrets(dcid)` accepte l’identifiant de connexion de
destination d’origine issu de l’Initial du client. Appelez
`client_packet_keys()` sur son résultat pour les paquets envoyés par le client,
ou `server_packet_keys()` pour les paquets envoyés par le serveur. Les deux
méthodes renvoient `Result<QuicSpaceKeys, QuicKeyError>`.

Voir [`rfc9001_initial_secret_kat`](#references) et
[`initial_salt_label_kat`](#references).

## AEAD par paquet (§5.3) {#per-packet-aead-5-3}

La connexion utilise AES-128-GCM pour les paquets Initial. Pour le trafic de
négociation et d’application, `derive_space_keys(secret, suite)` prend un
`TrafficSecret` TLS et son `AeadKind` négocié. Elle prend en charge AES-128-GCM,
AES-256-GCM et ChaCha20-Poly1305. Les autres suites renvoient
`QuicKeyError.UnsupportedAlgorithm`.

Après chaque paquet reçu, la pompe de connexion installe les éventuelles clés
Handshake rendues disponibles par TLS avant d’ouvrir le paquet suivant dans le
même datagramme. Le client envoie avec le secret de trafic de négociation
client et le serveur envoie avec le secret de trafic de négociation serveur.

```
nonce       = iv XOR pad_left_64(packet_number, 12 bytes)
aad         = plaintext header bytes (up through PN field)
ciphertext  = AEAD_seal(key, nonce, aad, payload)
tag         = last 16 bytes of ciphertext
```

Le compteur de séquence est strictement croissant de manière monotone — chaque
`seal` / `open` réussi incrémente exactement de un le compteur `next-PN` de
l’espace (théorème V8, [`v8_aead_seq_theorem`](#references)). Le franchissement
des frontières entre espaces de numéros de paquet ne les lie pas entre eux :
Initial, Handshake et Application sont indépendants (théorème V4,
[`v4_pn_monotonic_theorem`](#references)).

## Protection d’en-tête (§5.4) {#header-protection-5-4}

Après avoir scellé la charge utile, QUIC protège le premier octet et les octets
du numéro de paquet avec un masque dérivé de l’échantillon de texte chiffré :

```
sample = ciphertext[offset_of_PN_start + 4 ..= offset_of_PN_start + 19]   (16 octets)
mask   = 5 premiers octets de :
           * AES-128-ECB / AES-256-ECB(hp_key, sample) — suite AES-128 / AES-256
           * ChaCha20(hp_key, counter = u32_le(sample[0..4]),
                              nonce   = sample[4..16],
                              zeros)                  — suite ChaCha20
```

Bits appliqués :

- **Premier octet :** les 4 bits de poids faible (en-tête long) ou les 5 bits de
  poids faible (en-tête court) subissent un XOR avec `mask[0]`.
- **Octets du numéro de paquet :** chaque octet du champ PN subit un XOR avec
  `mask[1 + i]`.

La variante de clé HP est encodée comme `HpKey.AesEcb128([Byte;16])`,
`HpKey.AesEcb256([Byte;32])` ou `HpKey.ChaCha20Block([Byte;32])` — construite
au moment de la dérivation des clés en fonction de la famille AEAD.

API :

```verum
mount core.net.quic.crypto.header_protection.{
    HpKey, HpMask, compute_hp_mask, apply_hp_mask,
};

let mask: HpMask = compute_hp_mask(&hp_key, &sample);
apply_hp_mask(&mut wire, /* is_long */ true, pn_offset, pn_len, &mask);
```

KAT :

- [`hp_mask_aes_roundtrip`](#references) — masques AES-128 / AES-256
  déterministes + application inverse par XOR + bridage du premier octet (0x0F
  long, 0x1F court).
- [`rfc9001_chacha20_hp_kat`](#references) — dérivation HP ChaCha20.

## Balise d’intégrité Retry (§5.8) {#retry-integrity-tag-5-8}

Le paquet Retry ne transporte aucune charge utile chiffrée ; ses 16 derniers
octets authentifient l’ensemble de l’en-tête Retry ainsi que le DCID
d’origine :

```
pseudo_packet  = len(odcid) || odcid || retry_packet_without_tag
integrity_tag  = AEAD_AES_128_GCM_tag(
                   key    = RETRY_INTEGRITY_KEY_V1,
                   nonce  = RETRY_INTEGRITY_NONCE_V1,
                   aad    = pseudo_packet,
                   plain  = [])
```

Constantes fixes :

```
RETRY_INTEGRITY_KEY_V1   = 0xbe0c690b9f66575a1d766b54e368c84e
RETRY_INTEGRITY_NONCE_V1 = 0x461599d35d632bf2239825bb
```

Passez l’ID de destination d’origine préfixé par sa longueur et les octets Retry
reçus précédant la balise en une seule tranche à
`compute_retry_integrity_tag(pseudo)`, qui renvoie directement la balise
`[Byte; 16]`. `verify_retry_integrity_tag(pseudo, &wire_tag)` renvoie `Bool`
après vérification de la balise de 16 octets.

Au niveau de la connexion (`core.net.quic.connection_sm.retry`), appelez
`accept_retry(wire, original_dcid, client_scid)` avec l’intégralité du paquet
reçu. Elle renvoie `Result<RetryAcceptOutcome, RetryError>`, vérifie l’ID de
destination et authentifie les octets de l’en-tête d’origine, y compris les
quatre bits de poids faible du premier octet. En cas de succès, `into_parts()`
renvoie `(ConnectionId, List<Byte>, QuicSpaceKeys, QuicSpaceKeys)` — l’ID source
du serveur, le jeton Retry, les clés d’écriture du client et les clés d’écriture
du serveur. Utilisez cet ID comme destination pour l’Initial suivant. Les
handles de clés opaques prennent en charge la protection des paquets QUIC dans
leurs sens respectifs. [RFC 9001 Annexe A.4](https://www.rfc-editor.org/rfc/rfc9001#appendix-A.4)

## Mise à jour de clé (§6) {#key-update-6}

La RFC 9001 §6 effectue la rotation des clés de trafic 1-RTT via la chaîne de
secrets de trafic applicatif TLS 1.3 :

```
current_secret_N+1 = HKDF-Expand-Label(current_secret_N, "quic ku", "", Hash.len)
key_N+1            = HKDF-Expand-Label(current_secret_N+1, "quic key", "", key_len)
iv_N+1             = HKDF-Expand-Label(current_secret_N+1, "quic iv",  "", 12)
```

`rotate_space_keys(secret, current_keys)` (`core.net.quic.connection_sm.keys`)
renvoie `Result<(TrafficSecret, QuicSpaceKeys), QuicKeyError>` contenant le
secret de trafic directionnel, la clé de paquet et l’IV suivants. Les clés de
paquet renvoyées conservent la clé de protection d’en-tête. Le bit Key Phase
d’un en-tête court distingue les générations successives. L’expéditeur peut
initier une autre mise à jour après qu’un ACK a confirmé un paquet de la
génération courante.
[RFC 9001 §6](https://www.rfc-editor.org/rfc/rfc9001.html#section-6)

## Réassemblage du flux CRYPTO {#crypto-stream-reassembly}

Chaque niveau de chiffrement possède un `CryptoStream` distinct dans
`core.net.quic.connection_sm.handshake_driver`. Sa méthode
`insert(offset, bytes)` renvoie un résultat. Elle met en tampon les plages hors
ordre, fusionne les plages adjacentes et accepte les retransmissions identiques.
Un chevauchement conflictuel dans le tampon et les décalages dépassant la limite
de flux sur 62 bits renvoient `TlsError.IllegalParameter`. Les octets situés
sous le curseur de lecture ont déjà été remis. `drain_readable()` renvoie le
préfixe contigu, et `reserve_outbound(n)` réserve une plage vérifiée pour les
octets sortants.

Le pilote de négociation attend l’en-tête et le corps complets du message de
négociation TLS avant de faire avancer l’état TLS. `completion()` emprunte le
résultat terminé de la négociation client ou serveur. La pompe dérive les clés
d’envoi et de réception applicatives selon le rôle du point d’extrémité.

## Références {#references}

- `vcs/specs/L2-standard/net/kat/rfc9001_client_initial.vr`
- `vcs/specs/L2-standard/net/kat/rfc9001_server_initial.vr`
- `vcs/specs/L2-standard/net/quic/initial_salt_label_kat.vr`
- `vcs/specs/L2-standard/net/quic/rfc9001_initial_secret_kat.vr`
- `vcs/specs/L2-standard/net/quic/rfc9001_retry_integrity_kat.vr`
- `vcs/specs/L2-standard/net/quic/rfc9001_chacha20_hp_kat.vr`
- `vcs/specs/L2-standard/net/quic/hp_mask_aes_roundtrip.vr`
- `vcs/specs/L2-standard/net/quic/retry_constants_surface.vr`
- `vcs/specs/L2-standard/net/quic/key_update_actions.vr`
- `vcs/specs/L2-standard/net/quic/key_update_limits.vr`
- `vcs/specs/L2-standard/net/quic/key_update_typecheck.vr`
- `vcs/specs/L2-standard/net/tls13/v2_key_update_theorem.vr`
- `vcs/specs/L2-standard/net/tls13/v8_aead_seq_theorem.vr`
- `vcs/specs/L2-standard/net/quic/v4_pn_monotonic_theorem.vr`
