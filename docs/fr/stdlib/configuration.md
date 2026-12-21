---
sidebar_position: 11
title: configuration
description: "Sous-système de configuration indépendant du format — modèle ConfigValue, FormatRegistry, adaptateurs TOML et JSON, conversion inter-formats vérifiée par capacités et taxonomie ConfigError."
status: regression-only
locale: "fr"
canonicalId: "stdlib/configuration"
canonicalSha256: "3fe6590c9ca0398f"
slug: "/fr/docs/stdlib/configuration"
---

# `core.configuration` — Sous-système de configuration universel {#core-configuration-universal-configuration-subsystem}

Une surface unifiée pour analyser, sérialiser et convertir des documents de configuration entre formats enregistrés via une représentation `ConfigValue` partagée.

## Aperçu architectural {#architecture-summary}

```text
┌───────────────────────────────────────────────────────────────────┐
│ Layer 3 — entry points: load_text, dump_text, convert, registry   │
├───────────────────────────────────────────────────────────────────┤
│ Layer 2 — format protocol + registry, conversion, error taxonomy  │
├───────────────────────────────────────────────────────────────────┤
│ Layer 1 — built-in format adapters (TOML and JSON)                │
├───────────────────────────────────────────────────────────────────┤
│ Layer 0 — value (ConfigValue ADT — universal hub)                 │
└───────────────────────────────────────────────────────────────────┘
```

Chaque format de configuration implémente `ConfigFormat`, en analysant du texte en `ConfigValue` et en sérialisant `ConfigValue` en texte. Les conversions entre deux formats quelconques se composent via `ConfigValue` et sont validées par rapport aux `FormatCapabilities` déclarées par le format de destination.

## Organisation {#layout}

| Fichier | Contenu |
|---|---|
| `mod.vr` | Réexportations, `builtin_registry`, `load_text`, `load_text_for_path`, `dump_text`, `convert` |
| `value.vr` | ADT `ConfigValue`, prédicats (`is_*`), accesseurs (`as_*`), `type_name`, constructeurs utilitaires |
| `format.vr` | `ConfigFormat`, `ConfigFormatOptions`, `FormatCapabilities`, `FormatRegistry` |
| `convert.vr` | `LossPolicy`, `ConversionWarning`, `ConvertedDocument`, `convert_value_to_text`, `convert_text`, `validate_conversion` |
| `error.vr` | `FormatId`, `ConfigError`, `ConfigErrorKind`, `ConfigErrorCategory`, `config_err`, `with_path`, `category` |
| `toml.vr` | Analyseur TOML 1.0 (`parse`, `parse_table`), générateur (`stringify`, `stringify_pretty`) et adaptateur `TomlFormat` |
| `json.vr` | Adaptateur JSON (`JsonFormat`) bâti sur `core.encoding.json` (`to_config_value`, `from_config_value`, `from_json_error`) |

## `ConfigValue` — le pivot catégoriel {#configvalue-the-categorical-hub}

