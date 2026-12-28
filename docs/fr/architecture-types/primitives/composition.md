---
sidebar_position: 4
title: "Composition — algèbre de composition des cogs"
description: "La primitive Composition : comment les cogs se composent, les lois de conservation et la discipline de composes_with."
slug: "/fr/docs/architecture-types/primitives/composition"
locale: "fr"
canonicalId: "architecture-types/primitives/composition"
canonicalSha256: "f08de1201b04dbe2"
---

# Composition — algèbre de composition des cogs {#composition-cog-composition-algebra}

Une **composition** dans ATS-V est la relation typée entre deux cogs dans
laquelle l’un se compose avec (monte / cite) l’autre. Sur la surface
déclarative `ModuleShape`, `Composition` apparaît sous la forme d’un unique
champ de liste :

```verum
composes_with: List<Text>,    // noms des cogs pairs avec lesquels ce cog se compose
```

Derrière ce champ repose une **algèbre de composition** typée `A ⊗ B`
implémentée dans `verum_kernel::arch_composition` et reflétée dans
`core.architecture.composition` : quels cogs peuvent légalement se composer,
comment les capacités et les métadonnées se combinent à travers la frontière
et quels invariants le graphe résultant doit satisfaire.

## 1. Le champ composes_with {#1-the-composeswith-field}

Chaque cog déclare les cogs pairs avec lesquels il se compose via
`@arch_module(composes_with: [...])` :

```verum
@arch_module(
    composes_with: ["my_app.crypto", "my_app.config"],
)
module my_app.payment.checkout;
```

Deux régimes gouvernent `composes_with` :

- **`composes_with: ["a", "b", "c"]`** — liste explicite de pairs. La phase
  ATS-V et les vérificateurs inter-cogs résolvent `"a"`, `"b"` et `"c"` dans
  le registre de formes de la session afin de contrôler la compatibilité de
  fondation directe et transitive (`AP-005` / `AP-019`), l’ordre de cycle de
  vie (`AP-009` / `AP-024`), la compatibilité de niveau d’exécution
  (`AP-004`) et les citations rétractées (`AP-033`). L’acyclicité (`AP-003`
  / `CorpusInvariant.NoCircularDependencies`) réside dans
  `verum_kernel::arch_anti_pattern` et `verum_kernel::arch_corpus`
  (pas encore câblée dans `phase_ats_v` depuis `composes_with`).
- **`composes_with: []` (ou omis)** — aucun pair de composition sortant
  déclaré (`shape_default_for_unannotated()` initialise `composes_with` à
  `[]`). Au niveau de l’audit du corpus, `verum audit --arch-corpus`
  construit son `composes_graph` pour `AP-003` à partir des arêtes `mount`
  résolues à travers les fichiers `.vr` (plutôt qu’à partir des déclarations
  `composes_with`, et sans invoquer `verify_corpus`).

## 2. Le graphe de composition {#2-the-composition-graph}

À l’échelle d’un projet, les déclarations `composes_with` pilotent les
vérifications de pairs tandis que `verum audit --arch-corpus` construit le
graphe de cycles `AP-003` à partir des arêtes `mount` résolues à travers
les fichiers `.vr`. Ensemble, ils modélisent le graphe de dépendances
orienté : une arête du cog `A` vers le cog `B` enregistre que `A` dépend
de `B` ou se compose avec `B`.

Ce graphe constitue le *squelette architectural* du projet. Trois propriétés
importent :

