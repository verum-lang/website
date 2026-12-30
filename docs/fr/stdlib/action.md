---
sidebar_position: 25
title: "core.action — exécutions Diakrisis côté DC"
description: "La moitié centrée sur les dépendances (DC) de la dualité AC/OC : primitives ε, articulations, exécutions, canonisation de jauge, monades de Kleisli, ludique bornée et suivi de cohérence."
status: partial
status_detail: "Les tests de conformité de l'interpréteur réussissent sur l'ensemble des sous-modules de core.action (primitives, articulation, enactments, gauge, verify, effects, ludics, ludics_lazy et les suites de monades : candidates, exception, nondeterm, probability, pure, quantum, reader, state, writer) ; gauge et verify disposent également de preuves LLVM natives. Les combinateurs bind sur pointeurs de fonction restent soumis aux restrictions de bornes d'effets."
slug: "/fr/docs/stdlib/action"
locale: "fr"
canonicalId: "stdlib/action"
canonicalSha256: "0ebb53968438168a"
---

# `core.action` — les exécutions Diakrisis côté DC {#core-action-the-dc-side-diakrisis-enactments}

`core.action` est la moitié **centrée sur les dépendances (DC)** de la
dualité AC/OC de Verum. Là où [`core.math`](./math.md) définit les *objets* —
articulations, théorèmes et structures mathématiques — `core.action`
définit les *actions* : l’enregistrement opérationnel des primitives ε
activées, la manière dont les exécutions se composent et se canonisent à
une jauge près, la manière dont les familles de monades de Kleisli
classent la cohérence concurrente, et la manière dont les interactions de
ludique bornée décident l’orthogonalité.

- **Couche d’anneaux :** Anneau 3 (`runtime`) dans `core/rings.toml`.
- **Chemin de montage :** `core.action` (sous-modules `primitives`,
  `articulation`, `enactments`, `gauge`, `verify`, `effects`, `ludics`,
  `ludics_lazy` et `monads`).
- **Quand choisir `core.action` plutôt que ses alternatives :** utilisez
  `core.action` pour les enregistrements d’exécution opérationnels,
  l’équivalence de jauge, les audits de primitives ε, les modèles de lois de
  monades de Kleisli et l’élimination des coupures en ludique. Pour
  l’injection de dépendances applicative, utilisez
  [`core.context`](./context.md) ; pour les conteneurs courants et la
  gestion d’erreurs, utilisez `List`, `Maybe` et `Result` dans
  [`core.base`](./base.md).

Les deux moitiés de la dualité AC/OC sont reliées par le théorème 108.T de
Diakrisis (dualité de Morita AC/OC) : chaque `Articulation` α possède une
auto-exécution syntaxique canonique `epsilon(α)`, et chaque `Enactment`
porte une `Articulation` unique récupérée par `alpha_of(e)`. L’identité
d’unité `α ⊣ ε` vaut directement, et l’identité de co-unité est attestée
à une canonisation de jauge près via `core.action.gauge`.

Pour les fondements conceptuels, voir
[Vérification → actic-dual](../verification/actic-dual.md).

## Choisir un sous-module de `core.action` {#choosing-an-action-submodule}

| Objectif | Commencer par | Types clés et points d’entrée |
|---|---|---|
| Enregistrer des primitives ε, composer des exécutions et vérifier la cohérence de jauge | `primitives`, `articulation`, `enactments`, `gauge`, `verify` | `Primitive`, `Articulation`, `Enactment`, `canonicalise`, `gauge_equivalent`, `CoherenceMonitor`, `ConsistencyReport` |
| Classifier la commutativité des effets et les lois des monades de Kleisli | `effects`, `monads` | `EffectMonad`, `StrongMonad`, `Commutative`, `EffectKind`, modèles concrets `Pure`/`Reader`/`Writer`/`State`/`Io` |
| Vérifier l’orthogonalité et l’élimination des coupures en ludique bornée à la Girard | `ludics`, `ludics_lazy` | `Locus`, `Design`, `LazyDesign`, `bounded_cut_elim`, `OrthogonalityVerdict` |
| Injection de dépendances applicative ou gestion d’erreurs courante (hors enregistrements Diakrisis) | [`core.context`](./context.md) / [`core.base`](./base.md) | `using [...]` / `provide`, `Maybe<T>`, `Result<T, E>` |

## Aperçu des modules {#module-overview}

| Sous-module | Rôle |
| --- | --- |
| `core.action.primitives` | Huit primitives ε (`Primitive`), étiquettes textuelles canoniques et six prédicats de classification |
| `core.action.articulation` | Enregistrements `Articulation`, constructeurs Actic bruts, égalité structurelle et formatage |
| `core.action.enactments` | Composition d’`Enactment` (`compose`, `enact_then`, `enact_par`), modalité d’activation, autopoïèse et opérateurs d’adjonction `α ⊣ ε` |
| `core.action.gauge` | Canonisation de jauge (`canonicalise`), test d’équivalence (`gauge_equivalent`) et prédicats d’idempotence |
| `core.action.verify` | Verdicts d’audit (`AuditVerdict`), `gauge_consistency` par lot et `CoherenceMonitor` en continu |
| `core.action.effects` | Protocoles de monades de Kleisli (`EffectMonad`, `StrongMonad`, `Commutative`), `EffectKind`, `EffectEpsilon` et théorèmes de commutativité |
| `core.action.ludics` | Protocoles de ludique à la Girard (`Locus`, `Design`, `Dessein`), garde-fous d’élimination bornée des coupures et théorèmes d’orthogonalité |
| `core.action.ludics_lazy` | `LazyDesign` co-inductif, `CUT_ELIM_DEFAULT_DEPTH`, `bounded_cut_elim` et `OrthogonalityVerdict` trivalent |
| `core.action.monads` | Monades fortes concrètes (`Pure`, `Reader`, `Writer`, `State`, `Probability`, `Quantum`, `Exception`, `Nondeterm`, `Io`) avec modèles de lois du premier ordre |

