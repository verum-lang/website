---
sidebar_position: 9
title: Méta-fonctions
description: Registre complet des fonctions de compilation préfixées par @ et des primitives du compilateur en position d’expression.
locale: "fr"
canonicalId: "reference/meta-functions"
canonicalSha256: "406e611dce96666a"
slug: "/fr/docs/reference/meta-functions"
---

# Méta-fonctions {#meta-functions}

Verum utilise systématiquement le préfixe `@` pour les constructions évaluées à
la compilation et les intrinsèques du compilateur : attributs de déclaration
(`@derive(Clone)`), macros définies par l’utilisateur (`@sql_query("...")`) et
les **méta-fonctions** en position d’expression documentées ici. Aucun suffixe
`!` à la Rust n’existe nulle part dans le langage.

Le compilateur valide chaque appel `@name(...)` en position d’expression par
rapport à un registre unique faisant autorité
(`crates/verum_ast/src/meta_fn.rs::REGISTRY`), partagé par l’analyseur
syntaxique (`verum_fast_parser`), le vérificateur de types (`verum_types`) et
le générateur de bytecode VBC (`verum_vbc`).

## Modèle mental et grammaire {#mental-model-and-grammar}

La grammaire énumère vingt et un noms de méta-fonctions fondamentales
directement sous `meta_function_name` ; les autres formes enregistrées en
position d’expression atteignent cette position via `meta_call` :

```ebnf
meta_function      = '@' , meta_function_name , [ '(' , [ argument_list ] , ')' ] ;
meta_function_name = 'const' | 'error' | 'warning' | 'stringify' | 'concat' | 'cfg'
                   | 'file' | 'line' | 'column' | 'module' | 'function'
                   | 'type_name' | 'type_fields' | 'field_access'
                   | 'type_of' | 'fields_of' | 'variants_of'
                   | 'is_struct' | 'is_enum' | 'is_tuple' | 'implements' ;
```

Un exemple minimal combinant configuration à la compilation, mise en chaîne de
jetons et opérations numériques polymorphes :

```verum
fn main() {
    let label = @stringify(x + 2 * y);          // "x + 2 * y"
    let greeting = @concat("Hello, ", "Verum"); // "Hello, Verum"
    let best = @max(12, 42);                    // 42 (Int)
    let is_64 = @cfg(target_pointer_width = "64");

    print(f"{greeting} ({label}, max={best}, 64-bit={is_64})");
}
```

### Application du registre et diagnostics {#registry-enforcement-and-diagnostics}

Chaque `@name(...)` en position d’expression est vérifié par rapport à
`verum_ast::meta_fn::REGISTRY` (ainsi que l’espace de noms ouvert
`@builtin_*`) avant que l’inférence de types n’attribue un type résultat. Rien
ne retombe silencieusement vers `Unit` ou `nil`.

| Code | Condition | Exemple |
|------|-----------|---------|
| `E0410` | Méta-fonction inconnue (erreur de compilation bloquante) : `@name` n’est ni dans `verum_ast::meta_fn::REGISTRY`, ni dans `@builtin_*`, ni une déclaration `meta` dans la portée. Inclut une suggestion « did you mean » dans une distance d’édition de 3. | `@zzznotathing(1)` |
| `E0441` | `@name` correspond à une macro `meta` déclarée dans le module, mais l’expansion de macro au niveau des expressions n’est pas encore abaissée. | `@my_macro(1)` |
| `E0442` | `@name` est enregistrée avec `Status::Unimplemented` (réservée par le langage, aucun abaissement n’existe). Refusée nommément plutôt que de renvoyer `nil`. | `@type_name(Int)` |
| `E0443` | Le nombre d’arguments enfreint le contrat `Arity` enregistré (`Exact`, `Range` ou `AtLeast`). | `@abs(1, 2, 3)` ou `@abs()` |
| `E0444` | Le genre d’argument enfreint le contrat `ArgKind` enregistré (`TextLiteral`, `Ident`, `Numeric`, `Float`, `Interval`), ou un marqueur de type cubique est utilisé en position de valeur. | `@sqrt("text")` ou `@intrinsic(foo)` |
| `E0445` | Diagnostic de compilation émis par le propre appel `@error("...")` du programme. | `@error("unsupported target")` |
| `E0446` | Méta-fonction d’arité non nulle nommée nue sans parenthèses (ne peut pas être passée comme valeur de première classe ; enveloppez-la dans une lambda). | `integrate(@sin, 0.0, 3.14, 1000)` |

:::info{title="Forme nue @name vs @name()"}

Les méta-fonctions d’arité nulle (`@file`, `@line`, `@column`, `@module`,
`@function`, `@builtin_i0`, `@builtin_i1`) peuvent s’écrire avec ou sans
parenthèses : `@file` et `@file()` sont identiques.

Les méta-fonctions d’arité exacte non nulle ne peuvent pas être passées nues
comme valeurs de fonction. Enveloppez-les dans une lambda :

```verum
// Refusé avec E0446 :
// integrate(@sin, 0.0, 3.14159265, 100000)

// Valide :
integrate(|x| @sin(x), 0.0, 3.14159265, 100000)
```

:::

## Évaluation à la compilation et intervalles cubiques {#compile-time-evaluation-and-cubical-intervals}

### `@const(expr, ...)` {#const-expr}

