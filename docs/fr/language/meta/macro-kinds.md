---
sidebar_position: 3
title: "Les quatre types de macros"
description: "Macros derive, attributs, de type fonction et déclaratives — quand utiliser chacune, à quoi elles ressemblent et comment le compilateur les traite."
locale: "fr"
canonicalId: "language/meta/macro-kinds"
canonicalSha256: "88e2273036511d43"
slug: "/fr/docs/language/meta/macro-kinds"
---

# Les quatre types de macros {#the-four-macro-kinds}

Verum propose quatre formes de surface pour les macros. Elles diffèrent
par l’endroit où elles apparaissent syntaxiquement, les entrées qu’elles
reçoivent et la forme de sortie qu’elles sont censées produire. Toutes
quatre sont en dernier ressort des `meta fn` — des fonctions pures
exécutées à la compilation qui opèrent sur des arbres de tokens — mais le
compilateur traite chaque forme distinctement afin que la syntaxe de
surface reste claire.

| Type                | Syntaxe                                    | Entrée                     | Sortie typique                    |
|---------------------|--------------------------------------------|----------------------------|-----------------------------------|
| **Derive**          | `@derive(Protocol)` sur un type            | L’AST de la déclaration de type | Un ou plusieurs blocs `implement` |
| **Attribut**        | `@name(args)` sur n’importe quel élément   | AST de l’élément + args    | Élément(s) transformé(s)          |
| **De type fonction**| `@name(…)` en position d’expr/instruction  | Arbre de tokens arbitraire | Une expression ou un bloc         |
| **Déclarative**     | Motifs de style `macro_rules`              | Tokens filtrés par motif   | Tokens substitués par motif       |

La suite de cette page traite chacune d’elles tour à tour.

## Macros derive {#derive-macros}

Un derive intégré lit une déclaration de type et génère des
implémentations de protocoles. `Clone`, `PartialEq`, `Eq` et `Hash`
utilisent les champs stockés des enregistrements et des variantes de types
somme. Le compilateur de projet génère également l’ordre et les valeurs
par défaut pour les enregistrements non vides. Voir [implémentations de
protocoles dérivées](./derives).

Une `meta fn` définit une fonction exécutée à la compilation.
L’enregistrement de derives définis par l’utilisateur n’est pas
disponible. Une demande `@derive` non prise en charge dans les sources du
projet produit `W0507`.

## Macros d’attribut {#attribute-macros}

Une macro d’attribut s’attache à une déclaration et la transforme.
L’entrée est l’AST de l’élément annoté ; la sortie remplace l’élément.
C’est la forme la plus souple et celle qui présente le plus grand risque
d’abus — utilisez des macros d’attribut lorsque les macros derive sont
trop restrictives mais que les macros de type fonction masqueraient trop
la structure de l’élément.

### Forme {#shape}

```verum
@proc_macro_attribute(traced)
pub meta fn traced_fn(f: FnAst) -> TokenStream
    using [AstAccess, Hygiene, CompileDiag]
{
    // f.name est un Ident, f.params est List<Param>, f.body est BlockAst, etc.
    let span_var = Hygiene.gensym("_tracer_span");
    quote {
        fn ${f.name}(${f.params}) -> ${f.return_type} using ${f.contexts} {
            let ${span_var} = Tracer.start_span(${lift(f.name.to_text())});
            let _result = ${f.body};
            Tracer.end_span(${span_var});
            _result
        }
    }
}
```

### Utilisation {#usage}

```verum
@traced
fn compute(x: Int) -> Int using [Tracer] {
    x * x + 1
}
```

### Composition {#composition}

Les attributs se composent de haut en bas. Si vous écrivez

```verum
@traced
@verify(formal)
@traced
pure fn add(x: Int, y: Int) -> Int { x + y }
```

l’expanseur exécute `@derive`, puis `@verify(formal)`, puis `@traced`.
L’auteur de la macro peut demander l’ordre d’invocation courant via
`AstAccess.attribute_chain()` et décider d’effectuer un prétraitement ou
un post-traitement.

### Mutation vs enveloppement {#mutating-vs-wrapping}

Les macros d’attribut se présentent sous deux formes conventionnelles :

- **Enveloppement** (`@traced` ci-dessus) : prendre la fonction
  d’origine, émettre une nouvelle fonction qui l’appelle.
- **Mutation** (à la manière de `@derive`) : examiner la structure,
  synthétiser des éléments supplémentaires, laisser l’original en place.

