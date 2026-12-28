---
sidebar_position: 11
title: "Mesin penalaran kontrafaktual"
description: "Penalaran 'bagaimana jika?' nondestruktif atas Shape arsitektural — bandingkan keputusan dasar dan alternatif di 11 metrik dasar dan empat putusan InvariantStatus relasional."
slug: "/id/docs/architecture-types/counterfactual"
locale: "id"
canonicalId: "architecture-types/counterfactual"
canonicalSha256: "9c4d0d87a716ad1c"
---

# Mesin penalaran kontrafaktual {#counterfactual-reasoning-engine}

ATS-V menyertakan **evaluator kontrafaktual nondestruktif** — sebuah
mesin penalaran yang mengevaluasi bentuk arsitektural suatu cog di
bawah keputusan dasar dan keputusan alternatif tanpa memodifikasi kode
sumber apa pun, tanpa mengganti implementasi, dan tanpa mengganggu
build yang sedang berjalan.

Kedua keputusan tetap berupa data murni (`Shape` di sisi kernel,
`ModuleShape` di sisi Verum). Mesin ini diimplementasikan di
`crates/verum_kernel/src/arch_counterfactual.rs`, dicerminkan di
`core/architecture/counterfactual.vr`, dan dijalankan oleh gerbang
audit `verum audit --counterfactual`, yang menulis
`target/audit-reports/counterfactual.json`.

Halaman ini mendokumentasikan putusan empat lengan mesin tersebut,
katalog proposisi dan metrik kanonisnya, skema `CounterfactualReport`,
kontrak keabsahan invarian kosong, serta rangkaian uji audit bawaan.

## 1. Kasus penggunaan yang memotivasi {#1-the-motivating-use-cases}

Tiga pertanyaan arsitektural konkret yang dijawab oleh mesin ini.

### 1.1 *"Apakah invarian ini rapuh?"* {#1-1-is-this-invariant-fragile}

Sebuah cog mendeklarasikan invarian stabilitas dalam
`CounterfactualPair` — misalnya, bahwa fondasinya tetap tidak berubah
(`FoundationStable`) dan kapabilitas yang dieksposnya tetap utuh
(`PublicApiUnchanged`) saat beralih dari satu keputusan backend
(`use_pgsql`) ke alternatif (`use_sqlite`).

Mesin mengevaluasi setiap `ArchProposition` yang dideklarasikan pada
pasangan `(base_shape, alt_shape)`, mengklasifikasikan setiap hasil ke
dalam salah satu dari empat lengan `InvariantStatus`, dan melaporkan
apakah `overall_stable` terpenuhi.

### 1.2 *"Metrik apa yang bergeser di bawah keputusan alternatif?"* {#1-2-what-metrics-shift-under-an-alternative-decision}

Sebelum berkomitmen pada perubahan penyimpanan, jaringan, atau
kerangka kerja, insinyur menyusun bentuk alternatif dan
membandingkannya dengan bentuk dasar di seluruh katalog tolok ukur
`ArchMetric` yang terdiri dari 11 metrik. Mesin memproyeksikan setiap
metrik pada kedua bentuk, menandai setiap entri `diverges: true`, dan
menghitung `diverging_metric_count` tanpa menginstansiasi salah satu
implementasi pun.

### 1.3 *"Apakah evaluator kontrafaktual itu sendiri tetap hidup?"* {#1-3-does-the-counterfactual-evaluator-itself-stay-live}

Peninjau yang skeptis mempertanyakan apakah gerbang kontrafaktual
dapat secara diam-diam meruntuhkan putusan yang berbeda menjadi satu
lengan yang selalu lolos. Gerbang `verum audit --counterfactual`
menjalankan rangkaian uji keabsahan lima entri yang menguji keempat
lengan `InvariantStatus` (`HoldsBoth`, `HoldsBaseOnly`,
`HoldsAltOnly`, `HoldsNeither`). Jika perutean lengan menyimpang di
mesin kernel, setidaknya satu entri akan gagal pada pinnya dan gerbang
keluar dengan kode bukan nol.

## 2. Putusan empat lengan {#2-the-four-arm-verdict}

Untuk setiap invarian stabilitas yang dievaluasi pada
`(base_shape, alt_shape)`, mesin mengeluarkan salah satu dari empat
varian `InvariantStatus`:

