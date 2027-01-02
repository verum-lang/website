---
sidebar_position: 13
title: "Alur Kerja CLI"
description: "Periksa kontrak Verum, diagnosis bukti yang gagal, dan gunakan laporan JSON secara aman di CI."
locale: "id"
canonicalId: "verification/cli-workflow"
canonicalSha256: "6bc2a89d98c5f460"
slug: "/id/docs/verification/cli-workflow"
---

# Alur Kerja CLI {#cli-workflow}

Mulailah dengan `verum check` untuk menangkap galat sintaksis dan tipe. Gunakan `verum verify` untuk menguji kontrak itu sendiri. [Contoh kerja](#4-typical-invocations) mengikuti pascakondisi yang valid, yang rusak, dan pembagian dengan nol melalui CLI yang sama.

## Mulai cepat {#quick-start}

Simpan modul mandiri ini untuk menguji `verum check`, `verum verify`, dan `verum run --interp` secara berurutan:

```verum
/// End-to-end target for `verum check`, `verum verify`, and `verum run --interp`.
type Ratio is Int{>= 0 && <= 100};

fn complement(r: Ratio) -> Int
    ensures result >= 0 && result <= 100 && result + r == 100
{
    100 - r
}

fn main() {
    let c = complement(35);
    assert_eq(c, 65);
    print(f"cli-workflow verified complement(35) = {c}");
}
```

## 1. Ikhtisar perintah {#1-command-overview}

Gunakan `check` dan `verify` saat menyunting. Untuk tinjauan yang lebih luas, jalankan `analyze` pada proyek dan `audit` pada asumsi kepercayaan. `smt-info` menjelaskan *solver* yang tersedia dan `smt-stats` membaca telemetri. Lihat [perintah CLI](../tooling/cli.md) untuk perangkat lengkapnya.

## 2. `verum check` — Berkas dan proyek {#2-verum-check-type-check-with-optional-refinement}

```text
verum check [PATH] [--parse-only] [--script]
verum check --workspace
```

### Flag {#flags}

Untuk sebuah berkas, `--parse-only` berhenti setelah penguraian. Gunakan `--script` dengan berkas yang memerlukan sintaksis skrip, atau `--workspace` untuk sebuah ruang kerja. Kedua flag tersebut tidak dapat digabungkan.

### Kode keluar {#exit-codes}

Pemeriksaan yang berhasil mengembalikan `0`. Galat kompilasi selama penguraian atau pemeriksaan tipe berkas mengembalikan `101`. Perlakukan nilai keluar bukan nol lainnya sebagai galat terpisah dan baca diagnostiknya.

## 3. `verum verify` — Kontrak dan teorema {#3-verum-verify-flagship-verification}

```text
verum verify [FILE] [OPTIONS]
```

Dengan `FILE`, pemverifikasi menganalisis satu berkas. Gunakan `--function NAME` untuk memilih deklarasi. Tanpa jalur, jalankan perintah dari akar proyek. Untuk laporan terpisah, berikan setiap berkas pemanggilan dan jalur keluaran tersendiri.

### Mode verifikasi {#mode-flags-layer-1-verificationlevel}

Bawaannya adalah `--mode proof`. Gunakan `thorough` atau `certified` untuk memilih strategi yang sesuai. Untuk sebuah berkas, `cubical` dan `dependent` juga memilih jalur pembuktian. Mode `runtime` proyek menjalankan pemeriksaan tanpa membuktikan kontrak.

### Memilih strategi {#strategy-flags-layer-2-verifystrategy}

`verum verify` menolak `--mode static` dan tidak memiliki opsi `--strategy`. Untuk memeriksa permintaan `@verify(...)` per deklarasi, gunakan [pengiriman tangga (*ladder dispatch*)](#ladder-dispatch-ladder).

### Pemilihan *solver* {#solver-selection}

`--solver auto` adalah bawaannya. Gunakan `--solver capability` untuk perutean berbasis kapabilitas atau `--solver portfolio` untuk meminta beberapa strategi. Catat pilihan tersebut saat membandingkan eksekusi.

### Batas waktu dan anggaran {#timeout-and-budget}

`--timeout 60` mengatur batas waktu *solver* dalam detik. `--budget 5m` membatasi eksekusi proyek dan kueri yang sudah berjalan dapat selesai belakangan. Dengan `FILE`, CLI memperingatkan dan mengabaikan `--budget`.

### Contoh penyangkal {#counterexamples}

Hasil `failed` dapat menyertakan model tekstual dalam `counterexample`. Periksa nilai-nilai tersebut terhadap kondisi yang gagal. Model yang tidak ada atau `timeout` tidak membuktikan adanya [contoh penyangkal](./counterexamples.md).

### Pemrofilan {#profiling}

`--profile` memisahkan waktu analisis, penyiapan bukti, dan verifikasi. `--profile-obligation` juga mencantumkan hingga sepuluh pemeriksaan paling lambat. Baik `--profile-obligation` maupun `--export PATH` mengaktifkan pemrofilan. Tambahkan `--show-cost` untuk saran.

### Ekspor {#export}

`verum verify FILE --export report.json` menulis laporan verifikasi. Gunakan jalur baru untuk setiap eksekusi, terpisah dari berkas sumber. Galat awal dapat membiarkan laporan sebelumnya tetap tidak tersentuh.

Laporan proyek mencatat hasil setiap berkas dalam `files[].status`. Strategi pembuktian tercantum dalam `mode`. Jika `mode` bernilai `compare`, strategi tercantum dalam `comparison_strategy`. `budget_status` bernilai `exhausted` jika batas waktu menyebabkan berkas atau tahap perbandingan (`runtime_check`) dilewati dengan status `skipped_budget`. Nilainya `exceeded` jika seluruh pekerjaan selesai setelah tenggat tanpa melewati satu langkah pun. Keduanya menghasilkan kode keluar `105`.

`verum export` dan aliasnya `verum export-proofs` mendukung `typed-ir` dan `owl2-fs`. Permintaan sertifikat bukti Lean, Coq, Agda, Dedukti, atau Metamath mengembalikan `106` sebelum menulis keluaran. Lihat [ekspor bukti](./proof-export.md).

### Mode perbandingan dan interaktif {#comparison-and-interactive-modes}

Untuk proyek, `--compare-modes` membandingkan verifikasi bukti dengan pemeriksaan saja. `--interactive` dan `--interactive-tactic` membuka sesi interaktif yang sama. Hilangkan `FILE` untuk opsi-opsi ini.

### Pengiriman tangga (`--ladder`) {#ladder-dispatch-ladder}

`verum verify --ladder --ladder-format json` menjalankan pengirim proyek secara terpisah. Baca `theorems[].verdict`. `open` dan `timeout` menggagalkan eksekusi. `dispatch_pending` adalah kegagalan untuk `thorough` dan `certified` dan bersifat saran untuk lainnya. Hanya `closed` yang berarti pengirim telah menutup kewajiban.

Teorema yang tertunda dihitung sekali dalam `pending_strict` jika ada strategi yang dideklarasikan sebagai `thorough` atau `certified`. Dalam `totals`, `dispatch_pending` mencakup `pending_strict`. Jika `hard_failures` positif, kode keluar bernilai `105`. `hard_failures = open + timeout + pending_strict`.

### Verifikasi inkremental cache-penutupan (`--closure-cache`) {#closure-cache-incremental-verification-closure-cache}

Dalam mode proyek, `--closure-cache` meminta caching teorema. `--closure-cache-root PATH` memilih direktori dan meminta caching juga. Bandingkan eksekusi dengan [masukan](../tooling/incremental-cache.md) yang sama dan periksa *cache hit* aktual sebelum mengaitkan percepatan dengan penggunaan ulang.

### Flag debug {#debug-flags}

`--dump-smt DIR` dan `--solver-protocol` membantu memeriksa kueri *solver*. `--check-smt-formula FILE` memeriksa formula SMT mentah secara terpisah. `--smt-proof-preference` saja tidak menghasilkan sertifikat.

Daftar berkas yang berubah dari `--diff` tidak menjamin bahwa hanya berkas-berkas tersebut yang akan diverifikasi. Berikan perintah jalur spesifik bila isolasi diperlukan.

### Kode keluar {#exit-codes-1}

Eksekusi normal `verum verify FILE` mengembalikan `0` saat berhasil. Galat verifikasi, termasuk kewajiban yang gagal dan batas waktu habis (*timeout*), mengembalikan `105`. CLI dapat menulis JSON sebelum mengembalikan `105`. Galat lain, seperti argumen tidak valid, dapat memiliki kode berbeda.

## 4. Membaca tiga hasil verifikasi {#4-typical-invocations}

Simpan ini sebagai `sample.vr` di direktori baru. Ketiga fungsi lolos pemeriksaan tipe. Hanya fungsi pertama yang memenuhi semua kewajiban.

```verum
@no_implicit_prelude module test.sample;
fn unchanged(x: Int) -> Int ensures result == x { x }
fn broken(x: Int) -> Int ensures result > x { x }
fn quotient(a: Int, b: Int) -> Int { a / b }
```

### 4.1 Periksa masukan {#4-1-ci-fast-loop}

```bash
verum check sample.vr
```

Ini menangkap galat sumber sebelum Anda menjalankan pemverifikasi.

### 4.2 Verifikasi nilai yang tidak berubah {#4-2-pre-commit-full-proof}

```bash
verum verify sample.vr --function unchanged --profile-obligation --export unchanged.json
```

Harapkan `0` dan satu hasil dengan `function` disetel ke `unchanged` dan `status` disetel ke `proved`. Badannya mengembalikan tepat nilai yang dijanjikan.

### 4.3 Uji pascakondisi {#4-3-release-grade-certification}

```bash
verum verify sample.vr --function broken --profile-obligation --export broken.json
```

Harapkan `105` dan `failed` untuk `broken`. Badannya tetap mengembalikan `x`. Model apa pun dengan `result = x` bertentangan dengan ketidaksamaan ketat tersebut. Periksa hubungan itu untuk bilangan bulat mana pun yang dipilih *solver*.

### 4.4 Temukan kegagalan di dalam badan {#4-4-targeted-debug}

```bash
verum verify sample.vr --function quotient --profile-obligation --export quotient.json
```

Harapkan `105` dan `failed` untuk `quotient`. Bahkan tanpa pascakondisi eksplisit, pembagian harus aman. Modelnya memberikan `b = 0`. Putuskan apakah akan mensyaratkan pembagi bukan nol atau menangani nol di dalam badan.

Medan berikut berasal dari `results[0]` dalam `quotient.json`. Model berupa teks dan pemformatannya dapat bervariasi.

```json
{
  "function": "quotient",
  "status": "failed",
  "counterexample": "Counterexample:\n  b = 0\n\nViolates: divisor is non-zero (division by zero)\n"
}
```

### 4.5 Periksa perubahan di CI {#4-5-migration-audit}

Jalankan yang asli dan salinan dengan hanya satu kondisi yang diubah. Wajibkan garis dasar (*baseline*) yang berhasil, kegagalan yang diharapkan pada deklarasi yang diubah, dan hasil yang tidak berubah untuk yang lain. Galat pengurai, *timeout*, atau kegagalan yang tidak terkait membatalkan pengujian ini.

## 5. `verum analyze` — rangkaian analisis statis {#5-verum-analyze-static-analysis-suite}

Periksa pelolosan referensi (*reference escape*), penggunaan konteks, dan cakupan penyempurnaan dengan `--escape`, `--context`, atau `--refinement`. Gunakan `--all` untuk meminta ketiganya.

## 6. `verum smt-stats` — Statistik *solver* {#6-verum-smt-stats-telemetry}

`verum smt-stats --json` membaca statistik *solver* yang tercatat. Simpan sebelum `--reset`. Ringkasan sesi dapat mencakup lebih dari berkas yang sedang Anda selidiki.

## 7. `verum smt-info` — diagnostik backend {#7-verum-smt-info-backend-diagnostics}

Bandingkan `verum smt-info --json` secara lokal dan di CI ketika masukan yang sama memberikan hasil berbeda.

## 8. `verum audit` — enumerasi batas tepercaya {#8-verum-audit-trusted-boundary-enumeration}

Gunakan `verum audit --proof-honesty` untuk memeriksa kualitas pembuktian dan `--framework-axioms` untuk meninjau asumsi. Pilih `--format json` untuk keluaran audit yang dapat dibaca mesin.

## 9. Referensi berkas konfigurasi {#9-configuration-file-reference}

Di `verum.toml` proyek, tetapkan anggaran bawaan dan secara opsional timpa dalam profil bernama.

```toml
[verify]
total_budget = "5m"

[verify.profiles.release]
total_budget = "30m"
```

Pilih profil proyek ini dengan `verum verify --verify-profile release`. `--budget` eksplisit lebih diprioritaskan.

## 10. Interoperabilitas {#10-interoperability}

### 10.1 Kontrak kode keluar {#10-1-exit-code-contract}

Di CI, periksa kode keluar proses, lalu cocokkan setiap deklarasi yang diharapkan berdasarkan `results[].function`. Periksa `status` dan tinjau `diagnostic` bila ada. Tolak hasil yang hilang atau ganda.

Hitung `proved` dan `tactic_checked` secara terpisah. `no_obligations` berarti tidak ada yang perlu dibuktikan. `assumed`, `admitted`, `skipped`, dan `timeout` tidak dapat menunjukkan pembuktian yang selesai.

Sebuah teorema dapat muncul sebagai `theorem workspace_window_fits` di medan `function`. Pertahankan prefiks saat mencocokkan nama. Untuk pengujian negatif, periksa juga bahwa `counterexample` berisi saksi yang diharapkan.

Total `failed` mencakup tiga hasil. Periksa `results[].status` untuk setiap deklarasi. Baris `failed` dapat menyertakan contoh penyangkal. Pemeriksaan `interrupted` berhenti lebih awal, dan pemeriksaan `inconclusive` tidak dapat memutuskan klaim. Keduanya membiarkannya terbuka.

### 10.2 Baca format JSON yang sesuai {#10-2-json-schema-stability}

`verify FILE --export PATH` menghasilkan `results` dan hitungan agregat. `verify --ladder --ladder-format json` menghasilkan `theorems` dan `totals`. `audit --format json` memiliki formatnya sendiri. `verum verify` tidak memiliki flag `--json` umum.

### 10.3 LSP dan Studio {#10-3-lsp}

`--lsp-mode` atau `VERUM_LSP_MODE` menghasilkan satu diagnostik JSON per baris. `--export` dan kode keluar biasa tetap berlaku. Saat memeriksa proyek dengan `--mode runtime` tanpa perbandingan, CLI menghasilkan teks biasa dan mengabaikan `--budget` dan `--export`.

[Studio](../tooling/studio.md) menggunakan `verum-source-replay` untuk pemeriksaan bukti individual. Catat deklarasi dan profil yang dipilih bersama laporan CLI terpisah mana pun.

## 11. Tabel cepat pemecahan masalah {#11-troubleshooting-quick-table}

| Gejala | Tindakan |
| --- | --- |
| Tidak ada laporan | Periksa direktori tujuan, diagnostik sumber, dan mode LSP. |
| Keberhasilan tak terduga | Periksa nama deklarasi dan cari `no_obligations` atau himpunan hasil kosong. |
| Verifikasi lambat | Gunakan `--profile-obligation` untuk memisahkan waktu *solver* dari analisis dan penyiapan. |
| Sertifikat hilang | Periksa format yang diminta dan diagnostik untuk `106`. |

## 12. Lihat juga {#12-see-also}

- [Verifikasi bertahap](./gradual-verification.md)
- [Kernel tepercaya](./trusted-kernel.md)
- [Perutean SMT](./smt-routing.md)
- [Contoh penyangkal](./counterexamples.md)
- [Perkakas → CLI](../tooling/cli.md)
