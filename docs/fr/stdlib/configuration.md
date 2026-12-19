---
sidebar_position: 11
title: configuration
description: "Sous-système de configuration universel — analyser / sérialiser / valider / convertir / fusionner / interpoler entre formats (TOML / YAML / JSON / INI / env)."
status: regression-only
locale: "fr"
canonicalId: "stdlib/configuration"
canonicalSha256: "e4996773e2ccfa4c"
slug: "/fr/docs/stdlib/configuration"
---

# `core.configuration` — Sous-système de configuration universel {#core-configuration-universal-configuration-subsystem}

Une surface unifiée pour analyser, sérialiser, valider, convertir, fusionner et
interpoler des configurations dans n'importe quel format pris en charge.

## Résumé de l'architecture {#architecture-summary}

```
┌──────────────────────────────────────────────────────────┐
│ Couche 4 — ce module : Configuration<T>::load*           │
├──────────────────────────────────────────────────────────┤
│ Couche 3 — schéma, chemin, fusion, env, conversion       │
├──────────────────────────────────────────────────────────┤
│ Couche 2 — protocole de format + registre, erreur        │
├──────────────────────────────────────────────────────────┤
│ Couche 1 — adaptateurs de format (TOML et JSON)          │
├──────────────────────────────────────────────────────────┤
│ Couche 0 — valeur (TAD ConfigValue — pivot catégorique)  │
└──────────────────────────────────────────────────────────┘
```

**Position catégorique** : ce module est la **catégorie tranche** (*slice
category*) au-dessus de `ConfigValue` dont les objets sont des enregistrements
typés `T` et dont les morphismes sont des adaptateurs chargement/sauvegarde
préservant les raffinements. Le type `Configuration<T>` est la clôture
universelle : tout `T` admettant `@derive(ConfigSchema)` peut automatiquement
être chargé et sauvegardé dans chaque format enregistré avec exactement la même
forme d'appel.

## Organisation {#layout}

| Fichier | Contenu |
|---|---|
| `mod.vr` | réexportations + API utilisateur `Configuration<T>::load*` |
| `value.vr` | TAD `ConfigValue` — pivot catégorique pour tous les formats |
| `format.vr` | `ConfigFormat`, options, capacités et registre de formats |
| `convert.vr` | conversion `ConfigValue ↔ types Verum` |
| `error.vr` | taxonomie `ConfigError` |
| `toml.vr` | analyseur, rédacteur et adaptateur de configuration TOML |
| `json.vr` | adaptateur JSON bâti sur `core.encoding.json` |

## ConfigValue — le pivot catégorique {#configvalue-the-categorical-hub}

```verum
// Chaque variante est préfixée par `Config`, et il y en a quatorze : les quatre
// formes date/heure TOML sont des branches distinctes, tandis que les octets,
// les durées et un wrapper étiqueté font partie du modèle.
public type ConfigValue is
      ConfigNull
    | ConfigBool(Bool)
    | ConfigInt(Int)
    | ConfigFloat(Float)
    | ConfigString(Text)
    | ConfigBytes(List<Byte>)
    | ConfigOffsetDateTime(Rfc3339Time)
    | ConfigLocalDateTime(Rfc3339Time)
    | ConfigLocalDate(Rfc3339Time)
    | ConfigLocalTime(Rfc3339Time)
    | ConfigDuration(Duration)
    | ConfigArray(List<ConfigValue>)
    | ConfigTable(Map<Text, ConfigValue>)
    | ConfigTagged(Text, Heap<ConfigValue>);
```

Un registre de formats conserve chaque adaptateur enregistré. `get_format`
recherche son identifiant enregistré et renvoie un handle vers ce même
adaptateur. La détection par chemin et par type MIME compare sans tenir compte
de la casse et invoque les adaptateurs après avoir relâché le verrou en lecture
du registre. Un identifiant, une extension ou un type MIME manquant produit
`Maybe.None`. Enregistrer deux fois le même identifiant renvoie une erreur.

L'interpréteur signale actuellement une erreur lorsque le dernier propriétaire
partagé d'un `dyn ConfigFormat` enregistré est détruit, après une recherche et
un appel d'adaptateur réussis.

Les adaptateurs analysent le texte source en `ConfigValue` et sérialisent les
valeurs prises en charge en texte. Un appelant peut transmettre la valeur
produite par un adaptateur à un autre.

## Protocole de format et options {#format-protocol-and-options}

`ConfigFormat` identifie un adaptateur via `format_id()`, `display_name()`,
`extensions()` et `mime_types()`. Ses méthodes `parse` et `stringify`
convertissent entre texte et `ConfigValue`. Les méthodes correspondantes
`parse_with_options` et `stringify_with_options` reçoivent un argument
`&ConfigFormatOptions`.

