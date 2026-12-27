---
sidebar_position: 7
title: Implementasi protokol turunan
description: Hasilkan implementasi terperiksa untuk Clone, kesetaraan, hashing, pengurutan, bawaan, dan baris basis data bertipe dari bidang-bidang tipe Verum.
locale: "id"
canonicalId: "language/meta/derives"
canonicalSha256: "cf9dcaa55c052053"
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

## Mulai cepat {#quick-start}

Turunkan `Clone`, `PartialEq`, dan `Eq` pada rekaman generik, gabungkan
`@clone(copy)` dengan bidang yang disempurnakan, dan teruskan rekaman ke
pemanggil generik yang dibatasi oleh `T: Clone`:

```verum
@derive(Clone, PartialEq, Eq)
type Sample<T> is { @clone(copy) sequence: Int { >= 1 }, value: T };

fn copy_sample<T: Clone>(sample: &Sample<T>) -> Sample<T> {
    sample.clone()
}

fn main() {
    let original = Sample { sequence: 1, value: "ready" };
    let copied = copy_sample(&original);
    assert(original == copied);
    assert_eq(copied.sequence, 1);
    print(f"derives ok: seq={copied.sequence}");
}
```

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

Pada `Sample<T>` di atas, `sequence` disalin tanpa perubahan dan `value`
menggunakan implementasi `Clone`-nya sendiri. Pemanggil dengan `Sample<T>` harus
menyediakan bukti untuk `T: Clone`. Memberi sebuah tipe metode inheren bernama
`clone` hanya menyediakan metode tersebut; batasan protokol memerlukan
implementasi protokol.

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

```verum
@derive(PartialEq, Eq, Hash)
type EndpointKey is {
    host: Text,
    port: Int,
};
```

Saat mendefinisikan kesetaraan atau hashing secara manual untuk sebuah kunci,
pastikan bahwa kunci yang setara memasukkan data yang identik ke hasher
(`a == b` mengimplikasikan masukan hash yang identik). Untuk tipe jumlah
turunan, diskriminan varian aktif berkontribusi pada kesetaraan maupun
hashing, sehingga varian yang berbeda tidak pernah bertabrakan secara tidak
sengaja.

## Pengurutan dan nilai bawaan {#ordering-and-defaults}

Dalam build proyek, kompilator menghasilkan `Ord` dan `Default` untuk rekaman
yang tidak kosong:

- `Ord` turunan merangkai `self.<field>.cmp(&other.<field>)` dengan
  `Ordering.then` sesuai urutan deklarasi. Karena urutan bidang menentukan
  prioritas pengurutan, tempatkan kunci perbandingan yang paling signifikan
  terlebih dahulu. Pustaka standar menyediakan `PartialOrd` melalui
  implementasi selimut `implement<T: Ord> PartialOrd for T`.
- `Default` turunan membangun rekaman dengan memanggil `<FieldType>.default()`
  untuk setiap bidang.

```verum
@derive(PartialEq, Eq, Ord, Default)
type PriorityItem is {
    rank: Int,
    label: Text,
};
```

## Memilih antara implementasi turunan dan manual {#choosing-derived-vs-manual}

| Situasi | Pendekatan yang disarankan |
| --- | --- |
| Setiap bidang berpartisipasi secara setara dalam kloning, kesetaraan, hashing, atau pengurutan | Gunakan `@derive(...)` untuk menghindari boilerplate dan tetap sinkron saat bidang berubah. |
| Suatu tipe menyimpan singgahan metadata turunan (seperti hash atau stempel waktu yang dihitung sebelumnya) yang tidak boleh memengaruhi kesetaraan | Tulis `implement PartialEq`, `Eq`, dan `Hash` secara manual agar bidang singgahan dikecualikan secara konsisten. |
| Sebuah rekaman memiliki penyempurnaan lintas bidang atau nilai bawaan kanonis kustom (seperti kapasitas atau port bukan nol) | Tulis `implement Default` secara manual agar nilai bawaan memenuhi setiap invarian. |
| Suatu tipe memerlukan pemformatan yang dapat dibaca manusia atau diagnostik (`Display`, `Debug`) atau serialisasi wire | Tulis blok `implement Display` / `implement Debug` secara eksplisit alih-alih mengandalkan `@derive`. |

## Derive yang tidak didukung {#unsupported-derives}

Permintaan `@derive(...)` yang tidak diterapkan dalam sumber proyek
menghasilkan peringatan `W0507`. Ini mencakup nama derive yang didefinisikan
pengguna dan protokol tanpa generator sumber biasa (seperti `Copy`, `Debug`,
`Display`, `Serialize`, `Deserialize`, atau `Builder`). Sediakan blok
`implement Proto for T` eksplisit untuk protokol tersebut. Lihat
[registri atribut](/id/docs/reference/attribute-registry#derive) untuk tabel
derive lengkap.

## Lihat juga {#see-also}

- [Protokol](/id/docs/language/protocols) — menulis implementasi protokol manual dan implementasi selimut.
- [Model memori dan kedalaman salinan](/id/docs/language/memory-model#copy-depth) — aturan penetapan dan penyalinan nilai penyimpanan yang dimiliki.
- [Registri atribut](/id/docs/reference/attribute-registry#derive) — referensi kompilator lengkap untuk `@derive` dan `@clone(copy)`.
