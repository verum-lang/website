---
sidebar_position: 4
title: "Halo, Dunia"
description: "Program Verum pertama Anda — pemanggilan print kanonis, tipe penyempurnaan, dan SMT dalam praktik."
locale: "id"
canonicalId: "getting-started/hello-world"
canonicalSha256: "4f2acd12efc3ca86"
slug: "/id/docs/getting-started/hello-world"
---

# Halo, Dunia {#hello-world}

Ini adalah latihan lima menit. Di akhir latihan, Anda akan telah:

- Membuat sebuah proyek.
- Menjalankan program Verum.
- Melihat tipe penyempurnaan dan pemecah SMT dalam praktik.
- Memahami bentuk berkas Verum pada umumnya.

**Prasyarat:** [Instalasi](/id/docs/getting-started/installation) —
Anda memerlukan `verum --version` agar berfungsi.

## Buat proyek {#create-a-project}

`verum new` menanyakan profil bahasa mana yang akan digunakan — Verum memiliki tiga profil
(`application`, `systems`, `research`) yang memilih pengaturan bawaan
verifikasi dan keamanan yang berbeda. Teruskan `--profile` untuk menjawab sejak
awal:

```bash
$ verum new hello --profile application
         --> Creating binary project: hello (Application)
         --> Initializing git repository

    Finished Created hello project

Project configuration:
  Language profile: Application
  Profile details:  No unsafe, refinements + runtime checks (80% users)
  Template:         binary

Next steps:
  cd hello
  verum build
  verum run

$ cd hello
$ ls
benches  examples  README.md  src  tests  verum.toml
```

Kerangka proyek memberi Anda:

- **`verum.toml`** — manifes paket (juga diterima sebagai
  `Verum.toml`). Nama cog, versi, dependensi, bawaan verifikasi,
  profil build, dan pengaturan waktu jalan.
- **`src/main.vr`** — titik masuk (untuk biner) atau
  `src/lib.vr` (untuk pustaka).
- **`tests/`**, **`benches/`**, **`examples/`** — subpohon standar
  yang dikenali otomatis oleh sistem build.

Pilih profil yang sesuai dengan proyek:

| Profil | Bawaan |
|--------|--------|
| `application` | tanpa blok `unsafe`, penyempurnaan + pemeriksaan waktu jalan, aman secara bawaan (disarankan) |
| `systems` | blok `unsafe` dan `&unsafe T` diizinkan, kendali memori manual, FFI diaktifkan |
| `research` | tipe dependen + pembuktian formal + verifikasi SMT |

Lihat [Struktur Proyek](/id/docs/getting-started/project-structure) untuk
skema manifes lengkap.

## Program bawaan {#the-default-program}

`src/main.vr` (sebagaimana dihasilkan oleh profil `application`):

```verum
// hello — aplikasi Verum
// Profil: application (aman secara bawaan, tanpa @unsafe)

mount core.base.{List, Text, Maybe};

fn main() {
    let greeting: Text = "Hello from hello!";
    print(greeting);

    // Tipe semantik: List (bukan Vec), Text (bukan String), Maybe (bukan Option)
    let items: List<Int> = [1, 2, 3, 4, 5];
    let sum = items.fold(0, |acc, x| acc + x);
    print(f"Sum: {sum}");
}
```

Dua hal yang patut diperhatikan:

1. **`print` adalah sebuah fungsi**, bukan makro. Tanpa `!`, tanpa `println!`.
   Keluaran standar adalah salah satu dari sekumpulan kecil operasi bawaan yang tidak
   memerlukan konteks eksplisit — lihat
   [reference/builtins](/id/docs/reference/builtins) untuk daftar lengkapnya.
2. **Dependensi konteks bersifat eksplisit.** Ketika fungsi Anda membutuhkan
   basis data, logger, jam, atau hal lain di luar fungsi bawaan,
   Anda mendeklarasikannya: `fn handle(...) using [Database, Logger, Clock]`.
   Tanpa variabel global, tanpa `@Autowired`. Bab
   [sistem konteks](/id/docs/language/context-system) membahas
   aturan propagasi secara lengkap.

## Bangun dan jalankan {#build-and-run}

```bash
$ verum run --interp
Interpreting /path/to/hello/src/main.vr
Hello from hello!
Sum: 15
```

`--interp` (singkatan dari `--tier interpret`) mengompilasi ke VBC
(bytecode Verum) dan langsung mengeksekusinya tanpa menautkan eksekutabel
asli. Meskipun `verum new` mencantumkan `verum build` dan `verum run` sebagai
langkah berikutnya, memulai dengan `--interp` melewati kompilasi LLVM AOT
awal saat Anda hanya menginginkan umpan balik cepat. CLI juga melaporkan waktu
eksekusi, yang bergantung pada mesin dan program Anda.

Tanpa mode eksplisit, eksekusi proyek mengikuti `[codegen].tier`
dalam manifes; bawaannya adalah `"aot"`. Gunakan `verum run --aot` untuk
mengompilasi dan mengeksekusi biner asli, atau bangun biner untuk eksekusi nanti:

```bash
$ verum build --release
$ ./target/release/hello
Hello from hello!
Sum: 15
```

Profil rilis mengaktifkan optimisasi dan menonaktifkan asersi debug
secara bawaan. Untuk menghapus simbol dari eksekutabel, minta pemangkasan
secara eksplisit:

```bash
verum build --release --strip
```

Ukuran biner dan waktu eksekusi bergantung pada program, target, dan
konfigurasi build Anda. Ukur beban kerja yang hendak Anda terapkan.

## Bermain dengan string format {#play-with-a-format-string}

String format menggunakan `f"..."`:

```verum
fn main() {
    let name = "Verum";
    let version = 1;
    print(f"Hello, {name} v{version}!");
}
```

Keluaran:

```
Hello, Verum v1!
```

Penyisipan di dalam `f"..."` menjalankan pemeriksaan tipe pada setiap ekspresi;
`{name}` dan `{version}` keduanya diinferensikan dan dikonversi dengan implementasi
`Display` masing-masing. Lihat
[language/tagged-literals](/id/docs/language/tagged-literals) untuk
tata bahasa literal format yang lengkap, termasuk spesifikasi format bergaya `{value:04}`.

## Menambahkan tipe penyempurnaan {#adding-a-refinement-type}

Tipe penyempurnaan melampirkan predikat pada sebuah tipe. Setiap nilai harus
memenuhinya — diperiksa pada waktu kompilasi.

Perbarui `src/main.vr`:

```verum
type Greeting is Text { !self.is_empty() && self.len() < 100 };

fn greet(name: Text { self.len() <= 50 }) -> Greeting {
    let msg = f"Hello, {name}!";
    print(msg);
    msg
}

fn main() {
    greet("World");
    greet("Verum");
}
```

`Greeting` adalah sebuah `Text` yang dibatasi oleh predikat penyempurnaan, dan `name`
dibatasi hingga `self.len() <= 50`. Membatasi parameter masukan inilah yang
membuat kontrak nilai kembalian dapat dibuktikan: dengan `Text` tak terbatas sembarang,
`"Hello, " + name + "!"` dapat melampaui 100 bita dan tidak ada pemecah yang dapat
membuktikan `Greeting`. Dengan `name.len() <= 50`, setiap nilai kembalian memiliki panjang
antara 8 dan 58, sehingga `!self.is_empty() && self.len() < 100` selalu
terpenuhi.

Jika suatu penyempurnaan berada di dalam fragmen yang dapat diputuskan oleh pemecah, backend
SMT melunasi kewajiban tersebut secara statis dan **tidak ada pemeriksaan waktu jalan yang
dipancarkan**. Di bawah profil `application`, setiap pemeriksaan yang tidak dapat dilunasi
pemecah secara statis akan beralih ke asersi waktu jalan.

## Melihat kompiler menolak penyempurnaan yang mustahil {#seeing-the-compiler-reject-an-impossible-refinement}

Gunakan `verum verify` untuk melunasi kewajiban penyempurnaan melalui backend
SMT. Cobalah penyempurnaan yang jelas dapat disangkal oleh kompiler:

```verum
type Positive is Int { self > 0 };

fn return_zero() -> Positive {
    0            // GALAT KOMPILASI: 0 tidak memenuhi {self > 0}
}

fn main() {
    let x: Positive = return_zero();
    print(f"x = {x}");
}
```

```bash
$ verum verify src/main.vr
         --> Verifying src/main.vr
error<E500>: refinement constraint failed: {… > 0}
  --> src/main.vr:4:5
  │
2 │ 
3 │ fn return_zero() -> Positive {
4 │     0
  │     ^
5 │ }
6 │ 
  │
error: compilation failed with 1 error
```

`verum build` dalam profil `application` beralih ke pemeriksaan waktu jalan
untuk penyempurnaan yang tidak dapat diselesaikan oleh pemeriksaan statis. Titik masuk
terpisah `verum verify` menjalankan pipeline SMT khusus — dirutekan
melalui `verum_smt::SmtBackendSwitcher`, yang memilih adaptor atau
portofolio berdasarkan campuran teori dari predikat tersebut. Penyempurnaan yang
dibuktikan oleh pemecah akan dihapus pada waktu jalan; penyempurnaan yang tidak dapat
dilunasinya akan jatuh ke asersi waktu jalan di bawah profil `application`.

Untuk penyempurnaan atas masukan tak terbatas (misalnya membatasi batas atas panjang
f-string yang dibentuk dari parameter `Text` sembarang), kemampuan SMT
bergantung pada apakah predikat tersebut sesuai dengan fragmen yang dapat diputuskan dari
pemecah yang dipilih. Lihat
[verification/gradual-verification](/id/docs/verification/gradual-verification)
untuk matriks keputusan lengkapnya.

## Menambahkan pengujian {#adding-a-test}

