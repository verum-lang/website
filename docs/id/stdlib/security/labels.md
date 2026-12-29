---
sidebar_position: 12
title: "labels — tag klasifikasi waktu eksekusi"
description: "Nilai label, perbandingan aliran eksplisit, dan API pembungkus Labeled."
status: partial
status_detail: "Ring 5 (domain). core-tests/security/labels lulus di bawah interpreter, mencakup varian Label, konstruksi Labeled, pengurutan flows_to, dan join; kesetaraan AOT native dilacak secara terpisah."
locale: "id"
canonicalId: "stdlib/security/labels"
canonicalSha256: "630f57a493af1335"
slug: "/id/docs/stdlib/security/labels"
---

# `core.security.labels` — tag klasifikasi waktu eksekusi {#core-security-labels-runtime-classification-tags}

**Ring 5 (`domain`) — Tag klasifikasi aliran informasi waktu eksekusi**

`core.security.labels` memasangkan nilai dengan tag klasifikasi dan
menyediakan fungsi untuk membandingkan serta menggabungkan tag tersebut.
Label adalah nilai waktu eksekusi: `Labeled<Text>` yang membawa `Secret`
dan `Labeled<Text>` yang membawa `Public` memiliki tipe yang sama.
Pembungkus ini tidak secara otomatis mencegah informasi mencapai log,
respons, atau keluaran lainnya.

## Mulai cepat {#quick-start}

```verum
mount core.security.labels.{Label, labeled, flows_to, join, combine};

fn main() {
    let pub_val = labeled(Label.Public, 10);
    let sec_val = labeled(Label.Secret, 32);
    assert(flows_to(pub_val.label, sec_val.label));
    assert(!flows_to(sec_val.label, pub_val.label));

    let combined = combine(pub_val, sec_val, |a, b| a + b);
    assert_eq(combined.label, Label.Secret);
    assert_eq(combined.value, 42);
}
```

### Ringkasan API {#api-summary}

| Simbol | Tanda tangan | Peran |
|---|---|---|
| `labeled` | `fn<T>(label: Label, value: T) -> Labeled<T>` | Melampirkan tag klasifikasi waktu eksekusi (`public label`, `public value`) |
| `flows_to` | `fn(lo: Label, hi: Label) -> Bool` | Memeriksa pengurutan kanonis (`Public <= Internal <= Secret <= TopSecret`) atau `Custom { name }` yang identik |
| `join` | `fn(a: Label, b: Label) -> Label` | Batas atas terkecil pada label kanonis (label kustom yang tidak dapat dibandingkan jatuh kembali ke `TopSecret`) |
| `combine` | `fn<T, U>(a: Labeled<T>, b: Labeled<U>, op: fn(T, U) -> T) -> Labeled<T>` | Menerapkan `op` pada payload dan menandai hasil dengan `join(a.label, b.label)` |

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
    | Custom { public name: Text };
```

`Label` mengimplementasikan `PartialEq`, `Eq`, `Clone`, `Display`, dan `Debug`.
`flows_to(lo, hi)` mengembalikan `Bool` menurut pengurutan kanonis ini:

```text
Public ⊑ Internal ⊑ Secret ⊑ TopSecret
```

Fungsi ini membandingkan tag; pemanggil menentukan cara menggunakan
jawabannya. Misalnya, perbandingan dari `Secret` ke `Public` mengembalikan
`false`, sedangkan perbandingan sebaliknya mengembalikan `true`.

Label kustom hanya mengalir ke label kustom dengan nama yang sama. Label
tersebut tidak mengalir ke atau dari label kanonis mana pun, termasuk
`Public` dan `TopSecret`. Modul ini tidak memiliki API untuk mendeklarasikan
hubungan pengurutan tambahan. Jika aplikasi Anda memerlukan pengurutan yang
berbeda, aplikasi harus mengimplementasikan dan menerapkan kebijakan tersebut
secara terpisah.

## Pembungkus `Labeled<T>` {#the-labeled-wrapper}

`Labeled<T>` mengekspos dua bidang publik: `public label: Label` dan
`public value: T` (serta `Label.Custom` mengekspos `public name: Text`).
Gunakan pabrik `labeled` untuk mengonstruksi nilai bertag dan `combine`
untuk menyebarkan label melintasi operasi biner; kode eksternal dapat
memeriksa `x.label` dan `x.value` secara langsung jika diperlukan:

```verum
public fn labeled<T>(label: Label, value: T) -> Labeled<T>;

