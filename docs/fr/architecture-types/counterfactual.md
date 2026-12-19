---
sidebar_position: 11
title: "Moteur de raisonnement contrefactuel"
description: "Raisonnement « et si ? » non destructif sur les Shapes architecturales — retirer une primitive, changer une Foundation, rétrograder un Lifecycle et voir quels invariants tiennent dans les deux scénarios."
locale: "fr"
canonicalId: "architecture-types/counterfactual"
canonicalSha256: "ea7e2bebe345c0f6"
slug: "/fr/docs/architecture-types/counterfactual"
---

# Moteur de raisonnement contrefactuel {#counterfactual-reasoning-engine}

ATS-V embarque un **évaluateur contrefactuel non destructif** — un
moteur de raisonnement qui répond à la question *« qu’adviendrait-il des
invariants de ce projet si nous modifions une primitive architecturale ? »*
sans modifier le code source, sans recompiler le projet
et sans perturber l’audit en cours.

Le moteur fait partie du pipeline d’audit (`verum audit
--counterfactual`) et produit des rapports structurés adaptés à
l’archivage dans les chroniques d’audit. Les rapports orientent les décisions
de conception : *cet invariant est-il fragile ? le retrait d’une contrainte
Foundation brise-t-il notre garantie de sûreté ? la promotion d’une
hypothèse `[H]` en théorème `[T]` stabiliserait-elle notre graphe d’import ?*

Cette page explique les primitives du moteur, les types de
contrefactuels qu’il traite et la manière de lire ses rapports.

## 1. Cas d’usage motivateurs {#1-the-motivating-use-cases}

Trois questions concrètes auxquelles le moteur répond.

### 1.1 *« Cet invariant est-il fragile ? »* {#1-1-is-this-invariant-fragile}

Un projet déclare un invariant — par exemple, « aucun cog de
`Tier.Aot` ne peut importer un cog de `Tier.Interp` ». L’invariant
tient aujourd’hui. L’ingénieur veut savoir : *si nous assouplissons la
contrainte en introduisant un nouveau pont de niveau, l’invariant
tient-il toujours dans le scénario assoupli ?*

Le moteur évalue l’invariant dans le scénario de base et dans le
scénario contrefactuel, classe le résultat et produit un rapport.

### 1.2 *« Et si nous retirions une primitive ? »* {#1-2-what-if-we-dropped-a-primitive}

Le projet Verum envisage de retirer une primitive dépréciée — par exemple,
la variante héritée `Lifecycle.Plan`. Avant de la supprimer, l’ingénieur
veut savoir : *quels invariants tiennent actuellement grâce
à l’existence de `Plan` ? sa suppression provoquerait-elle des
régressions en aval ?*

Le moteur simule un projet où `Plan` n’existe pas,
réévalue chaque invariant et rapporte les deltas.

### 1.3 *« L’audit est-il non vacueux ? »* {#1-3-is-the-audit-non-vacuous}

Un relecteur sceptique se demande : *l’audit rapporte 31 des 32
anti-modèles comme `ok` — mais ces verdicts `ok` reflètent-ils réellement
du fond, ou sont-ils tautologiques ?*

Le moteur construit des scénarios contrefactuels conçus pour
*violer* chaque anti-modèle et confirme que l’audit signale bien
la violation. Un audit qui réussit tautologiquement rapporterait tous
les contrefactuels comme réussissant encore ; un audit substantiel signale
chaque violation correctement. C’est l’*épingle de vivacité* de l’audit.

## 2. Le verdict à quatre branches {#2-the-four-arm-verdict}

Pour chaque évaluation contrefactuelle, le moteur émet l’un des quatre
verdicts suivants :

| Verdict | Signification |
|---------|---------------|
| **HoldsBoth** | L’invariant tient à la fois dans le scénario de base et dans le scénario contrefactuel. ✓ — l’invariant est *stable*. |
| **HoldsBaseOnly** | L’invariant tient dans le scénario de base mais se brise dans le contrefactuel. ✗ — l’invariant est *fragile* (dépend de la primitive inchangée). |
| **HoldsVarOnly** | L’invariant tient dans le contrefactuel mais pas dans le scénario de base. ⚠ — l’invariant est une *amélioration non réalisée* ; le changement *corrigerait* quelque chose. |
| **HoldsNeither** | L’invariant échoue dans les deux scénarios. ✗✗ — l’invariant est *fondamentalement instable* ; l’affirmation du projet est fausse. |

Un projet *stable* obtient `HoldsBoth` pour chaque rapport contrefactuel.
Un projet présentant des résultats `HoldsBaseOnly` possède des invariants fragiles ;
l’ingénieur examine chaque invariant fragile et décide si
la dépendance est intentionnelle (p. ex. « oui, cet invariant
requiert Tier.Aot — cela fait partie de la conception ») ou accidentelle
(refactoriser pour supprimer la dépendance).

