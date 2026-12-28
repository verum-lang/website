---
sidebar_position: 2
title: Sistem Build
description: "Dokumentasi Verum: Sistem Build."
locale: "id"
canonicalId: "tooling/build-system"
canonicalSha256: "124e260b014778c0"
slug: "/id/docs/tooling/build-system"
---

# Sistem Build {#build-system}

`verum build` menjalankan alur kompilasi lengkap (lihat
[arsitektur](/id/docs/architecture/compilation-pipeline)) dengan eksekusi inkremental
dan paralel.

## Mulai cepat {#quick-start}

Verifikasi modul mandiri minimal dengan konstanta waktu kompilasi (`const`) dan
metadata sumber (`@file()`) menggunakan `verum run --interp` atau `verum build`:

```verum
const PROFILE_TIER: Int = 1;

fn main() {
    assert_eq(PROFILE_TIER, 1);
    assert(@file().len() > 0);
    print(f"build-system ok: tier={PROFILE_TIER}");
}
```

## Profil {#profiles}

Tiga profil bawaan:

- **`dev`** (bawaan) — kompilasi cepat, info debug, CBGR aktif, `@verify(runtime)`.
- **`release`** — LLVM `-O3` (bawaan), LTO opsional (`--lto` / `[linker].lto`), CBGR yang dipromosikan pelolosan (`--cbgr` / `[cbgr]`).
- **`bench`** — optimasi rilis dengan simbol debug dipertahankan untuk pemrofilan.

### Perbandingan profil {#profile-comparison}

| Profil | Pemanggilan | Optimasi | Info debug | Default CBGR & verifikasi |
|---|---|---|---|---|
| `dev` | `verum build` | Kompilasi cepat (`opt_level = 0`) | Aktif | Pemeriksaan CBGR penuh, `@verify(runtime)` |
| `release` | `verum build --release` | `-O3` (bawaan) + `--lto` / `[linker].lto` | Nonaktif | CBGR yang dipromosikan pelolosan |
| `bench` | `verum bench` | `-O3` | Aktif (untuk *profiler*) | Optimasi rilis dengan tabel simbol |

Bahkan dengan `opt_level = 0`, `verum build --release` menggunakan `[profile.release.linker]` dan menulis berkas yang dapat dieksekusi ke `target/release/`. Profil `dev` menggunakan `[profile.dev.linker]` dan `target/debug/`.

Untuk skema manifes lengkap (`[profile.*]`, `[linker]`, `[runtime]`, `[verify]`), lihat **[referensi `verum.toml`](/id/docs/reference/verum-toml)**.

Sesuaikan di `verum.toml` (bidang `[profile.<name>]` dari `Profile`):

```toml
[profile.release]
opt_level     = 3              # 0 | 1 | 2 | 3
debug         = false
incremental   = false          # paksa build bersih di setiap perubahan

[profile.release.linker]
lto           = "thin"         # none | thin | fat (kontrol LTO aktif)

[verify]
default_strategy  = "formal"
solver_timeout_ms = 10_000
```

`[profile.<name>]` juga mengurai `lto`, `codegen_units`, dan `cbgr_checks`
untuk kompatibilitas manifes, meskipun ketiga kunci tingkat profil tersebut
belum disambungkan ke `NewCompilerOptions` — konfigurasikan LTO dengan `--lto`
atau `[linker].lto` / `[profile.release.linker].lto`, dan mode CBGR dengan
`--cbgr` atau `[cbgr]`.

## Kompilasi inkremental {#incremental-compilation}

Singgahan kompilasi tersebar di beberapa direktori khusus di bawah `target/`
dan `.verum/`:

- `target/.verum-cache/core/` — singgahan arsip stdlib core prakompilasi.
- `target/.verum-check-cache/v1.bin` — singgahan pemeriksaan inkremental yang
  dikunci pada digest sumber dan dependensi.
- `target/aot-object-cache/` — berkas objek AOT yang disinggahkan.
- `.verum/verify-cache` — putusan verifikasi SMT yang disinggahkan.

Lihat **[Arsitektur → kompilasi inkremental](/id/docs/architecture/incremental-compilation)**
untuk aturan invalidasi tepatnya.

## Paralelisme {#parallelism}

- **Inferensi**: paralel per modul melalui `rayon`.
- **Codegen VBC & LLVM**: penurunan (*lowering*) paralel dan pass backend LLVM
  di seluruh modul/fungsi.
- **Verifikasi SMT**: paralel per kewajiban, singgahan bersama.

`verum build -j 16` menetapkan tingkat paralelisme secara eksplisit.

## Kompilasi silang {#cross-compilation}

`--target <triple>` memilih target pembuatan kode dan mengesampingkan `[llvm].target_triple` di `Verum.toml`. `[linker].target` saja tidak dapat mengubah target pembuatan kode. Secara bawaan, kompilator memakai platform host. Pembuatan berkas eksekutabel juga memerlukan penaut yang mendukung target itu. Untuk memeriksa kode atau menggunakan penaut dari produsen papan, hentikan build sebelum penautan.

