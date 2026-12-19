---
sidebar_position: 2
title: Mots-clés
description: Tous les mots-clés réservés et contextuels de Verum, regroupés par usage.
locale: "fr"
canonicalId: "reference/keywords"
canonicalSha256: "c6b5eaebb8c02abf"
slug: "/fr/docs/reference/keywords"
---

# Mots-clés {#keywords}

Verum distingue les mots-clés **réservés** — qui ne peuvent jamais être utilisés
comme identifiants — des mots-clés **contextuels**, qui ne jouent le rôle de
mot-clé que là où la grammaire les attend et restent des identifiants ordinaires
partout ailleurs.

## Réservés — seulement 3 {#reserved-only-3}

Ces mots ne peuvent **jamais** apparaître comme identifiants :

| Mot-clé | Usage                                                                   |
|---------|-------------------------------------------------------------------------|
| `let`   | Liaison de variable (`let x = ...`).                                    |
| `fn`    | Définition de fonction (`fn foo() { ... }`).                            |
| `is`    | Séparateur de définition de type (`type T is …`) ; test de motif.       |

L'analyseur syntaxique reconnaît ces trois jetons de manière inconditionnelle.

```verum
let let = 42;               // ERREUR DE SYNTAXE — `let` est réservé
let fn = foo;               // ERREUR DE SYNTAXE — `fn` est réservé
let is = true;              // ERREUR DE SYNTAXE — `is` est réservé

let fn_pointer = foo;       // valide — un nom qui COMMENCE par un mot-clé
let is_valid = true;        // valide, pour la même raison
```

Un mot-clé est un jeton entier. `fn_pointer` et `is_valid` sont des identifiants
ordinaires, et le compilateur les accepte.

## Contextuels — 109 {#contextual-109}

Les mots-clés contextuels ne prennent le rôle de mot-clé que lorsque la grammaire
les attend. Dans toute autre position, ce sont des identifiants ordinaires.

Par exemple, `async` n'est un mot-clé qu'immédiatement avant `fn` ou au début
d'une expression de bloc :

```verum
async fn fetch() { ... }        // mot-clé
let async = 42;                 // identifiant — valide
print(async);                   // identifiant — valide
```

Voici la liste complète des mots-clés contextuels, regroupés par usage. La
source faisant autorité est la table de jetons de l'analyseur lexical, qui
comporte 112 mots-clés `#[token("…")]`, dont trois réservés, soit 109 contextuels.
Cette page les énumère tous.

### Visibilité {#visibility}

```
pub    public    internal    protected    private
```

Utilisés au début des éléments. `private` est explicite (équivalent à l'absence
de tout modificateur de visibilité).

### Déclarations {#declarations}

```
type    module    mount    link        implement   context   protocol
extends const     static   meta        ffi         extern    pattern
using   layer
```

Chacun introduit un élément de premier niveau ou imbriqué ; reportez-vous à la
production correspondante dans la grammaire. `link` est la seconde orthographe de
`mount` — la production `mount_stmt` de la grammaire accepte les deux. `using [...]`
déclare les contextes qu'une fonction exige, et constitue le mot-clé sur lequel
repose tout le système de contextes ; `layer` regroupe des instructions `provide`
dans un ensemble nommé (`layer AppLayer { provide Ctx = expr; }`).

`volatile` est un modificateur de type pointeur plutôt qu'un mot-clé d'élément —
`*volatile UInt32`, pour le MMIO — et relève du système de types ci-dessous.

### Flux de contrôle {#control-flow}

```
if    else    match    return    for    while    loop    break    continue    in
```

`in` apparaît dans `for p in iter`, `provide X = v in { ... }` et les liaisons de
quantificateurs (`forall x in S. P`).

### Asynchrone et concurrence structurée {#async-and-structured-concurrency}

```
async    await    spawn       defer    errdefer    try
yield    throws   select      nursery  recover     finally
biased   on_cancel
```

- `biased` — marqueur sur `select` pour imposer un ordre de priorité des branches.
- `on_cancel` — gestionnaire attaché à un bloc `nursery`.

### Modificateurs de fonction {#function-modifiers}

```
pure    mut    const    unsafe    move    ref    default    cofix
```

- `cofix` — point fixe coinductif ; voir
  [language/copatterns](/fr/docs/language/copatterns).
