---
sidebar_position: 9
title: Fungsi Meta
description: "Registri lengkap fungsi waktu kompilasi berawalan @ dan primitif kompiler pada posisi ekspresi."
locale: "id"
canonicalId: "reference/meta-functions"
canonicalSha256: "406e611dce96666a"
slug: "/id/docs/reference/meta-functions"
---

# Fungsi Meta {#meta-functions}

Verum menggunakan prefiks `@` secara konsisten untuk konstruksi waktu kompilasi
dan intrinsik kompiler: atribut deklarasi (`@derive(Clone)`), makro buatan
pengguna (`@sql_query("...")`), dan **fungsi meta** pada posisi ekspresi
yang didokumentasikan di sini. Tidak ada akhiran `!` bergaya Rust di mana pun dalam bahasa ini.

Kompiler memvalidasi setiap pemanggilan `@name(...)` pada posisi ekspresi terhadap
satu registri otoritatif (`crates/verum_ast/src/meta_fn.rs::REGISTRY`),
yang digunakan bersama oleh parser (`verum_fast_parser`), pemeriksa tipe (`verum_types`), dan
generator kode VBC (`verum_vbc`).

## Model mental dan tata bahasa {#mental-model-and-grammar}

Tata bahasa mencantumkan dua puluh satu nama fungsi meta inti secara langsung di bawah
`meta_function_name`; bentuk posisi ekspresi terdaftar lainnya mencapai
posisi ekspresi melalui `meta_call`:

```ebnf
meta_function      = '@' , meta_function_name , [ '(' , [ argument_list ] , ')' ] ;
meta_function_name = 'const' | 'error' | 'warning' | 'stringify' | 'concat' | 'cfg'
                   | 'file' | 'line' | 'column' | 'module' | 'function'
                   | 'type_name' | 'type_fields' | 'field_access'
                   | 'type_of' | 'fields_of' | 'variants_of'
                   | 'is_struct' | 'is_enum' | 'is_tuple' | 'implements' ;
```

Contoh minimal yang menggabungkan konfigurasi waktu kompilasi, stringifikasi token,
dan operasi numerik polimorfik:

```verum
fn main() {
    let label = @stringify(x + 2 * y);          // "x + 2 * y"
    let greeting = @concat("Hello, ", "Verum"); // "Hello, Verum"
    let best = @max(12, 42);                    // 42 (Int)
    let is_64 = @cfg(target_pointer_width = "64");

    print(f"{greeting} ({label}, max={best}, 64-bit={is_64})");
}
```

### Penegakan registri dan diagnostik {#registry-enforcement-and-diagnostics}

Setiap `@name(...)` pada posisi ekspresi diperiksa terhadap
`verum_ast::meta_fn::REGISTRY` (ditambah ruang nama terbuka `@builtin_*`) sebelum
inferensi tipe menetapkan tipe hasil. Tidak ada yang diam-diam jatuh ke `Unit`
atau `nil`.

| Kode | Kondisi | Contoh |
|------|---------|--------|
| `E0410` | Fungsi meta tidak dikenal (error kompilasi keras): `@name` tidak ada di `verum_ast::meta_fn::REGISTRY`, tidak ada di `@builtin_*`, dan bukan deklarasi `meta` dalam cakupan. Menyertakan saran "did you mean" jika berada dalam jarak edit 3. | `@zzznotathing(1)` |
| `E0441` | `@name` cocok dengan makro `meta` yang dideklarasikan di modul, tetapi ekspansi makro tingkat ekspresi belum di-lower. | `@my_macro(1)` |
| `E0442` | `@name` terdaftar dengan `Status::Unimplemented` (direservasi oleh bahasa, tidak ada lowering). Ditolak berdasarkan nama alih-alih mengembalikan `nil`. | `@type_name(Int)` |
| `E0443` | Jumlah argumen melanggar kontrak `Arity` yang terdaftar (`Exact`, `Range`, atau `AtLeast`). | `@abs(1, 2, 3)` atau `@abs()` |
| `E0444` | Jenis argumen melanggar kontrak `ArgKind` yang terdaftar (`TextLiteral`, `Ident`, `Numeric`, `Float`, `Interval`), atau penanda tipe kubikal digunakan pada posisi nilai. | `@sqrt("text")` atau `@intrinsic(foo)` |
| `E0445` | Diagnostik waktu kompilasi yang dimunculkan oleh pemanggilan `@error("...")` milik program itu sendiri. | `@error("unsupported target")` |
| `E0446` | Fungsi meta dengan aritas bukan nol disebut polos tanpa tanda kurung (tidak dapat diteruskan sebagai nilai kelas satu; bungkus dalam lambda). | `integrate(@sin, 0.0, 3.14, 1000)` |

:::info{title="Penulisan @name polos vs @name()"}

Fungsi meta beraritas nol (`@file`, `@line`, `@column`, `@module`, `@function`,
`@builtin_i0`, `@builtin_i1`) dapat ditulis dengan atau tanpa tanda kurung:
`@file` dan `@file()` identik.

Fungsi meta dengan aritas eksak bukan nol tidak dapat diteruskan polos sebagai nilai
fungsi. Bungkuslah dalam lambda:

```verum
// Ditolak dengan E0446:
// integrate(@sin, 0.0, 3.14159265, 100000)

// Valid:
integrate(|x| @sin(x), 0.0, 3.14159265, 100000)
```

:::

## Evaluasi waktu kompilasi dan interval kubikal {#compile-time-evaluation-and-cubical-intervals}

### `@const(expr, ...)` {#const-expr}

