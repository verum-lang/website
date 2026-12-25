---
sidebar_position: 8
title: Contoh Penyangkal
description: "Dokumentasi Verum: Contoh Penyangkal."
locale: "id"
canonicalId: "verification/counterexamples"
canonicalSha256: "76b8e2785694fa44"
slug: "/id/docs/verification/counterexamples"
---

# Contoh Penyangkal {#counterexamples}

> Ketika solver tidak dapat membuktikan suatu kewajiban, ia mengembalikan `sat`
> pada tujuan yang dinegasikan — penetapan nilai konkret yang melanggar
> klaim tersebut. Verum mengubah model mentah tersebut menjadi **contoh
> penyangkal yang dapat ditindaklanjuti** yang menunjuk pada nilai nyata
> di dalam kode pengguna.

Contoh penyangkal adalah padanan kegagalan pengujian dengan masukan yang
terekam dalam sistem pembuktian. Memahami apa yang ada di dalamnya, bagaimana
ia diekstrak, dan bagaimana ia diminimalkan adalah pembeda antara perbaikan
cepat dan menghabiskan pagi hari menatap dump model solver mentah.

---

## 1. Kapan contoh penyangkal dipancarkan {#1-when-a-counterexample-is-emitted}

Salah satu dari strategi berikut menghasilkan contoh penyangkal saat gagal:

| Strategi     | Saat gagal memancarkan contoh penyangkal?                                |
|--------------|--------------------------------------------------------------------------|
| `Runtime`    | Tidak — asersi waktu jalan langsung panik dengan nilai yang melanggar.  |
| `Static`     | Ya — galat build disertai contoh penyangkal.                             |
| `Formal`     | Ya — galat build disertai contoh penyangkal.                             |
| `Fast`       | Ya — tetapi minimisasi dilewati (menjaga waktu build tetap singkat).     |
| `Thorough`   | Ya — disertai minimisasi dan fase reduksi hipotesis.                     |
| `Certified`  | Ya — disertai minimisasi dan catatan yang menunjukkan backend mana yang sepakat. |
| `Synthesize` | Penyintesis tidak mengembalikan kandidat; "contoh penyangkal" adalah kelas masukan yang tidak memiliki badan bentuk tertutup. |

Kewajiban yang mengembalikan `unknown` (solver kehabisan waktu atau mencapai
batas sumber dayanya) TIDAK menghasilkan contoh penyangkal — solver tidak
dapat memutuskan, sehingga tidak ada instans pelanggar yang dikonstruksi.
Hasil `unknown` dilaporkan secara terpisah dengan diagnostik yang
membedakannya dari `sat`.

---

## 2. Anatomi contoh penyangkal {#2-anatomy-of-a-counterexample}

Contoh penyangkal lengkap (pada `--counterexample=full`) berisi:

```text
error<E500>: contract violation — ensures clause failed
  --> core/math/arith.vr:42:5
   |
40 | fn safe_div(a: Int, b: Int) -> Int
41 |     requires b != 0
42 |     ensures result == a / b
   |     ^^^^^^^^^^^^^^^^^^^^^^^ this ensures clause is falsifiable
43 | {
44 |     a / b
45 | }
   |

Counterexample:
    a = -3
    b = 2
    result = -1   (expected: -2 for floor division, got -1 for truncation)

Contradiction:
    a / b computes via truncation: -3 / 2 == -1
    The ensures clause reads a / b symbolically as floor: -3 / 2 == -2
    The two disagree at negative dividends.

Source chain:
    - `result == a / b`   at line 42:13 (ensures clause)
    - body evaluates `a / b` via Int.div(a, b)  at line 44
    - Int.div is truncating; floor_div available as separate intrinsic

Suggested fixes:
  1. Use `a.floor_div(b)` if you meant floor division.
  2. Weaken the ensures to `a / b == result && (a < 0 && b > 0 ⇒ result * b >= a)`.
  3. Extract a pure helper that models truncation correctly, so it
     reflects.

help: run `verum verify --counterexample=minimal core/math/arith.vr`
      for the single-page version without source-chain detail.
```

Keempat bidang (penetapan variabel bebas, kontradiksi, rantai sumber,
saran perbaikan) diproduksi secara berurutan oleh tahap pipeline yang berbeda;
lihat §4 untuk jalur implementasinya.

---

## 3. Mode {#3-modes}

### 3.1 `none` {#3-1-none}

