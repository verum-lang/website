---
sidebar_position: 2
title: Syntaxe
description: "La surface lexicale et syntaxique complète de Verum."
locale: "fr"
canonicalId: "language/syntax"
canonicalSha256: "275d43e5ead39b76"
slug: "/fr/docs/language/syntax"
---

# Syntaxe {#syntax}

La syntaxe concrète de Verum est définie par la
[référence de grammaire](/fr/docs/reference/grammar-ebnf). Cette page propose un
parcours accessible au lecteur, un niveau en dessous de la grammaire et un niveau au-dessus
de la documentation propre à chaque fonctionnalité.

## Structure lexicale {#lexical-structure}

### Mots-clés {#keywords}

Seuls trois mots sont **réservés** et ne peuvent pas être utilisés comme identifiants :

```
let   fn   is
```

Les 109 mots-clés restants sont **contextuels** — ce sont des mots-clés là où
la grammaire les attend et des identifiants ordinaires partout ailleurs. Par
exemple, `async` n’est un mot-clé que devant `fn` ou au début d’une
expression de bloc ; sinon c’est un nom de variable valide.

Catégories de mots-clés contextuels (voir [Mots-clés](/fr/docs/reference/keywords)
pour la liste complète) :

| Catégorie           | Membres (partiel)                                                    |
|---------------------|----------------------------------------------------------------------|
| **Primaires**       | `type`, `where`, `using`                                             |
| **Contrôle**        | `if`, `else`, `match`, `for`, `while`, `loop`, `break`, `continue`, `return`, `in` |
| **Asynchrone**      | `async`, `await`, `spawn`, `defer`, `errdefer`, `yield`, `throws`, `select`, `nursery`, `biased`, `try`, `recover`, `finally`, `on_cancel` |
| **Modificateurs**   | `pub`, `mut`, `const`, `unsafe`, `pure`, `static`, `meta`, `cofix`, `extern`, `move`, `ref`, `default` |
| **Visibilité**      | `public`, `internal`, `protected`, `private`                         |
| **Module**          | `module`, `mount`, `implement`, `context`, `protocol`, `extends`, `self`, `super`, `crate`, `as`, `provide`, `ffi` |
| **Contrats**        | `ensures`, `requires`, `invariant`, `decreases`, `result`, `some`    |
| **Preuves**         | `theorem`, `lemma`, `axiom`, `corollary`, `proof`, `calc`, `have`, `show`, `suffices`, `obtain`, `by`, `qed`, `induction`, `cases`, `contradiction`, `forall`, `exists`, `tactic` |
| **Types**           | `affine`, `linear`, `stream`, `tensor`, `dyn`, `checked`, `view`, `Self`, `Type`, `Level`, `universe` |
| **Valeurs**         | `true`, `false`, `null`                                              |

L’énumération complète est normative et se trouve dans
**[Mots-clés](/fr/docs/reference/keywords)**.

### Identifiants {#identifiers}

```ebnf
ident_start    = letter | '_' ;
ident_continue = letter | digit | '_' ;
identifier     = ident_start , { ident_continue } ;
```

Les identifiants sont des suites de lettres Unicode, de chiffres et de tirets bas,
commençant par une lettre ou un tiret bas. Les noms de types et les constructeurs
utilisent par convention `UpperCamelCase` ; les fonctions et variables utilisent
`snake_case` ; les constantes utilisent `SCREAMING_SNAKE_CASE`. Ces conventions
ne sont pas imposées par le compilateur.

### Littéraux numériques {#numeric-literals}

Les littéraux entiers et flottants peuvent inclure des tirets bas comme séparateurs de chiffres
et des suffixes de type optionnels.

```verum
42             // Int (par défaut)
42i32          // i32
42u64          // u64
1_000_000      // séparateur par tiret bas
0xFF           // hexadécimal
0o77           // octal
0b1010         // binaire
0xDEAD_BEEF    // hexadécimal avec séparateur
0xFFu8         // hexadécimal avec suffixe

3.14           // Float (par défaut, f64)
3.14f32        // f32
2.7e-3         // notation scientifique
1.5e10f64      // f64 explicite
```

Suffixes entiers :

```
i8  i16  i32  i64  i128  isize
u8  u16  u32  u64  u128  usize
```

Suffixes flottants :

```
f32  f64
```

