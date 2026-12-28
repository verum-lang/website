---
sidebar_position: 8
title: "Tipe Data Aljabar"
description: "Dokumentasi Verum: Tipe Data Aljabar."
locale: "id"
canonicalId: "verification/adt-encoding"
canonicalSha256: "24bfc98ec70b2be0"
slug: "/id/docs/verification/adt-encoding"
---

# Tipe Data Aljabar {#algebraic-data-types}

Lapisan verifikasi Verum mengodekan tipe varian yang dideklarasikan
(`type T is A | B | C;`) dengan dua keluarga aksioma SMT yang saling
melengkapi: **keterpisahan berpasangan (*pairwise disjointness*)** dan **kelengkapan (*exhaustiveness*)**. Bersama-sama
keduanya memberi lapisan SMT informasi lengkap tentang penghuni dari
sort varian tanpa memperkenalkan tipe data ADT khusus ke dalam
konteks *solver* — pengodean berjalan sepenuhnya pada konstanta bilangan bulat
tak-terinterpretasi, menjaga setiap kueri SMT dalam kombinasi teori
yang ditangani dengan baik oleh backend.

Halaman ini menjelaskan pengodean tersebut, klaim yang didukungnya, dan
aksioma yang dikeluarkan oleh pemverifikasi atas nama Anda.

## Mulai cepat {#quick-start}

Definisikan tipe jumlah (`Shape`) dan pencocok murni yang menyeluruh (`shape_weight`) yang
konstruktor dan proyeksinya diterjemahkan dengan bersih ke dalam tipe data aljabar SMT:

```verum
type Shape is Circle(Int) | Rect(Int, Int);

pure fn shape_weight(s: &Shape) -> Int {
    match s {
        Shape.Circle(r) => r * r,
        Shape.Rect(w, h) => w * h,
    }
}

fn main() {
    let c = Shape.Circle(5);
    let r = Shape.Rect(4, 6);
    assert_eq(shape_weight(&c), 25);
    assert_eq(shape_weight(&r), 24);
    print(f"adt-encoding ok: c={shape_weight(&c)}, r={shape_weight(&r)}");
}
```

## Kontrak pengodean {#the-encoding-contract}

Untuk setiap deklarasi varian cakupan modul

```verum
public type Color is Red | Green | Blue;
```

pemverifikasi mengeluarkan — sebelum memeriksa teorema apa pun dalam modul —
dua keluarga fakta:

### 1. Keterpisahan berpasangan {#1-pairwise-disjointness}

Satu aksioma per pasangan konstruktor yang berbeda:

```
Color.Red   != Color.Green
Color.Red   != Color.Blue
Color.Green != Color.Blue
```

*N* konstruktor menghasilkan *N·(N−1)/2* aksioma. Ini ditegaskan pada
*solver* di `ProofSearchEngine::try_smt_discharge` bersama
`requires` tingkat pengguna dan invarian pustaka standar.

### 2. Kelengkapan {#2-exhaustiveness}

Untuk setiap parameter teorema `p: Color`, hipotesis

```
p == Color.Red || p == Color.Green || p == Color.Blue
```

ditambahkan ke himpunan hipotesis kewajiban sebelum tujuan
dikirim ke *solver*. Digabungkan dengan keterpisahan berpasangan, ini
berarti *solver* mengetahui:

* `p` mengambil tepat satu dari nilai konstruktor yang dideklarasikan, dan
* nilai-nilai tersebut saling berbeda satu sama lain.

Kelengkapan dikeluarkan berdasarkan per parameter — parameter
yang bertipe bukan varian tidak menerima tambahan apa pun.

## Apa yang dapat Anda buktikan {#what-you-can-prove}

Pengodean ini mendukung setiap klaim yang dapat diekspresikan atas varian
nol-argumen (*enum*):

### Refleksivitas dan identitas {#reflexivity-and-identity}

```verum
theorem ctor_reflex(): Color.Red == Color.Red { proof by auto }
```

### Perbedaan {#distinctness}

```verum
theorem red_ne_green(): Color.Red != Color.Green { proof by auto }
```

Menggunakan aksioma keterpisahan.

### Kelengkapan {#exhaustiveness}

```verum
theorem color_enum(c: Color):
    c == Color.Red || c == Color.Green || c == Color.Blue
{ proof by auto }
```

Menggunakan hipotesis kelengkapan untuk `c`.

### Eliminasi kasus berbasis negasi {#negation-based-case-elimination}

```verum
theorem non_red_implies(c: Color) requires c != Color.Red:
    c == Color.Green || c == Color.Blue
{ proof by auto }
```

Diturunkan dari kelengkapan ditambah `requires`.

### Pencocokan pola atas varian {#pattern-matching-over-variants}

```verum
fn color_to_int(c: Color) -> Int
    ensures result == 1 || result == 2 || result == 3
{
    match c {
        Color.Red => 1,
        Color.Green => 2,
        Color.Blue => 3,
    }
}
```

Penerjemah `match` menurunkan ke rantai `ite` menggunakan
aksioma keterpisahan untuk menyebarkan identitas konstruktor melalui
setiap cabang.

## Cakupan dan batasan {#scope-and-limits}

**Dalam cakupan** (otomatisasi penuh):

