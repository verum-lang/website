---
sidebar_position: 5
title: Perintah CLI
description: "Dokumentasi Verum: Perintah CLI."
locale: "id"
canonicalId: "reference/cli-commands"
canonicalSha256: "ec921547928efe8c"
slug: "/id/docs/reference/cli-commands"
---

# Perintah CLI {#cli-commands}

Referensi lengkap perintah `verum`. Untuk ringkasan berbasis penggunaan, lihat
**[Perkakas → CLI](/id/docs/tooling/cli)**.

## Proyek {#project}

### `verum new <name>` {#verum-new}

Membuat proyek Verum baru.

Flag:
- `-p, --profile <application|systems|research>` — profil bahasa yang mengontrol fitur yang tersedia.
- `-t, --template <binary|library|web-api|cli-app>` — templat proyek yang akan dibuat kerangkanya (bawaan `binary`).
- `--lib` — membuat proyek pustaka (singkatan untuk `--template library`).
- `--vcs <git|none>` — sistem kontrol versi yang diinisialisasi (bawaan `git`).
- `--path <DIR>` — membuat proyek pada direktori khusus alih-alih `./<name>`.

### `verum init --profile <PROFILE>` {#verum-init-profile}

Menginisialisasi proyek Verum di direktori saat ini.

Flag:
- `-p, --profile <application|systems|research>` (wajib) — profil bahasa yang mengontrol fitur yang tersedia.
- `-t, --template <binary|library|web-api|cli-app>` — templat proyek yang akan dibuat kerangkanya (bawaan `binary`).
- `--lib` — membuat proyek pustaka (singkatan untuk `--template library`).
- `--force` — menimpa `verum.toml` yang sudah ada.
- `--name <NAME>` — menimpa nama proyek (bawaan: nama direktori saat ini).

### `verum deps add <name>` {#verum-deps-add}

Menambahkan dependensi. Flag:
- `--version <version>` — menyematkan versi tertentu.
- `--dev` — dependensi khusus pengembangan.
- `--build` — dependensi khusus proses build.

### `verum deps remove <name>` {#verum-deps-remove}

Menghapus dependensi.

Flag: `--dev`, `--build` — menghapus dari bagian dev/build.

### `verum deps update [<package>]` {#verum-deps-update}

Memperbarui dependensi (semua, atau satu paket tertentu).

### `verum deps list` {#verum-deps-list}

Flag:
- `--tree` — menampilkan sebagai pohon dependensi.

## Kompilasi & jalankan {#build-run}

### `verum build` {#verum-build}

`verum build [PATH]` mengompilasi proyek atau satu berkas `.vr`. Hilangkan `PATH` untuk membangun proyek saat ini.

Flag:
- `--profile <NAME>` — nama profil build.
- `--refs <managed|checked|mixed>` — mode keamanan referensi (`managed`, `checked`, atau `mixed`).
- `--release` — memilih profil yang sama dengan `--profile release`. Profil bawaan proyek adalah `dev`.
- `--target <triple>` — kompilasi silang (cross-compile).
- `--target-cpu <CPU>` — Memilih model CPU target. Untuk papan AVR, pilih model yang sesuai dengan mikrokontroler pada papan, misalnya `atmega328p`.
- `--target-features <FEATURES>` — Pisahkan fitur dengan koma tanpa spasi dan beri awalan `+` atau `-` untuk mengaktifkan atau menonaktifkannya. Gunakan `=` jika nilai dimulai dengan tanda minus. Kedua opsi ini menggantikan `[llvm].target_cpu` dan `[llvm].target_features` secara terpisah.
- `--features <list>` — mengaktifkan fitur.
- `--all-features`, `--no-default-features`.
- `-j <N>` / `--jobs <N>` — jumlah pekerjaan paralel.
- `--timings` — laporan waktu per fase.
- `--verify <strategy>` — menimpa strategi verifikasi
  (`runtime | static | formal | fast | thorough | certified | synthesize`).
- `--smt-stats` — mencetak telemetri perutean verifikasi setelah kompilasi.
- `--lto <thin|full>`, `--static-link`, `--strip`, `--strip-debug`.
- `--emit-obj` — Menghasilkan berkas objek yang dapat direlokasi (`.o`) tanpa penautan. Tidak dapat digabungkan dengan `--emit-asm`, `--emit-llvm`, `--emit-bc`, atau `--emit-vbc`.
- `--emit-asm` — Menghasilkan kode assembly (`.s`) untuk target yang dipilih tanpa penautan.
- `-o <FILE>` / `--output <FILE>` — Menentukan berkas keluaran hanya dengan `--emit-obj` atau `--emit-asm`. Gunakan jalur yang berbeda dari jalur berkas masukan. Jalur relatif dihitung dari direktori tempat Anda menjalankan perintah.
- `--emit-llvm`, `--emit-bc`, `--emit-types`, `--emit-vbc`.
- `--windows-subsystem <console|gui>` — subsistem PE Windows (bawaan `console` atau `gui`; diabaikan pada target non-Windows).
- `--keep-temps` — menyimpan artefak perantara.
- `--deny-warnings`, `--strict-intrinsics`, `--strict-codegen`, `--lenient`.
- `-D <lint>`, `-W <lint>`, `-A <lint>`, `-F <lint>`.

Untuk mewajibkan dokumentasi API publik dan mendeteksi ketidaksesuaian sebelum pembuatan kode, kompilasi proyek atau satu berkas `.vr` dengan opsi berikut.

```bash
verum build -D missing_docs -D missing_param_docs -D doc_integrity
```

| Kode | Aturan kompilasi | Bawaan | Cara memperbaiki |
| --- | --- | --- | --- |
| `DOC001` | `missing_docs` | `-A` | Tambahkan deskripsi `///` di atas deklarasi publik. |
| `DOC002` | `doc_integrity` | `-W` | Tautan seperti `[Type](#Type)` harus merujuk tepat ke satu deklarasi yang dapat diakses di modul yang sama. |
| `DOC003` | `doc_integrity` | `-W` | Setelah `@param`, tulis nama parameter sesuai deklarasi dan deskripsinya pada baris yang sama. Gunakan satu entri per parameter. |
| `DOC004` | `missing_param_docs` | `-A` | Tambahkan `@param value deskripsi` untuk setiap parameter bernama sesuai dengan namanya dalam tanda tangan fungsi. |
| `DOC005` | `doc_integrity` | `-W` | Perbaiki sintaks dalam blok kode `verum,check`. Pengurai melewati contoh `verum` biasa. |
| `DOC006` | `doc_integrity` | `-W` | Berikan jangkar dokumentasi yang unik untuk setiap deklarasi publik. |

`-A` menonaktifkan aturan, `-W` menampilkan peringatan, sedangkan `-D` dan `-F` menghentikan kompilasi jika ada pelanggaran. Pengaturan paling ketat berlaku. `-D warnings` mengubah peringatan menjadi kesalahan tanpa mengaktifkan aturan yang dinonaktifkan dengan `-A`.

### `verum run [FILE]` {#verum-run-file}

Menjalankan berkas `.vr` tunggal (bawaan interpreter), direktori proyek (`[codegen].tier`
yang dikonfigurasi, bawaan `aot`), atau `-` untuk mengeksekusi skrip dari
input standar.

Flag:
- `-e, --eval <EXPR>` — mengevaluasi kode Verum sebaris atau ekspresi secara langsung
  di memori (ekspresi murni dicetak otomatis; skrip multi-pernyataan dijalankan apa adanya).
- `--interp` — menjalankan melalui interpreter VBC Tingkat 0 (menimpa tingkat proyek).
- `--aot` — mengompilasi ke kode natif melalui LLVM AOT dan menjalankannya; saling eksklusif dengan `--interp`.
- `--tier <interpret|aot>` — pemilih tingkat eksekusi eksplisit yang menimpa `[codegen].tier`.
- `-r, --release` — menerapkan pengaturan `release` tanpa mengubah tingkat eksekusi yang dipilih. Nilai `[profile].opt-level` yang ditetapkan secara eksplisit dalam skrip diutamakan.
- `--timings` — menampilkan jalur eksekusi aktual dan durasi di `stderr`, termasuk saat menggunakan cache. Untuk AOT, pengukuran berakhir sebelum program native dimulai.
  Jalankan kembali `verum run --interp --timings .` di direktori akar proyek. `ProjectCachedVbc`
  berarti interpreter menggunakan kembali bytecode dari cache. `ProjectInterpreter` berarti Verum
  mengompilasi ulang proyek.
  Saat berjalan di mesin virtual, `stderr` juga menampilkan `Baseline JIT` diikuti JSON, termasuk saat memakai bytecode dari cache. `policy` menunjukkan izin, `code_bytes` menghitung byte yang dihasilkan dan `returned` menghitung pengembalian kendali secara logis ke mesin virtual, termasuk saat perulangan berakhir secara normal.
- `--allow <SCOPE>` (dapat diulang) — menambahkan izin skrip (`<kind>[=<targets>]`,
  mis. `fs:read=./data`, `net=api.example.com:443`, `env=APP_MODE`).
