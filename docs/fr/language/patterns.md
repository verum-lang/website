---
sidebar_position: 9
title: "Motifs"
description: "Documentation Verum : Motifs."
locale: "fr"
canonicalId: "language/patterns"
canonicalSha256: "f7fd6bc2353aa29c"
slug: "/fr/docs/language/patterns"
---

# Motifs {#patterns}

Les motifs apparaissent dans les branches `match`, les liaisons `let`, les
paramètres de fonction, `if let`, `while let` et `for`.

## Motifs simples {#simple-patterns}

| Motif | Correspond à |
|-------|--------------|
| `42`, `"str"`, `true`, `'c'` | littéral exact |
| `x`, `name` | lie la valeur |
| `_` | n’importe quoi, sans liaison |
| `..` | le reste (dans les tuples / tableaux / enregistrements) |
| `mut x` | lie et marque comme mutable |
| `ref x` | emprunte la valeur filtrée de façon immuable |
| `ref mut x` | emprunte la valeur filtrée de façon mutable |

## Emprunter les charges utiles des variantes {#borrowing-variant-payloads}

Choisissez l’entrée du `match` selon que vous devez inspecter ou modifier la
valeur d’origine. Filtrer `&value` emprunte ses charges utiles de façon
immuable ; filtrer `&mut value` les emprunte de façon mutable. Une méthode
appelée sur une liaison de charge utile mutable met à jour la charge utile
d’origine, y compris lorsque la variante est un champ d’enregistrement.

Une référence vers une charge utile peut aussi être le résultat de `match`.
Elle continue d’emprunter sa source après la fin de la portée du motif : la
variante d’origine ne peut pas être remplacée tant que cette référence reste
active. Chaque branche qui atteint la continuation contribue sa source
possible ; une branche qui retourne de la fonction n’y contribue aucun
résultat. Retourner une référence vers un stockage local ne prolonge pas la
durée de vie de ce stockage.

Certains emprunts sont conservés de manière prudente jusqu’à la fin de leur
bloc englobant. Utilisez un bloc retournant un résultat possédé lorsque le
code suivant doit muter la valeur d’origine après inspection.

```verum
fn main() {
    let mut description: Maybe<Text> = Maybe.Some("A cog");
    match &mut description {
        Maybe.Some(text) => text.push_str(&" for image processing"),
        Maybe.None => {},
    }
    match description {
        Maybe.Some(text) => assert_eq(text, "A cog for image processing"),
        Maybe.None => panic("expected a description"),
    }
}
```

Un motif `ref mut` explicite emprunte un champ individuel de charge utile. Cela
fonctionne à la fois avec les variantes à tuple et les variantes à champs
nommés. Affectez via la référence avec `*binding = value` :

```verum
type Counter is Value { amount: Int, untouched: Int } | Empty;

fn main() {
    let mut counter = Counter.Value { amount: 1, untouched: 7 };
    match counter {
        Counter.Value { amount: ref mut value, .. } => { *value = *value + 2; },
        Counter.Empty => {},
    }
    match counter {
        Counter.Value { amount, untouched } => {
            assert_eq(amount, 3);
            assert_eq(untouched, 7);
        },
        Counter.Empty => panic("expected a counter"),
    }
}
```

`mut binding` rend la liaison locale réaffectable ; cela ne demande pas un
emprunt mutable du champ d’origine. Utilisez `ref mut` ou une entrée de `match`
mutable lorsque la modification doit atteindre la valeur d’origine. Un emprunt
immuable n’autorise pas la mutation. Les exemples ci-dessus s’exécutent via
l’interpréteur.

## Tuples et tableaux {#tuples-and-arrays}

```verum
match point {
    (0, 0)       => "origin",
    (0, _)       => "on y-axis",
    (_, 0)       => "on x-axis",
    (x, y) if x == y => "diagonal",
    _            => "elsewhere",
}

match items {
    []             => "empty",
    [only]         => f"one: {only}",
    [first, ..]    => f"first is {first}",
    [first, .., last] => f"{first}..{last}",
}
```

## Enregistrements {#records}

```verum
match user {
    User { age: 0..18, .. }           => "minor",
    User { email, age: 18..=120, .. } => f"adult: {email}",
    User { .. }                       => "other",
}

// Également disponible : raccourci de champ
let User { id, email, .. } = user;
```

## Variantes {#variants}

