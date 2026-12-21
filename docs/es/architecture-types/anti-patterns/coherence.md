---
sidebar_position: 4
title: "Catálogo de antipatrones — índice completo de patrones"
description: "Índice completo patrón a página AP-001..AP-046 del catálogo de antipatrones de ATS-V en sus cinco bandas: núcleo, ontología, MTAC, higiene de articulación CVE y honestidad de pruebas."
slug: "/es/docs/architecture-types/anti-patterns/coherence"
locale: "es"
canonicalId: "architecture-types/anti-patterns/coherence"
canonicalSha256: "0ce74bebfcaec4fb"
---

# Catálogo de antipatrones — índice completo de patrones {#anti-pattern-catalog-full-pattern-index}

El catálogo de antipatrones de ATS-V define **46 patrones canónicos**
organizados en cinco bandas que coinciden con
`verum_kernel::arch_anti_pattern::AntiPatternBand` y
`core.architecture.anti_patterns.AntiPatternCode`:

1. **Núcleo de capacidades y composición** (`AP-001` .. `AP-010`) —
   véase [classical](./classical.md).
2. **Ontología de frontera / ciclo de vida / capacidad** (`AP-011` .. `AP-026`) —
   véase [articulation](./articulation.md).
3. **Cálculo arquitectónico modal-temporal** (`AP-027` .. `AP-032`) —
   véase [mtac](./mtac.md).