- **Arité :** `AtLeast(1)` (`[Any]`) · **Liste grammaticale :** oui · **Statut :** Implémentée

Force l’évaluation à la compilation d’une expression dans les contextes où une
évaluation constante est requise (par exemple les tailles de tableaux ou les
déclarations de constantes). `@const` exige un abaissement vers une valeur de
compilation ; toute expression qui ne peut pas être matérialisée avant la
génération de code VBC (Verum Bytecode) est rejetée.

```verum
const MAX_WINDOW: Int = @const(128 * 16);
type Buffer is [Byte; @const(64 * 4)];
```

### Primitives d’intervalles cubiques {#cubical-interval-primitives}

Six opérations d’intervalle enregistrées s’exécutent dans le noyau de types
cubique avec des opérandes `Interval` vérifiés :

| Fonction | Arité | Arguments | Retourne | Statut |
|----------|-------|-----------|----------|--------|
| `@builtin_i0()` | `Exact(0)` | — | `Interval` | Implémentée |
| `@builtin_i1()` | `Exact(0)` | — | `Interval` | Implémentée |
| `@builtin_interval_rev(i)` | `Exact(1)` | `[Interval]` | `Interval` | Implémentée |
| `@builtin_interval_meet(i, j)` | `Exact(2)` | `[Interval, Interval]` | `Interval` | Implémentée |
| `@builtin_interval_join(i, j)` | `Exact(2)` | `[Interval, Interval]` | `Interval` | Implémentée |
| `@builtin_interval_eq(i, j)` | `Exact(2)` | `[Interval, Interval]` | `Bool` | Implémentée |

- `@builtin_i0` et `@builtin_i1` produisent les extrémités d’intervalle `0` et `1`.
- `@builtin_interval_rev(i)` calcule l’inversion d’extrémité (`1 - i`).
- `@builtin_interval_meet(i, j)` et `@builtin_interval_join(i, j)` calculent
  respectivement la borne inférieure (`i ∧ j`) et la borne supérieure (`i ∨ j`)
  du treillis de De Morgan.
- `@builtin_interval_eq(i, j)` compare deux termes d’intervalle pour l’égalité.

### `Glue` sur la face vide {#empty-face-glue}

`@builtin_glue_empty(@builtin_i0, family, evidence, base)` construit une valeur de type `Glue<A>(@builtin_i0, family, evidence)`. Passez directement la primitive `@builtin_i0`. Une variable nommée `i0` ne prouve pas que la face est vide. Le compilateur vérifie `family: pure fn(Interval) -> Type`, `evidence: fn(i: Interval) -> Equiv<family(i), A>` (où `core.math.hott.I` est l’alias de la bibliothèque standard pour `Interval`), et `base: A`. La face vide n’a aucune paroi, donc aucune application de l’équivalence n’est évaluée.

Plusieurs projections peuvent restituer la même valeur de base. C’est pourquoi `@builtin_glue_empty` refuse une base affine ou un emprunt exclusif avec l’erreur `E405`.

`@builtin_unglue(g)` renvoie la valeur de base globale de type `A` contenue dans la valeur vérifiée `g`. Un argument qui n’est pas de type `Glue` déclenche l’erreur `E0444`. Cette règle d’exécution ne permet pas de construire des graphes sur des faces non vides. Le noyau rejette les termes `Glue` non vérifiés.

### L’espace de noms ouvert `@builtin_*` {#the-open-builtin-namespace}

L’espace de noms `@builtin_*` comprend les opérations sur les intervalles et sur `Glue` enregistrées ci-dessus. Pour les noms absents de `REGISTRY`, le compilateur utilise la déclaration de la bibliothèque standard et les règles de typage spécifiques. Les opérations cubiques suivantes ont leurs propres règles.

- `@builtin_hcomp(phi, walls, base)` — composition homogène sur une étendue
  d’intervalle `phi: Interval`, une famille de parois `Interval -> A` et un
  témoin de base `base: A` (3 arguments).
- `@builtin_path_app(p, i)` — applique un chemin cubique `Path` `p` en
  `i: Interval` (2 arguments).
- `@builtin_transport(p, x)` — transporte `x` le long d’un chemin de types `p`
  (2 arguments).

L’utilisation d’un marqueur de **type** cubique (tel qu’une cible d’alias
`@builtin_*` au niveau des types) en position de valeur est rejetée avec
`E0444`.

## Diagnostics à la compilation {#compile-time-diagnostics}

### `@error("msg")` {#error-msg}

- **Arité :** `Exact(1)` (`[TextLiteral]`) · **Liste grammaticale :** oui · **Statut :** Implémentée

Émet une erreur de compilation (`E0445`) portant le message littéral et
interrompt la compilation. L’argument doit être un littéral texte (`E0444` sinon).

```verum
@cfg(target_endian = "big")
@error("this cog requires a little-endian target");
```

### `@warning("msg")` {#warning-msg}

- **Arité :** `Exact(1)` (`[TextLiteral]`) · **Liste grammaticale :** oui · **Statut :** Implémentée

Émet un avertissement de compilation portant le message littéral et poursuit la
compilation, en s’évaluant à `()`. L’argument doit être un littéral texte.

```verum
@warning("deprecated configuration flag enabled");
```

## Manipulation de jetons {#token-manipulation}

### `@stringify(expr)` {#stringify-expr}

