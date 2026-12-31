---
sidebar_position: 11
title: configuration
description: "Sous-système de configuration indépendant du format — modèle ConfigValue, FormatRegistry, adaptateurs TOML 1.0 et JSON, conversion inter-formats vérifiée par capacités et taxonomie ConfigError."
status: partial
status_detail: "Les tests de conformité de l'interpréteur réussissent sur core-tests/configuration/{error,format,value,merge,convert,toml,json}, couvrant les identifiants de format, le routage de ConfigError, Clone/Debug/Eq de ConfigValue, la fusion de couches, la conversion vérifiée par capacités et les allers-retours TOML 1.0 / JSON. Le nettoyage de Shared<dyn ConfigFormat> sous l'interpréteur et la parité AOT native sont suivis séparément."
locale: "fr"
canonicalId: "stdlib/configuration"
canonicalSha256: "4e610e6b1e6346b7"
slug: "/fr/docs/stdlib/configuration"
---

# `core.configuration` — Sous-système de configuration universel {#core-configuration-universal-configuration-subsystem}

`core.configuration` fournit une surface unifiée dans l’**Anneau 2 (`data`)** pour analyser, sérialiser et convertir des documents de configuration entre formats via une représentation `ConfigValue` partagée. Les adaptateurs intégrés couvrent **TOML 1.0** (`core.configuration.toml`) et **JSON** (`core.configuration.json`), et les formats personnalisés se branchent sur le même `FormatRegistry` via le protocole `ConfigFormat`.

**Quand choisir `core.configuration` plutôt que `core.encoding` :**

- Utilisez `core.configuration` pour les fichiers de configuration rédigés par des humains (manifestes, paramètres de service, documents TOML), la détection automatique du format par chemin/extension/MIME et la conversion inter-formats vérifiée par capacités avec des politiques de perte explicites.
- Utilisez directement [`core.encoding`](/fr/docs/stdlib/encoding) pour l’échange machine en format filaire (JSON, Base64, hexadécimal, varint, JSON Pointer) sans abstractions de concentrateur de configuration.

## Démarrage rapide {#quick-start}

### Fonctions auxiliaires pures d’analyse TOML et d’identifiants de format (exécutables sans E/S disque) {#pure-toml-helpers}

```verum
mount core.configuration.toml.{parse, stringify_pretty};
mount core.configuration.{format_id_json, format_id_toml};
mount core.configuration.error.{ConfigErrorKind, config_error_kind_name};

fn main() {
    let src = "name = \"orders-api\"\nport = 8080\n";
    let doc = parse(&src).unwrap();
    let rendered = stringify_pretty(&doc);
    assert(rendered.contains("orders-api"));
    assert(rendered.contains("8080"));
    assert(format_id_toml() != format_id_json());
    let name = config_error_kind_name(&ConfigErrorKind.UnexpectedEof);
    assert_eq(name, "UnexpectedEof");
    print(f"configuration ok: toml={format_id_toml()}, kind={name}\n");
}
```

### Détection automatique du format à partir du chemin de fichier {#auto-detect-format}

```verum
mount core.configuration.{
    ConfigError, format_id_json, load_text_for_path, dump_text,
};
mount core.configuration.value.{as_int, as_string, as_table};

fn load_and_export(toml_source: &Text) -> Result<Text, ConfigError> {
    // Détecte automatiquement le format depuis l'extension du fichier via builtin_registry().
    let filename = "Verum.toml";
    let doc = load_text_for_path(toml_source, &filename)?;
    let root = as_table(&doc).unwrap();
    let k_name = "name".to_text();
    let k_port = "port".to_text();
    let name_val = root.get_key_value(&k_name).unwrap().1;
    let port_val = root.get_key_value(&k_port).unwrap().1;
    let name = as_string(name_val).unwrap();
    let port = as_int(port_val).unwrap();
    assert(!name.is_empty());
    assert(port > 0);

    // Sérialise la ConfigValue analysée en JSON via builtin_registry().
    let dst_fmt = format_id_json();
    dump_text(&doc, &dst_fmt)
}
```

