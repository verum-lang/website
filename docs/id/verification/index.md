---
sidebar_position: 0
title: "Verifikasi"
slug: "/id/docs/category/verification"
description: "Dokumentasi Verum: Verifikasi."
locale: "id"
canonicalId: "verification/index"
canonicalSha256: "ce334e871e4131d7"
---

# Verifikasi di Verum {#verification-in-verum}

Verum menghubungkan program yang dapat dieksekusi, kontrak, dan bukti eksplisit. Antarmuka
verifikasi harus membuat setiap hasil dapat diinspeksi: pernyataan yang
diperiksa, asumsinya, mekanisme penentu, dan pekerjaan yang belum selesai.
Rute yang berbeda menghasilkan jenis bukti (*evidence*) yang berbeda pula. Mulailah dengan
[batas kernel](../architecture/trusted-kernel.md) ketika suatu hasil
akan mengotorisasi keputusan sistem lain.

Halaman ini adalah **titik masuk arsitektural mendalam**. Halaman ini menjelaskan *masalah apa
yang diselesaikan verifikasi di Verum*, *bagaimana kompiler mengkodekan
masalah tersebut*, dan *di mana setiap fitur berada dalam pipeline*. Subbagian
berikutnya masing-masing merupakan tinjauan dekat atas satu lapisan; baca
halaman ini terlebih dahulu, lalu navigasikan ke lapisan yang Anda butuhkan.

:::note{title="Siapa yang sebaiknya membaca halaman ini"}
Siapa pun yang merancang bukti, memperluas solver, menulis aksioma
kerangka kerja, atau mengaudit basis komputasi tepercaya (*trusted computing base*). Jika Anda hanya ingin
menambahkan klausa `requires`/`ensures` dan melanjutkan pekerjaan, mulailah dari
[Kontrak](./contracts.md).
:::

---

## Mulai cepat {#quick-start}

Jalankan satu modul Verum yang menyatukan tipe penyempurnaan, kontrak fungsi, teorema yang diselesaikan SMT, dan `main` yang dapat dieksekusi:

```verum
/// Executable code, refinement type, contract, and linear arithmetic theorem in one module.
type NonNegInt is Int{>= 0};

fn apply_discount(price: NonNegInt, discount: NonNegInt) -> Int
    requires discount <= price
    ensures result >= 0 && result <= price
{
    price - discount
}

theorem discount_preserves_bounds(price: Int, discount: Int)
    requires price >= 0 && discount >= 0 && discount <= price
    ensures price - discount >= 0 && price - discount <= price
{
    proof by auto
}

fn main() {
    let final_price = apply_discount(200, 30);
    assert_eq(final_price, 170);
    print(f"verified discount: 200 - 30 = {final_price}");
}
```

## 1. Tesis inti {#1-the-core-thesis}

Tujuan desainnya adalah bahasa tempat kontrak, implementasi, dan kewajiban bukti
sebuah program tetap terhubung selama proses kompilasi. Tipe penyempurnaan
mengekspresikan nilai yang diizinkan, deklarasi teorema mengekspresikan klaim formal,
dan strategi verifikasi memilih cara menyelidiki klaim tersebut.

Koneksi ini memiliki beberapa kewajiban independen: menerjemahkan pernyataan
sumber secara setia, memperoleh derivasi yang valid, memeriksa
asumsinya, dan mempertahankan perilaku runtime selama kompilasi. Berbagi
AST atau hash kewajiban membantu melacak kewajiban tersebut; hal itu tidak
membuktikan semuanya.

Verum menyediakan mekanisme konkret untuk pekerjaan ini: pemeriksa istilah-bukti
minimal, integrasi solver, inventaris sitasi kerangka kerja, pemeriksa
perbandingan, dan catatan atestasi kompiler. Bukti (*evidence*) mereka harus dapat disusun
tanpa dicampuradukkan. [Profil sistem pengetahuan](./knowledge-systems.md)
membuat disiplin tersebut eksplisit bagi Noesis dan sistem manajemen teori lainnya.

---

## 2. Model pengiriman dua lapis {#2-the-two-layer-dispatch-model}

Setiap kewajiban bukti mengalir melalui **dua lapisan independen**. Lapisan
pertama memilih *jaminan seperti apa yang Anda inginkan*; lapisan kedua memilih
*mesin mana yang memberikannya*. Mencampuradukkan kedua lapisan ini adalah satu-satunya sumber
paling umum dari laporan bug yang salah arah — sebagian besar masalah "bukti saya lambat"
atau "bukti saya tidak berjalan" merupakan ketidakcocokan antara maksud dan
mesin.

### Lapisan 1 — `VerificationLevel` {#layer-1-verificationlevel}

Enum tiga-nilai yang didefinisikan di `verum_verification::level`:

| Tingkat    | Maksud                                                       | Efek pipeline                                                                      |
|------------|--------------------------------------------------------------|------------------------------------------------------------------------------------|
| `Runtime`  | Periksa saat eksekusi; tidak ada bukti yang diperlukan.      | Kompilasi pemeriksaan penyempurnaan menjadi penjaga bytecode. Tanpa pemanggilan SMT. |
| `Static`   | Buktikan saat kompilasi; gagalkan build jika bukti gagal.    | Panggil SMT; laporkan kegagalan melalui pipeline diagnostik.                       |
| `Proof`    | Buktikan saat kompilasi DAN hasilkan sertifikat.             | Panggil SMT atau bukti taktik; term bukti asli tertutup (`.vproof` / `verum-native/1`) diperiksa oleh kernel, sementara jejak solver SMT yang buram (*opaque*) ditolak oleh `replay_smt_cert` dengan `KernelError::UnsupportedSmtCertificate`. |

Pemilihan tingkat dilakukan per deklarasi, per berkas, atau per proyek.
Kompiler menggunakan bawaan `Static` untuk kode dengan penyempurnaan dan
`Runtime` jika tidak ada; penimpaan berada di `verum.toml` (proyek),
`@verify(<strategy>)` (deklarasi), atau `--mode` (CLI).