4. **Higiene de articulación CVE** (`AP-033` .. `AP-040`) —
   véase [articulation (banda CVE-AH)](./articulation.md#cve-articulation-hygiene-band-ap-033--ap-040).
5. **Honestidad de pruebas y anti-manipulación de recompensas** (`AP-041` .. `AP-046`) —
   véase [overview (banda de honestidad de pruebas)](./overview.md#proof-honesty-band-ap-041--ap-046).

Esta página proporciona un índice único de patrón a anclaje que cubre cada
código `ATS-V-AP-NNN` del catálogo canónico.

## 1. Índice completo del catálogo {#1-full-catalog-index}

Cada código `AP-NNN` siguiente enlaza directamente con su entrada de
especificación.

### 1.1 Núcleo de capacidades y composición (AP-001..AP-010) {#1-1-capability-composition-core-ap-001-ap-010}

Página: [classical.md](./classical.md)

| Código | Patrón | Anclaje |
|---|---|---|
| AP-001 | CapabilityEscalation          | [#ap-001](./classical.md#ap-001) |
| AP-002 | CapabilityLeak                | [#ap-002](./classical.md#ap-002) |
| AP-003 | DependencyCycle               | [#ap-003](./classical.md#ap-003) |
| AP-004 | TierMixing                    | [#ap-004](./classical.md#ap-004) |
| AP-005 | FoundationDrift               | [#ap-005](./classical.md#ap-005) |
| AP-006 | RegisterMixing                | [#ap-006](./classical.md#ap-006) |
| AP-007 | TxStraddling                  | [#ap-007](./classical.md#ap-007) |
| AP-008 | ResourceStraddling            | [#ap-008](./classical.md#ap-008) |
| AP-009 | LifecycleRegression           | [#ap-009](./classical.md#ap-009) |
| AP-010 | CveIncomplete                 | [#ap-010](./classical.md#ap-010) |

### 1.2 Ontología de frontera / ciclo de vida / capacidad (AP-011..AP-026) {#1-2-boundary-lifecycle-capability-ontology-ap-011-ap-026}

Página: [articulation.md](./articulation.md)

| Código | Patrón | Anclaje |
|---|---|---|
| AP-011 | AbsoluteBoundaryAttempt       | [#ap-011](./articulation.md#ap-011) |
| AP-012 | InvariantViolation            | [#ap-012](./articulation.md#ap-012) |
| AP-013 | DanglingMessageType           | [#ap-013](./articulation.md#ap-013) |
| AP-014 | UnauthenticatedCrossing       | [#ap-014](./articulation.md#ap-014) |
| AP-015 | DeterministicViolation        | [#ap-015](./articulation.md#ap-015) |
| AP-016 | CapabilityDuplication         | [#ap-016](./articulation.md#ap-016) |
| AP-017 | OrphanCapability              | [#ap-017](./articulation.md#ap-017) |
| AP-018 | MissingHandoff                | [#ap-018](./articulation.md#ap-018) |
| AP-019 | FoundationDowngrade           | [#ap-019](./articulation.md#ap-019) |
| AP-020 | TimeBoundLeakage              | [#ap-020](./articulation.md#ap-020) |
| AP-021 | PersistenceMismatch           | [#ap-021](./articulation.md#ap-021) |
| AP-022 | CapabilityLaundering          | [#ap-022](./articulation.md#ap-022) |
| AP-023 | FoundationForgery             | [#ap-023](./articulation.md#ap-023) |
| AP-024 | TransitiveLifecycleRegression | [#ap-024](./articulation.md#ap-024) |
| AP-025 | DeclarationDrift              | [#ap-025](./articulation.md#ap-025) |
| AP-026 | FoundationContentMismatch     | [#ap-026](./articulation.md#ap-026) |

### 1.3 Cálculo arquitectónico modal-temporal (AP-027..AP-032) {#1-3-modal-temporal-architectural-calculus-ap-027-ap-032}

Página: [mtac.md](./mtac.md)

| Código | Patrón | Anclaje |
|---|---|---|
| AP-027 | TemporalInconsistency         | [#ap-027](./mtac.md#ap-027) |
| AP-028 | CounterfactualBrittleness     | [#ap-028](./mtac.md#ap-028) |
| AP-029 | MissedAdjoint                 | [#ap-029](./mtac.md#ap-029) |
| AP-030 | UniversalPropertyViolation    | [#ap-030](./mtac.md#ap-030) |
| AP-031 | PhantomEvolution              | [#ap-031](./mtac.md#ap-031) |
| AP-032 | YonedaInequivalentRefactor    | [#ap-032](./mtac.md#ap-032) |

### 1.4 Higiene de articulación CVE (AP-033..AP-040) {#1-4-cve-articulation-hygiene-ap-033-ap-040}

Página: [articulation.md](./articulation.md#cve-articulation-hygiene-band-ap-033--ap-040)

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

### 1.5 Honestidad de pruebas y anti-manipulación de recompensas (AP-041..AP-046) {#1-5-proof-honesty-anti-reward-hacking-ap-041-ap-046}

Página: [overview.md](./overview.md#proof-honesty-band-ap-041--ap-046)

| Código | Patrón | Anclaje |
|---|---|---|
| AP-041 | VacuousContract               | [#ap-041](./overview.md#ap-041) |
| AP-042 | SilentAdmitLeak               | [#ap-042](./overview.md#ap-042) |
| AP-043 | BareBoolWitnessField          | [#ap-043](./overview.md#ap-043) |
| AP-044 | MissingNonVacuityWitness      | [#ap-044](./overview.md#ap-044) |
| AP-045 | UncertifiedBuiltinOrAxiom     | [#ap-045](./overview.md#ap-045) |
| AP-046 | MissingNegativeControl        | [#ap-046](./overview.md#ap-046) |

## 2. Nota sobre la agrupación en bandas {#2-band-history-note}

La enumeración `AntiPatternBand` del núcleo particiona los 46 códigos
canónicos en cinco bandas (`Core`, `Base`, `Mtac`, `CveAh`, `ProofHonesty`),
asignadas a las páginas de documentación de la siguiente manera:

- `Core` (`AP-001..AP-010`) reside en [classical.md](./classical.md).
- `Base` (`AP-011..AP-026`) y `CveAh` (`AP-033..AP-040`) residen juntas en
  [articulation.md](./articulation.md), agrupando la ontología de
  frontera/ciclo de vida y la disciplina de higiene de articulación CVE.
- `Mtac` (`AP-027..AP-032`) reside en [mtac.md](./mtac.md).
- `ProofHonesty` (`AP-041..AP-046`) se indexa y detalla en
  [overview.md](./overview.md#proof-honesty-band-ap-041--ap-046) junto con
  [Auditoría de honestidad de pruebas](../../verification/proof-honesty.md).

## 3. Referencias cruzadas {#3-cross-reference}

- [Resumen del catálogo de antipatrones](./overview.md) — resumen canónico
  del catálogo, tabla de severidades y definiciones de `AP-041..AP-046`
- [Pruebas de fijación entre lados](../cross-side-pin.md) — alineación del
  conjunto de variantes entre el núcleo y Verum
- [Inmersión profunda en la higiene de articulación CVE](../cve/articulation-hygiene.md)
- [Superficie del protocolo de auditoría](../audit-protocol.md)
- [Auditoría de honestidad de pruebas](../../verification/proof-honesty.md)