## Démarrage rapide {#quick-start}

```verum
mount core.action.primitives.{Primitive};
mount core.action.articulation.{articulation_new};
mount core.action.enactments.{
    alpha_epsilon_alpha_roundtrip,
    compose,
    epsilon,
    is_adjoint,
    primitive_enact,
};
mount core.action.gauge.{canonicalise, gauge_equivalent};
mount core.action.verify.{monitor_is_coherent, monitor_new, monitor_observe, monitor_report};

fn main() {
    // 1. Attester l'aller-retour d'adjonction α ⊣ ε
    let alpha = articulation_new("lurie_htt", "HTT 6.2.2.7", "descent");
    let self_enacted = epsilon(alpha.clone());
    assert(is_adjoint(alpha.clone(), self_enacted));
    assert(alpha_epsilon_alpha_roundtrip(alpha));

    // 2. Composer des exécutions primitives et canoniser les observations consécutives
    let obs_twice = compose(
        primitive_enact(Primitive.EpsilonObserve),
        primitive_enact(Primitive.EpsilonObserve),
    );
    let obs_once = primitive_enact(Primitive.EpsilonObserve);
    assert(gauge_equivalent(obs_twice.clone(), obs_once.clone()));
    assert_eq(canonicalise(obs_twice.clone()).step_count(), 1);

    // 3. Suivre la cohérence de jauge sur un flux d'exécutions
    let mut mon = monitor_new(Primitive.EpsilonObserve);
    assert(monitor_observe(&mut mon, obs_twice));
    assert(monitor_observe(&mut mon, obs_once));
    assert(monitor_is_coherent(&mon));
    assert_eq(monitor_report(&mon).consistent_count, 2);
}
```

## 1. Primitives et articulations {#1-primitives-and-articulations}

### `core.action.primitives` {#core-action-primitives}

Le côté DC reconnaît huit primitives ε — les sept primitives Actic
canoniques de Diakrisis plus `EpsilonClassify` pour les tâches de
classification ontologique (subsomption, vérification d’instance et
parcours de taxonomie). Chaque variante porte le préfixe `Epsilon` et doit
être traitée dans un `match` exhaustif :

```verum
@derive(Clone)
public type Primitive is
    EpsilonMath
  | EpsilonCompute
  | EpsilonObserve
  | EpsilonProve
  | EpsilonDecide
  | EpsilonTranslate
  | EpsilonConstruct
  | EpsilonClassify;
```

`Primitive` implémente `Clone`, `Copy`, `PartialEq`, `Eq`, `Display`
(affiche l’étiquette ε canonique issue de `primitive_as_text`) et `Debug`
(affiche le nom de la variante).

| Variante | `primitive_as_text` | Prédicat(s) de classification renvoyant `true` | Rôle |
| --- | --- | --- | --- |
| `Primitive.EpsilonMath` | `"ε_math"` | `is_constructive` | Articuler une proposition mathématique |
| `Primitive.EpsilonCompute` | `"ε_compute"` | `is_constructive` | Effectuer un calcul |
| `Primitive.EpsilonObserve` | `"ε_observe"` | `is_observational` | Enregistrer une observation |
| `Primitive.EpsilonProve` | `"ε_prove"` | `is_proof_producing` | Construire une preuve |
| `Primitive.EpsilonDecide` | `"ε_decide"` | `is_decision_point` | Prendre une décision algorithmique |
| `Primitive.EpsilonTranslate` | `"ε_translate"` | `is_translation` | Mettre en correspondance des présentations |
| `Primitive.EpsilonConstruct` | `"ε_construct"` | `is_constructive` | Bâtir un témoin explicite |
| `Primitive.EpsilonClassify` | `"ε_classify"` | `is_classification` | Classer au sein d’une ontologie ou taxonomie |

| Fonction | Signature | Comportement |
| --- | --- | --- |
| `primitive_as_text` | `fn(e: Primitive) -> Text` | Étiquette Unicode ε canonique (`"ε_math"`, `"ε_compute"`, …) |
| `is_observational` | `fn(e: Primitive) -> Bool` | `true` uniquement pour `EpsilonObserve` |
| `is_constructive` | `fn(e: Primitive) -> Bool` | `true` pour `EpsilonConstruct`, `EpsilonMath` et `EpsilonCompute` |
| `is_proof_producing` | `fn(e: Primitive) -> Bool` | `true` uniquement pour `EpsilonProve` |
| `is_decision_point` | `fn(e: Primitive) -> Bool` | `true` uniquement pour `EpsilonDecide` |
| `is_translation` | `fn(e: Primitive) -> Bool` | `true` uniquement pour `EpsilonTranslate` |
| `is_classification` | `fn(e: Primitive) -> Bool` | `true` uniquement pour `EpsilonClassify` |
| `primitive_eq` | `fn(a: Primitive, b: Primitive) -> Bool` | Égalité par comparaison d’étiquette ε canonique |

La porte d’audit CLI `verum audit --epsilon` énumère chaque marqueur
`@enact(epsilon = ...)` regroupé par primitive — le pendant côté DC de
`--framework-axioms`.

### `core.action.articulation` {#core-action-articulation}

`Articulation` est la projection syntaxique à l’exécution d’un axiome de
cadre ou d’une primitive Actic, associant un nom de cadre, une citation et
une lignée. Elle implémente `Clone`, `PartialEq`, `Eq`, `Hash`, `Display`
(affiche `"<framework>:<lineage>"`) et `Debug`.

