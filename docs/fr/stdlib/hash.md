---
sidebar_position: 6
title: "hash — condensats, regroupés par garantie"
description: "checksum / fast / crypto / legacy. Les quatre ne sont pas interchangeables, et la ligne mount indique celle sur laquelle vous vous appuyez."
status: partial
status_detail: "Les implémentations en pur Verum des sous-modules checksum, fast, crypto et legacy sont couvertes sous l’interpréteur dans core-tests/hash/{checksum,fast,legacy,crypto} par des vecteurs à réponse connue pour IEEE CRC-32, RFC 3720 CRC-32C, FNV, MurmurHash3, XXH64, FIPS 180-4 SHA-1/SHA-2, FIPS 202 SHA-3/SHAKE et BLAKE3 ; la parité AOT native pour les consommateurs de tableaux fixes reste suivie."
locale: "fr"
canonicalId: "stdlib/hash"
canonicalSha256: "82a226db0549d769"
slug: "/fr/docs/stdlib/hash"
---

# `core.hash` — fonctions de hachage, regroupées par la garantie qu’elles offrent {#core-hash-hash-functions-grouped-by-the-guarantee-they-give}

**Anneau 1.5 (`byte-primitive`) — Condensats d’octets en pur Verum sans dépendance à la plateforme ni aux appels système**

Une fonction de hachage se choisit selon la propriété dont vous avez besoin, et
les quatre propriétés ci-dessous ne sont **pas** interchangeables. `core.hash`
est découpé par garantie — et non par famille d’algorithmes ni par époque —
afin que la ligne `mount` sur un site d’appel énonce ce sur quoi l’appelant
s’appuie, et qu’une substitution non sûre soit visible en revue de code sans
ouvrir l’implémentation.

## Choisir une famille de hachage {#choosing-a-hash-family}

| Sous-module | Garantie | Utiliser pour | Ne jamais utiliser pour |
|---|---|---|---|
| `core.hash.checksum` | Détecte la corruption accidentelle | Intégrité réseau et de stockage face au bruit | Tout ce qu’un attaquant touche |
| `core.hash.fast` | Rapide, bien distribué, non cryptographique | Tables de hachage, esquisses, partitionnement, clés de cache | Adressage par le contenu, déduplication, signatures |
| `core.hash.crypto` | Résistant aux collisions et aux préimages | Engagements, signatures, calendriers de clés, adressage par le contenu | — |
| `core.hash.legacy` | Cryptographique par conception, cassé en pratique | Uniquement lorsqu’un protocole réseau impose le condensat exact | Toute propriété de sécurité |
| [`core.mac`](/fr/docs/stdlib/mac) | Authentification de message à clé | Vérifier l’authenticité et l’intégrité avec une clé secrète (HMAC, Poly1305, SipHash) | Adressage par le contenu sans clé ou sommes de contrôle |

## Démarrage rapide {#quick-start}

```verum
mount core.hash.crypto.sha256.{Sha256};
mount core.hash.crypto.blake3.{blake3};
mount core.hash.checksum.crc32c.{crc32c};
mount core.hash.fast.xxhash.{xxh64};

fn main() {
    let payload: &[Byte] = b"verum-stdlib-hash";
    let sha_digest: [Byte; 32] = Sha256.digest(payload);
    let b3_digest: [Byte; 32] = blake3(payload);
    let frame_crc: UInt32 = crc32c(payload);
    let shard_key: UInt64 = xxh64(payload, 0_u64);

    assert_eq(sha_digest.len(), 32);
    assert_eq(b3_digest.len(), 32);
    assert(frame_crc != 0_u32);
    assert(shard_key != 0_u64);
    print(f"crc32c={frame_crc}, xxh64={shard_key}\n");
}
```

## `core.hash.checksum` — `crc32`, `crc32c` {#core-hash-checksum-crc32-crc32c}

