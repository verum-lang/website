---
sidebar_position: 4
title: Pemecahan masalah
description: Kesalahan umum dan cara menyelesaikannya.
locale: "id"
canonicalId: "guides/troubleshooting"
canonicalSha256: "3ae344cde9971f0e"
slug: "/id/docs/guides/troubleshooting"
---

# Pemecahan masalah {#troubleshooting}

Resep singkat untuk kegagalan yang sering ditemui. Untuk kode diagnostik
tertentu, jalankan `verum explain E####` (misalnya, `verum explain E310`
atau `verum explain E0601`).

## Mulai cepat {#quick-start}

Pastikan ekspresi `match` menyeluruh mencakup setiap varian dari tipe jumlah
agar kompilator tidak pernah memunculkan galat `E0601`:

```verum
type Mode is Fast | Safe | Strict;

fn timeout_ms(mode: Mode) -> Int {
    match mode {
        Mode.Fast => 50,
        Mode.Safe => 500,
        Mode.Strict => 5000,
    }
}

fn main() {
    assert_eq(timeout_ms(Mode.Fast), 50);
    assert_eq(timeout_ms(Mode.Safe), 500);
    assert_eq(timeout_ms(Mode.Strict), 5000);
    print(f"troubleshooting ok: strict={timeout_ms(Mode.Strict)}ms");
}
```

## Triase cepat — gejala ke perintah {#symptom-to-command}

| Gejala | Perintah pertama yang dijalankan | Informasi yang diberikan |
|---|---|---|
| Galat sintaks, mount, atau tipe | `verum check` | Diagnostik frontend cepat tanpa pembangkitan kode atau penautan |
| Kode galat tidak dikenal (`E####` / `W####`) | `verum explain E####` | Penjelasan aturan, reproduksi minimal, dan pola perbaikan |
| Kegagalan penyempurnaan / `requires` / `ensures` | `verum verify` (atau `verum verify --dump-smt <DIR>`) | Mencetak contoh penyangkal solver konkret dan secara opsional membuang kueri `.smt2` |
| Galat pelolosan `&checked T` (`E310`) atau pemeriksaan CBGR tak terduga | `verum analyze --escape` | Laporan analisis pelolosan yang menunjukkan alasan referensi tetap di Tingkat 0 |
| Crash kompilator atau laporan galat internal | `verum diagnose show` | Memeriksa bundel crash lokal yang tertangkap dan jejak (*breadcrumb*) |
| Masalah toolchain, linker, atau lingkungan target | `verum doctor` | Memeriksa kesehatan toolchain, target, dan jalur lingkungan |

## Kesalahan kompilasi {#build-errors}

### Pelanggaran penyempurnaan atau kontrak {#refinement-or-contract-violation}