```verum
@derive(Clone)
public type Articulation is {
    public framework: Text,
    public citation:  Text,
    public lineage:   Text,
};
```

| Fonction | Signature | Comportement |
| --- | --- | --- |
| `articulation_new` | `fn(framework: Text, citation: Text, lineage: Text) -> Articulation` | Construire une articulation directement |
| `raw_actic_articulation` | `fn() -> Articulation` | Articulation Actic neutre (`framework: "actic.raw"`, `lineage: "actic.raw"`) utilisée pour les exécutions nues |
| `primitive_articulation` | `fn(p: Primitive) -> Articulation` | Articulation Actic brute dont `lineage` vaut `primitive_as_text(p)` |
| `articulation_eq` | `fn(a: Articulation, b: Articulation) -> Bool` | Égalité structurelle champ par champ sur `framework`, `citation` et `lineage` |
| `articulation_as_text` | `fn(a: Articulation) -> Text` | Affiche `"<framework>:<lineage>"` |
| `is_raw_actic` | `fn(a: Articulation) -> Bool` | `true` ssi `a.framework == "actic.raw"` |

## 2. Exécutions et adjonction α ⊣ ε {#2-enactments-and-the-α-ε-adjunction}

`core.action.enactments` définit `Enactment`, ses opérateurs de
composition et d’activation, la fermeture autopoïétique et les témoins de
l’adjonction `α ⊣ ε`. `Enactment` implémente `Clone`, `PartialEq`, `Eq`,
`Display` et `Debug`.

```verum
@derive(Clone)
public type Enactment is {
    name:            Text,
    steps:           List<Primitive>,
    activation_rank: Int,
    articulation:    Articulation,
};
```

### Méthodes sur `Enactment` {#methods-on-enactment}

| Méthode | Signature | Comportement |
| --- | --- | --- |
| `step_count` | `fn(&self) -> Int` | Nombre de primitives enregistrées dans `steps` |
| `step` | `fn(&self, index: Int) -> Maybe<Primitive>` | Accesseur de primitive indexé à partir de zéro ; renvoie `Maybe.None` hors limites |
| `activation_rank` | `fn(&self) -> Int` | Rang d’activation courant |

### Constructeurs, composition, activation et adjonction {#constructors-composition-activation-and-adjunction}

| Élément | Signature | Sémantique |
| --- | --- | --- |
| `primitive_enact` | `fn(e: Primitive) -> Enactment` | Exécution en une étape au rang `0` portant `primitive_articulation(e)` |
| `identity_enact` | `fn() -> Enactment` | Exécution vide (`name: "id_ε"`, rang `0`, `raw_actic_articulation()`) |
| `compose` | `fn(a: Enactment, b: Enactment) -> Enactment` | Composition séquentielle (`"a ∘ b"`) : concatène `steps`, prend le `max` de `activation_rank` et résout `articulation` via la règle d’absorption ci-dessous |
| `enact_then` | `fn(a: Enactment, b: Enactment) -> Enactment` | Alias selon la graphie Diakrisis pour `compose` |
| `enact_par` | `fn(a: Enactment, b: Enactment) -> Enactment` | Composition parallèle (`"a ∥ b"`) : délègue actuellement les étapes, le rang et l’articulation à `compose` tout en préservant l’intention sémantique parallèle dans `name` |
| `activation` | `fn(e: Enactment) -> Enactment` | Incrémente `activation_rank` de `1` |
| `activate` | `fn(e: Enactment) -> Enactment` | Alias de `activation` |
| `activation_iterate` | `fn(e: Enactment, k: Int) -> Enactment` | Ajoute `k` à `activation_rank` ; renvoie `e.clone()` inchangé lorsque `k <= 0` |
| `activate_n` | `fn(e: Enactment, n: Int) -> Enactment` | Alias de `activation_iterate` |
| `AUTOPOIETIC_THRESHOLD` | `public let AUTOPOIETIC_THRESHOLD: Int = 64` | `activation_rank` minimal requis pour la fermeture autopoïétique |
| `is_autopoietic` | `fn(e: Enactment) -> Bool` | `true` ssi `e.activation_rank >= AUTOPOIETIC_THRESHOLD` |
| `autopoiesis` | `fn(e: Enactment) -> Enactment` | Renvoie la forme normale de jauge de `e` lorsque `is_autopoietic(e)` est vrai ; sinon renvoie `e` inchangé |
| `epsilon` | `fn(alpha: Articulation) -> Enactment` | Auto-exécution syntaxique `ε(α)` avec `steps` vide, rang `0` et `articulation: alpha` |
| `alpha_of` | `fn(e: Enactment) -> Articulation` | Adjoint à gauche renvoyant `e.articulation` |
| `is_adjoint` | `fn(alpha: Articulation, e: Enactment) -> Bool` | Témoin unité/co-unité : `true` ssi `articulation_eq(alpha, alpha_of(e))` |
| `alpha_epsilon_alpha_roundtrip` | `fn(alpha: Articulation) -> Bool` | Vérifie `articulation_eq(alpha, alpha_of(epsilon(alpha)))` |
| `epsilon_alpha_epsilon_roundtrip_for_auto_induced` | `fn(e: Enactment) -> Bool` | Vérifie que `e` correspond à `epsilon(alpha_of(e))` sur `activation_rank` et `articulation` |

**Absorption d’articulation dans `compose` et `enact_par` :** si l’un des
opérandes porte une articulation Actic brute (`is_raw_actic`), l’opérande
articulé l’emporte. Si les deux opérandes portent des articulations non
brutes égales, cette articulation est préservée. Si les deux portent des
articulations non brutes distinctes, l’exécution composée se réinitialise à
`raw_actic_articulation()` pour signaler la discordance inter-articulations.

