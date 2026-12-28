---
sidebar_position: 7
title: "Aksioma Kerangka Kerja"
description: "Mempostulatkan hasil matematika eksternal sebagai aksioma tepercaya dengan atribusi eksplisit, dan mendaftar batas kepercayaan yang dihasilkan melalui verum audit --framework-axioms."
locale: "id"
canonicalId: "verification/framework-axioms"
canonicalSha256: "ea2e2a129fcd7a03"
slug: "/id/docs/verification/framework-axioms"
---

# Aksioma Kerangka Kerja {#framework-axioms}

> Beberapa teorema berasal dari cabang matematika lainnya. Verum memungkinkan Anda
> mempostulatkannya sebagai aksioma sembari menjaga batas kepercayaan
> **sepenuhnya eksplisit** — setiap hasil eksternal yang menjadi sandaran sebuah bukti
> muncul berdasarkan nama dan sitasinya dalam `verum audit --framework-axioms` dan
> `verum audit --coord`.

## Mulai cepat {#quick-start}

Jaga asumsi domain tetap eksplisit dalam klausa `requires` alih-alih menyembunyikannya sebagai aksioma yang tidak diperiksa:

```verum
/// Explicit assumption hygiene: keep every hypothesis visible in `requires` rather than hidden.
theorem guarded_increment(n: Int, cap: Int)
    requires n >= 0 && n < cap && cap <= 1_000_000
    ensures n + 1 <= cap
{
    proof by auto
}

fn step_up(n: Int, cap: Int) -> Int
    requires n >= 0 && n < cap && cap <= 1_000_000
    ensures result <= cap
{
    n + 1
}

fn main() {
    let next = step_up(4, 10);
    assert_eq(next, 5);
    print(f"framework-axioms explicit guard ok: {next}");
}
```

## Mengapa aksioma kerangka kerja ada {#why-framework-axioms-exist}

Tidak setiap teorema dapat, atau sebaiknya, dibuktikan ulang dari prinsip pertama.

- **HTT 6.2.2.7** (*Higher Topos Theory* karya Lurie) menyatakan bahwa
  ∞-kategori berkas (*sheaves*) pada suatu ∞-situs kecil adalah suatu ∞-topos. Tidak
  ada bukti termekanisasi atas HTT di asisten pembuktian mana pun.
- **Aksioma Connes 2008 (vii)** (kondisi orde pertama dalam
  teorema rekonstruksi tripel spektral Connes–Chamseddine) merupakan
  paket 7-aksioma yang terkenal; belum ada pula yang memekanisasi bukti
  rekonstruksi di sekitarnya.
- **Petz 1996** mengklasifikasikan metrik monoton pada ruang matriks — sekali lagi
  diketahui tetapi belum termekanisasi.

Menolak untuk melanjutkan hingga setiap hasil semacam itu dibuktikan ulang dari teori
tipe dasar akan membuat formalisasi fisika/matematika non-trivial tidak dapat
dilakukan. Berpura-pura bahwa hasil tersebut bersifat lokal terhadap bukti akan membuat
batas kepercayaan tidak terlihat oleh peninjau eksternal.

Solusi Verum adalah sebuah atribut bertipe: **deklarasikan dependensi
secara eksplisit, pada aksioma tersebut, beserta sitasi yang dapat Anda telusuri.**

## Mendeklarasikan aksioma kerangka kerja {#declaring-a-framework-axiom}

Sintaksnya berupa atribut biasa pada sebuah `axiom` (atau theorem /
lemma / corollary mana pun yang ingin Anda tandai sebagai bergantung secara transitif pada
hasil eksternal):

```verum
type SheafInfinityTopos is protocol { fn is_infinity_topos(&self) -> Bool; };
type SpectralTriple is protocol { fn first_order_holds(&self) -> Bool; };

@framework(lurie_htt, "HTT 6.2.2.7")
axiom sheafification_is_topos<C: Site>(c: C) -> Bool
    requires c.is_presentable()
    ensures  c.sheafification().is_infinity_topos();

@framework(connes_reconstruction, "Connes 2008 axiom (vii)")
axiom first_order_condition<A: SpectralTriple>(spectral_triple: A) -> Bool
    ensures spectral_triple.first_order_holds();

@framework(petz_classification, "Petz 1996 monotone metrics")
axiom petz_monotone<N: Nat>(rho: DensityMatrix<N>) -> Bool
    ensures rho.is_monotone_under_cptp();
```

