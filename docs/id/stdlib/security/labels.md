---
sidebar_position: 12
title: "labels — tag klasifikasi waktu eksekusi"
description: "Nilai label, perbandingan aliran eksplisit, dan API pembungkus Labeled."
locale: "id"
canonicalId: "stdlib/security/labels"
canonicalSha256: "e4d9378061f99f20"
slug: "/id/docs/stdlib/security/labels"
---

# `core.security.labels` — tag klasifikasi waktu eksekusi {#core-security-labels-runtime-classification-tags}

`core.security.labels` memasangkan nilai dengan tag klasifikasi dan
menyediakan fungsi untuk membandingkan serta menggabungkan tag tersebut.
Label adalah nilai waktu eksekusi: `Labeled<Text>` yang membawa `Secret`
dan `Labeled<Text>` yang membawa `Public` memiliki tipe yang sama.
Pembungkus ini tidak secara otomatis mencegah informasi mencapai log,
respons, atau keluaran lainnya.

## Label dan pengurutan {#labels-and-ordering}

```verum
mount core.security.labels.{
    Label, Labeled, labeled, flows_to, join, combine,
};

public type Label is
    | Public
    | Internal
    | Secret
    | TopSecret
    | Custom { name: Text };
```

`flows_to(lo, hi)` mengembalikan `Bool` menurut pengurutan kanonis berikut:

```text
Public ⊑ Internal ⊑ Secret ⊑ TopSecret
```

Fungsi ini membandingkan tag; pemanggil memutuskan bagaimana menggunakan
jawabannya. Misalnya, perbandingan dari `Secret` ke `Public` mengembalikan
`false`, sedangkan perbandingan sebaliknya mengembalikan `true`.

Label kustom hanya mengalir ke label kustom dengan nama yang sama. Label
tersebut tidak mengalir ke atau dari label kanonis mana pun, termasuk
`Public` dan `TopSecret`. Modul ini tidak memiliki API untuk
mendeklarasikan relasi pengurutan tambahan. Jika aplikasi Anda memerlukan
pengurutan yang berbeda, aplikasi harus mengimplementasikan dan
menerapkan kebijakan tersebut secara terpisah.

## Pembungkus `Labeled<T>` {#the-labeled-wrapper}

`Labeled<T>` menyimpan `label: Label` dan `value: T`. Kedua field tersebut
bersifat privat dalam deklarasinya. API publik menyediakan pabrik
`labeled` dan `combine`; API tersebut tidak menyediakan pengakses field,
metode ekstraksi, ataupun fungsi `map`. Kode eksternal harus menggunakan
operasi yang diekspor alih-alih membangun rekaman atau membaca field-nya
secara langsung.

```verum
public fn labeled<T>(label: Label, value: T) -> Labeled<T>;

public fn combine<T, U>(
    a: Labeled<T>,
    b: Labeled<U>,
    op: fn(T, U) -> T,
) -> Labeled<T>;
```

`labeled` menempelkan tag yang diberikan tanpa memvalidasi bagaimana nilai
tersebut diperoleh. `combine` memanggil `op` dengan kedua nilai mentah,
lalu mengembalikan hasilnya dengan tag yang digabungkan oleh `join`.
Callback mengembalikan `T`, sehingga `combine` bukan merupakan konversi
umum dari `Labeled<T>` ke `Labeled<U>`.

Callback tersebut adalah fungsi biasa. Propagasi label tidak membatasi
efek sampingnya atau mencegahnya mengekspos argumennya. Tinjau perilaku
callback dan operasi keluaran di mana pun kerahasiaan penting; field
privat saja tidak membuktikan kendali aliran informasi.

## Membandingkan dan menggabungkan tag {#comparing-and-combining-tags}

```verum
public fn flows_to(lo: Label, hi: Label) -> Bool;
public fn join(a: Label, b: Label) -> Label;
```

| Masukan | Hasil `join` |
|---|---|
| Dua label kanonis | Label yang lebih tinggi dalam pengurutan kanonis |
| Label kustom dengan nama yang sama | Label kustom tersebut |
| Label kustom berbeda, atau label kustom dan label kanonis | `TopSecret` |

Untuk label kanonis, `join` menghitung batas atas terkecil (*least upper
bound*). Fallback `TopSecret` untuk label kustom yang tidak dapat
dibandingkan hanyalah sebuah nilai kembalian: `flows_to` tetap menolak
aliran dari label kustom ke `TopSecret`. Jangan perlakukan fallback ini
sebagai bukti bahwa kedua masukan boleh mengalir ke hasil di bawah
kebijakan kustom.

## Menggunakan label dalam aplikasi {#using-labels-in-an-application}

Gunakan `Label` dan `flows_to` untuk keputusan klasifikasi eksplisit di
tempat aplikasi Anda memiliki tag yang relevan. Periksa hasilnya sebelum
operasi yang kebijakannya ingin Anda tegakkan. Karena pembungkus ini
tidak memiliki API inspeksi publik, modul ini tidak menyediakan adaptor
pencatatan log atau serialisasi yang diperiksa secara umum melalui
antarmuka publiknya.

```verum
mount core.security.labels.{Label, Labeled, labeled, flows_to, join, combine};

fn main() {
    assert(flows_to(Label.Public, Label.Secret));
    assert(!flows_to(Label.Secret, Label.Public));

    let a: Labeled<Int> = labeled(Label.Internal, 10);
    let b: Labeled<Int> = labeled(Label.Secret, 20);
    let _sum: Labeled<Int> = combine(a, b, |x, y| x + y);

    let combined_tag = join(Label.Internal, Label.Secret);
    assert(flows_to(combined_tag, Label.TopSecret));
    print("labels: ok");
}
```

Jaga agar rahasia tidak masuk ke log dan respons publik melalui kode
aplikasi yang menghasilkan keluaran tersebut. Membuat `Labeled<T>` tidak
membuat pencatat log melacak tag-nya, dan `Text` biasa tidak menjadi
tipe yang dibatasi secara statis hanya karena pernah melewati pembungkus
ini.

Modul ini tidak menyediakan operasi `declassify(Labeled<T>)`, audit
penurunan label otomatis, ataupun perintah `verum analyze --label-lattice`.
Anotasi klasifikasi kompilator adalah mekanisme terpisah; field `Label`
waktu eksekusi tidak mengonfigurasinya. Lihat
[batasan kapabilitas](/id/docs/stdlib/security/capabilities) sebelum
mengandalkan anotasi untuk mengotorisasi suatu operasi.

## Sumber dan panduan terkait {#source-and-related-guidance}

- [`core/security/labels.vr`](https://github.com/verum-lang/verum/blob/main/core/security/labels.vr)
  — deklarasi dan implementasi fungsi-fungsi di atas.
- [Panduan keamanan](/id/docs/guides/security) — praktik keamanan aplikasi.
- [Region](/id/docs/stdlib/security/regions) — API region memori dan batasannya.
