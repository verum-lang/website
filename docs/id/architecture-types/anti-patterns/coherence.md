---
sidebar_position: 4
title: "Katalog anti-pola — indeks pola lengkap"
description: "Indeks lengkap pemetaan pola-ke-halaman AP-001..AP-046 untuk katalog anti-pola ATS-V di seluruh lima pita: inti, ontologi, MTAC, higienitas artikulasi CVE, dan kejujuran bukti."
slug: "/id/docs/architecture-types/anti-patterns/coherence"
locale: "id"
canonicalId: "architecture-types/anti-patterns/coherence"
canonicalSha256: "0ce74bebfcaec4fb"
---

# Katalog anti-pola — indeks pola lengkap {#anti-pattern-catalog-full-pattern-index}

Katalog anti-pola ATS-V mendefinisikan **46 pola kanonik** yang disusun ke
dalam lima pita yang sesuai dengan `verum_kernel::arch_anti_pattern::AntiPatternBand`
dan `core.architecture.anti_patterns.AntiPatternCode`:

1. **Inti kapabilitas / komposisi** (`AP-001` .. `AP-010`) —
   lihat [classical](./classical.md).
2. **Ontologi batas / siklus hidup / kapabilitas** (`AP-011` .. `AP-026`) —
   lihat [articulation](./articulation.md).
3. **Kalkulus arsitektural modal-temporal** (`AP-027` .. `AP-032`) —
   lihat [mtac](./mtac.md).