```verum
match shape {
    Shape.Circle   { radius }       => 3.14 * radius * radius,
    Shape.Square   { side }         => side * side,
    Shape.Triangle (a, b, c)        => heron(a, b, c),
}
```

## Intervalles {#ranges}

```verum
match code {
    0..100     => "low",
    100..=999  => "mid",
    _          => "high",
}
```

`..` est exclusif ; `..=` est inclusif.

## Motifs « ou » {#or-patterns}

```verum
match event {
    Key.Up | Key.W     => move_up(),
    Key.Down | Key.S   => move_down(),
    Key.Q | Key.Escape => quit(),
    _ => (),
}
```

## Motifs « et » {#and-patterns}

`&` exige que chaque motif constituant corresponde. Une liaison ne supprime
pas la restriction d’un autre constituant :

```verum
fn small_positive(value: Int) -> Int {
    match value {
        (n & 1..100) => n,
        _ => 0,
    }
}
```

## Gardes {#guards}

Une garde est une condition booléenne évaluée après que son motif a correspondu :

```verum
fn sign(value: Int) -> Int {
    match value {
        n if n < 0 => -1,
        0 => 0,
        _ => 1,
    }
}
```

Une branche conditionnelle n’assure pas de couverture inconditionnelle. Le
vérificateur de source ordinaire ne prouve pas automatiquement des expressions
de garde arbitraires : même des conditions mathématiquement complémentaires
exigent une branche de couverture inconditionnelle, à moins que leur
couverture ne soit établie indépendamment par un chemin de preuve pris en
charge.

## Vérification de couverture {#coverage-checking}

Le compilateur vérifie la couverture pour les booléens, les types sommes, `Int`
et `Float` tant dans les expressions annotées qu’inférées. Les intervalles
`Int` sont vérifiés sur l’ensemble du domaine entier signé 64 bits, avec des
bornes inclusives et exclusives exactes. Par exemple, cette partition n’a besoin
d’aucun joker :

```verum
fn side(value: Int) -> Int {
    match value {
        ..0 => -1,
        0.. => 1,
    }
}
```

Les raffinements d’entiers peuvent restreindre le domaine qui doit être
couvert. Le vérificateur de source reconnaît les comparaisons entre le sujet
déclaré et des littéraux entiers, combinées avec `&&`, `||` et `!`, y compris
les raffinements imbriqués :

```verum
fn bounded(value: Int{it >= 0 && it <= 100}) -> Int {
    match value {
        0..=100 => value + 1,
    }
}
```

Les prédicats non pris en charge n’établissent pas un domaine plus étroit et
ne justifient pas un contre-exemple. Par exemple, une contrainte modulo exige
une couverture inconditionnelle lorsque le vérificateur de couverture ne peut
pas établir ses valeurs admissibles. Vérifier quelques valeurs d’un intervalle
n’établit jamais la couverture de tout l’intervalle.

Les motifs littéraux `Float` utilisent l’égalité IEEE. Incluez un cas de
repli : `NaN` n’est égal à aucun littéral flottant. Les motifs « ou » combinent
la couverture ; les motifs « et » en prennent l’intersection.

Un cas manquant établi produit `E0601`. Lorsque des branches conditionnelles
empêchent d’établir la couverture, le diagnostic indique **coverage is not
established** (la couverture n’est pas établie) ; il ne présente pas un
candidat non prouvé comme contre-exemple. Studio et le LSP préservent cette
distinction.

L’analyse de couverture n’est pas complète pour tous les motifs composés.
Certains motifs imbriqués d’enregistrement, de tableau, de test de type et de
vue produisent `W0601` lorsque la couverture ne peut pas être établie. Cet
avertissement ne certifie pas la totalité. Si aucune branche ne correspond à
l’exécution, l’interpréteur signale un filtrage non exhaustif ; il n’exécute
pas inconditionnellement la dernière branche.

## Tests de type {#type-tests}

```verum
match value {
    x is Int   => process_int(x),
    x is Text  => process_text(x),
    _          => reject(),
}
```

`x is T` est un motif qui filtre les valeurs du type à la compilation `T` et
affine le type de la liaison. Il existe aussi comme expression pour les
prédicats booléens :

```verum
if value is Maybe.Some(x) && x > 0 { ... }
```

## Motifs de référence {#reference-patterns}

