---
sidebar_position: 1
title: Dari Rust
description: "Pemetaan konsep demi konsep bagi pengembang Rust yang beralih ke Verum."
locale: "id"
canonicalId: "migrating/from-rust"
canonicalSha256: "454af4de3c83c604"
slug: "/id/docs/migrating/from-rust"
---

# Bermigrasi dari Rust {#migrating-from-rust}

Verum akan terasa akrab bagi pengembang Rust. Pemetaan gambaran besar
di bawah ini membantu Anda menulis kode dengan cepat; detail-detail halusnya ditandai dengan
**Perbedaan**.

:::tip{title="5 galat kompilator pertama yang sering ditemui pengembang Rust"}
1. **Literal string ke `&Text` (`E400`):** `"hello"` bertipe `Text` yang dimiliki; kirimkan `&"hello"` saat fungsi mengharapkan `&Text`.
2. **Makro Rust dengan `!`:** tidak ada sintaksis makro `!` — tulis `print(...)`, `assert(...)`, `assert_eq(a, b)`, `panic(...)`, `f"x={x}"`, dan `@derive(...)`.
3. **Kata singkat tercadang/tidak dapat diikat (`E071`):** `view`, `checked`, `match`, `is`, `ref`, `move` tidak dapat digunakan sebagai nama variabel.
4. **Jalur menggunakan `.` bukan `::`:** tulis `Maybe.Some(x)`, `Result.Ok(v)`, `mount core.base.env;` (jangan pernah gunakan `::` dalam sumber Verum).
5. **Kontrak tidak gagal di bawah `verum check`:** `verum check` hanya memeriksa tipe; jalankan `verum verify` untuk memanggil pemecah SMT pada `requires`/`ensures`/penyempurnaan.
:::

## Mulai cepat {#quick-start}

Jalankan contoh ringkas ini untuk merasakan padanan langsung Verum bagi `struct`, `impl`, `Vec`, `String`, dan `Option` di Rust:

```verum
/// Idiomatic Verum side-by-side with Rust habits: `type ... is`, `List`, `Text`, `Maybe`, `implement`.
type Metric is {
    name: Text,
    samples: List<Int>,
};

implement Metric {
    fn total(&self) -> Int {
        let mut acc = 0;
        for v in &self.samples {
            acc = acc + *v;
        }
        acc
    }

    fn first(&self) -> Maybe<Int> {
        if self.samples.is_empty() { Maybe.None } else { Maybe.Some(self.samples[0]) }
    }
}

fn main() {
    let m = Metric { name: "latency_ms", samples: [12, 18, 15] };
    assert_eq(m.total(), 45);
    assert_eq(m.first(), Maybe.Some(12));
    print(f"{m.name}: total={m.total()}");
}
```

## Referensi cepat {#quick-reference}

