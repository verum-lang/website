---
sidebar_position: 4
title: "Katalog antywzorców — pełny indeks wzorców"
description: "Kompletny indeks przypisania wzorców AP-001..AP-046 do stron w katalogu antywzorców ATS-V obejmujący wszystkie pięć pasm: rdzeń, ontologia, MTAC, higiena artykulacji CVE i uczciwość dowodowa."
slug: "/pl/docs/architecture-types/anti-patterns/coherence"
locale: "pl"
canonicalId: "architecture-types/anti-patterns/coherence"
canonicalSha256: "0ce74bebfcaec4fb"
---

# Katalog antywzorców — pełny indeks wzorców {#anti-pattern-catalog-full-pattern-index}

Katalog antywzorców ATS-V definiuje **46 kanonicznych wzorców**
pogrupowanych w pięć pasm odpowiadających typowi
`verum_kernel::arch_anti_pattern::AntiPatternBand` oraz
`core.architecture.anti_patterns.AntiPatternCode`:

1. **Rdzeń uprawnień i kompozycji** (`AP-001` .. `AP-010`) —
   zob. [classical](./classical.md).
2. **Ontologia granic / cyklu życia / uprawnień** (`AP-011` .. `AP-026`) —
   zob. [articulation](./articulation.md).
3. **Modalno-czasowy rachunek architektoniczny** (`AP-027` .. `AP-032`) —
   zob. [mtac](./mtac.md).
