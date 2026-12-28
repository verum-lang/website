---
sidebar_position: 1
title: Instalasi
description: "Periksa ketersediaan rilis stabil, pasang build dev untuk Linux, macOS, atau Windows, atau bangun Verum dari kode sumber."
locale: "id"
canonicalId: "getting-started/installation"
canonicalSha256: "93ec1a249a9e1180"
slug: "/id/docs/getting-started/installation"
---

# Instalasi {#installation}

Verum didistribusikan sebagai **satu biner tunggal** — `verum` — yang memuat
kompiler, interpreter bytecode, backend LLVM AOT, server LSP, Studio,
pemformat, dan pelaksana pengujian.

## Unduhan stabil {#stable-downloads}

Belum ada unduhan versi stabil terverifikasi yang tercantum di sini. Coba [build dev](#quick-install-30-seconds) atau [bangun dari kode sumber](#build-from-source).

## Unduh build pengembangan {#quick-install-30-seconds}

Buka [rilis dev](https://github.com/verum-lang/verum/releases/tag/dev). Gunakan [tabel platform](#supported-platforms) untuk menemukan arsip bagi komputer yang akan menjalankan Verum. Unduh arsip beserta berkas `.sha256` pasangannya ke dalam folder kosong. Pertahankan kedua nama berkas tanpa perubahan.

Lanjutkan ke langkah verifikasi untuk [Linux](#linux-x8664), [macOS](#macos-apple-silicon), atau [Windows](#windows-x64). Langkah yang sama berlaku untuk [unduhan stabil](#stable-downloads).

Build `dev` dijadwalkan setiap hari pada pukul 06:00 UTC dan juga dapat dipicu secara manual. Suatu platform mungkin tidak tersedia jika proses build-nya gagal. Berkas berubah di bawah tag yang sama, jadi gunakan [versi tetap](#versioned-releases-once-tagged) jika Anda perlu mereproduksi pemasangan.

:::tip{title="Verifikasi pemasangan Anda dalam 30 detik"}
Setelah `verum` diekstrak atau dibangun, jalankan tiga perintah berikut untuk memastikan rantai alat, pemecah SMT bawaan, dan interpreter Anda siap:

```bash
verum --version              # pastikan versi biner yang aktif
verum doctor                 # periksa rantai alat, arsip stdlib, dan kesehatan lingkungan
verum run --interp hello.vr  # jalankan skrip minimal (lihat Hello World)
```

Gunakan `verum doctor --strict` di CI untuk gagal saat ada peringatan, atau `verum doctor --json` untuk keluaran yang dapat dibaca mesin.
:::

## Platform yang didukung {#supported-platforms}

Di Linux, jalankan `uname -m`. Pilih `x86_64` untuk x64 dan `aarch64` untuk ARM64. Di macOS, periksa chip atau prosesor pada **About This Mac**. Di Windows, periksa **System type** di **Settings → System → About**. Windows ARM64 bersifat eksperimental.

| Platform | Target triple | Build dev |
|----------|---------------|-----------|
| Linux x86_64 | `x86_64-unknown-linux-gnu` | Harian |
| Linux aarch64 | `aarch64-unknown-linux-gnu` | Harian |
| macOS Apple Silicon | `aarch64-apple-darwin` | Harian |
| macOS Intel | `x86_64-apple-darwin` | Harian |
| Windows x64 | `x86_64-pc-windows-msvc` | Harian |
| Windows ARM64 | `aarch64-pc-windows-msvc` | Eksperimental |
| Linux musl / lainnya | — | Bangun dari kode sumber |

Apa pun di luar matriks ini memerlukan [pembangunan dari kode sumber](#build-from-source).

### Pustaka yang ditautkan oleh biner `verum` itu sendiri {#what-the-verum-binary-itself-links-against}

**CLI host `verum` dan interpreter-nya boleh menggunakan libc dan pustaka sistem
dasar**. Persyaratan penerapannya adalah bahwa alat yang diunduh berjalan pada
pemasangan bersih OS target yang terdokumentasi didukung, tanpa
pustaka pihak ketiga yang dipasang secara terpisah. Kontrak tanpa libc (*zero-libc*) yang ketat
berlaku untuk [program AOT hasil kompilasi](#what-programs-compiled-by-verum-build-link-against).

[Alur kerja build biner](https://github.com/verum-lang/verum/blob/main/.github/workflows/build-verum.yml) yang dapat digunakan ulang
menggunakan target host Rust GNU/Linux dan MSVC/Windows biasa. Hal ini tidak
menetapkan versi minimum glibc universal maupun membuktikan portabilitas pada
sistem bersih. Dependensi harus diperiksa pada aset yang tepat:

| Platform | Pemeriksaan kompatibilitas CLI |
|----------|--------------------------------|
| Linux | Bandingkan interpreter ELF, pustaka `NEEDED`, dan versi simbol (`readelf -l`, `readelf -d`, `readelf --version-info`) dengan garis dasar distribusi yang didukung. |
| macOS | Periksa impor `otool -L` dan target penerapan (*deployment target*). Pustaka sistem boleh digunakan; jalur Homebrew eksternal tidak boleh disyaratkan pada pemasangan bersih. |
| Windows | Periksa impor PE (`dumpbin /imports`) terhadap garis dasar Windows yang didukung. Penggunaan CRT diizinkan untuk CLI, tetapi ketersediaan setiap komponen runtime yang diimpor harus diverifikasi. |

Temuan dependensi khusus rilis termasuk dalam
[laporan inspeksi artefak](https://github.com/verum-lang/verum/blob/main/docs/architecture/no-libc-dev-artifacts-2026-10-04.json),
yang mengidentifikasi unduhan yang diperiksa. Aset bergulir (*rolling*) dapat berubah;
periksa biner tepat yang hendak Anda distribusikan. Eksekutabel yang dikemas
saja tidak membuktikan kompatibilitas dengan OS yang bersih.

Impor Homebrew absolut menggagalkan persyaratan macOS bersih. Di Linux,
bandingkan versi simbol glibc yang diperlukan dan pustaka bersama lainnya dengan
distribusi target. Di Windows, verifikasi ketersediaan CRT pada
garis dasar yang didukung; mensyaratkan pemasangan redistributable terpisah
menggagalkan persyaratan penerapan.

Pembangunan dari sumber memerlukan alat host yang tercantum [di bawah](#build-from-source);
alat build tersebut bukanlah persyaratan runtime pengguna akhir. Halaman
[arsitektur](/id/docs/architecture/no-libc-architecture) memisahkan
pemeriksaan kompatibilitas CLI dari pemeriksaan ketat AOT hasil kompilasi.

Backend SMT dibundel di dalam biner dan dirutekan melalui profil kapabilitas
([Perutean SMT](/id/docs/verification/smt-routing)); tidak diperlukan pemasangan pemecah terpisah
untuk alur kerja bawaan. Pasang pembukti eksternal yang dipilih saat menjalankan
`verum audit --external-prover-replay`. Pilihan bawaannya adalah Lean 4,
Coq / Rocq, dan Isabelle/HOL. [Verifikasi pembukti eksternal](/id/docs/architecture/external-prover-verification)

### Pustaka yang ditautkan oleh program hasil kompilasi `verum build` {#what-programs-compiled-by-verum-build-link-against}

Program AOT yang dihasilkan harus mematuhi batas runtime yang ketat berikut:

| Target | Batas runtime yang disyaratkan | Titik masuk |
|--------|---------------------------------|-------------|
| Linux | Syscall kernel langsung, tanpa libc | `_start` |
| macOS | `libSystem.B.dylib`; kerangka kerja GPU yang digunakan secara eksplisit menambah dependensi | `main` |
| Windows | `ntdll.dll` + `kernel32.dll`, tanpa MSVC CRT / UCRT | `mainCRTStartup` |
| FreeBSD | Syscall kernel langsung, tanpa libc | `_start` |
| Embedded / bare-metal | Tanpa runtime OS | Ditentukan oleh papan (skrip penaut `ENTRY` atau `[linker].entry_point`) |
| WASM-WASI | Impor host WASI | `_start` |

`NoLibcConfig` mendeskripsikan konfigurasi penaut asli, tetapi beberapa
tautan pengemudi kompiler masih dapat menggunakan pustaka bawaan, dan jalur terminal
masih menyisakan pekerjaan migrasi khusus target. Pencetakan numerik biasa menggunakan
pemformat milik sendiri dan penulis umum yang sadar target; pemeriksaan kode terhasilkan
yang terfokus tidak mensertifikasi setiap jalur runtime atau biner yang diterbitkan. Memilih AOT
atau `--static-link` oleh karena itu tidak membuktikan kesesuaian tanpa libc. Audit
keluaran aktual menggunakan [prosedur verifikasi](/id/docs/architecture/no-libc-architecture#5-verification-procedure).
Klaim ELF statis mengharuskan pemeriksaan ELF yang dihasilkan, bukan ekstrapolasi
dari target triple atau kompilasi yang berhasil.

## Verifikasi dan ekstrak arsip {#dev-builds-rolling-release}

Buka terminal di folder yang berisi kedua berkas tersebut. Jalankan blok perintah untuk sistem Anda. Perintah ini memeriksa SHA-256 dan nama berkas arsip, mengekstrak ke folder baru `verum-bin`, dan menjalankan salinan tersebut secara langsung. Cara ini menghindari pengujian salinan lama di `PATH` secara tidak sengaja.

Jika checksum gagal, hentikan. Unduh ulang kedua berkas dari rilis yang sama. Checksum yang cocok memeriksa integritas berkas, namun tidak dapat membuktikan siapa yang menerbitkan berkas tersebut.

### Linux (x86-64, ARM64) {#linux-x8664}

```bash
(
  set -e
  set -- verum-*-*-unknown-linux-gnu.tar.gz
  [ "$#" = 1 ] && [ -f "$1" ] || { echo "Expected one archive"; exit 1; }
  hash=$(sha256sum "$1")
  hash=${hash%% *}
  entry=$(cat "$1.sha256")
  entry=${entry%$'\r'}
  [ "$entry" = "$hash  $1" ] || [ "$entry" = "$hash *$1" ] || {
    echo "SHA-256 mismatch"
    exit 1
  }
  mkdir verum-bin
  tar -xzf "$1" -C verum-bin verum
  ./verum-bin/verum --version
)
```

### macOS (Apple Silicon, Intel) {#macos-apple-silicon}

```bash
(
  set -e
  set -- verum-*-*-apple-darwin.tar.gz
  [ "$#" = 1 ] && [ -f "$1" ] || { echo "Expected one archive"; exit 1; }
  hash=$(shasum -a 256 "$1")
  hash=${hash%% *}
  entry=$(cat "$1.sha256")
  entry=${entry%$'\r'}
  [ "$entry" = "$hash  $1" ] || [ "$entry" = "$hash *$1" ] || {
    echo "SHA-256 mismatch"
    exit 1
  }
  mkdir verum-bin
  tar -xzf "$1" -C verum-bin verum
  ./verum-bin/verum --version
)
```

### Windows (PowerShell, x64, ARM64) {#windows-x64}

```powershell
& {
    $ErrorActionPreference = 'Stop'
    $files = @(Get-ChildItem -File -Filter 'verum-*-*-pc-windows-msvc.zip')
    if ($files.Count -ne 1) { throw 'Expected one archive' }
    $name = $files[0].Name
    $hash = (Get-FileHash -LiteralPath $name -Algorithm SHA256).Hash.ToLowerInvariant()
    $entry = (Get-Content -LiteralPath "$name.sha256" -Raw).TrimEnd()
    if ($entry -cnotin @("$hash  $name", "$hash *$name")) {
        throw 'SHA-256 mismatch'
    }
    New-Item -ItemType Directory -Path verum-bin | Out-Null
    Expand-Archive -LiteralPath $name -DestinationPath verum-bin
    & .\verum-bin\verum.exe --version
}
```

### Aktifkan dan perbarui Verum {#staying-current}

Untuk arsip stabil, `--version` seharusnya mencetak tag tanpa awalan `v`, misalnya `verum X.Y.Z`. Untuk menggunakan `verum` dari direktori mana saja, tambahkan jalur absolut `verum-bin` ke `PATH` dan buka terminal baru.

Periksa `command -v verum` di Linux atau macOS, atau `Get-Command verum -All` di PowerShell. Jika salinan lain muncul lebih dulu, perbaiki urutan direktori pada `PATH` lalu jalankan `verum --version` kembali.

Untuk memperbarui, ulangi pemeriksaan di folder baru dan alihkan `PATH` setelah eksekutabel baru berfungsi.

## Bangun dari kode sumber {#build-from-source}

Jalur ini mengompilasi toolchain sendiri. Gunakan jalur ini untuk platform di luar
[matriks prabangun](#supported-platforms), untuk referensi stabil yang disematkan,
atau untuk mengembangkan kompiler. Kompiler Verum
ditulis dalam bahasa host dan menggunakan fitur tidak stabil yang memerlukan
toolchain **nightly**. Setelah memasang prasyarat host di bawah ini,
`cargo build` mengelola pembangunan kompiler dan penyiapan LLVM. Otomatisasi
build ini tidak berarti bahwa eksekutabel yang dihasilkan bebas dari
dependensi pustaka bersama.

### 1. Pasang prasyarat {#1-install-prerequisites}

Pembangunan Verum hanya memerlukan toolchain Rust dan perangkat dasar
build C/C++ standar — `cargo build` akan menarik semua hal lainnya
(termasuk pembangunan LLVM dari sumber) secara otomatis pada kali pertama.

| Alat | Versi | Catatan |
|------|-------|---------|
| **Rust nightly** | Kanal tepat yang disematkan di [`rust-toolchain.toml`](https://github.com/verum-lang/verum/blob/main/rust-toolchain.toml) | `cargo` membaca berkas toolchain dan mengunduh nightly yang tepat secara otomatis saat pertama kali Anda membangun. |
| **Kompiler C++** | clang 12+, gcc 9+, atau MSVC 2019+ | |
| **CMake** | 3.20+ | |
| **Ninja** | disarankan (Make juga berfungsi) | Build jauh lebih cepat. |
| **Git** | 2.30+ | Digunakan untuk pengambilan submodul dan dependensi asli yang dikloning otomatis. |
| **Disk** | ~50 GB ruang kosong | Sebagian besar merupakan status build sementara; ukuran pohon akhir sekitar ~3 GB. |
| **RAM** | 16 GB disarankan | Puncak langkah penautan memerlukan ~12–14 GB. |

#### Pemasangan per platform {#per-platform-install}

**Ubuntu / Debian (22.04+):**

```bash
sudo apt update
sudo apt install -y \
    build-essential cmake ninja-build git pkg-config \
    libzstd-dev libxml2-dev libssl-dev curl
```

**Fedora / RHEL 9+:**

```bash
sudo dnf install -y \
    @development-tools cmake ninja-build git pkgconf-pkg-config \
    libzstd-devel libxml2-devel openssl-devel curl
```

**Arch Linux:**

```bash
sudo pacman -S --needed base-devel cmake ninja git pkgconf zstd libxml2 openssl curl
```

**macOS (Homebrew):**

```bash
xcode-select --install        # toolchain C/C++ Apple
brew install cmake ninja git zstd
```

Apple Command Line Tools menyediakan `clang`, `make`, `ar`, dan sebagainya;
Homebrew menyediakan sisanya. macOS sudah menyertakan `git` dan `curl`.

**Windows:**

Build MSVC asli tidak didukung oleh skrip build asli
di dalam repo. Gunakan **WSL2** dengan salah satu resep Linux di atas (disarankan)
atau **MSYS2 / Git-Bash** dengan paket-paket berikut:

```bash
pacman -S --needed mingw-w64-x86_64-gcc mingw-w64-x86_64-cmake \
    mingw-w64-x86_64-ninja git pkgconf zstd
```

Jika Anda ingin menghindari pembangunan LLVM dalam pohon di Windows sepenuhnya,
arahkan build ke pohon LLVM prakompilasi melalui variabel lingkungan `VERUM_LLVM_DIR`
(lihat [pemecahan masalah](#troubleshooting)).

#### Pasang rustup + nightly {#install-rustup-nightly}

Jika Anda belum memiliki `rustup`:

```bash
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh
source $HOME/.cargo/env
```

Setelah `rustup` terpasang, `cargo` membaca `rust-toolchain.toml` dari
akar repo dan mengunduh kanal nightly yang tepat
secara otomatis saat pertama kali Anda membangun — tidak perlu langkah
`rustup default nightly` secara manual. Berkas toolchain tersebut juga
menyematkan komponen yang tepat (`rustfmt`, `clippy`, `rust-src`,
`rust-analyzer`) sehingga integrasi editor berfungsi tanpa pengaturan tambahan.

### 2. Kloning beserta submodul {#2-clone-with-submodules}

Repositori menyimpan sumber pemecah SMT yang dibundel serta beberapa
pustaka asli lainnya sebagai submodul Git. Kloning dengan `--recursive` agar semuanya ikut terambil:

```bash
git clone --recursive https://github.com/verum-lang/verum
cd verum
```

Jika Anda sudah mengkloning tanpa `--recursive`:

```bash
git submodule update --init --recursive
```

### 3. Bangun & pasang kompiler Verum {#3-build-install-the-verum-compiler}

Pilih salah satu jalur — keduanya menghasilkan biner yang sama, hanya berbeda pada
apakah `cargo` meletakkannya ke `$PATH` Anda secara otomatis.

**Opsi A — `cargo install` (disarankan):** menempatkan biner
ke `~/.cargo/bin` (yang sudah ditambahkan `rustup` ke `$PATH` Anda).

```bash
cargo install --path crates/verum_cli --force
```

`--force` menimpa pemasangan sebelumnya dengan biner yang baru
dibangun; hilangkan bendera tersebut jika ini pertama kalinya Anda menjalankan.

**Opsi B — `cargo build` + pemasangan manual:** menyimpan biner
di bawah `target/release/` dan membiarkan Anda menyalinnya ke lokasi pilihan.

```bash
cargo build --release -p verum_cli
sudo install -m755 ./target/release/verum /usr/local/bin/verum

# Atau, varian tanpa sudo:
mkdir -p ~/.local/bin
install -m755 ./target/release/verum ~/.local/bin/verum
echo 'export PATH="$HOME/.local/bin:$PATH"' >> ~/.bashrc   # atau ~/.zshrc
```

Kedua jalur melakukan pekerjaan ujung-ke-ujung yang sama pada kali pertama:

- pemecah SMT yang dibundel dikompilasi dan ditautkan secara statis;
- dependensi LLVM asli dibangun dan dipasang di dalam pohon
  secara otomatis (~30–60 menit pada mesin 4 inti, sepenuhnya senyap kecuali
  baris `warning:` dari cargo);
- setiap crate ruang kerja dikompilasi dengan set fitur bawaan
  lengkap (`default = ["runtime", "embedded-aot", "embedded-studio"]`,
  di mana `runtime` mengaktifkan `parallel-compilation`, `incremental`,
  `profiling`, `verification`, `distributed-cache`, `redis-cache`,
  dan `ipfs`).

Setiap kemampuan yang terlihat oleh pengguna — termasuk mesin SMT yang
dibundel (`verum_smt`), codegen LLVM AOT tertanam (`embedded-aot`), dan Verum
Studio tertanam (`embedded-studio`) — AKTIF secara bawaan. Menghilangkan
`embedded-aot` atau `embedded-studio` membangun CLI tanpa kompilasi AOT
bawaan atau Studio, sehingga memerlukan biner pendamping `verum-aot` /
`verum-studio` jika Anda masih memerlukan fitur-fitur tersebut.

Perkirakan **10–25 menit** untuk ruang kerja Rust itu sendiri, di luar
pembangunan LLVM satu kali. Build berikutnya menggunakan ulang dependensi yang tidak berubah.
Perubahan pada kompiler atau pustaka standar dapat membangun ulang arsip pustaka standar
yang disematkan, sehingga build inkremental tetap dapat memakan waktu cukup lama.

### 4. Verifikasi {#4-verify}

```bash
verum --version
verum info --all
```

Periksa apakah `verum info --all` mencetak versi LLVM 23.1.8 yang ditautkan dan
ringkasan komponen.

### Build fitur Cargo kustom {#custom-cargo-feature-builds}

`verum_cli` mendefinisikan `default = ["runtime", "embedded-aot", "embedded-studio"]`,
di mana `runtime` mengaktifkan `parallel-compilation`, `incremental`,
`profiling`, `verification`, `distributed-cache`, `redis-cache`, dan `ipfs`.
Mesin verifikasi formal (`verum_smt`) merupakan dependensi tanpa syarat dari
`verum_cli`, sedangkan codegen LLVM AOT (`verum_codegen`, `verum_llvm`,
`verum_llvm_sys`, `verum_compiler/aot`) bersifat opsional di balik
`embedded-aot` dan Verum Studio (`verum_workbench`) bersifat opsional di balik
`embedded-studio`. Menghilangkan `embedded-aot` atau `embedded-studio`
membangun CLI tanpa kompilasi AOT bawaan atau Studio (memerlukan biner
pendamping `verum-aot` / `verum-studio` jika Anda menggunakan alur kerja
tersebut).

Untuk mengecualikan fitur singgahan terdistribusi, Redis, dan IPFS opsional
sambil tetap mempertahankan codegen AOT bawaan dan Studio, teruskan
`--no-default-features` dan aktifkan fitur persis yang Anda inginkan:

```bash
cargo build --release -p verum_cli \
    --no-default-features \
    --features embedded-aot,embedded-studio,parallel-compilation,incremental,profiling
```

Hilangkan `embedded-aot` jika Anda sengaja menginginkan CLI host khusus
interpreter tanpa LLVM, atau pertahankan `embedded-aot` dan arahkan
`VERUM_LLVM_DIR` ke instalasi LLVM 23.1.8 prakompilasi untuk melewati
pembangunan LLVM dalam pohon.

## Pilih rilis {#versioned-releases-once-tagged}

Buka [rilis Verum](https://github.com/verum-lang/verum/releases) dan pilih versi tetap seperti `vX.Y.Z`. Tag dengan akhiran seperti `-rc.1` menandakan prarilis. Build `dev` berubah dari waktu ke waktu. Untuk pemasangan yang dapat direproduksi, catat tag persis, target triple, dan checksum arsip.

Ketika rilis menyertakan `downloads.json`, periksa apakah `channel` adalah `stable` dan `tag` cocok dengan versi yang dipilih. Di dalam `downloads`, pilih entri untuk OS dan CPU Anda. Entri dengan `experimental: true` masih memiliki dukungan eksperimental, bahkan dalam rilis stabil.

```
verum-<tag>-<triple>.tar.gz      # Linux / macOS
verum-<tag>-<triple>.zip         # Windows
```

Unduh berkas yang dinamai oleh `filename`. Bandingkan SHA-256-nya dengan `sha256` atau `SHA256SUMS` sebelum mengekstraknya. `stdlib_sha256` mengidentifikasi pustaka standar yang disematkan dalam eksekutabel. Laporan paket `<filename>.stdlib.json` mencatat pemeriksaan arsip, eksekusi skrip, dan diagnostik untuk skrip yang tidak valid.

## Verifikasi pemasangan {#verify-the-install}

Bandingkan versi yang kini ada di `PATH` dengan versi yang Anda periksa setelah ekstraksi. `verum info --all` mencantumkan komponen kompiler, fitur, dan versi LLVM yang ditautkan. Gunakan `--features` atau `--llvm` dengan `verum info` untuk laporan yang lebih ringkas.

```bash
verum --version
verum info --all
```

### Periksa kesehatan instalasi {#check-installation-health}

Jalankan `verum doctor` di direktori proyek. Perintah ini memeriksa instalasi, singgahan, penyimpanan konten, dan sintaks izin. Perintah ini hanya membaca `verum.lock` di direktori saat ini. Tanpa berkas tersebut, `project_lockfile` melaporkan lulus dengan catatan bahwa pemeriksaan dilewati.

```bash
verum doctor
verum doctor --json --strict
```

Untuk CI, urai satu objek JSON per baris. Setiap pemeriksaan memiliki `id`, `status`, dan `summary`, serta dapat menyertakan `hint`. Peringatan seperti berkas pengunci yang tidak dapat dibaca biasanya membiarkan kode keluar pada `0`. Dengan `--strict`, nilainya menjadi `1`. Pemeriksaan yang gagal mengembalikan `2` pada kedua mode.

[Kesehatan dan diagnostik CLI](/id/docs/tooling/cli#health-diagnostics-verum-doctor)

### Diagnosis tumpukan verifikasi {#diagnose-the-verification-stack}

Jalankan `verum smt-info` untuk memeriksa mesin yang tersedia, kapabilitas, dan strategi. `verum smt-info --json` mengembalikan satu objek JSON. Periksa `engines` dan `capabilities` sebelum menyelidiki fitur yang hilang. Laporan ini tidak memeriksa pembuktian proyek atau menampilkan pengaturan batas waktunya.

```bash
verum smt-info
verum smt-info --json
```

## Pelengkapan shell {#shell-completions}

```bash
# bash
verum completions bash | sudo tee /etc/bash_completion.d/verum > /dev/null

# zsh — pasang sekali ke direktori mana pun di $fpath
verum completions zsh > "${fpath[1]}/_verum"

# fish
verum completions fish > ~/.config/fish/completions/verum.fish

# PowerShell
verum completions powershell >> $PROFILE
```

`verum completions` menerima salah satu dari `bash`, `zsh`, `fish`,
`powershell`, dan `elvish`. Jalankan `verum completions --help` untuk memeriksa
pilihan yang didukung oleh biner terpasang Anda.

## Kompilasi silang program Verum {#cross-compiling-verum-programs}

Pada proyek, `--target`, `--target-cpu`, dan `--target-features` menggantikan masing-masing bidang terkait di `[llvm]` secara terpisah. Bagian `[cross_compile]` tidak memilih target, sysroot, atau penaut.

Gunakan `--emit-obj` untuk memeriksa objek yang dapat direlokasi sebelum penautan. Contoh WASI berakhir setelah objek dibuat. Untuk menghasilkan modul yang dapat dijalankan, lakukan penautan terpisah dengan kode awal yang sesuai.

```bash
verum build --target aarch64-unknown-linux-gnu --emit-obj -o target/linux.o
verum build --target wasm32-wasi --emit-obj -o target/wasi.o
```

ELF statis tanpa sistem operasi memerlukan skrip penaut dan berkas objek awal khusus papan. Lihat [Kompilasi silang](/id/docs/tooling/build-system#cross-compilation).

## Manifes proyek (`verum.toml`) {#project-manifest-verum-toml}

Proyek menggunakan manifes `verum.toml` (`Verum.toml` kapital
juga diterima pada sistem berkas peka huruf besar/kecil). Bagian tingkat atasnya
adalah `[cog]`, bukan `[verum]`:

```toml
[cog]
name = "my-project"
version = "0.1.0"
description = "Example project"

[language]
profile = "application"          # application | systems | research

[dependencies]
# contoh: http = "1.0"

[verify]
default_strategy = "static"      # runtime | static | fast | formal | proof | thorough | reliable | certified | synthesize
solver_timeout_ms = 5000

[llvm]
# target_triple = "riscv32-unknown-elf"
# target_cpu = "generic-rv32"
# target_features = "+m,+c"

[profile.release]
# opt_level = 3
# verification = "runtime"
```

Bagian aktif lainnya mencakup `[dev_dependencies]`, `[build_dependencies]`,
`[features]`, `[profile]`, `[workspace]`, `[lsp]`, `[registry]`,
`[linker]` (termasuk `[linker].lto = "thin" | "full"`), `[types]`,
`[runtime]`, `[codegen]`, `[meta]`, `[protocols]`, `[context]`,
`[safety]`, `[test]`, dan `[debug]`. Hanya kolom yang Anda timpa yang perlu
dicantumkan; nilai bawaan sudah tersedia di dalamnya.

Parser manifes juga menerima `[optimization]`, `[lto]`, `[pgo]`,
`[cross_compile]`, dan kunci `[build]` berwawasan ke depan (`target`,
`opt_level`, `incremental`, `lto`, `codegen_units`, `panic`), yang saat ini
belum aktif di codegen — gunakan `[profile.*]`, `[llvm].target_triple`
(atau `--target` CLI), dan `[linker].lto` untuk kontrol optimasi, target,
dan LTO yang aktif. Di dalam `[build]`, `strict_codegen` dan
`windows_subsystem` sudah terhubung secara aktif ke dalam pipeline build.

Menyematkan versi toolchain `verum` tertentu di dalam `verum.toml` tidak
didukung — sematkan biner pada lapisan instalasi sebagai gantinya.

## Integrasi IDE {#ide-integration}

### VS Code {#vs-code}

Pasang [Verum for VS Code](https://marketplace.visualstudio.com/items?itemName=MaximSereda.verum-vscode) dari Marketplace atau jalankan perintah berikut di terminal. Ekstensi ini memerlukan VS Code 1.150 atau lebih baru.

```bash
code --install-extension MaximSereda.verum-vscode
```

Ekstensi ini mendeteksi `verum` di `$PATH` secara otomatis dan menjalankan `verum lsp`
pada setiap berkas `.vr`. Lihat **[Ekstensi VS Code](/id/docs/tooling/vscode-extension)**
untuk daftar fitur lengkap, perintah, konfigurasi, dan
pemecahan masalah.

### Neovim (nvim-lspconfig) {#neovim-nvim-lspconfig}

```lua
require('lspconfig').verum = {
  default_config = {
    cmd = { 'verum', 'lsp' },
    filetypes = { 'verum' },
    root_dir = require('lspconfig.util').root_pattern('Verum.toml', 'verum.toml'),
    settings = {
      verum = {
        verify = { strategy = 'static' },
        inlayHints = { refinements = true, contexts = true },
      },
    },
  },
}

vim.filetype.add({ extension = { vr = 'verum' } })
```

### Emacs (lsp-mode) {#emacs-lsp-mode}

```elisp
(add-to-list 'lsp-language-id-configuration '(verum-mode . "verum"))
(lsp-register-client
 (make-lsp-client :new-connection (lsp-stdio-connection '("verum" "lsp"))
                  :major-modes '(verum-mode)
                  :server-id 'verum))
```

### Helix {#helix}

```toml
# ~/.config/helix/languages.toml
[[language]]
name = "verum"
file-types = ["vr"]
language-servers = ["verum-lsp"]

[language-server.verum-lsp]
command = "verum"
args = ["lsp"]
```

## Hapus pemasangan {#uninstall}

Untuk pemasangan arsip, hapus jalur ke `verum-bin` dari `PATH`. Pastikan folder tersebut hanya berisi berkas hasil ekstraksi sebelum menghapusnya. Untuk pemasangan Cargo, gunakan `cargo uninstall verum_cli`. Jika Anda menyalin biner secara manual, periksa jalurnya dan hapus salinan tersebut saja.

Direktori pengguna `~/.verum/` tetap ada setelah menghapus kompiler.
Direktori ini dapat menyimpan pengaturan, kunci penandatanganan, statistik verifikasi, singgahan
(termasuk eksekutabel skrip terkompilasi), serta SDK sumber pustaka standar opsional
yang dipasang dengan `verum stdlib install`. Simpan pengaturan atau kunci apa pun
yang Anda butuhkan sebelum menghapus direktori tersebut. Berkas sumber proyek berada
di direktorinya masing-masing.

## Pemecahan masalah {#troubleshooting}

### `404: Not Found` pada URL arsip rilis {#404-not-found-on-the-release-archive-url}

Periksa tag dan nama berkas persis pada [halaman rilis](https://github.com/verum-lang/verum/releases). Suatu arsip dapat tidak tersedia meskipun tag-nya ada. Jika platform Anda tidak tersedia, gunakan [pembangunan dari kode sumber](#build-from-source).

### `error: failed to download \`rustc nightly-...\`` {#error-failed-to-download-rustc-nightly}

Berkas `rust-toolchain.toml` di repo menyematkan kanal nightly dan
`rustup` akan mencoba mengunduhnya pada build pertama. Jika unduhan
gagal:

* Pastikan `rustup` sudah terpasang (`rustup --version`).
* Pastikan `rustup` dapat menjangkau `https://static.rust-lang.org` (hambatan
  proksi / firewall perusahaan).
* Coba pemasangan manual: `rustup toolchain install nightly`.

### Build asli gagal di tengah jalan {#native-build-fails-partway-through}

`cargo build` pertama menjalankan build LLVM dalam pohon secara otomatis.
Jika gagal, biasanya hal itu menunjukkan prasyarat yang hilang, bukan
bug pada Verum. Kegagalan umum dan apa yang perlu dipasang:

* `cmake: command not found` — pasang CMake (3.20+) sesuai
  resep per platform pada langkah 1.
* `ninja: command not found` — pasang Ninja (atau gunakan `gmake`
  / `make`; CMake akan beralih ke sana).
* `c++: command not found` / `error: invalid C++ compiler` — pasang
  toolchain C++ platform (`build-essential` di turunan Debian,
  `xcode-select --install` di macOS, `mingw-w64-x86_64-gcc` dari MSYS2
  di Windows).
* `No space left on device` — build LLVM membutuhkan ~50 GB
  ruang disk sementara; bersihkan `target/` dan `llvm/build/` lalu bebaskan ruang.
* Build mati saat penautan oleh OOM killer — atur
  `CMAKE_BUILD_PARALLEL_LEVEL=2` (atau lebih rendah) sebelum `cargo build` untuk
  membatasi memori langkah penautan paralel.

Jika LLVM selesai dipasang tetapi build masih mengeluh:

```bash
ls llvm/install/bin/llvm-config   # seharusnya ada
```

`llvm-config` yang hilang setelah build otomatis berarti skrip
keluar lebih awal. Periksa `llvm/build.log` untuk mengetahui alasannya dan jalankan ulang
`cargo build` setelah memperbaikinya; build berlanjut dari titik
terakhir sebelum berhenti.

### Mengarahkan build ke LLVM prakompilasi {#pointing-the-build-at-a-prebuilt-llvm}

Jika Anda sudah memiliki pohon LLVM 23.1.8 yang kompatibel dengan Verum (sesuai
konfigurasi proyek / target / `MinSizeRel` pada `llvm/llvm.toml`),
lewati build otomatis dengan mengekspor `VERUM_LLVM_DIR`:

```bash
VERUM_LLVM_DIR=/path/to/your/llvm/install \
  cargo build --release -p verum_cli
```

Atur `VERUM_LLVM_DIR` ke jalur instalasi absolut. Pastikan `bin/llvm-config --version` di direktori tersebut melaporkan tepat `23.1.8`. Header, pustaka statis, dan perkakas harus berasal dari rilis yang sama. Untuk pipeline bitcode eksternal, `VERUM_LLVM_BIN_DIR` dapat memilih direktori terpisah yang berisi `llvm-link`, `opt`, dan `llc` yang cocok.

### Linux: `GLIBC_2.xx not found` {#linux-glibc2-xx-not-found}

Galat ini mengidentifikasi dependensi dari eksekutabel host yang diunduh.
Periksa aset persis tersebut dengan `readelf --version-info` dan `readelf -d`;
tidak ada versi minimum glibc universal yang ditetapkan untuk semua build bergulir.
Gunakan build host yang kompatibel atau [bangun dari kode sumber](#build-from-source)
dengan toolchain sistem Anda. Matriks rilis saat ini memiliki triple GNU/Linux,
bukan aset musl terpisah. Dependensi libc CLI host diizinkan;
versi simbolnya harus sesuai dengan garis dasar OS yang diumumkan. Ini terpisah
dari [persyaratan ketat tanpa libc untuk program AOT hasil kompilasi](/id/docs/architecture/no-libc-architecture).

### macOS: "cannot be opened because the developer cannot be verified" {#macos-cannot-be-opened-because-the-developer-cannot-be-verified}

Biarkan Gatekeeper tetap aktif. Jika macOS tidak dapat memverifikasi pengembang, tinjau [panduan Apple](https://support.apple.com/en-us/102445). Jika Anda tidak dapat memastikan sumbernya, biarkan biner tidak dibuka dan [bangun dari kode sumber](#build-from-source).

### `verum: command not found` {#verum-command-not-found}

Uji eksekutabel lokal dengan `./verum-bin/verum --version` atau `.\verum-bin\verum.exe --version` di PowerShell. Jika itu berfungsi, periksa [PATH](#staying-current) Anda.

### Verifikasi SMT melebihi batas waktu {#smt-verification-times-out}

Naikkan batas waktu per kewajiban di manifes Anda:

```toml
[verify]
solver_timeout_ms = 10000
```

teruskan batas waktu CLI yang lebih tinggi dalam detik
(`verum verify --timeout 180`, bawaan `120` dtk), atau anotasikan satu fungsi
dengan `timeout` (dalam milidetik):

```verum
@verify(formal, timeout = 10000)
fn hard_to_prove() { ... }
```

### Proksi perusahaan memblokir unduhan {#corporate-proxy-blocks-the-download}

`curl` menghormati `https_proxy` / `HTTPS_PROXY`:

```bash
https_proxy=http://proxy.corp:3128 \
  curl -LO https://github.com/verum-lang/verum/releases/download/dev/verum-dev-x86_64-unknown-linux-gnu.tar.gz
```

Hal yang sama berlaku untuk `cargo` / `rustup` — keduanya menghormati variabel
lingkungan standar `HTTPS_PROXY` untuk mengambil crate dan toolchain.

## Langkah selanjutnya {#next-steps}

- **[Halo, Dunia](/id/docs/getting-started/hello-world)** — tulis dan
  jalankan program pertama Anda.
- **[Model Mental & Batu Rosetta](/id/docs/getting-started/mental-model)** —
  peta sintaks berdampingan dari Rust, TypeScript, Go, dan C++ serta
  lima pergeseran paradigma inti.
- **[Tur Bahasa](/id/docs/getting-started/tour)** — fitur-fitur
  utama dalam konteksnya.
- **[Struktur Proyek](/id/docs/getting-started/project-structure)** —
  `verum.toml`, modul, paket cog, tata letak ruang kerja.
- **[Referensi CLI](/id/docs/reference/cli-commands)** — setiap
  subperintah dan bendera yang tersedia.