## Choisir une API de configuration {#choosing-a-configuration-api}

| Besoin | API | Notes |
| --- | --- | --- |
| Analyser ou formater directement du TOML 1.0 | `core.configuration.toml.{parse, stringify, stringify_pretty}` | Surface directe `TomlValue` / `TomlError` sans surcoût de recherche dans le registre |
| Détecter automatiquement le format de configuration depuis le nom de fichier | `load_text_for_path(text, &filename)` | Achemine `.toml` et `.json` via `builtin_registry()` vers `ConfigValue` |
| Analyser ou sérialiser avec un identifiant de format explicite | `load_text` / `dump_text` (`format_id_toml()`, `format_id_json()`) | Sélection déterministe du format sans dépendre des extensions de fichier |
| Convertir des documents entre formats avec vérification de fidélité | `convert(text, &src_id, &dst_id, policy)` | Applique `LossPolicy` et signale `ConversionWarning` lorsque le format cible ne dispose pas des types source |
| Superposer des valeurs par défaut de base et des surcharges d’environnement | `merge_values` / `merge_tables` (`core.configuration.value`) | Fusion récursive en profondeur par recouvrement sur des tables `ConfigValue` |
| Échange machine en format filaire (JSON, Base64, hexadécimal, varint) | [`core.encoding`](/fr/docs/stdlib/encoding) | Codecs de plus bas niveau sans abstractions de concentrateur de configuration ni de recouvrement |

## Organisation des modules {#module-layout}

| Fichier | Contenu |
| --- | --- |
| `mod.vr` | Réexportations racine, `builtin_registry`, `load_text`, `load_text_for_path`, `dump_text`, `convert`. |
| `value.vr` | TAD à 14 variantes `ConfigValue`, prédicats (`is_*`), accesseurs (`as_*`), `type_name`, constructeurs et fusion récursive de couches (`merge_values`, `merge_tables`). |
| `format.vr` | `ConfigFormat`, `ConfigFormatOptions`, `FormatCapabilities`, `FormatRegistry`, fonctions auxiliaires de recherche et détection. |
| `convert.vr` | `LossPolicy`, `ConversionWarning`, `ConvertedDocument`, `convert_value_to_text`, `convert_text`, `validate_conversion`. |
| `error.vr` | `FormatId`, `ConfigError`, `ConfigErrorKind`, `ConfigErrorCategory`, `config_err`, `with_path`, `category`, `config_error_kind_name` et fonctions auxiliaires canoniques `format_id_*`. |
| `toml.vr` | Analyseur TOML 1.0 (`parse`, `parse_table`), sérialiseur (`stringify`, `stringify_pretty`), `TomlValue`, `TomlError`, `TomlErrorKind`, `to_config_value`, `from_config_value`, `TomlFormat`, `toml_format`, `register`. |
| `json.vr` | Adaptateur JSON (`JsonFormat`, `json_format`) au-dessus de `core.encoding.json` avec `json_to_config_value`, `json_from_config_value`, `from_json_error` et `register_json_format`. |

## Points d’entrée de premier niveau (`core.configuration`) {#top-level-entry-points-core-configuration}

La racine du module maintient un registre singleton initialisé paresseusement (`builtin_registry()`) qui publie les adaptateurs TOML et JSON au premier accès.

| Fonction | Signature | Comportement |
| --- | --- | --- |
| `builtin_registry` | `fn builtin_registry() -> &'static FormatRegistry` | Renvoie le registre partagé pré-rempli avec TOML et JSON. |
| `load_text` | `fn load_text(text: &Text, format_id: &FormatId) -> Result<ConfigValue, ConfigError>` | Analyse `text` à l’aide de l’adaptateur enregistré pour `format_id`. |
| `load_text_for_path` | `fn load_text_for_path(text: &Text, filename: &Text) -> Result<ConfigValue, ConfigError>` | Détecte automatiquement le format depuis l’extension de `filename` et analyse `text`. |
| `dump_text` | `fn dump_text(value: &ConfigValue, format_id: &FormatId) -> Result<Text, ConfigError>` | Sérialise `value` à l’aide de l’adaptateur enregistré pour `format_id`. |
| `convert` | `fn convert(text: &Text, src_id: &FormatId, dst_id: &FormatId, policy: LossPolicy) -> Result<ConvertedDocument, ConfigError>` | Analyse avec `src_id`, applique les vérifications de capacités selon `policy` et sérialise avec `dst_id`. |

