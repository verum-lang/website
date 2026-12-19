---
sidebar_position: 4
title: "Antipatrones de coherencia — fusionados en la banda de ontología"
description: "Aviso de redirección e índice completo del catálogo AP-001..AP-040. La banda de coherencia se ha consolidado con la banda de articulación en una única página de ontología; la banda de higiene de articulación CVE (AP-033..AP-040) también reside allí. Esta página es el mapeo canónico de patrón → página."
slug: "/es/docs/architecture-types/anti-patterns/coherence"
locale: "es"
canonicalId: "architecture-types/anti-patterns/coherence"
canonicalSha256: "487980167869696f"
---

# Antipatrones de coherencia — fusionados {#coherence-anti-patterns-merged}

El catálogo anterior de cuatro bandas (classical / articulation /
coherence / MTAC) se ha consolidado para coincidir con el catálogo
canónico de antipatrones, que utiliza tres bandas:

1. **Núcleo de capacidades y composición** (AP-001 .. AP-010) —
   véase [classical](./classical.md).
2. **Ontología de frontera / ciclo de vida / capacidad + higiene de
   articulación CVE** (AP-011 .. AP-026 + AP-033 .. AP-040) —
   véase [articulation](./articulation.md). Esta página consolida las
   anteriores bandas «articulation» + «coherence» + «CVE
   articulation-hygiene».
3. **Cálculo arquitectónico modal-temporal** (AP-027 .. AP-032) —
   véase [mtac](./mtac.md).

El renombramiento *no* es un cambio arquitectónico: alinea la superficie
de documentación con la fuente de verdad del núcleo. Las herramientas
que referenciaban códigos `AP-NNN` específicos no se ven afectadas; los
códigos en sí son estables. Esta página existe como redirección
permanente con un mapeo completo de patrón → página para que los
enlaces externos y las herramientas basadas en grep sigan resolviendo.

## 1. Índice completo del catálogo {#1-full-catalog-index}

El catálogo de 40 patrones reside en tres páginas. Cada código `AP-NNN`
siguiente enlaza directamente con su definición, incluidos los anclajes
heredados `coherence.md#ap-XXX` que fueron redirigidos cuando se
consolidaron las bandas.

### 1.1 Núcleo de capacidades y composición (AP-001..AP-010) {#1-1-capability-composition-core-ap-001-ap-010}

Página: [classical.md](./classical.md)

