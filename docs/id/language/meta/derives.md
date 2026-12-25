---
sidebar_position: 7
title: Implementasi protokol turunan
description: Hasilkan implementasi terperiksa untuk Clone, kesetaraan, hashing, pengurutan, bawaan, dan baris basis data bertipe dari bidang-bidang tipe Verum.
locale: "id"
canonicalId: "language/meta/derives"
canonicalSha256: "cd7b2aed8aaacfbd"
slug: "/id/docs/language/meta/derives"
---

# Implementasi protokol turunan {#derived-protocol-implementations}

Gunakan `@derive` ketika perilaku suatu tipe mengikuti secara langsung dari
bidang-bidang yang disimpannya. Kompilator menghasilkan blok `implement` biasa
yang melewati pemeriksa tipe reguler, sehingga pemanggil generik dapat
mensyaratkan batasan protokol tersebut dalam tanda tangannya.

| Atribut | Target | Perilaku |
| --- | --- | --- |
| `@derive(Clone)` | Tipe rekaman atau tipe jumlah nominal | Merekonstruksi rekaman atau varian aktif dari bidang-bidangnya. |
| `@clone(copy)` | Bidang bernama dari tipe yang menurunkan `Clone` | Menyalin nilai yang disimpan secara langsung. Mensyaratkan `Copy` pada pembawanya dan mempertahankan penyempurnaan yang dideklarasikan pada bidang tersebut. |
| `@derive(PartialEq)` | Tipe rekaman atau tipe jumlah nominal | Membandingkan bidang-bidang yang bersesuaian melalui operasi kesetaraan yang dideklarasikan. Varian yang berbeda bernilai tidak setara. |
| `@derive(Eq)` | Tipe rekaman atau tipe jumlah nominal | Menghasilkan perbandingan struktural dan mensyaratkan kesetaraan refleksif (`Eq`) untuk komponennya. |
| `@derive(Hash)` | Tipe rekaman atau tipe jumlah nominal | Melakukan hash pada bidang dalam urutan deklarasi. Tipe jumlah juga melakukan hash pada diskriminator varian aktifnya. |
| `@derive(Ord)` | Rekaman proyek yang tidak kosong | Menghasilkan perbandingan leksikografis dalam urutan deklarasi. Pustaka standar menyediakan `PartialOrd` melalui implementasi selimutnya untuk `Ord`. |
| `@derive(Default)` | Rekaman proyek yang tidak kosong | Membangun rekaman dengan memanggil `Default.default()` milik setiap tipe bidang. |
| `@derive(TypedRow)` / `@derive(MysqlTypedRow)` | Rekaman baris basis data | Menghasilkan implementasi pendekodean baris SQL bertipe untuk baris hasil PostgreSQL/SQLite atau MySQL. |

## Clone {#clone}

Metode yang dihasilkan meminjam sumbernya. Untuk setiap bidang biasa, metode
ini memanggil implementasi `Clone` dari tipe yang disimpan secara persis.
Implementasi kustom dapat mengalokasikan, berbagi penyimpanan, atau menghitung
nilai baru; kontainer mewarisi pilihan tersebut. Tipe jumlah mempertahankan
diskriminatornya dan hanya mengunjungi payload dari varian yang dipilih.

Bidang bernama dapat secara eksplisit meminta salinan nilai persis dengan
`@clone(copy)`. Pembawa bidang harus mengimplementasikan `Copy`. Untuk bidang
yang disempurnakan, kompilator membaca nilai asli pada tipe deklarasi
lengkapnya, mempertahankan predikatnya. Memanggil `clone` milik pembawa
sembarang tidak akan memberikan jaminan tersebut.

```verum
@derive(Clone)
type Sample<T> is { @clone(copy) sequence: Int { >= 1 }, value: T };

fn copy_sample<T: Clone>(sample: &Sample<T>) -> Sample<T> {
    sample.clone()
}
```

Di sini `sequence` disalin tanpa perubahan dan `value` menggunakan implementasi
`Clone`-nya sendiri. Pemanggil dengan `Sample<T>` harus menyediakan bukti
untuk `T: Clone`. Memberi sebuah tipe metode inheren bernama `clone` hanya
menyediakan metode tersebut; batasan protokol memerlukan implementasi
protokol.

Gunakan `implement Clone for T` manual ketika penyalinan bergantung pada
invarian lintas bidang, atau ketika suatu bidang memerlukan operasi khusus
domain untuk mempertahankan invariannya. Implementasi tersebut harus membangun
nilai yang lengkap. Lihat
[kontrak penyalinan nilai](/id/docs/language/memory-model#copy-depth) untuk
semantik penetapan dan penyimpanan yang dimiliki.

## Kesetaraan dan hashing {#equality-and-hashing}

Gunakan `PartialEq` untuk relasi yang menerima nilai non-refleksif (seperti
`NaN` titik-mengambang). Pilih `Eq` hanya ketika setiap komponen yang disimpan
mendukung kesetaraan refleksif.

Saat mendefinisikan kesetaraan atau hashing secara manual untuk sebuah kunci,
pastikan bahwa kunci yang setara memasukkan data yang identik ke hasher. Untuk
tipe jumlah turunan, diskriminan varian aktif berkontribusi pada kesetaraan
maupun hashing.

## Pengurutan dan nilai bawaan {#ordering-and-defaults}

Dalam build proyek, kompilator menghasilkan `Ord` dan `Default` untuk rekaman
yang tidak kosong:

- `Ord` turunan merangkai `self.<field>.cmp(&other.<field>)` dengan
  `Ordering.then` sesuai urutan deklarasi. Pustaka standar menyediakan
  `PartialOrd` melalui implementasi selimut `implement<T: Ord> PartialOrd for T`.
- `Default` turunan membangun rekaman dengan memanggil `<FieldType>.default()`
  untuk setiap bidang.

## Derive yang tidak didukung {#unsupported-derives}

Permintaan `@derive(...)` yang tidak diterapkan dalam sumber proyek
menghasilkan peringatan `W0507`. Ini mencakup nama derive yang didefinisikan
pengguna dan protokol tanpa generator sumber biasa (seperti `Copy`, `Debug`,
`Display`, `Serialize`, `Deserialize`, atau `Builder`). Sediakan blok
`implement Proto for T` eksplisit untuk protokol tersebut. Lihat
[registri atribut](/id/docs/reference/attribute-registry#derive) untuk tabel
derive lengkap.
