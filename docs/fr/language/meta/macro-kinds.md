---
sidebar_position: 3
title: Les quatre sortes de macros
description: "Macros derive, d’attribut, de type fonction et déclaratives en Verum — syntaxe, entrées, fragments grammaticaux et prise en charge par le compilateur."
locale: "fr"
canonicalId: "language/meta/macro-kinds"
canonicalSha256: "483e5c295592302f"
slug: "/fr/docs/language/meta/macro-kinds"
---

# Les quatre sortes de macros {#the-four-macro-kinds}

Verum utilise une surface unifiée à préfixe `@` pour quatre formes de macros à la
compilation. Il n’y a aucun suffixe `!` de macro où que ce soit dans le
langage ; chaque gestionnaire à la compilation est déclaré avec `meta`.

| Sorte | Syntaxe | Enregistrement / déclaration | Sortie typique |
|-------|---------|------------------------------|----------------|
| **Derive** | `@derive(Protocol)` sur un type | Intégrée ou `@derive_macro("Name")` sur `meta fn` | Un ou plusieurs blocs `implement` |
| **Attribut** | `@name(args)` sur un élément | Attribut de déclaration ou gestionnaire `meta fn` | Élément(s) annoté(s) / transformé(s) |
| **De type fonction** | `@name(...)`, `@name[...]`, `@name{...}` | Méta-fonction du compilateur ou `meta fn` | Une expression, instruction ou élément |
| **Déclarative** | `@name(...)` | `meta name(params) { pattern => expr }` | Expression réécrite par motifs |

## Démarrage rapide {#quick-start}

Combinez une macro d’attribut déclarative `@derive(...)` avec une méta-fonction
d’expression intégrée (`@file()`) dans un module exécutable :

```verum
@derive(Clone, PartialEq, Eq)
type BuildTag is {
    major: Int,
    minor: Int,
};

fn main() {
    let tag = BuildTag { major: 1, minor: 4 };
    let copy = tag.clone();
    assert(tag == copy);
    assert(@file().len() > 0);
    print(f"meta-macros ok: v{copy.major}.{copy.minor}");
}
```

## Prise en charge de bout en bout vs diagnostic actuel {#macro-support-matrix}

| Forme | État actuel du compilateur | Remarques |
|---|---|---|
| `@derive(Clone, PartialEq, Eq, Hash, TypedRow, MysqlTypedRow)` intégrés | De bout en bout en compilation source ordinaire et de projet | `Ord` et `Default` se déploient en plus dans les compilations de projet |
| `@derive_macro("Name")` personnalisé invoqué via `@derive(...)` | Enregistré dans `MetaRegistryPhase` ; le chemin source ordinaire émet `W0507` | Utilisez des blocs `implement` explicites lorsqu’une compilation source portable est requise |
| Attributs de déclaration intégrés (`@verify`, `@repr`, `@cfg`, `@inline`, `@extern`, `@arch_module`) | De bout en bout à travers l’analyseur syntaxique, la validation, la vérification de types et la génération de code | Vérifiés par rapport au registre d’attributs du compilateur |
| Méta-fonctions d’expression intégrées (`@cfg(...)`, `@file()`, `@line()`, …) | De bout en bout pour les entrées implémentées du répertoire | Les entrées non implémentées du registre de méta-fonctions sont proprement refusées au site d’appel |
| Macros `meta` personnalisées d’attribut / de type fonction / déclaratives | Analysées et étagées dans l’évaluateur méta | Consultez la [Vue d’ensemble de la métaprogrammation](./overview) pour la matrice actuelle des contextes à la compilation |

## Macros derive {#derive-macros}

Les derives intégrés inspectent une déclaration de type et émettent des blocs
`implement` ordinaires et vérifiés par le système de types :

- **Chemin source ordinaire :** `Clone` (y compris `@clone(copy)` sur les champs
  `Copy`), `PartialEq`, `Eq`, `Hash`, `TypedRow` et `MysqlTypedRow`.
- **Compilations de projet :** en plus, `Ord` (avec `PartialOrd` fourni par
  l’implémentation générique de couverture de la bibliothèque standard) et
  `Default` pour les enregistrements non vides.

