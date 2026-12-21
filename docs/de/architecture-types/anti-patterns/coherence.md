---
sidebar_position: 4
title: "Anti-Pattern-Katalog — vollständiger Musterindex"
description: "Vollständiger Pattern-zu-Seite-Index AP-001..AP-046 für den ATS-V-Anti-Pattern-Katalog über alle fünf Bänder: Core, Ontologie, MTAC, CVE-Artikulationshygiene und Beweisehrlichkeit."
slug: "/de/docs/architecture-types/anti-patterns/coherence"
locale: "de"
canonicalId: "architecture-types/anti-patterns/coherence"
canonicalSha256: "0ce74bebfcaec4fb"
---

# Anti-Pattern-Katalog — vollständiger Musterindex {#anti-pattern-catalog-full-pattern-index}

Der ATS-V-Anti-Pattern-Katalog definiert **46 kanonische Muster**, gegliedert
in fünf Bänder entsprechend `verum_kernel::arch_anti_pattern::AntiPatternBand`
und `core.architecture.anti_patterns.AntiPatternCode`:

1. **Capability- und Kompositionskern** (`AP-001` .. `AP-010`) —
   siehe [classical](./classical.md).
2. **Grenz-/Lifecycle-/Capability-Ontologie** (`AP-011` .. `AP-026`) —
   siehe [articulation](./articulation.md).
3. **Modal-temporaler Architekturkalkül** (`AP-027` .. `AP-032`) —
   siehe [mtac](./mtac.md).
4. **CVE-Artikulationshygiene** (`AP-033` .. `AP-040`) —
   siehe [articulation (CVE-AH-Band)](./articulation.md#cve-articulation-hygiene-band-ap-033--ap-040).
5. **Beweisehrlichkeit & Anti-Reward-Hacking** (`AP-041` .. `AP-046`) —
   siehe [overview (Band für Beweisehrlichkeit)](./overview.md#proof-honesty-band-ap-041--ap-046).

Diese Seite bietet einen einzigen Pattern-zu-Anker-Index für jeden
`ATS-V-AP-NNN`-Code im kanonischen Katalog.

## 1. Vollständiger Katalogindex {#1-full-catalog-index}

Jeder `AP-NNN`-Code unten verlinkt direkt auf seinen Spezifikationseintrag.

### 1.1 Capability- und Kompositionskern (AP-001..AP-010) {#1-1-capability-composition-core-ap-001-ap-010}

Seite: [classical.md](./classical.md)

| Code | Pattern | Anker |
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

### 1.2 Grenz-/Lifecycle-/Capability-Ontologie (AP-011..AP-026) {#1-2-boundary-lifecycle-capability-ontology-ap-011-ap-026}

Seite: [articulation.md](./articulation.md)

| Code | Pattern | Anker |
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

### 1.3 Modal-temporaler Architekturkalkül (AP-027..AP-032) {#1-3-modal-temporal-architectural-calculus-ap-027-ap-032}

Seite: [mtac.md](./mtac.md)

| Code | Pattern | Anker |
|---|---|---|
| AP-027 | TemporalInconsistency         | [#ap-027](./mtac.md#ap-027) |
| AP-028 | CounterfactualBrittleness     | [#ap-028](./mtac.md#ap-028) |
| AP-029 | MissedAdjoint                 | [#ap-029](./mtac.md#ap-029) |
| AP-030 | UniversalPropertyViolation    | [#ap-030](./mtac.md#ap-030) |
| AP-031 | PhantomEvolution              | [#ap-031](./mtac.md#ap-031) |
| AP-032 | YonedaInequivalentRefactor    | [#ap-032](./mtac.md#ap-032) |

### 1.4 CVE-Artikulationshygiene (AP-033..AP-040) {#1-4-cve-articulation-hygiene-ap-033-ap-040}

Seite: [articulation.md](./articulation.md#cve-articulation-hygiene-band-ap-033--ap-040)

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

### 1.5 Beweisehrlichkeit & Anti-Reward-Hacking (AP-041..AP-046) {#1-5-proof-honesty-anti-reward-hacking-ap-041-ap-046}

Seite: [overview.md](./overview.md#proof-honesty-band-ap-041--ap-046)

| Code | Pattern | Anker |
|---|---|---|
| AP-041 | VacuousContract               | [#ap-041](./overview.md#ap-041) |
| AP-042 | SilentAdmitLeak               | [#ap-042](./overview.md#ap-042) |
| AP-043 | BareBoolWitnessField          | [#ap-043](./overview.md#ap-043) |
| AP-044 | MissingNonVacuityWitness      | [#ap-044](./overview.md#ap-044) |
| AP-045 | UncertifiedBuiltinOrAxiom     | [#ap-045](./overview.md#ap-045) |
| AP-046 | MissingNegativeControl        | [#ap-046](./overview.md#ap-046) |

## 2. Hinweis zur Bandgruppierung {#2-band-history-note}

Das kernel-seitige Enum `AntiPatternBand` unterteilt die 46 kanonischen Codes
in fünf Bänder (`Core`, `Base`, `Mtac`, `CveAh`, `ProofHonesty`), die wie folgt
auf die Dokumentationsseiten abgebildet sind:

- `Core` (`AP-001..AP-010`) liegt auf [classical.md](./classical.md).
- `Base` (`AP-011..AP-026`) und `CveAh` (`AP-033..AP-040`) liegen gemeinsam auf
  [articulation.md](./articulation.md) und gruppieren Grenz-/Lifecycle-Ontologie
  sowie die Disziplin der CVE-Artikulationshygiene.
- `Mtac` (`AP-027..AP-032`) liegt auf [mtac.md](./mtac.md).
- `ProofHonesty` (`AP-041..AP-046`) ist auf
  [overview.md](./overview.md#proof-honesty-band-ap-041--ap-046) indiziert und
  detailliert beschrieben, ergänzend zum
  [Audit für Beweisehrlichkeit](../../verification/proof-honesty.md).

## 3. Querverweise {#3-cross-reference}

- [Übersicht des Anti-Pattern-Katalogs](./overview.md) — kanonische
  Katalogzusammenfassung, Schweregradtabelle und Definitionen von
  `AP-041..AP-046`
- [Seitenübergreifende Pin-Tests](../cross-side-pin.md) — Abgleich der
  Variantenmengen zwischen Kernel und Verum
- [Vertiefung zur CVE-Artikulationshygiene](../cve/articulation-hygiene.md)
- [Oberfläche des Audit-Protokolls](../audit-protocol.md)
- [Audit für Beweisehrlichkeit](../../verification/proof-honesty.md)
