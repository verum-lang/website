---
sidebar_position: 30
title: Properti Tipe
description: "Metadata tipe waktu kompilasi melalui T.size, T.alignment, T.name, dan sejenisnya."
locale: "id"
canonicalId: "language/type-properties"
canonicalSha256: "03c25b8d6e3345b6"
slug: "/id/docs/language/type-properties"
---

# Properti Tipe {#type-properties}

Verum memperlakukan tipe sebagai nilai kelas satu pada waktu kompilasi. Setiap
ekspresi tipe membawa sekumpulan **properti** — konstanta yang menjelaskan
bentuk, identitas, dan batas-batasnya — yang dapat diakses dengan notasi titik
biasa:

```verum
let s = Int.size;          // 8
let a = Float.alignment;   // 8
let m = UInt32.max;        // 4294967295
let n = Int.name;          // "Int"
```

Tanpa tanda kurung. Tanpa fungsi intrinsik. Properti adalah nilai yang melekat
pada tipe itu sendiri; kompilator menyelesaikannya dari deklarasi beserta
argumen tipenya. Pemanggilan generik yang diinterpretasikan mempertahankan argumen-argumen tersebut sebagai saksi.

Tata letak dan identitas menggunakan properti ini secara langsung; tidak ada fungsi
pustaka standar paralel seperti `size_of<T>()`, `align_of<T>()`, `stride_of<T>()`,
`bits_of<T>()`, `type_id<T>()`, atau `type_name<T>()`.
Nama-nama tersebut bukan bawaan kompilator implisit. Suatu proyek dapat
mendeklarasikan fungsinya sendiri dengan nama-nama tersebut; pemeriksaan tanda tangan
dan argumen biasa tetap berlaku.
Bentuk `@size_of(T)` dan `@align_of(T)` ditolak: gunakan `T.size` dan
`T.alignment`, atau `T.stride` saat memberi jarak antar elemen dalam larik.

## Kumpulan properti lengkap {#the-full-property-set}

Dari tata bahasa:

```ebnf
type_property_name = 'size' | 'alignment' | 'stride'
                   | 'min' | 'max' | 'bits' | 'name' | 'id' ;
```

| Properti     | Tipe    | Makna                                                |
|--------------|---------|------------------------------------------------------|
| `T.size`     | `Int`   | Ukuran nilai `T` dalam bita.                         |
| `T.alignment`| `Int`   | Penjajaran yang diperlukan dalam bita.               |
| `T.stride`   | `Int`   | Ukuran yang dibulatkan ke atas ke penjajaran — langkah dalam larik. |
| `T.min`      | `T`     | Nilai berhingga terkecil dari tipe skalar numerik.   |
| `T.max`      | `T`     | Nilai berhingga terbesar dari tipe skalar numerik.   |
| `T.bits`     | `Int`   | Lebar penyimpanan tipe numerik, `Bool`, atau `Char`. |
| `T.name`     | `Text`  | Nama tipe kanonis sebagai string waktu kompilasi.    |
| `T.id`       | `UInt64` | Identitas terperiksa dari tipe lengkap dalam satu program tertaut. |

Kompilator menyelesaikan properti dari metadata deklarasi. Kueri generik
mempertahankan saksi tipenya hingga spesialisasi atau eksekusi terinterpretasi.
Metadata yang hilang merupakan galat; sebuah properti bukanlah jaminan bahwa
refleksi sembarang dapat dieksekusi dalam konteks ekspresi konstan.

## Bekerja pada sembarang ekspresi tipe {#works-on-any-type-expression}

Properti yang berlaku bergantung pada tipe yang diselesaikan. Properti tata letak
bekerja pada tipe definisi pengguna maupun primitif.

```verum
// Primitif
Int.size                       // 8
Int32.size                     // 4
Int32.bits                     // 32
Int32.max                      // 2147483647
Float.alignment                // 8
Bool.size                      // 1
Char.size                      // 4 (nilai skalar Unicode)

// Tipe definisi pengguna
type Point is { x: Float, y: Float };
Point.size                     // 16
Point.alignment                // 8
Point.stride                   // 16

// Larik dan irisan
[Int; 10].size                 // 80
[Byte; 256].size               // 256
[Float; 4].alignment           // 8

// Referensi — konstanta waktu kompilasi untuk setiap tingkat
&Int.size                      // 16  (ThinRef: ptr + generasi + kapabilitas)
&checked Int.size              // 8   (tingkat 1: penunjuk mentah)
&unsafe Int.size               // 8   (tingkat 2: penunjuk mentah)
&[Int].size                    // 32  (FatRef: ThinRef + metadata + offset + cadangan)

// Tipe generik dalam fungsi polimorfik
fn describe<T>() {
    print(f"{T.name}: {T.size}B, align {T.alignment}");
}
```

