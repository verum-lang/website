---
sidebar_position: 10
title: "id — identifiants uniques"
description: "UUID, ULID, NanoID et Snowflake. Pas des primitives du langage — ils lisent une horloge et puisent de l’entropie."
status: partial
locale: "fr"
canonicalId: "stdlib/id"
canonicalSha256: "6ec048fdc6e4c68d"
slug: "/fr/docs/stdlib/id"
---

# `core.id` — identifiants uniques {#core-id-unique-identifiers}

Générateurs pour les identifiants qui ne doivent pas entrer en collision.

Ils vivaient dans `core/base/` jusqu’à ce que la loi d’anneaux de la bibliothèque standard en mesure la conséquence : `base` est l’anneau 0, le vocabulaire propre du langage, et ces modules importent `core.time.system_time` (anneau 2) via `mount`. `core.base.snowflake` prétendait qu’un identifiant Snowflake est une primitive du LANGAGE, au même titre que `Maybe` et `Result`. Ce n’en est pas une — c’est un horodatage, un identifiant de machine et un numéro de séquence.

| module | forme |
|---|---|
| `core.id.uuid` | UUID selon la RFC 9562 |
| `core.id.ulid` | triable lexicographiquement, préfixé par l’horodatage (Base32 de Crockford) |
| `core.id.nanoid` | court, sûr pour les URL, uniquement de l’entropie — 21 caractères, 126 bits |
| `core.id.snowflake` | 64 bits : horodatage + machine + séquence |

## Alphabets NanoID {#nanoid-alphabets}

`generate_with_alphabet(alphabet, n)` accepte une tranche d’octets UTF-8 contenant jusqu’à 256 symboles. Chaque symbole échantillonné est un scalaire Unicode complet. Avec l’alphabet `é` et une longueur demandée de quatre, le résultat est `éééé`. Un alphabet malformé ou trop grand provoque une panique avant que le générateur ne demande d’entropie. Un alphabet vide ou une longueur demandée non positive retourne un texte vide.

## Format textuel ULID {#ulid-text-format}

`Ulid.parse` et `parse` lisent les mêmes 26 chiffres Base32 de Crockford. Les deux acceptent les minuscules en entrée ainsi que les alias I et L pour 1 et O pour 0. Le premier chiffre doit se décoder entre 0 et 7. Une valeur plus grande retourne `UlidError.Overflow`. Le formateur émet des chiffres en majuscules avec l’horodatage suivi des dix octets d’entropie dans l’ordre réseau. [Spécification ULID](https://github.com/ulid/spec#overflow-errors-when-parsing-base32-strings)

```verum
mount core.id.ulid.{Ulid, UlidError};

fn main() {
    let value = Ulid.parse(&"014d2pf2db20s58xmrqbefw492").unwrap();
    assert(value.timestamp_ms() == 0x0123456789ab);
    assert(value.to_text().eq("014D2PF2DB20S58XMRQBEFW492"));
    assert(Ulid.parse(&"80000000000000000000000000") is Result.Err(UlidError.Overflow));
}
```

## Ordre des UUID {#uuid-ordering}

`Uuid` implémente `Clone`, `Eq` et `Ord`. La comparaison examine les 16 octets dans l’ordre réseau de façon lexicographique. Par exemple, `7fffffff-ffff-ffff-ffff-ffffffffffff` se classe avant `80000000-0000-0000-0000-000000000000`. Le même ordre s’applique lorsque des UUID identifient des sources dans un ensemble GTID MySQL.

## Décodage Snowflake {#snowflake-decoding}

`parse(id, epoch_ms)` décode un identifiant Snowflake sur 64 bits en une valeur `SnowflakeParts` dont les champs sont privés. Les appelants consultent les composants décodés via les accesseurs publics en lecture seule `parts.timestamp_ms()`, `parts.worker_id()` et `parts.sequence()` ; la lecture ou la modification directe des champs échoue au contrôle de visibilité (`E202`). `SnowflakeParts` implémente `PartialEq`, `Eq` et `Debug`.

```verum
mount core.id.snowflake.{Snowflake, parse, DEFAULT_EPOCH_MS};

fn main() {
    let mut generator = Snowflake.using_default_epoch(7_u64).unwrap();
    let id = generator.next_id().unwrap();
    let parts = parse(id, DEFAULT_EPOCH_MS);
    let again = parse(id, DEFAULT_EPOCH_MS);

    assert(parts.timestamp_ms() >= DEFAULT_EPOCH_MS);
    assert(parts.worker_id() == 7_u64);
    assert(parts.sequence() == 0_u64);
    assert(parts == again);
}
```

## Un identifiant n’est pas un secret {#an-identifier-is-not-a-secret}

Tous les quatre puisent dans [`core.random.secure`](/fr/docs/stdlib/random), de sorte que l’entropie est robuste. C’est une propriété du GÉNÉRATEUR, pas du format : `ulid` et `snowflake` embarquent un horodatage par conception et révèlent leur instant de création à quiconque en détient un. Si vous avez besoin d’une valeur qu’un observateur ne peut pas corréler, `nanoid` ne porte aucune structure — ou tirez les octets vous-même.

Aucun d’entre eux n’est un hachage. Pour l’adressage par le contenu, voir [`core.hash.crypto`](/fr/docs/stdlib/hash) ; pour une étiquette à clé, voir [`core.mac`](/fr/docs/stdlib/mac).

## Statut par module {#per-module-status}

| fichier | statut | détail |
|---|---|---|
| `uuid.vr` | **partial** | [core-tests/base/uuid](https://github.com/verum-lang/verum/tree/main/core-tests/base/uuid) — `Uuid.parse` et `Uuid.from_bytes` sont stables. |
| `ulid.vr` | **partial** | `Ulid.new()`, `Ulid.now()` et `generate()` lisent l’horloge système et dix octets d’entropie du système d’exploitation. Une défaillance d’entropie interrompt la génération. L’interpréteur prend en charge la génération, le formatage, l’analyse et la construction explicite à partir des parties. La compilation native de l’argument tableau fixe dans `Ulid.from_parts` nécessite la prise en charge du stockage de son argument. [Tests de conformité ULID](https://github.com/verum-lang/verum/tree/main/core-tests/base/ulid) |
| `nanoid.vr` | **partial** | [Tests NanoID](https://github.com/verum-lang/verum/tree/main/core-tests/base/nanoid) couvrent l’alphabet sûr pour les URL et la longueur par défaut. Le générateur personnalisé vérifie son alphabet UTF-8 et échantillonne un caractère par position de sortie. |
| `snowflake.vr` | **partial** | [core-tests/base/snowflake](https://github.com/verum-lang/verum/tree/main/core-tests/base/snowflake) — les suites unitaires, de propriétés, d’intégration et de régression réussissent aussi bien sous l’interpréteur qu’en compilation AOT native. Le comportement couvert inclut la validation de `Snowflake.new`, les constantes de disposition, les variantes de `SnowflakeError` et leur égalité, l’identité analyse-puis-construction, ainsi que les accesseurs en lecture seule et l’égalité de `SnowflakeParts`. |
