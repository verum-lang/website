---
sidebar_position: 6
title: Struktur Proyek
description: "Anatomi proyek Verum — berkas, modul, visibilitas, dan ruang kerja."
locale: "id"
canonicalId: "getting-started/project-structure"
canonicalSha256: "ac9ca3dfc4318729"
slug: "/id/docs/getting-started/project-structure"
---

# Struktur Proyek {#project-structure}

Sebuah proyek Verum disebut **cog**. Halaman ini membahas tata letak,
manifes, sistem modul, dan bagaimana semuanya bekerja bersama.

## Anatomi sebuah cog {#anatomy-of-a-cog}

Setelah menjalankan `verum new my-project --profile application`:

```
my-project/
├── verum.toml            # manifes paket (juga menerima Verum.toml)
├── README.md             # dibuat otomatis
├── .gitignore            # dibuat otomatis
├── src/
│   └── main.vr           # titik masuk
├── tests/
│   └── main_test.vr      # pengujian integrasi
├── benches/              # tolok ukur bawaan (verum bench)
└── examples/             # contoh yang dapat dieksekusi
```

Seiring proyek berkembang, Anda menata `src/` menjadi modul — berkas `.vr`
dan direktori `mod.vr`:

```
my-project/src/
├── main.vr
├── lib.vr                # akar pustaka opsional
├── config.vr             # modul: my_project.config
├── handlers/             # modul direktori: my_project.handlers
│   ├── mod.vr            #   akar modul tersebut
│   ├── user.vr           #   submodul: my_project.handlers.user
│   └── order.vr          #   submodul: my_project.handlers.order
└── protocols.vr          # modul: my_project.protocols
```

Subpohon tingkat proyek opsional yang dikenali oleh sistem build:

| Direktori | Tujuan |
|-----------|--------|
| `tests/` | Pengujian integrasi — satu berkas per biner |
| `benches/` | Tolok ukur statistik bawaan yang dapat dijalankan dengan `verum bench` |
| `examples/` | Contoh yang dapat dieksekusi dengan `verum run examples/<name>.vr` |
| `proofs/` | Direktori opsional untuk sertifikat teorema (`verum elaborate-proof` secara bawaan mengarah ke `<source-dir>/elaborated/*.vproof`; timpa dengan `--output-dir`; ekspor pembuktian proyek asing secara umum belum tersedia) |
| `target/` | Artefak build (diabaikan git): `debug/`, `release/`, `doc/`, ditambah `target/.verum_cache/closure-hashes/` bila `--closure-cache` digunakan. Singgahan verifikasi bawaan berada di `.verum/verify-cache` (dapat dikonfigurasi melalui `[verify].cache_dir`). |
| `verum.lock` | Berkas pengunci dependensi (`Verum.lock` kapital juga dikenali) |

Hanya tiga hal yang wajib ada: `verum.toml`, `src/`, dan salah satu dari
`main.vr` atau `lib.vr` di dalam `src/`.

## `verum.toml` — manifes {#verum-toml-the-manifest}

Manifes mendeskripsikan identitas dan dependensi cog. CLI
memeriksa `Verum.toml` terlebih dahulu dan beralih ke `verum.toml` (yang
saat ini dibuatkan oleh `verum new`). Pertahankan satu manifes per proyek.

:::info{title="Pustaka standar inti vs dependensi eksternal"}
`core` (pustaka standar Verum) telah dikompilasi sebelumnya dan dibundel di dalam toolchain `verum` — Anda dapat menggunakan `mount core.*` tanpa mengunduh paket eksternal. Templat seperti `verum new` mungkin masih mencatat `stdlib = "0.1"` di dalam `[dependencies]` sebagai penanda kompatibilitas, sementara cog pihak ketiga diselesaikan melalui versi registri, entri `path` lokal, atau koordinat `git`.
:::

