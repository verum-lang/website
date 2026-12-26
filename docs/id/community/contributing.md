---
sidebar_position: 1
title: Berkontribusi
description: Cara mengusulkan perubahan, membuka isu, dan mengirimkan pull request.
locale: "id"
canonicalId: "community/contributing"
canonicalSha256: "3b6f45d07563e925"
slug: "/id/docs/community/contributing"
---

# Berkontribusi pada Verum {#contributing-to-verum}

Terima kasih telah berminat membantu. Proyek Verum berkembang melalui
kontribusi dalam berbagai ukuran — perbaikan dokumentasi, laporan bug,
uji kesesuaian, implementasi kompilator dan pustaka standar, serta
purwarupa riset.

## Mulai dari mana {#where-to-start}

### Menggunakan Verum dan menemukan bug {#using-verum-and-found-a-bug}

Buka isu pada repositori proyek dengan menyertakan:

- Keluaran `verum --version`.
- Reproduser minimal (di bawah 20 baris jika memungkinkan).
- Apa yang Anda harapkan dibandingkan dengan apa yang terjadi.
- Perintah build, sistem operasi, arsitektur CPU.

**Jika kompilatornya sendiri mengalami *crash* (*panic* atau `segmentation fault`),**
*toolchain* sudah menuliskan laporan terstruktur di bawah
`~/.verum/crashes/`. Lampirkan laporan tersebut dengan:

```bash
verum diagnose bundle --scrub-paths     # tar.gz yang aman untuk dibagikan
# atau, jika `gh` CLI sudah dikonfigurasi:
verum diagnose submit --dry-run         # pratinjau, lalu hapus --dry-run
```

Laporan ini berisi fase yang sedang dijalankan kompilator, *backtrace*,
perintah persisnya, dan lingkungan yang telah disaring (variabel
lingkungan yang tampak seperti rahasia disensor secara otomatis;
`--scrub-paths` juga mengganti `$HOME` dengan `~` dan nama pengguna
dengan `<user>`). Lihat
**[Perkakas → Diagnostik crash](/id/docs/tooling/diagnostics)** untuk alur
kerja lengkapnya.

### Ingin mengusulkan fitur {#want-to-suggest-a-feature}

Penambahan kecil: buka isu yang menjelaskan kasus penggunaannya.

Apa pun yang menyentuh permukaan bahasa, sistem tipe, model verifikasi,
atau ABI pustaka standar: **usulkan RFC** terlebih dahulu sebagai isu
desain atau *pull request* yang menjelaskan motivasi, dampak tata bahasa,
aturan sistem tipe, dan alternatifnya.

RFC menjalani **periode komentar dua minggu** sebelum digabungkan (*merge*).
Proposal yang lebih besar (perubahan sistem tipe, model verifikasi)
dapat memakan waktu lebih lama.

### Ingin mengimplementasikan sesuatu {#want-to-implement-something}

