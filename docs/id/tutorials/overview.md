---
sidebar_position: 1
title: Tutorial
description: Panduan membangun proyek langkah demi langkah. Mulai dari nol hingga menjadi program yang berjalan.
slug: "/id/docs/tutorials"
locale: "id"
canonicalId: "tutorials/overview"
canonicalSha256: "fb4b3bc4e23f1bdc"
---

# Tutorial {#tutorials}

Panduan membangun proyek yang lebih panjang dan langkah demi langkah. Setiap tutorial menghasilkan program yang dapat dijalankan dan mengajarkan satu bagian bahasa secara koheren. Tutorial-tutorial ini dirancang untuk dibaca **dalam urutan apa pun** — masing-masing mencantumkan prasyaratnya dan membahas satu topik konseptual secara mendalam.

**Prasyarat untuk semua tutorial**:
[Instalasi](/id/docs/getting-started/installation) dan
[Tur bahasa](/id/docs/getting-started/tour).

Mencari cuplikan singkat yang berorientasi tugas?
Lihat **[Buku Resep](/id/docs/cookbook)**.

## Mulai cepat {#quick-start}

Verifikasi toolchain Anda dengan program 15 baris sebelum memulai jalur mana pun di bawah:

```verum
/// First 15-line Verum program uniting a record type, a helper function, and an assertion.
type Step is { name: Text, minutes: Int };

fn total_minutes(steps: &List<Step>) -> Int {
    let mut sum = 0;
    let mut i = 0;
    while i < steps.len() {
        sum = sum + steps[i].minutes;
        i = i + 1;
    }
    sum
}

fn main() {
    let track: List<Step> = [
        Step { name: "setup", minutes: 5 },
        Step { name: "types", minutes: 15 },
        Step { name: "verify", minutes: 10 },
    ];
    let total = total_minutes(&track);
    assert_eq(total, 30);
    print(f"tutorials-overview track duration = {total} min");
}
```

## Memilih jalur {#picking-a-track}

| Jika Anda ingin mempelajari…                              | Mulailah dengan                                                       |
|----------------------------------------------------------|-----------------------------------------------------------------------|
| Bahasa secara menyeluruh melalui proyek kecil            | **[Alat CLI bertipe](/id/docs/tutorials/cli-tool)**                   |
| Pengujian unit, `@test_case`, pengujian properti, dan benchmark | **[Panduan pengujian](/id/docs/tutorials/testing-walkthrough)**  |
| Tipe penyempurnaan dan verifikasi formal                 | **[Tipe penyempurnaan](/id/docs/tutorials/refinement-types)**         |
| Pencocokan pola, `match`, pola aktif                     | **[Pencocokan pola](/id/docs/tutorials/pattern-matching)**            |
| Protokol dan pemrograman generik bergaya trait           | **[Protokol](/id/docs/tutorials/protocols)**                          |
| Injeksi konteks (DI)                                     | **[Sistem konteks](/id/docs/tutorials/context-system)**               |
| Runtime asinkron, nursery, select                        | **[Pipeline asinkron](/id/docs/tutorials/async-pipeline)**            |
| Model memori dan sistem referensi tiga tingkat           | **[Keamanan memori](/id/docs/tutorials/memory-safety)**               |
| Membangun program non-trivial (parser, ML)               | **[Parser](/id/docs/tutorials/parser)** / **[Jaringan Saraf Kecil](/id/docs/tutorials/small-nn)** |

## Untuk pemula {#for-beginners}

### [Membangun alat CLI bertipe](/id/docs/tutorials/cli-tool) — 30 menit {#build-a-typed-cli-tool-30-min}

Bangun `wordcount`, penghitung baris, kata, dan byte baris perintah dengan flag, format keluaran teks/JSON/CSV, pengujian unit, dan benchmark.

- **Mengajarkan**: `Result`, propagasi kesalahan `?`, argumen baris perintah (`core.base.env`), I/O berkas (`core.io.fs`, `Path`), string format, pengujian unit di `tests/`, dan `@bench`.
- **Asumsi**: tidak ada.
- **Lihat juga**: [cookbook/cli-tool](/id/docs/cookbook/cli-tool),
  [cookbook/file-io](/id/docs/cookbook/file-io),
  [language/error-handling](/id/docs/language/error-handling).

### [Panduan pengujian](/id/docs/tutorials/testing-walkthrough) — 30 menit {#testing-walkthrough-30-min}

Bangun pustaka utilitas teks kecil dan kembangkan rangkaian pengujiannya dari satu `@test` melalui tabel `@test_case`, penyusutan `@property` dan penguncian regresi, format CI, serta garis dasar `@bench`.