```toml
[cog]
name        = "my-project"
version     = "0.1.0"
description = "Verum URL shortener"
license     = "Apache-2.0 OR MIT"
authors     = ["Alice Smith <alice@example.com>"]
keywords    = []
categories  = []

[language]
profile     = "application"     # application | systems | research

[dependencies]
stdlib       = "0.1"
serde        = "1.4"
http         = { version = "0.8", features = ["tls"] }
my-utils     = { path = "../utils" }
security     = { git = "https://github.com/verum-lang/security-ext", tag = "v0.3" }
optional-dep = { version = "2.0", optional = true }

[dev_dependencies]
test-helpers = { path = "../test-helpers" }
proptest     = "1.0"

[features]
default      = ["tls"]
tls          = []
metrics      = ["dep:optional-dep"]

[verify]
default_strategy       = "formal"   # runtime | static | formal | proof | fast | thorough | reliable | certified | synthesize
solver_timeout_ms      = 10000
enable_telemetry       = true
persist_stats          = true
fail_on_divergence     = true
profile_slow_functions = true

[build]
# `strict_codegen` dan `windows_subsystem` aktif di codegen;
# `target`, `opt_level`, `incremental`, `lto`, `codegen_units`, dan `panic`
# bersifat prospektif (kontrol aktif: [llvm].target_triple / --target,
# [profile.*], dan [linker].lto).
target       = "native"        # "native" = host
opt_level    = 2               # 0..3
incremental  = false
lto          = false
panic        = "unwind"        # unwind | abort

[profile.release]
tier            = "1"
verification    = "runtime"
opt_level       = 3
debug           = false
overflow_checks = false
lto             = true

[runtime]
cbgr_mode            = "mixed"   # managed | checked | mixed | unsafe
async_scheduler      = "work_stealing"
async_worker_threads = 0         # 0 = jumlah CPU
futures              = true
nurseries            = true

[types]
dependent              = true
refinement             = true
cubical                = true
higher_kinded          = true
universe_polymorphism  = false
coinductive            = true
quotient               = true
instance_search        = true
coherence_check_depth  = 16
```

Ini mencerminkan `verum.toml` yang representatif setelah `verum new --profile
application`, diringkas agar mudah dibaca. Skema lengkapnya mencakup
bagian tambahan untuk `[codegen]`, `[meta]`, `[protocols]`,
`[context]`, `[safety]`, `[test]`, `[debug]`, `[lsp]`, `[registry]`,
dan `[verify.modules]`.

`[verify].default_strategy` menerima sembilan nilai `runtime`, `static`,
`formal`, `proof`, `fast`, `thorough`, `reliable`, `certified`, dan
`synthesize` (nilai lain gagal pada validasi manifes).
`[profile.*].verification` menerima `none`, sembilan strategi yang sama,
serta ejaan huruf kecil tanpa garis bawah `complexitytyped`,
`coherentstatic`, `coherentruntime`, dan `coherent` (tidak ada tingkat
profil `assume`). Ketiga belas strategi — termasuk ejaan bergaris bawah
`complexity_typed`, `coherent_static`, `coherent_runtime`, dan
`coherent` — ditambah jalan pintas `assume` yang dilacak audit tersedia
pada atribut `@verify(...)` / `@assume(...)` tingkat sumber. (Untuk
kebijakan CBGR, `[runtime].cbgr_mode` menerima `managed`, `checked`,
`mixed`, atau `unsafe`, sedangkan `[profile.*].cbgr_checks` menerima
`all`, `optimized`, `proven`, atau `audit-points`.) Lihat
[verifikasi bertahap](/id/docs/verification/gradual-verification) untuk
fungsi masing-masing strategi.

Lihat [reference/verum-toml](/id/docs/reference/verum-toml) untuk skema
lengkap dan setiap kolom yang dapat dikonfigurasi.

### Profil {#profiles}

`[language].profile` memilih kemampuan bahasa dan pengaturan
verifikasi bawaan untuk proyek:

| Profil | Blok `unsafe` | Verifikasi bawaan (`dev` / `release`) | Penggunaan umum |
|--------|---------------|---------------------------------------|-----------------|
| `application` (bawaan) | Dilarang | `runtime` / `runtime` | Layanan, CLI, API web (aman secara bawaan). |
| `systems` | Diizinkan | `runtime` / `runtime` | Alokator, driver, FFI, OS dan kode tingkat rendah. |
| `research` | Dilarang | `formal` / `certified` | Tipe dependen, pembuktian formal, pekerjaan padat SMT. |

Timpa pengaturan apa pun secara individual di `[verify]`, `[safety]`, `[llvm]`,
`[linker]`, atau `[profile.*]`.

## Sistem modul {#the-module-system}

### Berkas modul {#module-files}

Nama cog dalam manifes menentukan bagian pertama dari setiap jalur modul.
Untuk cog bernama `my-project`, kompiler mendaftarkan `src/main.vr` sebagai
`my_project.main` dan `src/model.vr` sebagai `my_project.model`. Mengganti nama
direktori checkout membiarkan kedua jalur tersebut tetap utuh. Berkas bersarang menambahkan
satu segmen untuk setiap direktori. Misalnya, `src/handlers/mod.vr` memiliki `my_project.handlers`.