Voir [Implémentations de protocoles dérivées](./derives) pour les règles complètes.

Lors de la passe 1 (`MetaRegistryPhase`), les gestionnaires derive personnalisés
sont enregistrés avec `@derive_macro("Name")` sur une `meta fn` :

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.{TypeInfo, AstAccess, CompileDiag, Hygiene};

@derive_macro("Summary")
public meta fn derive_summary<T>() -> TokenStream
    using [TypeInfo, AstAccess, CompileDiag, Hygiene]
{
    let name = Token.ident(TypeInfo.name_of<T>());
    let field_count = TypeInfo.fields_of<T>().len();
    quote {
        implement Summary for $name {
            fn field_count(&self) -> Int {
                ${lift(field_count)}
            }
        }
    }
}
```

Sur le chemin ordinaire de compilation de source, demander un derive non pris en
charge ou défini par l’utilisateur dans `@derive(...)` émet
l’avertissement `W0507`.

## Macros d’attribut {#attribute-macros}

Les attributs s’attachent aux déclarations (`type`, `fn`, `implement`, `module`,
`field`, `variant`) et s’empilent de haut en bas. Les attributs intégrés
(`@verify`, `@repr`, `@cfg`, `@inline`, `@extern`, `@extract`, etc.) sont validés
par `attr_validation.rs` et acheminés par les passes du compilateur.

Une `meta fn` opérant sur le flux de jetons d’un élément reçoit les jetons via
`AstAccess` et émet la syntaxe transformée via `quote { ... }` :

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.{AstAccess, Hygiene, CompileDiag};

public meta fn wrap_with_span(fn_name: Text, body: TokenStream) -> TokenStream
    using [AstAccess, Hygiene, CompileDiag]
{
    let guard = Token.ident(Hygiene.gensym("span_guard"));
    let result = Token.ident(Hygiene.gensym("result"));
    quote {
        {
            let $guard = Tracer.start_span(${lift(fn_name)});
            let $result = $body;
            Tracer.end_span($guard);
            $result
        }
    }
}
```

### Empilement et composition {#stacking-and-composition}

Plusieurs attributs de déclaration s’empilent dans l’ordre où ils sont déclarés :

```verum
@cfg(feature = "telemetry")
@verify(formal)
@inline
public fn compute(x: Int) -> Int {
    x * x + 1
}
```

La compatibilité de cible (`W0401`, et erreur bloquante pour `@repr` sur les
fonctions), les paires conflictuelles (`W0402`) et les doublons non répétables
(`W0403`) sont vérifiés sur toute la pile d’attributs.

## Macros de type fonction {#function-like-macros}

Les appels de type fonction utilisent le préfixe `@` avec parenthèses, crochets
ou accolades (`grammar/verum.ebnf` `meta_call`) :

```ebnf
meta_call      = '@' , path , meta_call_args ;
meta_call_args = '(' , [ argument_list ] , ')'
               | '[' , token_tree , ']'
               | '{' , token_tree , '}' ;
```

En position d’expression, le compilateur valide chaque appel `@name(...)` par
rapport à `verum_ast::meta_fn::REGISTRY` :

- Les méta-fonctions intégrées en position d’expression (`@const`, `@cfg`,
  `@stringify`, `@concat`, `@abs`, `@max`, `@intrinsic`, `@vbc`, etc.) sont
  listées dans [Référence → Méta-fonctions](/fr/docs/reference/meta-functions).
- Un `@name(...)` inconnu échoue à la compilation avec **`E0410`** (erreur
  bloquante, jamais typé silencieusement en `Unit`).
- L’appel à une macro `meta` déclarée par l’utilisateur en position d’expression
  échoue avec **`E0441`** (en nommant la macro) ; l’expansion des macros au
  niveau des expressions n’est pas implémentée.

```verum
mount core.meta.token.{TokenStream};
mount core.meta.contexts.{AstAccess, CompileDiag, Hygiene};

public meta fn sql_query(tokens: TokenStream) -> TokenStream
    using [AstAccess, CompileDiag, Hygiene]
{
    let query_text = match text_literal_of(&tokens) {
        Maybe.Some(t) => t,
        Maybe.None => {
            CompileDiag.emit_error(
                "@sql_query expects a text literal argument",
                Hygiene.call_site(),
            );
            return TokenStream.empty();
        }
    };
    quote {
        Database.execute(${lift(query_text)})
    }
}
```