Dua argumen, selalu dalam urutan berikut:

1. **Pengidentifikasi kerangka kerja** (*framework identifier*) — singkat, dapat dibaca mesin, `snake_case`.
   Konvensi: sesuaikan dengan berkas di bawah `core/math/frameworks/<name>.vr`
   tempat paket aksioma lengkap kerangka kerja tersebut berada. Pustaka standar (stdlib) menyediakan
   sebelas paket kanonis; kolom sebelah kanan mencantumkan jumlah aksioma
   pada masing-masing paket:

   | Pengidentifikasi          | Sumber                                                    | Berkas stdlib                                        | Aksioma |
   |---------------------------|-----------------------------------------------------------|------------------------------------------------------|--------:|
   | `lurie_htt`               | Lurie, *Higher Topos Theory* (2009)                       | `core/math/frameworks/lurie_htt.vr`                  | 7       |
   | `schreiber_dcct`          | Schreiber, *Differential Cohomology in a Cohesive ∞-Topos* (arXiv:1310.7930) | `core/math/frameworks/schreiber_dcct.vr`             | 5       |
   | `connes_reconstruction`   | Connes (2008) + Connes 2013 Teorema 1.1                   | `core/math/frameworks/connes_reconstruction.vr`      | 8       |
   | `petz_classification`     | Petz, *Monotone metrics on matrix spaces* (1996)          | `core/math/frameworks/petz_classification.vr`        | 4       |
   | `arnold_catastrophe`      | Arnold (1972) + Arnold–Mather (1974) codim ≤ 4            | `core/math/frameworks/arnold_catastrophe.vr`         | 8       |
   | `baez_dolan`              | GPS (1995), Baez–Dolan (1995), Lurie (2009)               | `core/math/frameworks/baez_dolan.vr`                 | 4       |
   | `diakrisis`               | Teorema fondasional Diakrisis (inti dualitas 108.T α/ε)   | `core/math/frameworks/diakrisis.vr`                  | 5       |
   | `diakrisis_acts`          | Daftar Diakrisis Acts (aksi Kalkulus Artikulasi)          | `core/math/frameworks/diakrisis_acts.vr`             | 16      |
   | `diakrisis_biadjunction`  | Teorema biadjungsi Diakrisis                              | `core/math/frameworks/diakrisis_biadjunction.vr`     | 2       |
   | `diakrisis_extensions`    | Ekstensi fondasional Diakrisis                            | `core/math/frameworks/diakrisis_extensions.vr`       | 4       |
   | `diakrisis_stack_model`   | Teorema model-tumpukan (*stack-model*) Diakrisis          | `core/math/frameworks/diakrisis_stack_model.vr`      | 5       |

   Pustaka standar menyediakan **68 aksioma kerangka kerja di 11 kerangka kerja berkas tunggal**
   di bawah `core/math/frameworks/` (ditambah 2 aksioma di
   `core/math/frameworks/registry.vr`), bersama paket kerangka kerja multimodul
   (`owl2_fs/`, `msfs/`, dan `bounded_arithmetic/`).
   Menambahkan kerangka kerja baru cukup dengan meletakkan berkas baru ke dalam
   `core/math/frameworks/` dan merujuknya dari bukti. CLI audit
   menemukannya secara otomatis; `verum audit --framework-axioms`
   mendaftar inventaris lengkapnya.

   Setiap berkas stdlib mengikuti bentuk yang seragam:

   - protokol pembawa (misalnya `Site`, `InfinityTopos`, `SpectralTriple`,
     `OperatorMonotoneFunction`, `FunctionGerm`, `Tricategory`) yang
     menjadi saksi data aljabar minimal yang dibahas oleh aksioma tersebut;
   - satu aksioma `@framework(name, "citation")` untuk setiap teorema bernama dalam
     karya sumbernya;
   - klausa `requires` / `ensures` yang memuat prasyarat dan
     kesimpulan dari setiap teorema sehingga bukti berbasis `apply` di hilir
     benar-benar dapat menggunakannya.