```verum
match &pair {
    &(a, b)      => ...,     // déréférencer puis déstructurer
    &(ref a, _)  => ...,     // conserver `a` comme référence
}
```

## Motifs actifs {#active-patterns}

Les motifs actifs sont des filtres nommés définis par l’utilisateur. Ils se
présentent sous deux formes :

### Total (retour booléen) {#total-boolean-return}

```verum
fn is_even(n: Int) -> Bool { n % 2 == 0 }
pattern Even(n: Int) -> Bool = is_even(n);

match n {
    Even()  => "even",
    _       => "odd",
}
```

### Partiel (retour `Maybe` — extrait une valeur) {#partial-maybe-return-extracts-a-value}

```verum
fn parse_int(s: Text) -> Maybe<Int> { ... }
pattern ParseInt(n: Int)(s: Text) = parse_int(s);

match input {
    ParseInt(n) => f"got {n}",
    _           => "not a number",
}
```

## Reste {#rest}

`..` ignore des champs ou des éléments :

```verum
let Point { x, .. } = p;              // ignorer les autres champs
let [first, .., last] = xs;           // premier et dernier, ignorer le milieu
match tuple { (a, _, _, d) => ..., }  // basé sur la position (pour les tuples)
```

## Exhaustivité {#exhaustiveness}

`match` est exhaustif par défaut — c’est l’intention de conception. **La
transcription de cette section a été retirée, et non corrigée, parce que
l’affirmation sous-jacente est actuellement une question ouverte, confirmée
par deux voies indépendantes aujourd’hui :** un `match` sur un type somme à
5 variantes avec une branche de variante omise et sans joker, vérifié à la fois
avec `verum check` et `verum verify`, a compilé/été vérifié sans aucun
diagnostic — aucune erreur de branche manquante, sur aucun des deux points
d’entrée. Tant que cela n’est pas résolu, ne vous fiez pas à l’affirmation
spécifique de cette page selon laquelle l’omission d’une branche est
interceptée.

### Comment l’exhaustivité est décidée {#how-exhaustiveness-is-decided}

Chaque branche devient une ligne dans une matrice de couverture ; chaque
colonne correspond à une composante du scrutinee. L’algorithme pose deux
questions :

1. **Chaque valeur est-elle atteignable ?** — pour chaque constructeur du type
   du scrutinee, vérifier qu’une ligne le couvre. Les constructeurs manquants
   produisent `E0601`.
2. **Chaque branche est-elle utile ?** — une ligne ultérieure n’est *utile* que
   si elle correspond à quelque chose qu’aucune des lignes précédentes ne
   couvre. Les lignes redondantes produisent `W0602 unreachable pattern`.

Couverture pour chaque genre de motif :

| Genre de motif | Traitement |
|----------------|------------|
| Joker / identifiant | Couvre tout (termine l’analyse) |
| Littéral | Couvre exactement une valeur |
| Variante / enregistrement / tuple | Récursif : décomposition en produit ou en somme |
| Intervalle | Arithmétique d’intervalles — lacunes et chevauchements détectés |
| Ou | Union des alternatives |
| Et | Intersection prudente (plus restrictive que chacun pris isolément) |
| Garde | **Prudent** — traité comme *pouvant échouer* |
| Actif (`Bool`) | Prudent, comme une garde |
| Actif (`Maybe<T>`) | Filtrage par constructeur, comme `Some/None` |
| Actif (retournant une variante) | Exhaustivité complète sur les variantes retournées |
| Test de type (`x is T`) | Couverture sur les variantes du type testé |
| Flux | Cas vide / singleton / deux éléments ou plus |

### Les gardes ne prouvent jamais l’exhaustivité (par défaut) {#guards-never-prove-exhaustiveness-by-default}

Comme une garde peut s’évaluer à faux, un `match` dont toutes les branches sont
gardées n’est **pas** exhaustif :

```verum
match n {
    x if x > 0 => positive(),
    x if x < 0 => negative(),
    // E0601 : `0` non couvert — les deux gardes sont fausses pour x == 0
}
```

Ajoutez une branche sans garde (`0 => zero()` ou `_ => other()`) pour fermer
le `match`.

### Vérification des gardes avec SMT {#guard-verification-with-smt}

Activez explicitement la vérification SMT des gardes booléennes/arithmétiques
avec `@verify(exhaustiveness)` :

