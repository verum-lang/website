---
sidebar_position: 9
title: "Menara refleksi — diagnostik struktural"
description: "Memeriksa jejak semesta yang dideklarasikan dan sampel refleksi hingga dengan verum audit --reflection-tower tanpa menganggapnya sebagai bukti matematis yang telah diperiksa."
slug: "/id/docs/verification/reflection-tower"
locale: "id"
canonicalId: "verification/reflection-tower"
canonicalSha256: "24117f73cd4c686f"
---

# Menara refleksi {#reflection-tower}

`verum audit --reflection-tower` memeriksa jejak aturan kernel yang
dideklarasikan, empat deskriptor tahap refleksi bernama, dan sampel skalar
hingga di atas indeks semesta. Perintah ini **tidak** memutar ulang bukti
konsistensi, stabilisasi meta-klasifikasi, batas kardinal, ataupun stratum
absolut yang kosong. Nilai `proof_status`-nya selalu `structural_only` dan
`load_bearing` selalu `false`, bahkan ketika setiap diagnostik struktural
yang diamati terpenuhi.

:::caution{title="Selalu keluar dengan kode bukan nol sebagai gerbang bukti"}
Karena tidak ada teorema matematis yang diputar ulang oleh audit ini,
`verum audit --reflection-tower` keluar dengan status `1` setelah menulis
`target/audit-reports/reflection-tower.json`. Diagnostik struktural yang
positif tidak dapat mengubah laporan `structural_only` menjadi gerbang
bukti yang lolos.
:::

Pembedaan ini menentukan cara menggunakan laporan tersebut. Laporan ini
mengungkapkan penyimpangan metadata, pelanggaran batas atas jejak
(*footprint ceiling*), serta regresi pada perhitungan skalar tersampel.
Ia tidak dapat menetapkan teorema universal dari himpunan indeks hingga,
mengubah sitasi bibliografi menjadi bukti, atau menghindari teorema
ketidaklengkapan Gödel.

## Mulai cepat {#quick-start}

Modelkan penelusuran stabilitas titik tetap terbatas yang dilacak di seluruh tahap menara refleksi:

```verum
/// Fixed-point iteration modeling the bounded stability walk reported by the reflection tower.
fn step_toward_cap(level: Int, cap: Int) -> Int {
    if level < cap { level + 1 } else { cap }
}

fn main() {
    let mut stage = 0;
    let mut steps = 0;
    while stage < 4 {
        stage = step_toward_cap(stage, 4);
        steps = steps + 1;
    }
    assert_eq(stage, 4);
    assert_eq(steps, 4);
    print(f"reflection-tower stabilized at stage {stage} in {steps} steps");
}
```

## Pemanggilan perintah {#command-invocation}

```bash
# Tabel diagnostik yang dapat dibaca manusia (juga menulis laporan JSON)
verum audit --reflection-tower

# JSON skema v4 yang dapat dibaca mesin di stdout (juga menulis laporan JSON)
verum audit --reflection-tower --format json
```

Kedua mode menulis *payload* JSON `schema_version: 4` lengkap ke
`target/audit-reports/reflection-tower.json` relatif terhadap direktori
manifes proyek, memancarkan laporan terformatnya di stdout, lalu keluar
dengan kode bukan nol disertai diagnostik yang menunjuk ke jalur laporan
tersebut.

## Apa yang dijelaskan oleh keempat tahap {#what-the-four-stages-describe}

`verum_kernel::reflection_tower::ReflectionStage` mempertahankan empat
deskriptor tahap bernama dalam urutan kanonis, masing-masing dipasangkan
dengan tag historis `MsfsCitation` dan jalur korpus:

| Konstruktor | Nama tahap | Tag tahap | Tag sitasi | Data struktural yang diperiksa | Apa yang tidak ditetapkan |
|---|---|---|---|---|---|
| `Base` | `REF^0` | `ref_0_base` | `base_footprint` | Aksioma ZFC per-aturan yang dideklarasikan dan jejak kardinal tak terjangkau (`kernel_meta_soundness_holds()`). | Bahwa aturan kernel dapat diturunkan atau sah secara semantik dari asumsi-asumsi tersebut. |
| `StableUnderUniverseAscent` | `REF^≥1` | `ref_geq_1_stable` | `msfs_theorem_9_6_meta_stabilisation` | Menggunakan ulang bendera jejak dasar bersama deskriptor indeks tersampel (`k ∈ {0, 1, 2, 3, 7, 42}`) dan penelusuran stabilitas hingga (`k ∈ 0..=10`). | Stabilisasi pada setiap indeks semesta atau ekuivalensi kategoris dari teori-teori yang mendasarinya. |
| `BoundedByOneInaccessible` | `REF^ω` | `ref_omega_bounded` | `msfs_theorem_8_2_reflective_tower_boundedness` | Membandingkan `max_inaccessible_required()` di seluruh registri 7-aturan dengan batas atas terkonfigurasi (`<= 3`). | Teorema konsistensi relatif untuk keseluruhan menara reflektif. |
| `AbsoluteBoundaryEmpty` | `REF^Abs` | `ref_abs_empty` | `msfs_theorem_5_1_afnt_alpha` | Mencatat bendera batas konstan model (`true`) dan jalur sitasi historis. | Ketidakberadaan objek matematis yang memenuhi pernyataan sumber. |

Nama API historis seperti `ConstructiveMetaStabilisationWitness`,
`ConstructiveDischarge`, dan bidang yang mengandung `discharge` tetap
dipertahankan demi kompatibilitas konsumen. Nilai Boolean-nya adalah
observasi skalar, bukan penghuni (*inhabitants*) dari proposisi yang dinamai
oleh model. Bidang otoritatif `proof_status: "structural_only"` dan
`discharges: false` menyertainya secara eksplisit pada setiap entri tahap
dan sampel.

## Indeks tersampel dan penelusuran stabilitas hingga {#sampled-indices-and-finite-stability-walk}

Saat `build_tower_report()` membangun `ReflectionTowerReport`, ia
mengevaluasi `discharge_at_universe_index(k)` pada enam indeks semesta
yang dapat direproduksi: `k ∈ {0, 1, 2, 3, 7, 42}`.

Untuk setiap indeks tersampel `k`:

1. `synthesize_witness(k)` membangun `ConstructiveMetaStabilisationWitness`
   dengan `a_m_cls_is_meta_cls_holds = base_discharges()`,
   `b_pi_inf_inf_plus_1_equivalent = (k >= 1)`, dan
   `b_universe_ascent_with_theory_idempotence = (k >= 1)`.
2. `dispatch_intrinsic` mengevaluasi dua diagnostik skalar:
   `kernel_truncate_to_level(k, 0)` dan
   `kernel_straightening_equivalence(k)`.
3. Untuk `k = 0`, `diagnostic_holds` bernilai sama dengan `base_discharges()`.
   Untuk `k >= 1`, `diagnostic_holds` mensyaratkan bendera saksi dan kedua
   keputusan intrinsik tersebut terpenuhi.

Secara paralel, `walk_stability_up_to(10)` membandingkan indeks `k = 1..=10`
terhadap deskriptor `k = 1` untuk memeriksa apakah bendera skalar tetap
invarian sepanjang interval hingga tersebut.

## Sub-blok `base_footprint` yang disematkan {#embedded-basefootprint-sub-block}

Laporan JSON menyematkan jejak `KernelRuleId` 7-aturan yang dideklarasikan
dari `verum_kernel::zfc_self_recognition` di bawah `base_footprint`:

| Aturan (`KernelRuleId`) | Aksioma ZFC yang dideklarasikan | Kardinal tak terjangkau yang dideklarasikan |
|---|---|---|
| `K-Refine` | Separation, Replacement, Foundation | — |
| `K-Univ` | Replacement, Pairing, Union, PowerSet | `κ_1`, `κ_2` |
| `K-Pos` | Foundation, Separation | — |
| `K-Norm` | Foundation, Replacement, Separation | `κ_1` |
| `K-FwAx` | Pairing, Union, Separation | — |
| `K-Adj-Unit` | Replacement, Pairing, Union | `κ_1` |
| `K-Adj-Counit` | Replacement, Pairing, Union | `κ_1` |