### Littéraux de chaîne {#string-literals}

Quatre formes :

```verum
"hello"                           // simple, séquences d’échappement traitées
"""raw
multiline
no \n escapes"""                  // brut multiligne

b"bytes only, ASCII"              // chaîne d’octets — produit &[Byte]
f"interpolated {expr}"            // littéral de formatage — insertions vérifiées
```

Les littéraux de chaîne d’octets produisent des valeurs `&[Byte]` immuables. Leur longueur inclut
les octets nuls embarqués. Une séquence `\xNN` encode un octet. Rendre la liaison
mutable permet de remplacer la référence tout en préservant le stockage
en lecture seule du littéral.

### `format(fmt, …args)` {#format-fmt-args}

`format("…", args…)` est un **désucrage à la compilation** qui se réécrit en un
littéral de chaîne interpolée et partage exactement le même pipeline d’abaissement
que `f"…"`. Les deux formes produisent une valeur `Text`.

```verum
format("released_{}", id)          // ≡  f"released_{id}"
format("a={}, b={}", 1, 2)         // ≡  f"a={1}, b={2}"
format("spec {:?}", v)             // ≡  f"spec {v}"  (le spécificateur est retiré)
format("escaped {{ and }}")        // ≡  f"escaped {{ and }}"
```

Formes de marqueurs de substitution prises en charge dans `format` :

| Forme        | Signification                                    |
|--------------|--------------------------------------------------|
| `{}`         | insertion positionnelle anonyme                  |
| `{:spec}`    | anonyme avec spécificateur (spécificateur ignoré)|
| `{{` / `}}`  | `{` / `}` littéraux échappés                     |

Les marqueurs positionnels (`{0}`) et nommés (`{x}`) ne sont **pas** pris en charge
par le désucrage `format(...)`. Utilisez directement `f"{x}"` pour les insertions nommées.

Règle d’arité : le nombre de marqueurs `{…}` doit être égal au nombre d’arguments
fournis après `fmt`. En cas de décalage, l’appel reste inchangé —
la vérification de types signalera alors `undefined function: format`.

### Spécificateurs de format dans `f"…"` {#format-specifiers-in-f}

Contrairement au désucrage `format(...)` ci-dessus — qui ignore les spécificateurs — un
**littéral f-string les applique**. Les formes suivantes s’appliquent à
la valeur interpolée :

| Spécificateur | Effet | Exemple → sortie |
|---------------|-------|------------------|
| `{:?}` | Représentation de débogage | `f"{Some(5):?}"` → `Some(5)` |
| `{:x}` / `{:X}` | Hexadécimal, minuscules / majuscules | `f"{255:x}"` → `ff` |
| `{:b}` | Binaire | `f"{5:b}"` → `101` |
| `{:o}` | Octal | `f"{8:o}"` → `10` |
| `{:N}` | Largeur minimale `N` | `f"[{42:6}]"` → `[    42]` |
| `{:0N}` | Largeur complétée par des zéros | `f"{42:06}"` → `000042` |
| `{:<N}` / `{:>N}` | Alignement à gauche / à droite | `f"[{42:<6}]"` → `[42    ]` |
| `{:.N}` | Précision flottante (N chiffres après la virgule) | `f"{3.14159:.2}"` → `3.14` |
| `{:^N}` | Alignement centré | `f"[{42:^6}]"` → `[  42  ]` |
| `{:+}` | Signe explicite | `f"{42:+}"` → `+42` |

Les nombres s’alignent à droite par défaut ; `<`/`>`/`^` remplacent ce comportement. La précision et
la largeur se composent (`f"{3.14159:8.2}"` → `    3.14`).

Les lignes ci-dessus sont couvertes par des sondes de formatage ; l’alignement centré et le
drapeau `+`, que cette page présentait comme « encore en cours de raccordement », fonctionnent tous deux.

:::note{title="`{:e}` est accepté et ignoré"}
`f"{31415.9:e}"` affiche `31415.9`, et non `3.14159e4` — le spécificateur est
analysé et abandonné plutôt que refusé, de sorte qu’un programme demandant la
notation scientifique obtient la notation ordinaire sans aucun diagnostic. Les
protocoles `LowerExp` / `UpperExp` existent dans `core/text/format.vr` mais
rien n’y achemine.

