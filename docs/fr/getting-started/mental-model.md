---
sidebar_position: 3
title: "Modèle mental et pierre de Rosette"
description: "Pour les développeurs venant de Rust, TypeScript, Go ou C++ — correspondance syntaxique côte à côte et les cinq changements de paradigme fondamentaux de Verum."
locale: "fr"
canonicalId: "getting-started/mental-model"
canonicalSha256: "832cc84ad849ebd6"
slug: "/fr/docs/getting-started/mental-model"
---

# Modèle mental et pierre de Rosette {#mental-model-rosetta-stone}

Si vous écrivez déjà du Rust, du TypeScript, du Go ou du C++, vous connaissez
presque tout du flux de contrôle et de la modélisation des données de Verum.
Le moyen le plus rapide de devenir productif consiste à établir une
correspondance de la syntaxe de surface en une fois et à comprendre cinq
endroits où Verum fait délibérément un compromis de conception différent.

## Démarrage rapide {#quick-start}

Découvrez la syntaxe unifiée `type ... is` de Verum (nouveau type,
enregistrement, type somme), les collections sémantiques (`List`, `Text`), le
test de motif `is` et l’interpolation `f"..."` dans un même programme
exécutable :

```verum
type UserId is (Int);

type Account is {
    id: UserId,
    name: Text,
    roles: List<Text>,
};

type Access is Granted | Denied(Text);

fn check_admin(a: &Account) -> Access {
    if a.roles.contains(&"admin") {
        Access.Granted
    } else {
        Access.Denied(f"{a.name} lacks admin role")
    }
}

fn main() {
    let acct = Account {
        id: UserId(101),
        name: "Ada",
        roles: List.from(["admin", "reviewer"]),
    };
    assert(check_admin(&acct) is Access.Granted);
    print(f"mental-model ok: id={acct.id.0}, name={acct.name}");
}
```

## Pierre de Rosette syntaxique côte à côte {#side-by-side-syntax-rosetta-stone}

Verum utilise **une seule forme unifiée `type ... is`** pour les
enregistrements, les types somme, les nouveaux types, les types de
raffinement et les protocoles, des **noms sémantiques** pour les collections
fondamentales (`List`, `Map`, `Text`), **aucune macro suffixée par `!`** et
des **constructions de compilation préfixées par `@`**.

| Concept | Rust | TypeScript | Go | Verum |
|---------|------|------------|----|-------|
| Enregistrement / struct | `struct Point { x: f64, y: f64 }` | `type Point = { x: number; y: number }` | `type Point struct { X, Y float64 }` | `type Point is { x: Float, y: Float };` |
| Type somme / union marquée | `enum Opt<T> { None, Some(T) }` | `type Opt<T> = { tag: "none" } \| { tag: "some"; v: T }` | struct / interface marquée | `type Opt<T> is None \| Some(T);` |
| Protocole / trait / interface | `trait Show { fn show(&self) -> String; }` | `interface Show { show(): string }` | `type Show interface { Show() string }` | `type Show is protocol { fn show(&self) -> Text; };` |
| Bloc d’implémentation | `impl Show for Point { ... }` | `class Point implements Show { ... }` | récepteur implicite `func (p Point) Show() string` | `implement Show for Point { ... }` |
| Génériques et bornes | `fn dup<T: Clone>(x: &T) -> T` | `function dup<T extends Cloneable>(x: T): T` | `func Dup[T any](x T) T` | `fn dup<T: Clone>(x: &T) -> T` |
| Listes, tables associatives et texte | `Vec<T>`, `HashMap<K, V>`, `String` | `T[]`, `Map<K, V>`, `string` | `[]T`, `map[K]V`, `string` | `List<T>`, `Map<K, V>`, `Text` |
| Allocation sur le tas | `Box::new(x)` | GC automatique | GC automatique / `&T{}` | `Heap.new(x)` |
| Interpolation de chaînes | `format!("x={x}")` | `` `x=${x}` `` | `fmt.Sprintf("x=%v", x)` | `f"x={x}"` |
| Valeurs optionnelles et faillibles | `Option<T>`, `Result<T, E>` | `T \| null`, exceptions | `(*T, bool)`, `(T, error)` | `Maybe<T>`, `Result<T, E>` |
| Imports et racine de paquet | `use foo::bar::Baz;`, `crate::...` | `import { Baz } from "./foo/bar"` | `import "foo/bar"` | `mount foo.bar.Baz;`, `cog....` |
| Visibilité | `pub fn`, `pub(crate)` | `export function` | `Exported` avec majuscule | `public fn`, `public(cog)` |
| Attributs de compilation | `#[derive(Clone, Eq)]`, `#[cfg(...)]` | décorateurs / plugins de build | balises de struct / `//go:build` | `@derive(Clone, Eq)`, `@cfg(...)` |
| Affichage et assertions | `println!("{x}")`, `assert_eq!(a, b)` | `console.log(x)`, `assert.strictEqual(a, b)` | `fmt.Println(x)`, `t.Fatalf(...)` | `print(f"{x}")`, `assert_eq(a, b)` |

