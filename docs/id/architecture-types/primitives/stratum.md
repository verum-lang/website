---
sidebar_position: 8
title: "Stratum — stratum keterterimaan logis"
description: "Primitif MsfsStratum: profil keterterimaan logis sebuah cog (LFnd / LCls / LClsTop / LAbs — konstruktif / klasik / klasik+refleksi / absolut). LAbs tidak dapat diterima tanpa syarat menurut AFN-T α (AP-011)."
slug: "/id/docs/architecture-types/primitives/stratum"
locale: "id"
canonicalId: "architecture-types/primitives/stratum"
canonicalSha256: "32ffea82b3b72ca3"
---

# Stratum — stratum keterterimaan logis {#stratum-logical-admissibility-stratum}

Sebuah **stratum** dalam ATS-V adalah **profil keterterimaan logis**
sebuah cog: prinsip penalaran mana yang diizinkan digunakan oleh isinya,
dan bagaimana ia berkomposisi melintasi kisi stratum. Primitif stratum
menjawab *"seberapa besar komitmen logis yang dibawa cog ini?"*

:::info{title="Peminjaman nama — bukan stratifikasi MSFS dari 𝔐"}
Nama varian `LFnd` / `LCls` / `LClsTop` / `LAbs` dipinjam dari MSFS
([Sereda 2026, DOI 10.5281/zenodo.19755781](https://doi.org/10.5281/zenodo.19755781)),
tetapi stratum ATS-V mengukur **hal yang berbeda**. Dalam MSFS yang
sesungguhnya, strata mengklasifikasikan objek ruang moduli `𝔐`
**berdasarkan peran** — `L_Fnd` = Fondasi kaya (R1)–(R5), `L_Cls` =
*pengklasifikasi* (M1)–(M5) (kerangka meta seperti ∞-cosmos atau
Univalent Foundations, bukan "sistem klasik"), `L_Cls^⊤` = pengklasifikasi
maksimal — sedangkan stratum ATS-V memeringkat *komitmen penalaran*
sebuah cog: konstruktif → klasik → klasik + refleksi → absolut. Kedua
tangga tersebut hanya bersentuhan di puncak: `LAbs` tidak dapat diterima
di sini *karena* AFN-T membuktikan `L_Abs = ∅` di sana. Untuk koordinat
MSFS sebuah teorema yang setia pada makalah, lihat
[Koordinat MSFS](../../verification/msfs-coord.md).
:::

```verum
public type MsfsStratum is
    | LFnd
    | LCls
    | LClsTop
    | LAbs;
```

Empat strata, dalam urutan meningkatnya komitmen logis:

| Stratum | Tag (`stratum_tag`) | Pembacaan | Keterterimaan (`stratum_is_admissible`) |
|---------|---------------------|-----------|-----------------------------------------|
| **`LFnd`** | `"l_fnd"` | Tingkat fondasional — isi berbasis konstruktif | `true` (bawaan) |
| **`LCls`** | `"l_cls"` | Tingkat klasik — prinsip penalaran klasik | `true` |
| **`LClsTop`** | `"l_cls_top"` | Tingkat klasik-atas — penalaran klasik dengan refleksi tingkat atas | `true` |
| **`LAbs`** | `"l_abs"` | Tingkat absolut — kuantifikasi absolut / reflektif | `false` — **tidak dapat diterima tanpa syarat** menurut AFN-T α (Teorema MSFS 5.1) |

## 1. Mengapa stratifikasi? {#1-why-a-stratification}

Disiplin MSFS mengatasi masalah mendasar dalam fondasi formal: saat
Anda naik dalam kekuatan teori-pembuktian, Anda memperoleh prinsip
penalaran yang lebih kuat tetapi juga komitmen meta-teoretis yang lebih
kuat. Stratifikasi eksplisit menjaga konten yang kuat tetap *dapat dialamatkan*
sambil mencegah klaim yang tidak terkualifikasi mencapai batas absolut yang
mustahil.

`MsfsStratum` milik Verum menjadikan stratifikasi ini kelas satu. Stratum
sebuah cog dideklarasikan dalam `@arch_module(stratum: ...)` dan ditegakkan oleh
[`AP-011 AbsoluteBoundaryAttempt`](../anti-patterns/articulation.md#ap-011)
serta invarian korpus [`NoLAbsClaim`](./corpus.md#2-3-nolabsclaim).

## 2. Keempat stratum secara mendetail {#2-the-four-strata-in-detail}

### 2.1 `LFnd` — fondasional {#2-1-lfnd-foundational}

Tingkat dasar. Isi di sini:

- Menggunakan penalaran konstruktif tanpa aksioma klasik (LEM, AC).
- Dapat diterima di bawah setiap profil `Foundation`.

Ini adalah stratum bawaan dalam `shape_default_for_unannotated()`.
Sebagian besar cog aplikasi dan pustaka standar tetap berada di `LFnd`.

### 2.2 `LCls` — klasik {#2-2-lcls-classical}

Tingkat klasik. Isi di sini:

- Dapat menggunakan prinsip klasik (seperti LEM atau AC).
- Berpasangan secara alami dengan fondasi klasik (`ZfcTwoInacc`, `Cic`).
- Di bawah fondasi yang murni konstruktif (`Hott`, `Cubical`), asumsi
  klasik sebaiknya diisolasi sebagai kondisi atau jembatan eksplisit.

### 2.3 `LClsTop` — klasik dengan refleksi tingkat atas {#2-3-lclstop-classical-with-top-level-reflection}

Tingkat klasik-atas menambahkan refleksi tingkat atas — penalaran atas
prinsip refleksi di puncak tangga yang dapat diterima:

- Menggabungkan prinsip klasik dengan pelepasan menara refleksi
  (lihat [menara refleksi](../../verification/reflection-tower.md)).
- Merupakan stratum tertinggi yang dapat diterima dalam ATS-V
  (`stratum_is_admissible(LClsTop) == true`).

### 2.4 `LAbs` — absolut {#2-4-labs-absolute}

Tingkat absolut merepresentasikan kuantifikasi absolut tanpa batas, yang
oleh AFN-T α (Teorema MSFS 5.1) dibuktikan kosong secara seragam
(`L_Abs = ∅`):

- `stratum_is_admissible(MsfsStratum.LAbs)` mengembalikan `false` tanpa
  syarat (dikunci oleh `stratum_l_abs_unique_inadmissible()` dalam
  `core.architecture.types` dan `msfs_stratum_l_abs_is_inadmissible` dalam
  `verum_kernel::arch`).
- Mendeklarasikan `stratum: MsfsStratum.LAbs` gagal tanpa syarat pada
  [`AP-011 AbsoluteBoundaryAttempt`](../anti-patterns/articulation.md#ap-011)
  dengan tingkat keparahan `Error` dan invarian korpus
  [`CorpusInvariant.NoLAbsClaim`](./corpus.md#2-3-nolabsclaim).

Varian ini ada dalam `MsfsStratum` tepatnya agar upaya mengklaim batas
absolut dapat direpresentasikan, diurai, dan ditolak secara deterministik
oleh pemeriksa alih-alih diabaikan secara diam-diam.

## 3. Pemeriksaan keterterimaan stratum {#3-the-stratum-admissibility-check}

[`AP-011 AbsoluteBoundaryAttempt`](../anti-patterns/articulation.md#ap-011)
(`verum_kernel::arch_anti_pattern::check_stratum_admissible`) aktif pada
tingkat keparahan `Error` kapan pun sebuah cog mendeklarasikan
`stratum: MsfsStratum.LAbs`:

```verum
// ERROR: triggers ATS-V-AP-011 AbsoluteBoundaryAttempt (stratum = l_abs)
@arch_module(stratum: MsfsStratum.LAbs)
module my_app.invalid_absolute;
```

Ringkasan diagnostik:

```text
error: [ATS-V ATS-V-AP-011] AbsoluteBoundaryAttempt (in `my_app.invalid_absolute`): Inadmissible MSFS stratum: l_abs
note: MSFS Theorem 5.1 (AFN-T α) proves L_Abs is empty. No cog can legitimately declare stratum = LAbs.
note: Suggested fix: Choose stratum from {LFnd, LCls, LClsTop}.
```

Perbaikannya selalu memilih stratum yang dapat diterima dari
`{MsfsStratum.LFnd, MsfsStratum.LCls, MsfsStratum.LClsTop}` yang sesuai
dengan disiplin penalaran cog yang sebenarnya.

## 4. Mengapa `LAbs` tidak memiliki pengecualian — pembantu dan komposisi {#4-why-labs-has-no-override-helpers-and-composition}

Tidak seperti panggilan lintas-tingkat (`@bridge_tier`) atau sambungan
lintas-fondasi (`@framework(bridge_corpus, ...)`), `MsfsStratum.LAbs`
**tidak** mengizinkan atribut pengecualian atau jalur pintas sertifikat:
AFN-T α membuktikan bahwa stratum tersebut kosong, sehingga baik
pemeriksaan satu cog (`AP-011`) maupun pemeriksaan seluruh korpus
(`CorpusInvariant.NoLAbsClaim`) menolaknya tanpa syarat.

Di seluruh komposisi berpasangan `compose(A, B)` dalam
`verum_kernel::arch_composition`:

- Jika salah satu dari `A.stratum` atau `B.stratum` adalah `LAbs`, komposisi
  ditolak dengan `AP-011 AbsoluteBoundaryAttempt`.
- Jika tidak, shape hasil komposisi mengambil **meet** (`min`) pada rantai
  yang dapat diterima `LFnd < LCls < LClsTop`: misalnya, mengomposisikan
  cog `LFnd` dengan cog `LCls` menghasilkan `LFnd`.

Pembantu data murni dalam `core.architecture.types` (dicerminkan pada
`verum_kernel::arch::MsfsStratum`):

- `stratum_tag(s: MsfsStratum) -> Text` — `"l_fnd"`, `"l_cls"`,
  `"l_cls_top"`, `"l_abs"`.
- `stratum_is_admissible(s: MsfsStratum) -> Bool` — `false` untuk `LAbs`,
  `true` untuk `LFnd`, `LCls`, `LClsTop`.
- `stratum_l_abs_unique_inadmissible() -> Bool` — pengunci kesahihan yang
  menegaskan `LAbs` adalah satu-satunya varian yang tidak dapat diterima.

## 5. Audit koordinat-MSFS dan penyelarasan fondasi {#5-the-msfs-coordinate-and-foundation-alignment-audits}

Deklarasi `(Foundation, MsfsStratum)` per-cog milik ATS-V bekerja
bersama perangkat koordinat MSFS tingkat teorema milik Verum:

- **`verum audit --arch-corpus`** menelusuri setiap cog beranotasi,
  melaporkan tag `foundation` dan `stratum` masing-masing cog, dan
  menjalankan pemeriksaan anti-pola yang terhubung ke korpus — termasuk
  [`AP-011 AbsoluteBoundaryAttempt`](../anti-patterns/articulation.md#ap-011)
  (`LAbs` yang tidak dapat diterima) dan
  [`AP-005 FoundationDrift`](../anti-patterns/classical.md#ap-005) /
  [`AP-019 FoundationDowngrade`](../anti-patterns/articulation.md#ap-019)
  (ketidakcocokan fondasi lintas-cog). Pemeriksaan fondasi
  badan-terhadap-deklarasi
  [`AP-026 FoundationContentMismatch`](../anti-patterns/articulation.md#ap-026)
  berjalan di `phase_ats_v` kompilator (perhatikan bahwa
  `verum audit --arch-corpus` membiarkan `foreign_foundation_constructs`
  kosong).
- **`verum audit --coord`**, **`--coord-consistency`**, dan
  **`--no-coord`** menghitung dan memvalidasi koordinat MSFS tingkat
  teorema `(Framework, ν, τ)` atas suku-suku bukti (lihat
  [Koordinat MSFS](../../verification/msfs-coord.md)).

Disiplin pemasangan `(Foundation, Stratum)` yang direkomendasikan:

| Foundation | Stratum | Lifecycle Umum |
|------------|---------|----------------|
| `ZfcTwoInacc` | `LFnd` | Status apa pun yang dapat diterima (`Definition`, `Conditional`, `Postulate`, `Theorem` dengan penutupan CVE) |
| `ZfcTwoInacc` | `LCls` | `Definition` / `Conditional` / `Theorem` dengan asumsi klasik eksplisit |
| `ZfcTwoInacc` | `LClsTop` | `Postulate` / `Conditional` di bawah pelepasan menara refleksi |
| `Hott` / `Cubical` | `LFnd` | Konten univalen/kubikal konstruktif |
| Apa saja | `LAbs` | **Terlarang** (`AP-011` dan `CorpusInvariant.NoLAbsClaim`) |

## 6. Stratum dan pola pencampuran register {#6-stratum-and-the-register-mixing-pattern}

Stratum (`MsfsStratum`) dan
[`AP-006 RegisterMixing`](../anti-patterns/classical.md#ap-006) adalah
pemeriksaan yang berbeda namun saling melengkapi:

- **`MsfsStratum`** memeringkat *komitmen penalaran logis* suatu cog
  (`LFnd` / `LCls` / `LClsTop` / `LAbs` yang terlarang), ditegakkan oleh
  `AP-011` dan `CorpusInvariant.NoLAbsClaim`.
- **`AP-006 RegisterMixing`** menegakkan larangan register antifilosofis
  CVE L6 (`verum_kernel::arch_anti_pattern::check_register_mixing`):
  teorema formal tidak boleh menyitasi register epistemik terlarang
  (`ForbiddenRegisterKind`: `AuthoritativeAppeal`, `Phenomenological`,
  `Traditional`, `Interpretive`, `OntologicalDeclaration`) sebagai
  justifikasi penopang utama, terlepas dari stratum mana yang dapat
  diterima yang ditempati oleh cog tersebut.

Bahkan pada `LCls` atau `LClsTop`, justifikasi penopang utama harus
tetap bersifat struktural, dilepaskan oleh kernel, atau disitasi secara
formal melalui `@framework(...)`.

## 7. Perilaku stratum bawaan {#7-default-stratum-behaviour}

Cog tanpa bidang `stratum:` eksplisit secara bawaan bernilai
`MsfsStratum.LFnd` melalui `shape_default_for_unannotated()`. Ini adalah
tingkat yang dapat diterima paling konservatif — cog tetap bersifat
konstruktif secara bawaan dan masuk ke `LCls` atau `LClsTop` secara
eksplisit saat diperlukan.

## 8. Contoh terpadu — proyek multi-stratum {#8-worked-example-multi-stratum-project}

```verum
// LFnd-stratum: production code, constructive base
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LFnd,
    lifecycle:  Lifecycle.Definition,
)
module my_app.production.payment;

// LCls-stratum: classical content used in classical theorems
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LCls,
    lifecycle:  Lifecycle.Conditional(["LEM admitted at this stratum"]),
)
module my_app.classical.continuum_proof;

// LClsTop-stratum: classical with top-level reflection
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LClsTop,
    lifecycle:  Lifecycle.Postulate("Pohlers 2009 · iterated reflection"),
)
module my_app.advanced.reflection_proofs;
```

Audit korpus menelusuri setiap cog beranotasi dan mencetak fondasi,
stratum, mount, serta jumlah pelanggarannya:

```text
$ verum audit --arch-corpus

ATS-V whole-corpus cross-cog architectural analysis
─────────────────────────────────────────────────────
  N annotated cogs walked; 0 cross-cog violations.

  Cog                                       Foundation      Stratum    Mounts   Violations
  ────────────────────────────────────────  ──────────────  ─────────  ───────  ──────────
  my_app.production.payment                 zfc_two_inacc   l_fnd      0        0
  my_app.classical.continuum_proof          zfc_two_inacc   l_cls      0        0
  my_app.advanced.reflection_proofs         zfc_two_inacc   l_cls_top  0        0
```

Satu baris per cog, dengan kolom `Stratum` menampilkan tag kanonik
(`l_fnd`, `l_cls`, `l_cls_top`). Berikan `--format json` untuk memeriksa
atau mengagregasikan bidang `stratum` secara terprogram dari
`target/audit-reports/arch-corpus.json`.

Menjaga sebagian besar cog tetap di `LFnd` adalah garis dasar yang sehat;
naik ke `LCls` atau `LClsTop` harus dilakukan secara sadar dan eksplisit.

## 9. Referensi silang {#9-cross-references}

- [Primitif Foundation](./foundation.md) — profil meta-teoretis yang
  dipasangkan dengan Stratum.
- [Primitif Lifecycle](./lifecycle.md) — taksonomi 7 simbol CVE.
- [Primitif Composition](./composition.md) — semantik meet pada
  `LFnd < LCls < LClsTop`.
- [Primitif Corpus](./corpus.md) — `CorpusInvariant.NoLAbsClaim`.
- [Anti-pola AP-006 RegisterMixing](../anti-patterns/classical.md#ap-006) —
  sitasi register epistemik terlarang CVE L6.
- [Anti-pola AP-011 AbsoluteBoundaryAttempt](../anti-patterns/articulation.md#ap-011) —
  pemeriksaan keterterimaan stratum kanonik (`stratum ≠ LAbs`).
- [Anti-pola AP-026 FoundationContentMismatch](../anti-patterns/articulation.md#ap-026) —
  penyelarasan fondasi badan-vs-deklarasi.
- [Verifikasi → koordinat MSFS](../../verification/msfs-coord.md)
  — perangkat koordinat MSFS `(Framework, ν, τ)` tingkat teorema.
- [Verifikasi → menara refleksi](../../verification/reflection-tower.md)
  — diagnostik menara refleksi.
