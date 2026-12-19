---
sidebar_position: 6
title: "hash — condensats, regroupés par garantie"
description: "checksum / fast / crypto / legacy. Les quatre ne sont pas interchangeables, et la ligne mount indique celle sur laquelle vous vous appuyez."
status: unverified
locale: "fr"
canonicalId: "stdlib/hash"
canonicalSha256: "5da58f27d8bcdffd"
slug: "/fr/docs/stdlib/hash"
---

# `core.hash` — fonctions de hachage, regroupées par la garantie qu’elles offrent {#core-hash-hash-functions-grouped-by-the-guarantee-they-give}

Une fonction de hachage se choisit selon la propriété dont vous avez besoin, et les quatre propriétés ci-dessous ne sont **pas** interchangeables. Ce module est découpé par garantie — et non par famille d’algorithmes ni par époque — afin que la ligne `mount` sur un site d’appel énonce déjà ce sur quoi l’appelant s’appuie, et qu’un mauvais choix soit visible en revue sans ouvrir le fichier.

| module | garantie | utiliser pour | ne jamais utiliser pour |
|---|---|---|---|
| `core.hash.checksum` | détecte la corruption ACCIDENTELLE | intégrité réseau/stockage face au bruit | tout ce qu’un attaquant peut manipuler |
| `core.hash.fast` | rapide, bien distribué, NON cryptographique | tables de hachage, esquisses, partitionnement, clés de cache | adressage par le contenu, déduplication, signatures |
| `core.hash.crypto` | résistant aux collisions et aux préimages | engagements, signatures, dérivations de clés, adressage par le contenu | — |
| `core.hash.legacy` | cryptographique par conception, CASSÉ en pratique | uniquement lorsqu’un protocole réseau impose ces octets | toute propriété de sécurité |

L’authentification à clé n’est pas un hachage — voir [`core.mac`](/fr/docs/stdlib/mac).

## `core.hash.checksum` — crc32, crc32c {#core-hash-checksum-crc32-crc32c}

Les sommes de contrôle détectent les inversions de bits, les écritures tronquées et les secteurs défectueux. Elles n’offrent aucune propriété de sécurité : produire une seconde entrée ayant le même CRC est un exercice d’algèbre linéaire, pas une attaque. Utilisez-les lorsque l’adversaire est le bruit.

## `core.hash.fast` — fnv, murmur3, xxhash {#core-hash-fast-fnv-murmur3-xxhash}

Rapides, sans clé, non cryptographiques. Le bon choix par défaut pour les tables de hachage, les esquisses de cardinalité, le partitionnement et les clés de cache.

**Le seul piège :** ces fonctions sont sans clé et leurs mécanismes internes sont publics ; un adversaire qui choisit les entrées peut donc calculer des collisions et dégrader une table de hachage en liste — un déni de service par complexité algorithmique. Lorsque des entrées franchissent une frontière de confiance, utilisez un hachage à clé avec [`core.mac.hmac`](/fr/docs/stdlib/mac), ou ensemencez l’esquisse depuis [`core.random.secure`](/fr/docs/stdlib/random).

## `core.hash.legacy` — sha1 {#core-hash-legacy-sha1}

Rien ici n’est un choix libre. La résistance aux collisions de SHA-1 est morte (SHAttered, 2017 ; collisions à préfixe choisi depuis 2020). La résistance à la préimage tient toujours, ce qui explique que la RFC 6455 puisse continuer à l’utiliser : la clé d’acceptation WebSocket est un écho de poignée de main qui ne tire aucune propriété de sécurité du condensat. N’utilisez jamais SHA-1 pour des signatures, certificats, engagements ou déduplication.

## `core.hash.crypto` — les condensats résistants aux collisions {#core-hash-crypto-the-collision-resistant-digests}

:::caution{title="La validation SHA-256 est spécifique au backend"}