## 3. Catalogue des monades de Kleisli (`core.action.effects`) {#3-kleisli-monad-catalogue-core-action-effects}

:::note{title="Monades de Kleisli vs propriétés computationnelles"}
Verum ne possède **pas** d’effets algébriques ; le compilateur suit les
effets de bord à la compilation via les **propriétés computationnelles**
(`Pure`, `IO`, `Async`, `Fallible`, `Mutates`). `core.action.effects` est
le catalogue catégorique des monades de Kleisli issu du théorème 17.T1 et
du corollaire 17.C2 de Diakrisis, classant les familles de monades par
commutativité tensorielle et coordonnée ε pour le raisonnement
`@verify(coherent)`.
:::

### Protocoles de monades {#monad-protocols}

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

### Types et fonctions de classification à l’exécution {#runtime-classifier-types-and-functions}

`EffectKind` énumère les huit familles standard de monades et implémente
`Clone`, `Copy`, `PartialEq`, `Eq`, `Display` et `Debug`. `EffectEpsilon`
classe leur compartiment structurel de coordonnée ε Diakrisis (`EpsZero`,
`EpsOmega` ou `EpsOmegaPlusOne`).

| Variante `EffectKind` | `effect_kind_name` | `Display` | `is_commutative_effect` | `effect_epsilon` | `effect_epsilon_coord` |
| --- | --- | --- | --- | --- | --- |
| `EffectKind.PureEffect` | `"Pure"` | `"pure"` | `true` | `EffectEpsilon.EpsZero` | `"0"` |
| `EffectKind.ReaderEffect` | `"Reader"` | `"reader"` | `true` | `EffectEpsilon.EpsOmega` | `"ω"` |
| `EffectKind.WriterEffect` | `"Writer"` | `"writer"` | `true` | `EffectEpsilon.EpsOmega` | `"ω"` |
| `EffectKind.ProbabilityEffect` | `"Probability"` | `"probability"` | `true` | `EffectEpsilon.EpsOmega` | `"ω"` |
| `EffectKind.ListEffect` | `"List"` | `"list"` | `true` | `EffectEpsilon.EpsOmega` | `"ω"` |
| `EffectKind.StateEffect` | `"State"` | `"state"` | `false` | `EffectEpsilon.EpsOmegaPlusOne` | `"ω + 1"` |
| `EffectKind.ExceptionEffect` | `"Exception"` | `"exception"` | `false` | `EffectEpsilon.EpsOmegaPlusOne` | `"ω + 1"` |
| `EffectKind.IoEffect` | `"Io"` | `"io"` | `false` | `EffectEpsilon.EpsOmegaPlusOne` | `"ω + 1"` |

| Fonction | Signature | Comportement |
| --- | --- | --- |
| `is_commutative_effect` | `fn(kind: EffectKind) -> Bool` | `true` pour les cinq familles commutatives ; `false` pour `StateEffect`, `ExceptionEffect` et `IoEffect` |
| `effect_epsilon` | `fn(kind: EffectKind) -> EffectEpsilon` | Compartiment structurel de coordonnée ε |
| `effect_epsilon_coord` | `fn(kind: EffectKind) -> Text` | Rendu en chaîne Unicode (`"0"`, `"ω"`, `"ω + 1"`) |
| `effect_kind_name` | `fn(kind: EffectKind) -> Text` | Nom canonique avec majuscule initiale pour l’audit et la sortie JSON-RPC |
| `parallel_pair_coherent` | `fn(k1: EffectKind, k2: EffectKind) -> Bool` | `true` ssi `k1` et `k2` sont toutes deux commutatives |
| `parallel_coherent` | `fn(kinds: List<EffectKind>) -> Bool` | `true` ssi chaque élément satisfait `is_commutative_effect` (une liste vide renvoie `true`) |

### Théorèmes de classification prouvés {#proved-classification-theorems}

Toutes les affirmations de classification par famille et le corollaire de
cohérence concurrente par paires sont prouvés structurellement
(`proof by auto`) vis-à-vis de `is_commutative_effect` et `effect_epsilon`,
étiquetés avec `@framework(diakrisis, ...)` :

- `effect_pure_is_commutative` (`PureEffect` : commutatif, `EpsZero`)
- `effect_reader_is_commutative` (`ReaderEffect` : commutatif, `EpsOmega`)
- `effect_writer_commutative_iff_monoid_commutative` (`WriterEffect` : commutatif, `EpsOmega`)
- `effect_probability_is_commutative` (`ProbabilityEffect` : commutatif, `EpsOmega`)
- `effect_list_is_commutative` (`ListEffect` : commutatif, `EpsOmega`)
- `effect_state_is_not_commutative` (`StateEffect` : non commutatif, `EpsOmegaPlusOne`)
- `effect_exception_is_not_commutative` (`ExceptionEffect` : non commutatif, `EpsOmegaPlusOne`)
- `effect_io_is_not_commutative` (`IoEffect` : non commutatif, `EpsOmegaPlusOne`)
- `concurrent_coherence_under_commutativity` (`parallel_pair_coherent` symétrique pour toute paire commutative)

## 4. Monades fortes concrètes (`core.action.monads`) {#4-concrete-strong-monads-core-action-monads}

`core.action.monads` fournit des types de données concrets, des
combinateurs de Kleisli autonomes et des modèles décidables de lois du
premier ordre accompagnés de théorèmes de lois de monades prouvés
(`proof by auto`) pour chaque famille de monades du catalogue, plus
`Quantum<A>`.

### Référence des monades concrètes {#concrete-monad-reference}