Cela compte surtout là où le rendu ordinaire est inutilisable : `Float.max`
s’affiche sous forme de 309 chiffres décimaux.
:::

La **seule** règle de doublement des guillemets pour le brut multiligne :

```verum
r1 = """content with " inside""";        // correct — un guillemet isolé est permis
r2 = """""value""""";                    // """ à l’intérieur : doublé en """"
```

Le contenu entre triples guillemets est brut (`\n`, `\t`, `\x00` sont des caractères littéraux)
à l’exception de l’interpolation `${...}`, qui interpole toujours.

### Littéraux étiquetés {#tagged-literals}

```verum
json#"{...}"           sql#"""SELECT..."""
rx#"[0-9]+"            url#"https://example.com"
d#"2026-04-17"         ip#"2001:db8::1"
```

Les littéraux étiquetés sont **validés à la compilation** par la grammaire de l’étiquette
et produisent des valeurs typées (`JsonValue`, `SqlQuery`, `Regex`, `Url`,
`DateTime`, `IpAddress`…). Voir
**[Littéraux étiquetés](/fr/docs/language/tagged-literals)** pour le
registre complet.

### Littéraux de caractère {#character-literals}

```verum
'a'          // simple
'\n'         // échappement
'\\'         // barre oblique inverse
'\''         // apostrophe
'\x7F'       // hexadécimal
'\u{1F600}'  // scalaire Unicode par point de code hexadécimal
```

### Séquences d’échappement {#escape-sequences}

| Échappement   | Signification            |
|---------------|--------------------------|
| `\n`          | saut de ligne            |
| `\r`          | retour chariot           |
| `\t`          | tabulation               |
| `\0`          | octet nul                |
| `\a`          | cloche                   |
| `\b`          | retour arrière           |
| `\f`          | saut de page             |
| `\v`          | tabulation verticale     |
| `\\`          | barre oblique inverse    |
| `\'`          | apostrophe               |
| `\"`          | guillemet double         |
| `\xNN`        | octet hexadécimal        |
| `\u{NN..NN}`  | point de code Unicode    |

Les échappements sont traités dans `"..."` et `f"..."` mais **pas** dans `"""..."""` ni dans
les littéraux bruts étiquetés.

### Littéraux booléens {#boolean-literals}

```verum
true   false
```

### Littéraux sensibles au contexte {#context-adaptive-literals}

Un petit ensemble de littéraux qui ne sont pas des chaînes possède une syntaxe dédiée :

```verum
#FF0000             // couleur hexadécimale (RVB — 6 chiffres hexadécimaux)
#FF0000FFu8         // RVBA — 8 chiffres hexadécimaux
@tag                // littéral arobase (valeur d’étiquette)
$identifier         // littéral dollar (variable shell/macro)
```

### Commentaires {#comments}

```verum
// commentaire sur une ligne
/* commentaire de bloc, sans imbrication — se termine au premier */ */
/// commentaire de documentation — s’attache à l’élément suivant
//! commentaire de documentation interne — s’attache à l’élément englobant
```

### Opérateurs {#operators}

Table complète des priorités dans
**[Opérateurs](/fr/docs/reference/operators)**. Les grandes familles :

| Famille             | Opérateurs                                       |
|---------------------|--------------------------------------------------|
| Arithmétique        | `+` `-` `*` `/` `%` `**`                         |
| Comparaison         | `==` `!=` `<` `>` `<=` `>=`                      |
| Logique             | `&&` `\|\|` `!`                                  |
| Bit à bit           | `&` `\|` `^` `<<` `>>` `~`                       |
| Affectation         | `=` `+=` `-=` `*=` `/=` `%=` `&=` `\|=` `^=` `<<=` `>>=` |
| Intervalle          | `..` `..=`                                       |
| Pipeline            | `\|>`                                            |
| Composition         | `>>` `<<`                                        |
| Flèche              | `->` `=>`                                        |
| Optionnel           | `?.` `??` `?`                                    |
| Chemin/membre       | `.` `::`                                         |

Opérateurs spéciaux ayant un comportement proche des mots-clés :

- `is` — test de motif (`value is Some(x)`, `x is Int`).
- `as` — ascription de type (`x as Int`, `x as &T`).
- `.await` — attente de future (`fut.await`).

## Éléments de premier niveau {#top-level-items}

Un fichier (module) est une suite d’éléments. Un **élément** est l’un des suivants :