| Rust | Verum |
|---|---|
| `struct Foo { x: i32 }` | `type Foo is { x: Int };` |
| `enum Foo { A, B(i32) }` | `type Foo is A \| B(Int);` |
| `trait Foo { ... }` | `type Foo is protocol { ... };` |
| `impl Foo for Bar { ... }` | `implement Foo for Bar { ... }` |
| `impl Bar { fn new() -> Self { ... } }` | `implement Bar { fn new() -> Bar { ... } }` |
| `fn foo() -> Option<i32>` | `fn foo() -> Maybe<Int>` |
| `Option<T>::Some(x)`, `None` | `Maybe.Some(x)`, `Maybe.None` |
| `Result<T, E>` | `Result<T, E>` (sama) |
| `Box<T>` | `Heap<T>` |
| `Arc<T>` | `Shared<T>` |
| `Rc<T>` | `Shared<T>` (berbasis ref-counting atomik; tidak ada `Rc` non-atomik terpisah) |
| `Vec<T>` | `List<T>` |
| `String`, `&str` | `Text`, `&Text` |
| `HashMap<K, V>` | `Map<K, V>` |
| `HashSet<T>` | `Set<T>` |
| `BTreeMap<K, V>` | `BTreeMap<K, V>` |
| `VecDeque<T>` | `Deque<T>` |
| `BinaryHeap<T>` | `BinaryHeap<T>` |
| `#[derive(Clone)]` | `@derive(Clone)` |
| `#[cfg(feature = "x")]` | `@cfg(feature = "x")` |
| `#[inline]`, `#[cold]` | `@inline`, `@cold` |
| `println!("{x}")` | `print(f"{x}")` — fungsi + literal format |
| `format!("x = {}", x)` | `f"x = {x}"` — literal, tanpa makro |
| `panic!("msg")` | `panic("msg")` |
| `assert!(cond)` | `assert(cond)` |
| `assert_eq!(a, b)` | `assert_eq(a, b)` |
| `matches!(x, P)` | `x is P` — operator, tanpa makro |
| `vec![1, 2, 3]` | `[1, 2, 3]` |
| `let _ = expr;` | `let _ = expr;` (sama) |
| `?` operator | operator `?` (sama) |
| `async fn f() -> T` | `async fn f() -> T` (sama) |
| `.await` | `.await` (sama) |
| `use std::collections::*;` | `mount core.collections.*;` |
| `mod foo;` | `module foo;` (submodul; `module a.b;` bertitik mendeklarasikan jalur modul berkas saat ini) |
| `pub`, `pub(crate)`, `pub(super)` | `public` (`pub` adalah sinonim yang diterima), `public(cog)`, `public(super)` |
| (tidak ada padanan) | `public(in path)` — membatasi ke subpohon bernama |
| (tidak ada padanan) | `protected` — dibatasi pada modul pendefinisi oleh pemeriksa akses |
| `unsafe { ... }` | `unsafe { ... }` (sama) |
| `&T` | `&T` (namun diperiksa CBGR) |
| `&'a T` | `&T` — CBGR memeriksa dereferensinya; `'a` diurai tetapi dibuang |
| (tidak ada padanan) | `&checked T` — referensi tanpa biaya yang terbukti aman |
| (tidak ada padanan) | `&unsafe T` — referensi tanpa biaya yang tidak diperiksa |
| `*const T`, `*mut T` | `*const T`, `*mut T` (sama) |