### Lapisan 2 — `VerifyStrategy` {#layer-2-verifystrategy}

Enum tiga-belas-strategi yang didefinisikan di `verum_smt::verify_strategy`, diurutkan
sepanjang tangga monoton (dengan `Synthesize` bersifat ortogonal):

| Strategi          | Makna operasional                                                                                |
|-------------------|--------------------------------------------------------------------------------------------------|
| `Runtime`         | Pancarkan asersi runtime; tanpa penyelesaian solver waktu kompilasi.                             |
| `Static`          | Analisis statis konservatif (CBGR, aliran data, pelipatan konstanta, penyederhanaan batas); tanpa SMT. |
| `Fast`            | SMT solver-tunggal dengan batas waktu singkat (bawaan 100 ms).                                   |
| `ComplexityTyped` | Verifikasi aritmetika terbatas pada strata waktu-polinomial.                                     |
| `Formal`          | SMT portofolio dengan batas waktu bawaan seimbang (bawaan 5 dtk).                                |
| `Proof`           | Blok taktik `proof { … }` eksplisit yang diperiksa ulang oleh kernel (mendukung induksi).        |
| `Thorough`        | `Formal` ditambah klausa `decreases`, `invariant`, dan `frame` wajib.                            |
| `Reliable`        | `Thorough` ditambah validasi silang solver-ganda yang mewajibkan kesepakatan pada `unsat`.      |
| `Certified`       | `Reliable` ditambah validasi silang dan pemeriksaan kernel (term bukti asli menggunakan `.vproof` / `verum-native/1`; `verum export` mendukung `typed-ir` dan `owl2-fs` serta menolak format asisten pembuktian eksternal dengan kode keluar `106`). |
| `CoherentStatic`  | Pemeriksaan artikulasi tersertifikasi yang dipasangkan dengan klaim koherensi-aksi simbolis.     |
| `CoherentRuntime` | Pemeriksaan artikulasi tersertifikasi yang dipasangkan dengan pemantau koherensi runtime.        |
| `Coherent`        | Verifikasi artikulasi dua arah waktu kompilasi dan koherensi-aksi.                               |
| `Synthesize`      | Pencarian invers / sintesis SyGuS dari spesifikasi `ensures` (ortogonal terhadap tangga).        |

### Proyeksi ke `VerificationLevel` {#projection-to-verificationlevel}

Pada lapisan pipeline kasar (`VerificationLevel::from_annotation`),
`runtime` dipetakan ke `Runtime`, `static` dipetakan ke `Static`, dan semua strategi bukti serta
SMT (`fast`, `complexity_typed`, `formal`, `proof`, `thorough`,
`reliable`, `certified`, `coherent_static`, `coherent_runtime`,
`coherent`, `synthesize`) diproyeksikan ke `Proof`, sementara perutean halus
serta kebijakan batas waktu/validasi silang dikirimkan oleh `VerifyStrategy`.
Konverter bertipe di hilir (`VerifyStrategy::from_attribute_value`,
`VerificationLevel::from_annotation`, `VerifyAttr::from_attribute`) serta
flag CLI `--mode` / `--ladder` / `--coord` menolak nama strategi yang tidak
dikenal alih-alih mengabaikannya secara diam-diam (pengurai permukaan dan
`Manifest::validate()` mentah menerima bentuk atribut/string sebarang).

---

## 3. Pipeline verifikasi, ujung ke ujung {#3-the-verification-pipeline-end-to-end}

