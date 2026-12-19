---
sidebar_position: 4
title: architecture
description: "Bibliothèque du système de types architectural ATS-V — types canoniques + 32 anti-patrons + MTAC + raisonnement contrefactuel / adjonction / Yoneda / composition / corpus / orchestration de phase."
status: regression-only
locale: "fr"
canonicalId: "stdlib/architecture"
canonicalSha256: "0b9f4b909a06ac43"
slug: "/fr/docs/stdlib/architecture"
---

# `core.architecture` — système de types architectural ATS-V {#core-architecture-ats-v-architectural-type-system}

`core.architecture` est le versant natif Verum du **système de types
architectural v6.5 (ATS-V)**. Il reflète les primitives côté noyau dans
`crates/verum_kernel::arch*` via le test d’ancrage inter-côtés dans
`crates/verum_kernel/tests/k_arch_v_alignment.rs`, qui fait échouer l’IC en
cas de dérive.

## Discipline de réutilisation plutôt que d’invention {#reuse-over-invention-discipline}

L’extension ATS-V n’est intentionnellement PAS un système de types séparé. Elle
réutilise la surface existante du langage :

1. **UN attribut typé** — `@arch_module(...)` — reconnu par la
   répartition interne du compilateur. Suit le principe architectural V8.1 META1
   et la forme générique `identifier(args)` dans
   `grammar/verum.ebnf`.
2. **CETTE bibliothèque** — des déclarations `type X is variant_list`
   natives Verum qui reflètent les primitives côté noyau.
3. **Des ponts de décharge de noyau par module** déclarés en tant qu’axiomes
   `@kernel_discharge(<intrinsic>)` — un par sous-système architectural.
   Même motif que `core.verify.separation_soundness`
   et `core.verify.codegen_soundness`.

Zéro nouveau mot-clé ; zéro nouvelle phase de compilateur ; tout réutilise la
machinerie existante d’attributs, d’axiomes et d’ancrage inter-côtés.

## Déclarations de modules et couverture {#module-declarations-and-coverage}

Chaque module sous `core/` doit posséder une déclaration `@arch_module(...)`
analysée. La porte `pin_universal_arch_module_coverage_in_core` vérifie
les attributs de module et valide leurs arguments via l’analyseur
d’attributs d’architecture. Un commentaire contenant le nom de l’attribut n’est pas une déclaration.
La porte signale les déclarations manquantes ou malformées ; elle n’établit pas
la correction fonctionnelle ni la complétude de l’analyse architecturale d’un module.

`Lifecycle.Definition` identifie une définition plutôt qu’un théorème démontré.
N’ajoutez pas d’étiquettes de théorèmes, d’invariants préservés ou de témoins de preuve uniquement pour
satisfaire la couverture. Ajoutez uniquement les contraintes et les preuves que le module fournit
réellement. En particulier, un champ `requires` ou `exposes` omis n’impose aucune
contrainte écrite par l’auteur, tandis qu’une liste explicitement vide contraint cette surface
à être vide. Une valeur inférée ou par défaut ne constitue pas une preuve d’intention écrite.

Le vocabulaire typé est partagé avec `core.architecture.types`. Une déclaration
doit toujours être interprétée conjointement avec les opérations résolues du compilateur,
les entrées d’analyse disponibles et toute preuve vérifiée indépendamment. Voir
[architecture inférée et figée](../architecture-types/ats-v2-direction.md) pour les
rôles distincts des déclarations, des dépendances inférées et des obligations de preuve.

## Répertoire des modules (12 fichiers, 4 703 lignes) {#module-roster-12-files-4-703-lines}

| Fichier | Lignes | Contenu |
|---|---:|---|
| `types.vr`              | 1767 | Primitives canoniques — Capability / Boundary / Composition / Lifecycle / Foundation / Tier / MsfsStratum / CveClosure / Shape / CapabilitySchema |
| `anti_patterns.vr`      |  691 | Catalogue de 32 anti-patrons — AntiPatternCode / AntiPatternViolation / Severity / DiagnosticContext + 12 ponts de décharge de noyau |
| `mtac.vr`               |  458 | Calcul architectural modal-temporel — témoins modaux/temporels/d’adjonction + catalogue d’observateurs canoniques |
| `adjunction.vr`         |  294 | Analyseur d’adjonctions pour le refactorisation — CanonicalAdjunction / Refactoring / AdjunctionAnalysis / RefactoringChain |
| `counterfactual.vr`     |  283 | Raisonnement contrefactuel non destructif — ArchMetric / MetricValue / InvariantStatus / CounterfactualReport |
| `yoneda.vr`             |  244 | Vérificateur d’équivalence de Yoneda — ShapeObservation / AgreementStatus / YonedaVerdict |
| `phase.vr`              |  183 | Orchestrateur de la phase 6.5 d’ATS-V — ModuleArchResult / ArchPhaseReport / CompositionStep / CompositionVerificationReport |
| `corpus.vr`             |  143 | Invariants inter-cogs — CorpusInvariant / CorpusViolation / CorpusReport + 4 vérifications de base |
| `composition.vr`        |  128 | Opération typée A ⊗ B — CompositionResult + ancrage d’associativité |
| `parse.vr`              |  117 | Type d’erreur de l’analyseur `@arch_module(...)` — ArchParseError (5 variantes) + ancrage du catalogue de champs canoniques |
| `capability_ontology.vr`|  112 | Noms de capacités `Custom` enregistrés |
| `mod.vr`                |  283 | Réexports + en-tête de module |

