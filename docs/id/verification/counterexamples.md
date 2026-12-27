---
sidebar_position: 8
title: Contoh Penyangkal
description: "Dokumentasi Verum: Contoh Penyangkal."
locale: "id"
canonicalId: "verification/counterexamples"
canonicalSha256: "1a6ee1f7b5cc4d6c"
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

## Mulai cepat {#quick-start}

Verifikasi fungsi selisih tak-negatif total (`non_negative_diff`) dengan
`@verify(formal)` sehingga tidak ada contoh penyangkal untuk `ensures result >= 0`:

```verum
@verify(formal)
fn non_negative_diff(a: Int, b: Int) -> Int
    where ensures result >= 0
{
    if a >= b { a - b } else { b - a }
}

fn main() {
    assert_eq(non_negative_diff(10, 3), 7);
    assert_eq(non_negative_diff(3, 10), 7);
    assert_eq(non_negative_diff(5, 5), 0);
    print(f"counterexamples ok: diff={non_negative_diff(3, 10)}");
}
```

## 1. Kapan contoh penyangkal dipancarkan {#1-when-a-counterexample-is-emitted}

| Strategi | Saat gagal memancarkan contoh penyangkal pemecah? |
|---|---|
| `runtime` | Tidak — asersi waktu jalan mengalami *panic* dengan nilai yang melanggar selama eksekusi. |
| `static` | Tanpa model SMT — diagnostik sintaksis/aliran data dilaporkan tanpa memanggil pemecah. |
| `fast` / `complexity_typed` / `formal` | Ya — ketika pemecah mengembalikan `sat` pada tujuan yang dinegasikan, `verum verify` melaporkan contoh penyangkal yang diekstrak. |
| `proof` | Tanpa model SMT kecuali suatu taktik mendelegasikan ke SMT; kegagalan taktik melaporkan taktik yang gagal dan tujuan sisanya. |
| `thorough` / `reliable` / `certified` | Ya — pada `sat`, melaporkan contoh penyangkal yang diekstrak (dan menandai setiap ketidaksepakatan validasi silang). |
| `coherent_static` / `coherent_runtime` / `coherent` | Ya pada kewajiban-α yang diselesaikan oleh SMT; kegagalan pemantau-ε / koherensi melaporkan diagnostik koherensinya sendiri. |
| `synthesize` | Tanpa model contoh penyangkal; sintesis melaporkan ketika tidak ada badan kandidat yang memenuhi spesifikasi. |

Kewajiban yang mengembalikan `unknown` (solver kehabisan waktu atau mencapai
batas sumber dayanya) TIDAK menghasilkan contoh penyangkal — solver tidak
dapat memutuskan, sehingga tidak ada instans pelanggar yang dikonstruksi.
Hasil `unknown` dilaporkan secara terpisah dengan diagnostik yang
membedakannya dari `sat`.

---

## 2. Anatomi contoh penyangkal {#2-anatomy-of-a-counterexample}

Ketika `verum verify` menemui kewajiban kontrak atau keamanan yang dapat
difalsifikasi, ia merender model yang diekstrak melalui
`CounterExample::format_with_suggestions`:

```text
Counterexample:
  b = 0

Violates: divisor is non-zero (division by zero)

Suggestions:
  • Add precondition: requires b != 0
```

Setiap contoh penyangkal yang dirender memiliki hingga tiga blok:

1. **Penetapan variabel** (`Counterexample:`) — pasangan `name = value`
   terurut yang diekstrak dari model pemecah (dihilangkan bila kewajiban yang
   dilanggar hanya berisi konstanta).
2. **Kendala yang dilanggar** (`Violates:`) — teks kewajiban yang difalsifikasi
   oleh model tersebut.
3. **Saran** (`Suggestions:`) — perbaikan opsional dalam bahasa lugas yang
   diturunkan dari kendala yang dilanggar dan penetapan nilai.

---