| Sous-module | Type et représentation | Commutative / ν | Combinateurs autonomes | Modèle de lois du premier ordre et théorèmes prouvés |
| --- | --- | --- | --- | --- |
| `monads.pure` | `Pure<A> is Identity(A)` | Oui / `0` | `pure_unit`, `pure_bind`, `pure_strength`, `pure_extract`, `pure_eq` | `PureInt` (`pure_int_unit`, `pure_int_extract`, `pure_int_bind_add`) ; `pure_left_identity`, `pure_right_identity`, `pure_associativity`, `pure_commutativity` |
| `monads.reader` | `Reader<R, A> is { run: async fn(R) -> A }` | Oui / `ω` | `reader_unit`, `reader_ask`, `reader_bind`, `reader_strength`, `reader_run`, `reader_local` | `ReaderAffine` (`reader_affine_unit`, `reader_affine_run`, `reader_affine_bind`) ; `reader_left_identity`, `reader_right_identity`, `reader_associativity`, `reader_commutativity` |
| `monads.writer` | `Writer<W, A> is { public value: A, public output: W }` | Lorsque `W` commute / `ω` | `writer_unit`, `writer_tell`, `writer_bind`, `writer_strength`, `writer_run`, `writer_censor` | `WriterInt` (`writer_int_unit`, `writer_int_bind`) ; `writer_left_identity`, `writer_right_identity`, `writer_associativity`, `writer_commutativity_iff_monoid_commutative` |
| `monads.state` | `State<S, A> is { run: async fn(S) -> (A, S) }` | Non / `ω + 1` | `state_unit`, `state_get`, `state_put`, `state_modify`, `state_bind`, `state_strength`, `state_run`, `state_eval`, `state_exec` | `StateRes` (`state_unit_m`, `state_get_m`, `state_put_m`, `state_bind_shift`) ; `state_left_identity`, `state_right_identity`, `state_associativity`, `state_is_not_commutative`, `state_requires_sync_under_parallel` |
| `monads.probability` | `Probability<A> is { support: List<(A, Float)> }` | Oui / `ω` | `prob_unit`, `prob_bernoulli`, `prob_bind`, `prob_strength`, `prob_total_weight`, `prob_float_eq` | Algèbre entière en points de base (`prob_unit_weight_bps`, `prob_product_weight_bps`, `prob_mass_mul`) ; `prob_left_identity`, `prob_right_identity`, `prob_associativity`, `prob_commutativity`, `prob_normalisation_invariant` |
| `monads.quantum` | `Quantum<A> is { state_tag: Text, value: A }` | Pré-mesure uniquement / `ω` ou `ω + 1` | `quantum_unit`, `quantum_bind`, `quantum_strength` | `QuantumState` (`q_unit_m`, `q_bind_shift`, `q_project_zero`, `q_dagger_m`) ; `quantum_left_identity`, `quantum_right_identity`, `quantum_associativity`, `quantum_tensor_commutativity`, `quantum_sequential_non_commutativity`, `quantum_dagger_compact_structure`, `quantum_cptp_factorisation` |
| `monads.exception` | `Exception<E, A> is Throw(E) \| Done(A)` | Non / `ω + 1` | `exception_unit`, `exception_throw`, `exception_bind`, `exception_strength`, `exception_catch`, `exception_map_err`, `exception_is_done`, `exception_is_throw`, `exception_eq` | `ExcModel` (`exc_unit_m`, `exc_throw_m`, `exc_bind_m`, `exc_catch_m`) ; `exception_left_identity`, `exception_right_identity`, `exception_associativity`, `exception_is_not_commutative`, `exception_catch_throw`, `exception_catch_done` |
| `monads.nondeterm` | `Nondeterm<A> is { candidates: List<A> }` | Oui (multiensemble) / `ω` | `nondeterm_unit`, `nondeterm_zero`, `nondeterm_bind`, `nondeterm_strength`, `nondeterm_combine`, `nondeterm_from_list`, `nondeterm_to_list`, `nondeterm_count`, `nondeterm_is_empty`, `nondeterm_guard`, `nondeterm_map`, `nondeterm_count_eq` | Modèle de cardinalité (`nd_unit_count`, `nd_zero_count`, `nd_bind_count`, `nd_combine_count`) ; `nondeterm_left_identity`, `nondeterm_right_identity`, `nondeterm_associativity`, `nondeterm_left_zero`, `nondeterm_combine_zero_left`, `nondeterm_combine_zero_right`, `nondeterm_is_commutative` |
| `monads.io` | `Io<A> is { thunk: async fn() -> A }` | Non / `ω + 1` | `io_unit`, `io_bind`, `io_strength`, `io_map`, `io_then`, `io_defer`, `io_run`, `io_from_thunk` | `IoTraceModel` (`io_unit_m`, `io_emit_m`, `io_seq_m`) ; `io_left_identity`, `io_right_identity`, `io_associativity`, `io_is_not_commutative`, `io_then_is_bind_discard` |

### Exemple : enchaîner un état avec `State<S, A>` {#example-threading-state-with-state}

`state_run` renvoie la valeur calculée suivie de l’état final. Dans cet
exemple, `state_modify` incrémente l’entrée et `state_bind` passe l’état
mis à jour à `state_get`. L’appel à `value_and_state(18)` renvoie
`(20, 20)`.

```verum
mount core.action.monads.state.{State, state_bind, state_get, state_modify, state_run};

fn add_two(value: Int) -> Int { value + 2 }

fn read_updated(_unit: ()) -> State<Int, Int> { state_get<Int>() }

fn value_and_state(initial: Int) -> (Int, Int) {
    let update: State<Int, ()> = state_modify(add_two);
    state_run(state_bind(update, read_updated), initial)
}
```

