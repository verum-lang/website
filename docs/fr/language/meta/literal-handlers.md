---
sidebar_position: 8
title: "Gestionnaires de littéraux"
description: "Littéraux étiquetés (sql#\"...\"), littéraux suffixés (42_px), gestionnaires d’interpolation et comment enregistrer les vôtres."
locale: "fr"
canonicalId: "language/meta/literal-handlers"
canonicalSha256: "341511ea5ef1738e"
slug: "/fr/docs/language/meta/literal-handlers"
---

# Gestionnaires de littéraux {#literal-handlers}

Un gestionnaire de littéraux est une méta-fonction qui reçoit le texte
brut d’un littéral et renvoie un `TokenStream`. Le système de littéraux
de Verum repose entièrement sur cette primitive. Il n’existe aucune liste
codée en dur de formes littérales « spéciales » — `sql#"..."`,
`json#"..."`, `rx#"..."`, `42_px`, `3.14_ft` et tout le reste sont
extensibles par l’utilisateur et implémentés par des méta-fonctions
ordinaires sur lesquelles le compilateur aiguille l’appel.

Cette page constitue la référence complète pour les trois catégories de
gestionnaires de littéraux : les **littéraux étiquetés**, les
**littéraux suffixés** et les **gestionnaires d’interpolation**. La
quatrième forme — les littéraux adaptatifs au contexte — est une
composition des trois premières, présentée à la fin.

## Pourquoi des gestionnaires de littéraux {#why-literal-handlers}

La motivation : les données spécifiques à un domaine dans le code source
d’un programme sont mal représentées par des chaînes opaques.

```verum
// Sans gestionnaires — tout est Text, chaque erreur survient à l’exécution :
let q: Text = "SELECT * FROM users WHERE id = ?";
let re: Text = r"^[a-z]+@[a-z]+\.[a-z]+$";
let width: Int = 120;   // s’agit-il de pixels, de pourcentages, de colonnes ?

// Avec gestionnaires — typé à la compilation, validé à la compilation :
let q = sql#"SELECT * FROM users WHERE id = :id";   // SqlQuery<[id: Int]>
let re = rx#"^[a-z]+@[a-z]+\.[a-z]+$";             // CompiledRegex
let width = 120_px;                                 // Pixels
```

Le texte du littéral est analysé à la compilation, typé avec précision,
et toute erreur de syntaxe apparaît comme une erreur de compilation
pointant à l’intérieur du littéral. L’exécution manipule la
représentation analysée, et non la chaîne.

## Littéraux étiquetés {#tagged-literals}

Forme : `tag#"content"` (ligne unique) ou `tag#"""content"""`
(multiligne). L’étiquette (`tag`) est un identifiant qui désigne un
gestionnaire enregistré ; le contenu (`content`) est le texte compris entre
les délimiteurs.

### Enregistrer un gestionnaire {#registering-a-handler}

```verum
@tagged_literal("sql")
pub meta fn sql_literal(content: Text, span: Span) -> TokenStream
    using [AstAccess, CompileDiag]
{
    let parsed = match SqlParser.parse(&content) {
        Result.Ok(ast) => ast,
        Result.Err(e) => {
            CompileDiag.emit_error(&f"sql: {e.message}", e.span_within(span));
            return TokenStream.empty();
        }
    };

    let param_names = parsed.bind_params.iter().map(|p| p.name).collect();
    let param_types = parsed.infer_param_types();

    quote {
        SqlQuery<[${lift(param_types)}]>.from_parsed(
            ${lift(parsed.to_canonical())},
            ${lift(param_names)}
        )
    }
}
```

### Utilisation {#usage}

```verum
let q = sql#"SELECT id, name FROM users WHERE id = :id AND active = :active";
// q a le type SqlQuery<[id: Int, active: Bool]>
// Erreurs à la compilation :
//   - SQL mal formé
//   - Colonne ou table absente du schéma (si le contexte Schema est disponible)
//   - Paramètre lié sans liaison Verum correspondante
```

### Forme multiligne {#multi-line-form}

```verum
let html = html#"""
    <div class="card">
      <h2>{title}</h2>
      <p>{body}</p>
    </div>
"""
```

Le gestionnaire reçoit le contenu brut dont l’indentation initiale a été
réduite du plus petit préfixe d’indentation commun, ce qui correspond aux
attentes habituelles de mise en forme.

### Littéraux étiquetés standard fournis avec le compilateur {#standard-tagged-literals-shipped-with-the-compiler}