Di seluruh ketujuh aturan, gabungannya mencakup enam dari sembilan aksioma
ZFC (`Pairing`, `Union`, `Separation`, `Replacement`, `Foundation`, `PowerSet`)
dan dua tingkat tak terjangkau (`κ_1`, `κ_2`), menghasilkan
`max_inaccessible_required: 2` (dalam batas atas `3`).

## Contoh keluaran teks polos {#sample-plain-text-output}

Menjalankan `verum audit --reflection-tower` mencetak tabel tahap, observasi
numerik tersampel, jumlah ringkasan, dan jalur laporan:

```text
Reflection tower — structural diagnostics (no proof replay)
───────────────────────────────────────────────
  Legacy reflection claims and cited references; these observations are not certificates:

  Stage       Diagnostic  Reference                                         Corpus path
  ──────────  ─────────  ────────────────────────────────────────────────  ────────────────────────────────────────────────────────────
  REF^0       ✓ yes      base_footprint                                    kernel/zfc_self_recognition.rs
  REF^≥1      ✓ yes      msfs_theorem_9_6_meta_stabilisation               theorems/msfs/09_meta_classification/theorems_9_3_9_4_9_6.vr
  REF^ω       ✓ yes      msfs_theorem_8_2_reflective_tower_boundedness     theorems/msfs/08_bypass_paths/theorems_8_1_to_8_8.vr
  REF^Abs     ✓ yes      msfs_theorem_5_1_afnt_alpha                       theorems/msfs/05_afnt_alpha/theorem_5_1.vr

  Numeric observations (sampled at k = 0, 1, 2, 3, 7, 42):
  k       holds    a_m_cls         b_pi_∞,∞+1      b_univ_ascent   intrinsics
  ────────────────────────────────────────────────────────────────────────────────
  0       ✓ yes    true            false           false           trunc=true straight=true
  1       ✓ yes    true            true            true            trunc=true straight=true
  2       ✓ yes    true            true            true            trunc=true straight=true
  3       ✓ yes    true            true            true            trunc=true straight=true
  7       ✓ yes    true            true            true            trunc=true straight=true
  42      ✓ yes    true            true            true            trunc=true straight=true

  Max inaccessible-index required by current kernel: 2
  Stages discharged: 0/4; Constructive discharges held: 0/6

✗ Structural-only report: no reflection theorem has a statement-bound proof replay.

Report: target/audit-reports/reflection-tower.json
```

Perhatikan pemisahan yang disengaja pada baris ringkasan: keempat tahap dan
keenam sampel melaporkan `✓ yes` untuk diagnostik strukturalnya, sementara
`Stages discharged: 0/4` dan `Constructive discharges held: 0/6` memastikan
nol bukti yang diputar ulang.

## Skema JSON (`schema_version: 4`) {#json-schema-schemaversion-4}

`verum audit --reflection-tower --format json` menulis skema berikut baik ke
stdout maupun ke `target/audit-reports/reflection-tower.json`:

```json
{
  "schema_version": 4,
  "kernel_version": "0.1.0",
  "discipline": "reflection_structure_inspection",
  "proof_status": "structural_only",
  "structurally_consistent": true,
  "structurally_positive_stage_count": 4,
  "structurally_positive_sample_count": 6,
  "msfs_paper": "Sereda 2026 — The Moduli Space of Formal Systems",
  "load_bearing": false,
  "max_inaccessible_required": 2,
  "stages": [
    {
      "stage_name": "REF^0",
      "stage_tag": "ref_0_base",
      "msfs_citation": "base_footprint",
      "verum_corpus_path": "kernel/zfc_self_recognition.rs",
      "diagnostic_holds": true,
      "proof_status": "structural_only",
      "discharges": false
    }
  ],
  "constructive_discharges_at_sampled_indices": [
    {
      "universe_index": 0,
      "witness": {
        "a_m_cls_is_meta_cls": true,
        "b_pi_inf_inf_plus_1_equivalent": false,
        "b_universe_ascent_with_theory_idempotence": false
      },
      "kernel_truncate_to_level_holds": true,
      "kernel_straightening_equivalence_holds": true,
      "diagnostic_holds": true,
      "proof_status": "structural_only",
      "discharges": false
    }
  ],
  "discharged_stage_count": 0,
  "constructive_discharged_count": 0,
  "base_footprint": {
    "declared_footprint_within_ceiling": true,
    "zfc_axioms_required": [
      "Pairing",
      "Union",
      "Separation",
      "Replacement",
      "Foundation",
      "PowerSet"
    ],
    "inaccessibles_required": ["Kappa1", "Kappa2"],
    "rules": [
      {
        "rule": "K-Refine",
        "zfc_axioms": ["Separation", "Replacement", "Foundation"],
        "inaccessibles": [],
        "citation": "K-Refine = Separation + Replacement + Foundation; depth-stratification over comprehension (Yanofsky 2003)",
        "declared_footprint_within_ceiling": true
      }
    ]
  }
}
```

