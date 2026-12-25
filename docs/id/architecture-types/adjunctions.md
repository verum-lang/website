---
sidebar_position: 12
title: "Adjungsi arsitektural"
description: "Empat adjungsi kanonik yang dikenali penganalisis dalam pemfaktoran ulang arsitektural: Inline ⊣ Extract, Specialise ⊣ Generalise, Decompose ⊣ Compose, Strengthen ⊣ Weaken."
slug: "/id/docs/architecture-types/adjunctions"
locale: "id"
canonicalId: "architecture-types/adjunctions"
canonicalSha256: "a9f5b79e7fc47b6a"
---

# Adjungsi arsitektural {#architectural-adjunctions}

Suatu **adjungsi** dalam pengertian arsitektural adalah pasangan
funktor pemfaktoran ulang `(F, G)` dengan `F: Old → New` ⊣ `G: New → Old` —
transformasi maju yang dipasangkan dengan padanan inversnya serta saksi
eksplisit mengenai proposisi apa yang dipertahankan dan diperoleh.
Penganalisis adjungsi ATS-V mengenali empat pasangan kanonik dari bentuk
modul sebelum/sesudah (ditambah adjungsi kustom yang dideklarasikan
pengguna) serta memeriksa klaim pelestarian dan perolehan terhadap kedua
bentuk tersebut.

Penganalisis ini diimplementasikan di sisi kernel pada
`crates/verum_kernel/src/arch_adjunction.rs` dengan cerminan data di
sisi Verum pada `core/architecture/adjunction.vr`, dan dijalankan oleh
gerbang audit `verum audit --adjunctions`.

## 1. Empat adjungsi kanonik {#1-the-four-canonical-adjunctions}

| Adjoint kiri (`Forward`) | Adjoint kanan (`Backward`) | Pengenal delta bentuk (pada arah `Forward`) |
|---|---|---|
| **Inline** | **Extract** | `after.composes_with.len() < before.composes_with.len()` |
| **Specialise** | **Generalise** | `after.exposes.len() <= before.exposes.len()` dengan `foundation` dan `stratum` tidak berubah |
| **Decompose** | **Compose** | `after.composes_with.len() > before.composes_with.len()` |
| **Strengthen** | **Weaken** | `after.preserves.len() > before.preserves.len()` |

Ketika `direction` bernilai `RefactoringDirection.Backward`, pengklasifikasi
menukar `(before_shape, after_shape)` sebelum menjalankan pengenal agar
kedua kaki dari pasangan adjoint memetakan ke varian `CanonicalAdjunction`
yang sama. Pengenal diuji berdasarkan urutan prioritas: `StrengthenWeaken`,
`DecomposeCompose`, `InlineExtract`, `SpecialiseGeneralise`, dan terakhir
`CustomAdjunction(name)` jika tidak ada satu pun dari empat delta kanonik
tersebut yang cocok.

```verum
public type CanonicalAdjunction is
    | InlineExtract
    | SpecialiseGeneralise
    | DecomposeCompose
    | StrengthenWeaken
    | CustomAdjunction(Text);

public type RefactoringDirection is
    | Forward
    | Backward;
```

## 2. Cakupan pelestarian dan perolehan {#2-preservation-and-gain-coverage}

Setiap `Refactoring` memasangkan nilai `ModuleShape` sebelum/sesudah
dengan sebuah `AdjunctionWitness` (dari `core.architecture.mtac`):

```verum
public type Refactoring is {
    name: Text,
    direction: RefactoringDirection,
    before_shape: ModuleShape,
    after_shape: ModuleShape,
    witness: AdjunctionWitness,
};

public type AdjunctionVerdict is
    | Accepted
    | BrokenAdjointPair
    | PreservationFailure
    | GainClaimFailure;
```

Untuk setiap pemfaktoran ulang, `analyze_refactoring` menjalankan empat pemeriksaan:

1. **Klasifikasi** — memeriksa delta bentuk sebelum/sesudah untuk memilih
   `CanonicalAdjunction` (atau tag kustom).
2. **Verifikasi pasangan adjoint** — memeriksa kesetaraan cermin struktural dari
   `(forward_name, backward_name)` di bawah `is_adjoint_of`
   (`a.forward_name == b.backward_name && a.backward_name == b.forward_name`).
   Kegagalan menghasilkan `AdjunctionVerdict.BrokenAdjointPair`.
3. **Cakupan pelestarian (`PreservedCoverage`)** — memeriksa setiap
   `ArchProposition` dalam `witness.preserved` terhadap `before_shape` dan
   `after_shape`:
   - `FoundationStable` mensyaratkan `before.foundation == after.foundation`.
   - `PublicApiUnchanged` mensyaratkan `before.exposes == after.exposes`.
   - `HasCapability` dan proposisi kustom mensyaratkan proposisi tersebut
     berlaku di kedua bentuk (`held_before && held_after`).
   Jika ada proposisi yang diklaim dipertahankan tetapi gagal, putusannya adalah
   `AdjunctionVerdict.PreservationFailure`.
4. **Cakupan perolehan (`GainedCoverage`)** — memeriksa setiap `ArchProposition`
   dalam `witness.gained`, dengan syarat `!held_before && held_after`. Jika ada
   perolehan yang diklaim ternyata sudah bernilai benar sebelumnya atau gagal
   berlaku sesudahnya, putusannya adalah `AdjunctionVerdict.GainClaimFailure`.

Jika semua pemeriksaan lolos, putusannya adalah `AdjunctionVerdict.Accepted`
dengan daftar `diagnostics` kosong.

```verum
public type PreservedCoverage is {
    proposition: ArchProposition,
    held_before: Bool,
    held_after: Bool,
    preserved_actual: Bool,
};

public type GainedCoverage is {
    proposition: ArchProposition,
    held_before: Bool,
    held_after: Bool,
    gained_actual: Bool,
};

public type AdjunctionAnalysis is {
    schema_version: Int,
    refactoring_name: Text,
    canonical: CanonicalAdjunction,
    direction: RefactoringDirection,
    adjoint_pair_present: Bool,
    preserved_coverage: List<PreservedCoverage>,
    gained_coverage: List<GainedCoverage>,
    verdict: AdjunctionVerdict,
    diagnostics: List<Text>,
};
```

## 3. Inline ⊣ Extract {#3-inline-extract}

Adjungsi Inline / Extract melacak pengurangan derajat komposisi:

- **Inline** (`Forward`) — menyerap cog pembantu ke dalam pemanggil sehingga
  `after.composes_with` menyusut (`after.composes_with.len() < before.composes_with.len()`).
- **Extract** (`Backward`) — memisahkan logika keluar ke dalam cog pembantu
  sehingga `composes_with` bertambah kembali ke daftar mitra yang diekstrak.

**Saksi tipikal**: `forward_name: "inline"`, `backward_name: "extract"`,
dengan `preserved: [ArchProposition.FoundationStable, ArchProposition.PublicApiUnchanged]`.

**Contoh kasus**:

```verum
// SEBELUM — pemanggil berkomposisi dengan my_app.format.user
@arch_module(
    lifecycle: Lifecycle.Definition,
    composes_with: ["my_app.format.user"],
)
module my_app.dashboard;

// SESUDAH — pembantu di-inline ke dalam my_app.dashboard
@arch_module(
    lifecycle: Lifecycle.Definition,
    composes_with: [],
)
module my_app.dashboard;
```

Karena `composes_with` menyusut dari satu mitra menjadi nol sementara
`foundation` dan `exposes` tetap identik, penganalisis mengklasifikasikan
langkah tersebut sebagai `InlineExtract` (`inline_extract`) dan mengembalikan `Accepted`:

```text
refactoring_name: inline_format_user
canonical:        inline_extract
direction:        forward
adjoint_pair:     true
preserved:        [foundation_stable: true, public_api_unchanged: true]
gained:           []
verdict:          accepted
```

## 4. Specialise ⊣ Generalise {#4-specialise-generalise}

Adjungsi Specialise / Generalise melacak penyempitan antarmuka di bawah
fondasi dan stratum yang stabil:

- **Specialise** (`Forward`) — mempertahankan atau menyempitkan `exposes`
  (`after.exposes.len() <= before.exposes.len()`) sementara `foundation` dan
  `stratum` tetap tidak berubah (dan jumlah `preserves` / `composes_with`
  tidak memicu pengenal dengan prioritas lebih tinggi).
- **Generalise** (`Backward`) — memperluas kembali `exposes` ke permukaan
  kapabilitas yang lebih umum di bawah `foundation` dan `stratum` yang sama.

Karena `SpecialiseGeneralise` berada setelah `StrengthenWeaken`,
`DecomposeCompose`, dan `InlineExtract` dalam urutan prioritas pengklasifikasi,
suatu langkah yang juga mengubah `preserves` atau `composes_with` akan
diklasifikasikan di bawah delta struktural yang lebih spesifik.

## 5. Decompose ⊣ Compose {#5-decompose-compose}

Adjungsi Decompose / Compose melacak pemecahan dan penggabungan modul:

- **Decompose** (`Forward`) — memecah suatu cog menjadi sub-cog sehingga
  `after.composes_with.len() > before.composes_with.len()`.
- **Compose** (`Backward`) — menggabungkan kembali sub-cog, membalikkan
  peningkatan derajat komposisi.

Saat menjalankan kaki `Backward` (Compose), pengklasifikasi menukar
`(before_shape, after_shape)` sebelum menguji delta bentuk, sehingga baik
pemecahan maupun penggabungan inversnya diklasifikasikan sebagai
`DecomposeCompose` (`decompose_compose`).

## 6. Strengthen ⊣ Weaken {#6-strengthen-weaken}

Adjungsi Strengthen / Weaken melacak invarian batas yang dideklarasikan dalam
`ModuleShape.preserves`:

- **Strengthen** (`Forward`) — menambahkan satu atau lebih entri
  `BoundaryInvariant` ke `preserves` (`after.preserves.len() > before.preserves.len()`,
  seperti menambahkan `BoundaryInvariant.AllOrNothing` atau
  `BoundaryInvariant.AuthenticatedFirst`).
- **Weaken** (`Backward`) — menghapus invarian yang dideklarasikan dari `preserves`.

`StrengthenWeaken` memiliki prioritas tertinggi dalam `classify_refactoring`.
Seperti ketiga pasangan kanonik lainnya, adjungsi ini dievaluasi melalui
`AdjunctionVerdict` bercabang empat yang sama (`Accepted`, `BrokenAdjointPair`,
`PreservationFailure`, `GainClaimFailure`): melemahkan suatu bentuk sambil
mengklaim proposisi yang tidak dipertahankan dalam `witness.preserved` akan
menghasilkan `PreservationFailure`.

## 7. Keluaran gerbang audit {#7-the-audit-gate-output}

`verum audit --adjunctions` menjalankan baterai verifikasi enam entri yang
mencakup keempat pengenal kanonik (`inline_extract`,
`specialise_generalise`, `decompose_compose`, `strengthen_weaken`), satu
kontrol negatif (`preservation_failure_pin`, di mana `foundation` bergeser
dari `ZfcTwoInacc` ke `Hott` di bawah `FoundationStable` dan HARUS menghasilkan
`preservation_failure`), serta satu pin komposisi rantai dua langkah
(`chain_composition`). Perintah ini menulis `target/audit-reports/adjunctions.json`:

```json
{
  "schema_version": 1,
  "kernel_version": "0.1.0",
  "discipline": "ats_v_adjunction_analyzer",
  "spec": "ats-v spec §20.6",
  "load_bearing": true,
  "canonical_adjunction_count": 4,
  "battery_size": 6,
  "entries": [
    {
      "entry": "inline_extract",
      "expected_canonical": "inline_extract",
      "expected_verdict": "accepted",
      "observed_canonical": "inline_extract",
      "observed_verdict": "accepted",
      "pin_ok": true,
      "analysis": {
        "schema_version": 1,
        "refactoring_name": "inline_two_helpers",
        "canonical": "InlineExtract",
        "direction": "Forward",
        "adjoint_pair_present": true,
        "preserved_coverage": [],
        "gained_coverage": [],
        "verdict": "Accepted",
        "diagnostics": []
      }
    }
  ]
}
```

Perintah berhasil (`load_bearing: true`) jika dan hanya jika setiap pin dalam
baterai cocok dengan klasifikasi atau putusan kanonik yang diharapkan,
termasuk kontrol negatif `preservation_failure_pin`. Jika ada pin yang gagal,
perintah keluar dengan kode bukan nol.

## 8. Rantai adjungsi {#8-adjunction-chains}

Adjungsi dapat dikomposisikan secara sekuensial: jika `F ⊣ G` dan `F' ⊣ G'`,
maka `(F ∘ F') ⊣ (G' ∘ G)`. Urutan multi-langkah direpresentasikan oleh
`RefactoringChain` dan dianalisis oleh `analyze_chain`:

```verum
public type RefactoringChain is {
    steps: List<Refactoring>,
};

public type ChainAnalysis is {
    schema_version: Int,
    step_analyses: List<AdjunctionAnalysis>,
    chain_accepted: Bool,
};
```

```text
A   ─Decompose→   {A1, A2}   ─Inline→   B
                   ↑                    ↑
                   ─Compose─            ─Extract─
                       ↑                    ↑
                   {A1, A2}                A
```

`chain_accepted` bernilai `true` jika dan hanya jika `step_analyses` **tidak kosong**
dan putusan setiap langkah adalah `AdjunctionVerdict.Accepted`. Rantai kosong
ditolak (`empty_chain_rejected_pin`) agar ketiadaan langkah tidak dapat lolos
sebagai rantai yang valid.

## 9. Mengapa hal ini penting {#9-why-this-matters}

Menjadikan pemfaktoran ulang sebagai transformasi bertipe eksplisit mengubah
perubahan arsitektural menjadi artefak yang dapat diperiksa:

1. **Klaim pelestarian diuji terhadap bentuk.** Pemfaktoran ulang yang
   mengklaim `FoundationStable` atau `PublicApiUnchanged` sambil menggeser
   `foundation` atau permukaan `exposes` modul akan gagal dengan
   `PreservationFailure`.
2. **Klaim perolehan tidak boleh hampa.** Pemfaktoran ulang yang mengklaim
   memperoleh suatu kapabilitas (`HasCapability`) hanya lolos jika kapabilitas
   tersebut tidak ada sebelumnya dan hadir sesudahnya; jika tidak, ia gagal
   dengan `GainClaimFailure`.
3. **Perubahan satu arah ditandai.** Pemfaktoran ulang yang dideklarasikan tanpa
   padanan adjoint yang cocok akan muncul sebagai
   [`AP-029 MissedAdjoint`](./anti-patterns/mtac.md#ap-029).

## 10. Referensi silang {#10-cross-references}

- [Penalaran kontrafaktual](./counterfactual.md) — evaluasi non-destruktif
  terhadap proposisi arsitektural di seluruh bentuk alternatif.
- [MTAC](./mtac.md) — `AdjunctionWitness`, `ArchProposition`, serta primitif
  modal-temporal yang digunakan bersama dengan penganalisis adjungsi.
- [Protokol audit](./audit-protocol.md) — pelari gerbang `--adjunctions`.
- [Ikhtisar anti-pola](./anti-patterns/overview.md) — katalog 46 pola
  termasuk `AP-029 MissedAdjoint`.