- **Arité :** `Exact(1)` (`[Any]`) · **Liste grammaticale :** oui · **Statut :** Implémentée

Renvoie le texte source formaté de `expr` sous forme de constante `Text` à la
compilation sans évaluer `expr`.

```verum
let lhs: Text = @stringify(x + 2 * y);  // "x + 2 * y"
```

### `@concat(a, b, ...)` {#concat-a-b}

- **Arité :** `AtLeast(0)` (`[Any]`) · **Liste grammaticale :** oui · **Statut :** Implémentée

Replie zéro ou plusieurs arguments littéraux en une unique constante `Text` à la
compilation. `@concat()` sans argument est valide et s’évalue à la chaîne vide
`""`. Les arguments non littéraux sont refusés au moment de l’abaissement.

```verum
const EMPTY: Text = @concat();
const GREETING: Text = @concat("Hello, ", "world!");
```

## Configuration de compilation {#build-configuration}

### `@cfg(predicate)` {#cfg-predicate}

- **Arité :** `Exact(1)` (`[CfgPredicate]`) · **Liste grammaticale :** oui · **Statut :** Implémentée

Évalue un prédicat de configuration à la compilation via `CfgEvaluator` et
produit une constante `Bool`. Formes de prédicats prises en charge :

- Indicateur de fonctionnalité : `@cfg(feature = "async")`
- OS / architecture / largeur de pointeur / boutisme cible :
  `@cfg(target_os = "linux")`, `@cfg(target_arch = "aarch64")`,
  `@cfg(target_pointer_width = "64")`
- Famille de plateforme / mode : `@cfg(unix)`, `@cfg(windows)`, `@cfg(debug)`,
  `@cfg(test)`
- Combinateurs : `@cfg(all(unix, feature = "tls"))`, `@cfg(any(debug, test))`,
  `@cfg(not(windows))`

```verum
fn handle(duration: Int) {
    if @cfg(feature = "metrics") {
        record_metric("request", duration);
    }
}

@cfg(target_os = "linux")
type Backend is EpollBackend;
@cfg(target_os = "macos")
type Backend is KqueueBackend;
```

