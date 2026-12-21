---
sidebar_position: 25
title: Littéraux étiquetés
description: "Littéraux validés à la compilation — sql#, json#, rx#, url#, d#, et plus encore."
locale: "fr"
canonicalId: "language/tagged-literals"
canonicalSha256: "5e6bc2e21c7a3f0a"
slug: "/fr/docs/language/tagged-literals"
---

# Littéraux étiquetés {#tagged-literals}

Les littéraux étiquetés de Verum font le lien entre une chaîne d’octets et une valeur
fortement typée et validée à la compilation. La grammaire autorise n’importe quel
identifiant comme étiquette ; une quarantaine d’étiquettes sont reconnues nativement
par le compilateur et produisent de véritables types (`SqlQuery`, `Regex`, `Uri`, …) plutôt
que `Text`.

La syntaxe est toujours la même :

```verum
tag#"content"          // une seule ligne — séquences d’échappement traitées
tag#"""content"""      // brut, multiligne — sans séquences d’échappement
```

Le compilateur attribue à chaque littéral étiqueté son propre **type** au moment de l’analyse syntaxique —
cette moitié fonctionne, et c’est elle qui permet d’intercepter un `Uri`
utilisé là où un `Int` était attendu.

:::warning{title="Le contenu n’est pas validé"}
Un contenu manifestement invalide est accepté par **chaque** étiquette. La sonde complète tient en trois fichiers et accompagne cette
affirmation afin que vous puissiez la réexécuter :

```verum
// bad.vr — chaque littéral ci-dessous est absurde pour son étiquette
fn main() {
    let a = url#"ht!tp:// not a url ??";
    let b = ip#"999.999.999.999";
    let c = d#"not-a-date";
    let e = ver#"not-a-version";
    let f = rx#"[unclosed";
    let g = sql#"!!! not sql @@@";
    print("done");
}
```

`verum check bad.vr` se termine avec le code **0** sans aucun diagnostic. Remplacer chaque
littéral par un littéral bien formé renvoie également 0, ce qui en soi ne prouverait
rien — un vérificateur qui ignorerait le fichier renverrait aussi 0 deux fois.
La sonde comporte donc un troisième fichier qui DOIT échouer :

```verum
// mustfail.vr — le témoin
fn main() {
    let a = url#"https://example.com/path";
    let n: Int = a;   // error<E400>: Type mismatch: expected 'Int', found 'Uri'
    print("done");
}
```

```
verum check mustfail.vr
error<E400>: Type mismatch: expected 'Int', found 'Uri'
# exit 101
```

Ce témoin remplit deux rôles. Il montre que le vérificateur lit réellement ce fichier,
et il montre que l’étiquette DONNE bien un type au littéral — `Uri`, et non `Text`.
Le type est assigné ; seul le contenu reste non examiné. Un littéral mal formé
n’est donc pas une erreur de compilation aujourd’hui ; prévoyez de gérer l’échec là où vous
consommez la valeur.
:::

## Pourquoi des littéraux étiquetés ? {#why-tagged-literals}

Un simple `Text` n’indique rien au compilateur sur la forme des octets
qu’il transporte. Les littéraux étiquetés associent une **grammaire** et un **type résultat** :

| Vous écrivez                           | Vous obtenez       | Validé par                     |
|----------------------------------------|--------------------|--------------------------------|
| `json#"{\"k\": 1}"`                    | `Json`             | analyseur JSON5 souple         |
| `sql#"SELECT * FROM u WHERE id = 1"`   | `SqlQuery`         | grammaire SQL                  |
| `rx#"\\d{3}-\\d{4}"`                   | `Regex`            | compilateur d’expressions régulières |
| `url#"https://example.com/path"`       | `Uri`              | analyseur d’URL (RFC 3986)     |
| `d#"2026-04-17T12:00:00Z"`             | `DateTime`         | analyseur ISO-8601             |
| `ip#"2001:db8::1"`                     | `IpAddr`           | analyseur IPv4/IPv6            |
| `ver#"1.2.3-rc.4"`                     | `Version`          | analyseur de version sémantique |

