---
sidebar_position: 8
title: Gestionnaires de littéraux
description: "Littéraux étiquetés à la compilation (`sql#\"...\"`, `rx#\"...\"`, `json#\"...\"`, `sh#\"...\"`), interpolation étiquetée (`${expr}`), `@tagged_literal` et `@interpolation_handler`."
locale: "fr"
canonicalId: "language/meta/literal-handlers"
canonicalSha256: "533381eef2b053bf"
slug: "/fr/docs/language/meta/literal-handlers"
---

# Gestionnaires de littéraux {#literal-handlers}

Verum valide les littéraux spécifiques à un domaine dès la compilation plutôt que
de laisser les requêtes SQL, expressions régulières, dates, URI, documents JSON
ou commandes shell sous forme de chaînes `Text` non vérifiées.

La grammaire (`grammar/verum.ebnf`) prend en charge :

- **Les littéraux étiquetés** — `tag#"content"` (chaîne simple avec séquences
  d’échappement) et `tag#"""content"""` (chaîne brute multiligne).
- **Les littéraux étiquetés interpolés** — `tag#"prefix ${expr} suffix"` et
  `tag#"""... ${expr} ..."""`, combinant analyse de domaine à la compilation et
  interpolation sûre `${expr}`.
- **Les chaînes de formatage et gestionnaires d’interpolation sûre** — `f"..."` /
  `fmt"..."` intégrés et gestionnaires personnalisés déclarés avec
  `@interpolation_handler("name")`.

## Pourquoi des gestionnaires de littéraux {#why-literal-handlers}

```verum
// Sans littéraux étiquetés — simple Text, les erreurs attendent l’exécution :
let raw_sql: Text = "SELECT * FROM users WHERE id = ?";
let raw_re: Text = """^[a-z]+@[a-z]+\.[a-z]+$""";

// Avec littéraux étiquetés — analysés et validés à la compilation :
let q = sql#"SELECT * FROM users WHERE id = ${user_id}";
let re = rx#"^[a-z]+@[a-z]+\.[a-z]+$";
let created = d#"2025-01-15T10:30:00Z";
```

Les erreurs de syntaxe à l’intérieur d’un littéral étiqueté sont signalées à la
compilation avec l’empan source exact du littéral.

## Littéraux étiquetés {#tagged-literals}

Syntaxe (`grammar/verum.ebnf`) :

```ebnf
tagged_literal              = format_tag , '#' , tagged_content ;
tagged_content              = plain_string | raw_multiline ;
tagged_interpolated         = format_tag , '#' , tagged_interpolated_content ;
tagged_interpolated_content = raw_multiline_interpolated | plain_string_interpolated ;
tagged_interpolation = '${' , expression , '}' ;
```

### Forme multiligne {#multi-line-form}

Les guillemets triples `"""..."""` forment des chaînes brutes multilignes (sans
traitement des séquences d’échappement par barre oblique inversée ; écrivez
`""""` pour un triple guillemet littéral) tout en autorisant l’interpolation
`${expr}` dans les littéraux étiquetés interpolés :

```verum
let payload = json#"""
{
    "user": "${user_name}",
    "active": true
}
""";

let query = sql#"""
    SELECT id, name
    FROM users
    WHERE id = ${user_id}
      AND active = true
""";
```

### Littéraux étiquetés intégrés fournis avec le compilateur {#built-in-tagged-literals-shipped-with-the-compiler}

Le compilateur préenregistre ces analyseurs de littéraux étiquetés intégrés dans
`LiteralRegistry` (`crates/verum_compiler/src/literal_registry.rs`) :

| Étiquette(s) | Représentation analysée | Description |
|--------------|-------------------------|-------------|
| `d#`, `date#`, `datetime#` | `DateTime` (horodatage Unix) | Date / date-heure ISO 8601 (p. ex. `d#"2025-01-15T10:30:00Z"`) |
| `duration#`, `dur#` | `Duration` (nanosecondes) | Littéral de durée (p. ex. `dur#"500ms"`, `duration#"2h30m"`) |
| `rx#`, `regex#` | `Regex` | Expression régulière validée à la compilation |
| `interval#` | `Interval` | Intervalle numérique avec bornes inclusives/exclusives (p. ex. `interval#"[0, 100)"`) |
| `mat#`, `matrix#` | `Matrix` | Matrice à virgule flottante en ordre ligne par ligne (p. ex. `mat#"[[1, 2], [3, 4]]"`) |
| `url#`, `uri#` | `Uri` | URI / URL validée selon RFC 3986 |
| `email#` | `Email` | Adresse e-mail validée |
| `uuid#`, `guid#` | `Uuid` | UUID validé et normalisé |
| `json#` | `Json` | Valeur JSON validée à la compilation |
| `xml#` | `Xml` | Document XML validé à la compilation |
| `yaml#`, `yml#` | `Yaml` | Document YAML validé à la compilation |
| `sql#`, `sql.postgres#`, `pg#`, `psql#`, `sql.sqlite#`, `sqlite#`, `sql.mysql#`, `mysql#` | `Sql` | SQL validé à la compilation avec étiquette de dialecte, emplacements de paramètres `${expr}` et empreinte d’instruction 64 bits |
| `sh#` | `ShellCmd` | Gabarit de commande shell abaissé vers `core.shell.exec.sh()` avec `${expr}` échappé automatiquement via `core.shell.escape.Escaper.posix` (`$unsafe{...}` contourne l’échappement dans `unsafe`) |

