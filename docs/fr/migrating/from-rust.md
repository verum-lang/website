---
sidebar_position: 1
title: Depuis Rust
description: Correspondance concept par concept pour les développeurs Rust passant à Verum.
locale: "fr"
canonicalId: "migrating/from-rust"
canonicalSha256: "454af4de3c83c604"
slug: "/fr/docs/migrating/from-rust"
---

# Migrer depuis Rust {#migrating-from-rust}

Verum sera familier aux développeurs Rust. La table de correspondance ci-dessous
vous permet d'écrire du code rapidement ; les subtilités sont signalées dans
**Différences**.

:::tip{title="Les 5 premières erreurs de compilation que rencontrent les développeurs Rust"}
1. **Littéral de chaîne vers `&Text` (`E400`) :** `"hello"` possède le type possédé `Text` ; passez `&"hello"` lorsqu'une fonction attend `&Text`.
2. **Macros Rust avec `!` :** il n'existe pas de syntaxe de macro en `!` — écrivez `print(...)`, `assert(...)`, `assert_eq(a, b)`, `panic(...)`, `f"x={x}"` et `@derive(...)`.
3. **Mots courts réservés / non liables (`E071`) :** `view`, `checked`, `match`, `is`, `ref`, `move` ne peuvent pas être utilisés comme noms de variables.
4. **Les chemins utilisent `.` et non `::` :** écrivez `Maybe.Some(x)`, `Result.Ok(v)`, `mount core.base.env;` (jamais `::` dans du code Verum).
5. **Contrats non vérifiés sous `verum check` :** `verum check` n'effectue que la vérification de types ; exécutez `verum verify` pour invoquer le solveur SMT sur `requires`/`ensures`/les raffinements.
:::

## Démarrage rapide {#quick-start}

Exécutez ce court exemple pour découvrir les équivalents directs en Verum de `struct`, `impl`, `Vec`, `String` et `Option` de Rust :

```verum
/// Idiomatic Verum side-by-side with Rust habits: `type ... is`, `List`, `Text`, `Maybe`, `implement`.
type Metric is {
    name: Text,
    samples: List<Int>,
};

implement Metric {
    fn total(&self) -> Int {
        let mut acc = 0;
        for v in &self.samples {
            acc = acc + *v;
        }
        acc
    }

    fn first(&self) -> Maybe<Int> {
        if self.samples.is_empty() { Maybe.None } else { Maybe.Some(self.samples[0]) }
    }
}

fn main() {
    let m = Metric { name: "latency_ms", samples: [12, 18, 15] };
    assert_eq(m.total(), 45);
    assert_eq(m.first(), Maybe.Some(12));
    print(f"{m.name}: total={m.total()}");
}
```

## Référence rapide {#quick-reference}