* Varian nol-argumen (*nullary*) — `type T is A | B | C;` tanpa muatan.
* Klaim kesamaan / perbedaan berpasangan.
* Klaim kelengkapan atas konstruktor yang dideklarasikan.
* Ekspresi `match` dengan diskriminator literal atau referensi konstruktor.
* Kombinasi dari hal-hal di atas — rantai `requires`/`ensures`,
  konjungsi, disjungsi, implikasi.

**Batasan saat ini** (tidak ditangani oleh pengodean konstruktor nol-argumen):

* Varian dengan argumen muatan — `Maybe.Some(T)`, `Cons(T, List<T>)`.
  Pengodean saat ini dapat menyatakan `Maybe.None != Maybe.Some` karena
  referensi konstruktor adalah simbol SMT yang berbeda, tetapi tidak dapat
  mengurai suku `Maybe.Some(v)` dan bernalar atas `v`.
* Kesamaan struktural modulo argumen konstruktor — dua
  suku `Cons(1, [2,3])` menjadi sama karena komponen-komponennya
  sama.
* Prinsip rekursi induktif — `∀c: T. P(c)` yang direduksi menjadi
  penalaran kasus demi kasus.

Untuk klaim tersebut gunakan strategi `@verify(certified)` atau
badan `proof by induction` dengan badan kasus eksplisit; lapisan
*solver* yang mendasarinya memiliki dukungan tipe data ADT bawaan
(diaktifkan melalui jalur SyGuS pada `@verify(synthesize)`). Verum
juga mengeluarkan tipe data SMT nyata untuk `Type::Variant` melalui penerjemah
tipe — setiap varian menjadi konstruktor dengan
medan bertipe muatan, dan tipe varian yang identik secara struktural
di-cache ke sort yang sama.

## Cara registri diisi {#how-the-registry-is-populated}

Di awal setiap lintasan verifikasi bukti,
`proof_verification::variants::ProofVariants::collect` menelusuri
deklarasi `ItemKind::Type` lokal maupun yang di-mount secara publik dengan
badan `TypeDeclBody::Variant`, lalu `ProofVariants::register_theorems`
mengisi `ProofSearchEngine`:

1. **Varian nol-argumen berhingga lokal** (`FiniteVariant::from_declaration`
   dengan `constructors.len() > 1`) didaftarkan melalui
   `engine.register_local_variant(finite)`, menyediakan keterpisahan
   konstruktor berpasangan dan kelengkapan tertutup pada setiap konteks
   *solver* `try_smt_discharge`.
2. **Tipe varian lainnya** didaftarkan melalui
   `engine.register_variant_type(name, constructors)` dan dikonsultasikan oleh
   lintasan elaborasi hipotesis ketika parameter teorema bertipe sebagai
   varian.

Tidak ada penulisan permanen pustaka standar — perangkat yang sama berlaku
tanpa pembedaan untuk tipe buatan pengguna, tipe pustaka standar
(`Maybe`, `Result`), dan tipe korpus eksternal.

## Kesahihan {#soundness}

Pengodean ini bersifat konservatif berdasarkan konstruksi:

* Aksioma keterpisahan menyatakan `T.A != T.B` — ini sahih untuk
  interpretasi apa pun yang menggunakan nilai berbeda untuk konstruktor
  sintaktis yang berbeda, yang merupakan semantik bahasa yang
  dideklarasikan.
* Aksioma kelengkapan menyatakan disjungsi atas konstruktor yang
  dideklarasikan — sahih untuk tipe varian tertutup apa pun. Verum tidak
  memiliki varian terbuka/dapat-diperluas pada lapisan ini.
* Klaim yang salah akan gagal:
  `theorem missing_blue(c: Color): c == Color.Red || c == Color.Green { proof by auto }`
  (menghilangkan `Color.Blue`) melaporkan contoh penyangkal `c = Color.Blue` dengan tepat.

Uji regresi kesahihan teorema-salah memverifikasi bahwa penghilangan
konstruktor mana pun yang dideklarasikan menyebabkan kewajiban ditolak dengan
varian yang hilang sebagai contoh penyangkal.

## Petunjuk implementasi {#implementation-pointers}

* Modul `proof_verification::variants` (`crates/verum_compiler/src/phases/proof_verification/variants.rs`):
  * `ProofVariants::collect(module, mounted)` — mengumpulkan deklarasi varian lokal dan yang di-mount.
  * `ProofVariants::register_theorems(engine)` — mendaftarkan varian lokal berhingga dan tipe varian pada mesin pencarian bukti.
  * `ProofVariants::register_reflection(registry)` — mendaftarkan nama tipe varian untuk refleksi penyempurnaan.
* Modul `proof_search`:
  * `ProofSearchEngine::register_local_variant` — pendaftaran keterpisahan dan kelengkapan varian-berhingga.
  * `ProofSearchEngine::register_variant_type` — registri varian.
  * `try_smt_discharge` — titik penegasan.
* Modul `translate`:
  * Lengan akses medan membedakan `Type.Variant` (penerima huruf
    besar) dari akses medan rekaman, sehingga kedua sisi
    `c == Color.Red` menandakan simbol SMT yang sama.

## Bacaan lanjutan {#further-reading}

* [Perutean SMT](smt-routing.md) — cara adaptor *solver* dikirimkan.
* [Refleksi penyempurnaan](refinement-reflection.md) — pembukaan fungsi
  pengguna pada tingkat *solver*.
* [Pembuktian](proofs.md) — permukaan taktik dan bentuk badan bukti.