Cog bersarang memiliki pohon sumbernya sendiri. Saat Anda membangun atau menjalankan proyek,
kompiler mulai dari berkas entri yang terselesaikan dan berhenti mengumpulkan
modul saudara ketika mencapai direktori yang memiliki `verum.toml` atau
`Verum.toml` sendiri. Anda dapat menyimpan proyek kedua di sana tanpa menambahkan fungsi-fungsinya
atau fungsi `main`-nya ke cog induk.

### Memasang modul {#mounting-modules}

Mulailah dengan manifes ini di direktori kosong.

```toml
[cog]
name = "my-project"
version = "0.1.0"
```

Di `src/model.vr`, berikan modul lain dalam cog ini akses ke nilai bacaan.

```verum
module my_project.model;

public type Reading is {
    public(cog) value: Int,
};

public fn read() -> Result<Reading, Text> {
    Result.Ok(Reading { value: 40 })
}
```

Di `src/main.vr`, pasang fungsi tersebut. Tipe `reading` berasal dari
tanda tangan kembaliannya, sehingga pemanggil dapat menggunakan medan tersebut tanpa
memasang `Reading` secara terpisah.

```verum
module my_project.main;
mount my_project.model.{read};

fn main() {
    let reading = read().unwrap();
    print(reading.value + 2);
}
```

Dari direktori yang berisi manifes, jalankan `verum check`, lalu
`verum run --tier interpret`. Program mencetak `42`. Hapus `public(cog)`
dari deklarasi medan lalu periksa lagi. Kompiler melaporkan `E202` pada
akses medan karena `value` kini bersifat privat bagi `my_project.model`.

### Jalur {#paths}

| Akar | Arti |
|------|------|
| `cog` | Modul akar dari cog saat ini |
| `self` | Modul saat ini |
| `super` | Modul induk |

:::note{title="crate saat ini juga dapat diurai"}
`crate` di-lex menjadi token yang sama dengan `cog`, sehingga `crate.types.User` dan
`public(crate)` diterima. `cog` adalah nama kanonisnya: itulah nama unit tersebut,
apa yang dicetak oleh diagnostik, dan apa yang ditetapkan oleh tata bahasa.
Gunakan `cog`.
:::

### Visibilitas {#visibility}

Visibilitas melekat pada setiap deklarasi. `public` adalah kata kunci
kanonis (`pub` diterima sebagai sinonim); deklarasi tanpa penanda bersifat
privat.

Pemeriksa akses modul menggunakan aturan berikut ketika suatu item mencapainya:

| Pengubah | Dapat diakses dari |
|----------|--------------------|
| `public` | Modul mana saja. |
| `public(cog)` | Modul dalam cog yang sama. |
| `public(super)` | Modul induk langsung saja. |
| `public(in net)` | Modul bernama tersebut dan subpohonnya. |
| `private` atau tanpa pengubah | Modul pendefinisi saja. |
| `internal` atau `protected` | Modul pendefinisi saja dalam pemeriksa saat ini. |

