---
sidebar_position: 25
title: "core.action — exécutions Diakrisis côté DC"
description: "La moitié centrée sur les dépendances (DC) de la dualité AC/OC. Articulations, exécutions, primitives ε, monades, ludique et canonisation de jauge."
status: regression-only
slug: "/fr/docs/stdlib/action"
locale: "fr"
canonicalId: "stdlib/action"
canonicalSha256: "4d1dee639d8c8bf5"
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

## 1. Les huit primitives ε {#1-the-eight-ε-primitives}

Le côté DC reconnaît huit primitives ε — les sept primitives canoniques
Actic de Diakrisis plus `EpsilonClassify` pour la classification
d’ontologies :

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

Chaque variante porte le préfixe `Epsilon`, et il y en a huit au total —
`EpsilonClassify` doit être traité aux côtés des sept primitives classiques
dans un `match` exhaustif.

Chaque action du système se relève vers *exactement une* primitive. La
porte d’audit `verum audit --epsilon` énumère chaque marqueur
`@enact(epsilon = ...)` regroupé par primitive — l’équivalent
côté DC de `--framework-axioms`.

## 2. Les quatre types fondamentaux {#2-the-four-core-types}

Aux côtés de `Primitive` ci-dessus, `core.action` définit trois types de
données fondamentaux — `Enactment` (`core.action.enactments`),
`Articulation` (`core.action.articulation`) et `EffectKind`
(`core.action.effects`) :

```verum
// Une exécution est une séquence nommée de primitives avec un rang
// d’activation et l’articulation qu’elle met en œuvre.
public type Enactment is {
    name:            Text,
    steps:           List<Primitive>,
    activation_rank: Int,
    articulation:    Articulation,
};

public type Articulation is {
    framework: Text,                // par ex. "lurie_htt"
    citation:  Text,                // par ex. "HTT 6.2.2.7"
    lineage:   Text,
};

// Huit effets nommés d’après la famille de monades que chacun désigne.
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

`Enactment` associe une `Articulation` (ce qui est affirmé) à sa liste
ordonnée `steps: List<Primitive>` (comment elle est exécutée) et à
`activation_rank: Int`. La canonisation de jauge pour l’identité de
co-unité est fournie séparément par `core.action.gauge.canonicalise`.

## 3. Protocoles de monades — l’infrastructure catégorique {#3-monad-protocols-the-categorical-infrastructure}

`core.action.effects` fournit trois protocoles de monades utilisés par le
catalogue d’effets de Kleisli :

```verum
public type EffectMonad is protocol {
    fn pure<A>(self, a: A) -> Self;
    fn bind<A, B>(self, f: fn(A) -> Self) -> Self;
};

public type StrongMonad is protocol {
    fn strength<A, B>(self, a: A) -> Self;
};

public type Commutative is protocol {};
```

Les types de données concrets de monades et leurs opérateurs autonomes
résident dans `core/action/monads/` :

| Fichier | Type | Rôle |
|------|-------|--------------|
| `monads/pure.vr` | `Pure<A>` | monade identité `Identity(A)` (commutative) |
| `monads/reader.vr` | `Reader<R, A>` | propager un environnement en lecture seule `R` à travers les exécutions (commutative) |
| `monads/writer.vr` | `Writer<W, A>` | accumuler une sortie monoïdale `W` le long des chaînes d’exécution (commutative lorsque `W` est commutatif) |
| `monads/state.vr` | `State<S, A>` | transmettre un état de type `S` d’un calcul au suivant et produire une valeur de type `A` (non commutative) |
| `monads/probability.vr` | `Probability<A>` | distributions discrètes finies pondérées (commutative sous tenseur indépendant) |
| `monads/quantum.vr` | `Quantum<A>` | monade d’effet quantique pondérée par amplitudes |
| `monads/nondeterm.vr` | `Nondeterm<A>` | énumérer dans l’ordre des alternatives finies (commutative) |
| `monads/exception.vr` | `Exception<E, A>` | monade d’échec court-circuitante `Throw(E) \| Done(A)` (non commutative) |
| `monads/io.vr` | `Io<A>` | effet d’E/S différé à l’exécution (non commutative) |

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
public type Locus is protocol {
    fn is_positive(self) -> Bool;
};

public type Design is protocol {
    fn source(self) -> Locus;
    fn target(self) -> Locus;
};

public type Dessein is protocol {};

// Deux lieux et les sites de corécursion parcourus par une vérification de productivité.
public type LazyDesign is {
    source_locus: Text,
    target_locus: Text,
    corec_calls:  List<CorecursiveCall>,
};
```

Deux verdicts à profondeur bornée dans `core.action.ludics_lazy` :

| Verdict | Variantes et signification |
|---------|--------------------|
| `CutElimVerdict` | `Normalised { steps_taken: Int }` / `DepthExceeded` / `NotBisimilar` — résultat de `bounded_cut_elim` (profondeur par défaut `CUT_ELIM_DEFAULT_DEPTH = 1000`). |
| `OrthogonalityVerdict` | `Orthogonal` / `NonOrthogonal` / `DepthBoundReached` — résultat de `orthogonal`. |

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

## 6. AuditVerdict, ConsistencyReport et CoherenceMonitor {#6-auditverdict-consistencyreport-and-coherencemonitor}

`core.action.verify` expose la couche d’*audit* côté DC :

```verum
public type AuditVerdict is
    Consistent
  | TooWeak
  | TooStrong
  | GaugeMismatch;

// Tous deux ont pour portée une seule epsilon, et tous deux comptent au lieu de collecter.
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

public fn verify_epsilon(declared: Primitive, observed: Enactment)
    -> AuditVerdict;
public fn gauge_consistency(epsilon: Primitive, observed: List<Enactment>)
    -> ConsistencyReport;
public fn monitor_new(epsilon: Primitive) -> CoherenceMonitor;
public fn monitor_observe(m: &mut CoherenceMonitor, e: Enactment) -> Bool;
public fn monitor_report(m: &CoherenceMonitor) -> ConsistencyReport;
public fn monitor_is_coherent(m: &CoherenceMonitor) -> Bool;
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