| Putusan | Tag diagnostik | Arti |
|---|---|---|
| **`HoldsBoth`** | `holds_both` | Proposisi berlaku baik pada bentuk dasar maupun bentuk alternatif. Ini adalah **satu-satunya** lengan yang memenuhi stabilitas kontrafaktual (`is_stable() == true`). |
| **`HoldsBaseOnly`** | `holds_base_only` | Proposisi hanya berlaku pada bentuk dasar dan rusak pada bentuk alternatif — arsitektur rapuh terhadap pertukaran tersebut. |
| **`HoldsAltOnly`** | `holds_alt_only` | Proposisi hanya berlaku pada bentuk alternatif dan tidak pada bentuk dasar — peralihan akan memperkenalkan properti tersebut, sehingga bersifat bergantung pada keputusan alih-alih stabil. |
| **`HoldsNeither`** | `holds_neither` | Proposisi gagal pada kedua bentuk, atau invarian relasional (`FoundationStable` / `PublicApiUnchanged`) menyimpang antara dasar dan alternatif. |

```verum
public type InvariantStatus is
    | HoldsBoth
    | HoldsBaseOnly
    | HoldsAltOnly
    | HoldsNeither;
```

Stabilitas bersifat relasional secara ketat: `overall_stable` bernilai
`true` jika dan hanya jika `invariant_evaluations` tidak kosong dan
**setiap** entri dievaluasi menjadi `HoldsBoth`. Pin keabsahan
`invariant_status_uniqueness_pin()` di
`core/architecture/counterfactual.vr` (dicerminkan oleh
`architectural_pin_only_holds_both_is_stable` di
`crates/verum_kernel/src/arch_counterfactual.rs`) memastikan bahwa
`HoldsBoth` adalah satu-satunya lengan yang stabil.

## 3. Tipe primitif — `ArchProposition` dan `ArchMetric` {#3-primitive-types-archproposition-and-archmetric}

Mesin ini beroperasi pada dua enum kanonis ditambah rekaman masukan
`CounterfactualPair` dari `core.architecture.mtac`
(`crates/verum_kernel/src/arch_mtac.rs`):

```verum
public type CounterfactualPair is {
    name: Text,
    base: Decision,
    alternative: Decision,
    stability_invariants: List<ArchProposition>,
};
```

### 3.1 `ArchProposition` — invarian simbolik {#3-1-archproposition-symbolic-invariants}

`ArchProposition` (dideklarasikan di `core/architecture/mtac.vr` dan
`crates/verum_kernel/src/arch_mtac.rs`) memiliki empat varian kanonis:

```verum
public type ArchProposition is
    | HasCapability(Text)
    | FoundationStable
    | PublicApiUnchanged
    | CustomProposition(Text);
```

- **`HasCapability(capability_tag)`** (tag `"has_capability"`, kernel
  `HasCapability { capability_tag }`): memeriksa apakah ada kapabilitas
  di `shape.exposes` atau `shape.requires` yang cocok dengan
  `capability_tag` melalui `capability_tag(c)` / `c.tag()`. Dievaluasi
  secara independen pada kedua bentuk, sehingga dapat menghasilkan
  keempat lengan `InvariantStatus`.
- **`FoundationStable`** (tag `"foundation_stable"`): pemeriksaan
  relasional pada pasangan tersebut — `HoldsBoth` bila
  `base_shape.foundation == alt_shape.foundation`, jika tidak maka
  `HoldsNeither`.
- **`PublicApiUnchanged`** (tag `"public_api_unchanged"`): pemeriksaan
  relasional pada pasangan tersebut — `HoldsBoth` bila
  `base_shape.exposes == alt_shape.exposes`, jika tidak maka
  `HoldsNeither`.
- **`CustomProposition(description)`** (tag `"custom"`, kernel
  `Custom { name }`): lengan ekstensibilitas tanpa evaluator
  kernel bawaan; `proposition_holds` secara konservatif mengembalikan
  `false` (`HoldsNeither`).

### 3.2 `ArchMetric` — tolok ukur kuantitatif {#3-2-archmetric-quantitative-baseline}

`ArchMetric` memproyeksikan pengukuran numerik atau kategorikal dari
`Shape` / `ModuleShape` ke dalam `MetricValue` (`IntegerMetric(Int)` /
`FloatMetric(Float)` / `CategoricalMetric(Text)` / `UnknownMetric`
di sisi Verum; `Integer(i64)` / `Float(f64)` / `Categorical(String)` /
`Unknown` di sisi kernel).

Ketika pemanggil meneruskan irisan metrik kosong ke
`evaluate_counterfactual`, mesin menjalankan **tolok ukur 11-metrik**
kanonis (`ArchMetric::baseline_set()`):

