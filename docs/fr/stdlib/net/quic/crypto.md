---
sidebar_position: 4
title: Cryptographie QUIC (RFC 9001)
description: "Dérivation du secret Initial, scellement et ouverture AEAD par paquet, protection d'en-tête, balise d'intégrité Retry, mise à jour de clé et réassemblage CRYPTO."
status: partial
status_detail: "Les étiquettes cryptographiques QUIC, la dérivation de clés Initial, la protection d'en-tête, la balise d'intégrité Retry, la mise à jour de clé et le réassemblage de flux CRYPTO disposent d'une couverture partielle de conformité sous l'interpréteur dans core-tests/net/quic/{crypto/{labels, initial, header_protection, retry}, key_update, connection_sm/{keys, handshake_driver}} ; core-tests/net/quic/connection_sm/aead reste non vérifié."
locale: "fr"
canonicalId: "stdlib/net/quic/crypto"
canonicalSha256: "4bb4c98c5f3b6c2e"
slug: "/fr/docs/stdlib/net/quic/crypto"
---

# Cryptographie QUIC — RFC 9001 {#quic-cryptography-rfc-9001}

`core.net.quic.crypto` et `core.net.quic.connection_sm.keys` dérivent des clés
distinctes de protection des paquets et de protection d'en-tête pour chaque
niveau de chiffrement et chaque sens de trafic, exposées via le descripteur
opaque `QuicSpaceKeys`.

## Démarrage rapide {#quick-start}

```verum
mount core.net.quic.crypto.initial.{derive_initial_secrets};
mount core.net.quic.crypto.retry.{
    compute_retry_integrity_tag, verify_retry_integrity_tag,
};

fn main() {
    // 1. Dérive les clés Initial client et serveur QUIC v1 à partir du DCID de la RFC 9001 §A.1.
    let dcid: [Byte; 8] = [
        0x83_u8, 0x94_u8, 0xc8_u8, 0xf0_u8,
        0x3e_u8, 0x51_u8, 0x57_u8, 0x08_u8,
    ];
    let secrets = derive_initial_secrets(&dcid[..]).unwrap();
    assert(secrets.client_packet_keys().is_ok());
    assert(secrets.server_packet_keys().is_ok());

    // 2. Calcule et vérifie une balise d'intégrité Retry, puis rejette une altération d'un bit.
    let pseudo: [Byte; 16] = [
        0x08_u8, 0x83_u8, 0x94_u8, 0xc8_u8, 0xf0_u8, 0x3e_u8, 0x51_u8, 0x57_u8,
        0x08_u8, 0xf0_u8, 0x00_u8, 0x00_u8, 0x00_u8, 0x01_u8, 0x00_u8, 0x00_u8,
    ];
    let tag = compute_retry_integrity_tag(&pseudo[..]);
    assert(verify_retry_integrity_tag(&pseudo[..], &tag));

    let mut bad = tag;
    bad[0] = bad[0] ^ 0x01_u8;
    assert(!verify_retry_integrity_tag(&pseudo[..], &bad));
    print("quic initial keys + retry tag ok\n");
}
```

## Dérivation du secret Initial (§5.2) {#initial-secret-derivation-5-2}

L'identifiant de connexion de destination d'origine du client initialise la
hiérarchie de clés Initial de QUIC v1 :

```text
initial_salt = 0x38762cf7f55934b34d179ae6a4c80cadccbb7f0a

initial_secret          = HKDF-Extract(initial_salt, client_dst_cid)
client_initial_secret   = HKDF-Expand-Label(initial_secret, "client in", "", 32)
server_initial_secret   = HKDF-Expand-Label(initial_secret, "server in", "", 32)

client_key / server_key = HKDF-Expand-Label(role_secret, "quic key", "", 16)
client_iv  / server_iv  = HKDF-Expand-Label(role_secret, "quic iv",  "", 12)
client_hp  / server_hp  = HKDF-Expand-Label(role_secret, "quic hp",  "", 16)
```

