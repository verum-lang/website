---
sidebar_position: 2
title: Syntaxe
description: "La surface lexicale et syntaxique complète de Verum."
locale: "fr"
canonicalId: "language/syntax"
canonicalSha256: "4a486258e0f74b73"
slug: "/fr/docs/language/syntax"
---

# Syntaxe {#syntax}

La syntaxe concrète de Verum est définie par la
[référence de la grammaire](/fr/docs/reference/grammar-ebnf). Cette page
en propose une visite accessible, un niveau au-dessous de la grammaire
EBNF et un niveau au-dessus des pages de référence dédiées à chaque
fonctionnalité.

Si vous venez de Rust, TypeScript, Go ou C++, commencez par
**[Modèle mental et pierre de Rosette](/fr/docs/getting-started/mental-model)**
pour une carte comparative des principales conventions de surface :

- **Une seule forme de type** : `type Name is ...;` définit les types enregistrement, les types somme, les nouveaux types (*newtypes*), les alias, les types de raffinement et les protocoles.
- **Des points partout** : `.` sépare les modules, les types, les variantes et les éléments associés — Verum n’utilise jamais `::`.
- **`@` pour la compilation, jamais `!`** : les attributs (`@derive(...)`), les méta-fonctions (`@cfg(...)`) et les macros (`@sql_query(...)`) utilisent `@` ; les fonctions intégrées (`print(...)`, `assert(...)`, `panic(...)`) sont des appels ordinaires.
- **Blocs orientés expressions** : `if`, `match`, `loop` et `{ ... }` produisent des valeurs ; un `;` final rejette la valeur d’un bloc vers `()`.

```verum
mount core.io.print;

type Point is { x: Float, y: Float };

public fn norm_sq(p: &Point) -> Float
    ensures result >= 0.0
{
    p.x * p.x + p.y * p.y
}

fn main() {
    let origin = Point { x: 3.0, y: 4.0 };
    print(f"norm^2 = {norm_sq(&origin)}");
}
```

## Tableau de référence rapide de la syntaxe {#syntax-quick-reference}

| Construction | Syntaxe Verum | Note |
|---|---|---|
| Enregistrement (struct) | `type Point is { x: Float, y: Float };` | Le point-virgule termine les déclarations `type` |
| Type somme (enum) | `type Result<T, E> is Ok(T) \| Err(E);` | Qualifié avec `.` (`Result.Ok(v)`) |
| Protocole (trait) | `type Show is protocol { fn show(&self) -> Text; };` | Implémenté via `implement Show for T { ... }` |
| Nouveau type (*newtype*) et raffinement | `type Port is Int { 1 <= self && self <= 65535 };` | Vérifié statiquement ou via SMT |
| Import | `mount core.collections.{List, Map};` | Des points partout — jamais `::` |
| Chaîne formatée | `f"x={x}, y={y:.2}"` | Pas de macro `format!` |
| Fonctions intégrées et macros | `print("hi")`, `assert(ok)`, `@derive(Clone)` | `@` pour la compilation ; jamais `!` |
| Test de motif | `val is Maybe.Some(x)` | Remplace `matches!` |

## Structure lexicale {#lexical-structure}

### Mots-clés {#keywords}

Verum garde son vocabulaire réservé principal restreint : seuls **3 mots-clés
principaux** sont inconditionnellement réservés dans toute la grammaire :

```
let   fn   is
```

De plus, **51 autres mots-clés** sont refusés en position de liaison
(`let <name> = ...`, paramètres de fonction et liaisons de motif) —
couvrant les mots de flux de contrôle (`if`, `else`, `match`, `for`,
`while`, `loop`, `return`, `break`, `continue`), les mots de déclaration
et modificateurs (`type`, `mount`, `async`, `mut`, `ref`, `const`,
`static`, `unsafe`, `public`, `pub`, `private`, `where`, `move`, `with`,
`checked`, `view`), ainsi que les littéraux booléens (`true`, `false`).