```verum
mount core.io;                             // import (module stdlib)
public type Color is Red | Green | Blue;   // définition de type
public const MAX: Int = 1024;              // constante
public static mut LOG_LEVEL: Int = 0;      // variable statique mutable
module net { /* module imbriqué */ }       // sous-module
fn main() { /* … */ }                      // fonction (aucun ctx requis pour les intégrés)
implement Display for Color { /* … */ }    // implémentation de protocole
context Database { /* … */ }               // définition de contexte
type Serializable is protocol { /* … */ }; // protocole (en tant que genre de type)
extern "C" { fn c_fn(x: Int) -> Int; }     // FFI
ffi OpenSSL extends Crypto { /* … */ }     // frontière FFI
pattern Even(n: Int) -> Bool = n % 2 == 0; // motif actif
meta fn sql_query(input: tt) { /* … */ }   // définition méta (macro)
theorem add_comm(a: Int, b: Int) -> Bool
    ensures a + b == b + a
    proof by auto;                         // théorème
@framework(lurie_htt, "HTT 6.2.2.7")
axiom sheafification_is_topos<C>(c: C) -> Bool
    ensures true;                          // axiome de cadre
@verify(formal) fn critical() { /* … */ }  // élément annoté d’un attribut
```

### Visibilité {#visibility}

`public` et `pub` sont équivalents. Le vérificateur d’accès des modules distingue
ces formes lorsqu’une déclaration l’atteint :

- `pub` — visible par tout module.
- `pub(cog)` — visible au sein du même cog ; `pub(crate)` est une écriture acceptée.
- `pub(super)` — visible uniquement par le module parent immédiat.
- `pub(in path)` — visible dans le module nommé et son sous-arbre.
- *(aucune)* ou `private` — privé au module de définition.
- `internal` et `protected` — limités au module de définition par le vérificateur
  actuel. `internal` n’est pas un alias de `pub(cog)` ; `protected` n’accorde pas
  l’accès aux types d’implémentation ni aux sous-modules.