```verum
// Syntaxe d’invocation (toujours préfixe @, jamais !) :
let rows = @sql_query("SELECT id, name FROM users");
```

Note sur les délimiteurs : dans l’analyseur syntaxique, `@name{ ... }`
délimité par des accolades en position d’expression analyse son intérieur comme
des expressions Verum plutôt que comme une syntaxe étrangère arbitraire (à la
différence de `quote { ... }`, qui accepte des arbres de jetons équilibrés). Pour
les langages de domaine embarqués tels que SQL, JSON ou les commandes shell,
privilégiez les [littéraux étiquetés](./literal-handlers) (`sql#"..."`,
`json#"..."`, `sh#"..."`).

## Macros déclaratives (règles `meta`) {#declarative-macros-meta-rules}

La forme de macro déclarative de Verum utilise le mot-clé `meta` (il n’existe
pas de mot-clé `macro` distinct). La grammaire de référence
(`grammar/verum.ebnf` `meta_def`, implémentée dans
`crates/verum_fast_parser/src/decl.rs::parse_meta`) est :

```ebnf
meta_def         = visibility , 'meta' , identifier , meta_args
                 , '{' , meta_rules , '}' ;
meta_args        = '(' , [ meta_params_meta ] , ')' ;
meta_params_meta = meta_param_def , { ',' , meta_param_def } ;
meta_param_def   = identifier , [ ':' , meta_fragment ] ;
meta_fragment    = 'expr' | 'stmt' | 'type' | 'pattern' | 'ident'
                 | 'path' | 'tt' | 'item' | 'block' ;
meta_rules       = meta_rule , { '|' , meta_rule } ;
meta_rule        = pattern , '=>' , expression ;
```

### Forme et utilisation {#shape-and-usage}

```verum
type Vec3 is { x: Float, y: Float, z: Float };

public meta vec3(x: expr, y: expr, z: expr) {
    (a, b, c) => quote { Vec3 { x: $a, y: $b, z: $c } }
}

// Invoquée avec le préfixe @ :
let origin = @vec3(0.0, 0.0, 0.0);
```

Et une règle de journalisation utilisant la fonction intégrée `print(...)` de
Verum :

```verum
public meta log_value(label: expr, value: expr) {
    (lbl, val) => quote {
        print(f"{$lbl} = {$val}")
    }
}

// Invoquée ainsi :
@log_value("count", count);
```

:::note{title="État de l’expansion pour les règles meta"}

L’analyseur accepte les déclarations `meta name(params) { pattern => expr }` et
supprime les avertissements de nom inconnu (`E0410`) pour les appels
correspondant à une déclaration `meta` dans le même module. Au moment de la
vérification des types, l’appel à une macro `meta` déclarée par l’utilisateur
signale **`E0441`** (l’expansion des macros au niveau des expressions n’est pas
implémentée) ; utilisez une `fn` ordinaire lorsqu’une évaluation est requise.

:::

### Spécificateurs `meta_fragment` pris en charge {#supported-metafragment-specifiers}

`grammar/verum.ebnf` définit neuf spécificateurs de fragment sur les paramètres
`meta` (remarque : `parse_meta_fragment` ne reconnaît actuellement que
`TokenKind::Ident`, si bien que `type` et `pattern` — émis par l’analyseur
lexical comme des jetons de mots-clés — sont rejetés aujourd’hui par
l’analyseur syntaxique tandis que les sept autres s’analysent sans erreur) :

| Spécificateur | Correspond à | État dans l’analyseur |
|---------------|--------------|-----------------------|
| `expr` | Une expression | Accepté |
| `stmt` | Une instruction | Accepté |
| `type` | Une expression de type | Grammaire uniquement (analysé lexicalement comme mot-clé) |
| `pattern` | Un motif de `match` ou de liaison | Grammaire uniquement (analysé lexicalement comme mot-clé) |
| `ident` | Un identifiant | Accepté |
| `path` | Un chemin pointé de module ou de type (p. ex. `core.io.print`) | Accepté |
| `tt` | Tout arbre de jetons équilibré | Accepté |
| `item` | Une déclaration d’élément de haut niveau | Accepté |
| `block` | Un bloc `{ ... }` | Accepté |