## 3. Pelaporan CLI dan JSON {#3-cli-and-json-reporting}

`verum verify` mencetak contoh penyangkal langsung pada laporan terminalnya saat
terjadi kegagalan (keluar dengan kode `105`). Untuk menangkap hasil yang sama
dalam JSON yang dapat dibaca mesin bagi dasbor CI atau integrasi editor,
berikan `--export <PATH>` saat memverifikasi berkas:

```bash
verum verify src/arith.vr --function quotient --export report.json
```

Setiap entri yang gagal di dalam `results[]` membawa model yang dirender pada
bidang teks `counterexample`-nya:

```json
{
  "function": "quotient",
  "status": "failed",
  "counterexample": "Counterexample:\n  b = 0\n\nViolates: divisor is non-zero (division by zero)\n"
}
```

Entri `inconclusive` atau `timeout` tidak membawa contoh penyangkal karena
pemecah tidak menghasilkan model pemfalsifikasi. Lihat
[Alur kerja CLI](./cli-workflow.md) untuk skema laporan `--export` lengkap.

Pada lapisan pustaka Rust (`verum_smt::counterexample`), pemanggil dapat
memeriksa bidang terstruktur secara langsung pada `CounterExample`
(`assignments: Map<Text, CounterExampleValue>`, `description: Text`,
`violated_constraint: Text`) dan mengklasifikasikan pelanggaran keamanan
waktu jalan melalui `FailureCategory::meta()`.

---

## 4. Pipeline ekstraksi {#4-extraction-pipeline}

Contoh penyangkal dibangun dalam lima tahap di dalam
`verum_smt::counterexample`.

### 4.1 Ekstraksi model dan penamaan {#4-1-model-extraction-and-naming}

Ketika lapisan SMT mengembalikan `sat`, `CounterExampleExtractor::new`
mengambil model pemecah dan `extract(var_names, constraint)` menelusurinya
sekali, mempertahankan konstanta yang nama deklarasinya cocok dengan salah
satu variabel yang diminta dan mengonversi setiap interpretasi menjadi
`CounterExampleValue` (`Int`, `Bool`, `Float`, `Text`, `Array`, `Record`, atau `Unknown`).

Ekstraksi dan penamaan adalah FASE YANG SAMA, bukan dua: `extract_value`
menemukan konstanta BERDASARKAN NAMA VERUM-NYA dalam deklarasi model,
sehingga tidak ada tahap mentah terpisah untuk diterjemahkan kembali.

Implementasi: `verum_smt::counterexample::CounterExampleExtractor`
— `new(&model)` lalu `extract(&var_names, constraint)`.

### 4.2 Pemformatan deskripsi {#4-2-description-formatting}

`CounterExample::new` menurunkan `description`-nya dari penetapan nilai
dan kendala yang dilanggar: peta penetapan yang kosong menghasilkan
`Constraint '<c>' is always false`, dan jika tidak kosong, deskripsi
mencantumkan pasangan `name = value` dalam urutan terurut bersama kendala
tersebut.

Ini adalah langkah pemformatan terhadap model, bukan interpretasi abstrak
atas tujuan.

Implementasi: `CounterExample::new` (metode privat `generate_description`);
dirender untuk pengguna oleh `CounterExample::format_with_suggestions`.

### 4.3 Minimisasi {#4-3-minimization}

Verum menerapkan minimisasi dalam dua fase — satu fase murni, satu fase
didukung pemecah:

**Fase 1: minimisasi sintaksis** (selalu diterapkan). Fase murni tanpa
panggilan balik (`CounterExample::minimize_syntactic`) yang membuang setiap
penetapan yang nama variabelnya tidak muncul dalam string kendala yang
dilanggar. Pemecah SMT sering melaporkan konstanta predikat pembantu yang
tidak pernah ditulis pengguna; fase sintaksis menghapusnya sehingga contoh
penyangkal hanya menyebutkan variabel yang benar-benar menjadi tumpuan
pelanggaran.

