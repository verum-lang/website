---
sidebar_position: 8
title: Pengujian
description: "Dokumentasi Verum: Pengujian."
locale: "id"
canonicalId: "tooling/testing"
canonicalSha256: "871bee634414414e"
slug: "/id/docs/tooling/testing"
---

# Pengujian di Verum {#testing-in-verum}

Permukaan pengujian Verum terpasang langsung di dalam biner `verum`. Tidak ada
runner pengujian terpisah yang perlu diinstal, tidak ada berkas konfigurasi untuk diinisialisasi,
dan tidak ada padanan terpisah seperti `cargo test` vs `nextest` vs `proptest` vs
`insta` vs `criterion` vs `tap-junit` — setiap gaya pengujian yang dibutuhkan
basis kode produksi dapat dijangkau dari satu perintah.

Setiap contoh pada halaman ini menggunakan atribut standar, asersi pustaka standar,
dan flag CLI yang diterima oleh `verum test` dan `verum bench`. Setiap
bagian menautkan ke referensi yang lebih mendalam jika relevan.

```bash
verum test                    # jalankan setiap @test, @property, @test_case
verum test --interp           # sama, tetapi melalui interpreter Tingkat 0
verum test --list             # jangan jalankan, cukup cetak apa yang ditemukan
verum test --format junit     # keluarkan JUnit XML untuk CI
verum bench                   # jalankan setiap @bench dengan pengambilan sampel anggaran waktu
```

## Mulai cepat {#quick-start}

Periksa perilaku batas dengan fungsi bawaan Verum `assert_eq` dan `assert_ne`
(tanpa sufiks makro `!`) sebelum mengorganisasi kasus di bawah `@test`:

```verum
fn clamp_unit(x: Float) -> Float {
    if x < 0.0 { 0.0 } else if x > 1.0 { 1.0 } else { x }
}

fn main() {
    assert_eq(clamp_unit(-0.5), 0.0);
    assert_eq(clamp_unit(0.4), 0.4);
    assert_eq(clamp_unit(1.8), 1.0);
    assert_ne(clamp_unit(0.4), 0.5);
    print(f"tooling-testing ok: {clamp_unit(0.4)}");
}
```

## Memilih gaya pengujian atau verifikasi {#choosing-a-testing-style}

| Mekanisme | Cakupan | Kapan digunakan |
|---|---|---|
| `@test` | Contoh konkret / regresi | Skenario spesifik, kasus tepi, alur integrasi di bawah `tests/` |
| `@test_case(...)` | Tabel berparameter | Menjalankan satu badan asersi di seluruh baris masukan/keluaran terkurasi |
| `@property` | Teracak (bawaan `256` kasus + penyusutan) | Hukum aljabar, bolak-balik (*round-trip*), invarian pada domain masukan luas |
| `@bench` | Pengambilan sampel statistik anggaran waktu | Pelacakan performa dan perbandingan baseline melalui `verum bench` |
| `verum verify` | Pembuktian SMT menyeluruh | Jaminan matematis (`requires`, `ensures`, penyempurnaan) atas *semua* masukan |

## Penemuan pengujian {#discovery}

Hanya paket bernama `core` dalam direktori `core/` yang berisi `mod.vr` yang juga mencari di `../core-tests/`.

`verum test` menelusuri `tests/*.vr` dan `core-tests/*.vr` (secara rekursif) dan mengumpulkan:

| Atribut | Menjadi apa |
|---------|-------------|
| `@test fn f() { … }` | satu entri pengujian bernama `modulename::f` |
| `@property fn f(args…) { … }` | satu entri **berbasis properti** — harness memasukkan masukan acak dan menyusutkan (shrink) saat gagal |
| `@test_case(args…)` pada satu fungsi | N entri, `modulename::f[0]`, `modulename::f[1]`, … |
| `@ignore` / `@ignored` | entri ada tetapi dilewati secara bawaan |
| pengujian seluruh berkas (berkas memiliki `fn main()` dan tanpa `@test`, `@test_case`, atau `@property`) | satu entri yang dinamai menurut berkas tersebut |

