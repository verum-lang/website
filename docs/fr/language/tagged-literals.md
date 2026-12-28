---
sidebar_position: 25
title: Littéraux étiquetés
description: "Littéraux typés par domaine — sql#, json#, rx#, url#, d#, sh#, et plus encore."
locale: "fr"
canonicalId: "language/tagged-literals"
canonicalSha256: "2d34334a6606ca55"
slug: "/fr/docs/language/tagged-literals"
---

# Littéraux étiquetés {#tagged-literals}

Les littéraux étiquetés de Verum associent une étiquette de domaine au contenu d’une chaîne de caractères afin que le compilateur attribue un type de domaine (`SqlQuery`, `Regex`, `Uri`, `Json`, `ShellCommand`, …) plutôt qu’un simple `Text`. La grammaire autorise n’importe quel identifiant comme étiquette, et une quarantaine d’étiquettes intégrées sont reconnues nativement par le compilateur.

La syntaxe est toujours la même :

```verum
tag#"content"          // une seule ligne — séquences d’échappement traitées
tag#"""content"""      // brut, multiligne — sans séquences d’échappement
```

:::warning{title="Portée actuelle de la validation et de l’abaissement selon les pipelines"}
La gestion des littéraux étiquetés diffère entre le pipeline CLI par défaut et le pipeline autonome d’expansion de macros :

- **Pipeline CLI par défaut `CompilationPipeline` (`verum check`, `verum run`, `verum build`)** :
  - **Les vérifications structurelles à l’analyse syntaxique (`verum_fast_parser`)** ne s’exécutent que pour `json#` (jeton JSON initial valide et délimitation équilibrée des `{}` / `[]` / guillemets) et `sh#` (guillemets équilibrés et aucune barre oblique inverse finale en dehors de `${...}`). Toutes les autres étiquettes (`url#`, `ip#`, `d#`, `ver#`, `rx#`, `sql#`, …) sont acceptées sans validation du contenu.
  - **La vérification de types (`verum_types`)** attribue à chaque étiquette reconnue son type nominal (`Uri`, `IpAddr`, `DateTime`, `Version`, `Regex`, `SqlQuery`, `ShellCommand`, …), de sorte que les incompatibilités de types sont rejetées :

    ```verum
    fn main() {
        let a = url#"https://example.com/path";
        let n: Int = a;   // error<E400>: Type mismatch: expected 'Int', found 'Uri'
    }
    ```

    Les corps mal formés dans les étiquettes autres que `json#` et `sh#` ne sont pas rejetés par `verum check` :

    ```verum
    fn main() {
        let a = url#"ht!tp:// not a url ??";
        let b = ip#"999.999.999.999";
        let c = d#"not-a-date";
        let e = ver#"not-a-version";
        let f = rx#"[unclosed";
        let g = sql#"!!! not sql @@@";
    }
    ```

  - **Génération de code (`verum_vbc`)** : **`sh#"..."`** s’abaisse directement vers `core.shell.command.ShellCommand.new(...)` avec échappement POSIX automatique sur `${expr}` via `core.shell.escape.Escaper.posix` et insertions explicites `$unsafe{expr}` aussi bien au Niveau 0 qu’en AOT de Niveau 1. Les autres littéraux étiquetés s’abaissent actuellement vers de simples constantes chaîne à l’exécution.
- **`MacroExpansionPhase` + `LiteralRegistry` (`verum_compiler::api::compile_with_config`)** :
  Des analyseurs complets de contenu à la compilation pour les étiquettes intégrées (`d#`, `dur#`, `rx#`, `interval#`, `mat#`, `url#`/`uri#`, `email#`, `uuid#`/`guid#`, `json#`, `xml#`, `yaml#`/`yml#`, `sql#` + étiquettes de dialectes, et `sh#`) résident dans `LiteralRegistry` (`crates/verum_compiler/src/literal_registry.rs`) et s’exécutent lorsque `MacroExpansionPhase` traite des nœuds `LiteralKind::Tagged`. Consultez **[Gestionnaires de littéraux](/fr/docs/language/meta/literal-handlers)** pour l’API de `LiteralRegistry` et l’architecture des passes.

