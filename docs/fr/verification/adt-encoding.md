---
sidebar_position: 8
title: "Types de données algébriques"
description: "Documentation Verum : Types de données algébriques."
locale: "fr"
canonicalId: "verification/adt-encoding"
canonicalSha256: "24bfc98ec70b2be0"
slug: "/fr/docs/verification/adt-encoding"
---

# Types de données algébriques {#algebraic-data-types}

La couche de vérification de Verum encode les types à variantes déclarés
(`type T is A | B | C;`) à l'aide de deux familles complémentaires
d'axiomes SMT : la **disjonction deux à deux** et l'**exhaustivité**.
Ensemble, elles fournissent à la couche SMT une information complète sur
les habitants de la sorte de variante sans introduire de type ADT dédié
dans le contexte du solveur — l'encodage repose entièrement sur des
constantes entières non interprétées, ce qui maintient chaque requête SMT
dans une combinaison de théories bien maîtrisée par les moteurs.

Cette page décrit l'encodage, les assertions qu'il prend en charge et
les axiomes que le vérificateur émet pour votre compte.

## Démarrage rapide {#quick-start}

Définissez un type somme (`Shape`) et une fonction pure à filtrage
exhaustif (`shape_weight`) dont les constructeurs et projections se
traduisent proprement en types de données algébriques SMT :

```verum
type Shape is Circle(Int) | Rect(Int, Int);

pure fn shape_weight(s: &Shape) -> Int {
    match s {
        Shape.Circle(r) => r * r,
        Shape.Rect(w, h) => w * h,
    }
}

fn main() {
    let c = Shape.Circle(5);
    let r = Shape.Rect(4, 6);
    assert_eq(shape_weight(&c), 25);
    assert_eq(shape_weight(&r), 24);
    print(f"adt-encoding ok: c={shape_weight(&c)}, r={shape_weight(&r)}");
}
```

## Le contrat d'encodage {#the-encoding-contract}

Pour chaque déclaration de variante de portée module

```verum
public type Color is Red | Green | Blue;
```

le vérificateur émet — avant de vérifier tout théorème du module — deux
familles de faits :

### 1. Disjonction deux à deux {#1-pairwise-disjointness}

Un axiome par paire distincte de constructeurs :

```
Color.Red   != Color.Green
Color.Red   != Color.Blue
Color.Green != Color.Blue
```

*N* constructeurs produisent *N·(N−1)/2* axiomes. Ceux-ci sont affirmés
sur le solveur dans `ProofSearchEngine::try_smt_discharge` aux côtés des
clauses `requires` utilisateur et des invariants de la bibliothèque
standard.

### 2. Exhaustivité {#2-exhaustiveness}

Pour chaque paramètre de théorème `p: Color`, l'hypothèse

```
p == Color.Red || p == Color.Green || p == Color.Blue
```

est ajoutée à l'ensemble d'hypothèses de l'obligation avant l'envoi du
but au solveur. Combinée à la disjonction deux à deux, elle garantit que
le solveur sait que :

* `p` prend exactement l'une des valeurs de constructeur déclarées, et
* ces valeurs sont mutuellement distinctes.

L'exhaustivité est émise paramètre par paramètre — les paramètres typés
par des types qui ne sont pas des variantes ne reçoivent rien de
supplémentaire.

## Ce que vous pouvez prouver {#what-you-can-prove}

L'encodage prend en charge toute assertion exprimable sur des variantes
nullaires (énumérations) :

### Réflexivité et identité {#reflexivity-and-identity}

```verum
theorem ctor_reflex(): Color.Red == Color.Red { proof by auto }
```

### Distinction {#distinctness}

```verum
theorem red_ne_green(): Color.Red != Color.Green { proof by auto }
```

Utilise un axiome de disjonction.

### Exhaustivité {#exhaustiveness}

```verum
theorem color_enum(c: Color):
    c == Color.Red || c == Color.Green || c == Color.Blue
{ proof by auto }
```

Utilise l'hypothèse d'exhaustivité pour `c`.

### Élimination de cas par négation {#negation-based-case-elimination}

```verum
theorem non_red_implies(c: Color) requires c != Color.Red:
    c == Color.Green || c == Color.Blue
{ proof by auto }
```

Dérive de l'exhaustivité combinée au `requires`.

### Filtrage par motif sur les variantes {#pattern-matching-over-variants}

```verum
fn color_to_int(c: Color) -> Int
    ensures result == 1 || result == 2 || result == 3
{
    match c {
        Color.Red => 1,
        Color.Green => 2,
        Color.Blue => 3,
    }
}
```

Le traducteur de `match` abaisse vers une chaîne `ite` en s'appuyant sur
les axiomes de disjonction pour propager l'identité du constructeur dans
chaque branche.

## Portée et limites {#scope-and-limits}

**Dans le périmètre** (automatisation complète) :

* Variantes nullaires — `type T is A | B | C;` sans charge utile.
* Assertions d'égalité / de distinction deux à deux.
* Assertions d'exhaustivité sur les constructeurs déclarés.
* Expressions `match` avec discriminants littéraux ou références de
  constructeur.