Les deux sont exprimables. La convention consiste à préférer
l’enveloppement lorsque l’attribut ajoute du comportement et la mutation
lorsqu’il ajoute des implémentations de protocoles.

## Macros de type fonction {#function-like-macros}

Les macros de type fonction apparaissent en position d’expression ou
d’instruction et consomment des arbres de tokens arbitraires. C’est
l’outil à choisir lorsque vous voulez un DSL, un générateur de code en
ligne ou une syntaxe concise pour un motif que le compilateur n’intègre
pas nativement.

### Forme {#shape-1}

```verum
@proc_macro(sql_query)
pub meta fn sql_query(tokens: TokenStream) -> TokenStream
    using [AstAccess, CompileDiag]
{
    // `TokenStream` n’a pas `as_text_literal` : ses membres sont des
    // `TokenTree`s, et on atteint un littéral de chaîne en en parcourant un —
    // `first()` -> `as_token()` -> `Literal.String`. Voir
    // [token-api](/docs/language/meta/token-api) pour le parcours détaillé.
    let query_text = text_literal_of(&tokens)?;
    let parsed = match sql.parse(&query_text) {
        Result.Ok(p) => p,
        Result.Err(e) => {
            CompileDiag.emit_error(&f"sql: {e.message}", e.span);
            return TokenStream.empty();
        }
    };
    quote {
        Database.execute(${lift(query_text)}, ${lift(parsed.param_names())})
    }
}
```

### Utilisation {#usage-1}

```verum
let rows = @sql_query("SELECT * FROM users WHERE id = :id");
```

Les formes entre délimiteurs `@name[…]` et `@name{…}` existent pour les
DSL qui préfèrent les crochets (de type tableau) ou les accolades (de
type bloc) :

```verum
let m = @matrix[
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1]
];

```

`@matrix` représente ici n’importe quel DSL de ce type plutôt qu’une
macro fournie : aucun nom de cette forme n’est enregistré, donc l’écrire
provoque `warning<E0410>: unknown meta-function` et l’expression prend le
type `Unit`. Ce sont les crochets qui illustrent le bloc.

Une invocation délimitée par des accolades est analysée comme une
EXPRESSION, et non comme un arbre de tokens brut ; un DSL dont le
contenu n’est pas du Verum — du HTML, par exemple — ne passe donc pas
aujourd’hui. `quote { <div> }` passe, car `quote` accepte un arbre de
tokens ; `@html_block{ <div> }` produit « standalone comparison operator
is not a valid expression ». La forme qu’une macro DSL est censée
prendre :

```text
let dsl = @html_block{
    <div class="card">
      <h2>{title}</h2>
    </div>
};
```

Les trois formes ont une sémantique identique ; elles ne diffèrent que
par le délimiteur fermant attendu par l’analyseur syntaxique.

### Position d’expression vs position d’élément {#expression-vs-item-position}

Une macro de type fonction peut apparaître :

- En position d’**expression** : la sortie doit s’analyser comme une
  expression.
- En position d’**instruction** : la sortie peut s’analyser comme une
  instruction ou un bloc.
- En position d’**élément** : la sortie peut contenir une ou plusieurs
  déclarations.

Le compilateur déduit la forme attendue du contexte syntaxique et émet un
diagnostic si l’expansion ne correspond pas.

## Macros déclaratives (par motifs) {#declarative-macros-pattern-based}

Une macro déclarative est une réécriture purement dirigée par la syntaxe,
sans corps de méta-fonction requis. C’est l’équivalent Verum de
`macro_rules!` en Rust ou de `syntax-rules` en Scheme.

### Forme {#shape-2}

```text
@declarative
pub macro vec3 {
    ( $x:expr , $y:expr , $z:expr ) => quote {
        Vec3 { x: $x, y: $y, z: $z }
    };

    ( $v:expr ; $n:expr ) => quote {
        {
            let value = $v;
            Vec3 { x: value, y: value, z: value }
        }
    };
}
```

### Utilisation {#usage-2}

```verum
let a = @vec3!(1.0, 2.0, 3.0);   // correspond à la première règle
let b = @vec3!(0.0; 3);          // correspond à la seconde règle
```

### Fragments d’arbre de tokens {#token-tree-fragments}

Dans un motif, `$name:kind` capture un arbre de tokens d’un type donné.
Types pris en charge :