Jika sebuah fixture di bawah `tests/` berisi paket dengan `Verum.toml`
atau `verum.toml` miliknya sendiri, penemuan akan melewati direktori build `target/` paket tersebut.
Anda masih dapat menggunakan `tests/target/` untuk sumber pengujian biasa ketika `tests/`
tidak memiliki manifes paket.

Runner mengurai setiap berkas dan mengevaluasi `@cfg` sebelum mendaftarkan atau menjalankan
pengujian. Mode pengujian mengaktifkan `@cfg(test)`. Daftar `[features].default` pada manifes
menyediakan fitur yang diaktifkan. Pengujian yang dinonaktifkan tidak meninggalkan entri, bahkan ketika
berkas yang sama mendefinisikan fungsi bantu `main`. Jika semua pengujian dinonaktifkan, suite JSON
dan ringkasan melaporkan nol pengujian.

Interpreter mengompilasi setiap berkas pengujian secara terpisah. Dua berkas di bawah
`tests/` atau `core-tests/` masing-masing dapat mendefinisikan `main` dan fungsi bantu privat dengan
nama yang sama. Menjalankan skrip di akar paket tidak memuat direktori
pengujian ini sebagai modul aplikasi. Direktori seperti `src/tests/`
tetap menjadi bagian dari aplikasi.

Gunakan `src/lib.vr` untuk deklarasi yang dibagikan dengan pengujian. Dalam paket yang hanya memiliki
`src/main.vr` sebagai titik masuk sumbernya, berkas pengujian yang mendefinisikan `main` sendiri
berjalan secara independen dari titik masuk aplikasi. Berkas pengujian tanpa
`main` dapat menggunakan deklarasi dari titik masuk aplikasi.

Galat sintaks dan kondisi `@cfg` yang cacat menghentikan penemuan. Pesan
menunjukkan baris dan kolom dalam berkas yang diurai oleh runner. Isi yang hilang
atau ambigu menyebabkan galat kompilasi saat pengujian berjalan. Interpreter memeriksa deklarasi yang dipilih di dalam berkas sumbernya,
termasuk ketika modul lain mendefinisikan fungsi dengan nama yang sama.

Untuk memeriksa daftar pengujian yang aktif, jalankan salah satu perintah berikut.

```bash
verum test --list
verum test --list --format json     # dapat dibaca mesin
```

## Tingkat eksekusi {#execution-tiers}

Seperti `verum run`, runner pengujian dapat menjalankan interpreter VBC (bytecode Verum)
atau biner native hasil kompilasi AOT. Keduanya berperilaku identik pada pengujian
yang lolos; perbedaannya terletak pada pelaporan mode kegagalan dan kinerja:

|  | Interpreter (`--interp`) | AOT (`--aot`, bawaan) |
|--|--------------------------|-----------------------|
| Cara pengujian berjalan | kompilasi sumber terperiksa → VBC | kompilasi berkas → biner native → jalankan proses baru |
| Pelaporan panik | enum `Panic` Verum, diagnostik interpreter lengkap | kode keluar + stdout/stderr yang ditangkap |
| `@property` | Didukung (satu-satunya tingkat yang mendukung PBT — injeksi argumen per iterasi memerlukan konstruksi `Value` dalam proses) | otomatis diturunkan ke interpreter |
| Cakupan (`--coverage`) | tidak tersedia | instrumentasi penghitung entri per fungsi (hanya dalam memori; tanpa ekspor profil ke disk) |
| Penggunaan umum | iterasi lokal cepat, reproduksi pengujian tidak stabil (flaky) | CI, validasi rilis |

`--interp` — Jika beberapa berkas pengujian dipilih, Verum biasanya memulai proses terpisah untuk setiap berkas.

Baik `--interp` maupun `--aot` berjalan langsung menggunakan arsip pustaka standar
prakompilasi yang tertanam di biner `verum` (`runtime.vbca` dan `runtime.core_metadata`),
sehingga biner SDK mandiri mengeksekusi pengujian tanpa memerlukan direktori sumber
`core/` yang berdampingan.