Les sommes de contrôle détectent les inversions de bits, les écritures
tronquées et la corruption de support. Elles n’offrent aucune propriété de
sécurité : calculer une seconde entrée ayant le même CRC relève de l’algèbre
linéaire élémentaire. Ne les utilisez que lorsque le modèle de menace est le
bruit accidentel.

### `crc32` — IEEE 802.3 / RFC 1952 {#crc32-ieee-802-3-rfc-1952}

Polynôme réfléchi standard `0xEDB88320` (`POLY`) avec pré-XOR `0xFFFFFFFF` et
XOR final `0xFFFFFFFF`, conforme à zlib, gzip et PNG.

```verum
mount core.hash.checksum.crc32.{Crc32, POLY, crc32, crc32_continue};

// En une passe
let digest: UInt32 = crc32(b"hello world");

// En flux avec consultation non destructive et poursuite
let mut h = Crc32.new();
h.update(b"hello ");
let partial: UInt32 = h.peek();
h.update(b"world");
let final_crc: UInt32 = h.finalize();

// Poursuivre à partir d’un condensat précédemment finalisé
let continued: UInt32 = crc32_continue(partial, b"world");
assert_eq(continued, final_crc);
```

| Élément | Signature | Notes |
|---|---|---|
| `POLY` | `const UInt32 = 0xEDB88320` | Polynôme réfléchi IEEE 802.3 |
| `Crc32.new` | `fn() -> Crc32` | Initialise l’état pré-XOR `0xFFFFFFFF` |
| `Crc32.from_state` | `fn(s: UInt32) -> Crc32` | Initialise l’état interne brut (avant XOR final) |
| `Crc32.update` | `fn(&mut self, chunk: &[Byte])` | Absorbe des octets dans le CRC courant |
| `Crc32.peek` | `fn(&self) -> UInt32` | Renvoie la valeur finalisée après XOR sans consommer l’accumulateur |
| `Crc32.finalize` | `fn(&self) -> UInt32` | Renvoie le condensat final sur 32 bits (`state ^ 0xFFFFFFFF`) |
| `crc32` | `fn(data: &[Byte]) -> UInt32` | CRC-32 en une passe |
| `crc32_continue` | `fn(prev: UInt32, data: &[Byte]) -> UInt32` | Reprend depuis une valeur CRC-32 précédemment finalisée |

### `crc32c` — polynôme de Castagnoli {#crc32c-castagnoli-polynomial}

Polynôme réfléchi `0x82F63B78_u32` (`CRC32C_POLYNOMIAL`). Offre une détection
d’erreurs par distance de Hamming plus robuste que CRC-32 IEEE sur les trames
courtes ; utilisé par SCTP (RFC 4960 §6.8), iSCSI (RFC 7143), ext4/btrfs/XFS et
les sommes de contrôle d’objets dans le nuage.

```verum
mount core.hash.checksum.crc32c.{Crc32c, CRC32C_POLYNOMIAL, crc32c};

let digest: UInt32 = crc32c(b"123456789"); // 0xE3069283 (RFC 3720)

let mut h = Crc32c.new();
h.update(b"12345");
h.update(b"6789");
let out: UInt32 = h.finalize_into();
assert_eq(out, digest);
```

| Élément | Signature | Notes |
|---|---|---|
| `CRC32C_POLYNOMIAL` | `const UInt32 = 0x82F63B78_u32` | Polynôme réfléchi de Castagnoli |
| `Crc32c.new` | `fn() -> Crc32c` | Initialise l’état pré-XOR (`Default`, `Clone`, `PartialEq`, `Eq`, `Debug`) |
| `Crc32c.from_state` | `fn(s: UInt32) -> Crc32c` | Initialise l’état interne brut (avant XOR final) |
| `Crc32c.update` | `fn(&mut self, data: &[Byte])` | Absorbe des octets |
| `Crc32c.peek` | `fn(&self) -> UInt32` | Consultation non destructive de la somme de contrôle finalisée en cours |
| `Crc32c.finalize` | `fn(&self) -> UInt32` | Finalisation non consommante |
| `Crc32c.finalize_into` | `fn(self) -> UInt32` | Finalisation consommante |
| `crc32c` | `fn(data: &[Byte]) -> UInt32` | CRC-32C en une passe |
| `crc32c_continue` | `fn(previous: UInt32, data: &[Byte]) -> UInt32` | Reprend depuis une valeur CRC-32C précédemment finalisée |