:::tip{title="Si vous venez du C++"}
Associez `struct` et `std::variant` à `type ... is`, `std::vector` / `std::unordered_map` / `std::string` à `List<T>` / `Map<K, V>` / `Text`, `std::unique_ptr<T>` à `Heap<T>`, et les `concept` C++20 aux `protocol`. Le nettoyage en sortie de portée utilise les instructions explicites `defer` et `errdefer` ; les références sûres utilisent par défaut `&T` vérifié par génération, tandis que les pointeurs bruts (`*const T`, `*mut T`) restent disponibles dans les blocs `unsafe` sous le profil `systems`.
:::

## Les cinq changements de paradigme {#the-five-paradigm-shifts}

### 1. Copie par défaut, `affine` et `linear` sur option {#1-copy-by-default-opt-in-affine-and-linear}

Les valeurs ordinaires en Verum sont **sans restriction** — faire circuler un
enregistrement ou un nombre ne déclenche pas de batailles avec le vérificateur
d’emprunts dès le premier jour. Lorsqu’un type modélise une véritable ressource
à usage unique telle qu’un descripteur de fichier, un verrou, un socket ou une
transaction de base de données, activez des règles sous-structurelles directement
sur la déclaration `type` :

```verum
type Point is { x: Float, y: Float };          // sans restriction : copie et utilisation libres
type affine FileHandle is { fd: Int };         // au plus une fois : déplacement seul, destruction autorisée
type linear Transaction is { tx_id: Int };     // exactement une fois : doit être consommée
```

- **`affine`** empêche toute duplication accidentelle (comme les types
  move-only de Rust) tout en permettant à une valeur d’être détruite.
- **`linear`** va un cran plus loin : le compilateur rejette tout chemin de
  contrôle qui détruit la valeur sans la passer à une fonction consommatrice
  telle que `commit(tx)` ou `rollback(tx)`.
- La linéarité se propage automatiquement à travers les enregistrements et
  types somme englobants, et l’emprunt (`&handle`) ne consomme jamais le
  propriétaire.

Consultez [Types linéaires et affines](/fr/docs/language/linearity) et
[Modèle mémoire](/fr/docs/language/memory-model).

### 2. Références à trois niveaux (`&T` → `&checked T` → `&unsafe T`) {#2-three-tier-references-t-checked-t-unsafe-t}

La sûreté mémoire en Verum repose sur **CBGR (références générationnelles à
capacités)** plutôt que sur des annotations de durée de vie obligatoires sur
chaque signature. Vous choisissez le niveau de vérification porté par chaque
référence :

| Niveau | Syntaxe | Surcoût cible | Comment la sûreté est établie |
|--------|---------|---------------|-------------------------------|
| Niveau 0 (par défaut) | `&T`, `&mut T` | `< 15 ns` | Vérification de génération au déréférencement ; aucune annotation de durée de vie requise. |
| Niveau 1 | `&checked T` | `0 ns` | L’analyse d’échappement prouve statiquement que le référent survit à la référence. |
| Niveau 2 | `&unsafe T` | `0 ns` | Preuve de sûreté manuelle requise dans du code `unsafe` (profil `systems`). |

Écrivez d’abord des `&T` ordinaires. Lorsque le profilage identifie une boucle
interne critique, promouvez les références prouvées vers `&checked T` sans
réécrire vos structures de données autour de paramètres de durée de vie, et
réservez `&unsafe T` aux frontières bas niveau FFI ou d’allocateur.

Consultez [Références et CBGR](/fr/docs/language/references) et
[Fonctionnement interne de CBGR](/fr/docs/architecture/cbgr-internals).

### 3. Contextes (`using [...]`) et propriétés computationnelles {#3-contexts-using-vs-computational-properties}

Verum sépare l’**injection de dépendances à l’exécution** du **suivi des effets
de bord à la compilation** en deux mécanismes distincts :

| Mécanisme | Syntaxe | Ce qu’il suit | Phase |
|-----------|---------|---------------|-------|
| **Système de contextes** | `context`, `provide`, `using [...]` | Dépendances d’exécution interchangeables (`Database`, `Logger`, `Clock`, `FileSystem`, services personnalisés) | Exécution (DI explicite) |
| **Propriétés computationnelles** | Inférées automatiquement (`Pure`, `IO`, `Async`, `Fallible`, `Mutates`) | Effets de bord observés dans le corps d’une fonction et ses appelés | Compilation (coût d’exécution `0 ns`) |

```verum
context Logger {
    fn info(msg: Text);
}

fn process_order(id: Int) using [Logger] {
    Logger.info(f"processing order {id}");
}
```

L’appelant fournit l’implémentation concrète via `provide` (par exemple, un
véritable journaliseur structuré en production ou un espion en mémoire dans un
test unitaire). Les primitives intégrées du compilateur comme `print`, `assert`
et `panic` ne nécessitent pas de clause `using [...]`.