## `ConfigValue` — Concentrateur universel de valeurs {#configvalue-universal-value-hub}

`ConfigValue` implémente `Clone` (copie profonde récursive), `Debug`, `PartialEq` structurel et `Eq`. Chaque adaptateur de format analyse vers `ConfigValue` et sérialise les variantes prises en charge vers du texte.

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

### Prédicats, accesseurs et constructeurs {#predicates-accessors-and-constructors}

Toutes les fonctions ci-dessous sont définies dans `core.configuration.value` et réexportées dans `core.configuration` :

| Groupe | Fonctions | Remarques |
| --- | --- | --- |
| Prédicats (`&ConfigValue -> Bool`) | `is_null`, `is_bool`, `is_int`, `is_float`, `is_number`, `is_string`, `is_bytes`, `is_datetime`, `is_duration`, `is_array`, `is_table`, `is_tagged` | `is_number` correspond à `ConfigInt` ou `ConfigFloat` ; `is_datetime` correspond aux quatre variantes temporelles. |
| Accesseurs par valeur | `as_bool(&ConfigValue) -> Maybe<Bool>`, `as_int(&ConfigValue) -> Maybe<Int>`, `as_float(&ConfigValue) -> Maybe<Float>` | `as_float` élargit également `ConfigInt` vers `Float`. |
| Accesseurs empruntés | `as_string -> Maybe<&Text>`, `as_bytes -> Maybe<&List<Byte>>`, `as_array -> Maybe<&List<ConfigValue>>`, `as_table -> Maybe<&Map<Text, ConfigValue>>` | Empruntent la charge utile sans cloner. |
| Diagnostics | `type_name(&ConfigValue) -> Text` | Renvoie `"null"`, `"bool"`, `"int"`, `"float"`, `"string"`, `"bytes"`, `"offset-datetime"`, `"local-datetime"`, `"local-date"`, `"local-time"`, `"duration"`, `"array"`, `"table"` ou `"tagged:<tag>"`. |
| Constructeurs | `null()`, `bool_v(Bool)`, `int_v(Int)`, `float_v(Float)`, `string_v(Text)`, `array_v(List<ConfigValue>)`, `table_v(Map<Text, ConfigValue>)`, `empty_table()`, `empty_array()` | Constructeurs concis de valeurs pour l’assemblage programmatique. |
| Fusion de couches | `merge_values(base: &ConfigValue, overlay: &ConfigValue) -> ConfigValue`, `merge_tables(base: &Map<Text, ConfigValue>, overlay: &Map<Text, ConfigValue>) -> Map<Text, ConfigValue>` | Fusion récursive immuable : les entrées `ConfigTable` imbriquées fusionnent clé par clé tandis que les scalaires et tableaux de `overlay` remplacent `base`. |

## `ConfigFormat`, `FormatCapabilities` et `FormatRegistry` {#configformat-formatcapabilities-and-formatregistry}

### Protocole `ConfigFormat` et `ConfigFormatOptions` {#configformat-protocol-and-configformatoptions}

`ConfigFormat` étend `Send + Sync` afin que les adaptateurs puissent être partagés en toute sécurité entre fils d’exécution au sein de `FormatRegistry` :

