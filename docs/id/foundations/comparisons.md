---
sidebar_position: 4
title: "Perbandingan"
description: "Bagaimana posisi Verum dibandingkan dengan Rust, OCaml, Swift, Idris, Dafny, dan F*."
locale: "id"
canonicalId: "foundations/comparisons"
canonicalSha256: "bbc4b8098ac2a3b4"
slug: "/id/docs/foundations/comparisons"
---

# Bagaimana perbandingan Verum {#how-verum-compares}

Pemosisian terhadap bahasa-bahasa yang idenya diadopsi oleh Verum dan
yang penggunanya paling mungkin tertarik pada Verum. Posisi ini disusun secara jujur:
ketika bahasa pesaing merupakan pilihan yang tepat untuk suatu tugas, halaman ini
menyatakan hal tersebut secara terbuka.

## Mulai cepat {#quick-start}

Lihat kombinasi khas Verum — tipe semantik, batasan penyempurnaan, dan injeksi dependensi eksplisit `using [...]` — berjalan dalam satu program singkat:

```verum
/// Verum's distinct combination in one compact program: semantic types, refinement, and explicit context DI.
context Ticker {
    fn now_ms(&self) -> Int;
}

type FixedTicker is { ms: Int };

implement FixedTicker {
    fn now_ms(&self) -> Int { self.ms }
}

type PositiveBudget is Int{> 0};

fn remaining_ms(deadline: Int, budget: PositiveBudget) -> Int using [Ticker] {
    let elapsed = Ticker.now_ms();
    if deadline > elapsed { deadline - elapsed } else { budget }
}

fn main() {
    provide Ticker = FixedTicker { ms: 100 };
    let rem = remaining_ms(250, 50);
    assert_eq(rem, 150);
    print(f"remaining_ms={rem}");
}
```

## Pemilih cepat: bahasa mana untuk beban kerja mana {#which-language-for-which-workload}

| Beban kerja | Pilihan terkuat | Alasan |
|---|---|---|
| Layanan sistem terverifikasi, API, pengurai, mesin DB/kripto tanpa anotasi lifetime | **Verum** | AOT LLVM asli + keamanan CBGR + penyempurnaan kelas satu, konteks, dan verifikasi SMT bertahap |
| Kode real-time keras / kernel yang membutuhkan ekosistem borrow-checker matang saat ini | **Rust** | Ekosistem `crates.io` yang matang dan perkakas borrow-checker yang teruji |
| Aplikasi platform Apple dan kerangka kerja UI | **Swift** | Integrasi Cocoa/SwiftUI asli dan perkakas Apple SDK |
| Matematika murni terverifikasi mesin & pembuktian teorema interaktif terlebih dahulu | **Lean 4 / Idris 2 / F\*** | Ekosistem asisten bukti dan pustaka taktik khusus |
| Pengajaran atau verifikasi algoritma mandiri tanpa I/O sistem asli | **Dafny** | Bahasa berfokus verifikasi yang ringan dan menargetkan runtime terkelola |

## Tabel ringkasan {#tl-dr-table}