En dehors de `sh#"..."`, construisez les objets de domaine à l’exécution au moyen du constructeur de chaque type de la bibliothèque standard (par exemple `Regex.new`, `Url.parse` ou `Uuid.parse`) lorsque la validation et les méthodes métier sont nécessaires à l’exécution.
:::

## Pourquoi des littéraux étiquetés ? {#why-tagged-literals}

Un simple `Text` n’indique rien au compilateur sur le domaine des octets qu’il transporte. Les littéraux étiquetés associent une **étiquette de domaine**, un **type résultat nominal** et (via `LiteralRegistry`) un **analyseur à la compilation** :

| Vous écrivez                           | Type nominal (`verum_types`) | Analyseur `LiteralRegistry` |
|----------------------------------------|------------------------------|-----------------------------|
| `json#"{\"k\": 1}"`                    | `Json`                       | Analyseur JSON (+ vérification structurelle à l’analyse syntaxique) |
| `sql#"SELECT * FROM u WHERE id = 1"`   | `SqlQuery`                   | Analyseur de dialecte SQL   |
| `rx#"\\d{3}-\\d{4}"`                   | `Regex`                      | Validateur d’expressions régulières |
| `url#"https://example.com/path"`       | `Uri`                        | Analyseur d’URI (RFC 3986)  |
| `d#"2026-04-17T12:00:00Z"`             | `DateTime`                   | Analyseur ISO-8601          |
| `ip#"2001:db8::1"`                     | `IpAddr`                     | *(typage uniquement ; aucun analyseur intégré)* |
| `ver#"1.2.3-rc.4"`                     | `Version`                    | *(typage uniquement ; aucun analyseur intégré)* |

L’attribution de types nominaux distincts sépare les littéraux de domaine du `Text` non typé lors de la vérification de types, tandis que `LiteralRegistry` fournit les analyseurs à la compilation utilisés dans `MacroExpansionPhase`.

## Le registre complet des étiquettes {#the-full-tag-registry}

L’analyseur syntaxique abaisse chaque littéral source `tag#"..."` / `tag#"""..."""` (à l’exception de `contract#`, qui utilise `LiteralKind::Contract`) en `LiteralKind::Composite`, et `verum_types` attribue les types nominaux présentés ci-dessous (`crates/verum_types/src/infer/env.rs`). Les étiquettes non reconnues se rabattent sur `Text`, sauf si elles sont prises en charge par une déclaration personnalisée `@tagged_literal`.

### Échange de données {#data-interchange}

```verum
json#"..."     → Json            // vérification structurelle de base à l’analyse syntaxique
json5#"..."    → Text            // non reconnu dans le typage Composite ; se rabat sur Text
yaml#"..."     → Yaml            // alias : yml#
toml#"..."     → TomlValue
xml#"..."      → Xml
html#"..."     → HtmlTemplate
csv#"..."      → CsvData
```

`json#` vérifie la structure JSON de base à l’analyse syntaxique (jeton JSON initial valide et accolades, crochets et guillemets équilibrés) et analyse le JSON complet dans `LiteralRegistry` :

```verum
let cfg = json#"""
    {
        "name": "verum",
        "features": [
            "refinement",
            "dependent"
        ]
    }
""";
```

`json5#` est reconnu par la grammaire des étiquettes de l’analyseur lexical, mais la table de typage `Composite` de l’analyseur syntaxique ne lui attribue pas de type nominal distinct, de sorte qu’il se rabat sur `Text`. Privilégiez `json#` lorsque vous souhaitez un typage nominal et des vérifications structurelles à l’analyse syntaxique.

### Langages de requête {#query-languages}

```verum
sql#"..."      → SqlQuery
gql#"..."      → GraphQLQuery    // alias : graphql#
cypher#"..."   → CypherQuery
sparql#"..."   → SparqlQuery
```

`verum_types` attribue actuellement le type nominal non paramétré `SqlQuery` aux littéraux `sql#`. Dans `LiteralRegistry`, l’analyseur SQL (`sql#`, `sql.postgres#`, `pg#`, `psql#`, `sql.sqlite#`, `sqlite#`, `sql.mysql#`, `mysql#`) valide la syntaxe du dialecte, compte les emplacements de paramètres `${expr}` et calcule une empreinte de requête sur 64 bits.

### Filtrage par motif {#pattern-matching}