Vecteur de test RFC 9001 §A.1 pour le DCID client `0x8394c8f03e515708` :

| Sortie | Hexadécimal attendu |
| --- | --- |
| `client_initial_secret` | `c00cf151ca5be075ed0ebfb5c80323c42d6b7db67881289af4008f1f6c357aea` |
| `client_initial_key` | `1f369613dd76d5467730efcbe3b1a22d` |
| `client_initial_iv` | `fa044b2f42a3fd3b46fb255c` |
| `client_initial_hp` | `9f50449e04a0e810283a1e9933adedd2` |

`derive_initial_secrets(dcid)` accepte le DCID d'origine et renvoie
`Result<InitialSecrets, HkdfError>` ; appelez `client_packet_keys()` ou
`server_packet_keys()` sur la valeur `InitialSecrets` extraite pour obtenir un
résultat directionnel `Result<QuicSpaceKeys, QuicKeyError>`.

## AEAD par paquet (§5.3) {#per-packet-aead-5-3}

Les paquets Initial utilisent toujours `AES-128-GCM`. Pour le trafic Handshake
et 1-RTT, `derive_space_keys(&secret, &suite)` emprunte un `&TrafficSecret` TLS 1.3
et le `&AeadKind` négocié, prenant en charge `Aes128Gcm`, `Aes256Gcm` et
`ChaCha20Poly1305` (les autres algorithmes renvoient
`QuicKeyError.UnsupportedAlgorithm`).

```text
nonce      = iv XOR pad_left_64(packet_number, 12 octets)
aad        = octets d'en-tête en clair (jusqu'au champ numéro de paquet inclus)
ciphertext = AEAD_seal(key, nonce, aad, payload)
tag        = 16 derniers octets de ciphertext
```

Après chaque paquet entrant, la pompe de connexion installe les clés Handshake
nouvellement disponibles avant de traiter les paquets suivants coalescés dans le
même datagramme. Les espaces de numéros de paquets (`Initial`, `Handshake`,
`Application`) maintiennent des numéros de séquence strictement indépendants et
monotoniquement croissants.

## Protection d'en-tête (§5.4) {#header-protection-5-4}

Après le scellement AEAD, QUIC masque le premier octet d'en-tête et les octets
du numéro de paquet à l'aide d'un masque de 5 octets dérivé d'un échantillon de
texte chiffré de 16 octets :

```text
sample = wire[pn_offset + 4 .. pn_offset + 20]         // 16 octets
mask   = 5 premiers octets de :
           AES-128-ECB / AES-256-ECB(hp_key, sample)   // suites AES
           ChaCha20(hp_key, counter = u32_le(sample[0..4]),
                    nonce = sample[4..16], zeros)       // suite ChaCha20
```

- **Premier octet** : les 4 bits de poids faible (`0x0F`, en-tête long) ou les
  5 bits de poids faible (`0x1F`, en-tête court) XOR `mask[0]`.
- **Octets du numéro de paquet** : chaque octet à `pn_offset + i` XOR
  `mask[1 + i]`.

`HpKey` porte `AesEcb128([Byte; 16])`, `AesEcb256([Byte; 32])` ou
`ChaCha20Block([Byte; 32])` :

```verum
mount core.net.quic.crypto.header_protection.{
    HpKey, HpMask, compute_hp_mask, apply_hp_mask,
};

fn protect_header(
    hp_key: &HpKey,
    sample: &[Byte; 16],
    wire: &mut List<Byte>,
    pn_offset: Int,
    pn_len: Int,
) {
    let mask: HpMask = compute_hp_mask(hp_key, sample);
    apply_hp_mask(wire.as_mut_slice(), true, pn_offset, pn_len, &mask);
}

fn main() {
    let key = HpKey.AesEcb128([0x1f as Byte; 16]);
    let sample: [Byte; 16] = [0xaa as Byte; 16];
    let mut wire: List<Byte> = [0xc3_u8, 0x00_u8, 0x00_u8, 0x00_u8, 0x01_u8, 0x00_u8, 0x00_u8, 0x02_u8];
    let orig_first = wire[0];
    protect_header(&key, &sample, &mut wire, 4, 2);
    assert(wire[0] != orig_first || wire[4] != 0x01_u8);
    // Applying the XOR mask a second time restores the header
    protect_header(&key, &sample, &mut wire, 4, 2);
    assert_eq(wire[0], orig_first);
    print("quic hp round-trip ok\n");
}
```

