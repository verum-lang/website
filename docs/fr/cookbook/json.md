---
title: "Analyser et valider du JSON"
description: "Analyser du texte à l'exécution en JsonValue, valider les champs applicatifs et construire une sortie JSON."
locale: "fr"
canonicalId: "cookbook/json"
canonicalSha256: "bfc9486a0adf8294"
slug: "/fr/docs/cookbook/json"
---

# Analyser et valider du JSON {#parse-and-validate-json}

`core.encoding.json` analyse du texte à l'exécution en `JsonValue`, un arbre explicite
de valeurs nulles, booléennes, nombres, chaînes, tableaux et objets. Décodez cet arbre
vers vos enregistrements applicatifs en vérifiant les champs dont vous avez besoin.

`parse` et `parse_strict` ne sont pas des désérialiseurs génériques. Aucun n'accepte de
paramètre de type ni ne renvoie votre enregistrement du simple fait d'une annotation de type. Les
protocoles `Serialize` et `Deserialize` décrivent une interface de sérialisation
distincte ; les dériver ne transforme pas `json.parse(&text)` en une conversion
d'enregistrement.

## Démarrage rapide {#quick-start}

Analysez du JSON de façon stricte avec une borne de taille en octets, confirmez
la sérialisation aller-retour avec `stringify` et vérifiez que les clés
d'objet en double sont rejetées :

```verum
mount core.encoding.json.{parse_strict, stringify};

fn main() {
    let raw = "{\"host\": \"127.0.0.1\", \"port\": 8080}";
    let parsed = parse_strict(&raw, 64 * 1024).unwrap();
    let compact = stringify(&parsed);
    assert(compact.contains(&"8080"));

    // Les clés en double sont rejetées par parse_strict
    let dup = "{\"k\": 1, \"k\": 2}";
    assert(parse_strict(&dup, 64 * 1024).is_err());
    print(f"json ok: {compact}");
}
```

## Analyser un document {#parse-a-document}

Utilisez `parse_strict` lorsque le contrat d'entrée exige une limite de taille de document
et le refus des clés d'objet répétées :

```verum
mount core.encoding.json.{JsonError, parse_strict, stringify};

fn compact_json(source: &Text) -> Result<Text, JsonError> {
    let value = parse_strict(source, 64 * 1024)?;
    Result.Ok(stringify(&value))
}
```

La borne compte la source UTF-8 complète en octets, y compris les espaces
et les séquences d'échappement. L'analyseur rejette un document trop volumineux avant de
construire les chaînes et conteneurs JSON. Cela ne borne pas les allocations
effectuées par la couche d'entrée avant qu'elle ne fournisse le `Text`.

La détection des doublons compare les clés décodées au sein de chaque objet. Par exemple,
`{"name": 1, "\u006eame": 2}` est rejeté ; la même clé dans deux objets frères
est autorisée. Les objets imbriqués sont également vérifiés. Ces deux points d'entrée pour document complet
rejettent le contenu final excédentaire, les commentaires et les virgules finales.

Le point d'entrée de compatibilité `parse(source: &Text)` n'a pas de borne d'octets de document
fournie par l'appelant et conserve la dernière valeur pour une clé répétée. `decode`
suit ce même comportement. Tous ces points d'entrée conservent les limites d'imbrication,
de chaînes et de collections de l'implémentation.

Pour une entrée réseau bornée arrivant sous forme de `&[Byte]`, utilisez
`decode_bytes_strict(bytes, max_bytes)` — elle rejette l'UTF-8 invalide à sa
position d'octet d'origine, applique `max_bytes` et refuse les clés d'objet
décodées en double. Vous pouvez aussi valider l'UTF-8 en amont avec
`Text.from_utf8(bytes)` avant d'appeler `parse_strict`. À l'inverse,
`decode_bytes` utilise une conversion UTF-8 avec perte et l'analyseur de
compatibilité.

## Décoder explicitement un enregistrement typé {#decode-a-typed-record-explicitly}

Le décodeur suivant exige que `host` soit une chaîne et `port` un
entier compris entre 1 et 65535 inclus. Il sépare les erreurs de syntaxe des erreurs de
schéma. Les champs d'objet supplémentaires sont ignorés par cet exemple ; ajoutez une
vérification des clés autorisées si votre contrat d'entrée les interdit.