4. **Higiena artykulacji CVE** (`AP-033` .. `AP-040`) —
   zob. [articulation (pasmo CVE-AH)](./articulation.md#cve-articulation-hygiene-band-ap-033--ap-040).
5. **Uczciwość dowodowa i przeciwdziałanie hakowaniu nagród** (`AP-041` .. `AP-046`) —
   zob. [overview (pasmo uczciwości dowodowej)](./overview.md#proof-honesty-band-ap-041--ap-046).

Ta strona udostępnia pojedynczy indeks przypisujący kody do kotwic dla
każdego kodu `ATS-V-AP-NNN` w kanonicznym katalogu.

## 1. Pełny indeks katalogu {#1-full-catalog-index}

Każdy kod `AP-NNN` poniżej prowadzi bezpośrednio do wpisu z jego specyfikacją.

### 1.1 Rdzeń uprawnień i kompozycji (AP-001..AP-010) {#1-1-capability-composition-core-ap-001-ap-010}

Strona: [classical.md](./classical.md)

| Kod | Wzorzec | Kotwica |
|---|---|---|
| AP-001 | `CapabilityEscalation`          | [#ap-001](./classical.md#ap-001) |
| AP-002 | `CapabilityLeak`                | [#ap-002](./classical.md#ap-002) |
| AP-003 | `DependencyCycle`               | [#ap-003](./classical.md#ap-003) |
| AP-004 | `TierMixing`                    | [#ap-004](./classical.md#ap-004) |
| AP-005 | `FoundationDrift`               | [#ap-005](./classical.md#ap-005) |
| AP-006 | `RegisterMixing`                | [#ap-006](./classical.md#ap-006) |
| AP-007 | `TxStraddling`                  | [#ap-007](./classical.md#ap-007) |
| AP-008 | `ResourceStraddling`            | [#ap-008](./classical.md#ap-008) |
| AP-009 | `LifecycleRegression`           | [#ap-009](./classical.md#ap-009) |
| AP-010 | `CveIncomplete`                 | [#ap-010](./classical.md#ap-010) |

### 1.2 Ontologia granic / cyklu życia / uprawnień (AP-011..AP-026) {#1-2-boundary-lifecycle-capability-ontology-ap-011-ap-026}

Strona: [articulation.md](./articulation.md)

| Kod | Wzorzec | Kotwica |
|---|---|---|
| AP-011 | `AbsoluteBoundaryAttempt`       | [#ap-011](./articulation.md#ap-011) |
| AP-012 | `InvariantViolation`            | [#ap-012](./articulation.md#ap-012) |
| AP-013 | `DanglingMessageType`           | [#ap-013](./articulation.md#ap-013) |
| AP-014 | `UnauthenticatedCrossing`       | [#ap-014](./articulation.md#ap-014) |
| AP-015 | `DeterministicViolation`        | [#ap-015](./articulation.md#ap-015) |
| AP-016 | `CapabilityDuplication`         | [#ap-016](./articulation.md#ap-016) |
| AP-017 | `OrphanCapability`              | [#ap-017](./articulation.md#ap-017) |
| AP-018 | `MissingHandoff`                | [#ap-018](./articulation.md#ap-018) |
| AP-019 | `FoundationDowngrade`           | [#ap-019](./articulation.md#ap-019) |
| AP-020 | `TimeBoundLeakage`              | [#ap-020](./articulation.md#ap-020) |
| AP-021 | `PersistenceMismatch`           | [#ap-021](./articulation.md#ap-021) |
| AP-022 | `CapabilityLaundering`          | [#ap-022](./articulation.md#ap-022) |
| AP-023 | `FoundationForgery`             | [#ap-023](./articulation.md#ap-023) |
| AP-024 | `TransitiveLifecycleRegression` | [#ap-024](./articulation.md#ap-024) |
| AP-025 | `DeclarationDrift`              | [#ap-025](./articulation.md#ap-025) |
| AP-026 | `FoundationContentMismatch`     | [#ap-026](./articulation.md#ap-026) |

### 1.3 Modalno-czasowy rachunek architektoniczny (AP-027..AP-032) {#1-3-modal-temporal-architectural-calculus-ap-027-ap-032}

Strona: [mtac.md](./mtac.md)

| Kod | Wzorzec | Kotwica |
|---|---|---|
| AP-027 | `TemporalInconsistency`         | [#ap-027](./mtac.md#ap-027) |
| AP-028 | `CounterfactualBrittleness`     | [#ap-028](./mtac.md#ap-028) |
| AP-029 | `MissedAdjoint`                 | [#ap-029](./mtac.md#ap-029) |
| AP-030 | `UniversalPropertyViolation`    | [#ap-030](./mtac.md#ap-030) |
| AP-031 | `PhantomEvolution`              | [#ap-031](./mtac.md#ap-031) |
| AP-032 | `YonedaInequivalentRefactor`    | [#ap-032](./mtac.md#ap-032) |

### 1.4 Higiena artykulacji CVE (AP-033..AP-040) {#1-4-cve-articulation-hygiene-ap-033-ap-040}

Strona: [articulation.md](./articulation.md#cve-articulation-hygiene-band-ap-033--ap-040)

| Kod | Wzorzec | Kotwica |
|---|---|---|
| AP-033 | `RetractedCitationUse`              | [#ap-033](./articulation.md#ap-033) |
| AP-034 | `HypothesisWithoutMaturationPlan`   | [#ap-034](./articulation.md#ap-034) |
| AP-035 | `InterpretationInMatureCorpus`      | [#ap-035](./articulation.md#ap-035) |
| AP-036 | `ObserverImpersonation`             | [#ap-036](./articulation.md#ap-036) |
| AP-037 | `BoundlessAudit`                    | [#ap-037](./articulation.md#ap-037) |
| AP-038 | `ImplicitSubstrate`                 | [#ap-038](./articulation.md#ap-038) |
| AP-039 | `AnchoringOverextension`            | [#ap-039](./articulation.md#ap-039) |
| AP-040 | `SelfReferenceWithoutOperator`      | [#ap-040](./articulation.md#ap-040) |

### 1.5 Uczciwość dowodowa i przeciwdziałanie hakowaniu nagród (AP-041..AP-046) {#1-5-proof-honesty-anti-reward-hacking-ap-041-ap-046}

Strona: [overview.md](./overview.md#proof-honesty-band-ap-041--ap-046)

| Kod | Wzorzec | Kotwica |
|---|---|---|
| AP-041 | `VacuousContract`               | [#ap-041](./overview.md#ap-041) |
| AP-042 | `SilentAdmitLeak`               | [#ap-042](./overview.md#ap-042) |
| AP-043 | `BareBoolWitnessField`          | [#ap-043](./overview.md#ap-043) |
| AP-044 | `MissingNonVacuityWitness`      | [#ap-044](./overview.md#ap-044) |
| AP-045 | `UncertifiedBuiltinOrAxiom`     | [#ap-045](./overview.md#ap-045) |
| AP-046 | `MissingNegativeControl`        | [#ap-046](./overview.md#ap-046) |

## 2. Uwaga o grupowaniu pasm {#2-band-history-note}

Wyliczenie `AntiPatternBand` w jądrze dzieli 46 kanonicznych kodów na
pięć pasm (`Core`, `Base`, `Mtac`, `CveAh`, `ProofHonesty`), odwzorowanych
na strony dokumentacji w następujący sposób:

- `Core` (`AP-001..AP-010`) znajduje się na stronie [classical.md](./classical.md).
- `Base` (`AP-011..AP-026`) i `CveAh` (`AP-033..AP-040`) znajdują się razem
  na stronie [articulation.md](./articulation.md), grupując ontologię
  granic i cyklu życia oraz dyscyplinę higieny artykulacji CVE.
- `Mtac` (`AP-027..AP-032`) znajduje się na stronie [mtac.md](./mtac.md).
- `ProofHonesty` (`AP-041..AP-046`) jest zindeksowane i opisane na stronie
  [overview.md](./overview.md#proof-honesty-band-ap-041--ap-046) wraz z
  [Audytem uczciwości dowodowej](../../verification/proof-honesty.md).

## 3. Odsyłacze {#3-cross-reference}

- [Przegląd katalogu antywzorców](./overview.md) — podsumowanie katalogu
  kanonicznego, tabela ważności oraz definicje `AP-041..AP-046`
- [Testy zgodności między stronami](../cross-side-pin.md) — spójność
  zbioru wariantów między jądrem a Verum
- [Szczegółowa analiza higieny artykulacji CVE](../cve/articulation-hygiene.md)
- [Powierzchnia protokołu audytu](../audit-protocol.md)
- [Audyt uczciwości dowodowej](../../verification/proof-honesty.md)
