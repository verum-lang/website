---
sidebar_position: 4
title: "Anti-kalıp kataloğu — tam kalıp dizini"
description: "Beş bandın tamamında ATS-V anti-kalıp kataloğu için eksiksiz AP-001..AP-046 kalıp-sayfa dizini: çekirdek, ontoloji, MTAC, CVE ifade hijyeni ve kanıt dürüstlüğü."
slug: "/tr/docs/architecture-types/anti-patterns/coherence"
locale: "tr"
canonicalId: "architecture-types/anti-patterns/coherence"
canonicalSha256: "0ce74bebfcaec4fb"
---

# Anti-kalıp kataloğu — tam kalıp dizini {#anti-pattern-catalog-full-pattern-index}

ATS-V anti-kalıp kataloğu, `verum_kernel::arch_anti_pattern::AntiPatternBand` ve `core.architecture.anti_patterns.AntiPatternCode` ile eşleşecek biçimde beş banda ayrılmış **46 kanonik kalıp** tanımlar:

1. **Yetkinlik / bileşim çekirdeği** (`AP-001` .. `AP-010`) —
   bkz. [classical](./classical.md).
2. **Sınır / yaşam döngüsü / yetkinlik ontolojisi** (`AP-011` .. `AP-026`) —
   bkz. [articulation](./articulation.md).
3. **Kipli-zamansal mimari kalkülüs** (`AP-027` .. `AP-032`) —
   bkz. [mtac](./mtac.md).
4. **CVE ifade hijyeni** (`AP-033` .. `AP-040`) —
   bkz. [articulation (CVE-AH bandı)](./articulation.md#cve-articulation-hygiene-band-ap-033--ap-040).
5. **Kanıt dürüstlüğü ve ödül istismarına karşı koruma** (`AP-041` .. `AP-046`) —
   bkz. [overview (Kanıt dürüstlüğü bandı)](./overview.md#proof-honesty-band-ap-041--ap-046).

Bu sayfa, kanonik katalogdaki her `ATS-V-AP-NNN` kodunu kapsayan tek bir kalıp-çapa dizini sunar.

## 1. Tam katalog dizini {#1-full-catalog-index}

Aşağıdaki her `AP-NNN` kodu doğrudan kendi belirtim girdisine bağlanır.

### 1.1 Yetkinlik / bileşim çekirdeği (AP-001..AP-010) {#1-1-capability-composition-core-ap-001-ap-010}

Sayfa: [classical.md](./classical.md)

| Kod | Kalıp | Çapa |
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

### 1.2 Sınır / yaşam döngüsü / yetkinlik ontolojisi (AP-011..AP-026) {#1-2-boundary-lifecycle-capability-ontology-ap-011-ap-026}

Sayfa: [articulation.md](./articulation.md)

| Kod | Kalıp | Çapa |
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

### 1.3 Kipli-zamansal mimari kalkülüs (AP-027..AP-032) {#1-3-modal-temporal-architectural-calculus-ap-027-ap-032}

Sayfa: [mtac.md](./mtac.md)

| Kod | Kalıp | Çapa |
|---|---|---|
| AP-027 | TemporalInconsistency         | [#ap-027](./mtac.md#ap-027) |
| AP-028 | CounterfactualBrittleness     | [#ap-028](./mtac.md#ap-028) |
| AP-029 | MissedAdjoint                 | [#ap-029](./mtac.md#ap-029) |
| AP-030 | UniversalPropertyViolation    | [#ap-030](./mtac.md#ap-030) |
| AP-031 | PhantomEvolution              | [#ap-031](./mtac.md#ap-031) |
| AP-032 | YonedaInequivalentRefactor    | [#ap-032](./mtac.md#ap-032) |

### 1.4 CVE ifade hijyeni (AP-033..AP-040) {#1-4-cve-articulation-hygiene-ap-033-ap-040}

Sayfa: [articulation.md](./articulation.md#cve-articulation-hygiene-band-ap-033--ap-040)

| Kod | Kalıp | Çapa |
|---|---|---|
| AP-033 | RetractedCitationUse              | [#ap-033](./articulation.md#ap-033) |
| AP-034 | HypothesisWithoutMaturationPlan   | [#ap-034](./articulation.md#ap-034) |
| AP-035 | InterpretationInMatureCorpus      | [#ap-035](./articulation.md#ap-035) |
| AP-036 | ObserverImpersonation             | [#ap-036](./articulation.md#ap-036) |
| AP-037 | BoundlessAudit                    | [#ap-037](./articulation.md#ap-037) |
| AP-038 | ImplicitSubstrate                 | [#ap-038](./articulation.md#ap-038) |
| AP-039 | AnchoringOverextension            | [#ap-039](./articulation.md#ap-039) |
| AP-040 | SelfReferenceWithoutOperator      | [#ap-040](./articulation.md#ap-040) |

### 1.5 Kanıt dürüstlüğü ve ödül istismarına karşı koruma (AP-041..AP-046) {#1-5-proof-honesty-anti-reward-hacking-ap-041-ap-046}

Sayfa: [overview.md](./overview.md#proof-honesty-band-ap-041--ap-046)

| Kod | Kalıp | Çapa |
|---|---|---|
| AP-041 | VacuousContract               | [#ap-041](./overview.md#ap-041) |
| AP-042 | SilentAdmitLeak               | [#ap-042](./overview.md#ap-042) |
| AP-043 | BareBoolWitnessField          | [#ap-043](./overview.md#ap-043) |
| AP-044 | MissingNonVacuityWitness      | [#ap-044](./overview.md#ap-044) |
| AP-045 | UncertifiedBuiltinOrAxiom     | [#ap-045](./overview.md#ap-045) |
| AP-046 | MissingNegativeControl        | [#ap-046](./overview.md#ap-046) |

## 2. Bant gruplama notu {#2-band-history-note}

Çekirdeğin `AntiPatternBand` numaralandırması 46 kanonik kodu beş banda ayırır (`Core`, `Base`, `Mtac`, `CveAh`, `ProofHonesty`) ve belgelendirme sayfalarına şu şekilde eşler:

- `Core` (`AP-001..AP-010`) [classical.md](./classical.md) sayfasında yer alır.
- `Base` (`AP-011..AP-026`) ve `CveAh` (`AP-033..AP-040`), sınır/yaşam döngüsü ontolojisi ile CVE ifade hijyeni disiplinini bir araya getirerek [articulation.md](./articulation.md) sayfasında yer alır.
- `Mtac` (`AP-027..AP-032`) [mtac.md](./mtac.md) sayfasında yer alır.
- `ProofHonesty` (`AP-041..AP-046`), [Kanıt dürüstlüğü denetimi](../../verification/proof-honesty.md) ile birlikte [overview.md](./overview.md#proof-honesty-band-ap-041--ap-046) sayfasında dizinlenir ve ayrıntılandırılır.

## 3. Çapraz başvuru {#3-cross-reference}

- [Anti-kalıp kataloğu genel bakışı](./overview.md) — kanonik katalog özeti, önem derecesi tablosu ve `AP-041..AP-046` tanımları
- [Taraflar arası sabitleme testleri](../cross-side-pin.md) — çekirdek ve Verum arasında varyant kümesi hizalaması
- [CVE ifade hijyeni derinlemesine incelemesi](../cve/articulation-hygiene.md)
- [Denetim protokolü yüzeyi](../audit-protocol.md)
- [Kanıt dürüstlüğü denetimi](../../verification/proof-honesty.md)