### Sémantique d’emprunt, de clonage et d’ordonnancement {#borrowing-cloning-and-ordering-semantics}

- `state_get` duplique la valeur entrante via son implémentation `Clone`.
  Un clone peut porter une référence partagée déjà stockée dans cette
  valeur. Renvoyer une référence vers un champ en ligne de l’état
  survivrait à l’invocation et est rejeté. Si le même calcul local est
  passé deux fois à `state_run`, le second appel peut signaler une
  écriture possible ; pour un calcul copiable, liez sa seconde copie
  avant le premier appel.
- `nondeterm_map(m, f)` appelle `f` une fois par candidat et préserve leur
  ordre. `nondeterm_bind(m, f)` concatène les alternatives renvoyées par
  chaque appel dans le même ordre, et les alternatives vides ne
  contribuent aucune valeur. Tous deux infèrent le type appelable depuis
  une fonction nommée ou une fermeture. Une référence renvoyée depuis une
  entrée ou une capture doit vivre plus longtemps que le résultat qui la
  stocke.
- `nondeterm_strength` et `prob_strength` empruntent leur entrée partagée
  (`&A`) et appellent son implémentation `Clone` pour chaque alternative,
  en conservant l’ordre des candidats et les poids de probabilité. Si un
  clone emprunte sa source, maintenez la source en vie pendant l’utilisation
  du résultat.
- `prob_bind` multiplie chaque poids externe par le poids du résultat
  interne correspondant sans fusionner les valeurs en double.
  `prob_bernoulli(p)` borne `p` à `[0.0, 1.0]`.
- `writer_bind(m, f, combine)` passe la sortie antérieure comme premier
  argument à `combine` et la sortie du rappel comme second argument.

## 5. Ludique et élimination bornée et paresseuse des coupures {#5-ludics-and-bounded-lazy-cut-elimination}

`core.action` fournit une couche de **ludique** en deux parties (la
sémantique de preuve fondée sur l’interaction de Girard) consommée par la
stratégie de vérification `coherent`
([gradual-verification](../verification/gradual-verification.md)).

### Surface des protocoles (`core.action.ludics`) {#protocol-surface-core-action-ludics}

```verum
public type Locus is protocol {
    fn is_positive(self) -> Bool;
};

public type Design is protocol {
    fn source(self) -> Locus;
    fn target(self) -> Locus;
};

public type Dessein is protocol {};
```

| Élément | Signature / Nature | Sémantique |
| --- | --- | --- |
| `cut_elim_admits_normal_form_at` | `fn<D: Design>(d: &D, depth_budget: Int{>= 0}) -> Bool` | Vérifie le budget positif et la polarité du locus sur un design |
| `ludics_budget_admits` | `fn(depth_budget: Int{>= 0}) -> Bool` | `depth_budget > 0` |
| `ludics_pair_orthogonal` | `fn(left_ok: Bool, right_ok: Bool) -> Bool` | Conjonction des garde-fous d’élimination des coupures des deux designs |
| `designs_orthogonal_at` | `fn<D: Design>(d1: &D, d2: &D, depth_budget: Int{>= 0}) -> Bool` | Applique `cut_elim_admits_normal_form_at` aux deux designs |
| `cut_elim_normal_form_exists` | `theorem` prouvé | Un budget positif avec `steps_used <= depth_budget` admet une réduction |
| `cut_elim_commutes_with_composition` | `theorem` prouvé | Les budgets positifs se composent additivement tout en restant admissibles |
| `orthogonal_iff_cut_succeeds` | `theorem` prouvé | Des budgets positifs à gauche et à droite impliquent `ludics_pair_orthogonal` |
| `ludics_perf_equivalence` | `theorem` prouvé | La dualité de polarité est involutive |
| `ludics_lazy_evaluation_required` | `theorem` prouvé | Le mode cofix paresseux exclut l’évaluation stricte |

### Élimination bornée et paresseuse des coupures (`core.action.ludics_lazy`) {#bounded-lazy-cut-elimination-core-action-ludicslazy}

Parce que les designs de ludique peuvent se ramifier à l’infini,
`core.action.ludics_lazy` représente les stratégies paresseusement via
des traces d’observation et des témoins de productivité issus de
`core.base.coinductive`.

```verum
@derive(Clone)
public type LazyDesign is {
    public source_locus: Text,
    public target_locus: Text,
    public corec_calls:  List<CorecursiveCall>,
};

public let CUT_ELIM_DEFAULT_DEPTH: Int = 1000;

@derive(Clone)
public type CutElimVerdict is
    | Normalised { public steps_taken: Int }
    | DepthExceeded
    | NotBisimilar;

@derive(Clone)
public type OrthogonalityVerdict is
    | Orthogonal
    | NonOrthogonal
    | DepthBoundReached;
```

`CutElimVerdict` implémente `Clone`, `PartialEq`, `Eq`, `Display`
(`"normalised after <N> steps"`, `"depth-exceeded"`, `"not-bisimilar"`)
et `Debug`. `OrthogonalityVerdict` implémente `Clone`, `Copy`,
`PartialEq`, `Eq`, `Display` (`"orthogonal"`, `"non-orthogonal"`,
`"depth-bound-reached"`) et `Debug`.