`internal` berbeda dari `public(cog)`. `protected` tidak memberikan akses ke
tipe pengimplementasi atau submodul melalui pemeriksaan ini. Ekstraksi ekspor sumber
dapat menolak deklarasi terbatas sebelum memeriksa cakupannya; pemuatan proyek
dan akses berkualifikasi juga memiliki keterbatasan. Lihat
[Modul → visibilitas](/id/docs/language/modules#visibility) sebelum mengandalkan
pengubah untuk menetapkan batas impor.

## Titik masuk {#entry-points}

Ketika Anda meneruskan berkas sumber ke `verum run --tier interpret`,
interpreter mencari `main` di dalam modul berkas tersebut. Berkas saudara dapat
menyediakan deklarasi bagi program tanpa mengambil alih sebagai titik
masuknya. Untuk modul biasa tanpa `main`, perintah tersebut melaporkan
galat. Skrip yang dapat dieksekusi tetap dapat menggunakan pernyataan tingkat atas.

- **Biner** (`verum new my-app`, bawaan `--template binary`):
  mengompilasi `src/main.vr` menjadi eksekutabel. Titik masuknya adalah `fn main()`,
  yang dapat berupa `async`.
- **Pustaka** (`verum new my-lib --lib` atau `--template library`):
  mengompilasi `src/lib.vr` menjadi cog yang dapat digunakan kembali.
- **Keduanya**: sebuah cog dapat memuat `src/main.vr` maupun `src/lib.vr`.
- **Profil bahasa** (`[language].profile`: `application`, `systems`,
  atau `research`) bersifat ortogonal terhadap tata letak biner vs pustaka.

`main.vr` minimal:

```verum
fn main() {
    print("Hello, World!");
}
```

`lib.vr` minimal:

```verum
public type UserId is (Int) { self > 0 };

public fn create_user(name: Text) -> User { ... }
```

## Pengujian {#tests}

Pengujian berada di `tests/`. Tiga gaya penulisan, semuanya ditemukan secara otomatis:

```verum
// tests/arith.vr

// Pengujian unit biasa — lolos jika dan hanya jika tidak terjadi panic.
@test
fn addition_commutes() {
    assert(1 + 2 == 2 + 1);
}

// Pengujian berbasis properti — harness menghasilkan 256 masukan List<Int>
// acak secara bawaan dan menyusutkan kegagalan apa pun ke contoh penyangkal minimal.
@property
fn sort_is_idempotent(xs: List<Int>) {
    assert_eq(xs.sorted().sorted(), xs.sorted());
}

// Pengujian berbasis tabel terparameterisasi — diperluas menjadi add[0]..add[2].
@test
@test_case(0, 0, 0)
@test_case(1, 2, 3)
@test_case(-5, 5, 0)
fn add(a: Int, b: Int, expected: Int) {
    assert_eq(a + b, expected);
}
```

Setiap berkas dikompilasi sebagai program tingkat atas yang terpisah; berkas-berkas tersebut
berbagi dependensi proyek tetapi berjalan secara independen. Berkas dengan `fn main()`
dan tanpa atribut diperlakukan sebagai satu pengujian berkas utuh (keluar dengan kode 0 berarti lolos).

Lihat **[Perkakas → Pengujian](/id/docs/tooling/testing)** untuk panduan lengkap,
atau **[Perkakas → Pengujian properti](/id/docs/tooling/property-testing)**
untuk pembahasan mendalam mengenai harness `@property`.

Jalankan pengujian:

```bash
verum test
verum test --filter "addition"             # pencocokan substring berdasarkan nama
verum test --interp                        # Interpreter Tingkat 0 (--tier interpret)
verum test --aot                           # AOT asli Tingkat 1 (--tier aot, bawaan)
```

## Tolok ukur {#benchmarks}

Verum menyertakan harness tolok ukur statistik bawaan (`verum bench`)
dengan anggaran pemanasan, pengambilan sampel adaptif, pelaporan pencilan (*outlier*), dan
garis dasar (*baseline*) tersimpan. Tolok ukur berada di `benches/`:

```verum
@bench
fn sort_1000_random() {
    let mut xs = random_ints(1000);
    xs.sort();
}
```

`verum bench` menemukan fungsi `@bench` tanpa argumen dan mengukur waktunya
secara langsung (dalam proses pada Tingkat 0 dengan `--interp`, atau melalui
biner penggerak yang disintesis pada Tingkat 1 AOT secara bawaan).

Jalankan:

```bash
verum bench
verum bench --filter "sort"
verum bench --save-baseline main
verum bench --baseline main
verum bench --interp                       # Dalam proses Tingkat 0 (--tier interpret)
```

## Contoh {#examples}

Contoh yang dapat dijalankan berada di `examples/`:

```
examples/
├── quickstart.vr       # verum run examples/quickstart.vr
└── http_server.vr      # verum run examples/http_server.vr
```

Setiap contoh merupakan program Verum utuh (memiliki `fn main` sendiri).

## Ruang kerja {#workspaces}

Ruang kerja multi-cog berbagi berkas pengunci dan target build:

```
my-workspace/
├── verum.toml                 # akar ruang kerja
├── verum.lock                 # pengunci bersama (Verum.lock juga dikenali)
├── target/                    # target build bersama
├── core/
│   ├── verum.toml
│   └── src/lib.vr
├── api/
│   ├── verum.toml
│   └── src/main.vr
└── cli/
    ├── verum.toml
    └── src/main.vr
```

Manifes ruang kerja:

```toml
# my-workspace/verum.toml
[workspace]
members = ["core", "api", "cli", "tools/*"]
exclude = ["experiments/*"]
```

Manifes anggota individual merujuk cog saudara lokal melalui `path` dan
mendeklarasikan versi eksternal secara eksplisit:

```toml
# api/verum.toml
[cog]
name    = "api"
version = "0.1.0"

[language]
profile = "application"

[dependencies]
core  = { path = "../core" }
serde = "1.4"
http  = "0.8"
```

Lihat [tooling/build-system](/id/docs/tooling/build-system) untuk semantik
build ruang kerja dan [tooling/cog-packages](/id/docs/tooling/cog-packages)
untuk penerbitan.

## Pekerjaan waktu kompilasi — tidak ada skrip build {#compile-time-work-there-is-no-build-script}

Verum **tidak memiliki `build.vr`**, dan dua tugas yang biasanya
dilakukan oleh skrip build ditangani di dalam kode sumber biasa sebagai gantinya. Ini adalah
perbedaan yang disengaja dari Cargo: skrip build adalah program kedua,
dalam bahasa konvensi kedua, yang keluarannya tidak dapat dilihat oleh pemeriksa
tipe. Kedua penggantinya di bawah ini diperiksa oleh kompiler yang sama
yang memeriksa seluruh bagian cog lainnya.

**Menautkan pustaka asli** bersifat deklaratif — `@ffi` menamai
pustaka, `extern` mendeklarasikan simbol-simbolnya, dan baris penaut (*linker*)
diturunkan dari apa yang benar-benar digunakan oleh modul:

```verum
@ffi("sqlite3")
extern {
    fn sqlite3_libversion_number() -> Int32;
}
```

**Membaca aset pada waktu kompilasi** adalah sebuah fungsi `meta`. Fungsi ini berjalan
selama kompilasi dengan konteks `BuildAssets`, yang bersifat
baca-saja — `load`, `load_text`, `exists`, `list_dir`, `metadata`,
`project_root`, `asset_dirs` — dan melapor melalui `CompileDiag`,
sehingga aset yang hilang menjadi galat kompilasi pada rentang (*span*) tertentu alih-alih
pesan di stderr:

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

`BuildAssets` tidak dapat menulis, dan tidak dapat membaca di luar batas
proyek: jalur yang mengandung `..` ditolak. Fungsi `meta` yang
perlu memancarkan kode mengembalikan `TokenStream` — lihat
[meta/overview](/id/docs/language/meta/overview).

## Direktori `target/` {#the-target-directory}

`target/` menyimpan semua artefak build. Tata letaknya:

```
target/
├── debug/                      # keluaran `verum build`
│   ├── my-project              # biner terkompilasi (`target/<debug|release>/<cog.name>`)
│   └── deps/                   # berkas objek per cog
├── release/                    # keluaran `verum build --release`
├── cog-vbca/                   # arsip `verum cog precompile` (`.vbca`)
├── doc/                        # keluaran `verum doc` (dokumen HTML)
└── .verum_cache/
    └── closure-hashes/         # singgahan inkremental `verum verify --closure-cache`
```

`target/` aman untuk dihapus; direktori ini akan dibuat ulang dari awal.
Singgahan verifikasi pada diska bawaan berada di luar `target/`, tepatnya di
`.verum/verify-cache` (dapat dikonfigurasi melalui `[verify].cache_dir`) —
mempertahankannya mempercepat verifikasi berikutnya.

## Pola pengabaian {#ignore-patterns}

`.gitignore` minimal:

```
target/
verum.lock              # aplikasi: commit  |  pustaka: jangan commit
```

Commit `verum.lock` (atau `Verum.lock`) untuk aplikasi agar build tetap
dapat direproduksi; kecualikan untuk pustaka agar pengguna menyelesaikan versi
dependensinya sendiri. CLI memeriksa `Verum.lock` terlebih dahulu dan beralih ke
`verum.lock`.

## `verum.toml` minimal {#verum-toml-minimum}

Manifes proyek minimal mendeklarasikan identitas cog dan profil
bahasa:

```toml
[cog]
name = "hello"
version = "0.1.0"

[language]
profile = "application"
```

Belum ada `src/main.vr`? `verum new hello` menghasilkan keduanya.

## Selanjutnya {#next}

- **[Halo, Dunia](/id/docs/getting-started/hello-world)** — bangun
  program yang berjalan.
- **[Tur Bahasa](/id/docs/getting-started/tour)** — telusuri fitur-fitur
  bahasa dalam 10 menit.
- **[tooling/build-system](/id/docs/tooling/build-system)** — cara kerja
  `verum build`, profil, dan target.
- **[tooling/cog-packages](/id/docs/tooling/cog-packages)** — menerbitkan
  dan menggunakan cog.
- **[reference/verum-toml](/id/docs/reference/verum-toml)** — setiap
  kolom manifes.
- **[language/modules](/id/docs/language/modules)** — pembahasan lengkap
  modul dan visibilitas.