Les autres mots-clés sont **contextuels** — ils agissent comme mots-clés
uniquement là où la grammaire les attend et comme identificateurs
ordinaires partout ailleurs. Par exemple, `protocol` introduit un
protocole dans `type Show is protocol { ... };` et est un nom de variable
ordinaire dans `let protocol = "https";`.

Catégories de mots-clés (voir **[Mots-clés](/fr/docs/reference/keywords)**
pour la répartition normative complète des 3 mots-clés réservés
principaux, des 51 mots-clés refusés en position de liaison et de tous
les mots-clés contextuels) :

| Catégorie | Membres représentatifs |
|-----------|------------------------|
| **Réservés principaux** | `let`, `fn`, `is` |
| **Primaires** | `type`, `where`, `using` |
| **Contrôle** | `if`, `else`, `match`, `for`, `while`, `loop`, `break`, `continue`, `return`, `in` |
| **Asynchronisme et erreurs** | `async`, `await`, `spawn`, `defer`, `errdefer`, `yield`, `throw`, `throws`, `select`, `nursery`, `biased`, `try`, `recover`, `finally`, `on_cancel` |
| **Modificateurs** | `mut`, `const`, `unsafe`, `pure`, `static`, `meta`, `cofix`, `extern`, `move`, `ref`, `volatile`, `default` |
| **Visibilité** | `public`, `pub`, `internal`, `protected`, `private` |
| **Module et contexte** | `module`, `mount`, `link`, `implement`, `context`, `protocol`, `extends`, `self`, `super`, `cog`, `as`, `provide`, `inject`, `layer`, `ffi` |
| **Contrats** | `requires`, `ensures`, `invariant`, `decreases`, `result`, `some` |
| **Preuve** | `theorem`, `lemma`, `axiom`, `corollary`, `proof`, `calc`, `have`, `show`, `suffices`, `obtain`, `by`, `qed`, `induction`, `cases`, `contradiction`, `forall`, `exists`, `implies`, `tactic` |
| **Types** | `affine`, `linear`, `inductive`, `coinductive`, `stream`, `tensor`, `dyn`, `checked`, `view`, `with`, `unknown`, `typeof`, `Self`, `Type`, `Prop`, `Level`, `universe` |
| **Valeurs** | `true`, `false` |

Verum ne possède ni mot-clé ni littéral `null` ; l’absence est représentée par `Maybe.None`. L’énumération complète est normative et se trouve dans
**[Mots-clés](/fr/docs/reference/keywords)**.

### Identificateurs {#identifiers}

```ebnf
ident_start    = letter | '_' ;
ident_continue = letter | digit | '_' ;
identifier     = ident_start , { ident_continue } ;
```

Les identificateurs sont des suites de lettres Unicode, de chiffres et de
traits de soulignement, commençant par une lettre ou un trait de
soulignement. Les noms de types et de constructeurs utilisent par
convention `UpperCamelCase` ; les fonctions et les variables utilisent
`snake_case` ; les constantes utilisent `SCREAMING_SNAKE_CASE`. Ces
conventions ne sont pas imposées par le compilateur.

### Littéraux numériques {#numeric-literals}

Les littéraux entiers et flottants peuvent inclure des traits de
soulignement comme séparateurs de chiffres et des suffixes de type
optionnels.

```verum
42             // Int (par défaut, signé sur 64 bits)
42i32          // Int32
42u64          // UInt64
1_000_000      // séparateur par trait de soulignement
0xFF           // hexadécimal
0o77           // octal
0b1010         // binaire
0xDEAD_BEEF    // hexadécimal avec séparateur
0xFF_u8        // hexadécimal avec suffixe (le trait de soulignement sépare les chiffres hexadécimaux du suffixe)

3.14           // Float (par défaut, Float64)
3.14f32        // Float32
2.7e-3         // notation scientifique
1.5e10f64      // Float64 explicite
```