```verum
rx#"..."       → Regex           // alias : re#, regex#, regexp#
glob#"..."     → GlobPattern
xpath#"..."    → XPathExpr
jpath#"..."    → JsonPath        // alias : jsonpath#
```

`LiteralRegistry` inclut un validateur d’expressions régulières à la compilation pour `rx#` et `regex#` (exécuté dans `MacroExpansionPhase`). Dans le pipeline CLI par défaut, `rx#"..."` attribue le type `Regex` sans valider ni compiler le motif en une valeur `Regex` exécutable — consultez [Livre de recettes → Regex](/fr/docs/cookbook/regex) et [`text/regex`](/fr/docs/stdlib/text) pour construire des motifs exécutables avec `Regex.new(...)`.

:::danger{title="Types nominaux d’étiquettes vs déclarations concrètes dans core/"}

Plusieurs types d’étiquettes attribués par `verum_types` sont des noms nominaux symboliques sans déclaration `type` concrète correspondante dans `core/` :

- **Déclarés dans `core/`** : `Regex`, `GlobPattern`, `JsonPath`, `JsonValue`, `TomlValue`, `PathBuf`, `Url`, `IpAddr`, `Uuid`, `Time`, `Duration`, `Interval`, `Matrix`, `Vector`, `Tensor`, `SemVer` et `ShellCommand` (notez que `core.net.http.Version` est l’énumération de version du protocole HTTP plutôt qu’un type de version sémantique).
- **Nominaux uniquement (sans déclaration de type concrète dans `core/`)** : `CsvData`, `CypherQuery`, `DateTime`, `Email`, `GraphQLQuery`, `HtmlTemplate`, `MimeType`, `SparqlQuery`, `SqlQuery`, `Timezone`, `Uri`, `Urn`, `XPathExpr`, `Xml`, `Yaml`, `CssStyles`, `CidrRange`, `MacAddr`, `Hostname`, `Base64`, `HexBytes`, `PercentEncoded`, `LuaScript`, `Assembly`, `GeoCoord`, `ChemicalFormula` et `MusicNotation`.

De plus, le vérificateur de types maintient deux tables d’étiquettes distinctes : les littéraux source analysés comme `LiteralKind::Composite` (`crates/verum_types/src/infer/env.rs`) utilisent `Uri`, `Json`, `Yaml`, `Xml`, `HtmlTemplate`, `CssStyles`, `Hostname`, `ChemicalFormula`, `MusicNotation` et `GeoCoord`, tandis que `infer_tagged_literal_type` pour `LiteralKind::Tagged` (`crates/verum_types/src/infer/modules.rs`) associe ces étiquettes à `Url`, `JsonValue`, `YamlValue`, `XmlDocument`, `HtmlDocument`, `CssStylesheet`, `Host`, `Chemical`, `Musical` et `GeoPoint` (et associe également `json5#` à `JsonValue` et `ratio#` à `Ratio`). Comme le littéral source `url#"..."` emprunte le chemin `Composite`, il est typé `Uri` plutôt que `core.net.url.Url`.