- **Aritas:** `AtLeast(1)` (`[Any]`) · **Daftar tata bahasa:** ya · **Status:** Diimplementasikan

Memaksa evaluasi waktu kompilasi suatu ekspresi dalam konteks yang mewajibkan evaluasi
konstanta (misalnya ukuran array atau deklarasi konstanta).
`@const` memerlukan lowering nilai waktu kompilasi; ekspresi yang tidak dapat
diwujudkan sebelum pembuatan kode VBC ditolak.

```verum
const MAX_WINDOW: Int = @const(128 * 16);
type Buffer is [Byte; @const(64 * 4)];
```

### Primitif interval kubikal {#cubical-interval-primitives}

Enam operasi interval terdaftar dijalankan di kernel tipe kubikal dengan
operan `Interval` yang diperiksa:

| Fungsi | Aritas | Argumen | Kembalian | Status |
|--------|--------|---------|-----------|--------|
| `@builtin_i0()` | `Exact(0)` | — | `Interval` | Diimplementasikan |
| `@builtin_i1()` | `Exact(0)` | — | `Interval` | Diimplementasikan |
| `@builtin_interval_rev(i)` | `Exact(1)` | `[Interval]` | `Interval` | Diimplementasikan |
| `@builtin_interval_meet(i, j)` | `Exact(2)` | `[Interval, Interval]` | `Interval` | Diimplementasikan |
| `@builtin_interval_join(i, j)` | `Exact(2)` | `[Interval, Interval]` | `Interval` | Diimplementasikan |
| `@builtin_interval_eq(i, j)` | `Exact(2)` | `[Interval, Interval]` | `Bool` | Diimplementasikan |

- `@builtin_i0` dan `@builtin_i1` menghasilkan titik ujung interval `0` dan `1`.
- `@builtin_interval_rev(i)` menghitung pembalikan titik ujung (`1 - i`).
- `@builtin_interval_meet(i, j)` dan `@builtin_interval_join(i, j)` menghitung
  meet (`i ∧ j`) dan join (`i ∨ j`) kisi De Morgan.
- `@builtin_interval_eq(i, j)` membandingkan kesamaan dua suku interval.

### `Glue` pada muka kosong {#empty-face-glue}

`@builtin_glue_empty(@builtin_i0, family, evidence, base)` membentuk nilai bertipe `Glue<A>(@builtin_i0, family, evidence)`. Teruskan titik ujung primitif secara langsung. Variabel bernama `i0` tidak dapat membuktikan bahwa muka tersebut kosong. Kompiler memeriksa `family: pure fn(Interval) -> Type`, `evidence: fn(i: Interval) -> Equiv<family(i), A>` (dengan `core.math.hott.I` sebagai alias pustaka standar untuk `Interval`), dan `base: A`. Tidak ada dinding pada muka ini, sehingga tidak ada pemetaan ekuivalensi yang dijalankan.

Proyeksi berulang dapat mengembalikan basis yang sama. Untuk menjaga kepemilikan, `@builtin_glue_empty` menolak basis afina atau pinjaman eksklusif dengan `E405`.

`@builtin_unglue(g)` mengembalikan basis global bertipe `A` yang tersimpan dalam nilai terperiksa `g`. Meneruskan nilai di luar `Glue` memunculkan `E0444`. Aturan runtime ini tidak membangun graf pada muka tak-kosong maupun menerima suku `Glue` tak terperiksa di dalam kernel.

### Ruang nama terbuka `@builtin_*` {#the-open-builtin-namespace}

Ruang nama `@builtin_*` mencakup operasi interval dan `Glue` yang terdaftar di atas. Untuk nama tanpa entri di `REGISTRY`, kompiler menggunakan deklarasi pustaka standar dan aturan pengetikan khusus yang relevan. Operasi kubikal berikut memiliki aturannya sendiri.

- `@builtin_hcomp(phi, walls, base)` — komposisi homogen di atas rentang
  interval `phi: Interval`, keluarga dinding `Interval -> A`, dan saksi basis `base: A`
  (3 argumen).
- `@builtin_path_app(p, i)` — menerapkan `Path` kubikal `p` pada `i: Interval`
  (2 argumen).
- `@builtin_transport(p, x)` — mentranspor `x` sepanjang lintasan tipe `p`
  (2 argumen).

Penggunaan penanda **tipe** kubikal (seperti target alias `@builtin_*` tingkat
tipe) pada posisi nilai ditolak dengan `E0444`.

## Diagnostik waktu kompilasi {#compile-time-diagnostics}

### `@error("msg")` {#error-msg}

- **Aritas:** `Exact(1)` (`[TextLiteral]`) · **Daftar tata bahasa:** ya · **Status:** Diimplementasikan

Memancarkan error waktu kompilasi (`E0445`) yang membawa pesan literal dan membatalkan
kompilasi. Argumen harus berupa literal teks (`E0444` jika tidak).

```verum
@cfg(target_endian = "big")
@error("this cog requires a little-endian target");
```

### `@warning("msg")` {#warning-msg}

- **Aritas:** `Exact(1)` (`[TextLiteral]`) · **Daftar tata bahasa:** ya · **Status:** Diimplementasikan

Memancarkan peringatan waktu kompilasi yang membawa pesan literal dan melanjutkan
kompilasi, mengevaluasi ke `()`. Argumen harus berupa literal teks.

```verum
@warning("deprecated configuration flag enabled");
```

## Manipulasi token {#token-manipulation}

### `@stringify(expr)` {#stringify-expr}

- **Aritas:** `Exact(1)` (`[Any]`) · **Daftar tata bahasa:** ya · **Status:** Diimplementasikan