:::info{title="Pourquoi Verum n’a pas d’effets algébriques"}
Verum ne possède délibérément **pas** d’effets algébriques ni de
continuations délimitées reprenables, et ne désigne jamais les propriétés
computationnelles comme des « effets ». Séparer l’injection de dépendances
explicite à l’exécution (`using [...]`) des propriétés computationnelles
inférées garde les piles d’appels prévisibles pour la génération de code AOT
natif, élimine les transferts de contrôle non locaux cachés et donne aux
équipes un modèle mental direct : `using [...]` liste *quels services doivent
être fournis*, tandis que les propriétés computationnelles décrivent *ce que
fait la fonction*.
:::

Consultez [Système de contextes](/fr/docs/language/context-system).

### 4. Vérification graduelle (`check` → `verify` → `run --tier`) {#4-gradual-verification-check-verify-run-tier}

La vérification en Verum est activable par type et par fonction. Vous n’avez
pas besoin de preuves formelles pour commencer à livrer du code :

1. **Vérifiez les types rapidement (`verum check`)** — itérez avec des
   enregistrements, types somme et protocoles ordinaires.
2. **Ajoutez des types de raffinement et des contrats (`verum verify`)** —
   contraignez les invariants du domaine avec des raffinements `{ self > 0 }`
   ou des clauses `requires` / `ensures` et déchargez-les via le pipeline
   SMT de Verum là où la correction importe.
3. **Choisissez votre niveau d’exécution (`verum run --tier`)** — exécutez
   immédiatement sur l’interpréteur de bytecode VBC (Verum Bytecode) (Niveau 0)
   ou compilez en code machine natif via LLVM AOT (Niveau 1) :

```bash
verum check app.vr                     # vérification rapide des types
verum verify app.vr                    # décharge des raffinements et contrats via SMT
verum run --tier interpret app.vr      # Niveau 0 : interpréteur VBC (raccourci : --interp)
verum run --tier aot app.vr            # Niveau 1 : binaire natif LLVM (raccourci : --aot)
```

Commencez avec les vérifications à l’exécution dans le profil `application`,
promouvez les modules critiques vers `@verify(static)` ou `@verify(formal)`,
et ne montez vers `@verify(certified)` que pour les frontières qui justifient
des certificats de preuve.

Consultez [Vérification graduelle](/fr/docs/verification/gradual-verification) et
[Niveaux d’exécution](/fr/docs/architecture/runtime-tiers).

### 5. Le piège des 54 mots-clés non liables {#5-the-54-unbindable-keywords-gotcha}

La spécification du langage Verum ne réserve que **3 mots-clés fondamentaux**
(`let`, `fn`, `is`), en gardant la majeure partie du vocabulaire grammatical
contextuelle. En pratique, cependant, l’analyseur syntaxique rejette
actuellement **54** jetons de mots-clés en position de liaison de variable.

Lier des mots anglais courants tels que `view`, `checked`, `match`, `in`,
`as`, `async`, `move`, `with`, `type`, `try`, `defer`, `static`, `const`,
`unsafe`, `public`, `private`, `mount`, `extern`, `unknown`, `typeof`,
`affine`, `linear`, `tensor`, `throws`, `finally`, ou des mots de contrôle de
flux (`if`, `else`, `for`, `while`, `loop`, `break`, `continue`, `return`)
produit `error<E071>` :

```verum
let view = get_slice();       // error<E071>: 'view' is a reserved keyword
let checked = validate(x);    // error<E071>: 'checked' is a reserved keyword

let slice_view = get_slice(); // OK
let is_checked = validate(x); // OK
```

De plus, `mut`, `ref`, `self`, `Self`, `true` et `false` ne peuvent pas être
utilisés comme noms de variables. Chaque fois que vous rencontrez `E071`,
renommez la liaison avec un nom plus précis ou ajoutez un tiret bas final
(`view_`).

Consultez [Référence des mots-clés](/fr/docs/reference/keywords) pour la
classification grammaticale complète et
[Diagnostics](/fr/docs/reference/diagnostics) pour les explications d’erreurs.

## Pour aller plus loin {#where-to-go-next}

- **[Votre première heure](/fr/docs/getting-started/first-hour)** — ouvrir
  Verum Studio, exécuter un programme et un script, et vérifier un contrat
  borné de bout en bout.
- **[Hello, World](/fr/docs/getting-started/hello-world)** — échafauder un
  projet avec `verum new`, prouver un type de raffinement et exécuter des
  tests.
- **[Tour du langage](/fr/docs/getting-started/tour)** — passer en revue
  types, protocoles, contextes, concurrence, vérification et métaprogrammation.
- **Guides de migration depuis d’autres langages :**
  - [Migrer depuis Rust](/fr/docs/migrating/from-rust)
  - [Migrer depuis TypeScript](/fr/docs/migrating/from-typescript)
  - [Migrer depuis Go](/fr/docs/migrating/from-go)
- **[Vue d’ensemble de la bibliothèque standard](/fr/docs/stdlib/overview)** —
  explorer les collections, les entrées/sorties, le réseau, la concurrence et
  les modules de vérification.