Les noms de fragments Rust (`ty`, `pat`, `literal`, `meta`) ne sont **pas** des
spécificateurs de fragment Verum valides.

## Choisir la bonne forme {#choosing-the-right-form}

Choisissez le mécanisme le plus restreint qui convienne :

1. **Une `fn` ordinaire ou fonction générique** — chaque fois qu’une abstraction
   à l’exécution ou l’inlining suffit (zéro complexité à la compilation).
2. **`@derive(...)`** — chaque fois qu’une implémentation de protocole découle
   mécaniquement des champs d’un type (`Clone`, `PartialEq`, `Eq`, `Hash`,
   `Ord`, `Default`).
3. **Littéral étiqueté (`sql#"..."`, `rx#"..."`, `json#"..."`, `sh#"..."`)** —
   chaque fois que vous avez besoin d’une validation à la compilation d’une
   syntaxe de domaine embarquée.
4. **Règle `meta` déclarative** — réécriture purement syntaxique sur les neuf
   catégories `meta_fragment`.
5. **`meta fn` avec `quote { ... }`** — génération de code générale à la
   compilation combinant réflexion (`TypeInfo`), diagnostics (`CompileDiag`) et
   ressources de projet (`BuildAssets`).

## Gestion des erreurs dans les fonctions meta {#error-handling-inside-meta-functions}

Émettez les diagnostics via `CompileDiag` à l’aide d’empans `MetaSpan` (issus de
`Hygiene.call_site()`, `Hygiene.def_site()` ou `MetaSpan.call_site()`) :

```verum
CompileDiag.emit_error("can only derive for record types", Hygiene.call_site());
CompileDiag.emit_warning("deprecated macro form", Hygiene.call_site());
CompileDiag.emit_note("consider using an explicit implement block", Hygiene.call_site());
return TokenStream.empty();
```

`CompileDiag` ne dispose pas de `abort` : émettez l’erreur et retournez
`TokenStream.empty()` afin que le compilateur puisse signaler plusieurs
diagnostics en une seule compilation.

## Intégration avec le système de contextes meta {#integration-with-the-meta-context-system}

Chaque `meta fn` déclare les capacités à la compilation dont elle a besoin avec
`using [...]` parmi les quatorze contextes de `core.meta.contexts` :

| Tâche | Contextes recommandés |
|-------|-----------------------|
| Derive simple | `[TypeInfo, AstAccess]` ou `MetaCore` |
| Derive avec diagnostics et noms frais | `[TypeInfo, AstAccess, CompileDiag, Hygiene]` (`MetaCore`) |
| Génération consciente du projet | `[AstAccess, ProjectInfo, CompileDiag]` |
| Gestionnaire de littéral | `[AstAccess, CompileDiag]` |
| Génération de code guidée par schéma | `[BuildAssets, TypeInfo, Schema, CompileDiag]` |
| Générateur multi-niveaux | `[StageInfo, TypeInfo, AstAccess, CompileDiag, Hygiene]` (`MetaStaged`) |

Utiliser une primitive meta intégrée sans déclarer son contexte requis lève
**`M201`** (`MissingContext`). Voir **[stdlib → meta](/fr/docs/stdlib/meta)**
pour les API complètes des contextes.

## Voir aussi {#see-also}

- **[Modèle de compilation](./compilation-model)** — enregistrement multi-passes
  et règles du bac à sable.
- **[Quote et hygiène](./quote-and-hygiene)** — `quote { ... }`, `QuoteBuilder`
  et hygiène.
- **[API de flux de jetons](./token-api)** — `TokenStream`, `Token`, `MetaSpan`
  et `core.meta.reflection`.
- **[Derives](./derives)** — catalogue des derives fournis.
- **[Diagnostics](./error-codes)** — `M0xx`–`M6xx` et `E0410`/`E0441`–`E0446`.