Mengembalikan teks sumber terformat dari `expr` sebagai konstanta `Text` waktu kompilasi
tanpa mengevaluasi `expr`.

```verum
let lhs: Text = @stringify(x + 2 * y);  // "x + 2 * y"
```

### `@concat(a, b, ...)` {#concat-a-b}

- **Aritas:** `AtLeast(0)` (`[Any]`) · **Daftar tata bahasa:** ya · **Status:** Diimplementasikan

Melipat nol atau lebih argumen literal menjadi satu konstanta `Text` pada waktu
kompilasi. `@concat()` tanpa argumen adalah valid dan mengevaluasi ke string kosong
`""`. Argumen non-literal ditolak saat lowering.

```verum
const EMPTY: Text = @concat();
const GREETING: Text = @concat("Hello, ", "world!");
```

## Konfigurasi build {#build-configuration}

### `@cfg(predicate)` {#cfg-predicate}

- **Aritas:** `Exact(1)` (`[CfgPredicate]`) · **Daftar tata bahasa:** ya · **Status:** Diimplementasikan

Mengevaluasi predikat konfigurasi waktu kompilasi melalui `CfgEvaluator` dan
menghasilkan konstanta `Bool`. Bentuk predikat yang didukung:

- Flag fitur: `@cfg(feature = "async")`
- Target OS / arsitektur / lebar pointer / endian: `@cfg(target_os = "linux")`,
  `@cfg(target_arch = "aarch64")`, `@cfg(target_pointer_width = "64")`
- Keluarga platform / mode: `@cfg(unix)`, `@cfg(windows)`, `@cfg(debug)`,
  `@cfg(test)`
- Kombinator: `@cfg(all(unix, feature = "tls"))`, `@cfg(any(debug, test))`,
  `@cfg(not(windows))`

```verum
fn handle(duration: Int) {
    if @cfg(feature = "metrics") {
        record_metric("request", duration);
    }
}

@cfg(target_os = "linux")
type Backend is EpollBackend;
@cfg(target_os = "macos")
type Backend is KqueueBackend;
```