De plus, `contract#"..."` est reconnu dans la grammaire pour les annotations de
contrat de vérification formelle.

### Enregistrer un gestionnaire `@tagged_literal` personnalisé {#registering-a-custom-taggedliteral-handler}

Les gestionnaires de littéraux étiquetés personnalisés sont enregistrés lors de
la passe 1 (`MetaRegistryPhase`) en attachant `@tagged_literal("tag")` à une
`meta fn`. La phase d’enregistrement valide que le gestionnaire :

1. Est déclaré en tant que `meta fn`.
2. Accepte **exactement un paramètre** (le texte du littéral).
3. Déclare un type de retour explicite.

```verum
mount core.meta.contexts.CompileDiag;
mount core.meta.span.MetaSpan;

@tagged_literal("semver")
public meta fn parse_semver(content: Text) -> SemVer
    using [CompileDiag]
{
    match SemVer.parse(&content) {
        Result.Ok(v) => v,
        Result.Err(err) => {
            CompileDiag.emit_error(
                f"invalid semver literal: {err}",
                MetaSpan.call_site(),
            );
            SemVer.zero()
        }
    }
}
```

:::note{title="Acheminement actuel pour les gestionnaires `@tagged_literal` personnalisés"}

Les étiquettes intégrées listées ci-dessus exécutent des analyseurs complets à la
compilation dans `LiteralRegistry`. Les gestionnaires `@tagged_literal("tag")`
définis par l’utilisateur sont validés et enregistrés dans `LiteralRegistry`
pendant la passe 1, tandis que l’invocation à la compilation de fonctions
gestionnaires Verum arbitraires produit actuellement `ParsedLiteral::Custom`
plutôt que d’exécuter le corps utilisateur en ligne.

:::

## Gestionnaires d’interpolation {#interpolation-handlers}

L’interpolation de chaîne intégrée utilise `f"Hello {name}"` (ou `fmt"..."`),
formatant chaque `{expr}` via `Display` avec des spécificateurs de format
optionnels (`{val:.2}`).

Pour une interpolation sûre spécifique à un domaine (comme les requêtes
paramétrées ou le balisage auto-échappé), la passe 1 (`MetaRegistryPhase`) prend
en charge `@interpolation_handler("name")` sur une `meta fn` à deux paramètres :

```verum
mount core.meta.token.TokenStream;
mount core.meta.contexts.{AstAccess, CompileDiag, MetaExpr};

@interpolation_handler("sql")
@safe
public meta fn sql_interpolate(template: &Text, args: &[MetaExpr]) -> TokenStream
    using [AstAccess, CompileDiag]
{
    quote {
        SqlQuery.with_params(${lift(template.clone())}, List.from_slice($args))
    }
}
```

Pour les gabarits SQL et shell dans du code courant aujourd’hui, privilégiez les
formes étiquetées interpolées intégrées
`sql#"SELECT * FROM users WHERE id = ${id}"` et `sh#"ls -la ${dir}"`, qui
effectuent l’analyse à la compilation, la paramétrisation et l’échappement POSIX
directement dans le compilateur.

## Annotations de sécurité du linter (`@safe` / `@unsafe`) {#linter-safety-annotations-safe-unsafe}

Le linter meta (`crates/verum_compiler/src/meta/linter/`) analyse les
gestionnaires `meta fn` — y compris les gestionnaires d’interpolation — pour
détecter les risques d’injection et de sécurité (injection SQL, injection de
commande, traversée de chemin, concaténation ou formatage non échappé d’entrées
externes) :

- `@safe` affirme que le gestionnaire passe toutes les vérifications de sécurité
  du linter meta ; si un motif non sûr est trouvé, le linter émet une erreur
  bloquante.
- `@unsafe` marque un gestionnaire qui émet intentionnellement une entrée non
  échappée ; les sites d’appel émettent des avertissements.
- Un gestionnaire non annoté présentant des motifs non sûrs détectés reçoit un
  avertissement et est automatiquement marqué `@unsafe`.

## Littéraux composites et adaptatifs au contexte {#composite-and-context-adaptive-literals}

La grammaire (`grammar/verum.ebnf` §1.5.4) définit également des productions
syntaxiques pour les littéraux composites (`ident#"..."`, `ident#(...)`,
`ident#[...]`, `ident#{...}`) et les littéraux adaptatifs au contexte nus
(littéraux de couleur hexadécimaux `#RRGGBB` / `#RRGGBBAA`, `@ident`, `$ident`).
Les attributs d’enregistrement personnalisés tels que `@suffixed_literal` ou
`@context_adaptive_literal` ne font pas partie du registre d’attributs du
compilateur ; utilisez les littéraux étiquetés intégrés ci-dessus ou des
constructeurs typés ordinaires (`Duration.from_millis(500)`,
`Money.from_cents(...)`) pour les unités métier.

## Voir aussi {#see-also}

- **[Littéraux étiquetés (page langage)](/fr/docs/language/tagged-literals)** —
  guide utilisateur de la syntaxe des littéraux en Verum.
- **[Sortes de macros](./macro-kinds)** — comment les gestionnaires de littéraux
  s’intègrent parmi les quatre formes de macros.
- **[API de flux de jetons](./token-api)** — `TokenStream`, `Literal`,
  `MetaSpan` et `CompileDiag`.
- **[Modèle de compilation](./compilation-model)** — enregistrement en passe 1 et
  règles du bac à sable.
- **[Diagnostics](./error-codes)** — codes d’erreur meta et avis du linter.
