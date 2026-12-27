---
sidebar_position: 35
title: "Penanda koersi"
description: "Bagaimana suatu tipe ikut serta dalam koersi lintas-tipe kompiler — dan mengapa kontainer tidak boleh ikut serta."
locale: "id"
canonicalId: "language/coercion-markers"
canonicalSha256: "4f5395a365b236d0"
slug: "/id/docs/language/coercion-markers"
---

# Penanda koersi {#coercion-markers}

Pemersatu (*unifier*) Verum **tidak** menebak tipe mana milik Anda yang boleh menggantikan
tipe lain. Suatu tipe ikut serta, secara eksplisit, dengan mengimplementasikan protokol penanda dari
`core/base/coercion.vr`. Penanda adalah protokol kosong — tanpa metode, tanpa
biaya *runtime* — sehingga permukaan koersi menjadi **deklarasi yang dapat Anda
baca**, bukan tabel yang tersembunyi di dalam kompiler.

```verum
mount core.base.coercion.{IntCoercible};

type Fd is (Int);

implement IntCoercible for Fd {}   // Fd kini dapat menggantikan Int

fn takes_int(n: Int) -> Int { n + 1 }

takes_int(Fd(7))   // 8
```

Penanda bekerja untuk tipe Anda sendiri, bukan hanya untuk tipe milik pustaka standar.

## Mulai cepat {#quick-start}

Daftarkan *newtype* kustom (`CustomFd`) ke dalam koersi bilangan bulat secara eksplisit dengan
`implement IntCoercible for CustomFd {}`:

```verum
mount core.base.coercion.{IntCoercible};

type CustomFd is (Int);

implement IntCoercible for CustomFd {}

fn next_fd(n: Int) -> Int {
    n + 1
}

fn main() {
    let fd = CustomFd(7);
    assert_eq(next_fd(fd), 8);
    print(f"coercion-markers ok: next={next_fd(fd)}");
}
```

## Daftar penanda {#the-markers}

| Penanda | Apa yang diperoleh dari mengimplementasikannya | Implementasikan untuk |
|--------|---------------------------|------------------|
| `IntCoercible` | Tipe menyatu dengan `Int` di kedua arah. | *Newtype* yang representasi *runtime*-nya **adalah** bilangan bulat: `FileDesc`, `Port`, `Duration` (nanodetik), `MachPort`, `VmAddress`. |
| `SizedNumeric` | Tipe numerik berukuran saling berkoersi satu sama lain (`USize` ↔ `UInt64`, `Int32` ↔ `Int64`, `Duration` ↔ `Int64`). | Pembungkus skalar numerik berukuran seperti `Duration` dan `Instant`. Jarang diperlukan dalam kode pengguna. |
| `TensorLike` | `Float ↔ Tensor<Float>` dalam aritmetika, sehingga `tensor + 1.0` tidak perlu diangkat (*lift*). | Nilai berbentuk tensor: `DynTensor`, `Vector`. |
| `RangeLike` | Tipe menyatu dengan tupel `(start, end)`, sehingga notasi irisan dapat dikomposisikan. | Tipe yang menyajikan bentuk interval: `Range`, `RangeInclusive`. |
| `ArrayCoercible` | Literal larik (`[1, 2, 3]`) menyatu dengan tipe di situs penggunaan. | Kontainer urutan: `List`, `Deque`. |
| `BytewiseFfi` | Tipe menyatu dengan `[Byte]` / `[UInt8]` untuk FFI. | Tipe yang tata letak di memorinya **adalah** cerminan bita *struct* C yang dipadatkan: `Sockaddr`, `SockaddrIn`. Jangan pernah untuk pembungkus tingkat lebih tinggi seperti `SocketStream`. |