| Étiquette | Analysé en                        | Source du gestionnaire |
|-----------|-----------------------------------|------------------------|
| `sql#`    | `SqlQuery<Params>`                | `core.tagged.sql`      |
| `rx#`     | `CompiledRegex`                   | `core.tagged.regex`    |
| `json#`   | `JsonValue` (validé)              | `core.tagged.json`     |
| `uri#`    | `Uri` (validé selon RFC 3986)     | `core.tagged.uri`      |
| `time#`   | `Instant` / `Duration` (RFC 3339) | `core.tagged.time`     |
| `html#`   | `HtmlFragment`                    | `core.tagged.html`     |
| `css#`    | `CssRule`                         | `core.tagged.css`      |
| `shell#`  | `ShellCommand` (avec échappement) | `core.tagged.shell`    |
| `path#`   | `Path` (validé, sans `..`)        | `core.tagged.path`     |
| `email#`  | `EmailAddress` (RFC 5322-lite)    | `core.tagged.email`    |
| `uuid#`   | `Uuid`                            | `core.tagged.uuid`     |
| `ipv4#`   | `Ipv4Addr`                        | `core.tagged.net`      |
| `ipv6#`   | `Ipv6Addr`                        | `core.tagged.net`      |
| `cidr#`   | `CidrBlock`                       | `core.tagged.net`      |
| `hex#`    | `Bytes` (décodé depuis hex)       | `core.tagged.bytes`    |
| `base64#` | `Bytes` (décodé depuis base64)    | `core.tagged.bytes`    |

La source complète de chaque gestionnaire est fournie dans
`core.tagged.*`. Un projet peut remplacer un gestionnaire étiqueté en
définissant un gestionnaire portant la même étiquette dans une portée de
priorité supérieure ; voir **Résolution par priorité** ci-dessous.

### Exigences de contexte {#context-requirements}

Les gestionnaires étiquetés peuvent nécessiter des contextes
supplémentaires :

- La validation purement textuelle (`rx#`, `email#`, `uuid#`) ne nécessite
  que `AstAccess` + `CompileDiag`.
- Les gestionnaires tenant compte d’un schéma (`sql#` par rapport à un
  schéma typé, `json#` par rapport à un schéma JSON) nécessitent
  `Schema`.
- Les gestionnaires qui lisent des ressources externes (par exemple un
  gestionnaire `import#"..."` qui charge un schéma depuis le disque)
  nécessitent `BuildAssets`.

La clause `using [...]` du gestionnaire les déclare de la même manière
que toute autre méta-fonction.

## Littéraux suffixés {#suffixed-literals}

Forme : `value_suffix` — un littéral numérique immédiatement suivi d’un
tiret bas et d’un identifiant. Le suffixe désigne un gestionnaire
enregistré.

### Enregistrer un gestionnaire {#registering-a-handler-1}

```verum
@suffixed_literal("px")
pub meta fn pixels(value: Literal, span: Span) -> TokenStream
    using [CompileDiag]
{
    match value {
        Literal.Int(n, _) => quote { Pixels(${lift(n)}) },
        Literal.Float(n, _) => {
            CompileDiag.emit_error(
                "pixels must be integral — use `.round() as Int` if necessary",
                span
            );
            TokenStream.empty()
        }
        _ => {
            CompileDiag.emit_error("px suffix requires a numeric literal", span);
            TokenStream.empty()
        }
    }
}
```

### Utilisation {#usage-1}

```verum
let width: Pixels = 120_px;       // → Pixels(120)
let height: Pixels = 1080_px;     // → Pixels(1080)
let scale: Pixels = 1.5_px;       // erreur de compilation — non entier
```

### Littéraux suffixés standard {#standard-suffixed-literals}

Les littéraux d’unités sont fournis dans `core.units` :

| Famille de suffixes   | Exemples                                            | Type                       |
|-----------------------|-----------------------------------------------------|----------------------------|
| Longueur              | `120_px`, `2_cm`, `100_mm`, `10_m`, `2.4_km`        | `Length<UnitKind>`         |
| Durée                 | `500_ms`, `30_s`, `5_min`, `2_h`, `7_days`          | `Duration<UnitKind>`       |
| Taille de données     | `1024_B`, `128_KiB`, `2_MiB`, `4_GiB`               | `DataSize<UnitKind>`       |
| Fréquence             | `100_Hz`, `2_kHz`, `5_MHz`, `3_GHz`                 | `Frequency<UnitKind>`      |
| Angle                 | `90_deg`, `3.14_rad`, `100_gon`                     | `Angle<UnitKind>`          |
| Pourcentage / ratio   | `50_pct`, `0.5_ratio`                               | `Percent` / `Ratio`        |
| Devise                | `100_usd`, `99.99_eur`, `150_gbp`                   | `Money<Currency>`          |