| Rust | Verum |
|---|---|
| `struct Foo { x: i32 }` | `type Foo is { x: Int };` |
| `enum Foo { A, B(i32) }` | `type Foo is A \| B(Int);` |
| `trait Foo { ... }` | `type Foo is protocol { ... };` |
| `impl Foo for Bar { ... }` | `implement Foo for Bar { ... }` |
| `impl Bar { fn new() -> Self { ... } }` | `implement Bar { fn new() -> Bar { ... } }` |
| `fn foo() -> Option<i32>` | `fn foo() -> Maybe<Int>` |
| `Option<T>::Some(x)`, `None` | `Maybe.Some(x)`, `Maybe.None` |
| `Result<T, E>` | `Result<T, E>` (identique) |
| `Box<T>` | `Heap<T>` |
| `Arc<T>` | `Shared<T>` |
| `Rc<T>` | `Shared<T>` (comptage de références atomique ; pas de `Rc` non atomique distinct) |
| `Vec<T>` | `List<T>` |
| `String`, `&str` | `Text`, `&Text` |
| `HashMap<K, V>` | `Map<K, V>` |
| `HashSet<T>` | `Set<T>` |
| `BTreeMap<K, V>` | `BTreeMap<K, V>` |
| `VecDeque<T>` | `Deque<T>` |
| `BinaryHeap<T>` | `BinaryHeap<T>` |
| `#[derive(Clone)]` | `@derive(Clone)` |
| `#[cfg(feature = "x")]` | `@cfg(feature = "x")` |
| `#[inline]`, `#[cold]` | `@inline`, `@cold` |
| `println!("{x}")` | `print(f"{x}")` — fonction + littéral de formatage |
| `format!("x = {}", x)` | `f"x = {x}"` — littéral, sans macro |
| `panic!("msg")` | `panic("msg")` |
| `assert!(cond)` | `assert(cond)` |
| `assert_eq!(a, b)` | `assert_eq(a, b)` |
| `matches!(x, P)` | `x is P` — opérateur, sans macro |
| `vec![1, 2, 3]` | `[1, 2, 3]` |
| `let _ = expr;` | `let _ = expr;` (identique) |
| opérateur `?` | opérateur `?` (identique) |
| `async fn f() -> T` | `async fn f() -> T` (identique) |
| `.await` | `.await` (identique) |
| `use std::collections::*;` | `mount core.collections.*;` |
| `mod foo;` | `module foo;` (sous-module ; la forme pointée `module a.b;` déclare le chemin de module du fichier courant) |
| `pub`, `pub(crate)`, `pub(super)` | `public` (`pub` est un synonyme accepté), `public(cog)`, `public(super)` |
| (aucun équivalent) | `public(in path)` — restreint à un sous-arbre nommé |
| (aucun équivalent) | `protected` — limité au module de définition par le vérificateur d'accès |
| `unsafe { ... }` | `unsafe { ... }` (identique) |
| `&T` | `&T` (mais vérifié par CBGR) |
| `&'a T` | `&T` — CBGR vérifie le déréférencement ; `'a` est analysé puis ignoré |
| (aucun équivalent) | `&checked T` — référence à coût nul prouvée sûre |
| (aucun équivalent) | `&unsafe T` — référence non vérifiée à coût nul |
| `*const T`, `*mut T` | `*const T`, `*mut T` (identique) |