```verum
@verify(exhaustiveness)
fn classify(n: Int) -> Text {
    match n {
        x if x > 0   => "pos",
        x if x < 0   => "neg",
        x if x == 0  => "zero",   // SMT prouve que les trois gardes partitionnent Int
    }
}
```

Le solveur prouve (ou réfute) que la disjonction des gardes couvre le type du
scrutinee. Les cas non prouvables se dégradent en `W0603 match with all
guarded patterns (may fail)` plutôt que de passer silencieusement.

### Motifs actifs retournant une variante {#variant-returning-active-patterns}

Un motif actif personnalisé qui retourne un *type somme* permet au compilateur
de prouver l’exhaustivité même si le filtrage semble défini par l’utilisateur :

```verum
type Parity is Even | Odd;
pattern Parity(n: Int) -> Parity =
    if n % 2 == 0 { Parity.Even } else { Parity.Odd };

match Parity(x) {
    Parity.Even => "even",
    Parity.Odd  => "odd",   // prouvé exhaustif — aucun joker nécessaire
}
```

### Détection de chevauchement d’intervalles {#range-overlap-detection}

Des intervalles qui se chevauchent déclenchent `W0606`, et le compilateur
suggère une partition :

```
warning[W0606]: range patterns `1..=10` and `5..=15` overlap in `5..=10`
  --> src/main.vr:12:9
   |
11 |         1..=10  => "low",
12 |         5..=15  => "medium",
   |         ^^^^^^^
   |
   = help: consider non-overlapping ranges: 1..=4, 5..=10, 11..=15
```

### Codes d’erreur et d’avertissement {#error-and-warning-codes}

| Code  | Sévérité      | Signification |
|-------|---------------|---------------|
| E0601 | erreur        | filtrage par motif non exhaustif |
| W0602 | avertissement | motif inaccessible |
| W0603 | avertissement | toutes les branches sont gardées — le filtrage peut échouer |
| E0604 | erreur        | motif invalide pour le type du scrutinee |
| W0605 | avertissement | `is T` sur un type concret (redondant) |
| W0606 | avertissement | motifs d’intervalles qui se chevauchent |
| W0607 | avertissement | intervalle entièrement couvert par des branches précédentes |

### Paramètres de configuration {#configuration-knobs}

Le vérificateur d’exhaustivité expose quatre surfaces de configuration ; chaque
champ documenté sur chacune d’elles est respecté par le consommateur (aucune
option inerte). Le contrat orienté utilisateur est « définissez le champ,
observez la différence ». Le `ExhaustivenessConfig` principal et la variante à
motifs dépendants partagent la même sémantique d’émission — basculer
`warn_all_guarded` ou `max_witnesses` produit des effets observables identiques
quel que soit le vérificateur vers lequel l’orchestrateur achemine.

#### `ExhaustivenessConfig` (chemin principal) {#exhaustivenessconfig-main-path}

| Champ              | Défaut  | Ce qu’il contrôle                                   |
|--------------------|---------|-----------------------------------------------------|
| `max_witnesses`    | `3`     | Tronque l’énumération des cas non couverts une fois que la vérification standard / sensible aux raffinements a rempli la liste. `0` signifie « illimité » ; toute valeur positive plafonne l’énumération afin de borner la taille du diagnostic sur des scrutinees à explosion combinatoire. |
| `check_redundancy` | `true`  | Active ou désactive la passe de redondance sur la matrice. |
| `warn_all_guarded` | `true`  | Lorsque chaque motif d’un `match` non vide porte une garde, émet l’avertissement W0603 `AllGuarded` dans la liste `warnings` du résultat. |
| `use_refinement`   | `true`  | Achemine les types raffinés (`Int{x: x > 0}`, etc.) via l’analyse sensible aux raffinements qui élimine les cas impossibles. |
| `use_smt_guards`   | `false` | Interrupteur principal du chemin de vérification des gardes adossé à SMT. Ce chemin exige également que `guard_verifier` soit `Some` (les appelants injectent depuis `verum_smt::exhaustiveness_backend::SmtGuardVerifier`). |
| `solver_timeout_ms` | `100`   | Transmis à `SmtGuardConfig.timeout_ms` lors de la vérification formelle des gardes. |
| `guard_verifier`   | `None`  | `&dyn GuardVerifier` injecté en option. Le trait vit dans `verum_types` ; les implémentations d’adaptateurs concrètes vivent dans `verum_smt`. |