Tipe jumlah biasa mencadangkan delapan bita untuk tag varian dan jumlah bidang.
Setiap bidang dari varian terbesar menambahkan satu slot nilai delapan bita. Tipe
jumlah yang hanya memiliki varian unit berukuran delapan. Tipe jumlah yang varian
terbesarnya membawa tiga bidang memiliki ukuran dan langkah 32 serta penjajaran
delapan. Muatan generik menempati slot yang sama. Properti ini mengecualikan header
alokasi.

Tipe jumlah dengan diskriminan tak bertanda eksplisit dapat menggunakan tata letak
ini apabila setiap varian membawa data. Kompilator memeriksa bahwa setiap tag muat
dalam lebar yang ditentukan. Misalnya, `@repr(UInt8)` menerima ordinal 0 hingga
255. Muatan tetap dimulai pada slot delapan bita berikutnya. Oleh karena itu,
varian dua bidang tetap membutuhkan 24 bita.

Kueri tata letak mendukung satu direktif `@repr(UInt8)`, `@repr(UInt16)`, atau
`@repr(UInt32)` pada tipe jumlah semacam itu. Jika terdapat varian unit, direktif
tata letak tambahan, atau representasi yang tidak didukung, lebar tag eksplisit
saja tidak dapat menetapkan ukuran dan penjajaran.

Di dalam `describe<T>`, setiap monomorfisasi menyubstitusi `T` konkret — terdapat
satu versi per `T` yang diberikan pemanggil, masing-masing dengan `T.size` yang
dilipat menjadi konstantanya.

## Properti numerik {#numeric-properties}

`T.min` dan `T.max` memberikan nilai berhingga terkecil dan terbesar dari tipe
skalar bilangan bulat atau titik-ambang yang terdaftar. Deklarasi yang diselesaikan
menyediakan representasi, lebar, dan ketertandaan. Alias transparan mempertahankan
batas tersebut, termasuk seluruh 128 bit dari `Int128` dan `UInt128`.

```verum
type Wide is UInt128; fn probe() -> Wide { Wide.max }
```

Di sini `probe` mengembalikan `2^128 - 1`. Tipe yang dinamai menyerupai tipe
numerik tidak otomatis memperoleh representasinya. Mengimplementasikan `Numeric`
saja juga tidak menyediakan batas skalar: tipe rekaman, `Bool`, dan `Char` tidak
dapat menggunakan `min` atau `max`.
Kueri konkret yang tidak didukung merupakan galat kompilasi.

Untuk tipe titik-ambang, `min` adalah nilai berhingga paling negatif, dan `max`
adalah nilai berhingga paling positif. Kedua properti tidak mengembalikan takhingga;
`min` tidak berarti nilai positif terkecil.

```verum
type Scalar is Float32; fn probe() -> Scalar { Scalar.min }
```

Ini mengembalikan batas bawah `Float32` berhingga, kira-kira `-3.4028235e38`.
Batas `Float64` yang bersesuaian kira-kira `-1.7976931348623157e308` dan
`1.7976931348623157e308`.

Kueri generik tetap ditangguhkan hingga spesialisasi atau eksekusi terinterpretasi
menyediakan saksi tipe yang lengkap:

```verum
fn bound<T>() -> T { T.min }
fn probe() -> Int128 { bound<Int128>() }
```

`probe` yang terspesialisasi mengembalikan `-2^127`. Pemanggilan terinterpretasi
gagal jika saksinya hilang atau terselesaikan ke tipe tanpa batas skalar.

`T.bits` menjelaskan lebar penyimpanan dan juga tersedia untuk `Bool` dan `Char`;
ketersediaan tersebut tidak memberi kedua tipe itu ekstremum numerik.

## Nama dan pengenal {#names-and-identifiers}

`T.name` adalah teks diagnostik yang diturunkan dari deklarasi yang diselesaikan.
Tipe nominal menyertakan modulnya; alias menggunakan nama target, dan argumen
generik tetap terlihat. Nama diagnostik tidak mengesahkan konversi tipe atau
menetapkan identitas.

```verum
module reflection;

type Word is UInt32;
type Tag<T> is { value: T };
type Alias<T> is Tag<T>;

fn declared_name<T>() -> Text { T.name }

fn main() {
    assert(declared_name<Word>() == "UInt32");
    assert(declared_name<Tag<Word>>() == "reflection.Tag<UInt32>");
    assert(declared_name<Alias<Word>>() == declared_name<Tag<UInt32>>());
}
```

`T.id` mengidentifikasi tipe lengkap yang terselesaikan **dalam satu program tertaut**.
Pada nilai rekaman, `entry.id` membaca bidang yang dideklarasikan dengan tipenya
sendiri. Pencarian bidang melalui pemilik pendereferensi mengikuti aturan yang sama.
Alias dinormalisasi ke targetnya. Deklarasi nominal yang berbeda, argumen generik,
panjang larik, serta mutabilitas atau tingkat keamanan referensi tetap berbeda.
Nama tampilan tidak menetapkan identitas.
Tipe unit dapat digunakan sebagai argumen generik dalam kueri identitas.
Kueri identitas membutuhkan deklarasi program tertaut; evaluator meta mandiri
tidak dapat mewujudkan identitas dari ejaan sumber.