4. **Higienitas artikulasi CVE** (`AP-033` .. `AP-040`) —
   lihat [articulation (pita CVE-AH)](./articulation.md#cve-articulation-hygiene-band-ap-033--ap-040).
5. **Kejujuran bukti & anti-peretasan imbalan** (`AP-041` .. `AP-046`) —
   lihat [overview (pita kejujuran bukti)](./overview.md#proof-honesty-band-ap-041--ap-046).

Halaman ini menyediakan satu indeks pola-ke-jangkar tunggal yang mencakup
setiap kode `ATS-V-AP-NNN` dalam katalog kanonik.

## 1. Indeks katalog lengkap {#1-full-catalog-index}

Setiap kode `AP-NNN` di bawah ini bertautan langsung ke entri spesifikasinya.

### 1.1 Inti kapabilitas / komposisi (AP-001..AP-010) {#1-1-capability-composition-core-ap-001-ap-010}

Halaman: [classical.md](./classical.md)

| Kode | Pola | Jangkar |
|---|---|---|
| AP-001 | `CapabilityEscalation` (Eskalasi kapabilitas) | [#ap-001](./classical.md#ap-001) |
| AP-002 | `CapabilityLeak` (Kebocoran kapabilitas) | [#ap-002](./classical.md#ap-002) |
| AP-003 | `DependencyCycle` (Siklus ketergantungan) | [#ap-003](./classical.md#ap-003) |
| AP-004 | `TierMixing` (Pencampuran tingkat) | [#ap-004](./classical.md#ap-004) |
| AP-005 | `FoundationDrift` (Pergeseran fondasi) | [#ap-005](./classical.md#ap-005) |
| AP-006 | `RegisterMixing` (Pencampuran register) | [#ap-006](./classical.md#ap-006) |
| AP-007 | `TxStraddling` (Pelintasan transaksi) | [#ap-007](./classical.md#ap-007) |
| AP-008 | `ResourceStraddling` (Pelintasan sumber daya) | [#ap-008](./classical.md#ap-008) |
| AP-009 | `LifecycleRegression` (Regresi siklus hidup) | [#ap-009](./classical.md#ap-009) |
| AP-010 | `CveIncomplete` (Penutupan CVE tidak lengkap) | [#ap-010](./classical.md#ap-010) |

### 1.2 Ontologi batas / siklus hidup / kapabilitas (AP-011..AP-026) {#1-2-boundary-lifecycle-capability-ontology-ap-011-ap-026}

Halaman: [articulation.md](./articulation.md)

| Kode | Pola | Jangkar |
|---|---|---|
| AP-011 | `AbsoluteBoundaryAttempt` (Upaya batas absolut) | [#ap-011](./articulation.md#ap-011) |
| AP-012 | `InvariantViolation` (Pelanggaran invarian) | [#ap-012](./articulation.md#ap-012) |
| AP-013 | `DanglingMessageType` (Tipe pesan menggantung) | [#ap-013](./articulation.md#ap-013) |
| AP-014 | `UnauthenticatedCrossing` (Pelintasan tanpa autentikasi) | [#ap-014](./articulation.md#ap-014) |
| AP-015 | `DeterministicViolation` (Pelanggaran determinisme) | [#ap-015](./articulation.md#ap-015) |
| AP-016 | `CapabilityDuplication` (Duplikasi kapabilitas) | [#ap-016](./articulation.md#ap-016) |
| AP-017 | `OrphanCapability` (Kapabilitas yatim) | [#ap-017](./articulation.md#ap-017) |
| AP-018 | `MissingHandoff` (Serah terima hilang) | [#ap-018](./articulation.md#ap-018) |
| AP-019 | `FoundationDowngrade` (Penurunan fondasi) | [#ap-019](./articulation.md#ap-019) |
| AP-020 | `TimeBoundLeakage` (Kebocoran berbatas waktu) | [#ap-020](./articulation.md#ap-020) |
| AP-021 | `PersistenceMismatch` (Ketidakcocokan persistensi) | [#ap-021](./articulation.md#ap-021) |
| AP-022 | `CapabilityLaundering` (Pencucian kapabilitas) | [#ap-022](./articulation.md#ap-022) |
| AP-023 | `FoundationForgery` (Pemalsuan fondasi) | [#ap-023](./articulation.md#ap-023) |
| AP-024 | `TransitiveLifecycleRegression` (Regresi siklus hidup transitif) | [#ap-024](./articulation.md#ap-024) |
| AP-025 | `DeclarationDrift` (Pergeseran deklarasi) | [#ap-025](./articulation.md#ap-025) |
| AP-026 | `FoundationContentMismatch` (Ketidakcocokan fondasi–konten) | [#ap-026](./articulation.md#ap-026) |

### 1.3 Kalkulus arsitektural modal-temporal (AP-027..AP-032) {#1-3-modal-temporal-architectural-calculus-ap-027-ap-032}

Halaman: [mtac.md](./mtac.md)

| Kode | Pola | Jangkar |
|---|---|---|
| AP-027 | `TemporalInconsistency` (Ketidakkonsistenan temporal) | [#ap-027](./mtac.md#ap-027) |
| AP-028 | `CounterfactualBrittleness` (Kerapuhan kontrafaktual) | [#ap-028](./mtac.md#ap-028) |
| AP-029 | `MissedAdjoint` (Adjoin terlewat) | [#ap-029](./mtac.md#ap-029) |
| AP-030 | `UniversalPropertyViolation` (Pelanggaran sifat universal) | [#ap-030](./mtac.md#ap-030) |
| AP-031 | `PhantomEvolution` (Evolusi semu) | [#ap-031](./mtac.md#ap-031) |
| AP-032 | `YonedaInequivalentRefactor` (Pemfaktoran ulang tak ekuivalen Yoneda) | [#ap-032](./mtac.md#ap-032) |

### 1.4 Higienitas artikulasi CVE (AP-033..AP-040) {#1-4-cve-articulation-hygiene-ap-033-ap-040}

Halaman: [articulation.md](./articulation.md#cve-articulation-hygiene-band-ap-033--ap-040)

| Kode | Pola | Jangkar |
|---|---|---|
| AP-033 | `RetractedCitationUse` (Penggunaan sitasi yang ditarik kembali) | [#ap-033](./articulation.md#ap-033) |
| AP-034 | `HypothesisWithoutMaturationPlan` (Hipotesis tanpa rencana pematangan) | [#ap-034](./articulation.md#ap-034) |
| AP-035 | `InterpretationInMatureCorpus` (Interpretasi dalam korpus matang) | [#ap-035](./articulation.md#ap-035) |
| AP-036 | `ObserverImpersonation` (Peniruan pengamat) | [#ap-036](./articulation.md#ap-036) |
| AP-037 | `BoundlessAudit` (Audit tak berbatas) | [#ap-037](./articulation.md#ap-037) |
| AP-038 | `ImplicitSubstrate` (Substrat implisit) | [#ap-038](./articulation.md#ap-038) |
| AP-039 | `AnchoringOverextension` (Perluasan berlebih penjangkaran) | [#ap-039](./articulation.md#ap-039) |
| AP-040 | `SelfReferenceWithoutOperator` (Rujukan-diri tanpa operator) | [#ap-040](./articulation.md#ap-040) |

### 1.5 Kejujuran bukti & anti-peretasan imbalan (AP-041..AP-046) {#1-5-proof-honesty-anti-reward-hacking-ap-041-ap-046}

Halaman: [overview.md](./overview.md#proof-honesty-band-ap-041--ap-046)

| Kode | Pola | Jangkar |
|---|---|---|
| AP-041 | `VacuousContract` (Kontrak hampa) | [#ap-041](./overview.md#ap-041) |
| AP-042 | `SilentAdmitLeak` (Kebocoran admit diam-diam) | [#ap-042](./overview.md#ap-042) |
| AP-043 | `BareBoolWitnessField` (Bidang saksi Bool telanjang) | [#ap-043](./overview.md#ap-043) |
| AP-044 | `MissingNonVacuityWitness` (Ketiadaan saksi ketidak-hampaan) | [#ap-044](./overview.md#ap-044) |
| AP-045 | `UncertifiedBuiltinOrAxiom` (Bawaan atau aksioma tak tersertifikasi) | [#ap-045](./overview.md#ap-045) |
| AP-046 | `MissingNegativeControl` (Ketiadaan kontrol negatif) | [#ap-046](./overview.md#ap-046) |

## 2. Catatan pengelompokan pita {#2-band-history-note}

Enum `AntiPatternBand` pada kernel mempartisi 46 kode kanonik ke dalam lima pita
(`Core`, `Base`, `Mtac`, `CveAh`, `ProofHonesty`), yang dipetakan ke halaman
dokumentasi sebagai berikut:

- `Core` (`AP-001..AP-010`) berada di [classical.md](./classical.md).
- `Base` (`AP-011..AP-026`) dan `CveAh` (`AP-033..AP-040`) berada bersama di
  [articulation.md](./articulation.md), mengelompokkan ontologi batas/siklus
  hidup serta disiplin higienitas artikulasi CVE.
- `Mtac` (`AP-027..AP-032`) berada di [mtac.md](./mtac.md).
- `ProofHonesty` (`AP-041..AP-046`) diindeks dan dirinci di
  [overview.md](./overview.md#proof-honesty-band-ap-041--ap-046) bersama
  [Audit kejujuran bukti](../../verification/proof-honesty.md).

## 3. Referensi silang {#3-cross-reference}

- [Ikhtisar katalog anti-pola](./overview.md) — ringkasan katalog kanonik,
  tabel tingkat keparahan, dan definisi `AP-041..AP-046`
- [Uji pin lintas-sisi](../cross-side-pin.md) — keselarasan himpunan varian
  di antara kernel dan Verum
- [Pendalaman higienitas artikulasi CVE](../cve/articulation-hygiene.md)
- [Permukaan protokol audit](../audit-protocol.md)
- [Audit kejujuran bukti](../../verification/proof-honesty.md)