#### `CacheConfig` {#cacheconfig}

| Champ                     | Défaut         | Ce qu’il contrôle                            |
|---------------------------|----------------|----------------------------------------------|
| `max_entries`             | `10_000`       | Déclencheur d’éviction de type LRU.          |
| `max_age`                 | `5 min`        | Expiration par entrée avant recalcul.        |
| `enable_structural_cache` | `true`         | Interrupteur principal. Lorsque `false`, `get` échoue toujours et `put` est sans effet — utile pour fixer la correction ou déboguer les invariants du cache. |
| `track_type_definitions`  | `true`         | Hache les définitions de types dans la clé de cache afin que la redéfinition d’un type invalide les entrées dépendantes. |

#### `DependentExhaustivenessConfig` {#dependentexhaustivenessconfig}

| Champ                     | Défaut  | Ce qu’il contrôle                                   |
|---------------------------|---------|-----------------------------------------------------|
| `max_witnesses`           | `3`     | Plafonne le nombre de cas non couverts énumérés. |
| `check_redundancy`        | `true`  | Active ou désactive la passe de redondance sur la matrice. |
| `warn_all_guarded`        | `true`  | Émet le diagnostic W0603 `AllGuarded` lorsque chaque motif porte une garde. Exposé via `warn_all_guarded_enabled()`. |
| `use_smt_for_guards`      | `false` | Exposé via `use_smt_for_guards_enabled()`. Les orchestrateurs en aval qui encapsulent le vérificateur avec un `SmtGuardVerifier` (de `verum_smt`) consultent ce champ pour décider s’il faut soumettre les motifs gardés à SMT avant de déclarer le `match` exhaustif. |
| `track_index_refinements` | `true`  | Phase 4 (calculer les raffinements d’indices par motif). |

#### `SmtGuardConfig` (interface `verum_types`, implémentation `verum_smt`) {#smtguardconfig-verumtypes-interface-verumsmt-implementation}

| Champ                | Défaut  | Ce qu’il contrôle                                   |
|----------------------|---------|-----------------------------------------------------|
| `timeout_ms`         | `100`   | Délai maximal par requête transmis à l’adaptateur de solveur actif. |
| `max_guards`         | `10`    | Ignore l’analyse SMT lorsque le nombre de gardes dépasse cette limite — se replie sur le verdict purement syntaxique avec `skipped: true`. |
| `extract_witnesses`  | `true`  | Indique si les contre-exemples SAT sont exposés en tant qu’entrées `SmtWitness`. |
| `detect_redundancy`  | `true`  | Indique si la passe de redondance s’exécute conjointement avec la couverture. |

## Génération de témoins {#witness-generation}

Pour tout filtrage non exhaustif, le compilateur est conçu pour produire un
exemple *concret* d’une valeur non couverte — pas simplement « incomplet ».
Comme indiqué plus haut, la vérification d’exhaustivité elle-même ne s’est pas
déclenchée lors des tests directs aujourd’hui ; l’exemple de format de témoin
de cette section a donc été retiré avec l’autre plutôt que de laisser
affichée la sortie d’une vérification qui ne s’exécute pas actuellement.

L’IDE expose le témoin en temps réel via le LSP.

## Performances {#performance}

L’algorithme d’utilité est typiquement en O(n²) et mémoïsé à travers les
expressions `match` via un cache LRU. Budgets cibles : moins de 10 ms pour les
filtrages typiques, moins de 100 ms pour les filtrages profondément imbriqués
comportant des dizaines de motifs « ou ».

## Motifs irréfutables {#irrefutable-patterns}

Dans `let` et les paramètres de fonction, le motif doit correspondre à chaque
valeur du type (irréfutable). `Point { x, y }` est irréfutable (les
enregistrements n’ont qu’une seule forme) ; `Shape.Circle { .. }` ne l’est pas
(c’est une variante parmi plusieurs).

## Voir aussi {#see-also}

- **[Fonctions](/fr/docs/language/functions)** — comment l’exhaustivité
  interagit avec `ensures` et la totalité.
- **[Types de raffinement](/fr/docs/language/refinement-types)** — restreindre
  une liaison via son motif de garde.
- **[Types dépendants](/fr/docs/language/dependent-types)** — filtrage par
  motif indexé par la longueur et la forme.
- **[Recettes → motifs de raffinement](/fr/docs/cookbook/refinements)**.