```verum
type Tag<T> is { value: T };
type Alias<T> is Tag<T>;

fn identity<T>() -> UInt64 { T.id }

fn main() {
    assert(identity<Tag<Int>>() == identity<Alias<Int>>());
    assert(identity<Tag<()>>() == identity<Alias<Unit>>());
    assert(identity<Tag<Int>>() != identity<Tag<UInt64>>());
}
```

Setiap pengenal ringkas diperiksa terhadap kunci kanonis lengkapnya. Tabrakan
mengakibatkan kegagalan alih-alih menyamakan dua tipe. Saksi yang belum
terselesaikan, deklarasi yang hilang, alias siklik, dan penyarangan berlebihan juga
gagal. Tipe yang dapat dipanggil yang metadatanya tidak memuat kontrak komputasional
lengkap tidak dapat diidentifikasi.

Gunakan identitas untuk membandingkan tipe yang terselesaikan di dalam program.
Identitas tersebut tidak stabil lintas kompilasi, program yang ditautkan secara
terpisah, atau versi kompilator; jangan menyimpannya sebagai pengenal skema basis
data atau tag protokol jaringan. Kesamaan dua angka saja tidak mengesahkan konversi
tipe atau menggantikan saksi tipe yang terperiksa.

## Referensi, irisan, dan tupel {#references-slices-and-tuples}

Tipe referensi memiliki ukuran yang terdefinisi dengan baik per tingkat:

| Bentuk referensi     | Ukuran  | Catatan                                     |
|----------------------|---------|---------------------------------------------|
| `&T` (Tingkat 0, berukuran) | 16 bita | ThinRef — ptr + generasi + kapabilitas |
| `&T` (Tingkat 0, tak berukuran) | 32 bita | FatRef — ThinRef + metadata + offset + cadangan |
| `&checked T` (Tingkat 1) | 8 bita | penunjuk telanjang |
| `&unsafe T` (Tingkat 2)  | 8 bita | penunjuk telanjang |

Irisan `&[T]` selalu mengambil bentuk FatRef (32 bita).

Tupel ditata letaknya sebagai rekaman anonim:

```verum
(Int, Bool).size               // 16 — 8 untuk Int + 1 untuk Bool + 7 pengisi
(Int, Bool).alignment          // 8
(Byte, Byte, Byte).size        // 3
(Byte, Byte, Byte).alignment   // 1
```

## Penggunaan dalam penyempurnaan dan tipe {#use-in-refinements-and-types}

Properti tipe berpartisipasi dalam predikat penyempurnaan dan batas larik:

```verum
type ChunkBuffer is [Byte; 4096]
    where self.len() % Int.size == 0;

fn pack(x: Int) -> [Byte; Int.size] { ... }

type AlignedPtr<T> is &checked T
    where ((self as USize) % T.alignment) == 0;
```

Karena properti bersifat konstan, pemecah SMT memperlakukannya sebagai literal
numerik konkret selama verifikasi.

## Contoh {#examples}

### Penentuan ukuran arena {#arena-sizing}

```verum
mount core.mem.arena.GenerationalArena;

fn arena_for<T>(n: Int) -> GenerationalArena {
    GenerationalArena.new(n * T.stride)
}

fn alloc_slot<T>(arena: &mut GenerationalArena) -> Int {
    arena.alloc_aligned(T.size, T.alignment)
}
```

### Debug reflektif {#reflective-debug}

```verum
type Point is { x: Float, y: Float };

fn debug_layout<T>() {
    print(f"{T.name}: {T.size}B aligned {T.alignment}, stride {T.stride}");
}

fn main() {
    debug_layout<Point>();   // Point: 16B aligned 8, stride 16
    debug_layout<Int>();     // Int: 8B aligned 8, stride 8
    debug_layout<Bool>();    // Bool: 1B aligned 1, stride 1
}
```

### Asersi waktu kompilasi {#compile-time-assertion}

```verum
const _CHECK_INT_SIZE: () = if Int.size != 8 { @error("Expected 8-byte Int") };
```

## Lihat juga {#see-also}

- **[Tipe](/id/docs/language/types)** — tata bahasa tipe.
- **[Tipe Penyempurnaan](/id/docs/language/refinement-types)** — menggunakan `T.size` dalam predikat.
- **[`stdlib/mem`](/id/docs/stdlib/mem)** — operasi memori.
- **[Metapemrograman](/id/docs/language/meta/overview)** — pemrograman waktu kompilasi.