```bash
verum build --target aarch64-unknown-linux-gnu --emit-obj -o target/linux.o
verum build --target thumbv7em-none-eabi --target-cpu cortex-m4 --emit-obj -o target/board.o
verum build --target riscv32-unknown-elf --target-cpu generic-rv32 \
  --target-features=+m,+c --emit-asm --output target/rv32.s
```

Untuk membuat citra firmware ELF statis dengan `verum build --target thumbv7em-none-eabi`, cantumkan kedua berkas papan di `Verum.toml`. Jalur relatif dihitung dari direktori manifes.

```toml
[linker]
use_lld = true
linker_script = "board.ld"
startup_object = "startup.o"
entry_point = "Reset_Handler"
```

`board.ld` mendeskripsikan peta memori. Objek yang dapat direlokasi `startup.o` harus sesuai dengan target, mengekspor penangan reset, dan merujuk ke `verum_main` dari bagian kode yang dapat dieksekusi. Tentukan penangan di `entry_point` atau gunakan `ENTRY(Reset_Handler)` dalam skrip. Untuk Thumb, bit 0 alamat masuk harus bernilai 1.

Gunakan penaut ELF LLD bawaan dan hapus variabel lingkungan `VERUM_USE_SYSTEM_LINKER`. Jangan sertakan pustaka, jalur pencarian, ekspor simbol, `extra_flags`, LTO saat penautan, atau `--strip`. Penautan memeriksa struktur ELF. Uji proses mulai dan inisialisasi memori pada papan.