`verum new` telah membuatkan kerangka `tests/main_test.vr` dengan dua pengujian awal
(`test_example`, `test_semantic_types`) — keduanya berjalan bersama
pengujian yang Anda tambahkan sekarang, jadi jangan terkejut melihat empat pengujian alih-alih
dua. Buat `tests/greet_test.vr`. Berkas pengujian tidak memerlukan `mount` untuk
cog tempatnya bernaung; `greet` sudah berada dalam cakupan karena pengujian adalah bagian dari
cog yang sama:

```verum
@test
fn greet_returns_non_empty() {
    let result = greet("Verum");
    assert(!result.is_empty());
    assert(result.len() < 100);
}

@test
fn greet_includes_name() {
    let result: Text = greet("Alice");
    assert(result.contains("Alice"));
}
```

Jalankan pengujian:

```bash
$ verum test
     Testing hello v0.1.0 (aot)

running 4 tests (tier=aot, threads=2)
test greet_test::greet_returns_non_empty ... ok (…)
test greet_test::greet_includes_name ... ok (…)
test main_test::test_example ... ok (…)
test main_test::test_semantic_types ... ok (…)

test result: ok. 4 passed; 0 failed; 0 ignored; 4 total; finished in …
```

`verum test` membangun dan menjalankan setiap pengujian sebagai biner asli — itulah
arti `tier=aot` di tajuk — sehingga eksekusi pertama menanggung biaya kompilasi AOT per
pengujian. Durasi dihilangkan di sini karena didominasi oleh kompilasi tersebut
dan oleh mesin Anda.

:::note{title="Mengapa `let result: Text` pada pengujian kedua"}

`greet` mengembalikan `Greeting`, yaitu penyempurnaan dari `Text`. Pemanggilan `.contains`
pada nilai tersebut melalui pengiriman metode AOT, yang saat ini kehilangan
tipe dasarnya dan berhenti paksa (`abort`) — `verum test` berjalan pada `tier=aot` secara bawaan,
sehingga pengujian akan gagal di sana sementara lolos di bawah interpreter.
Mengikatnya melalui tipe dasar menghindari masalah ini. `.len()` dan `.is_empty()` pada
nilai yang sama tidak terdampak, itulah sebabnya pengujian pertama
tidak memerlukan anotasi tipe.

:::

`@test` menandai fungsi sebagai pengujian. Pengujian berjalan secara paralel secara bawaan;
lihat [tooling/cli](/id/docs/tooling/cli) untuk penyaringan dan opsi pengujian.

## Apa yang baru saja Anda lakukan {#what-you-just-did}

Anda telah:

- Membuat proyek dengan `verum new`.
- Memanggil fungsi bawaan kompiler `print` (yang tidak memerlukan klausa `using [...]`)
  dan melihat bagaimana dependensi waktu jalan seperti `FileSystem`,
  `Logger`, atau konteks `IO` kustom dideklarasikan secara eksplisit dengan
  `using [...]` ketika fungsi membutuhkannya.
- Menulis fungsi yang diperiksa oleh tipe penyempurnaan dengan masukan terbatas sehingga
  invarian kembaliannya dapat dibuktikan.
- Melihat `verum verify` menolak penyempurnaan yang tidak dapat dipenuhi dengan
  galat waktu kompilasi.
- Menulis dan menjalankan pengujian.

Itulah keseluruhan bentuk pemrograman Verum sehari-hari. Setiap program:

1. Menjaga fungsi bawaan seperti `print` tetap ringkas sambil mendeklarasikan dependensi
   waktu jalan eksternal secara eksplisit dengan konteks `using [...]` (terpisah dari
   properti komputasional yang diinferensikan pada waktu kompilasi seperti `IO` atau `Pure`).
2. Melampirkan invarian pada tipe (penyempurnaan) dan pada fungsi
   (`requires` / `ensures`).
3. Membiarkan kompiler memverifikasi apa yang dapat dibuktikan oleh pemeriksa statis;
   SMT melunasi sisanya.
4. Beralih ke asersi waktu jalan hanya pada bagian yang pembuktiannya belum
   ditulis.

## Selanjutnya {#next}

- **[Model Mental & Batu Rosetta](/id/docs/getting-started/mental-model)** —
  peta sintaks berdampingan dari Rust, TypeScript, Go, dan C++ serta
  lima pergeseran paradigma inti.
- **[Tur Bahasa](/id/docs/getting-started/tour)** — bagian bahasa lainnya
  dalam sepuluh menit.
- **[Struktur Proyek](/id/docs/getting-started/project-structure)** —
  `verum.toml`, modul, paket cog, tata letak ruang kerja.
- **[Tutorial alat CLI bertipe](/id/docs/tutorials/cli-tool)** — bangun
  program nyata berukuran kecil dari awal (30 menit).
- **[Prinsip Rekayasa](/id/docs/foundations/principles)** — sepuluh prinsip
  rekayasa yang membentuk setiap keputusan di Verum.
