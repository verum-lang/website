---
sidebar_position: 8
title: Gestionnaires de littéraux
description: "Littéraux étiquetés (sql#\"...\", rx#\"...\", json#\"...\", sh#\"...\"), analyseurs LiteralRegistry, interpolation étiquetée (${expr}), @tagged_literal et @interpolation_handler."
locale: "fr"
canonicalId: "language/meta/literal-handlers"
canonicalSha256: "58b7edf268cdd8ae"
slug: "/fr/docs/language/meta/literal-handlers"
---

# Gestionnaires de littéraux {#literal-handlers}

L’architecture des gestionnaires de littéraux de Verum sépare les littéraux
spécifiques à un domaine — requêtes SQL, expressions régulières, dates, URI,
documents JSON et commandes shell — des chaînes `Text` non typées via des types
de domaine nominaux et des analyseurs à la compilation dans `LiteralRegistry`.

La grammaire (`grammar/verum.ebnf`) prend en charge :

- **Les littéraux étiquetés** — `tag#"content"` (chaîne simple avec séquences
  d’échappement) et `tag#"""content"""` (chaîne brute multiligne).
- **Les littéraux étiquetés interpolés** — `tag#"prefix ${expr} suffix"` et
  `tag#"""... ${expr} ..."""`, combinant étiquettes de domaine et interpolation
  `${expr}`.
- **Les chaînes de formatage et gestionnaires d’interpolation sûre** — `f"..."` /
  `fmt"..."` intégrés et gestionnaires personnalisés déclarés avec
  `@interpolation_handler("name")`.

:::warning{title="Portée du pipeline : MacroExpansionPhase vs CLI par défaut"}

L’analyse complète à la compilation via `LiteralRegistry::parse_literal`
s’exécute dans `MacroExpansionPhase` (`verum_compiler::api::compile_with_config`)
lors du traitement des nœuds `LiteralKind::Tagged`.

Le `CompilationPipeline` par défaut de la CLI (`verum check`, `verum run`,
`verum build`) n’invoque actuellement **pas** `LiteralRegistry::parse_literal` :
il effectue des vérifications structurelles basiques à l’analyse syntaxique sur
`json#` et `sh#` (`verum_fast_parser`), attribue des types d’étiquette nominaux
dans `verum_types`, et abaisse directement `sh#` vers
`core.shell.command.ShellCommand.new(...)` avec échappement POSIX
(`Escaper.posix`), sans valider le contenu des autres étiquettes. Voir
**[Littéraux étiquetés](/fr/docs/language/tagged-literals)** pour le tableau
complet des types et le comportement d’abaissement de la CLI par défaut.

:::

## Démarrage rapide {#quick-start}

Utilisez les littéraux de formatage intégrés (`f"..."`) et les littéraux entiers
typés (`0xFF_u8`) vérifiés directement par le compilateur :

```verum
fn main() {
    let label = "verum";
    let version = 5;
    let formatted = f"{label}-v{version}";
    assert_eq(formatted, "verum-v5");
    assert_eq(0xFF_u8, 255_u8);
    print(f"meta-literals ok: {formatted}");
}
```

## Pourquoi des gestionnaires de littéraux {#why-literal-handlers}

```verum
// Simple Text — aucun type de domaine :
let raw_sql: Text = "SELECT * FROM users WHERE id = ?";
let raw_re: Text = """^[a-z]+@[a-z]+\.[a-z]+$""";

// Littéraux étiquetés — types de domaine nominaux, avec analyseurs LiteralRegistry :
let q = sql#"SELECT * FROM users WHERE id = ${user_id}";
let re = rx#"^[a-z]+@[a-z]+\.[a-z]+$";
let created = d#"2025-01-15T10:30:00Z";
```

Lorsque `MacroExpansionPhase` invoque `LiteralRegistry::parse_literal`, les
erreurs de syntaxe à l’intérieur d’un littéral étiqueté pris en charge sont
signalées à la compilation avec l’empan source exact du littéral.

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
traitement des séquences d’échappement par barre oblique inversée ; les `"` et
`""` imbriqués sont littéraux, et une suite de `N >= 3` guillemets consécutifs
ferme le littéral avec `N - 3` guillemets littéraux en fin de chaîne) tout en
autorisant l’interpolation `${expr}` dans les littéraux étiquetés interpolés :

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

### Littéraux étiquetés intégrés dans `LiteralRegistry` {#built-in-tagged-literals-shipped-with-the-compiler}

`LiteralRegistry` (`crates/verum_compiler/src/literal_registry.rs`)
préenregistre ces analyseurs de littéraux étiquetés intégrés pour
`MacroExpansionPhase` (`verum_compiler::api::compile_with_config`) :

