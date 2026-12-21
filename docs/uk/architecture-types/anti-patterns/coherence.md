---
sidebar_position: 4
title: "Каталог антипатернів — повний покажчик патернів"
description: "Повний покажчик патерн → сторінка AP-001..AP-046 для каталогу антипатернів ATS-V за всіма п'ятьма смугами: ядро, онтологія, MTAC, гігієна артикуляції CVE та чесність доведень."
slug: "/uk/docs/architecture-types/anti-patterns/coherence"
locale: "uk"
canonicalId: "architecture-types/anti-patterns/coherence"
canonicalSha256: "0ce74bebfcaec4fb"
---

# Каталог антипатернів — повний покажчик патернів {#anti-pattern-catalog-full-pattern-index}

Каталог антипатернів ATS-V визначає **46 канонічних патернів**,
організованих у п'ять смуг відповідно до
`verum_kernel::arch_anti_pattern::AntiPatternBand` та
`core.architecture.anti_patterns.AntiPatternCode`:

1. **Ядро повноважень і композиції** (`AP-001` .. `AP-010`) —
   див. [classical](./classical.md).
2. **Онтологія меж / життєвого циклу / повноважень** (`AP-011` .. `AP-026`) —
   див. [articulation](./articulation.md).
3. **Модально-часове архітектурне числення** (`AP-027` .. `AP-032`) —
   див. [mtac](./mtac.md).
4. **Гігієна артикуляції CVE** (`AP-033` .. `AP-040`) —
   див. [articulation (смуга CVE-AH)](./articulation.md#cve-articulation-hygiene-band-ap-033--ap-040).
5. **Чесність доведень і протидія обходу перевірок** (`AP-041` .. `AP-046`) —
   див. [overview (смуга чесності доведень)](./overview.md#proof-honesty-band-ap-041--ap-046).

Ця сторінка надає єдиний покажчик патерн → якір, що охоплює кожен код
`ATS-V-AP-NNN` у канонічному каталозі.

## 1. Повний покажчик каталогу {#1-full-catalog-index}

Кожен код `AP-NNN` нижче посилається безпосередньо на свій запис специфікації.

### 1.1 Ядро повноважень і композиції (AP-001..AP-010) {#1-1-capability-composition-core-ap-001-ap-010}

Сторінка: [classical.md](./classical.md)

| Код | Патерн | Якір |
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

### 1.2 Онтологія меж / життєвого циклу / повноважень (AP-011..AP-026) {#1-2-boundary-lifecycle-capability-ontology-ap-011-ap-026}

Сторінка: [articulation.md](./articulation.md)

| Код | Патерн | Якір |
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

### 1.3 Модально-часове архітектурне числення (AP-027..AP-032) {#1-3-modal-temporal-architectural-calculus-ap-027-ap-032}

Сторінка: [mtac.md](./mtac.md)

| Код | Патерн | Якір |
|---|---|---|
| AP-027 | TemporalInconsistency         | [#ap-027](./mtac.md#ap-027) |
| AP-028 | CounterfactualBrittleness     | [#ap-028](./mtac.md#ap-028) |
| AP-029 | MissedAdjoint                 | [#ap-029](./mtac.md#ap-029) |
| AP-030 | UniversalPropertyViolation    | [#ap-030](./mtac.md#ap-030) |
| AP-031 | PhantomEvolution              | [#ap-031](./mtac.md#ap-031) |
| AP-032 | YonedaInequivalentRefactor    | [#ap-032](./mtac.md#ap-032) |

### 1.4 Гігієна артикуляції CVE (AP-033..AP-040) {#1-4-cve-articulation-hygiene-ap-033-ap-040}

Сторінка: [articulation.md](./articulation.md#cve-articulation-hygiene-band-ap-033--ap-040)

| Код | Патерн | Якір |
|---|---|---|
| AP-033 | RetractedCitationUse              | [#ap-033](./articulation.md#ap-033) |
| AP-034 | HypothesisWithoutMaturationPlan   | [#ap-034](./articulation.md#ap-034) |
| AP-035 | InterpretationInMatureCorpus      | [#ap-035](./articulation.md#ap-035) |
| AP-036 | ObserverImpersonation             | [#ap-036](./articulation.md#ap-036) |
| AP-037 | BoundlessAudit                    | [#ap-037](./articulation.md#ap-037) |
| AP-038 | ImplicitSubstrate                 | [#ap-038](./articulation.md#ap-038) |
| AP-039 | AnchoringOverextension            | [#ap-039](./articulation.md#ap-039) |
| AP-040 | SelfReferenceWithoutOperator      | [#ap-040](./articulation.md#ap-040) |

### 1.5 Чесність доведень і протидія обходу перевірок (AP-041..AP-046) {#1-5-proof-honesty-anti-reward-hacking-ap-041-ap-046}

Сторінка: [overview.md](./overview.md#proof-honesty-band-ap-041--ap-046)

| Код | Патерн | Якір |
|---|---|---|
| AP-041 | VacuousContract               | [#ap-041](./overview.md#ap-041) |
| AP-042 | SilentAdmitLeak               | [#ap-042](./overview.md#ap-042) |
| AP-043 | BareBoolWitnessField          | [#ap-043](./overview.md#ap-043) |
| AP-044 | MissingNonVacuityWitness      | [#ap-044](./overview.md#ap-044) |
| AP-045 | UncertifiedBuiltinOrAxiom     | [#ap-045](./overview.md#ap-045) |
| AP-046 | MissingNegativeControl        | [#ap-046](./overview.md#ap-046) |

## 2. Примітка щодо групування смуг {#2-band-history-note}

Перелік `AntiPatternBand` у ядрі поділяє 46 канонічних кодів на п'ять
смуг (`Core`, `Base`, `Mtac`, `CveAh`, `ProofHonesty`), відображених на
сторінки документації так:

- `Core` (`AP-001..AP-010`) міститься на [classical.md](./classical.md).
- `Base` (`AP-011..AP-026`) та `CveAh` (`AP-033..AP-040`) розміщені разом
  на [articulation.md](./articulation.md), об'єднуючи онтологію меж і
  життєвого циклу з дисципліною гігієни артикуляції CVE.
- `Mtac` (`AP-027..AP-032`) міститься на [mtac.md](./mtac.md).
- `ProofHonesty` (`AP-041..AP-046`) проіндексовано й докладно описано на
  [overview.md](./overview.md#proof-honesty-band-ap-041--ap-046) поряд із
  [Аудитом чесності доведень](../../verification/proof-honesty.md).

## 3. Перехресні посилання {#3-cross-reference}

- [Огляд каталогу антипатернів](./overview.md) — канонічний узагальнений
  огляд, таблиця серйозності та визначення `AP-041..AP-046`
- [Міжсторонні тести закріплення](../cross-side-pin.md) — узгодження
  набору варіантів між ядром і Verum
- [Поглиблений розгляд гігієни артикуляції CVE](../cve/articulation-hygiene.md)
- [Поверхня протоколу аудиту](../audit-protocol.md)
- [Аудит чесності доведень](../../verification/proof-honesty.md)