## `core.hash.fast` — `fnv`, `murmur3`, `xxhash` {#core-hash-fast-fnv-murmur3-xxhash}

Hachages rapides, sans clé et non cryptographiques pour les tables de hachage,
esquisses de cardinalité, le partitionnement et les clés de cache.

:::warning{title="Risque d’inondation par collisions (hash-flooding)"}
Parce que ces hachages sont sans clé et publics, un attaquant qui maîtrise les
clés peut provoquer des collisions délibérées et dégrader les recherches en
table de hachage en temps linéaire. À travers des frontières non fiables,
utilisez un hachage à clé avec [`core.mac.hmac`](/fr/docs/stdlib/mac) ou
ensemencez depuis [`core.random.secure`](/fr/docs/stdlib/random).
:::

### `xxhash` — XXH64 {#xxhash-xxh64}

Le hachage 64 bits de Yann Collet utilisant un accumulateur à 4 voies pour les
entrées d’au moins 32 octets et un finaliseur d’avalanche à 3 tours. Les chemins
en flux et en une passe produisent des condensats identiques.

```verum
mount core.hash.fast.xxhash.{XxHash64, xxh64};

let h: UInt64 = xxh64(data, seed);

let mut hasher = XxHash64.new(seed);
hasher.update(chunk1);
hasher.update(chunk2);
let streamed: UInt64 = hasher.finalize();
```

### `murmur3` — MurmurHash3 (32 bits et 128 bits x64) {#murmur3-murmurhash3-32-bit-and-128-bit-x64}

Compatible au niveau filaire avec `Murmur3Partitioner` de Cassandra, Guava et le
partitionnement Apache Spark.

```verum
mount core.hash.fast.murmur3.{murmur3_32, murmur3_128, Murmur3Hash128};

public type Murmur3Hash128 is {
    public high: UInt64,
    public low: UInt64,
};

let h32: UInt32 = murmur3_32(key_bytes, seed_u32);
let h128: Murmur3Hash128 = murmur3_128(key_bytes, seed_u64);
let hi: UInt64 = h128.high();
let lo: UInt64 = h128.low();
```

`Murmur3Hash128` stocke `high: UInt64` et `low: UInt64`, accessibles via
`high(&self) -> UInt64` et `low(&self) -> UInt64`, et implémente `Clone`,
`PartialEq`, `Eq` et `Debug`. `Crc32`, `Crc32c`, `Fnv1a32` et `Fnv1a64`
implémentent `Default`, `Clone`, `PartialEq`, `Eq` et `Debug` ; `XxHash64`
implémente `Default` (graine `0`), `Clone` et `Debug`.

### `fnv` — FNV-1 et FNV-1a (32 bits et 64 bits) {#fnv-fnv-1-and-fnv-1a-32-bit-and-64-bit}

Hachages Fowler–Noll–Vo sans table avec un état minimal, adaptés aux clés
courtes. Préférez FNV-1a (XOR puis multiplication) à FNV-1 sauf si un format
filaire impose explicitement FNV-1.

```verum
mount core.hash.fast.fnv.{
    FNV_OFFSET_32, FNV_PRIME_32, FNV_OFFSET_64, FNV_PRIME_64,
    fnv1_32, fnv1a_32, fnv1_64, fnv1a_64,
    Fnv1a32, Fnv1a64,
};

let one_shot: UInt64 = fnv1a_64(b"short-key");

let mut h = Fnv1a64.new();
h.update(b"short-");
h.update(b"key");
assert_eq(h.finalize(), one_shot);
```