| Varian | Tag diagnostik | Diproyeksikan dari `Shape` / `ModuleShape` |
|---|---|---|
| `ExposedCapabilityCount` | `exposed_capability_count` | `shape.exposes.len()` |
| `RequiredCapabilityCount` | `required_capability_count` | `shape.requires.len()` |
| `ReadCapabilityCount` | `read_capability_count` | entri `Capability.Read` di `exposes` + `requires` |
| `WriteCapabilityCount` | `write_capability_count` | entri `Capability.Write` di `exposes` + `requires` |
| `NetworkCapabilityCount` | `network_capability_count` | entri `Capability.Network` di `exposes` + `requires` |
| `BoundaryInvariantCount` | `boundary_invariant_count` | `shape.preserves.len()` |
| `CompositionDegree` | `composition_degree` | `shape.composes_with.len()` |
| `LinearResourceCount` | `linear_resource_count` | `shape.consumes.len()` |
| `StratumOrdinal` | `stratum_ordinal` | `LFnd = 0`, `LCls = 1`, `LClsTop = 2`, `LAbs = 3` |
| `CveCompleteness` | `cve_completeness` | `shape.cve_closure.closure_degree()` (`0..=3`) |
| `StrictModeFlag` | `strict_mode_flag` | `1` bila `shape.strict` bernilai `true`, selain itu `0` |

Varian kedua belas yang dapat diperluas, `CustomMetric(Text)` (kernel
`Custom { name }`, tag `"custom"`), diproyeksikan ke `UnknownMetric` /
`MetricValue::Unknown` sebagai kait ekstensi untuk analisis
swa-inang (self-hosted).

Setiap `MetricComparison` membandingkan `base` dan `alt` menggunakan
`MetricValue::equivalent` dan menetapkan `diverges: !base.equivalent(&alt)`.

## 4. Skema `CounterfactualReport` {#4-the-counterfactualreport-schema}

Setiap pemanggilan ke `evaluate_counterfactual` mengembalikan
`CounterfactualReport` (`core/architecture/counterfactual.vr` dan
`crates/verum_kernel/src/arch_counterfactual.rs`):

```verum
public type MetricComparison is {
    metric: ArchMetric,
    base: MetricValue,
    alt: MetricValue,
    diverges: Bool,
};

public type InvariantEvaluation is {
    proposition: ArchProposition,
    status: InvariantStatus,
};

public type CounterfactualReport is {
    schema_version: Int,
    pair_name: Text,
    base_decision: Text,
    alt_decision: Text,
    metric_comparisons: List<MetricComparison>,
    invariant_evaluations: List<InvariantEvaluation>,
    overall_stable: Bool,
    diverging_metric_count: Int,
};
```

Ketika diserialisasi dengan `schema_version: 1`, suatu
`CounterfactualReport` memiliki tata letak JSON berikut (di sini
membandingkan bentuk tanpa anotasi terhadap bentuk yang mengekspos
`Capability.Read(ResourceTag.Logger)`):

```json
{
  "schema_version": 1,
  "pair_name": "cap_alt_only",
  "base_decision": "no_cap",
  "alt_decision": "with_cap",
  "metric_comparisons": [
    {
      "metric": "ExposedCapabilityCount",
      "base": { "kind": "Integer", "value": 0 },
      "alt": { "kind": "Integer", "value": 1 },
      "diverges": true
    },
    {
      "metric": "ReadCapabilityCount",
      "base": { "kind": "Integer", "value": 0 },
      "alt": { "kind": "Integer", "value": 1 },
      "diverges": true
    }
  ],
  "invariant_evaluations": [
    {
      "proposition": { "HasCapability": { "capability_tag": "read" } },
      "status": "HoldsAltOnly"
    }
  ],
  "overall_stable": false,
  "diverging_metric_count": 2
}
```

Perintah CLI `verum audit --counterfactual` menulis amplop laporan
luar ke `target/audit-reports/counterfactual.json` yang memuat
`schema_version: 1`, `kernel_version`,
`discipline: "ats_v_counterfactual_reasoning"`, `load_bearing`,
`baseline_metric_count: 11`, `battery_size: 5`, dan `entries` (satu
objek per kasus rangkaian uji dengan `entry`, `pair_name`,
`base_decision`, `alt_decision`, `expected_status`,
`observed_statuses`, `diverging_metric_count`, `overall_stable`,
`metric_comparisons`, `invariant_evaluations`, `pin_ok`, dan
`schema_version`).

