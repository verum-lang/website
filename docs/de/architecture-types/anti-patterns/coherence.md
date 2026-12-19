---
sidebar_position: 4
title: "Kohärenz-Anti-Patterns — in das Ontologie-Band integriert"
description: "Weiterleitungshinweis + vollständiger Katalogindex AP-001..AP-040. Das Kohärenz-Band wurde mit dem Artikulations-Band zu einer einzigen Ontologie-Seite zusammengeführt; das Band der CVE-Artikulationshygiene (AP-033..AP-040) befindet sich ebenfalls dort. Diese Seite ist die kanonische Zuordnung von Pattern zu Seite."
slug: "/de/docs/architecture-types/anti-patterns/coherence"
locale: "de"
canonicalId: "architecture-types/anti-patterns/coherence"
canonicalSha256: "487980167869696f"
---

# Kohärenz-Anti-Patterns — zusammengeführt {#coherence-anti-patterns-merged}

Der bisherige Vier-Bänder-Katalog (classical / articulation /
coherence / MTAC) wurde konsolidiert, um dem kanonischen
Anti-Pattern-Katalog zu entsprechen, der drei Bänder verwendet:

1. **Capability- und Kompositionskern** (AP-001 .. AP-010) —
   siehe [classical](./classical.md).
2. **Grenz-/Lifecycle-/Capability-Ontologie + CVE-Artikulationshygiene**
   (AP-011 .. AP-026 + AP-033 .. AP-040) —
   siehe [articulation](./articulation.md). Diese Seite führt die
   bisherigen Bänder „articulation“, „coherence“ und
   „CVE articulation-hygiene“ zusammen.
3. **Modal-temporaler Architekturkalkül** (AP-027 .. AP-032) —
   siehe [mtac](./mtac.md).

Die Umbenennung ist *keine* architektonische Änderung — sie bringt die
Dokumentationsoberfläche in Einklang mit der maßgeblichen Quelle des
Kernels. Werkzeuge, die auf bestimmte AP-NNN-Codes verwiesen haben,
bleiben unberührt; die Codes selbst sind stabil. Diese Seite existiert
als permanente Weiterleitung mit einer vollständigen Zuordnung von
Pattern zu Seite, sodass externe Links und grep-basierte Werkzeuge
weiterhin aufgelöst werden.

## 1. Vollständiger Katalogindex {#1-full-catalog-index}

Der 40-Pattern-Katalog verteilt sich auf drei Seiten. Jeder
`AP-NNN`-Code unten verlinkt direkt auf seine Definition, einschließlich
der älteren `coherence.md#ap-XXX`-Anker, die bei der Zusammenführung der
Bänder umgeleitet wurden.

### 1.1 Capability- und Kompositionskern (AP-001..AP-010) {#1-1-capability-composition-core-ap-001-ap-010}

Seite: [classical.md](./classical.md)

| Code | Pattern | Anker |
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

### 1.2 Grenz-/Lifecycle-/Capability-Ontologie (AP-011..AP-026) {#1-2-boundary-lifecycle-capability-ontology-ap-011-ap-026}

Seite: [articulation.md](./articulation.md)

| Code | Pattern | Anker |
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

### 1.3 Modal-temporaler Architekturkalkül (AP-027..AP-032) {#1-3-modal-temporal-architectural-calculus-ap-027-ap-032}

Seite: [mtac.md](./mtac.md)

| Code | Pattern | Anker |
|---|---|---|
| AP-027 | TemporalInconsistency        | [#ap-027](./mtac.md#ap-027) |
| AP-028 | CounterfactualBrittleness    | [#ap-028](./mtac.md#ap-028) |
| AP-029 | MissedAdjoint                | [#ap-029](./mtac.md#ap-029) |
| AP-030 | UniversalPropertyViolation   | [#ap-030](./mtac.md#ap-030) |
| AP-031 | PhantomEvolution             | [#ap-031](./mtac.md#ap-031) |
| AP-032 | YonedaInequivalentRefactor   | [#ap-032](./mtac.md#ap-032) |

### 1.4 CVE-Artikulationshygiene (AP-033..AP-040) {#1-4-cve-articulation-hygiene-ap-033-ap-040}

Seite: [articulation.md](./articulation.md) (konsolidiert)

| Code | Pattern | Anker |
|---|---|---|
| AP-033 | RetractedCitationUse              | [#ap-033](./articulation.md#ap-033) |
| AP-034 | HypothesisWithoutMaturationPlan   | [#ap-034](./articulation.md#ap-034) |
| AP-035 | InterpretationInMatureCorpus      | [#ap-035](./articulation.md#ap-035) |
| AP-036 | ObserverImpersonation             | [#ap-036](./articulation.md#ap-036) |
| AP-037 | BoundlessAudit                    | [#ap-037](./articulation.md#ap-037) |
| AP-038 | ImplicitSubstrate                 | [#ap-038](./articulation.md#ap-038) |
| AP-039 | AnchoringOverextension            | [#ap-039](./articulation.md#ap-039) |
| AP-040 | SelfReferenceWithoutOperator      | [#ap-040](./articulation.md#ap-040) |

## 2. Hinweis zur Band-Historie {#2-band-history-note}

Die Zusammenführung erfolgte in zwei Schritten:

1. Die ursprüngliche Aufteilung in vier Bänder (classical / articulation /
   coherence / MTAC) wurde auf drei reduziert, als das kernel-seitige Enum
   `AntiPatternCode` neu organisiert wurde: Die Patterns nach AP-018, die
   zuvor als „coherence“ bezeichnet wurden, wurden als Varianten der
   Grenz-/Lifecycle-Ontologie neu klassifiziert, und die Seitenüberschrift
   änderte sich von „AP-019..AP-026“ zu „AP-011..AP-026“, wobei der
   Kohärenz-Inhalt in die Artikulation integriert wurde.

2. Das Band der CVE-Artikulationshygiene (AP-033..AP-040) gehört zur
   Artikulationsseite — die Patterns beschreiben, wie Cogs ihre
   CVE-Entlastung artikulieren, was strukturell eng an der bestehenden
   Artikulationsdisziplin liegt.

Das Enum `AntiPatternCode` des Kernels behält seine kanonische
Oberfläche mit 40 Varianten bei; diese Seite existiert, um
dokumentationsseitige Anker über beide Schritte hinweg stabil zu halten.

## 3. Querverweise {#3-cross-reference}

- [Übersicht des Anti-Pattern-Katalogs](./overview.md) — die kanonische
  Zusammenfassung auf hoher Ebene
- [Seitenübergreifende Pin-Tests](../cross-side-pin.md) — Abgleich der
  Variantenmengen zwischen Kernel und Verum
- [Vertiefung zur CVE-Artikulationshygiene](../cve/articulation-hygiene.md)
- [Oberfläche des Audit-Protokolls](../audit-protocol.md)
