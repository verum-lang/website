---
sidebar_position: 5
title: "Types dépendants"
description: "Documentation de Verum : Types dépendants."
locale: "fr"
canonicalId: "language/dependent-types"
canonicalSha256: "da359e09c2b000bf"
slug: "/fr/docs/language/dependent-types"
---

# Types dépendants {#dependent-types}

Verum prend en charge les types dépendants complets — des types qui dépendent de valeurs. Les applications pratiques incluent les tableaux indexés par leur longueur, les API porteuses de preuves et les types inductifs supérieurs cubiques.

:::note{title="Orthographe des types de chemins dans la bibliothèque standard"}
La bibliothèque standard exporte les types de chemins cubiques depuis `core.math.hott` sous le nom **`HottPath`** (avec `refl`, `sym`, `trans` et `transport`). Le vérificateur de types applique strictement les types de chemins — affecter une valeur `HottPath<Int>(7, 7)` à une liaison `Int` échoue avec `error<E400>: Type mismatch` :

```verum
mount core.math.hott.{HottPath, refl};

fn same_value<T>(x: T) -> HottPath<T>(x, x) {
    refl(x)
}

fn main() {
    let _p: HottPath<Int>(7, 7) = same_value(7);
}
```
:::

## Types Sigma (paires dépendantes) {#sigma-types-dependent-pairs}

```verum
// Un vecteur dont la longueur est portée comme première composante d'une paire Sigma.
type Vec is n: Int, data: [Int; n];

// Les tableaux de taille fixe `[Int; n]` n'ont pas de méthode `.push` en place ;
// les opérations modifiant la longueur renvoient une nouvelle paire Sigma adossée à un nouveau tableau
// ou utilisent une `List<Int>` dynamique avec un raffinement de longueur (`List<Int> { self.len() == n }`).
type RefinedVec is n: Int, data: List<Int> { self.len() == n };

fn push(mut v: RefinedVec, x: Int) -> RefinedVec {
    v.data.push(x);
    (v.n + 1, v.data)
}
```

La syntaxe `name: Type` en position `type ... is` introduit une liaison dépendante. La deuxième composante et les suivantes peuvent se référer aux noms précédents.

## Types Pi (fonctions dépendantes) {#pi-types-dependent-functions}

```verum
// Une fonction dont le type de retour dépend de son paramètre de longueur à la compilation.
fn replicate<T, N: meta USize>(x: T) -> [T; N] {
    [x; N]
}

// Consommateur
fn main() {
    let xs: [Int; 10] = replicate(0);
    assert_eq(xs[0], 0);
}
```

Les types de tableaux de taille fixe `[T; N]` exigent un paramètre de longueur `meta N: USize` connu à la compilation afin que la disposition mémoire et les bornes soient déterminées statiquement ; pour des longueurs choisies à l'exécution, exprimez l'invariant sur une collection de taille dynamique telle que `List<T>{self.len() == n}`.

### Les deux formes de surface de Π {#the-two-surface-forms-of-π}

Verum vous permet d'écrire une fonction dépendante de deux manières équivalentes. Toutes deux s'élaborent vers le même type de fonction dépendante (`Π`) fondamental dans le noyau.

**1. Signature `fn` dépendante d'une valeur** — la forme usuelle :

```verum
fn replicate<T>(n: Int { self >= 0 }, x: T) -> [T; n] {
    [x; n]
}
```

**2. Clause de contrat `requires` / `ensures`** — préférée lorsque la relation est complexe ou lorsque vous souhaitez relier explicitement les entrées et les sorties :

```verum
fn push<T: Clone>(v: &List<T>, x: T) -> List<T>
    ensures result.len() == v.len() + 1
{
    let mut out = v.clone();
    out.push(x);
    out
}
```

:::caution{title="Il n'existe pas de syntaxe de surface explicite Pi"}
`Π` est le nom employé par le noyau pour le type de fonction dépendante, pas quelque chose que vous écrivez. `type ReplicateOf<T> is Pi (n: Int) . [T; n];` est une erreur de syntaxe — l'analyseur s'arrête au `.`. Écrivez la fonction dépendante elle-même, sous l'une des deux formes ci-dessus, et laissez-la s'élaborer.