```verum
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

`core.configuration.value` fournit également des prédicats de type (`is_null`, `is_bool`, `is_int`, `is_float`, `is_number`, `is_string`, `is_bytes`, `is_datetime`, `is_duration`, `is_array`, `is_table`, `is_tagged`), des accesseurs retournant `Maybe` (`as_bool`, `as_int`, `as_float`, `as_string`, `as_bytes`, `as_array`, `as_table`), `type_name` et des raccourcis de construction (`null`, `bool_v`, `int_v`, `float_v`, `string_v`, `array_v`, `table_v`, `empty_table`, `empty_array`).

Un `FormatRegistry` conserve chaque adaptateur enregistré derrière `Shared<dyn ConfigFormat>`. `get_format` recherche son identifiant enregistré et renvoie un descripteur vers le même adaptateur. La détection par chemin, extension et type MIME (`detect_by_path`, `detect_by_extension`, `detect_by_mime`) compare sans tenir compte de la casse et invoque les adaptateurs après libération du verrou de lecture du registre. Un identifiant, une extension ou un type MIME absent produit `Maybe.None`. Enregistrer deux fois le même identifiant renvoie `Result.Err`.

L’interpréteur signale actuellement une erreur lorsque le dernier propriétaire partagé d’un `dyn ConfigFormat` enregistré est détruit, après une recherche et un appel d’adaptateur réussis.

Les adaptateurs analysent le texte source en `ConfigValue` et sérialisent les valeurs prises en charge en texte. Un appelant peut transmettre directement la valeur produite par un adaptateur à un autre.

## Protocole de format et options {#format-protocol-and-options}

`ConfigFormat` étend `Send + Sync` et identifie un adaptateur par `format_id()`, `display_name()`, `extensions()` et `mime_types()`. Ses méthodes `parse` et `stringify` convertissent entre texte et `ConfigValue`. Les méthodes correspondantes `parse_with_options` et `stringify_with_options` reçoivent un argument `&ConfigFormatOptions`.

`ConfigFormatOptions.payload` est un `ConfigValue` public. `empty_options()` construit une table vide. Les adaptateurs qui n’acceptent que cette valeur par défaut appellent `options.require_empty(format_id)`. Une table non vide ou toute autre valeur renvoie `ConfigErrorKind.UnsupportedFeature` avec cet identifiant de format, des coordonnées source à zéro et `Maybe.None` comme chemin.

`capabilities()` renvoie un `FormatCapabilities` doté de champs publics que l’appelant peut inspecter avant toute conversion. `default_capabilities()` positionne `has_null`, `has_heterogeneous_arrays` et `single_root` à `true`. La préservation des commentaires, les octets, les dates/heures avec décalage ou locales, les durées, les références et la préservation de l’ordre des clés valent `false` par défaut. Chaque adaptateur renseigne les capacités prises en charge par son codec.

L’adaptateur TOML (`toml_format()`) indique `has_heterogeneous_arrays` à `true`. Par exemple, `parse_table` lit `items = [1, true, "two"]` comme un entier, un booléen et une chaîne dans cet ordre. Les tables TOML reposent sur `Map`, donc `preserves_key_order` vaut `false`. L’écrivain TOML émet les noms de tables et les clés par ordre trié et conserve l’ordre des éléments de tableau, y compris pour les tableaux de tables.

L’adaptateur JSON (`json_format()`) préserve entiers, flottants, chaînes, booléens, `null`, tableaux et objets. Son écrivain renvoie `ConfigErrorKind.InvalidNumber` pour les flottants non finis et `ConfigErrorKind.UnsupportedFeature` pour des valeurs telles que les octets, les dates et les durées. Un document mal formé conserve la ligne, la colonne et le décalage en octets de l’analyseur JSON.

Pour la conversion inter-formats, `convert_value_to_text` et `convert_text` appliquent les capacités déclarées de la destination (et `validate_conversion(value, dst_caps)` signale les fonctionnalités qui seraient perdues sans écrire de sortie). Avec `LossPolicy.AcceptWithWarnings`, une valeur d’octets destinée à JSON devient une chaîne dans l’alphabet Base64 standard avec remplissage. Le `ConvertedDocument` retourné expose `text` et `warnings`. Chaque `ConversionWarning` précise la `feature` d’origine, sa représentation `coerced_to` et le `path` dans le document source. Utilisez `LossPolicy.Reject` pour renvoyer `ConfigErrorKind.LossyConversion` lorsque la destination ne peut pas représenter directement la valeur, ou `LossPolicy.Accept` pour convertir silencieusement.

## Points d’entrée de haut niveau {#top-level-entry-points}

`core.configuration` exporte un registre intégré initialisé paresseusement (`builtin_registry()`), prérempli avec les adaptateurs TOML et JSON, ainsi que quatre fonctions pratiques :

```text
builtin_registry() -> &'static FormatRegistry
load_text(text: &Text, format_id: &FormatId) -> Result<ConfigValue, ConfigError>
load_text_for_path(text: &Text, filename: &Text) -> Result<ConfigValue, ConfigError>
dump_text(value: &ConfigValue, format_id: &FormatId) -> Result<Text, ConfigError>
convert(text: &Text, src_id: &FormatId, dst_id: &FormatId, policy: LossPolicy) -> Result<ConvertedDocument, ConfigError>
```

Des adaptateurs personnalisés implémentant `ConfigFormat` peuvent être ajoutés à un registre privé créé avec `registry_new()` ou à `builtin_registry()` via `register_format`.

## Taxonomie des erreurs {#error-taxonomy}

Un `ConfigError` transporte le format qui l’a signalé, une catégorie structurée et un message. L’appelant peut lire chaque champ directement. Pour une erreur localisée dans la source, `line` et `column` commencent à un. La colonne compte les octets UTF-8 depuis le début de la ligne. `byte_offset` compte les octets depuis le début du document en partant de zéro.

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

`config_err` construit une erreur avec `path` fixé à `Maybe.None`. `with_path(error, path)` renvoie une erreur munie de ce chemin de document en conservant format, nature, position source et message. `config_error_kind_name(&kind)` renvoie le nom canonique de la variante, et `category(&kind)` classe chaque `ConfigErrorKind` dans la `ConfigErrorCategory` à cinq niveaux (`EcClient`, `EcUpstream`, `EcResource`, `EcConversion`, `EcInternal`).

`core.configuration.error` fournit des assistants canoniques de `FormatId` (`format_id_toml`, `format_id_json`, `format_id_yaml`, `format_id_jsonc`, `format_id_json5`, `format_id_ini`, `format_id_properties`, `format_id_hcl`, `format_id_hocon`, `format_id_nestedtext`, `format_id_kdl`, `format_id_cue`, `format_id_dhall`). Seuls TOML et JSON disposent d’adaptateurs intégrés ; les autres identifiants sont disponibles pour des adaptateurs personnalisés ou externes. `core.configuration.json.from_json_error` traduit un `JsonError` en `ConfigError` en préservant ses coordonnées et son message.

`FormatId` accepte de 1 à 32 octets ASCII : le premier doit être une lettre minuscule `a`–`z`, et les suivants peuvent être des minuscules, des chiffres, `_` ou `-`. C’est un `Text` raffiné muni d’implémentations explicites de `PartialEq`, `Eq`, `Clone`, `Hash` et `Debug`. La comparaison et le hachage observent le texte sous-jacent par emprunts en lecture seule ; deux identifiants égaux produisent le même hash que leur texte porteur. Le formatage `Debug` entoure directement l’identifiant validé de guillemets doubles, l’alphabet ASCII autorisé ne contenant aucun caractère à échapper.

`kind` identifie la défaillance précise :

| Groupe | Variantes |
|---|---|
| Syntaxe | `UnexpectedEof` `UnexpectedChar` `InvalidEscape` `InvalidNumber` `InvalidUnicode` `InvalidDateTime` `InvalidDuration` `InvalidIndent` `InvalidEncoding` `TrailingGarbage` |
| Structure | `EmptyKey` `DuplicateKey` `KeyAfterValue` `RedefineSuperTable` `TypeMismatchInArray` `UnclosedBlock` |
| Limites de ressources | `DepthLimit` `StringTooLong` `TableTooLarge` `ArrayTooLarge` `TotalSizeExceeded` |
| Sémantique / schéma | `SchemaViolation` `RefinementViolation` `UnknownField` `ValueOutOfRange` `InvalidReference` `CircularReference` |
| Conversion | `LossyConversion` `UnsupportedFeature` |
| E/S | `IoFileNotFound` `IoPermissionDenied` `IoOther` |

## Exemple de composition {#composition-example}

Cette fonction convertit un document TOML contenant des valeurs compatibles JSON. Par exemple, `answer = 42` produit `{"answer":42}`. L’appelant reçoit l’erreur d’analyse ou de sérialisation si l’une des deux opérations échoue.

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

Utilisez `core.base.env.vars()` pour lire un instantané de l’environnement du processus. Chaque itération produit une paire `(Text, Text)` contenant un nom et sa valeur.

```verum
mount core.base.env.{vars};

for (key, value) in vars() {
    // fold into your own overlay however your merge strategy wants it
}
```

`core.configuration` ne fournit ni chargeur typé par schéma, ni fusion récursive de surcouches, ni interpolateur d’environnement intégré. Le code applicatif assemble directement valeurs par défaut, documents analysés et surcouches d’environnement à partir de `ConfigValue`, `ConfigFormat` et `core.base.env.vars()`.
