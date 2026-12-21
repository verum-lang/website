---
sidebar_position: 4
title: architecture
description: Bibliothèque du Système de Types Architecturaux ATS-V — types canoniques, catalogue de 46 antipatterns, MTAC et modules d'analyse contrefactuelle, d'adjonction, de Yoneda, de composition, de corpus et d'orchestration de phase.
status: regression-only
locale: "fr"
canonicalId: "stdlib/architecture"
canonicalSha256: "c950692efd120ef3"
slug: "/fr/docs/stdlib/architecture"
---

# `core.architecture` — Système de Types Architecturaux ATS-V {#core-architecture-ats-v-architectural-type-system}

`core.architecture` est le versant natif en Verum du **Système de Types
Architecturaux (ATS-V)**. Il reflète les primitives côté noyau dans
`crates/verum_kernel/src/arch*.rs` via le test d'alignement croisé dans
`crates/verum_kernel/tests/k_arch_v_alignment.rs`, qui fait échouer la
CI à la moindre dérive.

## Discipline de réutilisation plutôt que d'invention {#reuse-over-invention-discipline}

L'extension ATS-V n'est délibérément PAS un système de types séparé.
Elle réutilise la surface existante du langage :

1. **Un attribut typé** — `@arch_module(...)` — reconnu par la
   répartition interne du compilateur grâce à la forme générique
   `identifier(args)` de `grammar/verum.ebnf`.
2. **Cette bibliothèque** — des déclarations natives en Verum
   `type X is variant_list` et des enregistrements reflétant les
   primitives côté noyau.
3. **Des ponts de décharge vers le noyau par module**, déclarés comme
   axiomes `@kernel_discharge(<intrinsic>)` — un par sous-système
   architectural, selon le même schéma que
   `core.verify.separation_soundness` et
   `core.verify.codegen_soundness`.

Zéro nouveau mot-clé ; zéro nouvelle production grammaticale ; tout
réutilise les mécanismes existants d'attributs, d'axiomes et de tests
d'alignement.

## Déclarations de modules et couverture {#module-declarations-and-coverage}

Chaque module sous `core/` doit porter une déclaration
`@arch_module(...)` analysée. La porte
`pin_universal_arch_module_coverage_in_core` dans
`crates/verum_kernel/tests/k_arch_v_alignment.rs` vérifie les attributs
de module et valide leurs arguments via l'analyseur d'attributs
architecturaux. Un commentaire contenant le nom de l'attribut n'est pas
une déclaration. La porte signale les déclarations absentes ou mal
formées ; elle n'établit ni la correction fonctionnelle ni la complétude
de l'analyse architecturale d'un module.

`Lifecycle.Definition` identifie une définition et non un théorème
démontré. N'ajoutez ni étiquettes de théorème, ni invariants préservés,
ni témoins de preuve uniquement pour satisfaire la couverture. Ajoutez
seulement les contraintes et preuves que le module fournit réellement.
En particulier, un champ `requires` ou `exposes` omis n'impose aucune
contrainte déclarée, tandis qu'une liste explicitement vide contraint
cette surface à être vide. Une valeur inférée ou par défaut ne prouve
pas une intention déclarée.

Le vocabulaire typé est partagé avec `core.architecture.types`. Une
déclaration doit toujours être interprétée avec les opérations résolues
du compilateur, les entrées d'analyse disponibles et toute preuve
vérifiée indépendamment. Voir
[architecture inférée et épinglée](../architecture-types/ats-v2-direction.md)
pour les rôles distincts des déclarations, des dépendances inférées et
des obligations de preuve.

## Inventaire des modules {#module-roster}

