---
sidebar_position: 6
title: "Foundation — profil metateoretis"
description: "Primitif Foundation: ZfcTwoInacc, Hott, Cubical, Cic, Mltt, Eff, dan CustomFoundation — setiap cog mendeklarasikan profil fondasional yang menjadi sandaran korpus pembuktiannya."
slug: "/id/docs/architecture-types/primitives/foundation"
locale: "id"
canonicalId: "architecture-types/primitives/foundation"
canonicalSha256: "aef57ac7ef4c4b2b"
---

# Foundation — profil metateoretis {#foundation-meta-theoretic-profile}

Sebuah **foundation** (fondasi) dalam ATS-V adalah profil metateoretis yang menjadi
sandaran korpus pembuktian suatu cog. Mekanisme verifikasi Verum mengakui
berbagai fondasi, dan tidak setiap pasangan secara otomatis
kompatibel — menyusun dua cog yang fondasinya saling bertentangan
tanpa jembatan funktor eksplisit memicu
[`AP-005 FoundationDrift`](../anti-patterns/classical.md#ap-005).

Primitif Foundation menjawab *"di bawah semesta matematika mana
korpus pembuktian cog ini hidup?"*. Kutipan lintas fondasi
dan profil fondasi dapat diaudit melalui
`verum audit --framework-axioms`, `verum audit --foundation-profiles`,
`verum audit --framework-conflicts`, dan `verum audit --arch-corpus`.

## 1. Varian Foundation {#1-the-foundation-variant}

```verum
public type Foundation is
    | ZfcTwoInacc
    | Hott
    | Cubical
    | Cic
    | Mltt
    | Eff
    | CustomFoundation(Text, Text);   // (name, framework_corpus)
```

Enam profil kanonis ditambah pintu keluar kustom (dicerminkan di sisi
kernel sebagai `verum_kernel::arch::Foundation::Custom { name,
framework_corpus }`):

| Foundation | Tag (`foundation_tag`) | Pembacaan | Penggunaan umum |
|------------|------------------------|-----------|-----------------|
| **`ZfcTwoInacc`** | `"zfc_two_inacc"` | Teori himpunan Zermelo-Fraenkel + 2 kardinal tak terakses kuat | Bawaan. Aturan kernel Verum terbukti andal di bawah profil ini. |
| **`Hott`** | `"hott"` | Teori Tipe Homotopi (Univalent Foundations) | Tipe induktif tingkat tinggi, ekuivalensi-sebagai-kesamaan. |
| **`Cubical`** | `"cubical"` | Teori Tipe Kubikal | Interpretasi komputasional dari tipe lintasan HoTT. |
| **`Cic`** | `"cic"` | Kalkulus Konstruksi Induktif | Teori tipe induktif dependen bergaya Coq/Rocq. |
| **`Mltt`** | `"mltt"` | Teori Tipe Martin-Löf | Inti intuisionistik dari teori tipe dependen. |
| **`Eff`** | `"eff"` | Topos Efektif | Topos keterrealisasian Hyland (semantik keterrealisasian konstruktif). |
| **`CustomFoundation(name, framework_corpus)`** | `"custom"` | Khusus proyek | Fondasi yang didefinisikan pengguna yang mengutip korpus kerangka kerja terdaftar. |

## 2. Bawaan — `ZfcTwoInacc` {#2-the-default-zfctwoinacc}

Ketika `@arch_module(...)` tidak menentukan sebuah foundation,
kompilator menggunakan `Foundation.ZfcTwoInacc` sebagai bawaan. Ini adalah
fondasi tempat:

- Aturan kernel Verum dibuktikan keandalannya.
- Hierarki semesta kernel basis tepercaya dapat diinterpretasikan.
- Diagnostik refleksi berhingga dari menara refleksi dilunasi.

### Konvensi penggunaan tag {#tag-usage-convention}

Tipe varian `Foundation` memiliki tujuh konstruktor, sementara
`ZfcTwoInacc` adalah tag standar di seluruh `core/` — termasuk
`core/math/hott.vr` dan `core/math/cubical.vr`. Modul-modul tersebut *mengekspos*
primitif HoTT dan kubikal, tetapi sumber `.vr`-nya sendiri
diimplementasikan dalam metateori ZFC standar milik Verum.

Varian kanonis non-ZFC (`Hott`, `Cubical`, `Cic`, `Mltt`,
`Eff`) dicadangkan bagi cog yang semantik `.vr`-nya sendiri membutuhkan
aksioma fondasi tersebut untuk keandalannya. Dalam `verum_kernel::arch_anti_pattern`,
mengklaim fondasi yang bertentangan dengan aksioma yang dikutip berkorespondensi dengan
[`AP-023 FoundationForgery`](../anti-patterns/articulation.md#ap-023)
(saat ini dijalankan dalam pengujian/probe kernel; `foundation_forgeries`
belum diisi oleh `phase_ats_v` atau `verum audit --arch-corpus`).

## 3. Tabel kompatibilitas fondasi {#3-foundation-compatibility-table}

`foundation_directly_subsumed_by(src, target)` (yang mencerminkan
`verum_kernel::arch::Foundation::directly_subsumed_by`) hanya mengenali
identitas ditambah dua inklusi kanonis asimetris tanpa
jembatan eksplisit:

| `src` | `target` | Justifikasi |
|-------|----------|-------------|
| `F` | `F` (`F` kanonis mana pun) | Identitas (refleksivitas) |
| `Mltt` | `Cic` | CIC menaungi Teori Tipe Martin-Löf (MLTT + keluarga induktif) |
| `Hott` | `Cubical` | Teori Tipe Kubikal menaungi Book HoTT |

`foundation_directly_subsumed_by` sengaja bersifat **asimetris**:
`foundation_directly_subsumed_by(Cic, Mltt)` bernilai `false`, dan
`foundation_directly_subsumed_by(Cubical, Hott)` bernilai `false` (dipasak oleh
`foundation_canonical_inclusions_hold()` di `core.architecture.types`).

Saat menyusun dua cog `A` dan `B`, `check_foundation_drift`
(`AP-005`), `compose(A, B)`, dan `CorpusInvariant.FoundationConsistency`
menerima pasangan tersebut jika dan hanya jika `A.foundation == B.foundation` atau
penaungan langsung berlaku pada salah satu arah (`Mltt ↔ Cic`, `Hott ↔ Cubical`).
Semua pasangan lintas paradigma — seperti `ZfcTwoInacc ↔ Hott`,
`ZfcTwoInacc ↔ Cic`, `ZfcTwoInacc ↔ Mltt`, atau pasangan mana pun yang melibatkan
`CustomFoundation` — memerlukan jembatan funktor eksplisit.

## 4. Menjembatani fondasi — `@framework(bridge_corpus, ...)` dan `@arch_corpus` {#4-bridging-foundations-framework-bridgecorpus-and-archcorpus}

Ketika dua cog dalam fondasi yang tidak kompatibel perlu disusun bersama, ATS-V
mendokumentasikan sambungan lintas fondasi melalui dua permukaan atribut:

1. **Penanda kutipan pada aksioma atau teorema penjembatan** melalui
   `@framework(bridge_corpus, "...")`:

```verum
@framework(bridge_corpus, "Voevodsky 2014 — simplicial set model of UF (Hott → ZfcTwoInacc)")
public axiom lift_hott_to_zfc() -> Bool;
```

2. **Deklarasi jembatan tingkat korpus** melalui
   `@arch_corpus(foundation_bridges: [...])` (diurai oleh
   `verum_kernel::arch_parse::parse_arch_corpus`, yang saat ini belum
   memiliki pemanggil kompilator/CLI di luar pengujian unit kernel):

```verum
@arch_corpus(
    invariants: [
        CorpusInvariant.NoCircularDependencies,
        CorpusInvariant.FoundationConsistency,
        CorpusInvariant.NoLAbsClaim,
        CorpusInvariant.CapabilityClosure,
    ],
    foundation_bridges: [
        ("my_app.research.eq_proofs", "hott_to_zfc_simplicial_bridge"),
    ],
)
module my_app.root;
```

Catatan tentang pengkabelan pemeriksa saat ini:

- `@framework(bridge_corpus, "...")` muncul di
  `verum audit --framework-axioms` dan
  `verum audit --foundation-profiles` sebagai bagian dari batas tepercaya
  proyek yang dapat dibaca mesin, sehingga membuat teorema interpretasi
  menjadi eksplisit bagi auditor.
- Baik `check_foundation_drift` (`AP-005`) maupun
  `check_foundation_consistency` (`CorpusInvariant.FoundationConsistency`)
  tidak menekan pasangan fondasi yang tidak kompatibel berdasarkan
  `foundation_bridges` atau `@framework(bridge_corpus, ...)` saat ini;
  penekanan sadar-jembatan otomatis belum dihubungkan ke dalam kompilator
  atau CLI.

## 5. Mengapa fondasi penting — konsekuensi keandalan {#5-why-foundations-matter-soundness-consequences}

Dua alasan mengapa ATS-V melacak fondasi secara eksplisit alih-alih mengizinkan
komposisi lintas fondasi secara sembarang:

### 5.1 Fondasi yang berbeda memiliki aksioma yang tidak kompatibel {#5-1-different-foundations-have-incompatible-axioms}

Aksioma univalensi Voevodsky berlaku di `Hott` dan `Cubical` tetapi tidak
kompatibel dengan UIP (ketunggalan bukti identitas) dalam pengaturan klasik
`MlttUip` / `Cic`. Menyusun cog yang bergantung pada univalensi dengan cog yang
bergantung pada UIP tanpa isolasi atau jembatan eksplisit akan menurunkan
kontradiksi.

Primitif Foundation mencegah komposisi lintas paradigma secara diam-diam,
menangkap sisi langsung melalui
[`AP-005 FoundationDrift`](../anti-patterns/classical.md#ap-005) dan
rantai multilompatan (`depth ≥ 2`) melalui
[`AP-019 FoundationDowngrade`](../anti-patterns/articulation.md#ap-019).

### 5.2 Fondasi yang berbeda memiliki hierarki semesta yang berbeda {#5-2-different-foundations-have-different-universe-hierarchies}

`ZfcTwoInacc` memodelkan semesta melalui dua kardinal tak terakses kuat
(`κ₁ < κ₂`), sedangkan `Cic`, `Mltt`, dan `Hott` membawa disiplin
kumulativitas dan polimorfisme semesta yang berbeda. Mencampurkan asumsi semesta
lintas fondasi tanpa interpretasi eksplisit
menghasilkan penalaran tingkat semesta yang tidak andal.

## 6. Mengaudit fondasi dan kutipan kerangka kerja {#6-auditing-foundations-and-framework-citations}

Empat flag `verum audit` memeriksa permukaan fondasional proyek:

- **`verum audit --framework-axioms`** — merinci setiap penanda
  `@framework(name, "citation")` yang dilekatkan pada deklarasi `axiom`, `theorem`,
  `lemma`, dan `corollary`, dikelompokkan berdasarkan nama kerangka kerja:

```text
$ verum audit --framework-axioms

Framework-axiom trusted boundary
────────────────────────────────────────
  Parsed 42 .vr file(s), skipped 0 unparseable file(s).

  Found 4 marker(s) across 2 framework(s):

  ▸ bridge_corpus (1 marker)
    · axiom lift_hott_to_zfc  —  Voevodsky 2014 — simplicial set model of UF  (src/bridges/hott_to_zfc.vr)

  ▸ lurie_htt (3 markers)
    · axiom sheafification_is_topos  —  HTT 6.2.2.7  (src/category.vr)
    · axiom adjoint_functor_thm      —  HTT 5.5.2.9  (src/category.vr)
    · axiom accessible_inf_cat       —  HTT 5.4.2    (src/category.vr)
```

- **`verum audit --foundation-profiles`** — mengklasifikasikan setiap
  kutipan `@framework(...)` ke dalam fondasi logis yang mendasarinya
  (`FoundationProfile` di `verum_kernel::foundation_profile`), mencetak
  jumlah per fondasi dan nama kerangka kerja yang belum terselesaikan, menandai
  pasangan yang tidak kompatibel (seperti UIP ⊥ univalensi), dan menulis
  `target/audit-reports/foundation-profiles.json`.
- **`verum audit --framework-conflicts`** — memeriksa nama kerangka kerja yang dikutip
  yang berbeda terhadap matriks ketidakkompatibilitas yang diketahui dan keluar dengan
  kode bukan nol jika ada konflik.
- **`verum audit --arch-corpus`** — melaporkan tag `@arch_module(foundation: ...)`
  yang dideklarasikan setiap cog beranotasi beserta pelanggaran `AP-005` / `AP-019`
  lintas cog di
  `target/audit-reports/arch-corpus.json`.

## 7. Fondasi kustom {#7-custom-foundations}

Proyek yang memerlukan fondasi di luar enam profil kanonis
membangun `Foundation.CustomFoundation(name, framework_corpus)` di sisi
Verum (mencerminkan `verum_kernel::arch::Foundation::Custom { name,
framework_corpus }`):

```verum
mount core.architecture.types.{Foundation, foundation_tag};

public fn lambda_pi_foundation() -> Foundation {
    Foundation.CustomFoundation(
        "lambda_pi_modulo",
        "Cousineau-Dowek 2007 — lambda-Pi calculus modulo",
    )
}
```

Fondasi kustom:

- Membawa `name` yang dapat dibaca manusia dan kutipan `framework_corpus`,
  serta merender tag `"custom"` melalui `foundation_tag`.
- Bersifat **buram** terhadap `foundation_directly_subsumed_by` — setiap
  komposisi dengan fondasi lain memerlukan jembatan eksplisit.
- Memicu [`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039)
  saat dipasangkan dengan `Lifecycle.Theorem(...)` tanpa bidang
  `declarations.anchoring` eksplisit (karena fondasi kustom berada di luar
  enam profil domain CHL).

**Batasan parser:** `verum_kernel::arch_parse::parse_foundation`
menerima enam varian kosong kanonis (`ZfcTwoInacc`,
`Hott`, `Cubical`, `Cic`, `Mltt`, `Eff`) dalam `@arch_module(foundation: ...)`.
Cog yang beroperasi di bawah fondasi kustom mengutip korpus eksternalnya melalui
`@framework(<corpus>, "<citation>")` bersama dengan nilai terprogram
`Foundation.CustomFoundation(...)`.

## 8. Anti-pola fondasi {#8-foundation-anti-patterns}

Empat anti-pola menegakkan disiplin fondasi di seluruh deklarasi,
badan kode, dan graf lintas cog:

| Anti-pola | Cakupan | Pemicu |
|-----------|---------|--------|
| [`AP-005 FoundationDrift`](../anti-patterns/classical.md#ap-005) | Komposisi langsung | Menyusun dua cog yang fondasinya tidak sama dan tidak dinaungi secara langsung (`Mltt → Cic`, `Hott → Cubical`) tanpa jembatan |
| [`AP-019 FoundationDowngrade`](../anti-patterns/articulation.md#ap-019) | Multilompatan (`depth ≥ 2`) | Rantai `composes_with` transitif mencapai fondasi yang tidak kompatibel tanpa jembatan |
| [`AP-023 FoundationForgery`](../anti-patterns/articulation.md#ap-023) | Deklarasi ↔ kutipan | `Shape.foundation` yang dideklarasikan bertentangan dengan aksioma kerangka kerja yang dikutip (predikat kernel dijalankan oleh pengujian/probe; `foundation_forgeries` belum dihubungkan di kompilator/CLI) |
| [`AP-026 FoundationContentMismatch`](../anti-patterns/articulation.md#ap-026) | Deklarasi ↔ badan | Badan mengutip konstruksi dari fondasi asing yang tidak dinaungi secara langsung oleh `Shape.foundation` |

Selain itu, [`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039)
mewajibkan setiap cog `[T]` `Theorem` di luar enam fondasi domain CHL
untuk mendeklarasikan `declarations.anchoring` secara eksplisit.

## 9. Contoh terapan — proyek multifondasi {#9-worked-example-multi-foundation-project}

Sebuah proyek yang menggabungkan cog produksi berbasis ZFC, cog riset
berbasis HoTT, dan jembatan korpus eksplisit:

```verum
// Production cog — ZFC-grounded
@arch_module(
    lifecycle:  Lifecycle.Definition,
    foundation: Foundation.ZfcTwoInacc,
)
module my_app.production.payment;

// Research cog — HoTT-grounded
@arch_module(
    lifecycle:  Lifecycle.Conditional(["univalence axiom admitted"]),
    foundation: Foundation.Hott,
)
module my_app.research.eq_proofs;

// Bridge cog — explicit framework citation
@arch_module(
    lifecycle:  Lifecycle.Postulate("Voevodsky 2014 · simplicial set model"),
    foundation: Foundation.ZfcTwoInacc,
)
module my_app.bridges.hott_to_zfc;

@framework(bridge_corpus, "Voevodsky 2014 — simplicial set model (Hott → ZfcTwoInacc)")
public axiom interpret_hott_in_zfc() -> Bool;
```

`verum audit --arch-corpus` merinci fondasi yang dideklarasikan setiap cog
(menandai sejawat lintas fondasi yang tidak dijembatani melalui `AP-005` / `AP-019`),
sementara `verum audit --framework-axioms` dan
`verum audit --foundation-profiles` menampilkan kutipan penumpu beban
`@framework(bridge_corpus, ...)`. (`@arch_corpus(foundation_bridges: ...)`
diurai oleh `verum_kernel::arch_parse::parse_arch_corpus` dalam pengujian
kernel dan belum dihubungkan untuk menekan `AP-005` di CLI.)

## 10. Referensi silang {#10-cross-references}

- [Primitif Lifecycle](./lifecycle.md) — taksonomi 7 simbol CVE
  yang disusun berdampingan dengan Foundation.
- [Primitif Stratum](./stratum.md) — stratum keterterimaan logis
  yang dipasangkan dengan Foundation.
- [Shape](./shape.md) — pembawa agregat.
- [Anti-pola AP-005 FoundationDrift](../anti-patterns/classical.md#ap-005).
- [Anti-pola AP-019 FoundationDowngrade](../anti-patterns/articulation.md#ap-019).
- [Anti-pola AP-023 FoundationForgery](../anti-patterns/articulation.md#ap-023).
- [Anti-pola AP-026 FoundationContentMismatch](../anti-patterns/articulation.md#ap-026).
- [Verifikasi → aksioma kerangka kerja](../../verification/framework-axioms.md)
  — mekanisme kutipan dan inventaris `@framework(...)`.
- [Verifikasi → menara refleksi](../../verification/reflection-tower.md)
  — hierarki metateoretis tempat Foundation berpartisipasi.