Les littéraux entiers décimaux, binaires et octaux acceptent des suffixes
directs (`42u64`, `0b1010u8`) ou séparés par un trait de soulignement
(`42_u64`). Les littéraux hexadécimaux exigent un trait de soulignement
avant le suffixe (`0xFF_u8`) afin que les chiffres hexadécimaux `a–f`
soient sans ambiguïté.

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
"hello"                           // chaîne simple, séquences d’échappement traitées
"""raw
multiline
no \n escapes"""                  // chaîne brute multiligne

b"bytes only, ASCII"              // chaîne d’octets — produit &[Byte]
f"interpolated {expr}"            // littéral de formatage — produit Text
```

Les littéraux de chaîne d’octets produisent des valeurs immuables
`&[Byte]`. Leur longueur inclut les octets nuls intégrés. Une séquence
`\xNN` encode un octet. Rendre la liaison mutable permet de remplacer
la référence tout en préservant le stockage en lecture seule du littéral.

### `format(fmt, …args)` {#format-fmt-args}

`format("…", args…)` est un **sucre syntaxique résolu à la compilation**
qui se réécrit en littéral de chaîne interpolée et partage le même
pipeline d’abaissement que `f"…"`. Les deux formes produisent une valeur
`Text`.

```verum
format("released_{}", id)          // ≡  f"released_{id}"
format("a={}, b={}", 1, 2)         // ≡  f"a={1}, b={2}"
format("spec {:?}", v)             // ≡  f"spec {v}"  (le spécificateur est retiré)
format("escaped {{ and }}")        // ≡  f"escaped {{ and }}"
```

Formes de marqueurs prises en charge dans `format` :

| Forme | Signification |
|-------|---------------|
| `{}` | insertion positionnelle anonyme |
| `{:spec}` | anonyme avec spécificateur (spécificateur ignoré) |
| `{{` / `}}` | `{` / `}` littéraux échappés |

Les marqueurs positionnels (`{0}`) et nommés (`{x}`) ne sont **pas** pris
en charge par la réécriture `format(...)`. Utilisez directement `f"{x}"`
pour les insertions nommées.

Règle d’arité : le nombre de marqueurs `{…}` doit être égal au nombre
d’arguments fournis après `fmt`. Une discordance laisse l’appel inchangé,
et la vérification des types signale `undefined function: format`.

### Spécificateurs de format dans `f"…"` {#format-specifiers-in-f}

Contrairement à la réécriture `format(...)` ci-dessus — qui ignore les
spécificateurs — un **littéral f-string les applique**. Les formes
suivantes sont appliquées à la valeur interpolée :

| Spécificateur | Effet | Exemple → sortie |
|---------------|-------|------------------|
| `{:?}` | Représentation de débogage | `f"{Some(5):?}"` → `Some(5)` |
| `{:x}` / `{:X}` | Hexadécimal, minuscules / majuscules | `f"{255:x}"` → `ff` |
| `{:b}` | Binaire | `f"{5:b}"` → `101` |
| `{:o}` | Octal | `f"{8:o}"` → `10` |
| `{:N}` | Largeur minimale `N` | `f"[{42:6}]"` → `[    42]` |
| `{:0N}` | Largeur complétée par des zéros | `f"{42:06}"` → `000042` |
| `{:<N}` / `{:>N}` | Alignement à gauche / à droite | `f"[{42:<6}]"` → `[42    ]` |
| `{:^N}` | Alignement centré | `f"[{42:^6}]"` → `[  42  ]` |
| `{:.N}` | Précision flottante (`N` chiffres après la virgule) | `f"{3.14159:.2}"` → `3.14` |
| `{:+}` | Signe explicite | `f"{42:+}"` → `+42` |

Les nombres sont alignés à droite par défaut ; `<`, `>` et `^` remplacent
cet alignement. La précision et la largeur se composent
(`f"{3.14159:8.2}"` → `    3.14`).

:::note{title="`{:e}` est accepté et ignoré"}
`f"{31415.9:e}"` affiche `31415.9`, et non `3.14159e4` — le spécificateur
est analysé puis ignoré plutôt que rejeté, si bien qu’un programme
demandant une notation scientifique reçoit une sortie décimale ordinaire
sans diagnostic. Les protocoles `LowerExp` et `UpperExp` existent dans
`core/text/format.vr`, mais l’abaissement des spécificateurs de format ne
délègue pas encore vers eux.
:::

Les chaînes brutes multilignes (`"""..."""`) ne traitent pas les séquences
d’échappement et n’interpolent pas. Les guillemets `"` et `""` intégrés n’ont
pas besoin d’être échappés ; une suite de trois guillemets `"` consécutifs ou
plus ferme le littéral, tout guillemet excédentaire au-delà des `"""` de
fermeture étant conservé comme guillemet littéral de fin :

