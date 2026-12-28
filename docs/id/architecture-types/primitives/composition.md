---
sidebar_position: 4
title: "Composition — aljabar komposisi cog"
description: "Primitif Composition: bagaimana cog berkomposisi, hukum konservasi, dan disiplin composes_with."
slug: "/id/docs/architecture-types/primitives/composition"
locale: "id"
canonicalId: "architecture-types/primitives/composition"
canonicalSha256: "f08de1201b04dbe2"
---

# Composition — aljabar komposisi cog {#composition-cog-composition-algebra}

Sebuah **composition** dalam ATS-V adalah relasi bertipe antara dua cog
di mana salah satu berkomposisi dengan (memasang / merujuk) yang lain.
Pada permukaan deklaratif `ModuleShape`, Composition muncul sebagai satu
bidang daftar:

```verum
composes_with: List<Text>,    // nama cog sejawat yang berkomposisi dengan cog ini
```

Di balik bidang tersebut terdapat **aljabar komposisi** bertipe `A ⊗ B`
yang diimplementasikan dalam `verum_kernel::arch_composition` dan
dicerminkan dalam `core.architecture.composition`: cog mana yang boleh
berkomposisi secara sah, bagaimana capability dan metadata digabungkan di
seberang batas, dan invarian mana yang harus dipenuhi oleh graf yang
dihasilkan.

## 1. Bidang composes_with {#1-the-composeswith-field}

Setiap cog mendeklarasikan cog sejawat yang berkomposisi dengannya melalui
`@arch_module(composes_with: [...])`:

```verum
@arch_module(
    composes_with: ["my_app.crypto", "my_app.config"],
)
module my_app.payment.checkout;
```

Dua rezim mengatur `composes_with`:

- **`composes_with: ["a", "b", "c"]`** — daftar sejawat eksplisit. Fase
  ATS-V dan pemeriksa lintas-cog menyelesaikan `"a"`, `"b"`, dan `"c"` di
  registri shape sesi untuk memeriksa kompatibilitas foundation langsung
  dan transitif (`AP-005` / `AP-019`), pengurutan lifecycle (`AP-009` /
  `AP-024`), kompatibilitas tingkat (`AP-004`), dan rujukan yang ditarik
  kembali (`AP-033`). Asiklisitas (`AP-003` /
  `CorpusInvariant.NoCircularDependencies`) berada di
  `verum_kernel::arch_anti_pattern` dan `verum_kernel::arch_corpus`
  (belum dihubungkan ke `phase_ats_v` dari `composes_with`).
- **`composes_with: []` (atau dihilangkan)** — tidak ada sejawat komposisi
  keluar yang dideklarasikan (`shape_default_for_unannotated()` menginisialisasi
  `composes_with` menjadi `[]`). Pada tingkat audit korpus,
  `verum audit --arch-corpus` membangun `composes_graph`-nya untuk `AP-003`
  dari sisi `mount` yang terselesaikan di seluruh berkas `.vr` (alih-alih dari
  deklarasi `composes_with`, dan tanpa memanggil `verify_corpus`).

## 2. Graf komposisi {#2-the-composition-graph}

Di seluruh proyek, deklarasi `composes_with` menggerakkan pemeriksaan sejawat
sementara `verum audit --arch-corpus` membangun graf siklus `AP-003` dari
sisi `mount` yang terselesaikan di seluruh berkas `.vr`. Bersama-sama keduanya
memodelkan graf ketergantungan berarah: sebuah sisi dari cog `A` ke cog `B`
mencatat bahwa `A` bergantung pada atau berkomposisi dengan `B`.

Graf ini adalah *kerangka arsitektural* proyek. Tiga properti sangat
penting:

1. **Asiklisitas.** Graf harus berupa DAG. Sebuah cog yang berpartisipasi
   dalam siklus memicu
   [`AP-003 DependencyCycle`](../anti-patterns/classical.md#ap-003), dan
   pemeriksaan tingkat korpus
   [`CorpusInvariant.NoCircularDependencies`](./corpus.md#2-1-nocirculardependencies)
   menangkap siklus multi-lompatan di seluruh graf.
2. **Disiplin serah terima capability.** Dalam komposisi berpasangan
   `A ⊗ B`, setiap capability dalam `B.requires` harus dipenuhi oleh
   `A.exposes` (`B.requires ⊆ A.exposes`); setiap capability yang hilang
   memicu
   [`AP-018 MissingHandoff`](../anti-patterns/articulation.md#ap-018).
   Lihat [Primitif Capability](./capability.md#3-capability-conservation-across-composition).
3. **Penutupan di bawah pengurutan lifecycle.** Jika `A` merujuk `B` dan
   `Lifecycle` milik `A` memiliki peringkat `R`, maka `Lifecycle` milik `B`
   harus memiliki peringkat `≥ R` (langsung: `AP-009`; transitif: `AP-024`).
   Lihat [Primitif Lifecycle](./lifecycle.md#3-lifecycle-ordering-and-citation-discipline).

Pemeriksaan-pemeriksaan ini membentuk disiplin struktural dari *aljabar komposisi*.

## 3. Empat langkah komposisi kanonik {#3-the-four-canonical-composition-moves}

[Penganalisis adjunction](../adjunctions.md) (`core.architecture.adjunction`,
mencerminkan `verum_kernel::arch_adjunction`) mengklasifikasikan
pemfaktoran ulang arsitektural menjadi empat pasangan adjoin kanonik
`F ⊣ G` (ditambah `CustomAdjunction(Text)`):

| Pasangan adjoin (`CanonicalAdjunction`) | Maju (`F`) / Mundur (`G`) | Pengenal delta shape |
|-----------------------------------------|---------------------------|----------------------|
| **`InlineExtract`** | `Inline ⊣ Extract` | Derajat komposisi berkurang / bertambah |
| **`SpecialiseGeneralise`** | `Specialise ⊣ Generalise` | Foundation dan stratum tetap stabil saat mengkhususkan / menggeneralisasi |
| **`DecomposeCompose`** | `Decompose ⊣ Compose` | `composes_with` bertambah / menyusut saat cog membelah atau menyatu di sepanjang jahitan |
| **`StrengthenWeaken`** | `Strengthen ⊣ Weaken` | `preserves` bertambah / menyusut |

Setiap langkah membawa manifes cakupan pelestarian/perolehan yang
diverifikasi oleh `analyze_refactoring` dan didokumentasikan dalam
[adjunctions](../adjunctions.md).

## 4. Aliran capability lintas-cog {#4-cross-cog-capability-flow}

Ketika `compose(A, B)` (`A ⊗ B`) mengevaluasi dua shape dalam
`verum_kernel::arch_composition`, ia menegakkan serah terima capability dan
menghitung bidang `ModuleShape` hasil komposisi secara deterministik:

```text
   A exposes:  [Cap1, Cap2]         A requires: [Cap0]
   B exposes:  [Cap3]               B requires: [Cap1]
                        │
                        │ A ⊗ B  (requires B.requires ⊆ A.exposes)
                        ▼
   Composed (A ⊗ B):
     exposes  = (A.exposes ∪ B.exposes) \ (B.requires ∩ A.exposes) = [Cap2, Cap3]
     requires = A.requires ∪ (B.requires \ A.exposes)              = [Cap0]
```

Secara khusus, `compose(A, B)` menerapkan aturan penggabungan berikut:

- **`exposes`**: gabungan `A.exposes` dan `B.exposes`, dikurangi capability
  dari `A.exposes` yang dikonsumsi oleh `B.requires` (capability tersebut
  menjadi serah terima internal dan tidak lagi dimunculkan secara eksternal).
- **`requires`**: `A.requires` digabung dengan `B.requires` apa pun yang
  tidak dipenuhi oleh `A.exposes` (ketika aturan 1 berhasil, setiap
  `B.requires` dipenuhi oleh `A.exposes`, sehingga `requires` sama dengan
  `A.requires`).
- **`preserves`**, **`consumes`**, **`composes_with`**: gabungan seperti
  himpunan dari kedua sisi (entri `preserves` yang digabung tetap berupa
  deklarasi dan tidak dengan sendirinya membuktikan pelestarian perilaku).
- **`foundation`**: foundation yang lebih spesifik di bawah
  `directly_subsumed_by` (`Mltt ⊑ Cic`, `Hott ⊑ Cubical`).
- **`at_tier`**: irisan tingkat (`compose_tiers`); tingkat konkret
  mempersempit himpunan `MultiTier`, dan dua himpunan `MultiTier`
  beririsan.
- **`stratum`**: meet pada `LFnd < LCls < LClsTop` (`LAbs` ditolak).
- **`lifecycle`**: lifecycle dengan peringkat lebih rendah
  (`min(A.rank, B.rank)` — komposisi hanya sematang anggotanya yang paling
  lemah).
- **`cve_closure`**: meet di seluruh sumbu (setiap sumbu tertutup hanya jika
  kedua sisi menutupnya; `verifiable_strategy` mengambil strategi dengan
  peringkat lebih rendah).
- **`strict`**: AND logis (`A.strict && B.strict`).
- **`capability_fields`**: `CapabilityFieldPresence { requires: false,
  exposes: false }` karena komposisi menurunkan nilai alih-alih menulis
  deklarasi baru.

Setiap capability dalam `B.requires` yang tidak ada di `A.exposes`
menolak `A ⊗ B` dengan
[`AP-018 MissingHandoff`](../anti-patterns/articulation.md#ap-018).
Pada tingkat badan cog dan multi-lompatan,
[`AP-001 CapabilityEscalation`](../anti-patterns/classical.md#ap-001) dan
[`AP-022 CapabilityLaundering`](../anti-patterns/articulation.md#ap-022)
menjaga dari penggunaan badan yang tidak dideklarasikan dan eskalasi
hak istimewa multi-lompatan.

## 5. Hukum asosiatif {#5-the-associativity-law}

Komposisi arsitektural dimaksudkan bersifat **asosiatif** untuk tigaan
yang kompatibel secara berpasangan:

```text
   (A ⊗ B) ⊗ C   ≡   A ⊗ (B ⊗ C)
```

Pengelompokan tanda kurung yang berbeda pada tigaan yang kompatibel
harus menghasilkan kesepakatan pada bidang shape yang dihasilkan
(`foundation`, `stratum`, `tier`, `strict`, `lifecycle`). Hal ini sangat
penting terutama ketika makro atau alur build multi-cog merakit
komposisi secara mekanis.

Di sisi Verum, `core.architecture.composition` mendeklarasikan jembatan
pelepasan kernel `kernel_arch_composition_associative`; di sisi kernel,
pengujian unit dan properti atas `verum_kernel::arch_composition` menguji
aljabar metadata secara langsung (pengujian properti memvalidasi perilaku
metadata aljabar alih-alih membuktikan penyempurnaan perilaku dari
implementasi yang dikomposisi). Kegagalan bukanlah kode `AP-NNN` terpisah
dalam katalog 46 pola kanonik (`AP-001`..`AP-046`) — ia langsung
menggagalkan rangkaian pengujian komposisi kernel.

## 6. Elemen identitas {#6-the-identity-element}

Shape unit trivial adalah `shape_default_for_unannotated()`
(`verum_kernel::arch::Shape::default_for_unannotated()`):

- `exposes: []`, `requires: []`, `preserves: []`, `consumes: []`,
  `composes_with: []`
- `at_tier: Tier.MultiTier([Tier.Interp, Tier.Aot])`
- `foundation: Foundation.ZfcTwoInacc`
- `stratum: MsfsStratum.LFnd`
- `strict: false`, `declarations: Maybe.None`

Mengomposisi dua shape bawaan berhasil secara trivial (`compose(u, u)`
mengembalikan `CompositionResult.Composed(...)`), dan mengomposisi cog
yang tidak dianotasi dengan shape ZFC/LFnd yang kompatibel tidak
menambahkan persyaratan atau eksposur capability baru.

## 7. Komposisi paket cog vs komposisi pohon sumber {#7-cog-package-composition-vs-source-tree-composition}

Bidang `composes_with` berbasis *nama cog*, bukan berbasis jalur berkas.
Aturan komposisional yang sama berlaku baik cog yang dikomposisi berada di:

- Pohon sumber yang sama (cog lokal).
- Dependensi ruang kerja (cog saudara).
- Paket cog yang diambil dari registri (cog jarak jauh).

Pemeriksa arsitektural menelusuri graf nama cog terlepas dari tata letak
berkas fisik, menjaga deklarasi komposisi tetap invarian terhadap
perpindahan berkas atau repositori.

## 8. Disiplin komposisi transitif {#8-the-transitive-composition-discipline}

Sebuah pertanyaan halus: *jika `A` berkomposisi dengan `B`, dan `B`
berkomposisi dengan `C`, bagaimana `C` memengaruhi `A`?*

Dua mekanisme yang berbeda berlaku:

- **Permukaan capability**: dalam `A ⊗ B`, capability dari `A.exposes`
  yang dikonsumsi oleh `B.requires` menjadi serah terima internal dan
  keluar dari daftar `exposes` hasil komposisi; capability yang tidak
  diekspos ulang oleh `B` tetap terenkapsulasi di balik `Boundary` milik
  `B` (`messages_in` / `messages_out`).
- **Disiplin sejawat transitif**: penelusur sejawat transitif
  (`verum_kernel::arch_transitive::for_each_transitive_peer`, dibatasi
  pada kedalaman `32`) tetap menelusuri `A → B → C` sepanjang sisi
  `composes_with` untuk menangkap regresi lifecycle multi-lompatan
  ([`AP-024 TransitiveLifecycleRegression`](../anti-patterns/articulation.md#ap-024))
  dan penurunan tingkat foundation multi-lompatan
  ([`AP-019 FoundationDowngrade`](../anti-patterns/articulation.md#ap-019)).

Enkapsulasi menyembunyikan capability internal dari pemanggil hulu, namun
tidak pernah menyembunyikan foundation yang lebih lemah atau lifecycle
yang belum terbukti dari penelusur audit transitif.

## 9. composes_with dan Lifecycle CVE {#9-composeswith-and-cve-lifecycle}

Mendeklarasikan sejawat dalam `composes_with` bertindak sebagai rujukan
dalam pengertian [CVE](../cve/overview.md). Tiga konsekuensi langsung dan
transitif menyusul:

1. **Pengurutan lifecycle** — peringkat `Lifecycle` setiap sejawat
   langsung `B` harus `≥` peringkat `A` (jika tidak, `AP-009
   LifecycleRegression`), dan setiap sejawat yang dapat dijangkau secara
   transitif pada kedalaman `≥ 2` juga harus memenuhi `rank ≥ A.rank`
   (jika tidak, `AP-024 TransitiveLifecycleRegression`). Merujuk cog
   `Retracted` `[✗]` dari lifecycle aktif mana pun memicu
   `AP-033 RetractedCitationUse`.
2. **Kompatibilitas foundation** — `Foundation` milik `B` harus sama
   dengan atau tercakup langsung bersama `A` (jika tidak, `AP-005
   FoundationDrift` secara langsung, atau `AP-019 FoundationDowngrade`
   secara transitif).
3. **Admisibilitas stratum** — tidak satu pun sisi boleh mendeklarasikan
   `MsfsStratum.LAbs` (`AP-011 AbsoluteBoundaryAttempt`).

Oleh karena itu, aljabar komposisi *bukanlah* monoid bebas — ia dibatasi
oleh aturan admisibilitas per sumbu.

## 10. Mesin operasional — `core.architecture.composition` {#10-the-operational-engine-core-architecture-composition}

Pembahasan di atas mencakup permukaan *deklaratif* — bidang
`composes_with`, aturan admisibilitas, dan hukum konservasi. ATS-V juga
mengekspos permukaan *operasional* sebagai cog sisi Verum
`core.architecture.composition`, yang mencerminkan modul sisi kernel
`verum_kernel::arch_composition`.

Permukaan operasional mengekspos:

```verum
public type CompositionResult is
    | Composed(ModuleShape)
    | Rejected(List<AntiPatternViolation>);

public fn composition_result_is_composed(r: CompositionResult) -> Bool;
public fn composition_result_tag(r: CompositionResult) -> Text;
public fn composition_result_violation_count(r: CompositionResult) -> Int;

@kernel_discharge("kernel_arch_composition_engine")
public axiom kernel_arch_composition_engine() -> Bool;

@kernel_discharge("kernel_arch_composition_associative")
public axiom kernel_arch_composition_associative() -> Bool;
```

Mesin kernel `verum_kernel::arch_composition::compose` dipanggil di
sepanjang rantai multi-modul oleh `verify_composition_chain` dalam
`verum_kernel::arch_phase` (dicerminkan oleh
[`core.architecture.phase`](../operationalisation.md#2-6-core-architecture-phase)).
Untuk setiap langkah `(A, B)` dalam rantai, `compose(A, B)` mengevaluasi
empat aturan metadata berpasangan:

1. Aliran capability (`B.requires ⊆ A.exposes`, jika tidak `AP-018 MissingHandoff`).
2. Kompatibilitas foundation (`directly_subsumed_by`, jika tidak `AP-005 FoundationDrift`).
3. Kompatibilitas tingkat (`tier_compatible_with`, jika tidak `AP-004 TierMixing`).
4. Admisibilitas stratum (tidak satu pun sisi berupa `LAbs`, jika tidak `AP-011 AbsoluteBoundaryAttempt`).

Asiklisitas (`AP-003 DependencyCycle` dan
`CorpusInvariant.NoCircularDependencies`) ditegakkan pada tingkat graf dan
korpus tempat graf `composes_with` lengkap tersedia. Jika berhasil,
`compose` mengembalikan `CompositionResult.Composed(merged_shape)`; jika
gagal, ia mengembalikan `CompositionResult.Rejected(violations)` yang
membawa kode stabil dari katalog 46 pola kanonik (`AP-001`..`AP-046`).

`compose` memeriksa metadata arsitektural yang diberikan; ia tidak
memeriksa badan implementasi, membuktikan penyempurnaan perilaku, atau
menetapkan korespondensi kepemilikan waktu jalan.

## 11. Referensi silang {#11-cross-references}

- [Primitif Capability](./capability.md) — apa yang mengalir melalui
  komposisi.
- [Primitif Lifecycle](./lifecycle.md) — disiplin peringkat yang harus
  dihormati komposisi.
- [Primitif Foundation](./foundation.md) — profil meta-teoretis yang harus
  dihormati komposisi.
- [Primitif Stratum](./stratum.md) — stratum admisibilitas logis yang harus
  dihormati komposisi.
- [Primitif Boundary](./boundary.md) — disiplin lalu lintas tepi, tempat
  transit komposisi berlangsung.
- [Shape](./shape.md) — pembawa agregat.
- [Corpus](./corpus.md) — invarian lintas-cog dan penelusur sejawat
  transitif.
- [Adjunctions](../adjunctions.md) — empat pasangan adjoin kanonik pada graf
  pemfaktoran ulang.
- [Permukaan operasionalisasi](../operationalisation.md) — katalog lengkap
  pembantu data murni dan pin kesahihan.
- [Pengujian pin lintas-sisi](../cross-side-pin.md) — disiplin
  penyelarasan.
- [Anti-pola AP-003 DependencyCycle](../anti-patterns/classical.md#ap-003).
- [Anti-pola AP-008 ResourceStraddling](../anti-patterns/classical.md#ap-008).
- [Anti-pola AP-009 LifecycleRegression](../anti-patterns/classical.md#ap-009).
- [Anti-pola AP-018 MissingHandoff](../anti-patterns/articulation.md#ap-018).
