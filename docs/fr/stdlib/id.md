---
sidebar_position: 10
title: "id — identifiants uniques"
description: "Générateurs et analyseurs d’identifiants UUID (v4 et v7), ULID, NanoID et Snowflake 64 bits, ainsi que critères de choix."
status: partial
status_detail: "Les suites d’analyse, de disposition, d’implémentations de protocoles (Eq/Ord/Clone/Display/Debug) et de génération pour UUID, ULID, NanoID et Snowflake disposent d’une couverture partielle dans l’interpréteur via core-tests/base/{uuid,ulid,nanoid,snowflake} et toutes les suites core-tests/id/{protocols,nanoid,snowflake,ulid,uuid} ; la parité AOT native reste suivie."
locale: "fr"
canonicalId: "stdlib/id"
canonicalSha256: "318608bda4b7e641"
slug: "/fr/docs/stdlib/id"
---

# `core.id` — Identifiants uniques {#core-id-unique-identifiers}

`core.id` fournit quatre générateurs d’identifiants à l’**Anneau 2 (data)** : UUID RFC 9562 (`uuid`), ULID Base32 de Crockford (`ulid`), NanoID sûrs pour les URL (`nanoid`) et identifiants Snowflake 64 bits (`snowflake`).

`core.id` ne possède **aucune réexportation racine** — importez toujours depuis le sous-module spécifique (`core.id.uuid`, `core.id.ulid`, `core.id.nanoid` ou `core.id.snowflake`).

## Choisir un format d’identifiant {#choosing-an-identifier-format}

| Module | Taille | Texte canonique | Ordonné dans le temps | Source d’entropie | Coordination | Idéal pour |
| --- | --- | --- | --- | --- | --- | --- |
| `core.id.uuid` (v4) | 128 bits | 36 car. (`8-4-4-4-12` hex) | Non | CSPRNG OS (122 bits) | Aucune | Interopérabilité inter-systèmes où l’heure de création doit rester cachée. |
| `core.id.uuid` (v7) | 128 bits | 36 car. (`8-4-4-4-12` hex) | Oui (ms + compteur atomique 12 bits) | CSPRNG OS (62 bits) | Aucune | Clés primaires de bases relationnelles (localité B-arbre) et interopérabilité RFC 9562. |
| `core.id.ulid` | 128 bits | 26 car. (Base32 de Crockford) | Oui (48 bits ms) | CSPRNG OS (80 bits) | Aucune | Clés compactes triées par temps, sûres pour les URL et faciles à copier-coller. |
| `core.id.nanoid` | Configurable (~126 bits par défaut) | 21 car. (`A-Za-z0-9_-` par défaut) | Non | CSPRNG OS (échantillonnage par rejet) | Aucune | Slugs d’URL courts, jetons de ressources publiques, alphabets personnalisés. |
| `core.id.snowflake` | 64 bits | Entier non signé 64 bits | Oui (41 bits ms + séquence 12 bits) | **Aucune** (horloge + travailleur + séquence) | `worker_id` unique (`0..=1023`) par nœud | Clés primaires entières compactes sur 8 octets et clés de partition dans des flottes fragmentées. |

## Démarrage rapide {#quick-start}

Générez des identifiants RFC 9562 UUIDv7 monotones et effectuez l’aller-retour de leurs représentations textuelles canoniques aux côtés d’ULID Base32 de Crockford déterministes :

```verum
mount core.id.uuid.{v7, parse};
mount core.id.ulid.{Ulid, from_parts};

fn main() {
    // Time-ordered, intra-millisecond monotonic RFC 9562 UUIDv7
    let a = v7();
    let b = v7();
    assert_eq(a.version(), 7);
    assert(a < b);

    let wire = a.to_text();
    assert_eq(parse(&wire).unwrap(), a);

    // Deterministic 26-char Crockford Base32 ULID fixture & parse round-trip
    let u = from_parts(1_700_000_000_000, 42);
    let decoded = Ulid.parse(&u.to_text()).unwrap();
    assert_eq(decoded.timestamp_ms(), 1_700_000_000_000_u64);
    assert_eq(decoded, u);
}
```

