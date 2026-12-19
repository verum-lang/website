---
sidebar_position: 25
title: "core.action — exécutions Diakrisis côté DC"
description: "La moitié centrée sur les dépendances (DC) de la dualité AC/OC. Articulations, exécutions, primitives ε, monades, ludique et canonisation de jauge."
status: regression-only
slug: "/fr/docs/stdlib/action"
locale: "fr"
canonicalId: "stdlib/action"
canonicalSha256: "373cfe1cb9ba41ed"
---

# `core.action` — les exécutions Diakrisis côté DC {#core-action-the-dc-side-diakrisis-enactments}

Le module `core.action` est la moitié **centrée sur les dépendances (DC)**
de la dualité AC/OC de Verum. Là où `core.math` fournit les *objets* —
articulations, théorèmes, structures mathématiques — `core.action`
fournit les *actions* : l’enregistrement opérationnel de *quelle primitive ε
a été activée* pour chaque articulation.

Les deux moitiés sont reliées par le théorème 108.T de Diakrisis (la
dualité de Morita AC/OC) : chaque articulation `α` possède une exécution
canonique `ε(α)`, et chaque exécution porte une articulation unique.
L’adjonction α ⊣ ε est réalisée dans Verum via la paire d’opérateurs
`epsilon` / `alpha_of`, avec l’identité d’unité appliquée par le noyau et
l’identité de co-unité attestée à une canonisation de jauge près.

Pour la présentation conceptuelle, voir
[Vérification → actic-dual](../verification/actic-dual.md). Cette
page documente l’interface réelle de la bibliothèque standard.

## 1. Les sept primitives ε {#1-the-seven-ε-primitives}

Le côté DC reconnaît sept primitives ε canoniques — les
verbes opérationnels par lesquels une articulation peut être activée :

```verum
public type Primitive is
    EpsilonMath        // articuler un énoncé mathématique
  | EpsilonCompute     // effectuer un calcul
  | EpsilonObserve     // enregistrer une observation
  | EpsilonProve       // construire une preuve
  | EpsilonDecide      // prendre une décision (algorithmique)
  | EpsilonTranslate   // traduire entre présentations
  | EpsilonConstruct   // construire un témoin
  | EpsilonClassify;   // classer un élément dans une taxonomie
```

Chaque variante porte le préfixe `Epsilon`, et il y en a HUIT —
`EpsilonClassify` est facile à oublier lors de l’écriture d’un `match` exhaustif.

Chaque action du système se relève vers *exactement une* primitive. La
porte d’audit `verum audit --epsilon` énumère chaque marqueur
`@enact(epsilon = ...)` regroupé par primitive — l’équivalent
côté DC de `--framework-axioms`.

## 2. Les quatre types fondamentaux {#2-the-four-core-types}

```verum
// Une exécution est une SÉQUENCE NOMMÉE de primitives avec un rang
// d’activation et l’articulation qu’elle décharge — pas une primitive unique
// accompagnée d’un certificat.
public type Enactment is {
    name:            Text,
    steps:           List<Primitive>,
    activation_rank: Int,
    articulation:    Articulation,
};

// Le troisième champ est `lineage`, et non `payload`.
public type Articulation is {
    framework: Text,                // par ex. "lurie_htt"
    citation:  Text,                // par ex. "HTT 6.2.2.7"
    lineage:   Text,
};

// Huit effets nommés d’après la MONADE que chacun désigne.
public type EffectKind is
    PureEffect
  | ReaderEffect
  | WriterEffect
  | ProbabilityEffect
  | ListEffect
  | StateEffect
  | ExceptionEffect
  | IoEffect;
```

`Enactment` associe une `Articulation` (ce qui est affirmé) à une
`Primitive` (comment elle est activée), ainsi qu’un certificat de
vérification optionnel et un témoin de classe d’équivalence canonique de
jauge pour l’identité de co-unité.