```verum
let r1 = """content with " inside""";        // content with " inside
let r2 = """"quoted value"""";               // "quoted value" (4 guillemets fermants -> 1 " littéral + """)
let r3 = """""double-quoted""""";            // ""double-quoted"" (5 guillemets fermants -> 2 "" littéraux + """)
```

Pour des chaînes multilignes avec interpolation, utilisez `f"""..."""`
(avec des insertions `{expr}` et des segments littéraux bruts) ou des
littéraux multilignes étiquetés tels que `sql#"""..."""` (qui prennent en
charge l’interpolation `${expr}`).

### Littéraux étiquetés {#tagged-literals}

```verum
json#"{...}"           sql#"""SELECT..."""
rx#"[0-9]+"            url#"https://example.com"
d#"2026-04-17"         ip#"2001:db8::1"
```

Les littéraux étiquetés portent une étiquette de domaine qui attribue un type nominal
(`Json`, `SqlQuery`, `Regex`, `Uri`, `DateTime`, `IpAddr`, `ShellCommand`, …)
plutôt qu’un simple `Text`. Dans le pipeline CLI par défaut, `json#` et `sh#`
font l’objet de vérifications structurelles à l’analyse syntaxique et `sh#`
s’abaisse directement vers `ShellCommand` ; l’analyse complète du contenu à la
compilation via `LiteralRegistry` s’exécute dans `MacroExpansionPhase`
(`verum_compiler::api::compile_with_config`). Voir
**[Littéraux étiquetés](/fr/docs/language/tagged-literals)** pour le
registre complet et les limites actuelles de validation.

### Littéraux de caractère {#character-literals}

```verum
'a'          // scalaire Unicode simple
'\n'         // échappement
'\\'         // barre oblique inverse
'\''         // apostrophe
'\x7F'       // octet hexadécimal
'\u{1F600}'  // scalaire Unicode par point de code hexadécimal
```

Les littéraux de caractère sur un seul octet utilisent le préfixe `b`
(`b'a'`, `b'\n'`, `b'\x41'`) et ont le type `Byte`.

### Séquences d’échappement {#escape-sequences}

| Séquence | Signification |
|----------|---------------|
| `\n` | saut de ligne |
| `\r` | retour chariot |
| `\t` | tabulation |
| `\0` | octet nul |
| `\a` | cloche (bell) |
| `\b` | retour arrière |
| `\f` | saut de page |
| `\v` | tabulation verticale |
| `\\` | barre oblique inverse |
| `\'` | apostrophe |
| `\"` | guillemet double |
| `\xNN` | octet hexadécimal |
| `\u{NN..NN}` | point de code Unicode |

Les séquences d’échappement sont traitées dans `"..."` et `f"..."`, mais
**pas** dans `"""..."""`, `f"""..."""` ni dans les littéraux étiquetés
bruts (`tag#"""..."""`).

### Littéraux booléens {#boolean-literals}

```verum
true   false
```

### Littéraux adaptatifs au contexte {#context-adaptive-literals}

Les littéraux de couleur hexadécimale disposent d’une syntaxe littérale
autonome dédiée :

```verum
#FF0000             // couleur hexadécimale (RGB — 6 chiffres hexadécimaux)
#FF0000FF           // couleur hexadécimale (RGBA — 8 chiffres hexadécimaux)
```