```verum
public type ConfigFormat is protocol extends Send + Sync {
    fn format_id(&self) -> FormatId;
    fn display_name(&self) -> Text;
    fn extensions(&self) -> List<Text>;
    fn mime_types(&self) -> List<Text>;
    fn capabilities(&self) -> FormatCapabilities;
    fn parse(&self, source: &Text) -> Result<ConfigValue, ConfigError>;
    fn parse_with_options(&self, source: &Text, options: &ConfigFormatOptions) -> Result<ConfigValue, ConfigError>;
    fn stringify(&self, value: &ConfigValue) -> Result<Text, ConfigError>;
    fn stringify_with_options(&self, value: &ConfigValue, options: &ConfigFormatOptions) -> Result<Text, ConfigError>;
};
```

`ConfigFormatOptions` porte un champ public `payload: ConfigValue`. `empty_options()` construit une table vide ; les adaptateurs sans options configurables appellent `options.require_empty(format_id)`, ce qui renvoie `ConfigErrorKind.UnsupportedFeature` sur toute charge utile non vide.

### `FormatCapabilities` {#formatcapabilities}

Chaque champ de `FormatCapabilities` est un `Bool` public. `default_capabilities()` active `has_null`, `has_heterogeneous_arrays` et `single_root` et positionne tous les autres champs à `false` :

| Champ | `default_capabilities()` / `JsonFormat` | `TomlFormat` |
| --- | --- | --- |
| `preserves_comments` | `false` | `false` |
| `has_null` | `true` | `false` |
| `has_bytes` | `false` | `false` |
| `has_offset_datetime` | `false` | `true` |
| `has_local_datetime` | `false` | `true` |
| `has_duration` | `false` | `false` |
| `has_references` | `false` | `false` |
| `has_heterogeneous_arrays` | `true` | `true` |
| `preserves_key_order` | `false` | `false` |
| `single_root` | `true` | `true` |

### `FormatRegistry` {#formatregistry}

`FormatRegistry` stocke des entrées `Shared<dyn ConfigFormat>` sous un `RwLock`. Les recherches clonent le handle `Shared` et libèrent le verrou de lecture avant d’exécuter le code de l’adaptateur. Les recherches par extension, chemin et MIME sont insensibles à la casse ASCII.

| Fonction | Signature | Description |
| --- | --- | --- |
| `registry_new` | `fn registry_new() -> FormatRegistry` | Crée un registre privé vide. |
| `register_format` | `fn register_format(reg: &FormatRegistry, fmt: Shared<dyn ConfigFormat>) -> Result<(), Text>` | Enregistre un adaptateur ; rejette les `format_id` en double. |
| `get_format` | `fn get_format(reg: &FormatRegistry, id: &FormatId) -> Maybe<Shared<dyn ConfigFormat>>` | Recherche par `FormatId` exact. |
| `detect_by_extension` | `fn detect_by_extension(reg: &FormatRegistry, ext: &Text) -> Maybe<Shared<dyn ConfigFormat>>` | Associe l’extension (sans point initial), insensible à la casse. |
| `detect_by_path` | `fn detect_by_path(reg: &FormatRegistry, path: &Text) -> Maybe<Shared<dyn ConfigFormat>>` | Extrait l’extension du dernier segment du chemin et effectue la correspondance. |
| `detect_by_mime` | `fn detect_by_mime(reg: &FormatRegistry, mime: &Text) -> Maybe<Shared<dyn ConfigFormat>>` | Associe le type MIME enregistré, insensible à la casse. |
| `registered_ids` | `fn registered_ids(reg: &FormatRegistry) -> List<FormatId>` | Prend un instantané de toutes les valeurs `FormatId` enregistrées. |

:::note{title="Avertissement sur le destructeur dans l’interpréteur"}
Sous l’interpréteur, la destruction du dernier propriétaire `Shared<dyn ConfigFormat>` après une recherche réussie dans le registre et un appel à l’adaptateur signale actuellement une erreur de nettoyage.
:::

## Conversion inter-formats et `LossPolicy` {#cross-format-conversion-and-losspolicy}

`core.configuration.convert` compose l’analyse, la vérification de capacités, la coercition et la sérialisation :