Il en va de même pour la syntaxe à lieur implicite décrite ci-dessous : `Pi { k: K } (m: Map<K, V>) . Maybe<V>` ne s'analyse pas non plus. Les paramètres implicites s'écrivent dans les génériques propres de la fonction. Dans les signatures de théorèmes élaborées sous `verum-source-pi-id/1`, les hypothèses de lois dépendantes d’ordre supérieur peuvent également s’écrire comme des types de fonctions de rang 2 uniquement sur méta-paramètres `fn<i: meta X>() -> E(...)` et s’instancier par application explicite d’un terme `law(j)`, correspondant à `forall i: X. ...` lors du rejeu natif.
:::

### Paramètres implicites {#implicit-parameters}

Un lieur Π écrit avec des accolades est **implicite** — renseigné par inférence au site d'appel, à la manière d'Agda et de Lean :

En Verum, ce lieur correspond à la propre liste de paramètres génériques de la fonction — il n'existe pas de notation `Pi` séparée pour l'écrire :

```verum
fn lookup<K, V>(m: Map<K, V>) -> Maybe<V> { Maybe.None }
```

L'appelant écrit `lookup(my_map)` et le compilateur synthétise `K` et `V` à partir de l'argument. Utilisez les paramètres implicites pour les indices pertinents pour les preuves qui ne doivent pas encombrer le site d'appel.

### Univers d'un Π {#universe-of-a-π}

Un type Π vit dans `max(u_domain, u_codomain)` par défaut, où les univers sont ceux du lieur et du corps. Si le corps atterrit dans `Prop`, le Π atterrit dans `Prop` — c'est la règle `imax` qui rend les propositions imprédicatives. Consultez [Univers](./universes.md) pour le détail complet.

### Lien avec les types de raffinement {#relationship-to-refinement-types}

Un raffinement `T { P(self) }` est exactement un Σ (paire dépendante) `Σ (x: T) . P(x)` avec `P(x) : Prop`. Le dual, un raffinement sur la *sortie* d'une fonction, est exactement un Π : `Π (x: A) . { y: B | Q(x, y) }`. Tous deux sont écrits ici en notation mathématique, et non en syntaxe Verum. Les types de raffinement et les types dépendants sont **deux syntaxes pour une seule et même machinerie**.

## Calcul au niveau des types {#type-level-computation}

```verum
type Apply<F<_>, A> is F<A>;

type Matrix<R: meta Int, C: meta Int, T> is
    { data: [[T; C]; R] };

fn mul<A: meta Int, B: meta Int, C: meta Int, T: Numeric>(
    m1: &Matrix<A, B, T>,
    m2: &Matrix<B, C, T>,
) -> Matrix<A, C, T> {
    // la forme est vérifiée au niveau des types
    ...
}
```

Appeler `mul` avec des formes incompatibles est une erreur de compilation, pas une panique à l'exécution.

## Types de chemins (cubiques) {#path-types-cubical}

Un `Path<A>(a, b)` est une preuve que `a` et `b` sont égaux en tant qu'éléments de `A`. Les types de chemins ont une portée computationnelle en Verum — les preuves d'égalité sont des _données_ le long desquelles on peut transporter.

```verum
// Réflexivité : toute valeur est égale par chemin à elle-même.
fn refl<A>(x: A) -> Path<A>(x, x) {
    @builtin_refl(x)
}

// Symétrie : inverser un chemin.
fn sym<A>(a: A, b: A, p: Path<A>(a, b)) -> Path<A>(b, a) {
    @builtin_sym(p)
}

// Transport le long d'un chemin : déplace une valeur d'un type égal vers un autre.
fn transport<A, B>(p: Path<Type>(A, B), x: A) -> B {
    @builtin_transport(p, x)
}
```

La bibliothèque standard fournit ces éléments dans `core.math.hott` sous le nom
`HottPath` — écrit `Path` dans les signatures conceptuelles ci-dessus pour la
lisibilité. Les intrinsèques `@builtin_refl`, `@builtin_sym` et
`@builtin_transport` s'abaissent vers la famille d'opcodes VBC `CubicalExtended`
et sont contrôlées par le vérificateur de types par rapport à leurs signatures
d'égalité de chemins, de sorte que renvoyer ou lier un `HottPath` là où un type
sans rapport tel que `Int` est attendu est rejeté avec `error<E400>`.

