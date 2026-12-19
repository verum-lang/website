---
sidebar_position: 1
title: Depuis Rust
description: Correspondance concept par concept pour les développeurs Rust passant à Verum.
locale: "fr"
canonicalId: "migrating/from-rust"
canonicalSha256: "2b6a16819051d417"
slug: "/fr/docs/migrating/from-rust"
---

# Migrer depuis Rust {#migrating-from-rust}

Verum sera familier aux développeurs Rust. La table de correspondance ci-dessous
vous permet d'écrire du code rapidement ; les subtilités sont signalées dans
**Différences**.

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
| `Rc<T>` | `Rc<T>` (identique) |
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
| `println!("{x}")` | `print(&f"{x}")` — fonction + littéral de formatage |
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
| `use std::collections::*;` | `mount std.collections.*;` |
| `mod foo;` | `module foo;` |
| `pub`, `pub(crate)`, `pub(super)` | `public` (`pub` est un synonyme accepté), `public(cog)`, `public(super)` |
| (aucun équivalent) | `pub(in path)` — restreint à un sous-arbre nommé |
| (aucun équivalent) | `protected` — limité au module définissant par le vérificateur d'accès actuel |
| `unsafe { ... }` | `unsafe { ... }` (identique) |
| `&T` | `&T` (mais vérifié par CBGR) |
| `&'a T` | `&T` — CBGR vérifie le déréférencement ; `'a` est analysé puis ignoré |
| (aucun équivalent) | `&checked T` — référence à coût nul prouvée sûre |
| (aucun équivalent) | `&unsafe T` — référence non vérifiée à coût nul |
| `*const T`, `*mut T` | `*const T`, `*mut T` (identique) |

Les orthographes de visibilité n'impliquent pas des règles d'accès identiques à celles de Rust.
`pub(super)` donne accès uniquement au module parent immédiat. `internal`
est distinct de `pub(cog)` et reste limité au module définissant ;
`protected` n'accorde pas d'accès aux types implémenteurs ni aux sous-modules via
la vérification actuelle. Les chemins d'importation des sources et de chargement de projet diffèrent également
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

**Trois niveaux de référence.** `&T` est vérifié par CBGR (1,2–1,7 ns par
déréférencement, mesuré sur le benchmark `production_targets` — une seule
comparaison génération+époque locale en ligne de cache).
L'analyse d'échappement promeut la plupart des `&T` en `&checked T` (coût nul) à la
compilation. Utilisez `&checked T` **explicitement** lorsque vous voulez que le
compilateur refuse du code qui imposerait sinon une vérification à l'exécution.
`&unsafe T` est destiné à la FFI et aux primitives.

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
}
```

`trait` → `type ... is protocol`. Les types associés sont `type Item;`
(identique). Les méthodes par défaut sont fournies dans le corps du protocole.

**Extension de protocole** :

```verum
type Ord is protocol extends Eq {
    fn cmp(&self, other: &Self) -> Ordering;
}
```

**Cohérence** : même « règle de l'orphelin » qu'en Rust — au moins l'un du
protocole ou du type doit appartenir au cog fournissant l'implémentation. Une
différence à connaître avant de porter du code : Verum émet actuellement un *avertissement* sur une
violation là où `rustc` émet une erreur, si bien qu'une implémentation orpheline refusée par `cargo`
compilera ici. Traitez cet avertissement comme l'erreur qu'il deviendra.

---

## Gestion des erreurs {#error-handling}

- `Result<T, E>` — API identique (`map`, `map_err`, `and_then`,
  `or_else`, `unwrap`, `unwrap_or_else`, `?`).
- `Option<T>` → `Maybe<T>` — API identique.
- Énumérations d'erreurs façon `thiserror` : utilisez `@derive(Debug, Display, Error)`.
- `anyhow::Error` : utilisez `core.base.result.Error` (fourre-tout léger : un unique `message: Text`)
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
print(&f"hi {x}");             // appel de fonction + littéral de formatage
let s = f"hi {x}";             // Text via littéral de formatage
[1, 2, 3];                     // littéral de tableau, aucune macro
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
- `tokio::sync::mpsc::channel` → `channel::<T>(capacity)`.
- `tokio::time::sleep` → `sleep(duration).await`.
- `async_scoped` / `tokio_scoped` → `nursery { ... }` intégré — concurrence
  entièrement structurée.
- Aucune mise en boîte `Pin<Box<Future>>` pour async-trait — les protocoles prennent en charge
  les méthodes asynchrones nativement.

---

## No-std / embarqué {#no-std-embedded}

`verum.toml` :

```toml
[language]
profile = "systems"          # autorise unsafe + pointeurs bruts