| Fichier | Contenu |
|---|---|
| `types.vr` | Primitives canoniques — `Capability`, `Boundary`, `Lifecycle`, `Foundation`, `Tier`, `MsfsStratum`, `VerifyStrategy`, `CveClosure`, `ModuleShape`, `CapabilitySchema`, ainsi que les types de spécification CVE-architecture (`ExecutabilitySense`, `CognitiveSubstrate`, `FormalAnchoring`, `Purpose`, `SelfReferenceWitness`) |
| `anti_patterns.vr` | Catalogue de 46 motifs — `AntiPatternCode`, `AntiPatternViolation`, `Severity`, `DiagnosticContext`, fonctions auxiliaires pures et 20 ponts de décharge vers le noyau |
| `mtac.vr` | Calcul Architectural Modal-Temporel — `TimePoint`, `Decision`, `Observer`, `ArchProposition`, `ModalAssertion`, `ArchEvolution`, `CounterfactualPair`, `AdjunctionWitness` et le registre canonique des 5 observateurs |
| `adjunction.vr` | Analyseur d'adjonctions pour la refactorisation — `CanonicalAdjunction`, `RefactoringDirection`, `Refactoring`, `AdjunctionVerdict`, `AdjunctionAnalysis`, `RefactoringChain`, `ChainAnalysis` |
| `counterfactual.vr` | Raisonnement contrefactuel non destructif — `ArchMetric`, `MetricValue`, `InvariantStatus`, `MetricComparison`, `InvariantEvaluation`, `CounterfactualReport` |
| `yoneda.vr` | Vérificateur d'équivalence de Yoneda — `ShapeObservation`, `AgreementStatus`, `ObserverAgreement`, `YonedaVerdict` |
| `phase.vr` | Surface de l'orchestrateur de phase ATS-V — `ModuleArchResult`, `ArchPhaseReport`, `CompositionStep`, `CompositionVerificationReport` |
| `corpus.vr` | Invariants inter-cogs — `CorpusInvariant`, `CorpusViolation`, `CorpusReport` et 4 vérifications de base |
| `composition.vr` | Composition typée `A ⊗ B` — `CompositionResult` et épingle d'associativité |
| `parse.vr` | Type d'erreur de l'analyseur `@arch_module(...)` — `ArchParseError` (5 variantes) et épingle du registre de 13 champs (`arch_module_canonical_fields`) |
| `capability_ontology.vr` | Noms enregistrés de capacités personnalisées (`CapabilityRegistration`, `ATS_V_CANONICAL_CAPABILITIES`) |
| `mod.vr` | Racine du module et réexportations |

## Primitives canoniques (`types.vr`) {#canonical-primitives-types-vr}

Chaque variante ci-dessous est déclarée dans `core/architecture/types.vr`.
Une capacité précise les opérations qu'un cog peut effectuer sur une
ressource étiquetée.

```verum
public type Capability is
    | Read(ResourceTag)
    | Write(ResourceTag)
    | Exec(ExecTarget)
    | Escalate(PrivilegeRealm)
    | Spawn(TaskLifetime)
    | TimeBound(ExpirationPolicy)
    | Persist(PersistenceMedium)
    | Network(NetProtocol, NetDirection)
    | CustomCapability(Text);   // enregistrée dans capability_ontology.vr

public type Foundation is
    | ZfcTwoInacc               // valeur par défaut dans @arch_module
    | Hott
    | Cubical
    | Cic
    | Mltt
    | Eff
    | CustomFoundation(Text, Text);

public type MsfsStratum is
    | LFnd                      // fondationnel — la plupart des modules y vivent
    | LCls
    | LClsTop
    | LAbs;

// Neuf étapes de cycle de vie ; la plupart portent un Text justificatif ou une liste de conditions.
public type Lifecycle is
    | Hypothesis(ConfidenceLevel)
    | Plan(Text)
    | Postulate(Text)
    | Definition
    | Conditional(List<Text>)
    | Theorem(Text)
    | Interpretation(Text)
    | Retracted(Text, Maybe<Text>)
    | Obsolete(Text, Maybe<Text>);
```

Un en-tête de module peut décrire des définitions sans affirmer de
preuve. Par exemple, le module des codes d'erreur Windows déclare :

```verum
@arch_module(lifecycle = Lifecycle.Definition)
module core.sys.windows.winerror;
```

## Catalogue des antipatterns (`anti_patterns.vr`) {#anti-pattern-roster-antipatterns-vr}

46 antipatterns canoniques répartis en cinq bandes, chacun associé à un
code stable `ATS-V-AP-NNN` renvoyé par `anti_pattern_code_str` :

- **AP-001..010** — cœur capacités et composition (p. ex. `CapabilityEscalation`, `CapabilityLeak`, `DependencyCycle`, `LifecycleRegression`).
- **AP-011..026** — extensions frontière, cycle de vie et ontologie de capacités (p. ex. `AbsoluteBoundaryAttempt`, `FoundationDowngrade`, `DeclarationDrift`).
- **AP-027..032** — volets modal-temporels MTAC (p. ex. `TemporalInconsistency`, `CounterfactualBrittleness`, `YonedaInequivalentRefactor`).
- **AP-033..040** — bande d'hygiène d'articulation CVE (p. ex. `RetractedCitationUse`, `BoundlessAudit`, `SelfReferenceWithoutOperator`).
- **AP-041..046** — bande d'honnêteté de preuve et anti-reward-hacking (`VacuousContract`, `SilentAdmitLeak`, `BareBoolWitnessField`, `MissingNonVacuityWitness`, `UncertifiedBuiltinOrAxiom`, `MissingNegativeControl`).