| Fitur / Aspek                        | Verum             | Rust          | Swift             | OCaml           | Haskell      | Idris 2      | Dafny        | F\*         |
|--------------------------------------|-------------------|---------------|-------------------|-----------------|--------------|--------------|--------------|-------------|
| Tipe penyempurnaan                   | kelas satu        | tidak         | tidak             | tidak           | melalui TH/LH | tidak       | ya           | ya          |
| Tipe dependen                        | Σ/Π; path†        | const generics| tidak             | GADT            | promoted kinds / type families | ya | terbatas   | ya          |
| Berbasis SMT                         | ya (dirutekan)    | melalui kani  | tidak             | tidak           | LH (eksternal)| tidak       | ya           | ya          |
| Kepemilikan / peminjaman             | tiga tingkat + CBGR | borrow-ck   | ARC               | tidak           | tidak        | linear opt.  | GC           | F\*→C       |
| Lifetime dalam tanda tangan          | tidak             | ya            | tidak             | tidak           | tidak        | tidak        | tidak        | tidak       |
| Efek samping / dependensi dalam tanda tangan | konteks (`using`) + `throws` + properti komputasional terinferensi (tanpa efek aljabar) | tidak* | throws | efek (OCaml 5) | IO / tipe efek | efek | spesifikasi | efek |
| Async kelas satu                     | ya                | ya            | ya                | ya (OCaml 5)    | IO           | tidak        | tidak        | tidak       |
| Konkurensi terstruktur (nursery)     | bawaan            | crate tokio   | task groups       | lwt / eio       | stm          | tidak        | tidak        | tidak       |
| Atenuasi berbasis kapabilitas        | bawaan            | tidak         | tidak             | tidak           | tidak        | tidak        | tidak        | tidak       |
| Nama pustaka standar jujur semantik  | ya                | `Vec` dll.    | `Array` dll.      | `list` / `array`| `[]`         | `List`       | `seq` dll.   | `list`      |
| Kata kunci cadangan                  | 3 inti (54 tidak dapat diikat di posisi pengikatan)‡ | 52 | 70+ | 42 | ~50 | ~40 | ~50 | ~40 |
| Literal bertag (`sql#`, `rx#`)       | 40+ bawaan§       | tidak         | tidak             | tidak           | TH           | tidak        | tidak        | tidak       |
| Bawaan tanpa biaya untuk keamanan    | Tingkat 1 otomatis| debug_assert  | ARC elision       | —               | —            | linear opt.  | —            | —           |
| Biner asli melalui LLVM              | ya                | ya            | ya                | ya (flambda)    | GHC→LLVM     | backend LLVM | —            | extract→C   |
| Sertifikat bukti                     | ya (strategi cert)| tidak         | tidak             | tidak           | LH (eksternal)| ya          | tidak        | ya          |
| Cubical HoTT / path                  | fragmen CoreTerm† | tidak         | tidak             | tidak           | tidak        | tidak        | tidak        | tidak       |

\* Rust menandai async melalui `async fn` dan kemurnian melalui `const fn`, tetapi
tidak memiliki anotasi *efek* kelas satu yang mencakup IO, state, dan sebagainya.

† `CoreTerm` Verum yang lebih luas merepresentasikan operasi cubical/path. Kalkulus
`.vproof` minimal mendukung Π/Σ dan fragmen tipe identitasnya; kalkulus tersebut tidak
memeriksa derivasi cubical sembarang. Elaborasi sumber, ekspor bukti, dan
cakupan eksekusi harus dinilai secara terpisah. Lihat
[referensi batas kernel](../architecture/trusted-kernel.md).

‡ Hanya 3 kata kunci (`let`, `fn`, `is`) yang dicadangkan secara inti di mana saja,
tetapi parser menolak 54 token kata kunci pada posisi pengikatan variabel. Lihat
[Referensi kata kunci](/id/docs/reference/keywords).

