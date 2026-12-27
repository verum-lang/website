---
sidebar_position: 5
title: "cipher — AES + ChaCha20"
description: "Primitives de chiffrement par bloc (AES) et de chiffrement par flot (ChaCha20). Utilisées en interne par les constructions AEAD ; rarement utilisées directement."
status: unverified
status_detail: "Anneau 1.5 (byte-primitive). Implémentations d’AES-128/256 et de ChaCha20 en pur Verum. Les suites de conformité restent non vérifiées dans l’inventaire ; les vecteurs AES FIPS 197 sur bloc unique réussissent dans l’interpréteur et en AOT, et ChaCha20 réussit dans l’interpréteur."
locale: "fr"
canonicalId: "stdlib/security/cipher"
canonicalSha256: "d434d404b2523e43"
slug: "/fr/docs/stdlib/security/cipher"
---

# `core.security.cipher` — chiffrements symétriques {#core-security-cipher-symmetric-ciphers}

**Anneau 1.5 (`byte-primitive`) — chiffrement par bloc AES-128/256 et chiffrement par flot ChaCha20 en pur Verum**

## Démarrage rapide {#quick-start}

Chiffrez et déchiffrez un unique bloc de 16 octets à l’aide du vecteur de test NIST FIPS 197 Annexe B (pour les données applicatives, préférez [`core.security.aead`](/fr/docs/stdlib/security/aead)) :

```verum
mount core.security.cipher.aes.{
    AesKey128, RoundKeys128, aes128_encrypt_block, aes128_decrypt_block,
};

fn main() {
    // Clé et bloc en clair du vecteur NIST FIPS 197 Annexe B
    let key: AesKey128 = [
        0x2b as Byte, 0x7e as Byte, 0x15 as Byte, 0x16 as Byte,
        0x28 as Byte, 0xae as Byte, 0xd2 as Byte, 0xa6 as Byte,
        0xab as Byte, 0xf7 as Byte, 0x15 as Byte, 0x88 as Byte,
        0x09 as Byte, 0xcf as Byte, 0x4f as Byte, 0x3c as Byte,
    ];
    let mut block: [Byte; 16] = [
        0x32 as Byte, 0x43 as Byte, 0xf6 as Byte, 0xa8 as Byte,
        0x88 as Byte, 0x5a as Byte, 0x30 as Byte, 0x8d as Byte,
        0x31 as Byte, 0x31 as Byte, 0x98 as Byte, 0xa2 as Byte,
        0xe0 as Byte, 0x37 as Byte, 0x07 as Byte, 0x34 as Byte,
    ];

    let rk = RoundKeys128.expand(&key);
    aes128_encrypt_block(&rk, &mut block);
    // Le texte chiffré FIPS 197 Annexe B commence par 0x39, 0x25, 0x84, 0x1d
    assert_eq(block[0], 0x39 as Byte);
    assert_eq(block[1], 0x25 as Byte);
    assert_eq(block[2], 0x84 as Byte);
    assert_eq(block[3], 0x1d as Byte);

    aes128_decrypt_block(&rk, &mut block);
    assert_eq(block[0], 0x32 as Byte);
    assert_eq(block[1], 0x43 as Byte);
    print("aes-128 block round-trip ok\n");
}
```

## Deux chiffrements, tous deux utilisés via AEAD {#two-ciphers-both-used-through-aead}

Verum fournit deux chiffrements symétriques, chacun issu d’une *famille*
différente :

- **AES** — un *chiffrement par bloc*. Chiffre ou déchiffre un bloc de taille
  fixe (16 octets) à la fois. Les chiffrements par bloc ne deviennent des
  schémas de chiffrement utilisables qu’enveloppés dans un *mode* (CTR, GCM,
  CBC, ECB, …).
- **ChaCha20** — un *chiffrement par flot*. Produit un flot de clé que vous
  combinez par XOR avec le texte en clair. Chiffre naturellement toute
  longueur ; ni blocs ni remplissage.

En code Verum de production, vous n’utiliserez presque jamais ces primitives
directement — vous utiliserez la couche [`aead`](/fr/docs/stdlib/security/aead),
qui associe chaque chiffrement à un authentificateur et produit l’API complète
scellée/ouverte dont TLS 1.3 et QUIC ont besoin.

Ce module existe parce que :

