---
sidebar_position: 1
title: Buku Resep
description: Resep berorientasi tugas — kode nyata untuk tugas-tugas umum Verum.
slug: "/id/docs/cookbook"
locale: "id"
canonicalId: "cookbook/overview"
canonicalSha256: "35790df41e9c447a"
---

# Buku Resep {#cookbook}

Resep singkat dan terfokus untuk hal-hal yang benar-benar Anda kerjakan. Setiap
resep berdiri sendiri — salin ke dalam proyek Anda sebagai titik awal.

Mencari panduan pembangunan yang lebih panjang? Lihat
**[Tutorial](/id/docs/tutorials)**.

## Mulai cepat {#quick-start}

Setiap resep di buku resep ini berdiri sendiri dan dapat dijalankan dengan `verum run`:

```verum
/// Quick taste of the Verum Cookbook style: complete, self-contained, runnable `fn main()`.
fn filter_above(values: &List<Int>, cutoff: Int) -> List<Int> {
    let mut kept: List<Int> = List.new();
    for v in values {
        if *v > cutoff {
            kept.push(*v);
        }
    }
    kept
}

fn main() {
    let readings = [12, 45, 8, 63, 29];
    let high = filter_above(&readings, 25);
    assert_eq(high.len(), 3);
    print(f"cookbook-overview kept {high.len()} readings above 25");
}
```

## Memasukkan data {#getting-data-in}

- **[Membaca berkas, baris demi baris](/id/docs/cookbook/file-io)** —
  `BufReader`, varian async, menulis dengan aman.
- **[Mengurai dan memvalidasi JSON](/id/docs/cookbook/json)** —
  penguraian runtime ketat menjadi `JsonValue`, pendekodean rekaman bertipe
  eksplisit, penanganan galat, dan JSON Lines.
- **[Memvalidasi di batas sistem](/id/docs/cookbook/validation)** — tipe
  penyempurnaan di tepi sistem; respons galat bertipe.
- **[Ekspresi reguler](/id/docs/cookbook/regex)** — mengompilasi pola dengan
  `Regex.new`, ekstraksi kecocokan dan tangkapan, penggantian, serta pemecahan.

## Berkomunikasi dengan dunia luar {#talking-to-the-world}

- **[Klien HTTP](/id/docs/cookbook/http-client)** — respons bertipe,
  percobaan ulang, konfigurasi TLS.
- **[Server HTTP](/id/docs/cookbook/http-server)** — server bertipe minimal
  dengan perutean, injeksi dependensi berbasis sistem konteks, dan mock
  pengujian.
- **[Soket TCP](/id/docs/cookbook/tcp)** — server echo, pembingkaian,
  penanganan half-close.
- **[Pencarian DNS](/id/docs/cookbook/dns)** — rekaman A/AAAA, SRV, MX,
  batas waktu.
- **[Klien QUIC](/id/docs/cookbook/quic-client)** — iklan klien QUIC dan
  parameter transport.
- **[Server QUIC](/id/docs/cookbook/quic-server)** — parameter transport
  server QUIC dan API pendengar.
- **[Klien HTTP/3](/id/docs/cookbook/h3-client)** — pengaturan, permintaan,
  dan respons `H3Client` di atas QUIC.
- **[Server HTTP/3](/id/docs/cookbook/h3-server)** — titik akhir UDP dengan
  callback atau penangan HTTP/3 async.

## Menjalankan kode {#running-code}

- **[Dasar-dasar async](/id/docs/cookbook/async-basics)** — `spawn`, `.await`,
  `select`, pembatalan.
- **[Kanal (Channels)](/id/docs/cookbook/channels)** — MPSC, siaran
  (broadcast), one-shot dengan tekanan balik (back-pressure).
- **[Generator](/id/docs/cookbook/generators)** — iterator sinkron `fn*` dan
  async `async fn*`.
- **[Konkurensi terstruktur dengan `nursery`](/id/docs/cookbook/nursery)** —
  pengambilan paralel, paralelisme terbatas, semantik pembatalan.
- **[Ketahanan (Resilience)](/id/docs/cookbook/resilience)** — percobaan ulang,
  pemutus sirkuit, kebijakan supervisi.
- **[Penjadwal (Scheduler)](/id/docs/cookbook/scheduler)** — loop
  `TimerInterval` dan `Interval`, pewaktu ber-*jitter*, jadwal `CronExpr`,
  serta heap tenggat waktu.

