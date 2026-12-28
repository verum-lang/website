---
sidebar_position: 1
title: "Katalog antipola — ringkasan"
description: "Empat puluh enam cacat arsitektural kanonis yang dideteksi ATS-V di lima pita: inti, ontologi, MTAC, higienitas artikulasi CVE, dan kejujuran bukti."
slug: "/id/docs/architecture-types/anti-patterns"
locale: "id"
canonicalId: "architecture-types/anti-patterns/overview"
canonicalSha256: "99c69018e900d95e"
---

# Katalog antipola — ringkasan {#anti-pattern-catalog-overview}

Architectural Type System for Verum (ATS-V) memelihara **katalog kanonis
berisi 46 cacat arsitektural**, masing-masing terdaftar sebagai predikat yang
diperiksa dalam `crates/verum_kernel/src/arch_anti_pattern.rs` dan dicerminkan
dalam `core/architecture/anti_patterns.vr`. Halaman ini mengindeks katalog tersebut,
mendokumentasikan pita kejujuran bukti (`AP-041` .. `AP-046`), serta menautkan ke
halaman referensi khusus masing-masing pita.

Enumerasi tertutup `AntiPatternCode` adalah sumber kebenaran tunggal; dokumentasi
mengikuti katalog tersebut secara langsung. Katalog ini *dapat dienumerasi* melalui
`verum audit --arch-discharges` dan bersifat *hanya-tambah* (*append-only*): versi
mendatang dapat menambahkan kode baru, sementara kode yang sudah ada tidak pernah
dinomori ulang ataupun digunakan kembali.

## Mendiagnosis dan memperbaiki pelanggaran `AP-001` {#diagnose-and-fix-ap-001}

Misalkan `src/fetcher.vr` membuka koneksi TCP keluar tanpa mendeklarasikan `Capability.Network` dalam daftar `requires` pada `@arch_module`-nya:

```verum
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LFnd,
    lifecycle:  Lifecycle.Definition,
    requires:   [],
)
module app.fetcher;
```

1. **Periksa modul:** jalankan `verum arch query --at src/fetcher.vr --json` untuk membandingkan permukaan kapabilitas yang diinferensi dari badan dengan pin `@arch_module(...)` yang ditulis, atau jalankan `verum check` / `verum build` (`phase_ats_v`) untuk memancarkan diagnostik waktu-kompilasi `ATS-V-AP-NNN` (`verum arch check src/fetcher.vr` hanya memeriksa konsistensi atribut `@arch_module(...)`, tanpa inferensi kapabilitas badan).
2. **Baca diagnostik:** ATS-V melaporkan **`AP-001` (`CapabilityEscalation`)** karena badan terinferensi menggunakan `Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)` yang tidak ada dalam `requires`.
3. **Perbaiki dengan salah satu dari dua cara:**
   - **Otorisasi kapabilitas** dengan menambahkan `Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)` ke `requires: [...]` (dan `BoundaryInvariant.AuthenticatedFirst` ke `preserves: [...]` jika melintasi batas jaringan, untuk menghindari `AP-014`).
   - **Hapus pemanggilan yang tidak disengaja** (misalnya, suntikkan konteks tiruan baca-saja dalam pengujian) agar badan cocok dengan `requires: []`.
4. **Jalankan ulang** `verum arch query --at src/fetcher.vr --json` dan `verum check` (serta `verum audit --arch-discharges` untuk pemeriksaan-diri katalog/intrinsik) untuk memastikan tidak ada pelanggaran.

## 1. Lima pita {#1-the-four-bands}

Ke-46 pola tersebut terbagi ke dalam lima pita yang sesuai dengan
`verum_kernel::arch_anti_pattern::AntiPatternBand`:

| Pita | Rentang | Cakupan | Halaman |
|---|---|---|---|
| **Inti kapabilitas / komposisi** (`Core`) | AP-001 .. AP-010 | Disiplin kapabilitas, aljabar komposisi, pengurutan siklus hidup, pergeseran fondasi, pencampuran register, pelintasan transaksi / sumber daya, kelengkapan penutupan-CVE | [klasik](./classical.md) |
| **Ontologi batas / siklus hidup / kapabilitas** (`Base`) | AP-011 .. AP-026 | Admisibilitas stratum, invarian batas, deklarasi pesan, autentikasi, disiplin `@deterministic`, ragam kapabilitas linear / afine / relevan, kontrak persistensi dan berbatas waktu, siklus hidup transitif, pergeseran deklarasi vs badan, keselarasan fondasi-konten | [ontologi](./articulation.md) |
| **Kalkulus arsitektural modal-temporal** (`Mtac`) | AP-027 .. AP-032 | Stabilitas temporal, kerapuhan kontrafaktual, adjungsi pemfaktoran ulang, keunikan sifat universal, ketertuntasan pemicu evolusi, invariansi funktor-pengamat Yoneda | [mtac](./mtac.md) |
| **Higienitas-artikulasi CVE** (`CveAh`) | AP-033 .. AP-040 | Mengoperasionalkan primitif [arsitektur CVE](../cve/overview.md): penggunaan sitasi yang ditarik kembali, hipotesis tanpa rencana pematangan, interpretasi dalam korpus matang, peniruan pengamat, audit tak berbatas, substrat implisit, perluasan berlebih penjangkaran, rujukan-diri tanpa operator+titik-tetap | [cve-ah](./articulation.md#cve-articulation-hygiene-band-ap-033--ap-040) |
| **Kejujuran bukti & anti-peretasan-imbalan** (`ProofHonesty`) | AP-041 .. AP-046 | Mengoperasionalkan invarian kejujuran bukti: kontrak hampa, kebocoran `admit`/`sorry` diam-diam, bidang saksi `bool` telanjang, ketiadaan saksi ketidak-hampaan, bawaan/aksioma tak tersertifikasi, ketiadaan kontrol negatif semantik | [kejujuran-bukti](#proof-honesty-band-ap-041--ap-046) |

Pita `Core` dan `Base` mencakup cacat arsitektur statis yang dapat diputuskan
dari bentuk per-cog dan graf rekan lintas-cog. Pita `Mtac` mencakup permukaan
modal-temporal (kisi waktu non-linear, pasangan kontrafaktual, adjungsi pemfaktoran
ulang, pengamat Yoneda). Pita `CveAh` menegakkan aturan pengungkapan dan artikulasi
CVE (`Purpose`, `CognitiveSubstrate`, `FormalAnchoring`, `SelfReferenceWitness` yang
dideklarasikan, serta higienitas siklus hidup `[I]` / `[H]` / `[✗]`). Pita
`ProofHonesty` melindungi dari spesifikasi hampa, pengakuan (*admission*) yang tidak
terlacak, dan klaim verifikasi yang tidak dapat difalsifikasi.

## 2. Katalog secara ringkas {#2-the-catalog-at-a-glance}

| Kode | Nama | Pita | Dipicu oleh |
|---|---|---|---|
| AP-001 | CapabilityEscalation | core | badan menggunakan kapabilitas yang tidak dideklarasikan dalam `requires` yang ditulis |
| AP-002 | CapabilityLeak | core | kapabilitas linear / afine diteruskan melampaui cakupan yang dideklarasikan |
| AP-003 | DependencyCycle | core | graf `composes_with` mengandung siklus |
| AP-004 | TierMixing | core | cog tingkat-N memanggil ke tingkat-M yang tidak kompatibel tanpa jembatan |
| AP-005 | FoundationDrift | core | menyusun cog dengan fondasi tidak kompatibel tanpa jembatan |
| AP-006 | RegisterMixing | core | bukti / penuntasan mensitasi register terlarang |
| AP-007 | TxStraddling | core | transaksi afine hidup melintasi batas `await` tanpa cakupan |
| AP-008 | ResourceStraddling | core | sumber daya linear (pegangan berkas, koneksi basis data) melampaui cakupannya |
| AP-009 | LifecycleRegression | core | sitasi langsung mengalami regresi ke peringkat siklus hidup yang lebih rendah secara ketat |
| AP-010 | CveIncomplete | core | cog mode ketat atau `Lifecycle.Theorem` kehilangan sumbu penutupan-CVE |
| AP-011 | AbsoluteBoundaryAttempt | ontology | cog mendeklarasikan `MsfsStratum.LAbs` (pelanggaran AFN-T α) |
| AP-012 | InvariantViolation | ontology | `BoundaryInvariant` yang dideklarasikan dalam `preserves` tidak dipenuhi |
| AP-013 | DanglingMessageType | ontology | tipe pesan lintas modul tidak dideklarasikan dalam `messages_in` / `messages_out` |
| AP-014 | UnauthenticatedCrossing | ontology | batas jaringan tanpa `BoundaryInvariant.AuthenticatedFirst` |
| AP-015 | DeterministicViolation | ontology | fungsi `@deterministic` memanggil primitif non-deterministik |
| AP-016 | CapabilityDuplication | ontology | kapabilitas linear (`@quantity(1)`) dikonsumsi lebih dari satu kali |
| AP-017 | OrphanCapability | ontology | kapabilitas relevan dideklarasikan dalam `requires` tetapi tidak pernah dijalankan |
| AP-018 | MissingHandoff | ontology | rekan dalam `composes_with` membutuhkan kapabilitas yang tidak ada di `exposes` |
| AP-019 | FoundationDowngrade | ontology | fondasi kuat diturunkan ke fondasi lebih lemah tanpa jembatan |
| AP-020 | TimeBoundLeakage | ontology | `Capability.TimeBound` digunakan melampaui TTL yang dideklarasikan |
| AP-021 | PersistenceMismatch | ontology | `Capability.Persist` dideklarasikan untuk operasi non-tahan-lama (*non-durable*) |
| AP-022 | CapabilityLaundering | ontology | rantai eskalasi hak istimewa multi-lompatan (`chain_length >= 2`) |
| AP-023 | FoundationForgery | ontology | fondasi yang dideklarasikan bertentangan dengan korpus `@framework` yang disitasi |
| AP-024 | TransitiveLifecycleRegression | ontology | sitasi transitif multi-lompatan mencapai peringkat siklus hidup lebih rendah |
| AP-025 | DeclarationDrift | ontology | bentuk `@arch_module` yang dideklarasikan menyimpang dari bentuk terinferensi (atau `consumes` cacat format) |
| AP-026 | FoundationContentMismatch | ontology | badan kode menggunakan konstruksi dari fondasi asing tanpa jembatan |
| AP-027 | TemporalInconsistency | mtac | fondasi bergeser di seluruh titik waktu sampel |
| AP-028 | CounterfactualBrittleness | mtac | `CounterfactualPair` menghilangkan `stability_invariants` |
| AP-029 | MissedAdjoint | mtac | pemfaktoran ulang dideklarasikan tanpa pasangan adjoin inversnya |
| AP-030 | UniversalPropertyViolation | mtac | klaim keunikan sifat universal tanpa `uniqueness_witness` |
| AP-031 | PhantomEvolution | mtac | `ArchEvolution` yang dideklarasikan memiliki pemicu kosong atau `"never"` |
| AP-032 | YonedaInequivalentRefactor | mtac | pemfaktoran ulang mengubah proyeksi pengamat kanonis atau menghilangkan pengamat kanonis |
| AP-033 | RetractedCitationUse | cve-ah | cog aktif mensitasi artefak `[✗]` `Lifecycle.Retracted` |
| AP-034 | HypothesisWithoutMaturationPlan | cve-ah | cog `[H]` `Lifecycle.Hypothesis` tanpa `@plan(...)` |
| AP-035 | InterpretationInMatureCorpus | cve-ah | `[I]` `Lifecycle.Interpretation` dalam mode ketat atau korpus matang |
| AP-036 | ObserverImpersonation | cve-ah | peran pengamat tidak cocok dengan register asersi dalam prosa kronik |
| AP-037 | BoundlessAudit | cve-ah | cog mode ketat tanpa kriteria terminasi `Purpose` yang dideklarasikan |
| AP-038 | ImplicitSubstrate | cve-ah | cog ketat `[T]` `Lifecycle.Theorem` tanpa `CognitiveSubstrate` yang dideklarasikan |
| AP-039 | AnchoringOverextension | cve-ah | cog `[T]` di bawah fondasi non-CHL tanpa `FormalAnchoring` yang dideklarasikan |
| AP-040 | SelfReferenceWithoutOperator | cve-ah | `Shape` rujukan-diri tanpa `SelfReferenceWitness` yang dideklarasikan |
| AP-041 | VacuousContract | proof-honesty | kontrak, teorema, atau aksioma bersifat hampa (`ensures true`), menggemakan asumsi (`requires == ensures`), atau memiliki premis yang tidak dapat dipenuhi |
| AP-042 | SilentAdmitLeak | proof-honesty | sasaran pembuktian ditutup melalui `admit` / `sorry` tanpa mencatat ketidaklengkapan bukti |
| AP-043 | BareBoolWitnessField | proof-honesty | bidang saksi `Bool` telanjang digunakan menggantikan suku pembuktian yang diperiksa kernel |
| AP-044 | MissingNonVacuityWitness | proof-honesty | spesifikasi atau gerbang verifikasi tidak memiliki saksi keterpenuhan non-hampa |
| AP-045 | UncertifiedBuiltinOrAxiom | proof-honesty | bawaan, intrinsik, atau aksioma tak tersertifikasi diklaim sebagai otoritas bukti tanpa pemutaran ulang kernel |
| AP-046 | MissingNegativeControl | proof-honesty | klaim verifikasi atau rangkaian pengujian tidak memiliki kontrol negatif semantik yang membuktikan sifat dapat difalsifikasi |

## Pita kejujuran bukti & anti-peretasan imbalan (AP-041 .. AP-046) {#proof-honesty-band-ap-041--ap-046}

Pola `AP-041` .. `AP-046` menegakkan kejujuran verifikasi-mesin di seluruh
spesifikasi, suku pembuktian, dan gerbang verifikasi. Keenamnya aktif pada tingkat
keparahan `Error` selama analisis `arch-check` / `ats_v_phase` (lihat juga
[Audit kejujuran bukti](../../verification/proof-honesty.md)).

### AP-041 — VacuousContract {#ap-041}

**Keparahan:** error · **Fase:** arch-check · **Pita:** proof-honesty

**Predikat.** `DiagnosticContext.vacuous_contracts.is_empty()`. Menandai kontrak,
teorema, atau aksioma yang pascakondisinya benar secara trivial (`ensures true`,
`x == x`, `x - x == 0`), mengulangi prakondisinya sendiri (`requires == ensures`),
atau mengasumsikan prakondisi yang tidak dapat dipenuhi (`requires false`, `P && !P`).

**Remediasi.** Ganti klausa hampa dengan spesifikasi substantif yang mengaitkan
masukan, pra-keadaan, dan keluaran, serta verifikasi keterpenuhan prakondisi.

### AP-042 — SilentAdmitLeak {#ap-042}

**Keparahan:** error · **Fase:** arch-check · **Pita:** proof-honesty

**Predikat.** `DiagnosticContext.silent_admit_leaks.is_empty()`. Menandai kewajiban
pembuktian yang dituntaskan melalui `admit` atau `sorry` tanpa mencatat
ketidaklengkapan bukti pada hasil verifikasi atau permukaan audit.

**Remediasi.** Selesaikan badan pembuktian tanpa `admit`/`sorry`, atau pastikan
evaluator berjalan dengan `allow_admits = false` dan mencatat sasaran yang belum
lengkap secara eksplisit.

### AP-043 — BareBoolWitnessField {#ap-043}

**Keparahan:** error · **Fase:** arch-check · **Pita:** proof-honesty

**Predikat.** `DiagnosticContext.bare_bool_witness_fields.is_empty()`. Menandai
struct pembuktian atau saksi kategoris yang membawa penanda `Bool` tanpa pemeriksaan
(seperti `has_universal_property: Bool`) alih-alih suku pembuktian yang diverifikasi
kernel.

**Remediasi.** Ganti bidang saksi boolean telanjang dengan suku pembuktian bertipe
yang dapat diperiksa kernel, atau klasifikasikan modul tersebut secara eksplisit
sebagai `verum_kernel::mechanisation_roadmap::MechanisationStatus::SkeletonOnly`.

### AP-044 — MissingNonVacuityWitness {#ap-044}

**Keparahan:** error · **Fase:** arch-check · **Pita:** proof-honesty

**Predikat.** `DiagnosticContext.missing_non_vacuity_witnesses.is_empty()`. Menandai
spesifikasi, prakondisi, atau gerbang verifikasi yang tidak memiliki saksi
ketidak-hampaan yang menunjukkan bahwa premisnya dapat dipenuhi secara bersama.

**Remediasi.** Sediakan model konkret atau saksi keterpenuhan yang menunjukkan bahwa
prakondisi yang dinyatakan mengizinkan setidaknya satu penghuni (*inhabitant*) yang valid.

### AP-045 — UncertifiedBuiltinOrAxiom {#ap-045}

**Keparahan:** error · **Fase:** arch-check · **Pita:** proof-honesty

**Predikat.** `DiagnosticContext.uncertified_builtins_or_axioms.is_empty()`. Menandai
bawaan, intrinsik kernel, atau aksioma kerangka kerja yang diandalkan sebagai otoritas
bukti tanpa verifikasi kernel yang terikat pada pernyataan atau pemutaran ulang.

**Remediasi.** Putar ulang suku pembuktian melalui `verum_kernel::verify_full`,
atau catat dependensi tersebut secara eksplisit sebagai sitasi tak terverifikasi
alih-alih `verum_kernel::intrinsic_dispatch::Evidence::Computed`.

### AP-046 — MissingNegativeControl {#ap-046}

**Keparahan:** error · **Fase:** arch-check · **Pita:** proof-honesty

**Predikat.** `DiagnosticContext.missing_negative_controls.is_empty()`. Menandai
klaim verifikasi, pemeriksa antipola, atau rangkaian pengujian yang tidak memiliki
kontrol negatif semantik yang membuktikan bahwa masukan tidak valid atau hampa ditolak.

**Remediasi.** Pasangkan kontrol positif dengan pengujian contoh penyangkal yang
memfalsifikasi dan menegaskan bahwa pemeriksa menolak masukan yang tidak valid atau hampa.

## 3. Anatomi sebuah antipola {#3-the-anatomy-of-an-anti-pattern}

Setiap entri dalam katalog memiliki struktur yang identik. Setiap pola adalah predikat
tingkat penyempurnaan, dan setiap diagnostik adalah contoh penyangkal terstruktur.

```text
┌─ AP-NNN — nama ──────────────────────────────────────────────────┐
│                                                                   │
│  Keparahan:   error / warning / hint                              │
│  Pita:        core | ontology | mtac | cve-ah | proof-honesty     │
│  Fase:        arch-check | post-arch | bundle                     │
│  Stabil:      ya (terkunci-RFC)                                   │
│                                                                   │
│  Predikat:    forall Shape s, DiagnosticContext ctx.              │
│               P(s, ctx) → cacat                                   │
│                                                                   │
│  Diagnostik:  [summary + human_message + auto_fix_suggestion]     │
│                                                                   │
│  Remediasi:   [resep perbaikan kanonis]                           │
│                                                                   │
│  Kuar (Probe): contoh penyangkal sintetis terkecil Shape + ctx    │
│                                                                   │
└───────────────────────────────────────────────────────────────────┘
```

Tiga properti bersifat penumpu beban (*load-bearing*):

1. **Kode RFC bersifat stabil.** `ATS-V-AP-001` selalu mengidentifikasi
   `CapabilityEscalation`. Perkakas yang mengonsumsi laporan audit dapat mengandalkan
   kode ini sebagai pengidentifikasi permanen.
2. **Predikat dipublikasikan.** Setiap pemeriksaan yang dipanggil oleh
   `check_all_anti_patterns` memetakan ke entri terdaftar dalam
   `verum_kernel::arch_anti_pattern::AntiPatternCode::full_list()`.
3. **Setiap pola memiliki kuar (*probe*) yang dapat dieksekusi.** `verum_kernel::arch_probe`
   memasangkan setiap kode dengan contoh penyangkal yang melanggar (kontrol positif)
   dan garis dasar bersih bawaan (kontrol negatif), sehingga mencegah penghapusan
   pemeriksa secara diam-diam atau pemicuan yang membabi buta.

## 4. Tingkat keparahan {#4-severity-levels}

`Severity` mendefinisikan tiga tingkat diagnostik:

- **Error** — pelanggaran keras yang dilaporkan sebagai galat kompilator/audit.
- **Warning** — diagnostik non-pemblokir yang dimunculkan oleh kompilator dan
  `verum audit`. Digunakan untuk eskalasi mode-lunak (`AP-001`, `AP-034`, `AP-039`,
  `AP-040` ketika `strict: false`) serta pemeriksaan penasihat (`AP-017`, `AP-021`,
  `AP-025`, `AP-028`, `AP-029`, `AP-031`).
- **Hint** — didefinisikan dalam `Severity` untuk saran berprioritas rendah
  (`Error | Warning | Hint`).

Pemilihan tingkat keparahan dikodekan per fungsi `check_*` di
`verum_kernel::arch_anti_pattern`. Empat pemeriksaan (`AP-001`, `AP-034`, `AP-039`,
`AP-040`) meningkat dari `Warning` menjadi `Error` ketika `@arch_module(strict: true)`
diatur. `AP-010` (`CveIncomplete`) juga diklasifikasikan sebagai kewajiban belum
terpenuhi melalui
`verum_kernel::arch_anti_pattern::AntiPatternCode::is_unmet_obligation()`:
kompilasi biasa memunculkannya sebagai peringatan dengan kode stabil yang sama
agar utang bukti yang terutang tidak mengalir ke modul dependen, sementara
`verum arch check --strict` dan `verum audit` memperlakukannya sebagai galat yang
menggagalkan.


## 5. Fase {#5-phases}

Pola terpicu di tiga fase pemeriksaan arsitektural:

- **arch-check** — selama `phase_ats_v`
  (`verum_compiler::pipeline::ats_v_phase`, dipanggil setelah setiap modul diurai
  melalui `on_module_parsed` dan sebelum codegen/eksekusi), cog demi cog.
  Pemeriksaan kapabilitas/CVE inti, pemeriksaan ontologi, pemeriksaan CVE-AH
  lokal, dan pemeriksaan kejujuran bukti aktif di sini.
- **post-arch** — menelusuri registri rekan lintas-cog dan graf dependensi transitif
  (`AP-003`, `AP-005`, `AP-009`, `AP-012`, `AP-018`, `AP-019`, `AP-022`, `AP-023`,
  `AP-024`, `AP-033`, `AP-036`).
- **bundle** — pada waktu audit, ketika `verum audit --bundle` menjalankan masukan
  modal-temporal tingkat proyek (`AP-027` .. `AP-032` melalui bidang
  `verum_kernel::arch_anti_pattern::DiagnosticContext` yakni
  `temporal_samples`, `counterfactual_pairs`,
  `refactorings_without_adjoint`, `claimed_universal_property`, `declared_evolutions`,
  dan `yoneda_observer_diff`).

## 6. Jembatan dan saksi eksplisit (tanpa penekanan diam-diam) {#6-suppressions-and-exceptions}

ATS-V tidak memiliki bendera penekanan global dan tidak memiliki pintu darurat
`@allow(...)`; cacat arsitektural tetap teramati dalam keluaran kompilator dan
audit. Ketika suatu persilangan atau pola struktural memang disengaja, penulis
mendeklarasikan jembatan atau saksi bertipe yang sesuai alih-alih membungkam
diagnostik:

- **Komposisi lintas fondasi** (`AP-005`, `AP-019`, `AP-023`, `AP-026`) —
  deklarasikan jembatan melalui `@framework(bridge_corpus, ...)` atau
  `@arch_corpus(foundation_bridges: [...])`.
- **Pemanggilan lintas tingkat** (`AP-004`) — deklarasikan
  `@bridge_tier(from: Tier.X, to: Tier.Y)` atau cantumkan tingkat yang diizinkan
  dalam `at_tier: Tier.MultiTier([...])`.
- **Rujukan-diri yang disengaja** (`AP-040`) — sediakan `SelfReferenceWitness` di
  dalam `@arch_module(declarations: ShapeDeclarations { ... })`.
- **Adopsi bertahap** — hilangkan `strict: true` saat membawa suatu cog menuju
  kepatuhan agar pemeriksaan yang dieskalasikan secara ketat (`AP-001`, `AP-034`,
  `AP-039`, `AP-040`) memancarkan peringatan alih-alih galat.

## 7. Pertumbuhan katalog {#7-catalog-growth}

Katalog bersifat hanya-tambah (*append-only*):

- Pola baru ditambahkan pada kode RFC berikutnya yang belum terpakai
  (`ATS-V-AP-NNN`).
- Kode yang sudah ada tidak pernah digunakan kembali; menghapus atau menghentikan
  dukungan suatu pola memerlukan siklus penghentian setidaknya dua rilis minor.
- Menambahkan kode memerlukan pembaruan pada
  `verum_kernel::arch_anti_pattern::AntiPatternCode`, fungsi `check_*`-nya, kuarnya
  di `verum_kernel::arch_probe`, `core/architecture/anti_patterns.vr`, serta pengujian
  penyelarasan lintas-sisi `crates/verum_kernel/tests/k_arch_v_alignment.rs` dalam
  perubahan yang sama.

## 8. Gerbang audit {#8-the-audit-gate}

`verum audit --arch-discharges` mengirimkan intrinsik penuntasan-kernel ATS-V,
mengenumerasi
`verum_kernel::arch_anti_pattern::AntiPatternCode::full_list()`, dan menulis
`target/audit-reports/arch-discharges.json`:

```json
{
  "schema_version": 1,
  "kernel_version": "0.1.0",
  "discipline": "ats_v_architectural_type_system",
  "spec": "ats-v spec",
  "load_bearing": true,
  "intrinsics": [
    {
      "intrinsic": "kernel_arch_capability_discipline",
      "description": "Capability discipline (AP-001 + AP-002)",
      "holds": true,
      "reason": "..."
    }
  ],
  "anti_pattern_catalog": {
    "patterns": [
      {
        "code": "ATS-V-AP-001",
        "name": "CapabilityEscalation",
        "docs_url": "https://verum-lang.org/docs/architecture-types/anti-patterns/classical/#ap-001",
        "is_mtac": false,
        "stability": "v1.0"
      }
    ]
  }
}
```

Berikan `--format json` untuk mencetak laporan JSON langsung ke stdout. Perintah
keluar dengan nilai bukan-nol jika ada intrinsik kernel terdaftar yang gagal dikirim.

## 9. Tingkat keparahan bawaan secara ringkas {#9-default-severity-at-a-glance}

Dalam mode `strict: true`, ke-46 fungsi `check_*` pada
`crates/verum_kernel/src/arch_anti_pattern.rs` terbagi sebagai berikut:

| Keparahan | Jumlah | Pola |
|---|---|---|
| Error | 40 | `AP-001`..`AP-010` (core), `AP-011`..`AP-016`, `AP-018`..`AP-020`, `AP-022`..`AP-024`, `AP-026` (ontology), `AP-027`, `AP-030`, `AP-032` (mtac), `AP-033`..`AP-040` (cve-ah), `AP-041`..`AP-046` (proof-honesty) |
| Warning | 6 | `AP-017` (`OrphanCapability`), `AP-021` (`PersistenceMismatch`), `AP-025` (`DeclarationDrift`, kecuali `consumes` AT-5 yang cacat format yang memancarkan `Error`), `AP-028` (`CounterfactualBrittleness`), `AP-029` (`MissedAdjoint`), `AP-031` (`PhantomEvolution`) |
| Hint | 0 | `Severity.Hint` didefinisikan dalam enum; tidak ada satu pun dari 46 pemeriksaan bawaan yang memancarkan `Hint` |

Ketika `strict: false`, empat galat mode ketat (`AP-001`, `AP-034`, `AP-039`,
`AP-040`) melunak menjadi `Warning`, dan `AP-010` (`CveIncomplete`) hanya aktif
ketika `lifecycle` bernilai `Lifecycle.Theorem(...)` (melalui pemeriksaan penutupan
AT-2).

## 10. Permukaan sisi-Verum {#10-verum-side-surface}

Katalog 46-pola diekspos di sisi-Verum sebagai tipe jumlah kelas satu dalam
`core.architecture.anti_patterns`:

```verum
public type AntiPatternCode is
    | CapabilityEscalation       // AP-001
    | CapabilityLeak             // AP-002
    // ... 43 varian lainnya
    | MissingNegativeControl;    // AP-046

public fn anti_pattern_code_str(c: AntiPatternCode) -> Text;      // "ATS-V-AP-NNN"
public fn anti_pattern_name(c: AntiPatternCode) -> Text;          // "PascalCase"
public fn anti_pattern_full_roster() -> List<AntiPatternCode>;    // seluruh 46
public fn anti_pattern_roster_size_invariant() -> Bool;           // pin: == 46
public fn anti_pattern_is_proof_honesty(c: AntiPatternCode) -> Bool;
```

Cog Verum dapat mengiterasi `anti_pattern_full_roster()` untuk membangun penelusuran
waktu jalan. Ukuran daftar dikunci oleh
`crates/verum_kernel/tests/k_arch_v_alignment.rs`
(`pin_anti_pattern_code_count_canonical`) dan oleh kuar eksekutabel di
`verum_kernel::arch_probe` (`every_roster_code_has_a_probe` menolak entri daftar
apa pun yang tidak dapat difalsifikasi).

Tipe pendamping:

```verum
public type Severity is | Error | Warning | Hint;
public fn severity_tag(s: Severity) -> Text;

public type AntiPatternViolation is {
    code: AntiPatternCode,
    severity: Severity,
    summary: Text,
    human_message: Text,
    auto_fix_suggestion: Maybe<Text>,
};

public type DiagnosticContext is {
    cog_name: Text,
    parent_module: Maybe<Text>,
};

public fn diagnostic_context_default() -> DiagnosticContext;
```

`AntiPatternViolation` membawa muatan dua audiens — baik penjelasan yang dapat dibaca
manusia maupun kode RFC yang dapat dibaca mesin — yang dimunculkan oleh fase ATS-V
sebagai diagnostik kompilator terstruktur.

## 11. Status implementasi {#11-implementation-status}

Setiap kode dalam daftar kanonis 46-pola memiliki implementasi `pub fn check_*` yang
sesuai dalam `crates/verum_kernel/src/arch_anti_pattern.rs`:

| Kode AP | Fungsi pemeriksa | Pita |
|---|---|---|
| AP-001 | `check_capability_escalation` | core |
| AP-002 | `check_capability_leak` | core |
| AP-003 | `check_dependency_cycle` | core |
| AP-004 | `check_tier_mixing` | core |
| AP-005 | `check_foundation_drift` | core |
| AP-006 | `check_register_mixing` | core |
| AP-007 | `check_tx_straddling` | core |
| AP-008 | `check_resource_straddling` | core |
| AP-009 | `check_lifecycle_regression` | core |
| AP-010 | `check_cve_incomplete` | core |
| AP-011 | `check_stratum_admissible` | ontology |
| AP-012 | `check_invariant_violation` | ontology |
| AP-013 | `check_dangling_message_type` | ontology |
| AP-014 | `check_unauthenticated_crossing` | ontology |
| AP-015 | `check_deterministic_violation` | ontology |
| AP-016 | `check_capability_duplication` | ontology |
| AP-017 | `check_orphan_capability` | ontology |
| AP-018 | `check_missing_handoff` | ontology |
| AP-019 | `check_foundation_downgrade` | ontology |
| AP-020 | `check_time_bound_leakage` | ontology |
| AP-021 | `check_persistence_mismatch` | ontology |
| AP-022 | `check_capability_laundering` | ontology |
| AP-023 | `check_foundation_forgery` | ontology |
| AP-024 | `check_transitive_lifecycle_regression` | ontology |
| AP-025 | `check_declaration_drift` | ontology |
| AP-026 | `check_foundation_content_mismatch` | ontology |
| AP-027 | `check_temporal_inconsistency` | mtac |
| AP-028 | `check_counterfactual_brittleness` | mtac |
| AP-029 | `check_missed_adjoint` | mtac |
| AP-030 | `check_universal_property_violation` | mtac |
| AP-031 | `check_phantom_evolution` | mtac |
| AP-032 | `check_yoneda_inequivalent_refactor` | mtac |
| AP-033 | `check_retracted_citation_use` | cve-ah |
| AP-034 | `check_hypothesis_without_maturation_plan` | cve-ah |
| AP-035 | `check_interpretation_in_mature_corpus` | cve-ah |
| AP-036 | `check_observer_impersonation` | cve-ah |
| AP-037 | `check_boundless_audit` | cve-ah |
| AP-038 | `check_implicit_substrate` | cve-ah |
| AP-039 | `check_anchoring_overextension` | cve-ah |
| AP-040 | `check_self_reference_without_operator` | cve-ah |
| AP-041 | `check_vacuous_contract` | proof-honesty |
| AP-042 | `check_silent_admit_leak` | proof-honesty |
| AP-043 | `check_bare_bool_witness_field` | proof-honesty |
| AP-044 | `check_missing_non_vacuity_witness` | proof-honesty |
| AP-045 | `check_uncertified_builtin_or_axiom` | proof-honesty |
| AP-046 | `check_missing_negative_control` | proof-honesty |

Setiap pemeriksaan mengembalikan `Option<AntiPatternViolation>` — `None` berarti
predikat terpenuhi (tidak ada pelanggaran), dan `Some(v)` membawa diagnostik
terstruktur. `check_all_anti_patterns` menjalankan semua 46 pemeriksa ditambah empat
pemeriksaan penutupan-adversarial serta mengagregasi pelanggaran. Pengujian
penyelarasan
`crates/verum_kernel/tests/k_arch_v_alignment.rs::pin_all_canonical_codes_have_check_function`
memverifikasi bahwa setiap varian dalam `AntiPatternCode` memiliki implementasi
`pub fn check_*` yang bersesuaian.

## 12. Cara sebuah pola dituntaskan {#12-how-a-pattern-is-discharged}

Sitasi `@kernel_discharge("kernel_arch_…")` memanggil kuar kernel untuk pola tersebut
dalam `verum_kernel::arch_probe`. Kernel mengeksekusi contoh penyangkal kanonis pola
tersebut terhadap penggerak langsung `check_all_anti_patterns` dengan kedua kontrol:

- contoh penyangkal yang melanggar harus dilaporkan dengan kode pola tersebut, sehingga
  pemeriksaan yang terhapus, tidak tersambung, atau hampa akan gagal (`CheckerSilent`);
- garis dasar bersih
  (`verum_kernel::arch::Shape::default_for_unannotated()` dengan
  `verum_kernel::arch_anti_pattern::DiagnosticContext` kosong) harus tetap
  senyap, sehingga pemeriksaan yang membabi buta akan gagal (`CheckerIndiscriminate`).

Dengan demikian ke-46 pola tersebut merupakan kuar diagnostik yang dapat difalsifikasi
secara terpisah. Putusan membedakan pemeriksaan diagnostik *terkomputasi* dari
pemutaran ulang bukti formal — lihat
[kejujuran bukti](/id/docs/verification/proof-honesty#evidence-not-just-a-count)
untuk cara jenis bukti dicatat dan diaudit.

### Aksioma penutupan adversarial {#adversarial-closure-axioms}

Di luar ke-46 pola deklaratif, `core.architecture.anti_patterns` mendeklarasikan
aksioma penutupan-kernel yang menutup vektor serangan yang diketahui terhadap
permukaan deklaratif:

- `kernel_arch_capability_ontology_check` (AT-1) — validasi registri untuk
  `Capability.CustomCapability(Text)` (`core/architecture/types.vr`).
- `kernel_arch_theorem_cve_required` (AT-2) — `Lifecycle.Theorem(...)` memerlukan
  penutupan-CVE lengkap terlepas dari `strict`.
- `kernel_arch_yoneda_canonical_roster_complete` (AT-3) — putusan ekuivalensi Yoneda
  harus mencakup kelima pengamat kanonis.
- `kernel_arch_consumes_format_check` (AT-5) — entri `consumes` harus cocok dengan
  `<resource>/<positive_int> <unit>`.

Pita higienitas-artikulasi CVE (`AP-033` .. `AP-040`) mengekspos titik akhir
penuntasan individual: `kernel_arch_retracted_citation_check`,
`kernel_arch_hypothesis_plan_check`,
`kernel_arch_interpretation_in_mature_check`,
`kernel_arch_observer_impersonation_check`,
`kernel_arch_boundless_audit_check`,
`kernel_arch_implicit_substrate_check`,
`kernel_arch_anchoring_overextension_check`, dan
`kernel_arch_self_reference_check`.

Lihat [pemodelan ancaman adversarial](../red-team.md) untuk analisis vektor serangan.

## 13. Referensi silang {#13-cross-references}

- [Inti kapabilitas / komposisi (AP-001 .. AP-010)](./classical.md)
- [Ontologi batas / siklus hidup / kapabilitas + higienitas-artikulasi CVE (AP-011 .. AP-026 + AP-033 .. AP-040)](./articulation.md)
- [Antipola modal-temporal (AP-027 .. AP-032)](./mtac.md)
- [Indeks pola lengkap (AP-001 .. AP-046)](./coherence.md)
- [Audit kejujuran bukti](../../verification/proof-honesty.md) — audit badan-pembuktian
  sintaktis dan klasifikasi bukti.
- [Protokol audit](../audit-protocol.md) — menjalankan gerbang.
- [Pemodelan ancaman adversarial](../red-team.md) — vektor serangan dan aksioma
  penutupannya.
- [Permukaan operasionalisasi](../operationalisation.md) — katalog pembantu data murni
  termasuk permukaan antipola yang dapat dienumerasi.
- [Pengujian pin lintas-sisi](../cross-side-pin.md) — disiplin penyelarasan kernel ↔
  Verum yang mengunci daftar 46-pola.
- [Tiga sumbu ortogonal](../orthogonality.md) — mengapa `AP-001` menangkap kelas
  cacat yang berbeda dari sistem properti komputasional.
