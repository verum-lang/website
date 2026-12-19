---
sidebar_position: 10
title: "id — identifiants uniques"
description: "UUID, ULID, NanoID et Snowflake. Ce ne sont pas des primitives du langage — ils lisent une horloge et puisent de l’entropie."
locale: "fr"
canonicalId: "stdlib/id"
canonicalSha256: "db0576f53a03454f"
slug: "/fr/docs/stdlib/id"
---

# `core.id` — identifiants uniques {#core-id-unique-identifiers}

Générateurs d’identifiants qui ne doivent pas entrer en collision.

Ils résidaient dans `core/base/` jusqu’à ce que la loi d’anneaux de la stdlib en mesure la
conséquence : `base` est à l’anneau 0, le vocabulaire propre du langage, et ces
modules montent `core.time.system_time` (anneau 2). `core.base.snowflake`
prétendait qu’un identifiant Snowflake est une primitive du LANGAGE,
au même titre que `Maybe` et `Result`. Il n’en est rien — c’est un horodatage, un identifiant
de machine et un numéro de séquence.

| module | forme |
|---|---|
| `core.id.uuid` | UUID RFC 9562 |
| `core.id.ulid` | triable lexicographiquement, préfixé par horodatage (Crockford base32) |
| `core.id.nanoid` | court, sûr pour les URL, entropie pure — 21 caractères, 126 bits |
| `core.id.snowflake` | 64 bits : horodatage + machine + séquence |

## Alphabets NanoID {#nanoid-alphabets}

`generate_with_alphabet(alphabet, n)` accepte une tranche d’octets UTF-8 contenant jusqu’à 256 symboles. Chaque symbole échantillonné est un scalaire Unicode entier. Avec l’alphabet `é` et une longueur demandée de quatre, le résultat est `éééé`. Un alphabet mal formé ou surdimensionné déclenche un panic avant que le générateur ne demande de l’entropie. Un alphabet vide ou une longueur demandée non positive renvoie un texte vide.

## Format texte ULID {#ulid-text-format}

`Ulid.parse` et `parse` lisent les mêmes 26 chiffres Crockford Base32. Tous deux acceptent les entrées en minuscules ainsi que les alias I et L pour 1 et O pour 0. Le premier chiffre doit se décoder entre 0 et 7. Une valeur supérieure renvoie `UlidError.Overflow`. Le formateur émet des chiffres en majuscules avec l’horodatage suivi des dix octets d’entropie dans l’ordre réseau. [Spécification ULID](https://github.com/ulid/spec#overflow-errors-when-parsing-base32-strings)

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

`Uuid` implémente `Clone`, `Eq` et `Ord`. La comparaison examine lexicographiquement les 16 octets dans l’ordre réseau. Par exemple, `7fffffff-ffff-ffff-ffff-ffffffffffff` se classe avant `80000000-0000-0000-0000-000000000000`. Le même ordre s’applique lorsque des UUID identifient des sources dans un ensemble GTID MySQL.

## Un identifiant n’est pas un secret {#an-identifier-is-not-a-secret}

Tous quatre puisent dans [`core.random.secure`](/fr/docs/stdlib/random), de sorte que
l’entropie est saine. C’est une propriété du GÉNÉRATEUR, pas du
format : `ulid` et `snowflake` intègrent un horodatage par conception et révèlent
leur instant de création à quiconque en détient un. Si vous avez besoin d’une valeur qu’un
observateur ne peut pas corréler, `nanoid` ne porte aucune structure — ou tirez les
octets vous-même.

Aucun de ceux-ci n’est un hachage. Pour l’adressage par le contenu, voir
[`core.hash.crypto`](/fr/docs/stdlib/hash) ; pour une étiquette à clé, voir
[`core.mac`](/fr/docs/stdlib/mac).

## État par module {#per-module-status}

| fichier | statut | détail |
|---|---|---|
| `uuid.vr`            | **partiel** | [core-tests/base/uuid](https://github.com/verum-lang/verum/tree/main/core-tests/base/uuid) — `Uuid.parse` et `Uuid.from_bytes` sont stables. |
| `ulid.vr` | **partiel** | `Ulid.new()`, `Ulid.now()` et `generate()` lisent l’horloge système et dix octets d’entropie du système d’exploitation. Un échec d’entropie arrête la génération. L’interpréteur prend en charge la génération, le formatage, l’analyse syntaxique et la construction explicite à partir des parties. La compilation native de l’argument de tableau fixe dans `Ulid.from_parts` nécessite la prise en charge du stockage de cet argument. [Tests de conformité ULID](https://github.com/verum-lang/verum/tree/main/core-tests/base/ulid) |
| `nanoid.vr` | **partiel** | Les [tests NanoID](https://github.com/verum-lang/verum/tree/main/core-tests/base/nanoid) couvrent l’alphabet sûr pour les URL par défaut et la longueur par défaut. Le générateur personnalisé vérifie son alphabet UTF-8 et échantillonne un caractère par position de sortie. |
| `snowflake.vr`       | **partiel** | [core-tests/base/snowflake](https://github.com/verum-lang/verum/tree/main/core-tests/base/snowflake) — les suites unitaires, de propriétés, d’intégration et de régression passent sous l’interpréteur. La surface de données est entièrement couverte : validation `Snowflake.new`, constantes de disposition, variantes `SnowflakeError` et leur égalité, identité analyse-puis-construction, construction `SnowflakeParts` et accesseurs. |