L’arithmétique des unités est vérifiée par les types : `2_km + 500_m` est
valide, `2_km + 500_ms` est une erreur de type. Le protocole complet des
unités réside dans la section `core.units` de la bibliothèque standard.

### Gestionnaires de suffixes tenant compte des raffinements {#refinement-aware-suffix-handlers}

Un gestionnaire de suffixe peut émettre un type de raffinement :

```verum
@suffixed_literal("port")
pub meta fn port_literal(v: Literal, span: Span) -> TokenStream
    using [CompileDiag]
{
    match v {
        Literal.Int(n, _) if n >= 1 && n <= 65535 => {
            quote { Port<{1..=65535}>.unchecked(${lift(n)}) }
        }
        Literal.Int(n, _) => {
            CompileDiag.emit_error(
                &f"port number {n} out of range [1, 65535]",
                span
            );
            TokenStream.empty()
        }
        _ => {
            CompileDiag.emit_error("port suffix requires an integer", span);
            TokenStream.empty()
        }
    }
}

// Utilisation :
let p = 8080_port;        // Port { 1 <= self && self <= 65535 }
let bad = 70000_port;     // erreur de compilation : hors limites
```

## Gestionnaires d’interpolation {#interpolation-handlers}

Un littéral de format — écrit avec le préfixe `f"..."` ou un préfixe de
gestionnaire d’interpolation — peut être analysé par un gestionnaire plutôt
que par le formateur par défaut. C’est ainsi que
`log.info(level"message {x}")` ou `assert(invariant"x > 0 && x < n")`
acquièrent une sémantique propre à un domaine.

### Enregistrer un gestionnaire {#registering-a-handler-2}

```verum
@interpolation_handler("sql")
pub meta fn sql_interpolation(parts: List<InterpPart>, span: Span)
    -> TokenStream
    using [AstAccess, CompileDiag]
{
    let mut sql_text = Text.new();
    let mut bind_exprs = List.new();

    for part in parts.iter() {
        match part {
            InterpPart.Literal(s) => sql_text.push_str(&s),
            InterpPart.Interpolated(expr) => {
                sql_text.push_str(&f" ?{bind_exprs.len()+1} ");
                bind_exprs.push(expr.clone());
            }
        }
    }

    let parsed = SqlParser.parse(&sql_text)?;
    quote {
        Database.execute_prepared(
            ${lift(parsed.to_canonical())},
            &[$[for e in bind_exprs { ${e}, }]]
        )
    }
}
```

### Utilisation {#usage-2}

```verum
let id = 42;
let user = sql"SELECT * FROM users WHERE id = {id} AND active = true";
// Compile vers une requête préparée avec id lié comme premier
// paramètre. L’injection SQL est impossible par construction.
```

### `InterpPart` {#interppart}

Le gestionnaire reçoit une liste de parties :

```verum
type InterpPart is
    | Literal(Text)           // une suite de texte brut entre accolades
    | Interpolated(ExprAst);  // le contenu d’un groupe {expr}
```

Le gestionnaire `f"..."` par défaut concatène les parties via le
protocole `Display` ; un gestionnaire personnalisé peut traiter ces
morceaux comme il l’entend.

### Gestionnaires d’interpolation courants {#common-interpolation-handlers}

| Préfixe     | Rôle                                                         | Source du gestionnaire |
|-------------|--------------------------------------------------------------|------------------------|
| `f"..."`    | Formateur par défaut — `Display` par partie                  | `core.fmt`             |
| `sql"..."`  | SQL préparé ; les valeurs interpolées deviennent des paramètres liés | `core.tagged.sql`      |
| `html"..."` | HTML ; valeurs interpolées échappées pour HTML               | `core.tagged.html`     |
| `shell"..."`| Commande shell ; valeurs interpolées échappées pour le shell | `core.tagged.shell`    |
| `log"..."`  | Enregistrement de journal structuré avec champs extraits     | `core.tagged.log`      |
| `path"..."` | Chemin ; valeurs interpolées échappées pour les chemins      | `core.tagged.path`     |