Eksekusi `--interp` dan `--aot` dengan direktori status yang sama berbagi dua slot pekerja. Gunakan `--test-threads 1` untuk menjalankan rangkaian pengujian secara berurutan. Setiap permintaan slot dapat menunggu hingga 120 detik. Lokasi bawaan berkas pengunci adalah `~/.verum/state/test-workers`. Untuk mengubah direktori status, tetapkan jalur absolut pada `VERUM_STATE_DIR`.

`verum test --interp` memeriksa tipe dan mengompilasi berkas pengujian yang dipilih,
akar cog (`src/lib.vr` atau `src/main.vr`, bila ada), dan modul `src` saudara
yang diimpornya. Fungsi akar dapat menggunakan tipe saudara dalam
tanda tangannya, memanggil fungsi saudara, atau mengembalikan nilai yang dihitung dengan `@const`.
Ketidakcocokan tipe menunjuk ke baris yang bermasalah, bahkan di dalam fungsi saudara yang
tidak pernah dipanggil oleh pengujian. Akar yang cacat juga menghentikan pengujian sebelum eksekusi.
Pengujian yang diabaikan yang dipilih dengan `--ignored` atau `--include-ignored` melalui
pemeriksaan yang sama.

Flag CLI identik dengan `verum run`:

```bash
verum test --interp                  # Tingkat 0
verum test --aot                     # Tingkat 1 (bawaan)
verum test --tier interpret          # bentuk panjang, sama dengan --interp
```

Anda juga dapat menyematkan nilai bawaan di `verum.toml`:

```toml
[codegen]
tier = "interpret"     # tingkat pilihan untuk seluruh proyek

[test]
parallel = true        # jalankan pengujian aktif pada pool rayon
timeout_secs = 30      # hentikan pengujian yang melewati batas waktu ini
deny_warnings = true   # kompilasi dengan -D warnings
coverage = false
```

## Penyaringan {#filtering}

Semua idiom dari `cargo test` / libtest:

```bash
verum test --filter my_module        # kecocokan substring pada nama
verum test --filter foo --exact      # wajib cocok persis
verum test --skip slow               # kecualikan berdasarkan substring (dapat diulang)
verum test --include-ignored         # jalankan entri @ignore juga
verum test --ignored                 # jalankan HANYA entri @ignore
```

## Format keluaran — `verum test` {#output-formats}

Satu flag mengubah penyajian; runner mengumpulkan hasil dan mengeluarkan
serialisasi yang dipilih. Format tersedia dalam dua kelompok:

**Untuk manusia** (bawaan `pretty`, alternatif `terse`):

```text
     Testing my_cog v0.1.0 (interpret)

running 4 tests (tier=interpret, parallel=false)
test arith.add        ... ok (0.21ms)
test arith.overflow   ... FAILED (0.35ms)
test math.commutative ... ok (0.24ms)
test math.unsupported ... ignored

failures:

  --- arith.overflow ---
  property failed after 1 iterations
    seed: 0x22e0bfe6f2e1b043
    original: (-6305485829015946)
    shrunk: (0) [1 shrink steps]
    error: AssertionFailed { message: "overflow", pc: 15 }
    replay: verum test --filter 'arith.overflow' -Z test.property_seed=0x22e0bfe6f2e1b043

test result: FAILED. 2 passed; 1 failed; 1 ignored; 4 total; finished in 4ms
```

**Untuk mesin** — menghilangkan bagian pembuka dan mengeluarkan satu dokumen
yang dapat diurai:

| `--format …` | Konsumen |
|--------------|----------|
| `json` | JSON berbatas baris baru dengan peristiwa `suite`, peristiwa `test` bernama untuk setiap hasil, dan peristiwa `summary` akhir. |
| `junit` / `junit-xml` | JUnit XML 2.x — GitHub Actions, GitLab, Jenkins, CircleCI, Buildkite. |
| `tap` | TAP v13 dengan blok galat YAML — meta-runner CI klasik, toolchain Perl, `prove`, dan sebagian besar dasbor perusahaan. |
| `sarif` | SARIF 2.1.0 — unggahan GitHub Code Scanning, dasbor keamanan Azure DevOps, pipeline agregasi analisis statis. |