À la différence des autres étiquettes — qui s’abaissent actuellement en simples constantes chaîne à l’exécution — **`sh#"..."` s’abaisse directement vers `core.shell.command.ShellCommand`** (`ShellCommand.new(...)`) avec échappement POSIX automatique sur `${expr}` via `Escaper.posix` et insertions explicites non échappées `$unsafe{expr}` aussi bien au Niveau 0 qu’en AOT de Niveau 1 (voir [Mode script → littéraux `sh#`](/fr/docs/getting-started/script-mode#top-level-statements)). Pour les autres domaines dans du code exécutable, construisez les valeurs via le constructeur propre à chaque type de la bibliothèque standard (`Regex.new`, `Url.parse`, `Uuid.parse`, etc.).
:::

### Identifiants {#identifiers}

```verum
url#"..."      → Uri             // RFC 3986 (`Url` dans infer_tagged_literal_type)
uri#"..."      → Uri             // URI générique (`Url` dans infer_tagged_literal_type)
email#"..."    → Email           // alias : mail#
path#"..."     → PathBuf         // chemin du système de fichiers
mime#"..."     → MimeType        // RFC 6838
uuid#"..."     → Uuid            // alias : guid#
urn#"..."      → Urn
```

### Temporel {#temporal}

```verum
d#"2026-04-17"                → DateTime   // alias : date#, datetime#, dt#
d#"2026-04-17T12:00:00Z"      → DateTime
time#"12:00:00"                → Time
dur#"2h30m"                   → Duration   // alias : duration#
tz#"Europe/Warsaw"            → Timezone   // alias : timezone#
```

Tous les littéraux `d#`, `date#`, `datetime#` et `dt#` attribuent le type nominal `DateTime` ; utilisez `time#` pour `Time`, `dur#`/`duration#` pour `Duration` et `tz#`/`timezone#` pour `Timezone`.

### Réseau {#networking}

```verum
ip#"192.168.1.1"              → IpAddr     // v4 ou v6
ip#"2001:db8::1"              → IpAddr
cidr#"10.0.0.0/8"             → CidrRange
mac#"aa:bb:cc:dd:ee:ff"       → MacAddr
host#"api.example.com"        → Hostname   // `Host` dans infer_tagged_literal_type
```

### Gestion de versions, encodage {#versioning-encoding}

```verum
ver#"1.2.3"                   → Version    // alias : semver#, version#
b64#"SGVsbG8="                → Base64     // alias : base64#
hex#"deadbeef"                → HexBytes
pct#"Hello%20World"           → PercentEncoded // alias : percent#
```

### Structuré {#structured}

```verum
mat#"1 2; 3 4"                → Matrix     // alias : matrix#
vec#"1, 2, 3"                 → Vector     // alias : vector#
interval#"[0, 1)"             → Interval
ratio#"3/4"                   → Text       // `Ratio` dans infer_tagged_literal_type
tensor#"[[1, 2], [3, 4]]"     → Tensor<Int, [2, 2]>
```

### Code / script {#code-script}

```verum
sh#"..."                      → ShellCommand  // alias : shell#, bash# ; `${expr}` échappé POSIX + `$unsafe{expr}`
css#"..."                     → CssStyles     // alias : style# (`CssStylesheet` dans infer_tagged_literal_type)
lua#"..."                     → LuaScript
asm#"..."                     → Assembly
contract#"..."                → Text          // littéral de spécification formelle (`LiteralKind::Contract`)
```

### Scientifique {#scientific}

```verum
chem#"H2O"                    → ChemicalFormula  // alias : chemical#, formula#
music#"C major"               → MusicNotation    // alias : note#, melody#
geo#"40.7128,-74.0060"        → GeoCoord         // `GeoPoint` dans infer_tagged_literal_type
```

## Interpolation : `${expr}` dans les littéraux étiquetés {#interpolation-expr-inside-tagged-literals}

Les littéraux étiquetés prennent en charge l’interpolation d’expressions avec `${expr}` — un `$` isolé est littéral.

Dans `sh#"..."`, le générateur de code VBC abaisse directement les insertions `${expr}` au Niveau 0 comme en AOT de Niveau 1, en échappant chaque valeur interpolée via `core.shell.escape.Escaper.posix` (tandis que `$unsafe{expr}` insère explicitement du texte non échappé) :

```verum
let dir = "/tmp/my reports";
let cmd = sh#"ls -la ${dir}";
```

Dans `sql#` et `json#`, `${expr}` marque des positions d’insertion de paramètres ou de valeurs pour l’analyseur du domaine :

```verum
let table = "users";
let id    = 42;

let q = sql#"""
    SELECT *
    FROM ${table}
    WHERE id = ${id}
""";
```

```verum
let user = User { id: 42, email: "a@b" };

let payload = json#"""
    {
        "id":    ${user.id},
        "email": ${user.email},
        "admin": false
    }
""";
```

Notez que l’extraction des emplacements de paramètres `sql#` s’exécute dans `LiteralRegistry` (`MacroExpansionPhase`), tandis que dans le pipeline CLI par défaut, seul `sh#` effectue actuellement l’abaissement complet de `${expr}` à l’exécution.

## Guillemets simples ou triples {#single-vs-triple-quotes}

| Forme                | Échappements ? | Multiligne ? | Règle de guillemet fermant |
|----------------------|----------------|--------------|----------------------------|
| `tag#"..."`          | oui            | non          | `"` ferme le littéral ; échappez les guillemets internes avec `\"` |
| `tag#"""..."""`      | non            | oui          | `"` et `""` internes sont littéraux ; `N >= 3` guillemets `"` consécutifs ferment le littéral en conservant `N - 3` guillemets finaux littéraux |

Le contenu entre triples guillemets est **brut** — pas de `\n`, pas de `\t`. Les guillemets simples `"` et doubles `""` à l’intérieur du corps n’ont pas besoin d’être échappés ; une séquence de trois guillemets `"` consécutifs ou plus ferme le littéral en conservant `N - 3` guillemets à la fin du contenu :

```verum
let quoted = rx#""""bar"""";    // le motif est "bar" (4 guillemets fermants -> 1 " littéral + """)
```

L’interpolation (`${expr}`) fonctionne aussi bien sous la forme simple que sous la forme triple.

## Étiquettes personnalisées {#custom-tags}

Les gestionnaires de littéraux étiquetés définis par l’utilisateur sont déclarés en attachant `@tagged_literal("tag")` à une `meta fn` à un seul paramètre dotée d’un type de retour explicite :

```verum
mount core.meta.contexts.CompileDiag;
mount core.meta.span.MetaSpan;
mount core.meta.token.TokenStream;

@tagged_literal("kdl")
public meta fn kdl(raw: Text) -> TokenStream
    using [CompileDiag]
{
    // analyser du KDL à la compilation et émettre les jetons construisant un KdlDoc
}

let doc = kdl#"""
    node "greeting" {
        say "hello"
    }
""";
```

Règles imposées durant la passe 1 (`MetaRegistryPhase`) :

1. Le gestionnaire **doit** porter `@tagged_literal("tag")` sur une `meta fn`.
2. Il **doit** prendre exactement un paramètre (le contenu du littéral) et déclarer un type de retour explicite.
3. Les erreurs de validation sont signalées via `CompileDiag.emit_error(...)` (ou `@error(...)` en position d’expression).

Consultez **[Gestionnaires de littéraux](/fr/docs/language/meta/literal-handlers)** pour l’état complet de l’enregistrement et de la répartition (`ParsedLiteral::Custom` vs analyseurs `LiteralRegistry` intégrés).

## Les littéraux étiquetés dans le système de types {#tagged-literals-in-the-type-system}

Le type nominal d’un littéral étiqueté se compose avec les raffinements et les déclarations `const` :

```verum
// Valeur raffinée :
let even: Int { self % 2 == 0 } = 42;

// Littéral étiqueté avec son type nominal :
const ROUTE: Uri = url#"https://verum-lang.org/docs";
```

## Interaction avec `@verify` {#interaction-with-verify}

Lors de la vérification de code qui effectue une correspondance sur des expressions régulières, construisez un `Regex` compilé avec `Regex.new(...)` et appelez `.is_match(text)` (`Text.matches` est un itérateur de sous-chaînes, et non un prédicat regex) :

```verum
mount core.text.regex.Regex;

@verify(formal)
fn route(req: Request, users_re: &Regex) -> Response
    where ensures result.status != 400
{
    match req.path {
        p if users_re.is_match(p) => user_handler(req),
        _ => Response.not_found(),
    }
}
```

## Grammaire {#grammar}

D’après la [référence de grammaire](/fr/docs/reference/grammar-ebnf) :

```ebnf
tagged_literal        = format_tag , '#' , tagged_content ;
tagged_content        = plain_string | raw_multiline ;

tagged_interpolated   = format_tag , '#' , tagged_interpolated_content ;
tagged_interpolated_content
                      = raw_multiline_interpolated
                      | plain_string_interpolated ;

tagged_interpolation  = '${' , expression , '}' ;
```

## Voir aussi {#see-also}

- **[Syntaxe](/fr/docs/language/syntax#tagged-literals)** — la surface lexicale.
- **[Gestionnaires de littéraux](/fr/docs/language/meta/literal-handlers)** — `LiteralRegistry`, `@tagged_literal` et `@interpolation_handler`.
- **[Métaprogrammation](/fr/docs/language/meta/overview)** — programmation à la compilation et enregistrement multipasse.
- **[`text/regex`](/fr/docs/stdlib/text)** — l’API `Regex`.
- **[Sécurité](/fr/docs/guides/security)** — interpolation sûre et défense contre les injections.