## Type intervalle {#interval-type}

L’intervalle cubique intégré est déclaré dans `core.math.hott` sous la forme
`public type I is @builtin_interval;` (le domaine des chemins, avec les
extrémités `i0` et `i1` et une structure continue d’algèbre de De Morgan). Ses
opérations d’intervalle résident dans `core.math.cubical` :

```verum
mount core.math.hott.I;
type PathLike<A> is fn(i: I) -> A;
// où p(i0) = a et p(i1) = b
```

Opérations primitives (`core.math.hott` / `core.math.cubical`) :
- `i0, i1` — les extrémités (`core.math.hott` / `core.math.cubical`).
- `meet(i, j)` — minimum (`core.math.cubical`, enveloppant `@builtin_interval_meet`).
- `join(i, j)` — maximum (`core.math.cubical`, enveloppant `@builtin_interval_join`).
- `rev(i)` — inversion `1 - i` (`core.math.cubical`, enveloppant `@builtin_interval_rev`).

## Types inductifs supérieurs {#higher-inductive-types}

Les HIT permettent de déclarer des **constructeurs de chemins** — non seulement des valeurs, mais aussi des égalités entre elles.

`grammar/verum.ebnf` spécifie la forme concise par intervalle d’extrémités (`= a..b`),
utilisée dans `core/math/hott.vr` pour `S1` et `Susp` :

```verum
type S1 is
    | base
    | loop_path() = base..base;          // chemin de base vers base

type Susp<A> is
    | north
    | south
    | merid(a: A) = north..south;
```

L’analyseur syntaxique actif (`verum_fast_parser`) accepte également une **forme par annotation de type**
reflétant `HottPath<C>(a, b)` (utilisée pour `Pushout` dans `core/math/hott.vr`) :

```verum
type Pushout<A, B, C>(f: fn(C) -> A, g: fn(C) -> B) is
    | inl(a: A)
    | inr(b: B)
    | push(c: C): HottPath<Pushout<A, B, C>(f, g)>(inl(f(c)), inr(g(c)));
```

Les deux formes s'abaissent vers les mêmes métadonnées `PathConstructor` sur la variante, et toutes deux acceptent des charges utiles unité, tuple et enregistrement sur le constructeur. Les noms de variantes peuvent être choisis dans l'espace des mots-clés de Verum (`loop`, `merid`, etc.) — les constructeurs de variantes vivent dans leur propre espace de noms et n'entrent jamais en collision avec les identifiants réservés.

Le filtrage par motif sur un HIT doit traiter à la fois les constructeurs de points et les constructeurs de chemins (vérifié pour sa cohérence par le compilateur).

## Univalence (calculatoire) {#univalence-computational}

Le normaliseur cubique de Verum implémente l'**univalence calculatoire** — une équivalence entre types devient un chemin entre eux, et le transport le long de ce chemin se comporte de manière opérationnelle.