## 3. Protocoles de monades — l’infrastructure catégorique {#3-monad-protocols-the-categorical-infrastructure}

`core.action` fournit un petit ensemble de protocoles de monades utilisés par les
primitives ε pour se composer :

```verum
public type Monad is protocol {
    type T<A>;
    fn pure<A>(x: A) -> Self.T<A>;
    fn bind<A, B>(m: Self.T<A>, f: fn(A) -> Self.T<B>) -> Self.T<B>;
};

public type StrongMonad is protocol extends Monad {
    fn strength<A, B>(a: A, m: Self.T<B>) -> Self.T<(A, B)>;
};

public type Commutative is protocol {};
```

Plus une monade par primitive dans `core/action/monads/` :

| Fichier | Monade | Rôle |
|------|-------|--------------|
| `monads/state.vr` | `State<S, A>` | transmettre un état de type `S` d’un calcul au suivant et produire une valeur de type `A` |
| `monads/writer.vr` | `WriterM<W>` | accumuler un journal tout au long des chaînes d’exécution |
| `monads/reader.vr` | `ReaderM<R>` | propager un environnement à travers les exécutions |
| `monads/nondeterm.vr` | `Nondeterm<A>` | énumérer dans l’ordre des alternatives finies |
| `monads/io.vr` | `IoM` | effet d’E/S à l’exécution |
| `monads/either.vr` | `EitherM<E>` | monade de gestion d’échecs |

`state_run` renvoie la valeur calculée suivie de l’état final. Dans cet exemple, `state_modify` incrémente l’entrée et `state_bind` transmet l’état mis à jour à `state_get`. L’appel `value_and_state(18)` renvoie `(20, 20)`.

```verum
mount core.action.monads.state.{State, state_bind, state_get, state_modify, state_run};

fn add_two(value: Int) -> Int { value + 2 }

fn read_updated(_unit: ()) -> State<Int, Int> { state_get<Int>() }

fn value_and_state(initial: Int) -> (Int, Int) {
    let update: State<Int, ()> = state_modify(add_two);
    state_run(state_bind(update, read_updated), initial)
}
```

`state_get` duplique la valeur entrante via son implémentation de `Clone`. Un clone peut transporter une référence partagée déjà stockée dans cette valeur. Renvoyer une référence vers un champ en ligne de l’état survivrait à l’invocation et est rejeté. Si le même calcul local est passé deux fois à `state_run`, le second appel peut signaler une écriture possible. Pour un calcul copiable, liez sa seconde copie avant le premier appel.

`nondeterm_map(m, f)` appelle `f` une fois par candidat et préserve leur ordre.
`nondeterm_bind(m, f)` concatène les alternatives renvoyées par chaque appel dans
le même ordre. Les alternatives vides ne contribuent aucune valeur. Les deux fonctions infèrent
le type appelable à partir d’une fonction nommée ou d’une fermeture. Une référence renvoyée
à partir d’une entrée ou d’une capture doit vivre au moins aussi longtemps que le résultat qui la stocke.

`nondeterm_strength` et `prob_strength` empruntent leur entrée partagée et appellent
son implémentation de `Clone` pour chaque alternative. Les alternatives conservent
leur ordre et chaque probabilité garde son poids. Si un clone contient une
référence à sa source, maintenez la source en vie pendant l’utilisation du résultat.
`prob_bind` multiplie chaque poids externe par le poids du résultat interne
correspondant. `writer_bind` combine la sortie précédente avec la sortie du rappel
dans cet ordre.

## 4. Ludique — structure de preuve interactive {#4-ludics-interactive-proof-structure}

`core.action` fournit une couche de **ludique** (la théorie de la preuve fondée
sur l’interaction de Girard) qui expose les *jeux* comme des objets de première classe :

```verum
public type Locus is protocol { ... };
public type Design is protocol { ... };
public type Dessein is protocol {};

// Deux lieux et les sites de corécursion parcourus par une vérification de productivité.
public type LazyDesign is {
    source_locus: Text,
    target_locus: Text,
    corec_calls:  List<CorecursiveCall>,
};
```

