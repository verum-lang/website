---
sidebar_position: 9
title: "Shape — pembawa agregat"
description: "Rekaman Shape: agregat dari setiap primitif arsitektural yang dideklarasikan oleh sebuah cog. Membaca dan menulis shape melalui @arch_module."
slug: "/id/docs/architecture-types/primitives/shape"
locale: "id"
canonicalId: "architecture-types/primitives/shape"
canonicalSha256: "e7692aa3c7b09818"
---

# Shape — pembawa agregat {#shape-aggregate-carrier}

Sebuah **Shape** dalam ATS-V adalah pembawa agregat — rekaman 13-bidang
yang menampung *setiap* primitif arsitektural yang dideklarasikan oleh
sebuah cog, dikemas sebagai satu nilai bertipe. Shape adalah apa yang
dibaca oleh pemeriksa tipe arsitektural, apa yang dikonsumsi oleh gerbang
audit, dan apa yang dinalar oleh aljabar komposisi proyek.

Jika Anda hanya membaca satu pendalaman ATS-V, inilah dokumen yang
melengkapi semuanya — ia mengikat setiap primitif menjadi satu kesatuan.

## 1. Rekaman Shape {#1-the-shape-record}

Pembawa di pustaka standar adalah `core.architecture.types.ModuleShape`.
Kompilator menggunakan `verum_kernel::arch::Shape`. Keduanya mempertahankan
keberadaan bidang kapabilitas secara terpisah dari daftar kapabilitas
yang disimpan dan membawa seluruh 13 bidang secara serempak:

| Bidang | Tipe | Apa yang dibawanya |
|--------|------|--------------------|
| `exposes` | `List<Capability>` | Kapabilitas yang ditawarkan kepada komponen lain |
| `requires` | `List<Capability>` | Kapabilitas wajib yang dibatasi terhadap inferensi penggunaan badan |
| `capability_fields` | `CapabilityFieldPresence` | Apakah `requires` dan `exposes` ditulis, termasuk daftar kosong |
| `preserves` | `List<BoundaryInvariant>` | Invarian batas yang dideklarasikan dipatuhi oleh cog |
| `consumes` | `List<Text>` | Entri pengeluaran sumber daya terikat (`<resource>/<positive_int> <unit>`) |
| `at_tier` | `Tier` | Penempatan eksekusi |
| `foundation` | `Foundation` | Profil meta-teoretis |
| `stratum` | `MsfsStratum` | Stratum keterterimaan logis |
| `cve_closure` | `CveClosure` | Tripel pelepasan (discharge) C / V / E |
| `lifecycle` | `Lifecycle` | Status pematangan 7 simbol CVE |
| `composes_with` | `List<Text>` | Nama cog rekan komposisi keluar |
| `strict` | `Bool` | Apakah aturan penguraian dan anti-pola mode tegas berlaku |
| `declarations` | `Maybe<ShapeDeclarations>` | Deklarasi CVE opsional (`purpose`, `substrate`, `anchoring`, `e_sense`, `self_reference`) |

Primitif kedelapan ATS-V — *Boundary* (`core.architecture.types.Boundary`) —
memasangkan `preserves` pada `ModuleShape` dengan tipe pesan cog
(`messages_in`, `messages_out`), `capability_handoff`, `wire_encoding`,
dan `physical_layer`.

## 2. Tripel CveClosure {#2-the-cveclosure-triple}

`ModuleShape.cve_closure` merangkum sitasi pelepasan sumbu-CVE cog
sebagai sebuah rekaman:

```verum
public type CveClosure is {
    constructive:        Maybe<Text>,
    verifiable_strategy: Maybe<VerifyStrategy>,
    executable:          Maybe<Text>,
};
```

Tiga bidang, masing-masing bertipe `Maybe`:

- **`constructive`** — `Maybe.Some(path)` yang menamai fungsi atau
  konstruktor yang menghasilkan saksi konstruktif; `Maybe.None` jika
  tidak ada.