* Combinaisons des éléments ci-dessus — chaînes `requires`/`ensures`,
  conjonctions, disjonctions, implications.

**Limitations actuelles** (non prises en charge par l'encodage de constructeurs nullaires) :

* Variantes avec arguments de charge utile — `Maybe.Some(T)`,
  `Cons(T, List<T>)`. L'encodage actuel peut énoncer
  `Maybe.None != Maybe.Some` parce que les références de constructeur
  sont des symboles SMT distincts, mais il ne peut pas décomposer un
  terme `Maybe.Some(v)` ni raisonner sur `v`.
* Égalité structurelle modulo les arguments de constructeur — deux termes
  `Cons(1, [2,3])` étant égaux parce que leurs composants le sont.
* Principes de récursion inductive — `∀c: T. P(c)` réduit à un
  raisonnement cas par cas.

Pour ces assertions, utilisez la stratégie `@verify(certified)` ou un
corps `proof by induction` avec des corps de cas explicites ; la couche
solveur sous-jacente prend en charge nativement les types de données ADT
(activée via le chemin SyGuS à `@verify(synthesize)`). Verum émet
également de véritables types de données SMT pour `Type::Variant` via le
traducteur de types — chaque variante devient un constructeur doté de
champs typés par la charge utile, et les types à variantes
structurellement identiques sont mis en cache vers la même sorte.

## Comment le registre est peuplé {#how-the-registry-is-populated}

Au début de chaque passe de vérification de preuve,
`proof_verification::variants::ProofVariants::collect` parcourt les
déclarations `ItemKind::Type` locales et montées publiquement dotées
d'un corps `TypeDeclBody::Variant`, puis `ProofVariants::register_theorems`
peuple le `ProofSearchEngine` :

1. **Variantes nullaires finies locales** (`FiniteVariant::from_declaration`
   avec `constructors.len() > 1`) sont enregistrées via
   `engine.register_local_variant(finite)`, fournissant la disjonction
   deux à deux des constructeurs et l'exhaustivité fermée dans chaque
   contexte solveur `try_smt_discharge`.
2. **Autres types à variantes** sont enregistrés via
   `engine.register_variant_type(name, constructors)` et consultés par
   la passe d'élaboration d'hypothèses lorsqu'un paramètre de théorème
   est typé comme une variante.

Aucun codage en dur de la bibliothèque standard — la même machinerie
s'applique indistinctement aux types définis par l'utilisateur, aux types
de la bibliothèque standard (`Maybe`, `Result`) et aux types de corpus
externes.

## Correction (Soundness) {#soundness}

L'encodage est conservateur par construction :

* Les axiomes de disjonction énoncent `T.A != T.B` — cela est correct
  pour toute interprétation qui associe des valeurs distinctes à des
  constructeurs syntaxiques distincts, ce qui correspond à la sémantique
  déclarée du langage.
* Les axiomes d'exhaustivité énoncent une disjonction sur les
  constructeurs déclarés — correct pour tout type à variante fermé.
  Verum ne possède pas de variantes ouvertes ou extensibles à cette
  couche.
* Les assertions fausses échouent :
  `theorem missing_blue(c: Color): c == Color.Red || c == Color.Green { proof by auto }`
  (omettant `Color.Blue`) signale correctement un contre-exemple
  `c = Color.Blue`.

Des tests de régression de correction sur des théorèmes faux vérifient
que l'omission de tout constructeur déclaré entraîne le rejet de
l'obligation avec la variante manquante comme contre-exemple.

## Pointeurs d'implémentation {#implementation-pointers}

* Module `proof_verification::variants` (`crates/verum_compiler/src/phases/proof_verification/variants.rs`) :
  * `ProofVariants::collect(module, mounted)` — collecte les déclarations de variantes locales et montées.
  * `ProofVariants::register_theorems(engine)` — enregistre les variantes locales finies et les types à variantes sur le moteur de recherche de preuve.
  * `ProofVariants::register_reflection(registry)` — enregistre les noms de types à variantes pour la réflexion des raffinements.
* Module `proof_search` :
  * `ProofSearchEngine::register_local_variant` — enregistrement de la disjonction et de l'exhaustivité des variantes finies.
  * `ProofSearchEngine::register_variant_type` — registre des variantes.
  * `try_smt_discharge` — site d'assertion.
* Module `translate` :
  * La branche d'accès aux champs désambiguïse `Type.Variant` (récepteur
    en majuscule) de l'accès à un champ d'enregistrement, afin que les
    deux côtés de `c == Color.Red` dénotent le même symbole SMT.

## Pour aller plus loin {#further-reading}

* [Routage SMT](smt-routing.md) — comment les adaptateurs de solveur sont
  répartis.
* [Réflexion des raffinements](refinement-reflection.md) — dépliage des
  fonctions utilisateur au niveau du solveur.
* [Preuves](proofs.md) — surface des tactiques et formes des corps de
  preuve.