`ua` est postulé comme un axiome Verum (le postulat canonique d'univalence) et réside dans `core/math/hott.vr` :

```verum
public axiom ua<A, B>(e: Equiv<A, B>) -> HottPath<Type>(A, B);
```

Parce qu'il s'agit d'un axiome plutôt que d'une méta-intrinsèque, toute utilisation de `ua` est visible pour l'outillage en aval dédié à la frontière de confiance. Avec une équivalence concrète, vous pouvez ensuite transporter :

```verum
// Nous pouvons maintenant transporter une valeur le long de l'équivalence :
let p: HottPath<Type>(A, B) = ua(e);
let b: B = transport(p, a);
// Et le normaliseur cubique calcule ce que fait transport —
//   transport(ua(e), x)       ↦ e.forward(x)
//   transport(sym(ua(e)), x)  ↦ e.inverse(x)
//   transport(refl, x)        ↦ x
// — il n'y a donc aucun proxy à l'exécution ; l'équivalence est éliminée
// de manière calculatoire par les règles de réduction cubique dans
// verum_types::cubical et verum_smt::cubical_tactic.
```

## Effacement des preuves {#proof-erasure}

La machinerie des types dépendants est **effacée** durant la phase de génération de code VBC. Les valeurs de chemins, applications d'univalence et transports deviennent des opérations nulles ou des fonctions identité dans le bytecode. Le modèle de coût :

- Calcul au niveau des types : uniquement à la compilation.
- Termes de preuve : compilés en fonctions identité que l'optimiseur élimine.
- Filtrage par motif dépendant : même code que le filtrage ordinaire.

## Quand recourir aux types dépendants {#when-to-reach-for-dependent-types}

- **Opérations sur tableaux où la forme compte** : multiplication matricielle, remodelage de tenseurs, diffusion statique.
- **Invariants de protocole** : « cette machine à états revient à `Idle` avant de pouvoir accepter une autre requête ».
- **Validation à coût nul** : `Vec` avec la longueur dans le type signifie qu'aucune vérification de bornes n'est jamais nécessaire.
- **Raisonnement de style HoTT** : types quotients, localisations et structures algébriques exprimés à équivalence près.

## Quand ne pas y recourir {#when-not-to}

- Code CRUD ordinaire. Les types de raffinement suffisent généralement.
- Première lecture de Verum. Commencez par les types de raffinement, passez aux types dépendants lorsque vous avez une bonne raison.

## Tenseurs — formes statiques et à l'exécution {#tensors-shape-in-the-type}

Verum sépare le suivi de forme à la compilation du calcul tensoriel à N dimensions façonné à l’exécution selon trois surfaces :

1. **Littéraux tensoriels CPU au niveau du langage** (`tensor<D1, D2> Float32 { ... }`) — les étendues concrètes sont suivies directement par le compilateur, qui signale les incompatibilités de diffusion avant l’exécution (voir **[Types de tenseurs](/fr/docs/language/tensor-types)**).
2. **Tableaux et matrices façonnés à la compilation** (`[T; N]`, ainsi que `StaticVector<T, N>` et `StaticMatrix<T, M, N>` dans `core.math.linalg`) — les dimensions sont des paramètres `meta` (`N: meta USize`), et le code utilisateur peut construire des enveloppes à forme statique paramétrées par `Shape: meta [USize]`.
3. **Tenseurs à N dimensions façonnés à l’exécution** (`core.math.tensor`) — `public type Tensor<T> is DynTensor<T>;` prend un unique paramètre de type d’élément et expose des opérations libres (`matmul`, `transpose`, `permute`, `softmax`, `reshape`) qui valident les formes dynamiquement.

Un noyau d’attention par produit scalaire mis à l’échelle sur `core.math.tensor.Tensor<T>` utilise ces fonctions libres façonnées à l’exécution :

```verum
mount core.math.tensor.{Tensor, matmul, permute, softmax};

fn attention(
    q: &Tensor<Float>,   // forme [B, H, L, D]
    k: &Tensor<Float>,   // forme [B, H, L, D]
    v: &Tensor<Float>,   // forme [B, H, L, D]
) -> Tensor<Float> {
    let kt = permute(k, &[0, 1, 3, 2]);          // [B, H, D, L]
    let scores = matmul(q, &kt);                 // [B, H, L, L]
    let probs = softmax(&scores, 3);             // softmax sur le dernier axe
    matmul(&probs, v)                            // [B, H, L, D]
}
```

Lorsque vous souhaitez que les invariants de forme soient vérifiés statiquement sur des enveloppes personnalisées de rang N, paramétrez un type enveloppe avec la syntaxe canonique `name: meta Type` et attachez des contraintes `where meta` :

```verum
meta fn shape_product(dims: &[USize]) -> USize {
    let mut acc: USize = 1;
    for d in dims { acc = acc * *d; }
    acc
}

type ShapedTensor<T: Numeric, Shape: meta [USize]> is {
    inner: Tensor<T>,
};

fn reshape_static<
    T: Numeric,
    OldShape: meta [USize],
    NewShape: meta [USize],
>(t: &ShapedTensor<T, OldShape>) -> ShapedTensor<T, NewShape>
    where meta shape_product(&OldShape) == shape_product(&NewShape)
{
    ShapedTensor { inner: reshape(&t.inner, &NewShape) }
}
```

## Exemple commenté — une API matricielle à forme vérifiée {#worked-example-a-shape-safe-matrix-api}

```verum
type Matrix<R: meta Int, C: meta Int, T: Numeric> is
    { data: [[T; C]; R] };

fn zeros<R: meta Int, C: meta Int, T: Numeric>() -> Matrix<R, C, T> {
    Matrix { data: [[T.zero(); C]; R] }
}

fn identity<N: meta Int, T: Numeric>() -> Matrix<N, N, T> {
    let mut m = zeros<N, N, T>();
    for i in 0..N { m.data[i][i] = T.one(); }
    m
}

fn mul<A: meta Int, B: meta Int, C: meta Int, T: Numeric>(
    x: &Matrix<A, B, T>,
    y: &Matrix<B, C, T>,
) -> Matrix<A, C, T> {
    let mut out = zeros<A, C, T>();
    for i in 0..A {
        for j in 0..C {
            let mut acc = T.zero();
            for k in 0..B { acc = acc + x.data[i][k] * y.data[k][j]; }
            out.data[i][j] = acc;
        }
    }
    out
}

fn caller() {
    let a: Matrix<3, 4, Float> = zeros();
    let b: Matrix<4, 2, Float> = zeros();
    let c: Matrix<3, 2, Float> = mul(&a, &b);   // OK
    // let d = mul(&a, &a);                     // erreur de compilation : 4 != 3
}
```

L'erreur de forme est une incompatibilité de types, pas une `DimensionError` à l'exécution. Consultez **[Livre de recettes → tenseurs à forme vérifiée](/fr/docs/cookbook/shape-safe)** pour `StaticMatrix<T, M, N>` dans `core.math.linalg` aux côtés de `DynTensor<T>` / `Tensor<T>` façonnés à l’exécution dans `core.math.tensor`.

## Lien avec le noyau de confiance {#relation-to-the-trusted-kernel}

Π, Σ, Path, `Transport` réflexif et l’élimination inductive disposent chacun de règles de typage dédiées dans `verum_kernel` (tandis que `HComp` et `Glue` nommés sont actuellement refusés avec `UnsupportedCubical`), et le rejeu portable des certificats `verum-native/1` réside dans `verum_proof`. Les preuves des types dépendants atteignent le noyau sous forme de valeurs `CoreTerm` en préservant exactement la structure domaine / codomaine, de sorte que la règle App du noyau substitue les arguments dans les codomaines en évitant la capture et que la règle Path vérifie les types d'extrémités par rapport au support.

Le noyau est le **seul** vérificateur de confiance — un bogue dans l'évaluateur NbE cubique, l'élaborateur dépendant ou une tactique ne peut pas faire accepter un théorème faux ; il peut seulement échouer à construire un terme de preuve valide ou échouer au contrôle du noyau.

Consultez **[Architecture → noyau de confiance](/fr/docs/architecture/trusted-kernel)** pour le tableau complet des règles de typage.

## Voir aussi {#see-also}

- **[Cubique et HoTT](/fr/docs/verification/cubical-hott)** — traitement plus approfondi des fonctionnalités cubiques.
- **[Preuves](/fr/docs/verification/proofs)** — DSL de théorèmes / lemmes / preuves.
- **[Axiomes de cadre](/fr/docs/verification/framework-axioms)** — postuler des résultats dépendants issus des mathématiques externes (résultats sur les ∞-topos de Lurie HTT, reconstruction de Connes, etc.) afin que les corpus stratifiés restent auditables.
- **[Architecture → noyau de confiance](/fr/docs/architecture/trusted-kernel)** — la boucle de vérification de style LCF, le rejeu portable `verum-native/1` et les limites des règles du noyau.
- **[Livre de recettes → tenseurs à forme vérifiée](/fr/docs/cookbook/shape-safe)**
- **[Livre de recettes → preuves calc](/fr/docs/cookbook/calc-proofs)** — écrire des preuves équationnelles avec `Path` et le DSL de preuve.
- **[Tutoriel sur les structures de données vérifiées](/fr/docs/tutorials/verified-data-structure)** — les types dépendants rencontrent les invariants vérifiés par SMT.