Les imports depuis les sources peuvent rejeter les déclarations restreintes avant que ces règles
ne s’appliquent, et certains chemins de chargement de projet ne préservent pas leurs restrictions.
Voir **[modules → visibilité](/fr/docs/language/modules#visibility)** pour les
limitations d’import et d’accès qualifié.

### Attributs sur les éléments {#attributes-on-items}

Les éléments peuvent être préfixés d’un ou plusieurs attributs `@` :

```verum
@derive(Debug, Clone, Eq)
@repr(C)
pub type Point is { x: Float, y: Float };

@verify(formal)
fn transfer(from: &mut Account, to: &mut Account, amount: Money)
    requires from.balance >= amount
    ensures  to.balance - old(to.balance) == amount
{
    from.balance -= amount;
    to.balance   += amount;
}
```

Voir **[Attributs](/fr/docs/language/attributes)** et
**[reference/attribute-registry](/fr/docs/reference/attribute-registry)**.

## Orienté expressions {#expression-oriented}

Presque tout est une expression. `if`, `match`, `{}`, `loop` et les
mots-clés de contrôle de flux produisent tous des valeurs.

```verum
let status = if code < 300 {
    "ok"
} else if code < 500 {
    "client-error"
} else {
    "server-error"
};

let count = match classify(msg) {
    Priority.High   => 10,
    Priority.Normal => 1,
    Priority.Low    => 0,
};
```

Un bloc `{ s1; s2; expr }` retourne `expr`. Un `;` final convertit
`expr` en une instruction dont la valeur est `()`.

```verum
fn two() -> Int { 1 + 1 }       // retourne 2
fn unit() -> ()  { 1 + 1; }     // retourne ()
```

### Expressions divergentes {#divergent-expressions}

Les expressions qui ne retournent jamais ont le type `!` (never). Le compilateur
traite toute expression qui les suit comme inaccessible.

```verum
fn choose(x: Int) -> Int {
    if x < 0 { panic("negative") }     // panic : !
    else     { x }
}
```

`panic`, `unreachable`, `unimplemented`, `todo`, `return`, `break`,
`continue` et `throw` sont divergents.

## Instructions {#statements}

```verum
let x = 42;                        // liaison
let (a, b) = pair;                 // liaison par déstructuration
let mut counter = 0;               // liaison mutable
let Some(user) = find(id) else {   // `let else` — diverge si le motif échoue
    return not_found();
};
counter += 1;                      // affectation
(a, b) = (b, a);                   // affectation par déstructuration
defer cleanup();                   // s’exécute toujours à la sortie de la portée
errdefer log_error();              // s’exécute uniquement en cas de sortie sur erreur
provide Clock = SystemClock.new(); // fourniture de contexte
foo();                             // instruction d’expression
```

Les instructions se terminent par `;`, à l’exception des expressions de type bloc en position
d’instruction (`if`, `match`, `loop`, `{}`) qui se terminent automatiquement.

### Positions de motif {#pattern-positions}

Les motifs apparaissent dans :

- les branches de `match`
- les liaisons `let`
- les paramètres de fonction
- les gardes `if let` / `while let`
- les liaisons de boucle `for`
- `let else` (réfutable)
- les cibles d’affectation par déstructuration

```verum
for User { id, name, email: _ } in users { ... }
if let Maybe.Some(x) = opt && x > 0 { ... }
while let Maybe.Some(line) = reader.next() { ... }
```

Voir **[Motifs](/fr/docs/language/patterns)** pour la grammaire complète.

## Fins de ligne et points-virgules {#line-endings-and-semicolons}

Les points-virgules séparent les instructions. La dernière expression d’un bloc est sa
valeur et n’est **pas** suivie d’un `;`. Ajouter un `;` la transforme en une
instruction évaluée à `()`.

```verum
fn two() -> Int { 1 + 1 }          // retourne 2
fn unit() -> ()  { 1 + 1; }        // retourne ()
```

Les fins de ligne ne sont pas significatives — un programme Verum est indifférent au fait
que les instructions s’étendent sur une ligne ou sur plusieurs.

## Chemins {#paths}

Un **chemin** est une suite d’identifiants séparés par des points qui nomme un élément :

| | |
|---|---|
| `core.io.print` |  |
| `core.collections.Map` |  |
| `core.math.frameworks.lurie_htt.sheafification_is_infinity_topos` |  |
| `self.field` |  |
| `super.function` |  |
| `crate.types.User` |  |

Racines :

- `core` — la racine de la bibliothèque standard (le paquet fourni avec chaque installation
  de Verum : `core.io`, `core.collections`, `core.math`, `core.async`,
  `core.net`, `core.security`, ...).
- `crate` — la racine du cog courant.
- `self` — le module courant.
- `super` — le module parent.

## Génériques et arguments de type {#generics-and-type-arguments}

Les paramètres de type s’écrivent entre chevrons après le nom de l’élément :

```verum
fn identity<T>(x: T) -> T { x }

type Pair<A, B> is (A, B);

implement<T: Ord> SortedList for List<T> { ... }
```

L’invocation avec des types explicites utilise les mêmes chevrons — à la fois en position
de type et comme arguments de type au site d’appel :

```verum
let xs: List<Int> = List.new();
let xs = List.new<Int>();
let n  = identity<Text>("hi");
```

Verum n’a **pas de turbofish à la Rust** : la syntaxe `::<T>` n’est pas un
jeton dans [`grammar/verum.ebnf`](../reference/grammar-ebnf.md). La
grammaire lève l’ambiguïté entre `foo<T>(args)` et `foo < T` par simple anticipation lexicale.

## Clauses de contexte `using` {#using-context-clauses}

La clause `using [...]` apparaît après le type de retour d’une fonction
ou d’un type fonction :

```verum
fn fetch(url: &Url) -> Response using [Http];

fn send_to_all(msg: &Text) -> ()
    using [Database, Logger, Metrics]
{
    ...
}
```

Un contexte unique peut omettre les crochets :

```verum
fn read(path: &Path) -> Text using FileSystem;
```

La syntaxe complète prend en charge les spécifications de contexte **négatives**,
**conditionnelles**, **transformées** et **aliasées** :

```verum
fn pure() using [!IO, !Random, !State<_>]            // négatif — ne doit pas utiliser
fn maybe_track() using [Analytics if cfg.prod]       // conditionnel
fn tx() using [Database.transactional()]             // transformé
fn dual() using [Database as primary,                // aliasé
                 Database as replica]
```

:::note{title="`transactional()` est la SYNTAXE, pas un transformateur fourni"}
La forme transformée relève bien de la grammaire —
`transformed_context = context_path, context_transform, {…}` avec
`context_transform = '.', identifier, ['(', [transform_args], ')']` dans
`grammar/verum.ebnf` — et elle est analysée syntaxiquement ; une spécification de conformité écrit
`using TransactionalContexts = [Database.transactional(), Cache.scoped()]`.

Mais `transactional` n’est pas un transformateur fourni par `core/`. `scoped` ne l’est pas
non plus. La position de transformation accepte n’importe quel identifiant, et la
bibliothèque standard n’en fournit aucun à y placer, de sorte que la ligne ci-dessus montre la
forme plutôt qu’un appel que vous pouvez effectuer aujourd’hui. (Elle se lit comme un exemple
fonctionnel sur cette page et dans le commentaire de documentation de `core/context/provider.vr`,
d’où elle provient.)
:::

Voir **[Système de contextes](/fr/docs/language/context-system)** pour plus de détails.

## Clauses where {#where-clauses}

```verum
fn sort<T>(xs: &mut List<T>) where T: Ord { ... }

fn process<T, U>(xs: &List<T>) -> List<U>
    where T: Clone + Debug,
          U: From<T>,
          type U.Item: Display
{ ... }

@verify(formal)
fn transfer(from: &mut Account, to: &mut Account, amount: Money)
    requires amount > 0
    requires from.balance >= amount
    ensures  to.balance == old(to.balance) + amount
    ensures  from.balance == old(from.balance) - amount
{ ... }
```

Trois variantes de `where` pour les bornes / le typage dépendant — ainsi que
des clauses de contrat voisines qui utilisent leurs propres mots-clés :

- `where T: Bound` — contraintes génériques.
- `where meta ...` — invariants à la compilation sur les paramètres génériques.
- `requires ...` / `ensures ...` — spécifications de contrat. Ce sont des
  clauses **nues** sur leurs propres lignes de signature ; chaque
  précondition prend son propre `requires`, chaque postcondition prend
  son propre `ensures` (pas de regroupement par virgule sur une même ligne). Les formes `where
  requires` / `where ensures` qui combinent le mot-clé avec
  `where` ne sont **pas** analysées syntaxiquement — voir
  [vérification → contrats](/fr/docs/verification/contracts) pour la
  grammaire complète et le résumé des deux pièges.

## Annotations et raffinements {#annotations-and-refinements}

Les types et les fonctions peuvent porter des raffinements (prédicats qui doivent être vérifiés) :

```verum
type Probability is Float { 0.0 <= self && self <= 1.0 };

fn safe_divide(a: Int, b: Int { self != 0 }) -> Int { a / b }
```

Voir **[Types de raffinement](/fr/docs/language/refinement-types)**.

## Affectations {#assignments}

L’affectation par déstructuration réutilise la grammaire des motifs. Voir
**[Déstructuration](/fr/docs/language/destructuring)** pour la matrice complète
des formes.

```verum
(a, b) = (b, a);
[first, ..rest] = items;
Point { x, y, .. } = origin();
(x, y) += (dx, dy);
```

## Ce que cette page omet {#what-this-page-omits}

De nombreuses fonctionnalités disposent de leurs propres pages dédiées. Cette page couvre uniquement la
surface **structurelle** — la forme de la grammaire et les règles des
terminaux. Sémantique et détails :

- Types : **[Types](/fr/docs/language/types)**
- Fonctions : **[Fonctions](/fr/docs/language/functions)**
- Motifs : **[Motifs](/fr/docs/language/patterns)**
- Mémoire : **[Références](/fr/docs/language/references)**
- Asynchrone : **[Asynchrone et concurrence](/fr/docs/language/async-concurrency)**
- Contextes : **[Système de contextes](/fr/docs/language/context-system)**
- Preuves : **[DSL de preuve](/fr/docs/language/proof-dsl)**

## Voir aussi {#see-also}

- **[Grammaire (EBNF)](/fr/docs/reference/grammar-ebnf)** — grammaire normative.
- **[Mots-clés](/fr/docs/reference/keywords)** — liste complète des mots-clés.
- **[Opérateurs](/fr/docs/reference/operators)** — table des priorités.
- **[Littéraux étiquetés](/fr/docs/language/tagged-literals)** — registre des étiquettes.