Sur macOS arm64, un appel ordinaire à l’interpréteur `Sha256.digest` se termine et correspond à chaque octet de condensat attendu pour une entrée de test à réponse connue couvrant un bloc. Cela exerce les mises à jour, la compression, le remplissage et la finalisation dans l’[implémentation `Sha256`](https://github.com/verum-lang/verum/blob/main/core/hash/crypto/sha256.vr), y compris sa conversion de longueur inférée `UInt64.to_be_bytes()`.

Ce résultat n’établit ni la conformité complète de l’algorithme, ni d’autres implémentations de hachage, ni l’exécution native de condensats. Les consommateurs natifs de tableaux conservent des [limites de stockage et de flot de contrôle](/fr/docs/architecture/codegen#storage-of-array-call-results). Des vérifications ciblées de conversion LLVM/JIT ne valident pas un programme AOT complet de calcul de condensat. Chaque algorithme et chaque backend nécessite sa propre validation.

:::

Trois familles de hachage sont fournies comme primitives de première classe :

* **SHA-2** (`sha256`, `sha384`, `sha512`) — FIPS PUB 180-4. Le choix par défaut de TLS 1.3, des écosystèmes de signature et des condensats réseau standards.
* **SHA-3 & SHAKE** (`sha3`) — éponge Keccak-f[1600] FIPS PUB 202 (`Sha3_256`, `Sha3_512`, `Shake128`, `Shake256`). Utilisée par les schémas post-quantiques (ML-KEM, ML-DSA, SLH-DSA) et les charges XOF.
* **BLAKE3** (`blake3`) — hachage rapide moderne à trois modes (sans clé / avec clé / KDF lié au contexte) et un mode XOF à sortie extensible. Choix par défaut pour l’adressage par le contenu, les engagements de Merkle modernes et le flux rapide.

| Variante | Taille de bloc / débit | Taille de sortie | Usage typique |
|---|---|---|---|
| SHA-256 | 64 o | 32 o | HKDF par défaut de TLS 1.3, la plupart des signatures, sommes de contrôle, ID d’entrées Rekor v1 |
| SHA-384 | 128 o | 48 o | Suite `TLS_AES_256_GCM_SHA384`, ML-DSA-65 |
| SHA-512 | 128 o | 64 o | Hachage interne d’Ed25519, HKDF-SHA512, variantes à sortie large |
| SHA3-256 | 136 o (débit) | 32 o | Condensat éponge FIPS 202, dérivations de clés post-quantiques |
| SHA3-512 | 72 o (débit) | 64 o | Condensat éponge large FIPS 202 |
| SHAKE128 / SHAKE256 | 168 o / 136 o (débit) | arbitraire (XOF) | Expansion de matrices et de graines ML-KEM / ML-DSA |
| BLAKE3 | 64 o | 32 o (par défaut) / arbitraire (XOF) | Adressage par le contenu, IPFS CIDv1, engagement de Merkle, flux rapide |

Toutes les variantes s’exécutent nativement en temps constant et acheminent la compression sur chemin critique via `@intrinsic` afin que les backends SIMD / d’accélération matérielle s’activent à l’édition de liens (`@cfg(feature = "crypto-accel")` lie SHA-NI / les extensions crypto SHA-2 ARMv8 pour SHA-2 ; BLAKE3 sélectionne entre les backends amont de l’équipe BLAKE3 / NEON / AVX2 / AVX-512 selon l’ensemble de drapeaux de fonctionnalités à l’exécution).

## Surface d’API {#api-surface}

### Type + constructeurs {#type-constructors}

```verum
mount core.hash.crypto.sha256.{Sha256, BLOCK_SIZE, OUTPUT_SIZE};
mount core.hash.crypto.sha384.{Sha384};
mount core.hash.crypto.sha512.{Sha512};

// État en flux
let mut s: Sha256 = Sha256.new();

// En un seul appel
let digest: [Byte; 32] = Sha256.digest(data);
```

### Opérations en flux {#streaming-operations}

Utilisez `update` pour alimenter en octets et `finalize` pour consommer un état en flux. Pour SHA-256, `fork()` copie les mots de chaînage, le compteur d’octets et le bloc partiel. Lorsque plusieurs messages partagent un préfixe, absorbez-le une fois et bifurquez avec `fork()` avant d’ajouter chaque suffixe. La finalisation d’une branche laisse les autres disponibles. Le programme à réponse connue vérifie les deux condensats après un `fork` à l’intérieur d’un bloc. [Test de bifurcation SHA-256](https://github.com/verum-lang/verum/blob/main/vcs/specs/L1-core/security/run_pbkdf2_sha256_kat.vr).

### Constantes de taille {#size-constants}

```verum
core.hash.crypto.sha256.BLOCK_SIZE   // 64
core.hash.crypto.sha256.OUTPUT_SIZE  // 32

core.hash.crypto.sha384.BLOCK_SIZE   // 128 (hérité de SHA-512)
core.hash.crypto.sha384.OUTPUT_SIZE  // 48

core.hash.crypto.sha512.BLOCK_SIZE   // 128
core.hash.crypto.sha512.OUTPUT_SIZE  // 64
```

### Primitive de compression bas niveau (SHA-512) {#low-level-compression-primitive-sha-512}

Exposée pour SHA-384, SHA-512/256 et tout autre schéma fondé sur SHA-512 qui partage la fonction de compression :

```verum
public fn compress_block(
    h: &mut [UInt64; 8],
    block: &[Byte; 128],
);
```

## Utilisation de base {#basic-usage}

### Hachage en un seul appel {#one-shot-hash}

```verum
mount core.hash.crypto.sha256.{Sha256};

fn example_one_shot() {
    let data = b"The quick brown fox jumps over the lazy dog";
    let digest: [Byte; 32] = Sha256.digest(data);
    // digest == d7a8fbb307d7809469ca9abcb0082e4f8d5651e46d3cdb762d02d0bf37c9e592
}
```

### Flux (pour grandes entrées) {#streaming-for-large-inputs}

```verum
fn hash_file<R: Read>(reader: &mut R) -> Result<[Byte; 32], IoError> {
    let mut s = Sha256.new();
    let mut buf: [Byte; 8192] = [0; 8192];
    loop {
        let n = reader.read(&mut buf)?;
        if n == 0 { break; }
        s.update(&buf[..n]);
    }
    Ok(s.finalize())
}
```

### SHA-512 pour des sorties plus larges {#sha-512-for-wider-outputs}

```verum
mount core.hash.crypto.sha512.{Sha512};

fn pbkdf2_wide_key(password: &[Byte], salt: &[Byte]) -> [Byte; 64] {
    // Supposons que vous vouliez une clé de 512 bits pour dériver deux sous-clés de 256 bits.
    Sha512.digest(&concat(password, salt))
}
```

## Détails des algorithmes {#algorithm-details}

### SHA-256 (FIPS 180-4 §6.2) {#sha-256-fips-180-4-6-2}

- Traite des blocs de 512 bits (64 octets).
- 64 tours par bloc.
- Huit registres de travail de 32 bits (H[0..8]).
- Sérialisation gros-boutiste pour le condensat final.
- Valeurs initiales H — 32 premiers bits des parties fractionnaires des racines carrées des 8 premiers nombres premiers (2..19).
- Constantes de tour K[0..64] — 32 premiers bits des parties fractionnaires des racines cubiques des 64 premiers nombres premiers.

### SHA-512 (FIPS 180-4 §6.4) {#sha-512-fips-180-4-6-4}

- Traite des blocs de 1024 bits (128 octets).
- 80 tours par bloc.
- Huit registres de travail de 64 bits.
- Champ de longueur de 128 bits dans le remplissage (propagation de retenue entre `length_hi` + `length_lo` dans l’état du flux).

### SHA-384 (FIPS 180-4 §5.3.4) {#sha-384-fips-180-4-5-3-4}

Compression identique à SHA-512, différant uniquement par :

- Les valeurs initiales H (FIPS §5.3.4, issues des parties fractionnaires des racines carrées des nombres premiers 23..53).
- La sortie finale est tronquée à H[0..6] (384 bits = 48 octets).

Le module `sha384.vr` est donc un fin encapsuleur en flux qui réutilise directement `sha512.compress_block`.

## Vecteurs de test {#test-vectors}

Les tableaux ci-dessous fournissent des sorties attendues standards pour vérifier une implémentation. Ils n’établissent pas que chaque variante et chaque backend a passé une campagne complète de conformité FIPS ou NIST CAVP.

| Entrée | Sortie SHA-256 (hex) |
|---|---|
| `""` (vide) | `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855` |
| `"abc"` | `ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad` |
| `"abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq"` | `248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1` |

| Entrée | Sortie SHA-384 (hex) |
|---|---|
| `""` | `38b060a751ac96384cd9327eb1b1e36a21fdb71114be07434c0cc7bf63f6e1da274edebfe76f65fbd51ad2f14898b95b` |
| `"abc"` | `cb00753f45a35e8bb5a03d699ac65007272c32ab0eded1631a8b605a43ff5bed8086072ba1e7cc2358baeca134c825a7` |

| Entrée | Sortie SHA-512 (hex) |
|---|---|
| `""` | `cf83e1357eefb8bdf1542850d66d8007d620e4050b5715dc83f4a921d36ce9ce47d0d13c5d85f2b0ff8318d2877eec2f63b931bd47417a81a538327af927da3e` |
| `"abc"` | `ddaf35a193617abacc417349ae20413112e6fa4e89a97ea20a9eeee64b55d39a2192992a274fc1a836ba3c23a3feebbd454d4423643ce80e2a9ac94fa54ca49f` |

Décharge VCS : `vcs/specs/L1-core/security/sha2_kat.vr` (forme) et exécutions pilotées par CAVP sous `L1-core/security/run/` (exactitude à l’octet près).

---

## SHA-3 et SHAKE (FIPS PUB 202) {#sha-3-and-shake-fips-pub-202}

`core.hash.crypto.sha3` implémente l’éponge Keccak-f[1600] en pur Verum pour les condensats de longueur fixe (`Sha3_256`, `Sha3_512`) et les fonctions à sortie extensible (`Shake128`, `Shake256`). Chaque hacheur prend en charge la mise à jour en flux `update` / `update_byte` et le partage de préfixe via `fork()`.

```verum
mount core.hash.crypto.sha3.{
    Sha3_256, Sha3_512, Shake128, Shake256,
    sha3_256, sha3_512, shake128, shake256,
};

// Condensats de longueur fixe en un seul appel
let d256: [Byte; 32] = sha3_256(b"abc");
let d512: [Byte; 64] = sha3_512(b"abc");

// SHA3-256 en flux
let mut s = Sha3_256.new();
s.update(b"hello ");
s.update(b"world");
let digest: [Byte; 32] = s.finalize();

// Sortie extensible (XOF) via SHAKE256
let mut xof = Shake256.new();
xof.update(b"domain-seed");
let first_32: List<Byte> = xof.squeeze(32);
let next_64: List<Byte> = xof.squeeze(64);
```

Constantes de débit et de sortie : `SHA3_256_RATE` (136), `SHA3_256_OUTPUT_SIZE` (32), `SHA3_512_RATE` (72), `SHA3_512_OUTPUT_SIZE` (64), `SHAKE128_RATE` (168) et `SHAKE256_RATE` (136). Appeler `update` ou `update_byte` sur une instance `Shake128` ou `Shake256` après extraction (`squeeze`) provoque une panique.

---

## BLAKE3 {#blake3}

BLAKE3 (O'Connor / Aumasson / Neves / Wilcox-O'Hearn 2020) est le hachage rapide moderne. Trois modes à partir d’une seule primitive, compression parallélisable structurée en arbre et XOF optionnel pour une longueur de sortie arbitraire.

### Quand choisir BLAKE3 plutôt que SHA-2 {#when-to-choose-blake3-over-sha-2}

| Propriété | BLAKE3 | SHA-2 |
|---|---|---|
| Débit (x86 moderne + AVX-512) | 2–4 Gio/s/cœur | 0,5–1,5 Gio/s/cœur (avec SHA-NI) |
| Débit (ARM NEON) | 1–2 Gio/s/cœur | ~1 Gio/s/cœur |
| Structuré en arbre (parallèle) | ✓ | ✗ |
| Mode hachage à clé (remplace HMAC) | ✓ | nécessite un encapsuleur HMAC |
| KDF lié au contexte | ✓ (`derive_key`) | nécessite un encapsuleur HKDF |
| Sortie extensible (XOF) | ✓ | ✗ |
| FIPS 180-4 / NIST | ✗ | ✓ |
| Identifiant de suite de chiffrement TLS 1.3 | ✗ | ✓ |

Utilisez BLAKE3 pour l’adressage par le contenu, les engagements de Merkle modernes et le flux rapide. Utilisez SHA-2 lorsque FIPS / NIST / TLS 1.3 l’impose.

### Surface d’API {#api-surface-1}

```verum
mount core.hash.crypto.blake3.{
    Blake3, blake3, blake3_keyed, blake3_derive_key,
    BLOCK_SIZE, CHUNK_SIZE, OUTPUT_SIZE, KEY_LEN,
};

// Hachage sans clé en un seul appel.
let h: [Byte; 32] = blake3(b"hello world");

// Hachage à clé (mode MAC) — remplace HMAC-BLAKE2.
let mac: [Byte; 32] = blake3_keyed(&key32, b"message");

// KDF lié au contexte — sous-clés indépendantes par étiquette d’usage.
let subkey: [Byte; 32] = blake3_derive_key(
    &"my-app v1 token-signing".into(),
    &master_key,
);

// En flux.
let mut s = Blake3.new();
s.update(chunk_a);
s.update(chunk_b);
let h: [Byte; 32] = s.finalize();

// XOF — sortie de longueur arbitraire.
let mut s = Blake3.new();
s.update(seed);
let mut output: [Byte; 1024] = [0; 1024];
s.finalize_xof(&mut output);
```

### Trois modes — séparation de domaine {#three-modes-domain-separation}

Les trois modes partagent une même fonction de compression et ne diffèrent que par l’**octet de drapeau** mêlé au vecteur d’initialisation (IV) :

| Mode | Constructeur | Drapeau de domaine | Cas d’usage |
|---|---|---|---|
| hachage sans clé | `Blake3.new()` | (aucun) | adressage par le contenu, condensat générique |
| hachage à clé | `Blake3.new_keyed(&key32)` | `KEYED_HASH` | MAC ; remplace HMAC-BLAKE2 |
| derive_key | `Blake3.new_derive_key(&context_text)` | `DERIVE_KEY_*` | KDF ; remplace HKDF pour les schémas fixés sur BLAKE3 |

La séparation par octet de drapeau garantit que `blake3(x) ≠ blake3_keyed(k, x) ≠ blake3_derive_key(ctx, x)` pour toute entrée — utiliser le mauvais mode pour une clé donnée est structurellement détectable.

### Structure en arbre {#tree-structure}

L’entrée est découpée en **tronçons** (*chunks*) de 1024 octets. Chaque tronçon traite 16 × blocs de 64 octets via la fonction de compression et produit une valeur de chaînage de tronçon (chunk-CV) de 32 octets. Les chunk-CV adjacentes fusionnent par paires via un appel de **compression parent** en une parent-CV ; l’arbre est équilibré selon la disposition canonique de style Bao. `finalize` parcourt le bord droit pour produire le condensat racine de 32 octets (ou, en mode XOF, un flux de longueur indéfinie).

Les arbres sont *parallélisables* : des tronçons indépendants sont compressés en parallèle, et la passe de fusion est un repli logarithmique.

### Répartition vers les backends {#backend-dispatch}

Les boucles chaudes passent par `@intrinsic("verum.crypto.blake3_*")` :

* `verum.crypto.blake3_compress` — fonction de compression mono-bloc. Le choix du backend (amont de l’équipe BLAKE3 / NEON / AVX2 / AVX-512) est sélectionné selon l’ensemble de drapeaux de fonctionnalités à l’exécution lors de l’édition de liens.
* `verum.crypto.blake3_compress_chunks` — traite N tronçons consécutifs en parallèle (utilise les voies SIMD pour le parallélisme au niveau des tronçons).
* `verum.crypto.blake3_compress_parents` — même forme pour la passe de fusion.
* `verum.crypto.blake3_finalize_xof` — extrait `n` octets depuis l’état XOF.

Lorsqu’aucun drapeau de fonctionnalité de backend n’est sélectionné, un chemin de référence en pur Verum (`compress_reference`) assure l’exactitude. Le débit de référence est d’environ 150–400 Mo/s sur x86-64 moderne ; suffisant pour les poignées de main ou le hachage par message, mais pas pour le hachage en masse. Les déploiements en production doivent toujours activer un backend accéléré.

### Constantes {#constants}

```verum
core.hash.crypto.blake3.BLOCK_SIZE   // 64
core.hash.crypto.blake3.CHUNK_SIZE   // 1024
core.hash.crypto.blake3.OUTPUT_SIZE  // 32
core.hash.crypto.blake3.KEY_LEN      // 32
```

### Temps constant / canaux auxiliaires {#constant-time-side-channels}

La compression de BLAKE3 est par construction exempte de branchements et d’accès mémoire dépendant de données secrètes (mélange purement arithmétique sur `UInt32`). L’implémentation respecte cette propriété ; associez le site de *comparaison de sortie* à `core.subtle.constant_time_eq` lorsque vous utilisez BLAKE3 comme MAC (`keyed_hash`).

### Référence {#reference}

* Spécification BLAKE3, « BLAKE3: one function, fast everywhere », O'Connor / Aumasson / Neves / Wilcox-O'Hearn, 2020-01-09. [github.com/BLAKE3-team/BLAKE3-specs](https://github.com/BLAKE3-team/BLAKE3-specs/blob/master/blake3.pdf)
* Brouillon IETF draft-aumasson-blake3-01 (informatif).

## Performance {#performance}

Débit de référence (pur Verum, sans accélération) :

| Plateforme | SHA-256 | SHA-384/512 |
|---|---|---|
| x86_64 (Zen 4, 4,5 GHz) | ~300 Mo/s | ~200 Mo/s |
| ARM Neoverse N1 | ~200 Mo/s | ~150 Mo/s |

Accéléré (`@cfg(feature = "crypto-accel")`) :

| Plateforme | SHA-256 | SHA-384/512 |
|---|---|---|
| x86_64 avec SHA-NI | ~3 Go/s | — (pas d’accélération matérielle dans SHA-NI) |
| x86_64 avec AVX-512 | ~2,5 Go/s | ~2 Go/s |
| ARMv8 FEAT_SHA2 | ~4 Go/s | ~2 Go/s |

Utilisez `update` en flux pour les entrées qui ne tiennent pas aisément en mémoire ; la fonction utilitaire en un appel `digest` n’alloue aucun tampon supplémentaire au-delà de la tranche d’entrée.

## Notes sur les canaux auxiliaires {#side-channel-notes}

- **Sûreté temporelle.** L’implémentation de référence est sans branchement sur les octets d’entrée : la boucle de tours a un nombre fixe d’itérations, et aucune table de consultation n’est indexée par des données secrètes (uniquement des opérations bit à bit et des accès à indices fixes dans H[] / K[]).

- **Extension de longueur.** SHA-256 et SHA-512 sont des hachages de Merkle-Damgård et sont donc vulnérables aux attaques par extension de longueur s’ils sont utilisés directement comme MAC à clé (`hash(key || message)`). Ce n’est PAS un défaut du hachage — c’est une erreur de protocole. Pour l’authentification, utilisez toujours [`core.mac.hmac`](/fr/docs/stdlib/mac), qui est conçu pour résister à l’extension de longueur.

- **Résistance aux collisions.** SHA-256 reste cryptographiquement résistant aux collisions ; les attaques publiques de préimage et de seconde préimage demeurent hors de portée. SHA-1 est déprécié pour les signatures mais reste disponible dans `core.hash.legacy.sha1` pour les protocoles qui l’exigent (Git SHA-1, HMAC-SHA1 historique dans TOTP, etc.).

## Relation avec d’autres modules {#relation-to-other-modules}

- [`core.mac.hmac`](/fr/docs/stdlib/mac) utilise SHA-2 comme fonction de compression.
- [`core.security.kdf.hkdf`](/fr/docs/stdlib/security/kdf) s’appuie sur HMAC-SHA-{256, 384, 512}.
- [`core.net.tls`](/fr/docs/stdlib/net/tls/) utilise SHA-256/SHA-384 dans la dérivation de clés TLS 1.3 et le hachage de transcription.

## Organisation des fichiers {#file-layout}

| Fichier | Rôle |
|---|---|
| `core/hash/checksum/crc32.vr` | CRC-32 / IEEE 802.3 — somme de contrôle non cryptographique |
| `core/hash/checksum/crc32c.vr` | CRC-32C / Castagnoli — somme de contrôle non cryptographique |
| `core/hash/fast/fnv.vr` | FNV-1 et FNV-1a (32 bits et 64 bits) — hachage rapide non cryptographique |
| `core/hash/fast/murmur3.vr` | MurmurHash3 (32 bits et 128 bits) — hachage rapide non cryptographique |
| `core/hash/fast/xxhash.vr` | XXH64 — hachage rapide non cryptographique |
| `core/hash/crypto/sha256.vr` | SHA-256 (FIPS 180-4) |
| `core/hash/crypto/sha384.vr` | SHA-384 (FIPS 180-4, partage `sha512.compress_block`) |
| `core/hash/crypto/sha512.vr` | SHA-512 (FIPS 180-4, expose `compress_block`) |
| `core/hash/crypto/sha3.vr` | SHA3-256, SHA3-512, SHAKE128, SHAKE256 (éponge Keccak-f[1600] FIPS 202) |
| `core/hash/crypto/blake3.vr` | BLAKE3 (condensat sans clé, MAC à clé, KDF, XOF) |
| `core/hash/legacy/sha1.vr` | SHA-1 (compatibilité réseau historique uniquement) |

Les modules faîtiers se trouvent à `core/hash/mod.vr` et `core/hash/{checksum,fast,crypto,legacy}/mod.vr`.

## `crc32` — somme de contrôle non cryptographique {#crc32-non-cryptographic-checksum}

Empaqueté aux côtés de la famille SHA-2 parce qu’il s’agit d’un condensat orienté octets, mais **ce n’est pas un hachage cryptographique** — un adversaire peut trivialement reproduire n’importe quelle somme de contrôle cible. Utilisez SHA-256 ou HMAC lorsque la vérification d’intégrité doit résister à la falsification.

```verum
mount core.hash.checksum.crc32.{Crc32, crc32, crc32_continue};

// en un seul appel
let digest: UInt32 = crc32(b"hello world");

// en flux
let mut h = Crc32.new();
h.update(chunk1);
h.update(chunk2);
let digest: UInt32 = h.finalize();
```

Polynôme standard IEEE 802.3 / RFC 1952 (gzip) `0xEDB88320` avec entrée réfléchie, sortie réfléchie, pré-XOR `0xFFFFFFFF` et XOR final `0xFFFFFFFF`. Correspond à `crc32` de zlib, à l’outil en ligne de commande `crc32`, à `binascii.crc32` de Python et à `crc32fast.hash` de Rust.

## `crc32c` — polynôme de Castagnoli {#crc32c-castagnoli-polynomial}

```verum
mount core.hash.checksum.crc32c.{Crc32c, crc32c};
let digest: UInt32 = crc32c(b"123456789");   // 0xE3069283 (RFC 3720)
```

Polynôme réfléchi `0x82F63B78` (Castagnoli). Meilleures propriétés de détection d’erreurs que CRC-32/IEEE sur les charges utiles de 27..127 bits (Koopman & Chakravarty 2004). Utilisé par SCTP (RFC 4960 §6.8), le condensat de données iSCSI (RFC 7143 §10.4.3), les systèmes de fichiers ext4/btrfs/f2fs/XFS et les sommes de contrôle d’objets Google Cloud Storage. Les instructions matérielles CRC32C SSE4.2 / ARMv8 peuvent accélérer d’un facteur ~10× derrière un intrinsèque ultérieur.

## `xxhash` — hachage rapide non cryptographique XXH64 {#xxhash-xxh64-fast-non-crypto-hash}

```verum
mount core.hash.fast.xxhash.{XxHash64, xxh64};

let h: UInt64 = xxh64(data, seed);

let mut hasher = XxHash64.new(seed);
hasher.update(chunk1);
hasher.update(chunk2);
let h: UInt64 = hasher.finalize();
```

XXH64 de Yann Collet. Le champion de vitesse non cryptographique : ~3 Go/s en pur Verum (accumulateur parallèle à 4 voies pour les entrées ≥ 32 octets ; `seed + PRIME64_5` pour les entrées plus petites ; avalanche finale à 3 tours). La sortie en flux égale toujours celle en un appel — le chemin `update` / `finalize` met en tampon les queues de manière identique.

Utilisé par l’intégrité des fichiers blob de Facebook RocksDB, les sommes de contrôle de contenu du format de trame LZ4, le hachage de colonnes analytiques ClickHouse, rax de Redis et Ceph. **Non** cryptographique — des entrées adversariales entrent trivialement en collision.

## `murmur3` — MurmurHash3 (32 bits + 128 bits) {#murmur3-murmurhash3-32-bit-128-bit}

```verum
mount core.hash.fast.murmur3.{murmur3_32, murmur3_128, Murmur3Hash128};

let h32: UInt32 = murmur3_32(key_bytes, seed);

let h128: Murmur3Hash128 = murmur3_128(key_bytes, seed);
// { high: UInt64, low: UInt64 }
```

Austin Appleby 2011. Compatible sur le fil avec `Murmur3Partitioner` de Cassandra, `Hashing.murmur3_*` de Guava, le partitionnement Apache Spark, Apache Commons Codec et `fastmurmur3` de Rust. Deux variantes — 32 bits pour les tables de hachage, 128 bits (variante x64) lorsque les collisions d’anniversaire à grande échelle comptent.

Même mise en garde « non cryptographique » que pour XXH64 — uniquement pour clés de partition, empreintes de `BloomFilter` et empreintes de déduplication. Utilisez SHA-256 ou HMAC face à des pairs non fiables.

## `fnv` — FNV-1 et FNV-1a (32 bits + 64 bits) {#fnv-fnv-1-and-fnv-1a-32-bit-64-bit}

```verum
mount core.hash.fast.fnv.{fnv1_32, fnv1a_32, fnv1_64, fnv1a_64};

let h32: UInt32 = fnv1a_32(b"short-key");
let h64: UInt64 = fnv1a_64(b"short-key");
```

Hachages non cryptographiques Fowler–Noll–Vo sans aucune table de consultation et à surcoût de démarrage minimal, adaptés aux clés courtes et aux cibles compactes. Préférez `fnv1a_*` (XOR puis multiplication) à `fnv1_*`, sauf si un format réseau exige explicitement FNV-1.

## Références {#references}

- [FIPS PUB 180-4](https://doi.org/10.6028/NIST.FIPS.180-4) — Secure Hash Standard
- [RFC 6234](https://datatracker.ietf.org/doc/html/rfc6234) — SHA-2 informatif
- [Vecteurs de test NIST CAVP](https://csrc.nist.gov/projects/cryptographic-algorithm-validation-program)