Chaque `AntiPatternViolation` transporte `code`, `severity`, `summary`,
`human_message` et `auto_fix_suggestion: Maybe<Text>`, tandis que
`DiagnosticContext` fournit `cog_name` et `parent_module`.

```verum
public type Severity is
    | Error     // erreur bloquante — fait échouer les audits stricts
    | Warning   // non bloquant — défaut en mode souple
    | Hint;     // amélioration consultative
```

## Calcul Architectural Modal-Temporel (`mtac.vr`) {#modal-temporal-architectural-calculus-mtac-vr}

MTAC formalise l'évolution temporelle et par branchement de décisions
des Shapes architecturales à l'aide de `TimePoint`, `Decision`,
`Observer`, `ArchProposition`, `ModalAssertion`, `ArchEvolution`,
`CounterfactualPair` et `AdjunctionWitness` :

```verum
public type ModalAssertion is
    | Necessity(ArchProposition)
    | Possibility(ArchProposition)
    | Eventually(ArchProposition)
    | Always(ArchProposition)
    | Until(ArchProposition, ArchProposition)
    | CounterfactualImpl(ArchProposition, ArchProposition);

public fn modal_is_temporal(m: ModalAssertion) -> Bool;
public fn modal_is_modal(m: ModalAssertion) -> Bool;
public fn time_point_precedes(a: TimePoint, b: TimePoint) -> Bool;
public fn observer_full_canonical_roster() -> List<Observer>;
public fn adjunction_witness_is_adjoint_of(
    a: AdjunctionWitness, b: AdjunctionWitness
) -> Bool;
```

## Raisonnement contrefactuel (`counterfactual.vr`) {#counterfactual-reasoning-counterfactual-vr}

Analyse non destructive de type « et si » sur les métriques
architecturales : « cette refactorisation préserverait-elle l'invariant
X si nous avions choisi une décision alternative ? ». Les deux décisions
restent des Shapes typées ; le moteur calcule des métriques comparatives
sans muter les registres sources.

```verum
public type ArchMetric is
    | ExposedCapabilityCount
    | RequiredCapabilityCount
    | ReadCapabilityCount
    | WriteCapabilityCount
    | NetworkCapabilityCount
    | BoundaryInvariantCount
    | CompositionDegree
    | LinearResourceCount
    | StratumOrdinal
    | CveCompleteness
    | StrictModeFlag
    | CustomMetric(Text);

public type CounterfactualReport is {
    schema_version:          Int,
    pair_name:               Text,
    base_decision:           Text,
    alt_decision:            Text,
    metric_comparisons:      List<MetricComparison>,
    invariant_evaluations:   List<InvariantEvaluation>,
    overall_stable:          Bool,
    diverging_metric_count:  Int,
};
```

`overall_stable` est vrai si et seulement si `invariant_evaluations`
n'est pas vide et que chaque évaluation porte le statut
`InvariantStatus.HoldsBoth`.

## Analyseur d'adjonctions (`adjunction.vr`) {#adjunction-analyzer-adjunction-vr}

Modélise les refactorisations architecturales comme des paires de
foncteurs adjoints `F: Old → New ⊣ G: New → Old`, en reconnaissant
quatre adjonctions canoniques (`InlineExtract`, `SpecialiseGeneralise`,
`DecomposeCompose`, `StrengthenWeaken`) plus `CustomAdjunction(Text)`.
L'analyse produit une `AdjunctionAnalysis` au verdict `Accepted`,
`BrokenAdjointPair`, `PreservationFailure` ou `GainClaimFailure`, et
compose les séquences via `RefactoringChain` / `ChainAnalysis`.

## Vérificateur d'équivalence de Yoneda (`yoneda.vr`) {#yoneda-equivalence-checker-yoneda-vr}

`YonedaVerdict` est un enregistrement résumant l'accord sur le registre
canonique des cinq observateurs (`EndUser`, `PeerCog`, `Stakeholder`,
`Auditor`, `Adversary`) :

```verum
public type YonedaVerdict is {
    schema_version:     Int,
    agreements:         List<ObserverAgreement>,
    equivalent:         Bool,
    disagreement_count: Int,
};
```

Deux Shapes architecturales sont équivalentes au sens de Yoneda si et
seulement si `agreements` n'est pas vide et que chaque observateur
canonique projette `AgreementStatus.Agree`. Inspectez directement
`agreements` pour consulter les `ShapeObservation` de base et
alternatives de chaque observateur et repérer un désaccord ;
`disagreement_count` résume le nombre d'entrées `Disagree`.