2. **Sitasi** (*citation*) — literal string berbentuk bebas. Buatlah cukup spesifik
   sehingga auditor dapat menemukan hasil pastinya: nomor bagian, nomor
   teorema, nama aksioma, referensi halaman. Setiap aksioma bawaan stdlib
   mengikuti pola `"<short-ref> (<short-description>)"`, misalnya
   `"HTT 6.2.2.7"`, `"DCCT §3.9 (cohesive hexagon)"`, `"Connes 2008
   axiom (vii) — Poincaré duality"`.

Atribut ini sah secara tata bahasa melalui produksi atribut generik
`identifier , [ '(' , attribute_args , ')' ]` (lihat
[Referensi tata bahasa — Visibilitas dan atribut](../reference/grammar-ebnf.md#2-2-visibility-and-attributes)),
dan bertipe `verum_ast::attr::FrameworkAttr`. Atribut `@framework(...)` yang
tidak valid (jumlah argumen salah, sitasi bukan string) merupakan kesalahan
pengguna yang dilaporkan, bukan diterima secara diam-diam.

## Mendaftar batas kepercayaan {#enumerating-the-trusted-boundary}

Sebelum menerima korpus bukti untuk publikasi / audit / penggunaan
hilir, setiap peninjau ingin melihat himpunan persis hasil eksternal
yang menjadi sandarannya. Verum menampilkan himpunan tersebut sesuai permintaan:

```bash
$ verum audit --framework-axioms

Framework-axiom trusted boundary
────────────────────────────────────────
  Parsed 42 .vr file(s), skipped 0 unparseable file(s).
  Found 12 marker(s) across 4 framework(s):

  ▸ connes_reconstruction (1 marker)
    · axiom first_order_condition  —  Connes 2008 axiom (vii)  (src/physics.vr)
  ▸ lurie_htt (5 markers)
    · axiom sheafification_is_topos  —  HTT 6.2.2.7      (src/category.vr)
    · axiom presentable_localization —  HTT 5.5.4.15     (src/category.vr)
    · axiom adjoint_functor_thm      —  HTT 5.5.2.9      (src/category.vr)
    · axiom kan_extension_universal  —  HTT 4.3.3.7      (src/category.vr)
    · axiom accessible_inf_cat       —  HTT 5.4.2        (src/category.vr)
  ▸ petz_classification (2 markers)
    · axiom petz_monotone           —  Petz 1996 monotone metrics (src/quantum.vr)
    · axiom uhlmann_fidelity        —  Petz–Uhlmann 1986          (src/quantum.vr)
  ▸ schreiber_dcct (4 markers)
    · axiom cohesive_hexagon         —  DCCT §3.9         (src/cohesive.vr)
    · axiom super_cohesion           —  DCCT §3.10        (src/cohesive.vr)
    · axiom rheonomy_modality        —  DCCT §3.12        (src/cohesive.vr)
    · axiom differential_cohesion    —  DCCT §4.1         (src/cohesive.vr)
```

- Alat ini menelusuri setiap berkas `.vr` di bawah akar proyek, melewati
  `target/`, direktori tersembunyi, dan `node_modules/`.
- Penanda pada deklarasi `axiom`, `theorem`, `lemma`, dan `corollary`
  semuanya dikumpulkan.
- Baik `Item.attributes` maupun `{Theorem,Axiom}Decl.attributes`
  ditelusuri, sehingga penempatan atribut (di luar kata kunci vs di dalam
  deklarasi) tidak memengaruhi visibilitas.
- Atribut `@framework(...)` yang tidak valid membuat perintah keluar
  dengan kode bukan nol, sehingga CI dapat menegakkan gerbang "tanpa aksioma tersembunyi":

  ```bash
  $ verum audit --framework-axioms
  ...
  Warning: 1 malformed @framework(...) marker(s) found:
    · src/bad.vr on missing_second_arg  —  expected @framework(<ident>, "<citation>")

  Error: 1 malformed @framework(...) attribute(s) — expected
    @framework(<ident>, "<citation>")
  $ echo $?
  1
  ```

## Batas ekspor dan sertifikat {#export-and-certificate-boundaries}

`verum export` saat ini hanya mengaktifkan dua target: `--to typed-ir` (AST
bertipe berversi) dan `--to owl2-fs` (Sintaksis Gaya-Fungsional OWL 2).
Target bukti asing (`coq`, `lean`, `dedukti`, `agda`, dan `metamath`) ditolak
secara gagal-tertutup dengan kode keluar `106` sebelum menulis keluaran apa
pun, dan `isabelle` bukan merupakan target CLI yang dikenali. Lihat
[Ekspor bukti](./proof-export.md) untuk kebijakan penolakan dan kriteria
penerimaan yang persis.

Saat mengekspor ontologi OWL 2 dengan
`verum export --to owl2-fs --with-provenance`, berkas penyerta
`<output>.provenance.json` mencatat `framework_name` dan
`framework_citation` masing-masing deklarasi sebagai metadata atribusi
(bukan sebagai sertifikat bukti yang diputar ulang). Dalam kalkulus
sertifikat native minimal (`.vproof` / `verum-native/1`), tidak ada
konstruktor aksioma kerangka kerja — premis asumsi apa pun harus dinyatakan
secara eksplisit dalam penilaian tertutup atau diperiksa di bawah profil
terpisah.

## Penandaan teorema terstratifikasi {#stratified-theorem-tags}

Untuk korpus yang membedakan teorema *ketat* (*rigorous*),
*bersyarat kerangka kerja* (*framework-conditional*), dan *terstratifikasi* (*stratified*),
alur kerjanya adalah:

1. Teorema inti ketat (*rigorous-core*) tidak memiliki `@framework` pada dirinya sendiri dan hanya
   bergantung pada aksioma yang ditandai `@framework`. Buktinya sama kuatnya dengan
   hasil yang disitasi.
2. Teorema bersyarat kerangka kerja membawa penanda `@framework` miliknya
   sendiri, sehingga konsumen langsung melihat bahwa teorema tersebut bersyarat pada X.
3. Teorema terstratifikasi mencantumkan setiap penanda yang relevan dan keluaran audit
   membuat stratifikasi menjadi `grep` yang sederhana.

Konvensinya: basis kepercayaan setiap teorema dapat dilihat oleh
peninjau mana pun dalam hitungan detik, dan asal-usulnya tidak pernah bocor.

## Interaksi dengan kernel tepercaya {#interaction-with-the-trusted-kernel}

Dalam pemeriksa istilah-bernama asli (*native named-term checker*), `infer` menyelesaikan `CoreTerm::Axiom` berdasarkan
nama pada `AxiomRegistry` yang diberikan. Pencarian yang berhasil mengembalikan tipe
yang disimpan oleh registri. Nama yang tidak dikenal gagal. Ketika baik teorema saat ini
maupun aksioma terdaftar memiliki koordinat, pemeriksa juga menerapkan
kebijakan koordinat. Otorisasi untuk penggunaan ini berasal dari deklarasi
terdaftar. Sitasi mencatat asal-usul suatu asumsi.
[API Pemeriksaan](../architecture/verification-pipeline.md#checking-apis)

## Registri aksioma IOU — perluasan kepercayaan aturan-kernel {#the-iou-axiom-registry-kernel-rule-trust-extension}

Deklarasi pengguna yang ditandai `@framework` mencatat asumsi yang dibuat oleh sebuah bukti.
Inventaris aturan-kernel (*kernel-rule inventory*) menjelaskan aturan inferensi mana yang memiliki skema
abstrak dan kewajiban apa yang masih tersisa untuk aturan tersebut.
Pengekspor membaca `canonical_rules()` di `verum_kernel::soundness`.

| Status | Apa yang dicatat inventaris |
|---|---|
| `Proved` | Derivasi skema-aturan lokal atas relasi pengetikan yang diekspor. |
| `UnverifiedFrameworkReference` | Referensi hulu, beserta `lemma_path`, `framework`, dan `citation`. Keberlakuannya pada implementasi masih terbuka. |
| `Admitted` | Kewajiban aturan yang secara eksplisit belum terselesaikan beserta alasannya. Pengekspor menghilangkan teorema tersebut. Inventaris IOU bernama tersedia melalui `iou_axiom_specs()`. |
| `Unsupported` | Penolakan yang dapat dieksekusi atau inferensi tanpa aturan asli. |
| `ModelUnavailable` | Penilaian (*judgment*) asli yang bukti prasyaratnya tidak ada dalam hasil ekspor. |

Sebagai contoh, tujuh aturan fungsi dependen dan pasangan (*pair*) dengan referensi
memiliki bukti konstruktor dalam model Lean dan Coq. Menerapkan salah satu konstruktor
tersebut membuktikan skema yang dideklarasikan. Mengimpor dan menginstansiasi
hasil hulu yang disitasi untuk pemeriksa konkret akan menjadi bukti terpisah.
`K_FwAx` sendiri berstatus `ModelUnavailable` karena hasil ekspor tidak memiliki
pencarian registri otoritatif dan kebijakan koordinat yang digunakan oleh pemeriksa
asli.

### Audit `--trust-extension-report` {#the-trust-extension-report-audit}

`verum audit --trust-extension-report --format json` mencantumkan klasifikasi aturan,
referensi, dan alasannya. Ke-38 entri mencakup 21 entri yang diklasifikasikan
sebagai `Proved`, tujuh referensi yang belum diverifikasi, lima aturan yang tidak didukung, dan lima
penilaian asli di luar model. Jumlah eksplisit `Admitted` dan daftar
IOU bernama keduanya bernilai nol. Kedua hitungan tersebut hanya mencakup asumsi eksplisit
yang didaftarkan melalui mekanisme tersebut. Pemutaran ulang eksternal memiliki
cakupan yang berbeda untuk setiap backend. [Verifikasi pembuktian eksternal](../architecture/external-prover-verification.md)

## Contoh terapan — menjembatani dua sistem pembuktian {#worked-example-bridging-two-proof-systems}

```verum
// Berkas: src/categorical/grothendieck.vr
mount core.math.frameworks.lurie_htt;

/// Situs Grothendieck dalam pengertian HTT.
public type Site is protocol {
    fn is_presentable(self) -> Bool;
    fn sheafification(self) -> SheafInfinityTopos;
};

/// Aksioma HTT 6.2.2.7 — hasil utama.
@framework(lurie_htt, "HTT 6.2.2.7")
axiom htt_6_2_2_7<C: Site>(c: C)
    requires c.is_presentable()
    ensures  c.sheafification().is_infinity_topos();

/// Teorema yang menggunakan aksioma tersebut. Tidak ditandai sendiri dengan
/// @framework — teorema ini ketat di Verum *modulo* aksioma
/// terdaftar, dan dependensi transitifnya terlihat oleh
/// `verum audit --framework-axioms`.
theorem bures_topology_is_topos(c: BuresSite) -> Bool
    requires c.is_presentable()
    ensures  c.sheafification().is_infinity_topos()
{
    proof {
        apply htt_6_2_2_7;
    }
}
```

Menjalankan `verum audit --framework-axioms` pada berkas ini mencetak:

```
  ▸ lurie_htt (1 marker)
    · axiom htt_6_2_2_7  —  HTT 6.2.2.7  (src/categorical/grothendieck.vr)
```

— persis informasi batas kepercayaan yang dibutuhkan peninjau eksternal
sebelum menerima `bures_topology_is_topos` sebagai hasil yang sah.

## Lihat juga {#see-also}

- **[Verifikasi bertahap](/id/docs/verification/gradual-verification#framework-axioms-making-trusted-boundaries-visible)**
  — bagian yang memperkenalkan atribut ini dalam konteks
  spektrum 13-strategi.
- **[Arsitektur → kernel tepercaya](/id/docs/architecture/verification-pipeline#trusted-kernel)**
  — cara `AxiomRegistry::register` terhubung ke dalam kalang pemeriksaan LCF.
- **[Kontrak](/id/docs/verification/contracts)** — sintaks `requires` /
  `ensures` yang digunakan oleh deklarasi aksioma.
- **[Bukti](/id/docs/verification/proofs)** — menerapkan aksioma di dalam
  skrip taktik melalui `apply`.