```verum
mount core.encoding.json.{JsonError, parse_strict};

type ServerConfig is {
    host: Text,
    port: Int,
};

type ConfigError is Syntax(JsonError) | Schema(Text);

fn parse_config(source: &Text) -> Result<ServerConfig, ConfigError> {
    let value = match parse_strict(source, 64 * 1024) {
        Result.Ok(value) => value,
        Result.Err(error) => return Result.Err(ConfigError.Syntax(error)),
    };
    let fields = match value.as_object() {
        Maybe.Some(fields) => fields,
        Maybe.None => return Result.Err(ConfigError.Schema("expected an object")),
    };
    let host = match fields.get("host") {
        Maybe.Some(item) => match item.as_string() {
            Maybe.Some(text) => text,
            Maybe.None => return Result.Err(ConfigError.Schema("host must be a string")),
        },
        Maybe.None => return Result.Err(ConfigError.Schema("host is required")),
    };
    let port = match fields.get("port") {
        Maybe.Some(item) => match item.as_int() {
            Maybe.Some(number) => number,
            Maybe.None => return Result.Err(ConfigError.Schema("port must be an integer")),
        },
        Maybe.None => return Result.Err(ConfigError.Schema("port is required")),
    };
    if port < 1 || port > 65535 {
        return Result.Err(ConfigError.Schema("port must be between 1 and 65535"));
    }
    Result.Ok(ServerConfig { host: host, port: port })
}
```

Par exemple, `{"host":"localhost","port":8080}` a la forme attendue.
`{"host":"localhost","port":"8080"}` échoue à la vérification d'entier, et un champ
`port` manquant produit une erreur de schéma distincte. La vérification d'intervalle appartient à
`parse_config` ; l'analyseur JSON ne connaît pas les règles de port de l'application.

Choisissez les valeurs par défaut, les clés renommées, les enregistrements imbriqués et le comportement face aux champs inconnus dans
votre décodeur. Une analyse JSON réussie seule n'établit aucune de ces politiques.

## Lire des valeurs dynamiques {#read-dynamic-values}

Conservez la valeur sous forme de `JsonValue` lorsque sa structure est déterminée à l'exécution.
Les accesseurs renvoient `Maybe` (et `is_null()` renvoie `Bool`), ce qui permet de traiter
explicitement les valeurs manquantes ou de mauvais type :

| Accesseur | Résultat |
|---|---|
| `is_null()` | `Bool` |
| `as_bool()` | `Maybe<Bool>` |
| `as_int()` | `Maybe<Int>` ; uniquement la variante entière |
| `as_float()` | `Maybe<Float>` ; convertit également la variante entière |
| `as_string()` | `Maybe<Text>` ; clone la charge utile de la chaîne |
| `as_array()` | `Maybe<&List<JsonValue>>` |
| `as_object()` | `Maybe<&Map<Text, JsonValue>>` |

Les accesseurs mutables `as_array_mut()` et `as_object_mut()`, ainsi que l'alias
`JsonMap` pour `Map<Text, JsonValue>`, sont également exportés.

`core.base.data.parse_json(input: Text)` est un analyseur distinct renvoyant
`Result<Data, DataError>`. `Data` et `JsonValue` ont des variantes et des
accesseurs différents. L'analyseur JSON ne fournit pas de conversion d'enregistrement `Data.try_into<User>()` ;
utilisez l'approche de décodage explicite ci-dessus ou un désérialiseur
implémenté séparément.

## Construire une sortie JSON {#build-json-output}

Construisez une `JsonValue` et passez-la à `stringify`, `encode` (alias de
`stringify`) ou `stringify_pretty`. En reprenant l'exemple `ServerConfig` ci-dessus :

```verum
mount core.collections.Map;
mount core.encoding.json.{JsonValue, json_int, json_string, json_object, stringify};

fn config_json(config: &ServerConfig) -> Text {
    let mut fields: Map<Text, JsonValue> = Map.new();
    fields.insert("host", json_string(config.host.clone()));
    fields.insert("port", json_int(config.port));
    let value = json_object(fields);
    stringify(&value)
}
```

Les constructeurs `json_null`, `json_bool`, `json_int`, `json_float`, `json_string`,
`json_array` et `json_object` encapsulent les variantes de valeur correspondantes.
`json_number` est un autre nom pour le constructeur à virgule flottante.

Les deux sérialiseurs renvoient un `Text` complet. L'indentation élégante (*pretty printing*) utilise une
indentation fixe de deux espaces ; il n'y a pas de paramètre de flux d'écriture ni d'options
de formatage. Écrivez le texte retourné via l'API d'E/S de votre choix.