1. **Periksa [pelacak isu](https://github.com/verum-lang/verum/issues)** untuk pekerjaan yang sedang aktif dan diskusikan prioritas dengan pengelola.
2. **Klaim di dalam isu** sebelum memulai — mencegah pekerjaan ganda.
3. **Buat draf PR sejak dini** — tandai "WIP" pada judul, dorong (*push*)
   pekerjaan awal, dapatkan umpan balik sebelum menyempurnakannya.
4. **Pengujian + dokumentasi** wajib untuk segala sesuatu yang tidak sepele.

## Pengaturan pengembangan {#development-setup}

Prasyarat:

- **Rust toolchain**: dipatok oleh `rust-toolchain.toml` (Rust edisi 2024; `rustup` memasang saluran nightly yang dipatok secara otomatis saat Anda menjalankan `cargo`).
- **LLVM 23.1.8**: dibangun secara lokal di bawah `llvm/install/` melalui `./llvm/build.sh` (`verum_llvm_sys` dan `verum_codegen` ditautkan terhadapnya).
- Build bawaan mengompilasi Z3 5.5.0 dari `vendor/z3`. Backend cvc5 opsional menggunakan cvc5 1.5.0.
- **Sistem operasi host**: macOS atau Linux secara asli; Windows didukung melalui MSVC atau WSL2.

```bash
git clone https://github.com/verum-lang/verum.git
cd verum
git submodule update --init --depth 1 -- vendor/z3
# Opsional: jika mengerjakan backend cvc5, inisialisasi juga submodulnya:
# git submodule update --init --depth 1 -- crates/cvc5-sys/cvc
./llvm/build.sh                  # membangun LLVM 23.1.8 lokal di bawah llvm/install/
cargo build --release -p verum_cli
./target/release/verum --version
```

Untuk menyimpan sumber LLVM, berkas build, dan instalasi di luar repositori, atur `VERUM_LLVM_BUILD_ROOT` ke sebuah direktori absolut sebelum menjalankan build. Gunakan direktori baru saat mengubah versi SDK.

### Bekerja pada kompilator {#working-on-the-compiler}

```bash
cargo build --workspace
cargo test --workspace --lib --bins
cargo test -p verum_compiler
cargo bench -p verum_compiler --bench compilation_regression
```

Crate inti meliputi `verum_common`, `verum_lexer`, `verum_fast_parser`,
`verum_parser`, `verum_ast`, `verum_types`, `verum_cbgr`, `verum_smt`,
`verum_kernel`, `verum_vbc`, `verum_codegen`, `verum_verification`,
`verum_modules`, `verum_compiler`, `verum_cli`, `verum_lsp`, `verum_dap`,
dan `verum_workbench`.

Lihat [Arsitektur → Peta crate](/id/docs/architecture/crate-map) untuk
peta *workspace* lengkap dan apa yang dimiliki masing-masing crate.

### Bekerja pada pustaka standar dan rangkaian uji kesesuaian {#working-on-the-stdlib-and-conformance-suite}

Sumber pustaka standar berada di bawah `core/` dan rangkaian uji
kesesuaiannya berada di bawah `core-tests/` dan `vcs/specs/`:

```bash
# Memvalidasi kontrak pustaka standar core/ dari rangkaian uji kompilator
cargo test -p verum_compiler --test core_stdlib_validation_test

# Menjalankan Verum Conformance Suite (VCS)
cd vcs
make test-l0 test-l1
```

### Bekerja pada situs dokumentasi {#working-on-the-docs-site}

Dokumentasi publik berada di repositori `website` yang terpisah, dibangun
dengan **Omnitron Lumen** dan **Prism** menggunakan Node 24 dan `pnpm`:

```bash
cd website
pnpm install --frozen-lockfile
pnpm start           # server pengembangan Lumen dengan live reload
pnpm check           # gerbang korpus, terjemahan, dan kesesuaian Lumen
pnpm build           # build produksi terverifikasi penuh
```

Lihat `README.md` pada repositori `website` untuk pengaturan registri dan
gerbang verifikasi rilis.

## Standar kode {#code-standards}

### Rust (kode kompilator) {#rust-compiler-code}

- **Pemformatan**: jalankan `cargo fmt --all` sebelum melakukan komit.
- **Peringatan dan lint**: `RUSTFLAGS="-D warnings" cargo build --workspace --locked`
  dan `cargo clippy --workspace --all-targets` harus tetap bersih.
- **Pengujian**: letakkan pengujian di `tests/` (bukan blok `#[cfg(test)]` sebaris).
  Setiap `pub fn` baru memerlukan komentar rustdoc.
- **Tipe semantik**: gunakan `verum_common::{List, Text, Map, Set, Maybe, Shared}`
  pada batas yang menghadap Verum alih-alih koleksi standar Rust mentah.
- **Penjelajahan terbatas**: jangan gunakan pustaka penumbuh tumpukan (*stack-growing*)
  atau ukuran tumpukan *thread* yang diperbesar untuk mengakali rekursi mendalam;
  gunakan antrean kerja terbatas yang eksplisit dan operasi yang terbatas secara struktural.
- **Intrinsik VBC**: implementasikan primitif bahasa dan pustaka standar sebagai
  intrinsik VBC (bytecode Verum) yang diturunkan langsung di interpreter dan
  backend native — jangan pernah melalui *shim* C/C++ buatan proyek.
- **Kebijakan *panic***: crate pustaka **tidak boleh** mengalami *panic* pada masukan pengguna
  (sebarkan `Result`). Crate biner (`verum_cli`) boleh melaporkan
  galat sistem yang tidak dapat dipulihkan dengan pesan yang jelas.
- **Unsafe**: setiap blok `unsafe` harus disertai komentar `// SAFETY:`
  yang menjustifikasi invarian tersebut.

### Verum (pustaka standar + pengujian) {#verum-stdlib-tests}

- **Tata bahasa**: ikuti `grammar/verum.ebnf` secara ketat (`type Name is ...`,
  `implement`, `mount`, `Heap`, `List`, `Text`, `f"..."`, `@macro(...)`,
  tanpa sintaks makro `!` bergaya Rust).
- **`verum fmt`** sebelum melakukan komit.
- **`verum lint --deny-warnings`** harus lulus.
- **Tipe penyempurnaan** di mana pun invarian bersifat penopang beban (*load-bearing*).
- **Anotasi verifikasi**: profil proyek secara bawaan menggunakan `runtime`
  (`application` dan `systems`) atau `formal` / `certified` (`research`),
  dan `[verify].default_strategy` secara bawaan bernilai `"formal"`;
  anotasikan fungsi pustaka standar yang kritis terhadap keselamatan secara
  eksplisit dengan `@verify(formal)` (atau lebih tinggi).

### Pesan komit {#commit-messages}

```
type(scope): <subject>

<body>

<footer>
```

Tipe: `feat`, `fix`, `perf`, `refactor`, `docs`, `test`, `build`,
`chore`, `ci`. Contoh:

```
feat(verification): route synthesis obligations for @verify(synthesize)

Dispatch synthesis obligations to the synthesis-capable verification
adapter based on obligation classification instead of falling back to
the default refutation path.
```

### Alur pull request {#pull-request-flow}

1. *Fork* repositori.
2. Buat cabang: `feat/short-description` atau `fix/short-description`.
3. Dorong (*push*) sejak dini, tandai sebagai draf.
4. Tanggapi umpan balik peninjauan dalam komit tambahan; biarkan peninjau
   melihat perkembangannya.
5. Jaga agar pesan komit tetap jelas dan mandiri untuk riwayat
   repositori jangka panjang.

**Jangan** melakukan *force-push* ke cabang PR selama peninjauan — tindakan tersebut
menghilangkan konteks diskusi.

### Daftar periksa peninjauan {#review-checklist}

Sebelum meminta peninjauan:

- [ ] `cargo fmt --all -- --check` bersih.
- [ ] `RUSTFLAGS="-D warnings" cargo build --workspace --locked` bersih.
- [ ] `cargo clippy --workspace --all-targets` bersih.
- [ ] `cargo test --workspace --lib --bins` lulus.
- [ ] `cd vcs && make test-l0 test-l1` lulus untuk perubahan bahasa atau pustaka standar.
- [ ] Pesan komit mengikuti format.
- [ ] Perilaku baru memiliki pengujian.
- [ ] Perubahan API publik didokumentasikan (rustdoc dan dokumentasi situs web).

## Lisensi {#licensing}

Verum bersifat sumber terbuka (lihat berkas `LICENSE` repositori dan
`Cargo.toml` *workspace* untuk ketentuan lisensi MIT / Apache-2.0). Dengan
mengirimkan PR, Anda menyatakan kepatuhan terhadap Developer Certificate of
Origin dan setuju untuk melisensikan kontribusi Anda di bawah lisensi proyek.

## Komunikasi {#communication}

- **GitHub**: isu, *pull request*, dan Discussions untuk pertanyaan terbuka.
- **Zulip**: `verum-lang.zulipchat.com` untuk diskusi teknis sehari-hari dan jam konsultasi.
- **Keamanan**: laporkan kerentanan secara pribadi ke `security@verum-lang.org` alih-alih membuka isu publik.

## Kompatibilitas mundur {#backwards-compatibility}

### Sebelum 1.0 {#before-1-0}

Verum masih pra-1.0. **Perubahan yang memutus kompatibilitas (*breaking changes*) dapat terjadi.**
Kami berupaya meminimalkannya dan mengumumkannya dalam catatan rilis;
semver belum dapat diandalkan selama periode pra-1.0.

### Setelah 1.0 {#after-1-0}

Semver stabil. `1.x` tidak akan memutus kontrak API `1.x-1` tanpa
jalur penghentian (*deprecation path*) setidaknya satu rilis minor.

## Proses pengambilan keputusan tim inti {#core-team-decision-process}

- **Konsensus pasif (*lazy consensus*)** untuk perubahan yang tidak kontroversial.
  Biarkan PR terbuka selama 48 jam; tidak ada keberatan → gabungkan (*merge*).
- **Pemungutan suara mayoritas** di antara pengelola inti untuk perubahan ABI
  bahasa / pustaka standar.
- **Persetujuan RFC** diperlukan untuk segala hal yang mengubah tata bahasa,
  sistem tipe, model verifikasi, atau himpunan opcode VBC.

## Ekspektasi {#expectations}

- **Tanggapi peninjauan**: dalam waktu satu minggu jika perubahan sedang
  dalam peninjauan aktif.
- **Kawal isu yang Anda buka**: tutup isu segera setelah terselesaikan;
  perbarui statusnya jika Anda beralih ke hal lain.
- **Sambut pendatang baru**: setiap insinyur Verum dulunya pernah menjadi
  kontributor pertama kali.

## Pengakuan {#recognition}

Kontribusi dicatat dalam riwayat komit dan catatan rilis. Kontribusi yang
menonjol — terutama upaya berkelanjutan pada modul pustaka standar atau
infrastruktur verifikasi — diakui dalam artikel blog rilis.

## Terkait {#related}

- **[Kode etik](/id/docs/community/code-of-conduct)** — standar yang kita
  pegang bersama.
- **[Arsitektur → peta crate](/id/docs/architecture/crate-map)** — apa yang
  dilakukan masing-masing crate.