| Élément | Signature / Champs | Description |
| --- | --- | --- |
| `LossPolicy` | `Reject`, `Accept`, `AcceptWithWarnings` | Choisit si les fonctionnalités de destination non prises en charge échouent (`ConfigErrorKind.LossyConversion`), effectuent une coercition silencieuse ou effectuent une coercition avec avertissements structurés. |
| `ConversionWarning` | `{ public feature: Text, public coerced_to: Text, public path: Text }` | Décrit une valeur coercée et son chemin par points/indices (`""` à la racine). |
| `ConvertedDocument` | `{ public text: Text, public warnings: List<ConversionWarning> }` | Texte de destination plus les avertissements collectés (vide sous `Reject` et `Accept`). |
| `validate_conversion` | `fn validate_conversion(value: &ConfigValue, dst_caps: &FormatCapabilities) -> List<Text>` | Parcours à blanc renvoyant des entrées `"<path>: <feature>"` (`"<root>: <feature>"` à la racine ; `"local-date-or-time"` pour `ConfigLocalDate`/`ConfigLocalTime` ; ne descend pas récursivement dans les charges utiles `ConfigTagged`) pour chaque valeur qui serait perdue ; une liste vide signifie une conversion sans perte. |
| `convert_value_to_text` | `fn convert_value_to_text(value: &ConfigValue, dst: &dyn ConfigFormat, policy: LossPolicy) -> Result<ConvertedDocument, ConfigError>` | Coerce `value` selon `dst.capabilities()` sous `policy` et met en chaîne. |
| `convert_text` | `fn convert_text(source: &Text, src: &dyn ConfigFormat, dst: &dyn ConfigFormat, policy: LossPolicy) -> Result<ConvertedDocument, ConfigError>` | Analyse `source` avec `src`, puis exécute `convert_value_to_text` vers `dst`. |

Lorsque `policy` vaut `Accept` ou `AcceptWithWarnings`, les fonctionnalités absentes de `FormatCapabilities` de la destination sont coercées comme suit :

| Variante source | Capacité de destination vérifiée | Représentation coercée |
| --- | --- | --- |
| `ConfigNull` | `has_null` | Chaîne vide `""` (`coerced_to: "empty-string"`). |
| `ConfigBytes` | `has_bytes` | Chaîne Base64 standard avec remplissage (`coerced_to: "base64-string"`). |
| `ConfigOffsetDateTime` | `has_offset_datetime` | Chaîne RFC 3339 (`coerced_to: "string"`). |
| `ConfigLocalDateTime` / `ConfigLocalDate` / `ConfigLocalTime` | `has_local_datetime` | Chaîne RFC 3339 (`coerced_to: "string"`). |
| `ConfigDuration` | `has_duration` | Texte de durée compact (`"0s"`, `"Xns"`, `"Xms"`, `"Xs"`, `"Xm"`, `"Xh"`, précédé d’un `"-"` pour les durées négatives ; `coerced_to: "string"`). |
| `ConfigTagged(tag, payload)` | *(toujours avec perte)* | Retire l’étiquette et coerce récursivement `payload` (`coerced_to: "untagged-payload"`). |
| `ConfigArray` hétérogène | `has_heterogeneous_arrays` | Tableau des valeurs d’éléments mises en chaîne (`""` pour nul, `"true"`/`"false"` pour les booléens, texte décimal pour les entiers/flottants, texte brut pour les chaînes, Base64 pour les octets, RFC 3339 pour les types temporels, texte compact pour les durées, charges utiles sans étiquette pour les valeurs étiquetées, `[a, b]` pour les tableaux imbriqués et `{k=v}` pour les tables imbriquées ; `coerced_to: "string-array"`). |

## Adaptateurs de formats intégrés {#built-in-format-adapters}

### `core.configuration.toml` — TOML 1.0 {#core-configuration-toml-toml-1-0}