La propriété essentielle : une valeur mal formée **ne peut pas exister** dans un programme
Verum. Les validateurs s’exécutent avant toute génération de code.

## Le registre complet des étiquettes {#the-full-tag-registry}

La grammaire regroupe les étiquettes par catégorie. Chaque catégorie listée ci-dessous est
acceptée par le compilateur ; les étiquettes personnalisées retombent sur des macros définies par l’utilisateur.

### Échange de données {#data-interchange}

Types résultats, vérifiés en passant chaque littéral là où un `Int`
est requis et en lisant le type nommé par le compilateur :

```verum
json#"..."     → Json
json5#"..."    → Text            // PAS un type distinct — voir ci-dessous
yaml#"..."     → Yaml
toml#"..."     → TomlValue
xml#"..."      → Xml
html#"..."     → HtmlTemplate
csv#"..."      → CsvData
```

`json5#` fait exception : il produit un simple `Text`, ce n’est donc qu’un alias
syntaxique qui n’apporte aucune de la discipline de typage des autres. Si vous
souhaitez l’aide du vérificateur de types, écrivez `json#`.

`json#` implémente une grammaire **souple** — proche de JSON5 :

```verum
let cfg = json#"""
    {
        name: "verum",       // clés sans guillemets
        features: [
            "refinement",
            "dependent",     // virgule finale autorisée
        ],
        /* commentaires de bloc autorisés */
        quoted_ok: 'guillemets simples aussi',
    }
""";
```

L’exemple à grammaire souple ci-dessus montre ce à quoi l’étiquette est *destinée* ; notez toutefois,
d’après l’avertissement en haut de cette page, que le contenu n’est pas réellement vérifié
selon cette grammaire aujourd’hui, de sorte qu’un corps qui n’est pas du tout du JSON compile également.

### Langages de requête {#query-languages}

```verum
sql#"..."      → SqlQuery        // SQL-92 avec extensions courantes
gql#"..."      → GraphQLDoc      // alias : graphql#
cypher#"..."   → CypherQuery     // Neo4j Cypher
sparql#"..."   → SparqlQuery
```

Les littéraux SQL participent au *typage structuré des requêtes* : le compilateur
infère les types des paramètres et la forme de la ligne de résultat à partir des
variables liées de la requête.

```verum
let q = sql#"SELECT id, email FROM users WHERE age >= $1";
// q : SqlQuery<Params=(Int,), Row={id: Int, email: Text}>
```

### Filtrage par motif {#pattern-matching}

```verum
rx#"..."       → Regex           // alias : re#, regex#
glob#"..."     → GlobPattern     // jokers de type shell
xpath#"..."    → XPathExpr
jpath#"..."    → JsonPathExpr    // JSONPath
```

Les littéraux regex sont validés à la compilation. Ils ne sont **pas** compilés
en expression régulière — consultez l’encadré de danger sur
[cookbook/regex](/fr/docs/cookbook/regex), qui mesure ce que fait réellement `rx#"..."`
aujourd’hui. Leur API publique est
[`text/regex`](/fr/docs/stdlib/text).

:::danger{title="Dix des dix-huit formes de cette page nomment un type qui n’existe pas"}

Recensement de tous les types déclarés dans `core/`, commentaires retirés
afin qu’un nom à l’intérieur d’un commentaire ne soit pas pris pour une déclaration :

```bash
grep -rnE '^ *(public |pub )?type +DateTime\b' core/ --include='*.vr'   # nothing
```

Absents : `csv` → `CsvData`, `cypher` → `CypherQuery`, **`d`/`date` →
`DateTime`**, `email` → `Email`, `gql` → `GraphQLQuery`, `mime` →
`MimeType`, `sparql` → `SparqlQuery`, `sql` → `SqlQuery`, `urn` →
`Urn`, `xpath` → `XPathExpr`.