`ConfigFormatOptions.payload` est une `ConfigValue` publique. `empty_options()`
construit une table vide. Les adaptateurs qui n'acceptent que cette valeur par
défaut appellent `options.require_empty(format_id)`. Une table non vide ou toute
autre valeur renvoie `ConfigErrorKind.UnsupportedFeature` avec cet identifiant
de format, des coordonnées source nulles et `Maybe.None` comme chemin.

`capabilities()` renvoie `FormatCapabilities` avec des champs publics que les
appelants peuvent inspecter avant la conversion. `default_capabilities()`
positionne `has_null`, `has_heterogeneous_arrays` et `single_root` à `true`. La
préservation des commentaires, les octets, les dates-heures avec décalage et
locales, les durées, les références et la préservation de l'ordre des clés sont
à `false` par défaut. Chaque adaptateur fournit les capacités que son codec
prend en charge.

L'adaptateur TOML déclare `has_heterogeneous_arrays` à `true`. Par exemple,
`parse_table` lit `items = [1, true, "two"]` comme un entier, un booléen et une
chaîne dans cet ordre. Les tables TOML utilisent `Map`, donc `preserves_key_order`
vaut `false`.

Le rédacteur TOML émet les noms de tables et les clés dans l'ordre trié et
préserve l'ordre des entrées de tableaux, y compris les tableaux de tables.

L'adaptateur JSON préserve les entiers, les valeurs à virgule flottante, les
chaînes, les booléens, null, les tableaux et les objets. Son rédacteur renvoie
`InvalidNumber` pour les flottants non finis et `UnsupportedFeature` pour les
valeurs telles que les octets, les dates et les durées. Un document mal formé
porte la ligne, la colonne et le décalage en octets fournis par l'analyseur JSON.

Pour la conversion entre formats, `convert_value_to_text` applique les capacités
déclarées de la destination. Avec `LossPolicy.AcceptWithWarnings`, une valeur
d'octets destinée à JSON devient une chaîne dans l'alphabet Base64 standard
avec remplissage. Le `ConvertedDocument` retourné expose `text` et `warnings`.
Chaque avertissement identifie la `feature` d'origine, sa représentation
`coerced_to` et le `path` dans le document source. Utilisez `LossPolicy.Reject`
pour renvoyer une erreur de conversion lorsque la destination ne peut pas
représenter la valeur directement.

## `Configuration<T>` typée {#typed-configuration}

```verum
public type Configuration<T> is { value: T };

public fn load_str<T: ConfigSchema>(
    source: &Text,
    format: &Text,
) -> Result<Configuration<T>, ConfigError>;

public fn load_file<T: ConfigSchema>(
    path: &Text,
) -> Result<Configuration<T>, ConfigError>;  // format déduit de l'extension

public fn save_str<T: ConfigSchema>(
    config: &Configuration<T>,
    format: &Text,
) -> Result<Text, ConfigError>;

public fn save_file<T: ConfigSchema>(
    config: &Configuration<T>,
    path: &Text,
) -> Result<(), ConfigError>;
```

`@derive(ConfigSchema)` sur n'importe quel type enregistrement génère la
conversion `ConfigValue ↔ T`. Les types de raffinement sont préservés tout au
long de l'aller-retour : `port: Int { > 0 && < 65536 }` rejette les valeurs
hors plage au chargement avec une `ConfigError` structurée dont le `kind` est
`ConfigErrorKind.RefinementViolation`, portant le chemin du champ dans `path` et
la raison lisible par l'humain dans `message`.

## Taxonomie des erreurs {#error-taxonomy}

Une `ConfigError` porte le format qui l'a signalée, un genre structuré et un
message. Les appelants peuvent lire chaque champ directement. Pour une erreur
localisée dans la source, `line` et `column` commencent à un. La colonne compte
les octets UTF-8 depuis le début de la ligne. `byte_offset` compte les octets
depuis le début du document, à partir de zéro.

```verum
public type ConfigError is {
    public format_id: FormatId,
    public kind: ConfigErrorKind,
    public line: Int,
    public column: Int,
    public byte_offset: Int,
    public message: Text,
    public path: Maybe<Text>,
};
```

`config_err` construit une erreur avec `path` fixé à `Maybe.None`.
`with_path(error, path)` renvoie une erreur avec ce chemin de document et
préserve le format, le genre, la position source et le message. Utilisez
`format_id_json()` pour les diagnostics provenant de JSON.
`core.configuration.json.from_json_error` traduit un diagnostic de l'analyseur
dans la taxonomie de configuration et préserve ses coordonnées signalées ainsi
que son message.