| Élément | Signature | Notes |
|---|---|---|
| `FNV_OFFSET_32`, `FNV_PRIME_32` | Constantes `UInt32` (`0x811C9DC5`, `0x01000193`) | Base et nombre premier FNV 32 bits standard |
| `FNV_OFFSET_64`, `FNV_PRIME_64` | Constantes `UInt64` (`0xCBF29CE484222325`, `0x100000001B3`) | Base et nombre premier FNV 64 bits standard |
| `fnv1_32`, `fnv1a_32` | `fn(data: &[Byte]) -> UInt32` | FNV-1 / FNV-1a 32 bits en une passe |
| `fnv1_64`, `fnv1a_64` | `fn(data: &[Byte]) -> UInt64` | FNV-1 / FNV-1a 64 bits en une passe |
| `Fnv1a32`, `Fnv1a64` | `new()`, `update(&mut self, &[Byte])`, `finalize(&self)` | Hacheurs FNV-1a en flux |

## `core.hash.legacy` — `sha1` {#core-hash-legacy-sha1}

:::caution{title="Cassé cryptographiquement pour la résistance aux collisions"}
La résistance aux collisions de SHA-1 est cassée en pratique (y compris pour les
collisions à préfixe choisi). N’utilisez jamais `core.hash.legacy.sha1` pour des
signatures numériques, certificats, engagements ou déduplication par adresse de
contenu. Ne l’utilisez que lorsqu’un protocole filaire externe impose des octets
SHA-1 (tels que la poignée de main WebSocket `Sec-WebSocket-Accept` de la
RFC 6455 ou l’interopérabilité avec d’anciens objets Git).
:::

```verum
mount core.hash.legacy.sha1.{Sha1, SHA1_DIGEST_SIZE, SHA1_BLOCK_SIZE};

let one_shot: [Byte; 20] = Sha1.digest(b"abc");

let mut h = Sha1.new();
h.update(b"ab");
h.update(b"c");
let streamed: [Byte; 20] = h.finalize();
```

| Élément | Signature | Notes |
|---|---|---|
| `SHA1_DIGEST_SIZE` | `const Int = 20` | Taille de condensat sur 160 bits |
| `SHA1_BLOCK_SIZE` | `const Int = 64` | Taille de bloc sur 512 bits |
| `Sha1.new` | `fn() -> Sha1` | Crée un nouvel état en flux (`Default`) |
| `Sha1.fork` | `fn(&self) -> Sha1` | Clone l’état en cours de flux pour le partage de préfixe |
| `Sha1.update` | `fn(&mut self, data: &[Byte])` | Absorbe les octets d’entrée |
| `Sha1.finalize` | `fn(mut self) -> [Byte; 20]` | Consomme l’état et renvoie le condensat de 20 octets |
| `Sha1.digest` | `fn(data: &[Byte]) -> [Byte; 20]` | SHA-1 en une passe |

## `core.hash.crypto` — les condensats résistants aux collisions {#core-hash-crypto-the-collision-resistant-digests}

:::caution{title="Périmètre de vérification par backend"}
Sous l’interpréteur VBC, `core-tests/hash/{checksum,fast,legacy,crypto}`
vérifient CRC-32, CRC-32C, FNV, MurmurHash3, XXH64, SHA-1, SHA-256, SHA-384,
SHA-512, SHA3-256, SHA3-512, SHAKE128, SHAKE256 et BLAKE3 (sans clé, arbre
multi-blocs, MAC à clé, KDF et XOF) par rapport aux vecteurs de référence.

