---
sidebar_position: 3
title: "Model Mental & Batu Rosetta"
description: "Berasal dari Rust, TypeScript, Go, atau C++ — peta sintaks berdampingan dan lima pergeseran paradigma inti di Verum."
locale: "id"
canonicalId: "getting-started/mental-model"
canonicalSha256: "832cc84ad849ebd6"
slug: "/id/docs/getting-started/mental-model"
---

# Model Mental & Batu Rosetta {#mental-model-rosetta-stone}

Jika Anda sudah menulis Rust, TypeScript, Go, atau C++, Anda sudah mengenal hampir
semua alur kendali dan pemodelan data Verum. Cara tercepat untuk menjadi
produktif adalah memetakan sintaks permukaan sekali dan memahami lima tempat
di mana Verum sengaja mengambil kompromi desain yang berbeda.

## Mulai cepat {#quick-start}

Lihat sintaks terpadu `type ... is` milik Verum (newtype, rekaman, tipe jumlah),
koleksi semantik (`List`, `Text`), pengujian pola `is`, dan interpolasi `f"..."`
dalam satu program yang dapat dijalankan:

```verum
type UserId is (Int);

type Account is {
    id: UserId,
    name: Text,
    roles: List<Text>,
};

type Access is Granted | Denied(Text);

fn check_admin(a: &Account) -> Access {
    if a.roles.contains(&"admin") {
        Access.Granted
    } else {
        Access.Denied(f"{a.name} lacks admin role")
    }
}

fn main() {
    let acct = Account {
        id: UserId(101),
        name: "Ada",
        roles: List.from(["admin", "reviewer"]),
    };
    assert(check_admin(&acct) is Access.Granted);
    print(f"mental-model ok: id={acct.id.0}, name={acct.name}");
}
```

## Batu Rosetta sintaks berdampingan {#side-by-side-syntax-rosetta-stone}

Verum menggunakan **satu bentuk terpadu `type ... is`** untuk tipe rekaman, tipe jumlah,
newtype, penyempurnaan, dan protokol, **nama semantik** untuk koleksi inti
(`List`, `Map`, `Text`), **tanpa makro berakhiran `!`**, dan
**konstruk waktu kompilasi berawalan `@`**.

| Konsep | Rust | TypeScript | Go | Verum |
|--------|------|------------|----|-------|
| Rekaman / struct | `struct Point { x: f64, y: f64 }` | `type Point = { x: number; y: number }` | `type Point struct { X, Y float64 }` | `type Point is { x: Float, y: Float };` |
| Tipe jumlah / tagged union | `enum Opt<T> { None, Some(T) }` | `type Opt<T> = { tag: "none" } \| { tag: "some"; v: T }` | struct bertag / interface | `type Opt<T> is None \| Some(T);` |
| Protokol / trait / interface | `trait Show { fn show(&self) -> String; }` | `interface Show { show(): string }` | `type Show interface { Show() string }` | `type Show is protocol { fn show(&self) -> Text; };` |
| Blok implementasi | `impl Show for Point { ... }` | `class Point implements Show { ... }` | receiver implisit `func (p Point) Show() string` | `implement Show for Point { ... }` |
| Generik & batasan | `fn dup<T: Clone>(x: &T) -> T` | `function dup<T extends Cloneable>(x: T): T` | `func Dup[T any](x T) T` | `fn dup<T: Clone>(x: &T) -> T` |
| Daftar, peta & teks | `Vec<T>`, `HashMap<K, V>`, `String` | `T[]`, `Map<K, V>`, `string` | `[]T`, `map[K]V`, `string` | `List<T>`, `Map<K, V>`, `Text` |
| Alokasi heap | `Box::new(x)` | GC otomatis | GC otomatis / `&T{}` | `Heap.new(x)` |
| Interpolasi string | `format!("x={x}")` | `` `x=${x}` `` | `fmt.Sprintf("x=%v", x)` | `f"x={x}"` |
| Nilai opsional & dapat gagal | `Option<T>`, `Result<T, E>` | `T \| null`, pengecualian | `(*T, bool)`, `(T, error)` | `Maybe<T>`, `Result<T, E>` |
| Impor & akar paket | `use foo::bar::Baz;`, `crate::...` | `import { Baz } from "./foo/bar"` | `import "foo/bar"` | `mount foo.bar.Baz;`, `cog....` |
| Visibilitas | `pub fn`, `pub(crate)` | `export function` | huruf kapital `Exported` | `public fn`, `public(cog)` |
| Atribut waktu kompilasi | `#[derive(Clone, Eq)]`, `#[cfg(...)]` | dekorator / plugin build | struct tag / `//go:build` | `@derive(Clone, Eq)`, `@cfg(...)` |
| Cetak & asersi | `println!("{x}")`, `assert_eq!(a, b)` | `console.log(x)`, `assert.strictEqual(a, b)` | `fmt.Println(x)`, `t.Fatalf(...)` | `print(f"{x}")`, `assert_eq(a, b)` |