Les orthographes de visibilité n'impliquent pas des règles d'accès identiques à celles de Rust.
`public(super)` (`pub(super)`) donne accès uniquement au module parent immédiat. `internal`
est distinct de `public(cog)` et reste limité au module de définition ;
`protected` n'accorde pas d'accès aux types implémenteurs ni aux sous-modules lors du
contrôle d'accès. Les chemins d'importation des sources et de chargement de projet diffèrent également
dans la manière dont ils préservent les déclarations restreintes. Consultez
[Modules → visibilité](/fr/docs/language/modules#visibility) avant de vous fier à
ces modificateurs comme frontière d'importation.

---

## Propriété et emprunt {#ownership-borrowing}

Même modèle fondamental. Différences :

**Aucune annotation de durée de vie dans les signatures.** La vérification générationnelle à l'exécution
de CBGR absorbe ce que l'analyse des durées de vie de Rust suivait statiquement.
La syntaxe reste acceptée — `fn f<'a>(x: &'a T)` est analysé — mais une
annotation de durée de vie est ignorée et ne contraint rien, ce n'est donc pas
une échappatoire pour un cas que CBGR ne peut pas exprimer. Utilisez `&checked T` lorsque
vous voulez que le compilateur refuse du code qui nécessiterait une vérification à l'exécution.

**Trois niveaux de référence.** `&T` est vérifié par CBGR (budget de conception < 15 ns,
généralement quelques nanosecondes à un chiffre par déréférencement — une seule
comparaison génération+époque locale en ligne de cache). L'analyse d'échappement
promeut la plupart des `&T` en `&checked T` (coût nul) à la compilation. Utilisez
`&checked T` **explicitement** lorsque vous voulez que le compilateur refuse du
code qui imposerait sinon une vérification à l'exécution. `&unsafe T` est destiné
à la FFI et aux primitives.

**Finies les « batailles contre le borrow checker ».** La plupart de ce qu'un développeur Rust
devait restructurer pour les durées de vie, Verum l'accepte directement — pour un faible
coût à l'exécution que l'analyse d'échappement élimine souvent.

---

## Énumérations → types somme {#enums-sum-types}

```rust
// Rust
enum Shape {
    Circle { radius: f32 },
    Square { side: f32 },
    Triangle(f32, f32, f32),
}
```

```verum
// Verum
type Shape is
    | Circle   { radius: Float }
    | Square   { side:   Float }
    | Triangle (Float, Float, Float);
```

La construction s'écrit `Shape.Circle { radius: 1.0 }` (avec le point) —
les constructeurs de variantes sont qualifiés dans l'espace de noms du type.

---

## Traits → protocoles {#traits-protocols}

```rust
// Rust
trait Display {
    fn fmt(&self, f: &mut Formatter) -> fmt::Result;
}
```

```verum
// Verum
type Display is protocol {
    fn fmt(&self, f: &mut Formatter) -> FmtResult;
};
```

`trait` → `type ... is protocol`. Les types associés sont `type Item;`
(identique). Les méthodes par défaut sont fournies dans le corps du protocole.

**Extension de protocole** :

```verum
type Ord is protocol extends Eq {
    fn cmp(&self, other: &Self) -> Ordering;
};
```

**Cohérence** : même « règle de l'orphelin » qu'en Rust — au moins l'un du
protocole ou du type doit appartenir au cog fournissant l'implémentation.
Les implémentations qui se chevauchent sans `@specialize` sont des erreurs strictes
(`error<E405>`) sous la cohérence `strict` par défaut, tandis que les implémentations
orphelines sans chevauchement émettent actuellement un avertissement `[coherence]`
plutôt que de faire échouer la compilation. Traitez cet avertissement comme une
erreur à résoudre (utilisez un type enveloppe *newtype* lorsque vous reliez des
types et des protocoles étrangers).

---

## Gestion des erreurs {#error-handling}

- `Result<T, E>` — API identique (`map`, `map_err`, `and_then`,
  `or_else`, `unwrap`, `unwrap_or_else`, `?`).
- `Option<T>` → `Maybe<T>` — API identique.
- Types somme d'erreurs façon `thiserror` : implémentez `Display` (et `Debug`)
  explicitement sur votre type somme (sur le chemin de compilation ordinaire,
  les dérivations intégrées développent `Clone`, `Hash`, `PartialEq`, `Eq`,
  ainsi que `Ord`/`Default` sur les enregistrements ;
  `@derive(Debug, Display, Error)` émet actuellement `W0507`).
- `anyhow::Error` : utilisez `core.base.result.Error` (également exporté sous
  `core.base.Error` — un fourre-tout léger portant `message: Text`)
  ainsi que vos propres erreurs typées là où cela compte.

**`throws(E)`** : pour les fonctions pouvant lever un type d'erreur spécifique —
comme en Swift 6. `throw E` à l'intérieur, `?` pour propager.

**`try { } recover { } finally { }`** : gestion structurée des erreurs.
Semblable à un bloc `match` mais au niveau des instructions, avec nettoyage
garanti.

---

## Itérateurs {#iterators}

Même modèle mental. Chaque collection dispose de `.iter()`, `.iter_mut()`,
`.into_iter()`. Tous les combinateurs (`map`, `filter`, `fold`, etc.)
sont présents. Voir [stdlib → base → Iterator](/fr/docs/stdlib/base#iterator-and-adapters).

---

## Macros {#macros}

Pas de `!`. Tout passe par `@` :

```rust
// Rust
println!("hi {x}");
format!("hi {x}");
vec![1, 2, 3];
#[derive(Clone)]
struct Foo { ... }
```

```verum
// Verum
print(f"hi {x}");              // appel de fonction + littéral de formatage
let s = f"hi {x}";             // Text via littéral de formatage
let xs = [1, 2, 3];            // littéral de liste, aucune macro
@derive(Clone)
type Foo is { ... };            // attribut
```

**Écrire votre propre macro procédurale** : `meta fn` + `quote { ... }`.
Voir [métaprogrammation](/fr/docs/language/meta/overview).

---

## Asynchrone {#async}

- `async fn`, `.await`, `Future<Output = T>` — identique.
- `tokio::spawn` → `spawn`.
- `tokio::task::JoinHandle` → `JoinHandle<T>`.
- `futures::select!` → `select { ... }` — pas de macro, expression mot-clé.
- `tokio::sync::mpsc::channel` → `bounded<T>(capacity)` (ou `channel<T>()` pour un canal non borné).
- `tokio::time::sleep` → `sleep(duration).await`.
- `async_scoped` / `tokio_scoped` → `nursery { ... }` intégré — concurrence
  entièrement structurée.
- Aucune mise en boîte `Pin<Box<Future>>` pour async-trait — les protocoles prennent en charge
  les méthodes asynchrones nativement.

---

## No-std / embarqué {#no-std-embedded}

`Verum.toml` (accepte également `verum.toml`) :

```toml
[language]
profile = "systems"          # autorise unsafe + pointeurs bruts

[codegen]
tier = "aot"

[runtime]
heap_policy = "adaptive"     # ou utilisez @cfg(runtime = "embedded") dans le code
```

Au lieu de `#![no_std]`, déclarez le profil `systems` et conditionnez le code
nécessitant un allocateur avec `@cfg(runtime = "embedded")`. La bibliothèque
standard de Verum est unifiée sous `core` ; lorsque la configuration d'exécution
embarquée est active, les couches d'exécution dépendantes du système d'exploitation
sont omises et le code embarqué cible un stockage sur la pile ou via un allocateur
personnalisé.

---

## Unsafe {#unsafe}

Blocs `unsafe { ... }`, `unsafe fn`, blocs `extern "C"` — même
forme. En plus : `&unsafe T` en tant que niveau de référence explicite (vous
n'avez pas besoin d'un bloc `unsafe` pour en détenir une ; vous avez besoin d'`unsafe`
pour déréférencer).

---

## Vérification — la nouveauté {#verification-the-new-part}

C'est la raison d'être de Verum. Il n'y a pas d'équivalent en Rust.

**Types de raffinement** :

```verum
fn divide(a: Int, b: Int { self != 0 }) -> Int { a / b }
```

Le système de types rejette les appelants qui ne peuvent prouver `b != 0`. Le moteur de
vérification formelle le prouve là où il le peut ; l'analyse de flot affine les types le long du
flot de contrôle ; partout où le compilateur ne peut pas le prouver, vous obtenez un
diagnostic détaillé accompagné d'un contre-exemple.

**Contrats** :

```verum
fn sqrt(x: Float { self >= 0.0 }) -> Float
    where ensures result * result == x    // vérifié statiquement
{ ... }
```

Montez en puissance par paliers :
1. Commencez avec `@verify(runtime)` — les raffinements agissent comme des assertions.
2. Ajoutez des types de raffinement là où l'invariant compte.
3. Passez à `@verify(formal)` — le moteur de vérification formelle prouve les obligations.
4. Passez à `@verify(thorough)` pour les vérifications obligatoires d'invariants, de cadres et de terminaison, à `@verify(reliable)` pour une validation croisée indépendante à double moteur, ou à `@verify(certified)` pour des certificats de preuve exportables vérifiés par le noyau.

Voir [vérification graduelle](/fr/docs/verification/gradual-verification).

---

## Outillage {#tooling}

| Rust | Verum |
|---|---|
| `cargo new` | `verum new` |
| `cargo build` | `verum build` |
| `cargo run` | `verum run` |
| `cargo test` | `verum test` (jeu d'options compatible libtest ; voir ci-dessous) |
| `cargo bench` | `verum bench` (échantillonnage par budget temporel, lignes de base) |
| macro `proptest!` | attribut `@property fn(args)` — intégré, aucune crate |
| `cargo-llvm-cov` | `verum test --coverage` (instrumente les compteurs de fonctions ; l'exportation sur disque/`llvm-cov` n'est pas encore implémentée) |
| `cargo check` | `verum check` |
| `cargo doc` | `verum doc` |
| `cargo fmt` | `verum fmt` |
| `cargo clippy` | `verum lint` |
| `cargo publish` | `verum package publish` |
| `Cargo.toml` | `Verum.toml` (accepte également `verum.toml`) |
| `Cargo.lock` | `Verum.lock` (accepte également `verum.lock`) |
| `rustup` | inutile — `verum` est un binaire unique autonome |

---

## Tests {#testing}

La surface de test de Verum est intégrée au binaire `verum` — aucune
crate séparée `proptest`, `criterion` ou `insta` à installer
(`verum test --coverage` ajoute également une instrumentation basique des
compteurs de fonctions, bien que l'exportation sur disque/`llvm-cov` ne soit
pas encore implémentée). Le modèle mental s'apparente à libtest, avec le
test par propriétés natif :

```rust
// Rust — crates séparées
#[test]
fn add_works() { assert_eq!(1 + 2, 3); }

#[test] #[ignore] fn slow_test() { /* … */ }

#[cfg(test)]
mod tests {
    use proptest::prelude::*;
    proptest! {
        #[test]
        fn add_commutes(a in 0i64.., b in 0i64..) {
            prop_assert_eq!(a + b, b + a);
        }
    }
}
```

```verum
// Verum — intégré
@test
fn add_works() { assert_eq(1 + 2, 3); }

@test
@ignore("slow on CI")
fn slow_test() { /* … */ }

@property
fn add_commutes(a: Int { self >= 0 }, b: Int { self >= 0 }) {
    assert_eq(a + b, b + a);
}
```

Différences notables :

- **Pas de `#[cfg(test)]`** — les tests vivent sous `tests/`, jamais en ligne. La
  structure par fichier remplace le code répétitif `mod tests`.
- **Pas de bloc `proptest!`** — `@property` est un attribut ordinaire sur
  une fn ordinaire. Les types de raffinement alimentent le générateur, éliminant
  la majeure partie du code répétitif `Strategy`.
- **Base de régressions intégrée** — les graines en échec sont enregistrées dans
  `target/test/pbt-regressions.json` et rejouées en premier ; validez-la pour une
  couverture CI permanente. Aucun fichier séparé comme `proptest-regressions/`.
- **Lignes de base intégrées** — `verum bench --save-baseline main`,
  `--baseline main`, `--noise-threshold 5.0` sont fournis avec le binaire.
  Les formats de sortie couvrent `table`, `json`, `csv` et `markdown`.
- **Formats de sortie** : `--format pretty | terse | json | junit | tap | sarif`.
  Inutile de recourir à des adaptateurs `cargo2junit` ou `tap-junit`.

La référence complète se trouve dans **[Outillage → Tests](/fr/docs/tooling/testing)** ;
le guide pratique **[Tutoriels → Prise en main des tests](/fr/docs/tutorials/testing-walkthrough)**
reprend la boucle de développement pilotée par les tests qu'attend un développeur Rust.

---

## Premiers points de friction courants {#common-first-pain-points}

1. **« Pourquoi pas de durées de vie ? »** — CBGR gère la plupart des cas à l'exécution. Utilisez
   `&checked T` lorsque vous voulez que le compilateur promette un surcoût nul.
2. **« Pourquoi le constructeur utilise-t-il un point ? »** — Les variantes et fonctions
   associées sont qualifiées sous le type (`Shape.Circle { ... }`,
   `List.new()`). Cohérent entre enregistrements, types somme et protocoles.
3. **« Où est `cargo add` ? »** — `verum deps add <dep>`. Les
   verbes de dépendance vivent sous `deps` (`add` / `remove` / `update` /
   `list`) et les verbes de registre sous `package` (`publish` /
   `search` / `install`).
4. **« Comment écrire `Box<dyn Trait>` ? »** — `Heap<dyn Protocol>`.
5. **« Où sont `mem::replace` / `mem::take` ? »** — `core.base.memory.replace`
   (également `core.intrinsics.memory.replace`) remplace une valeur en place et
   renvoie la précédente ; `core.base.memory.take` remplace une valeur `Default`
   par `T.default()` et renvoie la précédente. `Maybe<T>` fournit également
   `take(&mut self) -> Maybe<T>`. (Notez que `List.take(n)` n'a aucun rapport — elle
   renvoie les `n` premiers éléments.)
6. **« Pourquoi `f"{x}"` et pas `format!("{x}")` ? »** — les chaînes formatées sont
   des littéraux, pas des macros. Le compilateur les valide.

---

## Voir aussi {#see-also}

- **[Tour d'horizon du langage](/fr/docs/getting-started/tour)** — cours accéléré de 10 minutes.
- **[Principes d'ingénierie](/fr/docs/foundations/principles)** — pourquoi Verum a fait
  des choix de conception différents.
- **[Spectre de vérification](/fr/docs/verification/gradual-verification)**
  — la fonctionnalité que Rust n'a pas.