| Type      | Correspond à                                             |
|-----------|----------------------------------------------------------|
| `expr`    | Une expression complète                                  |
| `stmt`    | Une instruction                                          |
| `ty`      | Une expression de type                                   |
| `pat`     | Un motif                                                 |
| `ident`   | Un identifiant                                           |
| `literal` | Un token littéral                                        |
| `path`    | Un chemin séparé par des points ou par `::`              |
| `block`   | Un bloc `{ ... }`                                        |
| `meta`    | Un méta-token (utilisé dans la composition d’attributs)  |
| `tt`      | Un seul arbre de tokens (toute forme)                    |

### Répétition {#repetition}

Les fragments peuvent être répétés avec `$( … )sep` où `sep` est un token
séparateur optionnel :

```text
@declarative
pub macro println {
    ( $fmt:literal $( , $arg:expr )* ) => quote {
        IO.println(&f"${fmt}"$(, ${arg})*)
    };
}

@println("x = {}, y = {}", x, y);
```

### Quand choisir chaque forme {#when-to-reach-for-each-form}

Choisissez la puissance minimale :

1. Si vous dérivez un protocole à partir de la forme d’un type → **macro
   derive**.
2. Si vous transformez un seul élément (fonction, type, impl) → **macro
   d’attribut**.
3. Si votre entrée relève du filtrage par motif purement syntaxique sans
   analyse sémantique → **macro déclarative**.
4. Si vous avez besoin d’un calcul arbitraire sur des arbres de tokens,
   entrelacé avec de la réflexion sur les types ou un accès aux
   ressources de compilation → **macro de type fonction**.

Utiliser une forme plus puissante que nécessaire rend les macros plus
difficiles à lire, plus difficiles à maintenir et plus lentes à compiler.
La forme déclarative est strictement plus rapide à expanser que la forme
de type fonction car elle n’a pas besoin d’invoquer le méta-interprète.

## Gestion des erreurs dans les macros {#error-handling-inside-macros}

Chaque forme peut émettre des erreurs de compilation via `CompileDiag` :

```verum
CompileDiag.emit_error("can only derive for records", span);
CompileDiag.emit_warning("this macro is deprecated — prefer @NewApi",
                         Span.call_site());
CompileDiag.emit_note("see docs at /docs/language/meta/...",
                      Span.call_site());
return TokenStream.empty();   // rien à épisser ; l’erreur est déjà émise
```

Les diagnostics émis participent au pipeline d’erreurs normal de Verum :
ils apparaissent dans la sortie de `verum build`, le LSP les affiche en
ligne, et ils sont entièrement structurés (sévérité, classe, portées
principale et secondaires, notes, aide) afin que les suites de tests
puissent les vérifier programmatiquement. Voir [Diagnostics](./error-codes).

## Intégration avec le système de contextes {#integration-with-the-context-system}

Chaque macro déclare ses capacités avec `using [...]`. L’ensemble des
contextes que la macro *peut* demander correspond aux 14 méta-contextes
de compilation documentés dans [stdlib → meta](/fr/docs/stdlib/meta). Les
combinaisons les plus courantes :

| Pour …                                             | Utiliser                                          |
|----------------------------------------------------|---------------------------------------------------|
| un derive simple                                   | `[TypeInfo, AstAccess]`                           |
| un derive qui émet des diagnostics                 | `[TypeInfo, AstAccess, CompileDiag]`              |
| un derive qui a besoin d’identifiants frais        | `[TypeInfo, AstAccess, Hygiene]`                  |
| un attribut qui lit l’état du projet               | `[AstAccess, ProjectInfo, CompileDiag]`           |
| un gestionnaire de littéraux                       | `[AstAccess, CompileDiag]`                        |
| un générateur de code guidé par un schéma          | `[BuildAssets, TypeInfo, Schema, CompileDiag]`    |
| un drapeau de fonctionnalité à la compilation      | `[ProjectInfo, CompileDiag]`                      |

Une macro qui demande un contexte qu’elle n’utilise jamais émet un
avertissement de l’analyseur statique. Une macro qui utilise un contexte
qu’elle n’a pas déclaré provoque une `MacroError` — le compilateur
refuse de l’expanser.

## Voir aussi {#see-also}

- **[Modèle de compilation](./compilation-model)** — comment les macros
  sont planifiées dans le pipeline multi-passes.
- **[Quote et hygiène](./quote-and-hygiene)** — le langage de gabarits
  `quote { ... }`.
- **[API de flux de tokens](./token-api)** — `TokenStream`, `FnAst` et
  les types associés manipulés par les corps de macros.
- **[Dérivations](./derives)** — le catalogue des derives fournis avec la
  sémantique exacte du code généré.
- **[Diagnostics](./error-codes)** — catégories et structure des
  diagnostics.