1. Les constructions AEAD ont besoin d’un cœur de chiffrement propre, isolé et
   auditable. Séparer le chiffrement de l’authentification rend la piste
   d’audit plus claire.
2. Certains protocoles utilisent légitimement des chiffrements bruts — par ex.
   la **protection d’en-tête** de QUIC utilise AES sur un bloc unique (sans
   mode) pour masquer les numéros de paquets. Elle est construite directement à
   partir de `aes.vr`, en contournant la couche AEAD.
3. Plus rarement, une application souhaite un usage sur mesure par XOR de flot
   de clé (par ex. des protocoles sur mesure basés sur un flot).

Si vous voulez chiffrer des données applicatives, **passez cette page et
utilisez [`aead`](/fr/docs/stdlib/security/aead).**

## Quel chiffrement sous-jacent ? {#which-cipher-underneath}

Le choix apparaît principalement au niveau de la couche AEAD :

| AEAD | Chiffrement sous-jacent | Comportement logiciel en temps constant |
|---|---|---|
| AES-128-GCM | AES-128 | Référence en pur Verum pilotée par tables (voir [Canaux auxiliaires](#side-channels)) |
| AES-256-GCM | AES-256 | Référence en pur Verum pilotée par tables (clé 256 bits) |
| ChaCha20-Poly1305 | ChaCha20 | Naturellement en temps constant en logiciel pur (ARX uniquement, sans accès à des tables) |

Conseils de sélection :

- Préférez **ChaCha20-Poly1305** lorsque vous avez besoin d’un comportement en
  temps constant prévisible en logiciel pur ou lors d’un déploiement sur du
  matériel varié.
- Utilisez **AES-128-GCM** ou **AES-256-GCM** lorsque la compatibilité
  protocolaire impose AES-GCM (par ex. suites TLS 1.3 / QUIC) ou lorsqu’une
  marge de clé de 256 bits est exigée.

---

## AES — `core.security.cipher.aes` {#aes}

### Qu’est-ce qu’AES ? {#what-is-aes}

AES (Advanced Encryption Standard) est le chiffrement symétrique le plus
répandu au monde. NIST FIPS 197, 2001. Taille de bloc de 128 bits, tailles de
clé de 128/192/256 bits. Verum prend en charge 128 et 256 — AES-192 est
volontairement omis car aucun protocole moderne ne le négocie.

AES seul n’est pas un schéma de chiffrement — c’est une permutation
pseudo-aléatoire (PRP). Vous lui donnez un bloc de 16 octets + une clé, il vous
renvoie un bloc transformé de 16 octets. Pour chiffrer des données plus longues,
vous le combinez avec un **mode opératoire** — CTR/GCM pour AEAD, CBC pour
l’interopérabilité existante, ECB sur un bloc unique uniquement pour de rares
usages spécialisés (protection d’en-tête QUIC).

### API {#api}

```verum
mount core.security.cipher.aes.{
    // Constantes fixes
    BLOCK_SIZE,                  // 16
    AES128_KEY_SIZE,             // 16
    AES128_NR,                   // 10 — nombre de tours
    AES128_NK,                   // 4  — longueur de clé en mots u32
    AES128_RK_WORDS,             // 44 — nombre total de mots u32 de clés de tour

    AES256_KEY_SIZE,             // 32
    AES256_NR,                   // 14
    AES256_NK,                   // 8
    AES256_RK_WORDS,             // 60

    // Clés typées et état des clés de tour
    AesKey128,                   // [Byte; 16]
    AesKey256,                   // [Byte; 32]
    RoundKeys128,                // { w: [UInt32; 44] }
    RoundKeys256,                // { w: [UInt32; 60] }

    // Opérations
    aes128_encrypt_block,
    aes256_encrypt_block,
    aes128_decrypt_block,
    aes256_decrypt_block,
};

implement RoundKeys128 {
    public fn expand(key: &AesKey128) -> RoundKeys128;
}

implement RoundKeys256 {
    public fn expand(key: &AesKey256) -> RoundKeys256;
}

public fn aes128_encrypt_block(rk: &RoundKeys128, block: &mut [Byte; 16]);
public fn aes256_encrypt_block(rk: &RoundKeys256, block: &mut [Byte; 16]);
public fn aes128_decrypt_block(rk: &RoundKeys128, block: &mut [Byte; 16]);
public fn aes256_decrypt_block(rk: &RoundKeys256, block: &mut [Byte; 16]);
```

### Concepts — clés de tour, SubBytes, ShiftRows, MixColumns {#concepts-round-keys-subbytes-shiftrows-mixcolumns}

AES traite chaque bloc de 16 octets via :

1. Une **addition de clé initiale** (XOR du bloc avec la clé de tour 0).
2. Un certain nombre de **tours complets** (9 pour AES-128, 13 pour AES-256),
   chacun composé de :
   - **SubBytes** — substitue chaque octet via la S-box fixe de 256 entrées.
   - **ShiftRows** — décale circulairement les positions d’octets dans la
     matrice d’état.
   - **MixColumns** — multiplie chaque colonne par un polynôme fixe dans
     GF(2^8). Diffuse chaque octet sur toute une colonne.
   - **AddRoundKey** — XOR avec la clé de tour suivante.
3. Un **tour final** identique au tour complet mais sans MixColumns.

La suite des clés de tour (44 `UInt32` pour AES-128, 60 pour AES-256) est
étendue une seule fois à partir de la clé de chiffrement via
`RoundKeys128.expand` ou `RoundKeys256.expand`. Les conserver permet aux
opérations par bloc d’éviter la redérivation sur chaque bloc.

### Exemple rapide — chiffrer un bloc {#quick-example-encrypt-one-block}

```verum
mount core.security.cipher.aes.{AesKey128, RoundKeys128, aes128_encrypt_block};

fn encrypt_one_block() -> [Byte; 16] {
    // FIPS 197 Annexe C.1 — le vecteur de test canonique AES-128.
    let key: AesKey128 = [
        0x00, 0x01, 0x02, 0x03, 0x04, 0x05, 0x06, 0x07,
        0x08, 0x09, 0x0a, 0x0b, 0x0c, 0x0d, 0x0e, 0x0f,
    ];
    let rk = RoundKeys128.expand(&key);

    let mut block: [Byte; 16] = [
        0x00, 0x11, 0x22, 0x33, 0x44, 0x55, 0x66, 0x77,
        0x88, 0x99, 0xaa, 0xbb, 0xcc, 0xdd, 0xee, 0xff,
    ];
    aes128_encrypt_block(&rk, &mut block);

    // block == 69c4e0d86a7b0430d8cdb78070b4c55a (hex)
    block
}
```

### AES-256 {#aes-256}

```verum
mount core.security.cipher.aes.{AesKey256, RoundKeys256, aes256_encrypt_block};

fn encrypt_one_block_256() -> [Byte; 16] {
    let key: AesKey256 = [
        0x00, 0x01, 0x02, 0x03, 0x04, 0x05, 0x06, 0x07,
        0x08, 0x09, 0x0a, 0x0b, 0x0c, 0x0d, 0x0e, 0x0f,
        0x10, 0x11, 0x12, 0x13, 0x14, 0x15, 0x16, 0x17,
        0x18, 0x19, 0x1a, 0x1b, 0x1c, 0x1d, 0x1e, 0x1f,
    ];
    let rk = RoundKeys256.expand(&key);
    let mut block: [Byte; 16] = [
        0x00, 0x11, 0x22, 0x33, 0x44, 0x55, 0x66, 0x77,
        0x88, 0x99, 0xaa, 0xbb, 0xcc, 0xdd, 0xee, 0xff,
    ];
    aes256_encrypt_block(&rk, &mut block);
    // block == 8ea2b7ca516745bfeafc49904b496089
    block
}
```

### Déchiffrement d’un bloc unique (FIPS 197 §5.3) {#single-block-decryption-fips-197-5-3}

`aes128_decrypt_block` et `aes256_decrypt_block` implémentent le chiffrement
inverse de la norme FIPS 197 §5.3 (`InvShiftRows` → `InvSubBytes` →
`AddRoundKey` → `InvMixColumns`) en parcourant le **même** calendrier étendu
`RoundKeys128` / `RoundKeys256` dans l’ordre inverse des tours, afin que les
appelants n’aient pas besoin d’un calendrier de clés de déchiffrement distinct.

```verum
mount core.security.cipher.aes.{
    AesKey128, RoundKeys128,
    aes128_encrypt_block, aes128_decrypt_block,
};

fn roundtrip_block(key: &AesKey128, plain: [Byte; 16]) -> [Byte; 16] {
    let rk = RoundKeys128.expand(key);
    let mut block = plain;
    aes128_encrypt_block(&rk, &mut block);
    aes128_decrypt_block(&rk, &mut block);
    block
}
```

Les modes AEAD modernes tels qu’AES-GCM reposent sur le mode compteur et
n’invoquent que `aes128_encrypt_block` / `aes256_encrypt_block` aussi bien pour
le chiffrement que pour le déchiffrement. Les fonctions de bloc inverse existent
pour les appelants qui interopèrent avec des protocoles en mode bloc ; pour les
données applicatives, privilégiez toujours
[`core.security.aead`](/fr/docs/stdlib/security/aead).

### Pourquoi pas d’AES-192 ? {#why-no-aes-192}

AES-192 offre une sécurité intermédiaire entre AES-128 et AES-256 au prix
d’une taille de clé peu pratique (24 octets) qui reste rare dans les protocoles.
TLS 1.3 ne négocie pas AES-192 et QUIC ne le négocie pas non plus. L’exclure
maintient la surface d’audit plus réduite.

### Analyse approfondie de l’algorithme — pour les spécialistes {#algorithm-deep-dive-for-professionals}

#### Expansion de clé (FIPS 197 §5.2) {#key-expansion-fips-197-5-2}

Pour AES-128 (Nk = 4, Nr = 10, total `Nk × (Nr+1) = 44` mots u32) :

```
W[0..Nk] = key[0..4] as u32 words, big-endian
for i in Nk..44:
    temp = W[i-1]
    if i mod Nk == 0:
        temp = SubWord(RotWord(temp)) XOR Rcon[i / Nk]
    W[i] = W[i - Nk] XOR temp
```

Pour AES-256 (Nk = 8, Nr = 14, total `4 * 15 = 60` mots), la boucle effectue
également `if i mod Nk == 4: temp = SubWord(temp)` pour se conformer à la
spécification — ce `SubWord` supplémentaire tous les 4 mots compense le
calendrier de clés plus long.

`RoundKeys128.expand` et `RoundKeys256.expand` dans Verum en sont des
traductions directes.

#### Fonction de tour (FIPS 197 §5.1 et §5.3) {#round-function-fips-197-5-1-5-3}

Le tour direct lit les 16 octets d’état à travers la S-box directe de 256 octets
(`SBOX`), applique directement les indices de colonnes de ShiftRows, effectue
MixColumns et applique un XOR avec la clé de tour.

**MixColumns** multiplie chaque colonne par `{03}x^3 + {01}x^2 + {01}x + {02}`
dans GF(2^8). L’auxiliaire `xtime` implémente la multiplication par `{02}`
(décalage à gauche avec polynôme de réduction `{1b}`) ; `xtime(x) ^ x` donne
`{03}x`. Le tour inverse utilise `INV_SBOX` et compose `xtime` pour former les
multiplicateurs `{09}`, `{0b}`, `{0d}`, `{0e}` dans GF(2^8) pour
`InvMixColumns`.

#### Arithmétique de corps {#field-arithmetic}

Les éléments de GF(2^8) sont représentés comme `Byte` (non signé sur 8 bits).
Le polynôme de réduction pour AES est `x^8 + x^4 + x^3 + x + 1` (= `0x11b` comme
valeur sur 9 bits). `xtime` décale d’un bit vers la gauche, masque sur 8 bits,
teste le bit de poids fort (`b & 0x80`) et applique conditionnellement un XOR
avec `0x1B` lorsque ce bit est à 1.

### Canaux auxiliaires {#side-channels}

`core/security/cipher/aes.vr` fournit l’implémentation de référence en pur Verum
utilisant des tables de correspondance de 256 octets (`SBOX` et `INV_SBOX`) et
un branchement dépendant des données dans `xtime`. **Les accès indexés dans une
S-box de 256 octets sont vulnérables aux attaques temporelles sur le cache sur
matériel partagé** — un attaquant colocalisé sur le même processeur physique
peut observer les accès aux lignes de cache et retrouver statistiquement des
octets de clé. La substitution par des instructions matérielles AES-NI / ARMv8
Crypto Extension ne fait pas partie du module de référence en pur Verum.

Lorsqu’une exécution logicielle en temps constant est requise sur du matériel
partagé ou non fiable dépourvu d’instructions AES matérielles, préférez
**ChaCha20** (via
[`core.security.aead.chacha20_poly1305`](/fr/docs/stdlib/security/aead#chacha20-poly1305)),
qui n’utilise que des opérations ARX en temps constant.

### Vecteurs de test — FIPS 197 Annexe C {#test-vectors-fips-197-appendix-c}

Les vecteurs d’aller-retour chiffrement/déchiffrement sur bloc unique AES-128
(FIPS 197 Annexe C.1) et AES-256 (Annexe C.3) correspondent aux sorties
publiées de FIPS 197 tant dans l’interpréteur qu’en exécution AOT.

---

## ChaCha20 — `core.security.cipher.chacha20` {#chacha20}

### Qu’est-ce que ChaCha20 ? {#what-is-chacha20}

ChaCha20 est un chiffrement par flot conçu par Daniel J. Bernstein, standardisé
dans la [RFC 8439](https://datatracker.ietf.org/doc/html/rfc8439).
Caractéristiques clés :

- Clé de 256 bits, nonce de 96 bits (variante IETF), compteur de 32 bits.
- Produit un bloc de flot de clé de 64 octets par `(key, counter, nonce)`.
- Chiffrement = texte en clair XOR flot de clé. Le déchiffrement est identique.
- **Naturellement en temps constant en logiciel.** Aucune table, aucun
  branchement dépendant des données. Uniquement des opérations ADD / XOR / ROT
  sur des mots de 32 bits.

Choix privilégié pour :

- Les plateformes sans matériel AES (mobile, embarqué, processeurs anciens).
- Les situations où une exécution logicielle prévisible en temps constant importe.
- La suite cryptographique `TLS_CHACHA20_POLY1305_SHA256` de TLS 1.3.

### API {#api-1}

```verum
mount core.security.cipher.chacha20.{
    KEY_SIZE,       // 32
    NONCE_SIZE,     // 12
    BLOCK_SIZE,     // 64
    ChaChaKey,      // [Byte; 32]
    ChaChaNonce,    // [Byte; 12]
    chacha20_block,
    chacha20_xor,
};

public fn chacha20_block(
    key: &ChaChaKey,
    counter: UInt32,
    nonce: &ChaChaNonce,
) -> [Byte; 64];

public fn chacha20_xor(
    key: &ChaChaKey,
    initial_counter: UInt32,
    nonce: &ChaChaNonce,
    data: &[Byte],
    out: &mut List<Byte>,
);
```

### Exemple rapide — flot de clé brut {#quick-example-raw-keystream}

```verum
mount core.security.cipher.chacha20.{ChaChaKey, ChaChaNonce, chacha20_block};

fn derive_block() -> [Byte; 64] {
    let key: ChaChaKey = [0; 32];
    let nonce: ChaChaNonce = [0; 12];
    chacha20_block(&key, 1, &nonce)
}
```

### Exemple rapide — chiffrer et déchiffrer un message {#quick-example-encrypt-and-decrypt-a-message}

```verum
mount core.security.cipher.chacha20.{ChaChaKey, ChaChaNonce, chacha20_xor};

fn xor_stream(key: &ChaChaKey, nonce: &ChaChaNonce, input: &[Byte]) -> List<Byte> {
    let mut out = List.with_capacity(input.len());
    chacha20_xor(key, 1, nonce, input, &mut out);   // counter=1 selon RFC 8439
    out
}

fn roundtrip(key: &ChaChaKey, nonce: &ChaChaNonce, pt: &[Byte]) -> List<Byte> {
    let ct = xor_stream(key, nonce, pt);
    // Le déchiffrement est identique — XOR est sa propre réciproque
    xor_stream(key, nonce, ct.as_slice())
}
```

### Valeur de départ du compteur {#counter-starting-value}

- Le compteur **0** est réservé à la dérivation de la clé Poly1305 à usage
  unique dans l’AEAD ChaCha20-Poly1305.
- Le compteur **1** est celui où commence le chiffrement du corps du message.

Si vous utilisez ChaCha20 brut en dehors de l’AEAD, démarrez à `counter = 0` si
vous avez besoin du flot de clé complet ; démarrez à `counter = 1` si vous
suivez les conventions de la RFC 8439 pour l’interopérabilité.

### Algorithme — pour les spécialistes {#algorithm-for-professionals}

#### La matrice d’état (RFC 8439 §2.3) {#the-state-matrix-rfc-8439-2-3}

ChaCha20 opère sur une matrice 4×4 de `UInt32` :

```
row 0:  c   c   c   c       constantes "expand 32-byte k" en petit-boutiste
row 1:  k0  k1  k2  k3      mots de clé 0..4
row 2:  k4  k5  k6  k7      mots de clé 4..8
row 3:  n0  n1  n2  n3      n0 = compteur, n1..n3 = nonce
```

#### Quart de tour {#quarter-round}

```text
quarter_round(a, b, c, d):
    a += b;  d ^= a;  d = d.rotate_left(16);
    c += d;  b ^= c;  b = b.rotate_left(12);
    a += b;  d ^= a;  d = d.rotate_left(8);
    c += d;  b ^= c;  b = b.rotate_left(7);
```

Un double tour applique le quart de tour à :

- Quatre quatuors en colonnes : (0,4,8,12), (1,5,9,13), (2,6,10,14),
  (3,7,11,15).
- Quatre quatuors en diagonales : (0,5,10,15), (1,6,11,12), (2,7,8,13),
  (3,4,9,14).

Total de 20 tours (= 10 en colonnes + 10 en diagonales). Après les tours,
réadditionnez l’état initial (addition modulaire sur 32 bits) et sérialisez en
petit-boutiste → 64 octets.

#### Évolution du compteur et du nonce {#counter-and-nonce-evolution}

Par bloc, `counter` s’incrémente de 1 (avec retour à zéro ; des appelants tels
que TLS et QUIC imposent la limite maximale de 2^32 × 64 octets de texte en
clair par nonce afin qu’un compteur ne boucle jamais sous une même paire
clé/nonce). Le nonce reste fixe pour tout le message.

### Profil de canaux auxiliaires de ChaCha20 {#chacha20-side-channel-profile}

ChaCha20 est nativement en temps constant en logiciel — aucune consultation de
table, aucun branchement sur les secrets. `core/security/cipher/chacha20.vr`
implémente les tours uniquement à l’aide d’additions modulaires sur 32 bits, de
XOR et de rotations de bits, préservant ainsi une exécution en temps constant en
pur Verum sans matériel spécial.

### Vecteurs de test — RFC 8439 §2.3.2 {#test-vectors-rfc-8439-2-3-2}

```text
key   = 00010203040506070809...1f (32 bytes, ascending)
nonce = 000000090000004a00000000
counter = 1
block =
    10f1e7e4d13b5915500fdd1fa32071c4 c7d1f4c733c068030422aa9ac3d46c4e
    d2826446079faa0914c2d705d98b02a2 b5129cd1de164eb9cbd083e8a2503c4e
```

---

## Organisation des fichiers {#file-layout}

| Fichier | Rôle |
|---|---|
| `core/security/cipher/aes.vr` | Cœur de chiffrement et de déchiffrement par bloc AES-128 + AES-256 |
| `core/security/cipher/chacha20.vr` | Bloc ChaCha20 + flot XOR |

## Modules connexes {#related-modules}

- [`core.security.aead.aes_gcm`](/fr/docs/stdlib/security/aead#aes-gcm)
  — AES en mode GCM, avec authentification.
- [`core.security.aead.chacha20_poly1305`](/fr/docs/stdlib/security/aead#chacha20-poly1305)
  — ChaCha20 associé à Poly1305.
- [`core.mac.poly1305`](/fr/docs/stdlib/mac#poly1305)
  — l’authentificateur à usage unique associé à ChaCha20 dans l’AEAD.

## Références {#references}

- [NIST FIPS PUB 197](https://doi.org/10.6028/NIST.FIPS.197) — AES
- [RFC 8439 §2](https://datatracker.ietf.org/doc/html/rfc8439#section-2) — spécification ChaCha20
- Bernstein, ["ChaCha, a variant of Salsa20"](https://cr.yp.to/chacha.html) (2008)
- Daemen & Rijmen, *The Design of Rijndael* (2002) — l’ouvrage de conception d’AES.
