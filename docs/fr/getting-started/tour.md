---
sidebar_position: 5
title: Tour d'horizon du langage
description: "Un tour d'horizon de Verum en dix minutes — types, protocoles, raffinements, références, contextes, concurrence, vérification et métaprogrammation."
locale: "fr"
canonicalId: "getting-started/tour"
canonicalSha256: "1078a06bc4320148"
slug: "/fr/docs/getting-started/tour"
---

# Tour d'horizon du langage {#language-tour}

Dix minutes. Onze fonctionnalités fondamentales. Sans fioritures. Un aperçu rapide de la syntaxe —
chaque extrait est du véritable code Verum, pas du pseudocode, bien que plusieurs
sections ultérieures soient abrégées pour garder une fonctionnalité au premier plan.

## Essayez en 30 secondes {#try-it-in-30-seconds}

Copiez ce programme autonome dans `tour.vr` et exécutez `verum run --interp tour.vr` :

```verum
type Vec2 is { x: Float, y: Float };

fn dot(a: Vec2, b: Vec2) -> Float {
    a.x * b.x + a.y * b.y
}

fn main() {
    let a = Vec2 { x: 3.0, y: 4.0 };
    let b = Vec2 { x: 2.0, y: -1.0 };
    assert_eq(dot(a, b), 2.0);
    print(f"dot = {dot(a, b)}\n");
}
```

Considérez les onze sections ci-dessous comme une carte ; suivez le chapitre lié
à la fin de la page pour obtenir la version complète et détaillée de chaque fonctionnalité.

## 1. Types et fonctions {#1-types-and-functions}

```verum
type Vec2 is { x: Float, y: Float };

fn dot(a: Vec2, b: Vec2) -> Float {
    a.x * b.x + a.y * b.y
}
```

- `type T is { ... }` déclare un enregistrement.
- Les corps de fonction sont des expressions ; la dernière expression est retournée.
- Pas de point-virgule final sur l'expression de retour.

## 2. Types somme {#2-sum-types}

```verum
type Tree<T> is
    | Leaf
    | Node { value: T, left: Heap<Tree<T>>, right: Heap<Tree<T>> };

fn depth<T>(t: &Tree<T>) -> Int {
    match t {
        Tree.Leaf => 0,
        Tree.Node { left, right, .. } => 1 + max(depth(left), depth(right)),
    }
}
```

- `type T is A | B | ...` déclare un type somme.
- `Heap<T>` est une allocation sur le tas avec possession exclusive. `Tree<T>` est autoréférentiel
  et donc indirect.
- `match` sur un type somme avec liaison de champs par joker `..`.

## 3. Généricité et protocoles {#3-generics-and-protocols}

```verum
type Eq is protocol {
    fn eq(&self, other: &Self) -> Bool;
    fn ne(&self, other: &Self) -> Bool { !self.eq(other) }
};

implement<T: Eq> Eq for List<T> {
    fn eq(&self, other: &List<T>) -> Bool {
        self.len() == other.len() &&
        self.iter().zip(other.iter()).all(|(a, b)| a.eq(b))
    }
}
```

- `type P is protocol { ... }` définit une interface.
- `implement<T: Bound> P for X { ... }` fournit l'implémentation.
- `&Self` est le type du récepteur ; aucune verbosité du type `self:`.

## 4. Types de raffinement {#4-refinement-types}

```verum
type Percentage is Float { 0.0 <= self && self <= 100.0 };
type UserId     is (Int) { self > 0 };

fn average(x: Percentage, y: Percentage) -> Percentage {
    (x + y) / 2.0     // Le solveur SMT décharge le raffinement sur le résultat
}
```

Les prédicats de raffinement font partie intégrante du type. Ils sont vérifiés aux
frontières où les valeurs passent d'un type non contraint à un type raffiné, et effacés
à l'exécution lorsque la preuve réussit. Le pipeline de vérification SMT choisit
un adaptateur ou un portefeuille selon la configuration `[verify]` / `[verify.solver]`
et la combinaison de théories du prédicat.

## 5. Références à trois niveaux {#5-three-tier-references}

```verum
fn managed(x: &T)         { /* contrôle CBGR cible < 15 ns */ }
fn proven (x: &checked T) { /* 0 ns — vérifié par le compilateur */ }
fn escape (x: &unsafe T)  { /* 0 ns — preuve de sûreté manuelle requise */ }
```

Commencez avec `&T`. Profilez. Lorsque l'analyse d'échappement prouve qu'une référence
ne peut pas devenir pendante, promouvez-la en `&checked T`. N'utilisez `&unsafe T` que lorsque
vous avez une obligation que le compilateur ne peut pas vérifier et que vous êtes prêt
à la décharger par inspection. Le contrôle CBGR (références générationnelles à capacités) réside dans `verum_cbgr`
avec un budget de conception `< 15 ns`.