## `core.id.uuid` — UUID RFC 9562 {#core-id-uuid-rfc-9562-uuids}

`core.id.uuid` génère, formate, analyse et ordonne des UUID sur 128 bits. `Uuid` stocke deux moitiés de 64 bits de manière privée et implémente `Clone`, `PartialEq`, `Eq`, `Ord` (ordre lexicographique sur 16 octets grand-boutistes en ordre réseau), `Display` (hexadécimal canonique `8-4-4-4-12` minuscule) et `Debug`.

- **Version 4 (`Uuid.new_v4` / `v4`) :** 122 bits d’entropie CSPRNG OS plus les bits RFC 9562 de version (`0b0100`) et de variante (`0b10`).
- **Version 7 (`Uuid.new_v7` / `v7`) :** horodatage Unix en millisecondes sur 48 bits (depuis `SystemTime.now()`), version sur 4 bits (`0b0111`), un **compteur monotone atomique sur 12 bits à l’échelle du processus** (`rand_a`, selon RFC 9562 §6.2 Méthode 1), variante sur 2 bits (`0b10`) et 62 bits aléatoires CSPRNG (`rand_b`). Les identifiants émis dans la même milliseconde préservent l’ordre d’émission ; si l’horloge murale recule, la milliseconde stockée reste stable et avance le compteur jusqu’à ce que l’horloge la rattrape. Au-delà de 4 096 identifiants v7 dans une même milliseconde, le générateur relit l’horloge et attend la milliseconde suivante plutôt que de consommer les bits `rand_b`.

### Référence de l’API UUID {#uuid-api-reference}

| Élément | Signature | Description |
| --- | --- | --- |
| `Uuid.new_v4` / `v4` | `fn new_v4() -> Uuid` | Génère un UUID v4 aléatoire via `core.sys.common.random_bytes`. |
| `Uuid.new_v7` / `v7` | `fn new_v7() -> Uuid` | Génère un UUID v7 ordonné dans le temps et monotone au sein d’une milliseconde. |
| `Uuid.nil` / `nil` | `fn nil() -> Uuid` | Renvoie l’UUID nul tout à zéro (`00000000-0000-0000-0000-000000000000`, RFC 9562 §5.9). |
| `Uuid.max` / `max` | `fn max() -> Uuid` | Renvoie l’UUID maximal tout à un (`ffffffff-ffff-ffff-ffff-ffffffffffff`, RFC 9562 §5.10). |
| `Uuid.is_nil` / `Uuid.is_max` | `fn ...(&self) -> Bool` | Vérifie si les 128 bits sont tous à zéro (`nil`) ou tous à un (`max`). |
| `Uuid.from_bytes` | `fn from_bytes(buf: &[Byte; 16]) -> Uuid` | Construit à partir de 16 octets grand-boutistes. |
| `Uuid.parse` / `parse` | `fn parse(s: &Text) -> Result<Uuid, UuidError>` | Analyse une chaîne hexadécimale canonique de 36 caractères avec tirets (majuscules ou minuscules). Exige `-` aux décalages d’octets 8, 13, 18 et 23. |
| `Uuid.version` | `fn version(&self) -> Int` | Extrait le quartet de version sur 4 bits (`0..=15` ; `4` pour v4, `7` pour v7). |
| `Uuid.to_bytes` | `fn to_bytes(&self) -> [Byte; 16]` | Sérialise en 16 octets grand-boutistes. |
| `Uuid.to_text` | `fn to_text(&self) -> Text` | Formate en hexadécimal canonique `8-4-4-4-12` minuscule avec tirets. |
| `UuidError` | `{ position: Int, message: Text }` (champs privés) | Erreur d’analyse implémentant `Display`, `Debug`, `PartialEq` et `Eq`. |

### Exemple UUID {#uuid-example}