public fn combine<T, U>(
    a: Labeled<T>,
    b: Labeled<U>,
    op: fn(T, U) -> T,
) -> Labeled<T>;
```

`labeled` melampirkan tag yang diberikan tanpa memvalidasi bagaimana nilai
diperoleh. `combine` memanggil `op` dengan kedua nilai mentah, lalu
mengembalikan hasilnya dengan tag yang digabungkan oleh `join`. Callback
mengembalikan `T`, sehingga `combine` bukanlah konversi umum dari
`Labeled<T>` ke `Labeled<U>`.

Callback adalah fungsi biasa. Propagasi label tidak membatasi efek
sampingnya atau mencegahnya mengekspos argumennya. Tinjau perilaku callback
dan operasi keluaran di mana pun kerahasiaan penting; label runtime
membawa metadata klasifikasi eksplisit alih-alih pembatasan aliran
informasi pada waktu kompilasi.

## Membandingkan dan menggabungkan tag {#comparing-and-combining-tags}

```verum
public fn flows_to(lo: Label, hi: Label) -> Bool;
public fn join(a: Label, b: Label) -> Label;
```

| Masukan | Hasil `join` |
|---|---|
| Dua label kanonis | Label yang lebih tinggi dalam pengurutan kanonis |
| Label kustom dengan nama yang sama | Label kustom tersebut |
| Label kustom yang berbeda, atau label kustom dan kanonis | `TopSecret` |

Untuk label kanonis, `join` menghitung batas atas terkecil (*least upper
bound*). Fallback `TopSecret` untuk label kustom yang tak dapat diperbandingkan
hanyalah nilai kembalian: `flows_to` tetap menolak aliran dari label kustom
ke `TopSecret`. Jangan perlakukan fallback ini sebagai bukti bahwa kedua
masukan boleh mengalir ke hasil di bawah kebijakan kustom.

## Menggunakan label dalam aplikasi {#using-labels-in-an-application}

Gunakan `Label` dan `flows_to` untuk keputusan klasifikasi eksplisit di
tempat aplikasi Anda memiliki tag yang relevan. Periksa hasilnya sebelum
operasi yang kebijakannya ingin Anda tegakkan; modul ini tidak menyertakan
adaptor logging atau serialisasi terperiksa bawaan, sehingga penegakan
kebijakan tetap bersifat eksplisit di titik pemanggilan.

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

Jaga agar rahasia tidak masuk ke log dan respons publik melalui kode aplikasi
yang menghasilkan keluaran tersebut. Membuat `Labeled<T>` tidak membuat
logger melacak tag-nya, dan `Text` biasa tidak menjadi tipe yang dibatasi
secara statis hanya karena melewati pembungkus ini.

Modul ini tidak menyediakan operasi `declassify(Labeled<T>)`, audit
penurunan-tingkat label otomatis, maupun perintah `verum analyze
--label-lattice`. Anotasi klasifikasi kompilator adalah mekanisme terpisah;
bidang `Label` waktu eksekusi tidak mengonfigurasinya. Lihat
[keterbatasan kapabilitas](/id/docs/stdlib/security/capabilities) sebelum
mengandalkan anotasi untuk mengotorisasi suatu operasi.

## Sumber dan panduan terkait {#source-and-related-guidance}

- [`core/security/labels.vr`](https://github.com/verum-lang/verum/blob/main/core/security/labels.vr)
  — deklarasi dan implementasi dari fungsi-fungsi di atas.
- [Panduan keamanan](/id/docs/guides/security) — praktik keamanan aplikasi.
- [Wilayah](/id/docs/stdlib/security/regions) — API wilayah memori dan keterbatasannya.
