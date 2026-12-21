---
sidebar_position: 4
title: "Anti-pattern catalog — full pattern index"
description: "Complete AP-001..AP-046 pattern-to-page index for the ATS-V anti-pattern catalog across all five bands: core, ontology, MTAC, CVE articulation-hygiene, and proof-honesty."
slug: /docs/architecture-types/anti-patterns/coherence
---

# Anti-pattern catalog — full pattern index

The ATS-V anti-pattern catalog defines **46 canonical patterns** organised
into five bands matching `verum_kernel::arch_anti_pattern::AntiPatternBand`
and `core.architecture.anti_patterns.AntiPatternCode`:

1. **Capability / composition core** (`AP-001` .. `AP-010`) —
   see [classical](./classical.md).
2. **Boundary / lifecycle / capability ontology** (`AP-011` .. `AP-026`) —
   see [articulation](./articulation.md).
3. **Modal-temporal architectural calculus** (`AP-027` .. `AP-032`) —
   see [mtac](./mtac.md).
4. **CVE articulation-hygiene** (`AP-033` .. `AP-040`) —
   see [articulation (CVE-AH band)](./articulation.md#cve-articulation-hygiene-band-ap-033--ap-040).
5. **Proof-honesty & anti-reward-hacking** (`AP-041` .. `AP-046`) —
   see [overview (Proof-honesty band)](./overview.md#proof-honesty-band-ap-041--ap-046).

This page provides a single pattern-to-anchor index covering every
`ATS-V-AP-NNN` code in the canonical catalog.

## 1. Full catalog index

Every `AP-NNN` code below links directly to its specification entry.

### 1.1 Capability / composition core (AP-001..AP-010)

Page: [classical.md](./classical.md)

| Code | Pattern | Anchor |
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

### 1.2 Boundary / lifecycle / capability ontology (AP-011..AP-026)

Page: [articulation.md](./articulation.md)

| Code | Pattern | Anchor |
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

### 1.3 Modal-temporal architectural calculus (AP-027..AP-032)

Page: [mtac.md](./mtac.md)

| Code | Pattern | Anchor |
|---|---|---|
| AP-027 | TemporalInconsistency         | [#ap-027](./mtac.md#ap-027) |
| AP-028 | CounterfactualBrittleness     | [#ap-028](./mtac.md#ap-028) |
| AP-029 | MissedAdjoint                 | [#ap-029](./mtac.md#ap-029) |
| AP-030 | UniversalPropertyViolation    | [#ap-030](./mtac.md#ap-030) |
| AP-031 | PhantomEvolution              | [#ap-031](./mtac.md#ap-031) |
| AP-032 | YonedaInequivalentRefactor    | [#ap-032](./mtac.md#ap-032) |

### 1.4 CVE articulation-hygiene (AP-033..AP-040)

Page: [articulation.md](./articulation.md#cve-articulation-hygiene-band-ap-033--ap-040)

| Code | Pattern | Anchor |
|---|---|---|
| AP-033 | RetractedCitationUse              | [#ap-033](./articulation.md#ap-033) |
| AP-034 | HypothesisWithoutMaturationPlan   | [#ap-034](./articulation.md#ap-034) |
| AP-035 | InterpretationInMatureCorpus      | [#ap-035](./articulation.md#ap-035) |
| AP-036 | ObserverImpersonation             | [#ap-036](./articulation.md#ap-036) |
| AP-037 | BoundlessAudit                    | [#ap-037](./articulation.md#ap-037) |
| AP-038 | ImplicitSubstrate                 | [#ap-038](./articulation.md#ap-038) |
| AP-039 | AnchoringOverextension            | [#ap-039](./articulation.md#ap-039) |
| AP-040 | SelfReferenceWithoutOperator      | [#ap-040](./articulation.md#ap-040) |

### 1.5 Proof-honesty & anti-reward-hacking (AP-041..AP-046)

Page: [overview.md](./overview.md#proof-honesty-band-ap-041--ap-046)

| Code | Pattern | Anchor |
|---|---|---|
| AP-041 | VacuousContract               | [#ap-041](./overview.md#ap-041) |
| AP-042 | SilentAdmitLeak               | [#ap-042](./overview.md#ap-042) |
| AP-043 | BareBoolWitnessField          | [#ap-043](./overview.md#ap-043) |
| AP-044 | MissingNonVacuityWitness      | [#ap-044](./overview.md#ap-044) |
| AP-045 | UncertifiedBuiltinOrAxiom     | [#ap-045](./overview.md#ap-045) |
| AP-046 | MissingNegativeControl        | [#ap-046](./overview.md#ap-046) |

## 2. Band grouping note {#2-band-history-note}

The kernel's `AntiPatternBand` enum partitions the 46 canonical codes into
five bands (`Core`, `Base`, `Mtac`, `CveAh`, `ProofHonesty`), mapped onto
the documentation pages as follows:

- `Core` (`AP-001..AP-010`) lives on [classical.md](./classical.md).
- `Base` (`AP-011..AP-026`) and `CveAh` (`AP-033..AP-040`) live together
  on [articulation.md](./articulation.md), grouping boundary/lifecycle
  ontology and CVE articulation-hygiene discipline.
- `Mtac` (`AP-027..AP-032`) lives on [mtac.md](./mtac.md).
- `ProofHonesty` (`AP-041..AP-046`) is indexed and detailed on
  [overview.md](./overview.md#proof-honesty-band-ap-041--ap-046) alongside
  [Proof-honesty audit](../../verification/proof-honesty.md).

## 3. Cross-reference

- [Anti-pattern catalog overview](./overview.md) — canonical catalog
  summary, severity table, and `AP-041..AP-046` definitions
- [Cross-side pin tests](../cross-side-pin.md) — variant-set alignment
  across kernel and Verum
- [CVE articulation-hygiene deep-dive](../cve/articulation-hygiene.md)
- [Audit-protocol surface](../audit-protocol.md)
- [Proof-honesty audit](../../verification/proof-honesty.md)
