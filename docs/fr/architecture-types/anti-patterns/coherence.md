---
sidebar_position: 4
title: "Anti-patrons de cohérence — fusionnés dans la bande ontologique"
description: "Avis de redirection et index complet du catalogue AP-001..AP-040. La bande de cohérence a été consolidée avec la bande d'articulation sur une unique page ontologique ; la bande d'hygiène d'articulation CVE (AP-033..AP-040) y figure également. Cette page constitue la correspondance canonique patron → page."
slug: "/fr/docs/architecture-types/anti-patterns/coherence"
locale: "fr"
canonicalId: "architecture-types/anti-patterns/coherence"
canonicalSha256: "487980167869696f"
---

# Anti-patrons de cohérence — fusionnés {#coherence-anti-patterns-merged}

Le précédent catalogue en quatre bandes (classical / articulation /
coherence / MTAC) a été consolidé pour correspondre au catalogue
canonique des anti-patrons, qui utilise trois bandes :

1. **Noyau capacité / composition** (AP-001 .. AP-010) —
   voir [classical](./classical.md).
2. **Ontologie frontière / cycle de vie / capacité + hygiène
   d'articulation CVE** (AP-011 .. AP-026 + AP-033 .. AP-040) —
   voir [articulation](./articulation.md). Cette page consolide les
   précédentes bandes « articulation », « coherence » et « hygiène
   d'articulation CVE ».
3. **Calcul architectural modal-temporel** (AP-027 .. AP-032) —
   voir [mtac](./mtac.md).

Ce renommage n'est *pas* un changement architectural — il aligne la
surface documentaire sur la source de vérité du noyau. Les outils qui
référençaient des codes `AP-NNN` spécifiques ne sont pas affectés ; les
codes eux-mêmes sont stables. Cette page existe en tant que redirection
permanente dotée d'une correspondance complète patron → page afin que
les liens externes et les outils basés sur grep continuent de fonctionner.

## 1. Index complet du catalogue {#1-full-catalog-index}

Le catalogue de 40 patrons est réparti sur trois pages. Chaque code
`AP-NNN` ci-dessous renvoie directement à sa définition, y compris les
anciennes ancres `coherence.md#ap-XXX` qui ont été redirigées lors de la
consolidation des bandes.

### 1.1 Noyau capacité / composition (AP-001..AP-010) {#1-1-capability-composition-core-ap-001-ap-010}

Page : [classical.md](./classical.md)