| Étiquette(s) | Variante `ParsedLiteral` | Description |
|--------------|--------------------------|-------------|
| `d#`, `date#`, `datetime#` | `DateTime` (horodatage Unix) | Date / date-heure ISO 8601 (p. ex. `d#"2025-01-15T10:30:00Z"`) |
| `duration#`, `dur#` | `Duration` (nanosecondes) | Littéral de durée (p. ex. `dur#"500ms"`, `duration#"2h30m"`) |
| `rx#`, `regex#` | `Regex` | Validateur d’expression régulière |
| `interval#` | `Interval` | Intervalle numérique avec bornes inclusives/exclusives (p. ex. `interval#"[0, 100)"`) |
| `mat#`, `matrix#` | `Matrix` | Matrice à virgule flottante en ordre ligne par ligne (p. ex. `mat#"[[1, 2], [3, 4]]"`) |
| `url#`, `uri#` | `Uri` | Analyseur d’URI / URL RFC 3986 |
| `email#` | `Email` | Analyseur d’adresse e-mail |
| `uuid#`, `guid#` | `Uuid` | Analyseur d’UUID normalisé |
| `json#` | `Json` | Analyseur JSON (également vérifié structurellement à l’analyse syntaxique dans la CLI par défaut) |
| `xml#` | `Xml` | Analyseur de document XML |
| `yaml#`, `yml#` | `Yaml` | Analyseur de document YAML |
| `sql#`, `sql.postgres#`, `pg#`, `psql#`, `sql.sqlite#`, `sqlite#`, `sql.mysql#`, `mysql#` | `Sql` | Analyseur SQL avec étiquette de dialecte, emplacements de paramètres `${expr}` et empreinte d’instruction 64 bits |

Deux étiquettes supplémentaires sont gérées en dehors de `LiteralRegistry::register_builtin_handlers()` :

- **`sh#`** : non préenregistrée dans la table de gestionnaires de `LiteralRegistry` (bien qu’elle dispose d’une branche `ParsedLiteral::ShellCmd`) ; dans la génération de code VBC (`verum_vbc`), elle s’abaisse directement vers `core.shell.command.ShellCommand.new(...)` avec `${expr}` échappé automatiquement via `core.shell.escape.Escaper.posix` (`$unsafe{...}` contourne l’échappement).
- **`contract#"..."`** : reconnue dans la grammaire pour les annotations de contrat de vérification formelle.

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

:::note{title="Acheminement actuel pour les gestionnaires @tagged_literal intégrés et personnalisés"}

Dans `MacroExpansionPhase` (`verum_compiler::api::compile_with_config`), les
étiquettes intégrées listées ci-dessus exécutent leurs analyseurs à la
compilation dans `LiteralRegistry` pour les nœuds `LiteralKind::Tagged`, tandis
que les gestionnaires `@tagged_literal("tag")` définis par l’utilisateur sont
validés et enregistrés pendant la passe 1 et produisent actuellement
`ParsedLiteral::Custom` plutôt que d’exécuter le corps Verum utilisateur en
ligne.

Dans le `CompilationPipeline` par défaut de la CLI (`verum check`, `verum run`,
`verum build`), `LiteralRegistry::parse_literal` n’est pas invoqué : les
littéraux étiquetés reçoivent des types nominaux dans `verum_types`, des
vérifications structurelles basiques à l’analyse syntaxique s’exécutent pour
`json#` et `sh#`, et `sh#` s’abaisse directement vers `ShellCommand.new(...)`.
Voir **[Littéraux étiquetés](/fr/docs/language/tagged-literals)**.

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

public type SqlQuery is {
    template: Text,
    params:   List<Text>,
};

@interpolation_handler("sql")
@safe
public meta fn sql_interpolate(template: &Text, args: &[MetaExpr]) -> TokenStream
    using [AstAccess, CompileDiag]
{
    quote {
        SqlQuery {
            template: ${lift(template.clone())},
            params: List.from_slice($args),
        }
    }
}
```

Dans le code exécutable sur le pipeline CLI par défaut, `sh#"ls -la ${dir}"`
s’abaisse directement vers `ShellCommand.new(...)` avec échappement POSIX
automatique sur `${expr}` aussi bien au Niveau 0 qu’en AOT Niveau 1 ; l’analyse
des emplacements de paramètres de `sql#"SELECT * FROM users WHERE id = ${id}"`
s’exécute dans `LiteralRegistry` sous `MacroExpansionPhase` (en dehors de
`MacroExpansionPhase`, utilisez les API de requêtes paramétrées dans
`core.database` lors de l’exécution de requêtes à l’exécution).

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