Les littéraux de couleur hexadécimale prennent 6 (RGB) ou 8 (RGBA)
chiffres hexadécimaux sans suffixe de type. Les autres formes à sigille
appartiennent à des contextes syntaxiques spécifiques plutôt qu’à des
littéraux autonomes : `@name(...)` invoque une méta-fonction à la
compilation (les noms inconnus déclenchent `E0410`), et `$ident` / `${expr}`
sont des épissures de génération (*staging splices*) valides uniquement à
l’intérieur des blocs `quote { ... }` / `meta` (`M401` en dehors).

### Commentaires {#comments}

```verum
// commentaire sur une ligne
/* commentaire de bloc /* les commentaires de bloc imbriqués sont pris en charge */ */
/// commentaire de documentation — s’attache à l’élément suivant
//! commentaire de documentation interne — s’attache à l’élément englobant
```

Les commentaires de bloc (`/* ... */`) **s’imbriquent proprement** à une
profondeur arbitraire, ce qui vous permet de commenter des zones qui
contiennent déjà des commentaires de bloc.

### Opérateurs {#operators}

Tableau complet des précédences et de la surcharge par protocoles dans
**[Opérateurs](/fr/docs/reference/operators)**. Les grandes familles :

| Famille | Opérateurs |
|---------|------------|
| Arithmétique | `+` `-` `*` `/` `%` `**` |
| Comparaison | `==` `!=` `<` `>` `<=` `>=` |
| Logique | `&&` `\|\|` `!` |
| Bit à bit | `&` `\|` `^` `<<` `>>` `~` |
| Affectation | `=` `+=` `-=` `*=` `/=` `%=` `&=` `\|=` `^=` `<<=` `>>=` |
| Intervalle | `..` `..=` |
| Pipeline (*Pipe*) | `\|>` |
| Flèche | `->` `=>` |
| Spécification | `implies` `<->` |
| Optionnel | `?.` `??` `?` |
| Chemin / membre | `.` |

Verum utilise `.` de manière uniforme pour les chemins de modules, les
éléments associés, les constructeurs de variantes, l’accès aux champs et
les appels de méthodes — jamais `::`.

Opérateurs spéciaux ayant un comportement proche des mots-clés :

- `is` — test de motif et de type (`value is Some(x)`, `x is Int`, `value is not None`).
- `as` — conversion de type / transtypage (`x as Int`, `x as &T`).
- `in` — test d’appartenance (`k in keys`) et itération de boucle/quantificateur.
- `.await` — attente de futur (`fut.await`).

## Éléments de premier niveau {#top-level-items}

Un fichier (module) est une séquence d’éléments. Un **élément (`item`)** est
l’une des formes suivantes :

```verum
mount core.io;                                           // importation (module stdlib)
public type Color is Red | Green | Blue;                 // définition de type
public const MAX: Int = 1024;                            // constante
public static mut LOG_LEVEL: Int = 0;                    // statique mutable
module net { /* module imbriqué */ }                     // sous-module
fn main() { /* … */ }                                    // fonction
implement Display for Color { /* … */ }                  // implémentation de protocole
context Database { /* … */ }                             // définition de contexte
layer AppLayer { provide Database = Pool.new(); }        // couche de contexte
type Serializable is protocol { /* … */ };               // protocole (en tant que genre de type)
extern "C" { fn c_fn(x: Int) -> Int; }                   // bloc FFI extern
ffi OpenSSL extends Crypto { /* … */ }                   // frontière FFI
pattern Even(n: Int) -> Bool = n % 2 == 0;               // motif actif
meta fn derive_eq<T>() -> TokenStream { /* … */ }        // méta-fonction
theorem add_comm(a: Int, b: Int) -> Bool
    ensures a + b == b + a
{ proof by auto }                                        // théorème
@framework(lurie_htt, "HTT 6.1.0.6")
axiom infinity_topos_presentable<E: InfinityTopos>(e: E) -> Bool
    ensures e.is_presentable();                          // axiome de cadre
@verify(formal) fn critical() { /* … */ }                // élément avec attribut
```