## Koleksi & status {#collections-state}

- **[Idiom koleksi](/id/docs/cookbook/collections)** — pengelompokan,
  penghitungan, pengurutan, pola `Map.entry`.
- **[Mutabilitas interior](/id/docs/cookbook/interior-mutability)** —
  pohon keputusan `Cell` / `RefCell` / `OnceCell` / `LazyCell`.
- **[Berbagi status antaratugas](/id/docs/cookbook/shared-state)** —
  `Shared<T>`, atomik, `Mutex<T>`, `RwLock<T>`, dan aktor berbasis kanal.
- **[Kepemilikan bersama](/id/docs/cookbook/shared-ownership)** — semantik
  `Shared<T>`, memutus siklus dengan `Weak<T>`.

## Tipe yang membuktikan sesuatu {#types-that-prove-things}

- **[Pola penyempurnaan](/id/docs/cookbook/refinements)** — positif /
  tak-nol / dalam-rentang, koleksi berindeks panjang, teks tervalidasi pola,
  penyempurnaan lintas-parameter.
- **[Larik aman-bentuk](/id/docs/cookbook/shape-safe)** —
  `StaticVector` / `StaticMatrix` dengan pemeriksaan dimensi saat kompilasi
  dan `DynTensor<T>` berbentuk runtime.
- **[Bukti `calc`](/id/docs/cookbook/calc-proofs)** — penalaran ekuasional
  di dalam badan fungsi.
- **[Menambahkan `@verify(formal)`](/id/docs/cookbook/adding-verification)** —
  mempromosikan pemeriksaan runtime menjadi invarian terbukti SMT.
- **[Predikat ramah refleksi](/id/docs/cookbook/logic-functions)** — menulis
  fungsi murni yang diuraikan secara otomatis oleh pemverifikasi.
- **[Men-debug kegagalan SMT](/id/docs/cookbook/smt-debug)** — diagnostik
  contoh penyangkal, batas waktu, eskalasi strategi.
- **[Penalaran OWL 2](/id/docs/cookbook/owl2-reasoning)** — klasifikasi
  ontologi, pemeriksaan konsistensi, `count_o`, dan perjalanan bolak-balik
  Functional-Style Syntax.

## Memori {#memory}

- **[Referensi dalam praktik](/id/docs/cookbook/references)** — kapan
  menggunakan `&T` vs `&checked T` vs `&unsafe T`.
- **[Arena](/id/docs/cookbook/arenas)** — `GenerationalArena`, cuplikan dan
  reset massal, `MemStackAllocator`, serta konteks alokasi bercakupan.

## Metapemrograman {#metaprogramming}

- **[Menulis `@derive(...)`](/id/docs/cookbook/write-a-derive)** — panduan
  lengkap `@derive(DisplayAll)` dan `@derive(Getters)`.

## Sistem {#systems}

- **[Alat CLI](/id/docs/cookbook/cli-tool)** — aplikasi dan subperintah
  `core.cli`, berkas konfigurasi TOML, rantai galat, kode keluar, serta spinner.
- **[TUI dengan loop Elm](/id/docs/cookbook/tui)** — kerangka kerja terminal
  7 lapis, adegan, penanganan kejadian.
- **[FFI](/id/docs/cookbook/ffi)** — memanggil pustaka C, kontrak batas,
  pemindahan kepemilikan.
- **[Pembuatan skrip shell](/id/docs/cookbook/shell-scripting)** — pelolosan
  aman-tipe, konkurensi terstruktur, DSL perintah bertipe.

## Pengujian & linting {#testing-linting}

- **[Resep pengujian](/id/docs/cookbook/testing-recipes)** — pengujian
  `@property`, `@test_case`, konteks tiruan (mock), `catch_unwind`, dan
  baseline tolok ukur.
- **[Resep linter](/id/docs/cookbook/linter-recipes)** — baseline, hook
  pre-commit, gerbang khusus PR, dan aturan AST kustom.

## Lihat juga {#see-also}

- **[Tutorial](/id/docs/tutorials)** — proyek menyeluruh yang lebih panjang
  untuk pemendek URL, kombinator pengurai, struktur data terverifikasi,
  pipeline ETL, dan pengklasifikasi MNIST.
- **[Panduan](/id/docs/guides/best-practices)** — Tanya Jawab, performa,
  keamanan, pemecahan masalah.