Trois verdicts associés :

| Verdict | Signification |
|---------|---------|
| `CutElimVerdict` | l’élimination des coupures termine-t-elle sur ce dessein ? |
| `OrthogonalityVerdict` | le dessein est-il orthogonal à son dual ? |
| `AuditVerdict` | le dessein respecte-t-il l’invariant d’audit ? |

La couche ludique est utilisée par la stratégie de vérification `coherent`
([gradual-verification](../verification/gradual-verification.md))
pour reconnaître les jeux bidirectionnels α/ε.

## 5. Canonisation de jauge — le témoin de co-unité {#5-gauge-canonicalisation-the-counit-witness}

La canonisation remplace chaque suite d’étapes `EpsilonObserve` consécutives
par une seule observation et préserve l’ordre des autres primitives.
Une exécution vide devient l’identité de rang zéro pour son articulation
d’origine. Une exécution non vide conserve son rang et son articulation.

`gauge_equivalent` compare les rangs d’activation et les séquences ordonnées de
primitives de deux formes canoniques. Lisez le rang avec `activation_rank()`,
la longueur avec `step_count()` et une primitive individuelle avec `step(index)`.
Les indices commencent à zéro. Un indice hors de la séquence renvoie `Maybe.None`.

```verum
public fn canonicalise(e: Enactment) -> Enactment;
public fn gauge_equivalent(a: Enactment, b: Enactment) -> Bool;
public fn is_canonical(e: Enactment) -> Bool;
public fn canonical_size(e: Enactment) -> Int;
public fn canonicalise_idempotent(e: Enactment) -> Bool;
```

La porte d’audit `verum audit --round-trip` parcourt l’aller-retour
α ⊣ ε de chaque théorème et rapporte l’appartenance aux classes d’équivalence
canoniques de jauge.

## 6. ConsistencyReport + CoherenceMonitor {#6-consistencyreport-coherencemonitor}

Deux autres types de données exposent la surface d’*audit* côté DC :

```verum
// Tous deux ont pour portée UNE SEULE epsilon, et tous deux comptent au lieu de collecter.
public type ConsistencyReport is {
    epsilon:          Text,
    declared_count:   Int,
    consistent_count: Int,
    divergent_count:  Int,
};

public type CoherenceMonitor is {
    epsilon:        Primitive,
    representative: Maybe<Enactment>,   // la première exécution cohérente
    consistent:     Int,
    divergent:      Int,
};

public fn gauge_consistency(epsilon: Primitive, observed: List<Enactment>)
    -> ConsistencyReport;
public fn monitor_new(epsilon: Primitive) -> CoherenceMonitor;
```

Aucun des deux types n’agrège entre primitives : un rapport concerne une seule
ε, nommée dans son propre champ `epsilon`, et les comptes sont des `Int` plutôt
que des listes de décomptes par primitive ou par cadre. Il n’existe pas de
liste `gauge_violations` — une divergence incrémente `divergent_count`,
et l’exécution conservée est `representative`, la première exécution cohérente
à l’aune de laquelle les autres ont été jugées.

## 7. Références croisées {#7-cross-references}

- [Vérification → actic-dual](../verification/actic-dual.md) —
  le théorème de dualité.
- [Vérification → gradual-verification](../verification/gradual-verification.md)
  — les stratégies `coherent_static` / `coherent_runtime` / `coherent`
  qui consomment `core.action`.
- [Outillage → CLI](../tooling/cli.md#audit-subcommands) — les
  portes d’audit `--epsilon` et `--coherent`.
- [Vérification → coherence](../verification/coherence.md) — la
  couche de cohérence opérationnelle.
- [Stdlib → math](./math.md) — le pendant côté AC (les
  *objets* que ciblent les exécutions).