[codegen]
tier = "aot"

[runtime]
heap_policy = "adaptive"     # ou utilisez @cfg(runtime = "embedded") dans le code
```

Au lieu de `#![no_std]`, déclarez le profil `systems` et conditionnez le code
nécessitant un allocateur avec `@cfg(runtime = "embedded")`. Le
compilateur remplace les types alloués sur le tas par des équivalents sur la pile et
lie uniquement `core` (sans `std`) lorsque le profil embarqué est actif.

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

Le système de types rejette les appelants qui ne peuvent prouver `b != 0`. Le solveur SMT
le prouve là où il le peut ; l'analyse de flot affine les types le long du
flot de contrôle ; partout où le compilateur ne peut pas le prouver, vous obtenez une
erreur détaillée accompagnée d'un contre-exemple.

**Contrats** :

```verum
fn sqrt(x: Float { self >= 0.0 }) -> Float
    where ensures result * result == x    // approximativement ; vérifié par SMT
{ ... }
```

Montez en puissance par paliers :
1. Commencez avec `@verify(runtime)` — les raffinements agissent comme des assertions.
2. Ajoutez des types de raffinement là où l'invariant compte.
3. Passez à `@verify(formal)` — le SMT prouve les obligations.
4. Pour le code critique, `@verify(thorough)` effectue une validation croisée avec plusieurs adaptateurs de solveurs.

Voir [vérification graduelle](/fr/docs/verification/gradual-verification).

---

## Outillage {#tooling}

| Rust | Verum |
|---|---|
| `cargo new` | `verum new` |
| `cargo build` | `verum build` |
| `cargo run` | `verum run` |
| `cargo test` | `verum test` (jeu d'options compatible libtest ; voir ci-dessous) |
| `cargo bench` | `verum bench` (budgets temporels et lignes de base façon Criterion) |
| macro `proptest!` | attribut `@property fn(args)` — intégré, aucune crate |
| `cargo-llvm-cov` | `verum test --coverage` + `llvm-cov` |
| `cargo check` | `verum check` |
| `cargo doc` | `verum doc` |
| `cargo fmt` | `verum fmt` |
| `cargo clippy` | `verum lint` |
| `cargo publish` | `verum package publish` |
| `Cargo.toml` | `verum.toml` |
| `Cargo.lock` | `Verum.lock` |
| `rustup` | inutile — `verum` est un binaire unique autonome |

---

## Tests {#testing}

La surface de test de Verum est intégrée au binaire `verum` — aucune
crate séparée `proptest`, `criterion`, `insta` ou `cargo-llvm-cov`
à installer. Le modèle mental s'apparente à libtest, avec le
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
@ignore(reason = "slow on CI")
fn slow_test() { /* … */ }

@property
fn add_commutes(a: Int{ it >= 0 }, b: Int{ it >= 0 }) {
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
  `--baseline main`, `--noise-threshold 5.0` sont fournis avec le binaire. Pas
  encore de rapport HTML façon Criterion ; JSON / Markdown / CSV couvrent la plupart
  des besoins.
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
   `List.new()`). Cohérent entre enregistrements, énumérations et protocoles.
3. **« Où est `cargo add` ? »** — `verum deps add <dep>`. Les
   verbes de dépendance vivent sous `deps` (`add` / `remove` / `update` /
   `list`) et les verbes de registre sous `package` (`publish` /
   `search` / `install`).
4. **« Comment écrire `Box<dyn Trait>` ? »** — `Heap<dyn Protocol>`.
5. **« Où est `mem::replace` ? »** — `core.intrinsics.memory.replace`.
   Pour `std::mem::take` il n'y a pas d'équivalent général ; `Maybe<T>` possède
   `take(&mut self) -> Maybe<T>`, et ailleurs utilisez `replace` avec la
   valeur que vous souhaitez laisser en place. (Notez que `List.take(n)` n'a aucun rapport — elle
   renvoie les `n` premiers éléments.)
6. **« Pourquoi `f"{x}"` et pas `format!("{x}")` ? »** — les chaînes formatées sont
   des littéraux, pas des macros. Le compilateur les valide.

---

## Voir aussi {#see-also}

- **[Tour d'horizon du langage](/fr/docs/getting-started/tour)** — cours accéléré de 10 minutes.
- **[Philosophie](/fr/docs/foundations/principles)** — pourquoi Verum a fait
  des choix de conception différents.
- **[Spectre de vérification](/fr/docs/verification/gradual-verification)**
  — la fonctionnalité que Rust n'a pas.