## 6. Contextes explicites {#6-explicit-contexts}

```verum
public context Database { fn load(auth: Int) -> Int; }
public context Logger { fn info(msg: &Text); }
public context Clock { fn now() -> Int; }
public context RateLimiter { fn check(ip: &Text); }

public type Request is { path: Text, client_ip: Text, auth: Int };
public type Response is { body: Text };

fn build_response(user: Int, req: Request) -> Response {
    Response { body: f"{user}: {req.path}" }
}

fn handle(req: Request) -> Response
    using [Database, Logger, Clock, RateLimiter]
{
    let now = Clock.now();
    Logger.info(&f"request at {now}: {req.path}");
    RateLimiter.check(&req.client_ip);
    let user = Database.load(req.auth);
    build_response(user, req)
}
```

Aucune variable globale. Aucun `@Autowired`. Les contextes sont déclarés dans la signature,
propagés à travers le graphe d'appels et effacés lorsqu'ils sont résolus statiquement.

## 7. Async + concurrence structurée {#7-async-structured-concurrency}

```verum
async fn fetch_all(ids: &List<Id>) -> List<Data>
    using [Http, Logger]
{
    nursery {
        let handles = ids.iter()
            .map(|id| spawn fetch_one(*id))
            .collect();
        join_all(handles).await
    }
}
```

- `async fn` et `.await`.
- `nursery { ... }` est une portée de concurrence structurée : toutes les tâches
  lancées sont jointes ou annulées avant le retour de `nursery`.
- Les contextes se propagent automatiquement à travers `spawn`.

## 8. Vérification {#8-verification}

```verum
@verify(formal)
fn binary_search(xs: &List<Int>, key: Int) -> Maybe<Int>
    where ensures result is Some(i) => xs[i] == key
{
    let (mut lo, mut hi) = (0, xs.len());
    while lo < hi
        invariant 0 <= lo && hi <= xs.len()
        decreases hi - lo
    {
        let mid = lo + (hi - lo) / 2;
        match xs[mid].cmp(&key) {
            Ordering.Less    => lo = mid + 1,
            Ordering.Greater => hi = mid,
            Ordering.Equal   => return Some(mid),
        }
    }
    None
}
```

- `where ensures ...` est une postcondition.
- `invariant` et `decreases` permettent de décharger automatiquement la boucle.
- `@verify(formal)` demande une vérification de niveau SMT. Verum fournit
  **13 stratégies de vérification** le long d'une échelle monotone — `runtime`,
  `static`, `fast`, `complexity_typed`, `formal`, `proof`, `thorough`,
  `reliable`, `certified`, `coherent_static`, `coherent_runtime`,
  `coherent` et `synthesize` — ainsi que l'échappatoire tracée par audit `assume`
  (inspectez les inventaires de preuves et d'axiomes avec
  `verum audit --proof-honesty` et les postulats externes avec
  `verum audit --framework-axioms`). Voir
  [Vérification graduelle](/fr/docs/verification/gradual-verification).

## 9. Types dépendants et théorèmes {#9-dependent-types-and-theorems}

Les types dépendants permettent aux types de dépendre de valeurs, et les déclarations `theorem`
vous permettent d'énoncer et de vérifier des propriétés algébriques aux côtés du code ordinaire :

```verum
/// Paire dépendante (Σ-type) : un vecteur indexé par sa longueur.
type SizedVec is n: Int, data: [Int; n];

/// Fonction dépendante (Π-type) : le type de retour dépend de la valeur de l'argument.
fn replicate(n: Int { self >= 0 }, x: Int) -> [Int; n] {
    [x; n]
}

@verify(formal)
fn clamp_nonneg(x: Int, limit: Int) -> Int
    requires x >= 0 && limit >= 0
    ensures result >= 0 && result <= limit
{
    if x > limit { limit } else { x }
}

theorem double_nonneg(n: Int)
    requires n >= 0
    ensures n + n >= 0
{
    proof by omega
}
```

- Les Σ-types (`n: Int, data: [Int; n]`) et les Π-types (`[Int; n]`) coexistent
  avec les types de raffinement et la généricité ordinaire.
- `requires` / `ensures` attachent des contrats vérifiés directement aux fonctions
  et aux théorèmes.
- `proof by ...` invoque des tactiques intégrées — notamment `trivial`,
  `assumption`, `contradiction`, `intro`/`intros`, `exact`, `apply`,
  `simp`, `unfold`, `rewrite`, `omega`, `ring`, `field`, `induction`,
  `cases`, `blast`, `auto`, `smt`, ainsi que des tactiques de domaine de plus haut niveau
  (`cubical`, `category_simp`, `category_law`, `descent_check`). Voir le
  [Catalogue des tactiques](/fr/docs/reference/tactics).