## Gérer les erreurs d'analyse {#handle-parser-errors}

`JsonError` est un enregistrement. Lisez ses champs `line`, `column`,
`byte_offset` et `message` pour obtenir un diagnostic, ou faites un filtrage par
motif sur `kind` pour une politique particulière. Les positions de ligne et de
colonne commencent à un (les colonnes comptant les octets de la source), et
`byte_offset` commence à zéro depuis le début de l'entrée.

```verum
mount core.encoding.json.parse_strict;

fn inspect_json(source: &Text) {
    match parse_strict(source, 64 * 1024) {
        Result.Ok(_) => print("valid JSON document"),
        Result.Err(error) =>
            eprint(f"bad JSON at {error.line}:{error.column}: {error.message}"),
    }
}
```

L'analyseur strict ajoute ces types d'erreur aux erreurs de syntaxe et de limites partagées :

| Type | Signification |
|---|---|
| `DuplicateKey` | Une clé d'objet décodée se répète au sein du même objet |
| `DocumentTooLarge` | La longueur en octets de la source dépasse `max_bytes` |
| `InvalidLimit` | `max_bytes` est négatif |

Un document vide échoue toujours à l'analyse. Une borne de zéro octet n'autorise aucun document
JSON non vide. Les erreurs de schéma telles qu'un champ applicatif manquant sont gérées
par le décodeur, comme `ConfigError.Schema` ci-dessus ; ce ne sont pas des variantes de
`JsonErrorKind`.

## Traiter du JSON Lines {#process-json-lines}

L'analyse construit un arbre de valeurs complet. Il n'existe ni analyseur événementiel JSON ni
sérialiseur en flux dans ce module. Pour JSON Lines, découpez et bornez chaque
ligne complète dans votre couche d'entrée, puis analysez une ligne à la fois :

```verum
mount core.encoding.json.{JsonValue, JsonError, parse_strict};

fn parse_line(line: &Text) -> Result<JsonValue, JsonError> {
    parse_strict(line, 16 * 1024)
}
```

Gérez les lignes vides selon votre format de fichier. Chaque ligne acceptée produit une
`JsonValue` ; appliquez ensuite votre décodeur d'enregistrement. Analyser une ligne à la fois
borne le document transmis à l'analyseur, mais un lecteur d'entrée a aussi besoin de sa
propre limite de longueur de ligne.

`parse_value` accepte une valeur initiale suivie d'autres données. Son résultat ne comporte ni
compteur d'octets consommés ni curseur, donc il ne fournit pas de cadrage de flux
incrémental.

## Détails de représentation {#representation-details}

- **Mémoire :** les chaînes analysées possèdent leur stockage `Text` ; les tableaux et les objets possèdent leur
  stockage `List` et `Map`. Ne présumez pas une analyse sans allocation.
- **Nombres :** `JsonInt` stocke un `Int` ; les formes décimales/à exposant utilisent `JsonFloat`.
  Un jeton entier hors de l'intervalle d'`Int` bascule en virgule flottante,
  ce qui peut entraîner une perte de précision. Validez explicitement les exigences numériques exactes.
- **Sortie en virgule flottante :** JSON ne possède ni `NaN` ni valeurs infinies. Validez
  la finitude avant la sérialisation ; `stringify` renvoie `Text` sans
  résultat d'erreur pour de telles valeurs.
- **Ordre des objets :** la sérialisation suit l'ordre d'itération de la table associative et ne
  trie pas les clés. N'utilisez pas la sortie habituelle de `stringify` comme JSON canonique pour
  des signatures.

Ces API d'exécution sont définies dans
[`core/encoding/json.vr`](https://github.com/verum-lang/verum/blob/main/core/encoding/json.vr).
Les [littéraux étiquetés](/fr/docs/language/tagged-literals) empruntent un chemin de compilation
distinct ; leur validation ne s'exécute pas lorsqu'un `Text` à l'exécution est analysé.

## Voir aussi {#see-also}

- [Référence d'encodage](/fr/docs/stdlib/encoding) — valeurs JSON, points d'entrée et
  autres formats de données.
- [Bibliothèque de base](/fr/docs/stdlib/base) — les interfaces distinctes `Data`, `Serialize` et
  `Deserialize`.
- [Utilitaires texte](/fr/docs/stdlib/text) — conversion de texte et d'UTF-8.