## Composition (`composition.vr`) {#composition-composition-vr}

La composition typée `A ⊗ B` produit `CompositionResult`
(`Composed(ModuleShape) | Rejected(List<AntiPatternViolation>)`) et est
soumise à l'épingle d'associativité `(A ⊗ B) ⊗ C ≡ A ⊗ (B ⊗ C)` pour
tout triplet compatible deux à deux.

## Invariants de corpus (`corpus.vr`) {#corpus-invariants-corpus-vr}

Les invariants inter-cogs portent sur l'ensemble du graphe de
dépendances plutôt que sur un seul module. Les quatre vérifications
canoniques de `CorpusInvariant` sont :

- `NoCircularDependencies` — le graphe de composition est acyclique sur l'ensemble des cogs.
- `FoundationConsistency` — tous les cogs partagent une même fondation, ou les paires de fondations distinctes déclarent un `@framework(bridge_corpus, ...)` explicite.
- `NoLAbsClaim` — aucun cog ne déclare `MsfsStratum.LAbs`.
- `CapabilityClosure` — chaque capacité requise est exposée par un cog producteur ou enregistrée avec `transfers_privilege: true` dans `capability_ontology`.

Chaque `CorpusViolation` transporte `kind`, `summary`, `human_message`
et `affected_cogs`.

## Orchestrateur de phase (`phase.vr`) {#phase-orchestrator-phase-vr}

`core.architecture.phase` reflète `verum_kernel::arch_phase`, qui
s'exécute entre l'inférence de types et la génération de code VBC
(connecté dans `crates/verum_compiler/src/pipeline/ats_v_phase.rs`). La
surface côté Verum expose `ModuleArchResult`, `ArchPhaseReport`,
`CompositionStep`, `CompositionVerificationReport`, des fonctions pures
de prédicat et d'agrégation (`module_arch_result_is_load_bearing`,
`arch_phase_report_is_load_bearing`, `arch_phase_report_total_violations`,
`composition_verification_is_load_bearing`) ainsi que le pont
`@kernel_discharge("kernel_arch_phase_orchestrator")` adossé à
`verum_kernel::arch_phase::run_arch_phase`.

## Statut {#status}

| Fichier | Statut |
|---|---|
| `mod.vr` | **undocumented** — racine du module et réexportations |
| `types.vr` | **unverified** — primitives canoniques — [core-tests/architecture/types](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/types) |
| `anti_patterns.vr` | **unverified** — catalogue de 46 motifs et ponts — [core-tests/architecture/anti_patterns](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/anti_patterns) |
| `mtac.vr` | **unverified** — primitives MTAC et utilitaires — [core-tests/architecture/mtac](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/mtac) |
| `counterfactual.vr` | **unverified** — métriques contrefactuelles et rapport — [core-tests/architecture/counterfactual](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/counterfactual) |
| `adjunction.vr` | **unverified** — analyseur et chaîne de refactorisation — [core-tests/architecture/adjunction](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/adjunction) |
| `yoneda.vr` | **unverified** — vérificateur et registre d'observateurs — [core-tests/architecture/yoneda](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/yoneda) |
| `composition.vr` | **regression-only** — composition `⊗` et épingle d'associativité — [core-tests/architecture/composition](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/composition) |
| `corpus.vr` | **regression-only** — 4 invariants de base — [core-tests/architecture/corpus](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/corpus) |
| `phase.vr` | **regression-only** — surface d'orchestration — [core-tests/architecture/phase](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/phase) |
| `parse.vr` | **regression-only** — erreur d'analyse et épingle des 13 champs — [core-tests/architecture/parse](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/parse) |
| `capability_ontology.vr` | **unverified** — registre de capacités personnalisées — [core-tests/architecture/capability_ontology](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/capability_ontology) |

## Alignement croisé {#cross-side-alignment}

Les primitives côté noyau résident dans `crates/verum_kernel/src/arch*.rs`.
`crates/verum_kernel/tests/k_arch_v_alignment.rs` est l'épingle croisée :
toute dérive (nouvelle variante d'un côté, champ renommé de l'autre ou
écart de sévérité) fait échouer la CI avant fusion.

Cette discipline est identique à celle de
`crates/verum_common/src/well_known_types.rs` ↔
`core/base/primitives.vr` — une unique source canonique de vérité côté
noyau, une projection native Verum côté bibliothèque et un test
d'alignement qui échoue en cas de dérive.