`core.configuration.toml` implémente un analyseur et sérialiseur strict [TOML 1.0.0](https://toml.io/en/v1.0.0) avec des plafonds de ressources intégrés (profondeur 128, chaîne 32 MiB, tableau 1 000 000 éléments, table 1 000 000 clés).

- **`TomlValue` (10 variantes) :** `TomlString(Text)`, `TomlInt(Int)`, `TomlFloat(Float)`, `TomlBool(Bool)`, `TomlOffsetDateTime(Rfc3339Time)`, `TomlLocalDateTime(Rfc3339Time)`, `TomlLocalDate(Rfc3339Time)`, `TomlLocalTime(Rfc3339Time)`, `TomlArray(List<TomlValue>)`, `TomlTable(Map<Text, TomlValue>)`.
- **`TomlError` et `TomlErrorKind` :** `TomlError` expose `kind(&self) -> &TomlErrorKind`, `position(&self) -> (Int, Int)` (ligne indexée à 1 et colonne en octets UTF-8) et `message(&self) -> &Text`, et implémente `Display`, `Debug`, `PartialEq` et `Eq`. `TomlErrorKind` compte 16 variantes (`UnexpectedEof`, `UnexpectedChar`, `InvalidEscape`, `InvalidNumber`, `InvalidUnicode`, `InvalidDateTime`, `DuplicateKey`, `DepthLimit`, `StringTooLong`, `TableTooLarge`, `ArrayTooLarge`, `TrailingGarbage`, `EmptyKey`, `KeyAfterValue`, `RedefineSuperTable`, `TypeMismatchInArray`).

| Fonction | Signature | Description |
| --- | --- | --- |
| `parse` | `fn parse(source: &Text) -> Result<TomlValue, TomlError>` | Analyse un document TOML en `TomlValue.TomlTable`. |
| `parse_table` | `fn parse_table(source: &Text) -> Result<Map<Text, TomlValue>, TomlError>` | Analyse directement dans la table racine. |
| `stringify` | `fn stringify(value: &TomlValue) -> Text` | Représentation compacte en ligne. |
| `stringify_pretty` | `fn stringify_pretty(value: &TomlValue) -> Text` | Mise en page de tables multi-lignes avec clés/sous-tables triées tout en préservant l’ordre des éléments de tableaux de tables. |
| `to_config_value` | `fn to_config_value(t: &TomlValue) -> ConfigValue` | Plongement sans perte dans `ConfigValue`. |
| `from_config_value` | `fn from_config_value(v: &ConfigValue) -> Result<TomlValue, ConfigError>` | Inverse partiel ; rejette `ConfigNull`, `ConfigBytes`, `ConfigDuration` et `ConfigTagged` avec `UnsupportedFeature`. |
| `toml_format` / `TomlFormat` | `fn toml_format() -> TomlFormat` | Adaptateur `ConfigFormat` (`format_id = "toml"`, extension `"toml"`, MIME `"application/toml"` et `"text/x-toml"`). |
| `register` | `fn register(reg: &FormatRegistry) -> Result<(), Text>` | Enregistre `TomlFormat` dans `reg`. |

### `core.configuration.json` — JSON {#core-configuration-json-json}

`core.configuration.json` encapsule `core.encoding.json` comme adaptateur `ConfigFormat` (`format_id = "json"`, extension `"json"`, MIME `"application/json"`). Contrairement à `core.configuration.toml`, ses fonctions auxiliaires de conversion portent le préfixe `json_` :

| Fonction | Signature | Description |
| --- | --- | --- |
| `json_format` / `JsonFormat` | `fn json_format() -> JsonFormat` | Construit l’adaptateur `ConfigFormat` JSON. |
| `json_to_config_value` | `fn json_to_config_value(value: &JsonValue) -> ConfigValue` | Plongement sans perte préservant `JsonInt`, `JsonFloat`, `JsonNull`, les tableaux et les objets. |
| `json_from_config_value` | `fn json_from_config_value(value: &ConfigValue) -> Result<JsonValue, ConfigError>` | Rejette les flottants non finis (`InvalidNumber`) et les variantes non JSON telles que les octets, dates-heures, durées et valeurs étiquetées (`UnsupportedFeature`). |
| `from_json_error` | `fn from_json_error(error: JsonError) -> ConfigError` | Traduit `JsonError` tout en préservant ligne, colonne, décalage en octets et message. |
| `register_json_format` | `fn register_json_format(registry: &FormatRegistry) -> Result<(), Text>` | Enregistre `JsonFormat` dans `registry`. |

## Taxonomie des erreurs {#error-taxonomy}

Un `ConfigError` porte le `format_id` d’origine, le `kind` structuré, les coordonnées source (`line` et `column` sont indexés à 1 avec des colonnes en octets UTF-8 ; `byte_offset` est indexé à 0), un `message` lisible par l’humain et un `path` de document optionnel :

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

- `config_err(format_id, kind, line, column, byte_offset, message) -> ConfigError` initialise `path` à `Maybe.None`.
- `with_path(err: ConfigError, path: Text) -> ConfigError` attache `Maybe.Some(path)` tout en préservant tous les autres champs.
- `category(k: &ConfigErrorKind) -> ConfigErrorCategory` associe chaque genre à la `ConfigErrorCategory` à cinq niveaux (`EcClient`, `EcUpstream`, `EcResource`, `EcConversion`, `EcInternal`). `ConfigError`, `ConfigErrorKind` et `ConfigErrorCategory` implémentent tous `Display`, `Debug`, `PartialEq`, `Eq` et `Clone`.
- `core.configuration.error.config_error_kind_name(k: &ConfigErrorKind) -> Text` renvoie le nom canonique de la variante. Notez que `config_error_kind_name` vit dans **`core.configuration.error`** et n’est **pas** réexportée à la racine de `core.configuration`.

### `FormatId` et fonctions auxiliaires canoniques {#formatid-and-canonical-helpers}

`FormatId` est un `Text` raffiné acceptant de 1 à 32 octets ASCII : le premier octet doit être une minuscule `a`–`z`, et les octets suivants peuvent être `a`–`z`, `0`–`9`, `_` ou `-`. Il implémente `PartialEq`, `Eq`, `Clone`, `Hash` et `Debug` directement sur son porteur `Text` sous-jacent.

`core.configuration.error` (réexporté à la racine) définit 13 fabriques canoniques de `FormatId` : `format_id_toml`, `format_id_json`, `format_id_yaml`, `format_id_jsonc`, `format_id_json5`, `format_id_ini`, `format_id_properties`, `format_id_hcl`, `format_id_hocon`, `format_id_nestedtext`, `format_id_kdl`, `format_id_cue` et `format_id_dhall`. Seuls TOML et JSON fournissent des adaptateurs intégrés ; les autres identifiants sont réservés aux adaptateurs personnalisés enregistrés auprès de `FormatRegistry`.

### Variantes de `ConfigErrorKind` {#configerrorkind-variants}

| Groupe | `ConfigErrorCategory` | Variantes |
| --- | --- | --- |
| Syntaxique | `EcClient` | `UnexpectedEof`, `UnexpectedChar`, `InvalidEscape`, `InvalidNumber`, `InvalidUnicode`, `InvalidDateTime`, `InvalidDuration`, `InvalidIndent`, `InvalidEncoding`, `TrailingGarbage` |
| Structurel | `EcClient` | `EmptyKey`, `DuplicateKey`, `KeyAfterValue`, `RedefineSuperTable`, `TypeMismatchInArray`, `UnclosedBlock` |
| Sémantique / schéma | `EcClient` | `SchemaViolation`, `RefinementViolation`, `UnknownField`, `ValueOutOfRange`, `InvalidReference`, `CircularReference` |
| Limites de ressources | `EcResource` | `DepthLimit`, `StringTooLong`, `TableTooLarge`, `ArrayTooLarge`, `TotalSizeExceeded` |
| Conversion | `EcConversion` | `LossyConversion`, `UnsupportedFeature` |
| E/S | `EcUpstream` | `IoFileNotFound`, `IoPermissionDenied`, `IoOther` |

## Exemples complets TOML ↔ JSON {#worked-toml-json-examples}

### Composition directe d’adaptateurs (sous-ensemble sans perte) {#direct-adapter-composition-lossless-subset}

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

### Conversion vérifiée par capacités avec avertissements {#capability-checked-conversion-with-warnings}

Lorsqu’un document TOML contient une date-heure native (ce dont JSON est dépourvu), `LossPolicy.AcceptWithWarnings` la coerce vers une chaîne RFC 3339 et signale le chemin exact dans le document :

```verum
mount core.configuration.{
    ConfigError, ConvertedDocument, LossPolicy, convert_text,
};
mount core.configuration.json.json_format;
mount core.configuration.toml.toml_format;

fn export_manifest_json(toml_doc: &Text) -> Result<ConvertedDocument, ConfigError> {
    let src = toml_format();
    let dst = json_format();
    let converted = convert_text(toml_doc, &src, &dst, LossPolicy.AcceptWithWarnings)?;
    for w in converted.warnings.iter() {
        print(f"coerced {w.path}: {w.feature} -> {w.coerced_to}");
    }
    Result.Ok(converted)
}
```

### Superposition de configuration et de variables d’environnement {#layering-configuration-and-environment-variables}

Utilisez `merge_values` / `merge_tables` pour superposer des valeurs par défaut, des paramètres de fichiers et des surcharges d’environnement sans muter les entrées (`core.configuration` n’inclut pas de lieur de schéma typé ni d’interpolateur de modèles intégrés) :

```verum
mount core.base.env.vars;
mount core.configuration.{ConfigValue, merge_tables, string_v};

fn overlay_env_prefix(base: &Map<Text, ConfigValue>, prefix: &Text) -> Map<Text, ConfigValue> {
    let mut env_layer: Map<Text, ConfigValue> = Map.new();
    for (key, value) in vars() {
        if key.starts_with(prefix) {
            let trimmed = key.substring(prefix.len(), key.len()).to_lowercase();
            env_layer.insert(trimmed, string_v(value));
        }
    }
    merge_tables(base, &env_layer)
}
```

## Statut {#status}

| Fichier | Statut | Remarques |
| --- | --- | --- |
| `error.vr` | **partial** | [core-tests/configuration/error](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/error) — `FormatId`, `ConfigErrorKind`, `ConfigErrorCategory`, `category`, `config_err` et `with_path`. |
| `value.vr` | **partial** | [core-tests/configuration/value](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/value) et [core-tests/configuration/merge](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/merge) — prédicats, accesseurs, `Clone`/`Debug`/`Eq` récursifs de `ConfigValue` et `merge_values`/`merge_tables`. |
| `format.vr` | **partial** | [core-tests/configuration/format](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/format) et [core-tests/configuration/registry](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/registry) — options de protocole et capacités couvertes sous l'interpréteur ; le nettoyage de `Shared<dyn ConfigFormat>` est suivi séparément. |
| `convert.vr` | **partial** | [core-tests/configuration/convert](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/convert) — validation, coercition de `LossPolicy` et diagnostics de chemins imbriqués. |
| `toml.vr` | **partial** | [core-tests/configuration/toml](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/toml) — analyseur, rédacteur formaté, chemins de tables et jeux d’essai de manifestes TOML 1.0. |
| `json.vr` | **partial** | [core-tests/configuration/json](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/json) — aller-retour et traduction d’erreurs de l’adaptateur JSON. |

## Voir aussi {#see-also}

- [`core.encoding`](/fr/docs/stdlib/encoding) — codecs JSON et Base64 sous-jacents.
- [`core.time`](/fr/docs/stdlib/time) — porteurs `Rfc3339Time` et `Duration` embarqués dans `ConfigValue`.
- [`core.cog`](/fr/docs/stdlib/cog) — manifestes de paquets analysés avec `core.configuration.toml`.
- [`core.base`](/fr/docs/stdlib/base) — `core.base.env.vars()` pour les surcharges issues de l’environnement du processus.