En tant qu’attribut de déclaration ou de bloc, `@cfg` exclut les éléments,
méthodes, cas de variante, champs de charge utile et blocs d’instructions
inactifs avant la vérification de types. Voir
[Attributs](/fr/docs/language/attributes#conditional-compilation-cfg) et
[Registre des attributs](/fr/docs/reference/attribute-registry#conditional-compilation).

## Emplacement dans les sources {#source-location}

Les cinq méta-fonctions d’emplacement dans les sources prennent zéro argument
(`Exact(0)`), figurent dans `meta_function_name` et peuvent s’écrire nues
(`@file`) ou appelées (`@file()`).

:::caution{title="Sortie actuelle de la génération de code pour @file, @line et @column"}

`@module()` et `@function()` produisent le chemin du module englobant et le nom
de la fonction. `@line()` et `@column()` s’évaluent actuellement à `0`, et
`@file()` renvoie le préfixe du module englobant tant que les positions sources
par appel ne sont pas propagées dans la génération de code VBC.

:::

### `@file()` {#file}

Renvoie l’identifiant de fichier de l’emplacement source courant sous forme de
`Text`.

```verum
print(f"logged from {@file()}");
```

### `@line()` {#line}

Renvoie le numéro de ligne source sous forme d’`Int`.

```verum
print(f"at line {@line()}");
```

### `@column()` {#column}

Renvoie le numéro de colonne source (indexé à partir de 1) sous forme d’`Int`.

### `@module()` {#module}

Renvoie le chemin pointé du module courant sous forme de `Text` (par exemple
`"cog.net.server"`).

```verum
let here: Text = @module();  // "cog.net.server"
```

### `@function()` {#function}

Renvoie le nom simple de la fonction englobante sous forme de `Text`.

```verum
fn handle(req: Request) -> Response {
    log(@function(), req);  // "handle"
    process(req)
}
```

## Numérique {#numeric}

Quatorze méta-fonctions numériques s’abaissent directement vers des instructions
VBC uniques. Elles entrent en position d’expression via `meta_call`, et chacune
est implémentée avec une arité fixe et des vérifications d’arguments
numériques.

Cinq sont **polymorphes sur `Numeric`** (`Int` ou `Float`) : si tous les
arguments sont `Int`, le résultat est `Int` ; si un argument est `Float`, le
résultat s’élargit en `Float` :

| Fonction | Arité | Arguments | Retourne | Statut |
|----------|-------|-----------|----------|--------|
| `@abs(x)` | `Exact(1)` | `[Numeric]` | `Int` ou `Float` | Implémentée |
| `@min(a, b)` | `Exact(2)` | `[Numeric, Numeric]` | `Int` ou `Float` | Implémentée |
| `@max(a, b)` | `Exact(2)` | `[Numeric, Numeric]` | `Int` ou `Float` | Implémentée |
| `@clamp(v, lo, hi)` | `Exact(3)` | `[Numeric, Numeric, Numeric]` | `Int` ou `Float` | Implémentée |
| `@pow(base, exp)` | `Exact(2)` | `[Numeric, Numeric]` | `Int` ou `Float` | Implémentée |

Neuf prennent des **flottants en entrée et renvoient `Float`** (les arguments
entiers sont convertis) :

| Fonction | Arité | Arguments | Retourne | Statut |
|----------|-------|-----------|----------|--------|
| `@sqrt(x)` | `Exact(1)` | `[Float]` | `Float` | Implémentée |
| `@sin(x)` | `Exact(1)` | `[Float]` | `Float` | Implémentée |
| `@cos(x)` | `Exact(1)` | `[Float]` | `Float` | Implémentée |
| `@tan(x)` | `Exact(1)` | `[Float]` | `Float` | Implémentée |
| `@log(x)` | `Exact(1)` | `[Float]` | `Float` | Implémentée |
| `@exp(x)` | `Exact(1)` | `[Float]` | `Float` | Implémentée |
| `@floor(x)` | `Exact(1)` | `[Float]` | `Float` | Implémentée |
| `@ceil(x)` | `Exact(1)` | `[Float]` | `Float` | Implémentée |
| `@round(x)` | `Exact(1)` | `[Float]` | `Float` | Implémentée |

```verum
let a = @abs(0 - 5);         // 5 (Int)
let b = @min(3, 7);          // 3 (Int)
let c = @max(3, 7);          // 7 (Int)
let d = @clamp(9, 1, 5);     // 5 (Int)
let e = @pow(2, 3);          // 8 (Int)

let r = @sqrt(4.0);          // 2.0 (Float)
let f = @floor(1.7);         // 1.0 (Float)
let g = @ceil(1.2);          // 2.0 (Float)
let h = @round(1.5);         // 2.0 (Float)

// Récurrence polymorphe sur Int :
dp[i][j] = @max(dp[i - 1][j], dp[i][j - 1]);
```

## Échappatoires vers les backends {#backend-escape-hatches}

Ces formes de bas niveau ciblent directement VBC, l’assembleur en ligne, LLVM ou
MLIR. Le code applicatif doit privilégier les fonctions ordinaires de la
bibliothèque standard ; ces noms existent principalement pour `core/` et le code
système de bas niveau.

| Fonction | Arité | Arguments | Retourne | Statut | Notes |
|----------|-------|-----------|----------|--------|-------|
| `@intrinsic(name, ...)` | `AtLeast(1)` | `[TextLiteral, Any]` | inféré depuis l’intrinsèque | Implémentée | Distribue vers un intrinsèque VBC nommé. Le premier argument doit être un littéral texte (`E0444` sur un identifiant nu). |
| `@vbc(OPCODE, ...)` | `AtLeast(1)` | `[Ident, Any]` | inféré selon le contexte | Implémentée | Émet un intrinsèque VBC par identifiant d’opcode nu (utilisé dans `core/math/`). Le premier argument doit être un identifiant. |
| `@asm(template, ...)` | `AtLeast(1)` | `[TextLiteral, Any]` | `()` | Implémentée | Instruction d’assembleur en ligne / barrière (par ex. `@asm("lfence")`). S’évalue à `()` sans effet dans l’interpréteur séquentiel de Niveau 0 ; l’émission native cible le Niveau 1. |
| `@llvm(ir, ...)` | `AtLeast(1)` | `[TextLiteral, Any]` | inféré selon le contexte / `()` | Implémentée | Échappatoire vers le backend LLVM en position d’expression ; s’évalue à `()` au Niveau 0. |
| `@llvm_only(reason, ...)` | `AtLeast(1)` | `[TextLiteral, Any]` | inféré selon le contexte / `()` | Implémentée | Habituellement écrit comme attribut de déclaration (`@llvm_only(reason = "...")`) ; également accepté en position d’expression avec le même abaissement que `@llvm`. |
| `@vbc_raw(OPCODE, ...)` | `AtLeast(1)` | `[Ident, Any]` | — | **Non implémentée** (`E0442`) | Réservée ; refusée à l’appel. |
| `@mlir(op, ...)` | `AtLeast(1)` | `[TextLiteral, Any]` | — | **Non implémentée** (`E0442`) | Réservée ; refusée à l’appel. |
| `@mlir_typed(op, ...)` | `AtLeast(1)` | `[TextLiteral, Any]` | — | **Non implémentée** (`E0442`) | Réservée ; refusée à l’appel. |
| `@with_params(...)` | `AtLeast(1)` | `[Any]` | — | **Non implémentée** (`E0442`) | Réservée ; refusée à l’appel. |

## Introspection à l’exécution {#runtime-introspection}

| Fonction | Arité | Arguments | Retourne | Statut | Notes |
|----------|-------|-----------|----------|--------|-------|
| `@get_tag(variant)` | `Exact(1)` | `[Any]` | `Int` | Implémentée | Extrait l’indice d’étiquette discriminante d’une valeur de type somme via `GetTag` en VBC. |
| `@has_gpu()` | `Exact(0)` | — | — | **Non implémentée** (`E0442`) | Réservée ; refusée à l’appel. |

## Gestion des erreurs et asynchrone {#error-handling-and-async}

| Fonction | Arité | Arguments | Retourne | Statut | Notes |
|----------|-------|-----------|----------|--------|-------|
| `@catch(expr)` | `Exact(1)` | `[Any]` | `Result<T, E>` | Implémentée | Évalue `expr` (en invoquant une fermeture sans argument le cas échéant) à l’intérieur d’une frontière VBC `TryBegin`/`TryEnd`, en renvoyant `Result.Ok(v)` ou `Result.Err(exc)`. |
| `@catch_cbgr_violation(expr)` | `Exact(1)` | `[Any]` | `Result<T, E>` | Implémentée | Capture les violations de sûreté mémoire CBGR (références générationnelles à capacités) issues de `expr` ou d’une fermeture sans argument sous forme de `Result.Err(...)`. |
| `@block_on(expr)` | `Exact(1)` | `[Any]` | `T` | Implémentée | Exécute une expression asynchrone de manière synchrone au Niveau 0 et produit son résultat. |
| `@timeout(expr [, dur])` | `Range(1, 2)` | `[Any, Any]` | `T` | Implémentée | Accepte 1 ou 2 arguments (utilisée à la fois comme modificateur `nursery` à 1 argument tel que `nursery @timeout(100.ms) { ... }` et sous forme d’appel à 2 arguments) ; produit le premier argument évalué. |

## Mémoire et CBGR {#memory-and-cbgr}

| Fonction | Arité | Arguments | Retourne | Statut | Notes |
|----------|-------|-----------|----------|--------|-------|
| `@forget(val)` | `Exact(1)` | `[Any]` | `()` | Implémentée | Transfère la possession de `val` et supprime l’exécution de son destructeur. |
| `@ref_eq(a, b)` | `Exact(2)` | `[Any, Any]` | `Bool` | Implémentée | Teste l’identité de référence/pointeur (`CmpI::Eq`). |
| `@get_generation(r)` | `Exact(1)` | `[Any]` | `Int` | Implémentée | Lit la génération CBGR portée par une référence. |
| `@get_stored_generation(r)` | `Exact(1)` | `[Any]` | `Int` | Implémentée | Lit la génération CBGR stockée dans l’en-tête d’allocation. |

## Collections et déballage {#collections-and-unwrapping}

| Fonction | Arité | Arguments | Retourne | Statut | Notes |
|----------|-------|-----------|----------|--------|-------|
| `@unwrap(expr)` | `Exact(1)` | `[Any]` | `T` | Implémentée | Extrait le champ de charge utile 0 d’un `Maybe<T>` ou d’une variante porteuse de données ; panique s’il est absent. |
| `@list_with_capacity([n])` | `Range(0, 1)` | `[Numeric]` | `List<T>` | Implémentée | Alloue une `List<T>` vide avec une indication de capacité optionnelle. |
| `@byte_list_with_capacity([n])` | `Range(0, 1)` | `[Numeric]` | `List<Byte>` | Implémentée | Alloue une `List<Byte>` d’octets compactés vide (1 octet par élément ; capacité par défaut de 16 en cas d’omission). |

## Introspection de types {#type-introspection}

:::caution{title="Réservées et refusées (E0442)"}

Les treize méta-fonctions d’introspection de types en position d’expression
ci-dessous sont toutes enregistrées dans `verum_ast::meta_fn::REGISTRY` avec
`Status::Unimplemented`. L’appel de l’une quelconque d’entre elles en position
d’expression est refusé avec `E0442` en nommant la méta-fonction plutôt que de
renvoyer `nil` :

```verum
let name = @type_name(Int);
// error<E0442>: `@type_name` is not implemented: the grammar's
//               `meta_function_name` production lists it, but no lowering
//               exists, so the call has no value to produce
```

Pour la taille, l’alignement, le pas (stride), le nom de type et l’identifiant
de type, utilisez les [Propriétés de type](/fr/docs/language/type-properties)
(`T.size`, `T.alignment`, `T.stride`, `T.name`, `T.id`). À l’intérieur des
déclarations `meta fn`, utilisez le méta-contexte `TypeInfo`
(`core.meta.contexts.TypeInfo`).

:::

Toutes les formes prenant un type passent le type comme **argument
positionnel** entre parenthèses (`@type_name(T)`, `@fields_of(T)`,
`@size_of(T)`), et non comme argument de type générique.

| Fonction | Arité | Arguments | Liste grammaticale | Retour prévu | Statut |
|----------|-------|-----------|--------------------|--------------|--------|
| `@type_name(T)` | `Exact(1)` | `[TypeName]` | oui | `Text` (préférez `T.name`) | **Non implémentée** (`E0442`) |
| `@type_fields(T)` | `Exact(1)` | `[TypeName]` | oui | `List<(Text, Type)>` | **Non implémentée** (`E0442`) |
| `@type_of(expr)` | `Exact(1)` | `[Any]` | oui | `Type` | **Non implémentée** (`E0442`) |
| `@fields_of(T)` | `Exact(1)` | `[TypeName]` | oui | `List<(Text, Type)>` | **Non implémentée** (`E0442`) |
| `@variants_of(T)` | `Exact(1)` | `[TypeName]` | oui | `List<(Text, Type)>` | **Non implémentée** (`E0442`) |
| `@field_access(val, "name")` | `Exact(2)` | `[Any, TextLiteral]` | oui | expression de champ | **Non implémentée** (`E0442`) |
| `@is_struct(T)` | `Exact(1)` | `[TypeName]` | oui | `Bool` | **Non implémentée** (`E0442`) |
| `@is_enum(T)` | `Exact(1)` | `[TypeName]` | oui | `Bool` | **Non implémentée** (`E0442`) |
| `@is_tuple(T)` | `Exact(1)` | `[TypeName]` | oui | `Bool` | **Non implémentée** (`E0442`) |
| `@implements(T, Protocol)` | `Exact(2)` | `[TypeName, TypeName]` | oui | `Bool` | **Non implémentée** (`E0442`) |
| `@size_of(T)` | `Exact(1)` | `[TypeName]` | non | `Int` (utilisez `T.size`) | **Non implémentée** (`E0442`) |
| `@align_of(T)` | `Exact(1)` | `[TypeName]` | non | `Int` (utilisez `T.alignment`) | **Non implémentée** (`E0442`) |
| `@type_id(T)` | `Exact(1)` | `[TypeName]` | non | `Int` (utilisez `T.id`) | **Non implémentée** (`E0442`) |

### Signatures de surface prévues {#intended-surface-signatures}

- **`@type_name(T)`** — nom canonique de `T` sous forme de `Text` (par exemple
  `"cog.models.User"`). Équivalent à `T.name`.
- **`@type_of(expr)`** — valeur de type à la compilation de `expr`.
- **`@type_fields(T)` / `@fields_of(T)`** — descripteurs de champs d’un type
  enregistrement dans l’ordre de déclaration.
- **`@variants_of(T)`** — descripteurs de variantes d’un type somme.
- **`@field_access(instance, "field")`** — accès de champ à la compilation par
  nom de champ littéral.
- **`@is_struct(T)` / `@is_enum(T)` / `@is_tuple(T)`** — prédicats booléens de
  classification (`Bool`).
- **`@implements(T, P)`** — test booléen (`Bool`) de conformité à un protocole.
- **`@size_of(T)` / `@align_of(T)` / `@type_id(T)`** — remplacées par les
  propriétés de type `T.size`, `T.alignment` et `T.id`.

```verum
// Forme de réflexion prévue dans une meta fn (utilisant les méthodes de TypeInfo) :
meta fn describe<T>() using [TypeInfo] {
    for field in TypeInfo.fields_of<T>() {
        print(f"  {field.name}: {field.type_name}");
    }
}
```

## Fonctions méta intégrées d’actifs de compilation et d’informations projet {#build-asset-and-project-info-meta-builtins}

:::caution{title="Absentes du registre d’expressions @ (E0410 si appelées avec @)"}

Les auxiliaires de chargement d’actifs et d’estampillage de version ci-dessous
sont enregistrés comme fonctions intégrées du méta-interpréteur sous
`BuildAssets` et `ProjectInfo`
(`crates/verum_compiler/src/meta/builtins/build_assets.rs` et
`project_info.rs`), **et non** dans `verum_ast::meta_fn::REGISTRY`. Écrire
`@embed(...)`, `@embed_glob(...)`, `@codegen(...)`, `@version_stamp()`,
`@project_git_revision()` ou `@project_build_time_ms()` en position
d’expression ordinaire échoue avec l’erreur de compilation bloquante `E0410`.

À l’intérieur d’une `meta fn`, accédez aux actifs de compilation et aux
métadonnées du projet via les contextes `BuildAssets` et `ProjectInfo`
(`core.meta.contexts`).

:::

### Fonctions intégrées de bac à sable d’actifs de compilation (`BuildAssets`) {#build-asset-sandbox-builtins-buildassets}

Tous les chemins sont résolus relativement à la racine du projet et aux
répertoires d’actifs configurés :

- Les chemins absolus (tels que `/etc/passwd`) sont rejetés avant tout appel au
  système de fichiers.
- La traversée de chemin (`..`) échoue avec une erreur de bac à sable.
- Les liens symboliques sortant de la racine du projet échouent au contrôle de
  résolution de chemin.
- Les chemins sont des chemins littéraux relatifs au projet sans expansion de
  variables d’environnement.

| Fonction intégrée | Signature | Description | Statut en expr. `@` |
|-------------------|-----------|-------------|---------------------|
| `include_bytes(path)` / `embed(path)` | `(Text) -> Bytes` | Charge les octets d’un fichier relativement à la racine du projet | `E0410` comme `@embed` (méta-fonction intégrée uniquement) |
| `embed_glob(pattern)` | `(Text) -> List<(Text, Bytes)>` | Correspondance récursive sur les fichiers du projet dans l’ordre lexicographique (profondeur max 64 ; prend en charge `*`, `?` et `**` isolé) | `E0410` comme `@embed_glob` (méta-fonction intégrée uniquement) |
| `load_text(path)` / `include_str(path)` | `(Text) -> Text` | Lit du texte UTF-8 relativement à la racine du projet | méta-fonction intégrée uniquement |
| `load_toml(path)` | `(Text) -> Map<Text, Any>` | Analyse un fichier TOML à table racine dans une `Map` à la compilation | méta-fonction intégrée uniquement |
| `codegen(path [, fn_name])` | `(Text [, Text]) -> Any` | Analyse un fichier TOML (`1` argument renvoie `Map<Text, Any>`) ; avec `fn_name` (`2` arguments), invoque la `meta fn` utilisateur `fn_name` sur cette `Map` et renvoie `Any` (généralement `List<Item>`) | `E0410` comme `@codegen` (méta-fonction intégrée uniquement) |
| `asset_exists(path)` | `(Text) -> Bool` | Vérifie si un chemin d’actif existe | méta-fonction intégrée uniquement |
| `asset_list_dir(path)` | `(Text) -> List<Text>` | Liste les entrées d’un répertoire sous la racine du projet | méta-fonction intégrée uniquement |
| `asset_metadata(path)` | `(Text) -> (UInt, UInt, Bool, Bool, Bool)` | Renvoie `(size, mtime_ns, is_dir, is_file, is_symlink)` | méta-fonction intégrée uniquement |

### Fonctions intégrées d’estampillage de version (`ProjectInfo`) {#version-stamping-builtins-projectinfo}

Le pipeline renseigne les métadonnées du projet (version de `Verum.toml`,
révision git et horodatage de compilation) dans le méta-contexte. Lorsque la
révision git ou la capture de l’horloge système est indisponible (ou non
renseignée dans le méta-contexte), `project_git_revision()` se rabat sur `""`
et `project_build_time_ms()` se rabat sur `0` :

| Fonction intégrée | Signature | Repli | Statut en expr. `@` |
|-------------------|-----------|-------|---------------------|
| `version_stamp()` | `() -> (Text, Text, UInt)` | `(version du cog, "", 0)` | `E0410` comme `@version_stamp` (méta-fonction intégrée uniquement) |
| `project_git_revision()` | `() -> Text` | `""` | `E0410` comme `@project_git_revision` (méta-fonction intégrée uniquement) |
| `project_build_time_ms()` | `() -> UInt` | `0` | `E0410` comme `@project_build_time_ms` (méta-fonction intégrée uniquement) |

## Récapitulatif complet du registre {#complete-registry-summary-all-66-rows-builtin}

Les 68 entrées enregistrées ci-dessous correspondent mot pour mot à
`crates/verum_ast/src/meta_fn.rs::REGISTRY` (plus l’espace de noms ouvert
`@builtin_*`). Les lignes marquées **Non implémentée** sont refusées avec
`E0442` au moment de l’appel.

| Méta-fonction | Arité | Genres d’arg. | Liste grammaticale | Retourne | Statut |
|---------------|-------|---------------|--------------------|----------|--------|
| `@const` | `AtLeast(1)` | `[Any]` | oui | valeur de expr | Implémentée |
| `@builtin_i0` | `Exact(0)` | `[]` | non | `Interval` | Implémentée |
| `@builtin_i1` | `Exact(0)` | `[]` | non | `Interval` | Implémentée |
| `@builtin_interval_rev` | `Exact(1)` | `[Interval]` | non | `Interval` | Implémentée |
| `@builtin_interval_meet` | `Exact(2)` | `[Interval, Interval]` | non | `Interval` | Implémentée |
| `@builtin_interval_join` | `Exact(2)` | `[Interval, Interval]` | non | `Interval` | Implémentée |
| `@builtin_interval_eq` | `Exact(2)` | `[Interval, Interval]` | non | `Bool` | Implémentée |
| `@builtin_glue_empty` | `Exact(4)` | `[Interval, Any, Any, Any]` | non | `Glue<A>(@builtin_i0, family, evidence)` | Implémentée |
| `@builtin_unglue` | `Exact(1)` | `[Any]` | non | `A` | Implémentée |
| `@builtin_*` (espace de noms ouvert) | défini par déclaration | défini par déclaration | non | défini par déclaration | défini par déclaration |
| `@error` | `Exact(1)` | `[TextLiteral]` | oui | `!` (`E0445`) | Implémentée |
| `@warning` | `Exact(1)` | `[TextLiteral]` | oui | `()` | Implémentée |
| `@stringify` | `Exact(1)` | `[Any]` | oui | `Text` | Implémentée |
| `@concat` | `AtLeast(0)` | `[Any]` | oui | `Text` | Implémentée |
| `@cfg` | `Exact(1)` | `[CfgPredicate]` | oui | `Bool` | Implémentée |
| `@file` | `Exact(0)` | `[]` | oui | `Text` | Implémentée (préfixe de module) |
| `@line` | `Exact(0)` | `[]` | oui | `Int` | Implémentée (renvoie `0`) |
| `@column` | `Exact(0)` | `[]` | oui | `Int` | Implémentée (renvoie `0`) |
| `@module` | `Exact(0)` | `[]` | oui | `Text` | Implémentée |
| `@function` | `Exact(0)` | `[]` | oui | `Text` | Implémentée |
| `@type_name` | `Exact(1)` | `[TypeName]` | oui | — | Non implémentée (`E0442`) |
| `@type_fields` | `Exact(1)` | `[TypeName]` | oui | — | Non implémentée (`E0442`) |
| `@type_of` | `Exact(1)` | `[Any]` | oui | — | Non implémentée (`E0442`) |
| `@fields_of` | `Exact(1)` | `[TypeName]` | oui | — | Non implémentée (`E0442`) |
| `@variants_of` | `Exact(1)` | `[TypeName]` | oui | — | Non implémentée (`E0442`) |
| `@field_access` | `Exact(2)` | `[Any, TextLiteral]` | oui | — | Non implémentée (`E0442`) |
| `@is_struct` | `Exact(1)` | `[TypeName]` | oui | — | Non implémentée (`E0442`) |
| `@is_enum` | `Exact(1)` | `[TypeName]` | oui | — | Non implémentée (`E0442`) |
| `@is_tuple` | `Exact(1)` | `[TypeName]` | oui | — | Non implémentée (`E0442`) |
| `@implements` | `Exact(2)` | `[TypeName, TypeName]` | oui | — | Non implémentée (`E0442`) |
| `@size_of` | `Exact(1)` | `[TypeName]` | non | — (utilisez `T.size`) | Non implémentée (`E0442`) |
| `@align_of` | `Exact(1)` | `[TypeName]` | non | — (utilisez `T.alignment`) | Non implémentée (`E0442`) |
| `@type_id` | `Exact(1)` | `[TypeName]` | non | — (utilisez `T.id`) | Non implémentée (`E0442`) |
| `@intrinsic` | `AtLeast(1)` | `[TextLiteral, Any]` | non | défini par l’intrinsèque | Implémentée |
| `@vbc` | `AtLeast(1)` | `[Ident, Any]` | non | inféré selon le contexte | Implémentée |
| `@vbc_raw` | `AtLeast(1)` | `[Ident, Any]` | non | — | Non implémentée (`E0442`) |
| `@mlir` | `AtLeast(1)` | `[TextLiteral, Any]` | non | — | Non implémentée (`E0442`) |
| `@mlir_typed` | `AtLeast(1)` | `[TextLiteral, Any]` | non | — | Non implémentée (`E0442`) |
| `@asm` | `AtLeast(1)` | `[TextLiteral, Any]` | non | `()` | Implémentée |
| `@llvm` | `AtLeast(1)` | `[TextLiteral, Any]` | non | inféré selon le contexte | Implémentée |
| `@llvm_only` | `AtLeast(1)` | `[TextLiteral, Any]` | non | inféré selon le contexte | Implémentée |
| `@with_params` | `AtLeast(1)` | `[Any]` | non | — | Non implémentée (`E0442`) |
| `@get_tag` | `Exact(1)` | `[Any]` | non | `Int` | Implémentée |
| `@has_gpu` | `Exact(0)` | `[]` | non | — | Non implémentée (`E0442`) |
| `@abs` | `Exact(1)` | `[Numeric]` | non | `Int` ou `Float` | Implémentée |
| `@sqrt` | `Exact(1)` | `[Float]` | non | `Float` | Implémentée |
| `@sin` | `Exact(1)` | `[Float]` | non | `Float` | Implémentée |
| `@cos` | `Exact(1)` | `[Float]` | non | `Float` | Implémentée |
| `@tan` | `Exact(1)` | `[Float]` | non | `Float` | Implémentée |
| `@log` | `Exact(1)` | `[Float]` | non | `Float` | Implémentée |
| `@exp` | `Exact(1)` | `[Float]` | non | `Float` | Implémentée |
| `@floor` | `Exact(1)` | `[Float]` | non | `Float` | Implémentée |
| `@ceil` | `Exact(1)` | `[Float]` | non | `Float` | Implémentée |
| `@round` | `Exact(1)` | `[Float]` | non | `Float` | Implémentée |
| `@min` | `Exact(2)` | `[Numeric, Numeric]` | non | `Int` ou `Float` | Implémentée |
| `@max` | `Exact(2)` | `[Numeric, Numeric]` | non | `Int` ou `Float` | Implémentée |
| `@clamp` | `Exact(3)` | `[Numeric, Numeric, Numeric]` | non | `Int` ou `Float` | Implémentée |
| `@pow` | `Exact(2)` | `[Numeric, Numeric]` | non | `Int` ou `Float` | Implémentée |
| `@catch` | `Exact(1)` | `[Any]` | non | `Result<T, E>` | Implémentée |
| `@catch_cbgr_violation` | `Exact(1)` | `[Any]` | non | `Result<T, E>` | Implémentée |
| `@block_on` | `Exact(1)` | `[Any]` | non | `T` | Implémentée |
| `@timeout` | `Range(1, 2)` | `[Any, Any]` | non | `T` | Implémentée |
| `@forget` | `Exact(1)` | `[Any]` | non | `()` | Implémentée |
| `@ref_eq` | `Exact(2)` | `[Any, Any]` | non | `Bool` | Implémentée |
| `@get_generation` | `Exact(1)` | `[Any]` | non | `Int` | Implémentée |
| `@get_stored_generation` | `Exact(1)` | `[Any]` | non | `Int` | Implémentée |
| `@unwrap` | `Exact(1)` | `[Any]` | non | `T` | Implémentée |
| `@list_with_capacity` | `Range(0, 1)` | `[Numeric]` | non | `List<T>` | Implémentée |
| `@byte_list_with_capacity` | `Range(0, 1)` | `[Numeric]` | non | `List<Byte>` | Implémentée |

## Voir aussi {#see-also}

- **[Attributs](/fr/docs/language/attributes)** — `@derive`, `@verify`,
  `@repr`, `@cfg` et règles des attributs de déclaration.
- **[Registre des attributs](/fr/docs/reference/attribute-registry)** — chaque
  attribut de déclaration enregistré avec ses cibles et sa sémantique.
- **[Métaprogrammation](/fr/docs/language/meta/overview)** — `meta fn`,
  `quote` et macros étagées.
- **[Fonctions intégrées](/fr/docs/reference/builtins)** — équivalents à
  l’exécution (`print`, `assert`, `panic`).
- **[Propriétés de type](/fr/docs/language/type-properties)** — `T.name`,
  `T.size`, `T.alignment`, `T.stride` et `T.id`.