## Primitives canoniques (`types.vr`) {#canonical-primitives-types-vr}

Chaque variante ci-dessous est lue depuis `core/architecture/types.vr`. Une
capacité spécifie les opérations qu’un cog peut effectuer sur une ressource étiquetée.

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
    | CustomCapability(Text);   // enregistré dans capability_ontology.vr

public type Foundation is
    | ZfcTwoInacc               // valeur par défaut dans @arch_module
    | Hott
    | Cubical
    | Cic
    | Mltt
    | Eff
    | CustomFoundation(Text, Text);

public type MsfsStratum is
    | LFnd                      // fondationnel — la plupart des modules vivent ici
    | LCls
    | LClsTop
    | LAbs;

// Neuf étapes de cycle de vie, la plupart portant un Text de justification. Il n’y
// a ni `Sketch`, ni `Lemma`, ni `Deprecated`.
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

Un en-tête de module peut décrire des définitions sans affirmer de preuve. Par
exemple, le module des codes d’erreur Windows déclare :

```verum
@arch_module(lifecycle = Lifecycle.Definition)
module core.sys.windows.winerror;
```

## Catalogue des anti-patrons (`anti_patterns.vr`) {#anti-pattern-roster-antipatterns-vr}

32 anti-patrons canoniques, chacun doté d’un `AntiPatternCode` stable (par ex.
`AP001_GodModule`, `AP017_FoundationDowngrade`,
`AP032_CorpusObservationGap`). Chaque violation remonte avec un
`DiagnosticContext` (module / portée / sévérité / témoin de décharge de
noyau) qui passe par le pipeline de diagnostics standard — aucune
remontée par canal auxiliaire.

Niveaux de sévérité : `Hint | Info | Warning | Error | KernelBlock`. Le
niveau supérieur (`KernelBlock`) fait échouer strictement la phase de vérification ; les
autres apparaissent comme diagnostics sans interrompre l’exécution.

## Calcul architectural modal-temporel (`mtac.vr`) {#modal-temporal-architectural-calculus-mtac-vr}

MTAC formalise l’évolution temporelle des formes architecturales :

```verum
public type ModalKind is Necessity | Possibility | Strict | Weak;
public type TemporalKind is Always | Eventually | Until | Since;

public fn modal_is_temporal(m: &ModalKind) -> Bool;
public fn modal_is_modal(m: &ModalKind) -> Bool;
public fn time_point_precedes(a: &TimePoint, b: &TimePoint) -> Bool;
public fn observer_full_canonical_roster() -> List<Observer>;
public fn adjunction_witness_is_adjoint_of(
    w: &AdjunctionWitness, f: &Functor, g: &Functor
) -> Bool;
```

## Raisonnement contrefactuel (`counterfactual.vr`) {#counterfactual-reasoning-counterfactual-vr}

Analyse non destructive « et si » sur les métriques architecturales :
« ce refactorisation préserverait-il l’invariant X si je l’appliquais ? ». Le
moteur ne modifie jamais les registres faisant autorité — chaque
contrefactuel est calculé sur une surcouche temporaire puis
écarté.