Les gestionnaires sensibles à la sécurité (`sql`, `html`, `shell`, `path`)
effectuent l’échappement automatiquement à la compilation. Ils constituent
la raison principale d’exister des gestionnaires d’interpolation — ils
éliminent par construction toute une classe de vulnérabilités par injection.

## Littéraux adaptatifs au contexte {#context-adaptive-literals}

La composition de littéraux étiquetés et interpolés avec une prise en
compte du schéma ou du contexte. Exemple : `color#"red"` se résout
différemment dans un contexte `@ColorTheme(Dark)` et dans un contexte
`@ColorTheme(Light)`, en choisissant la nuance adaptée au thème.

```verum
@context_adaptive_literal("color")
pub meta fn color(content: Text, span: Span)
    -> TokenStream
    using [ProjectInfo, AstAccess, CompileDiag]
{
    // Les fonctionnalités sont BOOLÉENNES dans ProjectInfo — `is_feature_enabled`,
    // `enabled_features`, `default_features`. Il n’y a pas de recherche clé-valeur,
    // donc un thème est un drapeau, et son absence correspond au défaut
    // plutôt qu’à une erreur à signaler.
    let dark = ProjectInfo.is_feature_enabled("dark_theme");
    let table = if dark { dark_palette() } else { light_palette() };

    match table.get(&content) {
        Maybe.Some(rgb) => quote { Color.new(${lift(rgb)}) },
        Maybe.None => {
            CompileDiag.emit_error(&f"no colour named `{content}` in theme", span);
            TokenStream.empty()
        }
    }
}
```

## Résolution par priorité {#priority-resolution}

Plusieurs cogs d’un graphe de dépendances peuvent définir des
gestionnaires pour la même étiquette ou le même suffixe. Le compilateur
résout l’ambiguïté selon une priorité déterministe :

1. **Les gestionnaires du cog courant** priment sur les gestionnaires
   importés.
2. Parmi les imports, **les imports explicites** (`mount core.tagged.sql;`)
   priment sur les réexportations transitives.
3. Les égalités sont départagées par ordre alphabétique du nom du cog, et
   le conflit est consigné comme un avertissement de l’analyseur
   statique citant les deux candidats.

Un projet peut faire d’un gestionnaire la valeur par défaut à l’échelle
du cog en le réexportant sous `core.tagged.*` ou en l’inscrivant dans
`[meta.tagged_literals]` dans `verum.toml`.

## Attributs de sûreté {#safety-attributes}

Les gestionnaires d’interpolation qui acceptent des entrées contrôlées
par l’utilisateur doivent documenter leur classe de sûreté. Les attributs
conventionnels sont :

| Attribut  | Signification                                                       |
|-----------|---------------------------------------------------------------------|
| `@safe`   | Par défaut. Le gestionnaire échappe ou rejette les entrées non sûres. |
| `@unsafe` | Le gestionnaire peut émettre l’entrée mot pour mot. Avertissement à l’utilisation. |

Un gestionnaire sans attribut de sûreté est conventionnellement traité
comme `@safe` lorsqu’il ne réalise qu’un échappement purement textuel et
comme `@unsafe` lorsqu’il émet une valeur interpolée mot pour mot. Les
projets sensibles à la sécurité peuvent transformer l’avertissement
d’absence de sûreté en erreur dans `verum.toml` sous `[lint]`.

## Débogage des littéraux {#debugging-literals}

:::note{title="Non implémenté"}

`--show-expansions` n’est pas un drapeau accepté aujourd’hui par
`verum build` ou `verum check` — tous deux répondent
`error: unexpected argument '--show-expansions' found`. La section
ci-dessous décrit l’outil prévu.

:::

Passer `--show-expansions` à `verum build` (ou `verum check`) émet la
forme après expansion de chaque littéral étiqueté et interpolé de la
compilation, afin que vous puissiez lire exactement ce que le gestionnaire
a produit.

## Voir aussi {#see-also}

- **[Littéraux étiquetés (page du langage)](/fr/docs/language/tagged-literals)**
  — la documentation destinée aux utilisateurs pour l’ensemble standard.
- **[Types de macros](./macro-kinds)** — comment les gestionnaires de
  littéraux s’inscrivent parmi les quatre formes de macros.
- **[API de flux de tokens](./token-api)** — `InterpPart`, `Literal`,
  `Span`.
- **[Modèle de compilation](./compilation-model)** — à quel moment
  l’expansion des littéraux s’exécute.
- **[Diagnostics](./error-codes)** — comment sont structurés les
  diagnostics des gestionnaires de littéraux.