:::tip{title="Berasal dari C++"}
Petakan `struct` dan `std::variant` ke `type ... is`, `std::vector` / `std::unordered_map` / `std::string` ke `List<T>` / `Map<K, V>` / `Text`, `std::unique_ptr<T>` ke `Heap<T>`, dan `concept` C++20 ke `protocol`. Pembersihan saat keluar cakupan menggunakan pernyataan `defer` dan `errdefer` secara eksplisit; referensi aman secara bawaan menggunakan `&T` yang diperiksa generasinya, sedangkan pointer mentah (`*const T`, `*mut T`) tetap tersedia di dalam blok `unsafe` pada profil `systems`.
:::

## Lima pergeseran paradigma {#the-five-paradigm-shifts}

### 1. Salin secara bawaan, `affine` dan `linear` secara opsional {#1-copy-by-default-opt-in-affine-and-linear}

Nilai biasa di Verum bersifat **tak terbatas (`unrestricted`)** — meneruskan sebuah tipe rekaman atau
angka tidak memicu perkelahian dengan borrow-checker pada hari pertama. Ketika suatu
tipe memodelkan sumber daya sekali pakai yang nyata seperti deskriptor berkas, penjaga kunci
(`lock guard`), soket, atau transaksi basis data, aktifkan aturan substruktural pada
deklarasi `type` itu sendiri:

```verum
type Point is { x: Float, y: Float };          // unrestricted: salin/gunakan secara bebas
type affine FileHandle is { fd: Int };         // at-most-once: hanya pindah, boleh di-drop
type linear Transaction is { tx_id: Int };     // exactly-once: wajib dikonsumsi
```

- **`affine`** mencegah duplikasi tidak disengaja (seperti tipe move-only di Rust)
  sementara tetap mengizinkan nilai di-drop.
- **`linear`** melangkah lebih jauh: kompiler menolak setiap jalur kendali
  yang membuang nilai tanpa meneruskannya ke fungsi pengonsumsi
  seperti `commit(tx)` atau `rollback(tx)`.
- Linearitas merambat secara otomatis melalui tipe rekaman dan tipe jumlah yang
  memuatnya, dan peminjaman (`&handle`) tidak pernah mengonsumsi pemiliknya.

Lihat [Tipe Linear & Affine](/id/docs/language/linearity) dan
[Model memori](/id/docs/language/memory-model).

### 2. Referensi tiga tingkat (`&T` → `&checked T` → `&unsafe T`) {#2-three-tier-references-t-checked-t-unsafe-t}

Keamanan memori di Verum dibangun di atas **CBGR (referensi generasional berbasis kapabilitas)**
alih-alih anotasi masa hidup (`lifetime`) wajib pada setiap
tanda tangan fungsi. Anda memilih seberapa banyak pemeriksaan yang dibawa setiap referensi:

| Tingkat | Sintaks | Target overhead | Cara keamanan ditetapkan |
|---------|---------|-----------------|--------------------------|
| Tingkat 0 (bawaan) | `&T`, `&mut T` | `< 15 ns` | Pemeriksaan generasi saat dereferensi; tidak memerlukan anotasi masa hidup. |
| Tingkat 1 | `&checked T` | `0 ns` | Analisis pelolosan (escape analysis) membuktikan secara statis bahwa objek rujukan hidup lebih lama daripada referensi. |
| Tingkat 2 | `&unsafe T` | `0 ns` | Pembuktian keamanan manual diperlukan di dalam kode `unsafe` (profil `systems`). |

Tulis `&T` biasa terlebih dahulu. Ketika pemrofilan mengidentifikasi loop dalam yang panas,
promosikan referensi yang terbukti aman menjadi `&checked T` tanpa menulis ulang struktur
data Anda di sekitar parameter masa hidup, dan cadangkan `&unsafe T` untuk
batas FFI atau alokator tingkat rendah.

Lihat [Referensi & CBGR](/id/docs/language/references) dan
[Internal CBGR](/id/docs/architecture/cbgr-internals).

### 3. Konteks (`using [...]`) vs properti komputasional {#3-contexts-using-vs-computational-properties}

Verum memisahkan **injeksi dependensi waktu jalan** dari **pelacakan efek samping
waktu kompilasi** ke dalam dua mekanisme yang berbeda:

| Mekanisme | Sintaks | Apa yang dilacak | Fase |
|-----------|---------|------------------|------|
| **Sistem konteks** | `context`, `provide`, `using [...]` | Dependensi waktu jalan yang dapat ditukar (`Database`, `Logger`, `Clock`, `FileSystem`, layanan kustom) | Waktu jalan (DI eksplisit) |
| **Properti komputasional** | Diinferensikan otomatis (`Pure`, `IO`, `Async`, `Fallible`, `Mutates`) | Efek samping yang teramati dalam tubuh fungsi dan fungsi yang dipanggilnya | Waktu kompilasi (`0 ns` biaya waktu jalan) |

```verum
context Logger {
    fn info(msg: Text);
}

fn process_order(id: Int) using [Logger] {
    Logger.info(f"processing order {id}");
}
```

Pemanggil menyediakan implementasi konkret melalui `provide` (misalnya,
logger terstruktur nyata di produksi atau spy dalam memori pada
pengujian unit). Fungsi bawaan kompiler seperti `print`, `assert`, dan `panic` tidak
memerlukan klausa `using [...]`.

:::info{title="Mengapa Verum tidak memiliki efek aljabar"}
Verum secara sengaja **tidak** memiliki efek aljabar (*algebraic effects*) atau
kelanjutan berbatas yang dapat dilanjutkan kembali (*resumable delimited continuations*),
dan tidak pernah menyebut properti komputasional sebagai «efek». Memisahkan DI waktu jalan
eksplisit (`using [...]`) dari properti komputasional yang diinferensikan menjaga tumpukan
panggilan tetap dapat diprediksi untuk pembangkitan kode AOT asli, menghilangkan transfer
kendali non-lokal yang tersembunyi, dan memberi tim model mental yang langsung: `using [...]`
mencantumkan *layanan apa yang harus disediakan*, sedangkan properti komputasional
menjelaskan *apa yang dilakukan fungsi tersebut*.
:::

Lihat [Sistem konteks](/id/docs/language/context-system).

### 4. Verifikasi bertahap (`check` → `verify` → `run --tier`) {#4-gradual-verification-check-verify-run-tier}

Verifikasi di Verum bersifat opsional per tipe dan per fungsi. Anda tidak
memerlukan pembuktian formal untuk mulai mengirimkan kode:

1. **Pemeriksaan tipe cepat (`verum check`)** — beriterasi dengan tipe rekaman biasa,
   tipe jumlah, dan protokol.
2. **Tambahkan penyempurnaan dan kontrak (`verum verify`)** — batasi invarian
   domain dengan penyempurnaan `{ self > 0 }` atau klausa `requires` / `ensures`
   dan lunasi melalui pipeline SMT Verum di bagian yang kebenarannya
   krusial.