Pengujian yang dieksekusi melaporkan `outcome` dan `duration_ms`. Penolakan kompilasi
memiliki outcome `compile-error`. Field `error`-nya berisi alasan
kompilator, termasuk kode diagnostik sumber dan pesan bila tersedia. Untuk
deklarasi callable yang bertentangan (misalnya, ketika berkas pengujian mendeklarasikan ulang
fungsi bantu yang sudah didefinisikan di `src/main.vr`), baik `--interp` maupun `--aot` melaporkan
kedua lokasi sumber fisik `file:line:column` dalam keluaran `pretty` maupun `json`
tanpa mengekspos pengenal fungsi internal.
`stdout` dan `stderr` yang ditangkap ditampilkan bila tidak kosong. Kegagalan AOT yang terisolasi
menyertakan `exit_code` proses pengujian atau `signal` Unix bila diketahui. Worker
yang gagal sebelum menghasilkan status pengujian native melaporkan terminasinya sendiri.

Contoh (diringkas):

```bash
verum test --interp --format junit > target/test/results.xml
verum test --interp --format tap  | prove -
verum test --interp --format sarif > target/test/results.sarif
```

## Asersi {#assertions}

Dari `core.base.panic` — diimpor secara otomatis, tanpa seremoni tambahan:

```verum
// Inti
assert(cond, "optional message");
assert_eq(left, right);
assert_ne(left, right);

// Optional / Result
assert_some(value);
assert_none(value);
assert_ok(result);
assert_err(result);

// Ditambahkan untuk pengujian berkualitas referensi
assert_approx_eq(left, right, 1e-9);              // Perbandingan Float (toleransi posisional)
assert_between(value, lo, hi);                    // rentang inklusif
assert_is_sorted(&list);                          // urutan menaik
assert_contains(&list, &needle);                  // keanggotaan
```

Setiap asersi memicu panik saat gagal dengan prefiks pesan yang stabil;
runner membaca `InterpreterError.Panic` yang dihasilkan atau kode keluar proses
1 dan mengategorikan pengujian sebagai gagal.

:::caution{title="Gunakan catch_unwind untuk memastikan panik yang diharapkan"}
Untuk pengujian yang mengharapkan terjadinya panik, panggil `catch_unwind` secara langsung alih-alih
memanggil `assert_panics`:

```verum
mount core.base.panic.{catch_unwind, PanicInfo};

let r: Result<Int, PanicInfo> = catch_unwind(|| withdraw(50, 100));
assert(r.is_err());
```

Badan closure harus menghasilkan tipe ekspresi yang konkret. Blok yang diakhiri dengan
titik koma — `|| { something_bad(); }` — tidak mengikat tipe kembalian generik
dan ditolak dengan `expected '_', found 'Unit'`; akhiri blok yang mengembalikan unit
dengan `()` secara eksplisit. Trap runtime seperti pembagian dengan nol langsung menghentikan program (abort) alih-alih
melakukan unwind, sehingga `catch_unwind` tidak menangkapnya.
:::

## Pengujian berbasis properti {#property-based-testing}

Pengujian properti menerima parameter bertipe. Harness mensintesis
generator dari tipe parameter (termasuk **tipe penyempurnaan**
— sehingga `Int{ it > 0 && it < 1024 }` dihasilkan dalam batas secara otomatis),
menjalankan fungsi sebanyak 256 kali secara bawaan (`[test].proptest_cases = 256`), dan menyusutkan setiap kegagalan ke
contoh penyangkal minimal.

```verum
@property
fn addition_is_commutative(x: Int, y: Int) {
    assert_eq(x + y, y + x);
}

@property(runs = 10_000)
fn bounded_square(x: Int{ it > 0 && it <= 100 }) {
    let y = x * x;
    assert_between(y, 1, 10_000);
}
```

Pembahasan mendalam tersedia di halamannya sendiri: **[Perkakas → Pengujian
properti](/id/docs/tooling/property-testing)**.

## Pengujian berparameter {#parametrised-tests}