- **`verifiable_strategy`** — `Maybe.Some(strategy)` yang memilih salah satu
  dari sembilan jenjang `VerifyStrategy` terurut (`Runtime`, `Static`, `Fast`,
  `Formal`, `Proof`, `Thorough`, `Reliable`, `Certified`, `Synthesize`)
  dari
  [tangga verifikasi](../../verification/gradual-verification.md);
  `Maybe.None` jika tidak ada.
- **`executable`** — `Maybe.Some(entry_or_command)` yang menamai titik
  masuk yang dapat dieksekusi atau perintah build/audit; `Maybe.None`
  jika tidak ada.

Di dalam `@arch_module(...)`, `verum_kernel::arch_parse::parse_arch_module`
menerima baik ejaan rekaman `cve_closure: CveClosure { ... }` maupun
tiga bidang datar `cve_closure_C`, `cve_closure_V_strategy`, dan
`cve_closure_E`. Pembantu `cve_closure_degree(cve) -> Int` (0..=3) dan
`cve_closure_is_fully_closed(cve) -> Bool` memeriksa tripel tersebut secara
langsung. Hilangnya sumbu apa pun dalam mode `strict: true` atau pada cog
`Lifecycle.Theorem(...)` memicu [`AP-010 CveIncomplete`](../anti-patterns/classical.md#ap-010).

## 3. Flag strict {#3-the-strict-flag}

`ModuleShape.strict: Bool` mengontrol penegakan arsitektural yang ketat.
Nilai bawaan: `false`.

Dalam mode `strict: true`:

- **Penutupan CVE waktu urai (parse-time)**: `parse_arch_module` mewajibkan
  ketiga bidang penutupan CVE (`cve_closure_C`, `cve_closure_V_strategy`,
  `cve_closure_E`, atau `cve_closure: CveClosure { ... }` yang lengkap);
  menghilangkan salah satunya memunculkan `ArchParseError.MissingRequired`.
- **Status transisional terlarang**: `Lifecycle.Interpretation`
  ditolak melalui
  [`AP-035 InterpretationInMatureCorpus`](../anti-patterns/articulation.md#ap-035).
- **Deklarasi CVE wajib**: menghilangkan `declarations.purpose`
  memicu [`AP-037 BoundlessAudit`](../anti-patterns/articulation.md#ap-037);
  untuk `Lifecycle.Theorem(...)`, menghilangkan `declarations.substrate`
  memicu [`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038).
- **Promosi keparahan**: empat pemeriksaan yang memancarkan `Warning` dalam
  mode lunak — `AP-001 CapabilityEscalation`, `AP-034 HypothesisWithoutMaturationPlan`,
  `AP-039 AnchoringOverextension`, dan `AP-040 SelfReferenceWithoutOperator` —
  dinaikkan menjadi `Error`.

`strict: true` adalah pengaturan yang direkomendasikan untuk cog produksi
yang matang; basis kode dapat mengaktifkannya secara bertahap satu cog
dalam satu waktu.

## 4. Atribut `@arch_module(...)` — permukaan lengkap {#4-the-archmodule-attribute-full-surface}

```verum
@arch_module(
    foundation:    Foundation.ZfcTwoInacc,
    stratum:       MsfsStratum.LFnd,
    lifecycle:     Lifecycle.Theorem("v3.2"),
    at_tier:       Tier.Aot,
    exposes:       [
        Capability.Write(ResourceTag.Database("settlement")),
    ],
    requires:      [
        Capability.Read(ResourceTag.Database("ledger")),
        Capability.Write(ResourceTag.Database("settlement")),
        Capability.Network(NetProtocol.Grpc, NetDirection.Outbound),
        Capability.Read(ResourceTag.Logger),
    ],
    preserves:     [
        BoundaryInvariant.AllOrNothing,
        BoundaryInvariant.AuthenticatedFirst,
        BoundaryInvariant.BackpressureHonoured,
    ],
    consumes:      ["randomness/16 bytes"],
    composes_with: ["payment.fraud", "payment.audit"],
    cve_closure:   CveClosure {
        constructive:        Maybe.Some("payment.settlement.settle"),
        verifiable_strategy: Maybe.Some(VerifyStrategy.Certified),
        executable:          Maybe.Some("verum build"),
    },
    declarations:  ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role:  "Payment settlement ledger commit and fraud-check coordinator",
            k_min: CveThresholdK.FullWitness,
            v_min: CveThresholdV.FullFormalProof,
            e_min: CveThresholdE.StructurallyReady,
        }),
        substrate:      Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
        anchoring:      Maybe.Some(FormalAnchoring.CurryHowardLawvere),
        e_sense:        Maybe.Some(ExecutabilitySense.StructuralReadiness),
        self_reference: Maybe.None,
    },
    strict:        true,
)
module payment.settlement;
```

Dalam mode lunak, setiap bidang bersifat opsional dan jatuh kembali ke
`shape_default_for_unannotated()` (kernel `verum_kernel::arch::Shape::default_for_unannotated()`):

| Bidang | Nilai bawaan |
|--------|--------------|
| `foundation` | `Foundation.ZfcTwoInacc` |
| `stratum` | `MsfsStratum.LFnd` |
| `lifecycle` | `Lifecycle.Plan("unspecified")` |
| `at_tier` | `Tier.MultiTier([Tier.Interp, Tier.Aot])` |
| `exposes` | Batasan dihilangkan (`capability_fields.exposes == false`); daftar tersimpan `[]` |
| `requires` | Batasan dihilangkan (`capability_fields.requires == false`); daftar tersimpan `[]` |
| `preserves` | `[]` |
| `consumes` | `[]` |
| `composes_with` | `[]` (tidak ada rekan komposisi keluar yang dideklarasikan) |
| `cve_closure` | semuanya `Maybe.None` |
| `strict` | `false` |
| `declarations` | `Maybe.None` |

`core.architecture.parse.arch_module_canonical_fields()` mengunci 13 nama
bidang atribut dasar (`exposes`, `requires`, `preserves`, `consumes`,
`at_tier`, `foundation`, `stratum`, `lifecycle`, `cve_closure_C`,
`cve_closure_V_strategy`, `cve_closure_E`, `composes_with`, `strict`),
dan `parse_arch_module` juga menerima bidang rekaman `cve_closure` dan
`declarations`. Mengulang nama bidang atau melampirkan dua atribut
`@arch_module` pada satu batas modul gagal dalam `parse_arch_module`
dengan `ArchParseError.DuplicateDeclaration` (galat pengurai sisi kernel).

Pengurai mempertahankan apakah masing-masing bidang kapabilitas hadir.
`requires: []` yang eksplisit membatasi kapabilitas wajib pada himpunan
kosong; menghilangkan bidang tersebut tidak membuat klaim semacam itu.
`exposes` memiliki flag keberadaannya sendiri. Pembawa `ModuleShape` Verum
mempertahankan kedua flag dalam `capability_fields`; daftar hasil inferensi
tidak menjadi intensi yang ditulis.

Cog tanpa `@arch_module(...)` lulus pemeriksaan arsitektural secara hampa
(vacuously), dan `verum audit --arch-coverage` melaporkannya sebagai
kesenjangan cakupan anotasi.

## 5. Bagaimana Shape diperiksa {#5-how-the-shape-is-checked}

Fase ATS-V (`crates/verum_compiler/src/pipeline/ats_v_phase.rs` yang
memanggil `verum_kernel::arch_phase::run_arch_phase_one_with`)
memverifikasi Shape terhadap badan cog dan registri rekan dalam lima tahap:

1. **Penguraian atribut.** `parse_arch_module` memvalidasi setiap nama
   bidang (`UnknownField` dengan petunjuk ejaan), bentuk nilai
   (`InvalidValue`), ejaan varian (`UnknownVariant`), keunikan
   (`DuplicateDeclaration`), dan keberadaan CVE mode tegas
   (`MissingRequired`).
2. **Badan-terhadap-Shape.** Inferensi kapabilitas transitif berbasis baris
   membandingkan kapabilitas badan hasil inferensi terhadap batasan
   `requires` yang ditulis secara eksplisit (`AP-001 CapabilityEscalation`).
   `requires` yang dihilangkan tetap tidak dibatasi; `exposes` mendeskripsikan
   permukaan yang ditawarkan dan tidak pernah memperluas izin badan.
   Panggilan yang belum terselesaikan tetap terlihat alih-alih ditebak.
   AT-5 memvalidasi format `consumes` (`<resource>/<positive_int> <unit>`
   dengan `unit ∈ {bytes, ops, ms, ns}`, jika tidak `AP-025 DeclarationDrift`),
   dan pengumpul kejujuran bukti memeriksa `AP-041`..`AP-046`.
3. **Pemeriksaan rekan & transitif lintas-cog.** Rekan `composes_with` yang
   terselesaikan dan registri shape sesi menyuplai `AP-004` (pencampuran
   tingkat), `AP-005` / `AP-019` (kompatibilitas fondasi langsung dan
   transitif), `AP-009` / `AP-024` (pengurutan siklus hidup langsung dan
   transitif), `AP-026` (konstruk badan fondasi asing di `phase_ats_v`),
   dan `AP-033` (sitasi yang ditarik kembali). Deteksi siklus (`AP-003`)
   berjalan di `verum audit --arch-corpus` atas sisi `mount` yang
   terselesaikan (belum dihubungkan ke `phase_ats_v`).
4. **Penutupan CVE & higienitas artikulasi.** `AP-010` memeriksa kelengkapan
   penutupan CVE (tanpa syarat untuk `Lifecycle.Theorem`, dan untuk semua
   cog `strict: true`); di `phase_ats_v`, `AP-034` (saat ini aktif pada
   setiap `Lifecycle.Hypothesis` karena `@plan` belum terhubung), `AP-035`
   (`strict: true`), `AP-037` (`Purpose`), dan `AP-038`
   (`CognitiveSubstrate`) berjalan langsung, sedangkan `AP-036`
   (`observer_role_register_mismatches`), `AP-039` (fondasi non-CHL),
   dan `AP-040` (`self_module_path`) berada di
   `verum_kernel::arch_anti_pattern` dan belum diisi oleh `phase_ats_v`.
5. **Stratum & kejujuran bukti.** `AP-011` menolak `MsfsStratum.LAbs`,
   dan `AP-041`..`AP-046` menolak kontrak hampa, `admit` diam-diam, saksi
   `Bool` telanjang, saksi non-kehampaan yang hilang, aksioma tak tersertifikasi,
   dan kontrol negatif yang hilang.

Setiap pelanggaran membawa kode RFC `ATS-V-AP-NNN` yang stabil, pesan bagi
manusia, dan saran perbaikan.

## 6. Membaca Shape proyek {#6-reading-a-project-s-shapes}

Empat permukaan CLI memeriksa Shape di seluruh berkas individual maupun
keseluruhan korpus:

- **`verum arch query --at FILE [--json]`** — mencetak baris kapabilitas
  hasil inferensi, kunci `requires` yang ditulis, `exposes`, eskalasi,
  hak mati (`dead_rights`), dan panggilan lokal yang belum terselesaikan.
- **`verum arch check FILE [--strict] [--format json]`** — menjalankan
  fase ATS-V pada berkas `.vr`.
- **`verum audit --arch-coverage`** — melaporkan kepadatan adopsi
  `@arch_module(...)` di seluruh berkas `.vr` ke
  `target/audit-reports/arch-coverage.json`.
- **`verum audit --arch-corpus [--format json]`** — menelusuri setiap
  cog beranotasi, menjalankan analisis lintas-cog, dan menulis
  `target/audit-reports/arch-corpus.json`:

```text
$ verum audit --arch-corpus

ATS-V whole-corpus cross-cog architectural analysis
─────────────────────────────────────────────────────
  N annotated cogs walked; 0 cross-cog violations.

  Cog                                       Foundation      Stratum   Mounts   Violations
  ────────────────────────────────────────  ──────────────  ────────  ───────  ──────────
  payment.settlement                        zfc_two_inacc   l_fnd     3        0
  payment.fraud                             zfc_two_inacc   l_fnd     1        0
  ...

✓ ATS-V whole-corpus analysis: 0 anti-pattern violations across N cogs.

Report: target/audit-reports/arch-corpus.json
```

## 7. Akses terprogram {#7-programmatic-access}

Kedua sisi mengekspos pengakses (accessor) yang selaras (dikunci oleh
[`cross-side-pin`](../cross-side-pin.md)):

**Sisi kernel (`verum_kernel::arch::Shape`):**

- `Shape::default_for_unannotated()` — membangun shape dasar yang tidak
  dianotasi.
- `shape.required_capability_constraint() -> Maybe<&[Capability]>` —
  `Some(&[])` ketika `requires: []` ditulis secara eksplisit; `None`
  ketika dihilangkan.
- `shape.exposed_capability_constraint() -> Maybe<&[Capability]>` —
  batasan `exposes` yang ditulis (tidak pernah memberikan izin penggunaan
  badan).
- `shape.lifecycle.meta()`, `.cve_glyph()`, `.tag()`, `.rank()`,
  `.is_mature_corpus_forbidden()` — proyeksi siklus hidup.

**Sisi Verum (`core.architecture.types`):**

- `shape_default_for_unannotated() -> ModuleShape`
- `lifecycle_tag`, `lifecycle_cve_glyph`, `lifecycle_rank`,
  `lifecycle_is_mature_corpus_forbidden`
- `cve_closure_degree`, `cve_closure_is_fully_closed`
- `capability_tag`, `foundation_tag`, `stratum_tag`, `tier_tag`

Perkakas yang mengonsumsi laporan audit sebaiknya menggunakan pengakses
ini daripada menurunkan ulang string tag atau peringkat.

## 8. Penghapusan Shape dan inspeksi manifes AOT {#8-shape-erasure-and-aot-manifest-inspection}

`ModuleShape` diperiksa secara statis pada waktu kompilasi — **tidak ada
representasi waktu jalan per-panggilan** dan nol overhead pengiriman waktu
jalan pada pemanggilan fungsi.

Untuk audit rantai pasok tanpa berkas sumber, generator kode AOT
(`verum_codegen`) menyematkan manifes JSON baca-saja
`VERUM_SHAPE_MANIFEST_v1` (`schema_version`, `tool_version`, modul yang
dikunci, dan permukaan kapabilitas hasil inferensi) di bagian khusus
biner AOT yang dikompilasi. Periksa biner AOT yang telah dikompilasi
secara langsung dengan:

```bash
verum inspect ./target/release/my_app
verum inspect ./target/release/my_app --json
```

Hal ini memungkinkan auditor memverifikasi apa yang dideklarasikan oleh
suatu artefak terkompilasi dan kapabilitas apa yang diinferensikan darinya
tanpa memerlukan berkas `.vr` asli, sambil menambahkan nol overhead
eksekusi per-panggilan.

## 9. Referensi silang {#9-cross-references}

- [Capability](./capability.md) · [Boundary](./boundary.md) ·
  [Composition](./composition.md) · [Lifecycle](./lifecycle.md) ·
  [Foundation](./foundation.md) · [Tier](./tier.md) ·
  [Stratum](./stratum.md) — ketujuh primitif bertipe yang diagregasikan
  oleh Shape.
- [Primitif CVE](./cve.md) — `ShapeDeclarations` dan `CveClosure`.
- [Primitif Corpus](./corpus.md) — invarian lintas-cog atas Shape.
- [Ikhtisar CVE](../cve/overview.md) — kerangka dasar dari tripel
  CveClosure.
- [Ikhtisar anti-pola](../anti-patterns/overview.md) — 46 pola
  (`AP-001`..`AP-046`) yang mengonsumsi Shape.
- [Protokol audit](../audit-protocol.md) — pelaksana gerbang.
- [Tiga sumbu ortogonal](../orthogonality.md) — kapabilitas vs
  properti vs konteks.