§ Tabel literal komposit aktif (`LiteralKind::Composite`) memetakan 70 ejaan
tag ke 43 tipe target yang berbeda, dengan 16 di antaranya saat ini memiliki
deklarasi di `core/`; lihat peringatan di bawah [Verum vs Rust](#verum-vs-rust).

---

## Verum vs Rust {#verum-vs-rust}

**DNA Bersama**: fokus pada sistem, tipe kuat, tanpa jeda GC, kepemilikan,
abstraksi tanpa biaya, pembangkitan kode LLVM.

### Di mana Verum berbeda {#where-verum-differs}

**Tipe penyempurnaan adalah fitur kelas satu.** `Int { self > 0 }` adalah sebuah tipe,
bukan newtype yang diperiksa saat runtime. Padanan terdekat di Rust adalah
`typed-builder`, `assert!` saat runtime, atau alat eksternal seperti
[`kani`](https://model-checking.github.io/kani/) dan
[`creusot`](https://github.com/creusot-rs/creusot).

**Tipe dependen.** `type SizedVec is n: Int, data: [Int; n];` menyatakan
"panjang `n`, muatan tepat `n` buah `Int`" — kompilator dapat membuktikan
akses indeks aman. Rust memiliki const generics dengan pembatasan yang
signifikan (tidak ada tipe kembalian dependen, tidak ada interaksi penyempurnaan).

**Verifikasi berbasis SMT sebagai fase kompilator.** Verum mengintegrasikan
backend SMT sebagai fase kompilasi kelas satu; `@verify(formal)` merupakan
bagian dari tata bahasa, bukan kait alat eksternal. (Implementasinya mengirimkan
kewajiban ke adaptor solver di balik perute kapabilitas.) Di Rust,
verifikasi berbasis SMT berada di alat eksternal yang mem-parse ulang kode sumber.

**Referensi tiga tingkat.** Verum memiliki `&T` (terkelola, diperiksa CBGR,
anggaran desain `< 15 ns`), `&checked T` (dibuktikan kompilator, 0 ns), `&unsafe T`
(dibuktikan pemrogram, 0 ns). Rust memiliki `&T` (diperiksa borrow checker, 0 ns) dan
`unsafe` (dibuktikan pemrogram). Tingkat tunggal Rust lebih membatasi
pada level kode sumber — CBGR menerima pola yang ditolak oleh borrow checker
Rust. Tingkat tunggal Rust juga lebih sederhana.

**Tanpa lifetime dalam tanda tangan.** Penghitung generasi CBGR menyerap sebagian besar
hal yang dikodekan oleh lifetime. `fn head<T>(xs: &List<T>) -> &T` — tanpa `'a`.
Ini menyederhanakan tanda tangan dan membuat kode generik tingkat tinggi
jauh lebih mudah ditulis. Biayanya: pemeriksaan CBGR saat runtime (Tingkat 0).

**Nama pustaka standar yang jujur secara semantik.** `List`, `Text`, `Map` —
bukan `Vec`, `String`, `HashMap`. Lihat
[Kejujuran Semantik](/id/docs/foundations/semantic-honesty).

**Makro berawalan `@`, tanpa akhiran `!`.** `@derive(Clone)` menggantikan
`#[derive(Clone)]`. `print("x")` adalah fungsi biasa. `f"{x}"`
adalah literal, bukan makro. Lihat
[Metapemrograman](/id/docs/language/meta/overview).

**Konteks eksplisit.** `using [Database, Logger]` menggantikan state
ambien, thread-local, dan global `once_cell`. Lihat
[Sistem Konteks](/id/docs/language/context-system).

**Tipe kapabilitas.** `Database with [Read]` adalah subtipe dari
`Database` — fungsi yang hanya memerlukan akses baca tidak dapat melakukan
penulisan, yang dibuktikan pada tingkat tipe. Tidak ada padanan di Rust.

**Literal bertag bawaan bahasa, bukan tempelan tambahan.**
`sql#"..."`, `json#"..."`, `rx#"..."`, `url#"..."`, `d#"2026-04-17"`
di-lex dan diberi tipe oleh kompilator itu sendiri; padanan terdekat di Rust
adalah makro eksternal dan validasi berbasis `proc-macro`, per crate.

:::warning{title="Sebagian besar belum menghasilkan nilai yang dapat digunakan"}

Pada jalur `LiteralKind::Composite` aktif, kompilator mengenali 70
ejaan tag yang dipetakan ke 43 tipe berbeda, dan **16 dari tipe tersebut ada
di `core/` — 27 tidak ada**. `d#"2026-04-17"` bertipe `DateTime` dan
`url#"..."` bertipe `Uri`, keduanya tidak dideklarasikan oleh `core/`, sehingga tidak
ada yang dapat dipanggil padanya; `sql#"..."` bertipe `SqlQuery`, yang juga tidak ada.
Di antara tag yang memiliki tipe pendukung, `sh#"..."` (`sh`/`shell`/`bash`) diturunkan
langsung menjadi `ShellCommand.new(...)` dengan escaping argumen, sementara sebagian
besar tag lainnya masih menyimpan teks polos saat runtime — dengan konsekuensi
terdokumentasi pada [cookbook/regex](/id/docs/cookbook/regex).

Tiga dari lima bentuk yang disebutkan dalam paragraf ini berada di kelompok tipe yang
belum ada tersebut. Periksa salah satunya dengan cara yang sama — jawabannya mencakup
seluruh pengujian:

```bash
grep -rnE '^ *(public |pub )?type +DateTime\b'  core/ --include='*.vr'
grep -rnE '^ *(public |pub )?type +JsonValue\b' core/ --include='*.vr'
```

Yang pertama tidak mencetak apa pun dan yang kedua mencetak sebuah deklarasi. Jumlah
di atas adalah nyata dan proses lexing-nya nyata; nilai bertipe di ujungnya
sebagian besar belum ada.
:::

### Kapan Rust menjadi pilihan yang tepat {#when-rust-is-the-right-call}

- Anda membutuhkan ekosistem crates.io hari ini.
- Anda mengerjakan sistem tertanam `no_std` di mana Rust sudah matang.
- Tim Anda sudah sangat mendalam di Rust dan proyek tidak akan
  mendapat manfaat signifikan dari tipe penyempurnaan.
- Anda menginginkan sistem tipe yang lebih sederhana yang tetap menangkap bug kepemilikan.

---

## Verum vs Swift {#verum-vs-swift}

**DNA Bersama**: penghitungan referensi bergaya ARC tersedia (`Shared<T>`),
klausa `throws` pada fungsi, pencocokan pola, protokol.

### Di mana Verum berbeda {#where-verum-differs-1}

- **Referensi tiga tingkat vs ARC seragam.** Tingkat 0 Verum adalah CBGR
  (bukan ARC); `Shared<T>` tersedia tetapi bersifat opsional (opt-in).
- **Tipe penyempurnaan.** Swift tidak memilikinya.
- **Abstraksi tipe dan dependensi.** `some P` di Swift menyembunyikan tipe
  konkret sembari mempertahankan identitasnya; `any P` adalah wadah eksistensial
  yang tipe dasarnya dapat bervariasi. Keduanya tidak boleh disamakan dengan konstruksi
  Π/Σ terindeks-nilai milik Verum. Ini adalah mekanisme yang berbeda, bukan
  hierarki kekuatan. Lihat [tipe protokol opaque dan boxed di Swift](https://docs.swift.org/latest/documentation/the-swift-programming-language/opaquetypes/).
- **Verifikasi SMT.** Swift tidak memilikinya.
- **Pustaka standar jujur secara semantik.** `Array`, `String`,
  `Dictionary` di Swift lebih mendekati kejujuran operasional.
- **3 kata kunci cadangan inti.** Swift memiliki 70+; Verum mencadangkan 3 kata
  kunci inti (`let`, `fn`, `is`), sementara 54 token kata kunci tidak dapat diikat
  pada posisi pengikatan variabel (lihat
  [Referensi kata kunci](/id/docs/reference/keywords)).

### Kapan Swift menjadi pilihan yang tepat {#when-swift-is-the-right-call}

- Pengembangan iOS / macOS.
- Anda menginginkan prediktabilitas ARC dan ekosistem Apple.

---

## Verum vs OCaml {#verum-vs-ocaml}

**DNA Bersama**: kerangka sintaksis keluarga ML, varian dengan pencocokan
pola, inferensi tipe, kompilasi cepat, ekspresivitas yang mengutamakan
fungsional.

### Di mana Verum berbeda {#where-verum-differs-2}

- **Kepemilikan dan referensi.** OCaml memiliki GC seragam; Verum memiliki
  tiga tingkat referensi tanpa GC.
- **Tipe penyempurnaan.** OCaml tidak memilikinya.
- **Tipe dependen.** OCaml memiliki GADT tetapi tanpa tipe Σ/Π/path.
- **Efek aljabar vs konteks.** OCaml 5 memiliki efek aljabar dengan handler yang dapat dilanjutkan
  dan peralihan tumpukan berbasis fiber. Verum memiliki **konteks berbasis
  kapabilitas** (`using [...]`) ditambah `throws` eksplisit — alternatif yang secara sadar
  dirancang lebih ringan. Konteks adalah dispatch vtable pada penyimpanan
  lokal-tugas (~5–30 ns); konteks tidak mendukung `resume`, tetapi juga tidak
  membayar biaya operasi-efek pada setiap pemanggilan. Pertukaran (trade-off) ini
  dijelaskan secara rinci di
  [Bahasa → Sistem konteks → Apa yang *bukan* konteks](/id/docs/language/context-system#what-contexts-are-not-a-deliberate-alternative-to-algebraic-effects).
- **Konkurensi.** Verum menyertakan konkurensi terstruktur (`nursery`)
  dan `select` secara bawaan; OCaml bergantung pada pustaka `eio` / `lwt`.
- **DSL Pembuktian.** OCaml tidak memilikinya; Verum mengintegrasikan teorema dan taktik.

### Kapan OCaml menjadi pilihan yang tepat {#when-ocaml-is-the-right-call}

- Anda membutuhkan siklus kompilasi kode asli yang ketat seperti yang menjadi keunggulan OCaml.
- Anda menginginkan efek aljabar sebagai primitif pustaka.
- Masalah Anda terurai dengan rapi di atas GC; Anda tidak memerlukan
  kendali memori berbutir halus.

---

## Verum vs Haskell {#verum-vs-haskell}

**DNA Bersama**: sistem tipe yang kuat dan ekspresif; kecenderungan
murni secara default; type class (*protokol* di Verum).

### Di mana Verum berbeda {#where-verum-differs-3}

- **Efek dan dependensi.** `IO` di Haskell merepresentasikan aksi dengan
  pengurutan eksplisit; `using [...]` di Verum mengekspos kapabilitas konteks
  yang dibutuhkan. Akses dependensi dan komposisi efek merupakan kontrak yang
  berbeda. Klaim kekuatan ekspresif yang setara memerlukan terjemahan terdefinisi
  yang mempertahankan perilaku, efek, dan handler; tidak ada yang ditetapkan
  di sini. Lihat [semantik I/O Haskell](https://www.haskell.org/onlinereport/haskell2010/haskellch7.html)
  dan [sistem konteks Verum](/id/docs/language/context-system).
- **Kemalasan (Laziness).** Haskell bersifat lazy secara default. Verum bersifat strict; struktur
  data lazy bersifat opsional (opt-in).
- **Model memori.** Haskell memiliki GC. Verum memiliki tiga tingkat referensi.
- **SMT / verifikasi.** Haskell bergantung pada LiquidHaskell (pengaya
  eksternal); Verum mengintegrasikan SMT sebagai fase kelas satu.
- **DSL Pembuktian.** Haskell tidak memiliki bahasa pembuktian terintegrasi; Verum memiliki
  teorema dan taktik.
- **Pemrograman tingkat tipe.** `DataKinds` GHC mempromosikan tipe data yang sesuai
  menjadi kind, dan type family mendukung fungsi tingkat tipe. Verum mengekspos
  konstruksi fungsi-dependen dan pasangan-dependen; representasi cubical-nya yang
  lebih luas memiliki batas fragmen sebagaimana dijelaskan di atas. Fakta-fakta ini
  saja tidak menetapkan ketercakupan (containment) di antara kedua bahasa secara penuh. Lihat
  [promosi tipe data GHC](https://ghc.gitlab.haskell.org/ghc/doc/users_guide/exts/data_kinds.html).

### Kapan Haskell menjadi pilihan yang tepat {#when-haskell-is-the-right-call}

- Tim Anda berkembang pesat di lingkungan fungsional lazy.
- Anda menginginkan ekosistem Hackage yang sudah ada.

---

## Verum vs Idris 2 / Agda / Coq / Lean {#verum-vs-idris-2-agda-coq-lean}

Sistem-sistem ini berbagi tipe dependen dan pemisahan antara konstruksi bukti
dan pemeriksaan bukti. Kalkulus, model runtime, dan pustaka yang didukung
berbeda; daftar periksa fitur bukanlah pemeringkatan kekuatan matematis.

### Garis dasar aktual Lean {#lean-s-actual-baseline}

Lean menggabungkan bahasa pemrograman dengan penalaran formal. Kernelnya
memeriksa term eksplisit, dan implementasi pemeriksa independen ada dalam
Rust dan Lean. Pemeriksa ganda oleh karena itu merupakan teknik rekayasa
bersama, bukan keunggulan eksklusif Verum.
[Referensi kernel Lean](https://lean-lang.org/doc/reference/latest/Elaboration-and-Compilation/).

Lean juga mendukung definisi `partial` dan `unsafe` yang dapat dieksekusi dengan
pembatasan eksplisit atas penggunaannya dalam bukti. Rekursi umum dalam
kode aplikasi tidak mewajibkan setiap program dibuktikan total.
[Referensi rekursi Lean](https://lean-lang.org/doc/reference/latest/Definitions/Recursive-Definitions/).

Untuk kedua sistem, menerima suatu bukti dan menetapkan bahwa pernyataannya
bermakna sesuai maksud penulis adalah dua pemeriksaan terpisah. Aksioma yang diimpor dan
kepercayaan evaluasi asli juga termasuk ke dalam profil yang dipilih.
[Memvalidasi bukti Lean](https://lean-lang.org/doc/reference/latest/ValidatingProofs/).

### Arah konkret Verum {#verum-s-concrete-direction}

Verum bertujuan menghubungkan pemrograman sistem, disiplin memori/referensi,
kontrak, dan artefak bukti dalam satu platform bahasa. Titik perluasan yang berguna
bersifat spesifik:

| Mekanisme | Permukaan saat ini | Batas yang dipersyaratkan |
|---|---|---|
| Pemutaran ulang term bukti | Sertifikat Π/Σ/tipe identitas tertutup | Nyatakan kalkulus persis, pernyataan yang diperiksa, dan jembatan sumber yang didukung |
| Berbagai strategi pemeriksaan | Pemeriksaan langsung dan NbE, ditambah kebijakan manifes | Pertahankan dependensi bersama dan hasil yang tidak lengkap |
| Inventaris fondasi | Klasifikasi sitasi dan pemeriksaan konflik yang diketahui | Klasifikasi tidak membangun interpretasi atau membuktikan konsistensi |
| Interoperabilitas teori | Ekspor dan atribusi kerangka kerja | Pisahkan kerangka pernyataan dari derivasi yang diterjemahkan |
| Verifikasi aplikasi | Kontrak, perutean solver, dan perkakas eksekusi | Identifikasi kepercayaan solver dan kewajiban pelestarian runtime |

[Referensi batas kernel](../architecture/trusted-kernel.md) menetapkan
apa yang dibuktikan oleh antarmuka tersebut. [Jembatan sumber](../verification/knowledge-systems.md#source-to-goal-boundary)
secara eksplisit menolak bentuk AST yang tipe dan cakupannya tidak dapat diterjemahkan
secara setia; ini terpisah dari penerimaan term formal yang disediakan secara manual.
Kombinasinya bernilai untuk
[integrasi sistem pengetahuan](../verification/knowledge-systems.md):
asumsi, bukti, dan perilaku yang dapat dieksekusi dapat dijaga agar tetap terlihat bersama.
Hal ini tidak menetapkan keabsahan (soundness) yang lebih tinggi, fondasi yang lebih kuat, kinerja yang
lebih unggul, atau kesetaraan fitur penuh dengan pembukti lain.

### Memilih alat {#choosing-a-tool}

Gunakan pembukti dan pustaka yang sudah memformalkan matematika yang
diandalkan oleh proyek Anda. Evaluasi Verum ketika integrasi bahasa aplikasinya
dan antarmuka verifikasi eksplisitnya menyelesaikan masalah rekayasa yang konkret;
periksa backend dan fragmen bukti yang relevan pada beban kerja Anda sendiri.
Kedua pilihan tersebut tidak menuntut memperlakukan sistem lainnya sebagai batas teoretis.

---

## Verum vs F\* {#verum-vs-f}

**DNA Bersama**: tipe penyempurnaan, verifikasi berbasis SMT, fokus pada
verifikasi praktis.

### Di mana Verum berbeda {#where-verum-differs-4}

- **Antarmuka otomasi.** Verum mengekspos perutean solver dan mode
  verifikasi. F\* menggabungkan otomasi SMT dengan taktik Meta-F\* yang dapat diprogram;
  pemilihan solver saja tidak memeringkat kekuatan pembuktiannya. Bandingkan
  tujuan yang didukung, bukti yang dipertahankan, dan batas kepercayaan. Lihat
  [taktik F\*](https://fstar-lang.org/tutorial/book/part5/part5_meta.html).
- **Integrasi sistem.** Verum mengembangkan model referensi tiga tingkatnya
  di dalam platform bahasa. F\* memiliki beberapa jalur ekstraksi dan
  fasilitas pemrograman imperatif terverifikasi, termasuk Pulse untuk kode
  konkuren. Jaminan memori dan konkurensinya bergantung pada fragmen sumber
  dan jalur ekstraksi yang dipilih, bukan semata-mata pada bahasa keluarannya.
- **Representasi cubical.** `CoreTerm` Verum yang lebih luas memuat operasi
  cubical. Ini adalah permukaan perluasan yang konkret; ini bukan klaim bahwa
  bukti cubical HoTT sembarang diterima oleh pemeriksa minimalnya atau
  diterjemahkan melalui setiap backend.
- **Perkakas.** Verum menyediakan LSP dan alat interaktif. F\* mendukung baik
  Emacs maupun VS Code, termasuk pengembangan interaktif inkremental. Evaluasi
  editor dan alur kerja yang relevan secara langsung.
  [Ikhtisar resmi F\*](https://github.com/FStarLang/FStar/blob/master/README.md)
  menjelaskan dukungan editor, ekstraksi, dan Pulse.

### Kapan F\* menjadi pilihan yang tepat {#when-f-is-the-right-call}

- Anda menulis kode sistem yang menargetkan Low\* (kriptografi, tumpukan
  jaringan) dan pustaka standar serta bukti F\* yang ada menjadi penopang utama.
- Anda sudah mendalam di ekosistem F\*.

---

## Verum vs Dafny {#verum-vs-dafny}

**DNA Bersama**: tipe penyempurnaan, verifikasi berbasis SMT,
verifikasi yang berorientasi pengembang.

### Di mana Verum berbeda {#where-verum-differs-5}

- **Integrasi runtime.** Dafny menggunakan backend kompilasi yang dipilihnya;
  Verum mengembangkan runtime dengan referensi tiga tingkat. Bandingkan alokasi
  konkret dan kontrak verifikasi untuk beban kerja target.
- **Koleksi.** Sequence, set, dan map di Dafny adalah tipe nilai matematis
  dengan semantik yang didefinisikan oleh bahasa. Representasi terkompilasinya tidak
  mereduksinya menjadi pembungkus tipis di sekitar koleksi host. Pilihan penamaan
  Verum adalah preferensi API, bukan jaminan matematis yang lebih kuat.
- **Koinduksi.** Dafny mendukung tipe data koinduktif dan greatest lemma.
  Mekanisme tersebut berbeda dari konstruktor cubical/path dalam
  representasi Verum yang lebih luas; keduanya tidak saling menggantikan.
- **Pengembangan bukti.** Dafny menggabungkan pelepasan SMT dengan lemma eksplisit,
  induksi, asersi, blok `assert ... by`, dan bukti `calc`. Mode verifikasi
  Verum mengonfigurasi kebijakan pemeriksaan dan otomasi; menghitung
  nama mode tidak mengukur daya ekspresi bukti. Perbandingan yang berguna
  melacak struktur bukti, asumsi, dan bukti yang dapat direproduksi untuk
  kewajiban yang sama.

Mekanisme Dafny ini dispesifikasikan dalam
[manual referensinya](https://dafny.org/dafny/DafnyRef/DafnyRef).

### Kapan Dafny menjadi pilihan yang tepat {#when-dafny-is-the-right-call}

- Anda memerlukan integrasi erat dengan .NET atau JVM.
- Anda menginginkan perangkat pengajaran bahasa ini yang teruji —
  playground daringnya sangat baik untuk pengenalan verifikasi.

---

## Verum vs Zig {#verum-vs-zig}

**DNA Bersama**: fokus sistem, kendali eksplisit, comptime (`meta`
di Verum), tanpa alokasi tersembunyi.

### Di mana Verum berbeda {#where-verum-differs-6}

- **Tipe.** Verum memiliki tipe penyempurnaan dan tipe dependen; Zig tidak
  memilikinya.
- **Verifikasi.** Verum memiliki verifikasi SMT sebagai fase kompilator;
  Zig mengandalkan pengujian saat runtime dan `unreachable`.
- **Kepemilikan.** Zig tidak memilikinya; pemrogram mengelola alokator
  secara eksplisit. Verum memiliki CBGR + tiga tingkat.
- **Async.** Zig menghapus async di 0.11; async di Verum
  mengutamakan konkurensi terstruktur.
- **Kata kunci cadangan.** Verum mencadangkan 3 kata kunci inti (54 tidak dapat
  diikat pada posisi pengikatan; lihat
  [Referensi kata kunci](/id/docs/reference/keywords)); Zig ~40.

### Kapan Zig menjadi pilihan yang tepat {#when-zig-is-the-right-call}

- Anda menginginkan kendali alokator manual di setiap batas.
- Anda menginginkan bahasa yang lebih kecil daripada Verum.
- Anda membutuhkan dukungan kompatibilitas C milik Zig.

---

## Verum vs Go / Java / Kotlin / Swift untuk server / C# {#verum-vs-go-java-kotlin-swift-for-servers-c}

Verum tidak bersaing secara langsung. Bahasa-bahasa ini menyasar prioritas
yang berbeda — iterasi cepat, runtime terkelola, ekosistem luas,
perkakas industri. Verum lebih sulit dipelajari dan lebih lambat ditulis
pada awalnya.

Pertanyaannya adalah apakah invarian yang Anda kirimkan sepadan dengan
biaya pembelajarannya. Layanan CRUD yang tidak diverifikasi tidak
jauh lebih buruk secara katastrofik dibandingkan layanan CRUD yang diverifikasi. Algoritma
konsensus yang tidak diverifikasi terkadang *memang* demikian. Pilihlah sesuai kebutuhan.

---

## Kapan Verum menjadi pilihan yang tepat {#when-verum-is-the-right-call}

- **Sistem kritis-keselamatan**: kernel, hypervisor, kripto,
  konsensus, pemroses transaksi.
- **Implementasi protokol** di mana kesalahan off-by-one berarti sebuah CVE.
- **Sistem keuangan** di mana kebenaran mengungguli kecepatan rilis ke pasar.
- **Proyek riset** yang membutuhkan kinerja kompilasi nyata *sekaligus*
  bukti nyata.
- **Pipeline data dan ETL** di mana invarian bentuk menjadi penopang utama
  (lihat [cookbook/shape-safe](/id/docs/cookbook/shape-safe)).
- **Di mana pun Anda saat ini menulis** `// SAFETY: ...` **dan berharap
  solver akan memeriksanya.**

## Kapan Verum bukan pilihan yang tepat {#when-verum-is-the-wrong-call}

- Anda membutuhkan crate / paket yang belum tersedia di ekosistem
  Verum dan biaya porting-nya terlalu mahal.
- Tim belum siap bernalar tentang tipe penyempurnaan (hal tersebut dapat
  dilewati, tetapi itu menghilangkan separuh nilainya).
- Anggaran kebenaran domain tidak membenarkan investasi pembelajaran
  (prototipe cepat, skrip, perkakas sekali pakai).
- Anda membutuhkan fitur runtime terkelola yang spesifik untuk platform
  .NET / JVM / JS.

---

## Lihat juga {#see-also}

- **[Prinsip Rekayasa](/id/docs/foundations/principles)** — sepuluh prinsip
  rekayasa yang ditegakkan Verum.
- **[Kejujuran Semantik](/id/docs/foundations/semantic-honesty)** —
  filosofi penamaan yang membentuk pustaka standar.
- **[Verifikasi Bertahap](/id/docs/foundations/gradual-verification)** —
  tangga tiga belas strategi yang membedakan Verum dari Rust
  maupun Coq.
- **[Migrasi dari Rust / TypeScript / Go](/id/docs/migrating/from-rust)**
  — panduan terjemahan konkret.