### Referensi bidang skema {#schema-field-reference}

| Bidang | Nilai / Tipe | Arti |
|---|---|---|
| `schema_version` | `4` | Versi skema laporan saat ini. |
| `discipline` | `"reflection_structure_inspection"` | Mengidentifikasi disiplin audit. |
| `proof_status` | `"structural_only"` | Tidak ada bukti matematis yang diputar ulang oleh audit ini. |
| `load_bearing` | `false` | Diagnostik struktural tidak menyelesaikan kewajiban bukti yang dinyatakan. |
| `structurally_consistent` | `bool` | `true` jika dan hanya jika keempat diagnostik tahap terpenuhi, keenam indeks tersampel terpenuhi, dan `walk_stability_up_to(10)` tidak melaporkan divergensi. |
| `structurally_positive_stage_count` | `0..=4` | Jumlah tahap dengan `diagnostic_holds == true`. |
| `structurally_positive_sample_count` | `0..=6` | Jumlah indeks tersampel dengan `diagnostic_holds == true`. |
| `discharged_stage_count` | `0` | Jumlah tahap yang dibuktikan selesai; tidak pernah menjadi alias bagi `structurally_positive_stage_count`. |
| `constructive_discharged_count` | `0` | Jumlah sampel yang dibuktikan selesai; tidak pernah menjadi alias bagi `structurally_positive_sample_count`. |
| `max_inaccessible_required` | `u32` | Indeks tak terjangkau terbesar yang dideklarasikan di seluruh `KernelRuleId::full_list()`. |
| `stages[]` | larik berisi 4 objek | Masing-masing memuat `stage_name`, `stage_tag`, `msfs_citation`, `verum_corpus_path`, `diagnostic_holds`, `proof_status: "structural_only"`, dan `discharges: false`. |
| `constructive_discharges_at_sampled_indices[]` | larik berisi 6 objek | Bendera saksi per-indeks (`0, 1, 2, 3, 7, 42`), boolean intrinsik, `diagnostic_holds`, `proof_status: "structural_only"`, dan `discharges: false`. |
| `base_footprint.declared_footprint_within_ceiling` | `bool` | Apakah gabungan dari ketujuh jejak aturan yang dideklarasikan tetap berada di dalam ZFC + 2 tak terjangkau. |
| `base_footprint.rules[]` | larik berisi 7 objek | Daftar aksioma ZFC per-aturan, daftar tak terjangkau, sitasi, dan pemeriksaan batas atas. |

## Contoh interpretasi terapan {#worked-interpretation-examples}

### 1. Membedakan konsistensi struktural dari penyelesaian bukti di CI {#1-distinguishing-structural-consistency-from-proof-discharge-in-ci}

Pipeline CI yang memeriksa `target/audit-reports/reflection-tower.json`
harus membaca kesehatan struktural dan otoritas bukti dari bidang yang
terpisah:

- `structurally_consistent == true` dan
  `base_footprint.declared_footprint_within_ceiling == true` memastikan bahwa
  jejak 7-aturan yang dideklarasikan tetap berada dalam `ZFC + 2·κ`,
  perbandingan batas atas `max_inaccessible_required <= 3` terpenuhi, dan
  keenam indeks tersampel beserta penelusuran stabilitas `0..=10` tetap
  konsisten secara internal.