`FormatId` accepte de 1 à 32 octets ASCII : le premier doit être une minuscule
`a`–`z`, et les suivants peuvent être des lettres minuscules, des chiffres, `_`
ou `-`. Il s'agit d'un `Text` raffiné doté d'implémentations explicites de
`PartialEq`, `Eq`, `Hash` et `Debug`. La comparaison et le hachage observent le
texte sous-jacent par emprunts en lecture seule. Des identifiants égaux ont le
même hachage que leur porteur textuel. Le formatage de débogage utilise le
formateur de texte pour mettre entre guillemets et échapper l'identifiant.

`kind` identifie la défaillance particulière.

| Groupe | Genres |
|---|---|
| Syntaxique | `UnexpectedEof` `UnexpectedChar` `InvalidEscape` `InvalidNumber` `InvalidUnicode` `InvalidDateTime` `InvalidDuration` `InvalidIndent` `InvalidEncoding` `TrailingGarbage` |
| Structurel | `EmptyKey` `DuplicateKey` `KeyAfterValue` `RedefineSuperTable` `TypeMismatchInArray` `UnclosedBlock` |
| Limites | `DepthLimit` `StringTooLong` `TableTooLarge` `ArrayTooLarge` `TotalSizeExceeded` |
| Chargeur typé | `SchemaViolation` `RefinementViolation` `UnknownField` `ValueOutOfRange` |
| Références | `InvalidReference` `CircularReference` |
| Conversion | `LossyConversion` `UnsupportedFeature` |
| E/S | `IoFileNotFound` `IoPermissionDenied` `IoOther` |

## Fusion + interpolation {#merge-interpolation}

```verum
public fn merge(base: ConfigValue, overlay: ConfigValue) -> ConfigValue;
public fn interpolate(value: &mut ConfigValue, env: &Map<Text, Text>)
    -> Result<(), ConfigError>;
```

La fusion est récursive en profondeur : les clés de `Table` s'unissent
récursivement, les surcouches `Array` remplacent, et pour les scalaires la
surcouche l'emporte. L'interpolation développe la syntaxe `${ENV_VAR}` /
`${ENV_VAR:-default}` par rapport à la table d'environnement fournie.

## Statut {#status}

| Fichier | Statut |
|---|---|
| `mod.vr` | **non documenté** — surface complète chargement/sauvegarde — pas encore de suite de conformité |
| `value.vr` | Quatorze variantes de valeurs — [core-tests/configuration/value](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/value) |
| `format.vr` | Les options et champs de capacités ont une couverture exécutable. La durée de vie et l'initialisation du registre restent en cours de validation. [Tests de format](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/format) |
| `convert.vr` | **non vérifié** — ConfigValue ↔ T (y compris la préservation des raffinements) — [core-tests/configuration/convert](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/convert) |
| `error.vr` | **régression uniquement** — taxonomie complète — [core-tests/configuration/error](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/error) |
| `toml.vr` | Tables imbriquées, tableaux de tables, écritures ordonnées, erreurs typées et allers-retours. [Tests TOML](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/toml) |
| `json.vr` | Allers-retours d'objets imbriqués, identifiant, coordonnées d'erreur et gestion des options non prises en charge. [Tests JSON](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/json) |

## Exemple de composition {#composition-example}

Cette fonction convertit un document TOML contenant des valeurs compatibles
avec JSON. Par exemple, `answer = 42` produit `{"answer":42}`. L'appelant
reçoit l'erreur d'analyse ou de sérialisation si l'une des deux opérations
échoue.

```verum
mount core.configuration.error.ConfigError;
mount core.configuration.format.ConfigFormat;
mount core.configuration.json.json_format;
mount core.configuration.toml.toml_format;

fn toml_to_json(source: &Text) -> Result<Text, ConfigError> {
    let value = toml_format().parse(source)?;
    json_format().stringify(&value)
}
```

Utilisez `core.base.env.vars()` pour lire un instantané de l'environnement du
processus. Chaque itération produit une paire `(Text, Text)` contenant un nom
et sa valeur.

```verum
mount core.base.env.{vars};

for (key, value) in vars() {
    // fusionner dans votre propre surcouche selon votre stratégie de fusion
}
```

Il n'existe ni passerelle prête à l'emploi `configuration.from_env::<T>()`
depuis cet itérateur vers une surcouche typée, ni utilitaire
`Configuration<T>::load*` regroupant chemin, analyse et fusion en un seul appel.
Le code applicatif assemble les valeurs par défaut, les fichiers et les
surcouches d'environnement à partir de ces primitives.

Le fondement catégorique (tranche au-dessus de `ConfigValue`) garantit que ces
compositions sont associatives et préservent l'identité — le résultat de la
fusion défauts+utilisateur+env est indépendant du regroupement.