1. **Acyclicité.** Le graphe doit être un DAG. Un cog participant à un cycle
   déclenche
   [`AP-003 DependencyCycle`](../anti-patterns/classical.md#ap-003), et la
   vérification au niveau du corpus
   [`CorpusInvariant.NoCircularDependencies`](./corpus.md#2-1-nocirculardependencies)
   intercepte les cycles multi-sauts sur l’ensemble du graphe.
2. **Discipline de transfert de capacités.** Dans une composition par paires
   `A ⊗ B`, chaque capacité de `B.requires` doit être satisfaite par
   `A.exposes` (`B.requires ⊆ A.exposes`) ; toute capacité manquante
   déclenche
   [`AP-018 MissingHandoff`](../anti-patterns/articulation.md#ap-018). Voir
   [Primitive Capability](./capability.md#3-capability-conservation-across-composition).
3. **Clôture selon l’ordre de cycle de vie.** Si `A` cite `B` et que le
   `Lifecycle` de `A` a le rang `R`, alors le `Lifecycle` de `B` doit avoir
   un rang `≥ R` (direct : `AP-009` ; transitif : `AP-024`). Voir
   [Primitive Lifecycle](./lifecycle.md#3-lifecycle-ordering-and-citation-discipline).

Ces vérifications forment la discipline structurelle de l’*algèbre de
composition*.

## 3. Les quatre mouvements canoniques de composition {#3-the-four-canonical-composition-moves}

L’[analyseur d’adjonctions](../adjunctions.md)
(`core.architecture.adjunction`, reflétant `verum_kernel::arch_adjunction`)
classe les refactorisations architecturales en quatre paires adjointes
canoniques `F ⊣ G` (plus `CustomAdjunction(Text)`) :

| Paire adjointe (`CanonicalAdjunction`) | Avant (`F`) / Arrière (`G`) | Détecteur de delta de forme |
|----------------------------------------|-----------------------------|-----------------------------|
| **`InlineExtract`** | `Inline ⊣ Extract` | Le degré de composition diminue / augmente |
| **`SpecialiseGeneralise`** | `Specialise ⊣ Generalise` | La fondation et la strate restent stables lors de la spécialisation / généralisation |
| **`DecomposeCompose`** | `Decompose ⊣ Compose` | `composes_with` croît / décroît lorsqu’un cog se scinde ou fusionne le long d’une couture |
| **`StrengthenWeaken`** | `Strengthen ⊣ Weaken` | `preserves` croît / décroît |

Chaque mouvement porte un manifeste de couverture de préservation/gain
vérifié par `analyze_refactoring` et documenté dans
[adjonctions](../adjunctions.md).

## 4. Flux de capacités inter-cogs {#4-cross-cog-capability-flow}

Lorsque `compose(A, B)` (`A ⊗ B`) évalue deux formes dans
`verum_kernel::arch_composition`, elle impose le transfert de capacités et
calcule les champs du `ModuleShape` composé de façon déterministe :

```text
   A exposes:  [Cap1, Cap2]         A requires: [Cap0]
   B exposes:  [Cap3]               B requires: [Cap1]
                        │
                        │ A ⊗ B  (requires B.requires ⊆ A.exposes)
                        ▼
   Composed (A ⊗ B):
     exposes  = (A.exposes ∪ B.exposes) \ (B.requires ∩ A.exposes) = [Cap2, Cap3]
     requires = A.requires ∪ (B.requires \ A.exposes)              = [Cap0]
```

Plus précisément, `compose(A, B)` applique les règles de fusion suivantes :

- **`exposes`** : union de `A.exposes` et `B.exposes`, moins les capacités
  de `A.exposes` consommées par `B.requires` (celles-ci deviennent des
  transferts internes et ne sont plus exposées vers l’extérieur).
- **`requires`** : union de `A.requires` et de toute entrée de `B.requires`
  non satisfaite par `A.exposes` (lorsque la règle 1 réussit, chaque entrée
  de `B.requires` est satisfaite par `A.exposes`, de sorte que `requires`
  vaut `A.requires`).
- **`preserves`**, **`consumes`**, **`composes_with`** : union ensembliste
  des deux côtés (les entrées fusionnées de `preserves` restent des
  déclarations et ne prouvent pas à elles seules une préservation
  comportementale).
- **`foundation`** : la fondation la plus spécifique selon
  `directly_subsumed_by` (`Mltt ⊑ Cic`, `Hott ⊑ Cubical`).
- **`at_tier`** : intersection des niveaux (`compose_tiers`) ; un niveau
  concret restreint un ensemble `MultiTier`, et deux ensembles `MultiTier`
  s’intersectent.
- **`stratum`** : borne inférieure sur `LFnd < LCls < LClsTop` (`LAbs` est
  rejeté).
- **`lifecycle`** : le cycle de vie de rang inférieur
  (`min(A.rank, B.rank)` — une composition n’est jamais plus mature que son
  membre le plus faible).
- **`cve_closure`** : borne inférieure axe par axe (chaque axe n’est clos
  que si les deux côtés le ferment ; `verifiable_strategy` retient la
  stratégie de rang inférieur).
- **`strict`** : ET logique (`A.strict && B.strict`).
- **`capability_fields`** : `CapabilityFieldPresence { requires: false,
  exposes: false }`, car la composition dérive des valeurs au lieu de
  rédiger une nouvelle déclaration.

Toute capacité dans `B.requires` absente de `A.exposes` rejette `A ⊗ B` avec
[`AP-018 MissingHandoff`](../anti-patterns/articulation.md#ap-018). Aux
niveaux du corps du cog et multi-sauts,
[`AP-001 CapabilityEscalation`](../anti-patterns/classical.md#ap-001) et
[`AP-022 CapabilityLaundering`](../anti-patterns/articulation.md#ap-022)
protègent contre l’usage non déclaré dans le corps et l’élévation de
privilèges multi-sauts.

## 5. La loi d’associativité {#5-the-associativity-law}

La composition architecturale est conçue pour être **associative** pour les
triplets compatibles deux à deux :

```text
   (A ⊗ B) ⊗ C   ≡   A ⊗ (B ⊗ C)
```

Parenthéser différemment un triplet compatible doit aboutir aux mêmes champs
de forme résultants (`foundation`, `stratum`, `tier`, `strict`,
`lifecycle`). Cela compte tout particulièrement lorsque des macros ou des
pipelines de construction multi-cogs assemblent mécaniquement des
compositions.

Côté Verum, `core.architecture.composition` déclare le pont de décharge
noyau `kernel_arch_composition_associative` ; côté noyau, des tests
unitaires et de propriétés sur `verum_kernel::arch_composition` exercent
directement l’algèbre des métadonnées (les tests de propriétés valident le
comportement de l’algèbre de métadonnées plutôt que de prouver un raffinement
comportemental des implémentations composées). Un échec ne correspond pas à
un code `AP-NNN` distinct dans le catalogue canonique à 46 motifs
(`AP-001`..`AP-046`) — il fait échouer directement la suite de tests de
composition du noyau.

## 6. L’élément neutre {#6-the-identity-element}

La forme unitaire triviale est `shape_default_for_unannotated()`
(`verum_kernel::arch::Shape::default_for_unannotated()`) :

- `exposes: []`, `requires: []`, `preserves: []`, `consumes: []`,
  `composes_with: []`
- `at_tier: Tier.MultiTier([Tier.Interp, Tier.Aot])`
- `foundation: Foundation.ZfcTwoInacc`
- `stratum: MsfsStratum.LFnd`
- `strict: false`, `declarations: Maybe.None`

La composition de deux formes par défaut réussit trivialement
(`compose(u, u)` renvoie `CompositionResult.Composed(...)`), et composer un
cog non annoté avec toute forme ZFC/LFnd compatible n’ajoute aucune nouvelle
exigence ni exposition de capacité.

## 7. Composition par paquets de cogs vs composition dans l’arbre des sources {#7-cog-package-composition-vs-source-tree-composition}

Le champ `composes_with` est fondé sur le *nom de cog*, et non sur le chemin
de fichier. Les mêmes règles de composition s’appliquent, que le cog composé
réside dans :

- le même arbre de sources (cog local) ;
- une dépendance de l’espace de travail (cog frère) ;
- un paquet de cog récupéré depuis un registre (cog distant).

Le vérificateur architectural parcourt le graphe des noms de cogs
indépendamment de l’organisation physique des fichiers, rendant les
déclarations de composition invariantes vis-à-vis des déplacements de
fichiers ou de dépôts.

## 8. La discipline de composition transitive {#8-the-transitive-composition-discipline}

Une question subtile : *si `A` se compose avec `B`, et `B` se compose avec
`C`, comment `C` affecte-t-il `A` ?*

Deux mécanismes distincts s’appliquent :

- **Surface de capacités** : dans `A ⊗ B`, les capacités de `A.exposes`
  consommées par `B.requires` deviennent des transferts internes et sortent
  de la liste `exposes` composée ; les capacités que `B` ne ré-expose pas
  restent encapsulées derrière la `Boundary` de `B` (`messages_in` /
  `messages_out`).
- **Discipline transitive des pairs** : le parcours transitif des pairs
  (`verum_kernel::arch_transitive::for_each_transitive_peer`, borné à une
  profondeur de `32`) parcourt tout de même `A → B → C` le long des arêtes
  `composes_with` afin d’intercepter les régressions de cycle de vie
  multi-sauts
  ([`AP-024 TransitiveLifecycleRegression`](../anti-patterns/articulation.md#ap-024))
  et les rétrogradations de fondation multi-sauts
  ([`AP-019 FoundationDowngrade`](../anti-patterns/articulation.md#ap-019)).

L’encapsulation masque les capacités internes aux appelants en amont, mais
elle ne masque jamais des fondations plus faibles ou des cycles de vie non
prouvés au parcours d’audit transitif.

## 9. composes_with et Lifecycle CVE {#9-composeswith-and-cve-lifecycle}

Déclarer un pair dans `composes_with` agit comme une citation au sens
[CVE](../cve/overview.md). Trois conséquences directes et transitives en
découlent :

1. **Ordre de cycle de vie** — le rang `Lifecycle` de chaque pair direct `B`
   doit être `≥` au rang de `A` (sinon `AP-009 LifecycleRegression`), et
   chaque pair atteignable transitivement à une profondeur `≥ 2` doit de
   même satisfaire `rank ≥ A.rank` (sinon
   `AP-024 TransitiveLifecycleRegression`). Citer un cog `Retracted` `[✗]`
   depuis n’importe quel cycle de vie actif déclenche
   `AP-033 RetractedCitationUse`.
2. **Compatibilité de fondation** — la `Foundation` de `B` doit être égale à
   celle de `A` ou directement subsumée avec elle (sinon
   `AP-005 FoundationDrift` directement, ou `AP-019 FoundationDowngrade`
   transitivement).
3. **Admissibilité de strate** — aucun des deux côtés ne peut déclarer
   `MsfsStratum.LAbs` (`AP-011 AbsoluteBoundaryAttempt`).

L’algèbre de composition n’est donc *pas* un monoïde libre — elle est
contrainte par les règles d’admissibilité propres à chaque axe.

## 10. Le moteur opérationnel — `core.architecture.composition` {#10-the-operational-engine-core-architecture-composition}

La discussion ci-dessus couvre la surface *déclarative* — le champ
`composes_with`, les règles d’admissibilité et les lois de conservation.
ATS-V expose également la surface *opérationnelle* sous la forme d’un cog
côté Verum `core.architecture.composition`, qui reflète le module côté noyau
`verum_kernel::arch_composition`.

La surface opérationnelle expose :

```verum
public type CompositionResult is
    | Composed(ModuleShape)
    | Rejected(List<AntiPatternViolation>);

public fn composition_result_is_composed(r: CompositionResult) -> Bool;
public fn composition_result_tag(r: CompositionResult) -> Text;
public fn composition_result_violation_count(r: CompositionResult) -> Int;

@kernel_discharge("kernel_arch_composition_engine")
public axiom kernel_arch_composition_engine() -> Bool;

@kernel_discharge("kernel_arch_composition_associative")
public axiom kernel_arch_composition_associative() -> Bool;
```

Le moteur côté noyau `verum_kernel::arch_composition::compose` est invoqué
sur des chaînes multi-modules par `verify_composition_chain` dans
`verum_kernel::arch_phase` (reflété par
[`core.architecture.phase`](../operationalisation.md#2-6-core-architecture-phase)).
Pour chaque étape `(A, B)` d’une chaîne, `compose(A, B)` évalue quatre
règles de métadonnées par paires :

1. Flux de capacités (`B.requires ⊆ A.exposes`, sinon `AP-018 MissingHandoff`).
2. Compatibilité de fondation (`directly_subsumed_by`, sinon `AP-005 FoundationDrift`).
3. Compatibilité de niveau (`tier_compatible_with`, sinon `AP-004 TierMixing`).
4. Admissibilité de strate (aucun côté n’est `LAbs`, sinon `AP-011 AbsoluteBoundaryAttempt`).

L’acyclicité (`AP-003 DependencyCycle` et
`CorpusInvariant.NoCircularDependencies`) est imposée aux niveaux du graphe
et du corpus là où le graphe complet `composes_with` est disponible. En cas
de succès, `compose` renvoie `CompositionResult.Composed(merged_shape)` ; en
cas d’échec, elle renvoie `CompositionResult.Rejected(violations)` portant
des codes stables issus du catalogue canonique à 46 motifs
(`AP-001`..`AP-046`).

`compose` vérifie les métadonnées architecturales fournies ; elle n’inspecte
pas les corps d’implémentation, ne prouve pas le raffinement comportemental
et n’établit pas de correspondance de propriété à l’exécution.

## 11. Références croisées {#11-cross-references}

- [Primitive Capability](./capability.md) — ce qui circule à travers la
  composition.
- [Primitive Lifecycle](./lifecycle.md) — la discipline de rang que la
  composition doit respecter.
- [Primitive Foundation](./foundation.md) — le profil métathéorique que la
  composition doit respecter.
- [Primitive Stratum](./stratum.md) — la strate d’admissibilité logique que
  la composition doit respecter.
- [Primitive Boundary](./boundary.md) — la discipline du trafic aux bords,
  où s’opère le transit de la composition.
- [Shape](./shape.md) — le porteur agrégé.
- [Corpus](./corpus.md) — invariants inter-cogs et parcours transitif des
  pairs.
- [Adjonctions](../adjunctions.md) — les quatre paires adjointes canoniques
  sur le graphe de refactorisation.
- [Surface d’opérationnalisation](../operationalisation.md) — catalogue
  complet des auxiliaires purement données et des verrous de sûreté.
- [Tests de verrouillage inter-côtés](../cross-side-pin.md) — discipline
  d’alignement.
- [Anti-patron AP-003 DependencyCycle](../anti-patterns/classical.md#ap-003).
- [Anti-patron AP-008 ResourceStraddling](../anti-patterns/classical.md#ap-008).
- [Anti-patron AP-009 LifecycleRegression](../anti-patterns/classical.md#ap-009).
- [Anti-patron AP-018 MissingHandoff](../anti-patterns/articulation.md#ap-018).