- `proof_status == "structural_only"`, `load_bearing == false`, dan
  `discharged_stage_count == 0` memastikan bahwa kode keluar `1` memang
  diharapkan untuk gerbang penerimaan bukti: tidak ada teorema refleksi yang
  dibuktikan dengan menjalankan perintah ini.

### 2. Mendiagnosis pelanggaran batas atas jejak atau regresi intrinsik {#2-diagnosing-a-footprint-ceiling-or-intrinsic-regression}

Jika `structurally_consistent` turun menjadi `false`, periksa laporan dari
atas ke bawah:

1. Periksa `base_footprint.declared_footprint_within_ceiling` dan setiap entri
   aturan di `base_footprint.rules[]`. Aturan yang baru ditambahkan dan
   melampaui batas atas `ZFC + 2·κ` membalikkan `REF^0` (`base_discharges()`)
   dan `REF^≥1` menjadi `diagnostic_holds: false`.
2. Periksa `max_inaccessible_required`. Melampaui `3` membalikkan `REF^ω`
   (`omega_bounded_discharges()`) menjadi `diagnostic_holds: false`.
3. Periksa `constructive_discharges_at_sampled_indices[]` untuk
   `kernel_truncate_to_level_holds: false` atau
   `kernel_straightening_equivalence_holds: false`, yang menunjuk ke perubahan
   pada `verum_kernel::intrinsic_dispatch` alih-alih pelanggaran jejak.

### 3. Mengapa `k = 0` memiliki `b_* = false` sementara `diagnostic_holds = true` {#3-why-k-0-has-b-false-while-diagnosticholds-true}

Pada `k = 0`, bendera saksi `b_pi_inf_inf_plus_1_equivalent` dan
`b_universe_ascent_with_theory_idempotence` bernilai `false` secara desain
karena konvensi deskriptor hanya mengaktifkan cabang indeks positif untuk
`k >= 1`. Baris `k = 0` tetap melaporkan `diagnostic_holds: true` ketika
`base_discharges()` terpenuhi.

## Batas kepercayaan {#trust-boundary}

`VerificationVerdict::StructuralOnly` mencegah agregasi audit (seperti
`verum audit --bundle`) mempromosikan diagnostik struktural positif menjadi
bukti yang diselesaikan. Sertifikat natif yang diterima untuk pernyataan
lain yang tidak terkait tidak dapat menyelesaikan kewajiban refleksi yang
tersisa ini.

Untuk menetapkan salah satu klaim matematis tersebut, sediakan pernyataan
formalnya yang persis, seluruh asumsi, dan sebuah term bukti yang diperiksa
terhadap pernyataan tersebut. Rute bukti natif memutar ulang penilaian
(*judgments*) tertutup menggunakan pemeriksa substitusi dan normalisasi di
`verum_proof`. Sertifikasi tingkat sumber juga memerlukan elaborasi yang
setia atas deklarasi sumber yang dipilih. Tidak ada rute yang menurunkan
metateorema eksternal dari bendera model refleksi.

Model diagnostik berada di `crates/verum_kernel/src/reflection_tower.rs`
(mengonsumsi `crates/verum_kernel/src/zfc_self_recognition.rs`); serialisasi
CLI, pemancaran laporan, dan perilaku keluar berada di
`crates/verum_cli/src/commands/audit.rs`.

## Dokumentasi terkait {#related-documentation}

- [Audit kejujuran bukti](./proof-honesty.md): bentuk badan bukti dan inventaris bukti pendukung.
- [Ekspor bukti](./proof-export.md): korespondensi sumber dan batas sertifikat.
- [Kernel tepercaya](./trusted-kernel.md): registri jejak 7-aturan Lapisan C dan predikat meta-keabsahan.
- [Peta modul kernel](./kernel-module-map.md): permukaan verifikasi dan audit yang berbeda.
- [Protokol audit](../architecture-types/audit-protocol.md): interpretasi laporan per-gerbang.