- `--allow-all` — memberikan setiap jenis izin skrip tanpa syarat; saling eksklusif dengan `--deny-all`.
- `--deny-all` — mencabut semua izin skrip, termasuk izin dari frontmatter; saling eksklusif dengan `--allow-all`.
- `--stdin-filepath PATH` — menyelesaikan stdin yang diinterpretasikan (`-`) sebagai berkas proyek ini
  tanpa menuliskannya ke disk, termasuk impor proyeknya.
- `--stdin-mode source|script` — kebijakan penguraian untuk entri stdin tersebut. `source`
  mempertahankan deklarasi modul dan header skrip; `script` juga mengizinkan pernyataan
  tingkat atas tanpa pembungkus. Memerlukan `--stdin-filepath`; mode yang dihilangkan mempertahankan
  bawaan skrip stdin CLI. Berkas yang diimpor mempertahankan mode yang dideklarasikan di sumbernya.
- Argumen setelah `--` diteruskan ke program.
- `--runtime-report FILE` — menulis galat CBGR terbatas, pengukuran pengiriman metode VBC,
  dan hasil tugas asinkron; memerlukan `--interp` dan sebuah berkas sumber,
  stdin (`-`), atau ekspresi (`-e`), bukan eksekusi proyek.
  Berkas keluaran harus berupa berkas baru; berkas yang sudah ada dan symlink ditolak.
- `--runtime-run-id ID` — identitas pemanggilan opsional untuk `--runtime-report`;
  jika tidak diberikan, UUID akan dihasilkan. Menerima 1–128 huruf ASCII, angka, `-`, `_`, atau `.`.