| Élément | Signature | Sémantique |
| --- | --- | --- |
| `lazy_design` | `fn(source_locus: Text, target_locus: Text, corec_calls: List<CorecursiveCall>) -> LazyDesign` | Construire un design de ludique paresseux |
| `lazy_design_is_productive` | `fn(d: LazyDesign) -> Bool` | Vérifie la garde de `corec_calls` via `core.base.coinductive.check_productivity` |
| `CUT_ELIM_DEFAULT_DEPTH` | `public let CUT_ELIM_DEFAULT_DEPTH: Int = 1000` | Profondeur bornée de réduction par défaut |
| `bounded_cut_elim` | `fn(d1: LazyDesign, d2: LazyDesign, trace1: ObservationTrace, trace2: ObservationTrace, depth_bound: Int) -> CutElimVerdict` | Élimination des coupures conditionnée à la productivité : renvoie immédiatement `DepthExceeded` si l’un des designs est non productif ; sinon exécute `bisimilar_up_to(trace1, trace2, depth_bound)` |
| `orthogonal` | `fn(d1: LazyDesign, d2: LazyDesign, trace1: ObservationTrace, trace2: ObservationTrace, depth_bound: Int) -> OrthogonalityVerdict` | Associe `Normalised` à `Orthogonal`, `NotBisimilar` à `NonOrthogonal` et `DepthExceeded` à `DepthBoundReached` |
| `verdict_is_decided` | `fn(v: OrthogonalityVerdict) -> Bool` | `true` pour `Orthogonal` et `NonOrthogonal` ; `false` pour `DepthBoundReached` |
| `verdict_is_depth_bound` | `fn(v: OrthogonalityVerdict) -> Bool` | `true` uniquement pour `DepthBoundReached` |

Théorèmes prouvés (`proof by auto`) dans `core.action.ludics_lazy` :
`bounded_cut_elim_sound`, `depth_bound_reached_distinct_from_non_orthogonal`
et `productivity_gate_necessary`.

## 6. Canonisation de jauge (`core.action.gauge`) {#6-gauge-canonicalisation-core-action-gauge}

La canonisation remplace chaque suite d’étapes `EpsilonObserve`
consécutives par une unique observation et préserve l’ordre de toutes les
autres primitives. Une exécution vide devient l’identité de rang zéro
(`name: "id_ε"`) pour son articulation d’origine ; une exécution non vide
conserve son rang d’activation et son articulation avec
`name: "ε_canonical"`.

`gauge_equivalent` compare les rangs d’activation et les séquences
ordonnées de primitives de deux formes canoniques. Lisez le rang avec
`activation_rank()`, la longueur avec `step_count()`, et une primitive
individuelle avec `step(index)` (indexé à partir de zéro ; hors limites
renvoie `Maybe.None`).

| Fonction | Signature | Sémantique |
| --- | --- | --- |
| `canonicalise` | `fn(e: Enactment) -> Enactment` | Réduire `e` vers sa forme normale de jauge |
| `gauge_equivalent` | `fn(a: Enactment, b: Enactment) -> Bool` | `true` ssi `canonicalise(a)` et `canonicalise(b)` partagent le même rang et la même séquence de primitives |
| `canonical_size` | `fn(e: Enactment) -> Int` | Nombre d’étapes de `canonicalise(e)` |
| `is_canonical` | `fn(e: Enactment) -> Bool` | `true` ssi `e` égale déjà sa forme canonique en rang et en séquence d’étapes |
| `canonicalise_idempotent` | `fn(e: Enactment) -> Bool` | Contrôle à l’exécution que `canonicalise(canonicalise(e))` correspond à `canonicalise(e)` |

La porte d’audit `verum audit --round-trip` parcourt l’aller-retour
`α ⊣ ε` de chaque théorème et signale l’appartenance à la classe
d’équivalence canonique de jauge.

## 7. Verdicts d’audit et suivi de cohérence (`core.action.verify`) {#7-audit-verdicts-and-coherence-monitoring-core-action-verify}

`core.action.verify` fournit la vérification d’ε pour une exécution
unique, les rapports de cohérence de jauge par lot et un
`CoherenceMonitor` en continu.

```verum
public type AuditVerdict is
    Consistent
  | TooWeak
  | TooStrong
  | GaugeMismatch;

public type ConsistencyReport is {
    public epsilon:          Text,
    public declared_count:   Int,
    public consistent_count: Int,
    public divergent_count:  Int,
};

public type CoherenceMonitor is {
    epsilon:        Primitive,
    representative: Maybe<Enactment>,
    consistent:     Int,
    divergent:      Int,
};
```

| Fonction | Signature | Sémantique |
| --- | --- | --- |
| `verdict_as_text` | `fn(v: AuditVerdict) -> Text` | Affiche `"consistent"`, `"too-weak"`, `"too-strong"` ou `"gauge-mismatch"` |
| `verify_epsilon` | `fn(declared: Primitive, observed: Enactment) -> AuditVerdict` | Canonise `observed` et valide vis-à-vis de `declared` (voir les règles ci-dessous) |
| `gauge_consistency` | `fn(epsilon: Primitive, observed: List<Enactment>) -> ConsistencyReport` | Compare chaque entrée de `observed` à la première entrée canonisée via `gauge_equivalent` |
| `autopoietic_flag` | `fn(e: Enactment) -> Bool` | Délègue à `is_autopoietic(e)` |
| `monitor_new` | `fn(epsilon: Primitive) -> CoherenceMonitor` | Crée un moniteur vide avec `representative: Maybe.None` et compteurs à zéro |
| `monitor_observe` | `fn(m: &mut CoherenceMonitor, e: Enactment) -> Bool` | La première observation initialise `representative` et renvoie `true` ; les observations suivantes incrémentent `consistent` (`true`) ou `divergent` (`false`) |
| `monitor_report` | `fn(m: &CoherenceMonitor) -> ConsistencyReport` | Prend un instantané du moniteur sous forme de `ConsistencyReport` |
| `monitor_is_coherent` | `fn(m: &CoherenceMonitor) -> Bool` | `true` ssi `m.divergent == 0` (`true` de manière triviale lorsqu’il est vide) |

**Règles appliquées par `verify_epsilon` :**