3. **Pilih tingkat eksekusi Anda (`verum run --tier`)** — jalankan langsung
   pada interpreter VBC (bytecode Verum) (Tingkat 0) atau kompilasi ke kode mesin
   asli melalui LLVM AOT (Tingkat 1):

```bash
verum check app.vr                     # pemeriksaan tipe cepat
verum verify app.vr                    # melunasi penyempurnaan & kontrak melalui SMT
verum run --tier interpret app.vr      # Tingkat 0: interpreter VBC (pintasan: --interp)
verum run --tier aot app.vr            # Tingkat 1: biner asli LLVM (pintasan: --aot)
```

Mulailah dengan pemeriksaan waktu jalan di profil `application`, promosikan modul
kritis ke `@verify(static)` atau `@verify(formal)`, dan tingkatkan ke
`@verify(certified)` hanya untuk batas-batas yang memerlukan sertifikat
pembuktian.

Lihat [Verifikasi bertahap](/id/docs/verification/gradual-verification) dan
[Tingkat waktu jalan](/id/docs/architecture/runtime-tiers).

### 5. Jebakan 54 kata kunci yang tidak dapat diikat {#5-the-54-unbindable-keywords-gotcha}

Spesifikasi bahasa Verum hanya mencadangkan **3 kata kunci inti** (`let`,
`fn`, `is`), menjaga sebagian besar kosakata tata bahasa tetap kontekstual. Namun dalam
praktiknya, pengurai (*parser*) saat ini menolak **54** token kata kunci pada posisi
pengikatan variabel.

Mengikat kata-kata bahasa Inggris sehari-hari seperti `view`, `checked`, `match`, `in`,
`as`, `async`, `move`, `with`, `type`, `try`, `defer`, `static`, `const`,
`unsafe`, `public`, `private`, `mount`, `extern`, `unknown`, `typeof`,
`affine`, `linear`, `tensor`, `throws`, `finally`, atau kata alur kendali
(`if`, `else`, `for`, `while`, `loop`, `break`, `continue`, `return`)
akan menghasilkan `error<E071>`:

```verum
let view = get_slice();       // error<E071>: 'view' is a reserved keyword
let checked = validate(x);    // error<E071>: 'checked' is a reserved keyword

let slice_view = get_slice(); // OK
let is_checked = validate(x); // OK
```

Selain itu, `mut`, `ref`, `self`, `Self`, `true`, dan `false` tidak dapat
digunakan sebagai nama variabel. Setiap kali Anda menemui `E071`, ganti nama pengikatan
menjadi kata benda yang lebih spesifik atau tambahkan garis bawah di akhir (`view_`).

Lihat [Referensi kata kunci](/id/docs/reference/keywords) untuk klasifikasi tata bahasa
lengkap dan [Diagnostik](/id/docs/reference/diagnostics) untuk penjelasan galat.

## Ke mana selanjutnya {#where-to-go-next}

- **[Jam Pertama Anda](/id/docs/getting-started/first-hour)** — buka Studio,
  jalankan program dan skrip, serta verifikasi kontrak terbatas dari awal hingga akhir.
- **[Halo, Dunia](/id/docs/getting-started/hello-world)** — buat kerangka
  proyek dengan `verum new`, buktikan tipe penyempurnaan, dan jalankan pengujian.
- **[Tur Bahasa](/id/docs/getting-started/tour)** — tinjau tipe,
  protokol, konteks, konkurensi, verifikasi, dan metapemrograman.
- **Panduan migrasi bahasa:**
  - [Migrasi dari Rust](/id/docs/migrating/from-rust)
  - [Migrasi dari TypeScript](/id/docs/migrating/from-typescript)
  - [Migrasi dari Go](/id/docs/migrating/from-go)
- **[Ikhtisar Pustaka Standar](/id/docs/stdlib/overview)** — jelajahi
  koleksi, I/O, jaringan, konkurensi, dan modul verifikasi.