## 5. Penanganan invarian kosong {#5-empty-invariant-handling}

Ketika `pair.stability_invariants` kosong, mesin menetapkan
**`overall_stable: false`** dengan `invariant_evaluations: []` —
menolak mensintesis putusan stabilitas positif dari ketiadaan bukti.

Kedua sisi menegakkan kontrak ini:

- Sisi kernel (`crates/verum_kernel/src/arch_counterfactual.rs`):
  `overall_stable = !invariant_evaluations.is_empty() && invariant_evaluations.iter().all(|e| e.status.is_stable())`,
  dikunci oleh `report_no_invariants_is_unstable_by_default`.
- Sisi Verum (`core/architecture/counterfactual.vr`):
  `report_overall_stable_predicate(&report)` mengembalikan `false`
  ketika `r.invariant_evaluations.len() == 0`, dikunci oleh
  `empty_invariants_unstable_pin()`.
- Katalog anti-pola: mengirimkan `CounterfactualPair` dengan daftar
  `stability_invariants` yang kosong memicu
  [`AP-028 CounterfactualBrittleness`](./anti-patterns/mtac.md#ap-028).

## 6. Rangkaian uji standar lima entri {#6-the-five-entry-default-battery}

`verum audit --counterfactual` (`crates/verum_cli/src/commands/audit.rs`)
menjalankan rangkaian uji sintetis lima entri terhadap tolok ukur
11-metrik (`ArchMetric::baseline_set()`) untuk mengunci setiap lengan
`InvariantStatus`:

| # | Entri rangkaian uji | `pair_name` | Invarian | Status yang diharapkan |
|---|---|---|---|---|
| 1 | `identity_holds_both` | `self_eq_self` | `FoundationStable`, `PublicApiUnchanged` (base == alt) | `holds_both` (`HoldsBoth`) |
| 2 | `foundation_drift_holds_neither` | `drift` | `FoundationStable` (`ZfcTwoInacc` vs `Hott`) | `holds_neither` (`HoldsNeither`) |
| 3 | `api_change_holds_neither` | `api_breaks` | `PublicApiUnchanged` (`exposes` kosong vs `Read(Logger)`) | `holds_neither` (`HoldsNeither`) |
| 4 | `capability_holds_alt_only` | `cap_alt_only` | `HasCapability("read")` (kosong vs `Read(Logger)`) | `holds_alt_only` (`HoldsAltOnly`) |
| 5 | `capability_holds_base_only` | `cap_base_only` | `HasCapability("read")` (`Read(Logger)` vs kosong) | `holds_base_only` (`HoldsBaseOnly`) |

Keempat lengan `InvariantStatus` diuji. Setiap entri memverifikasi
bahwa status yang diamati mesin cocok dengan `expected_status`
(`pin_ok: true`); `load_bearing` bernilai `true` hanya ketika setiap
entri dalam rangkaian uji terkunci dengan benar.

## 7. Membaca laporan `HoldsBaseOnly` {#7-reading-a-holdsbaseonly-report}

`HoldsBaseOnly` (dan padanan simetrisnya `HoldsAltOnly`) menandakan
bahwa suatu properti arsitektural bergantung pada keputusan mana yang
dipilih:

1. Periksa `invariant_evaluations` dalam `CounterfactualReport` untuk
   melihat `ArchProposition` mana yang mengembalikan `HoldsBaseOnly`
   atau `HoldsAltOnly` (yang menyebabkan `overall_stable` menjadi
   `false`).
2. Periksa entri `metric_comparisons` dengan `diverges: true` serta
   `diverging_metric_count` untuk melihat secara tepat jumlah
   kapabilitas, invarian batas, derajat komposisi, stratum, derajat
   CVE, atau penanda keketatan mana yang berubah antara
   `base_decision` dan `alt_decision`.
3. Putuskan apakah ketergantungan tersebut disengaja:
   - **Disengaja** — kapabilitas atau permukaan API tersebut memang
     sepenuhnya milik satu cabang; pertahankan keputusan tersebut
     secara eksplisit dalam catatan arsitektural.
   - **Tidak disengaja** — selaraskan bentuk alternatif (atau persempit
     permukaan kapabilitas yang diekspos/diperlukan) lalu evaluasi
     ulang hingga setiap invarian stabilitas yang dideklarasikan
     melaporkan `HoldsBoth`.

## 8. Skenario kontrafaktual kustom {#8-custom-counterfactual-scenarios}

`verum audit --counterfactual` mengeksekusi rangkaian uji keabsahan
lima entri bawaan; perintah ini tidak memuat tabel skenario kustom
dari `verum.toml`. Perbandingan kontrafaktual kustom disusun secara
terprogram terhadap mesin kernel atau direpresentasikan dengan cerminan
data di sisi Verum:

- **Pasangan tunggal (kernel):**
  `verum_kernel::arch_counterfactual::evaluate_counterfactual(&pair, &base_shape, &alt_shape, &metrics)`
  — meneruskan `&[]` untuk `metrics` secara otomatis mengevaluasi
  seluruh 11 metrik tolok ukur.
- **Kumpulan multi-alternatif (kernel):**
  `verum_kernel::arch_counterfactual::evaluate_counterfactual_set(pair_name, base_decision_name, &base_shape, &alternatives, &invariants, &metrics)`
  — mengevaluasi satu bentuk dasar terhadap irisan pasangan
  `(alt_name, alt_shape)`, mengembalikan satu `CounterfactualReport`
  per alternatif dengan `pair_name` diformat sebagai
  `"{pair_name}::{alt_name}"`.
- **Permukaan analisis sisi Verum:** `core.architecture.counterfactual`
  mengekspos `ArchMetric`, `MetricValue`, `InvariantStatus`,
  `MetricComparison`, `InvariantEvaluation`, `CounterfactualReport`,
  predikat data murni (`report_overall_stable_predicate`,
  `report_diverging_metric_count_predicate`), serta aksioma jembatan
  `@kernel_discharge("kernel_arch_counterfactual_engine")` bernama
  `kernel_arch_counterfactual_engine`.

## 9. Tabel pengiriman — predikat invarian {#9-the-dispatch-table-invariant-predicates}

Evaluasi invarian di `crates/verum_kernel/src/arch_counterfactual.rs`
melakukan pengiriman secara statis pada keempat varian
`ArchProposition` di `evaluate_invariant` (didukung oleh
`proposition_holds` untuk predikat per bentuk):

| Varian `ArchProposition` | Aturan evaluasi di `evaluate_invariant` | Kemungkinan hasil `InvariantStatus` |
|---|---|---|
| `FoundationStable` | `base_shape.foundation == alt_shape.foundation` | `HoldsBoth` jika sama, `HoldsNeither` jika berbeda |
| `PublicApiUnchanged` | `base_shape.exposes == alt_shape.exposes` | `HoldsBoth` jika sama, `HoldsNeither` jika berbeda |
| `HasCapability(tag)` | `proposition_holds` memeriksa `exposes ∪ requires` untuk `c.tag() == tag` pada setiap bentuk | Keempat lengan (`HoldsBoth`, `HoldsBaseOnly`, `HoldsAltOnly`, `HoldsNeither`) |
| `CustomProposition(_)` | Tidak ada evaluator bawaan (`proposition_holds` mengembalikan `false` pada kedua bentuk) | `HoldsNeither` |

Di sisi Verum, `core/architecture/counterfactual.vr` menyediakan fungsi
pembantu tag data murni dan keabsahan yang sepadan; tujuh di antaranya
dikunci secara langsung oleh `pin_counterfactual_helpers_present` di
`crates/verum_kernel/tests/k_arch_v_alignment.rs`:

- `arch_metric_tag`, `metric_value_tag`, `invariant_status_tag`
- `invariant_status_is_stable`, `report_overall_stable_predicate`
- `invariant_status_uniqueness_pin`, `empty_invariants_unstable_pin`

(`report_diverging_metric_count_predicate` juga didefinisikan di
`core/architecture/counterfactual.vr` bersama ketujuh pembantu yang
dikunci tersebut.)

## 10. Referensi silang {#10-cross-references}

- [Ikhtisar anti-pola](./anti-patterns/overview.md) — katalog lengkap
  46 pola termasuk `AP-028 CounterfactualBrittleness`.
- [Adjungsi](./adjunctions.md) — penganalisis pendamping yang
  mengklasifikasikan pemfaktoran ulang arsitektural yang dapat
  dibalik (`F ⊣ G`).
- [MTAC](./mtac.md) — kosakata modal-temporal yang mendefinisikan
  `CounterfactualPair`, `Decision`, dan `ArchProposition`.
- [Protokol audit](./audit-protocol.md) — pelaksana gerbang dan
  integrasi `verum audit --counterfactual`.
- [Verifikasi → gerbang keabsahan](../verification/soundness-gates.md)
  — formalisasi tingkat predikat di seluruh gerbang audit.