- `Primitive.EpsilonObserve` : renvoie `AuditVerdict.TooWeak` si une étape
  quelconque de l’exécution canonisée est non observationnelle ; sinon
  `Consistent`.
- `Primitive.EpsilonProve` : renvoie `AuditVerdict.TooStrong` si aucune
  étape ne satisfait `is_proof_producing` ; sinon `Consistent`.
- `Primitive.EpsilonConstruct` : renvoie `AuditVerdict.TooStrong` si
  l’exécution canonisée est non vide et ne contient aucune étape
  satisfaisant `is_constructive` ; sinon `Consistent`.
- `EpsilonMath`, `EpsilonCompute`, `EpsilonDecide`, `EpsilonTranslate` et
  `EpsilonClassify` : renvoient `AuditVerdict.Consistent`.

Ni `ConsistencyReport` ni `CoherenceMonitor` n’agrègent sur plusieurs
primitives : chacun est borné à un unique `epsilon`, compte les exécutions
cohérentes et divergentes sous forme de champs `Int`, et ne conserve que
la première exécution canonisée comme `representative`.

:::tip{title="Éviter les collisions d’homonymes avec verdict_as_text"}
`core.theory_interop.coord` définit également une fonction publique nommée
`verdict_as_text` pour `TranslationVerdict`. Lorsque vous importez les deux
modules dans le même fichier, qualifiez l’appel
(`core.action.verify.verdict_as_text`) ou n’importez que la variante dont
vous avez besoin.
:::

## Limitations actuelles {#current-limitations}

- **Composition parallèle structurelle :** `enact_par` fusionne
  actuellement les étapes et le rang d’activation de manière identique à
  `compose` ; l’entrelacement distinct ou la canonisation de jauge en
  calcul de processus n’est pas encore implémenté.
- **Porteurs concrets de monades :** `Quantum<A>` encapsule actuellement
  un `state_tag: Text` opaque et un porteur de valeur `A` plutôt que des
  vecteurs d’amplitude complexes dans un espace de Hilbert, des portes ou
  des primitives de mesure physique. `Probability<A>` modélise uniquement
  des supports discrets finis (pas de distributions continues ; voir
  `core.math.giry` pour les densités par rapport à une mesure de
  référence).
- **Modèles de lois de monades du premier ordre :** les théorèmes de lois
  de monades prouvés dans `core.action.monads.*` se déchargent sur des
  modèles porteurs décidables du premier ordre (`PureInt`, `ReaderAffine`,
  `WriterInt`, `StateRes`, masses en points de base, `QuantumState`,
  `ExcModel`, décomptes de candidats, `IoTraceModel`) plutôt que sur
  l’égalité extensionnelle de fonctions d’ordre supérieur.
- **Ludique bornée :** l’élimination des coupures et l’orthogonalité dans
  `core.action.ludics_lazy` opèrent sur des traces d’observation de
  profondeur finie plafonnées par `depth_bound`. `DepthExceeded` /
  `DepthBoundReached` est renvoyé lorsque l’un ou l’autre design échoue
  au contrôle de productivité (`!lazy_design_is_productive(...)`) ; les
  traces productives qui coïncident jusqu’à `depth_bound` renvoient
  `Normalised { steps_taken: depth_bound }` (`Orthogonal`).

## Statut {#status}

| Sous-module | Statut | Suite de conformité |
| --- | --- | --- |
| `primitives.vr` | **partial** | [core-tests/action/primitives](https://github.com/verum-lang/verum/tree/main/core-tests/action/primitives) |
| `articulation.vr` | **partial** | [core-tests/action/articulation](https://github.com/verum-lang/verum/tree/main/core-tests/action/articulation) |
| `enactments.vr` | **partial** | [core-tests/action/enactments](https://github.com/verum-lang/verum/tree/main/core-tests/action/enactments) |
| `gauge.vr` | **partial** | [core-tests/action/gauge](https://github.com/verum-lang/verum/tree/main/core-tests/action/gauge) |
| `verify.vr` | **partial** | [core-tests/action/verify](https://github.com/verum-lang/verum/tree/main/core-tests/action/verify) |
| `effects.vr` | **partial** | [core-tests/action/effects](https://github.com/verum-lang/verum/tree/main/core-tests/action/effects) |
| `ludics.vr` | **partial** | [core-tests/action/ludics](https://github.com/verum-lang/verum/tree/main/core-tests/action/ludics) |
| `ludics_lazy.vr` | **partial** | [core-tests/action/ludics_lazy](https://github.com/verum-lang/verum/tree/main/core-tests/action/ludics_lazy) |
| `monads/` | **partial** | [core-tests/action/monads](https://github.com/verum-lang/verum/tree/main/core-tests/action/monads) (`candidates`, `exception`, `nondeterm`, `probability`, `pure`, `quantum` et `writer` réussissent dans l'interpréteur ; `io` et `reader_state` restent non vérifiés) |

## Voir aussi {#see-also}

- [Vérification → actic-dual](../verification/actic-dual.md) — le théorème de dualité AC/OC.
- [Vérification → gradual-verification](../verification/gradual-verification.md) — les stratégies de vérification `coherent_static`, `coherent_runtime` et `coherent`.
- [Vérification → coherence](../verification/coherence.md) — garanties de cohérence opérationnelle.
- [Outillage → CLI](../tooling/cli.md#audit-subcommands) — les portes d’audit `--epsilon`, `--round-trip` et `--coherent`.
- [Stdlib → math](./math.md) — le pendant côté OC dont les exécutions ciblent les objets.
- [Stdlib → theory interop](./theory-interop.md) — le pont aller-retour `oc_dc_bridge` et les coordonnées MSFS.