```verum
mount core.id.uuid.{Uuid, v4, v7, parse};

fn main() {
    let a = v7();
    let b = v7();
    assert_eq(a.version(), 7);
    assert(a < b);

    let token = v4();
    let wire = token.to_text();
    let decoded = parse(&wire).unwrap();
    assert_eq(token, decoded);

    // Ordre lexicographique des octets : 0x7f... se trie avant 0x80...
    let lo = Uuid.parse(&"7fffffff-ffff-ffff-ffff-ffffffffffff").unwrap();
    let hi = Uuid.parse(&"80000000-0000-0000-0000-000000000000").unwrap();
    assert(lo < hi);
}
```

## `core.id.ulid` — ULID Base32 de Crockford {#core-id-ulid-crockford-base32-ulids}

Un ULID compacte un horodatage Unix en millisecondes sur 48 bits suivi de 80 bits d’aléatoire CSPRNG OS dans 128 bits, rendus sous forme de 26 caractères Base32 de Crockford en majuscules (`0-9`, `A-Z` hors `I`, `L`, `O`, `U`).

`Ulid.parse` et `parse` acceptent une entrée Base32 de Crockford insensible à la casse et associent les alias `I`/`L` à `1` et `O` à `0`. Le premier chiffre doit décoder vers `0..=7` ; les valeurs `8..=31` dépassent 128 bits et renvoient `UlidError.Overflow` conformément à la [spécification ULID](https://github.com/ulid/spec#overflow-errors-when-parsing-base32-strings).

### Référence de l’API ULID {#ulid-api-reference}

| Élément | Signature | Description |
| --- | --- | --- |
| `ULID_ALPHABET` | `const ULID_ALPHABET: [Byte; 32]` | Alphabet Base32 de Crockford canonique de 32 octets. |
| `Ulid.new` / `Ulid.now` / `generate` | `fn new() -> Ulid` | Génère un nouvel ULID à partir de `SystemTime.now()` et de 10 octets CSPRNG OS. |
| `Ulid.parse` / `parse` | `fn parse(s: &Text) -> Result<Ulid, UlidError>` | Décode une chaîne Base32 de Crockford de 26 caractères. |
| `Ulid.from_parts` | `fn from_parts(timestamp_ms: UInt64, rand: &[Byte; 10]) -> Ulid` | Construit à partir d’un horodatage explicite sur 48 bits et d’une charge aléatoire de 10 octets. Panique si `timestamp_ms > 0xFFFFFFFFFFFF_u64`. |
| `Ulid.from_parts_seeded` | `fn from_parts_seeded(timestamp_ms: UInt64, rand_seed: UInt64) -> Ulid` | Constructeur de test déterministe plaçant les 8 octets petit-boutistes de `rand_seed` dans les 8 premiers octets aléatoires (les 2 derniers octets à zéro). |
| `from_parts` *(fonction libre)* | `fn from_parts(timestamp_ms: Int, rand_seed: Int) -> Ulid` | Alias en fonction libre pour `Ulid.from_parts_seeded` (ramenant les entrées négatives à `0_u64`). |
| `Ulid.nil` | `fn nil() -> Ulid` | Renvoie l’ULID nul tout à zéro (`00000000000000000000000000`). |
| `Ulid.is_nil` | `fn is_nil(&self) -> Bool` | Renvoie `true` si et seulement si les 128 bits sont tous à zéro. |
| `Ulid.from_bytes` | `fn from_bytes(buf: &[Byte; 16]) -> Ulid` | Construit à partir de 16 octets grand-boutistes (horodatage de 6 octets + aléatoire de 10 octets). |
| `Ulid.to_bytes` | `fn to_bytes(&self) -> [Byte; 16]` | Sérialise en 16 octets grand-boutistes. |
| `Ulid.timestamp_ms` | `fn timestamp_ms(&self) -> UInt64` | Extrait l’horodatage Unix en millisecondes sur 48 bits. |
| `Ulid.to_text` | `fn to_text(&self) -> Text` | Formate en 26 caractères Base32 de Crockford en majuscules (également utilisé par `Display`). |
| `UlidError` | `InvalidLength(Int)` ou `InvalidCharacter(Byte)` ou `Overflow` | Erreur d’analyse implémentant `Display`, `Debug`, `PartialEq` et `Eq`. |

`Ulid` implémente `Clone`, `PartialEq`, `Eq`, `Ord` (ordre lexicographique grand-boutiste sur 128 bits correspondant à Base32 de Crockford), `Display` et `Debug`.

:::caution{title="Ulid.from_parts vs fonction libre from_parts"}
La méthode statique `Ulid.from_parts(timestamp_ms: UInt64, rand: &[Byte; 10])` prend un tableau aléatoire explicite de 10 octets, tandis que la fonction libre `core.id.ulid.from_parts(timestamp_ms: Int, rand_seed: Int)` délègue à `Ulid.from_parts_seeded`.
:::

### Exemple ULID {#ulid-example}

```verum
mount core.id.ulid.{Ulid, UlidError, from_parts};

fn main() {
    let parsed = Ulid.parse(&"014d2pf2db20s58xmrqbefw492").unwrap();
    assert_eq(parsed.timestamp_ms(), 0x0123456789ab_u64);
    assert_eq(parsed.to_text(), "014D2PF2DB20S58XMRQBEFW492");
    assert(Ulid.parse(&"80000000000000000000000000") is Result.Err(UlidError.Overflow));

    // Montage de test déterministe via la fonction libre amorcée :
    let zero = from_parts(0, 0);
    assert_eq(zero.to_text(), "00000000000000000000000000");
}
```

## `core.id.nanoid` — Identifiants compacts sûrs pour les URL {#core-id-nanoid-compact-url-safe-ids}

`core.id.nanoid` génère de courtes chaînes aléatoires par échantillonnage par rejet sans biais avec masque binaire en puissance de deux sur des octets CSPRNG OS (`core.sys.common.random_bytes`). L’alphabet par défaut de 21 caractères sûr pour les URL (`A-Z`, `a-z`, `0-9`, `_`, `-`) offre 126 bits d’entropie.

### Référence de l’API NanoID {#nanoid-api-reference}

| Élément | Signature | Description |
| --- | --- | --- |
| `NANOID_DEFAULT_LENGTH` / `DEFAULT_LEN` | `const ...: Int = 21` | Longueur par défaut (21 caractères = 126 bits sur 64 symboles). |
| `NANOID_ALPHABET` | `const NANOID_ALPHABET: [Byte; 64]` | Alphabet par défaut sûr pour les URL (`A-Za-z0-9_-`). |
| `NANOID_DEFAULT_ALPHABET` | `const NANOID_DEFAULT_ALPHABET: &[Byte; 64]` | Alias de référence vers `NANOID_ALPHABET`. |
| `generate` | `fn generate() -> Text` | Génère un identifiant sûr pour les URL de 21 caractères. |
| `generate_len` / `generate_with_length` | `fn generate_len(n: Int) -> Text` | Génère un identifiant sûr pour les URL de `n` caractères. |
| `generate_with_alphabet` | `fn generate_with_alphabet(alphabet: &[Byte], n: Int) -> Text` | Échantillonne `n` scalaires Unicode uniformément depuis un `alphabet` UTF-8 d’au plus 256 scalaires (au plus 1024 octets bruts). |

**Règles de validation de l’alphabet :**

- Un `alphabet` vide ou `n <= 0` renvoie un `Text` vide sans demander d’entropie.
- De l’UTF-8 invalide, une longueur brute supérieure à `1024` octets ou plus de `256` scalaires Unicode provoquent une panique avant que l’entropie ne soit demandée.
- Chaque position échantillonnée émet un scalaire Unicode complet ; par exemple, `generate_with_alphabet("é".as_bytes(), 4)` renvoie `"éééé"`.

### Exemple NanoID {#nanoid-example}

```verum
mount core.id.nanoid.{generate, generate_len, generate_with_alphabet};

fn main() {
    let slug = generate();
    assert_eq(slug.len(), 21);

    let short = generate_len(10);
    assert_eq(short.len(), 10);

    let hex_id = generate_with_alphabet(b"0123456789abcdef", 16);
    assert_eq(hex_id.len(), 16);
}
```

## `core.id.snowflake` — Identifiants 64 bits ordonnés dans le temps {#core-id-snowflake-64-bit-time-ordered-ids}

Un identifiant Snowflake compacte trois champs non signés dans un entier positif 64 bits sans **aucune entropie aléatoire** :

```text
bit 63      : 0 (toujours positif ou nul lorsqu'il est lu en Int64 signé)
bits 62..22 : décalage en millisecondes sur 41 bits depuis epoch_ms configuré (~69,7 ans)
bits 21..12 : worker_id sur 10 bits (0..=1023)
bits 11..0  : séquence par milliseconde sur 12 bits (0..=4095)
```

Si l’horloge système recule (`now_ms < last_ts_ms`), `next_id` renvoie `SnowflakeError.ClockRegressed(delta_ms)` au lieu d’émettre un identifiant non monotone. Si l’horloge système précède l’époque configurée (`now_ms < epoch_ms`), `next_id` renvoie `SnowflakeError.ClockBeforeEpoch(delta_ms)`. Lorsque les 4 096 créneaux de séquence d’une même milliseconde sont consommés, `next_id` effectue une attente active jusqu’au battement de la milliseconde suivante.

### Référence de l’API Snowflake {#snowflake-api-reference}

| Élément | Signature / Valeur | Description |
| --- | --- | --- |
| `WORKER_BITS` / `SEQUENCE_BITS` | `10` / `12` (`Int`) | Largeurs en bits des champs d’identifiant de travailleur et de séquence. |
| `MAX_WORKER` / `MAX_SEQUENCE` | `1023_u64` / `4095_u64` (`UInt64`) | Bornes supérieures inclusives pour l’identifiant de travailleur et la séquence par ms. |
| `WORKER_SHIFT` / `TIMESTAMP_SHIFT` | `12_u64` / `22_u64` (`UInt64`) | Décalages binaires au sein de l’identifiant 64 bits. |
| `DEFAULT_EPOCH_MS` | `1_288_834_974_657_u64` | Époque Twitter par défaut (`2010-11-04T01:42:54.657Z`). |
| `Snowflake.new` / `with_epoch` | `fn new(epoch_ms: UInt64, worker_id: UInt64) -> Result<Snowflake, SnowflakeError>` | Construit un générateur avec une époque personnalisée ; rejette `worker_id > 1023`. |
| `Snowflake.using_default_epoch` / `using_default_epoch` | `fn using_default_epoch(worker_id: UInt64) -> Result<Snowflake, SnowflakeError>` | Construit avec `DEFAULT_EPOCH_MS`. |
| `Snowflake.next_id` | `fn next_id(&mut self) -> Result<UInt64, SnowflakeError>` | Émet le prochain identifiant 64 bits strictement croissant. |
| `Snowflake.worker_id` / `epoch_ms` | `fn ...(&self) -> UInt64` | Lit l’identifiant de travailleur ou l’époque liée au générateur. |
| `parse` | `fn parse(id: UInt64, epoch_ms: UInt64) -> SnowflakeParts` | Décompose un identifiant 64 bits en horodatage, identifiant de travailleur et séquence. |
| `SnowflakeParts` | `timestamp_ms()`, `worker_id()`, `sequence()` (`-> UInt64`) | Vue décodée en lecture seule (champs privés ; implémente `PartialEq`, `Eq`, `Debug`). |
| `SnowflakeError` | `WorkerIdOutOfRange(UInt64)` ou `ClockRegressed(UInt64)` ou `ClockBeforeEpoch(UInt64)` | Type d’erreur implémentant `Display`, `Debug`, `PartialEq` et `Eq`. |

### Exemple Snowflake {#snowflake-example}

```verum
mount core.id.snowflake.{Snowflake, parse, DEFAULT_EPOCH_MS};

fn main() {
    let mut gen = Snowflake.using_default_epoch(7_u64).unwrap();
    let id = gen.next_id().unwrap();
    let parts = parse(id, DEFAULT_EPOCH_MS);

    assert(parts.timestamp_ms() >= DEFAULT_EPOCH_MS);
    assert_eq(parts.worker_id(), 7_u64);
    assert_eq(parts.sequence(), 0_u64);
}
```

## Frontière de sécurité : un identifiant n’est pas un secret {#security-boundary-an-identifier-is-not-a-secret}

:::warning{title="Sources d’entropie et fuite d’information"}
- `uuid`, `ulid` et `nanoid` puisent leurs octets aléatoires directement dans le CSPRNG du système d’exploitation via `core.sys.common.random_bytes` et **paniquent** si l’entropie du noyau est indisponible plutôt que d’émettre des identifiants à entropie nulle.
- `snowflake` ne puise **aucune entropie aléatoire** — sa sortie est entièrement déterminée par l’heure murale, l’identifiant de travailleur et le numéro de séquence.
- `uuid` v7, `ulid` et `snowflake` intègrent des horodatages de création par conception ; toute personne qui en détient un peut lire quand il a été émis (et, pour `snowflake`, déduire la topologie des travailleurs et le débit d’émission).
- N’utilisez aucun format de `core.id` comme clé cryptographique, MAC ou secret de réinitialisation de mot de passe. Utilisez [`core.random.secure`](/fr/docs/stdlib/random) pour le matériel secret, [`core.hash`](/fr/docs/stdlib/hash) pour l’adressage par le contenu et [`core.mac`](/fr/docs/stdlib/mac) pour les étiquettes authentifiées.
:::

## Statut par module {#per-module-status}

| Fichier | Statut | Notes |
| --- | --- | --- |
| `uuid.vr` | **partial** | [core-tests/base/uuid](https://github.com/verum-lang/verum/tree/main/core-tests/base/uuid) et [core-tests/id/protocols](https://github.com/verum-lang/verum/tree/main/core-tests/id/protocols) — `Uuid.parse`, `from_bytes`/`to_bytes`, `nil`/`max`, `Display`/`Debug`, l’ordonnancement et la génération v4/v7 sont couverts sous l’interpréteur. |
| `ulid.vr` | **partial** | [core-tests/base/ulid](https://github.com/verum-lang/verum/tree/main/core-tests/base/ulid) et [core-tests/id/protocols](https://github.com/verum-lang/verum/tree/main/core-tests/id/protocols) — l’interpréteur couvre la génération, le formatage, l’analyse, `nil`/`from_bytes`/`to_bytes` ainsi que `Clone`/`Eq`/`Ord`/`Display`/`Debug` ; la parité AOT native pour les arguments de tableaux fixes reste suivie. |
| `nanoid.vr` | **partial** | [core-tests/base/nanoid](https://github.com/verum-lang/verum/tree/main/core-tests/base/nanoid) — couvre l’alphabet par défaut sûr pour les URL, la longueur personnalisée et la validation d’alphabet UTF-8. |
| `snowflake.vr` | **partial** | [core-tests/base/snowflake](https://github.com/verum-lang/verum/tree/main/core-tests/base/snowflake) — les suites unitaire, de propriétés, d’intégration et de régression couvrent la validation `Snowflake.new`, les constantes de disposition, `SnowflakeError`, l’identité d’analyse/construction et les accesseurs `SnowflakeParts`. |

## Voir aussi {#see-also}

- [`core.random`](/fr/docs/stdlib/random) — octets CSPRNG OS (`secure`) vs PRNG reproductibles (`deterministic`).
- [`core.hash`](/fr/docs/stdlib/hash) — hachage cryptographique et rapide pour l’adressage par le contenu.
- [`core.mac`](/fr/docs/stdlib/mac) — codes d’authentification de messages à clé.
- [`core.time`](/fr/docs/stdlib/time) — `SystemTime` d’horloge murale et `Instant` monotone.