[Instalasi → Kompilasi silang program Verum](/id/docs/getting-started/installation#cross-compiling-verum-programs)

## Skrip build — sengaja tidak ada {#build-scripts-there-are-none-on-purpose}

Verum tidak memiliki `build.vr` dan tidak memiliki fase skrip build. Skrip build
adalah program kedua yang tidak dapat dilihat oleh pemeriksa tipe, berkomunikasi dengan
proses build melalui konvensi stdout; sebagai gantinya, dua hal yang biasanya
memerlukan skrip build merupakan konstruksi bahasa kelas satu di sini.

**Pustaka asli** dideklarasikan di tempat penggunaannya, dan baris penautan
mengikuti deklarasi tersebut secara otomatis:

```verum
@ffi("sqlite3")
extern {
    fn sqlite3_libversion_number() -> Int32;
}
```

**Pembacaan aset waktu kompilasi dan pembangkitan kode** adalah fungsi `meta`,
yang berjalan selama kompilasi dan diperiksa tipenya seperti
fungsi lainnya. `BuildAssets` bersifat baca-saja dan terbatas pada
direktori proyek; `CompileDiag` mengubah masukan yang hilang menjadi diagnostik
nyata alih-alih proses yang gagal:

```verum
mount core.meta.contexts.{BuildAssets, CompileDiag};
mount core.meta.span.{MetaSpan};

meta fn schema_text() -> Text using [BuildAssets, CompileDiag] {
    match BuildAssets.load_text("assets/schema.sql") {
        Result.Ok(text) => text,
        Result.Err(_) => {
            CompileDiag.emit_error("assets/schema.sql is missing", MetaSpan.call_site());
            ""
        }
    }
}
```

Lihat [meta/staging](/id/docs/language/meta/staging) untuk mengetahui kapan fungsi `meta`
berjalan, dan [meta/token-api](/id/docs/language/meta/token-api)
untuk membangkitkan kode alih-alih membaca data.

## Fitur {#features}

Flag fitur bergaya Cargo:

```toml
[features]
default = ["std", "tls"]
std = []
tls = ["openssl"]
gpu = ["opencl"]
```

```bash
verum build --features gpu
verum build --no-default-features
verum build --all-features
```

## Penautan {#linking}

Flag CLI menangani kasus umum; bagian manifes `[linker]`
mencakup penimpaan per platform.

**Pengaturan cepat** (memetakan 1-ke-1 ke flag CLI):

```bash
verum build --lto thin            # optimisasi waktu tautan
verum build --lto full            # hasil maksimal, penautan lebih lama
verum build --static-link         # minta penautan statis; periksa hasilnya
verum build --strip               # buang semua simbol
verum build --strip-debug         # buang info debug saja, pertahankan nama
```

**Bagian manifes**:

```toml
[linker]
# Bawaan global
extra_flags = ["-Wl,--as-needed"]
libraries   = ["m", "pthread"]

# Penimpaan per platform — digabungkan dengan bawaan global pada
# target yang cocok.
[linker.macos]
extra_flags = ["-framework", "CoreFoundation"]

[linker.linux]
libraries   = ["dl", "rt"]

[linker.windows]
libraries   = ["kernel32", "user32"]
```

Pustaka eksternal yang diminta secara eksplisit tetap menjadi dependensi program.
Baik `--static-link` maupun penyertaan statis pustaka eksternal tidak membuktikan
[kesesuaian tanpa libc](/id/docs/architecture/no-libc-architecture).

Penimpaan cakupan profil (optimisasi produksi hanya berlaku di `release`):

```toml
[profile.release.linker]
lto   = "full"
strip = true
```

Urutan prioritas untuk suatu build: `CLI flag > [profile.<active>.linker] >
[linker.<os>] > [linker] > default`.

## Memancarkan artefak perantara {#emitting-intermediate-artefacts}

Saat Anda perlu memeriksa keluaran kompilator langkah demi langkah:

```bash
verum build --emit-obj -o target/program.o
verum build --emit-asm --output target/program.s
verum build --emit-llvm     # → *.ll    (LLVM IR, mudah dibaca manusia)
verum build --emit-bc       # → *.bc    (bitcode LLVM, untuk LTO eksternal)
verum build --emit-types    # → *.vtyp berdampingan sumber (cuplikan tipe terbatas)
verum build --emit-vbc      # → *.vbc.txt (disassembly VBC)
verum build --keep-temps    # jangan hapus berkas sementara setelah build
```

Tanpa `-o` atau `--output`, berkas `.o` atau `.s` dibuat di samping berkas sumber tunggal. Untuk proyek, `--emit-obj` menghasilkan `target/debug/<cog>.o` atau `target/release/<cog>.o`, sedangkan `--emit-asm` menghasilkan `src.s` di samping direktori `src/`.

`--emit-obj` dan `--emit-asm` masing-masing menghentikan build sebelum penautan. Gunakan `--emit-obj` terpisah dari `--emit-asm`, `--emit-llvm`, `--emit-bc`, dan `--emit-vbc`. Dengan `--emit-llvm` atau `--emit-bc`, build dapat berlanjut ke penautan.

`--emit-types` mengekspor cuplikan `.vtyp` opsional di sebelah sumber masukan.
Ekstraktor sumbernya mendukung himpunan terbatas anotasi tipe eksplisit.
Fitur ini melaporkan galat untuk kontrak yang tidak dapat dipertahankan, termasuk deklarasi
generik atau bergantung-konteks, tipe pengembalian yang disimpulkan (*inferred*), serta identitas
deklarasi impor. Preludium implisit juga merupakan impor, sehingga modul biasa yang
menggunakannya belum didukung oleh pengekspor ini. Galat ekspor tidak boleh diperlakukan
sebagai cuplikan yang berhasil. Arsip VBC pustaka standar dan metadata pemeriksaan tipenya
menggunakan format yang terpisah.

## Degradasi adalah galat build {#degradation-is-a-build-error}

Ketika kompilator tidak dapat melakukan tugasnya dengan benar, kompilator akan berhenti, alih-alih
menghasilkan sesuatu yang tertaut lalu berperilaku aneh. Dua contoh:
monomorfisasi yang gagal membuat situs pemanggilan generik merujuk ke badan yang terhapus
(*erased body*), dan tabrakan tanda tangan membuat sebuah fungsi dideklarasikan
tanpa badannya — biner tetap tertaut, pemanggilan menemukan sampah. Keduanya menggagalkan
build, dan pesannya menyebutkan situs terkait.

Jika Anda memerlukan perilaku permisif yang lebih lama — saat melakukan *bisect* perubahan
hulu, atau merilis build di mana satu sudut yang terdegradasi dipahami
dan dapat diterima — mintalah secara eksplisit:

```bash
verum build --lenient          # situs terdegradasi memperingatkan alih-alih gagal
```

Flag ini berlaku di seluruh proses dan disengaja: utamakan memperbaiki situs
yang dilaporkan, dan simpan `--lenient` hanya untuk kasus ketika Anda telah memutuskan
bahwa degradasi tersebut dapat diterima untuk kali ini.

## Keluaran {#output}

```
target/
├── debug/
│   ├── myprog                     # executable
│   └── deps/                      # dependency artefacts
├── release/
│   └── myprog                     # optimised native binary
├── bench/drivers/                 # `verum bench --aot` synthesised drivers
├── test/
│   └── pbt-regressions.json       # PBT regression database
├── aot-object-cache/              # AOT object-file cache
├── .verum-cache/core/             # precompiled stdlib core cache
└── .verum-check-cache/v1.bin      # incremental check cache
```

`verum test --coverage` mengumpulkan pencacah cabang dan baris di memori melalui
`__verum_coverage_counters` alih-alih menghasilkan berkas `.profraw` / `.profdata`
LLVM di bawah `target/test/coverage/`.

## Ruang kerja bergaya `cargo` {#cargo-like-workspace}

```toml
# verum.toml di akar ruang kerja
[workspace]
members = ["core", "api", "cli", "tools/*"]
exclude = ["scratch/*"]
```

`WorkspaceConfig` (`verum workspace`) saat ini membaca `members` dan `exclude`.
Kunci seperti `default-members` dan `[workspace.dependencies]` belum disambungkan
ke `Config::load`. Anggota ruang kerja berbagi berkas kunci (*lockfile*).

## Lihat juga {#see-also}

- **[Paket Cog](/id/docs/tooling/cog-packages)** — distribusi.
- **[Referensi verum.toml](/id/docs/reference/verum-toml)** — skema
  manifes.
- **[Arsitektur → alur kompilasi](/id/docs/architecture/compilation-pipeline)**
  — apa yang sebenarnya dilakukan `verum build`.