`ArrayCoercible` menetapkan kompatibilitas tipe. Mengimplementasikannya tidak
menyediakan konversi *runtime* bagi kontainer maupun mengubah penyimpanan nilai
yang sudah ada. [Konversi pengembalian larik-ke-daftar](./types.md#returning-an-array-as-a-list) yang didukung
mengalokasikan dan menyalin di batas pengembalian fungsi atau *closure*. Situs penggunaan
lain memerlukan dukungan konversinya sendiri.

`Indexable` juga berada di `core/base/coercion.vr`, tetapi ia hanyalah **penanda
deklaratif semata** — pemersatu tidak membacanya, dan mengimplementasikannya tidak memicu
perilaku koersi kompiler apa pun. Pengindeksan (`xs[i]`) tetap berfungsi tanpanya.

## Kapan tidak boleh mengimplementasikan penanda {#when-not-to-implement}

| Skenario | Tindakan yang disarankan | Mengapa |
|---|---|---|
| Pembungkus domain yang harus mencegah pencampuran tidak disengaja (`UserId` vs `OrderId`) | **Jangan** mengimplementasikan `IntCoercible` | Menjaga pembedaan tingkat tipe alih-alih meleburnya kembali menjadi `Int` |
| Pegangan jaringan atau I/O tingkat tinggi (`TcpStream`, `File`) | **Jangan** mengimplementasikan `BytewiseFfi` | Hanya cerminan bita *struct* C datar yang dipadatkan yang boleh menyatu dengan `[Byte]` |
| Kontainer generik yang memerlukan konversi runtime | Implementasikan `From` / `Into` alih-alih `ArrayCoercible` | Penanda memandu pemersatuan (*unification*); penanda tidak menyintesis logika konversi runtime |

## Aturan yang penting {#the-rule-that-matters}

> Implementasikan penanda hanya untuk tipe yang **memang merupakan** hal yang berkoersi dengannya.

`IntCoercible` menyatakan "nilai dari tipe ini dapat digunakan di tempat `Int`
dideklarasikan, dan sebaliknya". Itu benar bagi deskriptor berkas. Itu tidak benar
bagi `Maybe`, `List`, atau rentang — hal-hal tersebut *berisi* sesuatu, bukan
bilangan bulat.

Perbedaan ini bukanlah soal gaya penulisan. Penanda pada suatu kontainer menonaktifkan pemeriksaan
tipe untuk setiap nilai bertipe tersebut, dan kegagalannya terjadi secara diam-diam:

```verum
// Jika Maybe<T> bersifat IntCoercible:
let m: Maybe<Int> = xs.first();
let z: Int = m;        // diterima — tidak ada yang mengonversi apa pun
print(z + 1);          // mencetak angka besar yang berbeda di setiap eksekusi
```

`z` menyimpan representasi mentah `Maybe`, dan `z + 1` menambahkan satu pada sebuah
pointer. Tidak ada panik, tidak ada peringatan, status keluar 0. Pengujian yang sekadar *menjalankan* kode
ini akan lolos; hanya pengujian yang memeriksa keluarannya yang menangkapnya.

Bentuk yang sama berlaku pada `let y: Int = xs;` untuk sebuah daftar, dan pada
argumen konstruktor: `Maybe.Some(xs.first())` membangun `Maybe<Maybe<Int>>`
di tempat `Maybe<Int>` dijanjikan.

Ketiganya ditolak oleh pemeriksa tipe:

```
error<E400>: Type mismatch: expected 'Int', found 'List<Int>'
error<E400>: Type mismatch: expected 'Int', found 'None(Unit) | Some(Int)'
error<E400>: Type mismatch: expected 'Int', found 'Maybe<Int>'
```

## Pengindeksan tidak memerlukan koersi {#indexing-does-not-need-a-coercion}

Kesalahan umum adalah menalar: "`xs[i]` menghasilkan bilangan bulat berukuran, sehingga
kontainernya harus berkoersi dengan `Int`". Kesimpulan itu keliru. Ekspresi indeks
menghasilkan **elemen**, dan pelebaran elemen-vs-`Int` — `slice[i] + 1`
dengan elemen bertipe `USize` — adalah hal yang sudah ditangani `IntCoercible` dan `SizedNumeric`
pada tipe elemen. Kontainer tidak pernah masuk ke dalam
perbandingan:

```verum
let mut xs: List<Int> = List.new();
xs.push(10); xs.push(20); xs.push(30);

let e: Int = xs[1];      // elemen, tidak ada koersi kontainer yang terlibat
let n: Int = xs.len();
for i in 0..3 { ... }    // rentang demikian juga
```

## Daftar periksa penanda {#marker-checklist}

Sebelum menambahkan `implement <Marker> for MyType {}`, jawablah pertanyaan berikut:

1. **Apakah representasi runtime-nya merupakan hal yang sama?** Sebuah *newtype* atas `Int`
   memenuhi syarat untuk `IntCoercible`; sebuah rekaman yang menyimpan `Int` di antara bidang
   lainnya tidak.
2. **Apakah situs penggunaannya memerlukan konversi runtime?** Penanda saja tidak
   menyediakannya. Periksa apakah kompiler atau metode konkret menyediakan
   konversi yang diperlukan di situs penggunaan tersebut; kompatibilitas tipe saja tidak cukup.
3. **Apakah metode lebih jelas?** `fd.as_int()` berbiaya satu pemanggilan dan tidak dapat
   diterapkan secara tidak sengaja. Utamakan cara ini apabila koersi hanyalah kemudahan alih-alih
   identitas.

## Lihat juga {#see-also}

- [Tipe](./types.md) — bentuk deklarasi, *newtype*, alias
- [Generik](./generics.md) — bagaimana parameter tipe disatukan
- [FFI](./ffi.md) — `BytewiseFfi` dan batas bita-penyangga