| Code | Patron | Ancre |
|---|---|---|
| AP-001 | `CapabilityEscalation`         | [#ap-001](./classical.md#ap-001) |
| AP-002 | `CapabilityLeak`               | [#ap-002](./classical.md#ap-002) |
| AP-003 | `DependencyCycle`              | [#ap-003](./classical.md#ap-003) |
| AP-004 | `TierMixing`                   | [#ap-004](./classical.md#ap-004) |
| AP-005 | `FoundationDrift`              | [#ap-005](./classical.md#ap-005) |
| AP-006 | `RegisterMixing`               | [#ap-006](./classical.md#ap-006) |
| AP-007 | `TxStraddling`                 | [#ap-007](./classical.md#ap-007) |
| AP-008 | `ResourceStraddling`           | [#ap-008](./classical.md#ap-008) |
| AP-009 | `LifecycleRegression`          | [#ap-009](./classical.md#ap-009) |
| AP-010 | `CveIncomplete`                | [#ap-010](./classical.md#ap-010) |

### 1.2 Ontologie frontière / cycle de vie / capacité (AP-011..AP-026) {#1-2-boundary-lifecycle-capability-ontology-ap-011-ap-026}

Page : [articulation.md](./articulation.md)

| Code | Patron | Ancre |
|---|---|---|
| AP-011 | `AbsoluteBoundaryAttempt`      | [#ap-011](./articulation.md#ap-011) |
| AP-012 | `InvariantViolation`           | [#ap-012](./articulation.md#ap-012) |
| AP-013 | `DanglingMessageType`          | [#ap-013](./articulation.md#ap-013) |
| AP-014 | `UnauthenticatedCrossing`      | [#ap-014](./articulation.md#ap-014) |
| AP-015 | `DeterministicViolation`       | [#ap-015](./articulation.md#ap-015) |
| AP-016 | `CapabilityDuplication`        | [#ap-016](./articulation.md#ap-016) |
| AP-017 | `OrphanCapability`             | [#ap-017](./articulation.md#ap-017) |
| AP-018 | `MissingHandoff`               | [#ap-018](./articulation.md#ap-018) |
| AP-019 | `FoundationDowngrade`          | [#ap-019](./articulation.md#ap-019) |
| AP-020 | `TimeBoundLeakage`             | [#ap-020](./articulation.md#ap-020) |
| AP-021 | `PersistenceMismatch`          | [#ap-021](./articulation.md#ap-021) |
| AP-022 | `CapabilityLaundering`         | [#ap-022](./articulation.md#ap-022) |
| AP-023 | `FoundationForgery`            | [#ap-023](./articulation.md#ap-023) |
| AP-024 | `TransitiveLifecycleRegression`| [#ap-024](./articulation.md#ap-024) |
| AP-025 | `DeclarationDrift`             | [#ap-025](./articulation.md#ap-025) |
| AP-026 | `FoundationContentMismatch`    | [#ap-026](./articulation.md#ap-026) |

### 1.3 Calcul architectural modal-temporel (AP-027..AP-032) {#1-3-modal-temporal-architectural-calculus-ap-027-ap-032}

Page : [mtac.md](./mtac.md)

| Code | Patron | Ancre |
|---|---|---|
| AP-027 | `TemporalInconsistency`        | [#ap-027](./mtac.md#ap-027) |
| AP-028 | `CounterfactualBrittleness`    | [#ap-028](./mtac.md#ap-028) |
| AP-029 | `MissedAdjoint`                | [#ap-029](./mtac.md#ap-029) |
| AP-030 | `UniversalPropertyViolation`   | [#ap-030](./mtac.md#ap-030) |
| AP-031 | `PhantomEvolution`             | [#ap-031](./mtac.md#ap-031) |
| AP-032 | `YonedaInequivalentRefactor`   | [#ap-032](./mtac.md#ap-032) |

### 1.4 Hygiène d'articulation CVE (AP-033..AP-040) {#1-4-cve-articulation-hygiene-ap-033-ap-040}

Page : [articulation.md](./articulation.md) (consolidée)

| Code | Patron | Ancre |
|---|---|---|
| AP-033 | `RetractedCitationUse`              | [#ap-033](./articulation.md#ap-033) |
| AP-034 | `HypothesisWithoutMaturationPlan`   | [#ap-034](./articulation.md#ap-034) |
| AP-035 | `InterpretationInMatureCorpus`      | [#ap-035](./articulation.md#ap-035) |
| AP-036 | `ObserverImpersonation`             | [#ap-036](./articulation.md#ap-036) |
| AP-037 | `BoundlessAudit`                    | [#ap-037](./articulation.md#ap-037) |
| AP-038 | `ImplicitSubstrate`                 | [#ap-038](./articulation.md#ap-038) |
| AP-039 | `AnchoringOverextension`            | [#ap-039](./articulation.md#ap-039) |
| AP-040 | `SelfReferenceWithoutOperator`      | [#ap-040](./articulation.md#ap-040) |

## 2. Note sur l'historique des bandes {#2-band-history-note}

La fusion s'est déroulée en deux étapes :

1. La division initiale en quatre bandes (classical / articulation /
   coherence / MTAC) a été ramenée à trois lorsque l'énumération
   `AntiPatternCode` côté noyau a été réorganisée : les patrons
   postérieurs à AP-018 précédemment étiquetés « coherence » ont été
   reclassés comme variantes d'ontologie frontière/cycle de vie, et
   l'en-tête de la page est passé de « AP-019..AP-026 » à
   « AP-011..AP-026 », le contenu de cohérence étant intégré dans
   l'articulation.

2. La bande d'hygiène d'articulation CVE (AP-033..AP-040) appartient à
   la page d'articulation — ces patrons décrivent la manière dont les
   cogs articulent leur décharge CVE, ce qui est structurellement proche
   de la discipline d'articulation existante.

L'énumération `AntiPatternCode` du noyau conserve sa surface canonique à
40 variantes ; cette page existe pour maintenir la stabilité des ancres
côté documentation à travers les deux mouvements.

## 3. Références croisées {#3-cross-reference}

- [Vue d'ensemble du catalogue des anti-patrons](./overview.md) — le
  résumé canonique de haut niveau
- [Tests d'épinglage croisé](../cross-side-pin.md) — alignement des
  ensembles de variantes entre le noyau et Verum
- [Étude approfondie de l'hygiène d'articulation CVE](../cve/articulation-hygiene.md)
- [Surface du protocole d'audit](../audit-protocol.md)