Sebagai atribut deklarasi atau blok, `@cfg` mengecualikan item, metode,
kasus varian, field payload, dan blok pernyataan yang tidak aktif sebelum pemeriksaan tipe. Lihat
[Atribut](/id/docs/language/attributes#conditional-compilation-cfg) dan
[Registri Atribut](/id/docs/reference/attribute-registry#conditional-compilation).

## Lokasi sumber {#source-location}

Kelima fungsi meta lokasi sumber mengambil nol argumen (`Exact(0)`), tercantum
dalam `meta_function_name`, dan dapat ditulis polos (`@file`) atau dipanggil
(`@file()`).

:::caution{title="Keluaran codegen saat ini untuk @file, @line, dan @column"}

`@module()` dan `@function()` menghasilkan jalur modul penutup dan nama
fungsi. `@line()` dan `@column()` saat ini mengevaluasi ke `0`, dan `@file()`
mengembalikan prefiks modul penutup sementara posisi sumber per pemanggilan belum
dialirkan ke pembuatan kode VBC.

:::

### `@file()` {#file}

Mengembalikan pengidentifikasi berkas lokasi sumber saat ini sebagai `Text`.

```verum
print(f"logged from {@file()}");
```

### `@line()` {#line}

Mengembalikan nomor baris sumber sebagai `Int`.

```verum
print(f"at line {@line()}");
```

### `@column()` {#column}

Mengembalikan nomor kolom sumber berbasis-1 sebagai `Int`.

### `@module()` {#module}

Mengembalikan jalur bertitik modul saat ini sebagai `Text` (misalnya
`"cog.net.server"`).

```verum
let here: Text = @module();  // "cog.net.server"
```

### `@function()` {#function}

Mengembalikan nama sederhana fungsi penutup sebagai `Text`.

```verum
fn handle(req: Request) -> Response {
    log(@function(), req);  // "handle"
    process(req)
}
```

## Numerik {#numeric}

Empat belas fungsi meta numerik di-lower langsung menjadi instruksi VBC tunggal. Mereka
memasuki posisi ekspresi melalui `meta_call`, dan masing-masing diimplementasikan
dengan aritas tetap dan pemeriksaan argumen numerik.

Lima di antaranya bersifat **polimorfik atas `Numeric`** (`Int` atau `Float`): jika semua argumen
adalah `Int`, hasilnya adalah `Int`; jika ada argumen yang bertipe `Float`, hasilnya melebar
ke `Float`:

| Fungsi | Aritas | Argumen | Kembalian | Status |
|--------|--------|---------|-----------|--------|
| `@abs(x)` | `Exact(1)` | `[Numeric]` | `Int` atau `Float` | Diimplementasikan |
| `@min(a, b)` | `Exact(2)` | `[Numeric, Numeric]` | `Int` atau `Float` | Diimplementasikan |
| `@max(a, b)` | `Exact(2)` | `[Numeric, Numeric]` | `Int` atau `Float` | Diimplementasikan |
| `@clamp(v, lo, hi)` | `Exact(3)` | `[Numeric, Numeric, Numeric]` | `Int` atau `Float` | Diimplementasikan |
| `@pow(base, exp)` | `Exact(2)` | `[Numeric, Numeric]` | `Int` atau `Float` | Diimplementasikan |

Sembilan lainnya menerima **float masuk, `Float` keluar** (argumen integer dikonversi secara otomatis):

| Fungsi | Aritas | Argumen | Kembalian | Status |
|--------|--------|---------|-----------|--------|
| `@sqrt(x)` | `Exact(1)` | `[Float]` | `Float` | Diimplementasikan |
| `@sin(x)` | `Exact(1)` | `[Float]` | `Float` | Diimplementasikan |
| `@cos(x)` | `Exact(1)` | `[Float]` | `Float` | Diimplementasikan |
| `@tan(x)` | `Exact(1)` | `[Float]` | `Float` | Diimplementasikan |
| `@log(x)` | `Exact(1)` | `[Float]` | `Float` | Diimplementasikan |
| `@exp(x)` | `Exact(1)` | `[Float]` | `Float` | Diimplementasikan |
| `@floor(x)` | `Exact(1)` | `[Float]` | `Float` | Diimplementasikan |
| `@ceil(x)` | `Exact(1)` | `[Float]` | `Float` | Diimplementasikan |
| `@round(x)` | `Exact(1)` | `[Float]` | `Float` | Diimplementasikan |

```verum
let a = @abs(0 - 5);         // 5 (Int)
let b = @min(3, 7);          // 3 (Int)
let c = @max(3, 7);          // 7 (Int)
let d = @clamp(9, 1, 5);     // 5 (Int)
let e = @pow(2, 3);          // 8 (Int)

let r = @sqrt(4.0);          // 2.0 (Float)
let f = @floor(1.7);         // 1.0 (Float)
let g = @ceil(1.2);          // 2.0 (Float)
let h = @round(1.5);         // 2.0 (Float)

// Rekurensi Int polimorfik:
dp[i][j] = @max(dp[i - 1][j], dp[i][j - 1]);
```

## Jalan keluar backend {#backend-escape-hatches}

Bentuk tingkat rendah ini menargetkan VBC, assembly sebaris, LLVM, atau MLIR secara langsung.
Kode aplikasi sebaiknya mengutamakan fungsi pustaka standar biasa; nama-nama ini
ada terutama untuk `core/` dan kode sistem tingkat rendah.

| Fungsi | Aritas | Argumen | Kembalian | Status | Catatan |
|--------|--------|---------|-----------|--------|---------|
| `@intrinsic(name, ...)` | `AtLeast(1)` | `[TextLiteral, Any]` | diinferensi dari intrinsik | Diimplementasikan | Mengirimkan intrinsik VBC bernama. Argumen pertama harus berupa literal teks (`E0444` pada pengidentifikasi polos). |
| `@vbc(OPCODE, ...)` | `AtLeast(1)` | `[Ident, Any]` | diinferensi dari konteks | Diimplementasikan | Memancarkan intrinsik VBC berdasarkan pengidentifikasi opcode polos (digunakan di `core/math/`). Argumen pertama harus berupa pengidentifikasi. |
| `@asm(template, ...)` | `AtLeast(1)` | `[TextLiteral, Any]` | `()` | Diimplementasikan | Pernyataan assembly sebaris / barrier (mis. `@asm("lfence")`). Mengevaluasi ke `()` sebagai no-op pada interpreter Tingkat 0 sekuensial; emisi natif menargetkan Tingkat 1. |
| `@llvm(ir, ...)` | `AtLeast(1)` | `[TextLiteral, Any]` | diinferensi dari konteks / `()` | Diimplementasikan | Jalan keluar backend LLVM pada posisi ekspresi; mengevaluasi ke `()` di Tingkat 0. |
| `@llvm_only(reason, ...)` | `AtLeast(1)` | `[TextLiteral, Any]` | diinferensi dari konteks / `()` | Diimplementasikan | Biasanya ditulis sebagai atribut deklarasi (`@llvm_only(reason = "...")`); juga diterima pada posisi ekspresi dengan lowering yang sama seperti `@llvm`. |
| `@vbc_raw(OPCODE, ...)` | `AtLeast(1)` | `[Ident, Any]` | — | **Belum Diimplementasikan** (`E0442`) | Direservasi; ditolak saat pemanggilan. |
| `@mlir(op, ...)` | `AtLeast(1)` | `[TextLiteral, Any]` | — | **Belum Diimplementasikan** (`E0442`) | Direservasi; ditolak saat pemanggilan. |
| `@mlir_typed(op, ...)` | `AtLeast(1)` | `[TextLiteral, Any]` | — | **Belum Diimplementasikan** (`E0442`) | Direservasi; ditolak saat pemanggilan. |
| `@with_params(...)` | `AtLeast(1)` | `[Any]` | — | **Belum Diimplementasikan** (`E0442`) | Direservasi; ditolak saat pemanggilan. |

## Introspeksi runtime {#runtime-introspection}

| Fungsi | Aritas | Argumen | Kembalian | Status | Catatan |
|--------|--------|---------|-----------|--------|---------|
| `@get_tag(variant)` | `Exact(1)` | `[Any]` | `Int` | Diimplementasikan | Mengekstrak indeks tag diskriminan dari nilai tipe jumlah melalui VBC `GetTag`. |
| `@has_gpu()` | `Exact(0)` | — | — | **Belum Diimplementasikan** (`E0442`) | Direservasi; ditolak saat pemanggilan. |

## Penanganan error dan async {#error-handling-and-async}

| Fungsi | Aritas | Argumen | Kembalian | Status | Catatan |
|--------|--------|---------|-----------|--------|---------|
| `@catch(expr)` | `Exact(1)` | `[Any]` | `Result<T, E>` | Diimplementasikan | Mengevaluasi `expr` (memanggil closure tanpa argumen jika diberikan) di dalam batas VBC `TryBegin`/`TryEnd`, mengembalikan `Result.Ok(v)` atau `Result.Err(exc)`. |
| `@catch_cbgr_violation(expr)` | `Exact(1)` | `[Any]` | `Result<T, E>` | Diimplementasikan | Menangkap pelanggaran keamanan memori CBGR dari `expr` atau closure tanpa argumen sebagai `Result.Err(...)`. |
| `@block_on(expr)` | `Exact(1)` | `[Any]` | `T` | Diimplementasikan | Menjalankan ekspresi async secara sinkron di Tingkat 0 dan menghasilkan nilainya. |
| `@timeout(expr [, dur])` | `Range(1, 2)` | `[Any, Any]` | `T` | Diimplementasikan | Menerima 1 atau 2 argumen (digunakan baik sebagai pengubah nursery 1-argumen seperti `nursery @timeout(100.ms) { ... }` maupun dalam bentuk pemanggilan 2-argumen); menghasilkan argumen pertama yang telah dievaluasi. |

## Memori dan CBGR {#memory-and-cbgr}

| Fungsi | Aritas | Argumen | Kembalian | Status | Catatan |
|--------|--------|---------|-----------|--------|---------|
| `@forget(val)` | `Exact(1)` | `[Any]` | `()` | Diimplementasikan | Memindahkan kepemilikan `val` dan menekan destruktornya. |
| `@ref_eq(a, b)` | `Exact(2)` | `[Any, Any]` | `Bool` | Diimplementasikan | Menguji identitas referensi/pointer (`CmpI::Eq`). |
| `@get_generation(r)` | `Exact(1)` | `[Any]` | `Int` | Diimplementasikan | Membaca generasi CBGR yang dibawa oleh suatu referensi. |
| `@get_stored_generation(r)` | `Exact(1)` | `[Any]` | `Int` | Diimplementasikan | Membaca generasi CBGR yang tersimpan dalam header alokasi. |

## Koleksi dan unwrapping {#collections-and-unwrapping}

| Fungsi | Aritas | Argumen | Kembalian | Status | Catatan |
|--------|--------|---------|-----------|--------|---------|
| `@unwrap(expr)` | `Exact(1)` | `[Any]` | `T` | Diimplementasikan | Mengekstrak field payload 0 dari `Maybe<T>` atau varian pembawa data; panic jika tidak ada. |
| `@list_with_capacity([n])` | `Range(0, 1)` | `[Numeric]` | `List<T>` | Diimplementasikan | Mengalokasikan `List<T>` kosong dengan petunjuk kapasitas opsional. |
| `@byte_list_with_capacity([n])` | `Range(0, 1)` | `[Numeric]` | `List<Byte>` | Diimplementasikan | Mengalokasikan `List<Byte>` byte terkemas kosong (1 byte per elemen; bawaannya berkapasitas 16 jika dihilangkan). |

## Introspeksi tipe {#type-introspection}

:::caution{title="Direservasi dan ditolak (E0442)"}

Ketiga belas fungsi meta introspeksi tipe pada posisi ekspresi di bawah ini
terdaftar dalam `verum_ast::meta_fn::REGISTRY` dengan `Status::Unimplemented`.
Memanggil salah satunya pada posisi ekspresi ditolak dengan `E0442` yang menyebutkan
nama fungsi meta tersebut alih-alih mengembalikan `nil`:

```verum
let name = @type_name(Int);
// error<E0442>: `@type_name` is not implemented: the grammar's
//               `meta_function_name` production lists it, but no lowering
//               exists, so the call has no value to produce
```

Untuk ukuran, penjajaran, stride, nama tipe, dan ID tipe, gunakan
[Properti Tipe](/id/docs/language/type-properties) (`T.size`, `T.alignment`,
`T.stride`, `T.name`, `T.id`). Di dalam deklarasi `meta fn`, gunakan
meta-konteks `TypeInfo` (`core.meta.contexts.TypeInfo`).

:::

Semua bentuk yang menerima tipe meneruskan tipe tersebut sebagai **argumen posisional** di dalam
tanda kurung (`@type_name(T)`, `@fields_of(T)`, `@size_of(T)`), bukan sebagai
argumen tipe generik.

| Fungsi | Aritas | Argumen | Daftar tata bahasa | Kembalian yang dimaksudkan | Status |
|--------|--------|---------|--------------------|---------------------------|--------|
| `@type_name(T)` | `Exact(1)` | `[TypeName]` | ya | `Text` (utamakan `T.name`) | **Belum Diimplementasikan** (`E0442`) |
| `@type_fields(T)` | `Exact(1)` | `[TypeName]` | ya | `List<(Text, Type)>` | **Belum Diimplementasikan** (`E0442`) |
| `@type_of(expr)` | `Exact(1)` | `[Any]` | ya | `Type` | **Belum Diimplementasikan** (`E0442`) |
| `@fields_of(T)` | `Exact(1)` | `[TypeName]` | ya | `List<(Text, Type)>` | **Belum Diimplementasikan** (`E0442`) |
| `@variants_of(T)` | `Exact(1)` | `[TypeName]` | ya | `List<(Text, Type)>` | **Belum Diimplementasikan** (`E0442`) |
| `@field_access(val, "name")` | `Exact(2)` | `[Any, TextLiteral]` | ya | ekspresi field | **Belum Diimplementasikan** (`E0442`) |
| `@is_struct(T)` | `Exact(1)` | `[TypeName]` | ya | `Bool` | **Belum Diimplementasikan** (`E0442`) |
| `@is_enum(T)` | `Exact(1)` | `[TypeName]` | ya | `Bool` | **Belum Diimplementasikan** (`E0442`) |
| `@is_tuple(T)` | `Exact(1)` | `[TypeName]` | ya | `Bool` | **Belum Diimplementasikan** (`E0442`) |
| `@implements(T, Protocol)` | `Exact(2)` | `[TypeName, TypeName]` | ya | `Bool` | **Belum Diimplementasikan** (`E0442`) |
| `@size_of(T)` | `Exact(1)` | `[TypeName]` | tidak | `Int` (gunakan `T.size`) | **Belum Diimplementasikan** (`E0442`) |
| `@align_of(T)` | `Exact(1)` | `[TypeName]` | tidak | `Int` (gunakan `T.alignment`) | **Belum Diimplementasikan** (`E0442`) |
| `@type_id(T)` | `Exact(1)` | `[TypeName]` | tidak | `Int` (gunakan `T.id`) | **Belum Diimplementasikan** (`E0442`) |

### Tanda tangan permukaan yang dimaksudkan {#intended-surface-signatures}

- **`@type_name(T)`** — nama kanonis `T` sebagai `Text` (misalnya
  `"cog.models.User"`). Setara dengan `T.name`.
- **`@type_of(expr)`** — nilai tipe waktu kompilasi dari `expr`.
- **`@type_fields(T)` / `@fields_of(T)`** — deskriptor field dari tipe rekaman
  sesuai urutan deklarasi.
- **`@variants_of(T)`** — deskriptor varian dari tipe jumlah.
- **`@field_access(instance, "field")`** — akses field waktu kompilasi berdasarkan nama
  field literal.
- **`@is_struct(T)` / `@is_enum(T)` / `@is_tuple(T)`** — predikat klasifikasi
  `Bool`.
- **`@implements(T, P)`** — pengujian kesesuaian protokol `Bool`.
- **`@size_of(T)` / `@align_of(T)` / `@type_id(T)`** — digantikan oleh properti
  tipe `T.size`, `T.alignment`, dan `T.id`.

```verum
// Bentuk refleksi yang dimaksudkan di dalam meta fn (menggunakan metode TypeInfo):
meta fn describe<T>() using [TypeInfo] {
    for field in TypeInfo.fields_of<T>() {
        print(f"  {field.name}: {field.type_name}");
    }
}
```

## Builtin meta aset build dan info proyek {#build-asset-and-project-info-meta-builtins}

:::caution{title="Tidak ada di registri ekspresi @ (E0410 jika dipanggil dengan @)"}

Fungsi pembantu pemuatan aset dan penandaan versi di bawah ini terdaftar sebagai
builtin meta-interpreter di bawah `BuildAssets` dan `ProjectInfo`
(`crates/verum_compiler/src/meta/builtins/build_assets.rs` dan
`project_info.rs`), **bukan** dalam `verum_ast::meta_fn::REGISTRY`. Menulis
`@embed(...)`, `@embed_glob(...)`, `@codegen(...)`, `@version_stamp()`,
`@project_git_revision()`, atau `@project_build_time_ms()` pada posisi
ekspresi biasa gagal dengan error kompilasi keras `E0410`.

Di dalam `meta fn`, akses aset build dan metadata proyek melalui
konteks `BuildAssets` dan `ProjectInfo` (`core.meta.contexts`).

:::

### Builtin kotak pasir aset build (`BuildAssets`) {#build-asset-sandbox-builtins-buildassets}

Semua jalur diselesaikan secara relatif terhadap akar proyek dan direktori aset
yang dikonfigurasi:

- Jalur absolut (seperti `/etc/passwd`) ditolak sebelum pemanggilan sistem
  berkas apa pun.
- Penelusuran jalur (`..`) gagal dengan error kotak pasir.
- Symlink yang keluar dari akar proyek gagal dalam pemeriksaan resolusi jalur.
- Jalur adalah jalur literal relatif terhadap proyek tanpa ekspansi
  variabel lingkungan.

| Builtin | Tanda tangan | Deskripsi | Status ekspresi `@` |
|---------|--------------|-----------|---------------------|
| `include_bytes(path)` / `embed(path)` | `(Text) -> Bytes` | Memuat byte berkas relatif terhadap akar proyek | `E0410` sebagai `@embed` (khusus meta builtin) |
| `embed_glob(pattern)` | `(Text) -> List<(Text, Bytes)>` | Mencocokkan berkas proyek secara rekursif dalam urutan leksikografis (kedalaman telusur maks 64; mendukung `*`, `?`, dan `**` mandiri) | `E0410` sebagai `@embed_glob` (khusus meta builtin) |
| `load_text(path)` / `include_str(path)` | `(Text) -> Text` | Membaca teks UTF-8 relatif terhadap akar proyek | khusus meta builtin |
| `load_toml(path)` | `(Text) -> Map<Text, Any>` | Mem-parse berkas TOML tabel-akar menjadi `Map` waktu kompilasi | khusus meta builtin |
| `codegen(path [, fn_name])` | `(Text [, Text]) -> Any` | Mem-parse berkas TOML (`1` arg mengembalikan `Map<Text, Any>`); dengan `fn_name` (`2` arg), memanggil `meta fn` pengguna `fn_name` pada map tersebut dan mengembalikan `Any` (umumnya `List<Item>`) | `E0410` sebagai `@codegen` (khusus meta builtin) |
| `asset_exists(path)` | `(Text) -> Bool` | Memeriksa apakah jalur aset ada | khusus meta builtin |
| `asset_list_dir(path)` | `(Text) -> List<Text>` | Mendaftar entri direktori di bawah akar proyek | khusus meta builtin |
| `asset_metadata(path)` | `(Text) -> (UInt, UInt, Bool, Bool, Bool)` | Mengembalikan `(size, mtime_ns, is_dir, is_file, is_symlink)` | khusus meta builtin |

### Builtin penandaan versi (`ProjectInfo`) {#version-stamping-builtins-projectinfo}

Pipeline mengisi metadata proyek (versi `Verum.toml`, revisi git,
dan stempel waktu build) ke dalam konteks meta. Ketika revisi git atau
pembacaan jam sistem tidak tersedia (atau tidak diisi di dalam konteks meta),
`project_git_revision()` jatuh kembali ke `""` dan `project_build_time_ms()`
jatuh kembali ke `0`:

| Builtin | Tanda tangan | Cadangan | Status ekspresi `@` |
|---------|--------------|----------|---------------------|
| `version_stamp()` | `() -> (Text, Text, UInt)` | `(cog version, "", 0)` | `E0410` sebagai `@version_stamp` (khusus meta builtin) |
| `project_git_revision()` | `() -> Text` | `""` | `E0410` sebagai `@project_git_revision` (khusus meta builtin) |
| `project_build_time_ms()` | `() -> UInt` | `0` | `E0410` sebagai `@project_build_time_ms` (khusus meta builtin) |

## Ringkasan registri lengkap {#complete-registry-summary-all-66-rows-builtin}

Seluruh 68 entri terdaftar di bawah ini sesuai secara verbatim dengan
`crates/verum_ast/src/meta_fn.rs::REGISTRY` (ditambah ruang nama terbuka
`@builtin_*`). Baris yang ditandai **Belum Diimplementasikan** ditolak dengan
`E0442` saat pemanggilan.

| Fungsi meta | Aritas | Jenis argumen | Daftar tata bahasa | Kembalian | Status |
|-------------|--------|---------------|--------------------|-----------|--------|
| `@const` | `AtLeast(1)` | `[Any]` | ya | nilai dari expr | Diimplementasikan |
| `@builtin_i0` | `Exact(0)` | `[]` | tidak | `Interval` | Diimplementasikan |
| `@builtin_i1` | `Exact(0)` | `[]` | tidak | `Interval` | Diimplementasikan |
| `@builtin_interval_rev` | `Exact(1)` | `[Interval]` | tidak | `Interval` | Diimplementasikan |
| `@builtin_interval_meet` | `Exact(2)` | `[Interval, Interval]` | tidak | `Interval` | Diimplementasikan |
| `@builtin_interval_join` | `Exact(2)` | `[Interval, Interval]` | tidak | `Interval` | Diimplementasikan |
| `@builtin_interval_eq` | `Exact(2)` | `[Interval, Interval]` | tidak | `Bool` | Diimplementasikan |
| `@builtin_glue_empty` | `Exact(4)` | `[Interval, Any, Any, Any]` | tidak | `Glue<A>(@builtin_i0, family, evidence)` | Diimplementasikan |
| `@builtin_unglue` | `Exact(1)` | `[Any]` | tidak | `A` | Diimplementasikan |
| `@builtin_*` (ruang nama terbuka) | ditentukan deklarasi | ditentukan deklarasi | tidak | ditentukan deklarasi | ditentukan deklarasi |
| `@error` | `Exact(1)` | `[TextLiteral]` | ya | `!` (`E0445`) | Diimplementasikan |
| `@warning` | `Exact(1)` | `[TextLiteral]` | ya | `()` | Diimplementasikan |
| `@stringify` | `Exact(1)` | `[Any]` | ya | `Text` | Diimplementasikan |
| `@concat` | `AtLeast(0)` | `[Any]` | ya | `Text` | Diimplementasikan |
| `@cfg` | `Exact(1)` | `[CfgPredicate]` | ya | `Bool` | Diimplementasikan |
| `@file` | `Exact(0)` | `[]` | ya | `Text` | Diimplementasikan (prefiks modul) |
| `@line` | `Exact(0)` | `[]` | ya | `Int` | Diimplementasikan (mengembalikan `0`) |
| `@column` | `Exact(0)` | `[]` | ya | `Int` | Diimplementasikan (mengembalikan `0`) |
| `@module` | `Exact(0)` | `[]` | ya | `Text` | Diimplementasikan |
| `@function` | `Exact(0)` | `[]` | ya | `Text` | Diimplementasikan |
| `@type_name` | `Exact(1)` | `[TypeName]` | ya | — | Belum Diimplementasikan (`E0442`) |
| `@type_fields` | `Exact(1)` | `[TypeName]` | ya | — | Belum Diimplementasikan (`E0442`) |
| `@type_of` | `Exact(1)` | `[Any]` | ya | — | Belum Diimplementasikan (`E0442`) |
| `@fields_of` | `Exact(1)` | `[TypeName]` | ya | — | Belum Diimplementasikan (`E0442`) |
| `@variants_of` | `Exact(1)` | `[TypeName]` | ya | — | Belum Diimplementasikan (`E0442`) |
| `@field_access` | `Exact(2)` | `[Any, TextLiteral]` | ya | — | Belum Diimplementasikan (`E0442`) |
| `@is_struct` | `Exact(1)` | `[TypeName]` | ya | — | Belum Diimplementasikan (`E0442`) |
| `@is_enum` | `Exact(1)` | `[TypeName]` | ya | — | Belum Diimplementasikan (`E0442`) |
| `@is_tuple` | `Exact(1)` | `[TypeName]` | ya | — | Belum Diimplementasikan (`E0442`) |
| `@implements` | `Exact(2)` | `[TypeName, TypeName]` | ya | — | Belum Diimplementasikan (`E0442`) |
| `@size_of` | `Exact(1)` | `[TypeName]` | tidak | — (gunakan `T.size`) | Belum Diimplementasikan (`E0442`) |
| `@align_of` | `Exact(1)` | `[TypeName]` | tidak | — (gunakan `T.alignment`) | Belum Diimplementasikan (`E0442`) |
| `@type_id` | `Exact(1)` | `[TypeName]` | tidak | — (gunakan `T.id`) | Belum Diimplementasikan (`E0442`) |
| `@intrinsic` | `AtLeast(1)` | `[TextLiteral, Any]` | tidak | ditentukan intrinsik | Diimplementasikan |
| `@vbc` | `AtLeast(1)` | `[Ident, Any]` | tidak | diinferensi dari konteks | Diimplementasikan |
| `@vbc_raw` | `AtLeast(1)` | `[Ident, Any]` | tidak | — | Belum Diimplementasikan (`E0442`) |
| `@mlir` | `AtLeast(1)` | `[TextLiteral, Any]` | tidak | — | Belum Diimplementasikan (`E0442`) |
| `@mlir_typed` | `AtLeast(1)` | `[TextLiteral, Any]` | tidak | — | Belum Diimplementasikan (`E0442`) |
| `@asm` | `AtLeast(1)` | `[TextLiteral, Any]` | tidak | `()` | Diimplementasikan |
| `@llvm` | `AtLeast(1)` | `[TextLiteral, Any]` | tidak | diinferensi dari konteks | Diimplementasikan |
| `@llvm_only` | `AtLeast(1)` | `[TextLiteral, Any]` | tidak | diinferensi dari konteks | Diimplementasikan |
| `@with_params` | `AtLeast(1)` | `[Any]` | tidak | — | Belum Diimplementasikan (`E0442`) |
| `@get_tag` | `Exact(1)` | `[Any]` | tidak | `Int` | Diimplementasikan |
| `@has_gpu` | `Exact(0)` | `[]` | tidak | — | Belum Diimplementasikan (`E0442`) |
| `@abs` | `Exact(1)` | `[Numeric]` | tidak | `Int` atau `Float` | Diimplementasikan |
| `@sqrt` | `Exact(1)` | `[Float]` | tidak | `Float` | Diimplementasikan |
| `@sin` | `Exact(1)` | `[Float]` | tidak | `Float` | Diimplementasikan |
| `@cos` | `Exact(1)` | `[Float]` | tidak | `Float` | Diimplementasikan |
| `@tan` | `Exact(1)` | `[Float]` | tidak | `Float` | Diimplementasikan |
| `@log` | `Exact(1)` | `[Float]` | tidak | `Float` | Diimplementasikan |
| `@exp` | `Exact(1)` | `[Float]` | tidak | `Float` | Diimplementasikan |
| `@floor` | `Exact(1)` | `[Float]` | tidak | `Float` | Diimplementasikan |
| `@ceil` | `Exact(1)` | `[Float]` | tidak | `Float` | Diimplementasikan |
| `@round` | `Exact(1)` | `[Float]` | tidak | `Float` | Diimplementasikan |
| `@min` | `Exact(2)` | `[Numeric, Numeric]` | tidak | `Int` atau `Float` | Diimplementasikan |
| `@max` | `Exact(2)` | `[Numeric, Numeric]` | tidak | `Int` atau `Float` | Diimplementasikan |
| `@clamp` | `Exact(3)` | `[Numeric, Numeric, Numeric]` | tidak | `Int` atau `Float` | Diimplementasikan |
| `@pow` | `Exact(2)` | `[Numeric, Numeric]` | tidak | `Int` atau `Float` | Diimplementasikan |
| `@catch` | `Exact(1)` | `[Any]` | tidak | `Result<T, E>` | Diimplementasikan |
| `@catch_cbgr_violation` | `Exact(1)` | `[Any]` | tidak | `Result<T, E>` | Diimplementasikan |
| `@block_on` | `Exact(1)` | `[Any]` | tidak | `T` | Diimplementasikan |
| `@timeout` | `Range(1, 2)` | `[Any, Any]` | tidak | `T` | Diimplementasikan |
| `@forget` | `Exact(1)` | `[Any]` | tidak | `()` | Diimplementasikan |
| `@ref_eq` | `Exact(2)` | `[Any, Any]` | tidak | `Bool` | Diimplementasikan |
| `@get_generation` | `Exact(1)` | `[Any]` | tidak | `Int` | Diimplementasikan |
| `@get_stored_generation` | `Exact(1)` | `[Any]` | tidak | `Int` | Diimplementasikan |
| `@unwrap` | `Exact(1)` | `[Any]` | tidak | `T` | Diimplementasikan |
| `@list_with_capacity` | `Range(0, 1)` | `[Numeric]` | tidak | `List<T>` | Diimplementasikan |
| `@byte_list_with_capacity` | `Range(0, 1)` | `[Numeric]` | tidak | `List<Byte>` | Diimplementasikan |

## Lihat juga {#see-also}

- **[Atribut](/id/docs/language/attributes)** — `@derive`, `@verify`,
  `@repr`, `@cfg`, dan aturan atribut deklarasi.
- **[Registri Atribut](/id/docs/reference/attribute-registry)** — setiap
  atribut deklarasi terdaftar beserta target dan semantiknya.
- **[Metapemrograman](/id/docs/language/meta/overview)** — `meta fn`,
  `quote`, dan makro bertahap.
- **[Fungsi Bawaan](/id/docs/reference/builtins)** — padanan
  runtime (`print`, `assert`, `panic`).
- **[Properti Tipe](/id/docs/language/type-properties)** — `T.name`,
  `T.size`, `T.alignment`, `T.stride`, dan `T.id`.