- **Mengajarkan**: `@test`, `@test_case`, `@property`, penyusutan terintegrasi, `pbt-regressions.json`, `--interp` vs `--aot`, keluaran JUnit / SARIF / TAP, dan garis dasar `verum bench`.
- **Asumsi**: tidak ada.
- **Lihat juga**: [tooling/testing](/id/docs/tooling/testing),
  [tooling/property-testing](/id/docs/tooling/property-testing),
  [guides/testing-best-practices](/id/docs/guides/testing-best-practices).

### [Pencocokan pola](/id/docs/tutorials/pattern-matching) — 30 menit {#pattern-matching-30-min}

Telusuri setiap bentuk pencocokan pola dengan menulis interpreter Scheme mini: leksing, parsing, dan evaluasi.

- **Mengajarkan**: `match`, pola rekaman, destrukturisasi varian, penjaga (`if` / `where`), pola `or` dan `and`, uji tipe `is`.
- **Asumsi**: tidak ada.
- **Lihat juga**: [language/patterns](/id/docs/language/patterns),
  [language/active-patterns](/id/docs/language/active-patterns),
  [language/destructuring](/id/docs/language/destructuring).

## Untuk teori tipe {#for-type-theory}

### [Tipe penyempurnaan](/id/docs/tutorials/refinement-types) — 45 menit {#refinement-types-45-min}

Implementasikan ring buffer yang invarian-invariannya — tidak kosong, terbatas, terurut — diperiksa oleh pemecah SMT pada waktu kompilasi, bukan saat runtime.

- **Mengajarkan**: `Int { self > 0 }`, `ensures`, `old(x)`, `@verify(formal)`, `invariant` / `decreases` pada perulangan.
- **Asumsi**: pemahaman dasar tentang `match`.
- **Lihat juga**: [language/refinement-types](/id/docs/language/refinement-types),
  [verification/smt-routing](/id/docs/verification/smt-routing),
  [cookbook/refinements](/id/docs/cookbook/refinements).

### [Protokol](/id/docs/tutorials/protocols) — 45 menit {#protocols-45-min}

Bangun kerangka kerja serialisasi kecil: definisikan protokol `Serialize`, implementasikan untuk tipe inti, dan turunkan untuk tipe pengguna.

- **Mengajarkan**: `type X is protocol { ... }`, `implement ... for ...`, tipe terkait, batasan generik, perluasan protokol melalui `extends`, `@derive`.
- **Asumsi**: generik.
- **Lihat juga**: [language/protocols](/id/docs/language/protocols),
  [language/generics](/id/docs/language/generics),
  [cookbook/write-a-derive](/id/docs/cookbook/write-a-derive).

## Untuk aplikasi {#for-applications}

### [Membangun layanan HTTP terverifikasi](/id/docs/tutorials/http-service) — 60 menit {#build-a-verified-http-service-60-min}

Pemendek URL mini dengan rute bertipe penyempurnaan, penyimpanan yang diinjeksi melalui konteks, dan konkurensi terstruktur.

- **Mengajarkan**: perutean, tipe penyempurnaan, `nursery`, pekerja yang dibatasi `Semaphore`, pengujian dengan mock yang disediakan, `@verify(formal)` dengan invarian perulangan.
- **Asumsi**: tutorial CLI (untuk struktur proyek).
- **Lihat juga**: [cookbook/http-server](/id/docs/cookbook/http-server),
  [language/async-concurrency](/id/docs/language/async-concurrency).

### [Membangun layanan HTTP/3 terverifikasi](/id/docs/tutorials/h3-service) — 75 menit {#build-a-verified-http-3-service-75-min}

Bangun `tickr`, layanan HTTP/3 streaming peristiwa di atas QUIC dan TLS 1.3 dengan topik bertipe penyempurnaan dan fanout yang dibatasi `nursery`.

- **Mengajarkan**: penyiapan sertifikat TLS 1.3, `H3Server`, pendengar QUIC, topik langganan bertipe penyempurnaan, streaming Server-Sent Events, dan observabilitas.
- **Asumsi**: tutorial layanan HTTP atau resep server HTTP/3.
- **Lihat juga**: [cookbook/h3-server](/id/docs/cookbook/h3-server),
  [cookbook/refinements](/id/docs/cookbook/refinements).

### [Sistem konteks](/id/docs/tutorials/context-system) — 30 menit {#context-system-30-min}

Ambil fungsi yang sudah ada dan refaktor secara bertahap dari keadaan global implisit menjadi `using [...]` yang sepenuhnya eksplisit.

- **Mengajarkan**: `context`, `provide`, konteks bersyarat (`if cfg.feature`), konteks bernama/beralias, konteks negatif untuk bukti kemurnian.
- **Asumsi**: tutorial CLI.
- **Lihat juga**: [language/context-system](/id/docs/language/context-system),
  [`stdlib/context`](/id/docs/stdlib/context).