### Visibilité {#visibility}

`public` est le modificateur de visibilité canonique (`pub` est aussi
accepté comme raccourci équivalent). Le vérificateur d’accès aux modules
distingue ces formes lorsqu’une déclaration l’atteint :

- `public` — visible depuis n’importe quel module.
- `public(cog)` — visible au sein du même cog.
- `public(super)` — visible uniquement depuis le module parent immédiat.
- `public(in path)` — visible au sein du module nommé et de son sous-arbre.
- *(aucun)* ou `private` — privé au module de définition.
- `internal` et `protected` — limités au module de définition par le
  vérificateur actuel. `internal` n’est pas un alias de `public(cog)` ;
  `protected` n’accorde pas l’accès aux types qui implémentent ni aux
  sous-modules.

Les importations source peuvent rejeter les déclarations restreintes
avant l’application de ces règles, et certains chemins de chargement de
projet ne préservent pas leurs restrictions. Voir
**[Modules → Visibilité](/fr/docs/language/modules#visibility)** pour
les limitations d’importation et d’accès qualifié.

### Attributs sur les éléments {#attributes-on-items}

Les éléments peuvent être préfixés par un ou plusieurs attributs `@` :

```verum
@derive(Clone, Eq)
@repr(C)
public type Point is { x: Float, y: Float };

@verify(formal)
fn transfer(from: &mut Account, to: &mut Account, amount: Money)
    requires amount > 0, from.balance >= amount
    ensures  to.balance - old(to.balance) == amount
{
    from.balance -= amount;
    to.balance   += amount;
}
```

Voir **[Attributs](/fr/docs/language/attributes)** et
**[Registre des attributs](/fr/docs/reference/attribute-registry)**.

## Orienté expressions {#expression-oriented}

Presque tout est une expression. `if`, `match`, `{}`, `loop` et les
constructions de flux de contrôle produisent tous des valeurs.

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

Un bloc `{ s1; s2; expr }` retourne `expr`. Un `;` final convertit `expr`
en une instruction dont la valeur est `()`.

```verum
fn two() -> Int { 1 + 1 }       // retourne 2
fn unit() -> ()  { 1 + 1; }     // retourne ()
```

### Expressions divergentes {#divergent-expressions}

Les expressions qui ne retournent jamais ont le type `!` (jamais). Le
compilateur traite toute expression qui les suit comme inaccessible.

```verum
fn choose(x: Int) -> Int {
    if x < 0 { panic("negative") }     // panic : !
    else     { x }
}
```

`panic`, `unreachable`, `unimplemented`, `todo`, `return`, `break`,
`continue` et `throw` sont divergentes.

## Instructions {#statements}

```verum
let x = 42;                        // liaison
let (a, b) = pair;                 // liaison avec déstructuration
let mut counter = 0;               // liaison mutable
let Some(user) = find(id) else {   // `let else` — diverge en cas d’échec du motif
    return not_found();
};
counter += 1;                      // affectation
(a, b) = (b, a);                   // affectation avec déstructuration
defer cleanup();                   // s’exécute toujours à la sortie de portée
errdefer log_error();              // s’exécute uniquement en sortie sur erreur
provide Clock = SystemClock.new(); // fourniture de contexte
foo();                             // instruction d’expression
```

Les instructions se terminent par `;`, sauf les expressions de type bloc
en position d’instruction (`if`, `match`, `loop`, `{}`), qui se
terminent automatiquement.

### Positions des motifs {#pattern-positions}

Les motifs apparaissent dans :

- les branches `match`
- les liaisons `let`
- les paramètres de fonction
- les gardes `if let` / `while let`
- les liaisons de boucle `for`
- `let else` (réfutable)
- les cibles d’affectation avec déstructuration

```verum
for User { id, name, email: _ } in users { ... }
if let Maybe.Some(x) = opt && x > 0 { ... }
while let Maybe.Some(line) = reader.next() { ... }
```

Voir **[Motifs](/fr/docs/language/patterns)** pour la grammaire complète.

## Fins de ligne et points-virgules {#line-endings-and-semicolons}

Les points-virgules séparent les instructions. La dernière expression
d’un bloc constitue sa valeur et n’est **pas** suivie de `;`. Ajouter un
`;` la transforme en instruction s’évaluant à `()`.

```verum
fn two() -> Int { 1 + 1 }          // retourne 2
fn unit() -> ()  { 1 + 1; }        // retourne ()
```

Les fins de ligne ne sont pas significatives — un programme Verum est
insensible au fait que les instructions s’étendent sur une seule ligne
ou sur plusieurs.

## Chemins {#paths}

Un **chemin** est une séquence d’identificateurs séparés par des points
qui nomme un élément :

| Chemin | Rôle |
|--------|------|
| `core.io.print` | Fonction de la bibliothèque standard |
| `core.collections.Map` | Type de la bibliothèque standard |
| `core.math.frameworks.lurie_htt.infinity_topos_characterization` | Axiome de cadre |
| `self.field` | Instance courante ou module courant |
| `super.function` | Élément du module parent |
| `cog.types.User` | Élément à la racine du cog courant |

Racines :

- `core` — la racine de la bibliothèque standard fournie avec chaque
  installation de Verum (`core.io`, `core.collections`, `core.math`,
  `core.async`, `core.net`, `core.security`, …).
- `cog` — la racine du cog (paquet) courant.
- `self` — le module courant.
- `super` — le module parent.

## Génériques et arguments de type {#generics-and-type-arguments}

Les paramètres de type s’écrivent entre chevrons après le nom de
l’élément :

```verum
fn identity<T>(x: T) -> T { x }

type Pair<A, B> is (A, B);

implement<T: Ord> SortedList for List<T> { ... }
```

L’invocation avec des types explicites utilise les mêmes chevrons — à la
fois en position de type et comme arguments de type au site d’appel :

```verum
let xs: List<Int> = List.new();
let xs = List.new<Int>();
let n  = identity<Text>("hi");
```

Verum n’a **pas de turbofish à la Rust** : `::<T>` n’est pas une syntaxe
Verum valide dans la [référence de la grammaire](/fr/docs/reference/grammar-ebnf).
L’analyseur lève l’ambiguïté entre `foo<T>(args)` et `foo < T` par
simple prélecture (*lookahead*).

## Clauses de contexte `using` {#using-context-clauses}

La clause `using [...]` déclare les dépendances d’exécution (contextes)
et apparaît canoniquement après le type de retour d’une fonction ou d’un
type de fonction :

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

La syntaxe complète prend en charge les spécifications de contexte
**négatives**, **conditionnelles**, **transformées** et **aliasées** :

```verum
fn pure_calc() using [!IO, !Random, !State<_>]       // négatif — ne doit pas utiliser
fn maybe_track() using [Analytics if cfg.prod]       // conditionnel
fn tx() using [Database.transactional()]             // transformé
fn dual() using [Database as primary,                // aliasé
                 Database as replica]
```

:::note{title="Grammaire de transformation de contexte vs transformateurs fournis"}
La forme de contexte transformé s’analyse via
`transformed_context = context_path, context_transform, { ... }` avec
`context_transform = '.', identifier, ['(', [transform_args], ')']` dans
la grammaire. La position de transformation accepte n’importe quel
identificateur ; des noms tels que `transactional()` et `scoped()`
illustrent la forme grammaticale et ne sont pas des transformateurs
intégrés fournis dans `core/`.
:::

Voir **[Système de contextes](/fr/docs/language/context-system)** pour
plus de détails.

## Clauses `where` et contrats {#where-clauses-and-contracts}

```verum
fn sort<T>(xs: &mut List<T>) where T: Ord { ... }

fn process<T, U>(xs: &List<T>) -> List<U>
    where T: Clone + Debug,
          U: From<T>,
          type U.Item: Display
{ ... }

@verify(formal)
fn transfer(from: &mut Account, to: &mut Account, amount: Money)
    requires amount > 0, from.balance >= amount
    ensures  to.balance == old(to.balance) + amount
    ensures  from.balance == old(from.balance) - amount
{ ... }

fn abs(x: Int) -> Int where ensures result >= 0 {
    if x >= 0 { x } else { -x }
}
```

Les contraintes de signature et les clauses de contrat suivent quatre
formes distinctes :

- **`where T: Bound`** / **`where type U.Item: Bound`** — contraintes sur
  les génériques et les types associés.
- **`where meta ...`** — invariants à la compilation portant sur des
  méta-paramètres génériques.
- **`requires` / `ensures` / `decreases` nus** — clauses de contrat sur
  les signatures de fonctions et de théorèmes. Tant les expressions
  séparées par des virgules (`requires a > 0, b > 0` /
  `ensures result >= a, result >= b`) que les clauses répétées sur des
  lignes distinctes sont analysées et forment la conjonction de leurs
  prédicats. `decreases m, n` déclare une mesure de terminaison
  lexicographique.
- **`where ensures ...`** — raccourci compact de postcondition
  (`where ensures result >= 0`, ou séparé par des virgules
  `where ensures p1, ensures p2`), pratique sur les signatures d’une
  seule ligne. Les préconditions utilisent toujours `requires` nu
  (`where requires` ne s’analyse pas).

Toute clause de contrat peut être préfixée par `@ghost` pour des
spécifications réservées aux preuves et effacées à l’exécution, et les
littéraux de contrat `contract#"..."` / `contract#"""..."""` sont
également acceptés. Voir
**[Vérification → Contrats](/fr/docs/verification/contracts)** pour la
sémantique complète des contrats.

## Annotations et raffinements {#annotations-and-refinements}

Les types et les fonctions peuvent porter des raffinements (prédicats qui
doivent être satisfaits) :

```verum
type Probability is Float { 0.0 <= self && self <= 1.0 };

fn safe_divide(a: Int, b: Int { self != 0 }) -> Int { a / b }
```

Voir **[Types de raffinement](/fr/docs/language/refinement-types)**.

## Affectations {#assignments}

L’affectation avec déstructuration réutilise la grammaire des motifs.
Voir **[Déstructuration](/fr/docs/language/destructuring)** pour la
matrice complète des formes.

```verum
(a, b) = (b, a);
[first, ..rest] = items;
Point { x, y, .. } = origin();
(x, y) += (dx, dy);
```

## Ce que cette page omet {#what-this-page-omits}

De nombreuses fonctionnalités disposent de leurs propres pages dédiées.
Cette page couvre la surface **structurelle** — la forme de la grammaire
et les règles des terminaux. Sémantique et détails :

- Types : **[Types](/fr/docs/language/types)**
- Fonctions : **[Fonctions](/fr/docs/language/functions)**
- Motifs : **[Motifs](/fr/docs/language/patterns)**
- Mémoire : **[Modèle mémoire](/fr/docs/language/memory-model)** et **[Références](/fr/docs/language/references)**
- Asynchronisme : **[Asynchronisme et concurrence](/fr/docs/language/async-concurrency)**
- Contextes : **[Système de contextes](/fr/docs/language/context-system)**
- Preuves : **[DSL de preuve](/fr/docs/language/proof-dsl)**

## Voir aussi {#see-also}

- **[Modèle mental et pierre de Rosette](/fr/docs/getting-started/mental-model)** — carte syntaxique rapide depuis Rust, TypeScript, Go et C++.
- **[Grammaire (EBNF)](/fr/docs/reference/grammar-ebnf)** — grammaire normative.
- **[Mots-clés](/fr/docs/reference/keywords)** — liste complète des mots-clés.
- **[Opérateurs](/fr/docs/reference/operators)** — table de précédence.
- **[Littéraux étiquetés](/fr/docs/language/tagged-literals)** — registre des étiquettes.
