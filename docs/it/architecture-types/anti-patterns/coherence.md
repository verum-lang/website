---
sidebar_position: 4
title: "Catalogo degli anti-pattern — indice completo dei pattern"
description: "Indice completo dei pattern AP-001..AP-046 per pagina del catalogo degli anti-pattern ATS-V attraverso tutte e cinque le bande: nucleo, ontologia, MTAC, igiene dell'articolazione CVE e onestà delle prove."
slug: "/it/docs/architecture-types/anti-patterns/coherence"
locale: "it"
canonicalId: "architecture-types/anti-patterns/coherence"
canonicalSha256: "0ce74bebfcaec4fb"
---

# Catalogo degli anti-pattern — indice completo dei pattern {#anti-pattern-catalog-full-pattern-index}

Il catalogo degli anti-pattern ATS-V definisce **46 pattern canonici**
organizzati in cinque bande corrispondenti a
`verum_kernel::arch_anti_pattern::AntiPatternBand` e
`core.architecture.anti_patterns.AntiPatternCode`:

1. **Nucleo capability / composizione** (`AP-001` .. `AP-010`) —
   si veda [classical](./classical.md).
2. **Ontologia di confine / ciclo di vita / capability** (`AP-011` .. `AP-026`) —
   si veda [articulation](./articulation.md).
3. **Calcolo architetturale modale-temporale** (`AP-027` .. `AP-032`) —
   si veda [mtac](./mtac.md).
4. **Igiene dell'articolazione CVE** (`AP-033` .. `AP-040`) —
   si veda [articulation (banda CVE-AH)](./articulation.md#cve-articulation-hygiene-band-ap-033--ap-040).
5. **Onestà delle prove e anti-reward-hacking** (`AP-041` .. `AP-046`) —
   si veda [overview (banda di onestà delle prove)](./overview.md#proof-honesty-band-ap-041--ap-046).

Questa pagina fornisce un unico indice da pattern ad ancora che copre ogni
codice `ATS-V-AP-NNN` nel catalogo canonico.

## 1. Indice completo del catalogo {#1-full-catalog-index}

Ogni codice `AP-NNN` sottostante rimanda direttamente alla propria voce
di specifica.

### 1.1 Nucleo capability / composizione (AP-001..AP-010) {#1-1-capability-composition-core-ap-001-ap-010}

Pagina: [classical.md](./classical.md)

| Codice | Pattern | Ancora |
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

### 1.2 Ontologia di confine / ciclo di vita / capability (AP-011..AP-026) {#1-2-boundary-lifecycle-capability-ontology-ap-011-ap-026}

Pagina: [articulation.md](./articulation.md)

| Codice | Pattern | Ancora |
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

### 1.3 Calcolo architetturale modale-temporale (AP-027..AP-032) {#1-3-modal-temporal-architectural-calculus-ap-027-ap-032}

Pagina: [mtac.md](./mtac.md)

| Codice | Pattern | Ancora |
|---|---|---|
| AP-027 | TemporalInconsistency         | [#ap-027](./mtac.md#ap-027) |
| AP-028 | CounterfactualBrittleness     | [#ap-028](./mtac.md#ap-028) |
| AP-029 | MissedAdjoint                 | [#ap-029](./mtac.md#ap-029) |
| AP-030 | UniversalPropertyViolation    | [#ap-030](./mtac.md#ap-030) |
| AP-031 | PhantomEvolution              | [#ap-031](./mtac.md#ap-031) |
| AP-032 | YonedaInequivalentRefactor    | [#ap-032](./mtac.md#ap-032) |

### 1.4 Igiene dell'articolazione CVE (AP-033..AP-040) {#1-4-cve-articulation-hygiene-ap-033-ap-040}

Pagina: [articulation.md](./articulation.md#cve-articulation-hygiene-band-ap-033--ap-040)

| Codice | Pattern | Ancora |
|---|---|---|
| AP-033 | RetractedCitationUse              | [#ap-033](./articulation.md#ap-033) |
| AP-034 | HypothesisWithoutMaturationPlan   | [#ap-034](./articulation.md#ap-034) |
| AP-035 | InterpretationInMatureCorpus      | [#ap-035](./articulation.md#ap-035) |
| AP-036 | ObserverImpersonation             | [#ap-036](./articulation.md#ap-036) |
| AP-037 | BoundlessAudit                    | [#ap-037](./articulation.md#ap-037) |
| AP-038 | ImplicitSubstrate                 | [#ap-038](./articulation.md#ap-038) |
| AP-039 | AnchoringOverextension            | [#ap-039](./articulation.md#ap-039) |
| AP-040 | SelfReferenceWithoutOperator      | [#ap-040](./articulation.md#ap-040) |

### 1.5 Onestà delle prove e anti-reward-hacking (AP-041..AP-046) {#1-5-proof-honesty-anti-reward-hacking-ap-041-ap-046}

Pagina: [overview.md](./overview.md#proof-honesty-band-ap-041--ap-046)

| Codice | Pattern | Ancora |
|---|---|---|
| AP-041 | VacuousContract               | [#ap-041](./overview.md#ap-041) |
| AP-042 | SilentAdmitLeak               | [#ap-042](./overview.md#ap-042) |
| AP-043 | BareBoolWitnessField          | [#ap-043](./overview.md#ap-043) |
| AP-044 | MissingNonVacuityWitness      | [#ap-044](./overview.md#ap-044) |
| AP-045 | UncertifiedBuiltinOrAxiom     | [#ap-045](./overview.md#ap-045) |
| AP-046 | MissingNegativeControl        | [#ap-046](./overview.md#ap-046) |

## 2. Nota sul raggruppamento in bande {#2-band-history-note}

L'enum `AntiPatternBand` del kernel suddivide i 46 codici canonici in
cinque bande (`Core`, `Base`, `Mtac`, `CveAh`, `ProofHonesty`), mappate
sulle pagine di documentazione come segue:

- `Core` (`AP-001..AP-010`) si trova in [classical.md](./classical.md).
- `Base` (`AP-011..AP-026`) e `CveAh` (`AP-033..AP-040`) convivono in
  [articulation.md](./articulation.md), raggruppando ontologia di
  confine/ciclo di vita e disciplina di igiene dell'articolazione CVE.
- `Mtac` (`AP-027..AP-032`) si trova in [mtac.md](./mtac.md).
- `ProofHonesty` (`AP-041..AP-046`) è indicizzata e descritta in
  dettaglio in [overview.md](./overview.md#proof-honesty-band-ap-041--ap-046)
  accanto ad [Audit sull'onestà delle prove](../../verification/proof-honesty.md).

## 3. Riferimenti incrociati {#3-cross-reference}

- [Panoramica del catalogo degli anti-pattern](./overview.md) — sintesi
  canonica del catalogo, tabella delle severità e definizioni di
  `AP-041..AP-046`
- [Test pin incrociati](../cross-side-pin.md) — allineamento dell'insieme
  di varianti tra kernel e Verum
- [Approfondimento sull'igiene dell'articolazione CVE](../cve/articulation-hygiene.md)
- [Superficie del protocollo di audit](../audit-protocol.md)
- [Audit sull'onestà delle prove](../../verification/proof-honesty.md)