## 3. Types primitifs — `ArchProposition` et `ArchMetric` {#3-primitive-types-archproposition-and-archmetric}

Le moteur opère à deux niveaux :

### 3.1 `ArchProposition` — invariants symboliques {#3-1-archproposition-symbolic-invariants}

`ArchProposition` est la forme symbolique d’un invariant
architectural. La batterie canonique couvre des propositions telles que :

- « tout cog de Lifecycle `[T]` ne compose qu’avec des cogs `[T]/[D]/[C]` »
  (régression de cycle de vie).
- « aucun cog n’importe à travers des fondations sans pont » (dérive
  de fondation).
- « chaque axiome de cadre est énuméré » (complétude de l’inventaire
  d’axiomes).
- « chaque passe de génération de code est soit déchargée soit dotée d’une
  reconnaissance de dette publiée » (attestation de génération de code).

Une proposition est évaluée par rapport à un état du projet — l’union
de la `Shape` de chaque cog annoté plus le graphe inter-cogs.

### 3.2 `ArchMetric` — ligne de base quantitative {#3-2-archmetric-quantitative-baseline}

`ArchMetric` est une ligne de base numérique par projet. La batterie
par défaut comprend 11 métriques :

| Métrique | Ce qu’elle compte |
|----------|-------------------|
| `total_annotated_cogs` | Cogs portant `@arch_module(...)` |
| `theorem_cogs` | Cogs portant `Lifecycle.Theorem(...)` |
| `definition_cogs` | Cogs portant `Lifecycle.Definition` |
| `conditional_cogs` | Cogs portant `Lifecycle.Conditional(...)` |
| `postulate_cogs` | Cogs portant `Lifecycle.Postulate(...)` |
| `hypothesis_cogs` | Cogs portant `Lifecycle.Hypothesis(...)` |
| `interpretation_cogs` | Cogs portant `Lifecycle.Interpretation(...)` |
| `framework_axioms` | Marqueurs `@framework(...)` distincts |
| `composes_with_edges` | Total des arêtes dans le graphe de composition |
| `cross_foundation_edges` | Arêtes reliant des Foundations incompatibles |
| `boundary_invariant_count` | Déclarations `BoundaryInvariant` distinctes |

Les métriques sont des *deltas* sous contrefactuel : le rapport montre
combien de cogs changent de Lifecycle, combien d’arêtes sont ajoutées ou retirées,
et combien d’axiomes de cadre sont introduits.

## 4. Le schéma `CounterfactualReport` {#4-the-counterfactualreport-schema}

Chaque évaluation produit un `CounterfactualReport` :

```json
{
  "schema_version": 1,
  "verum_version": "0.x.y",
  "generated_at": "2026-05-02T15:30:00Z",
  "scenario": {
    "base":          { "name": "current", "primitives_dropped": [], "primitives_added": [] },
    "counterfactual":{ "name": "without-Plan", "primitives_dropped": ["Lifecycle.Plan"] }
  },
  "propositions": [
    {
      "proposition": "lifecycle_regression_zero",
      "verdict": "HoldsBoth",
      "base_witness":         { "regressions": 0 },
      "counterfactual_witness":{ "regressions": 0 }
    },
    {
      "proposition": "no_legacy_plan_in_strict",
      "verdict": "HoldsBaseOnly",
      "base_witness":         { "violations": 0, "reason": "Plan exists" },
      "counterfactual_witness":{ "violations": 4, "offending_cogs": [...] }
    }
  ],
  "metrics": [
    {
      "metric": "total_annotated_cogs",
      "base":           267,
      "counterfactual": 263,
      "delta":          -4
    }
  ]
}
```

La version de schéma 1 est le schéma actuel ; les versions futures
préserveront la compatibilité ascendante.

## 5. Gestion des invariants vides {#5-empty-invariant-handling}

Une question subtile d’exactitude : *que rapporte le moteur lorsque
l’ensemble d’invariants est vide ?* La politique par défaut est **« invariants
vides → instable par défaut »**. Un ensemble d’invariants vide
indique que l’ingénieur a oublié de spécifier ce qu’il veut
voir vérifié ; rapporter `HoldsBoth` serait vacueux.

Ce comportement par défaut apparaît sous forme de `HoldsNeither` dans le rapport — les deux
scénarios échouent à la vérification d’invariant vide. Le correctif : déclarer
des invariants explicites. Ce comportement protège contre la tautologie
silencieuse.

## 6. La batterie par défaut à cinq entrées {#6-the-five-entry-default-battery}