Setiap `@test_case` menyediakan satu baris argumen. Anda dapat menghilangkan `@test`.
Runner memberikan hasil terpisah untuk setiap baris, sehingga asersi yang gagal
mengidentifikasi masukan yang tepat. Contoh ini mendefinisikan empat baris.

```verum
@test_case(0, 0, 0)
@test_case(1, 2, 3)
@test_case(-5, 5, 0)
@test_case(100, -50, 50)
fn add_table(a: Int, b: Int, expected: Int) {
    assert_eq(a + b, expected);
}
```

Dengan berkas disimpan sebagai `tests/prop_cases.vr`, `verum test --list` menyertakan
`prop_cases::add_table[0]` hingga `prop_cases::add_table[3]`.

Sediakan satu literal per parameter posisional. Gunakan fungsi terpisah untuk
pengujian `@property`.

- Literal bilangan bulat harus sesuai dengan tipe parameter maupun akhiran eksplisitnya.
  `Int` bertanda dan selebar 64 bit. Parameter `UInt64` dapat menerima
  `9223372036854775808u64`. Parameter `Byte` menerima nilai dari 0 hingga 255.
- Literal titik-kambang (floating-point) harus terbatas (finite). Parameter `Float32` atau
  akhiran `f32` juga mensyaratkan hasil yang terbatas pada presisi tunggal.
- Gunakan `true` atau `false` untuk `Bool`. Parameter `Text` menerima isi
  string tanpa tanda kutip di sekelilingnya. Jika fungsi bantu membutuhkan `&Text`,
  terima `input: Text` dan teruskan `&input` ke fungsi bantu di dalam pengujian.

Penemuan menolak argumen yang hilang, literal di luar jangkauan, dan ekspresi
seperti `1 + 2`. Baris yang diabaikan dapat tetap berada di luar eksekusi normal. Runner
memvalidasi argumennya saat Anda mendaftarkan pengujian, meminta baris dengan nama persis,
atau memilihnya dengan `--ignored` atau `--include-ignored`. Galat sintaks tetap
menghentikan penemuan.

Kedua tingkat eksekusi memeriksa tipe panggilan untuk setiap baris yang dipilih. Untuk menjalankan
hanya baris ketiga di atas, gunakan
`verum test --exact --filter 'prop_cases::add_table[2]'`. Penyaringan membatasi
panggilan mana yang dihasilkan runner. Galat tipe pada badan fungsi yang aktif di berkas pengujian
tetap dapat mencegah kompilasi.

## Cakupan {#coverage}

```bash
verum test --coverage
```

Menginstrumentasi setiap biner pengujian AOT dengan array penghitung entri per fungsi
(`__verum_coverage_counters`) dan mencetak berapa banyak fungsi yang diinstrumentasi.

:::caution{title="Hanya penghitung dalam memori (tanpa ekspor profil ke disk)"}
`--coverage` menghasilkan array penghitung internal `__verum_coverage_counters` yang
dinaikkan pada setiap entri fungsi di dalam biner pengujian AOT terkompilasi, namun
penghitung tersebut tetap berada di memori proses dan tidak ditulis ke disk. Toolchain
tidak menghasilkan berkas `.profraw` maupun `.profdata` untuk `llvm-cov`.
:::

## Penolokukuran {#benchmarking}

`verum bench` sejajar dengan `verum test`: ia menemukan fungsi `@bench`
di bawah `src/`, `tests/`, `benches/`, mengompilasi masing-masing, dan mengukurnya
menggunakan konvensi pengambilan sampel berbasis anggaran dari Criterion.

```bash
verum bench                                            # bawaan
verum bench --interp                                   # Tingkat 0
verum bench --filter hot_path                          # saring
verum bench --warm-up-time 0.5 --measurement-time 3.0  # pangkas anggaran waktu
verum bench --save-baseline main
verum bench --baseline main --noise-threshold 2.0      # selisih regresi
verum bench --format json | tee target/bench/latest.json
```

Setiap tolok ukur melaporkan:

- **Median** (utama), **mean**, **stddev**, **min**, **MAD**
  (median absolute deviation).