Cela n’établit pas une certification CAVP complète ni une parité AOT native
sur chaque consommateur ; les consommateurs natifs de tableaux fixes conservent
des [limites de stockage et de flux de contrôle](/fr/docs/architecture/codegen#storage-of-array-call-results).
Validez chaque algorithme et chaque backend cibles séparément.
:::

Trois familles de hachage résistantes aux collisions sont fournies en pur Verum
à l’aide d’une arithmétique entière sans branchement et sans aucune dépendance C
externe :

- **SHA-2** (`sha256`, `sha384`, `sha512`) — FIPS PUB 180-4. Choix par défaut
  pour TLS 1.3, les signatures et les condensats filaires standard.
- **SHA-3 et SHAKE** (`sha3`) — éponge Keccak-f[1600] FIPS PUB 202
  (`Sha3_256`, `Sha3_512`, `Shake128`, `Shake256`). Utilisé par les schémas
  post-quantiques (ML-KEM, ML-DSA, SLH-DSA) et les charges à sortie extensible
  (XOF).
- **BLAKE3** (`blake3`) — hachage arborescent rapide doté des modes sans clé,
  MAC à clé, KDF à liaison contextuelle et XOF.

| Algorithme | Bloc / débit | Sortie | Usage typique |
|---|---|---|---|
| SHA-256 | 64 o | 32 o | HKDF par défaut TLS 1.3, signatures, identifiants d’entrée Rekor |
| SHA-384 | 128 o | 48 o | `TLS_AES_256_GCM_SHA384`, ML-DSA-65 |
| SHA-512 | 128 o | 64 o | Hachage interne Ed25519, HKDF-SHA512 |
| SHA3-256 | 136 o (débit) | 32 o | Condensat éponge FIPS 202, calendriers de clés post-quantiques |
| SHA3-512 | 72 o (débit) | 64 o | Condensat éponge large FIPS 202 |
| SHAKE128 / SHAKE256 | 168 o / 136 o (débit) | Arbitraire (XOF) | Expansion de matrices et de graines ML-KEM / ML-DSA |
| BLAKE3 | 64 o | 32 o / arbitraire (XOF) | Adressage par le contenu, engagements de Merkle, flux rapide |

### Surface d’API SHA-2 {#sha-2-api-surface}

```verum
mount core.hash.crypto.sha256.{Sha256, BLOCK_SIZE, OUTPUT_SIZE, H_INIT, K, digest};
mount core.hash.crypto.sha384.{Sha384};
mount core.hash.crypto.sha512.{Sha512, compress_block};

// État en flux
let mut s: Sha256 = Sha256.new();
s.update(b"prefix");

// Fork copie les mots de chaînage, le compteur d’octets et le bloc partiel pour le partage de préfixe
let mut branch = s.fork();
branch.update(b"-a");
let digest_a: [Byte; 32] = branch.finalize();

s.update(b"-b");
let digest_b: [Byte; 32] = s.finalize();

// En une passe
let one_shot: [Byte; 32] = Sha256.digest(b"abc");
```

| Module | Constantes | Méthodes en flux | En une passe / assistants |
|---|---|---|---|
| `core.hash.crypto.sha256` | `BLOCK_SIZE = 64`, `OUTPUT_SIZE = 32`, `H_INIT`, `K` | `Sha256.new()` (`Default`), `fork(&self)`, `update(&mut self, &[Byte])`, `finalize(self) -> [Byte; 32]` | `Sha256.digest(&[Byte])`, libre `digest(&[Byte])` |
| `core.hash.crypto.sha384` | `BLOCK_SIZE = 128`, `OUTPUT_SIZE = 48` | `Sha384.new()` (`Default`), `fork(&self)`, `update(&mut self, &[Byte])`, `finalize(self) -> [Byte; 48]` | `Sha384.digest(&[Byte])`, libre `digest(&[Byte])` |
| `core.hash.crypto.sha512` | `BLOCK_SIZE = 128`, `OUTPUT_SIZE = 64` | `Sha512.new()` (`Default`), `fork(&self)`, `update(&mut self, &[Byte])`, `finalize(self) -> [Byte; 64]` | `Sha512.digest(&[Byte])`, libre `digest(&[Byte])`, `compress_block(&mut [UInt64; 8], &[Byte; 128])` |

`Sha384` réutilise les assistants internes `compress_words_buf` et
`compress_words_slice` de `core.hash.crypto.sha512` avec les valeurs
initiales de FIPS 180-4 §5.3.4 et tronque la sortie à 48 octets.

```verum
mount core.hash.crypto.sha256.{Sha256};
mount core.io.{Read, IoError};

fn hash_stream<R: Read>(reader: &mut R) -> Result<[Byte; 32], IoError> {
    let mut s = Sha256.new();
    let mut buf: [Byte; 8192] = [0; 8192];
    loop {
        let n = reader.read(&mut buf)?;
        if n == 0 { break; }
        s.update(&buf[..n]);
    }
    Result.Ok(s.finalize())
}
```

### Vecteurs de test SHA-2 standard {#standard-sha-2-test-vectors}

Sorties attendues de référence FIPS 180-4 pour l’auto-vérification (et non une
revendication de certification CAVP complète sur chaque backend) :

| Entrée | Sortie SHA-256 (hex) |
|---|---|
| `""` | `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855` |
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

---

## SHA-3 et SHAKE (FIPS PUB 202) {#sha-3-and-shake-fips-pub-202}

`core.hash.crypto.sha3` implémente l’éponge Keccak-f[1600] en pur Verum pour les
condensats à longueur fixe (`Sha3_256`, `Sha3_512`) et les fonctions à sortie
extensible (`Shake128`, `Shake256`).

```verum
mount core.hash.crypto.sha3.{
    Sha3_256, Sha3_512, Shake128, Shake256,
    sha3_256, sha3_512, shake128, shake256,
    SHA3_256_RATE, SHA3_256_OUTPUT_SIZE,
    SHA3_512_RATE, SHA3_512_OUTPUT_SIZE,
    SHAKE128_RATE, SHAKE256_RATE,
};

// Condensats de longueur fixe en une passe (tableau ou List<Byte>)
let d256: [Byte; 32] = sha3_256(b"abc");
let d256_list: List<Byte> = Sha3_256.digest_list(b"abc");
let d512: [Byte; 64] = sha3_512(b"abc");

// SHA3-256 en flux
let mut s = Sha3_256.new();
s.update(b"hello ");
s.update_byte(0x77_u8);
let out_list: List<Byte> = s.finalize_list();

// Sortie extensible (XOF) via SHAKE256
let mut xof = Shake256.new();
xof.update(b"domain-seed");
let first_32: List<Byte> = xof.squeeze(32);
let next_byte: Byte = xof.squeeze_byte();
let mut buf: List<Byte> = List.new();
xof.squeeze_into(&mut buf, 64);

// XOF en une passe
let derived: List<Byte> = Shake256.xof(b"domain-seed", 64);
```

| Type / Fonction | API | Notes |
|---|---|---|
| `Sha3_256` | `new()`, `fork(&self)`, `update(&mut self, &[Byte])`, `update_byte(&mut self, Byte)`, `finalize(mut self) -> [Byte; 32]`, `finalize_list(&mut self) -> List<Byte>`, `digest(&[Byte]) -> [Byte; 32]`, `digest_list(&[Byte]) -> List<Byte>` | Débit `SHA3_256_RATE` (136 o), sortie `SHA3_256_OUTPUT_SIZE` (32 o) |
| `Sha3_512` | Même surface avec sortie `[Byte; 64]` | Débit `SHA3_512_RATE` (72 o), sortie `SHA3_512_OUTPUT_SIZE` (64 o) |
| `Shake128`, `Shake256` | `new()`, `fork(&self)`, `update(&mut self, &[Byte])`, `update_byte(&mut self, Byte)`, `squeeze(&mut self, out_len: Int) -> List<Byte>`, `squeeze_into(&mut self, dst: &mut List<Byte>, out_len: Int)`, `squeeze_byte(&mut self) -> Byte`, `xof(data: &[Byte], out_len: Int) -> List<Byte>` | Débits `SHAKE128_RATE` (168 o) et `SHAKE256_RATE` (136 o) |
| Raccourcis libres | `sha3_256`, `sha3_512`, `shake128`, `shake256` | Enveloppes au niveau module sur `.digest` et `.xof` |

Appeler `update` ou `update_byte` sur une instance de `Shake128` ou `Shake256`
après le début de l’extraction (`squeeze`) provoque une panique.

---

## BLAKE3 {#blake3}

BLAKE3 fournit une primitive unique de compression arborescente à 7 tours prenant
en charge trois modes séparés par domaine (condensat sans clé, MAC à clé et
KDF à liaison contextuelle) ainsi qu’une sortie XOF de longueur arbitraire.

### Choisir BLAKE3 vs SHA-2 {#choosing-blake3-vs-sha-2}

| Propriété | BLAKE3 | SHA-2 |
|---|---|---|
| Compression arborescente | Oui | Non |
| Mode MAC à clé natif | Oui (`blake3_keyed`) | Nécessite une enveloppe HMAC |
| KDF à liaison contextuelle natif | Oui (`blake3_derive_key`) | Nécessite une enveloppe HKDF |
| Sortie extensible (XOF) | Oui (`finalize_xof`) | Non |
| Suites cryptographiques FIPS 180-4 / TLS 1.3 | Non | Oui |

### Surface d’API {#api-surface}

```verum
mount core.hash.crypto.blake3.{
    Blake3, blake3, blake3_keyed, blake3_derive_key,
    BLOCK_SIZE, CHUNK_SIZE, OUTPUT_SIZE, KEY_LEN,
};

// Hachage sans clé en une passe
let h: [Byte; 32] = blake3(b"hello world");

// Hachage à clé (mode MAC)
let mac: [Byte; 32] = blake3_keyed(&key32, b"message");

// KDF à liaison contextuelle
let ctx = Text.from("my-app v1 token-signing");
let subkey: [Byte; 32] = blake3_derive_key(&ctx, &master_key);

// En flux
let mut s = Blake3.new();
s.update(chunk_a);
s.update(chunk_b);
let digest: [Byte; 32] = s.finalize();

// XOF — sortie de longueur arbitraire dans une tranche ou une List<Byte> fraîchement allouée
let mut xof = Blake3.new();
xof.update(seed);
let mut output: [Byte; 1024] = [0; 1024];
xof.finalize_xof(&mut output);

let mut xof2 = Blake3.default();
xof2.update(seed);
let derived_bytes: List<Byte> = xof2.finalize_xof_list(64);
```

| Mode | Constructeur | Séparation de domaine | Cas d’usage |
|---|---|---|---|
| Condensat sans clé | `Blake3.new()` | VI par défaut | Adressage par le contenu, arbres de Merkle, condensat générique |
| MAC à clé | `Blake3.new_keyed(key: &[Byte; 32])` | Drapeau `KEYED_HASH` | Étiquettes authentifiées |
| Dérivation de clé | `Blake3.new_derive_key(context: &Text)` | Drapeaux `DERIVE_KEY_*` | Sous-clés indépendantes par chaîne de contexte |

Constantes : `BLOCK_SIZE = 64`, `CHUNK_SIZE = 1024`, `OUTPUT_SIZE = 32`,
`KEY_LEN = 32`. La fonction de compression bas niveau est également exposée sous
le nom `compress_reference`.

### Implémentation {#backend-dispatch}

`core.hash.crypto.blake3` exécute une unique implémentation séquentielle en pur
Verum sur des blocs de 1024 octets et des fusions parentales équilibrées en
arithmétique `UInt32` en temps constant. Un code pur Verum identique s’exécute
tant sous l’interpréteur VBC que sur le backend AOT natif sans dépendance à une
bibliothèque C ou SIMD externe.

### Notes sur les canaux auxiliaires {#side-channel-notes}

- **Vérification d’étiquette MAC :** lors de l’utilisation de `blake3_keyed`
  comme MAC, comparez toujours les étiquettes avec
  [`core.subtle.constant_time.constant_time_eq`](/fr/docs/stdlib/subtle),
  jamais avec `==`.
- **Extension de longueur :** SHA-256 et SHA-512 sont des hachages de
  Merkle–Damgård et sont vulnérables à l’extension de longueur s’ils sont
  utilisés à tort sous la forme `hash(key || msg)`. Utilisez toujours
  [`core.mac.hmac`](/fr/docs/stdlib/mac) pour l’authentification SHA-2 à clé.
  (SHA-3, SHAKE et BLAKE3 sont immunisés par construction contre l’extension de
  longueur.)

## Statut et organisation des fichiers {#status-file-layout}

| Fichier | Statut | Rôle |
|---|---|---|
| `core/hash/checksum/crc32.vr` | **partial** | [core-tests/hash/checksum](https://github.com/verum-lang/verum/tree/main/core-tests/hash/checksum) — somme de contrôle CRC-32 / IEEE 802.3 |
| `core/hash/checksum/crc32c.vr` | **partial** | [core-tests/hash/checksum](https://github.com/verum-lang/verum/tree/main/core-tests/hash/checksum) — somme de contrôle CRC-32C / Castagnoli (RFC 3720) |
| `core/hash/fast/fnv.vr` | **partial** | [core-tests/hash/fast](https://github.com/verum-lang/verum/tree/main/core-tests/hash/fast) — FNV-1 et FNV-1a (32 bits et 64 bits, en une passe et en flux) |
| `core/hash/fast/murmur3.vr` | **partial** | [core-tests/hash/fast](https://github.com/verum-lang/verum/tree/main/core-tests/hash/fast) — MurmurHash3 (32 bits et 128 bits x64) |
| `core/hash/fast/xxhash.vr` | **partial** | [core-tests/hash/fast](https://github.com/verum-lang/verum/tree/main/core-tests/hash/fast) — hachage rapide non cryptographique XXH64 |
| `core/hash/crypto/sha256.vr` | **partial** | [core-tests/hash/crypto](https://github.com/verum-lang/verum/tree/main/core-tests/hash/crypto) — SHA-256 (FIPS 180-4) |
| `core/hash/crypto/sha384.vr` | **partial** | [core-tests/hash/crypto](https://github.com/verum-lang/verum/tree/main/core-tests/hash/crypto) — SHA-384 (FIPS 180-4, partage `sha512.compress_block`) |
| `core/hash/crypto/sha512.vr` | **partial** | [core-tests/hash/crypto](https://github.com/verum-lang/verum/tree/main/core-tests/hash/crypto) — SHA-512 (FIPS 180-4, expose `compress_block`) |
| `core/hash/crypto/sha3.vr` | **partial** | [core-tests/hash/crypto](https://github.com/verum-lang/verum/tree/main/core-tests/hash/crypto) — SHA3-256, SHA3-512, SHAKE128, SHAKE256 (FIPS 202 Keccak-f[1600]) |
| `core/hash/crypto/blake3.vr` | **partial** | [core-tests/hash/crypto](https://github.com/verum-lang/verum/tree/main/core-tests/hash/crypto) — BLAKE3 (sans clé, à clé, KDF, XOF) |
| `core/hash/legacy/sha1.vr` | **partial** | [core-tests/hash/legacy](https://github.com/verum-lang/verum/tree/main/core-tests/hash/legacy) — SHA-1 (compatibilité filaire historique uniquement) |

## Voir aussi {#see-also}

- [`core.mac`](/fr/docs/stdlib/mac) — HMAC-SHA-{1, 256, 384, 512} à clé et Poly1305
- [`core.subtle`](/fr/docs/stdlib/subtle) — `core.subtle.constant_time.constant_time_eq` et mise à zéro volatile
- [`core.security.kdf`](/fr/docs/stdlib/security/kdf) — dérivation de clés HKDF, PBKDF2 et Argon2id
- [`core.random`](/fr/docs/stdlib/random) — générateurs CSPRNG et PRNG initialisés par graine
- [FIPS PUB 180-4](https://doi.org/10.6028/NIST.FIPS.180-4), [FIPS PUB 202](https://doi.org/10.6028/NIST.FIPS.202) et [spécification BLAKE3](https://github.com/BLAKE3-team/BLAKE3-specs/blob/master/blake3.pdf)