Présents et utilisables comme types : `Regex`, `GlobPattern`, `JsonPath`,
`JsonValue`, `PathBuf`, `Url`, `Uuid`, `Duration` et `ShellCommand`.
Contrairement aux autres étiquettes — qui stockent actuellement une simple
chaîne à l’exécution, de sorte que les appels de méthode sont acheminés vers
`Text` — **`sh#"..."` est directement abaissé vers
`core.shell.command.ShellCommand`** (`ShellCommand.new(...)`) avec échappement
POSIX automatique de `${expr}` via `Escaper.posix` et insertion non échappée
explicite `$unsafe{expr}` dans les deux niveaux (niveau 0 et niveau 1 AOT ; voir
[Mode script → littéraux `sh#`](/fr/docs/getting-started/script-mode#top-level-statements)).
Pour les autres étiquettes, la page sur les expressions régulières documente le
comportement actuel de chaîne brute.

Les deux moitiés du compilateur divergent également au sujet de `url#` : une table
indique `Url`, une autre indique `Uri`, et `Uri` n’est déclaré nulle part — le
vérificateur signale une méthode manquante « for type `Uri` » sur un type qui
n’existe pas.

À l’exception de `sh#"..."`, considérez le registre d’étiquettes ci-dessous
comme la surface visée et construisez les valeurs typées via le constructeur
propre de chaque type lors de l’exécution du code.
:::

### Identifiants {#identifiers}

```verum
url#"..."      → Url             // RFC 3986
uri#"..."      → Uri             // URI générique (sur-ensemble d’URL)
email#"..."    → EmailAddress    // local+domaine RFC 5321
path#"..."     → Path            // chemin du système de fichiers, adapté à la plateforme
mime#"..."     → MimeType        // RFC 6838
uuid#"..."     → Uuid            // RFC 4122 (v1–v8)
urn#"..."      → Urn
```

### Temporel {#temporal}

```verum
d#"2026-04-17"                → Date
d#"2026-04-17T12:00:00Z"      → DateTime
d#"12:00:00"                  → Time
dur#"2h30m"                   → Duration
tz#"Europe/Warsaw"            → TimeZone
```

Alias : `date#`, `time#`, `datetime#`. Le compilateur lève l’ambiguïté de
`d#"..."` en inspectant le contenu — aucun genre explicite n’est nécessaire.

### Réseau {#networking}

```verum
ip#"192.168.1.1"              → IpAddress    // v4 ou v6
ip#"2001:db8::1"              → IpAddress
cidr#"10.0.0.0/8"             → CidrBlock
mac#"aa:bb:cc:dd:ee:ff"       → MacAddress
host#"api.example.com"        → HostName
```

### Gestion de versions, encodage {#versioning-encoding}

```verum
ver#"1.2.3"                   → SemVer        // alias : semver#
b64#"SGVsbG8="                → Bytes         // validé en base64
hex#"deadbeef"                → Bytes
pct#"Hello%20World"           → Text          // encodé en pourcentage → Text
```

### Structuré {#structured}

```verum
mat#"1 2; 3 4"                → Matrix        // matrice en ordre ligne majeure
vec#"1, 2, 3"                 → Vector
interval#"[0, 1)"             → Interval
ratio#"3/4"                   → Ratio
tensor#"..."                  → Tensor
```

### Code / script {#code-script}

```verum
sh#"..."                      → ShellCommand  // échappement POSIX `${expr}` + insertion `$unsafe{expr}`
css#"..."                     → CssDoc
lua#"..."                     → LuaScript
asm#"..."                     → AsmBlock
contract#"..."                → Contract      // spécification formelle
```

### Scientifique {#scientific}

```verum
chem#"H2O"                    → ChemFormula
music#"C major"               → MusicExpr
geo#"POINT(-74.006 40.7128)"  → GeoShape      // WKT
```

## Interpolation : `${expr}` dans les littéraux étiquetés {#interpolation-expr-inside-tagged-literals}

Les littéraux étiquetés prennent en charge l’interpolation d’expressions avec une substitution
**sûre vis-à-vis de la capture**. La séquence d’échappement est toujours `${expr}` — un `$` isolé est littéral.

```verum
let table = "users";
let id    = 42;

let q = sql#"""
    SELECT *
    FROM ${table}
    WHERE id = ${id}
""";
```

Le SQL généré est **paramétré** — aucune concaténation de chaînes
n’a lieu. `${table}` est interprété par le validateur SQL comme une position
d’identifiant ; `${id}` est inféré comme un paramètre. C’est ainsi que les littéraux
étiquetés neutralisent les injections : c’est le validateur, et non le programmeur, qui
décide où les insertions sont sûres.

Pour JSON :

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

Le validateur JSON exige des insertions `${...}` aux positions où une valeur JSON
est attendue ; insérer des octets bruts dans une position de clé est une erreur :

```verum
// Erreur : ${user.field_name} en position de clé JSON
let bad = json#"{\"${user.field_name}\": 1}";
```

## Guillemets simples ou triples {#single-vs-triple-quotes}

| Forme                | Échappements ? | Multiligne ? | Règle de doublement pour `"""` |
|----------------------|----------------|--------------|-------------------------------|
| `tag#"..."`          | oui            | non          | s. o.                         |
| `tag#"""..."""`      | non            | oui          | `""""..."""" `                |

Le contenu entre triples guillemets est **brut** — pas de `\n`, pas de `\t`. La seule séquence d’échappement est
la règle du quadruple guillemet : un `"""` dans le contenu s’écrit `""""`.

```verum
let literal = rx#""""bar"""";   // regex qui reconnaît la chaîne bar"""
```

L’interpolation (`${expr}`) fonctionne aussi bien sous la forme simple que sous la forme triple.

## Étiquettes personnalisées {#custom-tags}

Le registre des étiquettes est fermé pour les validateurs du compilateur, mais ouvert au
code utilisateur. Une macro définie par l’utilisateur (`meta fn foo`) dont le nom correspond à une
étiquette inconnue intercepte le littéral au moment de l’analyse syntaxique :

```verum
meta fn kdl(input: tt) -> meta TokenStream {
    // analyser du KDL à la compilation, émettre un KdlDoc
}

let doc = kdl#"""
    node "greeting" {
        say "hello"
    }
""";
```

Règles pour les étiquettes personnalisées :

1. La macro **doit** être déclarée `meta fn` et retourner un `TokenStream`.
2. Le nom de la macro est l’étiquette.
3. Le corps reçoit le contenu du littéral sous forme de `tt` (arbre de jetons — octets
   UTF-8 bruts encapsulés).
4. Les erreurs de validation sont signalées via `@error(...)` ; la compilation
   s’interrompt avec le diagnostic de la macro.

## Les littéraux étiquetés dans le système de types {#tagged-literals-in-the-type-system}

Le type résultat d’un littéral étiqueté interagit avec l’ensemble du système de types :

```verum
// Littéral étiqueté raffiné :
let even: Int { self % 2 == 0 } = 42;

// Une expression régulière à longueur raffinée (à la compilation) :
let short_id: Regex { self.as_str().len() <= 16 } = rx#"[A-Z]{4}";

// Littéraux étiquetés en contexte const :
const ROUTE: Url = url#"https://verum-lang.org/docs";
```

Les raffinements sur le résultat sont vérifiés après la validation.

## Interaction avec `@verify` {#interaction-with-verify}

Les littéraux étiquetés sont particulièrement précieux pour le code vérifié par SMT :

```verum
@verify(formal)
fn route(req: Request) -> Response
    where ensures result.status != 400
{
    match req.path {
        p if p.matches(rx#"/api/v1/users/\d+") => user_handler(req),
        _ => Response.not_found(),
    }
}
```

L’expression régulière est compilée une seule fois au moment de la vérification. Le moteur SMT
raisonne sur l’ensemble des motifs reconnus, et non sur des chaînes arbitraires.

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

- **[Syntaxe](/fr/docs/language/syntax#tagged-literals)** — le registre lexical.
- **[Métaprogrammation](/fr/docs/language/meta/overview)** — définir des étiquettes personnalisées.
- **[`text/regex`](/fr/docs/stdlib/text)** — l’API `Regex`.
- **[Sécurité](/fr/docs/guides/security)** — les littéraux étiquetés comme défense
  contre les injections.