| Código | Patrón | Anclaje |
|---|---|---|
| AP-001 | CapabilityEscalation         | [#ap-001](./classical.md#ap-001) |
| AP-002 | CapabilityLeak               | [#ap-002](./classical.md#ap-002) |
| AP-003 | DependencyCycle              | [#ap-003](./classical.md#ap-003) |
| AP-004 | TierMixing                   | [#ap-004](./classical.md#ap-004) |
| AP-005 | FoundationDrift              | [#ap-005](./classical.md#ap-005) |
| AP-006 | RegisterMixing               | [#ap-006](./classical.md#ap-006) |
| AP-007 | TxStraddling                 | [#ap-007](./classical.md#ap-007) |
| AP-008 | ResourceStraddling           | [#ap-008](./classical.md#ap-008) |
| AP-009 | LifecycleRegression          | [#ap-009](./classical.md#ap-009) |
| AP-010 | CveIncomplete                | [#ap-010](./classical.md#ap-010) |

### 1.2 Ontología de frontera / ciclo de vida / capacidad (AP-011..AP-026) {#1-2-boundary-lifecycle-capability-ontology-ap-011-ap-026}

Página: [articulation.md](./articulation.md)

| Código | Patrón | Anclaje |
|---|---|---|
| AP-011 | AbsoluteBoundaryAttempt      | [#ap-011](./articulation.md#ap-011) |
| AP-012 | InvariantViolation           | [#ap-012](./articulation.md#ap-012) |
| AP-013 | DanglingMessageType          | [#ap-013](./articulation.md#ap-013) |
| AP-014 | UnauthenticatedCrossing      | [#ap-014](./articulation.md#ap-014) |
| AP-015 | DeterministicViolation       | [#ap-015](./articulation.md#ap-015) |
| AP-016 | CapabilityDuplication        | [#ap-016](./articulation.md#ap-016) |
| AP-017 | OrphanCapability             | [#ap-017](./articulation.md#ap-017) |
| AP-018 | MissingHandoff               | [#ap-018](./articulation.md#ap-018) |
| AP-019 | FoundationDowngrade          | [#ap-019](./articulation.md#ap-019) |
| AP-020 | TimeBoundLeakage             | [#ap-020](./articulation.md#ap-020) |
| AP-021 | PersistenceMismatch          | [#ap-021](./articulation.md#ap-021) |
| AP-022 | CapabilityLaundering         | [#ap-022](./articulation.md#ap-022) |
| AP-023 | FoundationForgery            | [#ap-023](./articulation.md#ap-023) |
| AP-024 | TransitiveLifecycleRegression| [#ap-024](./articulation.md#ap-024) |
| AP-025 | DeclarationDrift             | [#ap-025](./articulation.md#ap-025) |
| AP-026 | FoundationContentMismatch    | [#ap-026](./articulation.md#ap-026) |

### 1.3 Cálculo arquitectónico modal-temporal (AP-027..AP-032) {#1-3-modal-temporal-architectural-calculus-ap-027-ap-032}

Página: [mtac.md](./mtac.md)

| Código | Patrón | Anclaje |
|---|---|---|
| AP-027 | TemporalInconsistency        | [#ap-027](./mtac.md#ap-027) |
| AP-028 | CounterfactualBrittleness    | [#ap-028](./mtac.md#ap-028) |
| AP-029 | MissedAdjoint                | [#ap-029](./mtac.md#ap-029) |
| AP-030 | UniversalPropertyViolation   | [#ap-030](./mtac.md#ap-030) |
| AP-031 | PhantomEvolution             | [#ap-031](./mtac.md#ap-031) |
| AP-032 | YonedaInequivalentRefactor   | [#ap-032](./mtac.md#ap-032) |

### 1.4 Higiene de articulación CVE (AP-033..AP-040) {#1-4-cve-articulation-hygiene-ap-033-ap-040}

Página: [articulation.md](./articulation.md) (consolidada)

| Código | Patrón | Anclaje |
|---|---|---|
| AP-033 | RetractedCitationUse              | [#ap-033](./articulation.md#ap-033) |
| AP-034 | HypothesisWithoutMaturationPlan   | [#ap-034](./articulation.md#ap-034) |
| AP-035 | InterpretationInMatureCorpus      | [#ap-035](./articulation.md#ap-035) |
| AP-036 | ObserverImpersonation             | [#ap-036](./articulation.md#ap-036) |
| AP-037 | BoundlessAudit                    | [#ap-037](./articulation.md#ap-037) |
| AP-038 | ImplicitSubstrate                 | [#ap-038](./articulation.md#ap-038) |
| AP-039 | AnchoringOverextension            | [#ap-039](./articulation.md#ap-039) |
| AP-040 | SelfReferenceWithoutOperator      | [#ap-040](./articulation.md#ap-040) |

## 2. Nota histórica de las bandas {#2-band-history-note}

La fusión se produjo en dos pasos:

1. La división original de cuatro bandas (classical / articulation /
   coherence / MTAC) se redujo a tres cuando se reorganizó la enumeración
   `AntiPatternCode` en el lado del núcleo: los patrones posteriores a
   AP-018 anteriormente etiquetados como «coherence» se reclasificaron
   como variantes de ontología de frontera/ciclo de vida, y el
   encabezado de la página cambió de «AP-019..AP-026» a
   «AP-011..AP-026» integrando el contenido de coherencia en
   articulación.

2. La banda de higiene de articulación CVE (AP-033..AP-040) pertenece a
   la página de articulación: los patrones describen cómo los cogs
   articulan su descarga CVE, lo cual es estructuralmente cercano a la
   disciplina de articulación existente.

La enumeración `AntiPatternCode` del núcleo mantiene su superficie
canónica de 40 variantes; esta página existe para mantener estables los
anclajes en el lado de la documentación a través de ambos cambios.

## 3. Referencias cruzadas {#3-cross-reference}

- [Resumen del catálogo de antipatrones](./overview.md) — el resumen
  canónico de alto nivel
- [Pruebas de fijación entre lados](../cross-side-pin.md) — alineación
  del conjunto de variantes entre el núcleo y Verum
- [Inmersión profunda en la higiene de articulación CVE](../cve/articulation-hygiene.md)
- [Superficie del protocolo de auditoría](../audit-protocol.md)