Penulisan visibilitas tidak menyiratkan aturan akses Rust yang identik.
`public(super)` (`pub(super)`) memberikan akses hanya kepada modul induk langsungnya.
`internal` berbeda dari `public(cog)` dan tetap terbatas pada
modul pendefinisi; `protected` tidak memberikan akses kepada tipe pengimplementasi atau
submodul melalui pemeriksaan akses. Jalur impor sumber dan pemuatan proyek
juga berbeda dalam cara mempertahankan deklarasi terbatas. Lihat
[Modul → visibilitas](/id/docs/language/modules#visibility) sebelum mengandalkan
pengubah ini sebagai batas impor.

---

## Kepemilikan & peminjaman {#ownership-borrowing}

Model inti yang sama. Perbedaan:

**Tidak ada anotasi lifetime pada tanda tangan.** Pemeriksaan generasi waktu-jalan
CBGR (referensi generasional berbasis kapabilitas) menyerap apa yang dilacak secara statis oleh analisis lifetime Rust.
Sintaksnya masih diterima — `fn f<'a>(x: &'a T)` tetap terurai — tetapi
anotasi lifetime dibuang dan tidak membatasi apa pun, sehingga bukanlah
jalan keluar bagi kasus yang tidak dapat diekspresikan CBGR. Gunakan `&checked T` ketika
Anda ingin kompilator menolak kode yang membutuhkan pemeriksaan waktu-jalan.

**Tiga tingkat referensi.** `&T` diperiksa oleh CBGR (anggaran desain < 15 ns,
biasanya beberapa nanodetik satu digit per dereferensi — satu perbandingan generasi+epoch
lokal pada cacheline). Analisis pelolosan (escape analysis) mempromosikan sebagian besar `&T` menjadi `&checked T` (tanpa biaya)
pada waktu kompilasi. Gunakan `&checked T` **secara eksplisit** ketika Anda ingin
kompilator menolak kode yang seharusnya memaksa pemeriksaan waktu-jalan.
`&unsafe T` digunakan untuk FFI dan primitif.

**Tidak ada lagi "melawan borrow checker."** Sebagian besar hal yang harus
distrukturkan ulang oleh pengembang Rust demi lifetime dapat diterima langsung oleh Verum — dengan sedikit
biaya waktu-jalan yang sering kali dihilangkan oleh analisis pelolosan.

---

## Enum → tipe jumlah {#enums-sum-types}

```rust
// Rust
enum Shape {
    Circle { radius: f32 },
    Square { side: f32 },
    Triangle(f32, f32, f32),
}
```

```verum
// Verum
type Shape is
    | Circle   { radius: Float }
    | Square   { side:   Float }
    | Triangle (Float, Float, Float);
```

Konstruksinya adalah `Shape.Circle { radius: 1.0 }` (menggunakan titik) —
konstruktor varian diberi ruang nama di bawah tipenya.

---

## Trait → protokol {#traits-protocols}

```rust
// Rust
trait Display {
    fn fmt(&self, f: &mut Formatter) -> fmt::Result;
}
```

```verum
// Verum
type Display is protocol {
    fn fmt(&self, f: &mut Formatter) -> FmtResult;
};
```

`trait` → `type ... is protocol`. Tipe terkait adalah `type Item;`
(sama). Metode bawaan disediakan di dalam badan protokol.

**Perluasan protokol**:

```verum
type Ord is protocol extends Eq {
    fn cmp(&self, other: &Self) -> Ordering;
};
```

**Koherensi**: "aturan yatim" (orphan rule) yang sama seperti Rust — setidaknya salah satu dari
protokol atau tipenya harus dimiliki oleh cog yang menyediakan impl tersebut.
Implementasi yang tumpang tindih tanpa `@specialize` adalah galat keras
(`error<E405>`) di bawah koherensi `strict` bawaan, sedangkan implementasi
yatim yang tidak tumpang tindih saat ini memancarkan peringatan `[coherence]`
alih-alih menggagalkan kompilasi. Perlakukan peringatan tersebut sebagai galat
yang harus Anda selesaikan (gunakan pembungkus newtype saat menjembatani tipe
dan protokol asing).

---

## Penanganan galat {#error-handling}

- `Result<T, E>` — API identik (`map`, `map_err`, `and_then`,
  `or_else`, `unwrap`, `unwrap_or_else`, `?`).
- `Option<T>` → `Maybe<T>` — API identik.
- Tipe jumlah galat bergaya `thiserror`: implementasikan `Display` (dan `Debug`)
  secara eksplisit pada tipe jumlah Anda (pada jalur kompilasi biasa, derive
  bawaan mengekspansi `Clone`, `Hash`, `PartialEq`, `Eq`, ditambah `Ord`/`Default`
  pada rekaman; `@derive(Debug, Display, Error)` saat ini memancarkan `W0507`).
- `anyhow::Error`: gunakan `core.base.result.Error` (juga diekspor sebagai
  `core.base.Error` — tipe penampung ringan yang membawa `message: Text`)
  ditambah galat bertipe milik Anda sendiri di bagian yang penting.

**`throws(E)`**: untuk fungsi yang dapat melempar tipe galat tertentu —
seperti Swift 6. Gunakan `throw E` di dalamnya, dan `?` untuk merambatkannya.

**`try { } recover { } finally { }`**: penanganan galat terstruktur.
Seperti blok `match` tetapi pada tingkat pernyataan, dengan jaminan
pembersihan.

---

## Iterator {#iterators}

Model mental yang sama. Setiap koleksi memiliki `.iter()`, `.iter_mut()`,
`.into_iter()`. Semua kombinator (`map`, `filter`, `fold`, dll.)
tersedia. Lihat [stdlib → base → Iterator](/id/docs/stdlib/base#iterator-and-adapters).

---

## Makro {#macros}

Tidak ada `!`. Semuanya menggunakan `@`:

```rust
// Rust
println!("hi {x}");
format!("hi {x}");
vec![1, 2, 3];
#[derive(Clone)]
struct Foo { ... }
```

```verum
// Verum
print(f"hi {x}");              // pemanggilan fungsi + literal format
let s = f"hi {x}";             // Text melalui literal format
let xs = [1, 2, 3];            // literal daftar, tanpa makro sama sekali
@derive(Clone)
type Foo is { ... };            // atribut
```

**Menulis makro prosedural Anda sendiri**: `meta fn` + `quote { ... }`.
Lihat [metapemrograman](/id/docs/language/meta/overview).

---

## Asinkron {#async}

- `async fn`, `.await`, `Future<Output = T>` — sama.
- `tokio::spawn` → `spawn`.
- `tokio::task::JoinHandle` → `JoinHandle<T>`.
- `futures::select!` → `select { ... }` — bukan makro, ekspresi kata kunci.
- `tokio::sync::mpsc::channel` → `bounded<T>(capacity)` (atau `channel<T>()` untuk tak berbatas).
- `tokio::time::sleep` → `sleep(duration).await`.
- `async_scoped` / `tokio_scoped` → `nursery { ... }` bawaan — sepenuhnya
  konkurensi terstruktur.
- Tidak perlu pembungkusan `Pin<Box<Future>>` untuk async-trait — protokol mendukung
  metode asinkron secara natif.

---

## No-std / sistem tertanam {#no-std-embedded}

`Verum.toml` (juga menerima `verum.toml`):

```toml
[language]
profile = "systems"          # mengizinkan unsafe + pointer mentah

[codegen]
tier = "aot"

[runtime]
heap_policy = "adaptive"     # atau gunakan @cfg(runtime = "embedded") di dalam kode
```

Alih-alih `#![no_std]`, deklarasikan profil `systems` dan batasi
kode yang memerlukan alokator dengan `@cfg(runtime = "embedded")`. Pustaka standar
Verum dipersatukan di bawah `core`; ketika konfigurasi runtime sistem tertanam
aktif, lapisan runtime yang bergantung pada OS dihilangkan dan
kode sistem tertanam menargetkan penyimpanan stack atau alokator kustom.

---

## Unsafe {#unsafe}

Blok `unsafe { ... }`, `unsafe fn`, blok `extern "C"` — bentuknya
sama. Tambahan: `&unsafe T` sebagai tingkat referensi eksplisit (Anda
tidak perlu membungkusnya di dalam blok `unsafe` untuk menyimpannya; Anda memerlukan `unsafe`
untuk melakukan dereferensi).

---

## Verifikasi — bagian yang baru {#verification-the-new-part}

Inilah alasan keberadaan Verum. Tidak ada padanan di Rust.

**Tipe penyempurnaan**:

```verum
fn divide(a: Int, b: Int { self != 0 }) -> Int { a / b }
```

Sistem tipe menolak pemanggil yang tidak dapat membuktikan `b != 0`. Mesin
verifikasi formal membuktikannya jika memungkinkan; analisis aliran mempersempit tipe
melintasi alur kendali; di mana pun kompilator tidak dapat membuktikannya, Anda mendapatkan
diagnostik terperinci beserta contoh penyangkal (counter-example).

**Kontrak**:

```verum
fn sqrt(x: Float { self >= 0.0 }) -> Float
    where ensures result * result == x    // diverifikasi secara statis
{ ... }
```

Tingkatkan secara bertahap:
1. Mulai dengan `@verify(runtime)` — penyempurnaan sebagai asersi.
2. Tambahkan tipe penyempurnaan di tempat invarian itu penting.
3. Tingkatkan ke `@verify(formal)` — mesin verifikasi formal membuktikan kewajiban pembuktiannya.
4. Eskalasi ke `@verify(thorough)` untuk pemeriksaan invarian/frame/terminasi wajib, `@verify(reliable)` untuk validasi silang dua mesin independen, atau `@verify(certified)` untuk sertifikat bukti yang dapat diekspor dan diperiksa oleh kernel.

Lihat [verifikasi bertahap](/id/docs/verification/gradual-verification).

---

## Perkakas {#tooling}

| Rust | Verum |
|---|---|
| `cargo new` | `verum new` |
| `cargo build` | `verum build` |
| `cargo run` | `verum run` |
| `cargo test` | `verum test` (himpunan flag yang kompatibel dengan libtest; lihat di bawah) |
| `cargo bench` | `verum bench` (pengambilan sampel beranggaran waktu, garis dasar) |
| makro `proptest!` | atribut `@property fn(args)` — bawaan, tanpa crate |
| `cargo-llvm-cov` | `verum test --coverage` (menginstrumentasi pencacah fungsi; ekspor disk/`llvm-cov` belum diimplementasikan) |
| `cargo check` | `verum check` |
| `cargo doc` | `verum doc` |
| `cargo fmt` | `verum fmt` |
| `cargo clippy` | `verum lint` |
| `cargo publish` | `verum package publish` |
| `Cargo.toml` | `Verum.toml` (juga menerima `verum.toml`) |
| `Cargo.lock` | `Verum.lock` (juga menerima `verum.lock`) |
| `rustup` | tidak diperlukan — `verum` adalah satu biner mandiri |

---

## Pengujian {#testing}

Permukaan pengujian Verum terintegrasi ke dalam biner `verum` — tidak ada
crate terpisah `proptest`, `criterion`, atau `insta` yang perlu dipasang
(`verum test --coverage` juga menambahkan instrumentasi pencacah fungsi dasar,
meskipun ekspor disk/`llvm-cov` belum diimplementasikan). Pemetaan mentalnya
kira-kira berbentuk seperti libtest, dengan pengujian properti bawaan:

```rust
// Rust — crate terpisah
#[test]
fn add_works() { assert_eq!(1 + 2, 3); }

#[test] #[ignore] fn slow_test() { /* … */ }

#[cfg(test)]
mod tests {
    use proptest::prelude::*;
    proptest! {
        #[test]
        fn add_commutes(a in 0i64.., b in 0i64..) {
            prop_assert_eq!(a + b, b + a);
        }
    }
}
```

```verum
// Verum — bawaan
@test
fn add_works() { assert_eq(1 + 2, 3); }

@test
@ignore("slow on CI")
fn slow_test() { /* … */ }

@property
fn add_commutes(a: Int { self >= 0 }, b: Int { self >= 0 }) {
    assert_eq(a + b, b + a);
}
```

Perbedaan penting:

- **Tidak ada `#[cfg(test)]`** — pengujian berada di bawah `tests/`, tidak pernah inline.
  Struktur per-berkas menggantikan boilerplate `mod tests`.
- **Tidak ada blok `proptest!`** — `@property` adalah atribut biasa pada
  `fn` biasa. Tipe penyempurnaan memberi makan generator, menghilangkan
  sebagian besar boilerplate `Strategy`.
- **Basis data regresi bawaan** — seed yang gagal disimpan ke
  `target/test/pbt-regressions.json` dan diputar ulang terlebih dahulu; commit berkas ini untuk
  cakupan CI permanen. Tidak ada berkas terpisah seperti `proptest-regressions/`.
- **Garis dasar bawaan** — `verum bench --save-baseline main`,
  `--baseline main`, `--noise-threshold 5.0` hadir langsung di dalam biner.
  Format keluaran mencakup `table`, `json`, `csv`, dan `markdown`.
- **Format keluaran**: `--format pretty | terse | json | junit | tap | sarif`.
  Tidak perlu adaptor `cargo2junit` atau `tap-junit`.

Referensi lengkap tersedia di **[Perkakas → Pengujian](/id/docs/tooling/testing)**;
panduan langkah demi langkah di **[Tutorial → Panduan langkah demi langkah pengujian](/id/docs/tutorials/testing-walkthrough)**
mencerminkan siklus pengembangan berbasis pengujian yang diharapkan oleh pengembang Rust.

---

## Hambatan awal yang umum {#common-first-pain-points}

1. **"Mengapa tidak ada lifetime?"** — CBGR menangani sebagian besar kasus pada waktu jalan. Gunakan
   `&checked T` ketika Anda ingin kompilator menjanjikan nol overhead.
2. **"Mengapa konstruktor menggunakan titik?"** — Varian dan fungsi
   terkait diberi ruang nama di bawah tipenya (`Shape.Circle { ... }`,
   `List.new()`). Konsisten di seluruh rekaman, tipe jumlah, dan protokol.
3. **"Di mana `cargo add`?"** — `verum deps add <dep>`. Kata kerja
   dependensi berada di bawah `deps` (`add` / `remove` / `update` /
   `list`) dan kata kerja registri di bawah `package` (`publish` /
   `search` / `install`).
4. **"Bagaimana cara membuat `Box<dyn Trait>`?"** — `Heap<dyn Protocol>`.
5. **"Di mana `mem::replace` / `mem::take`?"** — `core.base.memory.replace`
   (juga `core.intrinsics.memory.replace`) mengganti nilai di tempat dan
   mengembalikan nilai sebelumnya; `core.base.memory.take` mengganti nilai `Default`
   dengan `T.default()` dan mengembalikan nilai sebelumnya. `Maybe<T>` juga
   menyediakan `take(&mut self) -> Maybe<T>`. (Perhatikan bahwa `List.take(n)` tidak
   berkaitan — fungsi tersebut mengembalikan `n` elemen pertama.)
6. **"Mengapa `f"{x}"` bukan `format!("{x}")`?"** — string format adalah
   literal, bukan makro. Kompilator memvalidasinya.

---

## Lihat juga {#see-also}

- **[Tur bahasa](/id/docs/getting-started/tour)** — kursus singkat 10 menit.
- **[Prinsip Rekayasa](/id/docs/foundations/principles)** — mengapa Verum mengambil
  pilihan desain yang berbeda.
- **[Spektrum verifikasi](/id/docs/verification/gradual-verification)**
  — fitur yang tidak dimiliki Rust.