Jalur SMT yang menghadap kompiler menyusun kewajiban IR ke dalam tahapan-tahapan di bawah ini.
Jalur ini terpisah dari jembatan sumber `.vproof` minimal. Tipe data tujuan (*goal*) yang sama
tidak membuktikan bahwa setiap bentuk sumber memiliki translasi yang setia;
lihat [batas sumber-ke-tujuan](./knowledge-systems.md#source-to-goal-boundary).

```mermaid
flowchart LR
    A["AST bertipe"] --> B["Pembuatan kewajiban"]
    B --> C["Translasi"]
    C --> D["Pengiriman strategi"]
    D --> E["Pemecahan / pembuktian"]
    E --> F["Pemeriksaan bukti<br/>rute terpilih"]
    F --> G["Sertifikat"]
    B -.-> H["Hipotesis<br/>aksioma<br/>lema"]
    H -.-> C
    D -.-> I["Singgahan"]
    I -.-> D
```

### 3.1 Pembuatan kewajiban {#3-1-obligation-generation}

Fase AST bertipe di `verum_types` memancarkan **kewajiban bukti
tingkat-IR** saat memeriksa setiap deklarasi. Sumbernya:

- **Tipe penyempurnaan.** Setiap `Int { p }`, `List<T> { p }`, atau alias
  penyempurnaan bernama diturunkan menjadi kewajiban di setiap titik pengikatan:
  `p` harus berlaku untuk setiap masukan, setiap penugasan (*assignment*), dan di setiap
  pengembalian (*return*).
- **Kontrak fungsi.** `requires p` menjadi hipotesis di pintu
  masuk badan fungsi; `ensures q` menjadi tujuan di pintu keluar badan fungsi. Klausa
  berkuantifikasi (`forall i in 0..len(xs)`) diperluas menjadi rumus
  berkuantifikasi universal.
- **Spesifikasi perulangan.** `invariant p` harus berlaku di setiap pintu masuk dan
  pintu keluar badan perulangan; `decreases m` harus menyusut pada setiap
  iterasi (pemeriksaan *well-foundedness*).
- **Deklarasi teorema.** Jalur IR merepresentasikan proposisi yang dinyatakan
  dan premis-premisnya sebagai kewajiban. Hal ini tidak menyiratkan dukungan pada
  jembatan sumber minimal: `from_theorem_decl` menolak parameter generik/nilai
  dan klausa `requires` alih-alih mengubah tujuan formalnya.
- **Pengkodean tipe data aljabar.** Tipe nol-argumen dan tipe varian memancarkan
  aksioma struktural (keterpisahan/*disjointness*, ketuntasan/*exhaustiveness*) — lihat
  [Pengkodean ADT](./adt-encoding.md).

Setiap kewajiban membawa **rentang sumber** (*source span*), **asal-usul** (*provenance*)
(`RefinementCheck | EnsuresClause | RequiresClause | Subgoal | Frame`),
dan **konteks hipotesis** ke tahap berikutnya. Tidak ada kewajiban yang
pernah dipancarkan tanpa rentang nyata — diagnostik selalu menunjuk pada
sesuatu yang ditulis oleh pengguna.

### 3.2 Translasi {#3-2-translation}

Modul `verum_smt::translate` mengubah kewajiban IR menjadi
rumus SMT-LIB. Tanggung jawab utamanya:

- **Pemilihan teori.** Int / Real / Bool / Bitvector / Array / String
  / Sequence — setiap istilah memilih sort SMT aslinya.
- **Simbol tak terinterpretasi.** Fungsi buatan pengguna yang tidak
  memenuhi syarat untuk refleksi menjadi simbol fungsi tak terinterpretasi;
  bentuk argumennya dipertahankan tetapi badan fungsinya disembunyikan dari
  solver.
- **Refleksi penyempurnaan (*Refinement reflection*).** Fungsi murni, berparameter, dengan ekspresi
  tunggal yang badannya berada dalam fragmen terjemahan memperoleh
  aksioma pendefinisi yang membatasi simbolnya, sehingga solver dapat bernalar
  mengenai perilakunya. Lihat
  [Refleksi penyempurnaan](./refinement-reflection.md).
- **Pengkodean varian.** ADT menggunakan skema keterpisahan/ketuntasan
  yang dijelaskan dalam [Pengkodean ADT](./adt-encoding.md). Penerjemah
  memelihara registri tag varian per tipe sehingga
  pola seperti `x is Cons(_, _)` menjadi aksioma yang sehat (*sound*).
- **Pemilihan pemicu kuantor (*Quantifier trigger*).** Klausa `forall` / `exists` memperoleh
  pemicu yang diekstrak secara otomatis dari bentuk istilah oleh
  `verum_smt::translate::PatternExtractor` dan divalidasi secara struktural
  terhadap diagnostik `W502` / `W503` / `W504` (pemicu disimpulkan secara
  otomatis; tidak ada atribut pemicu manual).
- **Kanal aksioma tertunda.** Aditivitas panjang untuk penyambungan (*concat*), identitas
  untuk koleksi kosong, baca-tembus larik (`arr.update(i, v).at(i)
  == v`), dan hukum aljabar generik serupa dipancarkan secara malas (*lazy*) hanya
  ketika kewajiban merujuknya.

### 3.3 Pengiriman strategi {#3-3-strategy-dispatch}

Perute kapabilitas di `verum_smt::capability_router` mengklasifikasikan
rumus SMT berdasarkan **teori dan pola kuantor apa yang
disentuhnya**, lalu mengonsultasikan `VerifyStrategy` untuk memilih backend:

```text
Classification        → Preferred backend    → Fallback
--------------------    --------------------   --------------
LIA-only                primary adapter
Nonlinear arith         primary adapter (NLA tactic)       fallback adapter (farkas)
Strings                 primary adapter (seq theory)
FMF/quantifiers         primary adapter (fmf_enum)       fallback adapter (mbqi)
Arrays only             primary adapter
Bitvector-heavy         primary adapter                    (no symmetric BV on the fallback)
Nonlinear + quantifier  primary adapter (portfolio)      fallback adapter (rlimit pass)
```

Lihat [Perutean SMT](./smt-routing.md) untuk tabel lengkapnya. Perute ini
**transparan bagi pengguna** — Anda meminta strategi, bukan
solver. Menukar atau memperluas backend solver tidak memerlukan perubahan kode
pengguna.

### 3.4 Pemecahan / pembuktian {#3-4-solve-prove}

Setiap strategi diterjemahkan menjadi pemanggilan solver konkret:

- `Static` / `Formal`: pemanggilan `(check-sat)` tunggal dengan batas waktu.
- `Thorough`: **perlombaan portofolio** — beberapa pekerja solver diluncurkan secara
  paralel, yang pertama mengembalikan `unsat` menang; jika terjadi ketidaksepakatan, hasilnya
  dicatat sebagai `Split` dan dieskalasi.
- `Certified`: verifikasi portofolio tervalidasi silang ditambah pemeriksaan
  pembentukan kernel pada kewajiban bukti yang didukung.
- `Synthesize`: sintesis fungsi bergaya SyGuS dari klausa `ensures`;
  mengembalikan kandidat badan fungsi + sertifikat kebenarannya.

Setiap pemanggilan menulis telemetri (taksonomi teori, backend, hasil,
waktu) ke singgahan statistik sesi; lihat `verum smt-stats`.

### 3.5 Pemeriksaan kernel dan sertifikat SMT {#3-5-kernel-checking-and-smt-certificates}

Ada dua rute artefak verifikasi yang berbeda:

- Sertifikat `.vproof` tertutup (atau penilaian `verum-native/1` portabel)
  membawa term bukti eksplisit dan tipe yang diklaim untuk pemeriksa
  Π/Σ/tipe-identitas minimal. `verum check-proof` memeriksa ulang penilaian
  tersebut secara langsung di dalam `verum_kernel`.
- `SmtCertificate` membawa jejak solver yang buram, nama backend, tag aturan,
  dan hash kewajiban. `replay_smt_cert` memvalidasi versi skema, backend yang
  dikenal, jejak tak-kosong, tag aturan, dan hash kewajiban, lalu
  mengembalikan `Err(KernelError.UnsupportedSmtCertificate)` — sertifikat SMT
  **tidak** dipercaya atau diputar ulang sebagai derivasi kernel. Pembungkus
  `replay_smt_cert_with_obligation` juga memverifikasi bahwa hash kewajiban
  sertifikat cocok dengan hash yang diharapkan pemanggil sebelum mendelegasikan
  ke `replay_smt_cert`.

Asosiasi hash mencegah pertukaran artefak antar kewajiban bernama,
tetapi tidak membuktikan bahwa jejak solver tersebut sehat (*sound*). Kewajiban
yang dituntaskan oleh SMT tetap mempertahankan kepercayaan pada solver dan
lapisan translasi karena langkah-langkah inferensi solver tidak direkonstruksi
dan diperiksa secara independen di dalam `verum_kernel`. Baik strategi bernama
`Certified` maupun audit yang berhasil tidak mengubah hasil SMT yang buram
menjadi derivasi term-bukti minimal.

Lihat [batas kepercayaan kernel](../architecture/trusted-kernel.md) untuk
pemeriksaan yang diimplementasikan dan [aturan istilah-bukti](./trusted-kernel.md) untuk
kalkulus minimal yang terpisah.


---

## 4. Letak setiap fitur dalam tumpukan {#4-where-each-feature-lives-in-the-stack}

```mermaid
flowchart TB
    User["Kode pengguna<br/>kontrak + bukti"] --> Types["verum_types<br/>pemancaran kewajiban"]
    Types --> Translate["verum_smt::translate<br/>IR → SMT-LIB"]
    Translate --> Router["capability_router<br/>taksonomi teori"]
    Router --> Adapter1["adaptor utama"]
    Router --> Adapter2["adaptor cadangan"]
    Router --> Portfolio["perlombaan portofolio"]
    Adapter1 --> Certificate["SmtCertificate"]
    Adapter2 --> Certificate
    Portfolio --> Certificate
    Certificate --> Kernel["verum_kernel::replay_smt_cert<br/>memvalidasi amplop, mengembalikan Err(UnsupportedSmtCertificate)"]

    TacticDSL["DSL taktik<br/>verum_smt::proof_search"] --> NativeProof["Term bukti asli<br/>verum_kernel::verify_full"]
    NativeProof --> Module["penilaian terperiksa"]
    Logic["predikat murni<br/>refleksi penyempurnaan"] --> Translate
    Framework["aksioma kerangka kerja"] --> Registry["Registri CoreTerm lebih luas"]
    Cubical["istilah kubikal/HoTT"] --> Registry
```

- **Tipe penyempurnaan & predikat terefleksi** → dikodekan sebagai aksioma di dalam
  penerjemah; tidak terlihat oleh kernel (mereka membatasi
  simbol tak terinterpretasi, bukan istilah inti).
- **Deklarasi `theorem`/`lemma`** → elaborasi dan pembuatan kewajiban.
  Term bukti asli yang didukung diperiksa terhadap tipe klaim formalnya;
  ekspor yang tidak didukung dan korespondensi sumber-ke-tujuan tetap eksplisit.
  Konverter AST minimal menolak teorema berparameter atau berpremis,
  kontrak fungsi, dan tipe penyempurnaan; tujuan formal eksplisit
  dan kewajiban SMT kompiler tetap menjadi antarmuka yang terpisah.
- **`@framework(id, "citation")`** → atribusi kerangka kerja dalam registri
  yang lebih luas. Audit kerangka kerja menginventarisasi deklarasi tersebut, bukan setiap
  komponen dari batas kepercayaan eksekusi atau translasi.
- **Kubikal / HoTT** → konstruktor dan aturan pemeriksaan dalam infrastruktur
  `CoreTerm` yang lebih luas. Keduanya berada di luar kalkulus `.vproof` minimal;
  pelestarian pembuatan kode (*code-generation preservation*) merupakan kewajiban terpisah.
- **Sertifikat SMT** → amplop `SmtCertificate` divalidasi integritas skema,
  backend, tag aturan, dan hash kewajibannya oleh `replay_smt_cert`, yang
  kemudian mengembalikan `Err(KernelError.UnsupportedSmtCertificate)` alih-alih
  menerima jejak solver yang tidak diperiksa ke dalam kernel.

---

## 5. Jenis kewajiban, jenis bukti {#5-kinds-of-obligation-kinds-of-proof}

Tidak setiap jaminan tampak sama. Verum mendukung **empat keluarga
kewajiban yang berbeda**, masing-masing dengan teknik pembuktian alaminya sendiri:

### 5.1 Proposisional orde pertama {#5-1-first-order-propositional}

`n > 0 && n < 100`, `xs.len() > 0`, `!(a && !a)`. Boolean /
LIA / aritmetika murni. Setiap solver menanganinya; biasanya di bawah satu milidetik.

### 5.2 Penyempurnaan + refleksi {#5-2-refinement-reflection}

`safe_index(xs, i) requires i < len(xs)`. Predikat merujuk pada
fungsi pengguna (misalnya `len`). Jika fungsi tersebut berefleksi, solver
bernalar secara simbolis; jika tidak, ia menjadi UF (*uninterpreted function*) buram.

### 5.3 Induktif / struktural {#5-3-inductive-structural}

`length(append(xs, ys)) == length(xs) + length(ys)`. Membutuhkan
induksi atas `xs`. Verum menawarkan tiga mekanisme:
- `proof by induction(xs)` — taktik menghasilkan kasus-kasus dan kasus dasar.
- Aksioma kuantor dari predikat terefleksi — bekerja untuk hukum
  sederhana ketika penanganan kuantor solver bekerja sama. Refleksi
  penyempurnaan bersifat non-rekursif, sehingga predikat yang memanggil dirinya sendiri tidak menjadi
  aksioma.
- Bukti terstruktur manual (rantai `have` + taktik `ind`) untuk kasus-kasus
  yang tidak dapat ditutup langsung oleh solver.

### 5.4 Ekuasional / kubikal {#5-4-equational-cubical}

`transport(ua(e), x) == e.forward(x)`, `Path<A>(a, a) = a = a`. Jalur HoTT,
univalensi, tipe Glue. Tidak diselesaikan oleh SMT; kernel
memiliki aturan asli (`Refl`, `HComp`, `Transp`, `Glue`). Lihat
[Kubikal & HoTT](./cubical-hott.md).

### 5.5 Bersyarat aksioma kerangka kerja {#5-5-framework-axiom-conditional}

`Bukti stabilitas Arnold bergantung pada fondasi topoi-tinggi Lurie`.
Aksioma tidak diperiksa — ia **dipercaya secara eksplisit** beserta sebuah
sitasi. `verum audit` mencantumkan setiap aksioma kerangka kerja dalam
kerucut dependensi, sehingga batas kepercayaan dapat didaftarkan dan
diaudit.

---

## 6. DSL taktik {#6-the-tactic-dsl}

Blok `proof { … }` adalah program kecil yang menghasilkan istilah kernel
secara inkremental. Bentuk taktik bawaan yang dikenali oleh `grammar/verum.ebnf`
dan `verum_fast_parser` (referensi lengkap di [Bukti](./proofs.md)):

**Prosedur keputusan**: `auto`, `smt`, `omega`, `ring`, `field`,
`simp`, `blast`, `trivial`, `contradiction`, `unfold`, `exact`.

**Struktural**: `assumption`, `intro` / `intros`, `split`, `left`,
`right`, `exists`, `witness`, `cases`, `induction`.

**Kubikal / HoTT**: `cubical`, `category_simp`, `category_law`,
`descent_check` (ditambah `refl` untuk refleksivitas).

**Kombinator**: `try` / `try ... else`, `first`, `repeat`, `all_goals`,
`focus`, `fail`, `;`, `|`.

**Perancah (*Scaffolding*)**: `have`, `show`, `suffices`, `let`, `obtain`,
`calc`, `apply`, `rewrite` (pengubah `using` ditolak pada taktik bukti).

**Pintu darurat (*Escape hatches*)**: `admit` (mengasumsikan tujuan, ditandai dalam sertifikat),
`sorry` (mengasumsikan tujuan). Gunakan `verum audit --proof-honesty` dan
`verum audit --framework-axioms` untuk mendaftar kewajiban yang diterima tanpa bukti (*admitted*) serta
dependensi kerangka kerja tepercaya.

DSL taktik dapat diperluas — taktik kustom dideklarasikan dengan kata kunci
`tactic` (`tactic name(...) { ... }`), mengomposisikan taktik bawaan dan
pustaka melalui kombinator aljabar, serta tetap berada di luar kernel
tepercaya karena term bukti yang dihasilkan diperiksa ulang. Lihat
[DSL Taktik](./tactic-dsl.md) untuk penulisan taktik kustom.

---

## 7. Stratifikasi aksioma kerangka kerja {#7-framework-axiom-stratification}

Teorema dunia nyata bergantung pada kerangka kerja matematika eksternal: bukti
teori medan kuantum bertumpu pada teori ukuran; bukti statistik
bertumpu pada aksioma Kolmogorov; hasil teori kategori dapat
mensitasi HTT karya Lurie. Verum menjadikan dependensi ini **eksplisit dan
dapat didaftarkan**:

```verum
@framework(baez_dolan, "Higher-Dimensional Algebra: An Octonionic Hopf Algebra, §4.2")
public axiom baez_dolan_3brane_mass_unit(m: Int)
    ensures m >= 0;
```

Menjalankan `verum audit --framework-axioms` mencacah setiap aksioma kerangka
kerja yang dapat dijangkau dari API publik suatu modul, beserta sitasinya. Keluaran
`--format json` dapat diurai mesin untuk penegakan CI
(misalnya, "PR dilarang jika menambahkan dependensi kerangka kerja baru").

Pustaka standar menyertakan modul aksioma kerangka kerja di bawah
`core/math/frameworks/`, termasuk `lurie_htt`, `schreiber_dcct`,
`connes_reconstruction`, `petz_classification`, `arnold_catastrophe`,
`baez_dolan`, `owl2_fs`, `diakrisis`, `diakrisis_acts`,
`diakrisis_biadjunction`, `diakrisis_extensions`,
`diakrisis_stack_model`, `bounded_arithmetic`, dan `msfs`. Lihat
[Aksioma kerangka kerja](./framework-axioms.md) untuk inventaris lengkap
dan untuk menulis yang baru.

---

## 8. Strategi migrasi bertahap {#8-gradual-migration-strategy}

Proyek yang realistis tidak dimulai dalam keadaan terverifikasi penuh. Gradien
Verum memungkinkan Anda mendaki secara bertahap:

1. **Prototipe** — tanpa anotasi. Semuanya berada pada tingkat `Runtime`;
   `check` dan `run` bekerja tanpa pemanggilan SMT sama sekali.
2. **Tambahkan penyempurnaan** — `Int { > 0 }` pada parameter kunci.
   Bawaan meningkat ke tingkat `Static` dengan strategi `Formal`;
   bukti yang gagal muncul sebagai kesalahan build. Menandai deklarasi
   individual dengan `@verify(runtime)` memungkinkan Anda menunda kegagalan
   selagi beriterasi.
3. **Tambahkan kontrak** — `requires` / `ensures` pada tanda tangan
   fungsi. Kewajiban bukti meluas; predikat pembantu berefleksi
   secara otomatis jika murni dan ber-ekspresi tunggal. Refleksi berbiaya
   murah.
4. **Tulis teorema** — `theorem sort_is_stable(xs: List<Int>): is_sorted(sort(xs)) { proof by … }`.
   Kini Anda menulis bukti, bukan sekadar anotasi.
5. **Sertifikasi** — `@verify(certified)` pada
   teorema dan fungsi yang memerlukan pemeriksaan tervalidasi silang dan
   verifikasi pembentukan kernel.
6. **Putar ulang & audit** — `verum check-proof <file.vproof>` untuk memverifikasi ulang
   sertifikat asli melalui kernel tepercaya, dan
   `verum audit --external-prover-replay` untuk pemeriksaan skema yang didukung di
   pembukti eksternal. Perhatikan bahwa `verum export` mendukung `typed-ir` dan
   `owl2-fs`, serta menolak format asisten pembuktian eksternal (`lean`, `coq`,
   `agda`, `dedukti`, `metamath`) dengan kode keluar `106` sebelum menulis
   berkas apa pun.

Lihat [Alur kerja CLI](./cli-workflow.md) untuk set perintah
lengkap; lihat [Korpus bukti](./proof-corpora.md) untuk cara
korpus berskala besar disusun di Verum.

---

## 9. Apa yang TIDAK dilakukan verifikasi {#9-what-verification-does-not-do}

Kejujuran adalah bagian dari desain. Kompiler **tidak**:

- **Menghilangkan setiap bug.** Verifikasi membuktikan *properti yang
  Anda tuliskan.* Kebenaran spesifikasi itu sendiri berada di luar
  sistem.
- **Menghilangkan solver dari TCB untuk kewajiban SMT.**
  `Fast`, `Formal`, `Thorough`, `Reliable`, dan `Certified` bergantung pada
  solver SMT dan lapisan translasi untuk kewajiban yang dituntaskan SMT, karena
  `replay_smt_cert` mengembalikan `Err(KernelError.UnsupportedSmtCertificate)`
  alih-alih menerima jejak solver yang buram sebagai derivasi kernel.
  Pemeriksaan kernel independen berlaku bagi term bukti asli tertutup
  (`.vproof` / `verum-native/1`).
- **Menangani non-determinisme konkuren tak terbatas.** Penalaran asinkron
  bersifat sekuensial (happens-before + penjadwalan yang
  *well-founded*); preempsi sembarang bukanlah target verifikasi
  kelas satu. Gunakan `@lock_level(level: N)` dan `@lock_order`
  untuk memeriksa pengurutan perolehan kunci demi kebebasan dari kebuntuan (*deadlock*).
- **Menggantikan pengujian.** Bukti mencakup mesin abstrak; pengujian
  mencakup mesin konkret (presisi float, keanehan OS, tepian
  ABI). Jalankan keduanya.
- **Menggantikan peninjauan.** Aksioma `@framework` hanya seandal
  sitasinya. Jika sitasinya salah, buktinya hampa (*vacuous*).
  Aksioma kerangka kerja harus ditinjau oleh pengelola.

---

## 10. Urutan bacaan {#10-reading-sequence}

Jika Anda baru mengenal verifikasi Verum dan menginginkan gambaran utuhnya,
bacalah subbagian-subbagian berikut dalam urutan ini:

1. [Kontrak](./contracts.md) — bahasa anotasi.
2. [Refleksi penyempurnaan](./refinement-reflection.md) — cara
   tipe penyempurnaan diperluas dengan logika buatan pengguna.
3. [Pengkodean ADT](./adt-encoding.md) — cara tipe jumlah diaksiomatisasi.
4. [Perutean SMT](./smt-routing.md) — cara kewajiban mencapai
   solver.
5. [Penyetelan solver](./solver-tuning.md) — setiap kenop konfigurasi
   yang dipaparkan subsistem solver, beserta resep salin-tempel untuk
   alur kerja umum (sensitif latensi, CI, awakutu/*debugging*,
   riset).
6. [Bukti](./proofs.md) — DSL taktik.
7. [DSL taktik](./tactic-dsl.md) — menulis taktik kustom.
8. [Kernel tepercaya](./trusted-kernel.md) — inti LCF.
9. [Contoh tandingan (*Counterexamples*)](./counterexamples.md) — apa yang dikembalikan
   solver ketika bukti gagal.
10. [Ekspor bukti](./proof-export.md) — format amplop,
    impor lintas alat.
11. [Kubikal & HoTT](./cubical-hott.md) — penalaran ekuasional
    di luar SMT.
12. [Aksioma kerangka kerja](./framework-axioms.md) — kepercayaan terstratifikasi.
13. [Verifikasi bertahap](./gradual-verification.md) — spektrum
    strategi (referensi lengkap).
14. [Alur kerja CLI](./cli-workflow.md) — penggunaan perintah ujung ke ujung.
15. [Korpus bukti](./proof-corpora.md) — cara korpus bukti
    berskala besar disusun di Verum.
16. [Audit kejujuran-bukti](./proof-honesty.md) — klasifikasi badan bukti,
    diagnostik sumber, dan keluaran JSON dari `verum audit --proof-honesty`.
17. [Audit konsistensi-koordinat + kesahihan-kerangka-kerja](./coord-consistency-audit.md)
    — `verum audit --coord-consistency` (gerbang supremum-koordinat-yang-disitasi)
    dan `verum audit --framework-soundness` (pengklasifikasi K-FwAx
    di sisi korpus), menjembatani pemeriksaan kesahihan waktu-kernel dan waktu-audit.
18. [Koherensi operasional](./coherence.md) —
    `core/verify/coherence.vr`: protokol pembawa `CoherenceCert`,
    jumlah 3-arah `CoherenceVerdict`, instans konkret `IdentityCoherenceCert`,
    serta anak tangga `VerifyStrategy` `coherent_static` / `coherent_runtime` / `coherent`
    (ν = ω·2+3 / ω·2+4 / ω·2+5).

Jika Anda hanya memiliki sepuluh menit, bacalah
[Verifikasi bertahap](./gradual-verification.md) dan
[Kernel tepercaya](./trusted-kernel.md). Keduanya bersama-sama mencakup 80% dari
desain ini.

---

## 11. Disiplin multi-kernel {#11-the-multi-kernel-discipline}

Verum membandingkan pemeriksaan istilah-bukti langsung dengan implementasi
Normalisation-by-Evaluation. Keduanya mengonsumsi bahasa sertifikat yang sama dan berbagi
representasi sintaks serta tingkat-semesta (*universe-level*). Slot registri ketiga,
`KernelV0Kernel`, memanggil pemeriksa langsung sebelum memeriksa kebijakan
manifes bootstrap; slot ini bukanlah algoritma pemeriksa istilah ketiga yang independen.

Audit diferensial dalam-proses, audit mutasi, dan audit pemeriksa-referensi
Lean menguji mode kegagalan yang saling melengkapi. Kontrol positif menetapkan
kasus-kasus yang didukung; kontrol penolakan dan uji ganda yang selalu menerima (*always-accept*) memeriksa
bahwa kegagalan dapat diamati. Kesepakatan pada masukan-masukan ini merupakan bukti regresi,
bukan bukti kesahihan umum atau klaim atas teknologi yang unik.

Lihat [verifikasi diferensial](./two-kernel-architecture.md) untuk
mekanismenya dan [profil Noesis](./knowledge-systems.md) untuk cara
mencatat hasil-hasilnya yang terpisah.

---

## 12. Di luar kernel — lapisan meta-kesahihan {#12-beyond-the-kernel-meta-soundness-layers}

Modul-modul tambahan mendeskripsikan refleksi, dependensi teori, logika
pemisahan (*separation logic*), dan kewajiban pelestarian kompiler. Kontribusinya harus
dibaca pada tingkat yang mereka implementasikan:

- **Inventaris refleksi dan fondasi** mencatat persyaratan metateori
  yang dideklarasikan. Pengangkatan semesta (*universe lift*) atau pemeriksaan inklusi-himpunan pada label
  persyaratan bukanlah bukti konsistensi teori itu sendiri.
- **Penalaran pemisahan** memiliki asersi heap eksplisit dan klasifikasi
  kesetiaan-jembatan (*bridge-fidelity*). Pelestarian melalui jembatan terpilih adalah bagian dari
  klaim, bukan implikasi dari namanya.
- **Atestasi codegen** mencatat invarian simulasi yang diusulkan serta status
  buktinya. Teorema kompiler yang disitasi tidak secara otomatis memverifikasi
  tahapan penurunan (*lowering passes*) Verum.
- **Korpus `kernel_v0`** mendeskripsikan penilaian (*judgment*) dan manifes bootstrap.
  Pembungkus Rust pada registri memeriksa deklarasi ini; ia tidak
  mengeksekusi pemeriksa Verum yang di-host sendiri (*self-hosted*).

Permukaan-permukaan ini mendukung tujuan yang ambisius: dependensi yang dapat diinspeksi dari
fondasi hingga program dan perilaku operasional. Setiap mekanisme yang ditambahkan
memerlukan kontrak yang dapat dieksekusi dan bukti (*evidence*) miliknya sendiri sebelum hasil hilir
dapat bergantung padanya.

---

## 13. Katalog gerbang audit lengkap {#13-the-full-audit-gate-catalog}

Setiap klaim verifikasi dapat diinspeksi secara mekanis. `verum audit`
memaparkan **51 gerbang audit individual** di delapan pita (*band*) inspeksi
ditambah agregator `--bundle` (total 52 flag gerbang), bersama tujuh pengubah
keluaran dan pemilihan khusus perintah: `--backend`, `--details`,
`--direct-only`, `--docker` (pengubah backend kontainer untuk
`--cross-format-roundtrip`), `--format`, `--no-coord` (melewati audit coord
per-teorema yang aktif secara bawaan selama `verum audit` polos), dan
`--strict`.

**Pita kesahihan-kernel** (12 gerbang): `--kernel-rules` ·
`--kernel-recheck` · `--kernel-soundness` ·
`--external-prover-replay` · `--differential-lean-checker` ·
`--kernel-v0-roster` · `--kernel-intrinsics` ·
`--kernel-discharged-axioms` · `--differential-kernel` ·
`--differential-kernel-fuzz` · `--reflection-tower` ·
`--codegen-attestation`.

**Pita ATS-V** (6 gerbang): `--arch-discharges` · `--arch-coverage` ·
`--arch-corpus` · `--counterfactual` · `--adjunctions` ·
`--yoneda`.

**Pita kerangka kerja + sitasi** (10 gerbang): `--framework-axioms` ·
`--framework-conflicts` · `--framework-soundness` ·
`--foundation-profiles` · `--accessibility` · `--soundness-iou` ·
`--dependent-theorems <axiom>` · `--apply-graph` ·
`--bridge-discharge` · `--bridge-admits`.

**Pita kebersihan + koherensi** (7 gerbang): `--hygiene` ·
`--hygiene-strict` · `--coord` · `--coord-consistency` ·
`--coherent` · `--epsilon` · `--proof-honesty`.

**Pita lintas-format + ekspor** (3 gerbang): `--round-trip` ·
`--cross-format` · `--owl2-classify`.

**Pita mekanisasi + cakupan** (6 gerbang): `--htt-roadmap` ·
`--ar-roadmap` · `--manifest-coverage` · `--mls-coverage` ·
`--verify-ladder` · `--ladder-monotonicity`.

**Pita perkakas** (2 gerbang): `--proof-term-library` ·
`--signatures`.

**Pita pustaka-standar-prakompilasi + registri** (5 gerbang):
`--stdlib-layers` (klasifikasi lapisan atas arsip tersemat) ·
`--proof-archive` (mendekode tabel `theorems` arsip dan
menyelesaikan ulang masing-masing) · `--cross-format-roundtrip` (perjalanan pulang-pergi per teorema
atas setiap `theorem` / `lemma` / `corollary`) ·
`--trust-extension-report` (cuplikan terbukti/diterima per aturan) ·
`--attribute-registry` (mengekspor setiap atribut yang diketahui kompiler,
beserta target dan aritasnya).

**Agregator**: `--bundle` menjalankan gerbang audit yang dikonfigurasi dan menerbitkan tanda
terima eksekusi saat ini di `target/audit-reports/bundle.json`, dengan ID eksekusi baru dan
hash eksekusi. `checks_passed` mencatat status eksekusi; `l4_load_bearing` bernilai
false. Bundel tidak memuat laporan per gerbang yang lebih lama sebagai bukti dan tidak
mensertifikasi setiap teorema atau lapisan verifikasi. Gunakan [pemutaran ulang bukti asli](../tooling/native-proof-replay.md)
untuk penerimaan sertifikat eksekusi-persis (*exact-run*).

Lihat [Gerbang kesahihan](./soundness-gates.md) untuk
formalisasi tingkat-predikat dan
[ATS-V → protokol audit](../architecture-types/audit-protocol.md)
untuk detail pita demi pita dan skema JSON.

---

## Inventaris fitur {#feature-inventory}

Ringkasan komponen verifikasi di seluruh bagian ini:

**Inti verifikasi**

- **Pengiriman dua lapis** — `VerificationLevel` × `VerifyStrategy`
  dengan tabel kebijakan terperiksa mesin (`evaluate_attempt`). Tiga belas
  strategi dalam tangga bertahap.
- **Tipe penyempurnaan + refleksi** — predikat pengguna murni yang diangkat
  menjadi aksioma solver, termasuk proyeksi atas bidang rekaman dan
  metode protokol.
- **Pengkodean ADT** — tipe data SMT asli per varian dengan penggunaan ulang
  sort yang disinggahkan (*cached*).
- **Primitif kubikal / HoTT** — `PathTy`, `HComp`, `Transp`,
  `Glue` sebagai aturan kernel kelas satu dengan validasi sub-istilah.
- **DSL taktik** — kombinator bentuk-blok, meta-pemrograman Quote/Unquote/GoalIntro,
  registri paket-taktik tingkat-cog (pembayangan/*shadowing* Project
  &gt; ImportedCog &gt; Stdlib), dan modul taktik
  pustaka standar.
- **Siklus hidup contoh tandingan** — ekstrak → minimisasi
  sintaktis (murni, selalu aktif) → minimisasi semantik
  (delta-debugging, Thorough/Certified) → saran perbaikan.
- **Diagnostik pemicu** — validasi struktural W502 / W503 / W504
  atas setiap pemicu kuantor.

**Batas kepercayaan**

- **Pemeriksa sertifikat minimal** — istilah Π/Σ/tipe-identitas tertutup;
  otoritasnya terpisah dari mekanisme `CoreTerm` yang lebih luas.
- **Perbandingan NbE** — algoritma alternatif dengan pembantu sintaks dan
  tingkat-semesta bersama.
- **Amplop sertifikat SMT** — `replay_smt_cert` memvalidasi skema amplop,
  backend, tag aturan, dan hash kewajiban sebelum mengembalikan
  `Err(KernelError.UnsupportedSmtCertificate)`; jejak solver tidak diputar ulang
  atau dipercaya sebagai derivasi bukti kernel.
- **Inventaris fondasi dan refleksi** — persyaratan yang dideklarasikan dan
  pemeriksaan kebijakan, berbeda dari bukti konsistensi.
- **Logika pemisahan dan atestasi kompiler** — kewajiban jembatan dan
  pelestarian eksplisit beserta status bukti masing-masing.
- **Korpus bootstrap `kernel_v0`** — deskripsi aturan sisi-Verum dan
  pembungkus berdukungan-manifes di sekitar pemeriksa langsung.

**Keluaran**

- **Ekspor (`verum export`)** — mendukung `typed-ir` (AST bertipe berversi
  berkas tunggal) dan `owl2-fs` (ontologi OWL 2); menolak format asisten
  pembuktian eksternal (`lean`, `coq`, `agda`, `dedukti`, `metamath`) dengan
  kode keluar `106` sebelum menulis keluaran apa pun; lihat
  [Ekspor bukti](./proof-export.md).
- **Ekstraksi program** — pengangkatan Curry-Howard atas bukti
  konstruktif ke dalam kode yang dapat dijalankan (Verum / OCaml / Lean / Coq) melalui
  `@extract` / `@extract_witness` / `@extract_contract` ditambah direktif
  `realize="<fn>"` untuk pembungkus pengikatan asli (*native-binding*).

**Observabilitas**

- **Pemrofilan tingkat-kewajiban** — perincian `--profile-obligation`
  dengan pewaktuan per kewajiban.
- **Kanal samping diagnostik solver** — `--dump-smt` /
  `--solver-protocol` / `--lsp-mode` yang dirangkai melalui setiap adaptor solver.
- **Stdlib `core.verify`** — permukaan yang menghadap pengguna yang mencerminkan
  tipe `VerificationLevel` / `ProofAttempt` /
  `VerificationOutcome` / `CoherenceCert` / amplop sertifikat milik kompiler.
- **Amplop SmtCertificate (skema v1)** — gerbang `schema_version`,
  `verum_version` + `created_at` + `metadata` berbentuk bebas,
  validasi skema terperiksa mesin sebelum penolakan
  `UnsupportedSmtCertificate` saat pemutaran ulang.
- **Katalog gerbang audit** — 51 gerbang inspeksi individual di delapan pita
  ditambah agregator `--bundle` yang mencatat tanda terima eksekusi per
  eksekusi (`l4_load_bearing: false`) serta tujuh pengubah khusus perintah.

## Lihat juga {#see-also}

- [Arsitektur → kernel tepercaya](../architecture/trusted-kernel.md)
  (perspektif perangkat keras/ABI pada kernel yang sama)
- [Arsitektur → integrasi SMT](../architecture/smt-integration.md)
  (titik integrasi untuk mengganti backend)
- [Bahasa → tipe penyempurnaan](../language/refinement-types.md)
  (sintaks permukaan)
- [Perkakas → CLI](../tooling/cli.md) (`verum verify`, `verum audit`,
  `verum smt-stats`, `verum smt-info`)