Pencocokan batas kata: `x` dipertahankan hanya ketika kendala memuat `x`
sebagai token pengenal utuh — pencocokan substring di dalam `xyz` TIDAK
dihitung. Hal ini menjaga pemangkas tetap konservatif terhadap negatif
palsu (positif palsu berbiaya murah — kita mempertahankan variabel tak
terpakai; negatif palsu adalah bug — kita akan menyembunyikan variabel
yang relevan).

**Fase 2: minimisasi delta-debugging**
(`CounterExampleMinimizer::minimize`, dijangkau melalui
`CounterExampleAnalyzer::minimize`). Fase ini menerima predikat `is_failing`
yang disediakan pemanggil dan membuang penetapan satu per satu, mempertahankan
suatu variabel hanya ketika penghapusannya menghentikan kegagalan kewajiban.
Predikat tersebut adalah tempat terjadinya pemecahan ulang (re-solve),
sehingga baik biaya maupun batas waktu per kueri menjadi tanggungan pemanggil,
bukan `CounterExampleMinimizer` itu sendiri.

Komposisi pipeline: `extract → minimize_syntactic → minimize`. Fase
sintaksis memperkecil ranah masukan untuk fase delta-debugging; pemanggil
yang tidak menyediakan predikat hanya menjalankan fase sintaksis (tanpa
biaya pemecahan ulang).

Reduksi dilakukan per PENETAPAN (buang satu variabel dan uji ulang).
Penyempitan nilai di dalam sebuah variabel — pencarian biner bilangan bulat
menuju nol, penyusutan `List<T>` elemen demi elemen — tidak diimplementasikan,
dan demikian pula batas waktu bawaan terpisah pada fase minimizer ini.

### 4.4 Saran {#4-4-suggestions}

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

### 4.5 Klasifikasi kategori kegagalan {#4-5-failure-category-classification}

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
    proof required framework axiom: baez_dolan.aut_o_is_g2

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
| Instansiasi kuantor tak terbatas   | Batasi ranah kuantor (`forall i in 0..n`), bungkus ekspresi dalam fungsi pembantu murni yang direfleksikan agar ekstraksi pola otomatis menghasilkan kepala tak terinterpretasi, atau dekomposisi secara manual dengan langkah `have`. |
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
- **Tidak dijamin minimal.** Minimisasi sintaksis hanya membuang
  variabel yang tidak dirujuk, dan delta-debugging per penetapan tidak
  menyusutkan nilai skalar atau daftar individual menuju nol (dengan setiap
  pemecahan ulang diatur oleh `--timeout` pemanggil). Untuk kewajiban besar,
  nilai yang dilaporkan mungkin masih dapat direduksi lagi.
- **Bukan bukti `P(x)` untuk semua `x` lainnya.** Contoh penyangkal
  membuktikan `¬∀ P`, yakni terdapat satu pemfalsifikasi. Ia TIDAK
  mengatakan "hampir semua masukan memfalsifikasi."
- **Tidak stabil lintas versi solver.** Adaptor solver yang berbeda dapat
  memilih model berbeda untuk kueri yang dapat difalsifikasi (`sat`) yang
  sama; contoh penyangkal yang dilaporkan adalah mana saja yang tiba lebih
  dulu dalam perlombaan portofolio.

---

## 10. Ekstensi {#10-extensions}

- **Delta-debugging di tingkat AST**: meminimalkan program, bukan hanya
  masukannya, untuk mengisolasi kontradiksi.
- **Pembandingan contoh penyangkal**: ketika sebuah bukti mulai gagal,
  bandingkan contoh penyangkal baru dengan contoh baik terakhir yang
  diketahui.
- **Pemutaran ulang contoh penyangkal**: perlakukan contoh penyangkal
  sebagai benih uji-properti; masukkan ke `verum run` untuk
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