- `default` est contextuel : une méthode marquée `default` à l'intérieur de
  `implement` peut être redéfinie par des spécialisations. Ailleurs — y compris
  comme nom de variable — c'est un identifiant ordinaire.

### Métaprogrammation {#metaprogramming}

```
meta    quote    lift    stage
```

- `quote { ... }` — quasi-citation.
- `lift(expr)` — élévation inter-étapes (*cross-stage lift*).
- `stage` — n'apparaît que dans `$(stage N){ expr }` et `quote(N){ ... }`.

### Chemins et `self` {#paths-and-self}

```
self    super    crate    Self
```

- `self` — l'instance courante (en minuscules), ou le module courant dans les
  chemins.
- `Self` — le type implémentant (avec majuscule), à l'intérieur des protocoles
  et des blocs `implement`.
- `super` — le module parent.
- `crate` — le module racine du cog.

### Contrats et vérification {#contracts-and-verification}

```
where    requires    ensures    invariant    decreases    result
```

- `requires` — précondition.
- `ensures` — postcondition ; `result` désigne la valeur de retour.
- `invariant` / `decreases` — contrats de boucle.

### DSL de preuve {#proof-dsl}

```
theorem    lemma       axiom        corollary    proof
calc       have        show         suffices     obtain
by         qed         induction    cases        contradiction
forall     exists      tactic       from         implies
assumption
```

Les noms de tactiques sont eux aussi des mots-clés, et non des identifiants :

```
auto    blast    simp    smt    ring    field    omega    trivial
```

Voir [language/proof-dsl](/fr/docs/language/proof-dsl) et
[reference/tactics](/fr/docs/reference/tactics).

### Système de types {#type-system}

```
some                  (* existentiel : some T: Protocol                              *)
dyn                   (* répartition dynamique : dyn Protocol                      *)
unknown               (* type sommet — le dual de `!`                              *)
universe              (* polymorphisme d'univers : universe u                      *)
Type                  (* sorte / type des types : Type, Type(0), Type(u)           *)
Prop                  (* univers des propositions non pertinentes pour les preuves *)
Level                 (* sorte de niveau d'univers : u: Level                      *)
max                   (* arithmétique de niveaux : max(u, v)                       *)
imax                  (* max imprédicatif pour Π dans Prop                         *)
view                  (* opérateur de vue au niveau des motifs                     *)
affine                (* modificateur de type affine : type affine Foo is …        *)
linear                (* modificateur de type linéaire : type linear Foo is …      *)
stream                (* préfixe de littéral / motif de flux                       *)
tensor                (* préfixe de littéral et type de tenseur : tensor<3, 4> Float32 *)
checked               (* référence &checked, modificateur de référence à capacité  *)
with                  (* type à capacité : T with [Read, Write]                    *)
gen                   (* préfixe d'expression génératrice                          *)
set                   (* préfixe de compréhension d'ensemble                       *)
typeof                (* type à l'exécution d'une expression                       *)
```

Consultez les pages de référence du langage suivantes pour la sémantique :

- [`affine` / `linear`](/fr/docs/language/linearity) — types à gestion de ressources.
- [`Prop` / `Type(n)` / `universe` / `Level` / `max`](/fr/docs/language/universes) — hiérarchie d'univers.
- [fonctions dépendantes](/fr/docs/language/dependent-types) — `Π` est le nom
  du type dans le noyau, pas un mot-clé : `Pi (x: A) . B` est une erreur de syntaxe.
  Une fonction dépendante s'écrit comme un `fn` ordinaire.
- [`tensor`](/fr/docs/language/tensor-types) — types et littéraux de tenseurs typés par forme.
- [polymorphisme de rangées](/fr/docs/language/row-polymorphism) — enregistrements extensibles avec `| r`.

### Valeurs {#values}

```
true    false    null
```

- `null` — l'équivalent de `Maybe.None` pour les types de pointeurs bruts ;
  utilisez `Maybe.None` dans le code sûr.

### Le type bottom {#the-bottom-type}

```
!       (* type never — utilisé en position de type : `fn diverge() -> !` *)
```

`!` est un jeton valide à la fois en position d'expression (négation / NON bit
à bit) et en position de type (type `never`). L'analyseur syntaxique distingue les
deux selon le contexte.

## Pseudo-mots-clés {#pseudo-keywords}

### `default` {#default}