Laporan runtime mengidentifikasi byte sumber yang dikirimkan dan sumber yang disiapkan CLI
secara terpisah. Untuk `-e`, sumber yang dikirimkan adalah pernyataan `print` yang dihasilkan.
Penolakan kompilator menyebabkan hasil pengamatan tidak tersedia; penghentian paksa proses dapat
meninggalkan laporan yang tidak lengkap. Konsumen harus memeriksa skema, identitas eksekusi, dan hash
sumber sebelum menggunakannya. Lihat [Pengamatan runtime Studio](../tooling/studio.md#inspect-runtime-diagnostics)
untuk batas penangkapan dan navigasi sumber. Pengamatan runtime tidak membuktikan
keamanan memori untuk jalur yang tidak dieksekusi.

### `verum check [PATH]` {#verum-check-path}

Pemeriksaan tipe saja.

Flag:
- `--workspace` — memeriksa setiap anggota ruang kerja.
- `--parse-only` — berhenti secara eksplisit setelah pemeriksaan sintaks.
- `--script` — mengizinkan pernyataan tingkat atas pada berkas entri yang dipilih; tidak dapat
  digunakan untuk proyek atau bersama `--workspace`.

Pemeriksaan biasa melakukan analisis tipe. Komentar pelari uji seperti `@skip`,
`@test: parser`, atau `@expect` tidak mengubah pemeriksaan kompilator.

Pemeriksaan proyek yang bersih (`0` galat) disimpan dalam singgahan di disk pada
`target/.verum-check-cache/v1.bin` (`CheckCache`), dengan kunci sidik jari proyek BLAKE3
yang mencakup identitas biner kompilator, identitas dan penimpaan stdlib yang diselesaikan,
opsi target/cfg/verify/bahasa, byte manifes, serta setiap
`(module_path, physical_path, content_blake3)` yang diurutkan di seluruh proyek dan cog
dependensi jalur lokal. Eksekusi yang gagal tidak pernah disinggahkan; eksekusi bersih dengan peringatan memutar ulang
diagnostik terserialisasi yang persis sama pada temuan singgahan hangat. Atur `VERUM_NO_CHECK_CACHE=1` untuk melewati
singgahan.

### `verum test` {#verum-test}

Menemukan fungsi `@test`, `@property`, dan `@test_case` di `tests/` dan `core-tests/`
dan menjalankannya terhadap arsip pustaka standar terkompilasi awal yang tertanam
dalam biner (`runtime.vbca` dan `runtime.core_metadata`), tanpa memerlukan direktori sumber `core/`
yang berdekatan. Tingkat eksekusi dikendalikan oleh `--interp` / `--aot` (bawaan:
AOT; uji properti selalu dirutekan melalui interpreter apa pun pilihannya
— lihat **[Perkakas → Pengujian properti](/id/docs/tooling/property-testing)**).

Hanya paket bernama `core` dalam direktori `core/` yang berisi `mod.vr` yang juga mencari di `../core-tests/`.

Penyaringan:
- `--filter <STR>` — pencocokan substring pada nama pengujian.
- `--exact` — mensyaratkan kecocokan penuh alih-alih substring.
- `--skip <PATTERN>` — mengecualikan pengujian yang namanya mengandung `PATTERN`; dapat diulang.
- `--include-ignored` — menjalankan semua pengujian, termasuk yang diberi `@ignore`.
- `--ignored` — HANYA menjalankan pengujian yang diberi `@ignore`.
- `--list` — mencetak pengujian yang ditemukan lalu keluar tanpa menjalankan.

Tingkat:
- `--interp` — interpreter Tingkat 0. Jika beberapa berkas pengujian dipilih, Verum biasanya memulai proses terpisah untuk setiap berkas.
- `--aot` — biner natif Tingkat 1 per pengujian (bawaan).
- `--tier interpret|aot` — sama, bentuk panjang.

Runtime:
- `--release`.
- `--nocapture` — tidak menyembunyikan stdout/stderr.
- `--test-threads <N>` — Eksekusi `--interp` dan `--aot` dengan direktori status yang sama berbagi dua slot pekerja. Gunakan `--test-threads 1` untuk menjalankan rangkaian pengujian secara berurutan.
- `--coverage` — mengaktifkan instrumentasi cakupan penghitung entri per fungsi pada biner uji AOT (tanpa ekspor profil eksternal).

Keluaran:
- `--format pretty|terse|json|junit|tap|sarif` (bawaan `pretty`).
  `json` berbentuk NDJSON (satu peristiwa per pengujian ditambah ringkasan). `junit`, `tap`,
  dan `sarif` menghilangkan pembuka dan memancarkan satu dokumen tunggal yang dapat diurai
  untuk ingesti CI.

### `verum bench` {#verum-bench}

Menemukan fungsi `@bench` dan mengukur pewaktuan per fungsi menggunakan
pengambilan sampel berbasis anggaran waktu (konvensi Criterion).

Penyaringan:
- `--filter <STR>`.

Tingkat:
- `--interp` / `--aot` / `--tier interpret|aot` — bawaan AOT.
  Interpreter berjalan dalam proses (tidak perlu `fn main()`); AOT menyintesis
  satu biner penggerak per fungsi `@bench`.

Pengambilan sampel:
- `--warm-up-time <SECS>` (bawaan `3.0`).
- `--measurement-time <SECS>` (bawaan `5.0`).
- `--min-samples <N>` (bawaan `10`).
- `--max-samples <N>` (bawaan `100`).
- `--sample-size <N>` — jumlah iterasi tetap (menimpa anggaran waktu).

Keluaran:
- `--format table|json|csv|markdown` (bawaan `table`).
  Statistik yang dilaporkan: median, rata-rata, simpangan baku (stddev), MAD, bootstrap 95 % CI,
  jumlah pencilan Tukey 1.5×IQR.

Garis dasar (baseline):
- `--save-baseline <NAME>` → `target/bench/<NAME>.json`.
- `--baseline <NAME>` — membandingkan eksekusi saat ini terhadap garis dasar yang tersimpan.
- `--noise-threshold <PCT>` (bawaan `2.0`) — persentase di bawah mana
  regresi diklasifikasikan sebagai derau (noise).

### `verum fmt` {#verum-fmt}

Flag:
- `--check` — galat jika belum terformat (mode CI).
- `--stdin` — membaca sumber dari masukan standar dan menulis keluaran terformat ke stdout.
- `--stdin-filename <PATH>` — nama berkas yang digunakan untuk diagnostik saat membaca dari `--stdin`.
- `--threads <N>` — jumlah utas worker untuk pemformatan multi-berkas.
- `--on-parse-error <MODE>` — perilaku saat berkas gagal diurai (`fallback`, `skip`, atau `error`; bawaan `fallback`).
- `--verbose`.

### `verum lint` {#verum-lint}

Rangkaian analisis statis Verum. Dapat dikonfigurasi melalui blok `[lint]`
di `verum.toml`; lihat **[Referensi → Konfigurasi lint](/id/docs/reference/lint-configuration)**
untuk skema lengkapnya (tingkat keparahan per aturan, profil, penimpaan per berkas,
pelapisan arsitektur, konvensi penamaan, ditambah blok kebijakan penyempurnaan /
kapabilitas / konteks / tingkat CBGR / verifikasi yang unik
bagi Verum).

Flag (memperluas `--fix` / `--deny-warnings` yang sudah ada):

- `--fix` — menerapkan perbaikan otomatis jika tersedia.
- `--deny-warnings` — setiap peringatan menjadi galat (gerbang CI).
- `--profile <NAME>` — menerapkan `[lint.profiles.<NAME>]`. Dapat dipilih
  juga melalui variabel lingkungan `VERUM_LINT_PROFILE`.
- `--explain <RULE>` — mencetak dokumentasi aturan, contoh
  pelanggaran, dan perbaikan yang direkomendasikan.
- `--open` — membuka halaman dokumentasi daring aturan tersebut di peramban
  sistem (memerlukan `--explain <RULE>`).
- `--inspect` — memeriksa sumber ruang kerja tersimpan dan memancarkan laporan
  JSON terikat-revisi beserta suntingan yang ditinjau (saling eksklusif dengan flag lint standar).
- `--list-rules` — setiap aturan yang dikenal beserta kategori dan tingkat keparahan
  bawaannya.
- `--validate-config` — hanya menjalankan validator pemuat konfigurasi;
  keluar 0 / bukan nol. Gunakan dalam hook pra-komit.
- `--since <GIT_REF>` — hanya memeriksa berkas yang berubah sejak ref tersebut
  (`HEAD~1`, `origin/main`, `abc123`, …).
- `--severity <LEVEL>` — melaporkan pada tingkat ini atau lebih tinggi
  (`error | warn | info | hint`).
- `--format <FMT>` — `pretty` (bawaan) | `human` | `json` | `sarif` |
  `github-actions` (`gha`) | `tap`.
- `--watch` — memeriksa ulang saat ada perubahan berkas. Pemindaian awal berjalan, lalu
  pemantau melakukan debounce peristiwa FS (300 ms) dan menjalankan ulang
  pipeline. Baris spanduk (`Watching for changes`, `change detected`)
  dikirim ke stderr.
- `--watch-clear` — seperti `--watch` tetapi membersihkan layar sebelum
  setiap eksekusi ulang (ANSI `2J` + kursor ke awal).
- `--threads <N>` — jumlah pekerja rayon untuk fase per berkas.
  `0` = sekuensial (bantuan debugging). Bawaan adalah jumlah CPU logis.
- `--no-cache` — melewati singgahan intisari per berkas untuk eksekusi ini
  (juga `VERUM_LINT_NO_CACHE=1`).
- `--clean-cache` — menghapus `target/lint-cache/` dan keluar. Idempoten.
- `--baseline <FILE>` — membaca set penekanan yang telah direkam sebelumnya; masalah aktif
  yang cocok dengan suatu entri akan dibisukan (disertai baris jumlah).
- `--write-baseline` — mengambil cuplikan set masalah eksekusi saat ini ke
  `.verum/lint-baseline.json` (atau jalur yang diberikan melalui `--baseline`)
  dan keluar 0 terlepas dari jumlah masalah.
- `--no-baseline` — menonaktifkan jalur pembacaan garis dasar meskipun berkas
  jalur bawaan tersedia.
- `--max-warnings <N>` — menggagalkan eksekusi jika peringatan melebihi `N`
  (menggantikan `--deny-warnings` bila keduanya diatur; `N=0`
  identik dengan `--deny-warnings`).
- `--new-only-since <GIT_REF>` — seperti `--since`, tetapi selain itu
  menyaring masalah yang juga sudah ada pada `<GIT_REF>` —
  hanya memunculkan masalah yang diperkenalkan oleh cabang saat ini (saling
  eksklusif dengan `--since`).
- `--list-groups` — mencantumkan setiap grup lint (`verum::correctness`,
  `verum::strict`, `verum::pedantic`, `verum::nursery`,
  `verum::deprecated`) dan aturan yang dikandungnya.

Penimpaan tingkat keparahan per-aturan untuk `verum lint` dikonfigurasi di
`[lint.severity]` pada `verum.toml` atau dengan atribut sumber `@allow` /
`@warn` / `@deny`; flag `-D` / `-W` / `-A` / `-F` berlaku untuk lint
kompiler `verum build` alih-alih `verum lint`.

#### Pengurutan keluaran dengan `--format json` {#output-ordering-with-format-json}

Ketika `--format json` aktif DAN tidak ada satu pun dari `--baseline` /
`--write-baseline` / `--fix` yang diatur, `verum lint` berjalan dalam
**mode streaming**: diagnostik tiap berkas langsung dikirim ke stdout
segera setelah fase per berkas tersebut selesai. Urutannya bersifat
non-deterministik (penyelesaian utas pekerja). Identitas stabil-skema
adalah `(rule, file, line, column)`; konsumen yang membutuhkan daftar
terurut dapat mengurutkan pascaproses berdasarkan kunci tersebut. Format lain (pretty /
human / sarif / tap / gha) dan jalur baseline / fix melakukan penyanggaan
ke satu blok tunggal dalam urutan terurut yang ada.

### `verum doc` {#verum-doc}

Jalankan perintah dari direktori akar proyek. Pembuat dokumentasi membaca ikhtisar modul dari `//!` dan deskripsi dari `///` atau `@doc` di `src/**/*.vr`. Berkas `.md` terpisah tidak diproses.

- `--format <html|markdown|md|json>` — Indeks API publik dan halaman modul disimpan di `target/doc`. Nama bawaan indeks adalah `index.html`, kedua opsi Markdown menghasilkan `index.md`, sedangkan JSON menghasilkan `index.json`.
- `--document-private-items` — Menyertakan deklarasi privat dan menyimpan hasil terpisah di `target/doc-private`. Publikasikan hanya direktori API publik.
- `--open` — Membuka indeks setelah dokumentasi berhasil dibuat.
- `--no-deps` — Membatasi ekspor pada proyek saat ini, sesuai perilaku bawaan.

Masalah dokumentasi menghasilkan pesan diagnostik. Jika penguraian kode sumber gagal, halaman yang belum lengkap tetap tersimpan (`"partial": true` di JSON) dan perintah mengembalikan kode keluar selain nol. Pembuat dokumentasi tidak memeriksa tipe atau menjalankan contoh. Anotasi verifikasi mencatat pemeriksaan yang diminta. Hasil pembuktian perlu diperoleh secara terpisah.

### `verum doc-render` {#verum-doc-render}

Generator dokumentasi auto-paper — merender korpus dokumen `.vr`
yang saling merujuk silang (teorema, sitasi) menjadi satu artefak tunggal
yang siap terbit. Subperintah:

- `render` — merender korpus sebagai satu dokumen tunggal.
- `graph` — mengekspor graf sitasi (pengutip → yang dikutip).
- `check-refs` — mengaudit rujukan silang yang rusak dan **keluar bukan nol** jika ada
  sitasi menggantung (ramah CI).

Flag umum: `--verbose` / `--quiet`, `--color <auto|always|never>`.

### `verum clean` {#verum-clean}

Flag:
- `--all` — menghapus singgahan juga, bukan hanya `target/`.

### `verum watch [COMMAND]` {#verum-watch-command}

Memantau perubahan sumber dan membangun ulang proyek (`build`, `test`, `run`) atau
menjalankan ulang skrip `.vr` mandiri. `COMMAND` bawaan adalah `build`. Argumen
setelah `--` diteruskan ke skrip yang dipantau.

Flag:
- `--clear` — membersihkan terminal sebelum setiap eksekusi.
- `--aot` — mengompilasi dan menjalankan skrip yang dipantau dengan AOT Tingkat 1 alih-alih interpreter.

## Verifikasi {#verification}

### `verum verify [FILE]` {#verum-verify-file}

Menjalankan pipeline verifikasi formal pada berkas yang diberikan (atau seluruh
proyek, jika `FILE` dihilangkan). Lihat juga
**[Verifikasi → Alur kerja CLI](/id/docs/verification/cli-workflow)**.

**Strategi**:
- `--mode <strategy>` / `-m <strategy>` — `runtime | proof | thorough |
  certified | compare | cubical | dependent`. **Bawaan `proof`**.
  (`runtime` hanya menjalankan pemeriksaan waktu jalan; `thorough` menegakkan
  invarian perulangan dan ukuran terminasi; `certified` memeriksa ulang
  pembentukan kernel-bukti sebelum SMT; `compare` membandingkan biaya waktu
  jalan vs pembuktian; `cubical` dan `dependent` mengaktifkan pipeline taktik
  khusus.)
- `--solver <auto|portfolio|capability>` — bawaan `auto`.
  Memilih mode pengiriman verifikasi (`auto`, `portfolio` paralel, atau
  perutean `capability`). Nilai yang tidak dikenal menghasilkan galat beserta daftar nilai yang diterima.
- `--timeout <SECONDS>` — batas waktu dasar solver (bawaan `120`).
  Pengali khusus strategi berlaku: `fast 0.3×`, `thorough 2×`,
  `certified 3×`, `synthesize 5×`.
- `--smt-proof-preference <FORMAT>` — format sertifikat bukti pilihan ketika
  strategi `Certified` mengekspor jejak bukti (`verum-native | canonical |
  alethe`). Bawaan `verum-native`. Hanya memengaruhi ekspor sertifikat; tidak
  mengubah mesin internal mana yang menyelesaikan suatu kewajiban.

**Cakupan**:
- `--function <NAME>` — memverifikasi satu fungsi saja.
- `--diff <GIT_REF>` — memverifikasi hanya fungsi yang sumbernya telah berubah
  sejak ref yang diberikan (`HEAD~1`, `main`, `origin/main`, `abc123`, …).
  Ideal untuk CI: `verum verify --diff origin/main`.
- `--verify-profile <NAME>` — menerapkan profil bernama `[verify.profiles.<NAME>]`
  dari `verum.toml`. Flag CLI tetap menang atas profil; profil
  menang atas blok `[verify]` tingkat atas.

**Anggaran & singgahan**:
- `--budget <DURATION>` — menetapkan anggaran waktu proyek (`120s`, `2m`, `1h`, atau jumlah detik). Bersama `FILE`, CLI memberi peringatan dan mengabaikan anggaran tersebut.
- `--cache` — mengisi dan membaca singgahan bukti di disk (bawaan pada
  `.verum/verify-cache`).
- `--closure-cache` — mengaktifkan singgahan verifikasi inkremental hash-penutupan
  per teorema (akar bawaan `target/.verum_cache/closure-hashes/`).
- `--closure-cache-root <PATH>` — menimpa direktori akar singgahan penutupan
  (menyiratkan `--closure-cache`).
- `--distributed-cache <URL>` — mengumumkan singgahan bersama, mis.
  `s3://bucket/path` atau `redis://host/`. Dialirkan untuk penggunaan ulang bukti CI
  antar eksekusi.
- `--ladder` — merutekan kewajiban `@verify(strategy)` melalui pengirim tangga
  verifikasi bertipe dan memancarkan putusan per teorema (`Closed`,
  `Open`, `DispatchPending`, `Timeout`).
  Teorema yang tertunda dihitung sekali dalam `pending_strict` jika ada strategi yang dideklarasikan sebagai `thorough` atau `certified`. Dalam `totals`, `dispatch_pending` mencakup `pending_strict`. Jika `hard_failures` positif, kode keluar bernilai `105`. `hard_failures = open + timeout + pending_strict`.
- `--ladder-format <plain|json>` — format keluaran untuk `--ladder` (bawaan `plain`).

**Pembuatan profil (profiling)**:
- `--profile` — menampilkan berapa banyak waktu yang dihabiskan masing-masing untuk analisis, persiapan bukti, dan verifikasi.
- `--profile-obligation` — mengaktifkan `--profile` dan mencantumkan hingga sepuluh pemeriksaan paling lambat, termasuk upaya yang gagal.
- `--export <PATH>` — mengaktifkan `--profile` dan menyimpan laporan JSON. Untuk satu berkas, gunakan `verum verify src/main.vr --export report.json`.
  Laporan proyek mencatat hasil setiap berkas dalam `files[].status`. Strategi pembuktian tercantum dalam `mode`. Jika `mode` bernilai `compare`, strategi tercantum dalam `comparison_strategy`. Saat memeriksa proyek dengan `--mode runtime` tanpa perbandingan, CLI menghasilkan teks biasa dan mengabaikan `--budget` dan `--export`.
  Untuk suatu teorema, baca `status` sebelum menggunakan `counterexample`. `timeout` berarti anggaran waktu habis, `interrupted` berarti solver dihentikan, dan `inconclusive` berarti pemeriksaan tidak dapat memutuskan tujuan. Jika `failed` tidak memiliki contoh penyangkal, baca `diagnostic` untuk melihat mengapa bukti tetap terbuka. Hanya model yang dilaporkan yang memberikan input untuk diperiksa.

**Debugging**:
- `--dump-smt <DIR>` — membuang setiap kueri SMT-LIB yang dihasilkan, satu berkas per
  kewajiban (`<function>-<idx>.smt2`). Pemverifikasi tetap berjalan; pembuangan ini adalah
  efek samping. Putar ulang kueri yang dibuang dengan `--check-smt-formula`.
- `--check-smt-formula <SMT_FILE>` — melewati pemverifikasi, mengirimkan berkas
  SMT-LIB 2 mentah ke solver yang dikonfigurasi dan mencetak
  `sat | unsat | unknown`. Tidak kompatibel dengan argumen posisional `FILE`.
- `--solver-protocol` — mencatat setiap pengiriman/penerimaan solver ke stderr (berawalan
  `[→]` / `[←]`). Berguna untuk mendiagnosis keanehan lintas-solver.
- `--show-cost` — mencetak model biaya kewajiban SMT.
- Untuk proyek, `--compare-modes` membandingkan verifikasi bukti dengan pemeriksaan saja.

**Interaktif / integrasi**:
- `--interactive` — menelusuri kewajiban satu per satu.
- `--interactive-tactic` — REPL taktik bergaya Ltac2, mencetak tujuan +
  menerima taktik satu baris setiap kali.
- `--lsp-mode` — memancarkan diagnostik sebagai LSP `Diagnostic` JSON berbatas baris baru
  pada stdout (menekan laporan manusia). Untuk integrasi IDE
  yang menyalurkan `verum verify` melalui JSON-RPC.

### `verum analyze` {#verum-analyze}

Menjalankan rangkaian analisis statis.

Flag:
- `--escape` — analisis pelolosan CBGR.
- `--context` — analisis konteks kapabilitas.
- `--refinement` — analisis tipe penyempurnaan.
- `--all` — menjalankan semuanya.

### `verum audit` {#verum-audit}

Auditor batas kepercayaan multi-modal — satu perintah, banyak audit
ortogonal yang digerbang oleh flag eksplisit. Mode bawaan (tanpa flag) menjalankan
**imbauan dependensi** + **audit coord per teorema**.

Flag (mode audit spesifik; pilih satu):
- `--framework-axioms` — mencacah setiap penanda `@framework(name, "citation")`
  yang dikelompokkan menurut kerangka kerja. Keluar bukan nol pada penanda yang salah format.
- `--kernel-rules` — mencetak 38 aturan inferensi kernel yang diimplementasikan
  oleh `verum_kernel` (enumerasi TCB bagi auditor: 9 Struktural,
  6 Kubikal, 4 Penyempurnaan, 3 Kuosien, 3 Induktif, 2 SMT/Aksioma,
  11 Diakrisis).
- `--kernel-recheck` / `--kernel-soundness` / `--trust-extension-report` —
  memeriksa ulang artefak bukti, meninjau cakupan keabsahan kernel, dan melaporkan
  ekstensi kepercayaan yang terdaftar.
- `--external-prover-replay [--backend <BACKEND>] [--strict]` — memutar ulang
  artefak yang diekspor terhadap pembukti eksternal yang dikonfigurasi.
- `--differential-lean-checker` / `--differential-kernel` / `--differential-kernel-fuzz` —
  membandingkan putusan sertifikat di berbagai implementasi pemeriksa independen.
- `--codegen-attestation` / `--reflection-tower` / `--arch-discharges` / `--bridge-discharge` / `--bundle` —
  memeriksa atestasi pass codegen, tingkat menara refleksi, pelepasan arsitektural
  ATS-V, pelepasan jembatan lintas-kerangka kerja, atau memancarkan bundel audit gabungan.
- `--dependent-theorems <AXIOM>` — mencantumkan setiap teorema yang bukti transitifnya
  bergantung pada `<AXIOM>`.
- `--epsilon` — setiap penanda `@enact(epsilon = …)` yang dikelompokkan menurut
  primitif-ε (dual terhadap `--framework-axioms`).
- `--coord` — koordinat MSFS `(Framework, ν, τ)` per teorema
  (aktif bawaan; `--no-coord` menonaktifkan lintasan coord bawaan pada `audit` polos).
- `--accessibility` — penanda `@enact` / `EpsilonOf` tanpa
  anotasi `@accessibility(λ)` (pemeriksaan penutupan Diakrisis Axi-4).
- `--hygiene` — pemeriksaan imbauan yang memunculkan setiap bentuk permukaan
  swarujuk yang dikenali.
- `--hygiene-strict` — penegakan ketat yang menelusuri setiap badan fungsi bebas
  tingkat atas untuk `self` mentah; fungsi non-metode tidak sah mengikat
  `self`. Keluar bukan nol pada pelanggaran `E_HYGIENE_UNFACTORED_SELF`.
- `--owl2-classify` — audit klasifikasi OWL 2 (penutupan subkelas +
  pelanggaran siklus / ketakterpisahan).
- `--framework-conflicts` — pasangan kerangka kerja yang diketahui tidak kompatibel
  (uip ⊥ univalence dll.) — keluar bukan nol pada konflik apa pun.
- `--round-trip` — status bolak-balik 108.T per teorema
  (Decidable / SemiDecidable / Undecidable).
- `--coherent` — status korespondensi α-cert ⟺ ε-cert `@verify(coherent*)`
  per teorema.
- `--proof-honesty` — [inventaris badan bukti](../verification/proof-honesty.md).
  Melaporkan bentuk deklarasi, target aplikasi tunggal, dan diagnostik berkas.
  Gunakan `--format json` untuk laporan yang dapat dibaca mesin. Perintah ini keluar
  dengan galat jika penguraian atau pemeriksaan sumber menolak suatu berkas.
- `--framework-soundness` — klasifikasi K-FwAx per aksioma
  (`sound` / `trivial-placeholder`). Mencerminkan gerbang sisi-kernel
  `SubsingletonRegime.ClosedPropositionOnly` pada waktu audit.
- `--coord-consistency` — invarian supremum (Fw, ν, τ) per teorema
  (`consistent` / `verify-lift` / `missing-framework`).
  Mencerminkan pemeriksaan sisi-kernel `check_coord_cite` pada waktu audit dan keluar
  bukan nol pada pelanggaran `missing-framework` apa pun.

Flag umum:
- `--details` — detail lengkap per imbauan.
- `--direct-only` — melewati dependensi transitif.
- `--no-coord` — menonaktifkan audit coord per teorema yang aktif secara bawaan.
- `--format <plain|json>` — bawaan `plain`. `json` adalah keluaran ber-skema stabil
  untuk penegakan CI (mis. menggagalkan build jika sebuah PR menambahkan dependensi
  aksioma kerangka kerja baru).

Setiap mode audit memancarkan salah satu dari:
`audit-reports/{coord,accessibility,framework-footprint,coherent,round-trip,framework-soundness,coord-consistency,proof-honesty}.json`
ketika dipanggil dengan `--format json`.

Untuk detail mengenai audit individual:
- [Audit kejujuran bukti](/id/docs/verification/proof-honesty)
- [Konsistensi coord + keabsahan kerangka kerja](/id/docs/verification/coord-consistency-audit)
- [Koordinat MSFS](/id/docs/verification/msfs-coord)

### `verum smt-info` {#verum-smt-info}

Mendiagnosis rantai alat verifikasi — backend yang ditautkan, matriks kapabilitas
lanjutan (interpolasi, sintesis, abduksi), serta aktivasi fitur yang
disarankan. Tidak menyentuh kode pengguna.

Flag: `--json`.

### `verum smt-stats` {#verum-smt-stats}

Membaca statistik perutean dari sesi verifikasi terbaru.

Flag:
- `--json`.
- `--reset` — menghapus statistik setelah mencetak.

## Perkakas pembuktian {#proof-tooling}

Perintah jalur pembuktian beroperasi pada sertifikat yang dapat diperiksa kernel
(`.vproof`), skrip taktik, dan singgahan verifikasi. Semuanya menerima
flag global `--verbose` / `--quiet` / `--color <auto|always|never>`,
yang dihilangkan dari daftar per perintah di bawah ini.

### `verum elaborate-proof <FILE>` {#verum-elaborate-proof}

Mengelaborasi teorema dari berkas sumber `.vr` menjadi sertifikat `.vproof`
yang dapat diperiksa kernel.

Flag:
- `--output-dir <DIR>` — direktori keluaran untuk berkas `.vproof` yang dipancarkan
  (bawaan: `<source-dir>/elaborated/`).
- `--allow-empty` — keluar 0 bahkan ketika nol sertifikat dihasilkan
  (semua teorema dilewati). Tanpa flag ini, eksekusi yang melewati semuanya adalah
  galat: keberhasilan kosong tidak dapat dibedakan dari gerbang yang tidak terhubung,
  dan terbaca sebagai lolos di CI.

### `verum check-proof <FILE>` {#verum-check-proof}

Memverifikasi ulang sertifikat bukti `.vproof` melalui kernel.

Flag:
- `--meta-mode` — pemeriksaan ulang pengangkatan semesta (universe-lift): menjalankan ulang kernel dengan setiap
  `Universe(n)` ditafsirkan sebagai `Universe(n + 1)`, yaitu bukti
  diputar ulang pada semesta yang lebih kuat secara ketat. Sertifikat tertutup harus
  diterima pada pengangkatan 0 jika dan hanya jika diterima pada pengangkatan yang lebih tinggi
  (kumulativitas semesta); ketidakcocokan menunjukkan bug implementasi
  pergeseran atau ketergantungan identitas semesta yang tidak sah
  dalam struktur bukti. Berguna sebagai pemeriksaan kewarasan sebelum menerbitkan.
- `--meta-lift <LIFT>` — tingkat pengangkatan eksplisit (`--meta-mode` adalah
  `--meta-lift 1`; `--meta-lift 0` identik dengan eksekusi bawaan).

### `verum proof-draft --theorem <THEOREM> --goal <GOAL>` {#verum-proof-draft-theorem-goal}

Menyusun saran kewajiban pembuktian untuk tujuan yang sedang difokuskan.

Flag:
- `--theorem <THEOREM>` — nama teorema (digunakan untuk pelabelan diagnostik
  dan atribusi riwayat).
- `--goal <GOAL>` — representasi proposisi dari tujuan yang difokuskan; salurkan melalui
  stdin dengan `--goal -` untuk tujuan multi-baris.
- `--lemma <NAME:::SIGNATURE>` — sebuah lema dalam cakupan (dapat diulang).
- `--max <MAX>` — jumlah saran maksimum (bawaan 5).
- `--format <plain|json>`.

### `verum proof-repair --kind <KIND>` {#verum-proof-repair-kind}

Menyarankan perbaikan untuk bukti yang gagal, dikelompokkan berdasarkan jenis kegagalan.

Flag:
- `--kind <KIND>` — tag jenis kegagalan.
- `--field <KEY=VALUE>` — kolom terstruktur per jenis (dapat diulang);
  kunci yang diperlukan berbeda per jenis, dan kunci wajib yang hilang muncul
  sebagai galat `InvalidArgument` yang menyebutkan nama kunci tersebut.
- `--max <MAX>` (bawaan 5), `--format <plain|json>`.

### `verum proof-repl <COMMAND>` {#verum-proof-repl}

REPL pembuktian langsung dengan umpan balik taktik langkah demi langkah. Subperintah:

- `batch` — menjalankan perintah REPL secara non-interaktif, dari sebuah berkas
  (`--commands`) dan/atau flag `--cmd` berulang, digabungkan sesuai urutan CLI.
- `tree` — menerapkan rangkaian taktik dan memancarkan pohon bukti yang dihasilkan
  sebagai Graphviz DOT (cocok untuk `dot -Tsvg`); keluar bukan nol pada
  penolakan kernel apa pun.

### `verum tactic <COMMAND>` {#verum-tactic}

Antarmuka katalog kombinator taktik. Subperintah:

- `list` — setiap kombinator dalam katalog kanonik beserta ringkasan
  semantik satu baris.
- `explain` — dokumentasi terstruktur lengkap untuk satu kombinator.
- `laws` — inventaris hukum aljabar kanonik.

### `verum llm-tactic <COMMAND>` {#verum-llm-tactic}

Pengusul taktik LLM fail-closed bergaya LCF — usulan hanya pernah
diterima melalui pemeriksaan kernel, tidak pernah dipercaya secara langsung. Subperintah:
`propose`, `audit-trail`, `models`.

### `verum cert-replay <COMMAND>` {#verum-cert-replay}

Inspeksi sertifikat SMT dan laporan adaptor. Inspeksi struktural bukanlah
pemutaran ulang bukti logis; lihat [perilaku yang didukung](/id/docs/tooling/cert-replay).
Subperintah: `replay`, `cross-check`, `formats`, `backends`.

### `verum cache-closure <COMMAND>` {#verum-cache-closure}

Singgahan verifikasi inkremental hash-penutupan. Subperintah:

- `stat` — statistik ringkasan: jumlah entri, ukuran, rasio temuan.
- `list` — setiap nama teorema yang disinggahkan.
- `get` — satu rekaman (sidik jari + putusan).
- `clear` — menghapus setiap entri singgahan (idempoten).
- `decide` — menguji singgahan: melaporkan Skip / Recheck untuk sidik jari
  yang diberikan.

### `verum cubical <COMMAND>` {#verum-cubical}

Katalog primitif Kubikal / HoTT. Subperintah:

- `primitives` — setiap primitif dengan ringkasan semantik satu baris;
  `--category` menyaring ke salah satu dari `identity` / `path_ops` / `induction`
  / `transport` / `composition` / `glue` / `universe`.
- `explain` — dokumentasi terstruktur lengkap untuk satu primitif.
- `rules` — setiap aturan komputasi / reduksi.
- `face` — mengurai + memvalidasi rumus wajah (mis. `i = 0 ∧ j = 1`).

## Pembuatan profil {#profiling}

### `verum profile [FILE]` {#verum-profile-file}

Memeriksa berkas sumber atau cog saat ini dan melaporkan pekerjaan yang dilakukan oleh kompilator.
Tanpa flag bagian, perintah ini menyertakan semua bagian yang tersedia.

| Opsi | Bukti dalam laporan |
| --- | --- |
| `--cpu`, `--compilation` | Waktu dinding (wall-clock) yang berlalu untuk pemeriksaan dan masing-masing fase kompilator yang mencatat pewaktuan. |
| `--memory` | Tingkat referensi yang dicatat oleh kompilator dan estimasi biaya CBGR per fungsi dari sumber. Laporan JSON menyertakan asumsi model. |
| `--cache` | Jumlah entri yang disimpan dalam singgahan analisis CBGR kompilator. |
| `--all` | Ketiga bagian dari satu kali pemeriksaan. |
| `--functions a,b` | Menyaring estimasi fungsi menurut nama polos atau berkualifikasi persis. Pewaktuan kompilator dan hitungan tingkat mencakup pemeriksaan penuh. |
| `--hot-threshold PCT`, `--suggest` | Menandai fungsi yang overhead CBGR termodelkannya mencapai ambang batas. Bawaannya adalah lima persen. |
| `--precision us`, `--precision ns` | Menampilkan waktu berlalu dalam mikrodetik atau nanodetik. |
| `--json`, `-o PATH` | Memancarkan satu dokumen JSON ke stdout atau menulis laporan ke berkas yang ditentukan. Kedua opsi dapat digabungkan. |

Mode proyek memeriksa impor dan dependensi terpasang sebagai bagian dari pemeriksaan proyek biasa. Galat pemeriksaan menyebabkan keluar dengan status gagal. Gunakan tolok ukur (`verum bench`) untuk mengukur eksekusi program.

## Dokumentasi & diagnostik {#documentation-diagnostics}

### `verum explain <code>` {#verum-explain}

Mencetak penjelasan terperinci untuk kode galat (mis. `E0312`, atau
`0312` tanpa awalan).

Flag: `--no-color`.

### `verum info` {#verum-info}

Informasi kompilator.

Flag:
- `--features` — fitur build yang diaktifkan.
- `--llvm` — versi / fitur LLVM.
- `--all`.

### `verum diagnose` {#verum-diagnose}

Memeriksa dan mengekspor laporan kerusakan (crash report) yang ditangkap oleh pelapor
kerusakan `verum` (panic + sinyal fatal, disimpan di bawah
`~/.verum/crashes/`). Lihat
**[Perkakas → Diagnostik kerusakan](/id/docs/tooling/diagnostics)** untuk
format lengkap, kebijakan penyuntingan (redaction), dan aturan retensi.

Semua subperintah membaca dari `~/.verum/crashes/` kecuali jika
`VERUM_HOME` menimpanya.

#### `verum diagnose list` {#verum-diagnose-list}

Mencantumkan laporan terbaru, mulai dari yang paling baru.

Flag:
- `--limit <N>` (bawaan 20) — membatasi jumlah entri yang ditampilkan.

#### `verum diagnose show [REPORT]` {#verum-diagnose-show-report}

Mencetak satu laporan ke stdout. Bawaannya adalah laporan terbaru.

Flag:
- `REPORT` — jalur ke berkas `.log` atau `.json`.
- `--json` — mencetak bentuk terstruktur alih-alih log manusia.
- `--scrub-paths` — mengganti `$HOME` dengan `~` dan nama pengguna
  saat ini dengan `<user>` pada keluaran yang dicetak. Laporan di disk
  tidak diubah.

#### `verum diagnose bundle` {#verum-diagnose-bundle}

Memaketkan laporan terbaru (pasangan `.log` + `.json`) menjadi satu berkas
`.tar.gz` yang siap dilampirkan ke isu.

Flag:
- `-o, --output <path>` (bawaan `./verum-crash-bundle-<ts>.tar.gz`).
- `--recent <N>` (bawaan 5).
- `--scrub-paths` — membersihkan jalur sensitif pada setiap berkas yang dimasukkan ke arsip.
  Berkas asli di `~/.verum/crashes/` tidak disentuh.

#### `verum diagnose submit` {#verum-diagnose-submit}

Membuka isu GitHub baru beserta laporan terbaru melalui CLI `gh`.
Jalur selalu dibersihkan sebelum diunggah; jalur bundel
dicetak agar pengguna dapat melampirkannya secara manual (CLI `gh` tidak
menerima lampiran pada saat pembuatan isu).

Flag:
- `--repo <owner/name>` (bawaan `verum-lang/verum`).
- `--recent <N>` (bawaan 3).
- `--dry-run` — mencetak perintah `gh` tanpa menjalankannya.

Memerlukan `gh auth login`. Keluar dengan galat yang jelas jika `gh` tidak
terpasang.

#### `verum diagnose env` {#verum-diagnose-env}

Mencetak cuplikan lingkungan build/host yang ditangkap pelapor pada
saat pemasangan — versi `verum`, SHA git, profil build, target
triple, `rustc --version`, OS, arsitektur, dan jumlah inti CPU.

Flag: `--json`.

#### `verum diagnose clean` {#verum-diagnose-clean}

Menghapus setiap laporan di direktori kerusakan.

Flag:
- `--yes` — melewati konfirmasi.

## Layanan {#services}

### `verum lsp` {#verum-lsp}

Server bahasa (language server).

Flag:
- `--transport <stdio|socket>` (bawaan `stdio`).
- `--port <N>` (wajib untuk `socket`).
- Penimpaan fitur bahasa.

Klien dapat menyetel `initializationOptions.verumStdlibSource` ke `true`. Jika SDK berisi sumber yang sesuai dan server mengumumkan `capabilities.experimental.verumStdlibSource`, navigasi ke definisi dan pratinjau Peek dapat membuka dokumen `verum-stdlib://<id>/core/…` yang hanya bisa dibaca. Untuk mengambil teks lewat `verum/stdlibSource`, gunakan URI persis seperti yang dikembalikan server.

### `verum dap` {#verum-dap}

Adaptor debug (debug adapter).

Flag: berbentuk sama dengan `lsp`.

## Interaktif {#interactive}

### `verum repl` {#verum-repl}

Flag:
- `--preload <file>`.
- `--skip-verify`.

### `verum studio [WORKSPACE]` (alias `verum playground`) {#verum-studio-workspace-alias-verum-playground}

Membuka ruang kerja grafis secara lokal atau pada node pengembangan, build, atau GPU
jarak jauh. `WORKSPACE` bawaan adalah direktori saat ini (`.`).

Flag:
- `--host <IP_OR_HOST>` — IP antarmuka atau nama host untuk diikat (bawaan `127.0.0.1`;
  juga `VERUM_STUDIO_HOST`). Gunakan `0.0.0.0`, `::`, atau IP LAN / WireGuard
  / Tailscale tertentu untuk hosting node jarak jauh.
- `--port <PORT>` — port pendengar TCP (`0` memilih port efemeral yang tersedia).
- `--public-origin <ORIGIN>` (dapat diulang) — origin publik eksplisit untuk
  hosting reverse-proxy (mis. `https://studio.node1.example.com`; juga
  `VERUM_STUDIO_PUBLIC_ORIGIN` dipisahkan koma). Menyematkan header `Host` dan
  `Origin` yang diizinkan.
- `--token <TOKEN>` — token sesi Bearer pra-berbagi opsional (`>= 24`
  karakter dapat-cetak non-spasi; juga `VERUM_STUDIO_TOKEN`). Jika dihilangkan,
  Studio menghasilkan token CSPRNG 256-bit baru saat mulai berjalan.
- `--codex <PATH>` / `--agy <PATH>` — memilih executable CLI Codex atau Antigravity lokal.
- `--proof <PATH>` — memilih pekerja pembuktian sumber `verum-source-replay`.

Saat diikat ke alamat wildcard (`0.0.0.0` atau `::`) tanpa `--public-origin`,
Studio mensyaratkan host dan port `Origin` peramban cocok dengan `Host`. Studio
melayani HTTP biasa pada pendengar yang diikat; hentikan TLS melalui reverse proxy
HTTPS, WireGuard/Tailscale, atau penerusan port SSH saat mengekspos Studio di luar
loopback.

Lihat **[Verum Studio](/id/studio)** dan **[Manual Referensi Studio](../tooling/studio.md#local-and-remote-node-hosting)**.

### `verum cache <COMMAND>` {#verum-cache}

Menampilkan dan mengelola cache VBC persisten. Skrip dan proyek lokal menggunakan entri terpisah di
direktori yang sama, secara bawaan `$HOME/.verum/script-cache`. Setiap subperintah menerima
`--root <DIR>` untuk memilih direktori lain.

Untuk proyek lokal tanpa dependensi eksternal atau pengaturan yang ditimpa melalui variabel
lingkungan, interpreter dapat menggunakan kembali bytecode jika pemeriksaan sebelumnya selesai
tanpa kesalahan atau peringatan. Verum terlebih dahulu memastikan bahwa manifes, daftar berkas
sumber, dan isi berkas tersebut tidak berubah.

Subperintah:
- `path` — mencetak direktori akar singgahan yang diselesaikan.
- `list [--sort accessed|created|size|key] [--limit N] [--json]` — menampilkan entri tersinggahkan (`--limit 0` untuk tak terbatas; `--json` memancarkan NDJSON).
- `clear [-y|--yes]` — menghapus setiap entri dalam singgahan (`--yes` melewati konfirmasi).
- `gc [--max-size BYTES] [--dry-run]` — mengeluarkan entri yang paling lama tidak diakses hingga ukuran total paling banyak `--max-size` (mendukung akhiran biner `K`/`M`/`G`; bawaan `256M`).
- `show <KEY>` — menampilkan metadata untuk satu entri berdasarkan kunci heksadesimal BLAKE3 64-karakter atau awalan unik apa pun (minimal 4 karakter heksadesimal).

### `verum serve --agent` {#verum-serve-agent}

Melayani Agent Protocol yang berhadapan dengan mesin melalui stdio menggunakan JSON-RPC dengan
pembingkaian `Content-Length` (`stdout` hanya memancarkan bingkai protokol).

### `verum hooks <COMMAND>` {#verum-hooks}

Mengelola git hook milik Verum untuk repositori saat ini.

Subperintah:
- `install` — memasang `.git/hooks/pre-commit` yang menjalankan `verum lint --since HEAD --severity error` dan `verum fmt --check`.
- `uninstall` — menghapus hook pre-commit yang dikelola Verum (menolak menghapus hook yang tidak dikelola).
- `status` — melaporkan apakah suatu hook terpasang dan dikelola oleh Verum.

## Diagnostik, paritas, dan arsitektur {#diagnostics-parity-and-architecture}

### `verum doctor` {#verum-doctor}

Menjalankan pemeriksaan kesehatan instalasi rantai alat.

Flag:
- `--json` — memancarkan satu objek NDJSON per pemeriksaan alih-alih keluaran manusia.
- `--strict` — keluar bukan nol pada peringatan maupun kegagalan.

### `verum diff-tiers <FILE>` {#verum-diff-tiers}

Menjalankan berkas `.vr` dengan interpreter VBC, lalu dengan LLVM AOT. Kode `3` menandakan kegagalan, jalur eksekusi yang belum terkonfirmasi, atau perbedaan byte pada `stdout`.

Flag:
- `--json` — memancarkan laporan paritas yang dapat dibaca mesin.

### `verum inspect <BINARY>` {#verum-inspect}

Membaca manifes `Shape` ATS-V yang tertanam dalam biner Verum AOT terkompilasi tanpa
memerlukan berkas sumber.

Flag:
- `--json` — mencetak JSON manifes mentah.

### `verum arch <COMMAND>` {#verum-arch}

Operasi Sistem Tipe Arsitektural ATS-V.

Subperintah:
- `query` — memeriksa permukaan kapabilitas transitif yang disimpulkan, sematan `@arch_module`, dan penilaian dua arah (`--json` memancarkan kontrak mesin).
- `explain` — mengeluarkan data `Shape` terstruktur, temuan anti-pola, dan saran untuk suatu cog.
- `catalog` — mencantumkan kode anti-pola kanonik (`ATS-V-AP-NNN`).
- `check` — mengurai berkas `.vr`, mengekstrak atribut `@arch_module(...)`, menjalankan katalog anti-pola, dan melaporkan pelanggaran.

### `verum benchmark <COMMAND>` {#verum-benchmark}

Menjalankan dan membandingkan rangkaian tolok ukur verifikasi formal di berbagai sistem pembuktian.

Subperintah:
- `run` — mengeksekusi rangkaian terhadap satu sistem dan memancarkan hasil mentah.
- `compare` — menjalankan di beberapa sistem (`--system` menyaring target) dan memancarkan matriks perbandingan.
- `metrics` — mencantumkan metrik yang didukung beserta arah `higher_is_better`-nya.

## Pemaketan {#packaging}

### `verum package publish` {#verum-package-publish}

Menerbitkan ke registri.

Flag:
- `--dry-run`.
- `--allow-dirty` — menerbitkan meskipun ada perubahan yang belum dikomit.

### `verum package search <query>` {#verum-package-search}

Flag: `--limit <N>` (bawaan 10).

### `verum package install <name>` {#verum-package-install}

Flag: `--version <version>`.

### `verum cog precompile` {#verum-cog-precompile}

Mengompilasi awal cog lokal menjadi arsip `.vbca` — pipeline
registrasi global yang sama dengan yang digunakan untuk memanggang stdlib itu sendiri, diterapkan
pada cog Anda. Membaca `Verum.toml` untuk nama + versi cog, menelusuri
pohon sumber, dan menulis arsip ke jalur registri kanonik
`target/cog-vbca/<name>-<version>-verum-<compiler>.vbca`. Mendistribusikan
cog terkompilasi awal memungkinkan konsumen melewati kompilasi ulang sumbernya ketika format
dan metadata deklarasinya kompatibel dengan rantai alat pengguna.

Jika kompilator melaporkan visibilitas kolom terarsip yang tidak diketahui, identitas
string yang ambigu, atau otoritas deklarasi pemanggilan yang hilang, bangun ulang cog
deklarasi dengan `verum cog precompile --cog-dir <DIR>` menggunakan rantai alat saat ini. Direktori
sumber harus berisi `Verum.toml`. Membangun ulang juga menghasilkan kembali
singgahan metadata kompilator untuk skema saat ini. Menyunting header versi
tidak dapat memulihkan kebijakan kolom, persamaan tipe sumber, atau kepemilikan tangkapan yang hilang. Lihat [kompatibilitas arsip](/id/docs/architecture/vbc-bytecode#archive-compatibility-and-field-visibility).

Flag:
- `--cog-dir <DIR>` — direktori cog yang berisi `Verum.toml` (bawaan:
  direktori saat ini).
- `--out <FILE>` — menimpa jalur `.vbca` keluaran.
- `--target <TRIPLE>` — target triple tujuan kompilasi (bawaan: host).
- `--verbose` / `--quiet`, `--color <auto|always|never>`.

### `verum cog reproduce [<name>@<version>]` {#verum-cog-reproduce}

Memverifikasi bahwa `.vbca` yang didistribusikan registri **identik per byte** dengan
kompilasi awal lokal segar dari sumbernya — pemeriksaan reproduktibilitas / gangguan. Tiga
mode:

- **Lokal:** `--source-dir <DIR> --reference-vbca <FILE>`.
- **Tarball:** `--source-tar <PATH> --reference-vbca <FILE>`.
- **Jarak jauh:** `<name>@<version> [--registry <URL>]` — mengambil baik
  tarball sumber maupun arsip referensi dari registri, mengompilasi awal
  secara lokal, dan membandingkan per byte.

### `verum cog-registry <COMMAND>` {#verum-cog-registry}

Operasi registri distribusi cog.

Subperintah: `publish`, `lookup`, `search`, `verify`, `consensus`, `seed-demo`.

### `verum stdlib <COMMAND>` {#verum-stdlib}

Pengelolaan arsip `.vbca` pustaka standar dan sumber SDK lokal. Perintah
`verum build`, `verum run`, dan `verum test` biasa menggunakan arsip terkompilasi awal
yang tertanam dalam biner secara langsung tanpa memerlukan pohon sumber `core/` yang berdekatan;
pohon sumber SDK lokal hanya diperlukan oleh perkakas penelusur sumber (`verum audit`,
LSP go-to-definition, penelusuran langkah debugger).

Subperintah:
- `check` — memeriksa tipe modul pustaka standar yang disebutkan terhadap deklarasi target yang dipilih.
- `precompile` — mengompilasi awal `core/` menjadi arsip `.vbca` (bawaan `target/precompiled-stdlib/runtime.vbca`; timpa sumber dengan `--stdlib-path`).
- `install` — memasang pohon sumber SDK stdlib yang cocok ke `~/.verum/sdk-<blake3-prefix>/core/` untuk perkakas penelusur sumber (`verum audit`, LSP, debugger).
- `verify` — menghitung ulang intisari blake3 SDK di disk terhadap awalan arsip tertanam milik kompilator yang berjalan dan keluar bukan nol jika tidak cocok.
- `list` — mencantumkan pohon SDK Verum yang terpasang di bawah `~/.verum/`, menandai yang cocok dengan biner yang berjalan.

### `verum vbc-version <ARCHIVE>` {#verum-vbc-version}

Memeriksa header arsip `.vbc` / `.vbca` atau muatan bytecode.

Flag:
- `--raw` — memancarkan keluaran `key=value` satu baris untuk skrip.
- `--dump-fn <SUBSTRING>` — membuang bytecode untuk setiap fungsi yang namanya mengandung `<SUBSTRING>`.
- `--string <ID>` — menyelesaikan pengidentifikasi tabel string (seperti pemilih metode `CallM`) menjadi namanya.

### `verum tree` {#verum-tree}

Pohon dependensi.

Flag:
- `--duplicates`.
- `--depth <N>`.

## Ruang kerja {#workspace}

### `verum workspace list` {#verum-workspace-list}

### `verum workspace add <path>` {#verum-workspace-add}

### `verum workspace remove <name>` {#verum-workspace-remove}

### `verum workspace exec -- <command>` {#verum-workspace-exec}

Menjalankan perintah di setiap anggota ruang kerja.

## Konfigurasi {#configuration}

### `verum config show` {#verum-config-show}

`verum config show` memvalidasi `verum.toml` setelah menerapkan opsi baris perintah. Perintah ini menampilkan nilai eksplisit `debug_info` setelah memperhitungkan perubahan melalui `-Z codegen.debug_info=<MODE>`. Jika nilai tidak ditetapkan, perintah ini menggunakan `[profile.dev].debug` dan menampilkan `line` untuk `true` serta `none` untuk `false`. Nama kolom JSON adalah `features.codegen.debug_info`.

Flag:
- `--json` — keluaran dapat dibaca mesin (skema stabil lintas rilis).
- `-Z key=val` — menimpa pengaturan fitur bahasa yang didukung.
- `--tier interpret|aot` — pratinjau efek penimpaan tingkat.
- Semua penimpaan fitur bahasa lainnya (`--cbgr MODE`, `--scheduler`,
  `--no-cubical`, `--no-refinement`, …) tetap dipatuhi.

### `verum config validate` {#verum-config-validate}

Memvalidasi `verum.toml` tanpa melakukan build. Keluar 0 jika berhasil, bukan nol
dengan diagnostik pada nilai tidak valid (termasuk saran "apakah maksud Anda"
untuk salah ketik enum).

Flag:
- `-Z key=val` dan penimpaan fitur bahasa — validasi berjalan
  terhadap konfigurasi efektif gabungan, sehingga kombinasi yang tidak didukung
  dari flag CLI juga tertangkap.

## Ekspor bukti {#proof-export}

### `verum export --to <FORMAT>` / `verum export-proofs --to <FORMAT>` {#verum-export-to-verum-export-proofs-to}

Mengekspor IR bertipe berversi (`typed-ir`) untuk satu berkas sumber atau ontologi
sintaksis fungsional OWL 2 (`owl2-fs`) untuk suatu proyek. Target asisten pembuktian asing
(`dedukti`, `coq`, `lean`, `agda`, `metamath`) dikenali dan
ditolak sebelum membuat atau mengganti berkas keluaran, karena penerjemahan bukti
yang mempertahankan pernyataan secara eksak tidak tersedia.

`verum export-proofs` adalah alias untuk `verum export` dengan pembatasan format
dan penolakan target bukti yang sama — lihat
[Ekspor bukti](../verification/proof-export.md) dan
[Alur kerja CLI verifikasi](../verification/cli-workflow.md).

Flag:
- `--to <FORMAT>` — `typed-ir` (AST bertipe berversi) atau `owl2-fs` (ontologi).
- `[FILE]` — berkas sumber wajib untuk `typed-ir`; tidak digunakan oleh `owl2-fs`.
- `-o <PATH>` / `--output <PATH>` — jalur berkas keluaran (bawaan: `<source>.vtir`
  untuk `typed-ir`, `certificates/owl2-fs/export.ofn` untuk `owl2-fs`).
- `--with-provenance` — memancarkan berkas pendamping asal-usul (provenance) ontologi di
  `<output>.provenance.json` (mencatat atribusi sumber, bukan teorema
  terperiksa; tidak digunakan oleh `typed-ir`).

### `verum foreign-import --from <SYSTEM> <FILE>` {#verum-foreign-import-from}

Pasangan masuk untuk `verum export` — menarik pernyataan teorema
*dari* sistem pembuktian lain ke dalam Verum. Mengurai berkas sumber dari
`coq` / `rocq`, `lean4` / `lean` / `mathlib`, `mizar`, `isabelle`, atau
`hol`, dan merender deklarasi yang ditemukannya.

Flag:
- `--from <SYSTEM>` — sistem sumber (lihat daftar di atas).
- `--out <PATH>` — menulis keluaran yang dirender ke berkas alih-alih stdout.
- `--format <FORMAT>` — `skeleton` (bawaan — memancarkan sumber `.vr`),
  `json` (muatan terstruktur untuk perkakas), atau `summary` (daftar
  yang mudah dibaca manusia).

### `verum import --from <FORMAT> <INPUT>` {#verum-import-from}

Mengimpor format basis pengetahuan ke dalam tipe Verum. Format sumber
yang didukung adalah sintaksis fungsional **OWL 2** (`--from owl2-fs`, juga ditulis
`ofn`); pengimpor memancarkan berkas `.vr` (bawaan `<input>.vr`, timpa
dengan `-o/--output`) yang memodelkan kelas dan relasi ontologi sebagai
deklarasi Verum.

### `verum extract [FILE] [--output DIR]` {#verum-extract-file-output-dir}

Menelusuri penanda `@extract` / `@extract_witness` / `@extract_contract`
di seluruh proyek dan memancarkan berkas program per target (Verum, OCaml,
Lean, atau Coq) pada `<DIR>/<decl>.<ext>` (bawaan `extracted/`).

Ini adalah ekstraksi *program* (konten komputasional
Curry-Howard), berbeda dari `verum export` yang memancarkan *sertifikat
bukti* untuk pembukti eksternal.

Flag:
- `[FILE]` — input `.vr` eksplisit opsional. Tanpanya, semua berkas `.vr`
  di bawah direktori manifes dipindai.
- `--output <DIR>` — direktori keluaran (bawaan `extracted/`).

Perilaku:
- Setiap penanda memancarkan satu berkas per target. Deklarasi yang membawa
  beberapa atribut `@extract(<target>)` menghasilkan satu berkas per
  target.
- Kata kunci `realize="<fn_name>"` pada atribut `@extract*` mana pun
  memotong sintesis badan dan memancarkan pembungkus tipis yang
  mendelegasikan ke fungsi natif bernama tersebut — berguna untuk mengikat
  antarmuka terverifikasi ke intrinsik runtime.

Lihat **[Verifikasi → Ekstraksi program](/id/docs/verification/program-extraction)**
untuk panduan lengkapnya.

### `verum completions <SHELL>` {#verum-completions}

Menghasilkan skrip pelengkapan shell.

```bash
verum completions bash  > ~/.bash_completion.d/verum
verum completions zsh   > ~/.zfunc/_verum
verum completions fish  > ~/.config/fish/completions/verum.fish
```

Shell: `bash`, `zsh`, `fish`, `powershell`, `elvish`.

## Versi {#version}

### `verum version` {#verum-version}

Flag: `--verbose`.

Keluaran verbose menyertakan revisi Git tertanam dan status dirty, stempel waktu
build dalam detik Unix, versi kompilator Rust aktual, dan target triple.
Ini adalah nilai milik aplikasi yang sama yang digunakan dalam laporan kerusakan. Build
sumber tanpa Git melaporkan `unknown` untuk revisi dan status dirty.

## Penimpaan fitur bahasa {#language-feature-overrides}

Semua perintah yang mengompilasi atau memeriksa kode (`build`, `run`, `check`,
`test`, `bench`, `fmt`, `lint`, `doc`, `repl`, `dap`, `lsp`,
`config show`, `config validate`) menerima kumpulan
penimpaan fitur bahasa yang sama:

:::caution{title="verum verify bukan salah satunya"}
`verum verify` tidak menerima flag penimpaan fitur kompilasi —
`verum verify --tier interpret file.vr` keluar dengan `error: unexpected
argument '--tier' found`. Perintah ini membawa sumbu verifikasinya sendiri (`--mode`,
`--solver`, `--timeout`, `--budget`); lihat
[Verifikasi → Alur kerja CLI](../verification/cli-workflow.md).
:::

**Flag tingkat tinggi:**

| Flag | Padanan verum.toml |
|------|----------------------|
| `--tier <interpret\|aot\|check>` | `[codegen] tier` |
| `--gpu` / `--no-gpu` | `[codegen] mlir_gpu` |
| `--gpu-backend <metal\|cuda\|…>` | `[codegen] gpu_backend` |
| `--cbgr <managed\|checked\|mixed\|unsafe>` | `[runtime] cbgr_mode` |
| `--scheduler <…>` | `[runtime] async_scheduler` |
| `--no-refinement` | `[types] refinement = false` |
| `--no-cubical` | `[types] cubical = false` |
| `--no-dependent` | `[types] dependent = false` |
| `--universe-poly` | `[types] universe_polymorphism = true` |
| `--no-unsafe` | `[safety] unsafe_allowed = false` |
| `--capabilities` | `[safety] capability_required = true` |
| `--mls <public\|secret\|top_secret>` | `[safety] mls_level` |
| `--no-compile-time` | `[meta] compile_time_functions = false` |
| `--no-derive` | `[meta] derive = false` |
| `--dap` / `--no-dap` | `[debug] dap_enabled` |
| `--dap-port <N>` | `[debug] port` |

**Jalur pintas generik:**

```
-Z <section>.<field>=<value>
```

Jalur bertitik mana pun ke dalam manifes (mis., `-Z types.cubical=false`,
`-Z test.timeout_secs=120`, `-Z safety.mls_level=secret`).

**Prioritas** (rendah → tinggi): bawaan < `verum.toml` < flag
tingkat tinggi < penimpaan `-Z`.

Kunci `-Z` yang tidak valid menghasilkan galat deskriptif yang mencantumkan semua awalan
yang valid. Salah ketik memicu saran "apakah maksud Anda".

## Variabel lingkungan {#environment-variables}

```
VERUM_HOME                  # akar rantai alat (bawaan ~/.verum)
VERUM_LOG                   # tingkat log (trace|debug|info|warn|error)
VERUM_REGISTRY_TOKEN        # token bearer untuk penerbitan paket
VERUM_NO_CHECK_CACHE        # atur ke 1 untuk melewati CheckCache persisten verum check
VERUM_STUDIO_HOST           # --host bawaan untuk verum studio / verum-studio
VERUM_STUDIO_PUBLIC_ORIGIN  # daftar --public-origin dipisahkan koma untuk reverse proxy Studio
VERUM_STUDIO_TOKEN          # token sesi Studio pra-berbagi (>= 24 karakter)
```

Telemetri perutean SMT dikonfigurasi melalui `verum build --smt-stats` atau
`[verify].enable_telemetry` / `[verify].persist_stats` di `verum.toml`
alih-alih variabel lingkungan.

`verum package publish` membaca `VERUM_REGISTRY_TOKEN` sebelum berkas
kredensialnya. Lihat [Paket cog](/id/docs/tooling/cog-packages#publishing) untuk persyaratan
autentikasi dan penerbitan.

## Lihat juga {#see-also}

- **[Perkakas → CLI](/id/docs/tooling/cli)** — ringkasan berorientasi penggunaan.
- **[Verifikasi → verifikasi bertahap](/id/docs/verification/gradual-verification)** — strategi `--mode` verify.
- **[Arsitektur → integrasi SMT](/id/docs/architecture/smt-integration)** — internal `smt-info` / `smt-stats`.