## 10. Métaprogrammation {#10-metaprogramming}

```verum
@derive(Clone, Eq, Hash, Ord, Default)
type Version is { major: Int, minor: Int, patch: Int };

meta fn make_getter(field: Ident) -> TokenStream {
    quote { fn get_${field}(&self) -> Int { self.${field} } }
}

fn trace_location() {
    print(f"reached {@file()}:{@line()}");
}
```

- `@derive(...)` génère des implémentations de protocole déterministes pour
  `Clone`, `PartialEq`, `Eq`, `Hash` et (pour les enregistrements non vides) `Ord`
  et `Default`. Voir [Implémentations dérivées](/fr/docs/language/meta/derives).
- `meta fn` s'exécute à la compilation avec la même syntaxe et le même système de types
  que Verum ; `quote { ... }` construit des fragments d'AST de manière hygiénique.
- Les méta-fonctions intégrées à la compilation (`@file()`, `@line()`,
  `@stringify(...)`, `@const(...)`, `@cfg(...)`) utilisent toutes le préfixe `@`
  — jamais `!` à la manière de Rust.

## 11. Le noyau de confiance {#11-the-trusted-kernel}

Tout le travail de preuve — tactiques, décharge SMT, réductions cubiques et
axiomes `@framework(id, "citation")` explicitement cités — produit des termes de preuve
vérifiés par `verum_kernel`, le noyau de style LCF qui constitue l'**unique**
vérificateur de confiance dans la pile Verum. Il est maintenu dans un budget
d'audit à un seul relecteur / une seule session et s'accompagne d'une suite étendue
de tests de bibliothèque épinglant chaque règle de typage.

```bash
$ verum audit --framework-axioms    # énumérer tous les axiomes externes postulés
$ cargo test -p verum_kernel        # réexécuter la suite de tests du noyau de confiance
```

Un bogue partout ailleurs que dans le noyau se manifeste par « programme valide
refusé » ou « échec du rejeu de certificat », jamais par « faux théorème
accepté ». Voir **[Architecture → noyau de confiance](/fr/docs/architecture/trusted-kernel)**.

## Aller plus loin : preuves formelles et HoTT cubique {#going-deeper-formal-proofs-cubical-hott}

Une fois à l'aise avec le Verum du quotidien (enregistrements, protocoles,
types de raffinement, contextes et contrats `requires` / `ensures`), vous pouvez
activer des couches de vérification formelle plus poussées dès qu'un domaine le
justifie :

- **[Preuves formelles](/fr/docs/verification/proofs)** — induction
  structurée, chaînes calculatoires (`calc`), étapes `have` / `show` et
  tactiques personnalisées.
- **[Cubique & HoTT](/fr/docs/verification/cubical-hott)** — types de chemins
  (`HottPath<T>(a, b)`), `transport`, `hcomp` et univalence computationnelle
  pour le raisonnement équationnel supérieur.
- **[Axiomes de framework](/fr/docs/verification/framework-axioms)** —
  postulats mathématiques externes balisés par citation et audités avec
  `verum audit --framework-axioms`.

## Prochaines étapes {#where-to-next}

Chaque fonctionnalité ci-dessus dispose d'un chapitre dédié :

- **Modèle mental et pierre de Rosette** : [/docs/getting-started/mental-model](/fr/docs/getting-started/mental-model)
- **Types** : [/docs/language/types](/fr/docs/language/types)
- **Types de raffinement** : [/docs/language/refinement-types](/fr/docs/language/refinement-types)
- **Types dépendants** : [/docs/language/dependent-types](/fr/docs/language/dependent-types)
- **Références et mémoire** : [/docs/language/memory-model](/fr/docs/language/memory-model)
- **Système de contextes** : [/docs/language/context-system](/fr/docs/language/context-system)
- **Asynchrone** : [/docs/language/async-concurrency](/fr/docs/language/async-concurrency)
- **Vérification graduelle** (13 stratégies + `assume`, répartition à 2 couches) : [/docs/verification/gradual-verification](/fr/docs/verification/gradual-verification)
- **Preuves formelles** : [/docs/verification/proofs](/fr/docs/verification/proofs)
- **Cubique & HoTT** : [/docs/verification/cubical-hott](/fr/docs/verification/cubical-hott)
- **Axiomes de framework** (frontière de confiance) : [/docs/verification/framework-axioms](/fr/docs/verification/framework-axioms)
- **Noyau de confiance** (TCB de style LCF) : [/docs/architecture/trusted-kernel](/fr/docs/architecture/trusted-kernel)
- **Métaprogrammation** : [/docs/language/meta/overview](/fr/docs/language/meta/overview)