Menekan pencetakan contoh penyangkal; tetap memancarkan galat. Gunakan
untuk pipeline CI di mana artefak dikumpulkan secara terpisah.

### 3.2 `minimal` (bawaan di `Fast`) {#3-2-minimal-default-in-fast}

Hanya penetapan variabel bebas. Satu atau dua baris per variabel:

```text
Counterexample:
    a = -3, b = 2, result = -1
```

### 3.3 `standard` (bawaan di `Static`, `Formal`) {#3-3-standard-default-in-static-formal}

Penetapan variabel bebas + pernyataan kontradiksi satu baris.
Tanpa rantai sumber, tanpa saran perbaikan.

### 3.4 `full` (bawaan di `Thorough`, `Certified`) {#3-4-full-default-in-thorough-certified}

Keempat bidang sebagaimana ditampilkan pada §2.

### 3.5 `json` {#3-5-json}

Dapat dibaca mesin. Bentuknya stabil lintas versi (skema berversi).
Berguna untuk integrasi IDE dan dasbor CI.

```json
{
  "schema_version": 1,
  "file": "core/math/arith.vr",
  "span": { "start": { "line": 42, "col": 5 }, "end": { "line": 42, "col": 28 } },
  "clause": "ensures",
  "assignments": [
    { "name": "a", "value": -3, "type": "Int" },
    { "name": "b", "value": 2, "type": "Int" },
    { "name": "result", "value": -1, "type": "Int" }
  ],
  "contradiction": "a / b computes via truncation; ensures reads a / b as floor division",
  "source_chain": [
    { "file": "core/math/arith.vr", "line": 42, "col": 13, "reason": "ensures clause body" },
    { "file": "core/math/arith.vr", "line": 44, "col": 5,  "reason": "body evaluates via Int.div" }
  ],
  "suggested_fixes": [ "use .floor_div", "weaken ensures", "extract a pure helper" ]
}
```

---

## 4. Pipeline ekstraksi {#4-extraction-pipeline}

Contoh penyangkal dibangun dalam tiga langkah. Segala sesuatu pada bagian
ini berada di `verum_smt::counterexample`.

### 4.1 Langkah 1 dan 2 — Ekstraksi model dan penamaan {#4-1-steps-1-and-2-model-extraction-and-naming}

Ketika lapisan SMT mengembalikan `sat`, `CounterExampleExtractor::new`
mengambil model solver dan `extract(var_names, constraint)` menelusurinya
sekali, mempertahankan konstanta yang nama deklarasinya cocok dengan salah
satu variabel yang diminta dan mengonversi setiap interpretasi menjadi
`CounterExampleValue` (`Int`, `Bool`, `Float`, `Text`, larik).

Ekstraksi dan penamaan adalah FASE YANG SAMA, bukan dua: `extract_value`
menemukan konstanta BERDASARKAN NAMA VERUM-NYA dalam deklarasi model,
sehingga tidak ada tahap mentah terpisah untuk diterjemahkan kembali.

Implementasi: `verum_smt::counterexample::CounterExampleExtractor`
— `new(&model)` lalu `extract(&var_names, constraint)`.

### 4.2 Langkah 3 — Baris kontradiksi {#4-2-step-3-the-contradiction-line}

`CounterExample::new` menurunkan `description`-nya dari penetapan nilai
dan kendala yang dilanggar: peta penetapan yang kosong menghasilkan
`Constraint '<c>' is always false`, dan jika tidak kosong, deskripsi
mencantumkan pasangan `name = value` dalam urutan terurut bersama kendala
tersebut.

Ini adalah langkah pemformatan terhadap model, bukan interpretasi abstrak
atas tujuan.

Implementasi: `CounterExample::new` (metode privat `generate_description`);
dirender untuk pengguna oleh `CounterExample::format_with_suggestions`.

### 4.4 Tahap 4 — Minimisasi {#4-4-stage-4-minimization}

Verum menerapkan minimisasi dalam dua fase — satu fase murni, satu fase
didukung solver:

**Fase 4a: minimisasi sintaksis** (selalu diterapkan). Fase murni tanpa
panggilan balik yang membuang setiap penetapan yang nama variabelnya tidak
muncul dalam string kendala yang dilanggar. Solver SMT sering melaporkan
konstanta predikat pembantu yang tidak pernah ditulis pengguna; fase
sintaksis menghapusnya sehingga contoh penyangkal hanya menyebutkan variabel
yang benar-benar menjadi tumpuan pelanggaran.