L’invocation par défaut `--counterfactual` exécute une batterie à cinq
entrées conçue pour exercer chaque branche de `InvariantStatus` :

| # | Nom de la batterie | Verdict visé |
|---|--------------------|--------------|
| 1 | `lifecycle_regression_zero_base` | `HoldsBoth` (✓) |
| 2 | `legacy_plan_removal` | `HoldsBaseOnly` (fragile) |
| 3 | `tier_bridge_introduction` | `HoldsVarOnly` (amélioration) |
| 4 | `empty_invariant_pin` | `HoldsNeither` (sentinelle) |
| 5 | `foundation_drift_recovery` | `HoldsBoth` après pont |

Chaque branche de verdict est exercée. Un bogue dans le moteur qui confondrait
deux branches ferait surface immédiatement car le verdict d’au moins une entrée
changerait.

## 7. Lire un rapport `HoldsBaseOnly` {#7-reading-a-holdsbaseonly-report}

`HoldsBaseOnly` est la branche la plus informative — elle identifie
les invariants fragiles. Un flux de travail typique :

1. L’ingénieur exécute `verum audit --counterfactual` et remarque
   une entrée `HoldsBaseOnly`.
2. Le champ `counterfactual_witness` de l’entrée liste les cogs / arêtes
   qui échoueraient dans le contrefactuel.
3. L’ingénieur se demande : *cette dépendance est-elle intentionnelle ?*
   - **Oui** — l’invariant est architecturalement lié à la
     primitive inchangée. Documenter la dépendance dans l’annotation
     de la proposition.
   - **Non** — refactoriser pour supprimer la dépendance, puis réexécuter.
4. Réexécuter ; l’entrée rapporte désormais `HoldsBoth`.

Cette discipline transforme « nous espérons que l’architecture est stable » en
« nous disposons de rapports explicites de chaque fragilité, documentant
quelles fragilités sont intentionnelles ».

## 8. Scénarios contrefactuels personnalisés {#8-custom-counterfactual-scenarios}

La batterie par défaut n’est pas exhaustive. Des scénarios personnalisés sont
déclarés dans `verum.toml` :

```toml
[ats_v.counterfactual.scenarios.demote-research]
description = "What if research cogs lose [T] status?"
primitives_dropped = []
primitives_modified = [
    { cog = "research.*", lifecycle = "Lifecycle.Hypothesis(Medium)" }
]
invariants = [
    "no_research_cited_from_production",
    "production_audit_remains_load_bearing"
]
```

Les scénarios personnalisés s’exécutent aux côtés de la batterie par défaut. Le
rapport combiné est archivé en un seul lot.

## 9. La table de répartition — prédicats d’invariants {#9-the-dispatch-table-invariant-predicates}

Chaque proposition évaluée par le moteur est enregistrée dans une
**table de répartition** — une correspondance statique entre le nom de proposition et la
fonction prédicat :

| Proposition | Prédicat |
|-------------|----------|
| `lifecycle_regression_zero` | parcourt chaque arête de composition, compte les violations de rang |
| `no_legacy_plan_in_strict` | parcourt chaque cog avec `strict: true`, compte `Plan(...)` |
| `tier_bridge_present_for_mixing` | parcourt chaque arête `Tier.Aot ↔ Tier.Interp`, vérifie l’attribut de pont |
| `framework_axiom_inventory_complete` | énumère les marqueurs `@framework(...)`, vérifie la correspondance avec la liste côté audit |
| `codegen_attestation_no_orphans` | énumère les passes de génération de code, vérifie que chaque entrée possède `Discharged`/`AdmittedWithIou` |
| `kernel_v0_roster_filesystem_match` | parcourt le manifeste `kernel_v0`, vérifie le système de fichiers |
| `differential_kernel_zero_disagreements` | exécute le noyau différentiel sur les certificats canoniques |

La table de répartition est elle-même un artefact architectural — ajouter
une proposition exige d’ajouter un prédicat, de l’enregistrer dans la
table et d’ajouter une entrée de batterie qui l’exerce. La chronique d’audit
porte alors le verdict de la nouvelle proposition.

## 10. Références croisées {#10-cross-references}

- [Aperçu des anti-modèles](./anti-patterns/overview.md) — le
  catalogue des défauts architecturaux que les propositions expriment.
- [Adjonctions](./adjunctions.md) — un moteur connexe qui
  reconnaît les transitions contrefactuelles *récupérables*.
- [MTAC](./mtac.md) — le vocabulaire modal-temporel qui
  formalise les rôles d’observateur dans le raisonnement contrefactuel.
- [Protocole d’audit](./audit-protocol.md) — le lanceur de portes.
- [Vérification → portes de sûreté](../verification/soundness-gates.md)
  — la formalisation au niveau des prédicats.