## Untuk pustaka {#for-libraries}

### [Menulis parser dari nol](/id/docs/tutorials/parser) — 45 menit {#write-a-parser-from-scratch-45-min}

Parsing bergaya kombinator untuk DSL aritmetika kecil.

- **Mengajarkan**: tipe fungsi, keberhasilan/kegagalan berbasis `Maybe`, komposisi kombinator, AST rekursif dengan `Heap<T>`, pengujian properti.
- **Asumsi**: generik, pola.
- **Lihat juga**: [cookbook/regex](/id/docs/cookbook/regex),
  [language/functions](/id/docs/language/functions).

## Untuk sistem {#for-systems}

### [Struktur data terverifikasi](/id/docs/tutorials/verified-data-structure) — 60 menit {#a-verified-data-structure-60-min}

Implementasikan daftar terurut dan buktikan invarian pengurutan dengan `@verify(formal)`.

- **Mengajarkan**: refleksi penyempurnaan, invarian, predikat terefleksi, invarian perulangan, `decreases` untuk terminasi.
- **Asumsi**: tutorial tipe penyempurnaan.
- **Lihat juga**: [language/refinement-types](/id/docs/language/refinement-types),
  [language/proof-dsl](/id/docs/language/proof-dsl),
  [cookbook/calc-proofs](/id/docs/cookbook/calc-proofs).

### [Keamanan memori](/id/docs/tutorials/memory-safety) — 45 menit {#memory-safety-45-min}

Bangun struktur data referensial-diri (daftar berantai ganda) tiga kali: dengan `&T` (bawaan Tingkat 0), dengan `&checked T` di mana analisis pelolosan (escape analysis) mengizinkannya, dan dengan `&unsafe T` di mana Anda menulis kewajiban pembuktiannya sendiri.

- **Mengajarkan**: model referensi tiga tingkat, CBGR (referensi generasional berbasis kapabilitas), tag generasi, `ThinRef` / `FatRef`, mutabilitas interior yang aman melalui `Cell` / `RefCell`, analisis pelolosan (escape analysis), kapan Tingkat 1 bersifat otomatis.
- **Asumsi**: tidak ada (namun kisah kepemilikannya cukup padat).
- **Lihat juga**: [language/memory-model](/id/docs/language/memory-model),
  [language/references](/id/docs/language/references),
  [language/cbgr](/id/docs/language/cbgr),
  [cookbook/arenas](/id/docs/cookbook/arenas).

## Untuk konkurensi {#for-concurrency}

### [Pipeline asinkron dengan backpressure](/id/docs/tutorials/async-pipeline) — 55 menit {#an-async-pipeline-with-backpressure-55-min}

Fan-out-fan-in dengan kanal terbatas, logika coba ulang, dan penghentian anggun saat menerima sinyal kill.

- **Mengajarkan**: kanal, `select`, `Semaphore`, pola supervisor, penanganan sinyal, kontrak tahap bertipe penyempurnaan, pembatalan terstruktur, penangan batas waktu pada `nursery`.
- **Asumsi**: tutorial sistem konteks.
- **Lihat juga**: [language/async-concurrency](/id/docs/language/async-concurrency),
  [cookbook/channels](/id/docs/cookbook/channels),
  [cookbook/scheduler](/id/docs/cookbook/scheduler),
  [cookbook/resilience](/id/docs/cookbook/resilience).

## Untuk ML / numerik {#for-ml-numerics}

### [Melatih jaringan saraf kecil](/id/docs/tutorials/small-nn) — 45 menit {#train-a-small-neural-net-45-min}

Klasifier MNIST menggunakan `math.nn` dengan autodiff.

- **Mengajarkan**: tensor, bentuk statis, `autodiff.value_and_grad`, `nn.Linear`, `AdamW`, perulangan pelatihan, verifikasi bentuk melalui tipe dependen.
- **Asumsi**: tipe penyempurnaan membantu tetapi tidak wajib.
- **Lihat juga**: [`stdlib/math`](/id/docs/stdlib/math),
  [cookbook/shape-safe](/id/docs/cookbook/shape-safe).

## Apa selanjutnya setelah tutorial? {#what-s-next-after-tutorials}

- **[Buku Resep](/id/docs/cookbook)** — resep singkat yang berfokus pada tugas umum.
- **[Referensi bahasa](/id/docs/language/overview)** — deskripsi normatif untuk setiap fitur.
- **[Pustaka standar](/id/docs/stdlib/overview)** — katalog API lengkap.
- **[Arsitektur](/id/docs/architecture/overview)** — bagaimana kompiler, VBC (bytecode Verum), tingkat runtime, dan backend SMT saling terhubung.