Mot-clé contextuel à l'intérieur des blocs `implement` :

```verum
implement Display for T {
    default fn fmt(&self) -> Text { ... }       // `default` est un mot-clé ici
}

let default = 42;                               // `default` est un identifiant ici
```

### `self` / `Self` {#self-self}

`self` en minuscules est un paramètre de valeur ; `Self` est le type implémentant.

```verum
implement Foo for Bar {
    fn method(&self) -> Self { ... }           // Self = Bar
}
```

### `in`, `as` {#in-as}

Tous deux contextuels. `in` apparaît dans les motifs, les quantificateurs et
`provide` ; `as` apparaît dans les conversions de type, les alias et les
renommages de `mount`.

Tous deux sont des mots-clés partout, et pas seulement là où la grammaire les
attend :

```verum
let as = 5;                    // error<E071>: `as` is a reserved keyword
let in = 5;                    // error<E071>: `in` is a reserved keyword

for x in 0..10 { ... }         // `in` comme mot-clé
let y = 3.0 as Int;            // `as` comme opérateur de conversion
```

Ils figurent ici car aucune production de grammaire ne les nomme — voir
[réservés par l'analyseur lexical](#reserved-by-the-lexer) ci-dessous.

## Réservés par l'analyseur lexical {#reserved-by-the-lexer}

Vingt autres mots sont captés par l'analyseur lexical et refusés comme
identifiants, bien que les productions ci-dessus ne les nomment pas. La grammaire
les regroupe sous `lexer_only_reserved` :

`as` · `checked` · `cofix` · `coinductive` · `extern` · `false` · `in` ·
`inductive` · `inject` · `lift` · `move` · `private` · `quote` · `ref` ·
`throw` · `true` · `typeof` · `unknown` · `view` · `with`

```verum
let move = 5;               // error<E071>: `move` is a reserved keyword
let view = 5;               // error<E071>: `view` is a reserved keyword
let other = 5;              // valide
```

Dire « trois mots-clés réservés » porte donc sur la production
`reserved_keyword` de la grammaire, et non sur les noms qu'un auteur peut lier.
Vingt-trois mots sont refusés en position de liaison.

## Pourquoi si peu de mots-clés réservés ? {#why-so-few-reserved}

Seuls les trois jetons les plus fondamentaux (`let`, `fn`, `is`) sont
intégralement réservés. Tout le reste peut servir d'identifiant dans un contexte
où la grammaire ne l'attend pas. C'est un choix délibéré :
**les mots-clés croissent avec le vocabulaire du langage, mais la liberté de
nommage de l'auteur ne doit pas en pâtir.**

Vous pouvez nommer une variable `async`, `impl`, `move` ou `pattern` sans
guillemets ni syntaxe d'échappement — le compilateur lève l'ambiguïté selon la
position.

## Opérateurs ressemblant à des mots-clés {#operators-that-look-like-keywords}

Ces jetons ne sont **pas** des mots-clés — ce sont des opérateurs dont
l'orthographe ressemble à celle de mots-clés :

| Jeton            | Nature                                                  |
|------------------|---------------------------------------------------------|
| `is`             | Mot-clé réservé ; opérateur de test de motif.           |
| `as`             | Mot-clé contextuel ; opérateur de conversion de type.   |
| `.await`         | Opérateur postfixe (point + mot-clé).                   |
| `in`             | Mot-clé contextuel ; pas un opérateur.                  |

## Référence de grammaire {#grammar-reference}

La liste de mots-clés faisant autorité est la production `keyword` dans la
[référence de grammaire](/fr/docs/reference/grammar-ebnf) :

```ebnf
keyword = reserved_keyword | primary_keyword | control_flow
        | async_keywords | modifiers | ffi_keywords
        | module_keywords | additional_keywords | proof_keywords
        | lexer_only_reserved ;
```

Plus la production `token` pour les littéraux ressemblant à des mots-clés (`true`,
`false`, `null`) et la production `type` pour les mots-clés du système de types
(`Self`, `Type`, `Level`, `unknown`).

## Voir aussi {#see-also}

- **[Syntaxe](/fr/docs/language/syntax)** — comment les mots-clés apparaissent en
  contexte.
- **[Opérateurs](/fr/docs/reference/operators)** — jetons de type opérateur.
- **[Grammaire](/fr/docs/reference/grammar-ebnf)** — la grammaire complète.