- **95 % bootstrap CI** untuk median (1 000 pengambilan sampel ulang) — dicetak sebagai
  `±X%` sehingga Anda dapat membedakan apakah regresi bersifat nyata atau sekadar derau.
- **Batas pencilan Tukey** (1.5 × IQR dan 3 × IQR) — dilaporkan sebagai
  jumlah (rasio pencilan-terhadap-sampel `N/M`); tidak dibuang secara diam-diam.

Baseline adalah berkas JSON di bawah `target/bench/` dan menyertakan vektor sampel lengkap,
sehingga Anda dapat menjalankan analisis luring apa pun.

Deteksi regresi menggunakan ambang derau DAN tumpang-tindih CI 95 %
— selisih nilai utama yang lebih kecil dari ambang ATAU CI yang saling tumpang-tindih
dilaporkan sebagai *noise*; hanya perubahan yang tidak tumpang-tindih di atas ambang batas
yang ditandai sebagai *slower* atau *faster*.

## Basis data regresi (PBT) {#regression-database-pbt}

Ketika sebuah `@property` gagal, seed yang menghasilkan kegagalan tersebut
disimpan ke `target/test/pbt-regressions.json`. Setiap eksekusi berikutnya
**memutar ulang seed tersebut terlebih dahulu** sebelum menarik seed baru. Dua sifat berguna
berikut muncul:

1. **Pengujian tidak stabil menjadi stabil.** Kegagalan satu-dalam-sejuta yang mengenai
   seed tertentu kini menjadi fixture permanen pada suite pengujian sampai
   Anda memperbaikinya.
2. **Pemangkasan otomatis saat diperbaiki.** Ketika seed yang diputar ulang kini lolos, bug yang
   ditangkapnya telah hilang — entri tersebut dihapus dari DB secara otomatis.

Setiap kegagalan mencetak perintah pemutaran ulang satu baris:

```text
replay: verum test --filter 'my_mod.prop' -Z test.property_seed=0x…
```

Salin dan tempel perintah tersebut ke terminal dan Anda dapat mereproduksi kegagalan yang persis sama,
tanpa perlu menelusuri riwayat git.

## Konfigurasi proyek (`verum.toml`) {#project-configuration-verum-toml}

Kunci terkait pengujian:

```toml
[test]
parallel = true              # pool thread rayon untuk pengujian aktif
timeout_secs = 30            # 0 = tanpa batas
deny_warnings = false        # -D warnings selama build per pengujian
coverage = false             # cakupan selalu aktif untuk proyek ini

[codegen]
tier = "aot"                 # tingkat bawaan untuk run/test/bench
```

Lihat **[Referensi → `verum.toml`](/id/docs/reference/verum-toml)** untuk skema
manifes selengkapnya.

## Ringkasan kapabilitas {#capability-overview}

Ringkasan tingkat kapabilitas dari runner pengujian dan tolok ukur:

| Kapabilitas | Apa yang Anda dapatkan |
|-------------|------------------------|
| `@test`, `@test_case`, `@property` | Tiga bentuk pengujian — tunggal, berparameter, teracak — dijalankan dari satu CLI |
| Asersi yang diperluas | `assert_approx_eq`, `assert_between`, `assert_is_sorted`, `assert_contains`, ditambah `catch_unwind` untuk panik yang diharapkan — masing-masing mencetak diagnostik struktural, bukan sekadar *"assertion failed"* |
| Runner properti | Penyusutan terintegrasi gaya Hedgehog, generator berbasis tipe penyempurnaan, pemutaran ulang berbasis seed, basis data regresi yang memangkas otomatis |
| Integrasi CI | Format keluaran JUnit XML, TAP v13, SARIF 2.1.0, NDJSON — seluruhnya menggunakan skema yang stabil |
| Cakupan | `verum test --coverage` menginstrumentasi biner pengujian AOT dengan penghitung entri per fungsi (hanya dalam memori; tanpa ekspor profil ke disk) |
| Harness tolok ukur | Anggaran waktu gaya Criterion, bootstrap CI 95 %, klasifikasi pencilan Tukey, simpan / muat / selisih baseline |