Pencocokan batas kata: `x` dipertahankan hanya ketika kendala memuat `x`
sebagai token pengenal utuh — pencocokan substring di dalam `xyz` TIDAK
dihitung. Hal ini menjaga pemangkas tetap konservatif terhadap negatif
palsu (positif palsu berbiaya murah — kita mempertahankan variabel tak
terpakai; negatif palsu adalah bug — kita akan menyembunyikan variabel
yang relevan).

**Fase 4b: minimisasi delta-debugging**
(`CounterExampleMinimizer::minimize`, dijangkau melalui
`CounterExampleAnalyzer::minimize`). Fase ini menerima predikat `is_failing`
yang disediakan pemanggil dan membuang penetapan satu per satu, mempertahankan
suatu variabel hanya ketika penghapusannya menghentikan kegagalan kewajiban.
Predikat tersebut adalah tempat terjadinya pemecahan ulang (re-solve),
sehingga biayanya menjadi tanggungan pemanggil, bukan fase ini.

Komposisi pipeline: `extract → minimize_syntactic → minimize`. Fase
sintaksis memperkecil ranah masukan untuk fase delta-debugging; pemanggil
yang tidak menyediakan predikat hanya menjalankan fase sintaksis (tanpa
biaya pemecahan ulang).

Reduksi dilakukan per PENETAPAN (buang satu variabel dan uji ulang).
Penyempitan nilai di dalam sebuah variabel — pencarian biner bilangan bulat
menuju nol, penyusutan `List<T>` elemen demi elemen — tidak diimplementasikan,
dan demikian pula batas waktu (timeout) pada fase ini.

### 4.5 Langkah 4 — Saran {#4-5-step-4-suggestions}

`verum_smt::counterexample::generate_suggestions(counterexample,
constraint)` membaca TEKS KENDALA dan penetapan nilai lalu memancarkan
saran dalam bahasa lugas. Aturan yang dimilikinya saat ini:

- perbandingan numerik yang saksinya melanggar perbandingan tersebut —
  "Add precondition: require `x > 0`", menyebutkan nama variabel dan batas
  yang diambil dari kendala;
- kendala yang mengandung `/` — periksa pembagian dengan nol;
- kendala yang menyebutkan `length` atau `size` — verifikasi bahwa indeks
  berada dalam batas;
- selain itu, satu fallback tunggal: "Add stronger preconditions to rule
  out this case".

Keluarannya dirender oleh `CounterExample::format_with_suggestions`.

Basis aturan tersebut adalah rantai `if` tetap atas string kendala, bukan
permukaan plugin dan bukan digerakkan oleh AST; tidak ada modul aturan yang
dapat diperluas.

### 4.6 Klasifikasi kategori kegagalan {#4-6-failure-category-classification}

Setiap contoh penyangkal membawa tag terstruktur `FailureCategory` yang
mengklasifikasikan mode kegagalan keamanan waktu jalan. Kategori ini
mengarahkan pengiriman perbaikan cepat IDE, penghitung telemetri, dan
tautan dokumentasi — konsumen bercabang berdasarkan kategori alih-alih
mengurai string kontradiksi yang dapat dibaca manusia.

Taksonomi ini bersifat **tertutup** (enam tag; penambahan merupakan peristiwa
versi bahasa) dan terpartisi ke dalam tiga sumbu ortogonal melalui flag
pengklasifikasi. Tabel lengkapnya:

| Kategori              | `is_arithmetic_failure` | `is_memory_failure` | `has_quickfix_pattern` | `is_catch_all` |
|-----------------------|:-----------------------:|:-------------------:|:----------------------:|:--------------:|
| `DivisionByZero`      | ✓                       |                     | ✓                      |                |
| `ArithmeticOverflow`  | ✓                       |                     | ✓                      |                |
| `IndexOutOfBounds`    |                         | ✓                   | ✓                      |                |
| `NullDereference`     |                         | ✓                   | ✓                      |                |
| `NegativeValue`       | ✓                       |                     | ✓                      |                |
| `Other`               |                         |                     |                        | ✓              |

Dua invarian lintas-bidang dipasak oleh uji penyimpangan (drift-test)
`meta_pin_failure_category_round_trip_and_partitions` di
`verum_smt::counterexample` dan muncul sebagai kegagalan uji jika pernah
menyimpang:

* **Aritmetika ⊕ memori** — suatu kategori adalah aritmetika, memori, atau
  bukan keduanya (penangkap semua / catch-all), tidak pernah keduanya
  sekaligus. Dipasak agar kategori hibrida di masa depan (misalnya
  "overflow aritmetika pointer") memaksa reklasifikasi eksplisit.
* **`has_quickfix_pattern ⇔ ¬is_catch_all`** — kesamaan eksak. Setiap
  kategori bernama memiliki penjaga terstruktur yang dapat ditawarkan IDE
  (`x != 0` untuk `DivisionByZero`, pemeriksaan batas untuk `IndexOutOfBounds`,
  dll.); hanya penangkap semua `Other` yang tidak memilikinya. Penambahan
  kategori bernama baru yang tidak memiliki pola perbaikan cepat akan
  terdeteksi di sini.

Setiap varian membawa bidang `display_name` (misalnya `"Division by Zero"`,
`"Index Out of Bounds"`) yang digunakan bersama oleh format kawat JSON dan
pemancar manusia — sumber kebenaran tunggal untuk label kategori yang dapat
dibaca manusia. Implementasi `Display` lama yang sebelumnya menyandikan
enam string tampilan secara langsung kini menyusut menjadi satu baris yang
membaca dari tabel `FailureCategory::meta()`.

Kategori diekspos dalam format kawat JSON sebagai bidang `category`
bersama himpunan flag per varian:

```json
{
  "schema_version": 1,
  "category": {
    "name": "division_by_zero",
    "display_name": "Division by Zero",
    "is_arithmetic_failure": true,
    "is_memory_failure": false,
    "has_quickfix_pattern": true,
    "is_catch_all": false
  },
  ...
}
```

Plugin IDE yang ingin merender filter "tampilkan hanya kegagalan keamanan
memori", atau dasbor CI yang ingin menghitung regresi domain aritmetika
secara terpisah, bercabang berdasarkan flag pengklasifikasi alih-alih
menghitung satu per satu nama varian. Kategori baru hadir dengan jawaban
flag pengklasifikasinya yang telah diputuskan sebelumnya dalam tabel paket
fakta bergaya `core_metadata`, yang berarti konsumen tidak pernah perlu
menangani jalur fallback "kategori tidak dikenal" — setiap nilai
`FailureCategory` yang dipancarkan runtime memiliki paket fakta yang lengkap.

---

## 5. Contoh penyangkal untuk kewajiban berkuantor {#5-counterexamples-for-quantified-obligations}

Klaim universal (`forall x in domain. P(x)`) memerlukan penanganan khusus.
Solver mengembalikan satu nilai `x` yang memfalsifikasi `P`; kerangka kerja
contoh penyangkal menguraikannya lebih lanjut:

```text
Counterexample (universal):
    forall x in 0..n. sorted[x] <= sorted[x+1]

    Falsifying x = 3, n = 5
    sorted[3] = 7
    sorted[4] = 2
    Contradiction: 7 <= 2 is false.

Source chain:
    - sorted comes from quicksort(arr)  at line 12
    - arr had no partial-order invariant on input
```

Klaim eksistensial (`exists x. P(x)`) melaporkan "tidak ada saksi yang
ditemukan dalam kedalaman pencarian" beserta kedalaman pencarian yang
digunakan; klaim tersebut mungkin saja masih benar di luar kedalaman itu —
laporan menyatakannya secara eksplisit.

---

## 6. Contoh penyangkal dan aksioma kerangka kerja {#6-counterexamples-and-framework-axioms}

Jika pembuktian menggunakan aksioma `@framework(id, "citation")`, dan
pembuktian tersebut gagal, diagnostik mencantumkan ketergantungan kerangka
kerjanya:

```text
error<E500>: theorem proof failed
    bridge_to_n_7
    proof required framework axiom: baez_dolan_hda::aut_o_is_g2

  note: the framework axiom itself was trusted;
        the failure is in the non-axiom portion of the proof.
```

Ini membantu pengguna membedakan antara "saya melewatkan satu langkah" dan
"saya menyitir aksioma yang salah."

Lihat [Aksioma kerangka kerja](./framework-axioms.md).

---

## 7. Ketika solver mengembalikan `unknown` {#7-when-the-solver-returns-unknown}

Bukan contoh penyangkal: solver tidak dapat memutuskan. Penyebab dan
diagnostik umum:

| Penyebab                           | Mitigasi                                                              |
|------------------------------------|-----------------------------------------------------------------------|
| Batas waktu habis (timeout)        | `--timeout 120` (atau strategi `Thorough`).                           |
| Ledakan aritmetika nonlinier       | Beralih ke `--solver portfolio` atau `--mode thorough`; atau dekomposisi secara manual. |
| Instansiasi kuantor tak terbatas   | Tambahkan `@trigger` untuk membantu solver memilih pola.              |
| Predikat tidak pernah direfleksikan | Periksa peringatan refleksi — entri yang dilewati menyebut daunnya. |
| Kombinasi teori di batas sulit     | Gunakan strategi `Certified` untuk memperlombakan kedua backend.      |

Diagnostik untuk `unknown` berbeda dari contoh penyangkal — ia TIDAK
menyatakan klaim salah, hanya bahwa solver tidak dapat menyimpulkan salah
satu dari keduanya.

---

## 8. Eksplorasi contoh penyangkal interaktif {#8-interactive-counterexample-exploration}

`verum verify --interactive` memindai proyek, mencantumkan berkas dengan
masalah verifikasi, dan menawarkan prompt kecil untuk berkas tersebut:

```text
  Welcome to Verum interactive verification!
  Scanning project for functions with verification issues...

  Files with verification issues:

    1. core/math/arith.vr
       Issue: <the verifier's message>

  Commands:
    1-N:  Re-verify file with increased timeout
    help: Show proof tactics
    quit: Exit interactive mode

  >
```

Jadi perulangannya berupa verifikasi ulang per BERKAS dengan anggaran waktu
lebih lama, ditambah pengingat taktik. Subperintah interaktif per kewajiban
atas sebuah contoh penyangkal (`show failed`, `explain <n>`, `reduce <var>`,
`trace`) belum diimplementasikan.

Implementasi: `verum_cli::commands::verify::execute_interactive`.

---

## 9. Apa yang BUKAN merupakan contoh penyangkal {#9-what-counterexamples-are-not}

- **Bukan pengujian.** Menjalankan fungsi pada nilai contoh penyangkal
  bisa saja macet atau tidak macet; contoh penyangkal adalah penyangkal
  logis terhadap *spesifikasi*, bukan berarti kerusakan waktu jalan.
- **Tidak dijamin minimal.** Minimisasi dibatasi waktu (bawaan 30 detik).
  Untuk kewajiban besar, instans yang dilaporkan mungkin masih dapat
  direduksi lagi.
- **Bukan bukti `P(x)` untuk semua `x` lainnya.** Contoh penyangkal
  membuktikan `¬∀ P`, yakni terdapat satu pemfalsifikasi. Ia TIDAK
  mengatakan "hampir semua masukan memfalsifikasi."
- **Tidak stabil lintas versi solver.** Adaptor solver yang berbeda dapat
  memilih model berbeda untuk kueri unsat yang sama; contoh penyangkal
  yang dilaporkan adalah mana saja yang tiba lebih dulu dalam perlombaan
  portofolio.

---

## 10. Ekstensi {#10-extensions}

- **Delta-debugging di tingkat AST**: meminimalkan program, bukan hanya
  masukannya, untuk mengisolasi kontradiksi.
- **Pembandingan contoh penyangkal**: ketika sebuah bukti mulai gagal,
  bandingkan contoh penyangkal baru dengan contoh baik terakhir yang
  diketahui.
- **Pemutaran ulang contoh penyangkal**: perlakukan contoh penyangkal
  sebagai benih uji-properti; masukkan ke `cargo run` / `verum run` untuk
  menguji mesin konkretnya.
- **Contoh penyangkal untuk tujuan sarat kuantor**: pelaporan Skolemisasi
  yang disempurnakan agar kegagalan "exists x" menyebut batas kuantornya
  alih-alih konstanta Skolem sintetis.
- **Integrasi IDE**: contoh penyangkal sebagai tooltip hover sebaris di
  VS Code (lihat [LSP](../tooling/lsp.md)).

---

## Lihat juga {#see-also}

- [Perutean SMT](./smt-routing.md) — backend mana yang menghasilkan putusan
  `sat`.
- [Pembuktian](./proofs.md) — saat Anda menulis bukti, taktik yang gagal
  dan tujuan sisanya akan ditampilkan sebagai gantinya.
- [Penyetelan kinerja](./performance.md) — cara memprofil dan mempercepat
  verifikasi.
- [Alur kerja CLI](./cli-workflow.md) — flag contoh penyangkal dalam
  konteksnya.