```verum
// Dix métriques, chacune un COMPTE ou un ordinal sur une dimension — pas les
// cinq noms agrégés que cette page listait auparavant.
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
    | CveCompleteness;

// Le rapport nomme les deux DÉCISIONS qu’il compare et contient les résultats
// par métrique et par invariant ; il n’y a ni paire de tables baseline/counterfactual
// ni champ `is_safe`.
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

## Analyseur d’adjonctions (`adjunction.vr`) {#adjunction-analyzer-adjunction-vr}

Identifie les adjonctions canoniques dans la base de code et propose des
chaînes de refactorisation qui les préservent. Le motif « F ⊣ G » est
détecté structurellement (isomorphisme d’ensembles Hom attesté à la frontière
d’appel) ; les refactorisations qui brisent l’adjonction remontent comme
diagnostics.

## Vérificateur d’équivalence de Yoneda (`yoneda.vr`) {#yoneda-equivalence-checker-yoneda-vr}

`YonedaVerdict` est un ENREGISTREMENT, pas un type somme :

```verum
public type YonedaVerdict is {
    schema_version:     Int,
    agreements:         List<ObserverAgreement>,
    equivalent:         Bool,
    disagreement_count: Int,
};
```

Deux formes architecturales sont équivalentes au sens de Yoneda ssi elles s’accordent sur
tous les observateurs, ce qu’indique `equivalent` ; le vérificateur
énumère le catalogue canonique d’observateurs et consigne l’accord de CHAQUE observateur
dans `agreements`, avec `disagreement_count` en résumé.
Lisez les observateurs en désaccord depuis `agreements` — le verdict ne
porte pas un contre-exemple unique.

Les types de verdict et d’observation sont déclarés dans `core/architecture/yoneda.vr`.

## Composition (`composition.vr`) {#composition-composition-vr}

Opération A ⊗ B dotée d’un ancrage d’associativité : `(A ⊗ B) ⊗ C ≡ A ⊗ (B ⊗ C)`
doit être vérifiée pour tout triplet composable. Le test d’ancrage fait échouer l’IC en
cas de dérive de la sémantique de `CompositionResult`.

## Invariants de corpus (`corpus.vr`) {#corpus-invariants-corpus-vr}

Invariants inter-cogs valables sur l’ensemble du graphe de
dépendances — non pas par module mais au niveau du corpus. Quatre vérifications
de base : monotonie de fondation, monotonie de cycle de vie,
respect des strates, conservation de la clôture CVE. Chaque violation porte
les deux cogs impliqués ainsi que le témoin.

## Orchestrateur de phase (`phase.vr`) {#phase-orchestrator-phase-vr}

Le point d’entrée de la phase 6.5 d’ATS-V. La compilation par module passe
par `phase::run_module(...)` ; la composition inter-modules passe
par `phase::compose(...)`. Toutes deux renvoient des rapports structurés
avec des charges utiles complètes de diagnostics.

## Statut {#status}

| Fichier | Statut |
|---|---|
| `mod.vr` / `types.vr` | **non documenté** — primitives canoniques + réexports — pas encore de suite de conformité |
| `anti_patterns.vr` | **non vérifié** — catalogue complet des 32 anti-patrons — [core-tests/architecture/anti_patterns](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/anti_patterns) |
| `mtac.vr` | **non vérifié** — primitives MTAC complètes + aides — [core-tests/architecture/mtac](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/mtac) |
| `counterfactual.vr` | **non vérifié** — surface complète des rapports — [core-tests/architecture/counterfactual](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/counterfactual) |
| `adjunction.vr` | **non vérifié** — analyseur + chaîne de refactorisation — [core-tests/architecture/adjunction](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/adjunction) |
| `yoneda.vr` | **non vérifié** — vérificateur + catalogue d’observateurs — [core-tests/architecture/yoneda](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/yoneda) |
| `composition.vr` | **régression uniquement** — ⊗ + ancrage d’associativité — [core-tests/architecture/composition](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/composition) |
| `corpus.vr` | **régression uniquement** — 4 invariants de base — [core-tests/architecture/corpus](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/corpus) |
| `phase.vr` | **régression uniquement** — surface de l’orchestrateur — [core-tests/architecture/phase](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/phase) |
| `parse.vr` | **régression uniquement** — erreur de l’analyseur + ancrage du catalogue — [core-tests/architecture/parse](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/parse) |
| `capability_ontology.vr` | **non vérifié** — registre des capacités `Custom` — [core-tests/architecture/capability_ontology](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/capability_ontology) |

## Alignement inter-côtés {#cross-side-alignment}

Les primitives côté noyau résident dans `crates/verum_kernel::arch*`.
`crates/verum_kernel/tests/k_arch_v_alignment.rs` est l’ancrage
inter-côtés : toute dérive (nouvelle variante d’un côté, champ renommé de
l’autre, réordonnancement des niveaux de sévérité) fait échouer l’IC avant fusion.

C’est la même discipline d’alignement que
`crates/verum_common/src/well_known_types.rs`
↔ `core/base/primitives.vr` — une unique source de vérité canonique du
côté noyau, une projection native Verum du côté bibliothèque, et un test
d’ancrage qui échoue en cas de dérive.