Ketika `verum verify` mendeteksi pelanggaran pascakondisi atau kewajiban
penyempurnaan, ia mencetak laporan verifikasi per-fungsi yang berisi
kewajiban yang gagal serta contoh penyangkal (counter-example), bukan blok
kesalahan kompilasi bergaya rustc. Lihat [perkakas → LSP](/id/docs/tooling/lsp#diagnostics)
untuk contoh tangkapan keluaran diagnostik.

Untuk memenuhi prakondisi atau kewajiban penyempurnaan di titik pemanggilan:
1. Persempit nilai dengan penjaga sebelum memanggil (`if input != 0 { divide(10, input) }`), *atau*
2. Bawa penyempurnaan tersebut pada parameter pemanggil (`input: Int { self != 0 }`).

### `[E310]: borrow conflict or &checked T may escape` {#e310-borrow-conflict-or-checked-t-may-escape}

Analisis pelolosan (escape analysis) gagal membuktikan bahwa referensi
`&checked T` tetap berada dalam masa hidup targetnya (atau mendeteksi
konflik peminjaman maupun penggunaan setelah pemindahan). Pilih salah satu:
1. Gunakan referensi `&T` terkelola dan terima pemeriksaan CBGR (peringatan
   `W1009` menunjukkan referensi yang dipertahankan pada Tingkat 0); *atau*
2. Restrukturisasi pemanggilan agar target referensi terbukti lokal dan tidak
   lolos keluar (non-escaping).

### `[E0601]: non-exhaustive patterns` {#e0601-non-exhaustive-patterns}

Tambahkan lengan pencocokan yang kurang. Kompilator melaporkan pola mana
yang belum tercakup oleh ekspresi `match`.

### `[E200]` / `[E203]: import or module not found` {#e200-e203-import-or-module-not-found}

Salah ketik jalur `mount`, atau dependensi belum dideklarasikan di
`verum.toml`. Jalankan `verum check` — perintah ini memvalidasi impor dan
resolusi modul sebelum pembangkitan kode.

### `error: linking with `cc` failed` {#error-linking-with-cc-failed}

Platform Anda tidak memiliki linker. Di Debian/Ubuntu:
`apt install build-essential`; di Arch: `pacman -S base-devel`; di
macOS: `xcode-select --install`.

## Masalah verifikasi {#verification-issues}

### "The verification engine timed out" (Mesin verifikasi kehabisan waktu) {#the-verification-engine-timed-out}

Di `verum.toml`, `[verify].solver_timeout_ms` secara bawaan bernilai
`10_000` ms (10 dtk), dengan pengali strategi (`fast` 0.3×, `thorough` 2×,
`certified` 3×, `synthesize` 5×). Di CLI, `verum verify --timeout` secara
bawaan bernilai `120` detik. Penyebab umum habis waktu (timeout):

- Kuantor tak terbatas: `forall x: Int. P(x)` → batasi rentangnya — `forall x in 0..n. P(x)`.
- Non-linearitas berat: tingkatkan ke `@verify(thorough)` atau jalankan
  `verum verify --solver portfolio` untuk mencoba beberapa strategi verifikasi.
- Hasil cache kedaluwarsa: jalankan `verum clean` dan coba lagi.

Tingkatkan per proyek di `verum.toml`:

```toml
[verify]
solver_timeout_ms = 30_000
```

### "Verification backends disagreed on obligation" (Backend verifikasi tidak sepakat mengenai kewajiban) {#verification-backends-disagreed-on-obligation}

Eksekusi validasi silang mesin-ganda (`@verify(reliable)` atau
`@verify(certified)`) menemukan dua backend independen yang tidak sepakat.
Kumpulkan sumber yang gagal bersama jejak verifikasi dan kueri yang dicadangkan
agar masalah dapat diinvestigasi:

```bash
VERUM_TRACE_PROOFS=1 verum verify file.vr --dump-smt ./smt-dump --solver-protocol
```

### "Saya tahu kewajiban saya benar, tetapi verifikasi otomatis tidak dapat membuktikannya" {#i-can-see-my-obligation-is-true-but-automated-verification-can-t}

Tiga tuas yang tersedia:
1. **Tambahkan predikat pembantu murni** yang menamai properti kunci agar
   verifikator dapat menggunakan ulang fragmen tersebut alih-alih menurunkannya
   ulang.
2. **Berikan petunjuk melalui `have`** di dalam blok pembuktian:
   `have h: x < y by auto;`.
3. **Tingkatkan ke `@verify(proof)`** (atau `@verify(certified)` jika Anda
   juga memerlukan sertifikat bukti yang dapat diekspor) dan tulis pembuktian
   taktik secara eksplisit.

### "Cannot reflect a reflected function — NotReflectable" {#cannot-reflect-a-reflected-function-notreflectable}

Fungsi tersebut melanggar gerbang ketahanan logis (murni + total + tertutup).
Periksa:
- Murni (Pure): tanpa IO, tanpa mutasi, tanpa konteks.
- Total: mencakup setiap input. Gunakan ukuran `decreases` pada rekursi.
- Tertutup (Closed): tidak menangkap variabel bebas dari lingkungan.

Lihat [refinement reflection → keterbatasan](/id/docs/verification/refinement-reflection).

## Masalah runtime {#runtime-issues}

### "UseAfterFreeError" {#useafterfreeerror}

CBGR (referensi generasional berbasis kapabilitas) menangkap referensi
menggantung atau header generasi/epoch yang tidak valid. `UseAfterFreeError`
membawa informasi:
- Nama tipe target (`type_name`).
- Generasi dan epoch yang diharapkan (`expected_gen`, `expected_epoch`)
  dibandingkan pasangan `(actual_gen, actual_epoch)` yang teramati (`actual`).
- Sebuah `description` diagnostik.

Hal ini biasanya menunjukkan `&unsafe T` yang dipegang melewati masa hidup
targetnya, arena yang direset saat suatu handle masih aktif, atau referensi
yang hidup lebih lama daripada alokasinya. Tinjau kembali komentar `SAFETY`
pada setiap blok `&unsafe` dan pastikan invarian yang diklaim benar-benar
terpenuhi.

### "stack overflow" {#stack-overflow}

Rekursi yang terlalu dalam. Pilih salah satu:
- Tulis ulang sebagai iterasi dengan daftar kerja (worklist) eksplisit.
- Tingkatkan ukuran stack task yang di-spawn di `verum.toml`:
  `[runtime] task_stack_size = 4_194_304` (0 menggunakan bawaan OS).
- Gunakan trampolin / gaya continuation-passing untuk rantai pemanggilan yang
  saling rekursif.

### "attempt to panic during panic" {#attempt-to-panic-during-panic}

Sebuah destruktor (`fn drop`) melakukan panic saat proses sudah berada dalam
keadaan unwinding. Jadikan `drop` tidak bisa gagal (infallible): tangani atau
catat kesalahan di dalamnya, jangan merambatkannya keluar.

### "nursery task panicked" {#nursery-task-panicked}

```verum
NurseryError.Panic(msg)
```

Dengan `on_error: cancel_all`, task saudara dibatalkan dan nursery
mengembalikan `NurseryError.Panic(msg)`. Tangkap dengan
`recover { NurseryError.Panic(msg) => ... }` jika panic tersebut dapat
dipulihkan; jika tidak, biarkan merambat keluar.

## Masalah performa {#performance-issues}

### "Loop panas saya lambat" {#my-hot-loop-is-slow}

Jalankan `verum analyze --escape` untuk memeriksa tingkat promosi CBGR dan
melihat mengapa referensi tertentu tetap berada di Tingkat 0:

```text
  ! tight_loop (src/hot.vr)
    45 ref(s) at Tier 0
      - escapes via return/storage: 45

  Summary:
    Functions analyzed: 1
    Total references:   48
    Tier 1 (0ns):       3 (6.2%)
    Tier 0 (~1.5ns):    45
```

Tingkat promosi yang rendah berarti sebagian besar referensi `&T` melakukan
pemeriksaan runtime. Pilihan yang ada:
1. Refaktor agar referensi tidak lolos (escape) — misalnya iterasi pada
   koleksi atau slice lokal.
2. Minta `&checked T` secara eksplisit; kompilator akan melaporkan mengapa ia
   tidak dapat membuktikan keamanannya.
3. Untuk loop dalam yang terbukti panas, gunakan `&unsafe T` dengan
   justifikasi `// SAFETY: ...`.

### "Build berjalan lambat" {#build-is-slow}

```bash
verum build --timings
```

mencetak waktu per fase. Penyebab umum:
- Verifikasi kontrak dan penyempurnaan pada berkas besar dengan banyak fungsi
  `@verify(formal)`: batasi verifikasi formal hanya pada fungsi kritis, atau
  definisikan profil bernama `[verify.profiles.<name>]` di `verum.toml` dan
  pilih dengan `verum verify --verify-profile <name>`.
- Pembangkitan kode LLVM AOT pada cog yang besar: tingkatkan `codegen_units`
  di `[profile.release]` (paralelisme lebih tinggi, sedikit mengurangi
  inlining lintas-unit).

### "Biner rilis terlalu besar" {#release-binary-too-large}

Sesuaikan optimasi rilis dan LTO di `verum.toml`:

```toml
[profile.release]
opt_level = 3
lto       = true

[optimization]
level    = 3
size_opt = true

[lto]
enabled = true
mode    = "full"

[build]
panic = "abort"
```

Hapus simbol saat waktu build melalui flag CLI:

```bash
verum build --release --lto full --strip
```

Cadangkan VBC dengan `verum build --emit-vbc` dan periksa disasembel
`.vbc.txt` yang dihasilkan untuk menemukan fungsi yang terlalu besar
(ekspansi makro yang lebar adalah penyebab umumnya).

## Masalah toolchain {#toolchain-issues}

### "verum: command not found" setelah instalasi {#verum-command-not-found-after-install}

Pemasang menempatkan biner di `~/.verum/bin`. Tambahkan direktori tersebut
ke `PATH`:

```bash
echo 'export PATH="$HOME/.verum/bin:$PATH"' >> ~/.zshrc
source ~/.zshrc
```

### "verum.toml not found" {#verum-toml-not-found}

Anda menjalankan `verum build` dari luar direktori proyek. Anda dapat `cd` ke
dalam direktori proyek, atau meneruskan jalur proyek (atau berkas `.vr`)
secara posisional: `verum build path/to/project`.

### "LSP tidak merespons" {#lsp-not-responding}

Di editor Anda, periksa saluran keluaran Verum Language Server (misalnya,
Output → Verum Language Server di VS Code, atau `:LspLog` di Neovim).
Penyebab umum:
- Biner `verum` yang salah pada `PATH`; periksa `verum --version`.
- Workspace tanpa `verum.toml`; LSP memerlukan akar proyek.
- Proyek besar saat pertama kali dibuka; pengindeksan awal dapat memakan
  waktu puluhan detik.

### "`@verify(proof)` atau `@verify(certified)` memerlukan term bukti" {#verify-proof-or-verify-certified-needs-a-proof-term}

Strategi yang mensyaratkan term bukti yang diperiksa kernel menolak deklarasi
yang kewajibannya tidak dapat diselesaikan tanpa badan pembuktian. Mulailah
dengan `proof by auto;` pada teorema atau lema, lalu perhalus langkah demi
langkah menggunakan taktik (`have`, `induction`, `rewrite`, `smt`). Lihat
[verifikasi → pembuktian](/id/docs/verification/proofs).

## Masalah pengemasan {#packaging-issues}

### "Publication archive checksum mismatch" (Ketidakcocokan checksum arsip publikasi) {#publication-archive-checksum-mismatch}

Klien melakukan hash atas byte arsip sumber persis dan membandingkan hasilnya
dengan checksum dalam metadata publikasi sebelum mengirim permintaan HTTP.
Buat ulang arsip dan metadatanya secara bersamaan, serta pastikan arsip tidak
berubah antara saat perhitungan digest hingga pengunggahan.

Konflik versi registri merupakan respons terpisah dari server. Lihat
[penerbitan](/id/docs/tooling/cog-packages#publishing) untuk pemeriksaan
klien dan batasan integrasi registri.

### "Konflik versi dependensi" {#dependency-version-conflict}

```text
error: conflicting versions
   serde = "1.4"  (required by cog-a)
   serde = "2.0"  (required by cog-b)
```

Selaraskan batasan versi di `[dependencies]` pada seluruh cog (misalnya,
memutakhirkan `cog-a` ke rilis yang kompatibel dengan `2.0` atau memilih versi
`cog-b` yang kompatibel), lalu perbarui `Verum.lock` dengan
`verum deps update`.

## Crash kompilator (panic, SIGSEGV, …) {#compiler-crashes-panics-sigsegv}

Jika `verum` mengalami crash — panic atau berhenti dengan `[1] … segmentation fault` —
toolchain sudah menangkap detailnya secara otomatis. Jangan menjalankan ulang
dengan pencatatan log kustom; cukup baca laporan yang baru saja ditulis oleh
pelapor.

### Menemukan laporan {#locate-the-report}

```bash
verum diagnose list
```

Setiap baris menampilkan jalur laporan, jenis (`panic` vs sinyal fatal),
pesan, identitas build, dan *fase terakhir yang diketahui* dari alur
kompilasi. Fase tersebut biasanya sudah cukup untuk mengategorikan crash.

### Membaca laporan terbaru {#read-the-most-recent-report}

```bash
verum diagnose show                       # bentuk lengkap yang mudah dibaca manusia
verum diagnose show --json                # bentuk terstruktur
verum diagnose show --scrub-paths         # aman untuk ditempel secara publik
```

Laporan tersebut berisi:

- perintah `verum …` yang tepat, cwd, dan env yang telah difilter;
- identitas build (versi `verum`, git SHA, profil, target, versi `rustc`) —
  cukup bagi siapa pun untuk mereproduksi build tersebut;
- jejak remah roti (breadcrumb) hingga ke fase yang gagal
  (mis. `compiler.phase.generate_native`, `compiler.phase.verify`);
- backtrace Rust.

Jika backtrace hanya menampilkan simbol LLVM yang ter-mangle, bangun ulang
dengan profil `release-debug-tables` dan coba lagi — tabel baris akan
ditempatkan ke dalam bundel `.dSYM` / `.dwp` eksternal dan pelapor akan
mengambilnya secara otomatis:

```bash
cargo build --profile release-debug-tables --bin verum
./target/release-debug-tables/verum build …     # reproduksi crash
verum diagnose show                              # file:line kini terpecahkan
```

### Melaporkan masalah {#file-an-issue}

```bash
verum diagnose bundle --scrub-paths              # tar.gz untuk dilampirkan
verum diagnose submit --dry-run                  # atau biarkan gh melakukannya
```

`submit` menyusun isu GitHub melalui CLI `gh`, yang sudah diisi ringkasan
laporan terbaru (jalur telah dibersihkan). Lihat **[Perkakas → Diagnostik
crash](/id/docs/tooling/diagnostics)** untuk alur kerja lengkapnya.

## Mendapatkan bantuan lebih lanjut {#getting-more-help}

- `verum explain E####` — penjelasan mendetail mengenai suatu kode diagnostik.
- [Diagnostik crash](/id/docs/tooling/diagnostics) — laporan, breadcrumb,
  penanganan sinyal.
- [Glosarium](/id/docs/reference/glossary) — definisi setiap istilah.
- [FAQ](/id/docs/guides/faq) — pertanyaan konseptual yang sering diajukan.
- Diskusi GitHub pada repositori proyek
- IRC / Matrix: #verum di libera.chat