## Balise d'intégrité Retry (§5.8) {#retry-integrity-tag-5-8}

Les 16 derniers octets d'un paquet Retry authentifient le DCID d'origine et
l'en-tête Retry à l'aide des constantes fixes AES-128-GCM de la RFC 9001 §5.8 :

```text
RETRY_INTEGRITY_KEY_V1   = 0xbe0c690b9f66575a1d766b54e368c84e
RETRY_INTEGRITY_NONCE_V1 = 0x461599d35d632bf2239825bb

pseudo_packet = len(odcid) || odcid || retry_packet_without_tag
integrity_tag = AEAD_AES_128_GCM_tag(key, nonce, aad = pseudo_packet, plain = [])
```

`compute_retry_integrity_tag(pseudo)` renvoie `[Byte; 16]`, et
`verify_retry_integrity_tag(pseudo, &wire_tag)` renvoie `Bool`. Au niveau
connexion,
`core.net.quic.connection_sm.retry.accept_retry(wire, original_dcid, client_scid)`
valide le CID de destination et la balise, puis renvoie
`Result<RetryAcceptOutcome, RetryError>`, dont `into_parts()` produit
`(server_scid, retry_token, client_keys, server_keys)`.

## Mise à jour de clé (§6) {#key-update-6}

Les clés de trafic 1-RTT tournent via la chaîne de secrets applicatifs TLS 1.3 :

```text
secret_{N+1} = HKDF-Expand-Label(secret_N, "quic ku", "", Hash.len)
key_{N+1}    = HKDF-Expand-Label(secret_{N+1}, "quic key", "", key_len)
iv_{N+1}     = HKDF-Expand-Label(secret_{N+1}, "quic iv",  "", 12)
```

`core.net.quic.connection_sm.keys.rotate_space_keys(&secret, &current_keys)`
emprunte `&TrafficSecret` et `&QuicSpaceKeys`, en renvoyant
`Result<(TrafficSecret, QuicSpaceKeys), QuicKeyError>` tout en préservant la
clé de protection d'en-tête. `core.net.quic.key_update.KeyUpdateSm` suit
`KeyPhaseUsage`, les limites de confidentialité et les limites d'intégrité
conformément à la RFC 9001 §6.6.

## Réassemblage du flux `CRYPTO` {#crypto-stream-reassembly}

Chaque niveau de chiffrement maintient un `CryptoStream` indépendant dans
`core.net.quic.connection_sm.handshake_driver`. `insert(offset, bytes)` met en
tampon les plages arrivées dans le désordre, fusionne les segments contigus,
tolère les retransmissions identiques et rejette les octets tamponnés
conflictuels ou les décalages dépassant la limite de 62 bits avec
`TlsError.IllegalParameter`. `drain_readable()` fournit les octets contigus pour
l'analyse de la poignée de main TLS, et `reserve_outbound(n)` alloue des
décalages sortants vérifiés.

## Voir aussi {#see-also}

- [Vue d'ensemble de `core.net.quic`](/fr/docs/stdlib/net/quic/) — carte des modules et statut.
- [Calendrier de clés TLS 1.3](/fr/docs/stdlib/net/tls/keyschedule) — entrées `TrafficSecret` pour la dérivation des clés QUIC.
- [Paquets QUIC](/fr/docs/stdlib/net/quic/packets) — comment l'AEAD et la protection d'en-tête enveloppent les en-têtes longs et courts.
